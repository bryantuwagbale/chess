// Shared screen parts: element helper, the board stage, the walking pawn, the answer panel.
import { BoardView } from './board.js';
import { icon } from './icons.js';
import { calm, fadeIn } from './motion.js';
import { tactile } from './feel.js';

export const $ = s => document.querySelector(s);
export function h(t, a = {}, ...kids) {
  const e = document.createElement(t);
  for (const k in a) { const v = a[k]; if (k === 'class') e.className = v; else if (k.startsWith('on')) e[k] = v; else if (v !== null && v !== undefined && v !== false) e.setAttribute(k, v === true ? '' : v); }
  for (const c of kids.flat(3)) if (c !== null && c !== undefined && c !== false) e.append(c);
  return e;
}
// New content for a box. Every part that has not changed stays the element it is, so no button vanishes under a finger and no picture
// blinks; a section that did change is gone through part by part.
export function renew(box, now) {
  let at = box.firstElementChild; const drop = end => { while (at !== end) { const x = at; at = at.nextElementSibling; x.remove(); } };
  for (const n of now) {
    let o = at; while (o && o !== n && !o.isEqualNode(n)) o = o.nextElementSibling;
    const like = !o && at && at.tagName === n.tagName && at.className === n.className;
    if (o) { drop(o); at = o.nextElementSibling; }
    else if (like && n.tagName === 'SECTION') { renew(at, [...n.children]); at = at.nextElementSibling; }
    else { box.insertBefore(n, at); if (like) drop(at.nextElementSibling); }
  }
  drop(null);
}
// Screen changes cross-fade in the Home Screen app (the tab bar stays put; see the view-transition rules in index.html).
// A new screen's board appears without moving pieces of its own.
export const swap = f => { stage.board.fresh = true; return document.documentElement.classList.contains('app') && document.startViewTransition && !calm() ? document.startViewTransition(f) : f(); };
// A card arriving: fades in and rises a few pixels.
export const rise = el => fadeIn(el, { dur: 260, rise: 8 });
// A status line with a progress bar under it, updated in place so the bar glides instead of jumping.
// on = false fades the bar out but keeps its space, so nothing below it moves.
export function progress(box, text, frac, on = true) {
  let p = box.querySelector(':scope > p.small'), b = box.querySelector(':scope > .bar');
  if (!p || !b || box.children.length !== 2) box.replaceChildren(p = h('p', { class: 'small' }), b = h('span', { class: 'bar' }));
  if (p.textContent !== text) p.textContent = text; b.style.setProperty('--p', `${(Math.max(0, Math.min(1, frac)) * 100).toFixed(2)}%`); b.classList.toggle('off', !on);
}
// A player's name inside a sentence: marked with Unicode isolates (which also keep a right-to-left name from scrambling
// the sentence around it), and drawn by rich() in the accent color.
export const who = name => `\u2068${name}\u2069`;
export const rich = t => { t = String(t); const out = []; let i = 0; for (const m of t.matchAll(/\u2068([^\u2069]*)\u2069/g)) { if (m.index > i) out.push(t.slice(i, m.index)); out.push(h('b', { class: 'who' }, m[1])); i = m.index + m[0].length; } if (i < t.length) out.push(t.slice(i)); return out; };
export const pause = ms => new Promise(r => setTimeout(r, calm() ? Math.min(ms, 150) : ms));
export const cap = s => s ? s[0].toUpperCase() + s.slice(1) : s;
export const num = n => Math.round(n).toLocaleString('en-US');
export const count = (n, one, many = one + 's') => `${num(n)} ${Math.round(n) === 1 ? one : many}`;
const PAWN = '<svg viewBox="40 39 432 432" aria-hidden="true"><path d="M256 92a54 54 0 0 1 32.6 97.1c9.5 1.4 16.4 6.6 16.4 13.4 0 7.9-9.2 14.3-21.4 14.5c2.5 52.6 26.8 86.6 58.4 105.5h-171.9c31.6-18.9 55.9-52.9 58.4-105.5c-12.2-.2-21.4-6.6-21.4-14.5 0-6.8 6.9-12 16.4-13.4A54 54 0 0 1 256 92zM160 334h192c9.9 0 18 8.1 18 18v8c0 5.5-4.5 10-10 10h-208c-5.5 0-10-4.5-10-10v-8c0-9.9 8.1-18 18-18zM140 382h232c7.7 0 14 6.3 14 14v12c0 5.5-4.5 10-10 10h-240c-5.5 0-10-4.5-10-10v-12c0-7.7 6.3-14 14-14z"/></svg>';
const QUEEN = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 20.8h14l-.7-3.2c.5-2.9 1.3-5.7 2.7-8.5l-3.9 3.3-.9-6.2-3.1 5.7L12 4.6l-1.1 7.3-3.1-5.7-.9 6.2L3 9.1c1.4 2.8 2.2 5.6 2.7 8.5z"/></svg>';

