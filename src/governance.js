// GENÈSE — gouvernance planétaire (chantier DA hybride B, 2027-01-01).
// Module pur : définitions des budgets, ères de pays, grands projets et
// mandats. L'état et les effets vivent dans sim.js ; aucun DOM ici.

export const BUDGET_DOMAINS = {
  logement: { name: 'Logement', icon: '🏠', color: '#ff8a3d', share: 17,
    desc: 'Quartiers, densification et toits pour les nouvelles familles.',
    effect: 'Capacité de logement et croissance urbaine', buildings: ['maison', 'immeuble', 'parc'] },
  nourriture: { name: 'Nourriture', icon: '🌾', color: '#f2a81d', share: 16,
    desc: 'Fermes, greniers et réserves pour traverser les hivers.',
    effect: 'Production alimentaire et jours de réserves', buildings: ['ferme', 'grenier', 'marche'] },
  education: { name: 'Éducation', icon: '🎓', color: '#8b5cf6', share: 12,
    desc: 'Écoles, universités et alphabétisation du pays.',
    effect: 'Savoir, mobilité et recherche', buildings: ['ecole', 'universite', 'laboratoire'] },
  sante: { name: 'Santé', icon: '✚', color: '#ef5d7a', share: 12,
    desc: 'Cliniques, eau propre et prévention des épidémies.',
    effect: 'Mortalité, épidémies et moral', buildings: ['clinique', 'aqueduc', 'parc'] },
  culture: { name: 'Culture', icon: '🎭', color: '#d946ef', share: 10,
    desc: 'Théâtres, temples, fêtes et identité commune.',
    effect: 'Moral, cohésion et prestige', buildings: ['theatre', 'temple', 'parc'] },
  defense: { name: 'Défense', icon: '🛡️', color: '#64748b', share: 10,
    desc: 'Gardes, frontières et armées prêtes sans vivre en guerre.',
    effect: 'Sécurité, frontières et dissuasion', buildings: ['garde', 'atelier'] },
  recherche: { name: 'Recherche', icon: '🔬', color: '#38bdf8', share: 11,
    desc: 'Laboratoires, prodiges et technologies de la prochaine ère.',
    effect: 'Vitesse de recherche et découvertes', buildings: ['laboratoire', 'universite', 'ecole'] },
  infrastructures: { name: 'Infrastructures', icon: '🛣️', color: '#22c55e', share: 12,
    desc: 'Routes, ports, aqueducs et lignes entre les villes.',
    effect: 'Commerce, eau, énergie et cohésion du territoire', buildings: ['marche', 'entrepot', 'aqueduc'] },
};

export const COUNTRY_ERAS = [
  { id: 'royaume', name: 'Royaume naissant', pop: 0, icon: '👑',
    desc: 'Un pays de 10 000 âmes : capitale, bourgs, frontières et voisins.',
    lever: 'Budgets nationaux' },
  { id: 'nation', name: 'Nation', pop: 250000, icon: '🏛️',
    desc: 'Des provinces, des compagnies et une voix sur le continent.',
    lever: 'Budgets régionaux' },
  { id: 'continentale', name: 'Puissance continentale', pop: 5000000, icon: '🗺️',
    desc: 'Le continent se gouverne comme un seul territoire vivant.',
    lever: 'Budgets continentaux' },
  { id: 'planetaire', name: 'Civilisation planétaire', pop: 100000000, icon: '🌍',
    desc: 'Cent millions d’habitants, une planète, des colonies au-delà.',
    lever: 'Budgets planétaires' },
  { id: 'systeme', name: 'Civilisation du système', pop: 400000000, icon: '🪐',
    desc: 'Plusieurs mondes habités sous une même chronique.',
    lever: 'Budgets interplanétaires' },
];

