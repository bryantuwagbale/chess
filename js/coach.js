// Turns a position into plain words: what is in danger, what is free, and what job a quiet move does.
// Every sentence is built from facts read off the board, never guessed.
import { Board, P, N, B, R, Q, K, VAL, NAMES, CASTLE, EP, mFrom, mTo, mCap, mPro, mFlag, uci, sqName, say } from './core.js';
import { MATE } from './engine.js';

const FILES = 'abcdefgh';
const nm = (b, s) => NAMES[b.b[s] & 7];
const on = (b, s) => `${nm(b, s)} on ${sqName(s)}`;
export const list = a => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1];

// A finished move as a sentence, read before it is made: "White's bishop took the knight on g5."
export function told(b, m) {
  const side = b.turn ? 'Black' : 'White', p = NAMES[b.b[mFrom(m)] & 7], c = mCap(m) & 7, t = sqName(mTo(m));
  if (mFlag(m) === CASTLE) return `${side} castled.`; if (mPro(m)) return `${side} made a new ${NAMES[mPro(m)]} on ${t}.`;
  return c ? `${side}'s ${p} took the ${NAMES[c]} on ${t}.` : `${side} moved the ${p} to ${t}.`;
}

// Board with the other side to move, or null when that would be illegal.
function flipped(b) { const f = b.fen().split(' '); f[1] = f[1] === 'w' ? 'b' : 'w'; f[3] = '-'; const x = new Board(f.join(' ')); return x.attacked(x.kg[(x.turn ^ 8) >> 3], x.turn) ? null : x; }

// Captures that win material for the side to move, biggest first, one per target.
export function gains(b, min = 90) {
  const seen = {}, out = [];
  for (const m of b.legal()) { if (!mCap(m)) continue; const g = b.see(m); if (g < min) continue; const t = mTo(m); if (!seen[t] || seen[t].gain < g) seen[t] = { m, uci: uci(m), from: mFrom(m), to: t, gain: g }; }
  for (const k in seen) out.push(seen[k]);
  return out.sort((x, y) => y.gain - x.gain);
}
// What the opponent would win if you passed.
export function threats(b, min = 90) {
  if (b.inCheck()) return []; const x = flipped(b); if (!x) return [];
  const out = gains(x, min);
  for (const m of x.legal()) { x.make(m); const mate = x.inCheck() && !x.legal().length; x.unmake(); if (mate) { out.unshift({ m, uci: uci(m), from: mFrom(m), to: mTo(m), gain: 9999, mate: true }); break; } }
  return out;
}
// What a capture wins in the end if both sides keep taking on that square, with moves they can really make: a pinned guard guards nothing.
function nets(b, m) {
  const s = mTo(m), v = VAL[mCap(m) & 7] + (mPro(m) ? VAL[mPro(m)] - VAL[P] : 0); let back = 0;
  b.make(m); for (const r of b.legal()) if (mCap(r) && mTo(r) === s) back = Math.max(back, nets(b, r)); b.unmake(); return v - back;
}
// Everything on the other side with too few guards, the most valuable first: taking it wins something on that square. Whether it pays
// depends on the rest of the board. ep: a pawn that can only be taken in passing.
export function free(b) {
  const best = {}, out = [];
  for (const m of b.legal()) {
    const v = mCap(m) ? nets(b, m) : 0; if (v < 90) continue; const ep = mFlag(m) === EP, to = ep ? mTo(m) + (b.turn ? 16 : -16) : mTo(m), q = best[to];
    if (!q || (q.ep && !ep) || (q.ep === ep && v > q.v)) best[to] = { to, from: mFrom(m), v, ep };
  }
  for (const k in best) out.push(best[k]); return out.sort((x, y) => VAL[b.b[y.to] & 7] - VAL[b.b[x.to] & 7]);
}
// Everything of the side to move that is attacked, the most valuable first. lost: it can be won. held: it can't, because a guard takes back.
export function attacked(b) {
  const us = b.turn, x = flipped(b), out = []; if (!x) return out; const caps = x.legal().filter(m => mCap(m));
  for (let s = 0; s < 120; s++) {
    if (s & 0x88) { s += 7; continue; } const p = b.b[s]; if (!p || (p & 8) !== us || (p & 7) === K || !b.attackers(s, us ^ 8).length) continue;
    const bad = caps.find(m => mTo(m) === s && nets(x, m) >= 90); out.push({ to: s, from: bad ? mFrom(bad) : -1, lost: !!bad, held: !bad && b.attackers(s, us).length > 0 });
  }
  return out.sort((a, z) => VAL[b.b[z.to] & 7] - VAL[b.b[a.to] & 7]);
}
// Why a piece on `to` can be won by the piece on `from`.
export const times = n => n === 1 ? 'once' : n === 2 ? 'twice' : n + ' times';
export function whyWinnable(b, from, to, past) {
  const c = b.b[to] & 8, a = b.b[from] & 7, t = b.b[to] & 7, guards = b.strength(to, c), hits = b.strength(to, c ^ 8);
  if (!guards) return `nothing ${past ? 'guarded' : 'guards'} it`;
  if (VAL[t] > VAL[a] + 50) return `a ${NAMES[t]} is worth more than a ${NAMES[a]}, so a guard ${past ? 'would not have saved' : 'does not save'} it`;
  return hits > guards ? `it ${past ? 'was' : 'is'} attacked ${times(hits)} and guarded ${times(guards)}` : `its guard ${past ? 'could not' : 'cannot'} take back safely`;
}
// The same as the end of a sentence about that piece, so it is clear which of the two is meant: "..., which is attacked twice".
export const because = (...a) => whyWinnable(...a).replace(/^(it (?=is |was ))?/, (_, it) => it ? ', which ' : ', and ');
export function threatText(b, t, them, past) {
  const x = flipped(b) || b;
  if (t.mate) return `${them} ${past ? 'was threatening' : 'threatens'} checkmate with ${say(x, t.m)}.`;
  return `${them}'s ${nm(b, t.from)} on ${sqName(t.from)} ${past ? 'was attacking' : 'attacks'} your ${on(b, t.to)}${because(b, t.from, t.to, past)}.`;
}
export function freeText(b, g) { return `Their ${on(b, g.to)} can be taken by your ${on(b, g.from)}: ${whyWinnable(b, g.from, g.to)}.`; }

