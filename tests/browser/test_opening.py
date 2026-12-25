"""The opening: it starts as the iOS launch image, the pawn's shadow grows and opens a crown, then the first screen comes into view. A tap skips it,
Reduce Motion keeps to the still pawn, and the reload for a new version doesn't play it twice."""
import base64, sys; from pathlib import Path; sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from harness import *

STOP = "t => { for (const a of document.querySelector('#splash').getAnimations({ subtree: true })) { a.pause(); a.currentTime = t; } }"
BOX = """() => { const box = s => { const r = [...document.querySelectorAll('#splash ' + s)].map(e => e.getBoundingClientRect()), of = (f, k) => Math.round(f(...r.map(x => x[k])) * 10) / 10;
  return [of(Math.min, 'left'), of(Math.min, 'top'), of(Math.max, 'right'), of(Math.max, 'bottom')]; };
  return { pawn: box('> .piece'), body: box('.cast svg:not(.leaf) path'), crown: box('.leaf path'), light: box('.glow'), name: box('.title path'), shown: +getComputedStyle(document.querySelector('#splash .title')).opacity }; }"""
# the share of pixels that differ clearly between two pictures
DIFFER = """async urls => { const [a, b] = await Promise.all(urls.map(async u => { const i = await createImageBitmap(await (await fetch(u)).blob()), x = new OffscreenCanvas(i.width, i.height).getContext('2d'); x.drawImage(i, 0, 0); return x.getImageData(0, 0, i.width, i.height); }));
  if (a.width !== b.width || a.height !== b.height) return 1; let n = 0; for (let i = 0; i < a.data.length; i += 4) if (Math.abs(a.data[i] - b.data[i]) + Math.abs(a.data[i + 1] - b.data[i + 1]) + Math.abs(a.data[i + 2] - b.data[i + 2]) > 60) n++; return n / (a.width * a.height); }"""
# when things happen, in ms since the page was there: a tap, the opening ends, it is gone, a piece slides
LOG = """addEventListener('DOMContentLoaded', () => { const s = document.getElementById('splash'), t0 = performance.now(), log = window.__log = { how: s.className, at: s.style.getPropertyValue('--at') }; addEventListener('pointerdown', () => { log.tap ??= performance.now() - t0; }, true);
  const f = () => { const t = performance.now() - t0; if (s.classList.contains('out')) log.out ??= t; if (!s.isConnected) log.gone ??= t; if (document.querySelector('#board .man.moving')) log.slides ??= t; if (t < 9000) requestAnimationFrame(f); }; f(); });"""
inside = lambda a, b: a[0] >= b[0] and a[1] >= b[1] and a[2] <= b[2] and a[3] <= b[3]
wide, tall = lambda b: b[2] - b[0], lambda b: b[3] - b[1]
def over(ph): ph.until('() => window.__log?.gone', 9000, 50); ph.wait(700); return ph.js('() => window.__log')

# 1. the picture, held at chosen moments (without the app, which would end it)
ph = Phone(opening=True); ph.cx.route('**/js/app.js', lambda r: r.abort()); ph.go('', 100)
def at(t): ph.js(STOP, t); ph.wait(80); ph.shot(f'opening_{t}'); return ph.js(BOX)
start = at(0); png = 'data:image/png;base64,' + base64.b64encode((OUT / 'opening_0.png').read_bytes()).decode()
d = ph.js(DIFFER, [png, f'splash/{W * 3}x{H * 3}.png']); check(d < .0005, 'it starts as the launch image, pixel for pixel', d)
grown, end = at(570), at(1500); box = lambda b: [round(x) for x in b]
check(tall(grown['body']) > 1.7 * tall(grown['pawn']) and inside(grown['crown'], grown['body']), "the shadow grows tall, and is a pawn's at first", grown)
check(wide(end['crown']) > 1.25 * wide(end['pawn']) and end['crown'][1] < end['body'][1] - 30, 'then it opens a crown', end)
check(all(inside(x['crown'], x['light']) and inside(x['body'], x['light'][:3] + [x['pawn'][3] + 1]) for x in (at(t) for t in (200, 300, 400, 600, 800, 1500))), 'the shadow stays inside the light all the way', end)
check(end['shown'] == 1 and start['shown'] == 0 and inside(end['name'], [20, 0, W - 20, H - SAB]) and inside(end['light'], [0, SAT, W, H]), 'the name appears, and nothing is cut off', end)
check(start['pawn'] == grown['pawn'] == end['pawn'] == [172, 418, 268, 538], 'the pawn itself never moves', [start['pawn'], end['pawn']])
props = ph.js("() => [...new Set(document.querySelector('#splash').getAnimations({ subtree: true }).flatMap(a => a.effect.getKeyframes().flatMap(k => Object.keys(k))))].filter(k => !['offset', 'computedOffset', 'easing', 'composite'].includes(k)).sort()")
check(props == ['opacity', 'transform'], 'it moves only what stays smooth while the app loads', props); ph.close()

