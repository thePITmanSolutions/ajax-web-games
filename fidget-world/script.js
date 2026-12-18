// --- FRESH START IN EVERY NEW TAB ---
// Fidget World saves progress in sessionStorage, so refreshing keeps it but
// closing the tab (or opening the game in a new tab) starts again from zero.
// Older versions saved to localStorage; remove those leftovers once.
// Only keys starting with "fidget_" are touched, so other games are safe.
try {
  Object.keys(localStorage)
    .filter((k) => k.startsWith('fidget_'))
    .forEach((k) => localStorage.removeItem(k));
} catch (e) {
  // Storage blocked: nothing to clean up
}

// --- THEME DEFINITIONS ---
const themes = {
  pastel: {
    rows: ['#ffb3c6', '#ffd6a5', '#fdffb6', '#caffbf', '#bdb2ff'],
    ripples: ['#ffafcc', '#bde0fe', '#cdb4db', '#ffc8dd', '#a2d2ff'],
    sand: ['#f4dce6', '#ffd6e0', '#ffe5c4', '#fdf8c8', '#d8f8d8', '#e0d8ff'],
    sandHighlight: 'rgba(255, 255, 255, 0.55)',
    stones: [
      { top: '#f7edf5', bottom: '#d6c5dc' },
      { top: '#e8f4f8', bottom: '#b8d4e3' },
      { top: '#f5efe6', bottom: '#d8cbb8' },
      { top: '#eef7ed', bottom: '#c2dbc0' }
    ]
  },
  cyberpunk: {
    rows: ['#ff2a85', '#ff9e00', '#f9f871', '#00f5d4', '#9b5de5'],
    ripples: ['#ff2a85', '#00f5d4', '#00bbf9', '#fee440', '#9b5de5'],
    sand: ['#15102b', '#ff2a85', '#ff9e00', '#00f5d4', '#00bbf9', '#9b5de5'],
    sandHighlight: 'rgba(0, 245, 212, 0.45)',
    stones: [
      { top: '#3c2a6e', bottom: '#1b1238' },
      { top: '#184e68', bottom: '#0b2536' },
      { top: '#5e235c', bottom: '#2b0f2c' },
      { top: '#244d4d', bottom: '#102626' }
    ]
  },
  dark: {
    rows: ['#d9829b', '#dba476', '#ded18c', '#89bfa3', '#9d8ec7'],
    ripples: ['#d9829b', '#7cb5cc', '#9d8ec7', '#dba476', '#89bfa3'],
    sand: ['#221e2e', '#6e4c5b', '#755c48', '#6e6849', '#496356', '#564e6e'],
    sandHighlight: 'rgba(235, 230, 242, 0.25)',
    stones: [
      { top: '#59526b', bottom: '#363142' },
      { top: '#4a5b66', bottom: '#2d3840' },
      { top: '#665850', bottom: '#3d342f' },
      { top: '#4b5e54', bottom: '#2d3b34' }
    ]
  }
};

let currentThemeKey = sessionStorage.getItem('fidget_theme') || 'pastel';
if (!themes[currentThemeKey]) currentThemeKey = 'pastel';

// --- HAPTICS, MASTER VOLUME & WEB AUDIO SYNTHESIZER ---
const AudioCtx = window.AudioContext || window.webkitAudioContext;
let ctx = null;
let masterGain = null;

const soundToggle = document.getElementById('soundToggle');
const hapticToggle = document.getElementById('hapticToggle');
const volumeSlider = document.getElementById('masterVolume');
const ambientSelect = document.getElementById('ambientSelect');

const soundEnabled = () => (soundToggle ? soundToggle.checked : true);
const hapticEnabled = () => (hapticToggle ? hapticToggle.checked : true);

function triggerHaptic(pattern) {
  if (!hapticEnabled()) return;
  if ('vibrate' in navigator) {
    navigator.vibrate(pattern);
  }
}

function getMasterVolume() {
  if (!soundEnabled()) return 0;
  return volumeSlider ? parseFloat(volumeSlider.value) : 0.7;
}

function updateMasterGain() {
  if (!masterGain || !ctx) return;
  masterGain.gain.setTargetAtTime(getMasterVolume(), ctx.currentTime, 0.02);
}

function ensureAudio() {
  if (!ctx) {
    ctx = new AudioCtx();
    masterGain = ctx.createGain();
    masterGain.gain.value = getMasterVolume();
    masterGain.connect(ctx.destination);
  }
  if (ctx.state === 'suspended') ctx.resume();
  updateMasterGain();
}

if (volumeSlider) {
  const savedVol = sessionStorage.getItem('fidget_volume');
  if (savedVol !== null) volumeSlider.value = savedVol;
  volumeSlider.addEventListener('input', () => {
    sessionStorage.setItem('fidget_volume', volumeSlider.value);
    updateMasterGain();
  });
}

if (soundToggle) {
  soundToggle.addEventListener('change', () => {
    updateMasterGain();
    if (!soundToggle.checked) stopAmbient();
    else if (ambientSelect && ambientSelect.value !== 'off') startAmbient(ambientSelect.value);
  });
}

