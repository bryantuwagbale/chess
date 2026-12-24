// Every explanation the app can show for a correct answer: totals, contradictions, length, loose ends.
// Hard problems must be zero. Two softer flags are known judgment calls in the data; they may not grow.
import fs from 'node:fs';
import { Board, BLACK, mCap, mPro } from '../../js/core.js';
import { gains } from '../../js/coach.js';
import { buildSteps, withTail, lineTally, points } from '../../js/line.js';
const sets = ['free', 'safe', 'hang', 'force', 'plan'], issues = {}, add = (k, id, msg) => (issues[k] ||= []).push(id + ': ' + msg);
let n = 0, steps = 0, longest = 0;
for (const k of sets) for (const e of JSON.parse(fs.readFileSync(new URL(`../../data/${k}.json`, import.meta.url)))) {
  n++; const b = new Board(e.f); if (e.l) b.play(e.l); const pos = b.fen(), hero = b.turn;
  const line = e.sol ? withTail(pos, e.sol.split(' '), e.tl || '') : k === 'plan' ? [e.best] : (e.hl || e.ln || e.best).split(' ');
  const S = buildSteps(pos, line, hero); steps += S.steps.length;
  if (S.line !== line.length) add('line does not play', e.id, `${S.line}/${line.length} moves legal`);
  const end = S.steps[S.steps.length - 1], promo = line.some(u => u.length === 5);
  if (!end.mate && !promo && S.sum.text && S.sum.net !== end.mat - S.steps[0].mat) add('total disagrees with count', e.id, `"${S.sum.text}" net ${S.sum.net} vs count ${end.mat - S.steps[0].mat}`);
  if (!end.mate && !promo && !S.sum.text && end.mat !== S.steps[0].mat) add('material changed but no total', e.id, `${S.steps[0].mat} -> ${end.mat}`);
  for (const [i, s] of S.steps.entries()) { const len = (s.text || '').length; longest = Math.max(longest, len); if (len > 190) add('long note', e.id, `step ${i}: ${len} chars`); if (!s.head) add('missing move text', e.id, `step ${i}`); if (/ back on /.test(s.head) && i > 1 && !mCap(new Board(S.steps[i - 2].fen).find(line[i - 2]) || 0)) add('back without a capture before', e.id, s.head); }
  const fin = new Board(end.fen); if (!end.mate && fin.turn !== hero) { const g = gains(fin, 200)[0]; if (g) add('line stops with a piece hanging for them to take', e.id, `${k} ${line.join(' ')}`); }
  if (e.hl) { const t = lineTally(pos, e.hl.split(' '), hero); if (t.net < 0) add('hit line loses material', e.id, t.text); }
  if (k === 'free' && !e.sol && S.sum.net <= 0 && !end.mate) add('free piece, but the total shows no gain', e.id, `${e.hl ? 'hit line' : 'best line'}: "${S.sum.text || '(none)'}" ${line.join(' ')}`);
  if (k === 'safe' && S.sum.net < 0 && !end.mate) add('safe answer, but the total shows a loss', e.id, `${e.hl ? 'hit line' : 'best line'}: "${S.sum.text}"`);
}
console.log(n, 'positions,', steps, 'steps, longest note', longest, 'chars');
const SOFT = { 'free piece, but the total shows no gain': 3, 'safe answer, but the total shows a loss': 34 }; // accepted as of Dec 2026
let bad = 0;
for (const [k, v] of Object.entries(issues)) {
  const cap = SOFT[k], fail = cap === undefined || v.length > cap; if (fail) bad++;
  console.log(`${fail ? '  FAIL' : '  ok  '} ${k}: ${v.length}${cap === undefined ? '' : ` (accepted up to ${cap})`}`); if (fail) v.slice(0, 6).forEach(x => console.log('       ', x));
}
console.log(bad ? `${bad} kinds of problem` : 'every explanation checks out'); process.exit(bad ? 1 : 0);
