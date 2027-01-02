// GENÈSE — Phase 4 « Politique mondiale » : définitions pures.
// Traités à clauses, assemblée planétaire, âges d'or et décadences.
// Aucun DOM, aucune dépendance. sim.js possède l'état dynamique et les
// effets ; ce module décrit les choix et compose les noms à partir du
// monde réellement joué, jamais une banque fixe qui revient.

import { hashSeed, makeRng } from './world.js';

const pick = (rng, arr) => arr[Math.floor(rng() * arr.length)];

// Clauses négociables une à une. `burden` = poids diplomatique pour le
// voisin ; `value` = bénéfice visible pour le joueur. Les affinités
// lisent tempérament, culture et religion dans sim.js.
export const TREATY_CLAUSES = {
  commerce: {
    name: 'Commerce libre', icon: '⚖️', burden: 1, value: 3,
    desc: 'Caravanes et navires sans droits abusifs : revenu saisonnier, convois bienvenus.',
    cost: 'Marchés ouverts aux marchands étrangers.', gain: 'Pièces chaque saison, relations en hausse.',
    temperaments: { marchand: 14, pacifique: 6, genereux: 6, 'généreux': 6, mefiant: -6, 'méfiant': -6 },
    culture: { artisanat: 18, ouverture: 14 },
  },
  nonAgression: {
    name: 'Non-agression', icon: '🕊️', burden: 0.6, value: 2,
    desc: 'Aucune armée ne franchira la frontière pendant la durée du traité.',
    cost: 'Conquête impossible sans rupture coûteuse.', gain: 'Frontière sûre, réputation de parole tenue.',
    temperaments: { pacifique: 16, mefiant: 8, 'méfiant': 8, expansionniste: -14, fier: -4 },
    culture: { ouverture: 10, tradition: 5 },
  },
  passage: {
    name: 'Passage des convois', icon: '🧭', burden: 0.8, value: 2.4,
    desc: 'Tes convois traversent ports et routes du voisin, ravitaillés et protégés.',
    cost: 'Ses convois obtiennent le même droit chez toi.', gain: 'Risque et frais de transport réduits, livraisons admises.',
    temperaments: { marchand: 12, pacifique: 5, mefiant: -8, 'méfiant': -8 },
    culture: { ouverture: 16, artisanat: 8 },
  },
  tribut: {
    name: 'Tribut annuel', icon: '🪙', burden: 2.2, value: 2.6,
    desc: 'Un versement annuel scelle la hiérarchie entre les deux peuples.',
    cost: 'Humiliation si tu paies, rancune si tu encaisses.', gain: 'Pièces régulières dans le sens du rapport de force.',
    temperaments: { fier: -18, expansionniste: -8, pacifique: 4, marchand: -4 },
    culture: { tradition: 8, ouverture: -10 },
  },
  protection: {
    name: 'Protection mutuelle', icon: '🛡️', burden: 1.8, value: 3.4,
    desc: 'Alliance défensive : garnisons, alertes partagées et aide en campagne.',
    cost: 'Tu seras entraîné dans ses crises.', gain: 'Puissance militaire et dissuasion renforcées.',
    temperaments: { pacifique: 10, fier: 6, mefiant: 8, 'méfiant': 8, expansionniste: -6 },
    culture: { tradition: 10, ouverture: 6 },
  },
  mariage: {
    name: 'Mariage dynastique', icon: '💍', burden: 1.5, value: 3,
    desc: 'Deux lignées s’unissent : héritiers, prestige et paix de famille.',
    cost: 'Une lignée étrangère entre dans tes affaires.', gain: 'Alliance de lignées, prestige, relations durables.',
    temperaments: { fier: 10, pacifique: 8, genereux: 6, 'généreux': 6, mefiant: -5, 'méfiant': -5 },
    culture: { tradition: 18, foi: 8 },
  },
  respect: {
    name: 'Respect des cultures et des fois', icon: '🎭', burden: 0.5, value: 2.2,
    desc: 'Langues, fêtes et cultes de l’autre sont protégés par serment public.',
    cost: 'Tes puristes et tes missionnaires sont bridés.', gain: 'Tensions culturelles en baisse, confiance durable.',
    temperaments: { pacifique: 14, genereux: 10, 'généreux': 10, fier: -3 },
    culture: { ouverture: 20, foi: 10, tradition: 4 },
  },
};

