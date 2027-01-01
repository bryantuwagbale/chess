"""The tour of what's new: it comes up once after an update, over the first screen, one page per change. Closing it in any way is enough, and it
stays in Climb under Settings. Someone who has just started doesn't get it."""
import sys; from pathlib import Path; sys.path[:0] = [str(Path(__file__).resolve().parent.parent), str(Path(__file__).resolve().parent)]
from harness import *

ph = Phone(haptics='iphone', news=True, opening=True); p = ph.p; ph.go('', 4000); up = lambda: p.locator('#news').count() == 1
seen = lambda: ph.js("() => import('./js/store.js').then(m => m.store.S.prefs.news)"); TITLES = ph.js("() => import('./js/news.js').then(m => m.NEWS.map(x => x.t))"); N = len(TITLES); SPRINT = TITLES.index('Three-minute sprint')
check(not up() and seen() == N, 'someone who has just started gets no tour', seen())
ph.js("() => import('./js/store.js').then(({ store }) => { store.act({ k: 'rep', id: 'made', t: 'safe', r: 600, ok: 1 }); store.pref('news', undefined); })"); ph.wait(300)
p.reload(); ph.wait(900); early = up(); ph.wait(3200); check(not early and up(), 'after an update it comes up, once the opening is over', early); ph.shot('news_first')
box = p.locator('#news').bounding_box(); check(box['y'] > 200 and abs(box['y'] + box['height'] - 956) < 2, 'as a sheet from the bottom', box)
T = lambda: ph.js("() => { const P = document.querySelector('.n-pages'); return P.children[Math.round(P.scrollLeft / P.clientWidth)].querySelector('h2').textContent; }"); on = lambda: ph.js("() => [...document.querySelectorAll('.n-dots i')].findIndex(e => e.classList.contains('on'))")
ph.tap_el(p.locator('#news .main'), 700); check(T() == TITLES[1] and on() == 1, 'Next turns the page', [T(), on()]); ph.shot('news_sprint')
cdp = ph.cx.new_cdp_session(p); y = box['y'] + 150
t = lambda k, *x: cdp.send('Input.dispatchTouchEvent', {'type': k, 'touchPoints': [{'x': a, 'y': y} for a in x]})
t('touchStart', 380); [(t('touchMove', x), ph.wait(16)) for x in range(360, 90, -20)]; t('touchEnd'); ph.wait(900); check(on() == 2 and T() == TITLES[2], 'and so does a swipe', [T(), on()])
p.reload(); ph.wait(4200); check(up(), 'not closed yet: it is there again next time', None)
for k in range(SPRINT): ph.tap_el(p.locator('#news .main'), 700)
ph.tap_el(p.locator('#news button', has_text='Show me'), 900); check(not up() and ph.chosen('filter') == 'sprint' and 'Start the clock' in ph.text('#panel'), 'Show me goes to the sprint', ph.text('#panel'))
p.reload(); ph.wait(4200); check(not up() and seen() == N, 'once seen, it stays away', seen())
ph.js("n => import('./js/store.js').then(m => m.store.pref('news', n))", N - 1); ph.wait(300); p.reload(); ph.wait(4200); check(up() and p.locator('.n-page').count() == 1 and ph.text('#news .main') == 'Done', 'the next update shows only what is new', p.locator('.n-page').count())
ph.tap(200, 120, 500); check(not up() and seen() == N, 'a tap above it closes it', None)
ph.tap_el(p.locator('nav a[href="#climb"]'), 900); b = p.locator('#whatsnew'); b.evaluate("e => e.scrollIntoView({ block: 'center' })"); ph.wait(300); ph.shot('news_settings'); ph.tap_el(b, 600); check(up() and p.locator('.n-page').count() == N, 'Climb has all of it, under Settings', None)
for k in range(N): ph.tap_el(p.locator('#news .main'), 600)
check(not up(), 'Done on the last page closes it', None); ph.tap_el(b, 600); ph.tap_el(p.locator('.n-x'), 500); check(not up(), 'and so does the cross', None)
check(not ph.errors, 'no errors on the page', ph.errors); ph.close(); done()
