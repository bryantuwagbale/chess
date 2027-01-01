// Your rival: the one player you want to beat. Finds your games against them in the months Chess.com keeps, has the newest ones reviewed after
// your own week, and picks positions from them for a set in Train. scout.js says what the games show; rivalpage.js is the screen.
// The name and the games stay on this phone.
import { parsePGN } from './core.js';
import { store } from './store.js';
import { sync, get, read, NET } from './sync.js';
import { ccName } from './cc.js';
import { weak, match } from './daily.js';
import { CAUSES } from './coach.js';
import { scout } from './scout.js';

const KEY = 'chess-trainer-rival', API = 'https://api.chess.com/pub/player/', MAX = 200, FULL = 60, READ = 20, FAR = 24; // games counted, games kept with their moves, games reviewed, months looked through
const month = t => new Date(t).toISOString().slice(0, 7).replace('-', '/'), me = () => ccName(store.S.prefs.user), them = () => ccName(store.S.prefs.rival);
const subs = new Set(); let memo = null, job = null;
const sound = n => ccName(n).replace(/[^a-z0-9]/g, '').replace(/(.)\1+/g, '$1'); // doubled letters are easy to get wrong in a name
export const alike = (a, b) => { const x = sound(a), y = sound(b); return x === y || (Math.min(x.length, y.length) > 4 && (x.startsWith(y) || y.startsWith(x))); };
const fits = (x, u, v) => x && x.u === u && x.v === v;

