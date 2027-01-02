// How the replay before a review is paced (js/reel.js).
globalThis.addEventListener ||= () => { }; import fs from 'node:fs';
const src = fs.readFileSync(new URL('../../js/reel.js', import.meta.url), 'utf8'), pick = n => src.match(new RegExp(`export const ${n} = .*`))[0].replace('export ', '').replace(/\/\/.*/, ''); // the screen around it needs a browser
const { reelTime, shown } = new Function(`${pick('reelTime')}\n${pick('shown')}\nreturn { reelTime, shown };`)();
let bad = 0; const check = (ok, what, got = '') => { if (!ok) bad++; console.log(ok ? '  ok  ' : '  FAIL', what, ok ? '' : JSON.stringify(got)); };
check([2, 20, 40, 80, 300].every(n => reelTime(n) <= 2500 && shown(0, n) === 0 && shown(reelTime(n), n) === n && shown(1e6, n) === n), 'every game ends on time, with every move played');
check([40, 80, 120].every(n => shown(800, n) >= n * .44), 'almost half the moves fall into the time an iPhone can tap', [40, 80, 120].map(n => shown(800, n) / n));
check(shown(300, 60) > 60 - shown(reelTime(60) - 300, 60), 'it starts fast and slows down');
console.log(bad ? `${bad} failed` : 'the replay is well paced'); process.exit(bad ? 1 : 0);
