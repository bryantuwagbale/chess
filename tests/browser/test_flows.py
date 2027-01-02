"""The main flows on the phone: every tab, answering and stepping through, a wrong answer, promotion,
a bot game, reviewing a pasted game, a rating on Climb. Then the same phone in Safari's page area."""
import sys, time; from pathlib import Path; sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from harness import *

ph = Phone()
GEO = """t => { const n = document.querySelector('nav').getBoundingClientRect(), cur = document.querySelector('nav a[aria-current]'), s = document.getElementById(t);
  return { cur: cur && cur.hash, top: Math.round(n.top), bottom: Math.round(n.bottom), wide: document.documentElement.scrollWidth, shown: !!s && !s.hidden && s.getClientRects().length > 0 }; }"""
SECTION = {'train': 'stage'}  # Train lives on the shared board stage
for tab in ['train', 'plans', 'play', 'review', 'climb']:
    ph.go(tab, wait=1400); g = ph.js(GEO, SECTION.get(tab, tab)); ph.shot(f'flows_{tab}')
    check(g['cur'] == '#' + tab and g['shown'], f'{tab}: opens, and its tab is the current one', g)
    check(g['wide'] <= W, f'{tab}: nothing is wider than the screen', g['wide'])
    check(g['bottom'] == H and g['top'] < H - SAB, f'{tab}: tab bar sits at the bottom, above the home indicator', g)

# Train: the sheet about the four questions
ph.go('train', 1500); ph.tap_el(ph.p.locator('[data-info=loop]').first, 500)
left = ph.js("() => [...document.querySelectorAll('#sheet h2, #sheet .qlist li')].map(e => Math.round(e.getBoundingClientRect().left))")
check(len(left) == 5 and len(set(left)) == 1, 'Train: the four questions line up with their heading', left); ph.tap_el(ph.p.locator('#sheet button', has_text='Got it'), 500)

# Train: the answer, then step through to the end of the line
CARD = """() => { const box = e => e.getBoundingClientRect(), [back, on] = [...document.querySelectorAll('#panel .nav')].map(box); return [box(document.querySelector('#panel')).height, on.top + on.bottom - back.top - back.bottom].map(Math.round); }"""
ph.force('f65ib6o2c29'); ph.move('g6', 'h4'); ph.wait(900)
check('takes their bishop on h4' in ph.ask() and 'Nothing guarded it' in ph.text('#panel'), 'Train: a right answer explains itself', [ph.ask(), ph.text('#panel')[:60]])
fwd = ph.p.locator('#panel .nav[aria-label^="Forward"]'); steps = 0; cards = [ph.js(CARD)]
while steps < 12 and fwd.count() and not fwd.is_disabled(): ph.tap_el(fwd, 350); steps += 1; cards.append(ph.js(CARD))
check(steps >= 5 and 'still won a bishop' in ph.text('#panel'), 'Train: stepping forward plays out the whole line', f'{steps} steps: {ph.text("#panel")[-90:]}')
check(all(c == cards[0] for c in cards) and cards[0][1] == 0, 'Train: the card keeps its height and its arrows stay level while you step', cards)
ph.shot('flows_train_end')

# a wrong answer, then Try again
ph.force('f65ib6o2c29'); ph.move('f5', 'f7'); ph.wait(1800)
btns = ph.js("() => [...document.querySelectorAll('#panel button')].map(b => b.getAttribute('aria-label') || b.textContent.trim())")
check(ph.text('#panel h2').startswith('Something was better') and 'Try again' in btns and 'Show me' in btns, 'Train: a wrong answer offers Try again and Show me', [ph.text('#panel h2'), btns])
ph.tap_el(ph.p.locator('#panel button', has_text='Try again'), 500)
check('Your move' in ph.ask(), 'Train: Try again puts the position back', ph.ask())

# a card as tall as they get: the page moves up for it, but not too far
ph.force('fhD8JXDdV34'); [ph.tap_el(ph.p.locator('#panel button', has_text=b), 900) for b in ('Hint', 'Show me')]
at = ph.js("() => { const r = document.createRange(), box = s => document.querySelector(s).getBoundingClientRect(); r.selectNodeContents(document.querySelector('#ask')); return { underClock: Math.round(r.getBoundingClientRect().top) - %d, overTabs: Math.round(box('nav').top - box('#panel .acts').bottom) }; }" % SAT)
check(at['underClock'] >= 0 and at['overTabs'] >= 0, 'Train: the sentence over the board is clear of the clock and the buttons are clear of the tabs', at)

# promotion: the picker shows four pieces, the queen mates
ph.force({'id': 'ptest', 't': 'force', 'f': '7k/2P4P/7K/8/8/8/Pq6/8 b - - 0 1', 'l': 'b2b1', 'sol': 'c7c8q', 'r': 700}); ph.move('c7', 'c8')
imgs = ph.js("() => [...document.querySelectorAll('.promo button')].map(b => getComputedStyle(b).backgroundImage !== 'none')")
check(imgs == [True] * 4, 'Promotion: four pieces to choose from, each drawn', imgs)
ph.tap_el(ph.p.locator('.promo button').first, 900)
check('Checkmate' in ph.ask(), 'Promotion: choosing the queen mates', ph.ask())

