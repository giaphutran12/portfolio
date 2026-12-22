"""The desert: low dunes with sharp crests, a far line of hills, one camera. Distances in metres; the king stands at y = 0, the eye 13 m before him."""
from mesh import *
FAR, EYE, PPM = 13.0, 1.25, 230.0
def hump(x, a, b, soft): return np.clip((x - a) / soft, 0, 1) ** 2 * (3 - 2 * np.clip((x - a) / soft, 0, 1)) * (1 - np.clip((x - b + soft) / soft, 0, 1) ** 2 * (3 - 2 * np.clip((x - b + soft) / soft, 0, 1)))
def dune(x, y, y0, H, face, back, a, b, soft, bend=0.0, wave=0.0, seed=0.0):
    """A crest running across the view: a steep even face towards us, a long back away from us."""
    c = y0 + bend * ((x - (a + b) / 2) / (b - a)) ** 2 + wave * np.sin(x / (b - a) * 9 + seed); e = hump(x, a, b, soft) * (1 + .12 * np.sin(x / (b - a) * 14 + seed * 2)); s = c - y; f = np.where(s > 0, np.clip(1 - s / (face * np.maximum(e, .15)), 0, 1), np.exp(-((s / back) ** 2))); f = np.where((s > 0) & (f < .25), f * f * 2 + .125 * (f > 0) * (f / .25) * 1.0 * f * 4 * 0 + f * f * 2, f); return H * e * f
def height(x, y):
    z = np.zeros_like(x)
    for d in ((34, 2.5, 9, 26, -46, -2.2, 24, 10, 1.5, .5), (46, 2.9, 11, 30, 3.0, 62, 26, 8, 2.0, 2.2), (78, 4.6, 16, 40, -110, -12, 44, 14, 3.0, 1.1), (96, 5.2, 18, 45, 10, 130, 50, -12, 3.0, 3.3), (15.5, .62, 3.6, 9, 3.6, 17, 5, 3, .5, .8), (11.0, .50, 3.0, 8, -15, -4.6, 5, 2.5, .4, 2.0), (150, 4.5, 30, 60, -60, 90, 60, 20, 5, .3)): z = np.maximum(z, dune(x, y, *d))
    far = np.clip((y - 420) / 300, 0, 1); z = z + far * (10 + 9 * np.abs(np.sin(x / 95 + 1)) ** 1.5 + 7 * np.abs(np.sin(x / 41 + 2)) + 3 * np.abs(np.sin(x / 17)))
    r = np.random.default_rng(4)
    for k in range(5): a = r.uniform(0, 2 * math.pi); q = 2.2 * 1.9 ** k; z = z + .010 * q ** .8 * np.sin((x * math.cos(a) + y * math.sin(a)) / q * 2 + r.uniform(0, 6)) * np.clip(1.2 - y / 200, 0, 1)
    return z
def land(across=4800):
    s = Stone(); s.new(); nx, ny = 1300, 900; sx = np.linspace(-1.25, 1.25, nx); dist = np.exp(np.linspace(math.log(5.0), math.log(900), ny)); X = sx[None] * dist[:, None] * (across / 2 / (PPM * FAR)) * .92; Y = np.repeat(dist[:, None] - FAR, nx, 1); Z = height(X, Y); gx = np.gradient(Z, axis=1) / np.maximum(np.gradient(X, axis=1), 1e-6)
    s.sheet(np.dstack([X, Y, Z]), np.dstack([X, Y]), LAND, True); return s
