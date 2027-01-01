// A reviewed game in plain words: what each move did, what it cost or won, and a picture from everyday life to go with it.
// Every sentence is read off the board. The picture follows from the same facts, so it always fits what happened.
import { Board, START, BLACK, P, N, R, Q, K, VAL, NAMES, CASTLE, mFrom, mTo, mCap, mPro, mFlag, uci, sqName } from './core.js';
import { threats, whyWinnable, swing, worth, planOf } from './coach.js';
import { narrate, lineTally, unpack } from './line.js';
import { WON, chance, offer, gift } from './labels.js';

const PTS = [0, 1, 3, 3, 5, 9, 0], cap = s => s ? s[0].toUpperCase() + s.slice(1) : s;
const inMoves = s => Math.ceil((30000 - Math.abs(s)) / 2); // moves to checkmate, from a mate score
const moves = n => n === 1 ? 'one move' : n + ' moves';

// A move as it is said out loud, before it is made: "knight takes pawn on e5", "castling", "pawn to e8, a new queen".
// next: the move it is told next to. If both would sound the same, this one says where it comes from: "rook from a1 to d1".
export function told(b, m, next) {
  const twin = next && uci(next) !== uci(m); if (mFlag(m) === CASTLE) return twin && mFlag(next) === CASTLE ? 'castling on the other side' : 'castling';
  const c = mCap(m) & 7, t = sqName(mTo(m)), p = NAMES[b.b[mFrom(m)] & 7] + (twin && mTo(next) === mTo(m) && b.b[mFrom(next)] === b.b[mFrom(m)] && mFrom(next) !== mFrom(m) ? ` from ${sqName(mFrom(m))}` : '');
  return (c ? `${p} takes ${NAMES[c]} on ${t}` : `${p} to ${t}`) + (mPro(m) ? `, a new ${NAMES[mPro(m)]}` : '');
}
// The same, with who did it: "You played knight takes pawn on e5", "They castled".
export function played(b, m, mine) {
  const w = mine ? 'You' : 'They'; if (mFlag(m) === CASTLE) return `${w} castled`; return `${w} played ${told(b, m)}`;
}

