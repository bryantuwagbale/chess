// One reviewed game, move by move: what was played, its label, the engine's best move as a blue arrow,
// and a graph of your winning chances that you can tap to jump anywhere in the game.
import { Board, BLACK, START, say, mFrom, mTo, uci } from './core.js';
import { winPct, lossText } from './coach.js';
import { stage, h, $, cap, toolBtn, actBtn, count, who } from './stage.js';
import { icon } from './icons.js';
import { calm, countUp } from './motion.js';
import { tactile } from './feel.js';
import { KIND, tally, myAcc } from './analysis.js';

const NS = 'http://www.w3.org/2000/svg';
const el = (t, a = {}) => { const e = document.createElementNS(NS, t); for (const [k, v] of Object.entries(a)) e.setAttribute(k, v); return e; };
export const badge = k => { const [, ic, tone] = KIND[k] || KIND.G; return h('span', { class: 'kb', 'data-k': tone, 'aria-hidden': 'true' }, ic[0] === '?' ? ic : icon(ic)); };
const evalText = cp => { const m = 30000 - Math.abs(cp); return m < 1000 ? (m < 1 ? 'Mate' : `${cp > 0 ? '+' : '\u2212'}M${Math.ceil(m / 2)}`) : Math.abs(cp) < 15 ? 'Even' : `${cp > 0 ? '+' : '\u2212'}${(Math.abs(cp) / 100).toFixed(1)}`; };
const ORDER = 'BEGKFIMX';

export class GameView {
  constructor(rec, { back, practice }) {
    this.r = rec; this.back = back; this.practice = practice; this.me = rec.me === 'b' ? BLACK : 0; this.i = 0; this.key = e => this.onKey(e);
    const b = new Board(rec.st || START); this.fen = [b.fen()]; this.turn = [b.turn]; this.full = [b.full]; this.mo = []; this.word = [];
    for (const u of (rec.mv || '').split(' ').filter(Boolean)) { const m = b.find(u); if (!m) break; this.word.push(say(b, m)); this.mo.push(m); b.make(m); this.fen.push(b.fen()); this.turn.push(b.turn); this.full.push(b.full); }
    this.n = this.mo.length; this.sc = rec.sc || []; this.bm = (rec.bm || '').split(' ').map(x => x === '-' ? '' : x); this.cl = rec.cl || ''; this.rp = rec.rp || {};
  }
  mine(k) { return this.turn[k] === this.me; } // move k was yours
  cp(i) { const s = this.sc[i] ?? 0; return this.turn[i] === this.me ? s : -s; } // engine score at position i, from your side
  win(i) { return winPct(this.cp(i)); } // your winning chances at position i
  slip(from) { for (let k = from; k < this.n; k++) if (this.mine(k) && 'MX'.includes(this.cl[k])) return k; return -1; }
  words(fen, u) { if (!u) return ''; const b = new Board(fen), m = b.find(u); return m ? say(b, m) : ''; }

