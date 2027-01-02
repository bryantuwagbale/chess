"""The main flows in WebKit, Safari's engine, at iPhone size: answer and step through, a wrong answer, promotion,
a bot game, reviewing a pasted game, a rating and a switch on Climb, the opening."""
import json, sys, time; from pathlib import Path; sys.path.insert(0, str(Path(__file__).resolve().parent)); sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from wk import phone, shot, OUT, ROOT
from results import check, done
from selenium.webdriver.common.by import By

d = phone(440, 956); time.sleep(2.5)
J = lambda s, *a: d.execute_script(s, *a)
def tap(el): J("arguments[0].scrollIntoView({block: 'center'})", el); time.sleep(.3); el.click()
def sq(n): return d.find_element(By.CSS_SELECTOR, f'#board .sq[data-s="{((int(n[1]) - 1) << 4) | (ord(n[0]) - 97)}"]')
def move(a, b): sq(a).click(); time.sleep(.08); sq(b).click(); time.sleep(.08)
def force(rep):
    J("""const r = arguments[0]; Promise.all([import('./js/train.js'), ...['free', 'safe', 'hang', 'force', 'plan'].map(n => fetch('data/' + n + '.json').then(x => x.json()))]).then(([m, ...D]) => {
      const e = typeof r === 'string' ? D.flat().find(x => x.id === r) : r; if (m.train.cur) m.train.cur.leave(); m.train.cur = new m.Rep(e, { done: v => m.train.next(v) }); m.train.cur.start(); })""", rep); time.sleep(1.4)
ask = lambda: J("return document.querySelector('#ask').textContent")
panel = lambda: J("return document.querySelector('#panel').textContent")
def until(js, secs):
    end = time.time() + secs
    while time.time() < end:
        if J(js): return True
        time.sleep(.2)
    return False

force('f65ib6o2c29'); move('g6', 'h4'); time.sleep(.9)
check('takes their bishop on h4' in ask() and 'Nothing guarded it' in panel(), 'Train: a right answer explains itself', ask())
for i in range(7): tap(d.find_element(By.CSS_SELECTOR, '#panel .nav[aria-label^="Forward"]')); time.sleep(.3)
check('still won a bishop' in panel(), 'Train: stepping forward plays out the line', panel()[-80:]); shot(d, 'webkit_train')
force('f65ib6o2c29'); move('f5', 'f7'); time.sleep(1.8)
check(J("return document.querySelector('#panel h2').textContent").startswith('Something was better'), 'Train: a wrong answer says so', None)
tap(d.find_element(By.XPATH, "//div[@id='panel']//button[normalize-space()='Try again']")); time.sleep(.4)
check('Your move' in ask(), 'Train: Try again puts the position back', ask())
# the app's own menu, and a move tried after the answer
J("document.querySelector('#filter').click()"); time.sleep(.5); m = J("const m = document.querySelector('.menu').getBoundingClientRect(), b = document.querySelector('#filter').getBoundingClientRect(); return [m.top - b.bottom, m.right - b.right, m.height, getComputedStyle(document.querySelector('.menu')).opacity]")
check(0 <= m[0] < 12 and abs(m[1]) < 2 and m[2] > 300 and m[3] == '1', 'the menu opens under its button', m); shot(d, 'webkit_menu'); J("document.querySelector('.menu').click()"); time.sleep(.4); check(J("return !document.querySelector('.menu')"), 'and closes', None)
J("import('./js/train.js').then(({ train: { cur: c } }) => { c.hint(); c.hint(); setTimeout(() => { c.story.go(0); import('./js/core.js').then(k => c.onMove(new k.Board(c.home).legal().find(m => k.uci(m) !== c.rep.best))); }, 600); })")
for _ in range(60):
    time.sleep(.25)
    if J("return !!document.querySelector('#panel.tries') && !/Checking/.test(document.querySelector('#ask').textContent)"): break
check(J("return !!document.querySelector('#board .sticker') && /Back to the puzzle/.test(document.querySelector('#panel').textContent)"), 'a move tried after the answer gets its label', ask()); shot(d, 'webkit_try')
force({'id': 'ptest', 't': 'force', 'f': '7k/2P4P/7K/8/8/8/Pq6/8 b - - 0 1', 'l': 'b2b1', 'sol': 'c7c8q', 'r': 700}); move('c7', 'c8'); time.sleep(.4)
imgs = J("return [...document.querySelectorAll('.promo button')].map(b => getComputedStyle(b).backgroundImage !== 'none')")
check(imgs == [True] * 4, 'Promotion: four pieces, each drawn', imgs); shot(d, 'webkit_promo')
tap(d.find_element(By.CSS_SELECTOR, '.promo button')); time.sleep(.8)
check('Checkmate' in ask(), 'Promotion: the queen mates', ask())
J("localStorage.clear()"); J("location.hash = 'play'"); time.sleep(1)
J("document.querySelector('#play input[value=\"1600\"]').click()"); tap(d.find_element(By.XPATH, "//section[@id='play']//button[normalize-space()='Start']")); time.sleep(1.2)
secs = []
for a, b in (('d2', 'd4'), ('g1', 'f3')):
    t0 = time.time(); move(a, b); until("return document.querySelector('#ask').textContent.includes('Your move')", 10); secs.append(round(time.time() - t0, 1))
