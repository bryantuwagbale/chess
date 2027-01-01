// The sprint (js/deal.js): which position comes next, and what counts as right.
import fs from 'node:fs';
const { pick, right, clock } = await import('../../js/deal.js'), { Board } = await import('../../js/core.js');
let bad = 0; const check = (ok, what, got = '') => { if (!ok) bad++; console.log(ok ? '  ok  ' : '  FAIL', what, ok ? '' : JSON.stringify(got)); };
const data = n => JSON.parse(fs.readFileSync(new URL(`../../data/${n}.json`, import.meta.url))), bank = { safe: data('safe'), free: [...data('free'), ...data('hang')], force: data('force'), plan: data('plan') };
const run = (len, good) => { const not = new Set(), out = []; let n = 0; for (let k = 0; k < len; k++) { const r = pick(bank, n, k, not); not.add(r.id); out.push(r); if (good(k)) n++; } return out; }, mean = L => L.reduce((a, r) => a + r.r, 0) / L.length;
let L = run(50, () => true); check(new Set(L.map(r => r.id)).size === 50, 'no position comes twice'); check(mean(L.slice(0, 6)) < 650 && mean(L.slice(20, 26)) > 850 && mean(L.slice(40)) > 1200, 'they start easy and get harder', [0, 20, 40].map(i => mean(L.slice(i, i + 6))));
check(!L.some(r => r.t === 'plan' || (r.sol || '').split(' ').length > 3), 'no plans and no long lines'); check(new Set(L.slice(0, 8).map(r => r.t)).size === 3, 'all three kinds come up', L.slice(0, 8).map(r => r.t));
check(mean(run(20, () => false)) < 620, 'while you miss, they stay easy'); check(run(12, () => true).map(r => r.id).join() !== run(12, () => true).map(r => r.id).join(), 'another sprint brings other ones');
let all = 0, no = []; for (const r of Object.entries(bank).filter(([k]) => k !== 'plan').flatMap(([, x]) => x).filter(r => !r.sol || r.sol.split(' ').length <= 3)) { const b = new Board(r.f); if (r.l) b.play(r.l); all++; const u = r.sol ? r.sol.split(' ') : [r.best]; let got; for (let k = 0; k < u.length; k += 2) { const m = b.find(u[k]); got = m && right(r, b, m, k); if (got !== (k >= u.length - 1 ? 'done' : 'on')) { if (got !== 'done') no.push(r.id); break; } b.make(m); if (u[k + 1]) b.play(u[k + 1]); } }
check(!no.length, `the answer of each of the ${all} positions is right`, no.slice(0, 5));
const r = bank.safe[0], b = new Board(r.f); b.play(r.l); const wrong = b.legal().filter(m => !right(r, b, m, 0)).length; check(wrong > 5, 'and other moves are not', wrong);
check(clock(180e3) === '3:00' && clock(59999) === '1:00' && clock(9100) === '0:10' && clock(-5) === '0:00', 'the clock reads like a clock', [clock(59999), clock(9100)]);
console.log(bad ? `${bad} failed` : 'the sprint is fair'); process.exit(bad ? 1 : 0);
