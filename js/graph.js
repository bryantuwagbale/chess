// The graph of a reviewed game: White's share of the board as a light area from below, and a dot on every key move of
// both players. The summary and the move-by-move view show the same one. Tap or drag anywhere to go there.
import { h } from './stage.js';
import { icon } from './icons.js';
import { KIND, WON } from './labels.js';

const NS = 'http://www.w3.org/2000/svg';
const el = (t, a = {}) => { const e = document.createElementNS(NS, t); for (const [k, v] of Object.entries(a)) e.setAttribute(k, v); return e; };
// A label as a round badge: a chess glyph (?? ? ?! !? ! !!) or an icon.
export const badge = k => { const [, ic, tone] = KIND[k] || KIND.G; return h('span', { class: 'kb', 'data-k': tone, 'aria-hidden': 'true' }, /^[?!]/.test(ic) ? ic : icon(ic)); };
const EDGE = 400; // four pawns up fills the graph as far as a lead can; only a checkmate fills it completely
export const share = cp => cp > WON ? 1 : cp < -WON ? 0 : .5 + .41 * Math.max(-1, Math.min(1, cp / EDGE));
export const DOTS = '!RTMSX'; // the labels that get a dot, besides the last move from the opening book

// r: the game from explain.js. seek(i): go to the position after move i. Returns the element, with at(i) to move its cursor.
export function graph(r, seek, { cursor = false } = {}) {
  const n = Math.max(1, r.n), X = i => i / n * 100, Y = i => 100 - 100 * share(r.score(i, 0)), pts = []; for (let i = 0; i <= r.n; i++) pts.push(`${X(i).toFixed(2)},${Y(i).toFixed(2)}`);
  const svg = el('svg', { viewBox: '0 0 100 100', preserveAspectRatio: 'none', 'aria-hidden': 'true' });
  svg.append(el('path', { class: 'lead', d: `M0,100L${pts.join('L')}L${X(r.n).toFixed(2)},100Z` }), el('line', { class: 'mid', x1: 0, x2: 100, y1: 50, y2: 50 }));
  const book = r.cl.lastIndexOf('K'), dots = []; for (let k = 0; k < r.n; k++) if (DOTS.includes(r.cl[k]) || k === book) dots.push(h('i', { class: 'pt', 'data-k': KIND[r.cl[k]][2], style: `left:${X(k + 1).toFixed(2)}%;top:${Y(k + 1).toFixed(2)}%` }));
  const cur = cursor ? h('b', { class: 'cur' }) : null, box = h('div', { class: 'graph' + (cursor ? ' trail' : ''), role: 'slider', tabindex: '0', 'aria-label': 'The game move by move. High is good for White, low is good for Black', 'aria-valuemin': '0', 'aria-valuemax': String(r.n), 'aria-valuenow': '0' }, svg, h('div', { class: 'pts' }, dots, cur));
  const to = e => { const q = box.getBoundingClientRect(); return Math.round(Math.max(0, Math.min(1, (e.clientX - q.left) / q.width)) * r.n); }, end = () => box.classList.remove('scrub');
  if (cursor) { // the cursor follows a finger exactly, and glides when you step with the buttons
    box.addEventListener('pointerdown', e => { try { box.setPointerCapture(e.pointerId); } catch { } box.classList.add('scrub'); seek(to(e)); });
    box.addEventListener('pointermove', e => { if (e.buttons) seek(to(e)); }); box.addEventListener('pointerup', end); box.addEventListener('pointercancel', end);
  } else { // on the summary a tap opens the game there, at the key move next to your finger if there is one
    box.addEventListener('click', e => { const i = to(e), near = dots.length ? [...Array(r.n).keys()].filter(k => DOTS.includes(r.cl[k]) && Math.abs(k + 1 - i) <= 14 / box.clientWidth * r.n).sort((a, b) => Math.abs(a + 1 - i) - Math.abs(b + 1 - i))[0] : undefined; seek(near === undefined ? i : near + 1); });
    box.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); seek(0); } });
  }
  box.at = i => { if (cur) cur.style.transform = `translateX(${X(i).toFixed(2)}%)`; box.setAttribute('aria-valuenow', String(i)); box.setAttribute('aria-valuetext', i ? `Move ${r.full[i - 1]}, ${KIND[r.cl[i - 1]] ? KIND[r.cl[i - 1]][0] : ''}` : 'Start'); };
  return box;
}
