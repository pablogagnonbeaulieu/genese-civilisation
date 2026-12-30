import { Sim, BUILDINGS, TECHS, TIERS, JOB_NAMES, WONDERS, WORLD_W, WORLD_H, WORLD_CENTER, WONDER_FOOTPRINT, footprintOf, riverY } from './sim.js';
import { SPRITE_W, SPRITE_H, SPRITE_GROUND, drawBuildingSprite, drawWonderSprite, drawTreeShape, drawRockShape, drawBushShape, drawAgent } from './sprites.js';

const $ = s => document.querySelector(s);
const fmt = n => Math.floor(n).toLocaleString('fr-CA');
let sim = new Sim((Math.random() * 1e9) | 0);
let colonyName = 'Aube-Nouvelle';
let speed = 1, tab = 'vue', placing = null, started = false;
let chronFilter = 'tout', shownDilemmaId = null, victoryShown = false, shownTraditionDay = null;
let objectivesDone = [];
let history = []; // {day, pop, mood}
let pointerPos = null;
let cam = { x: 1, y: 1.04, zoom: 1 }; // caméra carte : centre monde (0..2) + zoom
let lastLogDay = -1;


// ---------- audio procédural (WebAudio, zéro fichier) ----------
let audioCtx = null, masterGain = null;
let soundOn = localStorage.getItem('genese_sound') !== 'off';
function ensureAudio() {
  if (audioCtx || !soundOn) return;
  try {
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    masterGain = audioCtx.createGain();
    masterGain.gain.value = 0.5;
    masterGain.connect(audioCtx.destination);
    startAmbience();
  } catch { audioCtx = null; }
}
addEventListener('pointerdown', ensureAudio, { once: false });
function tone(freq, dur = 0.18, type = 'sine', vol = 0.16, slide = 0) {
  if (!audioCtx || !soundOn) return;
  const t = audioCtx.currentTime;
  const osc = audioCtx.createOscillator(), g = audioCtx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq * (1 + (Math.random() - 0.5) * 0.06), t);
  if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(g); g.connect(masterGain);
  osc.start(t); osc.stop(t + dur + 0.02);
}
function noiseBurst(dur = 0.12, vol = 0.12, freq = 800) {
  if (!audioCtx || !soundOn) return;
  const t = audioCtx.currentTime;
  const len = Math.floor(audioCtx.sampleRate * dur);
  const buf = audioCtx.createBuffer(1, len, audioCtx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = audioCtx.createBufferSource(); src.buffer = buf;
  const filter = audioCtx.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.value = freq;
  const g = audioCtx.createGain(); g.gain.value = vol;
  src.connect(filter); filter.connect(g); g.connect(masterGain);
  src.start(t);
}
const sfx = {
  build() { noiseBurst(0.14, 0.2, 500); tone(150, 0.16, 'triangle', 0.18, -60); },
  error() { tone(140, 0.22, 'square', 0.07, -40); },
  click() { tone(660, 0.06, 'sine', 0.06); },
  objective() { [523, 659, 784].forEach((f, i) => setTimeout(() => tone(f, 0.28, 'triangle', 0.14), i * 110)); },
  tier() { [392, 523, 659, 784, 1047].forEach((f, i) => setTimeout(() => tone(f, 0.5, 'triangle', 0.16), i * 140)); },
  dilemma() { tone(330, 0.4, 'sine', 0.14); setTimeout(() => tone(262, 0.55, 'sine', 0.14), 220); },
  alert() { tone(880, 0.16, 'sine', 0.1); setTimeout(() => tone(880, 0.16, 'sine', 0.1), 200); },
  faith() { [440, 554, 659].forEach((f, i) => setTimeout(() => tone(f, 0.6, 'sine', 0.1), i * 180)); },
};
let ambienceTimer = null;
function startAmbience() {
  if (ambienceTimer) return;
  const scaleNotes = [262, 294, 330, 392, 440, 523, 587];
  const tick = () => {
    if (soundOn && started && speed > 0 && !document.hidden) {
      tone(scaleNotes[Math.floor(Math.random() * scaleNotes.length)], 2.4, 'sine', 0.028);
      if (Math.random() < 0.3) noiseBurst(1.8, 0.012, 400); // souffle de vent
    }
    ambienceTimer = setTimeout(tick, 7000 + Math.random() * 12000);
  };
  ambienceTimer = setTimeout(tick, 4000);
}
function bindSound() {
  const btn = $('#soundBtn');
  const paint = () => btn.textContent = soundOn ? '🔊' : '🔇';
  paint();
  btn.onclick = () => {
    soundOn = !soundOn;
    localStorage.setItem('genese_sound', soundOn ? 'on' : 'off');
    paint();
    if (soundOn) { ensureAudio(); sfx.click(); }
  };
}

// ---------- particules et textes flottants (juice) ----------
const particles = [], floaters = [];
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
function burst(x, y, color = '#bfea3c', n = 14) {
  if (reducedMotion) return;
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, v = 0.02 + Math.random() * 0.06;
    particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 0.05, life: 1, color, s: 2 + Math.random() * 3 });
  }
  if (particles.length > 260) particles.splice(0, particles.length - 260);
}
function floater(x, y, text, color = '#f2efe3') {
  floaters.push({ x, y, text, color, life: 1 });
  if (floaters.length > 24) floaters.shift();
}
function drawJuice() {
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.x += p.vx / 60; p.y += p.vy / 60; p.vy += 0.0035; p.life -= 0.022;
    if (p.life <= 0) { particles.splice(i, 1); continue; }
    ctx.globalAlpha = Math.max(0, p.life);
    ctx.fillStyle = p.color;
    const sp = worldToScreen(p.x, p.y);
    ctx.fillRect(sp.x - p.s / 2, sp.y - p.s / 2, p.s, p.s);
  }
  ctx.globalAlpha = 1;
  ctx.textAlign = 'center'; ctx.font = '700 14px sans-serif';
  for (let i = floaters.length - 1; i >= 0; i--) {
    const f = floaters[i];
    f.y -= 0.0009; f.life -= 0.011;
    if (f.life <= 0) { floaters.splice(i, 1); continue; }
    ctx.globalAlpha = Math.max(0, f.life);
    ctx.fillStyle = 'rgba(0,0,0,.55)';
    const sp = worldToScreen(f.x, f.y);
    ctx.fillText(f.text, sp.x + 1, sp.y + 1);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, sp.x, sp.y);
  }
  ctx.globalAlpha = 1;
}

function hash(x, y) { const h = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return h - Math.floor(h); }

