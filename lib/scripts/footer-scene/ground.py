"""The night desert: dunes from numbers, seen through one camera, ruled in cream on black with lines that follow the sand and swell where light falls."""
import math
import cv2
import numpy as np
from numba import njit, prange

EYE, LENS = 1.25, 2990.0          # metres above the sand; pixels per metre at one metre


@njit(cache=True)
def pick(i, j):
    n = (i * 374761393 + j * 668265263) & 0xFFFFFFFF
    n = ((n ^ (n >> 13)) * 1274126177) & 0xFFFFFFFF
    return ((n ^ (n >> 16)) & 0xFFFF) / 65535.0


@njit(cache=True)
def wander(line, x):
    i = math.floor(x)
    f = x - i
    f = f * f * f * (f * (f * 6 - 15) + 10)
    a = pick(int(line), int(i))
    return a + (pick(int(line), int(i) + 1) - a) * f


def bump(x, a, b, soft):
    s = lambda t: np.clip(t, 0, 1) ** 2 * (3 - 2 * np.clip(t, 0, 1))
    return s((x - a) / soft) * (1 - s((x - b + soft) / soft))


def dune(x, y, at, high, face, back, a, b, soft, bend=0.0, seed=0.0):
    """A crest across the view: a steep even face towards us, a long back away from us."""
    middle, wide = (a + b) / 2, b - a
    crest = at + bend * ((x - middle) / wide) ** 2 + 1.5 * np.sin(x / wide * 9 + seed)
    e = bump(x, a, b, soft) * (1 + 0.05 * np.sin(x / wide * 14 + seed * 2))
    s = crest - y
    f = np.where(s > 0, np.clip(1 - s / (face * np.maximum(e, 0.15)), 0, 1), np.exp(-((s / back) ** 2)))
    return high * e * f * f * (3 - 2 * f)


def heights(dunes, ripple):
    r = np.random.default_rng(4)
    waves = [(r.uniform(0, 2 * math.pi), 2.2 * 1.9**k, r.uniform(0, 6)) for k in range(5)]

    def height(x, y):
        z = np.zeros_like(x)
        for d in dunes:
            z = np.maximum(z, dune(x, y, *d))
        for a, q, p in waves:
            z = z + ripple * q**0.8 * np.sin((x * math.cos(a) + y * math.sin(a)) / q * 2 + p) * np.clip(1.2 - y / 120, 0, 1)
        return z

    return height


@njit(cache=True, parallel=True)
def sweep(Y, Z, D, H):
    """For every pixel, which slice of the land is seen there."""
    n, W = Y.shape
    z = np.zeros((H, W), np.float32)
    d = np.zeros((H, W), np.float32)
    for x in prange(W):
        top = float(H)
        for k in range(1, n):
            y1 = Y[k, x]
            if y1 >= top:
                continue
            y0 = max(Y[k - 1, x], y1 + 1e-6)
            for y in range(max(0, int(math.ceil(y1))), min(H, int(math.ceil(top)))):
                t = min(1.0, max(0.0, (y0 - y) / (y0 - y1)))
                z[y, x] = Z[k - 1, x] + (Z[k, x] - Z[k - 1, x]) * t
                d[y, x] = D[k - 1] + (D[k] - D[k - 1]) * t
            top = y1
    return z, d


@njit(cache=True, parallel=True)
def rule(coord, along, cover, gap, ss, seed):
    """One family of lines. They keep their distance on paper, split where they spread, and break into dashes and dots as the light goes."""
    H, W = coord.shape
    out = np.zeros((H, W), np.float32)
    for y in prange(1, H - 1):
        for x in range(1, W - 1):
            c = cover[y, x]
            if c <= 0.045:
                continue
            gx = (coord[y, x + 1] - coord[y, x - 1]) / 2
            gy = (coord[y + 1, x] - coord[y - 1, x]) / 2
            g = math.hypot(gx, gy)
            if g < 1e-9 or g > 5:
                continue
            k = math.log2(1.0 / (gap * ss * g))
            n = math.floor(k)
            f = k - n
            dens = 2.0 ** (n + 1)
            s = along[y, x]
            q = coord[y, x] * dens
            q += 0.2 * (wander(int(math.floor(q + 0.5)) + seed, s / 46) - 0.5)
            j = math.floor(q + 0.5)
            fade = min(1.0, max(0.0, (f - 0.3) / 0.55))
            fade = fade * fade * (3 - 2 * fade)
            weight = fade if j % 2 else 1.0
            real = 1.0 / (g * dens * ss)
            wide = c * real * (2.0 - fade) * weight * (1 + 0.35 * (wander(int(j) + seed + 9, s / 24) - 0.5) * 2)
            if wide < 0.8:
                a = 0.68 * wander(int(j) + seed + 31, s / 80) + 0.32 * wander(int(j) + seed + 57, s / 24)
                cut = 0.5 + (wide / 0.8 - 0.5) * 0.75
                if a > cut:
                    continue
                wide = 0.8 * min(1.0, 0.5 + 3 * (cut - a))
            v = (wide * 0.5 - abs(q - j) * real) * ss + 0.5
            if v > 0:
                out[y, x] = min(1.0, v)
    return out


def view(height, W, H, horizon, near, far, tone, ss=2, gap=4.6):
    """The land between two distances: how much cream lies on every pixel, and where there is land at all."""
    w, h = W * ss, H * ss
    D = np.exp(np.linspace(math.log(near), math.log(far), 1500))
    sx = (np.arange(w) - w / 2) / ss / LENS
    X = sx[None] * D[:, None]
    Z = height(X, np.repeat(D[:, None] - 13, w, 1))
    Y = (horizon + (EYE - Z) / D[:, None] * LENS) * ss
    z, d = sweep(Y.astype(np.float32), Z.astype(np.float32), D.astype(np.float32), h)
    land = d > 0
    d_ = np.where(land, d, 1)
    x = sx[None] * d_
    y = d_ - 13
    e = 0.05 + d_ * 0.002
    nx = -(height(x + e, y) - height(x - e, y)) / (2 * e)
    ny = -(height(x, y + e) - height(x, y - e)) / (2 * e)
    n = np.stack([nx, ny, np.ones_like(nx)], -1)
    n /= np.linalg.norm(n, axis=-1, keepdims=True)
    cover = np.clip(tone(x, y, z, n, d_), 0, 0.92) * land
    steep = np.hypot(nx, ny) > 0.10
    s = (x * LENS / d_).astype(np.float32)
    lines = rule((z + 0.03 * x + 0.012 * y).astype(np.float32), s, (cover * steep).astype(np.float32), gap, ss, 1)
    level = rule((np.log(d_) * 9).astype(np.float32), s, (cover * ~steep).astype(np.float32), gap, ss, 2)
    small = lambda a: cv2.resize(a.astype(np.float32), (W, H), interpolation=cv2.INTER_AREA)
    return small(np.maximum(lines, level)), small(land)
