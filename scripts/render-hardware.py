"""Renders the camera's parts.

Every part is a height profile lit by one studio: a large softbox above and to the
left, a thin strip light to the right, a dark horizon and a pale floor. Metal
reflects that room, rubber and plastic mostly scatter it. The results are plain
images, so on the phone the camera costs no more than any other picture.

    python3 scripts/render-hardware.py        # needs numpy and Pillow

Only needed after changing a part. The images are committed.
"""

from pathlib import Path

import numpy as np
from PIL import Image

OUT = Path(__file__).resolve().parent.parent / "src/assets/hardware"
SCALE = 3  # image pixels per CSS pixel
SS = 3  # supersampling on top of that


def smooth(lo, hi, x):
    t = np.clip((x - lo) / (hi - lo), 0, 1)
    return t * t * (3 - 2 * t)


def studio(rx, ry, soft):
    """Light arriving from a direction. +y is up. `soft` blurs it, as roughness does."""
    s = soft + 0.03
    box = smooth(-0.95 - s, -0.95 + s, rx) * (1 - smooth(0.28 - s, 0.28 + s, rx))
    box = box * smooth(0.3 - s, 0.3 + s, ry) * (1 - smooth(0.93 - s, 0.93 + s, ry))
    strip = smooth(0.62 - s, 0.62 + s, rx) * (1 - smooth(0.8 - s, 0.8 + s, rx))
    strip = strip * smooth(-0.75 - s, -0.75 + s, ry) * (1 - smooth(0.5 - s, 0.5 + s, ry))
    room = 0.2 + 0.24 * smooth(-0.1, 0.7, ry)
    floor = 0.42 * (1 - smooth(-0.62 - s, -0.32 + s, ry))
    horizon = 0.15 * np.exp(-(((ry + 0.2) / (0.1 + s)) ** 2))
    return room + floor - horizon + 1.25 * box + 0.6 * strip


def reflect(nx, ny, soft):
    """What a surface with this slope mirrors, seen straight on."""
    length = np.sqrt(nx * nx + ny * ny + 1)
    x, y, z = nx / length, ny / length, 1 / length
    return studio(2 * z * x, 2 * z * y, soft)


def turned(slope, cx, cy, spread=0.34, soft=0.1, samples=25):
    """Metal finished on a lathe. Its fine rings smear the room outwards from the
    centre, which is what makes the bright fans on a real shutter button."""
    ts = np.linspace(-2, 2, samples)
    weights = np.exp(-0.5 * ts**2)
    total = 0
    for t, w in zip(ts, weights / weights.sum()):
        k = slope + t * spread
        total = total + w * reflect(cx * k, cy * k, soft)
    return total


def scatter(nx, ny):
    length = np.sqrt(nx * nx + ny * ny + 1)
    light = np.array([-0.36, 0.62, 0.7])
    return np.clip((nx * light[0] + ny * light[1] + light[2]) / length, 0, 1)


def blur(a, sigma):
    """Periodic, which is harmless where a picture ends in nothing and right for a tile."""
    fy = np.fft.fftfreq(a.shape[0])[:, None]
    fx = np.fft.fftfreq(a.shape[1])[None, :]
    sy, sx = (sigma, sigma) if np.isscalar(sigma) else sigma
    kernel = np.exp(-2 * np.pi**2 * ((fx * sx) ** 2 + (fy * sy) ** 2))
    return np.fft.ifft2(np.fft.fft2(a) * kernel).real


def unit(a):
    a = a - a.mean()
    return a / a.std()


def grid(w, h):
    k = SCALE * SS
    y, x = np.mgrid[0 : h * k, 0 : w * k].astype(np.float32)
    return (x + 0.5) / k - w / 2, h / 2 - (y + 0.5) / k


def cover(d):
    """Antialiased inside of a signed distance, negative inside."""
    return np.clip(0.5 - d * SCALE * SS, 0, 1)


def over(base, colour, alpha):
    """Lays (colour, alpha) over a premultiplied (rgb, a) picture."""
    rgb, a = base
    alpha = np.broadcast_to(alpha, a.shape)
    colour = np.broadcast_to(np.asarray(colour), rgb.shape)
    return (
        colour * alpha[..., None] + rgb * (1 - alpha[..., None]),
        alpha + a * (1 - alpha),
    )


