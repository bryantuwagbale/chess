// The labels of a reviewed game (js/labels.js), checked with made-up engine scores: Brilliant only for a real sacrifice
// that wasn't needed to win, Great only for the one good answer to a slip, and Miss, Mistake and Blunder kept apart.
import { Board, START } from '../../js/core.js';
import { labels, sacrifice, chance, band, accuracy, KIND } from '../../js/labels.js';
let bad = 0; const check = (ok, what, got = '') => { if (!ok) bad++; console.log(ok ? '  ok  ' : '  FAIL', what, ok ? '' : JSON.stringify(got)); };

// ---- what counts as a sacrifice
const gives = (fen, u) => { const b = new Board(fen); return !!sacrifice(b, b.find(u)); };
const LEGAL = 'rn1qkbnr/ppp2p1p/3p2p1/4p3/2B1P1b1/2N2N2/PPPP1PPP/R1BQK2R w KQkq - 0 5';
for (const [what, fen, u, want] of [
  ['the queen, for a knight and an attack (Legal\'s mate)', LEGAL, 'f3e5', true],
  ['a bishop for a pawn in front of the king (Bxh7+)', 'rnbq1rk1/pppn1ppp/4p3/3pP3/1b1P4/2NB1N2/PPP2PPP/R1BQK2R w KQ - 0 1', 'd3h7', true],
  ['the queen, to let the rook in (Opera game)', '4kb1r/p2n1ppp/4q3/4p1B1/4P3/1Q6/PPP2PPP/2KR4 w k - 1 16', 'b3b8', true],
  ['the queen, to lock the king in (smothered mate)', '5r1k/6pp/7N/8/8/1Q6/8/6K1 w - - 0 1', 'b3g8', true],
  ['an even trade is none', 'rnbqkb1r/ppp1pppp/5n2/3p2B1/3P4/8/PPP1PPPP/RN1QKBNR w KQkq - 0 3', 'g5f6', false],
  ['a pawn is none (Queen\'s Gambit)', 'rnbqkbnr/ppp1pppp/8/3p4/3P4/8/PPP1PPPP/RNBQKBNR w KQkq - 0 2', 'c2c4', false],
  ['a piece that was lost anyway is none', 'Nk6/p7/8/8/8/8/PP6/4K3 w - - 0 1', 'e1e2', false],
  ['a piece you can take back the same moment is none', '4rk2/pb3p1p/2N1p2B/1p2n3/8/4P3/PP2BPPP/R3K2R w - - 0 1', 'c6a5', false],
  ['a quiet move is none', START, 'g1f3', false]
]) check(gives(fen, u) === want, `sacrifice: ${what}`, { fen, u });

// ---- whole moves. Each position gets [best move, its score, the second best score], for the side to move.
const run = (start, moves, look, o = {}) => labels({ start, moves, look: look.map(([uci, score, next]) => ({ lines: uci ? [{ uci, score, pv: [uci, ...(o.pv || [])] }, ...(next === undefined ? [] : [{ uci: '0000', score: next, pv: [] }])] : [] })), ...o });
const one = (what, fen, u, look, want, o) => { const r = run(fen, [u], look, o); check(r.cl === want, `${what}: ${KIND[want][0]}`, [r.cl, r.loss]); };
one('a queen given up for an attack', LEGAL, 'f3e5', [['f3e5', 260, 40], ['d6e5', -260]], '!');
one('nearly the best move is enough', LEGAL, 'f3e5', [['d2d4', 265, 260], ['d6e5', -262]], '!');
one('the same with the game won already', LEGAL, 'f3e5', [['f3e5', 1100, 900], ['d6e5', -1100]], 'B');
one('the same, but it leaves you worse', LEGAL, 'f3e5', [['f3e5', -120, -300], ['d6e5', 120]], 'B');
one('the same, but the engine likes another move better', LEGAL, 'f3e5', [['d2d4', 200, 190], ['d6e5', -140]], 'G');
one('a sacrifice that does not work', LEGAL, 'f3e5', [['d2d4', 60, 50], ['g4d1', 500]], 'X', { pv: ['d6e5'] });

