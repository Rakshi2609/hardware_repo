import 'dart:typed_data';
import 'package:flutter/foundation.dart';
import 'package:image/image.dart' as img;

class EncodedAnimation {
  final int frameCount;
  final int fps;
  final int width;
  final int height;
  final Uint8List binaryData; // 4-byte header + 1024 bytes per frame
  final List<List<bool>> previewFrames; // For Flutter CustomPainter preview

  EncodedAnimation({
    required this.frameCount,
    required this.fps,
    required this.width,
    required this.height,
    required this.binaryData,
    required this.previewFrames,
  });
}

class GifEncoder {
  static const int TARGET_WIDTH = 128;
  static const int TARGET_HEIGHT = 64;
  static const int BYTES_PER_FRAME = (TARGET_WIDTH * TARGET_HEIGHT) ~/ 8; // 1024

  /// Decodes a GIF or Image file, resizes to 128x64, applies Floyd-Steinberg dithering,
  /// and packages into the custom 4-byte header + 1-bit frame format.
  static Future<EncodedAnimation?> processImageOrGif(
    Uint8List rawBytes, {
    int targetFps = 10,
    bool enableDithering = true,
  }) async {
    return compute(_processInBackground, {
      'bytes': rawBytes,
      'fps': targetFps,
      'dithering': enableDithering,
    });
  }

  static EncodedAnimation? _processInBackground(Map<String, dynamic> params) {
    Uint8List bytes = params['bytes'];
    int fps = params['fps'];
    bool dithering = params['dithering'];

    // Decode image / animation
    img.Image? decoded = img.decodeImage(bytes);
    if (decoded == null) {
      return null;
    }

    List<img.Image> frames = [];
    if (decoded.numFrames > 1) {
      for (int i = 0; i < decoded.numFrames; i++) {
        frames.add(decoded.frames[i]);
      }
    } else {
      frames.add(decoded);
    }

    // Limit maximum frames to 60 to protect LittleFS and transfer times
    if (frames.length > 60) {
      frames = frames.sublist(0, 60);
    }

    int frameCount = frames.length;
    List<List<bool>> previewFrames = [];

    // Header: [frameCount, fps, width, height]
    int totalBinSize = 4 + (frameCount * BYTES_PER_FRAME);
    Uint8List binaryData = Uint8List(totalBinSize);

    binaryData[0] = frameCount;
    binaryData[1] = fps.clamp(1, 30);
    binaryData[2] = TARGET_WIDTH;
    binaryData[3] = TARGET_HEIGHT;

    int binOffset = 4;

    for (int f = 0; f < frameCount; f++) {
      // 1. Resize frame to 128x64
      img.Image resized = img.copyResize(
        frames[f],
        width: TARGET_WIDTH,
        height: TARGET_HEIGHT,
        interpolation: img.Interpolation.linear,
      );

      // 2. Grayscale & Floyd-Steinberg Dithering
      List<bool> framePixels = _ditherFrame(resized, dithering);
      previewFrames.add(framePixels);

      // 3. Pack into row-major 1-bit format (16 bytes per row, 64 rows = 1024 bytes)
      // Bit 7 is leftmost pixel in byte
      for (int i = 0; i < BYTES_PER_FRAME; i++) {
        int byteVal = 0;
        int pixelStart = i * 8;
        for (int b = 0; b < 8; b++) {
          if (framePixels[pixelStart + b]) {
            byteVal |= (1 << (7 - b));
          }
        }
        binaryData[binOffset++] = byteVal;
      }
    }

    return EncodedAnimation(
      frameCount: frameCount,
      fps: fps,
      width: TARGET_WIDTH,
      height: TARGET_HEIGHT,
      binaryData: binaryData,
      previewFrames: previewFrames,
    );
  }

  /// Floyd-Steinberg error diffusion dithering on 128x64 grayscale buffer
  static List<bool> _ditherFrame(img.Image image, bool enableDithering) {
    int w = TARGET_WIDTH;
    int h = TARGET_HEIGHT;

    // Convert to grayscale 2D float array
    List<List<double>> gray = List.generate(h, (y) {
      return List.generate(w, (x) {
        img.Pixel p = image.getPixel(x, y);
        // Luminance formula
        return 0.299 * p.r + 0.587 * p.g + 0.114 * p.b;
      });
    });

    List<bool> output = List.filled(w * h, false);

    if (!enableDithering) {
      // Simple 128 threshold
      for (int y = 0; y < h; y++) {
        for (int x = 0; x < w; x++) {
          output[y * w + x] = gray[y][x] >= 128.0;
        }
      }
      return output;
    }

    // Floyd-Steinberg algorithm
    for (int y = 0; y < h; y++) {
      for (int x = 0; x < w; x++) {
        double oldPixel = gray[y][x];
        double newPixel = oldPixel >= 128.0 ? 255.0 : 0.0;
        output[y * w + x] = (newPixel == 255.0);

        double err = oldPixel - newPixel;

        if (x + 1 < w) {
          gray[y][x + 1] += err * (7.0 / 16.0);
        }
        if (x - 1 >= 0 && y + 1 < h) {
          gray[y + 1][x - 1] += err * (3.0 / 16.0);
        }
        if (y + 1 < h) {
          gray[y + 1][x] += err * (5.0 / 16.0);
        }
        if (x + 1 < w && y + 1 < h) {
          gray[y + 1][x + 1] += err * (1.0 / 16.0);
        }
      }
    }

    return output;
  }
}
