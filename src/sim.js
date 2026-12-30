// GENÈSE — moteur de simulation par agents.
// Pur et déterministe (seedable) : testable sous Node, sans DOM.
// 1 tick = 1 jour. Les habitants sont des agents individuels jusqu'à
// MAX_AGENTS ; au-delà, la population excédentaire est agrégée en cohortes
// statistiques (le compteur de population continue de croître vers l'échelle
// planétaire sans faire exploser le coût de simulation).

import { createEventState, tickEvents, resolvePendingEvent, recordEvent, eventModifier } from './events.js';

export const MAX_AGENTS = 1600;

export const TIERS = [
  { id: 'colonie', name: 'Colonie', pop: 0, desc: 'Trois âmes, un feu, un avenir.' },
  { id: 'village', name: 'Village', pop: 25, desc: 'Les premières rues apparaissent.' },
  { id: 'bourg', name: 'Bourg', pop: 100, desc: 'Un marché, des métiers, des voisins.' },
  { id: 'ville', name: 'Ville', pop: 400, desc: 'Des quartiers naissent, avec leurs caractères.' },
  { id: 'cite', name: 'Cité', pop: 1500, desc: 'Une capitale en devenir.' },
  { id: 'nation', name: 'Nation', pop: 6000, desc: 'Des provinces, une identité, des frontières.' },
  { id: 'planete', name: 'Planète', pop: 25000, desc: 'Un monde uni sous ta bannière.' },
];

export const TECHS = [
  { id: 'feu', name: 'Maîtrise du feu', cost: 0, era: 0, desc: 'Le point de départ de tout.' },
  { id: 'agriculture', name: 'Agriculture', cost: 14, era: 0, desc: 'Fermes +60 % de rendement.' },
  { id: 'poterie', name: 'Poterie', cost: 22, era: 0, desc: 'Stockage alimentaire +100 %, moins de pertes.' },
  { id: 'ecriture', name: 'Écriture', cost: 48, era: 1, desc: 'Savoir +50 %, débloque les lois écrites.' },
  { id: 'monnaie', name: 'Monnaie', cost: 70, era: 1, desc: 'Taxes efficaces, marché débloqué.' },
  { id: 'maconnerie', name: 'Maçonnerie', cost: 95, era: 1, desc: 'Bâtiments en pierre, logements +50 %.' },
  { id: 'medecine', name: 'Médecine', cost: 220, era: 2, desc: 'Clinique débloquée, mortalité réduite.' },
  { id: 'education', name: 'Éducation publique', cost: 300, era: 2, desc: 'Écoles débloquées, savoir par habitant.' },
  { id: 'ingenierie', name: 'Ingénierie', cost: 420, era: 2, desc: 'Aqueduc, construction +40 % plus vite.' },
  { id: 'imprimerie', name: 'Imprimerie', cost: 600, era: 3, desc: 'Savoir ×2, diffusion des idées et de la foi.' },
  { id: 'vapeur', name: 'Machine à vapeur', cost: 900, era: 3, desc: 'Usines débloquées, production ×2.' },
  { id: 'electricite', name: 'Électricité', cost: 1400, era: 4, desc: 'Ville illuminée, productivité +35 %.' },
  { id: 'medecineModerne', name: 'Médecine moderne', cost: 2000, era: 4, desc: 'Espérance de vie +15 ans, épidémies contenues.' },
  { id: 'informatique', name: 'Informatique', cost: 3200, era: 5, desc: 'Administration automatisée, savoir ×2.' },
  { id: 'espace', name: 'Programme spatial', cost: 6000, era: 5, desc: 'Spationautes, prestige planétaire.' },
];

export const BUILDINGS = {
  hutte: { name: 'Hutte', icon: '⌂', cost: { bois: 8 }, footprint: { w: 0.042, h: 0.038 }, housing: 4, jobs: 0, desc: 'Loge 4 habitants.' },
  maison: { name: 'Maison', icon: '⌂', cost: { bois: 20, pierre: 10 }, footprint: { w: 0.052, h: 0.046 }, housing: 10, jobs: 0, tech: 'maconnerie', desc: 'Loge 10 habitants, plus de confort.' },
  immeuble: { name: 'Immeuble', icon: '▦', cost: { pierre: 60, bois: 30 }, footprint: { w: 0.072, h: 0.064 }, housing: 60, jobs: 0, tech: 'ingenierie', desc: 'Loge 60 habitants. La densité urbaine.' },
  ferme: { name: 'Ferme', icon: '♧', cost: { bois: 12 }, footprint: { w: 0.104, h: 0.074 }, jobs: 4, job: 'agriculteur', desc: '4 agriculteurs produisent de la nourriture.' },
  bucheron: { name: 'Camp de bûcherons', icon: '♣', cost: { bois: 6 }, footprint: { w: 0.078, h: 0.062 }, jobs: 3, job: 'bucheron', desc: '3 bûcherons récoltent du bois.' },
  carriere: { name: 'Carrière', icon: '◆', cost: { bois: 15 }, footprint: { w: 0.096, h: 0.072 }, jobs: 3, job: 'tailleur', desc: '3 tailleurs extraient de la pierre.' },
  temple: { name: 'Temple', icon: '✦', cost: { pierre: 25, bois: 10 }, footprint: { w: 0.082, h: 0.072 }, jobs: 2, job: 'pretre', desc: 'Prêtres, cohésion et diffusion de la foi.' },
  ecole: { name: 'École', icon: '✎', cost: { bois: 30, pierre: 15 }, footprint: { w: 0.076, h: 0.064 }, jobs: 2, job: 'enseignant', tech: 'education', desc: 'Éduque les enfants, produit du savoir.' },
  clinique: { name: 'Clinique', icon: '✚', cost: { bois: 25, pierre: 20 }, footprint: { w: 0.072, h: 0.062 }, jobs: 2, job: 'soignant', tech: 'medecine', desc: 'Soigne, réduit la mortalité.' },
  marche: { name: 'Marché', icon: '⚖', cost: { bois: 25 }, footprint: { w: 0.092, h: 0.072 }, jobs: 3, job: 'marchand', tech: 'monnaie', desc: 'Commerce : génère des pièces et du bonheur.' },
  atelier: { name: 'Atelier', icon: '⚒', cost: { bois: 20, pierre: 10 }, footprint: { w: 0.072, h: 0.062 }, jobs: 3, job: 'artisan', desc: 'Artisans : pièces et biens de confort.' },
  garde: { name: 'Poste de garde', icon: '♜', cost: { pierre: 20, bois: 10 }, footprint: { w: 0.062, h: 0.056 }, jobs: 2, job: 'garde', desc: 'Sécurité, moins de crime et de révoltes.' },
  grenier: { name: 'Grenier', icon: '▤', cost: { bois: 18 }, footprint: { w: 0.066, h: 0.058 }, jobs: 1, job: 'magasinier', desc: '+400 stockage de nourriture.' },
  aqueduc: { name: 'Aqueduc', icon: '≈', cost: { pierre: 80 }, footprint: { w: 0.112, h: 0.046 }, jobs: 1, job: 'ingenieur', tech: 'ingenierie', desc: 'Eau propre : santé et croissance.' },
  universite: { name: 'Université', icon: '🎓', cost: { pierre: 90, bois: 40 }, footprint: { w: 0.104, h: 0.082 }, jobs: 4, job: 'savant', tech: 'imprimerie', desc: 'Savoir massif, prestige.' },
  usine: { name: 'Usine', icon: '⚙', cost: { pierre: 70, bois: 30 }, footprint: { w: 0.104, h: 0.082 }, jobs: 8, job: 'ouvrier', tech: 'vapeur', desc: 'Production industrielle, pollution.' },
  spatioport: { name: 'Spatioport', icon: '🚀', cost: { pierre: 300 }, footprint: { w: 0.142, h: 0.112 }, jobs: 6, job: 'ingenieur', tech: 'espace', desc: 'La porte des étoiles.' },
};


export const WONDERS = [
  { id: 'phare', name: 'Le Phare de la Rivière', icon: '🗼', pop: 100, cost: { pierre: 260, bois: 90 },
    desc: 'Guide les voyageurs : migration et commerce renforcés.', x: 1.34, y: 1.28 },
  { id: 'bibliotheque', name: 'La Grande Bibliothèque', icon: '🏛️', pop: 150, tech: 'ecriture', cost: { pierre: 320, bois: 160 },
    desc: 'Le savoir de la cité, conservé pour les siècles : savoir +60 %.', x: 0.78, y: 0.78 },
  { id: 'cathedrale', name: 'La Cathédrale', icon: '⛪', pop: 300, needsFaith: true, cost: { pierre: 520, bois: 180 },
    desc: 'Un siècle de foi en pierre : moral des fidèles et cohésion.', x: 1.16, y: 0.74 },
  { id: 'palais', name: 'Le Palais du Conseil', icon: '🏰', pop: 400, cost: { pierre: 650, bois: 240 },
    desc: 'Le siège du pouvoir : agitation réduite, prestige immense.', x: 1.0, y: 0.86 },
  { id: 'observatoire', name: 'L’Observatoire', icon: '🔭', pop: 600, tech: 'imprimerie', cost: { pierre: 700, bois: 200 },
    desc: 'Les étoiles cartographiées : savoir +80 %, rêves d’espace.', x: 0.62, y: 0.62 },
  { id: 'arche', name: 'L’Arche des Étoiles', icon: '🌌', pop: 6000, tech: 'espace', cost: { pierre: 2400, bois: 600 },
    desc: 'Le monument d’une civilisation qui regarde au-delà de sa planète.', x: 1.0, y: 0.52 },
];


// ---------- monde : carte élargie, terrain, emprises ----------
// Coordonnées monde : 0..WORLD_W × 0..WORLD_H (4× la surface de l'ancienne
// carte 0..1). Le cœur de la colonie est à WORLD_CENTER. Les anciennes
// sauvegardes (0..1) sont migrées par translation +0,5 : leur ville se
// retrouve au centre du nouveau monde, intacte.
export const WORLD_W = 2;
export const WORLD_H = 2;
export const WORLD_CENTER = { x: 1, y: 1.02 };
export const WORLD_VERSION = 2;
export const WONDER_FOOTPRINT = { w: 0.15, h: 0.13 };
const PLACEMENT_GAP = 0.009; // respiration minimale entre deux emprises

