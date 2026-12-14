const COLS = 16, ROWS = 12, TILE = 40, SAVE_KEY = "tiny_island_v7";

const SHOPS = {
  bakery: { name: "🥐 Bakery", icon: "🥐", base: 10, bonus: 12, spend: 9, trait: "Baker", item: "🥥 Tart", cost: 25 },
  baitshop: { name: "🎣 Bait Shop", icon: "🎣", base: 12, bonus: 14, spend: 11, trait: "Angler", item: "🪱 Lure", cost: 35 },
  cafe: { name: "☕ Cafe", icon: "☕", base: 14, bonus: 16, spend: 13, trait: "Barista", item: "🍹 Latte", cost: 30 }
};

const TOOLS = [
  { id: "sand", label: "🏖️ Sand ($5)", cost: 5, inc: 0 },
  { id: "grass", label: "🌿 Grass ($10)", cost: 10, inc: 1 },
  { id: "tree", label: "🌴 Palm ($20)", cost: 20, inc: 3 },
  { id: "lantern", label: "🏮 Lantern ($15)", cost: 15, inc: 2 },
  { id: "house", label: "🏠 Hut ($50)", cost: 50, inc: 8 },
  { id: "hospital", label: "🏥 Hospital ($110)", cost: 110, inc: 10 },
  { id: "bakery", label: "🥐 Bakery ($75)", cost: 75, inc: 10 },
  { id: "baitshop", label: "🎣 Bait ($85)", cost: 85, inc: 12 },
  { id: "cafe", label: "☕ Cafe ($95)", cost: 95, inc: 14 },
  { id: "dock", label: "🪵 Dock ($25)", cost: 25, inc: 4 },
  { id: "water", label: "🌊 Erase ($0)", cost: 0, inc: 0 }
];

const WEATHERS = [
  { label: "☀️ Sunny", mult: 1.0, traffic: 1.0 },
  { label: "🌧️ Rainy", mult: 1.25, traffic: 0.8 },
  { label: "⛈️ Stormy", mult: 0.75, traffic: 0.4 }
];

const PROFILES = [
  { name: "Milo", trait: "Baker", color: "#f43f5e" },
  { name: "Nora", trait: "Angler", color: "#06b6d4" },
  { name: "Kai", trait: "Barista", color: "#eab308" },
  { name: "Zoe", trait: "Baker", color: "#ec4899" },
  { name: "Leo", trait: "Angler", color: "#a855f7" },
  { name: "Maya", trait: "Barista", color: "#f97316" },
  { name: "Finn", trait: "Angler", color: "#10b981" },
  { name: "Iris", trait: "Barista", color: "#6366f1" }
];

const UPGRADES = [
  { key: "nightMarket", name: "🏮 24/7 Night Market", cost: 130, desc: "Shops stay open all night" },
  { key: "ads", name: "📣 Island Flyers", cost: 110, desc: "2x foot traffic & +$4 per sale" },
  { key: "fert", name: "🌱 Fertilizer", cost: 120, desc: "+2 coins per Grass & Palm" },
  { key: "tour", name: "🧭 Ferry Tourism", cost: 200, desc: "+5 passive per Shop & Dock" },
  { key: "gift", name: "🎁 Luxury Gift Box", cost: 150, desc: "2x relationship gift hearts" }
];

const INJURIES = ["crab pinch", "falling coconut", "dock splinter", "wet sand slip"];

