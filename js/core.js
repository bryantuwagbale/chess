// Rules of chess on a 0x88 board: moves, FEN, SAN, PGN, exchange value.
// No dependencies. Used by the page, by the engine worker and by the offline tools.

export const P = 1, N = 2, B = 3, R = 4, Q = 5, K = 6, WHITE = 0, BLACK = 8;
export const NAMES = ['', 'pawn', 'knight', 'bishop', 'rook', 'queen', 'king'];
export const VAL = [0, 100, 320, 330, 500, 900, 20000];
export const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

const CH = '.PNBRQK..pnbrqk.';
const NDIR = [-33, -31, -18, -14, 14, 18, 31, 33];
const BDIR = [-17, -15, 15, 17];
const RDIR = [-16, -1, 1, 16];
const KDIR = [-17, -16, -15, -1, 1, 15, 16, 17];

export const sqName = s => 'abcdefgh'[s & 7] + ((s >> 4) + 1);
export const sqOf = n => (n.charCodeAt(0) - 97) | ((n.charCodeAt(1) - 49) << 4);
export const fileOf = s => s & 7, rankOf = s => s >> 4;

// ---- move packing: from | to<<7 | captured<<14 | promotion<<18 | flag<<21
export const EP = 1, CASTLE = 2, DOUBLE = 3;
export const mFrom = m => m & 127, mTo = m => (m >> 7) & 127, mCap = m => (m >> 14) & 15,
  mPro = m => (m >> 18) & 7, mFlag = m => (m >> 21) & 7;
const mk = (f, t, c, p, fl) => f | (t << 7) | (c << 14) | (p << 18) | (fl << 21);
export const uci = m => sqName(m & 127) + sqName((m >> 7) & 127) + (mPro(m) ? '..nbrq'[mPro(m)] : '');

// ---- hashing (fixed seed, so keys are the same everywhere)
let seed = 20261217;
const rnd = () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return (t ^ t >>> 14) | 0; };
const ZL = new Int32Array(16 * 128), ZH = new Int32Array(16 * 128), ZCL = new Int32Array(16), ZCH = new Int32Array(16), ZEL = new Int32Array(8), ZEH = new Int32Array(8);
for (let i = 0; i < 2048; i++) { ZL[i] = rnd(); ZH[i] = rnd(); }
for (let i = 1; i < 16; i++) { ZCL[i] = rnd(); ZCH[i] = rnd(); }
for (let i = 0; i < 8; i++) { ZEL[i] = rnd(); ZEH[i] = rnd(); }
const ZTL = rnd(), ZTH = rnd();

