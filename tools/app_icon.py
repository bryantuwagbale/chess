"""Flat app icon: the app's own pawn (the one that walks the progress bar), periwinkle on black, with a hard-edged
two-tone shade and no gradients. Writes every icon size the app uses into icons/, plus a preview in tools/out/.
Needs rsvg-convert (apt: librsvg2-bin) and Pillow (pip: pillow). Run tools/build.py afterwards."""
import io, os, subprocess
from PIL import Image, ImageDraw
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(HERE)

PAWN = ("M256 92a54 54 0 0 1 32.6 97.1c9.5 1.4 16.4 6.6 16.4 13.4 0 7.9-9.2 14.3-21.4 14.5c2.5 52.6 26.8 86.6 58.4 105.5"
        "h-171.9c31.6-18.9 55.9-52.9 58.4-105.5c-12.2-.2-21.4-6.6-21.4-14.5 0-6.8 6.9-12 16.4-13.4A54 54 0 0 1 256 92z"
        "M160 334h192c9.9 0 18 8.1 18 18v8c0 5.5-4.5 10-10 10h-208c-5.5 0-10-4.5-10-10v-8c0-9.9 8.1-18 18-18z"
        "M140 382h232c7.7 0 14 6.3 14 14v12c0 5.5-4.5 10-10 10h-240c-5.5 0-10-4.5-10-10v-12c0-7.7 6.3-14 14-14z")
LIT, SHADE, BG = '#aab2ff', '#8790ec', '#000000'   # the app's periwinkle, a darker step of it, black
CX, CY = 256, 255                                  # centre of the pawn's outline (x 126..386, y 92..418)

def svg(scale=1.0, view=(0, 0, 512, 512), radius=0):
    t = f'translate({CX} {CY}) scale({scale}) translate({-CX} {-CY})'
    x, y, w, h = view
    return f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="{x} {y} {w} {h}">
<defs><clipPath id="r"><rect x="{CX}" y="0" width="512" height="512"/></clipPath></defs>
<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{radius}" fill="{BG}"/>
<g transform="{t}"><path d="{PAWN}" fill="{LIT}"/><path d="{PAWN}" fill="{SHADE}" clip-path="url(#r)"/></g>
</svg>'''

def png(src, size, out, rgb=True):
    data = subprocess.run(['rsvg-convert', '-w', str(size), '-h', str(size)], input=src.encode(), capture_output=True, check=True).stdout
    im = Image.open(io.BytesIO(data))
    (im.convert('RGB') if rgb else im.convert('RGBA')).save(out)

if __name__ == '__main__':
    D = os.path.join(ROOT, 'icons') + '/'; os.makedirs(os.path.join(HERE, 'out'), exist_ok=True)
    SCALE = 1.06                                       # pawn fills about 67% of the icon's height
    main = svg(SCALE)
    for n, f in ((512, 'icon-512.png'), (192, 'icon-192.png'), (180, 'apple-touch-icon.png')): png(main, n, D + f)
    png(svg(SCALE * 0.86), 512, D + 'maskable-512.png')                      # inside Android's safe circle
    fav = svg(1.0, view=(66, 66, 380, 380), radius=70)                        # closer crop, rounded corners for tabs
    png(fav, 32, D + 'favicon-32.png', rgb=False); png(fav, 64, D + 'favicon-64.png', rgb=False)

    # preview: iOS-style rounded icons at 180/120/60 plus the 32px tab icon at 2x, on a dark and a light strip
    pv = Image.new('RGB', (600, 260), (27, 31, 39)); x = 20
    for n in (180, 120, 60):
        ic = Image.open(D + 'apple-touch-icon.png').resize((n, n), Image.LANCZOS)
        m = Image.new('L', (n * 4, n * 4), 0); ImageDraw.Draw(m).rounded_rectangle((0, 0, n * 4 - 1, n * 4 - 1), radius=int(n * 4 * .225), fill=255)
        pv.paste(ic, (x, (260 - n) // 2), m.resize((n, n), Image.LANCZOS)); x += n + 30
    f = Image.open(D + 'favicon-32.png').resize((64, 64), Image.NEAREST); pv.paste(f, (x, 98), f)
    pv.save(os.path.join(HERE, 'out', 'icon_preview.png')); print('icons written; preview in tools/out/icon_preview.png')
