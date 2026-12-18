// Fidget World extras, part 2: Newton's Cradle, Fidget Cube, Silly Sound Board,
// Daily Mystery Toy and Sticker Book. Loaded after extras.js and uses its
// helpers (window.FidgetWorld) plus the sound setup in script.js.
(() => {
  'use strict';
  const FW = window.FidgetWorld;
  const { addPoints, toast, tone, noise, confettiAt, playFanfare, addSquishyTab, emit, loadJSON, saveJSON, isCalm } = FW;

  // A raw oscillator for sounds that need more than tone() can do.
  function osc(type, freq, start, dur, vol, connectTo) {
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, start);
    g.gain.setValueAtTime(vol, start);
    g.gain.exponentialRampToValueAtTime(0.001, start + dur);
    o.connect(g);
    g.connect(connectTo || masterGain);
    o.start(start);
    o.stop(start + dur + 0.05);
    return o;
  }

  function ready() {
    if (!soundEnabled()) return false;
    ensureAudio();
    return true;
  }

  // ======================= 14. NEWTON'S CRADLE =======================
  const cradleCanvas = document.getElementById('cradleCanvas');
  const cc = cradleCanvas.getContext('2d');
  const CW = cradleCanvas.width;
  const BALLS = 5;
  const BR = 18; // ball radius
  const PIVOT_Y = 26;
  const LEN = 120;
  const MAX_SWING = 0.6; // keeps the end balls inside the box
  const pivots = [];
  for (let i = 0; i < BALLS; i++) pivots.push(CW / 2 + (i - (BALLS - 1) / 2) * BR * 2);
  const theta = new Array(BALLS).fill(0);
  const omega = new Array(BALLS).fill(0);
  let cradleDrag = null;
  let clacks = Number(sessionStorage.getItem('fidget_clacks')) || 0;
  const clackCountEl = document.getElementById('clackCount');
  clackCountEl.textContent = clacks;
  let lastClack = 0;

  function cradlePos(e) {
    const r = cradleCanvas.getBoundingClientRect();
    return { x: (e.clientX - r.left) * (CW / r.width), y: (e.clientY - r.top) * (cradleCanvas.height / r.height) };
  }

  function ballX(i) { return pivots[i] + LEN * Math.sin(theta[i]); }
  function ballY(i) { return PIVOT_Y + LEN * Math.cos(theta[i]); }

  cradleCanvas.addEventListener('pointerdown', (e) => {
    const p = cradlePos(e);
    let hit = -1;
    for (let i = 0; i < BALLS; i++) {
      if (Math.hypot(p.x - ballX(i), p.y - ballY(i)) < BR + 8) hit = i;
    }
    if (hit < 0) return;
    cradleCanvas.setPointerCapture(e.pointerId);
    let group = null;
    if (hit < 2) group = { from: 0, to: hit, side: -1 };
    else if (hit > 2) group = { from: hit, to: BALLS - 1, side: 1 };
    cradleDrag = { ball: hit, group, startX: p.x };
    addPoints(1);
  });

  cradleCanvas.addEventListener('pointermove', (e) => {
    if (!cradleDrag) return;
    const p = cradlePos(e);
    if (!cradleDrag.group) {
      // Middle ball: wait to see which way it is pulled.
      if (Math.abs(p.x - cradleDrag.startX) < 4) return;
      cradleDrag.group = p.x < cradleDrag.startX
        ? { from: 0, to: 2, side: -1 }
        : { from: 2, to: BALLS - 1, side: 1 };
    }
    const { from, to, side } = cradleDrag.group;
    const piv = pivots[cradleDrag.ball];
    let a = Math.atan2(p.x - piv, Math.max(10, p.y - PIVOT_Y));
    a = side < 0 ? Math.max(-MAX_SWING, Math.min(0, a)) : Math.min(MAX_SWING, Math.max(0, a));
    for (let i = from; i <= to; i++) {
      theta[i] = a;
      omega[i] = 0;
    }
  });

  function releaseCradle() { cradleDrag = null; }
  cradleCanvas.addEventListener('pointerup', releaseCradle);
  cradleCanvas.addEventListener('pointercancel', releaseCradle);

  function clackSound(strength) {
    const now = performance.now();
    if (now - lastClack < 35) return;
    lastClack = now;
    clacks += 1;
    clackCountEl.textContent = clacks;
    sessionStorage.setItem('fidget_clacks', String(clacks));
    if (clacks === 100) emit('cradle-100');
    triggerHaptic(10);
    const vol = Math.min(0.3, 0.05 + strength * 0.06);
    noise(0.025, 'bandpass', 3500, 2500, vol * 1.6, 0, 3);
    tone(2600, 2500, 0.06, 'sine', vol * 0.5);
    tone(4100, 4000, 0.04, 'sine', vol * 0.25);
  }

  function inGroup(i) {
    if (!cradleDrag || !cradleDrag.group) return cradleDrag && cradleDrag.ball === i;
    return i >= cradleDrag.group.from && i <= cradleDrag.group.to;
  }

  function updateCradle() {
    const steps = 12;
    const dt = (isCalm() ? 0.55 : 1) / 60 / steps;
    const k = 22; // g / L
    for (let s = 0; s < steps; s++) {
      for (let i = 0; i < BALLS; i++) {
        if (inGroup(i)) continue;
        omega[i] += -k * Math.sin(theta[i]) * dt;
        omega[i] *= 0.99985;
        theta[i] += omega[i] * dt;
      }
      for (let i = 0; i < BALLS - 1; i++) {
        const gap = ballX(i + 1) - ballX(i) - BR * 2;
        if (gap > 0.01) continue;
        const vi = omega[i] * Math.cos(theta[i]);
        const vj = omega[i + 1] * Math.cos(theta[i + 1]);
        if (vi - vj <= 0) continue;
        if (inGroup(i) || inGroup(i + 1)) {
          // Hitting a ball you're holding: bounce back.
          if (!inGroup(i)) omega[i] = -omega[i] * 0.5;
          if (!inGroup(i + 1)) omega[i + 1] = -omega[i + 1] * 0.5;
          continue;
        }
        const t = omega[i];
        omega[i] = omega[i + 1] * 0.995;
        omega[i + 1] = t * 0.995;
        if (Math.abs(vi - vj) > 0.25) clackSound(Math.abs(vi - vj));
      }
    }
    for (let i = 0; i < BALLS; i++) {
      if (Math.abs(theta[i]) < 0.0015 && Math.abs(omega[i]) < 0.01) { theta[i] = 0; omega[i] = 0; }
    }
  }

  function drawCradle() {
    const H = cradleCanvas.height;
    cc.clearRect(0, 0, CW, H);
    const style = getComputedStyle(document.body);
    const frame = style.getPropertyValue('--lavender').trim() || '#bdb2ff';
    // Frame
    cc.lineCap = 'round';
    cc.strokeStyle = frame;
    cc.lineWidth = 8;
    cc.beginPath();
    cc.moveTo(40, H - 10);
    cc.lineTo(50, PIVOT_Y - 4);
    cc.lineTo(CW - 50, PIVOT_Y - 4);
    cc.lineTo(CW - 40, H - 10);
    cc.stroke();
    cc.lineWidth = 6;
    cc.beginPath();
    cc.moveTo(22, H - 8);
    cc.lineTo(CW - 22, H - 8);
    cc.stroke();
    // Strings and balls
    for (let i = 0; i < BALLS; i++) {
      const x = ballX(i);
      const y = ballY(i);
      cc.strokeStyle = 'rgba(140, 140, 160, 0.8)';
      cc.lineWidth = 1.5;
      cc.beginPath();
      cc.moveTo(pivots[i] - 6, PIVOT_Y);
      cc.lineTo(x, y);
      cc.lineTo(pivots[i] + 6, PIVOT_Y);
      cc.stroke();
    }
    for (let i = 0; i < BALLS; i++) {
      const x = ballX(i);
      const y = ballY(i);
      const g = cc.createRadialGradient(x - 6, y - 7, 2, x, y, BR);
      g.addColorStop(0, '#ffffff');
      g.addColorStop(0.35, '#dfe4ee');
      g.addColorStop(0.8, '#8d96a8');
      g.addColorStop(1, '#5d6577');
      cc.fillStyle = g;
      cc.beginPath();
      cc.arc(x, y, BR, 0, Math.PI * 2);
      cc.fill();
    }
  }

  // ======================= 15. FIDGET CUBE =======================
  const cube = document.getElementById('fidgetCube');
  const faces = [...cube.querySelectorAll('.cube-face')];
  const CUBE_TURNS = ['rotateY(0deg)', 'rotateY(-90deg)', 'rotateY(-180deg)', 'rotateY(90deg)', 'rotateX(-90deg)', 'rotateX(90deg)'];
  const cubeUsed = new Set(loadJSON('fidget_cube_used', []));

  function useFace(n) {
    if (cubeUsed.has(n)) return;
    cubeUsed.add(n);
    saveJSON('fidget_cube_used', [...cubeUsed]);
    if (cubeUsed.size === 6) {
      emit('cube-all');
      toast('🎲 You tried every side of the Fidget Cube!');
    }
  }

  function showFace(n) {
    cube.style.transform = CUBE_TURNS[n];
    faces.forEach((f, i) => f.classList.toggle('front', i === n));
    document.querySelectorAll('#cubeTabs button').forEach(b => b.classList.toggle('active', Number(b.dataset.face) === n));
  }
  document.querySelectorAll('#cubeTabs button').forEach((b) => {
    b.addEventListener('click', () => {
      showFace(Number(b.dataset.face));
      tone(300, 200, 0.12, 'triangle', 0.08);
      noise(0.15, 'lowpass', 900, 300, 0.12);
    });
  });
  showFace(0);

  // Face 0: Clicker buttons
  const clickerFace = document.getElementById('faceClicker');
  clickerFace.innerHTML = '<div class="cube-clicker">' +
    [0, 1, 2, 3, 4].map(i => `<button class="cube-btn" aria-label="Clicker ${i + 1}" data-i="${i}"></button>`).join('') + '</div>';
  clickerFace.querySelectorAll('.cube-btn').forEach((b) => {
    b.addEventListener('pointerdown', () => {
      b.classList.add('down');
      const i = Number(b.dataset.i);
      tone(1800 - i * 220, 300, 0.03, 'square', 0.09);
      triggerHaptic(14);
      addPoints(1);
      useFace(0);
    });
    const up = () => {
      if (!b.classList.contains('down')) return;
      b.classList.remove('down');
      tone(2400, 600, 0.02, 'square', 0.05);
    };
    b.addEventListener('pointerup', up);
    b.addEventListener('pointerleave', up);
  });

  // Face 1: Roller wheel (drag sideways to spin it)
  const rollerFace = document.getElementById('faceRoller');
  rollerFace.innerHTML = '<div class="cube-roller"><div class="roller-wheel" id="rollerWheel"></div></div>';
  const rollerWheel = document.getElementById('rollerWheel');
  let rollAngle = 0, rollVel = 0, rollDrag = null, lastRollTick = 0;
  rollerFace.addEventListener('pointerdown', (e) => {
    rollerFace.setPointerCapture(e.pointerId);
    rollDrag = { x: e.clientX };
    rollVel = 0;
    addPoints(1);
    useFace(1);
  });
  rollerFace.addEventListener('pointermove', (e) => {
    if (!rollDrag) return;
    const dx = e.clientX - rollDrag.x;
    rollDrag.x = e.clientX;
    rollAngle += dx * 1.5;
    rollVel = dx * 1.5;
  });
  const endRoll = () => { rollDrag = null; };
  rollerFace.addEventListener('pointerup', endRoll);
  rollerFace.addEventListener('pointercancel', endRoll);

  // Face 2: Joystick (springs back to the middle)
  const joyFace = document.getElementById('faceJoystick');
  joyFace.innerHTML = '<div class="cube-joy-base"><div class="cube-joy-knob" id="joyKnob"></div></div>';
  const joyKnob = document.getElementById('joyKnob');
  let joyDrag = null, joyX = 0, joyY = 0, joyAtEdge = false;
  joyFace.addEventListener('pointerdown', (e) => {
    joyFace.setPointerCapture(e.pointerId);
    joyDrag = { x: e.clientX - joyX, y: e.clientY - joyY };
    joyKnob.classList.add('held');
    tone(200, 120, 0.05, 'sine', 0.12);
    addPoints(1);
    useFace(2);
  });
  joyFace.addEventListener('pointermove', (e) => {
    if (!joyDrag) return;
    let x = e.clientX - joyDrag.x;
    let y = e.clientY - joyDrag.y;
    const d = Math.hypot(x, y);
    const max = 38;
    if (d > max) { x *= max / d; y *= max / d; }
    joyX = x;
    joyY = y;
    const edge = d >= max;
    if (edge && !joyAtEdge) { tone(900, 300, 0.03, 'square', 0.06); triggerHaptic(8); }
    joyAtEdge = edge;
  });
  const endJoy = () => {
    if (!joyDrag) return;
    joyDrag = null;
    joyKnob.classList.remove('held');
    tone(160, 80, 0.08, 'sine', 0.18);
    triggerHaptic(12);
  };
  joyFace.addEventListener('pointerup', endJoy);
  joyFace.addEventListener('pointercancel', endJoy);

  // Face 3: Toggle switch with a light
  const switchFace = document.getElementById('faceSwitch');
  switchFace.innerHTML = '<button class="cube-toggle" id="cubeToggle" aria-pressed="false"><span class="cube-toggle-led"></span><span class="cube-toggle-nub"></span></button>';
  const cubeToggle = document.getElementById('cubeToggle');
  cubeToggle.addEventListener('click', () => {
    const on = !cubeToggle.classList.contains('on');
    cubeToggle.classList.toggle('on', on);
    cubeToggle.setAttribute('aria-pressed', on ? 'true' : 'false');
    noise(0.03, 'bandpass', on ? 3000 : 2400, 1000, 0.4, 0, 2);
    tone(on ? 340 : 240, 90, 0.05, 'square', 0.07);
    triggerHaptic(18);
    addPoints(1);
    useFace(3);
  });

  // Face 4: Notched dial
  const dialFace = document.getElementById('faceDial');
  dialFace.innerHTML = '<div class="cube-knob" id="cubeKnob"><span class="cube-knob-mark"></span></div>';
  const cubeKnob = document.getElementById('cubeKnob');
  let knobAngle = 0, knobDrag = null, lastKnobTick = 0;
  function knobPointerAngle(e) {
    const r = cubeKnob.getBoundingClientRect();
    return Math.atan2(e.clientY - (r.top + r.height / 2), e.clientX - (r.left + r.width / 2)) * 180 / Math.PI;
  }
  dialFace.addEventListener('pointerdown', (e) => {
    dialFace.setPointerCapture(e.pointerId);
    knobDrag = knobPointerAngle(e);
    addPoints(1);
    useFace(4);
  });
  dialFace.addEventListener('pointermove', (e) => {
    if (knobDrag === null) return;
    const a = knobPointerAngle(e);
    let d = a - knobDrag;
    if (d > 180) d -= 360;
    if (d < -180) d += 360;
    knobAngle += d;
    knobDrag = a;
    cubeKnob.style.transform = `rotate(${knobAngle}deg)`;
    const tick = Math.floor(knobAngle / 15);
    if (tick !== lastKnobTick) {
      lastKnobTick = tick;
      tone(1400, 400, 0.02, 'triangle', 0.08);
      triggerHaptic(6);
    }
  });
  const endKnob = () => { knobDrag = null; };
  dialFace.addEventListener('pointerup', endKnob);
  dialFace.addEventListener('pointercancel', endKnob);

  // Face 5: Worry stone (rub it for soft ripples and a calm hum)
  const rubFace = document.getElementById('faceRub');
  rubFace.innerHTML = '<div class="cube-stone" id="cubeStone"></div>';
  const cubeStone = document.getElementById('cubeStone');
  let rubbing = false, rubAmount = 0, lastRubSound = 0;
  rubFace.addEventListener('pointerdown', (e) => {
    rubFace.setPointerCapture(e.pointerId);
    rubbing = true;
    addPoints(1);
    useFace(5);
  });
  rubFace.addEventListener('pointermove', (e) => {
    if (!rubbing) return;
    rubAmount = Math.min(1, rubAmount + 0.04);
    const r = cubeStone.getBoundingClientRect();
    const ripple = document.createElement('span');
    ripple.className = 'stone-ripple';
    ripple.style.left = `${e.clientX - r.left}px`;
    ripple.style.top = `${e.clientY - r.top}px`;
    if (cubeStone.children.length < 12) cubeStone.appendChild(ripple);
    setTimeout(() => ripple.remove(), 900);
    const now = performance.now();
    if (now - lastRubSound > 140) {
      lastRubSound = now;
      noise(0.14, 'bandpass', 500 + rubAmount * 300, 400, 0.1, 0, 1.5);
      triggerHaptic(4);
    }
  });
  const endRub = () => {
    if (rubbing && rubAmount > 0.6) tone(392, 392, 0.8, 'sine', 0.05);
    rubbing = false;
  };
  rubFace.addEventListener('pointerup', endRub);
  rubFace.addEventListener('pointercancel', endRub);

  function updateCube() {
    if (!rollDrag) {
      rollAngle += rollVel;
      rollVel *= 0.95;
      if (Math.abs(rollVel) < 0.05) rollVel = 0;
    }
    rollerWheel.style.transform = `rotateX(${rollAngle}deg)`;
    const tick = Math.floor(rollAngle / 24);
    if (tick !== lastRollTick) {
      lastRollTick = tick;
      tone(1100, 500, 0.015, 'triangle', 0.06);
    }
    if (!joyDrag) {
      joyX *= 0.7;
      joyY *= 0.7;
      if (Math.abs(joyX) < 0.2) joyX = 0;
      if (Math.abs(joyY) < 0.2) joyY = 0;
    }
    joyKnob.style.transform = `translate(${joyX}px, ${joyY}px)`;
    if (!rubbing) rubAmount = Math.max(0, rubAmount - 0.01);
    cubeStone.style.setProperty('--glow', rubAmount.toFixed(2));
  }

  // ======================= 16. SILLY SOUND BOARD =======================
  const SOUNDS = [
    { id: 'burp', icon: '🤢', name: 'Burp', play: (t) => {
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 600;
      lp.connect(masterGain);
      const o = osc('sawtooth', 95, t, 0.7, 0.5, lp);
      o.frequency.setValueAtTime(95, t);
      for (let i = 1; i < 14; i++) o.frequency.setValueAtTime(70 + Math.random() * 40, t + i * 0.045);
      o.frequency.exponentialRampToValueAtTime(55, t + 0.7);
      noise(0.6, 'lowpass', 400, 150, 0.15);
    } },
    { id: 'quack', icon: '🦆', name: 'Quack', play: (t) => {
      [0, 0.22].forEach((d) => {
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = 1100;
        bp.Q.value = 3;
        bp.connect(masterGain);
        const o = osc('sawtooth', 320, t + d, 0.16, 0.8, bp);
        o.frequency.exponentialRampToValueAtTime(230, t + d + 0.16);
      });
    } },
    { id: 'drumroll', icon: '🥁', name: 'Drum Roll', play: () => {
      for (let i = 0; i < 28; i++) noise(0.05, 'bandpass', 900, 500, 0.12 + i * 0.008, i * 0.045, 1);
      noise(1.3, 'highpass', 6000, 3000, 0.35, 28 * 0.045);
      tone(120, 50, 0.3, 'sine', 0.35, 28 * 0.045);
    } },
    { id: 'boing', icon: '🌀', name: 'Boing', play: (t) => {
      const o = osc('sine', 180, t, 0.9, 0.3);
      const lfo = ctx.createOscillator();
      const lg = ctx.createGain();
      lfo.frequency.value = 14;
      lg.gain.setValueAtTime(90, t);
      lg.gain.exponentialRampToValueAtTime(1, t + 0.9);
      lfo.connect(lg);
      lg.connect(o.frequency);
      lfo.start(t);
      lfo.stop(t + 0.95);
      o.frequency.exponentialRampToValueAtTime(320, t + 0.9);
    } },
    { id: 'slide', icon: '🎶', name: 'Slide Whistle', play: (t) => {
      const o = osc('sine', 450, t, 1.1, 0.2);
      o.frequency.exponentialRampToValueAtTime(1700, t + 0.5);
      o.frequency.exponentialRampToValueAtTime(500, t + 1.1);
    } },
    { id: 'tada', icon: '🎉', name: 'Ta-Da!', play: () => {
      [392, 494, 587].forEach(f => tone(f, f, 0.15, 'triangle', 0.12));
      [523, 659, 784, 1047].forEach(f => tone(f, f, 0.8, 'triangle', 0.11, 0.18));
    } },
    { id: 'pew', icon: '🔫', name: 'Pew Pew', play: () => {
      [0, 0.18, 0.36].forEach(d => tone(1800, 120, 0.16, 'square', 0.08, d));
    } },
    { id: 'horn', icon: '📯', name: 'Air Horn', play: (t) => {
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 2200;
      lp.connect(masterGain);
      [[0, 0.35], [0.45, 0.35], [0.9, 0.9]].forEach(([d, len]) => {
        [440, 443, 554, 557].forEach(f => osc('sawtooth', f, t + d, len, 0.09, lp));
      });
    } },
    { id: 'badum', icon: '😆', name: 'Ba-Dum-Tss', play: () => {
      tone(180, 70, 0.18, 'sine', 0.4);
      tone(140, 60, 0.22, 'sine', 0.4, 0.2);
      noise(0.9, 'highpass', 7000, 5000, 0.3, 0.42);
    } }
  ];
  const playedSounds = new Set(loadJSON('fidget_sounds_played', []));
  const soundBoard = document.getElementById('soundBoard');
  SOUNDS.forEach((snd) => {
    const b = document.createElement('button');
    b.className = 'sound-btn';
    b.innerHTML = `<span class="sound-icon"></span><span class="sound-name"></span>`;
    b.querySelector('.sound-icon').textContent = snd.icon;
    b.querySelector('.sound-name').textContent = snd.name;
    b.addEventListener('click', () => {
      b.classList.remove('bop');
      void b.offsetWidth;
      b.classList.add('bop');
      triggerHaptic(15);
      addPoints(1);
      if (ready()) snd.play(ctx.currentTime);
      if (!playedSounds.has(snd.id)) {
        playedSounds.add(snd.id);
        saveJSON('fidget_sounds_played', [...playedSounds]);
        if (playedSounds.size === SOUNDS.length) emit('sound-all');
      }
    });
    soundBoard.appendChild(b);
  });

  // ======================= 17. DAILY MYSTERY TOY =======================
  const MYSTERY = [
    { id: 'penguin', icon: '🐧', name: 'Puffy Penguin', cls: 'squishy-penguin', faces: { idle: '• ᴗ •', squished: '> ᴗ <' } },
    { id: 'bunny', icon: '🐰', name: 'Bouncy Bunny', cls: 'squishy-bunny', faces: { idle: '• ﻌ •', squished: '> ﻌ <' } },
    { id: 'berry', icon: '🍓', name: 'Strawberry', cls: 'squishy-berry', faces: { idle: '◕ ᴗ ◕', squished: '≧ ᴗ ≦' } },
    { id: 'ghost', icon: '👻', name: 'Giggly Ghost', cls: 'squishy-ghost', faces: { idle: '• o •', squished: '> ▽ <' } },
    { id: 'panda', icon: '🐼', name: 'Panda Pal', cls: 'squishy-panda', faces: { idle: '◉ ᴥ ◉', squished: '> ᴥ <' } },
    { id: 'jelly', icon: '🌈', name: 'Rainbow Jelly', cls: 'squishy-jelly', faces: { idle: '˘ ᴗ ˘', squished: '≧ ◡ ≦' } }
  ];
  const mystery = loadJSON('fidget_mystery', { last: '', got: [] });
  const capsuleBtn = document.getElementById('capsuleBtn');
  const capsuleEl = document.getElementById('capsule');
  const capsulePrize = document.getElementById('capsulePrize');
  const capsuleNote = document.getElementById('capsuleNote');
  const mysteryRow = document.getElementById('mysteryRow');

  function todayKey() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  function renderMystery() {
    mysteryRow.innerHTML = '';
    MYSTERY.forEach((m) => {
      const s = document.createElement('span');
      const have = mystery.got.includes(m.id);
      s.textContent = have ? m.icon : '❔';
      s.title = have ? m.name : 'Not found yet';
      mysteryRow.appendChild(s);
    });
    const openedToday = mystery.last === todayKey();
    capsuleBtn.disabled = openedToday;
    if (openedToday) {
      const now = new Date();
      const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
      const mins = Math.max(1, Math.round((midnight - now) / 60000));
      const h = Math.floor(mins / 60);
      const m = mins % 60;
      capsuleNote.textContent = `Come back tomorrow for another surprise! (${h}h ${m}m to go)`;
    } else {
      capsuleNote.textContent = 'A new capsule is ready! Open it to get a mystery squishy.';
    }
  }

  capsuleBtn.addEventListener('click', () => {
    if (mystery.last === todayKey()) return;
    mystery.last = todayKey();
    saveJSON('fidget_mystery', mystery);
    capsuleBtn.disabled = true;
    capsulePrize.textContent = '';
    capsuleEl.classList.remove('open');
    capsuleEl.classList.add('shake');
    for (let i = 0; i < 6; i++) tone(500 + i * 80, 400 + i * 80, 0.08, 'triangle', 0.08, i * 0.15);
    setTimeout(() => {
      capsuleEl.classList.remove('shake');
      capsuleEl.classList.add('open');
      const left = MYSTERY.filter(m => !mystery.got.includes(m.id));
      if (left.length === 0) {
        capsulePrize.textContent = '⭐';
        toast('🎁 You already have every mystery squishy! Here are 50 squish points instead.');
        addPoints(50);
      } else {
        const prize = left[Math.floor(Math.random() * left.length)];
        mystery.got.push(prize.id);
        saveJSON('fidget_mystery', mystery);
        capsulePrize.textContent = prize.icon;
        const tab = addSquishyTab(prize);
        toast(`🎁 Surprise! You got ${prize.name}! Find it in Pick-a-Squishy.`);
        addPoints(10);
        if (tab) tab.click();
        if (mystery.got.length === 1) emit('mystery-first');
        if (mystery.got.length === MYSTERY.length) emit('mystery-all');
      }
      capsulePrize.classList.remove('pop');
      void capsulePrize.offsetWidth;
      capsulePrize.classList.add('pop');
      playFanfare();
      confettiAt(capsuleEl);
      renderMystery();
    }, 1000);
  });

  MYSTERY.filter(m => mystery.got.includes(m.id)).forEach(addSquishyTab);
  renderMystery();
  setInterval(renderMystery, 60000);

  // ======================= 18. STICKER BOOK =======================
  const STICKERS = [
    { id: 'welcome', icon: '👋', name: 'Welcome to Fidget World' },
    { id: 'secret-sneeze', icon: '🤧', name: 'Sneezy Squishy' },
    { id: 'secret-heli', icon: '🚁', name: 'Helicopter Spinner' },
    { id: 'secret-dizzy', icon: '😵‍💫', name: 'Dizzy Dial' },
    { id: 'secret-party', icon: '🎉', name: 'Keyboard Party' },
    { id: 'secret-golden', icon: '✨', name: 'Golden Bubble' },
    { id: 'secret-disco', icon: '🪩', name: 'Disco Party' },
    { id: 'clicks-100', icon: '💯', name: '100 Clicks' },
    { id: 'clicks-1000', icon: '🦾', name: 'Finger of Steel' },
    { id: 'jar', icon: '🫙', name: 'Full Marble Jar' },
    { id: 'buy-frog', icon: '🐸', name: 'Froggy Friend' },
    { id: 'buy-donut', icon: '🍩', name: 'Sprinkle Donut' },
    { id: 'buy-dino', icon: '🦕', name: 'Sleepy Dino' },
    { id: 'buy-gold', icon: '👑', name: 'Golden Mochi Cat' },
    { id: 'mystery-first', icon: '🎁', name: 'First Mystery Toy' },
    { id: 'mystery-all', icon: '🌈', name: 'Mystery Master' },
    { id: 'cradle-100', icon: '⚪', name: '100 Clacks' },
    { id: 'cube-all', icon: '🎲', name: 'Cube Master' },
    { id: 'sound-all', icon: '🎺', name: 'Sound Explorer' },
    { id: 'calm', icon: '🌙', name: 'Chill Out' }
  ];
  // Saved as { id: null } for stickers in the tray, or { id: [x%, y%] } once placed.
  const stickers = loadJSON('fidget_stickers', {});
  const stickerPage = document.getElementById('stickerPage');
  const stickerTray = document.getElementById('stickerTray');
  const stickerCount = document.getElementById('stickerCount');

  function earnSticker(id, quiet = false) {
    const st = STICKERS.find(s => s.id === id);
    if (!st || id in stickers) return;
    stickers[id] = null;
    saveJSON('fidget_stickers', stickers);
    renderStickers();
    if (!quiet) {
      setTimeout(() => {
        toast(`🏷️ New sticker: ${st.icon} ${st.name}! Check your Sticker Book.`);
        tone(880, 1320, 0.12, 'sine', 0.1);
        tone(1320, 1760, 0.12, 'sine', 0.08, 0.1);
      }, 1500);
    }
  }

  document.addEventListener('fidget:earn', (e) => earnSticker(e.detail));

  // Give stickers for things done before the Sticker Book existed.
  function catchUpStickers() {
    earnSticker('welcome', true);
    loadJSON('fidget_secrets', []).forEach(id => earnSticker(`secret-${id}`, true));
    loadJSON('fidget_unlocked', []).forEach(id => earnSticker(`buy-${id}`, true));
    const clicks = Number(sessionStorage.getItem('fidget_clicks')) || 0;
    if (clicks >= 100) earnSticker('clicks-100', true);
    if (clicks >= 1000) earnSticker('clicks-1000', true);
    if (mystery.got.length >= 1) earnSticker('mystery-first', true);
    if (mystery.got.length >= MYSTERY.length) earnSticker('mystery-all', true);
    if (clacks >= 100) earnSticker('cradle-100', true);
    if (cubeUsed.size === 6) earnSticker('cube-all', true);
    if (playedSounds.size === SOUNDS.length) earnSticker('sound-all', true);
  }

  function makeSticker(st) {
    const el = document.createElement('div');
    el.className = 'sticker';
    el.textContent = st.icon;
    el.title = st.name;
    el.dataset.id = st.id;
    el.addEventListener('pointerdown', startStickerDrag);
    return el;
  }

  function renderStickers() {
    stickerPage.innerHTML = '';
    stickerTray.innerHTML = '';
    const earned = STICKERS.filter(s => s.id in stickers);
    earned.forEach((st) => {
      const el = makeSticker(st);
      const pos = stickers[st.id];
      if (pos) {
        el.style.left = `${pos[0]}%`;
        el.style.top = `${pos[1]}%`;
        stickerPage.appendChild(el);
      } else {
        stickerTray.appendChild(el);
      }
    });
    const missing = STICKERS.length - earned.length;
    if (missing > 0) {
      const more = document.createElement('div');
      more.className = 'sticker-more';
      more.textContent = `+${missing} more to earn`;
      stickerTray.appendChild(more);
    }
    stickerCount.textContent = `${earned.length} / ${STICKERS.length}`;
  }

  let stickerDrag = null;
  function startStickerDrag(e) {
    const el = e.currentTarget;
    e.preventDefault();
    const r = el.getBoundingClientRect();
    stickerDrag = { el, id: el.dataset.id, dx: e.clientX - r.left, dy: e.clientY - r.top };
    el.classList.add('dragging');
    el.style.left = `${r.left}px`;
    el.style.top = `${r.top}px`;
    document.body.appendChild(el);
    el.setPointerCapture(e.pointerId);
    el.addEventListener('pointermove', moveStickerDrag);
    el.addEventListener('pointerup', endStickerDrag);
    el.addEventListener('pointercancel', endStickerDrag);
    tone(600, 900, 0.06, 'sine', 0.06);
  }

  function moveStickerDrag(e) {
    if (!stickerDrag) return;
    stickerDrag.el.style.left = `${e.clientX - stickerDrag.dx}px`;
    stickerDrag.el.style.top = `${e.clientY - stickerDrag.dy}px`;
  }

  function endStickerDrag(e) {
    if (!stickerDrag) return;
    const { el, id } = stickerDrag;
    stickerDrag = null;
    el.removeEventListener('pointermove', moveStickerDrag);
    el.removeEventListener('pointerup', endStickerDrag);
    el.removeEventListener('pointercancel', endStickerDrag);
    const page = stickerPage.getBoundingClientRect();
    const sr = el.getBoundingClientRect();
    const cx = sr.left + sr.width / 2;
    const cy = sr.top + sr.height / 2;
    if (cx > page.left && cx < page.right && cy > page.top && cy < page.bottom) {
      const x = ((sr.left - page.left) / page.width) * 100;
      const y = ((sr.top - page.top) / page.height) * 100;
      stickers[id] = [Math.max(0, Math.min(88, x)), Math.max(0, Math.min(82, y))];
      noise(0.06, 'lowpass', 1200, 300, 0.15);
      tone(300, 180, 0.08, 'sine', 0.1);
      triggerHaptic(14);
    } else {
      stickers[id] = null;
    }
    saveJSON('fidget_stickers', stickers);
    el.remove();
    renderStickers();
  }

  catchUpStickers();
  renderStickers();

  // ======================= Animation loop =======================
  function loop2() {
    updateCradle();
    drawCradle();
    updateCube();
    requestAnimationFrame(loop2);
  }
  requestAnimationFrame(loop2);
})();
