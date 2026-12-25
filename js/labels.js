// What each move of a game was worth, and its label: the rules Chess.com publishes for its Game Review, worked out
// from the engine's scores. No engine and no screen in here, so the tests can feed it positions and scores directly.
import { Board, BLACK, P, N, VAL, mFrom, mTo, mCap, mPro, sqName } from './core.js';
import { threats } from './coach.js';
import { targets } from './motif.js';

export const WON = 29000; // engine scores past this are forced checkmates

// One letter per label, so a whole game fits in a short string: [name, icon or chess glyph, colour group].
export const KIND = {
  '!': ['Brilliant', '!!', 'brilliant'], R: ['Great', '!', 'great'], T: ['Tricky', '!?', 'tricky'], B: ['Best', 'star', 'best'], E: ['Excellent', 'thumb_up', 'best'], G: ['Good', 'check', 'good'],
  K: ['Book', 'menu_book', 'book'], F: ['Forced', 'arrow_forward', 'good'], I: ['Inaccuracy', '?!', 'inacc'], M: ['Mistake', '?', 'mistake'], S: ['Miss', 'close', 'miss'], X: ['Blunder', '??', 'blunder']
};
export const BAD = 'MSX'; // the labels that cost something

// The chance to score from an engine score in hundredths of a pawn: 0 lost, .5 even, 1 won. Newer players turn a lead
// into a win less often, so the same lead is worth less to them. Ten pawns up is as good as won, and so is a checkmate.
export const slope = elo => .0027 + .001 * Math.max(0, Math.min(1, ((elo || 1000) - 600) / 1600));
export const chance = (cp, elo) => 1 / (1 + Math.exp(-slope(elo) * Math.max(-1000, Math.min(1000, cp))));

// Chess.com's bands for the winning chances a move gives away.
export const band = loss => loss < .02 ? 'E' : loss < .05 ? 'G' : loss < .1 ? 'I' : loss < .2 ? 'M' : 'X';

// What the other side can take by force right after the move, less what the move itself took. Pawns don't count.
export function offer(b, m) {
  const got = VAL[mCap(m) & 7] + (mPro(m) ? VAL[mPro(m)] - VAL[P] : 0); let most = 0, at = -1, by = -1;
  b.make(m);
  for (const x of b.legal()) { if ((mCap(x) & 7) < N) continue; const g = b.see(x); if (g > most) { most = g; at = mTo(x); by = mFrom(x); } }
  b.unmake();
  return { net: most - got, at, by };
}
// A sacrifice: a knight, a bishop or more for clearly less, by choice. If you can take as much back right after, it is a
// trade. A piece that was lost whatever you did is no sacrifice either.
export function sacrifice(b, m) {
  const o = offer(b, m); if (o.net < 150) return null;
  b.make(m); let trade = true; for (const y of b.legal(o.by)) if (mTo(y) === o.at && b.see(y) >= o.net) { b.make(y); if (!b.legal().some(z => mCap(z) && b.see(z) >= o.net - 50)) trade = false; b.unmake(); } b.unmake(); if (trade) return null;
  const kept = b.legal().some(x => x !== m && offer(b, x).net < 100);
  return kept ? o : null;
}
// Points the side that just moved loses along the reply line, counted where the captures stop; 99 for a checkmate.
export function price(b, m, reply, after) {
  if (after < -WON) return 99;
  const us = b.turn, was = b.material(us), done = [m]; let worst = 0; b.make(m); const start = b.material(us) - was;
  for (const u of reply.slice(0, 8)) {
    const x = b.find(u); if (!x) break; const took = mCap(x) || mPro(x); b.make(x); done.push(x);
    if (!took || done.length > 8) { const now = was - b.material(us); worst = now; if (!took && done.length > 2) break; } else worst = was - b.material(us);
  }
  while (done.length) { b.unmake(); done.pop(); }
  return Math.max(worst, start < 0 ? -start : 0) / 100;
}
// Taking back on the square where they just took: natural, never great or tricky.
const retake = (m, last) => !!(mCap(m) && last && mCap(last) && mTo(last) === mTo(m));

