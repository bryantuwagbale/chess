"""Every screen of the app, one after the other, with data that is hard on the layout: names as long as Chess.com allows,
four-digit ratings, every way a game can end, every label a move can get, the longest explanations. A screen fails on an
error, a missing file, or text a person can't read in full (tests/cut_text.js says what counts). Reduce Motion is on, so
nothing is halfway when it looks; the other tests cover motion. Each tab gets a phone of its own, side by side.
A picture of every screen lands in tests/out/screens_<tab>_<number>_<name>.png.

  python3 tests/browser/test_screens.py               every tab
  python3 tests/browser/test_screens.py plans climb   only these
  SHARP=1 python3 tests/browser/test_screens.py       pictures as sharp as the phone's, to show to someone
"""
import sys; from pathlib import Path; sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
import harness; from harness import *

ME, THEM, WIDE = 'Another-MadeUp-25-Letters', 'MadeUp-Name-Of-25-Letters', 'W' * 25
data = functools.cache(lambda name: json.loads((ROOT / 'data' / f'{name}.json').read_text()))
SCALE = 'device' if os.environ.get('SHARP') else 'css'

# The made-up games again, with hard names and ratings, ended in every way: [which game, my result, theirs, their name]
ENDS = [(0, 'win', 'resigned', THEM), (1, 'win', 'checkmated', WIDE), (2, 'timeout', 'win', THEM), (3, 'resigned', 'win', 'opp3'),
        (0, 'agreed', 'agreed', THEM), (1, 'abandoned', 'win', THEM), (2, 'checkmated', 'win', WIDE)]

def hard(i, base, mine, theirs, them):
    g = copy.deepcopy(FIX[base]); white = g['white']['username'] == USER; a, b = (g['white'], g['black']) if white else (g['black'], g['white'])
    a.update(username=ME, rating=1998 + i, result=mine); b.update(username=them, rating=2104 + i, result=theirs)
    score = '1/2-1/2' if mine == theirs else '1-0' if (mine == 'win') == white else '0-1'; why = {'timeout': 'on time', 'abandoned': 'as the game was abandoned'}.get(mine, 'by resignation')
    tags = {'White': g['white']['username'], 'Black': g['black']['username'], 'WhiteElo': g['white']['rating'], 'BlackElo': g['black']['rating'], 'Result': score,
            'Date': '2026.05.13', 'Link': f'https://www.chess.com/game/live/{2000 + i}', 'Termination': 'Game drawn by agreement' if mine == theirs else f'{ME if mine == "win" else them} won {why}'}
    for k, v in tags.items(): g['pgn'] = re.sub(rf'\[{k} "[^"]*"\]', f'[{k} "{v}"]', g['pgn'])
    g['pgn'] = re.sub(r'(1-0|0-1)\s*$', score, g['pgn']); return g

harness.FIX = [hard(i, *e) for i, e in enumerate(ENDS)]; harness.API = harness.API.replace(USER, ME.lower())

# ---- code that runs in the page
TODAY = '2026-05-13T15:00:00'  # always this day, so the screens don't change with the day the test runs
TOP = "(document.querySelector('dialog[open]') || document.body)"
# The board screens scroll by themselves. Where they stop, the sentence over the board is clear of the clock and the buttons are clear of the tabs.
AT_REST = """window.atRest = () => {
  const out = [], q = s => document.querySelector(s), clock = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--sat')) || 0; if (q('dialog[open]') || q('#stage').hidden) return out;
  const r = document.createRange(); r.selectNodeContents(q('#ask')); const top = Math.min(...[...r.getClientRects()].map(x => x.top)) + 3, b = [...document.querySelectorAll('#panel .acts button')].pop(), low = b ? b.getBoundingClientRect().bottom - q('nav').getBoundingClientRect().top : 0;
  if (top < clock) out.push({ what: 'is behind the clock', text: q('#ask').textContent, px: Math.round(clock - top) }); if (low > 0) out.push({ what: 'is a button behind the tabs', text: b.textContent, px: Math.round(low) }); return out; }"""
LOOK = '() => [...cutText(), ...atRest()]'
# go(look) runs without the pauses between moves; await look() lets the app draw and scroll, then looks.
FAST = """window.fast = async go => { const later = setTimeout, out = []; window.setTimeout = (f, ms, ...a) => later(f, 0, ...a); try { await go(async () => { await new Promise(r => later(r, 0)); out.push(...cutText(), ...atRest()); }); } finally { window.setTimeout = later; } return out; }"""
# Every step of the line after an answer, forward and back. Every move of a reviewed game.
STEPS = """() => fast(async look => { const { train } = await import('./js/train.js'), s = train.cur.story, n = s.o.steps.length; for (let i = 0; i < 2 * n; i++) { s.go(i < n ? i : 2 * n - 1 - i); await look(); } })"""
MOVES = """() => fast(async look => { const { review } = await import('./js/review.js'), g = review.game; for (let i = 0; i <= g.n; i++) { g.go(i); await look(); } })"""
# "See why" for every move that has it: both of its lines, step by step
WHY = """() => fast(async look => { const { review } = await import('./js/review.js'), g = review.game; for (let i = 1; i <= g.n; i++) { g.go(i); if (g.el.why.hidden) continue; for (let turn = 0; turn < 2; turn++) { if (!turn) g.why(); else { const b = document.querySelector('#panel .acts button:not(.main)'); if (!b) break; b.click(); } for (let k = 0; k < g.story.o.steps.length; k++) { g.story.go(k); await look(); } } g.show(); } })"""
# The longest reason under the cards after an answer, for a few positions of each kind, solved and shown
DAILY = """() => fast(async look => { const { train, Rep } = await import('./js/train.js'), cur = train.cur, get = n => fetch(`data/${n}.json`).then(r => r.json()), why = 'From your games: moved onto an attacked square.';
  cur.leave(); for (const n of ['free', 'safe', 'force', 'plan', 'hang']) for (const r of (await get(n)).slice(0, 9)) for (const show of [0, 1]) { const x = new Rep(r, { why, done() {} }); await x.start(); x.scored = null; x.first = 1; if (show) x.reveal(); else { const b = x.b, before = b.fen(), u = x.key(); x.played = [u]; if (x.seq) x.played = [...x.seq]; x.good(1, before, u, null, { ...x.now, at: 0 }); } const S = x.story; for (let i = 0; i < S.o.steps.length; i++) { S.go(i); await look(); } x.leave(); }
  train.cur = null; train.go(); await new Promise(r => setTimeout(r, 50)); })"""