// Short explanations behind the "i" buttons
const INFO = {
  loop: null, // filled in below from Q
  mat: ['Material count', 'How many points you are up or down: pawn 1, knight 3, bishop 3, rook 5, queen 9.', 'The small line tracks it move by move. The dashed line is where you started, so a dip before a comeback is easy to spot. Tap a dot to jump to that move, or use \u2039 and \u203a.'],
  filter: ['What to train', 'Today\u2019s five is one set a day, made for you: your own mistakes that are due, positions about what goes wrong most in your reviewed games, and a challenge. Skip one and another takes its place.', 'Mix leans toward the question you miss most. The other choices drill one question at a time.', 'Knight forks are puzzles where your knight attacks two big pieces at once: a king, a queen or a rook.', 'Sprint is a game against your own best: three minutes, easy positions first, three misses. It changes nothing else.', 'Your rival is a set made from your games against one player you want to beat.', 'Mistakes holds positions you missed. Each one comes back after 10 minutes, then after 1, 3, 7 and 21 days, until you have solved it several times in a row.'],
  bot: ['Bot strength', 'Each level makes mistakes about as often as players near that rating: missed free pieces, blunders and slow mates.', 'The numbers are approximate. In test games, each level usually beat the one below it.'],
  gap: ['Why the clock matters', 'A game lost on time counts as a loss even if you were fine on the board.', 'When a big share of your games end that way, your rating sits below the level you play at when you finish. Finishing your games closes that gap, with no new chess skill needed.'],
  level: ['Your level', 'The difficulty you work at in each kind of position. Every position moves it up or down by up to 26 points, depending on how hard it was and whether you solved it first try.', 'New positions are picked near your level, so a rising level means you are solving harder positions. That is the clearest sign the training is working.', 'Only puzzles have a measured rating. For the other positions this uses a rough difficulty set by the app.'],
  rating: ['How hard it is', 'A puzzle rating comes from real people on Lichess: solving a puzzle counts like beating it, failing it like losing to it. Someone with the same puzzle rating there gets it right about half the time.', 'Lichess and Chess.com count differently, so don\u2019t compare it with your own rating point by point.', 'Some positions have no puzzle rating, because nobody has measured them. They come from real games, so you see how strong that player was on Lichess, and if they got it right.'],
  habits: ['Mistakes you repeat', 'This counts games, not mistakes: in how many of your last 10 reviewed games each habit was among your biggest mistakes.', 'Left a piece to be taken: you moved onto an attacked square, ignored a threat, or took away a guard.', 'Allowed a tactic or a mate: a fork, another short tactic, or checkmate.', 'Missed a big chance: a free piece, a strong move or a mate you didn\u2019t play.'],
  scores: ['First-try score', 'How often you solved each kind of position on the first try, over your last 20 of that kind. Hints and retries count as misses.', 'Mix shows you more of your weakest kind.']
};
// The four questions: icon, name, the question in plain words, what to look for
export const Q = {
  safe: ['shield', 'Safe?', 'What does their last move attack?', ['Look at the piece they just moved.', 'Is anything of yours attacked? If it is guarded and the trade would be even, it can stay.', 'Otherwise deal with it first: move it, guard it or block.']],
  free: ['redeem', 'Free?', 'Is anything of theirs unguarded?', ['Look for a piece of theirs that nothing protects.', 'Check that taking it does not lose you more back.']],
  force: ['swords', 'Force?', 'Do you have a strong check or capture?', ['Look at checks and captures before quiet moves.', 'Play one when it wins material or leads to mate.']],
  plan: ['route', 'Plan?', 'Nothing happening? Give a quiet move a job.', ['Bring out a piece, castle, or improve your worst piece.', 'The Plans tab shows what your openings aim for.']]
};
INFO.loop = ['The four questions', 'Ask them in this order before every move.', () => h('ul', { class: 'qlist' }, Object.values(Q).map(([ic, name, ask]) => h('li', {}, icon(ic), h('b', {}, name), h('span', {}, ask)))), 'Tap a question under the board for more. After you move, a lit question is one this position raised. A check means you handled it.'];
for (const [k, [ic, name, ask, tips]] of Object.entries(Q)) INFO['q-' + k] = [[ic, name], () => h('p', { class: 'lead' }, ask), () => h('ul', { class: 'tips' }, tips.map(t => h('li', {}, t)))];
const titleOf = key => [].concat(INFO[key][0]).pop();
export const info = key => h('button', { type: 'button', class: 'info', 'data-info': key, 'aria-label': 'About: ' + titleOf(key).toLowerCase() }, icon('info'));
// Action buttons get a Material icon when their label has one
const BI = { 'Hint': 'lightbulb', 'Skip': 'skip_next', 'Try again': 'replay', 'Show me': 'visibility', 'Show the move': 'visibility', 'What now?': 'help', 'Take back': 'undo', 'Take it back': 'undo', 'Next position': 'arrow_forward', 'Five more': 'arrow_forward', 'Today\u2019s five': 'arrow_forward', 'Next': 'arrow_forward', 'Review it': 'troubleshoot', 'End and review': 'troubleshoot', 'Keep playing': 'chess_knight', 'Drop it': 'delete', 'Back to games': 'arrow_back', 'Back to the review': 'arrow_back', 'Back to the game': 'arrow_back', 'Back to plans': 'arrow_back', 'Done': 'check', 'Finish': 'check', 'Got it': 'check', 'Play it anyway': 'arrow_forward', 'Sprint': 'timer', 'Start the clock': 'timer', 'End sprint': 'flag', 'Go again': 'replay', 'Keep going': 'arrow_forward', 'Choose a rival': 'person_search', 'See how far it is': 'person_search', 'Why they win': 'person_search' };
export const actBtn = b => { const e = h('button', { type: 'button', class: [b.main ? 'main' : '', BI[b.t] ? 'ib' : ''].filter(Boolean).join(' '), onclick: b.act, disabled: b.off }, BI[b.t] ? icon(BI[b.t]) : null, b.t); return b.main ? tactile(e) : e; }; // the main action taps on iPhone
// Segmented picker: one radio per option, as [value, label, small text].
export const seg = (id, label, o, val, on) => h('fieldset', { class: 'seg', id }, h('legend', {}, label), o.map(([v, t, s]) => h('label', {}, h('input', { type: 'radio', name: id, value: v, checked: String(v) === String(val), onchange: () => on(v) }), h('span', {}, t, s && h('small', {}, s)))));
export const toolBtn = (t, ic, act) => h('button', { type: 'button', class: 'plain ib', onclick: act }, icon(ic), t);
// The explanation sheet slides up from the bottom on the iOS sheet curve and slides back down when dismissed.
function sheet(key) {
  let d = $('#sheet');
  if (!d) {
    d = h('dialog', { id: 'sheet', 'aria-labelledby': 'sheet-t' }, h('h2', { id: 'sheet-t' }), h('div', { class: 'sheet-body' }), h('button', { type: 'button', class: 'main', onclick: () => shut(d) }, 'Got it'));
    d.addEventListener('click', e => { if (e.target !== d) return; const r = d.getBoundingClientRect(); if (e.clientY < r.top || e.clientY > r.bottom || e.clientX < r.left || e.clientX > r.right) shut(d); }); // a tap on the dimmed page, not on the sheet
    d.addEventListener('cancel', e => { e.preventDefault(); shut(d); }); // Escape
    document.body.append(d);
  }
  const [t, ...ps] = INFO[key]; d.querySelector('h2').replaceChildren(...(Array.isArray(t) ? [icon(t[0]), t[1]] : [t])); d.querySelector('.sheet-body').replaceChildren(...ps.map(x => typeof x === 'function' ? x() : h('p', {}, x)));
  clearTimeout(d.t); if (d.end) d.removeEventListener('transitionend', d.end); d.end = null; d.classList.remove('out');
  if (!d.open) { if (d.showModal) d.showModal(); else d.setAttribute('open', ''); d.getBoundingClientRect(); } // start from below the screen
  d.classList.add('in');
}
function shut(d) {
  if (!d.open || d.classList.contains('out')) return;
  const done = () => { clearTimeout(d.t); if (d.end) d.removeEventListener('transitionend', d.end); d.end = null; d.classList.remove('out'); if (d.close) d.close(); else d.removeAttribute('open'); };
  d.classList.remove('in'); d.classList.add('out'); if (calm()) return done();
  d.end = e => { if (e.target === d && e.propertyName === 'transform') done(); }; d.addEventListener('transitionend', d.end); d.t = setTimeout(done, 450);
}
// A move is played as the finger goes down, and the page may scroll to the answer before it comes up. The end of that tap must not press what came under it.
let onBoard = false; document.addEventListener('pointerdown', e => { onBoard = !!e.target.closest?.('.board'); }, true);
document.addEventListener('click', e => { if (onBoard && e.detail && !e.target.closest?.('.board')) { e.preventDefault(); e.stopImmediatePropagation(); } }, true);
document.addEventListener('click', e => { const b = e.target.closest && e.target.closest('[data-info]'); if (b) { e.preventDefault(); e.stopPropagation(); sheet(b.dataset.info); } }, true);

