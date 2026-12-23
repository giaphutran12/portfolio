"""Takes a figure off its green. The green comes out of every half covered pixel, and the edge takes its light from inside the figure, so there is no rim, green or grey."""
import cv2
import numpy as np


def key(frame):
    """frame: blue, green, red, 0..255. Gives how solid every pixel is and the light on it, both 0..1, the light not yet multiplied."""
    b, g, r = cv2.split(frame.astype(np.float32))
    sky = np.median(frame[:16].reshape(-1, 3), 0)
    solid = 1 - np.clip((g - np.maximum(r, b)) / (sky[1] - max(sky[0], sky[2])), 0, 1)
    solid = np.clip((cv2.GaussianBlur(solid, (0, 0), 0.7) - 0.14) / 0.74, 0, 1)
    _, label, stats, _ = cv2.connectedComponentsWithStats((solid > 0.25).astype(np.uint8))
    solid = np.where(np.isin(label, np.nonzero(stats[:, 4] < 40)[0]), 0, solid)
    light = np.clip((r - (1 - solid) * sky[2]) / np.maximum(solid, 0.05), 0, 255) / 255
    core = cv2.erode((solid > 0.98).astype(np.float32), np.ones((3, 3), np.uint8))
    near, weight = cv2.GaussianBlur(light * core, (0, 0), 1.6), cv2.GaussianBlur(core, (0, 0), 1.6)
    return solid, np.where((core < 0.5) & (weight > 0.02), near / np.maximum(weight, 0.02), light).astype(np.float32)
