// Why a rival beats you: reads all your games against one player and says what happens in them, in plain words. Every sentence is a count over
// real games, and says how many. Nothing is said about fewer than three games. No screen and no saved state in here, so tests can feed it.
import { Board, Q as QUEEN, CASTLE, mFrom, mTo, mCap, mFlag } from './core.js';
import { reader, ASK } from './explain.js';
import { chance } from './labels.js';

const who = n => `\u2068${n}\u2069`, count = (n, one) => `${n} ${n === 1 ? one : one + 's'}`; // the same marks around a name as in stage.js
export const MIN = 3; // games it takes before anything is called a habit
// What happened, short enough for a bar.
export const PAIN = { mate: 'Let in a checkmate', backrank: 'Trapped on the back row', gift: 'Moved into danger', greedy: 'Took something guarded', ignored: 'Ignored a threat', unguarded: 'Moved a guard away', opened: 'Opened a line', loose: 'Left a piece loose', fork: 'Walked into a fork', combo: 'Missed what comes next',
  free: 'Missed a free piece', profit: 'Missed a good trade', outnumbered: 'Missed a good trade', retake: 'Did not take back', missmate: 'Missed a checkmate', missed: 'Missed a strong move', stale: 'Gave a stalemate', hand: 'Took with the wrong piece', slip: 'Quiet move, no job', endgame: 'Slow in the endgame' };
// The same as advice against someone who does it: what to look for in their moves.
const USE = { free: 'passes up free pieces', loose: 'leaves pieces without a guard', gift: 'puts pieces where you can take them', unguarded: 'moves guards away', ignored: 'misses your threats', fork: 'walks into forks', combo: 'misses short combinations', greedy: 'grabs things that are guarded', opened: 'opens lines to their own pieces', mate: 'misses checkmate threats', backrank: 'gets stuck on the back row', missmate: 'misses checkmates', missed: 'misses strong moves' };
const VAGUE = ['slip', 'endgame'], LOST = 'lta', mid = a => [...a].sort((x, y) => x - y)[a.length >> 1], sum = a => a.reduce((x, y) => x + y, 0), avg = a => a.length ? sum(a) / a.length : 0;
const top = L => { const c = new Map(); for (const x of L) if (x) c.set(x, (c.get(x) || 0) + 1); return [...c].sort((a, b) => b[1] - a[1]); };
const family = o => (/^.*?\b(Opening|Defense|Game|System|Gambit|Attack|Indian)\b/.exec(o || '') || [o])[0]; // without the variation, or every game has a name of its own
const GROUP = { safe: ['safety', 'Something of yours could be taken or attacked, and the move didn\u2019t deal with it.'], free: ['things you could have taken', 'Something of theirs had no real guard.'], force: ['strong moves you didn\u2019t see', 'A check or a capture was there.'], plan: ['quiet moves', 'Nothing was lost on the spot, but the move had no job.'] };
const often = (n, of) => n === of ? `all ${of}` : `${n} of ${of}`;

// What the moves alone say about one game, without the engine. them: 0 White, 8 Black.
export function habits({ mv, clk = [], me, clock = '' }) {
  const b = new Board(), them = me === 'b' ? 0 : 8, H = { them, castle: 0, side: '', queen: 0, trade: 0, checks: [0, 0], first: '', spent: [[], []] }, more = +(clock.split('+')[1] || 0), daily = clock.includes('/'); let qs = 2;
  for (const [i, u] of mv.entries()) {
    const m = b.find(u); if (!m) break; const side = b.turn, his = side === them, p = b.b[mFrom(m)] & 7, n = b.full; if (his && !H.first) H.first = u;
    if (his && mFlag(m) === CASTLE && !H.castle) { H.castle = n; H.side = mTo(m) > mFrom(m) ? 'short' : 'long'; } if (his && p === QUEEN && !H.queen) H.queen = n;
    if ((mCap(m) & 7) === QUEEN && !--qs) H.trade = n; b.make(m); if (b.inCheck()) H.checks[his ? 1 : 0]++;
    if (!daily && clk[i] != null && clk[i - 2] != null) { const s = clk[i - 2] - clk[i] + more; if (s >= 0) H.spent[his ? 1 : 0].push(s); }
  }
  H.len = Math.ceil(mv.length / 2); return H;
}