// ---- pictures from everyday life, by what happened. A picture has the same shape as the fact: the same thing goes wrong (or right), for the same
// reason, with the same result. If it needs a second thought, it is the wrong one. Either player can have made the move, so never "you" or "your".
// A game walks through each list in order, so nothing repeats until a list runs out.
export const LIKE = {
  mate: ['Like a boxer who drops both hands: one punch ends the fight.', 'Like counting the cash while the robber walks in the back door.', 'Like a goalie who leaves the net empty for one last shot.', 'Like locking the windows and leaving the front door open.', 'Like planning the next round while the knockout punch is coming.'],
  backrank: ['Like building a wall for safety and forgetting to add a gate.', 'Like a car boxed in on all sides: no way out of the spot.', 'Like a room with one door, and the door is blocked.'],
  missmate: ['Like an open goal, and the striker passes the ball back.', 'Like stopping a marathon one step before the line.', 'Like match point with an easy smash, and the racket stays down.', 'Like having bingo and not calling it out.'],
  stale: ['Like boxing someone in so well that the whole game stops.', 'Like leading the whole race and running out of gas at the line.'],
  hand: ['Like the right pass to the wrong player.', 'Like the right job, given to the wrong worker.', 'Like the right idea with the wrong tool.'],
  gift: ['Like stepping into the street without looking both ways.', 'Like setting a sandwich down next to a hungry dog.', 'Like throwing the ball straight to the other team.', 'Like parking right in front of the tow truck.', 'Like walking past the sign that says thin ice.'],
  greedy: [x => `Like paying $${x.paid} for something worth $${x.got}.`, 'Like a mouse that sees the cheese and not the trap.', 'Like swapping a $20 bill for a $5.', 'Like grabbing a cheap deal and missing the fee in the fine print.'],
  ignored: ['Like hearing the smoke alarm and turning up the TV.', 'Like seeing the punch coming and not ducking.', 'Like seeing the fuel light and driving past the gas station.', 'Like noticing the leak and going to bed.', 'Like hearing the ice crack and walking on.', 'Like seeing the rain clouds and leaving the car windows down.'],
  unguarded: ['Like a goalie leaving the net to chase the ball.', 'Like a bodyguard who walks off for a coffee.', 'Like letting go of the ladder while someone is still on it.', 'Like a lifeguard leaving the chair with people still in the water.', 'Like sending the night guard home with the doors unlocked.'],
  opened: ['Like stepping aside and letting the ball hit the person behind.', 'Like lowering the shield and showing what it covered.', 'Like pulling back the curtain in front of a hiding place.', 'Like taking the umbrella away in the middle of a storm.'],
  loose: ['Like leaving a bike outside the store without a lock.', 'Like leaving a package on the porch all weekend.', 'Like leaving a laptop on the table and going for a walk.', 'Like leaving the car running with the door open.', 'Like leaving fries next to a friend who is \u201cnot hungry.\u201d'],
  fork: ['Like two phones ringing at once: one call gets missed.', 'Like two fires and only one bucket.', 'Like two kids running in opposite directions: only one gets caught.', 'Like two pots boiling over and only one free hand.'],
  combo: ['Like the first domino: one small push and the rest follow.', 'Like dodging the first punch and walking into the second.', 'Like a loose thread on a sweater: one pull and it comes apart.', 'Like crossing one lane and forgetting that the road has two.', 'Like checking the first stair and missing the second.'],
  free: ['Like walking past a $20 bill on the sidewalk.', 'Like an empty net, and nobody shoots.', 'Like having a coupon for a free meal and paying full price.', 'Like the last slice of pizza on the table, and nobody takes it.', 'Like leaving a gift under the tree unopened.'],
  outnumbered: ['Like a three-on-one fast break, and nobody shoots.', 'Like having the votes to win and not calling the vote.', 'Like a tug-of-war where the bigger team lets go of the rope.'],
  retake: ['Like paying at the register and leaving without the groceries.', 'Like lending someone $20 and never asking for it back.', 'Like a tennis player who watches the ball go by.'],
  profit: [x => `Like turning down $${x.got} for something worth $${x.paid}.`, 'Like being offered a car for a bike and saying no.', 'Like refusing to swap a $5 bill for a $20.'],
  missed: ['Like a teammate wide open under the basket, and no pass.', 'Like walking past the shortcut without seeing the sign.', 'Like a fish on the hook, and nobody reels it in.', 'Like folding the winning hand in poker.', 'Like a green light, and the car stays put.'],
  slip: ['Like a small detour: still on the way, just slower.', 'Like driving on the highway in second gear.', 'Like treading water while the other swimmer keeps going.', 'Like taking the scenic route in a race.', 'Like an untied shoe: no fall yet, just a risk.'],
  endgame: ['Like keeping the best player on the bench in the final minutes.', 'Like jogging the last lap with energy left to sprint.', 'Like saving energy for after the finish line.'],
  brilliant: ['Like a boxer who takes a jab to land the knockout.', 'Like dropping the bait to catch the bigger fish.', 'Like spending $5 to win $50.'],
  great: ['Like finding the one key on the ring that fits.', 'Like a river with one stone that holds, and that was it.', 'Like catching the glass just before it hits the floor.', 'Like a tightrope with one safe step, and that was it.', 'Like cutting the right wire with one second to go.'],
  tricky: ['Like a bluff in poker: not the best hand, but a hard one to call.', 'Like a curveball: it works if they swing at it.', 'Like a trick question: easy to get wrong, harmless if they know it.'],
  took: ['Like picking a $20 bill up off the sidewalk.', 'Like shooting into an empty net.', 'Like an open layup: simple, and it counts.']
};
// The same for the game as a whole. Together with its sentence it has to fit three lines on the summary.
export const GAME = {
  clock: ['Like knowing the answers and running out of exam time.', 'Like a good essay handed in after the deadline.'],
  left: ['Like folding a hand that could still win.', 'Like leaving the stadium with the score still tied.'],
  seesaw: ['Like two cars passing each other all the way home.', 'Like a tennis match where every set goes the other way.'],
  comeback: ['Like being down 20 at halftime and winning at the buzzer.', 'Like falling at the start and still winning the race.', 'Like getting up off the mat and winning by knockout.'],
  slipped: ['Like a big lead at halftime and a loss at the buzzer.', 'Like a wrong turn at mile 25 of a marathon.'],
  calm: ['Like a road trip with green lights all the way.', 'Like a flight without a single bump.'],
  ahead: ['Like passing the last car and never looking back.', 'Like a runner who pulls away and stays in front.'],
  behind: ['Like dropping the baton and chasing the rest of the race.', 'Like giving up a goal and chasing the game from there.'],
  uphill: ['Like running uphill the whole way.', 'Like rowing against the current from start to finish.'],
  away: ['Like a close race until one bad turn.', 'Like losing your grip on the rope: it goes fast.'],
  even: ['Like an arm wrestle where nobody\u2019s hand touches the table.', 'Like a tug-of-war that ends with the rope in the middle.'],
  chances: ['Like two strikers who both hit the post.', 'Like two open goals and a final score of 0 to 0.']
};
// The one question that would have caught it, as the four questions in Train ask it.
export const ASK = {
  mate: ['safe', 'Before you move, look for their checks.'], ignored: ['safe', 'Ask what their last move attacks before you plan anything.'], gift: ['safe', 'Check what already covers the square you are moving to.'], greedy: ['safe', 'Before you take something, count who takes back.'],
  unguarded: ['safe', 'Ask what the piece you are moving was protecting.'], opened: ['safe', 'Ask what stands behind the piece you are moving.'], loose: ['safe', 'Before you move, look for pieces of yours that nothing guards.'], fork: ['safe', 'Look for squares where one of their pieces could hit two of yours.'], combo: ['safe', 'After you pick a move, look one step further: what check or capture does it give them?'],
  free: ['free', 'Scan for anything of theirs that nothing guards.'], profit: ['free', 'Look for a big piece of theirs that a small piece of yours can take.'], outnumbered: ['free', 'Count attackers and guards on their pieces. More attackers means you can take.'], retake: ['free', 'When they take something, first see if you can take back.'], missmate: ['force', 'Look at every check before anything else.'], missed: ['force', 'Try every check and capture before you settle on a quiet move.'], stale: ['force', 'When you are winning, make sure their king can still move, or is in check.'],
  hand: ['force', 'When two pieces can take, compare both before you choose.'], slip: ['plan', 'Give every quiet move a job.'], endgame: ['plan', 'When few pieces are left, bring the king out and push your passed pawns.']
}; ASK.backrank = ASK.mate;

