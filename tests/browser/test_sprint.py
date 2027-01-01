"""The sprint in Train: three minutes, three misses. The clock stops when the app is left, the best is kept, and nothing else changes: no level,
no mistake, no day in a row. The ones you missed can be looked at afterwards."""
import sys; from pathlib import Path; sys.path[:0] = [str(Path(__file__).resolve().parent.parent), str(Path(__file__).resolve().parent)]
import test_screens as T; from harness import *

ph = Phone(haptics='iphone', today=T.TODAY); p = ph.p; ph.go('train', 1500)
C = lambda code: ph.js("() => Promise.all([import('./js/train.js'), import('./js/store.js')]).then(([{ train: { sprint: s } }, { store }]) => (%s))" % code)
live = lambda: ph.until("() => import('./js/train.js').then(({ train: { sprint: s } }) => s.state === 'run' && document.querySelector('#board').classList.contains('live'))", 8000, 30)
tap = lambda t, w=300: ph.tap_el(p.locator('#panel button', has_text=t), w)
SAVED = "JSON.stringify([store.S.lv, store.S.hist, store.S.srs, store.S.reps, store.S.sets, store.S.seen, store.S.prefs.streak || 0])"
def solve():
    live(); n = C('s.n')
    while C('s.n') == n:
        live(); u = C("s.r.sol ? s.r.sol.split(' ')[s.step] : s.r.best"); ph.move(u[:2], u[2:4])
        if len(u) > 4: ph.wait(150); p.locator('.promo button').first.click()
        ph.wait(330)
def miss():
    live(); u = C("import('./js/deal.js').then(({ right }) => import('./js/core.js').then(k => { const m = s.b.legal().find(m => !k.mPro(m) && !right(s.r, s.b, m, s.step)); return k.uci(m); }))"); ph.move(u[:2], u[2:4]); ph.wait(200)

was = C(SAVED); ph.choose('filter', 'sprint'); ph.wait(300)
check('Three misses end it' in ph.text('#panel') and '3:00' in ph.text('#walk') and '0 solved' in ph.text('#walk'), 'it says how it works first', [ph.text('#panel'), ph.text('#walk')])
ph.wait(1100); check('3:00' in ph.text('#walk'), 'the clock waits for you', ph.text('#walk')); top = ph.js("() => document.querySelector('#board').getBoundingClientRect().top + scrollY"); ph.shot('sprint_intro')
tap('Start the clock'); solve(); solve(); live(); check('2 solved' in ph.text('#walk') and C('s.left') < 180e3 - 500, 'right answers count and the clock runs', ph.text('#walk')); ph.shot('sprint_run')
check(ph.js("() => document.querySelector('#board').getBoundingClientRect().top + scrollY") == top, 'the board stays where it is', None)
miss(); ph.wait(700); check('The move was' in ph.ask() and ph.js("() => document.querySelectorAll('.sprint .gone').length") == 1, 'a miss shows the move and costs one of three', ph.ask()); live()
# another app, another tab
id = C('s.r.id'); ph.later(5); ph.wait(300); left = C('s.left'); check('Paused' in ph.ask() and C('s.state') == 'paused', 'another app in front: the clock stops', ph.ask()); ph.wait(600); check(C('s.left') == left, 'and stays stopped', None); ph.shot('sprint_paused')
tap('Keep going'); live(); check(C('s.r.id') != id and C('s.n') == 2, 'you go on with another position', None)
ph.tap_el(p.locator('nav a[href="#climb"]'), 500); ph.wait(300); left = C('s.left'); ph.tap_el(p.locator('nav a[href="#train"]'), 800); check(C('s.left') == left and '2 solved so far' in ph.text('#panel') and ph.chosen('filter') == 'sprint', 'a look at another tab stops it too', ph.text('#panel'))
tap('Keep going'); miss(); ph.wait(1200); miss(); ph.until("() => import('./js/train.js').then(({ train: { sprint: s } }) => s.state === 'over')", 5000, 50); ph.wait(300)
check('Three misses' in ph.ask() and '2 solved' in ph.text('#panel h2') and 'number to beat' in ph.text('#panel') and C('store.S.prefs.sprint') == {'best': 2, 'last': 2, 'n': 1}, 'the third miss ends it, and the best is kept', [ph.ask(), ph.text('#panel'), C('store.S.prefs.sprint')]); ph.shot('sprint_over')
# the misses, without a clock
tap('See the 3 misses', 1500); check('Miss 1 of 3' in ph.ask() and 'Skip' not in ph.text('#panel'), 'the misses can be looked at', ph.ask())
for k in range(3): ph.until("() => document.querySelector('#board').classList.contains('live')", 6000, 40); tap('Hint'); tap('Show me', 500); check('comes back' not in ph.text('#panel'), f'miss {k + 1} doesn\'t promise to come back', ph.text('#panel')) if k == 0 else None; tap('Next position', 900)
check('2 solved' in ph.text('#panel h2') and C('s.state') == 'over', 'then the result is back', ph.text('#panel'))
# time
tap('Go again'); solve(); C('(s.left = 300, 1)'); ph.wait(700); check('Time’s up' in ph.ask() and '1 solved' in ph.text('#panel h2') and 'Your best is 2' in ph.text('#panel'), 'the clock ends it, in the middle of a position', [ph.ask(), ph.text('#panel')])
m = C("(k => k)(s.b.legal().length)"); check(not ph.js("() => document.querySelector('#board').classList.contains('live')"), 'and the board is closed', m)
tap('Go again'); [solve() for _ in range(3)]; tap('End sprint'); check('A new best. The old one was 2.' in ph.text('#panel'), 'more than your best is a new best', ph.text('#panel'))
check(C(SAVED) == was, 'nothing else changed: no level, no mistakes, no days in a row', None)
ph.choose('filter', 'mix'); ph.wait(900); check(not C('!!s') and p.locator('#walk .walker').count() == 1 and 'Skip' in ph.text('#panel'), 'choosing something else puts the set back', ph.text('#panel'))
check(not ph.errors, 'no errors on the page', ph.errors); ph.close(); done()
