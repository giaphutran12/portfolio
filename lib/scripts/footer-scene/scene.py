"""Puts the picture together. One horizon, one eye: the king at 13 m, the churches at 200 m. The canvas is far wider than a page needs, so the dunes run on when a window is wide and low;
the churches hang from the edges of the page (NOMINAL is the width they were composed for), everything else keeps its distance to the middle."""
import sys, os; from shot import *; from land import land, FAR, EYE, PPM; import rays, cv2
W, H, HOR = 4800, 1640, 1180; VX = W // 2; NOMINAL = 2880; EDGE = (W - NOMINAL) // 2
def fresh(n): return "all" in sys.argv or n in sys.argv
def place(im, canvas, hx, hy, at_x, at_y=HOR):
    """Lays a plate so that its point (hx, hy) falls on (at_x, at_y)."""
    h, w = im.shape; x, y = int(round(at_x - hx)), int(round(at_y - hy)); x0, y0, x1, y1 = max(0, x), max(0, y), min(W, x + w), min(H, y + h); out = np.zeros((H, W), np.uint8); out[y0:y1, x0:x1] = im[y0 - y:y1 - y, x0 - x:x1 - x]; return out
def mark_crosses(im, name, plate, turn, box, ppm, centre, far=200):
    """The small crosses on the churches, drawn as strokes: cream on the sky, black where one stands before a lit dome."""
    c, s = math.cos(math.radians(turn)), math.sin(math.radians(turn)); k = 4; big = np.zeros((im.shape[0] * k, im.shape[1] * k), np.uint8); mid = (box[0] + box[1]) / 2; near = f"../out/{name}_depth.npy"
    if not os.path.exists(near): np.save(near, buffers.read("../buf/" + plate)["place"][::2, ::2, 1].astype(np.float32))
    near = np.load(near)
    for x, y, z, h, slav in np.load(f"../buf/{name}_crosses.npy"):
        x, y = x - centre[0], y - centre[1]; X, Y = x * c - y * s, x * s + y * c; m = ppm * far / (far + Y); px, py = (X - mid) * m + (mid - box[0]) * ppm, (box[3] - EYE) * ppm - (z - EYE) * m; q = near[min(near.shape[0] - 1, max(0, int(py - h * m * .4))), min(near.shape[1] - 1, max(0, int(px)))]
        if q != 0 and q < Y - 1.5: continue          # hidden behind a nearer dome
        H_ = max(h * 1.35 * m, 24); w = 3.0 if H_ > 40 else 2.3
        for (a, b), (e_, f) in (((0, 0), (0, 1)), ((-.27, .64), (.27, .64)), *((((-.14, .84), (.14, .84)), ((-.15, .36), (.15, .24))) if slav else ())): cv2.line(big, (int((px + a * H_) * k), int((py - b * H_) * k)), (int((px + e_ * H_) * k), int((py - f * H_) * k)), 255, int(w * k), cv2.LINE_AA)
    on = cv2.resize(big, (im.shape[1], im.shape[0]), interpolation=cv2.INTER_AREA) > 127; return np.where(on, np.where(cv2.erode((im > 0).astype(np.uint8), np.ones((9, 9))) > 0, 2, 1), im).astype(np.uint8)
def church(name, mesh, turn, box, ppm, sun, centre, far=200):
    n = f"../buf/{name}"
    if fresh(name): turned(f"../buf/{mesh}.npz", turn, n + "_t.npz", centre=centre); shoot(name, [n + "_t.npz"], box, ppm, far, EYE, sun, 2, 20, 8.0)
    if fresh(name) or "cut" in sys.argv: engrave(name, buffers.read(n), ppm, 2, e.stone, sun=sun, sil=0, rim=1.4, noline=e.METAL)
    return mark_crosses(np.load(f"../out/{name}.npy"), mesh, name, turn, box, ppm, centre, far), -box[0] * ppm, (box[3] - EYE) * ppm
CHURCHES = dict(left=("left", "orthodox", 30, (-42, 44, -3, 68), 14.5, (-.80, .30, -.50), (0, 12)), right=("right", "cathedral", -42, (-32, 66, -3, 108), 11.0, (.80, .30, -.50), (0, 0)))
SUN_KING = (0, -.95, -.31)          # out of the point the rays come from
def king_plate(t=None):
    t = STRIDE if t is None else t
    box = KBOX
    if fresh("king"):
        from king import king; king(t, math.radians(YAW)).save("../buf/king.npz"); turned("../buf/king.npz", YAW, "../buf/king_t.npz"); shoot("king", ["../buf/king_t.npz"], box, PPM, FAR, EYE, SUN_KING, 3, 16, 1.0)
    if fresh("king") or "cut" in sys.argv: engrave("king", buffers.read("../buf/king"), PPM, 3, e.rider, **KING)
    return np.load("../out/king.npy"), -box[0] * PPM, (box[3] - EYE) * PPM
