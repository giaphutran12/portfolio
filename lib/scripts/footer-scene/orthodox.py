"""The great church on the left. Cross-in-square plan, 34 m a side, three apses towards the desert, a gallery round it with chapels at the corners,
nine domes on tall drums. Its own building: the plan is Middle Byzantine, the gabled bays and helmet domes are Slavic, the striped brick is Constantinople's."""
from mesh import *
from scipy.interpolate import PchipInterpolator


s = Stone(); pi = math.pi; CROSSES = []

def helmet(r, h, bulge=.05, tip=.10, n=40):
    t = np.array([0, .10, .22, .38, .54, .70, .83, .92, .97, 1.0]); q = np.array([1, 1 + bulge * .85, 1 + bulge, 1 + bulge * .55, .925, .755, .53, .29, .13, .05]); T = np.linspace(0, 1, n) ** .9; f = PchipInterpolator(t, q)
    return [(r * float(f(x)), h * x) for x in T]

def cross(x, y, z, h, turn=0.0):
    """The small cross that belongs on a dome: upright, arm, and the slanted foot of the Slavic church."""
    CROSSES.append((x, y, z, h, 1)); a = max(.075, h * .034); c, k = math.cos(turn), math.sin(turn); P = lambda u, v: (x + u * c, y + u * k, z + v)
    for p, q in (((0, 0), (0, h)), ((-h * .26, h * .66), (h * .26, h * .66)), ((-h * .13, h * .84), (h * .13, h * .84)), ((-h * .14, h * .36), (h * .14, h * .24))): s.sweep([P(*p), P(*q)], a, 6, METAL)
    for u, v in ((-h * .26, h * .66), (h * .26, h * .66), (0, h)): s.ball(*P(u, v), a * 1.7, METAL, 8)

def finial(x, y, z, r, h, turn):
    s.lathe([(r * .9, 0), (r, .2 * r), (r * .55, .7 * r), (r * .4, 1.6 * r), (r * .75, 1.9 * r), (r * .3, 2.3 * r), (r * .22, 3 * r)], x, y, z, 14, METAL); s.ball(x, y, z + 3.6 * r, r * .85, METAL, 14); cross(x, y, z + 4.3 * r, h, turn)

CORNICE = [(0, 0), (.12, .06), (.16, .22), (.36, .34), (.40, .58), (.56, .70), (.58, .92), (0, 1.06)]
SILL = [(0, 0), (.14, .05), (.16, .22), (0, .30)]
def scaled(p, k): return [(a * k, b * k) for a, b in p]

def arcature(u0, u1, v, w, k=1.0, d=0.0):
    """A row of little blind arches hanging under a cornice, with teeth above them."""
    n = max(1, round((u1 - u0) / w)); w = (u1 - u0) / n; h = w * .95
    s.slab(rect(u0, v, u1, v + h).difference(unary_union([round_arch(u0 + (i + .5) * w, v - .1, w * .68, h * .80 + .1, 8) for i in range(n)])), d, d + .20 * k, ALONG)
    m = n * 2
    for i in range(m): s.slab(rect(u0 + (i + .25) * w / 2, v + h, u0 + (i + .75) * w / 2, v + h + .30 * k), d, d + .26 * k, ALONG)
    return v + h + .30 * k

def light(cx, v0, w, h, d=-.7, bars=True, order=2, step=.16, hood=True):
    """What stands in and around an arched window: dark glass, a small column with two arches, brick rings, a sill."""
    s.slab(round_arch(cx, v0, w, h), d - .05, d, GLASS)
    if bars and w > 1.3:
        s.rod([(cx, v0), (cx, v0 + h - w * .62)], .09 * w ** .5, d + .16); r = w * .25; top = v0 + h - w * .5
        for q in (-1, 1): s.slab(round_arch(cx + q * w / 4, v0, w / 2, h - w * .42, 10).difference(round_arch(cx + q * w / 4, v0 - .1, w / 2 - .24, h - w * .42 - .05, 10)), d, d + .2, ALONG)
        s.slab(ring(cx, top + w * .13, w * .10, w * .10 + .13, 20), d, d + .18, ALONG)
    for k in range(order): a = .18 + .30 * k; s.slab(round_arch(cx, v0 + h - w / 2 - .2, w + 2 * (a + .26), w / 2 + a + .26 + .2).difference(round_arch(cx, v0 - 1, w + 2 * a, h + a + 1)), 0, step * (k + 1), ALONG)
    if hood: s.cornice(cx - w / 2 - .5, cx + w / 2 + .5, v0 - .34, SILL)

