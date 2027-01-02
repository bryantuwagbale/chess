// Five-rep sets. The app never says whether there is a tactic, because a real game does not either.
import { Board, BLACK, P, K, VAL, NAMES, mFrom, mTo, mCap, uci, say, sqName } from './core.js';
import { threats, threatText, gains, freeText, planOf, lossText, list, told, whyWinnable, CAUSES } from './coach.js';
import { buildSteps, settle, withTail, lineTally, fixText } from './line.js';
import { Story } from './story.js';
import { PuzzleTry } from './puzzletry.js';
import { picker, set } from './menu.js';
import { Sprint } from './sprint.js';
import { rival } from './rival.js';
import { knightFork } from './deal.js';
import { think } from './think.js';
import { store, today } from './store.js';
import { plan as makeDay, run, weak, match, said, from } from './daily.js';
import { stage, h, pause, cap, num, $, info, who } from './stage.js';
import { sfx, haptic, celebrate, floatUp } from './feel.js';
import { icon } from './icons.js';
import { opened } from './opening.js';
let streak = 0; // positions solved on the first try in a row, this session
// Days in a row with a finished set, counting today. Returns { n, free: yesterday was missed and didn't count }.
function days() { const was = store.S.prefs.streak || {}, now = run(was, today()); if (now.last !== was.last) store.pref('streak', now); return { n: now.n, free: now.free && Date.parse(now.last) - Date.parse(now.free) === 864e5 }; }

export const Q = {
  safe: ['Safe?', 'Their last move attacks something. Find it before you plan anything.'], free: ['Free?', 'Something of theirs has no real guard. Scan every piece.'],
  force: ['Force?', 'Look at every check, then every capture. One of them is strong.'], plan: ['Plan?', 'Nothing of yours can be taken for free. Give a quiet move a job: a pawn break, a better square, an open file.']
};
const ICON = { safe: 'shield', free: 'redeem', force: 'swords', plan: 'route' };
const FILES = { plan: ['plan'], safe: ['safe'], free: ['free', 'hang'], force: ['force'] }, bank = {}; let loading = null;
const get = n => fetch(`data/${n}.json`).then(r => { if (!r.ok) throw new Error(n); return r.json(); });
export function loadBank() { return loading ||= Promise.all(Object.entries(FILES).map(([t, f]) => Promise.all(f.map(get)).then(a => { bank[t] = a.flat(); }))).catch(e => { loading = null; throw e; }); }
const anyBank = () => new Promise((ok, no) => { loadBank().then(ok, no); const t = setInterval(() => { if (Object.keys(bank).length) { clearInterval(t); ok(); } }, 60); setTimeout(() => clearInterval(t), 3e4); });

let forks = null; // the knight forks among all puzzles, picked out once
const pool = t => t !== 'fork' ? bank[t] : bank.force && bank.free ? forks ||= [...bank.force, ...bank.free].filter(knightFork) : null;
const mean = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : .6;
const BASE = { plan: .36, safe: .24, free: .18, force: .22 };
let recent = [], setTurn = 0;
export const dueCount = () => Object.values(store.S.srs).filter(c => c.due <= Date.now()).length;
function pickRep(filter, slot) {
  const S = store.S, now = Date.now(), all = Object.entries(S.srs);
  const back = all.filter(([id, c]) => (c.due <= now || filter === 'mine') && (filter === 'mix' || filter === 'mine' || c.t === filter) && !recent.includes(id)).sort((a, b) => (b[1].rep ? 1 : 0) - (a[1].rep ? 1 : 0) || a[1].due - b[1].due);
  const find = ([id, c]) => c.rep || (bank[c.t] || []).find(r => r.id === id);
  if (back.length && (filter === 'mine' || slot === 1 || slot === 3)) { const r = find(back[0]); if (r) return r; }
  if (filter === 'mine') return null;
  let t = filter; if (t === 'mix' && S.reps < 5 && Object.keys(bank).length === 4) t = ['plan', 'safe', 'free', 'plan', 'force'][S.reps]; if (t === 'mix') {
    const last2 = recent.slice(-2).map(id => id[0]), w = Object.keys(bank).map(k => [k, BASE[k] * (1.6 - mean(S.hist[k].slice(-12))) * (last2.length === 2 && last2.every(x => x === kindChar(k)) ? .15 : 1)]);
    let r = Math.random() * w.reduce((a, x) => a + x[1], 0); t = w[0][0]; for (const [k, v] of w) { r -= v; if (r <= 0) { t = k; break; } }
  }
  const L = pool(t); if (!L) return null; const seen = new Set(S.seen); let c = L.filter(r => !seen.has(r.id)); if (c.length < 8) c = L.filter(r => !recent.includes(r.id));
  if (t === 'plan') { const s = ['london', 'e4', 'd4'][setTurn++ % 3], q = c.filter(r => r.set === s); if (q.length) c = q; }
  const lv = S.lv[t === 'fork' ? 'force' : t]; return c.map(r => [r, Math.abs(r.r - lv) - (r.own ? 60 : 0) + Math.random() * 140]).sort((a, b) => a[1] - b[1])[0]?.[0];
}
const THEMES = [['backRank', 'back-rank mate'], ['smothered', 'smothered mate'], ['mateIn', 'mate'], ['fork', 'a fork'], ['skewer', 'a skewer'], ['discovered', 'a discovered attack'], ['trapped', 'a trapped piece'], ['capturingDefender', 'take the guard'], ['deflection', 'a deflection'], ['pin', 'a pin'], ['hanging', 'a loose piece']];
const themeOf = th => { const t = THEMES.find(([k]) => new RegExp(k).test(th || '')); return t ? `Found it: ${t[1]}.` : 'Found it.'; };
const kindChar = k => ({ plan: 'p', safe: 's', free: 'f', force: 'l' })[k];
export const parseOk = s => new Map(s.split(' ').filter(Boolean).map(x => { const [u, l] = x.split(':'); return [u, +(l || 0)]; }));