KING = dict(gap=4.8, jump=.035, sil=2.4, inner=1.8, fold=1.1, rim=lambda d: np.where(d["place"][..., 2] > 1.45, 3.0, 1.2), ambient=.36, hand=.25, brk=22, bounce=0, below=1.5, light=.34)
YAW, STRIDE, KBOX = -14, .72, (-2.0, 1.9, -.12, 4.75)
EL = .42; SUN_LAND = (-.10, -.90, -EL)
def sand(d, dark, o):
    """Lit sand is bare. The faces of the dunes are ruled along the crest, shadows on the flat lie level."""
    x, y, z = np.moveaxis(d["place"], -1, 0); n = d["face"]; flat = EL / math.sqrt(.01 + .81 + EL * EL); lit = np.clip(d["sunny"] / flat, 0, 1.3); t = np.clip(1.02 - lit, 0, 1); steep = np.hypot(n[..., 0], n[..., 1]) > .075; far = y > 380; t = np.where(far, np.clip(t * .8, 0, .62), t); t = np.where(t < .13, 0, t); t = np.where(steep & ~far, np.clip(t + .30 * np.clip((z - .6) / 2.2, -.5, .9), 0, .84), t); d["tone"] = t
    first = np.clip((t - .14) / .56, 0, 1) ** .9 * .68; first = np.where(first < .07, 0, first); second = np.clip((t - .74) * 1.6, 0, .4); depth = np.log(np.maximum(y + FAR, 1)); return [(z + .035 * x + .010 * y, x, first * steep, 1.0, 1), (depth * 9, x, first * ~steep, 1.0, 2), (z * .8 + .12 * x, x, second * steep, 1.1, 3)]
def desert():
    box = (-W / 2 / PPM, W / 2 / PPM, EYE - (H - HOR) / PPM, EYE + 260 / PPM)
    if fresh("land"): land().save("../buf/land.npz"); shoot("land", ["../buf/land.npz"], box, PPM, FAR, EYE, SUN_LAND, 2, 12, 3.0)
    if fresh("land") or "cut" in sys.argv or "sand" in sys.argv: d = buffers.read("../buf/land"); im = engrave("land", d, PPM, 2, sand, gap=6.2, jump=.5, deep=.86, rim=0, wob=.22, brk=60, inner=1.3, fold=0, crease=-1, scale=60); np.save("../out/land_y.npy", d["place"][::2, ::2, 1].astype(np.float32)); np.save("../out/land_t.npy", d["sun"][::2, ::2].astype(np.float32))
    return np.load("../out/land.npy"), np.load("../out/land_y.npy"), np.load("../out/land_t.npy")
LEFT, RIGHT = 210, 2320          # where the churches stand, from the edge of the page
KX = -.456          # the king stands so that his cross is over the point of light
def lay(under, over): return np.where(over > 0, over, under)
def shrink(a, ss=3): return cv2.resize(a, (a.shape[1] // ss, a.shape[0] // ss), interpolation=cv2.INTER_AREA) > 127
def around(m, r): return cv2.dilate(m.astype(np.uint8), cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * r + 1, 2 * r + 1))) > 0

def under(m):
    """Him, some air round him, and the sand between the legs: no streaks there."""
    s = cv2.resize(m.astype(np.uint8), None, fx=.25, fy=.25, interpolation=cv2.INTER_AREA); s = cv2.morphologyEx(cv2.copyMakeBorder(s, 80, 80, 80, 80, cv2.BORDER_CONSTANT), cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (61, 61)))[80:-80, 80:-80]; return cv2.resize(around(s, 7).astype(np.uint8), (W, H), interpolation=cv2.INTER_LINEAR) > 0
from numba import njit
@njit(cache=True)
def _fill(T, m):
    H_, W_ = m.shape
    for t in T:
        x0 = max(0, int(min(t[0], t[2], t[4]))); x1 = min(W_ - 1, int(max(t[0], t[2], t[4])) + 1); y0 = max(0, int(min(t[1], t[3], t[5]))); y1 = min(H_ - 1, int(max(t[1], t[3], t[5])) + 1); a = (t[2] - t[0]) * (t[5] - t[1]) - (t[3] - t[1]) * (t[4] - t[0])
        if a == 0: continue
        for y in range(y0, y1 + 1):
            for x in range(x0, x1 + 1):
                u = ((x - t[0]) * (t[5] - t[1]) - (y - t[1]) * (t[4] - t[0])) / a; v = ((t[2] - t[0]) * (y - t[1]) - (t[3] - t[1]) * (x - t[0])) / a
                if u >= -.02 and v >= -.02 and u + v <= 1.02: m[y, x] = 1