def wall(poly, holes, thick=.9, mat=BRICK): s.slab(poly.difference(unary_union(holes)) if holes else poly, -thick, 0, mat, side=ALONG)

def drum_and_dome(x, y, z, r, h, n, dome_h, seg, cr, turn, fancy=False, foot=1.0):
    per = 2 * pi * r; w = per / n; s.at = drum(x, y, z, r, turn); s.curved = max(.22, w / 6)
    ww = w * .46; wh = h * .66; v0 = h * .13
    s.cornice(0, per, -.1, [(0, 0), (.45 * foot, 0), (.45 * foot, .5 * foot), (.2 * foot, .8 * foot), (0, .9 * foot)], ends=False)
    wall(rect(0, 0, per, h), [round_arch((i + .5) * w, v0, ww, wh, 10) for i in range(n)], .55); s.slab(rect(0, 0, per, h), -.7, -.6, GLASS)
    for i in range(n):
        c = (i + .5) * w; s.rod([(c, v0), (c, v0 + wh - ww * .5)], .055 * ww + .03, -.42)
        for k in range(2 if fancy else 1): a = .07 * w + .11 * w * k; s.slab(round_arch(c, v0 + wh * .45, ww + 2 * (a + .09 * w), wh * .55 + a + .09 * w, 10).difference(round_arch(c, v0, ww + 2 * a, wh + a, 10)), 0, .07 * w ** .5 * (k + 1) + .05, ALONG)
        s.rod([(i * w, .5), (i * w, h * .74)], .065 * w + .03, .05, 7); s.box(i * w - .13 * w, i * w + .13 * w, h * .74, h * .79, 0, .2 * w ** .5, ALONG)
    top = arcature(0, per, h * .86 if fancy else h * .88, w / (4 if fancy else 2), .55 * foot)
    s.cornice(0, per, top, scaled(CORNICE, .8 * foot), ends=False); zt = z + top + .84 * foot; s.curved = None
    if fancy:       # a wavy brow over every window, as on the churches of the Bosporus
        s.at = drum(x, y, zt - .15, r + .25, turn); s.curved = .3
        for i in range(n): s.slab(round_arch((i + .5) * w, 0, w * .92, w * .52, 10), -.8, .28, ALONG); s.slab(round_arch((i + .5) * w, 0, w * .62, w * .34, 8), .28, .34, UP)
        s.curved = None
    s.lathe(helmet(r * 1.05, dome_h, .035 if fancy else .11), x, y, zt, seg, DOME, wave=lambda a, t: 1 + (.020 if fancy else .03) * abs(math.cos((a - turn) * n / 4)) ** 14 * (1 - .6 * t))
    pr = helmet(r * 1.05, dome_h, .035 if fancy else .11, n=22)        # lead ribs, one over every pier
    for i in range(n):
        a = turn + i * 2 * pi / n; s.sweep([(x + (q + .03) * math.cos(a), y + (q + .03) * math.sin(a), zt + h2) for q, h2 in pr[:-1]], np.linspace(.17 if fancy else .10, .05, len(pr) - 1), 5, DOME)
    finial(x, y, zt + dome_h * .985, .085 * r + .10, cr, TURN); return zt + dome_h

TURN = -math.radians(30)          # the crosses face the viewer once the church is turned

def vault(at, cx, v, r, d0, d1, over=.35):
    """The round roof that runs inwards behind a gable."""
    s.at = at; s.new(); a = np.linspace(0, pi, 25); ds = np.linspace(d0, d1, 9); q = r + over
    R = np.array([[(cx + q * math.cos(x), v + q * math.sin(x), d) for d in ds] for x in a]); U = np.array([[(d, q * x) for d in ds] for x in a]); s.sheet(s.put(R), U, ROOF, True)

