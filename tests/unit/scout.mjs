// What the app says about a rival (js/scout.js): every number is counted right, and too few games say nothing.
import { scout, habits, PAIN } from '../../js/scout.js';
import { ASK } from '../../js/explain.js';
import { Board } from '../../js/core.js';
let bad = 0; const check = (ok, what, got = '') => { if (!ok) bad++; console.log(ok ? '  ok  ' : '  FAIL', what, ok ? '' : JSON.stringify(got)); };
const line = s => { const b = new Board(), out = []; for (const u of s.split(' ')) { if (!b.play(u)) throw new Error('not a move: ' + u); out.push(u); } return out; }, flat = r => [...r.why, ...r.style.map(x => x.slice(1)), ...r.plan].flat().join(' ').replace(/[\u2068\u2069]/g, '');
// They are Black, castle on move 4, and the queen comes out on move 5.
const A = line('e2e4 e7e5 g1f3 g8f6 f1c4 f8c5 e1g1 e8g8 d2d3 d8e7 b1c3 d7d6 c1g5 c8g4 h2h3 g4h5 a2a3 a7a6 f1e1 b8c6'), clk = A.map((_, i) => 600 - (i % 2 ? 4 : 20) * ((i >> 1) + 1));
const h = habits({ mv: A, clk, me: 'w', clock: '600' }); check(h.castle === 4 && h.side === 'short' && h.queen === 5 && h.first === 'e7e5' && !h.trade, 'castling, the queen and the first move are found', h); check(h.spent[0].every(s => s === 20) && h.spent[1].every(s => s === 4), 'and so is the time for each move', h.spent);
check(habits({ mv: A, clk, me: 'w', clock: '600+5' }).spent[1].every(s => s === 9), 'the extra seconds per move count'); check(habits({ mv: A, clk, me: 'b', clock: '1/86400' }).spent[0].length === 0, 'games over days have no speed');
// A review: white leaves the knight on c3 and bishop alone, as far as the labels say. Move 9 (half-move 16) is the blunder.
const rec = (cut, o = {}) => ({ me: 'w', res: 'l', mv: A.join(' '), cl: [...A].map((_, i) => i === cut ? 'X' : i === 9 ? 'M' : 'E').join(''), sc: [...Array(A.length + 1)].map((_, i) => (i > cut ? -700 : i > 4 && o.up ? 500 : 0) * (i % 2 ? -1 : 1)), bm: A.map(() => '-').join(' '), rp: {}, bl: {}, acc: [70, 90], ...o });
const G = (n, f = () => ({})) => [...Array(n)].map((_, i) => ({ id: 'g' + i, t: 1e12 + i, me: 'w', res: 'l', how: 'resignation', mv: A, clk, clock: '600', open: 'Italian Game', rec: rec(16), ...f(i) }));
let r = scout([], 'Rocky'); check(r.n === 0 && !r.why.length && !r.style.length, 'no games, nothing to say'); r = scout(G(2), 'Rocky'); check(!r.why.length && !r.style.length && !r.plan.length, 'two games are no pattern', flat(r));
r = scout(G(5, i => i ? {} : { res: 'w', rec: rec(99, { res: 'w' }) }), 'Rocky'); const t = flat(r);
check(r.n === 5 && r.won === 1 && r.lost === 4 && r.read === 5, 'wins and losses are counted', r); check(/Castles around move 4/.test(t) && /all 5 games, mostly short/.test(t) && /queen out early/.test(t) && /By move 6 in all 5/.test(t), 'how they play', t);
check(/Plays faster than you/.test(t) && /About 4 seconds a move\. You take 20/.test(t), 'how fast they play', t); check(/4 because you resigned/.test(t), 'how their wins come', t); check(/Most often: Italian Game, all 5 games\. You won 1 of those/.test(t), 'the opening, with the score', t);
check(/Most losses are decided in the first 10 moves/.test(t) && /all 4 lost games/.test(t), 'where the games turn', t); check(r.acc[0] === 70 && r.acc[1] === 90, 'whose accuracy is whose', r.acc); check(!/undefined|NaN|null/.test(t), 'every sentence is whole', t); check(r.plan.length > 0 && r.plan.length <= 4, 'one to four things to do', r.plan);
const t8 = flat(scout(G(8), 'Rocky')); check(/It is mostly about/.test(t8) && /8 of your 8 costly moves/.test(t8) && !/It is mostly about/.test(t), 'what most of it is about, once there are six costly moves', t8); check(r.show.length && r.show.every(x => x.k === 16 && x.full === 9), 'the examples are the moves themselves', r.show);
check(/You had some of these games won/.test(flat(scout(G(4, () => ({ rec: rec(16, { up: 1 }) })), 'Rocky'))) && !/some of these games won/.test(t), 'games you were winning are only named when there are any');
check(/on the clock/.test(flat(scout(G(4, () => ({ res: 't' })), 'Rocky'))) && !/on the clock/.test(t), 'losses on time too'); check(!scout(G(4, () => ({ rec: null })), 'Rocky').why.length, 'without reviews it only says how they play');
check(Object.keys(ASK).every(k => PAIN[k] && PAIN[k].length <= 26), 'every kind of slip has a short name', Object.keys(ASK).filter(k => !PAIN[k]));
console.log(bad ? `${bad} failed` : 'what is said about a rival adds up'); process.exit(bad ? 1 : 0);
