"""The cathedral on the right. High Gothic: a west front of three portals, a row of kings, a rose between two towers with stone spires, then a nave of
seven-metre bays held up by two tiers of flying buttresses, a transept with its own rose, and a slim spire over the crossing. Its own building, after French and Rhenish habit."""
from mesh import *

s = Stone(); pi = math.pi; CROSSES = []
CORN = [(0, 0), (.10, .05), (.14, .20), (.34, .34), (.36, .55), (.52, .66), (.54, .84), (0, .96)]
STRING = [(0, 0), (.22, .06), (.24, .22), (0, .34)]
def scaled(p, k): return [(a * k, b * k) for a, b in p]

def tracery(cx, v0, w, h, k=1.0, deep=0):
    """The openings of a traceried window: lancets below, a foiled circle above; big windows hold two smaller ones."""
    rise = math.sqrt((w * k) ** 2 - (w * k - w / 2) ** 2); spring = v0 + h - rise; b = max(.11, w * .035); half = (w - b) / 2 - b; out = []
    sub = h - rise + rise * .28 - w * .06
    for q in (-1, 1):
        c = cx + q * (half + b) / 2
        out += tracery(c, v0, half, sub, k, deep - 1) if deep > 0 else [pointed(c, v0, half, sub, k)]
    r = w * .215; cy = spring + rise * .43; out.append(foil(cx, cy, r, 6 if w > 3 else 4, pi / 2, 8)); return out

def window(cx, v0, w, h, d=-.75, deep=0, orders=2, k=1.0, step=.13, gable=0.0):
    outer = pointed(cx, v0, w, h, k); s.slab(outer.buffer(.05), d - .5, d - .45, GLASS, side=GLASS); s.slab(outer.buffer(.04).difference(unary_union(tracery(cx, v0 + .12, w, h - .16, k, deep))), d - .3, d, TRIM, side=GLASS)
    for i in range(orders):
        a = .10 + .24 * i; s.slab(outer.buffer(a + .20, join_style="mitre").difference(outer.buffer(a - .02, join_style="mitre")).intersection(rect(cx - w, v0 + .1, cx + w, v0 + h * 1.4)), d * .5 if i == 0 else 0, step * (i + 1), ALONG)
    s.cornice(cx - w / 2 - .4, cx + w / 2 + .4, v0 - .3, STRING)
    if gable: wimperg(cx, v0 + h * .70, w + 1.7, gable + h * .06, .34, True, outer.buffer(.52))
    return outer

def crockets(P, r=.17, n=8, mat=UP):
    P = np.asarray(P, float); L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]
    for q in np.linspace(.07, .93, n): x = [np.interp(q * L[-1], L, P[:, i]) for i in range(3)]; s.ball(*x, r, mat, 6, 1.2)

def fleuron(x, y, z, k=1.0):
    s.lathe([(.10 * k, 0), (.10 * k, .5 * k), (.30 * k, .7 * k), (.12 * k, .95 * k), (.12 * k, 1.1 * k), (.20 * k, 1.3 * k), (.02, 1.75 * k)], x, y, z, 8, UP)

def wimperg(cx, v, w, h, d=.25, hole=True, cut=None):
    """A steep ornamental gable standing in front of an arch."""
    tri = Polygon([(cx - w / 2, v), (cx + w / 2, v), (cx, v + h)]); inner = tri.buffer(-.30, join_style="mitre")
    if cut is not None: tri, inner = tri.difference(cut.buffer(.02)), inner.difference(cut.buffer(.30))
    s.slab(tri.difference(inner), 0, d + .22, ALONG)
    if hole and inner.area > .8:
        r = min(w * .17, h * .17); cy = v + h * .30
        if cut is not None: cy = max(cy, cut.bounds[3] + .5 + r); r = min(r, (w / 2) * (1 - (cy - v) / h) * .80)
        s.slab(inner.difference(foil(cx, cy, r, 6)), 0, d, UP); s.slab(ring(cx, cy, r + .02, r + .16, 24), d, d + .14, ALONG); s.slab(disc(cx, cy, r), .01, .02, GLASS)
    for q in (-1, 1): crockets(s.put([(cx + q * w / 2, v, d + .2), (cx, v + h, d + .2)]), .13 + w * .012, max(4, int(h * 1.3)))
    fleuron(*s.put((cx, v + h - .2, d + .1)), .55 + w * .06)

