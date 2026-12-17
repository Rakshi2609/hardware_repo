#include "display_manager.h"
#include <time.h>

DisplayManager displayManager;

static const unsigned char PROGMEM ICON_BLE[] = {
    0b01100000,
    0b10110000,
    0b01101000,
    0b00110000,
    0b01101000,
    0b10110000,
    0b01100000
};

static const unsigned char PROGMEM ICON_HEART[] = {
    0b01101100,
    0b11111110,
    0b11111110,
    0b01111100,
    0b00111000,
    0b00010000
};

bool DisplayManager::init() {
    // Explicit I2C init (GPIO 6/7 on ESP32-C3, GPIO 21/22 on DevKit V1 test)
    Wire.begin(PIN_OLED_SDA, PIN_OLED_SCL, I2C_FREQ);
    Serial.printf("[DISPLAY] I2C initialized on SDA=%d, SCL=%d (%d Hz)\n",
                  PIN_OLED_SDA, PIN_OLED_SCL, I2C_FREQ);

    uint8_t detectedAddr = SCREEN_ADDRESS;
    bool foundI2c = false;
    for (uint8_t addr = 1; addr < 127; addr++) {
        Wire.beginTransmission(addr);
        if (Wire.endTransmission() == 0) {
            Serial.printf("[DISPLAY] I2C device found at 0x%02X\n", addr);
            if (!foundI2c && (addr == 0x3C || addr == 0x3D)) {
                detectedAddr = addr;
                foundI2c = true;
            }
        }
    }
    if (!foundI2c) {
        Serial.println(F("[DISPLAY] WARNING: No OLED found at 0x3C/0x3D! Check VCC/GND/SDA/SCL wiring."));
    }

    display = Adafruit_SSD1306(SCREEN_WIDTH, SCREEN_HEIGHT, &Wire, OLED_RESET);

    if (!display.begin(SSD1306_SWITCHCAPVCC, detectedAddr)) {
        Serial.println(F("[DISPLAY] SSD1306 allocation failed!"));
        return false;
    }

    display.clearDisplay();
    display.setTextColor(SSD1306_WHITE);
    display.setTextWrap(false);

    // Initial Splash Screen
    display.setTextSize(1);
    display.setCursor(18, 16);
    display.println(F("SMART BUDDY"));
    display.drawRoundRect(10, 10, 108, 44, 4, SSD1306_WHITE);
    display.setCursor(24, 32);
#ifdef TEST_OLED_ONLY
    display.println(F("OLED TEST OK!"));
#else
    display.println(F("KEYCHAIN v1.0"));
#endif
    display.display();
    delay(600);

    lastEpochSyncMillis = millis();
    screenOn = true;
    return true;
}

void DisplayManager::turnOff() {
    if (screenOn) {
        display.ssd1306_command(SSD1306_DISPLAYOFF);
        screenOn = false;
        Serial.println(F("[DISPLAY] Powered OFF for sleep."));
    }
}

void DisplayManager::turnOn() {
    if (!screenOn) {
        display.ssd1306_command(SSD1306_DISPLAYON);
        screenOn = true;
        Serial.println(F("[DISPLAY] Powered ON."));
    }
}

void DisplayManager::nextScreen() {
    currentScreen = (ScreenMode)((currentScreen + 1) % SCREEN_COUNT);
    nudgeModalActive = false;
    magic8ModalActive = false;
    spotifyScrollOffset = 0;
}

void DisplayManager::setScreen(ScreenMode mode) {
    currentScreen = mode;
    nudgeModalActive = false;
    magic8ModalActive = false;
    spotifyScrollOffset = 0;
}

void DisplayManager::setTime(uint32_t unixTime, int32_t tzOffsetSec) {
    localUnixEpoch = unixTime;
    timezoneOffsetSec = tzOffsetSec;
    lastEpochSyncMillis = millis();
    Serial.printf("[DISPLAY] Time synced: %u (tz offset %d s)\n", unixTime, (int)tzOffsetSec);
}

void DisplayManager::setWeather(int temp, const String& condition) {
    weather.temp = temp;
    weather.condition = condition;
    weather.lastUpdated = millis();
}

