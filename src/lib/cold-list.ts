// Email → Cold email outreach (Leo, Dec 30 2026: "pull the list of people that
// we've reached out to but who haven't responded to us or accepted us … make
// it a tab in the command center called “Cold email outreach” … so that we can
// input it into Instantly"). Who is on the list, and in which pile:
//   ready  an address is on file → the file for an Instantly campaign
//   find   no address yet → the file for an Instantly list, which finds them
//   wait   invited under WAIT_DAYS ago
//   cap    past PUSH_PER_BRAND people at the brand
// The people come from find-emails.ts (group 'noaccept'); the two limits are
// the ones a send to Instantly uses (instantly.ts). A brand's places go to
// the people with a usable address first — looking one up costs a credit —
// then the stronger title.
//
// Pure. node scripts/test-cold-list.mjs

import { cleanEmail, looksLikeEmail, type FindRow } from './find-emails'
import { isRoleInbox } from './same-person'
import { emailSource, PUSH_PER_BRAND, SOURCE_WORDS, WAIT_DAYS } from './instantly'

// Beverage and hydration go first (Leo, Dec 30 2026).
export const FIRST_CATEGORIES = ['beverage', 'electrolytes']

export type ColdIn = FindRow & { rank?: number; notes?: string | null; stopped?: boolean }
export type ColdPile = 'ready' | 'find' | 'wait' | 'cap'
export type ColdRow<T> = T & { pile: ColdPile; tick: boolean; note: string }

export function planCold<T extends ColdIn>(people: T[], opts: { now?: Date; taken?: Map<string, number> } = {}): { rows: Array<ColdRow<T>>; counts: Record<ColdPile, number> } {
  const now = (opts.now ?? new Date()).getTime()
  const seenMail = new Set<string>(), seen = new Set<string>()
  const rows: Array<ColdRow<T>> = []
  for (const p of people) {
    if (p.group !== 'noaccept' || p.stopped || seen.has(p.contactId)) continue
    seen.add(p.contactId)
    const has = !!p.email && looksLikeEmail(p.email)
    const email = has ? cleanEmail(p.email) : null
    if (email) { if (seenMail.has(email)) continue; seenMail.add(email) }
    const src = emailSource(p.notes)
    const role = !!email && isRoleInbox(email)
    const row = { ...p, email, pile: (has ? 'ready' : 'find') as ColdPile, tick: has && !role && src !== 'unverified', note: !has ? '' : role ? 'A shared inbox, not a person' : SOURCE_WORDS[src] }
    const invited = p.invitedAt ? new Date(p.invitedAt).getTime() : NaN
    if (invited + WAIT_DAYS * 864e5 > now) { row.pile = 'wait'; row.tick = false }
    rows.push(row)
  }
  const byBrand = new Map<string, Array<ColdRow<T>>>()
  for (const r of rows) if (r.pile !== 'wait') byBrand.set(r.brandId, [...(byBrand.get(r.brandId) ?? []), r])
  for (const [brandId, mine] of byBrand) {
    // A usable address, then someone to look up, then an address nobody should lean on.
    const order = [...mine].sort((a, b) => place(b) - place(a) || (b.rank ?? 0) - (a.rank ?? 0))
    for (const r of order.slice(Math.max(0, PUSH_PER_BRAND - (opts.taken?.get(brandId) ?? 0)))) { r.pile = 'cap'; r.tick = false }
  }
  const first = (r: ColdRow<T>) => (FIRST_CATEGORIES.includes(String(r.category)) ? 0 : 1)
  rows.sort((a, b) => first(a) - first(b) || a.brandName.localeCompare(b.brandName) || (b.rank ?? 0) - (a.rank ?? 0) || a.name.localeCompare(b.name))
  const counts: Record<ColdPile, number> = { ready: 0, find: 0, wait: 0, cap: 0 }
  for (const r of rows) counts[r.pile] += 1
  return { rows, counts }
}
const place = (r: { pile: ColdPile; tick: boolean }) => (r.tick ? 2 : r.pile === 'find' ? 1 : 0)

// ---- who was uploaded to Instantly by hand ----------------------------
// A .csv uploaded in Instantly tells the dashboard nothing, so the person who
// uploaded it says so here (Setting MARKS_KEY): they leave the list, use up
// their brand's places, and are watched — someone who accepts or answers on
// LinkedIn since is named, to be taken out in Instantly by hand.
export const MARKS_KEY = 'coldUploaded'
export type ColdMark = { at: string; by: string | null; brandId: string; email: string; out?: string }
export type ColdMarks = Record<string, ColdMark>

export function cleanColdMarks(v: unknown): ColdMarks {
  const out: ColdMarks = {}
  if (v && typeof v === 'object' && !Array.isArray(v)) for (const [id, m] of Object.entries(v as Record<string, any>)) {
    if (m && typeof m.at === 'string' && typeof m.brandId === 'string') out[id] = { at: m.at, by: m.by ?? null, brandId: m.brandId, email: String(m.email ?? ''), ...(m.out ? { out: String(m.out) } : {}) }
  }
  return out
}
// The last upload marked: everyone marked at that moment.
export function lastMarked(marks: ColdMarks): { at: string; by: string | null; ids: string[] } | null {
  const at = Object.values(marks).map(m => m.at).sort().pop()
  if (!at) return null
  const ids = Object.keys(marks).filter(id => marks[id].at === at)
  return { at, by: marks[ids[0]].by, ids }
}
