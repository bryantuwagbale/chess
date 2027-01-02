// Your Chess.com games, kept on this phone so the list shows at once, and each one reviewed in the background, newest first.
// On its own the app takes care of the last 7 days. Older games load when you ask, and the app says first how long that takes.
//
// Chess.com answers from a stored copy: whoever asks first gets the games up to that moment, and for the next 30 minutes
// everyone gets that same copy, without the games that ended since. So a look is something to spend, and the app spends one
// when you come back after long enough for a game. The same games have three addresses, each with a copy of its own: the
// month's list, the month's text file, and the list for one time control. When a copy is from before your game, the next is asked.
import { parsePGN } from './core.js';
import { store } from './store.js';
import { facts, analyse, source, keep, V } from './analysis.js';
import { ccName } from './cc.js';

const KEY = 'chess-trainer-games', API = 'https://api.chess.com/pub/player/', DAY = 864e5, DAYS = 7, MAX = 400;
const KEPT = 30 * 60e3, AWAY = 2 * 60e3; // how long Chess.com hands out the same copy; how long you have to be gone for a look to be worth it
const USUAL = 70; // half-moves in a game, where the game itself isn't on the phone yet
const DRAWN = /^(agreed|repetition|stalemate|insufficient|50move|timevsinsufficient)$/;
export const NET = () => !window.claude && window.top === window; // on its own site the app can reach Chess.com; inside Claude it cannot
const note = (k, v) => { try { v == null ? localStorage.removeItem(KEY + k) : localStorage.setItem(KEY + k, v); } catch { } }, noted = k => { try { return +localStorage.getItem(KEY + k) || 0; } catch { return 0; } };
const subs = new Set(), skip = new Set(), me = () => ccName(store.S.prefs.user);
let job = null, timer = 0, tries = 0, token = 0, ready = false, running = false, held = false, first = '', memo = null; // memo: the saved list, parsed once
let pace = noted('-pace') || .15, timed = !!noted('-pace'), paused = false; note('-secs', null); // pace: seconds of work per half-move, measured on this phone. A game that was interrupted says nothing about it
document.addEventListener('visibilitychange', () => { paused = true; }); addEventListener('online', () => { if (tries) sync.look(); });

