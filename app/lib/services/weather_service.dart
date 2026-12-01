import 'dart:convert';
import 'package:flutter/foundation.dart';
import 'package:http/http.dart' as http;
import '../models/keychain_state.dart';
import 'ble_service.dart';

class WeatherService {
  static final WeatherService _instance = WeatherService._internal();
  factory WeatherService() => _instance;
  WeatherService._internal();

  KeychainState? _stateRef;

  void attachState(KeychainState state) {
    _stateRef = state;
  }

  /// Fetches weather from Open-Meteo (default coordinates: San Francisco / configurable)
  Future<bool> syncWeather({double lat = 37.7749, double lon = -122.4194}) async {
    try {
      final uri = Uri.parse(
        'https://api.open-meteo.com/v1/forecast?latitude=$lat&longitude=$lon&current_weather=true',
      );

      final response = await http.get(uri).timeout(const Duration(seconds: 8));

      if (response.statusCode == 200) {
        final data = json.decode(response.body);
        final currentWeather = data['current_weather'];

        double rawTemp = (currentWeather['temperature'] as num).toDouble();
        int temp = rawTemp.round();
        int weatherCode = (currentWeather['weathercode'] as num).toInt();

        String condition = _mapWeatherCodeToCondition(weatherCode);

        _stateRef?.setWeather(temp, condition);
        await BleService().sendWeather(temp, condition);
        debugPrint("[WEATHER] Synced: $temp°C, $condition");
        return true;
      }
    } catch (e) {
      debugPrint("[WEATHER] Sync error: $e");
    }
    return false;
  }

  String _mapWeatherCodeToCondition(int code) {
    switch (code) {
      case 0:
        return "Sunny";
      case 1:
      case 2:
      case 3:
        return "Cloudy";
      case 45:
      case 48:
        return "Foggy";
      case 51:
      case 53:
      case 55:
      case 61:
      case 63:
      case 65:
        return "Rainy";
      case 71:
      case 73:
      case 75:
      case 77:
      case 85:
      case 86:
        return "Snowy";
      case 95:
      case 96:
      case 99:
        return "Thunder";
      default:
        return "Clear";
    }
  }
}
