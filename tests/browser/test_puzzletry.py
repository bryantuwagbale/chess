"""Trying moves after a puzzle in Train: once it is answered, any piece can be moved, for either side, and gets its label and its reason as in
a review. The next move of the line steps forward. Nothing can be tried before the answer, or after a miss: that would give the answer away."""
import sys; from pathlib import Path; sys.path[:0] = [str(Path(__file__).resolve().parent.parent), str(Path(__file__).resolve().parent)]
import test_screens as T; from harness import *

ph = Phone(haptics='iphone', today=T.TODAY); p = ph.p; ph.go('train', 1200)
C = lambda code: ph.js("() => import('./js/train.js').then(({ train: { cur: c } }) => (%s))" % code)
live = lambda: ph.until("() => document.querySelector('#board').classList.contains('live')", 8000, 40)
judged = lambda: ph.until("() => import('./js/train.js').then(({ train: { cur: c } }) => c.tries && c.tries.off && c.tries.off.cl.length === c.tries.off.mv.length && c.tries.off.cl.every(Boolean))", 20000, 40)
tap = lambda t, w=400: ph.tap_el(p.locator('#panel button', has_text=t), w)
back = lambda: ph.tap_el(p.locator('#panel button[aria-label="Back one move"]'), 400)
board = lambda: round(ph.js("() => document.querySelector('#board').getBoundingClientRect().top + scrollY"))
SCORE = "() => import('./js/store.js').then(({ store: { S } }) => JSON.stringify([S.lv, S.hist, S.srs, S.reps]))"

# a puzzle: queen takes, then mate
ph.force('l0HYYW'); live(); ph.move('d1', 'd5'); ph.wait(1300); live(); check(not C('c.tries'), 'in the middle of a puzzle a move is an answer, not a try', None)
ph.move('d5', 'a8'); ph.until("() => !!document.querySelector('#panel .acts .main')", 6000, 50); ph.wait(600)
check('Move any piece to try something else' in ph.text('#panel'), 'the card says that pieces can be moved', ph.text('#panel'))
n = C('c.story.o.steps.length'); i = C('c.story.i'); was = ph.js(SCORE); top = board(); title = ph.text('#panel h2')
while C('c.story.i'): back()
check(C('c.story.o.steps[1].u') == 'd1d5', 'the line starts with the answer', None); ph.move('d1', 'd5'); ph.wait(300)
check(C('[c.story.i, !!c.tries]') == [1, False], 'the move of the line steps forward', C('[c.story.i, !!c.tries]')); back()
ph.move('d1', 'd2'); ph.wait(40); early = ph.ask(); ok = judged(); ph.wait(300)
check(ph.piece_on('d2', 'wq') and 'You: queen to d2' in early and ok and re.search(r'(Miss|Blunder|Mistake|Inaccuracy)', ph.ask()), 'another move is tried out and gets its label', [early, ph.ask()])
check('Your queen could have taken back' in ph.text('#panel .detail') and {'best'} <= set(ph.js("() => [...document.querySelectorAll('#board svg g')].map(g => g.getAttribute('class'))")), 'with the reason and the better move', ph.text('#panel .detail')); ph.shot('puzzletry_miss')
check(board() == top and ph.text('#tools') and ph.js("() => document.querySelector('#walk').getBoundingClientRect().width") > 50, 'the board, the set and the picker stay where they are', [board(), top])
tap('Best reply', 300); judged(); ph.wait(200); check(C('c.tries.i') == C('c.tries.off.at') + 2 and 'They: ' in ph.ask(), 'Best reply answers', ph.ask())
back(); check('queen to d2' in ph.ask() and C('!!c.tries'), 'back takes one try back', ph.ask()); back(); check(not C('!!c.tries') and C('c.story.i') == 0 and ph.text('#panel h2') == title, 'and one more is the puzzle again', ph.text('#panel h2'))
ph.move('g8', 'h8') if ph.piece_on('g8', 'bk') else None; check(not C('!!c.tries'), 'only the side to move can move', None)
ph.move('d1', 'd3'); judged(); tap('Back to the puzzle'); check(C('[c.story.i, !!c.tries]') == [0, False] and ph.piece_on('d1', 'wq'), 'Back to the puzzle goes on where you left', C('c.story.i'))
check(ph.js(SCORE) == was, 'tries count for nothing: no level, no mistake, no position solved', None); check('Move any piece' not in C('c.story.o.small || ""') or ph.js("() => import('./js/store.js').then(m => m.store.S.prefs.tried)") == 1, 'the hint is for the first time', None)
# the answer itself, tried after another way there, is Best
best = C("c.answer(c.home)"); check(best == 'd1d5', 'the answer of the puzzle is the best move', best)

# a miss: no tries until the answer has been shown
ph.force('f65ib6o2c29'); live(); ph.move('f5', 'f7'); ph.until("() => [...document.querySelectorAll('#panel button')].some(b => b.textContent === 'Try again')", 8000, 50); ph.wait(600)
check(not ph.js("() => document.querySelector('#board').classList.contains('live')"), 'after a miss the board is closed', None); ph.move('f7', 'f6'); check(not C('!!c.tries'), 'so nothing gives the answer away', None)
tap('Show me', 900); live(); back(); m = C("import('./js/core.js').then(k => { const b = new k.Board(c.home), m = b.legal().find(x => k.uci(x) !== c.rep.best && !k.mPro(x)); return [k.uci(m).slice(0, 2), k.uci(m).slice(2, 4)]; })")
ph.move(*m); check(judged(), 'after Show me it opens', m)
# another tab and back: the answered position is done, and the next one starts clean
ph.tap_el(p.locator('nav a[href="#climb"]'), 500); ph.tap_el(p.locator('nav a[href="#train"]'), 1200); live()
check(not C('!!c.tries') and not p.locator('#panel.tries').count() and not p.locator('#board .sticker').count() and 'Hint' in ph.text('#panel'), 'leaving in the middle of a try leaves nothing behind', ph.text('#panel'))
check(not ph.errors, 'no errors on the page', ph.errors); ph.close(); done()
