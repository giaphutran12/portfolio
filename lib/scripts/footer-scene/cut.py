"""Cuts an engraved picture out of its black. Inside the outline it is solid; outside, the light itself is the transparency, so fine strands stay and nothing leaves a halo.

The three source pictures are not in the repo. Put them in one folder and name it in FOOTER_PICTURES: king.png, left.png, right.png."""
import os
import cv2
import numpy as np
from PIL import Image

INK, CREAM, GOLD = (np.array(c, np.float32) for c in ((10, 10, 8), (239, 231, 216), (200, 169, 126)))
CLOSE = dict(king=7, left=9, right=9)
# open sky that the figure closes round: the loop of the reins
OPEN = dict(king=[(1668, 880)], left=[], right=[])
# the crosses: the sky shows between their arms
AIRY = dict(
    king=[(620, 0, 880, 216)],
    left=[(340, 350, 450, 500), (870, 50, 970, 190), (640, 610, 730, 740), (1100, 570, 1190, 700), (1350, 845, 1430, 960)],
    right=[(880, 150, 970, 250), (470, 875, 520, 925), (1280, 860, 1330, 915)],
)
STAFF_CROSS = (slice(0, 218), slice(630, 866))


def outline(g, name):
    line = (cv2.GaussianBlur(g, (0, 0), 0.8) > 26).astype(np.uint8)
    _, label, stats, _ = cv2.connectedComponentsWithStats(line)
    line = np.isin(label, np.nonzero(stats[:, 4] > 60)[0][1:]).astype(np.uint8)
    r = CLOSE[name]
    pad = r * 2
    kernel = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * r + 1, 2 * r + 1))
    closed = cv2.morphologyEx(cv2.copyMakeBorder(line, pad, pad, pad, pad, cv2.BORDER_CONSTANT), cv2.MORPH_CLOSE, kernel)
    for x0, y0, x1, y1 in AIRY[name]:
        closed[y0 + pad : y1 + pad, x0 + pad : x1 + pad] = line[y0:y1, x0:x1]
    sky = 1 - closed
    mask = np.zeros((sky.shape[0] + 2, sky.shape[1] + 2), np.uint8)
    for x, y in [(-pad, -pad), *OPEN[name]]:
        cv2.floodFill(sky, mask, (x + pad, y + pad), 2)
    return (sky != 2)[pad:-pad, pad:-pad]


def cut(name, high):
    """The picture as premultiplied colour and transparency, trimmed, `high` pixels tall."""
    a = np.asarray(Image.open(os.path.join(os.environ["FOOTER_PICTURES"], f"{name}.png")).convert("RGB")).astype(np.float32)
    g = a @ np.array([0.30, 0.59, 0.11], np.float32)
    body = outline(g, name)
    light = np.clip((g - 6) / 236, 0, 1)
    solid = cv2.GaussianBlur(cv2.erode(body.astype(np.uint8), np.ones((3, 3), np.uint8)).astype(np.float32), (0, 0), 0.8)
    alpha = np.maximum(light, solid)
    alpha[(g < 7) & ~body] = 0
    paper = np.broadcast_to(CREAM, (*g.shape, 3)).copy()
    if name == "king":
        paper[STAFF_CROSS] = GOLD
    over_black = INK + (paper - INK) * light[..., None]
    out = np.dstack([np.clip(over_black - INK * (1 - alpha[..., None]), 0, 255), alpha])
    ys, xs = np.nonzero(alpha > 0.3)
    out = out[ys.min() : ys.max() + 1, xs.min() : xs.max() + 1]
    k = high / out.shape[0]
    return cv2.resize(out, None, fx=k, fy=k, interpolation=cv2.INTER_AREA)