const SFX = {
  ctx: null, on: false, wave: null, rain: null,
  toggle() {
    if (!this.ctx) {
      this.ctx = new (window.AudioContext || window.webkitAudioContext)();
      const buf = this.ctx.createBuffer(1, this.ctx.sampleRate * 2, this.ctx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0, last = 0; i < d.length; i++) {
        d[i] = last = (last + 0.03 * (Math.random() * 2 - 1)) / 1.03;
      }
      const mkLoop = (type, freq) => {
        const s = this.ctx.createBufferSource(); s.buffer = buf; s.loop = true;
        const f = this.ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq;
        const g = this.ctx.createGain(); g.gain.value = 0;
        s.connect(f); f.connect(g); g.connect(this.ctx.destination); s.start();
        return g;
      };
      this.wave = mkLoop("lowpass", 320);
      this.rain = mkLoop("bandpass", 1300);
    }
    this.on = !this.on;
    if (this.on && this.ctx.state === "suspended") this.ctx.resume();
    this.ambient();
    return this.on;
  },
  ambient() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.wave.gain.setTargetAtTime(this.on ? 0.14 : 0, t, 0.3);
    const rVol = !this.on ? 0 : state.weatherIdx === 1 ? 0.1 : state.weatherIdx === 2 ? 0.2 : 0;
    this.rain.gain.setTargetAtTime(rVol, t, 0.3);
  },
  play(type, f1, f2, dur, vol, delay = 0) {
    if (!this.on || !this.ctx) return;
    const t = this.ctx.currentTime + delay;
    const o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(f1, t);
    if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g); g.connect(this.ctx.destination); o.start(t); o.stop(t + dur + 0.02);
  },
  build() { this.play("triangle", 190, 320, 0.1, 0.14); },
  chime() { this.play("sine", 988, null, 0.25, 0.11); this.play("sine", 1318, null, 0.28, 0.11, 0.07); },
  splash() { this.play("sine", 420, 120, 0.18, 0.16); },
  hurt() { this.play("sawtooth", 240, 110, 0.25, 0.12); },
  heal() { [523, 659, 784, 1046].forEach((f, i) => this.play("triangle", f, null, 0.2, 0.1, i * 0.06)); },
  gull() { this.play("sine", 1400, 1950, 0.09, 0.04); this.play("sine", 1950, 1150, 0.18, 0.04, 0.09); }
};

function freshState() {
  return {
    coins: 220, fishCaught: 0, mins: 480, weatherIdx: 0,
    grid: Array.from({ length: ROWS }, () => Array(COLS).fill("water")),
    villagers: [], shops: [], boats: [], crabs: [], fish: [], gulls: [],
    upgrades: {}
  };
}
let state = freshState();
// Frame-rate factor: 1 at 60 fps, so the game runs at the same speed on 60 Hz and 120 Hz screens.
let F = 1, lastFrame = 0;

let selectedTool = "sand", popups = [];
const drops = Array.from({ length: 50 }, () => ({ x: Math.random() * 640, y: Math.random() * 480, s: 4 + Math.random() * 4 }));
const flies = Array.from({ length: 16 }, () => ({ x: Math.random() * 640, y: Math.random() * 480, p: Math.random() * 6 }));
const canvas = document.getElementById("game"), ctx = canvas.getContext("2d");

const isNight = () => { const h = Math.floor(state.mins / 60) % 24; return h >= 20 || h < 6; };
const hasHosp = () => state.grid.some(r => r.includes("hospital"));

function log(msg) {
  const el = document.getElementById("eventLog");
  el.innerHTML = "• " + msg + "<br>" + el.innerHTML.split("<br>").slice(0, 6).join("<br>");
}

function popup(x, y, text, color = "#fde047") { popups.push({ x, y, text, color, life: 60 }); }

function nearestTile(x, y, type) {
  let best = null, min = Infinity;
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      if (state.grid[r][c] === type) {
        const bx = c * TILE + 20, by = r * TILE + 28, d = Math.hypot(bx - x, by - y);
        if (d < min) { min = d; best = { x: bx, y: by }; }
      }
    }
  }
  return best;
}

function generateIsland() {
  const cx = 8 + (Math.random() * 2 - 1), cy = 6 + (Math.random() * 2 - 1), rad = 4.6 + Math.random(), off = Math.random() * 99;
  state.grid = Array.from({ length: ROWS }, (_, r) => Array.from({ length: COLS }, (_, c) => {
    const v = Math.hypot(c - cx, r - cy) + Math.sin(c * 0.7 + off) * 0.8 + Math.cos(r * 0.8 + off) * 0.8;
    return v < rad - 1.5 ? (Math.random() < 0.2 ? "tree" : "grass") : v < rad ? "sand" : "water";
  }));
  state.shops = [];
  let hut = false, shop = false;
  for (let r = 2; r < ROWS - 2; r++) {
    for (let c = 2; c < COLS - 2; c++) {
      if (state.grid[r][c] === "grass") {
        if (!hut) { state.grid[r][c] = "house"; hut = true; }
        else if (!shop) { state.grid[r][c] = "bakery"; shop = true; }
      }
    }
  }
  sync();
  moveVillagersToLand();
  spawnWildlife();
  if (state.shops[0] && state.villagers[0]) state.shops[0].keeper = state.villagers[0].name;
  log("New island generated! Click fish shadows to catch fish.");
  renderUI();
}

