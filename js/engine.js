// A small alpha-beta chess engine. Runs in a worker on the page and in Node for the offline tools.
import { Board, VAL, P, N, B, R, Q, K, uci } from './core.js';

export const MATE = 30000;
const INF = 32000, TB = 1 << 18, TM = TB - 1;
const now = () => performance.now();
const PASS = [0, 5, 10, 20, 40, 70, 120, 0];

const wf = new Int8Array(10), bf = new Int8Array(10), wmin = new Int8Array(10), bmax = new Int8Array(10);
const CENTRE = new Int8Array(128);
for (let r = 0; r < 8; r++) for (let f = 0; f < 8; f++) CENTRE[(r << 4) | f] = Math.max(3 - f, f - 4) + Math.max(3 - r, r - 4);

export function evaluate(b) { // centipawns for the side to move
  const A = b.b, ph = b.ph > 24 ? 24 : b.ph; let s = (b.mg * ph + b.eg * (24 - ph)) / 24;
  wf.fill(0); bf.fill(0); wmin.fill(9); bmax.fill(-1);
  let wb = 0, bb = 0, wn = 0, bn = 0, pawns = 0;
  for (let q = 0; q < 120; q++) {
    if (q & 0x88) { q += 7; continue; }
    const p = A[q]; if (!p) continue;
    const f = (q & 7) + 1, r = q >> 4;
    if (p === 1) { wf[f]++; pawns++; if (r < wmin[f]) wmin[f] = r; } else if (p === 9) { bf[f]++; pawns++; if (r > bmax[f]) bmax[f] = r; }
    else if (p === 3) { wb++; wn++; } else if (p === 11) { bb++; bn++; } else if (p !== 6 && p !== 14) { if (p & 8) bn++; else wn++; }
  }
  if (wb > 1) s += 28; if (bb > 1) s -= 28;
  for (let q = 0; q < 120; q++) {
    if (q & 0x88) { q += 7; continue; }
    const p = A[q]; if (!p) continue; const f = (q & 7) + 1, r = q >> 4;
    if (p === 1) { if (bmax[f] <= r && bmax[f - 1] <= r && bmax[f + 1] <= r) s += PASS[r]; if (!wf[f - 1] && !wf[f + 1]) s -= 9; }
    else if (p === 9) { if (wmin[f] >= r && wmin[f - 1] >= r && wmin[f + 1] >= r) s -= PASS[7 - r]; if (!bf[f - 1] && !bf[f + 1]) s += 9; }
    else if (p === 4) { if (!wf[f]) s += bf[f] ? 12 : 24; } else if (p === 12) { if (!bf[f]) s -= wf[f] ? 12 : 24; }
  }
  for (let f = 1; f < 9; f++) { if (wf[f] > 1) s -= 10 * (wf[f] - 1); if (bf[f] > 1) s += 10 * (bf[f] - 1); }
  if (ph > 8) { // king shelter
    for (let c = 0; c < 2; c++) {
      const k = b.kg[c], f = (k & 7) + 1; let m = 0;
      for (let x = f - 1; x <= f + 1; x++) { if (x < 1 || x > 8) continue; if (!(c ? bf[x] : wf[x])) m += 14; if (!(c ? wf[x] : bf[x])) m += 8; }
      s += c ? m : -m;
    }
  }
  if (!pawns && (!wn || !bn)) { // bare king: drive it to the edge, bring the other king
    const lose = wn ? 1 : 0, lk = b.kg[lose], wk = b.kg[lose ^ 1];
    const d = Math.abs((lk & 7) - (wk & 7)) + Math.abs((lk >> 4) - (wk >> 4));
    const x = 14 * CENTRE[lk] + 5 * (14 - d); s += lose ? x : -x;
  }
  return (b.turn ? -s : s) + 8 | 0;
}

export class Engine {
  constructor() {
    this.tk = new Int32Array(TB); this.th = new Int32Array(TB); this.tm = new Int32Array(TB); this.ts = new Int16Array(TB); this.td = new Int8Array(TB); this.tf = new Uint8Array(TB);
    this.mv = Array.from({ length: 130 }, () => new Int32Array(256)); this.sc = Array.from({ length: 130 }, () => new Int32Array(256));
    this.k1 = new Int32Array(130); this.k2 = new Int32Array(130); this.hh = new Int32Array(16 * 128);
    this.pv = Array.from({ length: 130 }, () => new Int32Array(130)); this.pl = new Int32Array(131);
  }
  clear() { this.tk.fill(0); this.th.fill(0); this.tm.fill(0); this.hh.fill(0); }