// ---- quiet moves: what job does this one do?  tier 1 = a real plan, tier 2 = useful but small
const JOBS = {
  castle: ['Castle', 1], threat: ['Make a threat', 1], kick: ['Kick a piece', 1], break: ['Pawn break', 1], outpost: ['Outpost', 1], advance: ['Knight forward', 1],
  open: ['Rook to an open file', 1], aim: ['Aim at the king', 1], storm: ['Pawn storm', 1], trade: ['Trade while ahead', 1], develop: ['Finish developing', 1], upgrade: ['Upgrade a piece', 1],
  connect: ['Connect the rooks', 1], swap: ['Even trade', 2], space: ['Take space', 2], support: ['Back up the center', 2], guard: ['Deny a square', 2], air: ['Give the king air', 2], nudge: ['Small upgrade', 2]
};
export const jobName = k => JOBS[k][0], jobTier = k => JOBS[k][1];
const job = (k, why) => ({ k, name: JOBS[k][0], tier: JOBS[k][1], why });

const squares = n => n === 1 ? '1 square' : `${n || 'no'} squares`;
const kingZone = k => { const o = []; for (const d of [-17, -16, -15, -1, 0, 1, 15, 16, 17]) if (!((k + d) & 0x88)) o.push(k + d); return o; };
function zoneHits(b, s, z) { let n = 0; for (const q of z) if (b.hits(s, q)) n++; return n; }
const pawnsOn = (b, f, c) => { for (let r = 1; r < 7; r++) if (b.b[(r << 4) | f] === (c | P)) return true; return false; };
function pawnCanChase(b, s, by) { // could a `by` pawn ever attack s by walking forward?
  const f = s & 7, r = s >> 4;
  for (const x of [f - 1, f + 1]) { if (x < 0 || x > 7) continue; for (let q = 1; q < 7; q++) if (b.b[(q << 4) | x] === (by | P) && (by ? q > r : q < r)) return true; }
  return false;
}
function pawnGuard(b, s, c) { for (const d of c ? [15, 17] : [-15, -17]) { const q = s + d; if (!(q & 0x88) && b.b[q] === (c | P)) return q; } return -1; }

