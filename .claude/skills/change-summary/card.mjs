// The change summary: one picture that fits a phone screen, with the same layout every time.
// Run: node .claude/skills/change-summary/card.mjs card.json change.png
// Ends with 0: made, 1: something is missing or too long, 2: could not run. SKILL.md, next to this file, says what goes in card.json.
import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const APP = fileURLToPath(new URL('../../..', import.meta.url)), WIDTH = 440, HEIGHT = 956;   // one phone screen
const stop = (code, text) => { console.error(text); process.exit(code); }, [, , from, to] = process.argv;
if (!from || !to) stop(1, 'Run: node card.mjs card.json change.png');
const read = (file, as) => { try { return readFileSync(file, as); } catch { stop(1, `This file is missing: ${file}`); } }, json = file => { try { return JSON.parse(read(file, 'utf8')); } catch (e) { stop(1, `${file}: ${e.message}`); } };
const card = json(from), app = json(join(APP, 'manifest.webmanifest'));   // the name and the icon are the ones on the Home Screen
const STATES = { live: ['Live', 'check', 'Close the app and open it again'], waiting: ['Waiting for your OK', 'clock', 'Say "merge" and it goes live'] }, state = STATES[card.state] ?? stop(1, `"state" is ${Object.keys(STATES).join(' or ')}`);

