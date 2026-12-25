#!/usr/bin/env python3
"""Stamp a build: write the offline file list and the version into sw.js, and the version into index.html.

The repo root is the app that GitHub Pages serves, so this edits two files in place and nothing else. It never deletes,
moves or copies files. The version is a hash of every file the app ships, so any change to the app gives a new version,
and phones that installed the app fetch the new files the next time it opens.

  python3 tools/build.py              stamp the repo (verify does this for you)
  python3 tools/build.py --check      exit 1 if the stamp is stale, without changing anything
  python3 tools/build.py --root DIR   stamp another copy of the app (the service-worker test uses this)
"""
import argparse, hashlib, json, os, re, sys

# Everything the app ships. Anything else in the repo (tools, tests, notes) is never cached on the phone.
APP = ['index.html', 'manifest.webmanifest', 'pieces.css', 'js', 'data', 'engine', 'icons', 'splash']
# iOS fetches the launch images itself. The review engine's big file is stored the first time a game is reviewed, in a
# place of its own, so an app update doesn't download it again.
NOT_OFFLINE = ('splash/', 'engine/stockfish.wasm', 'engine/LICENSE.txt')
TAG = re.compile(r'<meta name="app-version" content="[^"]*">')
DEV = '<meta name="app-version" content="dev">'

SW = """// Keeps the app working with no connection. tools/build.py writes the list and the version.
const V = 'climb-{ver}', E = 'chess-engine-{engine}', FILES = {files};
// Fresh copies only. GitHub Pages lets browsers reuse a file for ten minutes, so a plain fetch here could store the
// previous version's files under the new version's name. cache: 'reload' skips the browser's copy, ?v= skips the CDN's.
self.addEventListener('install', e => e.waitUntil(caches.open(V).then(c => Promise.all(FILES.map(f => fetch(new Request(f + '?v=' + V.slice(6), {{ cache: 'reload' }})).then(r => {{ if (!r.ok) throw new Error(f); return c.put(f, r); }})))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => /^(climb|chess-engine)-/.test(x) && x !== V && x !== E).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {{
  const r = e.request; if (r.method !== 'GET') return; const u = new URL(r.url);
  if (u.origin === location.origin && u.pathname.endsWith('/engine/stockfish.wasm')) e.respondWith(caches.open(E).then(c => c.match(r, {{ ignoreSearch: true }}).then(hit => hit || fetch(r).then(async res => {{ if (res.ok) await c.put(r, res.clone()).catch(() => {{ }}); return res; }}))));
  else if (u.origin === location.origin) e.respondWith(caches.match(r, {{ ignoreSearch: true }}).then(hit => hit || fetch(r)));
  else if (/^fonts\\.(googleapis|gstatic)\\.com$/.test(u.hostname)) e.respondWith(caches.open('chess-fonts').then(c => c.match(r).then(hit => hit || fetch(r).then(res => {{ c.put(r, res.clone()); return res; }}))));
}});
"""


def shipped(root):
    out = []
    for p in APP:
        full = os.path.join(root, p)
        if os.path.isfile(full):
            out.append(p)
        elif os.path.isdir(full):
            for d, dirs, fs in os.walk(full):
                dirs[:] = [x for x in dirs if not x.startswith('.')]
                out += [os.path.relpath(os.path.join(d, f), root).replace(os.sep, '/') for f in fs if not f.startswith('.')]
        else:
            sys.exit(f'missing app file or folder: {p}')
    return sorted(out)


def version(root, files):
    h = hashlib.sha1()
    for f in files:
        b = open(os.path.join(root, f), 'rb').read()
        if f == 'index.html':  # the tag holds the version itself, so hash the page as if it said "dev"
            b = TAG.sub(DEV, b.decode('utf-8')).encode('utf-8')
        h.update(b)
    return h.hexdigest()[:10]


def main():
    a = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    a.add_argument('--check', action='store_true', help='exit 1 if the stamp is stale; change nothing')
    a.add_argument('--root', default=os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'), help='the app folder (default: the repo root)')
    o = a.parse_args(); root = os.path.abspath(o.root)
    files = shipped(root); ver = version(root, files)
    offline = ['./'] + [f for f in files if not f.startswith(NOT_OFFLINE)]
    engine = version(root, [f for f in files if f.startswith('engine/')])
    sw = SW.format(ver=ver, engine=engine, files=json.dumps(offline))
    ix_path, sw_path = os.path.join(root, 'index.html'), os.path.join(root, 'sw.js')
    ix = open(ix_path, encoding='utf-8').read()
    if not TAG.search(ix): sys.exit('index.html has no <meta name="app-version"> tag')
    new_ix = TAG.sub(f'<meta name="app-version" content="{ver}">', ix)
    old_sw = open(sw_path, encoding='utf-8').read() if os.path.exists(sw_path) else ''
    stale = [n for n, old, new in (('sw.js', old_sw, sw), ('index.html', ix, new_ix)) if old != new]
    size = round(sum(os.path.getsize(os.path.join(root, f)) for f in offline[1:]) / 1024)
    if o.check:
        if stale: sys.exit(f'stale build: {", ".join(stale)} not stamped for version {ver}. Run: python3 tools/build.py')
        print(f'build is current: version {ver}, {len(offline) - 1} offline files, {size} KB'); return
    for n, text in (('sw.js', sw), ('index.html', new_ix)):
        if n in stale: open(os.path.join(root, n), 'w', encoding='utf-8', newline='\n').write(text)
    print(f'version {ver}' + (' (new)' if stale else ' (unchanged)') + f', {len(offline) - 1} offline files, {size} KB')


if __name__ == '__main__':
    main()