def pinnacle(x, y, z, w, shaft, spire, turn=0.0, n=6):
    r = w / math.sqrt(2); keep = s.at
    if shaft:
        for i in range(4):
            a = turn + i * pi / 2; c, k = math.cos(a), math.sin(a); s.at = (lambda c, k: lambda u, v, d: (x + u * c + (d + w / 2) * k, y + u * k - (d + w / 2) * c, z + v))(c, k)
            s.slab(rect(-w / 2, 0, w / 2, shaft).difference(pointed(0, shaft * .16, w * .52, shaft * .66)), -.12, 0, UP); s.slab(rect(-w / 2, 0, w / 2, shaft), -.16, -.14, UP); tri = Polygon([(-w * .56, shaft - .05), (w * .56, shaft - .05), (0, shaft + w * .85)]); s.slab(tri, -.2, .08, ALONG)
    s.pyramid(x, y, z + shaft, r * .84, spire, 4, UP, turn + pi / 4, .05)
    for i in range(4): a = turn + pi / 4 + i * pi / 2; crockets([(x + r * .84 * math.cos(a), y + r * .84 * math.sin(a), z + shaft + .3), (x, y, z + shaft + spire)], .07 + w * .055, n)
    fleuron(x, y, z + shaft + spire - .25, .35 + w * .26); s.at = keep

def saint(at, u, v, d, h, seed=0):
    """A column figure: long folded robe, narrow shoulders, bowed head."""
    x, y, z = at(u, v, d); r = np.random.default_rng(seed); f = r.integers(5, 8); p = r.random() * 6
    s.lathe([(.155 * h, 0), (.150 * h, .10 * h), (.120 * h, .40 * h), (.125 * h, .62 * h), (.135 * h, .74 * h), (.10 * h, .81 * h), (.042 * h, .84 * h)], x, y, z, 20, CLOTH, wave=lambda a, t: 1 + .11 * math.sin(f * a + p) * (1 - t))
    s.ball(x, y, z + .905 * h, .068 * h, CLOTH, 10, 1.25)

def balustrade(u0, u1, v, h=1.3, d0=.15, d1=.40):
    n = max(1, round((u1 - u0) / (h * .95))); w = (u1 - u0) / n; s.slab(rect(u0, v, u1, v + h).difference(unary_union([foil(u0 + (i + .5) * w, v + h * .5, min(w, h) * .40, 4, pi / 4, 6) for i in range(n)])), d0, d1, UP); s.cornice(u0, u1, v + h - .05, scaled(STRING, .8), d=d0)