function waterTiles() {
  const water = [];
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
    if (state.grid[r][c] === "water") water.push({ x: c * TILE + 20, y: r * TILE + 20 });
  }
  return water;
}

function newFish(water = waterTiles()) {
  const w = water[Math.floor(Math.random() * water.length)] || { x: 40, y: 40 };
  return { x: w.x, y: w.y, a: Math.random() * 6.28, big: Math.random() < 0.25 };
}

// Put any villager who ended up in the water (e.g. after a new island) back on land.
function moveVillagersToLand() {
  state.villagers.forEach(v => {
    const t = state.grid[Math.floor(v.y / TILE)]?.[Math.floor(v.x / TILE)];
    if (!t || t === "water" || t === "dock") {
      const land = nearestTile(v.x, v.y, "grass") || nearestTile(v.x, v.y, "sand") || { x: 320, y: 240 };
      v.x = v.tx = land.x; v.y = v.ty = land.y; v.target = null;
    }
  });
}

function spawnWildlife() {
  const sand = [], water = [];
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      if (state.grid[r][c] === "sand") sand.push({ x: c * TILE + 20, y: r * TILE + 20 });
      if (state.grid[r][c] === "water") water.push({ x: c * TILE + 20, y: r * TILE + 20 });
    }
  }
  state.crabs = Array.from({ length: 5 }, () => {
    const s = sand[Math.floor(Math.random() * sand.length)] || { x: 200, y: 200 };
    return { x: s.x, y: s.y, dir: 1, t: 50 };
  });
  state.fish = Array.from({ length: 7 }, () => newFish(water));
  state.gulls = Array.from({ length: 4 }, () => ({
    x: Math.random() * 640, y: Math.random() * 480, vx: (Math.random() < 0.5 ? 1 : -1) * 0.7, vy: (Math.random() - 0.5) * 0.4, f: Math.random() * 6
  }));
}

function sync() {
  let pop = 0, docks = 0;
  const coords = new Set();
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const t = state.grid[r][c];
      if (t === "house") pop += 3;
      if (t === "dock") docks++;
      if (SHOPS[t]) {
        const id = r + "," + c; coords.add(id);
        if (!state.shops.some(s => s.id === id)) state.shops.push({ id, type: t, r, c, keeper: "", served: 0, rev: 0 });
      }
    }
  }
  state.shops = state.shops.filter(s => coords.has(s.id));

  while (state.villagers.length < pop && state.villagers.length < PROFILES.length) {
    const p = PROFILES[state.villagers.length];
    const land = nearestTile(320, 240, "grass") || nearestTile(320, 240, "sand") || { x: 320, y: 240 };
    state.villagers.push({
      name: p.name, trait: p.trait, color: p.color, x: land.x, y: land.y, tx: land.x, ty: land.y,
      hearts: 25, partner: null, hurt: false, reason: "", target: null, cd: 100
    });
  }
  if (state.villagers.length > pop) state.villagers.length = pop;

  const names = new Set(state.villagers.map(v => v.name));
  state.shops.forEach(s => { if (s.keeper && !names.has(s.keeper)) s.keeper = ""; });

  while (state.boats.length < docks) {
    state.boats.push({ x: Math.random() * 600 + 20, y: Math.random() < 0.5 ? 20 : 460, vx: 0.5, vy: 0.4 });
  }
  if (state.boats.length > docks) state.boats.length = docks;
}

function shopOpen(s) {
  if (!s.keeper) return false;
  const k = state.villagers.find(v => v.name === s.keeper);
  return k && !k.hurt && (!isNight() || state.upgrades.nightMarket);
}

function calcIncome() {
  let base = 0;
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const id = state.grid[r][c];
      if (SHOPS[id]) continue;
      const t = TOOLS.find(x => x.id === id);
      if (!t) continue;
      base += t.inc + (state.upgrades.fert && (id === "grass" || id === "tree") ? 2 : 0) +
        (state.upgrades.tour && id === "dock" ? 5 : 0) + (id === "lantern" && isNight() ? 3 : 0);
    }
  }
  state.shops.forEach(s => {
    const info = SHOPS[s.type], k = state.villagers.find(v => v.name === s.keeper);
    base += info.base + (state.upgrades.tour ? 5 : 0) +
      (shopOpen(s) && k ? info.bonus + Math.floor(k.hearts / 20) + (k.trait === info.trait ? 10 : 0) : 0);
  });
  return Math.round(base * WEATHERS[state.weatherIdx].mult) + state.villagers.filter(v => v.partner).length * 2;
}