// --- LO-FI AMBIENT RAIN & STREAM GENERATOR ---
let ambientNodes = null;

function stopAmbient() {
  if (!ambientNodes) return;
  try {
    ambientNodes.source.stop();
    ambientNodes.lfo.stop();
    ambientNodes.source.disconnect();
    ambientNodes.lfo.disconnect();
  } catch (e) {
    // Already stopped
  }
  ambientNodes = null;
}

function startAmbient(mode) {
  stopAmbient();
  if (!mode || mode === 'off' || !soundEnabled()) return;
  ensureAudio();

  // 3-second looping pink-ish brown noise buffer for organic water/rain texture
  const duration = 3;
  const bufferSize = ctx.sampleRate * duration;
  const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  let lastOut = 0;
  for (let i = 0; i < bufferSize; i++) {
    const white = Math.random() * 2 - 1;
    data[i] = (lastOut + 0.04 * white) / 1.04;
    lastOut = data[i];
    data[i] *= 2.8;
  }

  const source = ctx.createBufferSource();
  source.buffer = buffer;
  source.loop = true;

  const filter = ctx.createBiquadFilter();
  const lfo = ctx.createOscillator();
  const lfoGain = ctx.createGain();
  const ambGain = ctx.createGain();

  if (mode === 'rain') {
    // Soft lo-fi rain: gentle bandpass + slow patter modulation
    filter.type = 'bandpass';
    filter.frequency.value = 950;
    filter.Q.value = 0.65;
    lfo.frequency.value = 0.22;
    lfoGain.gain.value = 180;
    ambGain.gain.value = 0.22;
  } else {
    // Babbling forest stream: warm lowpass + deeper wave swell
    filter.type = 'lowpass';
    filter.frequency.value = 520;
    filter.Q.value = 1.1;
    lfo.frequency.value = 0.35;
    lfoGain.gain.value = 210;
    ambGain.gain.value = 0.32;
  }

  lfo.connect(lfoGain);
  lfoGain.connect(filter.frequency);

  source.connect(filter);
  filter.connect(ambGain);
  ambGain.connect(masterGain);

  source.start();
  lfo.start();
  ambientNodes = { source, lfo };
}

if (ambientSelect) {
  ambientSelect.addEventListener('change', (e) => {
    triggerHaptic(10);
    if (e.target.value === 'off') stopAmbient();
    else startAmbient(e.target.value);
  });
}

// --- SOUND EFFECTS ---
function playPopSound(isPopped, pitchOffset = 0) {
  triggerHaptic(isPopped ? 22 : 14);
  if (!soundEnabled()) return;
  ensureAudio();
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  const startFreq = (isPopped ? 260 : 420) + pitchOffset;
  const endFreq = (isPopped ? 540 : 210) + pitchOffset;
  osc.frequency.setValueAtTime(startFreq, ctx.currentTime);
  osc.frequency.exponentialRampToValueAtTime(endFreq, ctx.currentTime + 0.06);

  gain.gain.setValueAtTime(0.25, ctx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.07);

  osc.connect(gain);
  gain.connect(masterGain);
  osc.start();
  osc.stop(ctx.currentTime + 0.07);
}

function playVictoryChime() {
  triggerHaptic([30, 40, 60]);
  if (!soundEnabled()) return;
  ensureAudio();
  const notes = [523.25, 659.25, 783.99, 1046.5];
  notes.forEach((freq, idx) => {
    const now = ctx.currentTime + idx * 0.075;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
    osc.connect(gain);
    gain.connect(masterGain);
    osc.start(now);
    osc.stop(now + 0.28);
  });
}

function playClickSound(freqBase = 900) {
  triggerHaptic(8);
  if (!soundEnabled()) return;
  ensureAudio();
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(freqBase + Math.random() * 180, ctx.currentTime);
  osc.frequency.exponentialRampToValueAtTime(120, ctx.currentTime + 0.025);

  gain.gain.setValueAtTime(0.15, ctx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.03);

  osc.connect(gain);
  gain.connect(masterGain);
  osc.start();
  osc.stop(ctx.currentTime + 0.03);
}

// --- KEYCAP SWITCH SOUND PROFILES ---
let currentSwitch = 'blue';

