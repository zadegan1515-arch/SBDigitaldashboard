// Which brands are worth reaching out to (Leo, Oct 2026: "a filter
// process to determine which brands we should reach out to"). Rules
// only, no model calls — every point comes with the reason it was given,
// so the score is never a black box.
//
// Leo's answers:
//   - Money weighs the most: annual sales, or venture funding ($5M+ raised
//     is "a lot"). No money known → estimate it from the brand's LinkedIn
//     size (brand-size.ts — the same size the LinkedIn fill uses).
//   - Money to spend, but not too big (Leo, Oct 12 2026: "i want brands to
//     have money to spend but not be too big"): sales of $10M–$500M score
//     the most; $500M–$1B less; a giant (giants.ts: household names, big
//     parents' brands, $1B+) least. By headcount, 20–499 people on LinkedIn
//     scores the most and 500+ less (it used to be the other way round).
//   - Category priority next (Oct 7 2026, below): Top / Middle / Low /
//     Skip, Leo's ranking — betting, alcohol, drinks, nicotine at the top,
//     clothing and tech at the bottom.
//   - Also counts: already sponsors college / music.
//   - Likely to buy, not likely to answer (Leo, Nov 19 2026): "people we can
//     reach" (10) and the category's accept rate (5) came out — the first is
//     readiness, which the queue already ranks (Ready before short) and which
//     pushed brands that need people to the back of the LinkedIn fill; the
//     second measured answering, and the score never predicted accepts (65+
//     20.3%, 50–64 19.8%, under 50 20.7% over 681 invites). Their 15 points
//     went to the buying signals: college / music sponsorships 15 → 25,
//     money 40 → 45 (every money and size step × 1.125).
//   - Added by Leo (Oct 19 2026: "brands that we add from Claude, like the
//     add a brand tab, or add a brand chat … should have priority … plus
//     five points"): a brand made by the Add a brand chat (source 'chat')
//     or typed into the site's + Add brand box (source 'site') gets +5, for
//     good — Best fit, the Schedule and Week plan take it sooner.
//   - Fits a student's day (Oct 18 2026, student-fit.ts — the same rule
//     the Discover score uses; Leo chose both): made for studying / focus
//     20, nights out / the morning after 15, game day / campus life 15,
//     energy / hydration / workout 10, read from the brand's name, About,
//     products and Discover write-up. On top of the 100, so a brand made
//     for studying ranks higher in Best fit and the Schedule.
//   - The score can pass 100 (Leo, Dec 4 2026: "how can i get the best ones
//     to top of list" — after the research, ~14 brands tied at 100): the
//     points add up past it (at most 125), so the very best still rank
//     against each other. The bands (75 / 50), the fill's floor and
//     Discover's grades read it the same way.
//   - Ruled out: confirmed not sold in the US. Unknown → kept, tagged "US?".
//     Out of business / acquired → suggested for Archive, Leo decides.
//   - Too small (a switch, on by default): sales under $1M; sales not
//     known → under 20 people on LinkedIn, measured (brand-size.ts's
//     SMALL_BELOW). A size guessed from tier never hides a brand.
//   - Suggest Archive: confirmed not in the US, out of business / acquired,
//     or researched and every signal above known to be absent.
//
// Money is integer cents (CLAUDE.md rule 1). Sales and funding totals pass
// $21M, past Postgres Int in cents, so the columns are BigInt; callers
// hand this file plain numbers (exact up to ~$90 trillion).

import { brandSize, sizeFromMembers, type BrandSize } from './brand-size'
import { brandWriteUp, discoverWriteUp, studentUse, studentReason } from './student-fit'

export const TOO_SMALL_SALES_CENTS = 1_000_000 * 100 // $1M
export const BIG_FUNDING_CENTS = 5_000_000 * 100 // $5M raised = "a lot of venture money"
export const RECENT_ROUND_DAYS = 730 // a round in the last 2 years is fresh money
export const LOW_FIT = 35 // under this with no signal → suggested for Archive