// ---- piece-square values (PeSTO), written from White's side, rank 8 first
const T = {
  mg: [null,
    [0,0,0,0,0,0,0,0,98,134,61,95,68,126,34,-11,-6,7,26,31,65,56,25,-20,-14,13,6,21,23,12,17,-23,-27,-2,-5,12,17,6,10,-25,-26,-4,-4,-10,3,3,33,-12,-35,-1,-20,-23,-15,24,38,-22,0,0,0,0,0,0,0,0],
    [-167,-89,-34,-49,61,-97,-15,-107,-73,-41,72,36,23,62,7,-17,-47,60,37,65,84,129,73,44,-9,17,19,53,37,69,18,22,-13,4,16,13,28,19,21,-8,-23,-9,12,10,19,17,25,-16,-29,-53,-12,-3,-1,18,-14,-19,-105,-21,-58,-33,-17,-28,-19,-23],
    [-29,4,-82,-37,-25,-42,7,-8,-26,16,-18,-13,30,59,18,-47,-16,37,43,40,35,50,37,-2,-4,5,19,50,37,37,7,-2,-6,13,13,26,34,12,10,4,0,15,15,15,14,27,18,10,4,15,16,0,7,21,33,1,-33,-3,-14,-21,-13,-12,-39,-21],
    [32,42,32,51,63,9,31,43,27,32,58,62,80,67,26,44,-5,19,26,36,17,45,61,16,-24,-11,7,26,24,35,-8,-20,-36,-26,-12,-1,9,-7,6,-23,-45,-25,-16,-17,3,0,-5,-33,-44,-16,-20,-9,-1,11,-6,-71,-19,-13,1,17,16,7,-37,-26],
    [-28,0,29,12,59,44,43,45,-24,-39,-5,1,-16,57,28,54,-13,-17,7,8,29,56,47,57,-27,-27,-16,-16,-1,17,-2,1,-9,-26,-9,-10,-2,-4,3,-3,-14,2,-11,-2,-5,2,14,5,-35,-8,11,2,8,15,-3,1,-1,-18,-9,10,-15,-25,-31,-50],
    [-65,23,16,-15,-56,-34,2,13,29,-1,-20,-7,-8,-4,-38,-29,-9,24,2,-16,-20,6,22,-22,-17,-20,-12,-27,-30,-25,-14,-36,-49,-1,-27,-39,-46,-44,-33,-51,-14,-14,-22,-46,-44,-30,-15,-27,1,7,-8,-64,-43,-16,9,8,-15,36,12,-54,8,-28,24,14]],
  eg: [null,
    [0,0,0,0,0,0,0,0,178,173,158,134,147,132,165,187,94,100,85,67,56,53,82,84,32,24,13,5,-2,4,17,17,13,9,-3,-7,-7,-8,3,-1,4,7,-6,1,0,-5,-1,-8,13,8,8,10,13,0,2,-7,0,0,0,0,0,0,0,0],
    [-58,-38,-13,-28,-31,-27,-63,-99,-25,-8,-25,-2,-9,-25,-24,-52,-24,-20,10,9,-1,-9,-19,-41,-17,3,22,22,22,11,8,-18,-18,-6,16,25,16,17,4,-18,-23,-3,-1,15,10,-3,-20,-22,-42,-20,-10,-5,-2,-20,-23,-44,-29,-51,-23,-15,-22,-18,-50,-64],
    [-14,-21,-11,-8,-7,-9,-17,-24,-8,-4,7,-12,-3,-13,-4,-14,2,-8,0,-1,-2,6,0,4,-3,9,12,9,14,10,3,2,-6,3,13,19,7,10,-3,-9,-12,-3,8,10,13,3,-7,-15,-14,-18,-7,-1,4,-9,-15,-27,-23,-9,-23,-5,-9,-16,-5,-17],
    [13,10,18,15,12,12,8,5,11,13,13,11,-3,3,8,3,7,7,7,5,4,-3,-5,-3,4,3,13,1,2,1,-1,2,3,5,8,4,-5,-6,-8,-11,-4,0,-5,-1,-7,-12,-8,-16,-6,-6,0,2,-9,-9,-11,-3,-9,2,3,-1,-5,-13,4,-20],
    [-9,22,22,27,27,19,10,20,-17,20,32,41,58,25,30,0,-20,6,9,49,47,35,19,9,3,22,24,45,57,40,57,36,-18,28,19,47,31,34,39,23,-16,-27,15,6,9,17,10,5,-22,-23,-30,-16,-16,-23,-36,-32,-33,-28,-22,-43,-5,-32,-20,-41],
    [-74,-35,-18,-18,-11,15,4,-17,-12,17,14,17,17,38,23,11,10,17,23,15,20,45,44,13,-8,22,24,27,26,33,26,3,-18,-4,21,24,27,23,9,-11,-19,-3,11,21,23,16,7,-9,-27,-11,4,13,14,4,-5,-17,-53,-34,-21,-11,-28,-14,-24,-43]]
};
const MGV = [0, 82, 337, 365, 477, 1025, 0], EGV = [0, 94, 281, 297, 512, 936, 0], PHV = [0, 0, 1, 1, 2, 4, 0];
export const PM = new Int32Array(16 * 128), PE = new Int32Array(16 * 128), PPH = new Int32Array(16);
for (let t = 1; t <= 6; t++) {
  PPH[t] = PPH[t | 8] = PHV[t];
  for (let r = 0; r < 8; r++) for (let f = 0; f < 8; f++) {
    const s = (r << 4) | f;
    PM[(t << 7) | s] = MGV[t] + T.mg[t][(7 - r) * 8 + f]; PE[(t << 7) | s] = EGV[t] + T.eg[t][(7 - r) * 8 + f];
    PM[((t | 8) << 7) | s] = -(MGV[t] + T.mg[t][r * 8 + f]); PE[((t | 8) << 7) | s] = -(EGV[t] + T.eg[t][r * 8 + f]);
  }
}

