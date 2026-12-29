// Seroma entries end to end: logging, history, trends, the Google Sheet, files, and logs made before they existed.
const { chromium, devices } = require('playwright');
const { serve, check } = require('./helpers');
const { fakeSheet } = require('./e2e.test.js');

const WEB = 'https://script.google.com/macros/s/AKfycbx_TEST/exec';
const wait = ms => new Promise(r => setTimeout(r, ms));
const entries = p => p.evaluate(() => JSON.parse(localStorage.getItem('gl.snapshot') || '[]'));
const pick = async (p, side, level) => { await p.click('.act-sero'); await p.click(`.s-btn[data-side="${side}"][data-level="${level}"]`); await wait(1200); };
const seed = async (p, url, list) => { await p.goto(url); await p.evaluate(l => { localStorage.setItem('gl.snapshot', JSON.stringify(l)); localStorage.setItem('gl.outbox', '{}'); localStorage.setItem('gl.seen', 'true'); }, list); await p.reload(); await wait(700); };
const DAY = 864e5, day = (k, h = 9) => new Date(Date.now() - k * DAY).setHours(h, 0, 0, 0);

module.exports = async function seroma() {
  const { srv, url } = await serve();
  const browser = await chromium.launch(), problems = [];
  const page = async (opts = {}, sheet = null) => {
    const ctx = await browser.newContext({ ...devices['Pixel 7'], serviceWorkers: 'block', ...opts }), p = await ctx.newPage();
    await ctx.addInitScript('delete window.showSaveFilePicker; delete window.showOpenFilePicker;');
    p.on('pageerror', e => problems.push(e.message)); p.on('dialog', d => d.accept().catch(() => {}));
    p.on('console', m => { if (m.type() === 'error' && /Content Security Policy|Refused to/i.test(m.text())) problems.push(m.text()); });
    if (sheet) await sheet.route(p);
    return p;
  };
  try {
    console.log('Seroma: logging');
    let p = await page();
    await p.goto(url); await wait(500); await p.click('[data-s=welcome] [data-close]');
    check('nothing about a side shows before it is logged', !/Seroma (left|right)/.test(await p.textContent('#recent')));
    await p.click('.act-sero');
    check('the Seroma button opens 5 levels for each side', (await p.$$('.s-btn')).length === 10 && await p.isVisible('#seroPicker') && !(await p.isVisible('#actions')));
    const [l, r] = [await p.locator('.s-btn[data-side=seromaL]').first().boundingBox(), await p.locator('.s-btn[data-side=seromaR]').first().boundingBox()];
    check('left keys are on the left, and every key is an easy target', l.x < r.x && l.width >= 48 && l.height >= 48 && r.width >= 48);
    await p.click('.s-btn[data-side=seromaL][data-level="3"]'); await p.click('.s-btn[data-side=seromaR][data-level="4"]', { force: true }); await wait(1300);
    let e = await entries(p);
    check('two taps log a side and a level once (a quick second tap is ignored)', e.length === 1 && e[0].ev === 'seromaL' && e[0].b === 3 && await p.isVisible('#actions'));
    await pick(p, 'seromaR', 0); e = await entries(p);
    check('"None" is stored as level 0, not as missing', e.length === 2 && e.find(x => x.ev === 'seromaR').b === 0);
    check('Last time shows both sides', /Seroma left3 Medium/.test(await p.textContent('#recent')) && /Seroma right0 None/.test(await p.textContent('#recent')));
    await pick(p, 'seromaL', 1); await p.click('#toastUndo'); await wait(200);
    check('Undo removes it', (await entries(p)).length === 2);
    await p.click('.act-sero');
    check('the last level on each side is marked', await p.$$eval('.s-btn.is-last', b => b.map(x => x.dataset.side + x.dataset.level).join()) === 'seromaR0,seromaL3');
    await p.click('#seroCancel');
    // Left and right must match line for line, whatever they say and however narrow the phone
    const T1 = Date.now(), uneven = [[], [['seromaR', 3, 2.2 * DAY]], [['seromaL', 0, 6e4], ['seromaR', 3, 9.98 * 36e5]], [['seromaL', 3, 40 * DAY], ['seromaL', 3, 38.8 * DAY], ['seromaR', 0, 5e3]], [['seromaL', 4, 3 * DAY], ['seromaL', 1, 1e4], ['seromaR', 3, DAY], ['seromaR', 3, 1e4]]];
    const bad = [], m = await page(); await m.goto(url); await m.evaluate(() => localStorage.setItem('gl.seen', 'true'));
    const level = async (what, sel, pairs) => { const g = await m.$$eval(sel, (els, w) => els.map(e => { const r = e.getBoundingClientRect(); return [r.top, r.height, r.width, e.scrollWidth > e.clientWidth + 1 ? 1 : 0].map(Math.round).join(); }), 0);
      for (const [x, y] of pairs(g.length)) if (g[x] !== g[y] || g[x].endsWith(',1')) bad.push(`${what} ${g[x]} / ${g[y]}`); };
    for (const width of [320, 344, 360, 375, 390, 412, 430]) { await m.setViewportSize({ width, height: 800 });
      for (const [k, set] of uneven.entries()) {
        await m.evaluate(l => { localStorage.setItem('gl.snapshot', JSON.stringify(l)); localStorage.setItem('gl.ui', '{}'); }, [{ id: 'x', ts: T1 - 9 * DAY, ev: 'imodium', b: null }, ...set.map(([ev, b, back], i) => ({ id: 's' + i, ts: T1 - back, ev, b }))].sort((x, y) => x.ts - y.ts));
        await m.reload(); await m.waitForSelector('.act-sero'); await m.addStyleTag({ content: '*, *::before, *::after { animation: none !important; transition: none !important; }' }).catch(() => {}); await wait(120);
        for (const x of await m.$$eval('.kpi > *', els => els.filter(e => e.scrollWidth > e.clientWidth + 1).map(e => e.textContent))) bad.push(`tile ${width}/${k} cut off: ${x}`);
        await m.evaluate(() => document.querySelector('.act-sero').click()); await wait(60);
        for (const part of ['', ' b', ' small']) await level(`picker ${width}/${k}${part}`, `#seroPicker .sero-side${part}`, () => [[0, 1]]);
        await level(`keys ${width}/${k}`, '.s-btn', n => Array.from({ length: n / 2 }, (_, i) => [2 * i, 2 * i + 1]));
        if (set.length) { await m.evaluate(() => document.querySelector('[data-tab=trends]').click()); await wait(60);
          for (const part of ['', ' b', ' i', ' strong']) await level(`details ${width}/${k}${part}`, `.sero-card .sero-side${part}`, () => [[0, 1]]); }
      } }
    check('left and right line up exactly at 7 phone widths, in the picker and on Details, and no tile is cut off', bad.length === 0, bad.slice(0, 4).join(' | '));

    console.log('Seroma: history');
    await p.click('.act-imod'); await p.click('[data-tab=history]'); await p.click('#histFilter [data-f=seroma]'); await wait(200);
    check('the Seroma filter shows only seroma', (await p.$$('#historyList .row')).length === 2);
    await p.click('#historyList .row:has-text("Seroma left") .row-main');
    await p.selectOption('#editSide', 'seromaR'); await p.selectOption('#editLevel', '0'); await p.click('#editSave'); await wait(300);
    check('a wrong side or level can be corrected', (await entries(p)).filter(x => x.ev === 'seromaR' && x.b === 0).length === 2);
    await p.click('#histFilter [data-f=imodium]'); await p.click('#historyList .row .row-main');
    check('editing other entries shows no seroma fields', !(await p.isVisible('#editSide')) && !(await p.isVisible('#editLevel')));

    console.log('Seroma: a log from before it existed');
    const old = []; for (let k = 20; k >= 1; k--) { old.push({ id: `p${k}`, ts: day(k), ev: 'poop', b: 1 + k % 7 }, { id: `v${k}`, ts: day(k, 12), ev: k % 2 ? 'vomit' : 'gasx', b: null }, { id: `m${k}`, ts: day(k, 15), ev: k % 3 ? 'imodium' : 'miralax', b: null }); }
    const want = JSON.stringify(old.map(x => ({ ...x, ev: x.ev === 'miralax' ? 'imodium' : x.ev })));
    const o = await page(); await seed(o, url, old);
    const gutKpis = () => o.$$eval('.kpi:not(.kpi-sero)', k => k.map(x => x.textContent).join('|')), kpis = await gutKpis(), dyk = await o.textContent('#dyk');
    await o.click('[data-tab=trends]'); const cards = await o.$$eval('#trends .card', c => c.map(x => x.textContent));
    check('Details has no seroma card until it is used', !(await o.$('.sero-card')) && cards.length >= 6);
    await o.click('[data-tab=home]'); await pick(o, 'seromaL', 2);
    check('every old entry is still there, unchanged', JSON.stringify((await entries(o)).filter(x => x.ev !== 'seromaL')) === want);
    check('poop numbers and patterns ignore seroma', (await gutKpis()) === kpis && /so far0dleft, began today/.test(await o.textContent('.kpi-sero')) && (await o.textContent('#dyk')) === dyk);
    await o.click('[data-tab=trends]');
    check('the old charts are the same as before', JSON.stringify(await o.$$eval('#trends .card:not(.sero-card)', c => c.map(x => x.textContent))) === JSON.stringify(cards));

    console.log('Seroma: trends');
    const t = await page(), list = [];
    [4, 4, 3, 3, 2, 2, 1, 1].forEach((b, i) => list.push({ id: 'l' + i, ts: day(9 - i), ev: 'seromaL', b })); [1, 1, 2, 2, 3, 3].forEach((b, i) => list.push({ id: 'r' + i, ts: day(7 - i, 10), ev: 'seromaR', b }));
    await seed(t, url, list.sort((a, b) => a.ts - b.ts)); await t.click('[data-tab=trends]'); await wait(300);
    const verdict = side => t.textContent(`.sero-verdict[data-side=${side}]`);
    check('each side has its own verdict', /Getting\s*smaller/.test(await verdict('Left')) && /Getting\s*bigger/.test(await verdict('Right')));
    check('each side has its own chart, one dot per entry', (await t.$$('.sero-part[data-side=Left] .sero-dot')).length === 8 && (await t.$$('.sero-part[data-side=Right] .sero-dot')).length === 6);
    await t.evaluate(() => { const l = JSON.parse(localStorage.getItem('gl.snapshot')).map(e => ({ ...e, ts: e.ts - 60 * 864e5 })); localStorage.setItem('gl.snapshot', JSON.stringify(l)); }); await t.reload(); await wait(500);
    check('an empty period says so and still shows the latest level', /None logged in this period/.test(await t.textContent('.sero-part[data-side=Left]')) && /1 Slight/.test(await t.textContent('.sero-part[data-side=Left]')));

    console.log('Seroma: Google Sheet and two phones');
    const sheet = fakeSheet(), link = () => `${url}#gsheet=${encodeURIComponent(WEB)}&key=${sheet.key}`;
    const HEAD = ['id', 'timestamp', 'date', 'time', 'weekday', 'event', 'bristol_type', 'bristol_description'];
    sheet.key = 'ab12'.repeat(16); sheet.rows = [HEAD, ['old1', '2026-01-02T10:00:00-05:00', '2026-01-02', '10:00', 'Fri', 'Poop', '4', 'Like a sausage or snake, smooth and soft']];
    const a = await page({}, sheet); await a.goto(link()); await wait(1800); await a.click('[data-s=done] .big-go'); await wait(400);
    await pick(a, 'seromaL', 2); await pick(a, 'seromaR', 0); await wait(1500);
    const rows = () => sheet.rows.filter(x => /^Seroma/.test(x[5])), old1 = () => sheet.rows.find(x => x[0] === 'old1');
    check('both sides reach the Sheet in the same 8 columns', sheet.rows.every(x => x.length === 8) && JSON.stringify(sheet.rows[0]) === JSON.stringify(HEAD) && rows().map(x => `${x[5]}=${x[6]}`).sort().join() === 'Seroma left=2,Seroma right=0' && /Swelling 2 of 4/.test(rows().find(x => x[5] === 'Seroma left')[7]));
    check('rows that were in the Sheet stay as they were', !!old1() && old1()[5] === 'Poop' && String(old1()[6]) === '4');
    const b = await page({}, sheet); await b.goto(link()); await wait(1800); await b.click('[data-s=done] .big-go'); await wait(400);
    check('a second phone gets the same sides and levels', (await entries(b)).filter(x => /^seroma/.test(x.ev)).map(x => `${x.ev}${x.b}`).sort().join() === 'seromaL2,seromaR0');
    sheet.down = true; await pick(b, 'seromaL', 1); await wait(1200); sheet.down = false;
    await b.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); await wait(1500);
    check('logged without a connection, it reaches the Sheet afterwards', rows().length === 3);
    const v = sheet.ver; await a.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); await wait(1500);
    await a.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); await wait(1500);
    check('and then the first phone, with no needless rewriting', (await entries(a)).filter(x => /^seroma/.test(x.ev)).length === 3 && sheet.ver === v);
    sheet.rows = sheet.rows.filter(x => !/^Seroma/.test(x[5])); sheet.ver++; // what a phone still on the version before seroma does
    await a.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); await wait(1500);
    check('if a phone on an older version drops the rows, an updated phone puts them back', rows().length === 3);

    console.log('Seroma: files');
    await a.click('#settingsBtn');
    for (const [btn, name, type] of [['#expXlsx', 'log.xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'], ['#expCsv', 'log.csv', 'text/csv']]) {
      const [dl] = await Promise.all([a.waitForEvent('download'), a.click(btn)]), buffer = require('fs').readFileSync(await dl.path());
      const n = await page(); await n.goto(url); await n.click('[data-s=welcome] [data-close]'); await n.click('#settingsBtn');
      await n.setInputFiles('#impFile', { name, mimeType: type, buffer }); await wait(1200);
      const key = x => `${x.id}|${x.ts}|${x.ev}|${x.b}`;
      check(`${name}: export and import keeps every side and level`, (await entries(n)).map(key).sort().join() === (await entries(a)).map(key).sort().join());
    }

    console.log('Seroma: reduce motion and offline');
    const rm = await page({ reducedMotion: 'reduce' }); await rm.goto(url); await rm.click('[data-s=welcome] [data-close]');
    await rm.click('.act-sero'); const moving = await rm.evaluate(() => document.getAnimations().length);
    await rm.click('.s-btn[data-side=seromaR][data-level="2"]'); await wait(100);
    check('"reduce motion": nothing moves, and it logs and closes at once', moving === 0 && (await entries(rm)).length === 1 && await rm.isVisible('#actions'));
    const ctx = await browser.newContext({ ...devices['Pixel 7'] }), op = await ctx.newPage(); op.on('pageerror', e => problems.push(e.message));
    await op.goto(url); await op.evaluate(() => navigator.serviceWorker.ready); await op.reload(); await wait(500); await op.click('[data-s=welcome] [data-close]').catch(() => {});
    await ctx.setOffline(true); await op.reload(); await wait(800); await pick(op, 'seromaL', 4); await op.reload(); await wait(500);
    check('works with no internet and is still there after closing', (await entries(op)).some(x => x.ev === 'seromaL' && x.b === 4));
    await ctx.close();
    check('no script errors or security-policy violations', problems.length === 0, problems.slice(0, 3).join(' | '));
  } finally { await browser.close(); srv.close(); }
};