const worth = v => v >= 850 ? 'a queen' : v >= 480 ? 'a rook' : v >= 280 ? 'a piece' : v >= 90 ? 'a pawn' : '';
export function tacticText(rep, b, m) { // b before the winning move
  const th = rep.th || '', us = b.turn, me = NAMES[b.b[mFrom(m)] & 7]; b.make(m); let hits = [];
  for (let s = 0; s < 120; s++) { if (s & 0x88) { s += 7; continue; } const p = b.b[s]; if (p && (p & 8) !== us && b.hits(mTo(m), s)) { const t = p & 7; if (t === K || VAL[t] > VAL[b.b[mTo(m)] & 7] + 50 || (t > P && !b.attackers(s, us ^ 8).length)) hits.push(`the ${NAMES[t]} on ${sqName(s)}`); } }
  const mate = b.inCheck() && !b.legal().length; b.unmake();
  if (/mateIn1/.test(th) || mate) return /backRank/.test(th) ? 'Back-rank mate. The king had no way off the last row.' : /smothered/.test(th) ? 'Smothered mate. Their own pieces boxed the king in.' : 'Checkmate. Looking at every check first finds these.';
  if (/mateIn/.test(th)) return 'Forced mate. Each check left them one way to go.';
  if (/fork/.test(th) && hits.length > 1) return `Fork: your ${me} on ${sqName(mTo(m))} hits ${list(hits)} at once.`;
  if (/skewer/.test(th)) return 'Skewer: the piece in front has to move, and you take the one behind it.';
  if (/discovered/.test(th)) return 'Discovered attack: moving one piece opened the line for another.';
  if (/trapped/.test(th)) return 'Trapped: their piece has no safe square left.';
  if (/capturingDefender/.test(th)) return 'You took the guard, so what it protected falls.';
  if (/deflection/.test(th)) return 'You pulled a guard away from its job.';
  if (/pin/.test(th)) return 'Pin: one of their pieces cannot move without losing what stands behind it.';
  if (/hanging/.test(th)) { const g = gains(b)[0]; if (g) return freeText(b, g); }
  const seq = (rep.sol || '').split(' '), c = b.clone(), m0 = c.material(us); for (const u of seq) c.play(u); const w = worth(c.material(us) - m0); return w ? `It wins ${w} by force.` : 'It is the one move that keeps a winning attack going.';
}

