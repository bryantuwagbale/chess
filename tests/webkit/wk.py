"""WebKit (Safari's engine) harness: WebKitGTK's MiniBrowser driven by WebKitWebDriver on a virtual display.

Chromium tests cover most things; this catches Safari-engine differences. Needs (Ubuntu/Debian):
  sudo apt-get install -y --no-install-recommends webkit2gtk-driver xvfb && pip install selenium
The page runs inside a 440x956 frame so media queries see the iPhone's width (the window itself can't be that narrow).
"""
import functools, glob, http.server, os, shutil, subprocess, sys, threading, time
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent.parent
OUT = ROOT / 'tests' / 'out'; OUT.mkdir(parents=True, exist_ok=True)
DRIVER = shutil.which('WebKitWebDriver')
BROWSER = next(iter(glob.glob('/usr/lib/*/webkit2gtk-4.*/MiniBrowser') + glob.glob('/usr/libexec/webkit2gtk-4.*/MiniBrowser')), None)

def missing():
    """What's not installed, or '' when everything is."""
    need = [n for n, ok in (('WebKitWebDriver', DRIVER), ('MiniBrowser', BROWSER), ('Xvfb', shutil.which('Xvfb') or os.environ.get('DISPLAY'))) if not ok]
    try: import selenium  # noqa: F401
    except ImportError: need.append('selenium')
    return ', '.join(need)

class _Handler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
    def do_GET(self):
        if self.path.startswith('/_wrap'):  # an iPhone-sized frame around the app
            from urllib.parse import urlparse, parse_qs
            q = parse_qs(urlparse(self.path).query); w, h, hs = q.get('w', ['440'])[0], q.get('h', ['956'])[0], q.get('hash', [''])[0]
            body = f'<!doctype html><html><body style="margin:0;background:#888"><iframe id="f" src="index.html#{hs}" width="{w}" height="{h}" style="border:0;display:block"></iframe></body></html>'.encode()
            self.send_response(200); self.send_header('Content-Type', 'text/html'); self.send_header('Content-Length', str(len(body))); self.end_headers(); self.wfile.write(body); return
        return super().do_GET()

def _serve():
    s = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(_Handler, directory=str(ROOT))); threading.Thread(target=s.serve_forever, daemon=True).start()
    return s.server_address[1]

IPHONE_UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Mobile/15E148 Safari/604.1'

def phone(w=440, h=956, hash=''):
    """A WebKit page at iPhone size, switched into the app's frame. Errors collect in window.__errs."""
    from selenium import webdriver
    from selenium.webdriver.webkitgtk.options import Options
    from selenium.webdriver.webkitgtk.service import Service
    if not os.environ.get('DISPLAY'):
        subprocess.Popen(['Xvfb', ':99', '-screen', '0', '1400x1200x24'], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); os.environ['DISPLAY'] = ':99'; time.sleep(1.2)
    for k in ('WEBKIT_SKIA_ENABLE_CPU_RENDERING', 'WEBKIT_DISABLE_COMPOSITING_MODE'): os.environ.setdefault(k, '1')  # the software graphics driver crashes on some cloud machines (an instruction their processor lacks)
    o = Options(); o.binary_location = BROWSER; o.add_argument('--automation'); o.add_argument(f'--user-agent={IPHONE_UA}')
    d = webdriver.WebKitGTK(options=o, service=Service(DRIVER)); d.set_window_size(max(w + 120, 520), h + 160)
    d.get(f'http://127.0.0.1:{_serve()}/_wrap?w={w}&h={h}&hash={hash}'); time.sleep(.4); d.switch_to.frame('f')
    d.execute_script("window.__errs = []; addEventListener('error', e => __errs.push(String(e.message))); addEventListener('unhandledrejection', e => __errs.push('rejected: ' + String(e.reason)))")
    return d

def shot(d, name):  # the phone frame only
    d.switch_to.default_content(); d.find_element('id', 'f').screenshot(str(OUT / f'{name}.png')); d.switch_to.frame('f')