const CM = new Int32Array(128).fill(15);
CM[0] = 13; CM[7] = 14; CM[4] = 12; CM[0x70] = 7; CM[0x77] = 11; CM[0x74] = 3;

const ST = 9, MAXP = 1200;

export class Board {
  constructor(fen) { this.b = new Int8Array(128); this.kg = [0, 0]; this.st = new Int32Array(ST * MAXP); this.load(fen || START); }

  load(fen) {
    const [pos, t, c, e, h, n] = fen.trim().split(/\s+/);
    this.b.fill(0); this.lo = 0; this.hi = 0; this.mg = 0; this.eg = 0; this.ph = 0; this.sp = 0; this.kg[0] = this.kg[1] = -1;
    let r = 7, f = 0;
    for (const ch of pos) {
      if (ch === '/') { r--; f = 0; } else if (ch >= '1' && ch <= '8') f += +ch;
      else { const p = CH.indexOf(ch); if (p < 1) throw new Error('bad FEN'); const s = (r << 4) | f; this.b[s] = p; this.add(p, s); if ((p & 7) === K) this.kg[p >> 3] = s; f++; }
    }
    if (this.kg[0] < 0 || this.kg[1] < 0) throw new Error('bad FEN: a king is missing');
    this.turn = t === 'b' ? BLACK : WHITE;
    this.castle = 0;
    if (c && c !== '-') for (const x of c) this.castle |= { K: 1, Q: 2, k: 4, q: 8 }[x] || 0;
    this.ep = e && e !== '-' ? sqOf(e) : -1;
    this.half = +h || 0; this.full = +n || 1;
    if (this.turn) { this.lo ^= ZTL; this.hi ^= ZTH; }
    this.lo ^= ZCL[this.castle]; this.hi ^= ZCH[this.castle];
    if (this.ep >= 0 && !this.epUseful()) this.ep = -1;
    if (this.ep >= 0) { this.lo ^= ZEL[this.ep & 7]; this.hi ^= ZEH[this.ep & 7]; }
    return this;
  }
  add(p, s) { const i = (p << 7) | s; this.lo ^= ZL[i]; this.hi ^= ZH[i]; this.mg += PM[i]; this.eg += PE[i]; this.ph += PPH[p]; }
  del(p, s) { const i = (p << 7) | s; this.lo ^= ZL[i]; this.hi ^= ZH[i]; this.mg -= PM[i]; this.eg -= PE[i]; this.ph -= PPH[p]; }
  epUseful() { // is there an enemy pawn that could take on the ep square?
    const b = this.b, s = this.ep, me = this.turn, p = me | P, d = me ? 16 : -16;
    const l = s + d - 1, r = s + d + 1;
    return (!(l & 0x88) && b[l] === p) || (!(r & 0x88) && b[r] === p);
  }

  fen() {
    let o = '';
    for (let r = 7; r >= 0; r--) { let e = 0; for (let f = 0; f < 8; f++) { const p = this.b[(r << 4) | f]; if (!p) e++; else { if (e) { o += e; e = 0; } o += CH[p]; } } if (e) o += e; if (r) o += '/'; }
    const c = (this.castle & 1 ? 'K' : '') + (this.castle & 2 ? 'Q' : '') + (this.castle & 4 ? 'k' : '') + (this.castle & 8 ? 'q' : '');
    return `${o} ${this.turn ? 'b' : 'w'} ${c || '-'} ${this.ep >= 0 ? sqName(this.ep) : '-'} ${this.half} ${this.full}`;
  }
  key() { return this.fen().split(' ').slice(0, 3).join(' '); }
  clone() { return new Board(this.fen()); }

