// Read a game: score every position, label every move the way a full review does, work out accuracy for both
// sides, and keep the two or three turning points as practice positions.
import { Board, BLACK, START, say } from './core.js';
import { causeOf, winPct, lossText } from './coach.js';
import { think } from './think.js';
import { store, today } from './store.js';
import { settle } from './line.js';
import { bookKey } from './bot.js';

export const TYPE = { mate: 'safe', missmate: 'force', square: 'safe', threat: 'safe', guard: 'safe', free: 'free', fork: 'safe', combo: 'safe', missed: 'force', drift: 'plan' };
export const hash = s => { let x = 5381; for (let i = 0; i < s.length; i++) x = (x * 33 ^ s.charCodeAt(i)) | 0; return (x >>> 0).toString(36); };

// Move labels, one letter each so a whole game fits in a short string: [name, icon or chess glyph, colour group].
export const KIND = {
  K: ['Book', 'menu_book', 'book'], B: ['Best', 'star', 'best'], E: ['Excellent', 'thumb_up', 'best'], G: ['Good', 'check', 'good'],
  F: ['Only move', 'arrow_forward', 'good'], I: ['Inaccuracy', '?!', 'inacc'], M: ['Mistake', '?', 'mistake'], X: ['Blunder', '??', 'blunder']
};
// Thresholds are lost winning chances, in percentage points, the same bands Chess.com uses for expected points.
export const kindOf = (drop, played, best, legal) => legal === 1 ? 'F' : played === best ? 'B' : drop < 2 ? 'E' : drop < 5 ? 'G' : drop < 10 ? 'I' : drop < 20 ? 'M' : 'X';
const moveAcc = d => Math.max(0, Math.min(100, 103.1668 * Math.exp(-0.04354 * d) - 3.1669)); // Lichess's accuracy curve
export function accuracy(drops) {
  if (!drops.length) return null;
  const a = drops.map(moveAcc), mean = a.reduce((x, y) => x + y, 0) / a.length, harm = a.length / a.reduce((x, y) => x + 1 / Math.max(y, 1), 0);
  return Math.round((mean + harm) / 2); // the harmonic mean makes one blunder count, as it does in a real game
}

let BOOK = null;
const loadBook = () => BOOK || (BOOK = fetch('data/book.json').then(r => r.ok ? r.json() : {}).catch(() => ({})));

// Read the tags: which side, how it ended, rating, date
export function facts(g, user, side) {
  const t = g.tags, w = (t.White || '').toLowerCase(), b = (t.Black || '').toLowerCase(), u = user.trim().toLowerCase(); const me = side === 'w' ? 0 : side === 'b' ? BLACK : u && w === u ? 0 : u && b === u ? BLACK : -1; if (me < 0) return null;
  const won = t.Result === '1-0' ? 0 : t.Result === '0-1' ? BLACK : -1, end = t.Termination || '', mine = g.moves.filter((_, i) => (i % 2 ? BLACK : 0) === (g.start.split(' ')[1] === 'b' ? me ^ 8 : me));
  const time = /time|abandon/i.test(end) && won >= 0 && won !== me; const left = mine.length ? mine[mine.length - 1].clk : undefined;
  const base = parseInt(t.TimeControl, 10); const d = (t.UTCDate || t.Date || t.EndDate || '').replace(/\./g, '-');
  return { me, res: won < 0 ? (/1\/2/.test(t.Result || '') ? 'd' : '?') : won === me ? 'w' : time ? 't' : 'l', end, left, rating: parseInt(me ? t.BlackElo : t.WhiteElo, 10) || 0, vs: (me ? t.White : t.Black) || '', d: /^\d{4}-\d\d-\d\d$/.test(d) ? d : today(), rapid: base >= 600, open: (t.ECOUrl || '').split('/').pop().replace(/-/g, ' ').split(/\d/)[0].trim() || t.Opening || '', id: 'g' + hash((t.Link || t.Site || '') + (t.UTCTime || '') + g.moves.map(m => m.uci).join('')) };
}

