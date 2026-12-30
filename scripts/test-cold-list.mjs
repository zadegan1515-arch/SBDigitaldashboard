// node scripts/test-cold-list.mjs — Email → Cold email outreach (Leo, Dec 30
// 2026; src/lib/cold-list.ts): who is on the list and in which pile, the two
// limits, who is ticked, and the marks of an upload made by hand.
import { execSync } from 'node:child_process'
import { mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'

const out = mkdtempSync(join(tmpdir(), 'cold-test-'))
execSync('npx tsc src/lib/cold-list.ts --outDir ' + out + ' --target es2020 --module esnext --moduleResolution bundler --skipLibCheck', { stdio: 'inherit' })
for (const f of readdirSync(out).filter(f => f.endsWith('.js'))) {
  const p = join(out, f)
  writeFileSync(p, readFileSync(p, 'utf8').replace(/from '(\.\/[^']+)'/g, "from '$1.js'"))
}
const C = await import(pathToFileURL(join(out, 'cold-list.js')).href)
let n = 0
const t = (name, fn) => { fn(); n++; console.log('  ok — ' + name) }

const now = new Date('2026-12-30T17:00:00Z')
const ago = d => new Date(now.getTime() - d * 864e5).toISOString()
const p = (id, o) => ({ contactId: id, name: id, first: id, last: 'X', title: null, linkedinUrl: null, email: null, brandId: 'b1', brandName: 'Beta', category: 'beauty', group: 'noaccept', lastAt: ago(30), by: 'zach', invitedAt: ago(30), rank: 0, ...o })
const piles = r => Object.fromEntries(r.rows.map(x => [x.contactId, x.pile]))

t('only people who never accepted or answered; an email on file = ready, none = find', () => {
  const r = C.planCold([p('a', { email: 'A@Beta.com' }), p('b'), p('q', { group: 'quiet' }), p('w', { group: 'working' }), p('f', { group: 'fresh' }), p('s', { stopped: true }), p('b')], { now })
  assert.deepEqual(piles(r), { a: 'ready', b: 'find' })
  assert.equal(r.rows.find(x => x.contactId === 'a').email, 'a@beta.com')
  assert.deepEqual(r.counts, { ready: 1, find: 1, wait: 0, cap: 0 })
})
t('an invite under a week old waits; a withdrawn one doesn’t', () => {
  const r = C.planCold([p('new', { invitedAt: ago(6), email: 'n@beta.com' }), p('week', { invitedAt: ago(7) }), p('gone', { invitedAt: null })], { now })
  assert.deepEqual(piles(r), { new: 'wait', week: 'find', gone: 'find' })
  assert.equal(r.rows.find(x => x.contactId === 'new').tick, false)
})
t('five a brand: usable emails first, then the stronger title; earlier uploads use places', () => {
  const people = [p('l1', { rank: 1 }), p('l2', { rank: 3 }), p('l3', { rank: 2 }), p('e1', { email: 'e1@beta.com' }), p('e2', { email: 'e2@beta.com' }), p('e3', { email: 'e3@beta.com' }), p('box', { email: 'info@beta.com', rank: 9 })]
  assert.deepEqual(piles(C.planCold(people, { now })), { l1: 'cap', l2: 'find', l3: 'find', e1: 'ready', e2: 'ready', e3: 'ready', box: 'cap' })
  const r = C.planCold(people, { now, taken: new Map([['b1', 4]]) })
  assert.equal(r.counts.ready + r.counts.find, 1)
  assert.equal(C.planCold(people, { now, taken: new Map([['b1', 6]]) }).counts.cap, 7)
})
t('unticked: a shared inbox and an address the finder couldn’t verify; one address once', () => {
  const r = C.planCold([p('i', { email: 'info@beta.com' }), p('u', { email: 'u@beta.com', notes: 'Email added from Instantly’s file, Dec 30, 2026 (not verified)' }), p('v', { email: 'v@beta.com', notes: 'Email added from Instantly’s file, Dec 30, 2026 (verified)' }), p('v2', { email: 'V@beta.com' })], { now })
  assert.deepEqual(r.rows.map(x => [x.contactId, x.tick]).sort(), [['i', false], ['u', false], ['v', true]])
})
t('drinks and hydration first', () => {
  const r = C.planCold([p('a', { brandId: 'x', brandName: 'Aaa' }), p('h', { brandId: 'y', brandName: 'Zed', category: 'electrolytes' }), p('d', { brandId: 'z', brandName: 'Mid', category: 'beverage' })], { now })
  assert.deepEqual(r.rows.map(x => x.contactId), ['d', 'h', 'a'])
})
t('marks: junk dropped, the last upload is everyone marked at that moment', () => {
  assert.deepEqual(C.cleanColdMarks([1]), {}); assert.deepEqual(C.cleanColdMarks({ a: 'x', b: null }), {})
  const m = C.cleanColdMarks({ a: { at: '1', brandId: 'b', email: 'a@x.co' }, b: { at: '2', by: 'leo', brandId: 'b', email: '' }, c: { at: '2', by: 'leo', brandId: 'b', email: '' } })
  assert.deepEqual(C.lastMarked(m), { at: '2', by: 'leo', ids: ['b', 'c'] })
  assert.equal(C.lastMarked({}), null)
})
console.log(`\ncold list: all ${n} passed`)
