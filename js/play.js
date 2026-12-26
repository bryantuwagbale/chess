// Two doors: a rated game when you can sit still, or an opponent here that waits forever.
import { Board, BLACK, START, mFrom, mTo, uci, say } from './core.js';
import { threats, threatText, gains, freeText, planOf, told } from './coach.js';
import { MATE } from './engine.js';
import { think } from './think.js';
import { botMove, LEVELS, depthFor } from './bot.js';
import { store, today } from './store.js';
import { OPEN, SETUP } from './plans.js';
import { stage, info, h, pause, cap, $, toolBtn, seg, swap } from './stage.js';
import { icon } from './icons.js';
import { sfx, haptic, celebrate, keepAwake } from './feel.js';

const SETS = { london: ['London', 'White'], d4: ["King's Indian", 'Black, vs d4'], e4: ['Pirc', 'Black, vs e4'], queen: ['Queen mate', 'Finish a won game'], rook: ['Rook mate', 'Finish a won game'] };
const ENDS = { queen: '8/8/8/3k4/8/8/8/3QK3 w - - 0 1', rook: '8/8/8/3k4/8/8/8/R3K3 w - - 0 1' };
let book = null; const loadBook = () => book ? Promise.resolve(book) : fetch('data/book.json').then(r => r.json()).then(j => (book = j)).catch(() => (book = {}));