void DisplayManager::setSpotify(const String& track, const String& artist, bool isPlaying) {
    spotify.track = track;
    spotify.artist = artist;
    spotify.isPlaying = isPlaying;
    spotify.lastUpdated = millis();
    spotifyScrollOffset = 0;
}

void DisplayManager::showNudge(const String& message) {
    nudgeMessage = message;
    nudgeModalActive = true;
    nudgeExpiry = millis() + 6000; // Show for 6 seconds
}

void DisplayManager::showMagic8Ball(const String& answer) {
    magic8Answer = answer;
    magic8ModalActive = true;
    magic8Expiry = millis() + 4500;
}

void DisplayManager::playCustomAnimation(const String& filename) {
    if (storage.openAnimation(filename, animHeader)) {
        activeAnimFile = filename;
        currentAnimFrame = 0;
        animPlaybackActive = true;
        nextFrameTime = millis();
        setScreen(SCREEN_CUSTOM_ANIM);
        Serial.printf("[DISPLAY] Playing animation %s (%d frames, %d fps)\n",
                      filename.c_str(), animHeader.frameCount, animHeader.fps);
    } else {
        Serial.printf("[DISPLAY] Failed to load animation: %s\n", filename.c_str());
    }
}

void DisplayManager::drawMonochromeFrame(const uint8_t* frameData) {
    display.clearDisplay();
    display.drawBitmap(0, 0, frameData, SCREEN_WIDTH, SCREEN_HEIGHT, SSD1306_WHITE);
    display.display();
}

void DisplayManager::renderStatusBar() {
    // Top separator
    display.drawFastHLine(0, 9, 128, SSD1306_WHITE);

    // Bluetooth status indicator (solid icon if connected, blinking dot while advertising)
    if (bleConnected) {
        display.drawBitmap(2, 1, ICON_BLE, 5, 7, SSD1306_WHITE);
        display.setTextSize(1);
        display.setCursor(9, 1);
        display.print(F("*"));
    } else if ((millis() / 500) % 2 == 0) {
        display.drawBitmap(2, 1, ICON_BLE, 5, 7, SSD1306_WHITE);
    }

    // Mood status text
    display.setTextSize(1);
    display.setCursor(20, 1);
    display.print(moodEngine.getMoodString());

    // Battery pill
    int batX = 104;
    int batY = 1;
    display.drawRect(batX, batY, 18, 7, SSD1306_WHITE);
    display.fillRect(batX + 18, batY + 2, 2, 3, SSD1306_WHITE); // Battery nipple
    uint8_t pct = moodEngine.getBatteryPercentage();
    int fillW = map(constrain(pct, 0, 100), 0, 100, 0, 14);
    if (fillW > 0) {
        display.fillRect(batX + 2, batY + 2, fillW, 3, SSD1306_WHITE);
    }
}

void DisplayManager::renderClockScreen() {
    renderStatusBar();

    // Compute approximate local time from UTC epoch + timezone offset
    uint32_t currentEpoch = localUnixEpoch + ((millis() - lastEpochSyncMillis) / 1000);
    time_t rawtime = (time_t)((int64_t)currentEpoch + timezoneOffsetSec);
    struct tm* ti = gmtime(&rawtime);
    if (ti == nullptr) {
        time_t fallback = 0;
        ti = gmtime(&fallback);
    }

    char timeBuf[12];
    snprintf(timeBuf, sizeof(timeBuf), "%02d:%02d", ti->tm_hour, ti->tm_min);

    // Large Clock
    display.setTextSize(3);
    display.setCursor(14, 18);
    display.print(timeBuf);

    // Seconds display
    char secBuf[6];
    snprintf(secBuf, sizeof(secBuf), ":%02d", ti->tm_sec);
    display.setTextSize(1);
    display.setCursor(102, 18);
    display.print(secBuf);

    // Date
    static const char* const days[] = {"SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"};
    static const char* const months[] = {"JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"};

    char dateBuf[20];
    snprintf(dateBuf, sizeof(dateBuf), "%s, %02d %s", days[ti->tm_wday], ti->tm_mday, months[ti->tm_mon]);
    display.setTextSize(1);
    display.setCursor(22, 48);
    display.print(dateBuf);
}

