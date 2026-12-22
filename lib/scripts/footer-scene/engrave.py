"""The engraver. Takes the data of a scene and cuts lines: ruled in each surface's own directions, swelling in shadow, crossed in the dark,
broken into dashes and dots in the light, with outlines that thicken on the shadow side. Works a few times larger than the picture, then prints it down."""
import numpy as np, cv2, math
from numba import njit, prange

UP, ALONG, DOME, ROOF, PLAIN, GLASS, CLOTH, SKIN, MAIL, HAIR, LAND, METAL, BRICK, DARK, GOLD, TRIM, MASK, NIGHT, STAFF = range(19)

@njit(cache=True)
def h2(i, j):
    n = (i * 374761393 + j * 668265263) & 0xFFFFFFFF; n = ((n ^ (n >> 13)) * 1274126177) & 0xFFFFFFFF; return ((n ^ (n >> 16)) & 0xFFFF) / 65535.0

@njit(cache=True)
def noise1(line, x):
    i = math.floor(x); f = x - i; f = f * f * f * (f * (f * 6 - 15) + 10); a = h2(int(line), int(i)); b = h2(int(line), int(i) + 1); return a + (b - a) * f

@njit(cache=True)
def step(a, b, x):
    t = (x - a) / (b - a); t = 0.0 if t < 0 else 1.0 if t > 1 else t; return t * t * (3 - 2 * t)

@njit(cache=True, parallel=True)
def slopes(c, part, solid, jump):
    """How fast a coordinate changes from pixel to pixel, measured only inside one surface."""
    H, W = c.shape; gx = np.zeros((H, W), np.float32); gy = np.zeros((H, W), np.float32)
    for y in prange(H):
        for x in range(W):
            if not solid[y, x]: continue
            p = part[y, x]; v = c[y, x]
            for ax in range(2):
                best = 1e9; val = 0.0
                for s in (-1, 1):
                    yy = y + (s if ax else 0); xx = x + (0 if ax else s)
                    if 0 <= yy < H and 0 <= xx < W and solid[yy, xx] and part[yy, xx] == p:
                        d = (c[yy, xx] - v) * s
                        if abs(d) < abs(best) : best = d; val = d
                if abs(val) > jump: val = 0.0
                if ax: gy[y, x] = val
                else: gx[y, x] = val
    return gx, gy

@njit(cache=True, parallel=True)
def rule(coord, along, gx, gy, dark, gap, solid, ss, seed, wob, wmin, brk, jitter, scale):
    """One family of lines. coord counts across the lines, along runs down them (both in metres), dark is how much of the paper to cover."""
    H, W = coord.shape; out = np.zeros((H, W), np.float32); lap = 1.0 / ss
    for y in prange(H):
        for x in range(W):
            if not solid[y, x]: continue
            c = dark[y, x]
            if c <= 0.004: continue
            g = math.hypot(gx[y, x], gy[y, x])
            if g < 1e-9: continue
            if gap[y, x] > 0:
                want = 1.0 / (gap[y, x] * ss * g)               # lines per metre that give the wished gap on paper
                k = math.log2(want); n = math.floor(k); f = k - n; dens = 2.0 ** (n + 1)
            else: f = 0.0; dens = 2.0                           # fixed lines: one for every whole number, such as a course of stone
            s = along[y, x] * scale
            q = coord[y, x] * dens
            q += wob * (noise1(int(math.floor(q + .5)) + seed, s / 46.0) - .5 + .35 * (noise1(int(math.floor(q + .5)) + seed + 77, s / 15.0) - .5))
            j = math.floor(q + .5); weight = 1.0
            if j % 2: weight = step(.30, .85, f)
            if weight <= 0: continue
            real = 1.0 / (g * dens * ss)                         # the true gap here, in picture pixels, between fine lines
            gapnow = real * (2.0 if f < .30 else 2.0 - step(.30, .85, f))
            wide = c * gapnow * weight * (1.0 + jitter * (noise1(int(j) + seed + 9, s / 24.0) - .5) + jitter * .6 * (h2(int(j), seed) - .5))
            # too thin to print: the line is cut into dashes, and the dashes into dots
            if wide < wmin:
                need = wide / wmin; a = noise1(int(j) + seed + 31, s / brk); b = noise1(int(j) + seed + 57, s / (brk * .23)); a = .68 * a + .32 * b
                cutoff = .5 + (need - .5) * .72
                if a > cutoff: continue
                wide = wmin * min(1.0, .55 + 3.0 * (cutoff - a))
            d = abs(q - j) * real                                # distance to the middle of the line
            v = (wide * .5 - d) / lap + .5
            if v > 0: out[y, x] = 1.0 if v > 1 else v
    return out

