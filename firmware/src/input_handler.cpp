#include "input_handler.h"
#include "display_manager.h"
#include "mood_engine.h"
#include "haptics.h"
#include "ble_manager.h"

InputHandler inputHandler;

extern void resetInactivityTimer();
extern void enterDeepSleep();

static bool autoDemoEnabled = true;
static uint32_t autoCycleIntervalMs = 5000;

void setAutoDemoEnabled(bool enabled) {
    autoDemoEnabled = enabled;
    Serial.printf("[DEMO] Auto-cycle %s (%u ms)\n", enabled ? "ON" : "OFF", (unsigned)autoCycleIntervalMs);
}

void setAutoCycleIntervalMs(uint32_t intervalMs) {
    if (intervalMs == 0) {
        autoDemoEnabled = false;
        Serial.println(F("[DEMO] Auto-cycle locked (OFF)"));
    } else {
        autoCycleIntervalMs = intervalMs;
        autoDemoEnabled = true;
        Serial.printf("[DEMO] Auto-cycle interval set to %u ms\n", (unsigned)autoCycleIntervalMs);
    }
}

static const char* MAGIC_8_BALL_ANSWERS[] = {
    "YES FOR SURE!",
    "MOST LIKELY",
    "ASK AGAIN LATER",
    "DON'T COUNT ON IT",
    "SIGNS POINT YES",
    "OUTLOOK GOOD",
    "MY REPLY IS NO",
    "ABSOLUTELY YES!"
};
static const size_t MAGIC_8_COUNT = sizeof(MAGIC_8_BALL_ANSWERS) / sizeof(MAGIC_8_BALL_ANSWERS[0]);

void InputHandler::init() {
#if defined(TEST_OLED_ONLY) || (PIN_TOUCH < 0) || (PIN_SHAKE < 0)
    pinMode(0, INPUT_PULLUP); // Onboard BOOT button on ESP32 DevKit V1
    Serial.println(F("[INPUT] Bench test mode: BOOT btn (tap=next, hold 1.5s=reset) + Serial cmds."));
    lastTouchState = false;
    lastShakeState = HIGH;
#else
    pinMode(PIN_TOUCH, INPUT);
    pinMode(PIN_SHAKE, INPUT_PULLUP);

    lastTouchState = digitalRead(PIN_TOUCH);
    lastShakeState = digitalRead(PIN_SHAKE);
#endif
}

void InputHandler::handleSingleTap() {
    Serial.println(F("[INPUT] Single Tap -> Next Screen"));
    haptics.trigger(HAPTIC_CLICK);
    displayManager.nextScreen();
}

void InputHandler::handleDoubleTap() {
    Serial.println(F("[INPUT] Double Tap -> Pet Reaction"));
    moodEngine.pet();
    displayManager.setScreen(SCREEN_PET);
}

void InputHandler::handleLongPress() {
    Serial.println(F("[INPUT] Long Press -> Entering Sleep"));
    haptics.trigger(HAPTIC_ALERT);
    delay(100);
    enterDeepSleep();
}

void InputHandler::handleShake() {
    Serial.println(F("[INPUT] Shake Detected!"));
    bleManager.notifyShake();

    if (displayManager.getScreen() == SCREEN_PET) {
        // Pet dizzy reaction
        moodEngine.shake();
    } else {
        // Show Magic 8-Ball answer on any other screen
        int idx = random(0, MAGIC_8_COUNT);
        displayManager.showMagic8Ball(MAGIC_8_BALL_ANSWERS[idx]);
        moodEngine.shake();
    }
}

void InputHandler::update() {
    uint32_t now = millis();

#if defined(TEST_OLED_ONLY) || (PIN_TOUCH < 0) || (PIN_SHAKE < 0)
    // Bench test mode: onboard BOOT button (GPIO 0, active LOW) + Serial cmds + 5s auto-cycle
    static uint32_t lastAutoCycle = 0;
    static bool lastBootPressed = false;
    static uint32_t bootPressStart = 0;
    static bool bootLongFired = false;

    bool bootPressed = (digitalRead(0) == LOW);
    if (bootPressed && !lastBootPressed) {
        bootPressStart = now;
        bootLongFired = false;
    } else if (bootPressed && !bootLongFired && (now - bootPressStart >= 1500)) {
        bootLongFired = true;
        Serial.println(F("[INPUT] BOOT hold -> Resetting ESP32 & BLE!"));
        displayManager.showNudge("RESETTING...");
        displayManager.update();
        delay(400);
        ESP.restart();
    } else if (!bootPressed && lastBootPressed && !bootLongFired && (now - bootPressStart >= 30)) {
        lastAutoCycle = now;
        handleSingleTap();
    }
    lastBootPressed = bootPressed;

    while (Serial.available()) {
        String cmd = Serial.readStringUntil('\n');
        cmd.trim();
        if (cmd.length() > 0) {
            resetInactivityTimer();
            lastAutoCycle = now;
            if (cmd.equalsIgnoreCase("next")) {
                handleSingleTap();
            } else if (cmd.equalsIgnoreCase("pet")) {
                handleDoubleTap();
            } else if (cmd.equalsIgnoreCase("shake")) {
                handleShake();
            } else if (cmd.startsWith("nudge ")) {
                displayManager.showNudge(cmd.substring(6));
            } else {
                bleManager.handleSerialLine(cmd);
            }
        }
    }
    if (autoDemoEnabled && autoCycleIntervalMs > 0 && (now - lastAutoCycle >= autoCycleIntervalMs)) {
        lastAutoCycle = now;
        displayManager.nextScreen();
    }
    return;
#else
    // ==========================================
    // 1. TOUCH SENSOR (GPIO 0, Active HIGH)
    // ==========================================
    bool currentTouch = digitalRead(PIN_TOUCH);

    if (currentTouch != lastTouchState) {
        lastTouchState = currentTouch;
        resetInactivityTimer();
        interactionFlag = true;

        if (currentTouch) {
            // Touch pressed down
            touchPressStartTime = now;
            longPressFired = false;
        } else {
            // Touch released
            uint32_t pressDuration = now - touchPressStartTime;
            if (!longPressFired && pressDuration >= DEBOUNCE_MS) {
                tapCount++;
                lastReleaseTime = now;
            }
        }
    }

    // Check for active long press
    if (currentTouch && !longPressFired) {
        if (now - touchPressStartTime >= LONG_PRESS_MS) {
            longPressFired = true;
            tapCount = 0;
            handleLongPress();
        }
    }

    // Resolve taps after double-tap window expires
    if (tapCount > 0 && !currentTouch) {
        if (tapCount >= 2) {
            handleDoubleTap();
            tapCount = 0;
        } else if (now - lastReleaseTime > DOUBLE_TAP_WINDOW_MS) {
            handleSingleTap();
            tapCount = 0;
        }
    }

    // ==========================================
    // 2. SHAKE / TILT SENSOR (GPIO 1, INPUT_PULLUP)
    // ==========================================
    bool currentShake = digitalRead(PIN_SHAKE);

    if (currentShake != lastShakeState) {
        lastShakeState = currentShake;
        resetInactivityTimer();
        interactionFlag = true;

        if (shakeTransitionCount == 0) {
            shakeWindowStart = now;
        }
        shakeTransitionCount++;
    }

    if (shakeTransitionCount > 0) {
        if (shakeTransitionCount >= SHAKE_MIN_TRANSITIONS) {
            handleShake();
            shakeTransitionCount = 0;
        } else if (now - shakeWindowStart > SHAKE_DETECTION_WINDOW) {
            shakeTransitionCount = 0; // Window expired
        }
    }
#endif
}
