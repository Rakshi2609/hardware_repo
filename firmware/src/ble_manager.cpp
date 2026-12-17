#include "ble_manager.h"
#include "display_manager.h"
#include "mood_engine.h"
#include "haptics.h"
#include <esp_bt.h>

BleManager bleManager;

// Extern triggers from main and input handler
extern void resetInactivityTimer();
extern void enterDeepSleep();
extern void setAutoDemoEnabled(bool enabled);
extern void setAutoCycleIntervalMs(uint32_t intervalMs);

static bool hexNibble(char c, uint8_t& out) {
    if (c >= '0' && c <= '9') { out = c - '0'; return true; }
    if (c >= 'a' && c <= 'f') { out = 10 + (c - 'a'); return true; }
    if (c >= 'A' && c <= 'F') { out = 10 + (c - 'A'); return true; }
    return false;
}

void BleManager::init() {
    BLEDevice::init(BLE_DEVICE_NAME);

    // Set BLE TX power (max in bench test mode, low/medium on battery keychain)
#ifdef TEST_OLED_ONLY
    esp_ble_tx_power_set(ESP_BLE_PWR_TYPE_DEFAULT, ESP_PWR_LVL_P9);
#else
    esp_ble_tx_power_set(ESP_BLE_PWR_TYPE_DEFAULT, ESP_PWR_LVL_N0);
#endif

    pServer = BLEDevice::createServer();
    pServer->setCallbacks(this);

    BLEService* pService = pServer->createService(SERVICE_UUID);

    // Command Characteristic (Write)
    pCmdChar = pService->createCharacteristic(
        CMD_CHAR_UUID,
        BLECharacteristic::PROPERTY_WRITE | BLECharacteristic::PROPERTY_WRITE_NR
    );
    pCmdChar->setCallbacks(this);

    // Data Characteristic (Write Without Response for binary chunk streaming)
    pDataChar = pService->createCharacteristic(
        DATA_CHAR_UUID,
        BLECharacteristic::PROPERTY_WRITE | BLECharacteristic::PROPERTY_WRITE_NR
    );
    pDataChar->setCallbacks(this);

    // Status Characteristic (Notify + Read)
    pStatusChar = pService->createCharacteristic(
        STATUS_CHAR_UUID,
        BLECharacteristic::PROPERTY_NOTIFY | BLECharacteristic::PROPERTY_READ
    );
    pStatusChar->addDescriptor(new BLE2902());

    pService->start();

    // Setup Advertising
    BLEAdvertising* pAdvertising = BLEDevice::getAdvertising();
    pAdvertising->addServiceUUID(SERVICE_UUID);
    pAdvertising->setScanResponse(true);
    pAdvertising->setMinPreferred(0x06); // Functions that help with iPhone connections issue
    pAdvertising->setMinPreferred(0x12);
    BLEDevice::startAdvertising();

    Serial.println(F("[BLE] GATT Server Initialized & Advertising."));
}

void BleManager::onConnect(BLEServer* pServer) {
    deviceConnected = true;
    displayManager.setBleConnected(true);
    haptics.trigger(HAPTIC_CLICK);
    resetInactivityTimer();
    Serial.println(F("[BLE] Client Connected."));
}

void BleManager::onDisconnect(BLEServer* pServer) {
    deviceConnected = false;
    displayManager.setBleConnected(false);
    storage.abortAnimationUpload();
    Serial.println(F("[BLE] Client Disconnected. Restarting Advertising..."));
    pServer->startAdvertising();
}

void BleManager::onWrite(BLECharacteristic* pCharacteristic) {
    resetInactivityTimer();

    if (pCharacteristic == pCmdChar) {
        String rxValue = pCharacteristic->getValue().c_str();
        if (rxValue.length() > 0) {
            if (!rxValue.startsWith("TIME:") && !rxValue.startsWith("AUTO:") && !rxValue.startsWith("CYCLE:")) {
                setAutoDemoEnabled(false);
            }
            handleCommand(rxValue);
        }
    } else if (pCharacteristic == pDataChar) {
        // Raw byte streaming for animation files
        uint8_t* rawData = pCharacteristic->getData();
        size_t len = pCharacteristic->getLength();
        if (rawData && len > 0) {
            handleDataChunk(rawData, len);
        }
    }
}

