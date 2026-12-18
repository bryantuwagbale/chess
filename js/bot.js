// A practice opponent that errs about as often as real players at that level do.
// Rates: Chess Triage (Oct 2026, 5,718 Lichess games) for blunders, chessstats.gg for how often free pieces get taken.
import { Board, mCap, mTo, mFrom, VAL, Q, P, N, B, uci } from './core.js';
import { planOf, gains } from './coach.js';
import { MATE } from './engine.js';

export const LEVELS = {
  500: { slip: .095, blind: .30, mate: .60, heat: 85, raid: .22 }, 650: { slip: .085, blind: .25, mate: .72, heat: 65, raid: .20 },
  800: { slip: .075, blind: .19, mate: .84, heat: 48, raid: .14 }, 1000: { slip: .062, blind: .14, mate: .93, heat: 34, raid: .08 },
  1200: { slip: .048, blind: .09, mate: .97, heat: 25, raid: .05, depth: 4 }, 1400: { slip: .036, blind: .05, mate: .99, heat: 17, raid: .03, depth: 4 },
  1600: { slip: .028, blind: .03, mate: 1, heat: 12, raid: .02, depth: 4 }
};
export const depthFor = lv => (LEVELS[lv] || {}).depth || 3;
const pick = (a, w, R) => { let t = 0; const c = a.map(x => (t += w(x))); const r = R() * t; return a[Math.max(0, c.findIndex(x => x >= r))]; };
export const bookKey = b => (b.lo >>> 0).toString(36) + (b.hi >>> 0).toString(36);

// b: position with the bot to move. lines: every legal move scored. Returns a uci move.
export function botMove(b, lines, level, book, R = Math.random, raid = false) {
  const L = LEVELS[level] || LEVELS[500], all = lines.map(x => ({ ...x, m: b.find(x.uci), loss: lines[0].score - x.score })), best = all[0]; if (all.length === 1) return best.uci;
  const n = b.full, early = n <= 7;
  if (early && book && !raid) { const e = book[bookKey(b)]; if (e) { const o = e.split(' ').map(x => x.split(':')).filter(x => b.find(x[0])); if (o.length) return pick(o, x => +x[1], R)[0]; } }
  if (raid && n >= 2 && n <= 5) { const q = all.filter(x => (b.b[mFrom(x.m)] & 7) === Q && x.loss < 160); if (q.length) return q[Math.floor(R() * Math.min(3, q.length))].uci; }
  if (best.score > MATE - 300) { const k = MATE - best.score; if (k <= 1 ? R() < L.mate : R() < L.mate - .25) return best.uci; }
  const feel = x => { // how natural the move looks to a person
    let w = 1; const j = planOf(b, x.m); if (j) w += j.tier === 1 ? 1.4 : .5; if (mCap(x.m)) w += 1; b.make(x.m); if (b.inCheck()) w += .9; b.unmake(); const t = b.b[mFrom(x.m)] & 7; if (t === 6 && b.ph > 10) w *= .25; if (t === P && early && [0, 7].includes(mFrom(x.m) & 7)) w *= .45; return w;
  };
  const free = gains(b, 280)[0];
  if (free && mCap(best.m) && mTo(best.m) === free.to && R() < L.blind) { const o = all.filter(x => mTo(x.m) !== free.to && x.loss < 750); if (o.length) return pick(o, x => feel(x) * Math.exp(-(x.loss - o[0].loss) / L.heat), R).uci; }
  if (R() < L.slip) { const o = all.filter(x => x.loss >= 170 && x.loss <= 900 && x.score > 300 - MATE); if (o.length) return pick(o, x => feel(x) ** 1.6, R).uci; }
  const o = all.filter(x => x.loss <= 160); return pick(o, x => feel(x) * Math.exp(-x.loss / L.heat), R).uci;
}
