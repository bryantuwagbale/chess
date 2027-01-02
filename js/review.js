// Review: your Chess.com games, each read move by move in the background, plus any game you paste. A review opens on its
// summary (summary.js) and goes on move by move (gameview.js); the turning points become practice positions.
import { parsePGN } from './core.js';
import { CAUSES } from './coach.js';
import { store } from './store.js';
import { stage, h, cap, $, toolBtn, count, swap, progress, who, rich } from './stage.js';
import { fadeIn } from './motion.js';
import { Rep } from './train.js';
import { icon } from './icons.js';
import { facts, analyse, plain, saveReview, source, keep, opens, tally, myAcc, howEnded, V } from './analysis.js';
import { sync, NET, week } from './sync.js';
import { fish } from './fish.js';
import { Summary } from './summary.js';
import { GameView } from './gameview.js';
import { RivalPage, door } from './rivalpage.js';
export { facts, analyse };

const HOURLY = [['Short lessons', 5.21], ['Reviewing your games', 4.41], ['Playing', .86], ['Puzzles', .73]]; // Southwick et al. 2026, Psychological Science, 44,213 Chess.com players
const RES_ICON = { w: 'trophy', l: 'cancel', t: 'timer_off', a: 'logout', d: 'handshake' }; // Material Symbols per result
const RES = { w: 'Won', d: 'Drew', t: 'Lost on time', a: 'Abandoned', l: 'Lost', '?': 'Played' };
// "Won against [name] (rating)": the opponent's name stands out, the rating steps back. Bots aren't people, so they stay plain.
const title = (res, vs, rating, bot) => h('span', {}, vs ? [`${RES[res] || 'Played'} against `, bot ? vs : h('b', { class: 'who' }, vs), rating ? h('span', { class: 'rt' }, ` (${rating})`) : null] : RES[res] || 'Played');
// When a game ended: "just now", "12 min ago", "today", "yesterday", "Thursday", "Dec 12".
const day = t => { const m = Math.floor((Date.now() - t) / 6e4), ago = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(t).setHours(0, 0, 0, 0)) / 864e5); return m < 60 ? m < 2 ? 'just now' : `${m} min ago` : ago < 1 ? 'today' : ago < 2 ? 'yesterday' : new Date(t).toLocaleDateString('en-US', ago < 7 ? { weekday: 'long' } : { month: 'short', day: 'numeric' }); };
const mins = s => s < 60 ? 'under a minute' : s < 90 * 60 ? `about ${Math.round(s / 60)} min` : `about ${Math.round(s / 3600)} hours`;
const clock = t => new Date(Math.ceil(t / 6e4) * 6e4).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }).replace(/\s/g, '\u00a0');
const PAGE = 10; // games shown at first, and added per tap
const OLDER = 10; // older games you can ask for at a time
// One line about a reviewed game, for its row in a list.
export function verdict(rec) {
  if (!rec.fv) return (rec.tp || []).length ? [icon('build'), `${rec.tp.length} to fix`] : [icon('task_alt'), 'Clean'];
  const a = myAcc(rec), t = tally(rec), bad = t.X ? count(t.X, 'blunder') : t.M ? count(t.M, 'mistake') : t.S ? count(t.S, 'miss', 'misses') : 'no big mistakes';
  return [a == null ? 'Too short to rate' : `${a.toFixed(1)}% accuracy, ${t['!'] ? count(t['!'], 'brilliant move') + ', ' : ''}${bad}`];
}

// Read a game now, with the background queue on hold. If Stockfish can't run here, the app's own engine gives a simpler review.
async function readNow(start, moves, me, o) {
  sync.hold(true); const again = o.stop;
  try { return await analyse(start, moves, me, o); } catch (x) { if (!/no engine/.test(String(x && x.message)) || again()) throw x; return await analyse(start, moves, me, { ...o, ask: plain }); } finally { sync.hold(false); }
}