// G: [{ id, me: 'w' | 'b', res, how, mv: [uci], clk, clock, open, t, rec: the review or null }], any order. name: who it is about.
export function scout(G, name) {
  G = [...G].sort((a, b) => b.t - a.t); const N = who(name), won = G.filter(g => g.res === 'w'), lost = G.filter(g => LOST.includes(g.res)), drew = G.filter(g => g.res === 'd');
  const R = G.filter(g => g.rec && g.rec.cl).map(g => ({ g, r: reader(g.rec) })), L = R.filter(x => LOST.includes(x.g.res)), out = { n: G.length, won: won.length, lost: lost.length, drew: drew.length, read: R.length, why: [], bars: [], show: [], style: [], plan: [] };
  if (!G.length) return out; const why = (t, s) => out.why.push([t, s]), style = (ic, t, s) => out.style.push([ic, t, s]), plan = (t, s) => out.plan.push([t, s]);

  // ---- why: your costly moves, where the games turned, chances, the clock
  const bad = [], theirs = []; let gave = 0, took = 0, gift = 0, hit = 0; // chances they gave you and you took, and the other way round
  for (const { g, r } of R) for (let k = 0; k < r.n; k++) {
    if (!'MSX'.includes(r.cl[k])) continue; const s = r.at(k); (r.mine(k) ? bad : theirs).push({ id: g.id, k, kind: s.kind, short: s.short, full: r.full[k], cost: r.cost(k), vs: g.t });
    if (!r.mine(k) && 'MX'.includes(r.cl[k]) && k + 1 < r.n) { gave++; if (!'MSX'.includes(r.cl[k + 1])) took++; }
    if (r.mine(k) && 'MX'.includes(r.cl[k]) && k + 1 < r.n) { gift++; if (!'MSX'.includes(r.cl[k + 1])) hit++; }
  }
  const by = new Map(); for (const x of bad) { const t = PAIN[x.kind]; if (!t) continue; const o = by.get(t) || by.set(t, { t, kind: x.kind, n: 0, cost: 0, games: new Set(), L: [] }).get(t); o.n++; o.cost += x.cost; o.games.add(x.id); o.L.push(x); }
  const part = top(bad.map(x => ASK[x.kind] && ASK[x.kind][0])), all = part.reduce((n, x) => n + x[1], 0), main = R.length >= MIN && all >= 6 && part[0][1] * 2 >= all ? part[0] : null; // the one of the four questions most of it is about
  const causes = [...by.values()].sort((a, b) => (main ? (ASK[b.kind]?.[0] === main[0]) - (ASK[a.kind]?.[0] === main[0]) : 0) || b.cost - a.cost), C = R.length >= MIN ? (causes.find(c => c.games.size > 1 && ASK[c.kind] && !VAGUE.includes(c.kind)) || causes.find(c => c.games.size > 1 && ASK[c.kind])) : null; // a cause you can do something about goes first
  out.bars = causes.slice(0, 5).map(c => [c.t, c.n]).sort((a, b) => b[1] - a[1]); out.kind = C ? C.kind : '';
  if (main) why(`It is mostly about ${GROUP[main[0]][0]}`, `${main[1]} of your ${all} costly moves. ${GROUP[main[0]][1]}`);
  if (C) { why(`The biggest leak: ${C.t.toLowerCase()}`, `It happened ${C.n} times, in ${often(C.games.size, R.length)} games. ${C !== causes[0] ? 'No other mistake with a clear cause cost you more.' : main ? 'It cost you the most of these.' : `Nothing else cost you more against ${N}.`}`); const ids = new Set(); out.show = C.L.sort((a, b) => b.cost - a.cost).filter(x => !ids.has(x.id) && ids.add(x.id)).slice(0, 3); }
  const turn = [], ahead = []; for (const { g, r } of L) { let since = 0, hi = 0, low = false; for (let i = 0; i <= r.n; i++) { const v = chance(r.score(i, r.me)), on = v <= .3; hi = Math.max(hi, v); if (on && !low) since = i; low = on; } if (low) turn.push(r.full[Math.max(0, since - 1)]); if (hi >= .8) ahead.push(g.id); }
  if (turn.length >= MIN) {
    const P = [['in the first 10 moves', turn.filter(x => x <= 10).length], ['between move 11 and 25', turn.filter(x => x > 10 && x <= 25).length], ['after move 25', turn.filter(x => x > 25).length]].sort((a, b) => b[1] - a[1])[0];
    if (P[1] * 2 > turn.length) { why(`Most losses are decided ${P[0]}`, `That is where ${N} took the lead for good in ${often(P[1], turn.length)} lost games.`); out.phase = P[0]; }
    else why('There is no single weak phase', `The ${turn.length} losses were decided early, in the middle and late. On average ${N} took over around move ${mid(turn)}.`);
  }
  if (L.length >= MIN && ahead.length * 4 >= L.length) why('You had some of these games won', `In ${often(ahead.length, L.length)} losses you were clearly winning first, and it slipped away.`);
  if (gave >= MIN) why(took * 3 >= gave * 2 ? 'You punish mistakes well' : `${N} gets away with mistakes`, `${N} gave you ${gave} big chances. You used ${took === gave ? 'all of them' : took || 'none'}.${gift >= MIN ? ` You gave ${gift}, and ${N} used ${hit === gift ? 'all of them' : hit || 'none'}.` : ''}`);
  const per = (s, f) => avg(R.map(x => { let n = 0; for (let k = 0; k < x.r.n; k++) if (x.r.mine(k) === s && f.includes(x.r.cl[k])) n++; return n; })), mine = per(true, 'MX'), his = per(false, 'MX'), A = R.filter(x => x.g.rec.acc && x.g.rec.acc.every(v => v != null)), acc = s => avg(A.map(x => x.g.rec.acc[(x.g.rec.me === 'b') === s ? 1 : 0]));
  if (A.length >= MIN) out.acc = [acc(true), acc(false)];
  if (R.length >= MIN) why(mine > his + .25 ? `You make more big mistakes than ${N}` : his > mine + .25 ? `${N} makes more big mistakes than you` : 'You both make as many big mistakes', `Mistakes and blunders per game: you ${mine.toFixed(1)}, ${N} ${his.toFixed(1)}.`);

  // ---- style: from the moves alone
  const H = G.map(g => ({ g, h: habits(g) })), short = H.filter(x => x.g.mv.length >= 20), n = short.length, timed = H.filter(x => x.h.spent[0].length > 5 && x.h.spent[1].length > 5), pace = s => avg(timed.map(x => avg(x.h.spent[s])));
  const score = L => `You won ${L.filter(g => g.res === 'w').length} of those.`;
  for (const [me, t] of [['b', 'With the white pieces'], ['w', 'With the black pieces']]) {
    const S = G.filter(g => g.me === me), o = top(S.map(g => family(g.open)))[0]; if (S.length < MIN) continue; const f = top(S.map(g => habits(g).first))[0], sq = f && f[0].slice(2, 4), line = o && o[1] > 1 && o[1] * 5 >= S.length ? `Most often: ${o[0]}, ${often(o[1], S.length)} games. ${score(S.filter(g => family(g.open) === o[0]))}` : `You won ${S.filter(g => g.res === 'w').length} of ${S.length}.`;
    style(me === 'b' ? 'flag' : 'shield', t, `${f && me === 'b' ? `${N} starts with a move to ${sq} in ${often(f[1], S.length)} games. ` : ''}${line}`);
  }
  if (n >= MIN) {
    const c = short.filter(x => x.h.castle), q = short.filter(x => x.h.queen && x.h.queen <= 6), t = short.filter(x => x.h.trade && x.h.trade <= 20), ck = avg(short.map(x => x.h.checks[1])), sd = top(c.map(x => x.h.side))[0];
    if (c.length * 2 >= n) style('castle', `Castles around move ${mid(c.map(x => x.h.castle))}`, `In ${often(c.length, n)} games, mostly ${sd[0]}.`); else style('castle', 'Often leaves the king in the middle', c.length ? `${N} castled in only ${c.length} of ${n} games.` : `${N} never castled in ${n} games.`);
    out.stays = c.length * 2 < n; out.early = q.length * 2 >= n;
    if (out.early) style('chess_queen', 'Brings the queen out early', `By move 6 in ${often(q.length, n)} games.`);
    if (t.length * 2 >= n) style('swap_horiz', 'Likes to trade queens', `They were gone by move 20 in ${often(t.length, n)} games.`);
    else style('swords', 'Keeps the queens on', `They were still there at move 20, or the game was over, in ${often(n - t.length, n)} games.`);
    if (ck >= 2) style('bolt', 'Gives a lot of checks', `About ${Math.round(ck)} a game.`);
  }
  if (timed.length >= MIN) { const [a, b] = [pace(0), pace(1)], f = b < a * .8 ? 'Plays faster than you' : b > a * 1.25 ? 'Takes more time than you' : 'Plays at your speed'; out.pace = [a, b]; style('timer', f, `About ${Math.max(1, Math.round(b))} seconds a move. You take ${Math.max(1, Math.round(a))}.`); }
  if (lost.length >= MIN) { const e = top(lost.map(g => g.res === 't' ? 'on time' : g.res === 'a' ? 'because you left' : g.how === 'checkmate' ? 'by checkmate' : g.how === 'resignation' ? 'because you resigned' : '')); if (e.length) style('trophy', 'How the wins come', e.map(([k, c]) => `${c} ${k}`).join(', ').replace(/^./, x => x.toUpperCase()) + '.'); }
  const W = R.length >= MIN ? top(theirs.map(x => USE[x.kind] && x.kind))[0] : null; if (W && W[1] >= MIN) style('target', 'The weak spot', `${N} ${USE[W[0]]}. It came up ${W[1]} times in ${count(R.length, 'game')}.`);

  // ---- what to do about it, the most useful first
  if (C) plan(ASK[C.kind][1], `This one habit would have helped in ${count(C.games.size, 'game')}.`);
  if (W && W[1] >= MIN) ['missed', 'missmate', 'free', 'combo'].includes(W[0]) ? plan('Don\u2019t give up after a mistake.', `${N} ${USE[W[0]]}, so a bad position is not lost yet.`) : plan('After every move of theirs, look for the gift.', `${N} ${USE[W[0]]}.`);
  const clockLost = lost.filter(g => g.res === 't').length; if (clockLost >= 2) plan('Save time for the end.', `You lost ${clockLost} of these games on the clock.`); else if (out.pace && out.pace[0] < out.pace[1] * .8) plan('Slow down.', `You move faster than ${N}. Use the extra time when something is attacked.`);
  if (out.early) plan('Hit the queen while you bring out pieces.', 'A queen that comes out early can be chased, and each chase is a free move for you.');
  if (out.stays) plan('Open the middle.', `The king of ${N} often stays there. Castle first, then push a center pawn.`);
  if (out.phase === 'in the first 10 moves') plan('Keep the first ten moves simple.', 'Bring out knights and bishops, castle, and check what is attacked before each move.');
  if (ahead.length >= 2) plan('When you are ahead, trade pieces.', 'Fewer pieces means fewer ways back into the game.');
  out.plan = out.plan.slice(0, 4); return out;
}