def portal(at, cx, w, h, depth, orders=6, gable=9.0, seed=0):
    """Arch inside arch inside arch, stepping back into the wall, figures on the jambs, the doors divided by a post."""
    s.at = at; k = .98
    for i in range(orders):
        t = i / orders; q = w * (1 - .50 * t); H = h * (1 - .30 * t); a = pointed(cx, 0, q, H, k); b = pointed(cx, 0, w * (1 - .50 * (i + 1) / orders), h * (1 - .30 * (i + 1) / orders), k); d1 = -depth * t; d0 = -depth * (i + 1) / orders
        s.slab(a.difference(b), d0, d1 - .02, TRIM if i % 2 == 0 else ALONG, side=ALONG); c = np.array(pointed_curve(cx, h * (1 - .30 * t) - math.sqrt((q * k) ** 2 - (q * k - q / 2) ** 2) , q - .12, k, 14)); s.rod(np.c_[c, np.full(len(c), d1 + .02)], .13, n=6, mat=TRIM)
        if i:
            for m in (-1, 1): u = cx + m * (q / 2 - .02); s.rod([(u, .9), (u, H * .50)], .12, d1 + .05, 6); saint(at, u - m * .05, 2.0, d1 + .22, h * .245, seed + i * 2 + m)
            for m in (-1, 1): u = cx + m * (q / 2 - .02); s.box(u - .30, u + .30, 2.0 + h * .245, 2.45 + h * .245, d1 - .1, d1 + .5, ALONG)
    q = w * .5; H = h * .70; lint = H * .56; s.slab(pointed(cx, 0, q + .1, H, k).intersection(rect(cx - w, lint, cx + w, h)), -depth - .3, -depth - .05, ALONG)
    for j, (v, m) in enumerate(((lint + .35, 7), (lint + H * .155, 3))):
        for i in range(m): saint(at, cx + (i - (m - 1) / 2) * q * .78 / m, v, -depth + .02, H * (.125 if j == 0 else .19), seed + 40 + i)
    s.box(cx - q / 2, cx + q / 2, lint - .15, lint + .3, -depth - .3, -depth + .12, ALONG); s.slab(rect(cx - w, -.1, cx + w, h), -depth - .75, -depth - .7, GLASS)
    for m in (-1, 1):
        for v in np.arange(.8, lint - .5, 1.1): s.box(cx + m * q * .25 - q * .2, cx + m * q * .25 + q * .2, v, v + .16, -depth - .7, -depth - .6, ALONG); s.box(cx - .28, cx + .28, 0, lint, -depth - .4, -depth + .08, UP); saint(at, cx, 1.9, -depth + .3, h * .23, seed + 90)
    if gable: wimperg(cx, h * .52, w * 1.30, gable + h * .16, .55, True, pointed(cx, 0, w + .3, h + .15, k))

def rose(cx, cy, r, d=-.9):
    s.slab(disc(cx, cy, r + .1), d - .6, d - .55, GLASS); o = [foil(cx, cy, r * .17, 8)]
    for i in range(12):
        a = i * pi / 6 + pi / 12; c, k = math.cos(a), math.sin(a); u = np.array([(r * .25, -r * .030), (r * .54, -r * .092), (r * .60, 0), (r * .54, r * .092), (r * .25, r * .030)]); o.append(Polygon([(cx + x * c - y * k, cy + x * k + y * c) for x, y in u]).buffer(r * .012)); o.append(foil(cx + r * .775 * c, cy + r * .775 * k, r * .165, 5, a, 8))
        a += pi / 12; o.append(disc(cx + r * .915 * math.cos(a), cy + r * .915 * math.sin(a), r * .058, 14))
    s.slab(disc(cx, cy, r + .05, 72).difference(unary_union(o)), d - .35, d, TRIM, side=GLASS)
    for i in range(12): a = i * pi / 6 + pi / 12 + pi / 12; s.rod([(cx + r * .22 * math.cos(a), cy + r * .22 * math.sin(a)), (cx + r * .60 * math.cos(a), cy + r * .60 * math.sin(a))], r * .020, d + .04, 6, TRIM)
    s.slab(ring(cx, cy, r * .19, r * .225, 40), d, d + .16, ALONG)
    for i, (a, dd) in enumerate(((0, d + .3), (.30, d + .6), (.62, .10))): s.slab(ring(cx, cy, r + a, r + a + .34, 72), d, dd, ALONG)

