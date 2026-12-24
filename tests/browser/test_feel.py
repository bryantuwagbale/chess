"""Sound and touch: each kind of move you play gets its own sound and buzz (quiet, capture, castle, promote, check, pin,
fork, mate), on Android as a vibration pattern and on iPhone as extra taps after the finger's own. A king in check
glows; a win throws confetti; a wrong answer feels wrong and the board doesn't shake. Climb's switches and its
try-each-one row; swiping across the board steps through a game; Reduce Motion drops the effects but keeps the sounds."""
import sys; from pathlib import Path; sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from harness import *

KINDS = [('move', 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', 'e2', 'e4', None),
         ('capture', 'rnbqkbnr/ppp1pppp/8/3p4/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2', 'e4', 'd5', None),
         ('castle', 'r3k2r/pppppppp/8/8/8/8/PPPPPPPP/R3K2R w KQkq - 0 1', 'e1', 'g1', None),
         ('promote', '8/P6k/8/8/8/8/8/K7 w - - 0 1', 'a7', 'a8', None),
         ('check', '4k3/8/8/8/8/8/8/4K2R w K - 0 1', 'h1', 'h8', 'check'),
         ('pin', '4k3/3n4/8/8/8/8/8/4KB2 w - - 0 1', 'f1', 'b5', 'pin'),
         ('fork', 'r3k3/8/8/1N6/8/8/8/4K3 w - - 0 1', 'b5', 'c7', 'fork'),
         ('mate', '6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1', 'a1', 'a8', 'mate')]

for haptics in ('android', 'iphone'):
    ph = Phone(haptics=haptics); p = ph.p; ph.start_play()
    want = ph.js("() => import('./js/feel.js').then(m => Object.fromEntries(Object.entries(m.PAT).map(([k, v]) => [k, [JSON.stringify(v), m.taps(v).length]])))")
    for kind, fen, a, b, layer in KINDS:
        ph.play_from(fen); ph.move(a, b)
        if kind == 'promote': ph.tap_el(p.locator('#board .promo button').first, 200)  # the queen
        if kind == 'check': glow = ph.until("() => document.querySelectorAll('#board .sq.chk').length", 700, 25)
        ph.wait(1100); h = ph.hooks()
        if haptics == 'android': ok = h['buzz'] == [kind] and h['vib'] == [want[kind][0]]; got = [h['buzz'], h['vib']]
        else: ok = h['buzz'] == [kind] and h['ticks'] == (0 if kind == 'move' else want[kind][1]); got = [h['buzz'], h['ticks']]
        check(ok, f'{haptics}: a {kind} has its own ' + ('vibration' if haptics == 'android' else 'tap pattern'), got)
        if haptics == 'android':
            check(not layer or layer in h['sounds'], f'a {kind} sounds like one', h['sounds'])
            if kind == 'check': check(glow, 'the king in check glows', glow)
            if kind == 'mate':
                check('win' in h['sounds'] and p.locator('canvas.confetti').count() == 1, 'mating the bot wins, with confetti', [h['sounds'], p.locator('canvas.confetti').count()])
                ph.wait(3600); check(p.locator('canvas.confetti').count() == 0, 'the confetti clears itself', None)
    check(not ph.errors, f'{haptics}: no errors on the page', ph.errors); ph.close()

# a wrong answer feels wrong, and the board holds still
ph = Phone(haptics='android'); p = ph.p; ph.go('train', 1500); ph.force('f65ib6o2c29'); ph.reset_hooks(); ph.move('f5', 'f7'); ph.wait(300)
shaking = ph.js("() => document.getElementById('board').getAnimations().length"); ph.wait(900); h = ph.hooks()
bad = ph.js("() => import('./js/feel.js').then(m => JSON.stringify(m.PAT.bad))")
check(h['buzz'][-1:] == ['bad'] and h['vib'] == [bad] and 'bad' in h['sounds'], "a wrong answer gets the 'nope' buzz instead of the move's own", h)
check(shaking == 0, 'the board does not shake', shaking)

# Climb: the switches and the try-each-one row
ph.go('climb', 1000)
sw = ph.js("() => ['snd', 'hap', 'guard'].map(i => { const e = document.getElementById(i); return !!e && e.checked && e.hasAttribute('switch'); })")
check(sw == [True, True, True], 'Climb: Sounds, Haptics and the hang warning are switches, all on', sw)
p.locator('label.check', has_text='Haptics').click(); ph.wait(200)
check(ph.js("() => document.documentElement.classList.contains('no-taps')") and ph.js("() => import('./js/store.js').then(m => m.store.S.prefs.haptics)") is False, 'Haptics off: saved, and the tap switches go quiet', None)
p.locator('label.check', has_text='Haptics').click(); p.locator('label.check', has_text='Sounds').click(); ph.wait(200)
check(ph.js("() => import('./js/store.js').then(m => m.store.S.prefs.sound)") is False, 'Sounds off: saved', None)
p.locator('label.check', has_text='Sounds').click(); ph.wait(200)
pills = p.locator('.try .pills button').all_inner_texts()
check(pills == ['Move', 'Capture', 'Castle', 'Promote', 'Check', 'Pin', 'Fork', 'Mate'], 'Try each one: a button for every kind of move', pills)
ph.reset_hooks(); ph.tap_el(p.locator('.try .pills button', has_text='Fork'), 600); h = ph.hooks()
check(h['sounds'] == ['move', 'fork'] and h['buzz'] == ['fork'], 'tapping Fork plays the fork sound and buzz', h)
check(not ph.errors, 'no errors on the page', ph.errors); ph.close()

# swiping across the board steps through a reviewed game; a vertical swipe scrolls instead
ph = Phone(); p = ph.p; ph.set_user(); ph.go('review', 400)
k = ph.until("() => { const i = [...document.querySelectorAll('#cclist .row')].findIndex(r => /accuracy/.test(r.querySelector('small').textContent)); return i >= 0 ? i + 1 : 0; }", 40000, 250)
ph.tap_el(p.locator('#cclist .row').nth(k - 1), 1200); cdp = ph.cx.new_cdp_session(p)
def swipe(x0, y0, dx, dy, n=16):
    cdp.send('Input.dispatchTouchEvent', {'type': 'touchStart', 'touchPoints': [{'x': x0, 'y': y0}]})
    for i in range(1, n + 1): cdp.send('Input.dispatchTouchEvent', {'type': 'touchMove', 'touchPoints': [{'x': x0 + dx * i / n, 'y': y0 + dy * i / n}]}); ph.wait(16)
    cdp.send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []}); ph.wait(350)
