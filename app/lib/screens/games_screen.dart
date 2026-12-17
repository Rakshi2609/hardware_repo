import 'dart:async';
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
  static const List<({String id, String label})> _games = [
    (id: "ttt", label: "1. Tic-Tac-Toe"),
    (id: "rps", label: "2. RPS"),
    (id: "guess", label: "3. Guess 1-50"),
    (id: "memory", label: "4. Memory"),
    (id: "reaction", label: "5. Reflex"),
    (id: "simon", label: "6. Simon"),
    (id: "blackjack", label: "7. Blackjack 21"),
    (id: "math", label: "8. Math Sprint"),
    (id: "dice", label: "9. Dice Duel"),
    (id: "whack", label: "10. Whack Pixel"),
  ];

  String _selectedGame = "ttt";
  String _lastReaction = "NORMAL";
  final Random _rng = Random();

  // 1. Tic-Tac-Toe State
  List<String> _board = List.filled(9, "");
  bool _playerTurn = true;
  String _gameStatus = "Your Turn (X)";
  int _playerWins = 0;
  int _aiWins = 0;
  int _draws = 0;
  bool _gameOver = false;

  // 2. RPS State
  String _rpsStatus = "Choose Rock, Paper, or Scissors";
  int _rpsW = 0, _rpsD = 0, _rpsL = 0;

  // 3. Guess 1-50 State
  late int _guessTarget = _rng.nextInt(50) + 1;
  int _guessTries = 0;
  bool _guessDone = false;
  String _guessStatus = "Guess Buddy's number (1 to 50)";
  final TextEditingController _guessCtrl = TextEditingController();

  // 4. Memory Match State
  List<String> _memDeck = [];
  List<int> _memOpen = [];
  Set<int> _memMatched = {};
  int _memMoves = 0;
  bool _memLocked = false;
  String _memStatus = "Match all 6 pairs";

  // 5. Reflex State
  String _rxState = "idle"; // idle | waiting | go
  DateTime? _rxGoTime;
  int? _rxBestMs;
  String _rxPadLabel = "START TEST";
  String _rxStatus = "Tap pad to start reflex test";
  Timer? _rxTimer;

  // 6. Simon State
  List<int> _simonSeq = [];
  int _simonUserIdx = 0;
  bool _simonLocked = true;
  int _simonLit = -1;
  String _simonStatus = "Press Start to watch sequence";

  // 7. Blackjack 21 State
  List<int> _bjPlayer = [];
  List<int> _bjDealer = [];
  bool _bjOver = false;
  String _bjStatus = "Hit or Stand?";

  // 8. Math Sprint State
  int _mathScore = 0;
  int _mathTime = 15;
  int _mathA = 0, _mathB = 0;
  bool _mathRunning = false;
  String _mathStatus = "Press Start for 15s Math Sprint";
  Timer? _mathTimer;
  final TextEditingController _mathCtrl = TextEditingController();

  // 9. Dice Duel State
  int _diceW = 0, _diceL = 0;
  String _diceStatus = "Roll 2 dice against Buddy";

  // 10. Whack-a-Pixel State
  int _whackHits = 0;
  int _whackTime = 15;
  int _whackTarget = -1;
  bool _whackRunning = false;
  String _whackStatus = "Tap LIT pixel as fast as you can";
  Timer? _whackTimer;

  @override
  void initState() {
    super.initState();
    _initMemory();
    _initBlackjack();
  }

  @override
  void dispose() {
    _rxTimer?.cancel();
    _mathTimer?.cancel();
    _whackTimer?.cancel();
    _guessCtrl.dispose();
    _mathCtrl.dispose();
    super.dispose();
  }

  void _react(String rx) {
    _lastReaction = rx;
    BleService().sendReaction(rx);
  }

  void _selectGame(String id) {
    _rxTimer?.cancel();
    _mathTimer?.cancel();
    _whackTimer?.cancel();
    setState(() {
      _selectedGame = id;
      _mathRunning = false;
      _whackRunning = false;
      _rxState = "idle";
      _rxPadLabel = "START TEST";
      _react("NORMAL");
    });
  }

  // --- 1. Tic-Tac-Toe ---
  void _resetGame() {
    setState(() {
      _board = List.filled(9, "");
      _playerTurn = true;
      _gameStatus = "Your Turn (X)";
      _gameOver = false;
      _react("NORMAL");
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
        _gameStatus = "You Win!";
        _playerWins++;
        _gameOver = true;
        _react("WIN");
      });
      return;
    }

    if (!_board.contains("")) {
      setState(() {
        _gameStatus = "It's a Draw!";
        _draws++;
        _gameOver = true;
        _react("DRAW");
      });
      return;
    }

    setState(() {
      _gameStatus = "Buddy is thinking...";
      _react("THINK");
    });

    Future.delayed(const Duration(milliseconds: 600), () {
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
          _gameStatus = "Buddy Wins!";
          _aiWins++;
          _gameOver = true;
          _react("LOSE");
        });
        return;
      }
      if (!_board.contains("")) {
        setState(() {
          _gameStatus = "It's a Draw!";
          _draws++;
          _gameOver = true;
          _react("DRAW");
        });
        return;
      }
      setState(() {
        _gameStatus = "Your Turn (X)";
        _react("NORMAL");
      });
    }
  }

  int _findBestMove() {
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
    if (_board[4].isEmpty) return 4;
    List<int> avail = [for (int i = 0; i < 9; i++) if (_board[i].isEmpty) i];
    return avail.isNotEmpty ? avail[_rng.nextInt(avail.length)] : -1;
  }

  bool _checkWinner(String p) {
    const lines = [
      [0, 1, 2], [3, 4, 5], [6, 7, 8],
      [0, 3, 6], [1, 4, 7], [2, 5, 8],
      [0, 4, 8], [2, 4, 6],
    ];
    return lines.any((l) => _board[l[0]] == p && _board[l[1]] == p && _board[l[2]] == p);
  }

  // --- 2. RPS ---
  void _playRps(String user) {
    const opts = ["ROCK", "PAPER", "SCISSORS"];
    final ai = opts[_rng.nextInt(3)];
    setState(() {
      if (user == ai) {
        _rpsD++;
        _rpsStatus = "Draw! Both chose $user";
        _react("DRAW");
      } else if ((user == "ROCK" && ai == "SCISSORS") ||
          (user == "PAPER" && ai == "ROCK") ||
          (user == "SCISSORS" && ai == "PAPER")) {
        _rpsW++;
        _rpsStatus = "You Win! $user beats $ai";
        _react("WIN");
      } else {
        _rpsL++;
        _rpsStatus = "Buddy Wins! $ai beats $user";
        _react("LOSE");
      }
    });
  }

  // --- 3. Guess 1-50 ---
  void _checkGuess() {
    if (_guessDone) return;
    final val = int.tryParse(_guessCtrl.text.trim());
    if (val == null || val < 1 || val > 50) {
      setState(() => _guessStatus = "Enter a number from 1 to 50");
      return;
    }
    setState(() {
      _guessTries++;
      if (val == _guessTarget) {
        _guessDone = true;
        _guessStatus = "Correct! $_guessTarget in $_guessTries tries";
        _react("WIN");
      } else if (val < _guessTarget) {
        _guessStatus = "Higher than $val";
        _react("THINK");
      } else {
        _guessStatus = "Lower than $val";
        _react("THINK");
      }
    });
  }

  // --- 4. Memory ---
  void _initMemory() {
    _memDeck = ["A", "A", "B", "B", "C", "C", "D", "D", "E", "E", "F", "F"]..shuffle(_rng);
    _memOpen = [];
    _memMatched = {};
    _memMoves = 0;
    _memLocked = false;
    _memStatus = "Match all 6 pairs";
  }

  void _tapMemory(int idx) {
    if (_memLocked || _memMatched.contains(idx) || _memOpen.contains(idx)) return;
    setState(() => _memOpen.add(idx));
    if (_memOpen.length == 2) {
      _memMoves++;
      final a = _memOpen[0], b = _memOpen[1];
      if (_memDeck[a] == _memDeck[b]) {
        setState(() {
          _memMatched.addAll([a, b]);
          _memOpen = [];
          if (_memMatched.length == 12) {
            _memStatus = "Cleared in $_memMoves moves!";
            _react("WIN");
          } else {
            _react("THINK");
          }
        });
      } else {
        _memLocked = true;
        Future.delayed(const Duration(milliseconds: 550), () {
          if (!mounted) return;
          setState(() {
            _memOpen = [];
            _memLocked = false;
          });
        });
      }
    }
  }

  // --- 5. Reflex ---
  void _tapReflex() {
    if (_rxState == "idle") {
      _rxTimer?.cancel();
      setState(() {
        _rxState = "waiting";
        _rxPadLabel = "WAIT FOR GREEN...";
        _rxStatus = "Hold steady...";
        _react("THINK");
      });
      _rxTimer = Timer(Duration(milliseconds: 1200 + _rng.nextInt(2000)), () {
        if (!mounted) return;
        setState(() {
          _rxState = "go";
          _rxGoTime = DateTime.now();
          _rxPadLabel = "TAP NOW!";
          _rxStatus = "GO!";
        });
      });
    } else if (_rxState == "waiting") {
      _rxTimer?.cancel();
      setState(() {
        _rxState = "idle";
        _rxPadLabel = "TOO EARLY - RETRY";
        _rxStatus = "False start!";
        _react("LOSE");
      });
    } else if (_rxState == "go") {
      final ms = DateTime.now().difference(_rxGoTime!).inMilliseconds;
      setState(() {
        _rxState = "idle";
        _rxPadLabel = "$ms ms (Tap to Retry)";
        _rxStatus = ms < 300 ? "Fast reflex!" : "Nice! Try faster";
        if (_rxBestMs == null || ms < _rxBestMs!) _rxBestMs = ms;
        _react(ms < 350 ? "WIN" : "DRAW");
      });
    }
  }

  // --- 6. Simon ---
  void _startSimon() {
    _simonSeq = [];
    _nextSimonRound();
  }

  void _nextSimonRound() {
    setState(() {
      _simonLocked = true;
      _simonUserIdx = 0;
      _simonSeq.add(_rng.nextInt(4));
      _simonStatus = "Watch Buddy...";
      _react("THINK");
    });
    for (int i = 0; i < _simonSeq.length; i++) {
      Future.delayed(Duration(milliseconds: 500 * (i + 1)), () {
        if (!mounted) return;
        setState(() => _simonLit = _simonSeq[i]);
        Future.delayed(const Duration(milliseconds: 300), () {
          if (mounted) setState(() => _simonLit = -1);
        });
      });
    }
    Future.delayed(Duration(milliseconds: 500 * (_simonSeq.length + 1)), () {
      if (mounted) {
        setState(() {
          _simonLocked = false;
          _simonStatus = "Your turn!";
        });
      }
    });
  }

  void _tapSimon(int pad) {
    if (_simonLocked) return;
    setState(() => _simonLit = pad);
    Future.delayed(const Duration(milliseconds: 220), () {
      if (mounted) setState(() => _simonLit = -1);
    });
    if (pad != _simonSeq[_simonUserIdx]) {
      setState(() {
        _simonLocked = true;
        _simonStatus = "Wrong! Reached Round ${_simonSeq.length}";
        _simonSeq = [];
        _react("LOSE");
      });
      return;
    }
    _simonUserIdx++;
    if (_simonUserIdx == _simonSeq.length) {
      setState(() {
        _simonLocked = true;
        _simonStatus = "Nice! Next round...";
        _react("WIN");
      });
      Future.delayed(const Duration(milliseconds: 700), () {
        if (mounted) _nextSimonRound();
      });
    }
  }

  // --- 7. Blackjack 21 ---
  int _drawCard() => min(10, _rng.nextInt(13) + 1);
  void _initBlackjack() {
    _bjPlayer = [_drawCard(), _drawCard()];
    _bjDealer = [_drawCard(), _drawCard()];
    _bjOver = false;
    _bjStatus = "Hit or Stand?";
  }

  // --- 8. Math Sprint ---
  void _startMath() {
    _mathTimer?.cancel();
    setState(() {
      _mathScore = 0;
      _mathTime = 15;
      _mathRunning = true;
      _mathA = _rng.nextInt(15) + 2;
      _mathB = _rng.nextInt(15) + 2;
      _mathStatus = "$_mathA + $_mathB = ?";
      _mathCtrl.clear();
    });
    _mathTimer = Timer.periodic(const Duration(seconds: 1), (t) {
      if (!mounted) {
        t.cancel();
        return;
      }
      setState(() {
        _mathTime--;
        if (_mathTime <= 0) {
          t.cancel();
          _mathRunning = false;
          _mathStatus = "Time Up! Final Score: $_mathScore";
          _react(_mathScore >= 5 ? "WIN" : "DRAW");
        }
      });
    });
  }

  void _submitMath() {
    if (!_mathRunning) return;
    final v = int.tryParse(_mathCtrl.text.trim());
    setState(() {
      if (v == _mathA + _mathB) {
        _mathScore++;
        _react("WIN");
      } else {
        _react("THINK");
      }
      _mathA = _rng.nextInt(15) + 2;
      _mathB = _rng.nextInt(15) + 2;
      _mathStatus = "$_mathA + $_mathB = ?";
      _mathCtrl.clear();
    });
  }

  // --- 9. Dice Duel ---
  void _rollDice() {
    final u1 = _rng.nextInt(6) + 1, u2 = _rng.nextInt(6) + 1;
    final b1 = _rng.nextInt(6) + 1, b2 = _rng.nextInt(6) + 1;
    final ut = u1 + u2, bt = b1 + b2;
    setState(() {
      if (ut > bt) {
        _diceW++;
        _diceStatus = "You Win! [$u1+$u2=$ut] vs [$b1+$b2=$bt]";
        _react("WIN");
      } else if (ut < bt) {
        _diceL++;
        _diceStatus = "Buddy Wins! [$b1+$b2=$bt] vs [$u1+$u2=$ut]";
        _react("LOSE");
      } else {
        _diceStatus = "Draw! Both rolled $ut";
        _react("DRAW");
      }
    });
  }

  // --- 10. Whack-a-Pixel ---
  void _startWhack() {
    _whackTimer?.cancel();
    setState(() {
      _whackHits = 0;
      _whackTime = 15;
      _whackRunning = true;
      _whackTarget = _rng.nextInt(9);
      _whackStatus = "Go!";
    });
    _whackTimer = Timer.periodic(const Duration(seconds: 1), (t) {
      if (!mounted) {
        t.cancel();
        return;
      }
      setState(() {
        _whackTime--;
        if (_whackTime <= 0) {
          t.cancel();
          _whackRunning = false;
          _whackTarget = -1;
          _whackStatus = "Finished! $_whackHits hits";
          _react(_whackHits >= 12 ? "WIN" : "DRAW");
        }
      });
    });
  }

  @override
  Widget build(BuildContext context) {
    final state = Provider.of<KeychainState>(context);

    return Scaffold(
      backgroundColor: const Color(0xFFEAF4FF),
      appBar: AppBar(
        backgroundColor: Colors.transparent,
        elevation: 0,
        title: const Text(
          "Arcade & Mini-Games",
          style: TextStyle(color: Color(0xFF0F172A), fontWeight: FontWeight.bold, fontSize: 18),
        ),
      ),
      body: SingleChildScrollView(
        padding: const EdgeInsets.symmetric(horizontal: 18, vertical: 10),
        physics: const BouncingScrollPhysics(),
        child: Column(
          children: [
            GlassCard(
              borderColor: const Color(0xFF2563EB),
              child: Row(
                children: [
                  Container(
                    padding: const EdgeInsets.all(8),
                    decoration: BoxDecoration(
                      color: const Color(0xFF2563EB).withOpacity(0.15),
                      borderRadius: BorderRadius.circular(10),
                    ),
                    child: Text(
                      _lastReaction == "WIN"
                          ? "WIN"
                          : (_lastReaction == "LOSE"
                              ? "LOSE"
                              : (_lastReaction == "THINK" ? "THINK" : "OK")),
                      style: const TextStyle(color: Color(0xFF2563EB), fontSize: 12, fontWeight: FontWeight.bold),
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
                            color: Color(0xFF2563EB),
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
            const SizedBox(height: 12),

            // 10-Game Selector Grid
            GridView.count(
              shrinkWrap: true,
              physics: const NeverScrollableScrollPhysics(),
              crossAxisCount: 2,
              childAspectRatio: 3.6,
              crossAxisSpacing: 8,
              mainAxisSpacing: 8,
              children: _games.map((g) {
                final active = _selectedGame == g.id;
                return GestureDetector(
                  onTap: () => _selectGame(g.id),
                  child: Container(
                    padding: const EdgeInsets.symmetric(horizontal: 10),
                    decoration: BoxDecoration(
                      color: active ? const Color(0xFF2563EB).withOpacity(0.16) : const Color(0xFFFFFFFF),
                      borderRadius: BorderRadius.circular(10),
                      border: Border.all(
                        color: active ? const Color(0xFF2563EB) : const Color(0xFFDBEAFE),
                      ),
                    ),
                    alignment: Alignment.centerLeft,
                    child: Text(
                      g.label,
                      style: TextStyle(
                        color: active ? const Color(0xFF2563EB) : const Color(0xFF8892B0),
                        fontSize: 12,
                        fontWeight: FontWeight.bold,
                      ),
                    ),
                  ),
                );
              }).toList(),
            ),
            const SizedBox(height: 14),

            AnimatedSwitcher(
              duration: const Duration(milliseconds: 180),
              child: KeyedSubtree(
                key: ValueKey(_selectedGame),
                child: _buildSelectedGame(),
              ),
            ),
            const SizedBox(height: 24),
          ],
        ),
      ),
    );
  }

  Widget _buildSelectedGame() {
    switch (_selectedGame) {
      case "rps":
        return _buildRpsCard();
      case "guess":
        return _buildGuessCard();
      case "memory":
        return _buildMemoryCard();
      case "reaction":
        return _buildReflexCard();
      case "simon":
        return _buildSimonCard();
      case "blackjack":
        return _buildBlackjackCard();
      case "math":
        return _buildMathCard();
      case "dice":
        return _buildDiceCard();
      case "whack":
        return _buildWhackCard();
      default:
        return _buildTttCard();
    }
  }

  Widget _buildTttCard() {
    return Column(
      children: [
        Row(
          mainAxisAlignment: MainAxisAlignment.spaceEvenly,
          children: [
            _buildScoreTile("YOU (X)", _playerWins, const Color(0xFF2563EB)),
            _buildScoreTile("TIES", _draws, const Color(0xFF8892B0)),
            _buildScoreTile("BUDDY (O)", _aiWins, const Color(0xFFFF4D6D)),
          ],
        ),
        const SizedBox(height: 14),
        GlassCard(
          padding: const EdgeInsets.all(12),
          child: Column(
            children: [
              Text(_gameStatus, style: const TextStyle(color: Color(0xFF0F172A), fontSize: 16, fontWeight: FontWeight.bold)),
              const SizedBox(height: 14),
              AspectRatio(
                aspectRatio: 1,
                child: GridView.builder(
                  physics: const NeverScrollableScrollPhysics(),
                  gridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(
                    crossAxisCount: 3, crossAxisSpacing: 8, mainAxisSpacing: 8,
                  ),
                  itemCount: 9,
                  itemBuilder: (context, index) {
                    String cell = _board[index];
                    Color cellColor = cell == "X"
                        ? const Color(0xFF2563EB)
                        : (cell == "O" ? const Color(0xFFFF4D6D) : Colors.transparent);
                    return GestureDetector(
                      onTap: () => _handleCellTap(index),
                      child: Container(
                        decoration: BoxDecoration(
                          color: const Color(0xFFF1F7FF),
                          borderRadius: BorderRadius.circular(10),
                          border: Border.all(
                            color: cell.isNotEmpty ? cellColor.withOpacity(0.5) : const Color(0xFFDBEAFE),
                            width: 1.5,
                          ),
                        ),
                        child: Center(
                          child: Text(
                            cell,
                            style: TextStyle(color: cellColor, fontSize: 36, fontWeight: FontWeight.bold, fontFamily: 'monospace'),
                          ),
                        ),
                      ),
                    );
                  },
                ),
              ),
              const SizedBox(height: 12),
              ElevatedButton.icon(
                style: ElevatedButton.styleFrom(backgroundColor: const Color(0xFFDBEAFE), foregroundColor: Colors.white),
                onPressed: _resetGame,
                icon: const Icon(Icons.refresh, size: 18),
                label: const Text("New Round"),
              ),
            ],
          ),
        ),
      ],
    );
  }

  Widget _buildRpsCard() {
    return GlassCard(
      padding: const EdgeInsets.all(16),
      child: Column(
        children: [
          Text(_rpsStatus, style: const TextStyle(color: Color(0xFF0F172A), fontSize: 15, fontWeight: FontWeight.bold)),
          const SizedBox(height: 6),
          Text("W: $_rpsW  |  D: $_rpsD  |  L: $_rpsL", style: const TextStyle(color: Color(0xFF8892B0), fontFamily: 'monospace')),
          const SizedBox(height: 14),
          Wrap(
            spacing: 8,
            children: ["ROCK", "PAPER", "SCISSORS"].map((m) {
              return ElevatedButton(
                style: ElevatedButton.styleFrom(backgroundColor: const Color(0xFFFFFFFF), foregroundColor: const Color(0xFF2563EB)),
                onPressed: () => _playRps(m),
                child: Text(m),
              );
            }).toList(),
          ),
        ],
      ),
    );
  }

  Widget _buildGuessCard() {
    return GlassCard(
      padding: const EdgeInsets.all(16),
      child: Column(
        children: [
          Text(_guessStatus, style: const TextStyle(color: Color(0xFF0F172A), fontSize: 15, fontWeight: FontWeight.bold)),
          const SizedBox(height: 6),
          Text("Attempts: $_guessTries", style: const TextStyle(color: Color(0xFF8892B0), fontFamily: 'monospace')),
          const SizedBox(height: 12),
          Row(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              SizedBox(
                width: 90,
                child: TextField(
                  controller: _guessCtrl,
                  keyboardType: TextInputType.number,
                  style: const TextStyle(color: Color(0xFF0F172A)),
                  decoration: const InputDecoration(hintText: "1-50", hintStyle: TextStyle(color: Color(0xFF5A647E))),
                ),
              ),
              const SizedBox(width: 10),
              ElevatedButton(onPressed: _checkGuess, child: const Text("Check")),
            ],
          ),
          const SizedBox(height: 10),
          TextButton(
            onPressed: () => setState(() {
              _guessTarget = _rng.nextInt(50) + 1;
              _guessTries = 0;
              _guessDone = false;
              _guessStatus = "Guess Buddy's number (1 to 50)";
              _guessCtrl.clear();
              _react("NORMAL");
            }),
            child: const Text("New Number"),
          ),
        ],
      ),
    );
  }

  Widget _buildMemoryCard() {
    return GlassCard(
      padding: const EdgeInsets.all(14),
      child: Column(
        children: [
          Text(_memStatus, style: const TextStyle(color: Color(0xFF0F172A), fontSize: 15, fontWeight: FontWeight.bold)),
          const SizedBox(height: 4),
          Text("Moves: $_memMoves | Pairs: ${_memMatched.length ~/ 2}/6", style: const TextStyle(color: Color(0xFF8892B0), fontFamily: 'monospace')),
          const SizedBox(height: 12),
          GridView.builder(
            shrinkWrap: true,
            physics: const NeverScrollableScrollPhysics(),
            gridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(
              crossAxisCount: 4, crossAxisSpacing: 6, mainAxisSpacing: 6, childAspectRatio: 1.2,
            ),
            itemCount: 12,
            itemBuilder: (_, i) {
              final isOpen = _memOpen.contains(i) || _memMatched.contains(i);
              return GestureDetector(
                onTap: () => _tapMemory(i),
                child: Container(
                  decoration: BoxDecoration(
                    color: isOpen ? const Color(0xFF2563EB).withOpacity(0.16) : const Color(0xFFF1F7FF),
                    borderRadius: BorderRadius.circular(8),
                    border: Border.all(color: isOpen ? const Color(0xFF2563EB) : const Color(0xFFDBEAFE)),
                  ),
                  alignment: Alignment.center,
                  child: Text(isOpen ? _memDeck[i] : "?", style: const TextStyle(color: Color(0xFF0F172A), fontWeight: FontWeight.bold, fontSize: 18)),
                ),
              );
            },
          ),
          const SizedBox(height: 10),
          TextButton(onPressed: () => setState(() { _initMemory(); _react("NORMAL"); }), child: const Text("Shuffle")),
        ],
      ),
    );
  }

  Widget _buildReflexCard() {
    final bg = _rxState == "go"
        ? const Color(0xFF70EE9C).withOpacity(0.25)
        : (_rxState == "waiting" ? const Color(0xFFFF4D6D).withOpacity(0.2) : const Color(0xFFF1F7FF));
    return GlassCard(
      padding: const EdgeInsets.all(16),
      child: Column(
        children: [
          Text(_rxStatus, style: const TextStyle(color: Color(0xFF0F172A), fontSize: 15, fontWeight: FontWeight.bold)),
          const SizedBox(height: 4),
          Text("Best: ${_rxBestMs ?? '--'} ms", style: const TextStyle(color: Color(0xFF8892B0), fontFamily: 'monospace')),
          const SizedBox(height: 12),
          GestureDetector(
            onTap: _tapReflex,
            child: Container(
              width: double.infinity,
              height: 100,
              decoration: BoxDecoration(color: bg, borderRadius: BorderRadius.circular(12), border: Border.all(color: const Color(0xFF2563EB))),
              alignment: Alignment.center,
              child: Text(_rxPadLabel, style: const TextStyle(color: Color(0xFF0F172A), fontWeight: FontWeight.bold, fontSize: 16)),
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildSimonCard() {
    const labels = ["CYN", "RED", "BLU", "YLW"];
    const colors = [Color(0xFF2563EB), Color(0xFFFF4D6D), Color(0xFF4EA8DE), Color(0xFFFFD166)];
    return GlassCard(
      padding: const EdgeInsets.all(16),
      child: Column(
        children: [
          Text(_simonStatus, style: const TextStyle(color: Color(0xFF0F172A), fontSize: 15, fontWeight: FontWeight.bold)),
          const SizedBox(height: 4),
          Text("Round: ${_simonSeq.length}", style: const TextStyle(color: Color(0xFF8892B0), fontFamily: 'monospace')),
          const SizedBox(height: 12),
          GridView.count(
            shrinkWrap: true,
            physics: const NeverScrollableScrollPhysics(),
            crossAxisCount: 2,
            childAspectRatio: 1.8,
            crossAxisSpacing: 8,
            mainAxisSpacing: 8,
            children: List.generate(4, (i) {
              final lit = _simonLit == i;
              return GestureDetector(
                onTap: () => _tapSimon(i),
                child: Container(
                  decoration: BoxDecoration(
                    color: colors[i].withOpacity(lit ? 0.55 : 0.16),
                    borderRadius: BorderRadius.circular(10),
                    border: Border.all(color: colors[i], width: lit ? 2 : 1),
                  ),
                  alignment: Alignment.center,
                  child: Text(labels[i], style: const TextStyle(color: Color(0xFF0F172A), fontWeight: FontWeight.bold)),
                ),
              );
            }),
          ),
          const SizedBox(height: 10),
          ElevatedButton(onPressed: _startSimon, child: const Text("Start Simon")),
        ],
      ),
    );
  }

  Widget _buildBlackjackCard() {
    final ps = _bjPlayer.fold(0, (a, b) => a + b);
    final ds = _bjDealer.fold(0, (a, b) => a + b);
    return GlassCard(
      padding: const EdgeInsets.all(16),
      child: Column(
        children: [
          Text(_bjStatus, style: const TextStyle(color: Color(0xFF0F172A), fontSize: 15, fontWeight: FontWeight.bold)),
          const SizedBox(height: 8),
          Text("You: $_bjPlayer = $ps", style: const TextStyle(color: Color(0xFF2563EB), fontFamily: 'monospace')),
          Text("Buddy: ${_bjOver ? '$_bjDealer = $ds' : '[${_bjDealer.first}, ?]'}", style: const TextStyle(color: Color(0xFF8892B0), fontFamily: 'monospace')),
          const SizedBox(height: 12),
          Row(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              ElevatedButton(
                onPressed: _bjOver ? null : () => setState(() {
                  _bjPlayer.add(_drawCard());
                  final s = _bjPlayer.fold(0, (a, b) => a + b);
                  if (s > 21) { _bjOver = true; _bjStatus = "Bust ($s)! Buddy Wins"; _react("LOSE"); }
                  else if (s == 21) { _bjOver = true; _bjStatus = "21! You Win!"; _react("WIN"); }
                  else { _react("THINK"); }
                }),
                child: const Text("Hit"),
              ),
              const SizedBox(width: 10),
              ElevatedButton(
                onPressed: _bjOver ? null : () => setState(() {
                  while (_bjDealer.fold(0, (a, b) => a + b) < 17) _bjDealer.add(_drawCard());
                  _bjOver = true;
                  final p = _bjPlayer.fold(0, (a, b) => a + b);
                  final d = _bjDealer.fold(0, (a, b) => a + b);
                  if (d > 21 || p > d) { _bjStatus = "You Win! ($p vs $d)"; _react("WIN"); }
                  else if (p == d) { _bjStatus = "Push / Draw ($p)"; _react("DRAW"); }
                  else { _bjStatus = "Buddy Wins ($d vs $p)"; _react("LOSE"); }
                }),
                child: const Text("Stand"),
              ),
            ],
          ),
          TextButton(onPressed: () => setState(() { _initBlackjack(); _react("NORMAL"); }), child: const Text("New Hand")),
        ],
      ),
    );
  }

  Widget _buildMathCard() {
    return GlassCard(
      padding: const EdgeInsets.all(16),
      child: Column(
        children: [
          Text(_mathStatus, style: const TextStyle(color: Color(0xFF0F172A), fontSize: 16, fontWeight: FontWeight.bold)),
          const SizedBox(height: 4),
          Text("Score: $_mathScore | Time: ${_mathTime}s", style: const TextStyle(color: Color(0xFF8892B0), fontFamily: 'monospace')),
          const SizedBox(height: 12),
          Row(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              SizedBox(
                width: 90,
                child: TextField(
                  controller: _mathCtrl,
                  keyboardType: TextInputType.number,
                  style: const TextStyle(color: Color(0xFF0F172A)),
                  onSubmitted: (_) => _submitMath(),
                  decoration: const InputDecoration(hintText: "Ans", hintStyle: TextStyle(color: Color(0xFF5A647E))),
                ),
              ),
              const SizedBox(width: 10),
              ElevatedButton(onPressed: _submitMath, child: const Text("Submit")),
            ],
          ),
          const SizedBox(height: 8),
          ElevatedButton(onPressed: _startMath, child: const Text("Start Sprint")),
        ],
      ),
    );
  }

  Widget _buildDiceCard() {
    return GlassCard(
      padding: const EdgeInsets.all(16),
      child: Column(
        children: [
          Text(_diceStatus, style: const TextStyle(color: Color(0xFF0F172A), fontSize: 14, fontWeight: FontWeight.bold)),
          const SizedBox(height: 6),
          Text("Wins: $_diceW | Losses: $_diceL", style: const TextStyle(color: Color(0xFF8892B0), fontFamily: 'monospace')),
          const SizedBox(height: 14),
          ElevatedButton(onPressed: _rollDice, child: const Text("Roll 2D6")),
        ],
      ),
    );
  }

  Widget _buildWhackCard() {
    return GlassCard(
      padding: const EdgeInsets.all(14),
      child: Column(
        children: [
          Text(_whackStatus, style: const TextStyle(color: Color(0xFF0F172A), fontSize: 15, fontWeight: FontWeight.bold)),
          const SizedBox(height: 4),
          Text("Hits: $_whackHits | Time: ${_whackTime}s", style: const TextStyle(color: Color(0xFF8892B0), fontFamily: 'monospace')),
          const SizedBox(height: 12),
          GridView.builder(
            shrinkWrap: true,
            physics: const NeverScrollableScrollPhysics(),
            gridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(
              crossAxisCount: 3, crossAxisSpacing: 8, mainAxisSpacing: 8, childAspectRatio: 1.4,
            ),
            itemCount: 9,
            itemBuilder: (_, i) {
              final lit = _whackRunning && _whackTarget == i;
              return GestureDetector(
                onTap: () {
                  if (!_whackRunning || _whackTarget != i) return;
                  setState(() {
                    _whackHits++;
                    _whackTarget = _rng.nextInt(9);
                  });
                },
                child: Container(
                  decoration: BoxDecoration(
                    color: lit ? const Color(0xFF2563EB).withOpacity(0.24) : const Color(0xFFF1F7FF),
                    borderRadius: BorderRadius.circular(10),
                    border: Border.all(color: lit ? const Color(0xFF2563EB) : const Color(0xFFDBEAFE)),
                  ),
                  alignment: Alignment.center,
                  child: Text(lit ? "HIT" : "--", style: TextStyle(color: lit ? const Color(0xFF2563EB) : const Color(0xFF5A647E), fontWeight: FontWeight.bold)),
                ),
              );
            },
          ),
          const SizedBox(height: 10),
          ElevatedButton(onPressed: _startWhack, child: const Text("Start 15s")),
        ],
      ),
    );
  }

  Widget _buildScoreTile(String label, int score, Color color) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 10),
      decoration: BoxDecoration(
        color: const Color(0xFFFFFFFF).withOpacity(0.8),
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: color.withOpacity(0.3), width: 1),
      ),
      child: Column(
        children: [
          Text(label, style: TextStyle(color: color, fontSize: 11, fontWeight: FontWeight.bold)),
          const SizedBox(height: 4),
          Text("$score", style: const TextStyle(color: Color(0xFF0F172A), fontSize: 18, fontWeight: FontWeight.bold)),
        ],
      ),
    );
  }
}
