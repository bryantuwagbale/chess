// Watches the screen the way an eye does: after every painted frame it notes where everything is. Something that moves away, or
// disappears, and is back in its old place about a tenth of a second later has flashed. start(el) before el is tapped; stop() says what was wrong.
(() => {
  const FAR = 12, FRAMES = 7, ch = new MessageChannel(); let seen = null, tapped = null, at = '';
  const walk = (e, path, out) => {
    let i = 0; for (const c of e.children) {
      i++; if (c.hidden || /^(SCRIPT|STYLE|CANVAS)$/.test(c.tagName) || c.classList.contains('hx')) continue;
      const r = c.getBoundingClientRect(), p = `${path}/${c.tagName.toLowerCase()}${c.id ? '#' + c.id : ''}:${i}`; if (r.width && r.height) out.set(p, [r.top, r.left, c]);
      if (c.tagName !== 'svg' && !c.classList.contains('board')) walk(c, p, out); // the pieces move, that is the game
    } return out;
  };
  const name = e => (e.getAttribute('aria-label') || e.closest('label')?.textContent || e.textContent || e.id || e.className || e.tagName).trim().replace(/\s+/g, ' ').slice(0, 40);
  const near = (a, b, d) => !!a && !!b && Math.abs(a[0] - b[0]) < d && Math.abs(a[1] - b[1]) < d, onScreen = q => q[0] > -20 && q[0] < innerHeight - 60;
  ch.port1.onmessage = () => { if (seen) seen.push(walk(document.body, '', new Map())); }; // a message sent while a frame is made arrives once it is painted
  const tick = () => { if (!seen) return; ch.port2.postMessage(0); requestAnimationFrame(tick); };
  window.still = {
    start(el) { tapped = el; at = ''; seen = []; const now = walk(document.body, '', new Map()); for (const [p, q] of now) if (q[2] === el) at = p; seen.push(now); requestAnimationFrame(tick); return at; },
    stop() {
      const F = seen, out = []; seen = null; let worst = null, n = 0;
      for (const p of new Set(F.flatMap(f => [...f.keys()]))) for (let i = 0; i < F.length - 2; i++) {
        const a = F[i].get(p); if (!a || !onScreen(a) || near(a, F[i + 1].get(p), FAR)) continue;
        let k = i + 2; while (k < F.length && k <= i + FRAMES && !near(a, F[k].get(p), 3)) k++;
        if (k >= F.length || k > i + FRAMES) continue; const b = F[i + 1].get(p), by = b ? Math.round(Math.hypot(b[0] - a[0], b[1] - a[1])) : 0; n++;
        if (!worst || by > worst.by) worst = { by, frames: k - i - 1, what: name(F[k].get(p)[2]) }; break;
      }
      if (worst) out.push(`${n} things flash, "${worst.what}" ${worst.by ? `jumps ${worst.by} points` : 'disappears'} for ${worst.frames} frame${worst.frames > 1 ? 's' : ''}`);
      const twin = tapped && !tapped.isConnected && at && tapped.matches('input,select,summary,[aria-pressed]') && F.at(-1).get(at)?.[2]; // these show a state, so they are still there after the tap if (twin && twin.tagName === tapped.tagName && name(twin) === name(tapped)) out.push('it is replaced by a copy of itself while you use it');
      return { bad: out, frames: F.length };
    },
    // Everything on this screen that a finger can use. From a list of games, the first two rows.
    controls() {
      const out = [], rows = new Map(); for (const [p, [, , e]] of walk(document.body, '', new Map())) {
        if (!e.matches('main button, main input, main select, main summary, main [role=slider], dialog[open] button') || e.disabled || e.type === 'file' || e.closest('.board')) continue; if (document.querySelector('dialog[open]') && !e.closest('dialog')) continue;
        if (e.matches('.row')) { const k = e.parentElement, had = rows.get(k) || 0; rows.set(k, had + 1); if (had > 1) continue; } out.push([p, name(e), e.type || e.tagName.toLowerCase()]);
      } return out;
    },
    find: p => walk(document.body, '', new Map()).get(p)?.[2] || null
  };
})();
