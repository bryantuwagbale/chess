// Read a game: the engine looks at every position, labels.js turns the scores into a label for every move of both
// players, and the two or three moves that cost you most become practice positions.
import { Board, BLACK, START, VAL, say, uci, parsePGN } from './core.js';
import { causeOf, lossText } from './coach.js';
import { think } from './think.js';
import { fish } from './fish.js';
import { labels, accuracy, chance, isNew, WON } from './labels.js';
import { store, today } from './store.js';
import { settle, lineTally, pack } from './line.js';

export const V = 2; // the version of a full review. Games with an older one are read again.
export const opens = r => !!r && r.fv > V - 1; // a review in today's form, by Stockfish or by the app's own engine
// How much the engine looks at per position: once at every move, again at the ones that matter or are a close call. Against
// the big Stockfish this finds 97% of the mistakes, and 95% of what it calls a mistake is one (the app's own engine: 67% and 75%).
const QUICK = 1e5; export const DEEP = 3e5, SURE = 8e5; // SURE: before a move is called Brilliant
const STRETCH = 12; // how many positions in a row one engine takes
export const TYPE = { mate: 'safe', missmate: 'force', square: 'safe', threat: 'safe', guard: 'safe', free: 'free', fork: 'safe', combo: 'safe', missed: 'force', drift: 'plan' };
export const hash = s => { let x = 5381; for (let i = 0; i < s.length; i++) x = (x * 33 ^ s.charCodeAt(i)) | 0; return (x >>> 0).toString(36); };
// The app's own engine answers the same questions where Stockfish can't run: weaker, and with no second best move to
// compare, so it never hands out a Brilliant, a Great or a Tricky. These reviews are done again once Stockfish is there.
export const plain = (start, moves, o) => o.pv > 2 ? think(start, moves, { depth: 5, ms: 1500, all: true })
  : think(start, moves, o.nodes > QUICK ? { depth: 7, ms: 900 } : { depth: 6, ms: 280 }).then(r => ({ ...r, lines: r.lines.slice(0, 1) }));

// The opening book: the positions on the way of every named opening, as short keys (made by tools/openings.mjs).
export const spot = b => (b.lo >>> 0).toString(36);
let BOOK = null;
export const loadBook = () => BOOK || (BOOK = fetch('data/openings.json').then(r => r.ok ? r.json() : '').then(t => new Set(t.split(' '))).catch(() => new Set()));
// What you are up, at worst, after your next move and their answer to it.
const upAfter = (b, line, us) => { const c = new Board(b.fen()); let low = c.material(us); line.slice(0, 2).forEach((u, i) => { if (c.play(u)) low = i ? Math.min(low, c.material(us)) : c.material(us); }); return low; };

