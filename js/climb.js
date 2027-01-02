// Where the rating is, where it needs to be, and what the timeouts are hiding.
import { store, today, TYPES } from './store.js';
import { stage, h, num, $, info, renew, count } from './stage.js';
import { icon } from './icons.js';
import { Q } from './train.js';
import { ccSaved, ccStale, ccLoad, ccName } from './cc.js';
import { sync } from './sync.js';
import { datePicker, setDate } from './menu.js';
import { news } from './news.js';
import { tally, myAcc, V } from './analysis.js';
import { countUp } from './motion.js';
import { habits, HABITS } from './habits.js';
import { celebrate, canBuzz, preview, tactile } from './feel.js';
const FEELS = [['move', 'Move'], ['capture', 'Capture'], ['castle', 'Castle'], ['promote', 'Promote'], ['check', 'Check'], ['pin', 'Pin'], ['fork', 'Fork'], ['mate', 'Mate']];
const START_LV = { safe: 560, free: 560, force: 640, plan: 600 }; // where each level starts on a new phone
// Accuracy and blunders per game over a run of reviewed games.
const form = G => { const A = G.map(myAcc).filter(x => x != null); return { n: G.length, acc: A.length ? A.reduce((x, y) => x + y, 0) / A.length : null, bl: G.reduce((x, r) => x + (tally(r).X || 0), 0) / Math.max(1, G.length) }; };

const DAY = 864e5, at = d => Date.parse(d + 'T12:00:00'), mon = t => new Date(t).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
const NS = 'http://www.w3.org/2000/svg', s = (t, a, txt) => { const e = document.createElementNS(NS, t); for (const k in a) e.setAttribute(k, a[k]); if (txt !== undefined) e.textContent = txt; return e; };
// If a share p of games is thrown away on the clock, the rating settles this far under the level shown in finished games.
export const hidden = p => p >= .5 ? Infinity : Math.round(400 * Math.log10((.5 / (1 - p)) / (1 - .5 / (1 - p))));
const series = cc => { const m = new Map(); for (const r of [...store.list('ratings'), ...(cc ? cc.games.map(g => ({ d: today(new Date(g.t)), t: g.t, r: g.r, cc: 1 })) : [])].sort((a, b) => (a.d + (a.t || 0)) < (b.d + (b.t || 0)) ? -1 : 1)) m.set(r.d, r); return [...m.values()]; };

