// Moves you try after a puzzle, for either side: the same engine, labels and reasons as in a review (gameview.js, tries.js).
// The puzzle waits underneath; back() shows it again where you left it. The set, the questions and the picker stay where they are.
import { stage, h, $ } from './stage.js';
import { icon } from './icons.js';
import { tactile } from './feel.js';
import { GameView, btn } from './gameview.js';

export class PuzzleTry extends GameView {
  // rec: the moves up to the position you leave from, like a game: { me, st, mv, bm }. seen: answers of the engine, kept for the next time.
  constructor(rec, { back, seen }) { super(rec, { back, at: 1e9 }); this.seen = seen; this.exit = 'Back to the puzzle'; }
  start(m) { this.live = true; document.addEventListener('keydown', this.key); stage.loop([]); this.build(); stage.scrub(d => this.go(this.i + d)); this.onMove(m); stage.bring(); }
  build() {
    const p = $('#panel'); p.classList.remove('story'); p.classList.add('game', 'tries'); p.dataset.card = 1; p.dataset.tone = '';
    const nav = d => tactile(h('button', { type: 'button', class: 'nav', 'aria-label': d < 0 ? 'Back one move' : 'Forward one move', onclick: () => this.go(this.i + d) }, icon(d < 0 ? 'chevron_left' : 'chevron_right')));
    this.el = { back: nav(-1), fwd: nav(1), graph: { at() { } }, detail: h('div', { class: 'detail' }), why: btn('Best reply', () => this.answer()), next: btn(this.exit, () => this.home(), '', true) };
    p.replaceChildren(this.el.detail, h('div', { class: 'ctl' }, this.el.back, h('span', { class: 'trying' }, 'Trying your own moves'), this.el.fwd), h('div', { class: 'acts' }, this.el.why, this.el.next));
  }
  go(i, force) { if (this.off && i <= this.off.at) return this.home(); super.go(i, force); } // one step back from the first try is the puzzle again
  home() { this.stop(); this.back(); }
  stop() { super.stop(); $('#panel').classList.remove('tries'); this.off = null; }
}