export const HARM = ['mate', 'backrank', 'gift', 'greedy', 'ignored', 'unguarded', 'opened', 'loose', 'fork', 'combo']; // the move gave the other side something, instead of passing up a chance
const between = (a, z, s) => { const df = (z & 7) - (a & 7), dr = (z >> 4) - (a >> 4); if (df && dr && Math.abs(df) !== Math.abs(dr)) return false; const st = Math.sign(df) + 16 * Math.sign(dr); for (let q = a + st; q !== z; q += st) if (q === s) return true; return false; };
function passed(b, s) { // no enemy pawn in front of it or beside its path
  const us = b.b[s] & 8, f = s & 7; for (let r = (s >> 4) + (us ? -1 : 1); r > 0 && r < 7; r += us ? -1 : 1) for (const x of [f - 1, f, f + 1]) if (x >= 0 && x < 8 && b.b[(r << 4) | x] === ((us ^ 8) | P)) return false; return true;
}
const few = b => { let v = 0; for (let s = 0; s < 120; s++) { if (s & 0x88) { s += 7; continue; } const t = b.b[s] & 7; if (t > P && t < K) v += PTS[t]; } return v <= 26; };

// What went wrong with a move, and the pieces it is about. x: { k (label), best, line (best line), reply (what follows the move), was, now (scores for the side that moved) }
export function fault(b, m, x) {
  const us = b.turn, f = mFrom(m), t = mTo(m), p = b.b[f] & 7, c = mCap(m) & 7, bm = x.best ? b.find(x.best) : 0;
  b.make(m); const stuck = !b.legal().length && !b.inCheck(); b.unmake(); if (stuck) return { kind: 'stale', bm };
  if (x.was > WON && x.now < WON) return { kind: 'missmate', n: inMoves(x.was), bm };
  if (x.now < -WON) { const back = backRank(b, m, x.reply); b.make(m); const r = x.reply[0] ? b.find(x.reply[0]) : 0, say = r ? told(b, r) : ''; b.unmake(); return { kind: back ? 'backrank' : 'mate', n: inMoves(x.now), say, bm }; }
  const thr = threats(b, 90), own = swing(b, [uci(m), ...x.reply]);
  if (bm && c && mCap(bm) && mTo(bm) === t && f !== mFrom(bm)) return { kind: 'hand', by: b.b[mFrom(bm)] & 7, bm }; // the right capture with the wrong piece
  const missed = () => {
    if (!bm) return null; const g = mCap(bm) ? b.see(bm) : 0, z = mTo(bm), v = b.b[z] & 7, a = b.b[mFrom(bm)] & 7, win = swing(b, x.line.length ? x.line : [x.best]);
    if (g >= 90 && win - own >= 90) return b.attackers(z, us ^ 8).length ? { kind: VAL[v] > VAL[a] + 50 ? 'profit' : 'outnumbered', a: mFrom(bm), z, v, by: a, paid: PTS[a], got: PTS[v], bm } : { kind: 'free', a: mFrom(bm), z, v, by: a, bm };
    if (win - own >= 180 || (win - own >= 90 && win >= 90)) { const T = lineTally(b.fen(), x.line, us); return { kind: 'missed', won: T.won || worth(win), bm }; }
    b.make(bm); const chk = b.inCheck(); b.unmake(); return (chk || mCap(bm)) && x.was >= 150 ? { kind: 'missed', won: '', bm } : null;
  };
  const harm = () => {
    b.make(m);
    try {
      const r = x.reply[0] ? b.find(x.reply[0]) : 0; if (!r) return null; const net = swing(b, x.reply), v = mCap(r) & 7, a = mFrom(r), z = mTo(r), g = v ? b.see(r) : 0, by = b.b[a] & 7, say = told(b, r);
      if (net < 90) return null; const q = { a, z, v, by, say, bm, why: v ? whyWinnable(b, a, z) : '', guards: v ? b.attackers(z, us).length : 0 };
      if (v && g >= 90) {
        if (z === t) return c && VAL[p] > VAL[c] + 50 ? { ...q, kind: 'greedy', c, paid: PTS[p], got: PTS[c] } : { ...q, kind: 'gift' };
        if (thr.some(y => y.to === z)) return { ...q, kind: 'ignored' };
        if ((b.b[a] & 7) !== N && between(a, z, f)) return { ...q, kind: 'opened' };
        b.unmake(); const held = b.hits(f, z); b.make(m); return { ...q, kind: held ? 'unguarded' : 'loose' };
      }
      b.make(r); const hit = []; for (let s = 0; s < 120; s++) { if (s & 0x88) { s += 7; continue; } const o = b.b[s]; if (o && (o & 8) === us && b.hits(z, s)) { const w = o & 7; if (w === K || VAL[w] > VAL[b.b[z] & 7] + 50 || (w > P && !b.attackers(s, us).length)) hit.push(w); } } b.unmake();
      if (hit.length > 1) return { ...q, kind: 'fork', hit: hit.sort((y, w) => (w === K) - (y === K) || VAL[w] - VAL[y]).slice(0, 2) };
      return { ...q, kind: 'combo', cost: worth(net) };
    } finally { b.unmake(); }
  };
  const seen = x.k === 'S' ? missed() || harm() : harm() || missed(); if (seen) return seen;
  const bp = bm ? b.b[mFrom(bm)] & 7 : 0;
  if (few(b) && bm && mFlag(bm) !== CASTLE && (bp === K || (bp === P && passed(b, mFrom(bm))))) return { kind: 'endgame', bm, push: bp === P };
  return { kind: 'slip', bm };
}
// Is the checkmate at the end of the reply line on the back row, with the king stuck behind its own pieces?
function backRank(b, m, reply) {
  const us = b.turn, done = [m]; b.make(m); for (const u of reply) { const r = b.find(u); if (!r) break; b.make(r); done.push(r); }
  let yes = false; const k = b.kg[us >> 3];
  if (b.inCheck() && !b.legal().length && (k >> 4) === (us ? 7 : 0)) { const last = mTo(done[done.length - 1]), up = us ? -16 : 16, wall = [k + up - 1, k + up, k + up + 1].filter(s => !(s & 0x88)); yes = (last >> 4) === (k >> 4) && [R, Q].includes(b.b[last] & 7) && wall.some(s => (b.b[s] & 8) === us && b.b[s]) && wall.filter(s => b.b[s] && (b.b[s] & 8) === us).length >= wall.length - 1; }
  while (done.length) { b.unmake(); done.pop(); } return yes;
}

