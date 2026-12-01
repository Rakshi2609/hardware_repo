import 'package:flutter/foundation.dart';

enum BleConnectionState {
  disconnected,
  scanning,
  connecting,
  connected,
}

class KeychainState extends ChangeNotifier {
  BleConnectionState _connectionState = BleConnectionState.disconnected;
  String _bleStatusMessage = "Tap Scan & Pair to connect";
  int _batteryPercent = 95;
  String _currentMood = "HAPPY";
  String _activeScreen = "CLOCK";
  int _autoCycleMs = 5000;
  String _nowPlayingTrack = "Idle";
  String _nowPlayingArtist = "No artist";
  bool _isPlaying = false;
  int _temperature = 24;
  String _weatherCondition = "Sunny";
  String _lastShakeEvent = "";
  double _uploadProgress = 0.0;
  bool _isUploading = false;
  int _flashUsedBytes = 320000;
  int _flashTotalBytes = 2516582; // ~2.4 MB LittleFS

  // Getters
  BleConnectionState get connectionState => _connectionState;
  String get bleStatusMessage => _bleStatusMessage;
  bool get isConnected => _connectionState == BleConnectionState.connected;
  int get batteryPercent => _batteryPercent;
  String get currentMood => _currentMood;
  String get activeScreen => _activeScreen;
  int get autoCycleMs => _autoCycleMs;
  String get nowPlayingTrack => _nowPlayingTrack;
  String get nowPlayingArtist => _nowPlayingArtist;
  bool get isPlaying => _isPlaying;
  int get temperature => _temperature;
  String get weatherCondition => _weatherCondition;
  String get lastShakeEvent => _lastShakeEvent;
  double get uploadProgress => _uploadProgress;
  bool get isUploading => _isUploading;
  int get flashUsedBytes => _flashUsedBytes;
  int get flashTotalBytes => _flashTotalBytes;

  // Updaters
  void setConnectionState(BleConnectionState state, [String? message]) {
    _connectionState = state;
    if (message != null) {
      _bleStatusMessage = message;
    }
    notifyListeners();
  }

  void setBleStatusMessage(String message) {
    _bleStatusMessage = message;
    notifyListeners();
  }

  void updateStatus(int battery, String mood) {
    _batteryPercent = battery;
    _currentMood = mood;
    notifyListeners();
  }

  void setMood(String mood) {
    _currentMood = mood;
    notifyListeners();
  }

  void setScreen(String screen) {
    _activeScreen = screen;
    notifyListeners();
  }

  void setAutoCycleMs(int ms) {
    _autoCycleMs = ms;
    notifyListeners();
  }

  void setSpotify(String track, String artist, bool playing) {
    _nowPlayingTrack = track;
    _nowPlayingArtist = artist;
    _isPlaying = playing;
    notifyListeners();
  }

  void setWeather(int temp, String condition) {
    _temperature = temp;
    _weatherCondition = condition;
    notifyListeners();
  }

  void registerShake() {
    _lastShakeEvent = DateTime.now().toIso8601String();
    _currentMood = "DIZZY";
    notifyListeners();
  }

  void setUploadProgress(double progress, bool uploading) {
    _uploadProgress = progress;
    _isUploading = uploading;
    notifyListeners();
  }

  void updateStorage(int usedBytes, int totalBytes) {
    _flashUsedBytes = usedBytes;
    _flashTotalBytes = totalBytes;
    notifyListeners();
  }
}
