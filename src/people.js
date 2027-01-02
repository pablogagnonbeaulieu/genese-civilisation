// GENÈSE — Phase 3 « Peuple » : définitions pures et génération
// déterministe des cultures, langues, religions et quêtes.
// Aucun DOM, aucune dépendance. sim.js possède l'état dynamique ;
// ce module compose les identités à partir de la graine et du lieu
// réellement joué : jamais une banque fixe qui revient identique.

import { hashSeed, makeRng } from './world.js';

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const pick = (rng, arr) => arr[Math.floor(rng() * arr.length)];

// Traits culturels : chacun porte un effet réel, borné, dans sim.js
// (moral, commerce, savoir, stabilité, recrutement).
export const CULTURE_TRAITS = {
  accueil: { name: 'Terre d’accueil', icon: '🧳', desc: 'Les étrangers deviennent vite des voisins : recrutement et moral en hausse.' },
  artisanat: { name: 'Main sûre', icon: '⚒️', desc: 'Ateliers réputés : commerce et pièces en hausse.' },
  recits: { name: 'Peuple de récits', icon: '📜', desc: 'La mémoire orale nourrit le savoir et apaise les rumeurs.' },
  fetes: { name: 'Calendrier de fêtes', icon: '🎉', desc: 'Des fêtes saisonnières qui soudent les quartiers.' },
  ancetres: { name: 'Ancêtres présents', icon: '🌳', desc: 'Les lignées comptent : prestige familial et stabilité.' },
  mer: { name: 'Sang de marin', icon: '⛵', desc: 'Ports et convois dans le sang : commerce lointain renforcé.' },
  terre: { name: 'Patience de la terre', icon: '🌾', desc: 'Récoltes soignées, famines mieux traversées.' },
  independance: { name: 'Tête haute', icon: '🦅', desc: 'Fierté locale : stabilité, mais assimilation mal vécue.' },
  etude: { name: 'Soif d’apprendre', icon: '🎓', desc: 'Écoles pleines, alphabétisation plus rapide.' },
  foi: { name: 'Foi vécue', icon: '✦', desc: 'Rites partagés : cohésion et pèlerinages vivants.' },
};

const CULTURE_ROOTS = ['Aube', 'Brume', 'Cendre', 'Écume', 'Forêt', 'Granit', 'Lune', 'Marée',
  'Ombre', 'Rosée', 'Sable', 'Source', 'Vent', 'Verger', 'Vigie', 'Zéphyr', 'Rive', 'Cime'];
const CULTURE_SUFFIX = ['liens', 'rois', 'vents', 'rives', 'feux', 'chants', 'pierres', 'marées'];
const LANGUAGE_ROOTS = ['al', 'bel', 'cor', 'dal', 'es', 'fal', 'gor', 'hal', 'is', 'jor',
  'kel', 'lor', 'mir', 'nor', 'os', 'pel', 'ril', 'sol', 'tal', 'vel'];
const LANGUAGE_SUFFIX = ['ien', 'ais', 'ois', 'ien des rives', 'ique', 'ar', 'el', 'une'];
const FESTIVALS = ['Fête des Premières Feuilles', 'Nuit des Lanternes Flottantes',
  'Fête du Pain Partagé', 'Jour des Ancêtres', 'Fête des Marées Hautes',
  'Veillée des Récits', 'Fête des Semences', 'Jour du Grand Marché',
  'Fête des Braises', 'Nuit des Étoiles Nommées'];
const MOTTOS = ['Tenir et transmettre', 'La rivière se souvient', 'Mains ouvertes, tête haute',
  'Ce que l’on sème nous survit', 'Ni maître ni oubli', 'Le feu se partage',
  'Racines profondes, voiles hautes', 'La parole donnée est un toit'];

const BIOME_TRAITS = {
  'tempéré': ['terre', 'recits', 'fetes', 'ancetres'],
  'tempéré humide': ['mer', 'accueil', 'recits', 'terre'],
  tropical: ['fetes', 'mer', 'accueil', 'foi'],
  désertique: ['ancetres', 'independance', 'recits', 'foi'],
  boréal: ['independance', 'ancetres', 'terre', 'recits'],
  polaire: ['independance', 'ancetres', 'recits'],
};
const RARE_TRAITS = {
  volcanique: 'foi', archipel: 'mer', oasis: 'accueil', toundraMinerale: 'artisanat',
  jungle: 'recits', anneau: 'mer', brume: 'etude', canyon: 'recits',
  foretGeante: 'ancetres', steppeVents: 'independance',
};

