"""Draws the app icon, adaptive icon (foreground + monochrome) and splash image. Needs Pillow.
Run from the project folder:  python3 scripts/make-icons.py"""
import math
from PIL import Image, ImageDraw, ImageFont

NAVY, NAVY2, GOLD, ORANGE, BLUE, RED = '#0b1437', '#1a2a78', '#f6c445', '#ff9933', '#1b6fe0', '#ff5c6c'
FONT = 'node_modules/@expo-google-fonts/baloo-2/800ExtraBold/Baloo2_800ExtraBold.ttf'
SS = 2          # draw at 2x, shrink at the end for smooth edges

def wheel(d, cx, cy, R, mono=False):
    n = 26
    d.ellipse([cx - R - R * .05, cy - R - R * .05, cx + R + R * .05, cy + R + R * .05], fill=(255, 255, 255, 255) if mono else GOLD)
    d.ellipse([cx - R, cy - R, cx + R, cy + R], fill=NAVY if not mono else (0, 0, 0, 0))
    for i in range(n):
        a0, a1 = -90 + i * 360 / n, -90 + (i + 1) * 360 / n
        fill = (255, 255, 255, 255) if mono and i % 2 else (0, 0, 0, 0) if mono else (BLUE if i % 2 == 0 else ORANGE)
        d.pieslice([cx - R * .97, cy - R * .97, cx + R * .97, cy + R * .97], a0, a1, fill=fill, outline=None if mono else NAVY, width=max(2, int(R * .012)))
    hub = R * .36
    d.ellipse([cx - hub, cy - hub, cx + hub, cy + hub], fill=(0, 0, 0, 0) if mono else NAVY, outline=(255, 255, 255, 255) if mono else GOLD, width=int(R * .045))
    f = ImageFont.truetype(FONT, int(R * .46))
    d.text((cx, cy + R * .02), '26', font=f, fill=(255, 255, 255, 255) if mono else GOLD, anchor='mm')
    # pointer
    pw, ph = R * .26, R * .34
    top = cy - R - R * .16
    d.polygon([(cx - pw / 2, top), (cx + pw / 2, top), (cx, top + ph)], fill=(255, 255, 255, 255) if mono else RED, outline=None if mono else '#ffffff', width=int(R * .03))

def canvas(size, bg=None):
    im = Image.new('RGBA', (size * SS, size * SS), bg or (0, 0, 0, 0)); return im, ImageDraw.Draw(im)

def save(im, path, size):
    im.resize((size, size), Image.LANCZOS).save(path); print('wrote', path)

# 1) icon: full-bleed navy gradient + wheel
S = 1024
im, d = canvas(S, NAVY)
for y in range(S * SS):                                     # soft top-to-bottom gradient
    t = y / (S * SS); c = tuple(int(a + (b - a) * t * .0 + (b - a) * (1 - t) * .55) for a, b in zip((11, 20, 55), (26, 42, 120)))
    d.line([(0, y), (S * SS, y)], fill=c + (255,))
wheel(d, S * SS / 2, S * SS * .56, S * SS * .36)
save(im, 'assets/icon.png', S)

# 2) adaptive foreground: transparent, wheel kept inside the 66% safe zone
im, d = canvas(S)
wheel(d, S * SS / 2, S * SS * .54, S * SS * .27)
save(im, 'assets/adaptive-icon.png', S)

# 3) monochrome (themed icons)
im, d = canvas(S)
wheel(d, S * SS / 2, S * SS * .54, S * SS * .27, mono=True)
save(im, 'assets/adaptive-icon-mono.png', S)

# 4) splash: wheel + name on transparent (background colour comes from app.json)
im, d = canvas(S)
wheel(d, S * SS / 2, S * SS * .38, S * SS * .27)
f = ImageFont.truetype(FONT, int(S * SS * .14))
d.text((S * SS / 2, S * SS * .80), 'GYAN 26', font=f, fill=GOLD, anchor='mm')
bar = S * SS * .12
for k, col in enumerate(('#FF9933', '#ffffff', '#138808')):
    d.rectangle([S * SS / 2 - bar * 1.5 + k * bar, S * SS * .905, S * SS / 2 - bar * .5 + k * bar, S * SS * .92], fill=col)
save(im, 'assets/splash.png', S)