// Walk one game. ask picks the engine thread. Returns the turning points and, under full, the whole review.
export async function analyse(start, moves, me, { onStep = () => { }, stop = () => false, src = {}, ask = think } = {}) {
  const book = await loadBook(), b = new Board(start), sc = [], bm = [], pv = [], legal = [], fens = [], full = [];
  let n = moves.length;
  for (let i = 0; i <= n; i++) { // one look at every position, the one before each move and the last
    if (i) { const m = b.find(moves[i - 1]); if (!m) { n = i - 1; break; } b.make(m); }
    fens.push(b.fen()); full.push(b.full); const L = b.legal().length; legal.push(L);
    const r = L ? await ask(start, moves.slice(0, i), { depth: 6, ms: 280 }) : { lines: [] }; if (stop()) return null;
    const top = r.lines[0];
    if (top) { sc.push(top.score); bm.push(top.uci); pv.push(top.pv || [top.uci]); } else { sc.push(!L && b.inCheck() ? -30000 : 0); bm.push(''); pv.push([]); }
    onStep(.85 * i / Math.max(1, n));
  }
  const turn0 = new Board(start).turn, side = i => i % 2 ? turn0 ^ BLACK : turn0, cl = [], drop = [], bb = new Board(start); let inBook = true;
  for (let i = 0; i < n; i++) {
    const mv = moves[i];
    if (inBook) { const e = book[bookKey(bb)]; inBook = !!e && e.split(' ').some(x => { const [u, c] = x.split(':'); return u === mv && +c >= 30; }); }
    if (inBook) { cl.push('K'); drop.push(0); } else { const d = mv === bm[i] ? 0 : Math.max(0, winPct(sc[i]) - winPct(-sc[i + 1])); drop.push(d); cl.push(kindOf(d, mv, bm[i], legal[i])); }
    bb.make(bb.find(mv));
  }
  for (let i = 0; i < n; i++) { // your bigger slips get a second, deeper look that compares the two moves directly
    if (side(i) !== me || !'MX'.includes(cl[i]) || !bm[i]) continue;
    const r = await ask(start, moves.slice(0, i), { depth: 7, ms: 900, all: true, only: [moves[i], bm[i]] }); if (stop()) return null;
    const best = r.lines.find(l => l.uci === bm[i]), mine = r.lines.find(l => l.uci === moves[i]);
    if (best && mine) { drop[i] = Math.max(0, winPct(best.score) - winPct(mine.score)); cl[i] = kindOf(drop[i], moves[i], bm[i], legal[i]); }
    onStep(.85 + .05 * i / Math.max(1, n));
  }
  const dW = [], dB = []; for (let i = 0; i < n; i++) if (!'KF'.includes(cl[i])) (side(i) === BLACK ? dB : dW).push(drop[i]);
  const R = i => ({ lines: bm[i] ? [{ uci: bm[i], score: sc[i], pv: pv[i] }] : [] }), found = [];
  for (let i = 0; i < n; i++) if (side(i) === me && full[i] >= 3 && cl[i] !== 'K' && moves[i] !== bm[i] && drop[i] >= 15 && winPct(sc[i]) > 14) found.push({ i, n: full[i], drop: drop[i], r0: R(i), r1: R(i + 1), fen: fens[i] });
  const tp = [];
  for (const f of found.sort((x, y) => y.drop - x.drop)) {
    if (tp.length === 3) break;
    const x = new Board(f.fen), m = x.find(moves[f.i]), cause = causeOf(x, m, f.r0, f.r1), all = await ask(f.fen, [], { depth: 5, ms: 1500, all: true }); if (stop()) return null;
    const best = all.lines[0], mine = all.lines.find(l => l.uci === moves[f.i]); if (!mine || winPct(best.score) - winPct(mine.score) < 12) continue; // the two looks must agree
    const why = f.r1.lines[0] ? lossText(x, m, f.r1.lines[0].pv, -f.r1.lines[0].score) : '', ok = all.lines.filter(l => best.score - l.score <= 80 && winPct(f.r0.lines[0].score) - winPct(l.score) < 12).map(l => l.uci); const c = new Board(start); for (let k = 0; k < f.i - 1; k++) c.play(moves[k]);
    tp.push({ i: f.i, n: f.n, played: say(x, m), best: say(x, x.find(best.uci)), cause, drop: Math.round(f.drop), rep: { id: 'm' + hash(f.fen + moves[f.i]), t: TYPE[cause], cause, f: f.i ? c.fen() : f.fen, l: f.i ? moves[f.i - 1] : '', best: best.uci, miss: moves[f.i], ok: (ok.length ? ok : [best.uci]).join(' '), r: 620, why, bl: settle(f.fen, best.pv).join(' '), ml: settle(f.fen, [moves[f.i], ...(f.r1.lines[0] ? f.r1.lines[0].pv : [])]).join(' '), src: { ...src, n: f.n } } });
  }
  tp.sort((x, y) => x.i - y.i); onStep(1);
  const rp = {}; for (let i = 0; i < n; i++) if (side(i) === me && 'IMX'.includes(cl[i]) && pv[i + 1] && pv[i + 1].length) rp[i] = pv[i + 1].slice(0, 6).join(' ');
  return { tp, first: found.length ? Math.min(...found.map(f => f.n)) : 0, count: found.length, full: { fv: 1, mv: moves.slice(0, n).join(' '), st: start === START ? undefined : start, sc, bm: bm.map(x => x || '-').join(' '), cl: cl.join(''), acc: [accuracy(dW), accuracy(dB)], rp } };
}

// Save a read game: the review itself, its rating and result for Climb, and its turning points for practice.
export function saveReview(g, f, a, extra = {}) {
  const t0 = Date.parse(f.d + 'T' + (g.tags.UTCTime || '12:00:00') + 'Z') || Date.now();
  if (f.rating && f.rapid) store.put('ratings', f.id, { d: f.d, t: t0, r: f.rating }); if (f.res !== '?') store.put('results', f.id, { d: f.d, t: t0, res: f.res });
  const rec = { t: t0, d: f.d, vs: f.vs, me: f.me ? 'b' : 'w', res: f.res, left: f.left ?? null, open: f.open, moves: g.moves.length, first: a.first, tp: a.tp, bad: g.bad ? 1 : 0, ...a.full, ...extra };
  store.put('reviews', f.id, rec); for (const t of a.tp) store.act({ k: 'mine', rep: t.rep });
  return { id: f.id, ...rec };
}

// Counts of each label for one side of a reviewed game.
export function tally(rec, mine = true) {
  const c = {}, me = rec.me === 'b' ? 1 : 0, t0 = rec.st ? (rec.st.split(' ')[1] === 'b' ? 1 : 0) : 0;
  [...(rec.cl || '')].forEach((k, i) => { if (((i + t0) % 2 === me) === mine) c[k] = (c[k] || 0) + 1; });
  return c;
}
export const myAcc = rec => rec.acc ? rec.acc[rec.me === 'b' ? 1 : 0] : null;
