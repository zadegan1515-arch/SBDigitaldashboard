// src/lib/outreach-days.ts
//
// Outreach → LinkedIn's row of days (Leo, Dec 1 2026: "a button on this tab
// to toggle between days. I should be able to click on Tuesday, Wednesday, or
// Thursday of this week or of next week, or whatever, to see what people are
// going out and what brands are going out").
//
// Pure here: which days the row offers, and how a day reads as brands and
// people — a coming day from the Schedule's own answer for it (so the two
// never disagree), a day gone by from the invites dated that day. route.ts
// (getOutreachDays) loads the rows and asks here.
// node scripts/test-outreach-days.mjs

import { weekStart, weekDayKeys } from './week-bank'

export type DayWhen = 'past' | 'today' | 'coming' | 'off'
export type DayWhich = 'this' | 'next' | 'later'
export type RowDay = { date: string; which: DayWhich; when: DayWhen }

function shift(key: string, n: number): string {
  return new Date(new Date(`${key}T12:00:00Z`).getTime() + n * 864e5).toISOString().slice(0, 10)
}

// The days the row offers, in date order: this week (Monday to Sunday, New
// York) and the next — every sending day in them, gone by, today or coming —
// then any later day the Schedule already shows (something is planned on it).
//   wasSending  a sending day by the calendar as it was on that day (Tue–Thu,
//               days Leo opened, minus days he took off)
//   regular     one of the three weekdays, whatever was taken off: a Tue–Thu
//               that isn't a sending day was taken off, and says so
//   sentOn      invites went out that day (a day gone by with sends shows
//               even if it wasn't a sending day — they were sent)
//   planned     the Schedule's own days
// Today is in the row only when it is a sending day: the tab's Today button
// is the live list either way.
export function rowDays(o: {
  today: string
  wasSending: (key: string) => boolean
  regular?: (key: string) => boolean
  sentOn?: (key: string) => boolean
  planned?: string[]
}): RowDay[] {
  const thisStart = weekStart(o.today)
  const nextStart = shift(thisStart, 7)
  const out: RowDay[] = []
  const add = (date: string, which: DayWhich) => {
    const sending = o.wasSending(date)
    if (date < o.today) {
      if (sending || o.sentOn?.(date)) out.push({ date, which, when: 'past' })
      else if (o.regular?.(date)) out.push({ date, which, when: 'off' })
    } else if (date === o.today) {
      if (sending) out.push({ date, which, when: 'today' })
      else if (o.regular?.(date)) out.push({ date, which, when: 'off' })
    } else if (sending) out.push({ date, which, when: 'coming' })
    else if (o.regular?.(date)) out.push({ date, which, when: 'off' })
  }
  for (const k of weekDayKeys(thisStart)) add(k, 'this')
  for (const k of weekDayKeys(nextStart)) add(k, 'next')
  const lastShown = shift(nextStart, 6)
  for (const k of [...new Set(o.planned ?? [])].sort()) {
    if (k > lastShown && o.wasSending(k)) out.push({ date: k, which: 'later', when: 'coming' })
  }
  return out
}

// ── A coming day ─────────────────────────────────────────────────────
// What the Schedule answers for a day (getOutreachPlan's days[]): the brands
// planned on it as cards (who goes, or it waits past the day's room, or why
// nobody will), then the day's own picks (rows).
export type PlanPerson = { name: string; title: string | null }
export type SchedPinned = {
  id: string; name: string; category?: string | null
  state: string; going?: number; waits?: string | null
  reasonText?: string | null; carriedFrom?: string | null
  sittingEnds?: boolean; restsUntil?: string | null
  people?: PlanPerson[]
}
export type SchedRow = { id: string; name: string; category?: string | null; going?: number; later?: number; people?: PlanPerson[] }
export type SchedDay = {
  date: string; category?: string | null; auto?: boolean; list?: boolean; extra?: boolean
  cap?: number; total?: number; sent?: number
  pinned?: SchedPinned[]; brands?: SchedRow[]
}

