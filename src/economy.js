// GENÈSE — Phase 5 « Économie profonde » : définitions pures.
// Marché mondial, monnaie/banque, chaînes de production et compagnies.
// Aucun DOM, aucune dépendance. sim.js possède l'état dynamique ; ce
// module décrit les biens, les chaînes et compose les noms à partir du
// monde réellement joué (graine, fondateur, lieu, culture), jamais une
// banque fixe qui revient d'une partie à l'autre.

import { hashSeed, makeRng } from './world.js';

const pick = (rng, arr) => arr[Math.floor(rng() * arr.length)];

// Biens échangeables au marché mondial. `base` = prix réel de référence
// en pièces par unité, avant rareté, chocs et niveau général des prix.
// Les biens intermédiaires (minerai, métal) et finis (produits) sont de
// vrais stocks transportables par convoi, comme le bois ou la pierre.
export const MARKET_GOODS = {
  nourriture: { name: 'Nourriture', icon: '🍞', base: 0.55, volatility: 0.85,
    desc: 'Récoltes, greniers et convois de vivres. Le prix qui fait tomber les gouvernements.' },
  bois: { name: 'Bois', icon: '🪵', base: 0.42, volatility: 0.55,
    desc: 'Forêts, chantiers navals et charbon de bois des fonderies.' },
  pierre: { name: 'Pierre', icon: '🪨', base: 0.68, volatility: 0.5,
    desc: 'Carrières, monuments et fortifications.' },
  minerai: { name: 'Minerai', icon: '⛏️', base: 1.15, volatility: 0.7,
    desc: 'Extraction des mines et carrières : l’entrée de la chaîne du métal.' },
  metal: { name: 'Métal', icon: '🔩', base: 2.6, volatility: 0.75,
    desc: 'Fonderies : outils, rails, coques et machines.' },
  produits: { name: 'Produits finis', icon: '📦', base: 4.8, volatility: 0.65,
    desc: 'Ateliers et usines : la valeur ajoutée qui voyage le mieux.' },
};

// Chaînes de production par lieu. Chaque étape lit les bâtiments réels
// du lieu, consomme de vrais stocks et produit de vrais stocks ; le
// goulot (étape absente ou intrant manquant) est nommé dans l'UI.
export const PRODUCTION_CHAINS = {
  extraction: { name: 'Extraction', icon: '⛏️', buildings: ['mine', 'carriere'],
    inputs: {}, output: 'minerai', desc: 'Mine et carrière extraient le minerai du sol local.' },
  fonderie: { name: 'Fonderie', icon: '🔥', buildings: ['fonderie'],
    inputs: { minerai: 1.35, bois: 0.45 }, output: 'metal',
    desc: 'Le minerai devient métal, au prix du bois de chauffe.' },
  artisanat: { name: 'Artisanat', icon: '⚒️', buildings: ['atelier'],
    inputs: { bois: 0.8, pierre: 0.35 }, output: 'produits',
    desc: 'Les ateliers transforment bois et pierre en biens de confort.' },
  industrie: { name: 'Industrie', icon: '🏭', buildings: ['usine'],
    inputs: { metal: 0.75, bois: 0.35 }, output: 'produits',
    desc: 'Les usines avalent le métal et livrent des produits à forte valeur.' },
};

// Secteurs des compagnies fondées par les notables. Le secteur suit les
// bâtiments et la spécialisation du lieu ; il fixe le bien vendu, la
// marge de base et l'exposition aux guerres/sanctions.
export const COMPANY_SECTORS = {
  vivres: { name: 'Vivres et greniers', icon: '🌾', good: 'nourriture', margin: 0.1,
    buildings: ['ferme', 'grenier', 'marche'] },
  bois: { name: 'Bois et chantiers', icon: '🪵', good: 'bois', margin: 0.12,
    buildings: ['bucheron', 'atelier'] },
  mines: { name: 'Mines et fonderies', icon: '⛏️', good: 'metal', margin: 0.16,
    buildings: ['mine', 'carriere', 'fonderie'] },
  fabriques: { name: 'Fabriques', icon: '🏭', good: 'produits', margin: 0.18,
    buildings: ['atelier', 'usine'] },
  commerce: { name: 'Commerce lointain', icon: '🧭', good: 'produits', margin: 0.15,
    buildings: ['marche', 'entrepot'] },
  banque: { name: 'Banque et crédit', icon: '🏦', good: 'metal', margin: 0.14,
    buildings: ['banque', 'marche'] },
};