# Goes to the start of the line and plays the last move there is that isn't the answer
TRY = """() => Promise.all([import('./js/train.js'), import('./js/core.js')]).then(([{ train: { cur: c } }, k]) => { c.story.go(0); const a = c.answer(c.home), L = new k.Board(c.home).legal().filter(m => k.uci(m) !== a); c.onMove(L[L.length - 1]); })"""
# Every move there is in that position, with its label, and the best reply to it
PTRIES = """() => fast(async look => { const { train: { cur: c } } = await import('./js/train.js'), { Board, uci } = await import('./js/core.js'), ready = async () => { const o = c.tries.off; await o.work; }; const L = new Board(c.home).legal(), step = Math.max(1, Math.floor(L.length / 8));
  for (let i = 0; i < L.length; i += step) { if (c.tries) c.tries.home(); await look(); if (uci(L[i]) === c.story.o.steps[1].u) continue; c.onMove(L[i]); await look(); await ready(); await look(); c.tries.answer(); await ready(); await look(); } if (!c.tries) c.onMove(L.find(m => uci(m) !== c.story.o.steps[1].u)); await ready(); })"""
# Moves you try in a review: from every third position the worst-sounding ones (a queen or a rook to anywhere), a few in a row, before and after their label
TRIES = """() => fast(async look => { const { review } = await import('./js/review.js'), { Board } = await import('./js/core.js'), g = review.game; let seed = 5; const pick = n => (seed = seed * 16807 % 2147483647) % n;
  for (let i = 0; i <= g.n; i += 3) { g.leave(); g.go(i); for (let j = 0; j < 3; j++) { const L = new Board((g.off ? g.off.g : g.g).fen[g.i]).legal(); if (!L.length) break; g.onMove(L[pick(L.length)]); await look(); if (g.off) await g.off.work; await look(); } } g.leave(); g.go(1); })"""
# Every move of every game in Plans: what they played, then what the winner played. No waiting between them.
ALONG = """() => fast(async look => { const { plans } = await import('./js/plans.js'), games = await fetch('data/games.json').then(r => r.json()), Along = plans.cur.constructor; plans.cur.leave();
  for (const g of games) { const x = plans.cur = new Along(g, () => plans.home()); for (x.i = x.firstPly; x.i < x.mv.length;) { await x.turn(x.i === x.firstPly); await look(); x.tell('same'); await look(); } x.end(x.b.over()); await look(); } })"""
# A hundred charts made up at random, the same ones each time: up or down, near the goal, past it, or past its date.
CHARTS = """() => fast(async look => { const { store } = await import('./js/store.js'), day = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10), fit = n => Math.max(200, Math.min(3200, n)); let seed = 7; const pick = n => (seed = seed * 16807 % 2147483647) % n;
  for (let i = 0; i < 100; i++) { for (const x of store.list('ratings')) store.del('ratings', x.id); let r = 200 + pick(2800); const ago = pick(3) * 20; for (let k = [1, 2, 5, 12][pick(4)]; k--;) { const d = day(-ago - k * 4); r = fit(r + pick(120) - 50); store.put('ratings', d, { d, t: Date.parse(d + 'T12:00'), r }); }
    store.pref('goal', fit(r + pick(900) - 300)); store.pref('by', day(pick(200) - 60)); await look(); } })"""
# A finished review for each of the games: every label in turn for both sides, scores from winning to lost and mate, three positions to practice
REVIEWS = """async ([games, me]) => {
  const { store } = await import('./js/store.js'), { Board, parsePGN, uci, mCap } = await import('./js/core.js'), { facts, saveReview } = await import('./js/analysis.js'), { CAUSES } = await import('./js/coach.js');
  const safe = await fetch('data/safe.json').then(r => r.json()), why = Object.keys(CAUSES), led = ['White plays knight takes bishop on g7 and comes out ahead by two pawns.', 'White plays queen takes pawn on f7, with checkmate to follow.', 'White answers knight to d5 and takes over.'];
  const { pack } = await import('./js/line.js');
  games.forEach((pgn, n) => {
    const g = parsePGN(pgn)[0], f = facts(g, me), b = new Board(g.start), mv = g.moves.map(m => m.uci), sc = [], bm = [], rp = {}, bl = {}, s2 = {}, tk = {}; let cl = '';
    mv.forEach((u, i) => { const k = 'KBEGFIMSX!RT'[(i >> 1) % 12], all = b.legal(), other = all.map(uci).find(x => x !== u), take = all.find(x => mCap(x)); cl += k; bm.push(!other || 'BFR!'.includes(k) ? '=' : other); sc.push([20, -90, 340, -1240, 29990, -29975, 0][i % 7]);
      if (other) { b.play(other); bl[i] = pack([other, ...b.legal().slice(0, 1).map(uci)]); b.unmake(); } b.play(u); rp[i] = pack(mv.slice(i + 1, i + 9)); if (k === 'R') s2[i] = -200; if (k === '!') tk[i] = { s: [29990, 400, -20][n % 3], won: ['', 'two knights for a rook', ''][n % 3], l: pack(mv.slice(i + 1, i + 9)) }; });
    const tp = [0, 1, 2].map(k => { const e = safe[n * 3 + k], x = new Board(e.f), cause = why[(n * 3 + k) % why.length]; if (e.l) x.play(e.l); const miss = x.legal().map(uci).find(u => u !== e.best);
      return { i: 20 + k, n: 24 + k, played: 'knight takes queen on f6', best: '', cause, drop: 30, rep: { ...e, id: 'm' + n + k, cause, why: led[k], miss, ml: miss, src: { vs: f.vs, d: f.d, n: 24 + k } } }; });
    saveReview(g, f, { tp, first: 12, full: { fv: 2, mv: mv.join(' '), sc: [...sc, 0], bm: bm.join(' '), cl, acc: [100, 88.8 - n % 7], elo: [1998, 2104], rp, bl, s2, tk } });
  });
}"""


