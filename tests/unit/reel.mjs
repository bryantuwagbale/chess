// The script of the replay before a review (js/reelplan.js): its pace, and where every piece ends up.
import fs from 'node:fs';
const { times, script, spot } = await import('../../js/reelplan.js'), { Board, parsePGN, START } = await import('../../js/core.js');
let bad = 0; const check = (ok, what, got = '') => { if (!ok) bad++; console.log(ok ? '  ok  ' : '  FAIL', what, ok ? '' : JSON.stringify(got)); };
const LEN = [2, 20, 40, 80, 300]; check(LEN.every(n => [-1, 0, n >> 1, n - 1].every(s => { const { at, end } = times(n, s); return at.length === n && end <= 3000 && at.every((t, i) => !i || t >= at[i - 1]); })), 'every game is over within three seconds, in order', LEN.map(n => times(n, n >> 1).end));
const felt = n => times(n).at.filter(t => t < 800).length / n; check([40, 80, 120].every(n => felt(n) > .44), 'almost half the moves fall into the time an iPhone can tap', [40, 80, 120].map(felt));
const A = times(60, 30).at; check(A[31] - A[30] > 250 && A[30] - A[29] > 180 && A[32] - A[31] < 100, 'time slows around the move that decided the game', A.slice(28, 33));
// every made-up game, and castling to both sides, en passant and a promotion: the pieces left at the end stand as on the real board
const games = JSON.parse(fs.readFileSync(new URL('../fixtures/games.json', import.meta.url))).games.map(g => parsePGN(g.pgn)[0]).map(g => [g.start, g.moves.map(m => m.uci)]);
games.push([START, 'e2e4 a7a6 e4e5 d7d5 e5d6 a6a5 d6c7 a5a4 c7b8q a8b8 g1f3 d8d5 f1e2 c8e6 e1g1 b8a8 a2a3 e8c8'.split(' ').slice(0, 17)], ['r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1', ['e1c1', 'e8g8', 'd1d8', 'f8d8']]);
const no = games.filter(([st, mv]) => { const S = script(st, mv, mv.length >> 1), b = new Board(st); mv.forEach(u => b.play(u)); const a = S.men.filter(e => !e.gone).map(e => `${e.path.at(-1)?.s ?? e.s0}:${e.pro ? e.pro.p : e.p}`).sort().join(), z = [...Array(120).keys()].filter(s => !(s & 0x88) && b.b[s]).map(s => `${s}:${b.b[s]}`).sort().join(); return a !== z; });
check(!no.length, `in ${games.length} games every piece ends where it should`, no.map(g => g[1].join(' '))); 
const all = games.map(([st, mv]) => script(st, mv, 3)); check(all.every(S => S.men.every(e => e.path.every((p, i) => p.from <= p.to && p.from >= (i ? e.path[i - 1].to : 0)))), 'no piece leaves before it has landed'); check(all.every(S => [...S.tiles.values()].every(L => L.every(([t], i) => !i || t >= L[i - 1][0]))), 'the light on a square runs forward');
check(spot(['e2e4'], 0) === 0x34, 'the camera looks at the square the piece goes to');
console.log(bad ? `${bad} failed` : 'the replay is well planned'); process.exit(bad ? 1 : 0);