export function planOf(b, m) {
  const us = b.turn, them = us ^ 8, f = mFrom(m), t = mTo(m), p = b.b[f] & 7, cap = mCap(m) & 7, fl = mFlag(m);
  const rel = us ? 7 - (t >> 4) : t >> 4, relF = us ? 7 - (f >> 4) : f >> 4, ahead = b.material(us), ek = b.kg[them >> 3], z = kingZone(ek);
  if (fl === CASTLE) return job('castle', 'Your king leaves the middle and a rook joins the game.');
  const g0 = gains(b, 200).map(x => x.to), had = p > 1 && p < 6 ? b.reach(f) : 0, z0 = p > 1 && p < 6 ? zoneHits(b, f, z) : 0;
  const see = cap ? b.see(m) : 0;
  b.make(m);
  try {
    const me = flipped(b), now = p > 1 && p < 6 ? b.reach(t) : 0, checks = b.inCheck();
    const fresh = me ? gains(me, 200).filter(x => !g0.includes(x.to) && x.to !== t) : [];
    const hitsPiece = fresh.find(x => x.from === t) || fresh[0];
    if (p === P) {
      const hit = [t + (us ? -15 : 15), t + (us ? -17 : 17)].filter(q => !(q & 0x88) && b.b[q] && (b.b[q] & 8) === them);
      const piece = hit.find(q => (b.b[q] & 7) > P && (b.b[q] & 7) < K), pawn = hit.find(q => (b.b[q] & 7) === P);
      if (piece !== undefined && !cap) return job('kick', `Your pawn attacks the ${on(b, piece)}, so they have to spend a move on it.`);
      if (pawn !== undefined && !cap && (t & 7) > 1 && (t & 7) < 6) return job('break', `Your pawn now touches theirs on ${sqName(pawn)}. If pawns trade, lines open for pieces you already developed.`);
      const kf = ek & 7, side = kf > 4 ? 1 : kf < 3 ? -1 : 0, pf = t & 7, ok = b.kg[us >> 3] & 7;
      const wing = side === 1 ? pf > 4 : side === -1 ? pf < 3 : false, mine = side === 1 ? ok > 4 : ok < 3;
      const locked = b.b[0x33] === 1 && b.b[0x43] === 9 || b.b[0x34] === 1 && b.b[0x44] === 9 || b.b[0x43] === 1 && b.b[0x53] === 9;
      if (!cap && wing && rel >= 3 && relF >= 1 && (!mine || (locked && pf === 5))) return job('storm', `It marches at their king on ${sqName(ek)}. ${mine ? 'The center is locked, so they cannot punish it quickly.' : 'Your own king is on the other side, so the push costs you little.'}`);
      if (cap) return see > 60 ? null : job(ahead >= 200 ? 'trade' : 'swap', ahead >= 200 ? 'You are ahead, and every even trade makes that lead count for more.' : `Pawn for pawn. It opens the ${FILES[f & 7]}-file.`);
      if (hitsPiece) return job('threat', `It opens an attack on their ${on(b, hitsPiece.to)}.`);
      const cover = [t + (us ? -15 : 15), t + (us ? -17 : 17)].filter(q => !(q & 0x88));
      const held = cover.find(q => b.b[q] === (us | P) && (q & 7) > 1 && (q & 7) < 5 && [3, 4].includes(q >> 4));
      if (held !== undefined) return job('support', `It guards your pawn on ${sqName(held)}.`);
      if ((pf === 3 || pf === 4) && rel >= 3 && cover.length) return job('space', `A center pawn on ${sqName(t)} keeps their pieces off ${list(cover.map(sqName))}.`);
      if (rel === 2 && (pf === 0 || pf === 7)) {
        const q = cover[0], x = b; let who = -1; for (const a of x.attackers(q, them)) if ([N, B].includes(b.b[a] & 7)) who = a;
        if (who >= 0 && !b.b[q]) return job('guard', `Their ${on(b, who)} can no longer use ${sqName(q)}.`);
        if (Math.abs((b.kg[us >> 3] & 7) - pf) <= 1) return job('air', 'Your king gets an escape square, so back-rank mates stop working.');
      }
      return null;
    }
    if (p === K) return null;
    if (cap) {
      if (see > 60) return null; if (see < -60) return null;
      return ahead >= 200 ? job('trade', 'You are ahead, and every even trade makes that lead count for more.') : job('swap', `An even swap: your ${NAMES[p]} for their ${NAMES[cap]}.`);
    }
    if (hitsPiece && !checks) return job('threat', hitsPiece.from === t ? `It attacks their ${on(b, hitsPiece.to)}${because(b, t, hitsPiece.to)}.` : `It opens an attack on their ${on(b, hitsPiece.to)}.`);
    const pg = pawnGuard(b, t, us), pa = pawnGuard(b, t, them);
    if (p === N && rel >= 3 && pg >= 0 && pa < 0 && !pawnCanChase(b, t, them)) return job('outpost', `Your pawn on ${sqName(pg)} holds it there and no pawn of theirs can ever chase it off.`);
    if (p === N && rel >= 4 && pg >= 0 && pa < 0) return job('advance', `It sits deep in their half, held by your pawn on ${sqName(pg)}.`);
    if (p === R) {
      const fi = t & 7, own = pawnsOn(b, fi, us), opp = pawnsOn(b, fi, them), same = (f & 7) === fi;
      if (!same && !own && !opp) return job('open', `No pawns on the ${FILES[fi]}-file, so the rook sees all the way down it.`);
      if (!same && !own && opp) return job('open', `None of your pawns block the ${FILES[fi]}-file, so the rook leans on their pawn there.`);
      if (!same && own && fi > 1 && fi < 6) { for (let r = 1; r < 7; r++) { const q = (r << 4) | fi; if (b.b[q] === (us | P)) { const n = q + (us ? -16 : 16); if (!b.b[n] && b.hits(t, q)) return job('support', `It stands behind your ${FILES[fi]}-pawn, ready for the day that pawn moves up.`); break; } } }
    }
    const z1 = zoneHits(b, t, z);
    if ((p === Q || p === B) && z1 >= z0 + 2 || (p === N && z1 >= 2 && z1 > z0)) return job('aim', `It now covers ${z1} squares around their king.`);
    if (p === B) for (const q of us ? [0x17, 0x16] : [0x67, 0x66]) if (Math.abs((ek & 7) - (q & 7)) <= 1 && (ek >> 4) === (us ? 0 : 7) && rayTo(b, t, q) && !rayTo(b, f, q, t)) return job('aim', `It points straight at ${sqName(q)}, next to their king.`);
    if (p === Q && relF === 0 && rel > 0) { const r0 = us ? 0x70 : 0; let c = [], clear = true; for (let x = 0; x < 8; x++) if (b.b[r0 | x] === (us | R)) c.push(x); if (c.length === 2) { for (let x = c[0] + 1; x < c[1]; x++) if (b.b[r0 | x]) clear = false; if (clear) return job('connect', 'Nothing stands between your rooks now, so they protect each other.'); } }
    if ((p === N || p === B) && relF === 0) return job('develop', now > had ? `Your ${NAMES[p]} covered ${squares(had)} at home. From ${sqName(t)} it covers ${now}.` : `Your ${NAMES[p]} is off the back row, so your rooks are one step closer to working together.`);
    if (now - had >= 3) return job('upgrade', `Your ${NAMES[p]} covered ${squares(had)} from ${sqName(f)}. From ${sqName(t)} it covers ${now}.`);
    if (now - had >= 1) return job('nudge', `Your ${NAMES[p]} goes from ${squares(had)} to ${now}.`);
    return null;
  } finally { b.unmake(); }
}
function rayTo(b, s, q, ignore = -1) { // clear diagonal from s to q (q itself may be occupied)
  const df = (q & 7) - (s & 7), dr = (q >> 4) - (s >> 4); if (!df || Math.abs(df) !== Math.abs(dr)) return false;
  const d = Math.sign(df) + 16 * Math.sign(dr); for (let x = s + d; x !== q; x += d) if (b.b[x] && x !== ignore) return false; return true;
}