// Décisions monétaires et de crise proposées au joueur, chiffrées dans
// sim.js. Aucune n'est un bouton magique : chacune a sa contrepartie.
export const BANK_ACTIONS = {
  emettre: { name: 'Émettre de la monnaie', icon: '🪙',
    desc: 'Le trésor reçoit des pièces fraîches ; l’inflation et la confiance paient la note.' },
  resserrer: { name: 'Resserrer le crédit', icon: '🧊',
    desc: 'Taux directeur en hausse : inflation maîtrisée, compagnies et emprunteurs freinés.' },
  assouplir: { name: 'Assouplir le crédit', icon: '🌤️',
    desc: 'Taux directeur en baisse : investissement relancé, risque d’emballement.' },
  reserves: { name: 'Renforcer les réserves', icon: '🛡️',
    desc: 'Réserve obligatoire en hausse : banques plus solides, crédit plus rare.' },
  garantir: { name: 'Garantir les dépôts', icon: '🤝',
    desc: 'L’État couvre les épargnants : confiance restaurée, dette publique en hausse.' },
  recapitaliser: { name: 'Recapitaliser les banques', icon: '🏦',
    desc: 'Injection publique coûteuse qui arrête la panique et relance le crédit.' },
};

export function currencyName(seed, cultureName = '', serial = 0) {
  const rng = makeRng(hashSeed(`${seed}:monnaie:${cultureName}:${serial}`) ^ 0xC01A);
  const roots = ['aube', 'rive', 'sel', 'brume', 'chêne', 'marée', 'granite', 'source', 'vent', 'lune'];
  const suffixes = ['dor', 'lin', 'sol', 'mark', 'franc', 'écu', 'taler', 'couronne'];
  const root = pick(rng, roots), suffix = pick(rng, suffixes);
  return {
    name: root + suffix,
    plural: root + suffix + 's',
    symbol: (root[0] + suffix[0]).toUpperCase(),
  };
}

export function bankName(seed, placeName = 'Capitale', serial = 0) {
  const rng = makeRng(hashSeed(`${seed}:banque:${placeName}:${serial}`) ^ 0xBA4C);
  const forms = ['Banque centrale', 'Caisse du Trésor', 'Banque des Rives', 'Maison de la Monnaie'];
  return `${pick(rng, forms)} de ${placeName}`;
}

export function companyName(seed, founderName = '', sector = 'commerce', placeName = '', serial = 0) {
  const rng = makeRng(hashSeed(`${seed}:compagnie:${founderName}:${sector}:${placeName}:${serial}`) ^ 0xC04A);
  const family = String(founderName || 'Marchand').trim().split(/\s+/).pop() || 'Marchand';
  const forms = {
    vivres: [`Granges ${family}`, `Compagnie des Moissons de ${placeName}`, `Maison ${family} et Fils`],
    bois: [`Scieries ${family}`, `Compagnie des Forêts de ${placeName}`, `Chantiers ${family}`],
    mines: [`Mines ${family}`, `Compagnie des Filons de ${placeName}`, `Fonderies ${family}`],
    fabriques: [`Fabriques ${family}`, `Manufactures de ${placeName}`, `Ateliers Réunis ${family}`],
    commerce: [`Compagnie ${family} des Routes Lointaines`, `Maison de Commerce de ${placeName}`, `Comptoirs ${family}`],
    banque: [`Banque ${family}`, `Caisse ${family} et Associés`, `Maison de Crédit de ${placeName}`],
  };
  return pick(rng, forms[sector] || forms.commerce);
}
