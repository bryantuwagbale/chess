"""iOS launch images (apple-touch-startup-image): the flat pawn centred on black, 120pt tall, one per iPhone screen.
The in-app opening screen (#splash in index.html) draws the same pawn at the same size and place, so launch -> app is seamless.
Writes splash/ and prints the <link> tags for index.html. Needs rsvg-convert (apt: librsvg2-bin). Run tools/build.py afterwards."""
import os, subprocess, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from app_icon import PAWN, LIT, SHADE

OUT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'splash') + '/'
# (css width, css height, pixel ratio) for portrait iPhones still in use
SCREENS = [(440, 956, 3), (402, 874, 3), (420, 912, 3), (430, 932, 3), (393, 852, 3), (428, 926, 3),
           (390, 844, 3), (375, 812, 3), (414, 896, 3), (414, 896, 2), (375, 667, 2)]
H = 120                                     # pawn height in points
os.makedirs(OUT, exist_ok=True)
links = []
for w, h, r in SCREENS:
    s = H / 326                                 # the pawn outline is 326 units tall, centred on (256, 255)
    svg = f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h}"><defs><clipPath id="r"><rect x="256" y="0" width="512" height="512"/></clipPath></defs>
<rect width="{w}" height="{h}" fill="#000"/><g transform="translate({w / 2} {h / 2}) scale({s}) translate(-256 -255)">
<path d="{PAWN}" fill="{LIT}"/><path d="{PAWN}" fill="{SHADE}" clip-path="url(#r)"/></g></svg>'''
    name = f'{w * r}x{h * r}.png'
    png = subprocess.run(['rsvg-convert', '-w', str(w * r), '-h', str(h * r)], input=svg.encode(), capture_output=True, check=True).stdout
    open(OUT + name, 'wb').write(png)
    links.append(f'<link rel="apple-touch-startup-image" media="screen and (device-width: {w}px) and (device-height: {h}px) and (-webkit-device-pixel-ratio: {r}) and (orientation: portrait)" href="splash/{name}">')
print('\n'.join(links))