// Category priority (Leo, Oct 7 2026: "betting, alcohol, beverages as a
// whole, nicotine, electrolytes as the highest … clothing and tech as the
// lowest … the middle, products like skincare and Manscaped"). It replaced
// the flat 15 points for "sells to 18–24": category now decides more than
// money unless the money gap is huge. Leo can change any category on the
// Schedule (Setting categoryPriority); these are the defaults. Skip = never
// picked automatically (a hand add still works).
export type Priority = 'top' | 'middle' | 'low' | 'skip'
export const PRIORITIES: Priority[] = ['top', 'middle', 'low', 'skip']
export const PRIORITY_POINTS: Record<Priority, number> = { top: 30, middle: 15, low: 0, skip: 0 }
export const PRIORITY_WORD: Record<Priority, string> = { top: 'Top', middle: 'Middle', low: 'Low', skip: 'Skip' }
// betting = skip: Leo, Oct 7 2026 "put all the betting aside for now and not have them in any outreach".
export const DEFAULT_CATEGORY_PRIORITY: Record<string, Priority> = {
  betting: 'skip', spirits: 'top', rtd: 'top', alcohol: 'top', beverage: 'top', energy: 'top', electrolytes: 'top', nicotine: 'top',
  apparel: 'low', athletic: 'low', tech: 'low', software: 'low', fintech: 'low',
}
export function priorityOf(category: string | null | undefined, custom?: Record<string, string> | null): Priority {
  const c = String(category || '')
  // A saved value that isn't a priority (hand-edited Setting) falls back
  // to the default, not to Middle.
  const v = custom && custom[c]
  if (v && (PRIORITIES as string[]).includes(v)) return v as Priority
  return DEFAULT_CATEGORY_PRIORITY[c] ?? 'middle'
}
// A Top category's brand opens with four people, not three (workNeed in
// planned-first.ts; Leo, Oct 18 2026 — People per brand showed the 4th
// person accepts as often as the 1st).
export function isTopCategory(category: string | null | undefined, custom?: Record<string, string> | null): boolean {
  return priorityOf(category, custom) === 'top'
}

// Brands Leo added himself: how they came in → how the reason line names it.
export const ADDED_SOURCES: Record<string, string> = { chat: 'the Add a brand chat', site: '+ Add brand' }
export const ADDED_POINTS = 5
export function addedByLeo(source: string | null | undefined): string | null {
  return (source && ADDED_SOURCES[source]) || null
}

export type UsStatus = 'yes' | 'no'
export type BizStatus = 'active' | 'closed' | 'acquired'

export interface FitInput {
  category: string | null
  tier?: string | null
  liMembers?: number | null
  hasParent?: boolean
  salesCents?: number | null
  fundingCents?: number | null
  lastRoundAt?: Date | string | null
  usStatus?: string | null
  sponsorsCollege?: boolean | null
  bizStatus?: string | null
  acquiredBy?: string | null
  researchedAt?: Date | string | null
  priority?: Priority // the category's priority (default from DEFAULT_CATEGORY_PRIORITY)
  giant?: string | null // giants.ts's reason it's a giant (queue-rules giantOf), or null
  source?: string | null // how the brand came in — 'chat' / 'site' = Leo added it (+5)
  // What the brand says it is (student-fit.ts): name, About, products,
  // the Discover write-up in its notes (Leo's own notes and our pitch
  // idea are never read).
  name?: string | null
  about?: string | null
  topProducts?: string | null
  notes?: string | null
  now: Date
}

export interface FitReason {
  good: boolean | null // true = counts for, false = against, null = unknown
  text: string
  points: number
}

export interface FitResult {
  score: number // 0..100
  priority: Priority // the category's priority — 'skip' is never picked automatically
  size: BrandSize
  tooSmall: boolean
  tooSmallWhy: string | null
  ruledOut: string | null // confirmed not sold in the US: never planned or suggested
  bizNote: string | null // out of business / acquired: suggested for Archive, Leo decides
  archiveWhy: string | null // why it's on the suggest-Archive list
  usUnknown: boolean // the "US?" tag
  reasons: FitReason[]
}