function hash2(x, y, seed) {
  let h = Math.sin(x * 127.1 + y * 311.7 + seed * 0.173) * 43758.5453;
  return h - Math.floor(h);
}
function valueNoise(x, y, seed) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  return hash2(xi, yi, seed) * (1 - u) * (1 - v) + hash2(xi + 1, yi, seed) * u * (1 - v)
       + hash2(xi, yi + 1, seed) * (1 - u) * v + hash2(xi + 1, yi + 1, seed) * u * v;
}
function fbm(x, y, seed) {
  return valueNoise(x, y, seed) * 0.55 + valueNoise(x * 2.3, y * 2.3, seed + 7) * 0.3
       + valueNoise(x * 5.1, y * 5.1, seed + 13) * 0.15;
}
// La rivière traverse le sud en serpentant ; un lac au nord-est, la mer à
// l'ouest, une chaîne de montagnes au nord-est, des collines au sud-est.
export function riverY(x, seed = 0) {
  return 1.44 + Math.sin(x * 2.6 + (seed % 17) * 0.11) * 0.09 + Math.sin(x * 6.1) * 0.025;
}
export function terrainAt(x, y, seed = 0) {
  if (x < 0 || y < 0 || x > WORLD_W || y > WORLD_H) return { type: 'hors-carte', elevation: 0, moisture: 0 };
  const e0 = fbm(x * 2.6, y * 2.6, seed);
  const m = fbm(x * 3.1 + 40, y * 3.1 + 40, seed + 31);
  // relief structuré : montagnes NE, collines SE, plaine centrale douce
  const ridge = Math.max(0, 1 - Math.hypot(x - 1.78, y - 0.3) / 0.62);
  const hills = Math.max(0, 1 - Math.hypot(x - 1.72, y - 1.68) / 0.55);
  const centreFlat = Math.max(0, 1 - Math.hypot(x - WORLD_CENTER.x, y - WORLD_CENTER.y) / 0.55);
  let elevation = e0 * 0.52 + ridge * ridge * 0.62 + hills * hills * 0.3 - centreFlat * 0.16;
  // eau : mer à l'ouest, lac NE, rivière au sud
  const coast = 0.16 + Math.sin(y * 3.4 + (seed % 13) * 0.2) * 0.045 + (e0 - 0.5) * 0.05;
  const lakeD = Math.hypot((x - 1.52) / 0.3, (y - 0.52) / 0.2);
  const riverD = Math.abs(y - riverY(x, seed));
  let type;
  if (x < coast || lakeD < 1 || riverD < 0.038) type = 'eau';
  else if (x < coast + 0.045 || lakeD < 1.14 || riverD < 0.062) type = 'plage';
  else if (elevation > 0.78) type = 'montagne';
  else if (elevation > 0.62) type = 'roche';
  else if (elevation > 0.5) type = 'colline';
  else if (m > 0.56 && centreFlat < 0.52) type = 'foret';
  else type = 'plaine';
  return { type, elevation, moisture: m };
}
export const TERRAIN_NAMES = {
  eau: 'Eau', plage: 'Rive', plaine: 'Plaine', foret: 'Forêt',
  colline: 'Colline', roche: 'Roche', montagne: 'Montagne', 'hors-carte': 'Hors de la carte',
};
// Terrains acceptés par type de bâtiment. Tout le reste est refusé avec raison.
const BUILDABLE = {
  ferme: ['plaine', 'plage'],
  bucheron: ['foret', 'plaine', 'colline'],
  carriere: ['colline', 'roche', 'montagne', 'plaine'],
  aqueduc: ['plaine', 'colline', 'plage', 'foret'],
  spatioport: ['plaine', 'plage'],
};
const DEFAULT_BUILDABLE = ['plaine', 'foret', 'colline', 'plage'];
export function footprintOf(type) {
  return BUILDINGS[type]?.footprint || { w: 0.06, h: 0.05 };
}
function rectsOverlap(a, b, gap = PLACEMENT_GAP) {
  return Math.abs(a.x - b.x) < (a.w + b.w) / 2 + gap
      && Math.abs(a.y - b.y) < (a.h + b.h) / 2 + gap;
}

export const JOB_NAMES = {
  sans: 'Sans métier', cueilleur: 'Cueilleur', agriculteur: 'Agriculteur',
  bucheron: 'Bûcheron', tailleur: 'Tailleur de pierre', pretre: 'Prêtre',
  enseignant: 'Enseignant', soignant: 'Soignant', marchand: 'Marchand',
  artisan: 'Artisan', garde: 'Garde', magasinier: 'Magasinier',
  ingenieur: 'Ingénieur', savant: 'Savant', ouvrier: 'Ouvrier', enfant: 'Enfant', retraite: 'Retraité',
};

const FIRST_F = ['Aïcha', 'Léa', 'Maya', 'Noor', 'Inès', 'Sofia', 'Ambre', 'Zélie', 'Mila', 'Eva', 'Lina', 'Romy', 'Alba', 'Nina', 'Iris', 'Célia', 'Maëlle', 'Anaïs', 'Louna', 'Élise'];
const FIRST_M = ['Adam', 'Noah', 'Liam', 'Éli', 'Hugo', 'Louis', 'Raphaël', 'Maël', 'Jules', 'Arthur', 'Timéo', 'Sacha', 'Ezra', 'Nolan', 'Marius', 'Ilan', 'Côme', 'Basile', 'Octave', 'Rémi'];
const LAST = ['Rivière', 'Forêt', 'Pierre', 'Vent', 'Soleil', 'Lune', 'Chêne', 'Braise', 'Source', 'Colline', 'Aube', 'Marée', 'Sable', 'Cendre', 'Rosée', 'Falaise', 'Brume', 'Érable', 'Granit', 'Aurore'];
const TRAITS = ['travailleur', 'paresseux', 'pieux', 'sceptique', 'ambitieux', 'généreux', 'rebelle', 'sociable', 'solitaire', 'inventif', 'prudent', 'audacieux'];

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

let nextId = 1;

export class Sim {
  constructor(seed = 1234567) {
    this.seed = seed;
    this.worldSeed = seed;
    this.worldVersion = WORLD_VERSION;
    this.rng = mulberry32(seed);
    this.day = 0;
    this.res = { nourriture: 90, bois: 65, pierre: 10, savoir: 0, pieces: 20, foi: 0 };
    this.agents = [];
    this.buildings = []; // {type,x,y}
    this.techs = new Set(['feu']);
    this.research = null; // tech id en cours
    this.laws = {
      taxes: 10, // %
      heuresTravail: 8,
      rationnement: false,
      religionEtat: false,
      liberteCulte: true,
      aideSociale: 20, // % du trésor redistribué
      ecoleObligatoire: false,
      santeGratuite: false,
      immigration: 50, // ouverture 0..100
      environnement: 30, // protection 0..100
      proprietePrivee: true,
    };
    this.faith = null; // {name, doctrine:{compassion,rigueur,proselytisme}, founded}
    this.eventState = createEventState();
    this.log = [];
    this.stats = { naissances: 0, morts: 0, migrants: 0, revoltes: 0, crimes: 0 };
    this.aggregatePop = 0; // population au-delà des agents individuels
    this.unrest = 0;
    this.pollution = 0;
    this.drought = 0; this.epidemic = 0; this.epidemicName = null;
    this.priceIndex = 1; // prix du marché : rareté alimentaire et taxes
    this.tierIdx = 0;
    this.neighbors = this.makeNeighbors();
    this.wonders = {}; // id -> {progress 0..1, built, day}
    this.regime = null; // constitution choisie à l'échelle Ville
    this.traditions = []; this.pendingTradition = null;
    this.storyteller = 1; // intensité des événements : 0.55 calme, 1 équilibré, 1.7 dramatique
    this.victory = false;
    this._yearStart = null;
    this.districts = null; // noms générés quand la ville émerge
    // Fondateurs : 3 habitants
    this.spawn(26, 'f'); this.spawn(28, 'm'); this.spawn(19, 'f');
    this.agents[0].partner = this.agents[1].id; this.agents[1].partner = this.agents[0].id;
    if (!this.build('hutte', 0.94, 1.0)) this.build('hutte');
    if (!this.build('hutte', 1.07, 1.0)) this.build('hutte');
    if (!this.build('ferme', 0.88, 1.14)) this.build('ferme');
    this.pushLog('Trois voyageurs fondent la colonie au bord de la rivière.');
  }

  // ---------- utilitaires ----------
  rand(a = 1, b) { return b === undefined ? this.rng() * a : a + this.rng() * (b - a); }
  pick(arr) { return arr[Math.floor(this.rng() * arr.length)]; }
  pushLog(msg, kind = 'info') {
    this.log.unshift({ day: this.day, msg, kind });
    if (this.log.length > 80) this.log.pop();
  }
  get pop() { return this.agents.length + Math.round(this.aggregatePop); }
  get tier() { return TIERS[this.tierIdx]; }
  year() { return Math.floor(this.day / 360) + 1; }
  season() { return ['Printemps', 'Été', 'Automne', 'Hiver'][Math.floor((this.day % 360) / 90)]; }
  has(tech) { return this.techs.has(tech); }
  buildingCounts() {
    const key = this.buildings.length + ':' + (this._buildingVersion || 0);
    if (this._countsKey !== key) {
      this._countsKey = key;
      this._counts = {};
      this._housingCache = 0;
      for (const b of this.buildings) {
        this._counts[b.type] = (this._counts[b.type] || 0) + 1;
        this._housingCache += BUILDINGS[b.type].housing || 0;
      }
    }
    return this._counts;
  }
  countB(type) { return this.buildingCounts()[type] || 0; }
  housing() { this.buildingCounts(); return this._housingCache; }
  foodCap() { return (1150 + this.countB('grenier') * 1600) * (this.has('poterie') ? 1.8 : 1); }

  spawn(age, sex, parents = null) {
    const s = sex || (this.rng() < 0.5 ? 'f' : 'm');
    const a = {
      id: nextId++, sex: s,
      name: this.pick(s === 'f' ? FIRST_F : FIRST_M) + ' ' + (parents ? parents : this.pick(LAST)),
      age, health: this.rand(70, 100), mood: this.rand(55, 80),
      hunger: this.rand(70, 95), energy: this.rand(70, 95), social: this.rand(50, 85), meaning: this.rand(40, 75),
      job: age < 14 ? 'enfant' : 'cueilleur', faith: this.faith && this.rng() < 0.5 ? this.faith.name : null,
      trait: this.pick(TRAITS), partner: null, partnerSince: null, children: 0, lastBirth: -9999, wealth: this.rand(0, 10),
      education: 0, sick: 0,
      x: this.rand(0.86, 1.14), y: this.rand(0.9, 1.16), tx: 0, ty: 0, wait: 0,
    };
    a.tx = a.x; a.ty = a.y;
    if (this.agents.length < MAX_AGENTS) this.agents.push(a); else this.aggregatePop += 1;
    return a;
  }