# ---- the west front
W = 22.0; T = 12.6; P0, P1, P2, P3, P4 = 0, 15.6, 19.4, 35.2, 42.0; TOP = 64.0
front = flat(-W, 0, 0, 0); B = [(0, 2.4), (13.6, 2.4), (28.0, 2.4), (41.6, 2.4)]          # four great buttresses: left edge, width
bays = [(2.4, 13.6), (16.0, 28.0), (30.4, 41.6)]
s.at = front; doors = [(8.0, 9.4, 12.4), (22.0, 11.6, 15.0), (36.0, 9.4, 12.4)]
holes = [pointed(c, -1, w, h + 1, .98) for c, w, h in doors]; rc, rr = (22.0, 27.4), 4.9
lanc = [(c + q * 2.55, 21.2, 3.5, 11.4) for c in (8.0, 36.0) for q in (-1, 1)]
s.slab(rect(0, 0, 44, P4).difference(unary_union(holes + [disc(*rc, rr + 1.0)] + [pointed(*l) for l in lanc])), -1.2, 0, UP)
for i, (c, w, h) in enumerate(doors): portal(front, c, w, h, 3.6 if i == 1 else 3.0, 6, 10.5 if i == 1 else 8.4, i * 100)
s.at = front; rose(*rc, rr)
for l in lanc: window(*l, deep=1, orders=2)
arch = pointed(22.0, 20.4, 11.6, 14.4, 1.0); s.slab(arch.difference(arch.buffer(-.55)), 0, .5, ALONG)
def buttress(u0, w, top, front_d, z0=0.0, tabs=True):
    """Steps back at every storey, each step roofed with a small slope and dressed with a blind lancet."""
    lev = [(z0, P1, front_d), (P1, P2 + 7, front_d * .84), (P2 + 7, P3, front_d * .68), (P3, top, front_d * .52)]
    for a, b, d in lev:
        if b <= a: continue
        s.box(u0, u0 + w, a, b, 0, d, UP); s.cornice(u0 - .02, u0 + w + .02, b - .5, scaled(CORN, .55), d=d)
        if tabs: q = pointed(u0 + w / 2, a + (b - a) * .18, w * .52, (b - a) * .62); s.slab(rect(u0 + .12, a + .5, u0 + w - .12, b - .7).difference(q), d, d + .16, UP); wimperg(u0 + w / 2, a + (b - a) * .66, w * .92, (b - a) * .2, d + .02, False)
for u, w in B: s.at = front; buttress(u, w, P4, 3.4)
for i, (u, w) in enumerate(B): pinnacle(-W + u + w / 2, -2.55, P1 + .2, 1.25, 2.4, 4.4)
# kings in their arcade
s.at = front
for u0, u1 in bays:
    n = round((u1 - u0) / 1.42); w = (u1 - u0) / n; s.slab(rect(u0, P1, u1, P2).difference(unary_union([pointed(u0 + (i + .5) * w, P1 + .5, w * .74, P2 - P1 - 1.0) for i in range(n)])), .0, .95, UP); s.slab(rect(u0, P1, u1, P2), 0, .02, UP)
    for i in range(n): saint(front, u0 + (i + .5) * w, P1 + .55, .55, 2.35, int(u0 * 7) + i)