// "$12M" / "12,000,000" / "1.2B" / "750k" / 12000000 (dollars) → cents.
// Null for blank or unreadable — never a guess.
export function dollarsToCents(v: unknown): number | null {
  if (v == null || v === '') return null
  if (typeof v === 'number') return isFinite(v) && v >= 0 ? Math.round(v * 100) : null
  const s = String(v).trim().toLowerCase().replace(/^us\$|^\$|usd\s*/g, '').replace(/,/g, '').trim()
  const m = s.match(/^(\d+(?:\.\d+)?)\s*(k|thousand|m|mm|mil|million|b|bn|billion)?\+?$/)
  if (!m) return null
  const mult: Record<string, number> = { k: 1e3, thousand: 1e3, m: 1e6, mm: 1e6, mil: 1e6, million: 1e6, b: 1e9, bn: 1e9, billion: 1e9 }
  const dollars = Number(m[1]) * (m[2] ? mult[m[2]] : 1)
  return isFinite(dollars) ? Math.round(dollars * 100) : null
}

// Cents → "$1.2M" for reasons and tags.
export function shortMoney(cents: number): string {
  const d = cents / 100
  if (d >= 1e9) return '$' + trim(d / 1e9) + 'B'
  if (d >= 1e6) return '$' + trim(d / 1e6) + 'M'
  if (d >= 1e3) return '$' + trim(d / 1e3) + 'K'
  return '$' + Math.round(d)
}
function trim(n: number): string {
  return n >= 100 ? String(Math.round(n)) : String(Math.round(n * 10) / 10)
}

function toDate(v: Date | string | null | undefined): Date | null {
  if (!v) return null
  const d = v instanceof Date ? v : new Date(v)
  return isNaN(d.getTime()) ? null : d
}

export function normUs(v: unknown): UsStatus | null {
  const s = String(v ?? '').trim().toLowerCase()
  if (['yes', 'y', 'true', 'us'].includes(s)) return 'yes'
  if (['no', 'n', 'false'].includes(s)) return 'no'
  return null
}

export function normBiz(v: unknown): BizStatus | null {
  const s = String(v ?? '').trim().toLowerCase()
  if (s === 'active') return 'active'
  if (s === 'closed' || s === 'out of business' || s === 'defunct') return 'closed'
  if (s === 'acquired') return 'acquired'
  return null
}

export function isTooSmall(b: { salesCents?: number | null; liMembers?: number | null; tier?: string | null; hasParent?: boolean }): { tooSmall: boolean; why: string | null; size: BrandSize } {
  const size = brandSize(b)
  if (b.salesCents != null) {
    return b.salesCents < TOO_SMALL_SALES_CENTS
      ? { tooSmall: true, why: 'sales ' + shortMoney(b.salesCents) + ' a year (under $1M)', size }
      : { tooSmall: false, why: null, size }
  }
  // Only a measured headcount hides a brand: brandSize's tier fallback is
  // a guess, and hiding a real buyer costs more than showing an extra
  // row. A brand owned by a parent company (Ketel One → Diageo) often has
  // a tiny page of its own while the parent's people run it — never small.
  if (!b.hasParent && sizeFromMembers(b.liMembers) === 'small') {
    return { tooSmall: true, why: b.liMembers + ' people on LinkedIn (under 20)', size }
  }
  return { tooSmall: false, why: null, size }
}

