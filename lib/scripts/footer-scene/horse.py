"""A war horse at the walk. Lengths, outline and every joint of the stride are read off Muybridge's plate of a ridden walk, ten moments to the stride."""
from mesh import *
from flesh import *

K = 302.0                                            # plate units to a metre; the ground lies at 785, the origin at 500
def M(X, Y): return (X - 500) / K, (785 - Y) / K
CROUP = [322, 313, 280, 284, 310, 323, 314, 318, 327, 330]; FLOOR = [782, 787, 790, 795, 778, 785, 778, 779, 790, 788]
FORE = [[(735, 490), (766, 618), (787, 735), (825, 780)], [(715, 490), (710, 615), (718, 740), (755, 785)], [(702, 480), (668, 612), (655, 745), (700, 790)], [(700, 480), (650, 612), (613, 750), (625, 795)], [(702, 485), (715, 638), (665, 735), (605, 745)],
        [(715, 490), (785, 630), (725, 705), (680, 720)], [(725, 490), (825, 560), (795, 660), (760, 680)], [(730, 500), (845, 565), (850, 655), (815, 680)], [(735, 505), (860, 590), (885, 690), (900, 735)], [(735, 500), (830, 630), (880, 735), (935, 768)]]
HIND = [[(400, 480), (270, 608), (283, 735), (330, 780)], [(388, 478), (250, 600), (238, 745), (262, 787)], [(372, 465), (236, 572), (228, 705), (195, 745)], [(372, 458), (246, 555), (285, 682), (238, 706)], [(402, 462), (278, 562), (352, 670), (346, 722)],
        [(420, 478), (336, 602), (445, 682), (450, 728)], [(415, 470), (384, 612), (490, 712), (520, 748)], [(412, 470), (378, 622), (465, 740), (505, 776)], [(410, 480), (340, 635), (395, 750), (448, 790)], [(410, 480), (300, 630), (325, 747), (383, 786)]]

def _curve(poses):
    """Turns the ten readings into smooth closed curves: where the top joint is, and the lean of the three bones."""
    A = np.array(poses, float); s = np.array([(f - c) / 463 for f, c in zip(FLOOR, CROUP)])[:, None, None]; A = (A - np.c_[np.full(10, 400), CROUP][:, None]) / s + np.array([400, 322]); d = np.diff(A, axis=1); L = np.hypot(d[..., 0], d[..., 1]).mean(0) / K; ang = np.unwrap(np.arctan2(d[..., 0], d[..., 1]), axis=0)
    F = lambda y, n=3: (lambda c: lambda t: float(np.real(sum(c[k] * np.exp(2j * np.pi * k * t) * (1 if k == 0 else 2) for k in range(n + 1)))) / 10)(np.fft.fft(y)); top = [F(A[:, 0, 0], 1), F(A[:, 0, 1], 1)]; return top, L, [F(ang[:, i]) for i in range(3)]
_fore, _hind = _curve(FORE), _curve(HIND)

def leg(kind, t):
    top, L, ang = _fore if kind == "fore" else _hind; x, z = M(top[0](t), top[1](t)); p = [np.array([x, z])]
    for l, a in zip(L, ang): q = a(t); p.append(p[-1] + l * np.array([math.sin(q), -math.cos(q)]))
    return p

def pose(t):
    """All joints at moment t of the stride (0..1); the body rides so that the lowest hoof stands on the ground."""
    j = {(k, s): leg(k, (t + (0 if s < 0 else .5)) % 1) for k in ("fore", "hind") for s in (-1, 1)}; low = min(p[3][1] for p in j.values()); mean = LOW
    return j, -(low * .65 + mean * .35)
LOW = 0.0; LOW = float(np.mean([-pose(t)[1] / .65 for t in np.linspace(0, 1, 24, endpoint=False)]))

def turn(P, c, a):
    P = np.array(P, float); q = P[:, [0, 2]] - np.array(c); k, s = math.cos(a), math.sin(a); P[:, 0] = c[0] + q[:, 0] * k - q[:, 1] * s; P[:, 2] = c[1] + q[:, 0] * s + q[:, 1] * k; return P