// ---- what went wrong with a move, from the engine's reply line
export const worth = v => v >= 850 ? 'a queen' : v >= 480 ? 'a rook' : v >= 280 ? 'a piece' : v >= 180 ? 'two pawns' : v >= 90 ? 'a pawn' : '';
export function lossText(b, m, reply, score) { // b before the move; reply = uci line after it; score = result for the mover
  const us = b.turn, them = us ? 'White' : 'Black'; const s0 = b.material(us);
  b.make(m); const done = []; let txt = '', first = '';
  try {
    let low = 0, at = 0;
    for (let i = 0; i < reply.length && i < 7; i++) { const x = b.find(reply[i]); if (!x) break; const w = say(b, x); if (!i) first = w; b.make(x); done.push(x); const d = b.material(us) - s0; if (i % 2 === 0 && d < low) { low = d; at = i; } if (b.inCheck() && !b.legal().length) { txt = i === 0 ? `${them} plays ${first}. That is checkmate.` : `${them} plays ${first}, with checkmate to follow.`; break; } }
    if (!txt) {
      const net = -(b.material(us) - s0), w = worth(net), w2 = worth(-low);
      if (score < 300 - MATE) txt = `${them} plays ${first}, with checkmate to follow.`;
      else if (w) txt = `${them} plays ${first} and comes out ahead by ${w}.`;
      else txt = first ? `${them} answers ${first} and takes over.` : '';
    }
  } finally { while (done.length) { b.unmake(); done.pop(); } b.unmake(); }
  return txt;
}

