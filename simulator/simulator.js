// ==========================================================================
// Smart Buddy Keychain — Web OLED Controller, Simulator & Interactive Demo
// Supports:
//   1. Simulation Mode (virtual 128x64 OLED + audio haptics)
//   2. Live Hardware Mode via Web Bluetooth (BLE GATT) AND USB Serial Bridge
//   3. Guided Auto Demo across all features
// ==========================================================================

const SCREEN_WIDTH = 128;
const SCREEN_HEIGHT = 64;

const SERVICE_UUID = '19b10000-e8f2-537e-4f6c-d104768a1214';
const CMD_CHAR_UUID = '19b10001-e8f2-537e-4f6c-d104768a1214';
const DATA_CHAR_UUID = '19b10002-e8f2-537e-4f6c-d104768a1214';
const STATUS_CHAR_UUID = '19b10003-e8f2-537e-4f6c-d104768a1214';

const SCREENS = {
  CLOCK: 0,
  WEATHER: 1,
  SPOTIFY: 2,
  PET: 3,
  CUSTOM_ANIM: 4,
};

const SCREEN_NAMES = ['CLOCK', 'WEATHER', 'SPOTIFY', 'PET', 'ANIM'];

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
  LOVE: 'LOVE',
  COOL: 'COOL',
  EXCITED: 'EXCITED',
  WINK: 'WINK',
  ANGRY: 'ANGRY',
  SURPRISED: 'SURPRISED',
};

const MAGIC_8_BALL = [
  'YES DEFINITELY!',
  'MOST LIKELY',
  'SIGNS POINT YES',
  'ASK AGAIN LATER',
  "DON'T COUNT ON IT",
  'OUTLOOK GOOD',
  'MY REPLY IS NO',
  'ABSOLUTELY YES!',
];

// --- Application & Hardware State ---
const espState = {
  controlMode: 'live', // 'live' | 'simulation'
  usbConnected: false,
  bleConnected: false,
  espAutoCycle: true,
  demoRunning: false,

  currentScreen: SCREENS.CLOCK,
  mood: MOODS.HAPPY,
  baselineMood: MOODS.HAPPY,
  batteryPercent: 95,
  isSleeping: false,
  lastActivity: Date.now(),

  timeEpoch: Math.floor(Date.now() / 1000),
  lastEpochSync: Date.now(),
  weatherTemp: 24,
  weatherCond: 'Sunny',
  spotifyTrack: 'Starboy',
  spotifyArtist: 'The Weeknd',
  spotifyPlaying: true,
  spotifyScrollOffset: 0,

  nudgeMessage: '',
  nudgeExpiry: 0,
  magic8Message: '',
  magic8Expiry: 0,

  customAnimation: null,
  customAnimName: 'sample_heart.bin',
  customAnimFrame: 0,
  customAnimFps: 12,
  lastAnimTick: 0,
};

function buildTimeCommand() {
  const ts = Math.floor(Date.now() / 1000);
  const tzOffsetSec = -new Date().getTimezoneOffset() * 60;
  return `TIME:${ts}|${tzOffsetSec}`;
}
let bleDevice = null;
let bleCmdChar = null;
let bleDataChar = null;
let bleStatusChar = null;

// --- Web Audio Haptics Synthesizer ---
let audioCtx = null;
function playHapticTone(type) {
  try {
    if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === 'suspended') audioCtx.resume();
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    const now = audioCtx.currentTime;

    if (type === 'click') {
      osc.frequency.setValueAtTime(160, now);
      gain.gain.setValueAtTime(0.25, now);
      gain.gain.exponentialRampToValueAtTime(0.01, now + 0.04);
      osc.start(now);
      osc.stop(now + 0.04);
    } else if (type === 'double_click') {
      osc.frequency.setValueAtTime(200, now);
      gain.gain.setValueAtTime(0.25, now);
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
        g2.gain.setValueAtTime(0.3, t2);
        g2.gain.exponentialRampToValueAtTime(0.01, t2 + 0.04);
        o2.start(t2);
        o2.stop(t2 + 0.04);
      }, 70);
    } else if (type === 'nudge') {
      osc.frequency.setValueAtTime(140, now);
      gain.gain.setValueAtTime(0.35, now);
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
        g2.gain.setValueAtTime(0.4, t2);
        g2.gain.exponentialRampToValueAtTime(0.01, t2 + 0.18);
        o2.start(t2);
        o2.stop(t2 + 0.18);
      }, 220);
    } else if (type === 'chirp') {
      osc.frequency.setValueAtTime(180, now);
      osc.frequency.exponentialRampToValueAtTime(320, now + 0.12);
      gain.gain.setValueAtTime(0.3, now);
      gain.gain.exponentialRampToValueAtTime(0.01, now + 0.12);
      osc.start(now);
      osc.stop(now + 0.12);
    } else if (type === 'groan') {
      osc.frequency.setValueAtTime(260, now);
      osc.frequency.exponentialRampToValueAtTime(130, now + 0.18);
      gain.gain.setValueAtTime(0.25, now);
      gain.gain.exponentialRampToValueAtTime(0.01, now + 0.18);
      osc.start(now);
      osc.stop(now + 0.18);
    }
  } catch (e) {
    // Ignore autoplay restrictions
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
const seenServerLogs = new Set();
function logSerial(msg, type = 'info') {
  const container = document.getElementById('serialLogs');
  if (!container) return;
  const line = document.createElement('div');
  const ts = new Date().toISOString().substring(11, 19);
  line.textContent = msg.startsWith('[') && msg.charAt(3) === ':' ? msg : `[${ts}] ${msg}`;
  if (type === 'cmd') line.className = 'log-cmd';
  if (type === 'err') line.className = 'log-err';
  container.appendChild(line);
  while (container.children.length > 150) {
    container.removeChild(container.firstChild);
  }
  container.scrollTop = container.scrollHeight;
}

// --- Hardware Transport Layer (Web Bluetooth + USB Serial Bridge) ---
async function sendToHardware(cmd) {
  if (espState.controlMode !== 'live') return;

  // 1. Web Bluetooth GATT (wireless)
  if (espState.bleConnected && bleCmdChar) {
    try {
      const encoded = new TextEncoder().encode(cmd);
      await bleCmdChar.writeValue(encoded);
      logSerial(`[BLE TX] ${cmd}`, 'cmd');
    } catch (err) {
      logSerial(`[BLE TX ERR] ${err.message}`, 'err');
    }
  }

  // 2. USB Serial Hardware Bridge (/api/cmd -> /dev/ttyACM0)
  if (espState.usbConnected) {
    try {
      await fetch('/api/cmd', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ cmd }),
      });
    } catch (err) {
      // Non-fatal if server offline
    }
  }
}

async function pollUsbBridgeStatus() {
  try {
    const res = await fetch('/api/status');
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const data = await res.json();
    espState.usbConnected = Boolean(data.usbConnected);

    const usbBadge = document.getElementById('usbBridgeBadge');
    if (espState.usbConnected) {
      usbBadge.innerHTML = `<span>USB:</span> ${data.port}`;
      usbBadge.classList.add('connected');
      usbBadge.classList.remove('disconnected');
    } else {
      usbBadge.innerHTML = '<span>USB:</span> Offline';
      usbBadge.classList.add('disconnected');
      usbBadge.classList.remove('connected');
    }

    if (laptopMediaSyncEnabled && data.media && data.media.title) {
      const m = data.media;
      const key = `${m.title}|${m.artist}|${m.playing}`;
      if (key !== lastLaptopMediaKey) {
        lastLaptopMediaKey = key;
        handleCommand(`SPOT:${m.title}|${m.artist}|${m.playing ? 'PLAY' : 'PAUSE'}`, false);
        logSerial(`[LAPTOP MEDIA] (${m.player}) ${m.title} - ${m.artist}`, 'info');
      }
    }

    if (Array.isArray(data.logs)) {
      data.logs.forEach((entry) => {
        if (!seenServerLogs.has(entry)) {
          seenServerLogs.add(entry);
          logSerial(entry, entry.includes('ERR') ? 'err' : 'info');
        }
      });
    }
  } catch (e) {
    espState.usbConnected = false;
  }
  updateTransportUi();
}

