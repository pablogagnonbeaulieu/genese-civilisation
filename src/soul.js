// GENÈSE — Phase 7 « Âme du jeu » (points 33, 35, 46, 50).
// Module pur : définitions et générateurs déterministes. L'état vivant est
// dans sim.js (this.soul), comme living/people/politics/economy/future.

export const PROPHECY_KINDS = {
  famine: { icon: '🌾', name: 'Les greniers se videront', metric: 'foodDays', threshold: 25, below: true,
    omen: 'les corbeaux comptent les grains un à un',
    avert: 'Acheter du grain, bâtir des fermes et remplir les greniers avant l’échéance.' },
  epidemie: { icon: '🦠', name: 'Un souffle traversera les ports', metric: 'cases', threshold: 12, below: false,
    omen: 'une toux sans visage suit les convois',
    avert: 'Quarantaine, santé publique et remède : contenir avant la date annoncée.' },
  revolte: { icon: '🔥', name: 'La rue comptera ses morts et ses taxes', metric: 'unrest', threshold: 45, below: false,
    omen: 'les cloches sonnent à contretemps',
    avert: 'Baisser la pression fiscale, redistribuer, écouter les factions.' },
  guerre: { icon: '⚔️', name: 'Une frontière saignera', metric: 'hostility', threshold: 55, below: false,
    omen: 'le fer chante dans les fourreaux voisins',
    avert: 'Traité, don diplomatique ou garde renforcée : désamorcer la frontière.' },
  espece: { icon: '🦌', name: 'Une voix du monde vivant s’éteindra', metric: 'speciesHealth', threshold: 0.22, below: true,
    omen: 'un chant ancien se fait rare dans les bois',
    avert: 'Protéger l’espèce menacée avant qu’il ne soit trop tard.' },
  ia: { icon: '🤖', name: 'La machine rêvera sans nous', metric: 'aiDrift', threshold: 0.55, below: false,
    omen: 'les écrans écrivent des phrases que personne n’a demandées',
    avert: 'Audit humain et garde-fous avant la dérive annoncée.' },
  ageor: { icon: '☀️', name: 'Une génération dorée se lèvera', metric: 'mood', threshold: 74, below: false,
    omen: 'les enfants naissent les yeux ouverts sur l’aube',
    avert: 'Investir dans l’éducation et la culture pour mériter l’âge d’or.' },
  heritier: { icon: '👑', name: 'Un héritier changera les lignées', metric: 'lineagePrestige', threshold: 55, below: false,
    omen: 'un berceau pèse plus lourd qu’un trône',
    avert: 'Marier, éduquer et protéger les lignées montantes.' },
};

export const ARC_MILESTONES = [
  { pop: 10000, id: 'nation', name: 'Nation', icon: '🏛️' },
  { pop: 35000, id: 'planete', name: 'Planète', icon: '🌍' },
  { pop: 100000, id: 'cent-mille', name: 'Cent mille âmes', icon: '🏙️' },
  { pop: 1000000, id: 'million', name: 'Premier million', icon: '🌆' },
  { pop: 10000000, id: 'dix-millions', name: 'Dix millions', icon: '🌐' },
  { pop: 50000000, id: 'cinquante-millions', name: 'Cinquante millions', icon: '🛰️' },
  { pop: 100000000, id: 'cent-millions', name: 'Mode planétaire — 100 millions', icon: '🪐' },
];

export const MYSTERY_TRUTHS = [
  { id: 'jardin-orbital', icon: '🌱', name: 'Le Jardin orbital',
    signal: 'Un signal régulier, comme une respiration, descend du ciel les nuits sans lune.',
    ruin: 'Des anneaux de pierre alignés sur une orbite que personne n’aurait dû connaître.',
    artefact: 'Une graine de verre qui germe seulement sous la lumière d’une étoile sœur.',
    revelation: 'Une civilisation d’avant les chroniques a semé ce monde comme un jardin, puis s’est retirée pour regarder pousser. Les graines restantes peuvent encore nourrir les mégalopoles.',
    bonus: { research: 1.06, food: 1.05, favor: 18 } },
  { id: 'premiere-cite', icon: '🏺', name: 'La Première Cité engloutie',
    signal: 'Les pêcheurs remontent des briques gravées d’une langue que les cultures reconnaissent sans la lire.',
    ruin: 'Une avenue entière sous les eaux, bordée de temples tournés vers la capitale future.',
    artefact: 'Une tablette d’argile cuite dans un four plus vieux que le feu maîtrisé.',
    revelation: 'Le peuple n’est pas le premier : il est le retour. La Première Cité a choisi l’oubli pour survivre à sa propre décadence, et laissé des archives pour ses héritiers.',
    bonus: { research: 1.08, mood: 2, favor: 14 } },
  { id: 'signal-etoile', icon: '📡', name: 'Le Signal de l’étoile sœur',
    signal: 'Les radios captent une mélodie de nombres qui répond aux fêtes du calendrier.',
    ruin: 'Un observatoire de basalte dont les visées ne pointent aucune étoile visible… sauf une.',
    artefact: 'Un cristal qui vibre quand une sonde quitte l’atmosphère.',
    revelation: 'Quelqu’un, sur une planète sœur, a écouté ce monde pendant des siècles et répondu en musique. Le premier contact n’est pas une invasion : c’est une correspondance.',
    bonus: { research: 1.1, trade: 1.04, favor: 12 } },
  { id: 'mer-souterraine', icon: '🌊', name: 'La Mer sous la mer',
    signal: 'Les puits chantent à marée basse, et l’eau y est douce au goût de sel.',
    ruin: 'Des escaliers descendent sous les fondations, vers une voûte humide et immense.',
    artefact: 'Une coquille fossile d’une espèce qui nage encore, quelque part, dans le noir.',
    revelation: 'Sous les continents dort un océan intérieur qui relie les terres rares. Le cartographier donne l’eau, les routes secrètes et une faune impossible aux cités futures.',
    bonus: { food: 1.06, trade: 1.05, favor: 12 } },
  { id: 'bibliotheque-glace', icon: '❄️', name: 'La Bibliothèque de glace',
    signal: 'Dans la toundra, la glace fond en lettres que le vent efface avant l’aube.',
    ruin: 'Des rayonnages de glace bleue, taillés à la main, pleins de plaques translucides.',
    artefact: 'Une plaque qui, réchauffée, projette des cartes de continents disparus.',
    revelation: 'Les anciens ont confié leur savoir au froid pour qu’il survive aux incendies des empires. La bibliothèque rend ses livres à qui a appris à lire.',
    bonus: { research: 1.12, favor: 10 } },
];

