// Feel: sound, touch feedback and celebrations, the parts that make the board feel like a real thing in your hand.
// Sounds are made here with Web Audio (nothing to download). They mix with your music and follow the silent switch.
// Touch feedback: each kind of move has its own feel (PAT). Android vibrates the pattern. On iPhone, Safari plays its
// system tap only when a finger lands on a switch control, so tappable things carry an invisible one (tactile()):
// taps buzz, drags don't. The rest of a pattern is tried as extra taps in the moment after a real tap, which only
// some iOS versions allow.
import { store } from './store.js';
import { calm, EASE } from './motion.js';

const on = k => store.S.prefs[k] !== false; // 'sound' and 'haptics' start on
const IOS_TAP = typeof HTMLInputElement !== 'undefined' && 'switch' in HTMLInputElement.prototype && navigator.maxTouchPoints > 1;
const VIB = typeof navigator.vibrate === 'function';
export const canBuzz = IOS_TAP || VIB;

// ---- sound
let ac = null, bus = null, nb = null, lastKnock = 0;
function audio() {
  if (ac) return ac; const A = window.AudioContext || window.webkitAudioContext; if (!A) return null;
  try { if (navigator.audioSession) navigator.audioSession.type = 'ambient'; } catch { } // play along with music; obey the silent switch
  try { ac = new A({ latencyHint: 'interactive' }); } catch { return null; }
  const comp = ac.createDynamicsCompressor(); comp.threshold.value = -16; comp.knee.value = 12; comp.ratio.value = 5; comp.attack.value = .002; comp.release.value = .12;
  bus = ac.createGain(); bus.gain.value = .85; bus.connect(comp).connect(ac.destination);
  nb = ac.createBuffer(1, ac.sampleRate * .4 | 0, ac.sampleRate); const d = nb.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return ac;
}
const unlock = () => { if (!on('sound')) return; const a = audio(); if (a && a.state !== 'running') a.resume().catch(() => { }); }; // iOS starts audio only from a tap
for (const t of ['pointerup', 'touchend', 'keydown', 'click']) addEventListener(t, unlock, { capture: true, passive: true });

