// The words of a review (js/explain.js): one position for each thing that can happen, with the exact sentence, then whole
// games to make sure every text fits the card, no picture comes twice in a row, and nothing reads "undefined".
import fs from 'node:fs';
import { Board, START, BLACK, parsePGN } from '../../js/core.js';
import { Engine } from '../../js/engine.js';
import { analyse } from '../../js/analysis.js';
import { reader, turned, LIKE, GAME, ASK } from '../../js/explain.js';
import { pack, unpack } from '../../js/line.js';
let bad = 0; const check = (ok, what, got = '') => { if (!ok) bad++; console.log(ok ? '  ok  ' : '  FAIL', what, ok ? '' : typeof got === 'string' ? got : JSON.stringify(got)); };

// One move of yours, as a saved review would hold it. was, now: your score before and after. line: the better way. reply: what follows.
const say = ({ fen, mv, cl = 'X', was = 0, now = -300, line = '', reply = '', me, ...o }) => {
  const you = fen.split(' ')[1]; return reader({ st: fen, me: me || you, mv, cl, sc: [was, -now], bm: line ? line.split(' ')[0] : '-', bl: { 0: pack(line.split(' ').filter(Boolean)) }, rp: { 0: pack(reply.split(' ').filter(Boolean)) }, ...o }).at(0);
};
const CASES = [
  ['gift', { fen: '4k3/8/2p5/8/8/2N5/8/4K3 w - - 0 1', mv: 'c3d5', reply: 'c6d5 e1e2', line: 'c3e4' }, 'Their pawn on c6 can take your knight on d5, and nothing guards it.', 'Better: knight to e4.'],
  ['greedy', { fen: '4k3/8/2p5/3p4/8/8/8/3QK3 w - - 0 1', mv: 'd1d5', reply: 'c6d5 e1e2', line: 'd1d4' }, 'Your queen took a pawn that was guarded. They take back, and a queen is worth more than a pawn.', 'Better: queen to d4.'],
  ['ignored', { fen: '4k3/8/8/3p4/2N5/8/P7/4K3 w - - 0 1', mv: 'a2a3', reply: 'd5c4 e1e2', line: 'c4e3' }, 'Their pawn on d5 was already attacking your knight on c4. This move left it there.', 'Better: knight to e3.'],
  ['unguarded', { fen: '3rk3/8/8/3N4/2B5/8/8/4K3 w - - 0 1', mv: 'c4a6', reply: 'd8d5 e1e2', line: 'e1e2' }, 'Your bishop was guarding your knight on d5. With the bishop gone, their rook can take it.'],
  ['opened', { fen: '3rk3/8/8/8/8/8/3B4/3QK3 w - - 0 1', mv: 'd2h6', reply: 'd8d1 e1d1', line: 'd1e2' }, 'Moving the bishop opened a line: their rook on d8 can now take your queen on d1.'],
  ['loose', { fen: '3rk3/8/8/3N4/8/8/4B3/3RK3 w - - 0 1', mv: 'e2d3', reply: 'd8d5 e1f2', line: 'e1f2' }, 'Now their rook on d8 can take your knight on d5, and nothing guards it.'],
  ['fork', { fen: '4k3/8/8/8/3n4/8/P7/R3K3 w - - 0 1', mv: 'a2a3', reply: 'd4c2 e1d2 c2a1 d2c3', line: 'e1d2' }, 'The answer knight to c2 attacks your king and rook at once. The king has to get out first, so the rook is lost.'],
  ['combo', { fen: 'r5k1/8/8/8/8/2K5/8/3R4 w - - 0 1', mv: 'c3d4', reply: 'a8d8 d4c3 d8d1 c3c2', line: 'c3c2' }, 'They can answer rook to d8 and win a rook a few moves later.'],
  ['mate', { fen: 'rnbqkbnr/pppp1ppp/4p3/8/8/5P2/PPPPP1PP/RNBQKBNR w KQkq - 0 2', mv: 'g2g4', now: -29999, reply: 'd8h4', line: 'e2e4' }, 'This lets them checkmate right away: queen to h4.'],
  ['backrank', { fen: '3r2k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1', mv: 'a1a7', now: -29999, reply: 'd8d1', line: 'g2g3' }, 'This lets them checkmate right away: rook to d1. Your king is stuck behind its own pieces.'],
  ['missmate', { fen: '6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1', mv: 'g2g3', was: 29999, now: 500, reply: 'g7g6', line: 'a1a8' }, 'You had checkmate on the spot: rook to a8.'],
  ['stale', { fen: '7k/8/6K1/8/8/8/8/5Q2 w - - 0 1', mv: 'f1f7', was: 29997, now: 0, line: 'f1f8' }, 'Their king had no move left and was not in check. That is stalemate, and it counts as a draw.'],
  ['hand', { fen: '4k3/8/8/3n4/4P3/8/8/3RK3 w - - 0 1', mv: 'd1d5', cl: 'M', was: 600, now: 400, line: 'e4d5', reply: 'e8e7' }, 'Right idea, wrong piece: taking with the pawn was better.'],
  ['free', { fen: '4k3/8/8/3n4/8/8/P7/3RK3 w - - 0 1', mv: 'a2a3', cl: 'S', was: 500, now: 150, line: 'd1d5 e8e7', reply: 'e8e7' }, 'Their knight on d5 was free: nothing guarded it. Your rook could have taken it.'],
  ['profit', { fen: '4k3/8/2p5/3r4/4P3/8/P7/4K3 w - - 0 1', mv: 'a2a3', cl: 'S', was: 100, now: -400, line: 'e4d5 c6d5', reply: 'e8e7' }, 'Your pawn could have taken their rook on d5. Even if they take back, a rook is worth more than a pawn.'],
  ['outnumbered', { fen: '4k3/8/5n2/3n4/8/2N5/B7/4K3 w - - 0 1', mv: 'e1e2', cl: 'S', was: 300, now: 0, line: 'c3d5 f6d5 a2d5 e8e7', reply: 'e8e7' }, 'Your knight could have taken their knight on d5. It had more attackers than guards.'],
  ['combo', { fen: '4k3/8/8/8/8/8/p7/2R1K3 w - - 0 1', mv: 'c1c2', was: 400, now: -400, line: 'c1a1', reply: 'a2a1q e1e2' }, 'They can answer pawn to a1, a new queen.', 'Better: rook to a1.'],
  ['missed', { fen: 'r3k3/8/8/1N6/8/8/P7/4K3 w - - 0 1', mv: 'a2a3', cl: 'S', was: 500, now: -200, line: 'b5c7 e8d7 c7a8 d7d6', reply: 'a8a5' }, 'Knight to c7 would have won a rook.'],
  ['endgame', { fen: '4k3/8/8/P7/8/8/6p1/6K1 w - - 0 1', mv: 'g1g2', cl: 'M', was: 700, now: 0, line: 'a5a6', reply: 'e8d8' }, 'Your pawn has a clear road to the last row. Pushing it was the plan: pawn to a6.'],
  ['slip', { fen: START, mv: 'a2a4', cl: 'I', was: 30, now: -40, line: 'e2e4', reply: 'e7e5' }, 'Nothing is lost on the spot, but pawn to e4 does more. A center pawn on e4 keeps their pieces off d5 and f5.'],
  ['won', { fen: '6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1', mv: 'a1a8', cl: 'B', was: 29999, now: 30000, line: 'a1a8' }, 'Checkmate. Their king is attacked and has nowhere to go.'],
  ['took', { fen: '4k3/8/8/3n4/8/8/P7/3RK3 w - - 0 1', mv: 'd1d5', cl: 'B', was: 500, now: 500, line: 'd1d5' }, 'Nothing guarded it.'],
  ['brilliant', { fen: 'rn1qkbnr/ppp2p1p/3p2p1/4p3/2B1P1b1/2N2N2/PPPP1PPP/R1BQK2R w KQkq - 0 5', mv: 'f3e5', cl: '!', was: 260, now: 260, tk: { 0: { s: 29997, won: '', l: pack(['g4d1', 'c4f7', 'e8e7', 'c3d5']) } } }, 'You let the queen on d1 go, on purpose. If they take it, checkmate follows in 2 moves.'],
  ['brilliant', { fen: 'rnbq1rk1/pppn1ppp/4p3/3pP3/1b1P4/2NB1N2/PPP2PPP/R1BQK2R w KQ - 0 1', mv: 'd3h7', cl: '!', was: 120, now: 110, tk: { 0: { s: 110, won: '', l: pack(['g8h7', 'f3g5', 'h7g8', 'd1h5']) } } }, 'You put the bishop where it can be taken, on purpose. If they take it, knight to g5 follows, and you are better.'],
  ['brilliant', { fen: '4k3/8/3p4/4n3/8/5N2/3Q4/4K3 w - - 0 1', mv: 'f3e5', cl: '!', was: 300, now: 300, tk: { 0: { s: 300, won: 'a pawn', l: pack(['d6e5', 'd2h6']) } } }, 'You put the knight where it can be taken, on purpose. If they take it, you win a pawn on top of the knight you just took.'],
  ['great', { fen: '4k3/8/8/8/8/8/4P2r/4K2R w K - 0 1', mv: 'h1h2', cl: 'R', was: 500, now: 500, s2: { 0: -100 } }, 'The only good move. Nothing guarded it. It also gets your rook out of the attack. Any other move drops your winning chances from 88% to 40%.'],
  ['', { fen: START, mv: 'e2e4', cl: 'K', open: 'Kings Pawn Opening' }, 'The last standard opening move. This is the Kings Pawn Opening.']
];
const seen = new Set();
for (const [kind, q, why, better] of CASES) {
  const s = say(q); seen.add(kind); check(s.kind === kind && s.why === why && (better === undefined || s.better === better), `${kind || 'opening'}: ${s.why} ${s.better || ''}`, `wanted ${kind}: ${why} ${better || ''} | got ${s.kind}`);
}
{ // the same slip by the other side, seen from yours
  const s = say({ ...CASES[0][1], me: 'b' }); check(s.why === 'Your pawn on c6 can take their knight on d5, and nothing guards it.', `theirs: ${s.why}`);
}
{ // two moves that would sound the same side by side
  const two = (st, mv, best, cl) => reader({ st, me: 'w', mv, cl, sc: [100, -40], bm: best, bl: { 0: pack([best]) } }).at(0).why;
  const why = [two('4k3/8/8/8/8/8/4K3/R6R w - - 0 1', 'h1d1', 'a1d1', 'G'), two('4k3/8/8/8/8/8/4K3/R6R w - - 0 1', 'h1d1', 'a1d1', 'I'), two('r3k3/8/8/8/8/8/8/R3K2R w KQ - 0 1', 'e1g1', 'e1c1', 'G')];
  check(/Rook from a1 to d1 was a little better\.$/.test(why[0]) && /but rook from a1 to d1 does more\./.test(why[1]) && /Castling on the other side was a little better\.$/.test(why[2]), 'the other rook, or castling on the other side, is named as such', why);
}
{ // a quiet move that lines up a trade
  const r = reader({ st: START, me: 'w', mv: 'e2e4 e7e5 g1f3 b8c6 f1b5', cl: 'KKKKE', sc: [30, -30, 30, -30, 30, -30], bm: 'e2e4 e7e5 g1f3 b8c6 f1c4' }); check(r.at(4).why === 'It attacks their knight on c6, so a trade is possible.', `a trade: ${r.at(4).why}`);
}
{ // what a quiet move is for, from the other side of the board
  const r = reader({ st: START, me: 'b', mv: 'g1h3', cl: 'E', sc: [30, -20], bm: 'e2e4' }); check(r.at(0).why === 'Their knight covered 2 squares at home. From h3 it covers 3.', `their quiet move: ${r.at(0).why}`);
  check(turned('Your own king is on the other side, so the push costs you little.') === 'Their own king is on the other side, so the push costs them little.' && turned('Nothing stands between your rooks now, so they protect each other.') === 'Nothing stands between their rooks now, so they protect each other.' && turned('No pawn of theirs can chase it, so they have to wait.') === 'No pawn of yours can chase it, so you have to wait.', 'every word changes sides, and only the words about the players');
}
{ // taking back
  const r = reader({ st: 'rnbqkb1r/ppp1pppp/5n2/3p2B1/3P4/8/PPP1PPPP/RN1QKBNR w KQkq - 0 3', me: 'b', mv: 'g5f6 e7f6', cl: 'GB', sc: [0, 0, 0], bm: '- =' }); check(/^You take back\. An even trade\.$/.test(r.at(1).why), `trade: ${r.at(1).why}`);
}
{ // they take a bishop, and you don't take back: that is what to say, from both sides of the board
  const rec = me => reader({ st: '4k3/8/8/8/6n1/4B3/3P4/3QK3 b - - 0 1', me, mv: 'g4e3 d1b1', cl: 'BX', sc: [300, -300, 400], bm: '= d2e3', bl: { 1: pack(['d2e3', 'e8e7']) }, rp: { 1: pack(['e3g4', 'b1b5']) } }).at(1), you = rec('w'), they = rec('b');
  check(you.kind === 'retake' && you.why === 'They had just taken your bishop on e3. Your pawn could have taken back.' && you.short === 'did not take back on e3', 'retake: ' + you.why, you);
  check(they.why === 'You had just taken their bishop on e3. Their pawn could have taken back.', 'retake: ' + they.why, they);
}
for (const [k, L] of Object.entries(GAME)) check(L.length >= 2 && L.every(x => /^Like .+\.$/.test(x) && x.length <= 59), `${L.length} pictures for a game: ${k}`, L.filter(x => x.length > 59));
for (const k of Object.keys(LIKE)) check(LIKE[k].length >= 2 && LIKE[k].every(x => typeof x === 'function' || (/^Like .+[.\u201d]$/.test(x) && x.length <= 72)), `${LIKE[k].length} pictures for "${k}", each short enough`, LIKE[k].filter(x => typeof x === 'string' && x.length > 72));
check(!Object.values(LIKE).flat().some(x => /\byour?\b/i.test(String(x))), 'pictures fit a move of either player: no "you"'); { const all = [...Object.values(LIKE), ...Object.values(GAME)].flat().filter(x => typeof x === 'string'); check(new Set(all).size === all.length, 'no picture stands for two different things'); }
{ // losing: behind from some move on is another story than never being ahead
  const g = (sc, res = 'l') => reader({ st: START, me: 'w', res, mv: 'e2e4 e7e5 g1f3 b8c6 f1c4 g8f6 d2d3 f8c5', cl: 'EEEEEEEE', sc, bm: '- - - - - - - -' }).story();
  const a = g([0, 0, 0, 0, 0, 600, -600, 600, -600]), c = g([0, 0, 0, 0, 0, 0, 0, 0, 0]); check(/behind from move/.test(a.text) && GAME.behind.includes(a.like), `behind: ${a.text} ${a.like}`); check(/never got ahead/.test(c.text) && GAME.uphill.includes(c.like), `never ahead: ${c.text} ${c.like}`);
}
check(Object.keys(LIKE).filter(k => ASK[k] === undefined && !['brilliant', 'great', 'tricky', 'took'].includes(k)).length === 0, 'every kind of slip has a question to ask next time');
check(unpack(pack(['e2e4', 'a7a8q', 'h1a8', 'b2b1n'])).join(' ') === 'e2e4 a7a8q h1a8 b2b1n', 'a packed line comes back the same');

