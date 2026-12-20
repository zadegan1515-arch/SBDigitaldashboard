// scripts/test-week-plan-e2e.js — Outreach → Week plan (Leo, Oct 18 2026)
// against the real handlers and a throwaway Postgres (wiped):
//
//   • the list = the brands a Best fit day would pick, best Brand Fit
//     first — never a brand reached, archived, a held giant or a Skip
//     category — up to its number; hand adds count toward it; one taken off
//     stays off until put back;
//   • Pass = a month (Leo, Nov 16 2026): a passed brand is off the list and
//     off its day until the Pass ends — one added by hand too, and it is
//     still his after; putting it on the list by hand ends the Pass;
//   • the spread: a preview writes nothing; each brand on one day, every
//     day within its room, the top three on three different days; Apply
//     pins exactly the preview and those days take only the list — no
//     automatic rows, nothing off theme, Plan my week leaves them alone, the
//     Fill box offers the list;
//   • Undo takes the spread back off and the days fill with Best fit again;
//   • today kept to the list: nothing automatic in today's list, Fill to 30
//     takes from the list (top first), and Best fit again once let go;
//   • Reach out again: a brand reached a week+ ago that nobody answered,
//     with decision makers never contacted, is recommended (not under a
//     week, not after an accept); reachAgain puts exactly those people on
//     the day (chosen), refuses under a week, and onto today queues them;
//   • people outside the US stay out of the normal queue's picks unless the
//     company is based abroad, and a hand pick of one is flagged.
//
// Run: E2E_DATABASE_URL=$(bash scripts/e2e-postgres.sh) node scripts/test-week-plan-e2e.js
const path = require('path');
const { spawn, execSync } = require('child_process');
const assert = require('assert/strict');

const DB = process.env.E2E_DATABASE_URL || '';
let host = '';
try { host = new URL(DB).hostname; } catch (e) {}
if (!['localhost', '127.0.0.1', '::1', '[::1]'].includes(host)) {
  console.error('E2E_DATABASE_URL must be a throwaway Postgres on this machine (it gets wiped). ' +
    'In Claude\'s cloud sessions: E2E_DATABASE_URL=$(bash scripts/e2e-postgres.sh) node scripts/test-week-plan-e2e.js');
  process.exit(1);
}

const ROOT = path.join(__dirname, '..');
const PORT = Number(process.env.E2E_PORT || 3471);
const BASE = 'http://127.0.0.1:' + PORT;
const DASHBOARD_TOKEN = 'e2e-dashboard-token-0123456789abcdef';
const M = 1000000 * 100; // $1M in cents

const data = async (fn, args) => {
  const r = await fetch(BASE + '/api/data', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + DASHBOARD_TOKEN },
    body: JSON.stringify({ fn, args: args || {} }),
  });
  const j = await r.json().catch(() => ({ ok: false, error: 'HTTP ' + r.status }));
  if (!j.ok) throw new Error(fn + ': ' + (j.error || r.status));
  return j.data;
};
const nyKey = (d) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(d);

let n = 0;
const ok = (name) => { n++; console.log('  ok — ' + name); };