void DisplayManager::renderWeatherScreen() {
    renderStatusBar();

    // Weather Icon Area
    int cx = 28;
    int cy = 34;

    if (weather.condition.indexOf("Sun") >= 0 || weather.condition.indexOf("Clear") >= 0) {
        display.drawCircle(cx, cy, 10, SSD1306_WHITE);
        for (int a = 0; a < 360; a += 45) {
            float rad = a * 0.0174532925;
            int x1 = cx + cos(rad) * 12;
            int y1 = cy + sin(rad) * 12;
            int x2 = cx + cos(rad) * 16;
            int y2 = cy + sin(rad) * 16;
            display.drawLine(x1, y1, x2, y2, SSD1306_WHITE);
        }
    } else if (weather.condition.indexOf("Rain") >= 0) {
        display.fillRoundRect(cx - 10, cy - 8, 22, 12, 4, SSD1306_WHITE);
        display.drawLine(cx - 6, cy + 8, cx - 10, cy + 14, SSD1306_WHITE);
        display.drawLine(cx, cy + 8, cx - 4, cy + 14, SSD1306_WHITE);
        display.drawLine(cx + 6, cy + 8, cx + 2, cy + 14, SSD1306_WHITE);
    } else {
        // Cloud
        display.drawRoundRect(cx - 12, cy - 6, 26, 14, 5, SSD1306_WHITE);
        display.fillCircle(cx - 3, cy - 6, 7, SSD1306_WHITE);
        display.fillCircle(cx + 4, cy - 4, 6, SSD1306_WHITE);
    }

    // Temperature text
    display.setTextSize(2);
    display.setCursor(62, 18);
    display.print(weather.temp);
    display.print((char)247); // Degree symbol
    display.print("C");

    // Condition string
    display.setTextSize(1);
    display.setCursor(62, 42);
    display.print(weather.condition.substring(0, 10));
}

void DisplayManager::renderSpotifyScreen() {
    renderStatusBar();

    // Spotify Title & Play Status Header
    display.setTextSize(1);
    display.setCursor(4, 14);
    display.print(F("SPOTIFY"));

    // Play / Pause Icon
    if (spotify.isPlaying) {
        // Play triangle
        display.fillTriangle(114, 14, 114, 22, 122, 18, SSD1306_WHITE);
    } else {
        // Pause bars
        display.fillRect(114, 14, 3, 8, SSD1306_WHITE);
        display.fillRect(119, 14, 3, 8, SSD1306_WHITE);
    }

    display.drawFastHLine(0, 24, 128, SSD1306_WHITE);

    // Track Title (Marquee Scroll)
    int trackLen = spotify.track.length() * 6; // 6px per char at size 1
    int viewWidth = 120;

    if (millis() - lastScrollTick > 80) {
        lastScrollTick = millis();
        if (trackLen > viewWidth) {
            spotifyScrollOffset++;
            if (spotifyScrollOffset > trackLen + 20) {
                spotifyScrollOffset = 0;
            }
        } else {
            spotifyScrollOffset = 0;
        }
    }

    display.setTextSize(1);
    display.setCursor(4 - spotifyScrollOffset, 30);
    display.print(spotify.track);

    // Artist Name
    display.setCursor(4, 46);
    display.setTextColor(SSD1306_WHITE);
    display.print(F("by "));
    display.print(spotify.artist.substring(0, 16));

    // Progress bar simulation
    display.drawRoundRect(4, 58, 120, 4, 2, SSD1306_WHITE);
    uint32_t progressTick = (millis() / 200) % 116;
    display.fillRect(6, 59, (spotify.isPlaying ? progressTick : 30), 2, SSD1306_WHITE);
}