// One line for a list, after "You" or "They": "missed a free knight".
function brief(q, b, m) {
  const p = NAMES[b.b[mFrom(m)] & 7], v = NAMES[q.v] || '';
  switch (q.kind) {
    case 'mate': return q.n === 1 ? 'let in checkmate in one move' : 'let in a forced checkmate';
    case 'backrank': return 'let in checkmate on the back row';
    case 'missmate': return `missed checkmate in ${moves(q.n)}`;
    case 'stale': return 'turned a win into stalemate';
    case 'gift': return `put the ${v} where it can be taken`;
    case 'hand': return 'took with the wrong piece';
    case 'greedy': return `took a guarded ${NAMES[q.c]} with the ${p}`;
    case 'ignored': return `left the ${v} under attack`;
    case 'unguarded': return `stopped guarding the ${v}`;
    case 'opened': return `opened a line to the ${v}`;
    case 'loose': return `left the ${v} on ${sqName(q.z)} loose`;
    case 'fork': return 'walked into a double attack';
    case 'combo': return / new /.test(q.say) ? 'let a pawn become a new piece' : `let them win ${q.cost || 'material'}`;
    case 'free': return `missed a free ${v}`;
    case 'profit': case 'outnumbered': return `missed a chance to win a ${v}`;
    case 'retake': return `did not take back on ${sqName(q.z)}`;
    case 'missed': return q.won ? `missed a way to win ${q.won}` : 'missed a strong move';
    case 'endgame': return q.push ? 'did not push the passed pawn' : 'left the king out of the game';
    default: return 'played a slow move';
  }
}