// One exercise on the stage. done(result) when the player taps Next position.
// After every answer the line that follows is shown as a story: step through it move by move.
export class Rep {
  constructor(rep, { done, title = '', tail = 'Your move.', skip = true, why = '', note = '', tip = '', scored = null, quiet = false } = {}) { this.quiet = quiet; /* it changes no level and comes back in no later set */ this.tip = tip; this.pick = why; /* why it was picked, said after the answer: before it, that would give it away */ this.note = note; this.scored = scored; this.rep = rep; this.done = done; this.title = title; this.tail = tail; this.skip = skip; this.hints = 0; this.first = null; this.live = true; this.wrong = 0; this.story = null; this.view = 0; }
  leave() { this.live = false; this.hush(); }
  hush() { if (this.tries) { this.tries.stop(); this.tries = null; } if (this.story) { this.story.stop(); this.story = null; } }
  async start() {
    const r = this.rep, b = new Board(r.f); this.seq = r.sol ? r.sol.split(' ') : null; this.k = 0; this.ok = r.ok ? parseOk(r.ok) : null; this.played = [];
    const lm = r.l ? b.find(r.l) : 0, hero = lm ? b.turn ^ 8 : b.turn; this.hero = hero; this.them = hero === BLACK ? 'White' : 'Black';
    this.intro = lm ? told(b, lm) : ''; this.lead = (this.title ? this.title + ' ' : '') + this.intro; this.last = lm ? [mFrom(lm), mTo(lm)] : []; this.now = { last: this.last, head: this.intro };
    stage.loop(null); stage.board.show(b, { flip: hero === BLACK }); stage.board.allow(-1); stage.ask(this.lead || this.tail); this.idle();
    if (lm) { await opened; await pause(420); if (!this.live) return; b.make(lm); } this.b = b; this.home = b.fen(); stage.board.show(b, { last: this.last }); this.turn();
  }
  turn(t) { stage.ask(t || `${this.lead} ${this.tail}`.trim()); stage.board.allow(this.hero); this.busy = false; }
  // How hard this one was for real people. Only what was measured (tools/ratings.mjs): a puzzle has Lichess's rating, a position from a
  // real game has the player who was there. Your own positions have neither, and say so.
  rate() {
    const r = this.rep; if (r.src) return ['No puzzle rating. It\u2019s from your own game.']; if (r.sol) return ['Puzzle rating ', h('b', {}, num(r.r))];
    return r.rt ? ['No puzzle rating. ', h('span', {}, 'A player rated ', h('b', {}, num(r.rt)), ` ${r.t === 'plan' || r.g ? 'found this' : 'got this wrong'}.`)] : null;
  }
  idle() { stage.panel({ rate: this.rate(), small: this.tip && !this.hints ? this.tip : !this.rep.src && store.S.reps < 3 && !this.hints ? 'Ask the four questions in order, then move a piece.' : this.hints ? '' : this.note, buttons: [{ t: this.hints ? 'Show me' : 'Hint', act: () => this.hint() }, this.skip && { t: 'Skip', act: () => this.finish(null) }].filter(Boolean) }); }
  key() { return this.seq ? this.seq[this.k] : this.rep.best; }
  hint() {
    if (!this.b || this.busy) return; const t = this.rep.t; this.hints++;
    if (this.hints === 1) { stage.loop(t); stage.panel({ title: Q[t][0], text: this.rep.cause ? CAUSES[this.rep.cause][1] : Q[t][1], buttons: [{ t: 'Show me', act: () => this.hint() }] }); if (t === 'safe') { const T = threats(this.b, 150)[0]; if (T) stage.board.marks([[T.to, 'warn']]); } return; }
    this.score(0); this.reveal();
  }
  score(v) { if (this.first !== null) return; this.first = v; const r = this.rep; if (!this.quiet) store.act({ k: 'rep', id: r.id, t: r.t, r: r.r || 650, ok: v }); if (this.scored) this.scored(v); }
  // The level for this kind of question moved: float the change off its chip, +12 in green or -8 in red.
  react(t, lv0) { const d = Math.round(store.S.lv[t] - lv0); if (d) floatUp(document.querySelector(`#loop li[data-q="${t}"]`), `${d > 0 ? '+' : '−'}${Math.abs(d)}`, d > 0 ? 'good' : 'bad'); }
  // ---- after the answer: any move can be tried, for either side. The next move of the line steps forward.
  onTry(m) {
    const st = this.story, { play, steps } = st.o, i = st.i, u = uci(m); if (steps[i + 1] && steps[i + 1].u === u) return st.go(i + 1);
    const mv = [...play.pre, ...steps.slice(1, i + 1).map(s => s.u)]; st.pause(); if (!store.S.prefs.tried) store.pref('tried', 1);
    this.tries = new PuzzleTry({ id: this.rep.id, me: this.hero === BLACK ? 'b' : 'w', st: play.st, mv: mv.join(' '), bm: [...mv.map(() => '-'), this.answer(steps[i].fen) || '-'].join(' ') }, { seen: play.seen, back: () => { this.tries = null; st.resume(); stage.loop(...this.lit); } });
    this.tries.start(m);
  }
  // The right move in a position of the exercise, so that a try of it is never called second best.
  answer(fen) { const b = new Board(this.home); for (const [i, u] of (this.seq || [this.rep.best]).entries()) { if (!(i % 2) && b.fen() === fen) return u; b.play(u); } return ''; }
  async onMove(m) {
    if (this.tries) return this.tries.onMove(m); if (this.story && this.story.o.play) return this.onTry(m);
    if (this.busy) return; this.busy = true; const b = this.b, u = uci(m), r = this.rep; stage.board.allow(-1);
    const before = b.fen(), ctx = { ...this.now, at: this.played.length }, job = planOf(b, m); let verdict;
    if (this.seq) { b.make(m); const mate = b.inCheck() && !b.legal().length; b.unmake(); verdict = u === this.seq[this.k] || mate ? 1 : 0; if (mate) this.k = this.seq.length - 1; }
    else { const loss = this.ok.get(u); verdict = loss === undefined ? 0 : r.t !== 'plan' ? 1 : u === r.best ? 1 : loss > 60 ? .5 : job && job.tier === 1 ? 1 : .5; }
    const said = say(b, m); b.make(m); this.played.push(u); stage.board.show(b, { last: [mFrom(m), mTo(m)] });
    if (verdict && this.seq && this.k < this.seq.length - 1) { // right so far, the line goes on
      this.k++; stage.ask('Yes. Keep going.'); { const at = stage.board.lands() + .04; sfx('ok', { delay: at }); stage.board.ring(mTo(m), 'good', at); } await pause(480); if (!this.live) return; const x = b.find(this.seq[this.k]); this.now = { last: [mFrom(x), mTo(x)], head: told(b, x) };
      b.make(x); this.played.push(this.seq[this.k]); this.k++; stage.board.show(b, { last: this.now.last }); this.idle(); return this.turn('Yes. Now finish it.');
    }
    const lv0 = store.S.lv[r.t], at = stage.board.lands() + .04, to = mTo(m);
    if (verdict) {
      const clean = verdict === 1 && !this.hints && !this.wrong; this.score(clean ? 1 : Math.min(verdict, .5)); streak = clean ? streak + 1 : 0; this.react(r.t, lv0);
      sfx(clean ? 'good' : 'ok', { delay: at, streak: streak - 1 }); stage.board.ring(to, 'good', at); // the move's own feel (fork, pin...) is the reward if (clean) stage.board.burst(to, 'spark', at);
      if (streak >= 2) stage.board.toast(`${streak} in a row`, 'local_fire_department', at + .2);
      return this.good(verdict, before, u, job, ctx);
    }
    this.wrong++; this.score(0); streak = 0; this.react(r.t, lv0);
    sfx('bad', { delay: at }); haptic('bad', at * 1000); stage.board.ring(to, 'bad', at); // a wrong answer feels wrong, whatever the move did
    return this.missed(before, u, said, ctx);
  }
  again(f, ctx) {
    this.hush(); this.b = new Board(f); if (ctx) { this.played.length = ctx.at; this.now = { last: ctx.last, head: ctx.head }; }
    stage.board.show(this.b, { flip: this.hero === BLACK, last: this.now.last }); stage.loop(null); this.idle(); this.turn();
  }