void DisplayManager::renderPetScreen() {
    renderStatusBar();
    uint32_t tick = millis();

    switch (moodEngine.getCurrentMood()) {
        case MOOD_HAPPY:    drawPetHappy(64, 38, tick); break;
        case MOOD_NORMAL:   drawPetNormal(64, 38, tick); break;
        case MOOD_SLEEPY:   drawPetSleepy(64, 38, tick); break;
        case MOOD_LONELY:   drawPetLonely(64, 38, tick); break;
        case MOOD_SAD:      drawPetSad(64, 38, tick); break;
        case MOOD_DIZZY:    drawPetDizzy(64, 38, tick); break;
        case MOOD_THINKING: drawPetThinking(64, 38, tick); break;
        case MOOD_WIN:      drawPetWin(64, 40, tick); break;
        case MOOD_LOSE:     drawPetLose(64, 40, tick); break;
        case MOOD_DRAW:     drawPetDraw(64, 40, tick); break;
        case MOOD_LOVE:     drawPetLove(64, 40, tick); break;
        case MOOD_EXCITED:  drawPetExcited(64, 40, tick); break;
        case MOOD_COOL:     drawPetCool(64, 40, tick); break;
        case MOOD_WINK:     drawPetWink(64, 40, tick); break;
        case MOOD_ANGRY:    drawPetAngry(64, 40, tick); break;
        case MOOD_SURPRISED:drawPetSurprised(64, 40, tick); break;
    }
}

void DisplayManager::drawRabbitHead(int x, int y) {
    // Rabbit ears
    display.drawRoundRect(x - 14, y - 26, 7, 13, 3, SSD1306_WHITE);
    display.drawRoundRect(x + 7, y - 26, 7, 13, 3, SSD1306_WHITE);
    display.fillRect(x - 12, y - 23, 3, 7, SSD1306_WHITE);
    display.fillRect(x + 9, y - 23, 3, 7, SSD1306_WHITE);
    // Head
    display.drawRoundRect(x - 22, y - 14, 44, 28, 8, SSD1306_WHITE);
}

void DisplayManager::drawPetHappy(int x, int y, uint32_t tick) {
    int bounce = ((tick / 200) % 2) ? 1 : -1;
    int cy = y + bounce;

    drawRabbitHead(x, cy);

    // Happy curved eyes ^ ^
    display.drawLine(x - 14, cy - 4, x - 10, cy - 8, SSD1306_WHITE);
    display.drawLine(x - 10, cy - 8, x - 6, cy - 4, SSD1306_WHITE);

    display.drawLine(x + 6, cy - 4, x + 10, cy - 8, SSD1306_WHITE);
    display.drawLine(x + 10, cy - 8, x + 14, cy - 4, SSD1306_WHITE);

    // Open mouth :D
    display.drawCircle(x, cy + 2, 4, SSD1306_WHITE);
    display.drawFastHLine(x - 4, cy + 2, 9, SSD1306_BLACK);

    // Heart icon floating
    display.drawBitmap(x + 24, cy - 12 - ((tick / 150) % 4), ICON_HEART, 8, 6, SSD1306_WHITE);
}

void DisplayManager::drawPetNormal(int x, int y, uint32_t tick) {
    display.drawRoundRect(x - 22, y - 14, 44, 28, 8, SSD1306_WHITE);

    // Blinking animation
    bool blink = ((tick / 100) % 35) == 0;
    if (blink) {
        display.drawFastHLine(x - 14, y - 4, 8, SSD1306_WHITE);
        display.drawFastHLine(x + 6, y - 4, 8, SSD1306_WHITE);
    } else {
        display.fillCircle(x - 10, y - 4, 3, SSD1306_WHITE);
        display.fillCircle(x + 10, y - 4, 3, SSD1306_WHITE);
    }

    // Gentle smile
    display.drawFastHLine(x - 4, y + 4, 8, SSD1306_WHITE);
}

void DisplayManager::drawPetSleepy(int x, int y, uint32_t tick) {
    display.drawRoundRect(x - 22, y - 12, 44, 26, 8, SSD1306_WHITE);

    // Closed sleepy eyes - -
    display.drawFastHLine(x - 14, y - 3, 8, SSD1306_WHITE);
    display.drawFastHLine(x + 6, y - 3, 8, SSD1306_WHITE);

    // Small mouth
    display.drawPixel(x, y + 4, SSD1306_WHITE);

    // Rising Zzz animation
    int step = (tick / 300) % 4;
    display.setTextSize(1);
    if (step >= 1) { display.setCursor(x + 18, y - 8); display.print("z"); }
    if (step >= 2) { display.setCursor(x + 24, y - 16); display.print("Z"); }
    if (step >= 3) { display.setCursor(x + 30, y - 24); display.print("Z"); }
}

