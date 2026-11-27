#!/usr/bin/env python3
"""Generate active and paused PNG icons for FeedFocus using Python stdlib."""

import math
import os
import struct
import zlib

SIZES = (16, 32, 48, 128)
OUT_DIR = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "icons")


def encode_png(width, height, rgba_bytes):
    def chunk(tag, data):
        body = tag + data
        return struct.pack("!I", len(data)) + body + struct.pack("!I", zlib.crc32(body) & 0xFFFFFFFF)

    ihdr = struct.pack("!IIBBBBB", width, height, 8, 6, 0, 0, 0)
    raw = bytearray()
    stride = width * 4
    for y in range(height):
        raw.append(0)
        start = y * stride
        raw.extend(rgba_bytes[start : start + stride])
    idat = zlib.compress(bytes(raw), 9)
    return b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", ihdr) + chunk(b"IDAT", idat) + chunk(b"IEND", b"")


def clamp(v, lo=0.0, hi=1.0):
    return lo if v < lo else (hi if v > hi else v)


def lerp(a, b, t):
    return a + (b - a) * t


def smoothstep(edge0, edge1, x):
    t = clamp((x - edge0) / (edge1 - edge0))
    return t * t * (3.0 - 2.0 * t)


def sd_rounded_box(px, py, half_w, half_h, radius):
    qx = abs(px) - (half_w - radius)
    qy = abs(py) - (half_h - radius)
    ox = max(qx, 0.0)
    oy = max(qy, 0.0)
    return math.hypot(ox, oy) + min(max(qx, qy), 0.0) - radius


def sd_segment(px, py, ax, ay, bx, by):
    pax = px - ax
    pay = py - ay
    bax = bx - ax
    bay = by - ay
    denom = bax * bax + bay * bay
    h = clamp((pax * bax + pay * bay) / denom) if denom > 0 else 0.0
    return math.hypot(pax - bax * h, pay - bay * h)


def render_icon(size, active=True):
    # 4x4 supersampling for crisp edges even at 16x16
    ss = 4
    inv_ss = 1.0 / ss
    samples = ss * ss
    buf = bytearray(size * size * 4)

    # Palette
    if active:
        c_tl = (79.0, 70.0, 229.0)    # #4F46E5 Indigo
        c_br = (13.0, 148.0, 136.0)   # #0D9488 Teal
        fg = (255.0, 255.0, 255.0)
        ring_alpha = 0.96
    else:
        c_tl = (100.0, 116.0, 139.0)  # #64748B Slate 500
        c_br = (148.0, 163.0, 184.0)  # #94A3B8 Slate 400
        fg = (241.0, 245.0, 249.0)
        ring_alpha = 0.85

    aa = 1.35 / size

    for y in range(size):
        for x in range(size):
            r_acc = 0.0
            g_acc = 0.0
            b_acc = 0.0
            a_acc = 0.0

            for sy in range(ss):
                for sx in range(ss):
                    u = (x + (sx + 0.5) * inv_ss) / size - 0.5
                    v = (y + (sy + 0.5) * inv_ss) / size - 0.5

                    # Outer squircle background
                    d_box = sd_rounded_box(u, v, 0.455, 0.455, 0.13)
                    bg_alpha = 1.0 - smoothstep(-aa, aa, d_box)
                    if bg_alpha <= 0.001:
                        continue

                    grad_t = clamp((u + v + 0.9) / 1.8)
                    br = lerp(c_tl[0], c_br[0], grad_t)
                    bg = lerp(c_tl[1], c_br[1], grad_t)
                    bb = lerp(c_tl[2], c_br[2], grad_t)

                    # Subtle top highlight for depth
                    highlight = clamp(1.0 - (v + 0.45) * 1.9) * 0.12
                    br = lerp(br, 255.0, highlight)
                    bg = lerp(bg, 255.0, highlight)
                    bb = lerp(bb, 255.0, highlight)

                    # Focus symbol: outer clean ring + inner focus dot + 4 aperture ticks
                    dist = math.hypot(u, v)
                    d_ring = abs(dist - 0.225) - 0.040
                    d_dot = dist - 0.078

                    # 4 clean cardinal ticks extending outward from the ring
                    d_ticks = min(
                        sd_segment(u, v, 0.0, -0.32, 0.0, -0.265) - 0.026,
                        sd_segment(u, v, 0.0, 0.265, 0.0, 0.32) - 0.026,
                        sd_segment(u, v, -0.32, 0.0, -0.265, 0.0) - 0.026,
                        sd_segment(u, v, 0.265, 0.0, 0.32, 0.0) - 0.026,
                    )
                    d_sym = min(d_ring, d_dot, d_ticks)

                    if not active:
                        # Subtle diagonal pause slash across symbol
                        d_slash = sd_segment(u, v, -0.26, 0.26, 0.26, -0.26) - 0.030
                        d_sym = min(d_sym, d_slash)

                    sym_alpha = (1.0 - smoothstep(-aa, aa, d_sym)) * ring_alpha
                    pr = lerp(br, fg[0], sym_alpha)
                    pg = lerp(bg, fg[1], sym_alpha)
                    pb = lerp(bb, fg[2], sym_alpha)

                    r_acc += pr * bg_alpha
                    g_acc += pg * bg_alpha
                    b_acc += pb * bg_alpha
                    a_acc += bg_alpha

            a_avg = a_acc / samples
            idx = (y * size + x) * 4
            if a_avg > 0.001:
                buf[idx] = int(clamp(r_acc / a_acc, 0.0, 255.0) + 0.5)
                buf[idx + 1] = int(clamp(g_acc / a_acc, 0.0, 255.0) + 0.5)
                buf[idx + 2] = int(clamp(b_acc / a_acc, 0.0, 255.0) + 0.5)
                buf[idx + 3] = int(clamp(a_avg * 255.0, 0.0, 255.0) + 0.5)

    return encode_png(size, size, buf)


def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    for sz in SIZES:
        for active, prefix in ((True, "icon"), (False, "icon-off")):
            path = os.path.join(OUT_DIR, f"{prefix}-{sz}.png")
            with open(path, "wb") as f:
                f.write(render_icon(sz, active=active))
            print(f"Generated {path} ({os.path.getsize(path)} bytes)")


if __name__ == "__main__":
    main()