void BleManager::handleCommand(const String& cmd) {
    Serial.printf("[BLE CMD] %s\n", cmd.c_str());

    if (cmd.startsWith("TIME:")) {
        int pipeIdx = cmd.indexOf('|', 5);
        if (pipeIdx > 0) {
            uint32_t ts = cmd.substring(5, pipeIdx).toInt();
            int32_t tzOffset = cmd.substring(pipeIdx + 1).toInt();
            if (ts > 0) {
                displayManager.setTime(ts, tzOffset);
            }
        } else {
            uint32_t ts = cmd.substring(5).toInt();
            if (ts > 0) {
                displayManager.setTime(ts);
            }
        }
    } else if (cmd.startsWith("WEATH:")) {
        // Format: WEATH:<temp>|<condition>
        int pipeIdx = cmd.indexOf('|', 6);
        if (pipeIdx > 0) {
            int temp = cmd.substring(6, pipeIdx).toInt();
            String cond = cmd.substring(pipeIdx + 1);
            displayManager.setWeather(temp, cond);
            displayManager.setScreen(SCREEN_WEATHER);
        }
    } else if (cmd.startsWith("SPOT:")) {
        // Format: SPOT:<track>|<artist>|<PLAY|PAUSE>
        int pipe1 = cmd.indexOf('|', 5);
        if (pipe1 > 0) {
            int pipe2 = cmd.indexOf('|', pipe1 + 1);
            if (pipe2 > 0) {
                String track = cmd.substring(5, pipe1);
                String artist = cmd.substring(pipe1 + 1, pipe2);
                String state = cmd.substring(pipe2 + 1);
                bool isPlaying = (state == "PLAY");
                displayManager.setSpotify(track, artist, isPlaying);
                displayManager.setScreen(SCREEN_SPOTIFY);
            }
        }
    } else if (cmd.startsWith("REACT:")) {
        // Format: REACT:<THINK|WIN|LOSE|DRAW|NORMAL>
        String reaction = cmd.substring(6);
        if (reaction == "NORMAL") {
            moodEngine.setMood(MOOD_NORMAL, 0);
        } else {
            moodEngine.triggerReaction(reaction);
        }
        displayManager.setScreen(SCREEN_PET);
    } else if (cmd.startsWith("MOOD:")) {
        String m = cmd.substring(5);
        if (m == "HAPPY") moodEngine.setMood(MOOD_HAPPY, 0);
        else if (m == "SAD") moodEngine.setMood(MOOD_SAD, 0);
        else if (m == "LONELY") moodEngine.setMood(MOOD_LONELY, 0);
        else if (m == "SLEEPY") moodEngine.setMood(MOOD_SLEEPY, 0);
        else if (m == "DIZZY") moodEngine.setMood(MOOD_DIZZY, 4000);
        else if (m == "THINKING") moodEngine.setMood(MOOD_THINKING, 3500);
        else if (m == "WIN") moodEngine.setMood(MOOD_WIN, 4500);
        else if (m == "LOSE") moodEngine.setMood(MOOD_LOSE, 4500);
        else if (m == "DRAW") moodEngine.setMood(MOOD_DRAW, 3500);
        else if (m == "LOVE") moodEngine.setMood(MOOD_LOVE, 0);
        else if (m == "EXCITED") moodEngine.setMood(MOOD_EXCITED, 0);
        else if (m == "COOL") moodEngine.setMood(MOOD_COOL, 0);
        else if (m == "WINK") moodEngine.setMood(MOOD_WINK, 0);
        else if (m == "ANGRY") moodEngine.setMood(MOOD_ANGRY, 0);
        else if (m == "SURPRISED") moodEngine.setMood(MOOD_SURPRISED, 0);
        else moodEngine.setMood(MOOD_NORMAL, 0);
        displayManager.setScreen(SCREEN_PET);
    } else if (cmd.startsWith("SCREEN:")) {
        String s = cmd.substring(7);
        if (s == "CLOCK") displayManager.setScreen(SCREEN_CLOCK);
        else if (s == "WEATHER") displayManager.setScreen(SCREEN_WEATHER);
        else if (s == "SPOTIFY") displayManager.setScreen(SCREEN_SPOTIFY);
        else if (s == "PET") displayManager.setScreen(SCREEN_PET);
        else if (s == "ANIM" || s == "CUSTOM") displayManager.setScreen(SCREEN_CUSTOM_ANIM);
    } else if (cmd.startsWith("AUTO:")) {
        String en = cmd.substring(5);
        setAutoDemoEnabled(en == "ON" || en == "1");
    } else if (cmd.startsWith("CYCLE:")) {
        uint32_t ms = cmd.substring(6).toInt();
        setAutoCycleIntervalMs(ms);
    } else if (cmd.startsWith("SIM:")) {
        String act = cmd.substring(4);
        if (act == "TAP") {
            haptics.trigger(HAPTIC_CLICK);
            displayManager.nextScreen();
        } else if (act == "PET") {
            moodEngine.pet();
            displayManager.setScreen(SCREEN_PET);
        } else if (act == "SHAKE") {
            notifyShake();
            if (displayManager.getScreen() == SCREEN_PET) {
                moodEngine.shake();
            } else {
                displayManager.showMagic8Ball("SIGNS POINT YES");
                moodEngine.shake();
            }
        } else if (act == "WAKE") {
            displayManager.turnOn();
        } else if (act == "SLEEP") {
            enterDeepSleep();
        }
    } else if (cmd == "CMD:RESET" || cmd == "CMD:REBOOT") {
        Serial.println(F("[SYSTEM] Reset requested via command. Rebooting..."));
        displayManager.showNudge("REBOOTING...");
        displayManager.update();
        delay(400);
        ESP.restart();
    } else if (cmd == "CMD:BLERESET") {
        Serial.println(F("[BLE] Restarting BLE advertising..."));
        BLEDevice::startAdvertising();
        displayManager.showNudge("BLE RESET OK");
    } else if (cmd.startsWith("NUDGE:")) {
        // Format: NUDGE:<message>
        String msg = cmd.substring(6);
        haptics.trigger(HAPTIC_NUDGE);
        displayManager.showNudge(msg);
    } else if (cmd.startsWith("PLAY:")) {
        // Format: PLAY:<filename.bin>
        String filename = cmd.substring(5);
        displayManager.playCustomAnimation(filename);
    }
}

