// The board on screen: tap or drag to move, arrows, highlights, keyboard access.
// Motion: a move slides the piece (longer moves take a little longer), a captured piece fades under the one taking it,
// and a position that isn't one or two moves away cross-fades instead of sending pieces across the board.
import { Board, mFrom, mTo, mCap, mPro, NAMES, sqName } from './core.js';
import { calm, EASE, fadeIn, fadeOut, leaving } from './motion.js';
const L = ['', 'p', 'n', 'b', 'r', 'q', 'k'];
const cls = p => (p & 8 ? 'b' : 'w') + L[p & 7];
const el = (t, c) => { const e = document.createElement(t); if (c) e.className = c; return e; };
const SVG = 'http://www.w3.org/2000/svg';
const travel = d => Math.round(Math.min(260, 120 + 42 * Math.sqrt(d))); // ms for a slide of d squares
const SETTLE = 130; // ms for a dropped piece to settle into its square

export class BoardView {
  constructor(root, onMove) {
    this.root = root; this.onMove = onMove; this.flip = false; this.who = -1; this.sel = -1; this.map = new Map(); this.b = null; this.lastSq = []; this.epoch = 0; this.fresh = true; this.still = false;
    this.grid = el('div', 'grid'); this.layer = el('div', 'men'); this.svg = document.createElementNS(SVG, 'svg'); this.svg.setAttribute('viewBox', '0 0 80 80'); this.svg.setAttribute('aria-hidden', 'true');
    this.files = el('div', 'files'); this.files.setAttribute('aria-hidden', 'true'); this.cells = new Map(); this.order(); root.append(this.grid, this.files, this.layer, this.svg);
    root.addEventListener('pointerdown', e => this.down(e)); root.addEventListener('pointermove', e => this.drag(e)); root.addEventListener('pointerup', e => this.up(e)); root.addEventListener('pointercancel', () => this.drop());
    const rest = e => { if (e.target.classList.contains('man') && e.propertyName === 'translate') e.target.classList.remove('moving'); };
    this.layer.addEventListener('transitionend', rest); this.layer.addEventListener('transitioncancel', rest);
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
  // Put a piece on a square: at once (ms 0), or sliding there.
  place(e, s, ms = 0, ease = EASE.move) {
    const [x, y] = this.xy(s), to = `${x * 100}% ${y * 100}%`;
    if (ms && !calm() && !this.still) { e.style.transitionDuration = ms + 'ms'; e.style.transitionTimingFunction = ease; if (e.at !== to && e.sq !== s) e.classList.add('moving'); } // a moving piece passes over the others
    else { e.style.transitionDuration = '0ms'; e.classList.remove('moving'); }
    e.style.translate = e.at = to;
  }
  at(e) { const q = this.root.getBoundingClientRect(), x = Math.floor((e.clientX - q.left) / q.width * 8), y = Math.floor((e.clientY - q.top) / q.height * 8); if (x < 0 || y < 0 || x > 7 || y > 7) return -1; return this.flip ? (y << 4) | (7 - x) : ((7 - y) << 4) | x; }
  dist(a, b) { return Math.hypot((a & 7) - (b & 7), (a >> 4) - (b >> 4)); }

  // Show a position. last = [from,to] squares to tint.
  show(b, { flip = this.flip, last = [], who = -1 } = {}) {
    this.closePromo(); this.epoch++; this.cancelDrag();
    const turned = flip !== this.flip, quiet = this.fresh || this.still || calm(); this.fresh = false;
    if (quiet && !this.hush) { this.hush = true; requestAnimationFrame(() => { this.hush = false; }); } // arrows drawn with a still position appear with it
    if (turned) { this.flip = flip; this.order(); }
    this.b = b; this.who = who; this.sel = -1; this.lastSq = last;
    const want = new Map(); for (let s = 0; s < 120; s++) { if (s & 0x88) { s += 7; continue; } if (b.b[s]) want.set(s, b.b[s]); }
    // Pieces already right stay put. On a flip every square moves, so nothing stays.
    const stay = new Map(), spare = [];
    for (const [s, e] of this.map) { if (!turned && want.get(s) === e.p) stay.set(s, e); else spare.push(e); }
    for (const [s, e] of stay) if (e.dropped) { e.dropped = false; this.place(e, s, quiet ? 0 : travel(1)); } // let go somewhere else, but the position keeps it home
    const need = [...want].filter(([s]) => !stay.has(s));
    // Pair what's needed with what's spare: the move just played first, then nearest of the same piece. A pawn reaching the last rank becomes the new piece.
    const opts = [];
    for (const [s, p] of need) for (const e of spare) {
      const promo = (e.p & 7) === 1 && (p & 7) !== 1 && (e.p & 8) === (p & 8) && e.sq === last[0] && s === last[1];
      if (e.p !== p && !promo) continue; opts.push([e.sq === last[0] && s === last[1] ? -1 : this.dist(e.sq, s), s, p, e]);
    }
    opts.sort((x, y) => x[0] - y[0]); const used = new Set(), got = new Map();
    for (const [, s, p, e] of opts) if (!used.has(e) && !got.has(s)) { used.add(e); got.set(s, [e, p]); }
    const gone = spare.filter(e => !used.has(e)), fresh = need.length - got.size;
    // More than a move or two apart (a new puzzle, a jump in a game): cross-fade rather than slide.
    const jump = turned || got.size > 2 || gone.length + fresh > 2;
    this.map = stay;
    // A piece leaving fades out underneath the others (first in the layer paints first).
    const ghost = (e, ms, ease) => { e.classList.add('ghost'); e.classList.remove('moving'); this.layer.prepend(e); fadeOut(e, { dur: ms, ease, then: () => e.remove() }); };
    const make = (s, p) => {
      // a piece still fading out on this very square comes back, rather than a second copy stacking on it
      const back = turned ? null : [...this.layer.children].find(e => e.classList.contains('ghost') && e.p === p && e.sq === s);
      const e = back || el('i', 'man ' + cls(p)); e.p = p; if (back) e.classList.remove('ghost'); else { this.place(e, s); this.layer.append(e); }
      e.sq = s; this.map.set(s, e); if (!quiet) fadeIn(e, { dur: jump ? 220 : 180, delay: jump ? 40 : 60 }); return e;
    };
    if (quiet) { this.layer.querySelectorAll('.ghost').forEach(e => e.remove()); for (const e of spare) e.remove(); for (const [s, p] of need) make(s, p); }
    else if (jump) { for (const e of spare) ghost(e, 140, EASE.in); for (const [s, p] of need) make(s, p); }
    else {
      let longest = 0;
      for (const [s, [e, p]] of got) {
        const ms = e.dropped ? SETTLE : travel(this.dist(e.sq, s)); longest = Math.max(longest, ms);
        this.place(e, s, ms, e.dropped ? EASE.out : EASE.move); e.dropped = false; e.sq = s; this.map.set(s, e);
        if (e.p !== p) { const was = cls(e.p); e.p = p; setTimeout(() => { if (e.p === p) e.classList.replace(was, cls(p)); }, ms); } // the pawn turns into its new piece as it lands
      }
      for (const e of gone) ghost(e, Math.max(longest, 140), EASE.in);
      for (const [s, p] of need) if (!got.has(s)) make(s, p);
    }
    for (const [s, c] of this.cells) c.setAttribute('aria-label', sqName(s) + (want.has(s) ? ', ' + (want.get(s) & 8 ? 'black ' : 'white ') + NAMES[want.get(s) & 7] : ''));
    this.arrows([]); this.marks([]); this.paint();
  }
  paint() {
    const t = new Set(), k = new Set(); if (this.sel >= 0) for (const m of this.b.legal(this.sel)) (mCap(m) ? k : t).add(mTo(m));
    for (const [s, c] of this.cells) { c.classList.toggle('last', this.lastSq.includes(s)); c.classList.toggle('sel', s === this.sel); c.classList.toggle('dot', t.has(s)); c.classList.toggle('hit', k.has(s)); }
  }
  marks(a) { for (const [s, c] of this.cells) { const m = a.find(x => x[0] === s); c.dataset.m = m ? m[1] : ''; } } // [square,'warn'|'look'|'good']
  // [from,to,'plan'|'best'|'alt'|'bad']: flat, rounded, like the app's icons. Knight moves bend like an L.
  // Arrows that stay are left alone; new ones fade in just after the piece starts moving, old ones fade out.
  arrows(a) {
    const want = new Map(a.map(x => [`${x[0]}-${x[1]}-${x[2]}-${+this.flip}`, x])), still = this.still || this.hush || calm();
    for (const g of [...this.svg.children]) {
      const k = g.dataset.k;
      if (want.has(k)) { if (leaving(g)) fadeIn(g, { dur: 160 }); want.delete(k); }
      else if (still) g.remove(); else fadeOut(g, { dur: 110, then: () => g.remove() });
    }
    for (const [k, x] of want) { const g = this.arrow(x); g.dataset.k = k; this.svg.append(g); if (!still) fadeIn(g, { dur: 200, delay: 70 }); }
  }
  arrow([f, t, k]) {
    const r = v => +v.toFixed(2);
    const p0 = this.xy(f).map(v => v * 10 + 5), p2 = this.xy(t).map(v => v * 10 + 5), dx = p2[0] - p0[0], dy = p2[1] - p0[1];
    const pts = Math.abs(dx * dy) === 200 ? [p0, Math.abs(dx) > Math.abs(dy) ? [p2[0], p0[1]] : [p0[0], p2[1]], p2] : [p0, p2];
    const [px, py] = pts[pts.length - 2], d = Math.hypot(p2[0] - px, p2[1] - py), ux = (p2[0] - px) / d, uy = (p2[1] - py) / d;
    const thin = k === 'alt', hl = thin ? 3.4 : 4, hw = thin ? 2 : 2.4; // head length and half width
    const tx = p2[0] + ux * 1.6, ty = p2[1] + uy * 1.6, bx = tx - ux * hl, by = ty - uy * hl;
    const [ax, ay] = pts[0], [nx, ny] = pts[1], d0 = Math.hypot(nx - ax, ny - ay);
    const line = [[ax + (nx - ax) / d0, ay + (ny - ay) / d0], ...pts.slice(1, -1), [bx + ux, by + uy]];
    const g = document.createElementNS(SVG, 'g'); g.setAttribute('class', k);
    g.innerHTML = `<polyline points="${line.map(q => q.map(r).join(',')).join(' ')}"/><path d="M${r(tx)} ${r(ty)}L${r(bx - uy * hw)} ${r(by + ux * hw)}L${r(bx + uy * hw)} ${r(by - ux * hw)}Z"/>`;
    return g;
  }
  allow(c) { this.who = c; this.sel = -1; this.paint(); this.root.classList.toggle('live', c >= 0); }
  mine(s) { const p = this.b && this.b.b[s]; return this.who >= 0 && p && (p & 8) === this.who && this.b.turn === this.who; }
  tap(s) {
    if (this.who < 0) return; if (this.sel >= 0 && s !== this.sel) { const o = this.b.legal(this.sel).filter(m => mTo(m) === s); if (o.length) return this.choose(o); }
    this.sel = this.mine(s) && s !== this.sel ? s : -1; this.paint();
  }
  // Play a move. If the owner doesn't show the new position, the piece goes back where it was.
  commit(m) {
    const e = this.map.get(mFrom(m)), ep = this.epoch; this.sel = -1; this.paint(); this.onMove(m);
    if (this.epoch === ep && e && this.map.get(mFrom(m)) === e) { e.dropped = false; this.place(e, mFrom(m), travel(1)); }
  }
  choose(o) {
    if (o.length === 1) return this.commit(o[0]);
    const from = mFrom(o[0]), man = this.map.get(from); if (man) { this.place(man, mTo(o[0]), man.dropped ? SETTLE : travel(this.dist(from, mTo(o[0]))), man.dropped ? EASE.out : EASE.move); man.dropped = true; } // the pawn waits on the last rank while you pick
    const box = this.promo = el('div', 'promo'); box.setAttribute('role', 'group'); box.setAttribute('aria-label', 'Promote to'); box.from = from;
    for (const t of [5, 2, 4, 3]) { const m = o.find(x => mPro(x) === t); if (!m) continue; const b = el('button', cls(this.who | t)); b.type = 'button'; b.setAttribute('aria-label', NAMES[t]); b.onclick = () => { this.promo = null; box.remove(); this.commit(m); }; box.append(b); }
    this.root.append(box); fadeIn(box, { dur: 180, rise: 6 }); box.firstChild.focus();
  }
  // Close the promotion picker. cancel: the pawn goes back to its square.
  closePromo(cancel) {
    const box = this.promo; if (!box) return; this.promo = null; box.remove();
    const man = this.map.get(box.from); if (cancel && man) { man.dropped = false; this.place(man, box.from, travel(1)); }
  }

  // Dragging: the piece lifts (scales up, gains a shadow) and eases from where you grabbed it to just above your finger.
  // Let go on a legal square and it settles in from there; anywhere else it glides home.
  down(e) {
    if (e.target.closest('.promo')) return; if (this.promo) { this.closePromo(true); this.sel = -1; this.paint(); return; }
    const s = this.at(e); if (s < 0 || this.who < 0) return; this.pd = { s, x: e.clientX, y: e.clientY, was: this.sel === s, touch: e.pointerType !== 'mouse' };
    if (this.mine(s)) { e.preventDefault(); try { this.root.setPointerCapture(e.pointerId); } catch { } if (this.sel !== s) { this.sel = s; this.paint(); } this.pd.man = this.map.get(s); }
  }
  drag(e) {
    const d = this.pd; if (!d || !d.man) return; d.px = e.clientX; d.py = e.clientY;
    if (d.on || Math.hypot(e.clientX - d.x, e.clientY - d.y) < 7) return;
    const q = this.root.getBoundingClientRect(), c = q.width / 8, [x, y] = this.xy(d.s);
    d.on = true; d.t0 = performance.now(); d.gx = d.x - q.left - x * c; d.gy = d.y - q.top - y * c; // where in the square you grabbed it
    d.man.classList.remove('moving'); d.man.classList.add('lift'); d.man.style.transitionDuration = ''; d.man.style.transitionTimingFunction = ''; d.man.at = null;
    const tick = () => { if (this.pd !== d || !d.on) return; this.follow(d); d.raf = requestAnimationFrame(tick); }; tick();
  }
  follow(d) {
    const q = this.root.getBoundingClientRect(), c = q.width / 8, t = calm() ? 1 : Math.min(1, (performance.now() - d.t0) / 150), k = 1 - (1 - t) ** 3;
    const ox = d.gx + (c / 2 - d.gx) * k, oy = d.gy + (c * (d.touch ? 1 : .5) - d.gy) * k;
    d.man.style.translate = `${d.px - q.left - ox}px ${d.py - q.top - oy}px`;
  }
  up(e) {
    const d = this.pd; this.pd = null; if (!d) return; const s = this.at(e); cancelAnimationFrame(d.raf);
    if (d.on) {
      d.man.classList.remove('lift'); const o = s < 0 || s === d.s ? [] : this.b.legal(d.s).filter(m => mTo(m) === s);
      if (o.length) { d.man.dropped = true; return this.choose(o); }
      this.place(d.man, d.s, travel(1)); this.sel = -1; this.paint(); return;
    }
    if (s !== d.s) return; if (d.man) { if (d.was) { this.sel = -1; this.paint(); } return; } this.tap(s);
  }
  drop() { const d = this.pd; this.pd = null; if (d && d.on) { cancelAnimationFrame(d.raf); d.man.classList.remove('lift'); this.place(d.man, d.s, travel(1)); } }
  cancelDrag() { const d = this.pd; this.pd = null; if (d && d.on) { cancelAnimationFrame(d.raf); d.man.classList.remove('lift'); this.place(d.man, d.s, travel(1)); } }
}

// A small still board for lists: position plus arrows, no input, no motion.
export function miniBoard(fen, arrows = [], flip = false) {
  const d = el('div', 'board mini'), v = new BoardView(d, () => { }); v.still = true; v.show(new Board(fen), { flip }); v.arrows(arrows); for (const c of v.cells.values()) { c.tabIndex = -1; c.disabled = true; } d.setAttribute('aria-hidden', 'true'); return d;
}
