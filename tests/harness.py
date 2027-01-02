"""Shared browser-test harness: serves the repo root and drives Chromium as the owner's phone.

The app's one real device is an iPhone 17 Pro Max running it as a Home Screen app (iOS 27): 440x956 CSS pixels at 3x,
a 62px status bar and a 34px home indicator. Phone() reproduces that: touch input, navigator.standalone, the safe areas.
Chess.com is answered from tests/fixtures/games.json (made-up games) and Google Fonts from tests/fixtures/archivo.woff2,
so text is as wide as on the phone and no test touches the network.

Every test file is a plain script: build a Phone, act, record results with check(), finish with done().
"""
import calendar, copy, functools, http.server, json, os, re, sys, threading, time
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'tests' / 'out'; OUT.mkdir(parents=True, exist_ok=True)  # screenshots; git ignores this folder
W, H, SAT, SAB = 440, 956, 62, 34


from results import check, done  # noqa: F401  (test files import everything from here)


# ---- a local server for the repo root
class _Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass

def serve(root=ROOT, headers=None):
    """Serve a folder on a free local port; returns its base URL. headers: extra response headers."""
    class Handler(_Quiet):
        def end_headers(self):
            for k, v in (headers or {}).items(): self.send_header(k, v)
            super().end_headers()
    s = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Handler, directory=str(root)))
    threading.Thread(target=s.serve_forever, daemon=True).start()
    return f'http://127.0.0.1:{s.server_address[1]}/'

BASE = serve(); URL = BASE + 'index.html'


def launch(pw, **kw):
    """Playwright's own Chromium; if that isn't installed, a system Chrome (set CHROME=/path to pick one)."""
    exe = os.environ.get('CHROME')
    if not exe:
        try: return pw.chromium.launch(args=['--no-sandbox'], **kw)
        except Exception as e: first = e
        exe = next((p for p in ('/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser') if os.path.exists(p)), None)
        if not exe: sys.exit(f'No Chromium to test with. Install one: python3 -m playwright install chromium\n{first}')
    return pw.chromium.launch(executable_path=exe, args=['--no-sandbox'], **kw)


# ---- Chess.com, answered locally
FIX = json.loads((ROOT / 'tests' / 'fixtures' / 'games.json').read_text())['games']
USER = 'testplayer'
API = f'https://api.chess.com/pub/player/{USER}'
DAY = 86400
# How many days ago each made-up game ended: 23 in the last 7 days, 36 in the weeks before, 8 more about two months back,
# and 6 after an empty month. None is near the edge of the 7 days, so a test doesn't depend on the time of day.
AGES = [.02 + .27 * i for i in range(23)] + [9 + .42 * i for i in range(36)] + [55 + .5 * i for i in range(8)] + [118 + .5 * i for i in range(6)]
KEPT = 30 * 60  # seconds Chess.com hands out the same stored copy of a list

