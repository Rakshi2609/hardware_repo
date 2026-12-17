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

  // Royal Light Blue system overlay styling
  SystemChrome.setSystemUIOverlayStyle(const SystemUiOverlayStyle(
    statusBarColor: Colors.transparent,
    statusBarIconBrightness: Brightness.dark,
    systemNavigationBarColor: Color(0xFFEAF4FF),
    systemNavigationBarIconBrightness: Brightness.dark,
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
        brightness: Brightness.light,
        scaffoldBackgroundColor: const Color(0xFFEAF4FF),
        primaryColor: const Color(0xFF2563EB),
        colorScheme: const ColorScheme.light(
          primary: Color(0xFF2563EB),
          secondary: Color(0xFF5CB3FF),
          surface: Colors.white,
          error: Color(0xFFE11D48),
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
        decoration: const BoxDecoration(
          color: Colors.white,
          border: Border(
            top: BorderSide(color: Color(0xFFDBEAFE), width: 1),
          ),
        ),
        child: NavigationBar(
          backgroundColor: Colors.white,
          indicatorColor: const Color(0xFFDBEAFE),
          selectedIndex: _currentIndex,
          onDestinationSelected: (index) {
            setState(() {
              _currentIndex = index;
            });
          },
          destinations: const [
            NavigationDestination(
              icon: Icon(Icons.home_outlined, color: Color(0xFF64748B)),
              selectedIcon: Icon(Icons.home, color: Color(0xFF2563EB)),
              label: 'Buddy',
            ),
            NavigationDestination(
              icon: Icon(Icons.gif_box_outlined, color: Color(0xFF64748B)),
              selectedIcon: Icon(Icons.gif_box, color: Color(0xFF2563EB)),
              label: 'GIF Studio',
            ),
            NavigationDestination(
              icon: Icon(Icons.sports_esports_outlined, color: Color(0xFF64748B)),
              selectedIcon: Icon(Icons.sports_esports, color: Color(0xFF2563EB)),
              label: 'Arcade',
            ),
          ],
        ),
      ),
    );
  }
}
