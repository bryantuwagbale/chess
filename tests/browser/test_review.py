"""Review with a Chess.com username: 10 rows at a time with Show 10 more / Show all, Load older games, the bar above the
tab bar, scroll position kept after opening a game, a status line that never jumps, and player names that stand out."""
import sys; from pathlib import Path; sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from harness import *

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
    check(ph.ask().startswith('You had'), 'tapping a reviewed game opens it', ph.ask()[:60])
    names = ph.js("() => document.getElementById('ask').querySelectorAll('b.who').length")
    check(names == 1, "the opponent's name stands out in the game view", ph.js("() => document.getElementById('ask').innerHTML"))
    p.locator('#tools button', has_text='All games').click(); ph.wait(700)
    check(abs(ph.js("() => scrollY") - y0) <= 2, 'All games returns to the same scroll position', [ph.js("() => scrollY"), y0])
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
check(not ph.errors, 'no errors on the page', ph.errors)
ph.close(); done()
