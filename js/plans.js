// What to do once you are developed: one plan card per opening, then real games to play along with.
import { Board, BLACK, mFrom, mTo, mCap, sqOf, uci, say } from './core.js';
import { planOf, lossText, told } from './coach.js';
import { think } from './think.js';
import { store } from './store.js';
import { stage, h, pause, cap, num, $, toolBtn, seg, count, swap } from './stage.js';
import { icon } from './icons.js';
import { miniBoard } from './board.js';
import { sfx, haptic, celebrate } from './feel.js';

const a = (s, k = 'plan') => [sqOf(s.slice(0, 2)), sqOf(s.slice(2)), k];
// The order to build each setup in, with the reason for each move. The coach uses it until you are developed.
const FIANCHETTO = [['g7g6', 'Makes a home for the bishop on g7.'], ['f8g7', 'Looks down the long diagonal at d4.']];
export const SETUP = {
  london: [['d2d4', 'Takes the middle.'], ['c1f4', 'Get this bishop out before e3 shuts it in.'], ['e2e3', 'Holds d4 and frees your other bishop.'], ['g1f3', 'Covers e5 and gets you closer to castling.'], ['f1d3', 'Points at h7, where their king usually ends up.'], ['e1g1', 'King safe, rook in the game.'], ['c2c3', 'Keeps d4 solid.'], ['b1d2', 'Helps a later push to e4.']],
  d4: [['g8f6', 'Covers e4 and d5 right away.'], ...FIANCHETTO, ['d7d6', 'Stops a pawn push to e5 and opens your other bishop.'], ['e8g8', 'King safe, rook in the game.'], ['b8d7', 'Gets ready to push e5.']],
  e4: [['d7d6', 'Covers e5, so your knight can come to f6 safely.'], ['g8f6', 'Hits the pawn on e4.'], ...FIANCHETTO, ['e8g8', 'King safe, rook in the game.']]
};
export const OPEN = {
  london: {
    name: 'London', short: 'White', you: 'You are White', setup: 'Pawns to d4, e3 and c3. Bishops to f4 and d3. Knights to f3 and d2. Castle.', fen: 'r2q1rk1/pb1nbppp/1p2pn2/2pp4/3P1B2/2PBPN2/PP1N1PPP/R2Q1RK1 w - - 0 10', arrows: [a('f3e5'), a('f1e1', 'alt')],
    plans: [['Knight to e5', 'Your d4 pawn holds it. Then aim your queen at h7.'], ['Rook to e1, then push e4', 'Rook first. Push e4 without it and the pawn drops.'], ['Rook to the open file', 'When pawns trade and a file opens, get there first.']]
  },
  d4: {
    name: "King's Indian", short: 'Black, vs d4', you: 'You are Black, they opened d4', setup: 'Knight to f6, pawn to g6, bishop to g7, pawn to d6. Castle. Knight to d7.', fen: 'r1bq1rk1/pppnppbp/3p1np1/8/2PPP3/2N2N2/PP2BPPP/R1BQ1RK1 b - - 5 7', arrows: [a('e7e5'), a('f7f5', 'alt')],
    plans: [['Push e5', 'It hits d4, where your g7 bishop already aims.'], ['They push d5 past you?', 'The middle locks. Move the f6 knight, then push f5.'], ['They trade on e5?', 'Take back, then put a rook on the open file.']]
  },
  e4: {
    name: 'Pirc', short: 'Black, vs e4', you: 'You are Black, they opened e4', setup: "Same shape as your King's Indian, but play d6 first. Then knight to f6, g6, bishop to g7, castle.", fen: 'rnbq1rk1/ppp1ppbp/3p1np1/8/3PP3/2N2N2/PPP1BPPP/R1BQ1RK1 b - - 5 6', arrows: [a('c7c5'), a('e7e5', 'alt')],
    plans: [['Push c5 or e5', 'Both hit d4, where your g7 bishop points.'], ['Pick on their pieces', 'Pawns to a6 and b5 chase pieces off c4 and c3.'], ['They push e5 at your knight?', 'Trade pawns on e5 first, then move the knight.']]
  }
};
let games = null; const load = () => games ? Promise.resolve(games) : fetch('data/games.json').then(r => { if (!r.ok) throw new Error('games'); return r.json(); }).then(j => (games = j));

