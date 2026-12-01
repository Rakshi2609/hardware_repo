#include "ble_manager.h"
#include "display_manager.h"
#include "mood_engine.h"
#include "haptics.h"
#include <esp_bt.h>

BleManager bleManager;

// Extern trigger to reset sleep timer in main
extern void resetInactivityTimer();

void BleManager::init() {
    BLEDevice::init(BLE_DEVICE_NAME);

    // Set BLE TX power to low/medium to save battery & eliminate heat
    esp_ble_tx_power_set(ESP_BLE_PWR_TYPE_DEFAULT, ESP_PWR_LVL_N0);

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
        uint32_t ts = cmd.substring(5).toInt();
        if (ts > 0) {
            displayManager.setTime(ts);
        }
    } else if (cmd.startsWith("WEATH:")) {
        // Format: WEATH:<temp>|<condition>
        int pipeIdx = cmd.indexOf('|', 6);
        if (pipeIdx > 0) {
            int temp = cmd.substring(6, pipeIdx).toInt();
            String cond = cmd.substring(pipeIdx + 1);
            displayManager.setWeather(temp, cond);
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
            }
        }
    } else if (cmd.startsWith("REACT:")) {
        // Format: REACT:<THINK|WIN|LOSE|DRAW>
        String reaction = cmd.substring(6);
        moodEngine.triggerReaction(reaction);
        displayManager.setScreen(SCREEN_PET);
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
