import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:provider/provider.dart';
import 'models/keychain_state.dart';
import 'screens/home_screen.dart';
import 'screens/gif_studio_screen.dart';
import 'screens/games_screen.dart';
import 'services/ble_service.dart';
import 'services/spotify_listener.dart';
import 'services/weather_service.dart';

void main() {
  WidgetsFlutterBinding.ensureInitialized();

  // Dark OLED system overlay styling
  SystemChrome.setSystemUIOverlayStyle(const SystemUiOverlayStyle(
    statusBarColor: Colors.transparent,
    statusBarIconBrightness: Brightness.light,
    systemNavigationBarColor: Color(0xFF0B0D10),
    systemNavigationBarIconBrightness: Brightness.light,
  ));

  final keychainState = KeychainState();

  // Wire dependencies
  BleService().attachState(keychainState);
  SpotifyListener().attachState(keychainState);
  WeatherService().attachState(keychainState);

  runApp(
    ChangeNotifierProvider.value(
      value: keychainState,
      child: const SmartBuddyApp(),
    ),
  );
}

class SmartBuddyApp extends StatelessWidget {
  const SmartBuddyApp({Key? key}) : super(key: key);

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'Smart Buddy Keychain',
      debugShowCheckedModeBanner: false,
      theme: ThemeData(
        brightness: Brightness.dark,
        scaffoldBackgroundColor: const Color(0xFF0B0D10),
        primaryColor: const Color(0xFF00F5D4),
        colorScheme: const ColorScheme.dark(
          primary: Color(0xFF00F5D4),
          secondary: Color(0xFF00BBF9),
          surface: Color(0xFF131822),
          background: Color(0xFF0B0D10),
          error: Color(0xFFFF4D6D),
        ),
        fontFamily: 'Roboto',
      ),
      home: const MainNavigationShell(),
    );
  }
}

class MainNavigationShell extends StatefulWidget {
  const MainNavigationShell({Key? key}) : super(key: key);

  @override
  State<MainNavigationShell> createState() => _MainNavigationShellState();
}

class _MainNavigationShellState extends State<MainNavigationShell> {
  int _currentIndex = 0;

  final List<Widget> _screens = const [
    HomeScreen(),
    GifStudioScreen(),
    GamesScreen(),
  ];

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      body: IndexedStack(
        index: _currentIndex,
        children: _screens,
      ),
      bottomNavigationBar: Container(
        decoration: BoxDecoration(
          color: const Color(0xFF0E1218).withOpacity(0.95),
          border: const Border(
            top: BorderSide(color: Color(0xFF1F2430), width: 1),
          ),
        ),
        child: NavigationBar(
          backgroundColor: Colors.transparent,
          indicatorColor: const Color(0xFF00F5D4).withOpacity(0.2),
          selectedIndex: _currentIndex,
          onDestinationSelected: (index) {
            setState(() {
              _currentIndex = index;
            });
          },
          destinations: const [
            NavigationDestination(
              icon: Icon(Icons.home_outlined, color: Color(0xFF8892B0)),
              selectedIcon: Icon(Icons.home, color: Color(0xFF00F5D4)),
              label: 'Buddy',
            ),
            NavigationDestination(
              icon: Icon(Icons.gif_box_outlined, color: Color(0xFF8892B0)),
              selectedIcon: Icon(Icons.gif_box, color: Color(0xFF00F5D4)),
              label: 'GIF Studio',
            ),
            NavigationDestination(
              icon: Icon(Icons.sports_esports_outlined, color: Color(0xFF8892B0)),
              selectedIcon: Icon(Icons.sports_esports, color: Color(0xFF00F5D4)),
              label: 'Arcade',
            ),
          ],
        ),
      ),
    );
  }
}