for v, k in ((P1 - .3, .8), (P2, 1.0), (P3, 1.0), (P4, 1.15)): s.at = front; s.cornice(-.1, 44.1, v, scaled(CORN, k), d=.95 if v in (P1 - .3, P2) else .1)
for u0, u1 in bays: s.at = front; balustrade(u0, u1, P2 + .9, 1.2, .5, .75)
# the tall open arcade that ties the towers together
u0, u1 = 2.4, 41.6; n = 24; w = (u1 - u0) / n; s.slab(rect(u0, P3 + .9, u1, P4).difference(unary_union([pointed(u0 + (i + .5) * w, P3 + 1.0, w * .74, 4.9) for i in range(n)])), .35, .75, UP)
for i in range(n + 1): s.rod([(u0 + i * w, P3 + 1), (u0 + i * w, P3 + 4.7)], .13, .82, 6)
s.at = front; balustrade(0, 44, P4 + 1.0, 1.3, .2, .5)
for i in range(3): pinnacle(-W + 16.0 + 3.0 * (i + 1), -.3, P4 + .9, .8, 1.4, 2.6)
# ---- towers
def tower(x0):
    faces = [flat(x0, 0, 0, 0), flat(x0 + T + 1.0, 0, 0, pi / 2), flat(x0, T + 1, 0, -pi / 2)]; L = T + 1.0; c = L / 2
    for f, at in enumerate(faces):
        s.at = at
        side = [pointed(c, P1 + 1.5, 4.4, 13.0), pointed(c, 4.0, 4.4, 9.0)] if f == 1 and x0 > 0 else []
        if f: s.slab(rect(0, 0 if f == 1 and x0 > 0 else P3, L, P4).difference(unary_union(side)) if side else rect(0, P3, L, P4), -1.2, 0, UP); s.cornice(0, L, P4, scaled(CORN, 1.15)); balustrade(0, L, P4 + 1.0, 1.3, .2, .5)
        if f == 1 and x0 > 0:
            for v0, hh in ((P1 + 1.5, 13.0), (4.0, 9.0)): window(c, v0, 4.4, hh, deep=1)
            for v in (P1, P2 + 7, P3): s.cornice(0, L, v, CORN)
        ls = [(c + q * 2.35, P4 + 3.4, 3.1, TOP - P4 - 6.4) for q in (-1, 1)]; s.slab(rect(0, P4, L, TOP).difference(unary_union([pointed(*l) for l in ls])), -1.0, 0, UP); s.slab(rect(1, P4, L - 1, TOP), -4.2, -4.1, GLASS)
        for l in ls:
            o = pointed(*l); s.slab(o.buffer(.04).difference(unary_union(tracery(l[0], l[1] + .1, l[2], l[3] - .16, 1.0, 0))), -.8, -.5, TRIM, side=GLASS)
            for k in range(2): s.slab(o.buffer(.30 + .26 * k, join_style="mitre").difference(o.buffer(.08 + .26 * k, join_style="mitre")).intersection(rect(l[0] - 4, l[1], l[0] + 4, TOP + 3)), -.2 + .2 * k, .10 + .13 * k, ALONG)
            wimperg(l[0], l[1] + l[3] * .74, 4.6, 7.4, .3, True, o.buffer(.55))
            for q in np.arange(l[1] + 1.2, l[1] + l[3] * .72, 1.5): s.slab(rect(l[0] - 1.5, q, l[0] + 1.5, q + .28), -1.6, -1.0, ALONG)
        s.cornice(-.2, L + .2, TOP, CORN); balustrade(0, L, TOP + .9, 1.3, .2, .45)
        for u in (0, L):          # paired buttresses up the corners
            for a, b, d in ((P4, P4 + 11, 1.7), (P4 + 11, TOP - 1, 1.1)): a0 = u if u == 0 else u - 1.7; s.box(a0, a0 + 1.7, a, b, 0, d, UP); s.slab(rect(a0 + .1, a + .4, a0 + 1.6, b - .5).difference(pointed(a0 + .85, a + 1.6, .9, b - a - 3.2)), d, d + .13, UP); s.cornice(a0, a0 + 1.7, b - .4, scaled(CORN, .6), d=d); wimperg(a0 + .85, b - 2.4, 1.6, 2.2, d + .02, False)
    x, y = x0 + L / 2, L / 2
    for qx in (0, 1):
        for qy in (0, 1): px, py = x0 + .35 + qx * (L - .7), .35 + qy * (L - .7); pinnacle(px, py, TOP + .6, 2.1, 5.0, 8.2, 0, 9)
    # the spire: eight faces ruled by courses, crocketed edges, two rings of gabled lights
    r, z, h = 5.7, TOP + .8, 33.0; s.pyramid(x, y, z, r, h, 8, ROOF, pi / 8, .22)
    for i in range(8): a = pi / 8 + i * pi / 4; e0 = (x + r * math.cos(a), y + r * math.sin(a), z); e1 = (x, y, z + h); s.sweep([e0, tuple(np.array(e0) * .03 + np.array(e1) * .97)], [.24, .07], 5, UP); crockets([e0, e1], .30, 17)
    for j, (zz, k) in enumerate(((z + .5, 1.0), (z + 11.5, .62))):
        for i in range(4 if j == 0 else 8):
            a = -pi / 2 + i * (pi / 2 if j == 0 else pi / 4); q = r * (1 - (zz - z) / h) * math.cos(pi / 8); w = 2.5 * k; H = 6.2 * k; at = (lambda a, q: lambda u, v, d: (x + (q + d) * np.cos(a) - u * np.sin(a), y + (q + d) * np.sin(a) + u * np.cos(a), zz + v))(a, q); s.at = at; o = pointed(0, .4 * k, w * .56, H * .78); s.slab(rect(-w / 2, 0, w / 2, H * .72).union(pointed(0, 0, w, H * .95)).difference(o), -1.7 * k, .25 * k, UP); s.slab(o, -.9 * k, -.8 * k, GLASS); wimperg(0, H * .62, w * 1.12, H * .66, .28 * k, False)
    for q in (.42, .70): rr2 = r * (1 - q) + .12; s.lathe([(rr2, 0), (rr2 + .22, .1), (rr2 + .22, .4), (rr2 - .05, .6)], x, y, z + h * q, 8, ALONG, a0=pi / 8, a1=2 * pi + pi / 8, smooth=False)
    s.lathe([(.22, 0), (.75, .5), (.30, 1.0), (.30, 1.5), (.95, 2.1), (.25, 2.7), (.12, 3.4)], x, y, z + h - .6, 12, UP); cross(x, y, z + h + 2.6, 3.0, TURN)