class Walk(Phone):
    """The phone, plus screen(): get to a screen and look at all of it."""
    def __init__(self, tab, **phone):
        super().__init__(**{'motion': False, 'today': TODAY, **phone}); self.name, self.n, self.net, self.held, self.gone = tab, 0, 'fine', [], []
        self.p.set_default_timeout(5000); self.cx.add_init_script(f'window.cutText = {(ROOT / "tests" / "cut_text.js").read_text()};\n{AT_REST};\n{FAST}')
        self.p.on('response', lambda r: r.status >= 400 and r.url.startswith(BASE) and self.gone.append(f'missing file: {r.url[len(BASE):]}'))

    def _api(self, route):
        """Chess.com: 'fine', 'slow' (doesn't answer yet), 'down', 'nobody' (no such player) or 'new' (a player without games)."""
        u = route.request.url
        if self.net == 'slow': return self.held.append(route)
        if self.net == 'down': return route.abort()
        if self.net == 'nobody': return route.fulfill(status=404, body='{}')
        if self.net == 'new' and '/games/' in u: return route.fulfill(json={'archives': []} if u.endswith('/archives') else {'games': []})
        if u.endswith('/stats'): return route.fulfill(json={'chess_rapid': {'last': {'rating': 1998}, 'best': {'rating': 2104}}})
        super()._api(route)
    def answer(self, net):
        """Chess.com answers what it was asked while it was slow."""
        self.net = net; held, self.held = self.held, []
        for r in held: self._api(r)

    def screen(self, name, act, ready, sweep=None):
        """act() gets there, ready is the text to wait for. Then look at all of it.
        sweep: page code that goes through many states of this screen and returns what is wrong with any of them."""
        self.n += 1; bad = []; found = []; pic = f'screens_{self.name}_{self.n:02}_{re.sub("[^a-z0-9]+", "-", name.lower()).strip("-")}'
        look = lambda part='': (found.extend(self.js(LOOK if not part else '() => cutText()')), self.p.screenshot(path=str(OUT / f'{pic}{part}.png'), scale=SCALE))
        try:
            act()
            if not self.until(f'() => !document.getElementById("splash") && {TOP}.innerText.replace(/\\s+/g, " ").includes({json.dumps(ready)})', 9000, 30):
                bad.append(f'"{ready}" never shows, but: ' + ' '.join(self.js(f'() => {TOP}.innerText').split())[-300:])
            self.wait(120)
            if self.js("() => !!document.querySelector('dialog[open]') || !document.querySelector('#stage').hidden"): look()  # a sheet or the board: one screen, where the app stopped it
            else:  # a page: from its top to its end
                y = self.js('() => { const y = scrollY; scrollTo(0, 0); return y; }'); look()
                while at := self.js('() => { const y = scrollY; scrollBy(0, innerHeight - 160); return scrollY > y + 2 ? scrollY : 0; }'): look(f'_{at}')
                self.js('y => scrollTo(0, y)', y)
            if sweep: found += self.js(sweep)
        except Exception as e: bad.append('did not work: ' + ' '.join(str(e).split())[:300])
        if bad: self.js("() => document.querySelector('dialog[open]')?.close()")  # one failure doesn't trip up the screens after it
        bad += [f'"{t}" {w}, by {px} px' for t, w, px in dict.fromkeys((f['text'], f['what'], f['px']) for f in found)] + self.errors + self.gone; self.errors.clear(); self.gone.clear()
        check(not bad, f'{self.name.capitalize()}: {name}', bad[:6] + ([f'and {len(bad) - 6} more'] if len(bad) > 6 else []))

    # -- getting around
    def tab(self, name): self.p.locator(f'nav a[href="#{name}"]').click()
    def press(self, text, box='main', n=0): self.p.locator(f'{box} button', has_text=text).nth(n).click()
    def unfold(self, text): self.p.locator('main summary', has_text=text).click()
    def pick(self, name, value): self.js("([n, v]) => document.querySelector(`input[name=${n}][value='${v}']`).click()", [name, value])
    def about(self, key, text):
        self.screen(f'about {key}', lambda: self.p.locator(f'[data-info={key}]').first.click(), text); self.press('Got it', '#sheet'); self.until("() => !document.querySelector('dialog[open]')", 2000, 20)
    def keep(self, code, x=None):
        """Change what the phone has saved: code runs with store and x."""
        self.js("([code, x]) => import('./js/store.js').then(({ store }) => { new Function('store', 'x', code)(store, x); })", [code, x])
    def ready(self, ask=''):
        """The board takes a move, and the sentence over it says ask."""
        self.until(f"() => document.querySelector('#board').classList.contains('live') && document.querySelector('#ask').textContent.includes('{ask}')", 4000, 30)
    def play(self, u):
        self.move(u[:2], u[2:4])
        if u[4:]: self.p.locator('.promo button').first.click()


