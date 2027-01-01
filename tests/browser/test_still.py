"""Nothing jumps when you tap something. On every screen, on a new phone and on a used one, this taps every button, switch and picker once,
at the speed of a finger, and looks at every frame that follows (tests/still.js). Two things a person sees as a glitch fail it: something that
moves away or disappears for a moment and is back, and a switch or picker that is replaced by a copy of itself, which cuts its slide short.
Each tab gets phones of its own, side by side.

  python3 tests/browser/test_still.py               every tab
  python3 tests/browser/test_still.py climb plans   only these
"""
import sys; from pathlib import Path; sys.path[:0] = [str(Path(__file__).resolve().parent.parent), str(Path(__file__).resolve().parent)]
import harness, test_screens as T; from harness import *

SETTLE = 520  # ms a tap gets: the longest animation is a sheet sliding up
# A phone in use: a Chess.com name, seven reviewed games, ratings typed by hand, training done, a game in Plans under way
USED = """async me => { const { store } = await import('./js/store.js'); store.pref('user', me); for (const [d, r] of [['2026-05-01', 470], ['2026-05-06', 486]]) store.put('ratings', d, { d, t: Date.parse(d + 'T12:00'), r });
  for (let i = 0; i < 24; i++) ['safe', 'free', 'force', 'plan'].forEach((t, k) => store.act({ k: 'rep', id: 'made' + i, t, r: 1800, ok: k > 1 ? 1 : i % 3 ? 0 : 1 })); }"""


class Finger(T.Walk):
    """The phone, plus every(): taps everything there is on a screen."""
    def __init__(self, tab, used):
        super().__init__(tab, motion=True, haptics='iphone'); self.used = used; self.cx.add_init_script(path=str(ROOT / 'tests' / 'still.js')); self.go('train', 0); self.until("() => !!document.querySelector('#filter')", 8000, 30)
        if used:
            self.js(T.REVIEWS, [[g['pgn'] for g in harness.FIX], T.ME]); self.js(USED, T.ME); self.wait(400); self.saved = self.js("() => localStorage.climb800")
            self.cx.add_init_script(f'try {{ localStorage.climb800 = {json.dumps(self.saved)}; }} catch {{ }}')  # every load starts from the same phone
        else: self.cx.add_init_script('try { localStorage.clear(); } catch { }')

    def open(self, tab, ready):
        self.p.goto('about:blank'); self.go(tab, 0); self.until(f'() => !document.getElementById("splash") && {ready}', 9000, 30); self.settled()
    def settled(self):
        """Waits until the same controls have been there for a third of a second."""
        was, since, end = None, time.time(), time.time() + 6
        while time.time() < end and time.time() - since < .33:
            now = self.here(); since, was = (since, was) if now == was else (time.time(), now); self.wait(50)
    def here(self): return [c[0] for c in self.js('() => still.controls()')]
    def tap_on(self, path, kind):
        """Uses one control like a finger does. Returns what looked wrong."""
        for _ in range(4):  # a review landing in the background can redraw the list before the finger is down: a finger then hits the new one
            e = self.p.evaluate_handle('p => still.find(p)', path).as_element()
            if not e: self.wait(250); continue
            self.p.evaluate("e => e.scrollIntoViewIfNeeded()", e); self.wait(60); b = e.bounding_box()
            if b: break
        else: return ['is gone before it is tapped']
        self.p.evaluate('e => { still.start(e); }', e)
        if kind == 'number': e.fill('900'); self.p.keyboard.press('Tab')
        elif kind in ('text', 'textarea'): self.p.evaluate('e => e.focus()', e)
        else: self.p.touchscreen.tap(b['x'] + b['width'] / 2, b['y'] + min(b['height'] / 2, 40))
        self.wait(SETTLE); return self.p.evaluate('() => still.stop().bad')
    def every(self, name, there):
        """there() gets to the screen. After a tap that leads somewhere else it is called again."""
        there(); todo = self.js('() => still.controls()'); here, bad = [c[0] for c in todo], []; t0 = time.time()
        for path, what, kind in todo:
            try: bad += [f'tap on "{what}": {x}' for x in self.tap_on(path, kind)]
            except Exception as e: bad.append(f'"{what}" could not be tapped: ' + ' '.join(str(e).split())[:160])
            if self.js("() => { const d = document.querySelector('dialog[open]'); if (d && d.matches('.menu')) d.click(); else if (d) d.querySelector('button').click(); return !!d; }"): self.wait(330)  # an explanation slid up: close it
            if self.here() != here: there()
        print(f'      {self.name}, {name}: {len(todo)} taps in {time.time() - t0:.0f} s', flush=True)
        check(not bad and todo, f'{self.name.capitalize()}, {name}: nothing jumps, whichever of the {len(todo)} controls you tap', bad[:8] + ([f'and {len(bad) - 8} more'] if len(bad) > 8 else []))
        check(not self.errors, f'{self.name.capitalize()}, {name}: no errors on the page', self.errors[:4]); self.errors.clear()


