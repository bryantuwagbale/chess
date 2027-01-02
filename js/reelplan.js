// The script for the replay before a review (reel.js): when every move lands, and the whole path of every piece, worked out before the first frame.
// The phone can then play it all on its graphics chip, so it stays smooth whatever the app is doing. No screen in here, so tests can feed it.
import { Board, K, P, mFrom, mTo, mPro, mCap } from './core.js';

const LEAD = 90, RUN = 2000, SLOW = 460, HOLD = 380; // ms: before the first move lands, all the moves of a long game, the slow-motion moment, the last position
// When each of n moves lands. Fast first, slower toward the end: that puts many moves into the moment after a tap in which an iPhone lets a page tap back
// (see feel.js). star: the move that decided the game, or -1. Time stretches before it and stands still a little after.
export function times(n, star = -1) {
  const run = Math.min(RUN, 600 + 36 * n), at = []; let add = 0;
  for (let i = 0; i < n; i++) { if (i === star) add += SLOW * .4; at.push(Math.round(LEAD + run * (1 - (1 - i / n) ** (1 / 1.7)) + add)); if (i === star) add += SLOW * .6; }
  return { at, end: at[n - 1] + HOLD };
}
// { at, end, b: the last position, took: per move, men: [{ p, path: [{ s, from, to }], s0, gone, pro }], tiles: Map square -> [[t, light 0 to 1]], last }
// path: the piece leaves at `from` and lands on s at `to`. gone: when it is taken. pro: { at, p } when a pawn becomes something else.
export function script(fen, mv, star = -1) {
  const b = new Board(fen), { at, end } = times(mv.length, star), men = [], on = new Map(), took = [], lit = new Map(); let last = [];
  for (let s = 0; s < 120; s++) if (!(s & 0x88) && b.b[s]) { const e = { p: b.b[s], s0: s, path: [], gone: 0, pro: null }; men.push(e); on.set(s, e); }
  const go = (e, s, t, ms) => { const prev = e.path.at(-1); e.path.push({ s, from: Math.max(prev ? prev.to : 0, t - ms), to: t }); on.set(s, e); };
  const light = (s, t0, t1, t2) => { const L = lit.get(s) || []; while (L.length && L.at(-1)[0] >= t0) L.pop(); L.push([t0, L.length ? L.at(-1)[1] * .5 : 0], [t1, 1], [t2, 0]); lit.set(s, L); };
  mv.forEach((u, i) => {
    const m = b.find(u); if (!m) { took.push(false); return; } const f = mFrom(m), t = mTo(m), p = b.b[f], e = on.get(f), T = at[i], ms = i === star ? SLOW * .7 : Math.min(240, Math.max(90, 2.4 * (T - (at[i - 1] ?? 0)))), cap = !!mCap(m);
    if (cap) { const s = b.b[t] ? t : (f & 0x70) | (t & 7), v = on.get(s); if (v) v.gone = T; on.delete(s); }
    on.delete(f); go(e, t, T, ms);
    if ((p & 7) === K && Math.abs(t - f) === 2) { const a = t > f ? f + 3 : f - 4, r = on.get(a); if (r) { on.delete(a); go(r, (f + t) / 2, T + 30, ms); } }
    if ((p & 7) === P && mPro(m)) e.pro = { at: T, p: (p & 8) | mPro(m) };
    b.make(m); took.push(cap); last = [f, t]; light(f, T - ms, T - ms * .4, T + 260); light(t, T - ms * .5, T, T + 340);
  });
  for (const s of last) lit.get(s).at(-1)[1] = 1; // the last move stays lit
  return { at, end, b, took, men, tiles: lit, last };
}
// Where the piece on the move everything turned on goes: the camera looks there.
export const spot = (mv, k) => { const u = mv[k]; return ('abcdefgh'.indexOf(u[2])) | ((u[3] - 1) << 4); };