function playKeySwitchSound(isDown) {
  if (currentSwitch === 'blue') {
    triggerHaptic(isDown ? 18 : 11);
  } else if (currentSwitch === 'brown') {
    triggerHaptic(isDown ? 14 : 8);
  } else {
    triggerHaptic(isDown ? 10 : 6);
  }

  if (!soundEnabled()) return;
  ensureAudio();

  const now = ctx.currentTime;
  const jitter = (Math.random() - 0.5) * 30;

  if (currentSwitch === 'blue') {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime((isDown ? 1150 : 1450) + jitter, now);
    osc.frequency.exponentialRampToValueAtTime(isDown ? 260 : 340, now + 0.024);

    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.028);

    osc.connect(gain);
    gain.connect(masterGain);
    osc.start(now);
    osc.stop(now + 0.028);

    if (isDown) {
      const bottomOsc = ctx.createOscillator();
      const bottomGain = ctx.createGain();
      bottomOsc.type = 'triangle';
      bottomOsc.frequency.setValueAtTime(320 + jitter, now + 0.012);
      bottomOsc.frequency.exponentialRampToValueAtTime(95, now + 0.038);

      bottomGain.gain.setValueAtTime(0.15, now + 0.012);
      bottomGain.gain.exponentialRampToValueAtTime(0.001, now + 0.04);

      bottomOsc.connect(bottomGain);
      bottomGain.connect(masterGain);
      bottomOsc.start(now + 0.012);
      bottomOsc.stop(now + 0.04);
    }
  } else if (currentSwitch === 'brown') {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime((isDown ? 480 : 620) + jitter, now);
    osc.frequency.exponentialRampToValueAtTime(isDown ? 135 : 190, now + 0.034);

    gain.gain.setValueAtTime(0.2, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.038);

    osc.connect(gain);
    gain.connect(masterGain);
    osc.start(now);
    osc.stop(now + 0.038);
  } else {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime((isDown ? 155 : 210) + jitter * 0.4, now);
    osc.frequency.exponentialRampToValueAtTime(isDown ? 48 : 85, now + 0.055);

    gain.gain.setValueAtTime(isDown ? 0.34 : 0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);

    osc.connect(gain);
    gain.connect(masterGain);
    osc.start(now);
    osc.stop(now + 0.06);
  }
}

function playSquishSound(isCompressing) {
  triggerHaptic(isCompressing ? [15, 20, 25] : 12);
  if (!soundEnabled()) return;
  ensureAudio();
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(isCompressing ? 190 : 120, ctx.currentTime);
  osc.frequency.exponentialRampToValueAtTime(isCompressing ? 110 : 210, ctx.currentTime + 0.18);

  gain.gain.setValueAtTime(0.16, ctx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.2);

  osc.connect(gain);
  gain.connect(masterGain);
  osc.start();
  osc.stop(ctx.currentTime + 0.2);
}

function playWaterDrop() {
  triggerHaptic(10);
  if (!soundEnabled()) return;
  ensureAudio();
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  const base = 320 + Math.random() * 180;
  osc.frequency.setValueAtTime(base, ctx.currentTime);
  osc.frequency.exponentialRampToValueAtTime(base * 1.8, ctx.currentTime + 0.14);

  gain.gain.setValueAtTime(0.12, ctx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.16);

  osc.connect(gain);
  gain.connect(masterGain);
  osc.start();
  osc.stop(ctx.currentTime + 0.16);
}

let lastSandAudioTime = 0;
function playSandBrush() {
  triggerHaptic(5);
  if (!soundEnabled()) return;
  ensureAudio();
  const now = ctx.currentTime;
  if (now - lastSandAudioTime < 0.055) return;
  lastSandAudioTime = now;

  const bufferSize = Math.floor(ctx.sampleRate * 0.07);
  const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < bufferSize; i++) {
    data[i] = Math.random() * 2 - 1;
  }

  const noise = ctx.createBufferSource();
  noise.buffer = buffer;

  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.setValueAtTime(1600 + Math.random() * 600, now);
  filter.Q.value = 1.4;

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.07, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);

  noise.connect(filter);
  filter.connect(gain);
  gain.connect(masterGain);
  noise.start(now);
}

function playStoneThud() {
  triggerHaptic(16);
  if (!soundEnabled()) return;
  ensureAudio();
  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(175 + Math.random() * 25, now);
  osc.frequency.exponentialRampToValueAtTime(52, now + 0.09);

  gain.gain.setValueAtTime(0.28, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.095);

  osc.connect(gain);
  gain.connect(masterGain);
  osc.start(now);
  osc.stop(now + 0.095);
}

// --- 1. BUBBLE POPPER & TIMED SPEED-POPPING LOGIC ---
const shapes = {
  square: [
    1, 1, 1, 1, 1,
    1, 1, 1, 1, 1,
    1, 1, 1, 1, 1,
    1, 1, 1, 1, 1,
    1, 1, 1, 1, 1
  ],
  heart: [
    0, 1, 0, 1, 0,
    1, 1, 1, 1, 1,
    1, 1, 1, 1, 1,
    0, 1, 1, 1, 0,
    0, 0, 1, 0, 0
  ],
  diamond: [
    0, 0, 1, 0, 0,
    0, 1, 1, 1, 0,
    1, 1, 1, 1, 1,
    0, 1, 1, 1, 0,
    0, 0, 1, 0, 0
  ]
};

const popBoard = document.getElementById('popBoard');
const resetBubblesBtn = document.getElementById('resetBubblesBtn');
const speedHud = document.getElementById('speedHud');
const popScoreEl = document.getElementById('popScore');
const popTimerEl = document.getElementById('popTimer');
const popBestEl = document.getElementById('popBest');

let currentShape = 'square';
let currentPopMode = 'free';
let isResetting = false;

let speedScore = 0;
let speedTotal = 0;
let speedStartTime = null;
let speedFinished = false;
let targetBubbleBtn = null;

