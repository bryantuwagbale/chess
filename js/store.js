// What the page remembers. Kept in this browser straight away and, when available, in the artifact's database
// so it follows you between phone and computer. Progress is stored as base + unsent events, so two devices can add to it.
const LS = 'climb800', MIN = 6e4, DAY = 864e5, GAP = [1, 3, 7, 21];
export const TYPES = ['safe', 'free', 'force', 'plan'];
const fresh = () => ({ v: 1, rev: 0, at: 0, lv: { safe: 560, free: 560, force: 640, plan: 600 }, hist: { safe: [], free: [], force: [], plan: [] }, seen: [], srs: {}, sets: 0, reps: 0, models: {}, prefs: { user: '', guard: true, bot: 500, set: 'london', goal: 800, by: '2027-03-31' } });
const copy = x => JSON.parse(JSON.stringify(x));

export const today = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

function apply(S, e) {
  S.at = Math.max(S.at, e.ts || 0);
  if (e.k === 'rep') {
    S.reps++; const h = S.hist[e.t] || (S.hist[e.t] = []); h.push(e.ok); if (h.length > 40) h.shift();
    S.lv[e.t] = Math.round(Math.max(300, Math.min(2600, S.lv[e.t] + 26 * (e.ok - 1 / (1 + 10 ** ((e.r - S.lv[e.t]) / 400))))));
    if (!S.seen.includes(e.id)) { S.seen.push(e.id); if (S.seen.length > 1100) S.seen.shift(); }
    const c = S.srs[e.id];
    if (e.ok === 0) S.srs[e.id] = { ...(c || {}), n: 0, due: e.ts + 10 * MIN, t: e.t };
    else if (c && e.ok === 1) { c.n++; if (c.n > GAP.length) delete S.srs[e.id]; else c.due = e.ts + GAP[c.n - 1] * DAY; }
    const ids = Object.keys(S.srs); if (ids.length > 260) { const old = ids.filter(i => !S.srs[i].rep).sort((a, b) => S.srs[a].due - S.srs[b].due)[0]; if (old) delete S.srs[old]; }
  } else if (e.k === 'set') S.sets++;
  else if (e.k === 'pref') S.prefs[e.key] = e.val;
  else if (e.k === 'model') S.models[e.id] = e.ply;
  else if (e.k === 'mine') { if (!S.srs[e.rep.id]) S.srs[e.rep.id] = { n: 0, due: 0, t: e.rep.t, rep: e.rep }; }
  else if (e.k === 'drop') delete S.srs[e.id];
  return S;
}

