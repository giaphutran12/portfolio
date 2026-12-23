"""Cuts the churches out of their green and gives each one the light of its distance: the further back, the darker.

Four pictures come on green. The two that stand furthest away were cut before: left.avif (the Savior on Spilled Blood)
and right.avif (Saint Peter's), from the commit "New King Baldwin and churches in the footer".

FOOTER_PICTURES=folder FOOTER_OUT=public/footer python churches.py"""
import io
import os
import cv2
import numpy as np
from PIL import Image
from cut import CREAM, INK
from green import key

IN, OUT = os.environ["FOOTER_PICTURES"], os.environ.get("FOOTER_OUT", "web")
# name: file, height in pixels, light
CHURCHES = {
    "eucharist": ("eucharist.png", 560, 1.0),
    "montreal": ("montreal.png", 800, 1.0),
    "sepulchre": ("sepulchre.png", 420, 0.8),
    "oratory": ("oratory.png", 640, 0.8),
    "savior": ("left.avif", 600, 0.6),
    "peter": ("right.avif", 520, 0.6),
}


def engraved(light):
    """The pictures are brown and soft. Their shadows go to black and their stone to cream, like the king."""
    t = np.clip((light - 0.16) / 0.68, 0, 1)
    return 0.45 * t + 0.55 * t * t * (3 - 2 * t)


def read(file):
    path = os.path.join(IN, file)
    if file.endswith(".avif"):
        a = np.asarray(Image.open(path).convert("RGBA")).astype(np.float32)
        return a[..., 3] / 255, np.clip((a[..., 0] - INK[0]) / (CREAM[0] - INK[0]), 0, 1)
    solid, light = key(cv2.imread(path))
    return solid, engraved(light)


def main():
    for name, (file, high, bright) in CHURCHES.items():
        solid, light = read(file)
        ys, xs = np.nonzero(solid > 0.4)
        box = (slice(ys.min(), ys.max() + 1), slice(xs.min(), xs.max() + 1))
        solid, light = solid[box], light[box] * solid[box] * bright
        wide = round(high * solid.shape[1] / solid.shape[0])
        solid, light = [cv2.resize(p.astype(np.float32), (wide, high), interpolation=cv2.INTER_AREA) for p in (solid, light)]
        soft = cv2.GaussianBlur(light, (0, 0), 0.8)
        light = np.clip(light + 0.5 * (light - soft), 0, solid)
        tone = np.divide(light, np.maximum(solid, 0.004))[..., None]
        picture = Image.fromarray(np.dstack([INK + (CREAM - INK) * tone, solid * 255]).round().clip(0, 255).astype(np.uint8))
        data = io.BytesIO()
        picture.save(data, "AVIF", quality=54, speed=3, subsampling="4:2:0")
        with open(f"{OUT}/{name}.avif", "wb") as f:
            f.write(data.getvalue())
        print(f"{name}: {picture.size}, {len(data.getvalue()) / 1024:.0f} KB")


if __name__ == "__main__":
    main()
