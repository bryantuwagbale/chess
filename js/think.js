// Ask the engine a question. Uses a worker; if that cannot start, the same engine runs in the page.
let W = null, local = null, seq = 0, broken = false; const wait = new Map();
const here = async () => { if (!local) { const { Engine } = await import('./engine.js'); local = new Engine(); } return local; };
function fail() { broken = true; try { W && W.terminate(); } catch { } W = null; for (const [, j] of wait) { clearTimeout(j.t); inPage(j); } wait.clear(); }
async function inPage(j) { try { const e = await here(); await new Promise(r => setTimeout(r, 0)); j.ok(e.search(j.start, j.moves, { ...j.opts, ms: Math.min(j.opts.ms || 400, 500) })); } catch (x) { j.no(x); } }
function worker() {
  if (W || broken) return W;
  try {
    W = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
    W.onmessage = ({ data }) => { const j = wait.get(data.id); if (!j) return; wait.delete(data.id); clearTimeout(j.t); data.err ? j.no(new Error(data.err)) : j.ok(data.r); };
    W.onerror = e => { e.preventDefault && e.preventDefault(); fail(); };
  } catch { broken = true; W = null; }
  return W;
}
export function think(start, moves = [], opts = {}) {
  return new Promise((ok, no) => {
    const j = { start, moves, opts, ok, no }; if (!worker()) return inPage(j);
    const id = ++seq; j.t = setTimeout(() => { if (wait.has(id)) fail(); }, (opts.ms || 400) + 6000); wait.set(id, j); W.postMessage({ id, start, moves, opts });
  });
}
export const engineMode = () => broken ? 'page' : 'worker';
