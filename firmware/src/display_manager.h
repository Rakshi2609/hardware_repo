#pragma once

#include "config.h"
#include <Adafruit_GFX.h>
#include <Adafruit_SSD1306.h>
#include <Wire.h>
#include "storage_manager.h"
#include "mood_engine.h"

enum ScreenMode {
    SCREEN_CLOCK = 0,
    SCREEN_WEATHER,
    SCREEN_SPOTIFY,
    SCREEN_PET,
    SCREEN_CUSTOM_ANIM,
    SCREEN_COUNT
};

struct WeatherData {
    int temp = 22;
    String condition = "Clear";
    uint32_t lastUpdated = 0;
};

struct SpotifyData {
    String track = "No Music";
    String artist = "Idle";
    bool isPlaying = false;
    uint32_t lastUpdated = 0;
};

class DisplayManager {
public:
    bool init();
    void update();
    void nextScreen();
    void setScreen(ScreenMode mode);
    ScreenMode getScreen() const { return currentScreen; }

    void turnOff();
    void turnOn();

    // Data updaters
    void setTime(uint32_t unixTime, int32_t tzOffsetSec = 19800);
    void setWeather(int temp, const String& condition);
    void setSpotify(const String& track, const String& artist, bool isPlaying);
    void showNudge(const String& message);
    void showMagic8Ball(const String& answer);
    void playCustomAnimation(const String& filename);

    // Raw frame drawing helper
    void drawMonochromeFrame(const uint8_t* frameData);

    void setBleConnected(bool connected) { bleConnected = connected; }

private:
    Adafruit_SSD1306 display;

    ScreenMode currentScreen = SCREEN_CLOCK;
    bool screenOn = true;
    bool bleConnected = false;

    // Timekeeping
    uint32_t localUnixEpoch = 1796118000; // Sensible fallback
    int32_t timezoneOffsetSec = 19800;    // Default UTC+05:30 (IST)
    uint32_t lastEpochSyncMillis = 0;

    // Per-screen state
    WeatherData weather;
    SpotifyData spotify;

    // Nudge modal
    bool nudgeModalActive = false;
    String nudgeMessage = "";
    uint32_t nudgeExpiry = 0;

    // Magic 8 modal
    bool magic8ModalActive = false;
    String magic8Answer = "";
    uint32_t magic8Expiry = 0;

    // Custom animation playback
    String activeAnimFile = "";
    AnimHeader animHeader;
    uint8_t currentAnimFrame = 0;
    uint32_t nextFrameTime = 0;
    bool animPlaybackActive = false;
    uint8_t animFrameBuffer[FRAME_BUFFER_SIZE];

    // Marquee scrolling for Spotify track
    int spotifyScrollOffset = 0;
    uint32_t lastScrollTick = 0;

    // Internal rendering routines
    void renderStatusBar();
    void renderClockScreen();
    void renderWeatherScreen();
    void renderSpotifyScreen();
    void renderPetScreen();
    void renderCustomAnimScreen();
    void renderNudgeModal();
    void renderMagic8Modal();

    // Pet drawing helpers (Rabbit companion)
    void drawRabbitHead(int x, int y);
    void drawPetHappy(int x, int y, uint32_t tick);
    void drawPetNormal(int x, int y, uint32_t tick);
    void drawPetSleepy(int x, int y, uint32_t tick);
    void drawPetLonely(int x, int y, uint32_t tick);
    void drawPetSad(int x, int y, uint32_t tick);
    void drawPetDizzy(int x, int y, uint32_t tick);
    void drawPetThinking(int x, int y, uint32_t tick);
    void drawPetWin(int x, int y, uint32_t tick);
    void drawPetLose(int x, int y, uint32_t tick);
    void drawPetDraw(int x, int y, uint32_t tick);
    void drawPetLove(int x, int y, uint32_t tick);
    void drawPetExcited(int x, int y, uint32_t tick);
    void drawPetCool(int x, int y, uint32_t tick);
    void drawPetWink(int x, int y, uint32_t tick);
    void drawPetAngry(int x, int y, uint32_t tick);
    void drawPetSurprised(int x, int y, uint32_t tick);
};

extern DisplayManager displayManager;