const M = { base: fresh(), pend: [], docs: { ratings: {}, results: {}, reviews: {}, app: {} }, ops: [] };
let S = fresh(), db = null, ready = false, busy = false, where = 'device'; const subs = new Set();
const load = () => { try { const j = JSON.parse(localStorage.getItem(LS)); if (j && j.base) { M.base = { ...fresh(), ...j.base }; M.pend = j.pend || []; M.docs = { ...M.docs, ...j.docs }; M.ops = j.ops || []; } } catch { } S = M.pend.reduce(apply, copy(M.base)); };
// One character outside Latin-1 would make Safari store all of it at twice the size, so those are written as escapes.
const write = () => localStorage.setItem(LS, JSON.stringify(M).replace(/[^\0-\xff]/g, c => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0')));
function save() {
  try { write(); } catch { // the phone's storage is full: the oldest reviews give up their lines of play, so your progress still gets saved
    const R = Object.values(M.docs.reviews).filter(r => r.rp || r.bl).sort((a, b) => (a.t || 0) - (b.t || 0)); for (const r of R.slice(0, Math.max(10, R.length >> 1))) { delete r.rp; delete r.bl; delete r.tk; } try { write(); } catch { }
  }
}
let lt = 0; const keep = () => { clearTimeout(lt); lt = setTimeout(save, 120); };
const tell = w => subs.forEach(f => f(w));

export const store = {
  get S() { return S; },
  get where() { return where; },
  on(f) { subs.add(f); return () => subs.delete(f); },
  act(e) { e.ts = e.ts || Date.now(); M.pend.push(e); apply(S, e); keep(); flushSoon(); tell('state'); },
  pref(key, val) { if (S.prefs[key] !== val) this.act({ k: 'pref', key, val }); },
  list(c) { return Object.entries(M.docs[c]).map(([id, d]) => ({ id, ...d })); },
  doc(c, id) { return M.docs[c][id] || null; },
  put(c, id, d) { M.docs[c][id] = copy(d); op(c, id, copy(d)); },
  del(c, id) { delete M.docs[c][id]; op(c, id, null); },
  // everything this device holds, as one file, so progress can move to another browser or to the hosted app
  backup() { return { app: 'climb', v: 1, at: new Date().toISOString(), state: copy(S), docs: copy(M.docs) }; },
  restore(x) {
    if (!x || x.app !== 'climb' || !x.state || !x.docs) throw new Error('not a backup');
    M.base = { ...fresh(), ...copy(x.state), rev: Math.max(S.rev, x.state.rev || 0) + 1 }; M.pend = []; S = copy(M.base);
    for (const c of ['ratings', 'results', 'reviews', 'app']) for (const [id, d] of Object.entries(x.docs[c] || {})) this.put(c, id, d);
    M.pend.push({ k: 'pref', key: 'user', val: S.prefs.user, ts: Date.now() }); keep(); flushSoon(); tell('state'); for (const c of ['ratings', 'results', 'reviews', 'app']) tell(c);
  },
  wipe() { M.base = fresh(); M.base.rev = S.rev + 1; M.pend = [{ k: 'pref', key: 'user', val: S.prefs.user, ts: Date.now() }]; S = M.pend.reduce(apply, copy(M.base)); for (const c of ['reviews', 'app']) for (const id in M.docs[c]) this.del(c, id); keep(); flushSoon(); tell('state'); }
};
const cloud = () => !!(window.claude && window.claude.use); // only there is anything left to send; on its own site the app would just keep every review twice
function op(c, id, d) { if (cloud()) { M.ops = M.ops.filter(o => !(o.c === c && o.id === id)); M.ops.push({ c, id, d }); } keep(); flushSoon(); tell(c); }
let ft = 0; const flushSoon = () => { clearTimeout(ft); ft = setTimeout(flush, 700); };
async function flush() {
  if (!db || !ready || busy) return; busy = true;
  try {
    while (M.ops.length) { const o = M.ops[0]; const r = db.doc(o.c + '/' + o.id); o.d ? await r.set(o.d) : await r.delete(); M.ops = M.ops.filter(x => x !== o); keep(); }
    if (M.pend.length) { const n = M.pend.length, out = copy(S); out.rev = M.base.rev + 1; await db.doc('app/state').set(out); M.base = out; M.pend = M.pend.slice(n); S = M.pend.reduce(apply, copy(M.base)); keep(); }
    where = 'cloud';
  } catch (x) { if (x && ['revoked', 'not_granted', 'invalid_argument', 'capability_disabled', 'capability_removed'].includes(x.code)) { db = null; where = 'device'; } else setTimeout(flushSoon, 5000 + Math.random() * 3000); }
  busy = false; tell('sync'); if (db && (M.ops.length || M.pend.length)) flushSoon();
}
const waiting = (c, id) => M.ops.find(o => o.c === c && o.id === id);

export async function boot() {
  load(); if (!cloud()) { M.ops = []; M.base = copy(S); M.pend = []; } // nothing waits to be sent: keep the result, not every step that led to it
  (async () => {
    const use = window.claude && window.claude.use; if (!use) return; let d = null; try { d = await window.claude.use('db'); } catch { } if (!d) return; db = d;
    const dead = () => { db = null; where = 'device'; tell('sync'); };
    db.collection('app').onSnapshot(q => {
      const st = q.docs.find(x => x.id === 'state'), gm = q.docs.find(x => x.id === 'game');
      if (st && !st.metadata.hasPendingWrites) { const r = st.data(); if (r.rev > M.base.rev || (!q.metadata.fromCache && r.rev !== M.base.rev && !busy)) { M.base = { ...fresh(), ...copy(r) }; S = M.pend.reduce(apply, copy(M.base)); keep(); tell('state'); } }
      if (!waiting('app', 'game')) { const a = JSON.stringify(M.docs.app.game || null), n = gm ? copy(gm.data()) : null; if (!q.metadata.fromCache && JSON.stringify(n) !== a) { if (n) M.docs.app.game = n; else delete M.docs.app.game; keep(); tell('app'); } }
      if (!q.metadata.fromCache) { ready = true; where = 'cloud'; tell('sync'); flushSoon(); }
    }, dead);
    for (const c of ['ratings', 'results', 'reviews']) db.collection(c).onSnapshot(q => {
      if (q.metadata.fromCache) return; const n = {}; for (const x of q.docs) n[x.id] = copy(x.data()); for (const o of M.ops) if (o.c === c) { if (o.d) n[o.id] = o.d; else delete n[o.id]; }
      if (JSON.stringify(n) !== JSON.stringify(M.docs[c])) { M.docs[c] = n; keep(); tell(c); }
    }, () => { });
  })();
}
