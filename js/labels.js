// What each move of a game was worth, and its label: the rules Chess.com publishes for its Game Review, worked out
// from the engine's scores. No engine and no screen in here, so the tests can feed it positions and scores directly.
import { Board, BLACK, P, N, R, K, VAL, mFrom, mTo, mCap, mPro, sqName } from './core.js';
import { threats } from './coach.js';
import { targets } from './motif.js';

export const WON = 29000; // engine scores past this are forced checkmates

// One letter per label, so a whole game fits in a short string: [name, icon or chess glyph, colour group].
export const KIND = {
  '!': ['Brilliant', '!!', 'brilliant'], R: ['Great', '!', 'great'], T: ['Tricky', '!?', 'tricky'], B: ['Best', 'star', 'best'], E: ['Excellent', 'thumb_up', 'best'], G: ['Good', 'check', 'good'],
  K: ['Book', 'menu_book', 'book'], F: ['Forced', 'arrow_forward', 'good'], I: ['Inaccuracy', '?!', 'inacc'], M: ['Mistake', '?', 'mistake'], S: ['Miss', 'close', 'miss'], X: ['Blunder', '??', 'blunder']
};
export const BAD = 'MSX'; // the labels that cost something

// The chance to score from an engine score in hundredths of a pawn: 0 lost, .5 even, 1 won. Ten pawns up is as good as
// won, and so is a checkmate. How steep the curve is comes from Chess.com's own numbers: see "Labels" in CLAUDE.md.
export const chance = cp => 1 / (1 + Math.exp(-.004 * Math.max(-1000, Math.min(1000, cp))));

// Chess.com's bands for the winning chances a move gives away.
export const band = loss => loss < .02 ? 'E' : loss < .05 ? 'G' : loss < .1 ? 'I' : loss < .2 ? 'M' : 'X';