def train(w):
    p, by = w.p, {r['id']: r for k in ('free', 'safe', 'hang', 'force', 'plan') for r in data(k)}
    def show(r): w.force(r, 0); w.ready()
    def solve(r):
        show(r)
        for k, u in enumerate(r['sol'].split()[::2] if 'sol' in r else [r['best']]):
            if k: w.ready('finish it')
            w.play(u)
    def miss(r):
        show(r); fine = {x.split(':')[0] for x in r.get('ok', '').split()} | {r.get('best'), *r.get('sol', '').split()[:1]}; w.move(*next(m for m in w.legal() if ''.join(m) not in fine))

    w.screen('first time', lambda: w.go('train', 0), 'Ask the four questions in order')
    for k, t in {'loop': 'Ask them in this order', 'filter': 'Mix leans toward', 'q-safe': 'What does their', 'q-free': 'Is anything of theirs', 'q-force': 'Do you have a strong', 'q-plan': 'Give a quiet move a job'}.items(): w.about(k, t)
    w.screen('the menu', lambda: p.locator('#filter').click(), 'Mistakes'); p.keyboard.press('Escape'); w.wait(200)
    w.screen('knight forks', lambda: w.choose('filter', 'fork'), 'attacks two pieces at once')
    w.screen('the sprint', lambda: w.choose('filter', 'sprint'), 'Start the clock'); w.screen('a sprint', lambda: w.press('Start the clock'), 'End sprint')
    w.screen('a sprint, paused', lambda: w.js("() => import('./js/train.js').then(({ train: { sprint: s } }) => { s.left = 65e3; s.n = 128; s.stop(); })"), '128 solved so far')
    w.screen('a sprint, over', lambda: w.js("() => import('./js/train.js').then(({ train: { sprint: s } }) => { s.lost = Object.values(s.bank).flat().slice(0, 3); s.end('Three misses.'); })"), 'See the 3 misses')
    w.screen('no mistakes waiting', lambda: w.choose('filter', 'mine'), 'No mistakes waiting'); w.press('Back to the mix')
    for k in ('safe', 'free', 'force', 'plan'): w.screen(f'only {k}', lambda: w.choose('filter', k), 'Hint'); w.ready(); w.screen(f'a hint, {k}', lambda: w.press('Hint'), 'Show me')
    # how hard it was for real people: only a puzzle has a measured rating, and the others say so
    free = data('free'); hard = max(data('force'), key=lambda r: r['r'])
    for r, t in ((hard, f"Puzzle rating {hard['r']:,}"), (data('hang')[0], f"Puzzle rating {data('hang')[0]['r']:,}"), *((x, f"No puzzle rating. A player rated {x['rt']:,} {t}.") for x, t in (
            (next(r for r in free if r['g']), 'found this'), (next(r for r in free if not r['g']), 'got this wrong'), (data('safe')[0], 'got this wrong'), (data('plan')[0], 'found this')))):
        w.screen(f"how hard, {r['id']}", lambda: show(r), t)
    w.about('rating', 'comes from real people on Lichess')
    gone = [r['id'] for r in by.values() if not (r.get('r', 0) > 0 if 'sol' in r else r.get('rt', 0) > 0 and (r['t'] != 'free' or r.get('g') in (0, 1)))]
    check(not gone, 'Train: every position has a measured number', gone[:6])
    # the longest sentences and explanations there are, every step of the line that follows, and a promotion
    for i in ('f5Ld93FC328', 'fOndDlzP632', 'fpBtZQaIR39', 'sUXjxmjV829', 'seIjvDFgL29', 'l0b2ii', 'l0ZBda', 'l0hLtj', 'l0te5g', 'l0trVd', 'p4eK8QZdx14', 'p4sHxARNY20', 'pr3bOP3Td21'): w.screen(f'a right answer, {i}', lambda: solve(by[i]), 'Next position', STEPS)
    for i in ('f65ib6o2c29', 'fhD8JXDdV34', 'sUXjxmjV829', 'l0hLtj', 'p4eK8QZdx14'):
        w.screen(f'a wrong answer, {i}', lambda: miss(by[i]), 'Try again', STEPS); w.screen(f'the answer, {i}', lambda: w.press('Show me'), 'This one comes back later', STEPS)
    w.about('mat', 'How many points you are up or down')
    # moves tried after the answer: a few positions of each kind, each with a good, a bad and a quiet one
    for i in ('f5Ld93FC328', 'sUXjxmjV829', 'l0HYYW', 'p4eK8QZdx14'):
        w.screen(f'the answer, then a try, {i}', lambda: (show(by[i]), w.press('Hint'), w.press('Show me'), w.js(TRY)), 'Back to the puzzle', PTRIES)
    w.screen('halfway through a puzzle', lambda: (show(by['l0ZBda']), w.move('g1', 'h2')), 'Now finish it')
    w.screen('pick a piece', lambda: (show(by['fOndDlzP632']), w.move('g7', 'f8')), 'Your move')
    # a position from one of your own games
    w.keep("store.S.srs = {}"); w.js(REVIEWS, [[harness.FIX[1]['pgn']], ME])
    w.screen('a mistake of yours', lambda: (w.tab('climb'), w.tab('train'), w.choose('filter', 'mine')), 'Your game against')
    w.screen('no rating for your own game', w.ready, 'from your own game')
    w.screen('solved it now', lambda: (w.ready(), w.play(w.js("() => import('./js/train.js').then(m => m.train.cur.rep.best)"))), 'In the game you played', STEPS)
    w.screen('what you played', lambda: w.press('Your game'), 'In your game', STEPS); w.screen('the better move', lambda: w.press('The better move'), 'Your game', STEPS)
    r = by['s7Krwbx5E35']; show(r); m = next(u for u in map(''.join, w.legal()) if u != r['best']); r = {**r, 'miss': m, 'ml': m, 'cause': 'combo', 'why': 'White plays knight takes bishop on g7 and comes out ahead by two pawns.', 'src': {'vs': THEM, 'd': '2026-05-13', 'n': 24}}
    w.screen('the longest explanation', lambda: (show(r), w.press('Hint'), w.press('Show me')), 'Your game', STEPS)
    # a set of five, done
    w.keep("for (let i = 0; i < 24; i++) for (const t of ['safe', 'free', 'force', 'plan']) store.act({ k: 'rep', id: 'made' + i, t, r: 1400, ok: i % 3 ? 1 : 0 }); store.pref('streak', { last: '2026-05-12', n: 364 })")
    # today's five: with reviewed games, the reasons after every answer, the end, and the next day
    w.js("() => import('./js/train.js').then(({ train: t }) => { if (t.cur) t.cur.leave(); t.cur = null; t.day = null; t.res = []; })"); w.keep("store.S.reps = 50; store.pref('day', null)")
    w.screen("today's five", lambda: w.choose('filter', 'day'), 'made from your own games')
    w.screen("today's five, every reason, answered and shown", lambda: None, 'Hint', DAILY)
    for k in range(5): w.ready(); w.press('Hint'); w.press('Show me'); w.press('Next position')
    w.screen("today's five, done", lambda: None, 'New ones tomorrow'); w.screen('five more', lambda: w.press('Five more'), 'Hint')
    w.keep("store.pref('streak', { last: '2026-05-11', n: 1364 })"); w.screen('a free day', lambda: w.js("() => import('./js/train.js').then(({ train }) => { train.cur.leave(); train.cur = null; train.filter = 'day'; train.go(); })"), 'Yesterday was your free day')
    w.keep("store.pref('streak', { last: '2026-05-12', n: 364 }); store.pref('day', null)"); w.js("() => import('./js/train.js').then(({ train }) => { train.filter = 'mix'; train.day = null; })")
    for res, t in ([1] * 5, 'Five of five'), ([1, 1, 0, 1, 0.5], '3 of 5'), ([0] * 5, '0 of 5'):
        w.screen(f'set done, {t}', lambda: w.js("r => import('./js/train.js').then(({ train }) => { if (train.cur) train.cur.leave(); train.cur = null; train.res = r; train.summary(); })", res), t)
    w.cx.route('**/data/*.json', lambda r: r.abort()); w.screen('the positions did not load', lambda: p.reload(), 'did not load'); w.cx.unroute('**/data/*.json')
    w.screen('they load the second time', lambda: w.press('Try again'), 'Skip')


