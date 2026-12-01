#pragma once

#include "config.h"

enum HapticPattern {
    HAPTIC_NONE = 0,
    HAPTIC_CLICK,
    HAPTIC_DOUBLE_CLICK,
    HAPTIC_NUDGE,
    HAPTIC_HAPPY,
    HAPTIC_SAD,
    HAPTIC_SHAKE,
    HAPTIC_ALERT
};

class Haptics {
public:
    void init();
    void trigger(HapticPattern pattern);
    void update();
    void stop();

private:
    void setStrength(uint8_t duty);

    HapticPattern currentPattern = HAPTIC_NONE;
    uint32_t stepStartTime = 0;
    uint8_t currentStep = 0;
};

extern Haptics haptics;
