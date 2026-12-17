#pragma once

#include "config.h"

enum MoodState {
    MOOD_NORMAL,
    MOOD_HAPPY,
    MOOD_SLEEPY,
    MOOD_LONELY,
    MOOD_SAD,
    MOOD_DIZZY,
    MOOD_THINKING,
    MOOD_WIN,
    MOOD_LOSE,
    MOOD_DRAW,
    MOOD_LOVE,
    MOOD_EXCITED,
    MOOD_COOL,
    MOOD_WINK,
    MOOD_ANGRY,
    MOOD_SURPRISED
};

class MoodEngine {
public:
    void init();
    void update();

    void pet();
    void shake();
    void triggerReaction(const String& reaction);
    void setMood(MoodState state, uint32_t temporaryDurationMs = 0);
    void resetInactivity();

    MoodState getCurrentMood() const { return currentMood; }
    String getMoodString() const;
    uint8_t getBatteryPercentage() const { return batteryPercent; }
    void setBatteryPercentage(uint8_t pct) { batteryPercent = pct; }

    bool isTemporaryMoodActive() const { return temporaryMoodActive; }

private:
    MoodState currentMood = MOOD_NORMAL;
    MoodState baselineMood = MOOD_NORMAL;

    bool temporaryMoodActive = false;
    uint32_t temporaryMoodEndTime = 0;

    uint32_t lastInteractionMs = 0;
    uint8_t batteryPercent = 95;

    // Time decay thresholds (milliseconds)
    const uint32_t DECAY_SLEEPY_MS = 30UL * 60UL * 1000UL;      // 30 min
    const uint32_t DECAY_LONELY_MS = 2UL * 60UL * 60UL * 1000UL; // 2 hours
    const uint32_t DECAY_SAD_MS    = 4UL * 60UL * 60UL * 1000UL; // 4 hours
};

extern MoodEngine moodEngine;
