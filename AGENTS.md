# Smart Buddy Keychain — Agent & Development Guidelines

This document provides architectural standards, hardware constraints, and build workflows for the **Smart Buddy Keychain** monorepo.

---

## 1. Hardware Architecture & Firmware Constraints (PlatformIO + ESP32-C3)
- **MCU Target:** ESP32-C3 SuperMini (RISC-V single-core, 4MB Flash, 400KB SRAM).
- **Thermal & Power Budget:**
  - `setCpuFrequencyMhz(80)` MUST be called at startup. Never run at 160MHz to prevent thermal throttling and unnecessary battery drain in enclosed keychain bodies.
  - **Wi-Fi must remain completely uninitialized/disabled** (`WiFi.mode(WIFI_OFF)`). Only BLE 5.0 is permitted.
  - BLE TX Power is fixed at low/medium (`ESP_PWR_LVL_N0`).
  - Strict 15-second inactivity timeout drops system into **Deep Sleep** (`esp_deep_sleep_start()`) with wake sources enabled on GPIO 0 (Touch HIGH) and GPIO 1 (Shake/Tilt LOW via ext0/gpio wakeup).
- **Pin Allocations (Strictly Protected):**
  - `GPIO 6`: OLED I2C SDA
  - `GPIO 7`: OLED I2C SCL
  - Explicit I2C init: `Wire.begin(6, 7);` at 400kHz.
  - `GPIO 0`: TTP223 Capacitive Touch sensor (active HIGH).
  - `GPIO 1`: SW-520D Tilt/Shake switch (`INPUT_PULLUP`, other leg to GND).
  - `GPIO 4`: 3V Coin Vibration Motor via 2N2222 NPN + 1kΩ base resistor + 1N4148 diode (`ledc` PWM).
  - Strapping pins `GPIO 2`, `GPIO 8`, `GPIO 9` MUST NOT be used for peripherals to avoid boot failures.
- **Flash Partitioning:**
  - 4 MB total flash (`partitions.csv`):
    - `nvs`: 0x9000 (20KB)
    - `otadata`: 0xe000 (8KB)
    - `app0`: 0x10000 (1.4MB)
    - `spiffs` / `littlefs`: 0x170000 (~2.4MB)

---

## 2. Flutter & Dart Mobile App Guidelines (`/app`)
- **Visual Design:** Dark OLED aesthetic (Background `#0B0D10`, glassmorphism cards with `BackdropFilter`, cyan `#00F5D4` and mint `#70EE9C` accents).
- **State Management:** Reactive architecture using `Provider`.
- **Bluetooth LE Service:**
  - Service UUID: `19B10000-E8F2-537E-4F6C-D104768A1214`
  - `CMD_CHAR`: `19B10001-E8F2-537E-4F6C-D104768A1214` (Write)
  - `DATA_CHAR`: `19B10002-E8F2-537E-4F6C-D104768A1214` (Write Without Response)
  - `STATUS_CHAR`: `19B10003-E8F2-537E-4F6C-D104768A1214` (Notify)
- **1-Bit Animation Pipeline:**
  - GIF/Image decode via Dart `image` package.
  - Bilinear/Nearest resize to exact 128x64.
  - Floyd-Steinberg error diffusion dithering to 1-bit monochrome (0=Black, 1=White).
  - Pack 8 horizontal/vertical pixels per byte matching SSD1306 page architecture (1024 bytes per frame).
  - 4-byte header: `[frameCount, fps, width, height]`.
  - Stream over BLE in negotiated MTU chunks (typically 240-512 bytes).
