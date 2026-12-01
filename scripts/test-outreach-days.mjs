// scripts/test-outreach-days.mjs — guards src/lib/outreach-days.ts (Outreach →
// LinkedIn's row of days; Leo, Dec 1 2026: "click on Tuesday, Wednesday, or
// Thursday of this week or of next week … to see what people are going out
// and what brands are going out").
//
// Pinned here: which days the row offers (this week and next, a day gone by,
// today only when it sends, a day taken off, a later day only when something
// is planned on it); how a coming day reads from the Schedule's answer (the
// planned brands in plan order then the day's own picks; a brand that waits
// or won't go is listed and never counted); how a day gone by reads from its
// invites; and whose link a named person gets.
// Run: node scripts/test-outreach-days.mjs

import { execSync } from 'node:child_process'
import { mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

const out = mkdtempSync(join(tmpdir(), 'outreach-days-test-'))
execSync(
  'npx tsc src/lib/outreach-days.ts --outDir ' + out +
  ' --target es2020 --module esnext --moduleResolution bundler --skipLibCheck',
  { stdio: 'inherit' },
)
// Node wants the extension on a relative import; tsc leaves it off.
for (const f of readdirSync(out).filter(f => f.endsWith('.js'))) {
  const p = join(out, f)
  writeFileSync(p, readFileSync(p, 'utf8').replace(/from '(\.\/[^']+)'/g, "from '$1.js'"))
}
const D = await import(pathToFileURL(join(out, 'outreach-days.js')).href)

let pass = 0, fail = 0
const is = (label, got, want) => {
  if (JSON.stringify(got) === JSON.stringify(want)) { pass++; return }
  fail++; console.log('✗', label, '— got', JSON.stringify(got), 'want', JSON.stringify(want))
}

// ---- which days ---------------------------------------------------------
const dow = k => new Date(k + 'T12:00:00Z').getUTCDay()
const tueThu = k => [2, 3, 4].includes(dow(k))
const short = rows => rows.map(r => `${r.date.slice(5)} ${r.which} ${r.when}`)

// Monday Nov 30 2026: nothing gone by, six days ahead.
is('a Monday: this week and next, all coming',
  short(D.rowDays({ today: '2026-11-30', wasSending: tueThu, regular: tueThu })),
  ['12-01 this coming', '12-02 this coming', '12-03 this coming', '12-08 next coming', '12-09 next coming', '12-10 next coming'])

// Wednesday: Tuesday went, today sends, Thursday and next week are coming.
is('a Wednesday: Tuesday gone by, today, the rest coming',
  short(D.rowDays({ today: '2026-12-02', wasSending: tueThu, regular: tueThu })),
  ['12-01 this past', '12-02 this today', '12-03 this coming', '12-08 next coming', '12-09 next coming', '12-10 next coming'])

// Friday: the week's three days are gone by; today isn't a sending day, so
// it has no button (the Today chip is the live list).
is('a Friday: three days gone by, next week coming, no button for today',
  short(D.rowDays({ today: '2026-12-04', wasSending: tueThu, regular: tueThu })),
  ['12-01 this past', '12-02 this past', '12-03 this past', '12-08 next coming', '12-09 next coming', '12-10 next coming'])

// Sunday still belongs to the week that started on Monday.
is('a Sunday is the end of this week',
  short(D.rowDays({ today: '2026-12-06', wasSending: tueThu, regular: tueThu })).slice(0, 4),
  ['12-01 this past', '12-02 this past', '12-03 this past', '12-08 next coming'])

// An extra Friday Leo opened, and a Thursday he took off (Dec 24).
const xmas = k => (k === '2026-12-24' ? false : k === '2026-12-18' ? true : tueThu(k))
is('an extra day shows; a day taken off says so',
  short(D.rowDays({ today: '2026-12-14', wasSending: xmas, regular: tueThu })),
  ['12-15 this coming', '12-16 this coming', '12-17 this coming', '12-18 this coming', '12-22 next coming', '12-23 next coming', '12-24 next off'])
is('a day taken off that has gone by still says off',
  short(D.rowDays({ today: '2026-12-25', wasSending: xmas, regular: tueThu })).slice(0, 3),
  ['12-22 this past', '12-23 this past', '12-24 this off'])
is('without the weekday rule a day off is just absent',
  short(D.rowDays({ today: '2026-12-21', wasSending: xmas })).slice(0, 3),
  ['12-22 this coming', '12-23 this coming', '12-29 next coming'])

// Invites logged on a day that wasn't a sending day (a Monday, by hand):
// they went out, so the day shows.
is('a day gone by with sends shows though it was no sending day',
  short(D.rowDays({ today: '2026-12-02', wasSending: tueThu, regular: tueThu, sentOn: k => k === '2026-11-30' })).slice(0, 3),
  ['11-30 this past', '12-01 this past', '12-02 this today'])
// Today off (taken off, or a Monday): never a "today" button.
is('today taken off reads off',
  short(D.rowDays({ today: '2026-12-24', wasSending: xmas, regular: tueThu })).filter(x => x.startsWith('12-24')),
  ['12-24 this off'])

// A day planned further out than next week shows as Later; one inside the
// two weeks isn't listed twice; a planned day that isn't a sending day never.
is('a later planned day is listed once, after next week',
  short(D.rowDays({ today: '2026-11-30', wasSending: tueThu, regular: tueThu, planned: ['2026-12-08', '2026-12-15', '2026-12-15', '2026-12-18'] })).slice(-2),
  ['12-10 next coming', '12-15 later coming'])

// ---- a coming day -------------------------------------------------------
const link = (brandId, p) => ({ name: p.name, title: p.title ?? null, contactId: brandId + ':' + p.name, linkedinUrl: null })
const day = {
  date: '2026-12-02', category: 'bestfit', cap: 35, total: 9,
  pinned: [
    { id: 'a', name: 'Alpha', category: 'energy', state: 'going', going: 3, carriedFrom: '2026-12-01', people: [{ name: 'Ann', title: 'CMO' }, { name: 'Abe', title: null }, { name: 'Al', title: 'Events' }] },
    { id: 'w', name: 'Waity', state: 'going', going: 4, waits: '2026-12-03', people: [{ name: 'Wes', title: 'VP' }] },
    { id: 'r', name: 'Resty', state: 'going', going: 2, waits: '2026-12-03', sittingEnds: true, restsUntil: 'Wed Dec 9', people: [] },
    { id: 'l', name: 'Latey', state: 'going', going: 1, waits: 'later', people: [] },
    { id: 'x', name: 'Blocked Co', state: 'blocked', going: 0, reasonText: 'Nobody on file yet.', people: [] },
    { id: 'a', name: 'Alpha again', state: 'going', going: 9, people: [] },
  ],
  brands: [
    { id: 'b', name: 'Beta', category: 'nicotine', going: 6, later: 2, people: [{ name: 'Bo', title: 'Founder' }] },
    { id: 'a', name: 'Alpha (row)', going: 5, people: [] },
  ],
}
const c = D.comingDay(day, link)
is('the order they go: planned in plan order, then the day’s own picks', c.rows.map(r => r.id), ['a', 'w', 'r', 'l', 'x', 'b'])
is('how each got there', c.rows.map(r => r.how), ['planned', 'planned', 'planned', 'planned', 'planned', 'auto'])
is('going / waits / blocked', c.rows.map(r => r.state), ['going', 'waits', 'waits', 'waits', 'blocked', 'going'])
is('only who goes is counted', [c.people, c.brands, c.waiting, c.blocked], [9, 2, 3, 1])
is('a brand that waits says where to', c.rows.map(r => r.waitsTo), [null, '2026-12-03', '2026-12-03', null, null, null])
is('one waiting for the rest of its first outreach says it rests', [c.rows[2].restEnds, c.rows[2].restsUntil, c.rows[1].restEnds], [true, 'Wed Dec 9', false])
is('a blocked brand says why, and counts nobody', [c.rows[4].why, c.rows[4].going], ['Nobody on file yet.', 0])
is('carried over', [c.rows[0].carriedFrom, c.rows[5].carriedFrom], ['2026-12-01', null])
is('a part fill leaves people for next time', [c.rows[5].going, c.rows[5].later], [6, 2])
is('people keep their order and get a link', c.rows[0].people.map(p => [p.name, p.title, p.contactId]), [['Ann', 'CMO', 'a:Ann'], ['Abe', null, 'a:Abe'], ['Al', 'Events', 'a:Al']])
is('an empty day', D.comingDay({ date: '2026-12-09' }, link), { people: 0, brands: 0, waiting: 0, blocked: 0, rows: [] })
// A card with no state said (an older shape) never reads as going.
is('an unknown state is not going', D.comingDay({ date: 'd', pinned: [{ id: 'q', name: 'Q', state: 'weird', going: 3 }] }, link).rows.map(r => [r.state, r.going, r.why]), [['blocked', 0, 'Nobody to invite.']])
// Today's own card states (sent) pass through and are never "going".
is('a brand that already went is neither going nor blocked', D.comingDay({ date: 'd', pinned: [{ id: 's', name: 'S', state: 'sent', going: 0 }] }, link).rows.map(r => [r.state, r.why]), [['sent', null]])

// ---- a day gone by ------------------------------------------------------
const sent = [
  { brandId: 'a', brandName: 'Alpha', category: 'energy', contactId: 'c1', name: 'Ann', title: 'CMO', linkedinUrl: 'https://l/ann', status: 'accepted' },
  { brandId: 'b', brandName: 'Beta', category: null, contactId: 'c2', name: 'Bo', title: null, linkedinUrl: null, status: 'sent' },
  { brandId: 'a', brandName: 'Alpha', category: 'energy', contactId: 'c3', name: 'Abe', title: 'Events', linkedinUrl: null, status: 'withdrawn' },
]
const p = D.pastDay(sent)
is('by brand in the order they went', p.rows.map(r => [r.id, r.going, r.how, r.state]), [['a', 2, 'sent', 'sent'], ['b', 1, 'sent', 'sent']])
is('everyone is counted, whatever became of the invite', [p.people, p.brands, p.waiting, p.blocked], [3, 2, 0, 0])
is('each person with what became of them', p.rows[0].people.map(x => [x.name, x.status, x.linkedinUrl]), [['Ann', 'accepted', 'https://l/ann'], ['Abe', 'withdrawn', null]])
is('nothing sent', D.pastDay([]), { people: 0, brands: 0, waiting: 0, blocked: 0, rows: [] })

// ---- whose link ---------------------------------------------------------
const cs = [
  { id: '1', name: 'Dana Cruz', title: 'CMO' }, { id: '2', name: 'Sam Lee', title: 'Events' },
  { id: '3', name: 'Sam Lee', title: 'Founder' }, { id: '4', name: 'No Title', title: null },
]
is('by name', D.findContact(cs, { name: 'Dana Cruz', title: 'whatever' })?.id, '1')
is('two of a name: the title decides', D.findContact(cs, { name: 'Sam Lee', title: 'Founder' })?.id, '3')
is('two of a name and no title match: the first', D.findContact(cs, { name: 'Sam Lee', title: 'COO' })?.id, '2')
is('no title on file', D.findContact(cs, { name: 'No Title', title: null })?.id, '4')
is('nobody by that name: no link, never a guess', D.findContact(cs, { name: 'Sam', title: 'Events' }), null)

console.log(fail ? `\n${fail} failed, ${pass} passed` : `outreach-days: ${pass} checks passed`)
process.exit(fail ? 1 : 0)
