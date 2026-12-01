#pragma once

#include "config.h"
#include <BLEDevice.h>
#include <BLEServer.h>
#include <BLEUtils.h>
#include <BLE2902.h>
#include "storage_manager.h"

class BleManager : public BLEServerCallbacks, public BLECharacteristicCallbacks {
public:
    void init();
    void update();
    void sendStatus(const String& status);
    void notifyShake();
    void notifyUploadStatus(bool success);
    bool isConnected() const { return deviceConnected; }
    void handleCommand(const String& cmd);
    void handleSerialLine(const String& line);

    // BLEServerCallbacks overrides
    void onConnect(BLEServer* pServer) override;
    void onDisconnect(BLEServer* pServer) override;

    // BLECharacteristicCallbacks overrides
    void onWrite(BLECharacteristic* pCharacteristic) override;

private:
    BLEServer* pServer = nullptr;
    BLECharacteristic* pCmdChar = nullptr;
    BLECharacteristic* pDataChar = nullptr;
    BLECharacteristic* pStatusChar = nullptr;

    bool deviceConnected = false;
    bool oldDeviceConnected = false;
    uint32_t lastStatusNotify = 0;

    void handleDataChunk(const uint8_t* data, size_t length);
};

extern BleManager bleManager;
