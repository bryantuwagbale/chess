// A line of play on the board, one move at a time: the move in words above the board, why it matters below,
// and a small material trail that doubles as the step control.
import { Board } from './core.js';
import { stage, h, $, info, actBtn, rise } from './stage.js';
import { tactile } from './feel.js';
import { icon } from './icons.js';

const chev = back => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${back ? 'M14.5 5.5 8 12l6.5 6.5' : 'M9.5 5.5 16 12l-6.5 6.5'}"/></svg>`;
export const signed = n => n > 0 ? '+' + n : n < 0 ? '\u2212' + -n : 'Even';
const spoken = n => n > 0 ? `Material: you are up ${n}` : n < 0 ? `Material: you are down ${-n}` : 'Material is even';
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

export class Story {
  // o: { steps, at, title, tone, flip, buttons, small, wait }
  constructor(o) { this.o = o; this.live = true; this.i = -1; this.seen = 0; this.key = e => this.onKey(e); document.addEventListener('keydown', this.key); }
  stop() { this.live = false; document.removeEventListener('keydown', this.key); if (stage.scrubber) stage.scrub(null); }
  onKey(e) {
    if (!this.live || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || '')) return;
    if (e.key === 'ArrowRight') { e.preventDefault(); this.go(this.i + 1); } else if (e.key === 'ArrowLeft') { e.preventDefault(); this.go(this.i - 1); }
  }
  show() { this.build(); this.go(this.o.at ?? 1, true); rise($('#panel')); this.reveal(); stage.scrub(d => this.go(this.i + d)); }
  // a longer line arrived: keep the step the reader is on
  extend(steps) { if (!this.live) return; this.o.steps = steps; this.o.wait = false; this.go(Math.min(this.i, steps.length - 1), true); }
  retitle(t) { if (!this.live || !t || t === this.o.title) return; this.o.title = t; this.el.title.textContent = t; }
  // swap to another line in place (your game's move vs the better one)
  set(o) { if (!this.live) return; Object.assign(this.o, o); this.seen = 0; this.i = -1; this.build(); this.go(this.o.at ?? 1, true); }

  build() {
    const o = this.o, p = $('#panel');
    const back = tactile(h('button', { type: 'button', class: 'nav', 'aria-label': 'Back one move', onclick: () => this.go(this.i - 1) }));
    const fwd = tactile(h('button', { type: 'button', class: 'nav', 'aria-label': 'Forward one move', onclick: () => this.go(this.i + 1) }));
    back.append(icon('chevron_left')); fwd.append(icon('chevron_right'));
    const trail = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); trail.setAttribute('class', 'trail'); trail.setAttribute('preserveAspectRatio', 'xMinYMid meet'); trail.setAttribute('aria-hidden', 'true');
    trail.addEventListener('click', e => { const t = e.target.closest('[data-i]'); if (t) this.go(+t.dataset.i); });
    this.el = { back, fwd, trail, title: h('h2', {}, o.title), mat: h('span', { class: 'mat', role: 'img' }), detail: h('p', { class: 'detail' }), count: h('span', { class: 'vh' }) };
    p.dataset.tone = o.tone || ''; p.dataset.card = 1; p.classList.add('story');
    p.replaceChildren(h('div', { class: 'sh' }, this.el.title, h('span', { class: 'shr' }, this.el.mat, info('mat'))), h('div', { class: 'ctl' }, back, trail, fwd, this.el.count), this.el.detail,
      o.small && h('p', { class: 'small' }, o.small), o.buttons && o.buttons.length && h('div', { class: 'acts' }, o.buttons.map(actBtn)));
  }
  go(i, force) {
    const S = this.o.steps, n = S.length - 1; i = Math.max(0, Math.min(n, i));
    if (!this.live || (i === this.i && !force)) return;
    this.i = i; this.seen = Math.max(this.seen, i); const s = S[i], E = this.el;
    stage.board.show(new Board(s.fen), { flip: this.o.flip, last: s.last || [] }); stage.board.arrows(s.arrows || []); stage.ask(s.head);
    const said = s.mate ? (s.me ? 'Checkmate: you win' : 'Checkmate: you lose') : spoken(s.mat); E.mat.textContent = s.mate ? 'Mate' : signed(s.mat); E.mat.setAttribute('aria-label', said); E.mat.title = said;
    E.detail.replaceChildren(...[s.text, s.bold && h('strong', {}, s.bold)].filter(Boolean).flatMap((x, k) => k ? [' ', x] : [x]));
    E.back.disabled = i === 0; E.fwd.disabled = i === n; E.fwd.classList.toggle('more', this.seen < n);
    E.count.textContent = i ? `Move ${i} of ${n}` : `Start, ${n} ${n === 1 ? 'move' : 'moves'} to go`;
    $('#panel .ctl').hidden = n < 1 && !this.o.wait;
    this.trail(); if (i === n && !force) this.toEnd();
  }
  trail() {
    const S = this.o.steps, n = S.length, z = S[0].mat, gap = 26, pad = 9, H = 40, mid = H / 2, more = this.o.wait ? 1 : 0;
    const span = Math.max(3, ...S.map(s => Math.abs(s.mat - z))), k = (mid - pad) / span, W = (n - 1 + more) * gap + pad * 2;
    const pts = S.map((s, j) => [pad + j * gap, Math.round((mid - (s.mat - z) * k) * 10) / 10]);
    let g = `<line class="tr-base" x1="0" x2="${W}" y1="${mid}" y2="${mid}"/>`;
    if (n > 1) g += `<polyline class="tr-path" points="${pts.map(p => p.join(',')).join(' ')}"/>`;
    if (more) g += `<circle class="tr-wait" cx="${pad + n * gap}" cy="${pts[n - 1][1]}" r="3"/>`;
    g += pts.map(([x, y], j) => `<circle class="tr-dot${j > this.seen ? ' ahead' : ''}" cx="${x}" cy="${y}" r="4"/>`).join('');
    g += pts.map(([x], j) => `<rect data-i="${j}" class="tr-hit" x="${x - gap / 2}" y="0" width="${gap}" height="${H}"/>`).join('');
    // The ring on the current step is one element that slides from dot to dot. It lets taps through to the hit areas under it.
    const t = this.el.trail, NS = 'http://www.w3.org/2000/svg', [cx, cy] = pts[this.i] || pts[0]; let { body, ring } = this.el;
    if (!body) { body = this.el.body = document.createElementNS(NS, 'g'); ring = this.el.ring = document.createElementNS(NS, 'circle'); ring.setAttribute('class', 'tr-cur'); ring.setAttribute('r', '6'); ring.style.transition = 'none'; t.append(body, ring); }
    t.setAttribute('viewBox', `0 0 ${W} ${H}`); body.innerHTML = g; ring.style.transform = `translate(${cx}px,${cy}px)`;
    if (ring.style.transition) { ring.getBoundingClientRect(); ring.style.transition = ''; } // the first position is set, not slid to
  }
  // at the last move on a short phone screen, bring the next-position button above the tab bar
  toEnd() {
    if (innerWidth >= 860) return; const b = $('#panel .acts'), nav = document.querySelector('nav').offsetHeight; if (!b) return;
    const over = b.getBoundingClientRect().bottom - (innerHeight - nav) + 8; if (over > 0) scrollBy({ top: over, behavior: calm() ? 'auto' : 'smooth' });
  }
  // on phones, bring the panel up without pushing the move text off the top
  reveal() {
    if (innerWidth >= 860) return; const p = $('#panel').getBoundingClientRect(), a = $('#ask').getBoundingClientRect(), nav = document.querySelector('nav').offsetHeight;
    const over = p.bottom - (innerHeight - nav) + 10; if (over > 0) scrollBy({ top: Math.min(over, a.top - 4), behavior: calm() ? 'auto' : 'smooth' });
  }
}