  canBuild(type) {
    const b = BUILDINGS[type];
    if (!b) return false;
    if (b.tech && !this.has(b.tech)) return false;
    return Object.entries(b.cost).every(([r, c]) => this.res[r] >= c);
  }
  terrainAt(x, y) { return terrainAt(x, y, this.worldSeed ?? this.seed ?? 0); }
  // Type de terrain via grille en cache : la validation d'emplacement est
  // appelée des centaines de fois par recherche, le bruit exact serait lent.
  terrainTypeFast(x, y) {
    if (!this._terrainGrid) {
      const S = 200, grid = new Array(S * S);
      for (let gy = 0; gy < S; gy++) for (let gx = 0; gx < S; gx++)
        grid[gy * S + gx] = this.terrainAt((gx + 0.5) / S * WORLD_W, (gy + 0.5) / S * WORLD_H).type;
      this._terrainGrid = grid; this._terrainGridS = S;
    }
    const S = this._terrainGridS;
    const gx = Math.max(0, Math.min(S - 1, Math.floor(x / WORLD_W * S)));
    const gy = Math.max(0, Math.min(S - 1, Math.floor(y / WORLD_H * S)));
    return this._terrainGrid[gy * S + gx];
  }

  // Grille spatiale des bâtiments : collisions et recherches en O(voisins),
  // reconstruite seulement quand la liste change.
  _spatialGrid() {
    const version = this._buildingVersion || 0;
    if (this._gridVersion === version && this._grid) return this._grid;
    const cell = 0.1;
    const grid = new Map();
    this.buildings.forEach((b, i) => {
      const f = footprintOf(b.type);
      const x0 = Math.floor((b.x - f.w / 2) / cell), x1 = Math.floor((b.x + f.w / 2) / cell);
      const y0 = Math.floor((b.y - f.h / 2) / cell), y1 = Math.floor((b.y + f.h / 2) / cell);
      for (let gx = x0; gx <= x1; gx++) for (let gy = y0; gy <= y1; gy++) {
        const key = gx + ',' + gy;
        if (!grid.has(key)) grid.set(key, []);
        grid.get(key).push(i);
      }
    });
    this._grid = grid; this._gridVersion = version; this._gridCell = cell;
    return grid;
  }
  buildingsNear(x, y, radius = 0.12) {
    const grid = this._spatialGrid(), cell = this._gridCell;
    const seen = new Set(), out = [];
    const x0 = Math.floor((x - radius) / cell), x1 = Math.floor((x + radius) / cell);
    const y0 = Math.floor((y - radius) / cell), y1 = Math.floor((y + radius) / cell);
    for (let gx = x0; gx <= x1; gx++) for (let gy = y0; gy <= y1; gy++) {
      for (const i of grid.get(gx + ',' + gy) || []) {
        if (!seen.has(i)) { seen.add(i); out.push(this.buildings[i]); }
      }
    }
    return out;
  }
  buildingAt(x, y) {
    for (const b of this.buildingsNear(x, y, 0.1)) {
      const f = footprintOf(b.type);
      if (Math.abs(x - b.x) <= f.w / 2 + 0.015 && Math.abs(y - b.y) <= f.h / 2 + 0.015) return b;
    }
    return null;
  }

  // Validation d'emplacement : la règle vit dans la simulation, pas dans
  // l'UI. Retourne { ok, code, reason } avec une raison lisible en français.
  placementCheck(type, x, y) {
    const def = BUILDINGS[type];
    if (!def) return { ok: false, code: 'inconnu', reason: 'Bâtiment inconnu.' };
    const f = footprintOf(type);
    const rect = { x, y, w: f.w, h: f.h };
    if (x - f.w / 2 < 0.01 || y - f.h / 2 < 0.01 || x + f.w / 2 > WORLD_W - 0.01 || y + f.h / 2 > WORLD_H - 0.01) {
      return { ok: false, code: 'hors-carte', reason: 'Hors de la carte : l’emprise dépasse les limites du monde.' };
    }
    // terrain : échantillonner l'emprise, pas seulement le centre
    const allowed = BUILDABLE[type] || DEFAULT_BUILDABLE;
    for (const fx of [-0.42, 0, 0.42]) for (const fy of [-0.42, 0, 0.42]) {
      const t = this.terrainTypeFast(x + fx * f.w, y + fy * f.h);
      if (!allowed.includes(t)) {
        const reason = t === 'eau'
          ? 'Dans l’eau : on ne bâtit pas sur la rivière, le lac ou la mer.'
          : t === 'montagne' || t === 'roche'
            ? `Terrain trop escarpé (${TERRAIN_NAMES[t].toLowerCase()}) pour ${def.name.toLowerCase()}.`
            : type === 'ferme'
              ? 'Une ferme demande une plaine ou une rive dégagée.'
              : `Terrain inadapté (${TERRAIN_NAMES[t].toLowerCase()}) pour ${def.name.toLowerCase()}.`;
        return { ok: false, code: 'terrain', terrain: t, reason };
      }
    }
    // merveilles : leurs sites sont réservés dès le premier jour
    for (const w of WONDERS) {
      if (rectsOverlap(rect, { x: w.x, y: w.y, w: WONDER_FOOTPRINT.w, h: WONDER_FOOTPRINT.h })) {
        return { ok: false, code: 'merveille', reason: `Site réservé à ${w.name}.` };
      }
    }
    // voisins : emprise contre emprise, jamais de superposition
    for (const b of this.buildingsNear(x, y, 0.16)) {
      const bf = footprintOf(b.type);
      if (rectsOverlap(rect, { x: b.x, y: b.y, w: bf.w, h: bf.h })) {
        return { ok: false, code: 'occupe', reason: `Emplacement occupé par ${BUILDINGS[b.type].name.toLowerCase()}.` };
      }
    }
    return { ok: true, code: 'ok', reason: 'Emplacement libre.' };
  }
  canPlace(type, x, y) { return this.placementCheck(type, x, y).ok; }

