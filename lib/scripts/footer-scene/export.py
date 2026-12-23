"""Lays out both pictures, the wide one and the phone one, and writes the plates and their places for the page.

FOOTER_PICTURES=folder FOOTER_OUT=public/footer FOOTER_CSS=components/layout/site-footer/layers.module.css python export.py"""
import io
import math
import os
import cv2
import numpy as np
from PIL import Image
import rays
from cut import CREAM, INK, cut
from ground import heights, view

OUT, CSS = os.environ.get("FOOTER_OUT", "web"), os.environ.get("FOOTER_CSS", "web/layers.module.css")
os.makedirs(OUT, exist_ok=True)
SHARP = 1.1          # picture pixels for every pixel of the drawing
SHEETS = {
    "wide": dict(size=(4800, 1640), horizon=1180, king=(1400, 1562), church=dict(left=(700, 0, 90), right=(660, 0, 90)), room=1560),
    "phone": dict(size=(1170, 1600), horizon=1110, king=(1150, 1540), church=dict(left=(400, 0, 14), right=(372, 0, 18)), room=9999),
}
DUNES = {
    "wide": [(58, 3.45, 13, 40, -60, -8, 16, 6, 0.4), (60, 3.45, 13, 40, 8, 60, 16, 6, 2.1), (105, 5.0, 20, 50, -160, -10, 50, 12, 1.1), (112, 5.0, 20, 50, 6, 160, 50, -10, 3.3), (170, 5.4, 30, 60, -80, 100, 70, 14, 0.3)],
    "phone": [(46, 10.0, 30, 30, -34, 1.5, 7.0, 0, 0.5), (47, 10.0, 30, 30, -1.5, 34, 7.0, 0, 2.2), (120, 8.0, 40, 50, -60, 60, 26, 10, 1.1)],
}
NEAR = [(17.5, 0.34, 4.0, 9, 3.6, 19, 5, 3, 0.8), (13.5, 0.30, 3.4, 8, -18, -4.6, 5, 2.5, 2.0)]
CREAM_, INK_ = CREAM / 255, INK / 255


def unit(*v):
    return np.array(v, np.float32) / np.linalg.norm(v)


MOON, GLOW = unit(-0.62, -0.42, 0.66), unit(0.0, 0.94, 0.34)


def hill_tone(x, y, z, n, d):
    """The moon stands to the left, as it does on the churches; the light behind the king catches the backs of the dunes."""
    return 0.07 + 0.62 * np.clip(n @ MOON - 0.42, 0, 1) + 0.9 * np.clip(n @ GLOW - 0.36, 0, 1) - 0.10 * np.clip((60 - d) / 60, 0, 1)


def phone_hills(x, y, z, n, d):
    """Two steep shoulders under the churches, sinking into black behind the king and towards his feet."""
    side = np.clip((np.abs(x) * 2990 / d - 110) / 420, 0, 1)
    return 0.05 + 0.34 * side * np.clip((z + 1.5) / 9, 0, 1) + 0.5 * np.clip(n @ GLOW - 0.36, 0, 1)


def sand_tone(x, y, z, n, d):
    """Flat sand: most light where he stands, dying out towards the edges and towards us."""
    pool = np.exp(-((x / 6.2) ** 2) - ((y + 0.4) / 5.5) ** 2)
    path = np.exp(-((x / (1.4 + d * 0.16)) ** 2)) * np.clip((d - 14) / 30, 0, 1)
    return 0.05 + 0.40 * pool + 0.30 * path + 0.9 * np.clip(n @ MOON - 0.66, 0, 1)


def shadow(q, W, H, horizon, feet, left):
    """The light is behind him, so his shadow falls towards us: his own outline, laid flat, soft at the far end."""
    a = (q[..., 3] > 0.5).astype(np.float32)
    h, w = a.shape
    X, Y = np.meshgrid(np.arange(W, dtype=np.float32), np.arange(H, dtype=np.float32))
    d0 = feet - horizon
    d = np.maximum(Y - horizon, 1)
    up = (1 - d0 / d) * 0.62 * h          # height on him whose shadow falls here
    middle = left + w / 2
    m = cv2.remap(a, middle - left + (X - W / 2) * d0 / d + W / 2 - middle, h - 1 - up, cv2.INTER_LINEAR, borderValue=0) * (Y > feet - 6)
    soft = cv2.GaussianBlur(m, (0, 0), 9)
    far = np.clip((Y - feet) / 90, 0, 1)
    under = np.zeros((H, W), np.float32)          # close under every hoof it is darkest
    foot = a[-26:].max(0)
    n, label = cv2.connectedComponents((foot > 0).astype(np.uint8)[None])
    for i in range(1, n):
        c = np.nonzero(label[0] == i)[0]
        if len(c) > 20:
            cv2.ellipse(under, (int(left + c.mean()), feet - 3), (int(len(c) * 0.62), 15), 0, 0, 360, 1, -1, cv2.LINE_AA)
    return np.maximum((m * (1 - far) + soft * far) * (1 - 0.35 * far), cv2.GaussianBlur(under, (0, 0), 3))


