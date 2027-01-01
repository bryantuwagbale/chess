// Today's five (js/daily.js): your own mistakes come first, then what your reviewed games show, then a challenge. And the days in a row.
import fs from 'node:fs';
const { weak, match, plan, run, said } = await import('../../js/daily.js');
let bad = 0; const check = (ok, what, got = '') => { if (!ok) bad++; console.log(ok ? '  ok  ' : '  FAIL', what, ok ? '' : JSON.stringify(got)); };
const data = n => JSON.parse(fs.readFileSync(new URL(`../../data/${n}.json`, import.meta.url))), bank = { safe: data('safe'), free: [...data('free'), ...data('hang')], force: data('force'), plan: data('plan') }, all = Object.values(bank).flat(), by = id => all.find(r => r.id === id);
const state = o => ({ lv: { safe: 560, free: 560, force: 640, plan: 600 }, hist: { safe: [], free: [], force: [], plan: [] }, seen: [], srs: {}, reps: 40, ...o });
const game = (t, ...causes) => ({ t, mv: 'e2e4', tp: causes.map(cause => ({ cause })) }), NOW = 1e12;

const R = [game(3, 'fork', 'mate'), game(2, 'fork', 'drift'), game(1, 'fork', 'guard', 'guard')], W = weak(R);
check(W[0].cause === 'fork' && W[0].n === 3 && W[0].games === 3 && W[1].cause === 'guard', 'what costs you the most comes first', W);
check(said(W[0]) === '\u201cWalked into a fork\u201d came up 3 times in your last 3 reviewed games.' && said({ cause: 'mate', n: 1, games: 1 }).endsWith('came up once in your last reviewed game.'), 'and it is said with the count', said(W[0]));
check(weak([...Array(10)].map((_, i) => game(50 + i, 'free')).concat(R))[0].n === 10 && weak([...Array(10)].map((_, i) => game(50 + i, 'free')).concat(R)).length === 1, 'only the last ten games count');
check(!weak([{ ...game(9, 'fork'), bot: 500 }]).length, 'practice games against the bot do not');

let D = plan(state(), R, bank, NOW), at = D.map(x => by(x.id));
check(D.length === 5 && new Set(D.map(x => x.id)).size === 5, 'five different positions', D);
check(/fork/.test(at[0].th) && /fork/.test(at[1].th) && at[2].t === 'safe' && at[3].t === 'safe', 'games lost to forks and loose pieces give forks and loose pieces', at.map(r => r.th || r.t));
check(/fork/.test(at[4].th) && at[4].r >= 760 && /challenge/.test(D[4].why), 'the last one is a fork too, and harder than your level', [at[4].r, D[4].why]);
check(at.slice(0, 2).every(r => Math.abs(r.r - 640) < 300), 'the others are near your level', at.map(r => r.r));
const own = { mA: { n: 0, due: 0, t: 'safe', rep: { id: 'mA' } }, mB: { n: 1, due: NOW - 5, t: 'free', rep: { id: 'mB' } }, mC: { n: 1, due: NOW + 9e9, t: 'free', rep: { id: 'mC' } }, [bank.plan[0].id]: { n: 0, due: 0, t: 'plan' } };
D = plan(state({ srs: own }), R, bank, NOW); check(D[0].id === 'mA' && D[2].id === 'mB' && !D.some(x => x.id === 'mC'), 'your own mistakes that are due come first and third, others wait for their day', D);
D = plan(state({ srs: { [bank.plan[0].id]: { n: 0, due: 0, t: 'plan' }, gone: { n: 0, due: 0, t: 'plan' } } }), [], bank, NOW); check(D[0].id === bank.plan[0].id && D[0].why === 'You missed this one before.' && !D.some(x => x.id === 'gone'), 'a missed training position comes back, and one that no longer exists does not', D);
D = plan(state({ hist: { safe: [1, 1, 1, 1], free: [0, 0, 0, 1], force: [1, 1, 1, 1], plan: [1, 1, 1, 1] } }), [], bank, NOW); check(by(D[1].id).t === 'free' && /miss most/.test(D[1].why), 'without reviews, the question you miss most comes up', D);
D = plan(state({ reps: 0 }), [], bank, NOW); check(D.length === 5 && !D.some(x => x.why) && new Set(D.map(x => by(x.id).t)).size === 4, 'on a new phone: one of each kind, and no challenge yet', D.map(x => by(x.id).t));
const seen = all.map(r => r.id); D = plan(state({ seen }), R, bank, NOW); check(D.length === 5, 'when everything has been seen, there are still five', D);
D = plan(state({ lv: { safe: 2600, free: 2600, force: 2600, plan: 2600 } }), R, bank, NOW); check(D.length === 5, 'above the hardest puzzle too', D);
for (const c of ['mate', 'missmate', 'fork', 'combo', 'missed', 'free', 'square', 'threat', 'guard', 'drift']) if (!match({ cause: c }, state(), bank, { seen: new Set(), not: new Set(), rnd: () => 0 })) check(false, 'every cause has positions to practice: ' + c);

let P = run({}, '2026-05-01'); check(P.n === 1, 'the first day is 1', P); P = run(P, '2026-05-01'); check(P.n === 1, 'a second set that day changes nothing', P);
P = run(P, '2026-05-02'); P = run(P, '2026-05-04'); check(P.n === 3 && P.free === '2026-05-03', 'one missed day is free', P);
check(run(P, '2026-05-06').n === 1, 'a second one in the same week is not', run(P, '2026-05-06')); let L = P; for (let d = 5; d < 10; d++) L = run(L, `2026-05-0${d}`); check(run(L, '2026-05-11').n === 9, 'a week later it is free again', run(L, '2026-05-11'));
check(run(P, '2026-05-07').n === 1, 'two missed days end it'); check(run({ last: '2026-12-31', n: 9 }, '2027-01-01').n === 10, 'the new year does not');
console.log(bad ? `${bad} failed` : 'today\u2019s five are picked for you'); process.exit(bad ? 1 : 0);
