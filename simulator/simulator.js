// ==========================================================================
// Smart Buddy Keychain — Hardware Simulator & Mobile Companion Engine
// ESP32-C3 SuperMini + BLE GATT + 128x64 OLED + 1-Bit Animation Pipeline
// ==========================================================================

// --- State Machine & Hardware Constants ---
const SCREEN_WIDTH = 128;
const SCREEN_HEIGHT = 64;

const SCREENS = {
  CLOCK: 0,
  WEATHER: 1,
  SPOTIFY: 2,
  PET: 3,
  CUSTOM_ANIM: 4,
};

const MOODS = {
  HAPPY: 'HAPPY',
  NORMAL: 'NORMAL',
  SLEEPY: 'SLEEPY',
  LONELY: 'LONELY',
  SAD: 'SAD',
  DIZZY: 'DIZZY',
  THINKING: 'THINKING',
  WIN: 'WIN',
  LOSE: 'LOSE',
  DRAW: 'DRAW',
};

const MAGIC_8_BALL = [
  "YES DEFINITELY!",
  "MOST LIKELY",
  "SIGNS POINT YES",
  "ASK AGAIN LATER",
  "DON'T COUNT ON IT",
  "OUTLOOK GOOD",
  "MY REPLY IS NO",
  "ABSOLUTELY YES!"
];

// --- Hardware State (ESP32-C3) ---
const espState = {
  currentScreen: SCREENS.CLOCK,
  mood: MOODS.HAPPY,
  baselineMood: MOODS.HAPPY,
  tempMoodUntil: 0,
  batteryPercent: 95,
  bleConnected: false,
  isSleeping: false,
  inactivitySec: 15,
  lastActivity: Date.now(),
  
  // Per-screen data
  timeEpoch: Math.floor(Date.now() / 1000),
  lastEpochSync: Date.now(),
  weatherTemp: 24,
  weatherCond: 'Sunny',
  spotifyTrack: 'Starboy',
  spotifyArtist: 'The Weeknd',
  spotifyPlaying: true,
  spotifyScrollOffset: 0,
  
  // Modals
  nudgeMessage: '',
  nudgeExpiry: 0,
  magic8Message: '',
  magic8Expiry: 0,
  
  // LittleFS & Animations
  flashUsedBytes: 348160,
  flashTotalBytes: 2516582, // ~2.4 MB
  customAnimation: null, // [frames array]
  customAnimFrame: 0,
  customAnimFps: 12,
  lastAnimTick: 0,
};

// --- Web Audio Haptics Synthesizer ---
let audioCtx = null;
function playHapticTone(type) {
  try {
    if (!audioCtx) {
      audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    }
    if (audioCtx.state === 'suspended') {
      audioCtx.resume();
    }

    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.connect(gain);
    gain.connect(audioCtx.destination);

    const now = audioCtx.currentTime;

    if (type === 'click') {
      osc.frequency.setValueAtTime(160, now);
      gain.gain.setValueAtTime(0.3, now);
      gain.gain.exponentialRampToValueAtTime(0.01, now + 0.04);
      osc.start(now);
      osc.stop(now + 0.04);
    } else if (type === 'double_click') {
      osc.frequency.setValueAtTime(200, now);
      gain.gain.setValueAtTime(0.3, now);
      gain.gain.exponentialRampToValueAtTime(0.01, now + 0.04);
      osc.start(now);
      osc.stop(now + 0.04);

      setTimeout(() => {
        if (!audioCtx) return;
        const o2 = audioCtx.createOscillator();
        const g2 = audioCtx.createGain();
        o2.connect(g2);
        g2.connect(audioCtx.destination);
        const t2 = audioCtx.currentTime;
        o2.frequency.setValueAtTime(240, t2);
        g2.gain.setValueAtTime(0.35, t2);
        g2.gain.exponentialRampToValueAtTime(0.01, t2 + 0.04);
        o2.start(t2);
        o2.stop(t2 + 0.04);
      }, 70);
    } else if (type === 'nudge') {
      // Two distinct buzzes
      osc.frequency.setValueAtTime(140, now);
      gain.gain.setValueAtTime(0.4, now);
      gain.gain.exponentialRampToValueAtTime(0.01, now + 0.16);
      osc.start(now);
      osc.stop(now + 0.16);

      setTimeout(() => {
        if (!audioCtx) return;
        const o2 = audioCtx.createOscillator();
        const g2 = audioCtx.createGain();
        o2.connect(g2);
        g2.connect(audioCtx.destination);
        const t2 = audioCtx.currentTime;
        o2.frequency.setValueAtTime(150, t2);
        g2.gain.setValueAtTime(0.45, t2);
        g2.gain.exponentialRampToValueAtTime(0.01, t2 + 0.18);
        o2.start(t2);
        o2.stop(t2 + 0.18);
      }, 220);
    } else if (type === 'chirp') {
      osc.frequency.setValueAtTime(180, now);
      osc.frequency.exponentialRampToValueAtTime(320, now + 0.12);
      gain.gain.setValueAtTime(0.35, now);
      gain.gain.exponentialRampToValueAtTime(0.01, now + 0.12);
      osc.start(now);
      osc.stop(now + 0.12);
    } else if (type === 'groan') {
      osc.frequency.setValueAtTime(260, now);
      osc.frequency.exponentialRampToValueAtTime(130, now + 0.18);
      gain.gain.setValueAtTime(0.3, now);
      gain.gain.exponentialRampToValueAtTime(0.01, now + 0.18);
      osc.start(now);
      osc.stop(now + 0.18);
    }
  } catch (e) {
    // Audio not allowed yet by user gesture
  }
}