function checkPartners() {
  state.villagers.forEach((v, i) => {
    if (v.hearts >= 80 && !v.partner) {
      const o = state.villagers.find((x, j) => i !== j && x.hearts >= 80 && !x.partner);
      if (o) { v.partner = o.name; o.partner = v.name; log("💖 " + v.name + " & " + o.name + " are partners!"); }
    }
  });
}

function toggleHurt(i) {
  const v = state.villagers[i];
  if (!v) return;
  if (!v.hurt) {
    v.hurt = true; v.target = null; v.reason = INJURIES[Math.floor(Math.random() * INJURIES.length)];
    SFX.hurt(); popup(v.x, v.y - 15, "🩹 Ouch!", "#f87171");
    log("🩹 " + v.name + " hurt (" + v.reason + ")!");
  } else {
    if (!hasHosp()) { log("⚠️ Build a Hospital ($110) first!"); return; }
    if (state.coins < 20) { log("⚠️ Need $20 for treatment."); return; }
    state.coins -= 20; v.hurt = false; v.reason = ""; v.hearts = Math.min(100, v.hearts + 10);
    SFX.heal(); popup(v.x, v.y - 15, "💚 Healed!", "#4ade80");
    log("🏥 Treated " + v.name + " ($20)!"); checkPartners();
  }
  renderUI();
}

function healAll() {
  const hurt = state.villagers.filter(v => v.hurt), cost = hurt.length * 15;
  if (!hasHosp() || !hurt.length || state.coins < cost) return;
  state.coins -= cost;
  hurt.forEach(v => { v.hurt = false; v.reason = ""; v.hearts = Math.min(100, v.hearts + 10); });
  SFX.heal(); log("🏥 Treated all injured ($" + cost + ")!"); checkPartners(); renderUI();
}

function buyItem(idx) {
  const s = state.shops[idx], info = SHOPS[s.type];
  if (!shopOpen(s) || state.coins < info.cost) { log("⚠️ Shop closed or low coins!"); return; }
  state.coins -= info.cost; SFX.chime();
  if (s.type === "bakery") {
    const t = [...state.villagers].sort((a, b) => a.hearts - b.hearts)[0];
    if (t) { t.hearts = Math.min(100, t.hearts + 25); log("🥐 " + t.name + " +25❤️!"); }
  } else if (s.type === "baitshop") {
    const pay = Math.max(15, state.boats.length * 15);
    state.coins += pay; log("🎣 Lure earned $" + pay + "!");
  } else {
    state.villagers.forEach(v => v.hearts = Math.min(100, v.hearts + 15));
    log("☕ Cafe social: all +15❤️!");
  }
  checkPartners(); renderUI();
}

let panelPending = false, lastPanelSig = "";
function panelBusy() {
  const a = document.activeElement;
  return a && a.tagName === "SELECT" && a.closest(".side-panel");
}

function renderUI() {
  renderStats();
  // Rebuilding the panel while a dropdown is open would close it, so wait until it's done.
  if (panelBusy()) { panelPending = true; return; }
  panelPending = false;
  // Only rebuild the side panel when something shown in it actually changed.
  const sig = JSON.stringify([
    state.shops.map(s => [s.id, s.keeper, s.served, s.rev]),
    state.villagers.map(v => [v.name, v.hearts, v.hurt, v.partner]),
    state.upgrades, hasHosp()
  ]);
  if (sig === lastPanelSig) return;
  lastPanelSig = sig;
  renderPanels();
}
document.addEventListener("focusout", () => setTimeout(() => { if (panelPending && !panelBusy()) renderUI(); }, 0));

function renderStats() {
  const h = Math.floor(state.mins / 60) % 24, m = Math.floor(state.mins % 60);
  const clock = String(h % 12 || 12).padStart(2, "0") + ":" + String(m).padStart(2, "0") + (h >= 12 ? " PM " : " AM ") + (isNight() ? "🌙" : "☀️");
  document.getElementById("coins").textContent = state.coins;
  document.getElementById("income").textContent = calcIncome();
  document.getElementById("clock").textContent = clock;
  document.getElementById("weather").textContent = WEATHERS[state.weatherIdx].label;
  document.getElementById("pop").textContent = state.villagers.length;
  document.getElementById("boats").textContent = state.boats.length;
  document.getElementById("fishCaught").textContent = state.fishCaught;
}