LOW_SUN = 3.0       # metres of shadow for every metre of height
def shadow(mesh, seed=5):
    """What he keeps from the sand, thrown straight out of the point of light: it starts under each hoof, and its strokes thin out as it runs towards us."""
    v = np.load(mesh)["v"].reshape(-1, 3).astype(np.float64); x = v[:, 0] + KX; y = v[:, 1] - np.maximum(v[:, 2], 0) * LOW_SUN; d = np.maximum(FAR + y, 3.0); P = np.stack([VX + x / d * FAR * PPM, HOR + EYE / d * FAR * PPM], 1).reshape(-1, 6); m = np.zeros((H, W), np.uint8); _fill(P, m); m = cv2.morphologyEx(m, cv2.MORPH_CLOSE, np.ones((3, 3), np.uint8))
    Y, X = np.mgrid[HOR + 200:H, VX - 760:VX + 760].astype(np.float32); a = (X - VX) / (Y - HOR); s = a * 40 + 2000; n = np.floor(s).astype(int) % 4000; r = np.random.default_rng(seed); jit = r.uniform(-1, 1, 4000)[n]; keep = r.random(4000)[n]; far_ = np.clip((Y - HOR - 300) / (H - HOR - 300), 0, 1); Y2 = Y + jit * (3 + 26 * far_); m2 = cv2.remap(m, (VX + a * (Y2 - HOR)).astype(np.float32), Y2.astype(np.float32), cv2.INTER_NEAREST) > 0
    f = np.abs(s - np.floor(s) - .5) * 2; cover = 1.02 - .66 * far_ ** .8 - .30 * keep * far_; out = np.zeros((H, W), np.uint8); out[HOR + 200:H, VX - 760:VX + 760] = np.where(m2 & (f < cover), 2, 0); return out, m > 0

# the knights on the ridge behind him: place across the canvas, distance, moment of the stride
KNIGHTS = [(VX - 542, 60, .15, 1, False), (VX - 722, 84, .55, 2, True)]; NBOX = (-2.6, 1.9, -.12, 4.8); NIGHTLY = {**KING, "gap": 3.4, "sil": 1.1, "inner": .9, "fold": 0, "rim": 1.0, "jump": .12, "brk": 9, "wmin": .8, "below": -9, "hand": .1, "light": .50, "socks": .6}
def knight_plate(i, t=None, keep=None):
    from king import knight; x, D, t0, seed, dark = KNIGHTS[i]; ppm = PPM * FAR / D; n = keep or f"knight{i}"
    if keep or fresh("knights"): knight(t0 if t is None else t, 0, seed, dark).save(f"../buf/{n}.npz"); turned(f"../buf/{n}.npz", -10, f"../buf/{n}_t.npz"); shoot(n, [f"../buf/{n}_t.npz"], NBOX, ppm, D, EYE, SUN_KING, 5, 8, 1.0)
    if keep or fresh("knights") or "cut" in sys.argv: engrave(n, buffers.read(f"../buf/{n}"), ppm, 5, e.rider, **NIGHTLY)
    return np.load(f"../out/{n}.npy"), -NBOX[0] * ppm, NBOX[3] * ppm, x

def shoulders(hills, land_, full):
    """A small level shoulder on the ridge under each knight, so that every hoof of the walk finds ground. The sunlit dune he rides on is raised a few pixels; it may cover the shaded one behind it."""
    base = []; hills = hills.copy(); lit = cv2.erode(cv2.morphologyEx((full == 1).astype(np.uint8), cv2.MORPH_CLOSE, np.ones((5, 5), np.uint8)), np.ones((5, 5), np.uint8)) > 0
    for x, D, *_ in KNIGHTS:
        m = PPM * FAR / D; r0, r1 = int(1.25 * m), int(1.15 * m); a, b = x - int(3.2 * m), x + int(3.2 * m); own = np.full(W, -1)
        near = int(np.argmax(lit[:, x])) - 2; own[x] = near
        for step_ in (1, -1):          # follow the edge of his own dune outwards from under him
            y = near
            for c in range(x + step_, b if step_ > 0 else a, step_):
                q = np.nonzero(lit[max(y - 3, 0):y + 8, c])[0]
                if not len(q): break
                y = max(y - 3, 0) + int(q[0]) - 2 if q[0] else y - 3; own[c] = y
        c = np.arange(a, b); c = c[own[c] >= 0]; level = int(own[x - r0:x + r1][own[x - r0:x + r1] >= 0].min()) - 1
        for k in c:
            y = int(round(level + (max(x - r0 - k, k - x - r1, 0) / (1.7 * m)) ** 2 * 24)); nose = min(1, (c[-1] - k) / (.62 * m)); y = int(round(own[k] - max(own[k] - y, 0) * math.sqrt(1 - (1 - nose) ** 2))); hills[y:own[k] + 5, k] = 1
        base.append(level + 2)
    return hills, land_, base
