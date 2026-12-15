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

  static const Set<String> _musicPackages = {
    'com.spotify.music',
    'com.spotify.lite',
    'com.google.android.apps.youtube.music',
  };

  String? _lastTrackKey;

  void startListening() {
    if (_isListening) return;

    try {
      _subscription = NotificationListenerService.notificationsStream.listen((event) {
        final pkg = event.packageName;
        if (pkg == null || !_musicPackages.contains(pkg)) return;

        final rawTitle = (event.title ?? '').trim();
        final rawContent = (event.content ?? '').trim();

        // Handle dismissed / stopped media notification
        if (event.hasRemoved == true) {
          if (_stateRef != null && _stateRef!.isPlaying) {
            final track = _stateRef!.nowPlayingTrack;
            final artist = _stateRef!.nowPlayingArtist;
            _stateRef!.setSpotify(track, artist, false);
            BleService().sendSpotify(track, artist, false);
            _lastTrackKey = '$track|$artist|false';
            debugPrint("[MUSIC LISTENER] Notification removed ($pkg) -> Paused");
          }
          return;
        }

        // Filter out non-track system/promo notifications
        final lowerTitle = rawTitle.toLowerCase();
        if (rawTitle.isEmpty ||
            lowerTitle == 'spotify' ||
            lowerTitle == 'youtube music' ||
            lowerTitle.startsWith('downloading')) {
          return;
        }

        // YT Music often formats content as "Artist • Album"; keep the artist part
        String artist = rawContent.isNotEmpty ? rawContent : 'Unknown Artist';
        if (artist.contains(' • ')) {
          artist = artist.split(' • ').first.trim();
        }

        const bool isPlaying = true;
        final trackKey = '$rawTitle|$artist|$isPlaying';
        if (_lastTrackKey == trackKey) return;
        _lastTrackKey = trackKey;

        _stateRef?.setSpotify(rawTitle, artist, isPlaying);
        BleService().sendSpotify(rawTitle, artist, isPlaying);
        debugPrint("[MUSIC LISTENER] ($pkg) Detected: $rawTitle by $artist");
      });
      _isListening = true;
    } catch (e) {
      debugPrint("[MUSIC LISTENER] Failed to start listener: $e");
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