// Culture d'un lieu : identité, langue, traits, fête et valeurs.
// Une colonie hérite de la culture mère puis diverge (identity < 1) ;
// un voisin a sa propre culture, plus ou moins proche selon le continent.
export function generateCulture(seed, place, parent = null) {
  const key = `${seed}:culture:${place.id}:${place.continentId ?? 0}:${place.name || ''}`;
  const rng = makeRng(hashSeed(key) ^ 0xC017);
  const biome = place.biome || 'tempéré';
  const pool = [...(BIOME_TRAITS[biome] || BIOME_TRAITS['tempéré'])];
  if (place.rareBiome && RARE_TRAITS[place.rareBiome]) pool.unshift(RARE_TRAITS[place.rareBiome]);
  const traits = [];
  if (parent?.traits?.length && rng() < 0.8) traits.push(parent.traits[0]);
  for (let guard = 0; traits.length < 2 && guard < 20; guard++) {
    const t = pick(rng, pool);
    if (!traits.includes(t)) traits.push(t);
  }
  const root = pick(rng, CULTURE_ROOTS);
  const name = parent && place.overseas
    ? `Peuple des ${pick(rng, CULTURE_SUFFIX)} de ${place.name}`
    : parent ? `Culture de ${place.name}`
    : `Peuple de ${root}`;
  const language = parent && !place.overseas
    ? parent.language
    : `${pick(rng, LANGUAGE_ROOTS)}${pick(rng, LANGUAGE_ROOTS)}${pick(rng, LANGUAGE_SUFFIX)}`;
  const base = parent?.values || {};
  const drift = parent ? (place.overseas ? 0.22 : 0.1) : 0.3;
  const value = (k, center) => clamp((base[k] ?? center) + (rng() - 0.5) * 2 * drift, 0.05, 0.95);
  return {
    placeId: place.id,
    name,
    language,
    traits,
    festival: parent && rng() < 0.45 ? parent.festival : pick(rng, FESTIVALS),
    values: {
      ouverture: value('ouverture', 0.5),
      tradition: value('tradition', 0.5),
      artisanat: value('artisanat', 0.45),
      foi: value('foi', 0.45),
      savoir: value('savoir', 0.4),
    },
    identity: parent ? (place.overseas ? 0.42 : 0.68) : 1,
    divergence: parent ? (place.overseas ? 0.38 : 0.16) : 0,
    tension: 0,
    parentPlaceId: parent?.placeId || null,
    foundedDay: place.foundedDay || 0,
    festivalDay: Math.floor(rng() * 360),
    lastFestivalYear: 0,
  };
}

export function lineageMotto(seed, familyName) {
  const rng = makeRng(hashSeed(`${seed}:lignee:${familyName}`) ^ 0x11E9);
  return pick(rng, MOTTOS);
}

// Nom de religion né du contexte : crise traversée, espèce, lieu, ciel.
const FAITH_FORMS = ['Culte', 'Voie', 'Église', 'Ordre', 'Foi', 'Chemin', 'Maison'];
export function religionName(seed, context = {}) {
  const rng = makeRng(hashSeed(`${seed}:foi:${context.placeName || ''}:${context.serial || 0}:${context.cause || ''}`) ^ 0xF01);
  const anchors = [
    context.speciesName ? `de ${context.speciesName.replace(/^(Le|La|L’|Les)\s+/i, '').toLowerCase()}` : null,
    context.cause === 'epidemie' ? 'des Rescapés' : null,
    context.cause === 'catastrophe' ? 'des Cendres Relevées' : null,
    context.placeName ? `de ${context.placeName}` : null,
    'de l’Aube', 'des Ancêtres', 'du Fleuve', 'des Étoiles', 'du Soleil Levant',
    'des Marées', 'de la Première Braise', 'des Rives Claires',
  ].filter(Boolean);
  return `${pick(rng, FAITH_FORMS)} ${anchors[Math.floor(rng() * Math.min(anchors.length, 4))]}`;
}

export function schismName(seed, parentName, placeName, serial = 0) {
  const rng = makeRng(hashSeed(`${seed}:schisme:${parentName}:${placeName}:${serial}`) ^ 0x5C15);
  const forms = ['Réforme', 'Branche', 'Voie nouvelle', 'Église libre', 'Ordre dissident'];
  return `${pick(rng, forms)} de ${placeName} (${parentName})`;
}

// Familles de quêtes : le texte est composé par sim.js à partir du
// monde joué (personnage, lieu, espèce, crise). Ici, seulement les
// formes de résolution et leurs effets durables possibles.
export const QUEST_KINDS = {
  espece: { icon: '🦌', label: 'Espèce à protéger' },
  quarantaine: { icon: '🚧', label: 'Quarantaine à soulager' },
  lignee: { icon: '🌳', label: 'Affaire de lignée' },
  culture: { icon: '🎉', label: 'Cultures à rapprocher' },
  foi: { icon: '✦', label: 'Foi et pèlerinage' },
  education: { icon: '🎓', label: 'École et cerveaux' },
  reconstruction: { icon: '🔧', label: 'Reconstruction commune' },
  colonie: { icon: '⛵', label: 'Colonie à ravitailler' },
};