void DisplayManager::drawPetLonely(int x, int y, uint32_t tick) {
    // Tiny character sitting in the corner
    int px = 30;
    int py = 46;
    display.drawRoundRect(px - 14, py - 10, 28, 20, 5, SSD1306_WHITE);

    // Droopy looking eyes
    display.drawPixel(px - 6, py - 2, SSD1306_WHITE);
    display.drawPixel(px + 4, py - 2, SSD1306_WHITE);
    display.drawFastHLine(px - 3, py + 4, 5, SSD1306_WHITE);

    // Small rain / wind dashes
    display.setTextSize(1);
    display.setCursor(68, 30);
    display.print("lonely...");
}

void DisplayManager::drawPetSad(int x, int y, uint32_t tick) {
    display.drawRoundRect(x - 22, y - 14, 44, 28, 8, SSD1306_WHITE);

    // Sad eyes
    display.drawCircle(x - 10, y - 4, 3, SSD1306_WHITE);
    display.drawCircle(x + 10, y - 4, 3, SSD1306_WHITE);

    // Inverted mouth (frown)
    display.drawCircle(x, y + 8, 4, SSD1306_WHITE);
    display.fillRect(x - 5, y + 8, 11, 6, SSD1306_BLACK);

    // Tear drop falling
    int tearY = y + ((tick / 150) % 10);
    display.drawPixel(x - 14, tearY, SSD1306_WHITE);
}

void DisplayManager::drawPetDizzy(int x, int y, uint32_t tick) {
    int wobble = ((tick / 80) % 2) ? 2 : -2;
    int cx = x + wobble;

    display.drawRoundRect(cx - 22, y - 14, 44, 28, 8, SSD1306_WHITE);

    // Spiral / cross eyes @ @
    display.drawRect(cx - 13, y - 6, 7, 7, SSD1306_WHITE);
    display.drawPixel(cx - 10, y - 3, SSD1306_WHITE);

    display.drawRect(cx + 6, y - 6, 7, 7, SSD1306_WHITE);
    display.drawPixel(cx + 9, y - 3, SSD1306_WHITE);

    // Wobbly mouth
    display.drawLine(cx - 6, y + 4, cx - 2, y + 2, SSD1306_WHITE);
    display.drawLine(cx - 2, y + 2, cx + 2, y + 6, SSD1306_WHITE);
    display.drawLine(cx + 2, y + 6, cx + 6, y + 4, SSD1306_WHITE);
}

void DisplayManager::drawPetThinking(int x, int y, uint32_t tick) {
    display.drawRoundRect(x - 22, y - 14, 44, 28, 8, SSD1306_WHITE);

    // Puzzled eyes: one open, one squinting
    display.fillCircle(x - 10, y - 4, 3, SSD1306_WHITE);
    display.drawFastHLine(x + 6, y - 4, 7, SSD1306_WHITE);

    // Thought dots
    int step = (tick / 250) % 3;
    display.drawPixel(x + 20, y - 10, SSD1306_WHITE);
    if (step >= 1) display.drawPixel(x + 25, y - 14, SSD1306_WHITE);
    if (step >= 2) display.drawCircle(x + 32, y - 18, 3, SSD1306_WHITE);
}

void DisplayManager::drawPetWin(int x, int y, uint32_t tick) {
    display.drawRoundRect(x - 22, y - 14, 44, 28, 8, SSD1306_WHITE);

    // Star/Celebration eyes
    display.drawLine(x - 12, y - 4, x - 6, y - 4, SSD1306_WHITE);
    display.drawLine(x - 9, y - 7, x - 9, y - 1, SSD1306_WHITE);

    display.drawLine(x + 7, y - 4, x + 13, y - 4, SSD1306_WHITE);
    display.drawLine(x + 10, y - 7, x + 10, y - 1, SSD1306_WHITE);

    // Big happy smile
    display.drawCircle(x, y + 3, 5, SSD1306_WHITE);
    display.drawFastHLine(x - 6, y + 3, 13, SSD1306_BLACK);

    // Victory crown / stars
    display.drawTriangle(x - 8, y - 16, x, y - 22, x + 8, y - 16, SSD1306_WHITE);
}