def cross(x, y, z, h, turn):
    CROSSES.append((x, y, z, h, 0))
    c, k = math.cos(turn), math.sin(turn); P = lambda u, v: (x + u * c, y + u * k, z + v); s.sweep([P(0, 0), P(0, h)], h * .044, 6, METAL); s.sweep([P(-h * .27, h * .66), P(h * .27, h * .66)], h * .044, 6, METAL)
    for u, v in ((-h * .27, h * .66), (h * .27, h * .66), (0, h)): s.ball(*P(u, v), h * .06, METAL, 8)
TURN = math.radians(42)
if True: tower(-W); tower(W - T - 1.0)
# the gable of the nave between the towers
s.at = front; s.slab(Polygon([(14.5, P4), (29.5, P4), (22, P4 + 12.5)]), -9, -8.5, UP); s.at = flat(-W, 8.6, 0, 0); wimperg(22, P4 + .4, 15, 12.0, .2)
# ---- nave: bays along +y, seen from its right side; the left side is built too, it shows between the towers
AW, AH = 17.6, 15.0; NW, NH = 7.6, 38.5; b = 7.2; Y0 = T + 1.0; nb = 6; YT = Y0 + nb * b
def clear(y0, y1): return y1 - y0
def flank(sign, y0, n, aisle=True):
    a = (lambda X: flat(X, y0, 0, pi / 2)) if sign > 0 else (lambda X: flat(-X, y0 + n * b, 0, -pi / 2)); L = n * b
    s.at = a(AW); cs = [(i + .5) * b for i in range(n)]; s.slab(rect(0, 0, L, AH).difference(unary_union([pointed(c, 4.2, 3.9, 9.0) for c in cs])), -1, 0, UP)
    for c in cs: window(c, 4.2, 3.9, 9.0, deep=1, orders=2, gable=5.6)
    s.cornice(0, L, 3.2, STRING); s.cornice(0, L, AH, CORN); balustrade(0, L, AH + .9, 1.3, .2, .45); s.at = a(AW); s.new(); R = np.array([[(u, AH + .9 + 5.2 * k, -10.0 * k) for u in np.linspace(0, L, 5)] for k in np.linspace(0, 1, 4)]); s.sheet(s.put(R), np.array([[(u, 11 * k) for u in np.linspace(0, L, 5)] for k in np.linspace(0, 1, 4)]), ROOF, False)
    s.at = a(NW); s.slab(rect(0, 18, L, NH).difference(unary_union([pointed(c, 22.8, 4.7, 14.0) for c in cs])), -1, 0, UP)
    for c in cs: window(c, 22.8, 4.7, 14.0, deep=1, orders=2, gable=5.8)
    s.cornice(0, L, 21.6, STRING); s.cornice(0, L, NH, CORN); balustrade(0, L, NH + .9, 1.4, .2, .45)
    s.at = a(NW); s.new(); R = np.array([[(u, NH + .9 + 11.5 * k, -.6 - 7.0 * k) for u in np.linspace(0, L, 7)] for k in np.linspace(0, 1, 5)]); s.sheet(s.put(R), np.array([[(u, 13.5 * k) for u in np.linspace(0, L, 7)] for k in np.linspace(0, 1, 5)]), ROOF, False)
    for i in range(1, n + 1):       # piers, their pinnacles, two leaping arches to each
        u = i * b if i < n else L - .1; w = 1.7; y = y0 + u if sign > 0 else y0 + n * b - u; X = lambda d: sign * d
        for z0, z1, d in ((0, 9.0, 4.8), (9.0, 17.0, 3.9), (17.0, 25.5, 2.0)): s.at = a(AW); s.box(u - w / 2, u + w / 2, z0, z1, -1 if z0 < 17 else -.4, d, UP); s.cornice(u - w / 2 - .02, u + w / 2 + .02, z1 - .45, scaled(CORN, .6), d=d)
        s.at = a(AW); s.slab(rect(u - .7, 18, u + .7, 25).difference(pointed(u, 18.6, .85, 5.2)), 2.0, 2.16, UP); wimperg(u, 23.0, 1.8, 3.0, 2.02, False); pinnacle(X(AW + .8), y, 25.4, 1.75, 4.2, 7.6, 0, 8); pinnacle(X(AW + 3.1), y, 17.0, 1.0, 1.8, 3.4, 0, 5)
        for za, zb, in ((24.6, 33.6), (17.4, 26.6)):
            m = 16; th = np.linspace(0, 1, m); xo = AW + .3 - (AW + .3 - NW) * th; top = za + (zb - za) * th; low = za - 2.6 + (zb - za + 1.6) * np.sin(th * pi / 2) ** .72; poly = Polygon(np.r_[np.c_[xo, top], np.c_[xo, np.minimum(low, top - .7)][::-1]]); yy = y - .42 * sign
            s.at = (lambda yy: lambda u, v, d: (sign * u, yy + d * sign, v))(yy); s.slab(poly, 0, .84, ALONG, side=UP, back=True); s.slab(Polygon([(x, z) for x, z in np.array(poly.exterior.coords)]), .84, 0, ALONG); cr = np.c_[sign * xo, np.full(m, y), top + .1]; s.sweep(cr, .22, 5, ALONG)
