// Before a game review: the whole game plays itself in under three seconds, like a trailer. The camera comes in low over the board, the moves fly by with a
// knock and a tap each, time slows at the move that decided the game, and the graph draws itself. Then the graph and the names glide to their place in the review.
// Every movement is an animation of transform or opacity, planned ahead by reelplan.js and started at once on one clock, so the phone's graphics chip plays it.
// Only sounds, taps and the move number come from here, frame by frame. It waits for nothing, a tap skips it, and it stays away under Reduce Motion.
import { h } from './stage.js';
import { icon } from './icons.js';
import { graph, badge } from './graph.js';
import { sfx, flick } from './feel.js';
import { calm } from './motion.js';
import { KIND } from './labels.js';
import { script, spot } from './reelplan.js';

const cls = p => 'man ' + (p & 8 ? 'b' : 'w') + ' pnbrqk'[p & 7];
const GLIDE = 'cubic-bezier(.3,.05,.2,1)', CAM = 'cubic-bezier(.45,0,.25,1)';

// The move that decided the game: a brilliant one, or else the one that cost the most.
export function starOf(g) { const K = g.key(); return K.length ? K.reduce((a, k) => { const w = x => g.cl[x] === '!' ? 2 : g.cost(x); return w(k) > w(a) ? k : a; }) : -1; }

