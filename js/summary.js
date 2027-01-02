// The first page of a game review, laid out like the one on Chess.com: one honest line about the game, the graph, both
// players with their accuracy, and a count for every label. Below that, what a player can use: the moments that decided
// the game, and the one habit to work on.
import { store } from './store.js';
import { stage, h, $, count, num, swap, Q } from './stage.js';
import { icon } from './icons.js';
import { countUp, fadeIn } from './motion.js';
import { tactile } from './feel.js';
import { KIND, played } from './labels.js';
import { tally, V } from './analysis.js';
import { reader } from './explain.js';
import { graph, badge } from './graph.js';
import { ccFace } from './cc.js';
import { list } from './coach.js';
import { habitOf } from './habits.js';
import { reel } from './reel.js';

const MAIN = '!RTBMSX', REST = 'EGIKF'; // the seven labels Chess.com counts on this page, and the quieter ones
const COACH = '<svg viewBox="126 78 260 340" aria-hidden="true"><path d="M256 92a54 54 0 0 1 32.6 97.1c9.5 1.4 16.4 6.6 16.4 13.4 0 7.9-9.2 14.3-21.4 14.5c2.5 52.6 26.8 86.6 58.4 105.5h-171.9c31.6-18.9 55.9-52.9 58.4-105.5c-12.2-.2-21.4-6.6-21.4-14.5 0-6.8 6.9-12 16.4-13.4A54 54 0 0 1 256 92zM160 334h192c9.9 0 18 8.1 18 18v8c0 5.5-4.5 10-10 10h-208c-5.5 0-10-4.5-10-10v-8c0-9.9 8.1-18 18-18zM140 382h232c7.7 0 14 6.3 14 14v12c0 5.5-4.5 10-10 10h-240c-5.5 0-10-4.5-10-10v-12c0-7.7 6.3-14 14-14z"/></svg>';
const HOW = { checkmate: 'by checkmate', resignation: 'by resignation', time: 'on time', abandoned: 'by leaving', stalemate: 'by stalemate', repetition: 'by repetition', agreement: 'by agreement', insufficient: 'with too few pieces left', fifty: 'by the 50-move rule' };
// "You lost on time in 43 moves."
export const result = rec => {
  const n = count(Math.ceil((rec.mv || '').split(' ').filter(Boolean).length / 2), 'move'), how = HOW[rec.how] ? ' ' + HOW[rec.how] : '';
  return rec.res === 'w' ? `You won${how} in ${n}` : rec.res === 'd' ? `A draw${how} in ${n}` : rec.res === 't' ? `You lost on time in ${n}` : rec.res === 'a' ? `You left the game after ${n}` : rec.res === 'l' ? `You lost${how} in ${n}` : `Stopped after ${n}`;
};

// From the replay into the page: the graph and the names fly to their place (html.cut in index.html). The browser holds the page still meanwhile, so a tap
// ends the flight and then counts for what is under the finger.
function cut(f) {
  const top = document.documentElement; top.classList.add('cut'); const v = swap(f), end = () => { top.classList.remove('cut'); removeEventListener('click', tap, true); };
  const tap = e => { if (e.target !== top || !e.isTrusted) return; v.skipTransition(); v.finished.then(() => document.elementFromPoint(e.clientX, e.clientY)?.closest('button, a, summary')?.click()); };
  if (!v?.finished) return end(); addEventListener('click', tap, true); v.finished.then(end, end);
}