flank(1, Y0, nb); flank(-1, Y0, nb)
# ---- transept with its own rose, choir behind, spire over the crossing
TW, TX = 15.4, 25.5
for sign in (1, -1):
    at = flat(TX, YT, 0, pi / 2) if sign > 0 else flat(-TX, YT + TW, 0, -pi / 2); s.at = at; c = TW / 2; s.slab(rect(0, 0, TW, NH).union(Polygon([(0, NH - .1), (TW, NH - .1), (c, NH + 13)])).difference(unary_union([disc(c, 28.6, 5.4), pointed(c, -1, 6.4, 11.6)] + [pointed(c + q * 2.7, 14.4, 2.2, 6.4) for q in (-1, 0, 1)])), -1.1, 0, UP)
    rose(c, 28.6, 4.6); portal(at, c, 6.4, 10.6, 2.0, 4, 7.0, 500); s.at = at
    for q in (-1, 0, 1): window(c + q * 2.7, 14.4, 2.2, 6.4, orders=1)
    wimperg(c, NH + .4, TW, 12.6, .15); s.at = at; s.cornice(0, TW, NH, CORN); s.cornice(0, TW, 13.2, CORN); s.cornice(0, TW, 22.0, CORN)
    for u in (0, TW - 1.9): s.box(u, u + 1.9, 0, NH - 6, 0, 2.6, UP); s.cornice(u, u + 1.9, NH - 6.4, scaled(CORN, .7), d=2.6); p = at(u + .95, 0, 1.2); pinnacle(p[0], p[1], NH - 6, 1.9, 5, 9, 0, 9)
    s.new(); R = [[(u, NH + .9 + 12 * k, d) for d in (-.2, -10, -18)] for u, k in ((0, 0), (c, 1), (TW, 0))]; s.sheet(s.put(np.array(R)), np.array([[(d, 14 * i) for d in (0, 10, 18)] for i in range(3)], float), ROOF, False)