def save(name, rgba, quality):
    """rgba: premultiplied colour 0..255 and transparency 0..1."""
    a = rgba[..., 3:]
    colour = np.where(a > 0.002, rgba[..., :3] / np.maximum(a, 0.002), CREAM)
    img = Image.fromarray(np.dstack([np.clip(colour, 0, 255), a * 255]).round().astype(np.uint8))
    if os.environ.get("KEEP"):
        img.save(f"{OUT}/{name}.png")
    b = io.BytesIO()
    img.save(b, "AVIF", quality=quality, speed=3, subsampling="4:2:0")
    with open(f"{OUT}/{name}.avif", "wb") as f:
        f.write(b.getvalue())
    print(f"{name}: {img.size}, {len(b.getvalue()) / 1024:.0f} KB")
    return img


def plate(cream, land):
    cream = np.clip(cream, 0, 1)[..., None]
    return np.dstack([(INK + (CREAM - INK) * cream) * land[..., None], land])


def around(mask, r):
    small = cv2.resize(mask.astype(np.uint8), None, fx=0.25, fy=0.25, interpolation=cv2.INTER_AREA)
    k = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * r + 1, 2 * r + 1))
    return cv2.resize(cv2.dilate(small, k), (mask.shape[1], mask.shape[0]), interpolation=cv2.INTER_LINEAR) > 0


def trimmed(rgba):
    ys, xs = np.nonzero(rgba[..., 3] > 0.01)
    y, x = max(ys.min() - 2, 0), max(xs.min() - 2, 0)
    return rgba[y : ys.max() + 3, x : xs.max() + 3], x, y