function renderPanels() {
  // Hospital
  const hurtCnt = state.villagers.filter(v => v.hurt).length;
  document.getElementById("hospitalPanel").innerHTML = '<div class="card"><strong>' +
    (hasHosp() ? "🏥 Hospital Ready" : "⚠️ Build Hospital ($110)") + '</strong> • Injured: ' + hurtCnt +
    (hasHosp() && hurtCnt ? '<button class="heal-btn" style="width:100%;margin-top:5px" onclick="healAll()">💊 Treat All ($' + (hurtCnt * 15) + ')</button>' : '') + '</div>';

  // Shops
  const sBox = document.getElementById("villagerShopsList");
  sBox.innerHTML = state.shops.length ? "" : "Place a Bakery, Bait Shop, or Cafe!";
  state.shops.forEach((s, i) => {
    const info = SHOPS[s.type], div = document.createElement("div");
    div.className = "card";
    div.innerHTML = '<strong>' + info.name + '</strong> • Served: ' + s.served + ' ($' + s.rev + ')';
    const sel = document.createElement("select");
    sel.innerHTML = '<option value="">-- Unstaffed --</option>' + state.villagers.map(v =>
      '<option value="' + v.name + '"' + (s.keeper === v.name ? ' selected' : '') + '>' + v.name + ' (' + v.trait + ')</option>'
    ).join("");
    sel.onchange = e => { s.keeper = e.target.value; renderUI(); };
    const btn = document.createElement("button");
    btn.style.width = "100%"; btn.style.marginTop = "5px";
    btn.textContent = "Buy " + info.item + " ($" + info.cost + ")";
    btn.onclick = () => buyItem(i);
    div.append(sel, btn); sBox.appendChild(div);
  });

  // Upgrades
  const uBox = document.getElementById("shopList"); uBox.innerHTML = "";
  UPGRADES.forEach(u => {
    const owned = state.upgrades[u.key], div = document.createElement("div");
    div.className = "card";
    div.innerHTML = '<strong>' + u.name + '</strong> ' + (owned ? "✅" : "($" + u.cost + ")") + '<div style="color:#94a3b8;font-size:0.75rem">' + u.desc + '</div>';
    if (!owned) {
      const b = document.createElement("button"); b.textContent = "Buy ($" + u.cost + ")";
      b.onclick = () => {
        if (state.coins < u.cost) { log("⚠️ Need $" + u.cost + " for " + u.name + "."); return; }
        state.coins -= u.cost; state.upgrades[u.key] = true; SFX.chime(); renderUI();
      };
      div.appendChild(b);
    }
    uBox.appendChild(div);
  });

  // Villagers
  const vBox = document.getElementById("villagerList");
  vBox.innerHTML = state.villagers.length ? "" : "Build a Hut to attract villagers!";
  state.villagers.forEach((v, i) => {
    const div = document.createElement("div"); div.className = "card";
    div.innerHTML = '<div style="display:flex;justify-content:space-between"><strong>' + v.name + ' (' + v.trait + ')' +
      (v.hurt ? ' 🩹' : '') + (v.partner ? ' 💞' : '') + '</strong><span>❤️' + v.hearts + '</span></div>' +
      '<div class="heart-bar"><div class="heart-fill" style="width:' + v.hearts + '%"></div></div>';
    const row = document.createElement("div"); row.className = "btn-row";
    const g = document.createElement("button"); g.textContent = "🎁 Gift ($15)";
    g.onclick = () => {
      if (state.coins < 15) { log("⚠️ Need $15 for a gift."); return; }
      state.coins -= 15; v.hearts = Math.min(100, v.hearts + (state.upgrades.gift ? 30 : 15)); SFX.chime(); checkPartners(); renderUI();
    };
    const hBtn = document.createElement("button"); hBtn.className = v.hurt ? "heal-btn" : "hurt-btn";
    hBtn.textContent = v.hurt ? "💊 Treat ($20)" : "🩹 Hurt Character";
    hBtn.onclick = () => toggleHurt(i);
    row.append(g, hBtn); div.appendChild(row); vBox.appendChild(div);
  });
}