void DisplayManager::drawPetLose(int x, int y, uint32_t tick) {
    display.drawRoundRect(x - 22, y - 14, 44, 28, 8, SSD1306_WHITE);

    // X eyes
    display.drawLine(x - 12, y - 7, x - 6, y - 1, SSD1306_WHITE);
    display.drawLine(x - 6, y - 7, x - 12, y - 1, SSD1306_WHITE);

    display.drawLine(x + 6, y - 7, x + 12, y - 1, SSD1306_WHITE);
    display.drawLine(x + 12, y - 7, x + 6, y - 1, SSD1306_WHITE);

    // Flat mouth
    display.drawFastHLine(x - 5, y + 5, 10, SSD1306_WHITE);

    // Sweat drop
    display.drawPixel(x + 20, y - 10, SSD1306_WHITE);
    display.drawPixel(x + 20, y - 9, SSD1306_WHITE);
}

void DisplayManager::drawPetDraw(int x, int y, uint32_t tick) {
    drawRabbitHead(x, y);

    // Neutral straight eyes
    display.drawFastHLine(x - 12, y - 4, 6, SSD1306_WHITE);
    display.drawFastHLine(x + 6, y - 4, 6, SSD1306_WHITE);

    // Shrug mouth
    display.drawFastHLine(x - 3, y + 4, 7, SSD1306_WHITE);

    // Shrug arms
    display.drawLine(x - 28, y - 2, x - 23, y + 4, SSD1306_WHITE);
    display.drawLine(x + 23, y + 4, x + 28, y - 2, SSD1306_WHITE);
}

void DisplayManager::drawPetLove(int x, int y, uint32_t tick) {
    int cy = y + (((tick / 240) % 2) ? 1 : 0);
    drawRabbitHead(x, cy);
    display.drawBitmap(x - 14, cy - 7, ICON_HEART, 8, 6, SSD1306_WHITE);
    display.drawBitmap(x + 6, cy - 7, ICON_HEART, 8, 6, SSD1306_WHITE);
    display.drawCircle(x, cy + 3, 3, SSD1306_WHITE);
    display.drawBitmap(x + 25, cy - 12 - ((tick / 160) % 5), ICON_HEART, 8, 6, SSD1306_WHITE);
}

void DisplayManager::drawPetExcited(int x, int y, uint32_t tick) {
    int cy = y + (((tick / 120) % 2) ? -2 : 1);
    drawRabbitHead(x, cy);
    display.drawRect(x - 15, cy - 8, 8, 8, SSD1306_WHITE);
    display.drawRect(x + 7, cy - 8, 8, 8, SSD1306_WHITE);
    display.fillRect(x - 12, cy - 5, 3, 3, SSD1306_WHITE);
    display.fillRect(x + 10, cy - 5, 3, 3, SSD1306_WHITE);
    display.fillRect(x - 5, cy + 3, 10, 5, SSD1306_WHITE);
}

void DisplayManager::drawPetCool(int x, int y, uint32_t tick) {
    drawRabbitHead(x, y);
    display.fillRect(x - 17, y - 8, 13, 6, SSD1306_WHITE);
    display.fillRect(x + 4, y - 8, 13, 6, SSD1306_WHITE);
    display.drawFastHLine(x - 4, y - 6, 8, SSD1306_WHITE);
    display.drawLine(x - 4, y + 5, x + 5, y + 3, SSD1306_WHITE);
}

void DisplayManager::drawPetWink(int x, int y, uint32_t tick) {
    drawRabbitHead(x, y);
    display.fillCircle(x - 10, y - 4, 3, SSD1306_WHITE);
    display.drawFastHLine(x + 6, y - 4, 8, SSD1306_WHITE);
    display.drawCircle(x, y + 3, 3, SSD1306_WHITE);
}

void DisplayManager::drawPetAngry(int x, int y, uint32_t tick) {
    drawRabbitHead(x, y);
    display.drawLine(x - 16, y - 10, x - 6, y - 6, SSD1306_WHITE);
    display.drawLine(x + 16, y - 10, x + 6, y - 6, SSD1306_WHITE);
    display.fillRect(x - 13, y - 4, 5, 4, SSD1306_WHITE);
    display.fillRect(x + 8, y - 4, 5, 4, SSD1306_WHITE);
    display.drawLine(x - 6, y + 5, x + 6, y + 3, SSD1306_WHITE);
}