q = p.locator('#board').bounding_box(); cx, cy = q['x'] + q['width'] / 2, q['y'] + q['height'] / 2
a0 = ph.ask(); swipe(cx + 150, cy, -300, 0); a1 = ph.ask(); swipe(cx - 150, cy, 132, 0); a2 = ph.ask(); swipe(cx, cy + 100, 0, -200)
check(a0.startswith('You had') and a1.startswith('Move ') and a1 != a2 and a2.startswith('Move '), 'swiping left steps forward, swiping right steps back', [a0[:30], a1[:40], a2[:40]])
check(ph.ask() == a2, 'a vertical swipe does not step', ph.ask()[:40])
check(not ph.errors, 'no errors on the page', ph.errors); ph.close()

# Reduce Motion: the win still sounds, without effects or confetti
ph = Phone(motion=False); p = ph.p; ph.start_play(); ph.play_from('6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1'); ph.move('a1', 'a8'); ph.wait(1000)
check('win' in ph.hooks()['sounds'] and p.locator('#board .fx > *').count() == 0 and p.locator('canvas.confetti').count() == 0, 'Reduce Motion: a win still sounds, with no effects or confetti', [ph.hooks()['sounds'], p.locator('#board .fx > *').count()])
check(not ph.errors, 'no errors on the page', ph.errors); ph.close()
done()
