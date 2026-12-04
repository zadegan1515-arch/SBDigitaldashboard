// node scripts/test-brand-fit.mjs — which brands to reach out to (Fit score,
// too small, suggest Archive, research import rows).
import { execSync } from 'node:child_process'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'

const out = mkdtempSync(join(tmpdir(), 'fit-test-'))
execSync('npx tsc src/lib/brand-fit.ts --outDir ' + out + ' --target es2020 --module esnext --moduleResolution bundler --skipLibCheck', { stdio: 'inherit' })
// tsc emits extensionless relative imports; Node's ESM loader needs ".js".
const fs = await import('node:fs')
for (const f of fs.readdirSync(out)) {
  if (!f.endsWith('.js')) continue
  const p = join(out, f)
  fs.writeFileSync(p, fs.readFileSync(p, 'utf8').replace(/from '\.\/([\w-]+)'/g, "from './$1.js'"))
}
const { scoreBrand, priorityOf, isTooSmall, dollarsToCents, shortMoney, cleanResearchRow, TOO_SMALL_SALES_CENTS } =
  await import(pathToFileURL(join(out, 'brand-fit.js')).href)

let n = 0
function t(name, fn) { fn(); n++; console.log('  ok — ' + name) }

const now = new Date('2026-10-05T12:00:00Z')
const base = { category: 'energy', now }
const M = 1_000_000 * 100

t('dollars in any common spelling → cents; unreadable → null', () => {
  assert.equal(dollarsToCents('$12M'), 12 * M)
  assert.equal(dollarsToCents('12,000,000'), 12 * M)
  assert.equal(dollarsToCents('1.5B'), 1500 * M)
  assert.equal(dollarsToCents('750k'), 75_000_000)
  assert.equal(dollarsToCents(2500000), 250_000_000)
  assert.equal(dollarsToCents('USD 3 million'), 3 * M)
  assert.equal(dollarsToCents('$5M+'), 5 * M)
  assert.equal(dollarsToCents('about 5M'), null)
  assert.equal(dollarsToCents(''), null)
  assert.equal(dollarsToCents(-4), null)
  assert.equal(shortMoney(12 * M), '$12M')
  assert.equal(shortMoney(1500 * M), '$1.5B')
  assert.equal(shortMoney(75_000_000), '$750K')
})

t('too small: sales under $1M; sales known wins over headcount', () => {
  assert.equal(isTooSmall({ salesCents: TOO_SMALL_SALES_CENTS - 1 }).tooSmall, true)
  assert.equal(isTooSmall({ salesCents: TOO_SMALL_SALES_CENTS }).tooSmall, false)
  assert.equal(isTooSmall({ salesCents: 5 * M, liMembers: 8 }).tooSmall, false)
  assert.equal(isTooSmall({ salesCents: 500_000 * 100, liMembers: 300 }).tooSmall, true)
})

t('too small: sales unknown → under 20 people on LinkedIn, measured only', () => {
  assert.equal(isTooSmall({ liMembers: 19 }).tooSmall, true)
  assert.equal(isTooSmall({ liMembers: 20 }).tooSmall, false)
  assert.equal(isTooSmall({ tier: 'emerging' }).tooSmall, false, 'a size guessed from tier never hides')
  assert.equal(isTooSmall({ liMembers: 5, tier: 'established' }).tooSmall, true, 'measured wins over tier')
  assert.equal(isTooSmall({}).tooSmall, false, 'unknown size is never hidden')
  assert.match(isTooSmall({ liMembers: 7 }).why, /7 people/)
})

t('money weighs most: $5M+ raised outranks every other single signal', () => {
  const funded = scoreBrand({ ...base, category: 'tech', fundingCents: 6 * M, lastRoundAt: '2025-06-01' })
  const college = scoreBrand({ ...base, category: 'tech', salesCents: 0, sponsorsCollege: true })
  assert.ok(funded.score > college.score, funded.score + ' vs ' + college.score)
  const moneyReason = funded.reasons.find(r => /raised/.test(r.text))
  assert.ok(moneyReason.points >= 29)
})