export const RESOLUTIONS = {
  commerce: {
    name: 'Ports ouverts', icon: '⚖️',
    desc: 'Réduire les droits de passage sur toutes les mers et routes connues.',
    effect: 'Commerce mondial renforcé pendant 5 ans.', burden: 1,
    support: { marchand: 18, pacifique: 6, mefiant: -8, 'méfiant': -8 },
  },
  sante: {
    name: 'Santé mondiale', icon: '🏥',
    desc: 'Registres de cas partagés, dépôts de remèdes et quarantaines coordonnées.',
    effect: 'Propagation et mortalité épidémiques réduites pendant 5 ans.', burden: 1.2,
    support: { pacifique: 14, genereux: 12, 'généreux': 12, fier: -4 },
  },
  especes: {
    name: 'Protection des espèces', icon: '🦌',
    desc: 'Sanctuaires continentaux et chasse encadrée pour les espèces endémiques.',
    effect: 'Habitats protégés, déclin faunique ralenti pendant 5 ans.', burden: 1.4,
    support: { pacifique: 10, genereux: 8, 'généreux': 8, expansionniste: -10, marchand: -4 },
  },
  cultures: {
    name: 'Droits des cultures', icon: '🎭',
    desc: 'Langues, fêtes et cultes minoritaires protégés dans chaque nation.',
    effect: 'Tensions culturelles réduites, confiance diplomatique en hausse.', burden: 1.3,
    support: { pacifique: 12, genereux: 10, 'généreux': 10, fier: -8, expansionniste: -6 },
  },
  sanctions: {
    name: 'Sanctions contre les agresseurs', icon: '🚫',
    desc: 'Embargo coordonné contre qui rompt un traité ou annexe par la force.',
    effect: 'Agressions coûteuses ; sanctions possibles contre toi si tu romps ta parole.', burden: 2,
    support: { pacifique: 16, mefiant: 10, 'méfiant': 10, expansionniste: -16, fier: -6 },
  },
};

export const CYCLE_PHASES = {
  essor: { name: 'Essor', icon: '🌱', desc: 'Le pays monte : institutions jeunes, appétit de bâtir.' },
  ageOr: { name: 'Âge d’or', icon: '☀️', desc: 'Prospérité, culture et confiance se renforcent.' },
  maturite: { name: 'Maturité', icon: '🏛️', desc: 'Les institutions tiennent, mais l’élan se fatigue.' },
  decadence: { name: 'Décadence', icon: '🍂', desc: 'Corruption, inégalités et habitudes rongent l’élan.' },
  effondrement: { name: 'Effondrement partiel', icon: '🌧️', desc: 'Le pays plie sans rompre : on se relève toujours.' },
  renouveau: { name: 'Renouveau', icon: '🌅', desc: 'Une génération instruite reprend les rênes.' },
};

export function treatyName(seed, neighborName, clauses = [], serial = 0) {
  const rng = makeRng(hashSeed(`${seed}:traite:${neighborName}:${serial}:${clauses.join('-')}`) ^ 0x7EA7);
  const forms = ['Pacte', 'Traité', 'Accord', 'Serment', 'Charte'];
  const anchors = clauses.includes('mariage') ? ['des Deux Lignées', 'des Anneaux', 'des Maisons Unies']
    : clauses.includes('protection') ? ['des Boucliers', 'de la Veille Commune', 'des Frontières Sûres']
    : clauses.includes('commerce') ? ['des Marchands', 'des Ports Ouverts', 'du Pain et du Sel']
    : clauses.includes('respect') ? ['des Langues', 'des Fêtes Partagées', 'des Cultes Libres']
    : ['de la Rive Commune', 'des Saisons', 'du Fleuve', 'des Brumes Levées'];
  return `${pick(rng, forms)} ${pick(rng, anchors)} avec ${neighborName}`;
}

export function armyName(seed, originName, targetName, serial = 0) {
  const rng = makeRng(hashSeed(`${seed}:armee:${originName}:${targetName}:${serial}`) ^ 0xA44E);
  const forms = ['Armée', 'Légion', 'Colonne', 'Bannière', 'Ost'];
  const anchors = ['des Rives', 'du Levant', 'des Brumes', 'du Serment', 'des Chênes', 'de la Longue Route'];
  return `${pick(rng, forms)} ${pick(rng, anchors)} de ${originName}`;
}

export function assemblyName(seed, serial = 0) {
  const rng = makeRng(hashSeed(`${seed}:assemblee:${serial}`) ^ 0xA55E);
  return pick(rng, [
    'Assemblée des Nations et des Cultures',
    'Conseil des Peuples de la Planète',
    'Assemblée des Rives du Monde',
    'Parlement des Continents',
  ]);
}
