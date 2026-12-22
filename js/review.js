// Paste your own games. The engine finds where each one turned, and those positions become your exercises.
import { Board, BLACK, START, parsePGN, mFrom, mTo, uci, say } from './core.js';
import { causeOf, winPct, lossText, CAUSES } from './coach.js';
import { think } from './think.js';
import { store, today } from './store.js';
import { stage, h, cap, num, $, toolBtn, count } from './stage.js';
import { Rep } from './train.js';
import { settle } from './line.js';
import { icon } from './icons.js';

const HOURLY = [['Short lessons', 5.21], ['Reviewing your games', 4.41], ['Playing', .86], ['Puzzles', .73]]; // Southwick et al. 2026, Psychological Science, 44,213 Chess.com players
const TYPE = { mate: 'safe', missmate: 'force', square: 'safe', threat: 'safe', guard: 'safe', free: 'free', fork: 'safe', combo: 'safe', missed: 'force', drift: 'plan' };
const RES_ICON = { w: 'trophy', l: 'cancel', t: 'timer_off', a: 'logout', d: 'handshake' }; // Material Symbols per result
const status = rec => (rec.tp || []).length ? [icon('build'), `${rec.tp.length} to fix`] : [icon('task_alt'), 'Clean'];
const DRAWN = ['agreed', 'repetition', 'stalemate', 'insufficient', '50move', 'timevsinsufficient'];
const hash = s => { let x = 5381; for (let i = 0; i < s.length; i++) x = (x * 33 ^ s.charCodeAt(i)) | 0; return (x >>> 0).toString(36); };
const clock = s => s >= 60 ? `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}` : `${Math.round(s)} seconds`;

// Read the tags: which side, how it ended, rating, date
export function facts(g, user, side) {
  const t = g.tags, w = (t.White || '').toLowerCase(), b = (t.Black || '').toLowerCase(), u = user.trim().toLowerCase(); const me = side === 'w' ? 0 : side === 'b' ? BLACK : u && w === u ? 0 : u && b === u ? BLACK : -1; if (me < 0) return null;
  const won = t.Result === '1-0' ? 0 : t.Result === '0-1' ? BLACK : -1, end = t.Termination || '', mine = g.moves.filter((_, i) => (i % 2 ? BLACK : 0) === (g.start.split(' ')[1] === 'b' ? me ^ 8 : me));
  const time = /time|abandon/i.test(end) && won >= 0 && won !== me; const left = mine.length ? mine[mine.length - 1].clk : undefined;
  const base = parseInt(t.TimeControl, 10); const d = (t.UTCDate || t.Date || t.EndDate || '').replace(/\./g, '-');
  return { me, res: won < 0 ? (/1\/2/.test(t.Result || '') ? 'd' : '?') : won === me ? 'w' : time ? 't' : 'l', end, left, rating: parseInt(me ? t.BlackElo : t.WhiteElo, 10) || 0, vs: (me ? t.White : t.Black) || '', d: /^\d{4}-\d\d-\d\d$/.test(d) ? d : today(), rapid: base >= 600, open: (t.ECOUrl || '').split('/').pop().replace(/-/g, ' ').split(/\d/)[0].trim() || t.Opening || '', id: 'g' + hash((t.Link || t.Site || '') + (t.UTCTime || '') + g.moves.map(m => m.uci).join('')) };
}