t('a recent round adds to funding; an old one does not', () => {
  const fresh = scoreBrand({ ...base, fundingCents: 10 * M, lastRoundAt: '2025-12-01' })
  const old = scoreBrand({ ...base, fundingCents: 10 * M, lastRoundAt: '2020-01-01' })
  assert.equal(fresh.score - old.score, 5)
})

t('sales and funding: only the stronger one counts', () => {
  const both = scoreBrand({ ...base, salesCents: 150 * M, fundingCents: 6 * M })
  const sales = scoreBrand({ ...base, salesCents: 150 * M })
  assert.equal(both.score, sales.score)
})

t('no money known: LinkedIn size stands in — mid-size (20–499) scores the most (Leo, Oct 12 2026)', () => {
  const big = scoreBrand({ ...base, liMembers: 900 })
  const target = scoreBrand({ ...base, liMembers: 120 })
  const unknown = scoreBrand({ ...base })
  const small = scoreBrand({ ...base, liMembers: 9 })
  assert.ok(target.score > big.score && big.score > unknown.score && unknown.score > small.score,
    [target.score, big.score, unknown.score, small.score].join(' '))
  assert.equal(small.tooSmall, true)
  const funded = scoreBrand({ ...base, fundingCents: 30 * M })
  assert.ok(funded.score > target.score, 'a size guess never beats real money')
})

t('money to spend but not too big: $10M–$500M in sales scores the most (Leo, Oct 12 2026)', () => {
  const pts = (sales) => scoreBrand({ ...base, salesCents: sales * M }).reasons.find(r => /^sales/.test(r.text))
  assert.equal(pts(10).points, 45); assert.equal(pts(300).points, 45); assert.equal(pts(500).points, 45)
  assert.match(pts(300).text, /sweet spot/)
  assert.equal(pts(5).points, 25, 'small but real')
  assert.equal(pts(700).points, 27, 'big')
  assert.equal(pts(2000).points, 9, '$1B+ = a giant')
  assert.equal(pts(0.5).points, 0)
  assert.ok(scoreBrand({ ...base, salesCents: 50 * M }).score > scoreBrand({ ...base, salesCents: 800 * M }).score)
})

t('a giant gets the giant\'s points whatever its money says', () => {
  const g = scoreBrand({ ...base, salesCents: 200 * M, giant: 'household name' })
  const ok = scoreBrand({ ...base, salesCents: 200 * M })
  assert.equal(ok.score - g.score, 36)
  assert.ok(g.reasons.some(r => /giant \(household name\)/.test(r.text) && r.points === 9))
  assert.equal(g.reasons.reduce((s, r) => s + r.points, 0), g.score, 'points still add up')
})

t('an established tier with no headcount scores as size not known, not big (Oct 12 2026)', () => {
  const est = scoreBrand({ ...base, tier: 'established' })
  assert.equal(est.size, 'unknown')
  assert.equal(est.score, scoreBrand({ ...base }).score)
  assert.ok(scoreBrand({ ...base, tier: 'established', liMembers: 900 }).score > est.score, 'measured 500+ is big')
})

t('category priority: Top 30, Middle 15, Low 0, Skip 0 (Leo, Oct 7 2026)', () => {
  const pts = (c, priority) => scoreBrand({ ...base, category: c, priority }).reasons.find(r => /priority category/.test(r.text)).points
  for (const c of ['spirits', 'rtd', 'alcohol', 'beverage', 'energy', 'electrolytes', 'nicotine']) assert.equal(pts(c), 30, c)
  assert.equal(priorityOf('betting'), 'skip', 'betting set aside (Leo, Oct 7 2026)')
  for (const c of ['apparel', 'athletic', 'tech', 'software', 'fintech']) assert.equal(pts(c), 0, c)
  for (const c of ['beauty', 'wellness', 'cpg', 'qsr']) assert.equal(pts(c), 15, c)
  assert.equal(pts('apparel', 'top'), 30, 'Leo\'s own setting wins over the default')
  assert.equal(scoreBrand({ ...base, category: 'energy', priority: 'skip' }).priority, 'skip')
  assert.equal(priorityOf('apparel', { apparel: 'middle' }), 'middle')
  assert.equal(priorityOf('nonsense'), 'middle')
  assert.equal(priorityOf(null), 'middle', 'no category reads Middle')
  assert.equal(priorityOf('apparel', { apparel: 'bogus' }), 'low', 'a junk saved value falls back to the default, not Middle')
})

