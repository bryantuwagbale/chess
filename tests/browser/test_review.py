"""Review with a Chess.com username: 10 rows at a time with Show 10 more / Show all, Load older games, the bar above the
tab bar, scroll position kept after opening a game, a status line that never jumps, player names that stand out, Chess.com's
own accuracy where it has one, and a game you just played going to the front of the line."""
import sys; from pathlib import Path; sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
import harness; from harness import *

ph = Phone(); p = ph.p
ph.set_user(); ph.go('review', 400)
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
check(rows() == 10 and b and b['btns'][:2] == ['Show 10 more', 'Show all 45'], 'first page: 10 rows, Show 10 more and Show all', [rows(), b])
check(b and b['stuck'] and 0 <= b['gap'] <= 16, 'the paging bar sits just above the tab bar, within thumb reach', b)
ph.js("() => document.querySelectorAll('#cclist .row').forEach((r, i) => r.__k = i)")
ph.tap_el(p.locator('#cclist .more button', has_text='more'), 30)
fading = ph.js("() => [...document.querySelectorAll('#cclist .row')].filter(r => r.getAnimations().length).length"); ph.wait(450)
kept = ph.js("() => [...document.querySelectorAll('#cclist .row')].slice(0, 10).every((r, i) => r.__k === i)")
check(rows() == 20 and kept and fading >= 1, 'Show 10 more adds 10 rows and keeps the first 10 as they were', [rows(), kept, fading])
ph.tap_el(p.locator('#cclist .more button', has_text='Show all'), 400)
check(rows() == 45, 'Show all shows every game from the last two months', rows())

# open a reviewed game far down, come back to the same place
ph.js("() => scrollTo(0, 1400)"); ph.wait(300)
k = ph.until("() => { const i = [...document.querySelectorAll('#cclist .row')].findIndex((r, i) => i > 15 && /accuracy|Too short/.test(r.querySelector('small').textContent)); return i >= 0 ? i + 1 : 0; }", 40000, 250)
check(k, 'background review finishes games in the list', k)
if k:
    r = p.locator('#cclist .row').nth(k - 1); r.scroll_into_view_if_needed(); y0 = ph.js("() => scrollY"); r.click(); ph.wait(900)
    check(ph.text('#review h1') == 'Game review' and p.locator('#review .lab').count() == 12, 'tapping a reviewed game opens its summary', ph.text('#review')[:80])
    names = ph.js("() => [...document.querySelectorAll('#review .duel b.who')].map(e => e.textContent)")
    check(len(names) == 2 and USER in names and any(x.startswith('opp') for x in names), 'both players stand out on the summary', names)
    check(ph.until("() => document.querySelectorAll('#review .face img').length", 3000) == 1, 'a profile picture shows for the player who has one', None)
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

# older months come from Chess.com on demand
ph.hits.clear(); ph.tap_el(p.locator('#cclist .more button', has_text='Load older'), 1600)
check(rows() >= 55 and ph.hits == ['/games/2026/10', '/games/2026/09', '/games/2026/08'], 'Load older games fetches the months before', [rows(), ph.hits])
more = p.locator('#cclist .more button', has_text='Show all')
if more.count(): ph.tap_el(more, 300)
ph.hits.clear(); ph.tap_el(p.locator('#cclist .more button', has_text='Load older'), 1600)
check(rows() == 66 and ph.hits == ['/games/2026/07'], 'and again, back to the first month', [rows(), ph.hits])
check(p.locator('#cclist .more button', has_text='Load older').count() == 0, 'no Load older once every month is in', None)
p.reload(); ph.wait(2500)
check(rows() == 10, 'after reopening, the list starts at 10 rows again', rows())

# a game played on Chess.com while the app was in the background: back in the app, it is fetched and read first
new = copy.deepcopy(FIX[3]); new.update(url='https://www.chess.com/game/live/99', end_time=1999999999); new['pgn'] = re.sub(r'\[Link "[^"]*"\]', '[Link "https://www.chess.com/game/live/99"]', new['pgn'])
real = harness.month; harness.month = lambda k, n: {'games': [*real(k, n)['games'], *([new] if k == '2026/12' else [])]}
ph.js("() => import('./js/sync.js').then(({ sync }) => { sync.saved().at -= 3 * 60e3; document.dispatchEvent(new Event('visibilitychange')); })")
first = ph.until("() => import('./js/sync.js').then(({ sync }) => { const e = sync.games()[0]; return e.id.endsWith('/99') && (sync.st.cur === e.id || sync.done(e)) ? [document.querySelector('#cclist .row').dataset.id, sync.done(e) || sync.st.cur === e.id] : null; })", 6000, 60)
check(first and first[0].endswith('/99'), 'coming back to the app fetches the game you just played and reads it first', first)
check(not ph.errors, 'no errors on the page', ph.errors); ph.close()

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
