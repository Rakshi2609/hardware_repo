#include "mood_engine.h"
#include "haptics.h"

MoodEngine moodEngine;

void MoodEngine::init() {
    currentMood = MOOD_HAPPY;
    baselineMood = MOOD_HAPPY;
    temporaryMoodActive = false;
    lastInteractionMs = millis();
}

void MoodEngine::resetInactivity() {
    lastInteractionMs = millis();
}

void MoodEngine::pet() {
    resetInactivity();
    setMood(MOOD_HAPPY, 5000);
    haptics.trigger(HAPTIC_HAPPY);
}

void MoodEngine::shake() {
    resetInactivity();
    setMood(MOOD_DIZZY, 4000);
    haptics.trigger(HAPTIC_SHAKE);
}

void MoodEngine::triggerReaction(const String& reaction) {
    resetInactivity();
    if (reaction == "THINK") {
        setMood(MOOD_THINKING, 3500);
        haptics.trigger(HAPTIC_CLICK);
    } else if (reaction == "WIN") {
        setMood(MOOD_WIN, 4500);
        haptics.trigger(HAPTIC_HAPPY);
    } else if (reaction == "LOSE") {
        setMood(MOOD_LOSE, 4500);
        haptics.trigger(HAPTIC_SAD);
    } else if (reaction == "DRAW") {
        setMood(MOOD_DRAW, 3500);
        haptics.trigger(HAPTIC_DOUBLE_CLICK);
    }
}

void MoodEngine::setMood(MoodState state, uint32_t temporaryDurationMs) {
    currentMood = state;
    if (temporaryDurationMs > 0) {
        temporaryMoodActive = true;
        temporaryMoodEndTime = millis() + temporaryDurationMs;
    } else {
        temporaryMoodActive = false;
        baselineMood = state;
        resetInactivity();
    }
}

void MoodEngine::update() {
    uint32_t now = millis();

    // Check expiration of temporary reaction
    if (temporaryMoodActive) {
        if (now >= temporaryMoodEndTime) {
            temporaryMoodActive = false;
            currentMood = baselineMood;
        }
        return;
    }

    // Auto mood decay calculation only shifts down after long idle periods
    uint32_t idleMs = now - lastInteractionMs;
    if (idleMs >= DECAY_SAD_MS) {
        baselineMood = MOOD_SAD;
    } else if (idleMs >= DECAY_LONELY_MS) {
        baselineMood = MOOD_LONELY;
    } else if (idleMs >= DECAY_SLEEPY_MS) {
        baselineMood = MOOD_SLEEPY;
    }

    currentMood = baselineMood;
}

String MoodEngine::getMoodString() const {
    switch (currentMood) {
        case MOOD_HAPPY:    return "HAPPY";
        case MOOD_NORMAL:   return "NORMAL";
        case MOOD_SLEEPY:   return "SLEEPY";
        case MOOD_LONELY:   return "LONELY";
        case MOOD_SAD:      return "SAD";
        case MOOD_DIZZY:    return "DIZZY";
        case MOOD_THINKING: return "THINKING";
        case MOOD_WIN:      return "WIN";
        case MOOD_LOSE:     return "LOSE";
        case MOOD_DRAW:     return "DRAW";
        case MOOD_LOVE:     return "LOVE";
        case MOOD_EXCITED:  return "EXCITED";
        case MOOD_COOL:     return "COOL";
        case MOOD_WINK:     return "WINK";
        case MOOD_ANGRY:    return "ANGRY";
        case MOOD_SURPRISED:return "SURPRISED";
        default:            return "NORMAL";
    }
}