// Walk one game. Returns the biggest turning points, in order.
export async function analyse(start, moves, me, { onStep = () => { }, stop = () => false, src = {} } = {}) {
  const b = new Board(start), n = moves.length, found = []; let after = null; const ev = async i => (after && after.i === i) ? after.r : (await think(start, moves.slice(0, i), { depth: 6, ms: 280 }));
  for (let i = 0; i < n; i++) {
    const m = b.find(moves[i]); if (!m) break;
    if (b.turn === me && b.full >= 3) {
      const r0 = await ev(i), r1 = await think(start, moves.slice(0, i + 1), { depth: 6, ms: 280 }); after = { i: i + 1, r: r1 }; if (stop()) return null; onStep(i / n);
      const L0 = r0.lines[0]; let s1; if (r1.lines[0]) s1 = -r1.lines[0].score; else { const c = b.clone(); c.make(m); s1 = c.inCheck() ? 30000 : 0; }
      if (L0 && L0.uci !== moves[i]) { const drop = winPct(L0.score) - winPct(s1); if (drop >= 15 && winPct(L0.score) > 14) found.push({ i, n: b.full, drop, r0, r1, fen: b.fen() }); }
    }
    b.make(m);
  }
  const tp = [];
  for (const f of found.sort((x, y) => y.drop - x.drop)) {
    if (tp.length === 3) break;
    const x = new Board(f.fen), m = x.find(moves[f.i]), cause = causeOf(x, m, f.r0, f.r1), all = await think(f.fen, [], { depth: 5, ms: 1500, all: true }); if (stop()) return null;
    const best = all.lines[0], mine = all.lines.find(l => l.uci === moves[f.i]); if (!mine || winPct(best.score) - winPct(mine.score) < 12) continue; // the two looks must agree
    const why = f.r1.lines[0] ? lossText(x, m, f.r1.lines[0].pv, -f.r1.lines[0].score) : '', ok = all.lines.filter(l => best.score - l.score <= 80 && winPct(f.r0.lines[0].score) - winPct(l.score) < 12).map(l => l.uci); const c = new Board(start); for (let k = 0; k < f.i - 1; k++) c.play(moves[k]);
    tp.push({ i: f.i, n: f.n, played: say(x, m), best: say(x, x.find(best.uci)), cause, drop: Math.round(f.drop), rep: { id: 'm' + hash(f.fen + moves[f.i]), t: TYPE[cause], cause, f: f.i ? c.fen() : f.fen, l: f.i ? moves[f.i - 1] : '', best: best.uci, miss: moves[f.i], ok: (ok.length ? ok : [best.uci]).join(' '), r: 620, why, bl: settle(f.fen, best.pv).join(' '), ml: settle(f.fen, [moves[f.i], ...(f.r1.lines[0] ? f.r1.lines[0].pv : [])]).join(' '), src: { ...src, n: f.n } } });
  }
  tp.sort((x, y) => x.i - y.i); return { tp, first: found.length ? Math.min(...found.map(f => f.n)) : 0, count: found.length };
}

