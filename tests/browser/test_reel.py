"""The game that plays itself before a review (js/reel.js): every move, in under three seconds, with sounds and taps, and a tap skips it."""
import sys; sys.path[:0] = [str(__import__('pathlib').Path(__file__).resolve().parents[1])]
from harness import *

READY = "() => /accuracy/.test((document.querySelector('#cclist .row small') || {}).textContent || '')"
# what the replay's board shows, as square -> piece, next to the real end of the game
BOARD = """async () => { const { Board } = await import('./js/core.js'), { store } = await import('./js/store.js'), { review } = await import('./js/review.js'), r = review.page.r, b = new Board(review.page.g.fen[0]); (r.mv || '').split(' ').forEach(u => b.play(u));
  const on = [...document.querySelectorAll('.reel .rp:not(.star)')].filter(e => +getComputedStyle(e).opacity > .5).map(e => { const M = new DOMMatrix(getComputedStyle(e).transform), w = e.offsetWidth, x = Math.round(M.e / w), y = Math.round(M.f / w), s = r.me === 'b' ? [7 - x, y] : [x, 7 - y]; return s.join('') + e.firstChild.className.slice(4); }).sort().join(' ');
  const real = [...Array(120).keys()].filter(s => !(s & 0x88) && b.b[s]).map(s => `${s & 7}${s >> 4}${b.b[s] & 8 ? 'b' : 'w'}${' pnbrqk'[b.b[s] & 7]}`).sort().join(' '); return [on, real, r.mv.split(' ').length]; }"""

def opened(**kw):
    ph = Phone(reel=True, **kw); ph.set_user(); ph.go('review', 1200); check(ph.until(READY, 40000, 200), 'a game is reviewed', ''); ph.js("() => { __feel.length = 0; __ticks.length = 0; (window.__vib || []).length = 0; }"); return ph
row = lambda ph: ph.p.locator('#cclist .row').first

ph = opened(haptics='iphone'); p = ph.p
ph.js("() => { const t = performance.now(); window.T = {}; const f = () => { const r = document.querySelector('.reel'), n = performance.now(); if (r && !T.a) T.a = n; if (!r && T.a && !T.b) T.b = n; else requestAnimationFrame(f); }; f(); }")
row(ph).tap(); check(ph.until("() => !!document.querySelector('.reel')", 2000, 20), 'opening a review plays the game first', ''); ph.wait(900); p.screenshot(path=str(OUT / 'reel.png'))
ph.js("() => { window.L = document.querySelector('.reel').getAnimations({ subtree: true }); window.end = L[0].effect.getTiming().duration; }")
moved = ph.js("() => [...new Set(L.flatMap(a => a.effect.getKeyframes().flatMap(k => Object.keys(k))))].filter(k => !['offset', 'computedOffset', 'easing', 'composite'].includes(k)).sort()"); check(moved == ['opacity', 'transform'], 'only transform and opacity move, which the graphics chip plays by itself', moved)
check(ph.js("() => new Set(L.map(a => a.startTime)).size") == 1, 'everything runs on one clock', '')
ph.until("() => { const r = document.querySelector('.reel'); return !r || document.timeline.currentTime - L[0].startTime > end - 200; }", 4000, 10); got = ph.js(BOARD) if ph.js("() => !!document.querySelector('.reel')") else ['gone']
check(got[0] == got[-2] if len(got) > 1 else False, 'the last position is the real end of the game', got)
check(ph.until("() => !!document.querySelector('#review .acc')", 4000, 20), 'then the review comes by itself', ''); ph.wait(600)
ms = ph.js("() => Math.round(T.b - T.a)"); check(1200 < ms < 4000, 'after about two and a half seconds', ms)
n = got[2] if len(got) > 2 else 0; snd, tk = ph.js("() => [__feel.filter(x => x === 'reel').length, __ticks.length]")
check(snd >= n * .6, 'almost every move has its sound', [snd, n]); check(tk >= 5, 'an iPhone taps along in the moment it may', [tk, n])
p.locator('.sum .more .main').tap(); ph.wait(900); ph.js("() => import('./js/review.js').then(m => m.review.toPage())"); ph.wait(300); check(not ph.js("() => !!document.querySelector('.reel')") and ph.js("() => !!document.querySelector('#review .acc')"), 'coming back from the moves does not play it again', '')
# a tap skips it, the back arrow goes back, and leaving the tab ends it
ph.tap_el(p.locator('#review .back'), 700); row(ph).tap(); ph.until("() => !!document.querySelector('.reel')", 2000, 20); ph.wait(300); p.locator('.reel .board').tap(); check(ph.until("() => !!document.querySelector('#review .acc')", 900, 20), 'a tap skips it', '')
p.touchscreen.tap(39, 121); check(ph.until("() => !!document.querySelector('#cclist .row')", 900, 20), 'a tap while the graph still flies to its place counts', ''); ph.wait(500); row(ph).tap(); ph.until("() => !!document.querySelector('#review .acc')", 5000, 50)
ph.wait(700); ph.tap_el(p.locator('#review .back'), 700); row(ph).tap(); ph.until("() => !!document.querySelector('.reel')", 2000, 20); ph.wait(300); p.locator('#review .back').tap(); ph.wait(3200); check(ph.js("() => !!document.querySelector('#cclist .row') && !document.querySelector('#review .acc')"), 'the back arrow goes back to the games, and the review stays closed', ph.text('#review')[:80])
row(ph).tap(); ph.until("() => !!document.querySelector('.reel')", 2000, 20); ph.wait(300); p.locator('nav a[href="#climb"]').tap(); ph.wait(300); ph.js("() => { __feel.length = 0; }"); ph.wait(2800)
check(ph.js("() => document.querySelector('#review').hidden && !document.querySelector('#climb').hidden && !__feel.includes('reel')"), 'leaving the tab ends it, silently', ph.js("() => __feel"))
p.locator('nav a[href="#review"]').tap(); ph.wait(600); check(ph.js("() => !!document.querySelector('#review .acc')"), 'and the review is there when you come back', ''); check(not ph.errors, 'no errors', ph.errors); ph.close()

ph = opened(haptics='android'); row(ph).tap(); ph.until("() => !!document.querySelector('#review .acc')", 5000, 50); v = ph.js("() => __vib.length"); check(v >= 20, 'Android buzzes along with the whole game', v); ph.close()
ph = opened(motion=False); row(ph).tap(); ph.wait(300); check(ph.js("() => !document.querySelector('.reel') && !!document.querySelector('#review .acc')"), 'with Reduce Motion the review opens at once', ''); ph.close()
done()
