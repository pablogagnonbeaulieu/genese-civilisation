// GENÈSE — modèle de monde planétaire (chantier « planète jouable »,
// retour Pablo 2026-12-31 : « je veux vraiment avoir une planète entière
// jouable, pas l'impression d'avoir une planète mais finalement seulement
// un petit village »).
//
// Module PUR : aucun DOM, aucune dépendance, déterministe par graine,
// testable sous Node. C'est LA source de vérité géographique du jeu :
// la texture de la sphère (planet.js), le terrain au sol de chaque
// région visitée, les villes voisines de tous les continents et la
// colonisation outre-mer lisent tous le même champ d'élévation.
//
// Conventions :
// - lat/lon en radians, lat ∈ [-π/2, π/2] (nord positif), lon ∈ [-π, π].
// - La capitale historique est à lat 0,42 / lon −0,6 ; sa carte locale
//   0..2 × 0..2 (sim.js) se projette autour de ce point.
// - Une « région » est une carte locale 0..2 × 0..2 centrée sur un
//   point lat/lon quelconque : 1 unité locale = 0,42 rad de latitude
//   et 0,55 rad de longitude. Le terrain d'une région est échantillonné
//   dans le champ planétaire : il se continue au-delà des bords, sans
//   rectangle, dans toutes les directions et sur tous les continents.

export const CAPITAL_LAT = 0.42;
export const CAPITAL_LON = -0.6;
export const SEA_LEVEL = 0.36;
const TAU = Math.PI * 2;
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const lerp = (a, b, t) => a + (b - a) * t;
export const wrapLon = lon => (lon >= -Math.PI && lon < Math.PI)
  ? lon : ((lon + Math.PI) % TAU + TAU) % TAU - Math.PI;

