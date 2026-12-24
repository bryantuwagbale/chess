// Keeps the app working with no connection. tools/build_pages.py writes the list and the version.
const V = 'climb-81661125dd', FILES = ["./", "data/book.json", "data/force.json", "data/free.json", "data/games.json", "data/hang.json", "data/plan.json", "data/safe.json", "icons/apple-touch-icon.png", "icons/favicon-32.png", "icons/favicon-64.png", "icons/icon-192.png", "icons/icon-512.png", "icons/maskable-512.png", "index.html", "js/analysis.js", "js/app.js", "js/board.js", "js/bot.js", "js/cc.js", "js/climb.js", "js/coach.js", "js/core.js", "js/engine.js", "js/feel.js", "js/gameview.js", "js/icons.js", "js/line.js", "js/motif.js", "js/motion.js", "js/plans.js", "js/play.js", "js/review.js", "js/stage.js", "js/store.js", "js/story.js", "js/sync.js", "js/think.js", "js/train.js", "js/worker.js", "manifest.webmanifest", "pieces.css"];
// Fresh copies only. GitHub Pages lets browsers reuse a file for ten minutes, so a plain fetch here could store the
// previous version's files under the new version's name. cache: 'reload' skips the browser's copy, ?v= skips the CDN's.
self.addEventListener('install', e => e.waitUntil(caches.open(V).then(c => Promise.all(FILES.map(f => fetch(new Request(f + '?v=' + V.slice(6), { cache: 'reload' })).then(r => { if (!r.ok) throw new Error(f); return c.put(f, r); })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('climb-') && x !== V).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const r = e.request; if (r.method !== 'GET') return; const u = new URL(r.url);
  if (u.origin === location.origin) e.respondWith(caches.match(r, { ignoreSearch: true }).then(hit => hit || fetch(r)));
  else if (/^fonts\.(googleapis|gstatic)\.com$/.test(u.hostname)) e.respondWith(caches.open('chess-fonts').then(c => c.match(r).then(hit => hit || fetch(r).then(res => { c.put(r, res.clone()); return res; }))));
});