// Money: up to 45 points, whichever of sales / funding says more. The
// sweet spot is $10M–$500M in sales: money to spend, not too big.
export const SWEET_SALES_MIN_CENTS = 10_000_000 * 100
export const SWEET_SALES_MAX_CENTS = 500_000_000 * 100
const GIANT_SALES_CENTS = 1_000_000_000 * 100
const GIANT_POINTS = 9
export const MONEY_MAX = 45
function salesPoints(c: number): number {
  if (c >= GIANT_SALES_CENTS) return GIANT_POINTS
  if (c > SWEET_SALES_MAX_CENTS) return 27
  if (c >= SWEET_SALES_MIN_CENTS) return MONEY_MAX
  if (c >= TOO_SMALL_SALES_CENTS) return 25
  return 0
}
function salesNote(c: number): string {
  if (c >= GIANT_SALES_CENTS) return ' — too big for now'
  if (c > SWEET_SALES_MAX_CENTS) return ' — big'
  if (c >= SWEET_SALES_MIN_CENTS) return ' — the sweet spot'
  return ''
}
function fundingPoints(c: number, recent: boolean): number {
  let p = 0
  if (c >= 500_000_000 * 100) p = 27 // half a billion raised: a big company
  else if (c >= 100_000_000 * 100) p = 41
  else if (c >= 25_000_000 * 100) p = 36
  else if (c >= BIG_FUNDING_CENTS) p = 29
  else if (c >= 1_000_000 * 100) p = 11
  else p = 2
  if (recent && c >= BIG_FUNDING_CENTS) p += 5
  return Math.min(MONEY_MAX, p)
}
// No money known: LinkedIn size stands in.
// Mid-size (20–499 people) is the target; 500+ has the money but is slower.
// A headcount is a guess at money, so it stays under real money ($25M+
// raised = 36, sales in the sweet spot = 45).
const SIZE_POINTS: Record<BrandSize, number> = { big: 20, target: 29, unknown: 17, small: 7 }