void DisplayManager::drawPetSurprised(int x, int y, uint32_t tick) {
    drawRabbitHead(x, y);
    display.drawCircle(x - 10, y - 4, 4, SSD1306_WHITE);
    display.drawCircle(x + 10, y - 4, 4, SSD1306_WHITE);
    display.drawCircle(x, y + 5, 3, SSD1306_WHITE);
    display.drawFastVLine(x + 28, y - 11, 6, SSD1306_WHITE);
    display.drawPixel(x + 28, y - 3, SSD1306_WHITE);
}

void DisplayManager::renderCustomAnimScreen() {
    if (!animPlaybackActive) {
        // Fallback: search for first .bin file in LittleFS
        std::vector<String> files = storage.listAnimations();
        if (!files.empty()) {
            playCustomAnimation(files[0]);
        } else {
            // No custom animation on LittleFS
            renderStatusBar();
            display.setTextSize(1);
            display.setCursor(18, 26);
            display.print(F("No Custom GIF"));
            display.setCursor(12, 40);
            display.print(F("Send via App Studio"));
            return;
        }
    }

    if (millis() >= nextFrameTime) {
        if (storage.readFrame(currentAnimFrame, animFrameBuffer)) {
            display.clearDisplay();
            display.drawBitmap(0, 0, animFrameBuffer, SCREEN_WIDTH, SCREEN_HEIGHT, SSD1306_WHITE);
            display.display();

            currentAnimFrame++;
            if (currentAnimFrame >= animHeader.frameCount) {
                currentAnimFrame = 0; // Loop animation
            }

            uint32_t delayMs = (animHeader.fps > 0) ? (1000 / animHeader.fps) : 100;
            nextFrameTime = millis() + delayMs;
        } else {
            animPlaybackActive = false;
        }
    }
}

void DisplayManager::renderNudgeModal() {
    display.fillRoundRect(8, 6, 112, 52, 6, SSD1306_BLACK);
    display.drawRoundRect(8, 6, 112, 52, 6, SSD1306_WHITE);

    display.drawBitmap(14, 12, ICON_HEART, 8, 6, SSD1306_WHITE);
    display.setTextSize(1);
    display.setCursor(26, 12);
    display.print(F("FRIEND NUDGE!"));

    display.drawFastHLine(14, 22, 100, SSD1306_WHITE);

    display.setTextWrap(true);
    display.setCursor(14, 26);
    display.print(nudgeMessage);
    display.setTextWrap(false);
}

void DisplayManager::renderMagic8Modal() {
    display.fillRoundRect(8, 6, 112, 52, 6, SSD1306_BLACK);
    display.drawRoundRect(8, 6, 112, 52, 6, SSD1306_WHITE);

    display.setTextSize(1);
    display.setCursor(14, 12);
    display.print(F("MAGIC 8-BALL:"));

    display.drawFastHLine(14, 22, 100, SSD1306_WHITE);

    display.setTextSize(1);
    display.setTextWrap(true);
    display.setCursor(14, 28);
    display.print(magic8Answer);
    display.setTextWrap(false);
}

void DisplayManager::update() {
    if (!screenOn) {
        return;
    }

    // Check modal expirations
    if (nudgeModalActive && millis() > nudgeExpiry) {
        nudgeModalActive = false;
    }
    if (magic8ModalActive && millis() > magic8Expiry) {
        magic8ModalActive = false;
    }

    if (currentScreen == SCREEN_CUSTOM_ANIM && !nudgeModalActive && !magic8ModalActive) {
        renderCustomAnimScreen();
        return; // Custom animation handles its own display.display() timing
    }

    display.clearDisplay();

    switch (currentScreen) {
        case SCREEN_CLOCK:   renderClockScreen(); break;
        case SCREEN_WEATHER: renderWeatherScreen(); break;
        case SCREEN_SPOTIFY: renderSpotifyScreen(); break;
        case SCREEN_PET:     renderPetScreen(); break;
        default:             renderClockScreen(); break;
    }

    // Overlay active modal on top if present
    if (nudgeModalActive) {
        renderNudgeModal();
    } else if (magic8ModalActive) {
        renderMagic8Modal();
    }

    display.display();
}
