"""Material Symbols for the app: js/icons.js (icon() for UI built in JS), plus tools/out/nav.html (the tab bar markup in
index.html) and tools/out/masks.css (icons drawn by CSS), to paste into index.html when those change.
To add an icon: add it to NAMES, run this, then run tools/build.py. Source: @material-symbols/svg-400 0.51.0 from npm
(Rounded, weight 400), downloaded once into tools/out/. Apache License 2.0."""
import json, os, re, subprocess, tarfile, urllib.parse
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(HERE); OUT = os.path.join(HERE, 'out'); os.makedirs(OUT, exist_ok=True)
PKG = '@material-symbols/svg-400@0.51.0'
D = os.path.join(OUT, 'material-symbols', 'package', 'rounded') + '/'
if not os.path.isdir(D):  # npm pack downloads the package tarball without installing anything
    name = subprocess.run(['npm', 'pack', PKG, '--silent'], cwd=OUT, capture_output=True, text=True, check=True).stdout.strip().splitlines()[-1]
    with tarfile.open(os.path.join(OUT, name)) as t: t.extractall(os.path.join(OUT, 'material-symbols'), filter='data')
def path(f):
    s = open(D + f + '.svg').read(); d = re.findall(r'<path d="([^"]+)"', s); assert len(d) == 1, f; return d[0]
NAMES = {  # name used in the app -> file in the package
    # results and review status
    'trophy': 'trophy-fill', 'cancel': 'cancel-fill', 'timer_off': 'timer_off-fill', 'logout': 'logout', 'handshake': 'handshake-fill', 'build': 'build-fill', 'task_alt': 'task_alt',
    # the four questions
    'shield': 'shield', 'redeem': 'redeem', 'swords': 'swords', 'route': 'route',
    # actions and small UI
    'info': 'info', 'chevron_left': 'chevron_left', 'chevron_right': 'chevron_right', 'check': 'check', 'close': 'close', 'lightbulb': 'lightbulb', 'skip_next': 'skip_next-fill',
    'replay': 'replay', 'visibility': 'visibility', 'help': 'help', 'undo': 'undo', 'flag': 'flag', 'arrow_forward': 'arrow_forward', 'arrow_back': 'arrow_back', 'delete': 'delete',
    'refresh': 'refresh', 'download': 'download', 'upload': 'upload', 'play_circle': 'play_circle', 'chess_knight': 'chess_knight', 'troubleshoot': 'troubleshoot',
    # move labels in a full review
    'star': 'star-fill', 'thumb_up': 'thumb_up-fill', 'menu_book': 'menu_book-fill', 'query_stats': 'query_stats',
    # more games in the Review list
    'expand_more': 'keyboard_arrow_down', 'expand_all': 'keyboard_double_arrow_down', 'history': 'history',
    # the menu in Train
    'shuffle': 'shuffle', 'timer': 'timer', 'campaign': 'campaign', 'person_search': 'person_search', 'castle': 'castle', 'chess_queen': 'chess_queen', 'swap_horiz': 'swap_horiz', 'bolt': 'bolt', 'target': 'target',
    # streaks
    'local_fire_department': 'local_fire_department-fill',
}
P = {k: path(v) for k, v in NAMES.items()}
js = ("// Google's Material Symbols (Rounded, weight 400), from @material-symbols/svg-400 0.51.0. Apache License 2.0.\n"
      "// Made by tools/gen_icons.py.\nconst P = " + json.dumps(P, indent=0) + ";\n"
      "const NS = 'http://www.w3.org/2000/svg';\n"
      "export function icon(name, cls = '') {\n"
      "  const s = document.createElementNS(NS, 'svg'); s.setAttribute('viewBox', '0 -960 960 960'); s.setAttribute('aria-hidden', 'true'); s.setAttribute('class', ('ic ' + cls).trim());\n"
      "  const p = document.createElementNS(NS, 'path'); p.setAttribute('d', P[name]); s.append(p); return s;\n}\n")
open(os.path.join(ROOT, 'js', 'icons.js'), 'w').write(js)
NAV = [('train', 'Train', 'extension'), ('plans', 'Plans', 'strategy'), ('play', 'Play', 'chess_knight'), ('review', 'Review', 'troubleshoot'), ('climb', 'Climb', 'trending_up')]
def both(n):  # outlined, plus the filled one the active tab shows
    o = path(n)
    try: f = path(n + '-fill')
    except FileNotFoundError: f = o
    return f'<svg viewBox="0 -960 960 960" aria-hidden="true"><path class="o" d="{o}"/><path class="f" d="{f}"/></svg>'
cur = ' aria-current="page"'
open(os.path.join(OUT, 'nav.html'), 'w').write('\n'.join(f'  <a href="#{k}"{cur if k == "train" else ""}>{both(n)}{t}</a>' for k, t, n in NAV))
def uri(f): return 'url("data:image/svg+xml,' + urllib.parse.quote(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 -960 960 960"><path d="{path(f)}"/></svg>', safe='') + '")'
masks = {'--i-check': uri('check'), '--i-close': uri('close'), '--i-ok': uri('check_circle-fill'), '--i-bad': uri('cancel-fill'), '--i-more': uri('keyboard_arrow_down')}
open(os.path.join(OUT, 'masks.css'), 'w').write(':root{' + ';'.join(f'{k}:{v}' for k, v in masks.items()) + '}')
print('js/icons.js', len(js), 'bytes; tools/out/nav.html and tools/out/masks.css written')
