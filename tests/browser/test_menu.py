"""The app's own menu (js/menu.js), on the picker in Train: it opens under its button, shows what is chosen, closes with a tap beside it, and
never lets a tap through to the board. No menu of the iPhone is left anywhere in the app."""
import sys; from pathlib import Path; sys.path[:0] = [str(Path(__file__).resolve().parent.parent), str(Path(__file__).resolve().parent)]
import test_screens as T; from harness import *

ROOT = Path(__file__).resolve().parents[2]; src = ''.join(f.read_text() for f in [ROOT / 'index.html', *(ROOT / 'js').glob('*.js')])
check("h('select'" not in src and '<select' not in src and "type: 'date'" not in src, 'no menu or calendar of the iPhone is left in the app', None)
for motion in (True, False):
    ph = Phone(haptics='iphone', today=T.TODAY, motion=motion); p = ph.p; ph.go('train', 1500); say = 'with motion' if motion else 'with Reduce Motion'
    ph.js("() => import('./js/store.js').then(({ store }) => { for (let i = 0; i < 417; i++) store.S.srs['x' + i] = { n: 0, due: 0, t: 'safe' }; store.pref('x', 1); })"); ph.wait(200)
    b = p.locator('#filter'); at = b.bounding_box(); ph.tap_el(b, 400); m = p.locator('.menu').bounding_box()
    check(m and m['y'] >= at['y'] + at['height'] and m['x'] >= 10 and m['x'] + m['width'] <= 430 and abs(m['x'] + m['width'] - at['x'] - at['width']) < 2, f'{say}: the menu opens right under its button', [at, m]); ph.shot(f'menu_{motion}')
    rows = ph.js("() => [...document.querySelectorAll('.menu button')].map(b => [b.dataset.v, b.textContent, b.getAttribute('aria-selected'), Math.round(b.getBoundingClientRect().height)])")
    check([r[0] for r in rows] == ['day', 'mix', 'safe', 'free', 'force', 'plan', 'fork', 'mine', 'rival', 'sprint'] and [r[0] for r in rows if r[2] == 'true'] == ['day'] and rows[7][1] == 'Mistakes417' and all(r[3] >= 44 for r in rows), 'every choice is there, the current one is marked, and a finger fits', rows)
    f = ph.js("() => getComputedStyle(document.querySelector('.menu button')).fontFamily"); check('Archivo' in f, 'in the font of the app', f)
    was = ph.js("() => import('./js/train.js').then(m => m.train.cur.rep.id)"); ph.tap(60, 500, 400); check(not p.locator('.menu').count() and ph.chosen('filter') == 'day' and not p.locator('#board .sel').count(), 'a tap beside it closes it and does nothing else', ph.chosen('filter'))
    ph.tap_el(b, 400); ph.tap_el(p.locator('.menu [data-v=day]'), 400); check(ph.js("() => import('./js/train.js').then(m => m.train.cur.rep.id)") == was, 'choosing what was chosen already changes nothing', None)
    ph.tap_el(b, 400); ph.tap_el(p.locator('.menu [data-v=force]'), 700); check(ph.chosen('filter') == 'force' and ph.text('#filter .now') == 'Force?' and ph.js("() => import('./js/train.js').then(m => m.train.cur.rep.t)") == 'force', 'choosing another one goes there', ph.chosen('filter'))
    ph.js("() => { document.body.style.minHeight = '2000px'; }"); ph.tap_el(b, 400); ph.js("() => scrollTo(0, 30)"); ph.wait(200); at, m = b.bounding_box(), p.locator('.menu').bounding_box()
    check(m and abs(m['y'] - at['y'] - at['height'] - 6) < 2, 'when the page scrolls it stays at its button', [at, m]); ph.tap(60, 700, 400); ph.js("() => scrollTo(0, 0)")
    ph.tap_el(b, 400); p.keyboard.press('ArrowDown'); p.keyboard.press('Enter'); ph.wait(500); check(ph.chosen('filter') == 'plan', 'the arrow keys work too', ph.chosen('filter')); 
    # the calendar: the goal's date in Climb
    ph.js("() => import('./js/store.js').then(({ store }) => { store.pref('by', '2026-08-31'); store.S.srs = {}; })"); ph.tap_el(p.locator('nav a[href="#climb"]'), 900); b = p.locator('#by'); b.evaluate("e => e.scrollIntoView({ block: 'center' })"); ph.wait(200); ph.tap_el(b, 450); by = lambda: ph.js("() => import('./js/store.js').then(m => m.store.S.prefs.by)")
    at, m, nav = b.bounding_box(), p.locator('.cal').bounding_box(), p.locator('nav').bounding_box(); gap = m['y'] - at['y'] - at['height'] if m['y'] > at['y'] else at['y'] - m['y'] - m['height']
    check(4 < gap < 8 and m['y'] >= 0 and m['y'] + m['height'] <= nav['y'] and m['x'] >= 10 and m['x'] + m['width'] <= 430, f'{say}: the calendar opens at its button, all of it in sight', [at, m, nav['y']]); ph.shot(f'calendar_{motion}')
    sel = lambda: ph.js("() => [document.querySelector('.cal .month b').textContent, [...document.querySelectorAll('.cal .day[aria-pressed=true]')].filter(e => !e.style.visibility).map(e => e.dataset.v), getComputedStyle(document.querySelector('.cal .day')).fontFamily.includes('Archivo'), document.querySelector('.cal').offsetHeight]")
    a = sel(); check(a[:3] == ['August 2026', ['2026-08-31'], True], 'it shows the month of the goal and marks the day', a); fwd = p.locator('.cal [aria-label="Next month"]'); back = p.locator('.cal [aria-label="Month before"]'); spot = fwd.bounding_box()
    for _ in range(5): ph.tap_el(fwd, 60)
    z = sel(); check(z[0] == 'January 2027' and z[3] == a[3] and fwd.bounding_box() == spot, 'the arrows stay under the finger from month to month, and over the new year', z)
    for _ in range(8): ph.tap_el(back, 60)
    off = ph.js("() => [...document.querySelectorAll('.cal .day')].filter(e => !e.style.visibility && e.disabled).length"); check(sel()[0] == 'May 2026' and back.is_disabled() and off == int(T.TODAY[8:10]) - 1, 'the past can\'t be chosen', [sel(), off])
    ph.tap(m['x'] + m['width'] / 2, m['y'] + 4, 300); check(p.locator('.cal').count() == 1, 'a tap on its edge leaves it open', None); ph.tap(8, 90, 400); check(not p.locator('.cal').count() and by() == '2026-08-31', 'a tap beside it closes it and changes nothing', by())
    ph.tap_el(b, 400); ph.tap_el(fwd, 100); ph.tap_el(p.locator('.cal .day[data-v="2026-09-15"]'), 500); check(by() == '2026-09-15' and ph.text('#by .now') == 'Sep 15, 2026' and not p.locator('.cal').count(), 'a tap on a day sets the goal', [by(), ph.text('#by')])
    ph.tap_el(p.locator('nav a[href="#train"]'), 900); ph.choose('filter', 'fork'); ph.wait(1500); ids = ph.js("() => Promise.all([import('./js/train.js'), import('./js/deal.js')]).then(([{ train }, { knightFork }]) => knightFork(train.cur.rep))")
    check(ids and ph.chosen('filter') == 'fork' and 'two pieces at once' in ph.text('#panel'), 'Knight forks deals knight forks, and says what to look for', [ids, ph.text('#panel')])
    check(not ph.errors, 'no errors on the page', ph.errors); ph.close()
done()