class Along { // play along with the winner of a real game
  constructor(g, back) { this.g = g; this.back = back; this.mv = g.mv.split(' '); this.hero = g.set === 'london' ? 0 : BLACK; this.live = true; const f = this.mv.findIndex((_, i) => (i % 2 ? BLACK : 0) === this.hero && (i >> 1) + 1 >= g.from); this.firstPly = f; const at = store.S.models[g.id] || 0; this.i = at > f && at < this.mv.length - 1 ? at : f; this.clean = 0; }
  leave() { this.live = false; }
  enter() { stage.own(this); stage.tools([toolBtn('All plans', 'arrow_back', () => { this.leave(); this.back(); })]); this.turn(true); }
  async turn(fresh) {
    const b = new Board(); for (let k = 0; k < this.i - 1; k++) b.play(this.mv[k]); const reply = b.find(this.mv[this.i - 1]); stage.loop(null, false); stage.bar(this.i - this.firstPly, this.mv.length - this.firstPly);
    const line = told(b, reply); stage.board.show(b, { flip: this.hero === BLACK }); stage.board.allow(-1); await pause(fresh ? 350 : 500); if (!this.live) return; b.make(reply); this.b = b; this.busy = false; this.tries = 0;
    stage.board.show(b, { last: [mFrom(reply), mTo(reply)] }); stage.ask(`${line} Move ${b.full}: what would you play?`);
    stage.panel({ title: fresh ? this.g.title + '.' : '', text: fresh ? `A real game, ${num(this.g.w)} against ${num(this.g.b)}. You play the winner's side.` : '', buttons: [{ t: 'Show the move', act: () => this.tell(null) }] }); stage.board.allow(this.hero);
  }
  async onMove(m) {
    if (this.busy) return; this.busy = true; const b = this.b, u = uci(m), want = this.mv[this.i], fine = (this.g.ok[this.i] || '').split(' '), before = b.fen(); stage.board.allow(-1); if (u === want) { this.clean++; this.cheer(m, 'good'); return this.tell('same'); }
    if (fine.includes(u)) { const j = planOf(b, m); this.cheer(m, 'ok'); return this.tell('fine', `${cap(say(b, m))} is sound too.${j ? ' ' + j.why : ''}`); }
    const said = say(b, m), c = b.clone(); c.make(m); stage.board.show(c, { last: [mFrom(m), mTo(m)] }); this.cheer(m, 'bad'); stage.ask(cap(said) + '.'); stage.panel({ tone: 'bad', title: 'Not this one.', text: 'Looking at what they do next.' }); let why = '';
    try { const r = await think(before, [u], { depth: 6, ms: 450 }); if (!this.live) return; const L = r.lines[0]; if (L) { why = lossText(new Board(before), new Board(before).find(u), L.pv, -L.score); const x = c.find(L.uci); if (x) stage.board.arrows([[mFrom(x), mTo(x), 'bad']]); } } catch { } if (!this.live) return;
    stage.panel({ tone: 'bad', title: 'That lets them off.', text: why, buttons: [{ t: 'Try again', main: true, act: () => { stage.board.show(this.b, {}); stage.board.allow(this.hero); stage.ask(`Move ${this.b.full}: what would you play?`); stage.panel({ buttons: [{ t: 'Show the move', act: () => this.tell(null) }] }); this.busy = false; } }, { t: 'Show the move', act: () => this.tell(null) }] });
  }
  // Right, fine or wrong, timed to the piece landing.
  cheer(m, tone) { const at = stage.board.lands() + .04, to = mTo(m); sfx(tone, { delay: at }); if (tone === 'bad') haptic('bad', at * 1000); stage.board.ring(to, tone === 'bad' ? 'bad' : 'good', at); if (tone === 'good') stage.board.burst(to, 'spark', at); }
  tell(how, extra) {
    this.busy = true; const b = this.b, m = b.find(this.mv[this.i]), j = planOf(b, m), said = say(b, m), note = this.g.notes[b.full], prev = b.find(this.mv[this.i]) && this.i ? this.mv[this.i - 1].slice(2, 4) : '', g0 = mCap(m) ? b.see(m) : 0, same = j && j.k === this.kind; this.kind = j ? j.k : ''; b.make(m); const over = b.over(); stage.board.allow(-1); stage.board.show(b, { last: [mFrom(m), mTo(m)] }); stage.ask(`In the game: ${said}.`);
    const plain = over === 'checkmate' ? 'Checkmate.' : mCap(m) && this.mv[this.i].slice(2, 4) === prev ? 'You take back.' : g0 > 250 ? 'That wins a piece.' : g0 > 60 ? 'That wins a pawn.' : b.inCheck() ? 'A check they have to answer.' : '';
    const last = this.i + 2 > this.mv.length - 1; store.act({ k: 'model', id: this.g.id, ply: last ? this.mv.length : this.i + 2 }); this.i += 2;
    stage.panel({ tone: how ? 'good' : '', title: how === 'same' ? (j && j.tier === 1 ? `Same move. ${j.name}.` : 'Same move.') : how === 'fine' ? 'Also good.' : j ? j.name + '.' : 'The game move.', text: [extra, note || (plain === 'Checkmate.' ? '' : same ? 'Same idea again. Keep pushing it.' : j ? j.why : plain)], buttons: last ? [{ t: 'Finish', main: true, act: () => this.end(over) }] : [{ t: 'Next', main: true, act: () => this.turn() }] });
  }
  end(over) { stage.bar(1, 1); celebrate('done'); stage.ask(over === 'checkmate' ? 'Checkmate.' : 'They resigned.'); stage.panel({ tone: 'good', title: this.g.title + '.', text: `That is one plan from start to finish, ${count(Math.ceil((this.mv.length - this.firstPly) / 2), 'move')} after development.`, buttons: [{ t: 'Back to plans', main: true, act: () => { this.leave(); this.back(); } }] }); }
}

