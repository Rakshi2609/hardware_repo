import 'dart:math';
import 'package:flutter/material.dart';
import '../models/keychain_state.dart';

class VirtualOledScreen extends StatelessWidget {
  final KeychainState? state;
  final List<bool>? customFrame;
  final double scale;

  const VirtualOledScreen({
    Key? key,
    this.state,
    this.customFrame,
    this.scale = 2.4,
  }) : super(key: key);

  @override
  Widget build(BuildContext context) {
    const int oledW = 128;
    const int oledH = 64;

    return Container(
      padding: const EdgeInsets.all(10),
      decoration: BoxDecoration(
        color: const Color(0xFF07080B),
        borderRadius: BorderRadius.circular(14),
        border: Border.all(
          color: const Color(0xFF222938),
          width: 3.5,
        ),
        boxShadow: [
          BoxShadow(
            color: const Color(0xFF00F5D4).withOpacity(0.08),
            blurRadius: 24,
            spreadRadius: 4,
          ),
          BoxShadow(
            color: Colors.black.withOpacity(0.8),
            blurRadius: 16,
            offset: const Offset(0, 8),
          ),
        ],
      ),
      child: ClipRRect(
        borderRadius: BorderRadius.circular(6),
        child: SizedBox(
          width: oledW * scale,
          height: oledH * scale,
          child: CustomPaint(
            painter: _OledPainter(
              state: state,
              customFrame: customFrame,
              scale: scale,
            ),
          ),
        ),
      ),
    );
  }
}

class _OledPainter extends CustomPainter {
  final KeychainState? state;
  final List<bool>? customFrame;
  final double scale;

  _OledPainter({
    this.state,
    this.customFrame,
    required this.scale,
  });

  @override
  void paint(Canvas canvas, Size size) {
    // 1. OLED Pitch Black Background
    final bgPaint = Paint()..color = const Color(0xFF0A0C10);
    canvas.drawRect(Rect.fromLTWH(0, 0, size.width, size.height), bgPaint);

    final pixelPaint = Paint()
      ..color = const Color(0xFF00F5D4) // Bright Cyan OLED phosphor
      ..style = PaintingStyle.fill;

    // If custom 1-bit frame is provided (e.g. from GIF Studio), render it directly!
    if (customFrame != null && customFrame!.length == 128 * 64) {
      for (int y = 0; y < 64; y++) {
        for (int x = 0; x < 128; x++) {
          if (customFrame![y * 128 + x]) {
            canvas.drawRect(
              Rect.fromLTWH(x * scale, y * scale, scale * 0.9, scale * 0.9),
              pixelPaint,
            );
          }
        }
      }
      return;
    }

    // Otherwise render procedural display mirroring ESP32-C3
    _renderProceduralOled(canvas, size, pixelPaint);
  }

  void _renderProceduralOled(Canvas canvas, Size size, Paint paint) {
    // Top Status Bar
    _drawHorizontalLine(canvas, 0, 9, 128, paint);

    // Bluetooth Icon
    if (state?.isConnected == true) {
      _drawBleIcon(canvas, 3, 2, paint);
    }

    // Mood string text
    String mood = state?.currentMood ?? "HAPPY";
    _drawSimpleText(canvas, mood, 22, 1, paint, scale: 0.85);

    // Battery pill
    _drawBattery(canvas, 106, 2, state?.batteryPercent ?? 95, paint);

    // Draw active mood / pet in center
    _drawPetMood(canvas, mood, paint);
  }

  void _drawPixelHeart(Canvas canvas, int x, int y, Paint paint) {
    _drawPixel(canvas, x, y, paint);
    _drawPixel(canvas, x + 1, y, paint);
    _drawPixel(canvas, x + 4, y, paint);
    _drawPixel(canvas, x + 5, y, paint);
    _drawHorizontalLine(canvas, x, y + 1, 6, paint);
    _drawHorizontalLine(canvas, x + 1, y + 2, 4, paint);
    _drawHorizontalLine(canvas, x + 2, y + 3, 2, paint);
  }

