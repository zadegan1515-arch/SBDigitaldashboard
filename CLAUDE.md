# SB Command Center (repo: zadegan1515-arch/SBDigitaldashboard)

If `../CLAUDE.md` (the SB Agency workspace file) exists it applies too. The rules below are repeated here so this repo stands alone.

## Hard rules (never break these)
1. **Money is integer cents.** Never floats. Never sum sponsorship revenue, booking revenue and activation costs together — they are three separate lines.
2. **Credentials:** never type, print, log or commit passwords, app passwords, API keys, tokens or env-var values. Name the variable and tell Leo where to paste it (Vercel / Railway). Never ask Leo to send a secret in chat.
3. **sb-crm is read-only.** Never write to it.
4. **No Anthropic API spend** unless Leo explicitly approves it for a specific feature. Prefer rules/regex.
5. **Claude does not move real money.** Payouts on the platform run only when a human clicks; PayPal stays sandbox unless Leo sets `PAYPAL_ENV=live`.
6. **Never bulk-delete or overwrite data** without showing exactly what changes first.
7. **No emails go out** (Leo, Oct 6 2026: "no emails should be sent out"). `EMAIL_SENDING_OFF = true` in `src/lib/no-send.ts` stops every send path at its last step (`deliver`, `sendViaGmail`, `opsSend`) — outreach, test/warmup, ops replies, Show Board access codes and team notifications. Drafting, Copy and Open in Gmail still work. Never flip it without Leo's explicit yes; `node scripts/test-no-send.mjs` fails if it's off or a send path skips the guard. (If Leo turns sending back on: the cap is in code — start 5/day, +8/week, ceiling 40; never raise it without him.) **Cold email runs through Instantly** (Leo, Nov 16 2026: "run cold outreach through Instantly … build it connected"): the site still sends nothing — a signed-in person hands people to an Instantly campaign from Email → Instantly (every one named first; never a key, Claude's token or a cron) and Instantly emails them, with the words a signed-in person wrote into that campaign from Email → Templates (Claude may save a template on the dashboard; only a signed-in person sends it to Instantly). That hand-over is the one way an email now goes out because of the dashboard; never automate it.
8. Ask clarifying questions when the request is ambiguous. When reporting back: **what you fixed, what Leo needs to give you** — short, with links. No long explanations. Anything Leo must do himself is a labeled **NEED** block: a bold one-line label, numbered steps, only the info required — nothing extra.
9. **Attendee data (Audience module):** individual attendee records never leave the dashboard — sponsors and every public API get aggregates only. Email is identity: all attendee writes go through `normalizeEmail` in `src/lib/audience-core.ts`, guarded by `node scripts/test-audience.mjs`. Consent text is versioned (`ConsentText`); imports never claim consent the person didn't give. Deleting an attendee (the "remove my data" path) always shows what goes before it goes.

## Ways of working
- Leo chose: **push straight to `main`**. Both hosts auto-deploy, so after every push **check the build went green** (Vercel dashboard or `vercel` CLI; Railway deployments tab) and re-check the live page.
- Vercel Hobby limits: **2 cron jobs, daily only**; 1 concurrent build. Don't add crons — fold new scheduled work into `/api/cron/email` (11:00 UTC) or `/api/cron/send` (15:00 UTC). (The Instantly sync rides on `/api/cron/email`.)
- Prisma schema changes deploy themselves (`prisma db push` runs in the Vercel build — **production builds only**, `scripts/db-push.mjs`: previews share the production database, and on Oct 12 2026 a branch preview without `Brand.kind` dropped it and broke every brand page). The Vercel project's **Build Command** is set to the same rule (`prisma generate && if [ "$VERCEL_ENV" = "production" ]; then prisma db push --skip-generate; …; fi && next build`) so a branch that hasn't merged main can't undo it either. Still: additive changes only; never drop columns with data. A branch with a new column works in its preview only once main has it.
- Test before pushing: `npm run build` (Next) / `npx tsc --noEmit`, and for `public/app.html` a Playwright smoke run with mocked `/api/data` (`NODE_PATH=$(npm root -g) node scripts/test-keep-place.js` is one).
- Google OAuth: one Google Cloud client (`GMAIL_CLIENT_ID` / `GMAIL_CLIENT_SECRET`) serves three grants — outreach mailbox (`state=gmail`), Drive (`state=drive`), ops mailbox (`state=ops`). Scopes stay narrow: gmail.send + gmail.readonly, drive.file. Never request mail.google.com or modify/delete scopes.


Live: https://sb-digitaldashboard.vercel.app/app.html · Vercel Hobby, team `sbagency`.

## Stack
Next.js 14 App Router · Prisma 5 · Neon Postgres · NextAuth (Google sign-in, allowlist) ·
one vanilla-JS page `public/app.html` (no framework, no build step for the UI) ·
one API: `POST /api/data` with `{ fn, args }` dispatched from the `handlers` map in
`src/app/api/data/route.ts`.

## Where things live
- `public/app.html` — the whole UI. Top nav is seven groups with sub-tabs (`SUBTABS`/`GROUP_OF` in
  `showView`): Home · **Deals** (Overview / In talks / Deals board / Sponsorships — below; Leo, Nov 8 2026: "combine the Zach
  tab and the In talks tab … get rid of the Elizabeth tab … combine the Deals tab") · Brands (All brands / Recently added / LinkedIn run / Discover / Clarify — Stock take and Needs contacts are buttons on All brands) · Outreach (LinkedIn / Results /
  Week plan / Schedule / People / Archived / Email stats) · **Email** (Email / Cold email outreach / Instantly / Templates — below; where these
  notes say "Outreach → Email" or "Outreach → Instantly", read Email → …) ·
  **Show Board** (Overview = code lookup (`boardCodeLookup`: the whole roster by name / aka, people and archived too — it used to filter listBrands' first 500; `test-board-lookup.js`) + access-request approve/deny queue + stat tiles (total visits,
  today, 7 days, unique, avg time, requests) + 30-day visits chart + who's-opened feed grouped by day with
  exact NY times and time on board; **every** board open is logged, gate on or off (anonymous = "Visitor") / **Board codes** (was "In talks" until the In talks tab; view id still `talks`, `listTalks`) = per-brand engagement cards (code, viewers, opens, timed minutes
  via the board's 60s heartbeat → `BoardVisit.lastSeenAt`, picked shows, visit log) / Requests /
  Shows) · **Audience** (Events / Attendees —
  attendee capture, sponsorship module Phase 1) · Operations (Materials / Team —
  the ops@ inbox and contract/invoice UI are removed from the site per Leo; `src/lib/ops.ts`, its
  cron scan and the generateContract/Invoice handlers still exist server-side).
  **Activations** is its own workspace (sidebar + tabs swap in), entered from the left sidebar or the
  Home "Jump to" card — not in the top nav. Deep links: `#activations/<id>/<tab>`, `#operations/<id>`.
- **Brand page people/outreach wording** (`liWords`, `emailWords` in app.html): never a bare status
  word. LinkedIn and email are separate lines — "LinkedIn · invite sent Sep 16" (logged by hand with
  **Invite sent on LinkedIn ✓**), "LinkedIn · not sent yet", "Email · intro drafted, not sent" /
  "sent <date> · opened". `getBrand` returns each target's outbound emails and fills the free template
  notes for anyone not yet contacted, so a newly added person gets Note · M/W instead of only the log
  button. **Draft intro email** only drafts; the card reloads and the header shows that email's state.
- **Home → Today** (Leo, Oct 6 2026: "a screen of what has been done today … who we reached out to,
  what should we do today, what brands did we find, what you need from me, ideas"). Home's top is the date,
  **+ Paste what Claude did** / **Today's recap ▸**, and four tiles (Reached out / To do / Brands found /
  Needs you — a click opens the recap at that card); the old KPI rows, revenue and category cards fold into
  "Numbers & categories" at the bottom. **The recap** (`openRecap`, `rc*` in app.html, `#recap`) opens by
  itself on the first visit of each **Tue–Fri** (per browser, localStorage `sb.recapSeen`; `RC_DAYS`), from
  the button, a tile, or `app.html#today`: full screen, one card per section (who we reached · what to do
  today (today only; Zach's list counted on the page with `ztFilterOf`) · brands found · what Claude did (when
  chats were logged) · what I need from you · ideas), scroll / arrows / dots / a click on the card move on,
  the last click (Done) or Esc closes. **Today's log** (`renderDayLog`, `dl*`; **not shown on Home** — Leo, Oct 7 2026: "get rid of this"; `#day-log` is hidden until **+ Paste what Claude did** or the recap's Open Today's log sets `DL_SHOW`, × closes it): any day (‹ › and a day list),
  the day's numbers, **paste box** and the pasted chats. Data = `dayRecap({ day })` (read-only: invites by
  sentAt, accept events, emails, Zach's list steps, Discover rows + brands created that day, the review
  queues as counts, the day's chats, `BUILD_IDEAS` + Leo's picks). **Pasted chats** = table `WorkLog` (one
  row per chat, raw text kept): `addWorkLog({ text, day })` splits on a line of `---` or a new "Debrief …"
  line, drops a chat already saved that day, and sorts lines with rules (`src/lib/work-log.ts`, no model call):
  NEED blocks / need-ish headings → Leo's to-do (ticked via `setWorkNeedDone`), idea / next-step headings →
  ideas, the rest → done. `deleteWorkLog` previews first. A Claude session can log itself:
  `node scripts/cc.mjs addWorkLog '{"text":"…"}'`. **Ideas** live in `src/lib/build-ideas.ts` (retire one there
  once built); **Build this** = `pickBuildIdea` → Setting `buildIdeaPicks` — read them with
  `node scripts/cc.mjs dayRecap` before choosing what to build. Tests: `node scripts/test-work-log.mjs`,
  `NODE_PATH=$(npm root -g) node scripts/test-today.js` (page, fake /api/data),
  `E2E_DATABASE_URL=$(bash scripts/e2e-postgres.sh) node scripts/test-today-e2e.js` (real handlers).
- **Home → Claude's day** (Leo, Oct 14 2026: "at the end of each day i want a review of everything that was updated
  through claude"; his picks: on the dashboard, opens itself; site changes, data Claude changed, what Claude needs).
  **Claude’s day ▸** in Home's header (before Today's recap), and by itself on the first visit after **5pm New York**
  (per browser, localStorage `sb.claudeDaySeen`; it also marks the morning recap seen so it doesn't open on a second
  evening visit). Same full-screen cards as the recap (`drawCards`, `openClaudeDay`, `cd*` in app.html), ‹ › for other
  days. Data = `claudeDay({ day })` (read-only): **What Claude changed on the site** = Claude's commits on `main` that day
  (GitHub's public API, trailers / merges out, `readCommit`; cached in Setting `claudeCommits`, 10 min today, for good
  once the day is over; optional `GITHUB_TOKEN`); **in the data** = table `ClaudeAction` — every `/api/data` write made
  with the dashboard token (`a.__user === 'CLI'`, i.e. `node scripts/cc.mjs …` from a Claude session), worded by
  `actionText` (reads, previews, refusals and addWorkLog are never logged) — plus the brand hunt's Discover finds;
  **what the sessions said** = the day's WorkLog chats; **what Claude needs from you** = their NEED blocks (ticked here,
  `setWorkNeedDone`), open needs from the 6 days before, and review queues (research to review, Discover finds). Rules
  pure in `src/lib/claude-day.ts`: `node scripts/test-claude-day.mjs`; page: `NODE_PATH=$(npm root -g) node
  scripts/test-claude-day.js`. **Every Claude session that changes something should end by logging itself**
  (`node scripts/cc.mjs addWorkLog '{"text":"…"}'`, NEED blocks for Leo's to-dos) — that's the "sessions said" card.
- **Home → Accepted on LinkedIn** (Leo, Oct 18 2026: "a list of all of the most recent and in total people that have
  been accepted on linkedin and the brand and the title … click on their card and it takes u to their page of the brand";
  his pick: a card on Home, `#hm-accepted`, `ac*` in app.html). `acceptedPeople` (read-only) = everyone accepted, newest
  first — rules pure in `src/lib/accepted.ts` (`node scripts/test-accepted.mjs`): status accepted; replied / converted /
  said no with an accept on record; a LinkedIn reply with no accept logged (invite sent, no inbound email). Not an undone
  accept (back to sent) or an email-only reply. Dated by the first accept event, else the reply; one stage word
  (doesn't want to continue > said no > call booked > converted > replied > messaged > accepted). The card: counts (7 days
  / 30 days / total, brands), chips Last 7 days / Last 30 days / All, a filter box (name, brand, title), 25 then Show
  more; a card opens the brand page at that person. Hidden in `zach-only`. Page: `NODE_PATH=$(npm root -g) node
  scripts/test-accepted.js`; real handlers: `E2E_DATABASE_URL=$(bash scripts/e2e-postgres.sh) node scripts/test-accepted-e2e.js`.
- **A person's card opens their brand page at them** (Leo, Oct 18 2026: search → "exactly where they are in the brands
  list of people and it should be highlighted"): a card with `data-brand` + `data-focus="<contactId>"` (search's People,
  Home → Accepted) → `loadBrand(brandId, contactId)` → `B_FOCUS`; the brand page's People rows carry `data-pcid`, and
  `bFocusApply` lights the row (`.b-focus`) and centres it once (held ~1.5 s while the Schedule line / Zach's cards fill
  in, unless you scroll). It stays lit through refreshes of that page; another brand clears it.
