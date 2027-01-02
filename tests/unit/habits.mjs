// The mistakes you repeat (js/habits.js): games are counted, and luck is never called progress.
const { habits, habitOf, trend, HABITS } = await import('../../js/habits.js'), { CAUSES } = await import('../../js/coach.js');
let bad = 0; const check = (ok, what, got = '') => { if (!ok) bad++; console.log(ok ? '  ok  ' : '  FAIL', what, ok ? '' : JSON.stringify(got)); };
const game = (t, ...c) => ({ t, mv: 'e2e4', tp: c.map((cause, i) => ({ cause, drop: 50 - i })) }), run = (from, n, k, cause) => [...Array(n)].map((_, i) => i < k ? game(from + i, cause) : game(from + i));
const all = Object.values(HABITS).flatMap(x => x.of); check(new Set(all).size === all.length && Object.keys(CAUSES).filter(c => !all.includes(c)).join() === 'drift', 'every cause but drifting belongs to one habit', all);
let R = [...run(100, 10, 3, 'guard'), ...run(50, 10, 8, 'square'), ...run(1, 10, 10, 'threat')], H = habits(R);
check(H[0].k === 'hang' && H[0].now === 3 && H[0].was === 8 && H[0].n === 10 && H[0].m === 10, 'the last ten are counted next to the ten before, and older ones are left out', H);
check(habits([game(3, 'guard', 'square', 'threat'), game(2), game(1)])[0].now === 1, 'a game counts once, however often it happened');
check(!habits([game(2, 'guard'), game(1)]).length && !habits([1, 2, 3].map(t => ({ ...game(t, 'guard'), bot: 500 }))).length, 'nothing under three games, and practice games do not count');
const t = (now, was, n = 10, m = 10) => trend({ now, was, n, m });
check(/real progress/.test(t(3, 8)) && /real progress/.test(t(4, 8)) && /luck/.test(t(5, 8)) && /luck/.test(t(8, 5)) && /practice/.test(t(8, 4)) && /same/.test(t(5, 5)), 'only a change of four games or more means something', [t(4, 8), t(5, 8), t(8, 4)]);
check(t(3, 0, 10, 3) === 'After 7 more reviewed games you can see if it gets better.' && /1 more reviewed game /.test(t(3, 0, 10, 9)), 'with too few games it says how many are missing', t(3, 0, 10, 3));
let x = habitOf(game(200, 'fork', 'guard'), [game(200, 'fork', 'guard'), ...R]); check(x.k === 'trick' && x.here && x.text === 'You allowed a tactic or a mate. It happened in 1 of your last 10 reviewed games.', 'a review speaks about its costliest habit', x);
x = habitOf(game(200), [game(200), ...R]); check(x.k === 'hang' && !x.here && /not one of your biggest mistakes here/.test(x.text), 'or says that your usual one stayed away', x);
x = habitOf(R[19], R); check(/the 10 reviewed games up to this one/.test(x.text) && x.now === 8 && x.was === 10, 'an older review counts up to that game', x);
check(habitOf({ ...game(9, 'guard'), bot: 500 }, R) === null && habitOf(game(1), [game(1), game(0), game(-1)]) === null, 'a practice game, or no habit at all, says nothing');
console.log(bad ? `${bad} failed` : 'habits are counted fairly'); process.exit(bad ? 1 : 0);