  void _drawPetMood(Canvas canvas, String mood, Paint paint) {
    int cx = 64;
    int cy = 36;

    // Rabbit ears + body outline
    _drawRectPixels(canvas, cx - 13, cy - 25, 6, 11, paint);
    _drawRectPixels(canvas, cx + 7, cy - 25, 6, 11, paint);
    _drawRoundRectPixels(canvas, cx - 22, cy - 14, 44, 28, 6, paint);

    if (mood == "HAPPY") {
      _drawLinePixels(canvas, cx - 14, cy - 4, cx - 10, cy - 8, paint);
      _drawLinePixels(canvas, cx - 10, cy - 8, cx - 6, cy - 4, paint);
      _drawLinePixels(canvas, cx + 6, cy - 4, cx + 10, cy - 8, paint);
      _drawLinePixels(canvas, cx + 10, cy - 8, cx + 14, cy - 4, paint);
      _drawHorizontalLine(canvas, cx - 16, cy + 1, 3, paint);
      _drawHorizontalLine(canvas, cx + 13, cy + 1, 3, paint);
      _drawCirclePixels(canvas, cx, cy + 2, 4, paint);
      _drawPixelHeart(canvas, cx + 26, cy - 10, paint);
    } else if (mood == "WIN") {
      _drawLinePixels(canvas, cx - 14, cy - 8, cx - 8, cy - 5, paint);
      _drawLinePixels(canvas, cx - 8, cy - 5, cx - 14, cy - 2, paint);
      _drawLinePixels(canvas, cx + 14, cy - 8, cx + 8, cy - 5, paint);
      _drawLinePixels(canvas, cx + 8, cy - 5, cx + 14, cy - 2, paint);
      _drawRectPixels(canvas, cx - 4, cy + 2, 9, 5, paint);
      _drawPixel(canvas, cx - 28, cy - 10, paint);
      _drawPixel(canvas, cx + 28, cy - 10, paint);
    } else if (mood == "LOVE") {
      _drawPixelHeart(canvas, cx - 14, cy - 7, paint);
      _drawPixelHeart(canvas, cx + 8, cy - 7, paint);
      _drawCirclePixels(canvas, cx, cy + 3, 3, paint);
      _drawPixelHeart(canvas, cx + 26, cy - 9, paint);
    } else if (mood == "EXCITED") {
      _drawRectPixels(canvas, cx - 14, cy - 8, 7, 7, paint);
      _drawRectPixels(canvas, cx + 7, cy - 8, 7, 7, paint);
      _drawRectPixels(canvas, cx - 4, cy + 2, 8, 5, paint);
    } else if (mood == "COOL") {
      _drawRectPixels(canvas, cx - 16, cy - 8, 12, 6, paint);
      _drawRectPixels(canvas, cx + 4, cy - 8, 12, 6, paint);
      _drawHorizontalLine(canvas, cx - 4, cy - 6, 8, paint);
      _drawLinePixels(canvas, cx - 4, cy + 5, cx + 6, cy + 3, paint);
    } else if (mood == "WINK") {
      _drawCirclePixels(canvas, cx - 10, cy - 4, 3, paint);
      _drawHorizontalLine(canvas, cx + 6, cy - 4, 8, paint);
      _drawCirclePixels(canvas, cx, cy + 3, 3, paint);
    } else if (mood == "ANGRY") {
      _drawLinePixels(canvas, cx - 15, cy - 9, cx - 6, cy - 6, paint);
      _drawLinePixels(canvas, cx + 15, cy - 9, cx + 6, cy - 6, paint);
      _drawRectPixels(canvas, cx - 13, cy - 4, 4, 4, paint);
      _drawRectPixels(canvas, cx + 9, cy - 4, 4, 4, paint);
      _drawLinePixels(canvas, cx - 6, cy + 5, cx + 6, cy + 3, paint);
    } else if (mood == "SURPRISED") {
      _drawCirclePixels(canvas, cx - 10, cy - 4, 4, paint);
      _drawCirclePixels(canvas, cx + 10, cy - 4, 4, paint);
      _drawCirclePixels(canvas, cx, cy + 5, 3, paint);
      _drawLinePixels(canvas, cx + 27, cy - 10, cx + 27, cy - 4, paint);
      _drawPixel(canvas, cx + 27, cy - 2, paint);
    } else if (mood == "SLEEPY") {
      _drawHorizontalLine(canvas, cx - 14, cy - 4, 8, paint);
      _drawHorizontalLine(canvas, cx + 6, cy - 4, 8, paint);
      _drawSimpleText(canvas, "zZ", cx + 24, cy - 12, paint, scale: 0.9);
    } else if (mood == "LONELY") {
      _drawLinePixels(canvas, cx - 14, cy - 7, cx - 6, cy - 9, paint);
      _drawLinePixels(canvas, cx + 6, cy - 9, cx + 14, cy - 7, paint);
      _drawPixel(canvas, cx - 10, cy - 4, paint);
      _drawPixel(canvas, cx + 10, cy - 4, paint);
      _drawHorizontalLine(canvas, cx - 4, cy + 5, 8, paint);
      _drawLinePixels(canvas, cx - 28, cy - 8, cx - 28, cy - 5, paint);
    } else if (mood == "SAD") {
      _drawCirclePixels(canvas, cx - 10, cy - 4, 3, paint);
      _drawCirclePixels(canvas, cx + 10, cy - 4, 3, paint);
      _drawLinePixels(canvas, cx - 6, cy + 6, cx + 6, cy + 6, paint);
      _drawPixel(canvas, cx - 12, cy + 4, paint);
      _drawPixel(canvas, cx + 12, cy + 4, paint);
    } else if (mood == "LOSE") {
      _drawLinePixels(canvas, cx - 13, cy - 7, cx - 7, cy - 1, paint);
      _drawLinePixels(canvas, cx - 7, cy - 7, cx - 13, cy - 1, paint);
      _drawLinePixels(canvas, cx + 7, cy - 7, cx + 13, cy - 1, paint);
      _drawLinePixels(canvas, cx + 13, cy - 7, cx + 7, cy - 1, paint);
      _drawHorizontalLine(canvas, cx - 5, cy + 5, 10, paint);
    } else if (mood == "DIZZY") {
      _drawRectPixels(canvas, cx - 13, cy - 6, 7, 7, paint);
      _drawPixel(canvas, cx - 10, cy - 3, paint);
      _drawRectPixels(canvas, cx + 6, cy - 6, 7, 7, paint);
      _drawPixel(canvas, cx + 9, cy - 3, paint);
      _drawLinePixels(canvas, cx - 5, cy + 4, cx + 5, cy + 4, paint);
    } else if (mood == "THINKING") {
      _drawCirclePixels(canvas, cx - 10, cy - 4, 3, paint);
      _drawLinePixels(canvas, cx + 6, cy - 4, cx + 13, cy - 4, paint);
      _drawPixel(canvas, cx + 20, cy - 10, paint);
      _drawPixel(canvas, cx + 24, cy - 14, paint);
    } else {
      _drawCirclePixels(canvas, cx - 10, cy - 4, 3, paint);
      _drawCirclePixels(canvas, cx + 10, cy - 4, 3, paint);
      _drawLinePixels(canvas, cx - 4, cy + 4, cx + 4, cy + 4, paint);
    }
  }

