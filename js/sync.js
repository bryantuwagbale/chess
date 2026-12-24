// Your Chess.com games, kept on this phone so the list shows at once, and each one reviewed in the background,
// newest first, on its own engine thread.
import { parsePGN } from './core.js';
import { store } from './store.js';
import { facts, analyse, saveReview } from './analysis.js';
import { thinkBg } from './think.js';
import { ccName } from './cc.js';

const KEY = 'chess-trainer-games', API = 'https://api.chess.com/pub/player/', FRESH = 2 * 60e3, KEEP = 60;
const DRAWN = /^(agreed|repetition|stalemate|insufficient|50move|timevsinsufficient)$/;
export const NET = () => !window.claude && window.top === window; // on its own site the app can reach Chess.com; inside Claude it cannot
const subs = new Set(), skip = new Set();
let job = null, token = 0, running = false, first = '', avg = 25;
try { avg = +localStorage.getItem(KEY + '-secs') || 25; } catch { }

function entry(g, u) {
  const w = ccName(g.white && g.white.username) === u, b = ccName(g.black && g.black.username) === u; if (!w && !b) return null;
  const me = w ? g.white : g.black, them = w ? g.black : g.white, r = me.result;
  const kind = r === 'win' ? 'w' : DRAWN.test(r || '') ? 'd' : r === 'timeout' ? 't' : r === 'abandoned' ? 'a' : 'l';
  let rid = ''; try { const G = parsePGN(g.pgn)[0], f = G && facts(G, u); rid = f ? f.id : ''; } catch { }
  return { id: g.uuid || g.url, pgn: g.pgn, end: g.end_time * 1000, tc: g.time_class, kind, vs: them.username, vr: them.rating || 0, rid };
}

export const sync = {
  st: { list: '', cur: '', p: 0, left: 0, err: '' }, // list: '' | loading | ok | nouser | offline
  on(f) { subs.add(f); return () => subs.delete(f); },
  tell(what = 'all') { for (const f of subs) { try { f(what); } catch { } } },
  saved() { try { const x = JSON.parse(localStorage.getItem(KEY)), u = ccName(store.S.prefs.user); return x && u && x.u === u ? x : null; } catch { return null; } },
  games() { const x = this.saved(); return x ? x.games : []; },
  done(e) { const r = e.rid && store.doc('reviews', e.rid); return !!(r && r.fv); },
  pending() { const P = this.games().filter(e => e.rid && !skip.has(e.id) && !this.done(e)); return first ? P.sort((a, b) => (b.id === first) - (a.id === first)) : P; },
  eta() { return Math.round(this.pending().length * avg); },

  // Fetch the last two months of games. Kept on the phone, so the next launch shows the list straight away.
  load(force) {
    const u = ccName(store.S.prefs.user); if (!u || !NET()) return Promise.resolve();
    const had = this.saved(); if (!force && had && Date.now() - had.at < FRESH) { this.st.list = 'ok'; return Promise.resolve(); }
    if (job && job.u === u) return job.p;
    this.st.list = had ? 'ok' : 'loading'; this.st.err = ''; this.tell('list');
    const p = (async () => {
      try {
        const r = await fetch(API + encodeURIComponent(u) + '/games/archives');
        if (r.status === 404 || r.status === 410) throw new Error('nouser'); if (!r.ok) throw new Error('offline');
        let raw = []; for (const m of ((await r.json()).archives || []).slice(-2).reverse()) { const q = await fetch(m); if (!q.ok) break; raw = raw.concat((await q.json()).games || []); }
        const games = raw.filter(g => g.rules === 'chess' && g.pgn).sort((a, b) => b.end_time - a.end_time).slice(0, KEEP).map(g => entry(g, u)).filter(Boolean);
        if (ccName(store.S.prefs.user) !== u) return; // the name changed while this was loading
        const put = list => localStorage.setItem(KEY, JSON.stringify({ u, at: Date.now(), games: list }));
        try { put(games); } catch { try { put(games.slice(0, 20)); } catch { } }
        this.st.list = 'ok';
      } catch (e) { const nouser = e.message === 'nouser'; this.st.list = nouser ? 'nouser' : had ? 'ok' : 'offline'; this.st.err = nouser ? '' : 'offline'; }
      this.tell('list');
    })();
    const me = job = { u, p }; p.then(() => { if (job === me) job = null; });
    return p;
  },
  // Load the list if it is stale, then review whatever is new.
  start(force) { if (!NET() || !ccName(store.S.prefs.user)) return; this.load(force).then(() => this.run()); },
  // Review this game next, stopping whatever is running (it starts over later).
  now(id) { first = id; if (this.st.cur === id) return; if (running) { token++; running = false; } this.run(); },
  stop() { token++; running = false; this.st.cur = ''; this.tell(); },

  async run() {
    if (running || !NET()) return; running = true; const my = ++token;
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
    } finally { if (my === token) { running = false; this.st.cur = ''; this.st.left = this.pending().length; this.tell(); } }
  }
};
