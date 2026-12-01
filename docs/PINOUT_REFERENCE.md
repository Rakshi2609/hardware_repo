# Smart Buddy Keychain — Hardware & Pinout Reference

This document provides the hardware specification, component list, wiring table, and electrical protections for the **Smart Buddy Keychain** powered by the **ESP32-C3 SuperMini**.

---

## 1. System Specifications
- **Microcontroller:** ESP32-C3 SuperMini
  - 32-bit RISC-V Single-Core processor clocked at **80 MHz** (software throttled from 160 MHz for zero thermal throttling).
  - 400 KB SRAM, 384 KB ROM.
  - 4 MB Quad-SPI Flash memory.
  - 2.4 GHz BLE 5.0 (Wi-Fi completely disabled in firmware).
- **Power Source:** 3.7V 400mAh LiPo battery (502035 form factor).
- **Charging & Protection:** TP4056 Micro-USB / Type-C Li-Ion charging module with over-discharge protection.
- **Power Switch:** SPDT Sub-miniature Slide Switch.
- **Display:** 0.96" 128x64 Monochrome I2C OLED (SSD1306 / SSD1315 driver).
- **Haptic Actuator:** 3V 10mm x 2.7mm Coin Vibration Motor driven by 2N2222 NPN transistor + 1kΩ base resistor + 1N4148 flyback diode.
- **Sensors:**
  - TTP223 Capacitive Touch Module (active HIGH).
  - SW-520D Metal Ball Tilt/Shake Switch (normally open, pulled high via internal `INPUT_PULLUP`).

---

## 2. Strict Pinout & Wiring Table

| Peripheral | Component Pin | ESP32-C3 Pin | Mode / Configuration | Notes |
| :--- | :--- | :--- | :--- | :--- |
| **I2C OLED** | SDA | **GPIO 6** | Hardware I2C SDA (`Wire.begin(6, 7)`) | 400 kHz Fast Mode |
| **I2C OLED** | SCL | **GPIO 7** | Hardware I2C SCL | 400 kHz Fast Mode |
| **I2C OLED** | VCC | 3.3V | Regulated 3.3V rail | Max current ~20mA |
| **I2C OLED** | GND | GND | Ground plane | Shared ground |
| **Touch Sensor** | I/O (SIG) | **GPIO 0** | Digital Input (`INPUT`) | Wake capable (Active HIGH) |
| **Touch Sensor** | VCC | 3.3V | Regulated 3.3V | Idle current ~1.5µA |
| **Touch Sensor** | GND | GND | Ground | |
| **Shake Switch** | Leg 1 | **GPIO 1** | Digital Input (`INPUT_PULLUP`) | Wake capable (Active LOW) |
| **Shake Switch** | Leg 2 | GND | Ground | Triggers transitions on tilt |
| **Haptic Motor** | Transistor Base | **GPIO 4** | PWM (`ledc`) via 1kΩ Resistor | 2 kHz PWM frequency |
| **Power In** | Switch OUT | **5V Pin** | Input to onboard LDO | Directly powers onboard ME6211 LDO |

---

## 3. Critical Strapping Pin Warnings

> [!WARNING]
> On the ESP32-C3 architecture, **GPIO 2**, **GPIO 8**, and **GPIO 9** are hardware strapping pins used during boot ROM execution.
> - **GPIO 8**: Determines boot mode (must be pulled HIGH during boot for SPI flash boot).
> - **GPIO 9**: Bootloader / download mode strapping pin (pulling LOW during boot enters download mode).
> - **GPIO 2**: JTAG / SPI flash strapping.
> 
> **Never connect active peripherals, switches, or motors to GPIO 2, 8, or 9** on this keychain design. Doing so can cause boot loops or prevent the ESP32-C3 from booting when turned on with a slide switch.

---

## 4. Haptic Driver Circuit Schematic

```
 ESP32-C3 GPIO 4
       │
      [1kΩ Base Resistor]
       │
     ┌─┴─┐
     │ B │  2N2222 NPN Transistor
     │   ├────── E ──── GND
     │ C │
     └─┬─┘
       │
       ├──────────────┬───────────────┐
       │              │               │
     [ + ]          ┌─┴─┐           ┌─┴─┐
    3V Coin         ▲   │ 1N4148    │   │ 100nF
    Vibration       │   │ Flyback   │   │ Ceramic
    Motor           └───┤ Diode     └───┤ (Decoupling)
     [ - ]              │               │
       │                │               │
       └──────────────┴───────────────┘
                      │
                   +3.3V Rail
```

---

## 5. Power & Deep Sleep Wake Flow

- Inactivity timer: **15 seconds** without touch or shake.
- Sleep preparation:
  1. Display charge pump turned off via `SSD1306_DISPLAYOFF` command.
  2. Haptic PWM duty set to 0.
  3. `esp_deep_sleep_enable_gpio_wakeup((1ULL << 0), ESP_GPIO_WAKEUP_GPIO_HIGH)` (Touch).
  4. `esp_deep_sleep_enable_gpio_wakeup((1ULL << 1), ESP_GPIO_WAKEUP_GPIO_LOW)` (Shake).
  5. `esp_deep_sleep_start()`.
- Current consumption in Deep Sleep: **< 18 µA**, allowing the 400mAh LiPo to sustain standby for months.