const Q = '4k3/8/8/8/8/8/4P3/4K2R w K - 0 1'; // nothing special here: the labels follow from the scores alone
one('the best move', Q, 'h1h7', [['h1h7', 500, 480], ['e8d8', -500]], 'B');
one('almost as good', Q, 'h1h6', [['h1h7', 500, 480], ['e8d8', -495]], 'E');
one('a little worse', Q, 'h1h6', [['h1h7', 100, 80], ['e8d8', -50]], 'G');
one('worse', Q, 'h1h6', [['h1h7', 100, 80], ['e8d8', 0]], 'I');
one('a lot worse', Q, 'h1h6', [['h1h7', 100, 80], ['e8d8', 100]], 'M');
one('a big swing with nothing lost', Q, 'h1h6', [['h1h7', 500, 80], ['e8d8', 300]], 'M');
one('a big swing with a rook lost', '4k3/8/6p1/8/8/8/4P3/4K2R w K - 0 1', 'h1h5', [['h1h7', 500, 80], ['g6h5', 300]], 'X');
one('letting a checkmate in', 'rnbqkbnr/pppp1ppp/4p3/8/8/5P2/PPPPP1PP/RNBQKBNR w KQkq - 0 2', 'g2g4', [['e2e4', -60, -70], ['d8h4', 29999]], 'X');
one('a quicker checkmate missed, still winning by miles', Q, 'h1h6', [['h1h7', 29990, 900], ['e8d8', -1500]], 'E');
one('a known opening move', START, 'e2e4', [['e2e4', 30, 25], ['e7e5', -30]], 'K', { book: [true] });
one('the only legal move', 'k7/8/8/8/8/8/6r1/7K w - - 0 1', 'h1g2', [['h1g2', 0], ['a8b8', 0]], 'F');

// ---- after a slip by the other side
const two = (what, was, u, best, after, want, start = '4k2r/8/8/8/8/8/4P3/4K2R b K - 0 1') => { // White answers h8h7; `was` sets how bad that was
  const slip = { M: [80, 80], X: [300, 80], I: [0, 100] }[was] || [-150, -150], r = run(start, ['h8h7', u], [['h8h8', slip[0], slip[0]], [best[0], best[1] ?? slip[1], best[2]], ['e8d8', after]]); check(r.cl[1] === want, `${what}: ${KIND[want][0]}`, [r.cl, r.loss]);
};
two('their mistake, and you let it go', 'M', 'e2e3', ['h1h7', 150, 0], 50, 'S');
two('no mistake of theirs, the same loss', '', 'e2e3', ['h1h7', 150, 0], 50, 'M');
two('their mistake, and you take the rook that hangs there', 'M', 'h1h7', ['h1h7', 500, -100], -500, 'B');
{ // the one good answer to a mistake: every other move gives the game away
  const s = '4k3/8/8/8/8/8/4P3/4K2R b K - 0 1', r = run(s, ['e8d8', 'h1h7'], [['e8f8', 0, 0], ['h1h7', 300, -250], ['d8c8', -300]]); check(r.cl[1] === 'R', 'the one good answer to a slip: Great', r.cl);
  const q = run(s, ['e8f8', 'h1h7'], [['e8f8', -300, -300], ['h1h7', 300, -250], ['f8g8', -300]]); check(q.cl[1] === 'B', 'the only good move without a slip before it: Best', q.cl);
}

// ---- chances and accuracy
check(chance(0) === .5 && Math.abs(chance(200) + chance(-200) - 1) < 1e-9, 'even is 50%, and both sides add up to 100%');
check(chance(300, 2000) > chance(300, 600) && chance(300, 600) > .6, 'the same lead is worth more to a stronger player', [chance(300, 600), chance(300, 2000)]);
check(chance(29990) === chance(1000), 'a forced checkmate counts like ten pawns');
check([0, .03, .07, .15, .4].map(band).join('') === 'EGIMX', 'the bands follow Chess.com', [0, .03, .07, .15, .4].map(band));
const A = [[0, 0, 0, 0], [0, .02, .05, 0], [0, .1, .2, 0], [.3, .3, .3, .3]].map(accuracy);
check(accuracy([]) === null && A[0] === 100 && A.every((v, i) => !i || v < A[i - 1]) && A[3] < 30, 'accuracy: 100 for perfect play, lower with every slip', A);
console.log(bad ? `${bad} failed` : 'every label follows the rules'); process.exit(bad ? 1 : 0);
