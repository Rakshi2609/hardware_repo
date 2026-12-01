import 'dart:async';
import 'dart:convert';
import 'dart:typed_data';
import 'package:flutter/foundation.dart';
import 'package:flutter_blue_plus/flutter_blue_plus.dart';
import 'package:permission_handler/permission_handler.dart';
import '../models/keychain_state.dart';

class BleService {
  static final BleService _instance = BleService._internal();
  factory BleService() => _instance;
  BleService._internal();

  static const String SERVICE_UUID = "19b10000-e8f2-537e-4f6c-d104768a1214";
  static const String CMD_CHAR_UUID = "19b10001-e8f2-537e-4f6c-d104768a1214";
  static const String DATA_CHAR_UUID = "19b10002-e8f2-537e-4f6c-d104768a1214";
  static const String STATUS_CHAR_UUID = "19b10003-e8f2-537e-4f6c-d104768a1214";

  BluetoothDevice? connectedDevice;
  BluetoothCharacteristic? cmdChar;
  BluetoothCharacteristic? dataChar;
  BluetoothCharacteristic? statusChar;

  StreamSubscription<List<ScanResult>>? _scanSub;
  StreamSubscription<BluetoothConnectionState>? _connStateSub;
  StreamSubscription<List<int>>? _statusSub;

  KeychainState? _stateRef;

  void attachState(KeychainState state) {
    _stateRef = state;
  }

  Future<void> startScan() async {
    if (_stateRef?.connectionState == BleConnectionState.scanning) return;

    await [
      Permission.bluetoothScan,
      Permission.bluetoothConnect,
      Permission.locationWhenInUse,
    ].request();

    _stateRef?.setConnectionState(BleConnectionState.scanning);

    try {
      await FlutterBluePlus.stopScan();
      await FlutterBluePlus.startScan(
        withServices: [Guid(SERVICE_UUID)],
        timeout: const Duration(seconds: 15),
      );

      _scanSub = FlutterBluePlus.scanResults.listen((results) async {
        for (ScanResult r in results) {
          if (r.device.platformName.contains("SmartBuddy") ||
              r.advertisementData.serviceUuids.contains(Guid(SERVICE_UUID))) {
            await FlutterBluePlus.stopScan();
            await connectToDevice(r.device);
            break;
          }
        }
      });
    } catch (e) {
      debugPrint("[BLE] Scan error: $e");
      _stateRef?.setConnectionState(BleConnectionState.disconnected);
    }
  }

  Future<void> connectToDevice(BluetoothDevice device) async {
    _stateRef?.setConnectionState(BleConnectionState.connecting);
    connectedDevice = device;

    try {
      await device.connect(autoConnect: false, timeout: const Duration(seconds: 10));

      _connStateSub = device.connectionState.listen((state) {
        if (state == BluetoothConnectionState.connected) {
          _stateRef?.setConnectionState(BleConnectionState.connected);
        } else if (state == BluetoothConnectionState.disconnected) {
          _cleanupConnection();
          _stateRef?.setConnectionState(BleConnectionState.disconnected);
        }
      });

      // Request maximum MTU for high-speed animation streaming
      try {
        await device.requestMtu(512);
      } catch (e) {
        debugPrint("[BLE] MTU request error: $e");
      }

      // Discover GATT services & characteristics
      List<BluetoothService> services = await device.discoverServices();
      for (BluetoothService service in services) {
        if (service.uuid == Guid(SERVICE_UUID)) {
          for (BluetoothCharacteristic c in service.characteristics) {
            if (c.uuid == Guid(CMD_CHAR_UUID)) {
              cmdChar = c;
            } else if (c.uuid == Guid(DATA_CHAR_UUID)) {
              dataChar = c;
            } else if (c.uuid == Guid(STATUS_CHAR_UUID)) {
              statusChar = c;
              await _setupStatusNotification(c);
            }
          }
        }
      }

      _stateRef?.setConnectionState(BleConnectionState.connected);
      debugPrint("[BLE] Connected & GATT characteristics discovered.");

      // Sync initial clock time
      syncTime();
    } catch (e) {
      debugPrint("[BLE] Connection failed: $e");
      _cleanupConnection();
      _stateRef?.setConnectionState(BleConnectionState.disconnected);
    }
  }