for at, l in ((flat(NW, YT, 0, 0), TX - NW), (flat(-TX, YT, 0, 0), TX - NW)):
    s.at = at; w = [(l * .30, 22.8, 4.4, 13.6), (l * .74, 22.8, 4.4, 13.6), (l * .74, 5.0, 3.8, 9.4)]; s.slab(rect(0, 0, l, NH).difference(unary_union([pointed(*q) for q in w])), -1, 0, UP); [window(*q, deep=1, gable=5.0) for q in w]; s.at = at; s.cornice(0, l, NH, CORN); s.cornice(0, l, 21.6, STRING); balustrade(0, l, NH + .9, 1.4, .2, .45)
s.at = flat(-NW, YT - 1, 0, 0); s.slab(Polygon([(0, NH), (2 * NW, NH), (NW, NH + 12.6)]), -TW - 3, -TW - 2.8, UP); s.at = lambda u, v, d: (u, v, d + 0 * u); s.slab(rect(-NW, YT - .5, NW, YT + TW), NH + .4, NH + .8, ROOF)
for q in (-1, 1):
    s.new(); R = [[(q * (NW + .5) * (1 - k), y0, NH + .9 + 12 * k) for y0 in (YT - 2, YT + TW / 2, YT + TW + 2)] for k in (0, .5, 1)]; s.sheet(np.array(R), np.array([[(j * 8, 14 * i) for j in range(3)] for i in (0, .5, 1)], float), ROOF, False)
flank(1, YT + TW, 3); flank(-1, YT + TW, 3)
x, y, z = 0, YT + TW / 2, NH + 11
s.lathe([(2.7, -16), (2.7, 5.2), (3.0, 5.4), (3.0, 5.9), (2.2, 6.1)], x, y, z, 8, UP, smooth=False); s.pyramid(x, y, z + 6, 2.2, 21, 8, ROOF, 0, .1)
for i in range(8): a = i * pi / 4; pinnacle(x + 2.9 * math.cos(a), y + 2.9 * math.sin(a), z + 3.4, .6, 1.6, 3.2, a, 4); crockets([(x + 2.2 * math.cos(a), y + 2.2 * math.sin(a), z + 6), (x, y, z + 27)], .15, 12)
cross(x, y, z + 26.6, 2.4, TURN)
for i in range(3): s.at = lambda u, v, d: (u, v, d + 0 * u); s.slab(rect(-W - 2 - i * .7, -6.2 - i * .7, W + 2 + i * .7, YT + 40), -.2 - .35 * (i + 1), .1 - .35 * i, ALONG)
if __name__ == "__main__": s.save("../buf/cathedral.npz"); np.save("../buf/cathedral_crosses.npy", CROSSES)