function plot(box, room, R, goal, by) {
  const W = Math.max(280, room), H = Math.round(Math.min(260, Math.max(190, W * .5))), pad = { l: 8, r: 8, t: 22, b: 24 }, t0 = Math.min(at(R[0].d), at(today()) - 14 * DAY), t1 = Math.max(at(by), at(R[R.length - 1].d), t0 + DAY); const lo = Math.floor((Math.min(goal, ...R.map(r => r.r)) - 40) / 100) * 100, hi = Math.max(goal, ...R.map(r => r.r)) + 25;
  const X = t => pad.l + (t - t0) / (t1 - t0) * (W - pad.l - pad.r), Y = v => H - pad.b - (v - lo) / (hi - lo) * (H - pad.t - pad.b), last = R[R.length - 1]; const g = s('svg', { viewBox: `0 0 ${W} ${H}`, width: W, height: H, role: 'img', 'aria-label': `Rating from ${R[0].r} on ${mon(at(R[0].d))} to ${last.r} on ${mon(at(last.d))}. Goal ${goal} by ${mon(at(by))}.` });
  // No label sits on another one or on the goal line: first the dates and the goal, then your rating under its dot or over it, then the grid numbers that still have room.
  const text = (cls, t, x, y, end) => g.append(s('text', { class: cls, x, y, 'text-anchor': end ? 'end' : 'start' }, t)), wide = t => String(t).replace(/\D/g, '').length * 7.4 + String(t).replace(/\d/g, '').length * 5.8;
  const area = (t, x, y, end, big) => { const w = wide(t) * (big ? 1.7 : 1); return [end ? x - w : x, end ? x : x + w, y - (big ? 16 : 11), y + 3]; }, edge = W - pad.r, aim = `${goal} by ${mon(at(by))}`, lx = X(at(last.d)), ly = Y(last.r), near = lx + 10 + wide(last.r) * 1.7 > edge;
  const taken = [area(mon(t0), pad.l, H - 6), area(mon(t1), edge, H - 6, true)], free = a => !taken.some(b => a[0] < b[1] && b[0] < a[1] && a[2] < b[3] && b[2] < a[3]);
  const gy = Y(goal) + (near && last.r >= goal && free(area(aim, edge, Y(goal) + 18, true)) ? 18 : -7); taken.push(area(aim, edge, gy, true), [pad.l, edge, Y(goal) - 2, Y(goal) + 2]); // past the goal, your line runs over it at the right
  const nx = near ? edge : lx + 10, under = ly + (near ? 26 : 18), ny = [under, ly - 12].find(y => free(area(last.r, nx, y, near, true))) ?? under; taken.push(area(last.r, nx, ny, near, true), [lx - 7, lx + 7, ly - 7, ly + 7]);
  const step = [100, 200, 500].find(n => Y(0) - Y(n) > 15) || 1000;
  for (let v = Math.floor(lo / step) * step + step; v < goal; v += step) { g.append(s('line', { class: 'grid', x1: pad.l, x2: edge, y1: Y(v), y2: Y(v) })); if (free(area(v, edge, Y(v) - 5, true))) text('tick', v, edge, Y(v) - 5, true); }
  g.append(s('line', { class: 'goal', x1: pad.l, x2: edge, y1: Y(goal), y2: Y(goal) }), s('line', { class: 'pace', x1: lx, y1: ly, x2: X(at(by)), y2: Y(goal) })); text('lab', aim, edge, gy, true);
  if (R.length > 1) g.append(s('path', { class: 'line', d: 'M' + R.map(r => `${X(at(r.d)).toFixed(1)} ${Y(r.r).toFixed(1)}`).join('L') })); for (const r of R.slice(-60)) g.append(s('circle', { class: 'pt', cx: X(at(r.d)), cy: Y(r.r), r: r === last ? 6 : 4 }));
  text('lab big', last.r, nx, ny, near); text('tick', mon(t0), pad.l, H - 6); text('tick', mon(t1), edge, H - 6, true);
  const tip = h('div', { class: 'tip', hidden: true }); g.addEventListener('pointermove', e => { const q = g.getBoundingClientRect(), x = (e.clientX - q.left) * W / q.width, r = R.reduce((a, c) => Math.abs(X(at(c.d)) - x) < Math.abs(X(at(a.d)) - x) ? c : a); tip.hidden = false; tip.textContent = `${r.r}, ${mon(at(r.d))}`; tip.style.left = Math.min(W - 110, Math.max(0, X(at(r.d)) - 50)) + 'px'; tip.style.top = Math.max(0, Y(r.r) - 44) + 'px'; }); g.addEventListener('pointerleave', () => { tip.hidden = true; }); box.replaceChildren(g, tip);
}
// Drawn in the same frame as the rest of the page, so nothing under it moves, and again when the phone turns.
function chart(box, R, goal, by) {
  let w = box.clientWidth; if (!box.firstChild) plot(box, w, R, goal, by); box.kept = true;
  new ResizeObserver(() => requestAnimationFrame(() => { if (box.isConnected && box.clientWidth && Math.abs(box.clientWidth - w) > 2) { w = box.clientWidth; plot(box, w, R, goal, by); } })).observe(box);
}

