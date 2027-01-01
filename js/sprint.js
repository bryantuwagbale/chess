// The sprint: as many positions as you can in three minutes, easy ones first, and three misses end it. You play against your own best.
// Your levels, your mistakes and the days in a row never change here, because speed rewards guessing. train.js puts it on the stage.
import { Board, BLACK, mFrom, mTo, say } from './core.js';
import { told } from './coach.js';
import { TIME, LIVES, pick, right, clock } from './deal.js';
import { store } from './store.js';
import { stage, h, $, pause, count } from './stage.js';
import { sfx, haptic, celebrate } from './feel.js';
import { icon } from './icons.js';

export class Sprint {
  // bank: every position by kind. fix(r, title, done): shows one you missed without the clock, and returns it
  constructor(bank, fix) { this.bank = bank; this.fix = fix; this.state = 'intro'; this.shown = new Set(); this.turn = 0; this.hide = () => { if (document.hidden) this.stop(); }; }
  get busy() { return this.state !== 'intro' && this.state !== 'over'; }
  // ---- on and off the stage
  enter() { if (this.rep) return this.misses(this.at); ({ intro: () => this.intro(), paused: () => this.paused(), over: () => this.over() })[this.state](); }
  leave() { this.stop(true); if (this.rep) this.rep.leave(); }
  onMove(m) { if (this.rep) return this.rep.onMove(m); if (this.state === 'run') this.play(m); }

  intro() {
    const P = store.S.prefs.sprint; this.state = 'intro'; stage.loop(null); stage.board.allow(-1); this.left = TIME; this.n = 0; this.lost = []; this.hud(); stage.ask('Three-minute sprint.');
    stage.panel({ title: P ? `Your best is ${P.best}.` : 'How many can you solve?', text: ['Three minutes, easy ones first. Three misses end it.', 'Your levels stay as they are.'], buttons: [{ t: 'Start the clock', main: true, act: () => this.start() }] });
  }
  start() { this.left = TIME; this.n = 0; this.k = 0; this.lost = []; this.go(); }
  go() {
    this.state = 'run'; this.at = performance.now(); document.addEventListener('visibilitychange', this.hide); clearInterval(this.timer); this.timer = setInterval(() => this.tick(), 100);
    stage.loop(null); stage.panel({ buttons: [{ t: 'End sprint', act: () => this.end('Sprint ended.') }] }); this.next();
  }
  tick() { const now = performance.now(); this.left -= now - this.at; this.at = now; this.hud(); if (this.left <= 0) this.end('Time\u2019s up.'); }
  halt() { clearInterval(this.timer); document.removeEventListener('visibilitychange', this.hide); this.turn++; stage.board.allow(-1); }
  // A call, another app or another tab: the clock stops. You go on with another position, so looking at this one longer is no use.
  stop(away = false) { if (this.state !== 'run') return; this.tick(); if (this.state !== 'run') return; this.halt(); this.state = 'paused'; if (!away) this.paused(); }
  paused() { stage.loop(null); stage.board.allow(-1); stage.board.arrows([]); this.hud(); stage.ask('Paused.'); stage.panel({ title: `${clock(this.left)} left.`, text: [`${this.n} solved so far. You go on with a new position.`], buttons: [{ t: 'Keep going', main: true, act: () => this.go() }, { t: 'End sprint', act: () => this.end('Sprint ended.') }] }); }

