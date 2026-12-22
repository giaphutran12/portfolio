"""Composes both pictures, the wide one and the phone one, and writes the web layers with their places. Run after scene.py and frames.py."""
import io, json; from scene import *
OUT = os.environ.get("FOOTER_OUT", "../web"); os.makedirs(OUT, exist_ok=True); N = 10; PLACES = {"wide": dict(width=W, height=H, layers={}), "phone": dict(width=1170, height=1760, layers={})}
def save(name, x):
    """One plate as a picture: nothing, cream, black, gold. Lossless, so every pixel stays one ink."""
    p = np.array([[0, 0, 0, 0], [*e.CREAM, 255], [*e.BLACK, 255], [*e.GILT, 255]], np.uint8)[x]; b = io.BytesIO(); Image.fromarray(p).save(b, "WEBP", lossless=True, quality=100, method=6); open(f"{OUT}/{name}.webp", "wb").write(b.getvalue()); return len(b.getvalue())
def trim(x, w, h, grow=2):
    ys, xs = np.nonzero(x); a, b, c, d = max(0, ys.min() - grow), min(h, ys.max() + 1 + grow), max(0, xs.min() - grow), min(w, xs.max() + 1 + grow); return x[a:b, c:d], c, a
def note(sheet, name, x, y, w, h, hang, **more):
    """Where a plate goes, in canvas pixels: down from the top, and across from the middle, the left edge or the right edge of the page."""
    W_ = PLACES[sheet]["width"]; PLACES[sheet]["layers"][name] = dict(hang=hang, x=round({"middle": x - W_ / 2, "left": x, "right": W_ - x - w}[hang], 2), y=round(y, 2), width=round(w, 2), height=round(h, 2), **more)
def layer(sheet, name, x, scale=1.0, at=(0, 0), hang="middle"):
    """Trims a plate, saves it, notes its place."""
    t, ox, oy = trim(x, x.shape[1], x.shape[0]); size = save(f"{sheet}-{name}", t.astype(np.uint8)); note(sheet, name, at[0] + ox * scale, at[1] + oy * scale, t.shape[1] * scale, t.shape[0] * scale, hang, pixels=[t.shape[1], t.shape[0]], kb=round(size / 1024, 1))
def walk(name, files, hx, hy, x, scale=1.0, sheets=(("wide", 0, 0, 1.0),)):
    F = [np.load(f) for f in files]; u = np.any([f > 0 for f in F], 0); ys, xs = np.nonzero(u); a, b, c, d = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1; C = [f[a:b, c:d].astype(np.uint8) for f in F]; size = save(name, np.vstack([np.hstack(C[:5]), np.hstack(C[5:])]))
    return u, dict(ox=c - hx, oy=a - hy, w=d - c, h=b - a, kb=round(size / 1024, 1))
def put(sheet, name, s, cx, cy, scale, file): note(sheet, name, cx + s["ox"] * scale, cy + s["oy"] * scale, s["w"] * scale, s["h"] * scale, "middle", pixels=[s["w"], s["h"]], kb=s["kb"], file=file, frames=N)
SHRUBS = [(VX + x, y, s_, n) for x, y, s_, n in ((-1250, 1530, 60, 7), (-980, 1590, 74, 5), (1200, 1500, 62, 7), (920, 1585, 80, 5), (-680, 1300, 24, 7), (740, 1290, 26, 8), (-1080, 1260, 20, 9), (1150, 1262, 20, 9), (-1720, 1420, 40, 6), (-2080, 1560, 70, 6), (1640, 1400, 38, 6), (1980, 1540, 72, 6))]
def tufts(w, h, spots, seed, clear=(0, 0)):
    t = np.zeros((h * 3, w * 3), np.uint8); q = np.random.default_rng(seed)
    for x, y, s_, n in spots:
        for _ in range(n):
            at = x + q.normal() * s_ * 2.6
            if not clear[0] < at < clear[1]: rays.shrub(t, at, y + q.normal() * s_ * .35, s_ * q.uniform(.6, 1.1), q, 3)
    return np.where(shrink(t), 2, 0).astype(np.uint8)
PHONE_SKY = [(7, .8, 1.0, 6.5), (16, .4, .9, 3.4), (34, .15, .7, 2.0)]
def quiet_of(m, h, w, r=11):
    s = cv2.resize(m.astype(np.uint8), None, fx=.25, fy=.25, interpolation=cv2.INTER_AREA); return cv2.resize(around(s, r).astype(np.uint8), (w, h), interpolation=cv2.INTER_LINEAR) > 0