const env = (g, t, peak, a, d) => { g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(.0001, t + a + d); };
// A wooden knock: a filtered click over a short low thump. Each one varies a little, like real pieces.
function knock(t, { f = 1800, q = 4, body = 170, gain = .5, d = .07 } = {}) {
  if (t - lastKnock < .028) gain *= .45; lastKnock = t; // fast scrubbing: quieter, not a machine gun
  f *= .96 + Math.random() * .08;
  const s = ac.createBufferSource(), bp = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = nb; bp.type = 'bandpass'; bp.frequency.value = f; bp.Q.value = q;
  env(g, t, gain, .0015, d * .6); s.connect(bp).connect(g).connect(bus); s.start(t, Math.random() * .3); s.stop(t + d + .03);
  if (!body) return;
  const o = ac.createOscillator(), g2 = ac.createGain(); o.type = 'sine'; o.frequency.setValueAtTime(body * 1.5, t); o.frequency.exponentialRampToValueAtTime(body, t + .025);
  env(g2, t, gain * .8, .002, d); o.connect(g2).connect(bus); o.start(t); o.stop(t + d + .03);
}
// A soft mallet note: harmonic partials with a touch of shimmer.
function bell(t, f, { gain = .15, d = .8, type = 'sine', out = bus } = {}) {
  for (const [r, a, k] of [[1, 1, 1], [2, .26, .5], [3.01, .09, .32], [4.2, .04, .2]]) {
    const o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.value = f * r; env(g, t, gain * a, .005, d * k); o.connect(g).connect(out); o.start(t); o.stop(t + d * k + .06);
  }
}
const pan = x => { if (!ac.createStereoPanner) return bus; const p = ac.createStereoPanner(); p.pan.value = x; p.connect(bus); return p; };
function tone(t, f0, f1, { gain = .3, d = .2, type = 'triangle', cut = 1100 } = {}) {
  const o = ac.createOscillator(), lp = ac.createBiquadFilter(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + d);
  lp.type = 'lowpass'; lp.frequency.value = cut; env(g, t, gain, .006, d); o.connect(lp).connect(g).connect(bus); o.start(t); o.stop(t + d + .05);
}
function swish(t, gain = .07) {
  const s = ac.createBufferSource(), bp = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = nb; bp.type = 'bandpass'; bp.Q.value = 1.1;
  bp.frequency.setValueAtTime(420, t); bp.frequency.exponentialRampToValueAtTime(2400, t + .17); g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + .06); g.gain.exponentialRampToValueAtTime(.0001, t + .22);
  s.connect(bp).connect(g).connect(bus); s.start(t, Math.random() * .1); s.stop(t + .26);
}
const N = { C3: 130.81, C4: 261.63, E4: 329.63, G4: 392, B3: 246.94, C5: 523.25, E5: 659.25, G5: 783.99, A5: 880, B5: 987.77, C6: 1046.5, D6: 1174.66, E6: 1318.51, G6: 1567.98 };
const arp = (t, notes, gap, o) => notes.forEach((n, i) => bell(t + i * gap, N[n] || n, o));
const SFX = {
  move: (t, o) => knock(t, o.self ? { f: 1900, body: 180, gain: .5 } : { f: 1450, body: 145, gain: .4 }),
  capture: t => { knock(t, { f: 2700, q: 2.4, body: 205, gain: .62, d: .085 }); knock(t + .028, { f: 1500, body: 135, gain: .32 }); },
  castle: t => { knock(t, { f: 1800, body: 170, gain: .45 }); knock(t + .075, { f: 1550, body: 150, gain: .42 }); },
  promote: t => { knock(t, {}); bell(t + .05, N.G5, { gain: .1, d: .5 }); bell(t + .13, N.D6, { gain: .1, d: .7 }); },
  check: t => bell(t + .01, N.E6, { gain: .07, d: .35 }),
  mate: t => [N.C5, N.G5, N.C6].forEach(f => bell(t + .02, f, { gain: .07, d: 1.4 })),
  fork: t => { bell(t + .02, N.B5, { gain: .08, d: .45, out: pan(-.75) }); bell(t + .07, N.E6, { gain: .08, d: .45, out: pan(.75) }); }, // one piece, two targets: a note to each side
  pin: t => { tone(t + .02, N.C4, N.C4, { gain: .13, d: .34, type: 'sine', cut: 1800 }); tone(t + .02, N.G4, N.G4, { gain: .07, d: .34, type: 'sine', cut: 1800 }); }, // held in place: a low, steady fifth
  reel: (t, o) => knock(t, o.took ? { f: 2500, q: 2.4, body: 195, gain: .34, d: .05 } : { f: 1700, body: 165, gain: .2, d: .04 }), // one of many in a row
  lift: t => knock(t, { f: 3600, q: 2, body: 0, gain: .1, d: .025 }),
  swap: t => swish(t),
  // the right-answer chime climbs a step with every answer in a row
  good: (t, o) => { const k = 2 ** (Math.min(o.streak || 0, 10) * 2 / 12), f = N.E5 * k; bell(t, f, { gain: .15, d: .7 }); bell(t + .085, f * 1.5, { gain: .14, d: .9 }); bell(t + .085, f * 4, { gain: .025, d: .25 }); },
  ok: t => bell(t, N.E5, { gain: .12, d: .6 }),
  bad: t => { tone(t, N.E4, N.E4 * .97, { gain: .26, d: .13 }); tone(t + .12, N.B3, N.B3 * .94, { gain: .26, d: .2 }); },
  warn: t => { tone(t, N.A5, N.A5, { gain: .12, d: .07, type: 'sine', cut: 4000 }); tone(t + .1, N.A5, N.A5, { gain: .12, d: .09, type: 'sine', cut: 4000 }); },
  done: t => arp(t, ['C5', 'E5', 'G5', 'C6'], .075, { gain: .13, d: .9 }),
  perfect: t => { arp(t, ['C5', 'E5', 'G5', 'C6', 'E6', 'G6'], .065, { gain: .12, d: 1 }); [N.C5, N.G5, N.E6].forEach(f => bell(t + .42, f, { gain: .06, d: 1.6 })); },
  win: t => { tone(t, N.C3 * 2, N.C3, { gain: .35, d: .25, type: 'sine', cut: 600 }); SFX.perfect(t + .04); },
  lose: t => arp(t, ['G4', 'E4', 'C4'], .16, { gain: .1, d: .9 }),
  draw: t => arp(t, ['G4', 'C5'], .12, { gain: .1, d: .8 })
};
// Play a sound, optionally a moment from now (in seconds) so it lands with the animation it belongs to.
export function sfx(name, o = {}) {
  if (window.__feel) window.__feel.push(name); // tests listen here
  if (!on('sound') || !SFX[name]) return; const a = audio(); if (!a || a.state !== 'running') return;
  const t = a.currentTime + .005 + (o.delay || 0); if (Math.abs(t - (heard[name] ?? -1)) < (name === 'reel' ? .024 : .05)) return; heard[name] = t; // a fast swipe through a game clicks once per step, never a pile-up
  try { SFX[name](t, o); } catch { }
}
const heard = {};

