"""Makes the walking king out of a clip on green: one stride that closes on itself.

The picture is stored as two grey plates, one above the other: how much light, and how solid. The page paints them in
the cream and black of the scene, so no green can be left on an edge. The cross comes from the still picture, because
the green light in the clip turned its gold red. It follows the staff of the clip.

FOOTER_CLIP=king.mp4 FOOTER_OUT=public/footer python walk.py"""
import os
import subprocess
import tempfile
import cv2
import numpy as np
from PIL import Image
from green import key

OUT = os.environ.get("FOOTER_OUT", "web")
FIRST, FRAMES, FPS = 49, 24, 24          # frame 73 is the closest copy of frame 49, one whole stride later
CROSS = 156          # rows of the still picture that hold the cross
SIZES = {"king-walk": (1248, 25), "king-walk-small": (768, 26)}          # width of a frame, how hard to squeeze


def clip(path):
    with tempfile.TemporaryDirectory() as folder:
        subprocess.run(["ffmpeg", "-v", "error", "-i", path, "-vf", f"trim=start_frame={FIRST}:end_frame={FIRST + FRAMES + 1}", "-fps_mode", "passthrough", f"{folder}/%03d.png"], check=True)
        return [cv2.imread(f"{folder}/{i + 1:03d}.png").astype(np.float32) for i in range(FRAMES + 1)]


def still():
    a = np.asarray(Image.open(f"{OUT}/king.avif").convert("RGBA")).astype(np.float32)
    solid = a[..., 3] / 255
    paper = np.where(np.arange(a.shape[0])[:, None] < CROSS, 200, 239)
    return solid, np.clip((a[..., 0] - 10) / (paper - 10), 0, 1) * solid


def tone(lights, solids, target, solid):
    """The clip is flatter than the engraving. This curve gives it the same share of black, grey and cream."""
    mine = np.concatenate([l[400:][s[400:] > 0.98] for l, s in zip(lights, solids)])
    theirs = target[400:][solid[400:] > 0.98]
    steps = np.linspace(0, 1, 129)
    curve = np.interp(np.linspace(0, 1, 65), np.quantile(mine, steps), np.quantile(theirs, steps))
    curve = cv2.GaussianBlur(np.pad(curve, 6, "edge").reshape(1, -1).astype(np.float32), (0, 0), 1.6)[0, 6:-6]
    curve[0], curve[-1] = 0, 1
    return lambda light: np.interp(light, np.linspace(0, 1, 65), np.maximum.accumulate(curve)).astype(np.float32)


def follow(lights, target):
    """Where the cross of the still picture sits in every frame: a small turn and shift, evened out round the loop."""
    head = np.uint8(target[: CROSS + 60] * 255)
    moves = []
    move = np.float32([[1, 0, 0], [0, 1, 0]])
    for light in lights:
        _, move = cv2.findTransformECC(head[:, 440:650], np.uint8(np.clip(light, 0, 1) * 255), move @ np.float32([[1, 0, 0], [0, 1, 0], [0, 0, 1]]) if moves else np.float32([[1, 0, 440], [0, 1, 0]]) + np.float32([[0, 0, PAD[0]], [0, 0, PAD[1]]]), cv2.MOTION_EUCLIDEAN, (3, 300, 1e-6), None, 7)
        moves.append(move.copy())
    table = np.array([[np.arcsin(m[1, 0]), m[0, 2], m[1, 2]] for m in moves])
    return (np.roll(table, 1, 0) + 2 * table + np.roll(table, -1, 0)) / 4


PAD = (24, 24)          # room round the still picture, in its own pixels