function triggerHaptic(patternName) {
  const visualizer = document.getElementById('hapticVisualizer');
  const hapticText = document.getElementById('hapticText');
  visualizer.classList.add('vibrating');
  hapticText.textContent = `Haptic: ${patternName}`;

  if (patternName === 'CLICK') playHapticTone('click');
  else if (patternName === 'DOUBLE_CLICK') playHapticTone('double_click');
  else if (patternName === 'NUDGE') playHapticTone('nudge');
  else if (patternName === 'HAPPY') playHapticTone('chirp');
  else if (patternName === 'SAD') playHapticTone('groan');
  else playHapticTone('click');

  setTimeout(() => {
    visualizer.classList.remove('vibrating');
    hapticText.textContent = 'Haptic: Idle';
  }, 400);
}

// --- Serial Monitor Logging ---
function logSerial(msg, type = 'info') {
  const container = document.getElementById('serialLogs');
  if (!container) return;
  const line = document.createElement('div');
  const ts = new Date().toISOString().substring(11, 19);
  line.textContent = `[${ts}] ${msg}`;
  if (type === 'cmd') line.className = 'log-cmd';
  if (type === 'err') line.className = 'log-err';
  container.appendChild(line);
  container.scrollTop = container.scrollHeight;
}

// --- Reset Inactivity Timer ---
function resetInactivity() {
  espState.lastActivity = Date.now();
  if (espState.isSleeping) {
    wakeFromSleep();
  }
}

function enterDeepSleep() {
  espState.isSleeping = true;
  document.getElementById('sleepOverlay').classList.add('active');
  document.getElementById('powerModeVal').textContent = 'Deep Sleep (<18µA)';
  logSerial('[SYSTEM] Inactivity timeout (15s). Powering OFF OLED & entering Deep Sleep...');
}

function wakeFromSleep() {
  espState.isSleeping = false;
  document.getElementById('sleepOverlay').classList.remove('active');
  document.getElementById('powerModeVal').textContent = 'Active (80MHz)';
  triggerHaptic('CLICK');
  logSerial('[SYSTEM] Wakeup detected on GPIO! Display powered ON.');
}

// --- 128x64 OLED Pixel Graphics Pipeline ---
const oledCanvas = document.getElementById('oledCanvas');
const oledCtx = oledCanvas.getContext('2d');
const virtualOledCanvas = document.getElementById('virtualOledCanvas');
const virtualCtx = virtualOledCanvas.getContext('2d');

function renderOled() {
  if (espState.isSleeping) return;

  // Clear to OLED pitch black
  oledCtx.fillStyle = '#050709';
  oledCtx.fillRect(0, 0, SCREEN_WIDTH, SCREEN_HEIGHT);

  // If a modal is active, overlay it
  const now = Date.now();
  if (espState.nudgeExpiry > now) {
    renderNudgeModal();
  } else if (espState.magic8Expiry > now) {
    renderMagic8Modal();
  } else {
    // Normal Screens
    switch (espState.currentScreen) {
      case SCREENS.CLOCK:
        renderClockScreen();
        break;
      case SCREENS.WEATHER:
        renderWeatherScreen();
        break;
      case SCREENS.SPOTIFY:
        renderSpotifyScreen();
        break;
      case SCREENS.PET:
        renderPetScreen();
        break;
      case SCREENS.CUSTOM_ANIM:
        renderCustomAnimScreen();
        break;
    }
  }

  // Mirror to Virtual Phone Canvas
  virtualCtx.clearRect(0, 0, SCREEN_WIDTH, SCREEN_HEIGHT);
  virtualCtx.drawImage(oledCanvas, 0, 0);
}

// Top Status Bar (8px height)
function drawStatusBar() {
  oledCtx.strokeStyle = '#00F5D4';
  oledCtx.lineWidth = 1;
  oledCtx.beginPath();
  oledCtx.moveTo(0, 9);
  oledCtx.lineTo(128, 9);
  oledCtx.stroke();

  // Bluetooth Icon
  if (espState.bleConnected) {
    oledCtx.fillStyle = '#00F5D4';
    oledCtx.font = '7px monospace';
    oledCtx.fillText('BT', 2, 7);
  }

  // Mood String
  oledCtx.fillStyle = '#00F5D4';
  oledCtx.font = 'bold 7px monospace';
  oledCtx.fillText(espState.mood, 22, 7);

  // Battery Pill
  const bx = 104;
  const by = 2;
  oledCtx.strokeRect(bx, by, 18, 6);
  oledCtx.fillRect(bx + 18, by + 1, 2, 4); // Nipple
  const fillW = Math.round((espState.batteryPercent / 100) * 14);
  oledCtx.fillRect(bx + 2, by + 1.5, fillW, 3);
}

function renderClockScreen() {
  drawStatusBar();

  const now = new Date(Date.now() + (espState.timeEpoch * 1000 - espState.lastEpochSync));
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  const ss = String(now.getSeconds()).padStart(2, '0');

  // Big Digital Clock
  oledCtx.fillStyle = '#00F5D4';
  oledCtx.font = 'bold 24px monospace';
  oledCtx.fillText(`${hh}:${mm}`, 12, 38);

  oledCtx.font = '10px monospace';
  oledCtx.fillText(`:${ss}`, 88, 28);

  // Date
  const days = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
  const months = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
  const dateStr = `${days[now.getDay()]}, ${now.getDate()} ${months[now.getMonth()]}`;

  oledCtx.font = '9px monospace';
  oledCtx.fillText(dateStr, 24, 54);
}