// Chess.com: one username fills in the rating, the chart and the last ten games. Review uses the same name.
const NET = () => !window.claude && window.top === window;
let cs = { u: '', st: '', at: 0 }, editing = false;
const ago = t => { const m = Math.round((Date.now() - t) / 60e3); return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : new Date(t).toDateString() === new Date().toDateString() ? 'at ' + new Date(t).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }) : 'on ' + mon(t); };
function refresh(user) {
  const n = ccName(user); if (!n) return; cs = { u: n, st: 'loading', at: Date.now() };
  ccLoad(user).then(x => { cs = { u: n, st: '', at: Date.now() }; fitGoal(x); }, e => { cs = { u: n, st: e.message === 'nouser' ? 'nouser' : 'offline', at: Date.now() }; }).then(() => { if (climb.on) climb.draw(); });
}
// A new phone starts on 800 by March. A player already past that gets their next step instead.
function fitGoal(x) {
  const P = store.S.prefs; if (store.list('ratings').length || P.goal !== 800 || P.by !== '2027-03-31' || !(x.now >= 800)) return;
  store.pref('goal', Math.ceil((x.now + 1) / 100) * 100 + 100); store.pref('by', today(new Date(Date.now() + 91 * DAY)));
}
const ccForm = P => h('form', { class: 'two', onsubmit: e => { e.preventDefault(); const i = $('#ccu'), v = i.value.trim(); if (!v) { i.focus(); return; } editing = false; i.blur(); if (ccName(v) !== ccName(P.user)) { store.pref('user', v); sync.stop(); sync.look(); } refresh(v); climb.draw(); } },
      h('label', { class: 'field' }, h('span', {}, 'Username'), h('input', { id: 'ccu', type: 'text', value: P.user || '', placeholder: 'Your Chess.com name', autocomplete: 'username', autocapitalize: 'none', autocorrect: 'off', spellcheck: 'false', enterkeyhint: 'go' })),
      h('button', { type: 'submit', class: 'main ib' }, icon('download'), 'Load'));
// Your real games, from full reviews: the test of whether training carries over.
function games() {
  const G = store.list('reviews').filter(r => r.fv >= V && !r.bot).sort((a, b) => (b.t || 0) - (a.t || 0)), now = form(G.slice(0, 10)), was = form(G.slice(10, 20));
  if (now.n < 3) return null;
  const cmp = (a, b, unit) => was.n < 3 || a == null || b == null || Math.abs(a - b) < (unit === '%' ? 1 : .1) ? '' : `${a > b ? 'up' : 'down'} ${unit === '%' ? count(Math.round(Math.abs(a - b)), 'point') : Math.abs(a - b).toFixed(1)} from the 10 before`;
  return h('section', {}, h('h2', {}, 'Your games'), h('div', { class: 'stats' },
    h('div', { class: 'stat' }, h('span', {}, 'Accuracy'), now.acc == null ? h('b', {}, 'none yet') : h('b', { 'data-count': Math.round(now.acc), 'data-unit': '%' }, Math.round(now.acc) + '%'), h('small', {}, cmp(now.acc, was.acc, '%'))),
    h('div', { class: 'stat' }, h('span', {}, 'Blunders per game'), h('b', { 'data-count': now.bl.toFixed(1), 'data-dp': 1 }, now.bl.toFixed(1)), h('small', {}, cmp(now.bl, was.bl, 'x')))),
    h('p', { class: 'small' }, `From full reviews of your last ${now.n} games${was.n >= 3 ? `, compared with the ${was.n} before` : ''}. Training is carrying over when accuracy rises and blunders fall.`));
}
function ccCard(P, cc, st) {
  if (!P.user || editing) return h('section', { class: 'ccme' }, h('h2', {}, 'Your Chess.com'), ccForm(P),
    editing ? h('button', { type: 'button', class: 'plain', onclick: () => { editing = false; climb.draw(); } }, 'Cancel') : h('p', { class: 'small' }, 'Fills in your rating, goal and recent games from your public profile.'));
  const av = h('span', { class: 'av', 'aria-hidden': 'true' }, (P.user.trim()[0] || '?').toUpperCase());
  const pic = cc && cc.avatar ? h('img', { class: 'av', src: cc.avatar, alt: '', onerror: e => e.target.replaceWith(av) }) : av;
  const line = cc ? (cc.now ? `Rapid ${num(cc.now)}${cc.best > cc.now ? `, best ${num(cc.best)}` : ''}` : 'No rated rapid games yet') : st === 'loading' ? 'Loading from Chess.com.' : st === 'nouser' ? 'Not found on Chess.com' : 'Not loaded yet';
  const note = st === 'loading' ? (cc ? 'Updating from Chess.com.' : '') : st === 'nouser' ? `No Chess.com player is called "${P.user}". Tap Change to fix it.` : st === 'offline' ? (cc ? `Chess.com did not answer. Showing what loaded ${ago(cc.at)}.` : 'Chess.com did not answer. Check your connection.') : cc ? `Updated ${ago(cc.at)}.` : '';
  return h('section', { class: 'ccme' }, h('div', { class: 'me' }, pic, h('div', { class: 'who' }, h('b', {}, P.user), h('span', {}, line)),
    h('button', { type: 'button', class: 'plain', onclick: () => { editing = true; climb.draw(); const i = $('#ccu'); if (i) { i.focus(); i.select(); } } }, 'Change')),
    note ? h('p', { class: 'small', role: 'status' }, note) : null);
}