function getBestKey(shape) {
  return `fidget_best_time_${shape}`;
}

function loadBestTime(shape) {
  const saved = sessionStorage.getItem(getBestKey(shape));
  return saved ? parseFloat(saved) : null;
}

function updateSpeedHud(elapsedSeconds = 0) {
  popScoreEl.textContent = `${speedScore} / ${speedTotal}`;
  popTimerEl.textContent = `${elapsedSeconds.toFixed(2)}s`;
  const best = loadBestTime(currentShape);
  popBestEl.textContent = best !== null ? `${best.toFixed(2)}s` : '--';
}

function pickNextTargetBubble() {
  if (targetBubbleBtn) {
    targetBubbleBtn.classList.remove('target');
    targetBubbleBtn = null;
  }
  const remaining = Array.from(popBoard.querySelectorAll('.bubble:not(.hidden):not(.popped)'));
  if (remaining.length === 0) return;
  targetBubbleBtn = remaining[Math.floor(Math.random() * remaining.length)];
  targetBubbleBtn.classList.add('target');
}

function setupSpeedRun() {
  const activeBubbles = Array.from(popBoard.querySelectorAll('.bubble:not(.hidden)'));
  activeBubbles.forEach(b => b.classList.remove('popped', 'target'));
  speedScore = 0;
  speedTotal = activeBubbles.length;
  speedStartTime = null;
  speedFinished = false;
  updateSpeedHud(0);
  pickNextTargetBubble();
}

function handleBubblePress(btn) {
  if (isResetting) return;

  if (currentPopMode === 'free') {
    const popped = btn.classList.toggle('popped');
    playPopSound(popped);
    return;
  }

  if (speedFinished || btn !== targetBubbleBtn) {
    triggerHaptic(6);
    return;
  }

  if (speedStartTime === null) {
    speedStartTime = performance.now();
  }

  btn.classList.remove('target');
  btn.classList.add('popped');
  speedScore += 1;
  playPopSound(true, speedScore * 14);

  if (speedScore >= speedTotal) {
    speedFinished = true;
    targetBubbleBtn = null;
    const finalTime = (performance.now() - speedStartTime) / 1000;
    const prevBest = loadBestTime(currentShape);
    if (prevBest === null || finalTime < prevBest) {
      sessionStorage.setItem(getBestKey(currentShape), finalTime.toFixed(2));
    }
    updateSpeedHud(finalTime);
    playVictoryChime();
  } else {
    updateSpeedHud((performance.now() - speedStartTime) / 1000);
    pickNextTargetBubble();
  }
}

function recolorBubbles() {
  const rowColors = themes[currentThemeKey].rows;
  popBoard.querySelectorAll('.bubble').forEach((btn) => {
    const idx = parseInt(btn.dataset.index, 10);
    btn.style.backgroundColor = rowColors[Math.floor(idx / 5)];
  });
}

function renderBubbles() {
  popBoard.innerHTML = '';
  targetBubbleBtn = null;
  const mask = shapes[currentShape];
  const rowColors = themes[currentThemeKey].rows;
  mask.forEach((visible, idx) => {
    const btn = document.createElement('button');
    btn.className = 'bubble' + (visible ? '' : ' hidden');
    btn.style.backgroundColor = rowColors[Math.floor(idx / 5)];
    btn.dataset.index = idx;
    btn.addEventListener('pointerdown', () => handleBubblePress(btn));
    popBoard.appendChild(btn);
  });

  if (currentPopMode === 'speed') {
    speedHud.hidden = false;
    resetBubblesBtn.textContent = 'New Speed Run';
    setupSpeedRun();
  } else {
    speedHud.hidden = true;
    resetBubblesBtn.textContent = 'Reset All Bubbles';
  }
}

resetBubblesBtn.addEventListener('click', () => {
  if (isResetting) return;

  if (currentPopMode === 'speed') {
    triggerHaptic(14);
    setupSpeedRun();
    return;
  }

  const poppedBubbles = Array.from(popBoard.querySelectorAll('.bubble.popped:not(.hidden)'));
  if (poppedBubbles.length === 0) {
    triggerHaptic(10);
    return;
  }

  isResetting = true;
  let maxDelay = 0;

  poppedBubbles.forEach((btn) => {
    const idx = parseInt(btn.dataset.index, 10);
    const row = Math.floor(idx / 5);
    const col = idx % 5;
    const waveStep = row + col;
    const delay = waveStep * 55;
    if (delay > maxDelay) maxDelay = delay;

    setTimeout(() => {
      btn.classList.remove('popped');
      playPopSound(false, waveStep * 25);
    }, delay);
  });

  setTimeout(() => {
    isResetting = false;
  }, maxDelay + 120);
});

document.querySelectorAll('#popModeTabs button').forEach(tab => {
  tab.addEventListener('click', () => {
    if (isResetting) return;
    document.querySelectorAll('#popModeTabs button').forEach(b => b.classList.remove('active'));
    tab.classList.add('active');
    currentPopMode = tab.dataset.mode;
    triggerHaptic(12);
    renderBubbles();
  });
});