@njit(cache=True, parallel=True)
def find_edges(depth, face, part, mat, solid, view, jump, crease):
    """0 none, else the strength of the outline that belongs on this pixel. Outlines sit on the nearer thing."""
    H, W = depth.shape; sil = np.zeros((H, W), np.uint8); cre = np.zeros((H, W), np.uint8)
    for y in prange(1, H - 1):
        for x in range(1, W - 1):
            if not solid[y, x]: continue
            for dy, dx in ((0, 1), (1, 0), (0, -1), (-1, 0)):
                yy = y + dy; xx = x + dx
                if not solid[yy, xx]: sil[y, x] = 2; continue
                dd = depth[yy, xx] - depth[y, x]
                n = face[y, x]; m = face[yy, xx]; same = n[0] * m[0] + n[1] * m[1] + n[2] * m[2]
                if dd > jump * (1.0 + 2.5 * (1.0 - min(1.0, abs(n[1]) * 2.0))): sil[y, x] = max(sil[y, x], 2 if dd > jump * 8 else 1)
                elif same < crease and dd >= -jump and (dy + dx > 0 or dd > 0): cre[y, x] = 1
    return sil, cre

def warp(shape, amount, size, seed):
    """The hand is never perfectly steady: a slow drift of a fraction of a pixel."""
    r = np.random.default_rng(seed); H, W = shape; g = r.normal(size=(2, int(H / size) + 3, int(W / size) + 3)).astype(np.float32); return [cv2.resize(cv2.GaussianBlur(a, (0, 0), 1.0), (W, H), interpolation=cv2.INTER_CUBIC) * amount * 2.4 for a in g]

def within(img, part, solid, sigma):
    """Blur that does not leak over the edge of a surface: noise goes, shapes stay."""
    if sigma <= 0: return img
    k = int(sigma * 2) | 1; g = cv2.GaussianBlur; key = (part.astype(np.float32) * 7.77) % 97; a = img.astype(np.float32); w = solid.astype(np.float32)
    # a light bilateral on the surface number and the value
    j = np.dstack([key, key, key]).astype(np.float32); return cv2.ximgproc.jointBilateralFilter(j, a, 2 * k + 1, 1.0, sigma) if hasattr(cv2, "ximgproc") else cv2.bilateralFilter(a, 2 * k + 1, .18, sigma)

DEFAULT = dict(ss=3, gap=5.2, wob=.16, wmin=1.15, brk=34.0, jitter=.30, scale=30.0, ambient=.40, seed=1, jump=.35, crease=.72, sil=2.0, inner=1.35, fold=1.05, hand=.4, deep=.80, bounce=.06, reach=14.0, glow=1.35, rim=1.7, light=.30)

def tone(d, o):
    """Light on the stone, as an engraver sorts it: bare paper, half tone, shadow, black."""
    sun = np.clip(within(d["sun"], d["part"], d["solid"], o["ss"] * .9), 0, 1.05); ao = np.clip(within(d["ao"], d["part"], d["solid"], o["ss"] * 1.2), 0, 1)
    z = d["place"][..., 2]; back = o["bounce"] * np.exp(-np.maximum(z, 0) / o["reach"]) * ao          # sand throws light back up into the shadow
    lum = o["ambient"] * ao ** 1.4 + back * (1 - sun) + (1 - o["ambient"]) * np.clip(sun * o["glow"], 0, 1) * (.6 + .4 * ao)
    return np.clip(1 - lum, 0, 1), sun, ao

