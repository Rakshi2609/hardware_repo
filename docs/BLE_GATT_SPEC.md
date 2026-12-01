# Smart Buddy Keychain — BLE GATT Protocol Specification

This specification documents the Bluetooth Low Energy (BLE 5.0) GATT Server profile implemented on the **ESP32-C3 SuperMini** firmware and consumed by the **Flutter Companion App**.

---

## 1. GATT Profile Overview

| Attribute | UUID | Type | Properties | Description |
| :--- | :--- | :--- | :--- | :--- |
| **Primary Service** | `19B10000-E8F2-537E-4F6C-D104768A1214` | Service | — | Smart Buddy Keychain Core Service |
| **CMD_CHAR** | `19B10001-E8F2-537E-4F6C-D104768A1214` | Char | Write, Write Without Response | Text command channel for clock, weather, music, reactions |
| **DATA_CHAR** | `19B10002-E8F2-537E-4F6C-D104768A1214` | Char | Write, Write Without Response | High-speed binary chunk streaming channel into LittleFS |
| **STATUS_CHAR** | `19B10003-E8F2-537E-4F6C-D104768A1214` | Char | Notify, Read | Real-time battery, mood state, shake events, and upload ACK |

---

## 2. Command Channel (`CMD_CHAR`) Specification

Commands are UTF-8 delimited strings sent from Flutter to the Keychain:

### 2.1 Time Synchronization (`TIME`)
- **Format:** `TIME:<unix_timestamp_seconds>`
- **Example:** `TIME:1774000120`
- **Behavior:** Updates internal RTC software epoch. The OLED Clock screen immediately reflects the synchronized time.

### 2.2 Weather Update (`WEATH`)
- **Format:** `WEATH:<temperature_int>|<condition_string>`
- **Example:** `WEATH:24|Sunny`
- **Example:** `WEATH:16|Rainy`
- **Behavior:** Updates temperature value and renders appropriate weather icon (Sun, Rain, Clouds) on `SCREEN_WEATHER`.

### 2.3 Spotify Now Playing Bridge (`SPOT`)
- **Format:** `SPOT:<track_title>|<artist_name>|<PLAY|PAUSE>`
- **Example:** `SPOT:Blinding Lights|The Weeknd|PLAY`
- **Example:** `SPOT:Levitating|Dua Lipa|PAUSE`
- **Behavior:** Updates track metadata on `SCREEN_SPOTIFY`. Track titles longer than screen width smoothly scroll in a marquee animation.

### 2.4 Arcade & Game Reactions (`REACT`)
- **Format:** `REACT:<REACTION_ID>`
- **Valid IDs:**
  - `REACT:THINK` — Triggers thinking face animation + soft tap haptic.
  - `REACT:WIN` — Triggers celebratory animation + ascending chirp haptic.
  - `REACT:LOSE` — Triggers sad / dizzy face + descending sigh haptic.
  - `REACT:DRAW` — Triggers shrug face + double tap haptic.

### 2.5 Secret Friend Note (`NUDGE`)
- **Format:** `NUDGE:<short_message>`
- **Example:** `NUDGE:Drink water! 💧`
- **Behavior:** Fires a distinct double-pulse haptic (`HAPTIC_NUDGE`) and pops up a modal notification with a heart icon for 6 seconds.

### 2.6 Animation Playback (`PLAY`)
- **Format:** `PLAY:<filename.bin>`
- **Example:** `PLAY:cat_dance.bin`
- **Behavior:** Opens the specified file from LittleFS and starts looping frame playback on `SCREEN_CUSTOM_ANIM`.

---

## 3. Binary Animation Stream (`DATA_CHAR`) Protocol

High-throughput transfers bypass text overhead using direct binary streaming:

```mermaid
sequenceDiagram
    participant App as Flutter Companion App
    participant ESP as ESP32-C3 SuperMini (LittleFS)

    App->>ESP: Request MTU 512
    ESP-->>App: MTU Negotiated (typically 512 bytes)

    Note over App,ESP: Step 1: Start Header
    App->>ESP: DATA_CHAR Write "START:cat_dance.bin|12292"
    ESP->>ESP: LittleFS.open("/cat_dance.bin", FILE_WRITE)

    Note over App,ESP: Step 2: Binary Chunks Streaming
    loop Every 240–512 byte chunk
        App->>ESP: DATA_CHAR (Write No Response) [raw binary chunk]
        ESP->>ESP: LittleFS.write(chunk)
    end

    Note over App,ESP: Step 3: End & Verification
    App->>ESP: DATA_CHAR Write "END"
    ESP->>ESP: LittleFS.flush() & close()
    ESP-->>App: STATUS_CHAR Notify "UPLOAD:OK"
    ESP->>ESP: Haptic Double Click Feedback
```

---

## 4. Status Notification (`STATUS_CHAR`) Format

The Keychain periodically notifies the app (every 5 seconds) or instantaneously upon events:

1. **Periodic Status:**
   - `BAT:<percentage>|MOOD:<HAPPY|SAD|LONELY|SLEEPY|NORMAL|DIZZY|THINKING|WIN|LOSE|DRAW>`
   - Example: `BAT:88|MOOD:HAPPY`
2. **Instant Shake Event:**
   - `EVT:SHAKE`
   - Triggered when the physical SW-520D switch detects >= 4 contacts within 500ms.
3. **Upload Acknowledgments:**
   - `UPLOAD:OK` — File successfully stored and verified in LittleFS.
   - `UPLOAD:FAIL` — Incomplete transmission or storage write failure.