export const cut = l => pack(l.pv.slice(0, Math.abs(l.score) > WON ? 14 : 8)); // a line as it is saved
// What happens when the gift s of move k is taken, which is how a Brilliant is explained: { s: score, won, l: line }. null: the very
// next move wins it all back, so it is a neat tactic, but no sacrifice. fen: before the move, reply: their best answer.
export async function accepted(ask, start, mv, k, fen, s, reply, elo) {
  const x = new Board(fen), us = x.turn, had = x.material(us); x.play(mv[k]); const got = x.material(us) - had;
  const t = s.takes.find(y => reply && uci(y) === reply.uci) || s.takes[0], r = await ask(start, [...mv.slice(0, k + 1), uci(t)], { nodes: DEEP, pv: 1, fresh: true }), l = r.lines[0]; x.make(t); if (!l) return undefined;
  if (!s.moved && !s.mate && l.score < WON && !isNew(elo) && upAfter(x, l.pv, us) >= had - 50) return null;
  const w = lineTally(x.fen(), settle(x.fen(), l.pv), us); return { s: l.score, won: w.net > 0 && 100 * w.net + got >= .66 * VAL[s.v] ? w.s.replace(/^you've won /, '') : '' /* only when it is worth naming next to the piece that was given */, l: pack([uci(t), ...l.pv.slice(0, 9)]) };
}

// Read the tags: which side, how it ended, rating, date
const ENDED = [['checkmate', /checkmate/], ['resignation', /resign/], ['abandoned', /abandon/], ['stalemate', /stalemate/], ['repetition', /repetition/], ['agreement', /agree/], ['insufficient', /insufficient/], ['fifty', /50/], ['time', /time/]];
export const howEnded = t => (ENDED.find(x => x[1].test(String(t).toLowerCase())) || [''])[0];
export function facts(g, user, side) {
  const t = g.tags, w = (t.White || '').toLowerCase(), b = (t.Black || '').toLowerCase(), u = user.trim().toLowerCase(); const me = side === 'w' ? 0 : side === 'b' ? BLACK : u && w === u ? 0 : u && b === u ? BLACK : -1; if (me < 0) return null;
  const won = t.Result === '1-0' ? 0 : t.Result === '0-1' ? BLACK : -1, end = t.Termination || '', mine = g.moves.filter((_, i) => (i % 2 ? BLACK : 0) === (g.start.split(' ')[1] === 'b' ? me ^ 8 : me));
  const time = /time|abandon/i.test(end) && won >= 0 && won !== me; const left = mine.length ? mine[mine.length - 1].clk : undefined;
  const base = parseInt(t.TimeControl, 10); const d = (t.UTCDate || t.Date || t.EndDate || '').replace(/\./g, '-');
  return { me, res: won < 0 ? (/1\/2/.test(t.Result || '') ? 'd' : '?') : won === me ? 'w' : time ? 't' : 'l', end, left, rating: parseInt(me ? t.BlackElo : t.WhiteElo, 10) || 0, elo: [parseInt(t.WhiteElo, 10) || 0, parseInt(t.BlackElo, 10) || 0], vs: (me ? t.White : t.Black) || '', d: /^\d{4}-\d\d-\d\d$/.test(d) ? d : today(), rapid: base >= 600, open: (t.ECOUrl || '').split('/').pop().replace(/-/g, ' ').split(/\d/)[0].trim() || t.Opening || '', id: 'g' + hash((t.Link || t.Site || '') + (t.UTCTime || '') + g.moves.map(m => m.uci).join('')) };
}

// Walk one game. ask: the engine, crew: how many can work at once. elo: [White, Black]. Returns the turning points and, under full, the whole review.
export async function analyse(start, moves, me, { onStep = () => { }, stop = () => false, src = {}, elo = [0, 0], ask = fish.ask, crew = ask === fish.ask ? fish.crew : 1 } = {}) {
  const book = await loadBook(), b = new Board(start), look = [], fens = [], full = [], known = []; let n = moves.length, inBook = true;
  const at = (i, nodes, o) => ask(start, moves.slice(0, i), { nodes, pv: 2, ...o });
  // The engines share a list: whoever is free takes the next few positions, and forgets the ones before. So it doesn't matter
  // how many there are or who did what: the same game always gets the same review.
  const team = (L, size, f) => { let next = 0; return Promise.all(Array.from({ length: crew }, async (_, who) => { while (next < L.length) for (const [k, x] of L.slice(next, next += size).entries()) { await f(x, { who, fresh: !k }); if (stop()) return; } })); };
  for (let i = 0; i <= n; i++) {
    if (i) {
      const m = b.find(moves[i - 1]); if (!m) { n = i - 1; break; }
      b.make(m); inBook = inBook && book.has(spot(b)); known.push(inBook);
    }
    fens.push(b.fen()); full.push(b.full); look.push(b.legal().length ? null : { lines: [], over: b.inCheck() ? 30000 : 0 });
  }
  let seen = 0; await team(look.map((_, i) => i).filter(i => !look[i]), STRETCH, async (i, o) => { look[i] = await at(i, QUICK, o); onStep(.6 * ++seen / (n + 1)); }); if (stop()) return null; // a look at every position: the one before each move, and the last
  const mv = moves.slice(0, n), not = new Set(), all = () => labels({ start, moves: mv, look, elo, book: known, not }); let L = all();
  // The moves that cost something, the special ones and the close calls are looked at again, harder, before and after the move. A label has to survive that.
  const done = new Map(), todo = () => { const o = new Map(); for (let k = 0; k < n; k++) { const need = L.cl[k] === '!' ? SURE : 'MSXRT'.includes(L.cl[k]) || L.loss[k] > .06 ? DEEP : 0; for (const i of [k, k + 1]) if (need > (done.get(i) || 0) && look[i].lines.length) o.set(i, Math.max(need, o.get(i) || 0)); } return [...o].sort((x, y) => x[0] - y[0]); };
  for (let round = 0, list = todo(); list.length && round < 4; round++, list = todo()) {
    let j = 0; await team(list, STRETCH / 2, async ([i, nodes], o) => { look[i] = await at(i, nodes, o); done.set(i, nodes); if (!round) onStep(.6 + .3 * ++j / list.length); }); if (stop()) return null;
    L = all();
  }
  const turn0 = new Board(start).turn, side = i => i % 2 ? turn0 ^ BLACK : turn0, best = i => look[i].lines[0];
  const rp = {}, bl = {}, s2 = {}, tk = {};
  for (const [i, s] of Object.entries(L.gifts)) { // a Brilliant is explained by what happens when the gift is taken
    const k = +i, r = await accepted(ask, start, mv, k, fens[k], s, best(k + 1), elo[side(k) === BLACK ? 1 : 0]); if (stop()) return null;
    if (r === null) not.add(k); else if (r) tk[k] = r;
  }
  if (not.size) L = all(); const { cl, loss } = L;
  for (let k = 0; k < n; k++) { // what the explanations need: how it goes on after the move, and how it could have gone
    if ('IMSX!RT'.includes(cl[k]) && best(k + 1)) rp[k] = cut(best(k + 1)); if ('IMSX'.includes(cl[k]) && best(k)) bl[k] = cut(best(k));
    if (cl[k] === 'R' && look[k].lines[1]) s2[k] = look[k].lines[1].score;
  }
  const lost = [[], []]; for (let i = 0; i < n; i++) lost[side(i) === BLACK ? 1 : 0].push(loss[i]);
  // Your turning points: the costliest moves that had a clearly better answer, as positions to solve.
  const E = chance, found = []; for (let i = 0; i < n; i++) if (side(i) === me && full[i] >= 3 && 'MSX'.includes(cl[i]) && loss[i] >= .12 && E(best(i).score) > .2) found.push(i);
  const tp = [], worst = [...found].sort((x, y) => loss[y] - loss[x]), wide = []; // wide: all the good answers there, asked for as many positions at a time as there are engines
  for (const [j, i] of worst.entries()) {
    if (tp.length === 3) break; if (!(j % crew)) wide.push(...await Promise.all(worst.slice(j, j + crew).map((k, who) => ask(fens[k], [], { nodes: DEEP, pv: 8, who, fresh: true })))); if (stop()) return null;
    const x = new Board(fens[i]), m = x.find(mv[i]), a = wide[j];
    const top = a.lines[0], mine = a.lines.find(l => l.uci === mv[i]), after = best(i + 1); if (!top || (mine && E(top.score) - E(mine.score) < .1)) continue; // the two looks must agree
    const ok = a.lines.filter(l => top.score - l.score <= 80 && E(top.score) - E(l.score) < .08).map(l => l.uci); if (ok.length > 5) continue; // too many good answers to make a question of it
    const cause = causeOf(x, m, { lines: [top] }, { lines: after ? [after] : [] }), c = new Board(start); for (let k = 0; k < i - 1; k++) c.play(mv[k]);
    tp.push({ i, n: full[i], played: say(x, m), best: say(x, x.find(top.uci)), cause, drop: Math.round(100 * loss[i]), rep: { id: 'm' + hash(fens[i] + mv[i]), t: TYPE[cause], cause, f: i ? c.fen() : fens[i], l: i ? mv[i - 1] : '', best: top.uci, miss: mv[i], ok: ok.join(' '), r: 620, why: after ? lossText(x, m, after.pv, -after.score) : '', bl: settle(fens[i], top.pv).join(' '), ml: settle(fens[i], [mv[i], ...(after ? after.pv : [])]).join(' '), src: { ...src, n: full[i] } } });
    onStep(.9 + .03 * tp.length);
  }
  tp.sort((x, y) => x.i - y.i); onStep(1);
  const sc = look.map(l => l.lines[0] ? l.lines[0].score : -(l.over || 0)), bm = mv.map((u, i) => !best(i) ? '-' : best(i).uci === u ? '=' : best(i).uci);
  return { tp, first: found.length ? full[found[0]] : 0, count: found.length, full: { fv: ask === plain ? V - .5 : V, mv: mv.join(' '), st: start === START ? undefined : start, sc, bm: bm.join(' '), cl, acc: [accuracy(lost[0]), accuracy(lost[1])], elo, rp, bl, s2, tk } };
}

// A game to read: from its text or, when an older version has read it before, from the moves in that review.
export function source(pgn, old, user) {
  let g = null, f = null; try { g = pgn && parsePGN(pgn)[0]; f = g && facts(g, user); } catch { } if (f) return { g, f }; if (!old || !old.mv) return null;
  const f0 = { me: old.me === 'b' ? BLACK : 0, vs: old.bot ? 'the bot' : old.vs, d: old.d, elo: old.elo || (old.bot ? [old.bot, old.bot] : [0, 0]) };
  return { g: { start: old.st || START, moves: old.mv.split(' ').map(u => ({ uci: u })) }, f: f0, old };
}
// Save what came out of it.
export function keep({ g, f, old }, a, id) {
  if (!old) return saveReview(g, f, a); const { id: _, ...o } = old, rec = { ...o, ...a.full, tp: a.tp, first: a.first };
  store.put('reviews', id, rec); return { id, ...rec };
}

// Save a read game: the review itself, its rating and result for Climb, and its turning points for practice.
export function saveReview(g, f, a, extra = {}) {
  const t0 = Date.parse(f.d + 'T' + (g.tags.UTCTime || '12:00:00') + 'Z') || Date.now();
  if (f.rating && f.rapid) store.put('ratings', f.id, { d: f.d, t: t0, r: f.rating }); if (f.res !== '?') store.put('results', f.id, { d: f.d, t: t0, res: f.res });
  const rec = { t: t0, d: f.d, vs: f.vs, me: f.me ? 'b' : 'w', res: f.res, left: f.left ?? null, how: howEnded(f.end), open: f.open, elo: f.elo, moves: g.moves.length, first: a.first, tp: a.tp, bad: g.bad ? 1 : 0, ...a.full, ...extra };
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
