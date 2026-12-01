import 'dart:math';
import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import '../models/keychain_state.dart';
import '../services/ble_service.dart';
import '../widgets/glass_card.dart';

class GamesScreen extends StatefulWidget {
  const GamesScreen({Key? key}) : super(key: key);

  @override
  State<GamesScreen> createState() => _GamesScreenState();
}

class _GamesScreenState extends State<GamesScreen> {
  // Tic-Tac-Toe State
  List<String> _board = List.filled(9, "");
  bool _playerTurn = true; // Player is "X", AI is "O"
  String _gameStatus = "Your Turn (X)";
  int _playerWins = 0;
  int _aiWins = 0;
  int _draws = 0;
  bool _gameOver = false;
  String _lastReaction = "HAPPY";

  void _resetGame() {
    setState(() {
      _board = List.filled(9, "");
      _playerTurn = true;
      _gameStatus = "Your Turn (X)";
      _gameOver = false;
      _lastReaction = "NORMAL";
    });
  }

  void _handleCellTap(int index) {
    if (_board[index].isNotEmpty || !_playerTurn || _gameOver) return;

    setState(() {
      _board[index] = "X";
      _playerTurn = false;
    });

    if (_checkWinner("X")) {
      setState(() {
        _gameStatus = "You Win! 🎉";
        _playerWins++;
        _gameOver = true;
        _lastReaction = "WIN";
      });
      BleService().sendReaction("WIN");
      return;
    }

    if (!_board.contains("")) {
      setState(() {
        _gameStatus = "It's a Draw! 🤝";
        _draws++;
        _gameOver = true;
        _lastReaction = "DRAW";
      });
      BleService().sendReaction("DRAW");
      return;
    }

    // AI Turn with deliberate thinking delay and THINK reaction
    setState(() {
      _gameStatus = "Buddy is thinking...";
      _lastReaction = "THINK";
    });
    BleService().sendReaction("THINK");

    Future.delayed(const Duration(milliseconds: 650), () {
      if (!mounted) return;
      _makeAiMove();
    });
  }

  void _makeAiMove() {
    int bestMove = _findBestMove();
    if (bestMove != -1) {
      setState(() {
        _board[bestMove] = "O";
        _playerTurn = true;
      });

      if (_checkWinner("O")) {
        setState(() {
          _gameStatus = "Buddy Wins! 🤖";
          _aiWins++;
          _gameOver = true;
          _lastReaction = "LOSE";
        });
        BleService().sendReaction("LOSE");
        return;
      }

      if (!_board.contains("")) {
        setState(() {
          _gameStatus = "It's a Draw! 🤝";
          _draws++;
          _gameOver = true;
          _lastReaction = "DRAW";
        });
        BleService().sendReaction("DRAW");
        return;
      }

      setState(() {
        _gameStatus = "Your Turn (X)";
        _lastReaction = "NORMAL";
      });
    }
  }

  int _findBestMove() {
    // 1. Can AI win immediately?
    for (int i = 0; i < 9; i++) {
      if (_board[i].isEmpty) {
        _board[i] = "O";
        if (_checkWinner("O")) {
          _board[i] = "";
          return i;
        }
        _board[i] = "";
      }
    }

    // 2. Can Player win next turn? Block it!
    for (int i = 0; i < 9; i++) {
      if (_board[i].isEmpty) {
        _board[i] = "X";
        if (_checkWinner("X")) {
          _board[i] = "";
          return i;
        }
        _board[i] = "";
      }
    }

    // 3. Take center if available
    if (_board[4].isEmpty) return 4;

    // 4. Take random available corner/edge
    List<int> available = [];
    for (int i = 0; i < 9; i++) {
      if (_board[i].isEmpty) available.add(i);
    }
    if (available.isNotEmpty) {
      return available[Random().nextInt(available.length)];
    }
    return -1;
  }

  bool _checkWinner(String player) {
    const lines = [
      [0, 1, 2], [3, 4, 5], [6, 7, 8], // Rows
      [0, 3, 6], [1, 4, 7], [2, 5, 8], // Cols
      [0, 4, 8], [2, 4, 6]             // Diagonals
    ];
    for (var l in lines) {
      if (_board[l[0]] == player && _board[l[1]] == player && _board[l[2]] == player) {
        return true;
      }
    }
    return false;
  }