export type DayPerson = { name: string; title: string | null; contactId: string | null; linkedinUrl: string | null; status?: string }
export type DayBrand = {
  id: string; name: string; category: string | null
  // planned = put on the day (Week plan, the Schedule, carried over);
  // auto = the day's own pick, which can still change; sent = went out.
  how: 'planned' | 'auto' | 'sent'
  // going = goes out that day; waits = planned there but past the day's
  // room, so it moves on; blocked = planned there and nobody will go.
  state: 'going' | 'waits' | 'blocked' | 'sent'
  going: number
  waitsTo: string | null
  // Waiting on the one day for the rest of its first outreach: after it, it rests.
  restEnds: boolean
  restsUntil: string | null
  why: string | null
  carriedFrom: string | null
  // More of its people than the day has room for (a part fill).
  later: number
  people: DayPerson[]
}
export type DayCounts = { people: number; brands: number; waiting: number; blocked: number }

type Link = (brandId: string, p: PlanPerson) => DayPerson

// The brands of a coming day in the order they go: the planned ones in plan
// order, then the day's own picks. `people` counts who goes (never a brand
// that waits or won't go).
export function comingDay(d: SchedDay, link: Link): DayCounts & { rows: DayBrand[] } {
  const rows: DayBrand[] = []
  const seen = new Set<string>()
  for (const p of d.pinned ?? []) {
    if (seen.has(p.id)) continue
    seen.add(p.id)
    const going = p.state === 'going'
    const state: DayBrand['state'] = going ? (p.waits ? 'waits' : 'going') : p.state === 'sent' ? 'sent' : 'blocked'
    rows.push({
      id: p.id, name: p.name, category: p.category ?? null, how: 'planned', state,
      going: going ? Number(p.going) || 0 : 0,
      waitsTo: going && p.waits && p.waits !== 'later' ? p.waits : null,
      restEnds: !!(going && p.waits && p.sittingEnds), restsUntil: going && p.waits && p.sittingEnds ? p.restsUntil ?? null : null,
      why: state === 'blocked' ? p.reasonText ?? 'Nobody to invite.' : null,
      carriedFrom: p.carriedFrom ?? null, later: 0,
      people: (p.people ?? []).map(x => link(p.id, x)),
    })
  }
  for (const r of d.brands ?? []) {
    if (seen.has(r.id)) continue
    seen.add(r.id)
    rows.push({
      id: r.id, name: r.name, category: r.category ?? null, how: 'auto', state: 'going',
      going: Number(r.going) || 0, waitsTo: null, restEnds: false, restsUntil: null, why: null,
      carriedFrom: null, later: Number(r.later) || 0,
      people: (r.people ?? []).map(x => link(r.id, x)),
    })
  }
  const goingRows = rows.filter(r => r.state === 'going')
  return {
    people: goingRows.reduce((n, r) => n + r.going, 0),
    brands: goingRows.length,
    waiting: rows.filter(r => r.state === 'waits').length,
    blocked: rows.filter(r => r.state === 'blocked').length,
    rows,
  }
}

// ── A day gone by ────────────────────────────────────────────────────
// The invites dated that day, by brand in the order they went (the "What
// went out" rule: any status now — someone who accepted since still went
// out that day).
export type SentRow = {
  brandId: string; brandName: string; category: string | null
  contactId: string | null; name: string; title: string | null; linkedinUrl: string | null
  status: string
}
export function pastDay(sent: SentRow[]): DayCounts & { rows: DayBrand[] } {
  const by = new Map<string, DayBrand>()
  for (const t of sent) {
    let b = by.get(t.brandId)
    if (!b) {
      b = {
        id: t.brandId, name: t.brandName, category: t.category ?? null, how: 'sent', state: 'sent',
        going: 0, waitsTo: null, restEnds: false, restsUntil: null, why: null, carriedFrom: null, later: 0, people: [],
      }
      by.set(t.brandId, b)
    }
    b.going += 1
    b.people.push({ name: t.name, title: t.title ?? null, contactId: t.contactId, linkedinUrl: t.linkedinUrl ?? null, status: t.status })
  }
  const rows = [...by.values()]
  return { people: sent.length, brands: rows.length, waiting: 0, blocked: 0, rows }
}

// Whose link a named person is: the Schedule names people off the brand's
// own contacts, so the name (and the title, when two share a name) finds
// them. Nobody by that name = no link, never a guess.
export function findContact<C extends { id: string; name: string; title: string | null }>(contacts: C[], p: PlanPerson): C | null {
  const named = contacts.filter(c => c.name === p.name)
  if (named.length <= 1) return named[0] ?? null
  return named.find(c => (c.title ?? null) === (p.title ?? null)) ?? named[0]
}