def empty(x):
    return np.zeros(x.shape + (3,)), np.zeros(x.shape)


def tint(v, colour=(1, 1, 1)):
    return v[..., None] * np.asarray(colour)


def cast(mask, drop, sigma, strength):
    """Shadow thrown down and a little to the right."""
    k = SCALE * SS
    moved = np.roll(mask, (round(drop * k), round(drop * k * 0.3)), (0, 1))
    return np.clip(blur(moved, sigma * k), 0, 1) * strength


def save(name, picture, quality=88):
    rgb, a = picture
    h, w = a.shape
    pre = np.dstack([rgb, a]).reshape(h // SS, SS, w // SS, SS, 4).mean((1, 3))
    alpha = pre[..., 3:]
    colour = np.where(alpha > 1e-4, pre[..., :3] / np.maximum(alpha, 1e-4), 0)
    # Filmic shoulder, then display gamma.
    colour = 1 - np.exp(-1.5 * np.clip(colour, 0, None))
    colour = np.clip(colour, 0, 1) ** (1 / 2.2)
    out = np.dstack([colour, np.clip(alpha, 0, 1)])
    path = OUT / f"{name}.webp"
    Image.fromarray((out * 255 + 0.5).astype(np.uint8), "RGBA").save(
        path, quality=quality, method=6, alpha_quality=90
    )
    print(f"{path.name:22} {w // SS}x{h // SS}  {path.stat().st_size / 1024:.1f} KB")


rng = np.random.default_rng(7)
STEEL = (0.97, 0.98, 1.0)


def rings(r, amount):
    """Tool marks: the same all the way round, different at every radius."""
    marks = unit(blur(rng.standard_normal((1, 4096)), (0, 1.2)))[0]
    return 1 + amount * np.interp(r, np.linspace(0, 60, 4096), marks)


# ------------------------------------------------------------------ the release


def collar():
    x, y = grid(100, 100)
    r = np.hypot(x, y) + 1e-6
    cx, cy = x / r, y / r
    angle = np.arctan2(y, x)
    pic = empty(x)

    disc = cover(r - 38)
    pic = over(pic, 0, cast(disc, 5, 4.5, 0.62))
    pic = over(pic, 0, cast(cover(r - 38.6), 1.2, 1.1, 0.75))
    pic = over(pic, 0.004, cover(r - 38.9))

    # A coined grip round the outside, a polished land, then down into the well.
    teeth = 84
    wave = np.sin(angle * teeth)
    grip = (r > 33.6) & (r <= 38)
    slope = np.select(
        [r > 37.2, r > 34.3, r > 33.6, r > 32.8, r > 30.4, r > 28.9],
        [1.5, 0.42, -0.9, 0.9, 0.05, -1.35],
        0.0,
    )
    sideways = np.where(grip & (r > 34.3), 0.85 * wave, 0)
    nx, ny = cx * slope - cy * sideways, cy * slope + cx * sideways
    metal = np.where(
        grip,
        reflect(nx, ny, 0.16) * (0.62 + 0.38 * smooth(-0.9, 0.3, np.cos(angle * teeth))),
        turned(slope, cx, cy, 0.2, 0.07) * rings(r, 0.03),
    )
    metal = metal * (1 - 0.7 * np.exp(-(((r - 33.7) / 0.32) ** 2)))
    pic = over(pic, tint(metal, STEEL), disc)
    well = cover(r - 28.9)
    return over(pic, tint(0.006 + 0.03 * smooth(-0.2, 1, -cy) * smooth(26, 28.9, r)), well)


def cap(colour=STEEL, gain=1.0):
    x, y = grid(68, 68)
    r = np.hypot(x, y) + 1e-6
    cx, cy = x / r, y / r
    disc = cover(r - 27.6)
    pic = over(empty(x), 0, cast(disc, 1.6, 1.4, 0.8))
    # Dished, so a fingertip finds the middle.
    slope = np.where(r > 25.6, 0.25 + 1.5 * (np.clip(r - 25.6, 0, None) / 2) ** 1.5, -0.3 * (r / 25.6) ** 1.6)
    metal = turned(slope, cx, cy, 0.3, 0.12) * rings(r, 0.045)
    metal = metal * (1 - 0.35 * np.exp(-(((r - 25.5) / 0.28) ** 2)))
    return over(pic, tint(metal * gain, colour), disc)


# --------------------------------------------------------------------- the keys


def rounded(x, y, half, radius):
    qx, qy = np.abs(x) - half + radius, np.abs(y) - half + radius
    outside = np.hypot(np.maximum(qx, 0), np.maximum(qy, 0))
    return outside + np.minimum(np.maximum(qx, qy), 0) - radius


def key(shape, pressed=False, half=24.0):
    size = int(half * 2 + 20)
    x, y = grid(size, size)
    d = np.hypot(x, y) - half if shape == "round" else rounded(x, y, half, 9.5)
    k = SCALE * SS
    gy, gx = np.gradient(d, 1 / k)
    gy = -gy

    pic = empty(x)
    if not pressed:
        pic = over(pic, 0, cast(cover(d), 3.2, 2.4, 0.5))
    # The slot it sits in: dark, with light caught on its far edge.
    lip = cover(d - 2.6) * smooth(-0.1, 0.9, -gy + 0.25 * gx)
    pic = over(pic, 2.5, lip * 0.55)
    pic = over(pic, 0.002, cover(d - 1.7))

    inside = np.clip(-d, 0, None)
    edge = 5.0
    t = np.clip(1 - inside / edge, 0, 0.985)
    slope = t / np.sqrt(1 - t * t) * (0.42 if pressed else 0.72)
    # A shallow crown, so the top is not a flat fill.
    crown = 0.1 * y / half
    grain = unit(blur(rng.standard_normal(x.shape), 0.14 * k)) * 0.018
    grit = unit(blur(rng.standard_normal(x.shape), 0.14 * k)) * 0.018
    nx, ny = gx * slope + grain, gy * slope + crown + grit
    face = 0.034 * scatter(nx, ny) + 0.058 * reflect(nx, ny, 0.3) ** 1.6
    if pressed:
        face = face * (0.42 + 0.58 * smooth(-1, 7, inside + 2.5 * (1 - gy)))
    pic = over(pic, tint(face, (1, 1, 1.03)), cover(d))
    return pic


# ------------------------------------------------------------------- small parts


def screw():
    x, y = grid(16, 16)
    r = np.hypot(x, y) + 1e-6
    cx, cy = x / r, y / r
    pic = over(empty(x), 2.4, cover(r - 6.1) * smooth(0.1, 0.9, -cy) * 0.6)
    pic = over(pic, 0.004, cover(r - 5.6))
    slope = np.where(r > 3.9, 1.1 * (r - 3.9) / 1.0, 0.08)
    head = turned(slope, cx, cy, 0.24, 0.1) * rings(r * 3, 0.05)
    arm = lambda a, b: np.maximum(np.abs(a) - 0.62, np.abs(b) - 2.75)
    cross = np.minimum(arm(x, y), arm(y, x))
    pic = over(pic, tint(head * 0.85, STEEL), cover(r - 4.9))
    pic = over(pic, 1.3, cover(cross - 0.28) * smooth(-0.6, 0.6, -y) * 0.8)
    return over(pic, 0.008, cover(cross))


def hole():
    """One of the speaker's. Drilled through the shell and slightly countersunk."""
    x, y = grid(6, 6)
    r = np.hypot(x, y) + 1e-6
    pic = over(empty(x), 2.4, cover(r - 2.1) * smooth(0, 1, -y / r) * 0.7)
    pic = over(pic, 0, cover(r - 2.0) * smooth(0, 1, y / r) * 0.45)
    return over(pic, 0.004, cover(r - 1.6))


def knurl():
    """One tooth of the model wheel, repeated round it."""
    x, y = grid(4, 54)
    across = np.sin(x / 4 * 2 * np.pi)
    band = smooth(18.6, 19.4, np.abs(y))
    end = np.clip((np.abs(y) - 24.2) / 2.8, 0, 1)
    nx = band * across * 1.15
    ny = np.sign(y) * end * 1.4
    face = 0.02 * scatter(nx, ny) + 0.3 * reflect(nx, ny, 0.16) ** 1.7
    face = face * (1 - band * 0.75 * smooth(0.2, 1, np.cos(x / 4 * 2 * np.pi)))
    face = np.where(band > 0.5, face, 0.012 + 0.012 * smooth(-22, 22, y))
    groove = np.exp(-(((np.abs(y) - 18.9) / 0.35) ** 2))
    return over(empty(x), tint(face * (1 - 0.9 * groove)), np.ones(x.shape))


def bezel():
    """The polished frame round the glass, cut in nine and stretched to fit."""
    x, y = grid(80, 80)
    d = rounded(x, y, 38.0, 17)
    k = SCALE * SS
    gy, gx = np.gradient(d, 1 / k)
    gy = -gy
    inside = -d
    pic = over(empty(x), 2.6, cover(d - 1.3) * smooth(0, 1, -gy) * 0.6)
    pic = over(pic, 0, cover(d - 1.0) * smooth(-0.2, 1, gy) * 0.55)
    pic = over(pic, 0.01, cover(d - 0.35))
    slope = np.select([inside < 1.3, inside < 3.1], [1.05, 0.12], -1.3)
    metal = reflect(gx * slope, gy * slope, 0.09)
    pic = over(pic, tint(metal * 0.8, STEEL), cover(d))
    pic = over(pic, 0.003, cover(d + 4.6))
    # Open in the middle.
    rgb, a = pic
    keep = 1 - cover(d + 5.6)
    return rgb * keep[..., None], a * keep


# ----------------------------------------------------------------- the materials


def overlay(name, relief, white, black, quality=60):
    """A lit texture as white and black at low strength, to lie over any colour."""
    lit = np.clip(relief, -2.6, 2.6) / 2.6
    alpha = np.where(lit > 0, lit * white, -lit * black)
    out = np.dstack([np.where(lit > 0, 255, 0)] * 3 + [alpha * 255])
    path = OUT / f"{name}.webp"
    Image.fromarray(out.astype(np.uint8), "RGBA").save(
        path, quality=quality, method=6, alpha_quality=quality
    )
    print(f"{path.name:22} {out.shape[1]}x{out.shape[0]}  {path.stat().st_size / 1024:.1f} KB")


def lit(height):
    gy, gx = np.roll(height, -1, 0) - height, np.roll(height, -1, 1) - height
    return unit(gy * 0.85 + gx * 0.45)


def satin():
    """Blasted aluminium, then brushed so lightly the strokes only just show."""
    noise = lambda: rng.standard_normal((256, 512))
    blasted = lit(blur(noise(), 0.55))
    strokes = unit(blur(noise(), (0.5, 30)))
    overlay("satin", unit(blasted * 0.5 + strokes * 0.6), 0.15, 0.075, 35)


def moulded():
    """The fine leather grain pressed into a plastic shell."""
    size = 256
    points = rng.random((1500, 2)) * size
    yy, xx = np.mgrid[0:size, 0:size]
    near = np.full((2, size, size), 1e9)
    for py, px in points:
        dy = np.abs(yy - py)
        dx = np.abs(xx - px)
        far = np.minimum(dy, size - dy) ** 2 + np.minimum(dx, size - dx) ** 2
        near[1] = np.where(far < near[0], near[0], np.minimum(near[1], far))
        near[0] = np.minimum(near[0], far)
    creases = np.sqrt(near[1]) - np.sqrt(near[0])
    pebbles = blur(np.minimum(creases, 3.5) ** 0.6, 0.75)
    overlay("moulded", unit(lit(pebbles) + 0.35 * lit(blur(rng.standard_normal((size, size)), 1))), 0.26, 0.2, 40)


if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    save("collar", collar())
    save("cap", cap())
    save("cap-counting", cap((1.0, 0.06, 0.1), 0.6))
    save("key", key("square"))
    save("key-down", key("square", True))
    save("key-round", key("round"))
    save("key-round-down", key("round", True))
    save("screw", screw())
    save("hole", hole())
    save("knurl", knurl())
    save("bezel", bezel())
    satin()
    moulded()