  // ---- after the answer
  good(v, before, u, job, ctx) {
    const r = this.rep, c = new Board(before), m = c.find(u), tone = v === 1 ? 'good' : 'ok', next = this.extra([{ t: 'Next position', main: true, act: () => this.finish(this.first) }]);
    if (this.seq) { // a puzzle: the whole line from where it started, opened on your last move
      const b0 = new Board(this.home), why = r.sol ? tacticText(r, b0, b0.find(this.played[0])) : '', at = this.played.length;
      return this.tell({ pos: this.home, line: withTail(this.home, this.played, this.played.join(' ') === r.sol ? r.tl || '' : ''), at, title: themeOf(r.th), tone, ctx: { last: this.last, head: this.intro }, buttons: next, small: this.pick, lit: [r.t], edit: S => {
        const s1 = S.steps[1], n = S.steps.length - 1, land = S.steps[at]; if (land && land.mate && why) land.text = why; else if (s1 && why) s1.text = why; if (r.src && S.steps[at]) S.steps[at].text = [S.steps[at].text, this.past()].filter(Boolean).join(' '); if (S.sum.text) S.steps[n].bold = S.sum.text;
      } });
    }
    const bm = r.best ? c.find(r.best) : 0, bj = bm ? planOf(c, bm) : null;
    if (r.t === 'plan' && bj) { // a quiet move: what job it does, and the other good ones
      const same = u === r.best, title = v === 1 ? `Good plan: ${(job || bj).name.toLowerCase()}.` : !job ? 'Safe, but it has no job.' : job.tier === 1 ? 'Decent. There was better.' : `Fine, but small: ${job.name.toLowerCase()}.`;
      const alts = [...this.ok.keys()].filter(x => x !== r.best).map(x => c.find(x)).filter(x => x && (planOf(c, x) || {}).tier === 1).slice(0, 2);
      return this.tell({ pos: before, line: [u], title, tone, ctx, buttons: next, small: this.pick, lit: ['plan'], edit: S => {
        const [s0, s1] = S.steps; s0.arrows = [[mFrom(bm), mTo(bm), 'plan'], ...alts.map(x => [mFrom(x), mTo(x), 'alt'])];
        s0.text = `${s0.text} The blue arrow is the best plan: ${say(c, bm)}.${alts.length ? ` The white ${alts.length > 1 ? 'arrows are' : 'arrow is'} nearly as good: ${list(alts.map(x => say(c, x)))}.` : ''}`;
        s1.text = [job && job.why, !same ? (r.rt ? `In the real game a ${num(r.rt)} played ${say(c, bm)}. ${bj.why}` : `Strongest was ${say(c, bm)}. ${bj.why}`) : r.rt ? `Same move a ${num(r.rt)} chose here.` : '', r.src ? this.past() : ''].filter(Boolean).join(' ');
      } });
    }
    const title = S => r.t === 'safe' ? (v === 1 && !this.hints && !this.wrong ? 'Safe. You saw it.' : 'Safe.') : r.t === 'free' ? (S.sum.net > 0 || S.steps[S.steps.length - 1].mate ? 'Free material.' : 'Best move here.') : 'Found it.';
    const T = r.t === 'safe' && !r.src ? threats(c, 150)[0] : null, g = r.t === 'free' && m ? gains(c).find(x => x.to === mTo(m)) : null;
    const lead = [T ? `${threatText(c, T, this.them, true)} ${fixText(c, T, m)}`.trim() : g ? cap(whyWinnable(c, g.from, g.to, true)) + '.' : '', r.src ? this.past() || (r.t === 'free' ? '' : 'That was the strongest move.') : ''].filter(Boolean).join(' ');
    return this.follow({ pos: before, first: u, title, tone, ctx, lead, buttons: next, small: this.pick });
  }
  async missed(before, u, said, ctx) {
    const r = this.rep, x = new Board(before), T = r.t === 'safe' ? threats(x, 150)[0] : null;
    stage.loop(r.t); stage.ask(cap(said) + '.'); stage.panel({ tone: 'bad', title: 'Not this one.', text: 'Looking at what they do next.' });
    let L = null; try { L = (await think(before, [u], { depth: 6, ms: 450 })).lines[0] || null; } catch { }
    if (!this.live) return;
    let why = L ? lossText(new Board(before), new Board(before).find(u), L.pv, -L.score) : ''; if (/takes over/.test(why) && (r.t === 'free' || r.t === 'force')) why = '';
    const lead = [T && threatText(x, T, this.them), why || (!T && (r.t === 'force' || r.t === 'free') ? Q[r.t][1] : '')].filter(Boolean).join(' ');
    const title = r.t === 'plan' ? 'That gives something up.' : r.t === 'safe' ? 'Their threat still works.' : 'Something was better.';
    this.tell({ pos: before, line: settle(before, [u, ...(L ? L.pv : [])]), title, tone: 'bad', ctx, lit: [r.t], done: false, play: false /* its answer would be one try away */, buttons: [{ t: 'Try again', main: true, act: () => this.again(before, ctx) }, { t: 'Show me', act: () => { this.hush(); this.b = new Board(before); this.played.length = ctx.at; this.now = { last: ctx.last, head: ctx.head }; this.reveal(); } }], edit: S => {
      const s1 = S.steps[1], s2 = S.steps[2], n = S.steps.length - 1; if (!s1) return; s1.text = lead || s1.text; s1.arrows = s2 ? [[s2.last[0], s2.last[1], 'bad']] : []; if (S.sum.text && n > 1) S.steps[n].bold = S.sum.text;
    } });
  }
  reveal() {
    this.busy = true; const b = this.b, r = this.rep, u = this.key(), pos = b.fen(), m = b.find(u); if (!m) return this.finish(this.first);
    const c = b.clone(), j = planOf(c, m), small = this.pick || (this.quiet ? '' : 'This one comes back later.'), /* one line: two don't fit under the longest card */ next = this.extra([{ t: 'Next position', main: true, act: () => this.finish(this.first ?? 0) }]); stage.board.allow(-1);
    if (this.seq) {
      const why = this.k === 0 && r.sol ? tacticText(r, c, m) : '';
      return this.tell({ pos, line: withTail(pos, this.seq.slice(this.k), r.tl || ''), title: 'Here it is.', ctx: this.now, buttons: next, small, lit: [r.t], done: false, edit: S => {
        if (S.steps[1] && why) S.steps[1].text = why; const n = S.steps.length - 1; if (S.sum.text && n) S.steps[n].bold = S.sum.text;
      } });
    }
    if (r.t === 'plan' && j) return this.tell({ pos, line: [u], title: j.name + '.', ctx: this.now, buttons: next, small, lit: ['plan'], done: false, edit: S => { S.steps[1].text = [j.why, r.src ? this.past() : ''].filter(Boolean).join(' '); } });
    const T = r.t === 'safe' ? threats(c, 150)[0] : null, g = r.t === 'free' ? gains(c).find(x => x.to === mTo(m)) || gains(c)[0] : null;
    const lead = [T ? `${threatText(c, T, this.them)} ${fixText(c, T, m, false)}`.trim() : g ? freeText(c, g) : '', r.src ? this.past() : ''].filter(Boolean).join(' ').trim();
    return this.follow({ pos, first: u, title: 'Here it is.', ctx: this.now, lead, buttons: next, small, done: false });
  }