def main():
    solid, target = still()
    high, wide = solid.shape
    frames = clip(os.environ["FOOTER_CLIP"])
    keyed = [key(f) for f in frames[:FRAMES]]
    seen = np.max([s for s, _ in keyed], 0) > 0.5
    top, low = np.nonzero(seen.any(1))[0][[0, -1]]
    k = high / (low + 1 - top)
    detector, matcher = cv2.SIFT_create(6000), cv2.BFMatcher()
    a, b = detector.detectAndCompute(np.uint8(keyed[0][1] * 255), None), detector.detectAndCompute(np.uint8(target * 255), None)
    pairs = [m for m, n in matcher.knnMatch(a[1], b[1], k=2) if m.distance < 0.75 * n.distance]
    across = float(np.median([b[0][m.trainIdx].pt[0] - k * a[0][m.queryIdx].pt[0] for m in pairs]))
    size = (wide + 2 * PAD[0], high + 2 * PAD[1])
    lay = np.float32([[k, 0, across + PAD[0]], [0, k, high - k * (low + 1) + PAD[1]]])
    print(f"scale {k:.4f}, across {across:.1f}, {len(pairs)} matches")
    put = lambda p: np.clip(cv2.warpAffine(p, lay, size, flags=cv2.INTER_CUBIC), 0, 1)
    solids, lights = zip(*[(put(s.astype(np.float32)), put(l.astype(np.float32))) for s, l in keyed])
    curve = tone(lights, solids, target, solid)
    lights = [curve(l) * s for l, s in zip(lights, solids)]
    places = follow(lights, target)
    ends = []
    for i, (turn, x, y) in enumerate(places):
        c, s = np.cos(turn), np.sin(turn)
        move = np.float32([[c, -s, x - 440 * c], [s, c, y - 440 * s]])
        # the clip's own cross goes, down to the knob it stands on
        cut = y + CROSS
        ends.append(cut / size[1])
        rows = np.arange(size[1], dtype=np.float32)[:, None]
        keep = np.clip(rows - cut + 1, 0, 1)
        block = np.zeros_like(solids[i])
        block[:, int(x) - 30 : int(x) + 240] = 1
        keep = np.maximum(keep, 1 - block)
        cross = [cv2.warpAffine(np.where(np.arange(high)[:, None] < CROSS, p, 0).astype(np.float32), move, size, flags=cv2.INTER_CUBIC) for p in (solid, target)]
        solids[i][:] = np.clip(np.maximum(solids[i] * keep, cross[0]), 0, 1)
        lights[i][:] = np.clip(np.maximum(lights[i] * keep, cross[1]), 0, 1)
    print("the cross ends at", [round(e, 4) for e in ends], "x", places[:, 1].round(1).tolist())
    for name, (w, crf) in SIZES.items():
        h = round(w * size[1] / size[0] / 2) * 2
        path = f"{OUT}/{name}.mp4"
        pipe = subprocess.Popen(["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "gray", "-s", f"{w}x{h * 2}", "-r", str(FPS), "-i", "-", "-vf", "scale=in_range=full:out_range=tv:out_color_matrix=bt709,format=yuv420p", "-c:v", "libx264", "-preset", "veryslow", "-crf", str(crf), "-g", str(FRAMES), "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", "-color_range", "tv", "-movflags", "+faststart", "-an", path], stdin=subprocess.PIPE)
        for l, s in zip(lights, solids):
            small = [cv2.resize(p, (w, h), interpolation=cv2.INTER_AREA) for p in (l, s)]
            pipe.stdin.write((np.vstack(small) * 255).round().astype(np.uint8).tobytes())
        pipe.stdin.close()
        pipe.wait()
        print(f"{name}: {w}x{h}, {os.path.getsize(path) / 1024:.0f} KB; box in the still picture: {-PAD[0] / wide:.5f} {-PAD[1] / high:.5f} {size[0] / wide:.5f} {size[1] / high:.5f}")
    if os.environ.get("KEEP"):
        for i in range(FRAMES):
            np.save(f"{os.environ['KEEP']}/{i:02d}.npy", np.stack([lights[i], solids[i]]).astype(np.float16))


if __name__ == "__main__":
    main()
