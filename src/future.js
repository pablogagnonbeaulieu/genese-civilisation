// GENÈSE — Phase 6 « Futur » (points 10, 27, 28, 29).
// Module pur : définitions et générateurs déterministes. L'état vivant est
// dans sim.js (this.future), comme living/people/politics/economy.

export const URBAN_FORMS = {
  tour_ciel: {
    icon: '🏙️', name: 'Tour du ciel', housing: 240, jobs: 28, job: 'ingenieur',
    service: 'commerce', serviceCap: 180, energy: 18, morale: 0.012,
    risk: 'ascenseurs, vent et entretien vertical', specialty: 'commerce',
  },
  dome_climatique: {
    icon: '🔮', name: 'Dôme climatique', housing: 180, jobs: 22, job: 'ingenieur',
    service: 'eau', serviceCap: 260, energy: 24, morale: 0.02,
    risk: 'panne de régulation et dépendance énergétique', specialty: 'santé',
  },
  cite_souterraine: {
    icon: '⛏️', name: 'Cité souterraine', housing: 210, jobs: 30, job: 'mineur',
    service: 'securite', serviceCap: 220, energy: 14, morale: -0.006,
    risk: 'air recyclé, moral fragile sans parcs', specialty: 'minerai',
  },
  ville_flottante: {
    icon: '🌊', name: 'Ville flottante', housing: 170, jobs: 24, job: 'marchand',
    service: 'commerce', serviceCap: 190, energy: 16, morale: 0.016,
    risk: 'tempêtes et coque à entretenir', specialty: 'commerce',
  },
};

export const MISSION_TYPES = {
  satellite: {
    icon: '🛰️', name: 'Satellite de chronique', days: 18, risk: 0.06,
    cost: { pieces: 900, metal: 35, produits: 20 }, tech: 'espace',
    desc: 'Météo, cartes et communications : les catastrophes se voient venir.',
  },
  station: {
    icon: '🛸', name: 'Station orbitale', days: 120, risk: 0.1,
    cost: { pieces: 4200, metal: 160, produits: 90 }, tech: 'espace', needs: 'satellite',
    desc: 'Un village en orbite : recherche, remèdes et prestige.',
  },
  lune: {
    icon: '🌕', name: 'Base lunaire', days: 240, risk: 0.14,
    cost: { pieces: 9000, metal: 320, produits: 180 }, tech: 'propulsion', needs: 'station',
    desc: 'Première colonie hors-planète, zoomable et contributive.',
  },
  sonde: {
    icon: '📡', name: 'Sonde interplanétaire', days: 300, risk: 0.12,
    cost: { pieces: 6500, metal: 220, produits: 140 }, tech: 'propulsion', needs: 'satellite',
    desc: 'Cartographier les planètes sœurs avant de les habiter.',
  },
  colonie_planetaire: {
    icon: '🪐', name: 'Colonie planétaire', days: 720, risk: 0.18,
    cost: { pieces: 22000, metal: 700, produits: 420 }, tech: 'propulsion', needs: 'sonde',
    desc: 'Fonder une ville sur une autre planète, contributive et zoomable.',
  },
};

export const AI_LEVELS = [
  { name: 'Aucune', help: 0, risk: 0 },
  { name: 'Conseillère', help: 0.04, risk: 0.12 },
  { name: 'Gestionnaire', help: 0.09, risk: 0.3 },
  { name: 'Souveraine assistée', help: 0.15, risk: 0.55 },
];

export const AI_POLICIES = {
  garde_fous: { icon: '🛡️', name: 'Garde-fous stricts', riskMult: 0.45, helpMult: 0.82,
    desc: 'Audit humain, coupure possible : aide réduite, risque contenu.' },
  equilibre: { icon: '⚖️', name: 'Équilibre', riskMult: 1, helpMult: 1,
    desc: 'L’IA propose, les humains tranchent les décisions majeures.' },
  autonomie: { icon: '🚀', name: 'Autonomie large', riskMult: 1.65, helpMult: 1.22,
    desc: 'Vitesse maximale, mais la dérive d’alignement guette.' },
};

export const TRANSHUMAN_POLICIES = {
  encadre: { icon: '🏥', name: 'Santé publique encadrée', costMult: 1, inequality: 0.25, morale: 0.01,
    desc: 'Accès selon besoin médical : inégalités contenues, coût public.' },
  marche: { icon: '💎', name: 'Marché libre', costMult: 0.55, inequality: 1, morale: -0.012,
    desc: 'Les riches vivent plus longtemps : efficace, mais la rue gronde.' },
  interdit: { icon: '🚫', name: 'Interdiction', costMult: 0, inequality: 0.45, morale: -0.006,
    desc: 'Aucune augmentation officielle ; un marché noir discret persiste.' },
};

export const AUGMENTATIONS = {
  longevite: { icon: '🧬', name: 'Thérapie de longévité', years: 35, cost: 900,
    desc: 'Vieillissement ralenti : le notable traverse les décennies.' },
  cognition: { icon: '🧠', name: 'Interface cognitive', years: 12, cost: 650,
    desc: 'Mémoire et calcul augmentés : talents renforcés.' },
  corps: { icon: '🦾', name: 'Corps renforcé', years: 18, cost: 750,
    desc: 'Santé, force et résistance aux maladies.' },
};