// Toolbar & Buttons
const tb = document.getElementById("toolbar");
TOOLS.forEach(t => {
  const b = document.createElement("button"); b.textContent = t.label;
  if (t.id === selectedTool) b.classList.add("active");
  b.onclick = () => { selectedTool = t.id; tb.querySelectorAll("button").forEach(x => x.classList.remove("active")); b.classList.add("active"); };
  tb.appendChild(b);
});

document.getElementById("btnAudio").onclick = e => { e.target.textContent = SFX.toggle() ? "🔊 Audio On" : "🔇 Enable Audio"; };
document.getElementById("btnGen").onclick = generateIsland;
document.getElementById("btnTime").onclick = () => { state.mins = (state.mins + 240) % 1440; renderUI(); };
document.getElementById("btnWeather").onclick = () => { state.weatherIdx = (state.weatherIdx + 1) % 3; SFX.ambient(); renderUI(); };
document.getElementById("btnSave").onclick = () => { localStorage.setItem(SAVE_KEY, JSON.stringify(state)); log("💾 Saved!"); };
document.getElementById("btnLoad").onclick = () => {
  let d = null;
  try { d = JSON.parse(localStorage.getItem(SAVE_KEY)); } catch (e) { d = null; }
  if (!d || !Array.isArray(d.grid)) { log("📂 No saved island found yet. Press 💾 Save first."); return; }
  state = Object.assign(freshState(), d); // fills in anything an older save is missing
  SFX.ambient(); log("📂 Loaded your saved island!"); renderUI();
};
// Reset starts completely fresh: coins, upgrades, villagers, fish count, time and weather.
document.getElementById("btnReset").onclick = () => {
  state = freshState();
  SFX.ambient();
  document.getElementById("eventLog").innerHTML = "";
  generateIsland();
  log("🔄 Island reset. Fresh start!");
};

canvas.addEventListener("click", e => {
  const rect = canvas.getBoundingClientRect(), x = e.clientX - rect.left, y = e.clientY - rect.top;
  const fIdx = state.fish.findIndex(f => Math.hypot(f.x - x, f.y - y) < 18);
  if (fIdx !== -1) {
    const pay = (state.fish[fIdx].big ? 24 : 12) + state.villagers.filter(v => v.trait === "Angler" && !v.hurt).length * 3;
    state.coins += pay; state.fishCaught++; state.fish.splice(fIdx, 1);
    SFX.splash(); popup(x, y - 10, "🐟 +$" + pay, "#38bdf8"); log("🎣 Caught fish (+$" + pay + ")!"); renderUI();
    return;
  }
  const c = Math.floor(x / TILE), r = Math.floor(y / TILE), t = TOOLS.find(k => k.id === selectedTool);
  if (!t || r < 0 || r >= ROWS || c < 0 || c >= COLS || state.grid[r][c] === t.id || state.coins < t.cost) return;
  if (t.id === "dock" && state.grid[r][c] !== "water") return;
  if (t.id !== "dock" && t.id !== "water" && t.id !== "sand" && state.grid[r][c] === "water") return;
  state.coins -= t.cost; state.grid[r][c] = t.id; SFX.build(); sync(); renderUI();
});

