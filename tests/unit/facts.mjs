// What is said about a position before a move (facts in js/line.js). First exact sentences, one position for each. Then every training
// position, from both sides of the board: each sentence is taken apart and checked on the board, without the helpers the app uses for it.
import fs from 'node:fs';
import { Board, START, P, K, EP, VAL, NAMES, mCap, mPro, mTo, mFlag, sqName, sqOf } from '../../js/core.js';
import { buildSteps, facts } from '../../js/line.js';
let bad = 0; const check = (ok, what, got = '') => { if (!ok) bad++; console.log(ok ? '  ok  ' : '  FAIL', what, ok ? '' : typeof got === 'string' ? got : JSON.stringify(got)); };

// ---- one position for each sentence: [what, position, your move, the same seen from the other side]
const YOURS = ', and nothing of theirs is free to take.', THEIRS = ', and nothing of yours is free to take.';
const CASES = [
  ['a bishop and a pawn, both guarded', 'r2q1rk1/pp1nppbp/3n2p1/2pp1b2/3P3B/2P1PP2/PPB1N1PP/RN1Q1RK1 w - - 0 11', 'Your bishop on c2 and pawn on d4 are attacked but guarded' + YOURS, 'Their bishop on c2 and pawn on d4 are attacked but guarded' + THEIRS],
  ['nothing attacked', START, 'Nothing of yours is attacked' + YOURS, 'Nothing of theirs is attacked' + THEIRS],
  ['one piece', '4k3/8/6p1/5b2/8/8/2B5/3QK3 w - - 0 1', 'Your bishop on c2 is attacked but guarded' + YOURS, 'Their bishop on c2 is attacked but guarded' + THEIRS],
  ['two of a kind', '4k3/8/1p4p1/2p2p2/3PP3/2P2P2/8/4K3 w - - 0 1', 'Your pawns on d4 and e4 are attacked but guarded' + YOURS, 'Their pawns on d4 and e4 are attacked but guarded' + THEIRS],
  ['three', '5kr1/p6p/4r3/2qp1p2/8/2P1R1P1/P4K1P/RNB5 w - - 0 30', 'Your rook on e3 and two more are attacked but guarded' + YOURS, 'Their rook on e3 and two more are attacked but guarded' + THEIRS],
  ['attacked twice and guarded once, but one of the two is pinned', 'r2qk2r/p2n1ppp/1p2pb2/3pN3/Q2Pb3/2N5/PP3PPP/R3KB1R w KQkq - 0 12', 'Your knight on e5 and pawn on g2 are attacked but guarded' + YOURS, 'Their knight on e5 and pawn on g2 are attacked but guarded' + THEIRS],
  ['a guard that is pinned guards nothing', '4r1k1/8/1b6/8/3N4/4B3/5P2/4K3 w - - 0 1', 'Their bishop on b6 attacks your knight on d4, and its guard cannot take back safely.', 'Your bishop on b6 attacks their knight on d4, and its guard cannot take back safely.'],
  ['a pinned attacker', '4r1k1/8/8/2n5/8/4B3/5P2/4K3 b - - 0 1', 'Your knight on c5 is attacked, but only by a pinned piece' + YOURS, 'Their knight on c5 is attacked, but only by a pinned piece' + THEIRS],
  ['a pawn that can be won', '4k3/8/3n4/8/4P3/8/8/4K3 w - - 0 1', 'Their knight on d6 attacks your pawn on e4, and nothing guards it.', 'Your knight on d6 attacks their pawn on e4, and nothing guards it.'],
  ['a free pawn', '4k3/8/8/3p4/8/4N3/8/4K3 w - - 0 1', 'Nothing of yours is attacked. Their pawn on d5 has no guard.', 'Nothing of theirs is attacked. Your pawn on d5 has no guard.'],
  ['two free pawns', '4k3/8/8/3p1p2/8/4N3/8/4K3 w - - 0 1', 'Nothing of yours is attacked. Their pawns on d5 and f5 have no guard.', 'Nothing of theirs is attacked. Your pawns on d5 and f5 have no guard.'],
  ['a pawn with a guard, attacked twice', '4k3/8/5n2/3p4/8/4N3/6B1/4K3 w - - 0 1', 'Nothing of yours is attacked. Their pawn on d5 is attacked twice and guarded once.', 'Nothing of theirs is attacked. Your pawn on d5 is attacked twice and guarded once.'],
  ['one without a guard and one with too few', '4k3/8/5n2/3p1p2/8/4N3/6B1/4K3 w - - 0 1', 'Nothing of yours is attacked. Their pawns on d5 and f5 have too few guards.', 'Nothing of theirs is attacked. Your pawns on d5 and f5 have too few guards.'],
  ['three of them', '4k3/8/8/1p1p1p2/8/N3N3/8/4K3 w - - 0 1', 'Nothing of yours is attacked. Their pawn on b5 and two more have no guard.', 'Nothing of theirs is attacked. Your pawn on b5 and two more have no guard.'],
  ['a pawn that just went two squares', '4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 1', 'Nothing of yours is attacked. Their pawn on d5 can be taken in passing.', 'Nothing of theirs is attacked. Your pawn on d5 can be taken in passing.'],
  ['a pawn of yours and a pawn of theirs', '4k3/8/1p1n4/8/N3P3/8/8/4K3 w - - 0 1', 'Their knight on d6 attacks your pawn on e4, and nothing guards it. Their pawn on b6 has no guard.', 'Your knight on d6 attacks their pawn on e4, and nothing guards it. Your pawn on b6 has no guard.'],
  ['a piece without a guard, on both sides', '4k3/8/8/2n5/8/3N4/8/4K3 b - - 0 1', 'Their knight on d3 attacks your knight on c5. Their knight on d3 has no guard.', 'Your knight on d3 attacks their knight on c5. Your knight on d3 has no guard.'],
  ['a pawn attacks a piece with a guard', '4k3/8/1p6/2n5/3P4/2P5/8/4K3 w - - 0 1', 'Your pawn on d4 attacks their knight on c5.', 'Their pawn on d4 attacks your knight on c5.'],
  ['more attackers than guards', '4k3/3n4/8/2n5/8/B7/8/2R1K3 w - - 0 1', 'Their knight on c5 is attacked twice and guarded once.', 'Your knight on c5 is attacked twice and guarded once.'],
  ['a guard that cannot take back', '4k2r/b2qnpp1/p1rP3p/1p6/5p2/1B3P2/PP3P1P/3QR1K1 w k - 0 21', 'Their knight on e7 is guarded, but the guard cannot take back safely.', 'Your knight on e7 is guarded, but the guard cannot take back safely.'],
  ['a threat of mate', '6k1/5ppp/8/8/8/8/5PPP/4R1K1 b - - 0 1', 'They threaten checkmate on e8.', 'You threaten checkmate on e8.'],
  ['check', '4k3/8/8/8/8/8/4r3/4K3 w - - 0 1', 'You are in check. Their rook on e2 has no guard.', 'They are in check. Your rook on e2 has no guard.']
];
for (const [what, fen, yours, theirs] of CASES) for (const [side, want] of [[0, yours], [8, theirs]]) {
  const b = new Board(fen), t = buildSteps(fen, [], b.turn ^ side).steps[0].text; check(t === want, `${what}: ${t}`, `wanted: ${want}`);
}