export const rival = {
  st: { at: '', err: '' }, // at: the month being looked through. err: offline | nouser
  on(f) { subs.add(f); return () => subs.delete(f); },
  tell() { for (const f of subs) { try { f(); } catch { } } },
  get name() { return store.S.prefs.rival || ''; },
  get label() { const n = this.name; return n && n.length <= 12 ? `vs ${n}` : 'Your rival'; },
  // { u: you, v: them, games, seen: the months that are done, full: every month was looked at }
  saved() { const u = me(), v = them(); if (!u || !v) return null; if (!fits(memo, u, v)) { try { memo = JSON.parse(localStorage.getItem(KEY)); } catch { } if (!fits(memo, u, v)) memo = { u, v, games: [], seen: [] }; } return memo; },
  put(x) { let n = 0; x.games = x.games.map(e => e.tc !== 'bullet' ? n++ < FULL || !e.pgn ? e : { ...e, pgn: '' } : e.pgn && x.games.length > 20 ? { ...e, pgn: '' } : e); memo = x; for (const k of [MAX, 60, 10]) { try { localStorage.setItem(KEY, JSON.stringify({ ...x, games: x.games.slice(0, k) })); break; } catch { } } },
  // Adds games and keeps one of each. The text of a game stays here, because the clock is only in there.
  add(list, more = {}) {
    const x = this.saved(); if (!x) return; const all = new Map(x.games.map(e => [e.rid, e])); let n = 0;
    for (const e0 of list) { if (ccName(e0.vs) !== x.v) continue; const e = { ...e0 }; if (!e.rid && e.pgn) read(e, x.u); if (!e.rid) continue; const o = all.get(e.rid); if (!o || (!o.pgn && e.pgn)) { all.set(e.rid, e); n++; } }
    if (n || Object.keys(more).length) this.put({ ...x, ...more, games: [...all.values()].sort((a, b) => b.end - a.end).slice(0, MAX) }); if (n) this.tell();
  },
  set(name) { name = name.trim(); if (name === this.name) return; store.pref('rival', name); this.st = { at: '', err: '' }; job = null; this.tell(); if (name) this.look(); },
  // The player you have met most in the games on this phone, as a suggestion.
  often() { const c = new Map(); for (const vs of [...sync.all(), ...store.list('reviews').filter(r => !r.bot && !sync.all().some(e => e.rid === r.id))].map(x => x.vs)) if (vs) c.set(vs, (c.get(vs) || 0) + 1); const t = [...c].sort((a, b) => b[1] - a[1])[0]; return t && t[1] > 2 ? t[0] : ''; },
  // Goes back month by month, once. After that new games come along with your own list.
  look() {
    const x = this.saved(); if (!x || !NET()) return Promise.resolve(); this.add(sync.all()); if (job) return job; const { u, v } = x, mine = () => fits(memo, u, v) && me() === u && them() === v;
    const p = (async () => {
      try {
        const now = month(Date.now()); if (x.full && x.upTo === now) return;
        const r = await fetch(API + encodeURIComponent(u) + '/games/archives'); if (!r.ok) throw new Error(r.status === 404 ? 'nouser' : 'offline'); if (!mine()) return;
        const all = ((await r.json()).archives || []).map(k => k.slice(-7)).sort().reverse(), todo = all.slice(0, FAR).filter(k => !this.saved().seen.includes(k));
        for (const k of todo) {
          if (this.saved().games.length >= MAX) break; this.st.at = k; this.st.err = ''; this.tell(); const { list } = await get(k, u); if (!mine()) return;
          const near = { ...this.saved().near }; for (const e of list) if (ccName(e.vs) !== v && alike(e.vs, v)) near[e.vs] = (near[e.vs] || 0) + 1;
          this.add(list, { near, seen: k < now ? [...this.saved().seen, k] : this.saved().seen }); // this month isn't over, so it is looked at again in the next one
        }
        this.put({ ...this.saved(), full: true, upTo: now }); this.st.err = '';
      } catch (e) { if (mine()) this.st.err = e.message === 'nouser' ? 'nouser' : 'offline'; }
    })().finally(() => { if (job !== p) return; job = null; this.st.at = ''; this.tell(); sync.run(); });
    return job = p;
  },
  // No games against this name, but against one much like it: [name, games]
  meant() { const x = this.saved(); return x && x.full && !x.games.length ? Object.entries(x.near || {}).sort((a, b) => b[1] - a[1])[0] || null : null; },
  games() { const x = this.saved(); return x ? x.games : []; },
  rec(e) { const r = store.doc('reviews', e.rid); return r && r.mv && r.cl ? { id: e.rid, ...r } : null; },
  // The games that say something about how you two play: bullet is mostly about speed, so it only counts for the score.
  slow() { const G = this.games(), L = G.filter(e => e.tc !== 'bullet'); return L.length > 2 ? L : G; },
  // The newest games still to review
  pending() { return NET() ? this.slow().slice(0, READ).filter(e => e.pgn && !sync.done(e)) : []; },
  total() { return Math.min(READ, this.slow().length); },
  // Everything scout() needs about each game.
  report() {
    return scout(this.slow().slice(0, FULL).map(e => {
      const rec = this.rec(e); let g = null; try { g = e.pgn && parsePGN(e.pgn)[0]; } catch { } const T = (g && g.tags) || {}; if (!g && !rec) return null;
      return { id: e.rid, t: e.end, me: rec ? rec.me : ccName(T.White) === me() ? 'w' : 'b', res: e.kind, how: rec ? rec.how : /checkmate/.test(T.Termination || '') ? 'checkmate' : /resign/.test(T.Termination || '') ? 'resignation' : '', clock: e.clock || '',
        mv: g ? g.moves.map(m => m.uci) : rec.mv.split(' '), clk: g ? g.moves.map(m => m.clk) : [], open: (rec && rec.open) || (T.ECOUrl || '').split('/').pop().replace(/-/g, ' ').split(/\d/)[0].trim(), rec };
    }).filter(Boolean), this.name);
  },
  reviews() { return this.games().map(e => this.rec(e)).filter(Boolean); },

  train: () => { }, // opens the set in Train, and page: this page in Review. Both are set by app.js
  page: () => { },

  // ---- the set in Train: your own mistakes against them, the ones that are due or new first, and two puzzles about what goes wrong most
  pick(slot, bank, not) {
    const S = store.S, R = this.reviews(), now = Date.now(), own = R.flatMap(r => r.tp || []).map(t => t.rep).filter(r => r && !not.includes(r.id)), turn = r => { const c = S.srs[r.id]; return c ? (c.due <= now ? 0 : 2 + c.due / now) : S.seen.includes(r.id) ? 9 : 1; };
    own.sort((a, b) => turn(a) - turn(b)); const W = weak(R), w = W[slot === 4 && W[1] ? 1 : 0], puzzle = () => { const r = w && match(w, S, bank, { seen: new Set(S.seen), not: new Set(not), rnd: Math.random }); return r ? { r, why: `From your games against them: ${CAUSES[w.cause][0].toLowerCase()}.` } : null; };
    return ((slot === 2 || slot === 4) && puzzle()) || (own[0] ? { r: own[0], why: '' } : puzzle());
  }
};
sync.extra = () => rival.pending();
sync.on(what => { if (what !== 'step' && rival.name && sync.all().some(e => ccName(e.vs) === them())) rival.add(sync.all()); });
