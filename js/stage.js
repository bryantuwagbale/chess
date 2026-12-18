// Shared screen parts: element helper, the board stage, the walking pawn, the answer panel.
import { BoardView } from './board.js';

export const $ = s => document.querySelector(s);
export function h(t, a = {}, ...kids) {
  const e = document.createElement(t);
  for (const k in a) { const v = a[k]; if (k === 'class') e.className = v; else if (k.startsWith('on')) e[k] = v; else if (v !== null && v !== undefined && v !== false) e.setAttribute(k, v === true ? '' : v); }
  for (const c of kids.flat(3)) if (c !== null && c !== undefined && c !== false) e.append(c);
  return e;
}
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
export const pause = ms => new Promise(r => setTimeout(r, calm() ? Math.min(ms, 150) : ms));
export const cap = s => s ? s[0].toUpperCase() + s.slice(1) : s;
export const num = n => Math.round(n).toLocaleString('en-US');
const PAWN = '<svg viewBox="40 39 432 432" aria-hidden="true"><path d="M256 92a54 54 0 0 1 32.6 97.1c9.5 1.4 16.4 6.6 16.4 13.4 0 7.9-9.2 14.3-21.4 14.5c2.5 52.6 26.8 86.6 58.4 105.5h-171.9c31.6-18.9 55.9-52.9 58.4-105.5c-12.2-.2-21.4-6.6-21.4-14.5 0-6.8 6.9-12 16.4-13.4A54 54 0 0 1 256 92zM160 334h192c9.9 0 18 8.1 18 18v8c0 5.5-4.5 10-10 10h-208c-5.5 0-10-4.5-10-10v-8c0-9.9 8.1-18 18-18zM140 382h232c7.7 0 14 6.3 14 14v12c0 5.5-4.5 10-10 10h-240c-5.5 0-10-4.5-10-10v-12c0-7.7 6.3-14 14-14z"/></svg>';
const QUEEN = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 20.8h14l-.7-3.2c.5-2.9 1.3-5.7 2.7-8.5l-3.9 3.3-.9-6.2-3.1 5.7L12 4.6l-1.1 7.3-3.1-5.7-.9 6.2L3 9.1c1.4 2.8 2.2 5.6 2.7 8.5z"/></svg>';

// Short explanations behind the "i" buttons
const INFO = {
  loop: ['The four questions', 'Ask them in this order before every move.', 'Safe? What does their last move attack? Free? Is anything of theirs unguarded? Force? Do you have a strong check or capture? Plan? If nothing is happening, give a quiet move a job.', 'After an answer, a lit question is one this position raised. A check mark means you handled it.'],
  mat: ['Material count', 'How many points you are up or down: pawn 1, knight 3, bishop 3, rook 5, queen 9.', 'The small line tracks it move by move. The dashed line is where you started, so a dip before a comeback is easy to spot. Tap a dot to jump to that move, or use \u2039 and \u203a.'],
  filter: ['What to train', 'Mix leans toward the question you miss most. The other choices drill one question at a time.', 'Mistakes holds positions you missed. Each one comes back after 10 minutes, then after 1, 3, 7 and 21 days, until you have solved it several times in a row.'],
  bot: ['Bot strength', 'Each level makes mistakes about as often as players near that rating: missed free pieces, blunders and slow mates.', 'The numbers are approximate. In test games, each level usually beat the one below it.'],
  gap: ['Why the clock matters', 'A game lost on time counts as a loss even if you were fine on the board.', 'When a big share of your games end that way, your rating sits below the level you play at when you finish. Finishing your games closes that gap, with no new chess skill needed.'],
  scores: ['First-try score', 'How often you solved each kind of position on the first try, over your last 20 of that kind. Hints and retries count as misses.', 'Mix shows you more of your weakest kind.']
};
export const info = key => h('button', { type: 'button', class: 'info', 'data-info': key, 'aria-label': 'About: ' + INFO[key][0].toLowerCase() }, 'i');
function sheet(key) {
  let d = $('#sheet');
  if (!d) { d = h('dialog', { id: 'sheet', 'aria-labelledby': 'sheet-t' }, h('h2', { id: 'sheet-t' }), h('div', { class: 'sheet-body' }), h('button', { type: 'button', class: 'main', onclick: () => d.close() }, 'Got it')); d.addEventListener('click', e => { if (e.target === d) d.close(); }); document.body.append(d); }
  const [t, ...ps] = INFO[key]; d.querySelector('h2').textContent = t; d.querySelector('.sheet-body').replaceChildren(...ps.map(x => h('p', {}, x)));
  if (d.showModal) d.showModal(); else d.setAttribute('open', '');
}
document.addEventListener('click', e => { const b = e.target.closest && e.target.closest('[data-info]'); if (b) { e.preventDefault(); e.stopPropagation(); sheet(b.dataset.info); } }, true);