  attacked(s, by) {
    const b = this.b; let t, i, d;
    if (by) { t = s + 15; if (!(t & 0x88) && b[t] === 9) return true; t = s + 17; if (!(t & 0x88) && b[t] === 9) return true; }
    else { t = s - 15; if (!(t & 0x88) && b[t] === 1) return true; t = s - 17; if (!(t & 0x88) && b[t] === 1) return true; }
    const n = by | N, k = by | K, bi = by | B, ro = by | R, q = by | Q;
    for (i = 0; i < 8; i++) { t = s + NDIR[i]; if (!(t & 0x88) && b[t] === n) return true; t = s + KDIR[i]; if (!(t & 0x88) && b[t] === k) return true; }
    for (i = 0; i < 4; i++) {
      d = BDIR[i]; t = s + d; while (!(t & 0x88)) { const p = b[t]; if (p) { if (p === bi || p === q) return true; break; } t += d; }
      d = RDIR[i]; t = s + d; while (!(t & 0x88)) { const p = b[t]; if (p) { if (p === ro || p === q) return true; break; } t += d; }
    }
    return false;
  }
  inCheck(c = this.turn) { return this.attacked(this.kg[c >> 3], c ^ 8); }

  // pseudo-legal moves into out[]; returns how many
  gen(out, capsOnly) {
    const b = this.b, us = this.turn, them = us ^ 8; let n = 0;
    for (let s = 0; s < 120; s++) {
      if (s & 0x88) { s += 7; continue; }
      const p = b[s]; if (!p || (p & 8) !== us) continue;
      const t = p & 7;
      if (t === P) {
        const d = us ? -16 : 16, last = us ? 0 : 7, home = us ? 6 : 1; let to = s + d;
        if (!b[to]) {
          if (to >> 4 === last) { out[n++] = mk(s, to, 0, Q, 0); if (!capsOnly) { out[n++] = mk(s, to, 0, N, 0); out[n++] = mk(s, to, 0, R, 0); out[n++] = mk(s, to, 0, B, 0); } }
          else if (!capsOnly) { out[n++] = mk(s, to, 0, 0, 0); if (s >> 4 === home && !b[to + d]) out[n++] = mk(s, to + d, 0, 0, DOUBLE); }
        }
        for (let i = -1; i < 2; i += 2) {
          to = s + d + i; if (to & 0x88) continue; const c = b[to];
          if (c && (c & 8) === them) {
            if (to >> 4 === last) { out[n++] = mk(s, to, c, Q, 0); out[n++] = mk(s, to, c, N, 0); if (!capsOnly) { out[n++] = mk(s, to, c, R, 0); out[n++] = mk(s, to, c, B, 0); } }
            else out[n++] = mk(s, to, c, 0, 0);
          } else if (to === this.ep && !c) out[n++] = mk(s, to, them | P, 0, EP);
        }
      } else if (t === N || t === K) {
        const D = t === N ? NDIR : KDIR;
        for (let i = 0; i < 8; i++) { const to = s + D[i]; if (to & 0x88) continue; const c = b[to]; if (!c) { if (!capsOnly) out[n++] = mk(s, to, 0, 0, 0); } else if ((c & 8) === them) out[n++] = mk(s, to, c, 0, 0); }
        if (t === K && !capsOnly) {
          const home = us ? 0x74 : 4;
          if (s === home) {
            if (this.castle & (us ? 4 : 1) && !b[s + 1] && !b[s + 2] && b[s + 3] === (us | R) && !this.attacked(s, them) && !this.attacked(s + 1, them)) out[n++] = mk(s, s + 2, 0, 0, CASTLE);
            if (this.castle & (us ? 8 : 2) && !b[s - 1] && !b[s - 2] && !b[s - 3] && b[s - 4] === (us | R) && !this.attacked(s, them) && !this.attacked(s - 1, them)) out[n++] = mk(s, s - 2, 0, 0, CASTLE);
          }
        }
      } else {
        const a = t === R ? 4 : 0, z = t === B ? 4 : 8;
        for (let i = a; i < z; i++) {
          const d = i < 4 ? BDIR[i] : RDIR[i - 4]; let to = s + d;
          while (!(to & 0x88)) { const c = b[to]; if (!c) { if (!capsOnly) out[n++] = mk(s, to, 0, 0, 0); } else { if ((c & 8) === them) out[n++] = mk(s, to, c, 0, 0); break; } to += d; }
        }
      }
    }
    return n;
  }