# a bot game at 1600: it answers within a few seconds
ph.js("() => localStorage.clear()"); ph.go('play', 1200)
ph.js("() => document.querySelector('#play input[value=\"1600\"]').click()"); ph.p.locator('#play button.main.wide', has_text='Start').click(); ph.wait(1200)
secs = []
for a, b in (('d2', 'd4'), ('g1', 'f3')):
    t0 = time.time(); ph.move(a, b); ph.until("() => document.querySelector('#ask').textContent.includes('Your move')", 10000, 100); secs.append(round(time.time() - t0, 1))
check(all(s < 6 for s in secs) and 'Your move' in ph.ask(), 'Play: the 1600 bot answers each move in under 6 s', secs)

# leaving right after your move: the bot is about to answer, and its move must not come in over what you see next
[ph.p.locator('main button', has_text=b).click() for b in ('End game', 'Drop it')]; ph.wait(700)
ph.js("() => document.querySelector('#play input[value=\"500\"]').click()"); ph.p.locator('#play button.main.wide', has_text='Start').click(); ph.wait(700)
ph.js("() => { const later = setTimeout; window.setTimeout = (f, ms, ...a) => later(f, ms > 300 ? ms + 600 : ms, ...a); }")  # it waits a little longer than usual, so leaving is in time on any machine
def leave(a, b, button):
    ph.move(a, b); ph.until("() => document.querySelector('#ask').textContent.includes('thinking')", 5000, 20); ph.wait(400); button.click(); ph.wait(1200)
    return [ph.ask(), ph.js("() => [...document.querySelectorAll('#panel button')].map(b => b.textContent)")]
now = leave('d2', 'd4', ph.p.locator('nav a[href="#train"]'))
check('Skip' in now[1] and 'What now?' not in now[1], 'Play: switching tabs right after your move leaves the game behind', now)
ph.p.locator('nav a[href="#play"]').click(); ph.until("() => document.querySelector('#ask').textContent.includes('Your move')", 10000, 100); ph.wait(300)
now = leave('g1', 'f3', ph.p.locator('main button', has_text='End game'))
check(now[0] == 'End this game?' and 'Drop it' in now[1], 'Play: End game right after your move keeps asking', now)

# Review: paste a game, say which side you were, get the review
pgn = '[Event' + (ROOT / 'tests' / 'fixtures' / 'sample.pgn').read_text().split('[Event')[1]
ph.go('review', 1000); ph.tap_el(ph.p.locator('#review summary', has_text='Paste a game'), 400)
gaps = ph.js("() => { const r = [...document.querySelectorAll('#review details.paste > :not(summary, details)')].map(e => e.getBoundingClientRect()).filter(r => r.height); return r.slice(1).map((b, i) => Math.round(b.top - r[i].bottom)); }")
check(len(gaps) >= 2 and min(gaps) >= 8, 'Review: the parts of the paste form keep a gap', gaps)
ph.p.fill('#pgn', pgn); ph.tap_el(ph.p.locator('#rgo'), 700)
side = ph.p.locator('#pstate button', has_text='White')
check(side.count() == 1, 'Review: asks which side you were', ph.js("() => document.getElementById('pstate').textContent"))
if side.count(): ph.tap_el(side, 300)
t0 = time.time(); ok = ph.until("() => !!document.querySelector('#review .acc')", 90000, 250); ph.wait(1000)
labs = ph.js("() => Object.fromEntries([...document.querySelectorAll('#review .duel ~ .labs .lab')].map(e => [e.children[0].textContent, [+e.children[1].textContent, +e.children[3].textContent]]))")
check(ok and list(labs) == ['Brilliant', 'Great', 'Tricky', 'Best', 'Mistake', 'Miss', 'Blunder'], 'Review: a pasted game gets a full review, with a count for every label', f'{round(time.time() - t0, 1)} s: {labs}')
check(all(re.fullmatch(r'\d+\.\d', x) for x in ph.js("() => [...document.querySelectorAll('#review .acc:not(.like)')].map(e => e.textContent)")), 'Review: both players get an accuracy with one decimal', ph.text('#review .acc'))
ph.shot('flows_review_game'); ph.tap_el(ph.p.locator('#review button', has_text='Start review'), 700)
check('1. You:' in ph.ask(), 'Review: Start review goes to the first move', ph.ask())

# Climb: type a rating, see how far the goal is
ph.go('climb', 900); ph.p.fill('#rnow', '455'); ph.p.locator('#climb form:has(#rnow) button[type=submit]').click(); ph.wait(700)
check(ph.text('#climb h1') == '345 points to go' and ph.js("() => !!document.querySelector('.chart svg')"), 'Climb: a rating shows the points to go and the chart', ph.text('#climb h1'))
check(not ph.errors, 'no errors on the page', ph.errors)
ph.close()

# the same phone in Safari, not from the Home Screen: page area only
sa = Phone(h=764, app=False)
for tab in ['train', 'play', 'climb']:
    sa.go(tab, 1300); g = sa.js(GEO, SECTION.get(tab, tab))
    check(g['shown'] and g['wide'] <= W and g['bottom'] == 764, f'Safari {tab}: fits the page area', g)
check(not sa.errors, 'Safari: no errors on the page', sa.errors)
sa.close()
done()
