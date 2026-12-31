// Moves tried out in a reviewed game (js/tries.js), with an engine that answers what the test wants: the label fits what the same move
// would get in a game, the move the review calls best is Best, a changed mind leaves nothing behind, and it is quick enough for a tap.
import fs from 'node:fs';
globalThis.fetch = async u => ({ ok: true, json: async () => JSON.parse(fs.readFileSync(new URL('../../' + u, import.meta.url))) });
const { Board, uci } = await import('../../js/core.js'), { fish } = await import('../../js/fish.js'), { Try } = await import('../../js/tries.js'), { reader } = await import('../../js/explain.js');
let bad = 0; const check = (ok, what, got = '') => { if (!ok) bad++; console.log(ok ? '  ok  ' : '  FAIL', what, ok ? '' : JSON.stringify(got)); };

// says[moves so far] = [[move, score], ...]; anything else is an even game where the first legal move is best
let says = {}, asked = 0;
fish.ask = async (start, moves) => {
  asked++; const b = new Board(start); for (const u of moves) if (!b.play(u)) throw new Error('not a move: ' + u); const own = says[moves.join(' ')];
  return { lines: (own || b.legal().slice(0, 2).map((m, i) => [uci(m), -i])).map(([u, score, ...pv]) => ({ uci: u, score, pv: [u, ...pv] })) };
};
const GAME = { id: 'g', me: 'w', mv: 'e2e4 e7e5 g1f3 b8c6 f1c4 h7h6', sc: [30, -30, 30, -30, 30, -30, 60], bm: '= = = = = g8f6', cl: 'KKKKKI', elo: [1500, 1500], open: 'Italian Game', bl: { 5: '' }, rp: {} };
const begin = (at, seen = new Map(), rec = GAME) => { const told = [], t = new Try(rec, reader(rec), at, seen, k => told.push(k)); t.told = told; return t; }, label = t => t.cl.join('');

let t = begin(2); t.play(2, 'f1c4'); check(t.cl[2] === undefined && t.g.n === 3 && t.g.mo.length === 3, 'a move is on the board before it has a label'); await t.work;
check(label(t) === 'KKK' && t.told.join() === '2' && t.g.at(2).why === 'A standard opening move.', 'a known opening move is Book, without the name of the game\'s own opening', [label(t), t.g.at(2)]);

const SIX = GAME.mv; says = { [SIX]: [['d2d4', 60], ['c4f7', 55]], [SIX + ' c4f7']: [['e8f7', 320, 'd2d4', 'e5d4']], [SIX + ' c4f7 e8f7']: [['d2d4', -320], ['f3e5', -330]], [SIX + ' c4f7 e8e7']: [['f7c4', 200], ['f7b3', 190]] };
const seen = new Map(); t = begin(6, seen); t.play(6, 'c4f7'); await t.work; const x = t.g.at(6);
check(t.cl[6] === 'X' && x.kind === 'greedy' && /Better: pawn to d4\./.test(x.better), 'a bishop for a pawn is a Blunder, with the reason and the better move', [label(t), x]);
check(t.g.score(7, 0) === -320 && t.g.bm[7] === 'e8f7', 'the score and the best reply are there', [t.g.score(7, 0), t.g.bm]);
t.play(7, 'e8e7'); await t.work; check(t.cl[7] === 'S' && t.g.n === 8, 'not taking it is a Miss, because the label looks at the move before', label(t));
t.play(7, 'e8f7'); await t.work; check(t.cl[7] === 'B' && t.g.n === 8 && t.g.at(6).better === 'Better: pawn to d4.', 'playing something else there replaces it: the best reply is Best', [label(t), t.g.at(6)]);
const n = asked; t = begin(6, seen); t.play(6, 'c4f7'); await t.work; check(t.cl[6] === 'X' && asked === n, 'the same move again needs no engine', asked - n);

t = begin(6); t.play(6, 'c4f7'); t.play(6, 'd2d4'); await t.work; check(t.cl[6] === 'B' && t.told.join() === '6' && t.g.n === 7, 'another move before the label is there: only the new one is told', [label(t), t.told]);
t = begin(6); t.play(6, 'c4f7'); t.play(7, 'e8f7'); await t.work; check(label(t) === 'KKKKKIXB' && t.told.join() === '6,7', 'two quick moves both get their label, in order', [label(t), t.told]);
says['e2e4 e7e5 g1f3 b8c6 f1c4'] = [['f8c5', -25], ['g8f6', -28]]; t = begin(5); t.play(5, 'g8f6'); await t.work; check('BK'.includes(t.cl[5]), 'the move the review calls best is not second best when you play it', label(t));
says['e2e4 e7e5 g1f3 b8c6 f1c4'] = [['f8c5', -25], ['f8e7', -28]]; t = begin(5, new Map(), { ...GAME, bm: '= = = = = g8f6', cl: 'GGGGGI' }); t.play(5, 'g8f6'); await t.work; check(t.cl[5] === 'B', 'not even when the engine leaves it out this time', label(t));

const MATE = { id: 'm', me: 'w', st: '6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1', mv: 'g1f1', sc: [29999, 0], bm: 'a1a8', cl: 'S', elo: [0, 0] }; says = { '': [['a1a8', 29999], ['g1f1', 300]] };
t = begin(0, new Map(), MATE); t.play(0, 'a1a8'); await t.work; check(t.g.at(0).kind === 'won' && t.g.score(1, 0) === 30000 && !t.g.bm[1], 'checkmate is checkmate, from the very first position too', [label(t), t.g.at(0), t.g.score(1, 0)]);
fish.ask = async () => { throw new Error('no engine'); }; t = begin(6); t.play(6, 'd2d4'); await t.work; check(t.cl[6] && !'!RT'.includes(t.cl[6]) && t.told.join() === '6', 'without Stockfish the app\'s own engine gives a simpler label', label(t));

const long = JSON.parse(fs.readFileSync(new URL('../fixtures/games.json', import.meta.url))), { parsePGN } = await import('../../js/core.js'), g = (long.games || long).map(z => parsePGN(z.pgn)[0]).sort((a, z) => z.moves.length - a.moves.length)[0], mv = g.moves.map(m => m.uci);
const big = { id: 'b', me: 'w', mv: mv.join(' '), sc: mv.map(() => 0).concat(0), bm: mv.map(() => '-').join(' '), cl: mv.map((_, i) => 'BEGIMSX'[i % 7]).join('') }; reader(big); const t0 = performance.now(); for (let i = 0; i < 5; i++) reader(big); const ms = (performance.now() - t0) / 5;
check(ms < 120, `the words of a game of ${mv.length} moves are ready in ${ms.toFixed(0)} ms`, ms);
console.log(bad ? `${bad} failed` : 'moves you try are read like the moves of the game'); process.exit(bad ? 1 : 0);