Z = 1.06                                             # a war horse stands taller than the one on the plate
NECK, POLL = (.60, 1.40), (1.17, 2.04)
def neck_head(t):
    """Arched neck, carried forward, and a long heavy head; it nods twice in a stride."""
    n = .020 * math.sin(4 * math.pi * t + .6); f = lambda c: [tuple(q) for q in turn(c, NECK, n)]
    neck = [(.56, 0, 1.36, .33, .20), (.76, 0, 1.58, .245, .150), (.95, 0, 1.79, .180, .112), (1.09, 0, 1.93, .138, .092)]; crest = [(.44, 0, 1.62, .07, .055), (.62, 0, 1.83, .062, .046), (.83, 0, 2.00, .056, .040), (1.02, 0, 2.085, .050, .036), (1.13, 0, 2.075, .045, .036)]
    d, m = np.array([math.cos(-1.02), math.sin(-1.02)]), np.array([math.cos(-1.02 + math.pi / 2), math.sin(-1.02 + math.pi / 2)]); P = lambda *q: [(POLL[0] + d[0] * a + m[0] * b, y, POLL[1] + d[1] * a + m[1] * b, r, w) for a, b, y, r, w in q]      # a runs down the face, b out from the jaw
    head = {"skull": P((.02, -.02, 0, .105, .092), (.14, -.01, 0, .110, .100), (.28, .015, 0, .090, .082)), "jaw": P((.10, -.115, 0, .105, .070), (.20, -.105, 0, .092, .066), (.32, -.055, 0, .066, .056)), "nose": P((.26, .015, 0, .088, .074), (.42, .012, 0, .070, .058), (.56, .004, 0, .064, .056), (.62, -.002, 0, .058, .054)), "chin": P((.40, -.045, 0, .048, .044), (.58, -.062, 0, .040, .040)), "lip": P((.645, -.012, 0, .044, .044), (.665, -.030, 0, .032, .036))}
    for s in (-1, 1): head[f"brow{s}"] = P((.155, .035, s * .078, .036, .028)); head[f"nostril{s}"] = P((.615, .014, s * .040, .026, .020)); head[f"cheek{s}"] = P((.13, -.075, s * .060, .072, .026), (.36, -.012, s * .050, .020, .014))
    ears = {s: P((-.055, .010, s * .056, .034, .024), (-.12, .020, s * .066, .032, .020), (-.195, .040, s * .066, .007, .007)) for s in (-1, 1)}
    return f(neck), f(crest), {k: f(v) for k, v in head.items()}, {k: f(v) for k, v in ears.items()}, lambda q: f(P(*q))

def joints(t):
    J, up = pose(t); return {k: [np.array([q[0] * Z + (.02 if k[0] == "fore" else -.15), q[1] * Z]) for q in p] for k, p in J.items()}, up * Z

