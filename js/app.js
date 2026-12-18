// Tabs, saved state, start-up.
import { boot, store } from './store.js';
import { stage, $ } from './stage.js';
import { train, loadBank } from './train.js';
import { plans } from './plans.js';
import { play } from './play.js';
import { review } from './review.js';
import { climb } from './climb.js';

// Opened from the Home Screen: the CSS then clears the status bar's blur and fills the screen.
if (matchMedia('(display-mode: standalone)').matches || navigator.standalone === true) document.documentElement.classList.add('app');
const TABS = { train, plans, play, review, climb }; let cur = null;
play.review = g => { location.hash = 'review'; go('review', () => review.fromBot(g)); };
function go(name, then) {
  if (!TABS[name]) name = 'train'; const t = TABS[name]; if (cur && cur !== t) cur.leave(); for (const a of document.querySelectorAll('nav a')) a.hash === '#' + name ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current');
  document.body.dataset.tab = name; const same = cur === t; cur = t; if (then) return then(); if (!same) { scrollTo(0, 0); t.enter(); }
}
const here = () => location.hash.slice(1) || 'train';
addEventListener('hashchange', () => { if (TABS[here()] !== cur) go(here()); });
for (const a of document.querySelectorAll('nav a')) a.addEventListener('click', () => { if (TABS[a.hash.slice(1)] === cur && cur !== train) { cur.leave(); if (cur === review) review.fix = null; if (cur === plans) plans.cur = null; cur.enter(); } });

const rating = () => { const r = store.list('ratings').sort((a, b) => (a.d + (a.t || 0)) < (b.d + (b.t || 0)) ? -1 : 1).pop(); $('#now').textContent = r ? `${r.r} now` : ''; const name = `Climb to ${store.S.prefs.goal || 800}`; if ($('#brand').textContent !== name) { $('#brand').textContent = name; document.title = name; } };
store.on(w => {
  if (w === 'ratings' || w === 'results' || w === 'state' || w === 'sync') { rating(); if (climb.on) climb.draw(); }
  if (w === 'state' && cur === train && $('#filter') && document.activeElement !== $('#filter')) train.tools();
  if (w === 'app' && cur === play && !play.g) play.enter(); if (w === 'reviews' && cur === review && !review.fix && !$('#review').hidden && !document.activeElement?.closest('.paste')) review.home();
});
document.head.append(Object.assign(document.createElement('link'), { rel: 'stylesheet', href: 'https://fonts.googleapis.com/css2?family=Archivo:wdth,wght@75..125,400..800&display=swap' }));
stage.init(); boot(); rating(); go(here()); setTimeout(() => loadBank().catch(() => { }), 800);
// On its own site (not inside Claude): installable, and it keeps working offline.
if (window.top === window && !window.claude) {
  const add = (t, a) => document.head.append(Object.assign(document.createElement(t), a));
  add('link', { rel: 'manifest', href: 'manifest.webmanifest' }); add('link', { rel: 'apple-touch-icon', href: 'icons/apple-touch-icon.png' });
  add('meta', { name: 'apple-mobile-web-app-capable', content: 'yes' }); add('meta', { name: 'apple-mobile-web-app-title', content: 'Climb' }); add('meta', { name: 'apple-mobile-web-app-status-bar-style', content: 'black-translucent' });
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) addEventListener('load', () => { const had = !!navigator.serviceWorker.controller; let once = false; navigator.serviceWorker.addEventListener('controllerchange', () => { if (had && !once) { once = true; location.reload(); } }); navigator.serviceWorker.register('sw.js').catch(() => { }); }); // a new version takes over on the next open, with one reload
}
window.claude?.hot?.snapshot?.(() => ({ tab: here(), draft: review.draft }));
window.claude?.hot?.ready?.(d => { if (d && d.draft && !review.draft) { review.draft = d.draft; if ($('#pgn')) $('#pgn').value = d.draft; } });
