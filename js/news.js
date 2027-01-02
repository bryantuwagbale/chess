// What's new: a short tour that comes up once after an update, one page per change, and stays in Climb under Settings.
// Every change the owner can see gets a page here, in the same commit: add it at the top with the next number. Two sentences at most.
import { h, $ } from './stage.js';
import { icon } from './icons.js';
import { tactile } from './feel.js';
import { calm } from './motion.js';
import { store } from './store.js';
import { badge } from './graph.js';

const move = (k, name, text, score) => h('div', { class: 'n-move' }, badge(k), h('span', {}, h('b', {}, name), h('small', {}, text)), h('span', { class: 'mat' }, score));
const line = (ic, t, end) => h('div', { class: 'n-line' }, icon(ic), h('span', {}, t), end);
// n: counts up. d: the day it shipped. go: where "Show me" leads (GO in app.js). art: a small picture, made of real parts of the app.
export const NEWS = [
  { n: 16, d: '2027-01-02', t: 'The replay, like a trailer', x: 'The camera flies in over the board, and time slows at the move that decided the game. Then the graph glides into your review.', go: 'review', art: () => [line('play_circle', 'Slow motion at the key move', badge('X'))] },
  { n: 15, d: '2027-01-02', t: 'Your game, replayed', x: 'Before each review, the whole game flies by in under three seconds. You hear and feel the moves, and a tap skips it.', go: 'review', art: () => [line('play_circle', 'Replaying the game')] },
  { n: 14, d: '2027-01-02', t: 'Are you getting better?', x: 'Climb now counts the mistakes you repeat, next to the 10 games before. Each game review says it for that game too.', go: 'climb', art: () => [line('query_stats', 'Left a piece to be taken', h('b', {}, '5/10'))] },
  { n: 13, d: '2027-01-02', t: 'How strong you played', x: 'Every game review now gives both players a rating for that one game. It sits under the accuracy.', go: 'review', art: () => [line('query_stats', 'Played like 850')] },
  { n: 12, d: '2027-01-02', t: 'Knight forks', x: 'Train has a new set: find the square where your knight attacks two big pieces at once. Choose it in the menu at the top.', go: 'fork', art: () => [line('chess_knight', 'Knight forks')] },
  { n: 11, d: '2027-01-02', t: 'Why a sacrifice works', x: 'When a move gives up a piece, the app now shows the trap behind it. You see what happens if they take, with an arrow for the next move.', go: 'review', art: () => [line('chess_knight', 'If their king takes, you win the queen')] },
  { n: 10, d: '2027-01-02', t: 'New games show up sooner', x: 'The app now notices when Chess.com sends an old list, and looks in two more places. If a game is still missing, it says so.', go: 'review', art: () => [line('refresh', 'Refresh'), line('trophy', 'The game you just played')] },
  { n: 9, d: '2027-01-01', t: 'Beat your rival', x: 'Choose a friend in Review to see why they win and how they play. Train then has a set made from your mistakes against them.', go: 'rival', art: () => [line('person_search', 'Why your friend beats you', icon('chevron_right')), line('build', 'Train for the next game')] },
  { n: 8, d: '2027-01-01', t: 'Comparisons that fit', x: 'Reviews and puzzles now use new everyday comparisons. Each one matches what really happened in the move or the game.', go: 'review', art: () => [h('div', { class: 'n-move' }, badge('X'), h('span', {}, h('b', {}, 'Blunder'), h('small', {}, 'Like a bodyguard who walks off for a coffee.')))] },
  { n: 7, d: '2027-01-01', t: 'What\u2019s new', x: 'This tour comes up after an update, so you can keep up. You find it again in Climb, under Settings.', go: 'climb', art: () => [line('campaign', 'What\u2019s new', icon('chevron_right'))] },
  { n: 6, d: '2027-01-01', t: 'Three-minute sprint', x: 'Solve as many easy positions as you can, until the clock or three misses end it. Choose Sprint in the menu at the top of Train.', go: 'sprint', art: () => [h('div', { class: 'sprint' }, icon('timer'), h('b', { class: 'time' }, '2:14'), h('span', { class: 'n' }, '9 solved'), h('span', { class: 'lives' }, h('i', { class: 'gone' }), h('i', {}), h('i', {})))] },
  { n: 5, d: '2027-01-01', t: 'Newest game first', x: 'In Climb, your last ten games now start with the newest, on the left. Review lists your games in the same order.', go: 'climb', art: () => [h('div', { class: 'ten' }, [...'WWLWLWWDLW'].map(x => h('i', { class: 'g-' + x.toLowerCase() }, x)))] },
  { n: 4, d: '2027-01-01', t: 'Menus that match', x: 'The menu in Train and the calendar for your goal now look like the rest of the app.', go: 'menu', art: () => [line('local_fire_department', 'Today\u2019s five', icon('check')), line('shuffle', 'Mix')] },
  { n: 3, d: '2027-01-01', t: 'Try any move after a puzzle', x: 'Once you have the answer, move any piece to see what it would do. Best reply shows how they would answer.', go: 'train', art: () => [move('S', 'Mistake', 'You: queen to d2', '\u22123.4')] },
  { n: 2, d: '2027-01-01', t: 'Today\u2019s five', x: 'One set a day, made from your own games. Miss one day a week and your days in a row go on.', go: 'train', art: () => [line('local_fire_department', '12 days in a row')] },
  { n: 1, d: '2026-12-31', t: 'Move the pieces in a review', x: 'In any reviewed game, play a move of your own, for either side. You get its label, its score and the reason.', go: 'review', art: () => [move('B', 'Best', 'They: knight takes pawn on e4', '+0.6')] }
];
const LAST = NEWS[0].n, day = d => new Date(d + 'T12:00').toLocaleDateString('en-US', { month: 'long', day: 'numeric' });
// The pages not seen yet. Someone who has just started has nothing to catch up on.
export const unseen = (P, reps) => P.news === undefined && !reps && !P.user ? [] : NEWS.filter(x => x.n > (P.news || 0));
export const news = {
  go: () => { }, // set by app.js
  // After the opening. Only for a screen with nothing else open.
  check() { if (window.__quiet || document.querySelector('dialog[open]')) return; const { prefs, reps } = store.S, L = unseen(prefs, reps); if (L.length) this.open(L); else if (prefs.news === undefined) store.pref('news', LAST); },
  open(L = NEWS) {
    if ($('#news')) return; let i = 0, gone = false;
    const page = x => h('section', { class: 'n-page', 'aria-label': x.t }, h('div', { class: 'n-art', 'aria-hidden': 'true' }, x.art()), h('small', {}, day(x.d)), h('h2', {}, x.t), h('p', {}, x.x));
    const show = h('button', { type: 'button', onclick: () => { shut(); this.go(L[i].go); } }, 'Show me'), next = tactile(h('button', { type: 'button', class: 'main', onclick: () => i === L.length - 1 ? shut() : turn(i + 1) }, h('span', {})));
    const pages = h('div', { class: 'n-pages' }, L.map(page)), dots = h('div', { class: 'n-dots', role: 'img' }, L.map(() => h('i', {})));
    const d = h('dialog', { id: 'news', tabindex: '-1', 'aria-label': 'What\u2019s new' }, h('header', {}, h('b', {}, 'What\u2019s new'), h('button', { type: 'button', class: 'n-x', 'aria-label': 'Close', onclick: () => shut() }, icon('close'))), pages, dots, h('div', { class: 'acts' }, show, next));
    const at = k => { i = k; [...dots.children].forEach((e, j) => e.classList.toggle('on', j === i)); dots.hidden = L.length < 2; dots.setAttribute('aria-label', `${i + 1} of ${L.length}`); next.firstChild.textContent = i === L.length - 1 ? 'Done' : 'Next'; };
    const turn = k => { pages.scrollTo({ left: k * pages.clientWidth, behavior: calm() ? 'auto' : 'smooth' }); at(k); to = k; }; let to = -1;
    pages.addEventListener('scroll', () => { const k = Math.round(pages.scrollLeft / pages.clientWidth); if (to >= 0) { if (k === to) to = -1; return; } if (k !== i) at(k); }, { passive: true }); pages.addEventListener('pointerdown', () => { to = -1; }); // a swipe turns the page too
    const shut = () => { // however it is closed, it has been seen
      if (gone) return; gone = true; store.pref('news', LAST); const end = () => { d.close(); d.remove(); }; if (calm()) return end(); d.classList.remove('in'); d.classList.add('out'); setTimeout(end, 260);
    };
    d.addEventListener('cancel', e => { e.preventDefault(); shut(); }); d.addEventListener('click', e => { if (e.target === d && e.clientY < d.getBoundingClientRect().top) shut(); });
    at(0); document.body.append(d); d.showModal(); d.focus({ preventScroll: true }); d.getBoundingClientRect(); d.classList.add('in');
  }
};
