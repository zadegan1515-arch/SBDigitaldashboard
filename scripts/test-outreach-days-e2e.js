// scripts/test-outreach-days-e2e.js — Outreach → LinkedIn's row of days
// (Leo, Dec 1 2026: "click on Tuesday, Wednesday, or Thursday of this week or
// of next week … to see what people are going out and what brands are going
// out") against the real /api/data handlers on a local `next dev` and a
// throwaway Postgres (wiped):
//
//   1. getOutreachDays lists this week's and next week's sending days — a
//      day gone by, today when it sends, the coming ones — plus an extra day
//      Leo opened, and a day he took off says so.
//   2. A coming day is the Schedule's own answer for it: the same brands in
//      the same order, the same people going, the same brand waiting past
//      the day's room and the same reason for one that won't go.
//   3. Everyone is named (a ten-person brand names ten, the Schedule's card
//      six), each with their own LinkedIn link and contact.
//   4. The days the Schedule has no column for (nothing planned) hold only
//      the day's own picks, within the day's room, and no brand twice.
//   5. A day gone by: the invites dated that day by brand, whatever became
//      of them since; a non-sending day with sends shows too.
//   6. The Schedule's own read is untouched: six names a card, no extra
//      days, and the server-only options never come from the wire.
//   7. It only reads (no row, plan or Claude action written), and answers
//      { unchanged } to the stamp it gave.
//   8. One day can take more (setDayLimit — Leo, Dec 15 2026: "i want to do
//      100 invites tomorrow"): that day's planned brands stop waiting, the
//      Schedule, Plan my week and the row say its number, the other days stay
//      at 35, and back to 35 the brands wait again; a day gone by, a day off
//      and more than LinkedIn's week are refused.
//
// Run: E2E_DATABASE_URL=$(bash scripts/e2e-postgres.sh) node scripts/test-outreach-days-e2e.js
// As another weekday (scripts/e2e-clock.js): E2E_SHIFT_DAYS=2 … node scripts/test-outreach-days-e2e.js
const path = require('path');
const { spawn, execSync } = require('child_process');
const assert = require('assert/strict');

const DB = process.env.E2E_DATABASE_URL || '';
let host = '';
try { host = new URL(DB).hostname; } catch (e) {}
if (!['localhost', '127.0.0.1', '::1', '[::1]'].includes(host)) {
  console.error('E2E_DATABASE_URL must be a throwaway Postgres on this machine (it gets wiped). ' +
    'In Claude\'s cloud sessions: E2E_DATABASE_URL=$(bash scripts/e2e-postgres.sh) node scripts/test-outreach-days-e2e.js');
  process.exit(1);
}

const ROOT = path.join(__dirname, '..');
const PORT = Number(process.env.E2E_PORT || 3489);
const BASE = 'http://127.0.0.1:' + PORT;
const DASHBOARD_TOKEN = 'e2e-dashboard-token-0123456789abcdef';
// The clock the server runs on (scripts/e2e-clock.js): now + this many days.
const SHIFT = Math.round(Number(process.env.E2E_SHIFT_DAYS || 0)) * 864e5;
const now = () => new Date(Date.now() + SHIFT);

const post = (fn, args) => fetch(BASE + '/api/data', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + DASHBOARD_TOKEN },
  body: JSON.stringify({ fn, args: args || {} }),
});
const data = async (fn, args) => {
  const r = await post(fn, args);
  const j = await r.json().catch(() => ({ ok: false, error: 'HTTP ' + r.status }));
  if (!j.ok) throw new Error(fn + ': ' + (j.error || r.status));
  return j.data;
};

const nyKey = (d) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(d);
const shift = (key, n) => new Date(new Date(key + 'T12:00:00Z').getTime() + n * 864e5).toISOString().slice(0, 10);
const dow = (key) => new Date(key + 'T12:00:00Z').getUTCDay();
const noonNY = (key) => new Date(key + 'T17:00:00Z');
const label = (key) => new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', weekday: 'short', month: 'short', day: 'numeric' }).format(new Date(key + 'T12:00:00Z')).replace(',', '');

