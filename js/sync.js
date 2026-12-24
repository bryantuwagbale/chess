// Your Chess.com games, kept on this phone so the list shows at once, and each one reviewed in the background,
// newest first, on its own engine thread. The last two months load on their own; older months load when you ask.
import { parsePGN } from './core.js';
import { store } from './store.js';
import { facts, analyse, saveReview } from './analysis.js';
import { thinkBg } from './think.js';
import { ccName } from './cc.js';

const KEY = 'chess-trainer-games', API = 'https://api.chess.com/pub/player/', FRESH = 2 * 60e3, MAX = 400, OLDER = 10;
const DRAWN = /^(agreed|repetition|stalemate|insufficient|50move|timevsinsufficient)$/;
export const NET = () => !window.claude && window.top === window; // on its own site the app can reach Chess.com; inside Claude it cannot
const subs = new Set(), skip = new Set();
let job = null, token = 0, running = false, first = '', avg = 25, memo = null; // memo: the saved list, parsed once
try { avg = +localStorage.getItem(KEY + '-secs') || 25; } catch { }

function entry(g, u) {
  const w = ccName(g.white && g.white.username) === u, b = ccName(g.black && g.black.username) === u; if (!w && !b) return null;
  const me = w ? g.white : g.black, them = w ? g.black : g.white, r = me.result;
  const kind = r === 'win' ? 'w' : DRAWN.test(r || '') ? 'd' : r === 'timeout' ? 't' : r === 'abandoned' ? 'a' : 'l';
  let rid = ''; try { const G = parsePGN(g.pgn)[0], f = G && facts(G, u); rid = f ? f.id : ''; } catch { }
  return { id: g.uuid || g.url, pgn: g.pgn, end: g.end_time * 1000, tc: g.time_class, kind, vs: them.username, vr: them.rating || 0, rid };
}
const month = async (url, u) => { const q = await fetch(url); if (!q.ok) throw new Error('offline'); return ((await q.json()).games || []).filter(g => g.rules === 'chess' && g.pgn).map(g => entry(g, u)).filter(Boolean); };
const merge = (a, b) => { const seen = new Set(a.map(e => e.id)); return a.concat(b.filter(e => !seen.has(e.id))).sort((x, y) => y.end - x.end).slice(0, MAX); };

