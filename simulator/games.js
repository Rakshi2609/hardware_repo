// ==========================================================================
// ARCADE: 10 MINI-GAMES CONTROLLER (ZERO EMOJI, LIVE KEYCHAIN REACTIONS)
// ==========================================================================
(function () {
  const selector = document.getElementById('arcadeGameSelector');
  const tttPanel = document.getElementById('tttGamePanel');
  const miniPanel = document.getElementById('miniGamePanel');
  if (!selector || !tttPanel || !miniPanel) return;

  let activeTimers = [];
  function clearTimers() {
    activeTimers.forEach((id) => {
      clearTimeout(id);
      clearInterval(id);
    });
    activeTimers = [];
  }

  function react(type) {
    if (typeof handleCommand === 'function') {
      handleCommand(`REACT:${type}`);
    }
  }

  // --- 2. Rock Paper Scissors ---
  let rpsScore = { w: 0, l: 0, d: 0 };
  function renderRps() {
    miniPanel.innerHTML = `
      <div class="game-status" id="rpsStatus">Choose Rock, Paper, or Scissors</div>
      <div class="arcade-stat-line" id="rpsScoreLine">W: ${rpsScore.w} | D: ${rpsScore.d} | L: ${rpsScore.l}</div>
      <div class="arcade-btn-row">
        <button class="arcade-choice-btn" data-move="ROCK">ROCK</button>
        <button class="arcade-choice-btn" data-move="PAPER">PAPER</button>
        <button class="arcade-choice-btn" data-move="SCISSORS">SCISSORS</button>
      </div>
    `;
    const opts = ['ROCK', 'PAPER', 'SCISSORS'];
    miniPanel.querySelectorAll('[data-move]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const user = btn.getAttribute('data-move');
        const ai = opts[Math.floor(Math.random() * 3)];
        let msg = '';
        if (user === ai) {
          rpsScore.d++;
          msg = `Draw! Both chose ${user}`;
          react('DRAW');
        } else if (
          (user === 'ROCK' && ai === 'SCISSORS') ||
          (user === 'PAPER' && ai === 'ROCK') ||
          (user === 'SCISSORS' && ai === 'PAPER')
        ) {
          rpsScore.w++;
          msg = `You Win! ${user} beats ${ai}`;
          react('WIN');
        } else {
          rpsScore.l++;
          msg = `Buddy Wins! ${ai} beats ${user}`;
          react('LOSE');
        }
        document.getElementById('rpsStatus').textContent = msg;
        document.getElementById('rpsScoreLine').textContent =
          `W: ${rpsScore.w} | D: ${rpsScore.d} | L: ${rpsScore.l}`;
      });
    });
  }

  // --- 3. Number Guess (1-50) ---
  function renderGuess() {
    let target = Math.floor(Math.random() * 50) + 1;
    let tries = 0;
    let done = false;
    miniPanel.innerHTML = `
      <div class="game-status" id="guessStatus">Guess Buddy's number (1 to 50)</div>
      <div class="arcade-stat-line" id="guessTries">Attempts: 0</div>
      <div class="arcade-btn-row">
        <input type="number" id="guessInput" class="arcade-input" min="1" max="50" placeholder="1-50">
        <button class="arcade-choice-btn accent" id="guessBtn">Check</button>
      </div>
      <button class="action-btn reset-game-btn" id="guessResetBtn">New Number</button>
    `;
    const check = () => {
      if (done) return;
      const val = parseInt(document.getElementById('guessInput').value, 10);
      if (Number.isNaN(val) || val < 1 || val > 50) {
        document.getElementById('guessStatus').textContent = 'Enter a number from 1 to 50';
        return;
      }
      tries++;
      document.getElementById('guessTries').textContent = `Attempts: ${tries}`;
      if (val === target) {
        done = true;
        document.getElementById('guessStatus').textContent = `Correct! ${target} in ${tries} tries`;
        react('WIN');
      } else if (val < target) {
        document.getElementById('guessStatus').textContent = `Higher than ${val}`;
        react('THINK');
      } else {
        document.getElementById('guessStatus').textContent = `Lower than ${val}`;
        react('THINK');
      }
    };
    document.getElementById('guessBtn').addEventListener('click', check);
    document.getElementById('guessInput').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') check();
    });
    document.getElementById('guessResetBtn').addEventListener('click', () => {
      react('NORMAL');
      renderGuess();
    });
  }

  // --- 4. Memory Match (4x3) ---
  function renderMemory() {
    const deck = ['A', 'A', 'B', 'B', 'C', 'C', 'D', 'D', 'E', 'E', 'F', 'F']
      .sort(() => Math.random() - 0.5);
    let open = [];
    let matched = new Set();
    let moves = 0;
    let locked = false;

    miniPanel.innerHTML = `
      <div class="game-status" id="memStatus">Match all 6 pairs</div>
      <div class="arcade-stat-line" id="memMoves">Moves: 0 | Pairs: 0/6</div>
      <div class="memory-grid" id="memGrid">
        ${deck.map((_, i) => `<button class="mem-card" data-idx="${i}">?</button>`).join('')}
      </div>
      <button class="action-btn reset-game-btn" id="memResetBtn">Shuffle</button>
    `;

    miniPanel.querySelectorAll('.mem-card').forEach((card) => {
      card.addEventListener('click', () => {
        const idx = parseInt(card.getAttribute('data-idx'), 10);
        if (locked || matched.has(idx) || open.includes(idx)) return;
        open.push(idx);
        card.textContent = deck[idx];
        card.classList.add('open');

        if (open.length === 2) {
          moves++;
          const [a, b] = open;
          const cards = miniPanel.querySelectorAll('.mem-card');
          if (deck[a] === deck[b]) {
            matched.add(a);
            matched.add(b);
            cards[a].classList.add('matched');
            cards[b].classList.add('matched');
            open = [];
            if (matched.size === 12) {
              document.getElementById('memStatus').textContent = `Cleared in ${moves} moves!`;
              react('WIN');
            } else {
              react('THINK');
            }
          } else {
            locked = true;
            const tid = setTimeout(() => {
              cards[a].textContent = '?';
              cards[b].textContent = '?';
              cards[a].classList.remove('open');
              cards[b].classList.remove('open');
              open = [];
              locked = false;
            }, 550);
            activeTimers.push(tid);
          }
          document.getElementById('memMoves').textContent =
            `Moves: ${moves} | Pairs: ${matched.size / 2}/6`;
        }
      });
    });

    document.getElementById('memResetBtn').addEventListener('click', () => {
      clearTimers();
      react('NORMAL');
      renderMemory();
    });
  }

  // --- 5. Reflex / Reaction Timer ---
  function renderReaction() {
    let state = 'idle'; // idle | waiting | go
    let goTime = 0;
    let bestMs = null;

    miniPanel.innerHTML = `
      <div class="game-status" id="rxStatus">Tap pad to start reflex test</div>
      <div class="arcade-stat-line" id="rxBest">Best: -- ms</div>
      <button class="reaction-pad" id="rxPad">START TEST</button>
    `;

    const pad = document.getElementById('rxPad');
    const status = document.getElementById('rxStatus');
    pad.addEventListener('click', () => {
      if (state === 'idle') {
        clearTimers();
        state = 'waiting';
        pad.className = 'reaction-pad waiting';
        pad.textContent = 'WAIT FOR GREEN...';
        status.textContent = 'Hold steady...';
        react('THINK');
        const delay = 1200 + Math.floor(Math.random() * 2000);
        const tid = setTimeout(() => {
          state = 'go';
          goTime = performance.now();
          pad.className = 'reaction-pad go';
          pad.textContent = 'TAP NOW!';
          status.textContent = 'GO!';
        }, delay);
        activeTimers.push(tid);
      } else if (state === 'waiting') {
        clearTimers();
        state = 'idle';
        pad.className = 'reaction-pad';
        pad.textContent = 'TOO EARLY - RETRY';
        status.textContent = 'False start!';
        react('LOSE');
      } else if (state === 'go') {
        const ms = Math.round(performance.now() - goTime);
        state = 'idle';
        pad.className = 'reaction-pad';
        pad.textContent = `${ms} ms (Tap to Retry)`;
        status.textContent = ms < 300 ? 'Fast reflex!' : 'Nice! Try faster';
        if (bestMs === null || ms < bestMs) bestMs = ms;
        document.getElementById('rxBest').textContent = `Best: ${bestMs} ms`;
        react(ms < 350 ? 'WIN' : 'DRAW');
      }
    });
  }

  // --- 6. Simon Says ---
  function renderSimon() {
    let seq = [];
    let userIdx = 0;
    let locked = true;

    miniPanel.innerHTML = `
      <div class="game-status" id="simonStatus">Press Start to watch sequence</div>
      <div class="arcade-stat-line" id="simonRound">Round: 0</div>
      <div class="simon-grid">
        <button class="simon-pad" data-pad="0">CYN</button>
        <button class="simon-pad" data-pad="1">RED</button>
        <button class="simon-pad" data-pad="2">BLU</button>
        <button class="simon-pad" data-pad="3">YLW</button>
      </div>
      <button class="action-btn reset-game-btn" id="simonStartBtn">Start Simon</button>
    `;

    const pads = miniPanel.querySelectorAll('.simon-pad');
    const flashPad = (i) => {
      pads[i].classList.add('lit');
      const tid = setTimeout(() => pads[i].classList.remove('lit'), 320);
      activeTimers.push(tid);
    };

    const nextRound = () => {
      locked = true;
      userIdx = 0;
      seq.push(Math.floor(Math.random() * 4));
      document.getElementById('simonRound').textContent = `Round: ${seq.length}`;
      document.getElementById('simonStatus').textContent = 'Watch Buddy...';
      react('THINK');

      seq.forEach((p, step) => {
        const tid = setTimeout(() => flashPad(p), 500 * (step + 1));
        activeTimers.push(tid);
      });
      const unlockTid = setTimeout(() => {
        locked = false;
        document.getElementById('simonStatus').textContent = 'Your turn!';
      }, 500 * (seq.length + 1));
      activeTimers.push(unlockTid);
    };

    pads.forEach((pad) => {
      pad.addEventListener('click', () => {
        if (locked) return;
        const p = parseInt(pad.getAttribute('data-pad'), 10);
        flashPad(p);
        if (p !== seq[userIdx]) {
          locked = true;
          document.getElementById('simonStatus').textContent = `Wrong! Reached Round ${seq.length}`;
          react('LOSE');
          seq = [];
          return;
        }
        userIdx++;
        if (userIdx === seq.length) {
          locked = true;
          document.getElementById('simonStatus').textContent = 'Nice! Next round...';
          react('WIN');
          const tid = setTimeout(nextRound, 700);
          activeTimers.push(tid);
        }
      });
    });

    document.getElementById('simonStartBtn').addEventListener('click', () => {
      clearTimers();
      seq = [];
      nextRound();
    });
  }

  // --- 7. Blackjack 21 Lite ---
  function renderBlackjack() {
    const draw = () => Math.min(10, Math.floor(Math.random() * 13) + 1);
    let player = [draw(), draw()];
    let dealer = [draw(), draw()];
    let over = false;
    const sum = (arr) => arr.reduce((a, b) => a + b, 0);

    const updateUi = (msg, reveal) => {
      const pSum = sum(player);
      const dSum = sum(dealer);
      miniPanel.innerHTML = `
        <div class="game-status">${msg}</div>
        <div class="arcade-stat-line">You: [${player.join(', ')}] = ${pSum}</div>
        <div class="arcade-stat-line">Buddy: ${reveal ? `[${dealer.join(', ')}] = ${dSum}` : `[${dealer[0]}, ?]`}</div>
        <div class="arcade-btn-row">
          <button class="arcade-choice-btn accent" id="bjHitBtn" ${over ? 'disabled' : ''}>Hit</button>
          <button class="arcade-choice-btn" id="bjStandBtn" ${over ? 'disabled' : ''}>Stand</button>
        </div>
        <button class="action-btn reset-game-btn" id="bjNewBtn">New Hand</button>
      `;
      document.getElementById('bjHitBtn').addEventListener('click', () => {
        if (over) return;
        player.push(draw());
        const ps = sum(player);
        if (ps > 21) {
          over = true;
          react('LOSE');
          updateUi(`Bust (${ps})! Buddy Wins`, true);
        } else if (ps === 21) {
          over = true;
          react('WIN');
          updateUi('21! You Win!', true);
        } else {
          react('THINK');
          updateUi('Hit or Stand?', false);
        }
      });
      document.getElementById('bjStandBtn').addEventListener('click', () => {
        if (over) return;
        while (sum(dealer) < 17) dealer.push(draw());
        over = true;
        const ps = sum(player);
        const ds = sum(dealer);
        if (ds > 21 || ps > ds) {
          react('WIN');
          updateUi(`You Win! (${ps} vs ${ds})`, true);
        } else if (ps === ds) {
          react('DRAW');
          updateUi(`Push / Draw (${ps})`, true);
        } else {
          react('LOSE');
          updateUi(`Buddy Wins (${ds} vs ${ps})`, true);
        }
      });
      document.getElementById('bjNewBtn').addEventListener('click', () => {
        react('NORMAL');
        renderBlackjack();
      });
    };
    updateUi('Hit or Stand?', false);
  }

  // --- 8. Math Sprint (15s) ---
  function renderMath() {
    let score = 0;
    let timeLeft = 15;
    let a = 0, b = 0, ans = 0;
    let running = false;

    const nextQ = () => {
      a = Math.floor(Math.random() * 15) + 2;
      b = Math.floor(Math.random() * 15) + 2;
      ans = a + b;
      const qEl = document.getElementById('mathQ');
      if (qEl) qEl.textContent = `${a} + ${b} = ?`;
      const inp = document.getElementById('mathInput');
      if (inp) { inp.value = ''; inp.focus(); }
    };

    miniPanel.innerHTML = `
      <div class="game-status" id="mathQ">Press Start for 15s Math Sprint</div>
      <div class="arcade-stat-line" id="mathStat">Score: 0 | Time: 15s</div>
      <div class="arcade-btn-row">
        <input type="number" id="mathInput" class="arcade-input" placeholder="Ans">
        <button class="arcade-choice-btn accent" id="mathSubBtn">Submit</button>
      </div>
      <button class="action-btn reset-game-btn" id="mathStartBtn">Start Sprint</button>
    `;

    const submit = () => {
      if (!running) return;
      const v = parseInt(document.getElementById('mathInput').value, 10);
      if (v === ans) {
        score++;
        react('WIN');
      } else {
        react('THINK');
      }
      document.getElementById('mathStat').textContent = `Score: ${score} | Time: ${timeLeft}s`;
      nextQ();
    };

    document.getElementById('mathSubBtn').addEventListener('click', submit);
    document.getElementById('mathInput').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') submit();
    });
    document.getElementById('mathStartBtn').addEventListener('click', () => {
      clearTimers();
      score = 0;
      timeLeft = 15;
      running = true;
      document.getElementById('mathStat').textContent = `Score: 0 | Time: 15s`;
      nextQ();
      const iv = setInterval(() => {
        timeLeft--;
        const statEl = document.getElementById('mathStat');
        if (statEl) statEl.textContent = `Score: ${score} | Time: ${timeLeft}s`;
        if (timeLeft <= 0) {
          clearInterval(iv);
          running = false;
          const qEl = document.getElementById('mathQ');
          if (qEl) qEl.textContent = `Time Up! Final Score: ${score}`;
          react(score >= 5 ? 'WIN' : 'DRAW');
        }
      }, 1000);
      activeTimers.push(iv);
    });
  }

  // --- 9. Dice Duel ---
  function renderDice() {
    let wins = 0, losses = 0;
    miniPanel.innerHTML = `
      <div class="game-status" id="diceStatus">Roll 2 dice against Buddy</div>
      <div class="arcade-stat-line" id="diceScore">Wins: 0 | Losses: 0</div>
      <button class="arcade-choice-btn accent" id="diceRollBtn">Roll 2D6</button>
    `;
    document.getElementById('diceRollBtn').addEventListener('click', () => {
      const u1 = Math.floor(Math.random() * 6) + 1;
      const u2 = Math.floor(Math.random() * 6) + 1;
      const b1 = Math.floor(Math.random() * 6) + 1;
      const b2 = Math.floor(Math.random() * 6) + 1;
      const ut = u1 + u2;
      const bt = b1 + b2;
      if (ut > bt) {
        wins++;
        document.getElementById('diceStatus').textContent = `You Win! [${u1}+${u2}=${ut}] vs [${b1}+${b2}=${bt}]`;
        react('WIN');
      } else if (ut < bt) {
        losses++;
        document.getElementById('diceStatus').textContent = `Buddy Wins! [${b1}+${b2}=${bt}] vs [${u1}+${u2}=${ut}]`;
        react('LOSE');
      } else {
        document.getElementById('diceStatus').textContent = `Draw! Both rolled ${ut}`;
        react('DRAW');
      }
      document.getElementById('diceScore').textContent = `Wins: ${wins} | Losses: ${losses}`;
    });
  }

  // --- 10. Whack-a-Pixel (15s) ---
  function renderWhack() {
    let score = 0;
    let timeLeft = 15;
    let activeIdx = -1;
    let running = false;

    miniPanel.innerHTML = `
      <div class="game-status" id="whackStatus">Tap LIT pixel as fast as you can</div>
      <div class="arcade-stat-line" id="whackStat">Hits: 0 | Time: 15s</div>
      <div class="whack-grid">
        ${Array.from({ length: 9 }, (_, i) => `<button class="whack-cell" data-w="${i}">--</button>`).join('')}
      </div>
      <button class="action-btn reset-game-btn" id="whackStartBtn">Start 15s</button>
    `;

    const cells = miniPanel.querySelectorAll('.whack-cell');
    const spawn = () => {
      cells.forEach((c) => { c.classList.remove('active-target'); c.textContent = '--'; });
      activeIdx = Math.floor(Math.random() * 9);
      cells[activeIdx].classList.add('active-target');
      cells[activeIdx].textContent = 'HIT';
    };

    cells.forEach((c) => {
      c.addEventListener('click', () => {
        if (!running) return;
        const idx = parseInt(c.getAttribute('data-w'), 10);
        if (idx === activeIdx) {
          score++;
          document.getElementById('whackStat').textContent = `Hits: ${score} | Time: ${timeLeft}s`;
          spawn();
        }
      });
    });

    document.getElementById('whackStartBtn').addEventListener('click', () => {
      clearTimers();
      score = 0;
      timeLeft = 15;
      running = true;
      document.getElementById('whackStatus').textContent = 'Go!';
      document.getElementById('whackStat').textContent = 'Hits: 0 | Time: 15s';
      spawn();
      const iv = setInterval(() => {
        timeLeft--;
        const stat = document.getElementById('whackStat');
        if (stat) stat.textContent = `Hits: ${score} | Time: ${timeLeft}s`;
        if (timeLeft <= 0) {
          clearInterval(iv);
          running = false;
          cells.forEach((c) => { c.classList.remove('active-target'); c.textContent = '--'; });
          document.getElementById('whackStatus').textContent = `Finished! ${score} hits`;
          react(score >= 12 ? 'WIN' : 'DRAW');
        }
      }, 1000);
      activeTimers.push(iv);
    });
  }

  const renderers = {
    rps: renderRps,
    guess: renderGuess,
    memory: renderMemory,
    reaction: renderReaction,
    simon: renderSimon,
    blackjack: renderBlackjack,
    math: renderMath,
    dice: renderDice,
    whack: renderWhack,
  };

  selector.querySelectorAll('.game-pill').forEach((btn) => {
    btn.addEventListener('click', () => {
      clearTimers();
      const game = btn.getAttribute('data-game');
      selector.querySelectorAll('.game-pill').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      react('NORMAL');

      if (game === 'ttt') {
        tttPanel.style.display = 'block';
        miniPanel.style.display = 'none';
      } else {
        tttPanel.style.display = 'none';
        miniPanel.style.display = 'flex';
        if (renderers[game]) renderers[game]();
      }
    });
  });
})();