LIVE = "document.querySelector('#board').classList.contains('live')"
def train(w):
    start = lambda: w.open('train', LIVE); w.every('a new position', start)
    def menu(): start(); w.p.locator('#filter').click(); w.wait(400)
    w.every('the menu', menu)
    if w.used:
        def answered(): start(); w.force('l0HYYW', 0); w.ready(); [(w.play(u), w.wait(1300)) for u in ('d1d5', 'd5a8')]; w.until("() => !!document.querySelector('#panel .acts .main')", 5000, 50); w.wait(700)
        w.every('after the answer', answered)
        JUDGED = "() => import('./js/train.js').then(({ train: { cur: c } }) => !!(c.tries && c.tries.off && c.tries.off.cl[c.tries.off.at]))"
        def tried(): answered(); w.js("() => import('./js/train.js').then(({ train: { cur: c } }) => { c.story.go(0); })"); w.wait(300); w.move('d1', 'd2'); w.until(JUDGED, 15000, 50); w.wait(600)
        w.every('a try after the answer', tried)
        def wrong(): start(); w.force('f65ib6o2c29', 0); w.ready(); w.play('f5f7'); w.until("() => document.querySelectorAll('#panel .acts button').length > 1", 6000, 50); w.wait(700)
        w.every('after a wrong answer', wrong)
def sprint(w):
    pick = lambda v: w.js("v => import('./js/train.js').then(({ train: t }) => t.choose(v))", v)
    def intro(): w.open('train', LIVE); pick('sprint'); w.until("() => /Start the clock/.test(document.querySelector('#panel').textContent)", 5000, 50); w.wait(400)
    w.every('before it starts', intro)
    def over(): intro(); w.js("() => import('./js/train.js').then(({ train: { sprint: s } }) => { s.lost = s.bank.force.slice(0, 2); s.n = 3; s.end('Three misses.'); })"); w.wait(2600)
    if w.used: w.every('the result', over)
def plans(w):
    home = lambda: w.open('plans', "!!document.querySelector('#plans .row')"); w.every('the openings', home)
    if w.used:
        def game(): home(); w.p.locator('#plans .row').first.click(); w.ready(); w.wait(500)
        w.every('a game to play along', game)
        def told(): game(); w.press('Show the move'); w.wait(900)
        w.every('the move they played', told)
def play(w):
    home = lambda: w.open('play', "!!document.querySelector('#play .door')"); w.every('the two doors', home)
    if w.used:
        w.every('a rated game', lambda: (home(), w.press('Yes, play rated'), w.wait(300)))
        def game(): home(); w.p.locator('#play button.main.wide', has_text='Start').click(); w.ready(); w.wait(500)
        w.every('a game', game); w.every('ending it', lambda: (game(), w.press('End game'), w.wait(400)))
def review(w):
    home = lambda: w.open('review', "!!document.querySelector('#rsum section')" + (" && !!document.querySelector('#cclist .row')" if w.used else '')); w.every('the list', home)
    if w.used:
        w.every('a rival to choose', lambda: (home(), w.p.locator('#rival').click(), w.until("() => !!document.querySelector('#rname')", 3000, 50), w.wait(500)))
        def summary(): home(); w.p.locator('#review .row', has_text='%').first.click(); w.until("() => !!document.querySelector('#review.sum .graph')", 6000, 50); w.wait(600)
        w.every('the summary', summary)
        def moves(): summary(); w.press('Start review'); w.until("() => !!document.querySelector('#panel .graph')", 5000, 50); w.wait(300); w.js("() => import('./js/review.js').then(m => m.review.game.go(12))"); w.wait(500)
        w.every('move by move', moves)
        def tried(): moves(); w.js("() => import('./js/review.js').then(({ review: { game: g } }) => { const b = g.g.fen[12]; return import('./js/core.js').then(({ Board, uci }) => { const x = new Board(b); g.onMove(x.legal().find(m => uci(m) !== uci(g.g.mo[12]))); }); })"); w.until("() => import('./js/review.js').then(({ review: { game: g } }) => !!g.off.cl[12])", 9000, 50); w.wait(500)
        w.every('a move you try', tried)