// ------------------------------------------------- hasard déterministe
export function hashSeed(seed) {
  if (typeof seed === 'string') {
    let h = 2166136261;
    for (let i = 0; i < seed.length; i++) {
      h ^= seed.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }
  let h = (seed | 0) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 2246822519);
  h = Math.imul(h ^ (h >>> 13), 3266489917);
  return (h ^ (h >>> 16)) >>> 0;
}
export function makeRng(seedInt) {
  let a = seedInt >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
// Bruit de valeur périodique en u (longitude) : aucune couture au méridien.
function latticeHash(ix, iy, salt, seedInt) {
  let h = seedInt ^ Math.imul(ix, 374761393) ^ Math.imul(iy, 668265263) ^ Math.imul(salt, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
function valueNoise(u, v, period, salt, seedInt) {
  const gx = u * period, gy = v * period;
  const ix = Math.floor(gx), iy = Math.floor(gy);
  const fx = gx - ix, fy = gy - iy;
  const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
  const x0 = ((ix % period) + period) % period;
  const x1 = (x0 + 1) % period;
  const a = latticeHash(x0, iy, salt, seedInt);
  const b = latticeHash(x1, iy, salt, seedInt);
  const c = latticeHash(x0, iy + 1, salt, seedInt);
  const d = latticeHash(x1, iy + 1, salt, seedInt);
  return lerp(lerp(a, b, sx), lerp(c, d, sx), sy);
}
export function fbm(u, v, basePeriod, octaves, salt, seedInt) {
  let sum = 0, amp = 0.5, norm = 0, period = basePeriod;
  for (let o = 0; o < octaves; o++) {
    sum += amp * valueNoise(u, v, period, salt + o * 101, seedInt);
    norm += amp;
    amp *= 0.5;
    period *= 2;
  }
  return sum / norm;
}

// ------------------------------------------------------------ géométrie
export function angularDistance(a, b) {
  return Math.acos(clamp(
    Math.sin(a.lat) * Math.sin(b.lat) +
    Math.cos(a.lat) * Math.cos(b.lat) * Math.cos(a.lon - b.lon), -1, 1));
}
export const distanceKm = (a, b) => Math.round(angularDistance(a, b) * 6371);

// Carte locale 0..2 × 0..2 centrée sur `center` {lat, lon} → lat/lon.
export function localToLatLon(center, x, y) {
  return {
    lat: clamp(center.lat - (y - 1) * 0.42, -1.45, 1.45),
    lon: wrapLon(center.lon + (x - 1) * 0.55),
  };
}
export function latLonToLocal(center, lat, lon) {
  return {
    x: 1 + wrapLon(lon - center.lon) / 0.55,
    y: 1 - (lat - center.lat) / 0.42,
  };
}
export const CAPITAL_CENTER = { lat: CAPITAL_LAT, lon: CAPITAL_LON };
export function worldToLatLon(x, y) { return localToLatLon(CAPITAL_CENTER, x, y); }
export function latLonToWorld(lat, lon) { return latLonToLocal(CAPITAL_CENTER, lat, lon); }

// ------------------------------------------------------------- continents
const CONTINENT_NAMES = [
  'Aurelune', 'Ventara', 'Sombrelune', 'Kharéos', 'Brumeval', 'Solméra',
  'Thalorine', 'Émeraude', 'Noctavia', 'Caldéra', 'Virelune', 'Ostara',
];
const CITY_ROOTS = [
  'Port', 'Val', 'Roc', 'Bel', 'Mont', 'Sable', 'Brume', 'Clair', 'Haute',
  'Froid', 'Sombre', 'Aube', 'Vent', 'Lune', 'Pierre', 'Rive',
];
const CITY_SUFFIX = [
  'aurel', 'brume', 'claire', 'fendu', 'val', 'rive', 'mont', 'lune',
  'saules', 'cendre', 'aurore', 'vent', 'marée', 'forêt', 'source', 'étoile',
];

// ------------------------------------------------------- biomes rares
// Couche de rareté procédurale (demande Pablo 2026-12-31) : un continent
// non-capitale peut porter un trait rare, visible sur la sphère et au sol,
// avec de vrais effets quand on y fonde une colonie ou qu'on y commerce.
// La capitale reste toujours accueillante. L'affectation utilise un RNG
// séparé : la géographie des parties existantes ne bouge pas.
export const RARE_BIOMES = {
  volcanique: { name: 'Terres de cendre fertile', icon: '🌋', weight: 7, terrain: 'volcan',
    desc: 'Cendres riches et sources chaudes : récoltes et pierre abondantes, mais la montagne gronde parfois.',
    effects: { growth: 1.16, food: 1.24, wood: 0.92, stone: 1.38, pieces: 1.06, savoir: 1.04, trade: 1.05 },
    risk: 'éruption', color: [92, 62, 54] },
  archipel: { name: 'Archipel des marées', icon: '🏝️', weight: 8, terrain: 'atoll',
    desc: 'Lagons, poissons et vents porteurs : le commerce y fleurit, les tempêtes aussi.',
    effects: { growth: 1.1, food: 1.18, wood: 0.9, stone: 0.82, pieces: 1.22, savoir: 1, trade: 1.5 },
    risk: 'tempête', color: [84, 168, 158] },
  oasis: { name: 'Désert des oasis d’or', icon: '🏜️', weight: 7, terrain: 'oasis',
    desc: 'Sable, sel et pierres précieuses autour d’oasis disputées : pauvre en grain, riche en trésor.',
    effects: { growth: 0.94, food: 0.82, wood: 0.62, stone: 1.18, pieces: 1.45, savoir: 1.12, trade: 1.34 },
    risk: 'sécheresse', color: [222, 184, 104] },
  toundraMinerale: { name: 'Toundra des filons', icon: '⛏️', weight: 7, terrain: 'filon',
    desc: 'Mousses froides sur des filons de métal : croissance lente, pierre et pièces remarquables.',
    effects: { growth: 0.9, food: 0.86, wood: 0.88, stone: 1.55, pieces: 1.3, savoir: 1.05, trade: 1.12 },
    risk: 'hiver rude', color: [128, 150, 138] },
  jungle: { name: 'Jungle des remèdes', icon: '🌿', weight: 7, terrain: 'jungle',
    desc: 'Bois précieux, plantes médicinales et savoir des guérisseurs, au prix des fièvres.',
    effects: { growth: 1.05, food: 1.12, wood: 1.45, stone: 0.82, pieces: 1.14, savoir: 1.28, trade: 1.18 },
    risk: 'fièvre', color: [34, 112, 62] },
  anneau: { name: 'Anneau de la mer intérieure', icon: '🌀', weight: 4, terrain: 'lagune',
    desc: 'Un continent en couronne autour d’une mer calme : ports partout, migration facile.',
    effects: { growth: 1.18, food: 1.16, wood: 1, stone: 0.95, pieces: 1.2, savoir: 1.08, trade: 1.42 },
    risk: 'marée exceptionnelle', color: [92, 156, 132] },
  brume: { name: 'Terres de brume savante', icon: '🌫️', weight: 5, terrain: 'brume',
    desc: 'Brouillards permanents, observatoires et bibliothèques : on y voit loin en pensée, mal en mer.',
    effects: { growth: 0.98, food: 0.96, wood: 1.05, stone: 0.95, pieces: 1.02, savoir: 1.45, trade: 0.9 },
    risk: 'égarement', color: [150, 164, 150] },
  canyon: { name: 'Canyon des échos', icon: '🪨', weight: 5, terrain: 'canyon',
    desc: 'Falaises rouges et passages défendables : pierre superbe, expansion plus lente.',
    effects: { growth: 0.96, food: 0.94, wood: 0.8, stone: 1.5, pieces: 1.12, savoir: 1.02, trade: 0.96 },
    risk: 'éboulement', color: [178, 104, 66] },
  foretGeante: { name: 'Forêt des géants', icon: '🌲', weight: 5, terrain: 'foret-geante',
    desc: 'Arbres cathédrales et clairières sacrées : bois immense, moral haut, chantiers patients.',
    effects: { growth: 1.08, food: 1.06, wood: 1.6, stone: 0.86, pieces: 1.08, savoir: 1.1, trade: 1.05 },
    risk: 'incendie', color: [42, 96, 54] },
  steppeVents: { name: 'Steppe des vents', icon: '🌾', weight: 6, terrain: 'steppe',
    desc: 'Herbes hautes et chevaux sauvages : grain et migration, mais le ciel décide vite.',
    effects: { growth: 1.2, food: 1.3, wood: 0.72, stone: 0.9, pieces: 1.05, savoir: 0.98, trade: 1.16 },
    risk: 'vent sec', color: [168, 164, 92] },
};
export const RARE_BIOME_CHANCE = 0.24; // par continent non-capitale
export function rareBiomeOf(continent) {
  return continent?.rareBiome ? RARE_BIOMES[continent.rareBiome] || null : null;
}
export function biomeEffects(continentOrId, planet = null) {
  const id = typeof continentOrId === 'string' ? continentOrId
    : continentOrId?.rareBiome || planet?.continents?.[continentOrId?.continentId]?.rareBiome;
  return RARE_BIOMES[id]?.effects || { growth: 1, food: 1, wood: 1, stone: 1, pieces: 1, savoir: 1, trade: 1 };
}
function assignRareBiomes(continents, seedInt) {
  const rng = makeRng(seedInt ^ 0xB10E5);
  const entries = Object.entries(RARE_BIOMES);
  const totalWeight = entries.reduce((s, [, b]) => s + b.weight, 0);
  for (const c of continents) {
    c.rareBiome = null;
    if (c.capital) continue;
    if (rng() >= RARE_BIOME_CHANCE) continue;
    let roll = rng() * totalWeight;
    for (const [id, biome] of entries) {
      roll -= biome.weight;
      if (roll <= 0) { c.rareBiome = id; break; }
    }
    if (!c.rareBiome) c.rareBiome = entries.at(-1)[0];
  }
}
// Résumé partageable d'une graine, sans lancer la partie (aperçu intro).
export function planetSummary(seed) {
  const planet = planetFor(seed);
  const cities = generateWorldCities(seed, planet);
  const rare = planet.continents.filter(c => c.rareBiome)
    .map(c => ({ continent: c.name, biome: RARE_BIOMES[c.rareBiome].name, icon: RARE_BIOMES[c.rareBiome].icon }));
  return {
    seed: String(seed),
    continents: planet.continents.filter(c => !c.isle).length,
    isles: planet.continents.filter(c => c.isle).length,
    cities: cities.length,
    rare,
    biomes: [...new Set(planet.continents.map(c => c.biome))],
  };
}
// Normalise une graine saisie/partagée : texte libre conservé tel quel
// (Kali-42), vide = null (aléatoire), longueur bornée, caractères de
// contrôle retirés. Un lien ?graine=... redonne exactement ce texte.
export function normalizeSeedInput(raw) {
  if (raw === null || raw === undefined) return null;
  const clean = String(raw).replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 48);
  return clean || null;
}

function biomeOf(lat, moisture) {
  const a = Math.abs(lat);
  if (a > 1.02) return 'polaire';
  if (a > 0.78) return 'boréal';
  if (a < 0.34 && moisture < 0.42) return 'désertique';
  if (a < 0.34) return 'tropical';
  return moisture > 0.55 ? 'tempéré humide' : 'tempéré';
}

// Génère la planète d'une graine : continent de la capitale + 3 à 5
// autres continents + îlots, chacun une grappe de blobs (côtes moins
// rondes). Même génération que l'ancienne texture décorative, mais
// structurée et nommée : chaque continent est un lieu du monde simulé.
export function generatePlanet(seed) {
  const seedInt = hashSeed(seed);
  const rng = makeRng(seedInt);
  const groups = [{ lat: CAPITAL_LAT, lon: CAPITAL_LON, r: 0.82, amp: 1.0, capital: true }];
  const nCont = 3 + Math.floor(rng() * 3); // 3..5 autres continents
  let guard = 0;
  while (groups.length < 1 + nCont && guard++ < 200) {
    const cand = {
      lat: -0.95 + rng() * 1.95,
      lon: -Math.PI + rng() * TAU,
      r: 0.4 + rng() * 0.3,
      amp: 0.78 + rng() * 0.2,
    };
    if (groups.every(b => angularDistance(b, cand) > b.r + cand.r * 0.55)) groups.push(cand);
  }
  const nIsles = 4 + Math.floor(rng() * 4);
  guard = 0;
  let added = 0;
  while (added < nIsles && guard++ < 200) {
    const cand = {
      lat: -1.05 + rng() * 2.1,
      lon: -Math.PI + rng() * TAU,
      r: 0.16 + rng() * 0.16,
      amp: 0.55 + rng() * 0.2, isle: true,
    };
    if (angularDistance(groups[0], cand) > 1.15) { groups.push(cand); added++; }
  }
  // Noms déterministes, sans doublon, tirés après la géographie pour ne
  // pas perturber la séquence qui place les continents.
  const nameRng = makeRng(seedInt ^ 0x9e3779b9);
  const names = [...CONTINENT_NAMES];
  for (let i = names.length - 1; i > 0; i--) {
    const j = Math.floor(nameRng() * (i + 1));
    [names[i], names[j]] = [names[j], names[i]];
  }
  const continents = groups.map((g, i) => {
    const blobs = [g];
    const nSat = g.r > 0.35 ? 2 + Math.floor(rng() * 2) : 0;
    for (let k = 0; k < nSat; k++) {
      const ang = rng() * TAU, off = g.r * (0.3 + rng() * 0.35);
      blobs.push({
        lat: clamp(g.lat + Math.sin(ang) * off, -1.25, 1.25),
        lon: wrapLon(g.lon + Math.cos(ang) * off / Math.max(0.35, Math.cos(g.lat))),
        r: g.r * (0.4 + rng() * 0.25),
        amp: g.amp * (0.8 + rng() * 0.15),
      });
    }
    for (const b of blobs) {
      b.sinLat = Math.sin(b.lat);
      b.cosLat = Math.cos(b.lat);
      b.cosR = Math.cos(b.r);
    }
    return {
      id: i,
      name: g.capital ? null : names[i - 1], // nommé par la capitale côté UI
      lat: g.lat, lon: g.lon, r: g.r, amp: g.amp,
      capital: !!g.capital, isle: !!g.isle, blobs,
    };
  });
  assignRareBiomes(continents, seedInt);
  const planet = { seed, seedInt, continents };
  for (const c of continents) {
    const m = moistureAt(planet, c.lat, c.lon);
    c.biome = biomeOf(c.lat, m);
  }
  return planet;
}

const planetCache = new Map();
export function planetFor(seed) {
  const key = String(seed);
  if (!planetCache.has(key)) {
    planetCache.set(key, generatePlanet(seed));
    if (planetCache.size > 4) planetCache.delete(planetCache.keys().next().value);
  }
  return planetCache.get(key);
}

// ------------------------------------------------- champ d'élévation global
// Exactement le champ que la texture de la sphère a toujours dessiné :
// ce que le joueur voit sur la sphère EST le terrain où il atterrit.
export function elevationAt(planet, lat, lon) {
  const u = (wrapLon(lon) + Math.PI) / TAU;
  const v = (Math.PI / 2 - lat) / Math.PI;
  const sinLat = Math.sin(lat), cosLat = Math.cos(lat);
  let base = -1.4;
  for (const c of planet.continents) {
    for (const b of c.blobs) {
      const cosD = sinLat * b.sinLat + cosLat * b.cosLat * Math.cos(lon - b.lon);
      const e = b.amp * (cosD - b.cosR) / (1 - b.cosR);
      if (e > base) base = e;
    }
  }
  const coastNoise = fbm(u, v, 5, 4, 11, planet.seedInt);
  return base + (coastNoise - 0.5) * 0.95;
}
export function moistureAt(planet, lat, lon) {
  const u = (wrapLon(lon) + Math.PI) / TAU;
  const v = (Math.PI / 2 - lat) / Math.PI;
  return fbm(u, v, 5, 3, 29, planet.seedInt);
}
export function continentAt(planet, lat, lon) {
  let best = null, bestScore = Infinity;
  for (const c of planet.continents) {
    const d = angularDistance(c, { lat, lon });
    const score = d / c.r;
    if (score < bestScore) { bestScore = score; best = c; }
  }
  return bestScore <= 1.35 ? best : null;
}

// Terrain planétaire en un point : mêmes types que la carte locale,
// plus désert/toundra/glace pour les autres latitudes.
export function terrainAtLatLon(planet, lat, lon) {
  const elev = elevationAt(planet, lat, lon);
  const moisture = moistureAt(planet, lat, lon);
  const absLat = Math.abs(lat);
  const cont = continentAt(planet, lat, lon);
  let type;
  if (absLat > 1.18) type = 'glace';
  else if (elev < SEA_LEVEL) type = 'eau';
  else if (elev < SEA_LEVEL + 0.035) type = 'plage';
  else if (elev > SEA_LEVEL + 0.52) type = 'montagne';
  else if (elev > SEA_LEVEL + 0.34) type = 'roche';
  else if (elev > SEA_LEVEL + 0.2) type = 'colline';
  else if (absLat > 0.95) type = 'toundra';
  else if (absLat < 0.36 && moisture < 0.4) type = 'desert';
  else if (moisture > 0.56) type = 'foret';
  else type = 'plaine';
  // Trait rare du continent : zones distinctes au sol, déterministes,
  // sans changer l'élévation ni déplacer les villes existantes.
  const rare = rareBiomeOf(cont);
  if (rare && !['eau', 'glace', 'montagne', 'plage'].includes(type)) {
    const u = (wrapLon(lon) + Math.PI) / TAU;
    const v = (Math.PI / 2 - lat) / Math.PI;
    const patch = fbm(u, v, 13, 3, 131, planet.seedInt);
    if (patch > 0.46) type = rare.terrain;
  }
  return {
    type, elevation: elev, moisture,
    continentId: cont ? cont.id : -1,
    biome: biomeOf(lat, moisture),
    rareBiome: cont?.rareBiome || null,
    rareBiomeName: rare?.name || null,
  };
}

// Terrain au sol d'une région locale centrée sur `center` : champ
// planétaire + détail local déterministe (relief fin, lacs et rivières
// organiques) pour que zoomer jusqu'au sol révèle un vrai paysage,
// pas une tache floue de la texture sphère.
export function regionTerrainAt(planet, center, x, y) {
  const ll = localToLatLon(center, x, y);
  const base = terrainAtLatLon(planet, ll.lat, ll.lon);
  const salt = hashSeed(`${center.lat.toFixed(3)}:${center.lon.toFixed(3)}`);
  const detail = fbm(x * 0.9 + 10, y * 0.9 + 10, 4, 3, 61, planet.seedInt ^ salt);
  const wet = fbm(x * 0.7 + 30, y * 0.7 + 30, 3, 2, 83, planet.seedInt ^ salt);
  let { type } = base;
  const elev = base.elevation + (detail - 0.5) * 0.16;
  if (type !== 'eau' && type !== 'glace') {
    // Rivières/lacs locaux : chenaux humides en terrain bas.
    const channel = Math.abs(fbm(x * 1.35 + 50, y * 1.35 + 50, 3, 2, 97, planet.seedInt ^ salt) - 0.5);
    if (elev < SEA_LEVEL + 0.14 && wet > 0.52 && channel < 0.022) type = 'eau';
    else if (type === 'plaine' && detail > 0.78) type = 'colline';
    else if (type === 'plaine' && wet > 0.66) type = 'foret';
    else if (type === 'foret' && wet < 0.34) type = 'plaine';
  }
  return { ...base, type, elevation: elev, lat: ll.lat, lon: ll.lon };
}

// ------------------------------------------------------------ villes du monde
// Civilisations des autres continents (et du continent capital, loin de
// la carte locale) : générées dès la fondation, visitables en zoomant,
// partenaires de diplomatie/commerce/guerre comme les voisins proches.
export function generateWorldCities(seed, planet) {
  const rng = makeRng(hashSeed(seed) ^ 0x51ab3);
  const used = new Set();
  const cities = [];
  const nameFor = () => {
    for (let guard = 0; guard < 60; guard++) {
      const n = CITY_ROOTS[Math.floor(rng() * CITY_ROOTS.length)] + '-' +
        CITY_SUFFIX[Math.floor(rng() * CITY_SUFFIX.length)];
      if (!used.has(n)) { used.add(n); return n; }
    }
    return 'Cité-' + cities.length;
  };
  for (const cont of planet.continents) {
    const count = cont.capital ? 2 : cont.isle ? 1 : 2 + Math.floor(rng() * 2); // 2..3
    let placed = 0, guard = 0;
    while (placed < count && guard++ < 240) {
      const ang = rng() * TAU;
      const off = cont.r * (0.25 + rng() * 0.55);
      const lat = clamp(cont.lat + Math.sin(ang) * off, -1.15, 1.15);
      const lon = wrapLon(cont.lon + Math.cos(ang) * off / Math.max(0.4, Math.cos(cont.lat)));
      const t = terrainAtLatLon(planet, lat, lon);
      if (t.type === 'eau' || t.type === 'glace' || t.type === 'montagne') continue;
      // Loin de la capitale et des villes déjà placées : de vrais ailleurs.
      if (angularDistance({ lat, lon }, CAPITAL_CENTER) < 0.85) continue;
      if (cities.some(c => angularDistance(c, { lat, lon }) < 0.34)) continue;
      cities.push({
        name: nameFor(), lat, lon, continentId: cont.id,
        continentName: cont.name, biome: t.biome, rareBiome: cont.rareBiome || null,
        // Avantage joueur au départ (2026-12-31) : les civilisations
        // lointaines existent, mais ne commencent plus à plusieurs
        // milliers d'habitants face à une colonie de 3 âmes.
        pop: Math.round((70 + rng() * rng() * 1450) * (cont.isle ? 0.35 : 1)),
      });
      placed++;
    }
  }
  return cities;
}

// Emplacement de colonie valide ? Terre ferme, pas sur une ville
// existante, pas dans la glace. Retourne {ok, reason, terrain}.
export function colonySiteCheck(planet, lat, lon, occupied = []) {
  const t = terrainAtLatLon(planet, lat, lon);
  if (t.type === 'eau') return { ok: false, reason: 'En pleine mer : vise une côte ou une plaine.', terrain: t };
  if (t.type === 'glace') return { ok: false, reason: 'Banquise : aucun colon ne survivrait à l’hiver polaire.', terrain: t };
  if (t.type === 'montagne') return { ok: false, reason: 'Sommet inaccessible : vise une plaine, une forêt ou une côte.', terrain: t };
  for (const o of occupied) {
    if (o.lat === undefined) continue;
    if (angularDistance(o, { lat, lon }) < 0.16)
      return { ok: false, reason: `Trop près de ${o.name || 'une ville existante'}.`, terrain: t };
  }
  return { ok: true, reason: null, terrain: t };
}