def gable_wall(at, bays, spring, base, deep, east=False):
    """One side of the cube: bays between flat piers, each ending in a round gable with its vault behind."""
    s.at = at
    for u0, u1 in bays:
        c, w = (u0 + u1) / 2, u1 - u0; r = w / 2 - .55; holes = []; big = w > 9
        body = unary_union([rect(u0, base, u1, spring), round_arch(c, spring - 1, w - 1.1, r + 1, 28)])
        if east: holes += [] if big else [round_arch(c + q * 2.0, spring + .35, 1.15, 2.5 if q else 3.1) for q in (-1, 0, 1)]        # above the side apses only the top of the wall shows
        elif big:
            holes += [round_arch(c, spring - .6, 2.5, 5.2), round_arch(c - 3.4, spring - .6, 1.9, 3.9), round_arch(c + 3.4, spring - .6, 1.9, 3.9)]
            holes += [round_arch(c + q * 3.1, base + (spring - base) * .47, 1.7, 5.0) for q in (-1, 0, 1)]
        else: holes += [round_arch(c, spring - .4, 1.7, 4.0), round_arch(c, base + (spring - base) * .42, 1.6, 5.2)]
        niche = round_arch(c, base + 1.6, w - 2.4, spring + r - 1.3 - base, 28); wall(body.difference(niche), [], .9)
        s.at = shift(at, 0, 0, -.42); wall(niche, holes, .8)
        for h in holes:
            a, b, e, t = h.bounds; light((a + e) / 2, b, e - a, t - b, -.75, True, 2 if e - a > 1.65 else 1, .13, not east)
        s.at = at; s.slab(round_arch(c, spring, w - .5, r + .34, 30).difference(round_arch(c, spring - 1, w - 1.25, r + .92, 30)), -.6, .34, ALONG); s.slab(round_arch(c, spring, w - 1.25, r - .03, 30).difference(round_arch(c, spring - 1, w - 1.75, r + .72, 30)), 0, .16, ALONG)
        s.box(u0 - .02, u0 + .62, base, spring + .2, 0, .42, BRICK); s.box(u1 - .62, u1 + .02, base, spring + .2, 0, .42, BRICK)
        for u in (u0, u1): s.box(u - .75, u + .75, spring - .1, spring + .45, 0, .62, ALONG)
        s.cornice(u0, u1, base + (spring - base) * .36, scaled(CORNICE, .6)); s.at = at; vault(at, c, spring, r, -deep, .2)

def shift(at, du, dv, dd): return lambda u, v, d: at(u + du, v + dv, d + dd)

def apse(x, y, r, h, n, base=0.0, tiers=2, half=pi):
    """A round apse: tall blind arches between thin columns, windows in them, an arcade under the eaves, and its half dome."""
    L = half * r; s.at = drum(x, y, base, r, -pi / 2 - half / 2); s.curved = max(.25, r * .06); w = L / n; holes = []; low = h * .60
    for i in range(n):
        c = (i + .5) * w; holes += [round_arch(c, h * .20, w * .42, h * .33, 10)]
        if tiers > 1: holes += [round_arch(c, h * .655, w * .30, h * .155, 8)]
    wall(rect(0, 0, L, h), holes, .7); s.slab(rect(0, 0, L, h), -.9, -.75, GLASS)
    for i in range(n):
        c = (i + .5) * w; s.slab(round_arch(c, h * .10, w * .97, low - h * .10 + .1, 12).difference(round_arch(c, h * .05, w * .76, low - h * .05 - w * .10, 12)), 0, .24, ALONG); s.slab(round_arch(c, h * .36, w * .60, h * .20, 10).difference(round_arch(c, h * .1, w * .48, h * .455, 10)), 0, .12, ALONG); s.rod([(c, h * .20), (c, h * .48)], .07, -.5)
        if tiers > 1: s.slab(round_arch(c, h * .63, w * .72, h * .215, 10).difference(round_arch(c, h * .60, w * .54, h * .225, 10)), 0, .18, ALONG)
    for i in range(n + 1): s.rod([(i * w, h * .09), (i * w, low - w * .5)], .17, .2, 7); s.box(max(0, i * w - .28), min(L, i * w + .28), low - w * .52, low - w * .52 + .35, 0, .48, ALONG)
    s.cornice(0, L, h * .605, scaled(CORNICE, .55)); s.cornice(0, L, -.02, [(0, 0), (.6, 0), (.6, 1.0), (.3, 1.3), (0, 1.4)]); top = arcature(0, L, h * .89, w / 3, .8); s.cornice(0, L, top, CORNICE); s.curved = None
    a = np.linspace(0, pi / 2, 16); s.lathe([((r + .45) * math.cos(q), (r * .82) * math.sin(q)) for q in a], x, y, base + top + 1.0, 72, DOME, wave=lambda t, q: 1 + .012 * abs(math.cos(t * 9)) ** 20)
    return base + top + 1.0