  // ---- the story on the stage
  tell({ pos, line, at = 1, title, tone = '', ctx, buttons, small = '', lit, done = true, play = true, edit }) {
    const S = buildSteps(pos, line, this.hero, { lead: ctx.head || 'Before your move.', last: ctx.last || [] }); if (edit) edit(S); this.fit(S); if (small && small === this.pick && S.steps.some(s => `${s.text} ${s.bold || ''}`.length > 165)) small = ''; // a long explanation has no room for the reason of the pick
    small = this.hinted(S, small, play && tone !== 'bad');
    this.hush(); this.story = new Story({ steps: S.steps, at: Math.min(at, S.steps.length - 1), title, tone, flip: this.hero === BLACK, buttons, small, play: play && this.from(pos) });
    this.lights(S, lit, done); this.story.show(); return S;
  }
  from(pos) { const r = this.rep; return pos === this.home && r.l ? { st: r.f, pre: [r.l], seen: new Map() } : { st: pos, pre: [], seen: new Map() }; } // where a try starts reading: their last move counts too
  hinted(S, small, on) { return small || !on || store.S.prefs.tried || S.steps.some(s => `${s.text} ${s.bold || ''}`.length > 165) ? small : 'Move any piece to try something else.'; } // until you have tried it once
  // A card has room for about four lines. When a position from your own game needs more, what your move led to is left out: the button "Your game's move" shows it.
  fit(S) { const { src, why } = this.rep; if (src && why) for (const s of S.steps) if (s.text.length > 185) s.text = s.text.replace(` ${why}`, ''); return S; }
  lights(S, lit, done) { const q = new Set([...(lit || [this.rep.t]), ...S.hot]); if (S.steps.some(s => s.me && s.chk)) q.add('force'); const a = ['safe', 'free', 'force', 'plan'].filter(k => q.has(k)); this.lit = [a, true, done ? a : []]; if (!this.tries) stage.loop(...this.lit); }
  // one move, then what follows it. Shown at once with the move alone, then with the whole line once it is known.
  async follow({ pos, first, title, tone = '', ctx, lead, buttons, small = '', done = true }) {
    const edit = (S, L, fin) => {
      const s1 = S.steps[1]; if (!s1) return; s1.text = lead || s1.text; let piece = '';
      if (L.hl.length > 1) { const c = new Board(pos); c.play(L.hl[0]); const x = c.find(L.hl[1]); if (x) { piece = NAMES[c.b[mTo(x)] & 7]; s1.text += ` Your ${piece} on ${sqName(mTo(x))} is still attacked. Tap \u203a to see why that's fine.`; s1.arrows = [...s1.arrows, [mFrom(x), mTo(x), 'bad']]; } }
      if (!fin) return; const n = S.steps.length - 1, alt = piece ? lineTally(pos, L.ln, this.hero) : null;
      S.steps[n].bold = [S.sum.text, alt && alt.net > 0 ? `If they don't take your ${piece}, ${alt.s.replace("you've", "you've still")}.` : '', S.sum.net < 0 && first === this.rep.best ? 'Nothing saves everything here. This loses the least.' : ''].filter(Boolean).join(' ');
    };
    const build = (L, fin) => { const S = buildSteps(pos, L.hl.length > 1 ? L.hl : L.ln, this.hero, { lead: ctx.head || 'Before your move.', last: ctx.last || [] }); edit(S, L, fin); return this.fit(S); };
    const pre = this.cached(pos, first), S0 = build(pre || { ln: [first], hl: [] }, !!pre), view = ++this.view;
    const name = S => typeof title === 'function' ? title(S) : title;
    this.hush(); const st = this.story = new Story({ steps: S0.steps, at: 1, title: name(S0), tone, flip: this.hero === BLACK, buttons, small: this.hinted(S0, small, true), wait: !pre, play: this.from(pos) });
    this.full = pre ? S0.steps : null; this.lights(S0, null, done); st.show(); if (pre) return;
    let L; try { L = await this.lineFor(pos, first); } catch { L = { ln: [first], hl: [] }; }
    if (!this.live || this.story !== st) return; const S = build(L, true); this.full = S.steps; if (view === this.view) { st.extend(S.steps); st.retitle(name(S)); this.lights(S, null, done); }
  }
  cached(pos, first) {
    const r = this.rep, sp = s => (s || '').split(' ').filter(Boolean); if (pos !== this.home) return null;
    if (first === r.best && typeof r.ln === 'string' && sp(r.ln)[0] === first) return { ln: sp(r.ln), hl: sp(r.hl) };
    if (first === r.best && r.bl && sp(r.bl)[0] === first) return { ln: sp(r.bl), hl: [] };
    return null;
  }
  async lineFor(pos, first) {
    const a = await think(pos, [first], { depth: 6, ms: 500 }), L = a.lines[0], ln = settle(pos, [first, ...(L ? L.pv : [])]); let hl = [];
    const c = new Board(pos); c.play(first); const G = gains(c, 150)[0];
    if (G && L && L.pv[0] !== G.uci && this.live) { const L2 = (await think(pos, [first, G.uci], { depth: 6, ms: 500 })).lines[0]; if (L2 && L2.score >= -L.score - 30) hl = settle(pos, [first, G.uci, ...L2.pv]); }
    return { ln, hl };
  }
  // games you reviewed: switch between the better move and the one you played
  extra(buttons) { const r = this.rep; return r.src && r.miss && this.home ? [...buttons, { t: 'Your game\u2019s move', act: () => this.gameMove(buttons) }] : buttons; }
  async gameMove(buttons) {
    const r = this.rep, st = this.story; if (!st) return; const keep = { ...st.o, at: st.i }, view = ++this.view, pos = this.home, cause = CAUSES[r.cause];
    const back = [buttons[0], { t: 'The better move', act: () => { this.view++; st.set({ ...keep, steps: this.full || keep.steps, wait: !this.full && keep.wait }); } }];
    const build = ln => { const S = buildSteps(pos, ln, this.hero, { lead: this.intro || 'Before your move.', last: this.last }), s1 = S.steps[1], s2 = S.steps[2], n = S.steps.length - 1;
      if (s1) { s1.text = [cause && cause[0] + '.', r.why || s1.text].filter(Boolean).join(' '); s1.arrows = s2 ? [[s2.last[0], s2.last[1], 'bad']] : []; } if (S.sum.text && n > 1) S.steps[n].bold = S.sum.text; return S; };
    const pre = r.ml ? r.ml.split(' ').filter(Boolean) : null;
    st.set({ steps: build(pre || [r.miss]).steps, at: 1, title: 'In your game.', tone: 'bad', buttons: back, small: '', wait: !pre }); if (pre) return;
    let L = null; try { L = (await think(pos, [r.miss], { depth: 6, ms: 500 })).lines[0]; } catch { }
    if (this.live && this.story === st && view === this.view) st.extend(build(settle(pos, [r.miss, ...(L ? L.pv : [])])).steps);
  }
  past() { const r = this.rep; if (!r.why || !r.miss) return ''; const b = new Board(this.home || r.f), m = b.find(r.miss); return m ? `In the game you played ${say(b, m)}. ${r.why}` : ''; }
  finish(v) { if (!this.live) return; this.live = false; this.hush(); this.done(v); }
}