class ChessCom:
    """Chess.com's public data for one player. Like the real one, each address answers from a stored copy: whoever asks first
    gets every game up to that moment, and for 30 minutes everyone after that gets the same copy. When nothing is new by then,
    the copy keeps its old time."""
    def __init__(self, now, ages=AGES): self.now, self.copies, self.games = now, {}, []; [self.play(d, i) for i, d in reversed(list(enumerate(ages)))]
    def friend(self, name):
        """Three of the four made-up opponents are this one person."""
        for g in self.games:
            for s in ('white', 'black'):
                n = g[s]['username']
                if n in ('opp1', 'opp2', 'opp3'): g['pgn'] = g['pgn'].replace(f'"{n}"', f'"{name}"'); g[s]['username'] = name
    def play(self, days=0, i=3):
        """A game that ended this many days ago. i picks the made-up game. Returns its id."""
        g = copy.deepcopy(FIX[i % len(FIX)]); end = int(self.now() - days * DAY); n = f'made-up-{len(self.games)}'; g.update(uuid=n, end_time=end, time_control='600', url=f'https://www.chess.com/game/live/{5000 + len(self.games)}')
        tags = {'Date': time.strftime('%Y.%m.%d', time.gmtime(end)), 'EndDate': time.strftime('%Y.%m.%d', time.gmtime(end)), 'EndTime': time.strftime('%H:%M:%S', time.gmtime(end)), 'Link': f'https://www.chess.com/game/live/{n}'}
        g['pgn'] = ''.join(f'[{k} "{v}"]\n' for k, v in tags.items()) + re.sub(r'\[(Date|EndDate|EndTime|Link) "[^"]*"\]\n', '', g['pgn']); g['pgn'] = re.sub(r'((?:\[\w+ "[^"]*"\]\n)+)', lambda m: ''.join(sorted(m[1].splitlines(True), key=lambda t: not t.startswith('[Event '))), g['pgn'], count=1)
        if i % 4 == 1: g['accuracies'] = {'white': 81.4, 'black': 60.27}  # only games reviewed on Chess.com have these
        self.games.append(g); self.games.sort(key=lambda g: g['end_time']); return n
    month = staticmethod(lambda g: time.strftime('%Y/%m', time.gmtime(g['end_time'])))
    def months(self):
        """Every month from the first game on, empty ones too."""
        out, (y, m) = [], map(int, self.month(self.games[0]).split('/')) if self.games else (9999, 1)
        while f'{y}/{m:02}' <= time.strftime('%Y/%m', time.gmtime(self.now())): out.append(f'{y}/{m:02}'); y, m = (y, m + 1) if m < 12 else (y + 1, 1)
        return out
    def asked(self, minutes):
        """Someone asked for everything this many minutes ago, so all the copies are that old."""
        t = self.now() - minutes * 60; m = time.strftime('%Y/%m', time.gmtime(self.now()))
        for k in (m, m + '/pgn', 'live/600/0'): self.copies[k] = (t, t + KEPT, [g for g in self.games if g['end_time'] < t and (k[0] == 'l' or self.month(g) == m)])
    def answer(self, path):
        """What /games/<path> says: (type, body, headers), or None when there is no such address."""
        kind = re.fullmatch(r'(\d{4}/\d\d)(/pgn)?|live/(\d+)/(\d+)', path)
        if not kind: return None
        now = self.now(); made, until, games = self.copies.get(path, (0, 0, None))
        if now >= until:
            fresh = [g for g in self.games if (kind[1] is None or self.month(g) == kind[1])]
            made, games = (made, games) if fresh == games else (now, fresh); self.copies[path] = (made, now + KEPT, games)
        h = {'Cache-Control': 'public, max-age=5', 'Last-Modified': time.strftime('%A, %d-%b-%Y %H:%M:%S GMT+0000', time.gmtime(made)), 'Access-Control-Allow-Origin': '*'}  # the real one's own form
        if made == now or kind[3]: h['Expires'] = time.strftime('%a, %d %b %Y %H:%M:%S', time.gmtime(now + 5))  # only on a new copy, or wrong: the list for a time control always claims to be new
        return ('application/x-chess-pgn', '\n\n'.join(g['pgn'].strip() for g in reversed(games)), h) if kind[2] else ('application/json', json.dumps({'games': games}), h)


# ---- the app's font, answered locally: the same file Google sends to an iPhone, in one variable font
FONT = (ROOT / 'tests' / 'fixtures' / 'archivo.woff2').read_bytes()
FONT_CSS = "@font-face{font-family:Archivo;font-weight:400 800;font-stretch:75% 125%;font-display:swap;src:url(https://fonts.gstatic.com/archivo.woff2) format('woff2')}"

def font(route):
    css = 'googleapis' in route.request.url
    route.fulfill(content_type='text/css' if css else 'font/woff2', body=FONT_CSS if css else FONT, headers={'Access-Control-Allow-Origin': '*'})


