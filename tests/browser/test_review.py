"""Review with a Chess.com username: the last 7 days load and get reviewed on their own, older games only when you ask, with
the time it takes said first. 10 rows at a time with Show 10 more / Show all, scroll position kept after opening a game, a
status line that never jumps, player names that stand out, Chess.com's own accuracy where it has one, the bar with the way
back always in reach, and a game you just played on top and first in line, although Chess.com hands out old lists."""
import sys; from pathlib import Path; sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
import harness; from harness import *

DAY_IS = '2026-05-13T15:00:00'
ph = Phone(today=DAY_IS); p = ph.p
ph.set_user(); ph.hits.clear(); ph.go('review', 400)
rows = lambda: p.locator('#cclist .games > .row').count()
BAR = """() => { const b = document.querySelector('#cclist .more'); if (!b) return null; const r = b.getBoundingClientRect(), n = document.querySelector('nav').getBoundingClientRect();
  return { btns: [...b.querySelectorAll('button')].filter(x => !x.hidden).map(x => x.textContent.trim()), gap: Math.round(n.top - r.bottom), stuck: Math.round(r.bottom) < Math.round(innerHeight) }; }"""

# the status line and the rows hold still while games are reviewed in the background (14 s of samples)
trace = ph.js("""() => new Promise(res => { const out = [], t0 = performance.now();
  const f = () => { const s = document.getElementById('rstate'), r = document.querySelector('#cclist .row');
    out.push([s ? Math.round(s.getBoundingClientRect().height) : -1, r ? Math.round(r.getBoundingClientRect().top) : -1,
      [...document.querySelectorAll('#cclist .row')].map(x => Math.round(x.getBoundingClientRect().height)).join(',')]);
    if (performance.now() - t0 < 14000) setTimeout(f, 40); else res(out); }; setTimeout(f, 2500); })""")
heights = {t[0] for t in trace if t[0] >= 0}; tops = {t[1] for t in trace if t[1] >= 0}; sizes = {t[2] for t in trace if t[2]}
check(len(heights) == 1 and len(tops) == 1, 'the status line and first row never move while games are reviewed', [sorted(heights), sorted(tops)])
check(all(len(set(s.split(','))) == 1 for s in sizes), 'every row is the same height', sorted(sizes)[:2])

# 10 rows, then 10 more, then all
b = ph.js(BAR)
check(rows() == 10 and b and b['btns'][:2] == ['Show 10 more', 'Show all 23'], 'first page: 10 rows, Show 10 more and Show all', [rows(), b])
check(b and b['stuck'] and 0 <= b['gap'] <= 16, 'the paging bar sits just above the tab bar, within thumb reach', b)
ph.js("() => document.querySelectorAll('#cclist .row').forEach((r, i) => r.__k = i)")
ph.tap_el(p.locator('#cclist .more button', has_text='more'), 30)
fading = ph.js("() => [...document.querySelectorAll('#cclist .row')].filter(r => r.getAnimations().length).length"); ph.wait(450)
kept = ph.js("() => [...document.querySelectorAll('#cclist .row')].slice(0, 10).every((r, i) => r.__k === i)")
check(rows() == 20 and kept and fading >= 1, 'Show 10 more adds 10 rows and keeps the first 10 as they were', [rows(), kept, fading])
ph.tap_el(p.locator('#cclist .more button', has_text='Show all'), 400)
check(rows() == 23, 'Show all shows every game of the last 7 days', rows())