function renderWeatherScreen() {
  drawStatusBar();

  const cx = 32;
  const cy = 34;

  oledCtx.strokeStyle = '#00F5D4';
  oledCtx.fillStyle = '#00F5D4';
  oledCtx.lineWidth = 1;

  if (espState.weatherCond.includes('Sun') || espState.weatherCond.includes('Clear')) {
    // Sun & rays
    oledCtx.beginPath();
    oledCtx.arc(cx, cy, 9, 0, Math.PI * 2);
    oledCtx.stroke();
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      const x1 = cx + Math.cos(a) * 11;
      const y1 = cy + Math.sin(a) * 11;
      const x2 = cx + Math.cos(a) * 15;
      const y2 = cy + Math.sin(a) * 15;
      oledCtx.beginPath();
      oledCtx.moveTo(x1, y1);
      oledCtx.lineTo(x2, y2);
      oledCtx.stroke();
    }
  } else if (espState.weatherCond.includes('Rain')) {
    // Rain Cloud
    oledCtx.beginPath();
    oledCtx.roundRect(cx - 10, cy - 8, 20, 12, 4);
    oledCtx.stroke();
    oledCtx.beginPath();
    oledCtx.moveTo(cx - 6, cy + 6);
    oledCtx.lineTo(cx - 10, cy + 12);
    oledCtx.moveTo(cx + 2, cy + 6);
    oledCtx.lineTo(cx - 2, cy + 12);
    oledCtx.stroke();
  } else {
    // Cloud
    oledCtx.beginPath();
    oledCtx.arc(cx - 4, cy - 2, 7, 0, Math.PI * 2);
    oledCtx.arc(cx + 4, cy - 2, 6, 0, Math.PI * 2);
    oledCtx.fill();
  }

  // Temp & Condition text
  oledCtx.font = 'bold 16px monospace';
  oledCtx.fillText(`${espState.weatherTemp}°C`, 64, 32);

  oledCtx.font = '9px monospace';
  oledCtx.fillText(espState.weatherCond, 64, 48);
}

function renderSpotifyScreen() {
  drawStatusBar();

  // Spotify Header
  oledCtx.fillStyle = '#00F5D4';
  oledCtx.font = '9px monospace';
  oledCtx.fillText('SPOTIFY', 4, 18);

  // Play / Pause Icon
  if (espState.spotifyPlaying) {
    oledCtx.beginPath();
    oledCtx.moveTo(114, 11);
    oledCtx.lineTo(122, 15);
    oledCtx.lineTo(114, 19);
    oledCtx.fill();
  } else {
    oledCtx.fillRect(114, 11, 3, 8);
    oledCtx.fillRect(119, 11, 3, 8);
  }

  oledCtx.beginPath();
  oledCtx.moveTo(0, 22);
  oledCtx.lineTo(128, 22);
  oledCtx.stroke();

  // Scrolling Track Title Marquee
  const fullTrackText = espState.spotifyTrack;
  const trackW = fullTrackText.length * 7;
  if (espState.spotifyPlaying && trackW > 110) {
    espState.spotifyScrollOffset = (espState.spotifyScrollOffset + 0.8) % (trackW + 20);
  } else {
    espState.spotifyScrollOffset = 0;
  }

  oledCtx.save();
  oledCtx.rect(4, 26, 120, 14);
  oledCtx.clip();
  oledCtx.font = 'bold 10px monospace';
  oledCtx.fillText(fullTrackText, 4 - espState.spotifyScrollOffset, 36);
  oledCtx.restore();

  // Artist
  oledCtx.font = '9px monospace';
  oledCtx.fillText(`by ${espState.spotifyArtist}`, 4, 48);

  // Fake playback progress bar
  oledCtx.strokeRect(4, 56, 120, 4);
  const prog = ((Date.now() / 250) % 116);
  oledCtx.fillRect(6, 57, espState.spotifyPlaying ? prog : 40, 2);
}

