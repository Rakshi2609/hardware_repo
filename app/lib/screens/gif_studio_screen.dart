import 'dart:async';
import 'dart:io';
import 'dart:typed_data';
import 'package:file_picker/file_picker.dart';
import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import '../models/keychain_state.dart';
import '../services/ble_service.dart';
import '../services/gif_encoder.dart';
import '../widgets/glass_card.dart';
import '../widgets/virtual_oled_screen.dart';

class GifStudioScreen extends StatefulWidget {
  const GifStudioScreen({Key? key}) : super(key: key);

  @override
  State<GifStudioScreen> createState() => _GifStudioScreenState();
}

class _GifStudioScreenState extends State<GifStudioScreen> {
  EncodedAnimation? _encodedAnim;
  bool _isProcessing = false;
  bool _enableDithering = true;
  int _fps = 10;
  int _previewFrameIndex = 0;
  Timer? _animTimer;
  bool _isPlayingPreview = true;
  String _selectedFileName = "custom_anim.bin";

  @override
  void dispose() {
    _animTimer?.cancel();
    super.dispose();
  }

  void _startPlaybackTimer() {
    _animTimer?.cancel();
    if (_encodedAnim == null || _encodedAnim!.previewFrames.isEmpty) return;

    int intervalMs = (1000 / _fps).round();
    _animTimer = Timer.periodic(Duration(milliseconds: intervalMs), (timer) {
      if (_isPlayingPreview && mounted && _encodedAnim != null) {
        setState(() {
          _previewFrameIndex = (_previewFrameIndex + 1) % _encodedAnim!.previewFrames.length;
        });
      }
    });
  }