# ---- the cube
C = 17.0; SPR = 19.5; front = flat(-C, 0, 0, 0); right = flat(C, 0, 0, pi / 2); back = flat(C, 34, 0, pi); left = flat(-C, 34, 0, -pi / 2); BAYS = [(0, 10), (10, 24), (24, 34)]
for at in (front, right, left): gable_wall(at, BAYS, SPR, 0 if at is front else 9.0, 17, at is front)
s.at = lambda u, v, d: (u, v, d + 0 * u); s.slab(rect(-C + .5, .5, C - .5, 33.5), SPR + 3.0, SPR + 3.4, ROOF)
# ---- the apses
apse(0, .4, 6.3, 19.5, 7); apse(-11.6, .2, 3.9, 14.5, 5); apse(11.6, .2, 3.9, 14.5, 5)
# ---- the raised crossing and the great dome
Z = 26.0; K = 8.7
for at in (flat(-K, 17 - K, Z, 0), flat(K, 17 - K, Z, pi / 2), flat(-K, 17 + K, Z, -pi / 2)):
    s.at = at; wall(rect(0, -4, 2 * K, 4.6), [round_arch(K + q * 3.6, .6, 1.5, 3.0) for q in (-1, 0, 1)], .8)
    for q in (-1, 0, 1): light(K + q * 3.6, .6, 1.5, 3.0, -.6, True, 1, .14)
    t = arcature(0, 2 * K, 4.0, .8, .8); s.cornice(-.3, 2 * K + .3, t, CORNICE)
s.at = lambda u, v, d: (u, v, d + 0 * u); s.slab(rect(-K - .3, 17 - K - .3, K + .3, 17 + K + .3), Z + 5.4, Z + 6.0, ROOF)
drum_and_dome(0, 17, Z + 6.0, 7.7, 12.0, 20, 12.4, 160, 3.5, .06, True, 1.25)
# ---- four domes on the corners of the cube
for x, y in ((-11.8, 6.2), (11.8, 6.2), (-11.8, 27.8), (11.8, 27.8)):
    s.at = flat(x - 3.9, y - 3.9, 20, 0)
    for at in (flat(x - 3.9, y - 3.9, 20, 0), flat(x + 3.9, y - 3.9, 20, pi / 2), flat(x - 3.9, y + 3.9, 20, -pi / 2)):
        s.at = at; s.slab(unary_union([rect(0, 0, 7.8, 5.2), round_arch(3.9, 4, 7.0, 4.9, 20)]), -.5, 0, BRICK); s.slab(round_arch(3.9, 5.2, 7.4, 3.9, 20).difference(round_arch(3.9, 4.2, 6.3, 4.4, 20)), -.6, .3, ALONG); vault(at, 3.9, 5.2, 3.4, -3.9, .2, .3)
    drum_and_dome(x, y, 27.4, 3.15, 10.4, 10, 7.2, 80, 2.3, .1, False, .8)
