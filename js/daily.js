// Today's five: one set a day, made for you. Mistakes from your own games that are due, positions about what went wrong most in your last
// reviewed games, and a challenge at the end. Only picks; train.js shows them. No screen and no saved state in here, so tests can feed it.
import { CAUSES } from './coach.js';

const LAST = 10; // how many reviewed games count
// What to practice for each cause: the kind of question and, among the puzzles, the pattern
const MATCH = { mate: ['force', /mateIn/], missmate: ['force', /mateIn/], fork: ['force', /fork/], combo: ['force', /discovered|skewer|pin|deflection/], missed: ['force', /./], free: ['free', /./], square: ['safe', /./], threat: ['safe', /./], guard: ['safe', /./], drift: ['plan', /./] };
const times = n => n === 1 ? 'once' : n === 2 ? 'twice' : `${n} times`;

// What cost you the most often lately: [{ cause, n, games }], the most frequent first. Practice games against the bot don't count.
export function weak(reviews) {
  const R = reviews.filter(r => !r.bot && r.tp && r.mv).sort((a, b) => (b.t || 0) - (a.t || 0)).slice(0, LAST), c = new Map();
  for (const r of R) for (const t of r.tp) if (MATCH[t.cause]) c.set(t.cause, (c.get(t.cause) || 0) + 1);
  return [...c].map(([cause, n]) => ({ cause, n, games: R.length })).sort((a, b) => b.n - a.n || (a.cause === 'drift') - (b.cause === 'drift'));
}
export const said = w => `\u201c${CAUSES[w.cause][0]}\u201d came up ${times(w.n)} in your last ${w.games === 1 ? 'reviewed game' : `${w.games} reviewed games`}.`;
export const from = w => `From your games: ${CAUSES[w.cause][0].toLowerCase()}.`; // the same in one line, for under a card

// The position of a pool closest to a level, with a little luck. Ones you have seen only when nothing else is left.
function near(pool, lv, { seen, not, rnd }) {
  let c = pool.filter(r => !not.has(r.id)); const fresh = c.filter(r => !seen.has(r.id)); if (fresh.length) c = fresh;
  return c.map(r => [r, Math.abs(r.r - lv) + rnd() * 140]).sort((a, b) => a[1] - b[1])[0]?.[0];
}
// A position about one cause, at your level.
export function match(w, S, bank, o) { const [t, th] = MATCH[w.cause]; return near((bank[t] || []).filter(r => t !== 'force' || th.test(r.th || '')), S.lv[t], o); }

// S: the saved state. bank: { safe, free, force, plan }. Returns five { id, why }: why is shown once it is answered.
export function plan(S, reviews, bank, now, { rnd = Math.random, not: skip = [] } = {}) {
  const out = [], not = new Set(skip), o = { seen: new Set(S.seen), not, rnd }, W = weak(reviews), add = (r, why = '') => { if (!r || out.length > 4) return false; not.add(r.id); out.push({ id: r.id, why }); return true; };
  const mean = k => { const a = S.hist[k].slice(-12); return a.reduce((x, y) => x + y, 0) / a.length; }, low = Object.keys(bank).filter(k => S.hist[k].length >= 4).sort((a, b) => mean(a) - mean(b))[0];
  // your mistakes that are due, your own games first
  const due = Object.entries(S.srs).filter(([id, c]) => c.due <= now && !not.has(id) && (c.rep || (bank[c.t] || []).some(r => r.id === id))).sort((a, b) => (b[1].rep ? 1 : 0) - (a[1].rep ? 1 : 0) || a[1].due - b[1].due);
  const mine = () => { const d = due.shift(); return !!d && add({ id: d[0] }, d[1].rep ? '' : 'You missed this one before.'); };
  const about = w => !!w && add(match(w, S, bank, o), from(w));
  const kinds = ['plan', 'safe', 'free', 'force'].filter(k => bank[k]); let turn = 0;
  const other = () => { const t = kinds[turn++ % kinds.length]; return add(near(bank[t], S.lv[t], o)); };
  const spot = () => !!low && add(near(bank[low], S.lv[low], o), 'The kind of question you miss most.');
  mine() || about(W[0]) || other(); about(W[0]) || spot() || other(); mine() || about(W[1]) || other(); about(W[1]) || spot() || other();
  // the challenge: a puzzle clearly above your level, about your first weak spot where there are any. Only puzzles have a measured rating.
  const lv = S.lv.force, hard = (bank.force || []).filter(r => r.r >= lv + 120), th = W[0] && MATCH[W[0].cause][0] === 'force' ? MATCH[W[0].cause][1] : /./, fit = hard.filter(r => th.test(r.th || ''));
  S.reps >= 5 && add(near(fit.length ? fit : hard, lv + 200, o), 'The challenge of the day: above your level.'); while (out.length < 5 && kinds.length) if (!other() && turn > 40) break;
  return out;
}

// Days in a row with a finished set. One missed day a week is free. P: { last, n, free: the last free day }, today: YYYY-MM-DD.
export function run(P, today) {
  const at = d => Date.parse(d + 'T12:00:00Z') / 864e5, gap = P && P.last ? at(today) - at(P.last) : 99; if (gap <= 0) return P;
  if (gap === 1) return { ...P, last: today, n: (P.n || 0) + 1 };
  if (gap === 2 && !(P.free && at(today) - 1 - at(P.free) < 7)) return { last: today, n: (P.n || 0) + 1, free: new Date((at(today) - 1) * 864e5).toISOString().slice(0, 10) };
  return { last: today, n: 1, ...(P && P.free ? { free: P.free } : {}) };
}
