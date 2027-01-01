// One reviewed game, move by move. Over the board: the move and its label. On the board: the label as a sticker on the
// square, the better move as a blue arrow, what it allowed as a red one. Under it: what happened in plain words, a
// picture from everyday life, and the graph to jump anywhere. "See why" plays out what follows.
// Any piece can be moved, for either side: the game's own move steps forward, any other one is tried out (tries.js) and gets
// its label and its reasons the same way. ‹ takes it back, and "Back to the game" goes on where you left.
import { Board, BLACK, mFrom, mTo, uci } from './core.js';
import { stage, h, $, cap } from './stage.js';
import { icon } from './icons.js';
import { tactile } from './feel.js';
import { KIND } from './labels.js';
import { reader, told, HARM } from './explain.js';
import { graph, badge } from './graph.js';
import { buildSteps, settle } from './line.js';
import { Story } from './story.js';
import { Try } from './tries.js';
import { fish } from './fish.js';
import { sync } from './sync.js';

export const evalText = cp => { const m = 30000 - Math.abs(cp); return m < 1000 ? (m < 1 ? 'Mate' : `${cp > 0 ? '+' : '\u2212'}M${Math.ceil(m / 2)}`) : Math.abs(cp) < 15 ? 'Even' : `${cp > 0 ? '+' : '\u2212'}${(Math.abs(cp) / 100).toFixed(1)}`; };
export const btn = (t, act, ic, main) => { const e = h('button', { type: 'button', class: [main ? 'main' : '', ic ? 'ib' : ''].filter(Boolean).join(' '), onclick: act }, ic ? icon(ic) : null, t); return main ? tactile(e) : e; };

