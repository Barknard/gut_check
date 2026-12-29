const { chromium, devices } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const { check, ROOT } = require('./helpers'), { fakeSheet } = require('./e2e.test.js');
const wait = ms => new Promise(r => setTimeout(r, ms));
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
const serve = st => new Promise(res => { const s = http.createServer((q, r) => { let p = new URL(q.url, 'http://x').pathname; if (p.endsWith('/')) p += 'index.html'; const f = path.join(st.root, p);
  if (!fs.existsSync(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': T[path.extname(f)] || 'text/plain', 'Cache-Control': 'no-cache' }); fs.createReadStream(f).pipe(r); }); s.listen(0, 'localhost', () => res({ s, url: `http://localhost:${s.address().port}/` })); });
const E = p => p.evaluate(() => JSON.parse(localStorage.getItem('gl.snapshot') || '[]'));
module.exports = async () => {
  const OLD = '/tmp/v17'; execSync(`git fetch -q --depth=1 origin 0a4d6ca09f0b7d55a53f0a3754c74f3c61b6e9c7 && git worktree add -f ${OLD} 0a4d6ca09f0b7d55a53f0a3754c74f3c61b6e9c7`, { cwd: ROOT });
  const b = await chromium.launch(), errs = [];
  const A = { root: OLD }, B = { root: OLD }, sa = await serve(A), sb = await serve(B), sheet = fakeSheet();
  sheet.key = 'ab12'.repeat(16); sheet.rows = [['id','timestamp','date','time','weekday','event','bristol_type','bristol_description']];
  const open = async s => { const c = await b.newContext({ ...devices['Pixel 7'] }), p = await c.newPage(); await c.addInitScript('delete window.showSaveFilePicker; delete window.showOpenFilePicker;'); p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => d.accept()); await sheet.route(p);
    await p.goto(`${s.url}#gsheet=${encodeURIComponent('https://script.google.com/macros/s/TEST/exec')}&key=${sheet.key}`); await wait(1800); await p.click('[data-s=done] .big-go'); await wait(400); await p.evaluate(() => navigator.serviceWorker.ready); return [c, p]; };
  console.log('Real version 17 to 18');
  const [ca, a] = await open(sa), [cb, o] = await open(sb);
  await a.click('.act-imod'); await a.click('.act-poop'); await a.click('.b-opt[data-b="4"]'); await wait(1300); await a.click('.act-vomit'); await wait(1800);
  const before = JSON.stringify(await E(a)); check('v17 is really running', !(await a.$('.act-sero')) && JSON.parse(before).length === 3);
  A.root = ROOT; await a.goto('about:blank'); await a.goto(sa.url); await wait(2500);
  check('reopening gives v18 with every v17 entry identical', !!(await a.$('.act-sero')) && /18/.test(await a.textContent('#appVer')) && JSON.stringify(await E(a)) === before);
  await a.click('.act-sero'); await a.click('.s-btn[data-side=seromaL][data-level="3"]'); await wait(3000);
  check('v18 writes seroma to the Sheet', sheet.rows.some(r => r[5] === 'Seroma left'));
  await o.click('.act-gasx'); await wait(2500);
  console.log('  after the v17 phone saves, Sheet rows:', sheet.rows.slice(1).map(r => r[5]).join(', '));
  check('the v17 phone keeps working next to v18', (await E(o)).length === 4);
  await a.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); await wait(2500);
  check('the v18 phone restores the seroma row and has the new Gas-X', sheet.rows.some(r => r[5] === 'Seroma left') && (await E(a)).length === 5);
  B.root = ROOT; await o.goto('about:blank'); await o.goto(sb.url); await wait(3500);
  check('once updated, the other phone gets the seroma entry', (await E(o)).some(e => e.ev === 'seromaL' && e.b === 3));
  await ca.setOffline(true); await a.reload(); await wait(1000); check('v18 opens offline after the update', !!(await a.$('.act-sero')) && (await E(a)).length === 5);
  check('no page errors', !errs.length, errs.join(' | '));
  console.log('Pictures');
  const now = Date.now(), at = (k, h) => new Date(now - k * 864e5).setHours(h, 0, 0, 0), list = [];
  for (let k = 13; k >= 1; k--) { list.push({ id: 'p' + k, ts: at(k, 9), ev: 'poop', b: 3 + k % 4 }); if (k % 3 === 0) list.push({ id: 'i' + k, ts: at(k, 11), ev: 'imodium', b: null }); }
  [4, 4, 3, 4, 3, 3, 2, 3, 2, 2, 1, 2].forEach((v, i) => list.push({ id: 'l' + i, ts: at(12 - i, 10), ev: 'seromaL', b: v })); [1, 1, 2, 1, 2, 2, 3, 3].forEach((v, i) => list.push({ id: 'r' + i, ts: at(9 - i, 10) + 6e4, ev: 'seromaR', b: v }));
  const sv = await serve({ root: ROOT });
  for (const [name, vp] of [['pixel', { width: 412, height: 839 }], ['small', { width: 320, height: 640 }]]) {
    const c = await b.newContext({ viewport: vp, deviceScaleFactor: name === 'pixel' ? 2 : 1.5, isMobile: true, hasTouch: true, serviceWorkers: 'block' }), p = await c.newPage();
    await p.goto(sv.url); await p.evaluate(l => { localStorage.setItem('gl.snapshot', JSON.stringify(l)); localStorage.setItem('gl.outbox', '{}'); localStorage.setItem('gl.seen', 'true'); }, list.sort((x, y) => x.ts - y.ts)); await p.reload(); await wait(1800);
    const shot = async (n, o = {}) => { const s = (await p.screenshot({ type: 'jpeg', quality: 62, ...o })).toString('base64'); for (let i = 0; i < s.length; i += 6000) console.log(`IMG ${name}-${n} ${s.slice(i, i + 6000)}`); };
    const wide = async n => check(`${name} ${n}: nothing runs off the side`, await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await wide('home'); await shot('home', { fullPage: true });
    await p.click('.act-sero'); await wait(1600); await wide('picker'); await shot('picker', { fullPage: true });
    await p.click('.s-btn[data-side=seromaR][data-level="4"]'); await wait(420); await shot('tap'); await wait(1200); await shot('after');
    await p.click('[data-tab=trends]'); await wait(1600); await wide('details'); await shot('details', { clip: { x: 0, y: 0, width: vp.width, height: 1080 }, fullPage: true });
    if (name === 'pixel') { await p.click('[data-tab=history]'); await wait(1500); await shot('history'); await p.click('#historyList .row .row-main'); await wait(900); await shot('edit'); }
  }
  await b.close(); [sa.s, sb.s, sv.s].forEach(s => { s.closeAllConnections(); s.close(); });
};