def climb(w):
    page = lambda: w.open('climb', "!!document.querySelector('#climb .set')" + (" && /Updated/.test(document.querySelector('#climb').textContent)" if w.used else '')); w.every('its settings and numbers', page)
    if not w.used: return
    w.every("what's new", lambda: (page(), w.js("() => import('./js/news.js').then(m => m.news.open())"), w.wait(600)))
    # A tap on a switch leaves the rest of the page alone, and a redraw with nothing new does too. Only "Updated just now" may turn into "Updated 1 min ago".
    page(); w.wait(900); w.js("() => { window.touched = 0; new MutationObserver(L => { touched += L.filter(m => [...m.addedNodes, ...m.removedNodes].some(n => !/^Updated [^.]*\\.$/.test(n.textContent))).length; }).observe(document.querySelector('#climb'), { childList: true, subtree: true }); }")
    for i in ('snd', 'hap', 'guard'): w.tap_el(w.p.locator('#' + i), 200)
    check(w.js("() => touched") == 0 and w.js("() => import('./js/store.js').then(({ store: { S: { prefs: P } } }) => [P.sound, P.haptics, P.guard])") == [False, False, False], 'Climb: three switches saved, and nothing else on the page was touched', w.js('() => touched'))
    # Something new loads further up while you are in the settings, with the numbers open and a question about a backup waiting.
    w.unfold('See or fix'); w.wait(500); w.p.locator('.backup input[type=file]').set_input_files({'name': 'b.json', 'mimeType': 'application/json', 'buffer': w.js("() => import('./js/store.js').then(({ store }) => JSON.stringify(store.backup()))").encode()}); w.wait(200)
    w.js("() => { document.querySelector('#snd').scrollIntoView({ block: 'center' }); window.K = ['#snd', '#climb .av', '#bmsg button'].map(s => document.querySelector(s)); window.at = K[0].getBoundingClientRect().top; still.start(K[0]); }")
    w.keep("store.put('ratings', 'new', { d: '2026-05-05', t: 1777982400000, r: 484 }); store.pref('goal', 2100)"); w.wait(300); bad = w.js('() => still.stop().bad')
    check(w.p.locator('.wide-chart tr', has_text='484').count() == 1 and w.p.locator('#climb h1', has_text='102 points to go').count() == 1, 'Climb: a new rating and a new goal show at once', w.text('#climb h1'))
    check(w.js("() => K.every(e => e.isConnected) && document.querySelector('.wide-chart details').open && Math.abs(K[0].getBoundingClientRect().top - at) < 2") and not bad, 'Climb: they push nothing away. The switch, the picture, the open list and the question stay where they are', [w.js('() => [K.map(e => e.isConnected), K[0].getBoundingClientRect().top - at]'), bad])
    # The page follows a new day at once.
    w.js("() => { document.querySelector('#by').click(); for (let i = 0; i < 20 && !/August 2026/.test(document.querySelector('.cal .month b').textContent); i++) document.querySelector('.cal .month .nav').click(); document.querySelector('.cal .day[data-v=\"2026-08-20\"]').click(); }"); w.wait(100)
    check('by Aug 20' in w.text('#climb .lead'), 'Climb: a new day for the goal shows at once, and the page doesn\'t start over', w.text('#climb .lead'))


TABS = {f.__name__: f for f in (train, sprint, plans, play, review, climb)}
def go(tab, used):
    w = None; t0 = time.time()
    try: w = Finger(tab + (', used' if used else ', new'), used); TABS[tab](w)
    except Exception as e: check(False, f'{tab.capitalize()}: got through it', ' '.join(str(e).split())[:400])
    finally:
        if w: w.close()
        print(f'{tab}, {"used" if used else "new"}: {time.time() - t0:.0f} s', flush=True)

if __name__ == '__main__':
    each = [threading.Thread(target=go, args=(t, u)) for u in (True, False) for t in ([a for a in sys.argv[1:] if a in TABS] or TABS)]
    for t in each: t.start()
    for t in each: t.join()
    done()
