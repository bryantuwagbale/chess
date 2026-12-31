"""Moving pieces in a review, as in Chess.com's Game Review: from any move of the game, for either side. The game's own move steps
forward, any other one is tried out and gets its label, its score and its reason. Back takes it back, Back to the game goes on where
you left. Swiping across the board still steps through the game, a piece you drag keeps the page still, and none of it is saved."""
import sys; from pathlib import Path; sys.path[:0] = [str(Path(__file__).resolve().parent.parent), str(Path(__file__).resolve().parent)]
import harness, test_screens as T; from harness import *

VIEW = "import('./js/review.js').then(({ review: { game: g } }) => %s)"
ph = Phone(haptics='iphone', today=T.TODAY); p = ph.p; ph.set_user(); ph.go('review', 600)
V = lambda code: ph.js('() => ' + VIEW % f'({code})')
SAVED = "() => localStorage.climb800"
ph.js("() => import('./js/sync.js').then(({ sync }) => sync.stop())")
# a made-up game: Black hangs nothing, White gives a bishop away on move 3 instead of castling
REC = dict(t=9, d='2026-05-13', vs='opp1', me='w', res='l', tp=[], fv=2, mv='e2e4 e7e5 g1f3 b8c6 f1c4 g8f6 c4f7 e8f7 d2d3 h7h6', sc=[30, -30, 30, -30, 30, -30, 20, 320, -320, 330, -330], bm='= = = = = = d2d3 = e1g1 =', cl='KKKKKKXBGB', acc=[60.0, 95.0], elo=[500, 500])
def begin(at): ph.js("([r, at]) => Promise.all([import('./js/review.js'), import('./js/sync.js'), import('./js/line.js')]).then(([{ review }, { sync }, { pack }]) => { sync.stop(); r.rp = { 6: pack(['e8f7', 'd2d3']) }; r.bl = { 6: pack(['d2d3', 'f8c5']) }; if (review.game) review.toPage(); review.view({ id: 'made', ...r }); review.read({ id: 'made', ...r }, at); })", [REC, at]); ph.wait(900)
judged = lambda: ph.until("() => " + VIEW % "g.off && g.off.cl.length === g.off.mv.length && g.off.cl.every(Boolean)", 20000, 40)
buttons = lambda: ph.js("() => [...document.querySelectorAll('#panel .acts button')].filter(b => !b.hidden).map(b => b.textContent.trim() || b.getAttribute('aria-label'))")

begin(4); was = ph.js(SAVED); ph.reset_hooks()
check('Move any piece' not in ph.text('#panel') and ph.js("() => document.querySelector('#board').classList.contains('live')"), 'the board of a review takes moves', ph.ask())
ph.move('f1', 'c4'); ph.wait(400); check(V('[g.i, !!g.off]') == [5, False] and '3. You: bishop to c4' in ph.ask(), 'playing the move of the game goes on in the game', ph.ask())
ph.move('f8', 'c5'); ph.wait(30); early = ph.ask(); ok = judged(); ph.wait(300)
check(ph.piece_on('c5', 'bb') and '3… They: bishop to c5' in early and ok, 'another move is tried out, for their side too', [early, ph.ask()])
check('Book' in ph.ask() and ph.js("() => !!document.querySelector('#board .sticker')"), 'it gets its label, over the board and on it', ph.ask())
check(buttons() == ['Back to the summary', 'Best reply', 'Back to the game'], 'the buttons are about your try', buttons())
ph.move('c4', 'e6'); judged(); ph.wait(400)
check(re.search(r'(Blunder|Mistake|Miss)', ph.ask()) and '4. You: bishop to e6' in ph.ask() and 'can take your bishop' in ph.text('#panel .detail'), 'a bad move is called one, and why', [ph.ask(), ph.text('#panel .detail')])
check(set(ph.js("() => [...document.querySelectorAll('#board svg g')].map(g => g.getAttribute('class'))")) >= {'best'}, 'an arrow shows the better move', None); ph.shot('tries_blunder')
ph.tap_el(p.locator('#panel button', has_text='Best reply'), 300); judged(); ph.wait(300); check(V('g.i') == 8 and 'They: ' in ph.ask() and 'Best' in ph.ask(), 'Best reply plays the answer of the engine', ph.ask())
back = p.locator('#panel button[aria-label="Back one move"]'); fwd = p.locator('#panel button[aria-label="Forward one move"]')
ph.tap_el(back, 350); check(V('[g.i, !!g.off]') == [7, True] and 'bishop to e6' in ph.ask() and 'Checking' not in ph.ask(), 'back takes a try back, and its label is still there', ph.ask())
ph.tap_el(fwd, 350); check(V('g.i') == 8, 'forward plays it again', V('g.i'))
ph.tap_el(p.locator('#panel button', has_text='Back to the game'), 450); check(V('[g.i, !!g.off]') == [5, False] and '3. You: bishop to c4' in ph.ask() and ph.piece_on('c4', 'wb'), 'Back to the game goes on where you left it', ph.ask())
check(buttons()[-1] == 'Next key move', 'with the buttons of the game', buttons())