function updateTransportUi() {
  const linkVal = document.getElementById('transportLinkVal');
  const targetLabel = document.getElementById('targetLabel');
  const sleepBadge = document.getElementById('sleepTimerBadge');
  const previewBadge = document.getElementById('previewLinkBadge');

  if (espState.controlMode === 'simulation') {
    linkVal.textContent = 'Virtual Only (Simulation)';
    targetLabel.textContent = 'SIMULATION';
    sleepBadge.textContent = 'Mode: Simulation';
    previewBadge.textContent = 'VIRTUAL';
    return;
  }

  const transports = [];
  if (espState.bleConnected) transports.push('Web BLE');
  if (espState.usbConnected) transports.push('USB OLED');
  const summary = transports.length ? transports.join(' + ') : 'No HW (Virtual)';
  linkVal.textContent = summary;
  targetLabel.textContent = transports.length ? 'LIVE OLED + SIM' : 'SIM FALLBACK';
  sleepBadge.textContent = espState.demoRunning ? 'Mode: Auto Demo' : 'Mode: Live';
  previewBadge.textContent = transports.length ? 'HARDWARE' : 'MIRROR';
}

// --- Web Bluetooth Pairing Flow ---
async function connectWebBluetooth() {
  if (!navigator.bluetooth) {
    logSerial(
      '[BLE] Web Bluetooth API is unavailable in this browser (Firefox). Use USB Live mode or open in Chrome/Edge.',
      'err'
    );
    alert(
      'Web Bluetooth is only supported in Chrome / Edge / Android Chrome.\n\n' +
      'Good news: your ESP32 is already connected via the USB Bridge right here in Firefox, so Live OLED control already works!'
    );
    return;
  }

  try {
    setBleUiState('connecting');
    logSerial('[BLE] Scanning for SmartBuddy-Key...');
    bleDevice = await navigator.bluetooth.requestDevice({
      filters: [{ services: [SERVICE_UUID] }],
      optionalServices: [SERVICE_UUID],
    });

    bleDevice.addEventListener('gattserverdisconnected', onBleDisconnected);
    const server = await bleDevice.gatt.connect();
    const service = await server.getPrimaryService(SERVICE_UUID);

    bleCmdChar = await service.getCharacteristic(CMD_CHAR_UUID);
    bleDataChar = await service.getCharacteristic(DATA_CHAR_UUID);
    bleStatusChar = await service.getCharacteristic(STATUS_CHAR_UUID);

    await bleStatusChar.startNotifications();
    bleStatusChar.addEventListener('characteristicvaluechanged', (evt) => {
      const msg = new TextDecoder().decode(evt.target.value);
      logSerial(`[BLE NOTIFY] ${msg}`);
      if (msg.startsWith('BAT:')) {
        const idx = msg.indexOf('|MOOD:');
        if (idx > 0) {
          espState.batteryPercent = parseInt(msg.substring(4, idx), 10) || 95;
          document.getElementById('phoneBatVal').textContent = `${espState.batteryPercent}%`;
        }
      } else if (msg === 'EVT:SHAKE') {
        triggerLocalShakeVisuals();
      }
    });

    espState.bleConnected = true;
    setBleUiState('connected');
    triggerHaptic('CLICK');
    logSerial(`[BLE] Connected wirelessly to ${bleDevice.name || 'SmartBuddy-Key'}!`);

    // Sync current time immediately
    await sendToHardware(buildTimeCommand());
  } catch (err) {
    logSerial(`[BLE] Cancelled/Error: ${err.message}`, 'err');
    setBleUiState('disconnected');
  }
}

function onBleDisconnected() {
  espState.bleConnected = false;
  bleCmdChar = null;
  bleDataChar = null;
  bleStatusChar = null;
  setBleUiState('disconnected');
  logSerial('[BLE] Disconnected from SmartBuddy-Key.');
  updateTransportUi();
}

function setBleUiState(state) {
  const blePill = document.getElementById('blePill');
  const blePillText = document.getElementById('blePillText');
  const headerBleBtn = document.getElementById('headerBleBtn');

  if (state === 'connected') {
    blePill.classList.add('connected');
    blePillText.textContent = 'BLE Linked';
    headerBleBtn.innerHTML = '<span>BLE:</span> Connected';
    headerBleBtn.classList.add('connected');
  } else if (state === 'connecting') {
    blePillText.textContent = 'Pairing...';
    headerBleBtn.innerHTML = '<span>BLE:</span> Pairing...';
  } else {
    blePill.classList.remove('connected');
    blePillText.textContent = 'Pair BLE';
    headerBleBtn.innerHTML = '<span>BLE:</span> Pair Device';
    headerBleBtn.classList.remove('connected');
  }
  updateTransportUi();
}

// --- Mode Switcher: Simulation vs Live OLED ---
function setControlMode(mode) {
  espState.controlMode = mode;
  document.getElementById('modeSimBtn').classList.toggle('active', mode === 'simulation');
  document.getElementById('modeLiveBtn').classList.toggle('active', mode === 'live');
  logSerial(`[MODE] Switched to ${mode === 'live' ? 'LIVE OLED + SIM' : 'PURE SIMULATION (Offline)'}`);
  updateTransportUi();
}

document.getElementById('modeSimBtn').addEventListener('click', () => setControlMode('simulation'));
document.getElementById('modeLiveBtn').addEventListener('click', () => setControlMode('live'));

document.getElementById('usbBridgeBadge').addEventListener('click', async () => {
  logSerial('[USB BRIDGE] Reconnecting /dev/ttyACM0...');
  try {
    await fetch('/api/reconnect', { method: 'POST' });
    await pollUsbBridgeStatus();
  } catch (e) {
    logSerial('[USB BRIDGE] Local server unreachable', 'err');
  }
});

document.getElementById('headerBleBtn').addEventListener('click', () => {
  if (espState.bleConnected && bleDevice) {
    bleDevice.gatt.disconnect();
  } else {
    connectWebBluetooth();
  }
});

document.getElementById('blePill').addEventListener('click', () => {
  if (espState.bleConnected && bleDevice) {
    bleDevice.gatt.disconnect();
  } else {
    connectWebBluetooth();
  }
});

// --- Sleep & Wake ---
function resetInactivity() {
  espState.lastActivity = Date.now();
  if (espState.isSleeping) wakeFromSleep();
}

function enterDeepSleep() {
  espState.isSleeping = true;
  document.getElementById('sleepOverlay').classList.add('active');
  sendToHardware('SIM:SLEEP');
  logSerial('[SYSTEM] Sleep overlay activated.');
}

function wakeFromSleep() {
  espState.isSleeping = false;
  document.getElementById('sleepOverlay').classList.remove('active');
  triggerHaptic('CLICK');
  sendToHardware('SIM:WAKE');
}

// --- 128x64 OLED Canvas Renderer ---
const oledCanvas = document.getElementById('oledCanvas');
const oledCtx = oledCanvas.getContext('2d');
const virtualOledCanvas = document.getElementById('virtualOledCanvas');
const virtualCtx = virtualOledCanvas.getContext('2d');

