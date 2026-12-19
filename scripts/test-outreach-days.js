// scripts/test-outreach-days.js
//
// Outreach → LinkedIn's row of days (Leo, Dec 1 2026: "a button on this tab
// to toggle between days. I should be able to click on Tuesday, Wednesday, or
// Thursday of this week or of next week, or whatever, to see what people are
// going out and what brands are going out"). This drives public/app.html in
// Chromium against a fake /api/data:
//
//   1. The row: This week / Next week, a button per sending day — a day gone
//      by with who was invited, today (lit, the live list's own numbers), the
//      coming days with people · brands (and who waits), a day with nothing
//      planned, a day taken off (not a button).
//   2. A coming day: its brands in the order they go and every person by
//      name, title and LinkedIn link (a people search when there is none);
//      the day's own picks say "may change"; a planned brand past the day's
//      room waits (and says where to); one that won't go says why; the rail's
//      card; the add box now adds to that day; nothing is written by looking.
//   3. A person's name opens the brand page at them; Back returns to the day.
//   4. A day gone by: who was invited and what became of each invite.
//   5. Today's button / the Today chip bring the live list back; All targets
//      lights no day.
//   6. Change this day opens Week plan with that day picked.
//   7. A refresh sends the stamp; { unchanged } keeps the row; new data
//      redraws the day; a picked day that is gone falls back to today.
//   8. A site without the read (an older deploy) shows no row and no error.
//   9. A coming day changed in place (Leo, Dec 15 2026: "make a queue for
//      tomorrow that can easily be added and make it easy to remove brand
//      too"): Take off leaves "Taken off · Undo" where the brand was, Undo
//      puts it back, the day's own pick has Keep and Pass, the add box adds
//      to that day; a day given more than 35 says so.
//
// Run: NODE_PATH=$(npm root -g) node scripts/test-outreach-days.js   (~6s)
// SHOTS=<dir> also saves screenshots of the row, a coming day and a past day.

const http = require('http');
const fs = require('fs');
const path = require('path');
const assert = require('assert/strict');

let chromium;
try { chromium = require('playwright').chromium; }
catch (e) {
  console.error('Needs playwright: NODE_PATH=$(npm root -g) node scripts/test-outreach-days.js');
  process.exit(1);
}

const ROOT = path.join(__dirname, '..', 'public');
const SHOTS = process.env.SHOTS || '';
const calls = [];

const person = (name, title, id, li) => ({ name, title, contactId: id, linkedinUrl: li || null });
const going = (id, name, category, people, extra) => Object.assign({
  id, name, category, how: 'planned', state: 'going', going: people.length, waitsTo: null, restEnds: false, restsUntil: null,
  why: null, carriedFrom: null, later: 0, people,
}, extra || {});