  show() {
    document.removeEventListener('keydown', this.key); document.addEventListener('keydown', this.key);
    stage.loop(null, false); stage.walk(null); stage.board.allow(-1); // the four questions are for solving, not for reading a game
    stage.tools([toolBtn('All games', 'arrow_back', this.back), (this.r.tp || []).length ? toolBtn(`Practice ${this.r.tp.length}`, 'build', this.practice) : null].filter(Boolean));
    this.build(); this.go(this.i, true); stage.scrub(d => this.go(this.i + d));
  }
  stop() { document.removeEventListener('keydown', this.key); $('#panel').classList.remove('game'); stage.scrub(null); }
  onKey(e) {
    if (e.altKey || e.ctrlKey || e.metaKey || /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || '')) return;
    if (e.key === 'ArrowRight') { e.preventDefault(); this.go(this.i + 1); } else if (e.key === 'ArrowLeft') { e.preventDefault(); this.go(this.i - 1); }
  }
  build() {
    const p = $('#panel'); p.classList.add('story', 'game'); p.dataset.card = 1; p.dataset.tone = '';
    const nav = back => tactile(h('button', { type: 'button', class: 'nav', 'aria-label': back ? 'Back one move' : 'Forward one move', onclick: () => this.go(this.i + (back ? -1 : 1)) }, icon(back ? 'chevron_left' : 'chevron_right')));
    this.el = { back: nav(true), fwd: nav(false), graph: this.graph(), title: h('h2', {}), chip: h('span', { class: 'mat' }), detail: h('div', { class: 'detail' }), acts: h('div', { class: 'acts' }) };
    p.replaceChildren(h('div', { class: 'sh' }, this.el.title, h('span', { class: 'shr' }, this.el.chip)), h('div', { class: 'ctl' }, this.el.back, this.el.graph, this.el.fwd), this.el.detail, this.el.acts);
  }
  // Smaller phones: scroll so the whole panel, buttons included, sits above the tab bar.
  reveal() {
    requestAnimationFrame(() => { const q = $('#panel').getBoundingClientRect(), nav = document.querySelector('nav').offsetHeight; if (innerWidth < 860 && q.bottom > innerHeight - nav) scrollBy({ top: q.bottom - innerHeight + nav + 10, behavior: calm() ? 'auto' : 'smooth' }); });
  }
  // Your winning chances across the game. Ticks along the top mark your mistakes (short) and blunders (tall).
  // The cursor glides when you step with the buttons and follows your finger exactly when you drag along the graph.
  graph() {
    const n = Math.max(1, this.n), X = i => +(i / n * 100).toFixed(2), Y = i => +(40 - this.win(i) * .4).toFixed(2), pts = [];
    for (let i = 0; i <= this.n; i++) pts.push(`${X(i)},${Y(i)}`);
    const svg = el('svg', { class: 'trail eval', viewBox: '0 0 100 40', preserveAspectRatio: 'none', role: 'slider', tabindex: '0', 'aria-label': 'Your winning chances, move by move', 'aria-valuemin': '0', 'aria-valuemax': String(this.n) });
    svg.append(el('path', { class: 'area', d: `M0,40L${pts.join('L')}L${X(this.n)},40Z` }), el('line', { class: 'mid', x1: 0, x2: 100, y1: 20, y2: 20 }), el('polyline', { class: 'line', points: pts.join(' ') }));
    for (let k = 0; k < this.n; k++) if (this.mine(k) && 'MX'.includes(this.cl[k])) svg.append(el('line', { class: 'mark ' + (this.cl[k] === 'X' ? 'blunder' : 'mistake'), x1: X(k + 1), x2: X(k + 1), y1: 0, y2: this.cl[k] === 'X' ? 13 : 7 }));
    this.cur = el('line', { class: 'cur', x1: 0, x2: 0, y1: 0, y2: 40 }); svg.append(this.cur);
    const seek = e => { const r = svg.getBoundingClientRect(); this.go(Math.round(Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * this.n)); }, done = () => svg.classList.remove('scrub');
    svg.addEventListener('pointerdown', e => { try { svg.setPointerCapture(e.pointerId); } catch { } svg.classList.add('scrub'); seek(e); });
    svg.addEventListener('pointermove', e => { if (e.buttons) seek(e); });
    svg.addEventListener('pointerup', done); svg.addEventListener('pointercancel', done);
    return svg;
  }

  go(i, force) {
    i = Math.max(0, Math.min(this.n, i)); if (i === this.i && !force) return; this.i = i; const E = this.el, k = i - 1;
    stage.board.show(new Board(this.fen[i]), { flip: this.me === BLACK, last: k >= 0 ? [mFrom(this.mo[k]), mTo(this.mo[k])] : [] });
    const arrows = [], c = k >= 0 ? (this.cl[k] || 'G') : '';
    if (k >= 0 && this.mine(k) && 'GIMX'.includes(c) && this.bm[k] && this.bm[k] !== uci(this.mo[k])) {
      const m = new Board(this.fen[k]).find(this.bm[k]); if (m) arrows.push([mFrom(m), mTo(m), 'best']); if ('MX'.includes(c)) arrows.push([mFrom(this.mo[k]), mTo(this.mo[k]), 'bad']);
    } else if (k >= 0 && !this.mine(k) && 'MX'.includes(c) && this.bm[i]) { const m = new Board(this.fen[i]).find(this.bm[i]); if (m) arrows.push([mFrom(m), mTo(m), 'best']); }
    stage.board.arrows(arrows);
    this.cur.style.transform = `translateX(${this.n ? (i / this.n * 100).toFixed(2) : 0}px)`; // viewBox units
    E.graph.setAttribute('aria-valuenow', String(i)); E.graph.setAttribute('aria-valuetext', i ? `Move ${this.full[k]}, ${Math.round(this.win(i))}% winning chances` : 'Start');
    E.back.disabled = i === 0; E.fwd.disabled = i === this.n;
    const say1 = (...t) => E.detail.replaceChildren(h('p', {}, t.filter(Boolean).join(' '))), btns = b => E.acts.replaceChildren(...b.filter(Boolean).map(actBtn));
    if (i === 0) { // the summary
      const acc = myAcc(this.r), them = this.r.acc ? this.r.acc[this.me ? 0 : 1] : null, t = tally(this.r), th = tally(this.r, false), s = this.slip(0);
      stage.ask(`You had ${this.me ? 'Black' : 'White'}${this.r.vs ? ` against ${this.r.bot ? this.r.vs : who(this.r.vs)}` : ''}.`);
      if (acc == null) E.title.replaceChildren('Game review'); else { const n = h('span', {}); E.title.replaceChildren(n, '% accuracy'); if (this.counted) n.textContent = acc; else { this.counted = true; countUp(n, acc, { dur: 900 }); } } // counts up the first time
      E.chip.hidden = them == null; E.chip.textContent = them == null ? '' : `Them ${them}%`;
      E.detail.replaceChildren(h('div', { class: 'tally', role: 'list', 'aria-label': 'Your moves by label' }, [...ORDER].filter(q => t[q]).map(q => h('span', { role: 'listitem', title: KIND[q][0], 'aria-label': `${t[q]} ${KIND[q][0]}` }, badge(q), h('b', {}, String(t[q]))))),
        h('p', { class: 'small' }, th.X || th.M ? `They made ${[th.X && count(th.X, 'blunder'), th.M && count(th.M, 'mistake')].filter(Boolean).join(' and ')}.` : 'They made no big mistakes.'));
      this.reveal();
      return btns([s >= 0 && { t: 'First mistake', main: true, act: () => this.go(s + 1) }, { t: 'Step through', main: s < 0, act: () => this.go(1) }]);
    }
    const mine = this.mine(k), name = KIND[c][0];
    stage.ask(`Move ${this.full[k]}. ${mine ? 'You' : 'They'} played ${this.word[k]}.`);
    E.title.replaceChildren(badge(c), mine ? name : `Them: ${name}`); E.chip.hidden = false; E.chip.textContent = evalText(this.cp(i)); E.chip.setAttribute('aria-label', `Engine score from your side: ${evalText(this.cp(i))}`);
    if (mine) {
      const best = this.words(this.fen[k], this.bm[k]), w0 = Math.round(this.win(k)), w1 = Math.round(this.win(i));
      let loss = ''; try { const rp = (this.rp[k] || '').split(' ').filter(Boolean); if (rp.length) loss = lossText(new Board(this.fen[k]), this.mo[k], rp, this.cp(i)); } catch { }
      if (c === 'K') say1('A standard opening move.'); else if (c === 'B') say1("The engine's top choice."); else if (c === 'E') say1("Nearly as good as the engine's top choice."); else if (c === 'F') say1('Your only legal move.');
      else if (c === 'G') say1(best ? `Fine. ${cap(best)} was a little better.` : 'Fine.');
      else say1(best ? `Better was ${best} (blue arrow).` : '', loss, w0 !== w1 ? `Your winning chances went from ${w0}% to ${w1}%.` : '');
    } else if ('MX'.includes(c)) {
      const reply = this.words(this.fen[i], this.bm[i]), next = k + 1 < this.n ? (uci(this.mo[k + 1]) === this.bm[i] ? 'You found it.' : `You played ${this.word[k + 1]}.`) : '';
      say1(`${c === 'X' ? 'A blunder' : 'A mistake'} by them.`, reply ? `Your best reply was ${reply} (blue arrow).` : '', next);
    } else say1(c === 'I' ? 'A small slip by them.' : c === 'K' ? 'A standard opening move.' : 'A solid move by them.');
    const s = this.slip(i);
    btns([s >= 0 ? { t: 'Next mistake', main: true, act: () => this.go(s + 1) } : (this.r.tp || []).length ? { t: 'Practice them', main: true, act: this.practice } : i === this.n ? { t: 'Back to start', act: () => this.go(0) } : null]);
  }
}