function hashSeed(text) {
  let h = 2166136261;
  const s = String(text || 'genese');
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
function rngFrom(seed) {
  let a = seed >>> 0 || 1;
  return () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const pick = (rng, arr) => arr[Math.floor(rng() * arr.length) % arr.length];

const BODY_A = ['Aurel', 'Brume', 'Cendre', 'Dune', 'Éclat', 'Foudre', 'Givre', 'Halo', 'Ivoire', 'Jade', 'Karn', 'Lumen', 'Mire', 'Nacre', 'Ondine', 'Poussière', 'Quartz', 'Rive', 'Sable', 'Toundra', 'Vesper', 'Zéphyr'];
const BODY_B = ['prime', 'seconde', 'lointaine', 'silencieuse', 'rouge', 'pâle', 'profonde', 'jardinière', 'de fer', 'de glace', 'des marées', 'des vents', 'des cendres', 'des aurores'];
const STAR_A = ['Soleil', 'Astre', 'Fournaise', 'Lampe', 'Cœur', 'Veilleur'];
const STAR_B = ['de la chronique', 'des fondateurs', 'du premier matin', 'des marées', 'de Kali', 'des veilleurs'];

// Système solaire déterministe par graine : étoile, lune, 4-6 planètes sœurs.
// Architecture multi-planètes : chaque corps est un lieu potentiel stable.
export function solarSystem(seedText) {
  const rng = rngFrom(hashSeed('systeme:' + seedText));
  const used = new Set();
  const bodyName = () => {
    for (let i = 0; i < 40; i++) {
      const n = `${pick(rng, BODY_A)} ${pick(rng, BODY_B)}`;
      if (!used.has(n)) { used.add(n); return n; }
    }
    return `Monde ${used.size + 1}`;
  };
  const star = { id: 'etoile', kind: 'etoile', name: `${pick(rng, STAR_A)} ${pick(rng, STAR_B)}`,
    color: pick(rng, ['#ffd166', '#ffb35c', '#fff3b0', '#ff9e6d']), orbit: 0, size: 1 };
  const moon = { id: 'lune', kind: 'lune', name: bodyName(), color: '#cfd6da',
    orbit: 0.16, size: 0.32, habitability: 0.32, resources: { metal: 1.25, savoir: 1.15, produits: 0.8 },
    temp: '−120 °C la nuit', note: 'Régolithe riche, gravité douce, ciel noir en plein jour.' };
  const kinds = [
    { kind: 'desert', color: '#d9a066', habitability: 0.46, temp: 'chaud et sec', note: 'Canyons, tempêtes de sable, minerais affleurants.', resources: { metal: 1.45, produits: 0.9, savoir: 1.05 } },
    { kind: 'ocean', color: '#5aa7c7', habitability: 0.72, temp: 'humide et doux', note: 'Océan global, archipels, remèdes marins inconnus.', resources: { metal: 0.8, produits: 1.35, savoir: 1.2 } },
    { kind: 'glace', color: '#b8d8e8', habitability: 0.4, temp: 'glacial', note: 'Banquises, geysers, filons sous la glace.', resources: { metal: 1.2, produits: 0.75, savoir: 1.3 } },
    { kind: 'jungle', color: '#69a85e', habitability: 0.78, temp: 'chaud et vivant', note: 'Forêts immenses, faune étrangère, sols généreux.', resources: { metal: 0.7, produits: 1.25, savoir: 1.35 } },
    { kind: 'volcan', color: '#8a5a4a', habitability: 0.36, temp: 'brûlant par endroits', note: 'Laves, soufre, métaux rares en surface.', resources: { metal: 1.7, produits: 1.0, savoir: 1.1 } },
    { kind: 'steppe', color: '#c9b458', habitability: 0.64, temp: 'venteux', note: 'Plaines sans fin, vents constants, ciel immense.', resources: { metal: 1.0, produits: 1.15, savoir: 1.0 } },
  ];
  const count = 4 + Math.floor(rng() * 3); // 4..6
  const shuffled = [...kinds].sort(() => rng() - 0.5).slice(0, count)
    .sort((a, b) => a.habitability - b.habitability);
  const planets = shuffled.map((k, i) => ({
    id: 'planete-' + (i + 1), kind: k.kind, name: bodyName(), color: k.color,
    orbit: 0.34 + i * (0.62 / Math.max(1, count - 1)) + rng() * 0.03,
    size: 0.55 + rng() * 0.55, habitability: k.habitability, resources: k.resources,
    temp: k.temp, note: k.note, angle: i * 2.399963 + rng() * 0.55, // angle d'or : planètes étalées, étiquettes lisibles
  }));
  return { star, home: { id: 'maison', kind: 'maison', name: 'Planète mère', color: '#7fc8e8', orbit: 0.24, size: 0.72, habitability: 1 },
    moon, planets };
}

export function aiName(seedText, cultureName = '') {
  const rng = rngFrom(hashSeed('ia:' + seedText + ':' + cultureName));
  const a = ['Oracle', 'Veilleur', 'Archiviste', 'Semeur', 'Tisserand', 'Phare', 'Cartographe', 'Jardinier'];
  const b = ['des chroniques', 'des marées', 'du peuple', 'des saisons', 'des lignées', 'des ports', 'des étoiles', 'des récoltes'];
  return `${pick(rng, a)} ${pick(rng, b)}`;
}

export function futureRoll(seedText, salt) {
  return rngFrom(hashSeed(`futur:${seedText}:${salt}`))();
}