export const sync = {
  st: { list: '', cur: '', p: 0, left: 0, err: '', older: '', run: false }, // list: '' | loading | ok | nouser | offline; older: '' | loading | err | end; run: the queue is working (also between games)
  on(f) { subs.add(f); return () => subs.delete(f); },
  tell(what = 'all') { for (const f of subs) { try { f(what); } catch { } } },
  // { u, at, games, arch (every month Chess.com has), oldest (the oldest month loaded) }
  saved() {
    const u = ccName(store.S.prefs.user); if (!u) return null; if (memo && memo.u === u) return memo.x;
    let x = null; try { x = JSON.parse(localStorage.getItem(KEY)); } catch { } if (!x || x.u !== u) x = null; memo = { u, x }; return x;
  },
  put(x) {
    memo = { u: x.u, x }; const w = y => localStorage.setItem(KEY, JSON.stringify(y));
    try { w(x); } catch { try { w({ ...x, games: x.games.slice(0, 60), oldest: null }); } catch { try { w({ ...x, games: x.games.slice(0, 20), oldest: null }); } catch { } } } // phone storage full: keep the newest
  },
  games() { const x = this.saved(); return x ? x.games : []; },
  done(e) { const r = e.rid && store.doc('reviews', e.rid); return !!(r && r.fv); },
  pending() { const P = this.games().filter(e => e.rid && !skip.has(e.id) && !this.done(e)); return first ? P.sort((a, b) => (b.id === first) - (a.id === first)) : P; },
  eta() { return Math.round(this.pending().length * avg); },
  // Chess.com has months older than the ones on the phone
  canOlder() { const x = this.saved(); if (!x || !NET() || this.st.older === 'end') return false; return !x.arch || x.arch.indexOf(x.oldest) !== 0; },

  // Fetch the last two months of games and add them to the ones on the phone, so the next launch shows the list straight away.
  load(force) {
    const u = ccName(store.S.prefs.user); if (!u || !NET()) return Promise.resolve();
    const had = this.saved(); if (!force && had && Date.now() - had.at < FRESH) { this.st.list = 'ok'; return Promise.resolve(); }
    if (job && job.u === u) return job.p;
    this.st.list = had ? 'ok' : 'loading'; this.st.err = ''; this.tell('list');
    const p = (async () => {
      try {
        const r = await fetch(API + encodeURIComponent(u) + '/games/archives');
        if (r.status === 404 || r.status === 410) throw new Error('nouser'); if (!r.ok) throw new Error('offline');
        const arch = (await r.json()).archives || [], two = arch.slice(-2);
        let got = []; for (const m of [...two].reverse()) { try { got = got.concat(await month(m, u)); } catch (e) { if (!got.length) throw e; break; } } // keep the newer month if the older one fails
        if (ccName(store.S.prefs.user) !== u) return; // the name changed while this was loading
        const now = this.saved(), keep = now && now.oldest && arch.indexOf(now.oldest) >= 0 && arch.indexOf(now.oldest) < arch.indexOf(two[0]); // older months loaded before stay
        this.put({ u, at: Date.now(), games: merge(got, now ? now.games : []), arch, oldest: keep ? now.oldest : two[0] || null });
        this.st.list = 'ok'; if (this.st.older === 'end') this.st.older = '';
      } catch (e) { const nouser = e.message === 'nouser'; this.st.list = nouser ? 'nouser' : had ? 'ok' : 'offline'; this.st.err = nouser ? '' : 'offline'; }
      this.tell('list');
    })();
    const me = job = { u, p }; p.then(() => { if (job === me) job = null; });
    return p;
  },
  // About ten more games from the months before the oldest one on the phone. They join the review queue.
  async older() {
    const u = ccName(store.S.prefs.user), x = this.saved(); if (!u || !x || !NET() || this.st.older === 'loading') return;
    this.st.older = 'loading'; this.tell('list');
    try {
      let arch = x.arch; if (!arch) { const r = await fetch(API + encodeURIComponent(u) + '/games/archives'); if (!r.ok) throw new Error('offline'); arch = (await r.json()).archives || []; }
      let i = arch.indexOf(x.oldest); if (i < 0) i = Math.max(0, arch.length - 2);
      const have = new Set(x.games.map(e => e.id)); let add = [], oldest = arch[i] || null, tries = 0;
      while (i > 0 && add.length < OLDER && tries++ < 6) { i--; add = add.concat((await month(arch[i], u)).filter(e => !have.has(e.id))); oldest = arch[i]; }
      if (ccName(store.S.prefs.user) !== u) return;
      const now = this.saved() || x; this.put({ ...now, games: merge(now.games, add), arch, oldest });
      this.st.older = i > 0 ? '' : 'end';
    } catch { this.st.older = 'err'; }
    this.tell('list'); this.run();
  },
  // Load the list if it is stale, then review whatever is new.
  start(force) { if (!NET() || !ccName(store.S.prefs.user)) return; this.load(force).then(() => this.run()); },
  // Review this game next, stopping whatever is running (it starts over later).
  now(id) { first = id; if (this.st.cur === id) return; if (running) { token++; running = false; } this.run(); },
  stop() { token++; running = false; this.st.cur = ''; this.st.older = ''; this.st.run = false; this.tell(); },

  async run() {
    if (running || !NET()) return; running = true; this.st.run = true; const my = ++token;
    try {
      for (; ;) {
        const u = ccName(store.S.prefs.user), list = this.pending(); this.st.left = list.length;
        if (my !== token || !u || !list.length) break;
        const e = list[0]; let G = null, f = null; try { G = parsePGN(e.pgn)[0]; f = G && facts(G, u); } catch { }
        if (!G || !f) { skip.add(e.id); continue; }
        this.st.cur = e.id; this.st.p = 0; this.tell(); const t0 = Date.now(); let a = null;
        try { a = await analyse(G.start, G.moves.map(m => m.uci), f.me, { ask: thinkBg, src: { vs: f.vs, d: f.d }, stop: () => my !== token, onStep: p => { if (my === token) { this.st.p = p; this.tell('step'); } } }); }
        catch (x) { if (/no worker/.test(String(x && x.message))) { this.st.err = 'noworker'; break; } skip.add(e.id); }
        if (my !== token) break;
        this.st.cur = '';
        if (a) { if (first === e.id) first = ''; saveReview(G, f, a); avg = Math.round(.7 * avg + .3 * (Date.now() - t0) / 1000); try { localStorage.setItem(KEY + '-secs', String(avg)); } catch { } }
        this.tell(); await new Promise(r => setTimeout(r, 250)); // a short breath between games
      }
    } finally { if (my === token) { running = false; this.st.run = false; this.st.cur = ''; this.st.left = this.pending().length; this.tell(); } }
  }
};
