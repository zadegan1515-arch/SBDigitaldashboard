// src/lib/claude-day.ts
//
// Claude's day (Leo, Oct 14 2026: "at the end of each day i want a review of
// everything that was updated through claude"). Home → Claude's day: what
// Claude shipped to the site (its commits on main), what it changed in the
// data (every write a Claude session made through /api/data with the
// dashboard token, logged as a ClaudeAction), what the sessions logged, and
// what they need from Leo. Opens by itself after 5pm New York.
//
// Pure here: which calls are changes and how they read, and how a commit
// reads. /api/data logs and reads. node scripts/test-claude-day.mjs

// Reads, never logged (a preview or stale answer isn't a change either):
// a read verb followed by a capital (getBrand — not mergePeople), or one of
// the read-only handlers by its whole name.
const READ_VERB = /^(?:get|list|search|find|read|load|preview|count)[A-Z]/
const READ_NAMES = new Set(['claudeDay', 'dayRecap', 'weeklyScore', 'staleDeals', 'todaySendList', 'zachTodo', 'categoryReach', 'categoryBrands',
  'categoryCoverage', 'outcomeTable', 'fillSchedule', 'fillNeeds', 'liRunDetail', 'linkedinPeople', 'suggestForDay', 'sentByCompany', 'secondTryBrands',
  'boardCodeLookup', 'sponsorUrl', 'segmentsOverview', 'audienceEventStats', 'appVersion', 'researchList', 'planDayChoices', 'nextBestBrands',
  'staleInvites', 'repliedOverview', 'buyerCoverage', 'brandLookup', 'brandTimeline', 'brandStock', 'brandPlanLine', 'scheduleStamp',
  'suMatchQueue', 'sheetStatus', 'whoAmI', 'me', 'findDuplicates', 'sponsorReport', 'search', 'checkEmailReplies',
  'weekBank', 'weekBankBrowse', 'reachedBrands', 'brandSupply', 'outreachTracker', 'talksLog', 'zachOverview', 'apiGuide', 'noAnswerList', 'coldEmailList', 'instantlyStatus', 'emailCoverage'])
// Elizabeth's tab (rep-outreach.ts): its reads, and the opening of her day
// (elToday makes the day's list by itself, like the page opening it).
for (const fn of ['elToday', 'elWeek', 'elFollow', 'elResults', 'elBrand', 'elSearch', 'elTemplates']) READ_NAMES.add(fn)
const isRead = (fn: string) => READ_VERB.test(fn) || READ_NAMES.has(fn)
// A stored action that is really a read (logged before the rules knew its
// name): Claude's day leaves it out.
export function isReadAction(fn: string): boolean {
  return isRead(String(fn || ''))
}

// Calls that change only with confirm / apply; without it they preview.
const NEEDS_YES: Record<string, string[]> = {
  planWeek: ['apply'], fitArchive: ['apply', 'confirm'], refileCategories: ['apply', 'confirm'],
  deleteBrand: ['confirm'], mergeBrands: ['confirm'], weekSpread: ['apply'],
  elSpread: ['apply'], elSpreadUndo: ['confirm'], elTakeOff: ['confirm'],
  deleteTalksEvent: ['confirm'], removeReferral: ['confirm'],
  saveFoundEmails: ['confirm'], undoFoundEmails: ['confirm'],
  saveBrandWebsites: ['confirm'], undoBrandWebsites: ['confirm'],
  sendToInstantly: ['confirm'], undoSendToInstantly: ['confirm'],
  removePeople: ['confirm'], undoRemovePeople: ['confirm'],
  skipWeek: ['confirm'], undoSkipWeek: ['confirm'], removeDay: ['confirm'],
}
// Calls that preview unless told preview: false.
const PREVIEW_BY_DEFAULT = new Set(['researchImport', 'researchUndo', 'deadWeight', 'deadWeightUndo'])

// The work-log itself shows on the review as "What Claude did"; a chat
// logging where it stands (chatLog) is the "Your chats" card.
const NOT_SHOWN = new Set(['addWorkLog', 'chatLog'])