function renderOled() {
  if (espState.isSleeping) return;

  oledCtx.fillStyle = '#050709';
  oledCtx.fillRect(0, 0, SCREEN_WIDTH, SCREEN_HEIGHT);

  const now = Date.now();
  if (espState.nudgeExpiry > now) {
    renderNudgeModal();
  } else if (espState.magic8Expiry > now) {
    renderMagic8Modal();
  } else {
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

  virtualCtx.clearRect(0, 0, SCREEN_WIDTH, SCREEN_HEIGHT);
  virtualCtx.drawImage(oledCanvas, 0, 0);
}

function drawStatusBar() {
  oledCtx.strokeStyle = '#00F5D4';
  oledCtx.lineWidth = 1;
  oledCtx.beginPath();
  oledCtx.moveTo(0, 9);
  oledCtx.lineTo(128, 9);
  oledCtx.stroke();

  if (espState.bleConnected || espState.usbConnected) {
    oledCtx.fillStyle = '#00F5D4';
    oledCtx.font = '7px monospace';
    oledCtx.fillText(espState.bleConnected ? 'BT' : 'OK', 2, 7);
  }

  oledCtx.fillStyle = '#00F5D4';
  oledCtx.font = 'bold 7px monospace';
  oledCtx.fillText(espState.mood, 22, 7);

  const bx = 104;
  const by = 2;
  oledCtx.strokeRect(bx, by, 18, 6);
  oledCtx.fillRect(bx + 18, by + 1, 2, 4);
  const fillW = Math.round((espState.batteryPercent / 100) * 14);
  oledCtx.fillRect(bx + 2, by + 1.5, fillW, 3);
}

function renderClockScreen() {
  drawStatusBar();
  const now = new Date(Date.now() + (espState.timeEpoch * 1000 - espState.lastEpochSync));
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  const ss = String(now.getSeconds()).padStart(2, '0');

  oledCtx.fillStyle = '#00F5D4';
  oledCtx.font = 'bold 24px monospace';
  oledCtx.fillText(`${hh}:${mm}`, 12, 38);
  oledCtx.font = '10px monospace';
  oledCtx.fillText(`:${ss}`, 88, 28);

  const days = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
  const months = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
  oledCtx.font = '9px monospace';
  oledCtx.fillText(`${days[now.getDay()]}, ${now.getDate()} ${months[now.getMonth()]}`, 24, 54);
}

function renderWeatherScreen() {
  drawStatusBar();
  const cx = 32;
  const cy = 34;
  oledCtx.strokeStyle = '#00F5D4';
  oledCtx.fillStyle = '#00F5D4';
  oledCtx.lineWidth = 1;

  if (espState.weatherCond.includes('Sun') || espState.weatherCond.includes('Clear')) {
    oledCtx.beginPath();
    oledCtx.arc(cx, cy, 9, 0, Math.PI * 2);
    oledCtx.stroke();
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      oledCtx.beginPath();
      oledCtx.moveTo(cx + Math.cos(a) * 11, cy + Math.sin(a) * 11);
      oledCtx.lineTo(cx + Math.cos(a) * 15, cy + Math.sin(a) * 15);
      oledCtx.stroke();
    }
  } else if (espState.weatherCond.includes('Rain')) {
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
    oledCtx.beginPath();
    oledCtx.arc(cx - 4, cy - 2, 7, 0, Math.PI * 2);
    oledCtx.arc(cx + 4, cy - 2, 6, 0, Math.PI * 2);
    oledCtx.fill();
  }

  oledCtx.font = 'bold 16px monospace';
  oledCtx.fillText(`${espState.weatherTemp}°C`, 64, 32);
  oledCtx.font = '9px monospace';
  oledCtx.fillText(espState.weatherCond.substring(0, 10), 64, 48);
}

function renderSpotifyScreen() {
  drawStatusBar();
  oledCtx.fillStyle = '#00F5D4';
  oledCtx.font = '9px monospace';
  oledCtx.fillText('SPOTIFY', 4, 18);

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

  oledCtx.font = '9px monospace';
  oledCtx.fillText(`by ${espState.spotifyArtist.substring(0, 16)}`, 4, 48);
  oledCtx.strokeRect(4, 56, 120, 4);
  const prog = (Date.now() / 250) % 116;
  oledCtx.fillRect(6, 57, espState.spotifyPlaying ? prog : 40, 2);
}

function drawPixelHeart(x, y) {
  oledCtx.fillRect(x, y, 2, 2);
  oledCtx.fillRect(x + 4, y, 2, 2);
  oledCtx.fillRect(x, y + 2, 6, 2);
  oledCtx.fillRect(x + 2, y + 4, 2, 2);
}