function renderPetScreen() {
  drawStatusBar();
  const tick = Date.now();
  const cx = 64;
  const cy = 38;

  oledCtx.strokeStyle = '#00F5D4';
  oledCtx.fillStyle = '#00F5D4';
  oledCtx.lineWidth = 1;

  // Pet body container
  oledCtx.strokeRect(cx - 22, cy - 14, 44, 28);

  switch (espState.mood) {
    case MOODS.HAPPY:
    case MOODS.WIN: {
      // ^ ^ Eyes
      oledCtx.beginPath();
      oledCtx.moveTo(cx - 14, cy - 4); oledCtx.lineTo(cx - 10, cy - 8); oledCtx.lineTo(cx - 6, cy - 4);
      oledCtx.moveTo(cx + 6, cy - 4); oledCtx.lineTo(cx + 10, cy - 8); oledCtx.lineTo(cx + 14, cy - 4);
      oledCtx.stroke();
      // Open smile :D
      oledCtx.beginPath();
      oledCtx.arc(cx, cy + 2, 4, 0, Math.PI);
      oledCtx.stroke();
      // Floating heart
      oledCtx.font = '8px monospace';
      oledCtx.fillText('♥', cx + 24, cy - 6 - ((tick / 200) % 4));
      break;
    }
    case MOODS.SAD:
    case MOODS.LOSE: {
      // Circle eyes & frown
      oledCtx.beginPath();
      oledCtx.arc(cx - 10, cy - 4, 3, 0, Math.PI * 2);
      oledCtx.arc(cx + 10, cy - 4, 3, 0, Math.PI * 2);
      oledCtx.fill();
      oledCtx.beginPath();
      oledCtx.arc(cx, cy + 8, 4, Math.PI, Math.PI * 2);
      oledCtx.stroke();
      // Tear
      const tearY = cy + ((tick / 200) % 8);
      oledCtx.fillRect(cx - 12, tearY, 2, 2);
      break;
    }
    case MOODS.SLEEPY: {
      // - - Closed eyes
      oledCtx.beginPath();
      oledCtx.moveTo(cx - 14, cy - 4); oledCtx.lineTo(cx - 6, cy - 4);
      oledCtx.moveTo(cx + 6, cy - 4); oledCtx.lineTo(cx + 14, cy - 4);
      oledCtx.stroke();
      // Rising Zzz
      const zStep = Math.floor((tick / 350) % 3);
      oledCtx.font = '9px monospace';
      if (zStep >= 0) oledCtx.fillText('z', cx + 18, cy - 6);
      if (zStep >= 1) oledCtx.fillText('Z', cx + 24, cy - 12);
      if (zStep >= 2) oledCtx.fillText('Z', cx + 30, cy - 18);
      break;
    }
    case MOODS.DIZZY: {
      // @ @ Spiral/Cross eyes
      oledCtx.strokeRect(cx - 14, cy - 7, 8, 8);
      oledCtx.fillRect(cx - 11, cy - 4, 2, 2);
      oledCtx.strokeRect(cx + 6, cy - 7, 8, 8);
      oledCtx.fillRect(cx + 9, cy - 4, 2, 2);
      // Wavy mouth
      oledCtx.beginPath();
      oledCtx.moveTo(cx - 6, cy + 4);
      oledCtx.lineTo(cx - 2, cy + 2);
      oledCtx.lineTo(cx + 2, cy + 6);
      oledCtx.lineTo(cx + 6, cy + 4);
      oledCtx.stroke();
      break;
    }
    case MOODS.THINKING: {
      // Squint eye + normal eye
      oledCtx.beginPath();
      oledCtx.arc(cx - 10, cy - 4, 3, 0, Math.PI * 2);
      oledCtx.fill();
      oledCtx.beginPath();
      oledCtx.moveTo(cx + 6, cy - 4); oledCtx.lineTo(cx + 14, cy - 4);
      oledCtx.stroke();
      // Thought bubble dots
      oledCtx.fillRect(cx + 20, cy - 8, 2, 2);
      oledCtx.fillRect(cx + 25, cy - 13, 3, 3);
      break;
    }
    default: {
      // Normal blinking eyes
      const blink = (Math.floor(tick / 150) % 25 === 0);
      if (blink) {
        oledCtx.beginPath();
        oledCtx.moveTo(cx - 14, cy - 4); oledCtx.lineTo(cx - 6, cy - 4);
        oledCtx.moveTo(cx + 6, cy - 4); oledCtx.lineTo(cx + 14, cy - 4);
        oledCtx.stroke();
      } else {
        oledCtx.beginPath();
        oledCtx.arc(cx - 10, cy - 4, 3, 0, Math.PI * 2);
        oledCtx.arc(cx + 10, cy - 4, 3, 0, Math.PI * 2);
        oledCtx.fill();
      }
      oledCtx.beginPath();
      oledCtx.moveTo(cx - 4, cy + 4); oledCtx.lineTo(cx + 4, cy + 4);
      oledCtx.stroke();
      break;
    }
  }
}

function renderCustomAnimScreen() {
  if (espState.customAnimation && espState.customAnimation.length > 0) {
    const now = Date.now();
    const interval = 1000 / espState.customAnimFps;
    if (now - espState.lastAnimTick >= interval) {
      espState.lastAnimTick = now;
      espState.customAnimFrame = (espState.customAnimFrame + 1) % espState.customAnimation.length;
    }
    const frame = espState.customAnimation[espState.customAnimFrame];
    draw1BitFrame(frame);
  } else {
    drawStatusBar();
    oledCtx.fillStyle = '#00F5D4';
    oledCtx.font = '10px monospace';
    oledCtx.fillText('No Custom GIF', 24, 34);
    oledCtx.font = '8px monospace';
    oledCtx.fillText('Flash from Studio', 18, 48);
  }
}

function renderNudgeModal() {
  oledCtx.fillStyle = '#000';
  oledCtx.fillRect(8, 6, 112, 52);
  oledCtx.strokeStyle = '#FF4D6D';
  oledCtx.strokeRect(8, 6, 112, 52);

  oledCtx.fillStyle = '#FF4D6D';
  oledCtx.font = 'bold 9px monospace';
  oledCtx.fillText('♥ FRIEND NUDGE!', 14, 18);

  oledCtx.strokeStyle = '#FF4D6D';
  oledCtx.beginPath();
  oledCtx.moveTo(14, 22); oledCtx.lineTo(114, 22);
  oledCtx.stroke();

  oledCtx.fillStyle = '#FFF';
  oledCtx.font = '9px monospace';
  oledCtx.fillText(espState.nudgeMessage.substring(0, 16), 14, 36);
  if (espState.nudgeMessage.length > 16) {
    oledCtx.fillText(espState.nudgeMessage.substring(16, 32), 14, 48);
  }
}

