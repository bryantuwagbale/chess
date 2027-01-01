// The page about your rival, in Review: why they win, how they play, and what to do about it. Opens from a row in the Review tab.
import { store } from './store.js';
import { stage, h, $, count, progress, rich, who, swap } from './stage.js';
import { icon } from './icons.js';
import { tactile } from './feel.js';
import { sync } from './sync.js';
import { rival } from './rival.js';
import { badge } from './graph.js';
import { MIN } from './scout.js';

const MONTHS = k => new Date(k.replace('/', '-') + '-15').toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
const tally = G => { const n = k => G.filter(e => k.includes(e.kind)).length, d = n('d'); return [count(n('w'), 'win'), count(n('lta'), 'loss', 'losses'), d && count(d, 'draw')].filter(Boolean).join(', '); };
// What is going on, in one line.
function state() {
  const G = rival.games(), st = rival.st, left = rival.pending().length, all = rival.total();
  if (st.at) return [`Looking for your games in ${MONTHS(st.at)}. ${G.length} found.`, 0, false]; if (st.err) return [st.err === 'nouser' ? 'Chess.com doesn\u2019t know your username. Check it in Review.' : 'Chess.com did not answer. Check your connection.', 0, false];
  if (left) return [`${all - left} of ${count(all, 'game')} reviewed. The rest follow on their own.`, (all - left + (sync.extra().some(e => e.id === sync.st.cur) ? sync.st.p : 0)) / all, true];
  return [G.length ? `${all < rival.slow().length ? `The newest ${all} are` : all === 1 ? 'It is' : `All ${all} are`} reviewed.${G.some(e => e.tc === 'bullet') && rival.slow().length < G.length ? ' Bullet only counts for the score.' : ''}` : rival.saved()?.full ? rival.meant() ? 'No games against a player with this name.' : 'No games in the last two years.' : 'Looking for your games.', 1, false];
}

// The row in the Review tab. Its text changes in place.
export function door(open) {
  const t = h('span'), sm = h('small'), b = h('button', { type: 'button', class: 'row two-line', id: 'rival', onclick: open }, icon('person_search', 'lead'), h('span', { class: 'tt' }, t, sm), icon('chevron_right'));
  const draw = () => { const n = rival.name, G = rival.games(), lost = G.filter(e => 'lta'.includes(e.kind)).length, won = G.filter(e => e.kind === 'w').length; t.replaceChildren(...(n ? [lost > won ? 'Why ' : 'You against ', h('b', { class: 'who' }, n), lost > won ? ' beats you' : ''] : ['Who do you want to beat?'])); sm.textContent = !n ? 'See why they win, and train for it' : G.length ? tally(G) : state()[0]; };
  draw(); const off = rival.on(() => b.isConnected ? draw() : off()); return b;
}