// Wednesday Dec 2 2026: Tuesday went, today sends, Thursday is planned and
// over-full, next Tuesday holds one brand, next Wednesday nothing, next
// Thursday was taken off.
const DAYS = () => ({
  stamp: 's1', today: '2026-12-02', limit: 35,
  labels: { alpha: { kind: 'ready', reachable: 4, need: 3, onFile: 5 }, beta: { kind: 'thin', reachable: 1, need: 3, onFile: 2 } },
  days: [
    {
      date: '2026-12-01', label: 'Tue Dec 1', which: 'this', when: 'past', people: 3, brands: 2, waiting: 0, blocked: 0,
      rows: [
        going('zest', 'Zest Soda', 'beverage', [
          Object.assign(person('Zed Ray', 'Head of Partnerships', 'cz1', 'https://www.linkedin.com/in/zed'), { status: 'accepted' }),
          Object.assign(person('Zoe Day', 'Events Lead', 'cz2', 'https://www.linkedin.com/in/zoe'), { status: 'sent' }),
        ], { how: 'sent', state: 'sent' }),
        going('yum', 'Yum Bars', 'cpg', [Object.assign(person('Yan Yu', null, 'cy1'), { status: 'replied' })], { how: 'sent', state: 'sent' }),
      ],
    },
    { date: '2026-12-02', label: 'Wed Dec 2', which: 'this', when: 'today', extra: false, list: false, category: 'bestfit', cap: 35, limit: 35, people: 12, sent: 4, brands: 4, waiting: 0, blocked: 0 },
    {
      date: '2026-12-03', label: 'Thu Dec 3', which: 'this', when: 'coming', extra: false, list: false, category: 'bestfit', cap: 30, limit: 35,
      people: 6, brands: 2, waiting: 1, blocked: 1,
      rows: [
        going('alpha', 'Alpha Energy', 'energy', [
          person('Ann Able', 'VP Partnerships', 'ca1', 'https://www.linkedin.com/in/ann-able'),
          person('Abe <Bold>', 'Events & Sampling', 'ca2', null),
          person('Al Noid', null, null, null),
        ], { carriedFrom: '2026-12-02' }),
        going('waity', 'Waity Water', 'beverage', [person('Wes West', 'CMO', 'cw1', 'https://www.linkedin.com/in/wes')], { state: 'waits', going: 4, waitsTo: '2026-12-08' }),
        going('nope', 'Nope Co', 'tech', [], { state: 'blocked', going: 0, why: 'Nobody on file yet.' }),
        going('beta', 'Beta Pouch', 'nicotine', [person('Bo Best', 'Founder', 'cb1', 'https://www.linkedin.com/in/bo')], { how: 'auto', going: 3, later: 2 }),
      ],
    },
    {
      date: '2026-12-08', label: 'Tue Dec 8', which: 'next', when: 'coming', extra: false, list: true, category: 'bestfit', cap: 35, limit: 35,
      people: 1, brands: 1, waiting: 0, blocked: 0,
      rows: [going('gamma', 'Gamma Gum', 'cpg', [person('Gia Gold', 'Brand Director', 'cg1', 'https://www.linkedin.com/in/gia')])],
    },
    { date: '2026-12-09', label: 'Wed Dec 9', which: 'next', when: 'coming', extra: false, list: false, category: 'bestfit', cap: 35, limit: 35, people: 0, brands: 0, waiting: 0, blocked: 0, rows: [] },
    { date: '2026-12-10', label: 'Thu Dec 10', which: 'next', when: 'off' },
  ],
});
let days = DAYS();
let daysOn = true;

const H = {
  getMe: () => ({ email: 'leo@example.com', name: 'Leo', owner: 'Leo', role: 'admin' }),
  listOwners: () => [],
  listActivations: () => [],
  zachTodo: () => ({ rows: [], people: [] }),
  getActionQueue: () => ({ count: 0, items: [] }),
  appVersion: () => ({ sha: 'test' }),
  reachedBrands: () => ({ brands: {} }),
  getOutreachDays: ({ since }) => (!daysOn ? {} : since && since === days.stamp ? { unchanged: true, stamp: days.stamp } : days),
  getTodayQueue: () => ({ targets: [{ id: 'tq1', brandId: 'bq', status: 'queued', sentAt: null, drafts: [],
    contact: { name: 'Sam Today', title: 'Brand Manager', linkedinUrl: null }, brand: { id: 'bq', name: 'Echo Pouch', category: 'nicotine' } }],
    sentList: [], more: [], theme: 'bestfit', labels: {}, sendingDay: true, sentToday: 4, cap: 35 }),
  listTargets: () => [],
  nextBestBrands: () => ({ brands: [{ id: 'nb1', name: 'Liquid Death', category: 'beverage', contacts: 3, why: ['growth'] }] }),
  staleInvites: () => ({ days: 21, total: 0, brands: [] }),
  getBrand: ({ brandId }) => ({ brand: { id: brandId, name: 'Alpha Energy', category: 'energy' }, contacts: [], targets: [], deals: [], notes: [] }),
  weekBank: () => ({ today: '2026-12-02', weeks: [], days: [
    { date: '2026-12-03', label: 'Thu Dec 3', week: '2026-11-30', which: 'this', pinned: [], cap: 35, room: 35, keptPeople: 0 },
    { date: '2026-12-08', label: 'Tue Dec 8', week: '2026-12-07', which: 'next', pinned: [], cap: 35, room: 35, keptPeople: 0 },
  ], bank: { size: 100, rows: [], removed: [], passed: [] }, again: { rows: [], total: 0 }, cap: 35, passDays: 30, linkedin: { limit: 100, sentLast7: 0 }, priority: {} }),
};
const WRITES = /^(plan|queue|set|pass|mark|fill|move|undo|add|save|delete|remove|week(Bank(Add|Remove|PutBack|Size)|Spread))/;

const server = http.createServer((req, res) => {
  const file = path.join(ROOT, decodeURIComponent(req.url.split('?')[0]));
  if (!file.startsWith(ROOT) || !fs.existsSync(file) || !fs.statSync(file).isFile()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'Content-Type': file.endsWith('.html') ? 'text/html; charset=utf-8' : 'application/octet-stream' });
  res.end(fs.readFileSync(file));
});