def main():
    rules, seen = {}, {}
    pictures = {n: cut(n, round(h * SHARP)) for n, h in (("king", 1400), ("left", 700), ("right", 660))}
    for n, q in pictures.items():
        seen[n] = save(n, q, dict(king=60, left=52, right=52)[n])
    for sheet, o in SHEETS.items():
        (W, H), horizon, rule, middle = o["size"], o["horizon"], [], o["size"][0] / 2

        def note(name, x, y, w, h, file, extra=()):
            u = lambda n: f"calc({n:.6g} * var(--u))"
            where = f"left: calc(50% + {x - middle:.6g} * var(--u));"
            if name in ("left", "right"):          # a church keeps to its edge of the page, but never strays far from the king
                where = f"left: max({u(x)}, calc(50% - {o['room']} * var(--u)));" if name == "left" else f"left: auto;\n  right: max({u(x)}, calc(50% - {o['room']} * var(--u)));"
            rule.append(f".{name} {{\n  top: {u(y)};\n  {where}\n  width: {u(w)};\n  height: {u(h)};\n" + "".join(f"  {e}\n" for e in extra) + f'  --picture: url("/footer/{file}.avif");\n}}')

        def add(name, rgba, extra=lambda x, y, w, h: ()):
            q, x, y = trimmed(rgba)
            seen[f"{sheet}-{name}"] = save(f"{sheet}-{name}", q, 50)
            h, w = q.shape[:2]
            note(name, x, y, w, h, f"{sheet}-{name}", extra(x, y, w, h))

        kh, feet = o["king"]
        k = pictures["king"]
        kw = kh * k.shape[1] / k.shape[0]
        q = cv2.resize(k, (round(kw), kh), interpolation=cv2.INTER_AREA)
        kx = round(middle - kw * o.get("lean", 0.5))
        man = np.zeros((H, W), np.float32)
        x0, x1 = max(kx, 0), min(kx + q.shape[1], W)
        man[feet - kh : feet, x0:x1] = q[..., 3][:, x0 - kx : x1 - kx]
        hills, there = view(heights(DUNES[sheet], 0.004), W, H, horizon, 30, 900, hill_tone if sheet == "wide" else phone_hills)
        sand, here = view(heights(NEAR if sheet == "wide" else [], 0.012), W, H, horizon, 5.0, 34, sand_tone)
        sky = rays.burst(W, horizon + 30, W // 2, horizon - 30, 11 if sheet == "wide" else 23, [(9, 0.8, 1.0, 6.0), (30, 0.45, 0.95, 3.2), (70, 0.2, 0.8, 1.9)] if sheet == "wide" else [(5, 0.8, 1.0, 6.0), (13, 0.5, 0.95, 3.4), (24, 0.3, 0.8, 2.0)], (lambda t: 420 + 760 * math.exp(-((t / 44) ** 2))) if sheet == "wide" else (lambda t: 560 + 560 * math.exp(-((t / 34) ** 2))), cap=1130 if sheet == "wide" else 1010, spread=74 if sheet == "wide" else 30)
        light = np.zeros((H, W), np.float32)
        light[: horizon + 30] = cv2.resize(sky, (W, horizon + 30), interpolation=cv2.INTER_AREA) / 255
        light *= ~around(man > 0.3, 9)
        churches = {}
        for name, (high, _, x) in o["church"].items():
            p = pictures[name]
            wide = round(high * p.shape[1] / p.shape[0])
            inset = (W - 2880) // 2 if sheet == "wide" else 0          # the wide ones stand near the edges of a page 2880 wide
            at = inset + x if name == "left" else W - inset - x - wide
            base = round(np.percentile(np.argmax(there > 0.5, 0)[at : at + wide], 85)) + 4          # its lowest corner just touches the sand
            churches[name] = (high, base, x)
            light[max(0, base - high - 60) :, max(0, at - 18) : at + wide + 18] = 0          # no ray behind a church
        count, label, stats, _ = cv2.connectedComponentsWithStats((light > 0.2).astype(np.uint8))
        light *= ~np.isin(label, np.nonzero(stats[:, 3] < 26)[0])          # crumbs left by the clear space round him
        streak = rays.burst(W, H - horizon, W // 2, -4, 12, [(8, 0.7, 1.0, 8), (18, 0.4, 0.9, 4.5), (30, 0.15, 0.7, 2.6)], lambda t: 520 + 1000 * (t / 88) ** 1.5, False, spread=78)
        streaks = np.zeros((H, W), np.float32)
        streaks[horizon:] = cv2.resize(streak, (W, H - horizon), interpolation=cv2.INTER_AREA) / 255
        dark = shadow(q, W, H, horizon, feet, kx)
        streaks *= (here > 0.5) * ~around((man > 0.3) | (dark > 0.35), 6)
        grow = lambda x, y, w, h: (f"--light: {(middle - x) / w * 100:.4g}% {(horizon - y) / h * 100:.4g}%;",)
        add("rays", np.dstack([light[..., None] * CREAM, light]), grow)
        add("hills", plate(hills, there))
        for name, (high, base, x) in churches.items():
            p = pictures[name]
            note(name, x, base - high, high * p.shape[1] / p.shape[0], high, name)
        fade = np.clip((np.arange(H, dtype=np.float32) - (horizon + 40)) / 46, 0, 1)[:, None] if sheet == "wide" else np.clip((np.arange(H, dtype=np.float32) - (horizon + 60)) / 60, 0, 1)[:, None]
        add("land", plate(sand * (1 - dark), here * fade))
        add("streaks", np.dstack([streaks[..., None] * CREAM, streaks]), grow)
        note("king", kx, feet - kh, kw, kh, "king")
        rules[sheet] = f".stage {{\n  --tall: {H};\n}}\n\n" + "\n\n".join(rule)
    wide = "\n".join("  " + line if line else line for line in rules["wide"].split("\n"))
    with open(CSS, "w") as f:
        f.write("/* Written by lib/scripts/footer-scene/export.py, in pixels of the drawing.\n   Change the picture there, not here. */\n\n" + rules["phone"] + "\n\n@media (width >= 600px) {\n" + wide + "\n}\n")
    print("all pictures together:", round(sum(os.path.getsize(f"{OUT}/{f}") for f in os.listdir(OUT) if f.endswith(".avif")) / 1024), "KB")


if __name__ == "__main__":
    main()