def tidy(land_, dy):
    """Stray hairlines on the sunlit backs of the far dunes go; packed lines stay."""
    ink = (land_ == 2).astype(np.float32); return np.where((ink > 0) & (dy > 40) & (cv2.blur(ink, (61, 25)) < .085), 1, land_).astype(np.uint8)

SKY = [(9, .80, 1.0, 6.5), (26, .45, .95, 3.4), (64, .15, .75, 2.0)]; SKY_REACH = lambda t: 330 + 830 * math.exp(-(t / 34) ** 2)
GROUND = [(12, .7, 1.0, 11), (34, .4, .9, 6.0), (60, .12, .7, 3.4)]; GROUND_REACH = lambda t: 520 + 1000 * (t / 88) ** 1.5
def dune_plates():
    im, ly, lt = desert(); full = place(im, None, W / 2, 260, VX); dy = np.zeros((H, W), np.float32); dy[HOR - 260:HOR - 260 + ly.shape[0]] = ly; r = np.arange(H)[:, None]
    dens = np.clip((r - HOR - 120) / 340.0, 0, 1) * .10 * np.ones((1, W)) * (.4 + 1.2 * cv2.resize(np.random.default_rng(2).random((9, 48)), (W, H), interpolation=cv2.INTER_CUBIC)); dt = shrink(rays.dots(W, H, dens, 3)) & (dy < 60); full = tidy(full, dy); land_ = np.where(dy <= 300, full, 0); return np.where(dy > 300, full, 0).astype(np.uint8), np.where((land_ == 1) & dt, 2, land_).astype(np.uint8), dy, full

if __name__ == "__main__":
    L = {}; hills, land_, dy, full = dune_plates(); hills, land_, base = shoulders(hills, land_, full)
    im, hx, hy = church(*CHURCHES["left"]); L["left"] = place(im, None, hx, hy, EDGE + LEFT); im, hx, hy = church(*CHURCHES["right"]); L["right"] = place(im, None, hx, hy, EDGE + RIGHT)
    im, hx, hy = king_plate(); L["king"] = place(im, None, hx, hy, VX + KX * PPM); sh, sm = shadow("../buf/king_t.npz"); kn = np.zeros((H, W), np.uint8)
    for i in (1, 0): im, hx, hy, x = knight_plate(i); kn = lay(kn, place(im, None, hx, hy, x, base[i]))
    man, men = L["king"] > 0, kn > 0; quiet = around(cv2.resize(man.astype(np.uint8), None, fx=.25, fy=.25, interpolation=cv2.INTER_AREA), 11); quiet = cv2.resize(quiet.astype(np.uint8), (W, H), interpolation=cv2.INTER_LINEAR) > 0
    sky = np.zeros((H, W), bool); sky[:HOR + 30] = shrink(rays.burst(W, HOR + 30, VX, HOR + 4, 11, SKY, SKY_REACH, cap=1130)); sky &= ~quiet & ~around(men, 12) & (full == 0)
    g = np.zeros((H, W), bool); g[HOR:] = shrink(rays.burst(W, H - HOR, VX, -4, 12, GROUND, GROUND_REACH, False, spread=78)); g &= (dy < 60) & (land_ == 1) & ~under(man) & ~around(sm, 20)
    from export import tufts, SHRUBS
    out = np.where(sky, 1, 0).astype(np.uint8)
    for p in (hills, L["left"], L["right"], kn, land_, np.where(g, 2, 0), sh, tufts(W, H, SHRUBS, 8), L["king"]): out = lay(out, p)
    a = Image.fromarray(e.colour(out, e.BLACK)[:, EDGE:-EDGE]); a.save("../buf/a.png"); a.resize((1920, int(H * 1920 / NOMINAL)), Image.LANCZOS).save("../buf/a_small.png")
