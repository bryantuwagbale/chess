"""The offline copy updates whole. A phone runs one build; a new build is shipped; the next launch must end up on the new
build's files, even though GitHub Pages lets browsers reuse files for ten minutes (served here the same way)."""
import os, shutil, subprocess, sys, tempfile, time; from pathlib import Path; sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from harness import *
from playwright.sync_api import sync_playwright

tmp = Path(tempfile.mkdtemp(prefix='chess-sw-')); site = tmp / 'site'
shutil.copytree(ROOT, site, ignore=shutil.ignore_patterns('.git', 'tests', 'tools', '.claude', '*.md'))
base = serve(site, {'Cache-Control': 'max-age=600'})
stamp = lambda: subprocess.run([sys.executable, str(ROOT / 'tools' / 'build.py'), '--root', str(site)], check=True, capture_output=True, text=True).stdout
stamp()
pw = sync_playwright().start()
args = dict(viewport={'width': W, 'height': H}, device_scale_factor=3, is_mobile=True, has_touch=True, args=['--no-sandbox'])
try: cx = pw.chromium.launch_persistent_context(str(tmp / 'profile'), **args)
except Exception:
    exe = os.environ.get('CHROME') or '/usr/bin/google-chrome'; cx = pw.chromium.launch_persistent_context(str(tmp / 'profile'), executable_path=exe, **args)
cx.route(re.compile(r'^https://fonts\.(googleapis|gstatic)\.com/'), lambda r: r.abort())
p = cx.new_page(); errors = []; p.on('pageerror', lambda e: errors.append(str(e)[:300]))
ver = lambda: p.evaluate("() => document.querySelector('meta[name=app-version]').content")
def settle(want, timeout=20):
    end = time.time() + timeout
    while time.time() < end:
        p.reload(); p.wait_for_timeout(1500)
        if ver() == want and p.evaluate("() => !!navigator.serviceWorker.controller") and p.evaluate("v => caches.keys().then(k => k.includes('climb-' + v))", want): return True
    return False

p.goto(base); v1 = ver()
check(settle(v1), 'first launch: the offline copy installs and takes over', [v1, p.evaluate("() => caches.keys()")])
# the review engine's big file: stored the first time it is used, in a place of its own
ENGINE = "() => fetch('engine/stockfish.wasm').then(r => r.arrayBuffer()).then(async b => { const k = (await caches.keys()).filter(x => x.startsWith('chess-engine-')), c = k.length && await caches.open(k[0]); return [b.byteLength, k, c ? (await c.keys()).length : 0]; })"
e1 = p.evaluate(ENGINE); check(e1[0] == (ROOT / 'engine' / 'stockfish.wasm').stat().st_size and len(e1[1]) == 1 and e1[2] == 1, 'the review engine stays on the phone after its first use', e1)
(site / 'js' / 'stage.js').write_text((site / 'js' / 'stage.js').read_text() + f'\n// shipped at {time.time()}\n')
stamp(); v2 = (site / 'index.html').read_text().split('name="app-version" content="')[1].split('"')[0]
check(v2 != v1, 'a changed file gives the build a new version', [v1, v2])
check(settle(v2), 'next launch: the phone ends up on the new version', [ver(), p.evaluate("() => caches.keys()")])
check(p.evaluate("() => caches.keys().then(k => k.filter(x => x.startsWith('climb-')))") == ['climb-' + v2], 'the old offline copy is deleted', p.evaluate("() => caches.keys()"))
check(p.evaluate("() => fetch('js/stage.js').then(r => r.text()).then(t => t.includes('// shipped at'))"), 'the new copy holds the new files, not stale ones from the browser cache', None)
(site / 'engine' / 'stockfish.wasm').rename(site / 'engine' / 'gone')  # not on the server any more, so this can only come from the phone
e2 = p.evaluate(ENGINE); check(e2 == e1, 'an app update keeps the engine: no second download', [e1, e2])
check(not errors, 'no errors on the page', errors)
cx.close(); pw.stop(); shutil.rmtree(tmp, ignore_errors=True)
done()
