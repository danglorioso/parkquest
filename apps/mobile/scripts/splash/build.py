"""Crops the rendered layers into the app's launch screen assets.

- assets/splash/<device>/*: the layers LoadingScreen stacks (bg, ring, sun glow,
  sun, peaks, the four mountain-light overlays and the snow cap, meadow and
  river above them, wordmark), plus layout.json with where each one sits on the canvas.
- ios/.../SplashScreen.imageset: the native launch image, made by stacking the
  same layers, so the overlay's first frame matches it.
"""
import json, os, sys
from PIL import Image, ImageChops, ImageDraw

RENDERED, MOBILE = sys.argv[1], sys.argv[2]
ASSETS = os.path.join(MOBILE, 'assets/splash')
IMAGESET = os.path.join(MOBILE, 'ios/ParkQuest/Images.xcassets/SplashScreen.imageset')
# Must match render.html. The emblem box is pixel-aligned at each scale.
GEO = {
    'phone': dict(scale=3, w=440, h=956, emb=260, cx=220, cy=361, native='SplashScreen-phone@3x.png'),
    'pad': dict(scale=2, w=1376, h=1376, emb=300, cx=688, cy=560, native='SplashScreen-pad@2x.png'),
}
CLIP = 0.346  # the sun's clip circle, as a fraction of the emblem size
# Emblem layers the native image leaves out: the mountain-light overlays start
# at zero, and "top" is already part of "front".
EMBLEM_EXTRA = ['lightL', 'shadeL', 'shadeR', 'glowR', 'top']

layout = {}
for dev, g in GEO.items():
    sc = g['scale']
    L = {k: Image.open(f'{RENDERED}/{dev}-{k}.png').convert('RGBA') for k in ['bg', 'back', 'front', 'glow', 'core', 'words'] + EMBLEM_EXTRA}
    W, H = g['w'] * sc, g['h'] * sc
    assert all(im.size == (W, H) for im in L.values()), {k: im.size for k, im in L.items()}
    x0, y0, size = (g['cx'] - g['emb'] / 2) * sc, (g['cy'] - g['emb'] / 2) * sc, g['emb'] * sc
    assert x0 == int(x0) and y0 == int(y0) and size == int(size), 'emblem box must be pixel aligned'
    x0, y0, size = int(x0), int(y0), int(size)
    box = (x0, y0, x0 + size, y0 + size)
    for k in ['back', 'front', 'glow', 'core'] + EMBLEM_EXTRA:
        bb = L[k].split()[3].getbbox()
        assert bb and bb[0] >= box[0] and bb[1] >= box[1] and bb[2] <= box[2] and bb[3] <= box[3], (dev, k, bb, box)
    wb = L['words'].split()[3].getbbox()
    wbox = (max(0, wb[0] - 2), max(0, wb[1] - 2), min(W, wb[2] + 2), min(H, wb[3] + 2))

    os.makedirs(f'{ASSETS}/{dev}', exist_ok=True)
    L['bg'].convert('RGB').save(f'{ASSETS}/{dev}/bg.jpg', quality=92, subsampling=0, optimize=True)
    for k in ['back', 'front', 'glow', 'core'] + EMBLEM_EXTRA:
        L[k].crop(box).save(f'{ASSETS}/{dev}/{k}.png', optimize=True)
    L['words'].crop(wbox).save(f'{ASSETS}/{dev}/words.png', optimize=True)

    # Native launch image: the same layers, stacked the way LoadingScreen does.
    native = Image.open(f'{ASSETS}/{dev}/bg.jpg').convert('RGBA')
    native.alpha_composite(L['back'])
    ss = 4
    clip = Image.new('L', (size * ss, size * ss), 0)
    r, c = CLIP * size * ss, size * ss / 2
    ImageDraw.Draw(clip).ellipse((c - r, c - r, c + r, c + r), fill=255)
    mask = Image.new('L', (W, H), 0)
    mask.paste(clip.resize((size, size), Image.LANCZOS), (x0, y0))
    for k in ['glow', 'core']:
        lay = L[k].copy()
        lay.putalpha(ImageChops.multiply(lay.split()[3], mask))
        native.alpha_composite(lay)
    native.alpha_composite(L['front'])
    native.alpha_composite(L['words'])
    os.makedirs(IMAGESET, exist_ok=True)
    native.convert('RGB').save(f"{IMAGESET}/{g['native']}", optimize=True)

    layout[dev] = dict(
        canvas=dict(w=g['w'], h=g['h']),
        emblem=dict(x=x0 / sc, y=y0 / sc, size=size / sc),
        words=dict(x=wbox[0] / sc, y=wbox[1] / sc, w=(wbox[2] - wbox[0]) / sc, h=(wbox[3] - wbox[1]) / sc),
    )

with open(f'{ASSETS}/layout.json', 'w') as f:
    json.dump(layout, f, indent=2)
    f.write('\n')
with open(f'{IMAGESET}/Contents.json', 'w') as f:
    json.dump({'images': [
        {'idiom': 'iphone', 'filename': GEO['phone']['native'], 'scale': '3x'},
        {'idiom': 'ipad', 'filename': GEO['pad']['native'], 'scale': '2x'},
    ], 'info': {'version': 1, 'author': 'xcode'}}, f, indent=2)
    f.write('\n')
print(json.dumps(layout))
