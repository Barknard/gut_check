// Statistics used by "Did you know?", and release bookkeeping. Runs in plain Node.
const fs = require('fs'), path = require('path');
const { check, ROOT } = require('./helpers');

module.exports = async function unit() {
  console.log('Statistics');
  const src = fs.readFileSync(path.join(ROOT, 'app.js'), 'utf8');
  const block = src.slice(src.indexOf('const ST = (() => {'), src.indexOf('function didYouKnow'));
  const mean = a => a.length ? a.reduce((s, x) => s + x, 0) / a.length : NaN; // used inside the block
  const ST = eval(block.replace('const ST = ', '(').replace(/;\s*$/, ')'));
  const near = (got, want, tol) => Math.abs(got - want) <= tol;
  // reference values: standard tables, and hand-worked examples
  check('t-test p, t=2.228 df=10 → 0.05', near(ST.tP(2.228, 10), .05, .001));
  check('t-test p, t=2.0 df=30 → 0.0546', near(ST.tP(2.0, 30), .0546, .001));
  check('normal p, z=1.96 → 0.05', near(ST.zP(1.96), .05, .001));
  check('chi-square p, 3.841 df=1 → 0.05', near(ST.gammq(.5, 3.841 / 2), .05, .001));
  check('chi-square p, 11.07 df=5 → 0.05', near(ST.gammq(2.5, 11.07 / 2), .05, .001));
  check('Fisher exact, tea-tasting table → 0.00276', near(ST.fisher(1, 9, 11, 3), .002759, .0002));
  check('Fisher exact, [[3,1],[1,3]] → 0.486', near(ST.fisher(3, 1, 1, 3), .4857, .001));
  check('Welch t-test, worked example → 0.040', near(ST.welch([1, 2, 3, 4, 5], [3, 4, 5, 6, 7, 8]), .0398, .002));
  check('Mann-Whitney with ties, worked example → 0.0051', near(ST.mannWhitney([1, 2, 3, 4, 5, 6, 7, 8, 9, 10], [6, 7, 8, 9, 10, 11, 12, 13, 14, 15]), .0051, .0005));
  const r = ST.slope([1, 2, 3, 4, 5, 6, 7, 8], [2.1, 3.9, 6.2, 7.8, 10.1, 12.2, 13.8, 16.1]);
  check('regression slope ≈ 2 and clearly significant', near(r.b, 2, .05) && r.p < 1e-6);
  check('identical groups → p = 1', near(ST.welch([1, 2, 3, 4, 5, 6], [1, 2, 3, 4, 5, 6]), 1, 1e-9));
  check('no spread, different means → extremely significant', ST.welch([1, 1, 1, 1], [3, 3, 3, 3]) < 1e-9);
  check('no spread, same means → p = 1', ST.welch([2, 2, 2], [2, 2, 2]) === 1);

  console.log('Seroma trend');
  const app = src.slice(src.indexOf('function seroTrend'), src.indexOf('/* ---------- end seroma trend'));
  const seroTrend = eval(`(() => { const startOfDay = ts => { const d = new Date(ts); d.setHours(0, 0, 0, 0); return d.getTime(); }; ${app}; return seroTrend; })()`);
  const T0 = new Date(2026, 0, 1, 9).getTime(), log = levels => levels.flatMap((v, i) => [].concat(v).map((b, j) => ({ ts: T0 + i * 864e5 + j * 36e5, b }))); // one item per day, a list for several that day
  const dir = levels => seroTrend(log(levels)).dir;
  check('going down reads as smaller, going up as bigger', dir([4, 4, 3, 3, 2, 2, 1]) === 'smaller' && dir([1, 1, 2, 3, 3, 4]) === 'bigger');
  check('no change, or less than half a level, reads as about the same', dir([2, 2, 2, 2]) === 'same' && dir([2, 2, 2, 2, 2, 3]) === 'same');
  check('reaching level 0 counts', dir([2, 1, 0, 0]) === 'smaller' && seroTrend(log([1, 0])).to === 0);
  check('one day of entries gives no trend yet', dir([[1, 3, 4]]) === null && dir([]) === null);
  check('a day with many entries counts as one day', seroTrend(log([[4, 4, 4, 4, 0], 2])).from === 3.2);

  console.log('Seroma tile');
  const tz = process.env.TZ; process.env.TZ = 'America/New_York'; // has daylight saving
  const tileSrc = src.slice(src.indexOf('const STALE_DAYS'), src.indexOf('/* ---------- end seroma tile'));
  const { span, tile, back } = eval(`(() => { const DAY = 864e5, startOfDay = ts => { const d = new Date(ts); d.setHours(0, 0, 0, 0); return d.getTime(); },
    shortDay = ts => new Date(ts).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }); ${tileSrc}; return { span: seroSpan, tile: seroTile, back: threeMonthsBefore }; })()`);
  const at = (y, m, d, h = 12, min = 0) => new Date(y, m - 1, d, h, min).getTime(), list = (...a) => a.map(([ts, b]) => ({ ts, b }));
  const show = (l, r, now) => { const x = tile(span(l, now), span(r, now), now); return `${x.label}|${x.val}|${x.sub}`; }, JAN = at(2026, 1, 20);
  check('nothing logged, or only "None"', show([], [], JAN) === 'Seroma|–|none logged' && show(list([at(2026, 1, 5), 0]), [], JAN) === 'Seroma|–|none logged');
  check('a current one counts from its first day', show(list([at(2026, 1, 8), 1], [at(2026, 1, 15), 3]), [], JAN) === 'Seroma so far|12d|left, since Jan 8');
  check('it begins at 0 and turns over at midnight, not after 24 hours', show([], list([at(2026, 1, 8, 23, 50), 2]), at(2026, 1, 8, 23, 59)) === 'Seroma so far|0d|right, began today' && show([], list([at(2026, 1, 8, 23, 50), 2]), at(2026, 1, 9, 0, 1)).includes('|1d|'));
  check('both sides show, with the longer one large', show(list([at(2026, 1, 15), 1]), list([at(2026, 1, 13), 2]), JAN) === 'Seroma so far|7d|left 5d · right 7d');
  check('level 0 ends it and starts the other count', show(list([at(2026, 1, 8), 2], [at(2026, 1, 17), 0], [at(2026, 1, 19), 0]), [], JAN) === 'Since seroma|3d|left, ended Jan 17' && show(list([at(2026, 1, 8), 2], [at(2026, 1, 20, 8), 0]), [], JAN) === 'Since seroma|0d|left, ended today');
  check('one side over, the other still going: the current one shows', show(list([at(2026, 1, 8), 2], [at(2026, 1, 17), 0]), list([at(2026, 1, 16), 1]), JAN) === 'Seroma so far|4d|right, since Jan 16');
  check('if it comes back, the count starts again', show(list([at(2026, 1, 1), 2], [at(2026, 1, 5), 0], [at(2026, 1, 18), 1]), [], JAN).includes('|2d|left, since Jan 18'));
  check('deleting or editing the "None" entry makes it current again', show(list([at(2026, 1, 15), 2]), [], JAN).includes('so far|5d') && show(list([at(2026, 1, 15), 2], [at(2026, 1, 17), 1]), [], JAN).includes('so far|5d'));
  check('7 days without an entry still counts, 8 days stops at the last one', show(list([at(2026, 1, 10), 2], [at(2026, 1, 13), 2]), [], JAN).includes('|10d|') && show(list([at(2026, 1, 9), 2], [at(2026, 1, 12), 2]), [], JAN) === 'Seroma so far|3d|left, as of Jan 12');
  check('one side fresh, one not: says which to check', show(list([at(2026, 1, 1), 2]), list([at(2026, 1, 18), 2]), JAN) === 'Seroma so far|2d|right · check left');
  check('clock changes do not shift the days (March and November)', show(list([at(2026, 3, 5, 0, 30), 1], [at(2026, 3, 9), 1]), [], at(2026, 3, 10, 0, 10)).includes('|5d|') && show(list([at(2026, 10, 30, 23, 30), 1], [at(2026, 11, 2), 1]), [], at(2026, 11, 3, 23, 50)).includes('|4d|'));
  const ended = d => show(list([at(2025, 9, 1), 2], [d, 0]), [], JAN);
  check('3 months back is the limit', ended(at(2025, 10, 20, 0, 5)) === 'Since seroma|92d|left, ended Oct 20' && ended(at(2025, 10, 19, 23, 55)) === 'Seroma|–|none in 3 months' && show(list([at(2025, 10, 1), 3]), [], JAN) === 'Seroma|–|none in 3 months');
  check('3 months before May 31 is the end of February', back(at(2026, 5, 31)) === at(2026, 2, 28, 0));
  check('a longer current one keeps its real length', show(list([at(2025, 9, 1), 2], [at(2026, 1, 19), 1]), [], JAN).includes('so far|141d'));
  if (tz === undefined) delete process.env.TZ; else process.env.TZ = tz;

  console.log('Several types in one poop');
  const T = eval(`(() => { const BRISTOL = [null, ...['Hard lumps', 'Lumpy log', 'Cracked log', 'Smooth snake', 'Soft blobs', 'Mushy', 'Watery'].map(name => ({ name, desc: name + ' in words' }))], isSero = () => false, mean = a => a.reduce((s, x) => s + x, 0) / a.length;
    ${src.slice(src.indexOf('const typesOf'), src.indexOf('/* ---------- end several types'))} ${src.slice(src.indexOf('function describe'), src.indexOf('const csvCell'))}
    return { packTypes, tidy, typeAvg, inBand, readTypes, describe, typeText }; })()`);
  const J = JSON.stringify, mix = (...l) => ({ ev: 'poop', ...T.packTypes(l) });
  check('one type is stored exactly as before, with no list', J(T.packTypes([4])) === '{"b":4,"bs":null}' && J(T.packTypes([])) === '{"b":null,"bs":null}');
  check('several are sorted, without repeats, and the main type is a whole number near the middle', J(T.packTypes([6, 4, 6])) === '{"b":6,"bs":[4,6]}' && T.packTypes([4, 5]).b === 5 && T.packTypes([1, 6, 7]).b === 6 && T.packTypes([3, 4, 5]).b === 4 && T.packTypes([1, 7]).b === 7);
  check('a mixed poop adds one number to the average: the middle of its types', T.typeAvg(mix(4, 6)) === 5 && T.typeAvg(mix(1, 7)) === 4 && T.typeAvg({ ev: 'poop', b: 3 }) === 3);
  check('hard or loose if any part was', T.inBand(mix(2, 4), 1, 2) && !T.inBand(mix(3, 4), 1, 2) && T.inBand(mix(4, 7), 6, 7));
  let bad = 0; for (let m = 1; m < 128; m++) { const l = [1, 2, 3, 4, 5, 6, 7].filter(b => m >> (b - 1) & 1);
    for (const had of [false, true]) { const p = T.packTypes(l, had), back = T.readTypes(String(p.b), T.describe({ ev: 'poop', ...p })); if (J(back) !== J(p) || T.tidy({ ev: 'poop', ...p, bs: p.bs || [9] }).bs !== (p.bs || undefined)) bad++; } }
  check('all 127 combinations survive being written to a row and read back', bad === 0, `${bad} failed`);
  check('a type changed by hand in the Sheet wins over the old description', J(T.readTypes('3', 'Types 4 + 6: Smooth snake + Mushy')) === '{"b":3,"bs":null}');
  check('a list typed by hand is read: "4, 6", "4 and 6", "Types 6+4"', ['4, 6', '4 and 6', 'Types 6+4', '4/6', '6 4'].every(c => J(T.readTypes(c, '')) === '{"b":6,"bs":[4,6]}'));
  check('old cells read as they always did', J(['4', ' 7 ', 'Type 2', '', '0', '8', '44', '4.5', '4-6', 'n/a', undefined].map(c => T.readTypes(c, 'Like a sausage or snake, smooth and soft').b)) === '[4,7,2,null,null,null,null,null,null,null,null]');
  check('a list that no longer fits its type is dropped', !('bs' in T.tidy({ ev: 'poop', b: 2, bs: [4, 6] })) && !('bs' in T.tidy({ ev: 'vomit', b: null, bs: [4, 6] })) && !('bs' in T.tidy({ ev: 'poop', b: 6, bs: 'x' })));

  console.log('Release');
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8'), sw = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
  const v = sw.match(/const VERSION = '(\w+)'/)[1];
  check(`index.html loads app.js and styles.css at version ${v} (same as sw.js)`, html.includes(`app.js?v=${v}"`) && html.includes(`styles.css?v=${v}"`));
  check('every file the offline cache needs exists', [...sw.matchAll(/'([^']+\.(?:png|svg|webmanifest|gs|html))(?:\?v=\w+)?'/g)].every(m => fs.existsSync(path.join(ROOT, m[1]))));
  check('no inline event handlers (blocked by the security policy)', !/\son[a-z]+="/i.test(html));
  check('security policy present', html.includes('Content-Security-Policy'));
};