  Future<void> _pickAndProcessFile() async {
    try {
      FilePickerResult? result = await FilePicker.platform.pickFiles(
        type: FileType.custom,
        allowedExtensions: ['gif', 'png', 'jpg', 'jpeg'],
        withData: true,
      );

      if (result != null && result.files.single.bytes != null) {
        setState(() {
          _isProcessing = true;
          _selectedFileName = result.files.single.name.replaceAll(RegExp(r'\.[a-zA-Z0-9]+$'), '.bin');
        });

        Uint8List bytes = result.files.single.bytes!;
        final anim = await GifEncoder.processImageOrGif(
          bytes,
          targetFps: _fps,
          enableDithering: _enableDithering,
        );

        setState(() {
          _encodedAnim = anim;
          _isProcessing = false;
          _previewFrameIndex = 0;
        });

        _startPlaybackTimer();
      }
    } catch (e) {
      setState(() {
        _isProcessing = false;
      });
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text("Error processing image: $e")),
      );
    }
  }

  Future<void> _streamToKeychain() async {
    if (_encodedAnim == null) return;

    final state = Provider.of<KeychainState>(context, listen: false);
    if (!state.isConnected) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text("Keychain not connected via BLE!"),
          backgroundColor: Color(0xFFFF4D6D),
        ),
      );
      return;
    }

    bool success = await BleService().streamBinaryAnimation(
      _selectedFileName,
      _encodedAnim!.binaryData,
    );

    if (success) {
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text("Successfully uploaded $_selectedFileName to LittleFS!"),
          backgroundColor: const Color(0xFF70EE9C),
        ),
      );
    } else {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text("Failed to upload animation."),
          backgroundColor: Color(0xFFFF4D6D),
        ),
      );
    }
  }

  @override
  Widget build(BuildContext context) {
    final state = Provider.of<KeychainState>(context);

    List<bool>? activeFrame;
    if (_encodedAnim != null &&
        _encodedAnim!.previewFrames.isNotEmpty &&
        _previewFrameIndex < _encodedAnim!.previewFrames.length) {
      activeFrame = _encodedAnim!.previewFrames[_previewFrameIndex];
    }

    return Scaffold(
      backgroundColor: const Color(0xFFEAF4FF),
      appBar: AppBar(
        backgroundColor: Colors.transparent,
        elevation: 0,
        title: const Text(
          "GIF Studio & 1-Bit Encoder",
          style: TextStyle(color: Color(0xFF0F172A), fontWeight: FontWeight.bold, fontSize: 18),
        ),
      ),
      body: SingleChildScrollView(
        padding: const EdgeInsets.symmetric(horizontal: 18, vertical: 10),
        physics: const BouncingScrollPhysics(),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            // 1. OLED Canvas Preview
            Center(
              child: VirtualOledScreen(
                customFrame: activeFrame,
                scale: 2.3,
              ),
            ),
            const SizedBox(height: 12),

            // Frame scrubber & play/pause if multi-frame
            if (_encodedAnim != null && _encodedAnim!.frameCount > 1) ...[
              Row(
                children: [
                  IconButton(
                    icon: Icon(
                      _isPlayingPreview ? Icons.pause_circle_filled : Icons.play_circle_filled,
                      color: const Color(0xFF2563EB),
                      size: 28,
                    ),
                    onPressed: () {
                      setState(() {
                        _isPlayingPreview = !_isPlayingPreview;
                      });
                    },
                  ),
                  Expanded(
                    child: Slider(
                      value: _previewFrameIndex.toDouble(),
                      min: 0,
                      max: (_encodedAnim!.frameCount - 1).toDouble(),
                      activeColor: const Color(0xFF2563EB),
                      inactiveColor: const Color(0xFFDBEAFE),
                      onChanged: (val) {
                        setState(() {
                          _previewFrameIndex = val.toInt();
                        });
                      },
                    ),
                  ),
                  Text(
                    "${_previewFrameIndex + 1}/${_encodedAnim!.frameCount}",
                    style: const TextStyle(color: Color(0xFF8892B0), fontSize: 12, fontFamily: 'monospace'),
                  ),
                ],
              ),
            ],

            const SizedBox(height: 12),

            // 2. File Selection Card
            GlassCard(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    children: [
                      const Icon(Icons.gif_box_outlined, color: Color(0xFF00BBF9), size: 22),
                      const SizedBox(width: 8),
                      Text(
                        _encodedAnim != null ? _selectedFileName : "Select GIF / Image",
                        style: const TextStyle(color: Color(0xFF0F172A), fontWeight: FontWeight.bold, fontSize: 14),
                      ),
                    ],
                  ),
                  const SizedBox(height: 12),
                  Row(
                    children: [
                      Expanded(
                        child: ElevatedButton.icon(
                          style: ElevatedButton.styleFrom(
                            backgroundColor: const Color(0xFF00BBF9).withOpacity(0.18),
                            foregroundColor: const Color(0xFF00BBF9),
                            padding: const EdgeInsets.symmetric(vertical: 12),
                            shape: RoundedRectangleBorder(
                              borderRadius: BorderRadius.circular(10),
                              side: const BorderSide(color: Color(0xFF00BBF9), width: 1.2),
                            ),
                          ),
                          onPressed: _isProcessing ? null : _pickAndProcessFile,
                          icon: _isProcessing
                              ? const SizedBox(
                                  width: 16,
                                  height: 16,
                                  child: CircularProgressIndicator(strokeWidth: 2, color: Color(0xFF00BBF9)),
                                )
                              : const Icon(Icons.file_upload_outlined, size: 18),
                          label: Text(_isProcessing ? "Processing..." : "Pick GIF or Photo"),
                        ),
                      ),
                    ],
                  ),
                ],
              ),
            ),
            const SizedBox(height: 14),

            // 3. Encoder Options Card (Dithering & FPS)
            GlassCard(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const Text(
                    "Encoder Parameters",
                    style: TextStyle(color: Color(0xFF0F172A), fontWeight: FontWeight.bold, fontSize: 14),
                  ),
                  const SizedBox(height: 8),
                  SwitchListTile(
                    contentPadding: EdgeInsets.zero,
                    title: const Text("Floyd-Steinberg Dithering", style: TextStyle(color: Color(0xFFCCD6F6), fontSize: 13)),
                    subtitle: const Text("Soft gradients via error diffusion", style: TextStyle(color: Color(0xFF8892B0), fontSize: 11)),
                    value: _enableDithering,
                    activeColor: const Color(0xFF2563EB),
                    onChanged: (val) {
                      setState(() {
                        _enableDithering = val;
                      });
                    },
                  ),
                  const Divider(color: Color(0xFFDBEAFE)),
                  Row(
                    children: [
                      const Text("Target FPS:", style: TextStyle(color: Color(0xFFCCD6F6), fontSize: 13)),
                      Expanded(
                        child: Slider(
                          value: _fps.toDouble(),
                          min: 5,
                          max: 24,
                          divisions: 19,
                          label: "$_fps FPS",
                          activeColor: const Color(0xFF2563EB),
                          onChanged: (val) {
                            setState(() {
                              _fps = val.toInt();
                            });
                            _startPlaybackTimer();
                          },
                        ),
                      ),
                      Text("$_fps", style: const TextStyle(color: Color(0xFF2563EB), fontWeight: FontWeight.bold)),
                    ],
                  ),
                ],
              ),
            ),
            const SizedBox(height: 14),

            // 4. LittleFS Flash Storage Meter & Upload Progress
            GlassCard(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    children: [
                      const Icon(Icons.memory, color: Color(0xFF70EE9C), size: 18),
                      const SizedBox(width: 8),
                      const Text(
                        "Keychain Flash Storage (LittleFS)",
                        style: TextStyle(color: Color(0xFF0F172A), fontWeight: FontWeight.bold, fontSize: 13),
                      ),
                      const Spacer(),
                      Text(
                        "${(state.flashUsedBytes / 1024).round()} KB / ${(state.flashTotalBytes / 1024).round()} KB",
                        style: const TextStyle(color: Color(0xFF8892B0), fontSize: 11, fontFamily: 'monospace'),
                      ),
                    ],
                  ),
                  const SizedBox(height: 8),
                  ClipRRect(
                    borderRadius: BorderRadius.circular(4),
                    child: LinearProgressIndicator(
                      value: state.flashUsedBytes / state.flashTotalBytes,
                      backgroundColor: const Color(0xFFDBEAFE),
                      valueColor: const AlwaysStoppedAnimation<Color>(Color(0xFF70EE9C)),
                      minHeight: 6,
                    ),
                  ),

                  // Upload Progress Bar if active
                  if (state.isUploading) ...[
                    const SizedBox(height: 14),
                    Row(
                      children: [
                        const Text("Streaming to ESP32-C3...", style: TextStyle(color: Color(0xFF2563EB), fontSize: 12)),
                        const Spacer(),
                        Text("${(state.uploadProgress * 100).round()}%", style: const TextStyle(color: Color(0xFF2563EB), fontSize: 12, fontWeight: FontWeight.bold)),
                      ],
                    ),
                    const SizedBox(height: 6),
                    ClipRRect(
                      borderRadius: BorderRadius.circular(4),
                      child: LinearProgressIndicator(
                        value: state.uploadProgress,
                        backgroundColor: const Color(0xFFDBEAFE),
                        valueColor: const AlwaysStoppedAnimation<Color>(Color(0xFF2563EB)),
                        minHeight: 6,
                      ),
                    ),
                  ],
                ],
              ),
            ),
            const SizedBox(height: 18),

            // 5. Flash Stream Button
            ElevatedButton.icon(
              style: ElevatedButton.styleFrom(
                backgroundColor: const Color(0xFF2563EB),
                foregroundColor: const Color(0xFFEAF4FF),
                padding: const EdgeInsets.symmetric(vertical: 14),
                shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
                elevation: 4,
              ),
              onPressed: (_encodedAnim != null && !state.isUploading) ? _streamToKeychain : null,
              icon: const Icon(Icons.flash_on, size: 20),
              label: Text(
                _encodedAnim != null
                    ? "Flash to Keychain (${(_encodedAnim!.binaryData.length / 1024).toStringAsFixed(1)} KB)"
                    : "Load a GIF First",
                style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 15),
              ),
            ),
            const SizedBox(height: 24),
          ],
        ),
      ),
    );
  }
}