def plans(w):
    p, games = w.p, data('games'); fine = "() => import('./js/plans.js').then(({ plans: { cur } }) => [cur.mv[cur.i], ...(cur.g.ok[cur.i] || '').split(' ')])"
    def play(which): w.ready(); ok = w.js(fine); w.move(*next(m for m in w.legal() if which(''.join(m), ok)))
    w.go('train', 0); w.keep("store.act({ k: 'model', id: x[0], ply: 99 }); store.act({ k: 'model', id: x[1], ply: 17 })", [g['id'] for g in games[:2]])
    w.screen('London', lambda: w.tab('plans'), 'moves left')
    for k, t in ('d4', "King's Indian"), ('e4', 'Pirc'): w.screen(t, lambda: w.pick('opening', k), 'about')
    w.screen('play a game along', lambda: p.locator('#plans .row').first.click(), 'what would you play?')
    w.screen('a move that lets them off', lambda: play(lambda u, ok: u not in ok), 'That lets them off'); w.press('Try again')
    w.screen('a move that is also good', lambda: play(lambda u, ok: u in ok[1:]), 'Also good'); w.press('Next')
    w.screen('the same move', lambda: play(lambda u, ok: u == ok[0]), 'Same move'); w.press('Next')
    w.screen('show the move', lambda: w.press('Show the move'), 'In the game')
    w.screen('every move of every game', lambda: None, 'In the game', ALONG)
    w.screen('back to the list', lambda: w.press('Back to plans'), 'Done')
    w.cx.route('**/data/games.json', lambda r: r.abort()); w.screen('the games did not load', lambda: p.reload(), 'did not load')


def play(w):
    p = w.p; fen = "r => import('./js/core.js').then(({ Board }) => { const b = new Board(r.f); if (r.l) b.play(r.l); return b.fen(); })"
    def game(start, **g): w.js("""([start, g]) => Promise.all([import('./js/play.js'), import('./js/core.js')]).then(([{ play }, { Board }]) => { play.save({ id: 'made', set: 'london', lv: 1600, me: new Board(start).turn, mv: [], over: '', kept: 0, raid: 0, d: '2026-05-13', start, ...g }); play.resume(); })""", [start, g])
    def mine(start, a, b, **g): game(start, **g); w.ready(); w.js("() => import('./js/play.js').then(m => m.play.ready)"); w.move(a, b)  # moves once the engine has looked at the position
    w.screen('two doors', lambda: w.go('play', 0), 'Got 20 quiet minutes?'); w.about('bot', 'Each level makes mistakes'); w.pick('bot', 1600)
    for k in ('d4', 'e4', 'queen', 'rook'): w.screen(f'start from {k}', lambda: w.pick('set', k), 'Start')
    for v, t in {'w': 'Go again only if', 'l': 'Review it while', 't': 'Saved as a timeout', 'd': 'Review it while'}.items():
        w.screen(f'a rated game, {v}', lambda: (w.press('Yes, play rated'), w.pick('res', v), p.fill('#newr', '2104')), 'Rating after the game'); w.screen(f'saved, {v}', lambda: w.press('Save result'), t)
    w.press('No, play here')
    for k in ('london', 'd4', 'e4', 'queen', 'rook'):
        w.screen(f'a game, {k}', lambda: (w.pick('set', k), w.press('Start'), w.ready()), 'Your move'); w.screen(f'end it? {k}', lambda: w.press('End game'), 'You can review it'); w.press('Drop it')
    # What now?, for each kind of position
    for name, at in {'keep building': data('games')[0]['mv'], 'in check': 'rnbqk1nr/pppp1ppp/8/4p3/1b1P4/5N2/PPP1PPPP/RNBQKB1R w KQkq - 0 3', **{t: next(r for r in data(t) if r['id'] == i) for t, i in (('safe', 'sUXjxmjV829'), ('free', 'f5Ld93FC328'), ('force', 'l0hLtj'), ('plan', 'p4eK8QZdx14'))}}.items():
        if name == 'keep building': game('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', mv=at.split()[:6])
        else: game(at if isinstance(at, str) else w.js(fen, at))
        w.ready(); w.screen(f'what now, {name}', lambda: w.press('What now?'), 'Got it')
    # the hang guard, then every way a game ends
    w.screen('hold on', lambda: (mine('r1bqkbnr/ppp2ppp/2np4/4p3/2B1P3/5Q2/PPPP1PPP/RNB1K1NR w KQkq - 0 4', 'f3', 'f6')), 'Hold on'); w.screen('taken back', lambda: w.press('Take it back'), 'Good catch')
    w.screen('you won', lambda: mine('6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1', 'a1', 'a8'), 'You won')
    w.screen('they got you', lambda: game('rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 1 3'), 'They got you')
    w.screen('a draw', lambda: game('7k/8/8/8/8/6q1/8/7K w - - 0 1'), 'Always leave their king')
    w.screen('a queen mate', lambda: mine('7k/8/6K1/8/8/8/8/Q7 w - - 0 1', 'a1', 'a8', set='queen'), 'Again')
    game('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', mv=data('games')[0]['mv'].split()[:14]); w.ready()
    w.screen('end and review', lambda: w.press('End game'), 'End and review'); w.screen('reading the game', lambda: w.press('End and review'), 'Reading the game')
    w.screen('the review of a practice game', lambda: w.until("() => !!document.querySelector('#review .acc')", 40000, 100), 'Game review'); w.screen('its moves', lambda: w.press('Start review'), 'You: pawn to d4', MOVES)