export const play = {
  live: false, lines: null, review: null,
  enter() { this.live = true; const g = store.doc('app', 'game'); g && !g.over ? this.resume() : this.home(); },
  leave() { this.live = false; $('#play').hidden = true; keepAwake(false); },
  save(g) { store.put('app', 'game', g); },

  home() {
    keepAwake(false); stage.own(null); const box = $('#play'); box.hidden = false;
    const door = (k, t, s) => h('button', { type: 'button', class: 'door', 'data-k': k, onclick: () => this.door(k) }, h('b', {}, t), h('small', {}, s));
    box.replaceChildren(h('header', { class: 'lead' }, h('h1', {}, 'Got 20 quiet minutes?'), h('p', {}, 'A rated game started at work is how the timeouts happen. If you might get pulled away, play here. It saves every move and never runs out.'),
      h('div', { class: 'doors' }, door('rated', 'Yes, play rated', 'Chess.com, 10 minutes or longer'), door('here', 'No, play here', 'No clock. Walk off any time'))), h('section'));
    this.door('here');
  },
  // Behind one of the two doors. The doors stay as they are, so the color glides from one to the other.
  door(k) {
    for (const d of $('#play .doors').children) { d.classList.toggle('on', d.dataset.k === k); d.setAttribute('aria-pressed', d.dataset.k === k); }
    $('#play > section').replaceWith(k === 'rated' ? this.logForm() : this.setup());
  },
  setup() {
    const S = store.S; let set = SETS[S.prefs.set] ? S.prefs.set : 'london', lv = S.prefs.bot;
    return h('section', { class: 'setup' }, seg('set', 'Start from', Object.entries(SETS).map(([k, v]) => [k, v[0], v[1]]), set, v => { set = v; store.pref('set', v); $('#bot').hidden = !!ENDS[v]; }), (() => { const f = seg('bot', 'Opponent', Object.keys(LEVELS).map(k => [+k, k]), lv, v => { lv = +v; store.pref('bot', lv); }); f.querySelector('legend').append(' ', info('bot')); f.hidden = !!ENDS[set]; f.append(h('p', { class: 'small' }, 'Approximate. Tuned to blunder about as often as players near that rating.')); return f; })(), h('button', { type: 'button', class: 'main wide', onclick: () => swap(() => this.start(set, lv)) }, 'Start'));
  },
  logForm() {
    const id = Date.now().toString(36); let res = ''; const last = store.list('ratings').sort((a, b) => a.d < b.d ? -1 : 1).pop();
    const save = h('button', { type: 'button', class: 'main wide', disabled: true, onclick: () => { const r = parseInt($('#newr').value, 10); store.put('results', id, { d: today(), t: Date.now(), res }); if (r >= 100 && r <= 3200) store.put('ratings', id, { d: today(), t: Date.now(), r }); box.replaceChildren(h('p', { class: 'saved', role: 'status' }, res === 't' ? 'Saved as a timeout. That one says nothing about your chess.' : 'Saved.'), h('p', {}, res === 'w' ? 'Go again only if the next 20 minutes are quiet too.' : 'Review it while it is fresh. Two minutes is enough.'), h('button', { type: 'button', class: 'main wide', onclick: () => { location.hash = 'review'; } }, 'Review a game')); } }, 'Save result');
    const box = h('section', { class: 'setup' }, h('p', {}, 'Play one game, then come back and log it.'), seg('res', 'How did it end?', [['w', 'Won'], ['l', 'Lost'], ['t', 'Timed out'], ['d', 'Drew']], '', v => { res = v; save.disabled = false; }), h('label', { class: 'field' }, h('span', {}, 'Rating after the game (optional)'), h('input', { id: 'newr', type: 'number', inputmode: 'numeric', min: 100, max: 3200, placeholder: last ? String(last.r) : '' })), save); return box;
  },

  async start(set, lv) { const g = { id: Date.now().toString(36), set, lv, start: ENDS[set] || START, me: set === 'd4' || set === 'e4' ? BLACK : 0, mv: [], over: '', raid: Math.random() < ((LEVELS[lv] || {}).raid || 0), kept: 0, d: today() }; if (set === 'd4' || set === 'e4') g.mv.push(set === 'd4' ? 'd2d4' : 'e2e4'); this.save(g); this.resume(); },
  board(g) { const b = new Board(g.start); for (const u of g.mv) b.play(u); return b; },
  async resume() {
    $('#play').hidden = true; stage.own(this); this.live = true; stage.loop(null); stage.walk(null); this.g = JSON.parse(JSON.stringify(store.doc('app', 'game'))); loadBook(); const g = this.g; if (!g.over) keepAwake(true); // the screen stays on while you play
    stage.tools([h('div', { class: 'match' }, h('span', { class: 'tag' }, icon('chess_knight'), ENDS[g.set] ? SETS[g.set][0] : `${SETS[g.set][0]} against the ${g.lv} bot`), toolBtn('End game', 'flag', () => this.stop()))]);
    this.b = this.board(g); this.paint(); this.b.turn === g.me ? this.mine(g.mv.length ? null : 'Your move. Take as long as you like.') : this.reply();
  },
  paint() { const g = this.g, n = g.mv.length; let last = []; if (n) { const b = new Board(g.start); for (let i = 0; i < n - 1; i++) b.play(g.mv[i]); const m = b.find(g.mv[n - 1]); last = [mFrom(m), mTo(m)]; this.line = told(b, m); } else this.line = ''; stage.board.show(this.b, { flip: g.me === BLACK, last }); },
  buttons() { return [{ t: 'What now?', act: () => this.coach() }, { t: 'Take back', off: this.g.mv.length < 2, act: () => this.back() }]; },
  mine(msg) { if (this.ended()) return; stage.loop(null); stage.ask(msg || `${this.line} Your move.`); stage.panel({ text: this.g.mv.length < 2 && OPEN[this.g.set] ? `Build your setup. ${OPEN[this.g.set].setup}` : '', buttons: this.buttons() }); stage.board.allow(this.g.me); this.lines = null; const key = this.g.mv.length; this.ready = think(this.g.start, this.g.mv, { depth: 5, ms: 1600, all: true }).then(r => { if (this.g.mv.length === key) this.lines = r.lines; return r.lines; }).catch(() => null); },
  ended() { const o = this.b.over(); if (!o) return false; const g = this.g, won = o === 'checkmate' && this.b.turn !== g.me; g.over = o; g.won = won; this.save(g); stage.board.allow(-1); stage.ask(cap(o) + '.');
    keepAwake(false); const at = stage.board.lands() * 1000 + 250; setTimeout(() => { if (!this.live) return; if (won) celebrate('win'); else sfx(o === 'checkmate' ? 'lose' : 'draw'); }, at);
    stage.panel({ tone: won ? 'good' : 'ok', title: won ? 'You won.' : o === 'checkmate' ? 'They got you.' : 'A draw.', text: o === 'stalemate' ? 'Stalemate: the side to move had no legal move and was not in check. Always leave their king a square until it is mate.' : '', buttons: [!ENDS[g.set] && { t: 'Review it', main: true, act: () => this.review && this.review(g) }, { t: ENDS[g.set] ? 'Again' : 'New game', main: !!ENDS[g.set], act: () => ENDS[g.set] ? this.start(g.set, g.lv) : this.home() }, ENDS[g.set] && { t: 'Done', act: () => this.home() }].filter(Boolean) }); return true; },
  async onMove(m) {
    const g = this.g, b = this.b, u = uci(m); stage.board.allow(-1); const said = say(b, m), before = b.fen(); b.make(m); stage.board.show(b, { last: [mFrom(m), mTo(m)] });
    if (store.S.prefs.guard && !ENDS[g.set]) {
      const L = await Promise.race([this.ready, pause(1800).then(() => null)]); if (!this.live || this.g !== g) return; const me = L && L.find(x => x.uci === u), top = L && L[0];
      if (me && top.score - me.score >= 190 && me.score < 420 && top.score > -900) {
        stage.ask(cap(said) + '?'); sfx('warn', { delay: stage.board.lands() }); haptic('warn'); stage.panel({ tone: 'bad', title: 'Hold on.', text: 'What can they take or check after this?', buttons: [{ t: 'Take it back', main: true, act: () => { g.kept++; this.b = new Board(before); this.b = this.board(g); this.paint(); this.save(g); stage.ask('Good catch. Look again.'); stage.panel({ buttons: this.buttons() }); stage.board.allow(g.me); } }, { t: 'Play it anyway', act: () => this.commit(u) }] }); return;
      }
    }
    this.commit(u);
  },
  commit(u) { this.g.mv.push(u); this.save(this.g); if (this.ended()) return; this.reply(); },
  async reply() {
    const g = this.g; stage.board.allow(-1); stage.loop(null); stage.ask('They are thinking.'); stage.panel({}); await loadBook();
    const t0 = performance.now(), deep = !!ENDS[g.set]; let r; try { r = await think(g.start, g.mv, { depth: deep ? 8 : depthFor(g.lv), ms: deep ? 500 : 900 + (depthFor(g.lv) - 3) * 700, all: !deep }); } catch { if (this.live) { stage.ask('The opponent stopped responding.'); stage.panel({ text: 'Your game is saved.', buttons: [{ t: 'Try again', main: true, act: () => this.reply() }] }); } return; }
    if (!this.live || this.g !== g) return; const u = deep ? r.lines[0].uci : botMove(this.b.clone(), r.lines, g.lv, book, Math.random, g.raid); await pause(Math.max(0, 480 - (performance.now() - t0), stage.board.lands() * 1000 + 340)); // a beat after your piece lands, so a check or capture reads before they answer
    if (!this.live || this.g !== g) return; // you left or ended the game meanwhile
    this.b.play(u); g.mv.push(u); this.save(g); this.paint(); this.mine();
  },
  back() { const g = this.g; g.mv.splice(-2); this.save(g); this.b = this.board(g); this.paint(); this.mine(); },
  async coach() { // the four questions, answered for this position
    const b = this.b, g = this.g, them = b.turn ? 'White' : 'Black'; stage.panel({ title: 'One second.' }); const L = this.lines || await this.ready; if (!this.live || this.g !== g || b.turn !== g.me) return;
    const T = b.inCheck() ? [] : threats(b, 150), G = gains(b, 150).filter(x => { const l = L && L.find(q => q.uci === x.uci); return !l || L[0].score - l.score < 160; }), top = L && L[0], bm = top && b.find(top.uci);
    const quiet = L && L.find(x => { const m = b.find(x.uci); if ((m >> 14) & 15) return false; b.make(m); const c = b.inCheck(); b.unmake(); return !c; }), mate = top && top.score > MATE - 300, force = mate || (top && quiet && top.score - quiet.score >= 150 && !G.length);
    const hot = [], text = []; if (b.inCheck()) { hot.push('safe'); text.push('You are in check. Move the king, block, or take the piece.'); } else if (T[0]) { hot.push('safe'); text.push(threatText(b, T[0], them)); } if (G[0]) { hot.push('free'); text.push(freeText(b, G[0])); } if (force) { hot.push('force'); text.push(mate ? 'There is a mate here. Look at every check.' : 'Something strong is here. Try each check, then each capture.'); }
    let title = hot.length > 1 ? 'Deal with these first.' : hot[0] === 'safe' ? 'Something of yours is in danger.' : hot[0] === 'free' ? 'There is something to take.' : 'Look for a forcing move.';
    if (!hot.length && L) { title = 'Nothing urgent. Pick a plan.'; const seen = new Set(), o = [], next = (SETUP[g.set] || []).find(([u]) => { const x = L.find(q => q.uci === u); return x && top.score - x.score <= 75; }); if (next) { title = 'Nothing urgent. Keep building.'; const m = b.find(next[0]); o.push([m, { k: 'setup', why: next[1] }]); } else for (const x of L) { if (top.score - x.score > 55 || o.length > 1) break; const m = b.find(x.uci), j = planOf(b, m); if (j && j.tier === 1 && !seen.has(j.k)) { seen.add(j.k); o.push([m, j]); } } stage.board.arrows(o.map(([m], i) => [mFrom(m), mTo(m), i ? 'alt' : 'plan'])); hot.push('plan'); text.push(...(o.length ? o.map(([m, j], i) => `${cap(say(b, m))} (${i ? 'white' : 'blue'} arrow): ${j.why}`) : ['Find your worst piece and give it a better square.'])); }
    stage.loop(hot, true, ['safe', 'free', 'force'].filter(x => !hot.includes(x))); stage.panel({ title, text, buttons: [{ t: 'Got it', main: true, act: () => { stage.loop(null); stage.panel({ buttons: this.buttons() }); } }] });
  },
  stop() { const g = this.g; this.live = false; stage.board.allow(-1); stage.ask('End this game?'); stage.panel({ text: 'You can review it or drop it.', buttons: [{ t: 'Keep playing', main: true, act: () => this.resume() }, g.mv.length > 11 && !ENDS[g.set] && { t: 'End and review', act: () => { g.over = 'ended early'; this.save(g); this.review && this.review(g); } }, { t: 'Drop it', act: () => swap(() => { store.del('app', 'game'); this.home(); }) }].filter(Boolean) }); }
};
