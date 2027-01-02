// Before a game review: the whole game plays itself in about two and a half seconds, with a knock and a tap for every move, while the graph draws itself.
// It waits for nothing, so a tap anywhere skips it, and it stays away under Reduce Motion.
// It runs fast first and slows down toward the end. That looks right, and it puts half of the moves into the moment after your tap in which an iPhone
// lets a page tap back (see feel.js).
import { Board, K, P, mFrom, mTo, mPro } from './core.js';
import { h } from './stage.js';
import { icon } from './icons.js';
import { graph } from './graph.js';
import { sfx, flick } from './feel.js';
import { calm } from './motion.js';

export const reelTime = n => Math.min(2500, 900 + 40 * n); // ms for n moves, both sides counted
export const shown = (t, n) => Math.min(n, Math.floor(n * (1 - (1 - Math.min(1, t / reelTime(n))) ** 1.7) + 1e-6)); // how many are played after t ms
const HOLD = 320; // the last position stays this long
const cls = p => 'man ' + (p & 8 ? 'b' : 'w') + ' pnbrqk'[p & 7];

// Plays into box. r: the saved review, g: the same from explain.js, names: [White, Black], head: the top of the page, done() once it is over or skipped.
// Returns stop(), which ends it without done(), or null when there is nothing to play.
export function reel(box, r, g, { names, head, done }) {
  const mv = (r.mv || '').split(' ').filter(Boolean), n = mv.length; if (calm() || window.__noreel || n < 2) return null;
  const b = new Board(g.fen[0]), flip = r.me === 'b', men = h('div', { class: 'men' }), cells = new Map(), at = new Map(), grid = h('div', { class: 'grid' });
  const put = (e, s, ms) => { const f = s & 7, y = s >> 4; e.style.transitionDuration = ms + 'ms'; e.style.translate = `${(flip ? 7 - f : f) * 100}% ${(flip ? y : 7 - y) * 100}%`; at.set(s, e); };
  for (let v = 0; v < 8; v++) for (let x = 0; x < 8; x++) { const y = flip ? v : 7 - v, f = flip ? 7 - x : x, c = h('i', { class: (y + f) % 2 ? 'sq l' : 'sq d' }); cells.set(y << 4 | f, c); grid.append(c); }
  for (let s = 0; s < 120; s++) if (!(s & 0x88) && b.b[s]) { const e = h('i', { class: cls(b.b[s]) }); put(e, s, 0); men.append(e); }
  const side = s => h('p', { class: 'reel-name' }, h('b', { class: 'who' }, names[s])), chart = graph(g, () => { }), count = h('span', {}, 'Move 1'), skip = () => { stop(); done(); };
  chart.inert = true; const clip = p => { chart.style.clipPath = `inset(-8px ${(100 - 100 * p).toFixed(2)}% -8px -8px)`; }; clip(0);
  box.replaceChildren(head, h('div', { class: 'reel', role: 'button', tabindex: '0', 'aria-label': 'Replaying your game. Tap to skip' }, side(flip ? 0 : 1), h('div', { class: 'board mini', 'aria-hidden': 'true' }, grid, men), side(flip ? 1 : 0), h('div', { class: 'reel-graph' }, chart), h('p', { class: 'small reel-foot', 'aria-hidden': 'true' }, count, h('span', {}, 'Tap to skip', icon('skip_next')))));
  let k = 0, t0 = 0, raf = 0, last = []; const el = box.querySelector('.reel');
  const play = ms => { // one move: the piece goes, what it takes disappears. Castling, en passant and promotion too
    const m = b.find(mv[k]); k++; if (!m) return false; const f = mFrom(m), t = mTo(m), p = b.b[f], e = at.get(f); let took = !!b.b[t]; at.get(t)?.remove(); at.delete(f); put(e, t, ms);
    if ((p & 7) === P && (f & 7) !== (t & 7) && !took) { const s = (f & 0x70) | (t & 7); at.get(s)?.remove(); at.delete(s); took = true; }
    if ((p & 7) === K && Math.abs(t - f) === 2) { const a = t > f ? f + 3 : f - 4, rook = at.get(a); at.delete(a); if (rook) put(rook, (f + t) / 2, ms); }
    if (mPro(m)) e.className = cls((p & 8) | mPro(m)); b.make(m);
    last.forEach(s => cells.get(s).classList.remove('last')); last = [f, t]; last.forEach(s => cells.get(s).classList.add('last')); return took;
  };
  const frame = now => {
    if (!el.isConnected || box.hidden) return stop(); t0 ||= now; const t = now - t0, to = shown(t, n); let took = false, moved = false;
    while (k < to) { took = play(Math.min(150, 40 + t * .05)) || took; moved = true; }
    if (moved) { sfx('reel', { took }); flick(took); clip(k / n); count.textContent = `Move ${g.full[k - 1]}`; if (k === n && b.inCheck() && !b.legal().length) sfx('mate'); }
    if (t >= reelTime(n) + HOLD) return skip(); raf = requestAnimationFrame(frame);
  };
  const stop = () => { cancelAnimationFrame(raf); removeEventListener('keydown', key); }, key = e => { if (['Enter', ' ', 'Escape'].includes(e.key) && el.contains(document.activeElement)) { e.preventDefault(); skip(); } };
  el.addEventListener('click', skip); addEventListener('keydown', key); raf = requestAnimationFrame(frame); return stop;
}