export class GameView {
  // o: back() to the summary, practice() the positions made from this game, at: where to start
  constructor(rec, { back, practice, at = 1 }) { this.r = rec; this.back = back; this.practice = practice; this.g = reader(rec); this.n = this.g.n; this.i = Math.max(0, Math.min(this.n, at)); this.key = e => this.onKey(e); this.off = null; /* the moves you try, once you leave the game */ this.seen = new Map(); this.live = false; this.exit = 'Back to the game'; }
  show() {
    this.hush(); document.addEventListener('keydown', this.key); this.live = true; if (this.off) sync.hold(true);
    stage.loop(null, false); stage.walk(null); stage.tools([]); this.build(); this.go(this.i, true); stage.scrub(d => this.go(this.i + d));
  }
  hush() { document.removeEventListener('keydown', this.key); if (this.story) { this.story.stop(); this.story = null; } }
  stop() { this.hush(); this.live = false; if (this.off) sync.hold(false); stage.board.allow(-1); $('#panel').classList.remove('game', 'story'); stage.scrub(null); stage.board.sticker(-1); }
  onKey(e) {
    if (this.story || e.altKey || e.ctrlKey || e.metaKey || /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || '')) return;
    if (e.key === 'ArrowRight') { e.preventDefault(); this.go(this.i + 1); } else if (e.key === 'ArrowLeft') { e.preventDefault(); this.go(this.i - 1); }
  }
  build() {
    const p = $('#panel'); p.classList.remove('story'); p.classList.add('game'); p.dataset.card = 1; p.dataset.tone = '';
    const nav = back => tactile(h('button', { type: 'button', class: 'nav', 'aria-label': back ? 'Back one move' : 'Forward one move', onclick: () => this.go(this.i + (back ? -1 : 1)) }, icon(back ? 'chevron_left' : 'chevron_right')));
    const why = btn('See why', () => this.off ? this.answer() : this.why()), next = btn('Next key move', () => this.off ? this.home() : this.jump(), '', true);
    this.el = { back: nav(true), fwd: nav(false), graph: graph(this.g, i => { this.leave(); this.go(i); }, { cursor: true }), detail: h('div', { class: 'detail' }), why, next };
    p.replaceChildren(this.el.detail, h('div', { class: 'ctl' }, this.el.back, this.el.graph, this.el.fwd), h('div', { class: 'acts' }, h('button', { type: 'button', class: 'home', 'aria-label': 'Back to the summary', onclick: this.back }, icon('query_stats')), why, next));
  }
  // The next move worth stopping at: your slips and your best finds, and a Brilliant by them.
  ahead(from) { const { cl } = this.g; for (let k = from; k < this.n; k++) if (this.g.mine(k) ? 'MSX!RT'.includes(cl[k]) : cl[k] === '!') return k; return -1; }
  jump() { const k = this.ahead(this.i); if (k >= 0) this.go(k + 1); else if ((this.r.tp || []).length) this.practice(); else this.back(); }

  // ---- trying moves
  onMove(m) {
    const i = this.i, u = uci(m); if (!this.off && i < this.n && uci(this.g.mo[i]) === u) return this.go(i + 1);
    if (!this.off) { const off = this.off = new Try(this.r, this.g, i, this.seen, k => { if (this.live && this.off === off && this.i >= k) this.tell(); }); sync.hold(true); } // the engine is yours for now: the games in the background wait
    this.off.play(i, u); this.go(i + 1);
  }
  answer() { const x = new Board(this.off.g.fen[this.i]), m = x.find(this.off.g.bm[this.i] || ''); if (m) this.onMove(m); }
  leave() { if (!this.off) return; this.off = null; this.i = -1; sync.hold(false); }
  home() { const i = this.off.at; this.leave(); this.go(i); }

  go(i, force) {
    if (this.off && i <= this.off.at) { i = this.off.at; this.leave(); } // one step back from the first try is the game again
    const g = this.off ? this.off.g : this.g; i = Math.max(0, Math.min(g.n, i)); if (i === this.i && !force) return; this.i = i; const m = i ? g.mo[i - 1] : 0;
    stage.board.show(new Board(g.fen[i]), { flip: g.me === BLACK, last: m ? [mFrom(m), mTo(m)] : [], tone: this.tone(g, i - 1) }); stage.board.allow(g.turn[i]);
    this.tell(); if (force) stage.bring();
  }
  tone(g, k) { const c = k >= 0 ? g.cl[k] : ''; return c && 'MSX!RT'.includes(c) ? KIND[c][2] : ''; }
  // Everything there is to say about the move on the board. Moves that are tried out come here twice: when they are played, and when
  // the engine has looked at them. The pieces are left alone the second time, because the next one may be in your hand already.
  tell() {
    const E = this.el, off = this.off, g = off ? off.g : this.g, i = this.i, k = i - 1, ask = $('#ask'), wait = !!off && off.cl[k] === undefined, lost = !!off && off.cl[k] === ''; stage.board.root.dataset.k = this.tone(g, k);
    const m = k >= 0 ? g.mo[k] : 0, c = k >= 0 && !wait && !lost ? g.cl[k] || 'G' : '', mine = k >= 0 && g.mine(k), s = c ? g.at(k) : null;
    const arrows = [], find = (f, u) => { const x = u && new Board(f).find(u); return x ? [mFrom(x), mTo(x)] : null; };
    if (s && s.q) { // your slip: what to play instead, and what it let them do. Theirs: your best answer.
      const better = find(g.fen[k], g.bm[k]), answer = HARM.includes(s.kind) ? find(g.fen[i], g.bm[i]) : null;
      if (mine) { if (answer) arrows.push([...answer, 'bad']); if (better && g.bm[k] !== uci(m)) arrows.push([...better, 'best']); } else if (answer) arrows.push([...answer, 'best']);
    }
    stage.board.arrows(arrows); stage.board.sticker(c && c !== 'F' ? mTo(m) : -1, c ? badge(c) : null);
    const cp = g.score(i, g.me), chip = m && !c ? h('span', { class: 'mat', 'aria-label': 'No engine score yet' }, '\u2026') : h('span', { class: 'mat', 'aria-label': `Engine score from your side: ${evalText(cp)}` }, evalText(cp));
    ask.replaceChildren(h('span', { class: 'mv' }, m ? [h('b', {}, c ? [badge(c), KIND[c][0]] : [h('span', { class: 'kb', 'data-k': 'wait', 'aria-hidden': 'true' }, icon(lost ? 'help' : 'troubleshoot')), lost ? 'No label' : 'Checking']), h('small', {}, `${g.full[k]}${g.turn[k] === BLACK ? '\u2026' : '.'} ${mine ? 'You' : 'They'}: ${told(new Board(g.fen[k]), m)}`)] : [h('b', {}, 'The start'), h('small', {}, `You have the ${g.me === BLACK ? 'black' : 'white'} pieces.`)]), chip);
    E.detail.replaceChildren(...(s ? [h('p', {}, s.why, g.like(k) && [' ', h('span', { class: 'like' }, g.like(k))], s.better && ' ' + s.better)] : m ? [h('p', {}, lost ? 'The engine did not answer. Take the move back and try again.' : fish.state === 'ready' ? '\u00a0' : 'Loading the review engine.')] : [h('p', {}, 'Tap \u203a to go through the game, or drag along the graph. Move any piece to try something else.')]));
    E.graph.at(off ? off.at : i); E.back.disabled = i === 0; E.fwd.disabled = i === g.n; const set = (e, t) => { if (e.dataset.t !== t) { e.dataset.t = t; e.replaceChildren(t, ...[...e.children].filter(x => x.classList.contains('hx'))); } };
    if (off) { set(E.why, 'Best reply'); set(E.next, this.exit); E.why.hidden = !new Board(g.fen[i]).legal().length; E.why.disabled = !c || !g.bm[i]; return; }
    set(E.why, 'See why'); E.why.disabled = false; E.why.hidden = !(m && 'IMSX!RT'.includes(c) && this.lines(k).length);
    set(E.next, this.ahead(i) >= 0 ? 'Next key move' : (this.r.tp || []).length ? `Practice ${this.r.tp.length}` : 'Done');
  }

  // The lines behind a move worth explaining. A slip: what it led to, and how it could have gone. A good one: why it works.
  lines(k) {
    const g = this.g, c = g.cl[k], m = uci(g.mo[k]), fen = g.fen[k], you = g.mine(k), out = [];
    if (c === '!' && g.taken(k).length) { // a sacrifice: what happens when it is taken
      const [take, ...then] = g.taken(k), b = new Board(fen); b.play(m); b.play(take); return [{ line: [m, take, ...settle(b.fen(), then, 9)], title: you ? 'If they take it' : 'If you take it', tone: you ? 'good' : 'bad' }];
    }
    const real = settle(fen, [m, ...g.reply(k)], 9); if ('!RT'.includes(c)) return real.length > 1 ? [{ line: real, title: 'How it goes on', tone: you ? 'good' : 'bad' }] : [];
    const better = settle(fen, g.line(k), 9); if (!g.at(k).q) return out;
    if (real.length > 1) out.push({ line: real, title: 'What it leads to', back: you ? 'What it led to' : 'What they played', tone: you ? 'bad' : 'good' });
    if (better.length && better[0] !== m) out.push({ line: better, title: you ? 'The better move' : 'Their better move', back: 'The better move', tone: you ? 'good' : 'bad' });
    return HARM.includes(g.at(k).kind) ? out : out.reverse(); // a missed chance shows the chance first
  }
  why() {
    const g = this.g, k = this.i - 1, L = this.lines(k); if (!L.length) return; document.removeEventListener('keydown', this.key); stage.board.allow(-1); stage.board.sticker(-1);
    const last = k ? [mFrom(g.mo[k - 1]), mTo(g.mo[k - 1])] : [], lead = `Move ${g.full[k]}, before ${g.mine(k) ? 'your' : 'their'} move.`;
    const part = j => { const S = buildSteps(g.fen[k], L[j].line, g.me, { lead, last }), n = S.steps.length - 1; if (S.sum.text && n > 1) S.steps[n].bold = S.sum.text; return { steps: S.steps, at: 1, title: L[j].title + '.', tone: L[j].tone, flip: g.me === BLACK, buttons: [L[1 - j] ? { t: L[1 - j].back, act: () => this.story.set(part(1 - j)) } : null, { t: 'Back to the game', main: true, act: () => this.show() }].filter(Boolean) }; };
    this.story = new Story(part(0)); this.story.show();
  }
}