function renderPetScreen() {
  drawStatusBar();
  const tick = Date.now();
  const cx = 64;
  let cy = 38;
  oledCtx.strokeStyle = '#00F5D4';
  oledCtx.fillStyle = '#00F5D4';
  oledCtx.lineWidth = 1;

  // Subtle idle breathing / bounce on energetic moods
  if (espState.mood === MOODS.EXCITED || espState.mood === MOODS.WIN) {
    cy += Math.round(Math.sin(tick / 120) * 2);
  } else if (espState.mood === MOODS.HAPPY || espState.mood === MOODS.LOVE) {
    cy += Math.round(Math.sin(tick / 240));
  }

  // Rabbit ears + head box
  oledCtx.strokeRect(cx - 14, cy - 27, 7, 12);
  oledCtx.strokeRect(cx + 7, cy - 27, 7, 12);
  oledCtx.fillRect(cx - 12, cy - 24, 3, 7);
  oledCtx.fillRect(cx + 9, cy - 24, 3, 7);
  oledCtx.strokeRect(cx - 24, cy - 15, 48, 30);

  switch (espState.mood) {
    case MOODS.HAPPY:
      oledCtx.beginPath();
      oledCtx.moveTo(cx - 15, cy - 4); oledCtx.lineTo(cx - 10, cy - 9); oledCtx.lineTo(cx - 5, cy - 4);
      oledCtx.moveTo(cx + 5, cy - 4); oledCtx.lineTo(cx + 10, cy - 9); oledCtx.lineTo(cx + 15, cy - 4);
      oledCtx.stroke();
      // Blush pixels
      oledCtx.fillRect(cx - 18, cy + 1, 3, 2);
      oledCtx.fillRect(cx + 15, cy + 1, 3, 2);
      oledCtx.beginPath();
      oledCtx.arc(cx, cy + 3, 5, 0, Math.PI);
      oledCtx.stroke();
      drawPixelHeart(cx + 28, Math.round(cy - 10 - ((tick / 180) % 5)));
      break;

    case MOODS.WIN:
      // Excited > < eyes + open cheering mouth + side sparkles
      oledCtx.beginPath();
      oledCtx.moveTo(cx - 15, cy - 8); oledCtx.lineTo(cx - 8, cy - 5); oledCtx.lineTo(cx - 15, cy - 2);
      oledCtx.moveTo(cx + 15, cy - 8); oledCtx.lineTo(cx + 8, cy - 5); oledCtx.lineTo(cx + 15, cy - 2);
      oledCtx.stroke();
      oledCtx.strokeRect(cx - 5, cy + 2, 10, 6);
      if (Math.floor(tick / 180) % 2 === 0) {
        oledCtx.fillRect(cx - 32, cy - 12, 2, 2);
        oledCtx.fillRect(cx + 30, cy - 12, 2, 2);
        oledCtx.fillRect(cx - 34, cy + 4, 2, 2);
        oledCtx.fillRect(cx + 32, cy + 4, 2, 2);
      } else {
        oledCtx.fillRect(cx - 30, cy - 4, 2, 2);
        oledCtx.fillRect(cx + 28, cy - 4, 2, 2);
      }
      break;

    case MOODS.LOVE:
      drawPixelHeart(cx - 14, cy - 8);
      drawPixelHeart(cx + 8, cy - 8);
      oledCtx.fillRect(cx - 18, cy + 1, 3, 2);
      oledCtx.fillRect(cx + 15, cy + 1, 3, 2);
      oledCtx.beginPath();
      oledCtx.arc(cx, cy + 3, 4, 0, Math.PI);
      oledCtx.stroke();
      drawPixelHeart(cx + 28, Math.round(cy - 8 - ((tick / 160) % 6)));
      drawPixelHeart(cx - 34, Math.round(cy - 4 - (((tick + 400) / 160) % 6)));
      break;

    case MOODS.EXCITED:
      oledCtx.strokeRect(cx - 15, cy - 9, 8, 8);
      oledCtx.strokeRect(cx + 7, cy - 9, 8, 8);
      oledCtx.fillRect(cx - 12, cy - 6, 3, 3);
      oledCtx.fillRect(cx + 10, cy - 6, 3, 3);
      oledCtx.fillRect(cx - 5, cy + 3, 10, 5);
      oledCtx.fillRect(cx - 32, cy - 10 + (Math.floor(tick / 150) % 2) * 3, 2, 2);
      oledCtx.fillRect(cx + 30, cy - 7 - (Math.floor(tick / 150) % 2) * 3, 2, 2);
      break;

    case MOODS.COOL:
      // Pixel sunglasses + smirk
      oledCtx.fillRect(cx - 18, cy - 9, 14, 7);
      oledCtx.fillRect(cx + 4, cy - 9, 14, 7);
      oledCtx.fillRect(cx - 4, cy - 7, 8, 2);
      // Glint on glasses
      oledCtx.fillStyle = '#080A0E';
      const glint = Math.floor(tick / 400) % 4 === 0 ? 1 : 0;
      oledCtx.fillRect(cx - 15 + glint, cy - 7, 2, 3);
      oledCtx.fillRect(cx + 7 + glint, cy - 7, 2, 3);
      oledCtx.fillStyle = '#00F5D4';
      oledCtx.beginPath();
      oledCtx.moveTo(cx - 4, cy + 5);
      oledCtx.lineTo(cx + 3, cy + 5);
      oledCtx.lineTo(cx + 7, cy + 2);
      oledCtx.stroke();
      break;

    case MOODS.WINK:
      oledCtx.beginPath();
      oledCtx.arc(cx - 10, cy - 5, 3, 0, Math.PI * 2);
      oledCtx.fill();
      oledCtx.beginPath();
      oledCtx.moveTo(cx + 5, cy - 5);
      oledCtx.lineTo(cx + 15, cy - 5);
      oledCtx.stroke();
      oledCtx.beginPath();
      oledCtx.arc(cx, cy + 3, 4, 0, Math.PI);
      oledCtx.stroke();
      break;

    case MOODS.ANGRY:
      // Slanted brows
      oledCtx.beginPath();
      oledCtx.moveTo(cx - 17, cy - 11); oledCtx.lineTo(cx - 6, cy - 7);
      oledCtx.moveTo(cx + 17, cy - 11); oledCtx.lineTo(cx + 6, cy - 7);
      oledCtx.stroke();
      oledCtx.fillRect(cx - 14, cy - 5, 5, 4);
      oledCtx.fillRect(cx + 9, cy - 5, 5, 4);
      // Zig-zag mouth
      oledCtx.beginPath();
      oledCtx.moveTo(cx - 8, cy + 6);
      oledCtx.lineTo(cx - 4, cy + 3);
      oledCtx.lineTo(cx, cy + 6);
      oledCtx.lineTo(cx + 4, cy + 3);
      oledCtx.lineTo(cx + 8, cy + 6);
      oledCtx.stroke();
      if (Math.floor(tick / 220) % 2 === 0) {
        oledCtx.fillRect(cx + 28, cy - 14, 3, 3);
        oledCtx.fillRect(cx + 32, cy - 18, 2, 2);
      }
      break;

    case MOODS.SURPRISED:
      oledCtx.beginPath();
      oledCtx.arc(cx - 10, cy - 5, 4, 0, Math.PI * 2);
      oledCtx.stroke();
      oledCtx.beginPath();
      oledCtx.arc(cx + 10, cy - 5, 4, 0, Math.PI * 2);
      oledCtx.stroke();
      oledCtx.fillRect(cx - 11, cy - 6, 2, 2);
      oledCtx.fillRect(cx + 9, cy - 6, 2, 2);
      oledCtx.beginPath();
      oledCtx.arc(cx, cy + 5, 3, 0, Math.PI * 2);
      oledCtx.stroke();
      oledCtx.fillRect(cx + 29, cy - 12, 2, 7);
      oledCtx.fillRect(cx + 29, cy - 3, 2, 2);
      break;

    case MOODS.LONELY: {
      const lookX = Math.round(Math.sin(tick / 700) * 2);
      oledCtx.beginPath();
      oledCtx.moveTo(cx - 15, cy - 9); oledCtx.lineTo(cx - 6, cy - 11);
      oledCtx.moveTo(cx + 6, cy - 11); oledCtx.lineTo(cx + 15, cy - 9);
      oledCtx.stroke();
      oledCtx.fillRect(cx - 12 + lookX, cy - 6, 3, 3);
      oledCtx.fillRect(cx + 9 + lookX, cy - 6, 3, 3);
      oledCtx.beginPath();
      oledCtx.moveTo(cx - 5, cy + 5); oledCtx.lineTo(cx + 5, cy + 5);
      oledCtx.stroke();
      // Raindrops
      const r1 = (tick / 90) % 18;
      const r2 = ((tick + 500) / 90) % 18;
      oledCtx.fillRect(cx - 32, cy - 12 + r1, 1, 3);
      oledCtx.fillRect(cx + 31, cy - 10 + r2, 1, 3);
      break;
    }

    case MOODS.SAD:
      oledCtx.beginPath();
      oledCtx.arc(cx - 10, cy - 5, 3, 0, Math.PI * 2);
      oledCtx.arc(cx + 10, cy - 5, 3, 0, Math.PI * 2);
      oledCtx.fill();
      oledCtx.beginPath();
      oledCtx.arc(cx, cy + 9, 4, Math.PI, Math.PI * 2);
      oledCtx.stroke();
      oledCtx.fillRect(cx - 12, cy + ((tick / 180) % 9), 2, 2);
      oledCtx.fillRect(cx + 10, cy + (((tick + 300) / 180) % 9), 2, 2);
      break;

    case MOODS.LOSE:
      // X X eyes + flat mouth
      oledCtx.beginPath();
      oledCtx.moveTo(cx - 14, cy - 8); oledCtx.lineTo(cx - 6, cy - 2);
      oledCtx.moveTo(cx - 6, cy - 8); oledCtx.lineTo(cx - 14, cy - 2);
      oledCtx.moveTo(cx + 6, cy - 8); oledCtx.lineTo(cx + 14, cy - 2);
      oledCtx.moveTo(cx + 14, cy - 8); oledCtx.lineTo(cx + 6, cy - 2);
      oledCtx.stroke();
      oledCtx.beginPath();
      oledCtx.arc(cx, cy + 9, 4, Math.PI, Math.PI * 2);
      oledCtx.stroke();
      break;

    case MOODS.SLEEPY:
      oledCtx.beginPath();
      oledCtx.moveTo(cx - 15, cy - 5); oledCtx.lineTo(cx - 6, cy - 5);
      oledCtx.moveTo(cx + 6, cy - 5); oledCtx.lineTo(cx + 15, cy - 5);
      oledCtx.stroke();
      if (Math.floor(tick / 600) % 2 === 0) {
        oledCtx.strokeRect(cx - 2, cy + 3, 4, 3);
      } else {
        oledCtx.fillRect(cx - 2, cy + 4, 4, 1);
      }
      const zStep = Math.floor((tick / 350) % 3);
      oledCtx.font = '9px monospace';
      if (zStep >= 0) oledCtx.fillText('z', cx + 26, cy - 6);
      if (zStep >= 1) oledCtx.fillText('Z', cx + 31, cy - 12);
      if (zStep >= 2) oledCtx.fillText('Z', cx + 36, cy - 18);
      break;

    case MOODS.DIZZY: {
      const spin = Math.floor(tick / 140) % 4;
      const ox = [0, 2, 0, -2][spin];
      const oy = [-2, 0, 2, 0][spin];
      oledCtx.strokeRect(cx - 15, cy - 8, 8, 8);
      oledCtx.fillRect(cx - 12 + ox, cy - 5 + oy, 2, 2);
      oledCtx.strokeRect(cx + 7, cy - 8, 8, 8);
      oledCtx.fillRect(cx + 10 - ox, cy - 5 - oy, 2, 2);
      oledCtx.beginPath();
      oledCtx.moveTo(cx - 6, cy + 5);
      oledCtx.lineTo(cx - 2, cy + 3);
      oledCtx.lineTo(cx + 2, cy + 7);
      oledCtx.lineTo(cx + 6, cy + 5);
      oledCtx.stroke();
      oledCtx.fillRect(cx - 30 + ox * 2, cy - 12, 2, 2);
      oledCtx.fillRect(cx + 29 - ox * 2, cy - 12, 2, 2);
      break;
    }

    case MOODS.THINKING:
      oledCtx.beginPath();
      oledCtx.arc(cx - 10, cy - 5, 3, 0, Math.PI * 2);
      oledCtx.fill();
      oledCtx.beginPath();
      oledCtx.moveTo(cx + 6, cy - 5); oledCtx.lineTo(cx + 15, cy - 5);
      oledCtx.moveTo(cx + 6, cy - 10); oledCtx.lineTo(cx + 15, cy - 11);
      oledCtx.stroke();
      oledCtx.beginPath();
      oledCtx.moveTo(cx - 4, cy + 5); oledCtx.lineTo(cx + 4, cy + 4);
      oledCtx.stroke();
      const tStep = Math.floor(tick / 300) % 3;
      if (tStep >= 0) oledCtx.fillRect(cx + 27, cy - 8, 2, 2);
      if (tStep >= 1) oledCtx.fillRect(cx + 31, cy - 12, 3, 3);
      if (tStep >= 2) oledCtx.fillRect(cx + 36, cy - 16, 3, 3);
      break;

    default: {
      const look = Math.floor(tick / 1800) % 4 === 1 ? -2 : (Math.floor(tick / 1800) % 4 === 3 ? 2 : 0);
      if (Math.floor(tick / 140) % 24 === 0) {
        oledCtx.beginPath();
        oledCtx.moveTo(cx - 15, cy - 5); oledCtx.lineTo(cx - 6, cy - 5);
        oledCtx.moveTo(cx + 6, cy - 5); oledCtx.lineTo(cx + 15, cy - 5);
        oledCtx.stroke();
      } else {
        oledCtx.beginPath();
        oledCtx.arc(cx - 10 + look, cy - 5, 3, 0, Math.PI * 2);
        oledCtx.arc(cx + 10 + look, cy - 5, 3, 0, Math.PI * 2);
        oledCtx.fill();
      }
      oledCtx.beginPath();
      oledCtx.arc(cx, cy + 3, 3, 0.2, Math.PI - 0.2);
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
    draw1BitFrame(espState.customAnimation[espState.customAnimFrame]);
  } else {
    drawStatusBar();
    oledCtx.fillStyle = '#00F5D4';
    oledCtx.font = '10px monospace';
    oledCtx.fillText('No Custom GIF', 24, 34);
  }
}

function renderNudgeModal() {
  oledCtx.fillStyle = '#000';
  oledCtx.fillRect(8, 6, 112, 52);
  oledCtx.strokeStyle = '#FF4D6D';
  oledCtx.strokeRect(8, 6, 112, 52);
  oledCtx.fillStyle = '#FF4D6D';
  oledCtx.font = 'bold 9px monospace';
  oledCtx.fillText('FRIEND NUDGE!', 14, 18);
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
      if (pixelArray[y * 128 + x]) oledCtx.fillRect(x, y, 1, 1);
    }
  }
}

