#include "storage_manager.h"

StorageManager storage;

bool StorageManager::init() {
    if (!LittleFS.begin(true, "/littlefs", 10, "littlefs")) {
        Serial.println("[STORAGE] LittleFS mount failed, formatted.");
        return false;
    }
    Serial.printf("[STORAGE] LittleFS Mounted: %u / %u bytes used\n", 
                  LittleFS.usedBytes(), LittleFS.totalBytes());
    return true;
}

size_t StorageManager::getTotalBytes() {
    return LittleFS.totalBytes();
}

size_t StorageManager::getUsedBytes() {
    return LittleFS.usedBytes();
}

size_t StorageManager::getFreeBytes() {
    size_t total = LittleFS.totalBytes();
    size_t used = LittleFS.usedBytes();
    return (total > used) ? (total - used) : 0;
}

bool StorageManager::startAnimationUpload(const String& filename, size_t totalBytes) {
    abortAnimationUpload();

    String path = filename;
    if (!path.startsWith("/")) {
        path = "/" + path;
    }

    // Check free space
    if (getFreeBytes() < totalBytes) {
        Serial.printf("[STORAGE] Insufficient space for %s (needs %u, free %u)\n", 
                      path.c_str(), totalBytes, getFreeBytes());
        return false;
    }

    currentUploadFile = LittleFS.open(path, FILE_WRITE);
    if (!currentUploadFile) {
        Serial.printf("[STORAGE] Failed to open %s for writing\n", path.c_str());
        return false;
    }

    currentUploadName = path;
    expectedUploadSize = totalBytes;
    bytesWrittenSoFar = 0;
    uploadActive = true;
    Serial.printf("[STORAGE] Upload started: %s (%u bytes)\n", path.c_str(), totalBytes);
    return true;
}

bool StorageManager::appendChunk(const uint8_t* data, size_t len) {
    if (!uploadActive || !currentUploadFile) {
        return false;
    }

    size_t written = currentUploadFile.write(data, len);
    bytesWrittenSoFar += written;

    if (written != len) {
        Serial.printf("[STORAGE] Write mismatch: expected %u, wrote %u\n", len, written);
        return false;
    }

    return true;
}

bool StorageManager::finishAnimationUpload() {
    if (!uploadActive || !currentUploadFile) {
        return false;
    }

    currentUploadFile.flush();
    currentUploadFile.close();
    uploadActive = false;

    Serial.printf("[STORAGE] Upload finished: %s (%u / %u bytes)\n", 
                  currentUploadName.c_str(), bytesWrittenSoFar, expectedUploadSize);

    bool success = (bytesWrittenSoFar == expectedUploadSize) || (expectedUploadSize == 0);
    return success;
}

void StorageManager::abortAnimationUpload() {
    if (uploadActive) {
        if (currentUploadFile) {
            currentUploadFile.close();
            LittleFS.remove(currentUploadName);
        }
        uploadActive = false;
        bytesWrittenSoFar = 0;
        expectedUploadSize = 0;
        currentUploadName = "";
        Serial.println("[STORAGE] Upload aborted and partial file removed.");
    }
}

bool StorageManager::openAnimation(const String& filename, AnimHeader& header) {
    closeAnimation();

    String path = filename;
    if (!path.startsWith("/")) {
        path = "/" + path;
    }

    if (!LittleFS.exists(path)) {
        Serial.printf("[STORAGE] Animation file not found: %s\n", path.c_str());
        return false;
    }

    currentPlaybackFile = LittleFS.open(path, FILE_READ);
    if (!currentPlaybackFile) {
        Serial.printf("[STORAGE] Failed to open animation: %s\n", path.c_str());
        return false;
    }

    if (currentPlaybackFile.size() < 4) {
        Serial.println("[STORAGE] File too small for header");
        currentPlaybackFile.close();
        return false;
    }

    currentPlaybackFile.read((uint8_t*)&currentPlaybackHeader, sizeof(AnimHeader));
    header = currentPlaybackHeader;

    // Sanity checks
    if (header.width != 128 || header.height != 64 || header.frameCount == 0) {
        Serial.printf("[STORAGE] Invalid header: frames=%d fps=%d %dx%d\n",
                      header.frameCount, header.fps, header.width, header.height);
        currentPlaybackFile.close();
        return false;
    }

    return true;
}

bool StorageManager::readFrame(uint8_t frameIndex, uint8_t* outBuffer) {
    if (!currentPlaybackFile || frameIndex >= currentPlaybackHeader.frameCount) {
        return false;
    }

    size_t offset = 4 + (size_t)frameIndex * FRAME_BUFFER_SIZE;
    if (!currentPlaybackFile.seek(offset)) {
        return false;
    }

    size_t readBytes = currentPlaybackFile.read(outBuffer, FRAME_BUFFER_SIZE);
    return (readBytes == FRAME_BUFFER_SIZE);
}

void StorageManager::closeAnimation() {
    if (currentPlaybackFile) {
        currentPlaybackFile.close();
    }
    currentPlaybackHeader = {0, 0, 0, 0};
}

std::vector<String> StorageManager::listAnimations() {
    std::vector<String> files;
    File root = LittleFS.open("/");
    if (!root || !root.isDirectory()) {
        return files;
    }

    File file = root.openNextFile();
    while (file) {
        String name = file.name();
        if (name.endsWith(".bin")) {
            files.push_back(name);
        }
        file = root.openNextFile();
    }
    return files;
}

bool StorageManager::deleteAnimation(const String& filename) {
    String path = filename;
    if (!path.startsWith("/")) {
        path = "/" + path;
    }
    return LittleFS.remove(path);
}

bool StorageManager::hasAnimation(const String& filename) {
    String path = filename;
    if (!path.startsWith("/")) {
        path = "/" + path;
    }
    return LittleFS.exists(path);
}