document.querySelectorAll('#shapeTabs button').forEach(tab => {
  tab.addEventListener('click', () => {
    if (isResetting) return;
    document.querySelectorAll('#shapeTabs button').forEach(b => b.classList.remove('active'));
    tab.classList.add('active');
    currentShape = tab.dataset.shape;
    triggerHaptic(12);
    renderBubbles();
  });
});
renderBubbles();

// --- 2. SPRING SLIDER & NOTCHED DIAL PHYSICS ---
const resistanceInput = document.getElementById('resistance');
const track = document.getElementById('sliderTrack');
const thumb = document.getElementById('sliderThumb');
let sliderPos = 0, sliderVel = 0, draggingSlider = false, lastNotch = 0;

track.addEventListener('pointerdown', (e) => {
  draggingSlider = true;
  updateSliderFromEvent(e);
});

window.addEventListener('pointermove', (e) => {
  if (draggingSlider) updateSliderFromEvent(e);
});

window.addEventListener('pointerup', () => {
  draggingSlider = false;
});

function updateSliderFromEvent(e) {
  const rect = track.getBoundingClientRect();
  const max = rect.width - thumb.offsetWidth;
  sliderPos = Math.max(0, Math.min(max, e.clientX - rect.left - thumb.offsetWidth / 2));
  sliderVel = 0;
}

const dial = document.getElementById('dial');
let dialAngle = 0, dialVel = 0, draggingDial = false, prevDialAngle = 0, lastDialTick = 0;

function getElementAngle(el, e) {
  const rect = el.getBoundingClientRect();
  const cx = rect.left + rect.width / 2;
  const cy = rect.top + rect.height / 2;
  return Math.atan2(e.clientY - cy, e.clientX - cx) * (180 / Math.PI);
}

dial.addEventListener('pointerdown', (e) => {
  draggingDial = true;
  prevDialAngle = getElementAngle(dial, e);
  dialVel = 0;
});

window.addEventListener('pointermove', (e) => {
  if (!draggingDial) return;
  const current = getElementAngle(dial, e);
  let delta = current - prevDialAngle;
  if (delta > 180) delta -= 360;
  if (delta < -180) delta += 360;
  dialAngle += delta;
  dialVel = delta;
  prevDialAngle = current;
});

window.addEventListener('pointerup', () => {
  draggingDial = false;
});

// --- 3. FLUID RIPPLES CANVAS ---
const canvas = document.getElementById('rippleCanvas');
const c2d = canvas.getContext('2d');
const ripples = [];

function addRipple(x, y) {
  const palette = themes[currentThemeKey].ripples;
  ripples.push({
    x,
    y,
    radius: 4,
    alpha: 0.85,
    color: palette[Math.floor(Math.random() * palette.length)]
  });
  if (Math.random() < 0.35) playWaterDrop();
}

let drawingWater = false;
canvas.addEventListener('pointerdown', (e) => {
  drawingWater = true;
  const r = canvas.getBoundingClientRect();
  addRipple(
    (e.clientX - r.left) * (canvas.width / r.width),
    (e.clientY - r.top) * (canvas.height / r.height)
  );
});

canvas.addEventListener('pointermove', (e) => {
  if (!drawingWater) return;
  const r = canvas.getBoundingClientRect();
  addRipple(
    (e.clientX - r.left) * (canvas.width / r.width),
    (e.clientY - r.top) * (canvas.height / r.height)
  );
});

window.addEventListener('pointerup', () => {
  drawingWater = false;
});

// --- 4. MECHANICAL KEYBOARD FIDGET ---
const keycaps = document.querySelectorAll('.keycap');

document.querySelectorAll('#switchTabs button').forEach((tab) => {
  tab.addEventListener('click', () => {
    document.querySelectorAll('#switchTabs button').forEach(b => b.classList.remove('active'));
    tab.classList.add('active');
    currentSwitch = tab.dataset.switch;
    playKeySwitchSound(true);
  });
});

function pressKeycap(btn) {
  if (!btn || btn.classList.contains('pressed')) return;
  btn.classList.add('pressed');
  playKeySwitchSound(true);
}

function releaseKeycap(btn) {
  if (!btn || !btn.classList.contains('pressed')) return;
  btn.classList.remove('pressed');
  playKeySwitchSound(false);
}

keycaps.forEach((btn) => {
  btn.addEventListener('pointerdown', () => pressKeycap(btn));
  btn.addEventListener('pointerup', () => releaseKeycap(btn));
  btn.addEventListener('pointerleave', () => releaseKeycap(btn));
});

window.addEventListener('keydown', (e) => {
  const key = e.key.toLowerCase();
  const btn = document.querySelector(`.keycap[data-key="${key}"]`);
  if (btn && !e.repeat) pressKeycap(btn);
});

window.addEventListener('keyup', (e) => {
  const key = e.key.toLowerCase();
  const btn = document.querySelector(`.keycap[data-key="${key}"]`);
  if (btn) releaseKeycap(btn);
});

// --- 5. FIDGET SPINNER ---
const spinner = document.getElementById('fidgetSpinner');
let spinAngle = 0, spinVel = 0, draggingSpinner = false, prevSpinAngle = 0, lastSpinTick = 0;

