// Puts the measured numbers into data/: how hard a position was for real people. Nothing here is estimated.
//   node tools/ratings.mjs puzzles.csv      (https://database.lichess.org/lichess_db_puzzle.csv.zst, unpacked; asks lichess.org for the rest)
// Puzzles (ids that start with l): r becomes Lichess's rating of the puzzle today, from the people who solved or failed it.
// Positions from real games (f, s, p + game id + half-move): checks that rt is the rating of the player whose move it was. Free ones
// get g: 1 when that player found a good move, 0 when not. In data/safe.json every one of them went wrong, in data/plan.json none.
import { readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { parsePGN, Board } from '../js/core.js';

const DATA = new URL('../data/', import.meta.url), load = k => JSON.parse(readFileSync(new URL(k + '.json', DATA))), save = (k, D) => writeFileSync(new URL(k + '.json', DATA), JSON.stringify(D));
const curl = (...a) => execFileSync('curl', ['-sSf', '--retry', '3', ...a], { maxBuffer: 1 << 28, encoding: 'utf8' }), fail = t => { console.error(t); process.exit(1); };
const D = Object.fromEntries(['free', 'safe', 'plan', 'hang', 'force'].map(k => [k, load(k)]));

const puzzles = [...D.hang, ...D.force], want = new Set(puzzles.map(r => r.id.slice(1))), R = new Map();
for (const l of readFileSync(process.argv[2], 'utf8').split('\n')) { const id = l.slice(0, l.indexOf(',')); if (!want.has(id)) continue; const c = l.split(','); R.set(id, { r: +c[3], line: c[2].split(' ').slice(1).join(' ') }); }
for (const id of want) if (!R.has(id)) { const p = JSON.parse(curl('https://lichess.org/api/puzzle/' + id)).puzzle; R.set(id, { r: p.rating, line: p.solution.join(' ') }); }
for (const p of puzzles) { const x = R.get(p.id.slice(1)); if (x.line !== p.sol || !(x.r > 0)) fail(`${p.id}: Lichess has another puzzle there`); p.r = x.r; }

const real = ['free', 'safe', 'plan'].flatMap(k => D[k]), ids = [...new Set(real.map(r => r.id.slice(1, 9)))], games = new Map();
for (let i = 0; i < ids.length; i += 300) for (const l of curl('-H', 'Accept: application/x-ndjson', '--data', ids.slice(i, i + 300).join(','), 'https://lichess.org/api/games/export/_ids').trim().split('\n')) { const g = JSON.parse(l); games.set(g.id, g); }
const spot = f => f.split(' ').slice(0, 4).join(' ');
for (const r of real) {
  const g = games.get(r.id.slice(1, 9)), mv = parsePGN(g.moves)[0].moves.map(m => m.uci), b = new Board(); let i = 0; while (i < mv.length && !(spot(b.fen()) === spot(r.f) && mv[i] === r.l)) b.play(mv[i++]);
  if (i === mv.length) fail(`${r.id}: not in that game`); const who = r.f.split(' ')[1] === 'w' ? 'black' : 'white', good = r.ok.split(' ').some(x => x.split(':')[0] === mv[i + 1]);
  if (g.players[who].rating !== r.rt) fail(`${r.id}: the player was rated ${g.players[who].rating}`); if (good !== (r.t === 'plan') && r.t !== 'free') fail(`${r.id}: the player ${good ? 'found it' : 'missed it'}`); if (r.t === 'free') r.g = +good;
}
for (const k of ['free', 'hang', 'force']) save(k, D[k]);
console.log(`${puzzles.length} puzzle ratings, ${real.length} positions from ${games.size} real games, ${D.free.filter(r => r.g).length} of ${D.free.length} free ones found`);