export class RivalPage {
  constructor(o) { this.o = o; this.y = 0; }
  show() {
    const box = $('#review'); stage.own(null); box.hidden = false; box.classList.add('sum'); if (!this.off) this.off = [rival.on(() => this.tick()), sync.on(() => this.tick())];
    if (rival.name) rival.look(); sync.keen = true; sync.run(); this.draw(); scrollTo(0, this.y);
  }
  stop() { sync.keen = false; for (const f of this.off || []) f(); this.off = null; const b = $('#review'); b.classList.remove('sum'); b.replaceChildren(); }
  on() { return !!this.bar && this.bar.isConnected && !$('#review').hidden; }
  // While games load only the status line moves. The page itself is drawn again when there is something new to say, and never while you read further down.
  tick() {
    if (!this.on()) return; progress(this.bar, ...state()); const key = this.key(); if (key === this.drawn) return;
    if (scrollY < 40 && !(document.activeElement && document.activeElement.id === 'rname')) this.draw(); else if (!this.wait) { this.wait = true; addEventListener('scrollend', () => { this.wait = false; this.tick(); }, { once: true }); }
  }
  key() { const left = rival.pending().length, all = rival.total(); return [rival.name, rival.st.at ? 'look' : rival.games().length, left ? (all - left >= MIN ? 'some' : 'few') : 'all', rival.st.err, rival.saved()?.full].join('|'); }
  go(v) { if (!v.trim()) return; document.activeElement?.blur(); rival.set(v); this.drawn = ''; this.y = 0; this.draw(); scrollTo(0, 0); }
  choice(n, s) { return h('button', { type: 'button', class: 'row two-line', onclick: () => this.go(n) }, icon('history', 'lead'), h('span', { class: 'tt' }, h('span', {}, h('b', { class: 'who' }, n)), h('small', {}, s))); }
  form() {
    const f = h('input', { id: 'rname', type: 'text', autocapitalize: 'off', autocomplete: 'off', spellcheck: 'false', enterkeyhint: 'go', value: rival.name }), often = rival.name ? '' : rival.often();
    return [h('form', { class: 'two', onsubmit: e => { e.preventDefault(); this.go(f.value); } }, h('label', { class: 'field' }, h('span', {}, 'Their Chess.com username'), f), h('button', { type: 'submit', class: 'main ib' }, icon('person_search'), 'Look')),
      often ? this.choice(often, 'The player you have met most') : null];
  }
  draw() {
    this.drawn = this.key(); const box = $('#review'), n = rival.name, head = (t, s) => h('header', { class: 'rhead' }, h('button', { type: 'button', class: 'plain back', 'aria-label': 'All games', onclick: this.o.back }, icon('arrow_back')), h('div', {}, h('h1', {}, t), h('p', { class: 'small' }, s)));
    this.bar = h('div', { class: 'rbar', role: 'status' });
    if (!n || !store.S.prefs.user) { box.replaceChildren(head('Your rival', 'One player you want to beat.'), h('p', {}, store.S.prefs.user ? 'The app finds your games against them, works out why they win, and makes a training set from your mistakes.' : 'First type your own Chess.com username in Review.'), ...(store.S.prefs.user ? this.form().filter(Boolean) : [])); return; }
    const near = rival.meant(), S = rival.report(), G = rival.games(), few = S.read < MIN, item = ([t, s]) => h('li', {}, h('b', {}, ...rich(t)), h('span', {}, ...rich(s)));
    progress(this.bar, ...state()); const open = x => { const e = G.find(e => e.rid === x.id), rec = e && rival.rec(e); if (rec) { this.y = scrollY; this.o.open(rec, x.k + 1); } };
    box.replaceChildren(...[head(n, S.n ? tally(G) + ' for you.' : 'Your rival'), this.bar,
      S.n ? h('div', { class: 'rscore', role: 'img', 'aria-label': tally(G) }, [['w', 'w'], ['d', 'd'], ['l', 'lta']].map(([k, f]) => [k, G.filter(e => f.includes(e.kind)).length]).filter(x => x[1]).map(([k, v]) => h('i', { 'data-k': k, style: `flex-grow:${v}` }, String(v)))) : null,
      near ? h('section', {}, h('h2', {}, 'Did you mean this player?'), this.choice(near[0], `${count(near[1], 'game')} against you`)) : null,
      S.n ? h('section', {}, h('h2', {}, ...rich(S.lost > S.won ? `Why ${who(n)} wins` : 'What decides these games')), few ? h('p', {}, S.n < MIN ? 'It takes at least three games to see a pattern.' : rival.pending().length ? 'This fills in once three games are reviewed.' : 'The reviews of these games are not on this phone.') : [S.why.length ? h('ol', { class: 'facts' }, S.why.map(item)) : null,
        S.bars.length ? [h('h3', {}, 'What went wrong, by count'), h('div', { class: 'bars', role: 'img', 'aria-label': 'What went wrong, by count' }, S.bars.map(([t, c]) => h('div', { class: 'hbar' }, h('span', {}, t), h('i', { style: `--w:${Math.round(100 * c / S.bars[0][1])}%` }), h('b', {}, String(c)))))] : null,
        S.show.length ? [h('h3', {}, 'See it happen'), h('div', { class: 'games' }, S.show.map(x => h('button', { type: 'button', class: 'row key', onclick: () => open(x) }, badge(rival.rec(G.find(e => e.rid === x.id)).cl[x.k]), h('span', { class: 'tt' }, h('span', {}, `You ${x.short || 'made a mistake'}`), h('small', {}, `Move ${x.full}, ${new Date(x.vs).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}`)))))] : null]) : null,
      S.style.length ? h('section', {}, h('h2', {}, ...rich(`How ${who(n)} plays`)), G.length > S.n ? h('p', { class: 'small' }, `From your newest ${S.n} games.`) : null, h('ul', { class: 'facts style' }, S.style.map(([ic, t, s]) => h('li', {}, icon(ic), h('b', {}, ...rich(t)), h('span', {}, ...rich(s)))))) : null,
      S.plan.length && !few ? h('section', {}, h('h2', {}, 'How to beat them'), h('ol', { class: 'facts' }, S.plan.map(item))) : null,
      h('details', {}, h('summary', {}, 'Choose someone else'), ...this.form().filter(Boolean)),
      rival.reviews().some(r => (r.tp || []).length) ? h('div', { class: 'more' }, tactile(h('button', { type: 'button', class: 'main ib', id: 'rtrain', onclick: () => { this.y = 0; rival.train(); } }, icon('build'), 'Train for the next game'))) : null].flat(3).filter(Boolean));
  }
}
