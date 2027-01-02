// GENÈSE — rendu canvas multi-échelles + interface par domaines.
// Échelles sémantiques : village (sprites) → ville (blocs LOD) → pays
// (implantations, voisins, frontière) → continent/planète (océan +
// continent procédural autour du monde 0..2). La simulation vit dans sim.js.
import {
  Sim, BUILDINGS, TECHS, TIERS, JOB_NAMES, WONDERS, WORLD_W, WORLD_H,
  WORLD_CENTER, WONDER_FOOTPRINT, footprintOf, riverY,
  DIFFICULTIES, DISTRICT_PROJECTS, SETTLEMENT_TYPES, TALENTS, TALENT_NAMES,
  QUANTITY_UNLOCK, ERA_TIER, UPGRADES, MIRACLES, EDICTS, rivalPace,
  INFRASTRUCTURES, TRANSPORT_MODES, DISASTERS, SPECIES_ROLES,
  CULTURE_TRAITS, QUEST_KINDS, TREATY_CLAUSES, RESOLUTIONS, CYCLE_PHASES,
  MARKET_GOODS, COMPANY_SECTORS, BANK_ACTIONS,
  URBAN_FORMS, MISSION_TYPES, AI_LEVELS, AI_POLICIES, TRANSHUMAN_POLICIES, AUGMENTATIONS,
  PROPHECY_KINDS, ARC_MILESTONES, MYSTERY_STAGES,
  BUDGET_DOMAINS, COUNTRY_ERAS, GRAND_PROJECTS,
} from './sim.js';
import { worldToLatLon, projectLatLon, inverseProject, createPlanetTexture, renderSpherePixels, greatCirclePoints } from './planet.js';
import {
  CAPITAL_LAT, CAPITAL_LON, CAPITAL_CENTER, planetFor, localToLatLon, latLonToLocal,
  regionTerrainAt, terrainAtLatLon, angularDistance, distanceKm,
  planetSummary, normalizeSeedInput, RARE_BIOMES,
} from './world.js';
import { SPRITE_W, SPRITE_H, SPRITE_GROUND, drawBuildingSprite, drawWonderSprite, drawTreeShape, drawRockShape, drawBushShape, drawAgent } from './sprites.js';

const $ = s => document.querySelector(s);
const fmt = n => Math.floor(n).toLocaleString('fr-CA');
// Chiffres compacts : 950 · 12,4 k · 3,2 M (100 M d'habitants un jour…)
const fmtC = n => {
  const v = Math.floor(Math.abs(n)), sign = n < 0 ? '−' : '';
  if (v < 10000) return sign + v.toLocaleString('fr-CA');
  if (v < 999950) return sign + (v / 1000).toLocaleString('fr-CA', { maximumFractionDigits: 1 }) + ' k';
  if (v < 1e9) return sign + (v / 1e6).toLocaleString('fr-CA', { maximumFractionDigits: v < 1e7 ? 2 : 1 }) + ' M';
  return sign + (v / 1e9).toLocaleString('fr-CA', { maximumFractionDigits: 2 }) + ' G';
};
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const clamp01 = v => Math.max(0, Math.min(1, v));
const pctOf = v => Math.round(clamp01(v <= 1.5 ? v : v / 100) * 100);
function bar(v, warn = false, label = 'Progression') {
  const pct = Math.max(0, Math.min(100, v));
  return `<div class="bar ${warn ? 'warn' : ''}" role="progressbar" aria-label="${esc(label)}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(pct)}"><i style="width:${pct}%"></i></div>`;
}
const fmtFr = (n, digits = 1) => Number(n || 0).toLocaleString('fr-CA', { maximumFractionDigits: digits });
const RES_ICON = { nourriture: '🍞', bois: '🪵', pierre: '🪨', pieces: '🪙', savoir: '📚', foi: '✦', minerai: '⛏️', metal: '🔩', produits: '📦' };
const costText = cost => Object.entries(cost || {}).map(([r, c]) => `${RES_ICON[r] || ''} ${fmtC(c)}`).join(' · ') || 'gratuit';

let sim = new Sim((Math.random() * 1e9) | 0);
let colonyName = 'Aube-Nouvelle';
let speed = 1, tab = 'vue', placing = null, started = false;
let chronFilter = 'tout', shownDilemmaId = null, victoryShown = false, shownTraditionDay = null;
let objectivesDone = [];
let history = []; // {day, pop, mood}
let pointerPos = null;
let cam = { x: 1, y: 1.04, zoom: 1 };
let lastLogDay = -1;
// État d'interface par domaine
let buildMode = 'auto';            // 'auto' (défaut) | 'manuel'
let buildTargetId = 'capital';     // Phase 1 : capitale ou colonie constructible
let infraForm = { type: 'route', fromId: 'capital', toId: '' };
let transportForm = { fromId: 'capital', toId: '', resource: 'nourriture', amount: 200 };
let treatyForm = { neighborId: '', clauses: ['commerce', 'respect'], years: 10 };
let marketForm = { side: 'vendre', good: 'produits', amount: 100, neighborId: '', placeId: 'capital' };
let financeForm = { amount: 300, neighborId: '' };
let missionForm = { type: 'satellite', bodyId: '', funding: 'tresor' };
let systemView = false; // Phase 6 : dézoom planète → système solaire
let buildQty = 1;
let subTab = { construire: 'budgets', institutions: 'savoir', politique: 'partis', peuple: 'talents' };
let pendingGrandProject = null;
let talentFilter = 'tout';
let selectedPersonId = null;
let selectedDifficulty = 'equilibre';
let inspectedBuilding = null;
let buildFilter = '', buildOnlyReady = false, chronSearch = '', peoplePage = 0;
let sessionSummary = null;
const tabScroll = {};
const settings = {
  animations: localStorage.getItem('genese_animations') !== 'off',
};
let simPhase = 0.32; // phase jour/nuit du temps de simulation (point 25)
let lastSeasonSeen = null, seasonFade = 0, previousSeason = null;
let camTween = null;
// Navigation fluide (retour Pablo 2026-12-31) : inertie pan, zoom molette
// lissé vers une cible, aucun re-rendu DOM pendant un geste carte.
let camVel = { x: 0, y: 0 };       // unités monde / ms
let wheelZoom = null;               // {zoom, px, py} cible molette/trackpad
let gestureActive = false;          // doigt(s) sur la carte
let placingCandidate = null;
// Sphère planète : rotation/inclinaison/zoom propres, inertie douce.
const globe = { rot: 0.6, tilt: 0.38, zoom: 1, vRot: 0, vTilt: 0, intro: 0, selected: null };
// Planète jouable (retour Pablo 2026-12-31) : le « focus » est le lieu
// du monde planétaire que la carte locale 0..2 regarde. Capitale par
// défaut ; zoomer sur un autre continent déplace le focus là-bas, le
// terrain se continue sans rectangle, ⌂ ramène à la capitale.
let focus = { id: 'capital', kind: 'capital', name: null, lat: CAPITAL_LAT, lon: CAPITAL_LON, continentId: 0 };
const isCapitalFocus = () => focus.kind === 'capital';
function currentBuildTarget() {
  if (buildTargetId !== 'capital' && sim.settlementById?.(buildTargetId)) return buildTargetId;
  if (focus.kind === 'implantation' && focus.id && sim.settlementById?.(focus.id)) return focus.id;
  return 'capital';
}
function buildTargetPlace() {
  const id = currentBuildTarget();
  return id === 'capital' ? { id, name: colonyName, kind: 'capital' }
    : { ...sim.settlementById(id), kind: 'implantation' };
}
function placementCheckCurrent(type, x, y) {
  const id = currentBuildTarget();
  return id === 'capital' ? sim.placementCheck(type, x, y)
    : sim.settlementPlacementCheck(sim.settlementById(id), type, x, y);
}
function canBuildCurrent(type) { return sim.canBuildAt(currentBuildTarget(), type); }
function buildBlockReasonCurrent(type) { return sim.buildBlockReasonAt(currentBuildTarget(), type); }
const focusGeoKey = () => focus.lat.toFixed(3) + ':' + focus.lon.toFixed(3);
function planet() { return planetFor(sim.worldSeed ?? sim.seed ?? 0); }
function allPlaces() {
  return [
    { id: 'capital', kind: 'capital', name: colonyName, pop: sim.pop, lat: CAPITAL_LAT, lon: CAPITAL_LON, continentId: 0, color: '#bfea3c' },
    ...(sim.settlements || []).map(st => ({ ...st, kind: 'implantation', color: '#e9b949' })),
    ...(sim.neighbors || []).filter(n => n.lat !== undefined)
      .map(n => ({ ...n, kind: 'voisin', color: relationColor(n) })),
  ];
}
function nearestPlace(lat, lon, maxDist = 0.24) {
  let best = null, bestD = maxDist;
  for (const pl of allPlaces().filter(x => !x.offworld)) {
    const d = angularDistance(pl, { lat, lon });
    if (d < bestD) { bestD = d; best = pl; }
  }
  return best;
}
function setFocus(place) {
  if (place.continentId > 0 && started) {
    const found = sim.discoverContinent(place.continentId);
    if (found) toast(`${found.icon} Découverte : ${found.name}`);
  }
  focus = {
    id: place.id || null,
    kind: place.kind || 'region', name: place.name || null,
    lat: place.lat, lon: place.lon,
    continentId: place.continentId ?? -1,
    pop: place.pop, relation: place.relation,
    allied: place.allied, annexed: place.annexed, tradeDeal: place.tradeDeal,
    type: place.type, overseas: place.overseas,
    offworld: !!place.offworld, bodyId: place.bodyId || null,
    bodyName: place.bodyName || null, bodyColor: place.bodyColor || null,
  };
  updateScaleBadge(true);
}
function goToPlace(place, scaleId = 'pays') {
  systemView = false;
  setFocus(place);
  cam.x = 1; cam.y = 1;
  cam.zoom = (SCALE_TARGETS[scaleId] || 150) / Math.max(1, unitBase());
  camTween = null; camVel = { x: 0, y: 0 };
  clampCam(); updateScaleBadge(true);
}
window.__geneseFocus = () => focus;
window.__geneseGlobe = () => globe;
const isGlobeLevel = () => ['continent', 'planete'].includes(scaleLevel().id);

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
      if (Math.random() < 0.3) noiseBurst(1.8, 0.012, 400);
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

// ---------- particules et textes flottants ----------
const particles = [], floaters = [];
const motionQuery = matchMedia('(prefers-reduced-motion: reduce)');
let reducedMotion = motionQuery.matches;
const motionScale = () => (reducedMotion || !settings.animations ? 0 : 1);
motionQuery.addEventListener?.('change', e => { reducedMotion = e.matches; });
function burst(x, y, color = '#bfea3c', n = 14) {
  if (!motionScale()) return;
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

// ---------- caméra et échelles sémantiques ----------
const canvas = $('#map'), ctx = canvas.getContext('2d', { alpha: false });
let W = 0, H = 0, dpr = Math.min(2, devicePixelRatio || 1);
function resize() {
  const r = canvas.parentElement.getBoundingClientRect();
  W = r.width; H = r.height;
  canvas.width = W * dpr; canvas.height = H * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
addEventListener('resize', resize);
const unitBase = () => Math.max(W, H) / 1.12;
const unit = () => unitBase() * cam.zoom; // pixels par unité monde
const focalY = () => {
  if (W > 860) return H / 2;
  const state = document.body.dataset.sheet || 'half';
  return state === 'full' ? H * 0.24 : state === 'closed' ? H * 0.48 : H * 0.31;
};
const worldToScreen = (x, y) => ({ x: W / 2 + (x - cam.x) * unit(), y: focalY() + (y - cam.y) * unit() });
function screenToWorld(px, py) {
  return { x: cam.x + (px - W / 2) / unit(), y: cam.y + (py - focalY()) / unit() };
}
function viewBounds(margin = 0.12) {
  const hw = W / 2 / unit();
  const top = cam.y - focalY() / unit(), bottom = cam.y + (H - focalY()) / unit();
  return { x0: cam.x - hw - margin, x1: cam.x + hw + margin, y0: top - margin, y1: bottom + margin };
}
// ZOOM_MIN assez bas pour que la cible Planète (56 px/unité) reste
// atteignable sur une grande fenêtre bureau : à 0,08, une carte de
// 1 520 px de large bloquait l'échelle à « Pays » (sphère inaccessible),
// et 966-1 200 px donnaient « Continent » au lieu de « Planète ».
const ZOOM_MIN = 0.02, ZOOM_MAX = 3.6;
function clampCam() {
  cam.zoom = Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, cam.zoom));
  // Le terrain se continue au-delà de la carte locale : on peut paner
  // dans les régions voisines, sans jamais voir un bord de rectangle.
  const m = cam.zoom < 0.2 ? 2.6 : cam.zoom < 0.45 ? 2.1 : 1.75;
  cam.x = Math.max(1 - m, Math.min(1 + m, cam.x));
  cam.y = Math.max(1 - m, Math.min(1 + m, cam.y));
}
// L'échelle affichée dépend des pixels par unité monde : même lecture
// sur téléphone et bureau, jamais de sprites écrasés.
function scaleLevel() {
  if (systemView) return { id: 'systeme', label: 'Système' };
  const u = unit();
  if (u >= 520) return { id: 'village', label: 'Village' };
  if (u >= 235) return { id: 'ville', label: 'Ville' };
  if (u >= 105) return { id: 'pays', label: 'Pays' };
  if (u >= 68) return { id: 'continent', label: 'Continent' };
  return { id: 'planete', label: 'Planète' };
}
const SCALE_TARGETS = { village: 650, ville: 340, pays: 150, continent: 82, planete: 56, systeme: 40 };
function setScaleView(id) {
  systemView = id === 'systeme';
  if (systemView) {
    cam.zoom = SCALE_TARGETS.systeme / Math.max(1, unitBase());
    if (matchMedia('(max-width: 860px)').matches) setSheet('closed');
    clampCam(); updateScaleBadge(true); return;
  }
  const target = SCALE_TARGETS[id] || 650;
  const home = isCapitalFocus() && (id === 'village' || id === 'ville');
  const to = { zoom: target / Math.max(1, unitBase()),
    x: home ? WORLD_CENTER.x : 1,
    y: home ? WORLD_CENTER.y : 1 };
  if (motionScale() && started && !isGlobeLevel() && id !== 'continent' && id !== 'planete') {
    camTween = { from: { ...cam }, to, start: performance.now(), dur: 380 };
  } else { Object.assign(cam, to); camTween = null; }
  if (id === 'continent' || id === 'planete') {
    globe.rot = -focus.lon; globe.tilt = Math.max(-1.15, Math.min(1.15, focus.lat)); // centrer le lieu regardé
    globe.zoom = id === 'continent' ? 1.22 : 1;
    globe.intro = reducedMotion ? 1 : 0;
    globe.vRot = globe.vTilt = 0;
    // Mobile : fermer la feuille pour voir la sphère entière et la
    // pivoter au doigt (à moitié ouverte, elle couvrait son centre).
    if (matchMedia('(max-width: 860px)').matches) setSheet('closed');
  }
  clampCam();
  updateScaleBadge(true);
}
function homeCam() {
  systemView = false;
  setFocus({ kind: 'capital', name: colonyName, lat: CAPITAL_LAT, lon: CAPITAL_LON, continentId: 0 });
  setScaleView(sim.pop >= 600 ? 'ville' : 'village');
}
// Zoom CONTINU village ↔ planète (retour Pablo 2026-12-31) : dézoomer
// traverse ville → pays → continent → sphère sans mur ni bouton, zoomer
// depuis la sphère redescend jusqu'au village. Hystérésis : on entre
// dans la sphère sous 100 px/unité, on en sort au-dessus de 128, pour
// ne jamais osciller au seuil. La taille de la sphère suit le dézoom.
function enterGlobeContinuous() {
  const u = unit();
  // La sphère s'ouvre centrée sur le lieu qu'on regardait, pas toujours
  // sur la capitale : dézoomer depuis un autre continent y reste.
  const ll = localToLatLon(focus, cam.x, cam.y);
  globe.rot = -ll.lon;
  globe.tilt = Math.max(-1.15, Math.min(1.15, ll.lat));
  globe.zoom = Math.max(0.5, Math.min(1.22, 1.22 * Math.sqrt(u / 105)));
  globe.intro = 1; globe.vRot = globe.vTilt = 0;
  if (matchMedia('(max-width: 860px)').matches) setSheet('closed');
  updateScaleBadge(true);
}
function syncCamToGlobe() {
  // L'échelle affichée (continent/planète) suit la taille de la sphère.
  cam.zoom = 105 * Math.pow(globe.zoom / 1.22, 2) / Math.max(1, unitBase());
  clampCam(); updateScaleBadge(true);
}
// Zoom focal réel : on descend vers le point visé sur la sphère
// (pincement, curseur, centre écran), jamais téléporté à la capitale.
function globeFocal(px, py) {
  const { cx, cy, R } = globeGeometry();
  const ll = inverseProject((px - cx) / R, (cy - py) / R, globe.rot, globe.tilt);
  return ll || { lat: Math.max(-1.2, Math.min(1.2, globe.tilt)), lon: -globe.rot };
}
function exitGlobeContinuous(focal) {
  const ll = focal || { lat: Math.max(-1.2, Math.min(1.2, globe.tilt)), lon: -globe.rot };
  const place = nearestPlace(ll.lat, ll.lon);
  if (place) setFocus(place);
  else {
    // Zoomer sur l'océan près d'une côte : on atterrit sur la terre
    // proche plutôt qu'en plein océan (le point visé reste le guide).
    let t = terrainAtLatLon(planet(), ll.lat, ll.lon);
    if (t.type === 'eau') {
      outer: for (let r = 0.06; r <= 0.36; r += 0.06) {
        for (let a = 0; a < 12; a++) {
          const lat = ll.lat + Math.sin(a / 12 * Math.PI * 2) * r;
          const lon = ll.lon + Math.cos(a / 12 * Math.PI * 2) * r;
          const cand = terrainAtLatLon(planet(), lat, lon);
          if (cand.type !== 'eau' && cand.type !== 'glace') {
            ll.lat = lat; ll.lon = lon; t = cand; break outer;
          }
        }
      }
    }
    const cont = planet().continents[t.continentId];
    setFocus({
      kind: 'region', lat: ll.lat, lon: ll.lon, continentId: t.continentId,
      name: cont ? (cont.capital ? `Continent de ${colonyName}` : cont.name) : 'Océan',
    });
  }
  cam.zoom = 128 / Math.max(1, unitBase());
  cam.x = 1; cam.y = 1; clampCam();
  globe.zoom = 1;
  updateScaleBadge(true);
}
let scaleBadgeText = '';
function updateScaleBadge(force = false) {
  const el = $('#scaleBadge');
  if (!el) return;
  const lvl = scaleLevel();
  const pop = sim.countryPop ? sim.countryPop() : sim.pop;
  const txt = isCapitalFocus()
    ? `🗺️ ${lvl.label} · ${sim.countryEra().name} · ${fmtC(pop)} hab.`
    : `🗺️ ${lvl.label} · 📍 ${focus.name || 'Ailleurs'}`;
  if (force || txt !== scaleBadgeText) { scaleBadgeText = txt; el.textContent = txt; }
}

// ---------- terrain du monde 0..2 (cache par saison) ----------
const TERRAIN_COLORS = {
  Printemps: { eau: [62, 124, 168], plage: [203, 183, 138], plaine: [74, 112, 58], foret: [52, 92, 50], colline: [104, 118, 72], roche: [128, 128, 134], montagne: [150, 152, 160], desert: [205, 172, 108], toundra: [138, 148, 120], glace: [232, 238, 240], volcan: [96,66,56], atoll: [96,176,158], oasis: [126,176,104], filon: [132,154,140], jungle: [30,104,54], lagune: [96,162,138], brume: [154,168,152], canyon: [182,108,68], 'foret-geante': [36,88,48], steppe: [164,160,88] },
  Été: { eau: [52, 116, 166], plage: [214, 192, 142], plaine: [82, 122, 54], foret: [46, 98, 48], colline: [112, 124, 68], roche: [134, 132, 136], montagne: [156, 156, 162], desert: [218, 184, 116], toundra: [142, 152, 122], glace: [232, 238, 240], volcan: [104,70,58], atoll: [104,186,164], oasis: [134,186,108], filon: [140,160,146], jungle: [26,112,56], lagune: [102,170,144], brume: [160,174,156], canyon: [192,116,72], 'foret-geante': [32,96,50], steppe: [176,168,92] },
  Automne: { eau: [58, 110, 150], plage: [196, 170, 126], plaine: [116, 112, 58], foret: [110, 84, 44], colline: [124, 106, 62], roche: [130, 126, 128], montagne: [152, 150, 156], desert: [196, 162, 104], toundra: [132, 140, 112], glace: [232, 238, 240], volcan: [100,64,52], atoll: [92,164,150], oasis: [128,168,96], filon: [134,150,138], jungle: [52,104,52], lagune: [94,152,130], brume: [154,164,148], canyon: [188,108,64], 'foret-geante': [58,92,44], steppe: [172,148,78] },
  Hiver: { eau: [96, 140, 176], plage: [216, 220, 218], plaine: [206, 216, 220], foret: [150, 168, 160], colline: [196, 206, 210], roche: [168, 172, 180], montagne: [228, 234, 240], desert: [210, 196, 168], toundra: [206, 216, 220], glace: [240, 244, 246], volcan: [112,88,82], atoll: [150,196,190], oasis: [168,196,150], filon: [188,202,196], jungle: [96,140,104], lagune: [150,190,176], brume: [196,206,198], canyon: [196,150,116], 'foret-geante': [104,146,112], steppe: [198,194,160] },
};
const terrainCache = new Map();
const terrainFieldCache = new Map();
function terrainField(seed) {
  if (terrainFieldCache.has(seed)) return terrainFieldCache.get(seed);
  const S = 1024;
  const type = new Uint8Array(S * S), elev = new Float32Array(S * S);
  const types = ['eau', 'plage', 'plaine', 'foret', 'colline', 'roche', 'montagne'];
  for (let py = 0; py < S; py++) for (let px = 0; px < S; px++) {
    const t = sim.terrainAt(px / S * WORLD_W, py / S * WORLD_H);
    const i = py * S + px;
    type[i] = Math.max(0, types.indexOf(t.type));
    elev[i] = t.elevation || 0;
  }
  const field = { S, type, elev, types };
  terrainFieldCache.set(seed, field);
  if (terrainFieldCache.size > 2) terrainFieldCache.delete(terrainFieldCache.keys().next().value);
  return field;
}
function terrainCanvas(season) {
  const seed = sim.worldSeed ?? sim.seed ?? 0;
  const key = season + ':' + seed;
  if (terrainCache.has(key)) return terrainCache.get(key);
  const field = terrainField(seed), S = field.S;
  const cv = document.createElement('canvas'); cv.width = S; cv.height = S;
  const g = cv.getContext('2d');
  const img = g.createImageData(S, S);
  const palette = TERRAIN_COLORS[season];
  const farmTint = season === 'Automne' ? [132, 112, 62] : season === 'Hiver' ? [202, 212, 212] : [92, 128, 66];
  for (let py = 0; py < S; py++) {
    for (let px = 0; px < S; px++) {
      const i = py * S + px;
      const type = field.types[field.type[i]];
      let base = palette[type] || palette.plaine;
      const x = px / S * WORLD_W, y = py / S * WORLD_H;
      // Parcelles agricoles bakées autour de la capitale (point 26).
      const nearCapital = Math.hypot(x - WORLD_CENTER.x, y - WORLD_CENTER.y) < 0.62;
      const parcelBlock = hash(Math.floor(x * 9), Math.floor(y * 8));
      const parcel = nearCapital && (type === 'plaine') && parcelBlock > 0.68;
      if (parcel) base = farmTint;
      const left = field.elev[i - (px ? 1 : 0)], up = field.elev[i - (py ? S : 0)];
      const hillshade = Math.max(-0.22, Math.min(0.24, ((field.elev[i] - left) + (field.elev[i] - up)) * 2.4));
      const canopy = type === 'foret' ? (hash(Math.floor(px / 5), Math.floor(py / 5)) - 0.5) * 0.22 : 0;
      const shore = type === 'eau' && (field.types[field.type[i - (px ? 1 : 0)]] !== 'eau' ||
        field.types[field.type[i - (py ? S : 0)]] !== 'eau') ? 0.22 : 0;
      const shade = 0.88 + field.elev[i] * 0.28 + hillshade + canopy + shore +
        (hash(px, py) - 0.5) * 0.055;
      const o = i * 4;
      img.data[o] = Math.min(255, base[0] * shade);
      img.data[o + 1] = Math.min(255, base[1] * shade);
      img.data[o + 2] = Math.min(255, base[2] * shade);
      img.data[o + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  // Détails bakés : herbes, écume, cailloux, canopée.
  for (let i = 0; i < 5200; i++) {
    const x = hash(i, 3) * WORLD_W, y = hash(i, 11) * WORLD_H;
    const t = sim.terrainAt(x, y).type;
    const px = x / WORLD_W * S, py = y / WORLD_H * S;
    if (t === 'plaine' || t === 'foret') {
      g.strokeStyle = season === 'Hiver' ? 'rgba(255,255,255,.45)' : 'rgba(28,58,26,.42)';
      g.lineWidth = 1.5;
      g.beginPath(); g.moveTo(px, py); g.lineTo(px + 2, py - 5); g.stroke();
      if (t === 'foret') {
        g.fillStyle = season === 'Automne' ? 'rgba(150,92,42,.35)' : 'rgba(24,66,34,.35)';
        g.beginPath(); g.arc(px, py - 3, 3.4, 0, 7); g.fill();
      }
    } else if (t === 'plage' || t === 'eau') {
      g.fillStyle = 'rgba(235,248,255,.5)';
      g.fillRect(px, py, 3.2, 1.7);
    } else {
      g.fillStyle = 'rgba(0,0,0,.17)';
      g.fillRect(px, py, 3.6, 2.4);
    }
  }
  terrainCache.set(key, cv);
  if (terrainCache.size > 8) terrainCache.delete(terrainCache.keys().next().value);
  return cv;
}

// ---------- terrain planétaire continu (planète jouable) ----------
// Plus de rectangle de carte locale posé sur un décor : le terrain de
// chaque région est échantillonné dans le champ planétaire de world.js
// et se continue au-delà des bords, dans toutes les directions et sur
// tous les continents. Deux couches en cache borné : un fond étendu
// (-2..4) et un cœur détaillé (0..2). Pour la capitale, le cœur reste
// le terrain historique (placement et sauvegarde intacts), fondu en
// alpha sur les bords pour ne jamais montrer de couture rectangulaire.
const EXT = { x0: -2, y0: -2, size: 6 };
const regionTerrainCache = new Map();
function sampleRegionType(x, y) {
  if (isCapitalFocus() && x >= 0 && x <= WORLD_W && y >= 0 && y <= WORLD_H)
    return sim.terrainAt(x, y);
  return regionTerrainAt(planet(), focus, x, y);
}
function regionTerrainCanvas(season, extended) {
  const seed = sim.worldSeed ?? sim.seed ?? 0;
  const key = [season, seed, focusGeoKey(), extended ? 'ext' : 'core'].join(':');
  if (regionTerrainCache.has(key)) return regionTerrainCache.get(key);
  const span = extended ? EXT.size : 2;
  const origin = extended ? EXT.x0 : 0;
  const GS = extended ? 256 : 384; // grille d'échantillonnage, lissée à l'affichage
  const small = document.createElement('canvas'); small.width = GS; small.height = GS;
  const sg = small.getContext('2d');
  const img = sg.createImageData(GS, GS);
  const palette = TERRAIN_COLORS[season];
  for (let py = 0; py < GS; py++) {
    const y = origin + (py + 0.5) / GS * span;
    for (let px = 0; px < GS; px++) {
      const x = origin + (px + 0.5) / GS * span;
      const t = sampleRegionType(x, y);
      const base = palette[t.type] || palette.plaine;
      const shade = 0.86 + Math.max(-0.25, Math.min(0.5, (t.elevation || 0) - 0.36)) * 0.55
        + (hash(px * 3, py * 3) - 0.5) * 0.07;
      const o = (py * GS + px) * 4;
      img.data[o] = Math.min(255, base[0] * shade);
      img.data[o + 1] = Math.min(255, base[1] * shade);
      img.data[o + 2] = Math.min(255, base[2] * shade);
      img.data[o + 3] = 255;
    }
  }
  sg.putImageData(img, 0, 0);
  const S = extended ? 768 : 1024;
  const cv = document.createElement('canvas'); cv.width = S; cv.height = S;
  const g = cv.getContext('2d');
  g.imageSmoothingEnabled = true;
  g.drawImage(small, 0, 0, S, S);
  // Grain fin : herbes, écume, cailloux, comme le cœur historique.
  for (let i = 0; i < 3600; i++) {
    const x = origin + hash(i, 3) * span, y = origin + hash(i, 11) * span;
    const t = sampleRegionType(x, y).type;
    const px = (x - origin) / span * S, py = (y - origin) / span * S;
    if (t === 'plaine' || t === 'foret') {
      g.strokeStyle = season === 'Hiver' ? 'rgba(255,255,255,.4)' : 'rgba(28,58,26,.38)';
      g.lineWidth = 1.4;
      g.beginPath(); g.moveTo(px, py); g.lineTo(px + 2, py - 5); g.stroke();
    } else if (t === 'plage' || t === 'eau') {
      g.fillStyle = 'rgba(235,248,255,.45)';
      g.fillRect(px, py, 3.2, 1.7);
    } else {
      g.fillStyle = 'rgba(0,0,0,.15)';
      g.fillRect(px, py, 3.6, 2.4);
    }
  }
  regionTerrainCache.set(key, cv);
  if (regionTerrainCache.size > 10) regionTerrainCache.delete(regionTerrainCache.keys().next().value);
  return cv;
}
// Cœur historique de la capitale, bords fondus en alpha : le terrain
// planétaire en dessous prend le relais sans couture visible.
const featherCache = new Map();
function featheredCapitalCanvas(season) {
  const seed = sim.worldSeed ?? sim.seed ?? 0;
  const key = season + ':' + seed;
  if (featherCache.has(key)) return featherCache.get(key);
  const src = terrainCanvas(season);
  const S = src.width;
  const cv = document.createElement('canvas'); cv.width = S; cv.height = S;
  const g = cv.getContext('2d');
  g.drawImage(src, 0, 0);
  const fade = Math.round(S * 0.09);
  g.globalCompositeOperation = 'destination-out';
  const grad = (x0, y0, x1, y1, rx, ry, rw, rh) => {
    const gr = g.createLinearGradient(x0, y0, x1, y1);
    gr.addColorStop(0, 'rgba(0,0,0,1)');
    gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(rx, ry, rw, rh);
  };
  grad(0, 0, fade, 0, 0, 0, fade, S);
  grad(S, 0, S - fade, 0, S - fade, 0, fade, S);
  grad(0, 0, 0, fade, 0, 0, S, fade);
  grad(0, S, 0, S - fade, 0, S - fade, S, fade);
  featherCache.set(key, cv);
  if (featherCache.size > 8) featherCache.delete(featherCache.keys().next().value);
  return cv;
}
// Décor d'une région visitée : arbres/rochers déterministes selon le
// terrain planétaire local, en cache borné par lieu.
const regionDecorCache = new Map();
function regionDecor() {
  const key = focusGeoKey() + ':' + (sim.worldSeed ?? sim.seed ?? 0);
  if (regionDecorCache.has(key)) return regionDecorCache.get(key);
  const out = [];
  const kinds = [
    ['arbre', 520, t => ['foret','plaine','jungle','foret-geante','brume','oasis','atoll','lagune'].includes(t)],
    ['pin', 240, t => ['foret','colline','toundra','filon','foret-geante'].includes(t)],
    ['rocher', 220, t => ['colline','roche','montagne','desert','plaine','volcan','canyon','filon'].includes(t)],
    ['buisson', 260, t => ['plaine','foret','colline','desert','steppe','jungle','oasis','brume'].includes(t)],
  ];
  for (const [kind, count, accept] of kinds) {
    let placed = 0, guard = 0;
    while (placed < count && guard++ < count * 40) {
      const x = -0.6 + hash(guard, kind.length * 7 + placed) * 3.2;
      const y = -0.6 + hash(guard, kind.length * 13 + placed) * 3.2;
      if (!accept(sampleRegionType(x, y).type)) continue;
      if (Math.hypot(x - 1, y - 1) < 0.14) continue; // place du lieu visité
      out.push({ kind, x, y, s: 0.62 + hash(guard, 5) * 0.9, variant: Math.floor(hash(guard, 17) * 3), cleared: false });
      placed++;
    }
  }
  out.sort((a, b) => a.y - b.y);
  regionDecorCache.set(key, out);
  if (regionDecorCache.size > 6) regionDecorCache.delete(regionDecorCache.keys().next().value);
  return out;
}

// ---------- décor village (forêts, rochers, buissons) ----------
let decor = null, decorSeed = null, decorClearedVersion = -1;
function buildDecor() {
  const seed = sim.worldSeed ?? sim.seed ?? 0;
  if (decor && decorSeed === seed) return decor;
  decorSeed = seed;
  decor = [];
  const place = (kind, count, accept) => {
    let placed = 0, guard = 0;
    while (placed < count && guard++ < count * 60) {
      const x = hash(guard, kind.length * 7 + placed) * WORLD_W;
      const y = hash(guard, kind.length * 13 + placed) * WORLD_H;
      const t = sim.terrainAt(x, y).type;
      if (!accept(t, x, y)) continue;
      if (Math.hypot(x - WORLD_CENTER.x, y - WORLD_CENTER.y) < 0.17) continue;
      decor.push({ kind, x, y, s: 0.62 + hash(guard, 5) * 0.9, variant: Math.floor(hash(guard, 17) * 3), cleared: false });
      placed++;
    }
  };
  place('arbre', 760, (t, x, y) => t === 'foret' || (t === 'plaine' && hash(x * 91, y * 57) > 0.72));
  place('pin', 320, t => t === 'foret' || t === 'colline');
  place('saule', 130, (t, x, y) => t === 'plage' || (t === 'plaine' && Math.abs(y - riverY(x, seed)) < 0.16));
  place('rocher', 300, t => t === 'colline' || t === 'roche' || t === 'montagne' || t === 'plaine');
  place('buisson', 380, t => t === 'plaine' || t === 'foret' || t === 'colline');
  decor.sort((a, b) => a.y - b.y);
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

// ---------- routes : avenues, anneaux, connecteurs courts ----------
// Plus d'étoile centre→chaque bâtiment : deux avenues croisées, des
// anneaux selon la taille de la ville, et un court connecteur de chaque
// bâtiment vers l'avenue ou l'anneau le plus proche.
let roadsCanvas = null, roadsVersion = -1, roadsAt = 0;
function roadsLayer(t) {
  const version = (sim._buildingVersion || 0) + ':' + (sim.settlements?.length || 0);
  if (roadsCanvas && roadsVersion === version) return roadsCanvas;
  if (roadsCanvas && t - roadsAt < 900) return roadsCanvas;
  roadsAt = t; roadsVersion = version;
  const S = 900;
  if (!roadsCanvas) { roadsCanvas = document.createElement('canvas'); roadsCanvas.width = S; roadsCanvas.height = S; }
  const g = roadsCanvas.getContext('2d');
  g.clearRect(0, 0, S, S);
  const px = x => x / WORLD_W * S, py = y => y / WORLD_H * S;
  const C = WORLD_CENTER;
  const n = sim.buildings.length;
  const rings = n > 26 ? [0.2] : [];
  if (n > 110) rings.push(0.4);
  if (n > 320) rings.push(0.62);
  g.lineCap = 'round';
  const stride = Math.max(1, Math.floor(n / 900));
  g.strokeStyle = 'rgba(158,124,82,.30)';
  for (let i = 0; i < n; i += stride) {
    const b = sim.buildings[i];
    const candidates = [{ x: b.x, y: C.y }, { x: C.x, y: b.y }];
    for (const r of rings) {
      const dx = b.x - C.x, dy = b.y - C.y, d = Math.hypot(dx, dy) || 1;
      candidates.push({ x: C.x + dx / d * r, y: C.y + dy / d * r * 0.94 });
    }
    let best = candidates[0], bestD = Infinity;
    for (const c of candidates) {
      const d = Math.hypot(b.x - c.x, b.y - c.y);
      if (d < bestD) { bestD = d; best = c; }
    }
    if (bestD < 0.015 || bestD > 0.55) continue;
    g.lineWidth = BUILDINGS[b.type]?.housing ? 2.2 : 3;
    g.beginPath();
    g.moveTo(px(b.x), py(b.y));
    g.quadraticCurveTo(px((b.x + best.x) / 2), py((b.y + best.y) / 2 + 0.008), px(best.x), py(best.y));
    g.stroke();
  }
  const avenue = (x0, y0, cx, cy, x1, y1, w, alpha) => {
    g.strokeStyle = `rgba(172,138,92,${alpha})`;
    g.lineWidth = w;
    g.beginPath();
    g.moveTo(px(x0), py(y0));
    g.quadraticCurveTo(px(cx), py(cy), px(x1), py(y1));
    g.stroke();
  };
  if (n > 5) {
    avenue(0.3, C.y + 0.03, C.x, C.y - 0.015, 1.72, C.y + 0.05, 7, 0.5);
    avenue(C.x - 0.02, 0.32, C.x + 0.015, C.y, C.x + 0.03, 1.7, 7, 0.5);
    if (n > 70) {
      avenue(0.52, 0.55, C.x, C.y, 1.5, 1.52, 4.5, 0.34);
      avenue(1.5, 0.55, C.x, C.y, 0.52, 1.52, 4.5, 0.34);
    }
  }
  for (const r of rings) {
    g.strokeStyle = 'rgba(172,138,92,.46)';
    g.lineWidth = 6;
    g.beginPath();
    g.ellipse(px(C.x), py(C.y), r / WORLD_W * S, r * 0.94 / WORLD_H * S, 0, 0, 7);
    g.stroke();
  }
  if (n > 5) {
    g.fillStyle = 'rgba(190,156,104,.55)';
    g.beginPath();
    g.ellipse(px(C.x), py(C.y), 0.045 / WORLD_W * S, 0.04 / WORLD_H * S, 0, 0, 7);
    g.fill();
  }
  return roadsCanvas;
}

// ---------- sprites en cache + étiquettes ----------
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
function blitSprite(img, x, y, worldW, alpha = 1) {
  const u = unit();
  const w = worldW * u, h = w * SPRITE_H / SPRITE_W;
  const p = worldToScreen(x, y);
  if (alpha !== 1) ctx.globalAlpha = alpha;
  ctx.drawImage(img, p.x - w / 2, p.y - h * SPRITE_GROUND / SPRITE_H, w, h);
  if (alpha !== 1) ctx.globalAlpha = 1;
  return p;
}
const SPRITE_SCALE = { hutte: 2.35, ferme: 1.85, aqueduc: 1.75, marche: 1.95, spatioport: 1.95, carriere: 1.9, universite: 2.0, usine: 2.0, tour_ciel: 2.25, dome_climatique: 2.0, cite_souterraine: 2.05, ville_flottante: 2.0 };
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
const labelMeasureCache = new Map();
function labelPill(text, x, y, { color = 'rgba(242,239,227,.95)', bg = 'rgba(9,13,8,.66)', size = 12 } = {}) {
  size = Math.max(12, size);
  ctx.font = `700 ${size}px sans-serif`;
  ctx.textAlign = 'center';
  const cacheKey = size + ':' + text;
  let tw = labelMeasureCache.get(cacheKey);
  if (!tw) {
    tw = ctx.measureText(text).width + 16;
    labelMeasureCache.set(cacheKey, tw);
    if (labelMeasureCache.size > 240) labelMeasureCache.delete(labelMeasureCache.keys().next().value);
  }
  const lx = Math.max(tw / 2 + 4, Math.min(W - (W < 560 ? 76 : 4) - tw / 2, x));
  ctx.fillStyle = bg;
  ctx.beginPath(); ctx.roundRect(lx - tw / 2, y - size - 4, tw, size + 8, (size + 8) / 2); ctx.fill();
  ctx.fillStyle = color;
  ctx.fillText(text, lx, y + 1);
}
const constructionProgress = b => b.totalDays > 0
  ? clamp01(1 - (b.construction || 0) / b.totalDays) : 0;
function drawScaffold(b, season) {
  const u = unit();
  const f = footprintOf(b.type);
  const p = worldToScreen(b.x, b.y);
  const w = f.w * u * 1.7, h = f.h * u * 2.5;
  const prog = constructionProgress(b);
  ctx.save();
  ctx.beginPath();
  ctx.rect(p.x - w, p.y - h * prog - 4, w * 2, h * prog + 8);
  ctx.clip();
  blitSprite(spriteFor('batiment', b.upgradingTo || b.type, b.variant || 0, season),
    b.x, b.y, f.w * (SPRITE_SCALE[b.type] || 2.15), 0.92);
  ctx.restore();
  ctx.strokeStyle = 'rgba(176,138,88,.95)';
  ctx.lineWidth = Math.max(1.6, u / 380);
  const x0 = p.x - w / 2, x1 = p.x + w / 2, yTop = p.y - h * Math.max(0.35, prog);
  ctx.beginPath();
  ctx.moveTo(x0, p.y); ctx.lineTo(x0, yTop);
  ctx.moveTo(x1, p.y); ctx.lineTo(x1, yTop);
  ctx.moveTo(x0, yTop); ctx.lineTo(x1, yTop);
  ctx.moveTo(x0, (p.y + yTop) / 2); ctx.lineTo(x1, (p.y + yTop) / 2);
  ctx.moveTo(x0, p.y); ctx.lineTo(x1, yTop);
  ctx.stroke();
  if (f.w > 0.08) {
    ctx.strokeStyle = 'rgba(233,185,73,.9)';
    ctx.beginPath();
    ctx.moveTo(x1 + 6, p.y); ctx.lineTo(x1 + 6, yTop - h * 0.32);
    ctx.lineTo(x0 + w * 0.2, yTop - h * 0.32);
    ctx.moveTo(x0 + w * 0.32, yTop - h * 0.32); ctx.lineTo(x0 + w * 0.32, yTop - h * 0.1);
    ctx.stroke();
  }
  const bw = Math.max(34, w * 0.9);
  ctx.fillStyle = 'rgba(9,13,8,.78)';
  ctx.beginPath(); ctx.roundRect(p.x - bw / 2, p.y + 5, bw, 7, 3.5); ctx.fill();
  ctx.fillStyle = '#e9b949';
  if (prog > 0.02) { ctx.beginPath(); ctx.roundRect(p.x - bw / 2 + 1, p.y + 6, (bw - 2) * prog, 5, 2.5); ctx.fill(); }
  if (u > 430) labelPill(`🏗️ ${BUILDINGS[b.upgradingTo || b.type].name} ${Math.round(prog * 100)} %`,
    p.x, yTop - 8, { size: 11, color: '#e9b949' });
}

// Décor pré-rendu en sprites (arbres/rochers/buissons) : blit plutôt que
// centaines de chemins vectoriels par frame à l'échelle village.
const decorSpriteCache = new Map();
function decorSprite(kind, season, variant = 0) {
  const key = kind + ':' + season + ':' + variant;
  if (!decorSpriteCache.has(key)) {
    const cv = document.createElement('canvas');
    cv.width = 140; cv.height = 140;
    const g = cv.getContext('2d');
    if (kind === 'rocher') drawRockShape(g, 70, 118, 1.7, season);
    else if (kind === 'buisson') drawBushShape(g, 70, 118, 1.7, season);
    else drawTreeShape(g, 70, 118, 1.7, kind === 'arbre' ? 'feuillu' : kind, season);
    if (variant) {
      g.globalCompositeOperation = 'source-atop';
      g.fillStyle = variant === 1 ? 'rgba(233,185,73,.13)' : 'rgba(127,200,232,.10)';
      g.fillRect(0, 0, 140, 140);
      g.globalCompositeOperation = 'source-over';
    }
    decorSpriteCache.set(key, cv);
    if (decorSpriteCache.size > 24) decorSpriteCache.delete(decorSpriteCache.keys().next().value);
  }
  return decorSpriteCache.get(key);
}
function drawDecor(d, season) {
  const p = worldToScreen(d.x, d.y);
  const sc = d.s * unit() / 1400;
  const w = 140 * sc / 1.7;
  ctx.drawImage(decorSprite(d.kind, season, d.variant || 0), p.x - w / 2, p.y - w * 118 / 140, w, w);
}

const perf = { frames: 0, ms: 0, fps: 0, frameMs: 0, last: 0 };
window.__genesePerf = perf;
window.__geneseSim = () => sim;
window.__geneseCam = () => cam;

// ---------- LOD ville : blocs et toits colorés par fonction ----------
const LOD_COLORS = {
  hutte: ['#c9a86a', '#8a6a42'], maison: ['#d8b878', '#9a5a3c'], immeuble: ['#e6dcc4', '#7d7466'],
  ferme: ['#8fae4e', '#6d8a38'], bucheron: ['#7a5c3e', '#4e6b3a'], carriere: ['#9a9aa2', '#6e6e76'],
  temple: ['#e9d9a8', '#c9a227'], ecole: ['#a8c8e0', '#4a7a9e'], clinique: ['#e8ecec', '#c95a4a'],
  marche: ['#e0b070', '#b06a2e'], atelier: ['#c89878', '#7a4a2e'], garde: ['#a8aeb8', '#5a6270'],
  grenier: ['#d0b078', '#8a6a3a'], entrepot: ['#b8a888', '#6e5c42'], parc: ['#5d8a46', '#3e6b2e'],
  aqueduc: ['#9fc8dc', '#4a86a8'], universite: ['#c8d4e8', '#3a5a8a'], usine: ['#a89890', '#8a3a2e'],
  mine: ['#8a7a68', '#4a3a2c'], fonderie: ['#b06a4a', '#5a2c1e'], banque: ['#e8d8a8', '#8a6a2e'],
  laboratoire: ['#b8e0d8', '#2e7a6e'], theatre: ['#e0b8c8', '#8a3a5a'], television: ['#a8d8e8', '#2e6a8a'],
  spatioport: ['#d8dce2', '#5a6a7a'],
  tour_ciel: ['#c9d8e2', '#5a7a8a'], dome_climatique: ['#a8d8e8', '#4a8aaa'],
  cite_souterraine: ['#8a7a68', '#4a3a2c'], ville_flottante: ['#7fc8e8', '#3a6b7a'],
};
const LOD_HEIGHT = { immeuble: 20, universite: 14, television: 17, temple: 13, usine: 12, spatioport: 10, theatre: 11, laboratoire: 11, tour_ciel: 34, dome_climatique: 18, cite_souterraine: 8, ville_flottante: 14 };
function drawBuildingLOD(b, season) {
  const u = unit();
  const f = footprintOf(b.type);
  const p = worldToScreen(b.x, b.y);
  const w = Math.max(4, f.w * u * 1.55), h = Math.max(3.5, f.h * u * 1.45);
  const [base, roof] = LOD_COLORS[b.type] || ['#d8cdb0', '#8a7a5c'];
  const building = b.construction > 0;
  const prog = building ? constructionProgress(b) : 1;
  // ombre portée
  ctx.fillStyle = 'rgba(8,12,6,.35)';
  ctx.beginPath(); ctx.ellipse(p.x + 2, p.y + h * 0.34, w * 0.55, h * 0.3, 0, 0, 7); ctx.fill();
  if (b.type === 'parc' && !building) {
    ctx.fillStyle = season === 'Hiver' ? '#c8d4cc' : base;
    ctx.beginPath(); ctx.roundRect(p.x - w / 2, p.y - h / 2, w, h, 5); ctx.fill();
    ctx.fillStyle = roof;
    for (let i = 0; i < 6; i++) {
      const tx = p.x - w / 2 + (0.15 + hash(b.x * 91 + i, b.y * 57) * 0.7) * w;
      const ty = p.y - h / 2 + (0.18 + hash(b.y * 83 + i, b.x * 41) * 0.64) * h;
      ctx.beginPath(); ctx.arc(tx, ty, Math.max(2.2, w * 0.11), 0, 7); ctx.fill();
    }
    return;
  }
  if (b.type === 'ferme' && !building) {
    ctx.fillStyle = season === 'Hiver' ? '#d4dcd8' : base;
    ctx.fillRect(p.x - w / 2, p.y - h / 2, w, h);
    ctx.strokeStyle = 'rgba(90,110,40,.65)';
    ctx.lineWidth = 1.4;
    for (let i = 1; i < 5; i++) {
      ctx.beginPath();
      ctx.moveTo(p.x - w / 2, p.y - h / 2 + h * i / 5);
      ctx.lineTo(p.x + w / 2, p.y - h / 2 + h * i / 5);
      ctx.stroke();
    }
    ctx.fillStyle = '#a86a42';
    ctx.fillRect(p.x - w * 0.14, p.y - h * 0.2, w * 0.28, h * 0.34);
    return;
  }
  const lift = (LOD_HEIGHT[b.type] || 5) * Math.min(1, u / 340) * (building ? 0.35 + prog * 0.65 : 1);
  // murs (face sud) puis toit décalé vers le haut : lecture 2.5D sobre
  ctx.globalAlpha = building ? 0.55 + prog * 0.45 : 1;
  ctx.fillStyle = base;
  ctx.fillRect(p.x - w / 2, p.y - h / 2 - lift + h * 0.32, w, h * 0.68 + lift * 0.4);
  ctx.fillStyle = roof;
  ctx.beginPath();
  ctx.roundRect(p.x - w / 2, p.y - h / 2 - lift, w, h * 0.72, Math.min(4, w * 0.14));
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,.16)';
  ctx.fillRect(p.x - w / 2 + 2, p.y - h / 2 - lift + 2, w - 4, Math.max(2, h * 0.16));
  ctx.globalAlpha = 1;
  if (building || b.upgradingTo) {
    ctx.strokeStyle = '#e9b949';
    ctx.lineWidth = 1.8;
    ctx.setLineDash([5, 4]);
    ctx.strokeRect(p.x - w / 2 - 2, p.y - h / 2 - lift - 2, w + 4, h + lift * 0.5 + 4);
    ctx.setLineDash([]);
    const bw = Math.max(22, w);
    ctx.fillStyle = 'rgba(9,13,8,.8)';
    ctx.beginPath(); ctx.roundRect(p.x - bw / 2, p.y + h * 0.42 + 3, bw, 6, 3); ctx.fill();
    ctx.fillStyle = '#e9b949';
    if (prog > 0.02) { ctx.beginPath(); ctx.roundRect(p.x - bw / 2 + 1, p.y + h * 0.42 + 4, (bw - 2) * prog, 4, 2); ctx.fill(); }
  }
}

// ---------- marqueurs pays / continent / planète ----------
function relationColor(n) {
  if (n.annexed) return '#bfea3c';
  if (n.allied) return '#7fc8e8';
  if (n.relation < -45) return '#ff8a70';
  if (n.relation < -10) return '#e9b949';
  return '#d8dcc8';
}
function drawSettlementMarker(x, y, pop, color, label, sub, below = false, dy = 0) {
  const p = worldToScreen(x, y);
  const u = unit();
  const r = Math.max(4, Math.min(15, 3.5 + Math.sqrt(Math.max(1, pop)) * 0.055 * Math.max(0.7, u / 130)));
  ctx.fillStyle = 'rgba(9,13,8,.45)';
  ctx.beginPath(); ctx.arc(p.x + 1.5, p.y + 2, r, 0, 7); ctx.fill();
  ctx.fillStyle = color;
  ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, 7); ctx.fill();
  ctx.strokeStyle = 'rgba(9,13,8,.8)';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.fillStyle = '#141a0c';
  ctx.beginPath(); ctx.arc(p.x, p.y, Math.max(1.6, r * 0.34), 0, 7); ctx.fill();
  if (label) labelPill(sub ? `${label} · ${sub}` : label, p.x, (below ? p.y + r + 20 : p.y - r - 7) + dy, { size: u < 80 ? 11 : 12 });
  return p;
}
// ---------- Phase 1 : frontières, lignes et convois ----------
const INFRA_STYLE = {
  route: { color: 'rgba(230,220,196,.82)', width: 2.6, dash: [] },
  aqueducLigne: { color: 'rgba(127,200,232,.9)', width: 2.4, dash: [2, 4] },
  canal: { color: 'rgba(96,186,220,.92)', width: 3.2, dash: [] },
  routeMaritime: { color: 'rgba(127,200,232,.72)', width: 2.2, dash: [7, 6] },
  rail: { color: 'rgba(242,239,227,.95)', width: 3, dash: [10, 4] },
  ligneElectrique: { color: 'rgba(233,185,73,.9)', width: 2, dash: [3, 5] },
};
function claimFill(color, alpha) {
  const n = parseInt(color.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${alpha})`;
}
function drawClaimsLocal(center, level) {
  const claims = sim.territoryClaims();
  const u = unit();
  for (const claim of claims) {
    const lp = latLonToLocal(center, claim.lat, claim.lon);
    if (lp.x < -3 || lp.x > 5 || lp.y < -3 || lp.y > 5) continue;
    const p = worldToScreen(lp.x, lp.y);
    const rx = claim.radius / 0.55 * u, ry = claim.radius / 0.42 * u;
    if (rx < 7) continue;
    ctx.fillStyle = claimFill(claim.color, ['village','ville'].includes(level.id) ? 0.045 : claim.owner === 'joueur' ? 0.13 : 0.065);
    ctx.strokeStyle = claimFill(claim.color, claim.disputed ? 0.95 : 0.62);
    ctx.lineWidth = claim.disputed ? 2.4 : 1.7;
    ctx.setLineDash(claim.disputed ? [7, 5] : []);
    ctx.beginPath(); ctx.ellipse(p.x, p.y, rx, ry, 0, 0, 7); ctx.fill(); ctx.stroke();
    ctx.setLineDash([]);
    if (claim.disputed && claim.owner === 'joueur' && level.id === 'pays')
      labelPill(`⚠️ frontière disputée · ${claim.name}`, p.x, p.y - ry - 8,
        { size: 11, color: '#ffb9a8', bg: 'rgba(9,13,8,.62)' });
  }
}
function drawInfraLocal(center, level) {
  const far = ['pays', 'continent', 'planete'].includes(level.id);
  ctx.lineCap = 'round';
  for (const infra of sim.infrastructures || []) {
    const style = INFRA_STYLE[infra.type] || INFRA_STYLE.route;
    const pts = (infra.path || []).map(p => {
      const lp = latLonToLocal(center, p.lat, p.lon);
      return worldToScreen(lp.x, lp.y);
    }).filter(p => p.x > -80 && p.x < W + 80 && p.y > -80 && p.y < H + 80);
    if (pts.length < 2) continue;
    ctx.strokeStyle = style.color;
    ctx.lineWidth = far ? style.width : Math.max(2, style.width * 1.25);
    ctx.setLineDash(infra.construction > 0 ? [5, 7] : style.dash);
    ctx.globalAlpha = infra.construction > 0 ? 0.55 : Math.max(0.45, infra.condition ?? 1);
    ctx.beginPath(); ctx.moveTo(pts[0].x, pts[0].y);
    for (const p of pts.slice(1)) ctx.lineTo(p.x, p.y);
    ctx.stroke(); ctx.setLineDash([]); ctx.globalAlpha = 1;
    if (far && infra.construction > 0) {
      const rawMid = (infra.path || [])[Math.floor((infra.path || []).length / 2)];
      const lpMid = rawMid ? latLonToLocal(center, rawMid.lat, rawMid.lon) : null;
      const mid = lpMid ? worldToScreen(lpMid.x, lpMid.y) : null;
      if (!mid || mid.x < 70 || mid.x > W - 70 || mid.y < 60 || mid.y > H - 60) continue;
      labelPill(`🏗️ ${INFRASTRUCTURES[infra.type].name} ${Math.round((infra.progress || 0) * 100)} %`,
        mid.x, mid.y - 12, { size: 11, color: '#e9b949' });
    }
  }
}
function drawTransportsLocal(center, level) {
  for (const tr of sim.transports || []) {
    if (tr.status !== 'en-route') continue;
    const pos = sim.transportPosition(tr);
    const lp = latLonToLocal(center, pos.lat, pos.lon);
    if (lp.x < -2.5 || lp.x > 4.5 || lp.y < -2.5 || lp.y > 4.5) continue;
    const p = worldToScreen(lp.x, lp.y);
    ctx.fillStyle = 'rgba(9,13,8,.82)';
    ctx.beginPath(); ctx.arc(p.x, p.y, 11, 0, 7); ctx.fill();
    ctx.strokeStyle = '#e9b949'; ctx.lineWidth = 1.6; ctx.stroke();
    ctx.font = '12px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(TRANSPORT_MODES[tr.mode]?.icon || '📦', p.x, p.y + 0.5);
    ctx.textBaseline = 'alphabetic';
    if (['pays','continent','planete'].includes(level?.id) && p.x > 80 && p.x < W - 80 && p.y > 70 && p.y < H - 50)
      labelPill(`${Math.round(tr.amount)} ${tr.resource} → ${tr.toName}`, p.x, p.y - 20, { size: 10.5 });
  }
}

// ---------- Phase 2 : monde vivant sur la carte ----------
function drawLivingLocal(center, level) {
  sim.ensureLivingState();
  const far = ['pays', 'continent', 'planete'].includes(level.id);
  // Faune endémique : icônes à l'habitat réel, taille selon santé.
  for (const sp of sim.living.species) {
    if (!sp.discovered && !sim.playerOnContinent(sp.continentId)) continue;
    const lp = latLonToLocal(center, sp.lat, sp.lon);
    if (lp.x < -1.2 || lp.x > 3.2 || lp.y < -1.2 || lp.y > 3.2) continue;
    const p = worldToScreen(lp.x, lp.y);
    if (p.x < -30 || p.x > W + 30 || p.y < -30 || p.y > H + 30) continue;
    const health = sim.speciesHealth(sp);
    const r = far ? 12 : 15;
    ctx.globalAlpha = sp.extinct ? 0.35 : 0.55 + health * 0.45;
    ctx.fillStyle = 'rgba(9,13,8,.72)';
    ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, 7); ctx.fill();
    ctx.strokeStyle = sp.policy === 'protegee' ? '#bfea3c' : sp.policy === 'domestiquee' ? '#e9b949'
      : health < 0.22 ? '#ff8a70' : 'rgba(216,220,200,.75)';
    ctx.lineWidth = 1.7; ctx.stroke();
    ctx.font = `${far ? 14 : 17}px sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(sp.icon, p.x, p.y + 0.5);
    ctx.textBaseline = 'alphabetic'; ctx.globalAlpha = 1;
    if (!far && unit() > 360 && p.x > 90 && p.x < W - 90)
      labelPill(`${sp.icon} ${Math.round(health * 100)} %`, p.x, p.y + r + 13, { size: 11 });
  }
  // Catastrophes : anneau braise + étape de la chaîne.
  for (const d of sim.living.disasters) {
    const lp = latLonToLocal(center, d.lat, d.lon);
    if (lp.x < -2 || lp.x > 4 || lp.y < -2 || lp.y > 4) continue;
    const p = worldToScreen(lp.x, lp.y);
    const stage = DISASTERS[d.type].chain[d.stage];
    const r = (far ? 34 : 46) * d.severity;
    ctx.strokeStyle = stage.warning >= 3 ? 'rgba(255,138,112,.95)' : 'rgba(233,185,73,.9)';
    ctx.lineWidth = 3; ctx.setLineDash([8, 6]);
    ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, 7); ctx.stroke(); ctx.setLineDash([]);
    ctx.fillStyle = 'rgba(255,138,112,.10)';
    ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, 7); ctx.fill();
    if (p.x > 80 && p.x < W - 80 && p.y > 60 && p.y < H - 50)
      labelPill(`${DISASTERS[d.type].icon} ${stage.name} · ${d.placeName}`, p.x, p.y - r - 10,
        { size: 11.5, color: '#ffb9a8' });
  }
  // Épidémie : halo braise proportionnel aux cas, quarantaine marquée.
  const outbreak = sim.activeOutbreak();
  if (outbreak) for (const [placeId, state] of Object.entries(outbreak.places)) {
    const place = sim.placeById(placeId);
    if (!place) continue;
    const lp = latLonToLocal(center, place.lat, place.lon);
    if (lp.x < -2 || lp.x > 4 || lp.y < -2 || lp.y > 4) continue;
    const p = worldToScreen(lp.x, lp.y);
    const r = Math.max(18, Math.min(58, 16 + Math.sqrt(Math.max(1, state.cases)) * 2.2));
    ctx.fillStyle = 'rgba(255,138,112,.16)';
    ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, 7); ctx.fill();
    ctx.strokeStyle = 'rgba(255,138,112,.92)'; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, 7); ctx.stroke();
    if (p.x > 80 && p.x < W - 80 && p.y > 60 && p.y < H - 50)
      labelPill(`🦠 ${Math.round(state.cases)} cas${sim.isQuarantined(placeId) ? ' · 🚧 quarantaine' : ''}`,
        p.x, p.y + r + 16, { size: 11.5, color: '#ffb9a8' });
  }
}
function drawLivingGlobe(cx, cy, R, proj) {
  sim.ensureLivingState();
  ctx.save();
  ctx.beginPath(); ctx.arc(cx, cy, R, 0, 7); ctx.clip();
  for (const sp of sim.living.species) {
    if (!sp.discovered && !sim.playerOnContinent(sp.continentId)) continue;
    const p = proj(sp);
    if (p.z <= 0.08) continue;
    ctx.globalAlpha = Math.min(1, p.z * 2.4) * (sp.extinct ? 0.35 : 0.92);
    ctx.font = '14px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(sp.icon, p.sx, p.sy);
    ctx.textBaseline = 'alphabetic'; ctx.globalAlpha = 1;
  }
  for (const d of sim.living.disasters) {
    const p = proj(d);
    if (p.z <= 0.04) continue;
    const r = Math.max(18, Math.sin(0.16 * d.severity) * R);
    ctx.fillStyle = 'rgba(255,138,112,.16)';
    ctx.beginPath(); ctx.arc(p.sx, p.sy, r, 0, 7); ctx.fill();
    ctx.strokeStyle = 'rgba(255,138,112,.95)'; ctx.lineWidth = 2.4; ctx.setLineDash([7, 5]);
    ctx.beginPath(); ctx.arc(p.sx, p.sy, r, 0, 7); ctx.stroke(); ctx.setLineDash([]);
    ctx.font = '17px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(DISASTERS[d.type].icon, p.sx, p.sy);
    ctx.textBaseline = 'alphabetic';
  }
  const outbreak = sim.activeOutbreak();
  if (outbreak) for (const [placeId, state] of Object.entries(outbreak.places)) {
    const place = sim.placeById(placeId);
    if (!place) continue;
    const p = proj(place);
    if (p.z <= 0.04) continue;
    const r = Math.max(15, Math.min(52, 13 + Math.sqrt(Math.max(1, state.cases)) * 2));
    ctx.fillStyle = 'rgba(255,138,112,.18)';
    ctx.beginPath(); ctx.arc(p.sx, p.sy, r, 0, 7); ctx.fill();
    ctx.strokeStyle = 'rgba(255,138,112,.95)'; ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.arc(p.sx, p.sy, r, 0, 7); ctx.stroke();
    ctx.font = '15px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('🦠', p.sx, p.sy);
    ctx.textBaseline = 'alphabetic';
  }
  ctx.restore();
}

function drawArmiesLocal(center, level) {
  for (const war of sim.wars || []) {
    sim.ensureWarShape(war);
    // Route de campagne : ligne braise en tirets le long du chemin réel.
    ctx.save();
    ctx.strokeStyle = 'rgba(255,138,112,.72)';
    ctx.lineWidth = 2.4;
    ctx.setLineDash([8, 6]);
    ctx.beginPath();
    let pen = false;
    for (const point of war.path || []) {
      const lp = latLonToLocal(center, point.lat, point.lon);
      if (lp.x < -3 || lp.x > 5 || lp.y < -3 || lp.y > 5) { pen = false; continue; }
      const p = worldToScreen(lp.x, lp.y);
      if (!pen) { ctx.moveTo(p.x, p.y); pen = true; } else ctx.lineTo(p.x, p.y);
    }
    ctx.stroke();
    ctx.restore();
    const pos = sim.armyPosition(war);
    const lp = latLonToLocal(center, pos.lat, pos.lon);
    if (lp.x < -2.5 || lp.x > 4.5 || lp.y < -2.5 || lp.y > 4.5) continue;
    const p = worldToScreen(lp.x, lp.y);
    const far = ['pays', 'continent', 'planete'].includes(level?.id);
    const r = far ? 15 : 18;
    ctx.fillStyle = 'rgba(9,13,8,.88)';
    ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, 7); ctx.fill();
    ctx.strokeStyle = '#ff8a70'; ctx.lineWidth = 2.2; ctx.stroke();
    ctx.font = `${far ? 16 : 19}px sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('⚔️', p.x, p.y + 0.5);
    ctx.textBaseline = 'alphabetic';
    if (p.x > 90 && p.x < W - 90 && p.y > 70 && p.y < H - 50)
      labelPill(`⚔️ ${war.phase} · ${fmtC(war.troops)}`, p.x, p.y - r - 26,
        { size: 11, color: '#ffb9a8' });
    if (war.phase === 'siege' || war.phase === 'bataille') {
      ctx.strokeStyle = 'rgba(255,138,112,.9)';
      ctx.lineWidth = 3; ctx.setLineDash([7, 5]);
      ctx.beginPath(); ctx.arc(p.x, p.y, r + 13 + Math.sin(performance.now() / 420) * 2, 0, 7); ctx.stroke();
      ctx.setLineDash([]);
    }
  }
}
function drawTerritoryLocal(center, level) {
  drawClaimsLocal(center, level);
  drawInfraLocal(center, level);
  drawLivingLocal(center, level);
  drawTransportsLocal(center, level);
  drawArmiesLocal(center, level);
}
function drawTerritoryGlobe(cx, cy, R, proj) {
  ctx.save();
  ctx.beginPath(); ctx.arc(cx, cy, R, 0, 7); ctx.clip();
  // Revendications : disques translucides projetés, bord disputé en tirets.
  for (const claim of sim.territoryClaims()) {
    const p = proj(claim);
    if (p.z <= 0.03) continue;
    const r = Math.max(8, Math.sin(claim.radius) * R);
    ctx.fillStyle = claimFill(claim.color, claim.owner === 'joueur' ? 0.17 : 0.055);
    ctx.strokeStyle = claimFill(claim.color, claim.disputed ? 0.95 : claim.owner === 'joueur' ? 0.72 : 0.34);
    ctx.lineWidth = claim.disputed ? 2.2 : 1.4;
    ctx.setLineDash(claim.disputed ? [6, 5] : []);
    ctx.beginPath(); ctx.arc(p.sx, p.sy, r, 0, 7); ctx.fill(); ctx.stroke();
    ctx.setLineDash([]);
  }
  // Lignes réelles par type, distinctes des routes commerciales décoratives.
  ctx.lineCap = 'round';
  for (const infra of sim.infrastructures || []) {
    const style = INFRA_STYLE[infra.type] || INFRA_STYLE.route;
    ctx.strokeStyle = style.color;
    ctx.lineWidth = style.width;
    ctx.setLineDash(infra.construction > 0 ? [5, 7] : style.dash);
    ctx.globalAlpha = infra.construction > 0 ? 0.58 : Math.max(0.5, infra.condition ?? 1);
    ctx.beginPath();
    let pen = false;
    for (const point of infra.path || []) {
      const q = projectLatLon(point.lat, point.lon, globe.rot, globe.tilt);
      if (q.z <= 0.02) { pen = false; continue; }
      const sx = cx + q.x * R, sy = cy - q.y * R;
      if (!pen) { ctx.moveTo(sx, sy); pen = true; } else ctx.lineTo(sx, sy);
    }
    ctx.stroke(); ctx.setLineDash([]); ctx.globalAlpha = 1;
  }
  for (const tr of sim.transports || []) {
    if (tr.status !== 'en-route') continue;
    const pos = sim.transportPosition(tr);
    const p = proj(pos);
    if (p.z <= 0.04) continue;
    ctx.fillStyle = 'rgba(9,13,8,.86)';
    ctx.beginPath(); ctx.arc(p.sx, p.sy, 11, 0, 7); ctx.fill();
    ctx.strokeStyle = '#e9b949'; ctx.lineWidth = 1.5; ctx.stroke();
    ctx.font = '12px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(TRANSPORT_MODES[tr.mode]?.icon || '📦', p.sx, p.sy + 0.5);
    ctx.textBaseline = 'alphabetic';
  }
  for (const war of sim.wars || []) {
    sim.ensureWarShape(war);
    ctx.strokeStyle = 'rgba(255,138,112,.78)';
    ctx.lineWidth = 2.4; ctx.setLineDash([7, 5]);
    ctx.beginPath();
    let pen = false;
    for (const point of war.path || []) {
      const q = projectLatLon(point.lat, point.lon, globe.rot, globe.tilt);
      if (q.z <= 0.02) { pen = false; continue; }
      const sx = cx + q.x * R, sy = cy - q.y * R;
      if (!pen) { ctx.moveTo(sx, sy); pen = true; } else ctx.lineTo(sx, sy);
    }
    ctx.stroke(); ctx.setLineDash([]);
    const pos = sim.armyPosition(war);
    const p = proj(pos);
    if (p.z <= 0.04) continue;
    ctx.fillStyle = 'rgba(9,13,8,.9)';
    ctx.beginPath(); ctx.arc(p.sx, p.sy, 14, 0, 7); ctx.fill();
    ctx.strokeStyle = '#ff8a70'; ctx.lineWidth = 2; ctx.stroke();
    ctx.font = '15px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('⚔️', p.sx, p.sy + 0.5);
    ctx.textBaseline = 'alphabetic';
    if (p.z > 0.35) labelPill(`${war.phase} · ${war.neighbor}`, p.sx, p.sy - 24,
      { size: 11, color: '#ffb9a8' });
  }
  ctx.restore();
}

function drawFrontierAndRoutes(level) {
  const own = [{ x: WORLD_CENTER.x, y: WORLD_CENTER.y },
    ...(sim.settlements || []).filter(s => s.x >= -2 && s.x <= 4 && s.y >= -2 && s.y <= 4).map(s => ({ x: s.x, y: s.y }))];
  // routes inter-villes : capitale → implantations (plein), voisins (pointillé)
  ctx.lineCap = 'round';
  const route = (x1, y1, dashed, color, width) => {
    const a = worldToScreen(WORLD_CENTER.x, WORLD_CENTER.y);
    const b = worldToScreen(x1, y1);
    const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2 - Math.hypot(b.x - a.x, b.y - a.y) * 0.08;
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.setLineDash(dashed ? [7, 6] : []);
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.quadraticCurveTo(mx, my, b.x, b.y); ctx.stroke();
    ctx.setLineDash([]);
  };
  for (const s of sim.settlements || []) if (s.x >= -2 && s.x <= 4 && s.y >= -2 && s.y <= 4) route(s.x, s.y, false, 'rgba(230,220,196,.55)', 2.4);
  for (const n of sim.neighbors || []) {
    if (n.x === undefined || n.annexed || n.x < -2 || n.x > 4 || n.y < -2 || n.y > 4) continue;
    route(n.x, n.y, true, n.allied ? 'rgba(127,200,232,.6)' : 'rgba(230,220,196,.34)', 1.8);
  }
  // caravanes animées le long des routes (commerce vivant)
  if (!reducedMotion) {
    const tNow = performance.now();
    const dot = (x1, y1, seedOff, color) => {
      const a = worldToScreen(WORLD_CENTER.x, WORLD_CENTER.y);
      const b = worldToScreen(x1, y1);
      const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2 - Math.hypot(b.x - a.x, b.y - a.y) * 0.08;
      const f = ((tNow / 6000) + seedOff) % 1;
      const px = (1 - f) * (1 - f) * a.x + 2 * (1 - f) * f * mx + f * f * b.x;
      const py = (1 - f) * (1 - f) * a.y + 2 * (1 - f) * f * my + f * f * b.y;
      ctx.fillStyle = color;
      ctx.beginPath(); ctx.arc(px, py, 3.2, 0, 7); ctx.fill();
      ctx.strokeStyle = 'rgba(9,13,8,.7)'; ctx.lineWidth = 1; ctx.stroke();
    };
    for (const s of sim.settlements || []) if (s.x >= -2 && s.x <= 4) dot(s.x, s.y, hash(s.name.length, 3), '#e9b949');
    for (const n of sim.neighbors || []) {
      if (n.x === undefined || n.annexed || n.x < -2 || n.x > 4 || !(n.tradeDeal || n.allied)) continue;
      dot(n.x, n.y, hash(n.name.length, 9), '#7fc8e8');
    }
  }
  drawTerritoryLocal(CAPITAL_CENTER, level);
}
let districtCache = { at: 0, version: -1, rows: [] };
function districtRows() {
  const now = performance.now();
  const version = sim._buildingVersion || 0;
  if (districtCache.version === version && now - districtCache.at < 4000) return districtCache.rows;
  districtCache = { at: now, version, rows: sim.pop >= 150 ? sim.districtStats() : [] };
  return districtCache.rows;
}


// ---------- sphère planète 3D (projection orthographique, zéro dépendance) ----------
const planetTexCache = new Map();
function planetTexture(season) {
  const seed = sim.worldSeed ?? sim.seed ?? 0;
  const key = season + ':' + seed;
  if (!planetTexCache.has(key)) {
    planetTexCache.set(key, createPlanetTexture(seed, season, 720, 360));
    if (planetTexCache.size > 8) planetTexCache.delete(planetTexCache.keys().next().value);
  }
  return planetTexCache.get(key);
}
let sphereCache = { key: '', cv: null };
function sphereCanvas(season, dragging, t = 0) {
  const { R } = globeGeometry();
  const target = Math.round(R * 2 * dpr);
  // Pendant le pivot, la sphère est recalculée pixel par pixel : une
  // résolution réduite (nette au repos) garde le geste à 60 fps sur iPhone.
  const size = dragging ? Math.max(240, Math.min(320, target))
    : Math.max(400, Math.min(640, target));
  const cloudBucket = motionScale() ? Math.floor(t / 900) : 0;
  const key = [season, sim.worldSeed ?? sim.seed ?? 0, size,
    Math.round(globe.rot * (dragging ? 160 : 400)), Math.round(globe.tilt * (dragging ? 160 : 400)), dragging ? 0 : cloudBucket,
    Math.round(Math.min(1, sim.countryPop() / 20000) * 10)].join(':');
  if (sphereCache.key === key && sphereCache.cv) return sphereCache.cv;
  const px = renderSpherePixels(planetTexture(season), size, globe.rot, globe.tilt, {
    reuseBuffer: true,
    cloudShift: motionScale() ? t / 240000 : 0,
    cityLights: Math.min(1, 0.25 + sim.countryPop() / 16000),
  });
  const cv = sphereCache.cv && sphereCache.cv.width === size ? sphereCache.cv : document.createElement('canvas');
  cv.width = size; cv.height = size;
  cv.getContext('2d').putImageData(new ImageData(px.data, size, size), 0, 0);
  sphereCache = { key, cv };
  return cv;
}
function globeMarkers() {
  const expeditions = (sim.expeditions || []).map(e => {
    const f = Math.max(0, Math.min(1, (sim.day - e.departDay) / Math.max(1, e.days)));
    const pts = greatCirclePoints(CAPITAL_CENTER, e, 40);
    const at = pts[Math.round(f * (pts.length - 1))];
    return { name: e.name, pop: e.pop, kind: 'expedition', color: '#f2efe3',
      lat: at.lat, lon: at.lon, continentName: e.continentName,
      arriveIn: Math.max(0, Math.ceil(e.arriveDay - sim.day)) };
  });
  return [
    { id: 'capital', name: colonyName, pop: sim.pop, kind: 'capital', color: '#bfea3c',
      lat: CAPITAL_LAT, lon: CAPITAL_LON, continentId: 0 },
    ...(sim.settlements || []).filter(st => st.lat !== undefined && !st.offworld)
      .map(st => ({ ...st, kind: 'implantation', color: '#e9b949' })),
    ...(sim.neighbors || []).filter(n => n.lat !== undefined)
      .map(n => ({ ...n, kind: 'voisin', color: relationColor(n) })),
    ...expeditions,
  ];
}
function globeGeometry() {
  const level = scaleLevel();
  const base = Math.min(W, H) * (level.id === 'continent' ? 0.42 : 0.40);
  const intro = 0.72 + 0.28 * globe.intro;
  const R = Math.max(60, base * globe.zoom * intro);
  const cy = W <= 860 ? H * 0.42 : H * 0.5;
  return { cx: W / 2, cy, R, level };
}
function drawGlobe(t) {
  const season = sim.season();
  const { cx, cy, R, level } = globeGeometry();
  // espace : nuit profonde + étoiles déterministes
  const bg = ctx.createRadialGradient(cx, cy, R * 0.2, cx, cy, Math.max(W, H) * 0.75);
  bg.addColorStop(0, '#16283a'); bg.addColorStop(0.55, '#0d1a26'); bg.addColorStop(1, '#070d12');
  ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
  for (let i = 0; i < 150; i++) {
    const sx = hash(i, 71) * W, sy = hash(i, 97) * H;
    const tw = reducedMotion ? 0.7 : 0.45 + 0.4 * Math.sin(t / 900 + i * 1.7);
    ctx.fillStyle = `rgba(230,238,248,${0.25 + tw * 0.5})`;
    ctx.fillRect(sx, sy, hash(i, 5) > 0.85 ? 2.2 : 1.3, hash(i, 5) > 0.85 ? 2.2 : 1.3);
  }
  // halo atmosphérique (bleu rivière, DA Chronique vivante)
  const halo = ctx.createRadialGradient(cx, cy, R * 0.96, cx, cy, R * 1.16);
  halo.addColorStop(0, 'rgba(127,200,232,.34)');
  halo.addColorStop(0.55, 'rgba(127,200,232,.13)');
  halo.addColorStop(1, 'rgba(127,200,232,0)');
  ctx.fillStyle = halo;
  ctx.beginPath(); ctx.arc(cx, cy, R * 1.16, 0, 7); ctx.fill();
  // la sphère
  const dragging = activePointers.size > 0;
  const img = sphereCanvas(season, dragging, t);
  ctx.save();
  ctx.globalAlpha = 0.25 + 0.75 * globe.intro;
  ctx.drawImage(img, cx - R, cy - R, R * 2, R * 2);
  ctx.restore();
  ctx.strokeStyle = 'rgba(127,200,232,.5)'; ctx.lineWidth = 1.4;
  ctx.beginPath(); ctx.arc(cx, cy, R, 0, 7); ctx.stroke();
  const proj = m => {
    const ll = { lat: m.lat, lon: m.lon };
    const q = projectLatLon(ll.lat, ll.lon, globe.rot, globe.tilt);
    return { ...q, sx: cx + q.x * R, sy: cy - q.y * R, ll };
  };
  const markers = globeMarkers().map(m => ({ m, p: proj(m) }));
  const cap = markers[0];
  drawTerritoryGlobe(cx, cy, R, proj);
  drawLivingGlobe(cx, cy, R, proj);
  // routes commerciales animées (grands cercles, points qui voyagent)
  ctx.lineCap = 'round';
  for (const { m, p } of markers.slice(1)) {
    const trade = m.kind === 'implantation' || m.tradeDeal || m.allied || m.annexed;
    if (!trade) continue;
    const pts = greatCirclePoints(cap.p.ll, p.ll, 28)
      .map(ll => projectLatLon(ll.lat, ll.lon, globe.rot, globe.tilt));
    ctx.strokeStyle = m.kind === 'implantation' ? 'rgba(233,185,73,.55)' : 'rgba(127,200,232,.5)';
    ctx.lineWidth = 1.8; ctx.setLineDash([5, 5]);
    ctx.beginPath();
    let pen = false;
    for (const q of pts) {
      if (q.z <= 0.02) { pen = false; continue; }
      const sx = cx + q.x * R, sy = cy - q.y * R;
      if (!pen) { ctx.moveTo(sx, sy); pen = true; } else ctx.lineTo(sx, sy);
    }
    ctx.stroke(); ctx.setLineDash([]);
    if (!reducedMotion) {
      const frac = ((t / 5200) + hash(m.name.length, m.pop || 1)) % 1;
      const q = pts[Math.floor(frac * (pts.length - 1))];
      if (q && q.z > 0.05) {
        ctx.fillStyle = '#f2efe3';
        ctx.beginPath(); ctx.arc(cx + q.x * R, cy - q.y * R, 3, 0, 7); ctx.fill();
        ctx.strokeStyle = 'rgba(9,13,8,.7)'; ctx.lineWidth = 1; ctx.stroke();
      }
    }
  }
  // marqueurs + étiquettes par priorité (point 29), masquées au dos
  const priority = m => m.kind === 'capital' ? 0 : m.kind === 'implantation' || m.kind === 'expedition' ? 1
    : m.allied || m.annexed ? 2 : m.relation < -45 ? 3 : 4;
  markers.sort((a, b) => priority(a.m) - priority(b.m) || (b.m.pop || 0) - (a.m.pop || 0));
  let labelsDrawn = 0;
  for (const { m, p } of markers) {
    if (p.z <= 0.04) continue;
    const fade = Math.min(1, p.z * 3);
    const r = Math.max(4.5, Math.min(13, 4 + Math.sqrt(Math.max(1, m.pop)) * 0.05));
    ctx.globalAlpha = fade;
    if (globe.selected === m.name) {
      ctx.strokeStyle = '#e9b949'; ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.arc(p.sx, p.sy, r + 6 + (reducedMotion ? 0 : Math.sin(t / 300) * 1.6), 0, 7); ctx.stroke();
    }
    ctx.fillStyle = 'rgba(9,13,8,.5)';
    ctx.beginPath(); ctx.arc(p.sx + 1.5, p.sy + 2, r, 0, 7); ctx.fill();
    ctx.fillStyle = m.color;
    ctx.beginPath(); ctx.arc(p.sx, p.sy, r, 0, 7); ctx.fill();
    ctx.strokeStyle = 'rgba(9,13,8,.85)'; ctx.lineWidth = 1.6; ctx.stroke();
    ctx.fillStyle = '#141a0c';
    ctx.beginPath(); ctx.arc(p.sx, p.sy, Math.max(1.7, r * 0.34), 0, 7); ctx.fill();
    const showLabel = p.z > 0.3 && (level.id === 'continent' || m.kind !== 'voisin'
      || m.allied || m.annexed || m.relation < -45 || globe.selected === m.name);
    if (showLabel && labelsDrawn < (W < 560 ? 7 : 12)) {
      labelsDrawn++;
      labelPill(m.kind === 'capital' ? `👑 ${m.name}` : m.kind === 'expedition' ? `⛵ ${m.name}` : m.name, p.sx, m.kind === 'voisin' ? p.sy + r + 18 : p.sy - r - 8, { size: 12 });
    }
    ctx.globalAlpha = 1;
  }
  // Noms des continents : chaque terre visible est un vrai lieu.
  ctx.font = 'italic 600 15px Georgia, serif';
  ctx.textAlign = 'center';
  for (const cont of planet().continents) {
    const q = projectLatLon(cont.lat, cont.lon, globe.rot, globe.tilt);
    if (q.z < 0.58) continue;
    ctx.fillStyle = `rgba(242,239,227,${0.28 + q.z * 0.42})`;
    ctx.fillText(cont.capital ? `Continent de ${colonyName}` : cont.name,
      cx + q.x * R, cy - q.y * R - R * 0.22);
  }
  // légende sobre
  ctx.font = 'italic 700 13px Georgia, serif'; ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(220,238,248,.66)';
  const legendY = Math.min(H - 58, cy + R + 34);
  ctx.fillText(isCapitalFocus()
    ? (level.id === 'continent' ? `Continent de ${colonyName} — glisse pour pivoter la planète`
      : `Planète de ${colonyName} — pivote, puis zoome sur n’importe quel continent`)
    : `📍 ${focus.name || 'Ailleurs'} — zoome pour y descendre, ⌂ pour la capitale`, cx, legendY);
  drawMinimap(t);
  updateScaleBadge();
}

// Atlas de foule (point 27) : sprites par métier/sexe/phase, retournement
// selon direction, échantillon tournant, notables toujours visibles.
const agentSpriteCache = new Map();
function agentSprite(a, phaseBucket) {
  const child = a.age < 14;
  const key = [a.job, a.sex, child ? 'e' : 'a', a.sick > 0 ? 'm' : 's', phaseBucket, a.id % 4].join(':');
  if (!agentSpriteCache.has(key)) {
    const cv = document.createElement('canvas'); cv.width = 72; cv.height = 84;
    const g = cv.getContext('2d');
    drawAgent(g, 36, 78, 2.4, { ...a, id: a.id % 4 }, phaseBucket * 420, 0);
    agentSpriteCache.set(key, cv);
    if (agentSpriteCache.size > 180) agentSpriteCache.delete(agentSpriteCache.keys().next().value);
  }
  return agentSpriteCache.get(key);
}
function drawAgentSprite(a, t, u) {
  const p = worldToScreen(a.x, a.y);
  const moving = Math.hypot((a.tx ?? a.x) - a.x, (a.ty ?? a.y) - a.y) > 0.004 && speed > 0;
  const phase = moving && motionScale() ? Math.floor((t / 180 + a.id) % 3) : 0;
  const img = agentSprite(a, phase);
  const h = Math.max(15, Math.min(34, u * 0.034)) * (a.age < 14 ? 0.72 : 1);
  const w = h * 72 / 84;
  const dir = (a.tx ?? a.x) < a.x - 0.001 ? -1 : 1;
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.scale(dir, 1);
  ctx.drawImage(img, -w / 2, -h, w, h);
  ctx.restore();
  if (a.role) {
    ctx.fillStyle = '#e9b949';
    ctx.beginPath(); ctx.arc(p.x, p.y - h - 4, 2.6, 0, 7); ctx.fill();
  }
}
// Nuit vedette (point 25) + météo poolée (point 30).
function drawNightAndWeather(t, season, level, night, dawnDusk) {
  if (night > 0.015) {
    ctx.fillStyle = `rgba(8,12,38,${Math.min(0.42, night)})`;
    ctx.fillRect(0, 0, W, H);
    // étoiles + lune après le voile
    for (let i = 0; i < 90; i++) {
      const x = hash(i, 131) * W, y = hash(i, 149) * H * 0.72;
      ctx.fillStyle = `rgba(238,244,255,${night * (0.35 + hash(i, 7) * 0.65)})`;
      ctx.fillRect(x, y, hash(i, 3) > 0.88 ? 2 : 1.2, hash(i, 3) > 0.88 ? 2 : 1.2);
    }
    const mx = W * (0.16 + simPhase * 0.68), my = H * 0.16;
    ctx.fillStyle = `rgba(242,239,227,${Math.min(0.95, night * 2.4)})`;
    ctx.beginPath(); ctx.arc(mx, my, 15, 0, 7); ctx.fill();
    ctx.fillStyle = 'rgba(8,12,38,.88)';
    ctx.beginPath(); ctx.arc(mx + 7, my - 4, 13, 0, 7); ctx.fill();
    // fenêtres et lampadaires après voile : ils brillent vraiment.
    if ((level.id === 'village' || level.id === 'ville') && isCapitalFocus()) {
      const bounds = viewBounds();
      let drawn = 0;
      for (const b of sim.buildings) {
        if (drawn > 260 || b.x < bounds.x0 || b.x > bounds.x1 || b.y < bounds.y0 || b.y > bounds.y1) continue;
        if (!BUILDINGS[b.type]?.housing && !['temple','universite','theatre','television','marche'].includes(b.type)) continue;
        const p = worldToScreen(b.x, b.y);
        const windows = b.type === 'immeuble' ? 4 + (b.level || 1) * 2 : 2;
        for (let i = 0; i < windows; i++) {
          if (hash(b.x * 91 + i, b.y * 57) < 0.28) continue;
          ctx.fillStyle = `rgba(255,205,90,${Math.min(0.95, night * 2.2)})`;
          ctx.fillRect(p.x - 8 + (i % 4) * 5, p.y - 18 + Math.floor(i / 4) * 7, 2.6, 3.4);
          drawn++;
        }
      }
      // lampadaires le long des avenues
      for (let i = 0; i < 18; i++) {
        const x = 0.42 + i * 0.065, y = WORLD_CENTER.y + (i % 2 ? 0.035 : -0.035);
        const p = worldToScreen(x, y);
        ctx.fillStyle = `rgba(255,214,120,${Math.min(0.9, night * 2)})`;
        ctx.beginPath(); ctx.arc(p.x, p.y - 10, 3, 0, 7); ctx.fill();
        ctx.strokeStyle = 'rgba(30,34,28,.8)'; ctx.lineWidth = 1.4;
        ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x, p.y - 9); ctx.stroke();
      }
    } else {
      // lumières urbaines aux grandes échelles
      for (const spot of [{ x: WORLD_CENTER.x, y: WORLD_CENTER.y, pop: sim.pop },
        ...(sim.settlements || []), ...(sim.neighbors || []).filter(n => n.x !== undefined)]) {
        const p = worldToScreen(spot.x, spot.y);
        const r = Math.max(8, Math.min(42, Math.sqrt(Math.max(1, spot.pop || 1)) * 0.55));
        const glow = ctx.createRadialGradient(p.x, p.y, 1, p.x, p.y, r);
        glow.addColorStop(0, `rgba(255,205,90,${Math.min(0.55, night * 1.5)})`);
        glow.addColorStop(1, 'rgba(255,205,90,0)');
        ctx.fillStyle = glow;
        ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, 7); ctx.fill();
      }
    }
  }
  if (dawnDusk > 0.02) {
    const grad = ctx.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, `rgba(255,138,112,${dawnDusk * 0.20})`);
    grad.addColorStop(0.55, `rgba(233,185,73,${dawnDusk * 0.10})`);
    grad.addColorStop(1, 'rgba(233,185,73,0)');
    ctx.fillStyle = grad; ctx.fillRect(0, 0, W, H);
  }
  // Météo : particules poolées déterministes, gelées en pause/reduced.
  if (!motionScale() || speed === 0 || level.id !== 'village') return;
  const kind = season === 'Hiver' ? 'neige' : season === 'Automne' ? 'feuilles'
    : season === 'Printemps' ? 'pollen' : (sim.drought > 0 ? 'poussiere' : 'pluie-legere');
  const count = kind === 'pluie-legere' ? 34 : 72;
  for (let i = 0; i < count; i++) {
    const speedF = kind === 'neige' ? 0.018 : kind === 'pluie-legere' ? 0.11 : 0.035;
    const x = (hash(i, 31) * W + t * speedF * (0.4 + (i % 5) * 0.12) + Math.sin(t / 700 + i) * 8) % W;
    const y = (hash(i, 47) * H + t * speedF * (kind === 'pluie-legere' ? 2.4 : 0.8) * (0.6 + (i % 3) * 0.25)) % H;
    if (kind === 'neige') { ctx.fillStyle = 'rgba(255,255,255,.82)'; ctx.beginPath(); ctx.arc(x, y, 1.8, 0, 7); ctx.fill(); }
    else if (kind === 'feuilles') { ctx.fillStyle = 'rgba(205,122,54,.72)'; ctx.fillRect(x, y, 4, 2.4); }
    else if (kind === 'pollen') { ctx.fillStyle = 'rgba(255,238,160,.55)'; ctx.beginPath(); ctx.arc(x, y, 1.5, 0, 7); ctx.fill(); }
    else if (kind === 'poussiere') { ctx.fillStyle = 'rgba(233,185,73,.34)'; ctx.fillRect(x, y, 3, 1.6); }
    else { ctx.strokeStyle = 'rgba(180,220,245,.42)'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - 3, y + 9); ctx.stroke(); }
  }
}

// ---------- rendu principal, par échelle ----------
function drawSolarSystem(t) {
  const F = sim.ensureFutureState();
  const sys = F.system;
  const bg = ctx.createRadialGradient(W / 2, H * 0.46, 40, W / 2, H * 0.46, Math.max(W, H) * 0.75);
  bg.addColorStop(0, '#16283a'); bg.addColorStop(0.6, '#0b1622'); bg.addColorStop(1, '#050a10');
  ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
  for (let i = 0; i < 190; i++) {
    const sx = hash(i, 131) * W, sy = hash(i, 149) * H;
    ctx.fillStyle = `rgba(230,238,248,${0.25 + hash(i, 7) * 0.55})`;
    ctx.fillRect(sx, sy, hash(i, 5) > 0.88 ? 2.2 : 1.3, hash(i, 5) > 0.88 ? 2.2 : 1.3);
  }
  const cx = W / 2, cy = W <= 860 ? H * 0.44 : H * 0.5;
  const R = W <= 860 ? Math.min(W * 0.5, H * 0.36) : Math.min(W, H) * 0.44;
  const drift = reducedMotion ? 0 : t / 90000;
  // orbites
  for (const body of [sys.home, ...sys.planets]) {
    ctx.strokeStyle = 'rgba(169,179,155,.28)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.ellipse(cx, cy, R * body.orbit, R * body.orbit * 0.62, 0, 0, 7); ctx.stroke();
  }
  // étoile
  const starR = Math.max(18, R * 0.085);
  const glow = ctx.createRadialGradient(cx, cy, starR * 0.3, cx, cy, starR * 2.6);
  glow.addColorStop(0, 'rgba(255,209,102,.85)'); glow.addColorStop(1, 'rgba(255,209,102,0)');
  ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(cx, cy, starR * 2.6, 0, 7); ctx.fill();
  ctx.fillStyle = sys.star.color; ctx.beginPath(); ctx.arc(cx, cy, starR, 0, 7); ctx.fill();
  labelPill(`☀️ ${sys.star.name}`, cx, cy - starR - 16, { size: 12, color: '#ffd166' });
  const bodyPos = body => {
    const a = (body.angle ?? 0.7) + drift * (1.2 - body.orbit);
    return { x: cx + Math.cos(a) * R * body.orbit, y: cy + Math.sin(a) * R * body.orbit * 0.62, a };
  };
  const drawBody = (body, label, sub) => {
    const p = bodyPos(body);
    const r = Math.max(9, R * 0.045 * (body.size || 0.7));
    ctx.fillStyle = body.color; ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, 7); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.28)'; ctx.beginPath(); ctx.arc(p.x - r * 0.32, p.y - r * 0.32, r * 0.42, 0, 7); ctx.fill();
    ctx.strokeStyle = 'rgba(242,239,227,.55)'; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, 7); ctx.stroke();
    const dx = p.x - cx, dy = p.y - cy, dl = Math.max(1, Math.hypot(dx, dy));
    labelPill(label, p.x + dx / dl * 16, p.y + dy / dl * 16 - r - 6, { size: 11.5, color: '#f2efe3' });
    if (sub) labelPill(sub, p.x + dx / dl * 16, p.y + dy / dl * 16 + r + 10, { size: 10.5, color: '#a9b39b' });
    return { ...p, r };
  };
  const home = drawBody({ ...sys.home, angle: 2.25 }, `🌍 ${colonyName}`, null);
  // lune + satellites + station autour de la planète mère
  const moonA = 0.8 + drift * 6;
  const moonP = { x: home.x + Math.cos(moonA) * R * 0.11, y: home.y + Math.sin(moonA) * R * 0.07 };
  ctx.strokeStyle = 'rgba(207,214,218,.4)'; ctx.setLineDash([3, 5]);
  ctx.beginPath(); ctx.ellipse(home.x, home.y, R * 0.11, R * 0.07, 0, 0, 7); ctx.stroke(); ctx.setLineDash([]);
  ctx.fillStyle = sys.moon.color; ctx.beginPath(); ctx.arc(moonP.x, moonP.y, Math.max(6, R * 0.02), 0, 7); ctx.fill();
  const moonColony = sim.offworldSettlements().find(st => st.bodyId === 'lune');
  labelPill(`🌕 ${moonColony ? moonColony.name : sys.moon.name}`, moonP.x, moonP.y - 18, { size: 10.5, color: '#cfd6da' });
  for (let i = 0; i < Math.min(6, F.satellites || 0); i++) {
    const a = drift * 10 + i * 1.15;
    const sx = home.x + Math.cos(a) * (home.r + 13), sy = home.y + Math.sin(a) * (home.r + 8);
    ctx.fillStyle = '#e9b949'; ctx.fillRect(sx - 2.5, sy - 2.5, 5, 5);
  }
  if (F.station && W > 560) labelPill('🛸 Station orbitale', home.x, home.y + home.r + 30, { size: 10.5, color: '#7fc8e8' });
  const positions = new Map([['maison', home], ['lune', moonP]]);
  for (const planetBody of sys.planets) {
    const surveyed = F.surveyed.includes(planetBody.id);
    const colony = sim.offworldSettlements().find(st => st.bodyId === planetBody.id);
    const p = drawBody(planetBody,
      surveyed || colony ? `🪐 ${planetBody.name}` : '❔',
      colony ? `${colony.name} · ${fmtC(colony.pop)} hab.` : surveyed && W > 560 ? `${Math.round(planetBody.habitability * 100)} % habitable` : null);
    positions.set(planetBody.id, p);
  }
  // missions en route : arcs pointillés or
  for (const mission of F.missions || []) {
    const target = positions.get(mission.bodyId) || home;
    const f = Math.max(0, Math.min(1, (sim.day - mission.startDay) / Math.max(1, mission.days)));
    ctx.strokeStyle = 'rgba(233,185,73,.75)'; ctx.lineWidth = 2; ctx.setLineDash([6, 6]);
    ctx.beginPath(); ctx.moveTo(home.x, home.y);
    ctx.quadraticCurveTo((home.x + target.x) / 2, Math.min(home.y, target.y) - R * 0.16, target.x, target.y);
    ctx.stroke(); ctx.setLineDash([]);
    const mx = (1 - f) * (1 - f) * home.x + 2 * (1 - f) * f * ((home.x + target.x) / 2) + f * f * target.x;
    const my = (1 - f) * (1 - f) * home.y + 2 * (1 - f) * f * (Math.min(home.y, target.y) - R * 0.16) + f * f * target.y;
    ctx.fillStyle = '#f2efe3'; ctx.beginPath(); ctx.arc(mx, my, 4, 0, 7); ctx.fill();
    labelPill(`${MISSION_TYPES[mission.type].icon} ${Math.round(f * 100)} %`, mx, my - 16, { size: 10.5, color: '#e9b949' });
  }
  labelPill('🪐 Système — zoome pour revenir', cx, Math.min(H - 86, cy + R * 0.72), { size: 12, color: '#f2efe3' });
}

function drawMap(t) {
  if (!W) resize();
  const frameStart = performance.now();
  if (systemView) { drawSolarSystem(t); return; }
  if (isGlobeLevel()) {
    drawGlobe(t);
    const dt0 = performance.now() - frameStart;
    perf.frames++; perf.ms += dt0;
    if (t - perf.last > 500) {
      perf.frameMs = perf.ms / Math.max(1, perf.frames);
      perf.fps = Math.round(1000 / Math.max(1, perf.frameMs));
      perf.frames = 0; perf.ms = 0; perf.last = t;
    }
    return;
  }
  const season = sim.season();
  const u = unit();
  const level = scaleLevel();
  const bounds = viewBounds();
  const inView = (x, y, m = 0.1) => x > bounds.x0 - m && x < bounds.x1 + m && y > bounds.y0 - m && y < bounds.y1 + m;
  const far = level.id === 'pays' || level.id === 'continent' || level.id === 'planete';
  // fond océan
  const ocean = ctx.createLinearGradient(0, 0, 0, H);
  ocean.addColorStop(0, '#1c4258'); ocean.addColorStop(0.55, '#24536e'); ocean.addColorStop(1, '#17384c');
  ctx.fillStyle = ocean;
  ctx.fillRect(0, 0, W, H);
  ctx.imageSmoothingEnabled = true;
  // Terrain continu, sans rectangle : fond régional étendu échantillonné
  // dans le champ planétaire, puis cœur détaillé du lieu regardé.
  {
    const etl = worldToScreen(EXT.x0, EXT.y0);
    const ebr = worldToScreen(EXT.x0 + EXT.size, EXT.y0 + EXT.size);
    ctx.drawImage(regionTerrainCanvas(season, true), etl.x, etl.y, ebr.x - etl.x, ebr.y - etl.y);
  }
  const tl = worldToScreen(0, 0), br = worldToScreen(WORLD_W, WORLD_H);
  if (isCapitalFocus()) {
    ctx.drawImage(featheredCapitalCanvas(season), tl.x, tl.y, br.x - tl.x, br.y - tl.y);
    if (far) { ctx.fillStyle = 'rgba(28,66,34,.10)'; ctx.fillRect(tl.x, tl.y, br.x - tl.x, br.y - tl.y); }
    if (!far) ctx.drawImage(roadsLayer(t), tl.x, tl.y, br.x - tl.x, br.y - tl.y);
  } else {
    ctx.drawImage(regionTerrainCanvas(season, false), tl.x, tl.y, br.x - tl.x, br.y - tl.y);
  }
  if (lastSeasonSeen !== season) {
    if (lastSeasonSeen) { previousSeason = lastSeasonSeen; seasonFade = motionScale() ? 1 : 0; }
    lastSeasonSeen = season;
    // Pré-générer les saisons suivantes pendant les temps morts.
    setTimeout(() => { try { terrainCanvas(season); regionTerrainCanvas(season, true); planetTexture(season); } catch {} }, 30);
  }
  if (seasonFade > 0 && previousSeason) {
    ctx.globalAlpha = seasonFade * 0.55;
    ctx.drawImage(isCapitalFocus() ? featheredCapitalCanvas(previousSeason) : regionTerrainCanvas(previousSeason, false), tl.x, tl.y, br.x - tl.x, br.y - tl.y);
    ctx.globalAlpha = 1;
    seasonFade = Math.max(0, seasonFade - 0.018);
  }
  const phase = simPhase % 1;
  const sun = Math.sin((phase - 0.25) * Math.PI * 2);
  const night = Math.max(0, -sun) * (far ? 0.22 : 0.38);
  const dawnDusk = Math.max(0, 1 - Math.abs(sun) * 3.2) * 0.9;

  const lodFade = Math.min(1, Math.abs(u - 520) / 70, Math.abs(u - 235) / 42, Math.abs(u - 105) / 24);
  if (lodFade < 1) ctx.globalAlpha = 0.72 + lodFade * 0.28;
  if (!isCapitalFocus()) {
    drawVisitedRegion(level, season, t, inView);
    if (focus.offworld && !far) {
      // Sol étranger : teinte du corps céleste, ciel étoilé en haut, dôme.
      ctx.fillStyle = 'rgba(10,16,28,.28)'; ctx.fillRect(0, 0, W, H * 0.34);
      for (let i = 0; i < 70; i++) {
        ctx.fillStyle = `rgba(230,238,248,${0.25 + hash(i, 31) * 0.6})`;
        ctx.fillRect(hash(i, 17) * W, hash(i, 23) * H * 0.32, 1.6, 1.6);
      }
      const c = worldToScreen(1, 1);
      ctx.strokeStyle = 'rgba(127,200,232,.55)'; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.arc(c.x, c.y + unit() * 0.22, unit() * 0.52, Math.PI, 0); ctx.stroke();
      labelPill(`🚀 ${focus.name} · ${focus.bodyName || 'hors-planète'}`, c.x, Math.max(64, c.y - unit() * 0.42), { size: 12.5, color: '#7fc8e8' });
    }
  } else if (level.id === 'village') {
    // reflets sur l'eau
    ctx.fillStyle = 'rgba(220,242,255,.5)';
    for (let i = 0; i < 42; i++) {
      const x = hash(i, 41) * WORLD_W;
      const y = riverY(x, sim.worldSeed ?? 0) + Math.sin(t / 700 + i) * 0.012;
      if (!inView(x, y)) continue;
      const p = worldToScreen(x, y);
      ctx.fillRect(p.x, p.y, 7 + hash(i, 3) * 9, 1.8);
    }
    refreshDecorCleared();
    // Tri de profondeur par y (point 30) : décor, merveilles, bâtiments
    // et clusters partagent le même plan au sol.
    const renderables = [];
    for (const d of buildDecor()) {
      if (u < 760 && (d.kind === 'buisson' || d.kind === 'rocher')) continue;
      if (!d.cleared && inView(d.x, d.y)) renderables.push({ y: d.y, kind: 'decor', item: d });
    }
    for (const w of WONDERS) if (inView(w.x, w.y, 0.2)) renderables.push({ y: w.y, kind: 'wonder', item: w });
    for (const b of sim.buildings) if (inView(b.x, b.y, 0.16)) renderables.push({ y: b.y, kind: 'building', item: b });
    for (const n of sim.neighbors) if (n.x !== undefined && n.x >= -1 && n.x <= 3 && inView(n.x, n.y, 0.2)) renderables.push({ y: n.y, kind: 'neighbor', item: n });
    for (const st of sim.settlements || []) if (st.x >= -1 && st.x <= 3 && inView(st.x, st.y, 0.2)) renderables.push({ y: st.y, kind: 'settlement', item: st });
    renderables.sort((a, b) => a.y - b.y);
    let smokeDrawn = 0;
    for (const r of renderables) {
      if (r.kind === 'decor') drawDecor(r.item, season);
      else if (r.kind === 'wonder') drawWonder(r.item, season, t, true);
      else if (r.kind === 'neighbor') drawNeighborCluster(r.item, season, true);
      else if (r.kind === 'settlement') drawSettlementCluster(r.item, season);
      else {
        const b = r.item;
        // ellipse d'emprise + échelle sprite resserrée (point 30)
        const p = worldToScreen(b.x, b.y);
        const f = footprintOf(b.type);
        ctx.fillStyle = 'rgba(8,12,6,.24)';
        ctx.beginPath(); ctx.ellipse(p.x, p.y + 2, f.w * u * 0.62, f.h * u * 0.34, 0, 0, 7); ctx.fill();
        if (b.construction > 0) { drawScaffold(b, season); continue; }
        const levelScale = b.type === 'immeuble' ? 1 + ((b.level || 1) - 1) * 0.16 : 1;
        blitSprite(spriteFor('batiment', b.type, b.variant || 0, season),
          b.x, b.y, f.w * Math.min(2.0, SPRITE_SCALE[b.type] || 1.9) * levelScale);
        if (b.type === 'immeuble' && (b.level || 1) > 1) labelPill(`Niv. ${b.level}`, p.x, p.y - f.h * u * 2.1, { size: 12, color: '#e9b949' });
        if (SMOKE_TYPES.has(b.type) && smokeDrawn < 55 && speed > 0) { drawSmoke(b, t); smokeDrawn++; }
      }
    }
    // Foule atlas, échantillon tournant, notables toujours visibles.
    const maxAgents = u >= 900 ? 420 : 260;
    const strideA = Math.max(1, Math.floor(sim.agents.length / maxAgents));
    const offset = strideA > 1 ? Math.floor(t / 1600) % strideA : 0;
    const notableIds = new Set(sim.agents.filter(a => a.role).map(a => a.id));
    for (const pr of sim.prodigies || []) notableIds.add(pr.agentId);
    for (const party of sim.parties || []) notableIds.add(party.leaderId);
    for (let i = 0; i < sim.agents.length; i++) {
      if ((i + offset) % strideA !== 0 && !notableIds.has(sim.agents[i].id)) continue;
      const a = sim.agents[i];
      if (inView(a.x, a.y, 0.04)) drawAgentSprite(a, t, u);
    }
  } else if (level.id === 'ville') {
    // blocs LOD triés par profondeur, culling strict
    const visible = sim.buildings.filter(b => inView(b.x, b.y, 0.14));
    visible.sort((a, b) => a.y - b.y);
    for (const b of visible) drawBuildingLOD(b, season);
    for (const w of WONDERS) if (inView(w.x, w.y, 0.2)) drawWonder(w, season, t, false);
    for (const n of sim.neighbors) if (n.x !== undefined && n.x >= -1 && n.x <= 3 && inView(n.x, n.y, 0.2)) drawNeighborCluster(n, season, false);
    for (const s of sim.settlements || []) if (s.x >= -1 && s.x <= 3 && inView(s.x, s.y, 0.2)) drawSettlementCluster(s, season);
    // habitants en points sobres (flux de la ville)
    let drawn = 0;
    const maxDots = W < 560 ? 90 : 170;
    const stride = Math.max(1, Math.floor(sim.agents.length / maxDots));
    for (let i = 0; i < sim.agents.length && drawn < maxDots; i += stride) {
      const a = sim.agents[i];
      if (!inView(a.x, a.y, 0.02)) continue;
      const p = worldToScreen(a.x, a.y);
      ctx.fillStyle = { agriculteur: '#bfea3c', marchand: '#e9b949', savant: '#7fc8e8',
        chercheur: '#7fc8e8', pretre: '#f2efe3', garde: '#a8aeb8' }[a.job] || 'rgba(242,239,227,.62)';
      ctx.beginPath(); ctx.arc(p.x, p.y, 1.7, 0, 7); ctx.fill();
      drawn++;
    }
    // étiquettes de quartiers sobres
    for (const d of districtRows().slice(0, W < 560 ? 2 : 5)) {
      if (d.buildings < 5 || !inView(d.cx, d.cy)) continue;
      const p = worldToScreen(d.cx, d.cy);
      labelPill(`${d.name} · ${d.character}`, p.x, p.y - 26, { size: 11.5, bg: 'rgba(9,13,8,.52)' });
    }
  } else {
    // pays / continent / planète : territoire, routes, implantations
    drawFrontierAndRoutes(level);
    // tache urbaine de la capitale + semis de bâtiments (échantillonné)
    const cap = worldToScreen(WORLD_CENTER.x, WORLD_CENTER.y);
    const urbanR = Math.max(9, Math.min(0.36, 0.05 + Math.sqrt(sim.buildings.length) * 0.011)) * u;
    const glow = ctx.createRadialGradient(cap.x, cap.y, 2, cap.x, cap.y, urbanR);
    glow.addColorStop(0, 'rgba(240,230,200,.55)');
    glow.addColorStop(0.7, 'rgba(230,220,196,.28)');
    glow.addColorStop(1, 'rgba(230,220,196,0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(cap.x, cap.y, urbanR, 0, 7); ctx.fill();
    if (level.id === 'pays') {
      ctx.fillStyle = 'rgba(242,239,227,.8)';
      const stride = Math.max(1, Math.floor(sim.buildings.length / 500));
      for (let i = 0; i < sim.buildings.length; i += stride) {
        const b = sim.buildings[i];
        const p = worldToScreen(b.x, b.y);
        ctx.fillRect(p.x - 1.2, p.y - 1.2, 2.4, 2.4);
      }
    }
    const sober = level.id !== 'pays';
    drawSettlementMarker(WORLD_CENTER.x, WORLD_CENTER.y, sim.pop, '#bfea3c',
      colonyName, sober ? null : `${fmtC(sim.pop)} hab.`, false, sober ? -16 : 0);
    for (const s of sim.settlements || []) {
      if (s.x < -2 || s.x > 4 || s.y < -2 || s.y > 4) continue;
      drawSettlementMarker(s.x, s.y, s.pop, '#e9b949', s.name, sober ? null : `${fmtC(s.pop)} hab.`);
    }
    for (const n of sim.neighbors || []) {
      if (n.x === undefined || n.x < -2 || n.x > 4 || n.y < -2 || n.y > 4) continue;
      const tag = n.annexed ? 'annexée' : n.allied ? 'alliée' : `${fmtC(n.pop)} hab.`;
      const showName = level.id !== 'planete' || n.allied || n.annexed || n.relation < -45;
      drawSettlementMarker(n.x, n.y, n.pop, relationColor(n), showName ? n.name : null, sober ? null : tag, level.id !== 'planete');
    }
    if (level.id !== 'pays') {
      // étiquettes sobres des grandes étendues
      const oceanP = worldToScreen(-1.55, 2.35);
      ctx.font = 'italic 700 13px Georgia, serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(220,238,248,.62)';
      ctx.fillText('Océan des Brumes', oceanP.x, oceanP.y);
      const landP = worldToScreen(1, -2.3);
      ctx.fillStyle = 'rgba(242,239,227,.5)';
      ctx.fillText(`Continent de ${colonyName}`, landP.x, landP.y);
      // barre d'échelle (1 unité monde ≈ 400 km)
      const barPx = 110;
      const km = Math.round(barPx / u * 400 / 50) * 50;
      const bx = 16, by = 42;
      ctx.strokeStyle = 'rgba(242,239,227,.85)';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(bx, by); ctx.lineTo(bx + barPx, by);
      ctx.moveTo(bx, by - 5); ctx.lineTo(bx, by + 5);
      ctx.moveTo(bx + barPx, by - 5); ctx.lineTo(bx + barPx, by + 5);
      ctx.stroke();
      ctx.font = '700 11.5px sans-serif';
      ctx.textAlign = 'left';
      ctx.fillStyle = 'rgba(242,239,227,.9)';
      ctx.fillText(`≈ ${fmtC(km)} km`, bx, by + 22);
    }
  }

  ctx.globalAlpha = 1;
  if (isCapitalFocus() && !far) drawLivingLocal(CAPITAL_CENTER, level);
  if (!isCapitalFocus() && !far) drawLivingLocal(focus, level);
  drawNightAndWeather(t, season, level, night, dawnDusk);
  drawJuice();
  if (placing && pointerPos && (isCapitalFocus() || focus.kind === 'implantation')) drawGhost(season);
  drawMinimap(t);
  updateScaleBadge();
  const dt = performance.now() - frameStart;
  perf.frames++; perf.ms += dt;
  if (t - perf.last > 500) {
    perf.frameMs = perf.ms / Math.max(1, perf.frames);
    perf.fps = Math.round(1000 / Math.max(1, perf.frameMs));
    perf.frames = 0; perf.ms = 0; perf.last = t;
  }
}
// Rendu d'une région visitée hors capitale : décor du biome, ville ou
// colonie au centre, lieux voisins convertis en coordonnées locales.
function drawVisitedRegion(level, season, t, inView) {
  const u = unit();
  const far = level.id === 'pays' || level.id === 'continent' || level.id === 'planete';
  if (!far) {
    for (const d of regionDecor()) {
      if (u < 760 && (d.kind === 'buisson' || d.kind === 'rocher')) continue;
      if (inView(d.x, d.y)) drawDecor(d, season);
    }
  }
  // Lieux du monde projetés dans la région regardée.
  const locals = [];
  for (const pl of allPlaces().filter(x => focus.offworld ? x.id === focus.id : !x.offworld)) {
    const lp = focus.offworld ? { x: 1, y: 1 } : latLonToLocal(focus, pl.lat, pl.lon);
    if (lp.x < -2.4 || lp.x > 4.4 || lp.y < -2.4 || lp.y > 4.4) continue;
    locals.push({ ...pl, lx: lp.x, ly: lp.y });
  }
  if (far) {
    drawTerritoryLocal(focus, level);
    // Routes entre lieux visibles de la région.
    ctx.strokeStyle = 'rgba(242,239,227,.30)';
    ctx.lineWidth = 1.4;
    ctx.setLineDash([5, 5]);
    for (const pl of locals) {
      if (Math.hypot(pl.lx - 1, pl.ly - 1) < 0.05 || !inView(pl.lx, pl.ly, 0.25)) continue;
      const a = worldToScreen(1, 1), b = worldToScreen(pl.lx, pl.ly);
      ctx.beginPath(); ctx.moveTo(a.x, a.y);
      ctx.quadraticCurveTo((a.x + b.x) / 2, (a.y + b.y) / 2 - 18, b.x, b.y);
      ctx.stroke();
    }
    ctx.setLineDash([]);
    for (const pl of locals) {
      if (!inView(pl.lx, pl.ly, 0.12)) continue;
      drawSettlementMarker(pl.lx, pl.ly, pl.pop || 100, pl.color,
        pl.name, pl.kind === 'voisin' ? relationTag(pl) : null, true);
    }
    const cont = planet().continents[focus.continentId];
    const label = focus.name || (cont?.name) || 'Terres lointaines';
    const p = worldToScreen(1, 0.18);
    ctx.font = 'italic 600 17px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(242,239,227,.62)';
    ctx.fillText(cont && !cont.capital ? cont.name : label, p.x, Math.max(70, p.y));
  } else {
    // Au sol : le lieu visité devient un vrai village/ville dessiné.
    if (focus.kind === 'voisin') {
      drawNeighborCluster({ ...focus, x: 1, y: 1, pop: focus.pop || 300 }, season, level.id === 'village');
    } else if (focus.kind === 'implantation') {
      drawTerritoryLocal(focus, level);
      const st = sim.settlementById(focus.id) || (sim.settlements || []).find(x => x.name === focus.name);
      if (st?.buildings?.length) {
        const sorted = [...st.buildings].sort((a, b) => a.y - b.y);
        for (const b of sorted) {
          if (!inView(b.x, b.y, 0.16)) continue;
          const bp = worldToScreen(b.x, b.y), bf = footprintOf(b.type);
          ctx.fillStyle = 'rgba(8,12,6,.24)';
          ctx.beginPath(); ctx.ellipse(bp.x, bp.y + 2, bf.w * u * 0.62, bf.h * u * 0.34, 0, 0, 7); ctx.fill();
          if (b.construction > 0) drawScaffold(b, season);
          else if (level.id === 'village') blitSprite(spriteFor('batiment', b.type, b.variant || 0, season),
            b.x, b.y, bf.w * Math.min(2.0, SPRITE_SCALE[b.type] || 1.9));
          else drawBuildingLOD(b, season);
        }
        labelPill(`🏡 ${st.name} · ${fmtC(st.pop)} hab. · ${st.buildings.length} bâtiments`,
          worldToScreen(1, 1).x, worldToScreen(1, 1).y - 64, { size: 12, color: '#e9b949' });
      } else drawSettlementCluster({ ...focus, x: 1, y: 1, pop: focus.pop || 36 }, season);
    } else {
      const p = worldToScreen(1, 1);
      const terr = terrainAtLatLon(planet(), focus.lat, focus.lon);
      labelPill(terr.type === 'eau' ? '🌊 Plein océan' : `📍 ${focus.name || 'Terres inconnues'} — lieu libre`,
        p.x, p.y - 30, { size: 12.5, color: '#e9b949' });
      if (terr.type !== 'eau' && terr.type !== 'glace') {
        labelPill('Monde → Coloniser ce lieu', p.x, p.y + 4, { size: 11.5 });
      }
    }
    for (const pl of locals) {
      if (Math.hypot(pl.lx - 1, pl.ly - 1) < 0.08 || !inView(pl.lx, pl.ly, 0.2)) continue;
      if (pl.kind === 'voisin') drawNeighborCluster({ ...pl, x: pl.lx, y: pl.ly }, season, false);
      else if (pl.kind === 'implantation') drawSettlementCluster({ ...pl, x: pl.lx, y: pl.ly }, season);
    }
  }
}
function relationTag(n) {
  return n.annexed ? 'annexée' : n.allied ? 'alliée 🤝' : n.tradeDeal ? 'commerce ⚖️' : null;
}
function drawWonder(w, season, t, detailed) {
  const u = unit();
  const st = sim.wonders[w.id];
  const p = worldToScreen(w.x, w.y);
  if (!st) {
    const fw = WONDER_FOOTPRINT.w * u, fh = WONDER_FOOTPRINT.h * u;
    ctx.strokeStyle = 'rgba(233,185,73,.17)'; ctx.lineWidth = 1.6; ctx.setLineDash([7, 6]);
    ctx.strokeRect(p.x - fw / 2, p.y - fh / 2, fw, fh);
    ctx.setLineDash([]);
    if (u > 760) labelPill(`✦ ${w.name}`, p.x, p.y - fh / 2 - 8, { size: 11.5, color: '#e9b949' });
  } else if (!st.built) {
    blitSprite(spriteFor('merveille', w.id, 0, season), w.x, w.y, WONDER_FOOTPRINT.w * 2.4, 0.9);
    ctx.fillStyle = 'rgba(20,26,18,.45)';
    const fw = WONDER_FOOTPRINT.w * u * 2.2;
    ctx.fillRect(p.x - fw / 2, p.y - fw * 0.92, fw, fw * 0.92 * (1 - st.progress));
    ctx.strokeStyle = 'rgba(150,118,78,.9)'; ctx.lineWidth = 2.4;
    for (const dx of [-0.62, 0.62]) {
      ctx.beginPath(); ctx.moveTo(p.x + dx * fw * 0.5, p.y); ctx.lineTo(p.x + dx * fw * 0.5, p.y - fw * 0.85); ctx.stroke();
    }
    labelPill(`🏗️ ${w.name} ${Math.round(st.progress * 100)} %`, p.x, p.y + 26, { size: 11.5, color: '#e9b949' });
  } else {
    if (detailed) {
      const glow = 0.5 + Math.sin(t / 700) * 0.2;
      ctx.fillStyle = `rgba(233,185,73,${glow * 0.16})`;
      ctx.beginPath(); ctx.arc(p.x, p.y - WONDER_FOOTPRINT.h * u, WONDER_FOOTPRINT.w * u * 1.15, 0, 7); ctx.fill();
    }
    blitSprite(spriteFor('merveille', w.id, 0, season), w.x, w.y, WONDER_FOOTPRINT.w * (detailed ? 2.4 : 1.7));
  }
}
function drawNeighborCluster(n, season, detailed) {
  const houses = Math.max(3, Math.min(9, Math.round(Math.sqrt(n.pop) / 2)));
  for (let i = 0; i < houses; i++) {
    const hx = n.x + Math.cos(i * 2.4) * 0.055 * (1 + (i % 3) * 0.4);
    const hy = n.y + Math.sin(i * 2.4) * 0.045 * (1 + (i % 3) * 0.4);
    if (detailed) blitSprite(spriteFor('batiment', i % 3 === 0 ? 'maison' : 'hutte', i % 3, season), hx, hy, 0.085);
    else drawBuildingLOD({ type: i % 3 === 0 ? 'maison' : 'hutte', x: hx, y: hy, construction: 0 }, season);
  }
  const p = worldToScreen(n.x, n.y);
  const tag = n.annexed ? 'annexée' : n.allied ? 'alliée 🤝' : `${fmtC(n.pop)} hab.`;
  labelPill(detailed ? `${n.name} · ${tag}` : n.name, p.x, p.y - (detailed ? 52 : 34),
    { size: 11.5, color: relationColor(n) === '#ff8a70' ? '#ffb9a8' : 'rgba(242,239,227,.95)' });
}
function drawSettlementCluster(s, season) {
  const houses = Math.max(4, Math.min(10, Math.round(Math.sqrt(s.pop) / 2.2)));
  for (let i = 0; i < houses; i++) {
    const hx = s.x + Math.cos(i * 2.1) * 0.05 * (1 + (i % 3) * 0.38);
    const hy = s.y + Math.sin(i * 2.1) * 0.042 * (1 + (i % 3) * 0.38);
    if (unit() >= 520) blitSprite(spriteFor('batiment', i % 3 === 0 ? 'maison' : 'hutte', i % 3, season), hx, hy, 0.082);
    else drawBuildingLOD({ type: i % 3 === 0 ? 'maison' : 'hutte', x: hx, y: hy, construction: 0 }, season);
  }
  const p = worldToScreen(s.x, s.y);
  labelPill(unit() >= 520 ? `🏡 ${s.name} · ${fmtC(s.pop)} hab.` : `🏡 ${s.name}`, p.x, p.y - 40, { size: 11.5, color: '#e9b949' });
}
function drawGhost(season) {
  const u = unit();
  const check = placementCheckCurrent(placing, pointerPos.x, pointerPos.y);
  const afford = canBuildCurrent(placing);
  const ok = check.ok && afford;
  const f = footprintOf(placing);
  const p = worldToScreen(pointerPos.x, pointerPos.y);
  const fw = Math.max(14, f.w * u), fh = Math.max(11, f.h * u);
  ctx.fillStyle = ok ? 'rgba(191,234,60,.22)' : 'rgba(255,138,112,.24)';
  ctx.fillRect(p.x - fw / 2, p.y - fh / 2, fw, fh);
  if (u >= 300) {
    blitSprite(spriteFor('batiment', placing, 0, season), pointerPos.x, pointerPos.y,
      f.w * (SPRITE_SCALE[placing] || 2.15), 0.88);
  }
  ctx.strokeStyle = ok ? '#bfea3c' : '#ff8a70';
  ctx.lineWidth = 2.6;
  ctx.setLineDash(ok ? [] : [7, 5]);
  ctx.strokeRect(p.x - fw / 2, p.y - fh / 2, fw, fh);
  ctx.setLineDash([]);
  const reason = afford ? check.reason : (buildBlockReasonCurrent(placing) || 'Ressources insuffisantes');
  const label = ok ? `✓ ${BUILDINGS[placing].name}` : `✕ ${reason}`;
  labelPill(label, p.x, Math.max(34, p.y - fh / 2 - 16),
    { size: 12.5, color: ok ? '#bfea3c' : '#ffb9a8', bg: 'rgba(9,13,8,.88)' });
  const placingEl = $('#placingText');
  if (placingEl) {
    const txt = ok
      ? `${BUILDINGS[placing].name} · ${costText(sim.costOf(placing))}`
      : `${BUILDINGS[placing].name} : ${reason}`;
    if (placingEl.textContent !== txt) placingEl.textContent = txt;
  }
}

// ---------- mini-carte ----------
let minimapAt = 0;
function drawMinimap(t) {
  const cv = $('#minimap');
  if (!cv || W <= 860 || getComputedStyle(cv).display === 'none') return;
  const lvl = scaleLevel().id;
  cv.style.display = (lvl === 'continent' || lvl === 'planete') ? 'none' : '';
  if (t - minimapAt < 160 || gestureActive) return;
  minimapAt = t;
  const g = cv.getContext('2d');
  const S = cv.width;
  g.drawImage(isCapitalFocus() ? terrainCanvas(sim.season()) : regionTerrainCanvas(sim.season(), false), 0, 0, S, S);
  const px = x => x / WORLD_W * S, py = y => y / WORLD_H * S;
  g.fillStyle = 'rgba(242,239,227,.9)';
  const stride = Math.max(1, Math.floor(sim.buildings.length / 700));
  if (!isCapitalFocus()) {
    g.fillStyle = '#e9b949';
    g.beginPath(); g.arc(S / 2, S / 2, 4.5, 0, 7); g.fill();
    const b = viewBounds(0);
    g.strokeStyle = '#bfea3c'; g.lineWidth = 2;
    const x0 = px(Math.max(0, b.x0)), y0 = py(Math.max(0, b.y0));
    const x1 = px(Math.min(WORLD_W, b.x1)), y1 = py(Math.min(WORLD_H, b.y1));
    if (x1 - x0 < S - 2 || y1 - y0 < S - 2) g.strokeRect(x0, y0, x1 - x0, y1 - y0);
    return;
  }
  for (let i = 0; i < sim.buildings.length; i += stride) {
    const b = sim.buildings[i];
    g.fillRect(px(b.x) - 1, py(b.y) - 1, 2.4, 2.4);
  }
  g.fillStyle = '#e9b949';
  for (const w of WONDERS) { g.beginPath(); g.arc(px(w.x), py(w.y), 3, 0, 7); g.fill(); }
  for (const s of sim.settlements || []) { g.beginPath(); g.arc(px(s.x), py(s.y), 4, 0, 7); g.fill(); }
  g.fillStyle = '#7fc8e8';
  for (const n of sim.neighbors) {
    if (n.x === undefined || n.x < 0 || n.x > 2 || n.y < 0 || n.y > 2) continue;
    g.beginPath(); g.arc(px(n.x), py(n.y), 3.4, 0, 7); g.fill();
  }
  const b = viewBounds(0);
  g.strokeStyle = '#bfea3c'; g.lineWidth = 2;
  const x0 = px(Math.max(0, b.x0)), y0 = py(Math.max(0, b.y0));
  const x1 = px(Math.min(WORLD_W, b.x1)), y1 = py(Math.min(WORLD_H, b.y1));
  if (x1 - x0 < S - 2 || y1 - y0 < S - 2) g.strokeRect(x0, y0, x1 - x0, y1 - y0);
}

// ---------- inspecteur : toucher la carte pour rencontrer / inspecter ----------
const ROLE_LABELS = {
  universite: 'Recteur de l’université', laboratoire: 'Directeur du laboratoire',
  theatre: 'Directeur du théâtre', television: 'Voix de la télévision',
  parti: 'Chef de parti', conseil: 'Conseiller de la cité',
};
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
function showInspector(html) {
  const box = $('#inspector');
  box.innerHTML = `<button class="close" aria-label="Fermer">✕</button>` + html;
  box.hidden = false;
  box.querySelector('.close').onclick = () => { box.hidden = true; inspectedBuilding = null; };
  box.querySelectorAll('[data-goto]').forEach(b => b.onclick = () => {
    tab = b.dataset.goto;
    if (b.dataset.sub) subTab[tab] = b.dataset.sub;
    box.hidden = true;
    renderPanel();
    openSheet('half');
  });
  const up = box.querySelector('[data-upgrade]');
  if (up) up.onclick = () => {
    if (inspectedBuilding && sim.upgradeBuilding(inspectedBuilding)) {
      sfx.build();
      toast(inspectedBuilding.upgradingLevel
        ? `🏗️ Densification lancée : niveau ${inspectedBuilding.upgradingLevel}`
        : `🏗️ Amélioration lancée : ${BUILDINGS[inspectedBuilding.upgradingTo].name}`);
      burst(inspectedBuilding.x, inspectedBuilding.y, '#e9b949', 18);
      box.hidden = true;
      renderHUD(); renderPanel(true); save();
    } else { sfx.error(); toast(sim.upgradeBlockReason(inspectedBuilding) || 'Amélioration impossible'); }
  };
  const person = box.querySelector('[data-person]');
  if (person) person.onclick = () => {
    selectedPersonId = +person.dataset.person;
    tab = 'peuple'; peoplePage = 0;
    renderPanel();
    openSheet('half');
  };
  box.querySelectorAll('[data-visit-name]').forEach(b => b.onclick = () => {
    const place = allPlaces().find(pl => pl.name === b.dataset.visitName);
    if (place) { goToPlace(place, 'ville'); box.hidden = true; sfx.click(); toast(`📍 ${place.name} — zoome jusqu’au sol, ⌂ pour la capitale`); }
  });
  box.querySelectorAll('[data-build-place]').forEach(b => b.onclick = () => {
    buildTargetId = b.dataset.buildPlace;
    const st = sim.settlementById(buildTargetId);
    if (st) goToPlace({ ...st, kind: 'implantation' }, 'ville');
    tab = 'construire'; box.hidden = true; renderPanel(); openSheet('half'); sfx.click();
  });
  box.querySelectorAll('[data-colonize]').forEach(b => b.onclick = () => {
    const [lat, lon] = b.dataset.colonize.split(',').map(Number);
    box.hidden = true;
    colonizeAt(lat, lon);
  });
  const center = box.querySelector('[data-center]');
  if (center) center.onclick = () => {
    const [x, y] = center.dataset.center.split(',').map(Number);
    cam.x = x; cam.y = y; clampCam(); sfx.click();
  };
}
function inspectPerson(a) {
  const rep = sim.eventState.memory.reputations[a.id];
  const partner = sim.agents.find(p => p.id === a.partner);
  const scores = sim.talentScores ? sim.talentScores(a) : {};
  const best = Object.entries(scores).sort((x, y) => y[1] - x[1])[0];
  showInspector(`
    <h4>${a.sex === 'f' ? '♀' : '♂'} ${esc(a.name)}</h4>
    <p>${JOB_NAMES[a.job]} · ${Math.floor(a.age)} ans · trait ${a.trait}${a.faith ? ' · ✦ ' + esc(a.faith) : ''}</p>
    ${a.role ? `<p>👑 <b>${ROLE_LABELS[a.role] || a.role}</b></p>` : ''}
    ${best ? `<p class="muted">Talent dominant : <b>${TALENT_NAMES[best[0]]}</b> (${Math.round(best[1])})</p>` : ''}
    <p class="muted">Moral ${Math.round(a.mood)}% · santé ${Math.round(a.health)}% · éducation ${a.education.toFixed(1)}/10 · richesse ${Math.round(a.wealth)}</p>
    ${partner ? `<p class="muted">Conjoint${a.sex === 'f' ? 'e' : ''} de ${esc(partner.name)}${a.children ? ` · ${a.children} enfant${a.children > 1 ? 's' : ''}` : ''}</p>` : ''}
    ${rep && rep.label ? `<p>⭐ Réputation : ${esc(rep.label)}</p>` : ''}
    ${a.sick > 0 ? '<p>🤒 Malade en ce moment</p>' : ''}
    <p class="muted">💭 ${thoughtsOf(a).join(' · ')}</p>
    <button data-center="${a.x},${a.y}">🎯 Centrer</button>
    <button data-person="${a.id}">Voir sa fiche et le nommer</button>`);
}
function inspectBuilding(b) {
  inspectedBuilding = b;
  const def = BUILDINGS[b.type];
  const workers = def.job ? sim.agents.filter(a => a.job === def.job).length : 0;
  const target = UPGRADES[b.type] || (b.type === 'immeuble' && (b.level || 1) < 5 ? 'immeuble' : null);
  const prog = constructionProgress(b);
  showInspector(`
    <h4>${def.icon} ${def.name}${b.type === 'immeuble' ? ` · niveau ${b.level || 1}` : ''}${b.upgradingTo ? ` → ${BUILDINGS[b.upgradingTo].name}` : b.upgradingLevel ? ` → niveau ${b.upgradingLevel}` : ''}</h4>
    <p>${esc(def.desc)}</p>
    ${b.construction > 0 ? `<p>🏗️ Chantier : <b>${Math.round(prog * 100)} %</b> · encore ~${Math.ceil(b.construction)} jours</p>${bar(prog * 100)}` : ''}
    <p class="muted">
      ${def.housing ? `${Math.round(def.housing * (1 + Math.max(0, (b.level || 1) - 1) * 0.85))} places de logement · ` : ''}
      ${def.jobs ? `${workers} ${JOB_NAMES[def.job].toLowerCase()}s dans la cité · ` : ''}
      ${def.service ? `service ${def.service} pour ~${fmtC(def.serviceCap)} hab. · ` : ''}
      entretien ${fmtFr(def.upkeep, 3)}/jour</p>
    <button data-center="${b.x},${b.y}">🎯 Centrer</button>
    ${target && b.construction <= 0 ? `
      <button data-upgrade ${sim.canUpgrade(b) ? '' : 'disabled'}>
        ⬆️ ${b.type === 'immeuble' ? `Densifier au niveau ${(b.level || 1) + 1}` : `Améliorer en ${BUILDINGS[target].name.toLowerCase()}`} (${costText(sim.upgradeCostOf(b))})</button>
      ${sim.canUpgrade(b) ? '' : `<p class="blocked">${esc(sim.upgradeBlockReason(b))}</p>`}` : ''}`);
}
canvas.addEventListener('click', e => {
  if (pendingGrandProject && !dragged) {
    const type = pendingGrandProject; pendingGrandProject = null;
    let geo = null;
    if (isGlobeLevel()) {
      const rect = canvas.getBoundingClientRect();
      const { cx, cy, R } = globeGeometry();
      const ll = inverseProject((e.clientX - rect.left - cx) / R,
        (cy - (e.clientY - rect.top)) / R, globe.rot, globe.tilt);
      geo = ll && Number.isFinite(ll.lat) ? ll : { lat: focus.lat, lon: focus.lon };
    } else {
      const rect = canvas.getBoundingClientRect();
      const w = screenToWorld(e.clientX - rect.left, e.clientY - rect.top);
      geo = localToLatLon(focus, w.x, w.y);
    }
    const res = sim.launchGrandProject(type, { lat: geo.lat, lon: geo.lon, x: cam.x, y: cam.y });
    if (res.ok) { toast(`${GRAND_PROJECTS[type].icon} Grand projet lancé à l’emplacement choisi : ${res.project.name}`); sfx.objective(); }
    else { toast(res.reasons.join(' ')); sfx.error(); }
    tab = 'construire'; subTab.construire = 'projets';
    renderHUD(); renderPanel(); openSheet('half'); save();
    return;
  }
  if (placing || dragged) { dragged = false; return; }
  const r = canvas.getBoundingClientRect();
  if (isGlobeLevel()) {
    const px = e.clientX - r.left, py = e.clientY - r.top;
    const { cx, cy, R } = globeGeometry();
    let best = null, bestD = 52; // cible tactile généreuse
    for (const m of globeMarkers()) {
      const q = projectLatLon(m.lat, m.lon, globe.rot, globe.tilt);
      if (q.z <= 0.04) continue;
      const d = Math.hypot(cx + q.x * R - px, cy - q.y * R - py);
      if (d < bestD) { bestD = d; best = m; }
    }
    if (best) {
      globe.selected = best.name;
      const km = Math.round(distanceKm(CAPITAL_CENTER, best));
      showInspector(`
        <h4>${best.kind === 'capital' ? '👑' : best.kind === 'implantation' ? '🏡' : best.kind === 'expedition' ? '⛵' : '🌐'} ${esc(best.name)}</h4>
        <p>${fmtC(best.pop)} habitants${best.continentName ? ` · ${esc(best.continentName)}` : ''}${km > 60 ? ` · ${fmtC(km)} km de la capitale` : ''}${best.kind === 'voisin' ? ` · relations ${Math.round(best.relation)}${best.allied ? ' · alliée 🤝' : ''}${best.annexed ? ' · annexée' : ''}${best.tradeDeal ? ' · accord commercial' : ''}` : ''}${best.kind === 'expedition' ? ` · arrivée dans ${best.arriveIn} jours` : ''}</p>
        ${best.kind !== 'expedition' ? `<button data-visit-name="${esc(best.name)}">📍 Descendre là-bas (zoom jusqu’au sol)</button>` : ''}
        <button data-goto="monde">Ouvrir le Monde (diplomatie, colonies)</button>`);
      sfx.click();
    } else {
      globe.selected = null;
      const ll = inverseProject((px - cx) / R, (cy - py) / R, globe.rot, globe.tilt);
      if (ll) {
        const terr = terrainAtLatLon(planet(), ll.lat, ll.lon);
        const cont = planet().continents[terr.continentId];
        const contName = cont ? (cont.capital ? `Continent de ${colonyName}` : cont.name) : 'Océan';
        const km = Math.round(distanceKm(CAPITAL_CENTER, ll));
        showInspector(`
          <h4>📍 ${esc(contName)}</h4>
          <p>Terrain : ${terr.type} · biome ${terr.biome} · ${fmtC(km)} km de la capitale.</p>
          <p class="muted">Zoome ici pour descendre jusqu’au sol de ce continent.</p>
          ${terr.type !== 'eau' && terr.type !== 'glace' ? `<button data-colonize="${ll.lat},${ll.lon}">⛵ Fonder une colonie ici</button>` : ''}`);
        sfx.click();
      } else $('#inspector').hidden = true;
    }
    return;
  }
  const { x, y } = screenToWorld(e.clientX - r.left, e.clientY - r.top);
  const level = scaleLevel();
  if (level.id === 'pays' || level.id === 'continent' || level.id === 'planete') {
    const spots = allPlaces().map(pl => {
      const lp = latLonToLocal(focus, pl.lat, pl.lon);
      return { ...pl, x: lp.x, y: lp.y };
    }).filter(pl => pl.x > -2.4 && pl.x < 4.4 && pl.y > -2.4 && pl.y < 4.4);
    let best = null, bestD = 44 / unit();
    for (const s of spots) {
      const d = Math.hypot(s.x - x, s.y - y);
      if (d < bestD) { bestD = d; best = s; }
    }
    if (best) {
      showInspector(`
        <h4>${best.kind === 'capital' ? '👑' : best.kind === 'implantation' ? '🏡' : '🌐'} ${esc(best.name)}</h4>
        <p>${fmtC(best.pop)} habitants${best.kind === 'voisin' ? ` · relations ${Math.round(best.relation)}${best.allied ? ' · alliée 🤝' : ''}${best.annexed ? ' · annexée' : ''}` : ''}</p>
        <button data-visit-name="${esc(best.name)}">📍 Descendre là-bas</button>
        <button data-goto="monde">Ouvrir le Monde (diplomatie, colonies)</button>`);
    } else $('#inspector').hidden = true;
    return;
  }
  if (!isCapitalFocus()) {
    const st = focus.kind === 'implantation'
      ? (sim.settlementById(focus.id) || (sim.settlements || []).find(v => v.name === focus.name)) : null;
    const localBuilding = st?.buildings?.find(b => {
      const f = footprintOf(b.type);
      return Math.abs(x - b.x) <= f.w / 2 + 0.025 && Math.abs(y - b.y) <= f.h / 2 + 0.025;
    });
    if (localBuilding) {
      const def = BUILDINGS[localBuilding.type];
      const prog = constructionProgress(localBuilding);
      showInspector(`
        <h4>${def.icon} ${def.name} — ${esc(st.name)}</h4>
        <p>${esc(def.desc)}</p>
        ${localBuilding.construction > 0 ? `<p>🏗️ Chantier : <b>${Math.round(prog * 100)} %</b> · encore ~${Math.ceil(localBuilding.construction)} jours</p>${bar(prog * 100)}` : ''}
        <p class="muted">${def.housing ? `${def.housing} places de logement · ` : ''}${def.jobs ? `${def.jobs} emplois locaux · ` : ''}${def.service ? `service ${def.service} pour ~${fmtC(def.serviceCap)} hab. · ` : ''}entretien ${fmtFr(def.upkeep, 3)}/jour</p>
        <button data-build-place="${st.id}">🏛️ Gouverner ${esc(st.name)}</button>
        <button data-goto="monde">Territoire et convois</button>`);
      return;
    }
    const stats = st ? sim.settlementStats(st) : null;
    showInspector(`
      <h4>📍 ${esc(focus.name || 'Terres inconnues')}</h4>
      <p>${focus.pop ? fmtC(focus.pop) + ' habitants · ' : ''}${fmtC(Math.round(distanceKm(CAPITAL_CENTER, focus)))} km de la capitale.</p>
      <p class="muted">${focus.kind === 'voisin' ? 'Civilisation voisine : diplomatie dans Monde, construction impossible chez elle.' : st ? `${stats.buildings} bâtiments · logement ${fmtC(stats.housing)} · services ${Math.round(stats.serviceIndex * 100)} % · nourriture locale ${stats.foodDays} jours.` : 'Terre libre : une colonie peut y naître.'}</p>
      ${focus.kind === 'region' ? `<button data-colonize="${focus.lat},${focus.lon}">⛵ Fonder une colonie ici</button>` : ''}
      ${st ? `<button data-goto="construire" data-sub="projets">🏛️ Grand projet ici</button>` : ''}
      <button data-goto="monde">Ouvrir le Monde</button>`);
    return;
  }
  let bestA = null, bestD = 30 / unit();
  for (const a of sim.agents.slice(0, 800)) {
    const d = Math.hypot(a.x - x, a.y - y);
    if (d < bestD) { bestD = d; bestA = a; }
  }
  if (bestA && level.id === 'village') { inspectPerson(bestA); burst(bestA.x, bestA.y, '#7fc8e8', 8); return; }
  const bestB = sim.buildingAt(x, y);
  if (bestB) inspectBuilding(bestB);
  else $('#inspector').hidden = true;
});
// ---------- gestes carte : pan, pincement, sphère (navigation fluide) ----------
// Retour Pablo 2026-12-31 : « parfois on dézoome et c'est la page complète
// qui dézoome, ou l'inverse ; pas hyper fluide ».
// Causes corrigées ici : (1) seul le canvas avait touch-action:none — un
// pincement commencé sur un bouton/badge/feuille zoomait la PAGE sur iOS
// Safari (voir style.css + gesturestart ci-dessous) ; (2) le pincement
// était ancré au centre initial, sans suivre le déplacement des deux
// doigts ; (3) lever un doigt après un pincement tuait le pan du doigt
// restant ; (4) aucun lissage/inertie pan ; (5) getBoundingClientRect à
// chaque pointermove (recalcul de layout) ; (6) re-rendu du panneau
// pendant le geste (voir boucle).
const activePointers = new Map();
let dragStart = null, pinchStart = null, dragged = false;
let canvasRect = null, lastTap = { t: 0, x: 0, y: 0 };
const refreshCanvasRect = () => { canvasRect = canvas.getBoundingClientRect(); return canvasRect; };
addEventListener('resize', () => { canvasRect = null; });
// iOS Safari : le pincement de page passe par gesturestart, pas par les
// pointer events. Le bloquer partout sauf dans un champ de saisie : le
// zoom de la carte/sphère reste le seul zoom, les menus gardent leur
// scroll tactile normal (touch-action:pan-y sur la feuille).
for (const type of ['gesturestart', 'gesturechange', 'gestureend']) {
  document.addEventListener(type, e => {
    if (!e.target.closest?.('input,select,textarea')) e.preventDefault();
  }, { passive: false });
}
// Filet de sécurité vieux Safari : un toucher multi-doigts né sur la
// carte ne doit jamais scroller/zoomer la page. La feuille et la nav
// sont hors de #mapwrap : leur scroll n'est pas touché.
$('#mapwrap').addEventListener('touchmove', e => {
  if (e.touches.length > 1) e.preventDefault();
}, { passive: false });
canvas.addEventListener('contextmenu', e => e.preventDefault());

function beginDrag(p) {
  dragStart = { id: p.id, x: p.x, y: p.y, camX: cam.x, camY: cam.y,
    rot: globe.rot, tilt: globe.tilt,
    lastX: p.x, lastY: p.y, lastT: performance.now(), vx: 0, vy: 0 };
  globe.vRot = globe.vTilt = 0;
  camVel = { x: 0, y: 0 };
}
function beginPinch() {
  const [p1, p2] = [...activePointers.values()];
  pinchStart = { d: Math.max(1, Math.hypot(p1.x - p2.x, p1.y - p2.y)),
    cx: (p1.x + p2.x) / 2, cy: (p1.y + p2.y) / 2,
    zoom: cam.zoom, globeZoom: globe.zoom };
  dragStart = null;
  camVel = { x: 0, y: 0 };
  wheelZoom = null;
}
canvas.addEventListener('pointerdown', e => {
  if (e.pointerType === 'mouse' && e.button !== 0) return;
  e.preventDefault();
  refreshCanvasRect();
  activePointers.set(e.pointerId, { id: e.pointerId, x: e.clientX, y: e.clientY });
  try { canvas.setPointerCapture(e.pointerId); } catch {}
  gestureActive = true;
  camTween = null; wheelZoom = null;
  if (activePointers.size === 2) { beginPinch(); dragged = true; }
  else if (placing) {
    pointerPos = screenToWorld(e.clientX - canvasRect.left, e.clientY - canvasRect.top);
    placingCandidate = { ...pointerPos };
    updatePlacingBar();
  } else {
    beginDrag({ id: e.pointerId, x: e.clientX, y: e.clientY });
    dragged = false;
  }
});
canvas.addEventListener('pointermove', e => {
  const r = canvasRect || refreshCanvasRect();
  pointerPos = screenToWorld(e.clientX - r.left, e.clientY - r.top);
  if (!activePointers.has(e.pointerId)) return;
  // Événements coalescés : le dernier point suffit pour la position,
  // mais la vélocité gagne en précision sur les écrans 120 Hz.
  const pts = e.getCoalescedEvents ? e.getCoalescedEvents() : [e];
  const last = pts[pts.length - 1] || e;
  activePointers.set(e.pointerId, { id: e.pointerId, x: last.clientX, y: last.clientY });
  if (placing && activePointers.size === 1) {
    placingCandidate = { ...pointerPos };
    updatePlacingBar();
    return;
  }
  if (pinchStart && activePointers.size === 2) {
    const [p1, p2] = [...activePointers.values()];
    const d = Math.max(1, Math.hypot(p1.x - p2.x, p1.y - p2.y));
    const cx = (p1.x + p2.x) / 2, cy = (p1.y + p2.y) / 2;
    if (isGlobeLevel()) {
      const nz = pinchStart.globeZoom * Math.pow(d / pinchStart.d, 1.35);
      if (nz > 1.18 && d > pinchStart.d) { exitGlobeContinuous(globeFocal(cx - r.left, cy - r.top)); }
      else { globe.zoom = Math.max(0.5, Math.min(1.18, nz)); syncCamToGlobe(); }
      // Pivoter en pinçant : le déplacement du centre tourne la sphère.
      const { R } = globeGeometry();
      globe.rot += (cx - pinchStart.cx) / Math.max(80, R) * 1.15;
      globe.tilt = Math.max(-1.15, Math.min(1.15,
        globe.tilt + (cy - pinchStart.cy) / Math.max(80, R) * 0.9));
    } else {
      // Zoom ancré au centre COURANT des deux doigts + pan du centre :
      // la carte suit les doigts 1:1, sans retard ni saut.
      const anchor = screenToWorld(cx - r.left, cy - r.top);
      cam.zoom = pinchStart.zoom * Math.pow(d / pinchStart.d, 1.45);
      clampCam();
      const now = screenToWorld(cx - r.left, cy - r.top);
      cam.x += anchor.x - now.x - (cx - pinchStart.cx) / unit();
      cam.y += anchor.y - now.y - (cy - pinchStart.cy) / unit();
      clampCam();
      if (unit() < 105) enterGlobeContinuous();
    }
    pinchStart = { ...pinchStart, d, cx, cy, zoom: cam.zoom, globeZoom: globe.zoom };
    dragged = true;
  } else if (dragStart && dragStart.id === e.pointerId && !placing) {
    const dx = last.clientX - dragStart.x, dy = last.clientY - dragStart.y;
    if (Math.hypot(dx, dy) > 7) dragged = true;
    const now = performance.now(), dtm = Math.max(1, now - dragStart.lastT);
    const ivx = (last.clientX - dragStart.lastX) / dtm; // px/ms
    const ivy = (last.clientY - dragStart.lastY) / dtm;
    dragStart.vx = dragStart.vx * 0.65 + ivx * 0.35;
    dragStart.vy = dragStart.vy * 0.65 + ivy * 0.35;
    dragStart.lastX = last.clientX; dragStart.lastY = last.clientY; dragStart.lastT = now;
    if (isGlobeLevel()) {
      const { R } = globeGeometry();
      globe.rot = dragStart.rot + dx / Math.max(80, R) * 1.15;
      globe.tilt = Math.max(-1.15, Math.min(1.15, dragStart.tilt + dy / Math.max(80, R) * 0.9));
      globe.vRot = Math.max(-0.07, Math.min(0.07, dragStart.vx * 16 / Math.max(80, R) * 1.15));
      globe.vTilt = Math.max(-0.05, Math.min(0.05, dragStart.vy * 16 / Math.max(80, R) * 0.9));
    } else {
      cam.x = dragStart.camX - dx / unit();
      cam.y = dragStart.camY - dy / unit();
      clampCam();
    }
  }
});
const endPointer = e => {
  const wasPinch = !!pinchStart;
  const wasDrag = dragStart && dragStart.id === e.pointerId;
  activePointers.delete(e.pointerId);
  if (activePointers.size === 1 && wasPinch) {
    // Bascule 2 → 1 doigt : le doigt restant reprend le pan là où il
    // est, sans saut de caméra (avant : pan mort jusqu'au prochain toucher).
    pinchStart = null;
    if (!placing) beginDrag([...activePointers.values()][0]);
    return;
  }
  if (activePointers.size < 2) pinchStart = null;
  if (activePointers.size === 0) {
    gestureActive = false;
    // Inertie pan : la carte glisse puis freine, comme une vraie carte.
    if (wasDrag && dragged && !placing && !isGlobeLevel() && motionScale()
        && performance.now() - dragStart.lastT < 90) {
      const u = unit();
      camVel = { x: -dragStart.vx / u, y: -dragStart.vy / u };
      const sp = Math.hypot(camVel.x, camVel.y), max = 0.004;
      if (sp > max) { camVel.x *= max / sp; camVel.y *= max / sp; }
      if (sp < 0.00004) camVel = { x: 0, y: 0 };
    }
    // Double-tap tactile : zoomer vers le point touché (le double-clic
    // bureau garde son recentrage). Jamais pendant un placement.
    if (!dragged && !placing && e.pointerType !== 'mouse') {
      const now = performance.now();
      if (now - lastTap.t < 330 && Math.hypot(e.clientX - lastTap.x, e.clientY - lastTap.y) < 48) {
        lastTap = { t: 0, x: 0, y: 0 };
        const r = canvasRect || refreshCanvasRect();
        if (isGlobeLevel()) {
          if (globe.zoom * 1.45 > 1.18) exitGlobeContinuous(globeFocal(e.clientX - r.left, e.clientY - r.top));
          else { globe.zoom = Math.min(1.18, globe.zoom * 1.45); syncCamToGlobe(); }
        }
        else {
          const anchor = screenToWorld(e.clientX - r.left, e.clientY - r.top);
          const to = { zoom: Math.min(ZOOM_MAX, cam.zoom * 1.9), x: cam.x, y: cam.y };
          const keep = { ...cam };
          Object.assign(cam, to); clampCam();
          const nowW = screenToWorld(e.clientX - r.left, e.clientY - r.top);
          to.x = cam.x + anchor.x - nowW.x; to.y = cam.y + anchor.y - nowW.y;
          Object.assign(cam, keep);
          if (motionScale()) camTween = { from: { ...cam }, to, start: now, dur: 280 };
          else { Object.assign(cam, to); clampCam(); }
        }
        dragged = true; // pas d'inspecteur sur le second tap
      } else lastTap = { t: now, x: e.clientX, y: e.clientY };
    }
    dragStart = null;
  }
};
canvas.addEventListener('pointerup', endPointer);
canvas.addEventListener('pointercancel', endPointer);
canvas.addEventListener('wheel', e => {
  e.preventDefault(); // jamais de scroll/zoom de page depuis la carte
  // deltaMode : lignes (Firefox) vs pixels ; ctrl+molette = pincement
  // trackpad, beaucoup plus fin que la molette crantée.
  const unitPx = e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? H : 1;
  const dy = e.deltaY * unitPx;
  const factor = Math.exp(-dy * (e.ctrlKey ? 0.0085 : 0.0016));
  if (isGlobeLevel()) {
    const nz = globe.zoom * factor;
    if (nz > 1.18 && dy < 0) {
      const r0 = canvasRect || refreshCanvasRect();
      exitGlobeContinuous(globeFocal(e.clientX - r0.left, e.clientY - r0.top));
      const r = r0;
      wheelZoom = { zoom: Math.min(ZOOM_MAX, cam.zoom * factor),
        px: e.clientX - r.left, py: e.clientY - r.top };
    } else { globe.zoom = Math.max(0.5, Math.min(1.18, nz)); syncCamToGlobe(); }
    return;
  }
  // Zoom lissé vers une cible, ancré au curseur à chaque frame (boucle).
  const r = canvasRect || refreshCanvasRect();
  const base = wheelZoom ? wheelZoom.zoom : cam.zoom;
  wheelZoom = { zoom: Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, base * factor)),
    px: e.clientX - r.left, py: e.clientY - r.top };
  camTween = null; camVel = { x: 0, y: 0 };
}, { passive: false });
canvas.addEventListener('dblclick', () => {
  if (isGlobeLevel()) { globe.rot = -focus.lon; globe.tilt = Math.max(-1.15, Math.min(1.15, focus.lat)); globe.zoom = scaleLevel().id === 'continent' ? 1.22 : 1; globe.vRot = globe.vTilt = 0; }
  else homeCam();
});
function updatePlacingBar() {
  const barEl = $('#placing'), text = $('#placingText'), confirm = $('#confirmPlace');
  $('#mapwrap').classList.toggle('placing', !!placing);
  if (!placing) { barEl.hidden = true; return; }
  barEl.hidden = false;
  const pos = placingCandidate || pointerPos;
  if (!pos) {
    text.textContent = `${BUILDINGS[placing].name} · ${costText(sim.costOf(placing))} — glisse l’aperçu sur la carte`;
    confirm.disabled = true;
    return;
  }
  const check = placementCheckCurrent(placing, pos.x, pos.y);
  const afford = canBuildCurrent(placing);
  const ok = check.ok && afford;
  text.textContent = ok
    ? `${BUILDINGS[placing].name} · ${costText(sim.costOf(placing))}`
    : `${BUILDINGS[placing].name} à ${buildTargetPlace().name} : ${afford ? check.reason : (buildBlockReasonCurrent(placing) || 'Ressources insuffisantes')}`;
  confirm.disabled = !ok;
  confirm.textContent = ok ? `✓ Bâtir ici` : 'Emplacement refusé';
}
$('#confirmPlace').onclick = () => {
  if (!placing || !placingCandidate) return;
  const { x, y } = placingCandidate;
  const check = placementCheckCurrent(placing, x, y);
  if (!check.ok) { toast('✕ ' + check.reason); sfx.error(); return; }
  if (!canBuildCurrent(placing)) { toast(buildBlockReasonCurrent(placing) || 'Ressources insuffisantes.'); sfx.error(); return; }
  if (sim.buildAt(currentBuildTarget(), placing, x, y)) {
    toast(`🏗️ ${BUILDINGS[placing].name} à ${buildTargetPlace().name} : chantier ouvert`);
    sfx.build(); burst(x, y); floater(x, y - 0.03, `+ ${BUILDINGS[placing].name}`);
    if (!canBuildCurrent(placing)) placing = null;
    placingCandidate = null;
    updatePlacingBar(); renderHUD(); renderPanel(true); save();
  }
};
$('#cancelPlace').onclick = () => {
  placing = null; placingCandidate = null; $('#placing').hidden = true; $('#mapwrap').classList.remove('placing');
  toast('Placement annulé');
};
function tweenZoom(factor) {
  const to = { ...cam, zoom: Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, cam.zoom * factor)) };
  if (motionScale()) camTween = { from: { ...cam }, to, start: performance.now(), dur: 300 };
  else { Object.assign(cam, to); clampCam(); }
}
$('#zoomIn').onclick = () => {
  if (systemView) { systemView = false; setScaleView('planete'); }
  else if (isGlobeLevel()) {
    if (globe.zoom * 1.3 > 1.18) { exitGlobeContinuous(); tweenZoom(1.35); }
    else { globe.zoom = Math.min(1.18, globe.zoom * 1.3); syncCamToGlobe(); }
  } else tweenZoom(1.35);
};
$('#zoomOut').onclick = () => {
  if (systemView) { /* déjà au plus large : le système entier */ }
  else if (isGlobeLevel() && globe.zoom <= 0.52) setScaleView('systeme');
  else if (isGlobeLevel()) { globe.zoom = Math.max(0.5, globe.zoom / 1.3); syncCamToGlobe(); }
  else { tweenZoom(1 / 1.35); setTimeout(() => { if (unit() < 105) enterGlobeContinuous(); }, 330); }
};
$('#zoomHome').onclick = () => homeCam();
$('#zoomPlanet').onclick = () => setScaleView('planete');
$('#scaleBadge').onclick = () => {
  const order = ['village', 'ville', 'pays', 'continent', 'planete', 'systeme'];
  const cur = scaleLevel().id;
  setScaleView(order[(order.indexOf(cur) + 1) % order.length]);
  sfx.click();
};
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
const toastQueue = [];
let toastShowing = false;
function toast(msg, priority = 0) {
  const text = String(msg || '').trim();
  if (!text) return;
  if (/🚨|⚠️|Famine|guerre|Défaite|Critique/i.test(text)) priority = Math.max(priority, 2);
  else if (/🎯|⬆️|Objectif|Palier|Fondation|Alliance/i.test(text)) priority = Math.max(priority, 1);
  toastQueue.push({ text, priority, at: Date.now() });
  toastQueue.sort((a, b) => b.priority - a.priority || a.at - b.at);
  if (toastQueue.length > 6) toastQueue.splice(6);
  pumpToast();
}
function pumpToast() {
  if (toastShowing || !toastQueue.length) return;
  const el = $('#toast');
  const item = toastQueue.shift();
  toastShowing = true;
  el.textContent = item.text;
  el.hidden = false;
  el.dataset.priority = item.priority;
  clearTimeout(toast._t);
  toast._t = setTimeout(() => {
    el.hidden = true;
    toastShowing = false;
    setTimeout(pumpToast, 120);
  }, item.priority >= 2 ? 5200 : 3400);
}
function renderHUD() {
  const r = sim.res;
  const arrow = net => net > 0.15 ? ' ▲' : net < -0.15 ? ' ▼' : '';
  const foodNet = (sim._prod?.food || 0) - sim.pop * 0.62;
  const foodDays = sim.pop ? Math.round(r.nourriture / (sim.pop * 0.62)) : 0;
  const allItems = [
    ['👥', fmtC(sim.countryPop ? sim.countryPop() : sim.pop), `Population du pays ${fmtC(sim.countryPop())}, capitale ${fmtC(sim.pop)}`],
    ['🍞', `${foodDays} j` + arrow(foodNet), `Nourriture ${fmtC(r.nourriture)}, ${foodDays} jours de réserve, bilan ${fmtFr(foodNet)} par jour, plafond ${fmtC(sim.foodCap())}`],
    ['🪙', fmtC(r.pieces) + arrow((sim._taxDay || 0) - (sim._expenseDay || 0)), `Trésor ${fmtC(r.pieces)}, plafond ${fmtC(sim.treasuryCap())}, recettes ${fmtFr(sim._taxDay || 0)} par jour, dépenses ${fmtFr(sim._expenseDay || 0)} par jour`],
    ['😊', Math.round(sim.avgMood ?? 60) + '%', `Moral moyen ${Math.round(sim.avgMood ?? 60)} pour cent, agitation ${Math.round(sim.unrest)} pour cent`],
    ['🪵', fmtC(r.bois) + arrow(sim._prod?.wood || 0), `Bois ${fmtC(r.bois)}, stock maximal environ ${fmtC(sim.stockCap())}`],
    ['🪨', fmtC(r.pierre) + arrow(sim._prod?.stone || 0), `Pierre ${fmtC(r.pierre)}`],
    ['📚', fmtC(r.savoir) + arrow(sim._prod?.savoir || 0), `Savoir ${fmtC(r.savoir)}, plafond ${fmtC(sim.savoirCap())}`],
    ['✦', fmtC(r.foi), `Foi ${fmtC(r.foi)}`],
    ['🌟', Math.floor(sim.favor ?? 0), `Faveur divine ${Math.floor(sim.favor ?? 0)}, plafond ${sim.favorMax ? sim.favorMax() : 100}, miracles dans Vue`],
  ];
  const items = W && W <= 560 ? allItems.slice(0, 4) : allItems;
  $('#resources').innerHTML = items.map(([ic, v, l]) =>
    `<span class="res ${l.startsWith('Nourriture') && sim.famine ? 'warn' : ''}" title="${esc(l)}" aria-label="${esc(l)}">${ic} <b>${v}</b></span>`).join('');
  $('#dateLabel').textContent = `An ${sim.year()} · ${sim.season()} · jour ${(sim.day % 90) + 1}`;
  const regimeName = { republique: 'République', monarchie: 'Monarchie', theocratie: 'Théocratie', commune: 'Commune libre' }[sim.regime];
  const eraChip = $('#eraChip'); if (eraChip) { const era = sim.countryEra(); eraChip.textContent = `${era.icon} ${era.name}`; eraChip.title = `${era.desc} Leviers : ${era.lever}.`; }
  const era = sim.countryEra();
  $('#tierBar').style.width = Math.round(era.progress * 100) + '%';
  $('#tierProgress').setAttribute('aria-valuenow', Math.round(era.progress * 100));
  $('#tierText').textContent = era.next
    ? `${era.icon} ${era.name} → ${era.next.name} · ${fmtC(sim.countryPop())} / ${fmtC(era.next.pop)} hab.`
    : `${era.icon} ${era.name} · ${fmtC(sim.countryPop())} habitants`;
  updateScaleBadge();
}

// ---------- objectifs guidés (seuils alignés sur les paliers) ----------
const OBJECTIVES = [
  { id: 'pop10', title: 'Atteindre 10 habitants', hint: 'Du logement et de la nourriture attirent les errants et font grandir les familles.', reward: { pieces: 15 },
    progress: s => [Math.min(s.pop, 10), 10], done: s => s.pop >= 10 },
  { id: 'grenier', title: 'Construire un grenier', hint: 'Les réserves protègent des hivers et des sécheresses.', reward: { nourriture: 60 },
    progress: s => [Math.min(1, s.countB('grenier')), 1], done: s => s.countB('grenier') >= 1 },
  { id: 'agriculture', title: 'Découvrir l’Agriculture', hint: 'Institutions → Recherche : le savoir vient des habitants curieux, puis des écoles.', reward: { savoir: 10 },
    progress: s => [s.has('agriculture') ? 1 : 0, 1], done: s => s.has('agriculture') },
  { id: 'village', title: 'Devenir un village (30 habitants, ferme + grenier)', hint: 'Logement, nourriture, moral : les trois piliers. Le détail est dans Vue → prochain palier.', reward: { pieces: 40 },
    progress: s => [Math.min(s.pop, 30), 30], done: s => s.tierIdx >= 1 },
  { id: 'foi', title: 'Donner un sens commun (fonder une foi ou bâtir un temple)', hint: 'Politique → Foi. Une foi partagée soude la communauté ; un prophète peut aussi émerger seul.', reward: { foi: 20 },
    progress: s => [(s.faith || s.countB('temple')) ? 1 : 0, 1], done: s => !!s.faith || s.countB('temple') >= 1 },
  { id: 'monnaie', title: 'Découvrir la Monnaie', hint: 'Sans elle, tes taxes se collectent très mal et le marché reste fermé.', reward: { pieces: 60 },
    progress: s => [s.has('monnaie') ? 1 : 0, 1], done: s => s.has('monnaie') },
  { id: 'bourg', title: 'Devenir un bourg (160 habitants, marché, atelier, temple)', hint: 'Pense aux services et aux chantiers limités : on ne spamme plus les maisons.', reward: { pieces: 100 },
    progress: s => [Math.min(s.pop, 160), 160], done: s => s.tierIdx >= 2 },
  { id: 'services', title: 'Bâtir une école et une clinique', hint: 'Éducation et santé transforment une foule en cité. (Technologies requises.)', reward: { savoir: 40 },
    progress: s => [Math.min(1, s.countB('ecole')) + Math.min(1, s.countB('clinique')), 2],
    done: s => s.countB('ecole') >= 1 && s.countB('clinique') >= 1 },
  { id: 'moral', title: 'Moral moyen à 78 % avec 160+ habitants', hint: 'Taxes douces, aide sociale, foi, logement, parcs : le bonheur se gouverne.', reward: { pieces: 120 },
    progress: s => [Math.min(78, Math.round(s.avgMood ?? 0)), 78], done: s => s.pop >= 160 && (s.avgMood ?? 0) >= 78 },
  { id: 'ville', title: 'Devenir une ville (600 habitants, quartiers, constitution)', hint: 'Quartiers-projets, implantations, partis : bienvenue dans la complexité.', reward: { pieces: 250 },
    progress: s => [Math.min(s.pop, 600), 600], done: s => s.tierIdx >= 3 },
  { id: 'cite', title: 'Devenir une cité (2 400 habitants)', hint: 'Immeubles, aqueduc, université, prodiges et Prix des Étoiles.', reward: { pieces: 600 },
    progress: s => [Math.min(s.pop, 2400), 2400], done: s => s.tierIdx >= 4 },
  { id: 'nation', title: 'Devenir une nation (10 000 habitants)', hint: 'Des provinces, une identité, des frontières, des alliances.', reward: { pieces: 1500 },
    progress: s => [Math.min(s.pop, 10000), 10000], done: s => s.tierIdx >= 5 },
  { id: 'planete', title: 'Unifier la planète (35 000 habitants et l’Arche)', hint: 'Le programme spatial couronne une civilisation. Horizon de très long terme.', reward: { pieces: 5000 },
    progress: s => [Math.min(s.pop, 35000), 35000], done: s => s.tierIdx >= 6 },
];
function currentObjective() { return OBJECTIVES.find(o => !objectivesDone.includes(o.id)) || null; }
const HINTS = [
  { id: 'construire', when: s => s.pop >= 7, msg: '🏛️ Astuce : Gouverner fixe les budgets du pays ; les villes construisent et densifient toutes seules, visiblement.' },
  { id: 'echelles', when: s => s.pop >= 40, msg: '🗺️ Astuce : dézoome loin — village, ville, pays, continent, planète. Le badge d’échelle en bas de la carte change de vue en un toucher.' },
  { id: 'peuple', when: s => s.pop >= 80, msg: '⭐ Astuce : Peuple classe tes habitants d’exception par talent. Nomme un recteur, un directeur, un chef de parti.' },
  { id: 'lois', when: s => s.day > 200, msg: '⚖️ Astuce : Politique → Lois change vraiment les comportements. Essaie de baisser les taxes et regarde le moral.' },
  { id: 'chronique', when: s => (s.chronicle || []).length >= 4, msg: '📜 Astuce : ton histoire s’écrit dans la Chronique, année par année.' },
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
  if (sim.governance?.foundedCountry) return; // les mandats remplacent les anciens objectifs
  let o;
  while ((o = currentObjective()) && o.done(sim)) {
    objectivesDone.push(o.id);
    for (const [r, v] of Object.entries(o.reward || {})) sim.res[r] = (sim.res[r] || 0) + v;
    toast(`🎯 Objectif atteint : ${o.title}`); sfx.objective(); burst(1, 0.92, '#e9b949', 26);
    if (tab === 'vue') renderPanel(true);
  }
}
function objectiveCard() {
  const G = sim.ensureGovernanceState();
  const era = sim.countryEra();
  const active = G.mandates.find(m => m.status === 'actif');
  const proposed = G.mandates.find(m => m.status === 'propose');
  const m = active || proposed;
  if (m) {
    const progress = sim.mandateProgress(m);
    return `<div class="card objective mandate-card"><div class="obj-kicker">${m.icon} ${active ? 'Mandat en cours' : 'Mandat proposé par ton ministre'} · échéance an ${Math.floor(m.deadlineDay / 360) + 1}</div>
      <b>${esc(m.title)}</b> <span class="muted">${fmtC(m.current)} / ${fmtC(m.target)}</span>
      ${bar(progress * 100, false, 'Progression du mandat')}
      <span class="muted">${esc(m.text)}</span>
      <div class="btn-row"><button data-goto="construire" data-sub="mandats">${active ? 'Suivre le mandat' : 'Accepter, négocier ou refuser'}</button></div></div>`;
  }
  return `<div class="card objective"><div class="obj-kicker">${era.icon} ${era.name}</div>
    <b>${era.next ? `Prochaine ère : ${era.next.name} à ${fmtC(era.next.pop)} habitants` : 'Ère maximale atteinte'}</b>
    ${bar(era.progress * 100, false, 'Progression vers la prochaine ère')}
    <span class="muted">${esc(era.desc)} Leviers actuels : ${era.lever.toLowerCase()}.</span></div>`;
}

// ---------- conseiller + alertes graduées (jamais de perte surprise) ----------
function advisorAlerts() {
  const alerts = [];
  const foodDays = sim.pop ? sim.res.nourriture / (sim.pop * 0.62) : 999;
  const foodNet = (sim._prod?.food || 0) - sim.pop * 0.62;
  if (sim.famine) alerts.push(['🚨', 'Famine en cours', 'Fermes, rationnement (Politique → Lois) ou achat de grain (Monde). On se relève, mais vite.', 'construire', null, 'ration']);
  else if (foodDays < 25 && foodNet < sim.pop * 0.03) alerts.push(['⚠️', `Nourriture : ${Math.round(foodDays)} jours de réserve`, `Bilan ${fmtFr(foodNet)}/jour. ${sim.seasonalForecast().advice}`, 'construire', null, 'ferme']);
  const eff = sim.effectiveHousing();
  if (eff < sim.pop) alerts.push(['🏠', `Logement effectif saturé (${fmtC(eff)}/${fmtC(sim.pop)})`, 'Sans toits portés par les services, ni naissances ni migrants. Logements, eau, santé, parcs.', 'construire', null, 'logement']);
  else if (eff - sim.pop < Math.max(3, sim.pop * 0.08) && sim.pop >= 25) alerts.push(['🏠', 'Logement presque plein', 'La croissance va caler bientôt : prévois des logements ou améliore les huttes.', 'construire', null]);
  if (sim._deficit && sim.pop >= 100) alerts.push(['🪙', 'Trésor vide, services dégradés', `Recettes ${(sim._taxDay || 0).toFixed(1)}/jour contre dépenses ${(sim._expenseDay || 0).toFixed(1)}/jour. Monte les taxes, coupe l’aide ou développe le commerce.`, 'politique', 'lois']);
  if (sim.unrest >= 45) alerts.push(['🔥', `Agitation à ${Math.round(sim.unrest)} %`, 'Taxes, heures, faim ou oppression : la révolte approche. Allège avant qu’elle ne tranche.', 'politique', 'partis', 'taxes']);
  const sick = sim.agents.filter(a => a.sick > 0).length;
  if (sim.epidemic > 0) alerts.push(['🦠', `${sim.epidemicName ? sim.epidemicName[0].toUpperCase() + sim.epidemicName.slice(1) : 'Épidémie'} : ${sick} malades`, sim.countB('clinique') ? 'Les cliniques tiennent. L’aqueduc réduirait les contagions.' : 'Aucune clinique : la médecine devient urgente.', sim.countB('clinique') ? 'vue' : 'institutions', 'recherche']);
  if (sim.drought > 0) alerts.push(['☀️', 'Sécheresse en cours', 'Récoltes réduites pour environ deux mois. Surveille les réserves.', 'vue', null]);
  if (!sim.research && sim.pop >= 20) alerts.push(['🔬', 'Aucune recherche en cours', 'Le savoir s’accumule sans but : choisis une technologie.', 'institutions', 'recherche', 'recherche']);
  if (!sim.faith && sim.pop >= 40) alerts.push(['✦', 'Aucune foi commune', 'Le sens partagé soude la communauté. Fonde une foi ou attends un prophète.', 'politique', 'foi']);
  const cueilleurs = sim.agents.filter(a => a.job === 'cueilleur').length;
  const adults = sim.agents.filter(a => a.age >= 14 && a.age < 70).length;
  if (adults > 30 && cueilleurs / adults > 0.45) alerts.push(['🧺', `${cueilleurs} cueilleurs sans vrai métier`, 'Ils produisent peu. Ateliers, marché, carrière, temple… pour les employer.', 'construire', null]);
  if (sim.activeSites() >= sim.maxSites()) alerts.push(['🏗️', `Chantiers saturés (${sim.activeSites()}/${sim.maxSites()})`, 'Les bras manquent : les projets en file attendront qu’un chantier se libère.', 'construire', null]);
  return alerts;
}
function alertsCard() {
  const graded = (sim.alerts ? sim.alerts() : []).slice(0, 6);
  const advice = advisorAlerts();
  if (!graded.length && !advice.length) {
    return '<div class="card advisor-ok">🧭 <b>Conseiller :</b> rien d’urgent. La civilisation respire ; prépare la prochaine échelle. Aucune perte ne tombe sans avertissement.</div>';
  }
  const levelName = { 1: 'Surveillance', 2: 'Avertissement', 3: 'Critique' };
  return `<div class="card"><div class="obj-kicker">🧭 Alertes graduées — on se relève toujours, mais on est prévenu</div>
    ${graded.map(a => `<div class="graded-alert level-${a.level}"><span class="level-tag">${levelName[a.level] || a.level}</span><span>${esc(a.text)}</span></div>`).join('')}
    ${advice.map(([ic, t, d, tabId, sub, quick]) =>
      `<div class="alert-row"><span>${ic}</span><span style="flex:1"><b>${esc(t)}</b><br><span class="muted">${esc(d)}</span>
       ${quick ? `<br><button class="quick-fix" data-quick="${quick}">⚡ ${QUICK_LABELS[quick]}</button>` : ''}</span>
       <button data-goto="${tabId}" ${sub ? `data-sub="${sub}"` : ''} aria-label="Ouvrir le domaine concerné">→</button></div>`).join('')}
  </div>`;
}


const QUICK_LABELS = {
  ration: 'Activer le rationnement', ferme: 'Renforcer le budget nourriture',
  logement: 'Renforcer le budget logement', recherche: 'Lancer la recherche conseillée',
  taxes: 'Baisser les taxes de 5 points',
};
function quickFix(id) {
  let ok = false, msg = '';
  if (id === 'ration') { sim.setLaw('rationnement', true); ok = true; msg = '🍞 Rationnement activé : on traverse la disette ensemble.'; }
  else if (id === 'ferme' || id === 'logement') {
    const domain = id === 'ferme' ? 'nourriture' : 'logement';
    const res = sim.setBudget(domain, (sim.governance.budgets[domain] || 0) + 8);
    ok = res.ok; msg = res.ok ? res.effect.text : res.reason;
  } else if (id === 'recherche') {
    const next = TECHS.find(t => sim.canResearch && sim.canResearch(t.id));
    if (next && sim.startResearch) { ok = sim.startResearch(next.id); msg = ok ? `🔬 Recherche lancée : ${next.name}` : 'Recherche impossible.'; }
    else msg = 'Aucune technologie accessible pour le moment.';
  } else if (id === 'taxes') {
    sim.setLaw('taxes', Math.max(0, sim.laws.taxes - 5)); ok = true;
    msg = `💰 Taxes abaissées à ${sim.laws.taxes} % : la rue respire.`;
  }
  toast(msg); if (ok) sfx.objective(); else sfx.error();
  renderHUD(); renderPanel(true); save();
}

// ---------- panneaux par domaine ----------
function subTabs(domain, items) {
  return `<div class="subtabs" role="tablist" aria-label="Sous-domaines">${items.map(([id, label]) =>
    `<button data-subtab="${domain}:${id}" role="tab" aria-selected="${subTab[domain] === id}" class="${subTab[domain] === id ? 'on' : ''}">${label}</button>`).join('')}</div>`;
}
function focusKey(el) {
  if (!el || el === document.body) return null;
  const data = Object.entries(el.dataset || {}).map(([k, v]) => `${k}=${v}`).join('|');
  return el.id ? '#' + el.id : data || (el.getAttribute?.('aria-label') || el.textContent?.trim().slice(0, 40));
}
function restoreFocus(c, key, selection) {
  if (!key) return;
  let el = key.startsWith('#') ? c.querySelector(key) : null;
  if (!el) {
    el = [...c.querySelectorAll('button,input,select,textarea,[tabindex]')].find(x => focusKey(x) === key);
  }
  if (el && !el.disabled) {
    el.focus({ preventScroll: true });
    if (selection && 'setSelectionRange' in el) {
      try { el.setSelectionRange(selection[0], selection[1]); } catch {}
    }
  }
}
function renderPanel(keepScroll = false) {
  const c = $('#tabContent');
  tabScroll[tab] = c.scrollTop;
  const scroll = keepScroll ? c.scrollTop : (tabScroll[tab] || 0);
  const active = document.activeElement;
  const activeKey = c.contains(active) ? focusKey(active) : null;
  const selection = active && 'selectionStart' in active ? [active.selectionStart, active.selectionEnd] : null;
  document.querySelectorAll('#tabs button').forEach(b => {
    const on = b.dataset.tab === tab;
    b.classList.toggle('on', on);
    b.setAttribute('aria-selected', String(on));
  });
  const st = $('#sheetTitle'); if (st) st.textContent = TAB_TITLES[tab] || tab;
  if (tab === 'vue') { c.innerHTML = viewVue(); drawChart(); }
  else if (tab === 'construire') { c.innerHTML = viewGovernance(); bindGovernance(); }
  else if (tab === 'peuple') { c.innerHTML = viewPeople(); bindPeople(); }
  else if (tab === 'institutions') { c.innerHTML = viewInstitutions(); bindInstitutions(); }
  else if (tab === 'politique') { c.innerHTML = viewPolitique(); bindPolitique(); }
  else if (tab === 'monde') { c.innerHTML = viewMonde(); bindMonde(); }
  else if (tab === 'chronique') { c.innerHTML = viewChronicle(); bindChronicle(); }
  c.querySelectorAll('[data-goto]').forEach(b => b.onclick = () => {
    tabScroll[tab] = c.scrollTop;
    tab = b.dataset.goto;
    if (b.dataset.sub) subTab[tab] = b.dataset.sub;
    renderPanel();
    openSheet('half');
  });
  c.querySelectorAll('[data-subtab]').forEach(b => b.onclick = () => {
    const [domain, id] = b.dataset.subtab.split(':');
    subTab[domain] = id;
    renderPanel();
  });
  c.querySelectorAll('[data-miracle]').forEach(b => b.onclick = () => {
    const res = sim.castMiracle(b.dataset.miracle);
    if (res?.ok) { toast(res.msg || '🌟 Miracle accompli'); sfx.faith(); burst(1, 0.9, '#e9b949', 34); }
    else { toast(res?.reason || 'Miracle impossible'); sfx.error(); }
    renderHUD(); renderPanel(true); save();
  });
  c.querySelectorAll('[data-edict]').forEach(el => el.onchange = () => {
    if (sim.setEdict) sim.setEdict(el.dataset.edict, el.checked);
    else if (sim.edicts) sim.edicts[el.dataset.edict] = el.checked;
    toast(`${el.checked ? '📜 Édit en vigueur' : '📜 Édit abrogé'} : ${EDICTS[el.dataset.edict]?.name || el.dataset.edict}`);
    sfx.click(); renderPanel(true); save();
  });
  c.querySelectorAll('[data-quick]').forEach(b => b.onclick = () => quickFix(b.dataset.quick));
  const journalBtn = c.querySelector('#journalBtn');
  if (journalBtn) journalBtn.onclick = exportJournal;
  const settingSound = c.querySelector('#settingSound');
  if (settingSound) settingSound.onchange = () => {
    soundOn = settingSound.checked;
    localStorage.setItem('genese_sound', soundOn ? 'on' : 'off');
    $('#soundBtn').textContent = soundOn ? '🔊' : '🔇';
    toast(soundOn ? '🔊 Son activé' : '🔇 Son coupé');
    if (soundOn) ensureAudio();
  };
  const settingAnimations = c.querySelector('#settingAnimations');
  if (settingAnimations) settingAnimations.onchange = () => {
    settings.animations = settingAnimations.checked;
    localStorage.setItem('genese_animations', settings.animations ? 'on' : 'off');
    toast(settings.animations ? '✨ Animations activées' : 'Animations réduites');
  };
  c.querySelectorAll('button.on').forEach(b => b.setAttribute('aria-pressed', 'true'));
  c.querySelectorAll('.segmented button,.subtabs button,.chron-filters button').forEach(b => {
    if (!b.hasAttribute('aria-selected')) b.setAttribute('aria-pressed', String(b.classList.contains('on')));
  });
  c.scrollTop = scroll;
  restoreFocus(c, activeKey, selection);
}
const TAB_TITLES = { vue: '🧭 Vue', construire: '🏛️ Gouverner', peuple: '⭐ Peuple',
  institutions: '🎓 Institutions', politique: '⚖️ Politique', monde: '🌍 Monde', chronique: '📜 Chronique' };
const isMobileUI = () => matchMedia('(max-width: 860px)').matches;
function setSheet(state) { // 'closed' | 'half' | 'full' (mobile seulement)
  document.body.classList.toggle('sheet-closed', state === 'closed');
  document.body.classList.toggle('sheet-full', state === 'full');
  document.body.dataset.sheet = state;
  const panel = $('#panel');
  if (panel) {
    panel.inert = state === 'closed' && isMobileUI();
    panel.setAttribute('aria-hidden', String(panel.inert));
  }
}
function sheetState() { return document.body.dataset.sheet || 'half'; }
function openSheet(state = 'half') { if (isMobileUI()) setSheet(state); }
$('#sheetClose').onclick = () => setSheet('closed');
$('#sheetToggle').onclick = () => setSheet(sheetState() === 'full' ? 'half' : 'full');
$('#sheetHandle').onclick = () => setSheet(sheetState() === 'full' ? 'half' : 'full');
// glisser la poignée : suit le doigt, s'accroche à la hauteur la plus proche
(() => {
  const handle = $('#sheetHandle'); const panel = $('#panel');
  let startY = null, startH = 0, moved = false;
  handle.addEventListener('pointerdown', e => {
    startY = e.clientY; startH = panel.getBoundingClientRect().height; moved = false;
    try { handle.setPointerCapture(e.pointerId); } catch {}
  });
  handle.addEventListener('pointermove', e => {
    if (startY === null) return;
    const dy = startY - e.clientY;
    if (Math.abs(dy) > 8) moved = true;
    if (moved) { panel.style.height = Math.max(90, startH + dy) + 'px'; panel.style.maxHeight = 'none'; }
  });
  const end = e => {
    if (startY === null) return;
    const dy = startY - e.clientY;
    panel.style.height = ''; panel.style.maxHeight = '';
    if (moved) {
      if (dy < -90) setSheet('closed');
      else if (dy > 90) setSheet('full');
      else setSheet(sheetState() === 'closed' ? 'half' : sheetState());
      handle.dataset.swallowClick = '1';
      setTimeout(() => delete handle.dataset.swallowClick, 50);
    }
    startY = null;
  };
  handle.addEventListener('pointerup', end);
  handle.addEventListener('pointercancel', end);
  handle.addEventListener('click', e => { if (handle.dataset.swallowClick) e.stopImmediatePropagation(); }, true);
})();
document.querySelectorAll('#tabs button').forEach(b => b.onclick = () => {
  const same = tab === b.dataset.tab;
  tabScroll[tab] = $('#tabContent').scrollTop;
  tab = b.dataset.tab;
  renderPanel();
  if (isMobileUI()) {
    if (sheetState() === 'closed') setSheet('half');
    else if (same) setSheet(sheetState() === 'full' ? 'closed' : 'full');
    else setSheet('half');
  }
  sfx.click();
});
document.querySelectorAll('.speed button[data-speed]').forEach(b => {
  b.setAttribute('aria-pressed', String(b.classList.contains('on')));
  b.onclick = () => {
    speed = +b.dataset.speed;
    document.querySelectorAll('.speed button[data-speed]').forEach(x => {
      x.classList.toggle('on', x === b);
      x.setAttribute('aria-pressed', String(x === b));
    });
    toast(speed === 0 ? '⏸ Temps suspendu' : `Vitesse ×${speed}`);
  };
});
function paintSpeed() {
  document.querySelectorAll('.speed button[data-speed]').forEach(x => {
    const on = +x.dataset.speed === speed;
    x.classList.toggle('on', on);
    x.setAttribute('aria-pressed', String(on));
  });
}

// ---------- VUE : palier, services, alertes, objectifs ----------
const SERVICE_LABELS = [
  ['eau', '💧 Eau'], ['sante', '✚ Santé'], ['education', '✎ Éducation'], ['securite', '♜ Sécurité'],
  ['commerce', '⚖ Commerce'], ['vert', '🌳 Espaces verts'], ['culture', '🎭 Culture'], ['foi', '✦ Foi'],
];
function tierCard() {
  const era = sim.countryEra();
  return `<div class="card objective era-card">
    <div class="obj-kicker">${era.icon} Ère du pays · ${era.lever}</div>
    <b>${era.name}</b> <span class="muted">${fmtC(sim.countryPop())} habitants</span>
    <p class="muted">${esc(era.desc)}</p>
    ${bar(era.progress * 100, false, 'Progression vers la prochaine ère')}
    <ul class="checklist">${COUNTRY_ERAS.map(e =>
      `<li class="${sim.countryPop() >= e.pop ? 'done' : ''}"><span class="check">${sim.countryPop() >= e.pop ? '✅' : '⬜'}</span><span>${e.icon} ${e.name}</span><span class="muted detail">${fmtC(Math.max(e.pop, 10000))} hab. · ${e.lever}</span></li>`).join('')}
    </ul></div>`;
}
function servicesCard() {
  const svc = sim.services();
  const eff = sim.effectiveHousing(), raw = sim.housing();
  return `<h3>Services et logement effectif</h3><div class="card">
    <div class="person"><span><b>Indice de services</b><br><span class="muted">La densité sans services ne loge pas : elle entasse.</span></span>
      <span class="meta"><b>${Math.round(svc.index * 100)} %</b></span></div>
    ${bar(svc.index * 100, svc.index < 0.5)}
    <div class="service-grid">${SERVICE_LABELS.map(([id, label]) => `
      <div class="service"><span>${label}</span><b>${Math.round((svc[id] || 0) * 100)} %</b>
      ${bar((svc[id] || 0) * 100, (svc[id] || 0) < 0.45)}</div>`).join('')}
    </div>
    <p class="muted">Logement : <b>${fmtC(eff)}</b> places effectives (${fmtC(raw)} brutes) pour ${fmtC(sim.pop)} habitants.
    ${eff < sim.pop ? '⚠️ Surpeuplement : maladies et départs en hausse.' : 'La ville porte sa population.'}</p>
  </div>`;
}
function capsCard() {
  const r = sim.res;
  const rows = [
    ['🍞 Nourriture', r.nourriture, sim.foodCap()],
    ['🪵🪨 Stocks bois + pierre', r.bois + r.pierre, sim.stockCap()],
    ['🪙 Trésor', r.pieces, sim.treasuryCap()],
    ['📚 Savoir', r.savoir, sim.savoirCap()],
  ];
  return `<h3>Réserves et plafonds</h3><div class="card">
    ${rows.map(([label, v, cap]) => `
      <div class="person"><span>${label}</span><span class="meta"><b>${fmtC(v)}</b> / ${fmtC(cap)}</span></div>
      ${bar(cap ? v / cap * 100 : 0, v > cap * 0.92)}`).join('')}
    <p class="muted">Au-delà des plafonds, l’excédent se perd graduellement : greniers, entrepôts, marchés et universités repoussent les limites. Fini les stocks absurdes.</p>
  </div>`;
}
function districtsCard() {
  const ds = districtRows();
  if (ds.length < 2) return '';
  return `<h3>Quartiers</h3><div class="card">${ds.map(d =>
    `<div class="person"><span><b>${esc(d.name)}</b><br><span class="muted">caractère ${d.character} · ${d.buildings} bâtiments</span></span>
     <span class="meta">${fmtC(d.housing)} logements<br>${fmtC(d.jobs)} emplois</span></div>`).join('')}</div>`;
}

function favorCard() {
  if (!MIRACLES || sim.castMiracle === undefined) return '';
  const max = sim.favorMax ? sim.favorMax() : 100;
  const cards = Object.entries(MIRACLES).map(([id, m]) => {
    const check = sim.canCastMiracle ? sim.canCastMiracle(id) : { ok: false, reason: '' };
    return `<button class="miracle" data-miracle="${id}" ${check.ok ? '' : 'disabled'}
      title="${esc(check.ok ? m.desc : check.reason)}">
      <span class="ic">${m.icon}</span><span class="nm">${esc(m.name)}</span>
      <span class="ds">${esc(m.desc)}</span>
      <span class="cost">🌟 ${m.cost} faveur${check.ok ? '' : ' · ' + esc(check.reason)}</span>
    </button>`;
  }).join('');
  return `<h3>🌟 Faveur divine et miracles</h3><div class="card">
    <div class="person"><span><b>Faveur : ${Math.floor(sim.favor ?? 0)} / ${max}</b><br>
      <span class="muted">Elle grandit avec la foi, les temples et le moral. Un miracle de temps en temps, jamais un bouton magique permanent.</span></span></div>
    <div class="bar favor-bar"><i style="width:${Math.min(100, (sim.favor ?? 0) / max * 100)}%"></i></div>
    <div class="miracle-grid">${cards}</div>
  </div>`;
}
function edictsCard() {
  if (!EDICTS || !sim.edicts) return '';
  const rows = Object.entries(EDICTS).map(([id, e]) => `
    <label class="switch"><span>${e.icon} <b>${esc(e.name)}</b><br>
      <span class="muted">${esc(e.desc)}</span></span>
      <input type="checkbox" data-edict="${id}" ${sim.edicts[id] ? 'checked' : ''}></label>`).join('');
  return `<h3>📜 Édits du règne</h3>
    <p class="muted">Des automatisations de gouvernement, chacune avec sa contrepartie. Pour les sessions de 5 minutes comme les longues veillées.</p>
    ${rows}`;
}
function sessionCard() {
  if (!sessionSummary) return '';
  return `<div class="card objective"><div class="obj-kicker">🌅 Depuis ta dernière session</div>
    <b>${esc(sessionSummary.title)}</b>
    <p class="muted">${esc(sessionSummary.text)}</p></div>`;
}
function seasonCard() {
  const f = sim.seasonalForecast();
  const o = sim.seasonalObjective;
  return `<div class="card"><div class="obj-kicker">🌦️ Saison et préparation</div>
    <b>${sim.season()} → ${f.next} dans ${f.daysLeft} jours</b>
    <p class="muted">${esc(f.advice)} Réserves actuelles : ${f.foodDays} jours, cible ${f.target} jours.</p>
    ${o ? `<p>${o.done ? '✅' : '🎯'} <b>Objectif de saison :</b> ${esc(o.title)}</p>` : ''}
    ${sim.attractivityBonus > 0.5 ? `<p class="muted">Attractivité des grands travaux/mécénat : +${fmtFr(sim.attractivityBonus)} (migrants et implantations en profitent).</p>` : ''}
  </div>`;
}
function currentSeedLabel() { return String(sim.worldSeed ?? sim.seed ?? ''); }
function seedShareUrl() {
  const url = new URL(location.href);
  url.search = '';
  url.searchParams.set('graine', currentSeedLabel());
  return url.toString();
}
async function copyText(text, okMsg) {
  try { await navigator.clipboard.writeText(text); toast(okMsg); return true; }
  catch {
    const ta = document.createElement('textarea');
    ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch {}
    ta.remove();
    toast(ok ? okMsg : 'Copie impossible ici — note la graine affichée', ok ? 0 : 1);
    return ok;
  }
}
function seedCard() {
  const sum = planetSummary(sim.worldSeed ?? sim.seed ?? 0);
  return `<div class="card"><div class="obj-kicker">🌍 Graine de cette planète</div>
    <p class="seed-code">${esc(currentSeedLabel())}</p>
    <p class="muted">${sum.continents} continents, ${sum.isles} îlots, ${sum.cities} civilisations lointaines${sum.rare.length ? ' · terres rares : ' + sum.rare.map(r => `${r.icon} ${esc(r.biome)}`).join(' · ') : ''}. Même graine = même planète, continents et biomes.</p>
    <div class="btn-row"><button id="copySeedBtn">📋 Copier la graine</button>
    <button id="shareSeedBtn">🔗 Partager le lien</button></div></div>`;
}
function viewVue() {
  const jobs = {};
  for (const a of sim.agents) jobs[a.job] = (jobs[a.job] || 0) + 1;
  for (const [job, n] of Object.entries(sim._cohortJobCounts || {})) {
    jobs[job] = (jobs[job] || 0) + Math.round(n);
  }
  const jobRows = Object.entries(jobs).sort((a, b) => b[1] - a[1])
    .map(([j, n]) => `<div class="person"><span>${JOB_NAMES[j] || j}</span><b>${fmtC(n)}</b></div>`).join('');
  const log = sim.log.slice(0, 12).map(l =>
    `<div class="log-item ${l.kind}"><span class="d">An ${Math.floor(l.day / 360) + 1}</span>${esc(l.msg)}</div>`).join('');
  return `
  <h2>🌱 GENÈSE — ${esc(colonyName)}</h2>
  <p class="muted">${sim.countryEra().icon} ${sim.countryEra().name}. ${sim.countryEra().desc} Difficulté : <b>${DIFFICULTIES[sim.difficulty]?.name || sim.difficulty}</b>.</p>
  <div class="grid2">
    <div class="card stat"><div class="v">${fmtC(sim.countryPop())}</div><div class="l">habitants du pays</div></div>
    <div class="card stat"><div class="v">${Math.round(sim.avgMood ?? 60)}%</div><div class="l">moral moyen</div></div>
    <div class="card stat"><div class="v">${fmtC(sim.effectiveHousing())}</div><div class="l">logement effectif</div></div>
    <div class="card stat"><div class="v">${Math.round(sim.unrest)}%</div><div class="l">agitation</div></div>
  </div>
  ${sessionCard()}${objectiveCard()}${alertsCard()}${seasonCard()}${tierCard()}${favorCard()}${seedCard()}
  ${servicesCard()}${capsCard()}
  <div class="grid2">
    <div class="card stat"><div class="v">${pctOf(sim.inequality || 0)}%</div><div class="l">inégalités</div></div>
    <div class="card stat"><div class="v">${pctOf(sim.pollution || 0)}%</div><div class="l">pollution</div></div>
  </div>
  ${districtsCard()}
  <h3>Population et moral</h3>
  <div class="card"><canvas class="chart" id="chart" width="700" height="180" role="img"
    aria-label="Graphique population et moral. Population actuelle ${fmtC(sim.pop)}, moral ${Math.round(sim.avgMood ?? 60)} pour cent."></canvas>
    <p class="muted">Population de la capitale : ${fmtC(sim.pop)} · pays : ${fmtC(sim.countryPop())} · moral : ${Math.round(sim.avgMood ?? 60)} %.</p></div>
  <h3>Métiers</h3><div class="card">${jobRows || '<p class="muted">Aucun habitant.</p>'}</div>
  <h3>Derniers événements</h3><div class="card">${log}<p class="muted">L’histoire complète, année par année, vit dans la <b>Chronique</b>.</p></div>
  <h3>Partie</h3>
  <div class="card">
    <div class="btn-row">
      <button id="saveBtn">💾 Sauvegarder</button>
      <button id="exportBtn">📤 Exporter la sauvegarde</button>
      <label class="import-label">📂 Importer une sauvegarde<input type="file" id="importFile" accept="application/json" hidden></label>
      <button id="resetBtn">Nouvelle partie</button>
    </div>
    <p class="muted">Difficulté (modifiable en cours de partie) :</p>
    <div class="segmented">${Object.entries(DIFFICULTIES).map(([id, d]) =>
      `<button data-difficulty="${id}" class="${sim.difficulty === id ? 'on' : ''}">${d.name}</button>`).join('')}</div>
    <p class="muted">Sauvegarde automatique locale régulière, double emplacement avec somme de contrôle. Reprise instantanée à la réouverture, sessions de 5 minutes comme d’1 heure.</p>
    <p class="muted"><b>Transférer vers l’app installée :</b> ici dans Safari, touche « Exporter la sauvegarde » ; installe GENÈSE sur l’écran d’accueil, ouvre l’app, puis « Importer ma sauvegarde » à l’écran d’accueil (ou ici dans Vue). Ta partie suit, copie de secours conservée.</p>
    ${installCard()}
    <h3>Réglages</h3>
    <label class="switch"><span><b>🔊 Son</b><br><span class="muted">Ambiance et retours sonores procéduraux.</span></span>
      <input type="checkbox" id="settingSound" ${soundOn ? 'checked' : ''}></label>
    <label class="switch"><span><b>✨ Animations</b><br><span class="muted">Météo, transitions et effets. Le réglage système « réduire les animations » reste prioritaire.</span></span>
      <input type="checkbox" id="settingAnimations" ${settings.animations ? 'checked' : ''}></label>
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

// ---------- CONSTRUIRE : hybride auto / manuel, quantités, projets ----------
const BUILD_CATEGORIES = [
  ['🏠 Logement', ['hutte', 'maison', 'immeuble', 'tour_ciel', 'dome_climatique', 'cite_souterraine', 'ville_flottante']],
  ['🌾 Nourriture et ressources', ['ferme', 'grenier', 'bucheron', 'carriere', 'mine', 'entrepot']],
  ['🏥 Services', ['ecole', 'clinique', 'garde', 'marche', 'parc', 'aqueduc', 'temple']],
  ['🎓 Savoir et culture', ['universite', 'laboratoire', 'theatre', 'television']],
  ['🏭 Industrie et futur', ['atelier', 'fonderie', 'usine', 'banque', 'spatioport']],
];
function sitesCard() {
  const sites = [
    ...sim.buildings.filter(b => b.construction > 0).map(b => ({ ...b, placeName: colonyName })),
    ...(sim.settlements || []).flatMap(st => (st.buildings || [])
      .filter(b => b.construction > 0 && !b.auto).map(b => ({ ...b, placeName: st.name }))),
    ...(sim.infrastructures || []).filter(i => i.construction > 0)
      .map(i => ({ type: i.type, infra: true, placeName: `${i.fromName} → ${i.toName}`,
        construction: i.construction, totalDays: i.constructionTotal })),
  ];
  const projects = sim.projects || [];
  if (!sites.length && !projects.length) {
    return `<div class="card"><b>🏗️ Chantiers : 0/${sim.maxSites()}</b>
      <span class="muted"> — les bras sont libres. Chaque bâtiment prend des semaines ou des mois à sortir de terre.</span></div>`;
  }
  return `<div class="card"><div class="obj-kicker">🏗️ File de chantiers · ${sim.activeSites()}/${sim.maxSites()} actifs</div>
    ${sites.slice(0, 10).map(b => `
      <div class="person"><span>${(b.infra ? INFRASTRUCTURES[b.type] : BUILDINGS[b.upgradingTo || b.type]).icon} <b>${(b.infra ? INFRASTRUCTURES[b.type] : BUILDINGS[b.upgradingTo || b.type]).name}</b>
        <span class="muted">· ${esc(b.placeName)}</span>
        ${b.upgradingTo ? `<span class="muted">(amélioration de ${BUILDINGS[b.type].name.toLowerCase()})</span>` : ''}
        ${b.upgradingLevel ? `<span class="muted">(densification niveau ${b.upgradingLevel})</span>` : ''}</span>
        <span class="meta">${Math.round(constructionProgress(b) * 100)} % · ~${Math.ceil(b.construction)} j</span></div>
      ${bar(constructionProgress(b) * 100)}`).join('')}
    ${sites.length > 10 ? `<p class="muted">… et ${sites.length - 10} autres chantiers.</p>` : ''}
    ${projects.map((pr, i) => pr.kind === 'groupe'
      ? `<div class="person"><span>📦 Projet : <b>${pr.remaining} × ${BUILDINGS[pr.type].name}</b> à bâtir progressivement<br><span class="muted">Quantité réelle, étalée selon chantiers et ressources.</span></span><span class="meta">${pr.total - pr.remaining}/${pr.total}<br><button data-cancel-project="${i}">Annuler</button></span></div>`
      : `<div class="person"><span>${DISTRICT_PROJECTS[pr.id]?.icon || '🏘️'} <b>${DISTRICT_PROJECTS[pr.id]?.name || pr.id}</b> en développement</span><span class="meta">reste ${pr.plan.length} bâtiments<br><button data-cancel-project="${i}">Annuler</button></span></div>`).join('')}
  </div>`;
}

// ---------- GOUVERNER : budgets, grands projets, mandats ----------
function viewGovernance() {
  const G = sim.ensureGovernanceState();
  const era = sim.countryEra();
  const sub = subTab.construire || 'budgets';
  const head = `<h2>🏛️ Gouverner ${esc(colonyName)}</h2>
    <p class="muted">${era.icon} <b>${era.name}</b> · ${fmtC(sim.countryPop())} habitants · ${era.lever}. Tu ne poses plus chaque maison : tu fixes les priorités, le pays construit.</p>
    ${subTabs('construire', [['budgets', '📊 Budgets'], ['projets', '🏗️ Grands projets'], ['mandats', `🧭 Mandats${G.mandates.length ? ' (' + G.mandates.length + ')' : ''}`]])}`;
  if (sub === 'projets') {
    const active = G.projects.map(pr => `<div class="card project-card">
      <div class="person"><span>${pr.icon} <b>${esc(pr.name)}</b><br><span class="muted">Chantier national · aboutissement dans environ ${Math.max(0, Math.ceil((1 - pr.progress) * pr.days / 30))} mois</span></span>
      <span class="meta"><b>${Math.round(pr.progress * 100)} %</b></span></div>
      ${bar(pr.progress * 100, false, 'Avancement du grand projet')}</div>`).join('');
    const cards = Object.entries(GRAND_PROJECTS).map(([id, def]) => {
      const plan = sim.grandProjectPlan(id);
      return `<div class="card grand-project" style="--domain:${def.color}">
        <div class="project-head"><span class="project-icon">${def.icon}</span><span><b>${def.name}</b><br><span class="muted">${esc(def.desc)}</span></span></div>
        <p class="muted">⏳ ${Math.round(def.days / 360 * 10) / 10} ans · ${costText(plan.cost)}${def.place === 'finger' ? ' · 📍 emplacement au doigt sur la carte' : ''}</p>
        ${plan.ok
          ? `<button class="primary-btn" data-grand-project="${id}">${def.place === 'finger' ? '📍 Choisir l’emplacement sur la carte' : '🚀 Lancer le projet'}</button>`
          : `<button class="primary-btn" disabled>🔒 ${esc(plan.reasons[0] || 'Indisponible')}</button>
             <p class="muted">${plan.reasons.map(esc).join(' ')}</p>`}
      </div>`;
    }).join('');
    const history = G.projectHistory.slice(0, 5).map(pr =>
      `<div class="person"><span>${pr.icon} <b>${esc(pr.name)}</b></span><span class="meta">achevé an ${Math.floor((pr.endedDay || 0) / 360) + 1}</span></div>`).join('');
    return head + `<h3>Chantiers nationaux en cours (${G.projects.length}/3)</h3>${active || '<div class="card">Aucun grand projet en cours. Choisis-en un ci-dessous : peu de clics, chacun compte et se voit.</div>'}
      <h3>Lancer un grand projet</h3><div class="project-grid">${cards}</div>
      ${history ? `<h3>Projets achevés</h3><div class="card">${history}</div>` : ''}`;
  }
  if (sub === 'mandats') {
    const cards = G.mandates.map(m => {
      const progress = sim.mandateProgress(m);
      return `<div class="card mandate-card">
        <div class="obj-kicker">${m.icon} ${m.status === 'actif' ? 'Mandat en cours' : 'Proposition de ' + esc(m.advisor)} · échéance an ${Math.floor(m.deadlineDay / 360) + 1}</div>
        <b>${esc(m.title)}</b> <span class="muted">${fmtC(m.current)} / ${fmtC(m.target)}</span>
        ${bar(progress * 100, false, 'Progression du mandat')}
        <p class="muted">${esc(m.text)} Récompense : ${fmtC(m.reward.pieces)} pièces, faveur +${m.reward.favor}. Échec borné : agitation +5, jamais de game over.</p>
        ${m.status === 'propose' ? `<div class="btn-row mandate-actions">
          <button class="primary-btn" data-mandate="${m.id}:accepter">✅ Accepter</button>
          <button data-mandate="${m.id}:negocier" ${m.negotiated ? 'disabled' : ''}>🤝 Négocier (−20 % cible, +2 ans)</button>
          <button data-mandate="${m.id}:refuser">✕ Refuser</button></div>`
          : `<p class="muted">Accepté an ${Math.floor((m.acceptedDay || 0) / 360) + 1}${m.negotiated ? ' après négociation' : ''}.</p>`}
      </div>`;
    }).join('');
    const history = G.mandateHistory.slice(0, 6).map(m =>
      `<div class="person"><span>${m.icon} <b>${esc(m.title)}</b></span><span class="meta">${m.status === 'reussi' ? '✅ accompli' : m.status === 'echoue' ? '⚠️ manqué' : m.status}</span></div>`).join('');
    return head + `<p class="muted">Ton ministre conseiller propose des objectifs chiffrés, datés et négociables. Ils remplacent l’ancienne barre de palier.</p>
      ${cards || '<div class="card">Aucun mandat pour le moment. Ton ministre prépare la prochaine proposition.</div>'}
      <div class="btn-row"><button id="askMandatesBtn">🧭 Demander une analyse au ministre</button></div>
      ${history ? `<h3>Historique des mandats</h3><div class="card">${history}</div>` : ''}`;
  }
  const envelope = Math.round(sim.budgetEnvelope());
  const rows = Object.entries(BUDGET_DOMAINS).map(([id, def]) => {
    const fx = sim.budgetEffect(id);
    return `<div class="card budget-card" style="--domain:${def.color}">
      <div class="budget-head"><span class="budget-icon">${def.icon}</span>
        <span class="budget-title"><b>${def.name}</b><span class="muted">${esc(def.desc)}</span></span>
        <span class="budget-share" id="budgetShare-${id}">${fx.share} %</span></div>
      <input type="range" min="0" max="55" step="1" value="${Math.round(fx.share)}"
        data-budget="${id}" aria-label="Budget ${def.name} en pour cent du budget national">
      <div class="budget-meta"><span>Capacité <b>${fx.capacity} %</b> · ${fx.trend}</span>
        <span>~${fmtC(fx.monthly)} pièces/mois</span></div>
      ${bar(fx.capacity, fx.capacity < 40, 'Capacité ' + def.name)}
      <p class="muted budget-effect" id="budgetEffect-${id}">${esc(def.effect)}. Les villes bâtissent et densifient visiblement quand ce poste est fort.</p>
    </div>`;
  }).join('');
  return head + `<div class="card budget-summary">
      <div class="person"><span><b>Enveloppe mensuelle du pays</b><br><span class="muted">Assise fiscale de ${fmtC(sim.countryPop())} habitants, taxes ${sim.laws.taxes} %. Déplacer un curseur rééquilibre les autres postes à 100 %.</span></span>
      <span class="meta"><b>${fmtC(envelope)}</b><br>pièces/mois</span></div>
      ${G.visibleGrowth.lastText ? `<p class="muted">🏗️ Dernier effet visible : ${esc(G.visibleGrowth.lastText)} (${G.visibleGrowth.buildings} bâtiments, ${G.visibleGrowth.densified} densifications par les budgets.)</p>` : ''}
    </div>
    <div class="budget-grid">${rows}</div>
    <p class="muted">Astuce session de 5 minutes : un curseur, un mandat, un zoom planète. Le pays fait le reste sous tes yeux.</p>`;
}
function bindGovernance() {
  const c = $('#tabContent');
  c.querySelectorAll('[data-budget]').forEach(input => {
    input.addEventListener('input', () => {
      const res = sim.setBudget(input.dataset.budget, +input.value);
      if (!res.ok) return;
      for (const [id, share] of Object.entries(res.after)) {
        const el = c.querySelector(`[data-budget="${id}"]`);
        if (el && el !== input) el.value = Math.round(share);
        const label = c.querySelector('#budgetShare-' + id);
        if (label) label.textContent = share + ' %';
      }
      const fx = c.querySelector('#budgetEffect-' + input.dataset.budget);
      if (fx) fx.textContent = res.effect.text;
      renderHUD();
    });
    input.addEventListener('change', () => {
      toast(sim.budgetEffect(input.dataset.budget).text);
      sfx.click(); renderPanel(true); save();
    });
  });
  c.querySelectorAll('[data-grand-project]').forEach(b => b.onclick = () => {
    const type = b.dataset.grandProject;
    const def = GRAND_PROJECTS[type];
    if (def.place === 'finger') {
      pendingGrandProject = type;
      tab = 'vue'; renderPanel(); openSheet('closed');
      toast(`📍 Touche la carte à l’emplacement de « ${def.name} » — pays, continent ou planète.`);
      sfx.click(); return;
    }
    const res = sim.launchGrandProject(type);
    if (res.ok) { toast(`${def.icon} Grand projet lancé : ${res.project.name}`); sfx.objective(); }
    else { toast(res.reasons.join(' ')); sfx.error(); }
    renderHUD(); renderPanel(true); save();
  });
  c.querySelectorAll('[data-mandate]').forEach(b => b.onclick = () => {
    const [id, action] = b.dataset.mandate.split(':');
    const res = sim.respondMandate(id, action);
    if (res.ok) {
      toast(action === 'accepter' ? `✅ Mandat accepté : ${res.mandate.title}`
        : action === 'negocier' ? `🤝 Mandat négocié : cible ${fmtC(res.mandate.target)}, échéance an ${Math.floor(res.mandate.deadlineDay / 360) + 1}`
        : `✕ Mandat refusé : le ministre en tiendra compte.`);
      sfx.objective();
    } else { toast(res.reason); sfx.error(); }
    renderHUD(); renderPanel(true); save();
  });
  const ask = c.querySelector('#askMandatesBtn');
  if (ask) ask.onclick = () => {
    const fresh = sim.generateMandates(true);
    toast(fresh.length ? `🧭 ${fresh.length} nouveau${fresh.length > 1 ? 'x' : ''} mandat${fresh.length > 1 ? 's' : ''} déposé${fresh.length > 1 ? 's' : ''}.` : '🧭 Ton ministre n’a rien de nouveau à proposer pour le moment.');
    sfx.click(); renderPanel(true); save();
  };
}

function buildCard(id) {
  const b = BUILDINGS[id];
  const targetId = currentBuildTarget();
  const targetBuildings = targetId === 'capital' ? sim.buildings
    : (sim.settlementById(targetId)?.buildings || []);
  const total = targetBuildings.filter(x => x.type === id).length;
  const done = targetBuildings.filter(x => x.type === id && !(x.construction > 0)).length;
  const inProgress = total - done;
  const reason = buildBlockReasonCurrent(id);
  const cost = sim.costOf(id);
  const qtyLocked = buildMode === 'auto' && !sim.quantityUnlocked(buildQty);
  const disabled = !!reason || qtyLocked;
  const meta = [
    b.housing ? `loge ${b.housing}` : '',
    b.jobs ? `${b.jobs} emplois` : '',
    b.service ? `${b.service} ~${fmtC(b.serviceCap)} hab.` : '',
    `chantier ${b.days} j`,
    `entretien ${fmtFr(b.upkeep, 3)}/j`,
  ].filter(Boolean).join(' · ');
  return `<button class="build" data-build="${id}" ${disabled ? 'disabled' : ''}
      title="${esc(reason || (qtyLocked ? `Quantité ×${buildQty} dès l’échelle ${TIERS[QUANTITY_UNLOCK[buildQty]].name}` : ''))}">
    <span class="ic">${b.icon}</span>
    <span class="nm">${b.name}${total ? ` ×${total}` : ''}${inProgress ? ` <span class="wip">(${inProgress} en chantier)</span>` : ''}</span>
    <span class="ds">${esc(b.desc)}</span>
    <span class="meta-line">${meta}</span>
    <span class="cost">${costText(cost)}${buildMode === 'auto' && buildQty > 1 ? ` <span class="muted">/ bâtiment, ×${buildQty} en projet</span>` : ''}</span>
    ${reason ? `<span class="blocked">🔒 ${esc(reason)}</span>` : ''}
  </button>`;
}
function viewBuild() {
  if (!sim.quantityUnlocked(buildQty)) buildQty = [100, 50, 10, 5, 1].find(q => sim.quantityUnlocked(q)) || 1;
  const qtyButtons = [1, 5, 10, 50, 100].map(q => {
    const unlocked = sim.quantityUnlocked(q);
    return `<button data-qty="${q}" class="${buildQty === q ? 'on' : ''}" ${unlocked ? '' : 'disabled'}
      title="${unlocked ? `Construire ×${q}` : `Débloqué à l’échelle ${TIERS[QUANTITY_UNLOCK[q]].name}`}">×${q}${unlocked ? '' : ' 🔒'}</button>`;
  }).join('');
  const nextQty = [5, 10, 50, 100].find(q => !sim.quantityUnlocked(q));
  const needle = buildFilter.trim().toLowerCase();
  const visibleIds = ids => ids.filter(id => {
    const def = BUILDINGS[id];
    if (buildOnlyReady && buildBlockReasonCurrent(id)) return false;
    if (needle && !(def.name + ' ' + def.desc).toLowerCase().includes(needle)) return false;
    return true;
  });
  const categories = BUILD_CATEGORIES.map(([title, ids], idx) => {
    const shown = visibleIds(ids);
    if (!shown.length) return '';
    return `<h3 id="build-cat-${idx}">${title}</h3><div class="build-grid">${shown.map(buildCard).join('')}</div>`;
  }).join('') || '<div class="card">Aucun bâtiment ne correspond au filtre. Élargis la recherche ou décoche « bâtissables maintenant ».</div>';
  const anchors = BUILD_CATEGORIES.map(([title], idx) =>
    `<button data-build-anchor="${idx}">${title}</button>`).join('');
  const districtProjects = Object.entries(DISTRICT_PROJECTS).map(([id, def]) => {
    const active = (sim.projects || []).find(pr => pr.kind === 'quartier' && pr.id === id);
    const lockedTier = sim.tierIdx < def.tier;
    return `<div class="card tech">
      <div class="st">${def.icon}</div>
      <div style="flex:1"><b>${def.name}</b>
        <div class="muted">${esc(def.desc)}</div>
        <div class="meta-line">Plan : ${def.plan.map(t => BUILDINGS[t].icon).join(' ')} · se développe sur des années, payé bâtiment par bâtiment</div>
        ${active
          ? `<div class="muted">🏗️ En développement — reste ${active.plan.length} bâtiments.</div>${bar((1 - active.plan.length / active.total) * 100)}`
          : `<button data-district="${id}" ${lockedTier ? 'disabled' : ''} style="margin-top:6px">
              ${lockedTier ? `🔒 Dès l’échelle ${TIERS[def.tier].name}` : 'Lancer ce quartier-projet'}</button>`}
      </div></div>`;
  }).join('');
  const wonders = WONDERS.map(w => {
    const st = sim.wonders[w.id];
    const locked = !st && !sim.canStartWonder(w.id);
    const why = sim.pop < w.pop ? `Population ${fmtC(w.pop)} requise`
      : w.tech && !sim.has(w.tech) ? 'Requiert : ' + TECHS.find(t => t.id === w.tech).name
      : w.needsFaith && !sim.faith ? 'Requiert une foi fondée' : '';
    return `<div class="card tech ${st?.built ? 'done' : ''}">
      <div class="st">${w.icon}</div>
      <div style="flex:1"><b>${w.name}</b> ${st?.built ? '✅' : ''}
      <div class="muted">${w.desc}</div>
      ${st && !st.built ? bar(st.progress * 100) + `<span class="muted">Chantier : ${Math.round(st.progress * 100)} % — consomme pierre et bois au fil des jours</span>` : ''}
      ${!st ? `<div class="cost">${costText(w.cost)} · chantier de plusieurs années</div>
        <button data-wonder="${w.id}" ${locked ? 'disabled' : ''} style="margin-top:6px">${locked ? '🔒 ' + why : 'Ouvrir le chantier'}</button>` : ''}
      </div></div>`;
  }).join('');
  const targetId = currentBuildTarget();
  const target = buildTargetPlace();
  const targetStats = targetId === 'capital' ? null : sim.settlementStats(target);
  const targetButtons = [{ id: 'capital', name: colonyName, icon: '👑' },
    ...(sim.settlements || []).map(st => ({ id: st.id, name: st.name, icon: SETTLEMENT_TYPES[st.type]?.icon || '🏡' }))]
    .map(pl => `<button data-build-target="${pl.id}" class="${targetId === pl.id ? 'on' : ''}">${pl.icon} ${esc(pl.name)}</button>`).join('');
  return `<h2>Construire — ${esc(target.name)}</h2>
  <p class="muted">Choisis le lieu, puis bâtis comme dans la capitale : mêmes coûts croissants, chantiers dans le temps et zéro superposition. Les villes rivales restent visitables, jamais constructibles.</p>
  <div class="segmented territory-targets" role="group" aria-label="Lieu de construction">${targetButtons}</div>
  ${targetStats ? `<div class="card"><b>${esc(target.name)}</b> · ${fmtC(target.pop)} habitants · ${targetStats.buildings} bâtiments · logement local ${fmtC(targetStats.housing)} · services ${Math.round(targetStats.serviceIndex * 100)} % · nourriture locale ${targetStats.foodDays} jours.<br>
    <span class="muted">Stocks locaux : ${Object.entries(target.stock || {}).filter(([, v]) => v >= 1).map(([r, v]) => `${RES_ICON[r] || ''} ${fmtC(v)}`).join(' · ') || 'vides'} — les surplus partent en convois visibles si l’export automatique est actif (Monde → Territoire).</span></div>`
  : `<p class="muted">Logement effectif <b>${fmtC(sim.effectiveHousing())}</b> pour ${fmtC(sim.pop)} habitants. Les coûts montent avec le nombre de bâtiments du même type dans tout le pays.</p>`}
  <div class="segmented" role="group" aria-label="Mode de construction">
    <button data-buildmode="auto" class="${buildMode === 'auto' ? 'on' : ''}">✨ Automatique</button>
    <button data-buildmode="manuel" class="${buildMode === 'manuel' ? 'on' : ''}">📍 Manuel précis</button>
  </div>
  ${buildMode === 'auto' ? `
    <div class="segmented qty" role="group" aria-label="Quantité">${qtyButtons}</div>
    <p class="muted">${buildQty > 1
      ? `×${buildQty} devient un <b>projet</b> bâti progressivement, limité par ressources, chantiers et espace — pas de spam gratuit.`
      : 'Un toucher = un chantier, placé au meilleur endroit.'}
      ${nextQty ? ` ×${nextQty} se débloque à l’échelle <b>${TIERS[QUANTITY_UNLOCK[nextQty]].name}</b>.` : ''}</p>`
  : '<p class="muted">Mode avancé : choisis un bâtiment, puis touche la carte. Le fantôme montre l’emprise réelle et la raison d’un refus.</p>'}
  <div class="card build-tools">
    <label for="buildSearch"><b>Rechercher un bâtiment</b></label>
    <input id="buildSearch" type="search" value="${esc(buildFilter)}" placeholder="Ex. ferme, école, aqueduc…">
    <label class="switch compact-switch"><span><b>Bâtissables maintenant</b><br><span class="muted">Masque les bâtiments verrouillés ou inabordables.</span></span>
      <input type="checkbox" id="buildOnlyReady" ${buildOnlyReady ? 'checked' : ''}></label>
    <div class="btn-row anchor-row">${anchors}</div>
  </div>
  ${sitesCard()}
  ${categories}
  ${targetId === 'capital'
    ? `<h3>🏘️ Quartiers-projets</h3>
       <p class="muted">Des morceaux de ville pensés comme des ensembles, qui grandissent organiquement rue après rue.</p>
       ${districtProjects}
       <h3>Grands projets — merveilles</h3>${wonders}`
    : `<div class="card"><b>🏘️ Quartiers-projets et merveilles : capitale seulement pour cette phase.</b>
       <span class="muted">Ici, bâtis bâtiment par bâtiment, en automatique, en quantités ou au doigt ; les habitants développent aussi l’essentiel eux-mêmes avec le stock local.</span></div>`}`;
}
function bindBuild() {
  document.querySelectorAll('[data-build-target]').forEach(b => b.onclick = () => {
    buildTargetId = b.dataset.buildTarget;
    placing = null; placingCandidate = null; $('#placing').hidden = true;
    const place = buildTargetPlace();
    if (place.id === 'capital') homeCam();
    else goToPlace({ ...place, kind: 'implantation' }, 'ville');
    renderPanel(true); sfx.click();
    toast(`🏗️ Construction à ${place.name}`);
  });
  const search = $('#buildSearch');
  if (search) search.oninput = () => { buildFilter = search.value; renderPanel(true); };
  const only = $('#buildOnlyReady');
  if (only) only.onchange = () => { buildOnlyReady = only.checked; renderPanel(true); };
  document.querySelectorAll('[data-build-anchor]').forEach(b => b.onclick = () => {
    document.getElementById('build-cat-' + b.dataset.buildAnchor)
      ?.scrollIntoView({ behavior: motionScale() ? 'smooth' : 'auto', block: 'start' });
  });
  document.querySelectorAll('[data-cancel-project]').forEach(b => b.onclick = () => {
    if (sim.cancelProject(+b.dataset.cancelProject)) {
      toast('Projet annulé : les chantiers déjà ouverts continuent.');
      renderHUD(); renderPanel(true); save();
    }
  });
  document.querySelectorAll('[data-buildmode]').forEach(b => b.onclick = () => {
    buildMode = b.dataset.buildmode;
    if (buildMode === 'auto') { placing = null; $('#placing').hidden = true; }
    renderPanel();
  });
  document.querySelectorAll('[data-qty]').forEach(b => b.onclick = () => {
    buildQty = +b.dataset.qty;
    renderPanel();
  });
  document.querySelectorAll('[data-wonder]').forEach(b => b.onclick = () => {
    if (sim.startWonder(b.dataset.wonder)) { sfx.tier(); toast('🏗️ Chantier de merveille ouvert !'); renderPanel(true); save(); }
  });
  document.querySelectorAll('[data-district]').forEach(b => b.onclick = () => {
    if (sim.startDistrictProject(b.dataset.district)) {
      sfx.tier();
      toast(`🏘️ ${DISTRICT_PROJECTS[b.dataset.district].name} : le quartier va grandir`);
      renderHUD(); renderPanel(true); save();
    } else { sfx.error(); toast('Quartier-projet impossible pour le moment'); }
  });
  document.querySelectorAll('[data-build]').forEach(b => b.onclick = () => {
    const type = b.dataset.build;
    if (buildMode === 'manuel') {
      placing = type;
      const targetId = currentBuildTarget();
      const spot = targetId === 'capital' ? sim.findBuildSpot(type)
        : sim.findSettlementSpot(sim.settlementById(targetId), type);
      placingCandidate = spot ? { x: spot.x, y: spot.y } : { x: 1, y: 1 };
      pointerPos = { ...placingCandidate };
      if (scaleLevel().id !== 'village' && scaleLevel().id !== 'ville') setScaleView('village');
      if (isMobileUI()) setSheet('closed');
      updatePlacingBar();
      toast(`📍 Glisse l’aperçu, puis « Bâtir ici »`);
      return;
    }
    const placed = sim.buildAutoAt(currentBuildTarget(), type, buildQty);
    if (placed > 0) {
      sfx.build();
      const targetBuildings = currentBuildTarget() === 'capital' ? sim.buildings
        : (sim.settlementById(currentBuildTarget())?.buildings || []);
      const newest = targetBuildings[targetBuildings.length - 1];
      if (newest) { burst(newest.x, newest.y); floater(newest.x, newest.y - 0.03, `+ ${BUILDINGS[type].name}`); }
      toast(buildQty > 1
        ? `📦 Projet lancé à ${buildTargetPlace().name} : ${placed} × ${BUILDINGS[type].name}, bâtis progressivement`
        : `🏗️ ${BUILDINGS[type].name} à ${buildTargetPlace().name} : chantier ouvert au bon endroit`);
      renderHUD(); renderPanel(true); save();
    } else {
      sfx.error();
      toast(buildBlockReasonCurrent(type) || 'Construction impossible ici');
    }
  });
}

// ---------- PEUPLE : top 50 par talents, fiches, nominations ----------
const TALENT_ICONS = { genie: '🧠', force: '💪', politique: '🗣️', influence: '🌟', art: '🎨', foi: '✦', commerce: '⚖️', medecine: '✚' };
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
function personChip(rec, label) {
  if (!rec) return '';
  return `<button class="person-chip" data-person-row="${rec.id}">
    <span class="muted">${label}</span><b>${esc(rec.name)}</b>
    <span class="muted">${rec.alive === false ? '† mémoire' : Math.floor(rec.age || 0) + ' ans'} · gén. ${rec.generation || 1}</span>
  </button>`;
}
function genealogyHtml(a) {
  const tree = sim.familyTree ? sim.familyTree(a.id, 3) : null;
  if (!tree) return '';
  const parents = tree.parents || [];
  const grandparents = parents.flatMap(p => p.parents || []);
  const children = tree.children || [];
  const lineage = tree.lineageInfo || {};
  return `<div class="genealogy">
    <div class="obj-kicker">🌳 Lignée ${esc(a.lineage || '')} · génération ${a.generation || 1}</div>
    <p class="muted">« ${esc(lineage.motto || '')} » · prestige ${Math.round(lineage.prestige || 0)}
      ${lineage.crisisMarks?.length ? `· crises traversées : ${lineage.crisisMarks.map(esc).join(', ')}` : ''}
      ${a.crisisMarks?.length ? `<br>Marques personnelles : ${a.crisisMarks.map(esc).join(', ')}` : ''}</p>
    ${grandparents.length ? `<div class="tree-row"><span class="tree-label">Grands-parents</span>${grandparents.map(g => personChip(g, 'grand-parent')).join('')}</div>` : ''}
    ${parents.length ? `<div class="tree-row"><span class="tree-label">Parents</span>${parents.map(p => personChip(p, 'parent')).join('')}</div>` : '<p class="muted">Fondateur ou migrant : la lignée commence ici.</p>'}
    <div class="tree-row"><span class="tree-label">Personnage</span>${personChip(tree, 'sélectionné')}
      ${tree.partner ? personChip(tree.partner, 'conjoint') : ''}</div>
    ${children.length ? `<div class="tree-row"><span class="tree-label">Enfants</span>${children.map(c => personChip(c, 'enfant')).join('')}</div>` : ''}
    <p class="muted">Touche un parent ou un enfant pour remonter la lignée sur trois générations. Talents, trait, fortune et parfois rôle se transmettent.</p>
  </div>`;
}
function dynastiesCard() {
  const lineages = sim.lineageSummaries ? sim.lineageSummaries(6) : [];
  if (!lineages.length) return '';
  return `<h3>🌳 Lignées et dynasties</h3><div class="card">${lineages.map(l => `
    <div class="person"><span><b>Lignée ${esc(l.name)}</b> <span class="muted">· « ${esc(l.motto)} »</span><br>
      <span class="muted">${l.members} membres vivants · ${l.maxGeneration} génération${l.maxGeneration > 1 ? 's' : ''} · aîné ${Math.floor(l.oldest || 0)} ans${l.roles ? ` · ${l.roles} rôle${l.roles > 1 ? 's' : ''}` : ''}${l.crisisMarks?.length ? `<br>Crises traversées : ${l.crisisMarks.map(esc).join(', ')}` : ''}${l.topAlliance ? `<br>🤝 Alliance : ${esc(l.topAlliance[0])}` : ''}${l.topRivalry && l.topRivalry[1] > 2 ? ` · ⚔️ Rivalité : ${esc(l.topRivalry[0])}` : ''}</span></span>
      <span class="meta">prestige ${Math.round(l.prestige)}<br>fortune ${fmtC(l.wealth || 0)}</span></div>`).join('')}
    <p class="muted">Mariages = alliances de lignées, naissances = talents hérités, décès = fortune et parfois rôle transmis à un enfant adulte.</p></div>`;
}
function questsCard() {
  sim.ensurePeopleState();
  const quests = sim.people.quests || [];
  const history = sim.people.questHistory || [];
  const rows = quests.map(q => {
    if (q.status === 'active') return `<div class="card objective quest-card">
      <div class="obj-kicker">${q.icon} Quête active · ${esc(QUEST_KINDS[q.kind]?.label || q.kind)}</div>
      <b>${esc(q.title)}</b>
      <p class="muted">${esc(q.text)}</p>
      ${bar((q.progress || 0) * 100, false, 'Progression de la quête')}
      <p class="muted">Choix : ${esc(q.choices.find(c => c.id === q.choiceId)?.label || '')} · aboutissement dans environ ${Math.max(0, Math.ceil((1 - (q.progress || 0)) * q.duration))} jours.</p>
    </div>`;
    return `<div class="card objective quest-card">
      <div class="obj-kicker">${q.icon} Quête proposée · ${esc(QUEST_KINDS[q.kind]?.label || q.kind)} · ${esc(q.placeName)}</div>
      <b>${esc(q.title)}</b>
      <p>${esc(q.text)}</p>
      <p class="muted">Demandée par <button class="link-btn" data-person-row="${q.agentId}">${esc(q.agentName)}</button>, lignée ${esc(q.lineage)}. Sans réponse, elle expire en l’an ${Math.floor(q.expiresDay / 360) + 1}.</p>
      ${q.choices.map(c => `<button class="choice" data-quest-accept="${q.id}:${c.id}">
        <b>${esc(c.label)} · ${costText(c.cost)}</b><span>${esc(c.desc)}</span></button>`).join('')}
      <button data-quest-refuse="${q.id}" class="danger-btn">Refuser cette demande</button>
    </div>`;
  }).join('');
  const done = history.slice(0, 6).map(q => `<div class="person">
    <span>${q.icon} <b>${esc(q.title)}</b><br><span class="muted">${q.status === 'terminee' ? 'accomplie' : q.status === 'refusee' ? 'refusée' : 'expirée'} · ${esc(q.placeName)} · lignée ${esc(q.lineage)}</span></span>
    <span class="meta">${q.status === 'terminee' ? '✅ trace durable' : '—'}</span></div>`).join('');
  return `<h3>🧭 Quêtes de personnages</h3>
    ${rows || '<div class="card"><p class="muted">Aucune demande pour le moment. Les quêtes naissent du monde joué : espèce protégée, quarantaine, lignée, culture de colonie, foi, école, reconstruction. Jamais une banque fixe.</p></div>'}
    ${done ? `<div class="card"><h4>Mémoire des quêtes</h4>${done}</div>` : ''}`;
}
function personFiche(entry) {
  if (!entry) return '';
  const a = entry.agent;
  const partner = sim.agents.find(p => p.id === a.partner);
  const isProdige = (sim.prodigies || []).some(pr => pr.agentId === a.id);
  const party = (sim.parties || []).find(p => p.leaderId === a.id);
  const roleButtons = Object.entries(ROLE_LABELS).map(([role, label]) => {
    let disabled = '', why = '';
    if (['universite', 'laboratoire', 'theatre', 'television'].includes(role) && !sim.countB(role)) {
      disabled = 'disabled'; why = ` (bâtir : ${BUILDINGS[role].name})`;
    }
    if (role === 'parti' && sim.pop < 300) { disabled = 'disabled'; why = ' (dès 300 hab.)'; }
    if (role === 'parti' && party) { disabled = 'disabled'; why = ' (déjà chef)'; }
    return `<button data-role="${role}" data-agent="${a.id}" ${disabled}
      class="${a.role === role ? 'on' : ''}">${a.role === role ? '👑 ' : ''}${label}${why}</button>`;
  }).join('');
  return `<div class="card objective" id="personFiche">
    <div class="obj-kicker">${TALENT_ICONS[entry.talent]} Fiche · talent dominant ${TALENT_NAMES[entry.talent]} ${entry.score}</div>
    <b>${a.sex === 'f' ? '♀' : '♂'} ${esc(a.name)}</b>
    <span class="muted"> · ${JOB_NAMES[a.job]} · ${Math.floor(a.age)} ans · trait ${a.trait}${a.faith ? ' · ✦ ' + esc(a.faith) : ''}</span>
    ${isProdige ? '<div>🧠 <b>Prodige reconnu</b> — ses découvertes font avancer la recherche.</div>' : ''}
    ${party ? `<div>🗳️ Chef du <b>${esc(party.name)}</b> (${Math.round(party.support)} % de soutien)</div>` : ''}
    ${a.role ? `<div>👑 Rôle actuel : <b>${ROLE_LABELS[a.role]}</b></div>` : ''}
    <p class="muted">Moral ${Math.round(a.mood)}% · santé ${Math.round(a.health)}% · éducation ${a.education.toFixed(1)}/10 · richesse ${Math.round(a.wealth)}${partner ? ` · conjoint${a.sex === 'f' ? 'e' : ''} de ${esc(partner.name)}` : ''}${a.children ? ` · ${a.children} enfant${a.children > 1 ? 's' : ''}` : ''}</p>
    <div class="talent-scores">${TALENTS.map(t => `
      <div class="service"><span>${TALENT_ICONS[t]} ${TALENT_NAMES[t]}</span><b>${Math.round(entry.scores[t])}</b>
      ${bar(Math.min(100, entry.scores[t]))}</div>`).join('')}
    </div>
    ${genealogyHtml(a)}
    <p class="muted">Nommer ce personnage (tu places tes pions ; leur vie reste autonome) :</p>
    <div class="btn-row">${roleButtons}</div>
  </div>`;
}
function viewPeople() {
  const ages = { enfants: 0, adultes: 0, aines: 0 };
  for (const a of sim.agents) ages[a.age < 14 ? 'enfants' : a.age >= 65 ? 'aines' : 'adultes']++;
  const top = sim.topTalents ? sim.topTalents(50) : [];
  if (!sim.agents.some(a => a.id === selectedPersonId)) selectedPersonId = top[0]?.agent.id ?? null;
  const selected = top.find(e => e.agent.id === selectedPersonId)
    || (() => {
      const a = sim.agents.find(x => x.id === selectedPersonId);
      if (!a || !sim.talentScores) return null;
      const scores = sim.talentScores(a);
      const [talent, score] = Object.entries(scores).sort((x, y) => y[1] - x[1])[0];
      return { agent: a, scores, talent, score: Math.round(score) };
    })();
  const filters = [['tout', 'Tous'], ...TALENTS.map(t => [t, `${TALENT_ICONS[t]} ${TALENT_NAMES[t]}`])];
  const filtered = talentFilter === 'tout' ? top : top.filter(e => e.talent === talentFilter);
  const pageSize = 15;
  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  peoplePage = Math.max(0, Math.min(pageCount - 1, peoplePage));
  const shown = filtered.slice(peoplePage * pageSize, (peoplePage + 1) * pageSize);
  const groups = talentFilter === 'tout'
    ? TALENTS.map(t => [t, shown.filter(e => e.talent === t)]).filter(([, rows]) => rows.length)
    : [[talentFilter, shown]];
  const rankOf = new Map(top.map((e, i) => [e.agent.id, i + 1]));
  const talentList = groups.map(([talent, rows]) => `
    <h3>${TALENT_ICONS[talent]} ${TALENT_NAMES[talent]} <span class="muted">(${rows.length})</span></h3>
    <div class="card talent-card">${rows.map(e => {
      const a = e.agent;
      const badges = [
        a.role ? `👑 ${ROLE_LABELS[a.role]}` : '',
        (sim.prodigies || []).some(pr => pr.agentId === a.id) ? '🧠 prodige' : '',
        (sim.parties || []).some(p => p.leaderId === a.id) ? '🗳️ chef de parti' : '',
      ].filter(Boolean).join(' · ');
      return `<button class="talent-row ${a.id === selectedPersonId ? 'on' : ''}" data-person-row="${a.id}">
        <span class="rank">#${rankOf.get(a.id)}</span>
        <span class="who"><b>${esc(a.name)}</b><br><span class="muted">${JOB_NAMES[a.job]} · ${Math.floor(a.age)} ans · ${a.trait}${badges ? `<br>${badges}` : ''}</span></span>
        <span class="score">${e.score}</span></button>`;
    }).join('') || '<p class="muted">Personne dans ce talent pour le moment.</p>'}</div>`).join('');
  const sorted = [...sim.agents].sort((a, b) => b.mood - a.mood);
  const faces = [...sorted.slice(0, 6), ...sorted.slice(-3)].map(a => `<div class="person">
    <span>${a.sex === 'f' ? '♀' : '♂'} <b>${esc(a.name)}</b><br><span class="muted">${JOB_NAMES[a.job]} · ${a.trait}${a.faith ? ' · ✦' : ''}${a.sick > 0 ? ' · 🤒' : ''}</span></span>
    <span class="meta">${Math.floor(a.age)} ans<br>moral ${Math.round(a.mood)}% · santé ${Math.round(a.health)}%</span></div>`).join('');
  const sub = subTab.peuple || 'talents';
  const questCount = (sim.people?.quests || []).filter(q => q.status === 'proposee').length;
  return `<h2>Le peuple</h2>
  <p class="muted">Chaque habitant vit sa vie ; les <b>${top.length} plus remarquables</b> sont classés par talent dominant.
  Nomme-les, suis leurs lignées sur trois générations, réponds à leurs quêtes.</p>
  ${subTabs('peuple', [['talents', '⭐ Talents'], ['lignees', '🌳 Lignées'], ['quetes', `🧭 Quêtes${questCount ? ' (' + questCount + ')' : ''}`]])}
  ${sub === 'quetes' ? questsCard() : ''}
  ${sub === 'lignees' ? personFiche(selected) + dynastiesCard() + notablesCard() : ''}
  <div class="grid2">
    <div class="card stat"><div class="v">${fmtC(ages.enfants)}</div><div class="l">enfants</div></div>
    <div class="card stat"><div class="v">${fmtC(ages.adultes)}</div><div class="l">adultes</div></div>
    <div class="card stat"><div class="v">${fmtC(ages.aines)}</div><div class="l">aînés</div></div>
    <div class="card stat"><div class="v">${fmtC(sim.stats.naissances)}</div><div class="l">naissances totales</div></div>
  </div>
  ${(sim.roleVacancies || []).length ? `<div class="card" style="border-color:var(--accent2)"><div class="obj-kicker">👑 Postes vacants</div>
    ${(sim.roleVacancies || []).map(r => `<p>⚠️ <b>${ROLE_LABELS[r] || r}</b> est vacant. Choisis un successeur ci-dessous et nomme-le dans sa fiche.</p>`).join('')}
  </div>` : ''}
  ${sub === 'talents' ? personFiche(selected) : ''}
  ${sub === 'talents' ? `<div class="subtabs">${filters.map(([id, label]) =>
    `<button data-talent-filter="${id}" class="${talentFilter === id ? 'on' : ''}">${label}</button>`).join('')}</div>
  <div class="btn-row pager">
    <button data-people-page="-1" ${peoplePage <= 0 ? 'disabled' : ''}>← Précédent</button>
    <span class="muted">Page ${peoplePage + 1}/${pageCount} · ${filtered.length} personnages</span>
    <button data-people-page="1" ${peoplePage >= pageCount - 1 ? 'disabled' : ''}>Suivant →</button>
  </div>
  ${talentList || '<div class="card">Aucun adulte pour le moment : laisse la colonie grandir.</div>'}` : ''}
  ${sub === 'talents' ? notablesCard() + dynastiesCard() : ''}
  <h3>Visages de la colonie</h3>
  <div class="card">${faces || '<p class="muted">Personne… la colonie s’est éteinte.</p>'}</div>
  <p class="muted">Morts : ${fmtC(sim.stats.morts)} · migrants accueillis : ${fmtC(sim.stats.migrants)} · révoltes : ${sim.stats.revoltes} · crimes : ${sim.stats.crimes}</p>`;
}
function bindPeople() {
  document.querySelectorAll('[data-talent-filter]').forEach(b => b.onclick = () => {
    talentFilter = b.dataset.talentFilter;
    peoplePage = 0;
    renderPanel();
  });
  document.querySelectorAll('[data-people-page]').forEach(b => b.onclick = () => {
    peoplePage += +b.dataset.peoplePage;
    renderPanel(true);
  });
  document.querySelectorAll('[data-person-row]').forEach(b => b.onclick = () => {
    selectedPersonId = +b.dataset.personRow;
    renderPanel(true);
    $('#personFiche')?.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth', block: 'start' });
  });
  document.querySelectorAll('[data-quest-accept]').forEach(b => b.onclick = () => {
    const [id, choiceId] = b.dataset.questAccept.split(':');
    const quest = sim.questById(id);
    const choice = quest?.choices.find(c => c.id === choiceId);
    if (choice && !confirm(`${quest.title}\n\n${choice.label}\nCoût : ${costText(choice.cost)}`)) return;
    const res = sim.acceptQuest(id, choiceId);
    if (res.ok) { sfx.objective(); toast(`${quest.icon} Quête acceptée : ${quest.title}`); renderHUD(); renderPanel(true); save(); }
    else { sfx.error(); toast(res.reasons.join(' ')); }
  });
  document.querySelectorAll('[data-quest-refuse]').forEach(b => b.onclick = () => {
    const quest = sim.questById(b.dataset.questRefuse);
    if (quest && confirm(`Refuser la demande de ${quest.agentName} ?\n\n${quest.title}`) && sim.refuseQuest(quest.id)) {
      sfx.alert(); toast('Quête refusée'); renderPanel(true); save();
    }
  });
  document.querySelectorAll('[data-role]').forEach(b => b.onclick = () => {
    const agent = sim.agents.find(a => a.id === +b.dataset.agent);
    if (sim.assignRole(+b.dataset.agent, b.dataset.role)) {
      sfx.faith();
      toast(b.dataset.role === 'parti'
        ? `🗳️ ${agent.name} fonde un parti !`
        : `👑 ${agent.name} devient ${ROLE_LABELS[b.dataset.role].toLowerCase()}`);
      renderPanel(true); save();
    } else {
      sfx.error();
      toast(b.dataset.role === 'parti' && sim.pop < 300
        ? 'Il faut 300 habitants pour fonder un parti'
        : 'Nomination impossible (institution absente ?)');
    }
  });
}

// ---------- INSTITUTIONS : recherche, université, culture, prix ----------
function viewTech() {
  const current = TECHS.find(t => t.id === sim.research);
  const rows = TECHS.map(t => {
    const done = sim.has(t.id), isCurrent = sim.research === t.id;
    const reason = sim.researchBlockReason(t.id);
    const queuedAt = (sim.researchQueue || []).indexOf(t.id);
    const pct = isCurrent ? Math.min(100, (sim.researchProgress || 0) / t.cost * 100) : 0;
    return `<div class="card tech ${done ? 'done' : ''}">
      <div class="st">${done ? '✅' : isCurrent ? '🔬' : reason ? '🔒' : '💡'}</div>
      <div style="flex:1"><b>${t.name}</b>
        <span class="era-chip">ère ${ERA_TIER[t.era] || t.era}</span>
        ${done ? '' : `<span class="cost">${fmtC(t.cost)} savoir</span>`}
      <div class="muted">${t.desc}</div>
      ${t.prereq ? `<div class="meta-line">Prérequis : ${TECHS.find(x => x.id === t.prereq).name} ${sim.has(t.prereq) ? '✅' : '⬜'}</div>` : ''}
      ${isCurrent ? bar(pct) + `<span class="muted">Progression : ${fmtC(sim.researchProgress || 0)} / ${fmtC(t.cost)} (${Math.round(pct)} %) · durée estimée ~${sim.researchETA()} jours au rythme actuel</span>` : ''}
      ${queuedAt >= 0 ? `<div class="meta-line">📚 Dans la file de recherche, position ${queuedAt + 1}.</div>` : ''}
      ${!done && !isCurrent ? `<button data-tech="${t.id}" ${reason ? 'disabled' : ''} style="margin-top:6px">
        ${reason ? '🔒 ' + esc(reason) : (sim.research ? 'Mettre en file' : 'Rechercher')}</button>` : ''}
      </div></div>`;
  }).join('');
  return `<p class="muted">Le savoir vient des enseignants, des savants et des prodiges. Lancer une recherche y verse le savoir accumulé
    (stock : <b>${fmtC(sim.res.savoir)}</b> / plafond ${fmtC(sim.savoirCap())}) ; elle avance ensuite chaque jour.
    ${current ? `Recherche en cours : <b>${current.name}</b> (~${sim.researchETA()} jours).` : 'Aucune recherche en cours.'}
    ${(sim.researchQueue || []).length ? ` File : <b>${sim.researchQueue.map(id => TECHS.find(t => t.id === id)?.name).join(' → ')}</b>.` : ''}</p>${rows}`;
}
function institutionCard(type, effect) {
  const def = BUILDINGS[type];
  const count = sim.countB(type), total = sim.totalB(type);
  const director = sim.agents.find(a => a.role === type);
  return `<div class="card tech">
    <div class="st">${def.icon}</div>
    <div style="flex:1"><b>${def.name}</b> ${total ? `×${total}` : ''}
      ${count ? `<span class="era-chip">culture ~${fmtC(def.serviceCap * count)} hab.</span>` : ''}
      <div class="muted">${effect}</div>
      <div class="meta-line">${director
        ? `👑 Dirigé par <b>${esc(director.name)}</b>`
        : count ? 'Sans directeur : nomme quelqu’un dans Peuple.'
        : total ? '🏗️ En chantier…' : `Pas encore bâti — ${def.tech ? 'requiert ' + TECHS.find(t => t.id === def.tech).name : ''}`}</div>
      ${!total ? '<button data-goto="construire" style="margin-top:6px">Construire</button>' : ''}
    </div></div>`;
}

function educationCard() {
  sim.ensurePeopleState();
  const plan = sim.educationActionPlan();
  const rows = sim.territoryPlaces(false).map(place => {
    const edu = sim.educationOf(place.id);
    return `<div class="service"><span>🎓 ${esc(place.name)}</span>
      <b>${Math.round(edu.literacy * 100)} %</b>${bar(edu.literacy * 100, edu.literacy < 0.25, `Alphabétisation à ${place.name}`)}</div>`;
  }).join('');
  return `<h3>🎓 Éducation de masse</h3><div class="card">
    <p class="muted">Niveau d’investissement <b>${sim.people.educationLevel}/5</b>. L’alphabétisation monte avec écoles,
    universités, laboratoires, imprimerie et école obligatoire. Elle accélère le savoir, calme les rumeurs et
    réduit propagation et mortalité des épidémies. Sans débouchés, elle nourrit la fuite des cerveaux des colonies.</p>
    ${rows}
    <div class="btn-row"><button data-education-invest ${plan.ok ? '' : 'disabled'}
      title="${esc(plan.ok ? costText(plan.cost) : plan.reasons.join(' '))}">🎓 Investir (${costText(plan.cost)})</button></div>
    ${plan.reasons.length ? `<p class="muted">🔒 ${plan.reasons.map(esc).join(' ')}</p>` : ''}
  </div>`;
}
function viewInstitutions() {
  const sub = subTab.institutions;
  let body = '';
  if (sub === 'recherche') body = viewTech();
  else {
    const prodiges = (sim.prodigies || []).map(pr => {
      const a = sim.agents.find(x => x.id === pr.agentId);
      return `<div class="person"><span>🧠 <b>${esc(pr.name)}</b><br>
        <span class="muted">prodige depuis l’an ${Math.floor(pr.sinceDay / 360) + 1}${a ? ` · ${Math.floor(a.age)} ans · ${JOB_NAMES[a.job]}` : ''}</span></span>
        <span class="meta">${pr.discoveries} découverte${pr.discoveries > 1 ? 's' : ''}</span></div>`;
    }).join('');
    const awards = [...(sim.awards || [])].reverse().map(aw =>
      `<div class="person"><span>🏆 <b>${esc(aw.name)}</b></span><span class="meta">${esc(aw.prize)} · an ${aw.year}</span></div>`).join('');
    body = `
    ${institutionCard('universite', 'Savoir massif et prestige. L’université fait éclore des prodiges : découvertes datées, puis Prix des Étoiles.')}
    ${institutionCard('laboratoire', 'Chercheurs et prodiges : la recherche avance plus vite, les découvertes se signent ici.')}
    ${institutionCard('theatre', 'Scène vivante : moral, culture, artistes d’exception.')}
    ${institutionCard('television', 'Médias de masse : influence, opinion publique… et scandales.')}
    ${educationCard()}
    <h3>🧠 Prodiges</h3>
    <div class="card">${prodiges || '<p class="muted">Aucun prodige pour le moment. Une université ou un laboratoire, des génies éduqués, et le temps fera le reste.</p>'}</div>
    <h3>🏆 Prix des Étoiles</h3>
    <div class="card">${awards || '<p class="muted">Le prix couronne un prodige environ tous les 8 ans, quand une université rayonne. Aucun lauréat pour le moment.</p>'}</div>
    <div class="card"><div class="obj-kicker">🔬 Recherche</div>
      ${sim.research
        ? `<b>${TECHS.find(t => t.id === sim.research)?.name}</b> — ${fmtC(sim.researchProgress || 0)} / ${fmtC(TECHS.find(t => t.id === sim.research)?.cost || 0)}`
        : 'Aucune recherche en cours.'}
      <div class="btn-row"><button data-goto="institutions" data-sub="recherche">Voir les technologies</button></div>
    </div>`;
  }
  return `<h2>Institutions</h2>
  <p class="muted">Les infrastructures ont une valeur réelle : l’université fait naître des prodiges, le théâtre et la télévision façonnent l’opinion.</p>
  ${subTabs('institutions', [['savoir', '🎓 Savoir et culture'], ['recherche', '🔬 Recherche']])}
  ${body}`;
}
function bindInstitutions() {
  document.querySelectorAll('[data-education-invest]').forEach(b => b.onclick = () => {
    const plan = sim.educationActionPlan();
    if (!plan.ok) { sfx.error(); toast(plan.reasons.join(' ')); return; }
    if (!confirm(`Investir dans l’éducation de masse ?\n\nCoût : ${costText(plan.cost)}`)) return;
    const res = sim.actOnEducation();
    if (res.ok) { sfx.objective(); toast(`🎓 Éducation niveau ${sim.people.educationLevel}/5`); renderHUD(); renderPanel(true); save(); }
    else { sfx.error(); toast(res.reasons.join(' ')); }
  });
  document.querySelectorAll('[data-tech]').forEach(b => b.onclick = () => {
    const wasBusy = !!sim.research;
    if (sim.startResearch(b.dataset.tech)) {
      sfx.click();
      toast(wasBusy ? `📚 ${TECHS.find(t => t.id === b.dataset.tech).name} ajoutée à la file`
        : `🔬 Recherche lancée : ${TECHS.find(t => t.id === b.dataset.tech).name}`);
      renderHUD(); renderPanel(true); save();
    } else { sfx.error(); toast(sim.researchBlockReason(b.dataset.tech) || 'Recherche impossible'); }
  });
}

// ---------- POLITIQUE : partis, lois, foi ----------
function slider(id, label, min, max, val, unit, hint) {
  return `<div class="law"><label for="law-${id}">${label} <span class="val" id="v-${id}">${val}${unit}</span></label>
    <input type="range" id="law-${id}" min="${min}" max="${max}" value="${val}" aria-label="${esc(label)}">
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
    return `<div class="person"><span>${f.icon} <b>${esc(f.name)}</b> <span class="muted">· ${fmtC(f.members)} membres</span><br>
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
  if (sim.tierIdx < 3) return `<div class="card"><div class="obj-kicker">📜 Constitution</div><span class="muted">À l’échelle Ville, ta cité se donnera une constitution : République, Monarchie, Théocratie ou Commune libre. Un choix définitif, requis pour devenir une Cité.</span></div>`;
  return `<div class="card" style="border-color:var(--accent2)"><div class="obj-kicker">📜 Le moment constitutionnel</div>
    <p>Ta ville de ${fmtC(sim.pop)} habitants peut se donner une constitution. <b>Choix définitif.</b></p>
    ${REGIMES.map(([id, name, desc]) => `<button class="choice" data-regime="${id}"><b>${name}</b><span>${desc}</span></button>`).join('')}</div>`;
}
function civicCard() {
  if (sim.pop < 40) return '';
  const cost = Math.round(25 + sim.pop * 0.12);
  const ready = (id, mult = 1) => sim.day - (sim._civic?.[id] ?? -9999) >= 180 && sim.res.pieces >= cost * mult;
  const btn = (id, label, desc, mult = 1) =>
    `<button class="choice" data-civic="${id}" ${ready(id, mult) ? '' : 'disabled'}><b>${label} · ${fmtC(cost * mult)} pièces</b><span>${desc}</span></button>`;
  return `<div class="card"><div class="obj-kicker">🏛️ Actions civiques et grands projets</div>
    <p class="muted">Convertis les surplus en attractivité, faveur et relations plutôt que de les laisser dormir.</p>
    ${btn('fete', '🎉 Grande fête civique', 'Moral +5 pour tous. Recharge : 6 mois.')}
    ${btn('travaux', '🧱 Travaux publics', 'Bois et pierre stockés, moral +2. Recharge : 6 mois.')}
    ${btn('aide', '🤲 Aide exceptionnelle', 'Nourriture et soulagement des plus pauvres. Recharge : 6 mois.')}
    ${btn('mecenat', '🎨 Mécénat', 'Artistes et savants affluent : faveur, moral et attractivité. Recharge : 6 mois.', 2)}
    ${btn('expedition', '🧭 Expédition', 'Risque et découverte : grain, bois et relations si elle revient. Recharge : 6 mois.', 2)}
    ${sim.tierIdx >= 3 ? btn('grandsTravaux', '🏛️ Grands travaux', 'Avenues, fontaines et places neuves : forte attractivité migratoire. Recharge : 6 mois.', 4)
      : '<p class="muted">🏛️ Grands travaux dès l’échelle Ville.</p>'}
  </div>`;
}
function partiesCard() {
  const parties = [...(sim.parties || [])].sort((a, b) => b.support - a.support);
  if (!parties.length) {
    return `<div class="card"><div class="obj-kicker">🗳️ Partis politiques</div>
      <p class="muted">${sim.pop < 300
        ? `Les partis naissent à partir de <b>300 habitants</b> (actuellement ${fmtC(sim.pop)}).`
        : 'Aucun parti pour le moment.'}
      Va dans <b>Peuple</b>, choisis un personnage politique et nomme-le <b>chef de parti</b> : il fondera le sien, avec ses partisans et ses exigences.</p>
      <button data-goto="peuple">Voir les personnages d’exception</button></div>`;
  }
  const total = parties.reduce((s, p) => s + p.support, 0) || 1;
  return `<div class="card"><div class="obj-kicker">🗳️ Partis et soutiens</div>
    ${parties.map(p => `
      <div class="person"><span><b>${esc(p.name)}</b><br>
        <span class="muted">chef : ${esc(p.leaderName)} · axe ${esc(p.axis)} · fondé en l’an ${Math.floor(p.foundedDay / 360) + 1}</span></span>
        <span class="meta"><b>${Math.round(p.support)} %</b></span></div>
      ${bar(p.support / total * 100, p.support < 8)}`).join('')}
    <p class="muted">Élections tous les 5 ans quand au moins deux partis existent. Le soutien bouge avec tes lois :
    inégalités, taxes, pollution, agitation, universités. Leurs chefs vivent leur vie — influence-les en les nommant ailleurs… ou en gouvernant autrement.</p>
  </div>`;
}
function viewLaws() {
  const L = sim.laws;
  return `${edictsCard()}
  <h3>⚖️ Lois</h3>
  ${slider('taxes', '💰 Taux de taxes', 0, 60, L.taxes, ' %', 'Remplit le trésor, mais pèse sur le moral. Au-delà de 35 %, la révolte guette.')}
  ${slider('heuresTravail', '⏰ Heures de travail / jour', 4, 14, L.heuresTravail, ' h', 'Plus d’heures = plus de production, moins d’énergie et de moral.')}
  ${slider('aideSociale', '🤲 Aide sociale', 0, 100, L.aideSociale, ' %', 'Redistribue le trésor en nourriture et en apaisement.')}
  ${slider('immigration', '🧳 Ouverture à l’immigration', 0, 100, L.immigration, ' %', 'Attire des migrants si la colonie a bonne réputation et du logement.')}
  ${slider('environnement', '🌳 Protection de l’environnement', 0, 100, L.environnement, ' %', 'Ralentit les bûcherons, nettoie la pollution des usines.')}
  ${toggle('rationnement', '🍞 Rationnement alimentaire', L.rationnement, 'Consomme moins de nourriture. Hors famine, moral et cohortes en souffrent ; en famine, il sauve des vies.')}
  ${toggle('liberteCulte', '🕊️ Liberté de culte', L.liberteCulte, 'Chacun croit librement. Sans elle, les non-croyants souffrent.')}
  ${toggle('religionEtat', '✦ Religion d’État', L.religionEtat, 'La foi officielle se répand deux fois plus vite.')}
  ${toggle('proprietePrivee', '🏠 Propriété privée', L.proprietePrivee, 'Les habitants accumulent de la richesse personnelle.')}
  ${toggle('ecoleObligatoire', '✎ École obligatoire', L.ecoleObligatoire, 'Les enfants apprennent même sans école, plus lentement.')}
  ${toggle('santeGratuite', '✚ Santé gratuite', L.santeGratuite, 'Guérison plus rapide pour tous.')}
  <div class="card"><b>Prix du marché :</b> indice ${sim.priceIndex.toFixed(2)} ${sim.priceIndex > 1.35 ? '— la rareté fait flamber les prix, les marchands prospèrent, les pauvres souffrent.' : sim.priceIndex < 0.85 ? '— abondance, les prix sont doux.' : '— ni pénurie ni abondance.'}</div>
  <div class="card"><b>Trésor :</b> ${fmtC(sim.res.pieces)} / ${fmtC(sim.treasuryCap())} pièces · recettes/jour : +${(sim._taxDay || 0).toFixed(1)} · dépenses/jour : −${(sim._expenseDay || 0).toFixed(1)} (entretien, aide, services) · agitation : ${Math.round(sim.unrest)}%
  ${sim._deficit && sim.pop >= 100 ? '<br>⚠️ <b>Trésor vide</b> : les services publics se dégradent, le moral en souffre. Monte les taxes ou coupe des dépenses.' : ''}
  ${!sim.has('monnaie') ? '<br><span class="muted">Sans la technologie Monnaie, la collecte des taxes est très inefficace.</span>' : ''}</div>`;
}

function religionsCard() {
  sim.ensurePeopleState();
  const P = sim.people;
  const rows = P.religions.map(r => {
    const plan = sim.pilgrimagePlan(r.id);
    const places = Object.entries(r.adherents)
      .filter(([, v]) => v > 0.02)
      .map(([id, v]) => `${esc(sim.placeById(id)?.name || id)} ${Math.round(v * 100)} %`).join(' · ');
    return `<div class="person"><span>✦ <b>${esc(r.name)}</b>
      <span class="muted">· an ${Math.floor(r.foundedDay / 360) + 1}${r.founderName ? ` · prophète ${esc(r.founderName)}` : ''} · ${esc(r.origin)}</span><br>
      <span class="muted">${places || 'fidèles épars'} · ${fmtC(r.pilgrims)} pèlerins${r.schisms ? ` · ${r.schisms} schisme${r.schisms > 1 ? 's' : ''}` : ''}</span></span>
      <span class="meta"><button data-pilgrimage="${r.id}" ${plan.ok ? '' : 'disabled'}
        title="${esc(plan.ok ? costText(plan.cost) : plan.reasons.join(' '))}">✦ Pèlerinage (${costText(plan.cost)})</button></span></div>`;
  }).join('');
  const btn = (id, label) => `<button data-people-policy="religion:${id}" class="${P.religionPolicy === id ? 'on' : ''}">${label}</button>`;
  return `<h3>✦ Religions vivantes</h3><div class="card">${rows || '<p class="muted">Aucune religion organisée.</p>'}
    <p class="muted">Les temples et les routes portent pèlerins et doctrines ; une colonie divergente et rigoureuse peut faire schisme.
    Ta politique tranche : tolérance apaisée, religion d’État mobilisatrice, laïcité neutre.</p>
    <div class="btn-row" role="group" aria-label="Politique religieuse">
      ${btn('tolerance', '🕊️ Tolérance')}${btn('etat', '✦ Religion d’État')}${btn('laicite', '🏛️ Laïcité')}
    </div></div>`;
}
function viewFaith() {
  if (!sim.faith) {
    return `<p>La foi donne du sens, de la cohésion et un moral durable. Fonde la tienne maintenant, ou attends qu’un prophète émerge de la foule…</p>
    <div class="card">
      <label><b>Nom de la foi</b><input id="faithName" value="Culte de l’Aube" maxlength="32"></label>
      ${slider('compassion', '💛 Compassion', 0, 100, 70, ' %', 'Bonheur et entraide.')}
      ${slider('rigueur', '📜 Rigueur', 0, 100, 35, ' %', 'Discipline et ordre, moins de liberté.')}
      ${slider('proselytisme', '📣 Prosélytisme', 0, 100, 60, ' %', 'Vitesse de conversion des habitants.')}
      <button id="foundFaith" class="primary-btn">✦ Fonder cette foi</button>
    </div>`;
  }
  const d = sim.faith.doctrine;
  const share = Math.round((sim.faithShare || 0) * 100);
  return `<h3>✦ ${esc(sim.faith.name)}</h3>
  <p class="muted">Fondée en l’an ${Math.floor(sim.faith.founded / 360) + 1}. ${share} % des habitants y croient.</p>
  ${bar(share)}
  <div class="grid2">
    <div class="card stat"><div class="v">${Math.round(d.compassion * 100)}%</div><div class="l">compassion</div></div>
    <div class="card stat"><div class="v">${Math.round(d.rigueur * 100)}%</div><div class="l">rigueur</div></div>
    <div class="card stat"><div class="v">${Math.round(d.proselytisme * 100)}%</div><div class="l">prosélytisme</div></div>
    <div class="card stat"><div class="v">${fmtC(sim.res.foi)}</div><div class="l">points de foi</div></div>
  </div>
  <p>Construis des <b>temples</b> pour répandre la foi. Une foi partagée soude la communauté et réduit l’agitation ; une religion d’État forcée peut aliéner les sceptiques.</p>
  <div class="card"><button id="festival" ${sim.res.foi < 30 ? 'disabled' : ''}>🎉 Grande fête (30 foi) : moral +8 pour tous</button></div>
  ${religionsCard()}`;
}
function viewPolitique() {
  const sub = subTab.politique;
  const body = sub === 'lois' ? viewLaws()
    : sub === 'foi' ? viewFaith()
    : `${regimeCard()}${partiesCard()}${civicCard()}${factionsCard()}`;
  return `<h2>Politique</h2>
  <p class="muted">Partis fondés par tes personnages, lois qui changent les comportements, foi qui soude ou divise.</p>
  ${subTabs('politique', [['partis', '🗳️ Partis'], ['lois', '⚖️ Lois et taxes'], ['foi', '✦ Foi']])}
  ${body}`;
}
function bindPolitique() {
  document.querySelectorAll('[data-people-policy]').forEach(b => b.onclick = () => {
    const [kind, id] = b.dataset.peoplePolicy.split(':');
    const ok = kind === 'culture' ? sim.setCulturePolicy(id) : sim.setReligionPolicy(id);
    if (ok) { sfx.click(); toast(sim.log[0]?.msg || 'Politique appliquée'); renderPanel(true); save(); }
  });
  document.querySelectorAll('[data-pilgrimage]').forEach(b => b.onclick = () => {
    const plan = sim.pilgrimagePlan(b.dataset.pilgrimage);
    if (!plan.ok) { sfx.error(); toast(plan.reasons.join(' ')); return; }
    if (!confirm(`Organiser un pèlerinage de ${plan.religion.name} ?\n\nCoût : ${costText(plan.cost)}`)) return;
    const res = sim.fundPilgrimage(b.dataset.pilgrimage);
    if (res.ok) { sfx.faith(); toast(`✦ ${res.pilgrims} pèlerins en marche`); renderHUD(); renderPanel(true); save(); }
    else { sfx.error(); toast(res.reasons.join(' ')); }
  });
  document.querySelectorAll('[data-civic]').forEach(b => b.onclick = () => {
    if (sim.civicAction(b.dataset.civic)) {
      sfx.objective(); burst(1, 0.95, '#bfea3c', 22);
      toast(sim.log[0]?.msg || 'Action civique accomplie');
      renderHUD(); renderPanel(true); save();
    } else { sfx.error(); toast('Action impossible : trésor ou recharge insuffisants.'); }
  });
  document.querySelectorAll('[data-regime]').forEach(b => b.onclick = () => {
    if (confirm('Ce choix constitutionnel est définitif. Continuer ?') && sim.enactRegime(b.dataset.regime)) {
      sfx.tier(); burst(1, 0.9, '#e9b949', 40); renderHUD(); renderPanel(true); save();
    }
  });
  for (const id of ['taxes', 'heuresTravail', 'aideSociale', 'immigration', 'environnement', 'compassion', 'rigueur', 'proselytisme']) {
    const el = $('#law-' + id);
    if (!el) continue;
    el.oninput = () => {
      if (sim.laws[id] !== undefined) sim.setLaw(id, +el.value);
      const v = $('#v-' + id);
      if (v) v.textContent = el.value + (id === 'heuresTravail' ? ' h' : ' %');
    };
    el.onchange = () => save();
  }
  for (const id of ['rationnement', 'liberteCulte', 'religionEtat', 'proprietePrivee', 'ecoleObligatoire', 'santeGratuite']) {
    const el = $('#law-' + id);
    if (el) el.onchange = e => {
      sim.setLaw(id, e.target.checked);
      toast(e.target.checked ? 'Loi activée' : 'Loi abrogée');
      save();
    };
  }
  const f = $('#foundFaith');
  if (f) f.onclick = () => {
    sim.foundFaith($('#faithName').value.trim() || 'Culte de l’Aube', {
      compassion: $('#law-compassion').value / 100,
      rigueur: $('#law-rigueur').value / 100,
      proselytisme: $('#law-proselytisme').value / 100,
    });
    toast('✦ Une foi nouvelle est née');
    sfx.faith();
    renderPanel(true); save();
  };
  const fest = $('#festival');
  if (fest) fest.onclick = () => {
    if (sim.res.foi < 30) return;
    sim.res.foi -= 30;
    for (const a of sim.agents) a.mood = Math.min(98, a.mood + 8);
    sim.pushLog('Grande fête de la foi : toute la colonie danse jusqu’à l’aube.', 'joie');
    toast('🎉 Fête réussie !');
    renderPanel(true); save();
  };
}

// ---------- MONDE : planète jouable, implantations, voisins ----------
// Colonisation : confirmation chiffrée, ou raisons honnêtes de ce qui
// manque (échelle, technologie, ressources, terrain) — jamais de téléport.
function colonizeAt(lat, lon) {
  const plan = sim.colonyPlan(lat, lon);
  const contName = plan.continent
    ? (plan.continent.capital ? `le continent de ${colonyName}` : plan.continent.name)
    : 'une terre lointaine';
  if (!plan.ok) {
    sfx.error();
    toast('⛵ Colonie impossible : ' + plan.reasons.join(' '));
    tab = 'monde'; renderPanel(true); openSheet('half');
    return false;
  }
  const msg = `Fonder une colonie sur ${contName} ?\n\n`
    + `Traversée : ${fmtC(plan.km)} km, environ ${plan.days} jours de mer, 36 colons.\n`
    + `Coût : ${costText(plan.cost)}.\n`
    + (plan.warning ? plan.warning + '\n' : '')
    + `La colonie deviendra un vrai lieu du pays, zoomable jusqu’au sol.`;
  if (!confirm(msg)) return false;
  const res = sim.launchExpedition(lat, lon);
  if (res.ok) {
    sfx.tier();
    toast(`⛵ Expédition vers ${contName} : arrivée dans ${plan.days} jours`);
    tab = 'monde'; renderHUD(); renderPanel(true); save();
    return true;
  }
  sfx.error(); toast(res.reasons.join(' '));
  return false;
}
// Meilleur site libre d'un continent (grille déterministe autour du centre).
function bestColonySite(continent) {
  let best = null;
  for (let dlat = -0.55; dlat <= 0.55; dlat += 0.07) {
    for (let dlon = -0.55; dlon <= 0.55; dlon += 0.07) {
      const lat = continent.lat + dlat, lon = continent.lon + dlon;
      const plan = sim.colonyPlan(lat, lon);
      const siteOk = plan.terrain && !['eau', 'glace', 'montagne'].includes(plan.terrain.type)
        && !plan.reasons.some(r => r.includes('Trop près') || r.includes('Banquise') || r.includes('mer') || r.includes('montagne'));
      if (!siteOk) continue;
      const score = (plan.terrain.type === 'plaine' ? 3 : plan.terrain.type === 'foret' ? 2 : 1)
        - Math.hypot(dlat, dlon);
      if (!best || score > best.score) best = { lat, lon, plan, score };
    }
  }
  return best;
}
function continentsCard() {
  const pl = planet();
  const rows = pl.continents.map((cont, i) => {
    const cities = sim.neighbors.filter(n => n.continentId === i && !n.annexed);
    const mine = (sim.settlements || []).filter(st => st.continentId === i);
    const pop = cities.reduce((a, n) => a + n.pop, 0) + mine.reduce((a, st) => a + st.pop, 0)
      + (cont.capital ? sim.pop : 0);
    const km = Math.round(distanceKm(CAPITAL_CENTER, cont));
    const name = cont.capital ? `Continent de ${colonyName}` : cont.name;
    const site = cont.capital ? null : bestColonySite(cont);
    const rare = cont.rareBiome ? RARE_BIOMES[cont.rareBiome] : null;
    return `<div class="neighbor">
      <div class="person"><span><b>${cont.capital ? '👑' : '🧭'} ${esc(name)}</b>
        <span class="muted">· biome ${cont.biome}${km > 60 ? ` · centre à ${fmtC(km)} km` : ''}</span>
        ${rare ? `<br><span class="rare-tag">${rare.icon} ${esc(rare.name)}</span> <span class="muted">${esc(rare.desc)} Risque : ${esc(rare.risk)}.</span>` : ''}<br>
        <span class="muted">${pop >= 1 ? `${cities.length} civilisation${cities.length > 1 ? 's' : ''} connue${cities.length > 1 ? 's' : ''}${mine.length ? ` · ${mine.length} implantation${mine.length > 1 ? 's' : ''} à toi` : ''} · ~${fmtC(pop)} habitants` : 'terres libres, aucune civilisation connue — à coloniser'}</span></span></div>
      <div class="btn-row">
        <button data-visit-continent="${i}">📍 Visiter</button>
        ${site ? `<button data-colonize-continent="${i}">⛵ Coloniser</button>` : ''}
      </div></div>`;
  }).join('');
  const expeditions = (sim.expeditions || []).map(e =>
    `<div class="person"><span>⛵ <b>${esc(e.name)}</b> <span class="muted">· en route vers ${esc(e.continentName || 'un autre continent')}</span><br>
     <span class="muted">arrivée dans ${Math.max(0, Math.ceil(e.arriveDay - sim.day))} jours · ${fmtC(e.km)} km de traversée</span></span>
     <span class="meta">${e.pop} colons</span></div>`).join('');
  const focusPlan = !isCapitalFocus() && focus.kind === 'region' ? sim.colonyPlan(focus.lat, focus.lon) : null;
  return `<h3>🌍 La planète — ${pl.continents.filter(c => c.r >= 0.3).length} continents et ${pl.continents.filter(c => c.r < 0.3).length} îlots, tous jouables</h3>
  <div class="card">${rows}
    ${expeditions ? `<h4>Expéditions en mer</h4>${expeditions}` : ''}
    ${focusPlan ? `<p>📍 Tu regardes <b>${esc(focus.name || 'une terre libre')}</b> :
      ${focusPlan.ok ? `<button data-colonize-focus>⛵ Fonder une colonie ici (${focusPlan.days} j de mer)</button>`
        : `<span class="blocked">colonie impossible pour le moment — ${esc(focusPlan.reasons.join(' '))}</span>`}</p>` : ''}
    <p class="muted">Pivote la sphère (échelle Planète), zoome sur n’importe quel continent pour descendre
    jusqu’à son sol, touche un marqueur pour visiter une ville. Coloniser exige l’échelle Ville,
    la <b>Navigation hauturière</b> (Institutions → Recherche) et de quoi tenir la traversée.</p>
  </div>`;
}
function neighborsCard() {
  const relLabel = r => r >= 50 ? 'alliés de cœur' : r >= 20 ? 'amis' : r >= 0 ? 'cordiaux' : r >= -30 ? 'froids' : 'hostiles';
  const rows = sim.neighbors.map((n, i) => {
    const giftCost = Math.round(20 + sim.pop * 0.08);
    const giftReady = sim.day - n.lastGift >= 180 && sim.res.pieces >= giftCost && !n.annexed && !sim.overseasBlock(n);
    const tradeReady = !n.tradeDeal && sim.has('monnaie') && n.relation >= 5 && !n.annexed && !sim.overseasBlock(n);
    const allianceReady = sim.proposeAlliance && !n.allied && !n.annexed && n.relation >= 45 && sim.tierIdx >= 2 && !sim.overseasBlock(n);
    const warReason = sim.warBlockReason ? sim.warBlockReason(i) : 'Guerre non disponible';
    const state = n.annexed ? ' · 🏳️ annexée, fait partie du pays'
      : n.allied ? ' · 🤝 alliée' : n.tradeDeal ? ' · accord commercial actif' : '';
    return `<div class="neighbor">
      <div class="person"><span><b>${esc(n.name)}</b> <span class="muted">· ${n.overseas ? `${esc(n.continentName || 'autre continent')} · ${fmtC(n.distanceKm)} km · ${n.distance} j de mer` : `${n.distance} j de route`} · ${esc(n.temperament)}</span><br>
        <span class="muted">${fmtC(n.pop)} habitants · ère technique ${ERA_TIER[n.techEra || 0] || n.techEra || 0} · spécialité : ${esc(n.specialty)}${n.rareBiome && RARE_BIOMES[n.rareBiome] ? ` · ${RARE_BIOMES[n.rareBiome].icon} ${esc(RARE_BIOMES[n.rareBiome].name)}` : ''}${state}</span><br>
        <span class="relbar"><i style="width:${(n.relation + 100) / 2}%"></i></span>
        <span class="muted">relations ${relLabel(n.relation)} (${Math.round(n.relation)})</span></span></div>
      <div class="btn-row"><button data-visit-name="${esc(n.name)}">📍 Visiter</button></div>
      ${n.overseas && !sim.has('navigation') && !n.annexed ? '<p class="muted">⛵ Outre-mer : la diplomatie et le commerce attendent la <b>Navigation hauturière</b>. Tu peux déjà zoomer là-bas pour visiter.</p>' : ''}
      ${n.annexed ? '' : `<div class="btn-row">
        <button data-gift="${i}" ${giftReady ? '' : 'disabled'} title="Don de ${giftCost} pièces (tous les 6 mois)">🎁 Don ${fmtC(giftCost)}</button>
        ${n.tradeDeal ? '' : `<button data-trade="${i}" ${tradeReady ? '' : 'disabled'} title="${sim.has('monnaie') ? 'Relations ≥ 5 requises' : 'Technologie Monnaie requise'}">🤝 Accord</button>`}
        <button data-buyfood="${i}" title="Acheter 200 nourriture aux prix du moment">🍞 Acheter</button>
        <button data-sellwood="${i}" title="Vendre du bois excédentaire">🪵 Vendre</button>
        ${sim.proposeAlliance && !n.allied ? `<button data-alliance="${i}" ${allianceReady ? '' : 'disabled'}
          title="${sim.tierIdx < 2 ? 'Dès l’échelle Bourg' : 'Relations ≥ 45 requises'}">🕊️ Alliance</button>` : ''}
        ${sim.declareWar ? `<button data-war="${i}" ${warReason ? 'disabled' : ''} class="danger-btn"
          title="${esc(warReason || 'Campagne longue : on peut perdre un territoire, jamais la partie')}">⚔️ Guerre</button>` : ''}
      </div>
      ${sim.declareWar && warReason && !n.allied ? `<p class="muted war-reason">⚔️ ${esc(warReason)}</p>` : ''}`}
    </div>`;
  }).join('');
  return `<h3>Peuples voisins</h3><div class="card">${rows}
    <p class="muted">Commerce, alliances, conquêtes : on peut perdre des territoires, <b>jamais la partie</b>.
    Avant toute guerre, les alertes graduées de la Vue préviennent nourriture, moral et trésor.</p></div>`;
}
function territoryCard() {
  sim.ensureTerritoryState();
  const places = sim.territoryPlaces(true);
  const playerPlaces = places.filter(p => p.kind !== 'voisin');
  if (!places.some(p => p.id === infraForm.fromId)) infraForm.fromId = 'capital';
  if (!places.some(p => p.id === infraForm.toId) || infraForm.toId === infraForm.fromId)
    infraForm.toId = (places.find(p => p.id !== infraForm.fromId) || {}).id || '';
  if (!playerPlaces.some(p => p.id === transportForm.fromId)) transportForm.fromId = 'capital';
  if (!places.some(p => p.id === transportForm.toId) || transportForm.toId === transportForm.fromId)
    transportForm.toId = (places.find(p => p.id !== transportForm.fromId) || {}).id || '';
  const placeOptions = (list, selected) => list.map(p =>
    `<option value="${p.id}" ${p.id === selected ? 'selected' : ''}>${p.kind === 'capital' ? '👑' : p.kind === 'voisin' ? '🏳️' : '🏡'} ${esc(p.name)}</option>`).join('');
  const infraPlan = infraForm.toId
    ? sim.infrastructurePlan(infraForm.type, infraForm.fromId, infraForm.toId) : null;
  const transportPlan = transportForm.toId
    ? sim.transportPlan(transportForm.fromId, transportForm.toId,
      transportForm.resource, Math.max(1, transportForm.amount || 1)) : null;
  const claims = sim.territoryClaims();
  const disputed = claims.filter(c => c.owner === 'joueur' && c.disputed);
  const infraRows = (sim.infrastructures || []).map(infra => {
    const def = INFRASTRUCTURES[infra.type];
    return `<div class="person"><span>${def.icon} <b>${def.name}</b> · ${esc(infra.fromName)} → ${esc(infra.toName)}<br>
      <span class="muted">${fmtC(infra.km)} km · entretien ${fmtFr(infra.upkeep, 2)} pièces/j${infra.construction > 0
        ? ` · chantier ${Math.round((infra.progress || 0) * 100)} %` : ` · état ${Math.round((infra.condition ?? 1) * 100)} %`}</span></span>
      <span class="meta">${infra.construction > 0 ? '🏗️ en chantier' : '✅ en service'}</span></div>
      ${infra.construction > 0 ? bar((infra.progress || 0) * 100) : ''}`;
  }).join('');
  const transportRows = [...(sim.transports || [])].slice(-8).reverse().map(tr => {
    const pos = tr.status === 'en-route' ? sim.transportPosition(tr) : null;
    return `<div class="person"><span>${TRANSPORT_MODES[tr.mode]?.icon || '📦'} <b>${Math.round(tr.amount)} ${esc(tr.resource)}</b>
      · ${esc(tr.fromName)} → ${esc(tr.toName)}<br>
      <span class="muted">${TRANSPORT_MODES[tr.mode]?.name || tr.mode} · ${fmtC(tr.km)} km · ${tr.status === 'en-route'
        ? `arrivée dans ${Math.max(0, Math.ceil(tr.arriveDay - sim.day))} jours · ${Math.round(pos.progress * 100)} % du trajet · risque annoncé ${Math.round((tr.risk || 0) * 100)} %`
        : `livré : ${Math.round(tr.delivered || 0)}${tr.lost ? ` · ${tr.lost} perdus` : ''}`}</span></span>
      <span class="meta">${tr.status === 'en-route' ? '🧭 en route' : '✅ livré'}</span></div>
      ${pos ? bar(pos.progress * 100) : ''}`;
  }).join('');
  return `<h3>🗺️ Territoire — frontières, lignes et convois</h3>
  <div class="card">
    <p><span class="claim-dot player"></span> Ton territoire
      <span class="claim-dot colony"></span> Colonies
      <span class="claim-dot ally"></span> Alliés
      <span class="claim-dot hostile"></span> Hostiles
      <span class="muted">· bord en tirets = zone disputée. Les revendications grandissent avec population, bâtiments et infrastructures.</span></p>
    ${disputed.length ? `<p class="blocked">⚠️ Zones disputées : ${disputed.map(c =>
      `${esc(c.name)} contre ${c.disputedWith.map(esc).join(', ')}`).join(' · ')}</p>`
      : '<p class="muted">Aucune frontière disputée pour le moment.</p>'}
    <h4>🏗️ Tracer une infrastructure</h4>
    <div class="territory-form">
      <label>Type<select id="infraType">${Object.entries(INFRASTRUCTURES).map(([id, def]) =>
        `<option value="${id}" ${infraForm.type === id ? 'selected' : ''}>${def.icon} ${def.name}</option>`).join('')}</select></label>
      <label>De<select id="infraFrom">${placeOptions(places, infraForm.fromId)}</select></label>
      <label>Vers<select id="infraTo">${placeOptions(places, infraForm.toId)}</select></label>
    </div>
    ${infraPlan ? `<p class="muted">${esc(infraPlan.def.desc)}<br>
      Tracé automatique au grand cercle : <b>${fmtC(infraPlan.km)} km</b> · chantier ~${infraPlan.days} jours ·
      coût <b>${costText(infraPlan.cost)}</b> · entretien ${fmtFr(infraPlan.upkeep, 2)} pièces/j ·
      terrain : ${Math.round((infraPlan.terrain.eau || 0) * 100)} % eau, ${Math.round((infraPlan.terrain.montagne || 0) * 100)} % montagne.</p>
      ${infraPlan.ok ? '<button id="buildInfraBtn">🏗️ Ouvrir ce chantier</button>'
        : `<p class="blocked">🔒 ${infraPlan.reasons.map(esc).join(' ')}</p>`}` : ''}
    ${infraRows ? `<h4>Lignes du pays</h4>${infraRows}` : '<p class="muted">Aucune ligne tracée. Une route vers un voisin ou une route maritime vers une colonie change immédiatement les délais de transport.</p>'}
    <h4>📦 Envoyer un convoi réel</h4>
    <div class="territory-form">
      <label>Départ<select id="transportFrom">${placeOptions(playerPlaces, transportForm.fromId)}</select></label>
      <label>Destination<select id="transportTo">${placeOptions(places, transportForm.toId)}</select></label>
      <label>Ressource<select id="transportResource">${['nourriture', 'bois', 'pierre', 'pieces', 'savoir', 'minerai', 'metal', 'produits'].map(r =>
        `<option value="${r}" ${transportForm.resource === r ? 'selected' : ''}>${RES_ICON[r]} ${r}</option>`).join('')}</select></label>
      <label>Quantité<input id="transportAmount" type="number" min="1" max="1600" step="10" value="${transportForm.amount}"></label>
    </div>
    ${transportPlan ? `<p class="muted">${transportPlan.icon} <b>${transportPlan.modeName}</b> · ${fmtC(transportPlan.km)} km ·
      arrivée dans <b>${transportPlan.days} jours</b> · capacité ${transportPlan.capacity} · frais ${transportPlan.fee} pièces ·
      risque annoncé ${Math.round(transportPlan.risk * 100)} % (perte bornée).</p>
      ${transportPlan.warnings.map(w => `<p class="blocked">${esc(w)}</p>`).join('')}
      ${transportPlan.ok ? '<button id="launchTransportBtn">🧭 Lancer le convoi</button>'
        : `<p class="blocked">🔒 ${transportPlan.reasons.map(esc).join(' ')}</p>`}` : ''}
    ${transportRows ? `<h4>Convois récents</h4>${transportRows}` : '<p class="muted">Aucun convoi pour le moment. Les surplus des colonies partent automatiquement quand leur export est actif.</p>'}
  </div>`;
}
// ---------- PHASE 5 : économie profonde ----------
function priceCurve(good) {
  const history = sim.ensureEconomyState().market.history || [];
  const values = history.map(h => h.prices?.[good]).filter(v => v > 0);
  if (values.length < 2) values.push(sim.economy.market.prices[good] || 1);
  const min = Math.min(...values), max = Math.max(...values);
  const span = Math.max(0.01, max - min);
  const points = values.map((v, i) =>
    `${(i / Math.max(1, values.length - 1) * 100).toFixed(1)},${(34 - (v - min) / span * 28).toFixed(1)}`).join(' ');
  return `<svg class="price-curve" viewBox="0 0 100 40" preserveAspectRatio="none" role="img"
    aria-label="Courbe du prix ${esc(MARKET_GOODS[good].name)}">
    <line x1="0" y1="34" x2="100" y2="34"></line><polyline points="${points}"></polyline></svg>`;
}
function economyCard() {
  const E = sim.ensureEconomyState();
  const C = E.currency;
  const playerPlaces = sim.territoryPlaces(false);
  const neighbors = (sim.neighbors || []).filter(n => !n.annexed);
  if (!marketForm.neighborId || !neighbors.some(n => n.id === marketForm.neighborId))
    marketForm.neighborId = neighbors.find(n => sim.hasTreatyClause(n.id, 'commerce'))?.id
      || neighbors[0]?.id || '';
  if (!financeForm.neighborId || !neighbors.some(n => n.id === financeForm.neighborId))
    financeForm.neighborId = marketForm.neighborId;
  const plan = marketForm.neighborId
    ? sim.marketTradePlan(marketForm.side, marketForm.good, marketForm.amount,
      marketForm.neighborId, marketForm.placeId) : null;
  const marketRows = Object.entries(MARKET_GOODS).map(([good, def]) => {
    const price = E.market.prices[good] || def.base;
    const change = E.market.changes?.[good] || 0;
    return `<div class="market-good">
      <div class="person"><span>${def.icon} <b>${def.name}</b>
        <span class="muted">stock ${fmtC(sim.res[good] || 0)} · ${esc(def.desc)}</span></span>
        <span class="meta"><b>${fmtFr(price, 2)} ${esc(C.symbol)}</b><br>
        <span class="${change > 0.015 ? 'price-up' : change < -0.015 ? 'price-down' : 'muted'}">
        ${change >= 0 ? '+' : ''}${fmtFr(change * 100, 1)} %</span></span></div>
      ${priceCurve(good)}</div>`;
  }).join('');
  const tradeRows = (E.market.trades || []).slice(0, 6).map(t =>
    `<div class="person"><span>${t.side === 'vendre' ? '📤 Vente' : '📥 Achat'} · <b>${fmtC(t.amount)} ${esc(MARKET_GOODS[t.good]?.name || t.good)}</b>
      <span class="muted">avec ${esc(t.neighborName)} · ${esc(t.status)}${t.payment ? ` · +${fmtC(t.payment)} pièces` : ''}</span></span>
      <span class="meta">${fmtFr(t.unitPrice, 2)} ${esc(C.symbol)}/u</span></div>`).join('');
  const bankButtons = Object.entries(BANK_ACTIONS).map(([action, def]) => {
    const p = sim.bankActionPlan(action);
    const detail = p.gain ? `+${fmtC(p.gain)} pièces` : p.cost ? `coût ${fmtC(p.cost)} pièces`
      : { resserrer: 'taux +1,5 pt', assouplir: 'taux −1,2 pt', reserves: 'réserves +5 pts' }[action] || 'décision';
    return `<button data-bank-action="${action}" ${p.ok ? '' : 'disabled'}
      title="${esc(p.ok ? def.desc : p.reasons.join(' '))}">${def.icon} ${def.name}<br>
      <span class="muted">${esc(p.ok ? detail : p.reasons[0] || '')}</span></button>`;
  }).join('');
  const chainRows = playerPlaces.map(place => {
    const status = sim.chainStatus(place.id);
    const stock = sim.stockOf(place.id) || {};
    return `<div class="chain-place">
      <div class="person"><span><b>${esc(place.name)}</b>
        <span class="muted">· ${esc(status.specialization.label)} · goulot : ${esc(status.bottleneck)}</span></span>
        <span class="meta">utilisation ${Math.round(status.utilization * 100)} %</span></div>
      <p class="muted">⛏️ minerai ${fmtC(stock.minerai || 0)} → 🔩 métal ${fmtC(stock.metal || 0)}
        → 📦 produits ${fmtC(stock.produits || 0)} · production mensuelle :
        ${fmtC(status.output.minerai)} / ${fmtC(status.output.metal)} / ${fmtC(status.output.produits)}</p>
      ${status.stages.map(stage => `<div class="person"><span>${stage.icon} <b>${esc(stage.name)}</b>
        <span class="muted">${stage.facilities} bâtiment(s) · ${esc(stage.desc)}</span></span>
        <span class="meta">${stage.facilities ? 'actif' : 'absent'}</span></div>`).join('')}
    </div>`;
  }).join('');
  const pending = E.pendingCompanyChoice
    ? sim.companyById(E.pendingCompanyChoice.companyId) : null;
  const companyRows = (E.companies || []).slice()
    .sort((a, b) => b.wealth - a.wealth).slice(0, 10).map(company => {
      const sector = COMPANY_SECTORS[company.sector];
      const actions = company.state === 'faillite' ? ''
        : ['partenariat', 'taxer', 'pret', 'laisser', 'nationaliser'].map(action => {
          const p = sim.companyActionPlan(company.id, action);
          return `<button data-company-action="${company.id}:${action}" ${p.ok ? '' : 'disabled'}
            title="${esc(p.ok ? p.def.desc : p.reasons.join(' '))}">${p.def.icon} ${p.def.name}</button>`;
        }).join('');
      return `<div class="company-card ${pending?.id === company.id ? 'magnate-alert' : ''}">
        <div class="person"><span>${sector?.icon || '🏢'} <b>${esc(company.name)}</b>
          <span class="muted">· ${esc(sector?.name || company.sector)} · fondée par ${esc(company.founderName)}
          (${esc(company.lineage)}) à ${esc(company.placeName)} · ${esc({ privee: 'privée', partenaire: 'partenaire', nationalisee: 'nationalisée', faillite: 'faillite' }[company.state] || company.state)}</span></span>
          <span class="meta"><b>${fmtC(company.wealth)} pièces</b><br>
          ${fmtC(company.employees)} employés · influence ${Math.round(company.influence * 100)} %</span></div>
        <p class="muted">Revenu ${fmtC(company.revenueMonthly)} pièces/mois · profit ${fmtC(company.profitMonthly)}
          · dette ${fmtC(company.debt)} · capital ${fmtC(company.capital)}.</p>
        ${actions ? `<div class="decision-grid">${actions}</div>` : ''}
      </div>`;
    }).join('');
  const candidate = sim.companyCandidate();
  const unionPlan = financeForm.neighborId
    ? sim.currencyUnionPlan(financeForm.neighborId) : null;
  const crisisLabel = { calme: 'calme', tension: '⚠️ tension', krach: '📉 krach', reprise: '🌤️ reprise' }[E.crisis.phase];
  return `<div class="card economy-card">
    <div class="obj-kicker">⚖️ Économie profonde · marché, monnaie, chaînes, compagnies</div>
    <p class="muted">Les prix bougent avec les récoltes, les guerres, les sanctions, les traités,
      les catastrophes et l’offre des colonies. Acheter et vendre passe par de vrais convois :
      la spéculation peut rapporter, mais la cargaison voyage et peut arriver amputée.</p>
    ${pending ? `<div class="card magnate-alert"><b>🏢 Choix de magnat :</b>
      ${esc(pending.name)} vaut ${fmtC(pending.wealth)} pièces, influence ${Math.round(pending.influence * 100)} %.
      Partenariat, taxe, prêt, laisser-faire ou nationalisation ci-dessous.</div>` : ''}
    <details open class="economy-section"><summary>⚖️ Marché mondial · prix et courbes</summary>
      <p class="muted">Causes actuelles : ${E.market.causes.map(esc).join(' · ') || 'offre et demande ordinaires'}.</p>
      <div class="market-grid">${marketRows}</div>
      <h4>Ordre de marché par convoi</h4>
      <div class="territory-form">
        <label>Sens<select id="marketSide">
          <option value="vendre" ${marketForm.side === 'vendre' ? 'selected' : ''}>📤 Vendre</option>
          <option value="acheter" ${marketForm.side === 'acheter' ? 'selected' : ''}>📥 Acheter</option>
        </select></label>
        <label>Bien<select id="marketGood">${Object.entries(MARKET_GOODS).map(([id, def]) =>
          `<option value="${id}" ${marketForm.good === id ? 'selected' : ''}>${def.icon} ${def.name}</option>`).join('')}</select></label>
        <label>Lieu<select id="marketPlace">${playerPlaces.map(p =>
          `<option value="${p.id}" ${marketForm.placeId === p.id ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select></label>
        <label>Partenaire<select id="marketNeighbor">${neighbors.map(n =>
          `<option value="${n.id}" ${marketForm.neighborId === n.id ? 'selected' : ''}>${esc(n.name)}${sim.hasTreatyClause(n.id, 'commerce') ? ' · traité' : ''}</option>`).join('')}</select></label>
        <label>Quantité<input id="marketAmount" type="number" min="1" max="1600" step="10" value="${marketForm.amount}"></label>
      </div>
      ${plan ? `<p class="muted">Prix ${fmtFr(plan.unitPrice, 2)} ${esc(C.symbol)}/unité ·
        total <b>${fmtC(plan.total)} pièces</b> · frais ${fmtC(plan.fee)} ·
        convoi ${plan.transport ? `${plan.transport.icon} ${plan.transport.modeName}, ${plan.transport.days} jours, risque ${Math.round(plan.transport.risk * 100)} %` : 'indisponible'}.
        ${plan.warnings.map(w => `<br>⚠️ ${esc(w)}`).join('')}</p>
        ${plan.ok ? `<button id="executeMarketBtn">${marketForm.side === 'vendre' ? '📤 Lancer la vente par convoi' : '📥 Lancer l’achat par convoi'}</button>`
          : `<p class="blocked">🔒 ${plan.reasons.map(esc).join(' ')}</p>`}` : ''}
      ${tradeRows ? `<h4>Ordres récents</h4>${tradeRows}` : '<p class="muted">Aucun ordre de marché pour le moment.</p>'}
    </details>
    <details open class="economy-section"><summary>🪙 ${esc(C.bankName)} · ${esc(C.plural)} (${esc(C.symbol)})</summary>
      <p class="muted">Inflation <b>${fmtFr(C.inflation * 100, 1)} %/an</b> · confiance ${Math.round(C.confidence)} % ·
        taux directeur ${fmtFr(C.policyRate * 100, 1)} % · réserves ${Math.round(C.reserveRatio * 100)} % ·
        masse monétaire ${fmtFr(C.supplyIndex, 0)} · niveau des prix ${fmtFr(C.priceLevel, 2)} ·
        banques ${sim.bankCount()} · système <b>${crisisLabel}</b> (risque ${Math.round(E.crisis.risk * 100)} %).</p>
      ${bar(Math.min(100, C.inflation * 260), C.inflation > 0.11, 'Inflation')}
      <div class="decision-grid">${bankButtons}</div>
      <p class="muted">Dette souveraine <b>${fmtC(sim.sovereignDebt())} pièces</b> ·
        service ${fmtC(sim.debtServiceMonthly())} pièces/mois ·
        créances ${fmtC((E.loans || []).filter(l => l.kind === 'creance').reduce((a, l) => a + l.balance, 0))} pièces.
        ${C.union.active ? `Monnaie unique : <b>${esc(C.union.name)}</b> avec ${C.union.partners.length} partenaire(s).` : ''}</p>
      <div class="territory-form">
        <label>Montant finance<input id="financeAmount" type="number" min="10" step="10" value="${financeForm.amount}"></label>
        <label>Nation<select id="financeNeighbor">${neighbors.map(n =>
          `<option value="${n.id}" ${financeForm.neighborId === n.id ? 'selected' : ''}>${esc(n.name)}</option>`).join('')}</select></label>
      </div>
      <div class="decision-grid">
        <button id="borrowBtn">🏦 Emprunter</button>
        <button id="repayBtn">💸 Rembourser</button>
        <button id="lendBtn">🤝 Prêter à la nation</button>
        <button id="currencyUnionBtn" ${unionPlan?.ok ? '' : 'disabled'}
          title="${esc(unionPlan?.ok ? 'Négocier une monnaie unique' : (unionPlan?.reasons || []).join(' '))}">
          🪙 Monnaie unique${unionPlan ? ` (${unionPlan.score}/100)` : ''}</button>
      </div>
      ${unionPlan && !unionPlan.ok ? `<p class="muted">Monnaie unique : ${unionPlan.reasons.map(esc).join(' ')}</p>` : ''}
    </details>
    <details open class="economy-section"><summary>🏭 Chaînes de production par lieu</summary>
      <p class="muted">Mine ou carrière → minerai, fonderie → métal, usine ou atelier → produits finis.
        Les stocks intermédiaires voyagent par convois ; chaque lieu se spécialise selon son biome et ses terres rares.</p>
      ${chainRows}
    </details>
    <details open class="economy-section"><summary>🏢 Entreprises et magnats</summary>
      <p class="muted">Des notables fondent des compagnies, embauchent et investissent.
        Une fortune plus lourde que le trésor devient un choix politique ; guerres, sanctions,
        mariages dynastiques et krachs peuvent enrichir ou ruiner.</p>
      ${candidate ? `<button id="foundCompanyBtn">🏢 Encourager ${esc(candidate.agent.name)} à fonder une compagnie</button>`
        : '<p class="muted">Aucun notable assez riche ou influent pour fonder une compagnie pour le moment.</p>'}
      ${companyRows || '<p class="muted">Aucune compagnie pour le moment. Marché, atelier, mine, fonderie, usine ou banque attirent les fondateurs.</p>'}
    </details>
  </div>`;
}
function bindEconomy() {
  const rerender = () => { renderHUD(); renderPanel(true); save(); };
  const fields = [
    ['#marketSide', v => marketForm.side = v],
    ['#marketGood', v => marketForm.good = v],
    ['#marketPlace', v => marketForm.placeId = v],
    ['#marketNeighbor', v => marketForm.neighborId = v],
    ['#marketAmount', v => marketForm.amount = Math.max(1, Math.min(1600, +v || 1))],
    ['#financeAmount', v => financeForm.amount = Math.max(10, +v || 10)],
    ['#financeNeighbor', v => financeForm.neighborId = v],
  ];
  for (const [selector, apply] of fields) {
    const el = $(selector);
    if (el) el.onchange = () => { apply(el.value); renderPanel(true); };
  }
  const executeMarketBtn = $('#executeMarketBtn');
  if (executeMarketBtn) executeMarketBtn.onclick = () => {
    const plan = sim.marketTradePlan(marketForm.side, marketForm.good,
      marketForm.amount, marketForm.neighborId, marketForm.placeId);
    if (!plan.ok) { sfx.error(); toast('🔒 ' + plan.reasons.join(' ')); return; }
    if (!confirm(`${marketForm.side === 'vendre' ? 'Vendre' : 'Acheter'} ${fmtC(marketForm.amount)} ${MARKET_GOODS[marketForm.good].name} avec ${plan.neighbor.name} ?\n\nTotal : ${fmtC(plan.total)} pièces · frais ${fmtC(plan.fee)}\nConvoi : ${plan.transport.days} jours · risque ${Math.round(plan.transport.risk * 100)} % (perte bornée)${plan.warnings.length ? '\n\n' + plan.warnings.join('\n') : ''}`)) return;
    const res = sim.executeMarketTrade(marketForm.side, marketForm.good,
      marketForm.amount, marketForm.neighborId, marketForm.placeId);
    if (res.ok) { sfx.objective(); toast(`⚖️ Ordre lancé : convoi de ${res.plan.transport.days} jours`); rerender(); }
    else { sfx.error(); toast(res.reasons.join(' ')); }
  };
  document.querySelectorAll('[data-bank-action]').forEach(b => b.onclick = () => {
    const plan = sim.bankActionPlan(b.dataset.bankAction);
    if (!plan.ok) { sfx.error(); toast('🔒 ' + plan.reasons.join(' ')); return; }
    if (!confirm(`${plan.def.icon} ${plan.def.name} ?\n\n${plan.def.desc}${plan.gain ? `\nGain immédiat : +${fmtC(plan.gain)} pièces` : ''}${plan.cost ? `\nCoût : ${fmtC(plan.cost)} pièces` : ''}`)) return;
    const res = sim.actOnBank(b.dataset.bankAction);
    if (res.ok) { sfx.objective(); toast(`${plan.def.icon} ${plan.def.name} appliquée`); rerender(); }
    else { sfx.error(); toast(res.reasons.join(' ')); }
  });
  const financeAction = (id, run, success) => {
    const el = $(id);
    if (el) el.onclick = () => {
      const res = run();
      if (res.ok) { sfx.objective(); toast(success(res)); rerender(); }
      else { sfx.error(); toast((res.reasons || ['Action impossible.']).join(' ')); }
    };
  };
  financeAction('#borrowBtn', () => sim.borrowSovereign(financeForm.amount),
    res => `🏦 Emprunt de ${fmtC(res.loan.principal)} pièces`);
  financeAction('#repayBtn', () => sim.repayDebt(financeForm.amount),
    res => `💸 Dette remboursée : ${fmtC(res.paid)} pièces`);
  financeAction('#lendBtn', () => sim.lendToNation(financeForm.amount, financeForm.neighborId),
    res => `🤝 Prêt consenti : ${fmtC(res.loan.principal)} pièces`);
  financeAction('#currencyUnionBtn', () => sim.proposeCurrencyUnion(financeForm.neighborId),
    res => `🪙 Monnaie unique adoptée (${res.plan.score}/100)`);
  const foundCompanyBtn = $('#foundCompanyBtn');
  if (foundCompanyBtn) foundCompanyBtn.onclick = () => {
    const candidate = sim.companyCandidate();
    if (!candidate) { sfx.error(); toast('Aucun fondateur disponible.'); return; }
    if (!confirm(`Encourager ${candidate.agent.name} à fonder une compagnie ?\n\nUne subvention publique aidera le démarrage ; la compagnie restera privée et pourra devenir un magnat.`)) return;
    const res = sim.foundCompany({ player: true });
    if (res.ok) { sfx.tier(); toast(`🏢 ${res.company.name} fondée`); rerender(); }
    else { sfx.error(); toast((res.reasons || []).join(' ')); }
  };
  document.querySelectorAll('[data-company-action]').forEach(b => b.onclick = () => {
    const [companyId, action] = b.dataset.companyAction.split(':');
    const plan = sim.companyActionPlan(companyId, action);
    if (!plan.ok) { sfx.error(); toast('🔒 ' + plan.reasons.join(' ')); return; }
    if (!confirm(`${plan.def.icon} ${plan.def.name} — ${plan.company.name} ?\n\n${plan.def.desc}${plan.cost ? `\nCoût : ${fmtC(plan.cost)} pièces` : ''}${plan.gain ? `\nGain : +${fmtC(plan.gain)} pièces` : ''}`)) return;
    const res = sim.actOnCompany(companyId, action);
    if (res.ok) { sfx.objective(); toast(`${plan.def.icon} ${plan.company.name} : décision appliquée`); rerender(); }
    else { sfx.error(); toast(res.reasons.join(' ')); }
  });
}

function livingCard() {
  sim.ensureLivingState();
  const L = sim.living;
  const places = sim.territoryPlaces(true);
  const placeName = id => places.find(p => p.id === id)?.name || id;
  const speciesRows = L.species
    .filter(sp => sp.discovered || sim.playerOnContinent(sp.continentId))
    .sort((a, b) => a.continentId - b.continentId || b.pop - a.pop)
    .map(sp => {
      const health = Math.round(sim.speciesHealth(sp) * 100);
      const role = SPECIES_ROLES[sp.role];
      const y = sp.lastYield;
      const canAct = sim.playerOnContinent(sp.continentId);
      const policyLabel = { libre: 'libre', protegee: 'protégée', domestiquee: 'domestiquée', chasse: 'chassée' }[sp.policy];
      const btn = (policy, label) => {
        const plan = sim.speciesActionPlan(sp.id, policy);
        return `<button data-species-policy="${sp.id}:${policy}" ${plan.ok ? '' : 'disabled'}
          title="${esc(plan.ok ? costText(plan.cost) : plan.reasons.join(' '))}">${label}</button>`;
      };
      return `<div class="person living-row"><span>${sp.icon} <b>${esc(sp.name)}</b>
        <span class="muted">· ${esc(sp.continentName || 'continent de la capitale')} · ${esc(sp.biome)}${sp.rareBiome ? ' · ' + RARE_BIOMES[sp.rareBiome].icon + ' ' + esc(RARE_BIOMES[sp.rareBiome].name) : ''}</span><br>
        <span class="muted">${role.icon} ${role.name} · ${sp.extinct ? 'disparue de son habitat' : `${fmtC(sp.pop)} individus · habitat ${health} %`} · ${policyLabel}${y ? ` · rendement ${fmtFr(y.amount)} ${y.resource}/mois à ${esc(placeName(y.placeId))}` : ''}</span>
        ${bar(Math.min(100, health), health < 22, `Habitat de ${sp.name}`)}
        ${canAct ? `<span class="btn-row living-actions">
          ${sp.policy !== 'protegee' && !sp.extinct ? btn('protegee', '🛡️ Protéger') : ''}
          ${sp.domesticable && sp.policy !== 'domestiquee' && !sp.extinct ? btn('domestiquee', '🤝 Domestiquer') : ''}
          ${sp.policy !== 'chasse' && !sp.extinct ? btn('chasse', '🏹 Chasser') : ''}
          ${sp.policy !== 'libre' && !sp.extinct ? btn('libre', '🍃 Laisser libre') : ''}
          ${health <= 8 ? btn('reintroduction', '🌱 Réintroduire') : ''}
        </span>` : '<span class="muted">Fonde une colonie sur ce continent pour agir sur cette faune.</span>'}
        </span><span class="meta">${health} %</span></div>`;
    }).join('');
  const undiscovered = L.species.filter(sp => !sp.discovered && !sim.playerOnContinent(sp.continentId)).length;

  const disasterRows = L.disasters.map(d => {
    const def = DISASTERS[d.type];
    const stage = def.chain[d.stage];
    const prep = sim.disasterActionPlan(d.id, 'preparer');
    const rebuild = sim.disasterActionPlan(d.id, 'reconstruire');
    return `<div class="living-event danger-card"><p>${def.icon} <b>${def.name} à ${esc(d.placeName)}</b>
      <span class="muted">· gravité ${fmtFr(d.severity, 2)} · préparation ${Math.round(d.preparedness * 100)} % · étape suivante dans ${Math.max(0, d.nextDay - sim.day)} jours</span></p>
      <div class="chain-chips" aria-label="Chaîne causale">${def.chain.map((s, i) =>
        `<span class="chain-chip ${i === d.stage ? 'on' : i < d.stage ? 'done' : ''}">${i + 1}. ${esc(s.name)}</span>`).join('<span class="chain-arrow">→</span>')}</div>
      <p class="muted">Étape actuelle : <b>${esc(stage.name)}</b> · récoltes régionales ×${fmtFr(stage.food ?? 1, 2)}${stage.damage ? ' · dommages bornés, annoncés par les signes' : ''}. Aucun game over : on prépare, on endure, on reconstruit.</p>
      <div class="btn-row">
        <button data-disaster-action="${d.id}:preparer" ${prep.ok ? '' : 'disabled'} title="${esc(prep.ok ? costText(prep.cost) : prep.reasons.join(' '))}">🧭 Préparer (${costText(prep.cost)})</button>
        <button data-disaster-action="${d.id}:reconstruire" ${rebuild.ok ? '' : 'disabled'} title="${esc(rebuild.ok ? costText(rebuild.cost) : rebuild.reasons.join(' '))}">🔧 Reconstruire (${costText(rebuild.cost)})</button>
      </div></div>`;
  }).join('');
  const disasterHistory = L.disasterHistory.slice(0, 3).map(d =>
    `<div class="person"><span>${DISASTERS[d.type].icon} <b>${DISASTERS[d.type].name} à ${esc(d.placeName)}</b><br>
     <span class="muted">${d.chainLog.map(x => esc(x.name)).join(' → ')}</span></span>
     <span class="meta">traversée</span></div>`).join('');

  const outbreak = sim.activeOutbreak();
  const invest = sim.healthActionPlan('investir');
  let healthHtml = `<p class="muted">Système de santé niveau <b>${L.healthLevel}/5</b> : soignants, eau, registres et dépôts de remèdes réduisent propagation et mortalité.</p>
    <div class="btn-row"><button data-health-action="investir" ${invest.ok ? '' : 'disabled'}
      title="${esc(invest.ok ? costText(invest.cost) : invest.reasons.join(' '))}">🏥 Investir dans la santé (${costText(invest.cost)})</button></div>`;
  if (outbreak) {
    const activeCases = Object.values(outbreak.places).reduce((sum, x) => sum + x.cases, 0);
    const maxCases = Math.max(1, ...outbreak.history.map(h => h.cases));
    const points = outbreak.history.map((h, i) => {
      const x = outbreak.history.length <= 1 ? 150 : i / (outbreak.history.length - 1) * 292 + 4;
      const y = 82 - h.cases / maxCases * 72;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    }).join(' ');
    const remedy = sim.healthActionPlan('remede');
    const deploy = sim.healthActionPlan('deployer');
    const placeRows = Object.entries(outbreak.places).map(([placeId, state]) => {
      const place = places.find(p => p.id === placeId);
      const quarantined = sim.isQuarantined(placeId);
      return `<div class="person"><span>🦠 <b>${esc(place?.name || placeId)}</b>
        <span class="muted">· ${esc(state.source || 'foyer')} · pic ${fmtC(state.peak || state.cases)} cas</span><br>
        <span class="muted">${fmtC(state.cases)} cas actifs · ${fmtC(state.recovered)} guéris · ${fmtC(state.deaths)} morts · immunité ${fmtC(state.immune)}</span></span>
        <span class="meta"><button data-quarantine="${placeId}" class="${quarantined ? '' : 'danger-btn'}">${quarantined ? '🚧 Lever la quarantaine' : '🚧 Quarantaine'}</button></span></div>`;
    }).join('');
    const lineRows = (sim.infrastructures || []).filter(i => i.construction <= 0).map(infra => {
      const on = !!L.quarantines.lines[infra.id];
      return `<div class="person"><span>${INFRASTRUCTURES[infra.type].icon} <b>${esc(infra.fromName)} → ${esc(infra.toName)}</b>
        <span class="muted">· ${on ? 'ligne fermée sanitairement' : 'ligne ouverte'}</span></span>
        <span class="meta"><button data-line-quarantine="${infra.id}">${on ? 'Rouvrir' : '🚧 Fermer la ligne'}</button></span></div>`;
    }).join('');
    healthHtml += `<div class="living-event danger-card">
      <p>🦠 <b>${esc(outbreak.name[0].toUpperCase() + outbreak.name.slice(1))}</b>
      <span class="muted">· foyer ${esc(outbreak.originName)} · ${fmtC(activeCases)} cas actifs · ${fmtC(outbreak.totalCases)} cas cumulés · ${fmtC(outbreak.totalDeaths)} morts · remède ${Math.round(outbreak.cure || 0)} %${outbreak.deployed ? ' · déployé' : ''}</span></p>
      <svg class="case-curve" viewBox="0 0 300 90" role="img" aria-label="Courbe des cas actifs de ${esc(outbreak.name)}">
        <line x1="4" y1="82" x2="296" y2="82"></line>
        <polyline points="${points}"></polyline>
      </svg>
      <p class="muted">Courbe des cas actifs, relevée tous les 5 jours. Les convois exposés et les lignes ouvertes peuvent porter la maladie ; quarantaine de lieu, de port ou de ligne la contient au prix du commerce.</p>
      ${placeRows}
      ${lineRows ? `<h4>Lignes et ports</h4>${lineRows}` : ''}
      <div class="btn-row">
        <button data-health-action="remede" ${remedy.ok ? '' : 'disabled'} title="${esc(remedy.ok ? costText(remedy.cost) : remedy.reasons.join(' '))}">🔬 Chercher un remède (${costText(remedy.cost)})</button>
        <button data-health-action="deployer" ${deploy.ok ? '' : 'disabled'} title="${esc(deploy.ok ? costText(deploy.cost) : deploy.reasons.join(' '))}">💉 Déployer le remède (${costText(deploy.cost)})</button>
      </div></div>`;
  } else {
    const last = L.outbreaks.find(o => o.endedDay);
    healthHtml += last
      ? `<p class="muted">Dernière épidémie traversée : <b>${esc(last.name)}</b>, ${fmtC(last.totalCases)} cas, ${fmtC(last.totalDeaths)} morts. Les registres restent prêts.</p>`
      : '<p class="muted">Aucune épidémie active. Quand un foyer naîtra, sa courbe, ses lieux touchés et ses décisions apparaîtront ici.</p>';
  }

  return `<h3>🌱 Monde vivant — faune, catastrophes, santé</h3>
  <div class="card">
    <h4>🦌 Faune et écosystèmes</h4>
    ${speciesRows || '<p class="muted">Aucune espèce connue pour le moment.</p>'}
    ${undiscovered ? `<p class="muted">${undiscovered} espèce${undiscovered > 1 ? 's' : ''} encore inconnue${undiscovered > 1 ? 's' : ''} sur les continents non découverts.</p>` : ''}
    <h4>🌋 Catastrophes en chaîne</h4>
    ${disasterRows || '<p class="muted">Aucune catastrophe active. Les signes avant-coureurs donneront toujours une fenêtre pour préparer réserves, lignes et abris.</p>'}
    ${disasterHistory}
    <h4>🏥 Santé publique</h4>
    ${healthHtml}
  </div>`;
}

function culturesCard() {
  sim.ensurePeopleState();
  const P = sim.people;
  const places = sim.territoryPlaces(false);
  const rows = places.map(place => {
    const culture = sim.cultureOf(place.id);
    const edu = sim.educationOf(place.id);
    const adherents = sim.adherentsAt(place.id);
    const fx = sim.peopleEffects(place.id);
    return `<div class="person living-row"><span>🎭 <b>${esc(place.name)}</b>
      <span class="muted">· ${esc(culture.name)} · langue ${esc(culture.language)}</span><br>
      <span class="muted">${culture.traits.map(t => `${CULTURE_TRAITS[t].icon} ${esc(CULTURE_TRAITS[t].name)}`).join(' · ')} · ${esc(culture.festival)}</span><br>
      <span class="muted">divergence ${Math.round(culture.divergence * 100)} % · tension ${Math.round(culture.tension * 100)} % · alphabétisation ${Math.round(edu.literacy * 100)} %${edu.brainDrain > 0.2 ? ` · fuite des cerveaux ${Math.round(edu.brainDrain * 100)} %` : ''} · moral peuple ${fx.mood >= 0 ? '+' : ''}${fmtFr(fx.mood)} · savoir ×${fmtFr(fx.savoir, 2)}</span>
      ${bar(edu.literacy * 100, edu.literacy < 0.25, `Alphabétisation à ${place.name}`)}
      ${adherents.length ? `<span class="muted">✦ ${adherents.map(x => `${esc(x.religion.name)} ${Math.round(x.share * 100)} %`).join(' · ')}</span>` : '<span class="muted">✦ Aucune foi organisée ici pour le moment.</span>'}
      </span><span class="meta">${fmtC(sim.placePopulation(place))} hab.</span></div>`;
  }).join('');
  const religions = P.religions.map(r => {
    const total = Object.values(r.adherents).reduce((sum, v) => sum + v, 0);
    const plan = sim.pilgrimagePlan(r.id);
    return `<div class="person"><span>✦ <b>${esc(r.name)}</b>
      <span class="muted">· née en l’an ${Math.floor(r.foundedDay / 360) + 1}${r.founderName ? ` · prophète ${esc(r.founderName)}` : ''} · ${esc(r.origin)}</span><br>
      <span class="muted">compassion ${Math.round(r.doctrine.compassion * 100)} % · rigueur ${Math.round(r.doctrine.rigueur * 100)} % · prosélytisme ${Math.round(r.doctrine.proselytisme * 100)} % · ${fmtC(r.pilgrims)} pèlerins${r.schisms ? ` · ${r.schisms} schisme${r.schisms > 1 ? 's' : ''}` : ''}</span></span>
      <span class="meta"><button data-pilgrimage="${r.id}" ${plan.ok ? '' : 'disabled'}
        title="${esc(plan.ok ? costText(plan.cost) : plan.reasons.join(' '))}">✦ Pèlerinage (${costText(plan.cost)})</button></span></div>`;
  }).join('');
  const eduPlan = sim.educationActionPlan();
  const policyBtn = (kind, id, label) => `<button data-people-policy="${kind}:${id}"
    class="${(kind === 'culture' ? P.culturePolicy : P.religionPolicy) === id ? 'on' : ''}">${label}</button>`;
  return `<h3>🎭 Cultures, foi et éducation</h3>
  <div class="card">
    <h4>Cultures et langues des lieux</h4>
    ${rows}
    <p class="muted">Les colonies héritent de la culture mère puis divergent avec la distance, le biome et le temps.
    Routes, convois et festivals rapprochent ; assimilation forcée tend les relations.</p>
    <div class="btn-row" role="group" aria-label="Politique culturelle">
      ${policyBtn('culture', 'melange', '🤝 Mélange')}
      ${policyBtn('culture', 'autonomie', '🦅 Autonomie')}
      ${policyBtn('culture', 'assimilation', '🎭 Assimilation')}
    </div>
    <h4>✦ Religions vivantes</h4>
    ${religions || '<p class="muted">Aucune religion organisée. Fonde une foi dans Politique → Foi, ou attends un prophète né d’une crise.</p>'}
    <div class="btn-row" role="group" aria-label="Politique religieuse">
      ${policyBtn('religion', 'tolerance', '🕊️ Tolérance')}
      ${policyBtn('religion', 'etat', '✦ Religion d’État')}
      ${policyBtn('religion', 'laicite', '🏛️ Laïcité')}
    </div>
    <h4>🎓 Éducation de masse</h4>
    <p class="muted">Niveau <b>${P.educationLevel}/5</b> · alphabétisation capitale <b>${Math.round(sim.literacyOf('capital') * 100)} %</b>.
    Lire protège des rumeurs, accélère le savoir et baisse mortalité et propagation des épidémies.</p>
    <div class="btn-row"><button data-education-invest ${eduPlan.ok ? '' : 'disabled'}
      title="${esc(eduPlan.ok ? costText(eduPlan.cost) : eduPlan.reasons.join(' '))}">🎓 Investir dans l’éducation (${costText(eduPlan.cost)})</button></div>
    ${eduPlan.reasons.length ? `<p class="muted">🔒 ${eduPlan.reasons.map(esc).join(' ')}</p>` : ''}
  </div>`;
}
function politicsCard() {
  const P = sim.ensurePoliticsState();
  const neighbors = (sim.neighbors || []).filter(n => !n.annexed);
  if (!neighbors.some(n => n.id === treatyForm.neighborId))
    treatyForm.neighborId = neighbors[0]?.id || '';
  const plan = treatyForm.neighborId
    ? sim.treatyPlan(treatyForm.neighborId, treatyForm.clauses, treatyForm.years) : null;
  const clauseButtons = Object.entries(TREATY_CLAUSES).map(([id, def]) => {
    const detail = plan?.details.find(d => d.id === id);
    const on = treatyForm.clauses.includes(id);
    return `<button data-treaty-clause="${id}" class="clause-btn ${on ? 'on' : ''}"
      aria-pressed="${on}"><b>${def.icon} ${def.name}</b>
      <span>${esc(def.desc)}</span>
      <span class="clause-meta">Coût : ${esc(def.cost)}<br>Gain : ${esc(def.gain)}${detail ? `<br>Affinité de ce peuple : ${detail.affinity >= 0 ? '+' : ''}${detail.affinity}` : ''}</span>
    </button>`;
  }).join('');
  const treatyRows = sim.activeTreaties().map(t => {
    const yearsLeft = Math.max(0, (t.expiresDay - sim.day) / 360);
    return `<div class="person"><span>📜 <b>${esc(t.name)}</b><br>
      <span class="muted">${t.clauses.map(c => `${TREATY_CLAUSES[c].icon} ${TREATY_CLAUSES[c].name}`).join(' · ')}
      · encore ${fmtFr(yearsLeft)} an${yearsLeft >= 2 ? 's' : ''}${t.clauses.includes('tribut') ? ` · tribut ${t.tributDirection === 'recoit' ? 'reçu' : 'payé'} ${fmtC(t.tributAmount || 0)} pièces/an` : ''}${t.marriage ? ` · 💍 ${esc(t.marriage.localName || t.marriage.lineage || 'lignée')} × ${esc(t.marriage.spouseName || t.marriage.foreignLineage || '')}` : ''}</span></span>
      <span class="meta"><button data-break-treaty="${t.id}" class="danger-btn">Rompre</button></span></div>`;
  }).join('');
  const proposalRows = P.proposals.map(p => {
    const pPlan = sim.treatyPlan(p.neighborId, p.clauses, p.durationYears, { free: true });
    return `<div class="living-event"><p>📜 <b>${esc(p.neighborName)} propose</b>
      <span class="muted">· ${p.durationYears} ans · expire dans ${Math.max(0, Math.ceil((p.expiresDay - sim.day) / 30))} mois</span><br>
      <span class="muted">${esc(p.text)} Clauses : ${p.clauses.map(c => `${TREATY_CLAUSES[c].icon} ${TREATY_CLAUSES[c].name}`).join(' · ')}.
      Culture : ${esc(pPlan.culture?.name || 'inconnue')}, langue ${esc(pPlan.culture?.language || 'inconnue')}.</span></p>
      <div class="btn-row"><button data-accept-proposal="${p.id}">✅ Accepter et signer</button>
      <button data-refuse-proposal="${p.id}">Refuser poliment</button></div></div>`;
  }).join('');
  const war = (sim.wars || [])[0] ? sim.ensureWarShape(sim.wars[0]) : null;
  const warHtml = war ? `<div class="living-event danger-card">
    <p>⚔️ <b>${esc(war.armyName)}</b> <span class="muted">· commandée par ${esc(war.commanderName)}${war.commanderLineage ? ` (${esc(war.commanderLineage)})` : ''}</span><br>
    <span class="muted">${esc(war.originName)} → ${esc(war.neighbor)} · ${fmtC(war.km)} km · phase <b>${esc(war.phase)}</b>
    · ${fmtC(war.troops)} combattants contre ~${fmtC(war.enemyTroops)} · pertes ${fmtC(war.losses)} / ${fmtC(war.enemyLosses)}</span></p>
    <div class="service-grid">
      <span class="service"><span>Marche / siège</span><b>${war.phase === 'marche' ? Math.round(sim.armyPosition(war).progress * 100) : Math.round(war.siegeProgress * 100)} %</b>${bar((war.phase === 'marche' ? sim.armyPosition(war).progress : war.siegeProgress) * 100)}</span>
      <span class="service"><span>Ravitaillement</span><b>${Math.round(war.supply * 100)} %</b>${bar(war.supply * 100, war.supply < 0.35)}</span>
      <span class="service"><span>Moral</span><b>${Math.round(war.morale * 100)} %</b>${bar(war.morale * 100, war.morale < 0.35)}</span>
      <span class="service"><span>Avantage</span><b>${fmtFr(war.progress)}</b>${bar(Math.max(0, Math.min(100, 50 + war.progress * 16)), war.progress < -1.5)}</span>
    </div>
    <p class="muted">L’armée est visible sur la carte, au Pays et sur la sphère. Météo, terrain, infrastructures et lignées comptent.
    Une paix négociée reste possible à tout moment ; une défaite coûte un territoire, jamais la partie.</p>
    <div class="btn-row"><button data-negotiate-peace>🕊️ Négocier la paix (non-agression + respect)</button></div>
  </div>` : '<p class="muted">Aucune campagne en cours. La guerre se déclare depuis un peuple voisin, à l’échelle Ville, avec armée, ravitaillement et siège visibles.</p>';
  const unlocked = sim.assemblyUnlocked();
  const resolutionRows = Object.entries(RESOLUTIONS).map(([id, def]) => {
    const rPlan = sim.resolutionPlan(id);
    const active = P.assembly.active.find(r => r.id === id && r.untilDay > sim.day);
    return `<div class="person"><span>${def.icon} <b>${def.name}</b>
      <span class="muted">· ${active ? `en vigueur encore ${fmtFr((active.untilDay - sim.day) / 360)} ans` : `vote estimé ${rPlan.yesPercent} % de oui pondéré`}</span><br>
      <span class="muted">${esc(def.desc)} ${esc(def.effect)}${rPlan.campaign ? ` Campagne diplomatique +${rPlan.campaign}.` : ''}</span>
      ${bar(rPlan.yesPercent, rPlan.yesPercent < 50, `Soutien à ${def.name}`)}</span>
      <span class="meta">
        <button data-campaign-resolution="${id}" ${unlocked && !active ? '' : 'disabled'}>Campagne</button>
        <button data-propose-resolution="${id}" ${rPlan.ok ? '' : 'disabled'}
          title="${esc(rPlan.ok ? costText(rPlan.cost) : rPlan.reasons.join(' '))}">Proposer (${costText(rPlan.cost)})</button>
      </span></div>`;
  }).join('');
  const seatRows = unlocked ? sim.assemblySeats().slice(0, 8).map(seat =>
    `<span class="era-chip">${seat.player ? '👑' : '🏳️'} ${esc(seat.name)} · ${Math.round(seat.share * 100)} % des voix</span>`).join(' ') : '';
  const sanctions = P.assembly.sanctions;
  const sanctionsHtml = sanctions.level > 0 && sanctions.untilDay > sim.day
    ? `<div class="living-event danger-card"><p>🚫 <b>Sanctions niveau ${sanctions.level}</b>
      <span class="muted">· ${esc(sanctions.reason || '')} · encore ${fmtFr((sanctions.untilDay - sim.day) / 360)} ans · commerce ×${fmtFr(sim.politicsEffects().trade, 2)}</span></p>
      <div class="btn-row"><button data-sanction-action="conformer">🏛️ Se conformer et réparer</button>
      <button data-sanction-action="defier" class="danger-btn">🚫 Défier l’embargo</button></div></div>` : '';
  const ind = sim.cycleIndicators();
  const cycleDef = CYCLE_PHASES[P.cycle.phase];
  const cycleActions = ['reforme', 'redistribution', 'mecenat', 'austerite'].map(action => {
    const aPlan = sim.cycleActionPlan(action);
    return `<button data-cycle-action="${action}" ${aPlan.ok ? '' : 'disabled'}
      title="${esc(aPlan.ok ? aPlan.desc : aPlan.reasons.join(' '))}">${aPlan.icon} ${aPlan.name} (${costText(aPlan.cost)})</button>`;
  }).join('');
  return `<h3>🏛️ Politique mondiale — traités, campagnes, assemblée, cycles</h3>
  <div class="card">
    <div class="grid2">
      <div class="card stat"><div class="v">${Math.round(P.reputation)}/100</div><div class="l">réputation diplomatique</div></div>
      <div class="card stat"><div class="v">${sim.activeTreaties().length}</div><div class="l">traités actifs</div></div>
    </div>
    <h4>📜 Négocier un traité, clause par clause</h4>
    <div class="territory-form">
      <label>Peuple<select id="treatyNeighbor">${neighbors.map(n =>
        `<option value="${n.id}" ${treatyForm.neighborId === n.id ? 'selected' : ''}>${esc(n.name)} · relations ${Math.round(n.relation)}</option>`).join('')}</select></label>
      <label>Durée (années)<input id="treatyYears" type="number" min="1" max="30" step="1" value="${treatyForm.years}"></label>
    </div>
    ${plan?.neighbor ? `<p class="muted">${esc(plan.neighbor.name)} · ${esc(plan.neighbor.temperament)} ·
      culture ${esc(plan.culture?.name || 'inconnue')}, langue ${esc(plan.culture?.language || 'inconnue')} ·
      ${fmtC(plan.neighbor.pop)} habitants · ère ${ERA_TIER[plan.neighbor.techEra || 0] || plan.neighbor.techEra || 0}.
      Acceptation estimée : <b>${plan.score}/100</b> (${esc(plan.verdict)}). Coût de signature : <b>${costText(plan.cost)}</b>${plan.clauses.includes('tribut') ? ` · tribut ${plan.tributDirection === 'recoit' ? 'reçu' : 'payé'} ${fmtC(plan.tributAmount)} pièces/an` : ''}.</p>` : ''}
    <div class="clause-grid">${clauseButtons}</div>
    ${plan ? (plan.ok
      ? `<div class="btn-row"><button id="signTreatyBtn" class="primary-btn">📜 Proposer ce traité (${plan.score}/100)</button></div>
         <p class="muted">À 55+ il signe, entre 42 et 54 il contre-propose, sous 42 il refuse. Rompre plus tard coûte réputation et relations.</p>`
      : `<p class="blocked">🔒 ${plan.reasons.map(esc).join(' ')}</p>`) : ''}
    ${proposalRows ? `<h4>Propositions reçues</h4>${proposalRows}` : ''}
    <h4>Traités actifs</h4>
    ${treatyRows || '<p class="muted">Aucun traité actif. Commerce, passage, protection, mariage dynastique et respect des cultures changent réellement convois, frontières et confiance.</p>'}
    <h4>⚔️ Campagne au sol</h4>
    ${warHtml}
    <h4>🏛️ ${esc(P.assembly.name)}</h4>
    ${unlocked ? `<p class="muted">Sièges pondérés par population, échelle et ère technique. Propose, fais campagne auprès des indécis, puis vote.</p>
      <p>${seatRows}</p>${resolutionRows}${sanctionsHtml}`
      : `<p class="muted">🔒 L’assemblée planétaire naîtra à l’ère moderne : échelle Cité, ou Ville lettrée de 900 habitants avec Imprimerie, ou Électricité.
        Résolutions prévues : ports ouverts, santé mondiale, espèces, droits des cultures, sanctions contre les agresseurs.</p>`}
    <h4>${cycleDef.icon} Cycle de civilisation — ${cycleDef.name}</h4>
    <p class="muted">${esc(cycleDef.desc)} Depuis l’an ${Math.floor(P.cycle.sinceDay / 360) + 1} ·
      corruption ${Math.round(P.cycle.corruption * 100)} % · inégalités ${Math.round(sim.inequality * 100)} %.</p>
    <div class="service-grid">
      <span class="service"><span>Prospérité</span><b>${ind.prosperity}</b>${bar(ind.prosperity, ind.prosperity < 40)}</span>
      <span class="service"><span>Culture</span><b>${ind.culture}</b>${bar(ind.culture, ind.culture < 40)}</span>
      <span class="service"><span>Stabilité</span><b>${ind.stability}</b>${bar(ind.stability, ind.stability < 40)}</span>
      <span class="service"><span>Éducation</span><b>${ind.education} %</b>${bar(ind.education, ind.education < 30)}</span>
    </div>
    <p class="muted">Effets actuels : commerce ×${fmtFr(sim.politicsEffects().trade, 2)}, savoir ×${fmtFr(sim.politicsEffects().savoir, 2)},
      moral ${sim.politicsEffects().mood >= 0 ? '+' : ''}${fmtFr(sim.politicsEffects().mood)}, agitation ${sim.politicsEffects().unrest >= 0 ? '+' : ''}${fmtFr(sim.politicsEffects().unrest)}.
      Une génération alphabétisée porte le renouveau après une décadence.</p>
    <div class="btn-row">${cycleActions}</div>
  </div>`;
}

function settlementsCard() {
  const existing = (sim.settlements || []).map(s => {
    const stats = sim.settlementStats(s);
    return `
    <div class="person"><span>${SETTLEMENT_TYPES[s.type]?.icon || '🏡'} <b>${esc(s.name)}</b>
      <span class="muted">· ${SETTLEMENT_TYPES[s.type]?.name || s.type}${s.annexed ? ' · annexée' : ''} · niveau ${s.level || 1}</span><br>
      <span class="muted">${stats.buildings} bâtiments · logement ${fmtC(stats.housing)} · services ${Math.round(stats.serviceIndex * 100)} % · nourriture locale ${stats.foodDays} jours · moral ${Math.round(s.mood ?? 62)} %</span><br>
      <span class="muted">Stocks : ${Object.entries(s.stock || {}).filter(([, v]) => v >= 1).map(([r, v]) => `${RES_ICON[r] || ''} ${fmtC(v)}`).join(' · ') || 'vides'}</span>
      ${s.offworld ? `<span class="muted">🚀 Hors-planète (${esc(s.bodyName || '')}) : contribution mensuelle contre ravitaillement, zoomable jusqu’au sol.</span>` : `<label class="switch compact-switch"><span><b>Export automatique des surplus</b><br><span class="muted">Convois visibles vers la capitale, réserve locale conservée.</span></span>
        <input type="checkbox" data-auto-export="${s.id}" ${s.autoExport ? 'checked' : ''}></label>`}</span>
      <span class="meta nowrap"><b>${fmtC(s.pop)}</b> hab.<br>
      <button data-visit-name="${esc(s.name)}">📍 Visiter</button>
      <button data-build-place="${s.id}">🏛️ Gouverner</button></span></div>`;
  }).join('');
  const cards = Object.entries(SETTLEMENT_TYPES).filter(([id]) => !['colonie', 'orbite', 'planete'].includes(id)).map(([id, def]) => {
    const lockedTier = sim.tierIdx < def.tier;
    const can = sim.canFoundSettlement(id);
    const missing = Object.entries(def.cost).filter(([r, c]) => sim.res[r] < c)
      .map(([r, c]) => `${fmtC(c - Math.floor(sim.res[r]))} ${r}`).join(', ');
    const reason = lockedTier ? `Dès l’échelle ${TIERS[def.tier].name}`
      : missing ? `Il manque : ${missing}`
      : !can ? 'Aucun emplacement libre' : '';
    return `<div class="card tech">
      <div class="st">${def.icon}</div>
      <div style="flex:1"><b>${def.name}</b>
        <div class="muted">${esc(def.desc)}</div>
        <div class="cost">${costText(def.cost)}</div>
        <button data-settlement="${id}" ${can ? '' : 'disabled'} style="margin-top:6px">
          ${can ? 'Fonder cette implantation' : '🔒 ' + esc(reason)}</button>
      </div></div>`;
  }).join('');
  return `<h3>🏡 Implantations — le pays au-delà de la capitale</h3>
  <div class="card">
    <div class="person"><span>👑 <b>${esc(colonyName)}</b> <span class="muted">· capitale · ${sim.tier.name}</span></span>
      <span class="meta"><b>${fmtC(sim.pop)}</b> hab.</span></div>
    ${existing || '<p class="muted">Aucune implantation pour le moment. Dézoome à l’échelle Pays pour voir le territoire prendre forme.</p>'}
    <p class="muted">Population du pays : <b>${fmtC(sim.countryPop())}</b> habitants.</p>
  </div>
  ${cards}`;
}
function futureCard() {
  const F = sim.ensureFutureState();
  const fx = sim.futureEffects();
  const urban = fx.urban;
  const plan = sim.missionPlan(missionForm.type, missionForm.bodyId || null, missionForm.funding);
  const offworld = sim.offworldSettlements();
  const candidates = [...sim.agents].filter(a => a.age >= 35)
    .sort((a, b) => ((b.role ? 1 : 0) - (a.role ? 1 : 0)) || b.age - a.age).slice(0, 8);
  const rivalLeaders = Object.entries(F.rivalSpace || {})
    .filter(([, v]) => v.satellites || v.station || v.moon)
    .map(([id, v]) => {
      const n = sim.neighbors.find(x => x.id === id);
      return n ? `${n.name} (${v.satellites || 0} sat.${v.station ? ', station' : ''}${v.moon ? ', Lune' : ''})` : null;
    }).filter(Boolean);
  return `<div class="card"><div class="obj-kicker">🚀 Futur — urbanisme extrême, espace, IA, transhumanisme</div>
  <p class="muted">Étoile <b>${esc(F.system.star.name)}</b> · lune <b>${esc(F.system.moon.name)}</b> ·
  ${F.system.planets.length} planètes sœurs (${F.surveyed.length} cartographiées) ·
  satellites <b>${F.satellites || 0}</b>${F.station ? ' · station orbitale habitée' : ''} ·
  colonies hors-planète <b>${offworld.length}</b>.
  <button data-scale="systeme">🪐 Voir le système</button></p>
  <details open><summary><b>🏙️ Urbanisme vertical</b> — ${urban.total} forme${urban.total > 1 ? 's' : ''} extrême${urban.total > 1 ? 's' : ''}</summary>
    <p class="muted">${Object.entries(URBAN_FORMS).map(([id, def]) =>
      `${def.icon} <b>${def.name}</b> ×${urban.counts[id] || 0} (${def.housing} hab., risque : ${def.risk})`).join('<br>')}</p>
    <p class="muted">Logement extrême : <b>${fmtC(urban.housing)}</b> places · énergie ${Math.round(urban.supply || 0)}/${Math.round(urban.energy || 0)}
    (${Math.round((urban.energyRatio ?? 1) * 100)} %) · moral ${fx.mood >= 0 ? '+' : ''}${fmtFr(fx.mood, 1)} ·
    production ×${fmtFr(fx.production, 3)}. Bâtis-les dans Construire → Logement (Architecture extrême, ère Cité).
    Ville flottante : sur l’eau ou la rive. Cité souterraine : roche et montagne. Dôme : presque partout.</p>
  </details>
  <details open><summary><b>🛰️ Course spatiale</b> — missions chiffrées, risque annoncé</summary>
    <div class="form-grid">
      <label>Mission<select id="missionType">${Object.entries(MISSION_TYPES).map(([id, def]) =>
        `<option value="${id}" ${missionForm.type === id ? 'selected' : ''}>${def.icon} ${def.name}</option>`).join('')}</select></label>
      <label>Planète cible<select id="missionBody">
        <option value="">Automatique (meilleure cartographiée)</option>
        ${F.system.planets.map(p => `<option value="${p.id}" ${missionForm.bodyId === p.id ? 'selected' : ''} ${F.surveyed.includes(p.id) ? '' : 'disabled'}>${esc(p.name)} · ${Math.round(p.habitability * 100)} % habitable${F.surveyed.includes(p.id) ? '' : ' · non cartographiée'}</option>`).join('')}
      </select></label>
      <label>Financement<select id="missionFunding">
        <option value="tresor" ${missionForm.funding === 'tresor' ? 'selected' : ''}>Trésor</option>
        <option value="dette" ${missionForm.funding === 'dette' ? 'selected' : ''}>Dette souveraine (banque)</option>
        <option value="magnat" ${missionForm.funding === 'magnat' ? 'selected' : ''}>Cofinancement magnat</option>
      </select></label>
    </div>
    <p class="muted">${esc(plan.def.desc)}<br>
    ${plan.body ? `Cible : <b>${esc(plan.body.name)}</b> — ${esc(plan.body.note || '')} ${esc(plan.body.temp || '')}.<br>` : ''}
    Durée <b>${plan.days} jours</b> · risque annoncé <b>${Math.round(plan.risk * 100)} %</b> (échec partiel borné, jamais la partie) ·
    coût ${costText(plan.cost)}${plan.sponsor ? ` · sponsor ${esc(plan.sponsor.name)}` : ''}.</p>
    ${plan.ok ? `<button id="launchMissionBtn" class="primary">${plan.def.icon} Lancer : ${plan.def.name}</button>`
      : `<p class="muted">🔒 ${plan.reasons.map(esc).join(' ')}</p>`}
    ${F.missions.length ? `<p class="muted">En route : ${F.missions.map(m =>
      `${MISSION_TYPES[m.type].icon} ${MISSION_TYPES[m.type].name}${m.bodyName ? ' → ' + esc(m.bodyName) : ''} (arrivée dans ${Math.max(0, m.arriveDay - sim.day)} j)`).join(' · ')}</p>` : ''}
    <p class="muted">Planètes sœurs : ${F.system.planets.map(p =>
      `${F.surveyed.includes(p.id) ? '🪐' : '❔'} ${F.surveyed.includes(p.id) ? esc(p.name) + ' (' + Math.round(p.habitability * 100) + ' %, ' + esc(p.temp) + ')' : 'inconnue'}`).join(' · ')}</p>
    ${rivalLeaders.length ? `<p class="muted">Rivalité spatiale : ${rivalLeaders.map(esc).join(' · ')}.</p>` : '<p class="muted">Rivalité spatiale : aucune nation rivale en orbite pour le moment — les rivaux avancent lentement au départ.</p>'}
    ${offworld.length ? offworld.map(st => `<div class="person"><span>🚀 <b>${esc(st.name)}</b>
      <span class="muted">· ${esc(st.bodyName)} · ${fmtC(st.pop)} hab.${st.lastContribution ? ` · dernière contribution +${fmtFr(st.lastContribution.savoir, 1)} savoir, +${fmtFr(st.lastContribution.metal, 1)} métal, +${fmtFr(st.lastContribution.produits, 1)} produits, ravitaillement ${fmtC(st.lastContribution.supply)} pièces` : ''}</span></span>
      <span class="meta nowrap"><button data-visit-name="${esc(st.name)}">📍 Sol</button>
      <button data-build-place="${st.id}">🏛️ Gouverner</button></span></div>`).join('') : ''}
  </details>
  <details ${F.ai.level || sim.has('intelligenceArtificielle') ? 'open' : ''}><summary><b>🤖 IA de civilisation</b>${F.ai.name ? ' — ' + esc(F.ai.name) : ''}</summary>
    ${F.ai.level ? `<p class="muted">Niveau <b>${AI_LEVELS[F.ai.level].name}</b> · aide mesurable <b>+${Math.round(fx.aiHelp * 100)} %</b>
      (recherche ×${fmtFr(fx.research, 3)}, production et marchés aidés) · alignement <b>${Math.round(F.ai.alignment)} %</b> ·
      dérive <b>${Math.round(F.ai.drift * 100)} %</b> · politique ${AI_POLICIES[F.ai.policy].icon} ${AI_POLICIES[F.ai.policy].name}.</p>
      ${bar(F.ai.alignment, F.ai.alignment < 45, 'Alignement IA')}
      ${F.ai.pendingDilemma ? `<div class="card" style="border-color:var(--gold)"><b>⚖️ Dilemme : ${esc(F.ai.pendingDilemma.title)}</b>
        <p class="muted">Dérive ${Math.round(F.ai.drift * 100)} %. Trois issues, aucune perte surprise de la partie — mais le prochain palier sera plus dur.</p>
        <div class="btn-row">
          <button data-ai-dilemma="contraindre">🛡️ Contraindre par la loi</button>
          <button data-ai-dilemma="partager">🤝 Bien commun</button>
          <button data-ai-dilemma="laisser" class="danger-btn">🚀 Laisser libre (+savoir)</button>
        </div></div>` : ''}
      <div class="btn-row">${Object.entries(AI_POLICIES).map(([id, def]) =>
        `<button data-ai-policy="${id}" class="${F.ai.policy === id ? 'on' : ''}" title="${esc(def.desc)}">${def.icon} ${def.name}</button>`).join('')}
        <button id="auditAIBtn">🛡️ Audit humain (${fmtC(350 + F.ai.level * 220)} pièces)</button></div>`
      : `<p class="muted">Aucune IA déployée. Technologie Intelligence artificielle (ère Nation) + laboratoire ou université, puis déploiement chiffré. Aide réelle, risque gradué avec warnings.</p>`}
    <div class="btn-row">${[1, 2, 3].map(level =>
      `<button data-deploy-ai="${level}" ${F.ai.level >= level ? 'disabled' : ''}>🤖 Déployer niveau ${level} · ${AI_LEVELS[level].name} (${fmtC(1800 * level)} pièces)</button>`).join('')}</div>
  </details>
  <details ${sim.has('biotechnologie') ? 'open' : ''}><summary><b>🧬 Transhumanisme</b> — ${F.transhuman.decided ? TRANSHUMAN_POLICIES[F.transhuman.policy].name : 'choix de société à trancher'}</summary>
    <p class="muted">${F.transhuman.augmented || 0} augmentation${(F.transhuman.augmented || 0) > 1 ? 's' : ''} réalisée${(F.transhuman.augmented || 0) > 1 ? 's' : ''}.
    Éducation ${Math.round((sim.literacyOf ? sim.literacyOf('capital') : 0) * 100)} % d’alphabétisation : plus elle est haute, moins les thérapies coûtent.
    Les compagnies de remèdes profitent et cofinancent en pratique.</p>
    <div class="btn-row">${Object.entries(TRANSHUMAN_POLICIES).map(([id, def]) =>
      `<button data-trans-policy="${id}" class="${F.transhuman.decided && F.transhuman.policy === id ? 'on' : ''}" title="${esc(def.desc)}">${def.icon} ${def.name}</button>`).join('')}</div>
    ${candidates.length ? `<div class="form-grid">
      <label>Notable<select id="augmentAgent">${candidates.map(a =>
        `<option value="${a.id}">${esc(a.name)} · ${Math.floor(a.age)} ans${a.role ? ' · ' + esc(a.role) : ''}${a.augmentedYears ? ' · déjà +' + a.augmentedYears + ' ans' : ''}</option>`).join('')}</select></label>
      <label>Augmentation<select id="augmentKind">${Object.entries(AUGMENTATIONS).map(([id, def]) =>
        `<option value="${id}">${def.icon} ${def.name} (+${def.years} ans)</option>`).join('')}</select></label>
    </div>
    <button id="augmentBtn" class="primary">🧬 Augmenter ce notable</button>`
      : '<p class="muted">Aucun notable de 35 ans et plus pour le moment.</p>'}
  </details>
  </div>`;
}
function bindFuture() {
  const rerender = () => { renderHUD(); renderPanel(true); save(); };
  const missionType = $('#missionType'), missionBody = $('#missionBody'), missionFunding = $('#missionFunding');
  if (missionType) missionType.onchange = () => { missionForm.type = missionType.value; renderPanel(true); };
  if (missionBody) missionBody.onchange = () => { missionForm.bodyId = missionBody.value; renderPanel(true); };
  if (missionFunding) missionFunding.onchange = () => { missionForm.funding = missionFunding.value; renderPanel(true); };
  const launch = $('#launchMissionBtn');
  if (launch) launch.onclick = () => {
    const plan = sim.missionPlan(missionForm.type, missionForm.bodyId || null, missionForm.funding);
    if (!plan.ok) { sfx.error(); toast('🔒 ' + plan.reasons.join(' ')); return; }
    if (!confirm(`Lancer ${plan.def.name}${plan.body ? ' vers ' + plan.body.name : ''} ?\n\nDurée ${plan.days} jours · risque annoncé ${Math.round(plan.risk * 100)} % (échec partiel borné)\nCoût : ${costText(plan.cost)} · financement ${missionForm.funding}`)) return;
    const res = sim.launchMission(missionForm.type, missionForm.bodyId || null, missionForm.funding);
    if (res.ok) { sfx.tier(); toast(`${plan.def.icon} Mission lancée — arrivée dans ${plan.days} jours`); setScaleView('systeme'); }
    else { sfx.error(); toast(res.reasons.join(' ')); }
    rerender();
  };
  document.querySelectorAll('[data-deploy-ai]').forEach(b => b.onclick = () => {
    const level = +b.dataset.deployAi;
    if (!confirm(`Déployer l’IA niveau ${level} (${AI_LEVELS[level].name}) ?\n\nAide mesurable à la recherche, aux marchés et à la production. Dérive graduée avec warnings, jamais de perte surprise de la partie.`)) return;
    const res = sim.deployAI(level);
    if (res.ok) { sfx.tier(); toast(`🤖 ${sim.future.ai.name} déployée · aide +${Math.round(res.help * 100)} %`); }
    else { sfx.error(); toast('🔒 ' + res.reasons.join(' ')); }
    rerender();
  });
  document.querySelectorAll('[data-ai-policy]').forEach(b => b.onclick = () => {
    sim.setAIPolicy(b.dataset.aiPolicy); sfx.click(); toast(`🤖 ${AI_POLICIES[b.dataset.aiPolicy].name}`); rerender();
  });
  const audit = $('#auditAIBtn');
  if (audit) audit.onclick = () => {
    const res = sim.auditAI();
    if (res.ok) { sfx.objective(); toast(`🛡️ Audit terminé · alignement ${Math.round(res.alignment)} %`); }
    else { sfx.error(); toast('🔒 ' + res.reasons.join(' ')); }
    rerender();
  };
  document.querySelectorAll('[data-ai-dilemma]').forEach(b => b.onclick = () => {
    const res = sim.resolveAIDilemma(b.dataset.aiDilemma);
    if (res.ok) { sfx.tier(); toast(`⚖️ Dilemme tranché · alignement ${Math.round(res.alignment)} %`); }
    else { sfx.error(); toast(res.reasons.join(' ')); }
    rerender();
  });
  document.querySelectorAll('[data-trans-policy]').forEach(b => b.onclick = () => {
    const def = TRANSHUMAN_POLICIES[b.dataset.transPolicy];
    if (!confirm(`Choix de société : ${def.name} ?\n\n${def.desc}`)) return;
    sim.setTranshumanPolicy(b.dataset.transPolicy);
    sfx.tier(); toast(`${def.icon} ${def.name}`); rerender();
  });
  const augmentBtn = $('#augmentBtn');
  if (augmentBtn) augmentBtn.onclick = () => {
    const agentId = +($('#augmentAgent')?.value || 0);
    const kind = $('#augmentKind')?.value || 'longevite';
    const agent = sim.agents.find(a => a.id === agentId);
    if (!confirm(`Augmenter ${agent?.name || 'ce notable'} (${AUGMENTATIONS[kind].name}, +${AUGMENTATIONS[kind].years} ans environ) ?`)) return;
    const res = sim.augmentNotable(agentId, kind);
    if (res.ok) { sfx.tier(); toast(`🧬 ${res.agent.name} augmenté · ${fmtC(res.cost)} pièces`); }
    else { sfx.error(); toast('🔒 ' + res.reasons.join(' ')); }
    rerender();
  };
}

function soulCard() {
  const S = sim.ensureSoulState();
  const arc = sim.arcSummary();
  const M = S.mystery;
  const mysteryPlan = sim.mysteryPlan();
  const megaPlan = sim.megalopolisPlan();
  const advisor = sim.advisorIdentity();
  const stage = MYSTERY_STAGES[Math.min(3, M.stage)];
  return `<div class="card"><div class="obj-kicker">🔮 Âme du jeu — prophéties, mystère, 100 millions, conseiller</div>
  <details open><summary><b>🧭 Ministre conseiller</b> — ${esc(advisor)}</summary>
    <p class="muted">${S.advisor.accepted} conseil${S.advisor.accepted > 1 ? 's' : ''} suivi${S.advisor.accepted > 1 ? 's' : ''} ·
    ${S.advisor.refused} refusé${S.advisor.refused > 1 ? 's' : ''} (il apprend de tes refus et cesse de reproposer ce que tu écartes deux fois).
    Il analyse ton pays réel et propose des décisions chiffrées — <b>jamais d’action sans ton accord</b>.</p>
    ${S.advisor.proposals.length ? S.advisor.proposals.map(prop => `<div class="card" style="border-color:var(--gold)">
      <b>${'⚠️'.repeat(Math.min(3, prop.urgency))} ${esc(prop.title)}</b>
      <p class="muted">${esc(prop.argument)}<br>Effet annoncé : <b>${esc(prop.effectText)}</b>
      ${Object.keys(prop.cost || {}).length ? ` · coût ${costText(prop.cost)}` : ''}</p>
      <div class="btn-row">
        <button data-advisor-accept="${prop.id}" class="primary">✅ Accepter</button>
        <button data-advisor-refuse="${prop.id}">🚫 Refuser</button>
      </div></div>`).join('')
      : '<p class="muted">Aucune proposition en attente. Demande une analyse du pays réel.</p>'}
    <button id="advisorGenerateBtn">🧭 Demander une analyse au conseiller</button>
  </details>
  <details open><summary><b>🔮 Prophéties</b> — ${S.prophecies.length} active${S.prophecies.length > 1 ? 's' : ''}</summary>
    ${S.prophecies.length ? S.prophecies.map(pr => {
      const def = PROPHECY_KINDS[pr.kind];
      return `<div class="card" style="border-color:var(--gold)"><b>${def.icon} « ${esc(pr.title)} »</b>
      <p class="muted">Annoncée par <b>${esc(pr.oracle)}</b> · échéance <b>an ${Math.floor(pr.deadlineDay / 360) + 1}</b>
      (dans ${Math.max(0, pr.deadlineDay - sim.day)} jours) · quand ${esc(pr.omen)}.<br>
      ${pr.interpretations.map(esc).join('<br>')}<br>
      Pour la déjouer : ${esc(pr.avert)}${pr.response ? `<br>Réponse du pouvoir : <b>${esc({ preparer: 'se préparer', defier: 'défier le présage', embrasser: 'embrasser le présage' }[pr.response] || pr.response)}</b>.` : ''}</p>
      ${pr.response ? '' : `<div class="btn-row">
        <button data-prophecy-respond="${pr.id}:preparer" class="primary">🛡️ Se préparer</button>
        <button data-prophecy-respond="${pr.id}:defier">🔥 Défier</button>
        <button data-prophecy-respond="${pr.id}:embrasser">✦ Embrasser</button>
      </div>`}</div>`;
    }).join('') : '<p class="muted">Aucune prophétie active. Consulte l’oracle : échéance datée, conditionnelle, déjouable par tes actes — jamais une punition déguisée en destin.</p>'}
    <button id="consultOracleBtn">🔮 Consulter l’oracle (offrande foi + pièces)</button>
    ${S.prophecyHistory.length ? `<p class="muted">Chronique des prophéties : ${S.prophecyHistory.slice(0, 5).map(pr =>
      `${PROPHECY_KINDS[pr.kind].icon} « ${esc(pr.title)} » ${esc(pr.status)}`).join(' · ')}</p>` : ''}
  </details>
  <details open><summary><b>${M.icon} Mystère de la graine</b> — ${M.revealed ? esc(M.title) + ' · révélé' : 'étape ' + (M.stage + 1) + '/4'}</summary>
    ${M.revealed
      ? `<p class="muted"><b>${esc(M.title)}</b> — ${esc(M.revelation)}<br>
        Choix final : ${esc(M.publishChoice || '')} · bonus durable actif (recherche ×${fmtFr(sim.soulEffects().research, 3)},
        nourriture ×${fmtFr(sim.soulEffects().food, 3)}, commerce ×${fmtFr(sim.soulEffects().trade, 3)}).
        Une autre graine racontera une autre vérité.</p>`
      : `<p class="muted">${esc([M.signal, M.ruin, M.artefact][Math.min(2, M.stage)])}<br>
        Sites liés : ${M.sites.map(esc).join(', ')} · étape : <b>${stage.icon} ${stage.name}</b> · coût ${costText(stage.cost)}.</p>
        ${mysteryPlan.ok
          ? `<div class="btn-row">${stage.choices.map(c =>
              `<button data-mystery-choice="${c.id}" title="${esc(c.desc)}">${stage.icon} ${esc(c.name)}</button>`).join('')}</div>`
          : `<p class="muted">🔒 ${mysteryPlan.reasons.map(esc).join(' ')}</p>`}`}
  </details>
  <details open><summary><b>🪐 Arc 100 millions</b> — ${fmtC(arc.country)} habitants du pays${arc.planetaryMode ? ' · MODE PLANÉTAIRE' : ''}</summary>
    <p class="muted">Objectif : <b>100 000 000</b> d’habitants en mode planétaire, par cohortes, mégalopoles et notables —
    jamais 100 M d’agents. Capacité des mégalopoles : <b>${fmtC(arc.capacity)}</b> ·
    population en mégalopoles : <b>${fmtC(arc.megaPop)}</b>
    ${arc.next ? `· prochain palier : ${arc.next.icon} ${esc(arc.next.name)} (${fmtC(arc.next.pop)})` : '· tous les paliers atteints'}.</p>
    ${bar(arc.progress * 100, false, 'Progression vers le prochain palier planétaire')}
    <p class="muted">Paliers : ${ARC_MILESTONES.map(m =>
      `${arc.milestones[m.id] ? '✅' : '⬜'} ${m.icon} ${esc(m.name)}${arc.milestones[m.id] ? ' (an ' + arc.milestones[m.id].year + ')' : ''}`).join(' · ')}</p>
    ${arc.megalopolises.length ? arc.megalopolises.map(mega => `<div class="card"><p>🌆 <b>${esc(mega.name)}</b>
      <span class="muted">· ${fmtC(mega.pop)} / ${fmtC(mega.capacity)} hab. · niveau ${mega.level} ·
      services ${Math.round(mega.services * 100)} % · nourriture ${Math.round(mega.foodSecurity * 100)} %
      ${mega.lastContribution ? `· croissance ${fmtC(mega.lastContribution.growth)}/mois (${fmtFr(mega.lastContribution.annualRate * 100, 1)} %/an)` : ''}</span></p>
      <p class="meta">
        <button data-arc-invest="capacite:${mega.id}">🏙️ Densifier</button>
        <button data-arc-invest="services:${mega.id}">🏥 Services</button>
        <button data-arc-invest="nourriture:${mega.id}">🌾 Nourriture</button>
      </p></div>`).join('')
      : '<p class="muted">Aucune mégalopole : à l’échelle Nation, avec l’Architecture extrême, fonde des cohortes urbaines de 400 000 places, puis densifie-les.</p>'}
    ${megaPlan.ok
      ? `<button id="foundMegaBtn" class="primary">🌆 Fonder une mégalopole (${costText(megaPlan.cost)})</button>`
      : `<p class="muted">🔒 ${megaPlan.reasons.map(esc).join(' ')}</p>`}
  </details>
  </div>`;
}
function bindSoul() {
  const rerender = () => { renderHUD(); renderPanel(true); save(); };
  const gen = $('#advisorGenerateBtn');
  if (gen) gen.onclick = () => {
    const props = sim.generateAdvisorProposals(true);
    sfx.click(); toast(`🧭 ${props.length} proposition${props.length > 1 ? 's' : ''} du conseiller`); rerender();
  };
  document.querySelectorAll('[data-advisor-accept]').forEach(b => b.onclick = () => {
    const prop = sim.soul.advisor.proposals.find(p => p.id === b.dataset.advisorAccept);
    if (!confirm(`Suivre le conseil : ${prop?.title} ?\n\n${prop?.argument}\nEffet annoncé : ${prop?.effectText}`)) return;
    const res = sim.acceptAdvisorProposal(b.dataset.advisorAccept);
    if (res.ok) { sfx.tier(); toast(`✅ Conseil suivi : ${res.proposal.title}`); }
    else { sfx.error(); toast('🔒 ' + res.reasons.join(' ')); }
    rerender();
  });
  document.querySelectorAll('[data-advisor-refuse]').forEach(b => b.onclick = () => {
    const res = sim.refuseAdvisorProposal(b.dataset.advisorRefuse);
    if (res.ok) { sfx.click(); toast(res.learned ? '🚫 Refus noté : le conseiller apprend et ne reproposera plus ceci' : '🚫 Conseil refusé'); }
    rerender();
  });
  const oracle = $('#consultOracleBtn');
  if (oracle) oracle.onclick = () => {
    const res = sim.consultOracle();
    if (res.ok) { sfx.tier(); toast(`🔮 ${res.prophecy.oracle} : « ${res.prophecy.title} »`); }
    else { sfx.error(); toast('🔒 ' + res.reasons.join(' ')); }
    rerender();
  };
  document.querySelectorAll('[data-prophecy-respond]').forEach(b => b.onclick = () => {
    const [id, response] = b.dataset.prophecyRespond.split(':');
    const res = sim.respondProphecy(id, response);
    if (res.ok) { sfx.tier(); toast(`🔮 Réponse enregistrée : ${response}`); }
    else { sfx.error(); toast('🔒 ' + res.reasons.join(' ')); }
    rerender();
  });
  document.querySelectorAll('[data-mystery-choice]').forEach(b => b.onclick = () => {
    const plan = sim.mysteryPlan();
    if (!confirm(`Enquêter : ${plan.stage.name} — ${b.textContent.trim()} ?\n\nCoût : ${costText(plan.cost)}`)) return;
    const res = sim.investigateMystery(b.dataset.mysteryChoice);
    if (res.ok) { sfx.tier(); toast(res.mystery.revealed ? `🌅 Révélation : ${res.mystery.title}` : `✦ ${res.stage.name} : enquête avancée`); }
    else { sfx.error(); toast('🔒 ' + res.reasons.join(' ')); }
    rerender();
  });
  const found = $('#foundMegaBtn');
  if (found) found.onclick = () => {
    const plan = sim.megalopolisPlan();
    if (!confirm(`Fonder une mégalopole-cohorte de ${fmtC(plan.capacity)} places ?\n\nCoût : ${costText(plan.cost)}\nC’est la route des 100 millions, par cohortes et notables.`)) return;
    const res = sim.foundMegalopolis();
    if (res.ok) { sfx.tier(); toast(`🌆 ${res.megalopolis.name} fondée`); }
    else { sfx.error(); toast('🔒 ' + res.reasons.join(' ')); }
    rerender();
  };
  document.querySelectorAll('[data-arc-invest]').forEach(b => b.onclick = () => {
    const [kind, megaId] = b.dataset.arcInvest.split(':');
    const plan = sim.arcInvestPlan(kind, megaId);
    if (!plan.ok) { sfx.error(); toast('🔒 ' + plan.reasons.join(' ')); return; }
    if (!confirm(`Investir (${kind}) dans ${plan.mega.name} ?\n\nCoût : ${costText(plan.cost)}`)) return;
    const res = sim.investArc(kind, megaId);
    if (res.ok) { sfx.tier(); toast(`🌆 ${res.megalopolis.name} renforcée`); }
    else { sfx.error(); toast('🔒 ' + res.reasons.join(' ')); }
    rerender();
  });
}

function viewMonde() {
  const level = scaleLevel();
  const wars = sim.wars || [];
  return `<h2>Monde</h2>
  <p class="muted">${level.id === 'planete' || level.id === 'continent' ? '🌍 <b>Sphère 3D</b> : glisse sur la carte pour pivoter la planète, pince ou zoome pour t’approcher, touche un marqueur pour l’inspecter. ' : ''}Échelle actuelle de la carte : <b>${level.label}</b> · civilisation : <b>${sim.tier.name}</b> ·
  pays : <b>${fmtC(sim.countryPop())}</b> habitants${sim.militaryPower ? ` · puissance militaire ~${fmtC(sim.militaryPower())}` : ''}.
  Objectif lointain : le mode planétaire à 100 M d’habitants, par cohortes et personnages notables — jamais 100 M d’agents.</p>
  <div class="segmented" role="group" aria-label="Échelle de la carte">
    ${[['village', '🏠 Village'], ['ville', '🏙️ Ville'], ['pays', '🗺️ Pays'], ['continent', '🧭 Continent'], ['planete', '🌍 Planète'], ['systeme', '🪐 Système']].map(([id, label]) =>
      `<button data-scale="${id}" class="${level.id === id ? 'on' : ''}">${label}</button>`).join('')}
  </div>
  ${wars.length ? `<div class="card" style="border-color:var(--danger)"><div class="obj-kicker">⚔️ Campagne en cours</div>
    ${wars.map(w => { sim.ensureWarShape(w); return `<p><b>${esc(w.armyName)}</b> contre <b>${esc(w.neighbor)}</b> depuis l’an ${Math.floor(w.startDay / 360) + 1} ·
      phase ${esc(w.phase)}, siège ${Math.round((w.siegeProgress || 0) * 100)} %, ravitaillement ${Math.round((w.supply ?? 1) * 100)} %,
      moral ${Math.round((w.morale ?? 0.7) * 100)} %, pertes ${fmtC(w.losses || 0)}.
      Paix négociable ci-dessous ; une défaite coûte un territoire, pas la partie.</p>`; }).join('')}
  </div>` : ''}
  ${territoryCard()}
  ${politicsCard()}
  ${economyCard()}
  ${futureCard()}
  ${soulCard()}
  ${livingCard()}
  ${culturesCard()}
  <div class="card"><div class="obj-kicker">🐢 Rythme des rivaux</div>
    <p class="muted">Les civilisations adverses avancent à <b>${Math.round(rivalPace(sim.year(), sim.difficulty) * 100)} %</b> de leur rythme plein en l’an ${sim.year()} (${DIFFICULTIES[sim.difficulty]?.name}) : lents au départ pour te laisser l’avantage, ils rattrapent ensuite. Graine de la planète : <b class="seed-code">${esc(currentSeedLabel())}</b></p></div>
  ${continentsCard()}
  ${settlementsCard()}
  ${neighborsCard()}`;
}
function bindMonde() {
  bindEconomy();
  bindFuture();
  bindSoul();
  const rerenderTerritory = () => renderPanel(true);
  const treatyNeighbor = $('#treatyNeighbor'), treatyYears = $('#treatyYears');
  if (treatyNeighbor) treatyNeighbor.onchange = () => { treatyForm.neighborId = treatyNeighbor.value; renderPanel(true); };
  if (treatyYears) treatyYears.onchange = () => {
    treatyForm.years = Math.max(1, Math.min(30, +treatyYears.value || 10));
    renderPanel(true);
  };
  document.querySelectorAll('[data-treaty-clause]').forEach(b => b.onclick = () => {
    const id = b.dataset.treatyClause;
    treatyForm.clauses = treatyForm.clauses.includes(id)
      ? treatyForm.clauses.filter(c => c !== id) : [...treatyForm.clauses, id];
    sfx.click(); renderPanel(true);
  });
  const signTreatyBtn = $('#signTreatyBtn');
  if (signTreatyBtn) signTreatyBtn.onclick = () => {
    const plan = sim.treatyPlan(treatyForm.neighborId, treatyForm.clauses, treatyForm.years);
    if (!plan.ok) { sfx.error(); toast('🔒 ' + plan.reasons.join(' ')); return; }
    if (!confirm(`Proposer ce traité à ${plan.neighbor.name} ?\n\nClauses : ${plan.clauses.map(c => TREATY_CLAUSES[c].name).join(', ')}\nDurée : ${plan.durationYears} ans · acceptation estimée ${plan.score}/100 (${plan.verdict})\nCoût : ${costText(plan.cost)}`)) return;
    const res = sim.signTreaty(treatyForm.neighborId, treatyForm.clauses, treatyForm.years);
    if (res.ok) { sfx.tier(); toast(`📜 ${res.treaty.name} signé`); }
    else if (res.counterProposal) { sfx.alert(); toast('📜 Contre-proposition reçue'); }
    else { sfx.error(); toast(res.reasons.join(' ')); }
    renderHUD(); renderPanel(true); save();
  };
  document.querySelectorAll('[data-break-treaty]').forEach(b => b.onclick = () => {
    const treaty = sim.activeTreaties().find(t => t.id === b.dataset.breakTreaty);
    if (!treaty) return;
    if (!confirm(`Rompre le ${treaty.name} ?\n\nRéputation et relations chuteront, et des sanctions sont possibles si la résolution est active.`)) return;
    const res = sim.breakTreaty(treaty.id);
    if (res.ok) { sfx.alert(); toast(`📜 Traité rompu · réputation −${Math.round(res.severity)}`); renderHUD(); renderPanel(true); save(); }
  });
  document.querySelectorAll('[data-accept-proposal]').forEach(b => b.onclick = () => {
    const res = sim.acceptProposal(b.dataset.acceptProposal);
    if (res.ok) { sfx.tier(); toast(`📜 ${res.treaty.name} signé`); renderHUD(); renderPanel(true); save(); }
    else { sfx.error(); toast(res.reasons.join(' ')); }
  });
  document.querySelectorAll('[data-refuse-proposal]').forEach(b => b.onclick = () => {
    if (sim.refuseProposal(b.dataset.refuseProposal)) { sfx.click(); toast('📜 Proposition refusée'); renderPanel(true); save(); }
  });
  document.querySelectorAll('[data-negotiate-peace]').forEach(b => b.onclick = () => {
    if (!confirm('Négocier la paix ?\n\nIndemnité selon l’avantage et les pertes, puis traité de non-agression et de respect pour 12 ans.')) return;
    const res = sim.negotiatePeace();
    if (res.ok) { sfx.tier(); toast('🕊️ Paix signée'); renderHUD(); renderPanel(true); save(); }
    else { sfx.error(); toast(res.reasons.join(' ')); }
  });
  document.querySelectorAll('[data-campaign-resolution]').forEach(b => b.onclick = () => {
    const res = sim.campaignResolution(b.dataset.campaignResolution);
    if (res.ok) { sfx.objective(); toast(`🏛️ Campagne : soutien estimé ${res.plan.yesPercent} %`); renderHUD(); renderPanel(true); save(); }
    else { sfx.error(); toast(res.reasons.join(' ')); }
  });
  document.querySelectorAll('[data-propose-resolution]').forEach(b => b.onclick = () => {
    const plan = sim.resolutionPlan(b.dataset.proposeResolution);
    if (!plan.ok) { sfx.error(); toast('🔒 ' + plan.reasons.join(' ')); return; }
    if (!confirm(`Proposer « ${plan.def.name} » à l’assemblée ?\n\nVote estimé : ${plan.yesPercent} % de oui pondéré\nCoût : ${costText(plan.cost)}\n${plan.def.effect}`)) return;
    const res = sim.proposeResolution(b.dataset.proposeResolution);
    if (res.ok) { sfx.tier(); toast(res.passed ? `🏛️ Résolution adoptée (${res.record.yesPercent} %)` : `🏛️ Résolution rejetée (${res.record.yesPercent} %)`); renderHUD(); renderPanel(true); save(); }
    else { sfx.error(); toast(res.reasons.join(' ')); }
  });
  document.querySelectorAll('[data-sanction-action]').forEach(b => b.onclick = () => {
    const action = b.dataset.sanctionAction;
    if (!confirm(action === 'conformer'
      ? 'Se conformer aux sanctions et payer les réparations ?'
      : 'Défier les sanctions ? L’embargo durera un an de plus et ta réputation chutera.')) return;
    const res = sim.sanctionAction(action);
    if (res.ok) { sfx.alert(); toast(action === 'conformer' ? '🏛️ Sanctions allégées' : '🚫 Sanctions défiées'); renderHUD(); renderPanel(true); save(); }
    else { sfx.error(); toast(res.reasons.join(' ')); }
  });
  document.querySelectorAll('[data-cycle-action]').forEach(b => b.onclick = () => {
    const plan = sim.cycleActionPlan(b.dataset.cycleAction);
    if (!plan.ok) { sfx.error(); toast('🔒 ' + plan.reasons.join(' ')); return; }
    if (!confirm(`${plan.icon} ${plan.name} ?\n\n${plan.desc}\nCoût : ${costText(plan.cost)}`)) return;
    const res = sim.actOnCycle(b.dataset.cycleAction);
    if (res.ok) { sfx.objective(); toast(`${plan.icon} ${plan.name} appliquée`); renderHUD(); renderPanel(true); save(); }
    else { sfx.error(); toast(res.reasons.join(' ')); }
  });

  document.querySelectorAll('[data-people-policy]').forEach(b => b.onclick = () => {
    const [kind, id] = b.dataset.peoplePolicy.split(':');
    const ok = kind === 'culture' ? sim.setCulturePolicy(id) : sim.setReligionPolicy(id);
    if (ok) { sfx.click(); toast(sim.log[0]?.msg || 'Politique appliquée'); renderPanel(true); save(); }
  });
  document.querySelectorAll('[data-pilgrimage]').forEach(b => b.onclick = () => {
    const plan = sim.pilgrimagePlan(b.dataset.pilgrimage);
    if (!plan.ok) { sfx.error(); toast(plan.reasons.join(' ')); return; }
    if (!confirm(`Organiser un pèlerinage de ${plan.religion.name} ?\n\nCoût : ${costText(plan.cost)}`)) return;
    const res = sim.fundPilgrimage(b.dataset.pilgrimage);
    if (res.ok) { sfx.faith(); toast(`✦ ${res.pilgrims} pèlerins en marche`); renderHUD(); renderPanel(true); save(); }
    else { sfx.error(); toast(res.reasons.join(' ')); }
  });
  document.querySelectorAll('[data-education-invest]').forEach(b => b.onclick = () => {
    const plan = sim.educationActionPlan();
    if (!plan.ok) { sfx.error(); toast(plan.reasons.join(' ')); return; }
    if (!confirm(`Investir dans l’éducation de masse ?\n\nCoût : ${costText(plan.cost)}`)) return;
    const res = sim.actOnEducation();
    if (res.ok) { sfx.objective(); toast(`🎓 Éducation niveau ${sim.people.educationLevel}/5`); renderHUD(); renderPanel(true); save(); }
    else { sfx.error(); toast(res.reasons.join(' ')); }
  });
  document.querySelectorAll('[data-species-policy]').forEach(b => b.onclick = () => {
    const [id, policy] = b.dataset.speciesPolicy.split(':');
    const plan = sim.speciesActionPlan(id, policy);
    if (!plan.ok) { sfx.error(); toast('🔒 ' + plan.reasons.join(' ')); return; }
    if (Object.keys(plan.cost).length && !confirm(`${plan.species.icon} ${plan.species.name}\n\nCoût : ${costText(plan.cost)}`)) return;
    const res = sim.setSpeciesPolicy(id, policy);
    if (res.ok) { sfx.objective(); toast(`${plan.species.icon} ${plan.species.name} : décision appliquée`); renderHUD(); renderPanel(true); save(); }
    else { sfx.error(); toast(res.reasons.join(' ')); }
  });
  document.querySelectorAll('[data-disaster-action]').forEach(b => b.onclick = () => {
    const [id, action] = b.dataset.disasterAction.split(':');
    const plan = sim.disasterActionPlan(id, action);
    if (!plan.ok) { sfx.error(); toast('🔒 ' + plan.reasons.join(' ')); return; }
    if (!confirm(`${action === 'preparer' ? '🧭 Préparer' : '🔧 Reconstruire'} à ${plan.disaster.placeName} ?\n\nCoût : ${costText(plan.cost)}`)) return;
    const res = sim.actOnDisaster(id, action);
    if (res.ok) { sfx.objective(); toast(action === 'preparer' ? '🧭 Préparation renforcée' : '🔧 Reconstruction accélérée'); renderHUD(); renderPanel(true); save(); }
    else { sfx.error(); toast(res.reasons.join(' ')); }
  });
  document.querySelectorAll('[data-health-action]').forEach(b => b.onclick = () => {
    const action = b.dataset.healthAction;
    const plan = sim.healthActionPlan(action);
    if (!plan.ok) { sfx.error(); toast('🔒 ' + plan.reasons.join(' ')); return; }
    if (!confirm(`Santé publique\n\nCoût : ${costText(plan.cost)}`)) return;
    const res = sim.actOnHealth(action);
    if (res.ok) { sfx.objective(); toast('🏥 Décision de santé appliquée'); renderHUD(); renderPanel(true); save(); }
    else { sfx.error(); toast(res.reasons.join(' ')); }
  });
  document.querySelectorAll('[data-quarantine]').forEach(b => b.onclick = () => {
    const placeId = b.dataset.quarantine;
    const on = !sim.isQuarantined(placeId);
    const place = sim.placeById(placeId);
    if (on && !confirm(`Mettre ${place?.name || placeId} en quarantaine ?\n\nLes convois seront bloqués et le commerce ralenti, mais la propagation baissera fortement.`)) return;
    sim.setQuarantine(placeId, on, place?.type === 'port' || place?.overseas ? 'port' : 'lieu');
    sfx.alert(); toast(on ? '🚧 Quarantaine en place' : '🚧 Quarantaine levée');
    renderPanel(true); save();
  });
  document.querySelectorAll('[data-line-quarantine]').forEach(b => b.onclick = () => {
    const infraId = b.dataset.lineQuarantine;
    const on = !sim.living.quarantines.lines[infraId];
    sim.setLineQuarantine(infraId, on);
    sfx.alert(); toast(on ? '🚧 Ligne fermée sanitairement' : '🚧 Ligne rouverte');
    renderPanel(true); save();
  });

  const infraType = $('#infraType'), infraFrom = $('#infraFrom'), infraTo = $('#infraTo');
  if (infraType) infraType.onchange = () => { infraForm.type = infraType.value; rerenderTerritory(); };
  if (infraFrom) infraFrom.onchange = () => { infraForm.fromId = infraFrom.value; rerenderTerritory(); };
  if (infraTo) infraTo.onchange = () => { infraForm.toId = infraTo.value; rerenderTerritory(); };
  const buildInfraBtn = $('#buildInfraBtn');
  if (buildInfraBtn) buildInfraBtn.onclick = () => {
    const plan = sim.infrastructurePlan(infraForm.type, infraForm.fromId, infraForm.toId);
    if (!plan.ok) { toast('🔒 ' + plan.reasons.join(' ')); sfx.error(); return; }
    if (!confirm(`Tracer ${plan.def.name} de ${plan.from.name} à ${plan.to.name} ?\n\n${fmtC(plan.km)} km · chantier ~${plan.days} jours\nCoût : ${costText(plan.cost)}\nEntretien : ${fmtFr(plan.upkeep, 2)} pièces/jour`)) return;
    const res = sim.buildInfrastructure(infraForm.type, infraForm.fromId, infraForm.toId);
    if (res.ok) { sfx.tier(); toast(`${plan.def.icon} Chantier ouvert : ${plan.def.name}`); renderHUD(); renderPanel(true); save(); }
    else { sfx.error(); toast(res.reasons.join(' ')); }
  };
  const tFrom = $('#transportFrom'), tTo = $('#transportTo'),
    tRes = $('#transportResource'), tAmount = $('#transportAmount');
  if (tFrom) tFrom.onchange = () => { transportForm.fromId = tFrom.value; rerenderTerritory(); };
  if (tTo) tTo.onchange = () => { transportForm.toId = tTo.value; rerenderTerritory(); };
  if (tRes) tRes.onchange = () => { transportForm.resource = tRes.value; rerenderTerritory(); };
  if (tAmount) tAmount.onchange = () => {
    transportForm.amount = Math.max(1, Math.min(1600, +tAmount.value || 1));
    rerenderTerritory();
  };
  const launchTransportBtn = $('#launchTransportBtn');
  if (launchTransportBtn) launchTransportBtn.onclick = () => {
    const res = sim.launchTransport(transportForm.fromId, transportForm.toId,
      transportForm.resource, transportForm.amount);
    if (res.ok) {
      sfx.objective();
      toast(`${res.plan.icon} Convoi lancé : arrivée dans ${res.plan.days} jours`);
      renderHUD(); renderPanel(true); save();
    } else { sfx.error(); toast(res.reasons.join(' ')); }
  };
  document.querySelectorAll('[data-auto-export]').forEach(el => el.onchange = () => {
    const st = sim.settlementById(el.dataset.autoExport);
    if (st) { st.autoExport = el.checked; toast(`${el.checked ? '📦 Export automatique actif' : '📦 Export automatique arrêté'} à ${st.name}`); save(); }
  });
  document.querySelectorAll('[data-build-place]').forEach(b => b.onclick = () => {
    buildTargetId = b.dataset.buildPlace;
    const st = sim.settlementById(buildTargetId);
    if (st) goToPlace({ ...st, kind: 'implantation' }, 'ville');
    tab = 'construire'; renderPanel(); openSheet('half'); sfx.click();
  });
  document.querySelectorAll('[data-scale]').forEach(b => b.onclick = () => {
    setScaleView(b.dataset.scale);
    sfx.click();
    renderPanel(true);
  });
  document.querySelectorAll('[data-visit-name]').forEach(b => b.onclick = () => {
    const place = allPlaces().find(pl => pl.name === b.dataset.visitName);
    if (place) {
      goToPlace(place, 'ville');
      if (isMobileUI()) setSheet('closed');
      sfx.click();
      toast(`📍 ${place.name} — zoome jusqu’au sol, ⌂ pour la capitale`);
    }
  });
  document.querySelectorAll('[data-visit-continent]').forEach(b => b.onclick = () => {
    const cont = planet().continents[+b.dataset.visitContinent];
    if (!cont) return;
    if (cont.capital) { homeCam(); }
    else goToPlace({ kind: 'region', name: cont.name, lat: cont.lat, lon: cont.lon, continentId: cont.id }, 'pays');
    if (isMobileUI()) setSheet('closed');
    sfx.click();
    toast(cont.capital ? '👑 Retour à la capitale' : `🧭 ${cont.name} — zoome jusqu’au sol`);
  });
  document.querySelectorAll('[data-colonize-continent]').forEach(b => b.onclick = () => {
    const cont = planet().continents[+b.dataset.colonizeContinent];
    const site = cont && bestColonySite(cont);
    if (site) colonizeAt(site.lat, site.lon);
    else { sfx.error(); toast('Aucun site libre trouvé sur ce continent'); }
  });
  document.querySelectorAll('[data-colonize-focus]').forEach(b => b.onclick = () => colonizeAt(focus.lat, focus.lon));
  document.querySelectorAll('[data-settlement]').forEach(b => b.onclick = () => {
    const st = sim.foundSettlement(b.dataset.settlement);
    if (st) {
      sfx.tier();
      toast(`🏡 Fondation de ${st.name} ! Le pays prend forme`);
      setScaleView('pays');
      renderHUD(); renderPanel(true); save();
    } else { sfx.error(); toast('Fondation impossible pour le moment'); }
  });
  document.querySelectorAll('[data-gift]').forEach(b => b.onclick = () => {
    if (sim.giftToNeighbor(+b.dataset.gift)) { sfx.faith(); toast('🎁 Don envoyé'); renderPanel(true); save(); }
  });
  document.querySelectorAll('[data-trade]').forEach(b => b.onclick = () => {
    if (sim.proposeTrade(+b.dataset.trade)) { sfx.objective(); toast('🤝 Accord commercial signé'); renderPanel(true); save(); }
  });
  document.querySelectorAll('[data-buyfood]').forEach(b => b.onclick = () => {
    if (sim.tradeResource(+b.dataset.buyfood, 'nourriture', 200)) { sfx.build(); toast('🍞 200 nourriture achetée'); renderHUD(); renderPanel(true); save(); }
    else { toast('Trésor insuffisant ou caravane récente'); sfx.error(); }
  });
  document.querySelectorAll('[data-sellwood]').forEach(b => b.onclick = () => {
    if (sim.tradeResource(+b.dataset.sellwood, 'bois', -300)) { sfx.build(); toast('🪵 Bois vendu'); renderHUD(); renderPanel(true); save(); }
    else { toast('Pas assez de bois à vendre'); sfx.error(); }
  });
  document.querySelectorAll('[data-alliance]').forEach(b => b.onclick = () => {
    if (sim.proposeAlliance(+b.dataset.alliance)) {
      sfx.faith(); toast('🕊️ Alliance scellée !'); renderPanel(true); save();
    } else { sfx.error(); toast('Alliance refusée : relations ≥ 45 et échelle Bourg requis'); }
  });
  document.querySelectorAll('[data-war]').forEach(b => b.onclick = () => {
    const n = sim.neighbors[+b.dataset.war];
    const warPlan = sim.warPlan(+b.dataset.war);
    if (!confirm(`Déclarer la guerre à ${n.name} ?\n\nArmée levée à la capitale : ${fmtC(warPlan.troops)} combattants contre ~${fmtC(warPlan.enemyTroops)}\nMarche visible : ${fmtC(warPlan.km)} km, arrivée dans ${warPlan.travelDays} jours\nCoût : ${costText(warPlan.cost)}${warPlan.warnings.length ? '\n' + warPlan.warnings.join('\n') : ''}\n\nSiège, ravitaillement, moral et lignées seront mis à l’épreuve. Une défaite peut coûter un territoire — jamais la partie. Paix négociable dans Monde → Politique mondiale.`)) return;
    const res = sim.declareWar(+b.dataset.war);
    if (res === true || res?.ok) {
      sfx.alert(); toast(`⚔️ Guerre déclarée à ${n.name}`); renderPanel(true); save();
    } else { sfx.error(); toast(res?.reason || sim.warBlockReason(+b.dataset.war) || 'Guerre impossible'); }
  });
}

// ---------- CHRONIQUE ----------
function viewChronicle() {
  const all = sim.chronicle || [];
  const filters = [['tout', 'Tout'], ['major', '★ Marquant'], ['decision', '⚖️ Décisions'], ['foi', '✦ Foi'], ['climat', '🌦️ Climat'], ['peuple', '👥 Peuple'], ['bilan', '📊 Bilans']];
  const needle = chronSearch.trim().toLowerCase();
  const items = all.filter(e => {
    const byFilter = chronFilter === 'tout' ? true
      : chronFilter === 'major' ? e.major
      : chronFilter === 'decision' ? e.kind === 'decision'
      : e.category === chronFilter;
    if (!byFilter) return false;
    if (!needle) return true;
    return (e.title + ' ' + e.text + ' ' + (e.actors || []).join(' ') + ' ' + (e.place || ''))
      .toLowerCase().includes(needle);
  });
  let html = `<h2>Chronique de ${esc(colonyName)}</h2>
  <p class="muted">${all.length} événements racontés depuis la fondation. Ils naissent de tes habitants, de tes lois et de ton histoire — aucune partie ne raconte la même.</p>
  <div class="btn-row"><button id="journalBtn">📖 Exporter le journal de règne (.md)</button></div>
  <label for="chronSearch"><b>Rechercher dans la Chronique</b></label>
  <input id="chronSearch" type="search" value="${esc(chronSearch)}" placeholder="Nom, lieu, famine, alliance…">
  <p class="muted">${items.length} événement${items.length > 1 ? 's' : ''} affiché${items.length > 1 ? 's' : ''}${items.length > 220 ? ' (220 plus récents)' : ''}.</p>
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

function exportJournal() {
  const lines = [`# Journal de règne — ${colonyName}`, '',
    `${sim.tier.name} · an ${sim.year()} · ${fmtC(sim.countryPop())} habitants · difficulté ${DIFFICULTIES[sim.difficulty]?.name || sim.difficulty}`,
    `Naissances ${fmtC(sim.stats.naissances)} · morts ${fmtC(sim.stats.morts)} · migrants ${fmtC(sim.stats.migrants)} · révoltes ${sim.stats.revoltes}`, ''];
  let lastYear = null;
  for (const e of [...(sim.chronicle || [])].reverse()) {
    if (e.year !== lastYear) { lines.push(`## An ${e.year}`, ''); lastYear = e.year; }
    lines.push(`### ${e.major ? '★ ' : ''}${e.title}`, `*${e.season}, an ${e.year}${e.place ? ' · ' + e.place : ''}*`, '', e.text, '');
  }
  const blob = new Blob([lines.join('\n')], { type: 'text/markdown' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `genese-journal-${colonyName.toLowerCase().replace(/[^a-z0-9]+/gi, '-')}.md`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  toast('📖 Journal de règne exporté');
}
function bindChronicle() {
  document.querySelectorAll('[data-chron]').forEach(b => b.onclick = () => { chronFilter = b.dataset.chron; renderPanel(); });
  const search = $('#chronSearch');
  if (search) search.oninput = () => { chronSearch = search.value; renderPanel(true); };
}

// ---------- modales accessibles : focus, piège, Échap ----------
let lastFocusedBeforeModal = null;
function openModal(box) {
  if (!box.hidden) return;
  lastFocusedBeforeModal = document.activeElement;
  box.hidden = false;
  document.querySelector('main')?.setAttribute('inert', '');
  document.querySelector('#topbar')?.setAttribute('inert', '');
  const first = box.querySelector('button,input,select,textarea,[tabindex]');
  setTimeout(() => first?.focus(), 30);
}
function closeModal(box) {
  box.hidden = true;
  document.querySelector('main')?.removeAttribute('inert');
  document.querySelector('#topbar')?.removeAttribute('inert');
  if (lastFocusedBeforeModal?.focus) lastFocusedBeforeModal.focus({ preventScroll: true });
}
document.addEventListener('keydown', e => {
  const open = ['#dilemma', '#tradition', '#victory', '#intro']
    .map(sel => $(sel)).find(el => el && !el.hidden);
  if (e.key === 'Escape') {
    if (placing) { placing = null; placingCandidate = null; $('#placing').hidden = true; $('#mapwrap').classList.remove('placing'); toast('Placement annulé'); return; }
    if (!$('#inspector').hidden) { $('#inspector').hidden = true; return; }
    if (open?.id === 'victory') closeModal(open);
    else if (open) toast('Ce choix attend ta décision : le temps est suspendu.');
    else if (isMobileUI() && sheetState() !== 'closed') setSheet('closed');
    return;
  }
  if (e.key !== 'Tab' || !open) return;
  const focusables = [...open.querySelectorAll('button,input,select,textarea,[tabindex]')]
    .filter(el => !el.disabled && el.offsetParent !== null);
  if (!focusables.length) return;
  const first = focusables[0], last = focusables[focusables.length - 1];
  if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
  else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
});

// ---------- dilemmes et traditions : le temps se suspend ----------
function checkDilemma() {
  const pending = sim.pendingEvent;
  const box = $('#dilemma');
  if (!pending) { if (!box.hidden) closeModal(box); shownDilemmaId = null; return; }
  if (shownDilemmaId === pending.id && !box.hidden) return;
  shownDilemmaId = pending.id; sfx.dilemma();
  $('#dilemmaTitle').textContent = pending.title;
  $('#dilemmaText').textContent = pending.text;
  $('#dilemmaChoices').innerHTML = pending.choices.map(c =>
    `<button class="choice" data-choice="${c.id}"><b>${esc(c.label)}</b><span>${esc(c.hint || '')}</span></button>`).join('');
  openModal(box);
  document.querySelectorAll('[data-choice]').forEach(b => b.onclick = () => {
    sim.resolveEvent(b.dataset.choice);
    closeModal(box); shownDilemmaId = null;
    const last = sim.chronicle[0];
    if (last) toast(`⚖️ ${last.title}`);
    renderHUD(); renderPanel(true); save();
  });
}
function checkTradition() {
  const pending = sim.pendingTradition;
  const box = $('#tradition');
  if (!pending) { if (!box.hidden) closeModal(box); shownTraditionDay = null; return; }
  if (shownTraditionDay === pending.day && !box.hidden) return;
  shownTraditionDay = pending.day;
  $('#traditionTitle').textContent = `Devenir ${pending.tier.toLowerCase()} : que transmettre ?`;
  $('#traditionChoices').innerHTML = pending.choices.map(c =>
    `<button class="choice" data-tradition="${c.id}"><b>${c.icon} ${esc(c.name)}</b><span>${esc(c.desc)}</span></button>`).join('');
  openModal(box);
  sfx.faith();
  document.querySelectorAll('[data-tradition]').forEach(b => b.onclick = () => {
    sim.chooseTradition(b.dataset.tradition);
    closeModal(box); shownTraditionDay = null;
    toast('🌿 Tradition adoptée');
    renderHUD(); renderPanel(true); save();
  });
}

// ---------- sauvegarde et reprise instantanée ----------
// Double emplacement tournant + somme de contrôle (point 1) : une partie
// de 100 h ne dépend plus d'une seule écriture silencieuse.
const SAVE_KEY = 'genese_save_v1';
const SAVE_KEYS = [SAVE_KEY, 'genese_save_v1_b'];
const SAVE_BACKUP_KEY = 'genese_save_backup_before_import';
let saveSlot = 0, lastSaveErrorAt = 0;
function checksum(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(16);
}
function packSave(extra = {}) {
  const payload = {
    colonyName,
    sim: sim.serialize(),
    history: history.slice(-240),
    objectivesDone,
    savedAt: Date.now(),
    session: {
      day: sim.day, pop: sim.pop, countryPop: sim.countryPop(), tier: sim.tier.name,
      chronicle: sim.chronicle?.length || 0,
      sites: sim.activeSites(), projects: (sim.projects || []).length,
      alerts: sim.alerts().slice(0, 3).map(a => a.text),
      objective: currentObjective()?.title || null,
    },
    ...extra,
  };
  payload.checksum = checksum(payload.sim + '|' + payload.colonyName + '|' + payload.savedAt);
  return JSON.stringify(payload);
}
function unpackSave(raw) {
  const d = JSON.parse(raw);
  if (!d || typeof d.sim !== 'string') throw new Error('format');
  if (d.checksum && d.checksum !== checksum(d.sim + '|' + d.colonyName + '|' + d.savedAt)) {
    throw new Error('checksum');
  }
  return d;
}
function readSaveCandidates() {
  const out = [];
  for (const key of SAVE_KEYS) {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) continue;
      const d = unpackSave(raw);
      out.push({ key, raw, data: d, savedAt: d.savedAt || 0 });
    } catch {}
  }
  return out.sort((a, b) => b.savedAt - a.savedAt);
}
function save(showError = false) {
  try {
    const raw = packSave();
    saveSlot = (saveSlot + 1) % SAVE_KEYS.length;
    localStorage.setItem(SAVE_KEYS[saveSlot], raw);
    // Compatibilité descendante : l'ancien emplacement reste lisible.
    localStorage.setItem(SAVE_KEY, raw);
    return true;
  } catch (err) {
    const now = Date.now();
    if (showError || now - lastSaveErrorAt > 60000) {
      lastSaveErrorAt = now;
      toast('⚠️ Sauvegarde impossible : stockage plein ou bloqué. Exporte ta partie depuis Vue.', 2);
    }
    return false;
  }
}
function applyLoadedSave(d) {
  const previousSession = d.session || null;
  colonyName = d.colonyName || colonyName;
  sim = Sim.deserialize(d.sim);
  history = d.history || [];
  objectivesDone = d.objectivesDone || [];
  selectedPersonId = null;
  peoplePage = 0;
  if (previousSession) {
    const alerts = sim.alerts().slice(0, 2).map(a => a.text).join(' ');
    sessionSummary = {
      title: `${colonyName} · an ${sim.year()} · ${sim.tier.name} · ${fmtC(sim.countryPop())} habitants`,
      text: `Objectif : ${currentObjective()?.title || 'faire rayonner la planète'}. ` +
        `Chantiers actifs : ${sim.activeSites()}/${sim.maxSites()} · projets en file : ${(sim.projects || []).length}. ` +
        `Prévision : ${sim.seasonalForecast().advice} ${alerts || 'Aucune alerte critique.'}`,
    };
  }
}
function load() {
  for (const candidate of readSaveCandidates()) {
    try {
      applyLoadedSave(candidate.data);
      return true;
    } catch {}
  }
  return false;
}
function saveSummary() {
  const candidate = readSaveCandidates()[0];
  if (!candidate) return null;
  try {
    const d = candidate.data;
    const s = JSON.parse(d.sim);
    const pop = (s.agents?.length || 0) + Math.round(s.aggregatePop || 0)
      + (s.settlements || []).reduce((sum, x) => sum + (x.pop || 0), 0);
    const objective = d.session?.objective || null;
    return { name: d.colonyName || 'Aube-Nouvelle', year: Math.floor((s.day || 0) / 360) + 1,
      pop, tier: TIERS[s.tierIdx || 0]?.name || 'Colonie',
      difficulty: DIFFICULTIES[s.difficulty]?.name || 'Équilibré',
      objective, savedAt: d.savedAt || null };
  } catch { return null; }
}
document.addEventListener('change', e => {
  if ((e.target.id === 'importFile' || e.target.id === 'introImportFile') && e.target.files[0]) {
    e.target.files[0].text().then(raw => {
      try {
        const d = unpackSave(raw);
        const current = saveSummary();
        const importedName = d.colonyName || 'partie importée';
        if (current && !confirm(
          `Importer « ${importedName} » remplacera la partie actuelle « ${current.name} » ` +
          `(an ${current.year}, ${fmtC(current.pop)} habitants). Une copie de secours sera conservée. Continuer ?`)) {
          toast('Import annulé');
          return;
        }
        const existing = readSaveCandidates()[0]?.raw;
        if (existing) localStorage.setItem(SAVE_BACKUP_KEY, existing);
        applyLoadedSave(d);
        save(true); renderHUD(); renderPanel();
        if (!started) begin(`📂 Partie importée — reprise de ${colonyName}, an ${sim.year()}.`);
        else toast('📂 Partie importée (copie de secours conservée)');
      } catch { toast('Fichier de sauvegarde illisible ou somme de contrôle invalide'); sfx.error(); }
    });
  }
});
document.addEventListener('click', e => {
  if (e.target.dataset?.difficulty) {
    sim.setDifficulty(e.target.dataset.difficulty);
    toast(`Difficulté : ${DIFFICULTIES[sim.difficulty].name}`);
    renderHUD(); renderPanel(true); save();
  }
  if (e.target.id === 'saveBtn') { if (save(true)) toast('💾 Partie sauvegardée (double emplacement)'); }
  if (e.target.id === 'copySeedBtn') copyText(currentSeedLabel(), '🌍 Graine copiée');
  if (e.target.id === 'shareSeedBtn') {
    const url = seedShareUrl();
    if (navigator.share) navigator.share({ title: 'GENÈSE — ma planète', text: `Graine ${currentSeedLabel()}`, url }).catch(() => {});
    else copyText(url, '🔗 Lien de planète copié');
  }
  if (e.target.id === 'exportBtn') {
    save(true);
    const blob = new Blob([readSaveCandidates()[0]?.raw || packSave()], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = 'genese-sauvegarde.json'; a.click();
    toast('📤 Sauvegarde exportée');
  }
  if (e.target.id === 'resetBtn') {
    const current = saveSummary();
    const label = current ? `« ${current.name} » (an ${current.year}, ${fmtC(current.pop)} habitants)` : 'la sauvegarde actuelle';
    if (confirm(`Recommencer une nouvelle civilisation ? ${label} sera effacée des deux emplacements.`)) {
      for (const key of SAVE_KEYS) localStorage.removeItem(key);
      location.reload();
    }
  }
});

// ---------- boucle ----------
let acc = 0, last = performance.now(), panelTimer = 0, lastDrawAt = 0;
function loop(t) {
  requestAnimationFrame(loop);
  const dt = Math.min(100, t - last); last = t;
  // Inertie pan : glissement puis freinage exponentiel (navigation fluide).
  if (!gestureActive && (camVel.x || camVel.y) && !isGlobeLevel()) {
    cam.x += camVel.x * dt; cam.y += camVel.y * dt;
    const beforeX = cam.x, beforeY = cam.y;
    clampCam();
    if (cam.x !== beforeX) camVel.x = 0;
    if (cam.y !== beforeY) camVel.y = 0;
    const decay = Math.exp(-dt / 240);
    camVel.x *= decay; camVel.y *= decay;
    if (Math.hypot(camVel.x, camVel.y) < 0.000015) camVel = { x: 0, y: 0 };
  }
  // Zoom molette/trackpad lissé : approche exponentielle courte (~90 ms),
  // ancrée au curseur à chaque frame — fluide sans retard mou.
  if (wheelZoom && !isGlobeLevel()) {
    const anchor = screenToWorld(wheelZoom.px, wheelZoom.py);
    const k = motionScale() ? 1 - Math.exp(-dt / 55) : 1;
    cam.zoom *= Math.exp(Math.log(wheelZoom.zoom / cam.zoom) * k);
    clampCam();
    const nowW = screenToWorld(wheelZoom.px, wheelZoom.py);
    cam.x += anchor.x - nowW.x; cam.y += anchor.y - nowW.y;
    clampCam();
    if (unit() < 105) { enterGlobeContinuous(); wheelZoom = null; }
    else if (Math.abs(Math.log(wheelZoom.zoom / cam.zoom)) < 0.002) {
      cam.zoom = wheelZoom.zoom; clampCam(); wheelZoom = null;
    }
  }
  // Tween caméra (point 28), indépendant du temps de simulation.
  if (camTween) {
    const f = Math.min(1, (t - camTween.start) / camTween.dur);
    const ease = 1 - Math.pow(1 - f, 3);
    cam.x = camTween.from.x + (camTween.to.x - camTween.from.x) * ease;
    cam.y = camTween.from.y + (camTween.to.y - camTween.from.y) * ease;
    cam.zoom = camTween.from.zoom + (camTween.to.zoom - camTween.from.zoom) * ease;
    clampCam();
    if (f >= 1) camTween = null;
  }
  checkDilemma();
  checkTradition();
  if (sim.victory && !victoryShown && started) {
    victoryShown = true;
    $('#victoryText').textContent = `${colonyName} compte ${fmtC(sim.countryPop())} habitants en l’an ${sim.year()}. ${sim.chronicle.length} événements racontés, ${fmtC(sim.stats.naissances)} naissances, ${sim.stats.revoltes} révoltes, une civilisation.`;
    openModal($('#victory'));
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
      simPhase = (simPhase + 1 / 12) % 1; // un cycle jour/nuit ≈ 12 jours de jeu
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
  }
  if (started) {
    panelTimer += dt;
    if (panelTimer > 1100 && !gestureActive) {
      panelTimer = 0;
      checkObjectives(); if (speed > 0) checkHints(); renderHUD();
      const active = document.activeElement;
      const editing = active && $('#tabContent').contains(active)
        && ['INPUT', 'SELECT', 'TEXTAREA'].includes(active.tagName);
      const modalOpen = ['#dilemma', '#tradition', '#victory', '#intro']
        .some(sel => !$(sel).hidden);
      const sheetClosed = isMobileUI() && sheetState() === 'closed';
      if (!editing && !modalOpen && !sheetClosed) renderPanel(true);
    }
  }
  if (isGlobeLevel()) {
    if (globe.intro < 1) globe.intro = Math.min(1, globe.intro + dt / 650);
    if (motionScale() && activePointers.size === 0
        && (Math.abs(globe.vRot) > 0.0004 || Math.abs(globe.vTilt) > 0.0004)) {
      globe.rot += globe.vRot;
      globe.tilt = Math.max(-1.15, Math.min(1.15, globe.tilt + globe.vTilt));
      globe.vRot *= 0.94; globe.vTilt *= 0.94;
    }
  }
  // Budget frame (point 6) : intro/pause/feuille pleine = plafond doux.
  const idle = !started || speed === 0 || (isMobileUI() && sheetState() === 'full');
  const minFrameMs = idle && !camTween && activePointers.size === 0 ? 66 : 0;
  if (!minFrameMs || t - lastDrawAt >= minFrameMs) {
    lastDrawAt = t;
    drawMap(t);
  }
}


// ---------- PWA installable : aide, invite native, service worker ----------
let deferredInstallPrompt = null;
const isStandaloneApp = () =>
  window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const isIOSDevice = () => /iPad|iPhone|iPod/.test(navigator.userAgent)
  || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const installDismissed = () => localStorage.getItem('genese_install_dismissed') === '1';
function installStepsHTML() {
  if (isIOSDevice()) {
    return `<ol><li>Ouvre GENÈSE dans <b>Safari</b>.</li>
      <li>Touche <b>Partager</b> (le carré avec une flèche vers le haut).</li>
      <li>Choisis <b>« Sur l’écran d’accueil »</b>, puis <b>Ajouter</b>.</li></ol>
      <p class="muted">L’icône GENÈSE vivra avec tes autres apps : plein écran, hors ligne, reprise instantanée.</p>`;
  }
  return `<p class="muted">Installe GENÈSE comme une app : plein écran, hors ligne, reprise instantanée, icône sur ton écran d’accueil.</p>`;
}
function installCard() {
  if (isStandaloneApp()) {
    return `<h3>📱 App installée</h3><p class="muted">Tu joues dans l’app GENÈSE, plein écran et hors ligne. Ta sauvegarde vit ici ; exporte-la avant de changer d’appareil.</p>`;
  }
  return `<h3>📱 Installer GENÈSE comme app</h3>${installStepsHTML()}
    <div class="btn-row"><button id="installBtn">📱 Installer l’app</button></div>`;
}
function paintInstallHelp() {
  const el = $('#installHelp');
  if (!el) return;
  if (isStandaloneApp() || installDismissed()) { el.hidden = true; return; }
  el.hidden = false;
  el.innerHTML = `<b>📱 GENÈSE comme vraie app</b>${installStepsHTML()}
    <div class="btn-row"><button id="installBtnIntro">Installer l’app</button>
    <button id="installDismiss">Plus tard</button></div>`;
  const dismiss = $('#installDismiss');
  if (dismiss) dismiss.onclick = () => {
    localStorage.setItem('genese_install_dismissed', '1');
    el.hidden = true;
  };
  const btn = $('#installBtnIntro');
  if (btn) btn.onclick = () => promptInstall();
}
async function promptInstall() {
  if (deferredInstallPrompt) {
    deferredInstallPrompt.prompt();
    const choice = await deferredInstallPrompt.userChoice.catch(() => null);
    deferredInstallPrompt = null;
    if (choice?.outcome === 'accepted') toast('📱 GENÈSE s’installe sur ton écran d’accueil');
    paintInstallHelp();
    return;
  }
  // iOS n'expose pas d'invite native : les étapes sont déjà affichées.
  toast(isIOSDevice()
    ? '📱 Safari → Partager → « Sur l’écran d’accueil » → Ajouter'
    : '📱 Menu du navigateur → Installer l’application / Ajouter à l’écran d’accueil', 1);
  const el = $('#installHelp');
  if (el && !started) { localStorage.removeItem('genese_install_dismissed'); paintInstallHelp(); el.scrollIntoView({ behavior: 'smooth', block: 'center' }); }
}
window.addEventListener('beforeinstallprompt', e => {
  e.preventDefault();
  deferredInstallPrompt = e;
  paintInstallHelp();
});
window.addEventListener('appinstalled', () => {
  deferredInstallPrompt = null;
  paintInstallHelp();
  toast('📱 GENÈSE est installée. Bonne fondation, bâtisseur.');
});
document.addEventListener('click', e => {
  if (e.target.id === 'installBtn') promptInstall();
});
function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) return;
  if (location.protocol !== 'https:' && location.hostname !== 'localhost') return;
  navigator.serviceWorker.register('sw.js').then(reg => {
    const showUpdate = () => {
      const banner = $('#pwaUpdate');
      if (banner) banner.hidden = false;
    };
    if (reg.waiting && navigator.serviceWorker.controller) showUpdate();
    reg.addEventListener('updatefound', () => {
      const worker = reg.installing;
      if (!worker) return;
      worker.addEventListener('statechange', () => {
        if (worker.state === 'installed' && navigator.serviceWorker.controller) showUpdate();
      });
    });
    const btn = $('#pwaUpdateBtn');
    if (btn) btn.onclick = () => {
      save(true);
      if (reg.waiting) reg.waiting.postMessage('SKIP_WAITING');
      else location.reload();
    };
    const later = $('#pwaUpdateLater');
    if (later) later.onclick = () => { $('#pwaUpdate').hidden = true; };
  }).catch(() => { /* hors ligne indisponible : le jeu reste jouable en ligne */ });
  const hadController = !!navigator.serviceWorker.controller;
  let reloading = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController || reloading) return; // première installation : pas de rechargement
    reloading = true;
    location.reload();
  });
}

// ---------- graine de planète : choix, aperçu, partage ----------
function randomSeedLabel() {
  const roots = ['Aube', 'Kali', 'Brume', 'Vent', 'Lune', 'Rive', 'Cendre', 'Émeraude', 'Sable', 'Forêt'];
  return roots[Math.floor(Math.random() * roots.length)] + '-' + (100 + Math.floor(Math.random() * 9900));
}
function paintSeedPreview() {
  const input = $('#seedInput'), summaryEl = $('#seedSummary'), cv = $('#seedPreview');
  if (!input || !summaryEl || !cv) return;
  const fromUrl = normalizeSeedInput(new URLSearchParams(location.search).get('graine'));
  if (fromUrl && !input.value) input.value = fromUrl;
  const draw = () => {
    const seed = normalizeSeedInput(input.value) || 'planète aléatoire à la fondation';
    const sum = planetSummary(normalizeSeedInput(input.value) || 0);
    summaryEl.innerHTML = normalizeSeedInput(input.value)
      ? `<b>${esc(seed)}</b> · ${sum.continents} continents, ${sum.isles} îlots, ${sum.cities} civilisations lointaines` +
        (sum.rare.length ? `<br>Terres rares : ${sum.rare.map(r => `${r.icon} ${esc(r.biome)} (${esc(r.continent)})`).join(' · ')}`
          : '<br>Aucun biome rare sur cette planète : un monde classique, à toi de le rendre légendaire.')
      : 'Vide = une planète aléatoire sera tirée à la fondation, puis affichée et partageable dans Vue et Monde. Écris un mot ou un nombre pour rejouer exactement la même planète.';
    const tex = createPlanetTexture(normalizeSeedInput(input.value) || 0, 'Été', 360, 180);
    const off = document.createElement('canvas'); off.width = 360; off.height = 180;
    off.getContext('2d').putImageData(new ImageData(tex.data, 360, 180), 0, 0);
    const g = cv.getContext('2d');
    g.clearRect(0, 0, cv.width, cv.height);
    g.drawImage(off, 0, -30, cv.width, cv.height + 60);
  };
  input.addEventListener('input', draw);
  const btn = $('#randomSeedBtn');
  if (btn) btn.onclick = () => { input.value = randomSeedLabel(); draw(); sfx.click(); };
  draw();
}

// ---------- démarrage : difficulté, reprise instantanée ----------
function paintDifficulty() {
  $('#difficultyGrid').innerHTML = Object.entries(DIFFICULTIES).map(([id, d]) =>
    `<button data-intro-difficulty="${id}" class="difficulty-card ${selectedDifficulty === id ? 'on' : ''}"
      aria-pressed="${selectedDifficulty === id}"><b>${id === 'paisible' ? '🌿' : id === 'equilibre' ? '⚖️' : '🔥'} ${d.name}</b>
      <span>${esc(d.desc)}</span></button>`).join('');
  document.querySelectorAll('[data-intro-difficulty]').forEach(b => b.onclick = () => {
    selectedDifficulty = b.dataset.introDifficulty;
    paintDifficulty();
    sfx.click();
  });
}
const summary = saveSummary();
$('#intro').hidden = false;
$('#continueBtn').hidden = !summary;
$('#newGameLabel').hidden = !summary;
if (summary) {
  $('#continueBtn').textContent = `▶ Continuer ${summary.name} — an ${summary.year}, ${fmtC(summary.pop)} hab.`;
  const el = $('#saveSummary');
  el.hidden = false;
  el.textContent = `${summary.tier} · difficulté ${summary.difficulty}` +
    `${summary.objective ? ` · objectif : ${summary.objective}` : ''} · reprise instantanée, exactement où tu l’avais laissée.`;
  $('#colonyName').value = summary.name;
}
paintDifficulty();
paintInstallHelp();
paintSeedPreview();
registerServiceWorker();
$('#startBtn').onclick = () => {
  const existing = saveSummary();
  if (existing && !confirm(
    `Fonder un nouveau pays effacera « ${existing.name} » ` +
    `(an ${existing.year}, ${fmtC(existing.pop)} habitants, ${existing.tier}). Continuer ?`)) {
    toast('Nouvelle partie annulée : ta civilisation t’attend.');
    return;
  }
  colonyName = $('#colonyName').value.trim() || 'Aube-Nouvelle';
  for (const key of SAVE_KEYS) localStorage.removeItem(key);
  const chosenSeed = normalizeSeedInput($('#seedInput')?.value);
  sim = new Sim(chosenSeed || randomSeedLabel());
  focus = { kind: 'capital', name: null, lat: CAPITAL_LAT, lon: CAPITAL_LON, continentId: 0 };
  sim.setDifficulty(selectedDifficulty);
  sim.foundCountry(colonyName);
  history = []; objectivesDone = []; selectedPersonId = null; sessionSummary = null;
  simPhase = 0.32;
  begin(`👑 ${colonyName} est fondé : 10 000 habitants, capitale et trois bourgs (${DIFFICULTIES[selectedDifficulty].name}). Gouverne par budgets, projets et mandats.`);
};
$('#continueBtn').onclick = () => {
  if (load()) begin(`▶ Reprise de ${colonyName} — an ${sim.year()}, ${fmtC(sim.countryPop())} habitants.`);
  else { toast('Sauvegarde illisible'); sfx.error(); }
};
function begin(msg) {
  started = true;
  closeModal($('#intro'));
  resize(); homeCam(); renderHUD(); renderPanel();
  toast(msg);
  save();
  // pré-générer le continent en arrière-plan : premier dézoom sans à-coup
  setTimeout(() => { try {
    terrainCanvas(sim.season()); regionTerrainCanvas(sim.season(), true); planetTexture(sim.season());
    const seasons = ['Printemps', 'Été', 'Automne', 'Hiver'];
    const next = seasons[(seasons.indexOf(sim.season()) + 1) % 4];
    setTimeout(() => { try { terrainCanvas(next); planetTexture(next); } catch {} }, 1200);
  } catch {} }, 900);
  if (isMobileUI()) setSheet('half');
}
$('#victoryContinue').onclick = () => closeModal($('#victory'));
// crochets de test/captures (lecture seule de l'état, vues)
window.__geneseUI = {
  setScale: setScaleView,
  setTab: (t, sub) => { tab = t; if (sub) subTab[t] = sub; renderPanel(); },
  scale: () => scaleLevel().id,
  globe: () => ({ ...globe }),
  setGlobe: g => Object.assign(globe, g),
  sheet: () => sheetState(),
  setSheet,
  setPhase: v => { simPhase = v; },
  render: () => { renderHUD(); renderPanel(true); },
  phase: () => simPhase,
  toast,
  sim: () => sim,
};
bindSound();
let speedBeforeHidden = null;
document.addEventListener('visibilitychange', () => {
  if (document.hidden && started && speed > 0) { speedBeforeHidden = speed; speed = 0; paintSpeed(); save(); }
  else if (!document.hidden && speedBeforeHidden !== null) { speed = speedBeforeHidden; speedBeforeHidden = null; paintSpeed(); }
});
resize(); homeCam(); renderHUD(); renderPanel();
requestAnimationFrame(loop);
