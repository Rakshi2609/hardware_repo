#include "haptics.h"
#include <esp_arduino_version.h>

Haptics haptics;

void Haptics::init() {
#if PIN_HAPTIC < 0
    Serial.println(F("[HAPTIC] Dummy mode (no motor wired)."));
    currentPattern = HAPTIC_NONE;
    currentStep = 0;
    return;
#else
#if defined(ESP_ARDUINO_VERSION_VAL) && ESP_ARDUINO_VERSION >= ESP_ARDUINO_VERSION_VAL(3, 0, 0)
    ledcAttach(PIN_HAPTIC, HAPTIC_PWM_FREQ, HAPTIC_PWM_RES);
    ledcWrite(PIN_HAPTIC, 0);
#else
    ledcSetup(HAPTIC_PWM_CHANNEL, HAPTIC_PWM_FREQ, HAPTIC_PWM_RES);
    ledcAttachPin(PIN_HAPTIC, HAPTIC_PWM_CHANNEL);
    ledcWrite(HAPTIC_PWM_CHANNEL, 0);
#endif
    currentPattern = HAPTIC_NONE;
    currentStep = 0;
#endif
}

void Haptics::setStrength(uint8_t duty) {
#if PIN_HAPTIC < 0
    (void)duty;
    return;
#else
#if defined(ESP_ARDUINO_VERSION_VAL) && ESP_ARDUINO_VERSION >= ESP_ARDUINO_VERSION_VAL(3, 0, 0)
    ledcWrite(PIN_HAPTIC, duty);
#else
    ledcWrite(HAPTIC_PWM_CHANNEL, duty);
#endif
#endif
}

void Haptics::trigger(HapticPattern pattern) {
    currentPattern = pattern;
    currentStep = 0;
    stepStartTime = millis();
}

void Haptics::stop() {
    currentPattern = HAPTIC_NONE;
    currentStep = 0;
    setStrength(0);
}

void Haptics::update() {
    if (currentPattern == HAPTIC_NONE) {
        return;
    }

    uint32_t elapsed = millis() - stepStartTime;

    switch (currentPattern) {
        case HAPTIC_CLICK:
            // Single soft pulse (35ms)
            if (currentStep == 0) {
                setStrength(180);
                if (elapsed >= 35) {
                    setStrength(0);
                    currentPattern = HAPTIC_NONE;
                }
            }
            break;

        case HAPTIC_DOUBLE_CLICK:
            // Pulse 1 (40ms) -> Pause (50ms) -> Pulse 2 (40ms)
            if (currentStep == 0) {
                setStrength(190);
                if (elapsed >= 40) {
                    setStrength(0);
                    currentStep = 1;
                    stepStartTime = millis();
                }
            } else if (currentStep == 1) {
                setStrength(0);
                if (elapsed >= 50) {
                    currentStep = 2;
                    stepStartTime = millis();
                }
            } else if (currentStep == 2) {
                setStrength(210);
                if (elapsed >= 40) {
                    setStrength(0);
                    currentPattern = HAPTIC_NONE;
                }
            }
            break;

        case HAPTIC_NUDGE:
            // Distinct friend nudge buzz: Pulse 1 (160ms) -> Pause (120ms) -> Pulse 2 (180ms)
            if (currentStep == 0) {
                setStrength(230);
                if (elapsed >= 160) {
                    setStrength(0);
                    currentStep = 1;
                    stepStartTime = millis();
                }
            } else if (currentStep == 1) {
                setStrength(0);
                if (elapsed >= 120) {
                    currentStep = 2;
                    stepStartTime = millis();
                }
            } else if (currentStep == 2) {
                setStrength(240);
                if (elapsed >= 180) {
                    setStrength(0);
                    currentPattern = HAPTIC_NONE;
                }
            }
            break;

        case HAPTIC_HAPPY:
            // Ramp up excitement
            if (currentStep == 0) {
                uint8_t ramp = (uint8_t)map(constrain(elapsed, 0, 150), 0, 150, 100, 255);
                setStrength(ramp);
                if (elapsed >= 150) {
                    currentStep = 1;
                    stepStartTime = millis();
                }
            } else if (currentStep == 1) {
                setStrength(0);
                if (elapsed >= 60) {
                    currentStep = 2;
                    stepStartTime = millis();
                }
            } else if (currentStep == 2) {
                setStrength(230);
                if (elapsed >= 70) {
                    setStrength(0);
                    currentPattern = HAPTIC_NONE;
                }
            }
            break;

        case HAPTIC_SAD:
            // Descending sigh pulse
            if (currentStep == 0) {
                uint8_t ramp = (uint8_t)map(constrain(elapsed, 0, 200), 0, 200, 200, 40);
                setStrength(ramp);
                if (elapsed >= 200) {
                    setStrength(0);
                    currentPattern = HAPTIC_NONE;
                }
            }
            break;

        case HAPTIC_SHAKE:
            // Fast rhythmic wobble
            if (currentStep < 6) {
                if (currentStep % 2 == 0) {
                    setStrength(220);
                    if (elapsed >= 30) {
                        currentStep++;
                        stepStartTime = millis();
                    }
                } else {
                    setStrength(0);
                    if (elapsed >= 25) {
                        currentStep++;
                        stepStartTime = millis();
                    }
                }
            } else {
                setStrength(0);
                currentPattern = HAPTIC_NONE;
            }
            break;

        case HAPTIC_ALERT:
            // 3 sharp bursts
            if (currentStep < 6) {
                if (currentStep % 2 == 0) {
                    setStrength(255);
                    if (elapsed >= 50) {
                        currentStep++;
                        stepStartTime = millis();
                    }
                } else {
                    setStrength(0);
                    if (elapsed >= 50) {
                        currentStep++;
                        stepStartTime = millis();
                    }
                }
            } else {
                setStrength(0);
                currentPattern = HAPTIC_NONE;
            }
            break;

        default:
            stop();
            break;
    }
}
