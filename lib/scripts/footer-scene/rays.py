"""Everything drawn straight on the plate: streaks from one point, shrubs, stones, sand that dies out in dots."""
import numpy as np, cv2, math
def burst(W, H, vx, vy, seed, kinds, reach, up=True, ss=3, cap=9999, spread=88):
    """Light shooting out of one point: long wedges, thin where they start, broken here and there. kinds: (how many, shortest and longest part of the reach, width).
    reach(turn from the upright, in degrees) says how far a ray may go there."""
    r = np.random.default_rng(seed); im = np.zeros((H * ss, W * ss), np.uint8)
    for n, a0, a1, wide in kinds:
        for i in range(n):
            t = (i + r.uniform(.1, .9)) / n * 2 - 1; t = math.copysign(abs(t) ** 1.15, t) * spread; R = reach(abs(t)); a = math.radians(t); c, k = math.sin(a), -math.cos(a) if up else math.cos(a); x = r.uniform(40, 120) + r.random() ** 3 * R * .4; end = min(x + R * r.uniform(a0, a1), cap * r.uniform(.90, 1)); L = max(end - x, 1); w = wide * r.uniform(.7, 1.3); s0 = x
            while x < end:
                q = r.uniform(.25, 1.0) * (x * .5 + 90); x1 = min(x + q, end); g = lambda v: w * (.30 + .9 * v / 1000) * min(1, .25 + 1.6 * (end - v) / L)
                P = np.array([(vx + v * c + e * k, vy + v * k - e * c) for v, e in ((x, -g(x) * .4), (x1, -g(x1) * .5), (x1, g(x1) * .5), (x, g(x) * .4))]) * ss; cv2.fillPoly(im, [np.round(P * 16).astype(np.int32)], 255, cv2.LINE_AA, 4); x = x1 + (r.uniform(.03, .20) * (x * .3 + 20) if r.random() < .75 else r.uniform(.3, .8) * (x * .3 + 40))
    return im
def shrub(im, x, y, s, r, ss, wind=.15):
    """A dry tuft: many curved blades from a few stems, thick below, open above."""
    for st in range(int(3 + 4 * r.random())):
        bx = x + r.normal() * s * .35;
        for b in range(int(12 + 10 * r.random())):
            a = -math.pi / 2 + r.normal() * .62 + wind; L = s * r.uniform(.35, 1.0); cu = r.normal() * .5 + wind; pts = [(bx + r.normal() * s * .10, y + r.random() * s * .06)]; w = max(1.1, s * .055)
            for j in range(6): a += cu / 6; pts.append((pts[-1][0] + math.cos(a) * L / 6, pts[-1][1] + math.sin(a) * L / 6))
            for j in range(6): cv2.line(im, tuple(np.round(np.array(pts[j]) * ss * 16).astype(int)), tuple(np.round(np.array(pts[j + 1]) * ss * 16).astype(int)), 255, max(1, int(round(w * (1 - j / 7) * ss))), cv2.LINE_AA, 4)
            if r.random() < .5: j = r.integers(3, 7); cv2.circle(im, tuple(np.round(np.array(pts[min(j, 6)]) * ss).astype(int)), max(1, int(s * .035 * ss)), 255, -1, cv2.LINE_AA)
def dots(W, H, density, seed, size=(.8, 1.7), ss=3):
    r = np.random.default_rng(seed); im = np.zeros((H * ss, W * ss), np.uint8); n = int(W * H / 26); X, Y = r.integers(0, W, n), r.integers(0, H, n); ok = r.random(n) < density[Y, X]
    for x, y in zip(X[ok], Y[ok]): a = r.uniform(*size); cv2.ellipse(im, (int(x * ss), int(y * ss)), (max(1, int(a * ss * 1.25)), max(1, int(a * ss * .75))), 0, 0, 360, 255, -1, cv2.LINE_AA)
    return im