// ---- touch
// Buzz, pause, buzz... in ms. One light tap for a quiet move, a firm thump for a capture, two knocks for check,
// one long hold for a pin, three quick taps for a fork, and a roll that ends in a long buzz for mate.
export const PAT = {
  tick: [8], move: [12], capture: [32], castle: [12, 100, 12], promote: [12, 45, 12, 45, 45], check: [20, 70, 20], pin: [90],
  fork: [14, 45, 14, 45, 14], mate: [16, 45, 16, 45, 16, 45, 160], bad: [45, 110, 45], warn: [50, 80, 15], party: [10, 35, 10, 35, 10, 35, 10, 35, 90]
};
// A pattern as iPhone taps (ms from its start): one per short buzz, a quick run of them through a long one.
export const taps = p => { const out = []; let t = 0; p.forEach((ms, i) => { if (!(i % 2)) for (let x = 0; x < Math.max(ms, 1); x += 26) out.push(t + x); t += ms; }); return out; };
let timers = [], busyTill = 0, lastTap = -1e9;
// Safari only lets a page tap back shortly after a real tap, so remember when the last one was.
if (IOS_TAP) for (const t of ['touchend', 'pointerup', 'click']) addEventListener(t, e => { if (e.isTrusted) lastTap = performance.now(); }, { capture: true, passive: true });
const spare = IOS_TAP ? (() => { const l = document.createElement('label'), i = document.createElement('input'); i.type = 'checkbox'; i.setAttribute('switch', ''); i.style.display = 'none'; l.append(i); return l; })() : null; // never in the page, so its clicks reach nothing
// Play a feel, optionally a moment from now (ms) so it lands with the piece. A newer feel replaces one that hasn't played yet.
export function haptic(k, delay = 0) {
  if (!canBuzz || !on('haptics')) return; const p = PAT[k] || PAT.move, now = performance.now();
  timers.forEach(clearTimeout); timers = []; busyTill = now + delay + p.reduce((a, b) => a + b, 0);
  if (window.__buzz) window.__buzz.push(k); // tests listen here
  if (VIB) { const go = () => { try { navigator.vibrate(p); } catch { } }; if (delay) timers.push(setTimeout(go, delay)); else go(); return; }
  if (k === 'move' || k === 'tick') return; // the finger's own tap was the feel
  for (const t of taps(p)) { if (now + delay + t > lastTap + 850) break; timers.push(setTimeout(() => { spare.click(); window.__ticks?.push(Math.round(performance.now())); }, delay + t)); }
}
// One light tap right now, for moves that fly by (reel.js): firmer for a capture. An iPhone taps along only in the moment after a real tap.
let flicked = 0;
export function flick(firm) {
  const now = performance.now(); if (!canBuzz || !on('haptics') || now - flicked < 30) return; flicked = now;
  if (VIB) { try { navigator.vibrate(firm ? 20 : 8); } catch { } } else if (now < lastTap + 850) { spare.click(); window.__ticks?.push(Math.round(now)); }
}
export const buzzing = () => performance.now() < busyTill;
// The sound and feel of one kind of move, as the board plays it: the knock, then a layer for what the move did.
export function preview(k) {
  sfx(['capture', 'castle', 'promote'].includes(k) ? k : 'move', { self: true });
  if (k === 'check' || k === 'mate' || k === 'fork' || k === 'pin') sfx(k, { delay: .02 });
  haptic(k);
}
// iPhone: give el an invisible switch under the finger, so tapping it plays the system tap. The host still gets its click.
export function tactile(el) {
  if (!IOS_TAP || !el || el.querySelector(':scope > .hx')) return el;
  const l = document.createElement('label'), i = document.createElement('input'); l.className = 'hx'; l.setAttribute('aria-hidden', 'true');
  i.type = 'checkbox'; i.setAttribute('switch', ''); i.tabIndex = -1; i.addEventListener('click', e => e.stopPropagation()); // the label's own click already reached the host
  if (el.tagName === 'A') l.addEventListener('click', () => { const h = el.getAttribute('href') || ''; if (h.startsWith('#')) location.hash = h; }); // the label takes the tap, so follow the link here
  l.append(i); el.classList.add('hx-host'); el.append(l);
  requestAnimationFrame(() => { if (el.isConnected && getComputedStyle(el).position === 'static') el.style.position = 'relative'; }); // the overlay must stay inside its host
  return el;
}
const sync = () => document.documentElement.classList.toggle('no-taps', !on('haptics'));
store.on(() => sync()); sync();