# open a reviewed game far down, come back to the same place
ph.js("() => scrollTo(0, 1100)"); ph.wait(300)
k = ph.until("() => { const i = [...document.querySelectorAll('#cclist .row')].findIndex((r, i) => i > 12 && /accuracy|Too short/.test(r.querySelector('small').textContent)); return i >= 0 ? i + 1 : 0; }", 40000, 250)
check(k, 'background review finishes games in the list', k)
if k:
    r = p.locator('#cclist .row').nth(k - 1); r.scroll_into_view_if_needed(); y0 = ph.js("() => scrollY"); r.click(); ph.wait(900)
    check(ph.text('#review h1') == 'Game review' and p.locator('#review .lab').count() == 12, 'tapping a reviewed game opens its summary', ph.text('#review')[:80])
    names = ph.js("() => [...document.querySelectorAll('#review .duel b.who')].map(e => e.textContent)")
    check(len(names) == 2 and USER in names and any(x.startswith('opp') for x in names), 'both players stand out on the summary', names)
    check(ph.until("() => document.querySelectorAll('#review .face img').length", 3000) == 1, 'a profile picture shows for the player who has one', None)
    ph.wait(900); like = ph.js("() => [...document.querySelectorAll('#review .like')].map(e => e.textContent)"); note = ph.text('#review .like-note')
    check(len(like) == 2 and all(re.fullmatch(r'\u2013|[\d,]*[05]0', x) for x in like) and 'Your real rating was' in note, 'both players get a rating for this one game, next to the real one', [like, note])
    ph.js("() => Promise.all([import('./js/store.js'), import('./js/review.js')]).then(([{ store }]) => { for (let i = 0; i < 20; i++) store.put('reviews', 'hab' + i, { t: 1 + i, d: '2026-01-01', vs: 'opp1', me: 'w', res: 'l', mv: 'd2d4', fv: 2, cl: 'X', acc: [60, 60], tp: [{ i: 0, cause: 'guard', drop: 30 }] }); })")
    ph.tap_el(p.locator('#review .back'), 900); p.locator('#cclist .row').nth(k - 1).click(); ph.wait(900); hab = ph.text('#review .habit')
    check(re.search(r'It happened in \d+ of (your last 10 reviewed games|the 10 reviewed games up to this one)\.', hab) and 'the 10 before' in hab, 'a review says if its mistake is getting rarer', hab)
    # the way back stays on screen, below the band iOS blurs (98 px), and works from down there
    TOPBAR = "() => { const b = document.querySelector('#review .back').getBoundingClientRect(), e = document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2); return [Math.round(b.top), Math.round(b.bottom), !!e.closest('.back')]; }"
    rest = ph.js(TOPBAR); ph.js("() => scrollTo(0, 600)"); ph.wait(300); down = ph.js(TOPBAR)
    check(rest == down and down[0] >= 98 and down[2], 'the back arrow stays where it is while the summary scrolls', [rest, down])
    b = p.locator('#review .back').bounding_box(); ph.tap(b['x'] + 23, b['y'] + 23, 700); check(rows() == 23 and abs(ph.js("() => scrollY") - y0) <= 2, 'and one tap on it from down there goes back to the list', rows())
    p.locator('#cclist .row').nth(k - 1).click(); ph.wait(900)
    # into the game, to a key move and back: the summary is where it was left
    ph.js("() => scrollTo(0, 500)"); ph.wait(150); y1 = ph.js("() => scrollY"); p.locator('#review .row.key').first.click(); ph.wait(700)
    check(re.search(r'\d(\.|\u2026) (You|They):', ph.ask()) and p.locator('#board .sticker').count() == 1, 'a key moment opens the game at that move, with its label on the board', ph.ask())
    p.locator('#panel button[aria-label="Back to the summary"]').click(); ph.wait(700)
    check(abs(ph.js("() => scrollY") - y1) <= 2 and ph.text('#review h1') == 'Game review', 'and back to the same place on the summary', [ph.js("() => scrollY"), y1])
    ph.js("() => scrollTo(0, 0)"); ph.wait(200); p.locator('#review button[aria-label="All games"]').click(); ph.wait(700)
    check(abs(ph.js("() => scrollY") - y0) <= 2, 'All games returns to the same scroll position', [ph.js("() => scrollY"), y0])
# games someone reviewed on Chess.com carry its accuracy: those numbers count
cc = ph.until("() => import('./js/sync.js').then(({ sync }) => { const e = sync.games().find(e => e.acc && sync.done(e)); return e ? [e.acc, sync.review(e).acc, sync.review(e).cc] : null; })", 40000, 250)
check(cc == [[81.4, 60.27], [81.4, 60.27], 1], "Chess.com's accuracy is used where it has one", cc)
row = ph.js("() => document.querySelector('#cclist .row .tt > span').innerHTML")
check('<b class="who">opp' in row and 'class="rt"' in row, 'rows show the opponent in bold color with a soft rating', row)


