#pragma once

#include "config.h"

enum TouchGesture {
    GESTURE_NONE = 0,
    GESTURE_SINGLE_TAP,
    GESTURE_DOUBLE_TAP,
    GESTURE_LONG_PRESS
};

class InputHandler {
public:
    void init();
    void update();

    bool hasInteractedRecently() const { return interactionFlag; }
    void clearInteractionFlag() { interactionFlag = false; }

private:
    // Touch state tracking (GPIO 0)
    bool lastTouchState = false;
    uint32_t touchPressStartTime = 0;
    uint32_t lastReleaseTime = 0;
    uint8_t tapCount = 0;
    bool longPressFired = false;

    // Shake state tracking (GPIO 1)
    bool lastShakeState = HIGH;
    uint32_t shakeWindowStart = 0;
    uint8_t shakeTransitionCount = 0;

    bool interactionFlag = false;

    void handleSingleTap();
    void handleDoubleTap();
    void handleLongPress();
    void handleShake();
};

extern InputHandler inputHandler;