// ---- whole games, read by the app's own small engine
const E = new Engine(), ask = async (start, moves, { fresh }) => { if (fresh) E.tt && E.tt.clear && E.tt.clear(); return E.search(start, moves, { depth: 3, ms: 4000, all: true }); };
const games = JSON.parse(fs.readFileSync(new URL('../fixtures/games.json', import.meta.url))).games.slice(0, 5); let longest = 0, texts = 0, story = 0; const kinds = {}, wrong = [], dull = [];
for (const [i, g] of games.entries()) {
  const G = parsePGN(g.pgn)[0], me = i % 2 ? BLACK : 0, a = await analyse(G.start, G.moves.map(m => m.uci), me, { ask, elo: [900, 900] });
  const r = reader({ id: 'g' + i, me: me ? 'b' : 'w', res: i % 3 ? 'w' : 'l', ...a.full }), S = r.story(); let last = '';
  for (let k = 0; k < r.n; k++) {
    const s = r.at(k), t = [s.why, r.like(k), s.better].filter(Boolean).join(' '); texts++; longest = Math.max(longest, t.length); kinds[s.kind] = (kinds[s.kind] || 0) + 1;
    if (!s.why || /undefined|null|NaN|  |\[object| \.|\.\./.test(t) || !/^[A-Z]/.test(s.why) || !/[.\u201d]$/.test(t)) wrong.push([i, k, t]); if (r.like(k) && r.like(k) === last) dull.push([i, k, last]); if (r.like(k)) last = r.like(k);
  }
  const one = [S.text, S.like].join(' '); story = Math.max(story, one.length); if (/undefined|null|NaN/.test(one + S.chances)) wrong.push([i, one]);
}
check(texts > 150 && Object.keys(kinds).length >= 6, `${texts} moves explained, ${Object.keys(kinds).length} kinds`, kinds); check(!wrong.length, 'every sentence is whole', wrong.slice(0, 4)); check(!dull.length, 'no picture comes twice in a row', dull.slice(0, 4));
check(longest <= 215, `the longest text has ${longest} characters and fits the card`); check(story <= 112, `the longest line about a game has ${story} characters and fits the bubble`);
console.log(bad ? `${bad} failed` : 'every move is explained in plain words'); process.exit(bad ? 1 : 0);
