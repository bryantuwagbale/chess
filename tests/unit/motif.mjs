// What each move "did" (js/motif.js), which picks its sound and its buzz: known positions, one per kind, plus near misses.
import { Board, mTo, mCap, mPro, mFlag, CASTLE } from '../../js/core.js';
import { motif } from '../../js/motif.js';
const cases = [
  ['quiet move', 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', 'e2e4', 'move'],
  ['capture', 'rnbqkbnr/ppp1pppp/8/3p4/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2', 'e4d5', 'capture'],
  ['castle', 'r3k2r/pppppppp/8/8/8/8/PPPPPPPP/R3K2R w KQkq - 0 1', 'e1g1', 'castle'],
  ['castle long that pins', '3k4/8/8/3n4/8/8/8/R3K3 w Q - 0 1', 'e1c1', 'pin'],
  ['promotion', '8/P6k/8/8/8/8/8/K7 w - - 0 1', 'a7a8q', 'promote'],
  ['check', '4k3/8/8/8/8/8/8/4K2R w K - 0 1', 'h1h8', 'check'],
  ['discovered check', '3k4/8/8/8/3N4/8/8/3RK3 w - - 0 1', 'd4f5', 'check'],
  ['pin to the king', '4k3/3n4/8/8/8/8/8/4KB2 w - - 0 1', 'f1b5', 'pin'],
  ['pin to the queen', '4q2k/3n4/8/8/8/8/8/5B1K w - - 0 1', 'f1b5', 'pin'],
  ['no pin: pawn behind a guarded knight', '7k/4p3/3n4/8/8/8/8/K1B5 w - - 0 1', 'c1a3', 'move'],
  ['skewer through check', '4r3/8/2k5/8/8/8/8/3B3K w - - 0 1', 'd1a4', 'pin'],
  ['skewer queen to rook', '4r2k/8/2q5/8/8/8/7K/3B4 w - - 0 1', 'd1a4', 'pin'],
  ['no skewer: queen in front, queen attacker, both guarded', '4r2k/3r4/2q5/8/8/8/7K/3Q4 w - - 0 1', 'd1a4', 'move'],
  ['knight fork, king and rook', 'r3k3/8/8/1N6/8/8/8/4K3 w - - 0 1', 'b5c7', 'fork'],
  ['pawn fork', '8/8/2n1b3/8/3P4/8/8/K6k w - - 0 1', 'd4d5', 'fork'],
  ['queen hits two loose pieces', 'k7/8/8/1n3b2/8/8/8/K2Q4 w - - 0 1', 'd1d3', 'fork'],
  ['back-rank mate', '6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1', 'a1a8', 'mate'],
  ['capture with check', 'r1bqkbnr/pppp1ppp/2n5/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 0 1', 'h5f7', 'mate'],
  ['pawn pinned along a file does not count', '4k2r/7p/8/8/8/8/8/4K2R w - - 0 1', 'h1h3', 'move'],
  ['pawn pinned to its king on a diagonal', '4k3/3p4/8/8/8/8/8/4KB2 w - - 0 1', 'f1b5', 'pin'],
  ['rook pins a knight to an unguarded rook', '3r3k/8/8/3n4/8/8/8/R5K1 w - - 0 1', 'a1d1', 'pin'],
  ['capture with check, not mate', 'rnbqkbnr/ppppp1pp/8/5p2/8/4P3/PPPP1PPP/RNBQKBNR w KQkq - 0 1', 'd1h5', 'check'],
];
let bad = 0;
for (const [name, fen, u, want] of cases) {
  const b = new Board(fen), m = b.find(u); if (!m) { console.log('  FAIL', name, 'illegal move', u); bad++; continue; }
  const castle = mFlag(m) === CASTLE, plain = mPro(m) ? 'promote' : mCap(m) ? 'capture' : castle ? 'castle' : 'move';
  b.make(m); const to = [mTo(m)]; if (castle) to.push((mTo(m) & 7) === 6 ? mTo(m) - 1 : mTo(m) + 1); // the rook moved too
  const got = motif(b, to, plain); if (got !== want) bad++;
  console.log(got === want ? '  ok  ' : '  FAIL', name.padEnd(52), got, got === want ? '' : '(wanted ' + want + ')');
}
console.log(bad ? bad + ' failed' : 'every kind of move reads right'); process.exit(bad ? 1 : 0);