# ---- the gallery round it, open arches on the right, chapels at the corners
G = 8.0; H = 9.4
def loggia(at, length, n):
    s.at = at; w = length / n; holes = [round_arch((i + .5) * w, .9, w * .68, 6.6, 18) for i in range(n)]; wall(rect(0, 0, length, H), holes, 1.0); s.slab(rect(0, 0, length, H), -5.6, -5.5, GLASS)
    for i in range(n):
        c = (i + .5) * w
        for k in range(2): a = .1 + .3 * k; s.slab(round_arch(c, 4, w * .68 + 2 * (a + .24), 3.5 + a + .24, 18).difference(round_arch(c, 0, w * .68 + 2 * a, 7.5 + a, 18)), 0, .14 * (k + 1), ALONG)
        for q in (-1, 1): s.rod([(c + q * w * .335, .9), (c + q * w * .335, 5.0)], .20, -.3, 8); s.box(c + q * w * .335 - .32, c + q * w * .335 + .32, 4.9, 5.4, -.7, .12, ALONG)
    for i in range(n + 1): s.box(max(0, i * w - .35), min(length, i * w + .35), 0, H, 0, .38, BRICK)
    t = arcature(0, length, H - .9, .8, .8); s.cornice(-.2, length + .2, t, CORNICE); s.cornice(0, length, 0, [(0, 0), (.7, 0), (.7, .9), (0, .9)])
    s.new(); R = np.array([[(u, H + 1.1 + 3.6 * k, .55 - 8.3 * k) for u in np.linspace(-.2, length + .2, 5)] for k in np.linspace(0, 1, 5)]); U = np.array([[(u, 9 * k) for u in np.linspace(0, length, 5)] for k in np.linspace(0, 1, 5)]); s.sheet(s.put(R), U, ROOF, False)
loggia(flat(C + G, 7.5, 0, pi / 2), 22.5, 5); loggia(flat(-C - G, 30, 0, -pi / 2), 22.5, 5)
def chapel(x, y, half=4.4, h=12.5, ap=True):
    for at, face in ((flat(x - half, y - half, 0, 0), 0), (flat(x + half, y - half, 0, pi / 2), 1), (flat(x - half, y + half, 0, -pi / 2), 2)):
        s.at = at; w = 2 * half; r = half - .5; body = unary_union([rect(0, 0, w, h - 3.5), round_arch(half, h - 4.5, 2 * r, r + 1, 22)]); holes = [round_arch(half, h * .46, 1.5, 4.4)] if (face or not ap) else []
        wall(body, holes, .7); [light(half, h * .46, 1.5, 4.4, -.6, True, 2, .13) for _ in holes]
        s.slab(round_arch(half, h - 3.5, 2 * r + .7, r + .35, 22).difference(round_arch(half, h - 4.5, 2 * r - .1, r + .95, 22)), -.5, .3, ALONG); s.box(0, .7, 0, h - 3.3, 0, .32, BRICK); s.box(w - .7, w, 0, h - 3.3, 0, .32, BRICK); s.cornice(0, w, h * .36, scaled(CORNICE, .5)); s.cornice(0, w, 0, [(0, 0), (.6, 0), (.6, .9), (0, .9)]); vault(at, half, h - 3.5, r, -half, .2, .3)
    if ap: apse(x, y - half + .3, 2.7, h * .62, 3, 0, 1)
    drum_and_dome(x, y, h + .1, 2.15, 7.0, 8, 4.9, 64, 1.8, .12, False, .62)
for x in (-1, 1): chapel(x * (C + 4.4), 3.4); chapel(x * (C + 4.4), 34.4, ap=False)
# ---- steps
for i in range(3): s.at = lambda u, v, d: (u, v, d + 0 * u); s.slab(rect(-28 - i * .8, -9.5 - i * .8, 28 + i * .8, 42), -.2 - .35 * (i + 1), .1 - .35 * i, ALONG)
if __name__ == "__main__": s.save("../buf/orthodox.npz"); np.save("../buf/orthodox_crosses.npy", CROSSES)