// --- Unified Command Dispatcher (Updates Simulator + Real ESP32 OLED) ---
function handleCommand(cmd, pauseAutoCycle = true) {
  resetInactivity();
  logSerial(`[CMD] >> ${cmd}`, 'cmd');

  if (pauseAutoCycle && espState.espAutoCycle && !cmd.startsWith('AUTO:')) {
    setEspAutoCycle(false);
  }

  if (cmd.startsWith('TIME:')) {
    espState.timeEpoch = parseInt(cmd.substring(5), 10);
    espState.lastEpochSync = Date.now();
  } else if (cmd.startsWith('WEATH:')) {
    const parts = cmd.substring(6).split('|');
    espState.weatherTemp = parseInt(parts[0], 10);
    espState.weatherCond = parts[1];
    setScreenByIndex(SCREENS.WEATHER);
  } else if (cmd.startsWith('SPOT:')) {
    const parts = cmd.substring(5).split('|');
    espState.spotifyTrack = parts[0];
    espState.spotifyArtist = parts[1];
    espState.spotifyPlaying = parts[2] === 'PLAY';
    espState.spotifyScrollOffset = 0;
    document.getElementById('spotifyTrackTitle').textContent = espState.spotifyTrack;
    document.getElementById('spotifyTrackArtist').textContent = espState.spotifyArtist;
    document.getElementById('spotifyPlayIcon').textContent = espState.spotifyPlaying ? 'PLAY' : 'PAUSE';
    setScreenByIndex(SCREENS.SPOTIFY);
  } else if (cmd.startsWith('REACT:')) {
    const rx = cmd.substring(6);
    document.getElementById('arcadeReactionCode').textContent = `REACT:${rx}`;
    const labelMap = { THINK: 'THINK', WIN: 'WIN', LOSE: 'LOSE', DRAW: 'DRAW', NORMAL: 'OK' };
    document.getElementById('arcadeReactionEmoji').textContent = labelMap[rx] || 'OK';
    if (rx === 'THINK') { espState.mood = MOODS.THINKING; triggerHaptic('CLICK'); }
    else if (rx === 'WIN') { espState.mood = MOODS.WIN; triggerHaptic('HAPPY'); }
    else if (rx === 'LOSE') { espState.mood = MOODS.LOSE; triggerHaptic('SAD'); }
    else if (rx === 'DRAW') { espState.mood = MOODS.DRAW; triggerHaptic('DOUBLE_CLICK'); }
    else { espState.mood = MOODS.NORMAL; }
    setScreenByIndex(SCREENS.PET);
  } else if (cmd.startsWith('MOOD:')) {
    const m = cmd.substring(5);
    espState.mood = m;
    espState.baselineMood = m;
    triggerHaptic(m === 'HAPPY' ? 'HAPPY' : (m === 'SAD' ? 'SAD' : 'CLICK'));
    setScreenByIndex(SCREENS.PET);
  } else if (cmd.startsWith('SCREEN:')) {
    const idx = SCREEN_NAMES.indexOf(cmd.substring(7));
    if (idx >= 0) setScreenByIndex(idx);
  } else if (cmd.startsWith('NUDGE:')) {
    espState.nudgeMessage = cmd.substring(6);
    espState.nudgeExpiry = Date.now() + 6000;
    triggerHaptic('NUDGE');
  } else if (cmd.startsWith('PLAY:')) {
    setScreenByIndex(SCREENS.CUSTOM_ANIM);
  }

  sendToHardware(cmd);
}

function setScreenByIndex(idx) {
  espState.currentScreen = idx;
  espState.nudgeExpiry = 0;
  espState.magic8Expiry = 0;
  document.getElementById('activeScreenVal').textContent = `SCREEN_${SCREEN_NAMES[idx]}`;
  document.querySelectorAll('.screen-chip[data-screen]').forEach((btn) => {
    btn.classList.toggle('active', btn.getAttribute('data-screen') === SCREEN_NAMES[idx]);
  });
}

function setEspAutoCycle(enabled) {
  espState.espAutoCycle = enabled;
  const btn = document.getElementById('espAutoCycleBtn');
  btn.textContent = enabled ? 'Cycle: ON' : 'Cycle: OFF';
  btn.classList.toggle('active', enabled);
  sendToHardware(`AUTO:${enabled ? 'ON' : 'OFF'}`);
}

// --- Direct Screen Chips & Cycle Toggle ---
document.querySelectorAll('.screen-chip[data-screen]').forEach((btn) => {
  btn.addEventListener('click', () => {
    const scr = btn.getAttribute('data-screen');
    handleCommand(`SCREEN:${scr}`);
  });
});

document.getElementById('espAutoCycleBtn').addEventListener('click', () => {
  setEspAutoCycle(!espState.espAutoCycle);
});

document.getElementById('espResetBtn').addEventListener('click', () => {
  handleCommand('CMD:RESET', false);
  logSerial('[SYSTEM] Sent CMD:RESET to ESP32');
});

// --- Virtual Hardware Touch & Shake Controls ---
let touchStartTime = 0;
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
    enterDeepSleep();
    return;
  }

  touchTapCount++;
  clearTimeout(touchTimer);
  touchTimer = setTimeout(() => {
    if (touchTapCount >= 2) {
      espState.mood = MOODS.HAPPY;
      setScreenByIndex(SCREENS.PET);
      triggerHaptic('HAPPY');
      sendToHardware('SIM:PET');
    } else if (touchTapCount === 1) {
      setScreenByIndex((espState.currentScreen + 1) % 5);
      triggerHaptic('CLICK');
      sendToHardware('SIM:TAP');
    }
    touchTapCount = 0;
  }, 260);
});