  make(m) {
    const b = this.b, st = this.st; let i = this.sp * ST;
    if (this.sp >= MAXP - 2) throw new Error('game too long');
    st[i] = m; st[i + 1] = this.castle; st[i + 2] = this.ep; st[i + 3] = this.half; st[i + 4] = this.lo; st[i + 5] = this.hi; st[i + 6] = this.mg; st[i + 7] = this.eg; st[i + 8] = this.ph; this.sp++;
    const f = m & 127, t = (m >> 7) & 127, c = (m >> 14) & 15, pr = (m >> 18) & 7, fl = (m >> 21) & 7, p = b[f], us = this.turn;
    if (this.ep >= 0) { this.lo ^= ZEL[this.ep & 7]; this.hi ^= ZEH[this.ep & 7]; this.ep = -1; }
    this.del(p, f); b[f] = 0;
    if (c) { const cs = fl === EP ? t + (us ? 16 : -16) : t; this.del(c, cs); b[cs] = 0; }
    const np = pr ? us | pr : p; b[t] = np; this.add(np, t);
    if ((p & 7) === K) {
      this.kg[us >> 3] = t;
      if (fl === CASTLE) { const rf = t > f ? t + 1 : t - 2, rt = t > f ? t - 1 : t + 1, rp = us | R; b[rf] = 0; b[rt] = rp; this.del(rp, rf); this.add(rp, rt); }
    }
    const nc = this.castle & CM[f] & CM[t];
    if (nc !== this.castle) { this.lo ^= ZCL[this.castle] ^ ZCL[nc]; this.hi ^= ZCH[this.castle] ^ ZCH[nc]; this.castle = nc; }
    this.half = c || (p & 7) === P ? 0 : this.half + 1;
    if (us) this.full++;
    this.turn ^= 8; this.lo ^= ZTL; this.hi ^= ZTH;
    if (fl === DOUBLE) { this.ep = (f + t) >> 1; if (this.epUseful()) { this.lo ^= ZEL[this.ep & 7]; this.hi ^= ZEH[this.ep & 7]; } else this.ep = -1; }
  }
  unmake() {
    const b = this.b, st = this.st, i = --this.sp * ST, m = st[i];
    const f = m & 127, t = (m >> 7) & 127, c = (m >> 14) & 15, pr = (m >> 18) & 7, fl = (m >> 21) & 7;
    this.turn ^= 8; const us = this.turn; if (us) this.full--;
    const p = pr ? us | P : b[t]; b[f] = p; b[t] = 0;
    if (c) b[fl === EP ? t + (us ? 16 : -16) : t] = c;
    if ((p & 7) === K) { this.kg[us >> 3] = f; if (fl === CASTLE) { const rf = t > f ? t + 1 : t - 2, rt = t > f ? t - 1 : t + 1; b[rf] = us | R; b[rt] = 0; } }
    this.castle = st[i + 1]; this.ep = st[i + 2]; this.half = st[i + 3]; this.lo = st[i + 4]; this.hi = st[i + 5]; this.mg = st[i + 6]; this.eg = st[i + 7]; this.ph = st[i + 8];
    return m;
  }
  makeNull() { const st = this.st, i = this.sp * ST; st[i] = 0; st[i + 1] = this.castle; st[i + 2] = this.ep; st[i + 3] = this.half; st[i + 4] = this.lo; st[i + 5] = this.hi; st[i + 6] = this.mg; st[i + 7] = this.eg; st[i + 8] = this.ph; this.sp++; if (this.ep >= 0) { this.lo ^= ZEL[this.ep & 7]; this.hi ^= ZEH[this.ep & 7]; this.ep = -1; } this.half = 0; this.turn ^= 8; this.lo ^= ZTL; this.hi ^= ZTH; }
  unmakeNull() { const st = this.st, i = --this.sp * ST; this.turn ^= 8; this.ep = st[i + 2]; this.half = st[i + 3]; this.lo = st[i + 4]; this.hi = st[i + 5]; }

