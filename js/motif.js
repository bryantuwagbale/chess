// What a move did, in one word, so it can sound and feel like it: mate, fork, pin (skewers count), promote, check,
// capture, castle or move. Read off the position after the move: the pieces that moved stand on `to`, the other side is to move.
import { K, P, VAL } from './core.js';

// Enemy pieces the piece on s attacks that matter: the king, anything worth more than it, or an unguarded piece.
export function targets(b, s) {
  const p = b.b[s], me = p & 8, out = [];
  for (let q = 0; q < 120; q++) {
    if (q & 0x88) { q += 7; continue; }
    const x = b.b[q]; if (!x || (x & 8) === me || !b.hits(s, q)) continue;
    const t = x & 7; if (t === K || VAL[t] > VAL[p & 7] + 50 || (t > P && !b.attackers(q, x & 8).length)) out.push(q);
  }
  return out;
}

const LINES = { 3: [15, 17, -15, -17], 4: [1, -1, 16, -16], 5: [1, -1, 16, -16, 15, 17, -15, -17] };
// A pin or a skewer: along one of its lines, the piece on s hits an enemy piece with a second enemy piece right behind it.
// Pin: the one behind is the king, or is worth more than both the front piece and the attacker (or is unguarded).
// A pawn in front counts only when the king is behind it on a diagonal or a rank.
// Skewer: the front piece is the king or the bigger piece, and the one behind is still worth taking.
export function pinOrSkewer(b, s) {
  const p = b.b[s], me = p & 8, v = VAL[p & 7], dirs = LINES[p & 7]; if (!p || !dirs) return false;
  const next = (q, d) => { q += d; while (!(q & 0x88) && !b.b[q]) q += d; return q & 0x88 || (b.b[q] & 8) === me ? -1 : q; };
  for (const d of dirs) {
    const f = next(s, d); if (f < 0) continue; const k = next(f, d); if (k < 0) continue;
    const F = b.b[f] & 7, B = b.b[k] & 7, guarded = q => b.attackers(q, me ^ 8).length > 0;
    if (F === P && (B !== K || d === 16 || d === -16)) continue; // a pawn only counts as pinned to its king, and not along a file (it can still push)
    if (F !== K && (B === K || (VAL[B] > VAL[F] + 50 && (VAL[B] > v + 50 || !guarded(k))))) return true;
    if (B !== P && B !== K && (F === K || VAL[F] > VAL[B] + 50) && (VAL[B] >= v - 50 || !guarded(k)) && (F === K || VAL[F] > v + 50 || !guarded(f))) return true;
  }
  return false;
}

// plain: what the move is without tactics ('promote', 'capture', 'castle' or 'move').
export function motif(b, to, plain = 'move') {
  const check = b.inCheck();
  if (check && !b.legal().length) return 'mate';
  if (to.some(s => b.b[s] && targets(b, s).length > 1)) return 'fork';
  if (to.some(s => pinOrSkewer(b, s))) return 'pin';
  if (plain === 'promote') return plain;
  return check ? 'check' : plain;
}