function triggerLocalShakeVisuals() {
  const keychain = document.getElementById('keychainBody');
  keychain.classList.add('shaking');
  shakeBtn.classList.add('active');
  setTimeout(() => {
    keychain.classList.remove('shaking');
    shakeBtn.classList.remove('active');
  }, 400);
  triggerHaptic('DOUBLE_CLICK');

  if (espState.currentScreen === SCREENS.PET) {
    espState.mood = MOODS.DIZZY;
    setTimeout(() => { espState.mood = espState.baselineMood; }, 3500);
  } else {
    espState.magic8Message = MAGIC_8_BALL[Math.floor(Math.random() * MAGIC_8_BALL.length)];
    espState.magic8Expiry = Date.now() + 4500;
  }
}

shakeBtn.addEventListener('click', () => {
  resetInactivity();
  triggerLocalShakeVisuals();
  sendToHardware('SIM:SHAKE');
});

// --- Local Auto-Cycle in Simulation Mode ---
setInterval(() => {
  if (espState.espAutoCycle && !espState.demoRunning && !espState.isSleeping) {
    setScreenByIndex((espState.currentScreen + 1) % 5);
  }
}, 5000);

// --- Guided Interactive Demo ---
let demoTimers = [];
function stopAutoDemo() {
  espState.demoRunning = false;
  demoTimers.forEach(clearTimeout);
  demoTimers = [];
  const btn = document.getElementById('autoDemoBtn');
  btn.textContent = 'Demo';
  btn.classList.remove('running');
  updateTransportUi();
}

function startAutoDemo() {
  stopAutoDemo();
  espState.demoRunning = true;
  const btn = document.getElementById('autoDemoBtn');
  btn.textContent = '⏹ Stop Demo';
  btn.classList.add('running');
  setEspAutoCycle(false);
  updateTransportUi();

  const steps = [
    [0, () => { logSerial('[DEMO] Step 1: Sync Clock & Show Time'); handleCommand(buildTimeCommand(), false); handleCommand('SCREEN:CLOCK', false); }],
    [2500, () => { logSerial('[DEMO] Step 2: Live Weather View'); handleCommand('WEATH:25|Sunny', false); }],
    [5500, () => { logSerial('[DEMO] Step 3: Spotify Now Playing'); handleCommand('SPOT:Blinding Lights|The Weeknd|PLAY', false); }],
    [8500, () => { logSerial('[DEMO] Step 4: Pet Happy Reaction'); handleCommand('MOOD:HAPPY', false); }],
    [11000, () => { logSerial('[DEMO] Step 5: Pet Dizzy Reaction'); handleCommand('MOOD:DIZZY', false); }],
    [13500, () => { logSerial('[DEMO] Step 6: Secret Friend Nudge!'); handleCommand('NUDGE:Smart Buddy Demo!', false); }],
    [17500, () => { logSerial('[DEMO] Step 7: Custom 1-Bit Heart Animation'); handleCommand('PLAY:sample_heart.bin', false); }],
    [22000, () => { if (espState.demoRunning) { logSerial('[DEMO] Restarting Demo Loop...'); startAutoDemo(); } }],
  ];

  steps.forEach(([delayMs, fn]) => {
    demoTimers.push(setTimeout(fn, delayMs));
  });
}

document.getElementById('autoDemoBtn').addEventListener('click', () => {
  if (espState.demoRunning) stopAutoDemo();
  else startAutoDemo();
});

// --- Navigation Tabs ---
const navItems = document.querySelectorAll('.nav-item');
const tabPanes = document.querySelectorAll('.tab-pane');
navItems.forEach((item) => {
  item.addEventListener('click', () => {
    navItems.forEach((n) => n.classList.remove('active'));
    tabPanes.forEach((p) => p.classList.remove('active'));
    item.classList.add('active');
    document.getElementById(item.getAttribute('data-tab')).classList.add('active');
  });
});

// --- Mood Chips ---
const moodChips = document.querySelectorAll('.mood-chip');
moodChips.forEach((chip) => {
  chip.addEventListener('click', () => {
    moodChips.forEach((c) => c.classList.remove('active'));
    chip.classList.add('active');
    handleCommand(`MOOD:${chip.getAttribute('data-mood')}`);
  });
});

// --- Laptop Media Notification Sync + Spotify Controls ---
let laptopMediaSyncEnabled = true;
let lastLaptopMediaKey = '';

document.getElementById('laptopMediaSyncBtn').addEventListener('click', () => {
  laptopMediaSyncEnabled = !laptopMediaSyncEnabled;
  const btn = document.getElementById('laptopMediaSyncBtn');
  btn.textContent = laptopMediaSyncEnabled ? 'Laptop: ON' : 'Laptop: OFF';
  btn.classList.toggle('active', laptopMediaSyncEnabled);
  if (laptopMediaSyncEnabled) lastLaptopMediaKey = '';
});

document.getElementById('spotifyPlayToggleBtn').addEventListener('click', () => {
  const nextState = !espState.spotifyPlaying;
  handleCommand(`SPOT:${espState.spotifyTrack}|${espState.spotifyArtist}|${nextState ? 'PLAY' : 'PAUSE'}`);
});

document.getElementById('sendCustomSpotBtn').addEventListener('click', () => {
  const track = document.getElementById('customTrackInput').value.trim() || espState.spotifyTrack;
  const artist = document.getElementById('customArtistInput').value.trim() || espState.spotifyArtist;
  handleCommand(`SPOT:${track}|${artist}|PLAY`);
});

document.querySelectorAll('.test-chip').forEach((chip) => {
  chip.addEventListener('click', () => {
    const track = chip.getAttribute('data-track');
    const artist = chip.getAttribute('data-artist');
    handleCommand(`SPOT:${track}|${artist}|PLAY`);
  });
});

// --- Time & Weather Sync ---
document.getElementById('syncTimeBtn').addEventListener('click', () => {
  handleCommand(buildTimeCommand());
  handleCommand('SCREEN:CLOCK');
});

document.getElementById('syncWeatherBtn').addEventListener('click', async () => {
  const btn = document.getElementById('syncWeatherBtn');
  btn.textContent = 'Syncing...';
  try {
    const res = await fetch('https://api.open-meteo.com/v1/forecast?latitude=37.7749&longitude=-122.4194&current_weather=true');
    const data = await res.json();
    const temp = Math.round(data.current_weather.temperature);
    const code = data.current_weather.weathercode;
    const cond = code === 0 ? 'Sunny' : (code >= 51 ? 'Rainy' : 'Cloudy');
    document.getElementById('weatherTempVal').textContent = `${temp}°C`;
    document.getElementById('weatherCondVal').textContent = cond;
    handleCommand(`WEATH:${temp}|${cond}`);
  } catch (e) {
    document.getElementById('weatherTempVal').textContent = '22°C';
    document.getElementById('weatherCondVal').textContent = 'Sunny';
    handleCommand('WEATH:22|Sunny');
  }
  btn.textContent = 'Sync Live';
});

// --- Nudge Sender ---
document.getElementById('sendNudgeBtn').addEventListener('click', () => {
  const input = document.getElementById('nudgeInput');
  const msg = input.value.trim() || 'Thinking of you!';
  handleCommand(`NUDGE:${msg}`);
  input.value = '';
});

// ==========================================================================
// GIF STUDIO & REAL 1-BIT .BIN PACKER (STREAM OVER WEB BLE OR USB SERIAL)
// ==========================================================================
const studioCanvas = document.getElementById('studioCanvas');
const studioCtx = studioCanvas.getContext('2d');
let studioFrames = [];
let studioFrameIdx = 0;
let studioPlaying = true;
let studioFps = 12;
let studioBinName = 'web_rabbit.bin';