export class Summary {
  // o: back() to the list, start(i) opens the game at a position, practice() the positions made from it
  constructor(rec, o) { this.r = rec; this.o = o; this.g = reader(rec); this.y = 0; }
  // The first look at a game: it plays itself once, then the page comes in. Coming back from the moves goes straight to the page.
  open() {
    const r = this.r, me = r.me === 'b' ? 1 : 0, names = [0, 1].map(s => s === me ? store.S.prefs.user || 'You' : r.vs || 'Them'), box = $('#review'); stage.own(null); box.hidden = false; box.classList.add('sum'); scrollTo(0, 0);
    this.end = reel(box, r, this.g, { names, head: this.head('Replaying the game'), done: () => { this.end = null; cut(() => this.show()); } }); if (!this.end) this.show();
  }
  head(text) { return h('header', { class: 'rhead' }, h('button', { type: 'button', class: 'plain back', 'aria-label': 'All games', onclick: this.o.back }, icon('arrow_back')), h('div', {}, h('h1', {}, 'Game review'), h('p', { class: 'small' }, text))); }
  show() {
    this.end?.(); this.end = null;
    const box = $('#review'), r = this.r, g = this.g, me = r.me === 'b' ? 1 : 0, S = g.story(); stage.own(null); box.hidden = false; box.classList.add('sum');
    const names = [0, 1].map(s => s === me ? store.S.prefs.user || 'You' : r.vs || 'Them'), won = r.res === 'w' ? me : 'lta'.includes(r.res) ? 1 - me : -1;
    const face = s => { const f = h('span', { class: 'face', 'data-side': s ? 'b' : 'w', 'data-won': s === won ? 1 : null }); f.innerHTML = COACH; if (!(r.bot && s !== me)) ccFace(names[s]).then(u => { if (!u || !f.isConnected) return; const i = h('img', { src: u, alt: '' }); i.onload = () => { f.replaceChildren(i); fadeIn(i, { dur: 240 }); }; }); return f; };
    const acc = s => { const v = r.acc ? r.acc[s] : null, e = h('b', { class: 'acc', 'data-side': s ? 'b' : 'w' }); if (v == null) e.textContent = '\u2013'; else if (this.seen) e.textContent = v.toFixed(1); else countUp(e, v, { dur: 800, fmt: x => x.toFixed(1) }); return e; };
    const moves = Math.ceil(g.n / 2), like = [0, 1].map(s => r.acc && r.fv >= V ? played(r.acc[s], (r.elo || [])[s], moves, !r.cc) : null), lv = s => { const v = like[s], e = h('b', { class: 'acc like', 'data-side': s ? 'b' : 'w' }); if (v == null) e.textContent = '\u2013'; else if (this.seen) e.textContent = num(v); else countUp(e, v, { dur: 800, fmt: x => num(Math.round(x)) }); return e; };
    const T = [0, 1].map(s => tally(r, s === me)), line = k => h('div', { class: 'lab', 'data-k': KIND[k][2], role: 'listitem', 'aria-label': `${KIND[k][0]}: White ${T[0][k] || 0}, Black ${T[1][k] || 0}` }, h('span', {}, KIND[k][0]), h('b', {}, String(T[0][k] || 0)), badge(k), h('b', {}, String(T[1][k] || 0)));
    const keys = g.key(), L = g.lesson(), H = habitOf(r, store.list('reviews')), go = i => { this.y = scrollY; this.o.start(i); };
    box.replaceChildren(...[
      this.head(result(r) + '.' + (r.fv < V ? ' A simpler review.' : '')),
      h('div', { class: 'coach' }, Object.assign(h('span', { class: 'pawn' }), { innerHTML: COACH }), h('p', { class: 'bubble' }, S.text, S.like ? ' ' + S.like : '')),
      graph(g, go),
      h('div', { class: 'duel' }, h('span', {}, 'Players'), ...[0, 1].map(s => h('div', { class: 'pl' }, h('b', { class: 'who', 'data-side': s ? 'b' : 'w' }, names[s]), face(s)))),
      h('div', { class: 'duel' }, h('span', {}, 'Accuracy'), acc(0), acc(1)),
      like.some(v => v != null) ? [h('div', { class: 'duel' }, h('span', {}, 'Played like'), lv(0), lv(1)), h('p', { class: 'small like-note' }, 'How strong each of you played in this one game, estimated from the accuracy.' + (r.bot ? ` The bot is set to ${num(r.bot)}.` : r.elo[me] && r.elo[1 - me] ? ` Your real rating was ${num(r.elo[me])}, theirs ${num(r.elo[1 - me])}.` : ''))] : null,
      h('div', { class: 'labs', role: 'list', 'aria-label': 'Moves by label' }, [...MAIN].map(line)),
      h('details', { class: 'more-labs' }, h('summary', {}, 'More labels'), h('div', { class: 'labs', role: 'list', 'aria-label': 'More labels' }, [...REST].map(line)), h('p', { class: 'small' }, r.fv < V ? 'The review engine did not load, so this is a simpler review, without Brilliant, Great and Tricky moves.' : r.cc ? 'Accuracy is the number Chess.com gives for this game.' : r.acc && r.acc[me] != null ? 'Accuracy is worked out on your phone. Chess.com\u2019s number can differ a little.' : 'Too few moves to rate.')),
      keys.length ? h('section', {}, h('h2', {}, 'Key moments'), S.chances ? h('p', {}, S.chances) : null, h('div', { class: 'games' }, keys.map(k => { const s = g.at(k); return h('button', { type: 'button', class: 'row key', onclick: () => go(k + 1) }, badge(g.cl[k]), h('span', { class: 'tt' }, h('span', {}, `${g.mine(k) ? 'You' : 'They'} ${s.short || KIND[g.cl[k]][0].toLowerCase()}`), h('small', {}, `Move ${g.full[k]}`))); }))) : null,
      L ? h('section', { class: 'work' }, h('h2', {}, 'One thing to work on'), h('p', { class: 'ask' }, icon(Q[L.q][0]), h('span', {}, L.ask)), h('p', { class: 'small' }, `It would have helped at move ${list(L.moves.map(k => g.full[k]))}.`)) : null,
      H ? h('section', { class: 'work habit' }, h('h2', {}, 'Is it getting better?'), h('p', { class: 'ask' }, icon(Q[H.q][0]), h('span', {}, H.text)), h('p', { class: 'small' }, H.more)) : null,
      (r.tp || []).length ? h('button', { type: 'button', class: 'wide ib', onclick: () => { this.y = scrollY; this.o.practice(); } }, icon('build'), r.tp.length === 1 ? 'Practice the position you missed' : `Practice ${r.tp.length} positions from this game`) : null,
      g.n ? h('div', { class: 'more' }, tactile(h('button', { type: 'button', class: 'main', onclick: () => go(1) }, 'Start review'))) : null].flat().filter(Boolean));
    this.seen = true; scrollTo(0, this.y);
  }
  stop() { this.end?.(); this.end = null; const b = $('#review'); b.classList.remove('sum'); b.replaceChildren(); }
}