async function open(browser, base, viewport) {
  const context = await browser.newContext({ viewport: viewport || { width: 1500, height: 900 }, deviceScaleFactor: SHOTS ? 2 : 1 });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.route('**/*', async (route) => {
    const url = route.request().url();
    if (url.startsWith(base + '/api/data')) {
      const { fn, args } = JSON.parse(route.request().postData() || '{}');
      calls.push({ fn, args: args || {} });
      let body;
      try { body = { ok: true, data: H[fn] ? H[fn](args || {}) : {} }; }
      catch (e) { body = { ok: false, error: e.message }; }
      return route.fulfill({ contentType: 'application/json', body: JSON.stringify(body) });
    }
    if (!url.startsWith(base)) return route.abort();
    return route.continue();
  });
  await page.goto(base + '/app.html');
  await page.waitForFunction(() => typeof window.oqPickDay === 'function' && typeof window.gotoView === 'function');
  return { context, page, errors };
}

async function main() {
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + server.address().port;
  const browser = await chromium.launch(process.env.PLAYWRIGHT_BROWSERS_PATH || !fs.existsSync('/opt/pw-browsers/chromium') ? {} : { executablePath: '/opt/pw-browsers/chromium' });
  const { page, errors } = await open(browser, base);
  const shot = async (name) => { if (SHOTS) await page.screenshot({ path: path.join(SHOTS, name + '.png') }); };
  const lit = () => page.$$eval('#oq-days .oqd.on', (els) => els.map((e) => e.getAttribute('data-oqday')));
  const chip = (key) => page.textContent('#oq-days [data-oqday="' + key + '"]');
  const dayCalls = () => calls.filter((c) => c.fn === 'getOutreachDays');

  // 1. The row ------------------------------------------------------------
  await page.evaluate(() => gotoView('outreach'));
  await page.waitForSelector('#oq-days [data-oqday="2026-12-03"]');
  await page.waitForSelector('#targets .target[data-id="tq1"]');
  assert.deepEqual(await page.$$eval('#oq-days .oqd-wk', (els) => els.map((e) => e.textContent)), ['This week', 'Next week'], 'the two weeks are named');
  assert.deepEqual(await page.$$eval('#oq-days [data-oqday]', (els) => els.map((e) => e.getAttribute('data-oqday'))),
    ['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-08', '2026-12-09'], 'a button per sending day, in date order');
  assert.match(await chip('2026-12-01'), /Tue Dec 1\s*3 invited · 2 brands/, 'a day gone by: who was invited');
  // Today's numbers are the live list's (4 sent, the one row still to send),
  // not the read's (it may have been worked out before the list was stamped).
  await page.waitForFunction(() => /4 sent · 1 to send/.test(document.querySelector('#oq-days [data-oqday="2026-12-02"]').textContent));
  assert.match(await chip('2026-12-02'), /Wed Dec 2\s*Today/, 'today says so');
  assert.match(await chip('2026-12-03'), /^Thu Dec 3\s*1 waits\s*6 people · 2 brands$/, 'a coming day: who waits, people, brands');
  assert.deepEqual(await page.$$eval('#oq-days .oqd-g', (els) => els.map((g) => g.querySelectorAll('.oqd').length)), [3, 3], 'each week keeps its days together');
  assert.match(await chip('2026-12-08'), /Tue Dec 8\s*1 person · 1 brand$/, 'one person, one brand');
  assert.match(await chip('2026-12-09'), /Wed Dec 9\s*Nothing planned yet/, 'a day with nothing on it');
  assert.equal(await page.$('#oq-days [data-oqday="2026-12-10"]'), null, 'a day taken off is not a button');
  assert.match(await page.textContent('#oq-days .oqd.off'), /Thu Dec 10\s*Day off/, 'but it is there, and says so');
  assert.deepEqual(await lit(), ['2026-12-02'], 'today is lit while the live list is on screen');
  assert.equal(await page.$eval('.chip[data-mode="today"]', (e) => e.classList.contains('active')), true);
  // Under the Today / All targets chips, above the add box.
  assert.ok(await page.evaluate(() => {
    var row = document.getElementById('oq-days'), bar = document.getElementById('oq-addbar'), chips = document.querySelector('.chip[data-mode]').parentNode;
    return (chips.compareDocumentPosition(row) & Node.DOCUMENT_POSITION_FOLLOWING) && (row.compareDocumentPosition(bar) & Node.DOCUMENT_POSITION_FOLLOWING);
  }), 'the row sits between the chips and the add box');
  await shot('1-row-today');
  console.log('✓ 1 the row: this week and next, each day with what it holds');

  // 2. A coming day ---------------------------------------------------------
  const writesBefore = calls.filter((c) => WRITES.test(c.fn)).length;
  await page.click('#oq-days [data-oqday="2026-12-03"]');
  await page.waitForSelector('#targets [data-oqdb="alpha"]');
  assert.deepEqual(await lit(), ['2026-12-03'], 'the picked day is lit, today is not');
  assert.equal(await page.$eval('.chip[data-mode="today"]', (e) => e.classList.contains('active')), false, 'the Today chip is off');
  const head = await page.textContent('#queue-head');
  assert.match(head, /Going out Thu Dec 3 — Best fit day\s*6 of 30 people · 2 brands/, 'the heading: the day, its kind, how full');
  assert.match(head, /1 planned brand waits — the day’s 35 are taken: Waity Water\. Unless you move one up, it goes out Tue Dec 8\./, 'who waits, and where to');
  assert.match(head, /1 brand is the day’s own pick and can still change/, 'the day’s own picks are called that');
  assert.match(head, /LinkedIn’s weekly limit leaves this day 30\./, 'a day LinkedIn’s week cuts short says so');
  assert.equal(await page.$('#targets .target[data-id="tq1"]'), null, 'today’s list is gone from the screen');
  // The brands going, in the order they go; then waiting; then won't go.
  assert.deepEqual(await page.$$eval('#targets [data-oqsec="day"] [data-oqdb]', (els) => els.map((e) => e.getAttribute('data-oqdb'))), ['alpha', 'beta']);
  assert.deepEqual(await page.$$eval('#targets [data-oqsec="daywait"] [data-oqdb]', (els) => els.map((e) => e.getAttribute('data-oqdb'))), ['waity']);
  assert.deepEqual(await page.$$eval('#targets [data-oqsec="dayblocked"] [data-oqdb]', (els) => els.map((e) => e.getAttribute('data-oqdb'))), ['nope']);
  const alpha = await page.textContent('#targets [data-oqdb="alpha"]');
  assert.match(alpha, /Alpha Energy[\s\S]*Ready · 4 reachable[\s\S]*From Wed Dec 2[\s\S]*3 going/, 'a brand: its label, carried from, how many go');
  assert.match(alpha, /Ann Able\s*VP Partnerships[\s\S]*Abe <Bold>\s*Events & Sampling[\s\S]*Al Noid\s*No title on file/, 'every person by name and title');
  assert.equal(await page.$eval('#targets [data-oqdb="alpha"] .oqd-p:nth-child(1) a', (a) => a.getAttribute('href') + '|' + a.textContent + '|' + a.target), 'https://www.linkedin.com/in/ann-able|Profile ↗|_blank', 'their LinkedIn profile');
  assert.match(await page.$eval('#targets [data-oqdb="alpha"] .oqd-p:nth-child(2) a', (a) => a.getAttribute('href') + '|' + a.textContent),
    /^https:\/\/www\.linkedin\.com\/search\/results\/people\/\?keywords=Abe%20%3CBold%3E%20Alpha%20Energy\|Find on LinkedIn ↗$/, 'no link on file: a people search');
  assert.equal(await page.$('#targets [data-oqdb="alpha"] bold'), null, 'names are text, never markup');
  const beta = await page.textContent('#targets [data-oqdb="beta"]');
  assert.match(beta, /Beta Pouch[\s\S]*Thin · 1 reachable[\s\S]*Best fit · may change[\s\S]*3 going/, 'the day’s own pick says it may change');
  assert.match(beta, /\+2 more, picked when the day opens[\s\S]*\+2 more next time/, 'people not named yet, and the ones past the day’s room');
  assert.doesNotMatch(alpha, /may change/, 'a planned brand doesn’t');
  assert.match(await page.textContent('#targets [data-oqdb="waity"]'), /Waity Water[\s\S]*Waits · 4 people · goes out Tue Dec 8[\s\S]*Wes West/, 'a waiting brand: who, and when instead');
  assert.match(await page.textContent('#targets [data-oqdb="nope"]'), /Nope Co[\s\S]*Won’t go out[\s\S]*Nobody on file yet\./, 'a blocked brand says why');
  // The rail's card, and what is away while a day is open.
  const rail = await page.textContent('#oq-today');
  assert.match(rail, /Thu Dec 3 · Best fit day\s*6 of 30\s*going[\s\S]*Brands\s*2[\s\S]*Planned, waiting\s*1[\s\S]*Won’t go out\s*1[\s\S]*Open spots\s*24/, 'the rail: the day’s numbers');
  assert.equal(await page.$eval('#oq-addbar', (el) => getComputedStyle(el).display), 'flex', 'the add box adds to this day');
  assert.match(await page.$eval('#oq-add', (el) => el.placeholder), /Add a brand to Thu Dec 3/, 'and says so');
  assert.equal(await page.$eval('#oq-new', (el) => getComputedStyle(el).display), 'none', '+ New brand is today’s: away');
  assert.deepEqual(await page.$$eval('#targets [data-oqdoff]', (els) => els.map((e) => e.getAttribute('data-oqdoff'))), ['alpha', 'waity', 'nope'], 'a planned brand can be taken off');
  assert.ok(await page.$('#targets [data-oqdkeep="beta"]') && await page.$('#targets [data-oqdpass="beta"]'), 'the day’s own pick: Keep or Pass');
  assert.equal(await page.textContent('#nextbest'), '', 'Brands not reached yet is today’s too');
  assert.equal(await page.$('#queue-head #fill20'), null, 'no Fill button on another day');
  assert.equal(calls.filter((c) => WRITES.test(c.fn)).length, writesBefore, 'looking at a day writes nothing');
  await shot('2-coming-day');
  console.log('✓ 2 a coming day: brands in order, every person, who waits and why, nothing written');

  // 3. A person opens their brand page; Back returns to the day -------------
  await page.click('#targets [data-oqdb="alpha"] .oqd-pn[data-focus="ca1"]');
  await page.waitForFunction(() => document.getElementById('brand').classList.contains('active'));
  assert.equal(calls.filter((c) => c.fn === 'getBrand').slice(-1)[0].args.brandId, 'alpha', 'the brand page opens');
  assert.deepEqual(await page.evaluate(() => [B_FOCUS && B_FOCUS.brandId, B_FOCUS && B_FOCUS.contactId]), ['alpha', 'ca1'], 'at that person');
  await page.goBack();
  await page.waitForFunction(() => document.getElementById('outreach').classList.contains('active'));
  await page.waitForSelector('#targets [data-oqdb="alpha"]');
  assert.deepEqual(await lit(), ['2026-12-03'], 'Back is still on Thursday');
  await page.click('#targets [data-oqdb="beta"] .oq-bname');
  await page.waitForFunction(() => document.getElementById('brand').classList.contains('active'));
  assert.equal(calls.filter((c) => c.fn === 'getBrand').slice(-1)[0].args.brandId, 'beta', 'a brand’s name opens its page');
  await page.goBack();
  await page.waitForSelector('#targets [data-oqdb="alpha"]');
  console.log('✓ 3 a name opens the brand page at them; Back returns to the day');

  // 4. A day gone by ----------------------------------------------------------
  await page.click('#oq-days [data-oqday="2026-12-01"]');
  await page.waitForSelector('#targets [data-oqdb="zest"]');
  assert.match(await page.textContent('#queue-head'), /^Went out Tue Dec 1\s*3 invited · 2 brands$/, 'the heading says what went out');
  assert.equal(await page.$('#queue-head [data-oqdchange]'), null, 'a day gone by can’t be changed');
  assert.equal(await page.$eval('#oq-addbar', (el) => getComputedStyle(el).display), 'none', 'no add box on a day gone by');
  assert.equal(await page.$('#targets [data-oqdoff]'), null, 'nor Take off');
  const zest = await page.textContent('#targets [data-oqdb="zest"]');
  assert.match(zest, /Zest Soda[\s\S]*2 invited[\s\S]*Zed Ray\s*Head of Partnerships\s*Accepted ✓[\s\S]*Zoe Day\s*Events Lead\s*Invited/, 'each person and what became of the invite');
  assert.match(await page.textContent('#targets [data-oqdb="yum"]'), /Yan Yu\s*No title on file\s*Replied ✓/);
  assert.match(await page.textContent('#oq-today'), /Tue Dec 1 · went out\s*3\s*invited[\s\S]*Brands\s*2/, 'the rail: what went out');
  await shot('3-past-day');
  // A list day, and a day with nothing on it.
  await page.click('#oq-days [data-oqday="2026-12-08"]');
  await page.waitForSelector('#targets [data-oqdb="gamma"]');
  assert.match(await page.textContent('#queue-head'), /Going out Tue Dec 8[\s\S]*This day takes only your week list — nothing is picked by itself\./, 'a week-list day says so');
  await page.click('#oq-days [data-oqday="2026-12-09"]');
  await page.waitForFunction(() => /Nothing is set to go out yet/.test(document.getElementById('targets').textContent));
  assert.match(await page.textContent('#targets'), /Add brands with the box above, or from Week plan\./, 'an empty day says how to fill it');
  await shot('4-empty-day');
  console.log('✓ 4 a day gone by: who was invited and what became of it; a list day; an empty day');

  // 5. Back to today; All targets ---------------------------------------------
  await page.click('#oq-days [data-oqday="2026-12-02"]');
  await page.waitForSelector('#targets .target[data-id="tq1"]');
  assert.deepEqual(await lit(), ['2026-12-02'], 'today’s button brings the live list back');
  assert.equal(await page.$eval('.chip[data-mode="today"]', (e) => e.classList.contains('active')), true, 'and the Today chip with it');
  assert.equal(await page.$eval('#oq-addbar', (el) => getComputedStyle(el).display), 'flex', 'the add box is back');
  assert.ok(await page.$('#queue-head #fill20'), 'so is today’s heading');
  await page.waitForSelector('#nextbest [data-nbq="nb1"]');
  assert.match(await page.textContent('#oq-today'), /Today[\s\S]*4 of 35/, 'the rail is today’s again');
  await page.click('#oq-days [data-oqday="2026-12-03"]');
  await page.waitForSelector('#targets [data-oqdb="alpha"]');
  await page.click('.chip[data-mode="today"]');
  await page.waitForSelector('#targets .target[data-id="tq1"]');
  assert.deepEqual(await lit(), ['2026-12-02'], 'the Today chip does the same');
  await page.click('.chip[data-mode="all"]');
  await page.waitForFunction(() => /All targets/.test(document.getElementById('queue-head').textContent));
  assert.deepEqual(await lit(), [], 'All targets lights no day');
  await page.click('#oq-days [data-oqday="2026-12-03"]');
  await page.waitForSelector('#targets [data-oqdb="alpha"]');
  assert.equal(await page.$eval('.chip[data-mode="all"]', (e) => e.classList.contains('active')), false, 'and a day takes All targets off');
  assert.equal(await page.$eval('#status-filters', (el) => getComputedStyle(el).display), 'none', 'its status chips too');
  console.log('✓ 5 today’s button and the Today chip bring the live list back; All targets lights no day');

  // 7. Refreshes ---------------------------------------------------------------
  // (before 6, which leaves the tab)
  assert.equal(dayCalls()[0].args.since, undefined, 'the first read sends no stamp');
  assert.ok(dayCalls().slice(1).every((c) => c.args.since === 's1'), 'every read after it sends the stamp it holds');
  let n = dayCalls().length;
  await page.evaluate(() => loadOutreach());
  for (let i = 0; i < 100 && dayCalls().length <= n; i++) await page.waitForTimeout(20);
  await page.waitForTimeout(80);
  assert.ok(await page.$('#targets [data-oqdb="alpha"]'), '{ unchanged } keeps the day on screen');
  // Something changed on the server: the day redraws by itself.
  days = DAYS();
  days.stamp = 's2';
  days.days[2].rows[0].people.push(person('Ada New', 'Head of Events', 'ca9', 'https://www.linkedin.com/in/ada'));
  days.days[2].rows[0].going = 4; days.days[2].people = 7;
  await page.evaluate(() => loadOutreach());
  await page.waitForFunction(() => /Ada New/.test(document.getElementById('targets').textContent));
  assert.match(await page.textContent('#queue-head'), /7 of 30 people/, 'the heading follows');
  assert.match(await chip('2026-12-03'), /7 people/, 'and its button');
  assert.equal(dayCalls().slice(-1)[0].args.since, 's1');
  // The picked day is gone (a new week): the live list, never a blank page.
  days = DAYS();
  days.stamp = 's3';
  days.days = days.days.filter((d) => d.date !== '2026-12-03');
  await page.evaluate(() => loadOutreach());
  await page.waitForSelector('#targets .target[data-id="tq1"]');
  assert.deepEqual(await lit(), ['2026-12-02'], 'a day that is gone falls back to today');
  assert.equal(await page.$('#oq-days [data-oqday="2026-12-03"]'), null);
  console.log('✓ 7 the stamp: unchanged keeps the day, new data redraws it, a day that is gone falls back to today');

  // 6. Change this day ----------------------------------------------------------
  days = DAYS();
  days.stamp = 's4';
  await page.evaluate(() => loadOutreach());
  await page.waitForSelector('#oq-days [data-oqday="2026-12-03"]');
  await page.click('#oq-days [data-oqday="2026-12-03"]');
  await page.waitForSelector('#queue-head [data-oqdchange="2026-12-03"]');
  await page.click('#queue-head [data-oqdchange="2026-12-03"]');
  await page.waitForFunction(() => document.getElementById('weekplan').classList.contains('active'));
  await page.waitForFunction(() => !!document.querySelector('#wp-days [data-wppick="2026-12-03"]'));
  assert.equal(await page.evaluate(() => WP.day), '2026-12-03', 'Week plan opens with that day picked');
  assert.equal(await page.$eval('#wp-days [data-wppick="2026-12-03"]', (e) => e.getAttribute('aria-pressed')), 'true', 'lit on the week board');
  console.log('✓ 6 Change this day opens Week plan on that day');

  // 9. A coming day changed in place ---------------------------------------------
  await page.evaluate(() => gotoView('outreach'));
  await page.waitForSelector('#targets [data-oqdb="alpha"]');
  const thu = () => days.days.find((d) => d.date === '2026-12-03');
  const bump = (c) => { days.stamp = days.stamp + c; };
  H.planRemoveBrand = ({ date, brandId }) => { const d = days.days.find((x) => x.date === date); d.rows = d.rows.filter((r) => r.id !== brandId); bump('r'); return { ok: true, unqueued: 0 }; };
  H.passBrandToday = ({ brandId }) => { thu().rows = thu().rows.filter((r) => r.id !== brandId); bump('p'); return { ok: true, passedUntil: '2027-01-02' }; };
  const ROWS = {
    alpha: () => going('alpha', 'Alpha Energy', 'energy', [person('Ann Able', 'VP Partnerships', 'ca1', 'https://www.linkedin.com/in/ann-able')]),
    beta: () => going('beta', 'Beta Pouch', 'nicotine', [person('Bo Best', 'Founder', 'cb1', 'https://www.linkedin.com/in/bo')]),
    delta: () => going('delta', 'Delta Drinks', 'energy', [person('Dee Dee', 'CMO', 'cd1', 'https://www.linkedin.com/in/dee'), person('Dan Do', 'Head of Partnerships', 'cd2', null)]),
  };
  H.planAddBrands = ({ date, brandIds }) => {
    const d = days.days.find((x) => x.date === date);
    const id = brandIds[0];
    const row = ROWS[id]();
    d.rows = d.rows.filter((r) => r.id !== id);
    d.rows.unshift(row);
    bump('a');
    return { results: [{ brandId: id, brandName: row.name, added: true, state: 'going', going: row.going }] };
  };
  H.searchPlanBrands = ({ q }) => ({ brands: /del/i.test(q) ? [{ id: 'delta', name: 'Delta Drinks', category: 'energy', action: 'add', text: 'Adds 2 to Thu Dec 3', fit: { score: 80 }, label: { kind: 'ready', reachable: 4, need: 4, onFile: 4 } }] : [] });
  const order = () => page.$$eval('#targets [data-oqsec="day"] > div', (els) => els.map((e) => e.getAttribute('data-oqdb') || 'gone:' + e.getAttribute('data-oqdgone')));
  assert.deepEqual(await order(), ['alpha', 'beta']);
  // Take off: the line stays where the brand was, with Undo.
  await page.click('#targets [data-oqdoff="alpha"]');
  await page.waitForSelector('#targets [data-oqdgone="alpha"]');
  assert.deepEqual(calls.filter((c) => c.fn === 'planRemoveBrand').map((c) => c.args), [{ date: '2026-12-03', brandId: 'alpha' }], 'Take off = off that day');
  assert.deepEqual(await order(), ['gone:alpha', 'beta'], 'the line keeps its place — the next click never lands on the brand below');
  assert.match(await page.textContent('#targets [data-oqdgone="alpha"]'), /Alpha Energy\s*Taken off Thu Dec 3 · its people go back to waiting\s*Undo/);
  // Undo puts it back on the day.
  await page.click('#targets [data-oqdundo="alpha"]');
  await page.waitForSelector('#targets [data-oqdb="alpha"]');
  assert.deepEqual(calls.filter((c) => c.fn === 'planAddBrands').slice(-1)[0].args, { date: '2026-12-03', brandIds: ['alpha'] }, 'Undo = back on that day');
  assert.equal(await page.$('#targets [data-oqdgone="alpha"]'), null, 'the line goes once it is back');
  // The day's own pick: Keep pins it, Pass takes it off for a month.
  await page.click('#targets [data-oqdkeep="beta"]');
  await page.waitForFunction(() => !document.querySelector('#targets [data-oqdkeep="beta"]'));
  assert.deepEqual(calls.filter((c) => c.fn === 'planAddBrands').slice(-1)[0].args, { date: '2026-12-03', brandIds: ['beta'] }, 'Keep = put it on the day');
  assert.ok(await page.$('#targets [data-oqdoff="beta"]'), 'kept, it can be taken off like any planned brand');
  days.days[2].rows.push(going('omega', 'Omega Gum', 'cpg', [person('Oz Oh', 'Founder', 'co1', null)], { how: 'auto' }));
  bump('o');
  await page.evaluate(() => oqdReload());
  await page.waitForSelector('#targets [data-oqdpass="omega"]');
  await page.click('#targets [data-oqdpass="omega"]');
  await page.waitForSelector('#targets [data-oqdgone="omega"]');
  assert.deepEqual(calls.filter((c) => c.fn === 'passBrandToday').map((c) => c.args), [{ brandId: 'omega' }], 'Pass = a month off outreach');
  assert.match(await page.textContent('#targets [data-oqdgone="omega"]'), /Passed — off outreach for a month/);
  assert.equal(await page.$('#targets [data-oqdgone="omega"] [data-oqdundo]'), null, 'a Pass is undone on the brand page, not here');
  // The add box adds to the day on screen.
  await page.fill('#oq-add', 'delta');
  await page.waitForSelector('#oq-results [data-oqadd="delta"]');
  assert.equal(calls.filter((c) => c.fn === 'searchPlanBrands').slice(-1)[0].args.date, '2026-12-03', 'it searches for that day');
  assert.equal(await page.textContent('#oq-results [data-oqadd="delta"]'), 'Add to Thu');
  await page.click('#oq-results [data-oqadd="delta"]');
  await page.waitForSelector('#targets [data-oqdb="delta"]');
  assert.deepEqual(calls.filter((c) => c.fn === 'planAddBrands').slice(-1)[0].args, { date: '2026-12-03', brandIds: ['delta'] }, 'Add = onto that day');
  assert.equal(calls.filter((c) => c.fn === 'queueBrandTargets').length, 0, 'never into today’s list');
  assert.match(await page.textContent('#targets [data-oqdb="delta"]'), /Dee Dee\s*CMO[\s\S]*Dan Do/, 'its people show at once');
  // A day given more than 35 (setDayLimit) says so.
  thu().limit = 100; thu().cap = 100; bump('l');
  await page.evaluate(() => oqdReload());
  await page.waitForFunction(() => /takes up to 100/.test(document.getElementById('queue-head').textContent));
  assert.match(await page.textContent('#queue-head'), /This day takes up to 100 — set just for Thu Dec 3 \(other days stay at 35\)\./);
  assert.doesNotMatch(await page.textContent('#queue-head'), /LinkedIn’s weekly limit leaves/, 'nothing cut short');
  await shot('6-change-day');
  console.log('✓ 9 a coming day changed in place: Take off + Undo, Keep, Pass, the add box; a 100 day says so');

  // A narrow screen: the row wraps, nothing runs off the side.
  await page.setViewportSize({ width: 430, height: 900 });
  await page.waitForTimeout(100);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), 'a phone: no sideways scroll');
  await shot('5-phone');
  assert.deepEqual(errors, [], 'no page errors: ' + errors.join(' | '));

  // 8. A site without the read ---------------------------------------------------
  daysOn = false;
  const old = await open(browser, base);
  await old.page.evaluate(() => gotoView('outreach'));
  await old.page.waitForSelector('#targets .target[data-id="tq1"]');
  await old.page.waitForTimeout(150);
  assert.equal(await old.page.$eval('#oq-days', (el) => el.hidden), true, 'no row');
  assert.match(await old.page.textContent('#queue-head'), /To send today/, 'the tab works as before');
  assert.deepEqual(old.errors, [], 'no page errors: ' + old.errors.join(' | '));
  console.log('✓ 8 without the read: no row, the tab as before');

  await browser.close();
  server.close();
  console.log('All outreach-days checks passed.');
}

main().catch((e) => { console.error(e); server.close(); process.exit(1); });
