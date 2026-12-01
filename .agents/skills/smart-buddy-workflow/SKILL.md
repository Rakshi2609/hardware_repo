---
name: smart-buddy-workflow
description: Standard operational procedures and build workflows for Smart Buddy Keychain (ESP32-C3 firmware + Flutter app)
---

# Smart Buddy Keychain Workflow Skill

## Firmware Commands
From `/firmware`:
- Build: `pio run`
- Upload: `pio run --target upload`
- Filesystem upload (LittleFS): `pio run --target uploadfs`
- Monitor: `pio device monitor -b 115200`

## App Commands
From `/app`:
- Dependencies: `flutter pub get`
- Analyze: `flutter analyze`
- Run Debug: `flutter run`
- Build Release APK: `flutter build apk --release`
- Build App Bundle: `flutter build appbundle --release`

## Critical Rules
1. Never reassign GPIOs 0, 1, 4, 6, 7 on ESP32-C3 SuperMini.
2. Ensure ESP32-C3 LittleFS matches `partitions.csv` offset `0x170000` and size `0x280000`.
3. In Flutter, always negotiate MTU (`requestMtu(512)`) prior to streaming `.bin` chunks over `DATA_CHAR`.
