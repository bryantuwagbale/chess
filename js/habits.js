// Is the same mistake getting rarer? Counts in how many of your last ten reviewed games each habit cost you, next to the ten before.
// Games are counted, not mistakes, so one bad game weighs once. Only counts; climb.js and summary.js show it. No saved state in here, so tests can feed it.
export const SPAN = 10;
// By luck alone, two runs of ten games differ by 2 or 3 all the time, and by this many only about once in ten tries. So anything less is never called a change.
export const REAL = 4;
// The causes in coach.js, put together by what you can do about them. One cause alone comes up too rarely to compare. Drifting is left out: it is no single habit.
export const HABITS = {
  hang: { of: ['square', 'threat', 'guard'], t: 'Left a piece to be taken', you: 'You left a piece to be taken.', not: 'Leaving a piece to be taken was not one of your biggest mistakes here.', q: 'safe' },
  trick: { of: ['fork', 'combo', 'mate'], t: 'Allowed a tactic or a mate', you: 'You allowed a tactic or a mate.', not: 'Allowing a tactic or a mate was not one of your biggest mistakes here.', q: 'force' },
  miss: { of: ['free', 'missed', 'missmate'], t: 'Missed a big chance', you: 'You missed a big chance.', not: 'Missing a big chance was not one of your biggest mistakes here.', q: 'free' }
};
const has = (r, k) => r.tp.some(t => HABITS[k].of.includes(t.cause));

// reviews: all of them. upto: a review; then only the games up to that one count. Returns [{ k, now, was, n, m }], the most frequent first:
// now of the last n games, was of the m before them. Empty under three games.
export function habits(reviews, upto = null) {
  const R = reviews.filter(r => !r.bot && r.tp && r.mv && (!upto || (r.t || 0) <= (upto.t || 0))).sort((a, b) => (b.t || 0) - (a.t || 0)), A = R.slice(0, SPAN), B = R.slice(SPAN, 2 * SPAN), c = (L, k) => L.filter(r => has(r, k)).length;
  return A.length < 3 ? [] : Object.keys(HABITS).map(k => ({ k, now: c(A, k), was: c(B, k), n: A.length, m: B.length })).sort((a, b) => b.now - a.now);
}
// What the change means, without calling luck progress.
export function trend({ now, was, n, m }) {
  if (n < SPAN || m < SPAN) return `After ${2 * SPAN - n - m} more reviewed ${2 * SPAN - n - m === 1 ? 'game' : 'games'} you can see if it gets better.`;
  const d = was - now; return d >= REAL ? `Down from ${was} in the 10 before. That looks like real progress.` : d <= -REAL ? `Up from ${was} in the 10 before. This is the one to practice.` : d ? `It was ${was} in the 10 before. A change that small can be luck.` : 'The same as in the 10 before.';
}
// For one game: the habit that cost the most in it, or else your most frequent one, which then stayed away.
export function habitOf(rec, reviews) {
  if (rec.bot || !rec.tp || !rec.mv) return null; const H = habits(reviews, rec); if (!H.length) return null;
  const worst = [...rec.tp].sort((a, b) => (b.drop || 0) - (a.drop || 0)).map(t => H.find(x => HABITS[x.k].of.includes(t.cause))).find(Boolean), x = worst || H[0]; if (!x.now) return null;
  const last = !reviews.some(r => !r.bot && r.tp && r.mv && (r.t || 0) > (rec.t || 0)), T = HABITS[x.k];
  return { ...x, here: !!worst, q: T.q, text: `${worst ? T.you : T.not} It happened in ${x.now} of ${last ? `your last ${x.n} reviewed games` : `the ${x.n} reviewed games up to this one`}.`, more: trend(x) };
}
