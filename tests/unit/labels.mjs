// The labels of a reviewed game (js/labels.js), checked with made-up engine scores: Brilliant only for a real sacrifice
// that wasn't needed to win, Great only for the only good move, and Miss, Mistake and Blunder kept apart.
import { Board, START, sqName } from '../../js/core.js';
import { played, labels, gift, chance, band, accuracy, KIND } from '../../js/labels.js';
let bad = 0; const check = (ok, what, got = '') => { if (!ok) bad++; console.log(ok ? '  ok  ' : '  FAIL', what, ok ? '' : JSON.stringify(got)); };

// ---- what counts as a gift: a piece they can win, put or left there on purpose. was: the position before their last move.
const LEGAL = 'rn1qkbnr/ppp2p1p/3p2p1/4p3/2B1P1b1/2N2N2/PPPP1PPP/R1BQK2R w KQkq - 0 5';
for (const [what, fen, u, want, elo = 1500, was] of [
  ['the queen, for a knight and an attack (Legal\'s mate)', LEGAL, 'f3e5', 'd1'],
  ['a bishop for a pawn in front of the king (Bxh7+)', 'rnbq1rk1/pppn1ppp/4p3/3pP3/1b1P4/2NB1N2/PPP2PPP/R1BQK2R w KQ - 0 1', 'd3h7', 'h7'],
  ['the queen, to let the rook in (Opera game)', '4kb1r/p2n1ppp/4q3/4p1B1/4P3/1Q6/PPP2PPP/2KR4 w k - 1 16', 'b3b8', 'b8'],
  ['the queen, to lock the king in (smothered mate)', '5r1k/6pp/7N/8/8/1Q6/8/6K1 w - - 0 1', 'b3g8', 'g8'],
  ['a rook for a knight', '4k3/8/8/8/1p6/2n5/8/2R1K3 w - - 0 1', 'c1c3', 'c3'],
  ['a piece that hung there all along is none', '4k3/8/3p3p/4N3/8/8/P7/4K3 w - - 0 2', 'a2a3', '', 1500, '4k3/7p/3p4/4N3/8/8/P7/4K3 b - - 0 1'],
  ['the same piece, attacked just now and left there', '4k3/8/3p3p/4N3/8/8/P7/4K3 w - - 0 2', 'a2a3', 'e5', 1500, '4k3/3p4/7p/4N3/8/8/P7/4K3 b - - 0 1'],
  ['one that comes right back with interest is a trade', '4k3/8/3p4/4p3/6r1/5N2/5PPP/3Q2K1 w - - 0 1', 'f3e5', ''],
  ['players under 1000 get credit for that one too', '4k3/8/3p4/4p3/6r1/5N2/5PPP/3Q2K1 w - - 0 1', 'f3e5', 'e5', 800],
  ['an even trade is none', 'rnbqkb1r/ppp1pppp/5n2/3p2B1/3P4/8/PPP1PPPP/RN1QKBNR w KQkq - 0 3', 'g5f6', ''],
  ['a pawn is none (Queen\'s Gambit)', 'rnbqkbnr/ppp1pppp/8/3p4/3P4/8/PPP1PPPP/RNBQKBNR w KQkq - 0 2', 'c2c4', ''],
  ['a piece that was lost anyway is none', 'Nk6/p7/8/8/8/8/PP6/4K3 w - - 0 1', 'e1e2', ''],
  ['the queen, when only a knight was lost anyway (Game of the Century)', 'r3r1k1/pp3pbp/1qp3p1/2B5/2BP2b1/Q1n2N2/P4PPP/3R1K1R b - - 4 17', 'g4e6', 'b6'],
  ['a quiet move is none', START, 'g1f3', '']
]) { const b = new Board(fen), g = gift(b, b.find(u), was ? new Board(was) : null, elo); check((g ? sqName(g.at) : '') === want, `gift: ${what}`, { fen, u, g }); }