  legal(from = -1) {
    const o = [], r = [], n = this.gen(o, false), us = this.turn;
    for (let i = 0; i < n; i++) { const m = o[i]; if (from >= 0 && mFrom(m) !== from) continue; this.make(m); if (!this.inCheck(us)) r.push(m); this.unmake(); }
    return r;
  }
  find(u) { return this.legal(sqOf(u)).find(m => uci(m) === u) || 0; }
  play(u) { const m = typeof u === 'string' ? this.find(u) : u; if (!m) return 0; this.make(m); return m; }

  repeated(times = 1) { // has this position already occurred `times` times?
    const st = this.st; let c = 0; const stop = Math.max(0, this.sp - this.half);
    for (let k = this.sp - 2; k >= stop; k -= 2) { const i = k * ST; if (st[i + 4] === this.lo && st[i + 5] === this.hi && ++c >= times) return true; }
    return false;
  }
  bare() { // not enough material to mate
    let minor = 0; for (let s = 0; s < 120; s++) { if (s & 0x88) { s += 7; continue; } const t = this.b[s] & 7; if (t === P || t === R || t === Q) return false; if (t === N || t === B) minor++; } return minor < 2;
  }
  over() { // '' while the game is on, else why it ended
    if (!this.legal().length) return this.inCheck() ? 'checkmate' : 'stalemate';
    if (this.bare()) return 'too few pieces to mate'; if (this.half >= 100) return 'fifty-move rule'; if (this.repeated(2)) return 'threefold repetition';
    return '';
  }

