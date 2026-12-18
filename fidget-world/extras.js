// Fidget World extras: Slime Stretcher, Endless Bubble Wrap, Click Counter,
// Marble Run, Squishy Shop, Secret Surprises and Calm Mode.
// Loaded after script.js and reuses its sound, haptics, theme and squishy code.
(() => {
  'use strict';

  // ---------- Saving (sessionStorage, all keys start with fidget_) ----------
  function loadJSON(key, fallback) {
    try {
      const raw = sessionStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (e) {
      return fallback;
    }
  }
  function saveJSON(key, value) {
    try { sessionStorage.setItem(key, JSON.stringify(value)); } catch (e) { /* storage full or blocked */ }
  }

  // ---------- Sound helpers (use script.js's audio context) ----------
  function tone(freq, endFreq, dur, type = 'sine', vol = 0.15, delay = 0) {
    if (!soundEnabled()) return;
    ensureAudio();
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + dur);
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    osc.connect(gain);
    gain.connect(masterGain);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  function noise(dur, filterType, f1, f2, vol = 0.12, delay = 0, q = 1) {
    if (!soundEnabled()) return;
    ensureAudio();
    const now = ctx.currentTime + delay;
    const size = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buffer = ctx.createBuffer(1, size, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < size; i++) data[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.Q.value = q;
    filter.frequency.setValueAtTime(f1, now);
    filter.frequency.exponentialRampToValueAtTime(Math.max(20, f2), now + dur);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(masterGain);
    src.start(now);
  }

  function playSquelch(big = false) {
    triggerHaptic(big ? [10, 20, 14] : 10);
    noise(big ? 0.28 : 0.16, 'lowpass', big ? 900 : 700, 140, big ? 0.32 : 0.2, 0, 6);
    tone(big ? 160 : 220, big ? 70 : 110, big ? 0.22 : 0.12, 'sine', 0.12);
  }

  function playClink(strength) {
    const vol = Math.min(0.16, 0.03 + strength * 0.025);
    const f = 1800 + Math.random() * 900;
    tone(f, f * 0.98, 0.12, 'sine', vol);
    tone(f * 2.4, f * 2.3, 0.06, 'sine', vol * 0.4);
  }

  function playFanfare() {
    triggerHaptic([30, 40, 60]);
    [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => tone(f, f, 0.3, 'triangle', 0.14, i * 0.08));
  }

  // Tell other parts of the game (like the Sticker Book) that something
  // was earned. extras2.js listens for these.
  function emit(id) {
    document.dispatchEvent(new CustomEvent('fidget:earn', { detail: id }));
  }

  // ---------- Toasts & confetti ----------
  const toastStack = document.getElementById('toastStack');
  function toast(text) {
    const el = document.createElement('div');
    el.className = 'toast';
    el.textContent = text;
    toastStack.appendChild(el);
    while (toastStack.children.length > 3) toastStack.firstChild.remove();
    setTimeout(() => el.remove(), 3300);
  }

  let confettiCanvas = null;
  let confettiBits = [];
  function confetti(x, y, count = 90) {
    if (!confettiCanvas) {
      confettiCanvas = document.createElement('canvas');
      confettiCanvas.className = 'confetti-canvas';
      document.body.appendChild(confettiCanvas);
    }
    confettiCanvas.width = window.innerWidth;
    confettiCanvas.height = window.innerHeight;
    const colors = ['#ff5fa2', '#ffd54a', '#7bd62f', '#4fc3f7', '#b388ff', '#ff9e00'];
    const cx = x ?? window.innerWidth / 2;
    const cy = y ?? window.innerHeight / 2;
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = 3 + Math.random() * 7;
      confettiBits.push({
        x: cx, y: cy,
        vx: Math.cos(a) * s, vy: Math.sin(a) * s - 4,
        size: 4 + Math.random() * 5,
        rot: Math.random() * 6, vr: (Math.random() - 0.5) * 0.4,
        color: colors[i % colors.length],
        life: 90 + Math.random() * 40
      });
    }
  }

  function drawConfetti() {
    if (!confettiCanvas || confettiBits.length === 0) {
      if (confettiCanvas) confettiCanvas.getContext('2d').clearRect(0, 0, confettiCanvas.width, confettiCanvas.height);
      return;
    }
    const c = confettiCanvas.getContext('2d');
    c.clearRect(0, 0, confettiCanvas.width, confettiCanvas.height);
    for (let i = confettiBits.length - 1; i >= 0; i--) {
      const p = confettiBits[i];
      p.vy += 0.18;
      p.vx *= 0.99;
      p.x += p.vx;
      p.y += p.vy;
      p.rot += p.vr;
      p.life -= 1;
      if (p.life <= 0 || p.y > confettiCanvas.height + 20) {
        confettiBits.splice(i, 1);
        continue;
      }
      c.save();
      c.translate(p.x, p.y);
      c.rotate(p.rot);
      c.globalAlpha = Math.min(1, p.life / 30);
      c.fillStyle = p.color;
      c.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
      c.restore();
    }
  }

  function confettiAt(el) {
    const r = el.getBoundingClientRect();
    confetti(r.left + r.width / 2, r.top + r.height / 2);
  }

  // ---------- Squish points ----------
  let points = Number(sessionStorage.getItem('fidget_points')) || 0;
  const pointsEl = document.getElementById('pointsCount');
  const shopPointsEl = document.getElementById('shopPoints');
  const badgeEl = pointsEl.parentElement;

  function showPoints() {
    pointsEl.textContent = points;
    shopPointsEl.textContent = points;
    renderShop();
  }

  function addPoints(n) {
    points += n;
    sessionStorage.setItem('fidget_points', String(points));
    showPoints();
    if (n >= 5) {
      badgeEl.classList.remove('bump');
      void badgeEl.offsetWidth;
      badgeEl.classList.add('bump');
    }
  }

  // Every toy earns a point when you play with it.
  document.addEventListener('pointerdown', (e) => {
    const t = e.target;
    if (!(t instanceof Element)) return;
    if (t.closest('.bubble:not(.hidden), .keycap, #squishyToy, #fidgetSpinner, #dial, #sliderTrack, #rippleCanvas, #sandCanvas')) {
      addPoints(1);
    }
  }, true);

  // ---------- Secret Surprises ----------
  const SECRETS = [
    { id: 'sneeze', name: '🤧 The Sneezy Squishy', hint: 'Squish a squishy lots and lots of times...' },
    { id: 'heli', name: '🚁 Helicopter Spinner', hint: 'Spin the spinner really, REALLY fast...' },
    { id: 'dizzy', name: '😵‍💫 The Dizzy Dial', hint: 'Keep twirling the dial around and around...' },
    { id: 'party', name: '🎉 Keyboard Party', hint: 'Press the keycaps in order, nice and quick...' },
    { id: 'golden', name: '✨ Golden Bubble', hint: 'Keep popping the bubble wrap...' },
    { id: 'disco', name: '🪩 Disco Party', hint: 'Flip the light switches into a zig-zag: on, off, on, off, on...' }
  ];
  const foundSecrets = new Set(loadJSON('fidget_secrets', []));
  const secretList = document.getElementById('secretList');
  const secretCount = document.getElementById('secretCount');

  function renderSecrets() {
    secretList.innerHTML = '';
    SECRETS.forEach((s) => {
      const li = document.createElement('li');
      const found = foundSecrets.has(s.id);
      li.className = found ? 'found' : '';
      li.textContent = found ? s.name : `❓ ${s.hint}`;
      secretList.appendChild(li);
    });
    secretCount.textContent = `${foundSecrets.size} / ${SECRETS.length}`;
  }

  function findSecret(id) {
    if (foundSecrets.has(id)) return;
    foundSecrets.add(id);
    emit(`secret-${id}`);
    saveJSON('fidget_secrets', [...foundSecrets]);
    renderSecrets();
    const s = SECRETS.find(x => x.id === id);
    setTimeout(() => {
      toast(`🔓 Secret found: ${s.name}! +20 ⭐`);
      addPoints(20);
      if (foundSecrets.size === SECRETS.length) {
        setTimeout(() => {
          toast('🏆 You found ALL the secrets! +100 ⭐');
          addPoints(100);
          playFanfare();
          confetti();
        }, 1200);
      }
    }, 600);
  }

  // Secret 1: every 50th squish makes the squishy sneeze.
  let squishCount = Number(sessionStorage.getItem('fidget_squishes')) || 0;
  const squishStage = document.querySelector('.squishy-stage');
  squishyToy.addEventListener('pointerdown', () => {
    squishCount += 1;
    sessionStorage.setItem('fidget_squishes', String(squishCount));
    if (squishCount % 50 === 0) setTimeout(sneeze, 250);
  });

  function sneeze() {
    // Let go of the squish first so the sneeze face isn't overwritten.
    squishyToy.classList.remove('squished');
    squishyPress.classList.remove('squished');
    const face = squishyToy.querySelector('.squishy-face');
    face.textContent = '> ε <';
    squishyPress.classList.remove('sneezing');
    void squishyPress.offsetWidth;
    squishyPress.classList.add('sneezing');
    const bubble = document.createElement('div');
    bubble.className = 'achoo';
    bubble.textContent = 'ACHOO!';
    squishStage.appendChild(bubble);
    noise(0.08, 'highpass', 3000, 2000, 0.12);
    noise(0.35, 'bandpass', 2400, 500, 0.3, 0.12, 0.8);
    tone(420, 160, 0.3, 'triangle', 0.1, 0.12);
    triggerHaptic([20, 30, 60]);
    setTimeout(() => {
      bubble.remove();
      squishyPress.classList.remove('sneezing');
      face.textContent = squishyFaces[currentSquishy].idle;
    }, 1100);
    findSecret('sneeze');
  }

  // Secret 2: spin the spinner super fast and it flies like a helicopter.
  const spinnerStage = document.querySelector('.spinner-stage');
  let heliFlying = false;
  let heliCooldownUntil = 0;
  function checkHelicopter(now) {
    if (heliFlying || now < heliCooldownUntil) return;
    if (Math.abs(spinVel) < 42) return;
    heliFlying = true;
    spinnerStage.classList.add('heli');
    toast('🚁 LIFTOFF! Your spinner is a helicopter!');
    for (let i = 0; i < 14; i++) noise(0.09, 'lowpass', 500, 200, 0.22, i * 0.22, 2);
    triggerHaptic([30, 60, 30, 60, 30]);
    findSecret('heli');
    setTimeout(() => {
      spinnerStage.classList.remove('heli');
      heliFlying = false;
      heliCooldownUntil = performance.now() + 6000;
      tone(180, 60, 0.2, 'sine', 0.25);
    }, 3400);
  }

  // Secret 3: twirl the dial around a lot and it gets dizzy.
  const dialWrapper = document.querySelector('.dial-wrapper');
  let lastDialAngle = dialAngle;
  const dialHistory = [];
  let dizzyUntil = 0;
  function checkDizzy(now) {
    const moved = Math.abs(dialAngle - lastDialAngle);
    lastDialAngle = dialAngle;
    if (moved > 0) dialHistory.push({ t: now, d: moved });
    while (dialHistory.length && now - dialHistory[0].t > 5000) dialHistory.shift();
    if (now < dizzyUntil) return;
    const total = dialHistory.reduce((sum, h) => sum + h.d, 0);
    if (total < 360 * 5) return;
    dialHistory.length = 0;
    dizzyUntil = now + 5000;
    dialWrapper.classList.remove('dizzy');
    void dialWrapper.offsetWidth;
    dialWrapper.classList.add('dizzy');
    setTimeout(() => dialWrapper.classList.remove('dizzy'), 1700);
    toast('😵‍💫 Whoa... the dial is sooo dizzy!');
    tone(900, 200, 0.9, 'sine', 0.12);
    tone(600, 300, 0.9, 'triangle', 0.06, 0.1);
    findSecret('dizzy');
  }

  // Secret 4: press A, S, D, F in order (fast) for a keyboard party.
  const keyHousing = document.querySelector('.keycap-housing');
  let keySeq = [];
  function noteKey(k) {
    const now = performance.now();
    keySeq.push({ k, t: now });
    keySeq = keySeq.filter(x => now - x.t < 2500).slice(-4);
    if (keySeq.map(x => x.k).join('') === 'asdf') {
      keySeq = [];
      keyHousing.classList.add('party');
      playFanfare();
      toast('🎉 KEYBOARD PARTY!');
      findSecret('party');
      setTimeout(() => keyHousing.classList.remove('party'), 3000);
    }
  }
  document.querySelectorAll('.keycap').forEach((btn) => {
    btn.addEventListener('pointerdown', () => noteKey(btn.dataset.key));
  });
  window.addEventListener('keydown', (e) => {
    if (e.repeat) return;
    const k = e.key.toLowerCase();
    if (['a', 's', 'd', 'f'].includes(k)) noteKey(k);
  });

  // ---------- 8. SLIME STRETCHER ----------
  const slimeCanvas = document.getElementById('slimeCanvas');
  const sc = slimeCanvas.getContext('2d');
  const SLIME_COLORS = {
    bubblegum: ['#ffe0ef', '#ff7eb6', '#e0478f'],
    lime: ['#f1ffd0', '#9be15d', '#5aa127'],
    galaxy: ['#d6c4ff', '#6a3fd1', '#2a1260'],
    ocean: ['#d8fbff', '#3cc4ef', '#1478b8']
  };
  let slimeColor = 'bubblegum';
  let glitterOn = sessionStorage.getItem('fidget_glitter') === '1';
  const SLIME_N = 48;
  const SLIME_R = 72;
  const slimeCx = slimeCanvas.width / 2;
  const slimeCy = slimeCanvas.height / 2 + 6;
  const slimePts = [];
  for (let i = 0; i < SLIME_N; i++) {
    const a = (i / SLIME_N) * Math.PI * 2;
    const rx = Math.cos(a) * SLIME_R * 1.12;
    const ry = Math.sin(a) * SLIME_R * 0.86;
    slimePts.push({ rx, ry, x: slimeCx + rx, y: slimeCy + ry, vx: 0, vy: 0, w: 0, gx: 0, gy: 0 });
  }
  const glitter = [];
  for (let i = 0; i < 40; i++) {
    glitter.push({ i: Math.floor(Math.random() * SLIME_N), t: 0.15 + Math.random() * 0.75, ph: Math.random() * 6 });
  }

  let slimeGrab = null;
  let squelchMoved = 0;
  let lastSquelch = 0;

  function slimePos(e) {
    const r = slimeCanvas.getBoundingClientRect();
    return {
      x: (e.clientX - r.left) * (slimeCanvas.width / r.width),
      y: (e.clientY - r.top) * (slimeCanvas.height / r.height)
    };
  }

  slimeCanvas.addEventListener('pointerdown', (e) => {
    const p = slimePos(e);
    slimeCanvas.setPointerCapture(e.pointerId);
    slimeGrab = { sx: p.x, sy: p.y, x: p.x, y: p.y, t: performance.now(), stretched: 0 };
    slimePts.forEach((pt) => {
      const d = Math.hypot(pt.x - p.x, pt.y - p.y);
      pt.w = Math.max(0, 1 - d / 120) ** 2;
      pt.gx = pt.x;
      pt.gy = pt.y;
    });
    playSquelch(false);
    addPoints(1);
  });

  slimeCanvas.addEventListener('pointermove', (e) => {
    if (!slimeGrab) return;
    const p = slimePos(e);
    squelchMoved += Math.hypot(p.x - slimeGrab.x, p.y - slimeGrab.y);
    slimeGrab.x = p.x;
    slimeGrab.y = p.y;
    slimeGrab.stretched = Math.max(slimeGrab.stretched, Math.hypot(p.x - slimeGrab.sx, p.y - slimeGrab.sy));
    const now = performance.now();
    if (squelchMoved > 45 && now - lastSquelch > 110) {
      squelchMoved = 0;
      lastSquelch = now;
      playSquelch(false);
    }
  });

  function releaseSlime() {
    if (!slimeGrab) return;
    const quickTap = performance.now() - slimeGrab.t < 250 && slimeGrab.stretched < 6;
    if (quickTap) {
      // Poke: jiggle the whole blob.
      slimePts.forEach((pt) => {
        const dx = pt.x - slimeGrab.x;
        const dy = pt.y - slimeGrab.y;
        const d = Math.hypot(dx, dy) || 1;
        pt.vx += (dx / d) * 5 * Math.random();
        pt.vy += (dy / d) * 5 * Math.random();
      });
      playSquelch(false);
    } else if (slimeGrab.stretched > 60) {
      playSquelch(true);
    }
    slimePts.forEach((pt) => { pt.w = 0; });
    slimeGrab = null;
  }
  slimeCanvas.addEventListener('pointerup', releaseSlime);
  slimeCanvas.addEventListener('pointercancel', releaseSlime);

  document.querySelectorAll('#slimeTabs button').forEach((tab) => {
    tab.addEventListener('click', () => {
      document.querySelectorAll('#slimeTabs button').forEach(b => b.classList.remove('active'));
      tab.classList.add('active');
      slimeColor = tab.dataset.slime;
      playSquelch(false);
    });
  });

  const glitterBtn = document.getElementById('glitterBtn');
  function showGlitterBtn() {
    glitterBtn.textContent = `✨ Glitter: ${glitterOn ? 'On' : 'Off'}`;
    glitterBtn.setAttribute('aria-pressed', glitterOn ? 'true' : 'false');
  }
  glitterBtn.addEventListener('click', () => {
    glitterOn = !glitterOn;
    sessionStorage.setItem('fidget_glitter', glitterOn ? '1' : '0');
    showGlitterBtn();
    tone(1400, 2200, 0.15, 'sine', 0.08);
  });
  showGlitterBtn();

  function updateSlime() {
    const k = calmOn ? 0.025 : 0.045;
    const friction = calmOn ? 0.9 : 0.86;
    for (let i = 0; i < SLIME_N; i++) {
      const pt = slimePts[i];
      const prev = slimePts[(i - 1 + SLIME_N) % SLIME_N];
      const next = slimePts[(i + 1) % SLIME_N];
      let fx = (slimeCx + pt.rx - pt.x) * k;
      let fy = (slimeCy + pt.ry - pt.y) * k;
      fx += ((prev.x + next.x) / 2 - pt.x) * 0.25;
      fy += ((prev.y + next.y) / 2 - pt.y) * 0.25;
      pt.vx = (pt.vx + fx) * friction;
      pt.vy = (pt.vy + fy) * friction;
    }
    for (const pt of slimePts) {
      pt.x += pt.vx;
      pt.y += pt.vy;
      if (slimeGrab && pt.w > 0) {
        let dx = slimeGrab.x - slimeGrab.sx;
        let dy = slimeGrab.y - slimeGrab.sy;
        const len = Math.hypot(dx, dy);
        const maxLen = 150;
        if (len > maxLen) { dx *= maxLen / len; dy *= maxLen / len; }
        const tx = pt.gx + dx * pt.w;
        const ty = pt.gy + dy * pt.w;
        pt.x += (tx - pt.x) * 0.35 * Math.min(1, pt.w * 2);
        pt.y += (ty - pt.y) * 0.35 * Math.min(1, pt.w * 2);
        pt.vx *= 0.6;
        pt.vy *= 0.6;
      }
      pt.x = Math.max(4, Math.min(slimeCanvas.width - 4, pt.x));
      pt.y = Math.max(4, Math.min(slimeCanvas.height - 4, pt.y));
    }
  }

  function drawSlime(now) {
    sc.clearRect(0, 0, slimeCanvas.width, slimeCanvas.height);
    const [light, mid, dark] = SLIME_COLORS[slimeColor];
    // Shadow
    sc.fillStyle = 'rgba(0,0,0,0.12)';
    sc.beginPath();
    sc.ellipse(slimeCx, slimeCy + SLIME_R * 0.95, SLIME_R * 1.05, 12, 0, 0, Math.PI * 2);
    sc.fill();

    sc.beginPath();
    const last = slimePts[SLIME_N - 1];
    sc.moveTo((last.x + slimePts[0].x) / 2, (last.y + slimePts[0].y) / 2);
    for (let i = 0; i < SLIME_N; i++) {
      const p = slimePts[i];
      const n = slimePts[(i + 1) % SLIME_N];
      sc.quadraticCurveTo(p.x, p.y, (p.x + n.x) / 2, (p.y + n.y) / 2);
    }
    sc.closePath();
    const grad = sc.createRadialGradient(slimeCx - 25, slimeCy - 30, 8, slimeCx, slimeCy, SLIME_R * 1.6);
    grad.addColorStop(0, light);
    grad.addColorStop(0.45, mid);
    grad.addColorStop(1, dark);
    sc.fillStyle = grad;
    sc.fill();
    sc.lineWidth = 2;
    sc.strokeStyle = 'rgba(255,255,255,0.35)';
    sc.stroke();

    // Shine
    sc.fillStyle = 'rgba(255,255,255,0.45)';
    sc.beginPath();
    sc.ellipse(slimeCx - 26, slimeCy - 30, 20, 9, -0.5, 0, Math.PI * 2);
    sc.fill();

    if (glitterOn || slimeColor === 'galaxy') {
      for (const g of glitter) {
        const p = slimePts[g.i];
        const x = slimeCx + (p.x - slimeCx) * g.t;
        const y = slimeCy + (p.y - slimeCy) * g.t;
        const tw = 0.5 + 0.5 * Math.sin(now / 250 + g.ph);
        sc.fillStyle = `rgba(255,255,255,${0.35 + tw * 0.6})`;
        sc.beginPath();
        sc.arc(x, y, 1 + tw * 1.6, 0, Math.PI * 2);
        sc.fill();
      }
    }
  }

  // ---------- 9. ENDLESS BUBBLE WRAP ----------
  const wrapRoll = document.getElementById('wrapRoll');
  const wrapCountEl = document.getElementById('wrapCount');
  let wrapPopped = Number(sessionStorage.getItem('fidget_wrap_popped')) || 0;
  wrapCountEl.textContent = wrapPopped;
  const WRAP_COLS = 6;
  let goldenSinceLast = 0;

  function addWrapRows(rows) {
    const frag = document.createDocumentFragment();
    for (let i = 0; i < rows * WRAP_COLS; i++) {
      const b = document.createElement('button');
      b.className = 'wrap-bubble';
      b.setAttribute('aria-label', 'Bubble');
      goldenSinceLast += 1;
      // About 1 in 70 bubbles is golden, and never more than 140 apart.
      if (Math.random() < 1 / 70 || goldenSinceLast > 140) {
        b.classList.add('golden');
        goldenSinceLast = 0;
      }
      frag.appendChild(b);
    }
    wrapRoll.appendChild(frag);
  }
  addWrapRows(10);

  wrapRoll.addEventListener('click', (e) => {
    const b = e.target.closest('.wrap-bubble');
    if (!b || b.classList.contains('popped')) return;
    b.classList.add('popped');
    wrapPopped += 1;
    wrapCountEl.textContent = wrapPopped;
    sessionStorage.setItem('fidget_wrap_popped', String(wrapPopped));
    if (b.classList.contains('golden')) {
      b.classList.remove('golden');
      playFanfare();
      confettiAt(b);
      toast('✨ GOLDEN BUBBLE! +25 ⭐');
      addPoints(25);
      findSecret('golden');
    } else {
      noise(0.05, 'bandpass', 2500 + Math.random() * 1500, 900, 0.35, 0, 1.2);
      tone(700 + Math.random() * 300, 200, 0.05, 'square', 0.04);
      triggerHaptic(18);
      addPoints(1);
    }
  });

  wrapRoll.addEventListener('scroll', () => {
    if (wrapRoll.scrollTop + wrapRoll.clientHeight > wrapRoll.scrollHeight - 140) {
      addWrapRows(6);
      // Keep the page light: drop old rows from the top once the roll gets long.
      const max = 120 * WRAP_COLS;
      const extra = wrapRoll.children.length - max;
      if (extra >= 30 * WRAP_COLS) {
        const rowH = wrapRoll.children[WRAP_COLS].offsetTop - wrapRoll.children[0].offsetTop;
        const removeRows = Math.floor(extra / WRAP_COLS);
        for (let i = 0; i < removeRows * WRAP_COLS; i++) wrapRoll.firstChild.remove();
        wrapRoll.scrollTop -= removeRows * rowH;
      }
    }
  });

  // ---------- 10. CLICK COUNTER ----------
  const MILESTONES = [
    { n: 10, medal: '🐣', title: 'Warming Up' },
    { n: 50, medal: '🥉', title: 'Click Cadet' },
    { n: 100, medal: '💯', title: 'Century Clicker' },
    { n: 250, medal: '🥈', title: 'Clicky McClickface' },
    { n: 500, medal: '🥇', title: 'Finger Frenzy' },
    { n: 1000, medal: '🦾', title: 'Finger of Steel' },
    { n: 2500, medal: '🚀', title: 'Turbo Tapper' },
    { n: 5000, medal: '🧙', title: 'Click Wizard' },
    { n: 10000, medal: '👑', title: 'The Button Bows to You' },
    { n: 25000, medal: '🌌', title: 'Clicker of the Galaxy' }
  ];
  let clicks = Number(sessionStorage.getItem('fidget_clicks')) || 0;
  const clickCountEl = document.getElementById('clickCount');
  const clickNextEl = document.getElementById('clickNext');
  const medalRow = document.getElementById('medalRow');
  const bigClick = document.getElementById('bigClick');

  function renderClicks() {
    clickCountEl.textContent = clicks.toLocaleString();
    const next = MILESTONES.find(m => clicks < m.n);
    clickNextEl.textContent = next
      ? `Next: ${next.medal} "${next.title}" at ${next.n.toLocaleString()} clicks`
      : 'You earned every medal! You are a clicking legend!';
    medalRow.innerHTML = '';
    MILESTONES.filter(m => clicks >= m.n).forEach((m) => {
      const span = document.createElement('span');
      span.textContent = m.medal;
      span.title = `${m.title} (${m.n.toLocaleString()} clicks)`;
      medalRow.appendChild(span);
    });
  }

  bigClick.addEventListener('click', () => {
    clicks += 1;
    sessionStorage.setItem('fidget_clicks', String(clicks));
    tone(500 + (clicks % 8) * 40, 180, 0.06, 'square', 0.07);
    triggerHaptic(12);
    addPoints(1);
    const hit = MILESTONES.find(m => m.n === clicks);
    if (hit) {
      emit(`clicks-${hit.n}`);
      playFanfare();
      confettiAt(bigClick);
      toast(`${hit.medal} Achievement: ${hit.title}! (${hit.n.toLocaleString()} clicks) +10 ⭐`);
      addPoints(10);
    }
    renderClicks();
  });
  renderClicks();

  // ---------- 11. MARBLE RUN ----------
  const marbleCanvas = document.getElementById('marbleCanvas');
  const mc = marbleCanvas.getContext('2d');
  const MW = marbleCanvas.width;
  const MH = marbleCanvas.height;
  const MR = 9; // marble radius
  const JAR = { left: 200, right: 290, top: 222, bottom: 292 };
  // Each ramp's high end touches the side of the box, so marbles can't
  // slip off the wrong end.
  const ramps = [
    [0, 48, 250, 96],
    [MW, 116, 70, 162],
    [0, 172, 190, 210]
  ];
  const walls = [
    [JAR.left, JAR.top, JAR.left, JAR.bottom],
    [JAR.right, 172, JAR.right, JAR.bottom],
    [JAR.left, JAR.bottom, JAR.right, JAR.bottom]
  ];
  const segments = ramps.concat(walls);
  const marbles = [];
  let jarFlash = 0;

  function dropMarble(x) {
    if (marbles.length >= 40) return;
    const palette = themes[currentThemeKey].ripples;
    marbles.push({
      x: Math.max(30, Math.min(290, x ?? 30 + Math.random() * 230)),
      y: -MR,
      vx: (Math.random() - 0.5) * 0.6,
      vy: 0,
      color: palette[Math.floor(Math.random() * palette.length)],
      lastClink: 0
    });
    tone(300, 600, 0.08, 'sine', 0.08);
  }

  marbleCanvas.addEventListener('click', (e) => {
    const r = marbleCanvas.getBoundingClientRect();
    dropMarble((e.clientX - r.left) * (MW / r.width));
  });
  document.getElementById('dropMarbleBtn').addEventListener('click', () => dropMarble());
  document.getElementById('dropFiveBtn').addEventListener('click', () => {
    for (let i = 0; i < 5; i++) setTimeout(() => dropMarble(), i * 220);
  });

  function collideSegment(m, s) {
    const [x1, y1, x2, y2] = s;
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len2 = dx * dx + dy * dy;
    let t = ((m.x - x1) * dx + (m.y - y1) * dy) / len2;
    t = Math.max(0, Math.min(1, t));
    const cx = x1 + dx * t;
    const cy = y1 + dy * t;
    let nx = m.x - cx;
    let ny = m.y - cy;
    const d = Math.hypot(nx, ny);
    if (d >= MR || d === 0) return;
    nx /= d;
    ny /= d;
    m.x = cx + nx * MR;
    m.y = cy + ny * MR;
    const vn = m.vx * nx + m.vy * ny;
    if (vn < 0) {
      const bounce = 0.35;
      m.vx -= (1 + bounce) * vn * nx;
      m.vy -= (1 + bounce) * vn * ny;
      m.vx *= 0.995;
      m.vy *= 0.995;
      const now = performance.now();
      if (-vn > 1.2 && now - m.lastClink > 90) {
        m.lastClink = now;
        playClink(-vn);
      }
    }
  }

  function updateMarbles() {
    const g = calmOn ? 0.12 : 0.26;
    for (const m of marbles) {
      m.vy += g;
      const sp = Math.hypot(m.vx, m.vy);
      const maxSp = calmOn ? 4 : 8;
      if (sp > maxSp) { m.vx *= maxSp / sp; m.vy *= maxSp / sp; }
      m.x += m.vx;
      m.y += m.vy;
      if (m.x < MR) { m.x = MR; m.vx = Math.abs(m.vx) * 0.5; }
      if (m.x > MW - MR) { m.x = MW - MR; m.vx = -Math.abs(m.vx) * 0.5; }
    }
    for (let iter = 0; iter < 2; iter++) {
      for (const m of marbles) for (const s of segments) collideSegment(m, s);
      for (let i = 0; i < marbles.length; i++) {
        for (let j = i + 1; j < marbles.length; j++) {
          const a = marbles[i];
          const b = marbles[j];
          let nx = b.x - a.x;
          let ny = b.y - a.y;
          const d = Math.hypot(nx, ny);
          if (d >= MR * 2 || d === 0) continue;
          nx /= d;
          ny /= d;
          const push = (MR * 2 - d) / 2;
          a.x -= nx * push; a.y -= ny * push;
          b.x += nx * push; b.y += ny * push;
          const rel = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
          if (rel < 0) {
            const imp = -rel * 0.6;
            a.vx -= imp * nx; a.vy -= imp * ny;
            b.vx += imp * nx; b.vy += imp * ny;
            const now = performance.now();
            if (-rel > 1.5 && now - a.lastClink > 90) {
              a.lastClink = now;
              playClink(-rel);
            }
          }
        }
      }
    }
    // Lost marbles (fell off the bottom) just vanish.
    for (let i = marbles.length - 1; i >= 0; i--) {
      if (marbles[i].y > MH + 30) marbles.splice(i, 1);
    }
    // Jar full? Tip it out and score.
    const inJar = marbles.filter(m => m.x > JAR.left && m.x < JAR.right && m.y > JAR.top && Math.hypot(m.vx, m.vy) < 0.6);
    if (inJar.length >= 15) {
      inJar.forEach((m) => marbles.splice(marbles.indexOf(m), 1));
      jarFlash = 40;
      playFanfare();
      confettiAt(marbleCanvas);
      toast('🫙 Jar full! You filled it with 15 marbles! +10 ⭐');
      emit('jar');
      addPoints(10);
    }
  }

  let marblesInJarScored = new WeakSet();
  function scoreMarbles() {
    for (const m of marbles) {
      if (!marblesInJarScored.has(m) && m.x > JAR.left && m.x < JAR.right && m.y > JAR.top + MR) {
        marblesInJarScored.add(m);
        addPoints(1);
      }
    }
  }

  function drawMarbles() {
    mc.clearRect(0, 0, MW, MH);
    const style = getComputedStyle(document.body);
    const rampColor = style.getPropertyValue('--lavender').trim() || '#bdb2ff';
    // Ramps
    mc.lineCap = 'round';
    mc.lineWidth = 7;
    mc.strokeStyle = rampColor;
    for (const [x1, y1, x2, y2] of ramps) {
      mc.beginPath();
      mc.moveTo(x1, y1);
      mc.lineTo(x2, y2);
      mc.stroke();
    }
    // Drop zone hint
    mc.fillStyle = 'rgba(255,255,255,0.18)';
    mc.fillRect(0, 0, MW, 24);
    mc.fillStyle = style.getPropertyValue('--text').trim() || '#5a4a5e';
    mc.globalAlpha = 0.6;
    mc.font = '700 11px system-ui, sans-serif';
    mc.textAlign = 'center';
    mc.fillText('▼ tap up here to drop ▼', MW / 2, 15);
    mc.globalAlpha = 1;
    // Jar
    mc.fillStyle = jarFlash > 0 ? `rgba(255, 230, 120, ${jarFlash / 60})` : 'rgba(255,255,255,0.22)';
    if (jarFlash > 0) jarFlash -= 1;
    mc.fillRect(JAR.left, JAR.top, JAR.right - JAR.left, JAR.bottom - JAR.top);
    mc.lineWidth = 5;
    mc.strokeStyle = 'rgba(160, 200, 230, 0.9)';
    mc.beginPath();
    mc.moveTo(JAR.left, JAR.top - 4);
    mc.lineTo(JAR.left, JAR.bottom);
    mc.lineTo(JAR.right, JAR.bottom);
    mc.lineTo(JAR.right, 172);
    mc.stroke();
    // Marbles
    for (const m of marbles) {
      const g = mc.createRadialGradient(m.x - 3, m.y - 3, 1, m.x, m.y, MR);
      g.addColorStop(0, '#ffffff');
      g.addColorStop(0.35, m.color);
      g.addColorStop(1, 'rgba(0,0,0,0.35)');
      mc.fillStyle = g;
      mc.beginPath();
      mc.arc(m.x, m.y, MR, 0, Math.PI * 2);
      mc.fill();
    }
  }

  // ---------- 13. LIGHT SWITCH WALL ----------
  const SWITCH_COUNT = 5;
  const BULB_COLORS = ['#ff5fa2', '#ffb13b', '#ffe74a', '#5fe08a', '#5fc8ff'];
  const switchWall = document.getElementById('switchWall');
  const bulbRow = document.getElementById('bulbRow');
  const chainRow = document.getElementById('chainRow');
  const switchPanel = document.getElementById('switchPanel');
  const switchStates = new Array(SWITCH_COUNT).fill(false);
  const bulbs = [];
  let discoUntil = 0;

  function playSwitchClack(on) {
    triggerHaptic(on ? 16 : 12);
    noise(0.03, 'bandpass', on ? 3200 : 2600, 1200, 0.35, 0, 2);
    tone(on ? 260 : 200, 80, 0.05, 'square', 0.06);
  }

  for (let i = 0; i < SWITCH_COUNT; i++) {
    const bulb = document.createElement('div');
    bulb.className = 'bulb';
    bulb.style.setProperty('--glow', BULB_COLORS[i]);
    bulbRow.appendChild(bulb);
    bulbs.push(bulb);

    const plate = document.createElement('button');
    plate.className = 'switch-plate';
    plate.setAttribute('aria-label', `Light switch ${i + 1}`);
    plate.setAttribute('aria-pressed', 'false');
    plate.innerHTML = '<span class="switch-toggle"></span>';
    plate.addEventListener('click', () => {
      switchStates[i] = !switchStates[i];
      plate.classList.toggle('on', switchStates[i]);
      plate.setAttribute('aria-pressed', switchStates[i] ? 'true' : 'false');
      bulb.classList.toggle('lit', switchStates[i]);
      playSwitchClack(switchStates[i]);
      addPoints(1);
      checkDisco();
    });
    switchWall.appendChild(plate);
  }

  // Pull-chains: pull down and let go. Each one turns a lamp on or off.
  const lamps = [];
  for (let i = 0; i < 2; i++) {
    const chain = document.createElement('button');
    chain.className = 'pull-chain';
    chain.setAttribute('aria-label', `Pull chain ${i + 1}`);
    chain.innerHTML = '<span class="chain-links"></span><span class="chain-knob"></span><span class="chain-lamp"></span>';
    let lampOn = false;
    chain.addEventListener('click', () => {
      lampOn = !lampOn;
      chain.classList.remove('pulled');
      void chain.offsetWidth;
      chain.classList.add('pulled');
      chain.classList.toggle('lamp-on', lampOn);
      triggerHaptic([10, 30, 14]);
      noise(0.05, 'highpass', 4000, 2500, 0.18);
      tone(1500, 900, 0.04, 'triangle', 0.08, 0.12);
      noise(0.04, 'bandpass', 2000, 900, 0.3, 0.14, 2);
      addPoints(1);
    });
    lamps.push(chain);
    chainRow.appendChild(chain);
  }

  function checkDisco() {
    const zigzag = switchStates.every((on, i) => on === (i % 2 === 0));
    if (!zigzag || performance.now() < discoUntil) return;
    discoUntil = performance.now() + 6500;
    switchPanel.classList.add('disco');
    toast('🪩 DISCO PARTY! Everybody dance!');
    findSecret('disco');
    confettiAt(switchPanel);
    // A little disco tune: bass + bouncy notes.
    const tune = [523, 659, 784, 659, 587, 740, 880, 740, 523, 659, 784, 1047];
    tune.forEach((f, n) => {
      tone(f, f, 0.18, 'square', 0.05, n * 0.24);
      if (n % 2 === 0) tone(110, 55, 0.2, 'sine', 0.25, n * 0.24);
    });
    triggerHaptic([40, 80, 40, 80, 40, 80, 40]);
    setTimeout(() => switchPanel.classList.remove('disco'), 6000);
  }

  // ---------- 12. SQUISHY SHOP ----------
  const SHOP = [
    { id: 'frog', icon: '🐸', name: 'Froggy Friend', price: 50, cls: 'squishy-frog', faces: { idle: '• ᴗ •', squished: '> ᴗ <' } },
    { id: 'donut', icon: '🍩', name: 'Sprinkle Donut', price: 100, cls: 'squishy-donut', faces: { idle: '◕ ᴗ ◕', squished: '≧ ᴗ ≦' } },
    { id: 'dino', icon: '🦕', name: 'Sleepy Dino', price: 200, cls: 'squishy-dino', faces: { idle: '- ᴗ -', squished: '• ᴗ •' } },
    { id: 'gold', icon: '👑', name: 'Golden Mochi Cat', price: 400, cls: 'squishy-cat squishy-gold', faces: { idle: '^ ᴗ ^', squished: '> ᴗ <' } }
  ];
  const owned = new Set(loadJSON('fidget_unlocked', []));
  const shopList = document.getElementById('shopList');
  const squishyTabs = document.getElementById('squishyTabs');

  function addSquishyTab(item) {
    if (squishyTabs.querySelector(`[data-squishy="${item.id}"]`)) return;
    squishyFaces[item.id] = item.faces;
    const btn = document.createElement('button');
    btn.dataset.squishy = item.id;
    btn.textContent = item.name;
    btn.addEventListener('click', () => {
      squishyTabs.querySelectorAll('button').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      currentSquishy = item.id;
      squishyToy.className = `squishy ${item.cls}`;
      squishyPress.classList.remove('squished');
      squishyToy.querySelector('.squishy-face').textContent = item.faces.idle;
      triggerHaptic(12);
    });
    squishyTabs.appendChild(btn);
    return btn;
  }

  function renderShop() {
    if (!shopList) return;
    shopList.innerHTML = '';
    SHOP.forEach((item) => {
      const row = document.createElement('div');
      row.className = 'shop-item';
      const icon = document.createElement('span');
      icon.className = 'shop-icon';
      icon.textContent = item.icon;
      const name = document.createElement('span');
      name.className = 'shop-name';
      name.textContent = item.name;
      const btn = document.createElement('button');
      if (owned.has(item.id)) {
        btn.textContent = 'Owned ✓';
        btn.disabled = true;
      } else {
        btn.textContent = `⭐ ${item.price}`;
        btn.disabled = points < item.price;
        btn.title = btn.disabled ? `You need ${item.price - points} more squish points` : 'Buy it!';
        btn.addEventListener('click', () => buy(item, btn));
      }
      row.append(icon, name, btn);
      shopList.appendChild(row);
    });
  }

  function buy(item, btn) {
    if (owned.has(item.id) || points < item.price) return;
    points -= item.price;
    sessionStorage.setItem('fidget_points', String(points));
    owned.add(item.id);
    saveJSON('fidget_unlocked', [...owned]);
    emit(`buy-${item.id}`);
    const tab = addSquishyTab(item);
    playFanfare();
    confettiAt(btn);
    toast(`${item.icon} You got the ${item.name}! Find it in Pick-a-Squishy.`);
    showPoints();
    if (tab) tab.click();
  }

  SHOP.filter(item => owned.has(item.id)).forEach(addSquishyTab);

  // ---------- CALM MODE ----------
  let calmOn = false;
  let ambientBeforeCalm = 'off';
  const calmBtn = document.getElementById('calmBtn');
  const calmOverlay = document.getElementById('calmOverlay');
  const STAR_CHARS = ['✦', '✧', '⋆', '·', '✩', '☁'];

  function buildStars() {
    calmOverlay.innerHTML = '';
    for (let i = 0; i < 22; i++) {
      const s = document.createElement('span');
      s.className = 'calm-star';
      s.textContent = STAR_CHARS[i % STAR_CHARS.length];
      s.style.left = `${Math.random() * 100}%`;
      s.style.fontSize = `${10 + Math.random() * 14}px`;
      s.style.color = ['#fff', '#e0d8ff', '#ffe5ec', '#d8f8ff'][i % 4];
      s.style.animationDuration = `${14 + Math.random() * 14}s`;
      s.style.animationDelay = `${-Math.random() * 20}s`;
      calmOverlay.appendChild(s);
    }
  }

  function setCalm(on) {
    calmOn = on;
    document.body.classList.toggle('calm-mode', on);
    calmBtn.setAttribute('aria-pressed', on ? 'true' : 'false');
    calmBtn.textContent = on ? '☀️ Wake Up' : '🌙 Calm Mode';
    if (on) {
      buildStars();
      ambientBeforeCalm = ambientSelect.value;
      ambientSelect.value = 'rain';
      startAmbient('rain');
      tone(523, 523, 1.2, 'sine', 0.06);
      tone(392, 392, 1.6, 'sine', 0.05, 0.3);
      toast('🌙 Calm Mode: slow, floaty and cozy. Breathe in... and out...');
      emit('calm');
    } else {
      ambientSelect.value = ambientBeforeCalm;
      if (ambientBeforeCalm === 'off') stopAmbient();
      else startAmbient(ambientBeforeCalm);
      setTimeout(() => { if (!calmOn) calmOverlay.innerHTML = ''; }, 1300);
      tone(523, 784, 0.3, 'triangle', 0.08);
    }
  }
  calmBtn.addEventListener('click', () => setCalm(!calmOn));

  // In calm mode the spinner and dial glide for longer.
  function calmGlide() {
    if (!calmOn) return;
    // Undo half of each frame's slow-down, so things still stop eventually.
    const damping = parseFloat(resistanceInput.value);
    if (!draggingSpinner && spinVel !== 0) spinVel *= 1 + damping * 0.03;
    if (!draggingDial && dialVel !== 0) dialVel *= 1 + damping * 0.17;
  }

  // ---------- Start up ----------
  renderSecrets();
  showPoints();

  // Shared helpers for extras2.js (Newton's Cradle, Fidget Cube, Mystery Toy,
  // Sound Board and Sticker Book).
  window.FidgetWorld = {
    addPoints, toast, tone, noise, confetti, confettiAt, playFanfare,
    addSquishyTab, emit, loadJSON, saveJSON, isCalm: () => calmOn
  };

  function extrasLoop(now) {
    calmGlide();
    checkHelicopter(now);
    checkDizzy(now);
    updateSlime();
    drawSlime(now);
    updateMarbles();
    scoreMarbles();
    drawMarbles();
    drawConfetti();
    requestAnimationFrame(extrasLoop);
  }
  requestAnimationFrame(extrasLoop);
})();