// ---- a piece given up on purpose: what happens to whoever takes it. [what, position, move, what you read, and when they play it]
const GIVEN = [
  ['a rook for a knight fork', 'r4k1r/1p1R1ppp/2p1p3/p7/1b4q1/2N1BN2/PPP3PP/2K3R1 w - - 0 1', 'd7f7', "If their king takes it, your knight goes to e5 and attacks their king and queen. That's a fork.", "If your king takes it, their knight goes to e5 and attacks your king and queen. That's a fork."],
  ['the same fork, but a pawn guards the square', 'r4k1r/1p1R1ppp/2pp4/p7/1b4q1/2N1BN2/PPP3PP/2K3R1 w - - 0 1', 'd7f7', null, null]
];
{ const k = JSON.parse(fs.readFileSync(new URL('../../data/force.json', import.meta.url))).find(e => e.id === 'l0sIRu'), b = new Board(k.f); if (k.l) b.play(k.l); GIVEN.push(['a rook for checkmate', b.fen(), 'h1h7', 'If their king takes it, your rook goes to h1. Checkmate.', 'If your king takes it, their rook goes to h1. Checkmate.']); }
for (const [what, fen, move, yours, theirs] of GIVEN) for (const [side, want] of [[0, yours], [8, theirs]]) {
  const t = buildSteps(fen, [move], side).steps[1].text; check(want ? t === want : !/If (your|their) \w+ takes it/.test(t), `${what}: ${t}`, `wanted: ${want}`);
}