- **Home → Your chats** (Leo, Oct 17 2026: "i usually use more than 4 chats a day … i sometimes forget what each one is
  about … tells me what chat did what, and what each chat needs from me"). One `WorkLog` row per claude.ai chat per New
  York day (`source: 'session'`, `sessionId`, `url`, `about`, `ask`/`asks` = Leo's messages that day, `status` working ·
  needs · done, `question` = what its last reply asks, `lastAt`), written only by `chatLog({ session, event: prompt |
  reply | question | summary, … })` — rules pure in `src/lib/chat-log.ts` (a reply sorted by work-log.ts's rules, the
  question it ends on, secrets masked, Leo's ticks carried by the need's words, an older post never winds a chat back, a new day keeps the name and one-liner of its last day, a new reply keeps the day's earlier answers as "Earlier today: …" lines — `keepEarlier`).
  Shown on **its own page** (Leo, Oct 17 2026: "make it its own page and make it simple and concise in bigger text"):
  view `#chats` (`loadChats`, `chp*` in app.html; data = `dayRecap`'s chats, ‹ › other days), opened by Home's **Claude
  chats today** tile (`data-chp-open`), **Your chats ▸** in Home's header and Claude's day's Needs card — three big
  numbers (need you / working / done), then a card per chat under Needs you → Working → Done (`chState`: working 2 h+
  with no reply = "No reply since …"): its name (opens the chat), one line on what it's for, **It needs from you**
  (NEEDs to tick + its question), up to three things it did (the rest folded), 17px+ text. A tick turns the card Done
  in place (it moves on the next load). Claude's day no longer has a chats card; its Needs card still lists their
  NEEDs and "Chats waiting on your answer"; a chat's older days' needs give way to its latest day.
  Pasted logs keep the "sessions said" card. `chatLog` is never a ClaudeAction. Fed by **the chat itself**
  (`scripts/chat-log-hook.mjs` from Claude Code hooks in **`.claude/settings.json`** (Leo's yes, Oct 17 2026) —
  UserPromptSubmit / Stop / PreToolUse AskUserQuestion|ExitPlanMode; detached post, nothing on stdout, quiet without
  `DASHBOARD_TOKEN`; a chat started before the hook was on main doesn't log) and/or **the chat review** (`docs/chat-review.md`:
  a chat reads Leo's other chats with list_sessions / list_events and posts `summary`; `listChatLogs` = what's logged).
  `node scripts/cc.mjs <fn> @file.json` reads args from a file. Tests: `node scripts/test-chat-log.mjs`,
  `node scripts/test-chat-log-hook.mjs`, `E2E_DATABASE_URL=$(bash scripts/e2e-postgres.sh) node scripts/test-chat-log-e2e.js`,
  page in `test-claude-day.js` (4 — the #chats page).
- **Brand page → the profile on top** (Leo, Nov 10 2026: "redo this page to be more complex, put the company's socials,
  wesbote, notes (editable) , activation idea, and make it easier to read"; `bx*` / `BX` in app.html, `.bx-` CSS, reusing
  the In talks profile's `it-chip` / `it-card` / `it-note` pieces). Top to bottom: the **hero** (`bxHero`, `#bx-top`:
  initials, category · tier · the Reached tag, the name, about + "Known for", a chip per link — website, Instagram, TikTok,
  LinkedIn — and "+ Instagram, TikTok" / Edit links → three boxes saved by `saveTalksProfile`; on its right **Where it
  stands** (`bxStanding`, `#bx-stand`: the furthest step anyone on the page got to — Doesn't want to continue > Call booked /
  Had a call > Replied > Accepted on LinkedIn > Invited / Emailed, no answer yet > In the queue > Not reached out to yet —
  who and when, the four steps in a line Reached · Accepted · Replied · Call, and the In talks line `bTalksLine`: + Add to
  In talks / Open its In talks profile; read from the page's own targets, the same facts as the People pills)) → the
  stopped banner and Show Board access requests → **the numbers** (`bxFacts`, `#bx-facts`; replaced the KPI row: Brand
  Fit, People ↓, Outreach ↓, Show Board ↓, Confirmed, Proposed — two numbers, never added — Shows ↓, On LinkedIn, Sales,
  Raised; a ↓ tile jumps to `#b-sec-people` / `-outreach` / `-shows` / `-board`) → the **Schedule** line in its bar
  (`#b-plan`, bpLoad, unchanged) → `#bx-cards` (`bxCards`), rows of two: **Overview** (`Brand.overview`, Edit / Write it;
  under it Best sellers, They want, Also called, Already sponsors, Sold in the US) | **Brand Fit** (`bxFitCard`, `#b-fit`:
  the score and a meter, every reason on its own line with its points, most points first; `fitFlags` = fitTags without the
  score), then **Activation idea** (`Brand.activationIdea`; Copy for a new chat = `bxCopyPrompt` → `listInTalks({ preview })`
  → `itPrompt`) | **Notes** (the dated `BrandNote`s — `getBrand.notes`, shaped as listInTalks sends them — add (⌘↵) / Edit /
  Delete (its confirm quotes the note); under them the older `Brand.notes` as "On file", Edit = `updateBrand({ brandId,
  notes })` alone). The words, links and notes are the In talks profile's own fields, so what's written on one shows on the
  other. A save redraws only its part (`bxDrawTop` / `bxDrawCards`; answers land by brand id, `bxNow`; `bxSyncDetails` keeps
  Details' fact sheet and edit form in step) — never the People list — and text typed but not saved survives any redraw or
  refresh (`BX.drafts`, `BX.edit`, `BX.links`; cleared when another brand opens). Below: People (initials `.bx-av`, the
  name, the title on its own line), Outreach, Sponsored shows, **Details & settings** (was "Details & notes"; its fact
  sheet = `bFactsHtml`, `#b-factlist`), Show Board access, Documents, Activity, Timeline — section names a size up. A
  person (`kind: 'person'`): the hero without links or Where it stands, the numbers, Show Board access open, then the
  Notes card alone. Socials are empty until typed (or until the brand is In talks — Claude's daily check fills those).
  Tests: `NODE_PATH=$(npm root -g) node scripts/test-brand-profile.js` (page); getBrand's notes in `test-in-talks-e2e.js`.
- **In talks** (Leo, Oct 18 2026: "for the brands where the call has been scheduled i want u to put them there … a
  different type of layout … cleaner and more complex … notes for each brand … the person/people we reached out to and
  accepted … their linkedin and even email … the website and brand socials like instagram and tiktok … an overview … not
  more than 4 sentences … an activation idea … editable … a copy button that we can paste into a new chat with instructions
  on how to brainstorm"; his picks: a call booked puts a brand in by itself + an Add button; its own top tab; list + profile;
  Claude's daily check writes the overview and idea, no API spend). Deals' second sub-tab since Nov 8 2026 (`#intalks`,
  `IT` / `it*` in app.html, its own `.it-` look: a two-pane workspace — brands down the left, one brand's profile on the
  right; a phone shows the list, a tap the profile with ‹ All brands). **Every brand that replied, a stage, a dated log**
  (Leo, Nov 8 2026: "every brand that has replied … I want to be able to add more brands too … search up any brand … their
  stage to be laid out clearly … the deal flow doesn't really incorporate everything that happens … edit it and make notes
  … dates of when things happen, like when the call or when the email was sent"; his picks: expand In talks, the full stage
  list, every replied brand by itself). **Who's in** (rules pure in `src/lib/in-talks.ts`, `talksState` with `replies`;
  `talksMembership(only?)` in route.ts — listInTalks, listTalksToFill, getBrand's line, setTalksDeal / setTalksStage all read
  it): a call booked (`callBookedAt` / `callAt`), **a reply** (Zach's rows: replied / converted / `repliedAt` / an email back;
  Elizabeth's `RepOutreach` replied / call — never a Show Board person), or `Brand.talksAddedAt` (+ Add to In talks — the
  brand page's `bTalksLine`, or the rail's **+ Add a brand**: any brand by `brandLookup`); why = call > hand > reply. The old
  "Replied, not in talks" offers are gone (they're all in). Every brand reached keeps its own "In talks" step (a call or a
  hand add — `talksState` without replies). **Take off In talks** = `Brand.talksRemovedAt`, which wins over anything older
  (a newer call, add or reply brings it back; nothing else changes). **The stage** (`TALKS_STAGES`: Replied → Call booked →
  Call done → Proposal sent → Negotiating → Verbal yes → Contract signed → Won; `TALKS_ENDS`: Lost, Gone quiet): marks set by
  hand (table **`TalksEvent`** kind `stage`) plus marks read from what happened (`autoStageMarks`: each reply, each call
  booked, a call's day gone by, the deal's stage — proposal / verbal / closed / lost — and the brand's stop);
  `currentTalksStage` reads them oldest first — a hand mark always takes, news only when it's another stage and further along,
  a way out, or after a way out (a reply after Gone quiet brings it back); `stageDates` = each stage's first day. The page: a
  strip of a tile per stage across the top (`itRenderStages`, `IT.stageF`; a click shows only that stage), the rail grouped
  Calls coming up → a group per stage furthest first → No stage yet → Lost / Gone quiet (each item's stage pill, `.sg-<key>`
  colours), and on the profile the stage card (`itStageCard`: the eight with each day, the two ways out, "Before: Invited ·
  Accepted") — one click = `setTalksStage({ brandId, stage, day? })` today (a log line; a brand not in talks goes in, not on
  Lost / Gone quiet; from Proposal sent it moves the deal too — `DEAL_OF_STAGE`: negotiating → proposal, contract → verbal,
  won → closed, lost → lost; or starts one, never just to lose it; a show / Notion deal is left alone, `dealSkipped`; the line
  keeps `dealId` / `dealFrom`), **Undo** beside it = `deleteTalksEvent` (the deal back while it still sits there). The old Deal
  stage bar and `IT_STAGES` buttons are gone (`setTalksDeal` stays for old callers). **What happened** (`#it-logcard`,
  `itLogShell` / `itRenderLog`, lazy per profile in `IT.log`): + a line (`addTalksEvent`: `LOG_KINDS` call · email sent ·
  email from them · LinkedIn message · meeting · deck / proposal sent · contract · other, a day — `logMoment`: today = now,
  a past day = noon New York, never a day to come — and words; ↵ logs it), Edit (`editTalksEvent`: kind, day, words; a stage
  line stays a stage) and Delete (`deleteTalksEvent` — without `confirm` it names the line and what happens to the deal; the
  page's confirm quotes it); under them, read-only, everything the site saw (`talksLog` = the hand lines + `brandTimeline`'s
  invites / accepts / replies / Zach's list steps / emails / Show Board opens / deals / shows, Elizabeth's steps, each call on
  its day — "Call coming up" for one to come), newest first, 12 then Show all. TalksEvent moves with mergeBrands /
  combineParent (+ Undo, `COMBINE_TABLES`), deleteBrand names it (`summary.talksLog`), undoDiscoverBulk treats it as touched;
  every write is a ClaudeAction. `listInTalks` (read) = per brand: why / since, next and last call, `stage` / `stageDates`, the
  people who answered (`isTalksPerson`: accepted, replied anywhere, or a call — Home → Accepted's stage words, furthest
  first; Elizabeth's people too, `by: 'elizabeth'`) with LinkedIn, email (Gmail compose — nothing sends) and phone, invited-no-answer, others on file, the journey
  (`talksJourney`: Invited → Accepted → Replied → Call booked → Deal, first date each), Brand Fit, LinkedIn size, sales,
  raised, sponsors, Show Board opens + Copy board link, the deal, dated notes, and the profile; order `compareTalks` (calls
  coming up soonest first, then latest activity, stopped last), plus `stageCounts`, `stages` / `ends`, `logKinds`. **A brand
  not in talks opens for a look** (Every brand reached's Open its In talks profile, or one taken off): `listInTalks({ preview })`
  builds its profile the same way and returns it as `preview` (never in `brands`; `itPreview` / `IT.pv` / `itCur`, kept
  through refresh and ‹ › by `IT.pvSeen`), with "Not in talks yet" and + Add to In talks; setting a stage there puts it in.
  The profile: hero, stage card, What happened, facts, then cards in
  rows of two: Overview | Who we're talking to, **Activation idea | Notes** (Leo: "move the notes to the right of the
  activation idea"), then Deal. **Profile** fields on Brand: `instagramUrl`, `tiktokUrl`,
  `overview`/`overviewBy`/`overviewAt`, `activationIdea`/`activationIdeaBy`/`activationIdeaAt` — `saveTalksProfile` (only the
  fields sent; links through `cleanLink` — a handle, @handle or any link → the account URL, "none" = '' = they have none, empty
  = null = look again; a Claude session's overview ≤ 4 sentences, `sentenceCount`; `onlyEmpty` never touches a filled field;
  `*By` "Claude" for the dashboard token). **Notes** = table `BrandNote` (`addBrandNote` / `editBrandNote` /
  `deleteBrandNote` — without `confirm` it only names the note; the page's confirm quotes it); Brand.notes shows under them
  as "On the brand page". Notes move with mergeBrands (and the profile fills what the keeper lacks), combineParent and its
  Undo (`COMBINE_TABLES`), deleteBrand names them, undoDiscoverBulk treats a brand with notes as touched. **Copy for a new
  chat** (`itPrompt`): SB Agency, the brand, links, facts, overview, where we are (call, people, deal, board opens), our
  notes, the current idea, then the brainstorm steps (what they want → up to 3 questions → 5 different ideas → a plan:
  show, campus, content, where/when, team, rough budget lines kept apart from sponsorship and booking money, totals-only
  reporting → a short version to paste back); 21+ for rtd / spirits / alcohol. **Claude's daily check**: the cloud session
  "In talks (daily)" follows `docs/in-talks.md` (`listTalksToFill` → research → `saveTalksProfile` with `onlyEmpty` →
  `addWorkLog`); every write is a ClaudeAction (`actionText`). Show Board's old "In talks" sub-tab is **Board codes**.
  Tests: `node scripts/test-in-talks.mjs`, `NODE_PATH=$(npm root -g) node scripts/test-in-talks.js` (page),
  `E2E_DATABASE_URL=$(bash scripts/e2e-postgres.sh) node scripts/test-in-talks-e2e.js` (also the stage, the log, Elizabeth's
  replies, the tag's accept day and Zach's tab).
- **Deals** (Leo, Nov 8 2026, third pass: "combine the Zach tab and the In talks tab … get rid of the Elizabeth tab … just say
  Overview or Deals … combine the Deals tab … have each of the blocks … Reached Out … Out … so that you can click across and
  see"; his picks: the name Deals, sub-tabs, Elizabeth's pages removed completely). One top tab after Home, `data-view="zachtab"`,
  `SUBTABS.zachtab` = Overview (`#zachtab`) · In talks (`#intalks`) · Deals board (`#pipeline`) · Sponsorships. Every brand
  reached has no page of its own any more — it's drawn inside the Overview (below); `loadTracker`, `gotoView('tracker')`, the
  `#tracker` deep link and old history entries open the Overview. **Overview** = what was Zach's tab:
- **Overview** (was Zach's tab — Leo, Nov 8 2026: "one tab for Zach … so he can just look at everything and see what's going on. So he doesn't
  have to look between each individual tab … how many brands, how many outreaches have been sent out, how many brands have
  been outreached to … what deals are happening … show board stats, like what brands have viewed the show board this week …
  click on it and it should go to the show board tab. Same with the results"; his pick: a top tab right after Home, anyone
  signed in sees it). View `#zachtab` (`ZV` / `loadZachTab` / `renderZachTab`, `.zv-` CSS). Data = `zachOverview` (read-only,
  a READ_NAMES read; each number the same read as the tab its card opens): tiles — Brands (roster, in play) → Brands;
  Brands outreached to (Zach's Reached tag ∪ Elizabeth's, new this week, with an accept) → Every brand reached; Outreach sent
  (LinkedIn invites = `INVITED_WHERE` + emails — machine sent + `emailedAt` — this week since Monday NY, today, Elizabeth's
  apart) → Results; Accepted · replied (Results' totals) → Results; In talks (count, calls coming up) → In talks; Show Board
  · 7 days (its Overview's 7-day count, brands that opened it) → Show Board; Deals (open count, open $ and won $ apart —
  sponsorship deal money only) → Deals. Cards (Leo, Nov 8 2026 second pass: "move this up, get rid of the deals happening
  tab, allow for expansion on the replied brands, and get rid of the last thing … make everything much easier to see"; his
  picks: This week up, the Out row off, every row opens; then the third pass; then the fourth — "zoom out … make this page how
  you had it before, with the In talks and how you can switch from Accepted to Replied to Wants to Continue … more polished")
  — in this order: the seven number tiles (`#zv-tiles`, compact, one row from 1,280px); **Every brand we've reached** in a
  card (`#zv-track`: the In talks tracker itself — `#tk-sub` / `#tk-body` live here, `renderTracker` draws them, its
  listeners are on `#zachtab`): the seven step tiles (Reached out · Accepted · Replied · Wants to continue · Email sent · In
  talks · Out; a click shows only that step, again shows all), So far, find box, Only ones with a step for us, a card per
  brand under a heading per step; every card carries its **Deal flow** picker under its name, no need to open it (Leo, Nov 9 2026: "edit the deal flow straight from that page"); opened, its people. The picker is
  **Deal flow** (`tkFlowHtml`: the In talks stage picker — Leo, Nov 8 2026: "I should be able to edit deal flow from here" —
  `zvSetStage` → `setTalksStage`, which puts it on In talks and from Proposal sent moves the deal; since when, the deal's
  stage, or "taken off In talks <day> — a stage puts it back"; `ZV.busy`, `tkRedrawRow`). Data = `zachOverview.tracker` =
  outreachTracker whole, each brand + `talkStage` / `onTalks` / `talksRemovedAt` (one read for the page; `TK.data`). Then the
  cards, three across — This week (weeklyScore: this week / last week / goal, a bar per row, green once met → Results); In talks (a tile per
  stage → In talks at that stage, `IT.stageF`; calls coming up and the latest stage moves → that profile); Show Board ·
  last 7 days (each brand's opens, minutes, last open, its tag → Show Board). No Deals happening card (the Deals tile
  stays). Compact sizes (tile numbers 26px). ↻ Refresh. (Show Board → Board codes now uses its own ids `bc-sub` / `bc-list` —
  it shared `tk-sub` / `tk-list` with the tracker and wrote into it.) Hidden for a rep-only account (top tabs hidden; `zachOverview` isn't in REP_FNS). Tests:
  `NODE_PATH=$(npm root -g) node scripts/test-zach-tab.js` (page); the e2e is in test-in-talks-e2e.js.
- **In talks → Every brand reached** (Leo, Nov 6 2026: "a tab that has all of the brands that were talking to / emailed
  out to … a clear way to keep track of every brand that we've reached out to, is accepted, and has responded to us, and
  wants to continue. And then we send out an email"; he left the where to Claude — "maybe just expand on the brands we're
  talking to tab"). Since Nov 8 2026 it's drawn inside **Deals → Overview** (`TK` / `tk*` in app.html, `.tk-` CSS; its data
  comes with `zachOverview.tracker`; deep link `#tracker` opens the Overview); **In talks** (the profiles, `#intalks`) is Deals'
  second sub-tab. Data = `outreachTracker` (read-only; a READ_NAMES read in claude-day.ts): every brand
  reached by the Reached tag's rule (`REACHED_WHERE`) or by Elizabeth's rows (sent / accepted / replied / call), plus every
  brand on In talks; never a person (kind filtered in code — `kind: { not: 'person' }` drops every null kind). Each brand
  sits at **one step** — (Referred →) Reached out → Accepted → Replied → (Referred us →) Wants to continue → **LinkedIn response** → Email sent → In talks, or **Out** — the
  furthest step anyone there is on who's still in play (rules pure in `src/lib/tracker.ts`, `node scripts/test-tracker.mjs`):
  per person (`zachStage` / `repStage`): accepted = `isAccepted`; replied = a reply (status, repliedAt, an inbound email)
  or a path picked / a hand email after an accept; **Wants to continue** = Zach's list's They want email / LinkedIn with
  the email / DM not sent yet; **LinkedIn response** (`lireply`; Leo, Nov 9 2026: "when we respond on linkedin but they dont
  respond back after they already have") = Zach's list's DM sent (`handLiSentAt`) after their reply and no email — waiting on
  them; **Email sent** = `emailedAt` after that (a cold hand or machine email is Reached out); In talks = a call (`callAt` / `callBookedAt`), converted, or her `call`; Out = doesn't want to continue
  (`handDeclinedAt`, `doNotContactAt`, a stopped brand, her declined), said no, the machine's `dead`, No response (7 days
  after the final reach-out / her follow-up, Zach's list's cadence). A brand (`brandStage`): stopped → Out; on In talks
  (`talksState` with her calls too) or an open deal → In talks; a lost deal → Out; else the furthest live person; a call on
  a brand taken off In talks = Out "taken off". **To do** (`onUs`) = a step that's ours: the first message / final
  reach-out due (Tue–Thu rule), a reply to answer, the email to send, her follow-up due; "N days late" from `due`. The page:
  a tile per step (count, "N to do"; a click shows only that step), "So far" (`ever`: brands that ever got to each step),
  a find box (brands, people, titles), **Only ones with a step for us**, then a heading per step, furthest first (Out
  last), 40 rows then Show all; a row = brand, category, To do / Elizabeth / archived tags, what's next, the lead person,
  the step pill and six dots, last step; a click opens everyone reached there (step, next, dates, who reached them,
  LinkedIn / Gmail compose / **Brand page →** at them (`data-focus`). **A person's chart** (Leo, Nov 9 2026: "click on each
  person and edit their deal flow through a chart"; his picks: the outreach steps, a hand mark on Deals only, newer news moves
  them on): a click on a person opens their steps in a line (`tkChartHtml`: lit as far as they got, theirs ringed, Out apart);
  a step = `setTrackerStage({ key: 't:<targetId>' | 'e:<repId>', stage })` — Setting `trackerMarks` (advisory-locked, the last
  10 per person; **Undo** = `{ key, undo: true }`). Zach's list and the row are never touched; the mark stands while nothing on
  the row is newer (`handStage` in tracker.ts: `lastAt` after the mark → what happened wins); Out by hand = reason `hand`; a
  person set to In talks keeps the brand In talks. A ClaudeAction. **Referrals** (Leo, Nov 10 2026: "what if someone refers me to someone else, can we make a deal
  flow path for that"; his picks: the one who referred us on a step **Referred us** (`referral`, between Replied and Wants to
  continue), the person they named on a path of their own from **Referred** (`referred`, ranked below Reached out, a tile only
  when a brand sits there), and that person goes **everywhere else** too): the chart's Referred us opens "Who did <first>
  refer you to?" (`tkRefFormHtml`: name, title, LinkedIn, email) → `addReferral({ fromKey, name, title?, linkedinUrl?, email? })`
  = a real Contact on the brand (source `referral`, notes "Referred by …"; the same person by LinkedIn link, email or name
  is reused, never a second copy) **queued for outreach like a hand add** (a Target with `queuedFor` now, `noteChosen`; a
  row already reached stays; the brand's rest and the giant hold don't apply — it's the brand's own ask; a stopped person /
  brand is refused), a record in Setting `trackerReferrals` (advisory-locked) and a `referral` mark on the one who referred
  (Undo on their chart). The tracker shows the person as `r:<refId>` (`referredStage`: ours, "Referred by … — reach out";
  their own hand marks) until their own row is reached, then their `t:` row with "Referred by …" and `referred` first in
  its steps; the one who referred shows "referred us to …". **Take the referral off Deals** = `removeReferral({ id })`
  (preview names it; `confirm` removes only the record — the person stays on the brand). Both are ClaudeActions. **Open its In talks profile**
  (`itPreview`: a brand not in talks opens as a look, "not in talks yet" — the profile no longer says "Replied" for one that
  didn't; `listInTalks.preview.repliedAt` falls back to its journey) and **Brand page →**. Nothing is ticked here — steps stay
  on Zach's list, the brand page and Elizabeth's tab. Tests: `node scripts/test-tracker.mjs`, `NODE_PATH=$(npm root -g) node
  scripts/test-tracker.js` (page), `E2E_DATABASE_URL=$(bash scripts/e2e-postgres.sh) node scripts/test-tracker-e2e.js`;
  `test-in-talks.js` opens In talks through the sub-tab.
- **Elizabeth — her pages were removed from the site** (Leo, Nov 8 2026: "get rid of the Elizabeth tab"; his pick: "remove it
  completely"): no top tab, no `el-*` views, modals, `EL` / `el*` page code or `.el-` CSS, no rep-only page mode, and Team no
  longer offers "Make it Elizabeth's outreach only" (an account still marked shows "(removed)" with **Give the whole site
  back**; the page toasts it). What stays: her `RepOutreach` rows and every server handler below (`el*`, `setRepAccount`,
  REP_FNS), her history where it shows elsewhere (her teal tag `rbEl`, Every brand reached, In talks people, the Overview's
  numbers), and `test-elizabeth-e2e.js`; `test-elizabeth.js` (the page) was deleted. What it was:
- **Elizabeth** (Leo, Oct 21 2026: "a new outreach tab for Elizabeth to use her email to outreach to some brands … a
  different part to the site soley for Elizabeth and I want the brands and the same structure for outreach to carry over";
  his picks: **both** LinkedIn invites from her LinkedIn and emails from her own Gmail, **any brand**, **no rules between her
  and Zach** (the same person can hear from both), **Tue–Thu, 30 a day**, **her own sign-in sees only her part**). Top tab
  after Outreach (`elizabeth` group: `#el-today` / `#el-week` / `#el-follow` / `#el-results`, `EL` / `el*` in app.html,
  `.el-` CSS). Rules pure in `src/lib/rep-outreach.ts` (`node scripts/test-rep-outreach.mjs`); her rows = table
  **`RepOutreach`** (`rep` 'elizabeth', one row per person per channel `linkedin` | `email`, `day` = the NY day it's on her
  list, `status` queued · sent · accepted · replied · call · declined · passed · withdrawn, the step dates, `steps` for Back a
  step, her own `subject` / `body`). Brand / person relations are **SetNull** and the row keeps `brandName` / `name` / `title`
  / links, so nothing elsewhere takes her history: `mergeBrands` and `combineParent` (+ Undo, `COMBINE_TABLES`) move her rows,
  `mergePeople` moves a copy's rows to the person who stays (`repMoved`, back on Undo), `deleteBrand` names them
  (`summary.elizabeth`), `undoDiscoverBulk` treats them as touched, `liCleanup` keeps anyone on her list. Never touches
  Zach's `Target` rows, his queue, `isReached` or his Reached tag. **Her week** = Setting `repPlan:elizabeth` ({ day:
  brandIds }) + `repBuilt:elizabeth` (which brands a day's list was made for), every change through `elUpdate` (advisory
  lock; `rollPlan` first: a past day's unmade brand goes first on her next sending day). `elWeek` = this week's sending days
  from today + next week's, each with its brands and n / 30, and the list to plan: brands in play (not archived, do-not-email,
  stopped, not US, closed, too small, Skip) with someone she can still reach, not on her week, nothing of hers there in 14
  days, best Brand Fit first (`elBank`); `elSearch` = any brand; `elPlan` add / move (her waiting people move with it) /
  remove; **Fill her week** = `elSpread` (Week plan's `spreadWeek`, preview → apply with its seed + `expect`, `elSpreadUndo`
  names what comes off). **Today** (`elToday`): on a sending day its first open makes the list (`elBuildToday`): the day's
  brands in plan order, whole, while they fit the 30 (carried unsent rows count), each opening with its number (`workCount`),
  best people first (`pickPeople`: unflagged buyer titles, partnerships > events > marketing = founder, then email, then
  LinkedIn; nobody with `doNotContactAt`; a do-not-email brand LinkedIn only), **email when there's an address, else a
  LinkedIn invite** (`channelFor`; the row's ⋯ switches it while waiting). Never topped up; one that doesn't fit waits and
  rolls. A row: **Open in Gmail** (compose URL, `authuser` = her account — the one marked on Team, `repEmail`) / Copy / **Email
  sent ✓**, or Open profile / **Copy note** (≤ 300) / **Invite sent ✓**; her own wording per email (`elStep` save; the
  template's own text = '' = follow the template); Leave out; **Take off** (`elTakeOff`, names who comes off first).
  **Follow-ups** (`elFollow`, `standing`): LinkedIn = Zach's list's cadence (text them 2 days after the accept, final 10
  days after that, No response 7 days after the final; due dates on Fri–Mon move to Tuesday), an invite unaccepted 21 days =
  withdraw it; email = follow-up 4 days after, No response 7 days after that; They replied → Call booked (needs its day) /
  Doesn't want to continue (her row only — Zach's list isn't changed). Every step = `elStep` (refused out of order, refused
  for anyone who said they don't want to continue; only if the row is unchanged since read), ← Back a step = the last step's
  fields back. **Results** (`elResults`): 7 / 30 days / all (invites, accepted, emails, replied, calls), each day for two
  weeks, brands she reached. **A brand's window** (`elBrand`, any brand name in her pages): facts, Fit, her week's days,
  people with her status, + Her list (`elQueuePeople`), **+ Add a person** (`elAddPerson`: a Contact for everyone, source
  `elizabeth`; dupes and stopped people refused). **Templates** (Setting `repTemplates:elizabeth`; `elTemplates` /
  `elSaveTemplate`; email, follow-up email, LinkedIn note, LinkedIn message, final reach-out; signed Elizabeth). **Her
  Reached tag**: `reachedBrands.el` → a teal "Elizabeth Oct 21" beside Zach's purple tag (`rbEl`), never his. **Her own
  account**: Operations → Team → **Make it Elizabeth's outreach only** (`setRepAccount`, founding members, never your own
  account; Setting `repAccounts` = { email: { rep } }, read through `src/lib/rep-access.ts`, 30 s memo). That account's
  /api/data calls answer 403 except `REP_FNS` (her `el*`, getMe, listOwners, reachedBrands); `/api/google/start` /
  `callback` and `/api/ops/attachment` refuse it; the page (`getMe.rep` → `body.rep-only`, remembered in localStorage
  `sb.rep`) hides the sidebar, top tabs, search and + Add brand, never loads Home or the recap, and its SB mark
  (`#rep-home`) goes to her Today. Leo hasn't set her email yet (his call: "I'll set it myself later"). Nothing sends from
  the site (rule 7 unchanged). Tests: `node scripts/test-rep-outreach.mjs`, `E2E_DATABASE_URL=$(bash scripts/e2e-postgres.sh)
  node scripts/test-elizabeth-e2e.js` (real handlers + a real signed-in session for the lockout); the page test went with her pages.
- **Leo's picked ideas, built Oct 6 2026** (retired from `build-ideas.ts`): **Weekly scoreboard** on Home (`#hm-score`,
  `weeklyScore` / `setWeeklyGoals`, Setting `weeklyGoals`, defaults `WEEKLY_GOALS_DEFAULT`): invites / accepted /
  replied / calls booked / deals / brands added per New York week (Mon–Sun), this week vs goal + 8 weeks of bars.
  **Deals gone quiet** (`#hm-stale`, `staleDeals`): open deals with nothing at the brand (deal update, outreach
  step, email, board visit) for 14+ days; also an ask on the recap. **Friday wrap-up**: `dayRecap({ day, to })`
  is a range (no to-do); **This week ▸** on Home and Friday's auto-recap open Monday..today with **Copy the week for
  Zach** (`weekText`). **Brand timeline** (brand page, `#brand-timeline`, `brandTimeline`): every touch newest first,
  loaded when the fold opens. **Zach's list on a phone**: `app.html#zach` on a ≤820px screen = `zach-only` (list only,
  "Show the whole Home"). **Sponsor report** (Audience → an event → Sponsor report, `sponsorReport`): print page from
  `audienceEventStats` (now also `byClassYear`, `byAgeBand`) — totals only, rule 9.
- **Home → Today's list for Zach** (Leo, Oct 6 2026: "a button on the home page that can copy a list of what is
  supposed to be sent out today so i can send to zach" + flag queued people who "do not fit a role or there is
  someone who should replace them"). Button in Home's header (and on the recap's To do card) opens `#hm-send`
  (`sl*` in app.html): `todaySendList` = today's LinkedIn queue (the same `getTodayQueue` read the LinkedIn tab
  does) by company, each person with title + link, plus the **queue check** (`src/lib/queue-check.ts`, rules only:
  `personProblem` = no title / not a buyer title (buyers.ts) / refused by the LinkedIn rules (student, store,
  investor…); `checkBrandQueue` offers an uncontacted person at the same brand with a LinkedIn link and a stronger
  title — partnerships > events > marketing = founder — one candidate per person, weakest first). **Copy for Zach**
  = plain text (company, • name — title, link), flagged people left out unless "send anyway" is ticked — **no invite
  notes** (Leo sends the invites himself; format unchanged). **Swap** =
  `queueContact` (the better person) + `passContact` (the flagged one); **Leave out** = `passContact`; Queue on the
  brand page undoes either. **Flagged people stop holding spots** (copy-flagged, Oct 12 2026): the header counts
  "N flagged" (problem only — `todaySendList.flagged`) and "N could swap" (a better person alone, `swaps`); the copy
  button says "Copy for Zach (27) — 3 flagged still hold spots today"; **Leave out the N flagged** (`slHeld` = flagged,
  not "send anyway") = `leaveOutPeople` (preview names each one and why → confirm: one transaction, status passed +
  out of today, so the next load fills their room; Setting `sendListLeftOut`) and "left out N · Undo" the same day
  (`undoLeaveOutPeople`: back with the status and stamp they had). `getTodayQueue` attaches `problem` to everyone
  still to send, so the LinkedIn tab's rows show the same ⚠ (`targetRow`). `node scripts/test-queue-check.mjs`; page +
  e2e in test-today*, the LinkedIn-tab flag in test-outreach-lists.
- **Home → For Zach to do** (`zachTodo` + `renderZachTodo`; deep link `app.html#zach`) — **everyone who
  accepted a LinkedIn invite** until they're finished (`HAND_WAITING` in `route.ts`: accepted/replied,
  no `callAt`, no `handSkippedAt`). Replied by email still shows (Email step ticked, "replied by
  email"); archived / do-not-email brands show with a tag, never hidden. Filters: To do / Waiting only. **Call to book sits under Waiting, not To do** (Leo, Oct 6: not urgent; the status board counts it — `ztIsWait`).
  One-line rows under brand labels (avatar colour follows the brand,
  a 4-dot mini flow, the next step in words), **earliest step first** (Leo: "the earlier the stage,
  the higher up it should be" — `ztCompare`: text back → follow-up → reply to answer → email/DM to
  send → call; longest-waiting first within a step; a brand sits where its earliest person sits and
  keeps its people together); one row open at a time shows the flow
  **Accepted → Text them on LinkedIn (due 2 days after the accept, calendar days, **Tue–Thu only** — Leo, Oct 12 2026: a due day on Fri–Mon moves to Tuesday, `ZT_MSG_DOWS`; waits until then as
  "Text them <day>", late after) → no answer 10 days after that message: Send the final reach-out → still
  quiet 7 days after the final: No response → Replied → They want email → Email to send → Email sent,
  and/or They want LinkedIn → DM to send → DM sent (either or both; picking one logs the reply) →
  Call scheduled** (day picked; sets followUpAt so it shows in Needs action on the day; the end).
  **Cadence** (Leo, Oct 5 2026): `HAND_DM_DAYS = 2`, `HAND_NUDGE_DAYS = 10`, `HAND_QUIET_DAYS = 7` in
  route.ts, sent with zachTodo (`ZT_DAYS` on the page: `ztMsgDue` / `ztFinalDue` / `ztQuietDay`,
  `ztDaysTo`). **No response** is worked out on the page (stage `noreply`, nothing written): off To do
  and Waiting into its own filter chip; a reply any time brings them back. Results → "DM'd, no answer"
  (`followUpsDue`) uses the same 10 days and the same final text, and drops anyone already sent the final.
  **Where every brand stands** (Leo: "view where we are at with our outreach and what status all the
  brands are at so we dont forget to maintain comms"): a full-width board at the top of Home, above
  Zach's list (`zs*` in app.html; Leo, Oct 6: "more defined ... lines between the categories ... move it higher up"; **redone Oct 20 2026** — Leo: "make it easier to read"): **a tab per stage** across the top (`.zs-tabs`, `zsTabHtml`: the stage in plain words, a big count of brands, "N late · N today · N coming up" or a short line, colour edge per stage) — First message due / Final reach-out due / Waiting on a reply (final sent) / Replied / Call booked / No response, empty stages left out — and **the open stage below** (`#zs-panel`, `zsPanelHtml`; `ZS_TAB`, null = the first stage with something late or due today, else the first with anyone; kept through redraws, not remembered) in large rows that never cut a name off (brand, up to two people then "+N more", what happened last, and when: "3 days late" / "in 6 days"; a red / blue / green left edge), split **Late / Due today / Coming up** on the two due stages ("today" only in the heading); 12 rows (8 under 1,400px wide, 6 on a phone) then **Show all N** / Show fewer (`ZS_MORE`). Every brand with someone on the list + every call booked; a row per brand per stage (a brand with people at two stages shows under both), its most urgent person leads; "N late · N due today · N brands" on top. A click opens that person in the list under their filter (`zsOpen`); a call shows its row in Calls booked (`zsCall`). Read-only. `node scripts/test-zach-status.js`.
  **On the brand page too** (Leo, Oct 13 2026: "you should be able to do the steps after they accept an invite on a
  company's card"): under each person whose outreach is accepted / replied, the same card (`.b-zt` slot, `bzt*` in
  app.html; `zachTodo({ brandId })` = one brand's people, booked calls and done steps), one person object shared with
  Home's list (`bztAdopt`, `ZT_BY_ID`), the same handlers (`ztOnClick`… bound on `#brand-body` inside `.b-zt`;
  `ztItemEl` takes the copy on screen, `ztInBrand`/`ztAfter` redraw the card); a finished person (call booked / Not
  needed) is one line with Undo. A step redraws **in place only** — the card, the People pill (`bztSyncRow`) and the
  Outreach row's pill + Accepted/Replied part (`bOutreachStep`, `bztSyncOutreach`) — never the whole page (a reload cut
  off typing in the card); `bztFill` never redraws a card with a focused box. The Outreach row's Replied? moves the card
  on; its Accepted? reloads (the person needs a card). Copy DM copies the card's message. A read sent before a tick never
  undoes it (`ztFresher`, `p._at`). `NODE_PATH=$(npm root -g) node scripts/test-brand-zach.js`.
  "← Back a step" on an open card undoes the latest tick (`ztLastStep`). The stage is computed on
  the page (`ztStage`); every tick/undo is `handStep` (dm, nudge, replied,
  wantsEmail, liPath, liSent, emailed, call, skip). Fields: `dmSentAt`, `nudgedAt`,
  `handWantsEmailAt`/`emailedAt`, `handLiPathAt`/`handLiSentAt`, `callAt`/`callBookedAt`,
  `handSkippedAt`. Two templates (Settings `handEmailTemplate`, `handDmTemplate`; placeholders
  (NAME) (BRAND) (TITLE); both Leo's text by default — `HAND_EMAIL_TEMPLATE_DEFAULT`, `HAND_DM_TEMPLATE_DEFAULT`), edited in
  one modal with tabs (Email · LinkedIn DM · Final reach-out) and a live preview; per-person edits in
  `Target.handSubject/handBody/handDm` (null = follow the template).
  **The first LinkedIn message ("Text them on LinkedIn") is the LinkedIn DM** (Leo, Oct 21 2026: "make the text back on
  linkedin the linkedin dm not the other stuff"; his picks: everywhere, no man / woman, one shared message): the same
  `handDmTemplate` as the "They want LinkedIn → DM to send" step — "Hey (NAME), great to be connected … 15 minutes for a
  quick chat later this week?" (he took the deck line out). One message for everyone: no For a man / For a woman, one
  **Copy DM** on the LinkedIn tab, the brand page (on Zach's list: the card's text, `ztFirstText`) and Results → They
  accepted (`rcFirstReady` reads kind `dm`); the brand page's draft fold shows FIRST DM (`firstDmDraft` = the man's draft,
  else any). Edit template on the card opens the LinkedIn DM; old kinds `first` / `firstB` / `firstBW` open it too. His
  Oct 18 man / woman messages (Settings `handFirstDmTemplateB` / `BW`) and the old single first message (`handFirstDmTemplate`,
  with the deck line) are no longer shown — kept only as stock texts (`readFirstTemplates().stock`). A card keeps its own
  text only when someone really rewrote it (`ownFirstMessage`: edited and ≠ any stock text — the old queue text, the
  LinkedIn DM, his old messages; Reset to template clears it). **The queue drafts' First DM is the LinkedIn DM too**: stored
  drafts keep the old "Thanks for connecting…" text, and every read that hands drafts to the page (getTodayQueue,
  listTargets, getBrand, generateDrafts) swaps in the DM, filled, on both drafts (`leoFirstDrafts`), unless it's their own;
  saveDraft stores a First DM equal to a stock text as '' (= follow the template, so it changes when he changes his), and
  the LinkedIn tab's blur save sends only a box that changed. The invite notes keep Note · M / · W. `[Name]` / `[Brand]`
  fill like `(NAME)` / `(BRAND)` everywhere. `Target.handFirstVariant` is left over from an old test, unused. `NODE_PATH=$(npm root -g) node scripts/test-first-message.js`. The **final
  reach-out** follows a fourth, Setting `handFinalTemplate` (stand-in until Leo saves his; the modal's
  Final reach-out tab); a card's edit is `Target.handFinal` (null = the template; `saveHandEmail`
  `final`), no longer the queue draft's nudge. Leo's note is
  `Target.handNote`; To writes `Contact.email` (old address kept in the contact's notes).
  Open in Gmail (compose URL, `authuser` = signed-in email) / Copy: **nothing sends from the site**,
  so the cap isn't involved. Done fold (30 days) and Calls booked, each with Undo. No CC (Leo's call); one-pager is a download button. The email
  machine skips brands with an accepted/replied/hand-emailed person, and skips follow-ups to accepted
  or hand-emailed people. Results → "To email" is now a pointer here.
- **Doesn't want to continue** (Leo, Oct 15 2026: "some people respond but i want to make sure we dont reach out
  to them again"; his call: the step asks **just this person or the whole brand**). On every open card of Zach's list
  (Home and the brand page), beside Not needed (now only "handled somewhere else"; `ZT_STOP`, `ztDecline` in app.html).
  **Just <first>** = one click, `handStep({ step: 'declined', scope: 'person' })` → `stopContact`: `Target.handDeclinedAt`
  / `handDeclinedScope` + `Contact.doNotContactAt` / `doNotContactBy`. Their status stays accepted / replied (they were
  reached — never `declined`, which reads as never reached). **Their other copies** (`src/lib/do-not-contact.ts`,
  `stopTwins` / `stoppedMatch`: the same LinkedIn profile — typed or percent-encoded — or personal email anywhere, the
  same full name at the brand; copies of copies too, a few hops) are marked in the same moment and their waiting rows set
  aside (Setting `personStopLog`); the toast names them.
  **Everyone at <brand>** = a preview on the card first (the others on Zach's list, today's list, the pool and next in
  line, coming Schedule days, their other copies; left as they are: calls booked, invites still out, open deals, email
  drafts — those never send) → Stop sends its `expect` (changed since → `stale`, shown again): `Brand.stoppedAt` /
  `stoppedBy` + archived + do not email, everyone not yet contacted set aside on purpose, off coming days, Setting
  `brandStopLog` for the Undo. A person stopped on their own can still **widen** to their brand (the brand's Undo then
  leaves them stopped, `targetBefore`). Nobody is reached again, by the system or by hand: `HAND_WAITING` / `NOT_STOPPED`
  (Zach's list, Needs action, follow-ups due, Results' "They accepted — send the DM" via `listTargets`, "They replied —
  keep it moving"), `assertNotStopped` (handStep, markEmailed, queueContact, setTargetStatus incl. DM sent,
  setTargetShelved's Promote), queueBrandTargets (never promotes a marked copy's row), reason `stopped` (outreachGate /
  planRefusal), `isReachable`, the email machine (send and draft paths), Archive's Bring back / Emails on refused while it
  stands, **mergeBrands / combineParent / undoCombineParent refuse** a stopped brand (a merge would end or spread it),
  a marked person's row still waiting is set aside on the stop's record wherever one appears (`setAsideMarked`: a
  merge that carries the mark, a merge's Undo), undoLeaveOutPeople skips them, undoLinkedInLog refuses, and today's
  list, the pool, the queue's count (`reconcileBrandTargets`) and the Schedule's preview (`previewBrandPicks`) leave them
  out (`NOT_MARKED`) — and
  new copies are refused by upsertContact, importContacts (`optedOut`), the LinkedIn capture (a dupe), the SponsorUnited
  capture and SB · Log (`assertLoggable`; 1.3 and + Add from LinkedIn say "doesn't want to continue", never "on Zach's
  list"). The LinkedIn tab's rows say it with nothing to send (`targetRow`); the recap lists a stop but never counts it as
  outreach (`steps[].stop`). A **call booked** there stays in Calls booked marked "Said they don't want to continue —
  cancel it" (`calls[].stopped`, off the status board; the brand page's line too, with **Cancelled**). The brand page: the
  person's card becomes one line with Undo, the pill says "doesn't want to continue", a stopped brand has a banner
  (`#b-stopped`), no → Queue / log / Promote buttons. **Undo** (the bar, the Done fold — "(whole brand)" — the card's line,
  the banner; `ztUndoStop`; through a person it only takes back their own mark — a brand stopped through someone else
  stays, said in the toast) asks `undoStopContact({ preview: true })` first and, for a whole brand, names what comes back
  in a confirm (rule 6); it reads its record inside the stop's locks (`brandStopLog` then `personStopLog`), puts back
  exactly what changed — the person and every copy marked at that moment (cleared by its time), people set aside, the
  Schedule days (one the stop emptied comes back as Best fit while still a sending day) — and names what stays
  (`stays`: changed since, a day gone by or taken off, no record). Merging the person's copies keeps the mark on the
  copy that stays, and its Undo gives every copy the mark as it stands then (`undoSamePerson`). Claude's day words it
  (`stopText`; a stop that already stood is no change). `node scripts/test-do-not-contact.mjs`, `NODE_PATH=$(npm root
  -g) node scripts/test-do-not-contact.js`, `E2E_DATABASE_URL=$(bash scripts/e2e-postgres.sh) node scripts/test-stop-e2e.js`.
- **Invites sent straight from LinkedIn** (Leo, Sep 2026: an unlogged invite that got accepted meant
  Add person → Queue → Invite sent → Accepted). Now one step, **never through a day's queue**: rules pure
  in `src/lib/li-log.ts` (`node scripts/test-li-log.mjs`), writes in `src/lib/li-log-db.ts` (shared by
  /api/data and /api/ingest). **Invite sent** = sentAt now (counts in the day's 30, the weekly limit,
  accept rates; They accepted later). **They accepted** = status accepted with **no sentAt** (Leo's call:
  only accepts get logged this way, so they stay out of the weekly limit, coverage and accept rates);
  its TargetEvent is Zach's list's acceptedAt ("Text them" due 2 days after the log, `HAND_DM_DAYS`). Because of that,
  "was this brand/person contacted" must use `wasInvited` / `INVITED_WHERE` in route.ts (sentAt OR status
  sent/accepted/replied/converted), **never sentAt alone**. A log never moves anyone backwards; the person
  is found by profile link anywhere or by name at the brand (no second copy; on file at another brand →
  refused, naming it); a new brand always gets a category (keyword `guessCategory`, never a model call).
  Where: Home → Zach's list **+ Add from LinkedIn** (`findLinkedInPerson`, `brandLookup`,
  `logLinkedInPerson`; a pasted link fills the name via `nameFromSlug`), brand page People rows
  (**Invite sent ✓ / They accepted ✓**), **+ Add person**'s "On LinkedIn" chips, and the **SB · Log**
  pill on a LinkedIn profile (`scripts/linkedin-log.user.js`, Zach's browser — below). Every log has an Undo (`undoLinkedInLog`: 30 min, only while nothing happened since;
  removes a person the log made). The brand card says "invited outside the queue" for an accept with no
  invite date, and a draft written after the send is "The first DM, ready to copy", never "the note that
  went out".
- **Outreach → Week plan** (Leo, Oct 18 2026: "a page that fills up to around 100 brands … the top 100 ranked … a search
  bar to add brands … add brands … by filtering through categories … have the brands i want to reach out to in a week set
  up before … then … randomly put them into the days for the week which i should be able to move between days"; his picks:
  a **bank spent week by week**, an **even mix of rank**, a spread day takes **only brands from the list**). Rules pure in
  `src/lib/week-bank.ts` (`node scripts/test-week-bank.mjs`); `wp*` / `WP` in app.html (`#weekplan`, tab between Results
  and Schedule). **Redone Nov 19 2026** (Leo: "it's really crowded, and it brings up the same brands over and over again.
  I want a list, and I want it to be easy to add, for each day, the next 100 ranked brands, their score, and their category
  … separate by category or just separate by 1 through 100. I can press pass … the head banner at the top of it comes down
  and covers some of the page"; his picks: **pick the day once** — every row has one + Add — and **Reach out again in a
  view of its own**). **The list is the NEXT brands**: `buildBank` holds only brands still waiting — one of the system's
  picks that is on a coming day or in today's list has left it and the next-ranked brand has its place (`composeBank`'s
  `placed`; on Nov 19, 21 of his 100 were already dealt with and still shown); a brand he added by hand stays on it while
  it sits on a day or can't go, uncounted (`rank` 0 — the page's "Added by you, not waiting" fold); `rank` counts waiting
  brands only. `weekBank` (no week) returns **every coming sending day of this week and next** (`days[]` each with `week` /
  `which`, its pinned brands with `fit`), `bank.passed` (brands on a Pass now, soonest back first) and `passDays`;
  `weekBank({ week })` narrows the days to one week. **The page** (nothing hangs over the list — the old week bar, day
  tiles, the day that opened over the list, cards, status chips and drag-and-drop are gone): the title with **✦ Fill this /
  next week for me** (the spread, for the picked day's week) and "Last fill · Undo it"; a **row of days** (`#wp-days`,
  `data-wppick`: n / cap, a meter, open spots, brands; "This week" / "Next week" when both show) — the first with room is
  picked (`wpPickDay`, `WP.day`), and it scrolls away with the page; then two columns (`.wp-box` / `.wp-cols`, by container
  width: under 1,240px of room the day sits over the list and nothing sticks, under 760px each row restacks): **the table**
  (`#wp-list`, a grid per row `.wp-row` so headings and rows share fixed columns — never a content-sized column; only its
  heading line `.wp-head` sticks under the top bar): # · Brand (tags only when they say something: **yours**, big, Thin ·
  n reachable, the Reached tag) · Score · Category · Would go · **+ Tue 24** (`wpAddBtn`, the picked day — `wpPlace` →
  planAddBrands) · **Pass** (one click, a month — `wpPass` → passBrandToday) · ▾ (asks in the row: **Remove for good** →
  weekBankRemove); and **the day beside it** (`#wp-rail`, sticky beside the list, its own scroll: ‹ › other days, n / cap,
  its brands each with × (planRemoveBrand — back on the list) and **Move…** (another day = planMoveBrand, or Pass, which
  asks first), and "Only what I put here" / "Let Best fit fill the open spots" = setListDay). **Ready to go first** (Leo, Dec 4 2026: "right now its tough to find sufficient
  brands to reach out to, how can i get the best ones to top of list"; a switch, `#wp-filters` `data-wpready`, `WP_READY`,
  per browser in localStorage `sb.wpReady`, **on by default**): the 1–N view shows **Ready to go** (the contacts label
  Ready — enough people on file to go out whole) first, then **Need people first** (Thin / No one reachable), each best
  Brand Fit first, the # following the order shown (`wpReadyOrder`, `.wp-g-ready` / `.wp-g-need`); By category puts each
  category's ready brands first the same way; the bar says "N ready to go". Off = plain Brand Fit order. **Views** (`#wp-views`,
  `WP.view`): **1–N** by rank · **By category** (the same brands under a heading per category in Category-priority order,
  the # its place overall; "See all of X →" or the category menu `#wp-cat` — shown only here — opens that category's whole
  ranking, `weekBankBrowse`, with the Outreach filter) · **Reach out again (N)** (its own table: last outreach, due / late,
  who was never contacted, + day = `reachAgain`, then "On <day> ✓ · Take off", Pass; 25 then Show more). **Search** (the
  box, never redrawn) shows results in the same table: a brand waiting on the list shows its list row, one due again
  reaches out again, else + day (weekBankAdd then planAddBrands — on his list and on that day) and **Save to list**
  (weekBankAdd alone), "Anyway →" for a giant / a reached brand (a click, never Enter; Enter puts a plain add on the picked
  day). **Rows stay under the mouse**: a row acted on keeps its place as "On Tue Nov 24 ✓ · Undo" / "Passed for a month —
  back Dec 19 · Undo" / "Taken off this list · Undo" (`WP.gone`, `wpGhost`, `wpGhostRow`) and leaves only once it's 15 s
  old **and the mouse is off the table** (`WP.over`, `wpPrune`) — a quick second click never lands on the next brand; the
  next-ranked brand comes in at the end. Every change shows at once and the page reads `weekBank` when the last one is
  answered (`wpDo`; `fail` takes back what the page showed; a refusal says why). Folds under the list: Added by you, not
  waiting · Passed — back by themselves (**Bring back now** = passBrandToday off) · Removed for good (Put back). "Show the
  next [100]" = `weekBankSize`. The fill's preview (`#wp-pv`) is part of the page, above the list — Shuffle again, Put
  them on the days, Cancel / Esc.
  **Reach out again** (Leo, Oct 18 2026: "recommend for me to reach
  out to brands again if there are decision makers who i did not reach out to yet, also if i reach out to a brand again
  it should be around 1 to 2 weeks later"; rules pure in `src/lib/reach-again.ts`, `node scripts/test-reach-again.mjs`):
  `weekBank.again` (`againRows` / `againOf` in route.ts) = brands reached before, **nobody replied** (Leo: "if someone has
  replied then we prob shouldnt reach out to their company again" — `repliedAtBrand`: a reply anywhere, a no, someone who
  doesn't want to continue, a call booked, put in talks; **an accept alone doesn't stop it** — the card says "N accepted,
  on Zach's list"), no deal, not set aside (archived, do-not-email, not US, stopped, on a Pass, a held
  giant, closed / ruled out), **a week or more since the last outreach** of any kind (invite, hand or machine email,
  **Zach's DM / final reach-out to someone who accepted** — `alsoAt`; `AGAIN_FROM_DAYS` = REST_DAYS), and a **decision
  maker never contacted** (`freshDecisionMakers`: a buyer title —
  partnerships > events > marketing = founder — or marked decision maker, reachable, not stopped, not flagged by the queue
  check, no outreach on any row of theirs, not passed or shelved by hand; next in line counts as fresh), **in the US
  unless the company is based outside it** (Leo, Oct 18 2026; `src/lib/abroad.ts`, `node scripts/test-abroad.mjs`:
  `personWhere` = a region in the title — "UK Partnerships Manager", "DACH", "APAC", "Canada & Latin America"; "North
  America" = the US — else `Contact.location`; `basedAbroad` = `Brand.hq`, else more people on file located abroad than
  in the US; not known = the US. Left out people are counted, "N outside the US left out"; at a company based abroad
  people in the US go first; `loadAgainExtras` reads locations, hq, calls / talks, deals and DMs). **Due** days
  7–14, **late** after (still listed, late first). The view's + day →
  `reachAgain({ brandId, date, contactIds? })`: refuses with why (`againWhyText`; under a week, resting,
  the day full) before writing; else up to the brand's opening number of them (`againCount`) get a waiting row (new, or
  next in line brought back), are **chosen** (`noteChosen` — chosen people go first and all go, though the brand has
  invites out, which a plain re-add never sends past) and the brand is pinned on that day (`planAddCore`; onto today it
  queues them now). Take off and the day's Move… use planRemoveBrand / planMoveBrand like any brand on a day. The
  Schedule's **Ready for a second try** fold stays (its own stricter rule: withdraw invites 21+ days old first).
  **The list** (Setting `weekBank` = { size, hand, removed }; `buildBank` in route.ts) = brands Leo added (search box =
  `searchPlanBrands` for the picked day; a category's ranking = `weekBankBrowse`; a giant's Anyway OKs it, `okGiants`) +
  the brands a Best fit day would pick by itself (`bestFitEligible`, someone would go out, not going out today, not on a
  coming day), **best Brand Fit first** (`compareBank`: fit, then ready, then name — not Ready before short), up to its
  number (`weekBankSize`, 10–300, default 100; his waiting adds count toward it). It is worked out on every read: a brand
  reached, put on a day or passed drops out and the next one comes in. Remove for good = `weekBankRemove` (remembered — the
  list never puts it back; on a brand already on a day it asks and takes it off that day too, `offDays`); Put back =
  `weekBankPutBack`. A
  hand add leaves once something goes out to it after it was added (`handSpent`) or it's archived / do-not-email / not US /
  in talks / stopped (pruned on the next `weekBank` read). Advisory-locked writes (`updateBankState`). **The week**:
  `planWeeks` = this week (Mon–Sun, New York) while it has a sending day after today, and next week; today is never a
  column. Each day's room = `weekRooms` (35, or what LinkedIn's 100 in 7 days leaves — days counted full in date order)
  less its pins going (`weekColumns`, from getOutreachPlan's cards). **Spread** (`weekSpread`, preview → apply,
  `seed` = the shuffle; Shuffle again = a new seed): `spreadWeek` deals the list's waiting brands in rank order, each
  whole, onto the fitting day dealt the fewest brands so far (ties at random) — #1–#3 on three different days, #4–#6 the
  same — never past a day's room, one big company a day (`BIG_PER_BEST_FIT_DAY`); a brand too big for every room left is
  passed over (named) and waits for next week. Apply writes exactly the preview's days through `planAddCore` (a brand
  pinned elsewhere since is left there, named), marks every spread day **list-only** (Setting `outreachListDays` = { day:
  { at, by } }) and logs Setting `weekSpreadLast` for `undoWeekSpread` (preview → confirm: off what still sits where it put
  it, a moved one stays, days it marked go back; today's never touched). **A list-only day** has no automatic picks:
  getOutreachPlan's rows (`list: true`, offTheme 0), getTodayQueue (`listDay`; its fill only for Fill to 30 — `__fill`
  from fillToday — and then from the list, its order; Ready if you have room = the list), Plan my week (`WeekDayIn.list`
  → source `list`, nothing added), the morning roll treats it like a Best fit day (what was only shown goes back);
  its Fill box / suggestForDay offer the list (`bankSuggestRows`, `data.list`). `setListDay` = **Only what I put here** /
  **Let Best fit fill the open spots** (the day beside Week plan's list; the Schedule's day ⋯). Moving on the page = the
  Schedule's handlers (`planAddBrands`, `planMoveBrand`, `planRemoveBrand`). The Schedule shows a list day with a **Week list** tag and no category menu; the
  LinkedIn tab says "Today takes only your week list". Tests: `node scripts/test-week-bank.mjs`, `NODE_PATH=$(npm root -g)
  node scripts/test-week-plan.js` (page), `E2E_DATABASE_URL=$(bash scripts/e2e-postgres.sh) node scripts/test-week-plan-e2e.js`.
- **Week plan → the week board** (Leo, Dec 19 2026: "build out the week plan tab … skip weeks and move brands around easier,
  add days and subtract days from a week, and plan future weeks"; his picks: **take a week off** — and take the next two
  weeks (Christmas, New Year's) off — a **board of the week's days with drag**, **four weeks**, a day taken out sends its
  brands to **the next sending day**, and "see what was supposed to go out earlier in a week and what actually went
  out"). It replaced the row of day buttons (`#wp-days`, `wpRenderDays` → `wpBoardCol` / `wpPastCol`, `.wpb-` CSS). Data =
  `weekBank.board` (`weekBoard` in route.ts; rules pure in week-bank.ts: `boardDays`, `weekOffTargets`, `nextSendingAfter`,
  `pastDayCompare`, `addHistory`): this week and the three after (`BOARD_WEEKS` 4 — `planWeeks(…, ahead)` now goes 3 weeks
  past this one for `weekBank` / `weekSpread`, so `days[]`, + Add, Move… and the fill reach every week; `which` can be
  `later`; the LinkedIn tab's row keeps two weeks). A tab per week (‹ ›, `WP.week`; picking a day — or the LinkedIn tab's
  Move brands on Week plan →, now any coming day — shows its week), a column per Mon–Fri (the weekend only when it sends or
  sent): **a coming sending day** (head click = the day + Add uses; n / cap, a chip per brand, **drag a chip to another day**
  = planMoveBrand, × = planRemoveBrand, **drag a list row onto a day** = wpPlace / wpAgainPlace / wpAddDay — `WP_DRAG`,
  `wpDrop`; **−** = `removeDay`), **a day off** (Put it back = undoMoveDay, preview first; with no record, + Send on it =
  setExtraSendingDay), **no outreach** (+ Add this day = setExtraSendingDay), **a day gone by** (Went out · people · brands,
  each brand — "added" when it wasn't planned — then Planned, didn't go → where it sits now), **today** (sent so far, a link
  to the LinkedIn tab). **Take this week off** = `skipWeek({ week })`: preview names each sending day left, its brands and
  where they go — the same place in the first later week that still sends (Tue → its first day…, `weekOffTargets`) — then
  `confirm` + `expect` runs moveDay day by day (each day goes off, Setting `outreachSkipDays` as ever) and logs Setting
  `outreachWeeksOff` = { weekStart: { at, by, days: [{ date, to }] } }; the tab says "Week off", **Put it back** =
  `undoSkipWeek({ week })` (preview, then `confirm`: undoMoveDay on each of its days, last first). **−** = `removeDay({ date })`:
  moveDay to the next sending day (preview → `confirm` + `expect`; the page's confirm names who goes there and who goes
  back to waiting); its Undo is the off day's Put it back. **Planned vs went out**: the morning roll records each day gone
  by before it carries anything (`recordPlanHistory` in rollOverUnsent: the day's pins + what it showed by itself
  `outreachDayRows` + what the fill queued `outreachAutoQueued`) in Setting `outreachPlanHistory` (45 days, the first record
  of a day stands); went out = invites dated that New York day. Days before Dec 20 2026 weren't recorded and say so.
  skipWeek / undoSkipWeek / removeDay are ClaudeActions only with `confirm` (claude-day.ts NEEDS_YES). **Not built** (ask Leo
  first): copying a whole week to another, a week's own category, dragging onto a day off to reopen it. Tests: the board's
  rules in `test-week-bank.mjs`, the page in `test-week-plan.js` (14), real handlers in `test-week-plan-e2e.js` (the last two).
- **Week plan → Drop and the queue pool** (Leo, Dec 20 2026: "click on a day and easily remove a brand or put a brand off
  outreach for a month which should be called drop … a queue pool which i should be able to filter to have like brands over
  75 rated on to add to each day"). **Drop** = Week plan's word for the month's Pass (`wpPass` → passBrandToday, unchanged
  server-side; the list rows, the rail, the Move… menu, the ghost rows "Dropped for a month", the fold "Dropped — back by
  themselves"; the rest of the site still says Pass). Every brand on a board day and in the rail has **Drop** beside **×**
  (× = back to the pool). Drop is **one click, no question**; off a day it leaves a dashed "Dropped · Undo" on that day for
  20 s (`WP.dropped`, `wpDroppedHtml`, `wpUndrop` → wpUnpass: the Drop lifted, back on that day). **The queue pool** = the
  list, retitled, with score chips Any score / 50+ / 65+ / 75+ / 90+ (`WP_MINFIT`, per browser in localStorage
  `sb.wpMinFit`; `wpArgs` → `weekBank({ minFit })`): with a score, **every waiting brand at that Brand Fit or higher** —
  not only the next `weekBankSize` (`composeBank(…, { minFit })`, `poolMinFit`, up to `POOL_MAX` 600; a hand add under the
  score is out of the view; "Show the next" is hidden). Tests: `test-week-bank.mjs`, `test-week-plan.js` (15), the e2e.
- **Week plan → a day opened up** (Leo, Dec 20 2026: "expand on a day and then be able to see how many people are going
  out per brand and more info on the brands so i should be able to expand and add"). **⤢** on a coming day's column
  (`data-wpexpand`, `wpOpenDay`, `WP.open`) puts that day in the board's place (`wpRenderOpenDay`, `.wpx-` CSS): ← Back to
  the week / Esc, ‹ › other days, n / cap, brands, open spots. A card per brand in the order it goes (`wpXBrand`): name,
  score, tags, category · tier, sales / raised / LinkedIn size, website and LinkedIn, why it scores (the Brand Fit reasons
  with points, top 4), "N people going" (or waits / won't go and why) and **everyone going** — name (opens the brand page at
  them), title, LinkedIn ↗ or Find ↗ — with Move… / Drop / ×. Beside it **Add to <day>** = the queue pool (score chips, a
  filter box that redraws only the list, 20 then Show more, + Add = wpPlace onto that day; nothing matches → Search every
  brand). Data: `weekColumns` now names everyone going (`getOutreachPlan({ __full, __weeks })` — the days of this week and
  next the Schedule has no column for come from `moreDays`) with each person's `contactId` / `linkedinUrl` (`findContact`),
  and per brand `tier`, `label`, `liMembers`, `salesCents`, `fundingCents`, `why`. Tests: `test-week-plan.js` (16).
- **The Reached tag** (Leo, Oct 18 2026: "all over the site for any brand that has been reached out to i want a tag that
  shows that"): `reachedBrands` = every brand reached out to by `isReached`'s rule (an invite ever — logged outside the
  queue or withdrawn since, an accept / reply, a hand or machine email) → { id: [first day, last day, stage r/a/i/e/w,
  invited, emailed, last accept day ('' = none — Home → Accepted's `isAccepted` / `acceptedWhen`)] }. The page keeps one map (`RB`, `rbLoad`: at the start, every tab change and window focus — at most
  every 30 s — and after any call in `RB_WRITES`, e.g. setTargetStatus / logLinkedInPerson / markEmailed / handStep);
  `rbTag(id)` draws a slot the map fills — **"Outreached Oct 12"** (the last outreach), or **"Accepted Oct 14"** once someone
  there accepted (Leo, Nov 8 2026: "when it says reached on a date I want it to say outreach to … if someone has accepted …
  accepted on … date"; class `.acc`), purple; tooltip = first/last day, the accept, how many invited / emailed, how far it got), painted again when the map lands (`rbPaint`). On: Brands table (its Outreach column), the brand page header, Needs contacts,
  Stock take, Brand Fit review, People, fill schedule, Read on Zach's LinkedIn, the Schedule's cards / Fill box / find box /
  drill-in / contacts check / Plan my week, Week plan, the LinkedIn tab's brand cards, All targets, Archived, global search,
  Today's list for Zach, Deals board, Show Board requests / In talks / visits / code lookup, Partners, Discover (added),
  Clarify, Duplicates. Left off lists where every brand is reached by definition (Results, Zach's list and its status
  board, sent today, the recap). A new brand list: add `rbTag(<brand id>)` next to the name.
  `NODE_PATH=$(npm root -g) node scripts/test-reached-tag.js`.
- **Outreach → Schedule** (`getOutreachPlan` + the `sd*` / `renderSched*` code; plan in Setting
  `outreachPlan` = `{ "YYYY-MM-DD": { category, brandIds } }`, one brand on one day) — full width,
  today (if a sending day) + the next 3 sending days as columns. Every brand carries a **contacts label**
  (`contactLabel`, same on server and page): reachable = email OR LinkedIn; need = `workPeople` ??
  (big company 10 : established or a **Top category** 4 : 3 — `workNeed`, `top` required; every reply that labels reads `LABEL_BRAND_SELECT` (category included), and
  `isBigBrand` / `contactLabel` require name, aka and liMembers so a short select fails tsc — the LinkedIn tab
  used to call a 120-person established brand "big, works 10" while the Schedule said 4); Ready ≥ need,
  Thin 1..need-1, No one reachable 0. A brand goes out **whole**,
  opened to its thread count (`previewBrandPicks` mirrors `queueBrandTargets` without writing;
  `fillWholeBrands` is shared by the preview and `getTodayQueue`, so what the Schedule says is what
  the LinkedIn tab stamps; a day never passes **35** — unless Leo gives one day more: **`setDayLimit({ date, limit })`** (Leo, Dec 15 2026: "i
  want to do 100 invites tomorrow"; 1 to 100, null / 35 = back to 35; today or a coming sending day; Setting
  `outreachDayLimits` = { day: { n, at, by } }, past days drop out; a ClaudeAction; no button — Claude runs it with
  `node scripts/cc.mjs setDayLimit '{"date":"…","limit":100}'`). `dayLimit(day)` replaces the flat number for that day
  everywhere a day's room is read: queuePlannedToday's stamp, the Schedule's waits / ready / over / `days[].limit`,
  weekCap's daily part (so LinkedIn's 100 a week still leaves the week's other days nothing), Plan my week (`WeekDayIn.cap`),
  getTodayQueue's `cap` / handSpots, planAddPreview, Fill to N, getOutreachDays' `limit`; loaded before every /api/data
  handler with the category priority (`loadDayLimits`), in scheduleStamp's settings; the LinkedIn tab's day view says
  "This day takes up to 100 — set just for <day>" (`test-outreach-days.js` 9, `test-outreach-days-e2e.js` 8) — `DAILY_SEND_LIMIT` in route.ts (Leo, Nov 15 2026: "fill the sending days this week
  with best fit brands (35 a day)"; it was 30 since Sep 28 2026, 20 before — wherever these notes still say "the day's 30",
  "Fill to 30" or "the flat 30", read 35; Elizabeth's `REP_DAILY` stays 30); a normal Tue–Thu is 35 + 35 + 30 = 100,
  the third day stopped by LinkedIn's week (`weekCap`); the page shows the server's number via `sdCap()` / `SENT_TODAY.cap`, never a literal;
  the system's own picks stop sooner when LinkedIn's week leaves less — `days[].cap` / `sdCap(key)`, below). Pinned cards say who goes or exactly why not
  (`outreachGate` + `reasonText`). **Kept simple** (Leo, Oct 7 2026: "a little clunky there's a lot going on"):
  on screen = Plan for Zach / What went out / **More ▾** (Plan my week, Undo week plan, Category priority,
  + Add a sending day, Hide too small), the LinkedIn weekly line only when it warns, the find box, the
  contacts check as one line (nothing when every brand is ready), the day columns, Categories & coverage
  folded (`#sched-catfold`, remembered in localStorage `sb.schedCats`; drawn and read only while open). A card is one row — name, contacts
  dot, tags, × (Unpin; on any day's automatic row Not now = a month's Pass, `passBrandToday`) and ⋯ (up / down, ⤒ Move to top, Move to, Send today anyway, **Pass for a month** on a planned card,
  LinkedIn people, SponsorUnited, Archive, links); a day's ⋯ has Move what's left (today) / **Move this day to…** and
  **Lock this day** (later days, below) / Remove this sending day / See every brand; Invited today is a fold.
  **Lock the days** (lock-days; Leo, Oct 12 2026: **only when he clicks Lock** — his Oct 7 rule that open days
  re-rank stays): a later day's automatic rows re-rank on every load as people are found and brands are added, so
  they're tagged "Best fit · may change" ("may change" on a category day; today's aren't — its rows go into the
  LinkedIn list as they are). **Lock this day** (day ⋯) and Plan for Zach's **Lock these days** (`lockDays`,
  `lockRows`) name every brand first, then pin exactly the rows on screen in order = `planWeek({ apply, lock: true,
  days })` — same Undo as Plan my week (More ▾ "Undo the lock"; `planWeekLast.lock`). A brand pinned nowhere but
  shown on a day is "Shown on Thu (not locked)" on the brand page (`planDayChoices.brand.shownOn`), "Shown on Thu,
  not locked · Add moves it to Wed" in the add boxes (`planBrandRow.shownOn`) and in Put on a day's preview
  (`planAddPreview` results `shownOn`) — read from Setting `outreachShownDays` (`readShownOn`). Plan my week also
  leaves out every brand in **today's column** (pins and automatic rows, stamped or not — it used to move today's
  top picks to tomorrow on a sending morning). **Move this day to…** (skip-day; Thanksgiving, Dec 24, Dec 31 are
  Thursdays this year): a later day's ⋯ → a later day, the next off day (opens it) or "No day — take it off" →
  `moveDay` preview card in the day (each planned brand: going / waits past the 30 / can't go there and why → back
  to waiting; the category: onto a day with nothing planned the whole plan moves — category and pins in order —
  else the pins go at the end and the day's category stays behind, named; hand pins outside the target's category
  named) → **Move the day** sends the preview's `expect` (changed since = `stale`, shown again). The day goes **off**:
  Setting `outreachSkipDays` = { day: SkipLog } (`src/lib/skip-day.ts`, `node scripts/test-skip-day.mjs`), folded
  into `readExtraDays()` as `.skips`, so `isSendingKey` / `planningDays` / `scheduleDays` / `nextSendingAfter` / the
  queue rules' next sending day / the morning roll all skip it: no column, no automatic picks, Plan my week leaves it
  out, nothing is put on it (an extra day moved is closed too). The toolbar shows "Thu off · Undo"
  (`getOutreachPlan.skipDays`) = `undoMoveDay` (preview, then: the day back with its category and the brands still
  where the move put them or pinned nowhere now; ones Leo moved since stay, named; the target's category back if
  unchanged; a day the move opened closes once empty; onto a target that has since become today, those brands'
  unsent people come out of today's list — named in the confirm — a brand that sent today stays there, and today
  never closes). The move's preview judges by the calendar its apply makes (the day off, the target open —
  `planAddPreview(…, ctx)`), so a part-sent brand's sitting reads the same in both. Wherever a menu offers "(adds it as a sending day)" a day
  taken off reads "(send on it after all)" (`sdOffWord`, `planDayChoices.offDay.skipped`) and picking it reopens it
  — `openDay(key, extras)`, used by setExtraSendingDay / planAddBrands / moveUnsent / moveCarried / moveDay (its
  Undo goes; the plan that moved stays). undoPlanWeek never puts a brand back on a day taken off, and on a day that has since become today keeps a
  brand that already sent today there (its rest) and names whose people leave today's list (`stay`, `unqueue` in the
  preview, as undoMoveDay does); undoDayTheme
  refuses one. **A calendar change re-sits part-sent brands** (second review, Oct 13 2026): a day opened (or a day
  off taken back, an Undo of Move this day) between a part-sent brand's first day and the day it was pinned to for
  its rest made that day "rests two weeks" and the rest never went — `resitPinned(plan, before, after)` moves a brand
  pinned on its old second sitting day to the front of its new one, in setExtraSendingDay / planAddBrands /
  moveUnsent / moveCarried (adding a day) and moveDay / undoMoveDay; `resat` in the reply and in their previews
  (`resitPreview`; the page's `sdResatText` / `sdResatLine`). **Taking a day off re-sits too** (third review, Oct 13
  2026): Remove this sending day (`setExtraSendingDay` off — today or a later extra day) and Move this day to… with no
  target (or a pin refused at the target) run resitPinned **before** the day's plan goes, so a brand pinned there for
  its rest (carried in by the roll, or by Off queue / ×) moves first onto its new second day instead of "back to
  unscheduled", where it then rested — `restOn` / `resat`, the moveDay card's row says "the rest of its first outreach
  goes <day>", and Remove this sending day asks the server first (`setExtraSendingDay({ on: false, preview: true })`)
  so its confirm names them. The rest of a closing extra day's pins still go back to unscheduled, named — and today's
  that already sent some on their first day go first on the next sending day (pinRestOfSitting). **A preview for a move
  that opens a day reads the calendar with it open** (planAddBrands and moveUnsent with addDay: `openedDays`, the
  resat plan; `carryBrands(…, { q })`), as their applies do — it used to say "rests two weeks" for a half-sent brand
  the apply then moved. Adding: **Find a brand** box above the days (`renderSchedFind`,
  `sf*`; never redrawn, so focus and text survive refreshes): day chips (last pick in localStorage
  `sb.schedFindDay`), rows from `searchPlanBrands` = the whole roster ranked in memory by
  `src/lib/brand-search.ts` (exact → starts with → word → contains → aka → spelling slip "did you mean";
  `node scripts/test-brand-search.mjs`), then addable first, then Brand Fit; each row says what Add does on
  that day (incl. "N in today's queue — Add moves them"); ↑ ↓ Enter adds a plain add only ("Add anyway" and a
  spelling guess = click or Shift+Enter; an Enter before the rows land adds only an exact addable match, and only
  for exactly that text); a query of only dropped words ("co", "the") searches the plain name; **Paste a list**
  (`matchBrandList`; a list pasted into the box opens it for the chosen day). The day's **Fill box** = "N open
  spots · Fill to 30" + a "Suggestions" fold (`suggestForDay`; follows the day's category — no menu of its own;
  Best fit = every category, best fit first; on a category day Fill to 30 takes only that category, other
  categories listed under it with + Add). **Rows stay under the mouse** (fillbox-misclick: a quick second + Add
  landed on the next brand, or on a name): going busy only greys Fill to 30 (`sdFillBtnState`, no redraw), the
  "Adds …" line is always one line (greyed while stale), a clicked row turns "Adding…" → "Added ✓" in place and
  keeps its slot (`SCHED.adding`, `sdKeepAdding`, ~8 s after the list drops it), the + Add button has a fixed
  width, and `sdRefresh` holds the clicked row on screen (keepPlace; `SCHED.fillHit` when a redraw replaced the
  button) as the added brand's card lands above the box; tick rows → **Add N ticked** = one `planAddBrands`
  (`SCHED.fillSel`). Category drill-in with multi-select (`categoryBrands`). Moving: drag onto a
  day or "Move to" (`planMoveBrand`; moving off today un-stamps unsent people, nothing shelved). Plan
  writes go through `planAddBrands` / `planMoveBrand` / `planRemoveBrand` / `planSetCategory`.
  **Put on a day outside the Schedule** (Leo: "make sure adding brands to days is easy"): the brand
  page's Schedule line (`bpLoad`: where it stands — on a day and who goes, in today's queue, or why
  it can't — plus Put on a day / Move to… / Take off; off today also passes it for today), the
  Brands list's tick bar and Stock take's lanes ("Put on a day (N ready)", a day's worth pre-ticked)
  share one picker (`pdCtx`/`pdHtml`): pick a day → `planAddBrands({ preview: true })` shows who
  goes, what moves off another day or out of today's queue, and a warning past the day's 30 → Add
  sends exactly the previewed ids. Days = `planDayChoices` = the Schedule's columns
  (`scheduleDays`, shared with `getOutreachPlan`) + the next off weekday, which `addDay` opens as
  a sending day; `planAddBrands` refuses a non-sending day without it.
  **Best fit is the default day** (Leo, Oct 7 2026: "from now on … just put the best fit brands that we haven't
  reached out to there"; replaced the category rotation by date): a day without a category = `BEST_FIT_DAY`
  ('bestfit'; `dayTheme(cat) = cat || 'bestfit'`, `isCategoryTheme` / `autoDayRanked` in route.ts) — in getTodayQueue,
  getOutreachPlan, fillToday (hands every day to getTodayQueue), suggestForDay ('bestfit' = every category,
  fit first, Skip left out) and Plan my week (an open day stays Best fit, `source: 'bestfit'`; "Let the plan pick
  a category" = the old rules via `__pick` / `openDays: 'pick'`). **A day Leo gives a category** reads the
  whole of that category the same way (`autoDayRanked` — getTodayQueue, the Schedule's day rows, fillToday; it used
  to read only the 300 best people waiting in the pool, across categories, so a category day came up short and
  disagreed with Plan my week): never reached, best Brand Fit first, too small and out of business out like
  everywhere, but a **Skip** category still goes on its own day (Leo's default, Oct 12 2026: he chose it —
  `bestFitEligible(…, { allowSkip })`). **Fill to 30** (`fillToday`) asks getTodayQueue for every theme: whole
  brands while they fit the day's room, never a 10-person brand into 2 spots, "already" only when the day is full;
  it answers `brands` and, when spots stay open, `smallest` ("nothing in Energy fits whole — the smallest needs 4");
  a today closed by Move what's left adds nobody. getTodayQueue reads the day's ranking on a full day too, so
  Ready if you have room offers the next whole brands. Who: `bestFitRanked` / `bestFitEligible` /
  `BEST_FIT_BRAND_WHERE` — brands **never reached** (no invite, no email; a "Withdrew" doesn't count), not archived /
  do-not-email / not US / in talks / out of business, not too small, not a **Skip** category; read from brands,
  not the waiting pool (a brand with nobody queued yet is still a pick — queueBrandTargets opens it), best
  Brand Fit first; a brand already in today's list only takes its waiting people (never topped up). The menu:
  "★ Best fit — not reached yet" first, then categories grouped Top → Skip (`sdCatOptions`, from
  `getOutreachPlan.priority`). `CAT_NAMES.bestfit` is added after `CAT_KEYS` so it never files a brand.
  **The category menu replaces the day's list** (Leo, Oct 6–7: "the drop down menu sometimes doesn't replace the
  entire list so make sure that happens"): `planApplyCategory({ date, category })` previews (writes nothing) via
  `dayThemeChanges` — planned brands outside the new category (on Best fit: planned brands it would never pick),
  today's unsent queued people at other such brands, a today closed by Move what's left. Nothing to take off →
  applied at once; else the day shows a card naming each (Replace the list / Just change the category / Cancel).
  Apply sends `expect` (the preview's signature; anything changed since → `stale`, shown again), writes the
  category, unpins back to the pool (never onto the next day), un-stamps (queuedFor null, nothing shelved), reopens
  today, refills today's queue; Best fit keeps its remaining pins in fit order. Brands that sent today are never
  touched, nor a part-sent brand finishing its first sitting that day (the roll carries it there first; Best fit
  never picks a reached brand, so "Make the day match" used to take it off and rest it — `finishingSitting` in
  dayThemeChanges and the day's `offTheme`); a planned brand coming off today takes its queued people with it (named on the card). The new order of
  the pins Best fit keeps is shown before it's written ("Use this order"). Taking a brand off today (× /
  `planRemoveBrand`) also passes it for today, or Best fit would pick it straight back up. A brand in today's
  queue is never shown on a later day. Undo = `undoDayTheme` (Setting `dayThemeLast`, incl. `refilled` = who today's
  queue took in for the new category, taken back out; never re-queues a brand passed today, archived or planned
  elsewhere; preview, then puts category, pins and queued people back;
  the toolbar's "Undo" link via `getOutreachPlan.themeUndo`). `offTheme` per day = what a re-pick would take off →
  "N brands don't fit … Make the day match". **Category priority** (Setting `categoryPriority` over
  `DEFAULT_CATEGORY_PRIORITY`, `getCategoryPriority` / `setCategoryPriority`, More ▾ → Category priority… modal
  `#cp-scrim`): Top +30 / Middle +15 / Low 0 / Skip 0 and never picked by itself (a hand add still works).
  **Pass = a month off** (Leo, Nov 16 2026: "if i dont want a brand can i pass them for a month"; it was two weeks since Oct 7 2026 — "when i pass on a brand it should not show up in the outreach tab again for at least two weeks"): `passBrandToday` (LinkedIn card **Pass brand**, Brands not reached yet **Pass**, the Schedule's × **Not now** on any day's automatic row and ⋯ **Pass for a month** on a planned card, brand page Take off today, **Week plan's Pass** — on every row and in the day's Move… menu, `wpPass`: one click on a waiting brand, on a day it asks first; the row stays as "Passed for a month — back <day> · Undo", Undo = the Pass lifted and back on the day it was on; Remove for good sits under the row's ▾) sets `passedTodayAt` + `Brand.passedUntil` = now + `PASS_DAYS` (30; a Pass given before keeps its own date; the page words it from `PASS_WORD` / `passToast`, the reply and `getOutreachPlan.queueRules` carry `passDays`), un-stamps today's people and unpins it from coming days; **off the Week plan list until it ends** (`buildBank` — one Leo added by hand too, still his after; `weekBankAdd` ends a Pass like any hand add, `unpassed` in its reply); `notPassedToday()` / `passedNow()` / `notOnPass()` keep it out of Best fit, category rotation, every Schedule day's rows, the morning roll (`CarryFacts.passedUntil` → "Passed until …"), `queuePlannedToday`, Fill to 30, Plan my week, suggestForDay and nextBestBrands until then (a brand shown on a later day used to carry in and have its Pass ended by the queue). A hand add (planAddBrands, queueBrandTargets) clears it. **Off queue** (a LinkedIn row's company-wide button, `unqueueBrand`) is **today only** (Leo, Oct 12 2026): off today's plan, unsent people back to waiting (nothing shelved), `passedTodayAt` — back tomorrow. A brand that already sent someone today, on its first day, is pinned **first on the next sending day** (its one day for the rest — `restOn`, named in the toast); before, nothing ever sent its rest. The same for every way off today (second review, Oct 13 2026 — `pinRestOfSitting`): the Schedule's × (`planRemoveBrand`; the toast says "the rest of it goes out <day>", not "back tomorrow"), Move to → off the schedule (`planMoveBrand`), and closing today as an extra sending day (`setExtraSendingDay`, `restOn` in the reply). `E2E_DATABASE_URL=$(bash scripts/e2e-postgres.sh) node scripts/test-pass-e2e.js`.
  **Betting set aside** (Leo, Oct 7 2026: "put all the betting aside for now and not have them in any outreach"): `betting: 'skip'` in `DEFAULT_CATEGORY_PRIORITY` (brand-fit.ts) — never auto-picked, and nextBestBrands leaves Skip categories out; a hand add still works. Put it back with Category priority.
  **Queue rules** (Leo, Oct 12 2026: "i dont want brand i have already reached out to to be in the queue
  and i also dont want to reach out to super big brands yet"; rules pure in `src/lib/queue-rules.ts`,
  `node scripts/test-queue-rules.mjs`). **Whatever the system picks by itself** — a category day
  (getTodayQueue, the Schedule's day rows, fillToday), Best fit, Add more / the bench, the Fill box,
  Plan my week, next best — takes **only brands nobody has reached out to** (an invite ever, logged
  outside the queue or withdrawn; an accept/reply; a hand or machine email — `notReachedBefore(dayStart)`
  in SQL, `brandGate(b, q, true)` in code; the old category-day pool only skipped replied brands, so it
  re-pitched invited ones). **By hand** (planAddBrands, planMoveBrand, the brand page, queueBrandTargets,
  queueContact, Send today anyway, today's planned brands, the morning roll) a reached brand **rests 7
  days from its first outreach** (`REST_DAYS`; Leo, Oct 18 2026: "if i reach out to a brand again it should be around 1 to
  2 weeks later" — it was 14; Week plan → Reach out again recommends from day 7, due by day 14) (New York day keys; a later Schedule day is judged as of that day; the
  day a brand opens is its own sitting, so the rest of its people that day still go; an accept logged
  without an invite date counts from the row's last change and is never a sitting). **Part-sent brands**
  (Leo, Oct 12 2026: "If Zach sends only some of a brand's people one day, the rest go out on the next
  sending day"): by hand the sitting runs on to the next sending day after its first day (`sittingOf`,
  `nextSending` from `QueueCtx.extras` — extra days count), so the morning roll carries the rest there,
  queuePlannedToday stamps them and the gate, gatedStampBrands and the Schedule let them through — that
  one day only (a day later it rests); the 7 days then count from the sitting's last day anything went
  out. The system's own picks still never take it. The next sending day is **the calendar as it was**
  (review fix, Oct 13 2026 — sitting-history): days opened or taken off stay stored `DAY_HISTORY_DAYS`
  (REST_DAYS + 7) after they pass (`readExtraDays().past`, `wasSendingKey` in `nextSendingOf`; writeExtraDays /
  writeSkipDays keep them; every forward check still sees today on only) — rebuilt from today's list, Thanksgiving's
  day off vanished on Dec 1 and the brand carried there "rested". Machine emails count in queueBrandTargets'
  read too (`SENT_EMAIL` from plan-brands.ts), so the queue and its preview agree on a brand's first outreach.
  **Giants**
  (`giantOf` in queue-rules.ts: giants.ts — household names, the big parents' brands, $1B+ sales — or
  **1,500+ people on LinkedIn**, `VERY_BIG_LI` / `veryBigWhy`; Leo, Oct 12 2026) are held back: nothing
  picks them, and a hand add asks — **Add anyway**. **Conglomerates are never held** (Leo: "yes except
  for congomerates"; `isConglomerate` = `isParentCompany`, parents.ts: Diageo, Molson Coors, PepsiCo,
  Coca-Cola, Monster Energy, Heineken, Bacardi, Brown-Forman, Campari, Gallo on the roster) — he works them
  as one account; their brands (Smirnoff, Bud Light…) still are giants. Brand Fit's giant points use the
  same `giantOf`. **Add anyway** (`allowGiants` on planAddBrands, `allowGiant` on
  queueBrandTargets/queueContact, the giant card's button → `allowGiant`) OKs that brand for good.
  Setting `outreachGiants` = { on, ok: [brandId] }; the Schedule's toolbar line "New brands only ·
  Giants: held back (N) Allow" is `setGiantsOn` (`getOutreachPlan.queueRules`). People already stamped
  at a resting brand or held giant are **skipped, never removed** (`gatedStampBrands`: not shown, not
  counted). Reasons `reached` / `resting` / `giant` in `reasonText` + `SD_SHORT`. The LinkedIn fill
  (`liList`) reads brands already reached, then held giants (brands and research names), **last** —
  their people are ready for later, but they never take a day's visits first (`reachedLast`, `giantsLast`;
  the Schedule's brands and names Leo asked for keep their place). The email machine keeps its own rules.
  **Each brand opens with exactly its number** (picks, Leo's yes Oct 12 2026): `workPeople ?? recommendWorkPeople`
  (3, 4 at an established brand **or a Top category's** — Leo, Oct 18 2026, after People per brand showed the 4th person accepts as often as the 1st: `isTopCategory` (brand-fit.ts) on his Category priority, `topCat` in route.ts, loaded before every /api/data handler; ingest and the fill read the Setting; the brand page gets `getBrand.top` — 10 at a big company; the narrower 3/2/1 only once written to — a brand inside its
  first sitting, part-sent next day included, keeps the opening number, and everyone still waiting from it goes
  — the part-sent rule wins over the trim: `brandWork` / `finishingSitting` in route.ts). Best LinkedIn
  buyers first — `comparePicks` / `sortPicks` in `src/lib/queue-check.ts`: a title the rules don't flag → a LinkedIn
  link (an email-only contact no longer takes a slot first; it used to be email first) → partnerships > events >
  marketing = founder → person fit → email; flagged people stay out while anyone unflagged is reachable
  (`leaveOutFlagged`; "+ Person" excepted) — **flags first, then executives** (review fix, Oct 13 2026: the other
  way round a founder who was the only real buyer was dropped and the flagged staff went), and a flagged person
  already waiting in the pool or next in line is held back too (set aside next in line, never anyone in today's
  list) instead of going ahead of unflagged buyers with no target yet — only people the system pooled and nobody
  chose (second review, Oct 13 2026): never someone **chosen** for a day's list (`src/lib/chosen.ts`, Setting
  `outreachChosen` = { targetId: day }, 30 days: queued by hand — queueContact, Swap, **+ Add person** (upsertContact) —
  Send to dashboard on a profile, or put back in the pool by the morning roll so their day stamps them again,
  `carryBrands`), never while the brand
  finishes its first sitting (its rest goes whole), and only an unflagged person who could still go counts as the
  reason (people already invited don't): the hold-back set aside the person Leo queued on Tuesday once Wednesday's
  roll had put them back in the pool, and a part-sent brand's flagged rest because of the two buyers already sent.
  `readQueueCtx().chosen`; previewBrandPicks reads the same. **Chosen people go first and all go** (third review, Oct
  13 2026: `chosenFirst`): the brand's number holds only the system's own picks — it used to rank Leo's pick (a weaker
  or flagged title) last and cut them for the buyers waiting beside them, or set aside a fourth he added past the number
  once the roll carried them. Same order in queueBrandTargets, previewBrandPicks (so the Schedule's
  "3 going" is what goes), and the limit: `reconcileBrandTargets` (both copies) = `workCount` / `keepInPlay` in
  `src/lib/brand-work.ts` (`node scripts/test-brand-work.mjs`) — it used to keep at least 4, so a brand that works 3
  sent 4 and "work 1" kept 4; it keeps chosen people like today's (never next in line, counted first; both copies
  read `readChosenIds` — fourth review, Oct 13 2026: Send to dashboard's pick was set aside next in line by the
  capture's own reconcile, and a later fill or capture parked carried and hand-queued people); `updateBrand` re-runs
  it only when the number or tier really changes (the page sends its tier on every Save). A brand already holding more is
  trimmed **as it comes up** (Leo's default): queueBrandTargets promotes only its number, the rest of the pool →
  next in line (`shelvedHow 'cap'`); no bulk change, never anyone out of today's list (keepInPlay keeps today's
  stamps first); fillSize and the gated stamp stop at the number too. A queued person with no LinkedIn link: the
  add warns "no LinkedIn link yet" and the row has **Find on LinkedIn ↗** (a people search).
  **People outside the US** (Leo, Oct 18 2026: "yes" — Reach out again's rule for the whole queue): at a company based
  in the US, nobody whose title names another region ("UK Partnerships Manager", "DACH", "APAC", "… FR") or whose
  `Contact.location` is abroad is picked by the system — not new, and not waiting in the pool (set aside next in line,
  `shelvedHow 'cap'`, like a flagged title; never anyone in today's list) — in queueBrandTargets and previewBrandPicks
  alike (`abroadTest` in route.ts over `src/lib/abroad.ts`; based abroad = `Brand.hq`, else more people on file with an
  email or LinkedIn located abroad than in the US; `hq` and `location` are in plan-brands.ts's fields). Chosen people
  (queued by hand) and "+ Person" still go; one already in today's list, or queued by hand, carries the ⚠ "Works outside
  the US" (`ABROAD_PROBLEM`, `loadAbroadCheck`) on Today's list for Zach, the LinkedIn tab and Leave out the flagged, and
  is never offered as a Swap. The contacts label still counts them.
  **Big = measured** (big-brand-size, Oct 12 2026): `isBigBrand` (brand-work.ts) = 500+ on LinkedIn or a parents.ts
  link; an unmeasured established brand is "size not known" (works 4, 15 size points; the fill measures it sooner).
  **One big company a Best fit day** (Leo's yes): `bigFits` / `BIG_PER_BEST_FIT_DAY` in plan-week.ts, one rule for
  getTodayQueue's fill, getOutreachPlan's day preview (`fillWholeBrands(…, { bestFit, onDay })` — moved to
  plan-week.ts with `orderFillGroups`) and planWeekDays: a big one already on the day (pins going, today's list,
  sent today) counts, a second waits like a brand that doesn't fit; category days and hand adds aren't held to
  it. A big brand already in today's list (`held`) is that day's own — topped up, never refused as a second, in
  the preview as in the queue. The Fill box's **Fill to 30** follows it too (`days[].bigs`, suggestion rows'
  `big`, `sdFitPick`); a row's own + Add stays a hand add. Each day's header says "N brands" beside the invites (`sdDayBrandCount`). **Ready before short** (thin,
  Leo's default: ranked below, not held back): `compareAuto` — every automatic pick (bestFitRanked, autoDayRanked,
  orderFillGroups, Plan my week's Best fit, the Fill box's Best fit list) takes Ready brands before Thin ones,
  then Brand Fit; the LinkedIn fill can still find a thin brand people before its turn.
  **Who goes first** (Leo, Sep 2026): a day's planned brands go out in their plan order
  (`plan[day].brandIds`) — numbered on the cards, ↑ ↓ or drag a card within its day
  (`planReorderDay`). Whole brands in that order while they fit in the day's 30 (after anyone sent
  or already in today's list); one that doesn't fit **waits** (a smaller one after it can still go)
  and the morning roll moves it to the next sending day like anything unsent. The same cut is in
  the day preview (`waits` on pinned cards, not counted in the day), add results and previews
  (`waitingOnDay` — an add goes last, except a part-sent brand added to the day for its rest, which goes first:
  `secondSittingDay`, planAddCore / planAddPreview, so Move this day onto a planned day and Put on a day keep its
  deadline; a card waiting on that day says "the rest of its first outreach — move it up, or it rests until …",
  `sittingEnds` / `restsUntil`), the brand page line, and today's queue:
  `queuePlannedToday` (getTodayQueue, and after a reorder of today; `dryRun` for the brand page)
  stamps today's planned brands in order and never takes anyone out — nor tops up a brand **opened today**
  already (Setting `outreachOpenedToday` = { day, ids }: the plan, a hand add to today; a reload adds nobody: it
  used to push a 30-person day to 35, refill a Leave out and let the CEO step in). A planned brand with one person
  listed or sent before it opened (queued from its brand page, an invite logged with SB · Log) still opens up to its
  number once — the review fix, Oct 13 2026: "anyone listed or sent today" used to keep the rest from ever going;
  the Schedule's today card says so first (`pendingAdds`). One opened today whose people were all left out since
  says so (reason `leftout`, nobody more today) instead of a preview of "N going", and getTodayQueue's fill leaves
  today's planned brands to queuePlannedToday alone — on a Best fit day it reopened one with its next people (second
  review, Oct 13 2026). Executives fill a brand's count only when no non-executive there is
  untargeted or in play — `dropExecsAtBigBrands(…, inPlayNonExec)`, "+ Person" excepted). **One order for
  today** (`src/lib/today-order.ts`, `node scripts/test-today-order.mjs`): planned brands in plan order, then
  hand-adds newest first, then the fill's brands in `outreachAutoQueued` order (best first) — getTodayQueue,
  Today's list for Zach and the Schedule's today column; a reload used to list the fill worst-first. The
  LinkedIn tab names who waits (`plannedWaiting`, `waitingTo`). A waiting card on today has **Send today
  anyway** (queueBrandTargets). Adding to today still goes straight in — after today's earlier pins are
  stamped (planAddCore runs queuePlannedToday first; the preview counts them), so an add never pushes a pin
  to tomorrow; today's note says move a brand or send anyway (a reorder frees nothing there). Today's queue
  end to end (the roll's part-sent / Pass cases, one order, reloads, Leave out, Off queue, Withdrew, adds,
  ready if you have room, and the Oct 13 review fixes: the sitting's calendar, Off queue part-sent, a planned brand
  opened after a hand queue, machine emails, flags before executives, Undo onto today, Move this day's preview, a deal
  in the stamp, a held big brand, the week used up; the second review's: chosen people carried, × / Move off on a
  part-sent brand, own part-sent pins ahead of carried work, an opened brand left out, a finishing brand fits the day,
  Plan my week's Undo onto today, the day for a brand's rest, Category priority fresh; the third review's: chosen
  people past the number and beside pooled buyers, a half-sent brand planned later, a day taken off or an extra day
  removed with a brand's rest on it, previews onto a day they open; the fourth review's: Send to dashboard through
  /api/ingest at a brand with its number waiting, + Add person, a notes-only Save): `E2E_DATABASE_URL=$(bash scripts/e2e-postgres.sh) node scripts/test-queue-e2e.js`.
  **Faster page** (Leo, Oct 12 2026: "make the schedule as efficient as possible" — the same answers, fewer and
  lighter reads; at 1,500 brands getOutreachPlan ~1.1 s → ~0.33 s, its reply ~200 → ~50 KB; a refresh with an open
  Fill box ~1.6 s in two requests → ~0.37 s in one; Plan my week ~1.55 s → ~0.4 s; the LinkedIn tab's first open
  ~0.9 s → ~0.4 s): the roster loads through
  `loadPlanBrands` (`src/lib/plan-brands.ts`, home of `PLAN_BRAND_SELECT`: the nested read's own brand / contact /
  target statements, flat, its per-target contact and first-email parts rebuilt in memory — the same rows in the same
  order — `E2E_DATABASE_URL=… node scripts/test-plan-brands-e2e.js`); getOutreachPlan's other reads go
  in one `Promise.all`, `labels` only for brands on screen, no bench / runway / per-day health (unread since
  f2ffc10); parents.ts looks names up in a map built once. `stamp` on every reply; `since` = the page's last stamp
  → `{ unchanged }` (`scheduleStamp`: the day, a 10-minute tick, count + latest updatedAt of Brand / Contact /
  Target / EmailMessage / Deal and the outreach settings it reads — a setting it starts to read goes in that list; Deal
  because the stamp also decides whether a tab return reads Ready for a second try again, which drops brands with a
  deal; Category priority is read fresh with it, `loadCategoryPriority(true)` — the memo is per server, and another
  server's change came back under the new stamp with the old priorities), so a
  tab return with nothing changed reads and redraws nothing; Categories & coverage is drawn, and Coverage / What
  gets answered / an open category read, only while its fold is open (`sdCatsCatchUp`). `suggest: true` puts each
  open day's Fill box list on the day (`days[].suggest`, `suggestionsFor` = suggestForDay's answer). Quick clicks
  share one refresh (`SCHED.planPending` / `refAfter`); the category menu is one call (`applyIfNone`), Off today
  is `passBrandToday` alone, a card's Archive `setBrandPassed({ unpin })`; Plan my week hands its roster to
  getOutreachPlan (`__roster` — POST drops every `__` argument from the wire). Every /api/data reply has
  `Server-Timing: <fn>;dur=<ms>` for measuring the live site. `E2E_DATABASE_URL=… node scripts/test-schedule-reads-e2e.js`.
  **Categories chart** (Leo: "a chart that shows what category of brands we have reached out
  to and u can click on it"): replaced the tiles. One bar per category, length = brands in play
  (set aside left out), steps Replied / Accepted / Invited or emailed / Not reached (one blue
  ramp, validated as ordinal on #14141a; grey track) from `getOutreachPlan.categories[].stages`
  (`brandStage`, shared with the `categoryBrands` drill-in). Sort Most reached / Most brands /
  Least reached, a Table view, tooltips on hover and focus; a click opens the drill-in, whose
  header also gives the last invite and the 6-week accept rate (from Coverage).
  Thin / no-one brands link "LinkedIn people ↗" (`liPeopleUrl`) for the LinkedIn capture script;
  the tab checks on focus (the stamp) and redraws when a capture or anything else changed. "The rest of …" rows (past a day's 30) have
  **Add** (pins to that day; the fill makes room) and "Other day…". **Plan my week** (`planWeek`
  preview → apply, `undoPlanWeek` via Setting `planWeekLast`; the rules are pure in
  `src/lib/plan-week.ts`, `node scripts/test-plan-week.mjs`): the next 3 sending days — keeps pins
  and Leo's categories, an open day stays Best fit (highest fit first, any category, Skip left out); "Let the plan
  pick a category" gives it one that can fill it (never the day before's,
  least recently worked first, then accept rate), fills to 30 with whole brands (category →
  `RELATED_CATEGORIES` → the rest), never takes a brand in today's queue; nothing is written until
  Apply. A day's pins are counted the Schedule's way (plan-week-waits): one past the day's 30 **waits →
  <day>** and counts on the next planned day, first (it used to read "Over by 5" for a day the Schedule showed
  at 30); each day fills only to what LinkedIn's week leaves it (`counts` → `weekCap`, `days[].cap`).
  **LinkedIn weekly limit**: ~100 invites per rolling 7 days (`LINKEDIN_WEEK_LIMIT`; `LINKEDIN_WEEK_NEAR` is 100 too since
  Nov 15 2026 — a normal Tue–Thu at 35 a day is 35 + 35 + 30 = exactly 100, so "close" is every week and only going over warns;
  it was 90 while a week was 3 × 30; `getOutreachPlan.linkedinWeek`) —
  top-right line + a note on any day that would pass it, saying the real choice ("this week goes over by 6; Fri
  can take 10 — take a brand off it": a later day is in the same seven days). **Extra days are sized to what's
  left** (Leo, Oct 12 2026): the system's own picks fill each day only to `weekCap` = min(35, 100 − invites in the
  6 days before it), in date order (pure in plan-week.ts; getTodayQueue `dayCap` via `todayWeekCap`, fillToday,
  getOutreachPlan `days[].cap`, Plan my week) — an extra Friday after a full week takes ~10, and the page's
  "Fill to N", open spots and "/ N · week limit" read it (`sdCap(key)`; the LinkedIn tab's Fill reads
  `SENT_TODAY.day`). Hand pins, adds and Send today anyway stay on the flat 30 with the warning (Plan my week's
  "Over by" is against the 30 too; a week used up = Fill says "LinkedIn's weekly limit leaves nothing today",
  `fillToday.weekFull` — a 0 used to read as 30 open). Opening a
  day says its room ("with room for 10", `openingRoom`: Put on a day's addDay preview, Move what's left). **Coverage** (`categoryCoverage`): categories × the last 6 weeks (Mon–Sun, New York),
  invites per week + share accepted (accepted/replied, withdrawn uncounted); 90-day accept rates
  (smoothed, cached 10 min) also order the Fill box's other categories. **What gets answered** (outcome-table,
  Oct 12 2026 — Leo: results only suggest, he approves): under Coverage, read-only (`outcomeTable`, pure in
  `src/lib/outcomes.ts`, `node scripts/test-outcomes.mjs`): the last 6 months of LinkedIn invites old enough to
  answer (accepts after 7 days, replies — a reply or a call booked — after 19 = 2 + 10 + 7, Zach's list's cadence)
  by category, company size, buyer type and people invited per brand (per brand); smoothed (5 invites of the
  average), n on every cell, "too few to tell" under 30. Suggestions name a category's priority one step
  ("accepts 1.9× the average — make it Top?", Skip never) and change it only on **Make it …** + a confirm
  (`setCategoryPriority`); Brand Fit's weights and stored fitScore are never touched. **People per brand** (Oct 18 2026 — Leo: "when we do more than 3 people do we have a higher probability of getting an acceptance"; accepts only, his call): under it, `outcomeTable.depth` (`depthTable`, outcomes.ts): each person by place in the brand's line (send order), brands by people invited the first day / in all, by Brand Fit today, and "if separate chances" (1 − (1 − p)^k at the overall per-person rate) beside them; raw rates, too few to tell under 30. **On Results too** (Leo, Oct 18 2026: "on the results page a count for when we do
  outreach to x amount of people the percentage for an acceptance"): **Acceptance by people reached** under the tiles
  (`#rc-depth`, `renderRcDepth`, `rcd*` CSS) = `depth.byTotal`: per people count, the share of brands where someone
  accepted (bar), N of M brands, each person's rate, too few to tell; read beside listReached, no card when nothing
  to judge or on an error. `NODE_PATH=$(npm root -g) node scripts/test-results-depth.js`. **Outreach → LinkedIn** = one card per brand
  (sent people stay in their card, `getTodayQueue.sentList`; a finished brand folds to one line). **Ready if you have
  room** = whole brands (`getTodayQueue.moreBrands` + `handSpots`, `oqMoreCard`): **Add to today (N)** when it fits the
  open spots — a hand add, so against the flat 30 (`handSpots`), not what LinkedIn's week leaves the automatic picks
  (`openSpots`; the hint says when the week is what binds) — else the Put on a day picker — never one person to Mark sent (one send made the brand reached and
  stranded its rest for two weeks). Its first open of a sending day drafts everyone in one transaction
  (`ensureTemplateDrafts`, man then woman a millisecond apart; `queueBrandTargets` makes a brand's new people in one
  insert, in pick order) and Going stale asks `listTargets({ status: 'sent', sentBefore })` — the same top 200, cut
  on the server. **Brands not reached yet** (`nextBestBrands` → `renderNextBest`, `#nextbest`) sits under the queue in the main column (Leo, Oct 7 2026 — it was in the right rail, off screen); **+ Add to today** = `queueBrandTargets`.
  **Add a brand from the queue** (Leo, Oct 8 2026: "i should be able to add a brand from the queue"): the LinkedIn tab's
  add box (`#oq-addbar`) sticks just under the header (`--head-h`, measured from `.header-stick`; the rail uses it too)
  and uses the Schedule's search (`searchPlanBrands` for today: spelling slips, aka, contacts label, what Add does);
  ↑ ↓ Enter adds a plain add, **Add anyway** (already reached / nobody reachable) is a click (`force`), then
  `queueBrandTargets`; "+ Add “…” as a new brand" is always the last row.
  **Old invites** (rail card + clean-up panel; `staleInvites` = still "sent" after 21 days, by brand,
  with who the brand would try next; `markInvitesWithdrawn` preview → one transaction + a
  TargetEvent each): withdrawn on Zach's LinkedIn, ticked here. They keep `sentAt` (coverage and
  accept rates still count them; the brand stays reached) — so does the row's **Withdrew** on an invite
  from before today (since Oct 12 2026; logged "Invite from <date> withdrawn on LinkedIn"); only one
  sent today is a mistake taken back and uncounts the send. "Plan them" pins brands with someone new to the
  next sending day. A send out of the queue is always dated now (`setTargetStatus`), even on a row
  carrying an earlier invite's date. **Ready for a second try** (second-try, Oct 12 2026 — hand only, the queue
  rules still keep every reached brand out of the automatic picks): a fold under Categories & coverage, its count
  on the summary (`secondTryBrands`; rule `secondTryOf` in queue-rules.ts): reached before, nobody accepted,
  replied or said no, no deal, the week's rest over, not set aside / a held giant — and a buyer there the first try
  didn't invite (previewBrandPicks as if its old invites were withdrawn), best Brand Fit first. An invite still
  out 21+ days → **Log it withdrawn…** (markInvitesWithdrawn, previewed) first; one under 21 days keeps the brand
  off (it may still be accepted). Then the usual Put on a day picker (planAddBrands preview → Add).
- **Brand Fit** (Leo, Oct 2026: "a filter process to determine which brands we should reach out to").
  Rules pure in `src/lib/brand-fit.ts` (`node scripts/test-brand-fit.mjs`), computed on the fly (never
  stored; `Target.fitScore` is the per-person score, a different thing). Score 0–100, every point with a
  reason. **It means likely to buy, not likely to answer** (Leo, Nov 19 2026, after the review: over 681 invites people
  at 65+ brands accepted 20.3%, 50–64 19.8%, under 50 20.7% — the score never predicted accepts; answering is the
  queue's job): "people we can reach" (10) and the category's accept rate (5) came out — the first is readiness, which
  Ready before short already ranks, and it pushed brands that need people to the back of the LinkedIn fill — and their
  15 points went to the buying signals (college / music 15 → 25, money 40 → 45, every money and size step × 1.125), so
  the 75 / 50 bands, the fill's 50 floor and Discover's grades keep about the same counts (a brand that was Ready nets
  −5 to −10, one with nobody reachable gains ~3; Suggest Archive's LOW_FIT 35 can list a few more researched brands). **Money weighs most** — annual sales or venture money, whichever
  says more ($5M+ raised = "a lot"; a round in the last 2 years adds); **money to spend, not too big** (Leo, Oct 12
  2026: "i want brands to have money to spend but not be too big"): sales **$10M–$500M = the sweet spot** (45),
  $1M–$10M 25, $500M–$1B 27, a **giant** (`giantOf`, giants.ts — household name, big parent's brand, $1B+) 9 whatever
  its money says; raised $100M–$500M 41, $25M–$100M 36, $5M–$25M 29 (+5 for a round in the last 2 years), $1M–$5M 11,
  under $1M 2, $500M+ 27; no money known → LinkedIn size (`brand-size.ts`) stands in — **mid-size 20–499 = 29** (a guess stays under real money),
  500+ = 20, unknown 17, under 20 = 7; then **Leo's category priority** (Oct 7 2026: betting, alcohol, drinks,
  nicotine, electrolytes Top +30; clothing, athletic, tech, AI, fintech Low 0; the rest Middle +15; Skip = 0 and never
  auto-picked; `priorityOf`, editable per category — replaced the flat 18–24 bonus, so a Top brand with money
  unknown beats a Low brand with $50M raised, and only a $100M+ Low brand beats a tiny Top one), already sponsors
  college / music (25; not checked 8, checked and none 0), **added by Leo** +5 (Oct 19
  2026: "brands that we add from Claude, like the add a brand tab, or add a brand chat … priority … plus five points";
  `addedByLeo` / `ADDED_SOURCES` in brand-fit.ts: source `chat` = the Add a brand chat, `site` = typed into the site's
  add boxes — `createBrand` (+ Add brand, the Schedule's and the LinkedIn tab's "add as a new brand", Zach's list's + Add
  from LinkedIn) and + Add brand's Paste a list (`addBrandsBulk({ site: true })`; Stock take's lane ideas stay `manual`); for good, also
  after the Recently added tab; Discover Accepts don't count — Leo's pick; brands typed in before Oct 19 were saved
  `manual`, shared with the seed import, Stock take's bulk add and splitBrand, so they aren't marked), and **fits a student's day**
  (Leo, Oct 18 2026: "neuro should definitely be higher given that the ideal candidates are people who study and do
  work" — he chose Brand Fit as well as Discover; `src/lib/student-fit.ts`, `node scripts/test-student-fit.mjs`): made
  for studying / focus 20 (nootropic, focus drinks / pouches, studying, finals week, caffeine gum / mints / pouches),
  nights out / the morning after 15, game day / campus life 15 (where the product lives — campus stores, game-day tees,
  licensed college gear, a school's licensed beer or bourbon — never a campus tour / ambassadors / reps / a tailgate
  sponsorship, which is marketing), energy / hydration / workout 10 (energy drinks, electrolytes, coconut water,
  protein, caffeine and coffee, activewear and running gear; a name like "Raze Energy" too); first tier
  that matches. Words count only as the product's use — never "a clinical study", "a focus market", "while studying at"
  (a founder story), "3rd-party tested", "caffeine-free" / "no sugar or caffeine", the morning-after pill, "Gen Z energy",
  a hydrating sunscreen or shampoo, sampling at tailgates (both Oct 18 reviews' cases are in the test). Read from the
  brand's About, products and the line of its notes that starts "Discover: " (`brandWriteUp` / `discoverWriteUp` —
  never the Activation idea, never Leo's own notes) plus its name for energy only. **The score can pass 100** (Leo, Dec 4
  2026, his pick of "break the ties at 100" — after the top-200 research ~14 brands tied at 100): the points just add up
  (at most 125), so the very best still rank against each other; the bands (above 75 / 50–75 / under 50), the fill's
  floor and Discover's roster grades read it the same way, and meters stop at full. (A Discover *find* score still
  stops at 100 — `capAt100` in student-fit.ts, its own scale.) `FIT_SELECT` /
  `FitFacts` / plan-brands.ts carry about / topProducts / notes, required so a read without them fails tsc; while sales aren't known the stronger of funding and the size
  estimate counts (a parent company's brand keeps the parent's size). **Ruled out** = confirmed not sold
  in the US only (Leo's one hard no): nobody there is ever queued or emailed — `SOLD_IN_US` guard in
  `NOT_IN_CONVERSATION` (the rotation's pool), `fillToday`, `nextBestBrands`, today's list, the email
  machine (`draftDailyEmails`); `queueBrandTargets` refuses (`notus`, even a click), `outreachGate` /
  `planRefusal` / `queuePlannedToday` skip it, category drill-in sets it aside. To reach out, change "Sold
  in the US" on the brand page. US unknown = kept, tagged "US?". Out of business / acquired (`bizNote`) only go on suggest Archive — Leo decides. **Too small** =
  sales under $1M, or (sales not known) under 20 people on LinkedIn **measured** — a size guessed from tier
  never hides, and a brand with a parent company (`parentOf`) is never small by its own page. **Hide too small**
  is one per-browser switch (`HIDE_SMALL`, localStorage `sb.hideSmall`, on by default) on Brands, Stock
  take, the Fill box and Plan my week (the Brands roster table asks `listBrands({ fit: true })`, has a
  Fit column and a "Best fit first" sort, and hides rows the server flags `hideSmall` — too small and
  untouched, the same rule as Stock take; a search still finds them; New from LinkedIn never hides; `brandStock`, `suggestForDay`, `planWeek` take `hideSmall`); it
  only hides brands nobody has contacted (invited, emailed or replied). `compareOpenBrands` puts the
  higher fit first after the contacts label (replaced "small brands first"). Facts live on Brand
  (`salesCents`/`fundingCents` **BigInt** cents — `src/lib/bigint-json.ts` makes them JSON numbers and is
  imported by every API route; `lastRoundAt`, `usStatus`, `sponsorsCollege`, `sponsorNote`, `bizStatus`,
  `acquiredBy`, `researchedAt`, `researchNote`); edited on the brand page (`updateBrand({ facts })` — the
  page sends only the facts Leo changed; same parser as the import; it stamps `researchedAt` once money
  and college / music are both known). **Research** ("Claude researches once"):
  `researchList` (the Schedule's next 2 weeks first, `scope:'more'` = the rest by fit; skips brands
  researched in 90 days) gives text to paste to Claude; Claude can also pull it with
  `node scripts/cc.mjs researchList` and put findings in with `researchStage({ rows })` (a Setting only,
  `researchStaged`; rows join a batch Leo hasn't reviewed, a brand's newer row replacing its older one);
  Leo reviews on Stock take → Brand Fit (each from → to, ticked; a ticked brand with nothing new is
  marked researched; Dismiss = `researchDismiss`) → `researchImport` apply writes only what he saw: the
  page sends the batch stamp (`stagedAt`) and each brand's change signature (`expect`, `changeSig` =
  [field, value now, new value] — a hand edit after the review counts as a change), and anything that
  changed since is skipped, named, and left waiting in the batch. Rows match by id, else exact name / aka
  (`researchMatcher`); a brand listed twice — the later row wins. One transaction, Undo `researchUndo` (only fields
  still as the import left them). Never write facts without that review — the one exception is a brand the "Add a
  brand" chat makes, where Leo sending the brand is his yes (Oct 18 2026) and the card it shows after names every fact written. **Suggest Archive**
  (`fitArchive` preview → apply, Undo `fitArchiveUndo`; Setting `fitArchiveLast`): confirmed not US,
  closed/acquired, or researched with every signal known to be absent (sales AND funding looked up and
  under the bars, no college / music found, not a Top category) and a low score; never a brand in talks (reply, deal,
  activation); apply = the usual archive (passedAt + queued people shelved) and takes them off upcoming
  Schedule days. **The whole ranking** (Leo, Oct 20 2026: "send me the ranking for the brand fit with points"):
  `listBrandFit({ all })` (read-only; `node scripts/cc.mjs listBrandFit`) = every brand in play (archived / do-not-email
  only with `all`), best first, each with its points and reasons — the brand page's Fit line, the same `brandFit`. Tests: `test-brand-fit.mjs`, `test-stock.mjs`, `test-brand-fit-ui.js` (page, fake
  /api/data), `test-brand-fit-e2e.js` (real handlers, throwaway Postgres:
  `E2E_DATABASE_URL=$(bash scripts/e2e-postgres.sh) node scripts/test-brand-fit-e2e.js`); GitHub Actions
  **Brand Fit** runs them.
- **Outreach → LinkedIn: the row of days** (Leo, Dec 1 2026: "a button on this tab to toggle between days. I should be
  able to click on Tuesday, Wednesday, or Thursday of this week or of next week, or whatever, to see what people are going
  out and what brands are going out"; he said to ask if needed — Claude chose: **look only**, the day's own picks shown
  like the Schedule shows them, days gone by included). A row of day buttons under the Today / All targets chips
  (`#oq-days`, `OQD` / `oqd*` in app.html, `.oqd` CSS; `mode` is now `today` | `all` | `day`, the day in `OQD.day`): **This
  week** and **Next week** (Mon–Sun, New York; a week wraps as one group, `.oqd-g`), a button per sending day — an extra
  day Leo opened too, a day he took off as a dashed "Day off" that isn't a button, and "Later" for a day planned past next
  week. Each says what it holds: a day gone by "33 invited · 12 brands", today "8 sent · 12 to send" (the live list's own
  numbers, `OQD.live`, set by `oqRenderRail`), a coming day "35 people · 13 brands" with an amber "3 wait" when planned
  brands are past the day's room, or "Nothing planned yet". **Today's button = the live list** (mode `today`, unchanged —
  it's in the row only when today is a sending day; the Today chip is always there). **A coming day** replaces the list
  (`oqRenderDay`): "Going out Wed Dec 2 — Best fit day · 35 of 35 people · 10 brands", then a card per brand in the order
  they go (`oqdCard`: name → brand page, Reached tag, category, contacts label, **From <day>** when carried, "3 going")
  with **every person** (`oqdPerson`: name → the brand page at them, title, **Profile ↗** or a **Find on LinkedIn ↗**
  people search); the day's own picks are tagged **Best fit · may change** and named in a blue line; planned brands past
  the day's 35 sit under **Waiting** (who, and the day they move to — or "the rest of its first outreach … or it rests");
  planned brands nobody can go at sit under **Planned, but won't go out** with the Schedule's reason; a week-list day and
  a day LinkedIn's week cuts short say so. **A day gone by**: "Went out Tue Dec 1 · 33 invited · 12 brands", each person
  with what became of the invite (Invited / Accepted ✓ / Replied ✓ / Withdrawn since …). The rail's card follows the day
  (`oqdRailHtml`: n of cap going, brands, waiting, won't go, open spots). While a day is open Brands not reached yet,
  Fill, + New brand and Cap to top 3 are away (`#outreach.oq-dayview`) — they're today's. **A coming day is changed in
  place** (Leo, Dec 15 2026: "make a queue for tomorrow that can easily be added and make it easy to remove brand too"):
  the add box above the list adds to the day on screen (its placeholder names it; `searchPlanBrands` for that date, **Add
  to Wed** = `planAddBrands({ date, brandIds })`, a giant's Add anyway = `allowGiants`; never into today's list); a planned
  brand's **Take off** = `planRemoveBrand` and its card stays in place as "Taken off <day> · its people go back to waiting ·
  **Undo**" (`OQD.gone`, `oqdGoneHtml`; Undo = planAddBrands back), so the next click never lands on the brand below; the
  day's own pick has **Keep** (pins it) and **Pass** (a month, passBrandToday — undone on the brand page). Each write reads
  the days again (`oqdReload`, stamp cleared). A day gone by has no add box and no buttons (`#outreach.oq-daypast`).
  Nothing is sent from a day view; **Move brands on Week plan →** (was Change this day) opens Week plan with that day
  picked (`WP.day`, its week on the board — any coming day since Dec 19 2026). The picked day survives a refresh and Back from a brand page; one that has gone (a new week) or become today
  falls back to the live list. Data = **`getOutreachDays({ since })`** (read-only — a `get…` read, never a ClaudeAction;
  rules pure in `src/lib/outreach-days.ts`: `rowDays`, `comingDay`, `pastDay`, `findContact`): a coming day **is the
  Schedule's own answer** — it calls `getOutreachPlan` with two server-only options (`__` arguments never come from the
  wire): `__full` names everyone going at a brand (a card's first six otherwise, `nameMax`) and `__weeks` also works out
  this week's and next week's sending days the Schedule has no column for (`moreDays`, built **after** its own days by the
  same `buildDay`, so the Schedule's days read the same with or without them; never written to `outreachShownDays` /
  `outreachDayRows`). So the two tabs can't disagree on who goes, who waits or why not; a person's link is found on the
  brand's own contacts by name, the title deciding between two of a name (no match = no link, never a guess). A day gone
  by = invites dated that New York day (`sentByCompany`'s rule: any status since), this week only; a non-sending day with
  sends shows too. The reply carries the Schedule's `stamp` (`scheduleStamp`): the page sends it back and gets
  `{ unchanged }`, so every `loadOutreach` can ask without a recompute. A site without the read (an older deploy, a
  test's fake) shows no row. Tests: `node scripts/test-outreach-days.mjs`, `NODE_PATH=$(npm root -g) node
  scripts/test-outreach-days.js` (page; `SHOTS=<dir>` saves screenshots), `E2E_DATABASE_URL=$(bash scripts/e2e-postgres.sh)
  node scripts/test-outreach-days-e2e.js` (real handlers; it follows the real weekday — `E2E_SHIFT_DAYS=n` runs the local
  server n days on through `scripts/e2e-clock.js`, e.g. 2 from a Monday to see a day gone by and today as a sending day).
  **Not built** (ask Leo before adding): moving a brand to another day from the day view, changing how many people a brand
  sends from there, and a copy of a coming day's people for Zach.
- **Outreach lists** (Leo, Sep 2026: "the list i have planned out so i can send to zach for approval" +
  "a list of companies and the number of people i reached"): **Plan for Zach** / **What went out** buttons
  on Outreach → LinkedIn's header and the Schedule's top row open one window (`olOpen`, `ol*` in app.html)
  that only builds text to copy — **Leo sends it himself** (his call; no email, no approve button). Plan =
  the Schedule's days read fresh (`getOutreachPlan`; `olPlanDay`: pinned brands going + the rotation's
  rows, and on today the invites already sent (`sentPeople`), noted as sent; a brand that waits is named,
  a blocked one left out), day chips tick days in/out; a later day with automatic rows reads "(not locked)" in the
  text, and **Lock these days** pins the ticked days' rows (lock-days, under Outreach → Schedule; "Locked … · Undo"
  in the window). What went out = `sentByCompany({ from, to })`:
  LinkedIn invites dated in those New York days, any status (the LinkedIn tab's "sent today" count;
  a same-day Withdrew clears the date, an older one keeps it), by company in send order — **LinkedIn only** (his call); Today / Yesterday /
  This week / Last week or typed dates. `node scripts/test-outreach-lists.js`.
- **Outreach → Email: emails for the people who didn't answer on LinkedIn** (Leo, Nov 16 2026: "start doing cold emails to
  all the brands that did not accept us … how do we acquire their emails", then "how can i import all of the brands that
  didn't accept/respond to us and put into hunter"). A card above the Email tab's own box (`#fe-card`, `FE` / `fe*` in
  app.html, `.fe-` CSS; rules pure in `src/lib/find-emails.ts`). **Who's on it** = Deals → Overview's own read
  (`noAnswerList` calls `outreachTracker`, so the two never disagree; read-only, a READ_NAMES read): brands sitting at
  **Reached out** (nobody accepted) or **Out · no response**, where nobody ever wrote back, said no or asked us to stop —
  not even "just me" (`brandAnswered`; Reach out again's rule) — and that aren't archived / do-not-email; a brand where
  someone accepted and is still on Zach's list waits (counted, "left out"). From those: people invited who never accepted
  (invite at least `minDays` old — 21 by default, `FIND_MIN_DAYS`, the Old invites rule; the card's menu offers 14 / 7 /
  any time — or withdrawn) and people who accepted and went quiet after the final reach-out. `people` = no email on file
  and a first + last name to look up (`splitName`: titles, credentials, pronouns, nicknames, emoji dropped; "Jane S." and
  one-word names are counted as left out); `ready` = an email is on file and nobody emailed them yet ("Already have an
  email · Download them"). **Download the list for Hunter** = a .csv built on the page for Hunter's bulk Email Finder:
  First name, Last name, Company, Company website + `SB brand` / `SB title` / `SB LinkedIn` / `SB id` (Hunter keeps every
  column, so our id comes back with each address). The website = the domain most addresses on file at the brand use
  (`companyDomain`, never a free mailbox), else the brand's website; a label under a parent company (parents.ts) with no
  address on file goes by the parent's name and no website. The two chips (Didn't accept / Accepted, then no response) and
  the wait narrow the count and the file alike; **See who's on it** lists them (a name opens the brand page at them).
  **Bring Hunter's file back…** = `saveFoundEmails({ csv })`: the file is read on the server (`readFoundFile` — the address
  column is found by what's in it, so another tool's headings read too; a verification / status column and a score when
  there are any) and **every line is shown before anything is saved** (rule 6): to save (verified ticked, not-verified
  unticked, a file with no verification column says so), and left as they are with why — already has another email (never
  overwritten), already saved, Hunter says invalid, not an email, not on the dashboard, said they don't want to continue
  (the person, their brand, or a copy of them — `stoppedMatch`), the address is already someone else's, in the file twice.
  A file without `SB id` is matched by profile link, else name + brand, against the list. **Save N emails** sends the
  ticked contact ids + the preview's `expect` (`sigOf`; changed since → `stale`, shown again with the ticks kept): one
  transaction, only fields still empty, a line in the person's notes ("Email added from Hunter's file, <day> (verified)"),
  Setting `foundEmailsLast` for the Undo. **Undo** (`undoFoundEmails`, the last file only): the confirm names who loses
  their address; one changed since, or one an email was drafted or sent to since, stays. Both writes are ClaudeActions.
  Nothing is emailed from here (rule 7 unchanged) — but note the email machine's daily draft (`draftDailyEmails`, cron)
  picks its intros from people with an email whose invite is still out, so saved addresses start showing up as **drafts**
  on this tab (one per brand, inside the cap; nothing sends while `EMAIL_SENDING_OFF`). Hunter's own pages couldn't be
  read from the cloud session (host not allowed), so its result file's headings are unverified until Leo's first file.
  **Every brand we're not talking to** (Leo, later Nov 16 2026: "there are about 900 brands on the Command Center … I want
  to get all those brands into our cold email outreach … a download … that has a list of all the brands and then probably
  the people from those brands too"; the card is now titled "Find emails with Hunter — every brand we're not talking to").
  A third group / chip, **Not reached out to yet** (`group: 'fresh'`, `freshList` in find-emails.ts, `findEmailPeople` in
  route.ts — one read shared by `noAnswerList` and a file brought back without `SB id`): brands never invited or emailed,
  not on the tracker (so not in talks), with no deal / show / activation / Show Board request, and nothing the queue's own
  picks set aside or hold back (`supplyStateOf`: archived, do-not-email, stopped, not US, closed → out; a held giant, a
  Skip category, too small → counted "the queue holds back", the same switches as What the queue has to work with). Best
  Brand Fit first; at each, its **best N people** (`perBrand`, the card's menu: 3 by default — `FRESH_PER_BRAND` — 5, 10,
  everyone = 0): unflagged titles first (`personProblem` + the abroad test; a flagged person only when the brand has
  nobody else), partnerships > events > marketing = founder (`buyerRank`), a marked decision maker, a LinkedIn link;
  never someone who said stop. Of those N, the ones with an email are `ready`, the ones without go on the same file for
  Hunter's Email Finder (our id comes back, `saveFoundEmails` unchanged). `domains` = brands not reached yet with nobody
  to email or look up → **Download their websites** = a second file, one company a line (its domain, else its name — a
  parent's for a label; `domainLines` / `feDomainLines`, each once), for Hunter's **Bulks → Domain Search**. Bringing
  that result back (it makes new people) is **not built** — wait for Leo's first Domain Search file to read its headings.
  Hunter's bulk Domain Search takes domains or company names one a line and has no department filter we could confirm
  (the filter is on the one-company search); help.hunter.io / hunter.io still can't be read from the cloud session.
  **Every brand accounted for, and by category** (Leo, the same day, on his first file — 559 people at 210 brands: "Only
  210 brands, not ~900" · "i want you to separate by category too"). `noAnswerList.tally` = every brand (a Show Board
  person aside) in exactly one place per category (`BrandSpot` / `tallySpots` in find-emails.ts; `needEmailList.spots` for
  reached brands, `findEmailPeople` for the rest; the e2e checks they add up to the brand count): `list` someone to look
  up · `ready` an email on file, nobody to look up · `nobody` nothing to look up (the websites file) · `tooNew` every
  invite younger than the wait · `emailed` · `waiting` on Zach's list · `talking` replied / in talks / said no / asked us
  to stop · `held` by the queue's rules · `known` a deal, show or board request · `off` archived or set aside. The card's
  line `#fe-tally` ("All 912 brands: 210 have someone to look up · …"; `FE_SPOTS`, `feTally`) says it, with **Include
  them** on the too-new ones (= the wait to any time). **Category**: a menu on the card (`#fe-cat`, `FE.cat`, '' = all,
  '~' = none; each with its brands to look up) narrows the tiles, the chips' counts, the every-brand line, the list and
  all three files; the files are sorted by category in the site's order (`feByCat`, `CAT_KEYS`), carry its name (`SB
  category` on the Hunter file — `HUNTER_HEAD`; Category on the have-emails file) and take it in their name
  (`sb-need-emails-energy-<day>.csv`). "People left out" (names cut short, already emailed, past the brand's number) is
  the roster's, shown only without a category. Leo's first file also showed **146 of its 210 brands have no website on
  file** (Hunter goes by company name there) — not fixed; filling websites is the next lever for Hunter's hit rate.
  **Every brand on the file** (Leo, the same day: "include all of them, i want every brand on the file"). On now, each
  its own chip (`FE_GROUPS`, all on) and named in the file's **`SB status`** column (`FE_WHY` / `GROUP_WORDS`): **On
  Zach's list** (`working` — a brand where someone accepted and is still being worked: its invited people and the one
  who accepted; `needEmailList({ working: true })`) and **Held back by the queue** (`held` — not reached yet and a giant,
  a Skip category or too small; `FreshBrand.group`). The card's wait starts at **any time** (`FE.minDays = 0`; the
  server's default stays 21 for other callers). Still never on it — his own hard rules and his first words ("companies
  that we're not in talks with"): replied / in talks / said no / asked us to stop, a deal / show / activation / Show
  Board request, archived, do-not-email, not sold in the US, closed. A brand with nobody on file can't be on a people
  file — it's on the websites file. **Download every brand in one sheet** (`feSheet`, `sb-every-brand-<day>.csv`, to
  read — not for Hunter): the people to look up, the people with an email and a line per brand with nobody, by category.
  The returned-file reader never takes one of our own `SB …` columns for Hunter's verdict or score (`theirs` in
  `readFoundFile` — "SB status" was read as the verification column until the unit test caught it). Because people
  mid-conversation on LinkedIn are now on the file, **don't send to the `On Zach's list` rows from Hunter** — the site's
  own email machine already skips those brands, and **Instantly's send list never takes them**: `sendToInstantly` reads
  this card's `ready` list, so it drops group `working` and treats `held` as `fresh` (not reached yet → unticked, Leo's
  call); `test-instantly-e2e.js` holds both. A new group on this list must be decided there too.
  **Domain Search is the main route** (Leo, later Nov 16 2026, after importing the people file into Hunter's *Leads* and
  seeing a credit an email: "lets do the domain search" — reported at about a credit a company for up to 10 emails, and
  it finds more people at each; Hunter's pricing page still couldn't be opened from the cloud session). **What it really
  costs** (Leo, Nov 17 2026: "it takes a lot of credits to do that"; Hunter's help pages, read through web search): the bulk
  Domain Search is **1 credit per 1–10 emails returned per company**, charged on the first download of the result (later
  downloads free; nothing found = no credit), and **verification is 0.5 credit an email**, charged when the bulk is
  launched and only offered when the cap is 10 or fewer. Its settings: max emails per company (1–5,000), personal /
  generic, departments as "only" or "in priority". So the cheap run = **10 emails a company, verification off,
  departments in priority** (≤ 1 credit a company; with verification up to 6), best Brand Fit first — never "all emails"
  (a big company is dozens of credits). The card's
  websites file now covers **every company still missing emails** (`feCompanies`: the people file's brands as the chips
  and category stand + the brands with nobody on file; "Domain Search — N companies still missing emails (M with nobody
  on file)", how many share a line, how many go by name for want of a website). On Nov 16: 711 companies, 191 with a
  website. **Websites in bulk**: `saveBrandWebsites({ rows: [{ brandId, website }] })` previews every brand first (only an
  empty website is filled; never a social / marketplace link; `expect` stale-check), one transaction, Setting
  `brandWebsitesLast`; `undoBrandWebsites` names what goes (one changed since stays). Both are ClaudeActions. A Claude
  session researched the missing ones on the open web (no API spend) for Leo's yes. Hunter's **Leads** export (no `SB id`;
  "Verification status" beside "Sending status" and "Verification date") reads back through `saveFoundEmails` — matched by
  the first + last name and the company each person was sent as. **Bringing Domain Search results back (new people) is
  still not built** — it waits for Leo's first result file.
  Tests: `node scripts/test-find-emails.mjs`, `NODE_PATH=$(npm root -g) node scripts/test-find-emails.js` (page),
  `E2E_DATABASE_URL=$(bash scripts/e2e-postgres.sh) node scripts/test-find-emails-e2e.js`.
- **Email → Where we stand on emails** (Leo, Nov 17 2026: "I just want all this to be organized. After we run these
  searches I want numbers on: how many brands have an email · how many brands don't have an email · how many brands don't
  have a website · how we can find a website for them"; his picks: a card on the Email tab **and** a one-page report, **both
  numbers** for "has an email" (anyone's, and a buyer's), **only the brands we're not talking to**, websites: "save the 122
  now, keep finding the rest in rounds, show me each list before saving"). The card above the Hunter card (`#ec-card`, `EC` /
  `ec*` in app.html, `.ec-` CSS; rules pure in `src/lib/email-coverage.ts`). Data = `emailCoverage` (read-only, a READ_NAMES
  read): **which brands** = the Hunter card's own places (`findEmailPeople`'s `spots`, so the two never disagree) less
  talking / known / off (`COLD_SPOTS`; the header says who's left out); per brand (`coverRow`): people on file (someone who
  said stop isn't counted), emails, **a buyer's** email (`isBuyerTitle`, buyers.ts — the Brands table's Buyers), the saved
  website's domain, else the domain its people mail from (`companyDomain`), a LinkedIn page, and how Hunter can look it up
  (`find`: its domain · under its parent company · by name only — the Hunter card's `coOf` rule). Four tiles: **Have an
  email** · **Have a buyer's email** (each "+N thanks to Hunter" = brands whose every address came from Hunter: the line a
  saved file leaves in the person's notes, or `Contact.source` 'hunter') · **No email yet** (people to look up / nobody on
  file; searchable by website / parent / name only) · **No website saved** (email domain known / only a LinkedIn page / just
  the name). Chips open the brands behind a number (No email yet · An email, but not a buyer's · No website saved; 40 then
  Show all; a name opens the brand page; Download these) and **By category**. **Marks** (Setting `emailCoverageMarks`, last
  40, the first never dropped; advisory-locked): the numbers kept as a line after `saveFoundEmails` / `undoFoundEmails` /
  `saveBrandWebsites` / `undoBrandWebsites` apply (`coverMarkQuietly` — a save never fails for its mark) and by hand
  (`markEmailCoverage({ label })`; the first = the start); the card's "Since <day>: brands with an email a → b · …" reads
  from the first one, **History** lists them. **How the missing websites get found** (in the card): (1) **websites found,
  waiting for your yes** — a Claude session's web research (no paid lookup) put up with `stageBrandWebsites({ rows: [{
  brandId, website, how: 'search' | 'unsure' | 'memory' | 'emails', note }] })` → Setting `brandWebsitesStaged` ({ rows, no }
  — nothing is saved on a brand; a brand's newer find replaces its older one; a brand that got a website, a social /
  marketplace link and a website he turned down are left out, named); **Review them** lists every one with a tick — only the
  sure ones ticked (`isSure`: found and confirmed, or from email addresses; a well-known brand not looked up and an
  unconfirmed find start unticked) — **Save N websites** = `saveBrandWebsites` preview then confirm with its `expect` (only
  an empty website is filled), **Not theirs** = `dropStagedWebsites` (off the list, never offered for that brand again);
  (2) brands whose people's email addresses give the domain → **Review & save as websites** (the same list, built on the
  page); (3) the ones still to find → **Download the list** for the next round. Last list · **Undo** = `undoBrandWebsites`
  (names what goes first). **Download the report** = a print page of the same numbers, the history and every category
  (`ecReportHtml`). The Hunter card's save / undo reload this card, and a website save reloads the Hunter card. All three
  writes are ClaudeActions; reading the numbers never is. **A round of website lookups** (any Claude session): read the
  brands with no website and no mail domain (`emailCoverage.rows`), look them up on the open web (subagents share ~200 web
  searches a turn, so say "from memory" for household names and search the rest), `stageBrandWebsites`, tell Leo they're
  waiting on the card. Done Nov 17: 122 saved by Leo's yes, 342 staged (75 found, 244 well-known not looked up, 23 not
  confirmed), ~60 not found. Tests: `node scripts/test-email-coverage.mjs`, `NODE_PATH=$(npm root -g) node
  scripts/test-email-coverage.js` (page), and in `test-find-emails-e2e.js` (real handlers).
- **Email → Cold email outreach** (Leo, Dec 30 2026: "pull the list of people that we've reached out to but who haven't
  responded to us or accepted us … make it a tab in the command center called “Cold email outreach” … so that we can input
  it into Instantly"). Sub-tab of Email (view `cold-out`, `COLD` / `cold*`, `.cold-` CSS in app.html; rules pure in
  `src/lib/cold-list.ts`). Data = `coldEmailList` (read-only): the Hunter card's own group `noaccept` (`findEmailPeople`), so a
  brand that answered, is in talks, said no or is set aside never shows, and someone at a brand where a colleague accepted is
  only counted ("Zach is on those"). `planCold` puts each in a pile: **ready** (an email on file) · **find** (none) · **wait**
  (invited under `WAIT_DAYS`) · **cap** (past `PUSH_PER_BRAND` a brand — usable emails first, then the title; everyone already in
  Instantly uses a place). Drinks & hydration first (`FIRST_CATEGORIES`). **Built for Instantly without its API** (Leo's on the
  free trial): (1) *Find the missing emails* = a .csv for an Instantly **List** (a campaign upload needs an email on every row),
  enriched there, downloaded, and **Bring Instantly's file back…** = the Hunter card's preview (`saveFoundEmails({ tool:
  'Instantly' })`, `FE.tool`; the note says whose file); (2) *Upload to your campaign* = the ticked people with Instantly's own
  field names + `board_link` / `sb_id` (custom variables take the heading's name; `coldBoardLinks` mints a missing board code);
  a shared inbox and an unverified address start unticked; (3) *Mark them as uploaded* = `markInInstantly({ ids })` (the file
  last downloaded, else who's ticked; Setting `coldUploaded`): off this list and off Email → Instantly's (`noAnswerList`), their
  places counted in both; **Undo** = `undoMarkInInstantly({ at })`, names first. An upload by hand can't be synced, so **Take N
  out of Instantly** names anyone marked who accepted, answered, stopped… since (`pullBackWhy`), ticked with **Done, taken out**
  (`{ ids, out: true }`). Closed to keys. Nothing sends from here (rule 7). How a List upload treats rows without an email, and
  its export's columns, are unverified until Leo's first try. Tests: `node scripts/test-cold-list.mjs`, `NODE_PATH=$(npm root -g)
  node scripts/test-cold-list.js` (page), and in `test-find-emails-e2e.js`.
- **Email → Instantly** (Leo, Nov 16 2026: "I want to get the emails from Hunter, connect that to Instantly, and run
  cold outreach through Instantly", then "lets build it connected now", then — once it showed on the Email tab — "make
  this its own tab and make it all cleaner"). A sub-tab of the Email top tab — Email · Instantly · Templates — (view `instantly`, `loadInstantly`,
  `#ins-card`, `INS` / `ins*` in app.html, `.ins-` CSS); the Email tab keeps a one-line pointer (`#ins-link`, **Open
  Instantly →**). The page, top to bottom: the heading with **Live updates** on / off and **↻ Sync now** on its right
  (`#ins-syncline`) → **Campaigns** (`#ins-tpls`, a row per campaign — below) → seven
  tiles (**Ready to send** with Review & send… — its count is the send list's own, `insPlanLoad` = a `sendToInstantly`
  preview, never the Hunter card's — then In Instantly · Emailed · Opened the board · Replied · Bounced · Unsubscribed) →
  Last sent · Undo → **Review & send** (a panel, when open) → **What
  came back** (one table, a chip per kind: Opened the board · Replied · Unsubscribed · Bounced · Taken out; a name opens
  the brand page at them). A tick or a chip never redraws the list (`insSyncSend`, `insSyncBoxes`), and a background read
  never takes the cursor out of the footer box. Rules pure in `src/lib/instantly.ts`
  (`node scripts/test-instantly.mjs`), the API calls in `src/lib/instantly-api.ts` (Instantly API v2,
  developer.instantly.ai — read Nov 16 2026; Bearer `INSTANTLY_API_KEY`; `INSTANTLY_API_URL` points it at the tests' fake),
  the database side in `src/lib/instantly-db.ts` (shared by /api/data, the webhook route and the cron). **The dashboard is
  in the middle** — it's the one place that knows who said stop — and it never sends: Instantly does, from a campaign Leo
  writes there. **Who can go** = the Hunter card's "Already have an email" (`noAnswerList.ready`: an address on file, never
  emailed, at a brand nobody answered from or one not reached out to yet) less anyone already handed over
  (`counts.handed`) or stopped. **Two limits on the send list** (Leo, Dec 30 2026: "like a week" after the LinkedIn invite,
  "start with 5 per brand", "Add both limits"; `planPush` in instantly.ts, so the preview and the send can't differ, whatever
  the Hunter card's own wait and people-a-brand menus say): an invite still out and under `WAIT_DAYS` (7) days old waits
  (action `wait`; a withdrawn one doesn't — `invitedAt` from find-emails.ts), and at most `PUSH_PER_BRAND` (5) people a brand
  (action `cap`) — the ones who'd be ticked first, then the stronger title (`buyerRank`). Everyone already handed over there
  counts, except a bounce or one taken out before being emailed (`usesPlace`). Review & send says how many each left out
  (`#ins-wait`, `#ins-cap`) and names them under "left out". **Review & send…** = `sendToInstantly({ perBrand })` (a preview, rule 6: every person,
  where the address came from — `emailSource` reads the line Hunter's file left in their notes — ticked unless Hunter
  couldn't verify it, it's a shared inbox like info@, **or the brand isn't reached on LinkedIn yet** (group `fresh`: an
  email makes the brand "reached", and the LinkedIn queue only picks brands nobody has reached — so those are Leo's to
  tick, one by one or by the group's chip; the list says so). Lines are keyed by the person (`contactId`); someone with
  no outreach row gets one at send (`Target` queued, next in line — `shelvedHow: 'cap'` — so a brand's number in the
  LinkedIn queue doesn't move). 150 rows then Show all; a chip per group ticks or unticks it) →
  **Send N people to Instantly** asks once more (the question names each campaign the ticked people go to, how many,
  and whether it's running: Active = Instantly emails them on its next slot; Draft / Paused = nothing until he starts
  it there) → `sendToInstantly({ ids, confirm,
  expect, perBrand })` (ids = contact ids): **a signed-in person only** (refused for Claude's token and for keys — `keyBlocked` closes every Instantly
  write, by name and by shape; `instantlyStatus` stays open), stale-checked, ≤ 1,000 a time, `POST /api/v2/leads/add` in
  chunks of 200 with `skip_if_in_campaign` and an idempotency key. Instantly gets only `leadFor`'s fields (email, first /
  last name, company, title, website, `custom_variables.sb_id` = our contact id and `board_link` = their own Show Board
  link). A row in table **`InstantlyLead`** (one
  per outreach row, cascade; `state` waiting · sent · replied · bounced · unsubscribed · done · removed, `batch` = the
  send it went in) is written only for a lead Instantly says it created; one already in a campaign there is taken on as
  it stands (`already`), one on Instantly's block list is named (`refused`) and stays ready. **Undo** (`undoSendToInstantly`,
  the last send; Setting `instantlyPushLast`): its preview syncs first, names who comes back (not emailed yet) and who
  stays; confirm deletes those leads there and their rows here. **What comes back** (`applyEvent`): an email sent → an
  `EmailMessage` out / sent on the person's row (`via: 'instantly'`, `externalId` = Instantly's id, kind intro then
  followup — never followup2), so the tracker, the Reached tag, the brand page and the timeline read it like any email; a
  reply → `recordReply` (email.ts, shared; what they wrote is kept) = status replied, the brand in In talks, the person on
  Zach's list — never an auto-reply; a bounce → the row + a line in the person's notes (the address is left for Leo to
  fix); **an unsubscribe → "doesn't want to continue", just them, at once** (`Target.handDeclinedAt` and
  `Contact.doNotContactAt` with one time, so the stop's Undo clears it; their other copies are marked by
  `finishInstantlyStops` in route.ts on the next sync from the dashboard, `twinsAt`). It arrives two ways: **live**
  (`/api/instantly/webhook`, no sign-in: Instantly sends every event with the `x-sb-hook` secret the dashboard made when
  Leo pressed **Turn on** — `setInstantlyHook`, Setting `instantlyHook`, never shown; a delivery without it is a 401; always
  200 otherwise so Instantly doesn't switch it off) and **by the sync** (`syncInstantly`: the campaigns' sent / received
  emails since the last good sync, then every lead's status; `instantlySync` = **↻ Sync now**, the tab opening — at most
  every 10 min a browser, localStorage `sb.insSync` — and the daily `/api/cron/email`; Setting `instantlySync`; needs no
  webhook, so it works on any plan with API access). **Who comes back out** (`pullBackWhy` → `pullBack`, at the end of
  every sync, and at once after `stopContact` / `handStep` declined): a stop (them or their brand) → deleted from the
  campaign **and** on Instantly's block list; accepted or answered on LinkedIn, a call booked, someone else at the brand
  answered, the brand archived / do not email, their address changed → deleted there (`removed`, the note says why). A
  lead Leo added in Instantly himself for someone on the dashboard is taken on by the sync (`batch` null) and only ever
  taken out for a stop; one deleted there by hand reads "Deleted in Instantly". The dashboard's own email machine never
  drafts or follows up for anyone handed over, and its cap and stats never count an Instantly email (`via: null` /
  `instantly: { is: null }` in email.ts). Each template row flags
  campaign settings worth a look (`campaignView.warn`: stop on reply off, tracking on, no inbox, no email written, over 30
  a day an inbox). Not connected, the page is the steps (the key's scopes: `KEY_SCOPES` — **`campaigns:all`** since the
  templates, so the dashboard can write a campaign's emails; a key made with `campaigns:read` reads fine and answers 403
  "missing a permission" on Create / Update). **Unverified against a real
  Instantly account until Leo's first send** — built from its docs and tested against a fake that speaks its paths
  (also unverified: the body of the campaign it creates, and that schedule day `2`–`4` = Tue–Thu).
  **One email per kind of brand, written on Email → Templates and sent by its own Instantly campaign** (Leo, Nov 16
  2026: "the way I want to do it is to have templates. For energy drinks I'll have one template, for alcohol companies
  … one template, for nicotine companies … one template, and then we'll go from there"; his picks: "both on the
  dashboard and instantly, they should be connected", also Beauty and Food, drinks, CPG, everyone else one general
  email). **The words live in one place — Email → Templates** (below; `email-templates.ts`, Setting `emailTemplates`):
  another chat built that tab the same day, so this side has **no editor of its own**. Rules pure in
  `src/lib/cold-templates.ts` (`node scripts/test-cold-templates.mjs`): a **campaign key** is `general` or a category;
  its three emails (`sequenceTemplate`) = its first email on Templates (`firstKeyOf`: `intro` for general, `cat:<key>`
  else) + the **Follow-up** and **Last follow-up** every category shares (`WAITS` 3 and 4 days in a campaign the
  dashboard makes; follow-ups go with an empty subject = the same thread). **Leo's picks have a row from the start**
  (`MAIN_KEYS`: energy · alcohol · nicotine · beauty · cpg · general; `FAMILIES` — Alcohol also takes rtd and spirits,
  "Food, drinks & CPG" also beverage, electrolytes, qsr; `keyLabel`, and `CATEGORY_LABELS` = CAT_NAMES in app.html, held
  together by the test). **Which campaign a brand's people go to** (`campaignKeyOf(category, has)`): the category's own
  campaign → its family's → for a category in no family, the general one; **a family never falls through to the
  general email** — its people wait (`nocamp`, "No Instantly campaign for <label> yet", `waitsOn`). **Any other
  category can be given a campaign of its own** (the menu under the rows, `#ins-own` → asked → `pushInstantlyTemplate({
  key })`): it gets a row, and its brands leave the family's / the general campaign. **One Instantly campaign per key**
  (Setting `instantlyCampaigns` = { key: { id, name, at, by, sig } }; the old single `instantlyCampaign` stands for
  `general`): **Create in Instantly** = `pushInstantlyTemplate({ key })` → `pushTemplate` (instantly-db.ts): the first
  time `POST /api/v2/campaigns` with `campaignDraft` — named "SB cold · <label>", **a draft** (nothing sends until Leo
  attaches an inbox and starts it in Instantly), Tue–Thu 9–5 `America/Detroit` (Instantly's list has no New York), 30 a
  day, stop on reply, stop for company, text only, no open / link tracking, unsubscribe header — after that `PATCH` of
  its `sequences` only: the words replaced, **the waits Leo set in Instantly kept** (`toSequence(…, keep)`); its
  schedule, inboxes and limits are his there. `toSequence`: line breaks → `<br/>`, the footer appended, placeholders →
  Instantly's variables (`{{firstName}}` `{{companyName}}` `{{jobTitle}}` `{{board_link}}`); `fromSequence` reads them
  back. A campaign he made himself can be given to a row ("or use one you made…" = `setInstantlyCampaign({ campaignId,
  group })`, refused for one already another key's; '' takes it off). **The page compares the two on every open**
  (`instantlyStatus.templates.groups[]`: key, label, main, first, also, own, hasBoard, linked, campaign, `state`,
  `newer`, `parts`; `syncState` compares the words only — never the waits): `match` ("Matches Templates") · `differs`,
  saying **which part** (`parts`: its first email / its follow-ups) and **whose is newer** (the campaign no longer says
  what the dashboard last wrote there, `sig` = "Changed in Instantly"; else "Changed on Templates") → **Update
  Instantly** (asks, then push) or **Use Instantly's version** (asks — and says when its follow-ups differ too, since
  taking them changes the Follow-up / Last follow-up for every category — then `pullInstantlyTemplate({ key })`: each
  email that reads differently there is saved into its own template, `changed` names them; advisory-locked with
  Templates' own saves) · `empty` (a campaign with no email → Send it to Instantly) · `gone` (deleted there → Create it
  again) · `none`. Several campaigns behind the dashboard (a shared follow-up changed) → **Update all N in Instantly**
  (`pushInstantlyTemplate({ all: true })`, asked). **Edit email** on a row opens that email on Templates (`insEditOpen`
  → `TPL.open`, `TPL.jump`). **The footer** (`#ins-sigline`; Setting `instantlyTemplates` = { signature }, none by
  default — the templates sign off "Best, Zach" themselves): a few lines under every email in Instantly (Leo should put
  a mailing address there) = `saveInstantlyFooter({ signature, push })` (asks; every campaign rewritten, or dashboard
  only). **Sending anything to Instantly is a signed-in person's** (`pushInstantlyTemplate`, and `push` on the footer,
  refused for Claude's token and for keys; all three are closed to keys) — a Claude session may save a template
  (`node scripts/cc.mjs saveEmailTemplate @file.json`, a ClaudeAction) and the row then shows "Changed on Templates"
  until Leo updates Instantly. **Who goes where**: `sendToInstantly` gives every line its `tpl` (the campaign key it
  goes to, or waits for) / `tplLabel` / `campaignId`; the preview's `campaigns` = per key { people, canGo, name,
  statusWord, sends } and `byCategory` (people ready per category, for the menu); one Send goes to several campaigns
  under one batch (the Undo takes all of it back; "Last sent … to “A + 1 more”"). The sync reads the campaigns with
  people in them first, nine a run (Instantly allows 20 email reads a minute).
  **Each person's own Show Board link** (Leo: "on each email for each brand … attach the [Show Board] with the brand's
  own personal link. That way we can see if they go and look"; his picks: in the first email, and know **which
  person**). The standard first email of every category carries it on a line of its own (`BOARD_LINE` + `(BOARD)` in
  `introText`, email-templates.ts; Templates warns when a first email has none, as does its campaign's row). `(BOARD)`
  → Instantly's `{{board_link}}`, filled per lead at the send: `personBoardLink(sponsorBoardUrl(),
  code, contactId)` = `https://shows.sboyagency.com/?code=<Brand.boardCode>&p=<key>` — the brand's code (minted at the
  send if it has none, `ensureBoardCodes`) + a 6-character key worked out from the contact id (`src/lib/board-key.ts`,
  `personKey`: sha256, no 0 / O / 1 / I / L; nothing stored, no new column). `public/sponsor.html` passes `p` on to
  `/api/public/shows`, which finds the person among that brand's contacts (`personForKey`, board-access.ts) and logs the
  `BoardVisit` **under their email** — so the Show Board's visit feeds, which name a visitor by email, show who it
  was; a key that matches nobody, or a code alone, is the brand's visit as before. With the gate on (`SPONSOR_GATE=1`)
  a personal link isn't asked for an email — the key already says who it is; nothing about the person is ever sent
  back to the page. On this tab: the **Opened the board** tile and chip
  (`instantlyStatus.counts.opened`, people `state: 'opened'`: visits under a handed-over person's email at their brand
  since the hand-over, "2 opens · 4 min on the board" — minutes from the board's heartbeat; "under a minute" may be a
  mail scanner following the link, said under the list). The link is in the first email only (the standard follow-ups
  have none; nothing stops Leo writing `(BOARD)` into one). A lead Leo adds in Instantly by hand has no `board_link` —
  Instantly then sends that line empty.
  Tests: `node scripts/test-instantly.mjs`, `node scripts/test-cold-templates.mjs`, `NODE_PATH=$(npm root -g) node
  scripts/test-instantly.js` (page),
  `E2E_DATABASE_URL=$(bash scripts/e2e-postgres.sh) node scripts/test-instantly-e2e.js` (real handlers, the webhook and
  public board routes, a signed-in session, a fake Instantly).
- **Email — its own top tab, and Templates** (Leo, Nov 16 2026: "keep the Outreach tab but then I want a tab that says
  Email … put the Email and Instantly tabs there … a Template tab under the Email tab with templates and I want you to
  separate by category"). Top tab after Outreach (`data-view="email-out"`, `SUBTABS['email-out']` = Email (`#email-out`) · Cold email outreach (`#cold-out`) ·
  Instantly (`#instantly`) · Templates (`#templates`)); Outreach keeps LinkedIn / Results / Week plan / Schedule / People /
  Archived / Email stats. **Templates** (`TPL` / `tpl*` in app.html, `.tpl-` CSS; rules pure in
  `src/lib/email-templates.ts`): a row per template — **Every category** (First email = Leo's intro word for word, Follow-up,
  Last follow-up), then **one first email per category** under Top → Skip priority (the intro plus that category's angle
  line, `CATEGORY_ANGLES` in email.ts; a category with none gets the general one) — and a find box. A row opens its editor,
  one at a time: subject, body, a preview filled in for a sample person, **Save**, **Save & update Instantly** (only on a
  template an Instantly campaign uses — `tplFeeds`; asks, saves, then `pushInstantlyTemplate` for its campaign, or for
  every campaign when it's a shared follow-up), **Copy**, **Copy for Instantly** ((NAME) → `{{firstName}}`, (BRAND) →
  `{{companyName}}`, (TITLE) → `{{jobTitle}}`, (BOARD) → `{{board_link}}`), Discard changes, **Back to the standard text**
  (its confirm quotes what goes). **(BOARD)** = the person's own Show Board link (Email → Instantly above): the preview
  shows a sample link, every standard first email has it, and a first email without it says so (`#tpl-noboard`).
  **Where each email goes in Instantly** (`listEmailTemplates` rows carry `instantly`: `{ key, campaign }` — the first
  email of that campaign, a tag on the row; `{ campaigns: n }` — a shared follow-up, in every campaign; `{ goesWith,
  label, has }` — a category with no campaign of its own: "In Instantly, RTD brands get the Alcohol email until this
  category has a campaign of its own", `#tpl-insnote`). `listEmailTemplates` (read) / `saveEmailTemplate({ key: 'intro' | 'followup' | 'final' | 'cat:<category>',
  subject, body } | { key, reset })` — Setting `emailTemplates` holds only Leo's own versions (advisory-locked; text equal to
  the standard is no version of his own); a save is a ClaudeAction. Typed text survives a redraw (`TPL.drafts`). **Nothing
  sends or drafts from it**: it is the one place the cold emails are written, and Instantly's campaigns are built from
  it (cold-templates.ts) — only when a signed-in person presses Update / Create; the email machine's own intro drafts
  (`introEmail`) don't read it. Tests: `node scripts/test-email-templates.mjs`, `NODE_PATH=$(npm root -g) node scripts/test-templates.js`.
- **Brands → Stock take** (`brandStock` + `src/lib/stock.ts`; deep link `app.html#stock`; linked from
  Home → Categories) — the whole roster in one read, every brand in exactly one row. **Leo's lanes are
  real categories** (his yes, Sep 2026): `electrolytes`, `energy`, `rtd` (beer/seltzers/canned
  cocktails), `spirits`, `athletic` split out of the old broad `beverage` / `alcohol` / `apparel`,
  which keep what's left (Soda, Water & Other Drinks / Alcohol (other) / Clothing & Fashion);
  `nicotine` = pouches. The vocabulary lives in `CATEGORY_KEYS` (route.ts), `CAT_NAMES` (app.html),
  `category-hints.ts`, `LI_HOOKS`, email `CATEGORY_ANGLES` and li-capture `INDUSTRY_FITS` — a new
  category needs all six. (Its name also goes in `CATEGORY_LABELS`, cold-templates.ts — the Instantly campaigns' names; `test-cold-templates.mjs` fails until it matches `CAT_NAMES`.) `placeBrand` only ever sorts brands out of the old broad buckets (`SORTABLE`:
  beverage, alcohol, apparel, wellness, nightlife, unresolved) by known name, then words; a specific
  filing is never second-guessed. **Re-file**: `refileCategories` previews every move (+ planned
  Schedule days whose category splits, `remapPlanDays`); apply moves only ticked moves a fresh preview
  still makes the same way, one transaction, logged in Setting `categoryRefileLast`;
  `undoCategoryRefile` puts it back. Brand state: deal > off (archived / do-not-email) > replied >
  reached > has people > needs contacts. Priority lanes carry ideas (known names not on the roster
  under any name or aka) that add through `addBrandsBulk`'s preview, filed under the lane.
  `LANE_GOAL = 15` in play per lane. `node scripts/test-stock.mjs`.
- **Brands → All brands = the one roster table** (Leo, Oct 2026: "aggregate all the brands … make sure
  we have sufficient contacts for each brand"; `brRender`, `BR_*` in app.html). Kept lean (Leo, Oct 2026: "too
  much going on"): search + one **More ▾** menu (Brand Fit, SponsorUnited worklist, Lanes & re-file,
  Duplicates, Fill summaries — same ids `bq-*`), one **category dropdown** (`brCatSelect`, `data-brcat`;
  the chip row is gone), filters on one line, archived hidden by default. One row per brand:
  Category · Tier · Fit · **Buyers** (the edit row shows everyone else on file). **Easier to read** (Leo, Oct 18 2026: "too
  hard to look at can u make it easier to see and interact with"): one filter panel (`.br-tools`) — category, **Show**
  and **Outreach** as button rows (`brSeg`), Sort; "Showing N of M brands" + **Clear filters** (`data-brclear`: Show,
  Outreach, search); Hide too small / Hide archived — and the table Brand · **Outreach** (`brOutCell`: the Reached tag +
  Replied / N invited / N emailed; else N queued / Not yet, hidden once the tag fills) · Category · Tier · Fit · Buyers (0 = grey with an amber dot,
  not ⚠), 14–15px text, striped rows, a click on a heading sorts (`brHead`, `data-brsorth`; Buyers flips fewest / most;
  the Sort menu follows), and on a desktop the heading row sticks under the top bar. **Buyers** = people on file
  whose title is partnerships/sponsorship, events/experiential, marketing/brand or founder/CEO
  (`src/lib/buyers.ts`, counted in `listBrands` → `buyers`, `buyerPeople`; `node scripts/test-buyers.mjs`);
  a brand is covered at **1** (`BR_TARGET`, Leo's call). Filters All / Needs people / Has enough,
  Hide too small, Hide archived, sort (fewest buyers first by default), search by name or aka. **Brand Fit counts**
  (Leo, Oct 18 2026: "a count for brands that are above 75 then brands 50-75 then less than 50"): the toolbar's
  **Brand Fit** group — Any · Above 75 · 50–75 · Under 50 (`BR_BANDS`, `brBand`, `BR.fit`, a `brSeg` like Show and
  Outreach) — counts the brands in play (archived / do-not-email left out, `brInPlay`) over the rows every other filter
  shows (`brShown({ anyFit: true })`: category, Show, Outreach, search, Hide too small), so a count is exactly what its
  click shows ("Showing N of M" agrees); a second click or Clear filters clears it; not on New from LinkedIn.
  **Recently added** (Leo, Oct 19 2026: "brands that we add from Claude … should be … under a recently added tab"): a
  Brands sub-tab (view id `recent` = the brands view on `listBrands({ category: 'recent' })`, `recentAddWhere`: source
  `chat` / `site`, the last `RECENT_ADD_DAYS` = 30; `BR_TAB` lights the sub-tab; also in the category dropdown with
  `categoryReach.recentlyAdded`), newest first (sort `added`, put back on leaving), each row "Add a brand chat / + Add
  brand · added <date>", never hidden as too small. A row opens in place:
  category, tier, website, LinkedIn page, aka, notes save on change (`updateBrand`); **Add a person**
  (`upsertContact`); the name opens the brand page. The tick bar (re-file, Put on a day) is unchanged.
  Stock take (lanes, ideas, re-file) and Needs contacts (SponsorUnited worklist) left the sub-tabs and
  are header buttons; their views and deep links still work. `node scripts/test-brands-table.js`.
  **Every brand a buyer** (Leo, Oct 2026: "how can we get all brands … to have sufficient contacts"):
  the card at the top of All brands (`renderCoverage`, `cv*`). **One line** (Leo, Oct 12 2026: "clean up the brands tab"): bar, this
  week, and only the buttons that need someone (Start the fill ↗, Pick N LinkedIn pages →, N for Zach to read →);
  **Details ▸** (`CV_OPEN`) opens the per-reason rows, the last run and the People on file fold (`#fill-progress`,
  hidden while folded); a run that needs a look (idle / old script) shows while folded. The table has no Edit
  column (the row or its ▸ opens it), Select all is the header's tick box (`bbAllBox`), Clear sits in the tick
  bar, and the note under a name is one short grey line (the long story in its tooltip). Counts are of brands **in play** (archived /
  do-not-email are "off" and never need anyone — the header, Needs people and the card all say so). Each
  brand with no buyer is in one state (rules pure in `src/lib/coverage.ts`, `node scripts/test-coverage.mjs`;
  DB side `src/lib/coverage-db.ts`; `listBrands({ coverage: true })` → `cover` per row, so a count and
  the rows its **Show them** opens are one list): **next** — the LinkedIn fill reads it next (Start the
  LinkedIn fill ↗; "about N days" at `LI_PER_DAY` = the script's DAILY_CAP); **page** — on "Which LinkedIn
  page is theirs?" (Pick their pages → Outreach → People's card); **resting** — read, nobody with a buyer title (since 1.38 a clean read has no day back — "read in full" on the row;
  a stuck issue or a no-page read: "back on the fill <date>", a month on; the fill's note); **zach** — LinkedIn hid
  their buyer-looking people from Leo's account (li-hidden.ts; "Read on Zach's LinkedIn"); **noPage** — Leo said
  None of these and there's no parent; **full** — 25 on file, none a buyer. Same rest rule as the
  worklist (`liRestsNow`, li-sweep.ts). Needs people splits by these reasons (`BR.why` chips); rows that
  need Leo say why under the name (`brCoverLine`). `buyerCoverage` adds people added this week by source,
  brands that got their first buyer this week, and the fill's last run (idle 36 h+ or an old script →
  amber). The "People on file" card (`renderFillProgress` — brands with anyone on file, the SponsorUnited
  sweep) is folded to one line under it (`FP_OPEN`).
  `node scripts/test-coverage-e2e.js` (real handlers, throwaway Postgres).
- **Brands → All brands: What the queue has to work with** (Leo, Nov 5 2026: "give me counts of how many brands need a
  linkedin fill. what brands have more people we can reach out to again, and overall clean up the queue brands so that i
  can get more when i want to reach out"; his picks below). A card above Buyer coverage (`#supply-card`, `SUP` / `sup*` in
  app.html), four tiles, data = `brandSupply({ minFit })` (read-only; brand ids per count, so **Show** narrows the table to
  exactly them — `BR.sup`, best Brand Fit first, too small ones shown; × or a second click puts it back). Rules pure in
  `src/lib/supply.ts` (`node scripts/test-supply.mjs`); `supplyStateOf` in route.ts = bestFitEligible split by why:
  **Ready to go out** (the queue could pick it, enough reachable people to go out whole; about N people / N sending days) ·
  **Needs a LinkedIn fill** (short on people = the queue could pick it but reachable < `workNeed`, "with nobody to reach";
  no buyer on file = Buyer coverage's Needs people; on the fill at the Fill schedule's floor, localStorage `sb.fillFit`, the
  same `buildLiList` the run reads: not read yet / read again / one more read — the floor = the one the **LinkedIn Fill
  app's** run last asked with (Leo runs the fill there; `/api/ingest` liList saves Setting `liFillFloor`, `brandSupply` uses
  it when the card sends none and returns `appFloor`; a floor typed on the card counts for that visit, "Count at N" goes
  back) · **Reach out again** (Week plan's
  `againRows`, the list with a button per sending day → `reachAgain`) · **Held back by the rules** with a switch each:
  Giants (`setGiantsOn`), **Too small** (new: Setting `outreachSmall` = { on }, `SMALL_KEY` / `parseSmall` in queue-rules.ts,
  `QueueCtx.smallOn` — on, bestFitEligible, the LinkedIn fill's floor and the Fill box / Plan my week's Hide too small let them
  in), Skip categories (→ Category priority), each "Let them in (+N)" = brands that rule alone holds; both switches confirm.
  **The LinkedIn fill (script 1.44 / 1.45)**: after the Schedule's / Leo's / asked-for brands, brands the queue could pick that
  are short on people go first, then brands not read yet (or read again for an issue), then the one more reads — each best
  Brand Fit first (`shortPick` in li-list-db.ts; items `short`). **Every read** adds a third Sales Navigator search,
  **founders & events** (`SN_WIDE`: founder / co-founder / CEO / owner / events / experiential / activation; items `wide:
  true`; a small brand under `SN_SMALL` still gets it), liSwept `wide: true`. **Every brand read in full before that search
  existed comes back once** for it (Leo, Nov 6 2026: the fill's list was down to 28 brands — "it only goes to 28 brands";
  `rereadOpen`: clean, not `wide`, not `reread`; item `reread`, kind `reread`), short on people or not; the floor and the
  very-big skip still apply, a brand reached before reads last as before. Any visit after a clean read sets `LiMark.reread`
  for good (`nextMark`), so it's once even from an older script; otherwise his Oct 14 rule stands. **Brands that need people are read
  whatever their Brand Fit** (Leo, Nov 7 2026, on this card: "i want these brands to be ran"): `needSet` in li-list-db.ts =
  under the 25 cap, short on people (`shortPick`) or no buyer title on file (`countBuyers`), not ruled out / closed (Skip
  categories and too small brands too — Leo: "i just want all brands to be ran and have people to reach out to") → past the floor (items `needs`, `belowFloor`; reply `needsUnderFloor`; the card's
  "N of them are under Fit 57"); the floor still holds brands that have their people. One read in full that still needs
  people gets **one more read** (`needsReadOpen` in supply.ts: clean, not `reread`, founders & events searched or not;
  item `rereadWhy: 'needs'`, kind `reread`) — `reread` on the next mark keeps it once; dead weight's `rereadPending` waits
  for it. Script 1.47 says why ("read before and still needs people — one more read", "needs people — read whatever its
  Brand Fit"); the Fill schedule too (`fillWhy`). **Archive dead weight** (`deadWeight` preview → ticks → apply,
  `deadWeightUndo`, Setting `deadWeightLast`; the same archive as Suggest Archive, now shared as `archiveLogged` /
  `undoArchiveLogged`): not sold in the US, closed / bought, sells sponsorships (`looksLikeSeller`), no LinkedIn page + no
  parent + nobody reachable, or nobody reachable after a full read whose one more read is done (or won't come: under Fit
  50) — never in talks, a deal, an activation, Elizabeth's rows, and "nobody" never for Leo's own picks.
  Tests: `node scripts/test-supply.mjs`, `NODE_PATH=$(npm root -g) node scripts/test-supply.js` (page),
  `E2E_DATABASE_URL=$(bash scripts/e2e-postgres.sh) node scripts/test-supply-e2e.js`, the wide search in `test-li-salesnav.js`.
- **Brands → LinkedIn run** (Leo, Nov 18 2026: "can there be a list on the brands tab that specifically says how many
  brands need a linkedin run and for what reason, not enough people, new brand, etc"; a sub-tab of its own — Claude's
  pick, All brands already carries two cards). View `#lirun` (`LR` / `loadLiRun` / `lrRender`, `.lr-` CSS; deep link
  `app.html#lirun`; All brands' Needs a LinkedIn fill tile links "See them by reason →"). Data = `fillNeeds({ minFit })`
  (read-only, a READ_NAMES read): **the fill's own worklist** — `buildLiList` with the run's defaults (research list on,
  Sales Navigator, very big skipped) at the floor the LinkedIn Fill app's run last asked with (`liFillFloor`, else 50; a
  floor typed on the page counts for that visit) — so the big number is what the next run reads. **Every brand on it
  sits under one reason** (pure in `src/lib/fill-schedule.ts`, `fillReason` / `FILL_REASONS`, the page's order): **New —
  never read** (`kind: 'new'`) · **Not enough people** (read before; short on people to go out, no buyer on file, or its
  one more read for still needing people) · **Last read went wrong** (`retry`, with what went wrong and the try) ·
  **Founders & events never searched** (`rereadWhy: 'wide'`, has its people) · **Due for another read** (its month's wait
  over, a parent's page still to search) · **Already reached out to** / **Giants, held back** (read last) · **Not on the
  dashboard yet** (research names). Going first is a tag on the row, never a reason (`fillFirst`: "Goes first · On the
  Schedule Wed, Nov 25" / You added it / On your Week plan list). The page: the number, "One run reads up to 100 brands,
  so all N go in one run — about M minutes" (each run counts its own 100 — the script's `doneToday` starts at 0; over 100
  = about N days), how many go first, how many have no LinkedIn page saved (the run searches; unsure ones land on his
  pick list), the last run's word (`run`: finished / paused / went quiet, or **A run is going now — it took its list when
  it started, so brands that joined since wait for the next run**; `live` = running and heard from in 10 min), the floor
  box; a tile per reason (a click shows only that reason, every brand of it; else 15 a reason then Show all); a row per
  brand (name → brand page, Reached tag, category, Fit, on file, last time's issue, under the floor, no page saved, still
  on his page-pick list). **Not on the run** = every other brand in play under the one thing keeping it off
  (`buildLiList({ off: true })` — never sent to the script — then `fillOff` / `FILL_OFF`): **Waiting on your page pick**
  (on "Which LinkedIn page is theirs?" and resting or stuck; **Pick their pages →** = `cvPickPages`) · Went wrong three
  runs in a row · Resting after a read that found nothing clear · Under Brand Fit N · Very big, skipped · No LinkedIn
  page · Full — 25 on file · Read in full already; See them ▾ lists the names. The lines add up: "N brands in play in
  all: X on the run, Y not" (the e2e holds every brand in play to exactly one line). No Start button there — Leo starts
  the fill from the LinkedIn Fill app. Tests: `node scripts/test-fill-schedule.mjs`, `NODE_PATH=$(npm root -g) node
  scripts/test-li-run.js` (page), and in `test-supply-e2e.js` (real handlers).
- **Outreach filter on every brand list** (Leo, Oct 18 2026: "anywhere on the site where i sort brands … a filter [for]
  outreached to meaning that we have sent a request to at least one person there"): one dropdown **Outreach: Any /
  Reached out (N) / Not reached out (N)** (`reachSelect` / `reachOk` / `REACH_F` / `REACH_DRAW` in app.html) on All brands
  (there a row of buttons in the filter panel, `data-brreach`), Stock take (a lane's brand list, "Brands (3 of 40)"), Discover (reset by a tab change), Outreach → People, Week plan's
  one-category ranking and search results, and the Schedule's category drill-in. Reached out = **the Reached tag's
  rule** (`isReached` / `REACHED_WHERE` in route.ts, which `reachedBrands` reads too): an invite ever, an accept logged
  from LinkedIn, a hand or machine email — so a brand with the purple tag is always under Reached out. Data: listBrands
  `outreach.invited` / `emailed`, brandStock `invited` / `emailed`, linkedinPeople `reached`, listDiscoveries `reached`,
  planBrandRow `reached`, categoryBrands' `group === 'reached'`.
  Per list, for the visit (not remembered). `NODE_PATH=$(npm root -g) node scripts/test-reach-filter.js`,
  `E2E_DATABASE_URL=$(bash scripts/e2e-postgres.sh) node scripts/test-reach-filter-e2e.js`.
- **Daily Claude brand hunt** (Leo, Oct 2026: "a process for Claude to find new brands … it shouldn't
  necessarily be through LinkedIn"). Routine "Discover: daily brand hunt" (5:52 New York) wakes the cloud
  session "Brand hunt (daily)" — repo attached, `REPORT_TOKEN` in its environment; a fresh empty session
  gets its call blocked by the safety check, and the old Cowork routine had no token (both paused);
  subscription, no API spend) searches the open web (launch / funding news, sponsorship
  announcements, retailer shelves, trend coverage) and posts to `/api/discover-ingest` (Bearer
  `REPORT_TOKEN`; the old body `token` = INGEST_TOKEN still accepted). `GET` = lanes, `leftToday`, every
  known name (brands + aka + earlier finds; names only) + `sources` = Leo's sites to search first
  (`HUNT_SOURCES`: bevnet.com, brewbound.com, frontofficesports.com, cpglatest.com — add one there). Rules pure in `src/lib/claude-hunt.ts`
  (`node scripts/test-claude-hunt.mjs`): **Leo's Top categories only** (Leo, Nov 18 2026, "fix both": `huntLanes` =
  every category on Top in his Category priority, read from the Setting on each call, so `lanes` follows him when he
  changes one — on that day electrolytes, energy, beverage, rtd, spirits, alcohol, nicotine; it was Stock take's seven
  priority lanes, which still had clothing and athletic (Low since Oct 7), so most finds came back C or D, and never
  searched Soda / water or Alcohol (other); a row filed anywhere else is refused "not one of the Top categories".
  **To the session that hunts:** search the `lanes` the GET returns, not the seven named in your first run — and
  put the facts in `reason` (300 characters at most: sales or money raised with the year, store count and the
  retailers by name, college / music deals, what students use it for, launches), because the grade reads only
  `reason`. The routine's stored prompt still says "the priority lanes"; it can be changed only from the hunt's own
  chat, so this paragraph, which that prompt has it re-read each morning, is where the change lives), a website or
  source link (LinkedIn page optional), at least one sign — `sponsors` college/music, `genz` 18–24, `midsize` growing —
  never a known brand, **never a giant** (Leo, Oct 6 2026: `src/lib/giants.ts` — household names, brands of the big parents in parents.ts, $1B+ sales via the row's `salesUsd`; GET sends the list as `reject`; the LinkedIn lookalikes skip them too, plus 1M+ followers — roster brands are untouched), **50 a rolling day**. A failed save answers 500 with the database's reason. Rows land on Brands → Discover under "Claude hunt · <date>"
  (sign tags + Source ↗) for Leo to Add / Dismiss; it never makes a Brand itself.
  **Brands → Discover** (Leo, Oct 2026: "more simple and clean"; `loadDiscover`/`dcRender`, `DC` in
  app.html): one list — To review / Added tabs, a source dropdown (Claude hunt / LinkedIn / Research
  list / Search, from `listDiscoveries`' `source`) and a category dropdown; one row per brand (name,
  category · source, sign tags, the why on one line) with **Add** and **×**; a row opens for the pitch
  and links (Source, Website, LinkedIn, SponsorUnited). The old "describe a niche" search box is gone
  (it needed paid API calls). **Every find is scored and graded** (Leo, Oct 12 + Oct 15 2026: "grade each brand that is found in the
  discover brands" … "have a score presented for each of the brands that i have to accept or deny"; `src/lib/discover-grade.ts`
  + `src/lib/find-evidence.ts`, `node scripts/test-discover-grade.mjs`). A find not on the roster gets the **find score** (0–100,
  every point with a reason): category priority (Top 25 / Middle 12 / Low 0) + what its write-up proves, read by rules
  (`readFind`, no model call) — sales in the $10M–$500M sweet spot 25 ($1M–$10M 12, $500M–$1B 10) or raised $5M+ 20 / $1M+ 10
  (a parent named or a giant = 0, too big for now), stores (1,000+ 15 / 300+ 10 / fewer 5 / "growing" sign 6, +5 for a big
  retailer named), already pays for college / music (official partner, licensed, NIL, sponsor, tour, festival 20 · the hunt's
  sign 12 · only popular with students 6), **every point from the brand's write-up, never our pitch idea** (Leo, Nov 18
  2026, "fix both": `scoreFind` reads `writeUp` alone — the money, shelf, college / music, audience and growth lines used
  to read the write-up **plus our activation idea**, so "sampling at a campus concert" or "a QR code for a Walmart
  coupon" in OUR idea scored as the brand's own spend or shelf: 117 of the 365 finds waiting scored higher for it and 20
  were an A or B only because of it — Protein Pop 76 A → 56 B; that day the waiting finds went 9 / 51 / 98 / 207 →
  5 / 39 / 86 / 235. So the hunt must put the facts in `reason`), **fits a student's day** (Oct 18 2026 — the Brand Fit rule above, read from the
  find's write-up (+ name for energy), never the pitch: studying / focus 20, nights out 15, game day / campus 15, energy /
  hydration 10), growing fast 10 (since Oct 18 also a launch, from the write-up only — `launchIn`: "first mass-retail",
  "national launch", "rolling out to Kroger", "expanding into Walmart", "added 400 stores", "into Target", "went
  national", "entered Texas", "into CA, CO, FL" (state codes only right after the verb), "a distribution deal"; stores, markets
  and distribution only — never a footprint that just is ("in 48 states", "ships to 50 states"), a national ad campaign or
  award, "expanding into apparel" / "its social reach", or a launch dated before last year — the first year after it in its
  clause ("into Walmart (1,200 stores) in 2016"), else one just before that isn't a founding year), 18–24 sign 5.
  A find on the roster grades on its brand's own Brand
  Fit. Letters **A 65+ / B 50+ / C 40+ / D** (Skip / not US / closed = D, too small caps at C) — on Oct 15 the 171 finds split
  ~17 / 52 / 63 / 39 (Brand Fit alone had made 137 of them A); on Oct 18, with the student fit and launches, the 186 waiting
  ~30 / 66 / 53 / 37 (was 2 / 64 / 67 / 53) and Neuro 46 C → 76 A as a find (70 since Nov 18 2026: 6 of those points came from our pitch), 63 B → 83 A on the roster. The page: a score box per row (number + letter; a click opens every
  point), the points as chips under the why, big **Accept** / **Deny** buttons (`addDiscoveredBrand` / `dismissDiscovered`), a
  heading per grade under **Best grade first** (default; Newest first) and a grade filter. **Add all A's** (Leo, Oct 13 2026 — 88 of 106 waiting finds were A): the To review bar's button (`dcBulkOpen`,
  `#dc-bulk`) → `addDiscoveredBulk({ grade: 'A' })` preview = every A waiting, each as it'd be filed (`discoveryCategory`,
  same as one Add), and the ones held back because they may already be on the roster (chat-add's `matchRoster`: name /
  aka, nearly the same name, LinkedIn page, website) — and any other find with a held one's name / website / LinkedIn page (`sameAs`) → ticks
  → Add sends the preview's `expect` + ticked `ids` (one transaction through `promoteDiscovery`, the single Add's own path).
  Finds that are one brand (same name, website or LinkedIn page, in the batch) share a `group`: the best scored names
  it, the others "same brand as …" join it and fill its empty links. A stale answer reopens it with Leo's unticks kept
  and anything new unticked. Undo for a day on the bar (`listDiscoveries.bulkUndo`; `undoDiscoverBulk`, Setting
  `discoverBulkLast` with each brand's `stamp` = its updatedAt after the add): a brand goes only if nothing touched it —
  no edit (updatedAt moved: facts, notes, a merge into it, the fill saving its page), Show Board code, partner record,
  people, outreach, deal, show, activation, document, board visit or request, ops mail, Schedule day; touched ones stay,
  named. Every find linked to a brand that goes returns to To review (also those linked by name since). Confirm sends
  the preview's `expect`; the delete only takes brands still bare (else `stale`, nothing changes). `node scripts/test-discover.js`,
  `E2E_DATABASE_URL=$(bash scripts/e2e-postgres.sh) node scripts/test-discover-bulk-e2e.js`.
- **People for brands with nobody on file — a round of open-web research** (Leo, Nov 18 2026: "i feel like im
  runnning out of good brands to reach out to"; his picks: reach out again, find people for the empty brands, an extra
  hunt). What was true that day: the queue could pick 144 brands but only 11 scored 65+; the good ones not reached yet
  (≈139) sat with **nobody on file** (72 — 46 of them waiting on "Which LinkedIn page is theirs?"), on a Pass (31) or
  held as too small (21); and 107 good brands already reached had decision makers never invited (Week plan → Reach out
  again). Read it again with `brandSupply` (ids per pile) joined to `listBrandFit` (scores) and `listBrands({ coverage:
  true })` (`cover.state`: page / next / resting / noPage). **The round** (any Claude session, no paid lookup): for the
  good brands in state `page` / `resting`, find on the open web (a) the brand's own LinkedIn company page — judge the
  candidates already on the pick list (`linkedinPeople.pageReview`) first — and (b) up to 3 people there now (founder /
  CEO, partnerships, events, marketing) with a profile link **seen in a search result, never built**; LinkedIn and most
  brand sites can't be opened from a cloud session, so it rests on search titles and snippets — mark each sure / unsure.
  **Show Leo the whole list first** (pages, people, the unsure ones apart, brands with no page of their own); on his
  yes save only the sure ones: `liPagePick({ brandId, url })` per page (the brand leaves his pick list and the fill
  reads it next run; refused when that page is already another brand's — Clear Cut Hero / Phocus share a maker) and
  `importContacts({ rows: [{ brandName, name, title, linkedinUrl, notes }], source: 'research' })` (no preview of its
  own; by exact brand name, dupes by name skipped, stopped people refused). Nov 18: 50 brands → 24 pages and 32 people
  at 25 brands saved; 21 had no page of their own (a product line of a bigger company — Mojo / Swisher, Suerox /
  Genomma Lab, Black Rifle Energy — or too new). **Reach out again in bulk**: `weekBank({ week })` → `again.rows`
  (fit, `fresh` people, `going`) → `reachAgain({ brandId, date, contactIds })` per brand after Leo has seen brands,
  days and people; pass `contactIds` to leave out people whose title is plainly wrong (an emcee, a sponsored athlete,
  another company's founder) — and a wrong one already waiting in the brand's pool comes along with the pin
  (`passContact` takes them out). A day past its 35 doesn't refuse: the brands **wait** there and roll to the next
  sending day (Leo asked for all 23 on one Thursday that was already full — 22 waited).
- **"Add a brand" chat** (Leo, Oct 2026: "send a picture of a brand from instagram or type in a name
  and it will find the brand … and add it"). A saved Claude cloud session ("Add a brand", repo attached,
  `DASHBOARD_TOKEN` in its environment — no API spend) follows `docs/add-a-brand-chat.md`: reads the
  screenshot / name, `brandLookup`, researches the open web (site, LinkedIn page, what they sell, money,
  college / music), previews `chatAddBrand` (rules pure in `src/lib/chat-add.ts`: possible matches by
  name / aka, nearly the same name, LinkedIn page, website — the Duplicates signals; `node scripts/test-chat-add.mjs`) and applies.
  **Every brand Leo sends is a yes** once real information is found — its own website or checked LinkedIn page, and
  what it sells (Leo, Oct 18 2026: "every brand Leo sends is a yes when real info is found. Ask only when it might
  match a brand already on the dashboard"); no info → nothing added, the chat says what's missing. Brand
  `source: 'chat'`, notes say where it came from. A possible match stops the chat to ask; apply refuses it unless Leo
  says it's a different company (`notSame`; an exact name never). After adding it shows Leo the card with every fact
  and the link; a fact he corrects is fixed on that brand alone (`updateBrand({ brandId, facts })`).
  **Facts: Leo sending it is the review** (Oct 12 2026: "my yes is the review, so skip Stock take"; Oct 18: the send is
  the yes): the preview returns `facts` = each fact as it'll be written (`factChanges` against a blank brand,
  `{ label, value }`), and apply (with the preview's `expect`; other facts are refused) writes them onto the
  brand it makes in the same transaction (+ `researchedAt`; `factsWritten`). Never onto a brand that was already there — those still go to `researchStage`. It can't
  sign in to SponsorUnited or LinkedIn — the LinkedIn fill and SU sweep pick the brand up from there.
- **"Find brands" chat** (Leo, Nov 18 2026: "we've reached out to a lot of big brands but now I want to go more in depth on
  different categories … make a chat that can search up whatever I give it and then it'll add brands into the command
  center. On the next LinkedIn run it will fill them and then it'll score them"; his picks: **show the list, he says which
  to add**; people — **add them, show him after**; outreach — **Zach's LinkedIn invites**; big-tobacco brands **included**).
  A saved Claude cloud session ("Find brands", repo attached, the dashboard token as the environment's network secret — no
  API spend) follows `docs/find-brands-chat.md`: a topic ("the 20 biggest nicotine pouch companies in the US") → open-web
  search for real numbers → every name through `brandLookup` → a numbered list (owner, size, on the dashboard or new,
  where the numbers stop, which are giants) → **waits for "all" or the numbers** → each picked new brand through the Add a
  brand chat's own path (`chatAddBrand` preview → apply; source `chat`, so +5 Brand Fit, Recently added, and the LinkedIn
  fill's `mine` reads it next whatever its score). No new handler: the rules are the Add a brand chat's, the pick is Leo's
  yes. A product line of a brand already there (Geek Bar's G-Pulse) is never a second brand. Only on his word: **people**
  (`importContacts({ rows, source: 'research' })` — LinkedIn links only as a search result showed them, never built; buyer
  titles go in the LinkedIn queue) and **a day** (`planAddBrands` preview → his yes; a giant only with `allowGiants`).
  First topic, Nov 18: nicotine pouches — 13 of the 20 were already on the roster.
- **Taking people off a brand for good** (Leo, Nov 18 2026: the pouch brand Rogue had seven people from Rogue Fitness,
  another company, on it — "remove them"; until then a person only left a brand by a merge, a move or the LinkedIn
  clean-up). `removePeople({ brandId, contactIds })` previews (writes nothing): who would go and how each stands (in the
  queue / note drafted / next in line / left out / not in the queue), who **stays and why**, ids that aren't at the brand,
  and `expect`. Rules pure in `src/lib/remove-people.ts` — never someone who said they don't want to continue (the no
  stays on file), anyone written to (an invite, an accept logged without a date, a DM, a reply, a hand email, a
  withdrawn invite), a call, an email that went out or came in (`emailIsHistory` — a draft that never went out keeps
  nobody and goes with the person, `emailDrafts` in the preview), an Instantly hand-over, or Elizabeth's list. `confirm` + the preview's
  `expect` removes exactly those people (their queue rows and drafts go with them) in one transaction that checks once
  more that nobody was written to since; another list, no stamp or a change since → `stale`, shown again. Setting
  `peopleRemovedLast` keeps the last removal for `undoRemovePeople` (preview names who comes back; someone saved again
  since under the same profile, or who has said stop since, isn't made twice; their place in the queue comes back, drafts
  are rewritten from the templates). Both are ClaudeActions. No button: Claude runs it with
  `node scripts/cc.mjs removePeople @file.json` — **always show Leo the preview's names before confirming** (rule 6).
  Tests: `node scripts/test-remove-people.mjs`, `E2E_DATABASE_URL=$(bash scripts/e2e-postgres.sh) node scripts/test-remove-people-e2e.js`.
- **One brand per parent company** (Leo, Oct 8 2026: "make all of the brands under Diageo one big brand on the site and
  move all of the contacts there"): `combineParent({ parent })` previews (writes nothing) every brand `parentOf` puts under
  that parent in `src/lib/parents.ts` → one brand named for the company (the one on the roster, else a new one: the
  brands' most common category, established, LinkedIn page from Setting `liParentPages`). Apply (`confirm` + the
  preview's `expect`, else `stale`) moves contacts, targets, deals, shows, documents, activations, board visits,
  requests, ops mail and Discover rows in one transaction; the company's aka gets every name and spelling of the brands
  that went in plus every brand parents.ts lists for it (so a capture, paste or the research list under "Ketel One"
  finds Diageo), and **nothing that describes one label** (about, products, website, its LinkedIn page, headcount,
  facts) lands on the company — unlike `mergeBrands`. **The same person under two of them is merged** (Leo: "merge if two
  people appear" — `planSamePeople`/`applySamePerson`, below). Named, never fixed by itself: an aka that's another company
  (Crown Royal's coffee-shop page), LinkedIn pages not kept. Refuses a show / partner /
  board code on two of them. Past the company's number (10, or Leo's Work number) the people waiting become next in
  line (`shelvedHow: 'cap'`), never anyone in today's list. Undo `undoCombineParent` (Setting `parentCombineLast`):
  same ids, everything still on the company goes back; the company is deleted only if it was made by the combine and
  nothing new landed on it. A parent company has no parent itself (`parentCompanyOf` → `parentOf` null), so a
  combined Diageo never refuses people on its own labels as "sister brands". No button: Claude runs it with
  `node scripts/cc.mjs combineParent '{"parent":"Diageo"}'`. `E2E_DATABASE_URL=$(bash scripts/e2e-postgres.sh) node scripts/test-combine-e2e.js`.
  Done for **Diageo** Oct 8 2026 (13 brands, 36 people; Setting `parentCombineLast` holds its Undo).
- **The same person twice at one brand** (Leo, Oct 8 2026: "merge if two people appear"; rules pure in
  `src/lib/same-person.ts`, `node scripts/test-same-person.mjs`): same LinkedIn profile, the same full name (2+ words), or
  the same personal email with names that agree ("R. Zalis" / "Rachel Zalis") — never when both rows have different
  emails, never through a **shared inbox** (partnerships@, info@… `isRoleInbox`), never a pair Leo marked **Not the same
  person** (`notSamePerson({ ids, undo })`, Setting `peopleNotSame`); a different LinkedIn link alone never separates them
  (Ari Anderman changed his). The row whose outreach got furthest stays (`targetRank` / `targetBeats`: replied >
  **declined** > accepted > sent > dead > withdrawn > passed > drafted > queued — a "no" is never replaced by a waiting copy,
  a live invite beats a copy gone cold by email, and a pass vs a queued copy goes to the later of the two; then the one
  with a LinkedIn link, then the newest); it takes what it's missing (email, phone, city, links, SponsorUnited id) and
  notes everything that didn't fit (another title, name, link, phone, city, id). Two outreach rows become one: the
  further stays and takes the other's missing fields (invite date, DM, call, Leo's note — notes joined; never its
  Zach's-list "Not needed", `handSkippedAt`) plus its drafts
  (dated just before its own, so its own stay newest), emails and history. Brand page: "X is on file twice — Merge…"
  (`getBrand.samePeople`, `#b-same`, `openSamePeople`) → each person with a tick, what stays / goes (name, title, email,
  link, status) / takes, **Not the same person** (two rows) or **someone else** on one row of three+ (`one`) → Merge
  ticked (`mergePeople({ brandId, confirm, expect, only })`, stale-checked), "Merged … — Undo" for a day, shown even
  while others still wait (`undoMergePeople({ brandId })` = that brand's newest merge; Setting `peopleMergeLog`, the
  last 50 merges, advisory-locked; same ids back; **a field edited since the merge stays**, named in the preview as
  `staysAsIs`; `undoCheck` refuses a kept row that's gone or a copy already back). combineParent runs the same merge
  after its move (its `expect` covers who'd be merged) and its Undo puts them back first — and every later Merge… on
  the company that touched rows the combine moved (those log entries go with it).
- **Brands → New from LinkedIn** (chip after All; `listBrands({ category: 'new' })`, count from
  `categoryReach.newFromLinkedIn`): brands the LinkedIn run added itself (`source` linkedin-discover /
  research) in the last 14 days that nobody has looked at. Tick → **Keep** (off the list, nothing
  changes), **Archive…** (named first; same as Archive: passedAt + queued people shelved, one
  transaction) or re-file with the usual bar — each leaves the list (`reviewNewBrands`; looked-at ids in
  Setting `newBrandsReviewed`). **Brands → Duplicates** (`findDuplicates`, rules in
  `src/lib/duplicates.ts`, `node scripts/test-duplicates.mjs`): the same name / also-known-as, **nearly
  the same name** (Oct 20 2026, after the LinkedIn fill read "Cazcanes" and "Cazcanes Tequila" as two brands: `coreName`
  takes the words that say what it sells off the end, one at a time — Tequila, Brewing Co., Energy Drinks… (`coreNames`,
  3+ letters on the key, spaces ignored) — and one of those must be another brand's own name, never its aka and never
  another core, so Ghost Energy / Ghost Tequila and Garage Beer (aka Garage) / Garage Clothing don't pair; "Nearly the
  same name"), LinkedIn
  page or website — never an email domain (parent companies share one; Leo's call), and a website 4+
  brands share or a platform link (linktr.ee, Instagram…) is no signal. Suggestions only: Merge runs the
  brand page's `mergeBrands` preview + confirm (the keeper now takes the merged brand's names as
  also-known-as); **Not duplicates** is remembered per pair (Setting `dupNotSame`).
- **Sign-in** (`src/lib/auth.ts`): founding list = `ALLOWED_EMAILS` in Vercel (can manage Operations → Team) +
  the `AllowedEmail` table (added on Team). A turned-away sign-in is kept (Setting `signInDenied`, last 20) and listed
  on Team under "Tried to sign in" with **Add** (founding members only); `/signin` says what went wrong by error code
  (Oct 8 2026 — every error used to read "doesn't have access"): AccessDenied names the address Google gave
  (`?email=`; a Workspace alias signs in as its main address), OAuthCallback/OAuthSignin/Callback = Google didn't
  finish (try again, or the sboyagency.com Google admin blocks the app), Unavailable = the list couldn't be read.
- **Keys for other tools** (Leo, Nov 13 2026: "give me the backend for the command center so people can add things to
  it"; his picks: a key for another tool, anything on the site; `docs/api.md`). Operations → Team → **Keys for other
  tools** (founding members only; `teamKeysHtml`, `TEAM_KEY` / `TEAM_GUIDE` in app.html): name it → **Create key** →
  the key (`sbk_` + 43 characters) is on screen once (Copy key / Copy instructions / Done; gone on leaving Team, never
  in browser storage) — only its SHA-256 is kept (Setting `apiKeys`). Whoever holds it calls `/api/data` with
  `Authorization: Bearer sbk_…`: middleware lets a key-**shaped** request through on that path only
  (`src/lib/api-key-shape.ts`, no imports — the Edge runtime can't read the database), and POST checks it
  (`findKey(await readKeys(prisma), bearer)` → 401) before anything runs, then `keyBlocked(fn)` → 403. A key acts under
  its name (`__user` = the name, `__key`; `by` on notes, stages…), every change it makes is listed under it on Team
  (Setting `apiKeyLog`, last 40 a key, worded by `actionText`; reads, previews and a createBrand that found the brand
  already there aren't changes; never a ClaudeAction) and "last used" moves at most every 5 min on reads
  (`noteKeyUse`, advisory-locked `updateKeys`). **Revoke** = refused from the next call; listed 90 days. **Never with a
  key** (by name and by shape, so a new `send…` / `disconnect…` / `…Attendee…` / `…ApiKey…` handler is closed from day
  one; the test holds the exact list against every handler): Team and keys (`createApiKey` / `revokeApiKey` also need
  a signed-in founding member — not Claude's token either), Show Board access approval, the LinkedIn account lock,
  Google disconnects, every send, the ops mailbox, attendee records and door PINs (rule 9; totals stay open). Paid AI
  is off site-wide (`NO_PAID_APIS`). `whoAmI` = who's calling (key / token / sign-in); `apiGuide` = the instructions
  (`src/lib/api-guide.ts`, lists read from the code, `GUIDE_FNS`) + every function a key may call. /api/data now
  dispatches own handlers only (`toString` = Unknown function). `DASHBOARD_TOKEN` is separate and unchanged. Tests:
  `node scripts/test-api-keys.mjs`, `NODE_PATH=$(npm root -g) node scripts/test-api-keys.js` (page),
  `E2E_DATABASE_URL=$(bash scripts/e2e-postgres.sh) node scripts/test-api-keys-e2e.js` (real middleware, sessions, keys).
- **Claude's token by a paste box** (Leo, Nov 16 2026, after `DASHBOARD_TOKEN` changed in Vercel and every chat on the
  Default environment was refused: "can u set it up so i only have to paste the key"). `/api/data` takes the dashboard
  token as `Authorization: Bearer …` **or in its own header `X-Dashboard-Token`** (`DASH_HEADER` / `dashTokenOk` in
  `src/lib/api-key-shape.ts`; middleware on `/api/data` only, then POST → `__user` 'CLI'; a key-shaped bearer beside it
  is still checked as a key; same 24-character floor). So a Claude cloud environment can hold the key as a saved network
  secret (the paste box a chat opens: host `sb-digitaldashboard.vercel.app`, header `X-Dashboard-Token`) and its proxy
  adds it to every request. Leo pasted it on **Default** that day (saved under `X-Dashboard-Token`; the Project
  environment holds it under `Authorization`). **Once a key is saved for the host, the proxy drops the request's own
  `Authorization`** whatever header the key is under (a made-up bearer sent from Default never arrived), so the
  `REPORT_TOKEN` bearer of the daily brand hunt and the LinkedIn run check stopped reaching the site from there —
  `/api/reports/linkedin` and `/api/discover-ingest` therefore **take the dashboard token too** (`dashAllowed`: its
  header or as the bearer; it can do far more through `/api/data`, so nothing widens; `REPORT_TOKEN` still works where
  it arrives). The proxy only sees requests that go through
  it, so `scripts/cc.mjs` (re-runs itself) and the chat-log hook's sender (`sendEnv`) set `NODE_USE_ENV_PROXY=1` when
  `HTTPS_PROXY` is set (Node 22.21+; nothing changes on Leo's Mac); `cc.mjs` no longer needs the variable in such a
  session and says "turned the token away" instead of "HTTP 405" when the gate refuses it. A stale `DASHBOARD_TOKEN`
  variable beside the saved key is harmless. Tests: `node scripts/test-api-keys.mjs`, `node scripts/test-chat-log-hook.mjs`,
  `test-api-keys-e2e.js` (9, 10).
- **+ Add brand → Person** (Leo, Oct 12 2026: "sometimes we want to send the show board to individual people"):
  the Add box has a Brand / Person switch (`nbSetKind`, `NB_KIND`). A person = `Brand.kind = 'person'`
  (`createBrand({ kind: 'person', name, email, phone })` → `addPerson` in route.ts): archived + do-not-email from
  birth (so every outreach path skips them), no category, board code minted, email / phone on a Contact (no
  Target); a name already on file is refused. Left out of `listBrands`, `categoryReach` and Coverage (`categoryCoverage`); found by search and
  on Show Board → In talks ("· person"). Their page (`.b-person` on `#brand-body`) leads with Show Board access
  open; Schedule / Brand Fit / outreach buttons hidden. **This is a person…** / **It's a brand, not a person** on
  the brand page = `setBrandKind` (preview, then `confirm`; to person also archives, shelves queued people,
  do-not-email; back only drops the mark). `node scripts/test-add-person.js` (page),
  `E2E_DATABASE_URL=$(bash scripts/e2e-postgres.sh) node scripts/test-person-e2e.js`.
- `src/app/api/data/route.ts` — every server function. Add a handler = add a key to `handlers`. Arguments named
  `__…` are the server's own (`__user`, `__roster`) and never taken from a request; replies carry `Server-Timing`.
- `src/app/api/ingest/route.ts` + `scripts/sponsorunited-capture.user.js` — SponsorUnited contact
  capture (INGEST_TOKEN-gated, CORS-open). **Two different caps, don't confuse them:**
  `CONTACT_CAP_PER_BRAND = 25` (ingest + `importContacts`) is how many people we keep *on file* per
  brand — under 25 a brand imports whole, at 25 it stops taking new rows; best titles first, nothing
  existing is removed. `TARGET_CAP_PER_BRAND = 4` is how many we keep *in the queue* per brand — **10 at a big
  company** (Leo, Oct 7 2026: "for bigger brands we should expand the limit to 10 a day"; `isBigBrand` = 500+ on
  LinkedIn measured, owned by a parent in parents.ts, or that parent itself (`isParentCompany`) — an established
  tier alone no longer counts (Oct 12 2026); shared by both routes in `src/lib/brand-work.ts`;
  `BIG_BRAND_WORK` in brand-size.ts; the limit itself is now each brand's own number (`workCount`), not at least 4; a cold big brand opens with 10 (`recommendWorkPeople`), its contacts label needs
  10 (`workNeed({ big })`), the brand page's Work menu goes 1–4, 6, 8, 10). People past the limit are **next in line**,
  not shelved (Leo: "people should only be shelved if they're actually shelved"): `Target.shelvedHow = 'cap'` (set by
  `reconcileBrandTargets` in /api/data and /api/ingest) reads "next in line" / **Queue now** on the brand page and comes
  back by itself when a spot opens; `shelvedHow` null = set aside on purpose (Shelve, Archive) — "shelved",
  never revived alone. `markCapShelved({ preview, before })` labelled the rows shelved before this existed.
  `importContacts({ rows, source: 'research' })` = people Claude found on the open web (each row's `notes` says where). The sweep's
  worklist (`action:'list'`, scope `thin`, emptiest brand first) is every brand under the contact
  cap — it used to be brands with zero contacts, which permanently skipped any brand whose first
  capture found one or two people. Old userscripts sending scope `missing` get `thin` too. A brand
  whose last visit added nobody **rests 14 days** (Setting `suSweepLog`, `isResting` in
  `src/lib/su-match.ts`) so emptiest-first doesn't reopen the same stalled brands every run; the
  script expands the contacts list (scroll / "load more") before reading it. Profile lookup
  (`needProfile` → `matched`, and the Brands → Find search) reads only profile links that appear
  after typing into their search (the dashboard's own cards are not results), first line = name,
  Property results dropped; `node scripts/test-capture.js` covers it. Proposals from script ≤4.1
  have no `v` and stay hidden (`PROPOSAL_VERSION`). Lookup calls must send `reader: 2`
  (`LOOKUP_READER`, script ≥4.4); older copies get a 426 "out of date — Check for userscript
  updates". The SB menu shows the version (`SCRIPT_VERSION`, keep = `@version`). The review list (**Brands → Clarify**, its own tab,
  deep link `#clarify`; "Which SponsorUnited page is theirs?") only shows brands with something to pick: a search
  with no results answers `none` and parks nothing; only pages whose name could be the brand are kept or offered
  (`resemblesBrand`, su-match.ts — at intake and in `suMatchQueue`), and a page saved on another brand is never
  offered (Oct 2026: the lookup parked SponsorUnited's own tiles for every brand, and Use this put Halfday on Notion). **None of these** remembers the pages turned down per brand (Setting
  `suRejected`, `candidatesToOffer`) so a later lookup can't offer them again;
  `node scripts/test-su-match.mjs`.
- `scripts/linkedin-capture.user.js` — **LinkedIn People capture** (second Tampermonkey script, same
  INGEST_TOKEN, kept in GM storage; requests go via `GM_xmlhttpRequest` because LinkedIn's CSP blocks
  page fetches). Leo's calls (Sep 2026): **Leo's LinkedIn account, never Zach's** (Zach's sends the
  connection requests; Zach's browser has only `linkedin-log.user.js` — Leo: "get rid of everything but
  the logging people on Zach's LinkedIn"); buyer titles only, **inside the same 25 cap**; no emails — people go to the
  LinkedIn queue (`source: 'linkedin'`, target created, `reconcileBrandTargets` applies).
  **Who's a buyer** (`isBuyer`, li-capture.ts; stricter since Oct 2026 after the Sep 30 run let in ~1 in 6
  wrong people): never students / new grads / a headline that's only a school, store staff, a firm or
  board seat (ventures, capital, growth equity, board member — `OUTSIDE_FIRM`), investors / advisers /
  partners / consultants unless the title also says founder/CEO or names the brand (`OUTSIDE_SOFT` —
  "Founder, CEO, Advisor, Investor" is the founder), HR's "people partners", campus recruiting,
  wholesale, creators (`STUDENT`/`STORE`/`OTHER_JOB`), nor "CEO of <another company>" on the brand's page
  (`leaderElsewhere`, given the brand's + parent's names). A brand with a parent never takes someone
  whose current title names a **sister brand** (`siblingNamed`, parents.ts — `brands` + `others` lists;
  "Bacardi"/"Campari" = the company, never held against a sister; "ex-…" ignored). **Clean-up**
  (top of Outreach → People, `liCleanup` preview → apply, `liCleanupUndo`; Setting `liCleanupLast`):
  saved LinkedIn people at brands in play that these rules now leave out (`whyLeaveOut`), grouped by
  why, all ticked; **never anyone written to** (invited/emailed/DM'd — counted as kept); plus roster
  brands that sell sponsorships (`looksLikeSeller`: league / association / sports management…, or a
  Spectator Sports discovery note) offered for Archive. Apply = only ticked ids a fresh preview still
  lists, one transaction, freed slots reconciled; Undo recreates them.
  **By hand:** on a company's People tab the SB pill scrolls the whole list (≤150 people,
  human-paced), then opens the tab's "marketing" and "partnerships" views itself (`HAND_PASSES`; state
  in sessionStorage `sbLiHand`, picked up on each load by `handHere`; a `?keywords=` view Leo opened is
  read alone), merges them (one row per profile) and posts one `action:'liPreview'` (nothing saved; verdicts add/full/dupe/elsewhere/
  notBuyer), then `liCapture` on "Add". Brand match: `brandId` → typed name → saved
  `Brand.linkedinUrl` slug → page name/aka. A brand the dashboard lacks can be **added from the
  panel** ("Add … as a new brand" → `createIfMissing`; category guessed from name + page name +
  LinkedIn industry via `src/lib/category-hints.ts`). The page is saved fill-if-empty unless
  another brand has it.
  **By itself** (Leo asked for it after the one-click version worked, knowing LinkedIn restricts
  script-like browsing): pill → "Fill brands by itself" (also in the Tampermonkey menu). Worklist
  `liList`: brands under 25, not archived/do-not-email, not resting; **first the brands the
  Schedule has on its coming days that are short on people** (plan pins from the last week +
  Setting `outreachShownDays`, written by `getOutreachPlan`; short = reachable < `workNeed`, the
  same rule as the Schedule's labels; soonest day first; `src/lib/planned-first.ts`,
  `node scripts/test-planned-first.mjs`; the Schedule's contacts check links "Start the LinkedIn
  fill ↗ — it does these first"), then **Leo's own picks, whatever their score** (Leo, Oct 20 2026, on OluKai — Brand Fit
  37, nobody on file: "why are there no contacts for it"; items `mine`: `list` = put on his Week plan list by hand,
  Setting `weekBank.hand`; `added` = he added it himself, source chat / site, `addedByLeo`) — past the Brand Fit floor and
  the very-big skip (`bigOk`), never one confirmed not sold in the US or closed; best fit first; `liList.mine`, the Fill
  schedule's "N you added yourself … go next" and "You added it" / "On your Week plan list"), then any name Leo asked for
  (`RESEARCH_EXTRA`), then **every brand by Brand Fit,
  highest first** (Leo, Oct 19 2026: "i want to be as efficient and have the highest rated brands … ran first then the
  lower ones after"; `byFit` in `src/lib/fill-schedule.ts`, `node scripts/test-fill-schedule.mjs`; `liList.fitFirst`,
  script ≥1.39 says "Best Brand Fit first" in the setup panel, the run's progress and `whyItem` — "Brand Fit 83 — …").
  It replaced the old groups — no buyer on file first (`noBuyerFirst`, coverage.ts, now unused by the fill), mid-size
  first, re-reads first, the focus word first — which now only **break a tie** in score, in this order: a re-read, a
  saved LinkedIn page, the focus word (`focusTerms` — "electrolyte" expands to the hydration shelf by name), mid-size →
  not measured → small → big, no buyer yet (items carry `noBuyer`), fewest on file, the name. Then research-list names
  (not on the roster, no score), then brands already reached out to, then held giants, each best fit first. Size
  (`src/lib/brand-size.ts`, `node scripts/test-brand-size.mjs`) =
  `Brand.liMembers` (the People tab's "N associated members", saved by every fill read and hand scan of the
  brand's own page, never a parent's; small < 20, target 20–499, big 500+), else a known parent → big, else
  tier (growth target / emerging small; established is a guess → unknown since Oct 12 2026, so it's measured
  sooner), else unknown. `liList` items carry `size` +
  `members`; the setup panel shows the counts, `whyItem` names the size. Per brand:
  no page → LinkedIn company search → `liMatched` (`decideCompanyMatch`: exact name/aka **in an industry
  that fits the category** — Native the deodorant had a home-care agency's page — most followers wins,
  so it's never just the first result; or a near miss only in the top 3 with a fitting industry; else
  "unclear" → skipped and put on Leo's list, below), then the
  People tab, then its "marketing" and "partnerships" views — **always** (Leo, Oct 2026: "make sure all
  partnerships/marketing people are accounted for"; a stalled scroll looks like the end), skipped only when the
  whole list showed nobody or the brand is full; `seen` counts each person once across views. **Big companies** (the tab's
  "N associated members" ≥ `BIG_COMPANY` = 100): not read whole — Leo, Sep 30, after the 1.17–1.19 skip lost
  Bang, Tito's, Bacardi and Nike — but searched: `BIG_PASSES` partnerships / sponsorship / brand manager
  (+ marketing only if those found < 3), a `SHORT_READ` of each; old "too big" marks don't rest
  (`isTooBig` → due). **Parent companies** (`src/lib/parents.ts`, `node scripts/test-li-capture.mjs`):
  brands whose people sit under a parent's page (Ketel One → Diageo, Jameson → Pernod Ricard, Fireball →
  Sazerac, Bang → Monster…; only ownership we're sure of — a wrong parent costs a search, never a wrong
  person). `liList` items carry `parent` {name, search, slug}; when a brand's own page gives nobody (no
  page, unclear, won't open, nobody readable, nobody new) the run searches the parent's People tab for the
  brand's name, once (`tryParent`/`endBrand`, mark `parentTried`); a research name with no page of its own
  but a parent becomes a brand (`liResearch` outcome `parent`, linkedinUrl null). The parent's page is found
  once (`liParent`, `decideParentPage`: exact name or aka — Monster Beverage's page is "Monster Energy" — most followed) and kept in Setting `liParentPages`;
  not found → the note names what LinkedIn showed (`shown`) and the brand stays due for the next run;
  parent reads send `viaParent` (never saved as the brand's page, no page check) and report `via`. A brand
  or research name read before this existed, with nobody added, is due again. Then `liCapture` by
  brandId, `liSwept` → Setting `liSweepLog` (`src/lib/li-sweep.ts`; any brand read by a current
  reader rests 30 days, people or not, so a restarted run doesn't redo it; notes show red on
  Outreach → People). Pace (Leo, Sep 30, on free LinkedIn — faster hits its monthly "commercial use
  limit" sooner): **100 brands/day**, 8–15 s between brands, 3–6 s between a brand's pages (Leo, Sep 30: "why are the
  steps so long"; a brand skipped as too big moves on after 3–6 s), shorter scroll pauses; then waits for 9am next day. One tab owns the run (sessionStorage id). **Clicks, keys and
  scrolling never pause it** (Leo: "it keeps stopping every time I click") — only its **Pause** button
  (`pauseByHand`) does; they're noted (`sbLiHuman`, per tab), and if Leo has taken the window to a page
  the run didn't open (`navPath` ≠ here) and used it in the last minute, the run waits
  (`leoIsElsewhere`), then goes back; a read whose page changed under it is dropped and redone
  (`readPath`). A login wall, check or "commercial use limit" pauses it before any save. The panel says
  why the current brand is next (`whyItem`: on the Schedule for <day> and short on people — Schedule
  brands go first, which is why Native came before the electrolyte brands — research list, focus word,
  emptiest), and the end of a run lists every brand and what happened ("What it did").
  **Finding a roster brand's page** (Leo, Oct 12 2026, after Arizona Beverages / Crodino / Ultra Pouches landed on his
  list; script 1.37): an empty company search is loaded once more before the run believes it (`searchLooksEmpty`; 30 s
  to draw while the window is hidden, `searchWait`); the second search is the aka, else `alsoSearch` from `liList` =
  `secondSearchName` (stock.ts: a spelling the lanes' known names have for it — "AriZona" for Arizona Beverages — else
  the name without "Skincare" / "Energy" / "Nutrition"…); `liMatched` also matches those known spellings
  (`knownSpellings`); one exact name whose own line says what the brand sells counts even in an industry that doesn't
  fit (`descriptionFits`, `PRODUCT_WORDS` in li-capture.ts — "in a pouch"). Crodino is under Campari Group. To send a
  brand back to the fill (forget "None of these" and its month's rest): `node scripts/cc.mjs liPageRetry '{"brandId":"…"}'`.
  **Which LinkedIn page is theirs?** (`src/lib/li-review.ts`, Setting `liPageReview`; top of Outreach →
  People): brands the search wasn't sure of (unclear / none, with the top results, the fitting one
  first) and brands whose **saved page is another company's** — the run sends `checkPage` +
  `companyIndustry` with every read, and `liCapture` saves nobody when the page's industry doesn't fit
  (`pageLooksWrong`), then the run searches again with `recheck` (never swaps a saved page itself).
  Leo picks a result, pastes a link, or "None of these" (`liPagePick` / `liPageNone`; Setting
  `liPageConfirmed` = slug the check never questions, or "none" = don't look again; a wrong saved
  page goes on None, named in the confirm). A pick clears the brand's rest so the next run reads it.
  **None sticks** (Leo, Oct 2026: "it should not be revisited on linkedin in a run"): `liList` leaves it out, or —
  with a parent — sends it with `noPage` and the script (≥1.29) goes straight to the parent's page, never its own
  name; a run that fetched its list before the mark gets `liMatched` → `markedNone` (nothing back on the list, no
  second-name search).
  **One writer at a time** (Oct 18 2026 — answered brands came back: each answer read the whole list, cleared one brand
  and wrote it all back, so two clicks close together undid each other): every change to `liPageReview` /
  `liPageConfirmed` goes through `updateReviewState` (li-review.ts, advisory lock, both read fresh), the fill's findings
  through `putOnReview` (never a brand marked none); `answered` / `openReview` drop leftovers on every read (People list,
  coverage, recap count, report) and prune them on the next write. The card goes the moment it's saved.
  **Leo's LinkedIn only** (his call, Sep 30): every call carries `me` (from LinkedIn's own
  `/voyager/api/me`, csrf = JSESSIONID, cached 30 min per tab; else the nav photo's alt); ingest
  claims the first account into Setting `liOwner` and answers 403 `notOwner` to any other on the fill /
  capture actions (not Zach's `liPerson*`); not knowing never blocks. Outreach → People names it, with
  "Wrong account? Reset" (`liOwnerReset`). **What it did**: the run card's "See everything it did" →
  `liRunDetail` (the run's brands, the contacts saved at each during the run, brands it made) with Copy.
  **Finding new brands** (Leo, Sep 2026: straight into the dashboard, not Discover review): the
  run's setup has "Add brands LinkedIn shows as similar" (lookalike rail — "Pages people also
  viewed" etc. — read **only when the People tab shows it**; the extra company-home stop is gone) and "Search LinkedIn
  for new brands" words (company search, up to 3 result pages each, before the first brand).
  `liDiscover` judges each (`judgeDiscovery`: **5K+ followers**, consumer industry via
  `categoryFromIndustry`, wholesale/agency/software out, leagues / teams / sports agencies out — they
  sell sponsorships (MLB's lookalikes were NFL, NBA, NHL); names lose ", Inc." / "Co." / ".com"
  (`cleanBrandName`; name keys treat "X.com" as X); a lookalike takes the source brand's
  category when its industry fits), skips known brands (name/aka/page; a longer LinkedIn name counts, "Waterloo Sparkling Water" = Waterloo — `nearName`) and anything dismissed on
  Discover, creates the Brand (`source: 'linkedin-discover'`, provenance in notes) plus a
  DiscoveredBrand row (status added, query "LinkedIn: similar to X" / "LinkedIn search: w"), and
  stops at **50 new brands per rolling day** (`DISCOVER_CAP_PER_DAY`). New brands join the same
  run: keyword finds next in line, lookalikes at the end. Keyword search is **off by default** (Leo:
  it surfaces small pages, not the big names).
  **Research list** (on by default; Leo: "generate a list of brands to research then it can go find
  them"): the priority lanes' `known` names in `src/lib/stock.ts` (expanded Sep 2026 — Stock take's
  ideas) that aren't on the roster under any spelling (`brandKey`). `liList` with `research: true`
  puts the focus lane's names first, then focus brands, other lanes' names, the rest. Per name: a
  LinkedIn company search → `liResearch` (`decideResearchMatch`: the page's industry must fit the
  lane even for an exact name — "NOS" the telecom isn't NOS Energy; second spelling tried before
  giving up) → creates the Brand (`source: 'research'`, filed under the lane's own category, LinkedIn's spelling added to
  aka, Discover row "Research list: <lane>") and the run reads its people next; a page already on
  another brand adds the name as that brand's aka instead. Outcomes in Setting `liResearchLog`
  (`li-sweep.ts`); unclear names rest 30 days and show their note on Stock take's ideas.
  Brands Leo names that fit no lane go in `RESEARCH_EXTRA` (stock.ts: `{ name, category }`, e.g.
  Huel → wellness); `liList` puts them first of all ("Asked for by name").
  Rules + matching in `src/lib/li-capture.ts` (`node scripts/test-li-capture.mjs`); script tested by
  `scripts/test-li-script.js` (fake People/search pages, incl. a run, pause/continue, limit page).
  **Updates, tests, reports** (Leo, Sep 2026: "a way for you to update and test runs"; yes to reports
  Claude can read + a daily check that fixes and pushes): **one version in three places** — `@version`,
  `VERSION` and `LI_SCRIPT_VERSION` (`li-sweep.ts`); the script test fails if they drift, so bump all three
  on every script change. Tampermonkey pulls `@downloadURL` (raw GitHub main; the repo is public) about
  daily; li replies carry `latest` (`liVersion` asked ≤ every 6 h), so an older copy turns the pill orange
  and every panel offers "Update now ↗". **Run reports** (`src/lib/li-report.ts`, Setting `liRunReports`,
  last 10 runs, `node scripts/test-li-report.mjs`): `liRun` start/pause/resume/finish + every item's
  `liSwept` (with `run`; research names too, brandId null); a page the reader gets wrong
  (`readingProblem`: people on screen but none read, every title blank/the same, badges in names) sends
  `problem` + a card `sample` (≤3 per run). Shown on Outreach → People ("Last LinkedIn run");
  read-only for Claude at `GET /api/reports/linkedin` (Bearer `REPORT_TOKEN`, no contacts; `coverage` =
  the Every-brand-a-buyer counts, numbers only). **Full chain**:
  `scripts/test-li-e2e.js` — the real script → real `/api/ingest` (`next dev`) → a throwaway local
  Postgres, fake LinkedIn (`E2E_DATABASE_URL=$(bash scripts/e2e-postgres.sh) NODE_PATH=$(npm root -g) node
  scripts/test-li-e2e.js`; refuses any non-local database — it wipes it). GitHub Actions **LinkedIn tool**
  (`.github/workflows/linkedin-tool.yml`) runs types + all four on every push touching the tool. A daily
  Routine ("LinkedIn run check", 7:58 New York) wakes the cloud session "LinkedIn run check (daily)" —
  it has the repo attached; a session a routine makes fresh has no repo and can't push — which reads
  the reports and fixes/pushes LinkedIn-tool bugs only; needs `REPORT_TOKEN` +
  `sb-digitaldashboard.vercel.app` allowed in the cloud environment.
  **Script 1.38 — every brand through Sales Navigator, read again only when something went wrong** (Leo, Oct 14 2026:
  "make sure that each brand goes to the sales navigator and if a brand capture does not get all the people or … times
  out … make sure that it runs again and make sure that brands that have already been run don't run again unless there's
  an issue with the people that they got"). With the switch on (default) every brand ends in Sales Navigator: an empty
  People tab too, a big company, and a brand read under its parent (the parent's company id, keywords `"<brand>"` —
  `snUrl(…, brandKw)`, saved `viaParent`, via "Sales Navigator via <parent>"). **Nothing falls back to the People tab's
  views**: no company id → its page once more (`sn-id` phase) → issue `snNoId`; a results page that doesn't load / leaves
  the search → loaded once more (`snTrouble`) → `snNoLoad` / `snLeft`; another company's people → `snOtherCompany`; a page
  drawing fewer cards than Sales Navigator's own count says (`snTotal`, "28 results"; cards counted once each,
  `snRead().cards`) → loaded once more, then the rest is read and the brand is `partial`; a page that won't open → `noOpen`;
  the dashboard not saving → `save`. A brand whose own read went wrong still gets its parent's read (`brandIssue` →
  `tryParent`, which carries `issue` / `partial` / `problem` along). **One read per brand per run** (script 1.40; Leo, Oct 20 2026:
  "i think there are repeats can we make sure that does not happen" — 1.38 put a brand with an issue at the end of the
  same run for a second try, 16 of a 92-brand run): a brand with an issue waits for the next run, where it goes first, and
  `runFill` passes over any item whose brand an earlier item read (`readThisRun` / `passOver`, keyed by brandId, else the
  name) — a brand listed twice, a research name whose page is a roster brand already read; a research name whose page is
  a roster brand further down the run is passed over so that brand's own item reads it with its own settings; a pass-over
  after a loaded search waits like a page step and counts toward the day's 100; a second try a 1.38 or 1.39 copy queued in a live
  run is dropped before the day's pause (`dropSecondTries`). Its liSwept carries `issue` / `issueNote` / `done` / `shown` /
  `read` / `again` (always false from 1.40) / `key` / `snOn`; it waits in the run's `outbox` until the dashboard has it (`flushOutbox` at the top of `runFill`; down past the
  retries → pause, Continue sends it). A page 2 Sales Navigator doesn't have (it drops the number) ends that search
  (`snNextOrDone`); paging follows Sales Navigator's count when it shows one; "LinkedIn Member"-only pages aren't misreads. An account without Sales
  Navigator **pauses** the run (`snNoAccount`). The People tab's views (PASSES, BIG_PASSES) are only for a run with the
  switch off (test-li-script.js's suite). **The dashboard decides re-reads** (`src/lib/li-sweep.ts`): `sweptOutcome` turns
  a liSwept into the mark (`clean` = done with no issue; a misread page = issue `reading`; older copies: a Sales Navigator
  read is clean, `snMissed` an issue) and `liDue` decides: **clean → never by itself** (kept for good in `liSweepLog`;
  `liPageRetry` / `liPagePick` are the ways back, through the same lock — `updateLiLog`); **issue → back on the next run**
  (in its Brand Fit place since Oct 19 2026 — it used to go first; the Brand Fit floor still applies), for `LI_RETRY_MAX` = 3 runs (`tries`
  count runs — `nextTries`, the same run posting twice is one), then it waits a month ("stuck" on the report) — a brand with
  a parent too; no clear page / a People-tab-only read → the old month. A run with Sales Navigator off never clears a
  Sales Navigator issue (`nextMark`, `snOff`) and leaves it a month (`dueOf` in li-list-db) — a run with it on reads it first.
  The visit's save failing on the dashboard answers 500, so the run keeps the mark and pauses. Legacy marks (`markOutcome`):
  `sn` → clean; a People-tab read since Sales Navigator shipped (incl. a failed `snRetried`, which gets one more try) →
  issue `noSalesNav` (not a page problem — `PAGE_NOTE`); older reads that found people → clean. `markLiSwept` is
  advisory-locked. A very-big skip's headcount is kept only when its page passes the page check (else the page goes on
  Leo's list, `why: 'wrong'`). List items carry
  `retry`, `issue`, `issueText`, `tries`, `bigOk`; the reply `retry`, `stuck`, `skipBig`. **Skip very big brands mid-run**:
  the People tab's count ≥ `VERY_BIG` (1,500) with the switch on (`job.skipBig`) and `item.bigOk === false` → skipped, liSwept
  `skipped: 'veryBig'` + members (saved, so the next list leaves it out; the mark is never clean); `bigOk` = the Schedule's,
  asked-for, OK'd giants, conglomerates. **Similar pages → Discover** (Leo's pick): liDiscover `lookalike` writes
  DiscoveredBrand rows (status `new`, query "LinkedIn: similar to X", graded on Discover; one row per company — a waiting
  one isn't added twice; the 50-a-day cap counts those rows) and never a brand; the run never reads them (`created` is
  empty; keyword searches still make brands). `judgeDiscovery` also refuses `DISCOVER_NOT` industries (health care,
  hospitals, mental health, pharma, software, computers and electronics, textile manufacturing, groceries, hospitality,
  education…). The lookalike cap counts every row sent in the rolling day, added or dismissed since. **Dashboard retry**: the run's calls (`runPost`) wait 5 s → 1 min (`DASH_RETRY_MS`, ~4 min) on a dropped
  connection, a timeout or a 5xx before the run pauses. Run reports: brand events dedupe by `key`, carry `issue` / `again` /
  `review`; runs count `review` and `issues` (brands whose last try went wrong — `issueBy`); `/api/reports/linkedin` lists
  `issues` (brand, issue, tries, stuck / retry / back from `liDue`; stuck ones stay listed until they're back);
  `liRunDetail.toReview` = the Discover rows a run sent. Fill schedule: "Read again — <what went wrong>". Parents added
  Oct 14 (parents.ts, so their brands are giants too): Altria (NJOY), Reynolds American (Vuse, Grizzly), Kraft Heinz (MiO),
  Imperial Brands (ZONE X), Proximo (Gran Coramino), Anheuser-Busch (Estrella Jalisco, Rolling Rock). Tests:
  `test-li-capture.mjs` (liDue, sweptOutcome, nextTries, DISCOVER_NOT), `test-li-salesnav.js` (18), `test-li-script.js`,
  `test-li-e2e.js`, `test-li-report.mjs`, `test-coverage.mjs`, `test-fill-schedule.mjs`.
  **Sales Navigator** (Leo, Oct 12 2026: "build out the fill for a Sales Navigator page on my own account"; script
  1.31, still Leo's account only): with the setup panel's "Use Sales Navigator" on (default, GM `sbLiSalesNav`), a brand's
  People tab is read whole as before (headcount, page check, lookalikes — kept in the step as `look`), then **instead of**
  its marketing / partnerships views (or a big company's searches) the run opens Sales Navigator's lead search filtered
  to the brand's company id (`companyIdHere`: voyager `organization/companies?q=universalName`, else the id the page
  mentions most): `SN_SEARCHES` = function Marketing + Business Development (up to 3 pages of 25), then "partnership(s)
  OR sponsorship(s)" (up to 2). Results draw as they scroll (`snExpand` scrolls `#search-results-container`); cards are
  read by `data-anonymize` (person-name / title / company-name) with a lines fallback (`snReadCard`); a person is saved
  as `linkedin.com/in/<member id>` (the lead URL's ACw… id; `storedProfileUrl` keeps its case, `profileSlug` still
  compares case-blind) with "Title at Company", through the same `liCapture` by brandId (big company: `checkPage` on
  the first save). Mis-searches: no company id → the People tab views; results mostly at another company
  (`sameCompany`) → nobody saved from it, People tab views; one result at another company → left out; landing off the
  search (upsell / `/premium/`) → Sales Navigator off for the rest of the run (`snOff`, panel line `#sblisnline`);
  contract chooser → pause; twice failing to open → off for the run. `liSwept` carries `salesNav` (mark `sn`, via
  "Sales Navigator") and only the hidden people Sales Navigator still couldn't name, as People-tab views Zach can open.
  `liList({ salesNav: true })` brings back, **once** (`hiddenRetry`, right after the Schedule's and asked-for names),
  resting brands with no `sn` mark that were read since it shipped (`SN_SINCE`, Oct 12 2026), read on the People
  tab by a run that had it on (mark `snMissed`), or with likely hidden buyers and no Zach read; a retry still
  without it is marked `snRetried` and rests (Leo: "make sure it hits every brand that it skipped"). **Only an
  account without Sales Navigator switches it off for a run** (1.33; Leo: "i dont want the sales navigator to be
  off") — a page that doesn't load (30 s, 60 s while the window is hidden) or "No matches found" (an empty search)
  costs that brand only; a run an older copy switched off turns it back on at its next page load, and the panel has
  **Use Sales Navigator again** (`snTurnOn`). **Brand Fit floor** (1.34; Leo, Oct 12 2026: "can it only fill in the brands that
  score highly"): the setup panel's "Only brands with Brand Fit of at least [60]" (GM `sbLiMinFit`, 0 = every brand)
  → `liList({ minFit })` scores each brand with `scoreBrand` (brand-fit.ts, Leo's category priority, no accept rate)
  and leaves off brands under the floor, too small, not US, closed or Skip (`belowFit` counts them) — never the
  Schedule's brands or names Leo asked for; the list goes best fit first, floor or not (items carry `fit`, the panel
  shows it). The Sales Navigator retry (`snRetry`) only applies when the run has Sales Navigator on.
  **Mid-size first** (1.36–1.38; Leo, Oct 12 2026: "i want to target the midsized brands mainly") was replaced by best
  Brand Fit first on Oct 19 2026 (above; `midFirst` is false now — Brand Fit already gives mid-size 29 size points vs
  big 20, so mid-size still wins ties and most close calls). The floor defaults to **50** (`FIT_DEFAULT`):
  set while Brand Fit still gave big companies 30 size points vs mid-size 22 (at 60 only 14 of 49 mid-size brands
  passed, vs 100 of 207 big); since Oct 12 mid-size gets 26 and big 18 (29 and 20 since Nov 19 2026). **Very big brands skipped** (1.35, "Skip very big brands", GM `sbLiSkipBig`, on by default →
  `skipGiants`): held giants (giants.ts) and anything with **1,500+ on LinkedIn** (`VERY_BIG_LI`; Leo: "not reach out
  to any brand with over 1500 employees"), unless Leo OK'd the brand — never a conglomerate (`veryBigWhy`, the
  Schedule's rule); giant research names too (`bigSkipped`).
  **Faster**: with Sales Navigator the People tab gets a glance only (`SN_GLANCE`, 2 scrolls / 40 people — Sales
  Navigator reads the people), a brand under 50 on LinkedIn (`SN_SMALL`) gets only the marketing search, and brands
  with a saved LinkedIn page go before the ones the run has to search for (`paged`). The worklist lives in `src/lib/li-list-db.ts` (`buildLiList`, shared by liList and
  Outreach → People's **Fill schedule**, `fillSchedule`, whose defaults match the run's: floor 50, very big skipped). Unverified against the real Sales Navigator pages
  until Leo's first run — "Copy a sample for Claude" works on a Sales Navigator search. `node scripts/test-li-salesnav.js`.
  **"LinkedIn Member" cards** (out of Leo's network, name + profile hidden by LinkedIn) can't be saved, but
  **they aren't lost** (Leo, Oct 7 2026: "i dont want to miss out on people if i do it from my own account"):
  since 1.30 the script reads each hidden card's headline (`hiddenCards` / `memberCardFor`), view by view
  (`st.hidViews` / `hs.hidViews` `{q, url, heads}`, carried across `tryParent`, dropped on a wrong page); the
  fill sends them with the brand's `liSwept` (`hidden`, only when a view was read), Leo's hand scan with
  `liPreview`/`liCapture`. Scrolling and the page-ready waits count them too (`listed()`), and a page of only
  hidden cards still opens its marketing / partnerships views. Rules pure in `src/lib/li-hidden.ts`
  (`node scripts/test-li-hidden.mjs`): headlines judged like a real card (`isBuyer` with the brand's own names +
  the sister-brand check from ingest's `hiddenJudge`); a headline counts once per view at most across views
  (`summarizeHidden`); "likely" = buyer headline, or none at all in a marketing / partnerships search (`BUYER_SEARCH`
  — not a parent's tab searched for the brand's name); the link = the view with the most likely buyers (`peopleViewUrl`, always rebuilt on www.linkedin.com). Setting `liHidden` (brandId →
  `{at, by fill|hand, n, likely, titles, url, q, zachAt, zachAdded}`, advisory-locked `updateHiddenLog`): a fill
  visit replaces it (one that saw nobody hidden clears it); a hand read replaces only a finding with fewer likely
  buyers and never clears; an older script (no `hidden`) leaves it. A hand scan's preview records only when the page
  says whose it is (matchedBy `page` / `keyword`); a name still being checked in the box waits for Add. The scroll's
  people cap counts readable people only (hidden ones only keep it scrolling).
  **Read on Zach's LinkedIn** (Outreach → People, `#li-zach`, `renderLiZach`; `linkedinPeople` → `zachList` /
  `zachDone`): brands with likely buyers hidden, not read on Zach's in `ZACH_REST_DAYS` (120), not archived /
  do-not-email / full — no buyer on file first; **Open on LinkedIn ↗** per brand, **Copy for Zach** (each brand +
  link + "SB · Read people → Read this page → Add"), **Done** / **Back on the list** (`zachRead`). Zach's own
  read (`liCapture` via `log`, incl. 1.2's "Nobody new") marks it (`markZachRead`, answered as `zachMarked`) — only a
  read that made out people, all saved. Leo's own pill with nobody new but people hidden offers "Nobody new — save
  the N hidden for Zach" (the same `liCapture`, adds 0, carries `hidden`). Coverage state **zach** (All
  brands' card "Hidden from your LinkedIn · Zach reads them", `cvZachList` jumps to the list), the brand page's
  People line (`getBrand.liHidden`, `#b-lihidden`), the recap ask `zachread`, the run card's hidden line and the
  run report's `hiddenPeople` / `hiddenLikely`. A People view searched for a brand on its parent's page
  (`/company/diageo/people/?keywords=Captain Morgan`) is that brand's read (`resolveLinkedinBrand` matchedBy
  `keyword` via `isParentPage`, ahead of the page's own slug) and never saves the parent's page or headcount on
  it (`liCapture` works `viaParent` out itself). `liPagePick` / `liPageNone` forget hidden people counted on a
  page that wasn't theirs.
  Worklist in the dashboard: Outreach → People → "Under 25" (deep link `app.html#people`).
  **Fill schedule** (Leo, Oct 12 2026: "make me a schedule for the brands that run in the linkedin fills"; card `#li-sched`
  on Outreach → People, `renderFillSched`): `fillSchedule({ minFit })` = the fill's own worklist — liList's logic lives in
  `buildLiList` (`src/lib/li-list-db.ts`), shared by /api/ingest and /api/data so the schedule is exactly what the run
  reads — with the script's defaults (focus electrolyte, research list, Sales Navigator) and a Brand Fit floor (default 50,
  per browser in localStorage `sb.fillFit`; Leo sets the same in the fill's setup panel), cut into calendar days at
  `LI_PER_DAY` (today = what's left after the brands the sweep / research logs show read today; `splitFillDays`,
  `fillWhy` in `src/lib/fill-schedule.ts`). Read-only forecast. `node scripts/test-fill-schedule.mjs`,
  `test-fill-schedule-ui.js` (page), and a check in `test-li-e2e.js` (same names, same order as liList).
  **Brands with no LinkedIn page — before each run → after** (Leo, Nov 16 2026: "how many brands dont have a linkedin
  page", then "i want updates on these numbers after the linkedin fills run"; his pick: on the dashboard). The run card on
  Outreach → People (`liPagesHtml`, `#li-run-pages`, `LI_PAGE_TILES`, `.lip-` CSS) has four tiles: **No LinkedIn page
  saved** (roster brands with no `Brand.linkedinUrl`, archived ones too; "N in play" under it), **Waiting on your pick**
  (in play and on "Which LinkedIn page is theirs?", buyer or not; Pick them ↑ scrolls to it), **Next for the fill to find**
  (in play, no buyer yet — coverage state `next`; a brand is waiting or next, never both), **Nobody on file** (in play,
  nobody at all). Each reads `before → now` while the run is going (running / paused) and `before → after it` once it's
  finished, with "now N" where it moved since; "N fewer" green, more to pick amber. Counts = `pageCounts` (coverage.ts,
  pure) through `pageCountsOf` / `readPageCounts` (coverage-db.ts; the roster only, never a person). A run keeps
  `pages.before` from its `liRun` start — a run already going takes its first word's count, and the card then says "since
  <time>" — and `pages.after` from each pause and its end (`pagesWanted`, `cleanPageCounts`, `recordRun(db, ev, pages)` in
  li-report.ts: the counts are read only for those events, before the lock, and a read that fails never costs the report
  its event); `linkedinPeople.pagesNow` = now. An earlier run's line carries "no LinkedIn page 310 → 300". A brand whose
  saved page looks wrong is on Leo's list but isn't a no-page brand. On Nov 16 2026, mid-run: 300 of 938 with no page
  (271 in play: 122 waiting on Leo, 64 next for the fill, 166 with nobody on file). Tests: `node scripts/test-li-report.mjs`,
  `node scripts/test-coverage.mjs`, `NODE_PATH=$(npm root -g) node scripts/test-run-pages.js` (page), `test-li-e2e.js`.
  On a profile (`/in/<slug>/`) the pill is **Send to dashboard** (Leo, Oct 2026: "it should just be send
  this contact to dashboard"): reads name / headline / current company (the SB · Log reader), the company
  box is editable, one click → `liCapture` with `handPicked` (one row; skips the buyer-title filter, keeps
  dupe / elsewhere / the 25 cap) + `createIfMissing` → the brand's LinkedIn queue. Logs no invite — that
  stays SB · Log / Zach's list.
  Install by **paste** (Tampermonkey → + → paste over the sample; pasted under it, the sample's
  header wins and it never runs on LinkedIn — a copy without its @grant lines says "Reinstall").
  Chrome needs Tampermonkey's **Allow User Scripts** switch on. The pill shows on every LinkedIn page,
  **bottom-left** (Messaging owns bottom-right), on `<html>` with `all:initial`. Panels are built
  node by node (`h()`) — **never innerHTML**: LinkedIn allows only its own Trusted Types policy and
  it scrubs inserted HTML (stripped the panel's buttons on the first real run). Clicks are wrapped
  (`guard`) so a failure shows a message, never nothing. **Top page only** (`@noframes` + a
  `window.top` check): LinkedIn's same-origin frames each ran a copy that shared the tab's run and
  worked the same brand twice ("reading 'seen'" error). One page is in charge (`job.runner` =
  `PAGE_NONCE`, claimed by each page load in the run's tab / Start / Continue); every async step
  re-checks `sameStep` (same brand, still ours) before writing.
  **Card reader** (`readCard`): name = the profile link's text, headline = first real line after the
  name; LinkedIn's badge comes as "· 2nd" **or "• 3rd+"** (bullet) — reader 1 missed the bullet, read
  it as everyone's title and added nobody. Every call sends `reader` (`LI_READER = 2` in
  `li-sweep.ts`); ingest answers 426 "out of date" to older scripts, and visit marks from older readers
  never rest a brand. **One-click start**: Outreach → People's "Start the LinkedIn fill ↗" opens
  `linkedin.com/feed/#sb-fill`; the script runs at **document-start** only to catch that hash
  (LinkedIn rewrites its address while loading), the rest waits for DOM ready (`whenReady`), and it
  starts a run in that tab with the panel's defaults. **A window of its own** (Leo, Sep 29: "run when I'm
  not on LinkedIn but I can go through brands"): every `#sb-fill` link in app.html opens LinkedIn in one
  named popup (`LI_FILL_WINDOW`, 1100×820 at the right edge; `opener` kept — clearing it made the next
  click open a second window); a second click brings that window back to the feed, where the run picks up
  (the trip doesn't count against the brand's two page tries), and a `#sb-fill` arriving on an
  already-loaded feed is caught by `hashchange`. Chrome slows a minimized or fully covered window to ~a
  step a minute, so the script counts hidden time (`flushHidden` on every save → `hiddenMs` per brand
  and run, plus each brand's `ms`), warns in its panel from 2 min, and the "Last LinkedIn run" card shows
  minutes a brand and hidden minutes. **Run it hidden or minimized** (Leo, Oct 20 2026: "i dont want to have the linkedin
  page super visible and i want to be able to be fullscreen on something else", then "i want to have it minimized"; he's on
  a Mac): the runs showed ~40 s a brand and no Sales Navigator page failing on screen, 3–5 min and 1 in 3 not drawing hidden.
  Two parts. **Script 1.42 reads Sales Navigator's results as data**: from the brand's page (People tab) it makes the
  results page's own request — `GET /sales-api/salesApiLeadSearch?q=searchQuery&query=<snQuery>&start&count=25&decorationId`
  (csrf = JSESSIONID, `snAsk`) — and never opens `/sales/search/people`, so nothing has to draw (`snFromData`: member id from
  `entityUrn` → linkedin.com/in/<id>, the current job at the brand when there are two, "LinkedIn Member" / no id = hidden,
  `paging.total` for the next page; via "Sales Navigator (data)"). A decoration it turns down (400 / 500) → the next of
  `SN_DECOS` (…LeadSearchResult-14, 16, 15, 13, 12), the one that answers kept in GM `sbLiSnDeco`; any other failure → that
  brand reads the results page as before (`snDataFailed`, `st.snPageOnly`), `SN_DATA_TRIES` = 3 in a row → pages for the rest
  of the run (`job.snDataOff`, said on the panel's Sales Navigator line); 429 pauses the run. Unverified against the real
  endpoint until Leo's first run on 1.42 — reports show "(data)" in `via` when it worked. **An empty answer isn't taken on trust**
  (script 1.46; Leo, Nov 6 2026: a run "didn't work to fill these" — up to 1.45 an answer with nobody in it was believed,
  so a brand was marked read in full with nobody and never came back): a first page with no people → `snCompanyTotal`
  asks the same company with no keywords / function (once a company, `SN_CO_TOTAL`); some → that search really is empty;
  none while its People tab didn't say 0 (`st.members`) → the answer is wrong → that brand's results pages instead (hidden:
  they may not draw → an issue, it comes back). liSwept sends `emptyChecked` + `coTotal` → mark `checked`. **Reads that
  came back empty before** (`emptyUnchecked` in li-sweep.ts: clean, `shown === 0`, nobody added, since `SN_DATA_SINCE`
  Oct 20 2026, not `checked`) count as issue `snEmpty` once — back on the next run, then `emptyAgain` on the mark keeps it
  from coming back again whatever that read says; dead weight never takes them meanwhile (not a clean read). The fill
  **learns the request shape** from Sales Navigator's own results page (`snLearnFromPage`: a PerformanceObserver on its
  network timeline, only on `/sales/search/people`, never the fill's own asks — `SN_OWN_ASKS`) → GM `sbLiSnDeco`; "Copy a
  sample for Claude" adds the data ask's last trouble (`SN_DATA_LAST`: decoration, why, the answer's start) and the page's
  own request (`SN_PAGE_ASK`). Tests: `test-li-capture.mjs` (snEmpty once), `test-li-salesnav.js` (an empty answer
  checked; the page's decoration learned). **LinkedIn Fill** — the fill's own Chrome (Leo, Oct 20 2026:
  "i dont want it to shut down chrome") keeps the run's own steps at full speed hidden or minimized: Outreach → People's
  **Run it hidden or minimized** (`#li-fast`, `liFastHtml`, `LI_FAST_CMD`, `LI_SCRIPT_URL` in app.html; the run card's hidden
  line and the script's `#sblihidden` warning point there, 1.43) = one Terminal paste that makes
  `~/Applications/LinkedIn Fill.app` (osacompile: `open -na "Google Chrome" --args --user-data-dir=$HOME/.sb-linkedin-chrome
  --no-first-run --no-default-browser-check --disable-backgrounding-occluded-windows --disable-renderer-backgrounding
  --disable-background-timer-throttling https://www.linkedin.com/feed/#sb-fill`) and turns App Nap off for Chrome
  (`NSAppSleepDisabled`): a second Chrome beside Leo's, never closing or changing his (switches only take at a Chrome's
  start; the first version quit his Chrome to restart it), opened on `#sb-fill` so the fill starts there by itself. Set up
  once in that window: Tampermonkey + Allow User Scripts, the script (Copy link → Install), LinkedIn sign-in, the key
  (INGEST_TOKEN from Vercel, pasted by Leo). From then on he starts the fill from that app, not the dashboard's Start button
  (that one opens in his main Chrome — two browsers would each run a fill). The panel's warning shows
  only when a hidden page's timer really fired late (`later` → `noteSlow`, `job.slowAt`, last 10 min).
  It still needs Leo's computer awake with that window open. A run untouched for 10 min (`staleFill`; live
  tabs heartbeat `touchedAt` each minute) no longer blocks a new one (electrolyte first, research list + lookalikes on) — Claude can't run it from the
  cloud; it needs Leo's browser and LinkedIn login. Menu / preview link **"Copy a sample for Claude"** copies what the reader made of
  the first three cards (+ trimmed markup) for Leo to paste when LinkedIn changes its cards again.
- `scripts/linkedin-log.user.js` — **SB · Log**, the logging-only script for the browser signed in
  to **Zach's** LinkedIn (Leo, Sep 2026). Nothing but the section "Invites sent straight from LinkedIn":
  on a profile (`/in/<slug>/`, pill "SB · Log them") it reads the name (`<h1>`, else the tab title),
  headline and current company ("Current company" aria-label, else the first job's logo alt, else "at X"
  in the headline) → `liPerson` (who they are, which brand; nothing saved) → `liPersonLog` (by contactId,
  or under the brand; "New brand + …" = `createIfMissing`) → Undo = `liPersonUndo`. Only ever reads the
  one page that's open: no People capture, no fill, no `#sb-fill`, no scrolling — those stay in
  `linkedin-capture.user.js`, which must never be installed in Zach's browser. Same INGEST_TOKEN (its own
  GM storage), sends `reader: 2` so the li* gate lets it through, `@version` = `VERSION` (its own track,
  from 1.0; it ignores `latest`, Tampermonkey's daily update keeps it current). Pill bottom-left, or just
  above the People pill if both are installed. Same install by paste, same Trusted Types rules (`h()`,
  never innerHTML). **Since 1.1** (Leo, Oct 6 2026: Leo's LinkedIn hides out-of-network people as "LinkedIn Member", Zach's
  bigger network shows them; **1.3**, Oct 16 2026: someone who said they don't want to continue reads so, nothing to
  log): on a company's People page the pill is **SB · Read people** → **Read this page**
  (only on that click; scrolls that page + Show more, ≤150 people) → `liPreview` → **Add** → `liCapture` (`via: 'log'`,
  no `me` so the Leo-only lock doesn't apply; buyers only, 25 cap). Still no run, no fill, no navigation by itself.
  **1.2** (Oct 7 2026): nobody new → the button is "Nobody new — mark <brand> read" (sends the same `liCapture`, adds
  0), so the brand leaves "Read on Zach's LinkedIn" (a read that made out nobody can't: "Nobody read on this page"); links off that list open the right view (a parent's page searched
  for the brand is credited to the brand by its search word).
  Tests: `node scripts/test-li-log-script.js` (fake LinkedIn + fake dashboard: reads a People page only on
  Read, saves only on Add, never a run action) and `test-li-e2e.js` (real dashboard + throwaway
  Postgres: accepted, Undo, invite sent).
- `src/lib/email.ts` — outreach: drafting, cap/ramp (`roomToday`), sending via Gmail API, replies, warmup stats, signature (hosted images, LinkedIn/IG as text links).
- `src/lib/google.ts` — OAuth (gmail / drive / ops grants), Gmail read+send, Drive/Sheets/Docs create.
- `src/lib/shows.ts` — **the show list** for the Shows tab and the public sponsor page. Reads **only
  the CONTRACTING tab** (`DEALS_TAB`) of the "SB AGENCY - FULL BUILT CRM" Google Sheet (read-only)
  via the Drive grant — Leo's call; "OLD ACCOUNTING - DO NOT TOUCH" went stale and every other tab
  is ignored. A row is a confirmed show only with a booked status **and** date **and** artist **and**
  school (Declined Pivot never shows); an artist or school still "TBD" / "TBA" / "?" doesn't count, a TBD chapter is left blank (`placeholder`; Leo, Oct 22 2026). Two acts at the same school + chapter + date are one listing
  ("A + B"). Bump `PARSER_VERSION` when the parse changes so the cache rebuilds on the next read.
  Past shows from `src/data/show-archive.json`. School abbreviations → name/city/state in `SCHOOL_TABLE`;
  genre auto-tags in `GENRE_ARTISTS` (overrides in Setting `artistGenres`). Cache in Setting `crmShows`
  (1 h — the first board open after that re-reads; daily cron; ↻ Sheet button on Shows; the Overview's
  ↻ Refresh re-reads the sheet too and its sheet line (`sheetStatus`) says when it was last read). Show ids: `sh_<hash>` / `ar_<hash>`. sb-crm's DB is no longer the source.
- `public/sponsor.html` + `src/app/api/public/{shows,request}` — **brand-facing Show Board**, no
  sign-in. Optional access-code gate: **on only when `SPONSOR_GATE=1`** (currently off — board is
  open). Per-brand codes (`Brand.boardCode`, minted on the brand page; `src/lib/board-access.ts`;
  team-wide `SPONSOR_MASTER_CODE` env) always attribute requests to their brand; with the gate on
  they're required. The page remembers the code per device; links copied from a brand page carry
  `?code=` so the brand skips the gate. No code → "Request the show list" on the gate
  (`/api/public/access` → `BoardAccessRequest` pending + email to `SPONSOR_REQUEST_TO`); approve on
  the Show Board tab creates brand+contact, mints a code and emails it from the ops mailbox. At
  `/partnerships` on every host (rewrite; the old `/sponsor.html` path still works) and served on
  `SPONSOR_HOST` (default shows.sboyagency.com; `/` rewrites to it, middleware blocks
  everything else on that host). Brands browse by date / college / state (`?group=college`), filter by
  performer (`?performer=dj|singer|rapper|band`, derived in `performerFor` from genre+type) and genre.
  Links: `/?state=TX&genre=edm`, hand-picked `/?for=Brand&pick=id,id` (built from the Shows tab
  checkboxes → "Copy link for this brand"). Copied links use `SPONSOR_HOST` only when that env var is
  set (it is: shows.sboyagency.com, attached in Vercel); unset, they fall back to `SITE_URL/partnerships`. One helper,
  `sponsorBoardUrl()` in route.ts; the page asks `sponsorUrl` on load and gets it with every `getBrand` (Oct 12 2026: a
  brand page's Copy link used the vercel.app address until the Shows tab had loaded). A submit → `src/lib/sponsor-request.ts`:
  Brand + Contact + ShowSponsor(status `requested`) per show + one Deal (source `request`) + email to
  `SPONSOR_REQUEST_TO`. Only brand-safe fields ever leave the public API (no reps, statuses, money).
- `src/lib/ops.ts` — Operations inbox: rules classifier (contract / invoice_payable / invoice_receivable / other), 90-day backfill scan, reply/forward as "SB Agency Operations".
- `src/app/api/google/{start,callback}` — OAuth entry/return. `?drive=1`, `?ops=1` pick the grant.
- `src/app/api/ops/attachment` — streams a Gmail attachment to a signed-in user.
- `src/app/api/cron/email` (11:00 UTC: draft, replies, Notion sync, ops scan, Instantly sync) · `src/app/api/cron/send` (15:00 UTC).
- `src/app/api/instantly/webhook` — Instantly's events as they happen (secret header; Email → Instantly above).
- **Audience module (sponsorship Phase 1)** — `prisma`: Event / Attendee / Attendance (the join
  table — "same person, multiple events" is the product) / ConsentText. `src/lib/audience.ts` =
  server logic; `src/lib/audience-core.ts` = pure helpers (email normalization, CSV import mapping;
  tested by `node scripts/test-audience.mjs`). Public, no sign-in: `public/rsvp.html?e=<slug>`
  (RSVP + ticket + self check-in; ambassador links add `&ref=sboy:<userId>` — refs come from the
  Sboy Vision roster, no parallel one) and `public/door.html?e=<slug>` (staff check-in behind the
  event's `staffPin`; caches the list + queues check-ins in localStorage so a dead venue connection
  doesn't stop the line), served by `/api/public/rsvp` + `/api/public/checkin`. Dashboard: the
  Audience nav group (Events = CRUD, links, PIN, per-event stats; Attendees = search, CSV import
  with mandatory preview, merge tool, delete path; Segments = Phase 2, `segmentsOverview` derives
  repeat/VIP/first-timer/genre/campus segments on demand — nothing stored — plus the portfolio
  rollup and a print-ready one-pager per segment, aggregates only). Later phases (SponsorUnited
  matching, activations, sponsor reports) build on these tables — brands go in the existing Brand table.
- `prisma/schema.prisma` — Brand, Contact, OutreachTarget, EmailMessage, Deal, Activation → ActivationEvent → BudgetLine / EventStaff, OpsMessage, Setting (key/value, holds refresh tokens).
- `public/materials/` — one-pager PDF, logo, icons (served, referenced by URL in emails).

## Env vars (names only — Leo sets values in Vercel)
DATABASE_URL · NEXTAUTH_SECRET · GOOGLE_CLIENT_ID/SECRET (sign-in) · GMAIL_CLIENT_ID/SECRET (mail+drive+ops OAuth) ·
EMAIL_SENDER_NAME=Zach · SITE_URL · ANTHROPIC_API_KEY (optional; avoid spend) · NOTION_* ·
AMBASSADOR_PLATFORM_URL · AMBASSADOR_PLATFORM_TOKEN (= platform INTEGRATION_TOKEN) · INGEST_TOKEN · CRON_SECRET ·
DASHBOARD_TOKEN (Claude's sessions and scripts: `Authorization: Bearer` or `X-Dashboard-Token`; 24+ characters; change it in
Vercel and every Claude environment needs the new one — a paste box, above) ·
INSTANTLY_API_KEY (cold email through Instantly; unset = the card shows how to connect) ·
optional: SIGNATURE_LINKEDIN_URL, SIGNATURE_INSTAGRAM_URL, SIGNATURE_EMBED=1, SIGNATURE_ICONS=1, OPS_BACKFILL_DAYS,
SPONSOR_HOST (brand page host), SPONSOR_REQUEST_TO (who gets sponsor requests), SPONSOR_GATE=1
(turn the Show Board access-code gate on), SPONSOR_MASTER_CODE (team code that always opens the
board), CRM_SHEET_ID, REPORT_TOKEN (Claude's cloud token: reads the LinkedIn run reports, and may add
Discover review rows for the daily brand hunt — never brands; 24+ characters, the same value in the Claude
cloud environment's settings).

**`DASHBOARD_TOKEN` is letters and numbers only** (Nov 16 2026: the Claude cloud environment's secret form refuses a
value with spaces or symbols — "Paste only the token" — so a session couldn't be given the old one; Leo set a new one).
In a cloud session the token is a network secret the proxy adds to every request to the site, never a variable: plain
`node scripts/cc.mjs <fn>` works there (it sends itself through the proxy and needs no variable — "Claude's token by a
paste box", above), as does curl with any placeholder bearer. A changed token needs a redeploy, and every other place that holds
it (other Claude environments, Leo's Mac `.env.local`) needs the new value.

## Conventions
- **Outreach runs Tuesday / Wednesday / Thursday only** — no Mondays, no Fridays, no weekends —
  **plus one-off extra days** Leo opens with "+ Add a sending day" (Setting `outreachExtraDays`,
  `setExtraSendingDay`; past keys prune), **minus days he takes off** with Move this day to… (Setting
  `outreachSkipDays`, read with the extras as `.skips`; skip-day under Outreach → Schedule). `OUTREACH_DOWS = [2,3,4]` in `src/app/api/data/route.ts`
  (`isOutreachDay(d, extras)`, `planningDays`) — every caller passes the extras; the page reads the
  server's days / `getTodayQueue.sendingDay`, `OUTREACH_DOWS` in app.html is only a fallback. On an
  off day "today" is absent from the schedule, the auto-fill picks nobody and `fillToday` refuses.
  The email machine keeps its own Tue–Thu rule. Anything keyed off "today" compares day keys —
  never "the first row".
- **Unsent work rolls forward** (Leo, Sep 26: "anything that i dont send out one day i want it to
  move to the next" — replaces the old rule that sent a day's unsent people back to the pool).
  `readPlan` runs `rollOverUnsent` once a day before anything reads the plan (`readPlanRaw` is the
  bare read): every brand due on a past day that didn't go out — people stamped into that day's
  queue and never sent, or a brand pinned there / shown there by the rotation (Setting
  `outreachDayRows`, written by `getOutreachPlan`) that sent nobody — is pinned to the next sending
  day and its stamped people go back to the pool so that day's queue stamps them again. Stays put,
  with why: archived / do-not-email / in talks, passed that day or inside a Pass's month, planned for
  another day (not a half-sent brand: its rest goes on the next sending day and it leaves the later day — third
  review, Oct 13 2026; there it would only rest), nobody left, resting (a part-sent brand whose next sending day has
  gone by — queue rules).
  **Onto a Best fit day** (Oct 7 2026) only real commitments carry: brands planned by hand, people queued
  by hand, a brand that sent anyone that day (half-sent: its rest goes out on that next sending day, the same
  sitting — Leo, Oct 12 2026), and the automatic fill's picks Best fit
  would still pick. What the day only showed, and the fill's own picks at brands already reached / Skip / too
  small (Setting `outreachAutoQueued`, written by getTodayQueue), go back to waiting — so the day stays best fit.
  **Carried brands go first** (carry-front; Leo's default, Oct 12 2026 — on the end of a full day they waited
  and rolled again, the oldest never went): `carryOrder` puts half-sent brands first (their rest must finish that
  day or they rest), then brands planned (or queued by hand) on the day they missed — older day first, their plan
  order — then the day's own pins in Leo's order (except its own part-sent pins finishing their sitting there —
  pinned by Off queue / ×: they go with the half-sent, `carryOrder(…, first)`, `secondSittingOn`; second review, Oct
  13 2026), then what was only shown or picked by the fill (`CarryTier`
  0 / 1 / 3 from `findUnsent`, `auto` = outreachAutoQueued; unsentOn reads stamps in queue order); Leo can still
  reorder (⋯ → ⤒ Move to top). moveCarried uses the same order; Move what's left's question names the day's own
  brands that would then wait (`nowWait`, `movedWait`).
  **A full day never turns away a commitment** (Nov 18 2026: Leo put 23 brands on a Thursday that then held exactly
  `PLAN_DAY_MAX` = 40, with six brands unsent the day before, two of them half-sent): `planCarry`'s "That day is full"
  now holds back only what was shown or picked by the fill (tier 3). A half-sent brand's rest (tier 0) and a brand
  planned or queued by hand (tier 1) always carry, past 40 if need be, and wait their turn on the day like any pin past
  its room — before, they were left stamped for a day gone by, pinned nowhere, the half-sent ones resting with their
  rest never sent. Hand adds (planAddBrands, Move to, reachAgain) still stop at 40 (`dayfull`).
  **Two missed days and a brand comes off** (Leo, Nov 18 2026: "sometimes once it is set on a day i dont even end up
  sending out bc i dont want to outreach to that brand then"; his pick: **Drop after 2 misses**). Carried brands go
  first, so one he kept skipping sat on top of every day. A **miss** (`missedOn`, carry.ts) = the brand was in a day's
  list — people stamped into that day's queue — and nobody there was sent; **never** a brand that only waited for room
  or was only shown (nobody stamped: a day with 40 brands and room for 35 people doesn't count against the ones that
  didn't fit, nor does a day the list was never opened), and never a half-sent brand (tier 0, the queue rules finish or
  rest it). The roll counts them per brand (`carryMisses`: the last roll's count carries on when it had put the brand on
  the day it has just missed; a wait in between doesn't reset it; a log from before the rule counts each carry as one)
  and on the second (`MISS_LIMIT`, `splitMissed`) **drops it instead of carrying it** (`dropMissed` in route.ts): its
  people leave the list and wait (queuedFor null, nothing shelved), it is pinned on no day, and Setting
  `outreachDropped` = { brandId: { at, until } } holds it for `DROP_HOLD_DAYS` (14): **no day picks it by itself**
  (`QueueCtx.dropped` → `bestFitEligible`: Best fit and category days' rows, today's fill, Fill to 35, Plan my week).
  It still **waits on the Week plan list** (`keepDropped` in buildBank) and Reach out again, and **a pin by hand takes
  it like any brand** (never held, never "doesn't fit" — `keepDropped` in dayThemeChanges, `q.dropped` in the
  Schedule's `belongs`); missed twice again, it comes off again. A day Leo already pinned it to is left alone. The
  Schedule's carried-over note adds **Came off** — "N brands sat on two sending days with nothing sent, so they're back
  on your list: …" (`getOutreachPlan.carry.dropped` / `holdDays`, `renderSchedCarry`; a brand put back on a day leaves
  the line). A move by hand (Move what's left, Move them to…) is never a miss. Tests: `test-carry.mjs`, the roll in
  `test-queue-e2e.js` (Twice Tonic comes off, Waity Water is carried again), the line in `test-schedule.js` (9).
  Rules pure in `src/lib/carry.ts` (`node scripts/test-carry.mjs`); last roll in Setting
  `outreachCarry` (per brand `tier`, `since`, `times`, `misses` — `carryTimes`; + `dropped`; Schedule "Carried over" note + "From <day> ·
  carried 2×" tags, **Move them to…** = `moveCarried`), `outreachCarryDone` = { day, through, running } (one request claims the roll with a
  conditional write; others wait for it; a claim older than 30 s is taken over). Today's column has **Move what's left
  to…** (`moveUnsent`, previewed) — it closes today to automatic picks (Setting `outreachDayClosed`;
  hand-adds still go). Both menus offer the next off weekday "(adds it as a sending day)".
- **One category list:** `CATEGORY_KEYS` in `src/lib/category-hints.ts` (same keys, same order as
  `CAT_NAMES` in app.html; used by route.ts, ingest, Stock take). Every path that files a brand
  refuses an unknown key (`checkCategory`). Brands tab: "No category" chip (`listBrands({category:
  'none'})`) and tick-to-re-file with a from → to preview (`setBrandsCategory`, category/tier only).
- **Full width** (Leo, Oct 6 2026: "every space is taken up on the screen"): `.page` has no max-width on any view; don't cap a page's width again (narrow inputs / modals are fine).
- **Home is the front door** (Leo, Oct 6 2026): the SB logo (`#logo-home`) goes Home from anywhere; opening,
  reloading or a bookmark always starts on Home (the hash is dropped on load) — only a link clicked from another
  site keeps its deep link. **Readable text**: no font size under 11.5px; small print is 12.5–13.5px. Keep help
  text to one short line.
- Cents everywhere; `money()` formats on the client, `parseMoney()` parses "$1,750".
- Activations: "current cost" = sum of `finalCents` only; estimate is the sheet. A staff-section line is a people line (slots) unless it's travel/labour (`isPeopleLine`, same regex client+server).
- EventStaff `status`: invited · onboarding · ready · confirmed · declined · no_show · done. Local confirmed/declined/no_show/done are never overwritten by a platform sync.
- Ops: rules classify, a hand edit (`reviewedAt`) is never overwritten by rescan. Paid vendor invoice linked to a budget line → sets that line's final cost.
- UI edits save on `change`; re-render after money/status edits.
- **Back / forward between pages** (Leo, Oct 18 2026; his pick: the browser's buttons + ‹ › by the search bar,
  `#nav-back` / `#nav-fwd`): every page change is a history entry, `history.state.sbNav = { v, a, i, y }` — `showView`
  → `navRecord` (a loader sets `NAV_ARGS` just before its showView: loadBrand `{ b, p }`, runSearch `{ q }`, loadBrands
  `{ c }`); popstate → `navRestore` redraws with that page's loader (Activations / Operations read their place from the
  address) and `navScrollTo(y)` puts you back where you were. A search being typed or a tab clicked twice replaces its
  entry; a plain `#` link isn't a page (stamped as the page on screen). The address isn't changed, so opening or
  reloading still lands on Home; `history.replaceState({}, …)` keeps an entry's record (shim at the top of the script).
  **The top search bar is empty on every page but its results** (Leo: "their name should not be in the search bar
  still"): showView clears `#q` (and a pending search) on any other page; Back to the results puts the words back.
  `test-accepted.js` covers both.
- **Keep my place** (Leo, Sep 2026: buttons "reload the page"): a loader re-run for the screen already
  showing is a refresh — `showView(id)` returns true, so skip the "Loading…" placeholder and guard the
  draw with `viewTurn(id)`. `keepPlace` (showView runs it) holds the clicked thing where it was on
  screen, re-opens `<details>`, keeps the cursor and typed text, and keeps `[data-scroll]` boxes'
  sideways scroll. Only navigation starts at the top: `gotoView`, or `showView(id, true)` for new
  content in the same view (another brand / category / query). Cards opened by hand keep their open
  state in page state (`OPEN_DRAFTS`, `EM_OPEN`, `BRAND_EDIT_OPEN`, `ST_OPEN`…). `node scripts/test-keep-place.js`.

## Dev loop
```
npm install
npx prisma generate
npm run dev            # http://localhost:3000/app.html
npx tsc --noEmit       # types
npm run build          # what Vercel runs (includes prisma db push!) — use a dev DATABASE_URL
```
Push to `main`, then confirm the deployment is READY on Vercel and reload the live page.
Superseded QUEUED builds can be cancelled from the Vercel deployments list.
