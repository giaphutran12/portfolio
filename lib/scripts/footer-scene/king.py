"""King Baldwin on his horse, and the knights behind him. Everything rides in the horse's own space: x forward, y to its left, z up."""
from horse import *

pi = math.pi
def wobble(a, seed, n=4):
    r = np.random.default_rng(seed); return sum(r.uniform(.5, 1) * np.sin(2 * pi * (r.integers(1, 5) * a) + r.uniform(0, 6)) for _ in range(n)) / n

TOP = CubicSpline([-.95, -.72, -.45, -.10, .20, .52, .72], [1.40, 1.55, 1.625, 1.59, 1.60, 1.70, 1.66])
def caparison(s, t, J, up, hem=.86, seed=3, mat=DARK, folds=20, front=True, band=True):
    """The long cloth over the horse: it lies on the back, breaks at the widest line and hangs in folds; knees and hocks push it out as they pass."""
    na, nv = 420, 46; A = np.linspace(0, 2 * pi, na); xc, Rx, W, n = .05, 1.01, .375, 2.9; pw = lambda c: np.sign(c) * np.abs(c) ** (2 / n); px, py = xc + Rx * pw(np.cos(A)), W * pw(np.sin(A)); nx, ny = np.gradient(py, A), -np.gradient(px, A); l = np.hypot(nx, ny); nx, ny = nx / l, ny / l
    arc = np.r_[0, np.cumsum(np.hypot(np.diff(px), np.diff(py)))]; u = A / (2 * pi); ph = folds * 2 * pi * (arc / arc[-1]) + 2.4 * wobble(u, seed); fold = np.sign(np.sin(ph)) * np.abs(np.sin(ph)) ** .8 * (.55 + .60 * wobble(u, seed + 1)) + .35 * np.sin(.47 * ph + 2) + .22 * np.sin(2.3 * ph + 1)
    qx = xc + (px - xc) * .60; z0 = TOP(qx) + .035; z1 = 1.24 + .03 * np.cos(A); k = 16; low = hem + .05 * np.cos(A) + .017 * fold + .03 * wobble(u, seed + 5); P = np.zeros((na, nv, 3)); vs = np.clip((np.arange(nv) - k + 1) / (nv - k), 0, 1); push = np.zeros((na, nv)); zs = z1[:, None] + (low - z1)[:, None] * vs[None]
    for j in range(k, nv):
        for (kind, side), p in J.items():
            q = [(a[0], a[1] + up) for a in p]
            for a, b in zip(q[:-1], q[1:]):
                hi, lo = max(a[1], b[1]), min(a[1], b[1]); zz = float(zs[:, j].mean())
                if not (lo - .03 <= zz <= hi + .03): continue
                f = np.clip((zz - a[1]) / (b[1] - a[1]), 0, 1) if hi - lo > .02 else 1.0; lx = a[0] + (b[0] - a[0]) * f; ly = side * .17; out = (lx - px) * nx + (ly - py) * ny; across = np.abs(-(lx - px) * ny + (ly - py) * nx); push[:, j] = np.maximum(push[:, j], np.maximum(0, out + .05) * np.exp(-(across / .30) ** 2))
    push = np.maximum.accumulate(push, 1); up_ = push.copy()          # below a knee the cloth hangs straight, above it the cloth is drawn tight
    for j in range(k, nv): up_[:, k:j] = np.maximum(up_[:, k:j], push[:, j:j + 1] * (vs[None, k:j] / vs[j]) ** 1.25)
    push = up_ * .85
    for j in range(nv):
        if j < k: f = j / (k - 1) * pi / 2; x, y, z = qx + (px - qx) * math.sin(f), py * math.sin(f), z1 + (z0 - z1) * math.cos(f); o = .012 * fold * (j / (k - 1)) ** 3; v = 0
        else: v = vs[j]; x, y, z = px, py, zs[:, j] + push[:, j] * .30 * v; o = .010 * fold + .055 * v ** 1.5 + .058 * fold * v ** .9 * (1 - .6 * np.clip(push[:, j] / .15, 0, 1)) + .020 * v ** 2 * np.sin(4 * pi * t + 3 * A) + push[:, j]
        P[:, j] = np.c_[x + nx * o, y + ny * o, z + up * (1 if j < k else 1 - .5 * v)]
    U = np.dstack([np.repeat(arc[:, None], nv, 1), np.repeat(np.r_[0, np.cumsum(np.linalg.norm(np.diff(P[na // 4], axis=0), axis=1))][None], na, 0)]); e = nv - 6 if band else nv
    s.new(); s.sheet(P[:, :e], U[:, :e], mat, True)
    if band: s.new(); s.sheet(P[:, e - 1:], U[:, e - 1:], TRIM, True); s.sweep(P[:, e - 1], .0075, 5, NIGHT, closed=True)

def tail(s, t, up):
    """A full tail, carried a little away from the hocks; it swings once in a stride."""
    r = np.random.default_rng(3); w = .05 * math.sin(2 * pi * t)
    for i in range(22):
        a = r.uniform(-1, 1); L = r.uniform(.82, 1.05); T = np.linspace(0, 1, 12); x = -.98 - .20 * np.sin(T * 1.9) - .05 * a * T - w * T ** 1.5 - r.uniform(0, .10) * T; y = -.02 + .085 * r.uniform(-1, 1) * np.sin(T * 2.4) + .03 * a; z = 1.50 + up * (1 - T) - 1.02 * L * T ** 1.12 + .05 * np.sin(T * 3); s.sweep(np.c_[x, np.broadcast_to(y, x.shape), z], np.interp(T, [0, .25, .7, 1], [.030, .036, .026, .004]), 5, HAIR)

def bridle(s, lift, g, hands, up):
    f = lambda pts, r, m=DARK: s.sweep(np.array([q[:3] for q in lift(g([(a, b, y, .1, .1) for a, b, y in pts]))]), r, 6, m)
    for q in (-1, 1): f([(-.045, .04, q * .085), (.12, -.05, q * .125), (.34, -.045, q * .078), (.50, -.050, q * .062)], .0125); f([(-.03, .05, q * .085), (.075, .088, q * .080), (.095, .100, 0)], .012); f([(.34, -.075, q * .060), (.37, .02, q * .075), (.385, .088, 0)], .012)
    for q in (-1, 1): a = np.array(lift(g([(.50, -.050, q * .066, .1, .1)]))[0][:3]); b = np.array(hands); m = (a + b) / 2 + np.array([0, q * .13, -.13]); T = np.linspace(0, 1, 16)[:, None]; s.sweep((1 - T) ** 2 * a + 2 * T * (1 - T) * m + T ** 2 * b, .011, 5, NIGHT)

RIDER = .10          # the saddle sits higher than it did on the smaller horse
def figure(s, up, right=((.17, -.47, 1.93), (.515, -.470, 2.03)), left=((.10, .37, 1.92), (.40, .12, 1.80)), coat=CLOTH):
    """Mail under a plain sleeveless coat, a sword belt, legs long in the stirrups."""
    q9 = .93; sh = lambda p: (.06 + (p[0] - .08) * q9, p[1] * q9, 1.60 + (p[2] - 1.60) * q9 + RIDER + up); L = lambda c: [(*sh(p), *[x * q9 for x in p[3:]]) for p in c]; add = lambda ch, m, lean, h=.0095, b=.03, **k: add_skin(s, [L(c) for c in ch], m, lean, h, b, **k)
    add([[(.05, 0, 1.68, .165, .200), (.055, 0, 1.86, .140, .185), (.075, 0, 2.06, .160, .235), (.055, 0, 2.20, .120, .235)]], coat, (.2, -.5, 1), folds=(.02, .05))
    for q in (-1, 1):
        G = [L([(*p, .1, .1) for p in g]) for g in ([(.19, q * .12, 1.86), (.33, q * .24, 1.72), (.50, q * .36, 1.52), (.53, q * .43, 1.36)], [(.10, q * .20, 1.86), (.19, q * .33, 1.68), (.33, q * .435, 1.46), (.37, q * .475, 1.26)], [(.02, q * .205, 1.86), (.05, q * .33, 1.66), (.12, q * .425, 1.42), (.14, q * .465, 1.20)], [(-.07, q * .18, 1.86), (-.10, q * .28, 1.66), (-.09, q * .38, 1.42), (-.08, q * .42, 1.18)])]; G = [[p[:3] for p in g] for g in G]
        P = drape(s, G if q < 0 else G[::-1], 90, 34, coat, lambda a, v: v ** .9 * (.040 * np.sin(2 * pi * 3.6 * a + 1.2 + q) + .012 * np.sin(2 * pi * 8 * a))); s.sweep(P[:, -1], .010, 5, TRIM)
        add([[(.10, q * .13, 1.64, .14, .11), (.26, q * .28, 1.54, .115, .09), (.41, q * .385, 1.36, .085, .075)]], coat, (.8, -.5, .35))
        add([[(.41, q * .40, 1.36, .082, .074), (.375, q * .42, 1.16, .078, .070), (.33, q * .43, .96, .056, .050), (.325, q * .435, .87, .052, .048)]], MAIL, (.25, -.4, 1)); add([[(.31, q * .435, .85, .054, .048), (.40, q * .44, .815, .050, .048), (.52, q * .445, .805, .030, .040)]], NIGHT, (.25, -.4, 1))
        foot = np.array(sh((.40, q * .465, .775))); top = np.array(sh((.36, q * .455, 1.22))); s.sweep([top, foot + (0, 0, .13)], .013, 5, NIGHT); s.sweep(np.array([foot + (0, 0, .14), foot + (-.075, 0, .02), foot + (-.06, 0, -.012), foot + (.07, 0, -.012), foot + (.075, 0, .02), foot + (0, 0, .14)]), .013, 5, TRIM)
        el, ha = right if q < 0 else left; sho = (.050, q * .230, 2.17); mid = lambda a, b: [(x + y) / 2 for x, y in zip(a, b)]; add([[(*sho, .094, .090), (*mid(sho, el), .080, .076), (*el, .064, .062), (*mid(el, ha), .056, .054), (*ha, .044, .044)]], MAIL, (.7, -.4, .6)); add([[(ha[0] - .02, ha[1], ha[2], .056, .052), (ha[0] + .035, ha[1], ha[2] - .008, .050, .050)]], TRIM, (.3, -.4, 1), .007)
    s.sweep(np.array([(*sh((.055 + .165 * math.cos(a), .205 * math.sin(a), 1.865 - .03 * math.cos(a))),) for a in np.linspace(0, 2 * pi, 40)]), .024, 6, NIGHT, closed=True)
    for x, h0, h1, w in ((-.255, 1.56, 1.86, .235), (.36, 1.56, 1.80, .175)):          # cantle and pommel of a war saddle
        th = np.linspace(-1.25, 1.25, 21); R = np.array([[(x + (.05 if x > 0 else -.05) * k - .10 * abs(a) ** 1.5 * (1 if x > 0 else -1), w * math.sin(a) * (1 + .1 * k), RIDER + up + h0 - .22 * abs(a) ** 2 + (h1 - h0) * k * (.55 + .45 * math.cos(a))) for a in th] for k in (0, .33, .66, 1)]); U = np.dstack([np.repeat((th * w)[None], 4, 0), np.repeat(np.array([0, .1, .2, .3])[:, None], 21, 1)]); s.new(); s.sheet(R, U, NIGHT, True); s.sweep(R[-1], .020, 6, TRIM)
    return sh

def face(s, up, x=.072, z=2.565, turn_to=-1.12, k=1.26, nod=.03):
    """A plain silver mask: a smooth bright oval with two dark slits, close mail round it, a crown on top. He looks a little towards us."""
    z += RIDER - .09; c, q = math.cos(turn_to), math.sin(turn_to); cn, sn = math.cos(nod), math.sin(nod)
    def place(P): P = np.asarray(P, float) * k; a, b, d = P[..., 0] * cn + P[..., 2] * sn, P[..., 1], -P[..., 0] * sn + P[..., 2] * cn; return np.stack([x + a * c - b * q, a * q + b * c, z + up + d], -1)
    add_skin(s, [[(-.030, 0, .030, .128, .118), (-.035, 0, -.06, .118, .110), (-.045, 0, -.15, .098, .100)], [(-.045, 0, -.17, .100, .105), (-.045, 0, -.235, .135, .180), (-.045, 0, -.285, .150, .225)]], MAIL, (0, 0, 1), .008, .04, place, folds=(x - .03, 0))
    a, v = np.meshgrid(np.linspace(-1.3, 1.3, 61), np.linspace(-1, 1, 71)); rim = np.sqrt(np.clip(1 - np.abs(v) ** 2.3, 0, 1)); wid = (.088 + .008 * v) * rim ** .9; dep = .060 + .062 * rim ** .7 * (1 + .04 * v); nose = .016 * np.exp(-(a / .20) ** 2) * np.interp(v, [-.35, -.20, .20, .45], [0, 1, .45, 0]); F = np.stack([(dep + nose) * np.cos(a * .95) ** .8 + .012, wid * np.sin(a) / math.sin(1.3), -.016 + .134 * v], -1); s.new(); s.sheet(place(F), np.dstack([a * .09, v * .14]), MASK, True)
    s.sweep(place(np.array([(.040, (.088 + .008 * w) * math.cos(b) * 1.02, -.016 + .134 * w * 1.03) for b in np.linspace(0, 2 * pi, 49) for w in (math.sin(b),)])), .0125, 6, NIGHT, closed=True)
    for m in (-1, 1):
        b = np.linspace(0, 2 * pi, 25); y, h = m * (.0400 + .0270 * np.cos(b)), .002 + .0115 * np.sin(b) * (1 - .35 * np.cos(b) ** 2) + .003 * np.cos(b); P = place(np.stack([.1335 - 1.9 * y ** 2 * 3.2 + .006, y, h], -1)); cen = P.mean(0); s.new(); s.tris(np.array([[cen, P[i], P[i + 1]] for i in range(24)] + [[cen, P[i + 1], P[i]] for i in range(24)]), np.zeros((48, 3, 2)), GLASS)
    n = 8; R = .138; per = 2 * pi * R; w = per / n; shapes = [rect(0, 0, per, .056)]            # crown: a band, four lilies, four points
    for i in range(n):
        u = (i + .5) * w; shapes += [Polygon([(u - .026, .05), (u + .026, .05), (u + .012, .115), (u - .012, .115)]), Polygon([(u - .030, .135), (u, .100), (u + .030, .135), (u, .205)]), disc(u - .032, .122, .020, 14), disc(u + .032, .122, .020, 14)] if i % 2 == 0 else [Polygon([(u - .032, .05), (u + .032, .05), (u, .125)]), disc(u, .130, .015, 10)]
    old = s.at, s.curved; s.at = lambda u, v, d: tuple(np.moveaxis(place(np.stack(np.broadcast_arrays((R + d + .10 * v) * np.cos(u / R) - .030, ((R + .10 * v) * .95 + d) * np.sin(u / R), v + .098), -1)), -1, 0)); s.curved = .02
    s.slab(unary_union(shapes), -.012, .004, TRIM, side=TRIM); s.slab(rect(0, 0, per, .011), .004, .014, TRIM); s.slab(rect(0, .045, per, .056), .004, .014, TRIM)
    for i in range(12): s.slab(disc((i + .5) * per / 12, .028, .0105, 10), .004, .011, GLASS)
    s.at, s.curved = old

def cloak(s, t, up, seed=5):
    w = lambda k: .035 * math.sin(2 * pi * t + k); G = [[(.15, -.130, 2.335), (.135, -.305, 2.185), (.045, -.385, 1.96), (-.09, -.430, 1.62), (-.22 + w(0), -.47, 1.24)], [(.03, -.165, 2.345), (-.06, -.310, 2.165), (-.20, -.380, 1.88), (-.38, -.445, 1.56), (-.60 + w(.5), -.51, 1.18)],
        [(-.05, -.120, 2.350), (-.165, -.215, 2.13), (-.36, -.290, 1.87), (-.70, -.370, 1.63), (-1.08 + w(1), -.46, 1.27 + w(2))], [(-.085, 0, 2.355), (-.20, 0, 2.14), (-.44, 0, 1.92), (-.86, 0, 1.74), (-1.34 + w(1.5), -.03, 1.46 + 2 * w(2.4))], [(-.05, .120, 2.350), (-.165, .215, 2.13), (-.36, .290, 1.87), (-.70, .360, 1.64), (-1.06 + w(1), .42, 1.34)], [(.05, .165, 2.340), (-.04, .310, 2.165), (-.16, .380, 1.88), (-.32, .44, 1.56), (-.50, .50, 1.20)]]
    G = [[(x + .005 - .10 * (i / 4) ** 2, y * (1.06 if i else 1), z + up + RIDER - .085 + .20 * (i / 4) ** 1.6) for i, (x, y, z) in enumerate(g)] for g in G]; ph = lambda a: 2 * pi * 7.5 * a + 1.8 * wobble(a, seed)
    P = drape(s, G, 260, 60, CLOTH, lambda a, v: v ** .9 * (.055 * np.sin(ph(a)) + .022 * np.sin(2.1 * ph(a) + 1)) + .035 * v ** 2 * np.sin(2 * pi * (t - 1.1 * v) + 5 * a))
    for i in (0, -1): s.sweep(P[i], .011, 5, TRIM)
    s.sweep(P[:, -1], .010, 5, TRIM)

def holy_cross(s, x, y, z, h, face_turn):
    """Tall processional cross: straight arms with small bars at their ends, a knob below."""
    w, bar, th = h * .70, h * .088, h * .05; m = h * .64; b2 = h * .125; e = h * .072
    shape = unary_union([rect(-bar / 2, 0, bar / 2, h), rect(-w / 2, m - bar / 2, w / 2, m + bar / 2), rect(-b2, h - e, b2, h), rect(-w / 2, m - b2, -w / 2 + e, m + b2), rect(w / 2 - e, m - b2, w / 2, m + b2)]); old = s.at, s.curved; s.curved = None
    c, k = math.cos(face_turn), math.sin(face_turn); s.at = lambda u, v, d: (x + u * c + d * k, y + u * k - d * c, z + v); s.slab(shape, -th / 2, th / 2, GOLD, side=GOLD); s.at, s.curved = old

def helm(s, up, x=.072, z=2.52, k=1.10):
    """A plain barrel helm with a sight slit and breathing holes."""
    c, q = math.cos(-.5), math.sin(-.5); R = .128 * k; pr = [(.120, -.17), (.132, -.10), (.130, .02), (.124, .10), (.105, .135), (.055, .152), (.002, .156)]; s.lathe([(a * k, b * k) for a, b in pr], x, 0, z + up, 40, MASK)
    old = s.at, s.curved; s.at = drum(x, 0, z + up, R, -.5); s.curved = .02; s.slab(rect(-.15, .006, .15, .024), .004, .008, GLASS); s.slab(rect(-.009, -.17, .009, .10), .005, .012, TRIM)
    for i in range(3):
        for j in range(3): s.slab(disc(.035 + .025 * i, -.05 - .028 * j, .007, 8), .004, .009, GLASS)
    s.at, s.curved = old; add_skin(s, [[(x - .02, 0, z - .15 + up, .125, .15), (x - .02, 0, z - .24 + up, .15, .22)]], MAIL, (.2, -.5, 1), .010)

def pennant(s, t, foot, top, L=1.75, w=.40, seed=0, mat=DARK):
    """A long plain tail of cloth, split at the end, running back in the wind."""
    na, nv = 90, 24; a = np.linspace(0, 1, na); r = np.random.default_rng(seed); p0 = r.uniform(0, 6); half = w / 2 * (1 - .72 * a); d = np.array(top) - np.array(foot); d /= np.linalg.norm(d); c = np.array(top) - d * (w / 2 + .10); sway = a ** .8 * (.10 * np.sin(2 * pi * (1.35 * a - t) + p0) + .05 * np.sin(2 * pi * (2.6 * a - 2 * t) + p0)); mid = np.c_[c[0] - L * a, c[1] + sway * 1.3, c[2] - .34 * a ** 1.6 * L * .6 + sway * .5]
    for sgn in (0, 1):
        v = np.linspace(-1, 0, nv) if sgn == 0 else np.linspace(0, 1, nv); gap = np.clip((a - .55) / .45, 0, 1) * .5; P = np.array([[mid[i] + np.array([0, 0, 1.0]) * half[i] * (vv * (1 - gap[i]) + (gap[i] if sgn else -gap[i])) for vv in v] for i in range(na)]); s.new(); s.sheet(P, np.dstack([np.repeat((v * w / 2)[None], na, 0), np.repeat((a * L)[:, None], nv, 1)]), mat, True)

def knight(t, yaw, seed=0, dark=False):
    s = Stone(); J, up, lift, g, neck, crest = build(s, t, .016); caparison(s, t, J, up, .88, 10 + seed, CLOTH if not dark else DARK, 24); tail(s, t, up); figure(s, up, coat=DARK if not dark else CLOTH); helm(s, up); bridle(s, lift, g, (.40, .10, 1.86 + up), up); cloak(s, t, up, 20 + seed)
    foot, top = np.array([.40, -.50, .92 + up]), np.array([.33 + .02 * math.sin(4 * pi * t + seed), -.465, 4.25 + up]); s.sweep([foot, top], .021, 7, TRIM); s.lathe([(.022, 0), (.045, .04), (.002, .20)], *top, 8, TRIM); pennant(s, t, foot, top, 1.9, .50, seed, TRIM if seed == 1 else NIGHT); return s

def king(t, yaw):
    s = Stone(); J, up, lift, g, neck, crest = build(s, t); caparison(s, t, J, up); tail(s, t, up); sh = figure(s, up); face(s, up); cloak(s, t, up); bridle(s, lift, g, (.385, .10, 1.89 + up), up)
    hand = np.array(sh((.545, -.478, 2.02))); foot = np.array(sh((.500, -.50, .79))); lean = .010 * math.sin(4 * pi * t); d = hand - foot; top = foot + d / d[2] * 2.62 + (lean, 0, 0); s.sweep([foot, top], .0225, 10, STAFF); s.lathe([(.030, -.035), (.052, -.030), (.056, .02), (.060, .085), (.050, .092), (.024, .095)], *foot, 14, STAFF); tread = np.array(sh((.40, -.465, .763))); s.sweep([tread, foot + (0, 0, -.022)], .016, 6, STAFF); s.lathe([(.024, 0), (.060, .03), (.066, .065), (.033, .11), (.028, .14)], *top[:2], top[2] - .11, 12, STAFF); holy_cross(s, *top, .92, -yaw + .10); return s

if __name__ == "__main__":
    king(.72, math.radians(-14)).save("../buf/king.npz")
