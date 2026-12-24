// Writes tests/fixtures/games.json and sample.pgn: four made-up Chess.com rapid games (the app's own practice bot against
// itself, around 500), shaped like the Chess.com API's monthly archive. The tests use these so no real person's games
// are in the repo. Same seed, same games:  node tests/fixtures/make_games.mjs
import fs from 'node:fs';
import { Board } from '../../js/core.js';
import { Engine, MATE } from '../../js/engine.js';
import { botMove } from '../../js/bot.js';

const book = JSON.parse(fs.readFileSync(new URL('../../data/book.json', import.meta.url)));
const engine = new Engine(); let seed = 2027; const R = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
export const ME = 'testplayer';
const clock = s => `${Math.floor(s / 3600)}:${String(Math.floor(s / 60) % 60).padStart(2, '0')}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

// how: 'mate' plays to the end, 'resign' stops once one side is a rook up, 'timeout' stops after a set number of moves.
function play(i, meWhite, how, start) {
  const b = new Board(), out = [], left = [600, 600]; let score = 0;
  while (out.length < 160 && !b.over()) {
    const r = engine.search(b.fen(), [], { depth: 3, ms: 2000, all: true }), side = b.turn >> 3;
    const u = botMove(b, r.lines, side === (meWhite ? 0 : 1) ? 500 : 650, book, R); score = r.lines.find(x => x.uci === u).score * (side ? -1 : 1);
    left[side] = Math.max(1, left[side] - 2 - Math.floor(R() * 24)); out.push({ san: b.san(b.find(u)), clk: left[side] }); b.play(u);
    if (how === 'resign' && out.length > 30 && Math.abs(score) > 520 && Math.abs(score) < MATE - 300) break;
    if (how === 'timeout' && out.length >= 64) break;
  }
  const mate = b.over() && b.inCheck(), loser = mate ? b.turn >> 3 : how === 'timeout' ? b.turn >> 3 : score > 0 ? 1 : 0; // 0 white, 1 black
  const result = loser ? '1-0' : '0-1', names = meWhite ? [ME, `opp${i}`] : [`opp${i}`, ME], elo = meWhite ? [470 + i * 3, 480 - i * 2] : [480 - i * 2, 470 + i * 3];
  const why = mate ? 'checkmated' : how === 'timeout' ? 'timeout' : 'resigned', winner = names[1 - loser];
  const end = start + i * 3600 + out.length * 9, d = new Date(end * 1000), day = `${d.getUTCFullYear()}.${String(d.getUTCMonth() + 1).padStart(2, '0')}.${String(d.getUTCDate()).padStart(2, '0')}`;
  const tags = { Event: 'Live Chess', Site: 'Chess.com', Date: day, Round: '-', White: names[0], Black: names[1], Result: result, WhiteElo: elo[0], BlackElo: elo[1], TimeControl: '600',
    Termination: `${winner} won ${mate ? 'by checkmate' : how === 'timeout' ? 'on time' : 'by resignation'}`, Link: `https://www.chess.com/game/live/${1000 + i}` };
  const moves = out.map((m, k) => (k % 2 ? `${Math.floor(k / 2) + 1}... ` : `${k / 2 + 1}. `) + `${m.san} {[%clk ${clock(m.clk)}]}`).join(' ');
  const pgn = Object.entries(tags).map(([k, v]) => `[${k} "${v}"]`).join('\n') + `\n\n${moves} ${result}\n`;
  const side = (n, k) => ({ username: n, rating: elo[k], result: k === loser ? why : 'win' });
  return { url: tags.Link, pgn, time_class: 'rapid', rules: 'chess', rated: true, end_time: end, white: side(names[0], 0), black: side(names[1], 1) };
}

const start = 1796342400; // Dec 1, 2026
const games = [play(0, true, 'resign', start), play(1, false, 'mate', start), play(2, true, 'timeout', start), play(3, false, 'resign', start)];
fs.writeFileSync(new URL('./games.json', import.meta.url), JSON.stringify({ games }, null, 1) + '\n');
fs.writeFileSync(new URL('./sample.pgn', import.meta.url), games.map(g => g.pgn).join('\n'));
for (const g of games) console.log(g.white.username, g.white.result, '-', g.black.username, g.black.result, '|', g.pgn.split('\n\n')[1].split(' ').filter(x => /^\d+\./.test(x)).length, 'moves');