// The facts in a sentence or two. mine: the player reading this made the move.
function because(q, b, m, mine, deed) {
  const w = mine ? { own: 'your', Own: 'Your', opp: 'their', Opp: 'Their', who: 'you', Who: 'You', Foe: 'They', foes: 'them' } : { own: 'their', Own: 'Their', opp: 'your', Opp: 'Your', who: 'they', Who: 'They', Foe: 'You', foes: 'you' };
  const p = NAMES[b.b[mFrom(m)] & 7], v = NAMES[q.v], a = NAMES[q.by], better = q.bm ? told(b, q.bm, m) : '';
  const worthMore = `Even if ${w.who} take back, a ${v} is worth more than a ${a}.`;
  switch (q.kind) {
    case 'mate': case 'backrank': return (q.n === 1 ? `This lets ${w.foes} checkmate right away${q.say ? `: ${q.say}` : ''}.` : `This lets ${w.foes} force checkmate in ${moves(q.n)}${q.say ? `, starting with ${q.say}` : ''}.`) + (q.kind === 'backrank' ? ` ${w.Own} king is stuck behind its own pieces.` : '');
    case 'missmate': return q.n === 1 ? `${w.Who} had checkmate on the spot: ${better}.` : `${w.Who} had a forced checkmate in ${moves(q.n)}, starting with ${better}.`;
    case 'stale': return `${w.Opp} king had no move left and was not in check. That is stalemate, and it counts as a draw.`;
    case 'gift': { const s = `${w.Opp} ${a} on ${sqName(q.a)} can take ${w.own} ${v} on ${sqName(q.z)}`; return !q.guards ? `${s}, and nothing guards it.` : VAL[q.v] > VAL[q.by] + 50 ? `${s}. ${worthMore}` : `${s}: ${q.why}.`; }
    case 'greedy': return `${w.Own} ${p} took a ${NAMES[q.c]} that was guarded. ${w.Foe} take back, and a ${p} is worth more than a ${NAMES[q.c]}.`;
    case 'ignored': return `${w.Opp} ${a} on ${sqName(q.a)} was already attacking ${w.own} ${v} on ${sqName(q.z)}. This move left it there.`;
    case 'unguarded': return `${w.Own} ${p} was guarding ${w.own} ${v} on ${sqName(q.z)}. With the ${p} gone, ${w.opp} ${a} can take it.`;
    case 'opened': return `Moving the ${p} opened a line: ${w.opp} ${a} on ${sqName(q.a)} can now take ${w.own} ${v} on ${sqName(q.z)}.`;
    case 'loose': return `Now ${w.opp} ${a} on ${sqName(q.a)} can take ${w.own} ${v} on ${sqName(q.z)}${q.guards ? '' : ', and nothing guards it'}.`;
    case 'fork': { const [x, y] = q.hit, two = x === y ? `two ${NAMES[x]}s` : `${NAMES[x]} and ${NAMES[y]}`; return `The answer ${q.say} attacks ${w.own} ${two} at once. ${x === K ? `The king has to get out first, so the ${NAMES[y]} is lost.` : `${w.Who} can save only one.`}`; }
    case 'combo': return / new /.test(q.say) ? `${w.Foe} can answer ${q.say}.` : `${w.Foe} can answer ${q.say} and win ${q.cost || 'material'} a few moves later.`;
    case 'free': return `${w.Opp} ${v} on ${sqName(q.z)} was free: nothing guarded it. ${w.Own} ${a} could have taken it.`;
    case 'profit': return `${w.Own} ${a} could have taken ${w.opp} ${v} on ${sqName(q.z)}. Even if ${mine ? 'they' : 'you'} take back, a ${v} is worth more than a ${a}.`;
    case 'outnumbered': return `${w.Own} ${a} could have taken ${w.opp} ${v} on ${sqName(q.z)}. It had more attackers than guards.`;
    case 'retake': return `${w.Foe} had just taken ${w.own} ${NAMES[q.lost]} on ${sqName(q.z)}. ${w.Own} ${a} could have taken back.`;
    case 'missed': return q.won ? `${cap(better)} would have won ${q.won}.` : `${cap(better)} was a strong move here.${deed ? ' ' + deed : ''}`;
    case 'hand': return `Right idea, wrong piece: taking with the ${a === p ? 'other ' : ''}${a} was better.`;
    case 'endgame': return q.push ? `${w.Own} pawn has a clear road to the last row. Pushing it was the plan: ${better}.` : `With few pieces left, the king is a strong piece too. ${cap(better)} brings it into the game.`;
    default: {
      if (!better) return 'Nothing is lost on the spot, but the position got a little worse.';
      return `Nothing is lost on the spot, but ${better} does more.${mine && deed ? ' ' + deed : ''}`;
    }
  }
}
// What happens when a sacrifice is accepted. take: { s: the score for the side that offered it, won: what that side wins back, l: the line }, then: how that side goes on
function payoff(q, b, m, mine) {
  const w = mine ? { Who: 'You', who: 'you', foe: 'they' } : { Who: 'They', who: 'they', foe: 'you' }, T = q.take;
  const what = NAMES[q.v], put = q.z === mTo(m) ? `${w.Who} put the ${what} where it can be taken, on purpose.` : `${w.Who} let the ${what} on ${sqName(q.z)} go, on purpose.`;
  if (!T) return put; if (T.s > WON) return `${put} If ${w.foe} take it, checkmate follows in ${moves(inMoves(T.s))}.`;
  const c = mCap(m) & 7; if (T.won) return `${put} If ${w.foe} take it, ${w.who} win ${T.won} ${c > P ? `on top of the ${NAMES[c]} ${w.who} just took` : 'in return'}.`;
  const e = chance(T.s), so = e >= .7 ? `${w.who} are winning` : e >= .56 ? `${w.who} are better` : 'the game stays even';
  return `${put} ${q.then ? `If ${w.foe} take it, ${q.then} follows, and ${so}.` : `Even if ${w.foe} take it, ${so}.`}`;
}
// What a quiet move is for, as js/coach.js says it to the player who makes it, said from the other side of the board.
const SIDE = { Your: 'Their', your: 'their', Their: 'Your', their: 'your', theirs: 'yours', You: 'They', you: 'they', they: 'you', them: 'you' };
export const turned = s => s.replace(/costs you|they protect each other|\b(Your|your|Their|their|theirs|You|you|they|them)\b/g, (a, w) => w ? SIDE[w] : a.replace(' you', ' them'));