export const plans = {
  cur: null,
  async enter() { if (this.cur && this.cur.paused) { const g = this.cur.g; this.cur = new Along(g, () => swap(() => this.home())); return this.cur.enter(); } this.home(); },
  leave() { if (this.cur) { this.cur.leave(); this.cur.paused = true; } $('#plans').hidden = true; },
  async home() {
    this.cur = null; stage.own(null); const box = $('#plans'); box.hidden = false;
    const pick = OPEN[store.S.prefs.open] ? store.S.prefs.open : 'london';
    box.replaceChildren(h('header', { class: 'lead' }, h('h1', {}, 'You are developed. Now what?'), h('p', {}, 'Pick your opening. Learn its three aims, then play a real game along.')),
      seg('opening', 'Your opening', Object.entries(OPEN).map(([k, x]) => [k, x.name, x.short]), pick, k => { store.pref('open', k); this.card(k); }), h('article'));
    return this.card(pick);
  },
  // One opening. Only this changes when you pick another one: the picker above it stays, so its color glides over.
  async card(pick) {
    const o = OPEN[pick], box = h('article', { class: 'open', id: 'o-' + pick }, h('div', { class: 'pic' }, miniBoard(o.fen, o.arrows, pick !== 'london')),
      h('div', { class: 'say' }, h('p', { class: 'you' }, h('b', {}, 'Setup. '), o.setup), h('h2', {}, 'Three aims'),
        h('ul', { class: 'aims' }, o.plans.map(([t, w]) => h('li', {}, h('b', {}, t), h('span', {}, w)))),
        h('div', { class: 'games', 'data-set': pick })));
    $('#plans > article').replaceWith(box);
    try { await load(); } catch { box.querySelectorAll('.games').forEach(g => g.replaceChildren(h('p', {}, 'The games did not load. Check your connection and open this tab again.'))); return; }
    box.querySelectorAll('.games').forEach(el => el.replaceChildren(h('h2', {}, 'Play along'), h('p', { class: 'small' }, 'Real games won with these aims. You play the winner.'), ...games.filter(g => g.set === el.dataset.set).map(g => {
      const n = g.mv.split(' ').length, at = store.S.models[g.id] || 0, done = at >= n; const first = (g.from - 1) * 2 + (g.set === 'london' ? 0 : 1), left = Math.ceil((n - Math.max(first, done ? first : at)) / 2);
      return h('button', { type: 'button', class: 'row', onclick: () => swap(() => { $('#plans').hidden = true; if (done) store.act({ k: 'model', id: g.id, ply: 0 }); this.cur = new Along(g, () => swap(() => this.home())); this.cur.enter(); scrollTo(0, 0); }) }, icon(done ? 'task_alt' : 'play_circle', 'lead'), h('span', {}, g.title), h('small', {}, done ? 'Done' : at ? `${count(left, 'move')} left` : `about ${Math.max(2, Math.round(left * .25))} min`));
    })));
  },
  onMove() { }
};
