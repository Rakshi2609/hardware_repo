#include "config.h"
#include <WiFi.h>
#include "esp_sleep.h"
#include "display_manager.h"
#include "ble_manager.h"
#include "input_handler.h"
#include "haptics.h"
#include "storage_manager.h"
#include "mood_engine.h"

static uint32_t lastActivityTimestamp = 0;

void resetInactivityTimer() {
    lastActivityTimestamp = millis();
}

void enterDeepSleep() {
#ifdef TEST_OLED_ONLY
    Serial.println(F("[TEST] Deep Sleep skipped in OLED-only dummy test mode."));
    resetInactivityTimer();
    return;
#else
    Serial.println(F("[SYSTEM] Preparing for Deep Sleep..."));

    // Power down display to eliminate power draw and prevent burn-in
    displayManager.turnOff();
    haptics.stop();

    // Configure wakeup sources for ESP32-C3 (RISC-V)
    // GPIO 0: Touch sensor (TTP223 outputs HIGH on touch)
    // GPIO 1: Shake sensor (SW-520D pulled up to 3.3V, pulls to GND / LOW on shake)
#ifdef CONFIG_IDF_TARGET_ESP32C3
    esp_deep_sleep_enable_gpio_wakeup((1ULL << PIN_TOUCH), ESP_GPIO_WAKEUP_GPIO_HIGH);
    esp_deep_sleep_enable_gpio_wakeup((1ULL << PIN_SHAKE), ESP_GPIO_WAKEUP_GPIO_LOW);
#endif

    Serial.println(F("[SYSTEM] Entering Deep Sleep now. Bye!"));
    Serial.flush();

    esp_deep_sleep_start();
#endif
}

void setup() {
    // 1. Core clock frequency down to 80MHz for thermal efficiency
    setCpuFrequencyMhz(CPU_FREQ_MHZ);

    Serial.setRxBufferSize(4096);
    Serial.begin(115200);
    delay(200);
    Serial.println();
    Serial.println(F("========================================"));
#ifdef TEST_OLED_ONLY
    Serial.println(F("  SMART BUDDY (ESP32 DEVKIT OLED TEST)  "));
#else
    Serial.println(F("  SMART BUDDY KEYCHAIN (ESP32-C3)       "));
#endif
    Serial.println(F("========================================"));
    Serial.printf("[SYSTEM] CPU Frequency: %u MHz\n", getCpuFrequencyMhz());

    // 2. Wi-Fi completely disabled (eliminates RF heating and saves ~100mA)
    WiFi.mode(WIFI_OFF);
    btStop(); // Stop classic BT (ESP32-C3 is BLE only anyway)

    // 3. Initialize Haptic driver
    haptics.init();

    // 4. Initialize LittleFS Flash storage
    if (!storage.init()) {
        Serial.println(F("[WARNING] LittleFS initialization reported issues."));
    }

    // 5. Initialize I2C SSD1306 Display
    if (!displayManager.init()) {
        Serial.println(F("[ERROR] OLED Display initialization failed!"));
    }

    // 6. Initialize Touch and Tilt/Shake inputs
    inputHandler.init();

    // 7. Initialize Pet Mood Engine
    moodEngine.init();

    // 8. Initialize BLE GATT Server
    bleManager.init();

    // 9. Startup haptic greeting
    haptics.trigger(HAPTIC_CLICK);
    resetInactivityTimer();

    Serial.println(F("[SYSTEM] Initialization complete. Running main loop."));
}

void loop() {
    // Update modules
    inputHandler.update();
    if (!storage.isUploading()) {
        moodEngine.update();
        displayManager.update();
        bleManager.update();
        haptics.update();
    }

    // Check inactivity timer
    if (millis() - lastActivityTimestamp >= (INACTIVITY_TIMEOUT_SEC * 1000UL)) {
        // Only enter sleep if no active BLE client is connected and no upload is in progress
        if (!bleManager.isConnected() && !storage.isUploading()) {
            Serial.printf("[SYSTEM] Inactivity timeout (%d seconds). Sleeping...\n", INACTIVITY_TIMEOUT_SEC);
            enterDeepSleep();
        } else {
            // Defer sleep while connected or streaming data
            resetInactivityTimer();
        }
    }

    // Cooperative yield to FreeRTOS and BLE stack
    delay(storage.isUploading() ? 1 : 15);
}