const s = (v: unknown, n = 60) => {
  const t = String(v ?? '').replace(/\s+/g, ' ').trim()
  return t.length > n ? t.slice(0, n - 1) + '…' : t
}
const count = (v: unknown) => (Array.isArray(v) ? v.length : 0)
const plural = (n: number, one: string, many = one + 's') => n + ' ' + (n === 1 ? one : many)

// camelCase handler name → words ("setCategoryPriority" → "Set category priority").
export function fnWords(fn: string): string {
  const w = String(fn || '').replace(/([a-z0-9])([A-Z])/g, '$1 $2').toLowerCase().trim()
  return w ? w.charAt(0).toUpperCase() + w.slice(1) : 'Did something'
}

// What a Claude call changed, in words; null = nothing to show (a read, a
// preview, a refusal, the work log).
export function actionText(fn: string, args: any, result: any): string | null {
  if (!fn || isRead(fn) || NOT_SHOWN.has(fn)) return null
  const a = args && typeof args === 'object' ? args : {}
  const r = result && typeof result === 'object' ? result : {}
  if (a.preview === true || a.dryRun === true || r.preview === true || r.applied === false || r.stale === true || r.noop) return null
  // Refusals and previews that say so in their own words.
  if (r.ok === false || r.deleted === false || r.merged === false || r.queued === false) return null
  if (PREVIEW_BY_DEFAULT.has(fn) && a.preview !== false) return null
  const yes = NEEDS_YES[fn]
  if (yes && !yes.some(k => a[k])) return null
  const brand = s(r.brand?.name || r.brandName || r.name || a.name || a.brandName || '')
  switch (fn) {
    case 'combineParent': return `Combined ${s(a.parent)}'s brands into one${count(r.brands) ? ' (' + plural(count(r.brands), 'brand') + ')' : ''}`
    case 'undoCombineParent': return `Took back the ${s(a.parent || r.parent || '')} combine`.replace(/ {2,}/g, ' ')
    case 'mergePeople': return `Merged people on file twice${brand ? ' at ' + brand : ''}`
    case 'undoMergePeople': return 'Took back a merge of people on file twice'
    case 'removePeople': return `Removed ${plural(Number(r.removed) || 0, 'person', 'people')} from ${brand || 'a brand'}${count(r.people) ? ' (' + s((r.people as string[]).join(', '), 90) + ')' : ''}`
    case 'undoRemovePeople': return `Put ${plural(Number(r.back) || 0, 'person', 'people')} back on ${brand || 'a brand'}`
    case 'chatAddBrand': return `Added ${s(r.brand?.name || a.brand?.name || 'a brand')} from the Add a brand chat${r.factsWritten ? ' (with its facts)' : ''}`
    case 'researchStage': return `Staged Brand Fit research for ${plural(count(a.rows), 'brand')} — waiting for your review`
    case 'researchImport': return `Saved reviewed Brand Fit facts for ${plural(Number(r.updated ?? r.applied ?? r.saved ?? count(a.brands)) || 0, 'brand')}`
    case 'importContacts': return `Added ${plural(Number(r.added ?? r.created ?? count(a.rows)) || 0, 'person', 'people')}${a.source ? ' (' + s(a.source, 20) + ')' : ''}`
    case 'reviewNewBrands': return `${a.action === 'archive' ? 'Archived' : 'Kept'} ${plural(count(a.ids), 'brand')} from New from LinkedIn`
    case 'saveHandTemplate': return `Saved the ${s(a.kind || 'email')} message template on Zach's list`
    case 'saveFoundEmails': return `Saved ${plural(Number(r.saved) || 0, 'email')} from ${a.tool === 'Instantly' ? 'Instantly' : 'Hunter'}'s file`
    case 'coldBoardLinks': return null
    case 'markInInstantly': return Number(r.marked) ? `Marked ${plural(Number(r.marked), 'person', 'people')} as ${r.out ? 'taken out of' : 'uploaded to'} Instantly` : null
    case 'undoMarkInInstantly': return `Put ${plural(Number(r.removed) || 0, 'person', 'people')} back on the cold email list`
    case 'saveBrandWebsites': return `Filled in the website of ${plural(Number(r.saved) || 0, 'brand')}`
    case 'undoBrandWebsites': return `Took back ${plural(Number(r.removed) || 0, 'website')} filled in from a list`
    case 'undoFoundEmails': return `Took back ${plural(Number(r.removed) || 0, 'email')} saved from Hunter's file`
    case 'stageBrandWebsites': return Number(r.staged) ? `Put ${plural(Number(r.staged), 'website')} up for your yes (Email → Where we stand on emails)` : null
    case 'dropStagedWebsites': return Number(r.dropped) ? `Took ${plural(Number(r.dropped), 'website')} off the list waiting for your yes` : null
    case 'markEmailCoverage': return `Kept today’s email numbers as a line${r.mark?.label ? ' (' + s(r.mark.label) + ')' : ''}`
    // Instantly (a Claude session can pick the campaign, turn live updates on
    // and sync; handing people over is a signed-in person's click only).
    case 'setInstantlyCampaign': return r.campaign ? `Set the Instantly campaign for ${s(r.label || 'everyone')}: ${s(r.campaign?.name)}` : `Took the Instantly campaign off ${s(r.label || 'a template')}`
    case 'saveInstantlyFooter': return 'Changed the footer under the Instantly emails'
    case 'pullInstantlyTemplate': return `Took Instantly’s version of the ${s(r.label)} emails as the dashboard’s templates`
    case 'setInstantlyHook': return r.on ? 'Turned on live updates from Instantly' : 'Turned off live updates from Instantly'
    case 'instantlySync': {
      const bits = [
        Number(r.sent) ? plural(Number(r.sent), 'email') + ' sent' : '', Number(r.replies) ? plural(Number(r.replies), 'reply', 'replies') : '',
        Number(r.bounced) ? Number(r.bounced) + ' bounced' : '', Number(r.unsubscribed) ? Number(r.unsubscribed) + ' unsubscribed' : '',
        Number(r.pulledBack) ? plural(Number(r.pulledBack), 'person', 'people') + ' taken back out' : '',
      ].filter(Boolean)
      return bits.length ? `Synced with Instantly: ${bits.join(', ')}` : null
    }
    case 'setCategoryPriority': return 'Changed the category priority'
    case 'saveEmailTemplate': return a.reset ? `Put the ${s(a.key)} email template back to its default` : `Saved the ${s(a.key)} email template`
    case 'liPageRetry': return `Sent ${brand || 'a brand'} back to the LinkedIn fill`
    case 'addDiscoveredBulk': return `Added ${plural(Number(r.added) || 0, 'brand')} from Discover`
    case 'addDiscoveredBrand': return 'Added a brand from Discover'
    // Already on the roster: createBrand answers with the brand it found, and nothing changed.
    case 'createBrand': return r.created === false ? null : `Added ${s(a.name || brand || 'a brand')}`
    case 'updateBrand': return `Edited ${brand || 'a brand'}${a.facts ? ' (facts)' : ''}`
    case 'upsertContact': return `${a.id ? 'Edited' : 'Added'} ${s(a.name || 'a person')}`
    case 'weekBankAdd': return `Put ${plural(count(r.added), 'brand')} on the week list`
    case 'weekBankRemove': return `Took ${plural(count(a.brandIds), 'brand')} off the week list`
    case 'weekBankPutBack': return `Put ${plural(count(a.brandIds), 'brand')} back on the week list`
    case 'weekBankSize': return `Set the week list to ${Number(r.size ?? a.size) || 0} brands`
    case 'skipWeek': return `Took the week of ${s(r.label || a.week)} off (${plural(count(r.days), 'day')}${r.moved ? ', ' + plural(Number(r.moved), 'brand') + ' moved on' : ''})`
    case 'undoSkipWeek': return `Put the week of ${s(a.week)} back on`
    case 'removeDay': return `Took ${s(a.date)} out of the week${r.to ? ' — its brands go ' + s(r.to) : ''}`
    case 'weekSpread': return `Spread the week list onto ${plural(count(a.days), 'day')} (${Array.isArray(r.days) ? r.days.reduce((n: number, d: any) => n + (Number(d?.added) || 0), 0) : 0} brands)`
    case 'undoWeekSpread': return 'Took back the last week list spread'
    case 'reachAgain': return `Reached out again at ${s(r.brandName) || 'a brand'}: ${plural(count(r.people), 'person', 'people')} on ${s(r.label || a.date)}`
    case 'setDayLimit': return r?.ok ? `${s(r.label ?? a.date)} sends up to ${r.limit} (was ${r.before})` : ''
    case 'setListDay': return `${a.on === false ? 'Let Best fit fill' : 'Kept to the week list:'} ${s(a.date)}`
    case 'planAddBrands': return `Put ${plural(count(a.brandIds) || count(r.added), 'brand')} on ${s(a.date || 'a day')}`
    case 'setBrandPassed': return `${a.passed === false ? 'Brought back' : 'Archived'} ${brand || 'a brand'}`
    case 'notSamePerson': return a.undo ? 'Took back a "not the same person"' : 'Marked two people as not the same person'
    // A second click on a stop that already stands changed nothing.
    case 'stopContact': return r.already ? null : stopText(a, r, true)
    case 'undoStopContact': return r.already ? null : stopText(a, r, false)
    // In talks (the top tab).
    case 'setInTalks': return `${a.on === false ? 'Took' : 'Put'} ${brand || 'a brand'} ${a.on === false ? 'off' : 'on'} In talks`
    case 'saveTalksProfile': return Array.isArray(r.saved) && r.saved.length ? `Wrote ${brand || 'a brand'}'s In talks ${r.saved.join(', ')}` : null
    case 'setTalksDeal': return `${r.created ? 'Started' : 'Moved'} ${s(r.brandName) || 'a brand'}'s deal ${r.created ? 'at' : 'to'} ${s(a.stage, 20)}${r.addedToTalks ? ' (now in talks)' : ''}`
    case 'addBrandNote': return `Added a note on ${brand || 'a brand'} (In talks)`
    case 'editBrandNote': return `Edited a note on ${brand || 'a brand'} (In talks)`
    case 'deleteBrandNote': return `Deleted a note on ${brand || 'a brand'} (In talks)`
    case 'setTalksStage': return `Moved ${brand || 'a brand'} to ${s(r.label || a.stage, 30)} (In talks)${r.deal ? ` — its deal to ${s(r.deal.to, 20)}` : ''}`
    case 'setTrackerStage': return a.undo ? `Took back ${s(r.name) || 'a person'}'s step at ${brand || 'a brand'} (Deals)` : `Put ${s(r.name) || 'a person'} at ${brand || 'a brand'} on ${s(a.stage, 20)} (Deals)`
    case 'addReferral': return `Added ${s(r.name) || 'a person'} at ${brand || 'a brand'} — referred by ${s(r.fromName) || 'someone'} (Deals)`
    case 'removeReferral': return r.removed ? `Took ${s(r.name) || 'a person'}'s referral at ${brand || 'a brand'} off Deals` : null
    case 'addTalksEvent': return `Logged ${s(r.event?.label || a.kind, 30).toLowerCase()} on ${brand || 'a brand'} (In talks)`
    case 'editTalksEvent': return r.noop ? null : `Edited a line in ${brand || 'a brand'}'s In talks log`
    case 'deleteTalksEvent': return r.deleted ? `Deleted a line from ${brand || 'a brand'}'s In talks log` : null
    case 'handStep':
      if (a.step === 'declined') return r.already ? null : stopText(a, r, a.on !== false)
      return `Zach's list: ${s(a.step, 20)}${a.on === false ? ' undone' : ''}${r.contactName ? ' — ' + s(r.contactName) : ''}`
    // Elizabeth's tab.
    case 'elStep': return `Elizabeth's list: ${s(r.word || a.step, 40)}${r.row?.name ? ' — ' + s(r.row.name) : ''}`
    case 'elPlan': return a.op === 'remove' ? 'Took a brand off Elizabeth’s week' : `Put ${s(r.name) || 'a brand'} on Elizabeth’s ${s(r.day || a.day, 12)}`
    case 'elSpread': return `Filled Elizabeth’s week (${Array.isArray(r.put) ? r.put.reduce((n: number, p: any) => n + count(p?.brands), 0) : 0} brands)`
    case 'elSpreadUndo': return 'Took back the fill of Elizabeth’s week'
    case 'elTakeOff': return `Took ${s(r.brand) || 'a brand'} off Elizabeth’s list${count(r.people) ? ' (' + plural(count(r.people), 'person', 'people') + ')' : ''}`
    case 'elQueuePeople': return count(r.added) ? `Put ${plural(count(r.added), 'person', 'people')} on Elizabeth’s list` : null
    case 'elAddPerson': return `Added ${s(r.contact?.name || a.name || 'a person')} (Elizabeth)`
    case 'elSaveTemplate': return `Saved Elizabeth’s ${s(a.kind, 12)} template${a.reset ? ' (back to the default)' : ''}`
    case 'setRepAccount': return a.on === false ? 'Gave an account the whole site back' : 'Made an account Elizabeth’s outreach only'
  }
  // Anything else: its name, with the one thing it was about.
  const about = s(a.parent || a.name || a.category || a.kind || a.day || a.date || '', 40)
  return fnWords(fn) + (about ? ' — ' + about : '')
}