// What the side to move can win right now by taking: { at, v: the piece there, g: what that nets, takes: [the moves] }. Pawns don't count.
export function loose(b) {
  const H = new Map();
  for (const x of b.legal()) {
    if ((mCap(x) & 7) < N) continue; const g = b.see(x); if (g <= 0) continue;
    const h = H.get(mTo(x)); if (!h || g > h.g) H.set(mTo(x), { at: mTo(x), v: mCap(x) & 7, g, takes: [x] }); else if (g === h.g) h.takes.push(x);
  }
  return [...H.values()];
}
const took = m => VAL[mCap(m) & 7] + (mPro(m) ? VAL[mPro(m)] - VAL[P] : 0);
// The most the other side can take right after the move, less what the move itself took.
export function offer(b, m) {
  b.make(m); const h = loose(b).sort((x, y) => y.g - x.g)[0]; b.unmake(); return h ? { ...h, net: h.g - took(m) } : { at: -1, v: 0, net: -took(m), takes: [] };
}
// If they take: the most you win back with your next move, and whether you can checkmate, whichever way they take.
function answer(b, takes) {
  let back = Infinity, mate = true;
  for (const t of takes) {
    let most = 0, over = false; b.make(t);
    for (const y of b.legal()) { if (mCap(y)) most = Math.max(most, b.see(y)); b.make(y); over ||= b.inCheck() && !b.legal().length; b.unmake(); }
    b.unmake(); back = Math.min(back, most); mate &&= over;
  }
  return { back, mate };
}
// A gift: a knight or more that they can win for clearly less, put or left there on purpose with this move.
// before: the position before their last move, to tell a piece that hung there all along from one that is offered now.
// other: the engine's other choice. If that leaves the same piece hanging, giving it up wasn't the point of this move.
// The least that counts is a knight for two pawns, or a rook for a bishop and a pawn, and it still has to be that much
// after your best reply: winning it straight back is only a trade. Players under 1000 get credit for seeing even that
// much, as on Chess.com, when they offer the very piece they moved.
export const isNew = elo => (elo || 1000) < 1000;
export function gift(b, m, before, elo, other) {
  const got = took(m), hung = before ? loose(before) : [], young = isNew(elo), found = []; b.make(m);
  for (const h of loose(b)) {
    const v = VAL[h.v], moved = h.at === mTo(m), cheap = h.takes.some(t => (b.b[mFrom(t)] & 7) !== K && VAL[b.b[mFrom(t)] & 7] < v - 50), least = h.v >= R && cheap ? 60 : 115; if (h.g - got < least) continue;
    if (!moved && hung.some(o => o.at === h.at && o.g >= h.g - 50)) continue;
    const { back, mate } = answer(b, h.takes); if (mate || (moved ? young || back < v : v - got - back >= least)) found.push({ ...h, net: h.g - got, moved, mate });
  }
  b.unmake(); found.sort((x, y) => y.net - x.net); const o = other && b.find(other); let still = []; if (o) { b.make(o); still = loose(b); b.unmake(); }
  const top = found.find(g => g.moved || g.mate || !still.some(h => h.at === g.at && h.g >= g.g - 50));
  // What was lost anyway is no gift: another move has to lose clearly less. With more than one on offer, the biggest is the one to talk about.
  return top && b.legal().some(x => x !== m && offer(b, x).net < Math.max(60, top.net - 115)) ? found[0] : null;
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
// not: moves that may not be called Brilliant. given: the labels of the first moves, when they are known already. Returns the labels, what each move lost, and the gift behind every Brilliant.
export function labels({ start, moves, look, elo = [0, 0], book = [], not = new Set(), given = '' }) {
  const b = new Board(start), cl = [], loss = [], gifts = {}, fens = []; let last = 0;
  for (let i = 0; i < moves.length; i++) {
    const m = b.find(moves[i]), side = b.turn === BLACK ? 1 : 0, before = i ? new Board(fens[i - 1]) : null; fens.push(b.fen());
    if (i < given.length) { cl.push(given[i]); loss.push(0); b.make(m); last = m; continue; }
    const [best, next] = look[i].lines, after = look[i + 1].lines[0] ? -look[i + 1].lines[0].score : look[i + 1].over ?? 0;
    const same = !!best && best.uci === moves[i], d = same || !best ? 0 : Math.max(0, chance(best.score) - chance(after)); let k = band(d);
    if (book[i]) k = 'K'; else if (b.legal().length === 1) k = 'F';
    else {
      const was = cl[i - 1] || '-', now = same ? best.score : after, g = next && !not.has(i) && brilliant(b, m, before, d, now, same ? next : best, elo[side]); if (same) k = 'B';
      if (g) { k = '!'; gifts[i] = g; }
      else if (same && great(m, last, best, next)) k = 'R';
      else if ('GI'.includes(k) && tricky(b, m, last, best, look[i + 1], before)) k = 'T';
      else if ('MX'.includes(k)) {
        const cost = price(b, m, look[i + 1].lines[0] ? look[i + 1].lines[0].pv : [], after) >= 1;
        if (k === 'X' && !cost) k = 'M'; // a blunder loses material or lets a checkmate in
        if ('MX'.includes(was) || (was === 'I' && k === 'M')) k = 'S'; // their mistake was the chance, and it went by
      }
    }
    cl.push(k); loss.push('KF'.includes(k) ? 0 : d); b.make(m); last = m;
  }
  return { cl: cl.join(''), loss, gifts };
}
// Brilliant: a gift that is the best or nearly the best move, doesn't leave you worse, and wasn't needed: with the best
// other move you must not be five pawns ahead already, unless this one checkmates. Never while in check, never a promotion.
function brilliant(b, m, before, d, now, other, elo) {
  if (d >= (isNew(elo) ? .07 : .045) || now < -40 || (other.score > 500 && !(now > WON && other.score < WON)) || b.inCheck() || mPro(m)) return null;
  return gift(b, m, before, elo, other.uci);
}
// Great: the only good move. Every other one would be a mistake, you are still in the game after it, and the next best
// move would not have won as well.
function great(m, last, best, next) {
  if (!next || retake(m, last)) return false; const e = chance(best.score), n = chance(next.score);
  return e - n >= .1 && e >= .4 && n < .7;
}
// Tricky: not the best move, but it puts the other side in a hard spot. It offers a piece, attacks two at once or threatens
// checkmate, and every answer but one is a mistake. If that answer is simply to take the piece, it isn't that tricky.
function tricky(b, m, last, best, then, before) {
  if (retake(m, last) || !then || then.lines.length < 2) return false;
  if (threats(b, 90).some(t => t.to === mFrom(m))) return false; // a retreat
  const [a, z] = then.lines, to = a.uci.slice(2, 4); if (chance(a.score) - chance(z.score) < .1 || to === sqName(mTo(m))) return false;
  const kind = x => { const g = gift(b, x, before); if (g) return g; b.make(x); const T = targets(b, mTo(x)).filter(q => (b.b[q] & 7) !== P), mate = threatensMate(b); b.unmake(); return mate ? 'mate' : T.length > 1 ? 'fork' : ''; };
  const mine = kind(m), top = b.find(best.uci), theirs = top ? kind(top) : ''; if (!mine || (mine.at !== undefined && to === sqName(mine.at))) return false;
  return typeof mine === 'string' ? theirs !== mine : typeof theirs === 'string';
}
// Would the side that just moved checkmate next move if the other side passed?
function threatensMate(b) {
  if (b.inCheck()) return false; const f = b.fen().split(' '); f[1] = f[1] === 'w' ? 'b' : 'w'; f[3] = '-'; const x = new Board(f.join(' '));
  for (const m of x.legal()) { x.make(m); const mate = x.inCheck() && !x.legal().length; x.unmake(); if (mate) return true; }
  return false;
}

// Accuracy for one side, from 0 to 100 with one decimal: how close all the moves came to the engine's. The curve is fitted
// to the numbers Chess.com gave more than 350 players, so it lands on the same scale: about 4 points off on average.
export function accuracy(loss) {
  return loss.length ? Math.round(1000 * (loss.reduce((a, d) => a + Math.exp(-3.4 * d), 0) / loss.length) ** 3.3) / 10 : null;
}

// How strong one side played in this one game, as a rating: its own rating, plus or minus what an accuracy above or below the usual one is worth.
// USUAL and WORTH were measured in January 2027 on 2,300 public rapid and blitz games with Chess.com's own accuracy: the accuracy that goes with a rating and
// a length, and how many rating points each point of it is worth, going by who won. Chess.com doesn't say how it gets its own number.
const USUAL = (elo, moves) => 22.9 + 7.93 * Math.log(elo) - 94.1 / moves, WORTH = elo => 27 + .03 * elo;
// own: the accuracy was worked out on this phone. In weak games that comes out higher than Chess.com's (4 points on average in 80 games around 400), and
// without taking it off the rating would flatter.
export function played(acc, elo, moves, own = false) {
  if (acc == null || !(elo >= 100) || moves < 10) return null; // too short to say
  if (own) acc -= Math.max(0, .2 * (80 - acc));
  return Math.max(100, Math.min(3000, Math.round((elo + WORTH(elo) * (acc - USUAL(elo, moves))) / 50) * 50));
}