function renderMagic8Modal() {
  oledCtx.fillStyle = '#000';
  oledCtx.fillRect(8, 6, 112, 52);
  oledCtx.strokeStyle = '#00F5D4';
  oledCtx.strokeRect(8, 6, 112, 52);

  oledCtx.fillStyle = '#00F5D4';
  oledCtx.font = 'bold 9px monospace';
  oledCtx.fillText('MAGIC 8-BALL:', 14, 18);

  oledCtx.strokeStyle = '#00F5D4';
  oledCtx.beginPath();
  oledCtx.moveTo(14, 22); oledCtx.lineTo(114, 22);
  oledCtx.stroke();

  oledCtx.fillStyle = '#FFF';
  oledCtx.font = '9px monospace';
  oledCtx.fillText(espState.magic8Message, 14, 38);
}

function draw1BitFrame(pixelArray) {
  oledCtx.fillStyle = '#00F5D4';
  for (let y = 0; y < 64; y++) {
    for (let x = 0; x < 128; x++) {
      if (pixelArray[y * 128 + x]) {
        oledCtx.fillRect(x, y, 1, 1);
      }
    }
  }
}

// --- Interactive Hardware Triggers ---
let touchStartTime = 0;
let lastTouchRelease = 0;
let touchTapCount = 0;
let touchTimer = null;

const touchBtn = document.getElementById('touchBtn');
const shakeBtn = document.getElementById('shakeBtn');

touchBtn.addEventListener('mousedown', () => {
  resetInactivity();
  touchStartTime = Date.now();
  touchBtn.classList.add('active');
});

touchBtn.addEventListener('mouseup', () => {
  touchBtn.classList.remove('active');
  const pressDuration = Date.now() - touchStartTime;

  if (pressDuration >= 1500) {
    // Long Press -> Deep Sleep
    logSerial('[INPUT] GPIO 0 Long Press (>1.5s) -> Sleep toggle');
    enterDeepSleep();
    return;
  }

  touchTapCount++;
  lastTouchRelease = Date.now();

  clearTimeout(touchTimer);
  touchTimer = setTimeout(() => {
    if (touchTapCount >= 2) {
      // Double Tap -> Pet Buddy
      logSerial('[INPUT] GPIO 0 Double Tap -> Pet buddy (Happy reaction)');
      espState.mood = MOODS.HAPPY;
      espState.currentScreen = SCREENS.PET;
      updateActiveScreenBadge();
      triggerHaptic('HAPPY');
    } else if (touchTapCount === 1) {
      // Single Tap -> Cycle Screen
      espState.currentScreen = (espState.currentScreen + 1) % 5;
      updateActiveScreenBadge();
      logSerial(`[INPUT] GPIO 0 Single Tap -> Switch Screen to: ${getScreenName(espState.currentScreen)}`);
      triggerHaptic('CLICK');
    }
    touchTapCount = 0;
  }, 280);
});

shakeBtn.addEventListener('click', () => {
  resetInactivity();
  const keychain = document.getElementById('keychainBody');
  keychain.classList.add('shaking');
  shakeBtn.classList.add('active');
  setTimeout(() => {
    keychain.classList.remove('shaking');
    shakeBtn.classList.remove('active');
  }, 400);

  triggerHaptic('DOUBLE_CLICK');
  logSerial('[INPUT] GPIO 1 Shake detected (SW-520D switch)!');

  if (espState.currentScreen === SCREENS.PET) {
    espState.mood = MOODS.DIZZY;
    setTimeout(() => { espState.mood = espState.baselineMood; }, 3500);
  } else {
    // Magic 8-Ball
    const ans = MAGIC_8_BALL[Math.floor(Math.random() * MAGIC_8_BALL.length)];
    espState.magic8Message = ans;
    espState.magic8Expiry = Date.now() + 4500;
  }

  // Notify BLE status
  if (espState.bleConnected) {
    logSerial('[BLE STATUS] Notify -> EVT:SHAKE');
  }
});

function getScreenName(screenId) {
  switch (screenId) {
    case SCREENS.CLOCK: return 'SCREEN_CLOCK';
    case SCREENS.WEATHER: return 'SCREEN_WEATHER';
    case SCREENS.SPOTIFY: return 'SCREEN_SPOTIFY';
    case SCREENS.PET: return 'SCREEN_PET';
    case SCREENS.CUSTOM_ANIM: return 'SCREEN_CUSTOM_ANIM';
    default: return 'UNKNOWN';
  }
}

function updateActiveScreenBadge() {
  document.getElementById('activeScreenVal').textContent = getScreenName(espState.currentScreen);
}

// Clear Serial Logs button
document.getElementById('clearSerialBtn').addEventListener('click', () => {
  document.getElementById('serialLogs').innerHTML = '';
});

// --- Inactivity Loop ---
setInterval(() => {
  if (espState.isSleeping) {
    document.getElementById('sleepTimerBadge').textContent = 'Sleeping (Deep Sleep)';
    return;
  }

  const elapsedSec = Math.floor((Date.now() - espState.lastActivity) / 1000);
  const remaining = Math.max(0, espState.inactivitySec - elapsedSec);
  document.getElementById('sleepTimerBadge').textContent = `Sleep in: ${remaining}s`;

  if (remaining === 0 && !espState.bleConnected) {
    enterDeepSleep();
  }
}, 1000);

// ==========================================================================
// FLUTTER COMPANION APP REPLICA LOGIC
// ==========================================================================

// --- Navigation Tabs ---
const navItems = document.querySelectorAll('.nav-item');
const tabPanes = document.querySelectorAll('.tab-pane');

