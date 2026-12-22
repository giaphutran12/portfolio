"""Living shapes: limbs and trunks as chains of ellipses that melt into each other, turned into a surface. Plus cloth hung on guide curves."""
import numpy as np, math
from numba import njit, prange
from skimage.measure import marching_cubes
from scipy.interpolate import CubicSpline

@njit(cache=True, parallel=True, fastmath=True)
def _field(org, h, dims, seg, chain, nchain, blend):
    X, Y, Z = dims; out = np.empty((X, Y, Z), np.float32)
    for i in prange(X):
        d = np.empty(nchain)
        for j in range(Y):
            for k in range(Z):
                px = org[0] + i * h; py = org[1] + j * h; pz = org[2] + k * h; d[:] = 1e3
                for s in range(len(seg)):
                    ax, ay, az, ra, rb, bx, by, bz, sa, sb = seg[s]
                    dx = bx - ax; dy = by - ay; dz = bz - az; L = dx * dx + dy * dy + dz * dz
                    t = ((px - ax) * dx + (py - ay) * dy + (pz - az) * dz) / L if L > 1e-12 else 0.0; t = 0.0 if t < 0 else 1.0 if t > 1 else t
                    qx = px - ax - t * dx; qy = py - ay - t * dy; qz = pz - az - t * dz; u = ra + (sa - ra) * t; v = rb + (sb - rb) * t
                    m = math.sqrt((qx * qx + qz * qz) / (u * u) + qy * qy / (v * v)); l = math.sqrt(qx * qx + qy * qy + qz * qz)
                    e = l * (1 - 1 / m) if m > 1e-6 else -min(u, v)
                    if e < d[chain[s]]: d[chain[s]] = e
                r = d[0]
                for c in range(1, nchain):
                    w = blend[c]; g = w - abs(r - d[c]); g = g if g > 0 else 0.0; r = min(r, d[c]) - g * g / (4 * w)
                out[i, j, k] = r
    return out

def melt(chains, h=.014, blend=.05):
    """chains: lists of (x, y, z, radius in the side view, radius sideways) or (list, blend). Returns the triangles of the skin."""
    S, C, B = [], [], []
    for n, c in enumerate(chains):
        c, b = c if isinstance(c, tuple) else (c, blend); B.append(b); c = [tuple(p) if len(p) == 5 else (*p, p[3]) for p in c]; c = c if len(c) > 1 else [c[0], (*[q + 1e-4 for q in c[0][:3]], *c[0][3:])]
        for a, b2 in zip(c[:-1], c[1:]): S.append([*a, *b2]); C.append(n)
    S = np.array(S, float); r = np.maximum(S[:, [3, 4]].max(1), S[:, [8, 9]].max(1)); lo = np.minimum(S[:, :3], S[:, 5:8]) - r[:, None]; hi = np.maximum(S[:, :3], S[:, 5:8]) + r[:, None]; lo = lo.min(0) - 3 * h; hi = hi.max(0) + 3 * h
    dims = tuple(int(x) for x in np.ceil((hi - lo) / h).astype(int) + 1); f = _field(lo, h, dims, S, np.array(C), len(chains), np.array(B)); v, t, _, _ = marching_cubes(f, 0.0); return (v * h + lo)[t]

def add_skin(stone, chains, mat, lean, h=.014, blend=.05, move=None, folds=None):
    """lean: a direction; the ruling runs where planes across it cut the form, so the lines curve round it."""
    P = melt(chains, h, blend); P = P if move is None else move(P.reshape(-1, 3)).reshape(-1, 3, 3); n = np.array(lean, float); n /= np.linalg.norm(n); m = np.cross(n, (0, 1, 0)); m = m / max(np.linalg.norm(m), 1e-9) if np.linalg.norm(m) > .1 else np.array([1.0, 0, 0])
    Q = P[:, ::-1]; UV = np.stack([Q @ m, Q @ n], -1)
    if folds is not None:       # ruled up and down, fanning out from an upright line through folds = (x, y)
        a = np.arctan2(Q[..., 1] - folds[1], Q[..., 0] - folds[0]); a = np.where(a - a[:, :1] > 3, a - 2 * np.pi, np.where(a - a[:, :1] < -3, a + 2 * np.pi, a)); UV = np.stack([a * .2, Q[..., 2]], -1)
    stone.new(); stone.tris(Q, UV, mat, True); return P

def drape(stone, guides, na, nv, mat, fold=None, sides=None, scale=(1.0, 1.0)):
    """A cloth on guide curves: guides[i][j] is a point; i runs across the cloth, j down it. fold(a, v, P, N) may move points along the normal."""
    G = np.array(guides, float); A, V = np.linspace(0, 1, na), np.linspace(0, 1, nv); g = CubicSpline(np.linspace(0, 1, G.shape[1]), G, axis=1)(V); P = CubicSpline(np.linspace(0, 1, G.shape[0]), g, axis=0)(A)
    N = np.cross(np.gradient(P, axis=0), np.gradient(P, axis=1)); N /= np.maximum(np.linalg.norm(N, axis=2), 1e-9)[..., None]
    if fold is not None: P = P + N * fold(A[:, None], V[None])[..., None]
    ca = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P[:, nv * 2 // 3], axis=0), axis=1))]; cv = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P[na // 2], axis=0), axis=1))]
    U = np.dstack([np.repeat(ca[:, None], nv, 1) * scale[0], np.repeat(cv[None], na, 0) * scale[1]]); stone.new(); stone.sheet(P, U, mat, True); return P
