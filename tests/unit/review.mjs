// A whole review (analyse in js/analysis.js) with an engine that answers what the test wants: how long a game stays in the
// opening book, a gift that the very next move wins back, and accuracy over all the moves. And how the engine is read.
import fs from 'node:fs';
globalThis.fetch = async u => ({ ok: true, json: async () => JSON.parse(fs.readFileSync(new URL('../../' + u, import.meta.url))) });
const { START } = await import('../../js/core.js'), { read } = await import('../../js/fish.js'), { analyse } = await import('../../js/analysis.js'), { reader } = await import('../../js/explain.js');
let bad = 0; const check = (ok, what, got = '') => { if (!ok) bad++; console.log(ok ? '  ok  ' : '  FAIL', what, ok ? '' : typeof got === 'string' ? got : JSON.stringify(got)); };

// ---- what the engine says, as it says it: a search that was stopped while it was changing its mind
const say = (d, n, score, pv) => `info depth ${d} seldepth 9 multipv ${n} score ${score} nodes 9 nps 9 hashfull 9 tbhits 0 time 9 pv ${pv}`;
const told = read([say(8, 1, 'cp 40', 'e2e4 e7e5'), say(8, 2, 'cp 30', 'd2d4 d7d5'), say(9, 1, 'cp 55 lowerbound', 'd2d4 g8f6'), say(8, 2, 'cp 40', 'e2e4 e7e5')]);
check(told.lines.map(l => l.uci).join(' ') === 'e2e4 d2d4' && told.depth === 8, 'a round that was cut short is left out, so no move comes twice', told);
check(read([say(7, 1, 'cp 40', 'e2e4'), say(7, 2, 'cp 30', 'd2d4'), say(8, 1, 'cp 20', 'd2d4'), say(8, 2, 'mate 3', 'e2e4')]).lines.map(l => l.uci + l.score).join(' ') === 'e2e429995 d2d420', 'the last whole round counts, best move first');
check(read([say(1, 1, 'cp 40 upperbound', 'e2e4')]).lines.length === 1 && !read(['bestmove (none)']).lines.length, 'half an answer is better than none, and no answer is none');

// ---- the opening book: every move is the engine's choice here, so what isn't Book is Best
const book = async line => { const mv = line.split(' '); return (await analyse(START, mv, 0, { ask: async (s, done) => ({ lines: [{ uci: mv[done.length] || 'a2a3', score: 20, pv: [] }, { uci: 'a7a6', score: 10, pv: [] }] }) })).full; };
const italian = await book('e2e4 e7e5 g1f3 b8c6 f1c4 f8c5 h2h4 a7a5 h4h5');
check(/^KKKKKK[^K]+$/.test(italian.cl), 'the Italian Game is Book until somebody leaves it', italian.cl);
check((await book('g1f3 d7d5 d2d4 g8f6')).cl === 'KKKK', 'the same opening in another order is Book too');
const back = (await book('e2e4 h7h6 h2h4 e7e5 g1f3 h6h5 f3g1 b8c6 g1f3')).cl; check(/^K+[^K]+$/.test(back), 'once out of the book, a game stays out', back);
check(italian.acc.join() === '100,100', 'perfect moves only: accuracy 100 for both', italian.acc);

// ---- White's king steps aside and leaves the bishop on b5 to the rook, and the pawn on d7 is one step from a queen
const gift = async (elo, then) => (await analyse('8/3P4/4K3/1B6/6k1/8/8/r7 b - - 0 1', ['a1b1', 'e6e7'], 0, {
  elo: [elo, elo], ask: async (s, done) => ({ lines: [[['a1b1', -400], ['a1a2', -500]], [['e6e7', 600], ['b5d3', 400]], [['b1b5', -600], ['g4f4', -700]], [[then[0], 600]]][done.length].map(([uci, score]) => ({ uci, score, pv: done.length === 3 ? then : [uci] })) })
})).full;
const slow = await gift(1500, ['e7d6', 'b5b1']), fast = await gift(1500, ['d7d8q', 'b5b7']);
check(slow.cl[1] === '!' && !!slow.tk[1], 'a bishop left for the rook, with the reward later: Brilliant', [slow.cl, slow.tk]);
check(fast.cl[1] === 'B' && !fast.tk[1], 'the very next move wins it all back: Best, not Brilliant', [fast.cl, fast.tk]);
check((await gift(800, ['d7d8q', 'b5b7'])).cl[1] === '!', 'under 1000 that counts, as on Chess.com');

// ---- a bishop for two pawns and endless checks: two pawns are too little to call it a good trade, so the text says what follows
const H6 = '6k1/5pp1/7p/8/8/8/3B1PPP/2Q3K1 w - - 0 1', checks = (await analyse(H6, ['d2h6'], 0, {
  elo: [1500, 1500], ask: async (s, done) => ({ lines: [[['d2h6', 0], ['g1f1', -200]], [['g7h6', 0], ['f7f6', -90]], [['c1h6', 0]]][done.length].map(([uci, score]) => ({ uci, score, pv: done.length === 2 ? ['c1h6', 'f7f6', 'h6g6', 'g8h8', 'g6h6', 'h8g8'] : [uci] })) })
})).full, text = reader({ id: 'x', me: 'w', res: 'd', ...checks }).at(0).why;
check(checks.cl === '!' && text === 'You put the bishop where it can be taken, on purpose. If they take it, queen takes pawn on h6 follows, and the game stays even.', 'a small return is not called one: ' + text, checks);
console.log(bad ? `${bad} failed` : 'a whole review holds together'); process.exit(bad ? 1 : 0);
