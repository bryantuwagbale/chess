// A player's public Chess.com numbers: profile picture, rapid rating and recent rated rapid games.
// The last load is kept on this device, so Climb still shows it offline.
const API = 'https://api.chess.com/pub/player/', KEY = 'chess-trainer-cc', FRESH = 10 * 60e3;
const DRAWN = /^(agreed|repetition|stalemate|insufficient|50move|timevsinsufficient)$/;
// Walking away counts with the clock, the same way Review counts it.
export const ccRes = r => r === 'win' ? 'w' : r === 'timeout' || r === 'abandoned' ? 't' : DRAWN.test(r || '') ? 'd' : 'l';
export const ccName = u => (u || '').trim().toLowerCase();

export function ccSaved(u) {
  try { const x = JSON.parse(localStorage.getItem(KEY)); return x && x.u === ccName(u) ? x : null; } catch { return null; }
}
export const ccStale = u => { const x = ccSaved(u); return !x || Date.now() - x.at > FRESH; };

// A player's profile picture, or '' if there is none. Kept on this phone for two weeks.
let faces = null;
export function ccFace(user) {
  const n = ccName(user); if (!n || window.claude || window.top !== window) return Promise.resolve('');
  if (!faces) { try { faces = JSON.parse(localStorage.getItem(KEY + '-faces')) || {}; } catch { faces = {}; } }
  const f = faces[n]; if (f && Date.now() - f[1] < 14 * 864e5) return Promise.resolve(f[0]);
  return fetch(API + encodeURIComponent(n)).then(r => { if (!r.ok && r.status !== 404) throw new Error('offline'); return r.ok ? r.json() : {}; }).then(x => {
    const u = /^https:\/\//.test(x.avatar || '') ? x.avatar : ''; faces[n] = [u, Date.now()]; const all = Object.entries(faces).sort((a, b) => b[1][1] - a[1][1]).slice(0, 300); faces = Object.fromEntries(all);
    try { localStorage.setItem(KEY + '-faces', JSON.stringify(faces)); } catch { } return u;
  }).catch(() => f ? f[0] : '');
}

let job = null;
// Resolves with the saved record, or rejects with Error('nouser') or Error('offline').
export function ccLoad(user) {
  const n = ccName(user); if (!n) return Promise.reject(new Error('nouser'));
  if (job && job.u === n) return job.p;
  const get = async url => {
    let r; try { r = await fetch(url); } catch { throw new Error('offline'); }
    if (r.status === 404 || r.status === 410) throw new Error('nouser'); if (!r.ok) throw new Error('offline'); return r.json();
  };
  const p = (async () => {
    const base = API + encodeURIComponent(n);
    const [prof, stats, arch] = await Promise.all([get(base), get(base + '/stats').catch(() => ({})), get(base + '/games/archives')]);
    const games = [];
    for (const m of (arch.archives || []).slice(-3).reverse()) {
      let mo; try { mo = await get(m); } catch { break; }
      for (const g of mo.games || []) {
        if (g.rules !== 'chess' || g.time_class !== 'rapid' || g.rated === false || !g.white || !g.black) continue;
        const me = ccName(g.white.username) === n ? g.white : ccName(g.black.username) === n ? g.black : null;
        if (me && me.rating && me.result !== 'aborted') games.push({ t: +g.end_time * 1000, r: me.rating, res: ccRes(me.result) });
      }
      if (games.length >= 80) break;
    }
    games.sort((a, b) => b.t - a.t);
    const R = stats.chess_rapid || {};
    const x = { u: n, at: Date.now(), avatar: prof.avatar || '', now: (R.last && R.last.rating) || (games[0] && games[0].r) || 0, best: (R.best && R.best.rating) || 0, games: games.slice(0, 100) };
    try { localStorage.setItem(KEY, JSON.stringify(x)); } catch { }
    return x;
  })();
  const me = job = { u: n, p }, done = () => { if (job === me) job = null; };
  p.then(done, done);
  return p;
}