export function scoreBrand(b: FitInput): FitResult {
  const reasons: FitReason[] = []
  const add = (good: boolean | null, text: string, points: number) => reasons.push({ good, text, points })

  // 1. Budget / venture money.
  const last = toDate(b.lastRoundAt)
  const recent = !!last && (b.now.getTime() - last.getTime()) / 86_400_000 <= RECENT_ROUND_DAYS
  const sp = b.salesCents != null ? salesPoints(b.salesCents) : null
  const fp = b.fundingCents != null ? fundingPoints(b.fundingCents, recent) : null
  // A parent company's brand keeps the parent's size even when its own
  // LinkedIn page is tiny (Ketel One's people sit under Diageo).
  const size: BrandSize = b.hasParent && sizeFromMembers(b.liMembers) === 'small' ? 'big' : brandSize(b)
  // Whichever says the most counts: sales, venture money, or — while sales
  // aren't known — the LinkedIn size estimate, so learning a little (a
  // small round) never scores below knowing nothing.
  const sizeText = b.liMembers != null && !(b.hasParent && size === 'big') ? b.liMembers + ' people on LinkedIn'
    : size === 'unknown' ? 'size not known'
    : size + ' (by ' + (b.hasParent ? 'parent company' : 'tier') + ')'
  const money: Array<{ good: boolean | null; text: string; pts: number }> = []
  if (sp != null) money.push({ good: sp >= 20, text: 'sales ' + shortMoney(b.salesCents!) + ' a year' + salesNote(b.salesCents!), pts: sp })
  if (fp != null) {
    const big = b.fundingCents! >= BIG_FUNDING_CENTS
    money.push({
      good: big,
      text: 'raised ' + shortMoney(b.fundingCents!) + (last ? ' · last round ' + last.toISOString().slice(0, 7) : '') + (big ? '' : ' (under $5M)'),
      pts: fp,
    })
  }
  if (sp == null) {
    money.push({
      good: size === 'small' ? false : null,
      text: (fp == null ? 'money not known — ' : 'size: ') + sizeText,
      pts: SIZE_POINTS[size],
    })
  }
  // A giant is held back from outreach: whatever its money says, it gets
  // the giant's points.
  if (b.giant) {
    for (const m of money) add(m.good, m.text, 0)
    add(false, 'giant (' + b.giant + ') — too big for now', GIANT_POINTS)
  } else {
    const best = money.reduce((a, m) => (m.pts > a.pts ? m : a), money[0])
    for (const m of money) add(m.good, m.text, m === best ? m.pts : 0)
  }

  // 2. Already sponsors college / music.
  // (Oct 7 2026: 20 → 15 to make room for category priority at 30; Nov 19
  // 2026: 15 → 25 — already paying for college or music is the best sign a
  // brand will buy. Not checked yet = a third, as before.)
  if (b.sponsorsCollege === true) add(true, 'already sponsors college / music', 25)
  else if (b.sponsorsCollege === false) add(false, 'no college / music sponsorships found', 0)
  else add(null, 'college / music sponsorships not checked', 8)

  // 3. Category priority (Leo's ranking; replaced "sells to 18–24").
  const pr = b.priority ?? priorityOf(b.category)
  add(pr === 'top' ? true : pr === 'middle' ? null : false,
    PRIORITY_WORD[pr] + ' priority category' + (pr === 'skip' ? ' — never picked automatically' : ''), PRIORITY_POINTS[pr])

  // 3a. Leo added it himself (the Add a brand chat or + Add brand): +5.
  const added = addedByLeo(b.source)
  if (added) add(true, 'added by you (' + added + ')', ADDED_POINTS)

  // 3b. Fits a student's day (student-fit.ts).
  const said = !!(String(b.about ?? '').trim() || String(b.topProducts ?? '').trim() || discoverWriteUp(b.notes))
  reasons.push(studentReason(studentUse(brandWriteUp(b), b.name), said))

  // People we can reach and the category's accept rate no longer count
  // (Nov 19 2026, the header): readiness and answering, not buying.

  // No cap: past 100 the best still rank against each other (the header).
  const score = Math.max(0, reasons.reduce((n, r) => n + r.points, 0))

  const us = normUs(b.usStatus)
  const biz = normBiz(b.bizStatus)
  // The one hard no Leo picked: confirmed not sold in the US.
  const ruledOut: string | null = us === 'no' ? 'not sold in the US' : null
  // Out of business / acquired: on the suggest-Archive list for Leo to
  // decide, never hidden on its own.
  const bizNote: string | null = biz === 'closed' ? 'out of business'
    : biz === 'acquired' ? 'acquired' + (b.acquiredBy ? ' by ' + b.acquiredBy : '') : null

  // Researched and nothing speaks for it — each signal known to be absent:
  // money looked up and under the bars, no college / music sponsorships
  // found, not a Top category. Unknowns are not "no": research that
  // found nothing never puts a brand on the list.
  const moneyKnown = b.salesCents != null && b.fundingCents != null
  const moneySignal = (b.salesCents != null && b.salesCents >= TOO_SMALL_SALES_CENTS)
    || (b.fundingCents != null && b.fundingCents >= BIG_FUNDING_CENTS)
  // A Top category (Leo's priority) is a signal on its own.
  const noSignals = !!toDate(b.researchedAt) && moneyKnown && !moneySignal && b.sponsorsCollege === false && pr !== 'top'
  const archiveWhy = ruledOut ?? bizNote ??
    (noSignals && score < LOW_FIT ? 'low fit (' + score + '), no signal: no budget or funding, no college / music sponsorships, not a Top category' : null)

  const small = isTooSmall({ ...b })
  return {
    score,
    priority: pr,
    size,
    tooSmall: small.tooSmall,
    tooSmallWhy: small.why,
    ruledOut,
    bizNote,
    archiveWhy,
    usUnknown: us == null,
    reasons,
  }
}