def review(w):
    p = w.p; name = lambda who: (p.fill('#user', who), p.press('#user', 'Enter')); again = lambda: p.locator('.cc .two button').click(); sync = lambda code: w.js(f"() => import('./js/sync.js').then(({{ sync }}) => {{ {code} }})")
    w.screen('no name yet', lambda: w.go('review', 0), 'Type your Chess.com username')
    w.js('() => { window.__work = 2; }')  # a slow engine, so the screens that wait for it can be seen
    w.screen('how to copy a game', lambda: (w.unfold('Paste a game'), w.unfold('How to copy')), 'tap Share')
    w.screen('nothing pasted', lambda: w.press('Review it'), 'Paste a game first')
    w.screen('not a game', lambda: (p.fill('#pgn', 'This is not a game'), w.press('Review it')), 'does not read as a game')
    w.screen('which side', lambda: (p.fill('#pgn', harness.FIX[0]['pgn']), w.press('Review it')), 'Which side were you?')
    w.screen('reading a pasted game', lambda: w.press('White', '#pstate'), 'Reading your game'); w.screen('stopped', lambda: w.press('Stop'), 'Every game'); w.unfold('Paste a game')
    w.net = 'slow'; w.screen('loading', lambda: name(ME), 'Loading your games')
    w.screen('no such player', lambda: w.answer('nobody'), 'No Chess.com player is called')
    w.net = 'down'; w.screen('no answer', again, 'Chess.com did not answer')
    w.net = 'new'; w.screen('no games lately', again, 'No games in the last 7 days')
    w.net = 'fine'; w.screen('the first game is read', again, 'Reviewing 23 games')
    w.screen('another one first', lambda: p.locator('#cclist .row').nth(5).click(), 'Reviewing 23 games')
    w.js("() => Promise.all([import('./js/sync.js'), import('./js/review.js')]).then(([{ sync }, { review }]) => { review.want = ''; sync.stop(); })"); w.screen('waiting', lambda: None, '23 games waiting')
    w.screen('no background reviews', lambda: sync("sync.st.err = 'noengine'; sync.tell()"), 'did not load'); sync("sync.st.err = ''")
    played = lambda days: [g['pgn'] for g in reversed(w.chess.games) if g['end_time'] > w.chess.now() - days * DAY]
    w.js(REVIEWS, [played(8), ME]); w.screen('all reviewed', lambda: None, 'Last 7 days: 23 games, all reviewed')
    w.net = 'down'; w.screen('offline', again, 'list saved on your phone'); w.net = 'fine'
    w.screen('a game may be missing', lambda: (w.chess.asked(12), again()), 'when Chess.com updates its list')
    w.screen('ten more', lambda: w.press('Show 10 more'), 'Show all 23'); w.screen('the whole week', lambda: w.press('Show all'), 'Up to 10 older games')
    w.net = 'slow'; w.screen('loading older games', lambda: w.press('10 older games'), 'Loading older games')
    w.screen('older games did not load', lambda: w.answer('down'), 'Try again'); w.net = 'fine'; w.screen('reading older games', lambda: w.press('Try again'), '10 older games left'); w.js("() => import('./js/sync.js').then(({ sync }) => { sync.enough(); sync.stop(); })")
    w.js(REVIEWS, [played(30), ME]); w.screen('older games', lambda: w.press('10 older games'), '33 games, all reviewed'); w.js("() => import('./js/review.js').then(({ review }) => { review.home(); scrollTo(0, 0); })")
    home = lambda: p.locator('#review button[aria-label="All games"]').click()
    w.screen('a rival to choose', lambda: p.locator('#rival').click(), 'One player you want to beat'); long = max((g[s]['username'] for g in w.chess.games for s in ('white', 'black') if g[s]['username'] != ME), key=len)
    w.screen('a rival', lambda: (p.fill('#rname', long), p.press('#rname', 'Enter'), w.until("() => import('./js/rival.js').then(({ rival: r }) => !!r.saved().full)", 9000, 50)), 'How '); w.screen('a rival, further down', lambda: w.unfold('Choose someone else'), 'Their Chess.com username')
    w.net = 'down'; w.screen('a rival, offline', lambda: (w.js("() => import('./js/rival.js').then(({ rival: r }) => { r.put({ ...r.saved(), full: false }); r.look(); })"), w.wait(500)), 'did not answer'); w.net = 'fine'
    w.screen('someone you never played', lambda: (w.unfold('Choose someone else'), p.fill('#rname', 'nobody'), p.press('#rname', 'Enter'), w.wait(700)), 'No games in the last two years'); w.screen('a misspelled name', lambda: (w.unfold('Choose someone else'), p.fill('#rname', long + 'zz'), p.press('#rname', 'Enter'), w.wait(700)), 'Did you mean'); home(); w.wait(300)
    for i, (*_, end, _, _) in enumerate(ENDS):
        w.screen(f'summary, {end}', lambda: p.locator('#cclist .row').nth(i).click(), 'Game review'); w.screen(f'more labels, {end}', lambda: w.unfold('More labels'), 'Inaccuracy')
        w.screen(f'every move, {end}', lambda: w.press('Start review'), 'Next key move', MOVES)
        if not i:
            w.screen('a move you try', lambda: (w.js("() => import('./js/review.js').then(({ review: { game: g } }) => g.go(0))"), w.move('a2', 'a3') if w.piece_on('a2', 'wp') else None, w.until("() => import('./js/review.js').then(({ review: { game: g } }) => !!g.off?.cl[0])", 9000, 50)), 'Back to the game')
            w.screen('many moves you try', lambda: w.press('Back to the game'), 'Next key move', TRIES)
        if not i: w.screen(f'why, {end}', lambda: (w.js("() => import('./js/review.js').then(({ review: { game: g } }) => g.go(g.g.cl.search(/[MSX]/) + 1))"), w.press('See why')), 'Back to the game'); w.screen(f'why, every move, {end}', lambda: w.press('Back to the game'), 'Next key move', WHY)
        p.locator('#panel button[aria-label="Back to the summary"]').click(); home()
    # its three positions: solved, missed, shown
    w.screen('practice', lambda: (p.locator('#cclist .row').first.click(), w.press('Practice 3 positions')), 'Find better'); best = "() => import('./js/review.js').then(m => m.review.fix.rep.rep.best)"
    w.ready(); w.screen('fixed', lambda: w.play(w.js(best)), 'In the game you played'); w.press('Next position'); w.ready()
    w.screen('not fixed', lambda: w.move(*next(m for m in w.legal() if ''.join(m) != w.js(best))), 'Show me'); w.press('Show me'); w.press('Next position'); w.ready()
    w.screen('a hint', lambda: w.press('Hint'), 'Show me'); w.press('Show me'); w.screen('practiced', lambda: w.press('Next position'), 'fixed first try')
    w.keep("""store.put('reviews', 'bot', { t: 9, d: '2026-05-13', bot: 1600, vs: 'the 1600 bot', me: 'w', res: 'w', tp: [], fv: 2, mv: 'd2d4', sc: [0, 0], bm: '=', cl: 'K', acc: [null, 88] });
        for (const [id, vs, res, tp] of [['p1', x, 't', store.list('reviews')[0].tp], ['p2', x, 'a', []], ['p3', '', '?', []]]) store.put('reviews', id, { t: 8, d: '2026-05-13', vs, me: 'w', res, tp, left: 90 })""", WIDE)
    w.press('Back to the review'); w.screen('other games', home, '3 to fix'); w.screen('a game of one move', lambda: p.locator('.games:not(#cclist .games) .row', has_text='1600 bot').click(), 'over before it started')