let n = 0;
const ok = (name) => { n++; console.log('  ok — ' + name); };

(async () => {
  let server = null, prisma = null;
  try {
    const env = { ...process.env, DATABASE_URL: DB };
    execSync('npx prisma db push --force-reset --accept-data-loss --skip-generate', { cwd: ROOT, env, stdio: 'pipe' });
    const { PrismaClient } = require('@prisma/client');
    prisma = new PrismaClient({ datasources: { db: { url: DB } } });

    const clock = SHIFT ? ((process.env.NODE_OPTIONS || '') + ' --require ' + path.join(__dirname, 'e2e-clock.js')).trim() : process.env.NODE_OPTIONS;
    server = spawn('npx', ['next', 'dev', '-p', String(PORT)], {
      cwd: ROOT, detached: true, stdio: ['ignore', 'pipe', 'pipe'],
      env: { ...env, DASHBOARD_TOKEN, NEXTAUTH_SECRET: 'e2e-only', NEXT_TELEMETRY_DISABLED: '1', ...(clock ? { NODE_OPTIONS: clock } : {}) },
    });
    let log = '';
    server.stdout.on('data', d => { log += d; });
    server.stderr.on('data', d => { log += d; });
    const t0 = Date.now();
    for (;;) {
      try { await data('categoryReach'); break; } catch (e) {}
      if (Date.now() - t0 > 240000) throw new Error('next dev never answered:\n' + log.slice(-3000));
      await new Promise(r => setTimeout(r, 1500));
    }
    const today = nyKey(now());
    assert.equal((await data('getOutreachPlan', {})).today, today, 'the server and the test agree on today');
    ok('the dashboard runs locally (' + Math.round((Date.now() - t0) / 1000) + ' s to first answer); today is ' + label(today));

    // ---- the calendar, worked out here by itself --------------------------
    const mon = shift(today, dow(today) === 0 ? -6 : 1 - dow(today));
    const week = (start) => Array.from({ length: 7 }, (_, i) => shift(start, i));
    const tueThu = (k) => [2, 3, 4].includes(dow(k));
    const thisWeek = week(mon), nextWeek = week(shift(mon, 7));
    const coming = [...thisWeek, ...nextWeek].filter(k => k > today && tueThu(k));
    const gone = thisWeek.filter(k => k < today && tueThu(k));
    assert.ok(coming.length >= 3, 'next week alone has three days to come');

    // ---- a roster ------------------------------------------------------------
    const M = 100000000;   // $1M in cents
    const TITLES = ['Head of Partnerships', 'Brand Manager', 'Marketing Director', 'Events Lead', 'VP Marketing', 'Sponsorship Manager',
      'Director of Brand Partnerships', 'Senior Brand Manager', 'Experiential Marketing Lead', 'Field Marketing Manager', 'Partnerships Manager', 'Head of Events'];
    const mk = async (id, name, category, facts = {}, people = 3, noLink = []) => {
      await prisma.brand.create({ data: { id, name, category, tier: 'growth', liMembers: 120, usStatus: 'yes', ...facts } });
      for (let i = 0; i < people; i++) {
        await prisma.contact.create({ data: {
          id: id + '_c' + i, brandId: id, name: name + ' P' + i, title: TITLES[i % TITLES.length],
          linkedinUrl: noLink.includes(i) ? null : 'https://www.linkedin.com/in/' + id + '-' + i,
          email: noLink.includes(i) ? id + i + '@example.com' : null, isDecisionMaker: i === 0,
        } });
      }
    };
    // Forty brands nobody has reached, for the days to pick by themselves
    // (a day takes about ten of them; the planned days leave some for next week).
    for (let i = 0; i < 40; i++) await mk('n' + i, 'Nova ' + String(i).padStart(2, '0'), i % 2 ? 'beauty' : 'cpg', { salesCents: BigInt((400 - i * 8) * M) });
    // Planned by hand: a big company (works ten people), ten more brands of
    // three (too many for one day's 35), one with nobody on file, one whose
    // second person has no LinkedIn link.
    await mk('big', 'Big Brew', 'cpg', { liMembers: 900, salesCents: BigInt(300 * M) }, 12);
    for (let i = 0; i < 10; i++) await mk('p' + i, 'Pinned ' + i, 'cpg', { salesCents: BigInt(50 * M) }, 4);
    await mk('empty', 'Empty Co', 'cpg', {}, 0);
    await mk('link', 'Linkless Lane', 'cpg', { salesCents: BigInt(40 * M) }, 3, [1]);
    const d1 = coming[0], d2 = coming[1];
    const setting = async (key, value) => {
      const v = JSON.stringify(value);
      await prisma.setting.upsert({ where: { key }, create: { key, value: v }, update: { value: v } });
    };
    await setting('outreachPlan', {
      [d1]: { category: null, brandIds: ['big', 'p0', 'p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7', 'p8', 'p9', 'empty'] },
      [d2]: { category: null, brandIds: ['link'] },
    });
    // What went out earlier this week (when the week has days gone by): two
    // at Sent One — one accepted since — then one at Sent Two, withdrawn
    // since; and one logged on the Monday, which is no sending day.
    await mk('s1', 'Sent One', 'cpg', {}, 3);
    await mk('s2', 'Sent Two', 'cpg', {}, 2);
    const sendOn = async (day, hour, brandId, i, status) => prisma.target.create({ data: {
      brandId, contactId: brandId + '_c' + i, status, fitScore: 50,
      sentAt: new Date(noonNY(day).getTime() + hour * 36e5),
    } });
    const lastGone = gone[gone.length - 1] || null;
    if (lastGone) {
      await sendOn(lastGone, 0, 's1', 0, 'accepted');
      await sendOn(lastGone, 2, 's2', 0, 'withdrawn');
      await sendOn(lastGone, 1, 's1', 1, 'sent');
    }
    const monSent = mon < today;
    if (monSent) await sendOn(mon, 0, 's1', 2, 'sent');

    // ---- 1. the row ------------------------------------------------------------
    const before = { targets: await prisma.target.count(), plan: (await prisma.setting.findUnique({ where: { key: 'outreachPlan' } })).value };
    let od = await data('getOutreachDays', {});
    const sched = await data('getOutreachPlan', {});
    assert.equal(od.today, today);
    assert.equal(od.limit, 35);
    const row = od.days.map(d => [d.date, d.which, d.when]);
    const want = [
      ...(monSent ? [[mon, 'this', 'past']] : []),
      ...gone.map(k => [k, 'this', 'past']),
      ...(tueThu(today) ? [[today, 'this', 'today']] : []),
      ...coming.map(k => [k, k < nextWeek[0] ? 'this' : 'next', 'coming']),
    ];
    assert.deepEqual(row, want, 'this week and next, in date order');
    assert.deepEqual(od.days.map(d => d.label), od.days.map(d => label(d.date)), 'each named as the Schedule names days');
    ok('the row: ' + od.days.map(d => d.label + ' (' + d.when + ')').join(', '));

    // An extra day Leo opened shows; a day he took off says off.
    const extra = [...thisWeek, ...nextWeek].find(k => k > today && [1, 5].includes(dow(k)));
    const offDay = coming[coming.length - 1];
    await data('setExtraSendingDay', { date: extra, on: true });
    await setting('outreachSkipDays', { [offDay]: { at: now().toISOString(), by: 'Leo', to: null, wasExtra: false, opened: false, pins: [], category: null, moved: [] } });
    od = await data('getOutreachDays', {});
    const byDate = () => new Map(od.days.map(d => [d.date, d]));
    assert.deepEqual([byDate().get(extra).when, byDate().get(extra).extra], ['coming', true], 'an extra sending day is in the row');
    assert.deepEqual(Object.keys(byDate().get(offDay)).sort(), ['date', 'label', 'when', 'which'], 'a day taken off carries nothing else');
    assert.equal(byDate().get(offDay).when, 'off', 'and says off');
    await data('setExtraSendingDay', { date: extra, on: false });
    await setting('outreachSkipDays', {});
    od = await data('getOutreachDays', {});
    assert.deepEqual(od.days.map(d => [d.date, d.which, d.when]), want, 'both taken back: the row as before');
    ok('an extra day shows as a sending day; a day taken off says so');

    // ---- 2. a coming day is the Schedule's own answer -------------------------
    const cur = await data('getOutreachPlan', {});
    const schedDay = (k) => cur.days.find(d => d.date === k);
    for (const k of [d1, d2]) {
      const mine = byDate().get(k), theirs = schedDay(k);
      assert.ok(theirs, 'the Schedule shows ' + k);
      const planned = mine.rows.filter(r => r.how === 'planned'), auto = mine.rows.filter(r => r.how === 'auto');
      assert.deepEqual(planned.map(r => r.id), theirs.pinned.map(p => p.id), k + ': the planned brands in plan order');
      assert.deepEqual(planned.map(r => r.state), theirs.pinned.map(p => (p.state === 'going' ? (p.waits ? 'waits' : 'going') : 'blocked')), k + ': going, waiting or not going, as the Schedule says');
      assert.deepEqual(planned.map(r => r.going), theirs.pinned.map(p => (p.state === 'going' ? p.going : 0)), k + ': the same number each');
      assert.deepEqual(auto.map(r => [r.id, r.going]), theirs.brands.map(b => [b.id, b.going]), k + ': the day’s own picks, the same');
      assert.equal(mine.people, theirs.total, k + ': the same people in all');
      assert.equal(mine.cap, theirs.cap, k + ': the same room');
      assert.equal(mine.brands, mine.rows.filter(r => r.state === 'going').length);
      assert.ok(mine.people <= 35, k + ': never past the day’s 35');
    }
    const day1 = byDate().get(d1);
    const waits = day1.rows.filter(r => r.state === 'waits');
    assert.ok(waits.length >= 1, 'ten people at Big Brew and ten more brands don’t fit one day: ' + JSON.stringify(day1.rows.map(r => [r.id, r.state, r.going])));
    assert.ok(waits.every(r => r.waitsTo === coming[1] && r.people.length === r.going), 'a waiting brand names its people and the day it moves to');
    assert.equal(day1.waiting, waits.length);
    const emptyRow = day1.rows.find(r => r.id === 'empty');
    assert.deepEqual([emptyRow.state, emptyRow.going, emptyRow.people.length, day1.blocked], ['blocked', 0, 0, 1], 'a brand with nobody on file won’t go');
    assert.equal(emptyRow.why, schedDay(d1).pinned.find(p => p.id === 'empty').reasonText, 'and says why, in the Schedule’s words');
    ok('a coming day: the Schedule’s brands, order, numbers, who waits (' + waits.map(r => r.name).join(', ') + ') and why one won’t go');

    // ---- 3. everyone named, each with their own link ---------------------------
    const big = day1.rows.find(r => r.id === 'big');
    const bigCard = schedDay(d1).pinned.find(p => p.id === 'big');
    assert.equal(big.going, 10, 'a big company works ten');
    assert.equal(big.people.length, 10, 'all ten are named');
    assert.equal(bigCard.people.length, 6, 'the Schedule’s card still names six');
    assert.deepEqual(big.people.slice(0, 6).map(p => [p.name, p.title]), bigCard.people.map(p => [p.name, p.title]), 'the same people, in the same order');
    const contacts = new Map((await prisma.contact.findMany()).map(c => [c.id, c]));
    for (const d of od.days.filter(x => x.when === 'coming')) {
      for (const r of d.rows) for (const p of r.people) {
        const c = contacts.get(p.contactId);
        assert.ok(c && c.brandId === r.id && c.name === p.name, d.date + ' ' + r.name + ': ' + p.name + ' is their own contact');
        assert.equal(p.linkedinUrl, c.linkedinUrl, p.name + ': their own link');
        assert.equal(p.title, c.title);
      }
    }
    const linkless = byDate().get(d2).rows.find(r => r.id === 'link');
    assert.equal(linkless.state, 'going');
    assert.ok(linkless.people.some(p => p.linkedinUrl === null) || linkless.people.every(p => p.contactId !== 'link_c1'), 'someone with no LinkedIn link has none here either');
    ok('everyone is named (ten at Big Brew, the Schedule’s card six), each with their own contact and link');

    // ---- 4. days the Schedule has no column for ---------------------------------
    // (From a Thursday on, the Schedule's next three sending days are all of
    // next week, so every coming day already has a column.)
    const noColumn = coming.filter(k => !schedDay(k));
    assert.equal(noColumn.length > 0, coming.length > cur.days.filter(d => d.date > today).length, 'the days past the Schedule’s columns: ' + JSON.stringify(cur.days.map(d => d.date)));
    const seen = new Map();
    for (const d of od.days.filter(x => x.when === 'coming')) {
      for (const r of d.rows) {
        assert.ok(!seen.has(r.id), r.name + ' is on one day only (' + seen.get(r.id) + ', ' + d.date + ')');
        seen.set(r.id, d.date);
      }
    }
    for (const k of noColumn) {
      const d = byDate().get(k);
      assert.ok(d.rows.every(r => r.how === 'auto' && r.state === 'going'), k + ': only the day’s own picks');
      assert.ok(d.people <= d.cap && d.cap <= 35, k + ': within the day’s room');
      assert.equal(d.people, d.rows.reduce((t, r) => t + r.going, 0));
    }
    if (noColumn.length) assert.ok(noColumn.some(k => byDate().get(k).rows.length > 0), 'Best fit has brands left for at least one of them');
    assert.ok(Object.keys(od.labels).length > 0 && [...seen.keys()].filter(id => id !== 'empty').every(id => od.labels[id]), 'each brand carries its contacts label');
    ok(noColumn.length
      ? 'the unplanned days (' + noColumn.map(label).join(', ') + ') hold only the day’s own picks, within its room, no brand twice'
      : 'every coming day is already a Schedule column today; no brand is on two days');

    // ---- 5. a day gone by ----------------------------------------------------------
    if (lastGone) {
      const g = byDate().get(lastGone);
      assert.deepEqual([g.when, g.people, g.brands], ['past', 3, 2], 'everyone invited that day');
      assert.deepEqual(g.rows.map(r => [r.id, r.how, r.state, r.going]), [['s1', 'sent', 'sent', 2], ['s2', 'sent', 'sent', 1]], 'by brand, in the order they went');
      assert.deepEqual(g.rows[0].people.map(p => [p.name, p.status, p.contactId, p.linkedinUrl]),
        [['Sent One P0', 'accepted', 's1_c0', 'https://www.linkedin.com/in/s1-0'], ['Sent One P1', 'sent', 's1_c1', 'https://www.linkedin.com/in/s1-1']], 'each person with what became of the invite');
      assert.equal(g.rows[1].people[0].status, 'withdrawn', 'one withdrawn since still went out that day');
      for (const k of gone.filter(x => x !== lastGone)) assert.deepEqual([byDate().get(k).people, byDate().get(k).rows.length], [0, 0], k + ': a sending day nothing went out on');
      const sb = await data('sentByCompany', { from: lastGone });
      assert.deepEqual(g.rows.map(r => [r.id, r.going]), sb.companies.map(c => [c.brandId, c.people]), 'the same as What went out for that day');
      if (monSent) assert.deepEqual([byDate().get(mon).when, byDate().get(mon).people], ['past', 1], 'a Monday with an invite logged shows, though nothing is planned on Mondays');
      ok('a day gone by (' + label(lastGone) + '): who was invited, by brand, with what became of each');
    } else {
      ok('no sending day of this week has gone by yet (' + label(today) + ') — run with E2E_SHIFT_DAYS to see one');
    }
    if (tueThu(today)) {
      const t = byDate().get(today);
      assert.deepEqual([t.when, 'rows' in t, typeof t.people, typeof t.sent, t.limit], ['today', false, 'number', 'number', 35], 'today is a count — the tab’s own list is the live one');
      ok('today is in the row as a count only');
    }

    // ---- 6. the Schedule's own read is untouched --------------------------------
    assert.ok(!('moreDays' in cur), 'no extra days in the Schedule’s answer');
    assert.ok(cur.days.every(d => [...d.pinned, ...d.brands].every(b => (b.people || []).length <= 6)), 'six names a card');
    const wire = await data('getOutreachPlan', { __weeks: true, __full: true });
    assert.ok(!('moreDays' in wire) && wire.days.find(d => d.date === d1).pinned.find(p => p.id === 'big').people.length === 6, 'the server’s own options never come from the wire');
    assert.deepEqual(cur.days.map(d => [d.date, d.total, d.pinned.map(p => p.id), d.brands.map(b => b.id)]),
      sched.days.map(d => [d.date, d.total, d.pinned.map(p => p.id), d.brands.map(b => b.id)]), 'the Schedule reads the same before and after the row was read');
    ok('the Schedule’s read is as it was: six names, its own days, no option from the wire');

    // ---- 7. it only reads; the stamp ----------------------------------------------
    assert.equal(await prisma.target.count(), before.targets, 'no outreach row made');
    assert.equal((await prisma.setting.findUnique({ where: { key: 'outreachPlan' } })).value, before.plan, 'the plan as it was');
    assert.equal(await prisma.claudeAction.count({ where: { fn: 'getOutreachDays' } }), 0, 'a read is never one of Claude’s changes');
    assert.ok(od.stamp, 'a stamp');
    assert.deepEqual(await data('getOutreachDays', { since: od.stamp }), { unchanged: true, stamp: od.stamp }, 'the same stamp back: unchanged');
    await prisma.contact.update({ where: { id: 'link_c0' }, data: { title: 'Chief Partnerships Officer' } });
    const od2 = await data('getOutreachDays', { since: od.stamp });
    assert.ok(!od2.unchanged && od2.stamp !== od.stamp, 'a changed person: the whole answer again');
    assert.ok(od2.days.find(d => d.date === d2).rows.find(r => r.id === 'link').people.some(p => p.title === 'Chief Partnerships Officer'), 'with their new title');
    const r1 = await post('getOutreachDays', {});
    assert.match(r1.headers.get('server-timing') || '', /^getOutreachDays;dur=\d+$/);
    ok('nothing written; { unchanged } to its own stamp, the whole answer after a change');

    // ---- 8. one day takes more ------------------------------------------------------
    const waitsOn = (plan, k) => plan.days.find(d => d.date === k).pinned.filter(p => p.waits).map(p => p.id)
    assert.ok(waitsOn(await data('getOutreachPlan', {}), d1).length >= 1, 'at 35, brands wait on ' + d1)
    const set = await data('setDayLimit', { date: d1, limit: 100 })
    assert.deepEqual([set.ok, set.before, set.limit, set.days.map(d => [d.date, d.limit])], [true, 35, 100, [[d1, 100]]])
    const p100 = await data('getOutreachPlan', {})
    const day100 = p100.days.find(d => d.date === d1)
    assert.equal(day100.limit, 100, 'the Schedule says the day’s number')
    assert.deepEqual(waitsOn(p100, d1), [], 'nothing waits once the day takes 100: ' + JSON.stringify(day100.pinned.map(p => [p.id, p.going, p.waits])))
    assert.ok(day100.total > 35 && day100.total <= 100, 'more than 35 go: ' + day100.total)
    assert.ok(day100.cap > 35, 'the day’s room is past 35 (what LinkedIn’s week leaves it): ' + day100.cap)
    assert.ok(p100.days.filter(d => d.date !== d1).every(d => d.limit === 35), 'every other day stays at 35')
    const od100 = await data('getOutreachDays', {})
    const row100 = od100.days.find(d => d.date === d1)
    assert.deepEqual([row100.limit, row100.waiting, od100.limit], [100, 0, 35], 'the row: that day 100, the normal day 35')
    assert.equal(row100.cap, day100.cap, 'the same room as the Schedule')
    const pw = await data('planWeek', {})
    const pwDay = (pw.days || []).find(d => d.date === d1)
    if (pwDay) assert.equal(pwDay.over, Math.max(0, pwDay.total - 100), 'Plan my week counts the day against its own number')
    assert.equal(await prisma.claudeAction.count({ where: { fn: 'setDayLimit' } }), 1, 'a change Claude made is kept for Claude’s day')
    assert.match((await prisma.claudeAction.findFirst({ where: { fn: 'setDayLimit' } })).text, /sends up to 100 \(was 35\)/)
    // Refused: a day gone by, a day nothing goes out, past LinkedIn's week.
    for (const [args, re] of [
      [{ date: shift(today, -1), limit: 100 }, /today or a coming day/],
      [{ date: [...thisWeek, ...nextWeek].find(k => k > today && dow(k) === 6) || shift(today, 7 - ((dow(today) + 1) % 7)), limit: 50 }, /isn't a sending day/],
      [{ date: d1, limit: 101 }, /1 to 100/],
    ]) {
      const r = await post('setDayLimit', args)
      const j = await r.json()
      assert.ok(j.ok === false || (j.data && j.data.ok === false), 'refused: ' + JSON.stringify(args))
      assert.match(j.error || j.data.error, re)
    }
    // Back to 35: the same brands wait again.
    const back = await data('setDayLimit', { date: d1, limit: null })
    assert.deepEqual([back.limit, back.days], [35, []])
    assert.ok(waitsOn(await data('getOutreachPlan', {}), d1).length >= 1, 'back at 35, they wait again')
    ok('one day takes 100: nothing waits, the Schedule and the row say so, other days stay at 35; refused for a day gone by, a day off, past the week')

    // Today at 100: its planned brands go into today's list past the 35
    // (what the LinkedIn tab stamps the morning of a 100 day).
    if (tueThu(today)) {
      const planRow = await prisma.setting.findUnique({ where: { key: 'outreachPlan' } })
      const plan = JSON.parse(planRow.value)
      const ids = (p100.days.find(d => d.date === d1).pinned || []).filter(p => p.state === 'going').map(p => p.id)
      const want = (p100.days.find(d => d.date === d1).pinned || []).filter(p => p.state === 'going').reduce((t, p) => t + p.going, 0)
      assert.ok(want > 35, 'more than 35 people on the day: ' + want)
      plan[today] = { category: null, brandIds: ids }
      plan[d1] = { category: plan[d1]?.category ?? null, brandIds: [] }
      await setting('outreachPlan', plan)
      await data('setDayLimit', { date: today, limit: 100 })
      const tq = await data('getTodayQueue', {})
      const listed = await prisma.target.count({ where: { brandId: { in: ids }, queuedFor: { not: null }, status: { in: ['queued', 'drafted'] } } })
      assert.equal(tq.cap, 100, 'today’s list says 100')
      assert.deepEqual(tq.plannedWaiting || [], [], 'no planned brand waits')
      assert.equal(listed, want, 'every planned brand’s people are in today’s list: ' + listed + ' of ' + want)
      ok('today at 100: all ' + want + ' people from ' + ids.length + ' planned brands go into today’s list')
    }

    console.log(n + ' checks passed');
  } finally {
    if (prisma) await prisma.$disconnect();
    if (server) { try { process.kill(-server.pid, 'SIGTERM'); } catch (e) {} }
  }
})().catch((e) => { console.error('FAILED:', e.message); process.exit(1); });
