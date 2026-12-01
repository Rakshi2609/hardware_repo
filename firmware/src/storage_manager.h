#pragma once

#include "config.h"
#include <LittleFS.h>
#include <vector>

struct AnimHeader {
    uint8_t frameCount;
    uint8_t fps;
    uint8_t width;
    uint8_t height;
};

class StorageManager {
public:
    bool init();
    size_t getTotalBytes();
    size_t getUsedBytes();
    size_t getFreeBytes();

    // Stream write operations (via BLE DATA_CHAR)
    bool startAnimationUpload(const String& filename, size_t totalBytes);
    bool appendChunk(const uint8_t* data, size_t len);
    bool finishAnimationUpload();
    void abortAnimationUpload();
    bool isUploading() const { return uploadActive; }
    size_t getUploadProgress() const { return bytesWrittenSoFar; }
    size_t getUploadTotal() const { return expectedUploadSize; }

    // Playback operations
    bool openAnimation(const String& filename, AnimHeader& header);
    bool readFrame(uint8_t frameIndex, uint8_t* outBuffer);
    void closeAnimation();

    // File inventory
    std::vector<String> listAnimations();
    bool deleteAnimation(const String& filename);
    bool hasAnimation(const String& filename);

private:
    bool uploadActive = false;
    File currentUploadFile;
    String currentUploadName;
    size_t expectedUploadSize = 0;
    size_t bytesWrittenSoFar = 0;

    File currentPlaybackFile;
    AnimHeader currentPlaybackHeader = {0, 0, 0, 0};
};

extern StorageManager storage;