// ---- whole moves. Each position gets [best move, its score, the second best score], for the side to move.
const run = (start, moves, look, o = {}) => labels({ start, moves, look: look.map(([uci, score, next]) => ({ lines: uci ? [{ uci, score, pv: [uci, ...(o.pv || [])] }, ...(next === undefined ? [] : [{ uci: '0000', score: next, pv: [] }])] : [] })), ...o });
const one = (what, fen, u, look, want, o) => { const r = run(fen, [u], look, o); check(r.cl === want, `${what}: ${KIND[want][0]}`, [r.cl, r.loss]); };
one('a queen given up for an attack', LEGAL, 'f3e5', [['f3e5', 260, 40], ['d6e5', -260]], '!');
one('nearly the best move is enough', LEGAL, 'f3e5', [['d2d4', 265, 260], ['d6e5', -262]], '!');
one('it may just keep the balance', LEGAL, 'f3e5', [['f3e5', -40, -300], ['d6e5', 40]], '!');
one('the same with the game won already', LEGAL, 'f3e5', [['f3e5', 1100, 600], ['d6e5', -1100]], 'B');
one('the same, but it leaves you worse', LEGAL, 'f3e5', [['f3e5', -120, -300], ['d6e5', 120]], 'B');
one('the same, but the engine likes another move better', LEGAL, 'f3e5', [['d2d4', 200, 190], ['d6e5', -100]], 'I');
const SMOTHER = '5r1k/6pp/7N/8/8/1Q6/8/6K1 w - - 0 1';
one('a queen given up for a checkmate, with the game won already', SMOTHER, 'b3g8', [['b3g8', 29997, 900], ['f8g8', -29997]], '!');
one('the same with another checkmate on the board', SMOTHER, 'b3g8', [['b3g8', 29997, 29991], ['f8g8', -29997]], 'B');
one('one line from the engine is not enough to call it', LEGAL, 'f3e5', [['f3e5', 260], ['d6e5', -260]], 'B');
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
// ---- the only good move, and a hard question
one('the only good move', Q, 'h1h7', [['h1h7', 300, 0], ['e8d8', -300]], 'R');
one('another one would have been fine too', Q, 'h1h7', [['h1h7', 300, 250], ['e8d8', -300]], 'B');
one('the next best move wins as well', Q, 'h1h7', [['h1h7', 900, 400], ['e8d8', -900]], 'B');
one('the only move that loses more slowly', Q, 'h1h7', [['h1h7', -300, -900], ['e8d8', 300]], 'B');
{ // taking back is what everybody plays, even if it is the only good move
  const r = run('4k2r/8/8/8/8/8/4P2R/4K2R b K - 0 1', ['h8h2', 'h1h2'], [['h8h2', 0, -500], ['h1h2', 0, -500], ['e8e7', 0]]); check(r.cl[1] === 'B', 'taking back: Best', r.cl);
}
{ // a knight move that attacks king and rook, though a quiet move was a little better: one answer holds, the rest lose
  const fork = 'r3k3/8/8/3N4/8/8/8/4K3 w - - 0 1', look = z => [['e1d2', 60, 50], ['e8d7', -30, z]].map(([uci, score, next]) => ({ lines: [{ uci, score, pv: [uci] }, { uci: '0000', score: next, pv: [] }] })), T = z => labels({ start: fork, moves: ['d5c7'], look: look(z) }).cl;
  check(T(-300) === 'T', 'a threat with one good answer: Tricky', T(-300)); check(T(-40) === 'G', 'the same threat with an easy answer: Good', T(-40));
}

// ---- chances and accuracy
check(chance(0) === .5 && Math.abs(chance(200) + chance(-200) - 1) < 1e-9, 'even is 50%, and both sides add up to 100%');
check(chance(29990) === chance(1000), 'a forced checkmate counts like ten pawns');
check([0, .03, .07, .15, .4].map(band).join('') === 'EGIMX', 'the bands follow Chess.com', [0, .03, .07, .15, .4].map(band));
const A = [[0, 0, 0, 0], [0, .02, .05, 0], [0, .1, .2, 0], [.3, .3, .3, .3]].map(accuracy);
check(accuracy([]) === null && A[0] === 100 && A.every((v, i) => !i || v < A[i - 1]) && A[3] < 30, 'accuracy: 100 for perfect play, lower with every slip', A);
// ---- how strong somebody played in one game
{
  const p = (...a) => played(...a); check(p(68, 450, 30) >= 400 && p(68, 450, 30) <= 550, 'the usual accuracy for a level gives about that level', p(68, 450, 30)); check(Math.abs(p(79.5, 1500, 40) - 1500) <= 150, 'for a strong player too', p(79.5, 1500, 40));
  check(p(85, 450, 30) >= 950 && p(85, 450, 30) <= 1300 && p(50, 450, 30) === 100, 'a great game is well above it, a bad one well below, and never under 100', [p(85, 450, 30), p(50, 450, 30)]);
  check([40, 55, 70, 85, 100].every((a, i, A) => !i || p(a, 800, 30) >= p(A[i - 1], 800, 30)) && p(100, 2900, 60) <= 3000, 'more accuracy never gives less'); check(p(90, 0, 30) === null && p(90, 800, 6) === null && p(null, 800, 30) === null, 'without a rating, or in a very short game, it says nothing');
  check(p(66, 450, 30, true) < p(66, 450, 30) && p(90, 450, 30, true) === p(90, 450, 30), 'a weak game measured on the phone is not flattered', [p(66, 450, 30, true), p(66, 450, 30)]);
}
console.log(bad ? `${bad} failed` : 'every label follows the rules'); process.exit(bad ? 1 : 0);