  Future<void> _setupStatusNotification(BluetoothCharacteristic c) async {
    await c.setNotifyValue(true);
    _statusSub = c.onValueReceived.listen((value) {
      String msg = utf8.decode(value, allowMalformed: true);
      debugPrint("[BLE STATUS NOTIFY] $msg");

      if (msg.startsWith("BAT:")) {
        // Format: BAT:<pct>|MOOD:<mood>
        int pipeIdx = msg.indexOf("|MOOD:");
        if (pipeIdx > 0) {
          int bat = int.tryParse(msg.substring(4, pipeIdx)) ?? 90;
          String mood = msg.substring(pipeIdx + 6);
          _stateRef?.updateStatus(bat, mood);
        }
      } else if (msg == "EVT:SHAKE") {
        _stateRef?.registerShake();
      } else if (msg == "UPLOAD:OK") {
        _stateRef?.setUploadProgress(1.0, false);
      } else if (msg == "UPLOAD:FAIL") {
        _stateRef?.setUploadProgress(0.0, false);
      }
    });
  }

  void _cleanupConnection() {
    _statusSub?.cancel();
    _connStateSub?.cancel();
    cmdChar = null;
    dataChar = null;
    statusChar = null;
    connectedDevice = null;
  }

  Future<void> disconnect() async {
    if (connectedDevice != null) {
      await connectedDevice!.disconnect();
    }
    _cleanupConnection();
    _stateRef?.setConnectionState(BleConnectionState.disconnected);
  }

  // ==========================================
  // COMMAND WRITERS (CMD_CHAR)
  // ==========================================
  Future<bool> sendCommand(String cmd) async {
    if (cmdChar == null) {
      debugPrint("[BLE] Cannot send command, cmdChar is null");
      return false;
    }
    try {
      List<int> bytes = utf8.encode(cmd);
      await cmdChar!.write(bytes, withoutResponse: false);
      return true;
    } catch (e) {
      debugPrint("[BLE] sendCommand error: $e");
      return false;
    }
  }

  Future<void> syncTime() async {
    int unixTs = DateTime.now().toUtc().millisecondsSinceEpoch ~/ 1000;
    int tzOffsetSec = DateTime.now().timeZoneOffset.inSeconds;
    await sendCommand("TIME:$unixTs|$tzOffsetSec");
  }

  Future<void> sendWeather(int temp, String condition) async {
    await sendCommand("WEATH:$temp|$condition");
  }

  Future<void> sendSpotify(String track, String artist, bool isPlaying) async {
    String state = isPlaying ? "PLAY" : "PAUSE";
    await sendCommand("SPOT:$track|$artist|$state");
  }

  Future<void> sendReaction(String reaction) async {
    await sendCommand("REACT:$reaction");
  }

  Future<void> sendNudge(String message) async {
    await sendCommand("NUDGE:$message");
  }

  Future<void> playAnimation(String filename) async {
    await sendCommand("PLAY:$filename");
  }

  // ==========================================
  // BINARY STREAMING (DATA_CHAR)
  // ==========================================
  Future<bool> streamBinaryAnimation(
    String filename,
    Uint8List binBytes, {
    Function(double progress)? onProgress,
  }) async {
    if (dataChar == null) {
      debugPrint("[BLE] dataChar not found!");
      return false;
    }

    _stateRef?.setUploadProgress(0.01, true);

    try {
      // 1. Send START header control packet
      String startMsg = "START:$filename|${binBytes.length}";
      await dataChar!.write(utf8.encode(startMsg), withoutResponse: false);
      await Future.delayed(const Duration(milliseconds: 60));

      // 2. Stream chunks of binary payload (240 bytes typical BLE chunk)
      const int chunkSize = 240;
      int totalBytes = binBytes.length;
      int sentBytes = 0;

      while (sentBytes < totalBytes) {
        int end = (sentBytes + chunkSize > totalBytes) ? totalBytes : (sentBytes + chunkSize);
        Uint8List chunk = binBytes.sublist(sentBytes, end);

        await dataChar!.write(chunk, withoutResponse: true);
        sentBytes = end;

        double progress = sentBytes / totalBytes;
        _stateRef?.setUploadProgress(progress, true);
        onProgress?.call(progress);

        // Small delay between packets to prevent buffer overflow on ESP32
        await Future.delayed(const Duration(milliseconds: 15));
      }

      await Future.delayed(const Duration(milliseconds: 80));

      // 3. Send END packet
      await dataChar!.write(utf8.encode("END"), withoutResponse: false);
      _stateRef?.setUploadProgress(1.0, false);
      return true;
    } catch (e) {
      debugPrint("[BLE] streamBinaryAnimation error: $e");
      _stateRef?.setUploadProgress(0.0, false);
      return false;
    }
  }
}