function loop(now = performance.now()) {
  F = lastFrame ? Math.min(3, (now - lastFrame) / (1000 / 60)) : 1;
  lastFrame = now;
  state.mins = (state.mins + 0.2 * F) % 1440;
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const x = c * TILE, y = r * TILE, t = state.grid[r][c];
      ctx.fillStyle = state.weatherIdx === 2 ? "#0369a1" : "#0284c7";
      ctx.fillRect(x, y, TILE, TILE);
      if (t !== "water" && t !== "dock") {
        ctx.fillStyle = t === "sand" ? "#fde68a" : "#4ade80";
        ctx.fillRect(x + 1, y + 1, TILE - 2, TILE - 2);
      }
      if (t === "tree") { ctx.fillStyle = "#78350f"; ctx.fillRect(x + 17, y + 18, 6, 14); ctx.fillStyle = "#16a34a"; ctx.beginPath(); ctx.arc(x + 20, y + 14, 11, 0, 6.28); ctx.fill(); }
      else if (t === "lantern") { ctx.fillStyle = "#334155"; ctx.fillRect(x + 18, y + 14, 4, 18); ctx.fillStyle = isNight() ? "#fef08a" : "#fb923c"; ctx.beginPath(); ctx.arc(x + 20, y + 13, 5, 0, 6.28); ctx.fill(); }
      else if (t === "house") { ctx.fillStyle = "#fff"; ctx.fillRect(x + 9, y + 18, 22, 14); ctx.fillStyle = "#ea580c"; ctx.beginPath(); ctx.moveTo(x + 7, y + 18); ctx.lineTo(x + 20, y + 8); ctx.lineTo(x + 33, y + 18); ctx.fill(); }
      else if (t === "hospital") { ctx.fillStyle = "#fff"; ctx.fillRect(x + 6, y + 10, 28, 22); ctx.fillStyle = "#ef4444"; ctx.fillRect(x + 18, y + 14, 4, 14); ctx.fillRect(x + 13, y + 19, 14, 4); }
      else if (SHOPS[t]) { ctx.fillStyle = "#fef9c3"; ctx.fillRect(x + 6, y + 16, 28, 16); ctx.fillStyle = t === "bakery" ? "#f43f5e" : t === "baitshop" ? "#0284c7" : "#9333ea"; ctx.fillRect(x + 5, y + 10, 30, 7); }
      else if (t === "dock") { ctx.fillStyle = "#b45309"; ctx.fillRect(x + 4, y + 8, TILE - 8, TILE - 16); }
    }
  }

  // Wildlife & Boats
  state.fish.forEach(f => {
    f.a += (Math.random() - 0.5) * 0.1;
    const nx = f.x + Math.cos(f.a) * 0.45 * F, ny = f.y + Math.sin(f.a) * 0.45 * F;
    if (state.grid[Math.floor(ny / TILE)]?.[Math.floor(nx / TILE)] === "water") { f.x = nx; f.y = ny; } else f.a += 2.5;
    ctx.fillStyle = "rgba(3,45,75,0.55)"; ctx.beginPath(); ctx.ellipse(f.x, f.y, f.big ? 10 : 7, 3.5, f.a, 0, 6.28); ctx.fill();
  });
  state.crabs.forEach(c => {
    c.t -= F;
    if (c.t <= 0) { c.dir *= -1; c.t = 50; }
    if (state.grid[Math.floor(c.y / TILE)]?.[Math.floor((c.x + c.dir * 0.4 * F) / TILE)] === "sand") c.x += c.dir * 0.4 * F; else c.dir *= -1;
    ctx.fillStyle = "#ef4444"; ctx.beginPath(); ctx.ellipse(c.x, c.y, 4, 2.8, 0, 0, 6.28); ctx.fill();
  });
  state.gulls.forEach(g => {
    g.x = (g.x + 20 + g.vx * F + 680) % 680 - 20; g.y = (g.y + 20 + g.vy * F + 520) % 520 - 20; g.f += 0.15 * F;
    if (Math.random() < 0.0005) SFX.gull();
    ctx.strokeStyle = "#fff"; ctx.beginPath(); ctx.moveTo(g.x - 6, g.y + Math.sin(g.f) * 4); ctx.lineTo(g.x, g.y); ctx.lineTo(g.x + 6, g.y + Math.sin(g.f) * 4); ctx.stroke();
  });
  state.boats.forEach(b => {
    if (state.grid[Math.floor((b.y + b.vy * F) / TILE)]?.[Math.floor((b.x + b.vx * F) / TILE)] === "water") { b.x += b.vx * F; b.y += b.vy * F; } else { b.vx *= -1; b.vy *= -1; }
    ctx.fillStyle = "#78350f"; ctx.beginPath(); ctx.arc(b.x, b.y, 8, 0, Math.PI); ctx.fill();
    ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.moveTo(b.x, b.y - 12); ctx.lineTo(b.x + 8, b.y - 2); ctx.lineTo(b.x, b.y - 2); ctx.fill();
  });

  // Villagers
  const openShops = state.shops.filter(shopOpen);
  state.villagers.forEach(v => {
    const job = state.shops.find(s => s.keeper === v.name);
    if (v.hurt) { const h = nearestTile(v.x, v.y, "hospital"); if (h) { v.tx = h.x; v.ty = h.y; } }
    else if (isNight() && !state.upgrades.nightMarket) { const h = nearestTile(v.x, v.y, "house"); if (h) { v.tx = h.x; v.ty = h.y; } }
    else if (job) { v.tx = job.c * TILE + 26; v.ty = job.r * TILE + 33; }
    else {
      v.cd -= WEATHERS[state.weatherIdx].traffic * (state.upgrades.ads ? 2 : 1) * F;
      if (v.target) {
        const ts = openShops.find(s => s.id === v.target);
        if (!ts) v.target = null; else { v.tx = ts.c * TILE + 11; v.ty = ts.r * TILE + 35; }
      } else if (v.cd <= 0 && openShops.length && Math.random() < 0.015 * F) {
        v.target = openShops[Math.floor(Math.random() * openShops.length)].id;
      }
    }

    const dx = v.tx - v.x, dy = v.ty - v.y, d = Math.hypot(dx, dy);
    if (d < 2.5) {
      if (v.target) {
        const ts = openShops.find(s => s.id === v.target);
        if (ts) {
          const pay = SHOPS[ts.type].spend + (state.upgrades.ads ? 4 : 0);
          state.coins += pay; ts.served++; ts.rev += pay; v.hearts = Math.min(100, v.hearts + 2);
          SFX.chime(); popup(v.x, v.y - 14, "+$" + pay); checkPartners(); renderUI();
        }
        v.target = null; v.cd = 240;
      } else if (!job && !v.hurt) {
        const nr = Math.floor(v.y / TILE) + Math.floor(Math.random() * 3) - 1, nc = Math.floor(v.x / TILE) + Math.floor(Math.random() * 3) - 1;
        if (state.grid[nr]?.[nc] && state.grid[nr][nc] !== "water") { v.tx = nc * TILE + 20; v.ty = nr * TILE + 20; }
      }
    } else {
      const step = Math.min(d, (v.hurt ? 0.3 : 0.7) * F);
      v.x += (dx / d) * step; v.y += (dy / d) * step;
    }

    ctx.fillStyle = v.color; ctx.beginPath(); ctx.arc(v.x, v.y, 5, 0, 6.28); ctx.fill();
    ctx.fillStyle = "#fff"; ctx.font = "bold 9px sans-serif"; ctx.textAlign = "center";
    ctx.fillText((v.hurt ? "🩹" : "") + v.name, v.x, v.y - 7);
  });

  // Night & Weather
  if (isNight()) {
    ctx.fillStyle = "rgba(2, 6, 23, 0.52)"; ctx.fillRect(0, 0, 640, 480);
    flies.forEach(f => {
      f.p += 0.05 * F; ctx.fillStyle = "rgba(190,242,100," + ((Math.sin(f.p) + 1) * 0.4) + ")";
      ctx.beginPath(); ctx.arc(f.x + Math.cos(f.p) * 8, f.y + Math.sin(f.p) * 8, 2, 0, 6.28); ctx.fill();
    });
  }
  if (state.weatherIdx > 0) {
    ctx.strokeStyle = "rgba(186,230,253,0.6)";
    drops.forEach(d => { d.y = (d.y + d.s * F) % 480; ctx.beginPath(); ctx.moveTo(d.x, d.y); ctx.lineTo(d.x - 2, d.y + 7); ctx.stroke(); });
  }
  popups.forEach(p => { p.y -= 0.4 * F; p.life -= F; ctx.fillStyle = p.color; ctx.font = "bold 12px sans-serif"; ctx.fillText(p.text, p.x, p.y); });
  popups = popups.filter(p => p.life > 0);
  requestAnimationFrame(loop);
}

setInterval(() => {
  state.coins += calcIncome();
  // Fish come back slowly, one at a time. Crabs and gulls stay where they are.
  if (state.fish.length < 7 && Math.random() < 0.35) state.fish.push(newFish());
  // Island life has small accidents now and then (more likely in storms).
  const healthy = state.villagers.filter(v => !v.hurt);
  if (healthy.length && Math.random() < (state.weatherIdx === 2 ? 0.03 : 0.012)) {
    toggleHurt(state.villagers.indexOf(healthy[Math.floor(Math.random() * healthy.length)]));
  }
  if (Math.random() < 0.1) { state.weatherIdx = (state.weatherIdx + 1) % 3; SFX.ambient(); }
  renderUI();
}, 3000);

generateIsland();
loop();
