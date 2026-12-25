// Ask the app's own small engine a question, for Train, Plans and Play. It has a worker thread of its own, so the screen
// never waits for it, and falls back to the page if a worker cannot start. Reviews use a stronger one (fish.js).
let local = null;
const here = async () => { if (!local) { const { Engine } = await import('./engine.js'); local = new Engine(); } return local; };

function asker() {
  let W = null, seq = 0, broken = false; const wait = new Map();
  async function inPage(j) {
    try { const e = await here(); await new Promise(r => setTimeout(r, 0)); j.ok(e.search(j.start, j.moves, { ...j.opts, ms: Math.min(j.opts.ms || 400, 500) })); } catch (x) { j.no(x); }
  }
  function fail() { broken = true; try { W && W.terminate(); } catch { } W = null; for (const [, j] of wait) { clearTimeout(j.t); inPage(j); } wait.clear(); }
  function worker() {
    if (W || broken) return W;
    try {
      W = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
      W.onmessage = ({ data }) => { const j = wait.get(data.id); if (!j) return; wait.delete(data.id); clearTimeout(j.t); data.err ? j.no(new Error(data.err)) : j.ok(data.r); };
      W.onerror = e => { e.preventDefault && e.preventDefault(); fail(); };
    } catch { broken = true; W = null; }
    return W;
  }
  const ask = (start, moves = [], opts = {}) => new Promise((ok, no) => {
    const j = { start, moves, opts, ok, no }; if (!worker()) return inPage(j);
    const id = ++seq; j.t = setTimeout(() => { if (wait.has(id)) fail(); }, (opts.ms || 400) + 6000); wait.set(id, j); W.postMessage({ id, start, moves, opts });
  });
  ask.mode = () => broken ? 'page' : 'worker';
  return ask;
}
export const think = asker();
export const engineMode = () => think.mode();