spinner.addEventListener('pointerdown', (e) => {
  draggingSpinner = true;
  prevSpinAngle = getElementAngle(spinner, e);
  spinVel = 0;
});

window.addEventListener('pointermove', (e) => {
  if (!draggingSpinner) return;
  const current = getElementAngle(spinner, e);
  let delta = current - prevSpinAngle;
  if (delta > 180) delta -= 360;
  if (delta < -180) delta += 360;
  spinAngle += delta;
  spinVel = delta * 1.35;
  prevSpinAngle = current;
});

window.addEventListener('pointerup', () => {
  draggingSpinner = false;
});

// --- 6. PICK-A-SQUISHY ---
const squishyToy = document.getElementById('squishyToy');
const squishyPress = document.getElementById('squishyPress');
const squishyFaces = {
  cat: { idle: '^ ◡ ^', squished: '> ﹏ <' },
  cloud: { idle: '• ᴗ •', squished: '≧ ◡ ≦' },
  boba: { idle: 'ᵔ ᵕ ᵔ', squished: '> ᴗ <' }
};
let currentSquishy = 'cat';

function compressSquishy() {
  if (squishyToy.classList.contains('squished')) return;
  squishyToy.classList.add('squished');
  squishyPress.classList.add('squished');
  squishyToy.querySelector('.squishy-face').textContent = squishyFaces[currentSquishy].squished;
  playSquishSound(true);
}

function releaseSquishy() {
  if (!squishyToy.classList.contains('squished')) return;
  squishyToy.classList.remove('squished');
  squishyPress.classList.remove('squished');
  squishyToy.querySelector('.squishy-face').textContent = squishyFaces[currentSquishy].idle;
  playSquishSound(false);
}

squishyToy.addEventListener('pointerdown', compressSquishy);
window.addEventListener('pointerup', releaseSquishy);

document.querySelectorAll('#squishyTabs button').forEach((tab) => {
  tab.addEventListener('click', () => {
    document.querySelectorAll('#squishyTabs button').forEach(b => b.classList.remove('active'));
    tab.classList.add('active');
    currentSquishy = tab.dataset.squishy;
    squishyToy.className = `squishy squishy-${currentSquishy}`;
    squishyPress.classList.remove('squished');
    squishyToy.querySelector('.squishy-face').textContent = squishyFaces[currentSquishy].idle;
    triggerHaptic(12);
  });
});

// --- 7. ZEN KINETIC SAND & STONES ---
const sandCanvas = document.getElementById('sandCanvas');
const sandCtx = sandCanvas.getContext('2d');
const sandCols = 80;
const sandRows = 55;
const cellW = sandCanvas.width / sandCols;
const cellH = sandCanvas.height / sandRows;
let sandGrid = [];

let zenStones = [];
let draggedStone = null;
let dragStoneOffset = { x: 0, y: 0 };

let currentSandMode = 'rake';
let sculptingSand = false;
let prevSandPt = null;

function resetDefaultStones() {
  zenStones = [
    { x: 96, y: 84, rx: 22, ry: 16, angle: -0.25, themeIdx: 0 },
    { x: 228, y: 142, rx: 18, ry: 13, angle: 0.3, themeIdx: 1 }
  ];
}

function initSandGrid() {
  sandGrid = Array.from({ length: sandRows }, (_, r) =>
    Array.from({ length: sandCols }, (__, c) => {
      const band = Math.floor(((r + c * 0.35) / (sandRows + sandCols * 0.35)) * 5);
      return Math.min(5, Math.max(1, band + 1));
    })
  );
  drawSand();
}

function carveStoneImpression(cx, cy, rx, ry) {
  const gxMin = Math.max(0, Math.floor((cx - rx) / cellW));
  const gxMax = Math.min(sandCols - 1, Math.ceil((cx + rx) / cellW));
  const gyMin = Math.max(0, Math.floor((cy - ry) / cellH));
  const gyMax = Math.min(sandRows - 1, Math.ceil((cy + ry) / cellH));

  for (let r = gyMin; r <= gyMax; r++) {
    for (let c = gxMin; c <= gxMax; c++) {
      const px = (c + 0.5) * cellW;
      const py = (r + 0.5) * cellH;
      const dx = (px - cx) / rx;
      const dy = (py - cy) / ry;
      if (dx * dx + dy * dy <= 0.85) {
        sandGrid[r][c] = 0;
      }
    }
  }
}