export function countryEraForPop(pop) {
  let idx = 0;
  COUNTRY_ERAS.forEach((era, i) => { if (pop >= era.pop) idx = i; });
  return { ...COUNTRY_ERAS[idx], idx, next: COUNTRY_ERAS[idx + 1] || null };
}

export function normalizeBudgets(input = {}) {
  const out = {};
  let total = 0;
  for (const [id, def] of Object.entries(BUDGET_DOMAINS)) {
    const v = Number.isFinite(input?.[id]) ? Math.max(0, Math.min(60, input[id])) : def.share;
    out[id] = v; total += v;
  }
  if (total <= 0) {
    for (const [id, def] of Object.entries(BUDGET_DOMAINS)) out[id] = def.share;
    return out;
  }
  for (const id of Object.keys(out)) out[id] = Math.round(out[id] / total * 1000) / 10;
  // Corriger l'arrondi sur le plus gros poste pour totaliser exactement 100.
  const drift = Math.round((100 - Object.values(out).reduce((a, b) => a + b, 0)) * 10) / 10;
  const biggest = Object.entries(out).sort((a, b) => b[1] - a[1])[0][0];
  out[biggest] = Math.round((out[biggest] + drift) * 10) / 10;
  return out;
}

export const GRAND_PROJECTS = {
  'fonder-ville': { name: 'Fonder une ville', icon: '🏙️', color: '#ff8a3d', days: 540,
    desc: 'Choisis l’emplacement au doigt sur la carte : colons, marché, fermes et frontière nouvelle.',
    costScale: 1, place: 'finger' },
  route: { name: 'Route nationale', icon: '🛣️', color: '#22c55e', days: 420,
    desc: 'Relie la capitale à une ville du pays par une vraie ligne visible.',
    costScale: 0.8, infra: 'route' },
  rail: { name: 'Chemin de fer', icon: '🚆', color: '#38bdf8', days: 900, tech: 'vapeur',
    desc: 'Trains de fret et de voyageurs entre les grandes villes.',
    costScale: 1.8, infra: 'rail' },
  canal: { name: 'Canal', icon: '🚢', color: '#0ea5e9', days: 1080, tech: 'ingenierie',
    desc: 'Une voie d’eau creusée par le pays, péniches et ports intérieurs.',
    costScale: 1.6, infra: 'canal' },
  merveille: { name: 'Merveille du pays', icon: '🏛️', color: '#e9b949', days: 1440,
    desc: 'Le prochain monument historique, bâti comme un chantier national.',
    costScale: 2.2 },
  spatioport: { name: 'Spatioport', icon: '🚀', color: '#8b5cf6', days: 1260, tech: 'espace',
    desc: 'La porte des étoiles, lancée comme projet d’État.',
    costScale: 2.6, building: 'spatioport' },
  megalopole: { name: 'Mégalopole', icon: '🌆', color: '#d946ef', days: 1800, tech: 'architectureExtreme',
    desc: 'Une cité-cohorte de 400 000 places vers l’arc des 100 millions.',
    costScale: 3.2 },
  colonisation: { name: 'Colonisation continentale', icon: '⛵', color: '#14b8a6', days: 720, tech: 'navigation',
    desc: 'Expédition vers un autre continent, puis colonie contributive.',
    costScale: 1.5, place: 'finger' },
};

export const MANDATE_KINDS = {
  population: { icon: '👥', unit: 'habitants' },
  reserves: { icon: '🌾', unit: 'jours de réserves' },
  alphabetisation: { icon: '🎓', unit: '% lettrés' },
  capacite: { icon: '📊', unit: '% de capacité' },
  infrastructures: { icon: '🛣️', unit: 'lignes' },
  tresor: { icon: '🪙', unit: 'pièces' },
  era: { icon: '🌍', unit: 'habitants' },
};

export function governanceRoll(seed, salt = 0) {
  let h = Math.sin((Number(seed) || 0) * 127.1 + salt * 311.7) * 43758.5453;
  return h - Math.floor(h);
}