  ab(alpha, beta, depth, ply, nul) {
    const b = this.b; this.pl[ply] = ply;
    if ((++this.nodes & 1023) === 0 && (now() > this.end || this.nodes > this.maxN)) this.stop = true;
    if (this.stop) return 0;
    if (ply && (b.half >= 100 || b.repeated(1) || (b.ph < 3 && b.bare()))) return 0;
    const chk = b.inCheck(); if (chk) depth++;
    if (depth <= 0) return this.qs(alpha, beta, ply);
    if (ply > 110) return evaluate(b);
    if (alpha < ply - MATE) alpha = ply - MATE; if (beta > MATE - ply - 1) beta = MATE - ply - 1; if (alpha >= beta) return alpha;
    const ix = b.lo & TM, pvn = beta - alpha > 1; let tmv = 0;
    if (this.tk[ix] === b.lo && this.th[ix] === b.hi) {
      tmv = this.tm[ix];
      if (!pvn && this.td[ix] >= depth && ply) { let s = this.ts[ix]; if (s > MATE - 300) s -= ply; else if (s < 300 - MATE) s += ply; const f = this.tf[ix]; if (f === 1 || (f === 2 && s >= beta) || (f === 3 && s <= alpha)) return s; }
    }
    const us = b.turn;
    if (!pvn && !chk && nul && depth >= 3 && b.ph > 2 && evaluate(b) >= beta) {
      b.makeNull(); const s = -this.ab(-beta, 1 - beta, depth - 3 - (depth > 6 ? 1 : 0), ply + 1, false); b.unmakeNull();
      if (this.stop) return 0; if (s >= beta) return s > MATE - 300 ? beta : s;
    }
    const mv = this.mv[ply], sc = this.sc[ply], A = b.b, n = b.gen(mv, false), hh = this.hh;
    for (let j = 0; j < n; j++) {
      const m = mv[j], c = (m >> 14) & 7, a = A[m & 127] & 7;
      sc[j] = m === tmv ? 1e9 : c ? (VAL[c] >= VAL[a] || b.see(m) >= 0 ? 1e6 + VAL[c] * 10 - VAL[a] / 10 : -1e6 + VAL[c]) : (m >> 18) & 7 ? 9.5e5 : m === this.k1[ply] ? 9e5 : m === this.k2[ply] ? 8e5 : hh[(A[m & 127] << 7) | ((m >> 7) & 127)];
    }
    let best = -INF, bm = 0, cnt = 0; const a0 = alpha;
    for (let j = 0; j < n; j++) {
      let x = j; for (let k = j + 1; k < n; k++) if (sc[k] > sc[x]) x = k;
      const m = mv[x]; if (x !== j) { const t = sc[x]; mv[x] = mv[j]; sc[x] = sc[j]; mv[j] = m; sc[j] = t; }
      const pc = A[m & 127], quiet = !((m >> 14) & 15) && !((m >> 18) & 7);
      b.make(m); if (b.attacked(b.kg[us >> 3], us ^ 8)) { b.unmake(); continue; }
      cnt++; let s;
      if (cnt === 1) s = -this.ab(-beta, -alpha, depth - 1, ply + 1, true);
      else {
        let r = 0; if (quiet && cnt > 4 && depth >= 3 && !chk && !b.inCheck()) r = 1 + (cnt > 12 ? 1 : 0) + (depth > 6 ? 1 : 0);
        s = -this.ab(-alpha - 1, -alpha, depth - 1 - r, ply + 1, true);
        if (r && s > alpha) s = -this.ab(-alpha - 1, -alpha, depth - 1, ply + 1, true);
        if (s > alpha && s < beta) s = -this.ab(-beta, -alpha, depth - 1, ply + 1, true);
      }
      b.unmake(); if (this.stop) return 0;
      if (s > best) {
        best = s; bm = m;
        if (s > alpha) {
          alpha = s; const p = this.pv[ply], q = this.pv[ply + 1], L = this.pl[ply + 1]; p[ply] = m; for (let k = ply + 1; k < L; k++) p[k] = q[k]; this.pl[ply] = Math.max(L, ply + 1);
          if (s >= beta) { if (quiet) { if (this.k1[ply] !== m) { this.k2[ply] = this.k1[ply]; this.k1[ply] = m; } const h = (pc << 7) | ((m >> 7) & 127); hh[h] += depth * depth; if (hh[h] > 7e5) for (let k = 0; k < hh.length; k++) hh[k] >>= 1; } break; }
        }
      }
    }
    if (!cnt) return chk ? ply - MATE : 0;
    let st = best; if (st > MATE - 300) st += ply; else if (st < 300 - MATE) st -= ply;
    this.tk[ix] = b.lo; this.th[ix] = b.hi; this.tm[ix] = bm; this.ts[ix] = st; this.td[ix] = depth; this.tf[ix] = best >= beta ? 2 : best > a0 ? 1 : 3;
    return best;
  }