// Plays into box. r: the saved review, g: the same from explain.js, names: [White, Black], head: the top of the page, done() once it is over or skipped.
// Returns stop(), which ends it without done(), or null when there is nothing to play.
export function reel(box, r, g, { names, head, done }) {
  const mv = (r.mv || '').split(' ').filter(Boolean), n = mv.length; if (calm() || window.__noreel || n < 2 || !document.timeline) return null;
  const flip = r.me === 'b', star = starOf(g), S = script(g.fen[0], mv, star), { at, end } = S, xy = s => flip ? [7 - (s & 7), s >> 4] : [s & 7, 7 - (s >> 4)], runs = [];
  const move = (e, keys, o = {}) => { // keys: [{ t: ms, ... }]
    const L = keys.map(({ t, ...k }) => ({ ...k, offset: Math.max(0, Math.min(1, t / end)) })); if (L[0].offset > 0) L.unshift({ ...L[0], offset: 0, easing: 'linear' }); if (L.at(-1).offset < 1) L.push({ ...L.at(-1), offset: 1 }); runs.push([e, L, o]); return e; };
  const to = s => { const [x, y] = xy(s); return `translate(${x * 100}%,${y * 100}%)`; };
  // the squares, and the light a move leaves on them
  const grid = h('div', { class: 'grid' }); for (let v = 0; v < 8; v++) for (let x = 0; x < 8; x++) grid.append(h('i', { class: (v + x) % 2 ? 'sq d' : 'sq l' }));
  const lights = [...S.tiles].map(([s, L]) => move(h('i', { class: 'glow-sq', style: `transform:${to(s)}` }), L.map(([t, o]) => ({ t, opacity: o }))));
  // the pieces: the outer part travels, the inner one rises on the way and fades when it is taken
  const men = S.men.map(e => {
    const face = h('i', { class: cls(e.p) }), man = h('div', { class: 'rp', style: `transform:${to(e.s0)}` }, face); e.face = face; e.man = man; let was = e.s0; const P = [], H = [];
    for (const { s, from, to: t } of e.path) { const up = 1 + Math.min(.2, (t - from) / 1100); P.push({ t: from, transform: to(was), easing: GLIDE }, { t, transform: to(s) }); H.push({ t: from, transform: 'scale(1)', easing: 'ease-out' }, { t: from + (t - from) * .4, transform: `scale(${up.toFixed(3)})`, easing: 'ease-in' }, { t, transform: 'scale(1)' }); was = s; }
    if (P.length) move(man, P); if (e.gone) { H.push({ t: Math.max(e.gone - 30, H.at(-1)?.t ?? 0), transform: 'scale(1)', easing: 'ease-out' }, { t: e.gone + 130, transform: 'scale(.55)' }); move(man, [{ t: e.gone - 30, opacity: 1 }, { t: e.gone + 130, opacity: 0 }], { id: 'gone' }); } if (H.length) move(face, H); return man;
  });
  // the moment: a ring runs out from the square in the color of the label, and its badge drops in
  const plane = h('div', { class: 'board' }, grid, h('div', { class: 'men' }, lights, men));
  if (star >= 0) {
    const s = spot(mv, star), t = at[star], [x, y] = xy(s), ring = h('i', { class: 'reel-ring' }), b = badge(g.cl[star]), wrap = h('div', { class: 'rp star', 'data-k': KIND[g.cl[star]][2], 'data-in': y ? null : 'low', style: `transform:${to(s)}` }, ring, b); plane.append(wrap);
    move(ring, [{ t, transform: 'scale(.6)', opacity: 0 }, { t: t + 30, transform: 'scale(.7)', opacity: 1, easing: 'cubic-bezier(.1,.7,.3,1)' }, { t: t + 620, transform: 'scale(3.4)', opacity: 0 }]);
    move(b, [{ t: t - 20, transform: 'scale(0)', opacity: 0, easing: 'cubic-bezier(.2,1.6,.4,1)' }, { t: t + 220, transform: 'scale(1)', opacity: 1 }, { t: t + 620, transform: 'scale(1)', opacity: 1, easing: 'ease-in' }, { t: t + 800, transform: 'scale(.6)', opacity: 0 }]);
    // the camera: low and close, a push toward that square as time slows, then back to where the board lies flat
    const near = Math.min(t, end - 420), dx = (3.5 - x) * 5.2, dy = (3.5 - y) * 5.2;
    move(plane, [{ t: 0, transform: 'translate(0%,2%) rotateX(44deg) rotateZ(-7deg) scale(1.02)', easing: CAM }, { t: near, transform: `translate(${dx.toFixed(1)}%,${dy.toFixed(1)}%) rotateX(20deg) rotateZ(2deg) scale(1.3)`, easing: 'linear' }, { t: near + Math.min(200, (end - near) * .3), transform: `translate(${(dx * 1.04).toFixed(1)}%,${(dy * 1.04).toFixed(1)}%) rotateX(18deg) rotateZ(2.4deg) scale(1.33)`, easing: CAM }, { t: end - 90, transform: 'translate(0%,0%) rotateX(0deg) rotateZ(0deg) scale(1)' }]);
  } else move(plane, [{ t: 0, transform: 'translate(0%,2%) rotateX(44deg) rotateZ(-7deg) scale(1.02)', easing: CAM }, { t: end - 200, transform: 'translate(0%,0%) rotateX(0deg) rotateZ(0deg) scale(1)' }]);
  const shade = move(h('div', { class: 'reel-shade' }), [{ t: 0, opacity: 1, easing: 'ease-out' }, { t: end - 150, opacity: 0 }]);
  // the graph: a window slides open over it while the graph slides back, so it stands still and only its edge moves
  const chart = graph(g, () => { }), far = [{ t: 0, x: 0 }, ...at.map((t, i) => ({ t, x: (i + 1) / n }))]; chart.inert = true;
  const pane = move(h('div', { class: 'reel-pane' }, move(chart, far.map(({ t, x }) => ({ t, transform: `translateX(${(100 - 100 * x).toFixed(3)}%)` })))), far.map(({ t, x }) => ({ t, transform: `translateX(${(100 * x - 100).toFixed(3)}%)` })));
  const edge = move(h('div', { class: 'reel-edge' }, h('i', {})), [...far.map(({ t, x }) => ({ t, transform: `translateX(${(100 * x).toFixed(3)}%)`, opacity: 1 })).slice(0, -1), { t: at[n - 1], transform: 'translateX(100%)', opacity: 1 }, { t: at[n - 1] + 260, transform: 'translateX(100%)', opacity: 0 }]);
  const count = h('span', {}, 'Move 1'), side = s => h('p', { class: 'reel-name' }, h('b', { class: 'who', 'data-side': s ? 'b' : 'w' }, names[s]));
  const el = h('div', { class: 'reel', role: 'button', tabindex: '0', 'aria-label': 'Replaying your game. Tap to skip' }, side(flip ? 0 : 1), h('div', { class: 'reel-set', 'aria-hidden': 'true' }, plane, shade), side(flip ? 1 : 0), h('div', { class: 'reel-graph' }, pane, edge), h('p', { class: 'small reel-foot', 'aria-hidden': 'true' }, count, h('span', {}, 'Tap to skip', icon('skip_next'))));
  box.replaceChildren(head, el);

  // one clock for everything; the sounds and taps follow it
  const t0 = document.timeline.currentTime ?? performance.now(), all = runs.map(([e, L, o]) => { const a = e.animate(L, { duration: end, fill: 'both', ...o }); a.startTime = t0; return a; }); let k = 0, raf = 0;
  const frame = () => {
    if (!el.isConnected || box.hidden) return stop(); const t = (document.timeline.currentTime ?? performance.now()) - t0; let took = false; const was = k;
    while (k < n && at[k] <= t) { took = S.took[k] || took; for (const e of S.men) if (e.pro && e.pro.at === at[k]) e.face.className = cls(e.pro.p); if (k === star && 'MSX'.includes(g.cl[k])) sfx('bad'); else if (k === star) sfx('good'); k++; }
    if (k !== was) { sfx('reel', { took }); flick(took || (star >= was && star < k)); count.textContent = `Move ${g.full[k - 1]}`; if (k === n && S.b.inCheck() && !S.b.legal().length) sfx('mate'); for (const e of S.men) if (e.path.some(p => p.to > t && p.from <= t + 20)) e.man.style.zIndex = k + 1; }
    if (t >= end) return skip(); raf = requestAnimationFrame(frame);
  };
  const stop = () => { cancelAnimationFrame(raf); removeEventListener('keydown', key); if (box.hidden) all.forEach(a => a.cancel()); }, skip = () => { stop(); done(); };
  const key = e => { if (['Enter', ' ', 'Escape'].includes(e.key) && el.contains(document.activeElement)) { e.preventDefault(); skip(); } };
  el.addEventListener('click', skip); addEventListener('keydown', key); raf = requestAnimationFrame(frame); return stop;
}
