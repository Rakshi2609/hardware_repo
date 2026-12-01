# Smart Buddy Keychain — 1-Bit `.bin` Animation Format Specification

This document describes the binary animation format used to store and stream 128x64 monochrome animations on the **ESP32-C3 SuperMini** without requiring RAM-heavy runtime GIF decoding.

---

## 1. Motivation & Technical Background
Standard animated GIFs require:
- Full LZW decompression tables.
- Multiple frame color palettes.
- Frame delta compositing buffers (often requiring > 80 KB of RAM).

On microcontroller architectures like the ESP32-C3 with constrained RAM and battery budgets, running runtime GIF decoding causes high CPU spike temperatures and latency.

The **Smart Buddy `.bin` format** delegates all computationally heavy operations (GIF decoding, resizing, and Floyd-Steinberg dithering) to the user's smartphone in Dart/Flutter. The ESP32-C3 only receives raw 1-bit pixel bitmaps ready for immediate, direct transfer to the SSD1306 OLED buffer.

---

## 2. Binary Layout

```
Offset (Bytes)   Length (Bytes)   Field Name     Type      Description
0                1                frame_count    uint8_t   Total number of frames (1–60)
1                1                fps            uint8_t   Playback speed in frames per second (1–30)
2                1                width          uint8_t   Display width (Always 128 = 0x80)
3                1                height         uint8_t   Display height (Always 64 = 0x40)
4                1024             frame_0        bytes     Raw 1-bit monochrome bitmap of Frame 0
1028             1024             frame_1        bytes     Raw 1-bit monochrome bitmap of Frame 1
...              ...              ...            ...       ...
4 + (N-1)*1024   1024             frame_N-1      bytes     Raw 1-bit monochrome bitmap of Frame N-1
```

### File Size Formula
$$\text{Total Size} = 4 + (\text{frame\_count} \times 1024) \text{ bytes}$$

Examples:
- **1-second loop at 10 FPS (10 frames):** $4 + (10 \times 1024) = 10,244 \text{ bytes} \approx 10 \text{ KB}$.
- **2-second loop at 12 FPS (24 frames):** $4 + (24 \times 1024) = 24,580 \text{ bytes} \approx 24 \text{ KB}$.
- **LittleFS 2.4 MB Capacity:** Holds **100 to 240 custom animations** simultaneously!

---

## 3. Pixel Bit Packing

Each frame consists of **1,024 bytes** ($128 \times 64 \div 8$):
- **Row-Major Format:**
  - 64 horizontal rows.
  - Each row contains 128 pixels $= 16$ bytes.
  - Bit 7 of each byte is the leftmost pixel; Bit 0 is the rightmost pixel.
  - Value `1` = Pixel ON (White/Cyan); Value `0` = Pixel OFF (Black).

```
Byte 0:  [ P(0,0),  P(1,0),  P(2,0),  P(3,0),  P(4,0),  P(5,0),  P(6,0),  P(7,0)  ]
Byte 1:  [ P(8,0),  P(9,0),  P(10,0), P(11,0), P(12,0), P(13,0), P(14,0), P(15,0) ]
...
Byte 15: [ P(120,0) ... P(127,0) ]  <- End of Row 0
Byte 16: [ P(0,1)   ... P(7,1)   ]  <- Start of Row 1
```

This layout can be passed directly to `display.drawBitmap(0, 0, frameBuffer, 128, 64, SSD1306_WHITE)` without transformation.

---

## 4. Dithering Algorithm (Flutter Implementation)

The companion app converts 24-bit RGB frames to 1-bit using **Floyd-Steinberg Error Diffusion**:
1. Compute pixel grayscale luminosity:
   $$Y = 0.299R + 0.587G + 0.114B$$
2. Quantize pixel:
   $$\text{NewPixel} = \begin{cases} 255 & \text{if } Y \ge 128 \\ 0 & \text{if } Y < 128 \end{cases}$$
3. Compute quantization error:
   $$\text{Error} = Y - \text{NewPixel}$$
4. Distribute error to neighboring pixels:
   - $(x + 1, y) \mathrel{+}= \text{Error} \times \frac{7}{16}$
   - $(x - 1, y + 1) \mathrel{+}= \text{Error} \times \frac{3}{16}$
   - $(x, y + 1) \mathrel{+}= \text{Error} \times \frac{5}{16}$
   - $(x + 1, y + 1) \mathrel{+}= \text{Error} \times \frac{1}{16}$
