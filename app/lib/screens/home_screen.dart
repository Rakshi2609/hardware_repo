import 'dart:async';
import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import '../models/keychain_state.dart';
import '../services/ble_service.dart';
import '../services/spotify_listener.dart';
import '../services/weather_service.dart';
import '../widgets/glass_card.dart';
import '../widgets/virtual_oled_screen.dart';

class HomeScreen extends StatefulWidget {
  const HomeScreen({Key? key}) : super(key: key);

  @override
  State<HomeScreen> createState() => _HomeScreenState();
}

class _HomeScreenState extends State<HomeScreen> with WidgetsBindingObserver {
  final TextEditingController _nudgeController = TextEditingController();
  final TextEditingController _trackController = TextEditingController();
  final TextEditingController _artistController = TextEditingController();
  bool _notificationPermissionGranted = false;

  Timer? _focusTimer;
  int _focusPresetSec = 25 * 60;
  int _focusRemainingSec = 25 * 60;
  bool _focusRunning = false;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    _checkPermissions();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed) {
      _checkPermissions();
    }
  }

  Future<void> _checkPermissions() async {
    bool granted = await SpotifyListener().checkPermission();
    setState(() {
      _notificationPermissionGranted = granted;
    });
    if (granted) {
      SpotifyListener().startListening();
    }
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    _focusTimer?.cancel();
    _nudgeController.dispose();
    _trackController.dispose();
    _artistController.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final state = Provider.of<KeychainState>(context);

    return Scaffold(
      backgroundColor: const Color(0xFFEAF4FF),
      appBar: AppBar(
        backgroundColor: Colors.transparent,
        elevation: 0,
        title: Row(
          children: [
            Container(
              padding: const EdgeInsets.all(6),
              decoration: BoxDecoration(
                color: const Color(0xFF2563EB).withOpacity(0.12),
                borderRadius: BorderRadius.circular(8),
              ),
              child: const Icon(Icons.key, color: Color(0xFF2563EB), size: 20),
            ),
            const SizedBox(width: 10),
            const Text(
              "Smart Buddy",
              style: TextStyle(
                color: Color(0xFF0F172A),
                fontWeight: FontWeight.w700,
                fontSize: 18,
                letterSpacing: 0.5,
              ),
            ),
          ],
        ),
        actions: [
          _buildConnectionPill(state),
          const SizedBox(width: 14),
        ],
      ),
      body: SingleChildScrollView(
        padding: const EdgeInsets.symmetric(horizontal: 18, vertical: 12),
        physics: const BouncingScrollPhysics(),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            // 1. Royal Light Blue Rabbit Hero Banner
            Container(
              padding: const EdgeInsets.all(14),
              margin: const EdgeInsets.only(bottom: 14),
              decoration: BoxDecoration(
                gradient: const LinearGradient(
                  colors: [Color(0xFF4BA3FF), Color(0xFF2563EB)],
                  begin: Alignment.topLeft,
                  end: Alignment.bottomRight,
                ),
                borderRadius: BorderRadius.circular(18),
                boxShadow: [
                  BoxShadow(
                    color: const Color(0xFF2563EB).withOpacity(0.22),
                    blurRadius: 16,
                    offset: const Offset(0, 6),
                  ),
                ],
              ),
              child: const Row(
                children: [
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          "FAV COMPANION: RABBIT",
                          style: TextStyle(color: Colors.white70, fontSize: 10, fontWeight: FontWeight.bold, letterSpacing: 0.8),
                        ),
                        SizedBox(height: 4),
                        Text(
                          "Smart Buddy Rabbit",
                          style: TextStyle(color: Colors.white, fontSize: 17, fontWeight: FontWeight.bold),
                        ),
                        SizedBox(height: 2),
                        Text(
                          "Royal light blue companion synced with your 128x64 OLED.",
                          style: TextStyle(color: Color(0xFF0F172A)70, fontSize: 11),
                        ),
                      ],
                    ),
                  ),
                  SizedBox(width: 10),
                  Icon(Icons.cruelty_free, color: Colors.white, size: 42),
                ],
              ),
            ),

            // 1b. Virtual Keychain OLED Canvas Preview
            Center(
              child: VirtualOledScreen(state: state, scale: 2.3),
            ),
            const SizedBox(height: 12),

            // BLE Status & Reset Keychain Bar
            _buildBleControlBar(state),
            const SizedBox(height: 14),

            // 2. Battery & Quick Mood Selector
            _buildMoodAndBatteryRow(state),
            const SizedBox(height: 16),

            // 2b. OLED Home Screen & Auto-Cycle Timeout Selector
            _buildScreenAndTimeoutCard(state),
            const SizedBox(height: 16),

            // 3. Spotify Bridge Card
            _buildSpotifyBridgeCard(state),
            const SizedBox(height: 16),

            // 4. Weather Sync Card
            _buildWeatherSyncCard(state),
            const SizedBox(height: 16),

            // 5. Send a Secret Nudge Card
            _buildSendNudgeCard(state),
            const SizedBox(height: 16),

            // 6. Focus Timer (Pomodoro) Card
            _buildFocusTimerCard(),
            const SizedBox(height: 24),
          ],
        ),
      ),
    );
  }

  Widget _buildConnectionPill(KeychainState state) {
    Color pillColor;
    String label;
    IconData icon;

    switch (state.connectionState) {
      case BleConnectionState.connected:
        pillColor = const Color(0xFF70EE9C);
        label = "Connected";
        icon = Icons.bluetooth_connected;
        break;
      case BleConnectionState.connecting:
        pillColor = const Color(0xFFFFB703);
        label = "Connecting...";
        icon = Icons.bluetooth_searching;
        break;
      case BleConnectionState.scanning:
        pillColor = const Color(0xFF00BBF9);
        label = "Scanning...";
        icon = Icons.radar;
        break;
      case BleConnectionState.disconnected:
      default:
        pillColor = const Color(0xFFFF4D6D);
        label = "Scan & Pair";
        icon = Icons.bluetooth;
        break;
    }

    return GestureDetector(
      onTap: () {
        if (state.isConnected) {
          BleService().disconnect();
        } else {
          BleService().startScan();
        }
      },
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
        decoration: BoxDecoration(
          color: pillColor.withOpacity(0.14),
          borderRadius: BorderRadius.circular(20),
          border: Border.all(color: pillColor.withOpacity(0.5), width: 1.2),
        ),
        child: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            Icon(icon, color: pillColor, size: 14),
            const SizedBox(width: 6),
            Text(
              label,
              style: TextStyle(
                color: pillColor,
                fontSize: 12,
                fontWeight: FontWeight.w600,
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildBleControlBar(KeychainState state) {
    return GlassCard(
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
      child: Row(
        children: [
          Icon(
            state.isConnected ? Icons.check_circle : Icons.bluetooth_searching,
            color: state.isConnected ? const Color(0xFF70EE9C) : const Color(0xFF00BBF9),
            size: 18,
          ),
          const SizedBox(width: 8),
          Expanded(
            child: Text(
              state.bleStatusMessage,
              style: const TextStyle(color: Color(0xFFCCD6F6), fontSize: 12),
              maxLines: 2,
              overflow: TextOverflow.ellipsis,
            ),
          ),
          const SizedBox(width: 8),
          TextButton.icon(
            style: TextButton.styleFrom(
              foregroundColor: const Color(0xFF2563EB),
              padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
            ),
            onPressed: () => BleService().resetBle(),
            icon: const Icon(Icons.refresh, size: 15),
            label: const Text("Reset BLE", style: TextStyle(fontSize: 11, fontWeight: FontWeight.bold)),
          ),
          if (state.isConnected)
            TextButton.icon(
              style: TextButton.styleFrom(
                foregroundColor: const Color(0xFFFFB703),
                padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
              ),
              onPressed: () {
                BleService().resetKeychain();
                ScaffoldMessenger.of(context).showSnackBar(
                  const SnackBar(content: Text("Resetting ESP32 Keychain...")),
                );
              },
              icon: const Icon(Icons.restart_alt, size: 15),
              label: const Text("Reboot", style: TextStyle(fontSize: 11, fontWeight: FontWeight.bold)),
            ),
        ],
      ),
    );
  }

  Widget _buildMoodAndBatteryRow(KeychainState state) {
    return Row(
      children: [
        // Battery Indicator Pill
        Expanded(
          flex: 4,
          child: GlassCard(
            padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
            child: Row(
              children: [
                Icon(
                  state.batteryPercent > 20 ? Icons.battery_charging_full : Icons.battery_alert,
                  color: state.batteryPercent > 20 ? const Color(0xFF70EE9C) : const Color(0xFFFF4D6D),
                  size: 22,
                ),
                const SizedBox(width: 8),
                Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    const Text(
                      "BATTERY",
                      style: TextStyle(color: Color(0xFF8892B0), fontSize: 10, fontWeight: FontWeight.bold),
                    ),
                    Text(
                      "${state.batteryPercent}%",
                      style: const TextStyle(color: Color(0xFF0F172A), fontSize: 16, fontWeight: FontWeight.bold),
                    ),
                  ],
                ),
              ],
            ),
          ),
        ),
        const SizedBox(width: 12),

        // Quick Mood Chips
        Expanded(
          flex: 7,
          child: GlassCard(
            padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 10),
            child: SingleChildScrollView(
              scrollDirection: Axis.horizontal,
              child: Row(
                children: [
                  _moodButton("HAPPY", Icons.sentiment_satisfied_alt, state),
                  _moodButton("LOVE", Icons.favorite_border, state),
                  _moodButton("EXCITED", Icons.bolt, state),
                  _moodButton("COOL", Icons.star_outline, state),
                  _moodButton("WINK", Icons.tag_faces, state),
                  _moodButton("SURPRISED", Icons.priority_high, state),
                  _moodButton("THINKING", Icons.psychology, state),
                  _moodButton("ANGRY", Icons.whatshot, state),
                  _moodButton("SAD", Icons.sentiment_dissatisfied, state),
                  _moodButton("LONELY", Icons.cloud_queue, state),
                  _moodButton("SLEEPY", Icons.bedtime, state),
                  _moodButton("DIZZY", Icons.cyclone, state),
                ],
              ),
            ),
          ),
        ),
      ],
    );
  }

  Widget _moodButton(String moodName, IconData iconData, KeychainState state) {
    bool isSelected = state.currentMood == moodName;
    return GestureDetector(
      onTap: () {
        state.setMood(moodName);
        BleService().sendMood(moodName);
      },
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
        decoration: BoxDecoration(
          color: isSelected ? const Color(0xFF2563EB).withOpacity(0.2) : Colors.transparent,
          borderRadius: BorderRadius.circular(8),
          border: Border.all(
            color: isSelected ? const Color(0xFF2563EB) : Colors.transparent,
            width: 1,
          ),
        ),
        child: Column(
          children: [
            Icon(
              iconData,
              size: 16,
              color: isSelected ? const Color(0xFF2563EB) : const Color(0xFF8892B0),
            ),
            Text(
              moodName,
              style: TextStyle(
                color: isSelected ? const Color(0xFF2563EB) : const Color(0xFF8892B0),
                fontSize: 9,
                fontWeight: FontWeight.bold,
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildScreenAndTimeoutCard(KeychainState state) {
    const screens = [
      ("CLOCK", "Clock"),
      ("WEATHER", "Weather"),
      ("SPOTIFY", "Music"),
      ("PET", "Pet"),
      ("ANIM", "GIF"),
    ];
    const timeouts = [
      (0, "Locked"),
      (5000, "5s"),
      (10000, "10s"),
      (15000, "15s"),
      (30000, "30s"),
    ];

    return GlassCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: const [
              Icon(Icons.tv, color: Color(0xFF2563EB), size: 18),
              SizedBox(width: 8),
              Text(
                "OLED Screen & Auto-Cycle Timeout",
                style: TextStyle(color: Color(0xFF0F172A), fontWeight: FontWeight.bold, fontSize: 14),
              ),
            ],
          ),
          const SizedBox(height: 10),
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: screens.map((s) {
              final selected = state.activeScreen == s.$1;
              return GestureDetector(
                onTap: () => BleService().selectScreen(s.$1),
                child: Container(
                  padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
                  decoration: BoxDecoration(
                    color: selected ? const Color(0xFF2563EB).withOpacity(0.18) : const Color(0xFFF1F7FF),
                    borderRadius: BorderRadius.circular(10),
                    border: Border.all(
                      color: selected ? const Color(0xFF2563EB) : const Color(0xFFDBEAFE),
                    ),
                  ),
                  child: Text(
                    s.$2,
                    style: TextStyle(
                      color: selected ? const Color(0xFF2563EB) : const Color(0xFFCCD6F6),
                      fontSize: 12,
                      fontWeight: FontWeight.w600,
                    ),
                  ),
                ),
              );
            }).toList(),
          ),
          const SizedBox(height: 12),
          const Text(
            "Screen Auto-Cycle Timeout:",
            style: TextStyle(color: Color(0xFF8892B0), fontSize: 11, fontWeight: FontWeight.w600),
          ),
          const SizedBox(height: 6),
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: timeouts.map((t) {
              final selected = state.autoCycleMs == t.$1;
              return GestureDetector(
                onTap: () => BleService().setAutoCycleMs(t.$1),
                child: Container(
                  padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
                  decoration: BoxDecoration(
                    color: selected ? const Color(0xFF70EE9C).withOpacity(0.18) : const Color(0xFFF1F7FF),
                    borderRadius: BorderRadius.circular(8),
                    border: Border.all(
                      color: selected ? const Color(0xFF70EE9C) : const Color(0xFFDBEAFE),
                    ),
                  ),
                  child: Text(
                    t.$2,
                    style: TextStyle(
                      color: selected ? const Color(0xFF70EE9C) : const Color(0xFF8892B0),
                      fontSize: 11,
                      fontWeight: FontWeight.bold,
                    ),
                  ),
                ),
              );
            }).toList(),
          ),
        ],
      ),
    );
  }

  Widget _buildSpotifyBridgeCard(KeychainState state) {
    return GlassCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Container(
                padding: const EdgeInsets.all(6),
                decoration: BoxDecoration(
                  color: const Color(0xFF1DB954).withOpacity(0.18),
                  borderRadius: BorderRadius.circular(8),
                ),
                child: const Icon(Icons.music_note, color: Color(0xFF1DB954), size: 18),
              ),
              const SizedBox(width: 10),
              const Text(
                "Music Bridge (Spotify / YT Music)",
                style: TextStyle(color: Color(0xFF0F172A), fontWeight: FontWeight.bold, fontSize: 14),
              ),
              const Spacer(),
              if (!_notificationPermissionGranted)
                TextButton(
                  onPressed: () async {
                    final proceed = await showDialog<bool>(
                      context: context,
                      builder: (ctx) => AlertDialog(
                        title: const Text("Enable Music Notification Access"),
                        content: const Text(
                          "1. Tap Open Settings below.\n"
                          "2. Find 'Smart Buddy' in Notification Access and turn it ON.\n\n"
                          "On Android 13+: if Smart Buddy is greyed out, open Phone Settings -> Apps -> Smart Buddy -> top-right menu (3 dots) -> Allow restricted settings first.",
                        ),
                        actions: [
                          TextButton(
                            onPressed: () => Navigator.pop(ctx, false),
                            child: const Text("Cancel"),
                          ),
                          ElevatedButton(
                            onPressed: () => Navigator.pop(ctx, true),
                            child: const Text("Open Settings"),
                          ),
                        ],
                      ),
                    );
                    if (proceed == true) {
                      await SpotifyListener().requestPermission();
                      _checkPermissions();
                    }
                  },
                  child: const Text("Grant Access", style: TextStyle(color: Color(0xFF2563EB), fontWeight: FontWeight.bold, fontSize: 12)),
                ),
            ],
          ),
          const SizedBox(height: 12),
          Container(
            padding: const EdgeInsets.all(12),
            decoration: BoxDecoration(
              color: const Color(0xFFF1F7FF),
              borderRadius: BorderRadius.circular(10),
              border: Border.all(color: const Color(0xFFDBEAFE)),
            ),
            child: Row(
              children: [
                IconButton(
                  onPressed: () {
                    SpotifyListener().simulateTrack(
                      state.nowPlayingTrack,
                      state.nowPlayingArtist,
                      !state.isPlaying,
                    );
                  },
                  icon: Icon(
                    state.isPlaying ? Icons.pause_circle_filled : Icons.play_circle_fill,
                    color: const Color(0xFF1DB954),
                    size: 32,
                  ),
                ),
                const SizedBox(width: 8),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        state.nowPlayingTrack,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: const TextStyle(color: Color(0xFF0F172A), fontWeight: FontWeight.w600, fontSize: 14),
                      ),
                      Text(
                        state.nowPlayingArtist,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: const TextStyle(color: Color(0xFF8892B0), fontSize: 12),
                      ),
                    ],
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(height: 10),
          Row(
            children: [
              Expanded(
                child: TextField(
                  controller: _trackController,
                  style: const TextStyle(color: Color(0xFF0F172A), fontSize: 12),
                  decoration: InputDecoration(
                    hintText: "Track name...",
                    hintStyle: const TextStyle(color: Color(0xFF5A647E), fontSize: 12),
                    filled: true,
                    fillColor: const Color(0xFFF1F7FF),
                    contentPadding: const EdgeInsets.symmetric(horizontal: 10, vertical: 8),
                    border: OutlineInputBorder(
                      borderRadius: BorderRadius.circular(8),
                      borderSide: const BorderSide(color: Color(0xFFDBEAFE)),
                    ),
                  ),
                ),
              ),
              const SizedBox(width: 8),
              Expanded(
                child: TextField(
                  controller: _artistController,
                  style: const TextStyle(color: Color(0xFF0F172A), fontSize: 12),
                  decoration: InputDecoration(
                    hintText: "Artist...",
                    hintStyle: const TextStyle(color: Color(0xFF5A647E), fontSize: 12),
                    filled: true,
                    fillColor: const Color(0xFFF1F7FF),
                    contentPadding: const EdgeInsets.symmetric(horizontal: 10, vertical: 8),
                    border: OutlineInputBorder(
                      borderRadius: BorderRadius.circular(8),
                      borderSide: const BorderSide(color: Color(0xFFDBEAFE)),
                    ),
                  ),
                ),
              ),
              const SizedBox(width: 8),
              ElevatedButton(
                style: ElevatedButton.styleFrom(
                  backgroundColor: const Color(0xFF1DB954),
                  foregroundColor: Colors.black,
                  padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
                  shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(8)),
                ),
                onPressed: () {
                  final track = _trackController.text.trim();
                  final artist = _artistController.text.trim();
                  if (track.isNotEmpty) {
                    SpotifyListener().simulateTrack(
                      track,
                      artist.isNotEmpty ? artist : "Spotify",
                      true,
                    );
                    _trackController.clear();
                    _artistController.clear();
                  }
                },
                child: const Text("Send", style: TextStyle(fontSize: 12, fontWeight: FontWeight.bold)),
              ),
            ],
          ),
          const SizedBox(height: 10),
          // Test buttons for instant manual sync
          Row(
            children: [
              const Text("Presets:", style: TextStyle(color: Color(0xFF8892B0), fontSize: 11)),
              const SizedBox(width: 8),
              _trackChip("Starboy", "The Weeknd"),
              const SizedBox(width: 6),
              _trackChip("Levitating", "Dua Lipa"),
            ],
          ),
        ],
      ),
    );
  }

  Widget _trackChip(String track, String artist) {
    return GestureDetector(
      onTap: () {
        SpotifyListener().simulateTrack(track, artist, true);
      },
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
        decoration: BoxDecoration(
          color: const Color(0xFF1B202E),
          borderRadius: BorderRadius.circular(6),
          border: Border.all(color: const Color(0xFF2C344A)),
        ),
        child: Text(
          track,
          style: const TextStyle(color: Color(0xFFCCD6F6), fontSize: 11),
        ),
      ),
    );
  }

  Widget _buildWeatherSyncCard(KeychainState state) {
    return GlassCard(
      child: Row(
        children: [
          Container(
            padding: const EdgeInsets.all(8),
            decoration: BoxDecoration(
              color: const Color(0xFFFFB703).withOpacity(0.18),
              borderRadius: BorderRadius.circular(10),
            ),
            child: const Icon(Icons.wb_sunny_rounded, color: Color(0xFFFFB703), size: 24),
          ),
          const SizedBox(width: 14),
          Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              const Text(
                "Open-Meteo Weather",
                style: TextStyle(color: Color(0xFF0F172A), fontWeight: FontWeight.bold, fontSize: 14),
              ),
              const SizedBox(height: 2),
              Text(
                "${state.temperature}°C • ${state.weatherCondition}",
                style: const TextStyle(color: Color(0xFF2563EB), fontWeight: FontWeight.w600, fontSize: 13),
              ),
            ],
          ),
          const Spacer(),
          ElevatedButton.icon(
            style: ElevatedButton.styleFrom(
              backgroundColor: const Color(0xFF2563EB).withOpacity(0.15),
              foregroundColor: const Color(0xFF2563EB),
              elevation: 0,
              padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
              shape: RoundedRectangleBorder(
                borderRadius: BorderRadius.circular(10),
                side: const BorderSide(color: Color(0xFF2563EB), width: 1),
              ),
            ),
            onPressed: () async {
              ScaffoldMessenger.of(context).showSnackBar(
                const SnackBar(content: Text("Syncing weather via Open-Meteo..."), duration: Duration(seconds: 1)),
              );
              await WeatherService().syncWeather();
            },
            icon: const Icon(Icons.sync, size: 16),
            label: const Text("Sync", style: TextStyle(fontSize: 12, fontWeight: FontWeight.bold)),
          ),
        ],
      ),
    );
  }

  Widget _buildSendNudgeCard(KeychainState state) {
    return GlassCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: const [
              Icon(Icons.favorite, color: Color(0xFFFF4D6D), size: 18),
              SizedBox(width: 8),
              Text(
                "Send a Secret Friend Nudge",
                style: TextStyle(color: Color(0xFF0F172A), fontWeight: FontWeight.bold, fontSize: 14),
              ),
            ],
          ),
          const SizedBox(height: 10),
          Row(
            children: [
              Expanded(
                child: TextField(
                  controller: _nudgeController,
                  maxLength: 32,
                  style: const TextStyle(color: Color(0xFF0F172A), fontSize: 13),
                  decoration: InputDecoration(
                    counterText: "",
                    hintText: "E.g. Thinking of you!",
                    hintStyle: const TextStyle(color: Color(0xFF5A647E), fontSize: 13),
                    filled: true,
                    fillColor: const Color(0xFFF1F7FF),
                    contentPadding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
                    border: OutlineInputBorder(
                      borderRadius: BorderRadius.circular(10),
                      borderSide: const BorderSide(color: Color(0xFFDBEAFE)),
                    ),
                    focusedBorder: OutlineInputBorder(
                      borderRadius: BorderRadius.circular(10),
                      borderSide: const BorderSide(color: Color(0xFFFF4D6D)),
                    ),
                  ),
                ),
              ),
              const SizedBox(width: 10),
              ElevatedButton(
                style: ElevatedButton.styleFrom(
                  backgroundColor: const Color(0xFFFF4D6D),
                  foregroundColor: Colors.white,
                  padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
                  shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(10)),
                ),
                onPressed: () {
                  String text = _nudgeController.text.trim();
                  if (text.isNotEmpty) {
                    BleService().sendNudge(text);
                    _nudgeController.clear();
                    ScaffoldMessenger.of(context).showSnackBar(
                      SnackBar(
                        content: Text("Nudge sent: \"$text\""),
                        backgroundColor: const Color(0xFFFF4D6D),
                        duration: const Duration(seconds: 2),
                      ),
                    );
                  }
                },
                child: const Text("Buzz", style: TextStyle(fontWeight: FontWeight.bold)),
              ),
            ],
          ),
        ],
      ),
    );
  }

  Widget _buildFocusTimerCard() {
    final m = (_focusRemainingSec ~/ 60).toString().padLeft(2, '0');
    final s = (_focusRemainingSec % 60).toString().padLeft(2, '0');
    return GlassCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              const Icon(Icons.timer_outlined, color: Color(0xFF2563EB), size: 18),
              const SizedBox(width: 8),
              const Text(
                "Focus Timer (Pomodoro)",
                style: TextStyle(color: Color(0xFF0F172A), fontWeight: FontWeight.bold, fontSize: 15),
              ),
              const Spacer(),
              Text(
                "$m:$s",
                style: const TextStyle(
                  color: Color(0xFF2563EB),
                  fontFamily: 'monospace',
                  fontWeight: FontWeight.bold,
                  fontSize: 16,
                ),
              ),
            ],
          ),
          const SizedBox(height: 10),
          Row(
            children: [25, 15, 5].map((mins) {
              final selected = _focusPresetSec == mins * 60;
              return Padding(
                padding: const EdgeInsets.only(right: 8),
                child: ChoiceChip(
                  label: Text("${mins}m"),
                  selected: selected,
                  onSelected: (_) {
                    _focusTimer?.cancel();
                    setState(() {
                      _focusRunning = false;
                      _focusPresetSec = mins * 60;
                      _focusRemainingSec = _focusPresetSec;
                    });
                  },
                ),
              );
            }).toList(),
          ),
          const SizedBox(height: 10),
          Row(
            children: [
              Expanded(
                child: ElevatedButton(
                  style: ElevatedButton.styleFrom(
                    backgroundColor: const Color(0xFF2563EB),
                    foregroundColor: Colors.white,
                  ),
                  onPressed: () {
                    if (_focusRunning) {
                      _focusTimer?.cancel();
                      setState(() => _focusRunning = false);
                    } else {
                      setState(() => _focusRunning = true);
                      BleService().sendMood("THINKING");
                      _focusTimer = Timer.periodic(const Duration(seconds: 1), (t) {
                        if (!mounted) {
                          t.cancel();
                          return;
                        }
                        setState(() {
                          _focusRemainingSec--;
                          if (_focusRemainingSec <= 0) {
                            t.cancel();
                            _focusRunning = false;
                            _focusRemainingSec = _focusPresetSec;
                            BleService().sendReaction("WIN");
                            BleService().sendNudge("Focus Complete!");
                          }
                        });
                      });
                    }
                  },
                  child: Text(_focusRunning ? "Pause Focus" : "Start Focus"),
                ),
              ),
              const SizedBox(width: 8),
              OutlinedButton(
                onPressed: () {
                  _focusTimer?.cancel();
                  setState(() {
                    _focusRunning = false;
                    _focusRemainingSec = _focusPresetSec;
                  });
                },
                child: const Text("Reset"),
              ),
            ],
          ),
        ],
      ),
    );
  }
}