// "Doesn't want to continue" (Zach's list): who, and whether the whole brand.
function stopText(a: any, r: any, on: boolean): string {
  const who = s(r.contactName || 'someone')
  const brand = (r.scope || a.scope) === 'brand'
  return on
    ? `Marked ${who}: doesn't want to continue${brand ? ` — the whole brand${r.brandName ? ' (' + s(r.brandName) + ')' : ''}` : ''}`
    : `Took back "doesn't want to continue" for ${who}${brand ? ' (whole brand)' : ''}`
}

// The part of a call worth keeping beside its words: short values only,
// never whole lists or long text (rows of people, pasted chats).
export function argsBrief(args: any): string {
  const a = args && typeof args === 'object' ? args : {}
  const parts: string[] = []
  for (const [k, v] of Object.entries(a)) {
    if (k.startsWith('__')) continue
    if (typeof v === 'string' && v.length <= 60) parts.push(k + '=' + v)
    else if (typeof v === 'number' || typeof v === 'boolean') parts.push(k + '=' + v)
    else if (Array.isArray(v)) parts.push(k + '=[' + v.length + ']')
    if (parts.length >= 6) break
  }
  return parts.join(' ').slice(0, 300)
}

// Commits on main: Claude's (they all carry its trailer), merges left out.
export type DayCommit = { sha: string; at: string; title: string; lines: string[]; url: string }
export const CLAUDE_TRAILER = /Claude-Session:|Co-Authored-By: Claude|Generated with \[Claude Code\]/i

