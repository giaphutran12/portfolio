"""The walk: ten engraved frames of the king and of each knight, one full stride from the plate.
frames.py king 0 5 cuts frames 0 to 4; frames.py knights 0 5 the same for the three knights."""
import sys; from scene import *; from king import king
N = 10; what, a, b = sys.argv[1], int(sys.argv[2]), int(sys.argv[3])
for i in range(a, b):
    if what == "king":
        t = (STRIDE + i / N) % 1; king(t, math.radians(YAW)).save(f"../buf/f{i}.npz"); turned(f"../buf/f{i}.npz", YAW, f"../buf/f{i}_t.npz"); shoot(f"f{i}", [f"../buf/f{i}_t.npz"], KBOX, PPM, FAR, EYE, SUN_KING, 3, 10, 1.0)
        im = engrave(f"f{i}", buffers.read(f"../buf/f{i}"), PPM, 3, e.rider, **KING); np.save(f"../out/walk_king_{i}.npy", im); np.save(f"../out/walk_shadow_{i}.npy", shadow(f"../buf/f{i}_t.npz")[0])
        for x in (f"../buf/f{i}.npz", f"../buf/f{i}_t.npz", f"../buf/f{i}_shape.exr", f"../buf/f{i}_light.exr"): os.remove(x)
    else:
        for k, (x, D, t0, *_) in enumerate(KNIGHTS):
            n = f"n{k}_{i}"; im, *_ = knight_plate(k, (t0 + i / N) % 1, n); np.save(f"../out/walk_knight{k}_{i}.npy", im)
            for q in (f"../buf/{n}.npz", f"../buf/{n}_t.npz", f"../buf/{n}_shape.exr", f"../buf/{n}_light.exr", f"../out/{n}.npy"): os.remove(q)