export const train = {
  filter: '', res: [], cur: null, on: false, day: null, // day: today's five, { d, five: [{ id, why }], res }
  async enter() {
    this.on = true; this.fresh(); stage.own(this); this.tools(); if (this.filter !== 'sprint') stage.walk(this.res);
    if (this.cur) { // came back mid-rep: same position again, or count it if it was already answered
      const c = this.cur; this.cur = null; if (c.first !== null) return this.next(c.first);
      this.cur = new Rep(c.rep, { title: c.title, tail: c.tail, why: c.pick, note: c.note, tip: c.tip, scored: c.scored, done: v => this.next(v) }); return this.cur.start();
    }
    if (!Object.keys(bank).length) { stage.ask('Setting up the board.'); stage.panel({}); }
    try { await anyBank(); } catch { if (this.on) { stage.ask('The training positions did not load.'); stage.panel({ text: 'Check your connection, then try again.', buttons: [{ t: 'Try again', main: true, act: () => this.enter() }] }); } return; }
    if (this.on && this.filter === 'sprint') return this.goSprint();
    if (this.on && !this.cur) this.res.length >= 5 ? this.summary() : this.go();
  },
  leave() { this.on = false; if (this.cur) this.cur.leave(); if (this.sprint) this.sprint.leave(); },
  onMove(m) { if (this.sprint) return this.sprint.onMove(m); this.cur && this.cur.onMove(m); },
  tools() {
    const due = Object.keys(store.S.srs).length, q = k => ({ v: k, t: Q[k][0], ic: ICON[k] }), f = $('#tools #filter');
    const items = [{ v: 'day', t: 'Today\u2019s five', ic: 'local_fire_department' }, { v: 'mix', t: 'Mix', ic: 'shuffle' }, q('safe'), q('free'), q('force'), q('plan'), { v: 'fork', t: 'Knight forks', ic: 'chess_knight' }, { v: 'mine', t: 'Mistakes', ic: 'replay', n: due }, { v: 'rival', t: rival.label, ic: 'person_search' }, { v: 'sprint', t: 'Sprint', ic: 'timer' }];
    if (f) return set(f, items, this.filter); // the same button, so nothing jumps
    stage.tools([picker('filter', 'What to train', items, this.filter, v => this.choose(v)), info('filter')]);
  },
  choose(v) {
    this.filter = v; this.res = []; if (this.cur) this.cur.leave(); this.cur = null; if (this.sprint) this.sprint.leave(); this.sprint = null;
    this.tools(); if (v !== 'sprint') stage.walk(this.res); this.go();
  },
  // ---- the sprint keeps the stage until something else is chosen
  async goSprint() {
    try { await loadBank(); } catch { if (this.on && this.filter === 'sprint') { stage.ask('The training positions did not load.'); stage.panel({ text: 'Check your connection, then try again.', buttons: [{ t: 'Try again', main: true, act: () => this.go() }] }); } return; }
    if (!this.on || this.filter !== 'sprint') return; this.sprint ||= new Sprint(bank, (r, title, done) => new Rep(r, { title, quiet: true, skip: false, done })); this.sprint.enter();
  },
  // ---- your rival: positions from your games against them
  async goRival() {
    const empty = (ask, text, t) => { stage.ask(ask); stage.loop(null); stage.board.allow(-1); stage.panel({ text, buttons: [{ t, main: true, act: () => rival.page() }, { t: 'Back to the mix', act: () => this.choose('mix') }] }); };
    if (!rival.name) return empty('Who do you want to beat?', 'Choose a player from your games. The app finds out why they win and makes a set from your mistakes.', 'Choose a rival');
    try { await loadBank(); } catch { if (this.on && this.filter === 'rival') { stage.ask('The training positions did not load.'); stage.panel({ text: 'Check your connection, then try again.', buttons: [{ t: 'Try again', main: true, act: () => this.go() }] }); } return; }
    if (!this.on || this.filter !== 'rival' || this.cur) return; const x = rival.pick(this.res.length, bank, recent) || rival.pick(0, bank, recent.slice(-4));
    if (!x) { rival.look(); return empty('No positions yet.', [['Your games against ', h('b', { class: 'who' }, rival.name), ' are still being found and reviewed.']], 'See how far it is'); }
    this.show(x.r, { why: x.why, note: this.res.length ? '' : ['Made from your games against ', h('b', { class: 'who' }, rival.name), '.'] });
  },
  // ---- today's five
  saved() { const D = store.S.prefs.day; return D && D.d === today() ? D : null; },
  todo() { const D = this.saved(); return !D || D.res.length < 5; },
  // A new day starts with its own five, unless you are in the middle of something.
  fresh() {
    if (this.cur || this.sprint?.busy || (this.filter && this.date === today())) return false; this.sprint = null; const back = !!this.filter; this.date = today();
    this.day = null; this.res = []; this.filter = this.todo() ? 'day' : 'mix'; return back;
  },
  wake() { if (this.on && Object.keys(bank).length && this.fresh()) { this.tools(); stage.walk(this.res); this.go(); } }, // back in the app on another day
  // The position whose turn it is. Kept on the phone, so closing the app in the middle goes on with the same five.
  async today() {
    await loadBank(); let D = this.day || this.saved(); if (!D) { D = { d: today(), five: makeDay(store.S, store.list('reviews'), bank, Date.now()), res: [] }; }
    this.day = D; const find = id => (store.S.srs[id] || {}).rep || Object.values(bank).flat().find(r => r.id === id), k = D.res.length; if (k >= 5) return null;
    let r = D.five[k] && find(D.five[k].id); if (!r) { const not = [...D.five.map(f => f && f.id), ...recent]; D.five[k] = makeDay(store.S, store.list('reviews'), bank, Date.now(), { not })[k] || { id: pickRep('mix', 0).id, why: '' }; r = find(D.five[k].id); } // it was skipped, or it isn't on this phone
    this.keepDay(); return r;
  },
  keepDay() { store.pref('day', JSON.parse(JSON.stringify(this.day))); },
  async goDay() {
    let r = null; try { r = await this.today(); } catch { if (this.on && this.filter === 'day') { stage.ask('The training positions did not load.'); stage.loop(null); stage.panel({ text: 'Check your connection, then try again.', buttons: [{ t: 'Try again', main: true, act: () => this.go() }] }); } return; }
    if (!this.on || this.filter !== 'day' || this.cur) return; const D = this.day, k = D.res.length; this.res = [...D.res]; stage.walk(this.res); if (!r) return this.summary();
    const own = D.five.some(f => /^From your games/.test(f.why)) || D.five.some(f => (store.S.srs[f.id] || {}).rep);
    this.show(r, { why: D.five[k].why, note: k ? '' : own ? 'Today\u2019s five are made from your own games.' : 'Today\u2019s five: one set, picked for you.', scored: v => { D.res[k] = v; this.keepDay(); } });
  },
  go() {
    if (this.filter === 'day') return this.goDay(); if (this.filter === 'sprint') return this.goSprint();
    if (this.filter === 'rival') return this.goRival();
    let why = '', r = null; if (this.filter === 'mix' && this.res.length === 2 && store.S.reps >= 5) { const w = weak(store.list('reviews'))[0]; r = w && match(w, store.S, bank, { seen: new Set(store.S.seen), not: new Set(recent), rnd: Math.random }); if (r) why = from(w); } // one in every set is about what goes wrong in your games
    r ||= pickRep(this.filter, this.res.length);
    if (!r) { stage.ask(this.filter === 'mine' ? 'No mistakes waiting.' : 'One moment.'); stage.loop(null); stage.panel({ text: this.filter === 'mine' ? 'Positions you miss land here and come back until they stick. Review one of your own games to add more.' : 'Still loading positions.', buttons: [{ t: this.filter === 'mine' ? 'Back to the mix' : 'Try again', main: true, act: () => { this.filter = 'mix'; this.tools(); this.go(); } }] }); return; }
    this.show(r, { why, tip: this.filter === 'fork' && !this.res.length ? 'Look for a square where your knight attacks two pieces at once. They always stand on the same color.' : '' });
  },
  show(r, o) {
    recent.push(r.id); if (recent.length > 30) recent.shift(); const title = r.src ? `Your game${r.src.vs ? ' against ' + (/^the( .+)? bot$/.test(r.src.vs) ? r.src.vs : who(r.src.vs)) : ''}, move ${r.src.n}.` : '';
    this.cur = new Rep(r, { ...o, title, done: v => this.next(v) }); this.cur.start();
  },
  next(v) {
    this.cur = null; if (this.filter === 'day' && this.day) { const D = this.day; if (D.res.length > this.res.length) v = D.res.at(-1); /* it has its score already, even if you skip it after a miss */ else if (v === null) D.five[D.res.length] = null; else D.res.push(v); this.keepDay(); }
    if (v !== null) { this.res.push(v); stage.walk(this.res); if (this.res.length >= 5) { store.act({ k: 'set' }); return this.summary(); } } this.go();
  },
  summary() {
    const stay = ['rival', 'fork'].includes(this.filter); // five more of the same
    const good = this.res.filter(x => x === 1).length, S = store.S, day = this.filter === 'day' && this.day, W = day && day.five.some(f => f && /^From your games/.test(f.why)) ? weak(store.list('reviews'))[0] : null, more = this.todo() && !(day && day.d === today()); this.tools(); stage.loop(null); stage.ask(day && !more ? 'Today\u2019s five are done. New ones tomorrow.' : 'Set done.'); stage.board.allow(-1);
    const low = Object.keys(S.hist).filter(k => S.hist[k].length >= 4).sort((a, b) => mean(S.hist[a].slice(-12)) - mean(S.hist[b].slice(-12)))[0], back = this.res.filter(x => x === 0).length;
    const { n, free } = days(); if (good === 5) celebrate('perfect'); else if (good >= 3) celebrate('done'); else sfx('done');
    stage.panel({ tone: good > 2 ? 'good' : 'ok', title: good === 5 ? 'Five of five. Promoted.' : `${good} of 5 on the first try.`, text: [n >= 2 ? h('span', { class: 'streak' }, icon('local_fire_department'), `${n} days in a row`) : '', n >= 2 && free ? 'Yesterday was your free day this week.' : '', W ? said(W) : low ? `Weakest question lately: ${Q[low][0]} Expect more of those.` : '', back ? `${back === 1 ? 'The one you missed comes' : `The ${back} you missed come`} back in a later set.` : ''], buttons: [{ t: more && !stay ? 'Today\u2019s five' : 'Five more', main: true, act: () => { if (!stay && (day || more)) { this.filter = more ? 'day' : 'mix'; this.day = null; this.tools(); } this.res = []; stage.walk(this.res); this.go(); } }, this.filter === 'rival' ? { t: 'Why they win', act: () => rival.page() } : day && !more && { t: 'Sprint', act: () => this.choose('sprint') }].filter(Boolean) });
  }
};