navItems.forEach(item => {
  item.addEventListener('click', () => {
    navItems.forEach(n => n.classList.remove('active'));
    tabPanes.forEach(p => p.classList.remove('active'));

    item.classList.add('active');
    const tabId = item.getAttribute('data-tab');
    document.getElementById(tabId).classList.add('active');
  });
});

// --- BLE Connection Simulation ---
const blePill = document.getElementById('blePill');
const blePillText = document.getElementById('blePillText');
const headerBleBadge = document.getElementById('headerBleBadge');

blePill.addEventListener('click', () => {
  resetInactivity();
  if (espState.bleConnected) {
    // Disconnect
    espState.bleConnected = false;
    blePill.classList.remove('connected');
    blePillText.textContent = 'Scan & Pair';
    headerBleBadge.textContent = 'BLE: Advertising';
    logSerial('[BLE] Client Disconnected. Restarting Advertising...');
  } else {
    // Connecting flow
    blePillText.textContent = 'Connecting...';
    logSerial('[BLE] Connecting to SmartBuddy-Key (19B10000-...)...');

    setTimeout(() => {
      espState.bleConnected = true;
      blePill.classList.add('connected');
      blePillText.textContent = 'Connected';
      headerBleBadge.textContent = 'BLE: Connected';
      triggerHaptic('CLICK');
      logSerial('[BLE] GATT Server Connected! MTU negotiated: 512');
      // Sync clock
      const ts = Math.floor(Date.now() / 1000);
      handleBleCommand(`TIME:${ts}`);
    }, 700);
  }
});

// --- BLE Command Dispatcher ---
function handleBleCommand(cmd) {
  resetInactivity();
  logSerial(`[BLE CMD] >> ${cmd}`, 'cmd');

  if (cmd.startsWith('TIME:')) {
    espState.timeEpoch = parseInt(cmd.substring(5));
    espState.lastEpochSync = Date.now();
  } else if (cmd.startsWith('WEATH:')) {
    const parts = cmd.substring(6).split('|');
    espState.weatherTemp = parseInt(parts[0]);
    espState.weatherCond = parts[1];
    espState.currentScreen = SCREENS.WEATHER;
    updateActiveScreenBadge();
  } else if (cmd.startsWith('SPOT:')) {
    const parts = cmd.substring(5).split('|');
    espState.spotifyTrack = parts[0];
    espState.spotifyArtist = parts[1];
    espState.spotifyPlaying = (parts[2] === 'PLAY');
    espState.spotifyScrollOffset = 0;
    espState.currentScreen = SCREENS.SPOTIFY;
    updateActiveScreenBadge();
  } else if (cmd.startsWith('REACT:')) {
    const rx = cmd.substring(6);
    document.getElementById('arcadeReactionCode').textContent = `REACT:${rx}`;
    const emojiMap = { THINK: '🤔', WIN: '🏆', LOSE: '💀', DRAW: '🤝', NORMAL: '😊' };
    document.getElementById('arcadeReactionEmoji').textContent = emojiMap[rx] || '😊';

    if (rx === 'THINK') {
      espState.mood = MOODS.THINKING;
      triggerHaptic('CLICK');
    } else if (rx === 'WIN') {
      espState.mood = MOODS.WIN;
      triggerHaptic('HAPPY');
    } else if (rx === 'LOSE') {
      espState.mood = MOODS.LOSE;
      triggerHaptic('SAD');
    } else if (rx === 'DRAW') {
      espState.mood = MOODS.DRAW;
      triggerHaptic('DOUBLE_CLICK');
    }
    espState.currentScreen = SCREENS.PET;
    updateActiveScreenBadge();
  } else if (cmd.startsWith('NUDGE:')) {
    const note = cmd.substring(6);
    espState.nudgeMessage = note;
    espState.nudgeExpiry = Date.now() + 6000;
    triggerHaptic('NUDGE');
  } else if (cmd.startsWith('PLAY:')) {
    espState.currentScreen = SCREENS.CUSTOM_ANIM;
    updateActiveScreenBadge();
  }
}

// --- Quick Mood Buttons ---
const moodChips = document.querySelectorAll('.mood-chip');
moodChips.forEach(chip => {
  chip.addEventListener('click', () => {
    moodChips.forEach(c => c.classList.remove('active'));
    chip.classList.add('active');
    const mood = chip.getAttribute('data-mood');
    espState.mood = mood;
    espState.baselineMood = mood;
    handleBleCommand(`REACT:${mood === 'HAPPY' ? 'WIN' : (mood === 'SAD' ? 'LOSE' : 'THINK')}`);
  });
});

// --- Spotify Simulator Chips ---
const testChips = document.querySelectorAll('.test-chip');
testChips.forEach(chip => {
  chip.addEventListener('click', () => {
    const track = chip.getAttribute('data-track');
    const artist = chip.getAttribute('data-artist');
    document.getElementById('spotifyTrackTitle').textContent = track;
    document.getElementById('spotifyTrackArtist').textContent = artist;
    handleBleCommand(`SPOT:${track}|${artist}|PLAY`);
  });
});

// --- Open-Meteo Weather Sync ---
document.getElementById('syncWeatherBtn').addEventListener('click', async () => {
  const btn = document.getElementById('syncWeatherBtn');
  btn.textContent = 'Syncing...';
  try {
    const res = await fetch('https://api.open-meteo.com/v1/forecast?latitude=37.7749&longitude=-122.4194&current_weather=true');
    const data = await res.json();
    const temp = Math.round(data.current_weather.temperature);
    const cond = data.current_weather.weathercode === 0 ? 'Clear & Sunny' : 'Partly Cloudy';

    document.getElementById('weatherTempVal').textContent = `${temp}°C`;
    document.getElementById('weatherCondVal').textContent = cond;
    handleBleCommand(`WEATH:${temp}|${cond}`);
  } catch (e) {
    // Fallback if offline
    document.getElementById('weatherTempVal').textContent = '22°C';
    document.getElementById('weatherCondVal').textContent = 'Sunny (Sim)';
    handleBleCommand('WEATH:22|Sunny');
  }
  btn.textContent = '🔄 Sync Live';
});