  // ---- one position after the other
  async next() {
    const id = ++this.turn, r = this.r = pick(this.bank, this.n, this.k++, this.shown); if (!r) { this.shown.clear(); return this.next(); } this.shown.add(r.id); this.step = 0;
    const b = this.b = new Board(r.f), m = r.l ? b.find(r.l) : 0; this.hero = m ? b.turn ^ 8 : b.turn; stage.board.arrows([]); stage.board.fresh = true; stage.board.show(b, { flip: this.hero === BLACK }); stage.board.allow(-1);
    stage.ask(m ? `${told(b, m)} Your move.` : 'Your move.'); if (m) { await pause(200); if (id !== this.turn) return; b.make(m); stage.board.show(b, { last: [mFrom(m), mTo(m)] }); } stage.board.allow(this.hero);
  }
  async play(m) {
    const id = this.turn, { r, b } = this, ok = right(r, b, m, this.step), to = mTo(m), home = b.clone(); stage.board.allow(-1); b.make(m); stage.board.show(b, { last: [mFrom(m), to] }); const at = stage.board.lands() + .04;
    if (!ok) {
      this.lost.push(r); this.hud(); sfx('bad', { delay: at }); haptic('bad', at * 1000); stage.board.ring(to, 'bad', at); await pause(450); if (id !== this.turn) return;
      const best = home.find(r.sol ? r.sol.split(' ')[this.step] : r.best); stage.board.show(home, { last: [] }); if (best) { stage.ask(`The move was ${say(home, best)}.`); stage.board.arrows([[mFrom(best), mTo(best), 'best']]); }
      if (this.lost.length >= LIVES) { await pause(900); return id === this.turn && this.end('Three misses.'); } await pause(900); return id === this.turn && this.next();
    }
    stage.board.ring(to, 'good', at); sfx(ok === 'done' ? 'good' : 'ok', { delay: at, streak: Math.min(this.n, 6) }); if (ok === 'done') { this.n++; this.hud(); await pause(380); return id === this.turn && this.next(); }
    await pause(260); if (id !== this.turn) return; const x = b.find(r.sol.split(' ')[this.step + 1]); stage.ask(`${told(b, x)} Now finish it.`); b.make(x); this.step += 2; stage.board.show(b, { last: [mFrom(x), mTo(x)] }); stage.board.allow(this.hero);
  }

  // ---- the end
  end(why) {
    this.halt(); this.state = 'over'; this.why = why; const P = store.S.prefs.sprint, was = P ? P.best : 0; this.was = P ? was : -1; this.new = this.n > was; this.i = 0;
    store.pref('sprint', { best: Math.max(was, this.n), last: this.n, n: (P ? P.n : 0) + 1 }); if (this.new) celebrate('best'); else sfx('done'); this.over();
  }
  over() {
    const { n, lost, was } = this; stage.loop(null); stage.board.arrows([]); stage.board.allow(-1); this.hud(); stage.ask(this.why);
    stage.panel({ tone: this.new ? 'good' : 'ok', title: `${n} solved.`, text: [this.new ? (was > 0 ? `A new best. The old one was ${was}.` : 'That\u2019s the number to beat.') : n && n === was ? 'The same as your best.' : was > 0 ? `Your best is ${was}.` : 'Take your time with the first ones. They are easy.'],
      buttons: [{ t: 'Go again', main: true, act: () => this.start() }, lost.length && { t: lost.length > 1 ? `See the ${lost.length} misses` : 'See the miss', act: () => this.misses(0) }].filter(Boolean) });
  }
  // The ones you missed, without the clock: with hints and explanations, as in a set.
  misses(i) {
    if (this.rep) this.rep.leave(); this.rep = null; this.at = i; if (i >= this.lost.length) { this.state = 'over'; return this.over(); } this.state = 'fix';
    this.rep = this.fix(this.lost[i], this.lost.length > 1 ? `Miss ${i + 1} of ${this.lost.length}.` : '', () => this.misses(i + 1)); this.rep.start();
  }
  // Over the board: the clock, how many are solved, and the misses.
  hud() {
    const w = $('#walk'); w.hidden = false; let e = w.querySelector(':scope > .sprint'); if (!e || w.children.length !== 1) { w.replaceChildren(e = h('div', { class: 'sprint' }, icon('timer'), h('b', { class: 'time' }), h('span', { class: 'n' }), h('span', { class: 'lives' }, Array.from({ length: LIVES }, () => h('i', {}))))); }
    const t = clock(this.left), set = (q, x) => { const y = e.querySelector(q); if (y.textContent !== x) y.textContent = x; }; set('.time', t); set('.n', `${this.n} solved`); e.classList.toggle('late', this.left <= 10e3 && this.state === 'run');
    e.querySelectorAll('.lives i').forEach((x, i) => x.classList.toggle('gone', i < this.lost.length)); const say = `${count(this.n, 'position')} solved, ${count(this.lost.length, 'miss', 'misses')}`; if (w.getAttribute('aria-label') !== say) w.setAttribute('aria-label', say);
  }
}