// A quiet move by a piece that now stands against one of the same worth: naming it says more than counting squares.
function faces(b, m, mine) {
  const p = b.b[mFrom(m)] & 7, t = mTo(m), them = b.turn ^ 8; if (mCap(m) || p === P || p === K) return '';
  b.make(m); let at = -1; for (let s = 0; s < 120; s++) { if (s & 0x88) { s += 7; continue; } const o = b.b[s] & 7; if (o > P && o < K && (b.b[s] & 8) === them && Math.abs(VAL[o] - VAL[p]) <= 50 && b.hits(t, s) && (at < 0 || VAL[o] > VAL[b.b[at] & 7])) at = s; }
  const v = at < 0 ? '' : NAMES[b.b[at] & 7]; b.unmake(); return v && `It attacks ${mine ? 'their' : 'your'} ${v} on ${sqName(at)}, so a trade is possible.`;
}

// ---- a whole game
// Everything the screens say about a reviewed game, worked out from its saved record:
// at(k) = { k, kind, short, why, like } for move k, and story() for the game as a whole.
export function reader(rec) {
  const me = rec.me === 'b' ? BLACK : 0, b = new Board(rec.st || START), fen = [b.fen()], mo = [], turn = [b.turn], full = [b.full];
  for (const u of (rec.mv || '').split(' ').filter(Boolean)) { const m = b.find(u); if (!m) break; mo.push(m); b.make(m); fen.push(b.fen()); turn.push(b.turn); full.push(b.full); }
  const n = mo.length, sc = rec.sc || [], cl = rec.cl || '', bm = (rec.bm || '').split(' ').map((x, i) => x === '-' || x === '=' ? (x === '=' && mo[i] ? uci(mo[i]) : '') : x), cut = (o, k) => unpack((o || {})[k]);
  const elo = rec.elo || [0, 0], score = (i, side) => { const s = sc[i] ?? 0; return turn[i] === side ? s : -s; }, mine = k => turn[k] === me;
  const seed = [...String(rec.id || rec.mv || '')].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7), said = new Array(n).fill(null);
  const input = k => ({ k: cl[k], best: bm[k], line: cut(rec.bl, k), reply: cut(rec.rp, k), was: score(k, turn[k]), now: score(k + 1, turn[k]) });

  // How the captures on one square add up, for the side that made move k.
  const trade = k => { let net = 0; const t = mTo(mo[k]); for (let j = k; j >= 0 && mCap(mo[j]) && mTo(mo[j]) === t; j--) net += (turn[j] === turn[k] ? 1 : -1) * VAL[mCap(mo[j]) & 7]; const up = mine(k) ? 'your' : 'their', dn = mine(k) ? 'their' : 'your'; return Math.abs(net) <= 50 ? 'An even trade.' : `The trade comes out in ${net > 0 ? up : dn} favor.`; };

  function look(k) {
    const x = new Board(fen[k]), m = mo[k], c = cl[k] || 'G', you = mine(k), last = k ? mo[k - 1] : 0, w = you ? 'You' : 'They';
    const deed = (y = m) => { // what a move does, in the words Train uses
      let t = ''; try { t = narrate(x, y, me, last, { start: 0, after: 0, end: 0, last: false }).text; } catch { return ''; }
      const j = planOf(x, y), quiet = j && (t === j.why || t.startsWith('Their idea: ')); return !quiet ? t : ['nudge', 'upgrade', 'develop'].includes(j.k) && faces(x, y, you) || (you ? j.why : turned(j.why));
    };
    x.make(m); const over = !x.legal().length, mate = over && x.inCheck(); x.unmake();
    if (mate) return { kind: 'won', short: 'gave checkmate', why: `Checkmate. ${you ? 'Their' : 'Your'} king is attacked and has nowhere to go.` };
    if ('IMSX'.includes(c)) { const q = fault(x, m, input(k)); if (['free', 'profit', 'outnumbered'].includes(q.kind) && last && mCap(last) && mTo(last) === q.z) Object.assign(q, { kind: 'retake', lost: mCap(last) & 7 }); return { kind: q.kind, q, short: brief(q, x, m), why: because(q, x, m, you, q.bm ? deed(q.bm) : ''), better: instead(k, x, m, q) }; }
    if (c === '!') {
      const take = (rec.tk || {})[k], line = take ? unpack(take.l) : [], s = gift(x, m, k ? new Board(fen[k - 1]) : null, elo[turn[k] >> 3]) || offer(x, m); x.make(m);
      const t = line[0] ? x.find(line[0]) : 0, z = t ? mTo(t) : s.at >= 0 ? s.at : mTo(m), v = x.b[z] & 7; let then = ''; if (t) { x.make(t); const y = line[1] ? x.find(line[1]) : 0; if (y) then = told(x, y); x.unmake(); } x.unmake();
      return { kind: 'brilliant', short: `offered a ${NAMES[v]}, and it worked`, why: payoff({ z, v, take, then }, x, m, you) };
    }
    if (c === 'R') {
      const z = (rec.s2 || {})[k], pct = cp => Math.round(100 * chance(cp)) + '%', d = deed();
      return { kind: 'great', short: 'found the only good move', why: `The only good move.${d && d.length <= 90 ? ' ' + d : ''}${z == null ? '' : ` Any other move drops ${you ? 'your' : 'their'} winning chances from ${pct(input(k).was)} to ${pct(z)}.`}` };
    }
    if (c === 'T') { x.make(m); const r = bm[k + 1] ? x.find(bm[k + 1]) : 0, t = r ? told(x, r) : ''; x.unmake(); return { kind: 'tricky', short: 'set a hard problem', why: `Not the best move, but a hard one to answer.${t ? ` Only ${t} holds.` : ''}` }; }
    const better = c === 'G' && bm[k] && bm[k] !== uci(m) ? x.find(bm[k]) : 0, d = deed();
    const free = (mCap(m) & 7) >= N && !x.attackers(mTo(m), turn[k] ^ 8).length && !(last && mCap(last) && mTo(last) === mTo(m));
    if (c === 'K') return { kind: '', short: '', why: cl[k + 1] === 'K' || rec.tried ? 'A standard opening move.' : `The last standard opening move.${rec.open ? ` This is the ${rec.open.replace(/^the /i, '')}.` : ''}` };
    const back = last && mCap(m) && mCap(last) && mTo(last) === mTo(m) ? `${w} take back. ${trade(k)}` : '';
    const base = { F: 'The only legal move.', B: 'The engine\u2019s first choice.', E: 'Nearly as good as the best move.', G: 'A fine move.' }[c] || '';
    return { kind: free ? 'took' : '', short: free ? `took a free ${NAMES[mCap(m) & 7]}` : '', why: [d || back || base, better ? `${cap(told(x, better, m))} was a little better.` : ''].filter(Boolean).join(' ') };
  }
  // For your own slip: the better move, unless the sentence already names it. For a slip of theirs: whether you used it.
  function instead(k, x, m, q) {
    if (!HARM.includes(q.kind)) return ''; if (mine(k)) return q.bm ? `Better: ${told(x, q.bm, m)}.` : '';
    if (!bm[k + 1] || k + 1 >= n) return ''; return uci(mo[k + 1]) === bm[k + 1] || !'MSX'.includes(cl[k + 1]) ? 'You took the chance.' : 'You let it go.';
  }
  const at = k => said[k] || (said[k] = look(k));
  // Pictures are handed out in the order of the game: each list starts at a place that depends on the game, then moves on by one.
  const pics = {}; { const used = {}; for (let k = 0; k < n; k++) { if (!'IMSX!RTBE'.includes(cl[k])) continue; const s = at(k), L = LIKE[s.kind]; if (!L) continue; const i = used[s.kind] = (used[s.kind] ?? seed % L.length - 1) + 1, t = L[i % L.length]; pics[k] = typeof t === 'function' ? t(s.q) : t; } }

  // The game as a whole, from your side: one honest sentence, a picture, and what you did with the chances they gave you.
  function story() {
    const win = []; for (let i = 0; i <= n; i++) win.push(chance(score(i, me))); const num = i => full[Math.max(0, i - 1)], res = rec.res;
    let lead = 0, swaps = 0, since = 0; win.forEach((v, i) => { const s = v >= .7 ? 1 : v <= .3 ? -1 : 0; if (s && s !== lead) { if (lead) swaps++; lead = s; since = i; } });
    const hi = Math.max(...win), lo = Math.min(...win), atHi = win.lastIndexOf(hi), atLo = win.lastIndexOf(lo), end = win[n] ?? .5, won = res === 'w', lost = res === 'l' || res === 't' || res === 'a';
    let t, pic = '';
    if (n < 6) t = 'This game was over before it started.';
    else if (res === '?') t = end >= .7 ? 'You were ahead when this game stopped.' : end <= .3 ? 'You were behind when this game stopped.' : 'This game was still even when it stopped.';
    else if (res === 't' && end >= .45) { t = end >= .7 ? 'You were winning when your clock ran out.' : 'You were fine on the board, but your clock ran out.'; pic = 'clock'; }
    else if (res === 'a' && end >= .45) { t = 'You left a game that was not lost.'; pic = 'left'; }
    else if (swaps >= 4) { t = `The lead changed hands ${swaps} times, and ${won ? 'you had it last' : lost ? 'they had it last' : 'nobody kept it'}.`; pic = 'seesaw'; }
    else if (won && lo <= .15) { t = `You were losing badly at move ${num(atLo)} and still won.`; pic = 'comeback'; }
    else if (lost && hi >= .85) { t = `You were winning at move ${num(atHi)}, and then it slipped away.`; pic = 'slipped'; }
    else if (won && lo >= .4) { t = 'You were never in trouble in this game.'; pic = 'calm'; }
    else if (won) { t = `You took the lead for good at move ${num(since)}.`; pic = 'ahead'; }
    else if (lost && hi <= .6) { t = lead < 0 ? `You were behind from move ${num(since)} on.` : 'You never got ahead in this game.'; pic = lead < 0 ? 'behind' : 'uphill'; }
    else if (lost) { t = `The game got away from you at move ${num(since)}.`; pic = 'away'; }
    else { t = swaps ? 'You both had chances, and nobody took the last one.' : 'An even fight to the end.'; pic = swaps ? 'chances' : 'even'; }
    const like = pic ? GAME[pic][seed % GAME[pic].length] : '';
    let gave = 0, took = 0; for (let k = 0; k + 1 < n; k++) if (!mine(k) && ('MX'.includes(cl[k]) || (cl[k] === 'I' && cl[k + 1] === 'S'))) { gave++; if (!'MSX'.includes(cl[k + 1])) took++; }
    const chances = !gave ? '' : gave === 1 ? `They gave you one real chance, and you ${took ? 'took it' : 'missed it'}.` : `They gave you ${gave} chances. You took ${took === gave ? 'all of them' : took || 'none'}.`;
    return { text: t, like, chances, gave, took };
  }
  // Winning chances given away by move k, from the scores.
  const cost = k => 'KF'.includes(cl[k]) ? 0 : Math.max(0, chance(score(k, turn[k])) - chance(score(k + 1, turn[k])));
  // The moves that decided the game, in order: what cost the most on either side, and anything special.
  function key(max = 6) {
    const c = []; for (let k = 0; k < n; k++) if ('MSX!RT'.includes(cl[k])) c.push([k, 'MSX'.includes(cl[k]) ? cost(k) + (mine(k) ? .05 : 0) : cl[k] === '!' ? 2 : cl[k] === 'R' ? (mine(k) ? .3 : .15) : .2]);
    return c.sort((a, z) => z[1] - a[1]).slice(0, max).map(x => x[0]).sort((a, z) => a - z);
  }
  // The habit that cost you the most: { kind, ask, q (one of the four questions), moves: [k…] }
  function lesson() {
    const by = {}; for (let k = 0; k < n; k++) if (mine(k) && 'MSX'.includes(cl[k])) { const a = ASK[at(k).kind]; if (!a) continue; const o = by[a[1]] || (by[a[1]] = { q: a[0], ask: a[1], cost: 0, moves: [] }); o.cost += cost(k); o.moves.push(k); }
    return Object.values(by).sort((a, z) => z.cost - a.cost)[0] || null;
  }
  return { n, me, fen, turn, full, mo, cl, bm, mine, elo, score, at, like: k => pics[k] || '', story, key, lesson, cost, line: k => cut(rec.bl, k), reply: k => cut(rec.rp, k), taken: k => unpack(((rec.tk || {})[k] || {}).l) };
}
