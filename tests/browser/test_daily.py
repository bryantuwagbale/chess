"""Today's five in Train: one set a day made from your own games. It goes on where you left it after the app was closed, a skip gives another
position, the reason for a pick only shows after the answer, and the next day brings new ones, also in an app that was never closed."""
import sys; from pathlib import Path; sys.path[:0] = [str(Path(__file__).resolve().parent.parent), str(Path(__file__).resolve().parent)]
import harness, test_screens as T; from harness import *

ph = Phone(today=T.TODAY); p = ph.p; ph.go('train', 600); ph.js(T.REVIEWS, [[g['pgn'] for g in harness.FIX], T.ME])
ph.js("() => import('./js/store.js').then(({ store }) => { for (let i = 0; i < 12; i++) store.act({ k: 'rep', id: 'made' + i, t: ['safe', 'free', 'force', 'plan'][i % 4], r: 600, ok: 1 }); store.pref('day', null); store.pref('user', ''); })"); ph.wait(300); ph.go('climb', 100); p.reload(); ph.go('train', 1200)
live = lambda: ph.until("() => document.querySelector('#board').classList.contains('live')", 8000, 40)
T_ = lambda code: ph.js("() => Promise.all([import('./js/train.js'), import('./js/store.js')]).then(([{ train: t }, { store }]) => (%s))" % code)
LONG = lambda: T_("t.cur.story.o.steps.some(s => `${s.text} ${s.bold || ''}`.length > 165)")
def show(): live(); ph.tap_el(p.locator('#panel button', has_text='Hint'), 150); ph.tap_el(p.locator('#panel button', has_text='Show me'), 400)
def nxt(): ph.tap_el(p.locator('#panel button', has_text='Next position'), 500)
live(); check(p.locator('#filter').input_value() == 'day' and 'made from your own games' in ph.text('#panel'), "Train opens on today's five", ph.text('#panel'))
check('Your game' in ph.ask(), 'the first is a mistake from one of your games', ph.ask())
first = T_('t.cur.rep.id'); show(); check(T_('store.S.prefs.day.res') == [0], 'the answer is kept at once', T_('store.S.prefs.day'))
p.reload(); ph.wait(1200); live(); ids = T_('store.S.prefs.day.five.map(f => f.id)')
check(T_('t.cur.rep.id') == ids[1] != first and T_('t.res') == [0], 'the app was closed: it goes on with the second of the same five', [T_('t.cur.rep.id'), ids])
check('From your games' not in ph.text('#stage'), 'before the answer, nothing says why it was picked', ph.text('#stage')); show()
why = T_('t.cur.pick'); check(why.startswith('From your games: ') and (why in ph.text('#panel') or LONG()), 'after it, the reason is there, if the explanation leaves room for it', [why, ph.text('#panel')]); nxt(); live()
third = T_('t.cur.rep.id'); ph.tap_el(p.locator('#panel button', has_text='Skip'), 600); live(); check(T_('t.cur.rep.id') != third and T_('t.res.length') == 2, 'Skip gives another one in its place', [third, T_('t.cur.rep.id')])
ph.tap_el(p.locator('nav a[href="#climb"]'), 500); ph.tap_el(p.locator('nav a[href="#train"]'), 900); live(); check(T_('t.res.length') == 2 and p.locator('#filter').input_value() == 'day', 'a look at another tab changes nothing', None)
# a wrong answer, then Try again and Skip: it has its score, so the set goes on
m = ph.js("() => import('./js/train.js').then(({ train: { cur: c } }) => Promise.all([c, import('./js/core.js')])).then(([c, k]) => { const ok = c.ok ? [...c.ok.keys()] : [c.seq[0]], m = c.b.legal().filter(x => !k.mPro(x)).map(k.uci).find(u => !ok.includes(u)); return [m.slice(0, 2), m.slice(2, 4)]; })")
ph.move(*m); ph.until("() => [...document.querySelectorAll('#panel button')].some(b => b.textContent === 'Try again')", 8000, 50); ph.wait(900); check(not p.locator('dialog[open]').count(), 'the page scrolls under the finger: the end of the tap presses nothing', None); ph.tap_el(p.locator('#panel button', has_text='Try again'), 700); ph.tap_el(p.locator('#panel button', has_text='Skip'), 600)
check(T_('t.res') == [0, 0, 0] and T_('store.S.prefs.day.res') == [0, 0, 0], 'skipping after a miss counts as the miss', [T_('t.res'), T_('store.S.prefs.day.res')])
show(); nxt(); show(); why = T_('t.cur.pick'); check('The challenge of the day' in why and T_('t.cur.rep.r') > T_('store.S.lv.force') and (why in ph.text('#panel') or LONG()), 'the last one is the challenge', [why, ph.text('#panel')]); nxt(); ph.wait(300)
check("Today’s five are done" in ph.ask() and 'New ones tomorrow' in ph.ask() and T_('store.S.sets') == 1, 'the set has an end', [ph.ask(), ph.text('#panel')]); ph.shot('daily_done')
ph.tap_el(p.locator('#panel button', has_text='Five more'), 700); live(); check(p.locator('#filter').input_value() == 'mix' and T_('t.res.length') == 0, 'Five more is the mix', p.locator('#filter').input_value())
p.reload(); ph.wait(1000); live(); check(p.locator('#filter').input_value() == 'mix', 'the rest of the day, Train opens on the mix', None)
p.select_option('#filter', 'day'); ph.wait(500); check("Today’s five are done" in ph.ask() and T_('store.S.sets') == 1, "today's five stay done", ph.ask())
ph.later(24 * 60); ph.wait(900); live(); new = T_('store.S.prefs.day.five.map(f => f.id)'); check(p.locator('#filter').input_value() == 'day' and T_('t.res.length') == 0 and new != ids, 'back in the app the next day: five new ones', [new, ids])
check(not ph.errors, 'no errors on the page', ph.errors); ph.close(); done()