def build(s, t, h=.013):
    """Adds the horse to a Stone. Returns joints, lift and the two mappings the harness needs."""
    J, up = joints(t); lift = lambda c: [(p[0], p[1], p[2] + up, *p[3:]) for p in c]; neck, crest, head, ears, g = neck_head(t)
    trunk = [(-.70, 0, 1.25, .235, .19), (-.52, 0, 1.30, .315, .30), (-.28, 0, 1.30, .315, .315), (.02, 0, 1.245, .325, .33), (.28, 0, 1.215, .350, .33), (.50, 0, 1.20, .365, .30), (.68, 0, 1.23, .345, .265), (.82, 0, 1.26, .245, .20)]; withers = [(.14, 0, 1.53, .06, .05), (.34, 0, 1.60, .065, .05), (.52, 0, 1.63, .07, .055)]
    parts = [(lift(trunk), .05), (lift(withers), .12), (lift(neck), .12), (lift(crest), .06)]; low = []
    for (kind, side), p in J.items():
        y = side * (.165 if kind == "fore" else .180); q = [(a[0], a[1] + up) for a in p]; at = lambda i, j, f: (q[i][0] + (q[j][0] - q[i][0]) * f, q[i][1] + (q[j][1] - q[i][1]) * f); C = lambda pt, r, w=None, dy=0, dx=0, dz=0: (pt[0] + dx, y + dy * side, pt[1] + dz, r * 1.36, (w or r) * 1.36)
        if kind == "fore":
            parts += [([(.50, side * .15, 1.42 + up, .15, .08), (.80, side * .145, 1.22 + up, .135, .10), C(q[0], .098, .075)], .08)]
            limb = [C(q[0], .098, .074), C(at(0, 1, .35), .080, .064), C(at(0, 1, .75), .054, .048), C(q[1], .054, .049, 0, .004), C(at(1, 2, .10), .045, .041), C(at(1, 2, .35), .035, .031), C(at(1, 2, .8), .034, .031), C(q[2], .043, .041), C(at(2, 3, .55), .036, .037), C(at(2, 3, .8), .042, .045)]
        else:
            parts += [([(-.58, side * .14, 1.30 + up, .24, .16), (-.62, side * .17, 1.12 + up, .17, .12), C(q[0], .125, .085, 0, -.05)], .08), ([C(q[0], .118, .085), C(at(0, 1, .4), .088, .064)], .06)]
            limb = [C(q[0], .118, .085), C(at(0, 1, .35), .098, .070), C(at(0, 1, .72), .056, .046), C(q[1], .056, .045), C(at(1, 2, .12), .047, .039), C(at(1, 2, .38), .037, .033), C(at(1, 2, .8), .036, .033), C(q[2], .045, .042), C(at(2, 3, .55), .037, .038), C(at(2, 3, .8), .043, .046)]
            b = np.array(q[1]) - np.array(q[0]); b /= np.linalg.norm(b); low.append(([C(q[1], .030, .026, 0, b[0] * .015 - .024, .085), C(q[1], .034, .028, 0, -.034, .02), C(at(1, 2, .5), .020, .018, 0, -.022)], .03))
        low.append((limb, .02))
        d = np.array(q[3]) - np.array(q[2]); d /= np.linalg.norm(d); c = np.array(at(2, 3, .52)); toe = np.array(q[3]); s.new(); th = np.linspace(0, 2 * math.pi, 17); level = q[3][1] < .06; R = []          # the hoof: a slanting cylinder, wider at the ground
        base = np.array([toe[0] - .062, 0.0]); top = base + np.array([-.050, .098]); rings = ((top + (0, .012), .058), (top, .070), (base, .098)) if level else ((c - d * .012, .060), (c + d * .006, .069), (toe, .092))
        for o, r in rings: ax = np.array([1.0, 0.0]) if level else np.array([-d[1], d[0]]); cen = o; R.append([(cen[0] + r * 1.12 * math.cos(a) * ax[0], y + r * math.sin(a), max(0, cen[1] + r * 1.12 * math.cos(a) * ax[1])) for a in th])
        s.sheet(np.array(R)[:, ::-1], np.array([[(a * .06, k * .03) for a in th] for k in range(3)]), NIGHT); e = np.array(R[-1]); s.tris(np.array([[e.mean(0), a, b] for a, b in zip(e[:-1], e[1:])]), np.zeros((len(e) - 1, 3, 2)), GLASS)
    add_skin(s, parts + low, SKIN, (.42, -.40, 1.0), h)
    H = [(lift(v), .035 if k in ("jaw", "nose", "chin", "skull") else .02) for k, v in head.items()]; T = lift(neck)[-1]; add_skin(s, H + [([(*T[:3], T[3] * .92, T[4] * .92)], .05)], SKIN, (.45, -.55, -.9), h * .72)
    for v in ears.values(): add_skin(s, [lift(v)], SKIN, (.2, -.3, 1), h * .55, .01)
    for q in (-1, 1): add_skin(s, [lift(g([(.165, .030, q * .098, .022, .014)]))], GLASS, (0, 0, 1), .005, .01); add_skin(s, [lift(g([(.622, .010, q * .057, .015, .009), (.640, -.004, q * .055, .009, .006)]))], GLASS, (0, 0, 1), .004, .01)
    for q in (-1, 1): s.sweep(np.array([p[:3] for p in lift(g([(.655, -.034, q * .030, 1, 1), (.60, -.040, q * .052, 1, 1), (.53, -.034, q * .056, 1, 1)]))]), .006, 5, GLASS)
    # the mane falls to our side in heavy locks; a few more fall between the ears
    c = np.array(lift(crest)); cs = CubicSpline(np.linspace(0, 1, len(c)), c); r = np.random.default_rng(7); n = 30
    for i in range(n):
        f = .03 + .95 * i / (n - 1); x, _, z, a, b = cs(f); tx, tz = cs(f, 1)[[0, 2]]; l = math.hypot(tx, tz); nx, nz = -tz / l, tx / l; L = (.40 - .13 * f) * r.uniform(.8, 1.15); w = .025 * math.sin(4 * math.pi * t + 5 * f); T = np.linspace(0, 1, 9); wave = .022 * np.sin(5 * T + r.uniform(0, 6)) + w * T
        drop = np.clip(T * 1.25 - .22, 0, 1); P = np.c_[x + nx * a * (1 - .2 * T) - drop * L * .30 + wave, -(.012 + (b + .055 + .05 * drop) * np.sin(np.clip(T * 3.0, 0, 1) * math.pi / 2)), z + nz * a * .95 - drop * L * .95 + .02 * np.sin(T * math.pi) * 0]; s.sweep(P, np.interp(T, [0, .3, .75, 1], [.020, .030, .024, .005]), 6, HAIR)
    for i in range(6): a = r.uniform(-.03, .03); T = np.linspace(0, 1, 7); P = np.array(lift(g([(-.06 + .24 * v, .085 + .030 * math.sin(v * 3), a * (1 + v) - .02, .01, .01) for v in T])))[:, :3]; s.sweep(P, np.interp(T, [0, .5, 1], [.014, .016, .003]), 5, HAIR)
    return J, up, lift, g, neck, crest

if __name__ == "__main__":
    import sys, buffers, engrave as e; from shot import *; from PIL import Image
    ims = []
    for i in range(10):
        s = Stone(); build(s, i / 10, .02); s.save("../buf/h.npz"); d, p = shoot("h", [turned("../buf/h.npz", 0, "../buf/ht.npz")], (-1.2, 1.8, -.1, 2.45), 130, 40, 1.2, (-.5, .6, -.6), 1, 6, 1.0)
        ims.append(np.where(d["solid"], np.clip(d["sun"] * .8 + d["ao"] * .3, 0, 1) * 255, 40).astype(np.uint8))
    S = Image.new("L", (ims[0].shape[1] * 5, ims[0].shape[0] * 2)); [S.paste(Image.fromarray(a), ((i % 5) * a.shape[1], (i // 5) * a.shape[0])) for i, a in enumerate(ims)]; S.save("../buf/walk.png")