// Material the side to move nets along a line, measured once the captures stop.
export function swing(b, pv) {
  const us = b.turn, m0 = b.material(us); let n = 0, v = 0; for (const u of pv.slice(0, 8)) { const x = b.find(u); if (!x) break; const c = mCap(x) || mPro(x); b.make(x); n++; if (!c || b.turn === us) v = b.material(us) - m0; } while (n--) b.unmake(); return v;
}
export const CAUSES = {
  mate: ['Walked into mate', 'Before you move, look for their checks.'], missmate: ['Missed a mate', 'Look at every check before anything else.'],
  square: ['Moved onto an attacked square', 'Check what already covers the square you are moving to.'], threat: ['Ignored a threat', 'Ask what their last move attacks before you plan anything.'],
  guard: ['Left a piece unguarded', 'Ask what the piece you are moving was protecting.'], free: ['Missed a free piece', 'Scan for anything of theirs with no guard.'],
  combo: ['Allowed a short tactic', 'After you pick a move, look one step further: what check or capture does it give them?'], missed: ['Missed a strong move', 'Try every check and capture before you settle on a quiet move.'],
  fork: ['Walked into a fork', 'Look for squares where one of their pieces could hit two of yours.'], drift: ['Drifted', 'Nothing was lost on the spot, but another move did more. Pick a plan and play toward it.']
};
// before/after: engine results for the position and for the position after the move (other side to move)
export function causeOf(b, m, before, after) {
  const best = before.lines[0], rep = after.lines[0]; if (!best) return 'drift';
  if (rep && rep.score > MATE - 300) return 'mate';
  if (best.score > MATE - 300) return 'missmate';
  const thr = threats(b, 150); const bm = b.find(best.uci); const bestCap = bm && mCap(bm) && b.see(bm) >= 200;
  b.make(m);
  try {
    const r = rep && b.find(rep.uci); if (!r) return 'drift';
    const cap = mCap(r) & 7, g = cap ? b.see(r) : 0;
    if (cap && g >= 150) { if (mTo(r) === mTo(m)) return 'square'; if (thr.some(t => t.to === mTo(r))) return 'threat'; return 'guard'; }
    if (bestCap) return 'free';
    b.make(r); const t = mTo(r), us = b.turn; let hit = 0;
    for (let s = 0; s < 120; s++) { if (s & 0x88) { s += 7; continue; } const p = b.b[s]; if (p && (p & 8) === us && b.hits(t, s)) { const v = p & 7; if (v === K || VAL[v] > VAL[b.b[t] & 7] + 50 || (v > P && !b.attackers(s, us).length)) hit++; } }
    b.unmake(); if (hit >= 2 && swing(b, rep.pv) >= 90) return 'fork';
    if (swing(b, rep.pv) >= 90) return thr.length ? 'threat' : 'combo'; // their line wins material
  } finally { b.unmake(); }
  const gain = swing(b, best.pv), c = bm && (mCap(bm) || (b.make(bm), b.inCheck()) | (b.unmake(), 0));
  return gain >= 180 || (c && best.score >= 150) ? 'missed' : 'drift';
}

// Win chance from centipawns, the curve Lichess publishes. Used to size mistakes.
export const winPct = cp => cp > 9000 ? 100 : cp < -9000 ? 0 : 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * cp)) - 1);