export function readCommit(c: { sha: string; html_url?: string; commit: { message: string; committer?: { date?: string } | null; author?: { date?: string } | null } }): DayCommit | null {
  const msg = String(c.commit?.message || '')
  const [title, ...rest] = msg.split('\n')
  if (/^Merge (?:branch|remote-tracking|pull request|main|origin)/i.test(title) || !CLAUDE_TRAILER.test(msg)) return null
  const lines: string[] = []
  let cur = ''
  for (const raw of rest) {
    const l = raw.trim()
    if (!l) { if (cur) { lines.push(cur); cur = '' } continue }
    if (/^(Co-Authored-By|Claude-Session|Signed-off-by):/i.test(l) || /Generated with \[Claude Code\]/i.test(l)) continue
    if (/^[-*•]\s+/.test(l)) { if (cur) lines.push(cur); cur = l.replace(/^[-*•]\s+/, '') }
    else cur = cur ? cur + ' ' + l : l
  }
  if (cur) lines.push(cur)
  return {
    sha: String(c.sha || '').slice(0, 7), at: String(c.commit?.committer?.date || c.commit?.author?.date || ''),
    title: title.trim(), lines: lines.slice(0, 5).map(x => (x.length > 260 ? x.slice(0, 259) + '…' : x)), url: c.html_url || '',
  }
}