  least(s, by) { // square of the cheapest piece of colour `by` that attacks s, or -1
    const b = this.b; let t, i, d, bq = -1, rq = -1, kk = -1, bb = -1, rr = -1;
    if (by) { t = s + 15; if (!(t & 0x88) && b[t] === 9) return t; t = s + 17; if (!(t & 0x88) && b[t] === 9) return t; }
    else { t = s - 15; if (!(t & 0x88) && b[t] === 1) return t; t = s - 17; if (!(t & 0x88) && b[t] === 1) return t; }
    for (i = 0; i < 8; i++) { t = s + NDIR[i]; if (!(t & 0x88) && b[t] === (by | N)) return t; t = s + KDIR[i]; if (!(t & 0x88) && b[t] === (by | K)) kk = t; }
    for (i = 0; i < 4; i++) {
      d = BDIR[i]; t = s + d; while (!(t & 0x88)) { const p = b[t]; if (p) { if (p === (by | B)) bb = t; else if (p === (by | Q)) bq = t; break; } t += d; }
      d = RDIR[i]; t = s + d; while (!(t & 0x88)) { const p = b[t]; if (p) { if (p === (by | R)) rr = t; else if (p === (by | Q)) rq = t; break; } t += d; }
    }
    return bb >= 0 ? bb : rr >= 0 ? rr : bq >= 0 ? bq : rq >= 0 ? rq : kk;
  }
  see(m) { // what a capture nets after every recapture, in centipawns
    const b = this.b, f = m & 127, t = (m >> 7) & 127, c = (m >> 14) & 15, pr = (m >> 18) & 7, sq = [f], pc = [b[f]];
    const gain = [VAL[c & 7] + (pr ? VAL[pr] - 100 : 0)]; let cur = VAL[pr || (b[f] & 7)], side = this.turn ^ 8, d = 0;
    b[f] = 0; if (((m >> 21) & 7) === EP) { const e = t + (this.turn ? 16 : -16); sq.push(e); pc.push(b[e]); b[e] = 0; }
    for (; ;) {
      const a = this.least(t, side); if (a < 0) break; const x = b[a] & 7;
      b[a] = 0; if (x === K && this.least(t, side ^ 8) >= 0) { b[a] = side | K; break; }
      sq.push(a); pc.push(side | x); d++; gain[d] = cur - gain[d - 1]; cur = VAL[x]; side ^= 8;
    }
    while (d > 0) { gain[d - 1] = -Math.max(-gain[d - 1], gain[d]); d--; }
    for (let i = 0; i < sq.length; i++) b[sq[i]] = pc[i];
    return gain[0];
  }
  attackers(s, by) { // every square holding a `by` piece that attacks s
    const b = this.b, sv = [], out = []; let a;
    while ((a = this.least(s, by)) >= 0) { out.push(a); sv.push(b[a]); b[a] = 0; }
    out.forEach((q, i) => { b[q] = sv[i]; });
    return out.filter(q => this.hits(q, s));
  }
  strength(s, by) { // how many `by` pieces bear on s, counting ones lined up behind each other
    const b = this.b, sv = []; let a, n = 0; while ((a = this.least(s, by)) >= 0) { sv.push(a, b[a]); b[a] = 0; n++; }
    for (let i = 0; i < sv.length; i += 2) b[sv[i]] = sv[i + 1]; return n;
  }
  hits(from, to) { // does the piece on `from` attack `to` right now?
    const b = this.b, p = b[from], t = p & 7, d = to - from;
    if (t === P) return p & 8 ? d === -15 || d === -17 : d === 15 || d === 17;
    if (t === N) return NDIR.includes(d); if (t === K) return KDIR.includes(d);
    const D = t === B ? BDIR : t === R ? RDIR : KDIR;
    for (const x of D) { let s = from + x; while (!(s & 0x88)) { if (s === to) return true; if (b[s]) break; s += x; } }
    return false;
  }
  reach(s) { // how many squares the piece on s attacks or can step to (own pieces excluded)
    const b = this.b, p = b[s], t = p & 7, us = p & 8; let n = 0;
    if (t === N || t === K) { for (const d of t === N ? NDIR : KDIR) { const x = s + d; if (!(x & 0x88) && (!b[x] || (b[x] & 8) !== us)) n++; } return n; }
    for (const d of t === B ? BDIR : t === R ? RDIR : KDIR) { let x = s + d; while (!(x & 0x88)) { if (!b[x]) n++; else { if ((b[x] & 8) !== us) n++; break; } x += d; } }
    return n;
  }
  material(c) { let v = 0; for (let s = 0; s < 120; s++) { if (s & 0x88) { s += 7; continue; } const p = this.b[s]; if (p && (p & 7) !== K) v += (p & 8) === c ? VAL[p & 7] : -VAL[p & 7]; } return v; }

