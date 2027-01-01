"""The app's own menu (js/menu.js), on the picker in Train: it opens under its button, shows what is chosen, closes with a tap beside it, and
never lets a tap through to the board. No menu of the iPhone is left anywhere in the app."""
import sys; from pathlib import Path; sys.path[:0] = [str(Path(__file__).resolve().parent.parent), str(Path(__file__).resolve().parent)]
import test_screens as T; from harness import *

ROOT = Path(__file__).resolve().parents[2]; src = ''.join(f.read_text() for f in [ROOT / 'index.html', *(ROOT / 'js').glob('*.js')])
check("h('select'" not in src and '<select' not in src, 'no menu of the iPhone is left in the app', None)
for motion in (True, False):
    ph = Phone(haptics='iphone', today=T.TODAY, motion=motion); p = ph.p; ph.go('train', 1500); say = 'with motion' if motion else 'with Reduce Motion'
    ph.js("() => import('./js/store.js').then(({ store }) => { for (let i = 0; i < 417; i++) store.S.srs['x' + i] = { n: 0, due: 0, t: 'safe' }; store.pref('x', 1); })"); ph.wait(200)
    b = p.locator('#filter'); at = b.bounding_box(); ph.tap_el(b, 400); m = p.locator('.menu').bounding_box()
    check(m and m['y'] >= at['y'] + at['height'] and m['x'] >= 10 and m['x'] + m['width'] <= 430 and abs(m['x'] + m['width'] - at['x'] - at['width']) < 2, f'{say}: the menu opens right under its button', [at, m]); ph.shot(f'menu_{motion}')
    rows = ph.js("() => [...document.querySelectorAll('.menu button')].map(b => [b.dataset.v, b.textContent, b.getAttribute('aria-selected'), Math.round(b.getBoundingClientRect().height)])")
    check([r[0] for r in rows] == ['day', 'mix', 'safe', 'free', 'force', 'plan', 'mine'] and [r[0] for r in rows if r[2] == 'true'] == ['day'] and rows[6][1] == 'Mistakes417' and all(r[3] >= 44 for r in rows), 'every choice is there, the current one is marked, and a finger fits', rows)
    f = ph.js("() => getComputedStyle(document.querySelector('.menu button')).fontFamily"); check('Archivo' in f, 'in the font of the app', f)
    was = ph.js("() => import('./js/train.js').then(m => m.train.cur.rep.id)"); ph.tap(60, 500, 400); check(not p.locator('.menu').count() and ph.chosen('filter') == 'day' and not p.locator('#board .sel').count(), 'a tap beside it closes it and does nothing else', ph.chosen('filter'))
    ph.tap_el(b, 400); ph.tap_el(p.locator('.menu [data-v=day]'), 400); check(ph.js("() => import('./js/train.js').then(m => m.train.cur.rep.id)") == was, 'choosing what was chosen already changes nothing', None)
    ph.tap_el(b, 400); ph.tap_el(p.locator('.menu [data-v=force]'), 700); check(ph.chosen('filter') == 'force' and ph.text('#filter .now') == 'Force?' and ph.js("() => import('./js/train.js').then(m => m.train.cur.rep.t)") == 'force', 'choosing another one goes there', ph.chosen('filter'))
    ph.js("() => { document.body.style.minHeight = '2000px'; }"); ph.tap_el(b, 400); ph.js("() => scrollTo(0, 30)"); ph.wait(200); at, m = b.bounding_box(), p.locator('.menu').bounding_box()
    check(m and abs(m['y'] - at['y'] - at['height'] - 6) < 2, 'when the page scrolls it stays at its button', [at, m]); ph.tap(60, 700, 400); ph.js("() => scrollTo(0, 0)")
    ph.tap_el(b, 400); p.keyboard.press('ArrowDown'); p.keyboard.press('Enter'); ph.wait(500); check(ph.chosen('filter') == 'plan', 'the arrow keys work too', ph.chosen('filter')); check(not ph.errors, 'no errors on the page', ph.errors); ph.close()
done()
