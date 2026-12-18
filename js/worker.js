// Engine thread: one request in, one answer out.
import { Engine } from './engine.js';
const e = new Engine();
onmessage = ({ data: { id, start, moves, opts } }) => {
  try { postMessage({ id, r: start ? e.search(start, moves, opts) : 'ready' }); } catch (x) { postMessage({ id, err: String(x && x.message || x) }); }
};
