// scripts/test-cold-list.js — Email → Cold email outreach (Leo, Dec 30 2026;
// src/lib/cold-list.ts) in Chromium against a fake /api/data: the counts, the
// two files (Instantly's own column names; who is on each), the ticks and the
// category, Instantly's file brought back, marking an upload and its Undo,
// who to take back out, the brand page link and the phone width.
//   NODE_PATH=$(npm root -g) node scripts/test-cold-list.js   (SHOTS=<dir> saves screenshots)
const http = require('http');
const fs = require('fs');
const os = require('os');
const path = require('path');
const assert = require('assert/strict');
const { chromium } = require('playwright');

const ROOT = path.join(__dirname, '..', 'public');
const NOW = new Date().toISOString();
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'cold-ui-'));
const person = (id, name, brandId, brandName, category, email, extra) => Object.assign({
  contactId: id, name, first: name.split(' ')[0], last: name.split(' ').slice(1).join(' '), title: 'Head of Partnerships', linkedinUrl: 'https://www.linkedin.com/in/' + id + '/',
  email, brandId, brandName, category, group: 'noaccept', lastAt: '2026-11-10T15:00:00Z', invitedAt: '2026-11-10T15:00:00Z', company: brandName, domain: 'example-' + brandId + '.com',
  pile: email ? 'ready' : 'find', tick: !!email, note: email ? 'Already on file' : '',
}, extra || {});
const S = { calls: [], marked: [], last: null, out: [], saved: [] };
const PEOPLE = () => [
  person('c1', 'Ann Lee', 'b1', 'Alpha Water', 'beverage', 'ann@example-b1.com', { title: 'VP, "Brand"' }),
  person('c2', 'Bo Chen', 'b1', 'Alpha Water', 'beverage', 'info@example-b1.com', { tick: false, note: 'A shared inbox, not a person' }),
  person('c3', 'Cy Young', 'b2', 'Hydra Mix', 'electrolytes', S.saved.includes('c3') ? 'cy@example-b2.com' : null),
  person('c4', 'Di Park', 'b3', 'Glow Co', 'beauty', 'di@example-b3.com'),
  person('c5', 'Ed Moss', 'b3', 'Glow Co', 'beauty', null),
  person('c6', 'Fay New', 'b4', 'Fresh Co', 'cpg', null, { pile: 'wait' }),
  person('c7', 'Gil Six', 'b1', 'Alpha Water', 'beverage', null, { pile: 'cap' }),
].filter((p) => !S.marked.includes(p.contactId));
const LINE = { line: 2, contactId: 'c3', name: 'Cy Young', brandName: 'Hydra Mix', email: 'cy@example-b2.com', verdict: 'valid', status: 'verified', score: null, action: 'save', why: 'Verified', tick: true };
const pv = () => ({ lines: [LINE], counts: { save: 1, ticked: 1 }, cols: { email: 'Email', status: 'Verification status', score: null, id: 'SB id' }, rows: 2, notFound: 1, expect: '1.x' });
const H = {
  getMe: () => ({ email: 'leo@example.com', name: 'Leo', owner: 'Leo', role: 'admin' }), listOwners: () => [], listActivations: () => [], getRateCard: () => ({}),
  zachTodo: () => ({ rows: [], people: [] }), getActionQueue: () => ({ count: 0, items: [] }), getDashboard: () => ({}), appVersion: () => ({ sha: 'test' }), getEmailStatus: () => ({ configured: false }),
  getBrand: (a) => ({ id: a.id || a.brandId, name: 'Alpha Water', category: 'beverage', tier: 'growth', contacts: [], targets: [], deals: [], notes: [] }),
  coldEmailList: () => {
    const people = PEOPLE(), n = (k) => people.filter((p) => p.pile === k).length;
    return { today: '2026-12-30', waitDays: 7, perBrand: 5, firstCategories: ['beverage', 'electrolytes'], people, takeOut: S.out, last: S.last,
      counts: { ready: n('ready'), find: n('find'), wait: n('wait'), cap: n('cap'), uploaded: S.marked.length, noName: 3, colleague: 12 } };
  },
  coldBoardLinks: (a) => ({ links: Object.fromEntries(a.ids.map((id) => [id, 'https://shows.example.com/?code=AB&p=' + id])) }),
  markInInstantly: (a) => { if (a.out) { S.out = []; return { marked: 1, out: true }; } S.marked = a.ids.slice(); S.last = { at: NOW, by: 'leo', count: a.ids.length, names: ['Ann Lee (Alpha Water)'] };
    S.out = [{ contactId: 'c1', name: 'Ann Lee', email: 'ann@example-b1.com', brandId: 'b1', brandName: 'Alpha Water', why: 'They accepted on LinkedIn — on Zach’s list now' }]; return { marked: a.ids.length }; },
  undoMarkInInstantly: () => { const n = S.marked.length; S.marked = []; S.last = null; return { removed: n }; },
  saveFoundEmails: (a) => { if (!a.confirm) return Object.assign({ preview: true }, pv()); S.saved = a.ids; return Object.assign({ applied: true, saved: 1, skipped: 0, brands: 1 }, pv()); },
};