t('category beats money unless the gap is huge', () => {
  // A Top-category brand nobody has researched beats a Low-category brand with $50M raised…
  const topUnknown = scoreBrand({ ...base, category: 'spirits' })
  const lowFunded = scoreBrand({ ...base, category: 'apparel', fundingCents: 50 * M })
  assert.ok(topUnknown.score > lowFunded.score, topUnknown.score + ' vs ' + lowFunded.score)
  // …but a tiny Top brand loses to a $100M+ Low one.
  const topTiny = scoreBrand({ ...base, category: 'spirits', liMembers: 8 })
  const lowHuge = scoreBrand({ ...base, category: 'apparel', salesCents: 200 * M })
  assert.ok(lowHuge.score > topTiny.score, lowHuge.score + ' vs ' + topTiny.score)
})

t('score from 0, every point has a reason (it can pass 100 — Dec 4 2026)', () => {
  const top = scoreBrand({ ...base, salesCents: 300 * M, sponsorsCollege: true })
  assert.equal(top.score, 100)
  assert.equal(top.reasons.reduce((s, r) => s + r.points, 0), 100)
  const bottom = scoreBrand({ category: 'software', now, salesCents: 0, sponsorsCollege: false })
  assert.equal(bottom.score, 0)
})

// Leo, Nov 19 2026: Brand Fit means likely to buy. People we can reach and
// the category's accept rate came out; their 15 points went to college /
// music (15 → 25) and money (40 → 45).
t('likely to buy: people we can reach and accept rates don\'t count; college / music 25, money 45', () => {
  const r = scoreBrand({ ...base, liMembers: 120 })
  assert.ok(!r.reasons.some(x => /people we can reach|no one we can reach|accept/.test(x.text)), 'no reach or accept-rate line')
  assert.equal(scoreBrand({ ...base, liMembers: 120, reachable: 0, need: 4, acceptRate: 0 }).score, r.score, 'old fields are ignored')
  const col = (v) => scoreBrand({ ...base, sponsorsCollege: v }).reasons.find(x => /college \/ music/.test(x.text)).points
  assert.deepEqual([col(true), col(undefined), col(false)], [25, 8, 0])
  const size = (m) => scoreBrand({ ...base, liMembers: m }).reasons.find(x => /^money not known/.test(x.text)).points
  assert.deepEqual([size(120), size(900), size(9), scoreBrand({ ...base }).reasons.find(x => /^money not known/.test(x.text)).points], [29, 20, 7, 17])
  // A tiny page (7) so the round, not the size guess, is the stronger line.
  const fund = (d) => scoreBrand({ ...base, liMembers: 9, fundingCents: d * M }).reasons.find(x => /^raised/.test(x.text)).points
  assert.deepEqual([fund(600), fund(150), fund(30), fund(6), fund(2)], [27, 41, 36, 29, 11])
  assert.equal(scoreBrand({ ...base, fundingCents: 200 * M, lastRoundAt: '2026-01-01' }).reasons.find(x => /^raised/.test(x.text)).points, 45, 'a recent round tops out at 45')
})