(async () => {
  let server = null, prisma = null;
  try {
    const env = { ...process.env, DATABASE_URL: DB };
    execSync('npx prisma db push --force-reset --accept-data-loss --skip-generate', { cwd: ROOT, env, stdio: 'pipe' });
    const { PrismaClient } = require('@prisma/client');
    prisma = new PrismaClient({ datasources: { db: { url: DB } } });

    server = spawn('npx', ['next', 'dev', '-p', String(PORT)], {
      cwd: ROOT, detached: true, stdio: ['ignore', 'pipe', 'pipe'],
      env: { ...env, DASHBOARD_TOKEN, NEXTAUTH_SECRET: 'e2e-only', NEXT_TELEMETRY_DISABLED: '1' },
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
    ok('the dashboard runs locally (' + Math.round((Date.now() - t0) / 1000) + ' s to first answer)');

    // A roster: twelve never-reached brands with three LinkedIn buyers
    // each, money spread so their Brand Fit differs; then the ones the
    // list must never pick by itself.
    const TITLES = ['Head of Partnerships', 'Brand Manager', 'Marketing Director'];
    const mk = async (id, name, category, facts = {}, people = 3) => {
      await prisma.brand.create({ data: { id, name, category, tier: 'growth', liMembers: 120, usStatus: 'yes', ...facts } })
      for (let i = 0; i < people; i++) {
        await prisma.contact.create({ data: { brandId: id, name: name + ' P' + i, title: TITLES[i % 3], linkedinUrl: 'https://www.linkedin.com/in/' + id + i, isDecisionMaker: i === 0 } })
      }
    };
    const SALES = [200, 150, 120, 90, 60, 40, 30, 20, 8, 5, 3, 2]
    for (let i = 0; i < 12; i++) {
      await mk('b' + (i + 1), 'Brand ' + String(i + 1).padStart(2, '0'), i % 2 ? 'energy' : 'electrolytes', { salesCents: BigInt(SALES[i] * M) });
    }
    await mk('big', 'Big Brew', 'electrolytes', { liMembers: 900, salesCents: BigInt(300 * M) });
    await mk('giant', 'Gatorade', 'electrolytes', { salesCents: BigInt(5000 * M) });
    await mk('bet', 'Bet Co', 'betting', { salesCents: BigInt(100 * M) });
    await mk('arch', 'Archived Co', 'electrolytes', { salesCents: BigInt(100 * M), passedAt: new Date() });
    await mk('reach', 'Reached Co', 'electrolytes', { salesCents: BigInt(100 * M) });
    const rc = await prisma.contact.findFirst({ where: { brandId: 'reach' } });
    await prisma.target.create({ data: { brandId: 'reach', contactId: rc.id, status: 'sent', sentAt: new Date(Date.now() - 3 * 864e5) } });

    // 0. The Reached tag's map (reachedBrands) ------------------------------
    const rb = await data('reachedBrands', {});
    assert.deepEqual(Object.keys(rb.brands), ['reach'], 'only the brand reached out to');
    const three = nyKey(new Date(Date.now() - 3 * 864e5));
    assert.deepEqual(rb.brands.reach, [three, three, 'i', 1, 0, ''], 'its first and last day, invite out, one invited, nobody accepted yet');
    ok('reachedBrands: the brands reached out to, with when and how');

    // 1. The list ------------------------------------------------------
    let wb = await data('weekBank', {});
    const ids = () => wb.bank.rows.map(r => r.id);
    assert.equal(wb.bank.size, 100, 'holds 100 by default');
    for (const id of ['giant', 'bet', 'arch', 'reach']) assert.ok(!ids().includes(id), id + ' is never picked by itself');
    assert.equal(wb.bank.rows.length, 13, 'every brand Best fit would pick');
    const fits = wb.bank.rows.map(r => r.fit);
    assert.deepEqual(fits, [...fits].sort((a, b) => b - a), 'best Brand Fit first');
    assert.deepEqual(wb.bank.rows.map(r => r.rank), wb.bank.rows.map((_, i) => i + 1), 'ranked 1..n');
    assert.ok(wb.bank.rows.every(r => r.where === 'waiting' && r.going === 3), 'all waiting, three people each');
    // The queue pool's score filter: every waiting brand at that Brand Fit or more.
    const mid = fits[Math.floor(fits.length / 2)]
    const pool = await data('weekBank', { minFit: mid })
    assert.equal(pool.bank.minFit, mid, 'says the score it used')
    assert.deepEqual(pool.bank.rows.map(r => r.id), wb.bank.rows.filter(r => r.fit >= mid).map(r => r.id), 'minFit: just the brands at that score or more')
    // Every coming sending day of this week and next (the page picks the day
    // once); a week named narrows it to that week's (the spread's).
    assert.deepEqual(wb.days.map(d => d.date), wb.weeks.flatMap(w => w.days), 'the days: every coming sending day of the weeks offered');
    assert.ok(wb.days.every(d => wb.weeks.some(w => w.start === d.week && w.which === d.which && w.days.includes(d.date))), 'each day says its week');
    const lastWeek = wb.weeks[wb.weeks.length - 1];
    assert.deepEqual((await data('weekBank', { week: lastWeek.start })).days.map(d => d.date), lastWeek.days, 'a week named: that week’s days only');
    const today = nyKey(new Date());
    assert.ok(wb.days.every(d => d.date > today), 'today is never a column');
    ok('the list: Best fit’s own picks, best Brand Fit first, never reached / archived / giant / Skip');

    await data('weekBankSize', { size: 3 });
    wb = await data('weekBank', {});
    assert.equal(wb.bank.size, 10, 'never under 10');
    await data('weekBankSize', { size: 5000 });
    wb = await data('weekBank', {});
    assert.equal(wb.bank.size, 300, 'never over 300');
    await data('weekBankSize', { size: 10 });
    wb = await data('weekBank', {});
    assert.equal(wb.bank.rows.length, 10, 'the number holds it to 10');
    assert.equal(wb.bank.autoLeft, 3, 'three more past the number');
    const top = ids().slice(0, 10);

    // Hand adds: one reached brand, resting; an archived one refused; a giant OK'd.
    let add = await data('weekBankAdd', { brandIds: ['reach', 'arch'] });
    assert.deepEqual(add.added.map(a => a.id), ['reach'], 'the reached brand goes on the list');
    assert.deepEqual(add.refused.map(a => a.id), ['arch'], 'an archived one is refused');
    add = await data('weekBankAdd', { brandIds: ['giant'], allowGiants: ['giant'] });
    assert.deepEqual(add.added.map(a => a.id), ['giant'], 'a giant with Add anyway');
    wb = await data('weekBank', {});
    const reach = wb.bank.rows.find(r => r.id === 'reach');
    assert.equal(wb.bank.rows.filter(r => r.where === 'waiting').length, 10, 'hand adds count toward the number — the next 10 waiting');
    assert.equal(wb.bank.rows.length, reach.where === 'waiting' ? 10 : 11, 'one he added that can’t go yet stays on the list without taking a place');
    assert.equal(reach.where === 'waiting' ? reach.rank > 0 : reach.rank === 0, true, 'only a waiting brand has a place');
    // Resting — unless the week's first day is the next sending day after its
    // invite (3 days ago), which still belongs to its first sitting (the
    // part-sent rule), as on a Sunday or Monday.
    assert.ok(reach && reach.how === 'hand' && (reach.where === 'cant' ? /rests a week/.test(reach.why) : reach.where === 'waiting'),
      'the reached one: added by hand, resting (or finishing its first sitting): ' + JSON.stringify(reach && { where: reach.where, why: reach.why }));
    assert.equal(wb.bank.rows.find(r => r.id === 'giant')?.where, 'waiting', 'the OK’d giant can go');
    assert.equal(wb.bank.autoLeft, reach.where === 'waiting' ? 5 : 4, 'his waiting adds pushed system picks past the number');

    // Taken off, put back.
    await data('weekBankRemove', { brandIds: [top[0]] });
    wb = await data('weekBank', {});
    assert.ok(!ids().includes(top[0]), 'taken off');
    assert.deepEqual(wb.bank.removed.map(r => r.id), [top[0]], 'listed as taken off');
    await data('weekBankPutBack', { brandIds: [top[0]] });
    await data('weekBankRemove', { brandIds: ['reach', 'giant'] });
    await data('weekBankSize', { size: 100 });
    wb = await data('weekBank', {});
    assert.equal(wb.bank.rows[0].id, top[0], 'back on top');
    assert.equal(wb.bank.rows.length, 13, 'the system picks again (the hand adds taken off)');
    ok('the number (10–300), hand adds count toward it, refused / resting / OK’d giant, taken off and put back');

    const browse = await data('weekBankBrowse', { category: 'electrolytes', day: wb.days[0]?.date });
    assert.ok(browse.brands.some(b => b.id === 'reach' && b.action === 'none') === false, 'a resting brand isn’t offered as addable');
    assert.ok(browse.brands.every(b => b.category === 'electrolytes'), 'that category only');
    assert.ok(browse.setAside >= 1, 'archived / resting counted, not listed');
    ok('browse a category');

    // 1b. Pass = a month (Leo, Nov 16 2026: "if i dont want a brand can i
    // pass them for a month") ------------------------------------------------
    const pb = top[1], ph = top[2];
    let pr = await data('passBrandToday', { brandId: pb });
    const pdays = (new Date(pr.passedUntil).getTime() - Date.now()) / 864e5;
    assert.ok(pdays > 29.9 && pdays <= 30 && pr.passDays === 30, 'a Pass is a month (30 days), got ' + pdays);
    assert.equal((await data('getOutreachPlan', {})).queueRules.passDays, 30, 'the Schedule knows how long a Pass is');
    wb = await data('weekBank', {});
    assert.ok(!ids().includes(pb), 'a passed brand is off the list');
    assert.equal(wb.bank.rows.length, 12, 'the others stay');
    assert.deepEqual(wb.bank.passed.map(x => [x.id, x.until]), [[pb, new Date(pr.passedUntil).toISOString()]], 'listed as passed, with the day it ends');
    // One Leo added by hand: off the list while passed, still his after.
    await data('weekBankAdd', { brandIds: [ph] });
    await data('passBrandToday', { brandId: ph });
    wb = await data('weekBank', {});
    assert.ok(!ids().includes(ph), 'a brand added by hand is off the list too while on a Pass');
    await prisma.brand.update({ where: { id: ph }, data: { passedUntil: new Date(Date.now() - 1000), passedTodayAt: new Date(Date.now() - 31 * 864e5) } });
    wb = await data('weekBank', {});
    assert.equal(wb.bank.rows.find(r => r.id === ph)?.how, 'hand', 'back once the month is over, still added by you');
    // Putting a passed brand on the list by hand ends the Pass.
    add = await data('weekBankAdd', { brandIds: [pb] });
    assert.deepEqual(add.unpassed.map(a => a.id), [pb], 'the add says whose Pass it ended');
    assert.equal((await prisma.brand.findUnique({ where: { id: pb } })).passedUntil, null, 'the Pass is over');
    wb = await data('weekBank', {});
    assert.equal(wb.bank.rows.find(r => r.id === pb)?.where, 'waiting', 'and it shows on the list again');
    // On a day: the Pass takes it off the day; lifted (Undo), it is back on the list.
    const pday = wb.days[0].date;
    await data('planAddBrands', { date: pday, brandIds: [pb] });
    wb = await data('weekBank', {});
    assert.ok(wb.days.find(d => d.date === pday).pinned.some(x => x.id === pb), 'on a day');
    await data('passBrandToday', { brandId: pb });
    wb = await data('weekBank', {});
    assert.ok(!wb.days.find(d => d.date === pday).pinned.some(x => x.id === pb) && !ids().includes(pb), 'passed: off its day and off the list');
    await data('passBrandToday', { brandId: pb, on: false });
    wb = await data('weekBank', {});
    assert.equal(wb.bank.rows.find(r => r.id === pb)?.where, 'waiting', 'the Pass lifted: back on the list');
    assert.deepEqual(wb.bank.passed, [], 'nobody on a Pass any more');
    // (as it was: the two hand adds are system picks again)
    await data('weekBankRemove', { brandIds: [pb, ph] });
    await data('weekBankPutBack', { brandIds: [pb, ph] });
    wb = await data('weekBank', {});
    assert.equal(wb.bank.rows.length, 13);
    assert.ok(wb.bank.rows.every(r => r.how === 'auto' && r.where === 'waiting'), 'the list as it was');
    ok('Pass = a month: off the list and off its day until it ends (a hand add too, still yours after); a hand add ends it; lifted, it is back');

    // 1c. The NEXT brands (Leo, Nov 19 2026: "it brings up the same brands
    // over and over again … the next 100 ranked brands") -----------------------
    const all13 = ids();
    const topFit = wb.bank.rows[0].fit;
    const nday = wb.days[0].date;
    await data('weekBankSize', { size: 10 });
    wb = await data('weekBank', {});
    assert.deepEqual(ids(), all13.slice(0, 10), 'the next 10');
    await data('planAddBrands', { date: nday, brandIds: [all13[0]] });
    wb = await data('weekBank', {});
    assert.deepEqual(ids(), all13.slice(1, 11), 'put on a day: it has left the list and the next-ranked brand came in');
    assert.deepEqual(wb.bank.rows.map(r => r.rank), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 'the places close up');
    assert.equal(wb.bank.autoLeft, 2, 'two more behind them');
    assert.equal(wb.days.find(d => d.date === nday).pinned.find(x => x.id === all13[0])?.fit, topFit, 'its day shows it, with its score');
    // One he added himself stays on the list while it sits on a day — uncounted.
    await data('weekBankAdd', { brandIds: [all13[1]] });
    await data('planAddBrands', { date: nday, brandIds: [all13[1]] });
    wb = await data('weekBank', {});
    const mine = wb.bank.rows.find(r => r.id === all13[1]);
    assert.ok(mine && mine.how === 'hand' && mine.where === 'day' && mine.day === nday && mine.rank === 0, 'one he added: still on the list, on its day, no place');
    assert.deepEqual(wb.bank.rows.filter(r => r.where === 'waiting').map(r => r.id), all13.slice(2, 12), 'and the next 10 waiting are the list');
    assert.equal(wb.bank.autoLeft, 1);
    // Off the day: back in its place.
    await data('planRemoveBrand', { date: nday, brandId: all13[0] });
    await data('planRemoveBrand', { date: nday, brandId: all13[1] });
    await data('weekBankRemove', { brandIds: [all13[1]] });
    await data('weekBankPutBack', { brandIds: [all13[1]] });
    await data('weekBankSize', { size: 100 });
    wb = await data('weekBank', {});
    assert.deepEqual(ids(), all13, 'taken off the day: back in its place');
    assert.ok(wb.bank.rows.every(r => r.how === 'auto' && r.where === 'waiting'));
    ok('the next brands: one on a day has left the list and the next comes in; one he added stays, uncounted; off the day, back in its place');

    // 2. The spread ----------------------------------------------------------
    const planBefore = await prisma.setting.findUnique({ where: { key: 'outreachPlan' } });
    const pv = await data('weekSpread', { week: wb.week, seed: 42 });
    assert.equal((await prisma.setting.findUnique({ where: { key: 'outreachPlan' } }))?.value ?? null, planBefore?.value ?? null, 'a preview writes nothing');
    const pv2 = await data('weekSpread', { week: wb.week, seed: 42 });
    assert.deepEqual(pv2.days.map(d => d.add.map(a => a.id)), pv.days.map(d => d.add.map(a => a.id)), 'the same seed deals the same');
    const placed = pv.days.flatMap(d => d.add.map(a => a.id));
    assert.equal(new Set(placed).size, placed.length, 'each brand on one day');
    // Every brand here goes out as 3 people, so a day takes floor(room / 3) of
    // them. With two sending days left in the week all 13 fit; with one — the
    // test run on a Wednesday, when only Thursday is left: 35 → 11 — the last
    // two wait on the list for next week (`waitNext`; nobody is "passed
    // over", which is only a brand a lower one went ahead of). It read "13"
    // flat and failed every Wednesday.
    const dealt = Math.min(13, pv.days.reduce((s, d) => s + Math.floor(d.room / 3), 0));
    assert.ok(dealt >= 10, 'the week has room for most of the list: ' + JSON.stringify(pv.days.map(d => [d.date, d.room])));
    assert.equal(placed.length, dealt, 'every brand that fits is dealt (13 when the week has two days left): ' + JSON.stringify(pv.days.map(d => [d.date, d.room])));
    assert.equal(pv.waitNext, 13 - dealt, 'the ones with no room left wait for next week');
    assert.deepEqual(pv.passedOver, [], 'nobody is passed over: every brand is the same size, so the list is dealt in order');
    assert.deepEqual([...placed].sort(), wb.bank.rows.slice(0, dealt).map(r => r.id).sort(), 'the best of the list go; the last ones wait');
    for (const d of pv.days) assert.ok(d.addPeople <= d.room, d.date + ' within its room');
    if (pv.days.length >= 3) {
      const dayOf = (rank) => pv.days.find(d => d.add.some(a => a.rank === rank)).date;
      assert.equal(new Set([1, 2, 3].map(dayOf)).size, 3, '#1–#3 on three different days');
      assert.ok(pv.days.every(d => d.add.filter(a => a.big).length <= 1), 'one big company a day');
    }
    const days = pv.days.map(d => ({ date: d.date, brandIds: d.add.map(a => a.id) }));
    const ap = await data('weekSpread', { apply: true, days });
    assert.equal(ap.days.reduce((s, d) => s + d.added, 0), dealt, 'every dealt brand put on');
    const plan = JSON.parse((await prisma.setting.findUnique({ where: { key: 'outreachPlan' } })).value);
    for (const d of days) assert.deepEqual(plan[d.date].brandIds, d.brandIds, d.date + ' holds exactly the preview, in its order');
    let op = await data('getOutreachPlan', {});
    for (const d of days) {
      const col = op.days.find(x => x.date === d.date);
      assert.ok(col && col.list === true, d.date + ' takes only the list');
      assert.deepEqual(col.brands, [], d.date + ': no automatic rows');
      assert.equal(col.offTheme, 0, d.date + ': nothing off theme');
    }
    wb = await data('weekBank', {});
    assert.equal(wb.bank.rows.length, 13 - dealt, 'every brand put on a day has left the list; the ones with no room still wait');
    assert.ok(wb.bank.rows.every(r => r.where === 'waiting' && !placed.includes(r.id)));
    assert.equal(wb.days.reduce((n, d) => n + d.pinned.length, 0), dealt, 'the days show them');
    assert.ok(wb.days.every(d => d.pinned.every(x => typeof x.fit === 'number')), 'each with its score');
    assert.ok(wb.days.filter(d => days.some(x => x.date === d.date)).every(d => d.list), 'the days it spread onto say list');
    assert.ok(wb.spreadLast, 'Undo is offered');
    // Plan my week leaves those days alone.
    const pw = await data('planWeek', {});
    for (const d of pw.days) if (days.some(x => x.date === d.date)) {
      assert.equal(d.source, 'list', d.date + ': Plan my week reads it as the list’s');
      assert.deepEqual(d.add, [], d.date + ': Plan my week adds nothing');
    }
    ok('the spread: preview writes nothing, same seed same deal, one day each, within room, top 3 apart; Apply = the preview; list days get nothing automatic');

    // 3. Moving, then Undo ----------------------------------------------------
    const mover = days[0].brandIds[0];
    if (days.length > 1) {
      const r = await data('planMoveBrand', { brandId: mover, from: days[0].date, to: days[1].date });
      assert.ok(r.ok, 'moved to another day');
    }
    const un = await data('undoWeekSpread', { preview: true });
    assert.equal(un.preview, true);
    assert.equal(un.off.length, dealt - (days.length > 1 ? 1 : 0), 'Undo takes off what still sits where it put it');
    assert.equal(un.stays.length, days.length > 1 ? 1 : 0, 'one Leo moved since stays');
    assert.equal((await prisma.setting.findUnique({ where: { key: 'weekSpreadLast' } })) !== null, true, 'the preview changes nothing');
    await data('undoWeekSpread', {});
    const plan2 = JSON.parse((await prisma.setting.findUnique({ where: { key: 'outreachPlan' } }))?.value || '{}');
    const left = Object.values(plan2).flatMap(d => d.brandIds || []);
    assert.deepEqual(left, days.length > 1 ? [mover] : [], 'only the moved one is still pinned');
    op = await data('getOutreachPlan', {});
    for (const d of days) {
      const col = op.days.find(x => x.date === d.date);
      if (!col) continue;
      assert.notEqual(col.list, true, d.date + ' is Best fit again');
    }
    // (13 brands × 3 people: the first days take them all.)
    assert.ok(op.days.some(x => days.some(d => d.date === x.date) && x.brands.length > 0), 'Best fit fills them again by itself');
    ok('Undo: off what still sits where it put it, a moved one stays, the days are Best fit again');
    if (days.length > 1) await data('planRemoveBrand', { date: days[1].date, brandId: mover });
    wb = await data('weekBank', {});
    assert.equal(wb.bank.rows.length, 13, 'off their days: all 13 wait on the list again');

    // 4. A day kept to the list: the Fill box offers the list ------------------
    const d0 = days[0].date;
    await data('setListDay', { date: d0, on: true });
    op = await data('getOutreachPlan', { suggest: true });
    const c0 = op.days.find(x => x.date === d0);
    assert.ok(c0 && c0.list && c0.brands.length === 0, 'kept to the list, nothing automatic');
    assert.ok(c0.suggest?.data?.list, 'its Fill box is the list');
    assert.equal(c0.suggest.data.brands[0].id, wb.bank.rows[0].id, 'best first');
    const sf = await data('suggestForDay', { date: d0, take: 24 });
    assert.equal(sf.list, true, 'suggestForDay says the list too');
    await data('setListDay', { date: d0, on: false });
    op = await data('getOutreachPlan', {});
    assert.ok(op.days.find(x => x.date === d0).brands.length > 0, 'let go: Best fit again');
    ok('a day kept to the list: its Fill box is the list; let go, Best fit again');

    // 5. Today kept to the list ----------------------------------------------
    // Today opened as a sending day, so today's LinkedIn list is in play.
    await data('setExtraSendingDay', { date: today, on: true });
    await data('setListDay', { date: today, on: true });
    let tq = await data('getTodayQueue', {});
    assert.equal(tq.listDay, true, 'today takes only the list');
    assert.equal(tq.targets.length, 0, 'nothing automatic in today’s list');
    assert.ok(tq.moreBrands.length > 0 && tq.moreBrands[0].brandId === wb.bank.rows[0].id, 'Ready if you have room = the list, best first');
    const fill = await data('fillToday', {});
    assert.ok(fill.added > 0, 'Fill to 30 takes from the list');
    tq = await data('getTodayQueue', {});
    const listed = new Set(tq.targets.map(t => t.brandId));
    assert.ok(listed.has(wb.bank.rows[0].id), 'the top of the list first');
    assert.ok([...listed].every(id => wb.bank.rows.some(r => r.id === id)), 'only brands from the list');
    assert.equal(tq.cap, 35, 'the day’s limit is 35');
    assert.ok(tq.targets.length <= tq.cap, 'never past the day’s ' + tq.cap);
    // The list drops what is in today's list.
    const wb2 = await data('weekBank', {});
    assert.ok(![...listed].some(id => wb2.bank.rows.some(r => r.id === id && r.where === 'waiting')), 'today’s brands aren’t waiting on the list any more');
    ok('today kept to the list: nothing automatic, Fill to 30 from the list, top first');

    // 6. Reach out again ---------------------------------------------------
    // Reached 9 days ago (two invites, nobody answered), with two people who
    // decide there never contacted — and one who doesn't decide.
    const mkAgain = async (id, name, daysAgo, opts = {}) => {
      await prisma.brand.create({ data: { id, name, category: 'energy', tier: 'growth', liMembers: 120, usStatus: 'yes', salesCents: BigInt(80 * M) } });
      const people = [['Head of Partnerships', true], ['Brand Manager', true], ['Events Manager', false], ['VP Marketing', false], ['Sales Associate', false],
        ['UK Partnerships Manager', false], ['Partnerships Lead', false, 'London, England, United Kingdom']];
      for (let i = 0; i < people.length; i++) {
        const c = await prisma.contact.create({ data: { brandId: id, name: name + ' ' + people[i][0], title: people[i][0], linkedinUrl: 'https://www.linkedin.com/in/' + id + i,
          location: people[i][2] || (opts.abroad ? 'Berlin, Germany' : i < 2 ? 'Austin, Texas, United States' : null) } });
        if (people[i][1]) {
          await prisma.target.create({ data: { brandId: id, contactId: c.id, status: i === 0 && opts.status ? opts.status : 'sent', sentAt: new Date(Date.now() - daysAgo * 864e5),
            dmSentAt: i === 0 && opts.dmDaysAgo != null ? new Date(Date.now() - opts.dmDaysAgo * 864e5) : null } });
        }
      }
    };
    await mkAgain('ag', 'Again Co', 9);
    await mkAgain('ag2', 'Today Again', 10);
    await mkAgain('soon', 'Soon Co', 3);
    await mkAgain('acc', 'Accepted Co', 9, { status: 'accepted' });
    await mkAgain('accdm', 'Messaged Co', 12, { status: 'accepted', dmDaysAgo: 4 });
    await mkAgain('rep', 'Replied Co', 9, { status: 'replied' });
    await mkAgain('call', 'Call Co', 9);
    await prisma.target.updateMany({ where: { brandId: 'call', status: 'sent' }, data: { callBookedAt: new Date() } });
    await mkAgain('de', 'Berlin Co', 9, { abroad: true });
    wb = await data('weekBank', {});
    const ag = wb.again.rows.find(r => r.id === 'ag');
    assert.ok(ag, 'reached 9 days ago with decision makers never contacted: recommended');
    assert.equal(ag.state, 'due', 'due (1 to 2 weeks)');
    assert.equal(ag.daysSince, 9);
    assert.deepEqual(ag.fresh.map(c => c.title), ['Events Manager', 'VP Marketing'], 'the decision makers nobody contacted, events first; never the sales associate, never the two outside the US');
    assert.equal(ag.abroad, 2, 'the UK title and the one in London: left out, counted');
    assert.equal(ag.basedAbroad, false);
    assert.equal(ag.going, 2, 'both go');
    assert.equal(ag.invited, 2);
    for (const id of ['soon', 'rep', 'call', 'accdm', 'reach']) assert.ok(!wb.again.rows.some(r => r.id === id), id + ': not recommended (under a week, replied, a call booked, a DM 4 days ago)');
    const acc = wb.again.rows.find(r => r.id === 'acc');
    assert.ok(acc && acc.accepted === 1, 'someone only accepted: still recommended, and it says so');
    const de = wb.again.rows.find(r => r.id === 'de');
    assert.ok(de && de.basedAbroad, 'a company whose people are abroad: based abroad');
    assert.deepEqual(de.fresh.map(c => c.title).sort(), ['Events Manager', 'Partnerships Lead', 'UK Partnerships Manager', 'VP Marketing'], 'its people abroad can go');
    assert.equal(de.abroad, 0, 'nobody left out for being abroad there');
    assert.ok(!wb.bank.rows.some(r => r.id === 'ag'), 'never on the list by itself (reached)');
    ok('Reach out again: a week since the last outreach (Zach’s DMs count), nobody replied, decision makers never contacted, in the US unless the company is based abroad; an accept alone doesn’t stop it');

    const no = await data('reachAgain', { brandId: 'soon', date: wb.days[0].date });
    assert.equal(no.ok, false);
    assert.equal(no.why, 'soon', 'under a week: refused, says why');
    assert.match(no.text, /less than a week ago/);
    const day = wb.days[0].date;
    const ra = await data('reachAgain', { brandId: 'ag', date: day });
    assert.equal(ra.ok, true, 'put on ' + day);
    assert.deepEqual(ra.people.map(p => p.name).sort(), ['Again Co Events Manager', 'Again Co VP Marketing']);
    const plan3 = JSON.parse((await prisma.setting.findUnique({ where: { key: 'outreachPlan' } })).value);
    assert.ok(plan3[day].brandIds.includes('ag'), 'pinned on that day');
    const newRows = await prisma.target.findMany({ where: { brandId: 'ag', status: 'queued' }, include: { contact: true } });
    assert.deepEqual(newRows.map(t => t.contact.title).sort(), ['Events Manager', 'VP Marketing'], 'a waiting row for each, nobody else');
    const chosen = JSON.parse((await prisma.setting.findUnique({ where: { key: 'outreachChosen' } })).value);
    assert.ok(newRows.every(t => chosen[t.id]), 'chosen people (they go first and all go)');
    op = await data('getOutreachPlan', {});
    const card = op.days.find(x => x.date === day)?.pinned.find(p => p.id === 'ag');
    assert.ok(card && card.state === 'going', 'the Schedule says it goes');
    assert.deepEqual(card.people.map(p => p.name).sort(), ['Again Co Events Manager', 'Again Co VP Marketing'], 'exactly them — though the brand has invites out');
    wb = await data('weekBank', {});
    assert.equal(wb.again.rows.find(r => r.id === 'ag')?.pinnedOn, day, 'the card says where it is');
    ok('reachAgain: those people on that day (chosen, so they go though the brand has invites out); under a week refused');

    // Onto today (opened above): they're in today's LinkedIn list now.
    const rt = await data('reachAgain', { brandId: 'ag2', date: today });
    assert.equal(rt.ok, true);
    tq = await data('getTodayQueue', {});
    const ag2Rows = await prisma.target.findMany({ where: { brandId: 'ag2', status: { in: ['queued', 'drafted'] } }, include: { contact: true } });
    assert.deepEqual(ag2Rows.map(t => t.contact.title).sort(), ['Events Manager', 'VP Marketing'], 'rows for the two never contacted');
    assert.deepEqual(tq.targets.filter(t => t.brandId === 'ag2').map(t => t.id).sort(), ag2Rows.map(t => t.id).sort(), 'in today’s list: exactly them');
    ok('reachAgain onto today: straight into today’s LinkedIn list');

    // 7. People outside the US in the normal queue ---------------------------
    // (Leo, Oct 18 2026: skip them unless the company is based outside the US.)
    const mkIntl = async (id, name, people) => {
      await prisma.brand.create({ data: { id, name, category: 'energy', tier: 'growth', liMembers: 120, usStatus: 'yes', salesCents: BigInt(80 * M) } });
      const ids = {};
      for (let i = 0; i < people.length; i++) {
        const [title, location] = people[i];
        const c = await prisma.contact.create({ data: { brandId: id, name: name + ' ' + title, title, location: location || null, linkedinUrl: 'https://www.linkedin.com/in/' + id + i } });
        ids[title] = c.id;
      }
      return ids;
    };
    const US_PEOPLE = [['UK Partnerships Manager'], ['Partnerships Lead', 'London, England, United Kingdom'], ['Head of Events', 'Austin, Texas, United States'], ['Brand Manager', 'Chicago, IL']];
    await mkIntl('usco', 'US Co', US_PEOPLE);
    const pvUs = await data('planAddBrands', { date: wb.days[0].date, brandIds: ['usco'], preview: true });
    const pvPeople = (pvUs.results || [])[0]?.people?.map(p => p.title).sort();
    assert.deepEqual(pvPeople, ['Brand Manager', 'Head of Events'], 'the Schedule’s preview: only the people in the US');
    const qu = await data('queueBrandTargets', { brandId: 'usco' });
    assert.equal(qu.queued, true);
    let rows = await prisma.target.findMany({ where: { brandId: 'usco' }, include: { contact: true } });
    assert.deepEqual(rows.map(t => t.contact.title).sort(), ['Brand Manager', 'Head of Events'], 'the queue picks the same two — never the UK title or the one in London');
    // Someone abroad already waiting in the pool (picked before this rule): next in line, never stamped.
    const ids2 = await mkIntl('usco2', 'US Two', US_PEOPLE);
    await prisma.target.create({ data: { brandId: 'usco2', contactId: ids2['UK Partnerships Manager'], fitScore: 50 } });
    await data('queueBrandTargets', { brandId: 'usco2' });
    rows = await prisma.target.findMany({ where: { brandId: 'usco2' }, include: { contact: true } });
    const uk = rows.find(t => t.contact.title === 'UK Partnerships Manager');
    assert.ok(uk.shelved && uk.shelvedHow === 'cap' && !uk.queuedFor, 'a pooled person abroad is set aside next in line');
    assert.ok(rows.filter(t => t.queuedFor).every(t => ['Head of Events', 'Brand Manager'].includes(t.contact.title)), 'only the people in the US go today');
    // A company based abroad: its people abroad go (the US one first).
    await mkIntl('deco', 'Berlin Two', [['UK Partnerships Manager', 'Berlin, Germany'], ['Head of Events', 'Munich, Germany'], ['Brand Manager', 'Hamburg, Germany']]);
    await data('queueBrandTargets', { brandId: 'deco' });
    rows = await prisma.target.findMany({ where: { brandId: 'deco' }, include: { contact: true } });
    assert.ok(rows.some(t => t.contact.title === 'UK Partnerships Manager' && t.queuedFor), 'based abroad: the UK partnerships manager goes');
    // Chosen by hand: they go — and Today's list for Zach flags them.
    const qc = await data('queueContact', { contactId: (await mkIntl('usco3', 'US Three', [['UK Partnerships Manager'], ['Head of Events', 'Austin, Texas, United States']]))['UK Partnerships Manager'] });
    assert.equal(qc.queued, true, 'queued by hand: it goes');
    const sl = await data('todaySendList', {});
    const flaggedRow = sl.brands.find(b => b.brandId === 'usco3')?.people.find(p => p.title === 'UK Partnerships Manager');
    assert.ok(flaggedRow && /outside the US/.test(flaggedRow.problem || ''), 'Today’s list for Zach flags them: ' + JSON.stringify(flaggedRow));
    assert.ok(sl.brands.find(b => b.brandId === 'usco3').people.every(p => p.title !== 'Head of Events' || !p.problem), 'nobody else is flagged for it');
    tq = await data('getTodayQueue', {});
    assert.ok(/outside the US/.test(tq.targets.find(t => t.brandId === 'usco3' && t.contact?.title === 'UK Partnerships Manager')?.problem || ''), 'the LinkedIn tab too');
    ok('the normal queue: people outside the US left out at a US company (new, waiting, the preview alike), picked at a company based abroad, flagged when queued by hand');

    // ── The week board (Dec 19 2026): four weeks, a week off and back, a day
    // out and back, a day added, planned beside what went out ──────────────
    {
      for (const id of ['wk1', 'wk2', 'wk3']) await mk(id, 'Week ' + id, 'energy', { salesCents: BigInt(70 * M) });
      let wb = await data('weekBank', {});
      assert.equal(wb.board.length, 4, 'four weeks on the board');
      assert.ok(wb.weeks.length >= 3, 'the coming days reach three weeks out: ' + wb.weeks.length);
      const sendOf = (w) => w.days.filter(d => d.kind === 'send').map(d => d.date);
      const wk = wb.board[1]; // next week
      const [d1, d2] = sendOf(wk);
      const after = sendOf(wb.board[2]);
      await data('planAddBrands', { date: d1, brandIds: ['wk1'] });
      await data('planAddBrands', { date: d2, brandIds: ['wk2'] });
      // Take the week off: preview first, nothing written.
      const pv = await data('skipWeek', { week: wk.start });
      assert.equal(pv.preview, true);
      assert.deepEqual(pv.days.slice(0, 2).map(d => [d.date, d.to, d.brands.map(b => b.id).filter(id => /^wk/.test(id))]), [[d1, after[0], ['wk1']], [d2, after[1], ['wk2']]], 'each day into the same place the next week');
      wb = await data('weekBank', {});
      assert.ok(sendOf(wb.board[1]).length >= 2, 'the preview wrote nothing');
      const stale = await data('skipWeek', { week: wk.start, confirm: true, expect: 'nope' });
      assert.equal(stale.stale, true, 'a stale preview is shown again');
      const done = await data('skipWeek', { week: wk.start, confirm: true, expect: pv.expect });
      assert.equal(done.ok, true);
      wb = await data('weekBank', {});
      assert.equal(sendOf(wb.board[1]).length, 0, 'no sending day left that week');
      assert.ok(wb.board[1].off, 'the week says it is off');
      const pinnedOn = (id) => (wb.days.find(d => (d.pinned || []).some(p => p.id === id)) || {}).date;
      assert.equal(pinnedOn('wk1'), after[0], 'its brands moved on');
      assert.equal(pinnedOn('wk2'), after[1]);
      // And back.
      const upv = await data('undoSkipWeek', { week: wk.start });
      assert.equal(upv.preview, true);
      await data('undoSkipWeek', { week: wk.start, confirm: true });
      wb = await data('weekBank', {});
      assert.deepEqual(sendOf(wb.board[1]).slice(0, 2), [d1, d2], 'the week sends again');
      assert.equal(wb.board[1].off, null);
      assert.equal(pinnedOn('wk1'), d1, 'its brands are back on their days');
      // Take one day out: its brands go to the next sending day.
      const rpv = await data('removeDay', { date: d1, preview: true });
      assert.equal(rpv.to, d2, 'the next sending day');
      await data('removeDay', { date: d1, confirm: true, expect: rpv.expect });
      wb = await data('weekBank', {});
      assert.equal(wb.board[1].days.find(d => d.date === d1).kind, 'off', 'the day is off');
      assert.equal(pinnedOn('wk1'), d2, 'its brand is on the next day');
      await data('undoMoveDay', { date: d1 });
      wb = await data('weekBank', {});
      assert.equal(pinnedOn('wk1'), d1, 'the day back, its brand with it');
      // Add a day: next week's Friday.
      const fri = wb.board[1].days.find(d => new Date(d.date + 'T12:00:00Z').getUTCDay() === 5);
      await data('setExtraSendingDay', { date: fri.date, on: true });
      wb = await data('weekBank', {});
      assert.equal(wb.board[1].days.find(d => d.date === fri.date).kind, 'send', 'an added day sends');
      assert.ok(wb.days.some(d => d.date === fri.date), 'and takes brands');
      await data('setExtraSendingDay', { date: fri.date, on: false });
      // A day gone by this week: planned beside what went out.
      const today = nyKey(new Date());
      const pastDay = wb.board[0].days.map(d => d.date).filter(k => k < today && new Date(k + 'T12:00:00Z').getUTCDay() !== 0)[0];
      if (pastDay) {
        await prisma.setting.upsert({ where: { key: 'outreachPlanHistory' }, create: { key: 'outreachPlanHistory', value: JSON.stringify({ [pastDay]: { ids: ['wk3', 'b12'], at: new Date().toISOString() } }) }, update: { value: JSON.stringify({ [pastDay]: { ids: ['wk3', 'b12'], at: new Date().toISOString() } }) } });
        const c = await prisma.contact.findFirst({ where: { brandId: 'wk3' } });
        const c2 = await prisma.contact.findFirst({ where: { brandId: 'b11' } });
        await prisma.target.create({ data: { brandId: 'wk3', contactId: c.id, status: 'sent', sentAt: new Date(pastDay + 'T17:00:00Z') } });
        await prisma.target.create({ data: { brandId: 'b11', contactId: c2.id, status: 'sent', sentAt: new Date(pastDay + 'T17:00:00Z') } });
        wb = await data('weekBank', {});
        const pd = wb.board[0].days.find(d => d.date === pastDay).past;
        assert.equal(pd.recorded, true);
        assert.deepEqual(pd.went.map(w => [w.id, w.planned]).sort(), [['b11', false], ['wk3', true]], 'went out: planned or added');
        assert.deepEqual(pd.missed.map(m => m.id), ['b12'], 'planned, didn’t go');
        ok('the board: a day gone by shows what was planned beside what went out');
      }
      ok('the board: four weeks; a week off moves each day’s brands to the next week and comes back; a day out sends its brands to the next day and comes back; a day added sends');
    }

    console.log('week plan e2e: all ' + n + ' passed');
  } catch (e) {
    console.error(e);
    process.exitCode = 1;
  } finally {
    if (prisma) await prisma.$disconnect().catch(() => {});
    if (server) { try { process.kill(-server.pid, 'SIGTERM'); } catch (e) {} }
  }
})();
