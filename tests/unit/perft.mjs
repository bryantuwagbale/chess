// The move generator against published perft counts (chessprogramming.org), and the incremental state
// (hash keys, eval, phase) restored exactly after every make/unmake.
import { Board } from '../../js/core.js';
const buf = Array.from({ length: 12 }, () => []);
function perft(b, d) { const o = buf[d], n = b.gen(o, false), us = b.turn; let c = 0; for (let i = 0; i < n; i++) { b.make(o[i]); if (!b.inCheck(us)) c += d === 1 ? 1 : perft(b, d - 1); b.unmake(); } return c; }
const T = [
  ['rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', 5, 4865609],
  ['r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1', 4, 4085603],
  ['8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1', 5, 674624],
  ['r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1', 4, 422333],
  ['rnbq1k1r/pp1Pbppp/2p5/8/2B5/8/PPP1NnPP/RNBQK2R w KQ - 1 8', 4, 2103487],
  ['r4rk1/1pp1qppp/p1np1n2/2b1p1B1/2B1P1b1/P1NP1N2/1PP1QPPP/R4RK1 w - - 0 10', 4, 3894594]];
let bad = 0;
for (const [f, d, want] of T) {
  const b = new Board(f), before = [b.lo, b.hi, b.mg, b.eg, b.ph].join(), t = Date.now(), got = perft(b, d), same = [b.lo, b.hi, b.mg, b.eg, b.ph].join() === before;
  if (got !== want || !same) bad++;
  console.log(got === want && same ? '  ok  ' : '  FAIL', `depth ${d}: ${got} (want ${want})${same ? '' : ', state not restored'}, ${Date.now() - t} ms`);
}
console.log(bad ? `${bad} failed` : 'all perft counts match'); process.exit(bad ? 1 : 0);
