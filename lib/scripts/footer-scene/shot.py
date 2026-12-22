"""One building or figure on its own: turn it, light it, engrave it. Used by the scene and for looking closely."""
import numpy as np, math, os, sys, time
import buffers, engrave as e
from PIL import Image

def turned(path, deg, out, scale=1.0, move=(0, 0, 0), centre=(0, 0)):
    d = dict(np.load(path)); c, s = math.cos(math.radians(deg)), math.sin(math.radians(deg)); v = d["v"].copy(); x, y = v[..., 0] - centre[0], v[..., 1] - centre[1]
    d["v"] = np.stack([(x * c - y * s) * scale + move[0], (x * s + y * c) * scale + move[1], v[..., 2] * scale + move[2]], -1).astype(np.float32); d["uv"] = d["uv"] * scale; np.savez(out, **d); return out

def shoot(name, meshes, box, ppm, far, eye, sun, ss=3, samples=24, ao=9.0, again=True, casters=(), **cam):
    """box: left, right, bottom, top in metres at the picture plane (y = 0); ppm: picture pixels per metre there."""
    l, r, b, t = box; W, H = int(round((r - l) * ppm)), int(round((t - b) * ppm)); out = f"../buf/{name}"
    if again:
        cx, cz = (l + r) / 2, (b + t) / 2; wide = r - l
        t0 = time.time(); buffers.render(meshes, dict(eye=(cx if cam.get("follow", True) else 0, -far, eye), far=far, wide=wide, shift=(0, (cz - eye) / wide), **{k: v for k, v in cam.items() if k == "soft"}), out, (W * ss, H * ss), sun, samples, ao, casters); print(name, (W, H), "data %.0f s" % (time.time() - t0), flush=True)
    return buffers.read(out), ppm

def engrave(name, d, ppm, ss=3, how=None, **kw):
    t = time.time(); ink, solid, dd = e.cut(d, how or e.stone, ss=ss, **{"scale": ppm, **kw}); im = e.print_down(ink, solid, ss, dd["mat"] == e.GOLD); np.save(f"../out/{name}.npy", im); print(name, im.shape, "cut %.0f s" % (time.time() - t), flush=True); return im

def both(im, path, scale=1):
    """The same plate on a black sky and on a cream one."""
    a = np.hstack([e.colour(im, e.BLACK), e.colour(im, e.CREAM)]); a = Image.fromarray(a); a = a.resize((int(a.width * scale), int(a.height * scale)), Image.LANCZOS) if scale != 1 else a; a.save(path)