// Every move of a game. look[i] is the engine's answer for the position before move i: { lines: [best, second best] },
// each { uci, score, pv } with the score for the side to move. elo: [White, Black]. book[i]: move i is a known opening move.
export function labels({ start, moves, look, elo = [0, 0], book = [] }) {
  const b = new Board(start), cl = [], loss = []; let last = 0;
  for (let i = 0; i < moves.length; i++) {
    const m = b.find(moves[i]), side = b.turn === BLACK ? 1 : 0, E = cp => chance(cp, elo[side]);
    const [best, next] = look[i].lines, after = look[i + 1].lines[0] ? -look[i + 1].lines[0].score : look[i + 1].over ?? 0;
    const same = !!best && best.uci === moves[i], d = same || !best ? 0 : Math.max(0, E(best.score) - E(after)); let k = band(d);
    if (book[i]) k = 'K'; else if (b.legal().length === 1) k = 'F';
    else {
      const was = cl[i - 1] || '-', now = same ? best.score : after; if (same) k = 'B';
      if (d < .02 && brilliant(b, m, now, next)) k = '!';
      else if (same && great(b, m, last, best, next, E, was)) k = 'R';
      else if ('GI'.includes(k) && tricky(b, m, last, best, look[i + 1], elo[side ^ 1])) k = 'T';
      else if ('MX'.includes(k)) {
        const cost = price(b, m, look[i + 1].lines[0] ? look[i + 1].lines[0].pv : [], after) >= 1;
        if (k === 'X' && !cost) k = 'M'; // a blunder loses material or lets a checkmate in
        if ('MX'.includes(was) || (was === 'I' && k === 'M')) k = 'S'; // their mistake was the chance, and it went by
      }
    }
    cl.push(k); loss.push('KF'.includes(k) ? 0 : d); b.make(m); last = m;
  }
  return { cl: cl.join(''), loss };
}
// Brilliant, strictly: a real sacrifice that is the best or nearly the best move, doesn't leave you worse, and wasn't
// needed: with the next best move the game must not have been won already.
function brilliant(b, m, now, next) {
  if (!next || now < -50 || next.score > 600) return false;
  return !!sacrifice(b, m);
}
// Great: the one move that keeps or changes the result, right after a slip by the other side. Every other move would have
// given a good part of it away. Picking up something that hangs there for free is only a good move, not a great one.
function great(b, m, last, best, next, E, was) {
  if (!next || retake(m, last) || !'IMSX'.includes(was) || (mCap(m) && b.see(m) >= 200)) return false;
  const e = E(best.score), n = E(next.score);
  return e - n >= .15 && ((e >= .65 && n < .6) || (e >= .42 && n < .32));
}
// Tricky: not the best move, but a sacrifice or a double threat with a single good answer, and that answer is not simply
// to take the piece.
function tricky(b, m, last, best, then, elo) {
  if (retake(m, last) || !then || then.lines.length < 2) return false;
  if (threats(b, 90).some(t => t.to === mFrom(m))) return false; // a retreat
  const [a, z] = then.lines; if (chance(a.score, elo) - chance(z.score, elo) < .2 || a.uci.slice(2, 4) === sqName(mTo(m))) return false;
  const kind = x => { const s = sacrifice(b, x); if (s) return 'sacrifice'; b.make(x); const T = targets(b, mTo(x)).filter(q => (b.b[q] & 7) !== P), mate = threatensMate(b); b.unmake(); return mate ? 'mate' : T.length > 1 ? 'fork' : ''; };
  const mine = kind(m), top = b.find(best.uci); return !!mine && (!top || kind(top) !== mine);
}
// Would the side that just moved checkmate next move if the other side passed?
function threatensMate(b) {
  if (b.inCheck()) return false; const f = b.fen().split(' '); f[1] = f[1] === 'w' ? 'b' : 'w'; f[3] = '-'; const x = new Board(f.join(' '));
  for (const m of x.legal()) { x.make(m); const mate = x.inCheck() && !x.legal().length; x.unmake(); if (mate) return true; }
  return false;
}

// Accuracy for one side, from 0 to 100 with one decimal: how close the moves came to the engine's.
const points = d => Math.max(0, Math.min(100, 103.1668 * Math.exp(-4.354 * d) - 3.1669)); // Lichess's curve for one move
export function accuracy(loss) {
  if (!loss.length) return null;
  const a = loss.map(points), mean = a.reduce((x, y) => x + y, 0) / a.length, harm = a.length / a.reduce((x, y) => x + 1 / Math.max(y, 1), 0);
  return Math.round(10 * (.37 * mean + .63 * harm)) / 10;
}
