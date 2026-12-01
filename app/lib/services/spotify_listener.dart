import 'dart:async';
import 'package:flutter/foundation.dart';
import 'package:notification_listener_service/notification_listener_service.dart';
import 'package:notification_listener_service/notification_event.dart';
import '../models/keychain_state.dart';
import 'ble_service.dart';

class SpotifyListener {
  static final SpotifyListener _instance = SpotifyListener._internal();
  factory SpotifyListener() => _instance;
  SpotifyListener._internal();

  StreamSubscription<ServiceNotificationEvent>? _subscription;
  KeychainState? _stateRef;
  bool _isListening = false;

  void attachState(KeychainState state) {
    _stateRef = state;
  }

  Future<bool> checkPermission() async {
    try {
      return await NotificationListenerService.isPermissionGranted();
    } catch (e) {
      debugPrint("[SPOTIFY] Permission check error: $e");
      return false;
    }
  }

  Future<bool> requestPermission() async {
    try {
      return await NotificationListenerService.requestPermission();
    } catch (e) {
      debugPrint("[SPOTIFY] Permission request error: $e");
      return false;
    }
  }

  void startListening() {
    if (_isListening) return;

    try {
      _subscription = NotificationListenerService.notificationsStream.listen((event) {
        if (event.packageName == "com.spotify.music") {
          String title = event.title ?? "Unknown Track";
          String artist = event.content ?? "Unknown Artist";

          // Clean title / filter non-music notifications
          if (title.isNotEmpty && !title.toLowerCase().contains("spotify")) {
            bool isPlaying = true; // Spotify active media notification typically implies playback

            _stateRef?.setSpotify(title, artist, isPlaying);
            BleService().sendSpotify(title, artist, isPlaying);
            debugPrint("[SPOTIFY LISTENER] Detected: $title by $artist");
          }
        }
      });
      _isListening = true;
    } catch (e) {
      debugPrint("[SPOTIFY] Failed to start listener: $e");
    }
  }

  void stopListening() {
    _subscription?.cancel();
    _subscription = null;
    _isListening = false;
  }

  /// Manual test / simulation runner for development & quick preview
  void simulateTrack(String track, String artist, bool isPlaying) {
    _stateRef?.setSpotify(track, artist, isPlaying);
    BleService().sendSpotify(track, artist, isPlaying);
  }
}