def climb(w):
    p = w.p; name = lambda who: (p.fill('#ccu', who), p.press('#ccu', 'Enter')); clear = "for (const c of ['ratings', 'results', 'reviews']) for (const r of store.list(c)) store.del(c, r.id);"
    w.screen('first time', lambda: w.go('climb', 0), 'Who are you on Chess.com?')
    w.screen('no rating typed', lambda: w.press('Save'), 'Type a rating between')
    w.screen('a first rating', lambda: (p.fill('#rnow', '480'), w.press('Save')), '320 points to go')
    w.screen('everything open', lambda: (w.unfold('See or fix'), w.unfold('Where the positions')), 'Stockfish')
    for by, month in ('2027-08-31', 'August 2027'), ('2026-01-02', 'May 2026'):
        w.keep("store.pref('by', x)", by); w.screen(f'the calendar, {month}', lambda: p.locator('#by').click(), month); p.keyboard.press('Escape'); w.wait(200)
    w.screen("what's new", lambda: p.locator('#whatsnew').click(), 'Show me'); w.wait(350)
    for k in range(1, w.js("() => import('./js/news.js').then(m => m.NEWS.length)")): w.screen(f"what's new, page {k + 1}", lambda: (p.locator('#news .main').click(), w.wait(500)), 'Show me')
    p.locator('#news .main').click(); w.wait(300)
    # the chart: [what, ratings by day, goal, by]
    up = lambda a, b, n: {f'2026-{4 + (12 + k) // 30:02}-{(12 + k) % 30 + 1:02}': round(a + (b - a) * k / n) for k in range(n + 1)}
    for what, R, goal, by in (('long way to go', up(441, 480, 30), 800, '2027-03-31'), ('a week left', up(441, 760, 30), 800, '2026-05-20'), ('one day left', up(500, 790, 30), 800, '2026-05-14'), ('one point left', up(500, 799, 30), 800, '2026-08-13'), ('too late', up(441, 640, 30), 800, '2026-05-01'),
                              ('goal reached', up(700, 805, 30), 800, '2027-03-31'), ('reached on the last day', up(700, 850, 30), 800, '2026-05-14'), ('far past the goal', up(700, 1998, 30), 800, '2026-05-13'), ('past the goal and its date', up(1960, 1998, 30), 1900, '2026-05-01'), ('every rating over the goal', up(1200, 1400, 30), 800, '2026-08-13'), ('a goal just over a grid line', up(700, 940, 30), 1005, '2026-06-30'), ('the highest goal', {'2026-05-13': 480}, 3200, '2027-03-31'), ('four digits', up(1780, 1998, 30), 2100, '2026-08-13'), ('going down', up(1400, 700, 30), 1500, '2026-06-30'), ('one old rating', {'2026-01-02': 640}, 800, '2026-06-30'), ('one old rating, too late', {'2026-04-03': 640}, 800, '2026-03-14')):
        w.screen(f'chart, {what}', lambda: w.keep(clear + "for (const [d, r] of Object.entries(x[0])) store.put('ratings', d, { d, t: Date.parse(d + 'T12:00'), r }); store.pref('goal', x[1]); store.pref('by', x[2])", [R, goal, by]), 'reached' if max(R.values()) >= goal and what != 'going down' else 'to go',
                 """() => { const g = document.querySelector('.chart svg'), q = g.getBoundingClientRect(), out = []; for (const at of [0, .5, 1]) { g.dispatchEvent(new PointerEvent('pointermove', { clientX: q.left + q.width * at, clientY: q.top + 50 })); const t = document.querySelector('.tip'), r = t.getBoundingClientRect(), over = Math.max(-r.left, r.right - innerWidth); if (over > 1) out.push({ what: 'goes off the screen in .tip', text: t.textContent, px: Math.round(over) }); } g.dispatchEvent(new PointerEvent('pointerleave')); return out; }""")
    w.screen('a hundred other charts', lambda: None, 'See or fix the numbers', CHARTS)
    # how the last ten games ended
    for ends, t in {'wlwldwlwlw': 'No timeouts in your last 10', 'wlwldwlwlt': 'about', 'wlttdwttlw': 'well over 200', 'wwttdwwtww': 'You lost none', 'wltttwttlt': 'Half your games'}.items():
        w.screen(f'last ten games, {ends}', lambda: w.keep(clear + "[...x].forEach((res, i) => store.put('results', 'r' + i, { d: '2026-05-13', t: 1e12 - i, res }))", ends), t)
        got = w.js("() => [...document.querySelectorAll('#climb .ten i')].map(e => e.className.slice(2)).join('')"); check(got == ends[:10], f'last ten games, {ends}: the newest is on the left', got)
    said = w.js("() => { const c = s => getComputedStyle(document.querySelector(s)).backgroundColor.match(/\\d+/g).map(Number), [W, L, T] = ['.g-w', '.g-l', '.g-t'].map(x => c('.ten ' + x)); return [W[2] > W[0], L[0] > L[2], String(L) === String(T), document.querySelector('.tally').textContent]; }")
    check(said[:3] == [True] * 3 and said[3].startswith('2 wins8 losses (6 on time)'), 'Climb: wins are blue, losses red, on time too, and both are counted', said)
    w.about('gap', 'A game lost on time')
    # your games: twenty reviews, better than before and worse than before; the four questions and your levels
    for what, a in (('better', [71, 58]), ('worse', [58, 71])):
        w.screen(f'your games, {what}', lambda: w.keep("for (let i = 0; i < 20; i++) store.put('reviews', 'v' + i, { t: 1e12 - i, d: '2026-05-13', vs: 'opp1', me: 'w', res: 'l', tp: [], fv: 2, cl: i < 10 ? (x[0] > x[1] ? 'X' : 'XGXGXGXGXGXGXGXGXGXGXGX') : 'XGXGXGX', acc: [x[i < 10 ? 0 : 1], 70] }); store.pref('seenBest', x[0])", a), 'compared with the 10 before')
    # the mistakes you repeat: fewer than the ten before, and too few games to compare
    HAB = "for (let i = 0; i < 20; i++) { if (i >= x) { store.del('reviews', 'v' + i); continue; } store.put('reviews', 'v' + i, { t: 1e12 - i, d: '2026-05-13', vs: 'opp1', me: 'w', res: 'l', mv: 'd2d4', tp: (i < 10 ? i < 3 : i < 19) ? [{ i: 0, cause: 'guard', drop: 30 }, { i: 0, cause: 'mate', drop: 20 }] : [], fv: 2, cl: 'X', acc: [70, 70] }); } store.pref('seenBest', x)"
    w.screen('mistakes you repeat', lambda: w.keep(HAB, 20), '9 in the 10 before'); got = w.js("() => [...document.querySelectorAll('.repeats .hbar b')].map(e => e.textContent)"); check(got == ['3/10', '3/10', '0/10'], 'Climb: each habit has its number of games', got)
    w.about('habits', 'This counts games'); w.screen('mistakes you repeat, few games', lambda: w.keep(HAB, 7), 'After 13 more'); w.keep(HAB, 20)
    w.screen('the four questions', lambda: w.keep("for (let i = 0; i < 24; i++) ['safe', 'free', 'force', 'plan'].forEach((t, k) => store.act({ k: 'rep', id: 'made' + i, t, r: 1800, ok: k > 1 ? 1 : i % 3 ? 0 : 1 }))"), 'since you started')
    w.about('scores', 'How often you solved'); w.about('level', 'The difficulty you work at')
    # backup
    backup = w.js("() => import('./js/store.js').then(({ store }) => JSON.stringify(store.backup()))"); put = lambda text: p.locator('.backup input[type=file]').set_input_files({'name': 'backup.json', 'mimeType': 'application/json', 'buffer': text.encode()})
    w.screen('not a backup', lambda: put('{}'), "isn't a Chess Trainer backup"); w.screen('replace this progress?', lambda: put(backup), 'Replace this device'); w.screen('kept', lambda: w.press('Cancel'), 'Kept what this device has')
    w.screen('restored', lambda: (put(backup), w.press('Replace')), 'Restored the backup')
    # with a Chess.com name
    w.keep(clear + "store.pref('goal', 800); store.pref('by', '2027-03-31')"); w.net = 'slow'; w.screen('loading', lambda: (w.tab('train'), w.tab('climb'), name(ME)), 'Loading your rating')
    w.screen('no such player', lambda: w.answer('nobody'), 'Tap Change to fix it'); w.net = 'down'; w.screen('no answer', lambda: (w.press('Change'), name('opp1')), 'Check your connection')
    w.net = 'fine'; w.js(REVIEWS, [[g['pgn'] for g in harness.FIX], ME]); w.keep(clear); w.screen('your Chess.com', lambda: (w.press('Change'), name(ME)), 'Updated just now'); w.screen('its numbers', lambda: w.unfold('See or fix'), 'May 13')
    w.screen('change the name', lambda: w.press('Change'), 'Cancel'); w.press('Cancel'); w.screen('goal reached', lambda: w.keep("store.pref('goal', 1900)"), 'Aim for')


TABS = {f.__name__: f for f in (train, plans, play, review, climb)}
def walk(tab):
    w = None; t0 = time.time()
    try:
        for old in OUT.glob(f'screens_{tab}_*.png'): old.unlink(missing_ok=True)
        w = Walk(tab); TABS[tab](w)
    except Exception as e: check(False, f'{tab.capitalize()}: got through every screen', ' '.join(str(e).split())[:400])
    finally:
        if w: w.close(); print(f'{tab}: {w.n} screens in {time.time() - t0:.0f} s', flush=True)

if __name__ == '__main__':
    each = [threading.Thread(target=walk, args=(t,)) for t in ([a for a in sys.argv[1:] if a in TABS] or TABS)]
    for t in each: t.start()
    for t in each: t.join()
    done()