// One row of a pasted research import (Claude researches, Leo pastes).
// Accepts dollars in any common spelling; never invents a field that
// isn't there — a missing key leaves the brand's value as it is.
export interface ResearchRow {
  name: string
  website?: string | null
  salesCents?: number | null
  fundingCents?: number | null
  lastRoundAt?: string | null // YYYY-MM or YYYY-MM-DD
  usStatus?: UsStatus | null
  sponsorsCollege?: boolean | null
  sponsorNote?: string | null
  bizStatus?: BizStatus | null
  acquiredBy?: string | null
  note?: string | null
}

export const RESEARCH_KEYS = ['sales', 'funding', 'lastRound', 'us', 'sponsorsCollege', 'sponsorNote', 'status', 'acquiredBy', 'note', 'website'] as const

export function cleanResearchRow(raw: any): { row: ResearchRow | null; error: string | null } {
  if (!raw || typeof raw !== 'object') return { row: null, error: 'not an object' }
  const name = String(raw.name ?? raw.brand ?? '').trim()
  if (!name) return { row: null, error: 'no name' }
  const row: ResearchRow = { name }
  const has = (k: string) => Object.prototype.hasOwnProperty.call(raw, k) && raw[k] !== undefined

  if (has('sales')) {
    if (raw.sales === null || raw.sales === '') row.salesCents = null
    else {
      const c = dollarsToCents(raw.sales)
      if (c == null) return { row: null, error: name + ': sales "' + raw.sales + '" is not an amount' }
      row.salesCents = c
    }
  }
  if (has('funding')) {
    if (raw.funding === null || raw.funding === '') row.fundingCents = null
    else {
      const c = dollarsToCents(raw.funding)
      if (c == null) return { row: null, error: name + ': funding "' + raw.funding + '" is not an amount' }
      row.fundingCents = c
    }
  }
  if (has('lastRound')) {
    const s = raw.lastRound == null ? '' : String(raw.lastRound).trim()
    if (!s) row.lastRoundAt = null
    else {
      const day = /^\d{4}-\d{2}(-\d{2})?$/.test(s) ? (s.length === 7 ? s + '-01' : s) : ''
      const d = day ? new Date(day + 'T00:00:00Z') : null
      // A real calendar day: "2024-13" or "2024-02-30" is refused, not rolled over.
      if (!d || isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== day) {
        return { row: null, error: name + ': lastRound "' + s + '" — use YYYY-MM' }
      }
      row.lastRoundAt = day
    }
  }
  if (has('us')) {
    const u = raw.us == null || raw.us === '' || String(raw.us).toLowerCase() === 'unknown' ? null : normUs(raw.us)
    if (raw.us != null && raw.us !== '' && String(raw.us).toLowerCase() !== 'unknown' && u == null) return { row: null, error: name + ': us must be yes / no / unknown' }
    row.usStatus = u
  }
  if (has('sponsorsCollege')) {
    const v = raw.sponsorsCollege
    if (v === true || v === false || v === null) row.sponsorsCollege = v
    else {
      const s = String(v).trim().toLowerCase()
      if (s === 'yes' || s === 'true') row.sponsorsCollege = true
      else if (s === 'no' || s === 'false') row.sponsorsCollege = false
      else if (s === '' || s === 'unknown') row.sponsorsCollege = null
      else return { row: null, error: name + ': sponsorsCollege must be yes / no / unknown' }
    }
  }
  if (has('status')) {
    const s = raw.status == null || raw.status === '' ? null : normBiz(raw.status)
    if (raw.status != null && raw.status !== '' && s == null) return { row: null, error: name + ': status must be active / closed / acquired' }
    row.bizStatus = s
  }
  const text = (k: string, max: number) => has(k) ? (raw[k] == null ? null : String(raw[k]).trim().slice(0, max) || null) : undefined
  const sn = text('sponsorNote', 500); if (sn !== undefined) row.sponsorNote = sn
  const ab = text('acquiredBy', 120); if (ab !== undefined) row.acquiredBy = ab
  const nt = text('note', 1000); if (nt !== undefined) row.note = nt
  const ws = text('website', 300); if (ws !== undefined) row.website = ws
  return { row, error: null }
}
