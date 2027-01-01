#!/usr/bin/env python3
"""Run every test: repo check, build stamp, unit tests (Node), browser tests at iPhone size (Chromium), WebKit flows.

  python3 tests/run.py            everything (about 5 minutes)
  python3 tests/run.py --quick    repo, build, unit tests and the main flows (under a minute)
  python3 tests/run.py -k feel    only tests whose name contains "feel"
  python3 tests/run.py -k screens   every screen of the app, for errors and cut-off text (40 seconds)
  python3 tests/run.py --webkit=require   fail, instead of skip, when WebKit isn't installed

Each test's full output goes to tests/out/<name>.log. Exit code 1 if anything failed.
"""
import argparse, os, shutil, subprocess, sys, time
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent; OUT = ROOT / 'tests' / 'out'; OUT.mkdir(parents=True, exist_ok=True)
# Files the repo needs to build, test and ship itself. If a deploy ever wiped them, this fails first.
KEEP = ['CLAUDE.md', 'README.md', 'package.json', '.nojekyll', 'tools/build.py', 'tests/run.py', 'tests/harness.py', 'tests/results.py',
        'tests/cut_text.js', 'tests/still.js', 'tests/fixtures/games.json', 'tests/fixtures/sample.pgn', 'tests/fixtures/archivo.woff2', '.claude/skills/verify/SKILL.md', 'engine/stockfish.js', 'engine/stockfish.wasm', 'engine/LICENSE.txt', 'index.html', 'sw.js', 'manifest.webmanifest']
QUICK = {'repo', 'build', 'unit/perft', 'unit/motif', 'unit/audit', 'unit/labels', 'unit/explain', 'unit/facts', 'unit/review', 'unit/tries', 'unit/daily', 'unit/sprint', 'unit/news', 'unit/scout', 'browser/flows'}


def plan():
    py, node = [sys.executable], [shutil.which('node') or 'node']
    t = [('repo', None), ('build', py + [str(ROOT / 'tools' / 'build.py'), '--check'])]
    t += [(f'unit/{f.stem}', node + [str(f)]) for f in sorted((ROOT / 'tests' / 'unit').glob('*.mjs'))]
    order = ['flows', 'screens', 'opening', 'touch', 'feel', 'motion', 'still', 'menu', 'sprint', 'news', 'rival', 'tries', 'puzzletry', 'daily', 'review', 'sw']  # fastest feedback first
    for f in sorted((ROOT / 'tests' / 'browser').glob('test_*.py'), key=lambda f: (order.index(f.stem[5:]) if f.stem[5:] in order else 99, f.stem)):
        t.append((f'browser/{f.stem[5:]}', py + [str(f)]))
    t += [(f'webkit/{f.stem[5:]}', py + [str(f)]) for f in sorted((ROOT / 'tests' / 'webkit').glob('test_*.py'))]
    return t


def webkit_missing():
    sys.path.insert(0, str(ROOT / 'tests' / 'webkit'))
    try: from wk import missing; return missing()
    except Exception as e: return str(e)


def main():
    a = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    a.add_argument('--quick', action='store_true'); a.add_argument('-k', default=''); a.add_argument('--webkit', choices=['auto', 'require', 'skip'], default='auto')
    o = a.parse_args(); rows = []; env = dict(os.environ, PYTHONDONTWRITEBYTECODE='1')
    for name, cmd in plan():
        if (o.quick and name not in QUICK) or (o.k and o.k not in name): continue
        if name.startswith('webkit/'):
            why = 'skipped' if o.webkit == 'skip' else webkit_missing()
            if why:
                status = 'FAIL' if o.webkit == 'require' else 'skip'
                print(f'{status:4}  {name}: WebKit not available ({why}). Install: sudo apt-get install -y --no-install-recommends webkit2gtk-driver xvfb && pip install selenium')
                rows.append((name, status, 0)); continue
        t0 = time.time(); print(f'....  {name}', flush=True)
        if name == 'repo':
            gone = [f for f in KEEP if not (ROOT / f).exists()]; ok = not gone; log = 'missing: ' + ', '.join(gone) if gone else 'all repo files present'
        else:
            try: r = subprocess.run(cmd, cwd=ROOT, capture_output=True, text=True, timeout=900, env=env); ok, log = r.returncode == 0, r.stdout + r.stderr
            except subprocess.TimeoutExpired as e: ok, log = False, f'timed out after 900 s\n{e.stdout or ""}'
            except FileNotFoundError: ok, log = False, f'{cmd[0]} is not installed (unit tests need Node 18 or later)'
        (OUT / (name.replace('/', '_') + '.log')).write_text(log)
        lines = [l for l in log.splitlines() if l.strip() and 'agent-proxy' not in l]
        fails = [l for l in lines if l.lstrip().startswith('FAIL')]
        print(f'{"ok" if ok else "FAIL":4}  {name} ({time.time() - t0:.0f} s): {lines[-1].strip() if lines else ""}')
        if not ok: print('\n'.join('        ' + l for l in (fails or lines[-25:])))
        rows.append((name, 'ok' if ok else 'FAIL', time.time() - t0))
    bad = [n for n, s, _ in rows if s == 'FAIL']; skipped = [n for n, s, _ in rows if s == 'skip']
    print(f'\n{len(rows) - len(bad) - len(skipped)} passed, {len(bad)} failed, {len(skipped)} skipped, {sum(t for *_, t in rows) / 60:.1f} min'
          + (f'. Failed: {", ".join(bad)}. Logs: tests/out/' if bad else ''))
    sys.exit(1 if bad else 0)


if __name__ == '__main__':
    main()