export const review = {
  token: 0, draft: '', side: 'auto', fix: null, page: null, game: null, want: '', redo: null, shown: PAGE, y: 0,
  enter() { if (this.fix) return this.runFix(); if (this.game) { stage.own(this); return this.game.show(); } if (this.page) return this.page.show(); this.home(); },
  leave() { $('#review').hidden = true; sync.keen = false; if (this.fix && this.fix.rep) this.fix.rep.leave(); if (this.game) this.game.stop(); },
  onMove(m) { if (this.game) this.game.onMove(m); else if (this.fix && this.fix.rep) this.fix.rep.onMove(m); },
  reset() { if (this.game) this.game.stop(); if (this.page) this.page.stop(); this.game = null; this.page = null; this.fix = null; },

  home(note = '', keep = false) {
    this.reset(); stage.own(null); const box = $('#review'), S = store.S, net = NET(); box.hidden = false;
    const ta = h('textarea', { id: 'pgn', rows: 4, spellcheck: 'false', autocapitalize: 'off', placeholder: 'Paste it here', oninput: e => { this.draft = e.target.value; } }); ta.value = this.draft;
    const user = h('input', { id: 'user', type: 'text', autocapitalize: 'off', autocomplete: 'off', spellcheck: 'false', enterkeyhint: 'go', value: S.prefs.user, onchange: e => { const v = e.target.value.trim(); if (v === S.prefs.user) return; store.pref('user', v); this.shown = PAGE; if (net) { sync.stop(); this.paint(); sync.look(); } } });
    const file = h('input', { id: 'pgnfile', type: 'file', accept: '.pgn,.txt,text/plain', onchange: async e => { const f = e.target.files[0]; if (!f) return; ta.value = this.draft = await f.text(); this.go(); } });
    const pasteBits = [h('label', { class: 'field' }, h('span', {}, 'Game text (PGN). One game or many.'), ta), h('div', { class: 'two' }, net ? null : h('label', { class: 'field' }, h('span', {}, 'Your username'), user), h('label', { class: 'filebtn' }, h('span', {}, 'Open a .pgn file'), file)),
      h('div', { id: 'pstate', role: 'status' }, note && h('p', { class: 'small' }, note)), h('button', { type: 'button', class: 'main wide', id: 'rgo', onclick: () => this.go() }, 'Review it'),
      h('details', {}, h('summary', {}, 'How to copy a game'), h('p', {}, net ? 'In the Chess.com app, open a finished game, tap Share, then copy the PGN.' : 'In the Chess.com app, open a finished game, tap Share, then copy the PGN. On a computer, your game archive can download many at once. This page cannot reach Chess.com by itself.'))];
    box.replaceChildren(h('header', { class: 'lead' }, h('h1', {}, 'Every game, move by move'), h('p', {}, net ? 'Your Chess.com games of the last 7 days are reviewed on their own. Tap one to step through every move.' : 'Paste a game you played. Every move gets a label, and the turning points become positions to practice.')),
      net ? h('section', { class: 'rival' }, h('h2', {}, 'Your rival'), door(() => this.rival())) : null,
      net ? h('section', { class: 'cc' }, h('h2', {}, 'Your Chess.com games'), h('div', { class: 'two' }, h('label', { class: 'field' }, h('span', {}, 'Chess.com username'), user), h('button', { type: 'button', class: 'ib', onclick: () => { const v = user.value.trim(); if (v !== S.prefs.user) { store.pref('user', v); this.shown = PAGE; } sync.look(true); this.paint(); } }, icon(S.prefs.user ? 'refresh' : 'download'), S.prefs.user ? 'Refresh' : 'Load')),
        h('div', { id: 'rstate', role: 'status' }), h('div', { id: 'cclist' })) : null,
      net ? h('details', { class: 'paste' }, h('summary', {}, 'Paste a game instead'), ...pasteBits) : h('section', { class: 'paste' }, ...pasteBits),
      h('div', { id: 'rsum' }));
    this.sum(); if (net) { this.paint(); sync.saved() ? sync.run() : sync.look(); }
    if (keep && this.y) scrollTo(0, this.y); // back from a game: the list is where you left it
  },
  // What went wrong across every review, and the reviews that are not in the Chess.com list (pasted games, practice games).
  sum() {
    const box = $('#rsum'); if (!box) return; const R = store.list('reviews').sort((a, b) => (b.t || 0) - (a.t || 0)), inList = new Set(NET() ? sync.all().map(e => e.rid) : []), other = R.filter(r => !inList.has(r.id));
    const tally2 = {}; for (const r of R) for (const t of r.tp || []) tally2[t.cause] = (tally2[t.cause] || 0) + 1;
    const top = Object.entries(tally2).sort((a, b) => b[1] - a[1]), timed = R.filter(r => r.res === 't'), rated = R.filter(r => !r.bot), away = timed.filter(r => r.left >= 60);
    box.replaceChildren(R.length ? h('section', {}, h('h2', {}, rated.length ? `${count(rated.length, 'game')} reviewed` : 'Practice games reviewed'), timed.length ? h('p', {}, `${timed.length} of them ended on the clock.${away.length ? ` In ${away.length === timed.length ? 'all' : away.length} of those you still had over a minute, so that was walking away, not thinking too long.` : ''}`) : null,
      top.length ? h('div', { class: 'bars', role: 'img', 'aria-label': 'What went wrong, by count' }, top.map(([k, n]) => h('div', { class: 'hbar' }, h('span', {}, CAUSES[k][0]), h('i', { style: `--w:${Math.round(100 * n / top[0][1])}%` }), h('b', {}, String(n))))) : null,
      top.length ? h('p', { class: 'small' }, `Most common: ${CAUSES[top[0][0]][0].toLowerCase()}. ${CAUSES[top[0][0]][1]}`) : null,
      other.length ? h('div', { class: 'games' }, other.slice(0, 40).map(r => h('button', { type: 'button', class: 'row two-line', 'data-res': r.res, 'data-id': r.id, disabled: !r.mv && !(r.tp || []).length, onclick: () => { if (r.mv && !(r.fv >= V)) return this.again(r.id, r.id); this.y = scrollY; swap(() => r.mv ? this.view(r) : this.open(r)); } }, RES_ICON[r.res] ? icon(RES_ICON[r.res], 'lead') : null, h('span', { class: 'tt' }, title(r.res, r.vs, 0, r.bot), h('small', {}, ...this.now(r.id) || verdict(r)))))) : null)
      : h('section', {}, h('h2', {}, 'Why this tab matters most'), h('p', {}, 'Rating points gained per hour, across 44,213 Chess.com players over six months:'), h('div', { class: 'bars' }, HOURLY.map(([k, v]) => h('div', { class: 'hbar' }, h('span', {}, k), h('i', { style: `--w:${Math.round(100 * v / 5.21)}%` }), h('b', {}, v.toFixed(1))))), h('p', { class: 'small' }, 'Southwick and others, Psychological Science, 2026. Rapid ratings. It tracked habits, so it shows a link, not proof of cause.')));
  },
  // The Chess.com list and the status line above it. Redrawn when the list or a review changes.
  paint() {
    const el = $('#cclist'); if (!el) return; this.status(); const st = sync.st, G = sync.games(), u = store.S.prefs.user, msg = t => el.replaceChildren(h('p', { class: 'small' }, t));
    if (!u) return msg('Type your Chess.com username to load your games.');
    if (!G.length) { msg(st.list === 'nouser' ? `No Chess.com player is called "${u}". Check the spelling.` : st.list === 'offline' ? 'Chess.com did not answer. Check your connection, or paste a game below.' : st.list === 'ok' ? 'No games in the last 7 days.' : 'Loading your games.'); if (st.list === 'ok') this.old(el, 0); return; }
    let box = el.querySelector(':scope > .games'); const first = !box; if (first) el.replaceChildren(box = h('div', { class: 'games' }));
    // Rows on screen stay the same elements (only their small text changes), so a row never swaps out under a finger.
    // New rows (more games, or a new game at the top) fade in where they belong.
    const vis = G.slice(0, Math.max(PAGE, this.shown)), had = new Map([...box.children].map(r => [r.dataset.id, r])); let at = box.firstElementChild;
    for (const e of vis) {
      let r = had.get(e.id);
      if (r) { had.delete(e.id); const sm = r.querySelector('small'), next = h('small', {}, ...this.small(e)); if (sm && sm.textContent !== next.textContent) sm.replaceWith(next); if (r === at) at = at.nextElementSibling; else box.insertBefore(r, at); }
      else { r = this.row(e); box.insertBefore(r, at); if (!first) fadeIn(r, { dur: 260, rise: 8 }); }
    }
    for (const r of had.values()) r.remove();
    this.more(el, G.length, G.length - vis.length); this.old(el, G.length - vis.length);
  },
  // The bar under the list, stuck just above the tab bar, while there are more games in it than on screen.
  more(el, all, left) {
    let bar = el.querySelector(':scope > .more'); if (!left) return bar && bar.remove();
    if (!bar) {
      bar = h('div', { class: 'more', role: 'group', 'aria-label': 'More games' }, h('button', { type: 'button', class: 'main ib', 'data-k': 'one' }), h('button', { type: 'button', class: 'ib', 'data-k': 'all' }));
      bar.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; this.shown = b.dataset.k === 'all' ? sync.games().length : Math.max(PAGE, this.shown) + PAGE; this.paint(); });
      el.append(bar);
    }
    const [one, two] = bar.children, set = (b, ic, t) => { if (b.textContent !== t) b.replaceChildren(icon(ic), t); }; set(one, 'expand_more', `Show ${Math.min(PAGE, left)} more`); set(two, 'expand_all', `Show all ${all}`);
  },
  // Under the whole list: older games, only when you ask, and each choice says how long it takes. While older ones are being
  // reviewed you can also stop.
  old(el, left) {
    let box = el.querySelector(':scope > .older'); const st = sync.st, rest = sync.rest().length, todo = sync.pending().filter(e => e.end < week());
    if (left || (!rest && !sync.canOlder() && !todo.length)) return box && box.remove();
    if (!box) {
      box = h('div', { class: 'older', role: 'group', 'aria-label': 'Older games' }, ['some', 'all', 'stop'].map(k => h('button', { type: 'button', class: 'row two-line', 'data-k': k }, icon({ some: 'history', all: 'expand_all', stop: 'cancel' }[k], 'lead'), h('span', { class: 'tt' }, h('span'), h('small')))));
      box.addEventListener('click', e => { const b = e.target.closest('button'); if (!b || b.disabled) return; if (b.dataset.k === 'stop') return sync.enough(); this.shown = Infinity; sync.older(b.dataset.k === 'all' ? sync.rest().length : OLDER); });
      el.append(box);
    }
    const [some, all, stop] = box.children, set = (b, on, t, s, off = false) => { b.hidden = !on; b.disabled = off; [t, s].forEach((x, i) => { const e = b.querySelector('.tt').children[i]; if (e.textContent !== x) e.textContent = x; }); };
    const takes = o => !o.todo ? 'Already reviewed' : o.todo < o.n ? `${o.todo} still to review, ${mins(o.secs)}` : `${cap(mins(o.secs))} to review`, o = sync.offer(OLDER);
    if (st.older) set(some, true, st.older === 'err' ? 'Try again' : 'Loading older games', st.older === 'err' ? 'Chess.com did not answer' : 'Asking Chess.com', st.older === 'loading'); else set(some, o.n, (o.sure ? '' : 'Up to ') + count(o.n, 'older game'), takes(o));
    set(all, !todo.length && rest > OLDER, `${sync.canOlder() ? '' : 'All '}${count(rest, 'older game')}`, takes(sync.offer(rest))); set(stop, todo.length, 'Stop', `${count(todo.length, 'older game')} left, ${mins(sync.eta(todo))}`);
  },
  // The line above the list and its bar. Every state uses the same two lines, and the bar keeps its space when it fades,
  // so the list never moves; between two games the queue still counts as reviewing.
  status() {
    const s = $('#rstate'); if (!s) return; const st = sync.st, G = sync.games(), left = sync.pending().length;
    if (!G.length || st.list === 'nouser') return s.replaceChildren();
    if (st.err === 'noengine') return progress(s, 'The review engine did not load. Tap a game for a simpler review.', 0, false);
    const old = left > 0 && sync.pending().every(e => e.end < week()), all = G.at(-1).end >= week() ? `Last 7 days: ${count(G.length, 'game')}, all reviewed.` : `${count(G.length, 'game')}, all reviewed.`;
    const note = st.err === 'offline' ? ' Chess.com did not answer, so this is the list saved on your phone.' : st.wait ? ` Games that ended after ${clock(st.upTo - 6e4)} show up at ${clock(st.wait)}, when Chess.com updates its list.` : '';
    const text = st.busy && !left ? 'Looking for new games.' : !left ? all : fish.state === 'loading' ? 'Loading the review engine: 7 MB, only once.' : st.run || st.cur || this.want ? `Reviewing ${count(left, old ? 'older game' : 'game')}, ${mins(sync.eta())} left.` : `${count(left, old ? 'older game' : 'game')} waiting for review.`;
    progress(s, text + note, this.frac(), left > 0);
  },
  // How much of the list is reviewed, counting the game being read now.
  frac() { const G = sync.games(), st = sync.st; return G.length ? (G.length - sync.pending().length + (st.cur && sync.pending().length ? st.p : 0)) / G.length : 0; },
  small(e) {
    const rec = sync.review(e), now = this.now(e.id); if (now) return now;
    return rec && (rec.fv >= V || (sync.st.err === 'noengine' && opens(rec))) ? verdict(rec) : sync.st.cur === e.id ? [`Reviewing, ${Math.round(sync.st.p * 100)}%`] : this.want === e.id ? ['Next up'] : [`${cap(e.tc || 'game')}, ${day(e.end)}`];
  },
  // The result and opponent on top, the verdict under it: a row keeps its height when its review lands.
  row(e) {
    return h('button', { type: 'button', class: 'row two-line', 'data-res': e.kind, 'data-id': e.id, onclick: () => this.openGame(e) }, icon(RES_ICON[e.kind], 'lead'), h('span', { class: 'tt' }, title(e.kind, e.vs, e.vr), h('small', {}, ...this.small(e))));
  },
  // While a game is being read, only its row and the status line change.
  step() {
    const id = sync.st.cur; if (!id || !sync.pending().some(e => e.id === id)) return; this.pc(id, sync.st.p); const bar = $('#rstate .bar'); if (bar) bar.style.setProperty('--p', `${(this.frac() * 100).toFixed(2)}%`);
  },
  pc(id, p) { const sm = [...document.querySelectorAll('#review .row')].find(r => r.dataset.id === id)?.querySelector('small'); if (sm) sm.textContent = `Reviewing, ${Math.round(p * 100)}%`; },
  openGame(e) {
    const rec = sync.review(e), stuck = sync.st.err === 'noengine';
    if (rec && (rec.fv >= V || (stuck && opens(rec)))) { this.y = scrollY; return swap(() => this.view(rec)); }
    if (stuck) return this.again(e.id, e.rid, e.pgn);
    this.want = e.id; sync.now(e.id); this.paint();
  },
  // Read a game while you wait, with the progress on its row, then open it: one that an older version has reviewed, or one
  // from the list when Stockfish did not load.
  async again(id, rid, pgn = '') {
    const x = source(pgn, store.doc('reviews', rid), store.S.prefs.user); if (!x || this.now(id)) return; const my = ++this.token; this.want = ''; this.redo = { my, id, p: 0 }; let a = null;
    try { a = await readNow(x.g.start, x.g.moves.map(m => m.uci), x.f.me, { elo: x.f.elo, src: { vs: x.f.vs, d: x.f.d }, stop: () => my !== this.token, onStep: p => { if (my === this.token) this.pc(id, this.redo.p = p); } }); } catch { }
    if (my !== this.token) return; this.redo = null; const rec = a && keep(x, a, rid);
    if (rec && this.listed()) { this.y = scrollY; swap(() => this.view(rec)); } else this.changed();
  },
  now(id) { const r = this.redo; return r && r.my === this.token && r.id === id ? [`Reviewing, ${Math.round(r.p * 100)}%`] : null; }, // what the row of a game says while again() reads it
  // A review just landed: open it if it was the one you tapped, otherwise refresh the list.
  changed() {
    if (this.want) { const rec = sync.review(sync.games().find(x => x.id === this.want)); if (rec && rec.fv >= V) { this.want = ''; if (this.listed()) { this.y = scrollY; return swap(() => this.view(rec)); } } }
    if (this.listed()) { this.paint(); this.sum(); }
  },
  listed() { return !this.fix && !this.page && !$('#review')?.hidden; }, // the list of games is on screen
  view(rec) {
    this.reset(); this.want = '';
    this.page = new Summary(rec, { back: () => swap(() => this.home('', true)), start: i => swap(() => this.read(rec, i)), practice: () => swap(() => this.open(rec)) }); this.y0 = 0; this.page.open();
  },
  read(rec, at) { // move by move, from the position after move `at`
    this.game = new GameView(rec, { at, back: () => swap(() => this.toPage()), practice: () => swap(() => this.open(rec)) }); $('#review').hidden = true; stage.own(this); this.game.show(); scrollTo(0, 0);
  },
  // Why one player keeps beating you. at: a game to open from there, which comes back to it.
  rival() {
    this.y = scrollY; swap(() => { this.reset(); const P = this.page = new RivalPage({ back: () => swap(() => this.home('', true)), open: (rec, i) => swap(() => { this.read(rec, i); this.page = P; }) }); P.show(); });
  },
  toPage() { if (this.game) this.game.stop(); this.game = null; this.fix = null; this.page ? this.page.show() : this.home('', true); },

  // The turning points as positions to solve.
  open(r) { if (this.game) this.game.stop(); this.game = null; $('#review').hidden = true; this.fix = { r, i: 0, res: [] }; this.runFix(); scrollTo(0, 0); },
  runFix() {
    const f = this.fix, t = f.r.tp[f.i]; stage.own(this); stage.tools([toolBtn(this.page ? 'Back to the review' : 'All games', 'arrow_back', () => { f.rep && f.rep.leave(); swap(() => this.toPage()); })]); stage.walk(f.res, f.r.tp.length);
    if (!t) { stage.loop(null); stage.board.allow(-1); stage.ask('Game reviewed.'); const c = f.r.tp.map(x => x.cause)[0]; stage.panel({ tone: 'good', title: `${f.res.filter(x => x === 1).length} of ${f.r.tp.length} fixed first try.`, text: [c ? CAUSES[c][1] : '', 'These positions now come back in your daily mix.'], buttons: [{ t: this.page ? 'Back to the review' : 'Back to games', main: true, act: () => swap(() => this.toPage()) }] }); return; }
    f.rep = new Rep(t.rep, { title: `Move ${t.n}.`, tail: `You played ${t.played}. Find better.`, skip: false, done: v => { f.res.push(v ?? 0); f.i++; this.runFix(); } }); f.rep.start();
  },

  // Pasted games: read right here, while you wait.
  async go() {
    const st = $('#pstate'), say1 = t => st && st.replaceChildren(h('p', { class: 'small' }, t)), text = this.draft.trim(); if (!text) return say1('Paste a game first, or open a file.');
    let G = []; try { G = parsePGN(text); } catch { } if (!G.length) return say1('That text does not read as a game. Copy the whole PGN, including the moves.');
    const user = ($('#user') ? $('#user').value : store.S.prefs.user).trim(); let F = G.map(g => [g, facts(g, user, this.side)]).filter(x => x[1]);
    if (!F.length) { const names = [...new Set(G.flatMap(g => [g.tags.White, g.tags.Black]).filter(Boolean))].slice(0, 4); st && st.replaceChildren(h('p', { class: 'small' }, ...rich(user ? `${who(user)} is not in ${G.length === 1 ? 'this game' : 'these games'}${names.length ? ` (${names.map(who).join(', ')})` : ''}. Which side were you?` : `Which side were you?${names.length ? ` Players: ${names.map(who).join(', ')}.` : ''}`)), h('div', { class: 'acts' }, [['w', 'White'], ['b', 'Black']].map(([v, t]) => h('button', { type: 'button', onclick: () => { this.side = v; this.go(); } }, t)))); return; }
    this.side = 'auto'; const have = new Map(store.list('reviews').map(r => [r.id, r])), fresh = F.filter(([, f]) => !((have.get(f.id) || {}).fv >= V)).slice(-25);
    if (!fresh.length) { const f = F[F.length - 1][1]; return F.length === 1 ? this.view({ id: f.id, ...have.get(f.id) }) : say1('Already reviewed. They are in the list below.'); }
    const my = ++this.token, btn = $('#rgo'); if (btn) { btn.textContent = 'Stop'; btn.onclick = () => { this.token++; this.home('Stopped. Finished games are saved.'); }; } let done = 0, last = null;
    for (const [g, f] of fresh) {
      const a = await readNow(g.start, g.moves.map(m => m.uci), f.me, { elo: f.elo, src: { vs: f.vs, d: f.d }, stop: () => my !== this.token, onStep: p => { const el = $('#pstate'); if (el) progress(el, fresh.length > 1 ? `Reading game ${done + 1} of ${fresh.length}.` : 'Reading your game.', (done + p) / fresh.length); } });
      if (!a) return; last = saveReview(g, f, a); done++;
    }
    this.draft = ''; if (!$('#review').hidden) { if (done === 1) return this.view(last); this.home(`${count(done, 'game')} read.`); }
  },
  async fromBot(g) { // a finished practice game
    const my = ++this.token; this.reset(); stage.own(this); stage.walk(null); stage.ask('Reading the game.'); stage.panel({ text: 'Labeling every move.' }); stage.bar(0, 1);
    const a = await readNow(g.start, g.mv, g.me, { elo: [g.lv, g.lv], src: { vs: 'the bot', d: g.d }, stop: () => my !== this.token, onStep: p => { if (stage.owner === this) stage.bar(p, 1); } }); if (!a) return;
    const r = { t: Date.now(), d: g.d, bot: g.lv, vs: `the ${g.lv} bot`, me: g.me ? 'b' : 'w', res: g.won ? 'w' : g.over === 'checkmate' ? 'l' : g.over === 'ended early' ? '?' : 'd', how: howEnded(g.over), tp: a.tp, first: a.first, moves: g.mv.length, ...a.full };
    store.put('reviews', 'b' + g.id, r); for (const t of a.tp) store.act({ k: 'mine', rep: t.rep }); if (stage.owner !== this) return; this.view({ id: 'b' + g.id, ...r });
  }
};
// Background progress: keep the list current while it is on screen.
sync.on(what => { if (!review.listed()) return; if (what === 'step') review.step(); else review.paint(); });