// ---- every training position
const men = (b, c) => [...Array(128).keys()].filter(s => !(s & 0x88) && b.b[s] && (b.b[s] & 8) === c && (b.b[s] & 7) !== K);
const hitters = (b, s, by) => [...Array(128).keys()].filter(q => !(q & 0x88) && b.b[q] && (b.b[q] & 8) === by && b.hits(q, s));
const turned = b => { const f = b.fen().split(' '); f[1] = f[1] === 'w' ? 'b' : 'w'; f[3] = '-'; return new Board(f.join(' ')); };
const power = (b, s, by) => { const x = new Board(b.fen()); let n = 0, h; while ((h = hitters(x, s, by)).length) { n += h.length; for (const q of h) x.b[q] = 0; } return n; }; // with the ones lined up behind
const caps = (b, s) => b.legal().filter(m => mCap(m) && (s === undefined || mTo(m) === s));
const wins = (b, m) => { b.make(m); const v = VAL[mCap(m) & 7] + (mPro(m) ? VAL[mPro(m)] - VAL[P] : 0) - Math.max(0, ...caps(b, mTo(m)).map(r => wins(b, r))); b.unmake(); return v; };
const MAN = '(pawn|knight|bishop|rook|queen|king) on ([a-h][1-8])', num = w => ({ once: 1, twice: 2 })[w] || +w, COUNT = { two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8 };
const named = t => { const at = t.match(/[a-h][1-8]/g).map(sqOf), more = /and (\w+) more$/.exec(t); return [at, t.match(/pawn|knight|bishop|rook|queen/g), at.length + (more ? COUNT[more[1]] : 0)]; }; // "bishop on c2 and two more": squares, names, how many
// What is wrong with a sentence, or '' when it is true. us: the side to move, them: the other. own, opp: what the reader calls them.
function lie(t, b, own, opp) {
  const us = b.turn, them = us ^ 8, x = b.inCheck() ? null : turned(b), Own = own === 'your' ? 'Your' : 'Their', Opp = own === 'your' ? 'Their' : 'Your', is = (n, s, c) => b.b[s] === (c | NAMES.indexOf(n)); let m;
  if ((m = /^(.*), and nothing of (yours|theirs) is free to take\.$/.exec(t))) { if (m[2] !== opp + 's') return 'the wrong side'; const w = caps(b).find(c => wins(b, c) >= 90); if (w) return `something is free on ${sqName(mTo(w))}`; t = m[1] + '.'; }
  if (t === `${own === 'your' ? 'You' : 'They'} are in check.`) return b.inCheck() ? '' : 'no check';
  if ((m = new RegExp(`^${own === 'your' ? 'They' : 'You'} threaten checkmate on (..)\\.$`).exec(t))) return x.legal().some(c => { if (sqName(mTo(c)) !== m[1]) return false; x.make(c); const mate = x.inCheck() && !x.legal().length; x.unmake(); return mate; }) ? '' : 'no mate there';
  if ((m = new RegExp(`^${Own} ${MAN} attacks ${opp} ${MAN}\\.$`).exec(t))) { const a = sqOf(m[2]), z = sqOf(m[4]); return !is(m[1], a, us) || !is(m[3], z, them) || !b.hits(a, z) ? 'no such attack' : VAL[b.b[z] & 7] <= VAL[b.b[a] & 7] ? 'it is not worth more' : caps(b, z).some(c => wins(b, c) >= 90) ? '' : 'an even trade at best'; }
  if ((m = new RegExp(`^${Opp} ${MAN} (has no guard|is attacked .+ and guarded .+|is guarded, but the guard cannot take back safely)\\.$`).exec(t))) {
    const z = sqOf(m[2]), g = power(b, z, them), n = /attacked (\w+)(?: times)? and guarded (\w+)/.exec(m[3]); if (!is(m[1], z, them)) return 'no such piece'; if (!caps(b, z).some(c => wins(b, c) >= 90)) return 'an even trade at best';
    return m[3] === 'has no guard' ? g ? 'it has a guard' : '' : n ? num(n[1]) === power(b, z, us) && num(n[2]) === g && num(n[1]) > g ? '' : `attacked ${power(b, z, us)}, guarded ${g}` : g ? '' : 'it has no guard';
  }
  if ((m = new RegExp(`^${Opp} (.+) have (no guard|too few guards)\\.$`).exec(t))) {
    const [at, kinds, n] = named(m[1]), won = [...new Set(caps(b).filter(c => mFlag(c) !== EP && wins(b, c) >= 90).map(mTo))], bare = won.every(z => !power(b, z, them));
    return n !== won.length ? `${won.length} with too few guards: ${won.map(sqName)}` : !at.every((s, i) => won.includes(s) && is(kinds[i] || kinds[0], s, them)) ? 'not that one' : bare === (m[2] === 'no guard') ? '' : 'the wrong number of guards';
  }
  if ((m = new RegExp(`^${Opp} pawn on (..) can be taken in passing\\.$`).exec(t))) return caps(b).some(c => mFlag(c) === EP && mTo(c) === sqOf(m[1]) + (us ? -16 : 16)) ? '' : 'not in passing';
  if (!x) return 'an unknown sentence';
  if ((m = new RegExp(`^${Opp} ${MAN} attacks ${own} ${MAN}(?:, (?:and|which) (.+))?\\.$`).exec(t))) {
    const a = sqOf(m[2]), z = sqOf(m[4]), g = hitters(b, z, us).length; if (!is(m[1], a, them) || !is(m[3], z, us) || !b.hits(a, z)) return 'no such attack';
    if (!caps(x, z).some(c => wins(x, c) >= 90)) return 'it cannot be won'; if (!m[5]) return ''; if (m[5] === 'nothing guards it') return g ? 'it has a guard' : ''; if (!g) return 'nothing guards it';
    const k = /^is attacked (\w+)(?: times)? and guarded (\w+)(?: times)?$/.exec(m[5]); if (k) return num(k[1]) === power(b, z, them) && num(k[2]) === power(b, z, us) ? '' : 'the wrong count';
    return /worth more/.test(m[5]) ? VAL[b.b[z] & 7] > VAL[b.b[a] & 7] ? '' : 'it is not worth more' : m[5] === 'its guard cannot take back safely' ? '' : 'an unknown reason';
  }
  const hit = men(b, us).filter(s => hitters(b, s, them).length), held = hit.filter(s => hitters(b, s, us).length);
  if (t === `Nothing of ${own}s is attacked.`) return hit.length ? `${hit.map(sqName)} attacked` : '';
  if ((m = new RegExp(`^${Own} ${MAN} is attacked, but only by a pinned piece\\.$`).exec(t))) { const z = sqOf(m[2]); return is(m[1], z, us) && hit.includes(z) && !held.length && !caps(x, z).length ? '' : 'not so'; }
  if ((m = new RegExp(`^${Own} (.+) (is|are) attacked but guarded\\.$`).exec(t))) {
    const [at, kinds, n] = named(m[1]);
    if (n !== held.length || (m[2] === 'is') !== (n === 1)) return `${held.length} are attacked but guarded: ${held.map(sqName)}`; if (!at.every((s, i) => held.includes(s) && is(kinds[i] || kinds[0], s, us))) return 'not that piece';
    const lost = held.find(s => caps(x, s).some(c => { x.make(c); const back = caps(x, s).length; x.unmake(); return !back; }) || caps(x, s).some(c => wins(x, c) >= 90)); return lost === undefined ? '' : `the guard of ${sqName(lost)} can't take back`;
  }
  return 'an unknown sentence';
}
let n = 0, said = {}; const lies = [], lit = [], silent = [];
for (const k of ['free', 'safe', 'hang', 'force', 'plan']) for (const e of JSON.parse(fs.readFileSync(new URL(`../../data/${k}.json`, import.meta.url)))) {
  const b = new Board(e.f); if (e.l) b.play(e.l); n++;
  for (const [hero, own, opp] of [[b.turn, 'your', 'their'], [b.turn ^ 8, 'their', 'your']]) for (const t of facts(b, hero).text.split(/(?<=\.) /)) {
    const why = lie(t, b, own, opp), kind = t.replace(/\b(pawn|knight|bishop|rook|queen)\b/g, 'x').replace(/\b[a-h][1-8]\b/g, 's'); said[kind] = (said[kind] || 0) + 1; if (why) lies.push(`${e.id}: "${t}" ${why}`);
  }
  const { text, hot } = facts(b), safe = /You are in check|They threaten|Their [^.]+ attacks your/.test(text), free = /Their \w+ on \w\d (has no guard|is attacked|is guarded|can be taken)|Their [^.]+ have |Your \w+ on \w\d attacks their/.test(text); // the questions that light up
  if (hot.includes('safe') !== safe || hot.includes('free') !== free) lit.push(`${e.id}: ${hot} | ${text}`);
  if (!free && !/in check|threaten|Their \w+ on \w\d attacks your \w+ on \w\d\.$/.test(text) && caps(b).some(c => wins(b, c) >= 90)) silent.push(`${e.id}: ${text}`);
  if (k === 'plan') { const x = turned(b); if (b.inCheck() || x.legal().some(c => { const v = mCap(c) ? wins(x, c) : 0; x.make(c); const mate = x.inCheck() && !x.legal().length; x.unmake(); return mate || v >= 90; })) lies.push(`${e.id}: the hint for a plan says that nothing of yours can be taken for free`); }
}
check(n > 1500 && Object.keys(said).length > 20 && !Object.keys(said).some(s => /can be won/.test(s)), `${n} positions, ${Object.values(said).reduce((a, z) => a + z)} sentences of ${Object.keys(said).length} kinds`, said);
check(!lies.length, 'every one of them is true on the board', lies.slice(0, 8));
check(!silent.length, 'with nothing bigger on the board, the card names everything of theirs that has too few guards', silent.slice(0, 5));
check(!lit.length, 'Safe? and Free? light up exactly when the words say so', lit.slice(0, 5));
console.log(bad ? `${bad} failed` : 'only what is true gets said'); process.exit(bad ? 1 : 0);