export const MYSTERY_STAGES = [
  { id: 'signal', icon: '✦', name: 'Le signal', cost: { savoir: 60, pieces: 40 },
    choices: [
      { id: 'ecouter', name: 'Écouter et cartographier', desc: 'Prudence savante : +savoir, lenteur assumée.' },
      { id: 'annoncer', name: 'Annoncer au peuple', desc: 'La foi et la curiosité montent, les rumeurs aussi.' },
    ] },
  { id: 'ruine', icon: '🏛️', name: 'La ruine', cost: { savoir: 180, pieces: 160, bois: 60 },
    choices: [
      { id: 'fouiller', name: 'Fouiller méthodiquement', desc: 'Expédition d’universitaires : coûteux, sûr.' },
      { id: 'peleriner', name: 'En faire un lieu de pèlerinage', desc: 'La foi finance la recherche, les prêtres interprètent.' },
    ] },
  { id: 'artefact', icon: '🔮', name: 'L’artefact', cost: { savoir: 420, pieces: 380, metal: 40 },
    choices: [
      { id: 'analyser', name: 'Analyser en laboratoire', desc: 'La science tranche, les compagnies regardent.' },
      { id: 'confier', name: 'Confier aux lignées gardiennes', desc: 'Un serment ancien, une loyauté nouvelle.' },
    ] },
  { id: 'revelation', icon: '🌅', name: 'La révélation', cost: { savoir: 900, pieces: 700, produits: 60 },
    choices: [
      { id: 'publier', name: 'Publier la vérité', desc: 'Le monde change en pleine lumière.' },
      { id: 'garder', name: 'Garder le secret d’État', desc: 'Avantage discret, poids sur les épaules du pouvoir.' },
    ] },
];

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

const ORACLE_A = ['Mère', 'Père', 'Veilleuse', 'Aveugle', 'Enfant', 'Grand-mère', 'Passeur', 'Sœur'];
const ORACLE_B = ['des cendres', 'des marées', 'du seuil', 'des braises', 'de la brume', 'des semailles', 'du dernier pont', 'des étoiles basses'];
const MEGA_A = ['Nouvelle', 'Haute', 'Grande', 'Port', 'Val', 'Tour', 'Aube', 'Rive'];
const MEGA_B = ['Lumière', 'Cendre', 'Marée', 'Sève', 'Éclat', 'Brumes', 'Veilleurs', 'Semailles', 'Aurores', 'Profonde'];
const ADVISOR_A = ['Ministre', 'Conseillère', 'Chancelier', 'Intendante', 'Veilleur', 'Archiviste'];
const ADVISOR_B = ['des comptes justes', 'des greniers', 'du long terme', 'des cartes', 'des saisons', 'des lignées'];

export function oracleName(seedText, salt = 0) {
  const rng = rngFrom(hashSeed(`oracle:${seedText}:${salt}`));
  return `${pick(rng, ORACLE_A)} ${pick(rng, ORACLE_B)}`;
}
export function megalopolisName(seedText, salt = 0) {
  const rng = rngFrom(hashSeed(`mega:${seedText}:${salt}`));
  return `${pick(rng, MEGA_A)}-${pick(rng, MEGA_B)}`;
}
export function advisorName(seedText, cultureName = '') {
  const rng = rngFrom(hashSeed(`conseiller:${seedText}:${cultureName}`));
  return `${pick(rng, ADVISOR_A)} ${pick(rng, ADVISOR_B)}`;
}

// Le mystère d'une graine : vérité, sites et ordre d'enquête déterministes.
export function generateMystery(seedText) {
  const rng = rngFrom(hashSeed('mystere:' + seedText));
  const truth = pick(rng, MYSTERY_TRUTHS);
  const sites = ['terre rare', 'ruine côtière', 'planète sœur', 'montagne sacrée', 'fond marin', 'toundra']
    .sort(() => rng() - 0.5).slice(0, 3);
  return {
    truthId: truth.id, title: truth.name, icon: truth.icon,
    signal: truth.signal, ruin: truth.ruin, artefact: truth.artefact,
    revelation: truth.revelation, bonus: { ...truth.bonus },
    sites, stage: 0, choices: [], revealed: false, revealedDay: null,
    publishChoice: null, startedDay: null,
  };
}

export function soulRoll(seedText, salt) {
  return rngFrom(hashSeed(`ame:${seedText}:${salt}`))();
}