function drawZenStones() {
  const stoneThemes = themes[currentThemeKey].stones;
  zenStones.forEach((stone) => {
    const theme = stoneThemes[stone.themeIdx % stoneThemes.length];
    sandCtx.save();
    sandCtx.translate(stone.x, stone.y);
    sandCtx.rotate(stone.angle);

    sandCtx.beginPath();
    sandCtx.ellipse(2, 4, stone.rx + 2, stone.ry + 2, 0, 0, Math.PI * 2);
    sandCtx.fillStyle = 'rgba(0, 0, 0, 0.28)';
    sandCtx.fill();

    const grad = sandCtx.createRadialGradient(
      -stone.rx * 0.3,
      -stone.ry * 0.35,
      2,
      0,
      0,
      Math.max(stone.rx, stone.ry)
    );
    grad.addColorStop(0, theme.top);
    grad.addColorStop(1, theme.bottom);

    sandCtx.beginPath();
    sandCtx.ellipse(0, 0, stone.rx, stone.ry, 0, 0, Math.PI * 2);
    sandCtx.fillStyle = grad;
    sandCtx.fill();

    sandCtx.beginPath();
    sandCtx.ellipse(-stone.rx * 0.28, -stone.ry * 0.28, stone.rx * 0.35, stone.ry * 0.2, -0.2, 0, Math.PI * 2);
    sandCtx.fillStyle = 'rgba(255, 255, 255, 0.42)';
    sandCtx.fill();

    sandCtx.restore();
  });
}

function drawSand() {
  const activeTheme = themes[currentThemeKey];
  const sandPalette = activeTheme.sand;
  for (let r = 0; r < sandRows; r++) {
    for (let c = 0; c < sandCols; c++) {
      const val = sandGrid[r][c];
      sandCtx.fillStyle = sandPalette[val];
      sandCtx.fillRect(c * cellW, r * cellH, cellW + 0.6, cellH + 0.6);

      if (val > 0 && r > 0 && sandGrid[r - 1][c] === 0) {
        sandCtx.fillStyle = activeTheme.sandHighlight;
        sandCtx.fillRect(c * cellW, r * cellH, cellW, 1.5);
      }
    }
  }
  drawZenStones();
}

function findStoneAt(x, y) {
  for (let i = zenStones.length - 1; i >= 0; i--) {
    const s = zenStones[i];
    const dx = x - s.x;
    const dy = y - s.y;
    if ((dx * dx) / ((s.rx + 5) ** 2) + (dy * dy) / ((s.ry + 5) ** 2) <= 1) {
      return s;
    }
  }
  return null;
}

function applySandTool(x, y) {
  const gx = Math.floor(x / cellW);
  const gy = Math.floor(y / cellH);

  if (currentSandMode === 'rake') {
    const offsets = [-3, 0, 3];
    offsets.forEach((off) => {
      const tx = gx + off;
      const ty = gy + off;
      if (ty >= 0 && ty < sandRows && tx >= 0 && tx < sandCols) {
        sandGrid[ty][tx] = 0;
      }
    });
  } else if (currentSandMode === 'sculpt') {
    const colorIdx = 1 + Math.floor((x / sandCanvas.width) * 5);
    for (let dy = -2; dy <= 2; dy++) {
      for (let dx = -2; dx <= 2; dx++) {
        if (dx * dx + dy * dy <= 5 && Math.random() < 0.7) {
          const nx = gx + dx;
          const ny = gy + dy;
          if (ny >= 0 && ny < sandRows && nx >= 0 && nx < sandCols) {
            sandGrid[ny][nx] = Math.min(5, Math.max(1, colorIdx));
          }
        }
      }
    }
  }
  playSandBrush();
}

function getSandCoords(e) {
  const r = sandCanvas.getBoundingClientRect();
  return {
    x: (e.clientX - r.left) * (sandCanvas.width / r.width),
    y: (e.clientY - r.top) * (sandCanvas.height / r.height)
  };
}

sandCanvas.addEventListener('pointerdown', (e) => {
  const pt = getSandCoords(e);
  const hitStone = findStoneAt(pt.x, pt.y);

  if (hitStone) {
    draggedStone = hitStone;
    dragStoneOffset = { x: pt.x - hitStone.x, y: pt.y - hitStone.y };
    zenStones = zenStones.filter(s => s !== hitStone);
    zenStones.push(hitStone);
    playStoneThud();
    drawSand();
    return;
  }

  if (currentSandMode === 'stones') {
    if (zenStones.length >= 6) zenStones.shift();
    const newStone = {
      x: Math.max(24, Math.min(sandCanvas.width - 24, pt.x)),
      y: Math.max(18, Math.min(sandCanvas.height - 18, pt.y)),
      rx: 16 + Math.random() * 8,
      ry: 12 + Math.random() * 6,
      angle: (Math.random() - 0.5) * 0.7,
      themeIdx: zenStones.length
    };
    zenStones.push(newStone);
    carveStoneImpression(newStone.x, newStone.y, newStone.rx, newStone.ry);
    playStoneThud();
    drawSand();
    return;
  }

  sculptingSand = true;
  prevSandPt = pt;
  applySandTool(pt.x, pt.y);
  drawSand();
});