# ---- the phone's clock: set to a fixed day, or moved on with Phone.later()
CLOCK = "{ const D = Date; window.__late = +(sessionStorage.late || 0); Date = class extends D { constructor(...a) { super(...(a.length ? a : [D.now() + %d + window.__late])); } static now() { return D.now() + %d + window.__late; } }; }"

# ---- what the phone looks like to the page
HOME_SCREEN = "Object.defineProperty(navigator, 'standalone', { get: () => true });"  # what iOS reports in a Home Screen app
SAFE_AREAS = ("addEventListener('DOMContentLoaded', () => { const s = document.createElement('style'); "
              f"s.textContent = ':root{{--sat:{SAT}px!important;--sab:{SAB}px!important}}'; document.head.append(s); }});")
# Safari on iPhone: no navigator.vibrate, a switch control, several touch points. js/feel.js then uses its tap trick.
IPHONE_TAPS = ("Object.defineProperty(navigator, 'maxTouchPoints', { get: () => 5 }); delete Navigator.prototype.vibrate;"
               "Object.defineProperty(HTMLInputElement.prototype, 'switch', { get() { return this.hasAttribute('switch'); }, set(v) {}, configurable: true });")
ANDROID_VIBRATE = "Object.defineProperty(Navigator.prototype, 'vibrate', { value: function (p) { (window.__vib ||= []).push(JSON.stringify(p)); return true; }, configurable: true });"
# Test hooks. js/feel.js notes the sounds played, haptic kinds and extra iPhone taps in them; js/fish.js asks the review
# engine for this share of the work, so a review takes a second here instead of half a minute.
WORK = 0.01
HOOKS = f"window.__feel = []; window.__buzz = []; window.__ticks = []; window.__vib = []; window.__work = {WORK};"
# The opening plays for a second and a half. Tests start without it, like the app after its reload for a new version.
NO_OPENING = "try { sessionStorage.opening = 'over'; } catch { }"
QUIET_ERRORS = ('ERR_', '404')  # the mock's 404s are expected