check(all(s < 6 for s in secs), 'Play: the 1600 bot answers in under 6 s', secs)
pgn = '[Event' + (ROOT / 'tests' / 'fixtures' / 'sample.pgn').read_text().split('[Event')[1]
J("window.__work = .01; location.hash = 'review'"); time.sleep(1)
opener = d.find_elements(By.XPATH, "//section[@id='review']//summary[contains(., 'Paste a game')]")  # folded away only when Chess.com is reachable
if opener: tap(opener[0]); time.sleep(.4)
J("const t = document.getElementById('pgn'); t.value = arguments[0]; t.dispatchEvent(new Event('input', { bubbles: true }))", pgn); tap(d.find_element(By.ID, 'rgo')); time.sleep(.8)
J("[...document.querySelectorAll('#pstate button')].find(b => b.textContent.trim() === 'White').click()")
if check(until("return !!document.querySelector('.reel')", 90), 'Review: the game plays itself first', J("return document.querySelector('#review').textContent.slice(0, 80)")) is not False:
    for i in range(5):
        if not J("return !!document.querySelector('.reel')"): break
        d.save_screenshot(str(OUT / f'webkit_reel_{i}.png')); time.sleep(.25)
check(until("return document.querySelectorAll('#review .acc:not(.like)').length === 2", 90), 'Review: a pasted game gets a full review', J("return document.querySelector('#review').textContent.slice(0, 80)"))
J("[...document.querySelectorAll('#review button')].find(b => b.textContent === 'Start review').click()"); time.sleep(.8); check('1. You:' in ask(), 'Review: Start review goes to the first move', ask()[:60])
J("location.hash = 'climb'"); time.sleep(.8); d.find_element(By.ID, 'rnow').send_keys('455')
tap(d.find_element(By.CSS_SELECTOR, '#climb form:has(#rnow) button[type=submit]')); time.sleep(.6)
check(J("return document.querySelector('#climb h1').textContent") == '345 points to go' and J("return !!document.querySelector('.chart svg')"), 'Climb: a rating shows the points to go and the chart', None)
J((ROOT / 'tests' / 'still.js').read_text()); J("document.querySelector('#snd').scrollIntoView({ block: 'center' })"); time.sleep(.3)
J("still.start(document.querySelector('#snd'))"); d.find_element(By.ID, 'snd').click(); time.sleep(.6); r = J('return still.stop()')
check(r['bad'] == [] and r['frames'] > 10 and not J("return document.querySelector('#snd').checked"), 'Climb: a switch turns off, and nothing on the page jumps in any frame', r)
shot(d, 'webkit_climb'); errs = J("return window.__errs")
check(not errs, 'no errors on the page', errs)

# the opening: not shown inside the frame above, so on a page of its own, without the app that would end it, and held at two moments
home = J("return location.origin"); d.switch_to.default_content(); d.get(home + '/manifest.webmanifest')
d.execute_async_script("""const done = arguments[0]; fetch('/index.html').then(r => r.text()).then(t => { document.open(); document.write(t.replace(/<script type="module".*?<.script>/, '')); document.close(); setTimeout(done, 300); });""")
def held(t):
    v = J("""for (const a of document.getAnimations()) { a.pause(); a.currentTime = arguments[0]; }
      const wide = s => { const r = [...document.querySelectorAll('#splash ' + s)].map(e => e.getBoundingClientRect()); return Math.round(Math.max(...r.map(x => x.right)) - Math.min(...r.map(x => x.left))); };
      return { crown: wide('.leaf path'), shadow: wide('.cast svg:not(.leaf) path'), light: wide('.glow'), name: +getComputedStyle(document.querySelector('#splash .title')).opacity };""", t); time.sleep(.2); d.save_screenshot(str(OUT / f'webkit_opening_{t}.png')); return v
a, b = held(570), held(1500)
check(a['crown'] < a['shadow'] / 3 and a['name'] == 0 and b['crown'] > a['crown'] * 3 and b['crown'] < b['light'] and b['name'] == 1, 'Opening: the shadow is a pawn, then opens a crown inside the light', [a, b])
d.quit(); done()