  san(m) { // call before making the move
    const f = m & 127, t = (m >> 7) & 127, c = mCap(m), pr = mPro(m), p = this.b[f] & 7; let s;
    if (mFlag(m) === CASTLE) s = t > f ? 'O-O' : 'O-O-O';
    else if (p === P) s = (c ? 'abcdefgh'[f & 7] + 'x' : '') + sqName(t) + (pr ? '=' + CH[pr] : '');
    else {
      let same = false, file = false, rank = false;
      for (const o of this.legal()) { const of = o & 127; if (of !== f && ((o >> 7) & 127) === t && (this.b[of] & 7) === p) { same = true; if ((of & 7) === (f & 7)) file = true; if ((of >> 4) === (f >> 4)) rank = true; } }
      s = CH[p] + (same ? (!file ? 'abcdefgh'[f & 7] : !rank ? (f >> 4) + 1 : sqName(f)) : '') + (c ? 'x' : '') + sqName(t);
    }
    this.make(m); if (this.inCheck()) s += this.legal().length ? '+' : '#'; this.unmake();
    return s;
  }
  parse(san) { // SAN to move, 0 if it does not fit
    const x = san.replace(/[+#!?]+$/g, '').replace(/0/g, 'O').replace(/e\.p\.$/, '');
    const c = /^O-O(-O)?$/.exec(x);
    if (c) return this.legal(this.kg[this.turn >> 3]).find(m => mFlag(m) === CASTLE && (mTo(m) > mFrom(m)) === !c[1]) || 0;
    const r = /^([NBRQK])?([a-h])?([1-8])?x?([a-h][1-8])(?:=?([NBRQ]))?$/.exec(x); if (!r) return 0;
    const pt = r[1] ? CH.indexOf(r[1]) : P, to = sqOf(r[4]), pr = r[5] ? CH.indexOf(r[5]) : 0;
    return this.legal().find(m => mTo(m) === to && (this.b[mFrom(m)] & 7) === pt && mPro(m) === pr && (!r[2] || 'abcdefgh'[mFrom(m) & 7] === r[2]) && (!r[3] || (mFrom(m) >> 4) + 1 === +r[3])) || 0;
  }
}

// ---- PGN: returns [{tags, moves:[{san, uci, clk}], start}] and skips anything it cannot read
export function parsePGN(text) {
  const games = []; let tags = {}, body = '';
  const flush = () => {
    if (!body.trim()) { return; }
    const g = { tags, moves: [], start: tags.FEN || START, bad: null }; const b = new Board(g.start);
    let s = body, depth = 0;
    const re = /\{([^}]*)\}|;[^\n]*|\(|\)|\$\d+|[^\s{}();$]+/g; let k;
    while ((k = re.exec(s))) {
      const w = k[0];
      if (w === '(') { depth++; continue; } if (w === ')') { depth--; continue; } if (depth > 0) continue;
      if (w[0] === '{') { const c = /\[%clk\s+(\d+):(\d+):(\d+(?:\.\d+)?)\]/.exec(w); if (c && g.moves.length) g.moves[g.moves.length - 1].clk = +c[1] * 3600 + +c[2] * 60 + +c[3]; continue; }
      if (w[0] === ';' || w[0] === '$') continue;
      if (/^(1-0|0-1|1\/2-1\/2|\*)$/.test(w)) { if (!g.tags.Result) g.tags.Result = w; continue; }
      const t = w.replace(/^\d+\.*/, '').replace(/^\.+/, ''); if (!t) continue;
      const m = b.parse(t); if (!m) { g.bad = t; break; }
      g.moves.push({ san: b.san(m), uci: uci(m) }); b.make(m);
    }
    if (g.moves.length) games.push(g);
  };
  for (const line of text.replace(/\r/g, '').split('\n')) {
    const t = /^\s*\[(\w+)\s+"((?:[^"\\]|\\.)*)"\]\s*$/.exec(line);
    if (t) { if (body.trim()) { flush(); tags = {}; body = ''; } tags[t[1]] = t[2]; } else body += line + '\n';
  }
  flush(); return games;
}

// ---- plain words for moves
export const pieceAt = (b, s) => NAMES[b.b[s] & 7];
export function say(b, m) { // before the move is made: "knight takes e5", "castle short"
  if (mFlag(m) === CASTLE) return mTo(m) > mFrom(m) ? 'castle short' : 'castle long';
  const p = NAMES[b.b[mFrom(m)] & 7];
  return p + (mCap(m) ? ' takes ' : ' to ') + sqName(mTo(m)) + (mPro(m) ? ', new ' + NAMES[mPro(m)] : '');
}