class Phone:
    """One page on the phone. app=False is the same phone in Safari's page area; haptics='iphone' or 'android'; opening=True plays the opening.
    reel=True plays the game before its review opens. news=True lets the tour of what's new come up after the start.
    today: the time its clock shows, like '2026-05-13T15:00:00' (UTC). chess: its Chess.com, a ChessCom."""
    def __init__(self, w=W, h=H, app=True, motion=True, haptics=None, mock=True, dpr=3, sw=False, opening=False, today=None, news=False, reel=False):
        off = calendar.timegm(time.strptime(today, '%Y-%m-%dT%H:%M:%S')) - time.time() if today else 0; self.late = 0; self.chess = ChessCom(lambda: time.time() + off + self.late)
        self.pw = sync_playwright().start(); self.br = launch(self.pw); self.hits = []; self.errors = []
        self.cx = self.br.new_context(viewport={'width': w, 'height': h}, device_scale_factor=dpr, is_mobile=True, has_touch=True,
                                      service_workers='allow' if sw else 'block', reduced_motion='no-preference' if motion else 'reduce')
        init = HOOKS + ('' if opening else NO_OPENING) + (HOME_SCREEN if app else '') + {'iphone': IPHONE_TAPS, 'android': ANDROID_VIBRATE}.get(haptics, '')
        self.cx.add_init_script(init); self.cx.add_init_script('try { ' + CLOCK % (off * 1000, off * 1000) + ' } catch { }')
        if not reel: self.cx.add_init_script('window.__noreel = true;')
        if not news: self.cx.add_init_script('window.__quiet = true;')
        if app: self.cx.add_init_script(SAFE_AREAS)
        self.cx.route(re.compile(r'^https://fonts\.(googleapis|gstatic)\.com/'), font)
        if mock: self.cx.route('https://api.chess.com/**', self._api); self.cx.route('https://images.chesscomfiles.com/**', lambda r: r.fulfill(path=str(ROOT / 'icons' / 'icon-192.png')))
        self.p = self.cx.new_page()
        self.p.on('pageerror', lambda e: self.errors.append('page: ' + str(e)[:400]))
        self.p.on('console', lambda m: m.type == 'error' and not any(q in m.text for q in QUIET_ERRORS) and self.errors.append(m.text[:400]))

    def _api(self, route):
        u = route.request.url; self.hits.append(u.replace(API, ''))
        ok = lambda body: route.fulfill(status=200, content_type='application/json', body=json.dumps(body))
        if u == API + '/games/archives': return ok({'archives': [API + '/games/' + k for k in self.chess.months()]})
        a = u.startswith(API + '/games/') and self.chess.answer(u[len(API) + 7:])
        if a: return route.fulfill(status=200, body=a[1], headers={**a[2], 'Content-Type': a[0]})
        if u == API: return ok({'username': USER, 'avatar': 'https://images.chesscomfiles.com/uploads/v1/user/1.png'})
        if u == API + '/stats': return ok({'chess_rapid': {'last': {'rating': 441}, 'best': {'rating': 591}}})
        route.fulfill(status=404, body='{}')

    # -- time
    def later(self, minutes, away=True):
        """This many minutes go by. away: with another app in front, then back to this one."""
        turn = "h => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => h }); document.dispatchEvent(new Event('visibilitychange')); }"
        if away: self.js(turn, True)
        self.late += minutes * 60; self.js("ms => { window.__late += ms; sessionStorage.late = window.__late; }", minutes * 60e3)
        if away: self.js(turn, False)

    # -- navigation and reading
    def go(self, hash='', wait=1200):
        self.p.goto(URL + ('#' + hash if hash else '')); self.p.wait_for_timeout(wait); return self
    def js(self, code, arg=None): return self.p.evaluate(code, arg)
    def wait(self, ms): self.p.wait_for_timeout(ms)
    def text(self, sel): return self.p.inner_text(sel) if self.p.locator(sel).count() else ''
    def ask(self): return self.text('#ask')
    def reviewed(self, wait=900):
        """Wait until a game in the list is reviewed, open it, and go on to its first move."""
        k = self.until("() => 1 + [...document.querySelectorAll('#cclist .row')].findIndex(r => /accuracy/.test(r.querySelector('small').textContent))", 40000, 250)
        self.tap_el(self.p.locator('#cclist .row').nth(k - 1), wait); self.tap_el(self.p.locator('#review button', has_text='Start review'), wait)
    def shot(self, name, full=False): self.p.screenshot(path=str(OUT / f'{name}.png'), full_page=full)
    def until(self, code, timeout=15000, step=200):
        """Poll a page expression until it's truthy; returns its last value."""
        end = time.time() + timeout / 1000; v = None
        while time.time() < end:
            v = self.p.evaluate(code)
            if v: return v
            self.p.wait_for_timeout(step)
        return v
    def set_user(self, name=USER):
        self.go(wait=800); self.js("n => import('./js/store.js').then(m => m.store.pref('user', n))", name); self.wait(400)

    # -- the board
    def sq(self, n):
        """Center of a square in page coordinates, whichever way the board faces."""
        return self.js("""n => import('./js/stage.js').then(m => { const b = m.stage.board, q = b.root.getBoundingClientRect(), c = q.width / 8,
            s = ((+n[1] - 1) << 4) | (n.charCodeAt(0) - 97), [x, y] = b.xy(s); return [q.left + (x + .5) * c, q.top + (y + .5) * c]; })""", n)
    def tap(self, x, y, wait=170): self.p.touchscreen.tap(x, y); self.wait(wait)
    def tap_el(self, loc, wait=250):
        loc.scroll_into_view_if_needed()  # what then lies under the tab bar is scrolled up first, as a person would
        loc.evaluate("e => { const n = document.querySelector('nav'), t = n && n.getBoundingClientRect().top, r = e.getBoundingClientRect(); if (n && !n.contains(e) && !e.closest('dialog') && innerWidth < 860 && r.y + r.height / 2 > t) e.scrollIntoView({ block: 'center', behavior: 'instant' }); }")
        b = loc.bounding_box(); self.tap(b['x'] + b['width'] / 2, b['y'] + b['height'] / 2, wait)
    def move(self, a, b):
        """Play a move the way a finger does on the phone: tap the piece, tap the square."""
        self.tap(*self.sq(a)); self.tap(*self.sq(b))
    def choose(self, id, value):
        """Opens one of the app's menus and chooses from it."""
        self.p.locator('#' + id).click(); self.p.locator(f'.menu [data-v="{value}"]').click(); self.p.wait_for_selector('.menu', state='detached')
    def chosen(self, id): return self.js("i => document.getElementById(i).value", id)
    def drag(self, a, b, steps=10):
        (x0, y0), (x1, y1) = self.sq(a), self.sq(b); m = self.p.mouse; m.move(x0, y0); m.down()
        for k in range(1, steps + 1): m.move(x0 + (x1 - x0) * k / steps, y0 + (y1 - y0) * k / steps); self.wait(16)
        m.up()
    def piece_on(self, n, cls=None):
        return self.js("""([n, c]) => import('./js/stage.js').then(m => [...m.stage.board.map.values()].some(e => e.sq === (((+n[1] - 1) << 4) | (n.charCodeAt(0) - 97)) && (!c || e.classList.contains(c))))""", [n, cls])
    def legal(self):
        """Every legal non-promotion move for the side you play, as [from, to] square names."""
        return self.js("""() => Promise.all([import('./js/stage.js'), import('./js/core.js')]).then(([m, k]) => { const b = m.stage.board, N = s => 'abcdefgh'[s & 7] + ((s >> 4) + 1), out = [];
            for (let s = 0; s < 128; s++) { if (s & 0x88 || !b.mine(s)) continue; for (const x of b.b.legal(s)) if (!k.mPro(x)) out.push([N(s), N(k.mTo(x))]); } return out; })""")

    # -- set up positions
    def force(self, rep, wait=900):
        """Show one Train position: its id from data/*.json, or a whole position as a dict."""
        self.js("""r => Promise.all([import('./js/train.js'), ...['free', 'safe', 'hang', 'force', 'plan'].map(n => fetch('data/' + n + '.json').then(x => x.json()))]).then(([m, ...D]) => {
            const e = typeof r === 'string' ? D.flat().find(x => x.id === r) : r; if (m.train.cur) m.train.cur.leave();
            m.train.cur = new m.Rep(e, { done: v => m.train.next(v) }); m.train.cur.start(); })""", rep); self.wait(wait)
    def play_from(self, fen):
        """Start a Play game from a position, you as White, the hang guard off."""
        self.js("""fen => Promise.all([import('./js/play.js'), import('./js/store.js')]).then(([m, s]) => { s.store.pref('guard', false);
            const g = JSON.parse(JSON.stringify(s.store.doc('app', 'game'))); Object.assign(g, { start: fen, mv: [], me: 0, over: '', won: false, set: 'london' }); m.play.save(g); m.play.resume(); })""", fen)
        self.wait(900); self.reset_hooks()
    def start_play(self):
        self.go('play'); self.p.locator('#play button.main.wide', has_text='Start').click(); self.wait(1000)
    def reset_hooks(self): self.js("() => { window.__feel.length = 0; window.__buzz.length = 0; window.__ticks.length = 0; window.__vib = []; }")
    def hooks(self): return self.js("() => ({ sounds: window.__feel.slice(), buzz: window.__buzz.slice(), ticks: window.__ticks.length, vib: window.__vib.slice() })")

    def close(self):
        try: self.br.close()
        finally: self.pw.stop()
