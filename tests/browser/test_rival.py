"""Your rival: the app suggests the player you meet most, finds the games against them, reviews them, says why they win, and makes a set in Train."""
import sys; from pathlib import Path; sys.path[:0] = [str(Path(__file__).resolve().parent.parent), str(Path(__file__).resolve().parent)]
from harness import *

ph = Phone(haptics='iphone', today='2026-12-20T15:00:00'); p = ph.p; F = 'Rocky_Rook'; ph.chess.friend(F); ph.chess.play(0.02, 1); g = ph.chess.games[-1]  # a game that Chess.com stopped: nobody won
for s in ('white', 'black'): g['pgn'] = g['pgn'].replace(f'"{g[s]["username"]}"', f'"{F if g[s]["username"] != USER else USER}"'); g[s]['username'] = F if g[s]['username'] != USER else USER; g[s]['result'] = 'aborted'
g['pgn'] = re.sub(r'\[Result "[^"]*"\]', '[Result "*"]', g['pgn']); off = g; ph.go('train', 1200)
ph.choose('filter', 'rival'); ph.wait(500); check('Who do you want to beat' in ph.ask(), 'without a rival Train asks for one', ph.ask())
ph.js("() => import('./js/store.js').then(m => m.store.pref('user', 'testplayer'))"); ph.tap_el(p.locator('#panel button', has_text='Choose a rival'), 2500); check('One player you want to beat' in ph.text('#review'), 'and leads to the page', ph.text('#review')[:200])
ph.tap_el(p.locator('#review .back'), 2000); check('Who do you want to beat' in ph.text('#rival'), 'Review has a row for it', ph.text('#rival')); ph.tap_el(p.locator('#rival'), 900)
s = p.locator('#review .row', has_text='met most'); check(F in s.inner_text(), 'the player you meet most is suggested', s.inner_text()); ph.tap_el(s, 1200)
R = lambda code: ph.js("() => import('./js/rival.js').then(({ rival }) => (%s))" % code)
check(ph.until("() => import('./js/rival.js').then(({ rival }) => !!rival.saved().full)", 8000, 50), 'every month is looked through'); n = len([g for g in ph.chess.games if g is not off and F in (g['white']['username'], g['black']['username'])])
check(R('rival.games().length') == n and R("rival.games().every(e => e.vs === 'Rocky_Rook')"), f'all {n} games against them are found, and no others', R('rival.games().length'))
check(ph.until("() => import('./js/rival.js').then(({ rival }) => !rival.pending().length)", 60000, 200), 'the newest 20 get reviewed', R('rival.pending().length')); ph.wait(500); t = ph.text('#review')
check(off['url'].split('/')[-1] not in R('rival.games().map(e => e.rid).join()'), 'a game that was stopped counts as nothing')
check('The newest 20 are reviewed' in t and 'How Rocky_Rook plays' in t and 'The biggest leak' in t and 'How to beat them' in t, 'the page says why they win, how they play and what to do', t[:500]); ph.shot('rival'); asked = len([h for h in ph.hits if 'games/2026' in h])
won = sum((g['white'] if g['white']['username'] == USER else g['black'])['result'] == 'win' for g in ph.chess.games if F in (g['white']['username'], g['black']['username'])); check(f'{won} wins' in t, 'the score is right', [won, t[:60]])
e = p.locator('#review .row.key').first; e.scroll_into_view_if_needed(); ph.wait(200); y = ph.js('() => scrollY'); ph.tap_el(e, 900); check(p.locator('#stage:not([hidden])').count() == 1 and 'You:' in ph.ask(), 'an example opens the game at that move', ph.ask())
ph.tap_el(p.locator('#panel .home'), 900); check('How Rocky_Rook plays' in ph.text('#review') and abs(ph.js('() => scrollY') - y) < 3, 'and the way back leads to the same place', [ph.js('() => scrollY'), y])
ph.tap_el(p.locator('#rtrain'), 1800); own = ph.js("() => import('./js/train.js').then(({ train }) => train.cur.rep.src?.vs)"); check(ph.chosen('filter') == 'rival' and own == F and F in ph.ask() and 'Made from your games against' in ph.text('#panel'), 'Train has a set from your mistakes against them', [own, ph.ask(), ph.text('#panel')])
for k in range(5): ph.until("() => document.querySelector('#board').classList.contains('live')", 8000, 40); ph.tap_el(p.locator('#panel button', has_text='Hint'), 300); ph.tap_el(p.locator('#panel button', has_text='Show me'), 700); ph.tap_el(p.locator('#panel button', has_text='Next position'), 900)
check('Set done' in ph.ask() and 'Five more' in ph.text('#panel'), 'five of them make a set', [ph.ask(), ph.text('#panel')]); ph.tap_el(p.locator('#panel button', has_text='Why they win'), 1200); check('How Rocky_Rook plays' in ph.text('#review'), 'and from there you get back to the page', ph.text('#review')[:80])
p.reload(); ph.wait(3000); ph.tap_el(p.locator('nav a[href="#review"]'), 900); ph.tap_el(p.locator('#rival'), 1500); check(len([h for h in ph.hits if re.search(r'games/2026/(0\d|1[01])$', h)]) <= asked, 'the months are only asked for once', ph.hits[-8:])
p.locator('summary', has_text='Choose someone else').click(); p.fill('#rname', 'nobody_here'); p.press('#rname', 'Enter'); ph.until("() => import('./js/rival.js').then(({ rival }) => !!(rival.saved() && rival.saved().full))", 8000, 50); ph.wait(400); check('No games in the last two years' in ph.text('#review') and 'Rocky' not in ph.text('#review'), 'someone you never played has no page', ph.text('#review')[:200])
p.locator('summary', has_text='Choose someone else').click(); p.fill('#rname', 'RockyRok'); p.press('#rname', 'Enter'); ph.until("() => /Did you mean/.test(document.querySelector('#review').textContent)", 8000, 50); s = p.locator('#review .row', has_text='against you'); check(F in s.inner_text() and f'{n} games' in s.inner_text(), 'a misspelled name leads to the player you meant', s.inner_text())
check(s.bounding_box()['width'] > 390, 'a short page is as wide as a long one', s.bounding_box())
ph.tap_el(s, 1500); check('How Rocky_Rook plays' in ph.text('#review'), 'one tap later the page is there', ph.text('#review')[:80])
check(not ph.errors, 'no errors on the page', ph.errors); ph.close(); done()