// ---------- carte : monde élargi, terrain en cache, sprites ----------
// Coordonnées monde 0..2 × 0..2 (voir sim.js). La caméra vise un point du
// monde ; `unit()` convertit 1 unité monde en pixels écran.
const canvas = $('#map'), ctx = canvas.getContext('2d', { alpha: false });
let W = 0, H = 0, dpr = Math.min(2, devicePixelRatio || 1);
function resize() {
  const r = canvas.parentElement.getBoundingClientRect();
  W = r.width; H = r.height;
  canvas.width = W * dpr; canvas.height = H * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
addEventListener('resize', resize);
const unit = () => Math.max(W, H) / 1.12 * cam.zoom;
const worldToScreen = (x, y) => ({
  x: W / 2 + (x - cam.x) * unit(),
  y: H / 2 + (y - cam.y) * unit(),
});
function screenToWorld(px, py) {
  return { x: cam.x + (px - W / 2) / unit(), y: cam.y + (py - H / 2) / unit() };
}
function viewBounds(margin = 0.12) {
  const hw = W / 2 / unit(), hh = H / 2 / unit();
  return { x0: cam.x - hw - margin, x1: cam.x + hw + margin, y0: cam.y - hh - margin, y1: cam.y + hh + margin };
}
function clampCam() {
  cam.zoom = Math.max(0.42, Math.min(3.4, cam.zoom));
  cam.x = Math.max(0.05, Math.min(WORLD_W - 0.05, cam.x));
  cam.y = Math.max(0.05, Math.min(WORLD_H - 0.05, cam.y));
}
function homeCam() {
  cam = { x: WORLD_CENTER.x, y: WORLD_CENTER.y, zoom: W && W < 560 ? 1.3 : 1 };
  clampCam();
}

// --- terrain : rendu une fois par saison dans un canvas hors écran ---
const TERRAIN_COLORS = {
  Printemps: { eau: [62, 124, 168], plage: [203, 183, 138], plaine: [74, 112, 58], foret: [52, 92, 50], colline: [104, 118, 72], roche: [128, 128, 134], montagne: [150, 152, 160] },
  Été: { eau: [52, 116, 166], plage: [214, 192, 142], plaine: [82, 122, 54], foret: [46, 98, 48], colline: [112, 124, 68], roche: [134, 132, 136], montagne: [156, 156, 162] },
  Automne: { eau: [58, 110, 150], plage: [196, 170, 126], plaine: [116, 112, 58], foret: [110, 84, 44], colline: [124, 106, 62], roche: [130, 126, 128], montagne: [152, 150, 156] },
  Hiver: { eau: [96, 140, 176], plage: [216, 220, 218], plaine: [206, 216, 220], foret: [150, 168, 160], colline: [196, 206, 210], roche: [168, 172, 180], montagne: [228, 234, 240] },
};
const terrainCache = new Map();
function terrainCanvas(season) {
  const key = season + ':' + (sim.worldSeed ?? sim.seed ?? 0);
  if (terrainCache.has(key)) return terrainCache.get(key);
  const S = 640;
  const cv = document.createElement('canvas'); cv.width = S; cv.height = S;
  const g = cv.getContext('2d');
  const img = g.createImageData(S, S);
  const palette = TERRAIN_COLORS[season];
  for (let py = 0; py < S; py++) {
    for (let px = 0; px < S; px++) {
      const x = px / S * WORLD_W, y = py / S * WORLD_H;
      const t = sim.terrainAt(x, y);
      const base = palette[t.type] || palette.plaine;
      const shade = 0.86 + t.elevation * 0.34 + (hash(px, py) - 0.5) * 0.07;
      const i = (py * S + px) * 4;
      img.data[i] = Math.min(255, base[0] * shade);
      img.data[i + 1] = Math.min(255, base[1] * shade);
      img.data[i + 2] = Math.min(255, base[2] * shade);
      img.data[i + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  // grain et détails : herbes, cailloux, écume des rives
  for (let i = 0; i < 2600; i++) {
    const x = hash(i, 3) * WORLD_W, y = hash(i, 11) * WORLD_H;
    const t = sim.terrainAt(x, y).type;
    const px = x / WORLD_W * S, py = y / WORLD_H * S;
    if (t === 'plaine' || t === 'foret') {
      g.strokeStyle = season === 'Hiver' ? 'rgba(255,255,255,.5)' : 'rgba(30,60,28,.45)';
      g.lineWidth = 1.4;
      g.beginPath(); g.moveTo(px, py); g.lineTo(px + 2, py - 4); g.stroke();
    } else if (t === 'plage') {
      g.fillStyle = 'rgba(255,255,255,.55)';
      g.fillRect(px, py, 2.4, 1.6);
    } else if (t === 'roche' || t === 'montagne' || t === 'colline') {
      g.fillStyle = 'rgba(0,0,0,.18)';
      g.fillRect(px, py, 3, 2);
    }
  }
  terrainCache.set(key, cv);
  if (terrainCache.size > 5) terrainCache.delete(terrainCache.keys().next().value);
  return cv;
}

// --- décor : forêts, rochers, buissons, dégagés quand on construit ---
let decor = null, decorSeed = null, decorClearedVersion = -1;
function buildDecor() {
  const seed = sim.worldSeed ?? sim.seed ?? 0;
  if (decor && decorSeed === seed) return decor;
  decorSeed = seed;
  decor = [];
  let guard = 0;
  const place = (kind, count, accept) => {
    let placed = 0;
    while (placed < count && guard++ < count * 40) {
      const x = hash(guard, kind.length * 7 + placed) * WORLD_W;
      const y = hash(guard, kind.length * 13 + placed) * WORLD_H;
      const t = sim.terrainAt(x, y).type;
      if (!accept(t, x, y)) continue;
      if (Math.hypot(x - WORLD_CENTER.x, y - WORLD_CENTER.y) < 0.17) continue; // clairière fondatrice
      decor.push({ kind, x, y, s: 0.7 + hash(guard, 5) * 0.75, cleared: false });
      placed++;
    }
  };
  place('arbre', 760, (t, x, y) => t === 'foret' || (t === 'plaine' && hash(x * 91, y * 57) > 0.72));
  place('pin', 320, t => t === 'foret' || t === 'colline');
  place('saule', 130, (t, x, y) => t === 'plage' || (t === 'plaine' && Math.abs(y - riverY(x, seed)) < 0.16));
  place('rocher', 300, t => t === 'colline' || t === 'roche' || t === 'montagne' || t === 'plaine');
  place('buisson', 380, t => t === 'plaine' || t === 'foret' || t === 'colline');
  decorClearedVersion = -1;
  return decor;
}
function refreshDecorCleared() {
  const version = sim._buildingVersion || 0;
  if (decorClearedVersion === version) return;
  decorClearedVersion = version;
  for (const d of buildDecor()) {
    d.cleared = sim.buildingsNear(d.x, d.y, 0.1).some(b => {
      const f = footprintOf(b.type);
      return Math.abs(d.x - b.x) < f.w / 2 + 0.025 && Math.abs(d.y - b.y) < f.h / 2 + 0.025;
    }) || WONDERS.some(w => Math.abs(d.x - w.x) < 0.11 && Math.abs(d.y - w.y) < 0.1);
  }
}

// --- routes : cache régénéré quand la ville change (throttlé) ---
let roadsCanvas = null, roadsVersion = -1, roadsAt = 0;
function roadsLayer(t) {
  const version = sim._buildingVersion || 0;
  if (roadsCanvas && roadsVersion === version) return roadsCanvas;
  if (roadsCanvas && t - roadsAt < 900) return roadsCanvas;
  roadsAt = t; roadsVersion = version;
  const S = 900;
  if (!roadsCanvas) { roadsCanvas = document.createElement('canvas'); roadsCanvas.width = S; roadsCanvas.height = S; }
  const g = roadsCanvas.getContext('2d');
  g.clearRect(0, 0, S, S);
  const px = x => x / WORLD_W * S, py = y => y / WORLD_H * S;
  g.lineCap = 'round';
  // chemins de terre du cœur vers chaque bâtiment, plus un anneau central
  for (const b of sim.buildings) {
    g.strokeStyle = 'rgba(150,118,78,.20)';
    g.lineWidth = BUILDINGS[b.type].housing ? 2.4 : 3.4;
    g.beginPath();
    g.moveTo(px(WORLD_CENTER.x), py(WORLD_CENTER.y));
    g.quadraticCurveTo(px((b.x + WORLD_CENTER.x) / 2), py(b.y), px(b.x), py(b.y));
    g.stroke();
  }
  if (sim.buildings.length > 14) {
    g.strokeStyle = 'rgba(150,118,78,.4)'; g.lineWidth = 6;
    g.beginPath(); g.ellipse(px(WORLD_CENTER.x), py(WORLD_CENTER.y), S * 0.11, S * 0.1, 0, 0, 7); g.stroke();
  }
  // pistes vers les peuples voisins
  g.strokeStyle = 'rgba(150,118,78,.26)'; g.lineWidth = 4; g.setLineDash([9, 8]);
  for (const n of sim.neighbors) {
    if (n.x === undefined) continue;
    g.beginPath();
    g.moveTo(px(WORLD_CENTER.x), py(WORLD_CENTER.y));
    g.quadraticCurveTo(px((n.x + WORLD_CENTER.x) / 2), py(n.y), px(n.x), py(n.y));
    g.stroke();
  }
  g.setLineDash([]);
  return roadsCanvas;
}

// --- cache de sprites hors écran ---
const spriteCache = new Map();
function spriteFor(kind, id, variant, season) {
  const key = `${kind}:${id}:${variant}:${season}`;
  if (!spriteCache.has(key)) {
    const cv = document.createElement('canvas');
    cv.width = SPRITE_W; cv.height = SPRITE_H;
    const g = cv.getContext('2d');
    if (kind === 'batiment') drawBuildingSprite(g, id, variant, season);
    else drawWonderSprite(g, id, season);
    spriteCache.set(key, cv);
    if (spriteCache.size > 220) spriteCache.delete(spriteCache.keys().next().value);
  }
  return spriteCache.get(key);
}
function blitSprite(img, x, y, worldW) {
  const u = unit();
  const w = worldW * u, h = w * SPRITE_H / SPRITE_W;
  const p = worldToScreen(x, y);
  ctx.drawImage(img, p.x - w / 2, p.y - h * SPRITE_GROUND / SPRITE_H, w, h);
  return p;
}
const SPRITE_SCALE = { hutte: 2.35, ferme: 1.85, aqueduc: 1.75, marche: 1.95, spatioport: 1.95, carriere: 1.9, universite: 2.0, usine: 2.0 };
const SMOKE_TYPES = new Set(['hutte', 'maison', 'bucheron', 'atelier', 'usine']);
function drawSmoke(b, t) {
  const p = worldToScreen(b.x, b.y);
  const u = unit();
  const topY = p.y - footprintOf(b.type).h * u * 2.1;
  for (let i = 0; i < 3; i++) {
    const phase = ((t / 2400) + i / 3 + (b.x * 7 + b.y * 3) % 1) % 1;
    const r = (3 + phase * 9) * Math.max(0.6, u / 700);
    ctx.fillStyle = `rgba(226,230,226,${0.34 * (1 - phase)})`;
    ctx.beginPath();
    ctx.arc(p.x + footprintOf(b.type).w * u * 0.55 + Math.sin(phase * 5 + b.x * 20) * 5, topY - phase * 34, r, 0, 7);
    ctx.fill();
  }
}

const perf = { frames: 0, ms: 0, fps: 0, frameMs: 0, last: 0 };
window.__genesePerf = perf;
window.__geneseSim = () => sim;

function drawMap(t) {
  if (!W) resize();
  const frameStart = performance.now();
  const season = sim.season();
  const u = unit();
  const bounds = viewBounds();
  const inView = (x, y, m = 0.1) => x > bounds.x0 - m && x < bounds.x1 + m && y > bounds.y0 - m && y < bounds.y1 + m;
  ctx.fillStyle = '#16241a';
  ctx.fillRect(0, 0, W, H);
  // terrain (cache saisonnier) + routes (cache ville)
  const tl = worldToScreen(0, 0), br = worldToScreen(WORLD_W, WORLD_H);
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(terrainCanvas(season), tl.x, tl.y, br.x - tl.x, br.y - tl.y);
  ctx.drawImage(roadsLayer(t), tl.x, tl.y, br.x - tl.x, br.y - tl.y);
  // reflets animés sur l'eau
  ctx.fillStyle = 'rgba(220,242,255,.5)';
  for (let i = 0; i < 42; i++) {
    const x = hash(i, 41) * WORLD_W;
    const y = riverY(x, sim.worldSeed ?? 0) + Math.sin(t / 700 + i) * 0.012;
    if (!inView(x, y)) continue;
    const p = worldToScreen(x, y);
    ctx.fillRect(p.x, p.y, 7 + hash(i, 3) * 9, 1.8);
  }
  refreshDecorCleared();
  // entités triées par profondeur (y croissant), culling hors viewport
  const entities = [];
  for (const d of buildDecor()) {
    if (!d.cleared && inView(d.x, d.y)) entities.push({ y: d.y, kind: 'decor', d });
  }
  for (const b of sim.buildings) if (inView(b.x, b.y, 0.16)) entities.push({ y: b.y, kind: 'batiment', b });
  for (const w of WONDERS) if (inView(w.x, w.y, 0.2)) entities.push({ y: w.y, kind: 'merveille', w });
  for (const n of sim.neighbors) {
    if (n.x !== undefined && inView(n.x, n.y, 0.2)) entities.push({ y: n.y, kind: 'voisin', n });
  }
  const maxAgents = cam.zoom < 0.7 ? 260 : 750;
  let agentCount = 0;
  for (const a of sim.agents) {
    if (agentCount >= maxAgents) break;
    if (inView(a.x, a.y, 0.04)) { entities.push({ y: a.y + 0.004, kind: 'habitant', a }); agentCount++; }
  }
  entities.sort((p, q) => p.y - q.y);
  const phase = (sim.day + (t % 2000) / 2000) % 1;
  const night = Math.max(0, Math.sin((phase - 0.25) * Math.PI * 2)) * 0.34;
  let smokeDrawn = 0;
  for (const e of entities) {
    if (e.kind === 'decor') {
      const p = worldToScreen(e.d.x, e.d.y);
      const s = e.d.s * u / 1400;
      if (e.d.kind === 'rocher') drawRockShape(ctx, p.x, p.y, s, season);
      else if (e.d.kind === 'buisson') drawBushShape(ctx, p.x, p.y, s, season);
      else drawTreeShape(ctx, p.x, p.y, s, e.d.kind === 'arbre' ? 'feuillu' : e.d.kind, season);
    } else if (e.kind === 'batiment') {
      const b = e.b;
      const img = spriteFor('batiment', b.type, b.variant || 0, season);
      blitSprite(img, b.x, b.y, footprintOf(b.type).w * (SPRITE_SCALE[b.type] || 2.15));
      if (SMOKE_TYPES.has(b.type) && smokeDrawn < 110 && cam.zoom > 0.55) { drawSmoke(b, t); smokeDrawn++; }
      if (night > 0.12 && cam.zoom > 0.6) {
        const p = worldToScreen(b.x, b.y);
        ctx.fillStyle = `rgba(255,205,90,${night * 0.5})`;
        ctx.beginPath(); ctx.arc(p.x, p.y - footprintOf(b.type).h * u * 0.9, Math.max(3, u * 0.016), 0, 7); ctx.fill();
      }
    } else if (e.kind === 'merveille') {
      const w = e.w, st = sim.wonders[w.id];
      const p = worldToScreen(w.x, w.y);
      if (!st) {
        // site réservé : emprise pointillée dorée, discrète de loin
        const fw = WONDER_FOOTPRINT.w * u, fh = WONDER_FOOTPRINT.h * u;
        ctx.strokeStyle = 'rgba(233,185,73,.30)'; ctx.lineWidth = 1.8; ctx.setLineDash([7, 6]);
        ctx.strokeRect(p.x - fw / 2, p.y - fh / 2, fw, fh);
        ctx.setLineDash([]);
        if (cam.zoom > 1.3) {
          ctx.fillStyle = 'rgba(9,13,8,.72)';
          const label = `✦ ${w.name}`;
          ctx.font = '700 11.5px sans-serif'; ctx.textAlign = 'center';
          const tw = ctx.measureText(label).width + 14;
          ctx.beginPath(); ctx.roundRect(p.x - tw / 2, p.y - fh / 2 - 24, tw, 18, 9); ctx.fill();
          ctx.fillStyle = '#e9b949'; ctx.fillText(label, p.x, p.y - fh / 2 - 11);
        }
      } else if (!st.built) {
        blitSprite(spriteFor('merveille', w.id, 0, season), w.x, w.y, WONDER_FOOTPRINT.w * 2.4);
        ctx.fillStyle = 'rgba(20,26,18,.45)';
        const fw = WONDER_FOOTPRINT.w * u * 2.2;
        ctx.fillRect(p.x - fw / 2, p.y - fw * 0.92, fw, fw * 0.92 * (1 - st.progress));
        // échafaudages
        ctx.strokeStyle = 'rgba(150,118,78,.9)'; ctx.lineWidth = 2.4;
        for (const dx of [-0.62, 0.62]) {
          ctx.beginPath(); ctx.moveTo(p.x + dx * fw * 0.5, p.y); ctx.lineTo(p.x + dx * fw * 0.5, p.y - fw * 0.85); ctx.stroke();
        }
        ctx.fillStyle = '#e9b949'; ctx.font = '800 13px sans-serif'; ctx.textAlign = 'center';
        ctx.fillText(`🏗️ ${Math.round(st.progress * 100)} %`, p.x, p.y + 20);
      } else {
        const glow = 0.5 + Math.sin(t / 700) * 0.2;
        ctx.fillStyle = `rgba(233,185,73,${glow * 0.16})`;
        ctx.beginPath(); ctx.arc(p.x, p.y - WONDER_FOOTPRINT.h * u, WONDER_FOOTPRINT.w * u * 1.15, 0, 7); ctx.fill();
        blitSprite(spriteFor('merveille', w.id, 0, season), w.x, w.y, WONDER_FOOTPRINT.w * 2.4);
      }
    } else if (e.kind === 'voisin') {
      const n = e.n;
      const houses = Math.max(3, Math.min(9, Math.round(Math.sqrt(n.pop) / 2)));
      for (let i = 0; i < houses; i++) {
        const hx = n.x + Math.cos(i * 2.4) * 0.055 * (1 + (i % 3) * 0.4);
        const hy = n.y + Math.sin(i * 2.4) * 0.045 * (1 + (i % 3) * 0.4);
        blitSprite(spriteFor('batiment', i % 3 === 0 ? 'maison' : 'hutte', i % 3, season), hx, hy, 0.085);
      }
      if (cam.zoom < 1.5) {
        const p = worldToScreen(n.x, n.y);
        ctx.font = '700 12px sans-serif'; ctx.textAlign = 'center';
        const label = `${n.name} · ${fmt(n.pop)}`;
        const tw = ctx.measureText(label).width + 16;
        ctx.fillStyle = 'rgba(9,13,8,.68)';
        ctx.beginPath(); ctx.roundRect(p.x - tw / 2, p.y - 58, tw, 20, 10); ctx.fill();
        ctx.fillStyle = 'rgba(242,239,227,.95)';
        ctx.fillText(label, p.x, p.y - 44);
      }
    } else if (e.kind === 'habitant') {
      const p = worldToScreen(e.a.x, e.a.y);
      drawAgent(ctx, p.x, p.y, Math.max(0.55, u / 640), e.a, t, night);
    }
  }
  // nuit, météo saisonnière
  if (night > 0.02) { ctx.fillStyle = `rgba(10,14,40,${night})`; ctx.fillRect(0, 0, W, H); }
  if (season === 'Hiver' || sim.drought > 0) {
    ctx.fillStyle = season === 'Hiver' ? 'rgba(255,255,255,.8)' : 'rgba(233,185,73,.35)';
    for (let i = 0; i < 70; i++) {
      const x = (hash(i, 31) * W + t / (season === 'Hiver' ? 22 : 60) * (i % 5 + 1)) % W;
      const y = (hash(i, 47) * H + t / 14 * (i % 3 + 1)) % H;
      ctx.fillRect(x, y, 2, 2);
    }
  }
  // noms de quartiers
  if (sim.pop >= 250 && cam.zoom > 0.6) {
    ctx.font = '700 12px sans-serif'; ctx.textAlign = 'center';
    for (const d of sim.districtStats()) {
      if (d.buildings < 4 || !inView(d.cx, d.cy)) continue;
      const p = worldToScreen(d.cx, d.cy);
      ctx.fillStyle = 'rgba(8,11,7,.55)';
      const w = ctx.measureText(d.name).width + 14;
      ctx.beginPath(); ctx.roundRect(p.x - w / 2, p.y - 40, w, 19, 9); ctx.fill();
      ctx.fillStyle = 'rgba(242,239,227,.92)';
      ctx.fillText(d.name, p.x, p.y - 26);
    }
  }
  drawJuice();
  // fantôme de placement : emprise réelle, vert/rouge, raison du refus
  if (placing && pointerPos) {
    const check = sim.placementCheck(placing, pointerPos.x, pointerPos.y);
    const afford = sim.canBuild(placing);
    const ok = check.ok && afford;
    const f = footprintOf(placing);
    const p = worldToScreen(pointerPos.x, pointerPos.y);
    const fw = f.w * u, fh = f.h * u;
    ctx.fillStyle = ok ? 'rgba(191,234,60,.22)' : 'rgba(255,138,112,.24)';
    ctx.fillRect(p.x - fw / 2, p.y - fh / 2, fw, fh);
    ctx.save();
    ctx.globalAlpha = 0.88;
    blitSprite(spriteFor('batiment', placing, 0, season), pointerPos.x, pointerPos.y, f.w * (SPRITE_SCALE[placing] || 2.15));
    ctx.restore();
    ctx.strokeStyle = ok ? '#bfea3c' : '#ff8a70';
    ctx.lineWidth = 2.6;
    ctx.setLineDash(ok ? [] : [7, 5]);
    ctx.strokeRect(p.x - fw / 2, p.y - fh / 2, fw, fh);
    ctx.setLineDash([]);
    const label = ok ? `✓ ${BUILDINGS[placing].name}` : `✕ ${afford ? check.reason : 'Ressources insuffisantes'}`;
    ctx.font = '700 13px sans-serif'; ctx.textAlign = 'center';
    const tw = Math.min(W - 24, ctx.measureText(label).width + 20);
    const ly = Math.max(30, p.y - fh / 2 - 42);
    const lx = Math.max(tw / 2 + 8, Math.min(W - tw / 2 - 8, p.x));
    ctx.fillStyle = 'rgba(9,13,8,.88)';
    ctx.beginPath(); ctx.roundRect(lx - tw / 2, ly - 15, tw, 24, 12); ctx.fill();
    ctx.fillStyle = ok ? '#bfea3c' : '#ffb9a8';
    ctx.fillText(label, lx, ly + 2, tw - 12);
    const placingEl = $('#placingText');
    if (placingEl) {
      const txt = ok
        ? `${BUILDINGS[placing].name} : touche la carte pour bâtir ici`
        : `${BUILDINGS[placing].name} : ${afford ? check.reason : 'ressources insuffisantes'}`;
      if (placingEl.textContent !== txt) placingEl.textContent = txt;
    }
  }
  drawMinimap(t);
  // mesure de performance réelle (moyenne glissante)
  const dt = performance.now() - frameStart;
  perf.frames++; perf.ms += dt;
  if (t - perf.last > 500) {
    perf.frameMs = perf.ms / Math.max(1, perf.frames);
    perf.fps = Math.round(1000 / Math.max(1, perf.frameMs));
    perf.frames = 0; perf.ms = 0; perf.last = t;
  }
}

// --- mini-carte : tout le monde, la ville, les voisins, le viseur ---
let minimapAt = 0;
function drawMinimap(t) {
  const cv = $('#minimap');
  if (!cv || t - minimapAt < 160) return;
  minimapAt = t;
  const g = cv.getContext('2d');
  const S = cv.width;
  g.drawImage(terrainCanvas(sim.season()), 0, 0, S, S);
  const px = x => x / WORLD_W * S, py = y => y / WORLD_H * S;
  g.fillStyle = 'rgba(242,239,227,.9)';
  for (const b of sim.buildings) g.fillRect(px(b.x) - 1, py(b.y) - 1, 2.4, 2.4);
  g.fillStyle = '#e9b949';
  for (const w of WONDERS) { g.beginPath(); g.arc(px(w.x), py(w.y), 3, 0, 7); g.fill(); }
  g.fillStyle = '#7fc8e8';
  for (const n of sim.neighbors) {
    if (n.x === undefined) continue;
    g.beginPath(); g.arc(px(n.x), py(n.y), 3.4, 0, 7); g.fill();
  }
  const b = viewBounds(0);
  g.strokeStyle = '#bfea3c'; g.lineWidth = 2;
  g.strokeRect(px(Math.max(0, b.x0)), py(Math.max(0, b.y0)),
    px(Math.min(WORLD_W, b.x1)) - px(Math.max(0, b.x0)),
    py(Math.min(WORLD_H, b.y1)) - py(Math.max(0, b.y0)));
}


function thoughtsOf(a) {
  const t = [];
  if (a.hunger < 35) t.push('a faim');
  else if (a.hunger > 80) t.push('bien nourri' + (a.sex === 'f' ? 'e' : ''));
  if (a.energy < 35) t.push('épuisé' + (a.sex === 'f' ? 'e' : '') + ' par les journées');
  if (sim.famine) t.push('inquiet' + (a.sex === 'f' ? 'ète' : '') + ' pour les réserves');
  if (a.faith) t.push('trouve du sens dans ' + a.faith);
  else if (a.meaning < 35) t.push('cherche un sens à tout ça');
  if (a.partner) t.push('heureux' + (a.sex === 'f' ? 'se' : '') + ' en ménage');
  if (a.children >= 3) t.push('fier' + (a.sex === 'f' ? 'ère' : '') + ' de ses enfants');
  if (a.job === 'cueilleur' && a.age >= 16) t.push('rêve d’un vrai métier');
  if (sim.laws.taxes >= 32) t.push('trouve les taxes étouffantes');
  if (a.trait === 'rebelle' && sim.unrest > 35) t.push('parle de révolte à voix basse');
  if (!t.length) t.push(a.mood > 70 ? 'la vie est douce ici' : 'une journée comme les autres');
  return t.slice(0, 3);
}
canvas.addEventListener('click', e => {
  if (placing || dragged) { dragged = false; return; }
  const r = canvas.getBoundingClientRect();
  const { x, y } = screenToWorld(e.clientX - r.left, e.clientY - r.top);
  const box = $('#inspector');
  // habitant le plus proche d'abord, sinon bâtiment
  let bestA = null, bestD = 30 / unit();
  for (const a of sim.agents.slice(0, 700)) {
    const d = Math.hypot(a.x - x, a.y - y);
    if (d < bestD) { bestD = d; bestA = a; }
  }
  if (bestA) {
    const a = bestA;
    const rep = sim.eventState.memory.reputations[a.id];
    const partner = sim.agents.find(p => p.id === a.partner);
    box.innerHTML = `<button class="close" onclick="document.querySelector('#inspector').hidden=true">✕</button>
      <h4>${a.sex === 'f' ? '♀' : '♂'} ${esc(a.name)}</h4>
      <p>${JOB_NAMES[a.job]} · ${Math.floor(a.age)} ans · trait ${a.trait}${a.faith ? ' · ✦ ' + esc(a.faith) : ''}</p>
      <p class="muted">Moral ${Math.round(a.mood)}% · santé ${Math.round(a.health)}% · éducation ${a.education.toFixed(1)}/10 · richesse ${Math.round(a.wealth)}</p>
      ${partner ? `<p class="muted">Conjoint${a.sex === 'f' ? 'e' : ''} de ${esc(partner.name)}${a.children ? ` · ${a.children} enfant${a.children > 1 ? 's' : ''}` : ''}</p>` : ''}
      ${rep && rep.label ? `<p>⭐ Réputation : ${esc(rep.label)}</p>` : ''}
      ${a.sick > 0 ? '<p>🤒 Malade en ce moment</p>' : ''}
      <p class="muted">💭 ${thoughtsOf(a).join(' · ')}</p>`;
    box.hidden = false;
    burst(a.x, a.y, '#7fc8e8', 8);
    return;
  }
  const bestB = sim.buildingAt(x, y);
  if (bestB) {
    const def = BUILDINGS[bestB.type];
    const workers = def.job ? sim.agents.filter(a => a.job === def.job).length : 0;
    box.innerHTML = `<button class="close" onclick="document.querySelector('#inspector').hidden=true">✕</button>
      <h4>${def.icon} ${def.name}</h4>
      <p>${esc(def.desc)}</p>
      <p class="muted">${def.housing ? def.housing + ' places de logement · ' : ''}${def.jobs ? workers + ' ' + (JOB_NAMES[def.job] || '').toLowerCase() + 's au travail dans la cité' : ''}</p>`;
    box.hidden = false;
  } else box.hidden = true;
});
const activePointers = new Map();
let dragStart = null, pinchStart = null, dragged = false;
canvas.addEventListener('pointerdown', e => {
  activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (activePointers.size === 2) {
    const [p1, p2] = [...activePointers.values()];
    pinchStart = { d: Math.hypot(p1.x - p2.x, p1.y - p2.y), zoom: cam.zoom };
  } else if (!placing) {
    dragStart = { x: e.clientX, y: e.clientY, camX: cam.x, camY: cam.y };
    dragged = false;
  }
});
canvas.addEventListener('pointermove', e => {
  const r = canvas.getBoundingClientRect();
  pointerPos = screenToWorld(e.clientX - r.left, e.clientY - r.top);
  if (activePointers.has(e.pointerId)) activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (pinchStart && activePointers.size === 2) {
    const [p1, p2] = [...activePointers.values()];
    const d = Math.hypot(p1.x - p2.x, p1.y - p2.y);
    cam.zoom = pinchStart.zoom * d / Math.max(1, pinchStart.d); clampCam();
  } else if (dragStart && !placing) {
    const dx = e.clientX - dragStart.x, dy = e.clientY - dragStart.y;
    if (Math.hypot(dx, dy) > 7) dragged = true;
    cam.x = dragStart.camX - dx / unit();
    cam.y = dragStart.camY - dy / unit();
    clampCam();
  }
});
const endPointer = e => {
  activePointers.delete(e.pointerId);
  if (activePointers.size < 2) pinchStart = null;
  if (activePointers.size === 0) dragStart = null;
};
canvas.addEventListener('pointerup', endPointer);
canvas.addEventListener('pointercancel', endPointer);
canvas.addEventListener('wheel', e => {
  e.preventDefault();
  const r = canvas.getBoundingClientRect();
  const before = screenToWorld(e.clientX - r.left, e.clientY - r.top);
  cam.zoom *= e.deltaY < 0 ? 1.13 : 0.88;
  clampCam();
  const after = screenToWorld(e.clientX - r.left, e.clientY - r.top);
  cam.x += before.x - after.x; cam.y += before.y - after.y;
  clampCam();
}, { passive: false });
canvas.addEventListener('dblclick', () => homeCam());
canvas.addEventListener('pointerdown', e => {
  if (!placing) return;
  const r = canvas.getBoundingClientRect();
  const { x, y } = screenToWorld(e.clientX - r.left, e.clientY - r.top);
  pointerPos = { x, y };
  const check = sim.placementCheck(placing, x, y);
  if (!check.ok) { toast('✕ ' + check.reason); sfx.error(); return; }
  if (!sim.canBuild(placing)) { toast('Ressources insuffisantes.'); sfx.error(); return; }
  if (sim.build(placing, x, y)) {
    toast(`${BUILDINGS[placing].name} construit !`);
    sfx.build();
    burst(x, y);
    floater(x, y - 0.03, `+ ${BUILDINGS[placing].name}`);
    if (!sim.canBuild(placing)) placing = null;
    renderPanel(); save();
  }
  $('#placing').hidden = !placing;
});
$('#cancelPlace').onclick = () => { placing = null; $('#placing').hidden = true; };
$('#zoomIn').onclick = () => { cam.zoom *= 1.3; clampCam(); };
$('#zoomOut').onclick = () => { cam.zoom /= 1.3; clampCam(); };
$('#zoomHome').onclick = () => homeCam();
const minimapEl = $('#minimap');
const minimapGo = e => {
  const r = minimapEl.getBoundingClientRect();
  cam.x = (e.clientX - r.left) / r.width * WORLD_W;
  cam.y = (e.clientY - r.top) / r.height * WORLD_H;
  clampCam();
};
minimapEl.addEventListener('pointerdown', e => { minimapEl.setPointerCapture(e.pointerId); minimapGo(e); });
minimapEl.addEventListener('pointermove', e => { if (e.buttons) minimapGo(e); });

// ---------- HUD ----------
function toast(msg) {
  const el = $('#toast'); el.textContent = msg; el.hidden = false;
  clearTimeout(toast._t); toast._t = setTimeout(() => el.hidden = true, 3400);
}
function renderHUD() {
  const r = sim.res;
  const arrow = net => net > 0.15 ? ' ▲' : net < -0.15 ? ' ▼' : '';
  const foodNet = (sim._prod?.food || 0) - sim.pop * 0.62;
  const foodDays = sim.pop ? Math.round(r.nourriture / (sim.pop * 0.62)) : 0;
  const items = [
    ['👥', fmt(sim.pop), 'Population'],
    ['🍞', fmt(r.nourriture) + arrow(foodNet), `Nourriture · ${foodDays} jours de réserve · ${foodNet >= 0 ? '+' : ''}${foodNet.toFixed(1)}/jour`],
    ['🪵', fmt(r.bois) + arrow(sim._prod?.wood || 0), 'Bois'],
    ['🪨', fmt(r.pierre) + arrow(sim._prod?.stone || 0), 'Pierre'],
    ['🪙', fmt(r.pieces) + arrow((sim._taxDay || 0) - (sim._expenseDay || 0)), `Trésor · recettes ${(sim._taxDay || 0).toFixed(1)}/j · dépenses ${(sim._expenseDay || 0).toFixed(1)}/j`],
    ['📚', fmt(r.savoir) + arrow(sim._prod?.savoir || 0), 'Savoir'],
    ['✦', fmt(r.foi), 'Foi'],
    ['😊', Math.round(sim.avgMood ?? 60) + '%', 'Moral'],
  ];
  $('#resources').innerHTML = items.map(([ic, v, l]) =>
    `<span class="res ${l === 'Nourriture' && sim.famine ? 'warn' : ''}" title="${l}">${ic} <b>${v}</b></span>`).join('');
  $('#dateLabel').textContent = `An ${sim.year()} · ${sim.season()} · jour ${(sim.day % 90) + 1}`;
  $('#tierLabel').textContent = `${colonyName} · ${sim.tier.name} · ${sim.era()}${sim.regime ? ' · ' + ({republique:'République',monarchie:'Monarchie',theocratie:'Théocratie',commune:'Commune libre'})[sim.regime] : ''}`;
  const next = TIERS[sim.tierIdx + 1];
  if (next) {
    const prev = sim.tier.pop;
    const pct = Math.min(100, (sim.pop - prev) / (next.pop - prev) * 100);
    $('#tierBar').style.width = pct + '%';
    $('#tierText').textContent = `${sim.tier.name} → ${next.name} : ${fmt(sim.pop)} / ${fmt(next.pop)} habitants`;
  } else {
    $('#tierBar').style.width = '100%';
    $('#tierText').textContent = `🌍 Planète unifiée · ${fmt(sim.pop)} habitants`;
  }
}


// ---------- objectifs guidés : toujours une prochaine étape claire ----------
const OBJECTIVES = [
  { id: 'pop10', title: 'Atteindre 10 habitants', hint: 'Du logement et de la nourriture attirent les errants et font grandir les familles.', reward: { pieces: 15 },
    progress: s => [Math.min(s.pop, 10), 10], done: s => s.pop >= 10 },
  { id: 'grenier', title: 'Construire un grenier', hint: 'Les réserves protègent des hivers et des sécheresses.', reward: { nourriture: 60 },
    progress: s => [Math.min(1, s.countB('grenier')), 1], done: s => s.countB('grenier') >= 1 },
  { id: 'agriculture', title: 'Découvrir l’Agriculture', hint: 'Onglet Techno : le savoir vient des habitants curieux, puis des écoles.', reward: { savoir: 10 },
    progress: s => [s.has('agriculture') ? 1 : 0, 1], done: s => s.has('agriculture') },
  { id: 'village', title: 'Devenir un village (25 habitants)', hint: 'Logement, nourriture, moral : les trois piliers de la croissance.', reward: { pieces: 40 },
    progress: s => [Math.min(s.pop, 25), 25], done: s => s.pop >= 25 },
  { id: 'foi', title: 'Donner un sens commun (fonder une foi ou bâtir un temple)', hint: 'Onglet Foi. Une foi partagée soude la communauté ; un prophète peut aussi émerger seul.', reward: { foi: 20 },
    progress: s => [(s.faith || s.countB('temple')) ? 1 : 0, 1], done: s => !!s.faith || s.countB('temple') >= 1 },
  { id: 'monnaie', title: 'Découvrir la Monnaie', hint: 'Sans elle, tes taxes se collectent très mal.', reward: { pieces: 60 },
    progress: s => [s.has('monnaie') ? 1 : 0, 1], done: s => s.has('monnaie') },
  { id: 'bourg', title: 'Devenir un bourg (100 habitants)', hint: 'Pense aux services : marché, atelier, poste de garde.', reward: { pieces: 100 },
    progress: s => [Math.min(s.pop, 100), 100], done: s => s.pop >= 100 },
  { id: 'services', title: 'Bâtir une école et une clinique', hint: 'Éducation et santé transforment une foule en cité. (Technologies requises.)', reward: { savoir: 40 },
    progress: s => [Math.min(1, s.countB('ecole')) + Math.min(1, s.countB('clinique')), 2],
    done: s => s.countB('ecole') >= 1 && s.countB('clinique') >= 1 },
  { id: 'moral', title: 'Moral moyen à 78 % avec 100+ habitants', hint: 'Taxes douces, aide sociale, foi, logement : le bonheur se gouverne.', reward: { pieces: 120 },
    progress: s => [Math.min(78, Math.round(s.avgMood ?? 0)), 78], done: s => s.pop >= 100 && (s.avgMood ?? 0) >= 78 },
  { id: 'ville', title: 'Devenir une ville (400 habitants)', hint: 'Quartiers, institutions, dilemmes plus grands : bienvenue dans la complexité.', reward: { pieces: 250 },
    progress: s => [Math.min(s.pop, 400), 400], done: s => s.pop >= 400 },
  { id: 'cite', title: 'Devenir une cité (1 500 habitants)', hint: 'Immeubles, aqueduc, université, usines : l’échelle change tout.', reward: { pieces: 600 },
    progress: s => [Math.min(s.pop, 1500), 1500], done: s => s.pop >= 1500 },
  { id: 'nation', title: 'Devenir une nation (6 000 habitants)', hint: 'Des provinces, une identité, des frontières.', reward: { pieces: 1500 },
    progress: s => [Math.min(s.pop, 6000), 6000], done: s => s.pop >= 6000 },
  { id: 'planete', title: 'Unifier la planète (25 000 habitants)', hint: 'Le programme spatial couronne une civilisation.', reward: { pieces: 5000 },
    progress: s => [Math.min(s.pop, 25000), 25000], done: s => s.pop >= 25000 },
];
function currentObjective() { return OBJECTIVES.find(o => !objectivesDone.includes(o.id)) || null; }

const HINTS = [
  { id: 'construire', when: s => s.pop >= 7, msg: '🏠 Astuce : onglet Construire, puis touche la carte pour placer un bâtiment. Sans logement, pas de croissance.' },
  { id: 'lois', when: s => s.day > 200, msg: '⚖️ Astuce : l’onglet Lois change vraiment les comportements. Essaie de baisser les taxes et regarde le moral.' },
  { id: 'vitesse', when: s => s.day > 400, msg: '⏩ Astuce : les boutons de vitesse en haut à droite accélèrent le temps. Les dilemmes le suspendent.' },
  { id: 'chronique', when: s => (s.chronicle || []).length >= 4, msg: '📜 Astuce : ton histoire s’écrit dans l’onglet Chronique, année par année.' },
  { id: 'carte', when: s => s.pop >= 40, msg: '🗺️ Astuce : glisse la carte pour te déplacer, molette ou pincement pour zoomer, touche un habitant pour le rencontrer.' },
];
let hintsSeen = [];
try { hintsSeen = JSON.parse(localStorage.getItem('genese_hints') || '[]'); } catch {}
function checkHints() {
  for (const h of HINTS) {
    if (!hintsSeen.includes(h.id) && h.when(sim)) {
      hintsSeen.push(h.id);
      localStorage.setItem('genese_hints', JSON.stringify(hintsSeen));
      toast(h.msg);
      return;
    }
  }
}
function checkObjectives() {
  let o;
  while ((o = currentObjective()) && o.done(sim)) {
    objectivesDone.push(o.id);
    for (const [r, v] of Object.entries(o.reward || {})) sim.res[r] = (sim.res[r] || 0) + v;
    toast(`🎯 Objectif atteint : ${o.title}`); sfx.objective(); burst(1, 0.92, '#e9b949', 26);
    if (tab === 'vue') renderPanel();
  }
}
function objectiveCard() {
  const o = currentObjective();
  if (!o) return '<div class="card">🌍 <b>Tous les objectifs sont atteints.</b> La planète est à toi ; l’histoire continue dans la Chronique.</div>';
  const [cur, max] = o.progress(sim);
  return `<div class="card objective"><div class="obj-kicker">🎯 Prochain objectif · ${objectivesDone.length}/${OBJECTIVES.length}</div>
    <b>${esc(o.title)}</b> <span class="muted">${cur}/${max}</span>
    ${bar(max ? cur / max * 100 : 0)}
    <span class="muted">${esc(o.hint)}</span></div>`;
}

// ---------- conseiller : alertes actionnables, causes et correctifs ----------
function advisorAlerts() {
  const alerts = [];
  const foodDays = sim.pop ? sim.res.nourriture / (sim.pop * 0.62) : 999;
  const foodNet = (sim._prod?.food || 0) - sim.pop * 0.62;
  if (sim.famine) alerts.push(['🚨', 'Famine en cours', 'Construis des fermes, rationne (Lois) ou achète du grain via les dilemmes.', 'construire']);
  else if (foodDays < 14) alerts.push(['⚠️', `Nourriture : ${Math.round(foodDays)} jours de réserve`, foodNet < 0 ? `Production insuffisante (${foodNet.toFixed(1)}/jour). Ajoute des fermes ou des agriculteurs.` : 'L’hiver ou une sécheresse peut tout changer : vise un grenier.', 'construire']);
  if (sim.housing() < sim.pop) alerts.push(['🏠', `Logement saturé (${sim.housing()}/${sim.pop})`, 'Sans toits libres, ni naissances ni migrants. Construis huttes, maisons ou immeubles.', 'construire']);
  else if (sim.housing() - sim.pop < Math.max(3, sim.pop * 0.08) && sim.pop >= 25) alerts.push(['🏠', 'Logement presque plein', 'La croissance va caler bientôt : prévois des logements.', 'construire']);
  if (sim._deficit && sim.pop >= 100) alerts.push(['🪙', 'Trésor vide, services dégradés', `Recettes ${(sim._taxDay || 0).toFixed(1)}/jour contre dépenses ${(sim._expenseDay || 0).toFixed(1)}/jour. Monte les taxes, coupe l’aide ou développe le commerce.`, 'lois']);
  if (sim.unrest >= 45) alerts.push(['🔥', `Agitation à ${Math.round(sim.unrest)} %`, 'Taxes, heures de travail, faim ou oppression : la révolte approche. Allège avant qu’elle ne tranche.', 'lois']);
  const sick = sim.agents.filter(a => a.sick > 0).length;
  if (sim.epidemic > 0) alerts.push(['🦠', `${sim.epidemicName ? sim.epidemicName[0].toUpperCase() + sim.epidemicName.slice(1) : 'Épidémie'} : ${sick} malades`, sim.countB('clinique') ? 'Les cliniques tiennent. L’aqueduc réduirait les contagions.' : 'Aucune clinique : la médecine devient urgente (Techno).', sim.countB('clinique') ? 'vue' : 'techno']);
  if (sim.drought > 0) alerts.push(['☀️', 'Sécheresse en cours', 'Récoltes réduites pour environ deux mois. Surveille les réserves.', 'vue']);
  if (!sim.research && sim.pop >= 20) alerts.push(['🔬', 'Aucune recherche en cours', 'Le savoir s’accumule sans but : choisis une technologie.', 'techno']);
  if (!sim.faith && sim.pop >= 40) alerts.push(['✦', 'Aucune foi commune', 'Le sens partagé soude la communauté. Fonde une foi ou attends un prophète.', 'foi']);
  const cueilleurs = sim.agents.filter(a => a.job === 'cueilleur').length;
  const adults = sim.agents.filter(a => a.age >= 14 && a.age < 70).length;
  if (adults > 30 && cueilleurs / adults > 0.45) alerts.push(['🧺', `${cueilleurs} cueilleurs sans vrai métier`, 'Ils produisent peu. Construis ateliers, marché, carrière, temple… pour les employer.', 'construire']);
  return alerts;
}
function advisorCard() {
  const alerts = advisorAlerts();
  if (!alerts.length) return '<div class="card advisor-ok">🧭 <b>Conseiller :</b> rien d’urgent. La colonie respire ; profites-en pour préparer la prochaine échelle.</div>';
  return `<div class="card"><div class="obj-kicker">🧭 Conseiller</div>${alerts.map(([ic, t, d, tabId]) =>
    `<button class="alert-row" data-goto="${tabId}"><span>${ic}</span><span><b>${esc(t)}</b><br><span class="muted">${esc(d)}</span></span><span class="go">→</span></button>`).join('')}</div>`;
}

// ---------- panneaux ----------
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
function bar(v, warn = false) { return `<div class="bar ${warn ? 'warn' : ''}"><i style="width:${Math.max(0, Math.min(100, v))}%"></i></div>`; }

function renderPanel() {
  const c = $('#tabContent');
  document.querySelectorAll('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === tab));
  if (tab === 'vue') c.innerHTML = viewVue(), drawChart(), bindGoto();
  else if (tab === 'construire') c.innerHTML = viewBuild(), bindBuild();
  else if (tab === 'lois') c.innerHTML = viewLaws(), bindLaws();
  else if (tab === 'foi') c.innerHTML = viewFaith(), bindFaith();
  else if (tab === 'techno') c.innerHTML = viewTech(), bindTech();
  else if (tab === 'peuple') c.innerHTML = viewPeople();
  else if (tab === 'chronique') c.innerHTML = viewChronicle(), bindChronicle();
}
document.querySelectorAll('#tabs button').forEach(b => b.onclick = () => { tab = b.dataset.tab; renderPanel(); });
document.querySelectorAll('.speed button').forEach(b => b.onclick = () => {
  speed = +b.dataset.speed;
  document.querySelectorAll('.speed button').forEach(x => x.classList.toggle('on', x === b));
});


function districtsCard() {
  if (sim.pop < 250) return '';
  const ds = sim.districtStats();
  if (ds.length < 2) return '';
  return `<h3>Quartiers</h3><div class="card">${ds.map(d =>
    `<div class="person"><span><b>${esc(d.name)}</b><br><span class="muted">caractère ${d.character} · ${d.buildings} bâtiments</span></span>
     <span class="meta">${d.housing} logements<br>${d.jobs} emplois</span></div>`).join('')}</div>`;
}
function neighborsCard() {
  const relLabel = r => r >= 50 ? 'alliés' : r >= 20 ? 'amis' : r >= 0 ? 'cordiaux' : r >= -30 ? 'froids' : 'hostiles';
  const rows = sim.neighbors.map((n, i) => {
    const giftCost = Math.round(20 + sim.pop * 0.08);
    const giftReady = sim.day - n.lastGift >= 180 && sim.res.pieces >= giftCost;
    const tradeReady = !n.tradeDeal && sim.has('monnaie') && n.relation >= 5;
    return `<div class="person"><span><b>${esc(n.name)}</b> <span class="muted">· ${n.distance} j de route · ${esc(n.temperament)}</span><br>
      <span class="muted">${fmt(n.pop)} habitants · spécialité : ${esc(n.specialty)}${n.tradeDeal ? ' · accord commercial actif' : ''}</span><br>
      <span class="relbar"><i style="width:${(n.relation + 100) / 2}%"></i></span>
      <span class="muted">relations ${relLabel(n.relation)} (${Math.round(n.relation)})</span></span>
      <span class="meta">
        <button data-gift="${i}" ${giftReady ? '' : 'disabled'} title="Don de ${giftCost} pièces">🎁 ${giftCost}</button>
        ${n.tradeDeal ? '' : `<button data-trade="${i}" ${tradeReady ? '' : 'disabled'} title="${sim.has('monnaie') ? 'Relations ≥ 5 requises' : 'Technologie Monnaie requise'}">🤝 Accord</button>`}
        <button data-buyfood="${i}" title="Acheter 200 nourriture aux prix du moment">🍞 Acheter</button>
        <button data-sellwood="${i}" title="Vendre du bois excédentaire">🪵 Vendre</button>
      </span></div>`;
  }).join('');
  return `<h3>Peuples voisins</h3><div class="card">${rows}
    <p class="muted">Dons et accords adoucissent les relations ; les caravanes et les disputes naissent de cette histoire commune.</p></div>`;
}
function bindGoto() {
  document.querySelectorAll('[data-goto]').forEach(b => b.onclick = () => { tab = b.dataset.goto; renderPanel(); });
  document.querySelectorAll('[data-gift]').forEach(b => b.onclick = () => {
    if (sim.giftToNeighbor(+b.dataset.gift)) { sfx.faith(); toast('🎁 Don envoyé'); renderPanel(); save(); }
  });
  document.querySelectorAll('[data-trade]').forEach(b => b.onclick = () => {
    if (sim.proposeTrade(+b.dataset.trade)) { sfx.objective(); toast('🤝 Accord commercial signé'); renderPanel(); save(); }
  });
  document.querySelectorAll('[data-buyfood]').forEach(b => b.onclick = () => {
    if (sim.tradeResource(+b.dataset.buyfood, 'nourriture', 200)) { sfx.build(); toast('🍞 200 nourriture achetée'); renderHUD(); renderPanel(); save(); }
    else { toast('Trésor insuffisant pour ce commerce'); sfx.error(); }
  });
  document.querySelectorAll('[data-sellwood]').forEach(b => b.onclick = () => {
    if (sim.tradeResource(+b.dataset.sellwood, 'bois', -300)) { sfx.build(); toast('🪵 Bois vendu'); renderHUD(); renderPanel(); save(); }
    else { toast('Pas assez de bois à vendre'); sfx.error(); }
  });
}
function viewVue() {
  const jobs = {};
  for (const a of sim.agents) jobs[a.job] = (jobs[a.job] || 0) + 1;
  const jobRows = Object.entries(jobs).sort((a, b) => b[1] - a[1])
    .map(([j, n]) => `<div class="person"><span>${JOB_NAMES[j] || j}</span><b>${n}</b></div>`).join('');
  const log = sim.log.slice(0, 14).map(l =>
    `<div class="log-item ${l.kind}"><span class="d">An ${Math.floor(l.day / 360) + 1}</span>${esc(l.msg)}</div>`).join('');
  return `
  <h2>${esc(colonyName)} — ${sim.tier.name}</h2>
  <p class="muted">${sim.tier.desc}</p>
  <div class="grid2">
    <div class="card stat"><div class="v">${fmt(sim.pop)}</div><div class="l">habitants</div></div>
    <div class="card stat"><div class="v">${Math.round(sim.avgMood ?? 60)}%</div><div class="l">moral moyen</div></div>
    <div class="card stat"><div class="v">${sim.housing()}</div><div class="l">places de logement</div></div>
    <div class="card stat"><div class="v">${Math.round(sim.unrest)}%</div><div class="l">agitation</div></div>
  </div>
  ${objectiveCard()}${advisorCard()}
  ${sim.drought > 0 ? '<div class="card">☀️ Sécheresse en cours : récoltes réduites.</div>' : ''}
  ${sim.epidemic > 0 ? '<div class="card">🦠 Épidémie en cours : les cliniques aident.</div>' : ''}
  ${districtsCard()}${neighborsCard()}
  <h3>Population et moral</h3>
  <div class="card"><canvas class="chart" id="chart" width="700" height="180"></canvas></div>
  <h3>Métiers</h3><div class="card">${jobRows || '<p class="muted">Aucun habitant.</p>'}</div>
  <h3>Derniers événements</h3><div class="card">${log}<p class="muted">L’histoire complète de ta civilisation, année par année, vit dans l’onglet <b>Chronique</b>.</p></div>
  <h3>Partie</h3>
  <div class="card">
    <button id="saveBtn">💾 Sauvegarder</button>
    <button id="exportBtn">Exporter</button>
    <label class="import-label">Importer<input type="file" id="importFile" accept="application/json" hidden></label>
    <button id="resetBtn">Nouvelle partie</button>
    <p class="muted">Intensité du destin (événements) :
      ${[[0.55, '🌿 Calme'], [1, '⚖️ Équilibré'], [1.7, '🔥 Dramatique']].map(([v, l]) =>
        `<button data-story="${v}" class="${sim.storyteller === v ? 'on' : ''}">${l}</button>`).join(' ')}</p>
    <p class="muted">Sauvegarde automatique locale chaque jour de jeu.</p>
  </div>`;
}
function drawChart() {
  const cv = $('#chart'); if (!cv) return;
  const g = cv.getContext('2d'); const W2 = cv.width, H2 = cv.height;
  g.clearRect(0, 0, W2, H2);
  if (history.length < 2) { g.fillStyle = '#a9b39b'; g.font = '26px sans-serif'; g.fillText('La courbe se dessine avec le temps…', 20, 90); return; }
  const maxPop = Math.max(...history.map(h => h.pop), 10);
  const line = (get, max, color) => {
    g.strokeStyle = color; g.lineWidth = 3; g.beginPath();
    history.forEach((h, i) => {
      const x = i / (history.length - 1) * (W2 - 20) + 10, y = H2 - 14 - get(h) / max * (H2 - 34);
      i ? g.lineTo(x, y) : g.moveTo(x, y);
    });
    g.stroke();
  };
  line(h => h.pop, maxPop, '#bfea3c');
  line(h => h.mood, 100, '#7fc8e8');
  g.fillStyle = '#bfea3c'; g.font = '22px sans-serif'; g.fillText('population', 16, 28);
  g.fillStyle = '#7fc8e8'; g.fillText('moral', 170, 28);
}

function viewBuild() {
  const cards = Object.entries(BUILDINGS).map(([id, b]) => {
    const locked = b.tech && !sim.has(b.tech);
    const afford = sim.canBuild(id);
    const cost = Object.entries(b.cost).map(([r, c]) => `${c} ${r}`).join(' · ');
    const count = sim.buildings.filter(x => x.type === id).length;
    return `<button class="build" data-build="${id}" ${locked || !afford ? 'disabled' : ''}>
      <span class="ic">${b.icon}</span><span class="nm">${b.name}${count ? ` ×${count}` : ''}</span>
      <span class="ds">${locked ? '🔒 Requiert : ' + TECHS.find(t => t.id === b.tech).name : b.desc}</span>
      <span class="cost">${cost}</span></button>`;
  }).join('');
  const wonders = WONDERS.map(w => {
    const st = sim.wonders[w.id];
    const locked = !st && !sim.canStartWonder(w.id);
    const why = sim.pop < w.pop ? `Population ${w.pop} requise`
      : w.tech && !sim.has(w.tech) ? 'Requiert : ' + TECHS.find(t => t.id === w.tech).name
      : w.needsFaith && !sim.faith ? 'Requiert une foi fondée' : '';
    const cost = Object.entries(w.cost).map(([r, c]) => `${c} ${r}`).join(' · ');
    return `<div class="card tech ${st?.built ? 'done' : ''}">
      <div class="st">${w.icon}</div>
      <div style="flex:1"><b>${w.name}</b> ${st?.built ? '✅' : ''}
      <div class="muted">${w.desc}</div>
      ${st && !st.built ? bar(st.progress * 100) + `<span class="muted">Chantier : ${Math.round(st.progress * 100)} % — consomme pierre et bois au fil des jours</span>` : ''}
      ${!st ? `<div class="cost">${cost} · chantier d’environ 2 à 3 ans</div>
        <button data-wonder="${w.id}" ${locked ? 'disabled' : ''} style="margin-top:6px">${locked ? '🔒 ' + why : 'Ouvrir le chantier'}</button>` : ''}
      </div></div>`;
  }).join('');
  return `<h2>Construire</h2>
  <p class="muted">Choisis un bâtiment, puis touche la carte pour le placer. Logement : <b>${sim.housing()}</b> places pour ${fmt(sim.pop)} habitants. Sans logement, pas de croissance.</p>
  <div class="build-grid">${cards}</div>
  <h3>Grands projets — merveilles</h3>${wonders}`;
}
function bindBuild() {
  document.querySelectorAll('[data-wonder]').forEach(b => b.onclick = () => {
    if (sim.startWonder(b.dataset.wonder)) { sfx.tier(); toast('🏗️ Chantier ouvert !'); renderPanel(); save(); }
  });
  document.querySelectorAll('[data-build]').forEach(b => b.onclick = () => {
    placing = b.dataset.build;
    $('#placing').hidden = false;
    toast(`Place ta ${BUILDINGS[placing].name.toLowerCase()} sur la carte`);
  });
}

function slider(id, label, min, max, val, unit, hint) {
  return `<div class="law"><label>${label} <span class="val" id="v-${id}">${val}${unit}</span></label>
    <input type="range" id="law-${id}" min="${min}" max="${max}" value="${val}">
    <div class="hint">${hint}</div></div>`;
}
function toggle(id, label, val, hint) {
  return `<label class="switch"><span><b>${label}</b><br><span class="muted">${hint}</span></span>
    <input type="checkbox" id="law-${id}" ${val ? 'checked' : ''}></label>`;
}

function factionsCard() {
  if (sim.pop < 40) return '';
  const rows = sim.factions().map(f => {
    const mood = f.sat >= 65 ? '😊' : f.sat >= 45 ? '😐' : f.sat >= 30 ? '😠' : '🔥';
    return `<div class="person"><span>${f.icon} <b>${esc(f.name)}</b> <span class="muted">· ${f.members} membres</span><br>
      <span class="muted">Veut : ${esc(f.wants)}</span></span>
      <span class="meta">${mood} ${f.sat}%</span></div>
      ${bar(f.sat, f.sat < 35)}`;
  }).join('');
  return `<h3>Groupes d’intérêt</h3><div class="card">${rows}
    <p class="muted">Chaque camp juge tes lois selon ses intérêts. Un groupe furieux finit par pétitionner, puis par descendre dans la rue.</p></div>`;
}

function regimeCard() {
  const REGIMES = [
    ['republique', '🏛️ République', 'Citoyens égaux : moral durable, institutions stables.'],
    ['monarchie', '👑 Monarchie', 'Autorité centrale : taxes efficaces, rebelles mécontents.'],
    ['theocratie', '✦ Théocratie', 'La foi au pouvoir : fidèles comblés, sceptiques opprimés.'],
    ['commune', '🌻 Commune libre', 'Autogestion : bonheur partagé, trésor plus léger.'],
  ];
  if (sim.regime) {
    const r = REGIMES.find(x => x[0] === sim.regime);
    return `<div class="card"><div class="obj-kicker">📜 Constitution</div><b>${r[1]}</b><br><span class="muted">${r[2]} Choix définitif, gravé dans la Chronique.</span></div>`;
  }
  if (sim.pop < 400) return `<div class="card"><div class="obj-kicker">📜 Constitution</div><span class="muted">À 400 habitants (échelle Ville), ta cité se donnera une constitution : République, Monarchie, Théocratie ou Commune libre. Un choix définitif.</span></div>`;
  return `<div class="card" style="border-color:var(--accent2)"><div class="obj-kicker">📜 Le moment constitutionnel</div>
    <p>Ta ville de ${fmt(sim.pop)} habitants peut se donner une constitution. <b>Choix définitif.</b></p>
    ${REGIMES.map(([id, name, desc]) => `<button class="choice" data-regime="${id}"><b>${name}</b><span>${desc}</span></button>`).join('')}</div>`;
}

function civicCard() {
  if (sim.pop < 40) return '';
  const cost = Math.round(25 + sim.pop * 0.12);
  const ready = id => sim.day - (sim._civic?.[id] ?? -9999) >= 180 && sim.res.pieces >= cost;
  const btn = (id, label, desc) =>
    `<button class="choice" data-civic="${id}" ${ready(id) ? '' : 'disabled'}><b>${label} · ${cost} pièces</b><span>${desc}</span></button>`;
  return `<div class="card"><div class="obj-kicker">🏛️ Actions civiques</div>
    ${btn('fete', '🎉 Grande fête civique', 'Moral +5 pour tous. Recharge : 6 mois.')}
    ${btn('travaux', '🧱 Travaux publics', 'Bois et pierre stockés, moral +2. Recharge : 6 mois.')}
    ${btn('aide', '🤲 Aide exceptionnelle', 'Nourriture et soulagement des plus pauvres. Recharge : 6 mois.')}
  </div>`;
}
function viewLaws() {
  const L = sim.laws;
  return `<h2>Lois et droits</h2>
  <p class="muted">Chaque loi a des effets réels et immédiats sur le comportement des habitants. Trouve l'équilibre entre prospérité et liberté.</p>
  ${regimeCard()}
  ${civicCard()}
  ${factionsCard()}
  ${slider('taxes', '💰 Taux de taxes', 0, 60, L.taxes, ' %', 'Remplit le trésor, mais pèse sur le moral. Au-delà de 35 %, la révolte guette.')}
  ${slider('heuresTravail', '⏰ Heures de travail / jour', 4, 14, L.heuresTravail, ' h', 'Plus d’heures = plus de production, moins d’énergie et de moral.')}
  ${slider('aideSociale', '🤲 Aide sociale', 0, 100, L.aideSociale, ' %', 'Redistribue le trésor en nourriture et en apaisement.')}
  ${slider('immigration', '🧳 Ouverture à l’immigration', 0, 100, L.immigration, ' %', 'Attire des migrants si la colonie a bonne réputation et du logement.')}
  ${slider('environnement', '🌳 Protection de l’environnement', 0, 100, L.environnement, ' %', 'Ralentit les bûcherons, nettoie la pollution des usines.')}
  ${toggle('rationnement', '🍞 Rationnement alimentaire', L.rationnement, 'Consomme moins de nourriture, moral en baisse. Utile en famine.')}
  ${toggle('liberteCulte', '🕊️ Liberté de culte', L.liberteCulte, 'Chacun croit librement. Sans elle, les non-croyants souffrent.')}
  ${toggle('religionEtat', '✦ Religion d’État', L.religionEtat, 'La foi officielle se répand deux fois plus vite.')}
  ${toggle('proprietePrivee', '🏠 Propriété privée', L.proprietePrivee, 'Les habitants accumulent de la richesse personnelle.')}
  ${toggle('ecoleObligatoire', '✎ École obligatoire', L.ecoleObligatoire, 'Les enfants apprennent même sans école, plus lentement.')}
  ${toggle('santeGratuite', '✚ Santé gratuite', L.santeGratuite, 'Guérison plus rapide pour tous.')}
  <div class="card"><b>Prix du marché :</b> indice ${sim.priceIndex.toFixed(2)} ${sim.priceIndex > 1.35 ? '— la rareté fait flamber les prix, les marchands prospèrent, les pauvres souffrent.' : sim.priceIndex < 0.85 ? '— abondance, les prix sont doux.' : '— ni pénurie ni abondance.'}</div>
  <div class="card"><b>Trésor :</b> ${fmt(sim.res.pieces)} pièces · recettes/jour : +${(sim._taxDay || 0).toFixed(1)} · dépenses/jour : −${(sim._expenseDay || 0).toFixed(1)} (entretien, aide, services) · agitation : ${Math.round(sim.unrest)}%
  ${sim._deficit && sim.pop >= 100 ? '<br>⚠️ <b>Trésor vide</b> : les services publics se dégradent, le moral en souffre. Monte les taxes ou coupe des dépenses.' : ''}
  ${!sim.has('monnaie') ? '<br><span class="muted">Sans la technologie Monnaie, la collecte des taxes est très inefficace.</span>' : ''}</div>`;
}
function bindLaws() {
  document.querySelectorAll('[data-civic]').forEach(b => b.onclick = () => {
    if (sim.civicAction(b.dataset.civic)) { sfx.objective(); burst(1, 0.95, '#bfea3c', 22); renderHUD(); renderPanel(); save(); }
  });
  document.querySelectorAll('[data-regime]').forEach(b => b.onclick = () => {
    if (confirm('Ce choix constitutionnel est définitif. Continuer ?') && sim.enactRegime(b.dataset.regime)) {
      sfx.tier(); burst(1, 0.9, '#e9b949', 40); renderHUD(); renderPanel(); save();
    }
  });
  for (const id of ['taxes', 'heuresTravail', 'aideSociale', 'immigration', 'environnement']) {
    const el = $('#law-' + id);
    el.oninput = () => { sim.laws[id] = +el.value; $('#v-' + id).textContent = el.value + (id === 'heuresTravail' ? ' h' : ' %'); };
  }
  for (const id of ['rationnement', 'liberteCulte', 'religionEtat', 'proprietePrivee', 'ecoleObligatoire', 'santeGratuite']) {
    $('#law-' + id).onchange = e => { sim.laws[id] = e.target.checked; save(); };
  }
}

function viewFaith() {
  if (!sim.faith) {
    return `<h2>Fonder une foi</h2>
    <p>La foi donne du sens, de la cohésion et un moral durable. Fonde la tienne maintenant, ou attends qu'un prophète émerge de la foule…</p>
    <div class="card">
      <label><b>Nom de la foi</b><input id="faithName" value="Culte de l’Aube" maxlength="32"></label>
      ${slider('compassion', '💛 Compassion', 0, 100, 70, ' %', 'Bonheur et entraide.')}
      ${slider('rigueur', '📜 Rigueur', 0, 100, 35, ' %', 'Discipline et ordre, moins de liberté.')}
      ${slider('proselytisme', '📣 Prosélytisme', 0, 100, 60, ' %', 'Vitesse de conversion des habitants.')}
      <button id="foundFaith" style="background:var(--accent);color:#141a0c;font-weight:800;border:none;padding:12px 22px;width:100%">✦ Fonder cette foi</button>
    </div>`;
  }
  const d = sim.faith.doctrine;
  const share = Math.round((sim.faithShare || 0) * 100);
  return `<h2>✦ ${esc(sim.faith.name)}</h2>
  <p class="muted">Fondée en l’an ${Math.floor(sim.faith.founded / 360) + 1}. ${share} % des habitants y croient.</p>
  ${bar(share)}
  <div class="grid2">
    <div class="card stat"><div class="v">${Math.round(d.compassion * 100)}%</div><div class="l">compassion</div></div>
    <div class="card stat"><div class="v">${Math.round(d.rigueur * 100)}%</div><div class="l">rigueur</div></div>
    <div class="card stat"><div class="v">${Math.round(d.proselytisme * 100)}%</div><div class="l">prosélytisme</div></div>
    <div class="card stat"><div class="v">${fmt(sim.res.foi)}</div><div class="l">points de foi</div></div>
  </div>
  <p>Construis des <b>temples</b> pour répandre la foi. Une foi partagée soude la communauté et réduit l’agitation ; une religion d’État forcée peut aliéner les sceptiques.</p>
  <div class="card"><button id="festival" ${sim.res.foi < 30 ? 'disabled' : ''}>🎉 Grande fête (30 foi) : moral +8 pour tous</button></div>`;
}
function bindFaith() {
  const f = $('#foundFaith');
  if (f) {
    for (const id of ['compassion', 'rigueur', 'proselytisme']) {
      const el = $('#law-' + id);
      el.oninput = () => $('#v-' + id).textContent = el.value + ' %';
    }
    f.onclick = () => {
      sim.foundFaith($('#faithName').value.trim() || 'Culte de l’Aube', {
        compassion: $('#law-compassion').value / 100,
        rigueur: $('#law-rigueur').value / 100,
        proselytisme: $('#law-proselytisme').value / 100,
      });
      toast('✦ Une foi nouvelle est née');
      renderPanel(); save();
    };
  }
  const fest = $('#festival');
  if (fest) fest.onclick = () => {
    if (sim.res.foi < 30) return;
    sim.res.foi -= 30;
    for (const a of sim.agents) a.mood = Math.min(98, a.mood + 8);
    sim.pushLog('Grande fête de la foi : toute la colonie danse jusqu’à l’aube.', 'joie');
    toast('🎉 Fête réussie !');
    renderPanel();
  };
}

function viewTech() {
  const rows = TECHS.map(t => {
    const done = sim.has(t.id), current = sim.research === t.id;
    const pct = current ? Math.min(100, sim.res.savoir / t.cost * 100) : 0;
    return `<div class="card tech ${done ? 'done' : ''}">
      <div class="st">${done ? '✅' : current ? '🔬' : '🔒'}</div>
      <div style="flex:1"><b>${t.name}</b> <span class="cost">${done ? '' : t.cost + ' savoir'}</span>
      <div class="muted">${t.desc}</div>
      ${current ? bar(pct) + `<span class="muted">${fmt(sim.res.savoir)} / ${t.cost} savoir accumulé</span>` : ''}
      ${!done && !current ? `<button data-tech="${t.id}" style="margin-top:6px">Rechercher</button>` : ''}
      </div></div>`;
  }).join('');
  return `<h2>Technologies</h2>
  <p class="muted">Le savoir vient des enseignants, des savants et de la curiosité collective. Choisis une recherche : elle se complète quand le savoir accumulé atteint son coût.</p>${rows}`;
}
function bindTech() {
  document.querySelectorAll('[data-tech]').forEach(b => b.onclick = () => {
    sim.startResearch(b.dataset.tech); renderPanel();
  });
}


function notablesCard() {
  const reps = sim.eventState.memory.reputations;
  const notables = sim.agents
    .map(a => ({ a, rep: reps[a.id] }))
    .filter(x => x.rep && Math.abs(x.rep.score) >= 1 && x.rep.label)
    .sort((x, y) => Math.abs(y.rep.score) - Math.abs(x.rep.score))
    .slice(0, 6);
  const elders = [...sim.agents].sort((a, b) => b.age - a.age).slice(0, 2);
  if (!notables.length && sim.pop < 40) return '';
  const rows = notables.map(({ a, rep }) =>
    `<div class="person"><span>⭐ <b>${esc(a.name)}</b><br><span class="muted">${esc(rep.label)}</span></span>
     <span class="meta">${JOB_NAMES[a.job]}<br>${Math.floor(a.age)} ans</span></div>`).join('');
  const elderRows = elders.map(a =>
    `<div class="person"><span>🌳 <b>${esc(a.name)}</b><br><span class="muted">mémoire vivante de la communauté</span></span>
     <span class="meta">${Math.floor(a.age)} ans<br>${a.children} enfants</span></div>`).join('');
  return `<h3>Figures de la cité</h3><div class="card">${rows}${elderRows}
    <p class="muted">Leurs noms reviennent dans la Chronique. Touche un habitant sur la carte pour le rencontrer.</p></div>`;
}

function dynastiesCard() {
  if (sim.pop < 60) return '';
  const fams = {};
  for (const a of sim.agents) {
    const name = a.name.split(' ').slice(1).join(' ') || a.name;
    const f = fams[name] ||= { name, n: 0, wealth: 0, oldest: 0, children: 0 };
    f.n++; f.wealth += a.wealth; f.oldest = Math.max(f.oldest, a.age); f.children += a.children;
  }
  const top = Object.values(fams).sort((a, b) => b.n - a.n).slice(0, 5);
  if (!top.length) return '';
  return `<h3>Grandes familles</h3><div class="card">${top.map(f =>
    `<div class="person"><span><b>Famille ${esc(f.name)}</b><br><span class="muted">${f.n} membres · aîné de ${Math.floor(f.oldest)} ans</span></span>
     <span class="meta">fortune ${Math.round(f.wealth)}<br>${f.children} enfants nés</span></div>`).join('')}
    <p class="muted">Les dynasties naissent des mariages et des naissances ; leurs querelles et leurs alliances font la Chronique.</p></div>`;
}
function viewPeople() {
  const sorted = [...sim.agents].sort((a, b) => b.mood - a.mood);
  const show = [...sorted.slice(0, 8), ...sorted.slice(-4)];
  const rows = show.map(a => `<div class="person">
    <span>${a.sex === 'f' ? '♀' : '♂'} <b>${esc(a.name)}</b><br><span class="muted">${JOB_NAMES[a.job]} · ${a.trait}${a.faith ? ' · ✦' : ''}${a.sick > 0 ? ' · 🤒' : ''}</span></span>
    <span class="meta">${Math.floor(a.age)} ans<br>moral ${Math.round(a.mood)}% · santé ${Math.round(a.health)}%</span></div>`).join('');
  const ages = { enfants: 0, adultes: 0, aines: 0 };
  for (const a of sim.agents) ages[a.age < 14 ? 'enfants' : a.age >= 65 ? 'aines' : 'adultes']++;
  return `<h2>Le peuple</h2>
  <div class="grid2">
    <div class="card stat"><div class="v">${ages.enfants}</div><div class="l">enfants</div></div>
    <div class="card stat"><div class="v">${ages.adultes}</div><div class="l">adultes</div></div>
    <div class="card stat"><div class="v">${ages.aines}</div><div class="l">aînés</div></div>
    <div class="card stat"><div class="v">${sim.stats.naissances}</div><div class="l">naissances totales</div></div>
  </div>
${notablesCard()}${dynastiesCard()}
  <h3>Visages de la colonie</h3>
  <div class="card">${rows || '<p class="muted">Personne… la colonie s’est éteinte.</p>'}</div>
  <p class="muted">Morts : ${sim.stats.morts} · migrants accueillis : ${sim.stats.migrants} · révoltes : ${sim.stats.revoltes} · crimes : ${sim.stats.crimes}</p>`;
}


// ---------- chronique ----------
function viewChronicle() {
  const all = sim.chronicle || [];
  const filters = [['tout', 'Tout'], ['major', '★ Marquant'], ['decision', '⚖️ Décisions'], ['foi', '✦ Foi'], ['climat', '🌦️ Climat'], ['peuple', '👥 Peuple'], ['bilan', '📊 Bilans']];
  const items = all.filter(e =>
    chronFilter === 'tout' ? true
    : chronFilter === 'major' ? e.major
    : chronFilter === 'decision' ? e.kind === 'decision'
    : e.category === chronFilter);
  let html = `<h2>Chronique de ${esc(colonyName)}</h2>
  <p class="muted">${all.length} événements racontés depuis la fondation. Ils naissent de tes habitants, de tes lois et de ton histoire — aucune partie ne raconte la même.</p>
  <div class="chron-filters">${filters.map(([id, l]) => `<button data-chron="${id}" class="${chronFilter === id ? 'on' : ''}">${l}</button>`).join('')}</div>`;
  if (!items.length) return html + '<div class="card">Rien à raconter pour l’instant. Laisse le temps passer : les histoires naissent des gens.</div>';
  let lastYear = null;
  for (const e of items.slice(0, 220)) {
    if (e.year !== lastYear) { html += `<div class="chron-year">An ${e.year}</div>`; lastYear = e.year; }
    html += `<div class="chron-item ${e.major ? 'major' : ''} ${e.kind === 'decision' ? 'decision' : ''}">
      <span class="meta">${e.season} · an ${e.year}${e.place ? ' · ' + esc(e.place) : ''}${e.major ? ' · ★' : ''}</span>
      <span class="t">${esc(e.title)}</span><p>${esc(e.text)}</p></div>`;
  }
  return html;
}
function bindChronicle() {
  document.querySelectorAll('[data-chron]').forEach(b => b.onclick = () => { chronFilter = b.dataset.chron; renderPanel(); });
}

// ---------- dilemmes : le temps se suspend, le joueur tranche ----------
function checkDilemma() {
  const pending = sim.pendingEvent;
  const box = $('#dilemma');
  if (!pending) { box.hidden = true; shownDilemmaId = null; return; }
  if (shownDilemmaId === pending.id && !box.hidden) return;
  shownDilemmaId = pending.id; sfx.dilemma();
  $('#dilemmaTitle').textContent = pending.title;
  $('#dilemmaText').textContent = pending.text;
  $('#dilemmaChoices').innerHTML = pending.choices.map(c =>
    `<button class="choice" data-choice="${c.id}"><b>${esc(c.label)}</b><span>${esc(c.hint || '')}</span></button>`).join('');
  box.hidden = false;
  document.querySelectorAll('[data-choice]').forEach(b => b.onclick = () => {
    sim.resolveEvent(b.dataset.choice);
    box.hidden = true; shownDilemmaId = null;
    const last = sim.chronicle[0];
    if (last) toast(`⚖️ ${last.title}`);
    renderHUD(); renderPanel(); save();
  });
}


function checkTradition() {
  const pending = sim.pendingTradition;
  const box = $('#tradition');
  if (!pending) { box.hidden = true; shownTraditionDay = null; return; }
  if (shownTraditionDay === pending.day && !box.hidden) return;
  shownTraditionDay = pending.day;
  $('#traditionTitle').textContent = `Devenir ${pending.tier.toLowerCase()} : que transmettre ?`;
  $('#traditionChoices').innerHTML = pending.choices.map(c =>
    `<button class="choice" data-tradition="${c.id}"><b>${c.icon} ${esc(c.name)}</b><span>${esc(c.desc)}</span></button>`).join('');
  box.hidden = false;
  sfx.faith();
  document.querySelectorAll('[data-tradition]').forEach(b => b.onclick = () => {
    sim.chooseTradition(b.dataset.tradition);
    box.hidden = true; shownTraditionDay = null;
    toast('🌿 Tradition adoptée');
    renderHUD(); renderPanel(); save();
  });
}

// ---------- sauvegarde ----------
const SAVE_KEY = 'genese_save_v1';
function save() {
  try { localStorage.setItem(SAVE_KEY, JSON.stringify({ colonyName, sim: sim.serialize(), history: history.slice(-240), objectivesDone })); } catch {}
}
function load() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return false;
    const d = JSON.parse(raw);
    colonyName = d.colonyName || colonyName;
    sim = Sim.deserialize(d.sim);
    history = d.history || [];
    objectivesDone = d.objectivesDone || [];
    return true;
  } catch { return false; }
}
document.addEventListener('change', e => {
  if (e.target.id === 'importFile' && e.target.files[0]) {
    e.target.files[0].text().then(raw => {
      try {
        const d = JSON.parse(raw);
        colonyName = d.colonyName || colonyName;
        sim = Sim.deserialize(d.sim);
        history = d.history || [];
        objectivesDone = d.objectivesDone || [];
        save(); renderHUD(); renderPanel();
        toast('📂 Partie importée');
      } catch { toast('Fichier de sauvegarde illisible'); sfx.error(); }
    });
  }
});
document.addEventListener('click', e => {
  if (e.target.dataset?.story) {
    sim.storyteller = +e.target.dataset.story;
    toast('Intensité du destin ajustée');
    renderPanel(); save();
  }
  if (e.target.id === 'saveBtn') { save(); toast('💾 Partie sauvegardée'); }
  if (e.target.id === 'exportBtn') {
    const blob = new Blob([localStorage.getItem(SAVE_KEY) || ''], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = 'genese-sauvegarde.json'; a.click();
  }
  if (e.target.id === 'resetBtn' && confirm('Recommencer une nouvelle civilisation ?')) {
    localStorage.removeItem(SAVE_KEY); location.reload();
  }
});

// ---------- boucle ----------
let acc = 0, last = performance.now(), panelTimer = 0;
function loop(t) {
  requestAnimationFrame(loop);
  const dt = Math.min(100, t - last); last = t;
  checkDilemma();
  checkTradition();
  if (sim.victory && !victoryShown && started) {
    victoryShown = true;
    $('#victoryText').textContent = `${colonyName} compte ${fmt(sim.pop)} habitants en l’an ${sim.year()}. ${sim.chronicle.length} événements racontés, ${sim.stats.naissances} naissances, ${sim.stats.revoltes} révoltes, une civilisation.`;
    $('#victory').hidden = false;
    sfx.tier();
    burst(1, 0.85, '#e9b949', 60);
  }
  if (started && speed > 0 && !sim.pendingEvent && !sim.pendingTradition) {
    acc += dt * speed;
    const dayMs = 500; // 1 jour de jeu = 0,5 s à vitesse 1
    let guard = 0;
    while (acc >= dayMs && guard++ < 40) {
      acc -= dayMs;
      sim.tick();
      if (sim.day % 6 === 0) {
        history.push({ day: sim.day, pop: sim.pop, mood: sim.avgMood ?? 60 });
        if (history.length > 400) history.shift();
      }
      if (sim.day % 30 === 0) save();
      const newest = sim.log[0];
      if (newest && newest.day !== lastLogDay && ['tier', 'alerte', 'joie', 'foi', 'tech'].includes(newest.kind)) {
        lastLogDay = newest.day; toast(newest.msg.split(' — ')[0]);
        if (newest.kind === 'tier') { sfx.tier(); burst(1, 0.9, '#e9b949', 42); }
        else if (newest.kind === 'alerte') sfx.alert();
        else if (newest.kind === 'foi') sfx.faith();
      }
    }
    panelTimer += dt;
    if (panelTimer > 900) { panelTimer = 0; checkObjectives(); checkHints(); renderHUD(); if (tab === 'vue' || tab === 'peuple' || tab === 'chronique') renderPanel(); }
  }
  drawMap(t);
}

// ---------- démarrage ----------
const hasSave = !!localStorage.getItem(SAVE_KEY);
$('#intro').hidden = false;
$('#continueBtn').hidden = !hasSave;
$('#startBtn').onclick = () => {
  colonyName = $('#colonyName').value.trim() || 'Aube-Nouvelle';
  localStorage.removeItem(SAVE_KEY);
  sim = new Sim((Math.random() * 1e9) | 0);
  history = []; objectivesDone = [];
  begin();
};
$('#continueBtn').onclick = () => { load(); begin(); };
function begin() {
  started = true;
  $('#intro').hidden = true;
  resize(); renderHUD(); renderPanel();
  toast(`🌱 ${colonyName} est fondée. Bonne chance, bâtisseur.`);
}
$('#victoryContinue').onclick = () => { $('#victory').hidden = true; };
bindSound();
let speedBeforeHidden = null;
document.addEventListener('visibilitychange', () => {
  if (document.hidden && started && speed > 0) { speedBeforeHidden = speed; speed = 0; save(); }
  else if (!document.hidden && speedBeforeHidden !== null) { speed = speedBeforeHidden; speedBeforeHidden = null; }
});
resize(); homeCam(); renderHUD(); renderPanel();
requestAnimationFrame(loop);