// The settings are made once per visit. After that they only follow the values, so a switch slides over instead of being swapped for a
// new one, and a question about your backup stays until you answer it.
// The same mistakes, counted over your games: the clearest sign that a review helped.
function repeats() {
  const H = habits(store.list('reviews')); if (!H.length) return null; const { n, m } = H[0], all = m >= 10;
  return h('section', { class: 'repeats' }, h('h2', {}, 'Mistakes you repeat ', info('habits')), h('div', { class: 'bars' }, H.map(x => h('div', { class: 'hbar' }, h('span', {}, HABITS[x.k].t, all ? h('small', {}, `${x.was} in the 10 before`) : null), h('i', { style: `--w:${Math.round(100 * x.now / n)}%` }), h('b', {}, `${x.now}/${n}`)))),
    h('p', { class: 'small' }, `In how many of your last ${n} reviewed games it cost you. ${all ? 'A change of 1 to 3 games can be luck. 4 or more means something.' : `After ${20 - n - m} more you can compare.`}`));
}
const settings = () => h('section', { class: 'set' }, h('h2', {}, 'Settings'),
    h('label', { class: 'check' }, h('input', { type: 'checkbox', switch: '', id: 'snd', onchange: e => store.pref('sound', e.target.checked) }), h('span', {}, 'Sounds', h('small', {}, 'Moves, captures, checks, pins, forks and answers. Follows the silent switch.'))),
    canBuzz ? h('label', { class: 'check' }, h('input', { type: 'checkbox', switch: '', id: 'hap', onchange: e => store.pref('haptics', e.target.checked) }), h('span', {}, 'Haptics', h('small', {}, navigator.vibrate ? 'A different buzz for each kind of move.' : 'A tap you can feel on the board and buttons.'))) : null,
    h('div', { class: 'try' }, h('span', {}, 'Try each one', h('small', {}, 'How each kind of move you play sounds and feels.')),
      h('div', { class: 'pills' }, FEELS.map(([k, t]) => tactile(h('button', { type: 'button', 'data-k': k, onclick: () => preview(k) }, t))))),
    h('label', { class: 'check' }, h('input', { type: 'checkbox', switch: '', id: 'guard', onchange: e => store.pref('guard', e.target.checked) }), h('span', {}, 'Warn me before I hang something in practice games')), h('div', { class: 'two' }, h('label', { class: 'field' }, h('span', {}, 'Goal rating'), h('input', { id: 'goal', type: 'number', inputmode: 'numeric', onchange: e => { const v = +e.target.value; if (v >= 200 && v <= 3200) store.pref('goal', v); } })), h('div', { class: 'field' }, h('span', { 'aria-hidden': 'true' }, 'By'), datePicker('by', 'Reach your goal by', store.S.prefs.by, v => store.pref('by', v)))),
    h('button', { type: 'button', class: 'n-open', id: 'whatsnew', onclick: () => news.open() }, icon('campaign'), h('span', {}, 'What\u2019s new', h('small', {}, 'The latest changes, one by one.')), icon('chevron_right')),
    h('div', { class: 'backup' }, h('h3', {}, 'Backup'), h('p', { class: 'small' }, 'Move your progress to another browser, or keep a copy. Restoring replaces what this device has.'),
      h('div', { class: 'acts' }, h('button', { type: 'button', class: 'ib', onclick: () => saveBackup() }, icon('download'), 'Save a backup'), h('label', { class: 'filebtn ib' }, icon('upload'), h('span', {}, 'Restore a backup'), h('input', { type: 'file', accept: '.json,application/json', onchange: e => readBackup(e.target) }))),
      h('div', { id: 'bmsg', role: 'status' })),
    h('p', { class: 'small', id: 'where' }),
    h('details', {}, h('summary', {}, 'Where the positions come from'), h('p', { class: 'small' }, 'Real games and puzzles from the Lichess open database (CC0), analyzed there with Stockfish and checked again here. Your games are reviewed by Stockfish 18 (GPLv3), right on this phone. The bot you play against runs on a small engine written for this app. Pieces by Colin M.L. Burnett, CC BY-SA 3.0.')), h('p', { class: 'small', id: 'ver' }, `Version ${document.querySelector('meta[name=app-version]')?.content || 'dev'}`), h('claude-share', {}));