const text = s => String(s).replace(/[&<>"]/g, c => `&#${c.charCodeAt()};`), png = file => `data:image/png;base64,${read(file, 'base64')}`;
const ICONS = { check: 'M3 8.5l3.3 3.3L13 4.8', cross: 'M4 4l8 8M12 4l-8 8', clock: 'M8 4v4.2l2.8 1.7M14.2 8A6.2 6.2 0 1 1 1.8 8a6.2 6.2 0 0 1 12.4 0', ring: 'M13 8A5 5 0 1 1 3 8a5 5 0 0 1 10 0', swap: 'M3 5.5h9M9.5 3L12 5.5 9.5 8M13 11H4M6.5 8.5L4 11l2.5 2.5', arrow: 'M3 8h10M9 4l4 4-4 4' };
const icon = name => `<svg class="${name}" viewBox="0 0 16 16"><path d="${ICONS[name]}"/></svg>`, row = (mark, label, body, kind = '') => `<div class="row ${kind}"><span class="label">${icon(mark)}${label}</span><div>${body}</div></div>`;

// A part of a picture of the phone's screen. crop is [left, top, width, height] in the points of the phone; clock draws in what the iPhone shows at the top.
const part = (file, [x, y, w, h], clock) => {
  const path = resolve(dirname(from), file), wide = read(path).readUInt32BE(16), phone = [3, 2, 1].map(n => wide / n).find(p => p >= 320 && p <= 480) ?? stop(1, `${file} is not a picture of a phone's screen: ${wide} px wide`);
  const top = `<svg viewBox="${x} ${y} ${w} ${h}"><rect x="${phone / 2 - 62}" y="14" width="124" height="37" rx="18.5"/><g fill="#fff"><text x="${phone * .17}" y="39" text-anchor="middle">9:41</text><rect x="${phone * .82}" y="27" width="24" height="12" rx="4"/></g></svg>`;
  return `<div class="part" style="aspect-ratio:${w}/${h}"><img src="${png(path)}" style="width:${phone / w * 100}%;margin:${-y / w * 100}% 0 0 ${-x / w * 100}%">${clock ? top : ''}</div>`;
};
const meter = (n, of) => `<i><u style="width:${n / of * 100}%"></u></i><b>${n} of ${of}</b>`, facts = (mark, label, list, how = text) => list?.length ? row(mark, label, list.map(f => `<p>${how(f)}</p>`).join('')) : '';
const { score, pictures = [], also, renamed, left } = card;

const html = `<!DOCTYPE html><meta charset="utf-8"><style>
*{box-sizing:border-box;margin:0}
body{width:${WIDTH}px;padding:20px;background:#fff;color:#191919;font:500 15px/20px Inter,-apple-system,system-ui,sans-serif}
header{display:flex;align-items:center;gap:12px}
header img{width:44px;height:44px;border-radius:10px}
header b{display:block;font-size:17px}
header span,.label{color:#666;font-size:13px}
.state{display:flex;align-items:center;gap:5px;margin-left:auto;padding:6px 13px 6px 10px;border-radius:99px;font-size:14px;font-weight:700}
.live{background:#dcf5df;color:#006c10}
.waiting{background:#ffefc7;color:#694600}
svg{width:14px;height:14px;fill:none;stroke:currentColor;stroke-width:2.4;stroke-linecap:round;stroke-linejoin:round}
h1{margin:16px 0 14px;font-size:23px;line-height:1.2;letter-spacing:-.015em;text-wrap:balance}
h2{margin:0 0 6px;font-size:16px;font-weight:650}
section{margin-top:16px}
.row{display:grid;grid-template-columns:80px 1fr;gap:8px;align-items:center;margin-top:6px}
.label{display:flex;align-items:center;gap:6px;font-weight:600}
.label svg{color:#257de0}
.label .check{color:#0aac23}
.label .cross{color:#dc3c3d}
.label .ring{color:#9c9c9c}
.meter>div{display:flex;align-items:center;gap:12px}
.meter i{flex:1;height:8px;border-radius:4px;background:#efefef}
.meter u{display:block;height:100%;border-radius:4px;background:#9c9c9c}
.meter b{font-variant-numeric:tabular-nums}
.now i{background:#cce3fd}
.now u{background:#257de0}
.part{position:relative;overflow:hidden;border-radius:10px;background:#efefef}
.part img{display:block}
.part svg{position:absolute;inset:0;width:100%;height:100%;fill:#000;stroke:none;font:600 17px Inter,-apple-system,system-ui,sans-serif}
.facts{padding-top:8px;border-top:1px solid #e4e4e4}
.facts .row{align-items:start}
.facts s{color:#666}
</style><body><header><img src="${png(join(APP, app.icons[0].src))}"><div><b>${text(app.name)}</b><span>${text(card.date)}</span></div><div class="state ${card.state}">${icon(state[1])}${state[0]}</div></header>
<h1>${text(card.title)}</h1>
${score ? `<section><h2>${text(score.what)}</h2>${row('cross', 'Before', meter(score.before, score.of), 'meter')}${row('check', 'Now', meter(score.now, score.of), 'meter now')}</section>` : ''}
${pictures.map(p => `<section><h2>${text(p.text)}</h2>${p.before ? row('cross', 'Before', part(p.before, p.crop, p.clock)) : ''}${row('check', 'Now', part(p.now, p.cropNow ?? p.crop, p.clock))}</section>`).join('')}
<section class="facts">${facts('check', 'Also', also)}${facts('swap', 'Renamed', renamed, ([a, b]) => `<s>${text(a)}</s> → ${text(b)}`)}${facts('ring', 'Not yet', left)}${facts('arrow', 'Next', [state[2]])}</section>`;

let browser; const need = createRequire(import.meta.url);
try { let playwright; try { playwright = need('playwright'); } catch { playwright = need(join(execSync('npm root -g', { encoding: 'utf8' }).trim(), 'playwright')); } browser = await playwright.chromium.launch(); }
catch (e) { stop(2, `This needs Playwright and its Chromium.\n${e.message.split('\n')[0]}`); }
const page = await browser.newPage({ viewport: { width: WIDTH, height: HEIGHT }, deviceScaleFactor: 3 }); await page.setContent(html, { waitUntil: 'load' });
const { height, cut } = await page.evaluate(() => ({ height: Math.ceil(document.body.getBoundingClientRect().height), cut: [...document.querySelectorAll('h1,h2,p,b,.label,.state')].filter(e => e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline').map(e => e.textContent) }));
if (height <= HEIGHT && !cut.length) await page.screenshot({ path: to, clip: { x: 0, y: 0, width: WIDTH, height } }); await browser.close();
if (cut.length) stop(1, `Too long for its line: ${cut.join(', ')}`);
if (height > HEIGHT) stop(1, `Too long by ${height - HEIGHT} px: it has to fit one phone screen. Leave out what the owner can do without.`);
console.log(`${to}: ${WIDTH} x ${height} points. Look at it before you send it.`);