def cut(d, families, **kw):
    """families(d, dark, o) -> list of (coordinate, along, cover, gap factor, seed). Returns ink 0..1 and the solid shape, at working size."""
    o = {**DEFAULT, **kw}; ss = o["ss"]; H, W = d["part"].shape; solid = d["solid"]
    if o["hand"] > 0:
        dx, dy = warp((H, W), o["hand"] * ss, 46 * ss, o["seed"] + 5); X, Y = np.meshgrid(np.arange(W, dtype=np.float32), np.arange(H, dtype=np.float32)); mx, my = X + dx, Y + dy
        near = lambda a: cv2.remap(a, mx, my, cv2.INTER_NEAREST, borderMode=cv2.BORDER_REPLICATE)
        d = {k: (near(v.astype(np.float32)).astype(v.dtype) if v.dtype in (np.int32, bool) else near(v)) if hasattr(v, "shape") else v for k, v in d.items()}; solid = d["solid"]
    dark, sun, ao = tone(d, o); d["sunny"] = sun; d["open"] = ao
    ink = np.zeros((H, W), np.float32)
    for coord, along, cover, gap, seed in families(d, dark, o):
        gx, gy = slopes(coord.astype(np.float32), d["part"], solid, 2.0)
        a = rule(coord.astype(np.float32), along.astype(np.float32), gx, gy, np.clip(cover, 0, .92).astype(np.float32), (np.ones((H, W), np.float32) * o["gap"] * gap).astype(np.float32) if np.ndim(gap) or gap > 0 else np.zeros((H, W), np.float32), solid, ss, int(seed + o["seed"] * 101), o["wob"], o["wmin"], o["brk"], o["jitter"], o["scale"])
        ink = 1 - (1 - ink) * (1 - a)
    ink = np.maximum(ink, step_v(o["deep"], o["deep"] + .05, d.get("tone", dark)) * (d["mat"] != GOLD)); line, edge = outline(d, dark, o)
    # a clean bright edge inside every dark shape, so it stands off a black sky and off its own shadow
    rim = o["rim"](d) if callable(o["rim"]) else o["rim"]
    if np.any(rim): ink = ink * (1 - np.clip((rim + o["sil"] * .5 - edge) * ss + .5, 0, 1) * step_v(.45, .7, d.get("tone", dark)))
    pole = d["mat"] == STAFF
    if pole.any(): line = np.maximum(line, np.where(pole, 0, np.clip((2.6 - cv2.distanceTransform((~pole).astype(np.uint8), cv2.DIST_L2, 5) / ss) * ss + .5, 0, 1)))          # the staff stays clear of what it crosses
    return np.maximum(ink, line) * solid, solid, d

def step_v(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)

