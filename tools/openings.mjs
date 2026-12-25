// Writes data/openings.json: every position on the way of a named opening. The review calls a move "Book" while the game
// still follows one of them. Source: Lichess's list of openings (lichess-org/chess-openings, CC0), any file that holds its
// lines as text, such as its .tsv files: node tools/openings.mjs <file> [<file> ...]
import fs from 'node:fs';
import { Board, parsePGN } from '../js/core.js';
import { spot } from '../js/analysis.js';
const lines = new Set(process.argv.slice(2).flatMap(f => fs.readFileSync(f, 'utf8').match(/\b1\. ?[a-hNO][^"\t\r\n]*/g) || [])), at = new Set(); let bad = 0;
for (const l of lines) {
  let g = null; try { g = parsePGN(`[White "a"]\n[Black "b"]\n\n${l} *`)[0]; } catch { } if (!g || g.bad || !g.moves.length) { bad++; continue; }
  const b = new Board(g.start); for (const m of g.moves) { b.play(m.uci); at.add(spot(b)); }
}
if (at.size < 5000 || bad) throw new Error(`${lines.size} lines, ${bad} not readable, ${at.size} positions: is this the right file?`);
fs.writeFileSync(new URL('../data/openings.json', import.meta.url), JSON.stringify([...at].sort().join(' ')) + '\n'); console.log(`${lines.size} openings, ${at.size} positions`);
