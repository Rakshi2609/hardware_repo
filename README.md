# hardware_repo

## 📱 Smart Buddy Keychain (ESP32-C3 + Flutter Companion App)

A production-ready monorepo for a battery-powered **Smart Buddy Keychain** gift project featuring an **ESP32-C3 SuperMini**, 0.96" OLED display, capacitive touch, shake detection, custom haptics, and a dark OLED-themed **Flutter Companion App**.

---

## 📂 Repository Layout

```
├── /firmware                     # PlatformIO ESP32-C3 SuperMini firmware
│   ├── include/config.h          # Hardware pin assignments & constants
│   ├── partitions.csv            # 4MB Flash partition table (2.4MB LittleFS)
│   ├── platformio.ini            # PlatformIO configuration (80MHz, LittleFS)
│   └── src/
│       ├── main.cpp              # System lifecycle, power management & deep sleep
│       ├── display_manager.h/.cpp# 128x64 OLED UI (Clock, Weather, Spotify, Pet)
│       ├── ble_manager.h/.cpp    # BLE GATT Server (CMD, DATA, STATUS channels)
│       ├── input_handler.h/.cpp  # Touch single/double tap/long press + shake detection
│       ├── haptics.h/.cpp        # PWM haptic vibration motor driver
│       ├── storage_manager.h/.cpp# LittleFS .bin animation streaming & playback
│       └── mood_engine.h/.cpp    # Virtual pet mood engine & time-decay logic
│
├── /app                          # Flutter Mobile Companion App (Android & iOS)
│   ├── pubspec.yaml              # Flutter dependencies (BLE, Spotify listener, image encoder)
│   ├── android/app/src/main/     # AndroidManifest.xml (Bluetooth LE & notification listener)
│   └── lib/
│       ├── main.dart             # Dark OLED MaterialApp & Navigation Shell
│       ├── models/               # Reactive KeychainState (Provider)
│       ├── services/             # BLE service, GIF encoder, Spotify & Open-Meteo
│       ├── screens/              # Dashboard, GIF Studio & Tic-Tac-Toe Arcade
│       └── widgets/              # Virtual OLED Canvas (CustomPainter) & GlassCard
│
├── /docs                         # Technical Specifications & Documentation
│   ├── PINOUT_REFERENCE.md       # Complete hardware wiring table & circuit schematic
│   ├── BLE_GATT_SPEC.md          # Delimited string command protocol & data streaming
│   └── ANIMATION_FORMAT_SPEC.md  # 1-bit Floyd-Steinberg .bin format & memory layout
│
├── .agents/skills/               # Workspace skills for PlatformIO & Flutter builds
└── AGENTS.md                     # Agent development rules and constraints
```

---

## ⚡ Exact Hardware & Pinout

- **MCU:** ESP32-C3 SuperMini (4MB Flash, RISC-V @ 80 MHz, Wi-Fi completely disabled)
- **Display:** 0.96" 128x64 Monochrome I2C OLED (SSD1306/SSD1315)
  - `SDA` ➔ **GPIO 6**
  - `SCL` ➔ **GPIO 7**
  - Explicit I2C init: `Wire.begin(6, 7);`
- **Touch Sensor:** TTP223 Capacitive Touch ➔ **GPIO 0** (Wake-capable, Active HIGH)
- **Tilt / Shake Sensor:** SW-520D Metal Ball Switch ➔ **GPIO 1** (`INPUT_PULLUP`, Active LOW)
- **Haptics:** 3V Coin Vibration Motor via 2N2222 NPN + 1kΩ base resistor + 1N4148 diode ➔ **GPIO 4** (PWM `ledc`)
- **Power:** 3.7V 400mAh LiPo ➔ TP4056 Charger ➔ SPDT Slide Switch ➔ ESP32-C3 **5V** pin

---

## 🛠️ Firmware Build & Flash Instructions

### Prerequisites
- [PlatformIO Core (CLI)](https://platformio.org/) installed:
```bash
pip install -U platformio
```

### Commands (from `/firmware`)
1. **Compile firmware:**
   ```bash
   cd firmware
   pio run
   ```

2. **Flash firmware to ESP32-C3:**
   ```bash
   pio run --target upload
   ```

3. **Upload filesystem (LittleFS):**
   ```bash
   pio run --target uploadfs
   ```

4. **Open Serial Monitor (115200 baud):**
   ```bash
   pio device monitor -b 115200
   ```

---

## 📱 Flutter Companion App Build Instructions

### Prerequisites
- Flutter SDK (>= 3.0.0) with Android SDK and Dart.

### Commands (from `/app`)
1. **Install dependencies:**
   ```bash
   cd app
   flutter pub get
   ```

2. **Run in debug mode (USB / Emulator):**
   ```bash
   flutter run
   ```

3. **Build Release APK:**
   ```bash
   flutter build apk --release
   ```
   Output path: `/app/build/app/outputs/flutter-apk/app-release.apk`

4. **Build Android App Bundle (for Google Play):**
   ```bash
   flutter build appbundle --release
   ```

---

## 🎮 Features Breakdown

1. **Thermal & Battery Optimization:**
   - Underclocked to **80 MHz** to eliminate heat in enclosed keychain cases.
   - Wi-Fi permanently uninitialized (`WiFi.mode(WIFI_OFF)`).
   - Low BLE TX power (`ESP_PWR_LVL_N0`).
   - Deep sleep after **15 seconds** inactivity with GPIO 0 (Touch) and GPIO 1 (Shake) wake.
2. **GATT Server:**
   - `TIME`: Syncs clock from smartphone.
   - `WEATH`: Displays live weather from Open-Meteo.
   - `SPOT`: Spotify Now Playing with live marquee scrolling.
   - `NUDGE`: Secret friend note modal with haptic double buzz.
   - `DATA_CHAR`: High-speed binary upload of 128x64 animations into LittleFS (~2.4 MB).
3. **GIF Studio:**
   - Pick any GIF/photo ➔ resize to 128x64 ➔ Floyd-Steinberg 1-bit dithering ➔ preview in Virtual OLED canvas ➔ flash over BLE.
4. **Tic-Tac-Toe Arcade:**
   - Play against Buddy AI with live real-time reactions (`REACT:THINK`, `REACT:WIN`, `REACT:LOSE`, `REACT:DRAW`).
