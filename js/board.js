// The board on screen: tap or drag to move, arrows, highlights, keyboard access.
import { Board, mFrom, mTo, mCap, mPro, NAMES, sqName } from './core.js';
const L = ['', 'p', 'n', 'b', 'r', 'q', 'k'];
const cls = p => (p & 8 ? 'b' : 'w') + L[p & 7];
const el = (t, c) => { const e = document.createElement(t); if (c) e.className = c; return e; };

export class BoardView {
  constructor(root, onMove) {
    this.root = root; this.onMove = onMove; this.flip = false; this.who = -1; this.sel = -1; this.map = new Map(); this.b = null; this.lastSq = [];
    this.grid = el('div', 'grid'); this.layer = el('div', 'men'); this.svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); this.svg.setAttribute('viewBox', '0 0 80 80'); this.svg.setAttribute('aria-hidden', 'true');
    this.files = el('div', 'files'); this.files.setAttribute('aria-hidden', 'true'); this.cells = new Map(); this.order(); root.append(this.grid, this.files, this.layer, this.svg);
    root.addEventListener('pointerdown', e => this.down(e)); root.addEventListener('pointermove', e => this.drag(e)); root.addEventListener('pointerup', e => this.up(e)); root.addEventListener('pointercancel', () => this.drop());
    this.grid.addEventListener('click', e => { if (e.detail === 0) { const s = +e.target.dataset.s; if (!Number.isNaN(s)) this.tap(s); } }); // keyboard and assistive taps
  }
  order() {
    this.grid.textContent = '';
    for (let v = 0; v < 8; v++) for (let h = 0; h < 8; h++) {
      const r = this.flip ? v : 7 - v, f = this.flip ? 7 - h : h, s = (r << 4) | f; let c = this.cells.get(s);
      if (!c) { c = el('button'); c.type = 'button'; c.dataset.s = s; this.cells.set(s, c); }
      c.className = (r + f) % 2 ? 'sq l' : 'sq d'; if (h === 0) c.dataset.r = r + 1; else delete c.dataset.r;
      this.grid.append(c);
    }
    this.files.replaceChildren(...[...(this.flip ? 'hgfedcba' : 'abcdefgh')].map(x => { const i = el('i'); i.textContent = x; return i; }));
  }
  xy(s) { const f = s & 7, r = s >> 4; return this.flip ? [7 - f, r] : [f, 7 - r]; }
  place(e, s) { const [x, y] = this.xy(s); e.style.transform = `translate(${x * 100}%,${y * 100}%)`; }
  at(e) { const q = this.root.getBoundingClientRect(), x = Math.floor((e.clientX - q.left) / q.width * 8), y = Math.floor((e.clientY - q.top) / q.height * 8); if (x < 0 || y < 0 || x > 7 || y > 7) return -1; return this.flip ? (y << 4) | (7 - x) : ((7 - y) << 4) | x; }

  // show a position. last = [from,to] squares to tint
  show(b, { flip = this.flip, last = [], who = -1 } = {}) {
    this.closePromo(); if (flip !== this.flip) { this.flip = flip; this.order(); for (const [s, e] of this.map) this.place(e, s); }
    this.b = b; this.who = who; this.sel = -1; this.lastSq = last;
    const want = new Map(); for (let s = 0; s < 120; s++) { if (s & 0x88) { s += 7; continue; } if (b.b[s]) want.set(s, b.b[s]); }
    const spare = []; for (const [s, e] of this.map) if (want.get(s) !== e.p) { spare.push([s, e]); }
    for (const [s] of spare) this.map.delete(s);
    for (const [s, p] of want) {
      if (this.map.has(s)) continue; let i = spare.findIndex(x => x[1].p === p && x[0] === last[0] && s === last[1]); if (i < 0) i = spare.findIndex(x => x[1].p === p); let e;
      if (i >= 0) e = spare.splice(i, 1)[0][1]; else { e = el('i', 'man ' + cls(p)); e.p = p; this.layer.append(e); e.style.transition = 'none'; this.place(e, s); e.offsetWidth; e.style.transition = ''; }
      this.place(e, s); this.map.set(s, e);
    }
    for (const [, e] of spare) e.remove();
    for (const [s, c] of this.cells) c.setAttribute('aria-label', sqName(s) + (want.has(s) ? ', ' + (want.get(s) & 8 ? 'black ' : 'white ') + NAMES[want.get(s) & 7] : ''));
    this.arrows([]); this.marks([]); this.paint();
  }
  paint() {
    const t = new Set(), k = new Set(); if (this.sel >= 0) for (const m of this.b.legal(this.sel)) (mCap(m) ? k : t).add(mTo(m));
    for (const [s, c] of this.cells) { c.classList.toggle('last', this.lastSq.includes(s)); c.classList.toggle('sel', s === this.sel); c.classList.toggle('dot', t.has(s)); c.classList.toggle('hit', k.has(s)); }
  }
  marks(a) { for (const [s, c] of this.cells) { const m = a.find(x => x[0] === s); c.dataset.m = m ? m[1] : ''; } } // [square,'warn'|'look'|'good']
  arrows(a) { // [from,to,'plan'|'best'|'alt'|'bad']: flat, rounded, like the app's icons. Knight moves bend like an L.
    const r = v => +v.toFixed(2);
    this.svg.innerHTML = a.map(([f, t, k]) => {
      const p0 = this.xy(f).map(v => v * 10 + 5), p2 = this.xy(t).map(v => v * 10 + 5), dx = p2[0] - p0[0], dy = p2[1] - p0[1];
      const pts = Math.abs(dx * dy) === 200 ? [p0, Math.abs(dx) > Math.abs(dy) ? [p2[0], p0[1]] : [p0[0], p2[1]], p2] : [p0, p2];
      const [px, py] = pts[pts.length - 2], d = Math.hypot(p2[0] - px, p2[1] - py), ux = (p2[0] - px) / d, uy = (p2[1] - py) / d;
      const thin = k === 'alt', hl = thin ? 3.4 : 4, hw = thin ? 2 : 2.4; // head length and half width
      const tx = p2[0] + ux * 1.6, ty = p2[1] + uy * 1.6, bx = tx - ux * hl, by = ty - uy * hl;
      const [ax, ay] = pts[0], [nx, ny] = pts[1], d0 = Math.hypot(nx - ax, ny - ay);
      const line = [[ax + (nx - ax) / d0, ay + (ny - ay) / d0], ...pts.slice(1, -1), [bx + ux, by + uy]];
      return `<g class="${k}"><polyline points="${line.map(q => q.map(r).join(',')).join(' ')}"/><path d="M${r(tx)} ${r(ty)}L${r(bx - uy * hw)} ${r(by + ux * hw)}L${r(bx + uy * hw)} ${r(by - ux * hw)}Z"/></g>`;
    }).join('');
  }
  allow(c) { this.who = c; this.sel = -1; this.paint(); this.root.classList.toggle('live', c >= 0); }
  mine(s) { const p = this.b && this.b.b[s]; return this.who >= 0 && p && (p & 8) === this.who && this.b.turn === this.who; }
  tap(s) {
    if (this.who < 0) return; if (this.sel >= 0 && s !== this.sel) { const o = this.b.legal(this.sel).filter(m => mTo(m) === s); if (o.length) return this.choose(o); }
    this.sel = this.mine(s) && s !== this.sel ? s : -1; this.paint();
  }
  choose(o) {
    if (o.length === 1) { this.sel = -1; this.paint(); return this.onMove(o[0]); }
    const box = this.promo = el('div', 'promo'); box.setAttribute('role', 'group'); box.setAttribute('aria-label', 'Promote to');
    for (const t of [5, 2, 4, 3]) { const m = o.find(x => mPro(x) === t); if (!m) continue; const b = el('button', cls(this.who | t)); b.type = 'button'; b.setAttribute('aria-label', NAMES[t]); b.onclick = () => { this.closePromo(); this.sel = -1; this.onMove(m); }; box.append(b); }
    this.root.append(box); box.firstChild.focus();
  }
  closePromo() { if (this.promo) { this.promo.remove(); this.promo = null; } }

  down(e) {
    if (e.target.closest('.promo')) return; if (this.promo) { this.closePromo(); this.sel = -1; this.paint(); return; }
    const s = this.at(e); if (s < 0 || this.who < 0) return; this.pd = { s, x: e.clientX, y: e.clientY, was: this.sel === s };
    if (this.mine(s)) { e.preventDefault(); try { this.root.setPointerCapture(e.pointerId); } catch { } if (this.sel !== s) { this.sel = s; this.paint(); } this.pd.man = this.map.get(s); }
  }
  drag(e) {
    const d = this.pd; if (!d || !d.man) return; if (!d.on && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 7) return;
    d.on = true; const q = this.root.getBoundingClientRect(), c = q.width / 8; d.man.classList.add('lift'); d.man.style.transform = `translate(${e.clientX - q.left - c / 2}px,${e.clientY - q.top - c * (e.pointerType === 'mouse' ? .5 : 1)}px)`;
  }
  up(e) {
    const d = this.pd; this.pd = null; if (!d) return; const s = this.at(e);
    if (d.on) { d.man.classList.remove('lift'); this.place(d.man, d.s); const o = s < 0 ? [] : this.b.legal(d.s).filter(m => mTo(m) === s); if (o.length) return this.choose(o); this.sel = -1; this.paint(); return; }
    if (s !== d.s) return; if (d.man) { if (d.was) { this.sel = -1; this.paint(); } return; } this.tap(s);
  }
  drop() { const d = this.pd; this.pd = null; if (d && d.on) { d.man.classList.remove('lift'); this.place(d.man, d.s); } }
}

// A small still board for lists: position plus arrows, no input.
export function miniBoard(fen, arrows = [], flip = false) {
  const d = el('div', 'board mini'), v = new BoardView(d, () => { }); v.show(new Board(fen), { flip }); v.arrows(arrows); for (const c of v.cells.values()) { c.tabIndex = -1; c.disabled = true; } d.setAttribute('aria-hidden', 'true'); return d;
}
