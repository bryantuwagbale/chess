// Tabs, saved state, start-up.
import { boot, store } from './store.js';
import { stage, $, swap } from './stage.js';
import { tactile } from './feel.js';
import { train, loadBank } from './train.js';
import { plans } from './plans.js';
import { play } from './play.js';
import { review } from './review.js';
import { sync } from './sync.js';
import { climb } from './climb.js';

// Opened from the Home Screen: the CSS then clears the status bar's blur and fills the screen.
if (matchMedia('(display-mode: standalone)').matches || navigator.standalone === true) document.documentElement.classList.add('app');
const APP = document.documentElement.classList.contains('app');
// Home Screen app: no pinch or double-tap zoom, like a native app. In Safari the page stays zoomable.
if (APP) {
  document.querySelector('meta[name=viewport]').setAttribute('content', 'width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no,viewport-fit=cover');
  const stop = e => e.preventDefault();
  for (const t of ['gesturestart', 'gesturechange', 'gestureend']) document.addEventListener(t, stop, { passive: false });
  document.addEventListener('touchmove', e => { if (e.touches.length > 1) e.preventDefault(); }, { passive: false });
}
// iOS only shows a button's pressed state (:active) on pages that listen for touches
document.addEventListener('touchstart', () => { }, { passive: true });
const TABS = { train, plans, play, review, climb }; let cur = null;
const NAV = document.querySelector('nav'), NAMES = Object.keys(TABS);
for (const a of NAV.querySelectorAll('a')) tactile(a); // a tap you can feel on iPhone
play.review = g => { location.hash = 'review'; go('review', () => review.fromBot(g)); };
function go(name, then) {
  if (!TABS[name]) name = 'train'; const t = TABS[name]; if (cur && cur !== t) cur.leave(); for (const a of document.querySelectorAll('nav a')) a.hash === '#' + name ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current');
  NAV.style.setProperty('--tab', NAMES.indexOf(name)); // the bar above the tabs slides to this one
  document.body.dataset.tab = name; const same = cur === t; cur = t; if (then) return then(); if (!same) { scrollTo(0, 0); t.enter(); }
}
const here = () => location.hash.slice(1) || 'train';
addEventListener('hashchange', () => { if (TABS[here()] !== cur) swap(() => { go(here()); }); });
for (const a of document.querySelectorAll('nav a')) a.addEventListener('click', () => { if (TABS[a.hash.slice(1)] === cur && cur !== train) swap(() => { cur.leave(); if (cur === review) review.reset(); if (cur === plans) plans.cur = null; scrollTo(0, 0); cur.enter(); }); });

const rating = () => { const r = store.list('ratings').sort((a, b) => (a.d + (a.t || 0)) < (b.d + (b.t || 0)) ? -1 : 1).pop(); $('#now').textContent = r ? `${r.r} now` : ''; const name = 'Chess Trainer'; if ($('#brand').textContent !== name) { $('#brand').textContent = name; document.title = name; } };
store.on(w => {
  if (w === 'ratings' || w === 'results' || w === 'state' || w === 'sync') { rating(); if (climb.on) climb.draw(); }
  if (w === 'state' && cur === train && $('#filter') && document.activeElement !== $('#filter')) train.tools();
  if (w === 'app' && cur === play && !play.g) play.enter(); if (w === 'reviews' && cur === review) review.changed();
});
document.head.append(Object.assign(document.createElement('link'), { rel: 'stylesheet', href: 'https://fonts.googleapis.com/css2?family=Archivo:wdth,wght@75..125,400..800&display=swap' }));
stage.init(); boot(); rating(); go(here()); setTimeout(() => loadBank().catch(() => { }), 800);
requestAnimationFrame(() => requestAnimationFrame(() => NAV.classList.add('ready'))); // the tab bar slides from the next change on, not on launch
// Your Chess.com games load and get reviewed in the background, a moment after launch so the first screen stays quick.
setTimeout(() => sync.start(), 2500);
// iOS can open a Home Screen app laid out short by the status bar's height, with the tabs floating above a dark strip,
// and only re-measure after a scroll. When that happens, size the app to the screen instead.
const probe = Object.assign(document.createElement('div'), { ariaHidden: 'true' });
probe.style.cssText = 'position:fixed;top:0;left:0;width:0;height:var(--sat);visibility:hidden;pointer-events:none';
document.body.append(probe);
function fit() {
  const de = document.documentElement; if (!de.classList.contains('app')) return;
  const full = innerHeight >= innerWidth ? Math.max(screen.width, screen.height) : Math.min(screen.width, screen.height), short = full - innerHeight;
  const on = probe.offsetHeight > 0 && short > 30 && short <= 100; // only when the app draws under the status bar and comes up short by about its height
  de.classList.toggle('fit', on); if (on) de.style.setProperty('--app-h', full + 'px'); else de.style.removeProperty('--app-h');
  gap();
}
// How far the tab bar's top edge sits above the bottom of the viewport: things that stick to the bottom stop just above it.
function gap() { const de = document.documentElement; if (innerWidth < 860) de.style.setProperty('--navgap', Math.max(0, Math.round(innerHeight - NAV.getBoundingClientRect().top)) + 'px'); else de.style.removeProperty('--navgap'); }
fit(); gap(); for (const e of ['resize', 'orientationchange', 'pageshow']) addEventListener(e, () => { fit(); gap(); }); document.addEventListener('visibilitychange', () => { if (!document.hidden) { fit(); sync.start(); } }); setTimeout(fit, 400);
// On its own site (not inside Claude): keeps working offline. The Home Screen tags are in index.html, so iOS sees them before it lays out the app.
if (window.top === window && !window.claude) {
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) addEventListener('load', () => { const had = !!navigator.serviceWorker.controller; let once = false; navigator.serviceWorker.addEventListener('controllerchange', () => { if (had && !once) { once = true; location.reload(); } }); navigator.serviceWorker.register('sw.js').catch(() => { }); }); // a new version takes over on the next open, with one reload
  // Coming back to the app (not only reopening it) also checks for a new version, at most once a minute.
  let checked = Date.now(); document.addEventListener('visibilitychange', () => { if (document.hidden || !navigator.serviceWorker?.controller || Date.now() - checked < 60e3) return; checked = Date.now(); navigator.serviceWorker.getRegistration().then(r => r && r.update()).catch(() => { }); });
}
window.claude?.hot?.snapshot?.(() => ({ tab: here(), draft: review.draft }));
window.claude?.hot?.ready?.(d => { if (d && d.draft && !review.draft) { review.draft = d.draft; if ($('#pgn')) $('#pgn').value = d.draft; } });
// Opening screen: matches the iOS launch image, then fades once the first screen has drawn.
const splash = document.getElementById('splash');
if (splash) {
  if (window.claude || window.top !== window) splash.remove();
  else {
    const t0 = performance.now(), drawn = () => document.querySelector('#stage:not([hidden]) #board .man') || document.querySelector('main > section:not([hidden]):not(#stage) h1');
    const tick = () => { const ms = performance.now() - t0; if ((drawn() && ms > 300) || ms > 4000) { splash.classList.add('out'); setTimeout(() => splash.remove(), 400); } else requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
  }
}
