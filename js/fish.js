// The review engine: Stockfish 18 (the engine folder), in threads of its own: two or three at once on a phone with enough
// cores, so a game you just finished is read in a few seconds. It loads the first time a game is reviewed and stays on the
// phone after that. It gets a fixed amount of work per question, not a fixed time, so the same game always gets the same
// review. Train and Play keep using the app's own small engine (think.js).
import { START } from './core.js';

const FILE = new URL('../engine/stockfish.js', import.meta.url), BODY = new URL('../engine/stockfish.wasm', import.meta.url);
const STUCK = 20, LOADING = 120; // seconds without a word, counted only while the app is open, before the engine counts as stuck
const IDLE = 60; // seconds without a question before they are put away, so they don't sit in the phone's memory
const CREW = Math.max(1, Math.min(3, (navigator.hardwareConcurrency || 2) >> 1)); // half the cores at most, so the app itself stays quick

let rest = 0, body = null; const subs = new Set();
export const fish = {
  state: '', // '' | loading | ready
  crew: CREW, // how many can work at once: ask() takes who: 0 to crew - 1
  on(f) { subs.add(f); return () => subs.delete(f); },
  ask, off() { for (const e of crew) e.off(); }
};
const set = s => { if (fish.state !== s) { fish.state = s; for (const f of subs) f(s); } };
// The page fetches the big file, once for all of them, and hands it over, because the page's requests always go through the offline copy (sw.js).
const file = () => body || (body = fetch(BODY).then(async r => { if (!r.ok) throw new Error('no engine'); return URL.createObjectURL(new Blob([await r.arrayBuffer()], { type: 'application/wasm' })); }).catch(e => { body = null; throw e; }));

class Engine {
  constructor() { this.thread = this.starting = this.talk = null; this.still = this.lines = 0; this.tail = Promise.resolve(); }
  off(why = new Error('no engine')) {
    try { this.thread && this.thread.terminate(); } catch { } this.thread = this.starting = null; if (!crew.some(e => e.starting)) { clearTimeout(rest); set(''); if (body) body.then(URL.revokeObjectURL, () => { }); body = null; }
    const t = this.talk; this.talk = null; if (t) { clearInterval(t.clock); t.no(why); }
  }
  // Send commands and collect what the engine says until a line matches. A phone that locks or switches apps freezes the
  // engine along with the page, so only seconds with the app on screen count against it.
  say(cmds, until, patience = STUCK) {
    return new Promise((ok, no) => {
      this.still = 0; const clock = setInterval(() => { if (!document.hidden && ++this.still > patience) this.off(new Error('no engine: silent')); }, 1000);
      this.talk = { heard: [], until, ok, no, clock }; for (const c of cmds) this.thread.postMessage(c);
    });
  }
  hear(line) {
    this.still = 0; const t = this.talk; if (!t) return;
    for (const l of String(line).split('\n')) { t.heard.push(l); if (t.until.test(l)) { clearInterval(t.clock); this.talk = null; return t.ok(t.heard); } }
  }
  open() {
    return this.starting || (this.starting = (async () => {
      if (typeof Worker === 'undefined' || typeof WebAssembly === 'undefined') throw new Error('no engine'); if (fish.state !== 'ready') set('loading');
      const url = await file(); this.thread = new Worker(`${FILE}#${encodeURIComponent(url)}`); this.thread.onmessage = e => this.hear(e.data); this.thread.onerror = e => { e.preventDefault && e.preventDefault(); this.off(); };
      await this.say(['uci'], /^uciok/, LOADING); await this.say(['setoption name Hash value 32', 'isready'], /^readyok/, LOADING); this.lines = 1; set('ready');
    })().catch(e => { this.off(); throw /no engine/.test(e.message) ? e : new Error('no engine'); }));
  }
  async answer(start, moves, { nodes = 1e5, pv = 1, fresh = false }) {
    await this.open(); const set1 = []; if (fresh) set1.push('ucinewgame'); if (pv !== this.lines) set1.push(`setoption name MultiPV value ${this.lines = pv}`);
    if (set1.length) await this.say([...set1, 'isready'], /^readyok/);
    const at = start === START ? 'startpos' : 'fen ' + start;
    return read(await this.say([`position ${at}${moves.length ? ' moves ' + moves.join(' ') : ''}`, `go nodes ${Math.max(200, Math.round(nodes * (window.__work || 1)))}` /* the tests ask for a share of the work */], /^bestmove/));
  }
  ask(start, moves, o) {
    const job = this.tail.then(() => this.answer(start, moves, o).catch(e => { if (/silent/.test(e.message)) return this.answer(start, moves, { ...o, fresh: true }); throw e; })); // a stuck engine gets one new start
    this.tail = job.catch(() => { }); return job;
  }
}
const crew = Array.from({ length: CREW }, () => new Engine());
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
// One question at a time per engine, in the order they were asked. { nodes: how much work, pv: how many of the best moves to
// report, fresh: a new game, forget the last one, who: which engine }. Rejects with 'no engine' when it can't run here.
function ask(start, moves = [], { who = 0, ...o } = {}) {
  clearTimeout(rest); const job = crew[who % CREW].ask(start, moves, o).catch(e => { if (who % CREW && /no engine/.test(e.message)) return crew[0].ask(start, moves, { ...o, fresh: true }); throw e; }); // one that can't start leaves its part to the first
  const idle = () => { clearTimeout(rest); rest = setTimeout(() => { if (!crew.some(e => e.talk)) fish.off(); }, IDLE * 1000); }; job.then(idle, idle); return job;
}