function generateSampleFrames(type) {
  const frames = [];
  const numFrames = 16;
  for (let f = 0; f < numFrames; f++) {
    const frame = new Array(128 * 64).fill(false);
    const phase = (f * 2 * Math.PI) / numFrames;

    if (type === 'rabbit') {
      const cx = 64;
      const cy = 38 + Math.round(Math.sin(phase) * 4);
      const setPx = (px, py) => {
        if (px >= 0 && px < 128 && py >= 0 && py < 64) frame[py * 128 + px] = true;
      };
      // Long rabbit ears
      for (let y = cy - 26; y <= cy - 11; y++) {
        for (let x = cx - 11; x <= cx - 6; x++) setPx(x, y);
        for (let x = cx + 6; x <= cx + 11; x++) setPx(x, y);
      }
      // Head circle
      for (let y = cy - 12; y <= cy + 12; y++) {
        for (let x = cx - 14; x <= cx + 14; x++) {
          const d = Math.hypot(x - cx, y - cy);
          if (d >= 11 && d <= 13.5) setPx(x, y);
        }
      }
      // Eyes & nose
      setPx(cx - 5, cy - 3); setPx(cx - 4, cy - 3);
      setPx(cx + 4, cy - 3); setPx(cx + 5, cy - 3);
      setPx(cx, cy + 2);
    } else if (type === 'heart') {
      const scale = 1.3 + 0.3 * Math.sin(phase);
      const cx = 64;
      const cy = 30;
      for (let t = 0; t < Math.PI * 2; t += 0.02) {
        const hx = 16 * Math.pow(Math.sin(t), 3);
        const hy = -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t));
        const px = Math.round(cx + hx * scale);
        const py = Math.round(cy + hy * scale);
        if (px >= 0 && px < 128 && py >= 0 && py < 64) frame[py * 128 + px] = true;
      }
    } else if (type === 'cat') {
      const cx = 64;
      const cy = 34 + Math.round(Math.sin(phase) * 6);
      for (let y = cy - 14; y <= cy + 14; y++) {
        for (let x = cx - 18; x <= cx + 18; x++) {
          if (Math.hypot(x - cx, y - cy) < 16) frame[y * 128 + x] = true;
        }
      }
      for (let i = 0; i < 8; i++) {
        frame[(cy - 14 - i) * 128 + (cx - 14 + i)] = true;
        frame[(cy - 14 - i) * 128 + (cx + 14 - i)] = true;
      }
    } else {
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

studioFrames = generateSampleFrames('rabbit');
espState.customAnimation = studioFrames;

function packFramesToBin(frames, fps) {
  const frameCount = frames.length;
  const out = new Uint8Array(4 + frameCount * 1024);
  out[0] = frameCount;
  out[1] = Math.max(1, Math.min(30, fps));
  out[2] = 128;
  out[3] = 64;

  let offset = 4;
  for (let f = 0; f < frameCount; f++) {
    const px = frames[f];
    for (let i = 0; i < 1024; i++) {
      let byteVal = 0;
      const base = i * 8;
      for (let b = 0; b < 8; b++) {
        if (px[base + b]) byteVal |= (1 << (7 - b));
      }
      out[offset++] = byteVal;
    }
  }
  return out;
}

// Convert uploaded PNG/JPG or animated GIF to 1-bit 128x64 using Floyd-Steinberg dithering
function ditherCanvasTo1Bit(octx, dither) {
  const imgData = octx.getImageData(0, 0, 128, 64).data;
  const gray = Array.from({ length: 64 }, (_, y) =>
    Array.from({ length: 128 }, (_, x) => {
      const idx = (y * 128 + x) * 4;
      return 0.299 * imgData[idx] + 0.587 * imgData[idx + 1] + 0.114 * imgData[idx + 2];
    })
  );
  const pixels = new Array(128 * 64).fill(false);
  for (let y = 0; y < 64; y++) {
    for (let x = 0; x < 128; x++) {
      const oldPx = gray[y][x];
      const newPx = oldPx >= 128 ? 255 : 0;
      pixels[y * 128 + x] = newPx === 255;
      if (dither) {
        const err = oldPx - newPx;
        if (x + 1 < 128) gray[y][x + 1] += err * (7 / 16);
        if (x - 1 >= 0 && y + 1 < 64) gray[y + 1][x - 1] += err * (3 / 16);
        if (y + 1 < 64) gray[y + 1][x] += err * (5 / 16);
        if (x + 1 < 128 && y + 1 < 64) gray[y + 1][x + 1] += err * (1 / 16);
      }
    }
  }
  return pixels;
}

document.getElementById('customImageInput').addEventListener('change', async (evt) => {
  const file = evt.target.files[0];
  if (!file) return;
  const dither = document.getElementById('ditherToggle').checked;
  const off = document.createElement('canvas');
  off.width = 128;
  off.height = 64;
  const octx = off.getContext('2d');

  // Multi-frame animated GIF decoding when ImageDecoder is supported
  if ((file.type === 'image/gif' || file.name.toLowerCase().endsWith('.gif')) && typeof ImageDecoder !== 'undefined') {
    try {
      const decoder = new ImageDecoder({ data: await file.arrayBuffer(), type: 'image/gif' });
      await decoder.tracks.ready;
      const track = decoder.tracks.selectedTrack;
      const total = Math.min(24, track ? track.frameCount : 1);
      const decodedFrames = [];
      for (let i = 0; i < total; i++) {
        const res = await decoder.decode({ frameIndex: i });
        octx.fillStyle = '#000';
        octx.fillRect(0, 0, 128, 64);
        octx.drawImage(res.image, 0, 0, 128, 64);
        res.image.close();
        decodedFrames.push(ditherCanvasTo1Bit(octx, dither));
      }
      if (decodedFrames.length > 0) {
        studioFrames = decodedFrames;
        studioFrameIdx = 0;
        studioBinName = file.name.replace(/\.[a-z0-9]+$/i, '') + '.bin';
        renderStudioCanvas();
        logSerial(`[STUDIO] Decoded ${decodedFrames.length}-frame GIF -> ${studioBinName}`);
        return;
      }
    } catch (err) {
      logSerial(`[STUDIO] GIF multi-frame fallback: ${err.message}`, 'info');
    }
  }

  const img = new Image();
  img.onload = () => {
    octx.fillStyle = '#000';
    octx.fillRect(0, 0, 128, 64);
    octx.drawImage(img, 0, 0, 128, 64);
    studioFrames = [ditherCanvasTo1Bit(octx, dither)];
    studioFrameIdx = 0;
    studioBinName = file.name.replace(/\.[a-z0-9]+$/i, '') + '.bin';
    document.getElementById('frameScrubber').max = 0;
    renderStudioCanvas();
    logSerial(`[STUDIO] Encoded ${file.name} -> 128x64 1-bit (${studioBinName})`);
  };
  img.src = URL.createObjectURL(file);
});

// --- Focus Timer (Pomodoro) ---
let focusPresetSec = 25 * 60;
let focusRemainingSec = focusPresetSec;
let focusTimerId = null;

function updateFocusDisplay() {
  const m = String(Math.floor(focusRemainingSec / 60)).padStart(2, '0');
  const s = String(focusRemainingSec % 60).padStart(2, '0');
  const el = document.getElementById('focusTimerDisplay');
  if (el) el.textContent = `${m}:${s}`;
}

document.querySelectorAll('[data-focus-min]').forEach((btn) => {
  btn.addEventListener('click', () => {
    if (focusTimerId) { clearInterval(focusTimerId); focusTimerId = null; }
    document.querySelectorAll('[data-focus-min]').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    focusPresetSec = parseInt(btn.getAttribute('data-focus-min'), 10) * 60;
    focusRemainingSec = focusPresetSec;
    document.getElementById('focusToggleBtn').textContent = 'Start Focus';
    updateFocusDisplay();
  });
});

document.getElementById('focusToggleBtn').addEventListener('click', () => {
  const btn = document.getElementById('focusToggleBtn');
  if (focusTimerId) {
    clearInterval(focusTimerId);
    focusTimerId = null;
    btn.textContent = 'Resume Focus';
    return;
  }
  btn.textContent = 'Pause Focus';
  handleCommand('MOOD:THINKING');
  focusTimerId = setInterval(() => {
    focusRemainingSec--;
    updateFocusDisplay();
    if (focusRemainingSec <= 0) {
      clearInterval(focusTimerId);
      focusTimerId = null;
      btn.textContent = 'Start Focus';
      focusRemainingSec = focusPresetSec;
      updateFocusDisplay();
      handleCommand('REACT:WIN');
      handleCommand('NUDGE:Focus Complete!');
      triggerHaptic('HAPPY');
    }
  }, 1000);
});

document.getElementById('focusResetBtn').addEventListener('click', () => {
  if (focusTimerId) { clearInterval(focusTimerId); focusTimerId = null; }
  focusRemainingSec = focusPresetSec;
  document.getElementById('focusToggleBtn').textContent = 'Start Focus';
  updateFocusDisplay();
});

function renderStudioCanvas() {
  if (studioFrames.length === 0) return;
  studioCtx.fillStyle = '#050709';
  studioCtx.fillRect(0, 0, 128, 64);
  const frame = studioFrames[studioFrameIdx];
  studioCtx.fillStyle = '#00F5D4';
  for (let y = 0; y < 64; y++) {
    for (let x = 0; x < 128; x++) {
      if (frame[y * 128 + x]) studioCtx.fillRect(x, y, 1, 1);
    }
  }
  document.getElementById('frameScrubber').max = Math.max(0, studioFrames.length - 1);
  document.getElementById('frameScrubber').value = studioFrameIdx;
  document.getElementById('frameCounter').textContent = `${studioFrameIdx + 1}/${studioFrames.length}`;
}

setInterval(() => {
  if (studioPlaying && studioFrames.length > 1) {
    studioFrameIdx = (studioFrameIdx + 1) % studioFrames.length;
    renderStudioCanvas();
  }
}, 1000 / studioFps);

document.getElementById('studioPlayBtn').addEventListener('click', (e) => {
  studioPlaying = !studioPlaying;
  e.target.textContent = studioPlaying ? 'II' : 'PLAY';
});

document.getElementById('frameScrubber').addEventListener('input', (e) => {
  studioFrameIdx = parseInt(e.target.value, 10);
  renderStudioCanvas();
});

document.getElementById('fpsSlider').addEventListener('input', (e) => {
  studioFps = parseInt(e.target.value, 10);
  espState.customAnimFps = studioFps;
  document.getElementById('fpsVal').textContent = `${studioFps} FPS`;
});

document.querySelectorAll('.sample-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.sample-btn').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    const type = btn.getAttribute('data-sample');
    studioFrames = generateSampleFrames(type);
    studioFrameIdx = 0;
    studioBinName = `web_${type}.bin`;
    renderStudioCanvas();
  });
});