// Leo, Oct 18 2026 ("the ideal candidates are people who study and do
// work"; he chose Brand Fit as well as Discover): a brand whose name, About,
// products or Discover write-up says it's made for a student's day ranks
// higher — on top of the 100. Since Dec 4 2026 the total can pass 100, so the
// very best still rank against each other.
t('fits a student’s day: up to 20 on top, read from what the brand says it is', () => {
  const plain = scoreBrand({ ...base, category: 'spirits', name: 'Casa X', about: 'Premium tequila from Jalisco' })
  const study = scoreBrand({ ...base, category: 'spirits', name: 'Casa X', about: 'Premium tequila from Jalisco', topProducts: 'Nootropic focus shots' })
  assert.equal(study.score - plain.score, 20)
  const line = study.reasons.find(r => /studying/.test(r.text))
  assert.equal(line.points, 20); assert.equal(line.good, true)
  assert.match(plain.reasons.find(r => /student use/.test(r.text)).text, /no student use named/)
  assert.match(scoreBrand({ ...base }).reasons.find(r => r.points === 0 && /on file/.test(r.text)).text, /isn’t on file/)
  const hang = scoreBrand({ ...base, name: 'HOIST', notes: 'Discover: Isotonic hydration born as a hangover drink.\nActivation idea: Finals week study hall' })
  assert.equal(hang.reasons.find(r => /nights out/.test(r.text)).points, 15, 'the write-up counts, the pitch doesn’t')
  const leo = scoreBrand({ ...base, category: 'spirits', name: 'Casa X', notes: 'Leo: pitch them a study-break party' })
  assert.equal(leo.score, scoreBrand({ ...base, category: 'spirits', name: 'Casa X' }).score, 'Leo’s own notes are never read')
  const full = scoreBrand({ ...base, salesCents: 300 * M, sponsorsCollege: true, about: 'Caffeine gum for finals week' })
  assert.equal(full.score, 120, 'past 100: 45 money + 25 college / music + 30 Top + 20 studying')
  assert.equal(full.reasons.reduce((s, r) => s + r.points, 0), full.score, 'the points add up to the score')
  assert.ok(!full.reasons.some(r => /stops at 100/.test(r.text)), 'no line stops it at 100')
  const less = scoreBrand({ ...base, salesCents: 300 * M, sponsorsCollege: true, about: 'Energy drink' })
  assert.ok(full.score > less.score && less.score > 100, 'two brands past 100 still rank against each other')
  assert.equal(scoreBrand({ ...base, name: 'Raze Energy' }).reasons.find(r => /energy \//.test(r.text)).points, 10, 'a name says energy')
})

// Leo, Oct 19 2026: brands he adds himself get +5 ("priority … to get outreach").
t('added by Leo (the Add a brand chat or + Add brand): +5, nothing else', () => {
  const plain = scoreBrand({ ...base })
  const chat = scoreBrand({ ...base, source: 'chat' }), site = scoreBrand({ ...base, source: 'site' })
  assert.equal(chat.score - plain.score, 5); assert.equal(site.score - plain.score, 5)
  assert.match(chat.reasons.find(r => /added by you/.test(r.text)).text, /Add a brand chat/)
  assert.match(site.reasons.find(r => /added by you/.test(r.text)).text, /\+ Add brand/)
  for (const src of ['manual', 'discover', 'linkedin-discover', 'research', 'sponsorunited', null]) {
    assert.equal(scoreBrand({ ...base, source: src }).score, plain.score, String(src))
  }
  const full = scoreBrand({ ...base, salesCents: 300 * M, sponsorsCollege: true, source: 'chat' })
  assert.equal(full.score, 105, 'the +5 counts past 100 too'); assert.equal(full.reasons.reduce((s, r) => s + r.points, 0), 105, 'adds up past 100')
})

t('ruled out: only confirmed not in the US; closed / acquired go to suggest Archive', () => {
  assert.equal(scoreBrand({ ...base, usStatus: 'no' }).ruledOut, 'not sold in the US')
  assert.equal(scoreBrand({ ...base, usStatus: 'no' }).archiveWhy, 'not sold in the US')
  const closed = scoreBrand({ ...base, bizStatus: 'closed' })
  assert.deepEqual([closed.ruledOut, closed.bizNote, closed.archiveWhy], [null, 'out of business', 'out of business'])
  const bought = scoreBrand({ ...base, bizStatus: 'acquired', acquiredBy: 'PepsiCo' })
  assert.deepEqual([bought.ruledOut, bought.archiveWhy], [null, 'acquired by PepsiCo'])
  assert.equal(scoreBrand({ ...base, usStatus: 'yes' }).ruledOut, null)
})

t('a parent company\'s brand is never too small by its own page', () => {
  assert.equal(isTooSmall({ liMembers: 6, hasParent: true }).tooSmall, false)
  assert.equal(isTooSmall({ liMembers: 6, hasParent: true, salesCents: 50_000 * 100 }).tooSmall, true, 'known sales still count')
})

t('a parent company\'s brand keeps the parent\'s size in its score', () => {
  const unmeasured = scoreBrand({ ...base, hasParent: true })
  const tinyPage = scoreBrand({ ...base, hasParent: true, liMembers: 6 })
  assert.equal(tinyPage.score, unmeasured.score)
  assert.equal(tinyPage.size, 'big')
})

t('learning a little never scores below knowing nothing', () => {
  const target = scoreBrand({ ...base, liMembers: 200 })
  const smallRound = scoreBrand({ ...base, liMembers: 200, fundingCents: 2 * M })
  assert.ok(smallRound.score >= target.score, smallRound.score + ' vs ' + target.score)
  const unknown = scoreBrand({ ...base })
  const sales = scoreBrand({ ...base, salesCents: 2 * M })
  assert.ok(sales.score >= unknown.score)
})

t('US unknown: kept, tagged US?', () => {
  const r = scoreBrand({ ...base })
  assert.equal(r.ruledOut, null)
  assert.equal(r.usUnknown, true)
  assert.equal(scoreBrand({ ...base, usStatus: 'yes' }).usUnknown, false)
})

t('low fit + no signal → suggested only once researched', () => {
  const weak = { category: 'software', now, salesCents: 300_000 * 100, fundingCents: 0, sponsorsCollege: false }
  assert.equal(scoreBrand(weak).archiveWhy, null, 'not researched → never suggested on score')
  assert.match(scoreBrand({ ...weak, researchedAt: '2026-10-05' }).archiveWhy, /low fit/)
  // Research that found nothing is not "no signal".
  assert.equal(scoreBrand({ ...weak, researchedAt: '2026-10-05', salesCents: null }).archiveWhy, null, 'sales not found')
  assert.equal(scoreBrand({ ...weak, researchedAt: '2026-10-05', fundingCents: null, liMembers: 3000 }).archiveWhy, null, 'funding not found: not "no budget"')
  assert.equal(scoreBrand({ ...weak, researchedAt: '2026-10-05', sponsorsCollege: null }).archiveWhy, null, 'sponsorships not found')
  // Any one signal keeps it off the list.
  assert.equal(scoreBrand({ ...weak, researchedAt: '2026-10-05', sponsorsCollege: true }).archiveWhy, null)
  assert.equal(scoreBrand({ ...weak, researchedAt: '2026-10-05', category: 'energy' }).archiveWhy, null)
  assert.equal(scoreBrand({ ...weak, researchedAt: '2026-10-05', fundingCents: 5 * M }).archiveWhy, null)
})

t('research rows: dollars parsed, unknown fields left alone, bad values refused', () => {
  const { row } = cleanResearchRow({ name: 'Liquid Death', sales: '$263M', funding: '267M', lastRound: '2024-03', us: 'yes', sponsorsCollege: 'yes', sponsorNote: 'festivals', status: 'active' })
  assert.equal(row.salesCents, 263 * M)
  assert.equal(row.fundingCents, 267 * M)
  assert.equal(row.lastRoundAt, '2024-03-01')
  assert.equal(row.usStatus, 'yes')
  assert.equal(row.sponsorsCollege, true)
  assert.equal(row.bizStatus, 'active')
  const partial = cleanResearchRow({ name: 'X', us: 'unknown' }).row
  assert.equal('salesCents' in partial, false, 'missing key = leave as is')
  assert.equal(partial.usStatus, null)
  assert.match(cleanResearchRow({ name: 'X', sales: 'lots' }).error, /not an amount/)
  assert.match(cleanResearchRow({ name: 'X', lastRound: 'spring 2024' }).error, /YYYY-MM/)
  assert.match(cleanResearchRow({ name: 'X', lastRound: '2024-13' }).error, /YYYY-MM/, 'no month 13')
  assert.match(cleanResearchRow({ name: 'X', lastRound: '2024-00' }).error, /YYYY-MM/)
  assert.match(cleanResearchRow({ name: 'X', lastRound: '2024-02-30' }).error, /YYYY-MM/, 'not rolled into March')
  assert.equal(cleanResearchRow({ name: 'X', lastRound: '2024-02-29' }).row.lastRoundAt, '2024-02-29')
  assert.match(cleanResearchRow({ name: 'X', us: 'maybe' }).error, /yes \/ no/)
  assert.match(cleanResearchRow({ sales: 1 }).error, /no name/)
})

console.log(n + ' passed')
