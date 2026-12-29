// Several types in one poop, end to end: picking, adding later, editing, every number, the Sheet, files, older versions, old logs.
const { chromium, devices } = require('playwright');
const { serve, check } = require('./helpers');
const { fakeSheet } = require('./e2e.test.js');

const WEB = 'https://script.google.com/macros/s/AKfycbx_TEST/exec', J = JSON.stringify;
const HEAD = ['id', 'timestamp', 'date', 'time', 'weekday', 'event', 'bristol_type', 'bristol_description'];
const wait = ms => new Promise(r => setTimeout(r, ms));
const entries = p => p.evaluate(() => JSON.parse(localStorage.getItem('gl.snapshot') || '[]'));
const seed = async (p, url, list) => { await p.goto(url); await p.evaluate(l => { localStorage.setItem('gl.snapshot', JSON.stringify(l)); localStorage.setItem('gl.outbox', '{}'); localStorage.setItem('gl.seen', 'true'); }, list); await p.reload(); await wait(700); };
const add = b => `.b-row[data-b="${b}"] .b-add`, opt = b => `.b-opt[data-b="${b}"]`;
const logMix = async (p, ...bs) => { await p.click('.act-poop'); for (const b of bs) await p.click(add(b)); await p.click('#pickSave'); await wait(1700); };
const poke = p => p.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
const DAY = 864e5, day = (k, h = 9) => new Date(Date.now() - k * DAY).setHours(h, 0, 0, 0);
const kpis = p => p.$$eval('.kpi:not(.kpi-sero)', k => k.map(x => x.textContent));