function follow(set, P) {
  for (const [id, on] of [['snd', P.sound !== false], ['hap', P.haptics !== false], ['guard', !!P.guard]]) { const e = set.querySelector('#' + id); if (e && e.checked !== on) e.checked = on; }
  const goal = set.querySelector('#goal'); if (goal !== document.activeElement && goal.value !== String(P.goal)) goal.value = P.goal; setDate(set.querySelector('#by'), P.by);
  const w = set.querySelector('#where'), t = store.where === 'cloud' ? 'Saved to your account, so it follows you between phone and computer.' : window.claude ? 'Saved in this browser for now.' : 'Saved in this browser. Use Backup to move it to another device.'; if (w.textContent !== t) w.textContent = t;
}

export const climb = {
  on: false,
  enter() { this.on = true; this.fresh = true; stage.own(null); $('#climb').hidden = false; $('#climb .set')?.remove(); this.draw(); }, leave() { this.on = false; $('#climb').hidden = true; }, onMove() { },
  draw() {
    const box = $('#climb'), S = store.S, P = S.prefs, net = NET(), me = net ? ccName(P.user) : ''; let st = cs.u === me ? cs.st : '';
    if (me && st !== 'loading' && ccStale(P.user) && !(st && Date.now() - cs.at < 60e3)) { refresh(P.user); st = 'loading'; }
    const cc = me ? ccSaved(P.user) : null, R = series(cc), start = net && !me && !R.length, all = cc && cc.games.length ? cc.games.filter(g => 'wltd'.includes(g.res)) : store.list('results').filter(r => 'wltd'.includes(r.res)).sort((a, b) => (b.t || 0) - (a.t || 0)), ten = all.slice(0, 10), t = ten.filter(r => r.res === 't').length, l = ten.filter(r => r.res === 'l').length, w = ten.filter(r => r.res === 'w').length, d = ten.length - w - l - t, last = R[R.length - 1];
    const weeks = last ? Math.max(.5, (at(P.by) - Date.now()) / (7 * DAY)) : 0, need = last ? Math.ceil((P.goal - last.r) / weeks) : 0, gap = ten.length >= 5 ? hidden(t / ten.length) : 0;
    if (['rnow', 'ccu'].includes(document.activeElement?.id)) return; // you are typing there
    const was = box.querySelector('.chart'), line = h('div', { class: 'chart' }); if (was && R.length) plot(line, was.clientWidth, R, P.goal, P.by);
    const set = box.querySelector('.set') || settings(), y = set.isConnected ? set.getBoundingClientRect().top : innerHeight; follow(set, P);
    renew(box, [
      net && !start ? ccCard(P, cc, st) : null,
      start ? h('header', { class: 'lead ccme' }, h('h1', {}, 'Who are you on Chess.com?'), h('p', {}, 'Your rating, goal and recent games fill in from your public profile.'), ccForm(P)) : h('header', { class: 'lead' }, h('h1', {}, !last ? (st === 'loading' ? 'Loading your rating' : 'Log your first rating') : last.r >= P.goal ? `${P.goal} reached.` : `${P.goal - last.r} points to go`), last && last.r < P.goal ? h('p', {}, `About ${need} points a week gets you to ${P.goal} by ${mon(at(P.by))}.`) : h('p', {}, last ? 'Time for the next one.' : st === 'loading' ? 'Reading your recent games on Chess.com.' : net ? 'Check the name above, or type your rapid rating below.' : 'Type your current Chess.com rapid rating below. One number is enough.'),
        last && last.r >= P.goal ? (() => { const g = Math.ceil((last.r + 1) / 100) * 100 + 100, by = today(new Date(Math.max(Date.now(), at(P.by)) + 91 * DAY)); return h('button', { type: 'button', class: 'main', onclick: () => { store.pref('goal', g); store.pref('by', by); } }, `Aim for ${g} by ${mon(at(by))}`); })() : null),
      ten.length ? h('section', { class: 'flags' }, h('div', { class: 'ten', role: 'img', 'aria-label': `Last ${count(ten.length, 'rated game')}: ${w} won, ${l + t} lost, ${t} of those on time, ${d} drawn. Newest on the left` }, ten.map(r => h('i', { class: 'g-' + r.res }, r.res === 't' ? clock() : r.res === 'w' ? 'W' : r.res === 'l' ? 'L' : 'D'))),
        h('p', { class: 'tally' }, w ? h('b', { class: 'g-w' }, count(w, 'win')) : null, l + t ? h('span', {}, h('b', { class: 'g-l' }, count(l + t, 'loss', 'losses')), t ? ` (${t} on time)` : '') : null, d ? h('b', {}, count(d, 'draw')) : null, h('small', {}, 'Newest on the left')),
        h('h2', {}, t ? `${t} of your last ${ten.length} ended on the clock` : `No timeouts in your last ${ten.length}`, ' ', info('gap')),
        h('p', {}, !t ? 'Your rating now shows your real level.' : l === 0 ? `You lost none of the ${w + d} you finished. Right now the clock is the opponent.` : gap === Infinity ? 'Half your games are decided by walking away. Your rating says very little about your chess.' : `At that rate your rating sits ${gap > 250 ? 'well over 200' : 'about ' + gap} points under the level you play at when you finish games.`)) : null,
      R.length ? h('section', { class: 'wide-chart' }, line, h('details', { open: !!box.querySelector('.wide-chart details[open]') }, h('summary', {}, 'See or fix the numbers'), h('table', {}, h('tbody', {}, [...R].reverse().slice(0, 30).map(r => h('tr', {}, h('td', {}, mon(at(r.d))), h('td', { class: 'n' }, String(r.r)), h('td', {}, r.cc ? h('span', { class: 'small' }, 'Chess.com') : h('button', { type: 'button', class: 'plain', 'data-id': r.id, 'aria-label': `Remove ${r.r} from ${mon(at(r.d))}`, onclick: () => store.del('ratings', r.id) }, 'Remove')))))))) : null,
      cc && cc.games.length ? null : h('section', {}, h('form', { class: 'two', onsubmit: e => { e.preventDefault(); const v = parseInt($('#rnow').value, 10); if (!(v >= 100 && v <= 3200)) { $('#rmsg').textContent = 'Type a rating between 100 and 3200.'; return; } $('#rnow').value = ''; $('#rnow').blur(); store.put('ratings', Date.now().toString(36), { d: today(), t: Date.now(), r: v }); } }, h('label', { class: 'field' }, h('span', {}, start ? 'No Chess.com? Type your rapid rating' : 'Rapid rating today'), h('input', { id: 'rnow', type: 'number', inputmode: 'numeric', min: 100, max: 3200, placeholder: last ? String(last.r) : '480' })), h('button', { type: 'submit', class: 'main' }, 'Save')), h('p', { class: 'small', id: 'rmsg', role: 'status' }, '')),
      games(), repeats(),
      S.reps ? h('section', {}, h('h2', {}, 'The four questions ', info('scores')), h('div', { class: 'bars' }, TYPES.map(k => { const a = S.hist[k].slice(-20), v = a.length ? Math.round(100 * a.reduce((x, y) => x + y, 0) / a.length) : 0; return h('div', { class: 'hbar' }, h('span', {}, Q[k][0]), h('i', { style: `--w:${v}%` }), h('b', {}, a.length ? v + '%' : 'new')); })), h('p', { class: 'small' }, `First-try score over your last 20 of each. ${count(S.reps, 'position')} so far.`),
        h('h3', {}, 'Your level ', info('level')), h('div', { class: 'levels' }, TYPES.map(k => { const d = S.lv[k] - START_LV[k]; return h('div', {}, h('span', {}, Q[k][0]), h('b', {}, String(S.lv[k])), h('small', {}, d ? `${d > 0 ? 'up' : 'down'} ${Math.abs(d)} since you started` : 'where you started')); }))) : null,
      set].filter(Boolean));
    const c = box.querySelector('.chart'); if (c && !c.kept) chart(c, R, P.goal, P.by);
    // Something new further up does not push the settings away while you are in them.
    const by = y < innerHeight - 90 ? set.getBoundingClientRect().top - y : 0; if (Math.abs(by) > 1) scrollBy(0, by);
    // Arriving on the tab, the numbers count up; later redraws just show them.
    if (this.fresh) { this.fresh = false; for (const e of box.querySelectorAll('[data-count]')) { const dp = +(e.dataset.dp || 0), u = e.dataset.unit || ''; countUp(e, +e.dataset.count, { dur: 900, fmt: n => n.toFixed(dp) + u }); } }
    this.cheer(P);
  },
  // A new best rating on Chess.com, or the goal reached: confetti, once each.
  cheer(P) {
    const cc = ccSaved(ccName(P.user)), best = cc && cc.best || 0; if (!best) return;
    const seen = P.seenBest || 0, goal = P.goal && cc.now >= P.goal && P.seenGoal !== P.goal;
    if ((seen && best > seen) || goal) setTimeout(() => this.on && celebrate('best'), 450);
    if (best !== seen) store.pref('seenBest', best); if (goal) store.pref('seenGoal', P.goal);
  }
};
const plural = (n, w) => `${num(n)} ${w}${n === 1 ? '' : 's'}`;
function saveBackup() {
  const a = h('a', { href: URL.createObjectURL(new Blob([JSON.stringify(store.backup())], { type: 'application/json' })), download: `chess-trainer-backup-${today()}.json` });
  document.body.append(a); a.click(); a.remove(); say(`Saved chess-trainer-backup-${today()}.json to your downloads.`);
}
function say(t, ...kids) { const m = $('#bmsg'); if (m) m.replaceChildren(h('p', { class: 'small' }, t), ...kids); }
async function readBackup(input) {
  const f = input.files && input.files[0]; input.value = ''; if (!f) return; let x = null;
  try { x = JSON.parse(await f.text()); if (!x || x.app !== 'climb' || !x.state) throw 0; } catch { return say("That file isn't a Chess Trainer backup."); }
  const when = x.at ? new Date(x.at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : 'that file';
  say(`Replace this device's progress with the backup from ${when}? It has ${plural(x.state.reps || 0, 'position')} and ${plural(Object.keys(x.docs.ratings || {}).length, 'rating')}.`,
    h('div', { class: 'acts' }, h('button', { type: 'button', class: 'main', onclick: () => { try { store.restore(x); climb.draw(); say(`Restored the backup from ${when}.`); } catch { say("That file isn't a Chess Trainer backup."); } } }, 'Replace'), h('button', { type: 'button', onclick: () => say('Kept what this device has.') }, 'Cancel')));
}
// A clock at the end of its time: a game lost on time
const clock = () => { const g = s('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true', class: 'clock' }); g.append(s('circle', { cx: 12, cy: 12, r: 8.6 }), s('path', { d: 'M12 6.8V12l3.6 2.4' })); return g; };