  qs(alpha, beta, ply) {
    const b = this.b; this.pl[ply] = ply;
    if ((++this.nodes & 1023) === 0 && (now() > this.end || this.nodes > this.maxN)) this.stop = true;
    if (this.stop) return 0;
    const chk = b.inCheck(); let best = -INF;
    if (!chk || ply > 100) { best = evaluate(b); if (best >= beta || ply > 110) return best; if (best > alpha) alpha = best; }
    const stand = best, mv = this.mv[ply], sc = this.sc[ply], A = b.b, n = b.gen(mv, !chk), us = b.turn; let cnt = 0;
    for (let j = 0; j < n; j++) { const m = mv[j]; sc[j] = VAL[(m >> 14) & 7] * 10 - VAL[A[m & 127] & 7] / 10 + ((m >> 18) & 7 ? 8000 : 0); }
    for (let j = 0; j < n; j++) {
      let x = j; for (let k = j + 1; k < n; k++) if (sc[k] > sc[x]) x = k;
      const m = mv[x]; if (x !== j) { const t = sc[x]; mv[x] = mv[j]; sc[x] = sc[j]; mv[j] = m; sc[j] = t; }
      if (!chk) { const c = VAL[(m >> 14) & 7]; if (stand + c + 200 < alpha && !((m >> 18) & 7)) continue; if (c < VAL[A[m & 127] & 7] && b.see(m) < 0) continue; }
      b.make(m); if (b.attacked(b.kg[us >> 3], us ^ 8)) { b.unmake(); continue; }
      cnt++; const s = -this.qs(-beta, -alpha, ply + 1); b.unmake(); if (this.stop) return 0;
      if (s > best) { best = s; if (s > alpha) { alpha = s; const p = this.pv[ply], q = this.pv[ply + 1], L = this.pl[ply + 1]; p[ply] = m; for (let k = ply + 1; k < L; k++) p[k] = q[k]; this.pl[ply] = Math.max(L, ply + 1); if (s >= beta) break; } }
    }
    if (chk && !cnt) return ply - MATE;
    return best;
  }

  // start: FEN, moves: uci list already played. all: score every legal move exactly.
  // Returns {depth, nodes, lines:[{uci, score, pv:[uci]}]} best first. Scores are centipawns for the side to move.
  search(start, moves = [], { depth = 6, ms = 400, nodes = 1e12, all = false, only = null } = {}) {
    const b = this.b = new Board(start); for (const u of moves) if (!b.play(u)) throw new Error('illegal move ' + u);
    this.nodes = 0; this.stop = false; this.maxN = nodes; this.end = now() + ms; this.k1.fill(0); this.k2.fill(0);
    let L = b.legal().map(m => ({ m, score: 0, pv: [m] })); if (only) L = L.filter(x => only.includes(uci(x.m)));
    if (!L.length) return { depth: 0, nodes: 0, lines: [] };
    let done = 0, res = L;
    for (let d = 1; d <= depth; d++) {
      let alpha = -INF; const cur = [];
      for (const x of res) {
        b.make(x.m); let s;
        if (all || !cur.length) s = -this.ab(-INF, all ? INF : -alpha, d - 1, 1, true);
        else { s = -this.ab(-alpha - 1, -alpha, d - 1, 1, true); if (s > alpha && !this.stop) s = -this.ab(-INF, -alpha, d - 1, 1, true); }
        b.unmake(); if (this.stop) break;
        const better = all || s > alpha; cur.push({ m: x.m, score: s, pv: better ? [x.m, ...this.pv[1].subarray(1, this.pl[1])] : x.pv, bound: !better });
        if (s > alpha) alpha = s;
      }
      if (this.stop && (all || !cur.length || d === 1 && cur.length < res.length && done)) break;
      const rest = res.filter(x => !cur.some(c => c.m === x.m)).map(x => ({ ...x, score: -INF, bound: true }));
      cur.sort((p, q) => q.score - p.score || p.bound - q.bound); res = cur.concat(rest); if (this.stop) break; done = d;
      if (!all && Math.abs(res[0].score) > MATE - 300 && MATE - Math.abs(res[0].score) <= d) break;
      if (res.length === 1 && d >= 4) break;
    }
    return { depth: done, nodes: this.nodes, lines: res.map(x => ({ uci: uci(x.m), score: x.score, bound: !!x.bound, pv: x.pv.map(uci) })) };
  }
}
