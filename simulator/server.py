#!/usr/bin/env python3
"""
Smart Buddy Keychain — Web Simulator & Hardware Bridge Server
Serves static web UI and exposes a thread-safe USB Serial bridge (/dev/ttyACM0)
so any browser (including Firefox) can control the real ESP32 + OLED display,
alongside native Web Bluetooth (BLE GATT) support in Chromium browsers.
"""

import utils.session
import base64
import json
import os
import threading
import time
from collections import deque
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

import serial

PORT = int(os.environ.get("SIM_PORT", "8085"))
SERIAL_PORT = os.environ.get("ESP_PORT", "/dev/ttyACM0")
BAUD_RATE = 115200
SIM_DIR = os.path.dirname(os.path.abspath(__file__))


class SerialBridge:
    def __init__(self, port: str, baud: int):
        self.port = port
        self.baud = baud
        self.ser = None
        self.lock = threading.Lock()
        self.logs = deque(maxlen=200)
        self.running = True
        self.connect()
        self.reader_thread = threading.Thread(target=self._read_loop, daemon=True)
        self.reader_thread.start()

    def connect(self) -> bool:
        with self.lock:
            if self.ser and self.ser.is_open:
                return True
            try:
                ser = serial.Serial()
                ser.port = self.port
                ser.baudrate = self.baud
                ser.timeout = 0.2
                # Prevent auto-reset on connect when possible
                ser.dtr = False
                ser.rts = False
                ser.open()
                self.ser = ser
                self._append_log(f"[USB BRIDGE] Connected to {self.port} @ {self.baud}")
                threading.Thread(target=self._auto_sync_time, daemon=True).start()
                return True
            except Exception as exc:
                self.ser = None
                self._append_log(f"[USB BRIDGE] Offline ({exc})")
                return False

    def _auto_sync_time(self):
        time.sleep(2.0)
        if self.is_connected():
            now_utc = int(time.time())
            tz_offset = int(time.localtime().tm_gmtoff)
            self.send_line(f"TIME:{now_utc}|{tz_offset}")

    def disconnect(self):
        with self.lock:
            if self.ser:
                try:
                    self.ser.close()
                except Exception:
                    pass
                self.ser = None

    def is_connected(self) -> bool:
        return bool(self.ser and self.ser.is_open)

    def _append_log(self, line: str):
        ts = time.strftime("%H:%M:%S")
        self.logs.append(f"[{ts}] {line}")

    def _read_loop(self):
        while self.running:
            ser = self.ser
            if not ser or not ser.is_open:
                time.sleep(0.5)
                continue
            try:
                raw = ser.readline()
                if raw:
                    text = raw.decode("utf-8", errors="replace").strip()
                    if text:
                        self._append_log(text)
            except Exception:
                self.disconnect()
                time.sleep(1.0)

    def send_line(self, cmd: str) -> bool:
        if not self.is_connected() and not self.connect():
            return False
        with self.lock:
            try:
                payload = (cmd.strip() + "\n").encode("utf-8")
                self.ser.write(payload)
                self.ser.flush()
                return True
            except Exception as exc:
                self._append_log(f"[USB BRIDGE ERR] {exc}")
                self.disconnect()
                return False

    def upload_binary(self, filename: str, raw_bytes: bytes) -> bool:
        if not self.is_connected() and not self.connect():
            return False
        with self.lock:
            try:
                start_line = f"BINSTART:{filename}|{len(raw_bytes)}\n".encode("utf-8")
                self.ser.write(start_line)
                self.ser.flush()
                time.sleep(0.25)

                chunk_size = 64
                for idx, offset in enumerate(range(0, len(raw_bytes), chunk_size)):
                    chunk = raw_bytes[offset : offset + chunk_size]
                    line = f"BINHEX:{chunk.hex()}\n".encode("utf-8")
                    self.ser.write(line)
                    self.ser.flush()
                    # Extra yield every 4KB LittleFS sector boundary
                    time.sleep(0.08 if (idx % 32 == 31) else 0.035)

                time.sleep(0.05)
                self.ser.write(b"BINEND\n")
                self.ser.flush()
                time.sleep(0.08)
                self.ser.write(f"PLAY:{filename}\n".encode("utf-8"))
                self.ser.flush()
                return True
            except Exception as exc:
                self._append_log(f"[USB UPLOAD ERR] {exc}")
                self.disconnect()
                return False


BRIDGE = SerialBridge(SERIAL_PORT, BAUD_RATE)


class SimulatorHandler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=SIM_DIR, **kwargs)

    def log_message(self, format, *args):
        # Suppress noisy static asset access logs
        pass

    def _send_json(self, code: int, payload: dict):
        body = json.dumps(payload).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def _read_json(self) -> dict:
        length = int(self.headers.get("Content-Length", "0"))
        if length <= 0:
            return {}
        raw = self.rfile.read(length)
        return json.loads(raw.decode("utf-8"))

    def do_GET(self):
        if self.path == "/api/status":
            self._send_json(
                200,
                {
                    "usbConnected": BRIDGE.is_connected(),
                    "port": SERIAL_PORT,
                    "logs": list(BRIDGE.logs)[-40:],
                },
            )
            return
        super().do_GET()

    def do_POST(self):
        try:
            data = self._read_json()
        except Exception as exc:
            self._send_json(400, {"ok": False, "error": str(exc)})
            return

        if self.path == "/api/cmd":
            cmd = str(data.get("cmd", "")).strip()
            if not cmd:
                self._send_json(400, {"ok": False, "error": "Missing cmd"})
                return
            ok = BRIDGE.send_line(cmd)
            self._send_json(200 if ok else 503, {"ok": ok, "cmd": cmd})
            return

        if self.path == "/api/reconnect":
            BRIDGE.disconnect()
            ok = BRIDGE.connect()
            self._send_json(200 if ok else 503, {"ok": ok, "port": SERIAL_PORT})
            return

        if self.path == "/api/upload":
            filename = str(data.get("filename", "web_custom.bin")).strip()
            b64 = str(data.get("dataBase64", ""))
            try:
                raw_bytes = base64.b64decode(b64)
            except Exception as exc:
                self._send_json(400, {"ok": False, "error": f"Bad base64: {exc}"})
                return
            ok = BRIDGE.upload_binary(filename, raw_bytes)
            self._send_json(200 if ok else 503, {"ok": ok, "bytes": len(raw_bytes)})
            return

        self._send_json(404, {"ok": False, "error": "Unknown API route"})


if __name__ == "__main__":
    server = ThreadingHTTPServer(("0.0.0.0", PORT), SimulatorHandler)
    print(f"Smart Buddy Web Simulator + Hardware Bridge running at http://0.0.0.0:{PORT}/")
    server.serve_forever()