  // Recherche d'emplacement pour la croissance automatique (et la migration) :
  // anneaux croissants autour du cœur, préférence pour le bon terrain et la
  // proximité des bâtiments existants — la ville grandit en grappe, pas en
  // poussière éparse.
  findBuildSpot(type, near = null) {
    // échec mémorisé : l'occupation ne fait que croître, inutile de rescanner
    // toute la carte à chaque tentative tant que la ville n'a pas changé
    if (!near && this._spotFail?.[type] === (this._buildingVersion || 0)) return null;
    const origin = near || WORLD_CENTER;
    if (!this._placeRng) {
      let a = ((this.worldSeed ?? this.seed ?? 1) ^ 0x9e3779b9) >>> 0;
      this._placeRng = () => {
        a = (a + 0x6d2b79f5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      };
    }
    const prng = this._placeRng;
    let best = null, bestScore = Infinity, evaluated = 0;
    const consider = (x, y) => {
      if (!this.canPlace(type, x, y)) return;
      const dCentre = Math.hypot(x - WORLD_CENTER.x, y - WORLD_CENTER.y);
      const neighbours = this.buildingsNear(x, y, 0.14).length;
      const terrain = this.terrainTypeFast(x, y);
      let score = dCentre * 1.6 + Math.hypot(x - origin.x, y - origin.y) * 0.7
        - Math.min(6, neighbours) * 0.055 + prng() * 0.05;
      if (type === 'ferme' && terrain === 'plaine') score -= 0.12;
      if (type === 'bucheron' && terrain === 'foret') score -= 0.16;
      if (type === 'carriere' && (terrain === 'colline' || terrain === 'roche')) score -= 0.16;
      if (score < bestScore) { bestScore = score; best = { x, y }; }
    };
    // candidats en anneaux autour de l'origine, rayon croissant avec la ville
    const baseR = 0.06 + Math.min(0.5, Math.sqrt(this.buildings.length) * 0.02);
    for (let ring = 0; ring < 30; ring++) {
      const r = baseR + ring * 0.04;
      const steps = Math.min(48, Math.max(10, Math.floor(r * 80)));
      for (let i = 0; i < steps; i++) {
        const a = (i / steps) * Math.PI * 2 + prng() * 0.25;
        consider(origin.x + Math.cos(a) * r, origin.y + Math.sin(a) * r * 0.92);
        if (++evaluated > 44 && best) break;
      }
      if (best) break;
      // quelques tirages libres dans l'anneau pour casser la géométrie
      for (let i = 0; i < 10; i++) {
        const a = prng() * Math.PI * 2, rr = r * (0.55 + prng() * 0.6);
        consider(origin.x + Math.cos(a) * rr, origin.y + Math.sin(a) * rr * 0.92);
      }
      if (best) break;
    }
    if (best) return best;
    // dernier recours : balayage grille de toute la carte (déterministe)
    const step = 0.028, ox = prng() * step, oy = prng() * step;
    for (let x = 0.06 + ox; x < WORLD_W - 0.05 && !best; x += step)
      for (let y = 0.06 + oy; y < WORLD_H - 0.05; y += step) {
        consider(x, y);
        if (best) break;
      }
    if (!best && !near) {
      this._spotFail = this._spotFail || {};
      this._spotFail[type] = this._buildingVersion || 0;
    }
    return best;
  }

  build(type, x, y, free = false) {
    const b = BUILDINGS[type];
    if (!b) return false;
    let px = x, py = y;
    if (px === undefined || py === undefined) {
      const spot = this.findBuildSpot(type);
      if (!spot) return false;
      px = spot.x; py = spot.y;
    } else if (!this.canPlace(type, px, py)) {
      return false; // refus net : aucun coût prélevé, aucun bâtiment fantôme
    }
    if (!free) {
      if (!this.canBuild(type)) return false;
      for (const [r, c] of Object.entries(b.cost)) this.res[r] -= c;
    }
    const firstOfType = !this.buildings.some(b => b.type === type);
    const variant = Math.floor(this.rng() * 3);
    this.buildings.push({ type, x: px, y: py, variant });
    this._buildingVersion = (this._buildingVersion || 0) + 1;
    if (firstOfType && this.day > 0 && this.eventState) recordEvent(this, {
      family: 'premier-batiment-' + type, category: 'construction', kind: 'joie',
      major: ['temple', 'universite', 'usine', 'spatioport', 'aqueduc'].includes(type),
      title: `Premier ${b.name.toLowerCase()} de la cité`,
      text: `Le premier bâtiment de ce type s’élève : ${b.name.toLowerCase()}. ${b.desc} La silhouette de la communauté change, et avec elle, ce que ses habitants peuvent espérer.`,
      actors: [], place: b.name.toLowerCase(),
      context: { pop: this.pop, season: this.season(), tier: this.tier.id, buildings: [...new Set(this.buildings.map(x => x.type))] },
    });
    return true;
  }

  // Répare une liste de bâtiments : relocalise proprement ceux qui se
  // chevauchent ou sont sur un terrain interdit (anciennes sauvegardes).
  // Aucun bâtiment n'est perdu ; retourne le nombre de relocalisations.
  repairBuildingPlacement() {
    const kept = [];
    const original = this.buildings;
    this.buildings = kept;
    this._buildingVersion = (this._buildingVersion || 0) + 1;
    let moved = 0;
    for (const b of original) {
      if (!BUILDINGS[b.type]) continue;
      if (b.variant === undefined) b.variant = Math.floor(this.rng() * 3);
      if (this.canPlace(b.type, b.x, b.y)) { kept.push(b); }
      else {
        const spot = this.findBuildSpot(b.type, { x: b.x, y: b.y });
        if (spot) { b.x = spot.x; b.y = spot.y; kept.push(b); moved++; }
        else moved++; // carte pleine : cas théorique, on ne bloque pas la partie
      }
      this._buildingVersion++;
    }
    this.buildings = kept;
    this._buildingVersion++;
    return moved;
  }

  makeNeighbors() {
    const names = ['Valbrume', 'Port-aux-Saules', 'Hauteclaire', 'Rocfendu', 'Belle-Rive', 'Sombreval', 'Clairmont', 'Froidelande'];
    const specialties = ['grain', 'bois', 'pierre', 'étoffes', 'poisson', 'outils', 'herbes médicinales', 'livres'];
    const temperaments = ['pacifique', 'marchand', 'fier', 'méfiant', 'généreux', 'expansionniste'];
    const out = [];
    const spots = [{ x: 0.42, y: 0.42 }, { x: 1.62, y: 1.08 }, { x: 0.55, y: 1.66 }];
    const used = new Set();
    for (let i = 0; i < 3; i++) {
      let name = this.pick(names);
      while (used.has(name)) name = this.pick(names);
      used.add(name);
      out.push({
        name, specialty: specialties[i % specialties.length],
        temperament: this.pick(temperaments),
        pop: Math.round(this.rand(18, 90)),
        relation: Math.round(this.rand(-12, 28)),
        tradeDeal: false, lastGift: -9999, distance: Math.round(this.rand(1, 4)), x: spots[i].x, y: spots[i].y,
      });
    }
    return out;
  }
  neighborTick() {
    if (this.day % 90 !== 0) return; // chaque saison
    for (const n of this.neighbors) {
      n.pop = Math.max(5, Math.round(n.pop * (1 + this.rand(-0.01, 0.035))));
      let drift = this.rand(-2.2, 2.2)
        + (this.laws.immigration - 50) / 60
        + (n.tradeDeal ? 1.1 : 0)
        + (n.temperament === 'expansionniste' && this.pop > n.pop * 1.6 ? -1.6 : 0)
        + (n.temperament === 'pacifique' ? 0.7 : 0);
      n.relation = Math.max(-100, Math.min(100, n.relation + drift));
      // accord commercial : revenu saisonnier selon la relation
      if (n.tradeDeal && this.has('monnaie')) {
        this.res.pieces += Math.max(0, (4 + n.relation * 0.12) * (1 + this.tierIdx * 0.5));
      }
    }
  }
  giftToNeighbor(idx) {
    const n = this.neighbors[idx];
    if (!n || this.day - n.lastGift < 180) return false;
    const cost = Math.round(20 + this.pop * 0.08);
    if (this.res.pieces < cost) return false;
    this.res.pieces -= cost;
    n.lastGift = this.day;
    n.relation = Math.min(100, n.relation + (n.temperament === 'fier' ? 5 : 9));
    this.pushLog(`Un don de ${cost} pièces part vers ${n.name}. Les relations s’adoucissent.`, 'joie');
    return true;
  }
  proposeTrade(idx) {
    const n = this.neighbors[idx];
    if (!n || n.tradeDeal || !this.has('monnaie') || n.relation < 5) return false;
    n.tradeDeal = true;
    n.relation = Math.min(100, n.relation + 6);
    this.pushLog(`Accord commercial signé avec ${n.name} (${n.specialty}). Les caravanes vont circuler.`, 'joie');
    return true;
  }
  // Quartiers : découpage spatial, noms générés une fois la ville émergente.
  districtOf(b) {
    const dx = b.x - WORLD_CENTER.x, dy = b.y - WORLD_CENTER.y;
    if (Math.hypot(dx, dy) < 0.34) return 'centre';
    if (b.y > 1.34) return 'riviere';
    if (Math.abs(dx) > Math.abs(dy)) return dx > 0 ? 'est' : 'ouest';
    return dy < 0 ? 'nord' : 'sud';
  }
  ensureDistricts() {
    if (this.districts) return this.districts;
    const roots = ['des Saules', 'du Four', 'des Brumes', 'du Marché', 'des Chênes', 'de la Source', 'des Artisans', 'du Levant', 'des Pêcheurs', 'de la Colline'];
    const used = new Set();
    const name = () => { let r = this.pick(roots); while (used.has(r)) r = this.pick(roots); used.add(r); return r; };
    this.districts = {
      centre: `Cœur ${name()}`, nord: `Quartier ${name()}`, sud: `Quartier ${name()}`,
      est: `Faubourg ${name()}`, ouest: `Faubourg ${name()}`, riviere: `Quais ${name()}`,
    };
    return this.districts;
  }
  districtStats() {
    const names = this.ensureDistricts();
    const stats = {};
    for (const b of this.buildings) {
      const id = this.districtOf(b);
      const st = stats[id] ||= { id, name: names[id], buildings: 0, housing: 0, jobs: 0, types: {}, cx: 0, cy: 0 };
      st.buildings++; st.housing += BUILDINGS[b.type].housing || 0;
      st.jobs += BUILDINGS[b.type].jobs || 0;
      st.types[b.type] = (st.types[b.type] || 0) + 1;
      st.cx += b.x; st.cy += b.y;
    }
    const CHARACTER = { ferme: 'agricole', marche: 'commerçant', temple: 'spirituel', usine: 'industriel',
      universite: 'savant', ecole: 'familial', atelier: 'artisanal', garde: 'fortifié', immeuble: 'dense',
      maison: 'résidentiel', hutte: 'populaire', clinique: 'soignant', carriere: 'minier', bucheron: 'forestier' };
    return Object.values(stats).map(st => {
      const top = Object.entries(st.types).sort((a, b) => b[1] - a[1])[0];
      return { ...st, cx: st.cx / st.buildings, cy: st.cy / st.buildings,
        character: CHARACTER[top[0]] || 'mixte', topType: top[0] };
    }).sort((a, b) => b.buildings - a.buildings);
  }


  // Groupes d'intérêt : la société n'est pas une masse, ce sont des camps
  // avec des intérêts divergents. Leur satisfaction dépend de tes lois.
  factions() {
    const L = this.laws;
    const jobCounts = {};
    let faithful = 0, sceptics = 0;
    for (const a of this.agents) {
      jobCounts[a.job] = (jobCounts[a.job] || 0) + 1;
      if (a.faith) faithful++;
      else if (a.age >= 16 && (a.trait === 'sceptique' || a.education >= 4)) sceptics++;
    }
    const countJob = jobs => jobs.reduce((sum, j) => sum + (jobCounts[j] || 0), 0);
    const clamp = v => Math.max(0, Math.min(100, Math.round(v)));
    const defs = [
      { id: 'paysans', name: 'Paysans et cueilleurs', icon: '🌾',
        members: countJob(['agriculteur', 'cueilleur', 'bucheron']),
        wants: 'Pain abordable, aide sociale, journées humaines',
        sat: 62 - Math.max(0, L.taxes - 18) * 0.9 - Math.max(0, L.heuresTravail - 9) * 4
          + L.aideSociale * 0.22 - (this.famine ? 26 : 0) + (L.rationnement ? -6 : 0) },
      { id: 'marchands', name: 'Artisans et marchands', icon: '⚖️',
        members: countJob(['artisan', 'marchand', 'ouvrier']),
        wants: 'Taxes basses, propriété privée, commerce ouvert',
        sat: 58 - Math.max(0, L.taxes - 15) * 1.15 + (L.proprietePrivee ? 12 : -16)
          + (L.immigration - 50) * 0.12 + (this.has('monnaie') ? 6 : -4) },
      { id: 'clerge', name: 'Clergé et fidèles', icon: '✦',
        members: Math.max(countJob(['pretre']), Math.round(faithful * 0.6)),
        wants: this.faith ? `Honneur de ${this.faith.name}, temples, fêtes` : 'Une foi commune',
        sat: this.faith
          ? 52 + (L.religionEtat ? 20 : 0) + (L.liberteCulte ? 4 : 8)
            + Math.min(14, this.countB('temple') * 4) + this.faith.doctrine.compassion * 8
          : 34 },
      { id: 'savants', name: 'Savants et enseignants', icon: '📚',
        members: countJob(['savant', 'enseignant', 'ingenieur']),
        wants: 'Écoles, liberté de pensée, recherche',
        sat: 50 + (L.ecoleObligatoire ? 14 : 0) + (L.liberteCulte ? 10 : -14)
          + Math.min(16, (this.countB('ecole') + this.countB('universite') * 2) * 4)
          + (this.research ? 6 : -4) },
      { id: 'garde', name: 'Garde et ordre', icon: '♜',
        members: countJob(['garde']),
        wants: 'Budget, autorité, rues sûres',
        sat: 56 + Math.min(18, this.countB('garde') * 5) - this.unrest * 0.28
          + (this._deficit ? -12 : 4) + Math.max(0, L.taxes - 20) * 0.25 },
      { id: 'libres', name: 'Libres-penseurs', icon: '🕊️',
        members: sceptics,
        wants: 'Liberté de culte, immigration ouverte, droits',
        sat: 54 + (L.liberteCulte ? 18 : -24) - (L.religionEtat ? 16 : 0)
          + (L.immigration - 50) * 0.16 - Math.max(0, L.heuresTravail - 9) * 3 },
    ];
    return defs.filter(f => f.members >= 2 || (f.id === 'clerge' && this.faith))
      .map(f => ({ ...f, sat: clamp(f.sat) }))
      .sort((a, b) => b.members - a.members);
  }


  canStartWonder(id) {
    const w = WONDERS.find(x => x.id === id);
    if (!w || this.wonders[id]) return false;
    if (this.pop < w.pop) return false;
    if (w.tech && !this.has(w.tech)) return false;
    if (w.needsFaith && !this.faith) return false;
    return true;
  }
  startWonder(id) {
    if (!this.canStartWonder(id)) return false;
    this.wonders[id] = { progress: 0, built: false, day: this.day };
    const w = WONDERS.find(x => x.id === id);
    this.pushLog(`Chantier ouvert : ${w.name}. Des années de travail commencent.`, 'tier');
    return true;
  }
  wonderTick() {
    for (const [id, st] of Object.entries(this.wonders)) {
      if (st.built) continue;
      const w = WONDERS.find(x => x.id === id);
      const total = Object.values(w.cost).reduce((a, b) => a + b, 0);
      // le chantier consomme pierre et bois au fil de l'eau, selon les stocks
      let advanced = 0;
      for (const [res, cost] of Object.entries(w.cost)) {
        const daily = Math.min(this.res[res], cost / 900); // ~2,5 ans de chantier
        this.res[res] -= daily;
        advanced += daily;
      }
      st.progress = Math.min(1, st.progress + advanced / total);
      if (st.progress >= 1) {
        st.built = true; st.day = this.day;
        this.pushLog(`MERVEILLE ACHEVÉE : ${w.name} se dresse sur la cité !`, 'tier');
        recordEvent(this, {
          family: 'merveille-' + id, category: 'construction', kind: 'tier', major: true,
          title: `${w.name} est achevée`,
          text: `Après des années de chantier, ${w.name.toLowerCase()} domine la cité de ${this.pop} habitants. ${w.desc} Les générations futures demanderont comment on a pu bâtir cela ; la réponse tiendra en un mot : ensemble.`,
          actors: [], place: w.name.toLowerCase(),
          context: { pop: this.pop, season: this.season(), tier: this.tier.id },
        });
        for (const a of this.agents) a.mood = Math.min(98, a.mood + 6);
      }
    }
  }
  hasWonder(id) { return !!this.wonders?.[id]?.built; }


  era() {
    if (this.has('espace')) return 'Ère spatiale';
    if (this.has('informatique')) return 'Ère de l’information';
    if (this.has('electricite')) return 'Ère électrique';
    if (this.has('vapeur')) return 'Ère industrielle';
    if (this.has('imprimerie')) return 'Ère de l’imprimerie';
    if (this.has('monnaie')) return 'Âge des cités';
    if (this.has('ecriture')) return 'Âge de l’écriture';
    if (this.has('agriculture')) return 'Âge agricole';
    return 'Âge du feu';
  }
  enactRegime(id) {
    if (this.regime || this.pop < 400) return false;
    const REGIMES = {
      republique: 'République', monarchie: 'Monarchie', theocratie: 'Théocratie', commune: 'Commune libre',
    };
    if (!REGIMES[id]) return false;
    this.regime = id;
    this.pushLog(`CONSTITUTION : la cité devient une ${REGIMES[id].toLowerCase()} !`, 'tier');
    recordEvent(this, {
      family: 'constitution', category: 'gouvernance', kind: 'tier', major: true,
      title: `La constitution : ${REGIMES[id]}`,
      text: `Avec ${this.pop} habitants, la cité se donne une constitution et devient une ${REGIMES[id].toLowerCase()}. Ce choix, gravé dans la pierre et dans les esprits, orientera des générations. On ne change pas de régime comme on change de loi.`,
      actors: [], context: { pop: this.pop, season: this.season(), tier: this.tier.id },
    });
    for (const a of this.agents) a.mood = Math.min(98, a.mood + 4);
    return true;
  }


  // Calendrier : bilan annuel et fête des récoltes, le rythme des ans.
  calendarTick() {
    const dayOfYear = this.day % 360;
    if (!this._yearStart) {
      this._yearStart = { pop: this.pop, pieces: this.res.pieces,
        naissances: this.stats.naissances, morts: this.stats.morts, migrants: this.stats.migrants };
    }
    // Fête des récoltes, chaque automne, si la communauté peut se le permettre.
    if (dayOfYear === 205 && this.pop >= 25 && !this.famine && this.res.nourriture > this.pop * 1.2) {
      const name = this.faith ? `la fête de ${this.faith.name}` : 'la fête des récoltes';
      this.res.nourriture -= this.pop * 0.45;
      for (const a of this.agents) a.mood = Math.min(98, a.mood + 3.5);
      recordEvent(this, {
        family: 'fete-recoltes', category: 'peuple', kind: 'joie',
        title: `An ${this.year()} : ${name}`,
        text: `Tables dressées, pain nouveau, danses jusqu’à la nuit : ${name} rassemble ${this.pop} habitants. On y remercie la terre, on y pardonne les querelles de l’année, on y promet de faire mieux.`,
        actors: [], context: { pop: this.pop, season: this.season(), tier: this.tier.id },
      });
    }
    // Bilan de fin d'année, archivé dans la Chronique.
    if (dayOfYear === 359 && this.day > 0) {
      const y = this._yearStart;
      const dPop = this.pop - y.pop;
      const trend = dPop > 0 ? `gagné ${dPop} habitants` : dPop < 0 ? `perdu ${-dPop} habitants` : 'gardé sa population';
      recordEvent(this, {
        family: 'bilan-annuel', category: 'bilan', kind: 'info',
        title: `Bilan de l’an ${this.year()}`,
        text: `La ${this.tier.name.toLowerCase()} a ${trend} (population ${this.pop}), avec ${this.stats.naissances - y.naissances} naissances, ${this.stats.morts - y.morts} morts et ${this.stats.migrants - y.migrants} migrants accueillis. Trésor : ${Math.floor(this.res.pieces)} pièces. Moral moyen : ${Math.round(this.avgMood ?? 50)} %.`,
        actors: [], context: { pop: this.pop, season: this.season(), tier: this.tier.id },
      });
      this._yearStart = { pop: this.pop, pieces: this.res.pieces,
        naissances: this.stats.naissances, morts: this.stats.morts, migrants: this.stats.migrants };
    }
  }


  // Actions civiques : des façons concrètes de dépenser le trésor.
  civicAction(id) {
    const now = this.day;
    this._civic = this._civic || {};
    if (now - (this._civic[id] ?? -9999) < 180) return false;
    const cost = Math.round(25 + this.pop * 0.12);
    if (this.res.pieces < cost) return false;
    if (id === 'fete') {
      this.res.pieces -= cost;
      this.res.nourriture = Math.max(0, this.res.nourriture - this.pop * 0.3);
      for (const a of this.agents) a.mood = Math.min(98, a.mood + 5);
      this.pushLog('Grande fête civique : la cité danse, le trésor trinque.', 'joie');
    } else if (id === 'travaux') {
      this.res.pieces -= cost;
      this.res.bois += 40 + this.pop * 0.1;
      this.res.pierre += 25 + this.pop * 0.06;
      for (const a of this.agents) a.mood = Math.min(98, a.mood + 2);
      this.pushLog('Travaux publics : rues réparées, matériaux stockés, bras occupés.', 'joie');
    } else if (id === 'aide') {
      this.res.pieces -= cost;
      this.res.nourriture += this.pop * 0.9;
      for (const a of this.agents) if (a.wealth < 8) a.mood = Math.min(98, a.mood + 7);
      this.pushLog('Aide exceptionnelle : les plus pauvres mangent à leur faim ce mois-ci.', 'joie');
    } else return false;
    this._civic[id] = now;
    return true;
  }
  // Commerce de ressources avec un voisin, aux prix du moment.
  tradeResource(idx, res, amount) {
    const n = this.neighbors[idx];
    if (!n || !['nourriture', 'bois', 'pierre'].includes(res)) return false;
    const unit = { nourriture: 0.55, bois: 0.4, pierre: 0.65 }[res]
      * this.priceIndex * (1 - Math.max(-40, Math.min(60, n.relation)) / 300);
    if (amount > 0) { // acheter
      const cost = Math.round(amount * unit);
      if (this.res.pieces < cost) return false;
      this.res.pieces -= cost;
      this.res[res] += amount;
    } else { // vendre
      const qty = Math.min(-amount, Math.floor(this.res[res] * 0.5));
      if (qty <= 0) return false;
      this.res[res] -= qty;
      this.res.pieces += Math.round(qty * unit * 0.8);
    }
    n.relation = Math.min(100, n.relation + 1.5);
    return true;
  }


  traditionPool() {
    const ALL = [
      { id: 'grenier-commun', name: 'Grenier commun', icon: '🌾', desc: 'Personne ne mange seul quand d’autres ont faim : famines adoucies, moral +2.' },
      { id: 'fetes-saison', name: 'Fêtes de saison', icon: '🎉', desc: 'Le calendrier est sacré : moral +3 en permanence.' },
      { id: 'artisans-libres', name: 'Artisans libres', icon: '⚒️', desc: 'Les métiers s’organisent en guildes : revenu des artisans et marchands +25 %.' },
      { id: 'accueil', name: 'Terre d’accueil', icon: '🧳', desc: 'Les étrangers sont des voisins qui s’ignorent : migration renforcée.' },
      { id: 'foret-sacree', name: 'Forêt sacrée', icon: '🌳', desc: 'On ne coupe jamais le cœur de la forêt : pollution réduite, moral +2.' },
      { id: 'ecoles-ouvertes', name: 'Écoles ouvertes', icon: '📚', desc: 'Le savoir pour tous : savoir +30 %.' },
      { id: 'garde-civique', name: 'Garde civique', icon: '♜', desc: 'Chaque citoyen veille : agitation réduite.' },
      { id: 'marchands-lointains', name: 'Marchands lointains', icon: '⚖️', desc: 'Les caravanes connaissent la route : commerce +30 %.' },
      { id: 'anciens-conseil', name: 'Conseil des anciens', icon: '🌳', desc: 'Les aînés arbitrent les querelles : rancunes plus rares, moral +2.' },
      { id: 'foi-vecue', name: 'Foi vécue', icon: '✦', desc: 'La foi se vit en actes : fidèles plus heureux, conversion douce.', needsFaith: true },
    ];
    return ALL.filter(t => !this.traditions.includes(t.id) && (!t.needsFaith || this.faith));
  }
  offerTradition() {
    const pool = this.traditionPool();
    if (pool.length < 1) return;
    const choices = [];
    const copy = [...pool];
    while (choices.length < Math.min(3, copy.length)) {
      choices.push(copy.splice(Math.floor(this.rng() * copy.length), 1)[0]);
    }
    this.pendingTradition = { day: this.day, tier: this.tier.name, choices };
  }
  chooseTradition(id) {
    if (!this.pendingTradition) return false;
    const t = this.pendingTradition.choices.find(c => c.id === id);
    if (!t) return false;
    this.traditions.push(id);
    this.pendingTradition = null;
    this.pushLog(`Tradition adoptée : ${t.name}. Elle marquera des générations.`, 'joie');
    recordEvent(this, {
      family: 'tradition-' + id, category: 'gouvernance', kind: 'joie', major: true,
      title: `Tradition : ${t.name.toLowerCase()}`,
      text: `En devenant ${this.tier.name.toLowerCase()}, la communauté choisit ce qu’elle veut transmettre : ${t.name.toLowerCase()}. ${t.desc}`,
      actors: [], context: { pop: this.pop, season: this.season(), tier: this.tier.id },
    });
    return true;
  }
  hasTradition(id) { return this.traditions?.includes(id); }

  foundFaith(name, doctrine) {
    this.faith = { name, doctrine, founded: this.day };
    this.pushLog(`Une foi nouvelle naît : ${name}.`, 'foi');
    if (this.eventState && this.day > 0) recordEvent(this, {
      family: 'fondation-foi', category: 'foi', kind: 'foi', major: true,
      title: `Naissance de ${name}`,
      text: `Une foi nouvelle voit le jour : ${name}. Compassion ${Math.round(doctrine.compassion * 100)} %, rigueur ${Math.round(doctrine.rigueur * 100)} %, prosélytisme ${Math.round(doctrine.proselytisme * 100)} %. Ce que les habitants en feront, nul ne le sait encore.`,
      actors: [], context: { pop: this.pop, season: this.season(), tier: this.tier.id },
    });
  }

  // ---------- boucle principale : 1 jour ----------
  tick() {
    this.day++;
    const L = this.laws;
    const adults = this.agents.filter(a => a.age >= 14 && a.age < 70);
    const workers = adults.filter(a => a.health > 8 && !a.sick);
    this.assignJobs(workers);
    this.produce(workers);
    this.consume();
    this.ageAndHealth();
    this.social();
    this.faithSpread();
    this.researchTick();
    this.economy(workers);
    this.migration();
    this.neighborTick();
    this.wonderTick();
    tickEvents(this);
    this.calendarTick();
    this.checkTier();
    this.moveAgents();
    // population agrégée : croissance logistique douce
    if (this.aggregatePop > 0) {
      const cap = this.housing() * 1.2;
      const room = Math.max(0, cap - this.pop);
      this.aggregatePop += Math.min(room, this.aggregatePop * 0.0012) ;
      if (this.res.nourriture <= 0) this.aggregatePop *= 0.998;
    }
    this.res.nourriture = Math.min(this.res.nourriture, this.foodCap());
    // Stockages bornés : on ne peut pas entasser 400 000 troncs.
    const stockCap = 900 + this.pop * 5 + this.countB('grenier') * 700;
    this.res.bois = Math.min(this.res.bois, stockCap);
    this.res.pierre = Math.min(this.res.pierre, stockCap * 0.8);
    this.res.foi = Math.min(this.res.foi, 400 + this.countB('temple') * 300);
    for (const r of ['bois', 'pierre', 'pieces', 'foi']) this.res[r] = Math.max(0, this.res[r]);
    this.res.savoir = Math.max(0, this.res.savoir);
  }

  assignJobs(workers) {
    const slots = {};
    for (const [type, n] of Object.entries(this.buildingCounts())) {
      const def = BUILDINGS[type];
      if (def.jobs) slots[def.job] = (slots[def.job] || 0) + Math.round(def.jobs * n * (1 + this.tierIdx * 0.4));
    }
    // priorité alimentaire si famine
    const hungry = this.res.nourriture < this.pop * 2;
    const order = hungry
      ? ['agriculteur', 'bucheron', 'tailleur', 'soignant', 'garde', 'pretre', 'enseignant', 'savant', 'marchand', 'artisan', 'ouvrier', 'ingenieur', 'magasinier']
      : ['agriculteur', 'bucheron', 'tailleur', 'artisan', 'marchand', 'enseignant', 'savant', 'soignant', 'pretre', 'garde', 'ouvrier', 'ingenieur', 'magasinier'];
    const pool = [...workers].sort((a, b) => (b.education + b.health) - (a.education + a.health));
    for (const a of this.agents) {
      if (a.age < 14) a.job = 'enfant';
      else if (a.age >= 70) a.job = 'retraite';
    }
    const assigned = new Set();
    let poolIdx = 0;
    const nextWorker = () => { while (poolIdx < pool.length && assigned.has(pool[poolIdx].id)) poolIdx++; return pool[poolIdx]; };
    const remaining = { ...slots };
    const assign = job => {
      const a = nextWorker();
      if (!a || !remaining[job]) return false;
      a.job = job; assigned.add(a.id); remaining[job]--;
      return true;
    };
    // Socle alimentaire calculé sur le besoin réel, pas sur le nombre de fermes :
    // un agriculteur nourrit environ 11 personnes (agriculture comprise).
    const farmersNeeded = Math.ceil(this.pop / (this.has('agriculture') ? 11 : 7) * (hungry ? 1.5 : 1.15));
    const farmTarget = Math.min(remaining['agriculteur'] || 0, farmersNeeded, Math.ceil(pool.length * 0.45));
    for (let i = 0; i < farmTarget; i++) assign('agriculteur');
    // Puis tous les autres métiers, en tourniquet : aucun ne monopolise.
    let progress = true;
    while (progress && assigned.size < pool.length) {
      progress = false;
      for (const job of order) {
        if (job === 'agriculteur') continue;
        if (assign(job)) progress = true;
      }
    }
    // Le surplus retourne aux champs, puis à la cueillette.
    while (assigned.size < pool.length && assign('agriculteur')) { /* champs */ }
    for (const a of pool) if (!assigned.has(a.id)) a.job = 'cueilleur';
  }

  produce(workers) {
    const L = this.laws;
    const hoursFactor = L.heuresTravail / 8;
    const seasonFactor = { Printemps: 1, Été: 1.25, Automne: 1.1, Hiver: 0.58 }[this.season()];
    const droughtFactor = this.drought > 0 ? 0.45 : 1;
    const techProd = (this.has('electricite') ? 1.35 : 1) * (this.has('vapeur') ? 1.3 : 1);
    let food = 0, wood = 0, stone = 0, savoir = 0, pieces = 0, foi = 0;
    for (const a of workers) {
      const skill = 0.7 + a.education * 0.06 + (a.trait === 'travailleur' ? 0.25 : a.trait === 'paresseux' ? -0.25 : 0);
      const base = hoursFactor * skill * techProd;
      switch (a.job) {
        case 'agriculteur': food += 5.2 * base * seasonFactor * droughtFactor * (this.has('agriculture') ? 1.6 : 1); break;
        case 'cueilleur': food += 1.5 * base * seasonFactor * droughtFactor; wood += 0.38 * base; break;
        case 'bucheron': wood += 1.5 * base * (1 - L.environnement / 250); break;
        case 'tailleur': stone += 1.1 * base; break;
        case 'artisan': pieces += 0.85 * base * (this.hasTradition('artisans-libres') ? 1.25 : 1); break;
        case 'marchand': pieces += 1.25 * base * (1 + this.pop / 800) * (this.hasWonder('phare') ? 1.45 : 1) * (this.hasTradition('marchands-lointains') ? 1.3 : 1) * this.priceIndex; break;
        case 'ouvrier': pieces += 1.1 * base; this.pollution += 0.00035; break;
        case 'pretre': foi += 0.5 * base; break;
        case 'enseignant': savoir += 0.95 * base; break;
        case 'savant': savoir += 2.4 * base; break;
        case 'ingenieur': savoir += 0.4 * base; break;
      }
      a.wealth += 0.02 * base * (L.proprietePrivee ? 1 : 0.3) * Math.max(0.05, 1 - a.wealth / 220);
    }
    // savoir diffus : écriture, imprimerie, informatique
    if (this.has('ecriture')) savoir *= 1.5;
    if (this.has('imprimerie')) savoir *= 2;
    if (this.has('informatique')) savoir *= 2;
    savoir += this.pop * 0.0012 * (this.has('ecriture') ? 1 : 0.2);
    if (this.hasWonder('bibliotheque')) savoir *= 1.6;
    if (this.hasWonder('observatoire')) savoir *= 1.8;
    if (this.hasTradition('ecoles-ouvertes')) savoir *= 1.3;
    this.res.nourriture += food; this.res.bois += wood; this.res.pierre += stone;
    this.res.savoir += savoir; this.res.foi += foi;
    this._privateIncome = pieces; // revenu privé : seul l'impôt nourrit le trésor
    this.pollution = Math.max(0, this.pollution * (this.hasTradition('foret-sacree') ? 0.985 : 0.995) - L.environnement * 0.00004);
    this._prod = { food, wood, stone, savoir, pieces };
  }

  consume() {
    const need = this.pop * (this.laws.rationnement ? 0.42 : 0.62);
    const eaten = Math.min(this.res.nourriture, need);
    this.res.nourriture -= eaten;
    this.famine = eaten < need * 0.85;
    // pertes de stockage
    this.res.nourriture *= this.has('poterie') ? 0.999 : 0.996;
  }

  ageAndHealth() {
    const clinics = this.countB('clinique');
    const careRatio = Math.min(1, clinics * 120 / Math.max(1, this.pop));
    const aqueduct = this.countB('aqueduc') > 0;
    const dead = [];
    for (const a of this.agents) {
      a.age += 1 / 360;
      a.hunger = Math.max(0, Math.min(100, a.hunger + (this.famine ? -2.2 : 4) + this.rand(-1, 1)));
      a.energy = Math.max(0, Math.min(100, a.energy + (this.laws.heuresTravail > 10 ? -2.5 : 1.5)));
      // maladie
      if (!a.sick && this.rng() < (this.epidemic > 0 ? 0.0035 : 0.0004) * (aqueduct ? 0.5 : 1)) a.sick = this.rand(4, 12);
      if (a.sick > 0) {
        a.sick = Math.max(0, a.sick - 1 - careRatio * 2 - (this.laws.santeGratuite ? 0.5 : 0));
        a.health -= 0.42 * (1 - careRatio * 0.7);
      } else {
        a.health += (a.hunger > 40 ? 0.3 : -0.45) + (aqueduct ? 0.1 : 0) - Math.min(0.35, this.pollution * 0.08);
      }
      if (a.age > 55) a.health -= (a.age - 55) * 0.012 * (this.has('medecineModerne') ? 0.55 : 1);
      a.health = Math.max(0, Math.min(100, a.health));
      // éducation des enfants
      if (a.age >= 5 && a.age < 16) {
        const schools = this.countB('ecole');
        if (schools > 0 || this.laws.ecoleObligatoire) a.education = Math.min(10, a.education + 0.004 * (schools ? 1 : 0.4));
      }
      const deathP = a.health <= 0 ? 1 : (a.age > 75 ? 0.0022 : a.age > 60 ? 0.0005 : 0.00004) * (this.has('medecineModerne') ? 0.6 : 1);
      if (this.rng() < deathP) dead.push(a);
    }
    if (dead.length) {
      const byId = new Map(this.agents.map(x => [x.id, x]));
      for (const d of dead) {
        this.stats.morts++;
        if (this.agents.length < 60) this.pushLog(`${d.name} s'est éteint à ${Math.floor(d.age)} ans.`, 'mort');
        const p = byId.get(d.partner);
        if (p) p.partner = null;
      }
    }
    if (dead.length) {
      const ids = new Set(dead.map(d => d.id));
      this.agents = this.agents.filter(a => !ids.has(a.id));
    }
  }

  social() {
    const L = this.laws;
    const housingRatio = Math.min(1, this.housing() / Math.max(1, this.pop));
    const guards = this.agents.filter(a => a.job === 'garde').length;
    const security = Math.min(1, guards * 60 / Math.max(1, this.pop) + 0.25);
    // humeur moyenne -> agitation
    let moodSum = 0;
    for (const a of this.agents) {
      a.social = Math.max(0, Math.min(100, a.social + this.rand(-1.5, 1.8)));
      a.meaning = Math.max(0, Math.min(100, a.meaning + (a.faith ? 0.35 : -0.12) + (a.job !== 'sans' && a.job !== 'cueilleur' ? 0.15 : 0)));
      let target = 52
        + (a.hunger - 55) * 0.28 + (a.energy - 55) * 0.12 + (a.social - 55) * 0.1 + (a.meaning - 50) * 0.14
        + (housingRatio - 0.7) * 22
        - L.taxes * 0.38
        - (L.heuresTravail - 8) * 2.2
        + L.aideSociale * 0.12 * (this._aidFunded ?? 1)
        + (L.liberteCulte ? 3 : (a.faith === this.faith?.name ? 4 : -12))
        + (this.hasWonder('cathedrale') && a.faith ? 5 : 0)
        + (this.regime === 'republique' ? 3 : this.regime === 'commune' ? 4 : 0)
        + (this.regime === 'theocratie' ? (a.faith ? 6 : -7) : 0)
        + (this.regime === 'monarchie' && a.trait === 'rebelle' ? -6 : 0)
        + (this.hasTradition('fetes-saison') ? 3 : 0)
        + (this.hasTradition('grenier-commun') ? 2 : 0)
        + (this.hasTradition('foret-sacree') ? 2 : 0)
        + (this.hasTradition('anciens-conseil') ? 2 : 0)
        + (this.hasTradition('foi-vecue') && a.faith ? 4 : 0)
        + (a.trait === 'rebelle' ? -L.taxes * 0.25 : 0)
        - Math.min(18, this.pollution * 3)
        - (this.famine ? 18 : 0)
        + (this.pop < 25 ? (25 - this.pop) * 0.45 : 0) // espoir des débuts
        - (this._deficit && this.pop >= 150 ? 2.5 : 0) // services publics en faillite
        + eventModifier(this, 'mood');
      a.mood += (Math.max(2, Math.min(98, target)) - a.mood) * 0.06;
      moodSum += a.mood;
    }
    this.avgMood = this.agents.length ? moodSum / this.agents.length : 50;
    if (this.day % 10 === 0 || this._angriest === undefined) {
      const big = this.pop >= 80 ? this.factions().filter(f => f.members >= this.pop * 0.05) : [];
      this._angriest = big.length ? Math.min(...big.map(f => f.sat)) : 60;
    }
    const angriest = this._angriest;
    this.unrest = Math.max(0, Math.min(100,
      (55 - this.avgMood) * 1.7 + Math.max(0, L.taxes - 22) * 1.15
      + (L.heuresTravail - 9) * 4 - security * 16 - (this.faith ? 4 : 0)
      + (this.famine ? 16 : 0) + Math.max(0, 32 - angriest) * 0.3 - (this.hasWonder('palais') ? 7 : 0) - (this.hasTradition('garde-civique') ? 6 : 0) + eventModifier(this, 'unrest')));
    // crime
    if (this.rng() < this.unrest / 9000 && this.pop > 40) {
      this.stats.crimes++;
      const loss = Math.min(this.res.pieces, this.rand(3, 25));
      this.res.pieces -= loss;
      if (this.rng() < 0.3) this.pushLog('Un vol secoue la communauté. La garde est réclamée.', 'alerte');
    }
    // révolte
    if (this.unrest > 62 && this.rng() < 0.025) {
      this.stats.revoltes++;
      const loss = this.res.pieces * 0.25;
      this.res.pieces -= loss;
      this.laws.taxes = Math.max(0, this.laws.taxes - 5);
      this.pushLog('RÉVOLTE ! Le peuple exige moins de taxes. Le taux baisse de 5 points.', 'alerte');
    }
    // couples et naissances
    const singles = this.agents.filter(a => !a.partner && a.age >= 17 && a.age < 45);
    for (let i = 0; i + 1 < singles.length; i += 2) {
      if (this.rng() < 0.012) {
        singles[i].partner = singles[i + 1].id; singles[i + 1].partner = singles[i].id;
        singles[i].partnerSince = this.day; singles[i + 1].partnerSince = this.day;
      }
    }
    const room = this.housing() - this.pop;
    const byId = new Map(this.agents.map(x => [x.id, x]));
    for (const a of this.agents) {
      if (a.sex !== 'f' || !a.partner || a.age < 18 || a.age > 42) continue;
      const partner = byId.get(a.partner);
      if (!partner) continue;
      if (this.day - (a.lastBirth ?? -9999) < 900) continue; // espacement des naissances
      const childShare = this.agents.filter(x => x.age < 14).length / Math.max(1, this.agents.length);
      let p = 0.0016 * (room > 0 ? 1.5 : 0.35) * (this.famine ? 0.3 : 1) * (0.55 + a.mood / 90)
        * (this.pop < 30 ? 1.7 : 1)
        * Math.max(0.12, 1.15 - childShare * 1.9)          // pyramide des âges réaliste
        * Math.max(0.25, 1 - a.children * 0.16);           // familles nombreuses plus rares
      if (this.rng() < p) {
        const baby = this.spawn(0, null, a.name.split(' ').slice(1).join(' '));
        a.children++; partner.children++; a.lastBirth = this.day;
        this.stats.naissances++;
        if (this.pop < 80) this.pushLog(`Naissance : ${baby.name} rejoint la colonie.`, 'joie');
      }
    }
  }

  faithSpread() {
    if (!this.faith) {
      // prophète émergent
      if (this.pop >= 30 && this.rng() < 0.0012) {
        const names = ['Culte de l’Aube', 'Voie des Ancêtres', 'Église du Fleuve', 'Ordre du Soleil Levant', 'Foi des Étoiles'];
        this.foundFaith(this.pick(names), { compassion: this.rand(0.2, 0.9), rigueur: this.rand(0.2, 0.9), proselytisme: this.rand(0.3, 0.95) });
        this.pushLog('Un prophète parcourt les rues et prêche une foi nouvelle.', 'foi');
      }
      return;
    }
    const temples = this.countB('temple');
    const d = this.faith.doctrine;
    let p = 0.00035 + temples * 0.0006 + d.proselytisme * 0.0008;
    if (this.has('imprimerie')) p *= 1.8;
    if (this.laws.religionEtat) p *= 2.2;
    if (this.regime === 'theocratie') p *= 1.8;
    if (!this.laws.liberteCulte) p *= 1.6;
    for (const a of this.agents) {
      if (!a.faith && this.rng() < p * (a.trait === 'pieux' ? 2.2 : a.trait === 'sceptique' ? 0.25 : 1)) {
        a.faith = this.faith.name;
      }
      if (a.faith && this.rng() < (a.trait === 'sceptique' ? 0.0012 : 0.00012)) a.faith = null;
    }
    this.faithShare = this.agents.length ? this.agents.filter(a => a.faith).length / this.agents.length : 0;
  }

  researchTick() {
    if (!this.research) return;
    const tech = TECHS.find(t => t.id === this.research);
    if (!tech) { this.research = null; return; }
    if (this.res.savoir >= tech.cost) {
      this.res.savoir -= tech.cost;
      this.techs.add(tech.id);
      this.research = null;
      this.pushLog(`Découverte : ${tech.name} !`, 'tech');
      recordEvent(this, {
        family: 'decouverte-' + tech.id, category: 'savoir', kind: 'tech', major: tech.era >= 3,
        title: `Découverte : ${tech.name.toLowerCase()}`,
        text: `${tech.desc} En l’an ${this.year()}, avec ${this.pop} habitants, la communauté franchit un seuil dont elle ne mesurera les effets que dans des années.`,
        actors: [], context: { pop: this.pop, season: this.season(), tier: this.tier.id },
      });
    }
  }
  startResearch(id) {
    const t = TECHS.find(x => x.id === id);
    if (!t || this.techs.has(id)) return false;
    this.research = id;
    return true;
  }

  economy(workers) {
    // Prix du marché : la rareté fait grimper les prix, l'abondance les calme.
    const foodDays = this.pop ? this.res.nourriture / (this.pop * 0.62) : 60;
    const scarcity = Math.max(0, Math.min(1.2, (24 - foodDays) / 24));
    this.priceIndex = Math.max(0.65, Math.min(2.4, 1 + scarcity * 0.9 + (this.drought > 0 ? 0.25 : 0)));
    const L = this.laws;
    // Impôt : prélevé sur le revenu privé (artisans, marchands, ouvriers)
    // et, faiblement, sur le travail en nature. Sans monnaie, la collecte
    // est inefficace : on paie en grain, en corvées, en promesses.
    const taxBase = (this._privateIncome || 0) + workers.length * 0.055;
    const efficiency = (this.has('monnaie') ? 1 : 0.4) / (1 + Math.max(0, L.taxes - 25) * 0.035); // évasion fiscale
    const collected = taxBase * (L.taxes / 100) * efficiency * 2.3 * (this.regime === 'monarchie' ? 1.3 : this.regime === 'commune' ? 0.75 : 1);
    this.res.pieces += collected;
    // Dépenses publiques : entretien des bâtiments et services.
    const UPKEEP = { hutte: 0, maison: 0.004, immeuble: 0.03, ferme: 0.006, bucheron: 0.004,
      carriere: 0.006, temple: 0.03, ecole: 0.05, clinique: 0.06, marche: 0.02, atelier: 0.015,
      garde: 0.05, grenier: 0.01, aqueduc: 0.09, universite: 0.16, usine: 0.12, spatioport: 0.8 };
    let upkeep = 0;
    for (const [type, n] of Object.entries(this.buildingCounts())) upkeep += (UPKEEP[type] || 0.01) * n;
    upkeep *= (this.has('informatique') ? 0.65 : 1) * 0.38;
    // Aide sociale : redistribution réelle, en pièces puis en nourriture.
    const aid = Math.min(this.res.pieces, this.pop * 0.0035 * (L.aideSociale / 50));
    // Services gratuits : ils coûtent, c'est le prix des droits.
    const services = (L.santeGratuite ? this.pop * 0.0016 : 0)
      + (L.ecoleObligatoire ? this.agents.filter(a => a.age >= 5 && a.age < 16).length * 0.006 : 0)
      + (L.religionEtat && this.faith ? this.countB('temple') * 0.02 : 0);
    const expenses = upkeep + aid + services;
    const paid = Math.min(this.res.pieces, expenses);
    this.res.pieces -= paid;
    this._deficit = expenses > paid + 0.01; // trésor vide : services dégradés
    this._aidFunded = expenses > 0 ? Math.min(1, paid / expenses) : 1;
    if (aid > 0 && !this._deficit) this.res.nourriture += aid * 0.55;
    this._taxDay = collected;
    this._expenseDay = expenses;
    this._upkeepDay = upkeep;
  }

  migration() {
    const room = this.housing() - this.pop;
    if (room <= 0) return;
    if (this.res.nourriture < this.pop * 3) return;
    const attract = (this.avgMood - 48) / 50 + (this.laws.immigration - 50) / 90 + (this.famine ? -1.2 : 0.25)
      + (this.pop < 20 ? 0.55 : 0) + (this.hasWonder('phare') ? 0.35 : 0) + (this.hasTradition('accueil') ? 0.4 : 0);
    if (attract > 0 && this.rng() < attract * 0.022 * Math.min(3, this.pop / 60 + 0.4)) {
      const n = Math.min(room, 1 + Math.floor(this.rng() * Math.min(5, this.pop / 60 + 1)));
      for (let i = 0; i < n; i++) this.spawn(Math.floor(this.rand(16, 45)));
      this.stats.migrants += n;
      if (this.pop < 300) this.pushLog(`${n} migrant${n > 1 ? 's' : ''} rejoignent la colonie, attirés par sa réputation.`, 'joie');
    }
    // émigration si malheur
    if (this.avgMood < 34 && this.pop > 12 && this.rng() < 0.02) {
      const idx = Math.floor(this.rng() * this.agents.length);
      const [gone] = this.agents.splice(idx, 1);
      this.pushLog(`${gone.name} quitte la colonie, déçu par les conditions de vie.`, 'alerte');
    }
  }

  // Les événements vivent dans src/events.js (moteur procédural contextuel).
  resolveEvent(choiceId) { return resolvePendingEvent(this, choiceId); }
  get pendingEvent() { return this.eventState?.pending || null; }
  get chronicle() { return this.eventState?.chronicle || []; }

  checkTier() {
    while (this.tierIdx < TIERS.length - 1 && this.pop >= TIERS[this.tierIdx + 1].pop) {
      this.tierIdx++;
      this.pushLog(`ÉCHELLE SUPÉRIEURE : votre ${TIERS[this.tierIdx - 1].name.toLowerCase()} devient une ${this.tier.name.toLowerCase()} ! ${this.tier.desc}`, 'tier');
      recordEvent(this, {
        family: 'echelle-' + this.tier.id, category: 'gouvernance', kind: 'tier', major: true,
        title: `De ${TIERS[this.tierIdx - 1].name.toLowerCase()} à ${this.tier.name.toLowerCase()}`,
        text: `Avec ${this.pop} habitants en l’an ${this.year()}, la communauté change d’échelle. ${this.tier.desc} Ce qui fonctionnait pour quelques familles ne suffira plus : il faudra des institutions.`,
        actors: [], context: { pop: this.pop, season: this.season(), tier: this.tier.id },
      });
      this.res.pieces += 50 * this.tierIdx;
      if (this.tier.id === 'planete') this.victory = true;
      else this.offerTradition();
    }
  }

  moveAgents() {
    // positions cibles : lieu de travail le jour, maison le soir (géré visuellement)
    let homes = null, workByJob = null;
    for (const a of this.agents) {
      if (a.wait > 0) { a.wait--; continue; }
      const dx = a.tx - a.x, dy = a.ty - a.y;
      const d = Math.hypot(dx, dy);
      if (d < 0.008) {
        a.wait = Math.floor(this.rand(20, 160));
        if (!homes) {
          homes = this.buildings.filter(b => BUILDINGS[b.type].housing);
          workByJob = {};
          for (const b of this.buildings) {
            const job = BUILDINGS[b.type].job;
            if (job) (workByJob[job] ||= []).push(b);
          }
        }
        const work = workByJob[a.job] || [];
        const dest = (work.length && this.rng() < 0.6) ? this.pick(work) : (homes.length ? this.pick(homes) : null);
        if (dest) { a.tx = dest.x + this.rand(-0.055, 0.055); a.ty = dest.y + this.rand(-0.05, 0.05); }
        else { a.tx = this.rand(0.7, 1.3); a.ty = this.rand(0.72, 1.34); }
      } else {
        const sp = 0.0034 * (a.age < 14 ? 1.5 : 1);
        a.x += (dx / d) * sp; a.y += (dy / d) * sp;
      }
    }
  }

  // ---------- sérialisation ----------
  serialize() {
    return JSON.stringify({
      day: this.day, res: this.res, agents: this.agents, buildings: this.buildings,
      techs: [...this.techs], research: this.research, laws: this.laws, faith: this.faith,
      log: this.log.slice(0, 40), stats: this.stats, aggregatePop: this.aggregatePop,
      unrest: this.unrest, pollution: this.pollution, tierIdx: this.tierIdx, nextId,
      eventState: this.eventState, drought: this.drought, epidemic: this.epidemic, epidemicName: this.epidemicName,
      neighbors: this.neighbors, districts: this.districts, wonders: this.wonders,
      worldVersion: WORLD_VERSION, worldSeed: this.worldSeed, seed: this.seed,
      regime: this.regime, storyteller: this.storyteller, victory: this.victory, yearStart: this._yearStart, civic: this._civic || {},
      traditions: this.traditions, pendingTradition: this.pendingTradition,
    });
  }
  static deserialize(json) {
    const d = JSON.parse(json);
    const s = new Sim(999);
    Object.assign(s, d);
    s.techs = new Set(d.techs);
    // Sauvegardes antérieures au moteur d'événements : état frais, rien ne casse.
    if (!s.eventState || !s.eventState.memory) s.eventState = createEventState();
    s.drought = d.drought || 0; s.epidemic = d.epidemic || 0; s.epidemicName = d.epidemicName || null;
    if (!s.neighbors) s.neighbors = s.makeNeighbors();
    // Migration carte élargie : les sauvegardes d'avant worldVersion vivaient
    // en 0..1 ; on translate tout de +0,5 (la ville se retrouve au centre du
    // monde 0..2), puis on relocalise proprement les chevauchements hérités
    // de l'ancien placement libre. Aucun bâtiment ni habitant n'est perdu.
    s.worldSeed = d.worldSeed ?? d.seed ?? 424242;
    s.seed = d.seed ?? s.worldSeed;
    if ((d.worldVersion || 1) < WORLD_VERSION) {
      for (const b of s.buildings || []) { b.x += 0.5; b.y += 0.5; }
      for (const a of s.agents || []) { a.x += 0.5; a.y += 0.5; a.tx = (a.tx ?? a.x - 0.5) + 0.5; a.ty = (a.ty ?? a.y - 0.5) + 0.5; }
      for (const n of s.neighbors || []) if (n.x === undefined) { n.x = 0.42; n.y = 0.42; }
      s.worldVersion = WORLD_VERSION;
      const moved = s.repairBuildingPlacement();
      s.migrationReport = { fromVersion: d.worldVersion || 1, relocated: moved };
      if (moved > 0) s.pushLog(`La carte s’élargit : ${moved} bâtiment${moved > 1 ? 's ont' : ' a'} été relocalisé${moved > 1 ? 's' : ''} pour dégager les chevauchements.`, 'info');
    } else {
      s.worldVersion = WORLD_VERSION;
      s.repairBuildingPlacement();
    }
    for (const n of s.neighbors || []) if (n.x === undefined) { n.x = 0.42; n.y = 0.42; }
    if (s.districts === undefined) s.districts = null;
    if (!s.wonders) s.wonders = {};
    if (s.regime === undefined) s.regime = null;
    if (!s.storyteller) s.storyteller = 1;
    s.victory = !!d.victory; s._yearStart = d.yearStart || null; s._civic = d.civic || {};
    s.traditions = d.traditions || []; s.pendingTradition = d.pendingTradition || null;
    nextId = d.nextId || 100000;
    return s;
  }
}