def outline(d, dark, o):
    ss = o["ss"]; depth = d["place"] @ np.array(o.get("into", (0, 1, 0)), np.float32); sil, cre = find_edges(depth.astype(np.float32), d["face"].astype(np.float32), d["part"], d["mat"], d["solid"], 0, o["jump"], o["crease"])
    H, W = sil.shape; near = cv2.GaussianBlur(dark, (0, 0), ss * 1.6); wob = cv2.resize(np.random.default_rng(o["seed"]).random((H // (ss * 14) + 2, W // (ss * 14) + 2)).astype(np.float32), (W, H), interpolation=cv2.INTER_CUBIC); out = np.zeros((H, W), np.float32)
    skyline = sil == 2
    if "below" in o: skyline = skyline & (d["place"][..., 2] < o["below"])
    for mask, wide, thin in ((skyline, o["sil"], .62), (sil == 1, o["inner"], .55), ((cre > 0) & (sil == 0) & ~np.isin(d["mat"], (STAFF, GOLD)), o["fold"], .35)):
        if "noline" in o: mask = mask & (d["mat"] != o["noline"])
        if wide <= 0 or not mask.any(): continue
        dist = cv2.distanceTransform((~mask).astype(np.uint8), cv2.DIST_L2, 5) / ss
        w = wide * (thin + (1 - thin) * step_v(.12, .62, near)) * (.78 + .44 * wob)
        if wide == o["fold"]: w = np.where((near < .16) & (wob < .45), 0, w)      # in full light a fold is only hinted at
        out = np.maximum(out, np.clip((w * .5 - dist) * ss + .5, 0, 1))
    far = cv2.distanceTransform((sil != 2).astype(np.uint8), cv2.DIST_L2, 5) / ss; return out, np.where(d["mat"] == GLASS, 99, far)

BLACK, CREAM, GILT = (0x0A, 0x0A, 0x08), (0xEF, 0xE7, 0xD8), (0xC8, 0xA9, 0x7E)

def print_down(ink, solid, ss, gold=None):
    """Prints the working size down to the picture. Every pixel is one ink or the other, or nothing: 0 nothing, 1 cream, 2 black, 3 gold."""
    H, W = ink.shape; H -= H % ss; W -= W % ss; f = lambda a: cv2.resize(a[:H, :W].astype(np.float32), (W // ss, H // ss), interpolation=cv2.INTER_AREA)
    a = f(solid); i = f(ink) / np.maximum(a, 1e-4); out = np.where(a < .5, 0, np.where(i > .5, 2, 1)).astype(np.uint8)
    if gold is not None: g = f(gold) / np.maximum(a, 1e-4); out = np.where((out == 1) & (g > .5), 3, out)
    return out

def colour(p, sky): return np.array([sky, CREAM, BLACK, GILT], np.uint8)[p]

def shade(t, light, full=.66):
    """How much of the paper the first lines cover: nothing at all in the light, then quickly more."""
    return np.clip((t - light) / (full - light), 0, 1) ** 1.1 * .62

def stone(d, dark, o):
    """Buildings. Upright strokes carry the shade of a wall, level ones its mouldings; domes are ruled round. Lit stone stays bare paper.
    In shadow a second set crosses at a sharp angle, never square; past that the plate goes black."""
    u, v = d["rule"][..., 0], d["rule"][..., 1]; m = d["mat"]; t = dark; brick = m == BRICK; band = brick & (np.mod(d["place"][..., 2], 1.5) < .55)
    wall, level, dome, glass, metal = (m == UP) | brick | (m == TRIM), (m == ALONG), (m == DOME) | (m == ROOF), (m == GLASS), (m == METAL)
    t = np.where(glass, np.clip(t * 1.1 + .22, 0, 1), t); t = np.where(brick, t + np.where(band, .10, -.03) * step_v(.24, .40, t), t); lit = d["face"] @ -np.array(o["sun"], np.float32) > .12; t = np.where(m == TRIM, np.where(lit, np.minimum(t, .22), np.clip(t - .16, 0, .60)), t); t = np.where(metal, np.minimum(t, .40), t); d["tone"] = t
    near = 1.10 - .22 * step_v(.35, .8, t); first = shade(t, o["light"]); second = np.clip((t - .62) * 1.9, 0, .5); up = wall | glass | metal; a, b = .52, .85; z = d["place"][..., 2]
    return [(u, v, first * up, near, 1), (u * b + v * a, v * b - u * a, second * up, 1.0, 2), (v, u, first * level, .95 * near, 4), (v * b + u * a, u * b - v * a, second * level, 1.0, 5),
            (v, u, first * dome, near, 6), (v * b + u * a, u * b - v * a, second * dome, 1.0, 7), (z / o.get("course", 1.25), u, np.where((m == UP) & (t < .36), .035, 0), -1, 8)]

FILL = np.array((-.66, -.50, .56), np.float32); FILL /= np.linalg.norm(FILL)
def rider(d, dark, o):
    """Horse, cloth, mail and man. The light stands behind him: it catches every upper edge; the side we see is drawn by a weak light from the open sand on our left."""
    u, v = d["rule"][..., 0], d["rule"][..., 1]; m = d["mat"]; n = d["face"]; ao = d["open"]; z = d["place"][..., 2]; is_ = lambda *k: np.isin(m, k)
    soft = np.clip(n @ FILL, 0, 1); lum = np.clip(d["sunny"] * 2.2, 0, 1) * .9 + (.90 * soft ** .85 + .10) * (.25 + .75 * np.clip(ao * 1.25, 0, 1)); t = np.clip(1.04 - lum, 0, 1)
    skin = m == SKIN; t = np.where(m == CLOTH, t * .80, t); t = np.where(skin, np.clip(t * .86 + .36 * step_v(1.05, .55, z) * o.get("socks", 1), 0, 1), t)          # a grey horse, dark in the legs
    t = np.where(m == DARK, .30 + .74 * t, t); t = np.where(m == HAIR, .66 + .5 * np.clip(t - .30, -.6, 1), t); t = np.where(m == TRIM, np.where(t > .72, .50, t * .45), t); t = np.where(m == MASK, np.clip((t - .42) * 1.1, 0, .66), t); t = np.where(m == MAIL, np.clip(.40 + .55 * t, 0, .9), t); t = np.where(is_(GOLD, STAFF), 0, t); t = np.where(is_(NIGHT, GLASS), 1, t); d["tone"] = t
    first = shade(t, o["light"]); second = np.clip((t - .66) * 1.8, 0, .5); a, b = .5, .87; line = is_(CLOTH, DARK, HAIR, TRIM); round_ = is_(SKIN, METAL, MASK)
    row = v / .036; ring = np.abs(np.mod(u / .042 + .5 * (np.floor(row) % 2), 1) - .5); links = np.where(m == MAIL, np.clip(t * 1.2 - .08 - .9 * np.maximum(0, ring - .28), 0, .8), 0)
    return [(u, v, first * line, 1.0, 1), (u * b + v * a, v * b - u * a, second * line, 1.0, 2), (v, u, first * round_, .92, 3), (v * b + u * a, u * b - v * a, second * round_, 1.0, 4), (row, u, links, -1, 5)]

def on_sky(p, sky=BLACK): return colour(p, sky)
