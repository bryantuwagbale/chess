// What's new (js/news.js): the pages are in order and short, and only what is new to this person comes up. Read as text: the module needs a page.
import fs from 'node:fs';
let bad = 0; const check = (ok, what, got = '') => { if (!ok) bad++; console.log(ok ? '  ok  ' : '  FAIL', what, ok ? '' : JSON.stringify(got)); };
const src = fs.readFileSync(new URL('../../js/news.js', import.meta.url), 'utf8'), app = fs.readFileSync(new URL('../../js/app.js', import.meta.url), 'utf8');
const body = src.slice(src.indexOf('export const NEWS'), src.indexOf('export const news =')).replaceAll('export ', ''), { NEWS, unseen } = new Function(body + '; return { NEWS, unseen };')();
check(NEWS.every((x, i) => x.n === NEWS.length - i), 'the newest is first, and every number comes once', NEWS.map(x => x.n)); check(NEWS.every((x, i) => !i || x.d <= NEWS[i - 1].d), 'the days are in order too');
const long = NEWS.filter(x => x.t.length > 30 || x.x.length > 135 || x.x.split(/[.?!](?:\s|$)/).filter(Boolean).length > 2); check(!long.length, 'each page is two short sentences at most', long.map(x => x.t));
check(NEWS.every(x => app.includes(`${x.go}: '`) || app.includes(`const TABS = {`) && ['train', 'plans', 'play', 'review', 'climb'].includes(x.go)), 'Show me leads somewhere', NEWS.map(x => x.go));
check(!unseen({ user: '' }, 0).length, 'someone who has just started sees none'); check(unseen({ user: 'a' }, 0).length === NEWS.length && unseen({ user: '' }, 9).length === NEWS.length, 'someone who knows the app sees them all the first time');
check(unseen({ user: 'a', news: NEWS.length - 1 }, 9).map(x => x.n).join() === String(NEWS.length) && !unseen({ user: 'a', news: NEWS.length }, 9).length, 'after that, only what was added');
console.log(bad ? `${bad} failed` : 'the news is short and in order'); process.exit(bad ? 1 : 0);