const server = http.createServer((req, res) => {
  const file = path.join(ROOT, decodeURIComponent(req.url.split('?')[0]));
  if (!file.startsWith(ROOT) || !fs.existsSync(file) || !fs.statSync(file).isFile()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'Content-Type': file.endsWith('.html') ? 'text/html; charset=utf-8' : 'application/octet-stream' });
  res.end(fs.readFileSync(file));
});

// The page's file reader, as text: a tiny CSV parser for what it downloads.
function parseCsv(text) {
  const rows = []; let row = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; }
    else if (c === '"') q = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(cell); cell = ''; if (row.some((v) => v !== '')) rows.push(row); row = []; }
    else cell += c;
  }
  row.push(cell); if (row.some((v) => v !== '')) rows.push(row);
  return rows;
}

async function main() {
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + server.address().port;
  const browser = await chromium.launch(process.env.PLAYWRIGHT_BROWSERS_PATH || !fs.existsSync('/opt/pw-browsers/chromium') ? {} : { executablePath: '/opt/pw-browsers/chromium' });
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
  const errors = [], dialogs = [];
  let accept = true;
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('dialog', (d) => { dialogs.push(d.message()); accept ? d.accept() : d.dismiss(); });
  await page.route('**/*', async (route) => {
    const url = route.request().url();
    if (url.startsWith(base + '/api/data')) {
      const { fn, args } = JSON.parse(route.request().postData() || '{}');
      S.calls.push({ fn, args: args || {} });
      let body;
      try { body = { ok: true, data: H[fn] ? H[fn](args || {}) : {} }; }
      catch (e) { body = { ok: false, error: e.message }; }
      return route.fulfill({ contentType: 'application/json', body: JSON.stringify(body) });
    }
    if (!url.startsWith(base)) return route.abort();
    return route.continue();
  });
  const calls = (fn) => S.calls.filter((c) => c.fn === fn);
  let n = 0;
  const ok = (name) => { n++; console.log('  ok — ' + name); };
  const shot = async (name) => { if (process.env.SHOTS) await page.screenshot({ path: path.join(process.env.SHOTS, name + '.png'), fullPage: true }); };
  const num = (id) => page.$eval('#' + id, (e) => parseInt(e.textContent, 10));
  const grab = async (sel) => {
    await new Promise((r) => setTimeout(r, 300));
    const [dl] = await Promise.all([page.waitForEvent('download'), page.click(sel)]);
    const to = path.join(TMP, dl.suggestedFilename());
    await dl.saveAs(to);
    return { name: dl.suggestedFilename(), grid: parseCsv(fs.readFileSync(to, 'utf8')) };
  };

  await page.goto(base + '/app.html');
  await page.waitForFunction(() => typeof window.loadCold === 'function');
  await page.evaluate(() => gotoView('email-out'));
  await page.click('text="Cold email outreach"');
  await page.waitForSelector('#cold-list tbody tr');
  assert.equal(await page.textContent('#cold-out h1'), 'Cold email outreach');
  assert.deepEqual([await num('cold-n'), await num('cold-ready'), await num('cold-find'), await num('cold-up')], [5, 3, 2, 0]);
  assert.match(await page.textContent('#cold-left'), /1 invited less than 7 days ago · 1 past 5 people at a brand · 12 at brands where a colleague accepted .* · 3 whose name/);
  assert.equal((await page.$$('#cold-list tbody tr')).length, 5);
  ok('its own tab under Email: the counts, the people, who is left out');
  await shot('cold-1');

  let f = await grab('[data-cold="getfind"]');
  assert.equal(f.name, 'sb-cold-find-emails-2026-12-30.csv');
  assert.deepEqual(f.grid[0], ['First Name', 'Last Name', 'Company Name', 'Job Title', 'Website', 'LinkedIn', 'SB brand', 'SB category', 'SB id']);
  assert.deepEqual(f.grid.slice(1).map((r) => r[8]), ['c3', 'c5']);
  assert.ok(f.grid[0].every((h) => h.length <= 20), 'Instantly takes 20 characters a heading');
  ok('the file of people with no email, for an Instantly list');

  f = await grab('[data-cold="getsend"]');
  assert.equal(f.name, 'sb-cold-instantly-2026-12-30.csv');
  assert.deepEqual(f.grid[0], ['Email', 'First Name', 'Last Name', 'Company Name', 'Job Title', 'Website', 'LinkedIn', 'board_link', 'sb_id']);
  assert.deepEqual(f.grid.slice(1).map((r) => [r[0], r[8]]), [['ann@example-b1.com', 'c1'], ['di@example-b3.com', 'c4']]);
  assert.deepEqual(f.grid[1].slice(1, 5).concat(f.grid[1][7]), ['Ann', 'Lee', 'Alpha Water', 'VP, "Brand"', 'https://shows.example.com/?code=AB&p=c1']);
  ok('the campaign file: every row has an email, a shared inbox stays out, their own board link is on it');

  await page.selectOption('#cold-cat', 'first');
  assert.deepEqual([await num('cold-ready'), await num('cold-find')], [2, 1]);
  await page.check('[data-coldtick="c2"]');
  f = await grab('[data-cold="getsend"]');
  assert.equal(f.name, 'sb-cold-instantly-drinks-hydration-2026-12-30.csv');
  assert.deepEqual(f.grid.slice(1).map((r) => r[8]), ['c1', 'c2']);
  await page.fill('#cold-q', 'hydra');
  assert.equal((await page.$$('#cold-list tbody tr')).length, 1);
  await page.fill('#cold-q', '');
  ok('drinks & hydration alone, a tick by hand, the find box');

  fs.writeFileSync(path.join(TMP, 'back.csv'), 'Email,SB id\ncy@example-b2.com,c3\n');
  await page.setInputFiles('#cold-file', path.join(TMP, 'back.csv'));
  await page.waitForSelector('#cold-pv #fe-save');
  assert.match(await page.textContent('#cold-pv'), /1 Instantly found nothing for/);
  assert.equal(calls('saveFoundEmails')[0].args.tool, 'Instantly');
  await page.click('#fe-save');
  await page.waitForFunction(() => parseInt(document.getElementById('cold-find').textContent, 10) === 0);
  assert.equal(await num('cold-ready'), 3);
  assert.match(await page.textContent('#cold-pv'), /Saved 1 email/);
  ok('Instantly’s file back: shown first, saved, and they move to Have an email');

  accept = false;
  await page.click('[data-cold="mark"]');
  assert.equal(calls('markInInstantly').length, 0);
  accept = true;
  await page.click('[data-cold="mark"]');
  await page.waitForSelector('#cold-takeout');
  assert.deepEqual(calls('markInInstantly')[0].args.ids, ['c1', 'c2'], 'the people on the file last downloaded, not the one found since');
  assert.equal(await num('cold-up'), 2);
  assert.match(await page.textContent('#cold-takeout'), /Take 1 person out of Instantly.*Ann Lee · Alpha Water · ann@example-b1\.com — They accepted on LinkedIn/s);
  await shot('cold-2');
  await page.click('[data-cold="out"]');
  await page.waitForFunction(() => !document.getElementById('cold-takeout'));
  await page.click('[data-cold="undo"]');
  await page.waitForFunction(() => parseInt(document.getElementById('cold-up').textContent, 10) === 0);
  assert.match(dialogs[dialogs.length - 1], /Put 2 people back on this list\?[^]*Ann Lee[^]*doesn’t take them out of Instantly/);
  ok('marking an upload, who to take back out, and Undo naming who comes back');

  await page.setViewportSize({ width: 390, height: 800 });
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), 'no sideways scroll');
  await shot('cold-phone');
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.click('#cold-list [data-brand="b1"]');
  await page.waitForFunction(() => document.getElementById('brand') && document.getElementById('brand').classList.contains('active'));
  assert.deepEqual(errors, []);
  ok('fits a phone; a name opens the brand page; no page errors');

  await browser.close();
  server.close();
  console.log('\ncold email outreach page: all ' + n + ' passed');
}
main().catch((e) => { console.error(e); process.exit(1); });
