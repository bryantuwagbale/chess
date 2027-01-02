// What the sprint deals (js/sprint.js): which position comes next, and what counts as right. No screen in here, so tests can feed it.
import { Board, N, R, mFrom, mTo, uci } from './core.js';
import { targets } from './motif.js';

export const TIME = 180e3, LIVES = 3;
const KINDS = ['force', 'free', 'force', 'safe'], START = 450, STEP = 22; // how hard the first one is, and how much harder each next one gets
export const clock = ms => { const s = Math.ceil(Math.max(0, ms) / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
// The next position: n have been solved, k have been shown. Plans are left out, because there "right" is a matter of degree, and so are long lines.
export function pick(bank, n, k, not, rnd = Math.random) {
  const t = KINDS[k % KINDS.length], want = START + STEP * n, fits = L => L.filter(r => !not.has(r.id) && (!r.sol || r.sol.split(' ').length <= 3)), top = L => Math.max(0, ...L.map(r => r.r));
  let pool = fits(bank[t] || []); if (!pool.length || top(pool) < want) pool = fits(bank.force || []); // the other kinds run out of hard ones
  return pool.map(r => [r, Math.abs(r.r - want) + rnd() * 120]).sort((a, b) => a[1] - b[1])[0]?.[0];
}
// A puzzle where your knight attacks two big pieces at once (king, queen or rook), on the first move or a later one. Checkmates are left out.
export function knightFork(r) {
  if (!r.sol || /mateIn/.test(r.th || '')) return false; const b = new Board(r.f); if (r.l) b.play(r.l); const us = b.turn;
  return r.sol.split(' ').some(u => { const m = b.find(u); if (!m) return false; const mine = b.turn === us && (b.b[mFrom(m)] & 7) === N; b.make(m); return mine && targets(b, mTo(m)).filter(q => (b.b[q] & 7) >= R).length > 1; });
}
// Is u right here? k: how far into the line of a puzzle. A mate is always right.
export function right(r, b, m, k) { b.make(m); const mate = b.inCheck() && !b.legal().length; b.unmake(); return mate ? 'done' : r.sol ? (uci(m) === r.sol.split(' ')[k] ? (k >= r.sol.split(' ').length - 1 ? 'done' : 'on') : '') : r.ok.split(' ').some(x => x.split(':')[0] === uci(m)) ? 'done' : ''; }