  @override
  Widget build(BuildContext context) {
    final state = Provider.of<KeychainState>(context);

    return Scaffold(
      backgroundColor: const Color(0xFF0B0D10),
      appBar: AppBar(
        backgroundColor: Colors.transparent,
        elevation: 0,
        title: const Text(
          "Arcade & Mini-Games",
          style: TextStyle(color: Colors.white, fontWeight: FontWeight.bold, fontSize: 18),
        ),
      ),
      body: SingleChildScrollView(
        padding: const EdgeInsets.symmetric(horizontal: 18, vertical: 10),
        physics: const BouncingScrollPhysics(),
        child: Column(
          children: [
            // 1. Keychain Live Reaction Bar
            GlassCard(
              borderColor: const Color(0xFF00F5D4),
              child: Row(
                children: [
                  Container(
                    padding: const EdgeInsets.all(8),
                    decoration: BoxDecoration(
                      color: const Color(0xFF00F5D4).withOpacity(0.15),
                      borderRadius: BorderRadius.circular(10),
                    ),
                    child: Text(
                      _lastReaction == "WIN"
                          ? "🏆"
                          : (_lastReaction == "LOSE"
                              ? "💀"
                              : (_lastReaction == "THINK" ? "🤔" : "😐")),
                      style: const TextStyle(fontSize: 22),
                    ),
                  ),
                  const SizedBox(width: 12),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        const Text(
                          "KEYCHAIN LIVE REACTION",
                          style: TextStyle(color: Color(0xFF8892B0), fontSize: 10, fontWeight: FontWeight.bold),
                        ),
                        Text(
                          "Status: REACT:$_lastReaction",
                          style: const TextStyle(
                            color: Color(0xFF00F5D4),
                            fontFamily: 'monospace',
                            fontWeight: FontWeight.bold,
                            fontSize: 14,
                          ),
                        ),
                      ],
                    ),
                  ),
                  if (state.isConnected)
                    Container(
                      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
                      decoration: BoxDecoration(
                        color: const Color(0xFF70EE9C).withOpacity(0.2),
                        borderRadius: BorderRadius.circular(6),
                      ),
                      child: const Text(
                        "GATT SYNC",
                        style: TextStyle(color: Color(0xFF70EE9C), fontSize: 10, fontWeight: FontWeight.bold),
                      ),
                    ),
                ],
              ),
            ),
            const SizedBox(height: 16),

            // 2. Scoreboard
            Row(
              mainAxisAlignment: MainAxisAlignment.spaceEvenly,
              children: [
                _buildScoreTile("YOU (X)", _playerWins, const Color(0xFF00F5D4)),
                _buildScoreTile("TIES", _draws, const Color(0xFF8892B0)),
                _buildScoreTile("BUDDY (O)", _aiWins, const Color(0xFFFF4D6D)),
              ],
            ),
            const SizedBox(height: 16),

            // 3. Tic-Tac-Toe Grid
            GlassCard(
              padding: const EdgeInsets.all(12),
              child: Column(
                children: [
                  Text(
                    _gameStatus,
                    style: const TextStyle(
                      color: Colors.white,
                      fontSize: 16,
                      fontWeight: FontWeight.bold,
                    ),
                  ),
                  const SizedBox(height: 14),
                  AspectRatio(
                    aspectRatio: 1,
                    child: GridView.builder(
                      physics: const NeverScrollableScrollPhysics(),
                      gridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(
                        crossAxisCount: 3,
                        crossAxisSpacing: 8,
                        mainAxisSpacing: 8,
                      ),
                      itemCount: 9,
                      itemBuilder: (context, index) {
                        String cell = _board[index];
                        Color cellColor = cell == "X"
                            ? const Color(0xFF00F5D4)
                            : (cell == "O" ? const Color(0xFFFF4D6D) : Colors.transparent);

                        return GestureDetector(
                          onTap: () => _handleCellTap(index),
                          child: Container(
                            decoration: BoxDecoration(
                              color: const Color(0xFF0A0C10),
                              borderRadius: BorderRadius.circular(10),
                              border: Border.all(
                                color: cell.isNotEmpty ? cellColor.withOpacity(0.5) : const Color(0xFF1F2430),
                                width: 1.5,
                              ),
                            ),
                            child: Center(
                              child: Text(
                                cell,
                                style: TextStyle(
                                  color: cellColor,
                                  fontSize: 36,
                                  fontWeight: FontWeight.bold,
                                  fontFamily: 'monospace',
                                ),
                              ),
                            ),
                          ),
                        );
                      },
                    ),
                  ),
                  const SizedBox(height: 12),
                  ElevatedButton.icon(
                    style: ElevatedButton.styleFrom(
                      backgroundColor: const Color(0xFF1F2430),
                      foregroundColor: Colors.white,
                      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(8)),
                    ),
                    onPressed: _resetGame,
                    icon: const Icon(Icons.refresh, size: 18),
                    label: const Text("New Round"),
                  ),
                ],
              ),
            ),
            const SizedBox(height: 24),
          ],
        ),
      ),
    );
  }

  Widget _buildScoreTile(String label, int score, Color color) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 10),
      decoration: BoxDecoration(
        color: const Color(0xFF131822).withOpacity(0.8),
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: color.withOpacity(0.3), width: 1),
      ),
      child: Column(
        children: [
          Text(label, style: TextStyle(color: color, fontSize: 11, fontWeight: FontWeight.bold)),
          const SizedBox(height: 4),
          Text("$score", style: const TextStyle(color: Colors.white, fontSize: 18, fontWeight: FontWeight.bold)),
        ],
      ),
    );
  }
}
