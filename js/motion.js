// Motion: one set of curves and timings for the whole app, and small helpers for the motion CSS alone can't do.
// Fades animate opacity and transform only; disclosure rows animate their height. Each can be interrupted midway, and none runs under Reduce Motion.
export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
// Same values as the --e-* custom properties in index.html
export const EASE = {
  out: 'cubic-bezier(.22,1,.36,1)', // arriving: fast start, long settle
  in: 'cubic-bezier(.55,0,1,.45)', // leaving: slow start, quick exit
  move: 'cubic-bezier(.4,0,.2,1)', // travelling across the screen
  sheet: 'cubic-bezier(.32,.72,0,1)' // the iOS sheet curve
};
const live = new WeakMap(); // element -> { a: its fade, out: fading out }

// Fade in to the element's resting opacity, optionally rising a few pixels. Picks up from wherever a fade-out left it.
export function fadeIn(el, { dur = 200, delay = 0, rise = 0, from = 0 } = {}) {
  const was = live.get(el);
  if (was) { from = +getComputedStyle(el).opacity; was.a.cancel(); live.delete(el); }
  if (calm() || !el.animate) return null;
  const to = +getComputedStyle(el).opacity; if (from >= to && !rise) return null;
  const k0 = { opacity: from }, k1 = { opacity: to };
  if (rise) { k0.transform = `translateY(${rise}px)`; k1.transform = 'translateY(0)'; }
  const a = el.animate([k0, k1], { duration: dur, delay: was ? 0 : delay, easing: EASE.out, fill: 'backwards' });
  live.set(el, { a, out: false }); a.onfinish = () => { if (live.get(el)?.a === a) live.delete(el); };
  return a;
}
// Fade out from wherever it is; then() runs once it is fully gone (right away under Reduce Motion).
export function fadeOut(el, { dur = 140, ease = EASE.in, then } = {}) {
  const was = live.get(el); if (was && was.out) return was.a;
  if (calm() || !el.animate) { was?.a.cancel(); live.delete(el); then?.(); return null; }
  const from = +getComputedStyle(el).opacity; was?.a.cancel();
  const a = el.animate([{ opacity: from }, { opacity: 0 }], { duration: dur, easing: ease, fill: 'forwards' });
  live.set(el, { a, out: true }); a.onfinish = () => { if (live.get(el)?.a === a) { live.delete(el); then?.(); } };
  return a;
}
export const leaving = el => !!live.get(el)?.out;

// Count a number up to its value (accuracy, points to go): text only, so nothing around it moves.
export function countUp(el, to, { from = 0, dur = 800, fmt = n => String(Math.round(n)) } = {}) {
  const done = () => { el.textContent = fmt(to); }; if (calm() || !el.isConnected) return done();
  const t0 = performance.now(), run = now => { const k = Math.min(1, (now - t0) / dur), e = 1 - (1 - k) ** 4; el.textContent = fmt(from + (to - from) * e); if (k < 1 && el.isConnected) requestAnimationFrame(run); else done(); };
  el.textContent = fmt(from); requestAnimationFrame(run);
}
// Disclosure rows (<details>): open and close by animating height, with the content clipped while it moves.
function toggle(d) {
  const sum = d.querySelector(':scope > summary'); if (!sum) return;
  const h0 = d.getBoundingClientRect().height, opening = !d.open || d.dataset.closing === '1';
  d.getAnimations().forEach(a => a.cancel()); delete d.dataset.closing; d.style.overflow = 'hidden';
  if (opening) d.open = true;
  const h1 = opening ? d.getBoundingClientRect().height : sum.getBoundingClientRect().height;
  if (!opening) d.dataset.closing = '1';
  const a = d.animate({ height: [h0 + 'px', h1 + 'px'] }, { duration: Math.round(Math.min(380, 200 + Math.abs(h1 - h0) * .3)), easing: opening ? EASE.out : EASE.move });
  a.onfinish = () => { d.removeAttribute('style'); if (d.dataset.closing === '1') { delete d.dataset.closing; d.open = false; } };
}
document.addEventListener('click', e => {
  const s = e.target.closest && e.target.closest('summary'), d = s && s.parentElement;
  if (!d || d.tagName !== 'DETAILS' || calm() || !d.animate) return;
  e.preventDefault(); toggle(d);
});
