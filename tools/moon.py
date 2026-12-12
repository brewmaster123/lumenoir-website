"""Bakes the surface of the Lumenoir moon from NASA's measurements of the real one.

Sources (public domain, NASA's Scientific Visualization Studio, CGI Moon Kit, https://svs.gsfc.nasa.gov/4720):
  ldem_64_uint.tif           heights, Lunar Orbiter Laser Altimeter, half metres
  lroc_color_poles_8k.tif    brightness of the ground, Lunar Reconnaissance Orbiter Camera

Run:  python tools/moon.py <folder with the two files>      (numpy, scipy, pillow, tifffile, imagecodecs)

Writes one round view of the moon as grey pictures, because colour pictures lose half their sharpness to compression:
  slope-x, slope-y   tilt of the ground to the right and up, square-root coded
  height             height above the surroundings, +-HEIGHT km, for the shadows
  ground             brightness, with a little shade in the hollows
Two sizes: "l" for computers and tablets, "s" for phones.
"""
import sys
from pathlib import Path
import numpy as np, tifffile
from PIL import Image
from scipy.ndimage import gaussian_filter, map_coordinates

RAW = Path(sys.argv[1]); OUT = Path(__file__).resolve().parent.parent / 'src/assets/moon'
LON, LAT, ROLL = 200, -30, -90     # the far side: deep craters all over, some with dark lava floors
R, SLOPE, HEIGHT = 1737.4, .8, 4.5
N = 8192

h = tifffile.imread(RAW / 'ldem_64_uint.tif').astype('f4') * .0005
H, W = h.shape
lat = np.radians(90 - (np.arange(H) + .5) / H * 180)[:, None]
d = np.pi / H * R                  # kilometres in one step of latitude
wide = np.maximum(np.cos(lat), .02)
gn = -np.gradient(h, d, axis=0).astype('f4')
ge = ((np.roll(h, -1, 1) - np.roll(h, 1, 1)) / (2 * d * wide)).astype('f4')
c = tifffile.imread(RAW / 'lroc_color_poles_8k.tif').astype('f4').mean(2) / 255

a, b, t = np.radians([LON, LAT, ROLL])
F = np.array([np.cos(b) * np.cos(a), np.cos(b) * np.sin(a), np.sin(b)])
E0 = np.array([-np.sin(a), np.cos(a), 0]); N0 = np.cross(F, E0)
RIGHT = np.cos(t) * E0 - np.sin(t) * N0; UP = np.sin(t) * E0 + np.cos(t) * N0

sx, sy, hh, al = (np.zeros((N, N), 'f4') for _ in range(4))
for y0 in range(0, N, 512):
    yy, xx = np.mgrid[y0:y0 + 512, 0:N]
    x = (xx + .5) / N * 2 - 1; y = 1 - (yy + .5) / N * 2
    q = np.sqrt(x * x + y * y); k = np.where(q > .9995, .9995 / np.maximum(q, 1e-6), 1)   # the rim is repeated outwards
    x *= k; y *= k; z = np.sqrt(1 - x * x - y * y)
    P = x[..., None] * RIGHT + y[..., None] * UP + z[..., None] * F
    lo = np.arctan2(P[..., 1], P[..., 0]); la = np.arcsin(np.clip(P[..., 2], -1, 1))
    def at(m):
        hgt, wid = m.shape
        return map_coordinates(m, [(.5 - la / np.pi) * hgt - .5, ((lo / np.pi + 1) / 2 % 1) * wid - .5], order=1, mode='grid-wrap')
    e, n = at(ge), at(gn)
    east = np.stack([-np.sin(lo), np.cos(lo), 0 * lo], -1)
    north = np.stack([-np.sin(la) * np.cos(lo), -np.sin(la) * np.sin(lo), np.cos(la)], -1)
    G = e[..., None] * east + n[..., None] * north
    s = slice(y0, y0 + 512)
    sx[s], sy[s], hh[s], al[s] = G @ RIGHT, G @ UP, at(h), at(c)

def small(m, size):
    return np.asarray(Image.fromarray(m, 'F').resize((size, size), Image.BOX if N % size == 0 else Image.LANCZOS))

y, x = np.mgrid[0:4096, 0:4096]; x = (x + .5) / 2048 - 1; y = 1 - (y + .5) / 2048
z = np.sqrt(np.clip(1 - x * x - y * y, 0, 1))
# how much light a place ever gets on the page; where it is always night, fine detail is not worth its bytes
best = np.full_like(z, -1)
for az, el in [(208, -10), (201, -17), (194, -14), (187, -13), (165, -26), (136, -13), (128, -13), (120, -13), (145, -42), (110, -55), (90, -55), (70, -55), (50, -55)]:
    u, v = np.radians([az, el]); best = np.maximum(best, x * np.cos(v) * np.cos(u) + y * np.cos(v) * np.sin(u) + z * np.sin(v))
keep = np.clip((best + .16) / .10, 0, 1)
def quiet(m): return m * keep + gaussian_filter(m, 12) * (1 - keep)

sx, sy, al, hh = (small(m, 4096) for m in (sx, sy, al, hh))
hh = gaussian_filter(hh, .8)
relief = np.clip(hh - gaussian_filter(hh, 130), -HEIGHT, HEIGHT)
hollow = np.clip((gaussian_filter(hh, 9) - hh) * .55, -.5, .7) + np.clip((gaussian_filter(hh, 2.2) - hh) * .9, -.4, .6)
lo, hi = np.percentile(al[z > .05], [1, 99.5]); print('ground', lo, hi)
ground = np.clip((al - lo) / (hi - lo), 0, 1) ** .8 * .86 + .08
ground = np.clip(ground * (1 - .34 * hollow), 0, 1)
code = lambda g: .5 + .5 * np.sign(g) * np.sqrt(np.clip(np.abs(g) / SLOPE, 0, 1))
print('slope 99.9 %', np.percentile(np.abs(sx), 99.9))

OUT.mkdir(exist_ok=True)
for tag, big, half in (('l', 4096, 2048), ('s', 2560, 1280)):
    for name, m, size, q in (('slope-x', code(quiet(sx)), big, 40), ('slope-y', code(quiet(sy)), big, 40),
                             ('height', relief / HEIGHT * .5 + .5, half, 62), ('ground', quiet(ground), half, 50)):
        im = Image.fromarray((np.clip(small(m.astype('f4'), size), 0, 1) * 255 + .5).astype('u1'))
        f = OUT / f'{name}-{tag}.avif'
        im.save(f, quality=q, speed=4); print(f.name, f.stat().st_size)
