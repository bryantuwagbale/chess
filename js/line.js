// A line of play turned into steps: the board after each move, what the move does in plain words,
// and the material count. Every sentence is built from facts read off the board.
import { Board, P, N, K, VAL, NAMES, CASTLE, EP, mFrom, mTo, mCap, mPro, mFlag, sqName, uci } from './core.js';
import { gains, threats, attacked, free, because, times, planOf, list } from './coach.js';
import { targets } from './motif.js';

const PTS = [0, 1, 3, 3, 5, 9, 0], NUM = ['', 'a', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight'];

// Material balance in points (pawn 1, knight and bishop 3, rook 5, queen 9), from the hero's side.
export function points(b, hero) {
  let v = 0;
  for (let s = 0; s < 120; s++) { if (s & 0x88) { s += 7; continue; } const p = b.b[s]; if (p) v += ((p & 8) === hero ? 1 : -1) * PTS[p & 7]; }
  return v;
}

// A line of moves is kept short: two characters per move, one for each square, and a third for a new piece.
const A64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_', NEW = { n: '!', b: '#', r: '$', q: '%' }, OLD = { '!': 'n', '#': 'b', $: 'r', '%': 'q' };
export const pack = line => line.map(u => A64[(u.charCodeAt(0) - 97) + 8 * (u[1] - 1)] + A64[(u.charCodeAt(2) - 97) + 8 * (u[3] - 1)] + (u[4] ? NEW[u[4]] : '')).join('');
export const unpack = s => ((s || '').match(/[\w-]{2}[!#$%]?/g) || []).map(x => { const at = c => { const i = A64.indexOf(c); return 'abcdefgh'[i % 8] + (1 + (i >> 3)); }; return at(x[0]) + at(x[1]) + (x[2] ? OLD[x[2]] : ''); });

// Cut a line where the position goes quiet: nobody in check, nothing to win, nothing left hanging.
export function settle(fen, line, max = 10) {
  const b = new Board(fen), out = [];
  for (const u of line) {
    if (out.length >= max) break;
    const m = b.find(u); if (!m) break;
    b.make(m); out.push(u);
    if (b.inCheck()) { if (!b.legal().length) break; continue; }
    if (gains(b, 90).length || threats(b, 90).length) continue;
    break;
  }
  return out;
}

function phrase(c) { const o = []; for (const t of [5, 4, 3, 2, 1]) if (c[t]) o.push(c[t] === 1 ? 'a ' + NAMES[t] : `${NUM[c[t]]} ${NAMES[t]}s`); return list(o); }

// What a line wins or loses overall, with equal captures cancelled out.
export function tally(hc, oc) {
  if (!hc.some(Boolean) && !oc.some(Boolean)) return { text: '', s: '', net: 0, won: '', lost: '' };
  const h = hc.slice(), o = oc.slice(); let queens = false;
  for (let t = 1; t <= 5; t++) { const k = Math.min(h[t], o[t]); h[t] -= k; o[t] -= k; if (t === 5 && k) queens = true; }
  for (let k = Math.min(h[2] + h[3], o[2] + o[3]); k > 0; k--) { h[h[3] ? 3 : 2]--; o[o[3] ? 3 : 2]--; }
  const won = phrase(h), lost = phrase(o), net = h.reduce((a, n, t) => a + n * PTS[t], 0) - o.reduce((a, n, t) => a + n * PTS[t], 0);
  const s = won && !lost ? `you've won ${won}` : lost && !won ? `you've lost ${lost}` : won && lost ? (net > 0 ? `you've won ${won} for ${lost}` : net < 0 ? `you've given ${lost} for ${won}` : `you've traded ${lost} for ${won}`) : 'material comes out even';
  return { text: queens ? `Queens are traded, and ${s}.` : s[0].toUpperCase() + s.slice(1) + '.', s, net, won: won && !lost ? won : '', lost: lost && !won ? lost : '' };
}

// The position before a move: what is attacked, what has too few guards. Only what is on the board, never that something "can be won":
// taking it may lose more somewhere else. hot = which of the four questions it raises.
export function facts(b, hero = b.turn) {
  const arrows = [], out = [], hot = [], me = b.turn === hero, [own, opp, Own, Opp] = me ? ['your', 'their', 'Your', 'Their'] : ['their', 'your', 'Their', 'Your'], on = s => `${NAMES[b.b[s] & 7]} on ${sqName(s)}`;
  if (b.inCheck()) { hot.push('safe'); out.push(`${me ? 'You' : 'They'} are in check.`); }
  const group = z => z.length === 1 ? on(z[0]) : z.length > 2 ? `${on(z[0])} and ${NUM[z.length - 1] || z.length - 1} more` : b.b[z[0]] === b.b[z[1]] ? `${NAMES[b.b[z[0]] & 7]}s on ${sqName(z[0])} and ${sqName(z[1])}` : `${on(z[0])} and ${on(z[1])}`;
  const loose = (a, z) => { // too few guards on z, and why
    const guards = b.strength(z, b.turn ^ 8), hits = b.strength(z, b.turn), it = `${Opp} ${on(z)}`;
    return !guards ? `${it} has no guard.` : VAL[b.b[z] & 7] > VAL[b.b[a] & 7] + 50 ? `${Own} ${on(a)} attacks ${opp} ${on(z)}.` : hits > guards ? `${it} is attacked ${times(hits)} and guarded ${times(guards)}.` : `${it} is guarded, but the guard cannot take back safely.`;
  };
  const T = threats(b, 150)[0];
  if (T) { hot.push('safe'); arrows.push([T.from, T.to, me ? 'bad' : 'plan']); out.push(T.mate ? `${me ? 'They' : 'You'} threaten checkmate on ${sqName(T.to)}.` : `${Opp} ${on(T.from)} attacks ${own} ${on(T.to)}.`); }
  const G = gains(b, 150)[0];
  if (G) { hot.push('free'); arrows.push([G.from, G.to, me ? 'plan' : 'bad']); out.push(loose(G.from, G.to)); }
  if (!out.length) { // nothing big: say what is attacked all the same, and only call it guarded when it is
    const A = attacked(b), t = A.find(q => q.lost), H = A.filter(q => q.held).map(q => q.to), n = H.length, F = free(b), W = F.filter(q => !q.ep).map(q => q.to);
    if (t) { hot.push('safe'); arrows.push([t.from, t.to, me ? 'bad' : 'plan']); out.push(`${Opp} ${on(t.from)} attacks ${own} ${on(t.to)}${because(b, t.from, t.to)}.`); }
    else {
      const said = n ? `${Own} ${group(H)} ${n > 1 ? 'are' : 'is'} attacked but guarded` : A.length ? `${Own} ${on(A[0].to)} is attacked, but only by a pinned piece` : `Nothing of ${me ? 'yours' : 'theirs'} is attacked`;
      out.push(`${said}${F.length ? '' : `, and nothing of ${me ? 'theirs' : 'yours'} is free to take`}.`);
    }
    if (F.length) { // no arrow: in 37 of the 129 training positions with a free pawn, taking it is a mistake
      hot.push('free'); out.push(W.length > 1 ? `${Opp} ${group(W)} have ${W.some(z => b.strength(z, b.turn ^ 8)) ? 'too few guards' : 'no guard'}.` : W.length ? loose(F.find(q => !q.ep).from, W[0]) : `${Opp} ${on(F[0].to)} can be taken in passing.`);
    }
  }
  return { text: out.join(' '), arrows, hot };
}

// Pieces of the other side that the piece on s attacks and that matter: the king, anything worth more, anything unguarded.

// The trap behind a piece given up: m puts it where it can be taken, and whoever takes it runs into checkmate, or into a check that also attacks
// something big. Checked move by move: the checking piece can't be taken, and after every answer what it attacks falls and pays for the piece.
// { text, arrow } or null. With more than one way to take, each of them has to run into it.
export function trap(b, m, hero) {
  const t = mTo(m), us = b.turn, me = us === hero, [own, opp] = me ? ['your', 'their'] : ['their', 'your'], cost = VAL[b.b[mFrom(m)] & 7] - VAL[mCap(m) & 7]; let first = null;
  const answer = (need, by) => { // the board after they took
    let best = null;
    for (const r of b.legal()) {
      const z = mTo(r), p = mPro(r) || b.b[mFrom(r)] & 7, f = mFrom(r), took = mCap(r) & 7; b.make(r); let hit = null;
      if (b.inCheck()) {
        const L = b.legal(), T = targets(b, z).filter(q => (b.b[q] & 7) !== K), king = b.hits(z, b.kg[b.turn >> 3]);
        if (!L.length) hit = { mate: true }; else if (king && L.every(x => mTo(x) !== z)) for (const q of T) if (L.every(x => {
          const lost = VAL[mCap(x) & 7]; b.make(x); const ok = b.legal().some(y => mFrom(y) === z && mTo(y) === q && b.see(y) - lost >= need - VAL[took]); b.unmake(); return ok;
        })) { hit = { q: b.b[q] & 7 }; break; }
      }
      b.unmake(); if (!hit || (best && (best.mate || (!hit.mate && best.q >= hit.q)))) continue;
      const go = `${own} ${NAMES[b.b[f] & 7]} ${took ? 'takes' : 'goes'} ${took ? 'on' : 'to'} ${sqName(z)}`;
      best = { ...hit, arrow: [f, z], text: `If ${opp} ${by} takes it, ${go}${hit.mate ? '. Checkmate.' : ` and attacks ${opp} king and ${NAMES[hit.q]}. That's a ${p === N || p === P ? 'fork' : 'double attack'}.`}` };
    }
    return best;
  };
  b.make(m);
  for (const x of b.inCheck() && !b.legal().length ? [] : b.legal().filter(x => mTo(x) === t)) { const by = NAMES[b.b[mFrom(x)] & 7]; b.make(x); const a = answer(cost, by); b.unmake(); if (!a) { first = null; break; } first = first || a; }
  b.unmake(); return first && { text: first.text, arrow: first.arrow };
}

// One move in words. b is the board before the move. x: material at the start, after this move, at the end.
export function narrate(b, m, hero, prev, x) {
  const f = mFrom(m), t = mTo(m), p = b.b[f] & 7, c = mCap(m) & 7, pro = mPro(m), us = b.turn, me = us === hero;
  const Own = me ? 'Your' : 'Their', own = me ? 'your' : 'their', opp = me ? 'their' : 'your', Who = me ? 'You' : 'They', name = NAMES[p];
  const chk0 = b.inCheck(), checkers = chk0 ? b.attackers(b.kg[us >> 3], us ^ 8) : [];
  const hung = !chk0 && threats(b, 90).some(q => q.to === f), guarded = c ? b.attackers(t, us ^ 8).length > 0 : false;
  const sv = c ? b.see(m) : 0, back = !!(c && prev && mCap(prev) && mTo(prev) === t), job = !chk0 && !c && !pro && mFlag(m) !== CASTLE ? planOf(b, m) : null;
  b.make(m);
  const chk = b.inCheck(), mate = chk && !b.legal().length, ksq = b.kg[b.turn >> 3], T = targets(b, t);
  const disc = chk && !b.hits(t, ksq), from = chk ? b.attackers(ksq, us) : [], lost = !mate && gains(b, 90).some(g => g.to === t);
  const named = T.filter(q => (b.b[q] & 7) !== K).map(q => `${NAMES[b.b[q] & 7]} on ${sqName(q)}`);
  b.unmake();

  let head;
  if (mFlag(m) === CASTLE) head = `${Who} castle`;
  else if (pro) head = `${Own} pawn ${c ? `takes ${opp} ${NAMES[c]} on ${sqName(t)} and` : `reaches ${sqName(t)} and`} becomes a ${NAMES[pro]}`;
  else if (c) head = `${Own} ${name} takes ${opp} ${NAMES[c]}${back ? ' back' : ''} on ${sqName(t)}${mFlag(m) === EP ? ' in passing' : ''}`;
  else head = `${Own} ${name} goes to ${sqName(t)}`;
  head += mate ? '. Checkmate.' : chk ? ', with check.' : '.';

  const d = [], other = me ? 'they take' : 'you take';
  if (chk0) d.push(p === K ? ((b.b[checkers[0]] & 7) === N ? "A knight check can't be blocked, so the king steps away." : 'The king steps out of check.') : c && checkers.includes(t) ? 'That takes the piece giving check.' : 'That blocks the check.');
  if (!mate) {
    if (disc) d.push('Moving that piece opened a line to the king: a discovered check.');
    if (named.length) d.push(`It ${chk ? 'also ' : ''}attacks ${opp} ${list(named)}${chk || named.length > 1 ? (p === N || p === P ? ". That's a fork" : ". That's a double attack") : ''}.`);
  }
  const snare = !mate && !back && lost && (!c || sv < -50) ? trap(b, m, hero) : null;
  const bad = !me && !mate && c && VAL[c] >= 300 && sv > 50 && x.after < x.start && x.end > x.start && !x.last;
  if (bad && named.length) d.pop(); // the comeback matters more than what the piece eyes next
  if (c && !back && !mate && (!named.length || c > P || bad)) {
    const why = !guarded ? 'Nothing guarded it.' : sv >= VAL[c] - 50 ? `That wins a ${NAMES[c]}${me ? '' : ' for them'}.`
      : sv > 50 ? `Even if ${other} back, a ${NAMES[c]} is worth more than a ${name}.` : sv >= -50 ? `If ${other} back, it's an even trade.`
      : snare ? snare.text : me && x.end > x.after ? 'A sacrifice. It pays off a few moves later.' : `${me ? 'You' : 'They'} give up a ${name} for a ${NAMES[c]}.`;
    if (hung && VAL[c] <= VAL[p] + 50) d.push(lost ? `That ${name} was lost anyway, so it grabs a ${NAMES[c]} first.` : `${why} It also gets ${own} ${name} out of the attack.`);
    else d.push(why);
  }
  if (snare && !d.includes(snare.text)) { if (d.length > 1) d.length = 1; d.push(snare.text); } else if (bad) d.push('It looks bad, but watch what comes next.');
  if (!c && !pro && !chk && !named.length) { if (hung) d.push(`${Own} ${name} gets out of the attack.`); else if (job) d.push(me ? job.why : `Their idea: ${job.name.toLowerCase()}.`); }

  const arrows = T.map(q => [t, q, me ? 'plan' : 'bad']); if (disc) for (const q of from) if (q !== t) arrows.push([q, ksq, me ? 'plan' : 'bad']);
  if (snare) arrows.push([...snare.arrow, me ? 'plan' : 'bad']);
  return { head, text: d.slice(0, 2).join(' '), arrows, mate };
}

// How your move dealt with the threat T, said plainly. b is the board before the move.
function between(a, z, s) {
  const df = (z & 7) - (a & 7), dr = (z >> 4) - (a >> 4); if (df && dr && Math.abs(df) !== Math.abs(dr)) return false;
  const st = Math.sign(df) + 16 * Math.sign(dr); for (let q = a + st; q !== z; q += st) if (q === s) return true; return false;
}
export function fixText(b, T, m, done = true) {
  if (!T || T.mate || !m) return ''; const f = mFrom(m), t = mTo(m), p = NAMES[b.b[f] & 7];
  const say = (a, z) => done ? a : z;
  if (f === T.to) return say('You moved it out of the way.', 'The fix: move it out of the way.');
  if (t === T.from) return say('You took the attacker.', 'The fix: take the attacker.');
  if ((b.b[T.from] & 7) > N && (b.b[T.from] & 7) < K && between(T.from, T.to, t)) return say('You blocked the line.', 'The fix: block the line.');
  b.make(m); const still = gains(b, 150).some(g => g.to === T.to), guards = b.hits(t, T.to); b.unmake();
  return still || !guards ? '' : say(`Your ${p} now guards it.`, `The fix: guard it with the ${p}.`);
}

// One move's effect on the totals: a capture wins that piece; a promotion swaps a pawn for the new piece.
function count(m, me, hc, oc) { const k = mCap(m) & 7, pro = mPro(m); if (k) (me ? hc : oc)[k]++; if (pro) { (me ? hc : oc)[pro]++; (me ? oc : hc)[P]++; } }

// What a whole line wins or loses for the hero.
export function lineTally(fen, line, hero) {
  const b = new Board(fen), hc = [0, 0, 0, 0, 0, 0, 0], oc = [0, 0, 0, 0, 0, 0, 0];
  for (const u of line) { const m = b.find(u); if (!m) break; count(m, b.turn === hero, hc, oc); b.make(m); }
  return tally(hc, oc);
}

// A finished puzzle line plus what follows it. tail: precomputed engine moves; without one, only recaptures on the last square.
export function withTail(fen, line, tail = '', max = 4) {
  const b = new Board(fen), out = [];
  for (const u of line) { const m = b.find(u); if (!m) return out; b.make(m); out.push(u); }
  if (tail) { for (const u of tail.split(' ')) { const m = b.find(u); if (!m) break; b.make(m); out.push(u); } return out; }
  for (let n = 0; n < max; n++) {
    const last = out.length ? out[out.length - 1].slice(2, 4) : ''; if (!b.legal().length) break;
    const g = gains(b, 90).find(x => sqName(x.to) === last); if (!g) break; b.make(g.m); out.push(g.uci);
  }
  return out;
}

// Steps 0..n: step 0 is the position before your move, step i the position after the i-th move of the line.
export function buildSteps(fen, line, hero, { lead = '', last = [] } = {}) {
  const b0 = new Board(fen), F = facts(b0, hero), start = points(b0, hero), c = new Board(fen), ms = [];
  for (const u of line) { const m = c.find(u); if (!m) break; ms.push(m); c.make(m); }
  const b = new Board(fen), hc = [0, 0, 0, 0, 0, 0, 0], oc = [0, 0, 0, 0, 0, 0, 0], mats = [], d = new Board(fen);
  for (const m of ms) { d.make(m); mats.push(points(d, hero)); } const end = mats.length ? mats[mats.length - 1] : start;
  const steps = [{ fen, last, arrows: F.arrows, head: lead || 'Before your move.', text: F.text, mat: start, me: false, chk: false }]; let prev = 0;
  ms.forEach((m, i) => {
    const me = b.turn === hero; count(m, me, hc, oc);
    const s = narrate(b, m, hero, prev, { start, after: mats[i], end, last: i === ms.length - 1 }); b.make(m); prev = m;
    steps.push({ u: uci(m), fen: b.fen(), last: [mFrom(m), mTo(m)], arrows: s.arrows, head: s.head, text: s.text, mat: mats[i], me, chk: b.inCheck(), mate: s.mate });
  });
  return { steps, sum: steps[steps.length - 1].mate ? { text: '', s: '', net: 0, won: '', lost: '' } : tally(hc, oc), hot: F.hot, line: ms.length };
}