if __name__ == "__main__":
    hills, land_, dy, full = dune_plates(); hills, land_, base = shoulders(hills, land_, full); left, lx, lyy = church(*CHURCHES["left"]); right, rx, ry = church(*CHURCHES["right"]); kx = VX + KX * PPM; hx, hy = -KBOX[0] * PPM, (KBOX[3] - EYE) * PPM
    ku, ks = walk("king", [f"../out/walk_king_{i}.npy" for i in range(N)], hx, hy, 0); su, ss_ = walk("shadow", [f"../out/walk_shadow_{i}.npy" for i in range(N)], VX, HOR, 0); kn = []
    for i, (x, D, *_) in enumerate(KNIGHTS): ppm = PPM * FAR / D; kn.append((*walk(f"knight-{i + 1}", [f"../out/walk_knight{i}_{j}.npy" for j in range(N)], -NBOX[0] * ppm, NBOX[3] * ppm, 0), x, base[i], ppm))
    side = lambda a: np.where((np.arange(W) >= EDGE) & (np.arange(W) < W - EDGE), a, 0)[:, EDGE:-EDGE]; man = place(ku.astype(np.uint8), None, hx, hy, kx) > 0; men = np.zeros((H, W), bool)
    for u, s, x, y, ppm in kn: men |= place(u.astype(np.uint8), None, -NBOX[0] * ppm, NBOX[3] * ppm, x, y) > 0
    sky = np.zeros((H, W), bool); sky[:HOR + 30] = shrink(rays.burst(W, HOR + 30, VX, HOR + 4, 11, SKY, SKY_REACH, cap=1130)); sky &= ~quiet_of(man, H, W) & ~around(men, 12) & (full == 0)
    g = np.zeros((H, W), bool); g[HOR:] = shrink(rays.burst(W, H - HOR, VX, -4, 12, GROUND, GROUND_REACH, False, spread=78)); g &= (dy < 60) & (land_ == 1) & ~under(man) & ~around(su, 20)
    # the wide picture
    layer("wide", "rays", np.where(sky, 1, 0)); layer("wide", "hills", hills); layer("wide", "land", land_); layer("wide", "streaks", np.where(g, 2, 0)); layer("wide", "shrubs", tufts(W, H, SHRUBS, 8))
    for name, p, cx, cy, x, hang in (("church", left, lx, lyy, LEFT, "left"), ("cathedral", right, rx, ry, RIGHT, "right")): q = side(place(p, None, cx, cy, EDGE + x)); layer("wide", name, q, 1, (0 if hang == "left" else W - NOMINAL, 0), hang)
    for i, (u, s, x, y, ppm) in enumerate(kn): put("wide", f"knight-{i + 1}", s, x, y, 1, f"knight-{i + 1}")
    put("wide", "shadow", ss_, VX, HOR, 1, "shadow"); put("wide", "king", ks, kx, HOR, 1, "king"); PLACES["wide"]["point"] = [0, HOR + 4]
    # the phone picture: he and the ground a little larger, the churches cropped behind him
    pw, ph, ph0, z = 1170, 1760, 1250, 1.16; half = int(round(pw / 2 / z)); X0, X1, Y0 = VX - half - 4, VX + half + 4, HOR - 60; at = (pw / 2 - (VX - X0) * z, ph0 - (HOR - Y0) * z); k1 = min(H, HOR + int((ph - ph0) / z) + 3)
    def church_at(p, cx, cy, x): out = np.zeros((ph, pw + 40), np.uint8); h_, w_ = p.shape; x0, y0 = int(round(x + 20 - cx)), int(round(ph0 - cy)); a0, b0, a1, b1 = max(0, x0), max(0, y0), min(pw + 40, x0 + w_), min(ph, y0 + h_); out[b0:b1, a0:a1] = p[b0 - y0:b1 - y0, a0 - x0:a1 - x0]; return out[:, 20:-20]
    big = cv2.resize(ku.astype(np.uint8), None, fx=z, fy=z, interpolation=cv2.INTER_NEAREST); pm = np.zeros((ph, pw), bool); bx, by = int(round(pw / 2 + (KX * PPM - hx) * z)), int(round(ph0 - hy * z)); a0, b0 = max(0, bx), max(0, by); sub = big[b0 - by:ph - by, a0 - bx:pw - bx] > 0; pm[b0:b0 + sub.shape[0], a0:a0 + sub.shape[1]] = sub
    ps = np.zeros((ph, pw), bool); ps[:ph0 + 20] = shrink(rays.burst(pw, ph0 + 20, pw // 2, ph0 + 4, 23, PHONE_SKY, lambda t: 420 + 780 * math.exp(-(t / 30) ** 2), cap=1190)); ps &= ~quiet_of(pm, ph, pw)
    layer("phone", "rays", np.where(ps, 1, 0)); layer("phone", "hills", hills[Y0 - 60:, X0:X1], z, (at[0], at[1] - 60 * z)); layer("phone", "church", church_at(left, lx, lyy, 20)); layer("phone", "cathedral", church_at(right, rx, ry, 960)); layer("phone", "land", land_[Y0:k1, X0:X1], z, at); layer("phone", "streaks", np.where(g, 2, 0)[Y0:k1, X0:X1], z, at)
    layer("phone", "shrubs", tufts(pw, ph, ((70, 1660, 48, 5), (1095, 1620, 54, 5), (1060, 1385, 20, 5), (110, 1365, 18, 4)), 5, (270, 900))); put("phone", "shadow", ss_, pw / 2, ph0, z, "shadow"); put("phone", "king", ks, pw / 2 + KX * PPM * z, ph0, z, "king"); PLACES["phone"]["point"] = [0, ph0 + 4]
    json.dump(PLACES, open(f"{OUT}/places.json", "w"), indent=1, default=float); t = {s: round(sum(l["kb"] for l in v["layers"].values())) for s, v in PLACES.items()}; print({s: {k: (l["kb"], l["pixels"]) for k, l in v["layers"].items()} for s, v in PLACES.items()}); print("KB", t)
    # the places, as a stylesheet for the page
    if "FOOTER_CSS" in os.environ:
        def rules(sheet):
            P = PLACES[sheet]; out = [f".stage {{\n  --tall: {P['height']};\n}}"]
            for k, l in P["layers"].items():
                name = "".join(q if i == 0 else q.title() for i, q in enumerate(k.split("-"))); u = lambda n: f"calc({n:g} * var(--u))"; lines = [f"top: {u(l['y'])};", *({"middle": [f"left: calc(50% + {l['x']:g} * var(--u));"], "left": [f"left: {u(l['x'])};"], "right": ["left: auto;", f"right: {u(l['x'])};"]}[l["hang"]]), f"width: {u(l['width'])};", f"height: {u(l['height'])};"]
                if k in ("rays", "streaks"): lines.append(f"--light: {round((P['point'][0] - l['x']) / l['width'] * 100, 2)}% {round((P['point'][1] - l['y']) / l['height'] * 100, 2)}%;")          # the rays grow out of this point
                lines.append(f"--picture: url(\"/footer/{l.get('file') or sheet + '-' + k}.webp\");"); out.append(f".{name} {{\n" + "\n".join("  " + q for q in lines) + "\n}")
            return "\n\n".join(out)
        wide = "\n".join("  " + q if q else q for q in rules("wide").split("\n")); open(os.environ["FOOTER_CSS"], "w").write("/* Written by lib/scripts/footer-scene/export.py, in pixels of the canvas.\n   Change the picture there, not here. */\n\n" + rules("phone") + "\n\n@media (width >= 600px) {\n" + wide + "\n}\n")
    # look at both, the wide one also in a low window
    for s, width in (("wide", NOMINAL), ("wide", 3760), ("phone", 1170)):
        v = PLACES[s]; S = Image.new("RGB", (width, v["height"]), e.BLACK)
        for k in ("rays", "hills", "church", "cathedral", "knight-2", "knight-1", "land", "streaks", "shadow", "shrubs", "king"):
            if k not in v["layers"]: continue
            l = v["layers"][k]; p = Image.open(f"{OUT}/{l.get('file') or s + '-' + k}.webp").convert("RGBA"); p = p.crop((0, 0, *l["pixels"])) if "frames" in l else p; ww = int(round(l["width"])); p = p.resize((ww, int(round(l["height"]))), Image.NEAREST if ww == p.width else Image.LANCZOS); x = {"middle": width / 2 + l["x"], "left": l["x"], "right": width - l["x"] - l["width"]}[l["hang"]]; S.paste(p, (int(round(x)), int(round(l["y"]))), p)
        S.save(f"../buf/{s}{'' if width != 3760 else '-low'}.png")