export const week = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d.setDate(d.getDate() - DAYS); }; // the start of the day a week ago
const month = t => new Date(t).toISOString().slice(0, 7).replace('-', '/'); // the way Chess.com files its games: 2026/05
const tag = (pgn, t) => (new RegExp(`\\[${t} "([^"]*)"`).exec(pgn) || [0, ''])[1], link = pgn => tag(pgn, 'Link').split('/').pop();
const off = pgn => tag(pgn, 'Result') === '*'; // stopped before it counted: nobody won or lost
const half = pgn => (pgn.match(/\[%clk/g) || []).length || 2 * (pgn.match(/\d+\. /g) || []).length;

// A game the way Chess.com's lists have it.
function listed(g, u) {
  const w = ccName(g.white && g.white.username) === u, b = ccName(g.black && g.black.username) === u; if ((!w && !b) || g.rules !== 'chess' || !g.pgn || off(g.pgn)) return null;
  const my = w ? g.white : g.black, them = w ? g.black : g.white, r = my.result, A = g.accuracies;
  const kind = r === 'win' ? 'w' : DRAWN.test(r || '') ? 'd' : r === 'timeout' ? 't' : r === 'abandoned' ? 'a' : 'l';
  return { id: g.uuid || link(g.pgn) || g.url, pgn: g.pgn, end: g.end_time * 1000, tc: g.time_class, clock: g.time_control, kind, vs: them.username, vr: them.rating || 0, n: half(g.pgn), ...(A && A.white >= 0 && A.black >= 0 ? { acc: [A.white, A.black] } : {}) }; // only games someone reviewed on Chess.com carry accuracies
}
// The same out of the text file, where everything is in tags.
function written(pgn, u) {
  const T = t => tag(pgn, t), w = ccName(T('White')) === u; if ((!w && ccName(T('Black')) !== u) || T('Variant') || T('FEN') || !link(pgn) || off(pgn)) return null;
  const how = T('Termination'), kind = T('Result') === '1/2-1/2' ? 'd' : (T('Result') === '1-0') === w ? 'w' : /on time/.test(how) ? 't' : /abandon/.test(how) ? 'a' : 'l', c = T('TimeControl'), [base, more] = c.split('+'), secs = +base + 40 * (more || 0);
  return { id: link(pgn), pgn, end: Date.parse(`${T('EndDate').replace(/\./g, '-')}T${T('EndTime').slice(0, 8)}Z`) || Date.now(), tc: /\//.test(c) ? 'daily' : secs < 180 ? 'bullet' : secs < 600 ? 'blitz' : 'rapid', clock: c, kind, vs: T(w ? 'Black' : 'White'), vr: +T(w ? 'BlackElo' : 'WhiteElo') || 0, n: half(pgn) };
}
// When the copy in an answer was made. Last-Modified says so, in a form of its own: "Saturday, 02-Jan-2027 06:09:16 GMT+0000". Expires is only there
// on a new copy, and the list for a time control has a new one on an old copy, so it says nothing. 0: unknown, which counts as old.
const born = r => { const m = /(\d{1,2})[- ](\w{3})[- ](\d{4}) (\d\d):(\d\d):(\d\d)/.exec(r.headers.get('Last-Modified') || ''), k = m ? 'JanFebMarAprMayJunJulAugSepOctNovDec'.indexOf(m[2]) / 3 : -1; return k < 0 ? 0 : Math.min(Date.now(), Date.UTC(m[3], k, m[1], m[4], m[5], m[6])); };
export async function get(path, u, since = 0) {
  const r = await fetch(`${API}${encodeURIComponent(u)}/games/${path}`, { cache: 'no-cache' }); if (r.status === 404 || r.status === 410) throw new Error('nouser'); if (!r.ok) throw new Error('offline');
  const L = path.endsWith('/pgn') ? (await r.text()).split(/\n\s*\n(?=\[Event )/).map(t => written(t, u)) : ((await r.json()).games || []).filter(g => g.end_time * 1000 >= since).map(g => listed(g, u)); return { list: L.filter(e => e && e.end >= since), at: born(r) };
}
// Reads a game to find the id of its review. That takes a moment, so only games in the list get one.
export function read(e, u) { e.rid = ''; try { const G = parsePGN(e.pgn)[0], f = G && facts(G, u); if (f) { e.rid = f.id; e.n = G.moves.length; } } catch { } }
// The list for the time control of your last game: 600+5 is at live/600/5. Correspondence games have none.
const speed = G => { const e = G.find(e => /^\d+(\+\d+)?$/.test(e.clock || '')); return e ? 'live/' + (e.clock.includes('+') ? e.clock : e.clock + '+0').replace('+', '/') : ''; };

export const sync = {
  // list: '' | loading | ok | nouser | offline; busy: asking Chess.com; wait: when the next copy comes, while a game may be
  // missing (upTo: until when the list is complete); older: '' | loading | err; run: the queue is working (also between games)
  st: { list: '', busy: false, wait: 0, upTo: 0, cur: '', p: 0, left: 0, err: '', older: '', run: false },
  on(f) { subs.add(f); return () => subs.delete(f); },
  keen: false, // while you look at that page, they come first
  extra: () => [], // games from further back that wait for a review too: the ones against your rival (rival.js). They come last
  tell(what = 'all') { for (const f of subs) { try { f(what); } catch { } } },
  // { u, at, games, born (when the copy at each address was made), arch (every month Chess.com has), oldest (the oldest month
  // loaded), back (you asked for older games: how far back the list goes) }
  saved() {
    const u = me(); if (!u) return null; if (memo && memo.u === u) return memo.x;
    let x = null; try { x = JSON.parse(localStorage.getItem(KEY)); } catch { } if (!x || x.u !== u) x = null; memo = { u, x }; return x;
  },
  // The text of a reviewed game is dropped: its review holds every move, and the space is better used for more reviews.
  put(x) {
    const from = Math.min(week(), x.back || Infinity), seen = new Set(); for (const e of x.games) if (e.rid === undefined && e.pgn && e.end >= from) read(e, x.u);
    x = { ...x, games: x.games.filter(e => { const k = e.rid + '|' + e.end; return !e.rid || (!seen.has(k) && seen.add(k)); }).map(e => e.pgn && this.done(e) ? { ...e, pgn: '' } : e) }; memo = { u: x.u, x }; const w = y => localStorage.setItem(KEY, JSON.stringify(y));
    try { w(x); } catch { try { w({ ...x, games: x.games.slice(0, 60), oldest: null }); } catch { try { w({ ...x, games: x.games.slice(0, 20), oldest: null }); } catch { } } } // phone storage full: keep the newest
  },
  all() { const x = this.saved(); return x ? x.games : []; },
  from() { const x = this.saved(); return Math.min(week(), (x && x.back) || Infinity); },
  games() { const t = this.from(); return this.all().filter(e => e.end >= t); }, // the list: the last 7 days, and what you asked for
  rest() { const t = this.from(), x = this.saved(), k = ((x && x.oldest) || '9').slice(-7); return this.all().filter(e => e.end < t && month(e.end) >= k); }, // older games on the phone that you haven't asked for, as far back as none is missing
  done(e) { const r = e.rid && store.doc('reviews', e.rid); return !!(r && r.fv >= V); },
  // A game's review with Chess.com's own accuracy when it has one, or null while there is none.
  review(e) { const r = e && e.rid && store.doc('reviews', e.rid); return !r || !r.fv ? null : { id: e.rid, ...r, ...(e.acc ? { acc: e.acc, cc: 1 } : {}) }; },
  pending() { const P = this.games().filter(e => e.rid && !skip.has(e.id) && !this.done(e) && (e.pgn || store.doc('reviews', e.rid))); return first ? P.sort((a, b) => (b.id === first) - (a.id === first)) : P; },
  // About how many seconds a review of these games takes on this phone.
  eta(L = this.pending()) { return pace * L.reduce((s, e) => s + (e.n || USUAL) * (e.id === this.st.cur ? 1 - this.st.p : 1), 0); },
  // What n more games would mean: how many there are, how many of them still need a review, and about how long that takes.
  offer(n) {
    const L = this.rest().slice(0, n), more = this.canOlder() ? n - L.length : 0, todo = L.filter(e => !this.done(e)); // more: games Chess.com still has to tell about
    return { n: L.length + more, sure: !more, todo: todo.length + more, secs: this.eta(todo) + more * USUAL * pace };
  },
  // Chess.com has months older than the ones on the phone
  canOlder() { const x = this.saved(); return !!x && NET() && x.games.length < MAX && (!x.arch || x.arch.some(k => k.slice(-7) < (x.oldest || '9').slice(-7))); },

  // Adds what Chess.com said to the games on the phone. The newest word on a game counts, and what the phone knows about it stays.
  add(u, list, more = {}) {
    const x = this.saved() || { u, games: [] }, all = new Map(x.games.map(e => [e.id, e])); for (const e of list) all.set(e.id, { ...all.get(e.id), ...e });
    this.put({ ...x, ...more, games: [...all.values()].sort((a, b) => b.end - a.end).slice(0, MAX) });
  },
  // Is there a game that isn't in the list yet? The app asks one address after the other until a copy is from now. force: you
  // asked, so it also tries the ones that can't have a new copy yet.
  look(force = false) {
    const u = me(); if (!u || !NET()) return Promise.resolve(); if (job && job.u === u) return job.p; clearTimeout(timer); note('-due', 1);
    const t = Date.now(), had = this.saved(), m = month(t), st = this.st; st.list = had ? 'ok' : 'loading'; st.busy = force; if (force && st.err === 'offline') st.err = ''; this.tell('list');
    const slow = setTimeout(() => { if (job && job.p === p) { st.busy = true; this.tell('list'); } }, 1000); // a quick look shows nothing
    const p = (async () => {
      try {
        const known = new Set((had ? had.games : []).map(e => e.id)), at = { ...(had && had.born) }, far = month(week() - DAY); let now = false; // now: this copy has everything up to this moment
        for (const path of [m, m + '/pgn', '']) {
          const a = path || speed(this.all()); if (!a || (!force && at[a] > t - KEPT)) continue; // the same copy as last time
          let r; try { r = await get(a, u, path === m ? 0 : week()); } catch (e) { if (path === m) throw e; continue; } if (me() !== u) return; // the name changed while this was loading
          // A month's copy older than KEPT was checked again just now, and there was nothing new. When you asked for this look, the other addresses get a
          // say too. The list for a time control is different: an old copy of it can miss your last game (measured January 2027), so it proves nothing.
          const made = r.at > t - KEPT; if (made) at[a] = r.at; else if (!path) delete at[a]; else if (!(at[a] > t - KEPT)) at[a] = t; now = force ? made && r.at > t - 10e3 : at[a] > t - 10e3;
          const x = this.saved(), whole = x && x.oldest && month(x.at) === m; // whole: nothing is missing between the last look and this one
          this.add(u, r.list, { at: t, born: Object.fromEntries(Object.entries(at).filter(([, v]) => v > t - KEPT)), oldest: whole ? x.oldest.slice(-7) : m });
          st.list = 'ok'; const top = this.games()[0]; if (had && top && !known.has(top.id) && !this.done(top)) { this.tell('list'); this.now(top.id); } // you just played this one
          if (now) break;
        }
        // In the first days of a month the week began in the one before. That one is only asked while something can still change.
        const x = this.saved(); if (far < m && x && !(x.oldest <= far && had && had.at > Date.parse(m.replace('/', '-') + '-02'))) { const r = await get(far, u).catch(() => null); if (r && me() === u) this.add(u, r.list, { oldest: far }); }
        const B = Object.values(at).filter(v => v > t - KEPT); st.list = 'ok'; st.upTo = Math.max(0, ...B); st.wait = st.upTo > t - 10e3 ? 0 : Math.min(...B) + KEPT; tries = 0; note('-due', null); if (st.err === 'offline') st.err = '';
      } catch (e) {
        if (e.message === 'nouser') { st.list = 'nouser'; tries = 0; note('-due', null); } else if (++tries > 1 || force) { st.list = had ? 'ok' : 'offline'; st.err = 'offline'; } // a phone that just woke up often needs a second try
      }
    })().finally(() => { clearTimeout(slow); if (job && job.p !== p) return; job = null; st.busy = false; this.tell('list'); this.plan(); this.run(); });
    job = { u, p }; return p;
  },
  // The next look by itself: soon after one that failed, when a missing game can be there, or when the month's list gets a new copy.
  plan() { clearTimeout(timer); const x = this.saved(); if (document.hidden || !(tries || (x && x.born))) return; const t = this.st.wait || (x && x.born ? (x.born[month(Date.now())] || x.at) + KEPT : 0); timer = setTimeout(() => this.look(), tries ? [1500, 4e3, 1e4, 3e4][Math.min(tries, 4) - 1] : Math.max(2e3, t + 1500 - Date.now())); },
  // You leave the app, and open it or come back to it.
  left() { clearTimeout(timer); note('-left', Date.now()); },
  back() {
    const gone = Date.now() - noted('-left'); if (gone > 60 * 60e3) this.tidy(); if (this.saved() && !this.st.list) this.st.list = 'ok';
    gone > AWAY || noted('-due') || !this.saved() ? this.look() : this.plan(); this.run();
  },
  // The older games you asked for are all reviewed: the list goes back to the last 7 days.
  tidy() { const x = this.saved(); if (x && x.back && !this.pending().some(e => e.end < week())) { this.put({ ...x, back: 0 }); this.tell('list'); } },

  // n more games, older than the ones in the list, from the phone or from the months before. They join the review queue.
  async older(n) {
    const u = me(), st = this.st; if (!u || !this.saved() || st.older === 'loading') return; st.older = '';
    if (this.rest().length < n && this.canOlder()) {
      st.older = 'loading'; this.tell('list');
      try {
        let x = this.saved(), arch = x.arch; if (!arch || (arch.at(-1) || '').slice(-7) < (x.oldest || '').slice(-7)) { const r = await fetch(API + encodeURIComponent(u) + '/games/archives'); if (!r.ok) throw new Error('offline'); arch = (await r.json()).archives || []; }
        const before = arch.map(k => k.slice(-7)).filter(k => k < (x.oldest || '9').slice(-7)); if (me() !== u) return; this.put({ ...x, arch });
        for (let tries = 0; before.length && tries < 6 && this.rest().length < n; tries++) { const k = before.pop(), r = await get(k, u); if (me() !== u) return; this.add(u, r.list, { oldest: k }); }
        st.older = '';
      } catch { st.older = 'err'; this.tell('list'); return; }
    }
    const L = this.rest().slice(0, n); for (const [i, e] of L.entries()) if (e.rid === undefined && e.pgn) { read(e, u); if (i % 6 === 5) await new Promise(r => setTimeout(r)); } // a few at a time, so the screen keeps up
    if (L.length && me() === u) this.put({ ...this.saved(), back: L.at(-1).end }); this.tell('list'); this.run();
  },
  // Enough of the older games: the ones that are reviewed stay in the list, the others leave it.
  enough() {
    const old = this.games().filter(e => e.end < week()), wait = new Set(this.pending()), k = old.findIndex(e => wait.has(e)); if (k < 0) return;
    if (old.some(e => e.id === this.st.cur)) { token++; running = false; this.st.cur = ''; this.st.run = false; } this.put({ ...this.saved(), back: k ? old[k - 1].end : 0 }); this.tell('list'); this.run();
  },

  // Review this game next, stopping whatever is running (it starts over later).
  now(id) { first = id; if (this.st.cur === id) return; if (running) { token++; running = false; } this.run(); },
  // A game you are waiting for (pasted, or just played against the bot) gets the engine to itself.
  hold(on) { held = on; if (on && running) { token++; running = false; this.st.cur = ''; this.st.run = false; this.tell(); } else if (!on) this.run(); },
  stop() { clearTimeout(timer); tries = 0; token++; running = false; this.st.cur = ''; this.st.older = ''; this.st.run = false; this.st.wait = 0; this.tell(); },
  // The app opens. The look for new games starts at once, the reviews a moment later, so the first screen stays quick.
  open() { this.tidy(); this.back(); setTimeout(() => { ready = true; this.run(); }, 2500); },

  async run() {
    if (running || held || !ready || !NET()) return; running = true; if (this.st.err === 'noengine') this.st.err = ''; this.st.run = true; const my = ++token;
    try {
      for (; ;) {
        const u = me(), list = this.pending(); this.st.left = list.length;
        const X = this.extra().filter(e => !skip.has(e.id)), e = this.keen && !first ? X[0] || list[0] : list[0] || X[0]; if (my !== token || !u || !e) break;
        const x = source(e.pgn, store.doc('reviews', e.rid), u); if (!x) { skip.add(e.id); continue; } const { g, f } = x;
        this.st.cur = e.id; this.st.p = 0; this.tell(); const t0 = Date.now(); let a = null; paused = document.hidden;
        try { a = await analyse(g.start, g.moves.map(m => m.uci), f.me, { elo: f.elo, src: { vs: f.vs, d: f.d }, stop: () => my !== token, onStep: p => { if (my === token) { this.st.p = p; this.tell('step'); } } }); }
        catch (err) { if (/no engine/.test(String(err && err.message))) { this.st.err = 'noengine'; break; } skip.add(e.id); }
        if (my !== token) break;
        this.st.cur = '';
        if (a) { if (first === e.id) first = ''; keep(x, a, e.rid); if (!paused) { const now = Math.min(3, (Date.now() - t0) / 1000 / Math.max(10, g.moves.length)); note('-pace', (pace = timed ? .6 * pace + .4 * now : now).toFixed(4)); timed = true; } }
        this.tell(); await new Promise(r => setTimeout(r, 250)); // a short breath between games
      }
    } finally { if (my === token) { running = false; this.st.run = false; this.st.cur = ''; this.st.left = this.pending().length; this.tell(); } }
  }
};