sandCanvas.addEventListener('pointermove', (e) => {
  const pt = getSandCoords(e);

  if (draggedStone) {
    draggedStone.x = Math.max(20, Math.min(sandCanvas.width - 20, pt.x - dragStoneOffset.x));
    draggedStone.y = Math.max(16, Math.min(sandCanvas.height - 16, pt.y - dragStoneOffset.y));
    carveStoneImpression(draggedStone.x, draggedStone.y, draggedStone.rx, draggedStone.ry);
    playSandBrush();
    drawSand();
    return;
  }

  if (!sculptingSand) return;
  if (prevSandPt) {
    const dist = Math.hypot(pt.x - prevSandPt.x, pt.y - prevSandPt.y);
    const steps = Math.max(1, Math.floor(dist / 3));
    for (let s = 1; s <= steps; s++) {
      const ix = prevSandPt.x + ((pt.x - prevSandPt.x) * s) / steps;
      const iy = prevSandPt.y + ((pt.y - prevSandPt.y) * s) / steps;
      applySandTool(ix, iy);
    }
  }
  prevSandPt = pt;
  drawSand();
});

window.addEventListener('pointerup', () => {
  if (draggedStone) {
    playStoneThud();
    draggedStone = null;
  }
  sculptingSand = false;
  prevSandPt = null;
});

document.querySelectorAll('#sandTabs button').forEach((tab) => {
  tab.addEventListener('click', () => {
    document.querySelectorAll('#sandTabs button').forEach(b => b.classList.remove('active'));
    tab.classList.add('active');
    currentSandMode = tab.dataset.sand;
    triggerHaptic(12);
  });
});

document.getElementById('smoothSandBtn').addEventListener('click', () => {
  playSandBrush();
  triggerHaptic([12, 18, 12]);
  resetDefaultStones();
  initSandGrid();
});

resetDefaultStones();
initSandGrid();

// --- THEME SWITCHER ---
const themeSelect = document.getElementById('themeSelect');

function applyTheme(themeKey) {
  currentThemeKey = themeKey;
  document.body.dataset.theme = themeKey;
  if (themeSelect) themeSelect.value = themeKey;
  sessionStorage.setItem('fidget_theme', themeKey);
  recolorBubbles();
  drawSand();
}

if (themeSelect) {
  themeSelect.addEventListener('change', (e) => {
    triggerHaptic(14);
    playClickSound(1100);
    applyTheme(e.target.value);
  });
}

applyTheme(currentThemeKey);

// --- MAIN ANIMATION LOOP ---
function loop() {
  const damping = parseFloat(resistanceInput.value);

  // Update Speed-Popping Live Timer
  if (currentPopMode === 'speed' && speedStartTime !== null && !speedFinished) {
    const elapsed = (performance.now() - speedStartTime) / 1000;
    popTimerEl.textContent = `${elapsed.toFixed(2)}s`;
  }

  // Update Slider Spring
  if (!draggingSlider) {
    const force = -sliderPos * (damping * 0.4);
    sliderVel = (sliderVel + force) * (1 - damping);
    sliderPos += sliderVel;
    // Keep the thumb on the track: bounce off the left end instead of
    // overshooting past it (low resistance used to fling it off the track).
    const sliderMax = Math.max(0, track.clientWidth - thumb.offsetWidth);
    if (sliderPos < 0) {
      sliderPos = 0;
      sliderVel = -sliderVel * 0.4;
    } else if (sliderPos > sliderMax) {
      sliderPos = sliderMax;
      sliderVel = 0;
    }
    if (Math.abs(sliderPos) < 0.2 && Math.abs(sliderVel) < 0.2) {
      sliderPos = 0;
      sliderVel = 0;
    }
  }
  thumb.style.transform = `translateX(${sliderPos}px)`;

  const notch = Math.floor(sliderPos / 28);
  if (notch !== lastNotch) {
    playClickSound(900);
    lastNotch = notch;
  }

  // Update Dial Inertia
  if (!draggingDial) {
    dialAngle += dialVel;
    dialVel *= (1 - damping * 0.35);
    if (Math.abs(dialVel) < 0.05) dialVel = 0;
  }
  dial.style.transform = `rotate(${dialAngle}deg)`;

  const tick = Math.floor(dialAngle / 20);
  if (tick !== lastDialTick) {
    playClickSound(900);
    lastDialTick = tick;
  }

  // Update Fidget Spinner Inertia
  if (!draggingSpinner) {
    spinAngle += spinVel;
    spinVel *= (1 - damping * 0.06);
    if (Math.abs(spinVel) < 0.05) spinVel = 0;
  }
  spinner.style.transform = `rotate(${spinAngle}deg)`;

  const spinTick = Math.floor(spinAngle / 60);
  if (spinTick !== lastSpinTick) {
    playClickSound(1250);
    lastSpinTick = spinTick;
  }

  // Render Ripples
  c2d.clearRect(0, 0, canvas.width, canvas.height);
  for (let i = ripples.length - 1; i >= 0; i--) {
    const rp = ripples[i];
    rp.radius += 1.6;
    rp.alpha -= 0.015;
    if (rp.alpha <= 0) {
      ripples.splice(i, 1);
      continue;
    }
    c2d.beginPath();
    c2d.arc(rp.x, rp.y, rp.radius, 0, Math.PI * 2);
    c2d.strokeStyle = rp.color;
    c2d.globalAlpha = rp.alpha;
    c2d.lineWidth = 3;
    c2d.stroke();
  }
  c2d.globalAlpha = 1;

  requestAnimationFrame(loop);
}

loop();