# one step back from the first try, the arrow keys, the graph
ph.move('h7', 'h5'); ph.tap_el(back, 350); check(V('[g.i, !!g.off]') == [5, False], 'one step back from the first try is the game again', V('[g.i, !!g.off]'))
ph.move('a7', 'a5'); ph.move('e1', 'g1'); judged(); ph.wait(200); check(ph.piece_on('f1', 'wr') and 'castling' in ph.ask(), 'two moves in a row, faster than the engine: both count', ph.ask())
g = p.locator('#panel .graph').bounding_box(); ph.tap(g['x'] + g['width'] - 3, g['y'] + 20, 450); check(V('[g.i, !!g.off]') == [10, False], 'a tap on the graph is the game again', V('[g.i, !!g.off]'))
begin(8); ph.move('e1', 'g1'); judged(); ph.wait(200); check('Best' in ph.ask() and not ph.js("() => document.querySelectorAll('#board svg g').length"), 'the move the review calls better comes out as Best', ph.ask())

# a finger: a swipe from an empty square steps, one from a piece that can move takes the piece, and the page doesn't scroll under it
cdp = ph.cx.new_cdp_session(p)
def finger(a, b, n=14):
    (x0, y0), (x1, y1) = ph.sq(a), ph.sq(b); pt = lambda k: [{'x': x0 + (x1 - x0) * k / n, 'y': y0 + (y1 - y0) * k / n}]
    cdp.send('Input.dispatchTouchEvent', {'type': 'touchStart', 'touchPoints': pt(0)})
    for k in range(1, n + 1): cdp.send('Input.dispatchTouchEvent', {'type': 'touchMove', 'touchPoints': pt(k)}); ph.wait(16)
    cdp.send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []}); ph.wait(500)
begin(4); finger('f4', 'd4'); check(V('g.i > 4 && !g.off'), 'a swipe from an empty square still steps through the game', V('g.i'))
begin(4); ph.js("() => { document.body.style.minHeight = '2000px'; scrollTo(0, 20); }"); ph.wait(200); y = ph.js('() => scrollY'); finger('d2', 'd4')
check(ph.piece_on('d4', 'wp') and V('!!g.off && g.off.mv.at(-1)') == 'd2d4' and ph.js('() => scrollY') == y, 'a piece dragged up the board lands, and the page stays where it is', [V('g.i'), y, ph.js('() => scrollY')])
judged()
# a piece in the hand while the label of the last move arrives
V("g.off.play(5, 'a7a6'), g.go(6), 1"); (x0, y0) = ph.sq('d4'); cdp.send('Input.dispatchTouchEvent', {'type': 'touchStart', 'touchPoints': [{'x': x0, 'y': y0}]})
cdp.send('Input.dispatchTouchEvent', {'type': 'touchMove', 'touchPoints': [{'x': x0 + 20, 'y': y0 - 20}]}); ph.wait(60); ok = judged(); ph.wait(200); held = ph.js("() => !!document.querySelector('#board .man.lift')"); (x1, y1) = ph.sq('e5')
cdp.send('Input.dispatchTouchEvent', {'type': 'touchMove', 'touchPoints': [{'x': x1, 'y': y1}]}); ph.wait(40); cdp.send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []}); ph.wait(500)
check(ok and held and V('g.off.mv.at(-1)') == 'd4e5', 'a label that arrives leaves the piece in your hand', [ok, held, V('g.off.mv')])
judged(); ph.js("() => { document.body.style.minHeight = ''; }")

# leaving and coming back, and nothing saved
ph.tap_el(p.locator('nav a[href="#train"]'), 900); ph.tap_el(p.locator('nav a[href="#review"]'), 900); check(V('g.off.mv.at(-1)') == 'd4e5' and ph.piece_on('e5', 'wp') and 'pawn takes pawn on e5' in ph.ask(), 'your tries are still there after a look at another tab', ph.ask())
ph.tap_el(p.locator('#panel button', has_text='Back to the game'), 400); ph.tap_el(p.locator('#panel button[aria-label="Back to the summary"]'), 900)
check(ph.js("() => !document.querySelector('#review').hidden && !document.querySelector('#board').classList.contains('live')"), 'the summary opens, and the board takes no more moves', None)
check('made' not in ph.js(SAVED) and json.loads(ph.js(SAVED)).get('reviews', {}) == json.loads(was).get('reviews', {}), 'nothing you try is saved', None)
begin(7); ph.tap_el(p.locator('#panel button', has_text='See why'), 700); n = V('g.story.i'); ph.move('a7', 'a6'); check(V('!!g.story && !g.off'), 'the line behind See why is only for reading', n)
check(not ph.errors, 'no errors on the page', ph.errors); ph.close(); done()
