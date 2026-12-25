// The review engine: Stockfish 18 (the engine folder), in a thread of its own. It loads the first time a game is
// reviewed and stays on the phone after that. It gets a fixed amount of work per question, not a fixed time, so the
// same game always gets the same review. Train and Play keep using the app's own small engine (think.js).
import { START } from './core.js';

const FILE = new URL('../engine/stockfish.js', import.meta.url), BODY = new URL('../engine/stockfish.wasm', import.meta.url);
const STUCK = 20, LOADING = 120; // seconds without a word, counted only while the app is open, before the engine counts as stuck
const IDLE = 60; // seconds without a question before it is put away, so it doesn't sit in the phone's memory

let thread = null, starting = null, talk = null, still = 0, lines = 0, rest = 0, tail = Promise.resolve();
const subs = new Set();
export const fish = {
  state: '', // '' | loading | ready
  on(f) { subs.add(f); return () => subs.delete(f); },
  ask, off
};
const set = s => { if (fish.state !== s) { fish.state = s; for (const f of subs) f(s); } };

function off(why = new Error('no engine')) {
  clearTimeout(rest); try { thread && thread.terminate(); } catch { } thread = starting = null; set('');
  const t = talk; talk = null; if (t) { clearInterval(t.clock); t.no(why); }
}
// Send commands and collect what the engine says until a line matches. A phone that locks or switches apps freezes the
// engine along with the page, so only seconds with the app on screen count against it.
function say(cmds, until, patience = STUCK) {
  return new Promise((ok, no) => {
    const heard = []; still = 0;
    const clock = setInterval(() => { if (!document.hidden && ++still > patience) off(new Error('no engine: silent')); }, 1000);
    talk = { heard, until, ok, no, clock }; for (const c of cmds) thread.postMessage(c);
  });
}
function hear(line) {
  still = 0; const t = talk; if (!t) return;
  for (const l of String(line).split('\n')) { t.heard.push(l); if (t.until.test(l)) { clearInterval(t.clock); talk = null; return t.ok(t.heard); } }
}
function open() {
  return starting || (starting = (async () => {
    if (typeof Worker === 'undefined' || typeof WebAssembly === 'undefined') throw new Error('no engine'); set('loading');
    // The page fetches the big file and hands it over, because the page's requests always go through the offline copy (sw.js).
    const r = await fetch(BODY); if (!r.ok) throw new Error('no engine'); const body = URL.createObjectURL(new Blob([await r.arrayBuffer()], { type: 'application/wasm' }));
    thread = new Worker(`${FILE}#${encodeURIComponent(body)}`); thread.onmessage = e => hear(e.data); thread.onerror = e => { e.preventDefault && e.preventDefault(); off(); };
    await say(['uci'], /^uciok/, LOADING); await say(['setoption name Hash value 32', 'isready'], /^readyok/, LOADING); URL.revokeObjectURL(body); lines = 1; set('ready');
  })().catch(e => { off(); throw /no engine/.test(e.message) ? e : new Error('no engine'); }));
}
// The engine's report as { lines: [{ uci, score, pv }], depth }, best first, scores for the side to move. Checkmates count
// down from 30000 by the half-moves they still need, the way the app's own engine writes them.
const mate = n => n > 0 ? 30000 - (2 * n - 1) : -30000 - 2 * n;
// The engine names its best moves in rounds, best first, each round deeper than the last, and it is often stopped in the
// middle of one. Only the last round with a full score for every move counts: two rounds mixed can name one move twice.
export function read(heard) {
  let lines = [], depth = 0, round = [], at = 0, whole = false; const keep = () => { if (round.length && round.length >= lines.length && (whole || !lines.length)) { lines = round; depth = at; } };
  for (const l of heard) {
    const m = / depth (\d+) .*?(?:multipv (\d+) )?score (cp|mate) (-?\d+)( lowerbound| upperbound)?.*? pv (.+)$/.exec(l); if (!m) continue;
    if ((+m[2] || 1) === 1) { keep(); round = []; whole = true; } if (m[5]) whole = false;
    const pv = m[6].trim().split(' '); round.push({ uci: pv[0], score: m[3] === 'cp' ? +m[4] : mate(+m[4]), pv }); at = +m[1];
  }
  keep(); return { lines: [...lines].sort((a, b) => b.score - a.score), depth };
}
async function answer(start, moves, { nodes = 1e5, pv = 1, fresh = false }) {
  await open(); const set1 = []; if (fresh) set1.push('ucinewgame'); if (pv !== lines) set1.push(`setoption name MultiPV value ${lines = pv}`);
  if (set1.length) await say([...set1, 'isready'], /^readyok/);
  const at = start === START ? 'startpos' : 'fen ' + start;
  return read(await say([`position ${at}${moves.length ? ' moves ' + moves.join(' ') : ''}`, `go nodes ${Math.max(200, Math.round(nodes * (window.__work || 1)))}` /* the tests ask for a share of the work */], /^bestmove/));
}
// One question at a time, in the order they were asked. { nodes: how much work, pv: how many of the best moves to
// report, fresh: a new game, forget the last one }. Rejects with 'no engine' when it can't run here.
function ask(start, moves = [], o = {}) {
  const job = tail.then(() => answer(start, moves, o).catch(e => { if (/silent/.test(e.message)) return answer(start, moves, { ...o, fresh: true }); throw e; })); // a stuck engine gets one new start
  tail = job.catch(() => { }).then(() => { clearTimeout(rest); rest = setTimeout(() => { if (!talk) off(); }, IDLE * 1000); }); return job;
}
