"""Motion: stepping through a game slides one piece, a capture fades the taken piece, a jump cross-fades, arrows fade in;
a dropped piece settles straight onto its square (no boomerang), an illegal drop glides home, the bot's reply slides,
the sheet slides up. With Reduce Motion everything is instant."""
import sys; from pathlib import Path; sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from harness import *

STATE = """() => ({ moving: document.querySelectorAll('#board .man.moving').length, ghosts: document.querySelectorAll('#board .ghost').length,
  men: document.querySelectorAll('#board .man:not(.ghost)').length })"""
TRACE = """([s, t]) => { const orig = [...document.querySelectorAll('#board .man')].find(e => e.sq === s); window.__trace = [];
  window.__go = () => { const t0 = performance.now(); const f = () => {  // the piece now on the target square, or the dragged one if it went home
    const e = [...document.querySelectorAll('#board .man:not(.ghost)')].find(m => m.sq === t) || (orig.isConnected ? orig : null);
    if (e) { const r = e.getBoundingClientRect(); window.__trace.push([r.left + r.width / 2, r.top + r.height / 2]); }
    if (performance.now() - t0 < 380) requestAnimationFrame(f); }; requestAnimationFrame(f); }; }"""
code = lambda n: ((int(n[1]) - 1) << 4) | (ord(n[0]) - 97)

def drop(ph, a, b):
    """Drag a piece with the mouse and return its distance from its target and from home on every frame after release."""
    (x0, y0), (x1, y1) = ph.sq(a), ph.sq(b); ph.js(TRACE, [code(a), code(b)]); m = ph.p.mouse; m.move(x0, y0); m.down()
    for k in range(1, 13): m.move(x0 + (x1 - x0) * k / 12, y0 + (y1 - y0) * k / 12); ph.wait(16)
    m.up(); ph.js("() => window.__go()"); ph.wait(440); tr = ph.js("() => window.__trace")
    return [((x - x1) ** 2 + (y - y1) ** 2) ** .5 for x, y in tr], [((x - x0) ** 2 + (y - y0) ** 2) ** .5 for x, y in tr]
steady = lambda d: all(d[i + 1] <= d[i] + .6 for i in range(len(d) - 1))

# 1. a reviewed game: step forward through 40 moves
ph = Phone(); p = ph.p; ph.set_user(); ph.go('review', 400)
k = ph.until("() => { const i = [...document.querySelectorAll('#cclist .row')].findIndex(r => /accuracy/.test(r.querySelector('small').textContent)); return i >= 0 ? i + 1 : 0; }", 40000, 250)
p.locator('#cclist .row').nth(k - 1).click(); ph.wait(800)
fwd = p.locator('#panel button.nav').last; slides, caps = [], []
for i in range(40):
    if fwd.is_disabled(): break
    n0 = p.locator('#board .man:not(.ghost)').count(); fwd.click(); ph.wait(30); st = ph.js(STATE); slides.append(st['moving'])
    if st['men'] < n0 and len(caps) < 2: ph.wait(400); caps.append((st['ghosts'], p.locator('#board .ghost').count()))
    ph.wait(250)
check(len(slides) >= 30 and sum(1 for s in slides if s in (1, 2)) >= len(slides) - 1, 'each step slides just the piece that moved (two when castling)', slides)
check(caps and all(a >= 1 and b == 0 for a, b in caps), 'a captured piece fades out under the capturer, then is gone', caps)
b = p.locator('svg.eval').bounding_box(); p.mouse.click(b['x'] + 2, b['y'] + b['height'] / 2); ph.wait(20)
j = ph.js("() => ({ moving: document.querySelectorAll('#board .man.moving').length, fading: [...document.querySelectorAll('#board .man')].filter(e => e.getAnimations().length).length })")
check(j['moving'] == 0 and j['fading'] > 0, 'jumping back to the start cross-fades instead of sliding everything', j)
ph.wait(520); check(p.locator('#board .ghost').count() == 0, 'and leaves no ghost pieces behind', p.locator('#board .ghost').count())
fm = p.locator('#panel .acts button', has_text='First mistake')
if fm.count():
    fm.click(); ph.wait(40); a1 = ph.js("() => [...document.querySelectorAll('#board svg g')].map(g => +getComputedStyle(g).opacity)"); ph.wait(420)
    a2 = ph.js("() => [...document.querySelectorAll('#board svg g')].map(g => +getComputedStyle(g).opacity)")
    check(a1 and a2 and max(a1) < .5 and min(a2) > .8, 'arrows fade in', [a1, a2])
check(not ph.errors, 'no errors in the game view', ph.errors); ph.close()

# 2. a bot game: drops, the reply, the sheet; then the same with Reduce Motion
for motion in (True, False):
    tag = 'normal' if motion else 'Reduce Motion'
    ph = Phone(motion=motion); p = ph.p; ph.start_play()
    to, home = drop(ph, 'd2', 'd4')
    if motion: check(to and steady(to) and to[-1] < 1, f'{tag}: a dropped piece settles straight onto its square', [round(x, 1) for x in to[:6]])
    else: check(to and max(to) < 1, f'{tag}: a dropped piece lands at once', [round(x, 1) for x in to[:4]])
    seen = ph.js("""() => new Promise(res => { const t0 = performance.now(), hit = new Set(); const f = () => { document.querySelectorAll('#board .man.moving').forEach(e => hit.add(e.className));
      if (performance.now() - t0 < 6000 && !document.querySelector('#board').classList.contains('live')) requestAnimationFrame(f); else res(hit.size); }; requestAnimationFrame(f); })""")
    check(seen if motion else not seen, f"{tag}: the bot's reply " + ('slides' if motion else 'appears without sliding'), seen)
    ph.until("() => document.querySelector('#board').classList.contains('live')", 6000)
    to, home = drop(ph, 'b1', 'b4')  # not a knight move
    if motion: check(steady(home) and home[-1] < 1, f'{tag}: an illegal drop glides home', [round(x, 1) for x in home[:6]])
    else: check(home and max(home) < 1, f'{tag}: an illegal drop snaps home', [round(x, 1) for x in home[:4]])
    p.locator('#loop button.info').click(); ph.wait(60)
    ty0 = ph.js("() => new DOMMatrix(getComputedStyle(document.getElementById('sheet')).transform).m42"); ph.wait(520)
    ty1 = ph.js("() => new DOMMatrix(getComputedStyle(document.getElementById('sheet')).transform).m42")
    if motion: check(ty0 > 4 and abs(ty1) < .5, f'{tag}: the sheet slides up', [ty0, ty1])
    else: check(abs(ty0) < .5, f'{tag}: the sheet appears in place', ty0)
    check(not ph.errors, f'{tag}: no errors on the page', ph.errors); ph.close()
done()
