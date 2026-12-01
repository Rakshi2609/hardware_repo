#pragma once

#include <Arduino.h>

// ==========================================
// HARDWARE PIN ASSIGNMENTS (STRICT ENFORCEMENT)
// ==========================================
#ifdef TEST_OLED_ONLY
// Bench Test Mode: DOIT ESP32 DevKit V1 (ESP32-D0WD-V3) with OLED only
#define PIN_TOUCH        -1  // Dummy
#define PIN_SHAKE        -1  // Dummy
#define PIN_HAPTIC       -1  // Dummy
#define PIN_OLED_SDA     21  // Standard ESP32 I2C SDA (D21)
#define PIN_OLED_SCL     22  // Standard ESP32 I2C SCL (D22)
#define I2C_FREQ         100000 // 100 kHz for reliable breadboard jumper wires
#else
// ESP32-C3 SuperMini Pinout
// Strapping pins (GPIO 2, 8, 9) are strictly avoided.
#define PIN_TOUCH        0   // TTP223 Capacitive Touch (Active HIGH, wake capable)
#define PIN_SHAKE        1   // SW-520D Ball Switch (INPUT_PULLUP, Active LOW, wake capable)
#define PIN_HAPTIC       4   // 3V Vibration Motor via 2N2222 NPN (PWM ledc)
#define PIN_OLED_SDA     6   // I2C SDA
#define PIN_OLED_SCL     7   // I2C SCL
#define I2C_FREQ         400000 // 400 kHz Fast Mode
#endif

// ==========================================
// DISPLAY PARAMETERS
// ==========================================
#define SCREEN_WIDTH     128
#define SCREEN_HEIGHT    64
#define OLED_RESET       -1  // Shared with ESP32 reset
#define SCREEN_ADDRESS   0x3C

// 1-Bit Monochrome Frame Size: 128 * 64 / 8 = 1024 bytes
#define FRAME_BUFFER_SIZE 1024

// ==========================================
// POWER & SLEEP CONFIGURATION
// ==========================================
#define CPU_FREQ_MHZ            80      // 80 MHz low-power & low-heat
#define INACTIVITY_TIMEOUT_SEC  15      // 15 seconds to Deep Sleep
#define LONG_PRESS_MS           1800    // 1.8 seconds for long press
#define DOUBLE_TAP_WINDOW_MS    350     // 350 ms double tap window
#define DEBOUNCE_MS             30      // 30 ms contact debounce
#define SHAKE_DETECTION_WINDOW  500     // 500 ms window to detect shake transitions
#define SHAKE_MIN_TRANSITIONS   4       // Minimum transitions to qualify as a shake

// ==========================================
// BLE GATT SERVICE & CHARACTERISTIC UUIDS
// ==========================================
#define SERVICE_UUID        "19b10000-e8f2-537e-4f6c-d104768a1214"
#define CMD_CHAR_UUID       "19b10001-e8f2-537e-4f6c-d104768a1214"
#define DATA_CHAR_UUID      "19b10002-e8f2-537e-4f6c-d104768a1214"
#define STATUS_CHAR_UUID    "19b10003-e8f2-537e-4f6c-d104768a1214"

#define BLE_DEVICE_NAME     "SmartBuddy-Key"

// ==========================================
// HAPTIC PWM CONFIGURATION
// ==========================================
#define HAPTIC_PWM_CHANNEL  0
#define HAPTIC_PWM_FREQ     2000    // 2 kHz
#define HAPTIC_PWM_RES      8       // 8-bit resolution (0-255)