document.getElementById('flashToKeychainBtn').addEventListener('click', async () => {
  resetInactivity();
  const btn = document.getElementById('flashToKeychainBtn');
  const wrap = document.getElementById('uploadProgressWrap');
  const fill = document.getElementById('uploadProgress');
  const pct = document.getElementById('uploadPercent');
  const binBytes = packFramesToBin(studioFrames, studioFps);

  btn.disabled = true;
  wrap.style.display = 'block';
  fill.style.width = '10%';
  pct.textContent = '10%';

  if (espState.controlMode === 'live' && espState.bleConnected && bleDataChar) {
    logSerial(`[BLE DATA] Streaming ${studioBinName} (${binBytes.length} bytes)...`, 'cmd');
    const startPacket = new TextEncoder().encode(`START:${studioBinName}|${binBytes.length}`);
    await bleDataChar.writeValue(startPacket);
    const chunkSize = 240;
    for (let off = 0; off < binBytes.length; off += chunkSize) {
      const chunk = binBytes.slice(off, Math.min(off + chunkSize, binBytes.length));
      await bleDataChar.writeValueWithoutResponse(chunk);
      const p = Math.round(((off + chunk.length) / binBytes.length) * 100);
      fill.style.width = `${p}%`;
      pct.textContent = `${p}%`;
      await new Promise((r) => setTimeout(r, 15));
    }
    await bleDataChar.writeValue(new TextEncoder().encode('END'));
    await sendToHardware(`PLAY:${studioBinName}`);
  } else if (espState.controlMode === 'live' && espState.usbConnected) {
    logSerial(`[USB DATA] Flashing ${studioBinName} (${binBytes.length} bytes) to LittleFS...`, 'cmd');
    fill.style.width = '45%';
    pct.textContent = '45%';
    let binary = '';
    for (let i = 0; i < binBytes.length; i++) binary += String.fromCharCode(binBytes[i]);
    const b64 = btoa(binary);
    await fetch('/api/upload', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ filename: studioBinName, dataBase64: b64 }),
    });
    fill.style.width = '100%';
    pct.textContent = '100%';
  } else {
    fill.style.width = '100%';
    pct.textContent = '100%';
    logSerial(`[SIM DATA] Flashed virtual ${studioBinName} (${binBytes.length} bytes)`, 'cmd');
  }

  triggerHaptic('DOUBLE_CLICK');
  espState.customAnimation = studioFrames;
  espState.customAnimFrame = 0;
  setScreenByIndex(SCREENS.CUSTOM_ANIM);

  setTimeout(() => {
    btn.disabled = false;
    wrap.style.display = 'none';
    fill.style.width = '0%';
  }, 900);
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

cells.forEach((cell) => {
  cell.addEventListener('click', () => {
    const idx = parseInt(cell.getAttribute('data-idx'), 10);
    if (board[idx] !== '' || !playerTurn || gameOver) return;
    board[idx] = 'X';
    cell.textContent = 'X';
    cell.classList.add('x-cell');
    playerTurn = false;

    if (checkWinner('X')) {
      gameOver = true;
      userWins++;
      document.getElementById('userScore').textContent = userWins;
      gameStatus.textContent = 'You Win!';
      handleCommand('REACT:WIN');
      return;
    }
    if (!board.includes('')) {
      gameOver = true;
      ties++;
      document.getElementById('tieScore').textContent = ties;
      gameStatus.textContent = "It's a Draw!";
      handleCommand('REACT:DRAW');
      return;
    }

    gameStatus.textContent = 'Buddy is thinking...';
    handleCommand('REACT:THINK');
    setTimeout(makeAiMove, 600);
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
      gameStatus.textContent = 'Buddy Wins!';
      handleCommand('REACT:LOSE');
      return;
    }
    if (!board.includes('')) {
      gameOver = true;
      ties++;
      document.getElementById('tieScore').textContent = ties;
      gameStatus.textContent = "It's a Draw!";
      handleCommand('REACT:DRAW');
      return;
    }
    gameStatus.textContent = 'Your Turn (X)';
    handleCommand('REACT:NORMAL');
  }
}

function findBestMove() {
  for (let i = 0; i < 9; i++) {
    if (board[i] === '') {
      board[i] = 'O';
      if (checkWinner('O')) { board[i] = ''; return i; }
      board[i] = '';
    }
  }
  for (let i = 0; i < 9; i++) {
    if (board[i] === '') {
      board[i] = 'X';
      if (checkWinner('X')) { board[i] = ''; return i; }
      board[i] = '';
    }
  }
  if (board[4] === '') return 4;
  const avail = [];
  for (let i = 0; i < 9; i++) if (board[i] === '') avail.push(i);
  return avail.length > 0 ? avail[Math.floor(Math.random() * avail.length)] : -1;
}

function checkWinner(p) {
  const lines = [
    [0, 1, 2], [3, 4, 5], [6, 7, 8],
    [0, 3, 6], [1, 4, 7], [2, 5, 8],
    [0, 4, 8], [2, 4, 6],
  ];
  return lines.some((l) => board[l[0]] === p && board[l[1]] === p && board[l[2]] === p);
}

document.getElementById('resetGameBtn').addEventListener('click', () => {
  board = Array(9).fill('');
  playerTurn = true;
  gameOver = false;
  gameStatus.textContent = 'Your Turn (X)';
  cells.forEach((c) => {
    c.textContent = '';
    c.className = 'cell';
  });
  handleCommand('REACT:NORMAL');
});

document.getElementById('clearSerialBtn').addEventListener('click', () => {
  document.getElementById('serialLogs').innerHTML = '';
});

// --- Main Loop & Initial Boot ---
function loop() {
  renderOled();
  requestAnimationFrame(loop);
}

renderStudioCanvas();
pollUsbBridgeStatus();
setInterval(pollUsbBridgeStatus, 1800);
updateTransportUi();
requestAnimationFrame(loop);