# ---- the last 7 days on their own, older games only when you ask
SYNC = lambda code: ph.js(f"() => import('./js/sync.js').then(({{ sync }}) => {{ {code} }})")
quiet = lambda ms=60000: ph.until("() => import('./js/sync.js').then(({ sync }) => !sync.pending().length && !sync.st.run)", ms, 250)
older = lambda: {b.get_attribute('data-k'): b.inner_text().replace('\n', ' / ') for b in p.locator('#cclist .older button').all() if b.is_visible()}
check(ph.hits[:1] == ['/games/2026/05'] and not any('2026/04' in x or 'archives' in x for x in ph.hits), 'only this month is asked for', ph.hits)
check(quiet() and 'Last 7 days: 23 games, all reviewed.' in ph.text('#rstate'), 'the whole week gets reviewed', ph.text('#rstate'))
old = SYNC('return sync.all().filter(e => !sync.games().includes(e)).map(e => [sync.done(e), e.rid === undefined])')
check(len(old) == 9 and all(x == [False, True] for x in old), 'games from before that are not read or reviewed', old)
o = older(); check(list(o) == ['some'] and re.fullmatch(r'Up to 10 older games / (Under a minute|About \d+ min) to review', o['some']), 'older games wait for a tap, and say first how long they take', o)
ph.hits.clear(); ph.js('() => { window.__work = 1; }'); ph.tap_el(p.locator('#cclist .older button[data-k=some]'), 700); o = older()
check(rows() == 33 and ph.hits == ['/games/archives', '/games/2026/04'], 'a tap adds 10 of them, from the month before where needed', [rows(), ph.hits])
check(re.match(r'Stop / (10|9) older games left, (under|about)', o.get('stop', '')) and re.match(r'Reviewing (10|9) older games, ', ph.text('#rstate')), 'while they are read, it says how long is left', [o, ph.text('#rstate')])
ph.tap_el(p.locator('#cclist .older button[data-k=stop]'), 500)
check(rows() < 33 and not SYNC('return sync.pending().length') and SYNC('return sync.st.cur') == '', 'Stop ends it, and the ones not reviewed leave the list', [rows(), ph.text('#rstate')])
ph.js('() => { window.__work = .01; }'); o = older(); check(o.get('all', '').startswith('26 older games') or o.get('all', '')[:2].isdigit(), 'all that are on the phone can be asked for at once, with their time', o)
ph.tap_el(p.locator('#cclist .older button[data-k=some]'), 300); check(quiet() and rows() >= 33 and 'all reviewed' in ph.text('#rstate'), 'and a tap goes on from there', [rows(), ph.text('#rstate')])
while (n := rows()) < 73 and older().get('some'): ph.tap_el(p.locator('#cclist .older button[data-k=some]'), 700); quiet()
check(rows() == 73 and not older(), 'back to your first game, past a month without any, and then there is nothing more to ask for', [rows(), older()])
p.reload(); ph.wait(1200); check(SYNC('return sync.games().length') == 23 and rows() == 10, 'after reopening, the list is the last 7 days again', rows())
# the estimate comes from time the app was on screen: a phone that was locked for an hour in the middle of a game says nothing
was = SYNC('return sync.offer(10).secs'); ph.chess.play(0, 1); ph.js('() => { window.__work = 1; }'); ph.later(31)
ph.until("() => import('./js/sync.js').then(({ sync }) => sync.st.cur && sync.st.p > .05)", 9000, 40); ph.later(60); ph.js('() => { window.__work = .01; }'); quiet()
check(SYNC("return +localStorage.getItem('chess-trainer-games-pace')") < 1, 'a locked phone does not spoil the estimate', [was, SYNC("return localStorage.getItem('chess-trainer-games-pace')")])

# ---- a game you just played on Chess.com
TOP1 = "id => import('./js/sync.js').then(({ sync }) => { const e = sync.games()[0]; return e.id === id && (sync.st.cur === id || sync.done(e)) && document.querySelector('#cclist .row').dataset.id === id; })"
def played(what, minutes=5):
    id = ph.chess.play(0); ph.hits.clear(); t0 = time.time(); ph.later(minutes) if minutes else SYNC('sync.look(true)'); end = t0 + 5
    while not (ok := ph.js(TOP1, id)) and time.time() < end: ph.wait(40)
    check(ok, f'{what}: on top and read first', [round(time.time() - t0, 2), ph.hits[:4]]); quiet(); return [x for x in ph.hits if x.startswith('/games')]