export const review = {
  token: 0, draft: '', side: 'auto', fix: null,
  enter() { if (this.fix) return this.runFix(); this.home(); },
  leave() { $('#review').hidden = true; if (this.fix && this.fix.rep) { this.fix.rep.leave(); } },
  onMove(m) { this.fix && this.fix.rep && this.fix.rep.onMove(m); },

  home(note = '') {
    this.fix = null; stage.own(null); const box = $('#review'), S = store.S, R = store.list('reviews').sort((a, b) => (b.t || 0) - (a.t || 0)); box.hidden = false;
    const ta = h('textarea', { id: 'pgn', rows: 4, spellcheck: 'false', autocapitalize: 'off', placeholder: 'Paste it here', oninput: e => { this.draft = e.target.value; } }); ta.value = this.draft;
    const net = !window.claude && window.top === window; // on its own site the app can reach Chess.com; inside Claude it cannot
    const user = h('input', { id: 'user', type: 'text', autocapitalize: 'off', autocomplete: 'off', spellcheck: 'false', enterkeyhint: 'go', value: S.prefs.user, onchange: e => { store.pref('user', e.target.value.trim()); if (net) this.ccLoad(e.target.value, true); } });
    const file = h('input', { id: 'pgnfile', type: 'file', accept: '.pgn,.txt,text/plain', onchange: async e => { const f = e.target.files[0]; if (!f) return; ta.value = this.draft = await f.text(); this.go(); } });
    const tally = {}; let tps = 0; for (const r of R) for (const t of r.tp || []) { tally[t.cause] = (tally[t.cause] || 0) + 1; tps++; } const top = Object.entries(tally).sort((a, b) => b[1] - a[1]), timed = R.filter(r => r.res === 't'), rated = R.filter(r => !r.bot), away = timed.filter(r => r.left >= 60);
    const rstate = h('div', { id: 'rstate', role: 'status' }, note && h('p', { class: 'small' }, note));
    const pasteBits = [h('label', { class: 'field' }, h('span', {}, 'Game text (PGN). One game or many.'), ta), h('div', { class: 'two' }, net ? null : h('label', { class: 'field' }, h('span', {}, 'Your username'), user), h('label', { class: 'filebtn' }, h('span', {}, 'Open a .pgn file'), file)), net ? null : rstate, h('button', { type: 'button', class: 'main wide', id: 'rgo', onclick: () => this.go() }, 'Find my mistakes'),
      h('details', {}, h('summary', {}, 'How to copy a game'), h('p', {}, net ? 'In the Chess.com app, open a finished game, tap Share, then copy the PGN.' : 'In the Chess.com app, open a finished game, tap Share, then copy the PGN. On a computer, your game archive can download many at once. This page cannot reach Chess.com by itself.'))];
    box.replaceChildren(h('header', { class: 'lead' }, h('h1', {}, 'Where did it turn?'), h('p', {}, `${net ? 'Pick' : 'Paste'} a game you played. You get the two or three moves that decided it, as positions to solve.`)),
      net ? h('section', { class: 'cc' }, h('h2', {}, 'Your Chess.com games'), h('div', { class: 'two' }, h('label', { class: 'field' }, h('span', {}, 'Chess.com username'), user), h('button', { type: 'button', class: 'ib', onclick: () => this.ccLoad(user.value, true) }, icon(S.prefs.user ? 'refresh' : 'download'), S.prefs.user ? 'Refresh' : 'Load my games')), rstate, h('div', { id: 'cclist' })) : null,
      net ? h('details', { class: 'paste' }, h('summary', {}, 'Paste a game instead'), ...pasteBits) : h('section', { class: 'paste' }, ...pasteBits),
      R.length ? h('section', {}, h('h2', {}, rated.length ? `${rated.length} ${rated.length === 1 ? 'game' : 'games'} reviewed` : 'Practice games reviewed'), timed.length ? h('p', {}, `${timed.length} of them ended on the clock.${away.length ? ` In ${away.length === timed.length ? 'all' : away.length} of those you still had over a minute, so that was walking away, not thinking too long.` : ''}`) : null,
        top.length ? h('div', { class: 'bars', role: 'img', 'aria-label': 'What went wrong, by count' }, top.map(([k, n]) => h('div', { class: 'hbar' }, h('span', {}, CAUSES[k][0]), h('i', { style: `--w:${Math.round(100 * n / top[0][1])}%` }), h('b', {}, String(n))))) : null, top.length ? h('p', { class: 'small' }, `Most common: ${CAUSES[top[0][0]][0].toLowerCase()}. ${CAUSES[top[0][0]][1]}`) : null,
        h('div', { class: 'games' }, R.slice(0, 40).map(r => h('button', { type: 'button', class: 'row', 'data-res': r.res, disabled: !(r.tp || []).length, onclick: () => this.open(r) }, RES_ICON[r.res] ? icon(RES_ICON[r.res], 'lead') : null, h('span', {}, `${{ w: 'Won', l: 'Lost', t: 'Lost on time', d: 'Drew', '?': 'Played' }[r.res]}${r.vs ? ' against ' + r.vs : ''}`), h('small', {}, status(r))))))
        : h('section', {}, h('h2', {}, 'Why this tab matters most'), h('p', {}, 'Rating points gained per hour, across 44,213 Chess.com players over six months:'), h('div', { class: 'bars' }, HOURLY.map(([k, v]) => h('div', { class: 'hbar' }, h('span', {}, k), h('i', { style: `--w:${Math.round(100 * v / 5.21)}%` }), h('b', {}, v.toFixed(1))))), h('p', { class: 'small' }, 'Southwick and others, Psychological Science, 2026. Rapid ratings. It tracked habits, so it shows a link, not proof of cause.')));
    if (net) { this.ccDraw(); if (S.prefs.user) this.ccLoad(S.prefs.user); }
  },

  // Your recent Chess.com games, straight from Chess.com's public data (no sign-in). One tap reviews a game.
  cc: null,
  async ccLoad(name, force = false) {
    const u = (name || '').trim().toLowerCase(); if (!u) return;
    if (u !== (store.S.prefs.user || '').trim().toLowerCase()) store.pref('user', name.trim());
    if (!force && this.cc && this.cc.u === u && this.cc.state === 'ok' && Date.now() - this.cc.at < 120000) return this.ccDraw();
    const c = this.cc = { u, at: Date.now(), state: 'loading', games: [] }; this.ccDraw();
    try {
      const a = await fetch(`https://api.chess.com/pub/player/${encodeURIComponent(u)}/games/archives`);
      if (a.status === 404) throw new Error('nouser'); if (!a.ok) throw new Error('offline');
      let games = [];
      for (const m of ((await a.json()).archives || []).slice(-2).reverse()) { const r = await fetch(m); if (!r.ok) break; games = games.concat((await r.json()).games || []); if (games.length >= 12) break; }
      c.games = games.filter(g => g.rules === 'chess' && g.pgn).sort((x, y) => y.end_time - x.end_time).slice(0, 12); c.state = 'ok';
    } catch (e) { c.state = e.message === 'nouser' ? 'nouser' : 'offline'; }
    if (this.cc === c) this.ccDraw();
  },
  ccDraw() {
    const el = $('#cclist'), c = this.cc; if (!el) return; const msg = t => el.replaceChildren(h('p', { class: 'small' }, t));
    if (!c) return msg('Type your username to see your recent games.');
    if (c.state === 'loading') return msg('Loading your games.');
    if (c.state === 'nouser') return msg(`No Chess.com player is called "${c.u}". Check the spelling.`);
    if (c.state === 'offline') return msg('Chess.com did not answer. Check your connection, or paste a game below.');
    if (!c.games.length) return msg('No games in the last two months.');
    const done = new Map(store.list('reviews').map(r => [r.id, r]));
    el.replaceChildren(h('div', { class: 'games' }, c.games.map(g => this.ccRow(g, c.u, done))));
  },
  ccRow(g, u, done) {
    const w = (g.white.username || '').toLowerCase() === u, me = w ? g.white : g.black, them = w ? g.black : g.white, r = me.result;
    const kind = r === 'win' ? 'w' : DRAWN.includes(r) ? 'd' : r === 'timeout' ? 't' : r === 'abandoned' ? 'a' : 'l', res = { w: 'Won', d: 'Drew', t: 'Lost on time', a: 'Abandoned', l: 'Lost' }[kind];
    let id = ''; try { const G = parsePGN(g.pgn)[0]; const f = G && facts(G, u); id = f ? f.id : ''; } catch { }
    const rec = done.get(id), when = new Date(g.end_time * 1000), ago = Math.floor((Date.now() - when) / 864e5);
    const day = ago < 1 && when.getDate() === new Date().getDate() ? 'Today' : ago < 2 ? 'Yesterday' : when.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    return h('button', { type: 'button', class: 'row', 'data-res': kind, onclick: () => {
      if (rec) { if ((rec.tp || []).length) this.open({ id, ...rec }); else $('#rstate').replaceChildren(h('p', { class: 'small' }, 'Already reviewed. Nothing big went wrong in that one.')); return; }
      $('#rstate').replaceChildren(h('p', { class: 'small' }, 'Reading your game.')); this.draft = g.pgn; this.go();
    } }, icon(RES_ICON[kind], 'lead'), h('span', {}, `${res} against ${them.username}${them.rating ? ` (${them.rating})` : ''}`), h('small', {}, rec ? status(rec) : `${cap(g.time_class)}, ${day}`));
  },
  open(r) { $('#review').hidden = true; this.fix = { r, i: 0, res: [] }; this.runFix(); scrollTo(0, 0); },
  runFix() {
    const f = this.fix, t = f.r.tp[f.i]; stage.own(this); stage.tools([toolBtn('All games', 'arrow_back', () => { f.rep && f.rep.leave(); this.home(); })]); stage.walk(f.res, f.r.tp.length);
    if (!t) { stage.loop(null); stage.board.allow(-1); stage.ask('Game reviewed.'); const c = f.r.tp.map(x => x.cause)[0]; stage.panel({ tone: 'good', title: `${f.res.filter(x => x === 1).length} of ${f.r.tp.length} fixed first try.`, text: [c ? CAUSES[c][1] : '', 'These positions now come back in your daily mix.'], buttons: [{ t: 'Back to games', main: true, act: () => this.home() }] }); return; }
    f.rep = new Rep(t.rep, { title: `Move ${t.n}.`, tail: `You played ${t.played}. Find better.`, skip: false, done: v => { f.res.push(v ?? 0); f.i++; this.runFix(); } }); f.rep.start();
  },

  async go() {
    const st = $('#rstate'), say1 = t => st && st.replaceChildren(h('p', { class: 'small' }, t)), text = this.draft.trim(); if (!text) return say1('Paste a game first, or open a file.');
    let G = []; try { G = parsePGN(text); } catch { } if (!G.length) return say1('That text does not read as a game. Copy the whole PGN, including the moves.');
    const user = ($('#user') ? $('#user').value : store.S.prefs.user).trim(); let F = G.map(g => [g, facts(g, user, this.side)]).filter(x => x[1]);
    if (!F.length) { const names = [...new Set(G.flatMap(g => [g.tags.White, g.tags.Black]).filter(Boolean))].slice(0, 4); st.replaceChildren(h('p', { class: 'small' }, user ? `"${user}" is not in ${G.length === 1 ? 'this game' : 'these games'}${names.length ? ` (${names.join(', ')})` : ''}. Which side were you?` : `Which side were you?${names.length ? ` Players: ${names.join(', ')}.` : ''}`), h('div', { class: 'acts' }, [['w', 'White'], ['b', 'Black']].map(([v, t]) => h('button', { type: 'button', onclick: () => { this.side = v; this.go(); } }, t)))); return; }
    this.side = 'auto'; const have = new Set(store.list('reviews').map(r => r.id)), fresh = F.filter(([, f]) => !have.has(f.id)).slice(-25); if (!fresh.length) return say1('Already reviewed. They are in the list below.');
    const my = ++this.token, btn = $('#rgo'); btn.textContent = 'Stop'; btn.onclick = () => { this.token++; this.home('Stopped. Finished games are saved.'); }; let done = 0, last = null;
    for (const [g, f] of fresh) {
      if (f.rating && f.rapid) store.put('ratings', f.id, { d: f.d, t: Date.parse(f.d + 'T' + (g.tags.UTCTime || '12:00:00') + 'Z') || Date.now(), r: f.rating }); if (f.res !== '?') store.put('results', f.id, { d: f.d, t: Date.parse(f.d + 'T' + (g.tags.UTCTime || '12:00:00') + 'Z') || Date.now(), res: f.res });
      const a = await analyse(g.start, g.moves.map(m => m.uci), f.me, { src: { vs: f.vs, d: f.d }, stop: () => my !== this.token, onStep: p => { const el = $('#rstate'); if (el) el.replaceChildren(h('p', { class: 'small' }, fresh.length > 1 ? `Reading game ${done + 1} of ${fresh.length}.` : 'Reading your game.'), h('span', { class: 'bar', style: `--p:${Math.round(100 * (done + p) / fresh.length)}%` })); } });
      if (!a) return; const rec = { t: Date.now() + done, d: f.d, vs: f.vs, me: f.me ? 'b' : 'w', res: f.res, left: f.left ?? null, open: f.open, moves: g.moves.length, first: a.first, tp: a.tp, bad: g.bad ? 1 : 0 }; store.put('reviews', f.id, rec); for (const t of a.tp) store.act({ k: 'mine', rep: t.rep }); last = { id: f.id, ...rec }; done++;
    }
    this.draft = ''; if (!$('#review').hidden) { if (done === 1 && last.tp.length) return this.open(last); this.home(done === 1 ? (last.res === 't' ? `No big mistakes in that one. It ended on the clock${last.left ? ` with ${clock(last.left)} left` : ''}.` : 'No big mistakes in that one.') : `${count(done, 'game')} read.`); }
  },
  async fromBot(g) { // a finished practice game
    const my = ++this.token; stage.own(this); this.fix = null; stage.walk(null); stage.ask('Reading the game.'); stage.panel({ text: 'Looking for the moves that decided it.' }); stage.bar(0, 1);
    const a = await analyse(g.start, g.mv, g.me, { src: { vs: 'the bot', d: g.d }, stop: () => my !== this.token, onStep: p => { if (stage.owner === this) stage.bar(p, 1); } }); if (!a) return; const r = { t: Date.now(), d: g.d, bot: g.lv, vs: `the ${g.lv} bot`, me: g.me ? 'b' : 'w', res: g.won ? 'w' : g.over === 'checkmate' ? 'l' : 'd', tp: a.tp, first: a.first, moves: g.mv.length };
    store.put('reviews', 'b' + g.id, r); for (const t of a.tp) store.act({ k: 'mine', rep: t.rep }); if (stage.owner !== this) return; if (a.tp.length) this.open({ id: 'b' + g.id, ...r }); else { stage.walk(null); stage.ask('Nothing big went wrong.'); stage.panel({ tone: 'good', title: 'Clean game.', text: 'No single move cost you much.', buttons: [{ t: 'Done', main: true, act: () => this.home() }] }); }
  }
};
