// The opening screen. index.html draws and moves it, so it runs from the first paint, while the app is still loading: the iOS launch image, then
// a light, and the pawn's shadow grows a crown. This file ends it: when it has played and the first screen is drawn. A tap ends it sooner.
const splash = document.getElementById('splash'), LIMIT = 4000; // ms; never longer, whatever fails to load
const drawn = () => document.querySelector('#stage:not([hidden]) #board .man') || document.querySelector('main > section:not([hidden]):not(#stage) h1');
let on = !!splash && !window.claude && window.top === window; // inside Claude there is no launch image to start from
const moves = on ? splash.getAnimations({ subtree: true }) : []; // none under Reduce Motion, or when it is skipped

// Resolves when the first screen comes into view. What moves on that screen waits for this.
export const opened = new Promise(seen => {
  if (!on) { splash?.remove(); return seen(); }
  if (!moves.length) seen(); // nothing plays, nothing to wait for
  let played = false; Promise.all(moves.map(a => a.finished)).then(() => { played = true; }, () => { }); // a tap can take it away before it has finished
  splash.addEventListener('pointerdown', () => { played = true; });
  const t0 = performance.now(), tick = () => {
    const ms = performance.now() - t0; if (ms < LIMIT && (ms < 300 || !played || !drawn())) return requestAnimationFrame(tick);
    on = false; splash.classList.add('out'); seen(); setTimeout(() => splash.remove(), 400);
  };
  requestAnimationFrame(tick);
});

// For the one reload for a new version: when this page goes, it leaves a note. The opening then goes on from there, or doesn't come back if it was over.
export function keep() {
  addEventListener('pagehide', () => {
    const t = on && moves.length ? moves[0].effect.getComputedTiming() : null;
    try { sessionStorage.opening = t ? Math.round(t.progress * t.duration) : 'over'; } catch { }
  });
}