// --- Send Nudge Button ---
document.getElementById('sendNudgeBtn').addEventListener('click', () => {
  const input = document.getElementById('nudgeInput');
  const msg = input.value.trim() || 'Thinking of you! 💖';
  handleBleCommand(`NUDGE:${msg}`);
  input.value = '';
});

// ==========================================================================
// GIF STUDIO & 1-BIT ENCODER
// ==========================================================================
const studioCanvas = document.getElementById('studioCanvas');
const studioCtx = studioCanvas.getContext('2d');
let studioFrames = [];
let studioFrameIdx = 0;
let studioPlaying = true;
let studioFps = 12;

function generateSampleFrames(type) {
  const frames = [];
  const numFrames = 16;

  for (let f = 0; f < numFrames; f++) {
    const frame = new Array(128 * 64).fill(false);
    const phase = (f * 2 * Math.PI) / numFrames;

    if (type === 'heart') {
      const scale = 1.3 + 0.3 * Math.sin(phase);
      const cx = 64;
      const cy = 30;
      for (let t = 0; t < Math.PI * 2; t += 0.02) {
        const hx = 16 * Math.pow(Math.sin(t), 3);
        const hy = -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t));
        const px = Math.round(cx + hx * scale);
        const py = Math.round(cy + hy * scale);
        if (px >= 0 && px < 128 && py >= 0 && py < 64) {
          frame[py * 128 + px] = true;
        }
      }
    } else if (type === 'cat') {
      const cx = 64;
      const cy = 34 + Math.round(Math.sin(phase) * 6);
      // Cat head
      for (let y = cy - 14; y <= cy + 14; y++) {
        for (let x = cx - 18; x <= cx + 18; x++) {
          if (Math.hypot(x - cx, y - cy) < 16) frame[y * 128 + x] = true;
        }
      }
      // Ears
      for (let i = 0; i < 8; i++) {
        frame[(cy - 14 - i) * 128 + (cx - 14 + i)] = true;
        frame[(cy - 14 - i) * 128 + (cx + 14 - i)] = true;
      }
    } else {
      // Ghost
      const cx = 64;
      const cy = 32 + Math.round(Math.sin(phase) * 4);
      for (let y = cy - 16; y <= cy + 16; y++) {
        for (let x = cx - 14; x <= cx + 14; x++) {
          if (Math.hypot(x - cx, y - cy) < 14) frame[y * 128 + x] = true;
        }
      }
    }
    frames.push(frame);
  }
  return frames;
}

studioFrames = generateSampleFrames('heart');
espState.customAnimation = studioFrames;

function renderStudioCanvas() {
  if (studioFrames.length === 0) return;
  studioCtx.fillStyle = '#050709';
  studioCtx.fillRect(0, 0, 128, 64);

  const frame = studioFrames[studioFrameIdx];
  studioCtx.fillStyle = '#00F5D4';
  for (let y = 0; y < 64; y++) {
    for (let x = 0; x < 128; x++) {
      if (frame[y * 128 + x]) {
        studioCtx.fillRect(x, y, 1, 1);
      }
    }
  }

  document.getElementById('frameScrubber').value = studioFrameIdx;
  document.getElementById('frameCounter').textContent = `${studioFrameIdx + 1}/${studioFrames.length}`;
}

setInterval(() => {
  if (studioPlaying && studioFrames.length > 0) {
    studioFrameIdx = (studioFrameIdx + 1) % studioFrames.length;
    renderStudioCanvas();
  }
}, 1000 / studioFps);

document.getElementById('studioPlayBtn').addEventListener('click', (e) => {
  studioPlaying = !studioPlaying;
  e.target.textContent = studioPlaying ? '⏸' : '▶';
});

document.getElementById('frameScrubber').addEventListener('input', (e) => {
  studioFrameIdx = parseInt(e.target.value);
  renderStudioCanvas();
});

document.getElementById('fpsSlider').addEventListener('input', (e) => {
  studioFps = parseInt(e.target.value);
  espState.customAnimFps = studioFps;
  document.getElementById('fpsVal').textContent = `${studioFps} FPS`;
});

const sampleBtns = document.querySelectorAll('.sample-btn');
sampleBtns.forEach(btn => {
  btn.addEventListener('click', () => {
    sampleBtns.forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    const type = btn.getAttribute('data-sample');
    studioFrames = generateSampleFrames(type);
    studioFrameIdx = 0;
    renderStudioCanvas();
  });
});