  void _drawPixel(Canvas canvas, int x, int y, Paint paint) {
    if (x >= 0 && x < 128 && y >= 0 && y < 64) {
      canvas.drawRect(
        Rect.fromLTWH(x * scale, y * scale, scale * 0.9, scale * 0.9),
        paint,
      );
    }
  }

  void _drawLinePixels(Canvas canvas, int x1, int y1, int x2, int y2, Paint paint) {
    int dx = (x2 - x1).abs();
    int dy = (y2 - y1).abs();
    int sx = x1 < x2 ? 1 : -1;
    int sy = y1 < y2 ? 1 : -1;
    int err = dx - dy;

    int curX = x1;
    int curY = y1;

    while (true) {
      _drawPixel(canvas, curX, curY, paint);
      if (curX == x2 && curY == y2) break;
      int e2 = 2 * err;
      if (e2 > -dy) {
        err -= dy;
        curX += sx;
      }
      if (e2 < dx) {
        err += dx;
        curY += sy;
      }
    }
  }

  void _drawHorizontalLine(Canvas canvas, int x, int y, int length, Paint paint) {
    for (int i = 0; i < length; i++) {
      _drawPixel(canvas, x + i, y, paint);
    }
  }

  void _drawRectPixels(Canvas canvas, int x, int y, int w, int h, Paint paint) {
    for (int i = 0; i < w; i++) {
      _drawPixel(canvas, x + i, y, paint);
      _drawPixel(canvas, x + i, y + h - 1, paint);
    }
    for (int j = 0; j < h; j++) {
      _drawPixel(canvas, x, y + j, paint);
      _drawPixel(canvas, x + w - 1, y + j, paint);
    }
  }

  void _drawRoundRectPixels(Canvas canvas, int x, int y, int w, int h, int r, Paint paint) {
    _drawRectPixels(canvas, x, y, w, h, paint);
  }

  void _drawCirclePixels(Canvas canvas, int cx, int cy, int r, Paint paint) {
    for (int deg = 0; deg < 360; deg += 15) {
      double rad = deg * pi / 180.0;
      int px = (cx + r * cos(rad)).round();
      int py = (cy + r * sin(rad)).round();
      _drawPixel(canvas, px, py, paint);
    }
  }

  void _drawBleIcon(Canvas canvas, int x, int y, Paint paint) {
    _drawLinePixels(canvas, x + 2, y, x + 2, y + 6, paint);
    _drawLinePixels(canvas, x, y + 2, x + 4, y + 4, paint);
    _drawLinePixels(canvas, x, y + 4, x + 4, y + 2, paint);
  }

  void _drawBattery(Canvas canvas, int x, int y, int pct, Paint paint) {
    _drawRectPixels(canvas, x, y, 16, 6, paint);
    _drawPixel(canvas, x + 16, y + 2, paint);
    int fill = ((pct / 100.0) * 12).round();
    for (int i = 0; i < fill; i++) {
      for (int j = 0; j < 4; j++) {
        _drawPixel(canvas, x + 2 + i, y + 1 + j, paint);
      }
    }
  }

  void _drawSimpleText(Canvas canvas, String text, int x, int y, Paint paint, {double scale = 1.0}) {
    TextPainter tp = TextPainter(
      text: TextSpan(
        text: text,
        style: TextStyle(
          color: const Color(0xFF00F5D4),
          fontFamily: 'monospace',
          fontSize: 7 * this.scale * scale,
          fontWeight: FontWeight.bold,
        ),
      ),
      textDirection: TextDirection.ltr,
    );
    tp.layout();
    tp.paint(canvas, Offset(x * this.scale, y * this.scale));
  }

  @override
  bool shouldRepaint(covariant _OledPainter oldDelegate) => true;
}
