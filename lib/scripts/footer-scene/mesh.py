"""Builds stone out of numbers. Everything is drawn on a flat wall first (u along it, v up, d outwards) and then bent onto the real place."""
import numpy as np, math
import shapely
from shapely.geometry import Polygon, box as rect, LineString, MultiPolygon
from shapely.ops import unary_union

# How a surface is ruled: which way its lines run.
UP, ALONG, DOME, ROOF, PLAIN, GLASS, CLOTH, SKIN, MAIL, HAIR, LAND, METAL, BRICK, DARK, GOLD, TRIM, MASK, NIGHT, STAFF = range(19)


class Stone:
    def __init__(self):
        self.v, self.uv, self.mat, self.part, self.smooth = [], [], [], [], []
        self.at = lambda u, v, d: (u, d, v)
        self.curved = None
        self.piece = 0

    def new(self):
        self.piece += 1
        return self.piece

    def tris(self, P, UV, mat, smooth=False, part=None):
        P = np.asarray(P, float).reshape(-1, 3, 3)
        self.v.append(P); self.uv.append(np.asarray(UV, float).reshape(-1, 3, 2))
        n = len(P); self.mat.append(np.full(n, mat)); self.part.append(np.full(n, self.piece if part is None else part)); self.smooth.append(np.full(n, smooth))

    def put(self, uvd):
        a = np.asarray(uvd, float); x, y, z = self.at(a[..., 0], a[..., 1], a[..., 2])
        return np.stack(np.broadcast_arrays(x, y, z), -1)

    def quads(self, A, B, C, D, uA, uB, uC, uD, mat, smooth=False):
        P = np.stack([A, B, C, A, C, D], 1).reshape(-1, 3, 3); U = np.stack([uA, uB, uC, uA, uC, uD], 1).reshape(-1, 3, 2)
        self.tris(P, U, mat, smooth)

    # ---- things on a wall
    def strips(self, poly):
        """A bent wall needs narrow strips, a flat one does not."""
        polys = [p for p in (poly.geoms if hasattr(poly, "geoms") else [poly]) if p.geom_type == "Polygon" and p.area > 1e-6]
        if not self.curved: return polys
        out = []
        for p in polys:
            a, b, c, d = p.bounds; n = max(1, int(math.ceil((c - a) / self.curved)))
            for i in range(n):
                q = p.intersection(rect(a + (c - a) * i / n, b - 1, a + (c - a) * (i + 1) / n, d + 1))
                out += [g for g in (q.geoms if hasattr(q, "geoms") else [q]) if g.geom_type == "Polygon" and g.area > 1e-7]
        return out

    def slab(self, poly, d0, d1, mat=UP, side=None, face=True, back=False):
        """A plate cut to a shape, holes included: front at d1, cut edges running back to d0."""
        if poly.is_empty: return
        self.new(); side = mat if side is None else side
        if face:
            for p in self.strips(poly):
                t = shapely.constrained_delaunay_triangles(p)
                T = np.array([np.array(g.exterior.coords)[:3] for g in t.geoms if g.area > 1e-9])
                if not len(T): continue
                a = T[:, 1] - T[:, 0]; b = T[:, 2] - T[:, 0]; flip = (a[:, 0] * b[:, 1] - a[:, 1] * b[:, 0]) < 0; T[flip] = T[flip][:, ::-1]
                self.tris(self.put(np.dstack([T, np.full(T.shape[:2], d1)])), T, mat)
        if d0 != d1:
            for p in [q for q in (poly.geoms if hasattr(poly, "geoms") else [poly]) if q.geom_type == "Polygon"]:
                for ring in [p.exterior, *p.interiors]:
                    c = np.array(ring.coords)
                    if self.curved: c = np.array(LineString(c).segmentize(self.curved).coords)
                    self.edge(c, d0, d1, side)

    def edge(self, c, d0, d1, mat):
        L = np.r_[0, np.cumsum(np.hypot(*np.diff(c, axis=0).T))]; a, b = c[:-1], c[1:]; z = np.zeros(len(a))
        q = lambda p, d: self.put(np.c_[p, z + d])
        steep = np.abs(np.diff(c[:, 1])) > np.abs(np.diff(c[:, 0]))
        w = lambda p, l, d: np.where(steep[:, None], np.c_[z + d, p[:, 1]], np.c_[l, z + d])
        self.quads(q(a, d0), q(b, d0), q(b, d1), q(a, d1), w(a, L[:-1], d0), w(b, L[1:], d0), w(b, L[1:], d1), w(a, L[:-1], d1), mat, True)

    def box(self, u0, u1, v0, v1, d0, d1, mat=UP): self.slab(rect(u0, v0, u1, v1), d0, d1, mat)

    def rod(self, path, r, d=0.0, n=6, mat=UP, half=False, closed=False):
        """A round moulding, a rib or a bar of tracery along a line on the wall. r may be one number or one per point."""
        p = np.asarray(path, float)
        if p.shape[1] == 2: p = np.c_[p, np.full(len(p), d)]
        if self.curved:
            q = [p[0]]
            for a, b in zip(p[:-1], p[1:]):
                k = max(1, int(abs(b[0] - a[0]) / self.curved)); q += [a + (b - a) * (i + 1) / k for i in range(k)]
            p = np.array(q)
        self.sweep(self.put(p), r, n, mat, half, closed)

    def sweep(self, P, r, n=6, mat=UP, half=False, closed=False, up=None):
        self.new(); P = np.asarray(P, float); m = len(P); r = np.broadcast_to(np.asarray(r, float), (m,))
        t = np.gradient(P, axis=0) if not closed else np.roll(P, -1, 0) - np.roll(P, 1, 0)
        t /= np.maximum(np.linalg.norm(t, axis=1), 1e-9)[:, None]
        ref = np.array(up if up is not None else ((0, 0, 1.0) if abs(t[0][2]) < .9 else (0, 1.0, 0)), float); a = ref - t[0] * (ref @ t[0]); a /= np.linalg.norm(a); frames = []
        for k in range(m):
            a = a - t[k] * (a @ t[k]); a /= max(np.linalg.norm(a), 1e-9); frames.append((a, np.cross(t[k], a)))
        th = np.linspace(0, 2 * np.pi, n + 1); L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]
        R = np.array([[P[k] + r[k] * (math.cos(x) * frames[k][0] + math.sin(x) * frames[k][1]) for x in th] for k in range(m)])
        U = np.array([[(x * r.max(), L[k]) for x in th] for k in range(m)])
        self.sheet(R, U, mat, True)

    def sheet(self, R, U, mat, smooth=True):
        A, B, C, D = R[:-1, :-1], R[:-1, 1:], R[1:, 1:], R[1:, :-1]; a, b, c, d = U[:-1, :-1], U[:-1, 1:], U[1:, 1:], U[1:, :-1]
        f = lambda x: x.reshape(-1, x.shape[-1]); self.quads(*map(f, (A, B, C, D, a, b, c, d)), mat, smooth)

    def cornice(self, u0, u1, v, profile, mat=ALONG, d=0.0, ends=True):
        """Pushes a moulding profile, points of (out, up), along the wall."""
        self.new(); k = max(1, int(math.ceil((u1 - u0) / self.curved))) if self.curved else 1; us = np.linspace(u0, u1, k + 1); pr = np.asarray(profile, float)
        L = np.r_[0, np.cumsum(np.hypot(*np.diff(pr, axis=0).T))]
        R = np.array([[(u, v + q[1], d + q[0]) for u in us] for q in pr]); U = np.array([[(u, l) for u in us] for l in L]); self.sheet(self.put(R), U, mat, False)
        if ends and len(pr) > 2:
            poly = np.array(pr)
            for u in (u0, u1):
                c = poly.mean(0); T = [[(u, v + a[1], d + a[0]), (u, v + b[1], d + b[0]), (u, v + c[1], d + c[0])] for a, b in zip(poly, np.roll(poly, -1, 0))]
                self.tris(self.put(np.array(T)), np.array(T)[:, :, 1:], mat)

    # ---- things that stand free
    def lathe(self, profile, x, y, z=0.0, seg=48, mat=UP, wave=None, a0=0.0, a1=2 * math.pi, smooth=True, tilt=None):
        """Turns a profile of (radius, height) round an upright axis. wave(angle, t) swells the radius, for ribs and lobes."""
        self.new(); pr = np.asarray(profile, float); th = np.linspace(a0, a1, seg + 1); L = np.r_[0, np.cumsum(np.hypot(*np.diff(pr, axis=0).T))]; big = pr[:, 0].max()
        t = L / max(L[-1], 1e-9); rr = pr[:, 0][:, None] * (np.ones_like(th)[None] if wave is None else np.array([[wave(a, q) for a in th] for q in t]))
        R = np.dstack([x + rr * np.cos(th), y + rr * np.sin(th), np.repeat((z + pr[:, 1])[:, None], len(th), 1)]); U = np.dstack([np.repeat((th * big)[None], len(pr), 0), np.repeat(L[:, None], len(th), 1)])
        self.sheet(R, U, mat, smooth)

    def pyramid(self, x, y, z, r, h, sides=8, mat=UP, turn=0.0, top=0.0):
        self.new(); th = turn + np.linspace(0, 2 * np.pi, sides + 1); s = 2 * r * math.sin(math.pi / sides)
        lo = np.c_[x + r * np.cos(th), y + r * np.sin(th), np.full(sides + 1, z)]; hi = np.c_[x + top * np.cos(th), y + top * np.sin(th), np.full(sides + 1, z + h)]
        for i in range(sides):
            self.new(); k = 6
            for j in range(k):
                a, b = j / k, (j + 1) / k; A, B, C, D = lo[i] + (hi[i] - lo[i]) * a, lo[i + 1] + (hi[i + 1] - lo[i + 1]) * a, lo[i + 1] + (hi[i + 1] - lo[i + 1]) * b, lo[i] + (hi[i] - lo[i]) * b
                wa, wb = s * (1 - a * (1 - top / r)) / 2, s * (1 - b * (1 - top / r)) / 2
                self.quads(*[q[None] for q in (A, B, C, D)], np.array([[-wa, a * h]]), np.array([[wa, a * h]]), np.array([[wb, b * h]]), np.array([[-wb, b * h]]), mat)

    def ball(self, x, y, z, r, mat=UP, seg=12, squash=1.0): self.lathe([(r * math.sin(a), -r * squash * math.cos(a)) for a in np.linspace(0, math.pi, max(5, seg // 2 + 1))], x, y, z, seg, mat)

    def join(self, other, place):
        """Adds a finished piece at a place: place(points) moves them."""
        base = self.piece
        for v, uv, m, p, s in zip(other.v, other.uv, other.mat, other.part, other.smooth):
            self.v.append(place(v.reshape(-1, 3)).reshape(-1, 3, 3)); self.uv.append(uv); self.mat.append(m); self.part.append(p + base); self.smooth.append(s)
        self.piece += other.piece

    def save(self, path):
        v, uv, m, p, s = map(np.concatenate, (self.v, self.uv, self.mat, self.part, self.smooth))
        np.savez(path, v=v.astype(np.float32), uv=uv.astype(np.float32), mat=m.astype(np.int32), part=p.astype(np.int32), smooth=s); print(path, len(v), "triangles")


# ---- shapes on the wall
def round_arch(cx, v0, w, h, n=20):
    """h is the full height, crown included."""
    r = w / 2; s = v0 + h - r; a = np.linspace(0, math.pi, n + 1)
    return Polygon([(cx - r, v0), (cx + r, v0), *[(cx + r * math.cos(x), s + r * math.sin(x)) for x in a]])

def pointed_curve(cx, s, w, k=1.0, n=12):
    """The two arcs of a pointed arch springing at height s. k is the radius over the span: 1 is equilateral."""
    R = w * k; c = R - w / 2; top = math.acos(c / R); a = np.linspace(0, top, n + 1)
    right = [(cx - c + R * math.cos(x), s + R * math.sin(x)) for x in a]; return right + [(2 * cx - x, y) for x, y in right[::-1][1:]]

def pointed(cx, v0, w, h, k=1.0, n=12):
    """h is the full height, point included."""
    rise = math.sqrt((w * k) ** 2 - (w * k - w / 2) ** 2); s = v0 + h - rise
    return Polygon([(cx - w / 2, v0), (cx + w / 2, v0), *pointed_curve(cx, s, w, k, n)])

def disc(cx, cy, r, n=48): return Polygon([(cx + r * math.cos(a), cy + r * math.sin(a)) for a in np.linspace(0, 2 * math.pi, n, endpoint=False)])
def ring(cx, cy, r0, r1, n=48): return disc(cx, cy, r1, n).difference(disc(cx, cy, r0, n))
def foil(cx, cy, r, lobes, turn=0.0, n=10):
    q = r * .5; return unary_union([disc(cx + (r - q) * math.cos(turn + 2 * math.pi * i / lobes), cy + (r - q) * math.sin(turn + 2 * math.pi * i / lobes), q, 18) for i in range(lobes)] + [disc(cx, cy, r * .5, 18)])

# ---- ways to bend the wall
def flat(x, y, z, turn):
    """A wall whose left foot is at x, y, z; u runs along the turn angle, d points to its right-hand side: towards the viewer when turn is 0."""
    c, s = math.cos(turn), math.sin(turn); return lambda u, v, d: (x + u * c + d * s, y + u * s - d * c, z + v)
def drum(x, y, z, r, a0=0.0):
    """Wraps the wall round a cylinder: u is arc length, growing to the left as seen from outside... so that text would read right."""
    return lambda u, v, d: (x + (r + d) * np.cos(a0 + u / r), y + (r + d) * np.sin(a0 + u / r), z + v)