// Flash to Keychain (streams binary chunks over DATA_CHAR)
document.getElementById('flashToKeychainBtn').addEventListener('click', () => {
  resetInactivity();
  const btn = document.getElementById('flashToKeychainBtn');
  const wrap = document.getElementById('uploadProgressWrap');
  const fill = document.getElementById('uploadProgress');
  const pct = document.getElementById('uploadPercent');

  btn.disabled = true;
  wrap.style.display = 'block';

  logSerial('[DATA_CHAR] START:sample_heart.bin|16388', 'cmd');
  let currentPct = 0;

  const interval = setInterval(() => {
    currentPct += 15;
    if (currentPct > 100) currentPct = 100;
    fill.style.width = `${currentPct}%`;
    pct.textContent = `${currentPct}%`;

    if (currentPct >= 100) {
      clearInterval(interval);
      logSerial('[DATA_CHAR] END (Binary payload complete)', 'cmd');
      logSerial('[BLE STATUS] Notify -> UPLOAD:OK');
      triggerHaptic('DOUBLE_CLICK');

      espState.customAnimation = studioFrames;
      espState.customAnimFrame = 0;
      espState.currentScreen = SCREENS.CUSTOM_ANIM;
      updateActiveScreenBadge();

      setTimeout(() => {
        btn.disabled = false;
        wrap.style.display = 'none';
        fill.style.width = '0%';
      }, 1000);
    }
  }, 120);
});

// ==========================================================================
// ARCADE: TIC-TAC-TOE GAME ENGINE
// ==========================================================================
let board = Array(9).fill('');
let playerTurn = true;
let gameOver = false;
let userWins = 0;
let aiWins = 0;
let ties = 0;

const cells = document.querySelectorAll('.cell');
const gameStatus = document.getElementById('gameStatus');

cells.forEach(cell => {
  cell.addEventListener('click', () => {
    const idx = parseInt(cell.getAttribute('data-idx'));
    if (board[idx] !== '' || !playerTurn || gameOver) return;

    // Player Move (X)
    board[idx] = 'X';
    cell.textContent = 'X';
    cell.classList.add('x-cell');
    playerTurn = false;

    if (checkWinner('X')) {
      gameOver = true;
      userWins++;
      document.getElementById('userScore').textContent = userWins;
      gameStatus.textContent = 'You Win! 🎉';
      handleBleCommand('REACT:WIN');
      return;
    }

    if (!board.includes('')) {
      gameOver = true;
      ties++;
      document.getElementById('tieScore').textContent = ties;
      gameStatus.textContent = "It's a Draw! 🤝";
      handleBleCommand('REACT:DRAW');
      return;
    }

    // AI Turn (O) with deliberate thinking delay
    gameStatus.textContent = 'Buddy is thinking...';
    handleBleCommand('REACT:THINK');

    setTimeout(() => {
      makeAiMove();
    }, 600);
  });
});

function makeAiMove() {
  const move = findBestMove();
  if (move !== -1) {
    board[move] = 'O';
    const c = document.querySelector(`.cell[data-idx="${move}"]`);
    c.textContent = 'O';
    c.classList.add('o-cell');
    playerTurn = true;

    if (checkWinner('O')) {
      gameOver = true;
      aiWins++;
      document.getElementById('aiScore').textContent = aiWins;
      gameStatus.textContent = 'Buddy Wins! 🤖';
      handleBleCommand('REACT:LOSE');
      return;
    }

    if (!board.includes('')) {
      gameOver = true;
      ties++;
      document.getElementById('tieScore').textContent = ties;
      gameStatus.textContent = "It's a Draw! 🤝";
      handleBleCommand('REACT:DRAW');
      return;
    }

    gameStatus.textContent = 'Your Turn (X)';
    handleBleCommand('REACT:NORMAL');
  }
}

function findBestMove() {
  // 1. Can AI win?
  for (let i = 0; i < 9; i++) {
    if (board[i] === '') {
      board[i] = 'O';
      if (checkWinner('O')) { board[i] = ''; return i; }
      board[i] = '';
    }
  }
  // 2. Can Player win next? Block it!
  for (let i = 0; i < 9; i++) {
    if (board[i] === '') {
      board[i] = 'X';
      if (checkWinner('X')) { board[i] = ''; return i; }
      board[i] = '';
    }
  }
  // 3. Take center
  if (board[4] === '') return 4;
  // 4. Random available
  const avail = [];
  for (let i = 0; i < 9; i++) if (board[i] === '') avail.push(i);
  return avail.length > 0 ? avail[Math.floor(Math.random() * avail.length)] : -1;
}

function checkWinner(p) {
  const lines = [
    [0,1,2], [3,4,5], [6,7,8],
    [0,3,6], [1,4,7], [2,5,8],
    [0,4,8], [2,4,6]
  ];
  return lines.some(l => board[l[0]] === p && board[l[1]] === p && board[l[2]] === p);
}

document.getElementById('resetGameBtn').addEventListener('click', () => {
  board = Array(9).fill('');
  playerTurn = true;
  gameOver = false;
  gameStatus.textContent = 'Your Turn (X)';
  cells.forEach(c => {
    c.textContent = '';
    c.className = 'cell';
  });
  handleBleCommand('REACT:NORMAL');
});

// --- Main Animation / Render Loop (60 FPS) ---
function loop() {
  renderOled();
  requestAnimationFrame(loop);
}

// Initial Boot Sequence
logSerial('========================================');
logSerial('  SMART BUDDY KEYCHAIN (ESP32-C3)       ');
logSerial('========================================');
logSerial('[SYSTEM] CPU Frequency: 80 MHz');
logSerial('[SYSTEM] Wi-Fi permanently OFF (0 mA)');
logSerial('[STORAGE] LittleFS Mounted: 348160 / 2516582 bytes');
logSerial('[DISPLAY] SSD1306 128x64 OLED Initialized (I2C 6, 7)');
logSerial('[INPUT] TTP223 Touch (GPIO 0) & SW-520D Shake (GPIO 1) Ready');
logSerial('[BLE] GATT Server Advertising: SmartBuddy-Key');

requestAnimationFrame(loop);