class Stage {
  init() {
    this.el = $('#stage'); this.owner = null; this.board = new BoardView($('#board'), m => this.owner && this.owner.onMove(m));
    $('#panel').addEventListener('keydown', e => { if (e.key === 'Escape') $('#panel button')?.focus(); });
  }
  own(c) {
    if (this.owner && this.owner !== c && this.owner.leave) this.owner.leave();
    if (this.owner !== c) { const p = $('#panel'); p.replaceChildren(); p.dataset.card = ''; p.dataset.tone = ''; p.classList.remove('story'); } // no buttons left over from the last owner
    this.owner = c; this.el.hidden = !c; if (!c) return; this.tools([]); this.loop(null); this.walk(null);
  }
  ask(t) { $('#ask').textContent = t; }
  tools(a) { $('#tools').replaceChildren(...a); }
  // q: which of the four questions is lit; done: it has been answered
  loop(q, on = true, checked = []) { const o = $('#loop'); o.hidden = !on; const lit = [].concat(q || []); for (const l of o.children) { l.classList.toggle('lit', lit.includes(l.dataset.q)); l.classList.toggle('done', checked.includes(l.dataset.q)); } }
  // the set as a pawn walking to the last rank. res: [1,.5,0,...]
  walk(res, n = 5) {
    const w = $('#walk'); w.hidden = !res; if (!res) { w.replaceChildren(); return; }
    if (w.children.length !== n + 2) { w.replaceChildren(...Array.from({ length: n + 1 }, (_, i) => h('i', { class: i % 2 ? 'cell l' : 'cell d' })), h('b', { class: 'walker' })); w.style.setProperty('--n', n + 1); w.children[n].innerHTML = QUEEN; }
    for (let i = 0; i <= n; i++) w.children[i].dataset.r = i < res.length ? (res[i] === 1 ? 'good' : res[i] ? 'ok' : 'bad') : i === n ? 'goal' : '';
    const p = w.lastChild; p.style.transform = `translateX(${res.length * 100}%)`; p.innerHTML = res.length >= n ? QUEEN : PAWN; p.classList.toggle('queen', res.length >= n);
    w.setAttribute('aria-label', `${res.length} of ${n} done`);
  }
  bar(i, n) { // plain progress for long lessons
    const w = $('#walk'); w.hidden = false; w.replaceChildren(h('span', { class: 'bar', style: `--p:${Math.round(100 * i / n)}%` })); w.setAttribute('aria-label', `${i} of ${n}`);
  }
  panel({ tone = '', title = '', text = [], rows = null, buttons = [], small = '' } = {}) {
    const p = $('#panel'); p.classList.remove('story'); p.dataset.tone = tone; p.dataset.card = title || rows || [].concat(text).some(Boolean) ? 1 : '';
    p.replaceChildren(...[title && h('h2', {}, title), ...[].concat(text).filter(Boolean).map(t => h('p', {}, t)), rows && h('ol', { class: 'rows' }, rows.map(r => h('li', { class: r.flag ? 'flag' : '' }, h('b', {}, r.k), h('span', {}, r.t)))), small && h('p', { class: 'small' }, small),
      buttons.length && h('div', { class: 'acts' }, buttons.map(b => h('button', { type: 'button', class: b.main ? 'main' : '', onclick: b.act, disabled: b.off }, b.t)))].filter(Boolean));
    if (p.dataset.card && title) { const q = p.getBoundingClientRect(), nav = document.querySelector('nav').offsetHeight; if (innerWidth < 860 && q.bottom > innerHeight - nav) scrollBy({ top: q.bottom - innerHeight + nav + 10, behavior: calm() ? 'auto' : 'smooth' }); } else if (innerWidth < 860 && scrollY) scrollTo({ top: 0, behavior: calm() ? 'auto' : 'smooth' });
  }
}
export const stage = new Stage();
