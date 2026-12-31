// "What if": moves you try on the board while you go through a reviewed game, for either side. Each one is read by the same
// engine and gets its label from the same rules (labels.js) as the moves of the game, and becomes part of a record like the
// one of the game, so explain.js can say what it did in the same words. Nothing here is saved.
import { Board, BLACK, START } from './core.js';
import { fish } from './fish.js';
import { labels } from './labels.js';
import { reader } from './explain.js';
import { DEEP, SURE, plain, loadBook, spot, cut, accepted } from './analysis.js';

const ask = (start, moves, o) => fish.ask(start, moves, o).catch(() => plain(start, moves, o)); // where Stockfish can't run, the app's own engine answers
const worth = l => l.lines[0] ? l.lines[0].score : -(l.over || 0);

export class Try {
  // rec, game: the saved review and its reader. at: the position where the tries leave the game. seen: answers of the engine, kept for the
  // next time. tell(k): move k has its label, or could not get one.
  constructor(rec, game, at, seen, tell) {
    const upTo = o => Object.fromEntries(Object.entries(o || {}).filter(([k]) => k < at));
    this.game = game; this.at = at; this.seen = seen; this.tell = tell; this.start = rec.st || START; this.work = Promise.resolve();
    this.mv = (rec.mv || '').split(' ').slice(0, at); this.cl = [...(rec.cl || '')].slice(0, at); this.sc = (rec.sc || []).slice(0, at + 1); this.bm = game.bm.slice(0, at);
    this.r = { id: rec.id, me: rec.me, st: rec.st, elo: rec.elo, tried: true, bl: upTo(rec.bl), rp: upTo(rec.rp), s2: upTo(rec.s2), tk: upTo(rec.tk) }; this.bind();
  }
  bind() { this.g = reader({ ...this.r, mv: this.mv.join(' '), cl: Array.from(this.mv, (_, k) => this.cl[k] || ' ').join(''), sc: this.sc, bm: Array.from({ length: this.mv.length + 1 }, (_, i) => this.bm[i] || '-').join(' ') }); }
  // Play u in the position after i moves. What was tried after that position before is dropped, unless it is the same move.
  play(i, u) {
    if (this.mv[i] === u) return;
    this.mv.length = i; this.mv.push(u); this.cl.length = Math.min(this.cl.length, i); this.sc.length = Math.min(this.sc.length, i + 1); this.bm.length = Math.min(this.bm.length, i + 1);
    for (const o of [this.r.bl, this.r.rp, this.r.s2, this.r.tk]) for (const k of Object.keys(o)) if (k >= i) delete o[k];
    this.bind(); const line = this.line(i); this.work = this.work.then(() => this.read(i, line)).catch(() => { if (this.line(i) === line) { this.cl[i] = ''; this.tell(i); } }); // one after the other: a label can depend on the one before
  }
  line(k) { return this.mv.slice(0, k + 1).join(' '); }
  // What the engine says about the position after i moves.
  look(i, nodes, who) {
    const mv = this.mv.slice(0, i), key = mv.join(' '), had = this.seen.get(key); if (had && had.nodes >= nodes) return had.says;
    const b = new Board(this.g.fen[i]), says = b.legal().length ? ask(this.start, mv, { nodes, pv: 2, who, fresh: true }).then(l => i === this.at ? this.agree(l) : l) : Promise.resolve({ lines: [], over: b.inCheck() ? 30000 : 0 });
    this.seen.set(key, { nodes, says }); says.catch(() => { if (this.seen.get(key)?.says === says) this.seen.delete(key); }); return says;
  }
  // Where the tries leave the game, the best move is the one the review names. Playing it has to come out as Best.
  agree(l) {
    const u = this.game.bm[this.at]; if (!u || !l.lines[0] || l.lines[0].uci === u) return l; const own = l.lines.find(x => x.uci === u), pv = this.game.line(this.at);
    return { ...l, lines: [{ uci: u, pv: own ? own.pv : pv[0] === u ? pv : [u], score: l.lines[0].score }, ...l.lines.filter(x => x.uci !== u)] };
  }
  // The label of move k, and what its explanation needs: the same steps as analyse() in analysis.js, for one move.
  async read(k, line) {
    const gone = () => this.line(k) !== line; if (gone()) return; const { fen, turn } = this.g, mv = this.mv.slice(0, k + 1), elo = this.r.elo || [0, 0], j = k ? 1 : 0, was = k ? this.cl[k - 1] || ' ' : '', not = new Set();
    const b = new Board(this.start); for (const u of mv) b.play(u); const known = (!k || was === 'K') && (await loadBook()).has(spot(b)); if (gone()) return;
    let x, y, L; const both = async nodes => { [x, y] = await Promise.all([this.look(k, nodes, 0), this.look(k + 1, nodes, 1)]); };
    const label = () => { L = labels({ start: fen[k - j], moves: mv.slice(k - j), look: j ? [null, x, y] : [x, y], elo, book: j ? [false, known] : [known], not, given: was }); return L.cl[j]; };
    await both(DEEP); if (gone()) return; let c = label(), tk = null;
    if (c === '!') { await both(SURE); if (gone()) return; c = label(); }
    if (c === '!') { tk = await accepted(ask, this.start, mv, k, fen[k], L.gifts[j], y.lines[0], elo[turn[k] === BLACK ? 1 : 0]); if (gone()) return; if (tk === null) { not.add(j); c = label(); } }
    const best = x.lines[0], then = y.lines[0], r = this.r; this.cl[k] = c; this.sc[k] = worth(x); this.sc[k + 1] = worth(y); this.bm[k] = best ? best.uci : ''; this.bm[k + 1] = then ? then.uci : '';
    if (then && 'IMSX!RT'.includes(c)) r.rp[k] = cut(then); if (best && 'IMSX'.includes(c)) r.bl[k] = cut(best); if (c === 'R' && x.lines[1]) r.s2[k] = x.lines[1].score; if (tk) r.tk[k] = tk;
    this.bind(); this.tell(k);
  }
}