// ---- keep the screen on during a game
let lock = null, awake = false;
export async function keepAwake(want) {
  awake = want; if (!want) { const l = lock; lock = null; l?.release().catch(() => { }); return; }
  if (lock || !navigator.wakeLock || document.hidden) return;
  try { lock = await navigator.wakeLock.request('screen'); lock.addEventListener('release', () => { lock = null; }); if (!awake) keepAwake(false); } catch { lock = null; }
}
document.addEventListener('visibilitychange', () => { if (!document.hidden && awake) keepAwake(true); });

// ---- celebrations
// Confetti from both lower corners, in the app's colors. power 1 for a set, 1.6 for a perfect set or a win.
export function confetti(power = 1) {
  if (calm()) return; const W = innerWidth, H = innerHeight, dpr = Math.min(2, devicePixelRatio || 1), c = document.createElement('canvas');
  c.className = 'confetti'; c.width = W * dpr; c.height = H * dpr; c.setAttribute('aria-hidden', 'true'); document.body.append(c); const g = c.getContext('2d'); g.scale(dpr, dpr);
  const COL = ['#aab2ff', '#86d9a3', '#ffd36e', '#ff8fb1', '#f1f3ff', '#7fd4ff'], n = Math.round(90 * power), P = [];
  for (let i = 0; i < n; i++) { // each cannon fires up and inward, between 20 and 52 degrees off vertical
    const left = i % 2 === 0, th = .35 + Math.random() * .55, sp = (900 + Math.random() * 700) * Math.min(1.25, power) * (H / 900);
    P.push({ x: left ? -10 : W + 10, y: H * .82, vx: Math.sin(th) * sp * (left ? 1 : -1), vy: -Math.cos(th) * sp, r: Math.random() * 6.3, vr: (Math.random() - .5) * 14, w: 7 + Math.random() * 6, h: 4 + Math.random() * 6, c: COL[i % COL.length], s: Math.random() < .25, f: Math.random() * 6.3 });
  }
  const t0 = performance.now(); let last = t0;
  const step = now => {
    const dt = Math.min(.033, (now - last) / 1000), age = (now - t0) / 1000; last = now; g.clearRect(0, 0, W, H);
    for (const p of P) {
      p.vy += 1500 * dt * (H / 900); p.vx *= 1 - 1.6 * dt; p.vy *= 1 - 1.1 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.r += p.vr * dt; p.f += 9 * dt;
      g.save(); g.globalAlpha = Math.max(0, Math.min(1, 3.2 - age)); g.translate(p.x, p.y); g.rotate(p.r); g.scale(1, Math.cos(p.f)); g.fillStyle = p.c;
      if (p.s) { g.beginPath(); g.arc(0, 0, p.h * .6, 0, 6.29); g.fill(); } else g.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
      g.restore();
    }
    if (age < 3.3) requestAnimationFrame(step); else c.remove();
  };
  requestAnimationFrame(step);
}
// A big moment: sound, touch and confetti together.
export function celebrate(kind) {
  const big = kind === 'perfect' || kind === 'win' || kind === 'best';
  sfx(kind === 'best' ? 'perfect' : kind); if (!buzzing()) haptic('party'); confetti(big ? 1.6 : 1); // a mate's own feel plays out first
}
// A number that floats up from an element and fades: +12 over the question it belongs to.
export function floatUp(anchor, text, tone = 'good') {
  if (!anchor || calm()) return; const r = anchor.getBoundingClientRect(); if (!r.width) return;
  const e = document.createElement('span'); e.className = `float ${tone}`; e.textContent = text; e.setAttribute('aria-hidden', 'true');
  e.style.left = `${r.left + r.width / 2}px`; e.style.top = `${r.top}px`; document.body.append(e);
  e.animate([{ opacity: 0, transform: 'translate(-50%, 4px) scale(.8)' }, { opacity: 1, transform: 'translate(-50%, -14px) scale(1)', offset: .25 }, { opacity: 0, transform: 'translate(-50%, -34px) scale(1)' }], { duration: 1100, easing: EASE.out }).onfinish = () => e.remove();
}
