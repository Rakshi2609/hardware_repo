#!/usr/bin/env python3
"""
Sample 1-bit .bin animation generator for Smart Buddy Keychain.
Generates a 128x64 animated pulsing heart .bin file matching the exact
hardware header and row-major bit-packing format.
"""

import math
import struct
import os

WIDTH = 128
HEIGHT = 64
FRAME_BYTES = (WIDTH * HEIGHT) // 8  # 1024 bytes per frame
FPS = 12
FRAME_COUNT = 16

def draw_heart_frame(scale_factor):
    """Generates a 128x64 boolean grid of a heart scaled by scale_factor."""
    grid = [[False for _ in range(WIDTH)] for _ in range(HEIGHT)]
    cx = WIDTH // 2
    cy = HEIGHT // 2 - 2

    # Parametric heart equation
    # x = 16 * sin^3(t)
    # y = -(13 * cos(t) - 5 * cos(2t) - 2 * cos(3t) - cos(4t))
    steps = 400
    for i in range(steps):
        t = i * 2.0 * math.pi / steps
        hx = 16.0 * (math.sin(t) ** 3)
        hy = -(13.0 * math.cos(t) - 5.0 * math.cos(2.0 * t) - 2.0 * math.cos(3.0 * t) - math.cos(4.0 * t))

        px = int(cx + hx * scale_factor)
        py = int(cy + hy * scale_factor)

        if 0 <= px < WIDTH and 0 <= py < HEIGHT:
            grid[py][px] = True

    # Simple scanline fill for the heart interior
    for y in range(HEIGHT):
        xs = [x for x in range(WIDTH) if grid[y][x]]
        if len(xs) >= 2:
            min_x, max_x = min(xs), max(xs)
            for x in range(min_x, max_x + 1):
                grid[y][x] = True

    return grid

def pack_frame(grid):
    """Packs 128x64 boolean grid into 1024 bytes (row-major, MSB first)."""
    frame_bytes = bytearray(FRAME_BYTES)
    byte_idx = 0

    for y in range(HEIGHT):
        for x_byte in range(WIDTH // 8):
            val = 0
            for b in range(8):
                x = x_byte * 8 + b
                if grid[y][x]:
                    val |= (1 << (7 - b))
            frame_bytes[byte_idx] = val
            byte_idx += 1

    return frame_bytes

def main():
    output_path = os.path.join(os.path.dirname(__file__), "sample_heart.bin")
    
    # Header: [frameCount, fps, width, height]
    header = struct.pack("BBBB", FRAME_COUNT, FPS, WIDTH, HEIGHT)
    
    with open(output_path, "wb") as f:
        f.write(header)
        for i in range(FRAME_COUNT):
            # Oscillate scale between 1.0 and 1.6
            phase = i * 2.0 * math.pi / FRAME_COUNT
            scale = 1.3 + 0.3 * math.sin(phase)
            grid = draw_heart_frame(scale)
            frame_data = pack_frame(grid)
            f.write(frame_data)

    print(f"Generated sample animation: {output_path}")
    print(f"Header: {FRAME_COUNT} frames, {FPS} FPS, {WIDTH}x{HEIGHT}")
    print(f"Total file size: {os.path.getsize(output_path)} bytes (4 + {FRAME_COUNT}*1024)")

if __name__ == "__main__":
    main()