class Stage {
  init() {
    for (const li of document.querySelectorAll('#loop li[data-q]')) { const [ic, name] = Q[li.dataset.q]; li.replaceChildren(h('button', { type: 'button', 'data-info': 'q-' + li.dataset.q, 'aria-label': `${name} What it means` }, icon(ic, 'q-ic'), icon('check', 'done-ic'), name)); }
    for (const b of document.querySelectorAll('button.info')) if (!b.querySelector('svg')) b.replaceChildren(icon('info'));
    for (const b of document.querySelectorAll('#loop li[data-q] > button')) tactile(b);
    this.el = $('#stage'); this.owner = null; this.board = new BoardView($('#board'), m => this.owner && this.owner.onMove(m));
    // Reading a line or a game: drag sideways across the board to step through it, one move per notch, like a dial.
    // In a game you can also play moves: there a drag that starts on a piece that can move takes the piece.
    const R = this.board.root; let g = null;
    R.addEventListener('pointerdown', e => { g = this.scrubber && !this.board.holds() && (e.pointerType !== 'mouse' || e.button === 0) ? { x: e.clientX, y: e.clientY, used: 0, on: false, id: e.pointerId } : null; });
    R.addEventListener('pointermove', e => {
      if (!g || e.pointerId !== g.id || !this.scrubber) return; const dx = e.clientX - g.x, dy = e.clientY - g.y, step = Math.max(26, R.clientWidth / 10);
      if (!g.on) { if (Math.abs(dy) > 14 && Math.abs(dy) > Math.abs(dx)) { g = null; return; } if (Math.abs(dx) < 12) return; g.on = true; R.classList.add('scrubbing'); }
      while (dx - g.used >= step) { g.used += step; this.scrubber(-1); } // dragging right goes back
      while (dx - g.used <= -step) { g.used -= step; this.scrubber(1); } // dragging left goes forward, like turning a page
    });
    const end = () => { if (g && g.on) R.classList.remove('scrubbing'); g = null; }; R.addEventListener('pointerup', end); R.addEventListener('pointercancel', end);
    $('#panel').addEventListener('keydown', e => { if (e.key === 'Escape') $('#panel button')?.focus(); });
  }
  own(c) {
    if (this.owner && this.owner !== c && this.owner.leave) this.owner.leave();
    if (this.owner !== c) { const p = $('#panel'); p.replaceChildren(); p.dataset.card = ''; p.dataset.tone = ''; p.classList.remove('story', 'game'); this.board.fresh = true; this.scrub(null); } // no buttons left over from the last owner; the next position appears without motion
    this.owner = c; this.el.hidden = !c; if (!c) return; this.tools([]); this.loop(null); this.walk(null);
  }
  ask(t) { const a = $('#ask'); if (String(t).includes('\u2068')) a.replaceChildren(h('span', {}, ...rich(t))); else a.textContent = t; } // one inline run, so a name flows with the sentence
  tools(a) { $('#tools').replaceChildren(...a); }
  // f(+1 or -1) steps whatever is being read when you drag across the board; null turns it off.
  scrub(f) { this.scrubber = f || null; this.board.root.classList.toggle('scrub', !!f); }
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
    const w = $('#walk'); w.hidden = false; let b = w.querySelector(':scope > .bar'); if (!b || w.children.length !== 1) w.replaceChildren(b = h('span', { class: 'bar' }));
    b.style.setProperty('--p', `${Math.round(100 * i / n)}%`); w.setAttribute('aria-label', `${i} of ${n}`);
  }
  panel({ tone = '', title = '', text = [], rows = null, buttons = [], small = '', rate = null } = {}) {
    const p = $('#panel'), was = p.dataset.card ? p.dataset.tone : null; this.scrub(null);
    p.classList.remove('story', 'game'); p.dataset.tone = tone; p.dataset.card = title || rows || [].concat(text).some(Boolean) ? 1 : '';
    p.replaceChildren(...[title && h('h2', {}, title), ...[].concat(text).filter(Boolean).map(t => h('p', {}, t)), rows && h('ol', { class: 'rows' }, rows.map(r => h('li', { class: r.flag ? 'flag' : '' }, h('b', {}, r.k), h('span', {}, r.t)))), small && h('p', { class: 'small' }, small), rate && h('p', { class: 'rate' }, ...rate, info('rating')),
      buttons.length && h('div', { class: 'acts' }, buttons.map(actBtn))].filter(Boolean));
    if (p.dataset.card && was !== tone) rise(p); // a card arrives, or its verdict changes; the same card updating stays still
    if (p.dataset.card && title) this.bring(); else { clearTimeout(this.up); if (innerWidth < 860 && scrollY) scrollTo({ top: 0, behavior: calm() ? 'auto' : 'smooth' }); }
  }
  // On phones the card comes up until it is clear of the tabs, or until the sentence over the board is right under the clock. The empty
  // line above a short sentence keeps it out of the band iOS blurs there, so only the buttons may push it higher: up to the edge of the
  // screen, or with act as far as it takes to have them above the tabs.
  // With Reduce Motion the page jumps, so it waits for the tap to be over: the click would land on what slid under the finger.
  bring(act = true) {
    clearTimeout(this.up); if (innerWidth >= 860) return;
    this.up = setTimeout(() => {
      if (this.el.hidden) return; const box = e => e.getBoundingClientRect(), p = $('#panel'), acts = p.querySelector('.acts'), text = document.createRange(); text.selectNodeContents($('#ask'));
      const tabs = box($('nav')).top + new DOMMatrix(getComputedStyle(p).transform).f, clock = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--sat')) || 4, top = box(text).top; // a card that is still rising is measured where it ends up
      const card = Math.min(Math.max(0, Math.min(box(p).bottom + 10 - tabs, box($('#ask')).top - clock)), top - clock), need = acts ? box(acts).bottom + 4 - tabs : card, by = Math.max(card, act ? need : Math.min(need, top - 4));
      if (Math.abs(by) > 1) scrollBy({ top: by, behavior: calm() ? 'auto' : 'smooth' });
    }, calm() ? 60 : 0);
  }
}
export const stage = new Stage();