# 2. a launch: it plays, ends by itself, and the first puzzle waits for it
ph = Phone(opening=True); ph.cx.add_init_script(LOG); ph.go('', 0); t = over(ph)
check(1300 < t['out'] < 3500 and 300 < t['gone'] - t['out'] < 900, 'it plays once and makes way for the app', t)
check(t.get('slides', 0) > t['out'], "the opponent's move waits until the board is in view", t)
check(ph.until("() => document.querySelector('#board').classList.contains('live')", 3000, 50), 'and the first puzzle takes a move', ph.ask())

# 3. a new version reloads the page once: in the middle of the opening, and after it
again = lambda ms: (ph.wait(ms), ph.js("() => import('./js/opening.js').then(m => { m.keep(); setTimeout(() => location.reload(), 0); })"), ph.wait(400), ph.until('() => window.__log', 5000, 50), ph.js('() => ({ ...window.__log })'))[-1]
ph.p.reload(wait_until='commit'); ph.until("() => document.querySelector('#splash')?.getAnimations({ subtree: true })[0]?.currentTime > 400", 4000, 20); t = again(0)
check(t['how'] == '' and 300 <= -float(t['at'][:-2] or 0) <= 1500, 'a new version during the opening: it goes on where it was', t); over(ph)
t = again(0); check(t['how'] == 'plain' and not ph.js("() => document.getAnimations().some(a => /^s-/.test(a.animationName))"), "a new version after it: it doesn't play again", t); over(ph)
ph.p.reload(); t = over(ph); check(t['how'] == '' and t['at'] == '' and t['out'] > 1300, 'the next launch plays it in full', t)

# 4. a tap skips it
ph.p.reload(wait_until='commit'); ph.until("() => window.__log && document.querySelector('#board .man')", 4000, 20); ph.p.touchscreen.tap(220, 700); t = over(ph)
check(t['out'] - t['tap'] < 400 and t['out'] < 1400, 'a tap skips it', t); check(not ph.errors, 'no errors', ph.errors); ph.close()

# 5. Reduce Motion: the launch image's pawn, then the app
ph = Phone(opening=True, motion=False); ph.cx.add_init_script(LOG); ph.go('', 0)
still = ph.js("() => { const s = document.querySelector('#splash'); return s && [s.getAnimations({ subtree: true }).length, [...s.children].filter(e => getComputedStyle(e).display !== 'none').length]; }"); t = over(ph)
check(still in ([0, 1], None) and t['out'] < 1400, 'Reduce Motion: only the still pawn, and only for a moment', [still, t]); ph.close()

# 6. iOS sometimes lays the app out short by the status bar's height: the opening still sits where the launch image was
ph = Phone(h=H - SAT, opening=True); ph.cx.add_init_script(f"Object.defineProperty(screen, 'height', {{ get: () => {H} }});"); ph.cx.route('**/js/app.js', lambda r: r.abort()); ph.go('', 100)
y = ph.js(BOX)['pawn']; check(y == [172, 418, 268, 538], 'laid out short by iOS: the pawn stays in its place', y); ph.close()
done()