void BleManager::handleSerialLine(const String& line) {
    if (line.startsWith("BINSTART:")) {
        int pipeIdx = line.indexOf('|', 9);
        if (pipeIdx > 0) {
            String filename = line.substring(9, pipeIdx);
            size_t totalSize = line.substring(pipeIdx + 1).toInt();
            bool ok = storage.startAnimationUpload(filename, totalSize);
            Serial.println(ok ? "[USB DATA] START OK" : "[USB DATA] START FAIL");
        }
        return;
    }
    if (line.startsWith("BINHEX:")) {
        String hex = line.substring(7);
        size_t len = hex.length();
        uint8_t buf[256];
        size_t count = 0;
        for (size_t i = 0; i + 1 < len && count < sizeof(buf); i += 2) {
            uint8_t hi = 0, lo = 0;
            if (hexNibble(hex[i], hi) && hexNibble(hex[i + 1], lo)) {
                buf[count++] = (hi << 4) | lo;
            }
        }
        if (count > 0 && storage.isUploading()) {
            storage.appendChunk(buf, count);
        }
        return;
    }
    if (line == "BINEND") {
        bool ok = storage.finishAnimationUpload();
        Serial.println(ok ? "[USB DATA] UPLOAD:OK" : "[USB DATA] UPLOAD:FAIL");
        return;
    }

    // Standard command string
    handleCommand(line);
}

void BleManager::handleDataChunk(const uint8_t* data, size_t length) {
    // Check if packet is control text: START:<name>|<size> or END
    if (length >= 6 && data[0] == 'S' && data[1] == 'T' && data[2] == 'A' && data[3] == 'R' && data[4] == 'T' && data[5] == ':') {
        String ctrl = String((const char*)data, length);
        int pipeIdx = ctrl.indexOf('|', 6);
        if (pipeIdx > 0) {
            String filename = ctrl.substring(6, pipeIdx);
            size_t totalSize = ctrl.substring(pipeIdx + 1).toInt();
            storage.startAnimationUpload(filename, totalSize);
            Serial.printf("[BLE DATA] Start upload: %s (%u bytes)\n", filename.c_str(), totalSize);
        }
        return;
    }

    if (length == 3 && data[0] == 'E' && data[1] == 'N' && data[2] == 'D') {
        bool ok = storage.finishAnimationUpload();
        notifyUploadStatus(ok);
        if (ok) {
            haptics.trigger(HAPTIC_DOUBLE_CLICK);
        }
        return;
    }

    // Binary payload chunk
    if (storage.isUploading()) {
        storage.appendChunk(data, length);
    }
}

void BleManager::sendStatus(const String& status) {
    if (deviceConnected && pStatusChar) {
        pStatusChar->setValue(status.c_str());
        pStatusChar->notify();
    }
}

void BleManager::notifyShake() {
    sendStatus("EVT:SHAKE");
}

void BleManager::notifyUploadStatus(bool success) {
    sendStatus(success ? "UPLOAD:OK" : "UPLOAD:FAIL");
}

void BleManager::update() {
    // Notify status periodically (every 5 seconds when connected)
    if (deviceConnected) {
        if (millis() - lastStatusNotify > 5000) {
            lastStatusNotify = millis();
            String status = "BAT:" + String(moodEngine.getBatteryPercentage()) +
                            "|MOOD:" + moodEngine.getMoodString();
            sendStatus(status);
        }
    }
}