module.exports = async function mix() {
  const { srv, url } = await serve();
  const browser = await chromium.launch(), problems = [];
  const page = async (opts = {}, sheet = null) => {
    const ctx = await browser.newContext({ ...devices['Pixel 7'], serviceWorkers: 'block', ...opts }), p = await ctx.newPage();
    p.setDefaultTimeout(8000);
    await ctx.addInitScript('delete window.showSaveFilePicker; delete window.showOpenFilePicker;');
    p.on('pageerror', e => problems.push(e.message)); p.on('dialog', d => d.accept().catch(() => {}));
    p.on('console', m => { if (m.type() === 'error' && /Content Security Policy|Refused to/i.test(m.text())) problems.push(m.text()); });
    if (sheet) await sheet.route(p);
    return p;
  };
  try {
    console.log('Several types: picking');
    let p = await page(); await p.goto(url); await wait(500); await p.click('[data-s=welcome] [data-close]');
    await p.click('.act-poop'); await p.click(opt(4)); await wait(1400);
    let e = await entries(p);
    check('one type is still two taps, and is stored as before', e.length === 1 && J(Object.keys(e[0])) === '["id","ts","ev","b"]' && e[0].b === 4 && await p.isVisible('#actions'));
    await p.click('.act-poop'); await wait(900); await p.click(add(6));
    check('a + starts a mix without saving anything yet', (await entries(p)).length === 1 && await p.isVisible('#pickSave') && (await p.textContent('#pickSave')) === 'Log type 6');
    await p.click(opt(4)); await p.click(add(2)); await p.click(opt(2));
    check('then a tap anywhere on a type adds it, and another takes it off', (await p.textContent('#pickSave')) === 'Log types 4 + 6' && await p.$$eval('.b-row.is-picked', r => r.map(x => x.dataset.b).join()) === '4,6' && await p.getAttribute(add(4), 'aria-pressed') === 'true');
    await p.click('#pickSave'); await p.click('#pickSave', { force: true, timeout: 500 }).catch(() => {}); await wait(1700);
    e = await entries(p);
    check('saving makes one poop that holds both types', e.length === 2 && J(e[1].bs) === '[4,6]' && e[1].b === 6 && await p.isVisible('#actions'));
    check('the message and Last time name both', /Types 4 \+ 6 logged/.test(await p.textContent('#toastText')) && /Poop · types 4 \+ 6/.test(await p.textContent('#recent')));
    await p.click('#toastUndo'); await wait(200);
    check('Undo removes the whole poop', (await entries(p)).length === 1);
    await p.click('.act-poop'); await p.click(add(1)); await p.click(add(1));
    check('with none picked there is nothing to save', await p.isDisabled('#pickSave'));
    await p.click('#pickCancel'); await p.click('.act-poop');
    check('Cancel forgets the mix', !(await p.isVisible('#pickBar')) && !(await p.$('.is-picked')) && (await entries(p)).length === 1);
    await p.click('#when [data-ago="30"]'); await p.click(add(3)); await p.click(add(5)); await p.click('#pickSave'); await wait(1700);
    e = (await entries(p)).find(x => x.bs); check('"30m ago" works for a mix', !!e && Math.abs(Date.now() - e.ts - 30 * 6e4) < 2e4);
    await p.click('#toastUndo');

    console.log('Several types: adding one after logging');
    await p.click('.act-poop'); await p.click(opt(5)); await p.click('#toastMore'); await wait(1300);
    check('"Add type" reopens the picker with that type already on', await p.isVisible('#picker') && await p.$$eval('.is-picked', r => r.map(x => x.dataset.b).join()) === '5' && !(await p.isVisible('#when')));
    await p.click(opt(7)); await p.click('#pickSave'); await wait(1700);
    e = await entries(p); check('it is added to the same poop', e.length === 2 && J(e[1].bs) === '[5,7]');
    await p.click('#toastUndo'); await wait(200);
    e = await entries(p); check('Undo takes only that type back off', e.length === 2 && J(e[1].bs) === '[5]' && e[1].b === 5);

    console.log('Several types: history and edit');
    await logMix(p, 2, 4, 7); await p.click('[data-tab=history]'); await wait(300);
    const row = '#historyList .row:has-text("Types 2 + 4 + 7")';
    check('History names every type, on one row', (await p.$$(row)).length === 1 && /Lumpy log \+ Smooth snake \+ Watery/.test(await p.textContent(row)) && /3 poops/.test(await p.textContent('.day-head')));
    await p.click(`${row} .row-main`);
    check('Edit shows them all switched on', await p.$$eval('.e-type.is-on', b => b.map(x => x.dataset.b).join()) === '2,4,7');
    for (const b of [2, 4, 7]) await p.click(`.e-type[data-b="${b}"]`);
    check('a recorded type cannot be lost by switching all off', await p.isDisabled('#editSave'));
    await p.click('.e-type[data-b="3"]'); await p.click('.e-type[data-b="1"]'); await p.click('#editSave'); await wait(300);
    check('types can be swapped', (await entries(p)).some(x => J(x.bs) === '[1,3]' && x.b === 3));
    await p.click('#historyList .row:has-text("Types 1 + 3") .row-main'); await p.click('.e-type[data-b="1"]'); await p.click('#editSave'); await wait(300);
    check('and a mix can go back to one', (await entries(p)).some(x => J(x.bs) === '[3]' && x.b === 3) && (await p.$$('#historyList .row:has-text("Type 3")')).length === 1);

    console.log('Several types: the numbers');
    const mk = (types) => types.map((t, i) => ({ id: 'q' + i, ts: day(6 - i), ev: 'poop', ...(Array.isArray(t) ? { b: t[1], bs: t } : { b: t }) }));
    const n1 = await page(); await seed(n1, url, mk([4, 4, 4, [4, 6], 4, 4])); const k1 = await kpis(n1);
    const n2 = await page(); await seed(n2, url, mk([4, 4, 4, 5, 4, 4])); const k2 = await kpis(n2);
    check('per day, average and time between match a log where the mix is one poop of the middle type', J(k1) === J(k2), `${k1} / ${k2}`);
    await n1.click('[data-tab=trends]'); await n2.click('[data-tab=trends]'); await wait(300);
    const weeks = q => q.$$eval('table.weeks td', t => t.map(x => x.textContent).join('|')), bars = q => q.$eval('#trends .card:has(h3:text-is("Poops per day")) svg', s => s.innerHTML);
    check('weekly averages and the daily chart match too', await weeks(n1) === await weeks(n2) && await bars(n1) === await bars(n2));
    const cards = await n1.$$eval('#trends .card', c => c.map(x => x.textContent).join('\n'));
    check('Patterns: average 4.2, 17% loose, and says how a mix counts', /Average type 4\.2/.test(cards) && /0% hard \(1–2\), 17% loose/.test(cards) && /A mixed poop counts once/.test(cards));
    check('Type mix says 6 poops and explains the extra', /6 poops with a recorded type\. A mixed poop shows under each/.test(cards));
    check('the type chart joins the two dots of the mix', (await n1.$$('.mix-line')).length === 1);
    check('a log with no mix says nothing about mixes', !/mixed/i.test(await n2.textContent('#trends')) && !(await n2.$('.mix-line')));

    console.log('Several types: the Google Sheet');
    const sheet = fakeSheet(), link = () => `${url}#gsheet=${encodeURIComponent(WEB)}&key=${sheet.key}`;
    sheet.key = 'ab12'.repeat(16); sheet.rows = [HEAD, ['old1', '2026-01-02T10:00:00-05:00', '2026-01-02', '10:00', 'Fri', 'Poop', '4', 'Like a sausage or snake, smooth and soft']];
    const open = async () => { const q = await page({}, sheet); await q.goto(link()); await wait(1800); await q.click('[data-s=done] .big-go'); await wait(400); return q; };
    const a = await open(); await logMix(a, 4, 6); await wait(1500);
    const rows = () => sheet.rows.slice(1), mixRow = () => rows().find(r => r[0] !== 'old1');
    check('a mix is one row in the same 8 columns, listing every type', rows().length === 2 && sheet.rows.every(r => r.length === 8) && String(mixRow()[6]) === '6' && mixRow()[7] === 'Types 4 + 6: Smooth snake + Mushy');
    check('rows that were in the Sheet stay as they were', rows().find(r => r[0] === 'old1').slice(5).join('|') === 'Poop|4|Like a sausage or snake, smooth and soft');
    const b = await open(), id = mixRow()[0], of = async q => J((await entries(q)).find(x => x.id === id).bs);
    check('a second phone gets every type', await of(b) === '[4,6]');
    let v = sheet.ver; await poke(a); await wait(1200); await poke(b); await wait(1200);
    check('two phones agree, with no needless rewriting', sheet.ver === v);
    // what a phone on version 19 or older does when it saves: the same row with one type and its own description
    const oldSave = (type = null, ts = null) => { const r = mixRow(); if (type) r[6] = String(type); if (ts) r[1] = ts; r[7] = 'Fluffy pieces with ragged edges, a mushy stool'; sheet.ver++; };
    oldSave(); await poke(b); await wait(1500);
    check('an older phone trims the row to one type; the next updated phone puts them back', mixRow()[7] === 'Types 4 + 6: Smooth snake + Mushy' && await of(b) === '[4,6]');
    oldSave(null, '2026-01-03T07:00:00-05:00'); await poke(a); await wait(1500);
    check('a time changed on the older phone is kept, and so are the types', (await entries(a)).find(x => x.id === id).ts === Date.parse('2026-01-03T07:00:00-05:00') && await of(a) === '[4,6]' && /^2026-01-03/.test(mixRow()[2]) && /^Types 4/.test(mixRow()[7]));
    oldSave(2); await poke(a); await wait(1500); await poke(b); await wait(1500);
    check('a type changed on the older phone wins everywhere', (await entries(a)).find(x => x.id === id).b === 2 && await of(a) === undefined && await of(b) === undefined && String(mixRow()[6]) === '2');
    const edit = async (q, ...bs) => { await q.click('[data-tab=history]'); await q.click(`.row[data-id="${id}"] .row-main`); for (const x of bs) await q.click(`.e-type[data-b="${x}"]`); await q.click('#editSave'); await wait(1900); };
    await edit(a, 3, 7); await poke(b); await wait(1500);
    check('types added in Edit reach the other phone', await of(b) === '[2,3,7]');
    await edit(b, 2, 7); await poke(a); await wait(1500);
    check('going back to one type also reaches the other phone, and stays', await of(a) === '[3]' && /^Only type 3: /.test(mixRow()[7]) && (await entries(a)).find(x => x.id === id).b === 3);
    // a phone that was still on the older version, with its own time change waiting, is updated and opened
    await edit(a, 5); await poke(b); await wait(1500);
    await b.evaluate(i => { const l = JSON.parse(localStorage.getItem('gl.snapshot')), x = l.find(q => q.id === i), ts = x.ts + 36e5; delete x.bs; x.ts = ts;
      localStorage.setItem('gl.snapshot', JSON.stringify(l)); localStorage.setItem('gl.outbox', JSON.stringify({ gsheet: [{ op: 'edit', id: i, patch: { ts, b: x.b } }] })); }, id);
    await b.reload(); await wait(2500); await poke(a); await wait(1500);
    check('an older phone updated with a change still waiting keeps its change and gets every type', await of(b) === '[3,5]' && await of(a) === '[3,5]' && (await entries(a)).find(x => x.id === id).ts === Date.parse('2026-01-03T08:00:00-05:00') && /^Types 3 \+ 5/.test(mixRow()[7]));
    sheet.down = true; await a.click('[data-tab=home]'); await logMix(a, 1, 5, 7); await a.reload(); await wait(900); sheet.down = false; await poke(a); await wait(1800);
    check('logged with no connection and reopened, every type still reaches the Sheet', rows().some(r => /^Types 1 \+ 5 \+ 7: /.test(r[7])));

    console.log('Several types: files');
    await a.click('#settingsBtn');
    for (const [btn, name, type] of [['#expXlsx', 'log.xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'], ['#expCsv', 'log.csv', 'text/csv']]) {
      const [dl] = await Promise.all([a.waitForEvent('download'), a.click(btn)]), buffer = require('fs').readFileSync(await dl.path());
      const n = await page(); await n.goto(url); await n.click('[data-s=welcome] [data-close]'); await n.click('#settingsBtn');
      await n.setInputFiles('#impFile', { name, mimeType: type, buffer }); await wait(1200);
      const key = x => J([x.id, x.ts, x.ev, x.b, x.bs]), got = (await entries(n)).map(key).sort().join();
      check(`${name}: export and import keeps every type`, got === (await entries(a)).map(key).sort().join() && /\[1,5,7\]/.test(got));
    }

    console.log('Several types: a log from before');
    const old = []; for (let k = 20; k >= 1; k--) old.push({ id: `p${k}`, ts: day(k), ev: 'poop', b: k === 9 ? null : 1 + k % 7 }, { id: `m${k}`, ts: day(k, 15), ev: k % 3 ? 'imodium' : 'vomit', b: null });
    const o = await page(); await seed(o, url, old); await o.click('[data-tab=history]'); await wait(200); await o.click('[data-tab=trends]'); await wait(200);
    check('every old entry is untouched', J(await entries(o)) === J(old));
    await o.click('[data-tab=history]'); await o.click('.row[data-id=p9] .row-main');
    check('a poop with no type can still be edited without one', !(await o.isDisabled('#editSave')) && !(await o.$('.e-type.is-on')));
    await o.click('#editSave'); await o.click('.row[data-id=p8] .row-main'); await o.click('#editSave'); await wait(200);
    check('saving an old entry unchanged leaves it the same', J(await entries(o)) === J(old));

    console.log('Several types: small phones, reduce motion, offline');
    const wide = [];
    for (const width of [320, 360, 390, 430]) { const s = await page({ viewport: { width, height: 640 } }); await seed(s, url, [{ id: 'z', ts: Date.now() - 6e4, ev: 'poop', b: 4, bs: [1, 2, 3, 4, 5, 6, 7] }]);
      const fits = async what => { const x = await s.evaluate(() => [document.documentElement.scrollWidth - innerWidth, ...[...document.querySelectorAll('.b-add, .b-opt, .e-type, #pickSave, .toast')].filter(k => k.offsetParent || k.id === 'toast').map(k => Math.max(k.scrollWidth - k.clientWidth, Math.ceil(k.getBoundingClientRect().right - innerWidth)))]); if (x.some(n => n > 1)) wide.push(`${width} ${what} ${x}`); };
      await fits('home'); await s.click('.act-poop'); await wait(900); await s.click(add(1)); await s.click(add(7)); await wait(400); await fits('picker');
      const bar = await s.locator('#pickSave').boundingBox(); if (bar.y + bar.height > 640 || bar.y < 0) wide.push(`${width} save button off screen`);
      const key = await s.locator(add(3)).boundingBox(); if (key.width < 44 || key.height < 44) wide.push(`${width} + too small`);
      await s.click('#pickCancel'); await s.click('.act-poop'); await s.click(opt(3)); await wait(300); await fits('message'); await wait(1300);
      await s.click('[data-tab=history]'); await wait(200); await fits('history'); await s.click('.row[data-id=z] .row-main'); await wait(700); await fits('edit');
      const cut = await s.$eval('#editDlg', d => { const r = d.getBoundingClientRect(); return [...d.querySelectorAll('.e-type, button, input')].filter(k => k.getBoundingClientRect().right > r.right - 8 || k.getBoundingClientRect().left < r.left + 8).length; }); if (cut) wide.push(`${width} edit: ${cut} cut off`); }
    check('nothing is cut off at 4 phone widths, and the save button stays in reach', wide.length === 0, wide.slice(0, 4).join(' | '));
    const rm = await page({ reducedMotion: 'reduce' }); await rm.goto(url); await rm.click('[data-s=welcome] [data-close]');
    await rm.click('.act-poop'); await rm.click(add(4)); await rm.click(add(6)); const moving = await rm.evaluate(() => document.getAnimations().length); await rm.click('#pickSave'); await wait(100);
    check('"reduce motion": nothing moves, and it logs and closes at once', moving === 0 && (await entries(rm)).length === 1 && await rm.isVisible('#actions'));
    const ctx = await browser.newContext({ ...devices['Pixel 7'] }), op = await ctx.newPage(); op.on('pageerror', x => problems.push(x.message));
    await op.goto(url); await op.evaluate(() => navigator.serviceWorker.ready); await op.reload(); await wait(500); await op.click('[data-s=welcome] [data-close]').catch(() => {});
    await ctx.setOffline(true); await op.reload(); await wait(800); await logMix(op, 3, 7); await op.reload(); await wait(500);
    check('works with no internet and is still there after closing', J((await entries(op)).map(x => x.bs)) === '[[3,7]]');
    await ctx.close();
    check('no script errors or security-policy violations', problems.length === 0, problems.slice(0, 3).join(' | '));
  } finally { await browser.close(); srv.close(); }
};
