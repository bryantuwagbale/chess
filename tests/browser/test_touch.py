"""Touch, as on the iPhone. Safari only plays its tap feel when a finger lands on a switch control, so js/feel.js puts an
invisible one over each tappable thing. These must sit exactly on their buttons and never get in the way: taps still
play moves, tabs still switch, buttons fire once. Also: a dragged piece floats above the finger and settles on drop."""
import sys; from pathlib import Path; sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from harness import *

GEO = """() => { const bad = []; let n = 0; for (const x of document.querySelectorAll('.hx')) { if (getComputedStyle(x).display === 'none' || !x.parentElement.getClientRects().length) continue; n++;
  const a = x.getBoundingClientRect(), b = x.parentElement.getBoundingClientRect(), d = Math.max(Math.abs(a.left - b.left), Math.abs(a.top - b.top), Math.abs(a.right - b.right), Math.abs(a.bottom - b.bottom));
  if (d > 4) bad.push(x.parentElement.tagName + '.' + x.parentElement.className + ' off by ' + Math.round(d)); } return { shown: n, bad }; }"""

ph = Phone(haptics='iphone'); p = ph.p; ph.set_user(); ph.go('train', 1800)
g = ph.js(GEO); check(g['shown'] >= 9 and not g['bad'], 'Train: every tap switch sits exactly on its button', g)
check(p.locator('nav a > .hx').count() == 5 and p.locator('#loop button > .hx').count() >= 4, 'the tabs and the question chips carry one', [p.locator('nav a > .hx').count(), p.locator('#loop button > .hx').count()])

# a move by two taps, through the board's switch
a, b = ph.legal()[0]; ph.reset_hooks(); ph.tap(*ph.sq(a)); sel = ph.js("() => import('./js/stage.js').then(m => m.stage.board.sel)"); ph.tap(*ph.sq(b)); ph.wait(700)
check(sel >= 0 and ph.piece_on(b), 'Train: tap a piece, tap a square: the move is played', [a, b, sel])
check(ph.hooks()['sounds'][:1] in (['move'], ['capture']), 'and it sounds', ph.hooks()['sounds'])
ph.wait(900); g = ph.js(GEO); check(not g['bad'], 'Train result: switches still in place', g)
nav = p.locator('#panel button.nav')
if nav.count():
    t0 = ph.text('#panel'); ph.tap_el(nav.first, 350); check(ph.text('#panel') != t0, 'Train result: the step buttons work by touch', None)

# tabs by touch
for t in ['plans', 'play', 'review', 'climb', 'train']:
    ph.tap_el(p.locator(f'nav a[href="#{t}"]'), 700)
    check(ph.js("() => location.hash") == '#' + t, f'tap the {t} tab: it opens', ph.js("() => location.hash"))
    g = ph.js(GEO); check(not g['bad'], f'{t}: every tap switch sits on its button', g)

# a button fires once; a disabled one stays inert
ph.js("""() => import('./js/feel.js').then(m => { for (const dis of [false, true]) { const b = document.createElement('button'); b.type = 'button'; b.id = dis ? 'tb2' : 'tb1'; b.textContent = 'Test'; b.disabled = dis;
  b.style.cssText = 'position:fixed;left:20px;top:' + (dis ? 260 : 200) + 'px;z-index:999;width:120px;height:44px'; b.onclick = () => { window.__n = (window.__n || 0) + 1; }; document.body.append(b); m.tactile(b); } })""")
ph.wait(100); ph.tap(80, 222); ph.tap(80, 282)
check(ph.js("() => window.__n || 0") == 1, 'a button with a tap switch fires exactly once; a disabled one not at all', ph.js("() => window.__n || 0"))
ph.js("() => { document.getElementById('tb1').remove(); document.getElementById('tb2').remove(); }")

# Play: two taps, then a mouse drag, both through the switch
ph.start_play(); g = ph.js(GEO); check(not g['bad'] and p.locator('#board > .hx').count() == 1, 'Play: the board carries one switch, in place', g)
ph.move('e2', 'e4'); ph.wait(500); check(ph.piece_on('e4', 'wp'), 'Play: e2 then e4 by taps moves the pawn', None)
ph.until("() => import('./js/stage.js').then(m => m.stage.board.root.classList.contains('live') && m.stage.board.b.turn === m.stage.board.who)", 8000)
ph.drag('g1', 'f3'); ph.wait(500); check(ph.piece_on('f3', 'wn'), 'Play: a mouse drag still moves pieces', None)
check(not ph.errors, 'no errors on the page', ph.errors); ph.close()

# a touch drag: the piece rides above the finger, then settles into the square
ph = Phone(); ph.start_play()
r = ph.js("""async () => { const root = document.getElementById('board'), q = root.getBoundingClientRect(), c = q.width / 8;
  const at = n => { const f = n.charCodeAt(0) - 97, r = +n[1] - 1; return [q.left + (f + .5) * c, q.top + (7 - r + .5) * c]; };
  const man = [...root.querySelectorAll('.man')].find(e => e.sq === 0x14), frame = () => new Promise(r => requestAnimationFrame(r));
  const ev = (t, x, y) => root.dispatchEvent(new PointerEvent(t, { clientX: x, clientY: y, pointerType: 'touch', pointerId: 7, isPrimary: true, bubbles: true, buttons: t === 'pointerup' ? 0 : 1 }));
  const pos = () => { const b = man.getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2]; };
  const [x0, y0] = at('e2'), [x1, y1] = at('e4'); ev('pointerdown', x0, y0);
  for (let i = 1; i <= 12; i++) { ev('pointermove', x0 + (x1 - x0) * i / 12, y0 + (y1 - y0) * i / 12); await frame(); }
  await new Promise(r => setTimeout(r, 200)); const held = pos()[1] - y1; ev('pointerup', x1, y1); const drop = [];
  const t0 = performance.now(); while (performance.now() - t0 < 300) { await frame(); const [px, py] = pos(); drop.push(Math.hypot(px - x1, py - y1)); }
  return { c, held, drop }; }""")
check(r['held'] < -r['c'] * .3, 'touch drag: the piece rides above the finger so you can see it', round(r['held']))
check(all(r['drop'][i + 1] <= r['drop'][i] + .3 for i in range(len(r['drop']) - 1)) and r['drop'][-1] < 1, 'on release it settles straight down into the square', [round(x, 1) for x in r['drop'][:5]])
check(not ph.errors, 'no errors on the page', ph.errors); ph.close()
done()