ph.later(40); quiet()
played('back in the app after a game, a list half an hour old', 40)
a = played('another game 5 minutes later, when the list is still the old one'); check(a == ['/games/2026/05/pgn'], "the month's text file has it, and nothing else is asked for", a)
a = played('and a third one'); check(a == ['/games/live/600/0'], 'the list of your time control has it', a)
rowsof = SYNC('return sync.all().map(e => e.rid || e.id)'); check(len(rowsof) == len(set(rowsof)), 'no game shows twice, wherever it came from', len(rowsof))
ph.hits.clear(); id = ph.chess.play(0); ph.later(5); ph.wait(500); note = ph.text('#rstate')
check(not [x for x in ph.hits if x.startswith('/games')] and re.search(r'Games that ended after 4:\d\d.PM show up at 4:\d\d.PM, when Chess.com updates its list', note) or 'show up at' in note, 'a fourth in half an hour: it says when that one comes', [note, ph.hits])
ph.later(20, away=False); SYNC('sync.plan()'); ph.wait(3600); check(ph.js(TOP1, id), 'and it shows up by itself, with the app open', ph.hits)
# Chess.com can keep the list of a time control for longer than it says. It then claims to be new, without your last game.
quiet(); ph.later(40); quiet(); now = ph.chess.now(); ph.chess.copies['live/600/0'] = (now - 50 * 60, now + 3600, list(ph.chess.games)); played('a game after that', 5)
ph.chess.play(0); ph.hits.clear(); ph.later(3, away=False); p.locator('#review .cc button', has_text='Refresh').click(); ph.wait(1200); n = ph.text('#rstate')
check([x for x in ph.hits if x.startswith('/games')] == ['/games/2026/05', '/games/2026/05/pgn', '/games/live/600/0'] and 'show up at' in n, 'Refresh asks all three, and an old list never passes for a complete one', [n, ph.hits]); del ph.chess.copies['live/600/0']
ph.later(60); quiet(); ph.hits.clear()
quiet(); ph.later(45); ph.wait(600); check('show up at' not in ph.text('#rstate') and len([x for x in ph.hits if x.startswith('/games')]) <= 2, 'when nothing is new, one look is enough', [ph.text('#rstate'), ph.hits])
row = ph.js("() => document.querySelector('#cclist .row small').textContent"); check(not ph.errors, 'no errors on the page', ph.errors); ph.close()

# ---- the first of the month: the week began in the month before
ph = Phone(today='2026-05-03T15:00:00'); p = ph.p; ph.set_user(); ph.go('review', 900); n = SYNC('return sync.games().length')
check(n == 23 and [x for x in ph.hits if x.startswith('/games')][:2] == ['/games/2026/05', '/games/2026/04'], 'early in a month, the week reaches into the one before', [n, ph.hits]); ph.close()

# a review by an older version of the app: opening it reads the game again, with the progress on its row
READ = """async ([id, d]) => { const { store } = await import('./js/store.js'); if (d) { store.put('reviews', id, d); const { review } = await import('./js/review.js'); review.home(); } return store.doc('reviews', id); }"""
OLD = {'t': 5, 'd': '2026-05-01', 'vs': 'opp7', 'me': 'b', 'res': 'l', 'tp': [], 'moves': 12, 'fv': 1, 'mv': 'e2e4 e7e5 g1f3 b8c6 f1c4 g8f6 f3g5 f6e4 g5f7 d8h4 f7h8 h4f2', 'sc': [20] * 13, 'bm': ' '.join(['d2d4'] * 12), 'cl': 'B' * 12, 'acc': [70, 60], 'rp': {'3': 'e2e4 e7e5'}}
ph = Phone(); p = ph.p; ph.go('review', 500); ph.js(READ, ['old', OLD]); ph.wait(300)
old = p.locator('#rsum .row', has_text='opp7'); check('60.0% accuracy' in old.text_content(), 'an old review still shows in the list', old.text_content()); old.click()
said = ph.until("() => (document.querySelector('#rsum .row[data-id=old] small') || {}).textContent?.startsWith('Reviewing') || !!document.querySelector('#review .acc')", 3000, 20)
opened = ph.until("() => !!document.querySelector('#review .acc')", 20000, 60); new = ph.js(READ, ['old', None])
check(said and opened and new['fv'] == 2 and new['cl'] != OLD['cl'] and (new['vs'], new['me'], new['res']) == ('opp7', 'b', 'l'), 'opening it reads the game again and shows the new review', [said, opened, {k: new[k] for k in ('fv', 'cl', 'vs', 'me', 'res')}])
check(not ph.errors, 'no errors on the page', ph.errors); ph.close()

# the review engine can't load (no connection yet): the list says so, and a tap gives a simpler review
ph = Phone(); p = ph.p; ph.cx.route('**/engine/stockfish.wasm', lambda r: r.abort()); ph.set_user(); ph.go('review', 400)
check(ph.until("() => document.querySelector('#rstate').textContent.includes('The review engine did not load')", 5000), 'the list says when the review engine did not load', ph.text('#rstate'))
ph.js(READ, ['old', OLD]); ph.wait(300); p.locator('#rsum .row', has_text='opp7').click()
check(ph.until("() => (document.querySelector('#review .rhead') || {}).textContent?.includes('A simpler review')", 25000, 100), 'a tap still gives a review, and it says that it is a simpler one', ph.text('#review')[:120])
simple = ph.js(READ, ['old', None]); check(1 < simple['fv'] < 2 and not set(simple['cl']) & set('!RT'), 'the simpler review never hands out a Brilliant, a Great or a Tricky', simple['cl'])
check(not ph.errors, 'no errors on the page', ph.errors); ph.close()
done()
