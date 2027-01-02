// GENÈSE — moteur de simulation par agents.
// Pur et déterministe (seedable) : testable sous Node, sans DOM.
// 1 tick = 1 jour. Les habitants sont des agents individuels jusqu'à
// MAX_AGENTS ; au-delà, la population excédentaire est agrégée en cohortes
// statistiques (le compteur de population continue de croître vers l'échelle
// planétaire sans faire exploser le coût de simulation).

import { createEventState, tickEvents, resolvePendingEvent, recordEvent, eventModifier } from './events.js';
import {
  planetFor, generateWorldCities, worldToLatLon, latLonToWorld,
  angularDistance, distanceKm, colonySiteCheck, CAPITAL_CENTER, makeRng, hashSeed,
  RARE_BIOMES, rareBiomeOf, biomeEffects, regionTerrainAt, localToLatLon, terrainAtLatLon,
} from './world.js';
export { RARE_BIOMES };
import { generateSpecies, DISASTERS, disasterCandidates, diseaseName, SPECIES_ROLES } from './living.js';
export { DISASTERS, SPECIES_ROLES };
import { generateCulture, CULTURE_TRAITS, lineageMotto, religionName, schismName, QUEST_KINDS } from './people.js';
export { CULTURE_TRAITS, QUEST_KINDS };
import { TREATY_CLAUSES, RESOLUTIONS, CYCLE_PHASES, treatyName, armyName, assemblyName } from './politics.js';
export { TREATY_CLAUSES, RESOLUTIONS, CYCLE_PHASES };
import { MARKET_GOODS, PRODUCTION_CHAINS, COMPANY_SECTORS, BANK_ACTIONS, currencyName, bankName, companyName } from './economy.js';
export { MARKET_GOODS, PRODUCTION_CHAINS, COMPANY_SECTORS, BANK_ACTIONS };
import { URBAN_FORMS, MISSION_TYPES, AI_LEVELS, AI_POLICIES, TRANSHUMAN_POLICIES, AUGMENTATIONS, solarSystem, aiName, futureRoll } from './future.js';
export { URBAN_FORMS, MISSION_TYPES, AI_LEVELS, AI_POLICIES, TRANSHUMAN_POLICIES, AUGMENTATIONS };
import { PROPHECY_KINDS, ARC_MILESTONES, MYSTERY_STAGES, generateMystery, oracleName, megalopolisName, advisorName, soulRoll } from './soul.js';
export { PROPHECY_KINDS, ARC_MILESTONES, MYSTERY_STAGES };
import { BUDGET_DOMAINS, COUNTRY_ERAS, GRAND_PROJECTS, MANDATE_KINDS, countryEraForPop, normalizeBudgets } from './governance.js';
export { BUDGET_DOMAINS, COUNTRY_ERAS, GRAND_PROJECTS, MANDATE_KINDS, countryEraForPop };

export const MAX_AGENTS = 1200;

export const TIERS = [
  { id: 'colonie', name: 'Colonie', pop: 0, desc: 'Trois âmes, un feu, un avenir.' },
  { id: 'village', name: 'Village', pop: 30, desc: 'Les premières rues apparaissent.',
    req: { buildings: { ferme: 1, grenier: 1 } } },
  { id: 'bourg', name: 'Bourg', pop: 160, desc: 'Un marché, des métiers, des voisins.',
    req: { techs: ['monnaie'], buildings: { marche: 1, atelier: 1, temple: 1 } } },
  { id: 'ville', name: 'Ville', pop: 600, desc: 'Des quartiers naissent, avec leurs caractères.',
    req: { techs: ['ecriture', 'education', 'medecine'], buildings: { ecole: 1, clinique: 1, garde: 1, marche: 2, parc: 1 } } },
  { id: 'cite', name: 'Cité', pop: 2400, desc: 'Une capitale en devenir.',
    req: { techs: ['imprimerie', 'ingenierie'], buildings: { universite: 1, aqueduc: 1, parc: 3 }, regime: true } },
  { id: 'nation', name: 'Nation', pop: 10000, desc: 'Des provinces, une identité, des frontières.',
    req: { techs: ['electricite'], buildings: { usine: 3, universite: 2, aqueduc: 3 }, tradeDeals: 2 } },
  { id: 'planete', name: 'Planète', pop: 35000, desc: 'Un monde uni sous ta bannière.',
    req: { techs: ['espace'], buildings: { spatioport: 1 }, wonder: 'arche', tradeDeals: 3, minRelation: 40 } },
];

// Arc de progression visé (bot équilibré) : Village an 5-10, Bourg 15-25,
// Ville 30-50, Cité 70-110, Nation 140+, Planète horizon de très long terme.
// Chaque palier exige population + institutions + technologies : le seul
// logement ne fait plus changer d'échelle.
export const TECHS = [
  { id: 'feu', name: 'Maîtrise du feu', cost: 0, era: 0, desc: 'Le point de départ de tout.' },
  { id: 'agriculture', name: 'Agriculture', cost: 45, era: 0, desc: 'Fermes +40 % de rendement.' },
  { id: 'poterie', name: 'Poterie', cost: 85, era: 0, prereq: 'agriculture', desc: 'Stockage alimentaire +50 %, moins de pertes.' },
  { id: 'ecriture', name: 'Écriture', cost: 230, era: 1, prereq: 'poterie', desc: 'Savoir +30 %, débloque les lois écrites.' },
  { id: 'monnaie', name: 'Monnaie', cost: 330, era: 1, prereq: 'ecriture', desc: 'Taxes efficaces, marché débloqué.' },
  { id: 'maconnerie', name: 'Maçonnerie', cost: 460, era: 1, prereq: 'ecriture', desc: 'Maisons en pierre, amélioration des huttes.' },
  { id: 'medecine', name: 'Médecine', cost: 1050, era: 2, prereq: 'ecriture', desc: 'Clinique débloquée, mortalité réduite.' },
  { id: 'education', name: 'Éducation publique', cost: 1300, era: 2, prereq: 'ecriture', desc: 'Écoles débloquées, savoir par habitant.' },
  { id: 'ingenierie', name: 'Ingénierie', cost: 1850, era: 2, prereq: 'maconnerie', desc: 'Aqueduc et immeubles, chantiers plus rapides.' },
  { id: 'navigation', name: 'Navigation hauturière', cost: 1500, era: 2, prereq: 'ecriture', desc: 'Navires de haute mer : commerce lointain et colonies sur les autres continents.' },
  { id: 'imprimerie', name: 'Imprimerie', cost: 3400, era: 3, prereq: 'education', desc: 'Savoir ×1,6, diffusion des idées et de la foi.' },
  { id: 'vapeur', name: 'Machine à vapeur', cost: 5600, era: 3, prereq: 'ingenierie', desc: 'Usines débloquées, production renforcée.' },
  { id: 'electricite', name: 'Électricité', cost: 7800, era: 4, prereq: 'vapeur', desc: 'Ville illuminée, productivité +25 %.' },
  { id: 'medecineModerne', name: 'Médecine moderne', cost: 10500, era: 4, prereq: 'medecine', desc: 'Espérance de vie +15 ans, épidémies contenues.' },
  { id: 'informatique', name: 'Informatique', cost: 19000, era: 5, prereq: 'electricite', desc: 'Administration automatisée, savoir ×1,8.' },
  { id: 'architectureExtreme', name: 'Architecture extrême', cost: 14500, era: 4, prereq: 'electricite', desc: 'Tours du ciel, dômes, cités souterraines et villes flottantes.' },
  { id: 'espace', name: 'Programme spatial', cost: 48000, era: 5, prereq: 'informatique', desc: 'Satellites, station orbitale et spatioport : la porte des étoiles.' },
  { id: 'propulsion', name: 'Propulsion interplanétaire', cost: 76000, era: 5, prereq: 'espace', desc: 'Lune, sondes et colonies sur les planètes sœurs.' },
  { id: 'intelligenceArtificielle', name: 'Intelligence artificielle', cost: 62000, era: 5, prereq: 'informatique', desc: 'Une IA de civilisation : aide immense, alignement à gouverner.' },
  { id: 'biotechnologie', name: 'Biotechnologie', cost: 58000, era: 5, prereq: 'medecineModerne', desc: 'Longévité et augmentations : un choix de société.' },
];
export const ERA_TIER = ['Colonie', 'Village', 'Bourg', 'Ville', 'Cité', 'Nation'];

export const DIFFICULTIES = {
  paisible: { name: 'Paisible', cost: 0.85, consume: 0.92, growth: 1.15, upkeep: 0.8, storyteller: 0.55, rival: 0.72,
    desc: 'Coûts doux, destins cléments, rivaux lents : pour bâtir un beau monde sans se battre contre lui.' },
  equilibre: { name: 'Équilibré', cost: 1, consume: 1, growth: 1, upkeep: 1, storyteller: 1, rival: 1,
    desc: 'La simulation telle qu’elle est pensée : chaque échelle se mérite, les rivaux rattrapent avec le temps.' },
  impitoyable: { name: 'Impitoyable', cost: 1.2, consume: 1.12, growth: 0.85, upkeep: 1.25, storyteller: 1.7, rival: 1.38,
    desc: 'Chantiers chers, bouches affamées, destin dramatique, rivaux vifs. Bonne chance.' },
};
// Courbe des rivaux (demande Pablo 2026-12-31) : avantage net au joueur
// en début de partie, rattrapage progressif, défi réel ensuite. Le
// facteur module croissance saisonnière, plafond et progrès technique.
export function rivalPace(year, difficulty = 'equilibre') {
  const base = year <= 5 ? 0.22 : year <= 15 ? 0.42 : year <= 30 ? 0.72
    : year <= 50 ? 1.0 : year <= 80 ? 1.18 : 1.32;
  return base * (DIFFICULTIES[difficulty]?.rival ?? 1);
}

// Faveur divine et miracles : le joueur est un dieu qui nomme et influence,
// pas un gestionnaire tout-puissant. La faveur se régénère lentement (temples,
// foi, moral), chaque miracle coûte cher et recharge longtemps : un coup de
// pouce par saison ou par an, jamais un robinet de ressources.
export const MIRACLES = {
  pluie: { name: 'Pluie bienfaisante', icon: '🌧️', cost: 30, cooldownDays: 270,
    desc: 'Les nuages s’ouvrent : nourriture, fin de la sécheresse, moral +2.' },
  inspiration: { name: 'Inspiration', icon: '💡', cost: 40, cooldownDays: 360,
    desc: 'Une idée traverse la cité : savoir, et la recherche en cours bondit.' },
  apaisement: { name: 'Apaisement', icon: '🕊️', cost: 35, cooldownDays: 270,
    desc: 'Les cœurs se calment : agitation −22, moral +5, moitié des malades guéris.' },
  caravane: { name: 'Caravane providentielle', icon: '🐫', cost: 30, cooldownDays: 360,
    desc: 'Des marchands lointains arrivent chargés : pièces, nourriture, relations +4.' },
};

// Édits du règne : automatisations de gestion, chacune avec sa contrepartie.
// accueil attire mais tend les relations internes à grande échelle ;
// rationAuto évite d'oublier le rationnement ; entretien coûte des pièces
// chaque jour pour que les services ne s'effondrent pas en déficit.
export const EDICTS = {
  accueil: { name: 'Terre d’accueil', icon: '🧳',
    desc: 'Attractivité migratoire +35 % environ ; au-delà de 200 habitants, les tensions d’accueil font monter l’agitation.' },
  rationAuto: { name: 'Rationnement automatique', icon: '🍞',
    desc: 'Le rationnement s’active sous 45 jours de réserves et se lève au-delà de 90 jours, sans y penser.' },
  entretien: { name: 'Entretien des services', icon: '🔧',
    desc: 'Le trésor paie chaque jour (0,004 pièce/habitant) : les services en déficit ne se dégradent presque plus.' },
};

// upkeep = pièces/jour d'entretien ; days = durée de chantier ;
// service/serviceCap = habitants desservis par bâtiment achevé.
export const BUILDINGS = {
  hutte: { name: 'Hutte', icon: '⌂', cost: { bois: 10 }, footprint: { w: 0.042, h: 0.038 }, housing: 4, jobs: 0, days: 24, upkeep: 0.002, desc: 'Loge 4 habitants. Améliorable en maison.' },
  maison: { name: 'Maison', icon: '⌂', cost: { bois: 28, pierre: 16 }, footprint: { w: 0.052, h: 0.046 }, housing: 8, jobs: 0, days: 70, upkeep: 0.012, tech: 'maconnerie', desc: 'Loge 8 habitants, plus de confort. Améliorable en immeuble.' },
  immeuble: { name: 'Immeuble', icon: '▦', cost: { pierre: 130, bois: 60 }, footprint: { w: 0.072, h: 0.064 }, housing: 36, jobs: 0, days: 210, upkeep: 0.09, tech: 'ingenierie', desc: 'Loge 36 habitants. Densité : exige eau, santé et parcs.' },
  ferme: { name: 'Ferme', icon: '♧', cost: { bois: 16 }, footprint: { w: 0.104, h: 0.074 }, jobs: 4, job: 'agriculteur', days: 45, upkeep: 0.01, desc: '4 agriculteurs nourrissent la cité. Mieux en plaine, près de la rivière.' },
  bucheron: { name: 'Camp de bûcherons', icon: '♣', cost: { bois: 8 }, footprint: { w: 0.078, h: 0.062 }, jobs: 3, job: 'bucheron', days: 30, upkeep: 0.006, desc: '3 bûcherons récoltent du bois. La forêt s’épuise si on abuse.' },
  carriere: { name: 'Carrière', icon: '◆', cost: { bois: 20 }, footprint: { w: 0.096, h: 0.072 }, jobs: 4, job: 'tailleur', days: 60, upkeep: 0.014, desc: '4 tailleurs extraient de la pierre, loin des habitations si possible.' },
  mine: { name: 'Mine', icon: '⛏️', cost: { bois: 34, pierre: 18 }, footprint: { w: 0.092, h: 0.07 }, jobs: 5, job: 'mineur', days: 95, upkeep: 0.045, tech: 'maconnerie', desc: '5 mineurs extraient du minerai : entrée de la chaîne du métal (Monde → Économie).' },
  temple: { name: 'Temple', icon: '✦', cost: { pierre: 35, bois: 16 }, footprint: { w: 0.082, h: 0.072 }, jobs: 3, job: 'pretre', days: 110, upkeep: 0.05, service: 'foi', serviceCap: 470, desc: 'Prêtres, cohésion et diffusion de la foi (470 fidèles).' },
  ecole: { name: 'École', icon: '✎', cost: { bois: 40, pierre: 22 }, footprint: { w: 0.076, h: 0.064 }, jobs: 3, job: 'enseignant', days: 90, upkeep: 0.07, tech: 'education', service: 'education', serviceCap: 175, desc: 'Éduque 175 enfants, produit du savoir.' },
  clinique: { name: 'Clinique', icon: '✚', cost: { bois: 34, pierre: 28 }, footprint: { w: 0.072, h: 0.062 }, jobs: 3, job: 'soignant', days: 90, upkeep: 0.085, tech: 'medecine', service: 'sante', serviceCap: 225, desc: 'Soigne 225 habitants, réduit la mortalité.' },
  marche: { name: 'Marché', icon: '⚖', cost: { bois: 34 }, footprint: { w: 0.092, h: 0.072 }, jobs: 3, job: 'marchand', days: 70, upkeep: 0.035, tech: 'monnaie', service: 'commerce', serviceCap: 560, desc: 'Commerce pour 560 habitants : pièces et bonheur.' },
  atelier: { name: 'Atelier', icon: '⚒', cost: { bois: 26, pierre: 14 }, footprint: { w: 0.072, h: 0.062 }, jobs: 3, job: 'artisan', days: 60, upkeep: 0.025, desc: 'Artisans : pièces et biens de confort.' },
  fonderie: { name: 'Fonderie', icon: '🔥', cost: { pierre: 58, bois: 30 }, footprint: { w: 0.09, h: 0.072 }, jobs: 5, job: 'fondeur', days: 120, upkeep: 0.09, tech: 'maconnerie', desc: '5 fondeurs : minerai + bois → métal, au cœur de la chaîne de production.' },
  banque: { name: 'Banque', icon: '🏦', cost: { pierre: 52, bois: 36 }, footprint: { w: 0.084, h: 0.068 }, jobs: 4, job: 'banquier', days: 110, upkeep: 0.08, tech: 'monnaie', service: 'commerce', serviceCap: 420, desc: 'Crédit, dépôts et prêts : confiance monétaire et compagnies financées.' },
  garde: { name: 'Poste de garde', icon: '♜', cost: { pierre: 28, bois: 14 }, footprint: { w: 0.062, h: 0.056 }, jobs: 3, job: 'garde', days: 70, upkeep: 0.07, service: 'securite', serviceCap: 330, desc: 'Sécurité pour 330 habitants, moins de crime.' },
  grenier: { name: 'Grenier', icon: '▤', cost: { bois: 24 }, footprint: { w: 0.066, h: 0.058 }, jobs: 1, job: 'magasinier', days: 45, upkeep: 0.014, desc: '+680 stockage de nourriture (×1,5 avec la poterie), +170 bois/pierre.' },
  entrepot: { name: 'Entrepôt', icon: '▥', cost: { bois: 38, pierre: 20 }, footprint: { w: 0.084, h: 0.068 }, jobs: 2, job: 'magasinier', days: 80, upkeep: 0.03, tech: 'monnaie', desc: '+620 stockage bois/pierre, trésor mieux gardé.' },
  parc: { name: 'Parc', icon: '🌳', cost: { bois: 12 }, footprint: { w: 0.088, h: 0.076 }, jobs: 2, job: 'jardinier', days: 40, upkeep: 0.02, service: 'vert', serviceCap: 420, desc: 'Espace vert pour 420 habitants : air, moral, beauté.' },
  aqueduc: { name: 'Aqueduc', icon: '≈', cost: { pierre: 120 }, footprint: { w: 0.112, h: 0.046 }, jobs: 2, job: 'ingenieur', days: 170, upkeep: 0.14, tech: 'ingenierie', service: 'eau', serviceCap: 1150, desc: 'Eau propre pour 1 150 habitants : santé et croissance.' },
  universite: { name: 'Université', icon: '🎓', cost: { pierre: 140, bois: 60 }, footprint: { w: 0.104, h: 0.082 }, jobs: 5, job: 'savant', days: 200, upkeep: 0.24, tech: 'imprimerie', service: 'culture', serviceCap: 920, desc: 'Savoir massif, prestige, culture pour 920 habitants.' },
  usine: { name: 'Usine', icon: '⚙', cost: { pierre: 110, bois: 45 }, footprint: { w: 0.104, h: 0.082 }, jobs: 8, job: 'ouvrier', days: 180, upkeep: 0.2, tech: 'vapeur', desc: 'Production industrielle, pollution. À l’écart des logements.' },
  laboratoire: { name: 'Laboratoire', icon: '⚗', cost: { pierre: 90, bois: 45 }, footprint: { w: 0.092, h: 0.074 }, jobs: 5, job: 'chercheur', days: 170, upkeep: 0.22, tech: 'imprimerie', service: 'culture', serviceCap: 700, desc: 'Chercheurs et prodiges : découvertes, prix, prestige.' },
  theatre: { name: 'Théâtre', icon: '🎭', cost: { pierre: 70, bois: 55 }, footprint: { w: 0.096, h: 0.078 }, jobs: 5, job: 'artiste', days: 150, upkeep: 0.16, tech: 'imprimerie', service: 'culture', serviceCap: 1000, desc: 'Scène vivante pour 1 000 habitants : moral, culture, artistes d’exception.' },
  television: { name: 'Télévision', icon: '📺', cost: { pierre: 110, bois: 40 }, footprint: { w: 0.088, h: 0.076 }, jobs: 6, job: 'journaliste', days: 160, upkeep: 0.3, tech: 'electricite', service: 'culture', serviceCap: 2600, desc: 'Médias de masse pour 2 600 habitants : influence, opinion publique, scandales.' },
  tour_ciel: { name: 'Tour du ciel', icon: '🏙️', cost: { pierre: 900, bois: 260, pieces: 1200, metal: 120 }, footprint: { w: 0.09, h: 0.08 }, housing: 240, jobs: 28, job: 'ingenieur', days: 720, upkeep: 3.2, tech: 'architectureExtreme', service: 'commerce', serviceCap: 180, desc: 'Gratte-ciel de 240 habitants : densité extrême, commerces, ascenseurs gourmands en énergie.' },
  dome_climatique: { name: 'Dôme climatique', icon: '🔮', cost: { pierre: 760, bois: 240, pieces: 1500, metal: 90 }, footprint: { w: 0.13, h: 0.105 }, housing: 180, jobs: 22, job: 'ingenieur', days: 780, upkeep: 3.8, tech: 'architectureExtreme', service: 'eau', serviceCap: 260, desc: '180 habitants sous verre : climat contrôlé, eau recyclée, moral au beau fixe — tant que le courant tient.' },
  cite_souterraine: { name: 'Cité souterraine', icon: '⛏️', cost: { pierre: 980, bois: 220, pieces: 900, metal: 70 }, footprint: { w: 0.11, h: 0.09 }, housing: 210, jobs: 30, job: 'mineur', days: 840, upkeep: 2.6, tech: 'architectureExtreme', service: 'securite', serviceCap: 220, desc: '210 habitants sous la roche : sûre et minière, mais l’air recyclé pèse sur le moral sans parcs.' },
  ville_flottante: { name: 'Ville flottante', icon: '🌊', cost: { bois: 850, pierre: 320, pieces: 1300, metal: 80 }, footprint: { w: 0.13, h: 0.1 }, housing: 170, jobs: 24, job: 'marchand', days: 760, upkeep: 3.0, tech: 'architectureExtreme', service: 'commerce', serviceCap: 190, desc: '170 habitants sur l’eau : commerce et horizon, coque à entretenir contre les tempêtes.' },
  spatioport: { name: 'Spatioport', icon: '🚀', cost: { pierre: 600, bois: 200 }, footprint: { w: 0.142, h: 0.112 }, jobs: 8, job: 'ingenieur', days: 420, upkeep: 1.4, tech: 'espace', desc: 'La porte des étoiles.' },
};
export const UPGRADES = { hutte: 'maison', maison: 'immeuble' };

// Quartiers-projets : ils se développent organiquement sur des années,
// bâtiment après bâtiment, au lieu d'apparaître d'un coup.
export const DISTRICT_PROJECTS = {
  residentiel: { name: 'Quartier résidentiel', icon: '🏘️', tier: 1, desc: 'Maisons, parc et école autour d’une place.',
    plan: ['maison','maison','parc','maison','maison','ecole','maison','maison','marche','maison'] },
  agricole: { name: 'Zone agricole', icon: '🌾', tier: 1, desc: 'Fermes en ceinture, grenier au centre.',
    plan: ['ferme','ferme','grenier','ferme','ferme','ferme','parc'] },
  centreville: { name: 'Centre-ville', icon: '🏙️', tier: 3, desc: 'Immeubles, marché, théâtre et parc : la densité belle.',
    plan: ['immeuble','marche','immeuble','parc','immeuble','theatre','immeuble','clinique','immeuble'] },
  campus: { name: 'Campus', icon: '🎓', tier: 3, desc: 'Université, laboratoire, parc et logements étudiants.',
    plan: ['universite','laboratoire','parc','maison','ecole','maison','laboratoire'] },
  industrielle: { name: 'Zone industrielle', icon: '🏭', tier: 4, desc: 'Usines et entrepôts à l’écart, gare de triage imaginaire incluse.',
    plan: ['usine','entrepot','usine','carriere','entrepot','usine'] },
  port: { name: 'Port fluvial', icon: '⚓', tier: 2, desc: 'Marché, entrepôts et maisons le long de la rivière.',
    plan: ['marche','entrepot','maison','entrepot','maison','parc','marche'] },
};
// Quantités de construction automatique débloquées par échelle.
export const QUANTITY_UNLOCK = { 1: 0, 5: 1, 10: 2, 50: 3, 100: 4 };
// Implantations secondaires : le pays se construit au-delà de la capitale.
export const SETTLEMENT_TYPES = {
  village: { name: 'Village satellite', icon: '🏡', tier: 2, cost: { bois: 260, pierre: 120, pieces: 180 }, desc: 'Un deuxième foyer : nourriture et taxes pour la capitale.' },
  port: { name: 'Port', icon: '⚓', tier: 3, cost: { bois: 420, pierre: 300, pieces: 420 }, desc: 'Commerce fluvial et maritime, relations renforcées.' },
  capitale: { name: 'Nouvelle capitale', icon: '👑', tier: 4, cost: { bois: 900, pierre: 1200, pieces: 1600 }, desc: 'Un second cœur politique pour la nation.' },
  orbite: { name: 'Base lunaire', icon: '🌕', tier: 5, cost: {}, desc: 'Colonie hors-planète fondée par mission spatiale.' },
  planete: { name: 'Colonie planétaire', icon: '🪐', tier: 5, cost: {}, desc: 'Ville sur une planète sœur, fondée par mission spatiale.' },
  colonie: { name: 'Colonie outre-mer', icon: '⛵', tier: 3, cost: { bois: 520, pierre: 220, pieces: 700, nourriture: 500 }, desc: 'Une expédition fonde un foyer sur un autre continent : commerce lointain, terres nouvelles.' },
};

// Phase 1 Territoire (2027-01-01) : infrastructures linéaires entre
// lieux réels de la planète. Le tracé par défaut suit le grand cercle,
// échantillonne le terrain planétaire et paie selon distance/relief.
export const INFRASTRUCTURES = {
  route: { name: 'Route', icon: '🛣️', tier: 1, speed: 78, capacity: 420,
    costPer1000Km: { bois: 28, pierre: 38, pieces: 30 }, upkeepPer1000Km: 0.07,
    desc: 'Caravanes rapides, commerce et frontière mieux tenue.' },
  aqueducLigne: { name: 'Aqueduc régional', icon: '💧', tech: 'ingenierie', tier: 3, speed: 0, capacity: 0,
    costPer1000Km: { pierre: 85, pieces: 60 }, upkeepPer1000Km: 0.12,
    desc: 'Eau propre entre deux lieux : santé, croissance et moral.' },
  canal: { name: 'Canal', icon: '🚢', tech: 'ingenierie', tier: 3, speed: 150, capacity: 900,
    costPer1000Km: { bois: 42, pierre: 95, pieces: 85 }, upkeepPer1000Km: 0.14,
    desc: 'Navires intérieurs là où l’eau ou les côtes le permettent.' },
  routeMaritime: { name: 'Route maritime balisée', icon: '🧭', tech: 'navigation', tier: 3, speed: 190, capacity: 1100,
    costPer1000Km: { bois: 34, pierre: 24, pieces: 72 }, upkeepPer1000Km: 0.09,
    desc: 'Ports, phares et cartes : la ligne de vie d’une colonie outre-mer.' },
  rail: { name: 'Voie ferrée', icon: '🚆', tech: 'vapeur', tier: 4, speed: 460, capacity: 1600,
    costPer1000Km: { bois: 65, pierre: 90, pieces: 150 }, upkeepPer1000Km: 0.22,
    desc: 'Trains rapides et lourds entre les grandes villes.' },
  ligneElectrique: { name: 'Ligne électrique', icon: '⚡', tech: 'electricite', tier: 4, speed: 0, capacity: 0,
    costPer1000Km: { bois: 32, pierre: 28, pieces: 105 }, upkeepPer1000Km: 0.13,
    desc: 'Énergie partagée : productivité, lumière et moral.' },
};
export const TRANSPORT_MODES = {
  caravane: { name: 'Caravane', icon: '🐫', speed: 34, capacity: 260 },
  route: { name: 'Convoi routier', icon: '🛒', speed: 78, capacity: 420 },
  navire: { name: 'Navire marchand', icon: '⛵', speed: 170, capacity: 950 },
  canal: { name: 'Péniche', icon: '🚢', speed: 150, capacity: 900 },
  rail: { name: 'Train de fret', icon: '🚆', speed: 460, capacity: 1600 },
};
export const TALENTS = ['genie', 'force', 'politique', 'influence', 'art', 'foi', 'commerce', 'medecine'];
export const TALENT_NAMES = { genie: 'Génie', force: 'Force', politique: 'Politique', influence: 'Influence',
  art: 'Art', foi: 'Foi', commerce: 'Commerce', medecine: 'Médecine' };


export const WONDERS = [
  { id: 'phare', name: 'Le Phare de la Rivière', icon: '🗼', pop: 150, cost: { pierre: 320, bois: 120 },
    desc: 'Guide les voyageurs : migration et commerce renforcés.', x: 1.34, y: 1.28 },
  { id: 'bibliotheque', name: 'La Grande Bibliothèque', icon: '🏛️', pop: 350, tech: 'ecriture', cost: { pierre: 420, bois: 220 },
    desc: 'Le savoir de la cité, conservé pour les siècles : savoir +40 %.', x: 0.78, y: 0.78 },
  { id: 'cathedrale', name: 'La Cathédrale', icon: '⛪', pop: 800, needsFaith: true, cost: { pierre: 750, bois: 260 },
    desc: 'Un siècle de foi en pierre : moral des fidèles et cohésion.', x: 1.16, y: 0.74 },
  { id: 'palais', name: 'Le Palais du Conseil', icon: '🏰', pop: 1000, cost: { pierre: 900, bois: 340 },
    desc: 'Le siège du pouvoir : agitation réduite, prestige immense.', x: 1.0, y: 0.86 },
  { id: 'observatoire', name: 'L’Observatoire', icon: '🔭', pop: 2200, tech: 'imprimerie', cost: { pierre: 1000, bois: 300 },
    desc: 'Les étoiles cartographiées : savoir +50 %, rêves d’espace.', x: 0.62, y: 0.62 },
  { id: 'arche', name: 'L’Arche des Étoiles', icon: '🌌', pop: 8000, tech: 'espace', cost: { pierre: 3600, bois: 900 },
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
const PLACEMENT_GAP = 0.012; // respiration minimale entre deux emprises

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
  mine: ['colline', 'roche', 'montagne', 'plaine'],
  fonderie: ['plaine', 'colline', 'plage'],
  aqueduc: ['plaine', 'colline', 'plage', 'foret'],
  spatioport: ['plaine', 'plage'],
  tour_ciel: ['plaine', 'plage', 'colline'],
  dome_climatique: ['plaine', 'plage', 'colline', 'foret', 'roche'],
  cite_souterraine: ['colline', 'roche', 'montagne', 'plaine'],
  ville_flottante: ['eau', 'plage'],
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
  ingenieur: 'Ingénieur', savant: 'Savant', ouvrier: 'Ouvrier', jardinier: 'Jardinier',
  chercheur: 'Chercheur', artiste: 'Artiste', journaliste: 'Journaliste', enfant: 'Enfant', retraite: 'Retraité',
  mineur: 'Mineur', fondeur: 'Fondeur', banquier: 'Banquier',
};

const FIRST_F = ['Aïcha', 'Léa', 'Maya', 'Noor', 'Inès', 'Sofia', 'Ambre', 'Zélie', 'Mila', 'Eva', 'Lina', 'Romy', 'Alba', 'Nina', 'Iris', 'Célia', 'Maëlle', 'Anaïs', 'Louna', 'Élise'];
const FIRST_M = ['Adam', 'Noah', 'Liam', 'Éli', 'Hugo', 'Louis', 'Raphaël', 'Maël', 'Jules', 'Arthur', 'Timéo', 'Sacha', 'Ezra', 'Nolan', 'Marius', 'Ilan', 'Côme', 'Basile', 'Octave', 'Rémi'];
const LAST = ['Rivière', 'Forêt', 'Pierre', 'Vent', 'Soleil', 'Lune', 'Chêne', 'Braise', 'Source', 'Colline', 'Aube', 'Marée', 'Sable', 'Cendre', 'Rosée', 'Falaise', 'Brume', 'Érable', 'Granit', 'Aurore'];
const TRAITS = ['travailleur', 'paresseux', 'pieux', 'sceptique', 'ambitieux', 'généreux', 'rebelle', 'sociable', 'solitaire', 'inventif', 'prudent', 'audacieux'];

function mulberry32(seed) {
  let a = seed >>> 0;
  const fn = function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  // État exposé : une partie de 100 h ne rejoue pas la même séquence
  // aléatoire après chaque chargement (point 1 du chantier 30 points).
  fn.getState = () => a >>> 0;
  fn.setState = v => { a = v >>> 0; };
  return fn;
}

let nextId = 1;

export class Sim {
  constructor(seed = 1234567) {
    this.seed = seed;
    this.worldSeed = seed;
    this.worldVersion = WORLD_VERSION;
    this.rng = mulberry32(typeof seed === 'string' ? hashSeed(seed) : seed);
    this.day = 0;
    this.res = { nourriture: 90, bois: 65, pierre: 10, savoir: 0, pieces: 20, foi: 0, minerai: 0, metal: 0, produits: 0 };
    this.agents = [];
    this.buildings = []; // {type,x,y}
    this.techs = new Set(['feu']);
    this.research = null; // tech id en cours
    this.researchProgress = 0;
    this.difficulty = 'equilibre';
    this.forest = 1; // santé de la forêt 0..1 (surexploitation)
    this.inequality = 0; this.foodRatio = 1; this._tradeCooldown = {};
    this.projects = []; // quartiers et constructions groupées en développement
    this.settlements = []; // implantations secondaires (échelle pays)
    this.expeditions = []; // colonies outre-mer en traversée (planète jouable)
    this.infrastructures = []; // Phase 1 : lignes entre lieux du territoire
    this.transports = []; // Phase 1 : cargaisons réelles en transit/livrées
    this.living = null; // Phase 2 : faune, catastrophes, santé publique
    this.people = null; // Phase 3 : lignées, cultures, religions, éducation, quêtes
    this.politics = null; // Phase 4 : traités, campagnes, assemblée, cycles
    this.economy = null; // Phase 5 : marché, monnaie/banque, chaînes, compagnies
    this.future = null; // Phase 6 : urbanisme extrême, espace, IA, transhumanisme
    this.soul = null; // Phase 7 : prophéties, mystère, arc 100 M, conseiller
    this.governance = null; // DA hybride B : budgets, grands projets, mandats, ères de pays
    this._nextPlaceSeq = 1;
    this.parties = []; this.prodigies = []; this.awards = []; this.wars = [];
    this._lastAwardYear = 0; this._lastElectionYear = 0;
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
    // Faveur divine, miracles, édits du règne, relèvement anti-soft-lock.
    this.favor = 35;
    this._miracleCooldowns = {}; // id -> jour où le miracle redevient disponible
    this.edicts = { accueil: false, rationAuto: false, entretien: false };
    this._accueilTension = 0; // agitation accumulée par l'édit d'accueil (grande ville)
    this._entretienPaid = false; // l'entretien du jour a-t-il été payé ?
    this._lastReliefDay = -100000; // dernier relèvement (errants accueillis)
    this._lastAbove14Day = 0; // dernier jour où la population dépassait 14
    // Chantier 30 points (2026-12-31) : file de recherche, vacances de
    // rôles, attractivité des grands travaux, choc des lois brutales,
    // suivi de stagnation et objectif saisonnier.
    this.researchQueue = [];
    this.roleVacancies = [];
    this.attractivityBonus = 0;
    this._lawShock = 0;
    this._stagnation = { pop: 3, sinceDay: 0 };
    this.seasonalObjective = null;
    this._aggregateMood = 62;
    this.discoveredContinents = []; // biomes rares découverts (chronique + faveur)
    this._cohortJobCounts = {};
    this.pollution = 0;
    this.drought = 0; this.epidemic = 0; this.epidemicName = null;
    this.priceIndex = 1; // prix du marché : rareté alimentaire et taxes
    this.tierIdx = 0;
    this.neighbors = this.makeNeighbors();
    this.ensureLivingState();
    this.ensurePeopleState();
    this.ensurePoliticsState();
    this.ensureEconomyState();
    this.ensureFutureState();
    this.ensureSoulState();
    this.ensureGovernanceState();
    this.wonders = {}; // id -> {progress 0..1, built, day}
    this.regime = null; // constitution choisie à l'échelle Ville
    this.traditions = []; this.pendingTradition = null;
    this.storyteller = 1; // intensité des événements, liée à la difficulté
    this.victory = false;
    this._yearStart = null;
    this.districts = null; // noms générés quand la ville émerge
    // Fondateurs : 3 habitants
    this.spawn(26, 'f'); this.spawn(28, 'm'); this.spawn(19, 'f');
    this.agents[0].partner = this.agents[1].id; this.agents[1].partner = this.agents[0].id;
    this.registerMarriage(this.agents[0], this.agents[1]);
    if (!this.build('hutte', 0.94, 1.0, true)) this.build('hutte', undefined, undefined, true);
    if (!this.build('hutte', 1.07, 1.0, true)) this.build('hutte', undefined, undefined, true);
    if (!this.build('ferme', 0.88, 1.14, true)) this.build('ferme', undefined, undefined, true);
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
      this._counts = {}; this._allCounts = {}; this._housingCache = 0; this._sitesCache = 0;
      for (const b of this.buildings) {
        this._allCounts[b.type] = (this._allCounts[b.type] || 0) + 1;
        if (b.construction > 0 && !b.upgradingTo) { this._sitesCache++; continue; }
        this._counts[b.type] = (this._counts[b.type] || 0) + 1;
        this._housingCache += (BUILDINGS[b.type].housing || 0) * (1 + Math.max(0, (b.level || 1) - 1) * 0.85);
      }
    }
    return this._counts;
  }
  countB(type) { return this.buildingCounts()[type] || 0; }
  totalB(type) { this.buildingCounts(); return (this._allCounts[type] || 0) + (this.settlements || []).reduce((n, st) => n + (st.buildings || []).filter(b => b.type === type && !b.auto).length, 0); }
  activeSites() { this.buildingCounts(); return this._sitesCache + this.buildings.filter(b => b.upgradingTo || b.upgradingLevel).length + (this.settlements || []).reduce((n, st) => n + (st.buildings || []).filter(b => b.construction > 0 && !b.auto).length, 0) + (this.infrastructures || []).filter(i => i.construction > 0).length; }
  maxSites() { return Math.max(2, Math.min(24, 2 + Math.floor(this.countryPop() / 180))); }
  housing() { this.buildingCounts(); return this._housingCache + Math.round(this.governance?.urbanHousing || 0); }
  diff() { return DIFFICULTIES[this.difficulty] || DIFFICULTIES.equilibre; }
  setDifficulty(id) {
    if (!DIFFICULTIES[id]) return false;
    this.difficulty = id; this.storyteller = DIFFICULTIES[id].storyteller;
    return true;
  }
  // Coût réel : croissant avec le nombre de bâtiments du même type (le
  // 100e immeuble ne coûte pas comme le premier) et selon la difficulté.
  costOf(type) {
    const def = BUILDINGS[type]; if (!def) return {};
    const n = this.totalB(type);
    const rate = def.housing ? 0.09 : type === 'ferme' || type === 'parc' ? 0.04 : 0.055;
    const mult = Math.min(10, 1 + n * rate) * this.diff().cost;
    const out = {};
    for (const [r, c] of Object.entries(def.cost)) out[r] = Math.ceil(c * mult);
    return out;
  }
  upgradeCostOf(building) {
    if (building?.type === 'immeuble') {
      const lvl = building.level || 1; if (lvl >= 5) return null;
      const out = {};
      for (const [r, c] of Object.entries(this.costOf('immeuble'))) out[r] = Math.ceil(c * (0.55 + lvl * 0.3));
      return out;
    }
    const target = UPGRADES[building?.type]; if (!target) return null;
    const out = {};
    for (const [r, c] of Object.entries(this.costOf(target))) out[r] = Math.ceil(c * 0.72);
    return out;
  }
  foodCap() { return (480 + this.countB('grenier') * 680 + this.pop * 1.45 + (this.governance?.foundedCountry ? this.countryPop() * (4 + (this.governance.capacities?.nourriture || 0) * 22) : 0)) * (this.has('poterie') ? 1.5 : 1); }
  stockCap() { return 520 + this.countB('entrepot') * 620 + this.countB('grenier') * 170 + this.pop * 0.9 + (this.governance?.foundedCountry ? this.countryPop() * 1.6 : 0); }
  treasuryCap() { return 950 * Math.pow(this.tierIdx + 1, 1.55) + this.countB('marche') * 420 + this.countB('entrepot') * 520 + this.countryPop() * (this.governance?.foundedCountry ? 3.2 : 0.8); }
  savoirCap() { return 280 + this.countB('ecole') * 180 + this.countB('universite') * 900 + this.countB('laboratoire') * 700 + this.pop * (this.governance?.foundedCountry ? 1.8 : 0.55) + (this.hasWonder('bibliotheque') ? 1200 : 0); }
  // Couverture des services : 0..1 par besoin. La densité sans services
  // ne loge pas vraiment : elle entasse.
  services() {
    const pop = Math.max(1, this.pop);
    const cap = (type) => this.countB(type) * (BUILDINGS[type].serviceCap || 0);
    // Villes agrégées du pays : leurs institutions locales desservent une
    // fraction de leur population sans emprises individuelles (point 9).
    const settlePop = (this.settlements || []).reduce((sum, st) => sum + (st.pop || 0), 0);
    const settleSvc = settlePop * 0.34;
    // Édit d'entretien payé : le trésor absorbe le déficit, les services
    // tiennent (0,97 au lieu de 0,72). Non payé ou édit éteint : dégradation.
    const deficitFactor = this._deficit && pop >= 100
      ? (this.edicts?.entretien && this._entretienPaid ? 0.97 : 0.72) : 1;
    const out = {
      eau: Math.min(1, (pop * 0.46 + cap('aqueduc') + settleSvc * 0.5) / pop),
      sante: Math.min(1, (pop * 0.36 + cap('clinique') * deficitFactor + settleSvc * 0.45) / pop),
      education: Math.min(1, (pop * 0.08 + cap('ecole') * deficitFactor) / Math.max(1, pop * 0.24)),
      securite: Math.min(1, (pop * 0.42 + cap('garde') * deficitFactor + settleSvc * 0.4) / pop),
      commerce: Math.min(1, (pop * 0.26 + cap('marche') + settleSvc * 0.6) / pop),
      foi: Math.min(1, (pop * 0.32 + cap('temple')) / pop),
      vert: Math.min(1, (pop * 0.22 + cap('parc') + settleSvc * 0.35) / pop),
      culture: Math.min(1, (pop * 0.16 + cap('universite') + cap('laboratoire') + cap('theatre')
        + cap('television') + cap('temple') * 0.4) / pop),
    };
    const infraFx = this.infrastructureEffects ? this.infrastructureEffects('capital') : { water: 0, trade: 1, energy: 0 };
    out.eau = Math.min(1, out.eau + infraFx.water * 0.12);
    out.commerce = Math.min(1, out.commerce * infraFx.trade);
    out.culture = Math.min(1, out.culture + infraFx.energy * 0.05);
    const govCap = this.governance?.capacities || {};
    if (this.governance?.foundedCountry) {
      out.eau = Math.min(1, out.eau + (govCap.infrastructures || 0) * 0.28);
      out.sante = Math.min(1, out.sante + (govCap.sante || 0) * 0.42);
      out.education = Math.min(1, out.education + (govCap.education || 0) * 0.55);
      out.securite = Math.min(1, out.securite + (govCap.defense || 0) * 0.4);
      out.commerce = Math.min(1, out.commerce + (govCap.infrastructures || 0) * 0.3);
      out.vert = Math.min(1, out.vert + (govCap.culture || 0) * 0.18);
      out.culture = Math.min(1, out.culture + (govCap.culture || 0) * 0.48);
    }
    out.index = out.eau * 0.18 + out.sante * 0.18 + out.education * 0.12 + out.securite * 0.14
      + out.commerce * 0.1 + out.vert * 0.14 + out.culture * 0.07 + out.foi * 0.07;
    return out;
  }
  // Logement effectif : sans eau/santé/verts, une partie des places est
  // inhabitable en pratique (surpeuplement, maladie, départs).
  effectiveHousing() {
    const h = this.housing();
    if (this.pop < 45) return h;
    const idx = this.services().index;
    return Math.round(h * (0.45 + 0.55 * idx));
  }
  jobsTotal() {
    let n = 0;
    for (const [type, c] of Object.entries(this.buildingCounts())) n += (BUILDINGS[type].jobs || 0) * c;
    return n;
  }

  spawn(age, sex, parents = null, opts = {}) {
    const s = sex || (this.rng() < 0.5 ? 'f' : 'm');
    const lineage = opts.lineage || parents || this.pick(LAST);
    const parentAgents = (opts.parentIds || [])
      .map(id => this.agents.find(x => x.id === id)).filter(Boolean);
    // Héritage : un enfant reçoit une part des talents et parfois le
    // trait d'un parent — les lignées de génies ou de marchands existent.
    const inheritedTalents = {};
    for (const p of parentAgents) {
      const scores = this.talentScores ? this.talentScores(p) : {};
      for (const [talent, score] of Object.entries(scores))
        inheritedTalents[talent] = Math.min(16, (inheritedTalents[talent] || 0)
          + Math.max(0, score - 42) * 0.14);
    }
    const a = {
      id: nextId++, sex: s,
      name: this.pick(s === 'f' ? FIRST_F : FIRST_M) + ' ' + lineage,
      age, health: this.rand(70, 100), mood: this.rand(55, 80),
      hunger: this.rand(70, 95), energy: this.rand(70, 95), social: this.rand(50, 85), meaning: this.rand(40, 75),
      job: age < 14 ? 'enfant' : 'cueilleur',
      faith: opts.faith !== undefined ? opts.faith
        : parentAgents.find(p => p.faith)?.faith
        || (this.faith && this.rng() < 0.5 ? this.faith.name : null),
      trait: parentAgents.length && this.rng() < 0.35
        ? this.pick(parentAgents).trait : this.pick(TRAITS),
      partner: null, partnerSince: null, children: 0, childrenIds: [], lastBirth: -9999,
      wealth: opts.wealth ?? this.rand(0, 10),
      education: opts.education || 0, sick: 0,
      // Phase 3 : généalogie navigable, même après la mort (archive).
      parents: [...(opts.parentIds || [])],
      lineage,
      generation: opts.generation || (parentAgents.length
        ? Math.max(...parentAgents.map(p => p.generation || 1)) + 1 : 1),
      birthDay: this.day - Math.round(age * 360),
      birthPlaceId: opts.placeId || 'capital',
      inheritedTalents,
      crisisMarks: [],
      x: this.rand(0.86, 1.14), y: this.rand(0.9, 1.16), tx: 0, ty: 0, wait: 0,
    };
    a.tx = a.x; a.ty = a.y;
    if (this.agents.length < MAX_AGENTS) this.agents.push(a); else this.aggregatePop += 1;
    if (this.people) this.registerPerson(a, parentAgents);
    return a;
  }

  canBuild(type) {
    const b = BUILDINGS[type];
    if (!b) return false;
    if (b.tech && !this.has(b.tech)) return false;
    if (this.activeSites() >= this.maxSites()) return false;
    return Object.entries(this.costOf(type)).every(([r, c]) => this.res[r] >= c);
  }
  buildBlockReason(type) {
    const b = BUILDINGS[type];
    if (!b) return 'Bâtiment inconnu.';
    if (b.tech && !this.has(b.tech)) return 'Requiert : ' + TECHS.find(t => t.id === b.tech).name;
    if (this.activeSites() >= this.maxSites())
      return `Chantiers saturés (${this.activeSites()}/${this.maxSites()}) : les bras manquent.`;
    const missing = Object.entries(this.costOf(type)).filter(([r, c]) => this.res[r] < c)
      .map(([r, c]) => `${c - Math.floor(this.res[r])} ${r}`).join(', ');
    return missing ? `Il manque : ${missing}.` : '';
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
  placementCheck(type, x, y, ignore = null) {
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
      if (b === ignore) continue;
      const bf = footprintOf(b.type);
      const pairGap = (def.housing && BUILDINGS[b.type].housing) ? 0.017
        : (type === 'parc' || b.type === 'parc') ? 0.006 : PLACEMENT_GAP;
      if (rectsOverlap(rect, { x: b.x, y: b.y, w: bf.w, h: bf.h }, pairGap)) {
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
      const near = this.buildingsNear(x, y, 0.16);
      const neighbours = near.length;
      const housingNear = near.filter(b => BUILDINGS[b.type].housing).length;
      const industryNear = near.filter(b => b.type === 'usine' || b.type === 'carriere').length;
      const civicNear = near.filter(b => ['marche','temple','ecole','clinique','parc'].includes(b.type)).length;
      const terrain = this.terrainTypeFast(x, y);
      // avenues : anneau central + rayons vers les voisins ; bâtir le long
      // des rues donne une ville lisible plutôt qu'un semis aléatoire.
      const ringDist = Math.abs(dCentre - 0.34);
      let avenueDist = ringDist;
      for (const n of this.neighbors) {
        if (n.x === undefined) continue;
        const vx = n.x - WORLD_CENTER.x, vy = n.y - WORLD_CENTER.y;
        const t = Math.max(0, Math.min(1, ((x - WORLD_CENTER.x) * vx + (y - WORLD_CENTER.y) * vy) / (vx * vx + vy * vy || 1)));
        avenueDist = Math.min(avenueDist, Math.hypot(x - (WORLD_CENTER.x + vx * t), y - (WORLD_CENTER.y + vy * t)));
      }
      let score = Math.hypot(x - origin.x, y - origin.y) * 0.55 + prng() * 0.045
        - Math.min(5, neighbours) * 0.035 + Math.min(0.22, avenueDist) * 0.55;
      const def = BUILDINGS[type];
      if (def.housing) {
        // quartiers résidentiels : près des services et des rues, loin des usines
        score += dCentre * 0.85 - Math.min(4, civicNear) * 0.06 + industryNear * 0.22;
        if (type === 'immeuble') score += Math.max(0, dCentre - 0.42) * 1.1; // densité au centre
        if (type === 'hutte') score += Math.max(0, 0.16 - dCentre) * 0.5; // pas de huttes sur la grand-place
      } else if (type === 'ferme') {
        // ceinture agricole : périphérie, plaine, proximité de la rivière
        const riverDist = Math.abs(y - riverY(x, this.worldSeed ?? 0));
        score += Math.max(0, 0.3 - dCentre) * 1.5 + Math.max(0, dCentre - 0.95) * 0.5
          + Math.min(0.5, riverDist) * 0.35 + housingNear * 0.05;
        if (terrain === 'plaine') score -= 0.12;
      } else if (type === 'usine' || type === 'carriere') {
        // zone industrielle/minière à l'écart, de préférence à l'est
        score += Math.max(0, 0.42 - dCentre) * 1.6 + housingNear * 0.16 - Math.max(0, x - 1.15) * 0.18;
        if (type === 'carriere' && (terrain === 'colline' || terrain === 'roche')) score -= 0.16;
      } else if (['marche','temple','ecole','clinique','universite','garde'].includes(type)) {
        score += dCentre * 1.15 - Math.min(5, housingNear) * 0.055; // cœur civique
      } else if (type === 'parc') {
        score += dCentre * 0.5 - Math.min(6, housingNear) * 0.07; // respiration là où on habite
      } else if (type === 'bucheron') {
        if (terrain === 'foret') score -= 0.16;
        score += Math.max(0, 0.25 - dCentre);
      } else {
        score += dCentre * 0.8;
      }
      if (score < bestScore) { bestScore = score; best = { x, y }; }
    };
    // candidats en anneaux autour de l'origine, rayon croissant avec la ville
    const baseR = type === 'ferme' ? 0.34 : type === 'usine' || type === 'carriere' ? 0.4 : 0.06 + Math.min(0.42, Math.sqrt(this.buildings.length) * 0.018);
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
      for (const [r, c] of Object.entries(this.costOf(type))) this.res[r] -= c;
    }
    const firstOfType = !this.buildings.some(b => b.type === type);
    const variant = Math.floor(this.rng() * 3);
    const days = free ? 0 : Math.round((b.days || 45) * 1.55 * (this.has('ingenierie') ? 0.78 : 1));
    const building = { type, x: px, y: py, variant, construction: days, totalDays: days, bornDay: this.day };
    if (type === 'ferme') {
      const riverDist = Math.abs(py - riverY(px, this.worldSeed ?? 0));
      building.quality = Math.max(0.72, Math.min(1.28, 1.22 - riverDist * 0.55 + (this.terrainTypeFast(px, py) === 'plage' ? 0.08 : 0)));
    }
    this.buildings.push(building);
    this._buildingVersion = (this._buildingVersion || 0) + 1;
    if (firstOfType && this.day > 0 && this.eventState) recordEvent(this, {
      family: 'premier-batiment-' + type, category: 'construction', kind: 'joie',
      major: ['temple', 'universite', 'usine', 'spatioport', 'aqueduc'].includes(type),
      title: `Premier ${b.name.toLowerCase()} de la cité`,
      text: `Le premier chantier de ce type s’ouvre : ${b.name.toLowerCase()}. ${b.desc} La silhouette de la communauté change, et avec elle, ce que ses habitants peuvent espérer.`,
      actors: [], place: b.name.toLowerCase(),
      context: { pop: this.pop, season: this.season(), tier: this.tier.id, buildings: [...new Set(this.buildings.map(x => x.type))] },
    });
    return true;
  }
  // Amélioration sur place : hutte → maison → immeuble, sans étaler la ville.
  canUpgrade(building) {
    if (building?.type === 'immeuble') {
      if ((building.level || 1) >= 5 || building.construction > 0) return false;
      if (!this.has('electricite') && (building.level || 1) >= 3) return false;
      if (this.activeSites() >= this.maxSites()) return false;
      return Object.entries(this.upgradeCostOf(building)).every(([r, c]) => this.res[r] >= c);
    }
    const target = UPGRADES[building?.type];
    if (!target || building.construction > 0) return false;
    const def = BUILDINGS[target];
    if (def.tech && !this.has(def.tech)) return false;
    if (this.activeSites() >= this.maxSites()) return false;
    if (!this.placementCheck(target, building.x, building.y, building).ok) return false;
    return Object.entries(this.upgradeCostOf(building)).every(([r, c]) => this.res[r] >= c);
  }
  upgradeBlockReason(building) {
    if (building?.type === 'immeuble') {
      if ((building.level || 1) >= 5) return 'Hauteur maximale atteinte (5 niveaux).';
      if (building.construction > 0) return 'Chantier déjà en cours ici.';
      if (!this.has('electricite') && (building.level || 1) >= 3) return 'Requiert : Électricité (ascenseurs).';
      if (this.activeSites() >= this.maxSites()) return `Chantiers saturés (${this.activeSites()}/${this.maxSites()}).`;
      const missing = Object.entries(this.upgradeCostOf(building)).filter(([r, c]) => this.res[r] < c)
        .map(([r, c]) => `${c - Math.floor(this.res[r])} ${r}`).join(', ');
      return missing ? `Il manque : ${missing}.` : '';
    }
    const target = UPGRADES[building?.type];
    if (!target) return 'Ce bâtiment ne s’améliore pas.';
    if (building.construction > 0) return 'Chantier déjà en cours ici.';
    const def = BUILDINGS[target];
    if (def.tech && !this.has(def.tech)) return 'Requiert : ' + TECHS.find(t => t.id === def.tech).name;
    if (this.activeSites() >= this.maxSites()) return `Chantiers saturés (${this.activeSites()}/${this.maxSites()}).`;
    const check = this.placementCheck(target, building.x, building.y, building);
    if (!check.ok) return `Pas la place pour ${def.name.toLowerCase()} : ${check.reason}`;
    const missing = Object.entries(this.upgradeCostOf(building)).filter(([r, c]) => this.res[r] < c)
      .map(([r, c]) => `${c - Math.floor(this.res[r])} ${r}`).join(', ');
    return missing ? `Il manque : ${missing}.` : '';
  }
  upgradeBuilding(building) {
    if (!this.canUpgrade(building)) return false;
    if (building.type === 'immeuble') {
      for (const [r, c] of Object.entries(this.upgradeCostOf(building))) this.res[r] -= c;
      building.upgradingLevel = (building.level || 1) + 1;
      building.construction = Math.round(150 * (building.level || 1) * (this.has('ingenierie') ? 0.78 : 1));
      building.totalDays = building.construction;
      this._buildingVersion = (this._buildingVersion || 0) + 1;
      return true;
    }
    const target = UPGRADES[building.type];
    for (const [r, c] of Object.entries(this.upgradeCostOf(building))) this.res[r] -= c;
    building.upgradingTo = target;
    building.construction = Math.round((BUILDINGS[target].days || 60) * 1.25 * (this.has('ingenierie') ? 0.78 : 1));
    building.totalDays = building.construction;
    this._buildingVersion = (this._buildingVersion || 0) + 1;
    return true;
  }
  constructionTick() {
    this.ensureTerritoryState();
    for (const st of this.settlements || []) for (const b of st.buildings || []) {
      if (!(b.construction > 0)) continue;
      b.construction -= 1 + (this.has('ingenierie') ? 0.25 : 0);
      if (b.construction <= 0) {
        b.construction = 0;
        this.pushLog(`🏗️ ${st.name} : ${BUILDINGS[b.type].name.toLowerCase()} terminé. La colonie prend forme.`, 'joie');
      }
    }
    for (const infra of this.infrastructures || []) {
      if (!(infra.construction > 0)) continue;
      infra.construction -= 1 + (this.has('ingenierie') ? 0.3 : 0);
      infra.progress = Math.min(1, 1 - Math.max(0, infra.construction) / Math.max(1, infra.totalDays));
      if (infra.construction <= 0) {
        infra.construction = 0; infra.progress = 1; infra.condition = 1;
        this.pushLog(`${INFRASTRUCTURES[infra.type].icon} ${INFRASTRUCTURES[infra.type].name} achevé entre ${infra.fromName} et ${infra.toName} (${infra.km.toLocaleString('fr-CA')} km).`, 'tier');
        recordEvent(this, { family: 'infra-' + infra.id, category: 'gouvernance', kind: 'tier', major: infra.km > 2500,
          title: `${INFRASTRUCTURES[infra.type].name} de ${infra.fromName} à ${infra.toName}`,
          text: `Après ${infra.totalDays} jours de chantier, la ligne relie enfin ${infra.fromName} et ${infra.toName}. Les distances du pays changent de sens.`,
          actors: [], place: infra.toName, context: { pop: this.countryPop(), season: this.season(), tier: this.tier.id } });
      }
    }
    let changed = false;
    const cueilleurs = this._jobCounts?.cueilleur || 0;
    const pace = 1 + Math.min(1.6, cueilleurs / 45) + (this.has('ingenierie') ? 0.25 : 0);
    for (const b of this.buildings) {
      if (!(b.construction > 0)) continue;
      b.construction -= pace;
      if (b.construction <= 0) {
        b.construction = 0;
        if (b.upgradingLevel) {
          b.level = b.upgradingLevel; delete b.upgradingLevel;
          if (this.pop < 900) this.pushLog(`Un immeuble gagne un niveau (${b.level}) : la ville grandit vers le ciel.`, 'joie');
        } else if (b.upgradingTo) {
          const from = BUILDINGS[b.type].name;
          b.type = b.upgradingTo; delete b.upgradingTo;
          if (this.pop < 600) this.pushLog(`${from} devenue ${BUILDINGS[b.type].name.toLowerCase()} : le quartier monte en gamme.`, 'joie');
        } else if (this.pop < 600 && ['temple','ecole','clinique','marche','universite','aqueduc','usine','spatioport','parc'].includes(b.type)) {
          this.pushLog(`Chantier terminé : ${BUILDINGS[b.type].name.toLowerCase()} ouvre ses portes.`, 'joie');
        }
        changed = true;
      }
    }
    if (changed) this._buildingVersion = (this._buildingVersion || 0) + 1;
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
        let spot = this.findBuildSpot(b.type, { x: b.x, y: b.y });
        if (!spot) { // balayage exhaustif avant d'abandonner : aucun bâtiment perdu
          outer: for (let gy = 0.06; gy < WORLD_H - 0.04; gy += 0.02)
            for (let gx = 0.06; gx < WORLD_W - 0.04; gx += 0.02)
              if (this.canPlace(b.type, gx, gy)) { spot = { x: gx, y: gy }; break outer; }
        }
        if (spot) { b.x = spot.x; b.y = spot.y; moved++; }
        kept.push(b); // sans perte : au pire, emplacement hérité conservé tel quel
      }
      this._buildingVersion++;
    }
    this.buildings = kept;
    this._buildingVersion++;
    return moved;
  }

  planet() { return planetFor(this.worldSeed ?? this.seed ?? 0); }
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
      const ll = worldToLatLon(spots[i].x, spots[i].y);
      const pop = Math.round(this.rand(10, 48));
      out.push({
        name, specialty: specialties[i % specialties.length],
        temperament: this.pick(temperaments),
        pop, homePop: pop,
        relation: Math.round(this.rand(-12, 28)),
        tradeDeal: false, lastGift: -9999, distance: Math.round(this.rand(1, 4)),
        x: spots[i].x, y: spots[i].y, lat: ll.lat, lon: ll.lon,
        continentId: 0, overseas: false, distanceKm: distanceKm(CAPITAL_CENTER, ll),
        rareBiome: null, techEra: 0, techProgress: 0,
      });
    }
    // Civilisations des autres continents : présentes dès la fondation,
    // visitables en zoomant sur la sphère. RNG séparé : la démographie
    // et les événements de la capitale ne sont pas perturbés.
    const rng = makeRng(hashSeed(this.worldSeed ?? this.seed ?? 0) ^ 0x77c1);
    for (const city of generateWorldCities(this.worldSeed ?? this.seed ?? 0, this.planet())) {
      if (used.has(city.name)) continue;
      used.add(city.name);
      const local = latLonToWorld(city.lat, city.lon);
      const km = distanceKm(CAPITAL_CENTER, city);
      out.push({
        name: city.name,
        specialty: specialties[Math.floor(rng() * specialties.length)],
        temperament: temperaments[Math.floor(rng() * temperaments.length)],
        pop: city.pop, homePop: city.pop,
        relation: Math.round(-8 + rng() * 34),
        tradeDeal: false, lastGift: -9999,
        distance: Math.max(12, Math.round(km / 170)), // jours de traversée
        x: local.x, y: local.y, lat: city.lat, lon: city.lon,
        continentId: city.continentId, continentName: city.continentName,
        biome: city.biome, rareBiome: city.rareBiome || null,
        overseas: true, distanceKm: km, techEra: 0, techProgress: 0,
      });
    }
    return out;
  }
  // Contact outre-mer : sans navires de haute mer, on peut regarder
  // l'autre continent sur la sphère, pas encore y commercer ni guerroyer.
  overseasBlock(n) {
    return n?.overseas && !this.has('navigation')
      ? 'Navigation hauturière requise pour traverser l’océan.' : null;
  }
  // Découverte d'un continent rare : chronique + faveur, une seule fois.
  discoverContinent(continentId) {
    const cont = this.planet().continents[continentId];
    if (!cont?.rareBiome) return null;
    this.discoveredContinents = this.discoveredContinents || [];
    if (this.discoveredContinents.includes(continentId)) return null;
    this.discoveredContinents.push(continentId);
    for (const sp of this.ensureLivingState().species) if (sp.continentId === continentId) sp.discovered = true;
    const biome = RARE_BIOMES[cont.rareBiome];
    this.favor = Math.min(this.favorMax(), (this.favor || 0) + 8);
    this.pushLog(`${biome.icon} Découverte : ${cont.name || 'un continent'} — ${biome.name}. ${biome.desc}`, 'joie');
    recordEvent(this, {
      family: 'biome-rare-' + cont.rareBiome + '-' + continentId,
      category: 'exploration', kind: 'tier', major: true,
      title: `${biome.icon} ${biome.name}`,
      text: `Les cartographes nomment enfin ${cont.name || 'cette terre'} : ${biome.name.toLowerCase()}. ${biome.desc} La chronique retiendra le jour où le monde s’est élargi.`,
      actors: [], place: cont.name || biome.name,
      context: { pop: this.pop, season: this.season(), tier: this.tier.id },
    });
    return biome;
  }
  neighborTick() {
    if (this.day % 90 !== 0) return; // chaque saison
    const pace = rivalPace(this.year(), this.difficulty);
    for (const n of this.neighbors) {
      if (n.annexed) continue;
      const fx = biomeEffects(n, this.planet());
      // Plafond lui aussi freiné tôt : les grandes villes lointaines
      // ne figent plus à 4 000 habitants dès l'an 1, elles y arrivent.
      const capBase = Math.max((n.homePop || 0) * (0.55 + 0.45 * Math.min(1, pace)),
        140 * Math.pow(2.35, this.tierIdx) * Math.min(1.25, pace));
      const cap = capBase * (n.temperament === 'expansionniste' ? 1.5 : 1) * (0.9 + fx.growth * 0.1);
      const seasonal = this.rand(-0.004, 0.024) * pace * fx.growth
        * (n.temperament === 'expansionniste' ? 1.25 : 1);
      n.pop = Math.max(5, Math.min(cap, n.pop * (1 + seasonal * this.livingEffects(n.id).growth))); // flottant : l'arrondi figeait les petits villages
      // Progrès technique rival : ères franchies lentement au départ,
      // au rythme du joueur ensuite. Visible dans Monde.
      n.techEra = n.techEra || 0; n.techProgress = n.techProgress || 0;
      if (n.techEra < 5) {
        n.techProgress += pace * (0.010 + Math.log10(Math.max(10, n.pop)) * 0.005)
          * (n.temperament === 'marchand' ? 1.15 : 1);
        if (n.techProgress >= 1) {
          n.techProgress = 0; n.techEra++;
          if (n.overseas && this.has('navigation'))
            this.pushLog(`📚 ${n.name} entre dans une nouvelle ère technique (${ERA_TIER[n.techEra] || n.techEra}).`, 'info');
        }
      }
      let drift = this.rand(-2.2, 2.2)
        + (this.laws.immigration - 50) / 60
        + (n.tradeDeal ? 1.1 : 0) + this.treatyRelationDrift(n)
        + (n.temperament === 'expansionniste' && this.pop > n.pop * 1.6 ? -1.6 : 0)
        + (n.temperament === 'pacifique' ? 0.7 : 0);
      n.relation = Math.max(-100, Math.min(100, n.relation + drift));
      if (n.tradeDeal && this.has('monnaie')) {
        this.res.pieces += Math.max(0, (3 + n.relation * 0.09) * (1 + this.tierIdx * 0.35))
          * (n.allied ? 1.8 : 1) * (n.overseas ? 2.6 : 1) * fx.trade * this.infrastructureEffects(n.id).trade * this.livingEffects(n.id).trade
          * this.politicsEffects().trade * (this.hasTreatyClause(n.id, 'commerce') ? 1.22 : 1);
      }
      if (n.allied) this.attractivityBonus = Math.min(14, (this.attractivityBonus || 0) + 0.15);
    }
  }
  giftToNeighbor(idx) {
    const n = this.neighbors[idx];
    if (!n || this.day - n.lastGift < 180 || this.overseasBlock(n)) return false;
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
    if (!n || n.tradeDeal || !this.has('monnaie') || n.relation < 5 || this.overseasBlock(n)) return false;
    const res = this.signTreaty(n.id, ['commerce'], 10, { force: true, free: true, origin: 'commerce' });
    if (!res.ok) return false;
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
        const daily = Math.min(this.res[res], cost / 1750); // ~5 ans de chantier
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
    if (this.regime || this.tierIdx < 3) return false; // constitution à l'échelle Ville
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
    } else if (id === 'grandsTravaux' && this.tierIdx >= 3) {
      const bigCost = Math.round(cost * 4 + (this.res.savoir > 400 ? 0 : 0));
      if (this.res.pieces < bigCost) return false;
      this.res.pieces -= bigCost;
      this.res.savoir = Math.max(0, this.res.savoir - Math.min(this.res.savoir, 300 + this.pop * 0.3));
      this.attractivityBonus = Math.min(16, (this.attractivityBonus || 0) + 7);
      for (const a of this.agents) a.mood = Math.min(98, a.mood + 4);
      this.pushLog('Grands travaux : avenues, fontaines et places neuves. Les migrants en entendent parler au loin.', 'joie');
    } else if (id === 'mecenat') {
      if (this.res.pieces < cost * 2) return false;
      this.res.pieces -= cost * 2;
      this.favor = Math.min(this.favorMax(), (this.favor || 0) + 10);
      this.attractivityBonus = Math.min(16, (this.attractivityBonus || 0) + 4);
      for (const a of this.agents) a.mood = Math.min(98, a.mood + 3);
      this.pushLog('Mécénat : artistes et savants affluent, la cité rayonne.', 'joie');
    } else if (id === 'expedition') {
      if (this.res.pieces < cost * 2) return false;
      this.res.pieces -= cost * 2;
      const luck = this.rng();
      if (luck < 0.62) {
        this.res.nourriture += this.pop * 1.4;
        this.res.bois += 60 + this.pop * 0.12;
        for (const n of this.neighbors || []) if (!n.annexed) n.relation = Math.min(100, n.relation + 3);
        this.pushLog('Expédition fructueuse : grain, bois et nouvelles routes reviennent au port.', 'joie');
      } else {
        this.pushLog('Expédition perdue dans les brumes : le trésor pleure, la chronique retiendra les noms.', 'alerte');
      }
      this.attractivityBonus = Math.min(16, (this.attractivityBonus || 0) + 2);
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
    if (!n || !['nourriture', 'bois', 'pierre'].includes(res) || this.overseasBlock(n)) return false;
    this._tradeCooldown = this._tradeCooldown || {};
    if (this.day - (this._tradeCooldown[idx] ?? -9999) < 30) return false; // une caravane par mois
    amount = Math.sign(amount) * Math.min(Math.abs(amount), 120 + this.pop * 0.6);
    const specialtyBonus = (n.specialty === 'grain' && res === 'nourriture')
      || (n.specialty === 'bois' && res === 'bois') || (n.specialty === 'pierre' && res === 'pierre') ? 0.82 : 1;
    const unit = (this.resourcePrices?.[res] || { nourriture: 0.55, bois: 0.42, pierre: 0.68 }[res])
      * specialtyBonus * (1 - Math.max(-40, Math.min(60, n.relation)) / 320);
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
    this._tradeCooldown[idx] = this.day;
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

  foundFaith(name, doctrine, opts = {}) {
    this.faith = { name, doctrine, founded: this.day };
    this.ensurePeopleState();
    const religion = this.registerReligion(name, doctrine, {
      foundedDay: this.day, originPlaceId: opts.originPlaceId || 'capital',
      origin: opts.origin || 'foi fondatrice',
      founderId: opts.founder?.id || null, founderName: opts.founder?.name || null,
      initialShare: opts.initialShare ?? 0.16,
    });
    if (opts.founder) {
      opts.founder.faith = name;
      const lineage = this.ensureLineage(opts.founder.lineage, opts.founder);
      lineage.prestige = Math.min(100, lineage.prestige + 6);
    }
    this.pushLog(`Une foi nouvelle naît : ${name}${opts.founder ? `, prêchée par ${opts.founder.name}` : ''}.`, 'foi');
    if (this.eventState && this.day > 0) recordEvent(this, {
      family: 'fondation-foi-' + religion.id, category: 'foi', kind: 'foi', major: true,
      title: `Naissance de ${name}`,
      text: `Une foi nouvelle voit le jour : ${name}${opts.founder ? `, portée par ${opts.founder.name}` : ''}${opts.origin ? ` (${opts.origin})` : ''}. Compassion ${Math.round(doctrine.compassion * 100)} %, rigueur ${Math.round(doctrine.rigueur * 100)} %, prosélytisme ${Math.round(doctrine.proselytisme * 100)} %. Ce que les habitants en feront, nul ne le sait encore.`,
      actors: opts.founder ? [opts.founder.name] : [],
      context: { pop: this.pop, season: this.season(), tier: this.tier.id },
    });
    return religion;
  }

  // ---------- faveur divine, miracles, édits, relèvement ----------
  favorMax() {
    return Math.min(150, 100 + this.countB('temple') * 10 + (this.faith ? 15 : 0));
  }
  canCastMiracle(id) {
    const m = MIRACLES[id];
    if (!m) return { ok: false, reason: 'Miracle inconnu.' };
    const readyDay = this._miracleCooldowns?.[id] || 0;
    if (this.day < readyDay)
      return { ok: false, reason: `Recharge : encore ${readyDay - this.day} jour${readyDay - this.day > 1 ? 's' : ''} avant de pouvoir recommencer.` };
    if ((this.favor || 0) < m.cost)
      return { ok: false, reason: `Faveur insuffisante : ${Math.floor(this.favor || 0)}/${m.cost}.` };
    return { ok: true, reason: 'Prêt.' };
  }
  // Gain borné par le plafond de stockage (×1,15 de marge) : un miracle
  // remplit les greniers, il ne crée pas de stocks absurdes.
  _gainCapped(key, gain, cap) {
    const ceiling = cap * 1.15;
    if (this.res[key] < ceiling) this.res[key] = Math.min(ceiling, this.res[key] + gain);
  }
  _boostMood(amount) {
    for (const a of this.agents) a.mood = Math.min(98, a.mood + amount);
  }
  castMiracle(id) {
    const check = this.canCastMiracle(id);
    if (!check.ok) return { ok: false, reason: check.reason };
    const m = MIRACLES[id];
    const pop = this.pop;
    this.favor -= m.cost;
    this._miracleCooldowns = this._miracleCooldowns || {};
    this._miracleCooldowns[id] = this.day + m.cooldownDays;
    let msg;
    if (id === 'pluie') {
      const gain = Math.max(60, pop * 2.2);
      this._gainCapped('nourriture', gain, this.foodCap());
      this.drought = 0;
      this._boostMood(2);
      msg = `🌧️ Miracle de la pluie : les nuages s’ouvrent sur la colonie, les champs boivent et les greniers se remplissent (+${Math.round(gain)} nourriture).`;
      this.pushLog(msg, 'foi');
    } else if (id === 'inspiration') {
      const gain = Math.max(40, pop * 0.8);
      this._gainCapped('savoir', gain, this.savoirCap());
      let researchNote = '';
      if (this.research) {
        const tech = TECHS.find(t => t.id === this.research);
        if (tech) {
          this.researchProgress = Math.min(tech.cost, (this.researchProgress || 0) + tech.cost * 0.3);
          researchNote = ` La recherche (${tech.name.toLowerCase()}) fait un bond.`;
        }
      }
      msg = `💡 Miracle de l’inspiration : une idée traverse la cité comme une étincelle (+${Math.round(gain)} savoir).${researchNote}`;
      this.pushLog(msg, 'foi');
    } else if (id === 'apaisement') {
      this.unrest = Math.max(0, this.unrest - 22);
      this._boostMood(5);
      const sick = this.agents.filter(a => a.sick > 0);
      const healed = Math.ceil(sick.length / 2);
      for (let i = 0; i < healed; i++) sick[i].sick = 0;
      msg = `🕊️ Miracle de l’apaisement : les cœurs se calment, les querelles s’éteignent${healed ? ` et ${healed} malade${healed > 1 ? 's se relèvent' : ' se relève'}` : ''}.`;
      this.pushLog(msg, 'foi');
    } else { // caravane
      const pieces = Math.max(50, pop * 0.9);
      const food = Math.max(40, pop * 1.1);
      this._gainCapped('pieces', pieces, this.treasuryCap());
      this._gainCapped('nourriture', food, this.foodCap());
      for (const n of this.neighbors || []) if (!n.annexed) n.relation = Math.min(100, n.relation + 4);
      msg = `🐫 Miracle de la caravane : des marchands lointains arrivent chargés de grain et de pièces (+${Math.round(pieces)} pièces, +${Math.round(food)} nourriture), et les voisins sourient.`;
      this.pushLog(msg, 'joie');
    }
    return { ok: true, msg };
  }
  setEdict(id, on) {
    if (!EDICTS[id]) return false;
    if (!this.edicts) this.edicts = { accueil: false, rationAuto: false, entretien: false };
    this.edicts[id] = !!on;
    return true;
  }
  // Quotidien : régénération de la faveur, tensions d'accueil.
  // Mensuel : rationnement automatique et relèvement anti-soft-lock.
  // Tout est O(1) : tick() est appelé des milliers de fois par les tests.
  divineTick() {
    if (this.pop > 14) this._lastAbove14Day = this.day;
    const temples = this.countB('temple');
    let rate = 0.06 + Math.min(0.3, temples * 0.05) + (this.faith ? 0.04 : 0);
    const mood = this.avgMood ?? 50;
    rate *= mood < 40 ? 0.5 : mood > 75 ? 1.3 : 1;
    this.favor = Math.min(this.favorMax(), (this.favor || 0) + rate);
    // Édit d'accueil : +0,01 d'agitation par jour au-delà de 200 habitants,
    // accumulée (plafond 6) puis résorbée quand l'édit s'éteint ou la ville
    // rapetisse. Elle s'ajoute à l'agitation calculée dans social().
    if (this.edicts?.accueil && this.pop > 200)
      this._accueilTension = Math.min(6, (this._accueilTension || 0) + 0.01);
    else if (this._accueilTension > 0)
      this._accueilTension = Math.max(0, this._accueilTension - 0.02);
    if (this.day % 30 !== 0) return; // le reste est mensuel
    // Édit de rationnement automatique : bascule selon les réserves.
    if (this.edicts?.rationAuto && this.pop > 0) {
      const foodDays = this.res.nourriture / (this.pop * 0.62);
      if (foodDays < 45 && !this.laws.rationnement) {
        this.laws.rationnement = true;
        this.pushLog(`🍞 Édit de rationnement : les réserves tombent à ${Math.floor(foodDays)} jours, les rations sont réduites par décret.`, 'alerte');
      } else if (foodDays > 90 && this.laws.rationnement) {
        this.laws.rationnement = false;
        this.pushLog(`🍞 Édit de rationnement : les greniers sont pleins (${Math.floor(foodDays)} jours de réserves), le rationnement est levé.`, 'joie');
      }
    }
    // Relèvement anti-soft-lock : pas de game over, on se relève toujours.
    // Une colonie minuscule (≤ 14) étouffée par un régime oppressif, ou
    // stagnante depuis des années, accueille des errants — au plus une fois
    // tous les deux ans, donc le régime extrême reste nettement pire qu'un
    // régime équilibré, mais il ne fige plus à 3-6 habitants pour toujours.
    // Suivi de stagnation : population figée sous le prochain palier.
    if (!this._stagnation || this.pop > this._stagnation.pop * 1.12) {
      this._stagnation = { pop: this.pop, sinceDay: this.day };
    }
    const nextTierPop = TIERS[this.tierIdx + 1]?.pop || Infinity;
    const stagnating = this.day - (this._stagnation?.sinceDay || 0) > 1080
      && this.pop < nextTierPop * 0.9 && this.tierIdx <= 2;
    if ((this.pop <= 14 || stagnating) && this.day > 720 && this.day - (this._lastReliefDay ?? -100000) > 720) {
      const L = this.laws;
      const oppressive = L.taxes >= 35 || L.heuresTravail >= 11 || L.immigration <= 20;
      const stagnant = this.day - (this._lastAbove14Day || 0) > 1800;
      if (oppressive || stagnant || stagnating) {
        const n = 3 + Math.floor(this.rng() * 2) + (stagnating ? Math.min(6, Math.floor(this.pop / 6)) : 0);
        for (let i = 0; i < n; i++) this.spawn(Math.floor(this.rand(18, 36)));
        this.stats.migrants += n;
        // Ils n'arrivent pas les mains vides : provisions partagées, et
        // l'espoir d'un sang neuf calme la colonie.
        this._gainCapped('nourriture', Math.max(30, n * 10), this.foodCap());
        this._boostMood(3);
        this.unrest = Math.max(0, this.unrest - 5);
        this._lastReliefDay = this.day;
        this.pushLog(`Des errants demandent asile : ${n} voyageurs épuisés rejoignent la colonie, partagent leurs provisions et le feu. La colonie se relève.`, 'joie');
      }
    }
  }

  // Changement de loi avec inertie (point 14) : les ruptures brutales
  // secouent la société, les ajustements doux restent gratuits.
  setLaw(id, value) {
    if (!(id in this.laws)) return false;
    const before = this.laws[id];
    this.laws[id] = value;
    if (typeof before === 'number' && typeof value === 'number') {
      const span = id === 'heuresTravail' ? 4 : 60;
      const shock = Math.abs(value - before) / span;
      if (shock > 0.18) {
        this._lawShock = Math.min(10, (this._lawShock || 0) + shock * 7);
        this.pushLog('La réforme brutale secoue la cité : les factions réagissent, le moral tangue quelques mois.', 'alerte');
      }
    } else if (before !== value && this.pop > 120) {
      this._lawShock = Math.min(10, (this._lawShock || 0) + 1.6);
    }
    return true;
  }
  // Prévision saisonnière (point 18) : ce que la saison qui vient exige.
  seasonalForecast() {
    const idx = Math.floor((this.day % 360) / 90);
    const next = ['Printemps', 'Été', 'Automne', 'Hiver'][(idx + 1) % 4];
    const daysLeft = 90 - (this.day % 90);
    const foodDays = this.pop ? this.res.nourriture / (this.pop * 0.62) : 999;
    const target = next === 'Hiver' ? 75 : next === 'Printemps' ? 45 : 35;
    return { next, daysLeft, foodDays: Math.round(foodDays), target,
      ready: foodDays >= target,
      advice: foodDays >= target
        ? `Réserves prêtes pour ${next.toLowerCase()} (${Math.round(foodDays)} jours).`
        : `${next} dans ${daysLeft} jours : vise ${target} jours de réserves, tu en as ${Math.round(foodDays)}.` };
  }
  // Objectif saisonnier procédural, né de l'état du monde (point 18).
  seasonalTick() {
    if (this.day % 90 !== 0) return;
    const o = this.seasonalObjective;
    if (o && !o.done && this.day <= o.until) {
      const met = o.kind === 'reserves' ? this.res.nourriture / Math.max(1, this.pop * 0.62) >= o.target
        : o.kind === 'logement' ? this.effectiveHousing() - this.pop >= o.target
        : o.kind === 'moral' ? (this.avgMood ?? 0) >= o.target
        : this.res.pieces >= o.target;
      if (met) {
        o.done = true;
        this.favor = Math.min(this.favorMax(), (this.favor || 0) + 6);
        this.pushLog(`Objectif de saison atteint : ${o.title}. La faveur du ciel grandit.`, 'joie');
      }
    }
    if (!o || this.day > o.until || o.done) {
      const foodDays = this.pop ? this.res.nourriture / (this.pop * 0.62) : 999;
      const room = this.effectiveHousing() - this.pop;
      const pick = foodDays < 55 ? { kind: 'reserves', target: Math.round(foodDays + 25),
          title: `Porter les réserves à ${Math.round(foodDays + 25)} jours avant la fin de la saison` }
        : room < Math.max(4, this.pop * 0.1) ? { kind: 'logement', target: Math.round(Math.max(4, this.pop * 0.12)),
          title: 'Dégager du logement effectif pour les familles qui arrivent' }
        : (this.avgMood ?? 60) < 72 ? { kind: 'moral', target: 74,
          title: 'Ramener le moral moyen à 74 % cette saison' }
        : { kind: 'tresor', target: Math.round(this.res.pieces + 60 + this.pop * 0.4),
          title: 'Remplir le trésor pour les grands travaux' };
      this.seasonalObjective = { ...pick, until: this.day + 90, done: false, season: this.season() };
    }
  }
  // ---------- boucle principale : 1 jour ----------
  tick() {
    this.day++;
    const L = this.laws;
    const adults = this.agents.filter(a => a.age >= 14 && a.age < 70);
    const workers = adults.filter(a => a.health > 8 && !a.sick);
    this.assignJobs(workers);
    this.constructionTick();
    this.projectTick();
    this.expeditionTick();
    this.transportTick();
    this.livingTick();
    this.peopleTick();
    this.settlementTick();
    this.institutionTick();
    this.produce(workers);
    this.consume();
    this.ageAndHealth();
    this.social();
    this.faithSpread();
    this.researchTick();
    this.economyDaily(workers);
    this.migration();
    this.divineTick(); // faveur, édits mensuels, relèvement anti-soft-lock
    this.neighborTick();
    this.warTick();
    this.politicsTick();
    this.economyTick();
    this.futureTick();
    this.soulTick();
    this.governanceTick();
    this.wonderTick();
    tickEvents(this);
    this.calendarTick();
    this.seasonalTick();
    this.checkTier();
    this.moveAgents();
    // population agrégée : bornée par le logement EFFECTIF et les services,
    // elle décline quand la cité ne peut plus la porter.
    if (this.aggregatePop > 0) {
      const cap = this.effectiveHousing()
        + (this.settlements || []).reduce((sum, st) => sum + (st.pop || 0) * 0.4, 0);
      const room = cap - this.pop;
      const svcIdx = this.services().index;
      if (room > 0 && !this.famine) {
        // Naissances + migration agrégées : la grande ville attire (point 8).
        const rate = (0.00012 + svcIdx * 0.00022 + Math.max(0, (this.avgMood ?? 60) - 55) * 0.000005
          + (this.attractivityBonus || 0) * 0.000018) * this.diff().growth
          * (this.governance?.foundedCountry ? 0.18 : 1); // un pays croît en décennies, pas en mois
        this.aggregatePop += Math.min(room, this.aggregatePop * rate + this.pop * rate * 0.25);
      } else this.aggregatePop += room * 0.0012; // reflux graduel
      // Mortalité agrégée, adoucie par santé et eau.
      this.aggregatePop *= 1 - 0.000035 * (1.6 - svcIdx) * (this.has('medecineModerne') ? 0.6 : 1);
      if (this.foodRatio < 0.7) this.aggregatePop *= 0.9992;
      this.aggregatePop = Math.max(0, this.aggregatePop);
      // Les notables se renouvellent depuis les cohortes : jamais de
      // civilisation zombie sans visages (point 8).
      if (this.day % 30 === 0 && this.agents.length < Math.min(MAX_AGENTS, this.pop)
          && this.aggregatePop > 4) {
        const n = Math.min(6, Math.floor(this.aggregatePop / 4), MAX_AGENTS - this.agents.length);
        for (let i = 0; i < n; i++) {
          this.aggregatePop -= 1;
          const before = this.agents.length;
          this.spawn(Math.floor(this.rand(16, 48)));
          if (this.agents.length === before) this.aggregatePop += 1;
        }
      }
    }
    if (this.attractivityBonus > 0) this.attractivityBonus = Math.max(0, this.attractivityBonus - 0.004);
    if (this._lawShock > 0) this._lawShock = Math.max(0, this._lawShock - 0.01);
    // Plafonds de stockage réels : l'excédent se perd graduellement
    // (pourriture, vols, gaspillage) plutôt que de s'accumuler à l'infini.
    const decay = (value, cap, rate = 0.012) => {
      if (value <= cap) return value;
      const ratio = value / Math.max(1, cap);
      const effective = Math.min(0.22, rate * (1 + Math.log10(Math.max(1, ratio)) * 2.2));
      return cap + (value - cap) * (1 - effective);
    };
    this.res.nourriture = decay(this.res.nourriture, this.foodCap(), 0.09);
    this.res.bois = decay(this.res.bois, this.stockCap(), 0.05);
    this.res.pierre = decay(this.res.pierre, this.stockCap() * 0.85, 0.05);
    this.res.pieces = decay(this.res.pieces, this.treasuryCap(), 0.032);
    this.res.savoir = decay(this.res.savoir, this.savoirCap(), 0.075);
    this.res.foi = decay(this.res.foi, 350 + this.countB('temple') * 320, 0.02);
    for (const r of ['minerai', 'metal', 'produits']) this.res[r] = decay(this.res[r] || 0, this.stockCap() * 0.5, 0.035);
    // forêt : surexploitation vs repousse (la loi environnement aide)
    const bucherons = this._jobCounts?.bucheron || 0;
    this.forest = Math.max(0.12, Math.min(1,
      this.forest - bucherons * 0.000045 + 0.00035 + this.laws.environnement * 0.000006));
    for (const r of ['bois', 'pierre', 'pieces', 'foi', 'nourriture', 'minerai', 'metal', 'produits']) this.res[r] = Math.max(0, this.res[r] || 0);
    this.res.savoir = Math.max(0, this.res.savoir);
  }

  assignJobs(workers) {
    const slots = {};
    for (const [type, n] of Object.entries(this.buildingCounts())) {
      const def = BUILDINGS[type];
      if (def.jobs) slots[def.job] = (slots[def.job] || 0) + def.jobs * n;
    }
    // priorité alimentaire si famine
    const hungry = this.res.nourriture < this.pop * 2;
    const order = hungry
      ? ['agriculteur', 'bucheron', 'tailleur', 'soignant', 'garde', 'pretre', 'enseignant', 'savant', 'marchand', 'artisan', 'mineur', 'fondeur', 'banquier', 'ouvrier', 'ingenieur', 'magasinier', 'jardinier', 'chercheur', 'artiste', 'journaliste']
      : ['agriculteur', 'bucheron', 'tailleur', 'artisan', 'mineur', 'fondeur', 'marchand', 'banquier', 'enseignant', 'savant', 'soignant', 'pretre', 'garde', 'ouvrier', 'ingenieur', 'magasinier', 'jardinier', 'chercheur', 'artiste', 'journaliste'];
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
    // Socle alimentaire calculé sur le besoin réel : un agriculteur nourrit
    // environ 7 personnes (agriculture comprise, saisons moyennées).
    const farmersNeeded = Math.ceil(this.pop / (this.has('agriculture') ? 7.2 : 5.2) * (hungry ? 1.45 : 1.12));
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
    this._jobCounts = {};
    for (const a of this.agents) this._jobCounts[a.job] = (this._jobCounts[a.job] || 0) + 1;
  }

  // Flux des cohortes (point 8) : au-delà des agents individuels, la
  // population agrégée travaille les postes restants des bâtiments,
  // produit, paie des impôts et fait vivre la cité. Coût borné : un
  // calcul par métier, jamais par habitant.
  cohortFlows() {
    const agg = Math.max(0, this.aggregatePop || 0);
    this._cohortJobCounts = {};
    if (agg < 1) return { food: 0, wood: 0, stone: 0, savoir: 0, pieces: 0, foi: 0 };
    const cohortWorkers = agg * 0.52;
    const slots = {};
    for (const [type, n] of Object.entries(this.buildingCounts())) {
      const def = BUILDINGS[type];
      if (def.jobs) slots[def.job] = (slots[def.job] || 0) + def.jobs * n;
    }
    // les villes du pays offrent des postes agrégés proportionnels
    const settlePop = (this.settlements || []).reduce((sum, st) => sum + (st.pop || 0), 0);
    slots.agriculteur = (slots.agriculteur || 0) + settlePop * 0.10 + (this.governance?.foundedCountry ? this.pop * 0.10 * (0.45 + (this.governance.capacities?.nourriture || 0)) : 0);
    slots.artisan = (slots.artisan || 0) + settlePop * 0.05;
    slots.marchand = (slots.marchand || 0) + settlePop * 0.04;
    let remaining = cohortWorkers;
    const counts = {};
    for (const [job, slot] of Object.entries(slots)) {
      const free = Math.max(0, slot - (this._jobCounts?.[job] || 0));
      const take = Math.min(free, remaining);
      if (take > 0) { counts[job] = take; remaining -= take; }
    }
    if (remaining > 0) counts.cueilleur = remaining;
    this._cohortJobCounts = counts;
    const seasonFactor = { Printemps: 1, Été: 1.25, Automne: 1.1, Hiver: 0.58 }[this.season()];
    const droughtFactor = (this.drought > 0 ? 0.45 : 1) * this.livingEffects('capital').food;
    const techProd = (this.has('electricite') ? 1.25 : 1) * (this.has('vapeur') ? 1.18 : 1)
      * (this.has('informatique') ? 1.15 : 1);
    const svc = this.services().index;
    const eff = (0.55 + svc * 0.55) * techProd * (this.laws.heuresTravail / 8);
    const out = { food: 0, wood: 0, stone: 0, savoir: 0, pieces: 0, foi: 0 };
    for (const [job, n] of Object.entries(counts)) {
      switch (job) {
        case 'agriculteur': out.food += n * 3.55 * eff * seasonFactor * droughtFactor * (this.has('agriculture') ? 1.35 : 1) / (1 + this.countB('ferme') / 90); break;
        case 'cueilleur': {
          // La forêt nourrit un village, pas une métropole : rendement
          // saturant des cueilleurs agrégés (point 8).
          const effN = 220 * (1 - Math.exp(-n / 220));
          out.food += effN * 1.3 * eff * seasonFactor * droughtFactor;
          out.wood += effN * 0.12 * eff;
          break;
        }
        case 'bucheron': out.wood += n * 1.1 * eff * (0.35 + 0.65 * this.forest); break;
        case 'tailleur': out.stone += n * 0.85 * eff; break;
        case 'artisan': out.pieces += n * 0.52 * eff; break;
        case 'marchand': out.pieces += n * 0.78 * eff * this.priceIndex; break;
        case 'ouvrier': out.pieces += n * 0.76 * eff; this.pollution += n * 0.000004; break;
        case 'pretre': out.foi += n * 0.4 * eff; out.savoir += n * 0.06 * eff; break;
        case 'enseignant': out.savoir += n * 0.38 * eff; break;
        case 'savant': out.savoir += n * 0.95 * eff; break;
        case 'chercheur': out.savoir += n * 1.1 * eff; break;
        case 'ingenieur': out.savoir += n * 0.2 * eff; break;
        case 'artiste': out.pieces += n * 0.3 * eff; out.foi += n * 0.05 * eff; break;
        case 'journaliste': out.pieces += n * 0.44 * eff; out.savoir += n * 0.12 * eff; break;
      }
    }
    return out;
  }
  produce(workers) {
    const L = this.laws;
    const hoursFactor = L.heuresTravail / 8;
    const seasonFactor = { Printemps: 1, Été: 1.25, Automne: 1.1, Hiver: 0.58 }[this.season()];
    const droughtFactor = (this.drought > 0 ? 0.45 : 1) * this.livingEffects('capital').food;
    const techProd = (this.has('electricite') ? 1.25 : 1) * (this.has('vapeur') ? 1.18 : 1);
    // rendements décroissants : terres, forêt et marché saturent
    const fermes = this.buildings.filter(b => b.type === 'ferme' && !(b.construction > 0));
    const landQuality = fermes.length ? fermes.reduce((sum, b) => sum + (b.quality || 1), 0) / fermes.length : 1;
    const farmFactor = landQuality / (1 + fermes.length / 70);
    const woodFactor = (0.35 + 0.65 * this.forest) / (1 + this.countB('bucheron') / 45);
    const stoneFactor = 1 / (1 + this.countB('carriere') / 40);
    const marketFactor = 1 / (1 + Math.max(0, (this._jobCounts?.marchand || 0) + (this._jobCounts?.artisan || 0)) / Math.max(30, this.pop * 0.16));
    let food = 0, wood = 0, stone = 0, savoir = 0, pieces = 0, foi = 0;
    for (const a of workers) {
      const skill = 0.7 + a.education * 0.06 + (a.trait === 'travailleur' ? 0.25 : a.trait === 'paresseux' ? -0.25 : 0);
      const base = hoursFactor * skill * techProd;
      switch (a.job) {
        case 'agriculteur': food += 4.45 * base * seasonFactor * droughtFactor * farmFactor * (this.has('agriculture') ? 1.35 : 1); break;
        case 'cueilleur': food += 1.3 * base * seasonFactor * droughtFactor; wood += 0.22 * base * woodFactor; break;
        case 'bucheron': wood += 1.18 * base * woodFactor * (1 - L.environnement / 260); break;
        case 'tailleur': stone += 0.88 * base * stoneFactor; break;
        case 'artisan': pieces += 0.55 * base * marketFactor * (this.hasTradition('artisans-libres') ? 1.25 : 1); break;
        case 'marchand': pieces += 0.8 * base * marketFactor * (1 + this.pop / 2600) * (this.hasWonder('phare') ? 1.35 : 1) * (this.hasTradition('marchands-lointains') ? 1.3 : 1) * this.priceIndex; break;
        case 'ouvrier': pieces += 0.78 * base * marketFactor; this.pollution += 0.0011 * (1 - L.environnement / 160); break;
        case 'pretre': foi += 0.42 * base; savoir += 0.06 * base; break;
        case 'enseignant': savoir += 0.4 * base; break;
        case 'savant': savoir += 1.0 * base; break;
        case 'ingenieur': savoir += 0.22 * base; break;
        case 'jardinier': this.pollution = Math.max(0, this.pollution - 0.0006); break;
        case 'chercheur': savoir += 1.15 * base; break;
        case 'artiste': pieces += 0.3 * base * marketFactor; foi += 0.05 * base; break;
        case 'journaliste': pieces += 0.45 * base * marketFactor; savoir += 0.12 * base; break;
        case 'banquier': pieces += 0.34 * base * marketFactor; savoir += 0.05 * base; break;
        case 'mineur': case 'fondeur': break; // stocks intermédiaires : chaînes mensuelles Phase 5
      }
      a.wealth += 0.02 * base * (L.proprietePrivee ? 1 : 0.3) * Math.max(0.05, 1 - a.wealth / 220);
    }
    // savoir diffus : curiosité des habitants, amplifiée par les médias
    if (this.has('ecriture')) savoir *= 1.3;
    if (this.has('imprimerie')) savoir *= 1.6;
    if (this.has('informatique')) savoir *= 1.8;
    savoir += this.pop * (this.has('ecriture') ? 0.0003 : 0.00018) + Math.min(workers.length, 60) * 0.008 + Math.max(0, workers.length - 60) * 0.0011;
    if (this.hasWonder('bibliotheque')) savoir *= 1.4;
    if (this.hasWonder('observatoire')) savoir *= 1.5;
    if (this.hasTradition('ecoles-ouvertes')) savoir *= 1.25;
    // Phase 3 : alphabétisation et culture du savoir, effets bornés.
    const peopleFx = this.peopleEffects('capital');
    const politicsFx = this.politicsEffects();
    savoir *= peopleFx.savoir * politicsFx.savoir;
    pieces *= (0.97 + peopleFx.trade * 0.03) * politicsFx.trade * this.economyEffects().trade;
    // Phase 6 : IA, urbanisme extrême et satellites, effets bornés.
    const futureFx = this.futureEffects();
    savoir *= futureFx.research;
    pieces *= futureFx.trade;
    food *= 1 + (futureFx.production - 1) * 0.35;
    // Phase 7 : révélation du mystère, bonus borné et permanent.
    const soulFx = this.soulEffects();
    savoir *= soulFx.research; pieces *= soulFx.trade; food *= soulFx.food;
    wood *= 1 + (futureFx.production - 1) * 0.3;
    stone *= 1 + (futureFx.production - 1) * 0.3;
    const cohort = this.cohortFlows();
    food += cohort.food; wood += cohort.wood; stone += cohort.stone;
    savoir += cohort.savoir; pieces += cohort.pieces; foi += cohort.foi;
    this.res.nourriture += food; this.res.bois += wood; this.res.pierre += stone;
    // le savoir nourrit la recherche en cours ; sinon il s'accumule (plafonné)
    if (this.research) this.researchProgress = (this.researchProgress || 0) + savoir;
    else this.res.savoir += savoir;
    this.res.foi += foi;
    this._privateIncome = pieces; // revenu privé : seul l'impôt nourrit le trésor
    const densityPollution = Math.max(0, this.countB('immeuble') - this.countB('parc') * 6) * 0.000012;
    this.pollution = Math.max(0, Math.min(4, this.pollution * (this.hasTradition('foret-sacree') ? 0.994 : 0.997)
      + densityPollution - L.environnement * 0.00003 - this.countB('parc') * 0.00004));
    this._prod = { food, wood, stone, savoir, pieces };
  }

  consume() {
    const need = this.pop * (this.laws.rationnement ? 0.45 : 0.62) * this.diff().consume;
    const eaten = Math.min(this.res.nourriture, need);
    this.res.nourriture -= eaten;
    this.foodRatio = need > 0 ? eaten / need : 1; // pénurie graduée, pas binaire
    this.famine = this.foodRatio < 0.82;
    this.res.nourriture *= this.has('poterie') ? 0.9992 : 0.9975;
  }

  ageAndHealth() {
    const svc = this.services();
    const careRatio = svc.sante;
    const aqueduct = svc.eau > 0.75;
    const dead = [];
    for (const a of this.agents) {
      const augYears = a.augmentedYears || 0;
      a.age += (augYears && a.age > 45 ? 0.42 : 1) / 360; // longévité Phase 6
      a.hunger = Math.max(0, Math.min(100, a.hunger + (this.foodRatio < 0.6 ? -3.2 : this.foodRatio < 0.85 ? -1.4 : 3.4) + this.rand(-1, 1)));
      a.energy = Math.max(0, Math.min(100, a.energy + (this.laws.heuresTravail > 10 ? -2.5 : 1.5)));
      // maladie
      const density = Math.min(2.2, this.pop / Math.max(60, this.effectiveHousing()));
      if (!a.sick && this.rng() < (this.epidemic > 0 ? 0.0035 : 0.00042) * (1.7 - svc.eau) * density) a.sick = this.rand(4, 12);
      if (a.sick > 0) {
        a.sick = Math.max(0, a.sick - 1 - careRatio * 2 - (this.laws.santeGratuite ? 0.5 : 0));
        a.health -= 0.42 * (1 - careRatio * 0.7);
      } else {
        a.health += (a.hunger > 40 ? 0.26 : -0.5) + (svc.eau - 0.55) * 0.16 + (svc.vert - 0.45) * 0.08 - Math.min(0.4, this.pollution * 0.09);
      }
      if (a.age > 55 + (a.augmentedYears || 0) * 0.7) a.health -= (a.age - 55 - (a.augmentedYears || 0) * 0.7) * 0.012 * (this.has('medecineModerne') ? 0.55 : 1);
      a.health = Math.max(0, Math.min(100, a.health));
      // éducation des enfants
      if (a.age >= 5 && a.age < 16) {
        if (svc.education > 0.15 || this.laws.ecoleObligatoire)
          a.education = Math.min(10, a.education + 0.0045
            * Math.max(svc.education, this.laws.ecoleObligatoire ? 0.35 : 0)
            * (0.55 + this.literacyOf('capital') * 0.9
              + (this.people?.educationLevel || 0) * 0.07));
      }
      const lifeShift = (a.augmentedYears || 0) * 0.85;
      const deathP = a.health <= 0 ? 1 : (a.age > 75 + lifeShift ? 0.0022 : a.age > 60 + lifeShift ? 0.0005 : 0.00004) * (this.has('medecineModerne') ? 0.6 : 1);
      if (this.rng() < deathP) dead.push(a);
    }
    if (dead.length) {
      const byId = new Map(this.agents.map(x => [x.id, x]));
      for (const d of dead) {
        this.stats.morts++;
        const heir = this.registerDeath(d);
        if (d.role && !heir) {
          this.roleVacancies = this.roleVacancies || [];
          if (!this.roleVacancies.includes(d.role)) this.roleVacancies.push(d.role);
          this.pushLog(`Le poste de ${d.role} est vacant après la mort de ${d.name} : nomme un successeur dans Peuple.`, 'alerte');
        }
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
    const housingRatio = Math.min(1, this.effectiveHousing() / Math.max(1, this.pop));
    const svc = this.services();
    const guards = this.agents.filter(a => a.job === 'garde').length;
    const security = svc.securite;
    // humeur moyenne -> agitation
    let moodSum = 0;
    const livingMood = this.livingEffects('capital').mood - (this._disasterShock || 0);
    const peopleFx = this.peopleEffects('capital');
    const futureFx = this.futureEffects(); // une fois par jour, jamais par agent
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
        - (this.famine ? 18 : 0) - (L.rationnement && !this.famine ? 4.5 : 0) - (this._lawShock || 0)
        + (this.pop < 25 ? (25 - this.pop) * 0.45 : 0) // espoir des débuts
        // attentes croissantes avec l'échelle : ce qui suffisait au village
        // ne suffit plus à la cité (eau, santé, école, sécurité, verts)
        - (this.tierIdx >= 2 ? (1 - svc.eau) * 7 + (1 - svc.sante) * 7 + (1 - svc.securite) * 6 : 0)
        - (this.tierIdx >= 3 ? (1 - svc.education) * 6 + (1 - svc.vert) * 7 + (1 - svc.commerce) * 4 : 0)
        - (this.tierIdx >= 4 ? (1 - svc.culture) * 5 : 0)
        - this.inequality * (this.laws.aideSociale < 25 ? 9 : 4)
        - (this.foodRatio < 0.85 ? (0.85 - this.foodRatio) * 26 : 0)
        - (this._deficit && this.pop >= 150 ? 2.5 : 0) // services publics en faillite
        + eventModifier(this, 'mood') + livingMood + peopleFx.mood + this.politicsEffects().mood + this.economyEffects().mood + futureFx.mood;
      a.mood += (Math.max(2, Math.min(98, target)) - a.mood) * 0.06;
      moodSum += a.mood;
    }
    const agentMood = this.agents.length ? moodSum / this.agents.length : 50;
    // Humeur des cohortes : elle suit services, nourriture et taxes.
    const aggTarget = 52 + (svc.index - 0.55) * 34 - this.laws.taxes * 0.32
      - (this.famine ? 20 : 0) - (this.laws.rationnement && !this.famine ? 4 : 0)
      + (this.attractivityBonus || 0) * 0.4 - (this._lawShock || 0);
    this._aggregateMood = (this._aggregateMood ?? 62) + (Math.max(2, Math.min(98, aggTarget)) - (this._aggregateMood ?? 62)) * 0.03;
    const aggW = Math.max(0, this.aggregatePop || 0);
    this.avgMood = (agentMood * this.agents.length + this._aggregateMood * aggW)
      / Math.max(1, this.agents.length + aggW);
    if (this.day % 10 === 0 || this._angriest === undefined) {
      const big = this.pop >= 80 ? this.factions().filter(f => f.members >= this.pop * 0.05) : [];
      this._angriest = big.length ? Math.min(...big.map(f => f.sat)) : 60;
    }
    const angriest = this._angriest;
    this.unrest = Math.max(0, Math.min(100,
      (55 - this.avgMood) * 1.7 + Math.max(0, L.taxes - 22) * 1.15
      + (L.heuresTravail - 9) * 4 - security * 16 - (this.faith ? 4 : 0)
      + (this.famine ? 16 : 0) + this.inequality * 14 + this.roleEffects().unrest + (this._lawShock || 0) * 0.7 + Math.max(0, 32 - angriest) * 0.3 - (this.hasWonder('palais') ? 7 : 0) - (this.hasTradition('garde-civique') ? 6 : 0) + (this._accueilTension || 0) + eventModifier(this, 'unrest') + peopleFx.unrest + this.economyEffects().unrest + futureFx.unrest));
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
        this.registerMarriage(singles[i], singles[i + 1]);
      }
    }
    const room = this.effectiveHousing() - this.pop;
    const childShare = this.agents.filter(x => x.age < 14).length / Math.max(1, this.agents.length);
    const byId = new Map(this.agents.map(x => [x.id, x]));
    for (const a of this.agents) {
      if (a.sex !== 'f' || !a.partner || a.age < 18 || a.age > 42) continue;
      const partner = byId.get(a.partner);
      if (!partner) continue;
      if (this.day - (a.lastBirth ?? -9999) < 1080) continue; // espacement des naissances
      let p = 0.00062 * this.diff().growth * (room > 0 ? 1.35 : 0.22) * (this.foodRatio < 0.8 ? 0.35 : 1)
        * (0.5 + a.mood / 110) * (0.55 + svc.index * 0.6)
        * (this.pop < 30 ? 1.55 : 1)
        * Math.max(0.12, 1.15 - childShare * 1.9)          // pyramide des âges réaliste
        * Math.max(0.25, 1 - a.children * 0.16);           // familles nombreuses plus rares
      if (this.rng() < p) {
        const baby = this.spawn(0, null, a.lineage || a.name.split(' ').slice(1).join(' '),
          { parentIds: [a.id, partner.id], lineage: a.lineage });
        a.children++; partner.children++; a.lastBirth = this.day;
        this.stats.naissances++;
        if (this.pop < 80) this.pushLog(`Naissance : ${baby.name} rejoint la colonie.`, 'joie');
      }
    }
  }

  faithSpread() {
    if (!this.faith) {
      // Prophète émergent : un notable réel, souvent né d'une crise
      // traversée (épidémie, catastrophe) ou d'une espèce vénérée.
      const crisis = this.activeOutbreak() || this.ensureLivingState().disasters[0];
      const chance = crisis ? 0.004 : 0.0012;
      if (this.pop >= 30 && this.rng() < chance) {
        const prophet = this.topTalents(16).find(e => e.talent === 'foi')?.agent
          || this.agents.find(a => a.trait === 'pieux' && a.age >= 18);
        const species = this.ensureLivingState().species
          .find(sp => sp.continentId === 0 && (sp.policy === 'protegee' || sp.role === 'merveille'));
        const cause = this.activeOutbreak() ? 'epidemie' : crisis ? 'catastrophe' : 'prophète';
        const name = religionName(this.worldSeed ?? this.seed, {
          placeName: crisis?.placeName || null, speciesName: species?.name || null,
          cause, serial: this.ensurePeopleState().seq,
        });
        this.foundFaith(name,
          { compassion: this.rand(0.35, 0.95), rigueur: this.rand(0.15, 0.85), proselytisme: this.rand(0.3, 0.95) },
          { founder: prophet, origin: crisis
            ? `née pendant ${crisis.name || DISASTERS[crisis.type]?.name || 'une crise'}`
            : 'prophète émergent', originPlaceId: crisis?.placeId || 'capital' });
        this.pushLog(`Un prophète parcourt les rues et prêche une foi nouvelle${prophet ? ` : ${prophet.name}` : ''}.`, 'foi');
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
    if (!tech) { this.research = null; this.researchProgress = 0; return; }
    if ((this.researchProgress || 0) >= tech.cost) {
      this.researchProgress = 0;
      this.techs.add(tech.id);
      this.research = null;
      const nextId = (this.researchQueue || []).shift();
      if (nextId && this.canResearch(nextId)) {
        const nt = TECHS.find(x => x.id === nextId);
        this.research = nextId;
        this.researchProgress = Math.min(nt.cost * 0.85, this.res.savoir);
        this.res.savoir -= this.researchProgress;
        this.pushLog(`La recherche enchaîne : ${nt.name}.`, 'tech');
      }
      const eraBefore = this.era();
      this.pushLog(`Découverte : ${tech.name} !`, 'tech');
      recordEvent(this, {
        family: 'decouverte-' + tech.id, category: 'savoir', kind: 'tech', major: tech.era >= 3,
        title: `Découverte : ${tech.name.toLowerCase()}`,
        text: `${tech.desc} En l’an ${this.year()}, avec ${this.pop} habitants, la communauté franchit un seuil dont elle ne mesurera les effets que dans des années.`,
        actors: [], context: { pop: this.pop, season: this.season(), tier: this.tier.id },
      });
      if (this.era() !== eraBefore) {
        this.pushLog(`NOUVELLE ÈRE : ${this.era()} commence.`, 'tier');
        recordEvent(this, {
          family: 'ere-' + tech.id, category: 'savoir', kind: 'tier', major: true,
          title: `${this.era()} commence`,
          text: `Les anciens raconteront l’an ${this.year()} comme un avant et un après. ${tech.name} change ce que ${this.pop} habitants peuvent bâtir, espérer et exiger.`,
          actors: [], context: { pop: this.pop, season: this.season(), tier: this.tier.id },
        });
      }
    }
  }
  canResearch(id) {
    const t = TECHS.find(x => x.id === id);
    if (!t || this.techs.has(id)) return false;
    if (t.prereq && !this.has(t.prereq)) return false;
    if (this.tierIdx < t.era) return false; // une ère se mérite à son échelle
    return true;
  }
  researchBlockReason(id) {
    const t = TECHS.find(x => x.id === id);
    if (!t) return 'Technologie inconnue.';
    if (this.techs.has(id)) return 'Déjà découverte.';
    if (t.prereq && !this.has(t.prereq)) return 'Requiert d’abord : ' + TECHS.find(x => x.id === t.prereq).name;
    if (this.tierIdx < t.era) return `Requiert l’échelle ${ERA_TIER[t.era]} (actuellement ${this.tier.name}).`;
    return '';
  }
  startResearch(id) {
    if (!this.canResearch(id)) return false;
    const t = TECHS.find(x => x.id === id);
    this.researchQueue = (this.researchQueue || []).filter(q => q !== id);
    if (this.research && this.research !== id) {
      // File de recherche : on enchaîne sans y repenser (point 16).
      this.researchQueue.push(id);
      this.pushLog(`File de recherche : ${t.name} suivra ${TECHS.find(x => x.id === this.research)?.name}.`, 'info');
      return true;
    }
    this.research = id;
    this.researchProgress = Math.min(t.cost * 0.85, this.res.savoir);
    this.res.savoir -= this.researchProgress;
    return true;
  }
  researchETA() {
    if (!this.research) return null;
    const tech = TECHS.find(t => t.id === this.research);
    const rate = Math.max(0.05, this._prod?.savoir || 0.4);
    return Math.ceil(Math.max(0, tech.cost - (this.researchProgress || 0)) / rate);
  }

  economyDaily(workers) {
    // Prix par ressource : rareté relative aux stocks et aux besoins.
    const foodDays = this.pop ? this.res.nourriture / (this.pop * 0.62) : 60;
    const scarcity = Math.max(0, Math.min(1.2, (24 - foodDays) / 24));
    this.priceIndex = Math.max(0.65, Math.min(2.6, 1 + scarcity * 1.05 + (this.drought > 0 ? 0.3 : 0) + (1 - this.livingEffects('capital').food) * 0.35 + this.prevalenceAt('capital') * 0.5));
    const stockRatio = (v, cap) => Math.max(0, Math.min(1, v / Math.max(1, cap)));
    const marketPrices = this.ensureEconomyState().market.prices;
    this.resourcePrices = {
      nourriture: marketPrices.nourriture || 0.55 * this.priceIndex,
      bois: marketPrices.bois || 0.42 * (1.55 - stockRatio(this.res.bois, this.stockCap())) * (2 - this.forest),
      pierre: marketPrices.pierre || 0.68 * (1.5 - stockRatio(this.res.pierre, this.stockCap())),
      minerai: marketPrices.minerai, metal: marketPrices.metal, produits: marketPrices.produits,
    };
    const L = this.laws;
    const taxBase = (this._privateIncome || 0) + (workers.length + (this.aggregatePop || 0) * 0.52) * 0.07;
    const efficiency = (this.has('monnaie') ? 1 : 0.38) / (1 + Math.max(0, L.taxes - 25) * 0.04);
    const collected = taxBase * (L.taxes / 100) * efficiency * 1.55
      * (this.regime === 'monarchie' ? 1.25 : this.regime === 'commune' ? 0.78 : 1) * this.economyEffects().credit;
    this.res.pieces += collected;
    // Édit d'entretien : le trésor paie chaque jour pour que les services
    // ne se dégradent pas en déficit (voir services()). Tout ou rien :
    // si le trésor ne peut pas payer, l'édit ne protège pas ce jour-là.
    this._entretienPaid = false;
    if (this.edicts?.entretien) {
      const cost = Math.max(0.2, this.pop * 0.004);
      this._entretienCost = cost;
      if (this.res.pieces >= cost) {
        this.res.pieces -= cost;
        this._entretienPaid = true;
      }
    }
    // Entretien réel de chaque bâtiment achevé + salaires publics.
    let upkeep = 0;
    for (const [type, n] of Object.entries(this.buildingCounts()))
      upkeep += (BUILDINGS[type].upkeep || 0.01) * n;
    const WAGES = { enseignant: 0.035, soignant: 0.04, garde: 0.038, pretre: 0.02,
      savant: 0.055, ingenieur: 0.05, magasinier: 0.018, jardinier: 0.02, banquier: 0.045 };
    let wages = 0;
    for (const [job, wage] of Object.entries(WAGES)) wages += ((this._jobCounts?.[job] || 0) + (this._cohortJobCounts?.[job] || 0)) * wage;
    for (const st of this.settlements || []) upkeep += this.settlementStats(st).upkeep;
    for (const infra of this.infrastructures || []) if (infra.construction <= 0) upkeep += (infra.upkeep || 0) * Math.max(0.35, infra.condition ?? 1);
    upkeep = (upkeep + wages) * (this.has('informatique') ? 0.72 : 1) * this.diff().upkeep;
    const aid = Math.min(this.res.pieces + collected, this.pop * 0.0042 * (L.aideSociale / 50));
    const services = (L.santeGratuite ? this.pop * 0.0022 : 0)
      + (L.ecoleObligatoire ? this.agents.filter(a => a.age >= 5 && a.age < 16).length * 0.008 : 0)
      + (this.people?.educationLevel || 0) * this.countryPop() * 0.0011
      + (L.religionEtat && this.faith ? this.countB('temple') * 0.03 : 0);
    const expenses = upkeep + aid + services;
    const paid = Math.min(this.res.pieces, expenses);
    this.res.pieces -= paid;
    this._deficit = expenses > paid + 0.01;
    if (this.day % 30 === 0) for (const infra of this.infrastructures || []) {
      if (infra.construction > 0) continue;
      infra.condition = Math.max(0.3, Math.min(1, (infra.condition ?? 1) + (this._deficit ? -0.035 : 0.018)));
    }
    this._aidFunded = expenses > 0 ? Math.min(1, paid / expenses) : 1;
    if (aid > 0 && !this._deficit) this.res.nourriture += aid * 0.5;
    this._taxDay = collected;
    this._expenseDay = expenses;
    this._upkeepDay = upkeep;
    // inégalités : part de richesse des 10 % les plus riches (échantillon)
    if (this.day % 30 === 0 && this.agents.length > 40) {
      const wealth = this.agents.map(a => a.wealth).sort((a, b) => b - a);
      const total = wealth.reduce((sum, v) => sum + v, 0) || 1;
      const top = wealth.slice(0, Math.max(1, Math.floor(wealth.length / 10))).reduce((sum, v) => sum + v, 0);
      this.inequality = Math.max(0, Math.min(1, (top / total - 0.18) * 1.5));
    }
  }

  migration() {
    if (this.day % 30 !== 0) return; // les gens bougent au rythme des mois
    const room = this.effectiveHousing() - this.pop;
    const svc = this.services();
    const foodDays = this.pop ? this.res.nourriture / (this.pop * 0.62) : 99;
    const jobsFree = Math.max(0, this.jobsTotal() - (this._jobCounts ? Object.entries(this._jobCounts)
      .filter(([j]) => !['cueilleur','enfant','retraite','sans'].includes(j)).reduce((sum, [, n]) => sum + n, 0) : 0));
    if (room > 0 && foodDays > 16 && this.foodRatio > 0.85) {
      const baseAttract = (this.avgMood - 50) / 42 + (this.laws.immigration - 50) / 75
        + (svc.index - 0.55) * 1.1 + (jobsFree > 4 ? 0.35 : 0)
        + (this.pop < 20 ? 0.8 : 0) + (this.hasWonder('phare') ? 0.3 : 0)
        + (this.hasTradition('accueil') ? 0.35 : 0) + (this.attractivityBonus || 0) * 0.09 - this.unrest / 130
        + (this.peopleEffects('capital').recruit - 1) * 1.4 + this.politicsEffects().recruit;
      // Édit d'accueil : +35 % d'attractivité quand elle est positive, plus
      // un socle qui aide même une colonie mal aimée à attirer quelqu'un.
      const attract = baseAttract + (this.edicts?.accueil ? 0.22 + Math.max(0, baseAttract) * 0.35 : 0);
      if (attract > 0) {
        const cap = this.pop < 40 ? (this.day % 60 === 0 ? 1 : 0) : Math.max(1, Math.round(this.pop * (0.0048 + Math.max(0, this.tierIdx - 2) * 0.0022) * this.diff().growth)); // les grandes villes attirent
        const n = Math.min(room, cap, Math.max(0, Math.round(attract * cap * this.rand(0.5, 1.3))));
        for (let i = 0; i < n; i++) this.spawn(Math.floor(this.rand(16, 45)));
        if (n > 0) {
          this.stats.migrants += n;
          if (this.pop < 300) this.pushLog(`${n} migrant${n > 1 ? 's' : ''} rejoignent la colonie, attirés par sa réputation.`, 'joie');
        }
      }
    }
    // émigration : malheur, famine ou services effondrés font partir les gens
    const misery = (this.avgMood < 40 ? (40 - this.avgMood) / 40 : 0)
      + (this.foodRatio < 0.75 ? 0.5 : 0) + (svc.index < 0.35 && this.pop > 120 ? 0.35 : 0)
      + (this.unrest > 55 ? 0.4 : 0);
    if (misery > 0.25 && this.pop > 14) {
      const leaving = Math.min(this.agents.length - 8,
        Math.max(1, Math.round(this.pop * 0.006 * misery * this.rand(0.6, 1.4))));
      for (let i = 0; i < leaving && this.agents.length > 8; i++) {
        const idx = Math.floor(this.rng() * this.agents.length);
        const [gone] = this.agents.splice(idx, 1);
        if (this.pop < 200 && i === 0) this.pushLog(`${gone.name} quitte la colonie, déçu par les conditions de vie.`, 'alerte');
      }
      if (this.aggregatePop > 0) this.aggregatePop *= (1 - 0.004 * misery);
    }
  }

  // Les événements vivent dans src/events.js (moteur procédural contextuel).
  resolveEvent(choiceId) { return resolvePendingEvent(this, choiceId); }
  get pendingEvent() { return this.eventState?.pending || null; }
  get chronicle() { return this.eventState?.chronicle || []; }

  tierRequirements(idx = this.tierIdx + 1) {
    const tier = TIERS[idx];
    if (!tier) return [];
    const req = tier.req || {};
    const country = this.countryPop();
    const out = [{ label: `${tier.pop.toLocaleString('fr-CA')} habitants (pays)`, ok: country >= tier.pop,
      detail: `${country.toLocaleString('fr-CA')} / ${tier.pop.toLocaleString('fr-CA')}` }];
    for (const techId of req.techs || []) {
      const t = TECHS.find(x => x.id === techId);
      out.push({ label: `Technologie : ${t.name}`, ok: this.has(techId), detail: this.has(techId) ? 'découverte' : 'à découvrir' });
    }
    for (const [type, n] of Object.entries(req.buildings || {})) {
      // Les villes du pays comptent leurs institutions agrégées (point 9).
      const credit = (this.settlements || []).reduce((sum, st) =>
        sum + ((st.level || 1) >= 4 && ['marche','ecole','clinique','parc','temple'].includes(type) ? 1 : 0)
        + ((st.level || 1) >= 7 && ['universite','aqueduc','usine'].includes(type) ? 1 : 0), 0);
      const have = this.countB(type) + credit;
      out.push({ label: `${BUILDINGS[type].name} ×${n}`, ok: have >= n,
        detail: `${have} / ${n} achevé${n > 1 ? 's' : ''}${credit ? ' (dont villes du pays)' : ''}` });
    }
    if (req.regime) out.push({ label: 'Une constitution', ok: !!this.regime, detail: this.regime ? 'adoptée' : 'à adopter (onglet Lois)' });
    if (req.wonder) {
      const w = WONDERS.find(x => x.id === req.wonder);
      out.push({ label: w.name, ok: this.hasWonder(req.wonder), detail: this.hasWonder(req.wonder) ? 'achevée' : 'à bâtir' });
    }
    if (req.tradeDeals) {
      const deals = this.neighbors.filter(n => n.tradeDeal && !n.annexed).length;
      out.push({ label: `${req.tradeDeals} accords commerciaux`, ok: deals >= req.tradeDeals, detail: `${deals} / ${req.tradeDeals}` });
    }
    if (req.minRelation) {
      const active = this.neighbors.filter(n => !n.annexed);
      const worst = active.length ? Math.min(...active.map(n => n.relation)) : 100;
      out.push({ label: `Relations ≥ ${req.minRelation} avec tous les voisins`, ok: worst >= req.minRelation,
        detail: `plus basse : ${Math.round(worst)}` });
    }
    return out;
  }
  nextTierReady() {
    if (this.tierIdx >= TIERS.length - 1) return false;
    return this.tierRequirements().every(r => r.ok);
  }
  checkTier() {
    while (this.tierIdx < TIERS.length - 1 && this.nextTierReady()) {
      this.tierIdx++;
      this.pushLog(`ÉCHELLE SUPÉRIEURE : votre ${TIERS[this.tierIdx - 1].name.toLowerCase()} devient une ${this.tier.name.toLowerCase()} ! ${this.tier.desc}`, 'tier');
      recordEvent(this, {
        family: 'echelle-' + this.tier.id, category: 'gouvernance', kind: 'tier', major: true,
        title: `De ${TIERS[this.tierIdx - 1].name.toLowerCase()} à ${this.tier.name.toLowerCase()}`,
        text: `Avec ${this.pop} habitants en l’an ${this.year()}, ses institutions et ses technologies, la communauté change d’échelle. ${this.tier.desc} Ce qui fonctionnait avant ne suffira plus : les attentes montent avec la taille.`,
        actors: [], context: { pop: this.pop, season: this.season(), tier: this.tier.id },
      });
      this.res.pieces += 40 * this.tierIdx;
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


  // ---------- placement hybride : automatique logique par défaut ----------
  quantityUnlocked(qty) { return this.tierIdx >= (QUANTITY_UNLOCK[qty] ?? 99); }
  // Construit qty bâtiments placés logiquement (urbanisme de findBuildSpot).
  // Au-delà de 1, ils deviennent un projet qui se développe dans le temps,
  // limité par ressources, chantiers et espace : pas de spam gratuit.
  buildAuto(type, qty = 1) {
    if (!BUILDINGS[type] || !this.quantityUnlocked(qty)) return 0;
    if (qty === 1) return this.build(type) ? 1 : 0;
    // Quantité réelle (point 10) : ×100 livre 100 bâtiments, étalés sur
    // des années de chantiers — annoncé comme tel, jamais tronqué en silence.
    const queued = (this.projects || []).reduce((sum, pr) =>
      sum + (pr.kind === 'groupe' ? pr.remaining : pr.plan.length), 0);
    if (queued + qty > 400) return 0;
    this.projects.push({ kind: 'groupe', type, remaining: qty, total: qty,
      day: this.day, nextDay: this.day });
    const years = Math.max(1, Math.round(qty * 40 / 360));
    this.pushLog(`Projet lancé : ${qty} × ${BUILDINGS[type].name.toLowerCase()}, bâtis progressivement là où la ville les appelle (~${years} an${years > 1 ? 's' : ''} de chantiers).`, 'info');
    return qty;
  }
  startDistrictProject(id) {
    const def = DISTRICT_PROJECTS[id];
    if (!def || this.tierIdx < def.tier) return false;
    if (this.projects.some(pr => pr.kind === 'quartier' && pr.id === id)) return false;
    this.projects.push({ kind: 'quartier', id, plan: [...def.plan], total: def.plan.length,
      day: this.day, nextDay: this.day });
    this.pushLog(`Grand projet : ${def.name.toLowerCase()} — il grandira organiquement, rue après rue.`, 'tier');
    recordEvent(this, {
      family: 'quartier-' + id, category: 'construction', kind: 'joie', major: true,
      title: `Naissance d’un quartier : ${def.name.toLowerCase()}`,
      text: `${def.desc} En l’an ${this.year()}, la ${this.tier.name.toLowerCase()} de ${this.pop} habitants se donne un nouveau morceau de ville, pensé comme un ensemble plutôt qu’accumulé au hasard.`,
      actors: [], context: { pop: this.pop, season: this.season(), tier: this.tier.id },
    });
    return true;
  }
  cancelProject(index) {
    if (!this.projects?.[index]) return false;
    const [pr] = this.projects.splice(index, 1);
    this.pushLog(`Projet annulé : ${pr.kind === 'groupe' ? pr.remaining + ' × ' + BUILDINGS[pr.type].name.toLowerCase() : 'quartier'} ne verra pas le jour.`, 'info');
    return true;
  }
  projectTick() {
    if (!this.projects?.length) return;
    for (const pr of this.projects) {
      if (this.day < pr.nextDay) continue;
      // Les bras libres démarrent plusieurs chantiers du même projet :
      // le débit suit la taille de la civilisation (point 10).
      let started = 0;
      const burst = Math.max(1, Math.floor(this.maxSites() / 3));
      while (started < burst) {
        const type = pr.kind === 'groupe' ? (pr.remaining > 0 ? pr.type : null) : pr.plan[0];
        if (!type) break;
        if (pr.placeId && pr.placeId !== 'capital' ? this.buildAt(pr.placeId, type) : (this.canBuild(type) && this.build(type))) {
          if (pr.kind === 'groupe') pr.remaining--;
          else pr.plan.shift();
          started++;
        } else break;
      }
      pr.nextDay = this.day + (started ? 20 + Math.floor(this.rng() * 24) : 45);
    }
    const before = this.projects.length;
    this.projects = this.projects.filter(pr => pr.kind === 'groupe' ? pr.remaining > 0 : pr.plan.length > 0);
    if (this.projects.length < before) this.pushLog('Un grand projet de quartier est achevé. La ville a un nouveau visage.', 'joie');
  }

  // ---------- Phase 1 : territoire, colonies constructibles, lignes, transports ----------
  ensureTerritoryState() {
    this.infrastructures = Array.isArray(this.infrastructures) ? this.infrastructures : [];
    this.transports = Array.isArray(this.transports) ? this.transports : [];
    this._nextPlaceSeq = this._nextPlaceSeq || 1;
    const slug = name => String(name || 'lieu').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'lieu';
    for (const n of this.neighbors || []) if (!n.id) n.id = 'voisin-' + slug(n.name);
    for (const st of this.settlements || []) {
      if (!st.id) st.id = 'implantation-' + (this._nextPlaceSeq++);
      if (!Array.isArray(st.buildings)) {
        st.buildings = [];
        // Les implantations héritées reçoivent le noyau visible qu'elles
        // représentaient déjà en cohorte : aucun habitant ni stock perdu.
        for (const type of ['hutte', 'hutte', 'ferme']) {
          const spot = this.findSettlementSpot(st, type);
          if (spot) st.buildings.push({ type, x: spot.x, y: spot.y, variant: st.buildings.length % 3,
            construction: 0, totalDays: 0, bornDay: st.foundedDay || 0, inherited: true });
        }
      }
      st.stock = { nourriture: 160, bois: 60, pierre: 30, pieces: 40, savoir: 0, foi: 0, minerai: 0, metal: 0, produits: 0, ...(st.stock || {}) };
      if (st.autoExport === undefined) st.autoExport = true;
      if (st.mood === undefined) st.mood = 62;
    }
    return this;
  }
  capitalPlace() {
    return { id: 'capital', kind: 'capital', name: 'Capitale', pop: this.pop,
      lat: CAPITAL_CENTER.lat, lon: CAPITAL_CENTER.lon, continentId: 0, overseas: false };
  }
  territoryPlaces(includeNeighbors = true) {
    this.ensureTerritoryState();
    const out = [this.capitalPlace(),
      ...(this.settlements || []).map(st => ({ ...st, kind: 'implantation' }))];
    if (includeNeighbors) out.push(...(this.neighbors || []).filter(n => !n.annexed && n.lat !== undefined)
      .map(n => ({ ...n, kind: 'voisin' })));
    return out;
  }
  placeById(id) {
    if (id === 'capital') return this.capitalPlace();
    this.ensureTerritoryState();
    const st = (this.settlements || []).find(x => x.id === id);
    if (st) return { ...st, kind: 'implantation' };
    const n = (this.neighbors || []).find(x => x.id === id);
    return n ? { ...n, kind: 'voisin' } : null;
  }
  settlementById(id) {
    this.ensureTerritoryState();
    return (this.settlements || []).find(x => x.id === id) || null;
  }
  settlementBuildingCounts(st, finishedOnly = true) {
    const out = {};
    for (const b of st?.buildings || []) {
      if (finishedOnly && b.construction > 0) continue;
      out[b.type] = (out[b.type] || 0) + 1;
    }
    return out;
  }
  settlementStats(st) {
    const counts = this.settlementBuildingCounts(st);
    let housing = 0, jobs = 0, upkeep = 0;
    const services = {};
    for (const [type, n] of Object.entries(counts)) {
      const def = BUILDINGS[type];
      housing += (def.housing || 0) * n;
      jobs += (def.jobs || 0) * n;
      upkeep += (def.upkeep || 0) * n;
      if (def.service) services[def.service] = (services[def.service] || 0) + (def.serviceCap || 0) * n;
    }
    const fx = this.infrastructureEffects(st.id);
    const pop = Math.max(1, st.pop || 1);
    const serviceIndex = Math.min(1, 0.34
      + Math.min(0.22, (services.eau || 0) / pop * 0.22 + fx.water * 0.12)
      + Math.min(0.16, (services.sante || 0) / pop * 0.16)
      + Math.min(0.12, (services.commerce || 0) / pop * 0.12 * fx.trade)
      + Math.min(0.1, (services.vert || 0) / pop * 0.1)
      + Math.min(0.08, (services.education || 0) / pop * 0.08)
      + fx.energy * 0.05);
    return { counts, housing, jobs, upkeep, services, serviceIndex, infra: fx,
      buildings: (st.buildings || []).length,
      sites: (st.buildings || []).filter(b => b.construction > 0).length,
      foodDays: Math.floor((st.stock?.nourriture || 0) / Math.max(1, pop * 0.5)) };
  }
  settlementTerrainAllowed(type, terrain) {
    if (type === 'ville_flottante') return ['eau', 'plage', 'lagune', 'atoll'].includes(terrain);
    if (['eau', 'glace'].includes(terrain)) return false;
    if (type === 'tour_ciel') return ['plaine', 'plage', 'colline', 'steppe'].includes(terrain);
    if (type === 'cite_souterraine') return ['colline', 'roche', 'montagne', 'canyon', 'filon', 'volcan', 'plaine'].includes(terrain);
    if (type === 'dome_climatique') return true;
    const land = ['plaine', 'foret', 'colline', 'plage', 'desert', 'toundra',
      'volcan', 'atoll', 'oasis', 'filon', 'jungle', 'lagune', 'brume', 'canyon', 'foret-geante', 'steppe'];
    if (type === 'ferme') return ['plaine', 'plage', 'steppe', 'oasis', 'lagune', 'atoll'].includes(terrain);
    if (type === 'bucheron') return ['foret', 'jungle', 'foret-geante', 'plaine', 'colline'].includes(terrain);
    if (type === 'carriere' || type === 'mine') return ['colline', 'roche', 'montagne', 'canyon', 'filon', 'volcan', 'plaine'].includes(terrain);
    if (type === 'spatioport') return ['plaine', 'plage', 'steppe', 'desert'].includes(terrain);
    return land.includes(terrain);
  }
  settlementPlacementCheck(st, type, x, y) {
    const def = BUILDINGS[type];
    if (!st || !def) return { ok: false, code: 'inconnu', reason: 'Colonie ou bâtiment inconnu.' };
    const f = footprintOf(type);
    if (x - f.w / 2 < 0.01 || y - f.h / 2 < 0.01 || x + f.w / 2 > WORLD_W - 0.01 || y + f.h / 2 > WORLD_H - 0.01)
      return { ok: false, code: 'hors-carte', reason: 'Hors de la région de la colonie.' };
    if (!st.offworld) for (const fx of [-0.42, 0, 0.42]) for (const fy of [-0.42, 0, 0.42]) {
      const t = regionTerrainAt(this.planet(), st, x + fx * f.w, y + fy * f.h);
      if (!this.settlementTerrainAllowed(type, t.type)) {
        return { ok: false, code: 'terrain', terrain: t.type,
          reason: t.type === 'eau' ? 'Dans l’eau : choisis une rive ou une plaine.'
            : `Terrain inadapté (${t.type}) pour ${def.name.toLowerCase()} à ${st.name}.` };
      }
    }
    for (const b of st.buildings || []) {
      const bf = footprintOf(b.type);
      if (rectsOverlap({ x, y, w: f.w, h: f.h }, { x: b.x, y: b.y, w: bf.w, h: bf.h }))
        return { ok: false, code: 'occupe', reason: `Emplacement occupé par ${BUILDINGS[b.type].name.toLowerCase()} à ${st.name}.` };
    }
    return { ok: true, code: 'ok', reason: 'Emplacement libre.' };
  }
  findSettlementSpot(st, type) {
    // Recherche déterministe en anneaux autour du centre de la colonie.
    const seed = hashSeed(`${this.worldSeed ?? this.seed}:${st.id || st.name}:${type}:${(st.buildings || []).length}`);
    const rng = makeRng(seed);
    let best = null, bestScore = Infinity;
    for (let ring = 0; ring < 24; ring++) {
      const r = 0.08 + ring * 0.035;
      const steps = Math.max(12, Math.min(56, Math.floor(r * 120)));
      for (let i = 0; i < steps; i++) {
        const a = i / steps * Math.PI * 2 + rng() * 0.18;
        const x = 1 + Math.cos(a) * r, y = 1 + Math.sin(a) * r * 0.92;
        if (!this.settlementPlacementCheck(st, type, x, y).ok) continue;
        const near = (st.buildings || []).filter(b => Math.hypot(b.x - x, b.y - y) < 0.18).length;
        const score = r - Math.min(4, near) * 0.025 + rng() * 0.02;
        if (score < bestScore) { bestScore = score; best = { x, y }; }
      }
      if (best) return best;
    }
    for (let y = 0.12; y < 1.9; y += 0.035)
      for (let x = 0.12; x < 1.9; x += 0.035)
        if (this.settlementPlacementCheck(st, type, x, y).ok) return { x, y };
    return null;
  }
  buildBlockReasonAt(placeId, type) {
    if (placeId === 'capital') return this.buildBlockReason(type);
    const st = this.settlementById(placeId);
    const def = BUILDINGS[type];
    if (!st) return 'Cette colonie n’existe plus.';
    if (!def) return 'Bâtiment inconnu.';
    if (def.tech && !this.has(def.tech)) return 'Requiert : ' + TECHS.find(t => t.id === def.tech).name;
    if (this.activeSites() >= this.maxSites())
      return `Chantiers saturés (${this.activeSites()}/${this.maxSites()}) dans tout le pays.`;
    const cap = 14 + (st.level || 1) * 10 + Math.floor(Math.sqrt(st.pop || 0));
    if ((st.buildings || []).length >= cap)
      return `${st.name} est pleine pour son niveau (${cap} bâtiments) : laisse-la grandir.`;
    const missing = Object.entries(this.costOf(type)).filter(([r, c]) => this.res[r] < c)
      .map(([r, c]) => `${c - Math.floor(this.res[r])} ${r}`).join(', ');
    return missing ? `Il manque : ${missing}.` : '';
  }
  canBuildAt(placeId, type) { return !this.buildBlockReasonAt(placeId, type); }
  buildAt(placeId, type, x, y) {
    if (placeId === 'capital') return this.build(type, x, y);
    const st = this.settlementById(placeId);
    if (!st || !this.canBuildAt(placeId, type)) return false;
    let px = x, py = y;
    if (px === undefined || py === undefined) {
      const spot = this.findSettlementSpot(st, type);
      if (!spot) return false;
      px = spot.x; py = spot.y;
    } else if (!this.settlementPlacementCheck(st, type, px, py).ok) return false;
    for (const [r, c] of Object.entries(this.costOf(type))) this.res[r] -= c;
    const def = BUILDINGS[type];
    const days = Math.round((def.days || 45) * 1.55 * (this.has('ingenierie') ? 0.78 : 1)
      * (st.overseas ? 1.12 : 1));
    st.buildings.push({ type, x: px, y: py, variant: Math.floor(this.rng() * 3),
      construction: days, totalDays: days, bornDay: this.day });
    this.pushLog(`🏗️ ${st.name} : chantier de ${def.name.toLowerCase()} ouvert (${days} jours).`, 'info');
    return true;
  }
  buildAutoAt(placeId, type, qty = 1) {
    if (placeId === 'capital') return this.buildAuto(type, qty);
    if (!BUILDINGS[type] || !this.quantityUnlocked(qty)) return 0;
    if (qty === 1) return this.buildAt(placeId, type) ? 1 : 0;
    const queued = (this.projects || []).reduce((sum, pr) =>
      sum + (pr.kind === 'groupe' ? pr.remaining : pr.plan.length), 0);
    if (queued + qty > 400) return 0;
    this.projects.push({ kind: 'groupe', type, remaining: qty, total: qty,
      placeId, day: this.day, nextDay: this.day });
    const st = this.settlementById(placeId);
    this.pushLog(`Projet lancé à ${st?.name || 'la colonie'} : ${qty} × ${BUILDINGS[type].name.toLowerCase()}, bâtis progressivement.`, 'info');
    return qty;
  }
  greatCirclePath(a, b, points = 33) {
    const toVec = p => [Math.cos(p.lat) * Math.cos(p.lon), Math.cos(p.lat) * Math.sin(p.lon), Math.sin(p.lat)];
    const va = toVec(a), vb = toVec(b);
    const dot = Math.max(-1, Math.min(1, va[0] * vb[0] + va[1] * vb[1] + va[2] * vb[2]));
    const omega = Math.acos(dot), sin = Math.sin(omega);
    const out = [];
    for (let i = 0; i < points; i++) {
      const f = points === 1 ? 0 : i / (points - 1);
      let v;
      if (sin < 1e-6) v = va;
      else {
        const ka = Math.sin((1 - f) * omega) / sin, kb = Math.sin(f * omega) / sin;
        v = va.map((x, j) => x * ka + vb[j] * kb);
      }
      out.push({ lat: Math.asin(Math.max(-1, Math.min(1, v[2]))),
        lon: Math.atan2(v[1], v[0]) });
    }
    return out;
  }
  infrastructurePlan(type, fromId, toId, customPath = null) {
    this.ensureTerritoryState();
    const def = INFRASTRUCTURES[type];
    const from = this.placeById(fromId), to = this.placeById(toId);
    const reasons = [];
    if (!def) reasons.push('Infrastructure inconnue.');
    if (!from || !to) reasons.push('Choisis deux lieux du monde.');
    if (fromId === toId) reasons.push('Une ligne doit relier deux lieux différents.');
    if (def && this.tierIdx < (def.tier || 0))
      reasons.push(`Échelle ${TIERS[def.tier].name} requise (actuelle : ${this.tier.name}).`);
    if (def?.tech && !this.has(def.tech))
      reasons.push('Technologie requise : ' + TECHS.find(t => t.id === def.tech).name + '.');
    if ((this.infrastructures || []).some(i => i.type === type
      && ((i.fromId === fromId && i.toId === toId) || (i.fromId === toId && i.toId === fromId))))
      reasons.push('Cette ligne existe déjà entre ces deux lieux.');
    if (from?.offworld || to?.offworld) reasons.push('Hors-planète : le ravitaillement passe par les missions spatiales, pas par une ligne terrestre.');
    if (!def || !from || !to || fromId === toId)
      return { ok: false, reasons, cost: {}, km: 0, days: 0, path: [], terrain: {} };
    const path = Array.isArray(customPath) && customPath.length >= 2
      ? customPath : this.greatCirclePath(from, to, 41);
    let km = 0;
    for (let i = 1; i < path.length; i++) km += distanceKm(path[i - 1], path[i]);
    km = Math.max(20, km);
    const samples = path.map(p => terrainAtLatLon(this.planet(), p.lat, p.lon).type);
    const frac = t => samples.filter(x => x === t).length / samples.length;
    const terrain = { eau: frac('eau'), montagne: frac('montagne'), roche: frac('roche'),
      desert: frac('desert'), glace: frac('glace') };
    terrain.terre = 1 - terrain.eau - terrain.glace;
    if (type === 'route' && terrain.eau > 0.28)
      reasons.push(`Trop d’eau sur le tracé (${Math.round(terrain.eau * 100)} %) : une route ne traverse pas l’océan, vise un port ou un canal côtier.`);
    if (type === 'rail' && terrain.eau > 0.16)
      reasons.push(`Trop d’eau pour un rail (${Math.round(terrain.eau * 100)} %) : ponts impossibles à cette échelle.`);
    if (type === 'aqueducLigne' && terrain.eau > 0.22)
      reasons.push('Un aqueduc régional ne traverse pas une mer ouverte.');
    if (type === 'canal' && terrain.eau > 0.45)
      reasons.push('Un canal ne remplace pas l’océan : choisis une route maritime balisée.');
    if (type === 'routeMaritime' && terrain.eau < 0.14 && !from.overseas && !to.overseas)
      reasons.push('Route maritime inutile sur un tracé presque entièrement terrestre.');
    if (type === 'canal' && terrain.eau < 0.06 && terrain.terre > 0.94)
      reasons.push('Canal impossible ici : le tracé ne suit ni eau, ni côte, ni plaine inondable.');
    if (terrain.glace > 0.2) reasons.push('Banquise sur le tracé : chantier impossible sans technologie polaire.');
    const relief = 1 + terrain.montagne * 1.5 + terrain.roche * 0.55 + terrain.desert * 0.3 + terrain.eau * 0.45;
    const scale = km / 1000 * relief * this.diff().cost;
    const cost = Object.fromEntries(Object.entries(def.costPer1000Km)
      .map(([r, c]) => [r, Math.max(1, Math.ceil(c * scale))]));
    const missing = Object.entries(cost).filter(([r, c]) => this.res[r] < c)
      .map(([r, c]) => `${c - Math.floor(this.res[r])} ${r}`);
    if (missing.length) reasons.push('Il manque : ' + missing.join(', ') + '.');
    const days = Math.max(28, Math.round(km / (type === 'rail' ? 85 : type === 'canal' ? 38 : type === 'routeMaritime' ? 65 : type === 'ligneElectrique' ? 55 : 48) * relief));
    const upkeep = def.upkeepPer1000Km * km / 1000 * this.diff().upkeep;
    return { ok: reasons.length === 0, reasons, cost, km, days, upkeep, path, terrain,
      from, to, def };
  }
  buildInfrastructure(type, fromId, toId, customPath = null) {
    const plan = this.infrastructurePlan(type, fromId, toId, customPath);
    if (!plan.ok) return { ok: false, reasons: plan.reasons, plan };
    for (const [r, c] of Object.entries(plan.cost)) this.res[r] -= c;
    const infra = { id: 'infra-' + (this._nextPlaceSeq++), type, fromId, toId,
      fromName: plan.from.name, toName: plan.to.name, km: plan.km,
      path: plan.path.filter((_, i) => i % 2 === 0 || i === plan.path.length - 1),
      terrain: plan.terrain, cost: plan.cost, upkeep: plan.upkeep,
      construction: plan.days, totalDays: plan.days, progress: 0, condition: 1,
      foundedDay: this.day };
    this.infrastructures.push(infra);
    this.pushLog(`${plan.def.icon} Chantier ouvert : ${plan.def.name.toLowerCase()} ${plan.from.name} → ${plan.to.name}, ${plan.km.toLocaleString('fr-CA')} km, environ ${plan.days} jours.`, 'tier');
    return { ok: true, infrastructure: infra, plan };
  }
  infrastructureEffects(placeId) {
    const out = { water: 0, energy: 0, trade: 1, speed: 1, lines: 0, upkeep: 0 };
    for (const infra of this.infrastructures || []) {
      if (infra.construction > 0) continue;
      if (infra.fromId !== placeId && infra.toId !== placeId) continue;
      const q = Math.max(0.25, infra.condition ?? 1);
      out.lines++; out.upkeep += (infra.upkeep || 0) * q;
      if (infra.type === 'aqueducLigne') out.water += q;
      if (infra.type === 'ligneElectrique') out.energy += q;
      if (infra.type === 'route') { out.trade += 0.08 * q; out.speed = Math.max(out.speed, 2.3); }
      if (infra.type === 'canal') { out.trade += 0.14 * q; out.speed = Math.max(out.speed, 4.4); }
      if (infra.type === 'routeMaritime') { out.trade += 0.16 * q; out.speed = Math.max(out.speed, 5.6); }
      if (infra.type === 'rail') { out.trade += 0.2 * q; out.speed = Math.max(out.speed, 13.5); }
    }
    out.trade = Math.min(1.65, out.trade);
    return out;
  }
  bestInfrastructure(fromId, toId) {
    const rank = { rail: 6, routeMaritime: 5, canal: 4, route: 3, aqueducLigne: 0, ligneElectrique: 0 };
    return (this.infrastructures || []).filter(i => i.construction <= 0 && rank[i.type]
      && ((i.fromId === fromId && i.toId === toId) || (i.fromId === toId && i.toId === fromId)))
      .sort((a, b) => rank[b.type] - rank[a.type])[0] || null;
  }
  stockOf(placeId) {
    if (placeId === 'capital') return this.res;
    return this.settlementById(placeId)?.stock || null;
  }
  transportPlan(fromId, toId, resource, amount, opts = {}) {
    this.ensureTerritoryState();
    const from = this.placeById(fromId), to = this.placeById(toId);
    const reasons = [], warnings = [];
    if (!from || !to) reasons.push('Choisis un départ et une destination.');
    if (fromId === toId) reasons.push('Départ et destination doivent différer.');
    if (from?.offworld || to?.offworld) reasons.push('Hors-planète : ravitaillement par missions spatiales uniquement.');
    if (!['nourriture', 'bois', 'pierre', 'pieces', 'savoir', 'minerai', 'metal', 'produits'].includes(resource))
      reasons.push('Ressource non transportable.');
    if (!(amount > 0)) reasons.push('Quantité positive requise.');
    if (from?.kind === 'voisin' && !opts.marketImport) reasons.push('On ne prélève pas dans les stocks d’un voisin : envoie-lui plutôt une cargaison.');
    if (this.isQuarantined(fromId)) reasons.push(`Quarantaine à ${from.name} : aucun convoi ne part.`);
    if (this.isQuarantined(toId)) reasons.push(`Quarantaine à ${to.name} : aucun convoi n’entre.`);
    if (to?.kind === 'voisin' && !(to.tradeDeal || to.allied || this.hasTreatyClause(to.id, 'passage') || this.hasTreatyClause(to.id, 'commerce')))
      reasons.push(`Aucun accord avec ${to.name} : signe un traité de commerce ou de passage d’abord (Monde → Politique mondiale).`);
    if (!from || !to || fromId === toId)
      return { ok: false, reasons, warnings, days: 0, km: 0, mode: 'caravane' };
    const path = this.greatCirclePath(from, to, 41);
    const km = Math.max(20, distanceKm(from, to));
    const water = path.filter(p => terrainAtLatLon(this.planet(), p.lat, p.lon).type === 'eau').length / path.length;
    const infra = this.bestInfrastructure(fromId, toId);
    if (infra && this.ensureLivingState().quarantines.lines[infra.id])
      reasons.push(`Ligne ${infra.fromName} → ${infra.toName} en quarantaine sanitaire.`);
    let mode = 'caravane';
    if (infra?.type === 'rail') mode = 'rail';
    else if (infra?.type === 'routeMaritime') mode = 'navire';
    else if (infra?.type === 'canal') mode = 'canal';
    else if (water > 0.24 || from.overseas || to.overseas) mode = 'navire';
    else if (infra?.type === 'route') mode = 'route';
    if (mode === 'navire' && !this.has('navigation') && (from.overseas || to.overseas || km > 900))
      reasons.push('Navigation hauturière requise pour cette traversée.');
    const def = TRANSPORT_MODES[mode];
    const capacity = def.capacity;
    if (amount > capacity) reasons.push(`Capacité ${def.name.toLowerCase()} : ${capacity} maximum par convoi.`);
    const stock = this.stockOf(fromId);
    if (!opts.marketImport && stock && (stock[resource] || 0) < amount)
      reasons.push(`Stock insuffisant à ${from.name} : ${Math.floor(stock[resource] || 0)} ${resource} disponibles.`);
    const hostile = (this.neighbors || []).filter(n => !n.annexed && n.relation < -45
      && !this.hasTreatyClause(n.id, 'nonAgression') && !this.hasTreatyClause(n.id, 'protection')
      && path.some(p => angularDistance(n, p) < 0.28));
    let risk = 0.008 + km / 90000 + (mode === 'caravane' ? 0.018 : mode === 'navire' ? 0.014 : 0.004)
      + hostile.length * 0.035 + (this.season() === 'Hiver' && mode === 'navire' ? 0.018 : 0);
    if (infra) risk *= 0.55;
    if (to?.kind === 'voisin' && this.hasTreatyClause(to.id, 'passage')) risk *= 0.45;
    risk = Math.min(0.12, risk);
    const prevalence = this.prevalenceAt(fromId);
    if (prevalence > 0.002) warnings.push(`🦠 Épidémie au départ (${Math.round(prevalence * 1000) / 10} % de cas) : ce convoi peut transporter la maladie vers ${to.name}. Quarantaine possible dans Monde → Monde vivant.`);
    if (risk > 0.045) warnings.push(`⚠️ Risque de perte estimé ${Math.round(risk * 100)} %${hostile.length ? ' (voisin hostile sur la route)' : ''} : perte maximale bornée, jamais toute la cargaison.`);
    const speed = infra?.type === 'routeMaritime' ? 190 : def.speed;
    const days = Math.max(2, Math.ceil(km / speed));
    const fee = Math.ceil((amount * 0.012 + km / 450) * (to?.kind === 'voisin' && this.hasTreatyClause(to.id, 'passage') ? 0.55 : 1));
    if (resource !== 'pieces' && this.res.pieces < fee)
      reasons.push(`Il manque ${fee - Math.floor(this.res.pieces)} pièces pour les frais de convoi.`);
    return { ok: reasons.length === 0, reasons, warnings, from, to, path, km, water,
      infra, mode, modeName: def.name, icon: def.icon, capacity, days, risk, fee };
  }
  launchTransport(fromId, toId, resource, amount, opts = {}) {
    const plan = this.transportPlan(fromId, toId, resource, amount, opts);
    if (!plan.ok) return { ok: false, reasons: plan.reasons, plan };
    const stock = this.stockOf(fromId);
    if (!opts.marketImport && stock) stock[resource] -= amount;
    if (resource !== 'pieces' && !opts.freeFee) this.res.pieces -= plan.fee;
    const transport = { id: 'transport-' + (this._nextPlaceSeq++),
      fromId, toId, fromName: plan.from.name, toName: plan.to.name,
      resource, amount, mode: plan.mode, km: plan.km, risk: plan.risk,
      departDay: this.day, arriveDay: this.day + plan.days, days: plan.days,
      path: plan.path.filter((_, i) => i % 2 === 0 || i === plan.path.length - 1),
      status: 'en-route', auto: !!opts.auto, warned: plan.warnings.length > 0,
      exposed: this.prevalenceAt(fromId) > 0.002 && this.livingRoll() < Math.min(0.85, this.prevalenceAt(fromId) * 9 + 0.08),
      diseaseId: this.activeOutbreak()?.id || null, market: opts.market || null };
    this.transports.push(transport);
    if (!opts.quiet || amount >= 180 || plan.km > 2500)
      this.pushLog(`${plan.icon} ${plan.modeName} : ${Math.round(amount)} ${resource} de ${plan.from.name} vers ${plan.to.name}, arrivée dans ${plan.days} jours.`, 'info');
    for (const w of plan.warnings) this.pushLog(w, 'alerte');
    return { ok: true, transport, plan };
  }
  transportPosition(transport) {
    const f = Math.max(0, Math.min(1, (this.day - transport.departDay) / Math.max(1, transport.days)));
    const path = transport.path?.length ? transport.path
      : this.greatCirclePath(this.placeById(transport.fromId) || CAPITAL_CENTER,
        this.placeById(transport.toId) || CAPITAL_CENTER, 21);
    const at = path[Math.round(f * (path.length - 1))];
    return { ...at, progress: f };
  }
  transportTick() {
    this.ensureTerritoryState();
    for (const tr of this.transports || []) {
      if (tr.status !== 'en-route' || this.day < tr.arriveDay) continue;
      // Perte bornée et annoncée par le risque du plan : jamais de
      // disparition surprise de toute une cargaison.
      const lossRate = Math.min(0.12, (tr.risk || 0) * (0.35 + this.rng() * 0.65));
      const lost = Math.floor(tr.amount * lossRate);
      const delivered = tr.amount - lost;
      tr.status = 'livré'; tr.delivered = delivered; tr.lost = lost; tr.deliveredDay = this.day;
      const outbreak = this.activeOutbreak();
      if (tr.exposed && outbreak && outbreak.id === tr.diseaseId)
        this.seedOutbreakPlace(outbreak, tr.toId, `convoi ${tr.fromName} → ${tr.toName}`);
      const dest = this.placeById(tr.toId);
      if (tr.market?.side === 'vendre' && dest?.kind === 'voisin') {
        const payment = Math.round(delivered * (tr.market.unitPrice || 0));
        this.res.pieces += payment;
        tr.marketPayment = payment;
        const order = this.ensureEconomyState().market.trades.find(o => o.transportId === tr.id);
        if (order) { order.status = 'livré'; order.delivered = delivered; order.payment = payment; }
        this.pushLog(`⚖️ Vente livrée à ${tr.toName} : ${Math.round(delivered)} ${tr.resource}, +${payment.toLocaleString('fr-CA')} pièces au trésor.`, 'joie');
      }
      if (tr.market?.side === 'acheter') {
        const order = this.ensureEconomyState().market.trades.find(o => o.transportId === tr.id);
        if (order) { order.status = 'livré'; order.delivered = delivered; }
      }
      if (dest?.kind === 'voisin') {
        const n = (this.neighbors || []).find(x => x.id === tr.toId);
        if (n) n.relation = Math.min(100, n.relation + Math.min(8, delivered / 90));
      } else {
        const stock = this.stockOf(tr.toId);
        if (stock) stock[tr.resource] = (stock[tr.resource] || 0) + delivered;
      }
      if (delivered >= 120 || tr.km > 2500 || lost > 0)
        this.pushLog(`${TRANSPORT_MODES[tr.mode].icon} Livraison à ${tr.toName} : ${Math.round(delivered)} ${tr.resource}${lost ? ` (${lost} perdus en route, risque annoncé)` : ''}.`, lost ? 'alerte' : 'joie');
      if (delivered >= 350 || tr.km > 4500) recordEvent(this, {
        family: 'transport-' + tr.id, category: 'gouvernance', kind: 'joie', major: tr.km > 4500,
        title: `La cargaison de ${tr.fromName} atteint ${tr.toName}`,
        text: `${Math.round(delivered)} ${tr.resource} arrivent après ${tr.days} jours et ${tr.km.toLocaleString('fr-CA')} km. Le pays ne tient plus par des promesses, mais par des convois.`,
        actors: [], place: tr.toName,
        context: { pop: this.countryPop(), season: this.season(), tier: this.tier.id } });
    }
    const done = (this.transports || []).filter(t => t.status !== 'en-route');
    if (done.length > 36) {
      const keepDone = new Set(done.slice(-36).map(t => t.id));
      this.transports = this.transports.filter(t => t.status === 'en-route' || keepDone.has(t.id));
    }
  }
  // ---------- Phase 2 : monde vivant (faune, catastrophes, santé) ----------
  ensureLivingState() {
    if (this.living?._ready && Array.isArray(this.living.species)) return this.living;
    const generated = generateSpecies(this.worldSeed ?? this.seed ?? 0, this.planet());
    if (!this.living || typeof this.living !== 'object') this.living = {};
    const L = this.living;
    if (!Array.isArray(L.species)) L.species = generated;
    else {
      const known = new Set(L.species.map(s => s.id));
      for (const sp of generated) if (!known.has(sp.id)) L.species.push(sp);
      // Les champs statiques suivent la géographie de la graine ; l'état
      // dynamique (population, politique) de la sauvegarde est conservé.
      const byId = new Map(generated.map(s => [s.id, s]));
      for (const sp of L.species) {
        const fresh = byId.get(sp.id);
        if (fresh) Object.assign(sp, { ...fresh, pop: sp.pop, policy: sp.policy || 'libre',
          discovered: sp.discovered ?? fresh.discovered, extinct: !!sp.extinct });
      }
    }
    if (!Array.isArray(L.disasters)) L.disasters = [];
    if (!Array.isArray(L.disasterHistory)) L.disasterHistory = [];
    if (!Array.isArray(L.outbreaks)) L.outbreaks = [];
    if (!L.quarantines || typeof L.quarantines !== 'object') L.quarantines = { places: {}, lines: {} };
    L.quarantines.places = L.quarantines.places || {};
    L.quarantines.lines = L.quarantines.lines || {};
    L.healthLevel = Math.max(0, Math.min(5, L.healthLevel || 0));
    L.seq = L.seq || 1;
    L.lastDisasterDay = L.lastDisasterDay ?? -100000;
    L.lastOutbreakDay = L.lastOutbreakDay ?? -100000;
    L._ready = true;
    return L;
  }
  // Tirages du monde vivant sur un RNG indépendant : ils ne doivent
  // pas décaler démographie/événements du RNG principal (même règle
  // que la recherche d'emplacement automatique).
  livingRoll() {
    const L = this.ensureLivingState();
    L.rollSeq = (L.rollSeq || 0) + 1;
    return makeRng(hashSeed(`${this.worldSeed ?? this.seed ?? 0}:vivant:${this.day}:${L.rollSeq}`))();
  }
  livingPlaces() { return this.territoryPlaces(true); }
  placePopulation(place) {
    if (!place) return 0;
    return place.kind === 'capital' ? this.pop : Math.max(0, place.pop || 0);
  }
  playerOnContinent(continentId) {
    return continentId === 0 || (this.settlements || []).some(st => st.continentId === continentId);
  }
  speciesForContinent(continentId) {
    return this.ensureLivingState().species.filter(s => s.continentId === continentId);
  }
  speciesForPlace(placeId) {
    const place = this.placeById(placeId);
    return place ? this.speciesForContinent(place.continentId ?? 0) : [];
  }
  speciesById(id) { return this.ensureLivingState().species.find(s => s.id === id) || null; }
  speciesHealth(sp) { return Math.max(0, Math.min(1.25, (sp.pop || 0) / Math.max(1, sp.capacity || 1))); }
  speciesYield(sp, placePop = 100) {
    const role = SPECIES_ROLES[sp.role] || SPECIES_ROLES.nourriture;
    const base = { nourriture: 58, pieces: 36, savoir: 8, foi: 12 }[role.resource] || 30;
    const policyMult = { domestiquee: 2.25, protegee: 0.4, chasse: 1.35, libre: 0.65 }[sp.policy] || 0.65;
    const scale = 0.15 + Math.min(0.85, Math.max(0, placePop) / 700);
    return { resource: role.resource,
      amount: base * this.speciesHealth(sp) * policyMult * scale };
  }
  speciesEffects(placeId) {
    const place = this.placeById(placeId);
    const out = { food: 1, trade: 1, mood: 0, savoir: 1, risk: 0, yields: {} };
    if (!place) return out;
    for (const sp of this.speciesForContinent(place.continentId ?? 0)) {
      const health = this.speciesHealth(sp);
      if (health <= 0.01) { out.mood -= 1.2; continue; }
      if (sp.role === 'nourriture') out.food += 0.05 * health * (sp.policy === 'domestiquee' ? 1.8 : sp.policy === 'protegee' ? 0.8 : 0.35);
      if (sp.role === 'commerce' || sp.role === 'transport')
        out.trade += 0.055 * health * (sp.policy === 'domestiquee' ? 1.7 : 1);
      if (sp.role === 'remede') out.savoir += 0.06 * health;
      if (sp.role === 'merveille') out.mood += 2.4 * health * (sp.policy === 'protegee' ? 1.5 : 1);
      if (sp.role === 'danger') out.risk += 0.035 * health * (sp.policy === 'domestiquee' ? 0.35 : 1);
      const y = this.speciesYield(sp, this.placePopulation(place));
      out.yields[y.resource] = (out.yields[y.resource] || 0) + y.amount;
    }
    return out;
  }
  speciesActionPlan(id, policy) {
    const sp = this.speciesById(id);
    const reasons = [];
    if (!sp) return { ok: false, reasons: ['Espèce inconnue.'], cost: {} };
    if (!this.playerOnContinent(sp.continentId))
      reasons.push('Aucune implantation à toi sur ce continent : fonde une colonie pour agir sur cette faune.');
    if (policy === 'domestiquee') {
      if (!sp.domesticable) reasons.push(`${sp.name} ne se domestique pas : protège-la ou laisse-la libre.`);
      if (sp.tech && !this.has(sp.tech))
        reasons.push('Technologie requise : ' + TECHS.find(t => t.id === sp.tech).name + '.');
      if (this.speciesHealth(sp) < 0.16) reasons.push('Population trop fragile pour domestiquer : protège-la d’abord.');
    }
    if (policy === 'reintroduction' && this.speciesHealth(sp) > 0.08)
      reasons.push('L’espèce tient encore : la réintroduction vise les populations effondrées.');
    const scale = 0.7 + Math.sqrt(sp.capacity || 100) / 28;
    const cost = policy === 'domestiquee' ? { pieces: Math.ceil(90 * scale), bois: Math.ceil(45 * scale) }
      : policy === 'protegee' ? { pieces: Math.ceil(35 * scale) }
      : policy === 'reintroduction' ? { pieces: Math.ceil(160 * scale), nourriture: Math.ceil(90 * scale) }
      : {};
    const missing = Object.entries(cost).filter(([r, c]) => this.res[r] < c)
      .map(([r, c]) => `${c - Math.floor(this.res[r])} ${r}`);
    if (missing.length) reasons.push('Il manque : ' + missing.join(', ') + '.');
    return { ok: reasons.length === 0, reasons, cost, species: sp };
  }
  setSpeciesPolicy(id, policy) {
    if (!['libre', 'protegee', 'domestiquee', 'chasse', 'reintroduction'].includes(policy))
      return { ok: false, reasons: ['Politique inconnue.'] };
    const plan = this.speciesActionPlan(id, policy);
    if (!plan.ok) return plan;
    const sp = plan.species;
    for (const [r, c] of Object.entries(plan.cost)) this.res[r] -= c;
    if (policy === 'reintroduction') {
      sp.pop = Math.max(sp.pop || 0, Math.round(sp.capacity * 0.18));
      sp.policy = 'protegee'; sp.extinct = false;
      this.pushLog(`🌱 Réintroduction : ${sp.name} revient sur ${sp.continentName || 'le continent de la capitale'}, sous protection.`, 'joie');
      recordEvent(this, { family: 'faune-retour-' + sp.id + '-' + this.day, category: 'nature',
        kind: 'joie', major: true, title: `Le retour de ${sp.name}`,
        text: `Des ${sp.form}s élevés loin des dangers sont relâchés dans leur habitat. Les anciens jurent qu’on n’entendait plus leur cri depuis des années ; la chronique note le jour où il est revenu.`,
        actors: [], place: sp.continentName || 'Capitale',
        context: { pop: this.countryPop(), season: this.season(), tier: this.tier.id } });
    } else {
      sp.policy = policy;
      const label = { libre: 'laissée libre', protegee: 'protégée', domestiquee: 'domestiquée', chasse: 'chassée pour ses ressources' }[policy];
      this.pushLog(`${sp.icon} ${sp.name} est désormais ${label}.`, policy === 'chasse' ? 'alerte' : 'joie');
      if (policy === 'domestiquee' || policy === 'protegee') recordEvent(this, {
        family: 'faune-' + policy + '-' + sp.id, category: 'nature', kind: 'joie',
        major: policy === 'domestiquee',
        title: policy === 'domestiquee' ? `Domestication de ${sp.name}` : `${sp.name} sous protection`,
        text: policy === 'domestiquee'
          ? `Les éleveurs apprivoisent ${sp.name}. Sa présence change les fermes, les marchés et les récits des enfants : la civilisation gagne un compagnon, pas seulement une ressource.`
          : `Un édit protège ${sp.name} et son habitat. Les chasseurs protestent, les enfants dessinent l’animal sur les murs : le pays choisit de garder son monde vivant.`,
        actors: [], place: sp.continentName || 'Capitale',
        context: { pop: this.countryPop(), season: this.season(), tier: this.tier.id } });
    }
    return { ok: true, species: sp, plan };
  }
  speciesMonthly() {
    const L = this.ensureLivingState();
    const places = this.livingPlaces();
    for (const sp of L.species) {
      const localPlaces = places.filter(p => (p.continentId ?? 0) === sp.continentId);
      const humanPop = localPlaces.reduce((sum, p) => sum + this.placePopulation(p), 0);
      const pressure = Math.min(1.6, humanPop / Math.max(250, sp.capacity * 2.4));
      const disaster = L.disasters.some(d => d.continentId === sp.continentId
        && DISASTERS[d.type].chain[d.stage]?.damage);
      const health = this.speciesHealth(sp);
      let delta = health > 0.01
        ? sp.pop * 0.018 * (1 - health) // croissance logistique mensuelle
        : 0;
      delta -= sp.pop * (0.002 + pressure * 0.010
        + (sp.continentId === 0 ? Math.min(0.012, this.pollution * 0.004) : 0)
        + (this.laws.environnement < 25 ? 0.004 : -this.laws.environnement * 0.00004));
      if (sp.policy === 'chasse') delta -= sp.pop * 0.026;
      if (sp.policy === 'protegee') delta += sp.capacity * 0.006 + sp.pop * 0.006;
      if (sp.policy === 'domestiquee') delta += sp.capacity * 0.004;
      if (disaster) delta -= sp.pop * 0.05;
      if (this.drought > 0 && sp.continentId === 0) delta -= sp.pop * 0.008;
      sp.pop = Math.max(0, Math.min(sp.capacity * 1.18, (sp.pop || 0) + delta));
      if (!sp.extinct && sp.pop < Math.max(3, sp.capacity * 0.012)) {
        sp.pop = 0; sp.extinct = true;
        if (sp.discovered || this.playerOnContinent(sp.continentId)) {
          this.pushLog(`🚨 ${sp.name} a disparu de son habitat. Une réintroduction reste possible.`, 'danger');
          recordEvent(this, { family: 'faune-disparition-' + sp.id + '-' + this.day,
            category: 'nature', kind: 'danger', major: true,
            title: `Disparition de ${sp.name}`,
            text: `On ne trouve plus que des traces anciennes de ${sp.name}. La pression des villes, la chasse et les saisons dures ont eu raison d’une présence plus vieille que le pays.`,
            actors: [], place: sp.continentName || 'Capitale',
            context: { pop: this.countryPop(), season: this.season(), tier: this.tier.id } });
        }
      } else if (sp.extinct && sp.pop > sp.capacity * 0.05) sp.extinct = false;
      else if (!sp.warned && sp.discovered && health > 0.02 && health < 0.22) {
        sp.warned = true;
        this.pushLog(`⚠️ ${sp.name} décline (${Math.round(health * 100)} % de son habitat) : protection ou fin de la chasse conseillées.`, 'alerte');
      } else if (health > 0.35) sp.warned = false;

      // Rendements réels vers les lieux du joueur sur ce continent.
      const playerPlaces = localPlaces.filter(p => p.kind !== 'voisin');
      if (playerPlaces.length && sp.pop > 0) {
        const target = playerPlaces.sort((a, b) => this.placePopulation(b) - this.placePopulation(a))[0];
        const y = this.speciesYield(sp, this.placePopulation(target));
        const stock = this.stockOf(target.id);
        if (stock && y.amount > 0) stock[y.resource] = (stock[y.resource] || 0) + y.amount;
        sp.lastYield = { resource: y.resource, amount: Math.round(y.amount * 10) / 10, placeId: target.id };
      } else sp.lastYield = null;
      // Entretien des politiques : borné, visible, jamais un puits surprise.
      if (['protegee', 'domestiquee'].includes(sp.policy) && this.playerOnContinent(sp.continentId)) {
        const upkeep = sp.policy === 'domestiquee' ? 2.2 : 1.1;
        if (this.res.pieces >= upkeep) this.res.pieces -= upkeep;
        else if (!sp.upkeepWarned) {
          sp.upkeepWarned = true;
          this.pushLog(`⚠️ Trésor trop bas pour entretenir la politique envers ${sp.name}.`, 'alerte');
        }
      } else sp.upkeepWarned = false;
    }
  }

  activeDisasterAt(placeId) {
    const place = this.placeById(placeId);
    if (!place) return null;
    return this.ensureLivingState().disasters.find(d =>
      d.placeId === placeId || d.continentId === (place.continentId ?? 0)) || null;
  }
  disasterFoodFactor(placeId) {
    const place = this.placeById(placeId);
    if (!place) return 1;
    let factor = 1;
    for (const d of this.ensureLivingState().disasters)
      if (d.continentId === (place.continentId ?? 0))
        factor *= DISASTERS[d.type].chain[d.stage]?.food ?? 1;
    return Math.max(0.35, factor);
  }
  triggerDisaster(type, placeId, opts = {}) {
    const L = this.ensureLivingState();
    const def = DISASTERS[type];
    const place = this.placeById(placeId);
    if (!def || !place) return { ok: false, reasons: ['Catastrophe ou lieu inconnu.'] };
    if (L.disasters.some(d => d.type === type && d.continentId === (place.continentId ?? 0)))
      return { ok: false, reasons: ['Cette catastrophe est déjà en cours sur ce continent.'] };
    const severity = Math.max(0.55, Math.min(1.6, opts.severity
      ?? (0.75 + this.livingRoll() * 0.55) * (this.difficulty === 'impitoyable' ? 1.18 : this.difficulty === 'paisible' ? 0.78 : 1)));
    const disaster = {
      id: 'catastrophe-' + (L.seq++), type, placeId, placeName: place.name,
      continentId: place.continentId ?? 0, continentName: place.continentName || null,
      lat: place.lat, lon: place.lon, severity: Math.round(severity * 100) / 100,
      stage: 0, stageDay: this.day, startDay: this.day,
      nextDay: this.day + Math.round(def.chain[0].days * (opts.fast ? 0.25 : 1)),
      preparedness: Math.max(0, Math.min(1, opts.preparedness || 0)),
      resilience: 0, chainLog: [], forced: !!opts.forced,
    };
    L.disasters.push(disaster);
    L.lastDisasterDay = this.day;
    this.applyDisasterStage(disaster, true);
    return { ok: true, disaster };
  }
  disasterActionPlan(id, action) {
    const d = this.ensureLivingState().disasters.find(x => x.id === id);
    if (!d) return { ok: false, reasons: ['Catastrophe introuvable.'], cost: {} };
    const place = this.placeById(d.placeId);
    const pop = this.placePopulation(place);
    const scale = d.severity * (1 + Math.sqrt(Math.max(20, pop)) / 45);
    const cost = action === 'preparer'
      ? { pieces: Math.ceil(70 * scale), bois: Math.ceil(35 * scale) }
      : { pieces: Math.ceil(110 * scale), bois: Math.ceil(60 * scale), pierre: Math.ceil(45 * scale) };
    const reasons = [];
    if (action === 'preparer' && d.stage > 1) reasons.push('Trop tard pour préparer : reconstruis plutôt.');
    if (action === 'preparer' && d.preparedness >= 1) reasons.push('Préparation maximale déjà atteinte.');
    if (action === 'reconstruire' && d.stage < 1) reasons.push('Rien à reconstruire avant l’impact : prépare-toi.');
    const missing = Object.entries(cost).filter(([r, c]) => this.res[r] < c)
      .map(([r, c]) => `${c - Math.floor(this.res[r])} ${r}`);
    if (missing.length) reasons.push('Il manque : ' + missing.join(', ') + '.');
    return { ok: reasons.length === 0, reasons, cost, disaster: d };
  }
  actOnDisaster(id, action) {
    const plan = this.disasterActionPlan(id, action);
    if (!plan.ok) return plan;
    const d = plan.disaster;
    for (const [r, c] of Object.entries(plan.cost)) this.res[r] -= c;
    if (action === 'preparer') {
      d.preparedness = Math.min(1, d.preparedness + 0.5);
      this.pushLog(`🧭 Préparation à ${d.placeName} : réserves, digues, abris et routes d’évacuation (${Math.round(d.preparedness * 100)} %).`, 'joie');
    } else {
      d.resilience = Math.min(1, (d.resilience || 0) + 0.5);
      d.nextDay = Math.max(this.day + 12, d.nextDay - 45);
      for (const infra of this.infrastructures || [])
        if (infra.fromId === d.placeId || infra.toId === d.placeId)
          infra.condition = Math.min(1, (infra.condition ?? 1) + 0.22);
      this.pushLog(`🔧 Reconstruction accélérée à ${d.placeName} : lignes réparées, stocks et bras mobilisés.`, 'joie');
    }
    return { ok: true, disaster: d, plan };
  }
  applyDisasterStage(d, first = false) {
    const def = DISASTERS[d.type];
    const stage = def.chain[d.stage];
    const place = this.placeById(d.placeId);
    const entry = { stage: stage.id, name: stage.name, day: this.day };
    d.chainLog.push(entry);
    const icon = def.icon;
    if (stage.warning >= 2)
      this.pushLog(`${icon} ${def.name} à ${d.placeName} — ${stage.name.toLowerCase()}. ${d.stage === 0
        ? 'Prépare réserves, lignes et abris dans Monde → Monde vivant.' : 'Chaîne causale en cours, alertes graduées actives.'}`,
        stage.warning >= 3 ? 'danger' : 'alerte');
    else if (stage.warning === 1)
      this.pushLog(`${icon} ${def.name} à ${d.placeName} : ${stage.name.toLowerCase()}.`, 'alerte');
    if (d.type === 'secheresse' && d.continentId === 0 && stage.id === 'secheresse')
      this.drought = Math.max(this.drought, stage.days);
    if (stage.damage) {
      const mitigation = 1 - d.preparedness * 0.65 - (d.resilience || 0) * 0.2;
      const frac = Math.min(0.16, stage.damage * d.severity * Math.max(0.25, mitigation));
      const stock = this.stockOf(d.placeId);
      const losses = {};
      if (stock) for (const r of ['nourriture', 'bois', 'pierre', 'pieces']) {
        const lost = Math.floor((stock[r] || 0) * frac);
        if (lost > 0) { stock[r] -= lost; losses[r] = lost; }
      }
      let linesDamaged = 0;
      for (const infra of this.infrastructures || []) {
        if (infra.fromId !== d.placeId && infra.toId !== d.placeId) continue;
        infra.condition = Math.max(0.18, (infra.condition ?? 1) - frac * 1.7);
        linesDamaged++;
      }
      for (const sp of this.speciesForContinent(d.continentId))
        sp.pop = Math.max(0, sp.pop * (1 - frac * 0.8));
      const st = this.settlementById(d.placeId);
      if (st) {
        st.mood = Math.max(5, (st.mood ?? 62) - 14 * d.severity * mitigation);
        st.pop = Math.max(8, st.pop * (1 - 0.006 * d.severity * mitigation));
        for (const b of st.buildings || []) if (b.construction > 0) b.construction += Math.round(18 * d.severity);
      }
      const n = (this.neighbors || []).find(x => x.id === d.placeId);
      if (n) n.pop = Math.max(5, n.pop * (1 - 0.008 * d.severity * mitigation));
      if (d.placeId === 'capital') {
        this._disasterShock = Math.min(18, (this._disasterShock || 0) + 9 * d.severity * mitigation);
        for (const b of this.buildings) if (b.construction > 0) b.construction += Math.round(14 * d.severity);
      }
      entry.losses = losses; entry.linesDamaged = linesDamaged;
      entry.damageFrac = Math.round(frac * 1000) / 1000;
      recordEvent(this, { family: 'catastrophe-' + d.id, category: 'nature', kind: 'danger',
        major: true, title: `${def.name} à ${d.placeName}`,
        text: `${stage.name} : les stocks de ${d.placeName} perdent environ ${Math.round(frac * 100)} %${linesDamaged ? `, ${linesDamaged} ligne${linesDamaged > 1 ? 's' : ''} endommagée${linesDamaged > 1 ? 's' : ''}` : ''}. ${d.preparedness > 0.4 ? 'La préparation a limité le pire.' : 'Les signes avaient pourtant été annoncés.'} La suite est déjà écrite dans le ciel : ${def.chain.slice(d.stage + 1).map(s => s.name.toLowerCase()).join(', ') || 'reconstruction'}.`,
        actors: [], place: d.placeName,
        context: { pop: this.countryPop(), season: this.season(), tier: this.tier.id } });
    }
    if (stage.id === 'migration') {
      const st = this.settlementById(d.placeId);
      if (st) { const moved = Math.round(st.pop * 0.03); st.pop = Math.max(8, st.pop - moved); this.aggregatePop += moved * 0.7; }
      this._disasterShock = Math.min(18, (this._disasterShock || 0) + 5 * d.severity);
      this.pushLog(`🧳 ${d.placeName} : des familles partent chercher eau, travail et toit. L’agitation monte, sans effondrement.`, 'alerte');
    }
    if (stage.id === 'reconstruction' && !first)
      this.pushLog(`🌱 ${d.placeName} entre en reconstruction après ${def.name.toLowerCase()} : la vie reprend, cicatrisée mais debout.`, 'joie');
  }
  disasterTick() {
    const L = this.ensureLivingState();
    for (const d of [...L.disasters]) {
      if (this.day < d.nextDay) continue;
      const def = DISASTERS[d.type];
      d.stage++;
      if (d.stage >= def.chain.length) {
        L.disasters = L.disasters.filter(x => x !== d);
        L.disasterHistory.unshift({ ...d, endDay: this.day });
        L.disasterHistory = L.disasterHistory.slice(0, 12);
        this.pushLog(`🌤️ ${d.placeName} a traversé ${def.name.toLowerCase()} : chaîne terminée, récupération en cours.`, 'joie');
        recordEvent(this, { family: 'catastrophe-fin-' + d.id, category: 'nature', kind: 'joie',
          major: true, title: `${d.placeName} se relève`,
          text: `Après ${def.chain.map(s => s.name.toLowerCase()).join(', ')}, ${d.placeName} respire de nouveau. On répare les toits, on replante, on raconte. Aucune partie ne se termine ici : elle cicatrise.`,
          actors: [], place: d.placeName,
          context: { pop: this.countryPop(), season: this.season(), tier: this.tier.id } });
      } else {
        d.stageDay = this.day;
        d.nextDay = this.day + def.chain[d.stage].days;
        this.applyDisasterStage(d);
      }
    }
    // Naissance naturelle : rare, géographique, jamais avant que la
    // colonie ait eu le temps d'exister, cooldown long entre crises.
    if (this.day > 720 && this.day % 30 === 0 && L.disasters.length < 2
        && this.day - L.lastDisasterDay > 1080) {
      const places = this.livingPlaces().filter(p => this.placePopulation(p) >= 35);
      const weighted = [];
      for (const place of places)
        for (const [type, weight] of disasterCandidates(place, this.planet(), this.season()))
          weighted.push([type, place, weight]);
      const total = weighted.reduce((s, [, , w]) => s + w, 0);
      const chance = 0.028 * this.storyteller * (this.difficulty === 'paisible' ? 0.55 : 1);
      if (weighted.length && this.livingRoll() < chance) {
        let roll = this.livingRoll() * total;
        for (const [type, place, weight] of weighted) {
          roll -= weight;
          if (roll <= 0) { this.triggerDisaster(type, place.id); break; }
        }
      }
    }
  }

  activeOutbreak() {
    return this.ensureLivingState().outbreaks.find(o => !o.endedDay) || null;
  }
  outbreakAt(placeId) {
    const o = this.activeOutbreak();
    return o?.places?.[placeId] ? { outbreak: o, state: o.places[placeId] } : null;
  }
  prevalenceAt(placeId) {
    const hit = this.outbreakAt(placeId);
    if (!hit) return 0;
    const pop = Math.max(1, this.placePopulation(this.placeById(placeId)));
    return Math.max(0, Math.min(1, hit.state.cases / pop));
  }
  startOutbreak(placeId, opts = {}) {
    const L = this.ensureLivingState();
    const place = this.placeById(placeId);
    if (!place) return { ok: false, reasons: ['Lieu inconnu.'] };
    if (this.activeOutbreak() && !opts.force)
      return { ok: false, reasons: ['Une épidémie est déjà suivie : contiens-la d’abord.'] };
    const pop = Math.max(10, this.placePopulation(place));
    const serial = L.seq++;
    const outbreak = {
      id: 'epidemie-' + serial,
      name: opts.name || diseaseName(this.worldSeed ?? this.seed, place.name, serial),
      originId: placeId, originName: place.name, startDay: this.day,
      places: {}, history: [], cure: 0, cureReady: false, deployed: false,
      totalCases: 0, totalDeaths: 0, endedDay: null,
    };
    const cases = Math.max(2, Math.round(pop * (opts.prevalence || 0.006)));
    outbreak.places[placeId] = { cases, recovered: 0, deaths: 0, immune: 0,
      peak: cases, firstDay: this.day, source: opts.source || 'foyer local' };
    outbreak.totalCases = cases;
    outbreak.history.push({ day: this.day, cases, total: cases });
    L.outbreaks.unshift(outbreak);
    L.lastOutbreakDay = this.day;
    this.epidemic = Math.max(this.epidemic, 45);
    this.epidemicName = outbreak.name.replace(/^la /, '');
    this.pushLog(`🦠 ${outbreak.name[0].toUpperCase() + outbreak.name.slice(1)} apparaît à ${place.name} (${cases} cas connus). Quarantaine, santé et remède dans Monde → Monde vivant.`, 'danger');
    recordEvent(this, { family: 'epidemie-' + outbreak.id, category: 'sante', kind: 'danger',
      major: true, title: `Épidémie : ${outbreak.name}`,
      text: `Les premiers malades de ${place.name} partagent les mêmes fièvres et les mêmes rumeurs. Les routes qui relient le pays peuvent aussi transporter ${outbreak.name} : chaque convoi devient une décision.`,
      actors: [], place: place.name,
      context: { pop: this.countryPop(), season: this.season(), tier: this.tier.id } });
    return { ok: true, outbreak };
  }
  seedOutbreakPlace(outbreak, placeId, source, cases = null) {
    const place = this.placeById(placeId);
    if (!place || outbreak.places[placeId]) return false;
    const pop = Math.max(10, this.placePopulation(place));
    const seedCases = cases ?? Math.max(2, Math.round(pop * 0.006));
    outbreak.places[placeId] = { cases: seedCases, recovered: 0, deaths: 0, immune: 0,
      peak: seedCases, firstDay: this.day, source };
    outbreak.totalCases += seedCases;
    this.pushLog(`🦠 ${outbreak.name} atteint ${place.name} (${source}).`, 'danger');
    return true;
  }
  isQuarantined(placeId) {
    return !!this.ensureLivingState().quarantines.places[placeId];
  }
  setQuarantine(placeId, on, mode = 'lieu') {
    const L = this.ensureLivingState();
    const place = this.placeById(placeId);
    if (!place) return { ok: false, reasons: ['Lieu inconnu.'] };
    if (on) {
      L.quarantines.places[placeId] = { mode, sinceDay: this.day };
      this.pushLog(`🚧 Quarantaine ${mode === 'port' ? 'du port' : 'du lieu'} à ${place.name} : convois bloqués, commerce ralenti, propagation contenue.`, 'alerte');
    } else {
      delete L.quarantines.places[placeId];
      this.pushLog(`🚧 Quarantaine levée à ${place.name}.`, 'joie');
    }
    return { ok: true };
  }
  setLineQuarantine(infraId, on) {
    const L = this.ensureLivingState();
    const infra = (this.infrastructures || []).find(i => i.id === infraId);
    if (!infra) return { ok: false, reasons: ['Ligne inconnue.'] };
    if (on) L.quarantines.lines[infraId] = { sinceDay: this.day };
    else delete L.quarantines.lines[infraId];
    this.pushLog(`🚧 Ligne ${infra.fromName} → ${infra.toName} ${on ? 'mise en quarantaine' : 'rouverte'}.`, on ? 'alerte' : 'joie');
    return { ok: true };
  }
  healthActionPlan(action) {
    const L = this.ensureLivingState();
    const o = this.activeOutbreak();
    const reasons = [];
    let cost = {};
    if (action === 'investir') {
      if (L.healthLevel >= 5) reasons.push('Système de santé au niveau maximal.');
      cost = { pieces: 120 + L.healthLevel * 160, bois: 40 + L.healthLevel * 35 };
    } else if (action === 'remede') {
      if (!o) reasons.push('Aucune épidémie active.');
      if (o?.cureReady) reasons.push('Remède déjà prêt : déploie-le.');
      if (!this.has('medecine') && !this.countB('clinique') && !this.countB('laboratoire'))
        reasons.push('Médecine, clinique ou laboratoire requis pour chercher un remède.');
      cost = { savoir: 90 + this.tierIdx * 70, pieces: 60 + this.tierIdx * 45 };
    } else if (action === 'deployer') {
      if (!o) reasons.push('Aucune épidémie active.');
      if (o && !o.cureReady) reasons.push('Remède pas encore prêt.');
      if (o?.deployed) reasons.push('Remède déjà déployé.');
      cost = { pieces: 90 + this.tierIdx * 60, nourriture: 60 };
    }
    const missing = Object.entries(cost).filter(([r, c]) => this.res[r] < c)
      .map(([r, c]) => `${c - Math.floor(this.res[r])} ${r}`);
    if (missing.length) reasons.push('Il manque : ' + missing.join(', ') + '.');
    return { ok: reasons.length === 0, reasons, cost, outbreak: o };
  }
  actOnHealth(action) {
    const plan = this.healthActionPlan(action);
    if (!plan.ok) return plan;
    const L = this.ensureLivingState();
    for (const [r, c] of Object.entries(plan.cost)) this.res[r] -= c;
    if (action === 'investir') {
      L.healthLevel++;
      this.pushLog(`🏥 Investissement santé : niveau ${L.healthLevel}/5 (soignants, eau, registres, dépôts de remèdes).`, 'joie');
    } else if (action === 'remede') {
      const o = plan.outbreak;
      o.cure = Math.min(100, (o.cure || 0) + 34 + this.countB('laboratoire') * 12
        + this.countB('clinique') * 7 + (this.has('medecineModerne') ? 25 : 0));
      if (o.cure >= 100) {
        o.cureReady = true;
        this.pushLog(`💉 Remède contre ${o.name} prêt : déploie-le dans Monde → Monde vivant.`, 'joie');
      } else this.pushLog(`🔬 Recherche du remède contre ${o.name} : ${Math.round(o.cure)} %.`, 'info');
    } else if (action === 'deployer') {
      const o = plan.outbreak;
      o.deployed = true;
      for (const state of Object.values(o.places)) {
        const healed = Math.round(state.cases * 0.35);
        state.cases -= healed; state.recovered += healed; state.immune += healed;
      }
      this.pushLog(`💉 Remède déployé contre ${o.name} : malades soignés, transmission et mortalité en baisse.`, 'joie');
      recordEvent(this, { family: 'remede-' + o.id, category: 'sante', kind: 'joie', major: true,
        title: `Un remède contre ${o.name}`,
        text: `Les soignants distribuent le remède de porte en porte. La courbe des cas, suivie jour après jour dans les registres, commence enfin à plier.`,
        actors: [], place: o.originName,
        context: { pop: this.countryPop(), season: this.season(), tier: this.tier.id } });
    }
    return { ok: true, plan };
  }
  healthTick() {
    const L = this.ensureLivingState();
    // Ancien événement « épidémie » : il devient un vrai foyer suivi.
    if (this.epidemic > 20 && !this.activeOutbreak() && this.pop >= 50)
      this.startOutbreak('capital', { name: this.epidemicName ? 'la ' + this.epidemicName : null, source: 'rumeurs de marché' });
    const o = this.activeOutbreak();
    if (!o) {
      if (this.day > 900 && this.day % 30 === 0 && this.countryPop() > 160
          && this.day - L.lastOutbreakDay > 1080 && this.livingRoll() < 0.02 * this.storyteller) {
        const candidates = this.livingPlaces().filter(p => this.placePopulation(p) >= 70);
        if (candidates.length) this.startOutbreak(candidates[Math.floor(this.livingRoll() * candidates.length)].id, { source: 'foyer spontané' });
      }
      return;
    }
    this.epidemic = Math.max(this.epidemic, 12);
    this.epidemicName = o.name.replace(/^la /, '');
    if (this.day % 5 !== 0) return;
    const svc = this.services();
    let activeCases = 0;
    for (const [placeId, state] of Object.entries(o.places)) {
      const place = this.placeById(placeId);
      if (!place) continue;
      const pop = Math.max(10, this.placePopulation(place));
      const quarantine = this.isQuarantined(placeId) ? 0.42 : 1;
      const care = placeId === 'capital'
        ? Math.min(1, svc.sante * 0.65 + svc.eau * 0.35 + L.healthLevel * 0.07)
        : Math.min(1, 0.32 + L.healthLevel * 0.08
          + (place.kind === 'implantation' ? this.settlementStats(place).serviceIndex * 0.45 : (place.techEra || 0) * 0.07));
      const density = Math.min(1.8, 0.65 + Math.sqrt(pop) / 55);
      // Phase 3 : une population alphabétisée comprend consignes et
      // registres — propagation et mortalité baissent, sans magie.
      const literacy = this.literacyOf(placeId);
      const beta = 0.58 * density * (1.25 - care * 0.55) * quarantine
        * (o.deployed ? 0.45 : 1) * (this.has('medecineModerne') ? 0.72 : 1)
        * (1 - literacy * 0.2);
      const susceptible = Math.max(0, pop - state.cases - state.recovered - state.immune);
      const newCases = Math.min(susceptible,
        state.cases * beta * (susceptible / pop) * (0.75 + this.livingRoll() * 0.5));
      const recovered = state.cases * Math.min(0.5, 0.17 + care * 0.24 + (o.deployed ? 0.16 : 0));
      const deathRate = 0.012 * (1.25 - care) * (o.deployed ? 0.35 : 1)
        * (this.has('medecineModerne') ? 0.55 : 1) * (1 - literacy * 0.34);
      const deaths = Math.min(state.cases, state.cases * deathRate);
      state.cases = Math.max(0, state.cases + newCases - recovered - deaths);
      state.recovered += recovered; state.immune += recovered * 0.8;
      state.deaths += deaths; o.totalDeaths += deaths; o.totalCases += newCases;
      state.peak = Math.max(state.peak || 0, state.cases);
      activeCases += state.cases;
      // Effets bornés sur les cohortes et les lieux.
      if (placeId === 'capital') {
        const sickTarget = Math.min(this.agents.length, Math.round(state.cases));
        let sickNow = this.agents.filter(a => a.sick > 0).length;
        for (const a of this.agents) {
          if (sickNow >= sickTarget) break;
          if (!a.sick && a.age >= 5) { a.sick = 5 + Math.floor(this.livingRoll() * 10); sickNow++; }
        }
        if (deaths > 0.5) {
          this.aggregatePop = Math.max(0, this.aggregatePop - deaths * 0.7);
          this.stats.morts += Math.round(deaths);
        }
      } else if (place.kind === 'implantation') {
        const st = this.settlementById(placeId);
        if (st) {
          st.pop = Math.max(8, st.pop - deaths);
          st.mood = Math.max(5, (st.mood ?? 62) - Math.min(4, state.cases / Math.max(20, pop) * 18));
        }
      } else if (place.kind === 'voisin') {
        const n = (this.neighbors || []).find(x => x.id === placeId);
        if (n) n.pop = Math.max(5, n.pop - deaths);
      }
    }
    // Propagation par lignes réelles (routes, ports, rail), pas par magie.
    for (const infra of this.infrastructures || []) {
      if (infra.construction > 0 || L.quarantines.lines[infra.id]) continue;
      for (const [fromId, toId] of [[infra.fromId, infra.toId], [infra.toId, infra.fromId]]) {
        if (!o.places[fromId] || o.places[toId]) continue;
        if (this.isQuarantined(fromId) || this.isQuarantined(toId)) continue;
        const prevalence = this.prevalenceAt(fromId);
        const chance = Math.min(0.5, prevalence * 7 + (o.places[fromId].cases > 8 ? 0.035 : 0));
        if (this.livingRoll() < chance)
          this.seedOutbreakPlace(o, toId, `ligne ${INFRASTRUCTURES[infra.type].name.toLowerCase()} ${infra.fromName} → ${infra.toName}`);
      }
    }
    // Commerce de voisinage sans ligne bâtie : plus lent, visible.
    if (this.day % 30 === 0) {
      for (const n of this.neighbors || []) {
        if (n.annexed || !(n.tradeDeal || n.allied) || o.places[n.id]) continue;
        if (o.places.capital && !this.isQuarantined('capital') && !this.isQuarantined(n.id)
            && this.livingRoll() < Math.min(0.22, this.prevalenceAt('capital') * 3.5))
          this.seedOutbreakPlace(o, n.id, 'caravanes commerciales');
      }
    }
    o.history.push({ day: this.day, cases: Math.round(activeCases), total: Math.round(o.totalCases) });
    if (o.history.length > 160) o.history = o.history.slice(-160);
    if (activeCases < 0.6 && this.day - o.startDay > 35) {
      o.endedDay = this.day;
      this.epidemic = 0;
      this.pushLog(`🌤️ ${o.name[0].toUpperCase() + o.name.slice(1)} s’éteint : ${Math.round(o.totalCases)} cas, ${Math.round(o.totalDeaths)} morts. L’immunité et les registres restent.`, 'joie');
      recordEvent(this, { family: 'epidemie-fin-' + o.id, category: 'sante', kind: 'joie', major: true,
        title: `Fin de ${o.name}`,
        text: `La courbe des cas retombe à zéro après ${this.day - o.startDay} jours. On rouvre les ports, on compte les absents, et les soignants gardent leurs registres pour la prochaine fois.`,
        actors: [], place: o.originName,
        context: { pop: this.countryPop(), season: this.season(), tier: this.tier.id } });
      L.outbreaks = L.outbreaks.slice(0, 5);
    }
  }
  livingEffects(placeId) {
    const species = this.speciesEffects(placeId);
    const disasterFood = this.disasterFoodFactor(placeId);
    const prevalence = this.prevalenceAt(placeId);
    const quarantined = this.isQuarantined(placeId);
    return {
      food: species.food * disasterFood * (1 - prevalence * 0.35),
      trade: species.trade * (1 - prevalence * 0.55) * (quarantined ? 0.45 : 1),
      mood: species.mood - prevalence * 22 - (quarantined ? 3 : 0),
      growth: (1 - prevalence * 0.65) * (disasterFood < 0.8 ? 0.72 : 1),
      risk: species.risk + prevalence * 0.04,
      species, disasterFood, prevalence, quarantined,
    };
  }
  livingTick() {
    this.ensureLivingState();
    this.disasterTick();
    this.healthTick();
    if (this.day % 30 === 0) this.speciesMonthly();
    if (this._disasterShock > 0) this._disasterShock = Math.max(0, this._disasterShock - 0.025);
  }

  // ---------- Phase 3 : peuple (lignées, cultures, religions, éducation, quêtes) ----------
  ensurePeopleState() {
    if (this.people?._ready && this.people.cultures && this.people.lineages) return this.people;
    if (!this.people || typeof this.people !== 'object') this.people = {};
    const P = this.people;
    if (!P.lineages || typeof P.lineages !== 'object') P.lineages = {};
    if (!Array.isArray(P.archive)) P.archive = [];
    if (!P.cultures || typeof P.cultures !== 'object') P.cultures = {};
    if (!Array.isArray(P.religions)) P.religions = [];
    if (!P.educationPlaces || typeof P.educationPlaces !== 'object') P.educationPlaces = {};
    if (!Array.isArray(P.quests)) P.quests = [];
    if (!Array.isArray(P.questHistory)) P.questHistory = [];
    P.culturePolicy = ['melange', 'assimilation', 'autonomie'].includes(P.culturePolicy)
      ? P.culturePolicy : 'melange';
    P.religionPolicy = ['tolerance', 'etat', 'laicite'].includes(P.religionPolicy)
      ? P.religionPolicy : (this.laws?.religionEtat ? 'etat' : 'tolerance');
    P.educationLevel = Math.max(0, Math.min(5, P.educationLevel || 0));
    P.seq = P.seq || 1;
    P.lastQuestDay = P.lastQuestDay ?? -100000;
    P.pilgrims = P.pilgrims || 0;
    // Habitants hérités : compléter la généalogie sans rien perdre.
    for (const a of this.agents || []) {
      a.lineage = a.lineage || a.name.split(' ').slice(1).join(' ') || a.name;
      if (!Array.isArray(a.parents)) a.parents = [];
      if (!Array.isArray(a.childrenIds)) a.childrenIds = [];
      a.generation = a.generation || 1;
      a.birthDay = a.birthDay ?? (this.day - Math.round((a.age || 0) * 360));
      a.birthPlaceId = a.birthPlaceId || 'capital';
      if (!a.inheritedTalents) a.inheritedTalents = {};
      if (!Array.isArray(a.crisisMarks)) a.crisisMarks = [];
      this.ensureLineage(a.lineage, a);
    }
    for (const place of this.territoryPlaces(true)) this.ensureCultureEducation(place);
    if (this.faith && !P.religions.some(r => r.name === this.faith.name))
      this.registerReligion(this.faith.name, this.faith.doctrine, {
        foundedDay: this.faith.founded || this.day, originPlaceId: 'capital', origin: 'foi fondatrice',
      });
    P._ready = true;
    return P;
  }
  // Tirages du peuple sur RNG indépendant : ne pas décaler démographie
  // ni événements du RNG principal (même règle que le monde vivant).
  peopleRoll() {
    const P = this.ensurePeopleState();
    P.rollSeq = (P.rollSeq || 0) + 1;
    return makeRng(hashSeed(`${this.worldSeed ?? this.seed ?? 0}:peuple:${this.day}:${P.rollSeq}`))();
  }
  ensureLineage(name, founder = null) {
    const P = this.people;
    if (!P.lineages[name]) {
      P.lineages[name] = {
        name, motto: lineageMotto(this.worldSeed ?? this.seed ?? 0, name),
        founderId: founder?.id || null, founderName: founder?.name || null,
        foundedDay: founder?.birthDay ?? this.day,
        prestige: 10, membersBorn: 0, deaths: 0, maxGeneration: 1,
        alliances: {}, rivalries: {}, crisisMarks: [], questWins: 0,
      };
    }
    return P.lineages[name];
  }
  registerPerson(a, parents = []) {
    const P = this.ensurePeopleState();
    const lineage = this.ensureLineage(a.lineage, a);
    lineage.membersBorn = (lineage.membersBorn || 0) + 1;
    lineage.maxGeneration = Math.max(lineage.maxGeneration || 1, a.generation || 1);
    for (const p of parents) {
      if (!p.childrenIds) p.childrenIds = [];
      if (!p.childrenIds.includes(a.id)) p.childrenIds.push(a.id);
      if (p.lineage && p.lineage !== a.lineage) this.linkLineages(p.lineage, a.lineage, 'alliance', 4);
    }
    void P;
  }
  linkLineages(aName, bName, kind = 'alliance', amount = 3) {
    if (!aName || !bName || aName === bName) return;
    const a = this.ensureLineage(aName), b = this.ensureLineage(bName);
    const key = kind === 'rivalite' ? 'rivalries' : 'alliances';
    a[key][bName] = Math.min(100, (a[key][bName] || 0) + amount);
    b[key][aName] = Math.min(100, (b[key][aName] || 0) + amount);
  }
  registerMarriage(a, b) {
    if (!a || !b) return;
    this.ensurePeopleState();
    this.linkLineages(a.lineage, b.lineage, 'alliance', 7);
    const la = this.ensureLineage(a.lineage), lb = this.ensureLineage(b.lineage);
    la.prestige = Math.min(100, la.prestige + 0.4);
    lb.prestige = Math.min(100, lb.prestige + 0.4);
  }
  archivePerson(a, cause = null) {
    const P = this.ensurePeopleState();
    if (P.archive.some(r => r.id === a.id)) return;
    const notable = a.role || (a.childrenIds || []).length || a.children > 0
      || (this.prodigies || []).some(p => p.agentId === a.id)
      || (this.parties || []).some(p => p.leaderId === a.id) || a.age >= 65;
    if (!notable) return;
    P.archive.push({
      id: a.id, name: a.name, sex: a.sex, lineage: a.lineage,
      generation: a.generation || 1, parents: [...(a.parents || [])],
      childrenIds: [...(a.childrenIds || [])], partner: a.partner || null,
      birthDay: a.birthDay, deathDay: this.day, age: Math.floor(a.age),
      job: a.job, trait: a.trait, role: a.role || null, faith: a.faith || null,
      crisisMarks: [...(a.crisisMarks || [])], cause,
    });
    if (P.archive.length > 700) {
      // Garder les ancêtres de vivants et les figures marquantes.
      const livingParents = new Set((this.agents || []).flatMap(x => x.parents || []));
      P.archive = P.archive.filter(r => livingParents.has(r.id) || r.role
        || r.childrenIds.length >= 2).slice(-700);
    }
  }
  registerDeath(a) {
    const P = this.ensurePeopleState();
    const lineage = this.ensureLineage(a.lineage, a);
    lineage.deaths = (lineage.deaths || 0) + 1;
    const crisis = this.activeOutbreak?.() || this.ensureLivingState().disasters[0];
    if (crisis && (a.sick > 0 || crisis.placeId === 'capital')) {
      const mark = crisis.name || DISASTERS[crisis.type]?.name || 'crise';
      if (!a.crisisMarks.includes(mark)) a.crisisMarks.push(mark);
      if (!lineage.crisisMarks.includes(mark)) lineage.crisisMarks.push(mark);
    }
    // Héritage matériel : conjoint puis enfants se partagent la fortune.
    const heirs = [this.agents.find(x => x.id === a.partner),
      ...(a.childrenIds || []).map(id => this.agents.find(x => x.id === id))].filter(Boolean);
    if (heirs.length && a.wealth > 0)
      for (const h of heirs) h.wealth += a.wealth / heirs.length;
    // Héritage de rôle : un enfant adulte reprend le poste familial,
    // sinon vacance classique (le joueur nomme dans Peuple).
    let heir = null;
    if (a.role) {
      heir = (a.childrenIds || []).map(id => this.agents.find(x => x.id === id))
        .filter(x => x && x.age >= 16 && !x.role)
        .sort((x, y) => y.age - x.age)[0] || null;
      if (heir) {
        heir.role = a.role;
        lineage.prestige = Math.min(100, lineage.prestige + 3);
        this.pushLog(`🌳 ${heir.name} hérite du poste de son parent ${a.name} : la lignée ${a.lineage} transmet ses charges.`, 'joie');
      }
    }
    this.archivePerson(a, a.sick > 0 ? 'maladie' : null);
    void P;
    return heir;
  }
  personRecord(id) {
    const archived = this.ensurePeopleState().archive.find(r => r.id === id);
    if (archived) return { ...archived, alive: false };
    const living = (this.agents || []).find(a => a.id === id);
    return living ? { ...living, alive: true } : null;
  }
  familyTree(id, depth = 3) {
    const person = this.personRecord(id);
    if (!person) return null;
    const node = (rec, d) => {
      if (!rec) return null;
      return {
        id: rec.id, name: rec.name, alive: rec.alive !== false && !rec.deathDay,
        age: rec.alive === false ? rec.age : Math.floor(rec.age || 0),
        generation: rec.generation || 1, lineage: rec.lineage,
        job: rec.job, role: rec.role || null, trait: rec.trait,
        crisisMarks: rec.crisisMarks || [],
        parents: d > 0 ? (rec.parents || []).map(pid => node(this.personRecord(pid), d - 1)).filter(Boolean) : [],
        children: d > 0 ? (rec.childrenIds || []).map(cid => node(this.personRecord(cid), d - 1)).filter(Boolean) : [],
      };
    };
    const partner = person.partner ? this.personRecord(person.partner) : null;
    return {
      ...node(person, depth),
      partner: partner ? { id: partner.id, name: partner.name, alive: partner.alive !== false } : null,
      lineageInfo: this.ensureLineage(person.lineage),
    };
  }
  lineageSummaries(limit = 8) {
    const P = this.ensurePeopleState();
    const living = {};
    for (const a of this.agents || []) {
      const l = living[a.lineage] ||= { members: 0, wealth: 0, oldest: 0, roles: 0, maxGeneration: 1 };
      l.members++; l.wealth += a.wealth || 0; l.oldest = Math.max(l.oldest, a.age);
      if (a.role) l.roles++;
      l.maxGeneration = Math.max(l.maxGeneration, a.generation || 1);
    }
    return Object.values(P.lineages).map(l => ({
      ...l, ...(living[l.name] || { members: 0, wealth: 0, oldest: 0, roles: 0 }),
      maxGeneration: Math.max(l.maxGeneration || 1, living[l.name]?.maxGeneration || 1),
      topAlliance: Object.entries(l.alliances || {}).sort((a, b) => b[1] - a[1])[0] || null,
      topRivalry: Object.entries(l.rivalries || {}).sort((a, b) => b[1] - a[1])[0] || null,
    })).sort((a, b) => (b.members + b.prestige / 8) - (a.members + a.prestige / 8)).slice(0, limit);
  }
  placeBiome(place) {
    const cont = this.planet().continents[place.continentId ?? 0];
    return { biome: place.biome || cont?.biome || 'tempéré',
      rareBiome: place.rareBiome || cont?.rareBiome || null };
  }
  ensureCultureEducation(place) {
    const P = this.people;
    if (!place?.id) return null;
    if (!P.cultures[place.id]) {
      const parent = place.kind === 'implantation' ? P.cultures.capital : null;
      P.cultures[place.id] = generateCulture(this.worldSeed ?? this.seed ?? 0,
        { ...place, ...this.placeBiome(place) }, parent);
    }
    if (!P.educationPlaces[place.id]) {
      const counts = place.kind === 'implantation'
        ? this.settlementBuildingCounts(place) : {};
      const schools = place.kind === 'capital' ? this.countB('ecole') : (counts.ecole || 0);
      const unis = place.kind === 'capital' ? this.countB('universite') : (counts.universite || 0);
      P.educationPlaces[place.id] = {
        literacy: Math.min(0.85, 0.04 + (this.has('ecriture') ? 0.1 : 0)
          + (this.has('education') ? 0.1 : 0) + schools * 0.05 + unis * 0.12
          + (place.kind === 'voisin' ? (place.techEra || 0) * 0.07 : 0)),
        mobility: 0.3, brainDrain: 0, lastChange: 0,
      };
    }
    return P.cultures[place.id];
  }
  cultureOf(placeId) {
    const P = this.ensurePeopleState();
    if (!P.cultures[placeId]) {
      const place = this.placeById(placeId);
      if (place) this.ensureCultureEducation(place);
    }
    return P.cultures[placeId] || null;
  }
  educationOf(placeId) {
    const P = this.ensurePeopleState();
    if (!P.educationPlaces[placeId]) {
      const place = this.placeById(placeId);
      if (place) this.ensureCultureEducation(place);
    }
    return P.educationPlaces[placeId] || { literacy: 0.05, mobility: 0.3, brainDrain: 0 };
  }
  literacyOf(placeId) { return this.educationOf(placeId).literacy || 0; }
  cultureEffects(placeId) {
    const c = this.cultureOf(placeId);
    const out = { mood: 0, trade: 1, savoir: 1, stability: 0, recruit: 1, food: 1 };
    if (!c) return out;
    const has = t => c.traits.includes(t);
    if (has('accueil')) { out.recruit += 0.12; out.mood += 1.2; }
    if (has('artisanat')) out.trade += 0.06;
    if (has('recits')) { out.savoir += 0.05; out.stability += 1; }
    if (has('fetes')) out.mood += 1.6;
    if (has('ancetres')) out.stability += 1.6;
    if (has('mer')) out.trade += 0.05;
    if (has('terre')) out.food += 0.04;
    if (has('independance')) out.stability += 1.2;
    if (has('etude')) out.savoir += 0.07;
    if (has('foi')) out.mood += 0.8;
    out.mood += (c.values.ouverture - 0.5) * 2 - (c.tension || 0) * 7;
    out.trade *= 0.96 + c.values.artisanat * 0.09;
    out.savoir *= 0.97 + c.values.savoir * 0.08;
    out.stability -= (c.tension || 0) * 9;
    return out;
  }
  setCulturePolicy(policy) {
    if (!['melange', 'assimilation', 'autonomie'].includes(policy)) return false;
    const P = this.ensurePeopleState();
    P.culturePolicy = policy;
    this.pushLog(policy === 'assimilation'
      ? '🎭 Politique culturelle : assimilation — la capitale impose sa langue, les colonies grondent.'
      : policy === 'autonomie'
        ? '🎭 Politique culturelle : autonomie — chaque lieu garde sa langue et ses fêtes.'
        : '🎭 Politique culturelle : mélange — les cultures se rencontrent sans se nier.', 'info');
    return true;
  }
  registerReligion(name, doctrine, opts = {}) {
    const P = this.people;
    let religion = P.religions.find(r => r.name === name);
    if (!religion) {
      religion = {
        id: 'religion-' + (P.seq++), name,
        doctrine: doctrine || { compassion: 0.6, rigueur: 0.4, proselytisme: 0.6 },
        foundedDay: opts.foundedDay ?? this.day,
        founderId: opts.founderId || null, founderName: opts.founderName || null,
        originPlaceId: opts.originPlaceId || 'capital', origin: opts.origin || 'prophète',
        parentId: opts.parentId || null,
        adherents: {}, pilgrims: 0, schisms: 0,
      };
      P.religions.push(religion);
    }
    if (religion.adherents[religion.originPlaceId] === undefined)
      religion.adherents[religion.originPlaceId] = opts.initialShare ?? 0.14;
    return religion;
  }
  religionById(id) { return this.ensurePeopleState().religions.find(r => r.id === id) || null; }
  mainReligion() {
    const P = this.ensurePeopleState();
    if (this.faith) return P.religions.find(r => r.name === this.faith.name) || P.religions[0] || null;
    return [...P.religions].sort((a, b) =>
      Object.values(b.adherents).reduce((s, v) => s + v, 0)
      - Object.values(a.adherents).reduce((s, v) => s + v, 0))[0] || null;
  }
  adherentsAt(placeId) {
    return this.ensurePeopleState().religions
      .map(r => ({ religion: r, share: r.adherents[placeId] || 0 }))
      .filter(x => x.share > 0.005).sort((a, b) => b.share - a.share);
  }
  religionEffects(placeId) {
    const P = this.ensurePeopleState();
    const list = this.adherentsAt(placeId);
    const total = Math.min(1, list.reduce((s, x) => s + x.share, 0));
    const diversity = list.length > 1 ? Math.min(0.5, list[1].share) : 0;
    let mood = total * 2.2;
    let unrest = 0;
    if (P.religionPolicy === 'etat') {
      mood += total > 0.45 ? 1.6 : -1.2;
      unrest += diversity * 9 + (1 - total) * 1.4;
    } else if (P.religionPolicy === 'laicite') {
      mood += diversity * 2.4 - total * 0.5;
      unrest -= diversity * 3;
    } else {
      mood += diversity * 1.8;
      unrest -= total * 1.2;
    }
    return { total, diversity, mood, unrest, list };
  }
  setReligionPolicy(policy) {
    if (!['tolerance', 'etat', 'laicite'].includes(policy)) return false;
    const P = this.ensurePeopleState();
    P.religionPolicy = policy;
    this.laws.religionEtat = policy === 'etat';
    this.laws.liberteCulte = policy !== 'etat';
    this.pushLog(policy === 'etat'
      ? '✦ Religion d’État : la foi officielle se répand, les minorités se sentent visées.'
      : policy === 'laicite'
        ? '🕊️ Laïcité : l’État ne choisit aucun ciel, les cultes vivent libres.'
        : '🕊️ Tolérance religieuse : chaque foi a sa place dans la cité.', 'foi');
    return true;
  }
  pilgrimagePlan(religionId) {
    const religion = this.religionById(religionId);
    const reasons = [];
    if (!religion) reasons.push('Religion inconnue.');
    const temples = this.countB('temple')
      + (this.settlements || []).reduce((n, st) => n + (this.settlementBuildingCounts(st).temple || 0), 0);
    if (!temples) reasons.push('Un temple est requis pour organiser un pèlerinage.');
    const cost = { pieces: 60 + this.tierIdx * 35, nourriture: 50 };
    const missing = Object.entries(cost).filter(([r, c]) => this.res[r] < c)
      .map(([r, c]) => `${c - Math.floor(this.res[r])} ${r}`);
    if (missing.length) reasons.push('Il manque : ' + missing.join(', ') + '.');
    return { ok: reasons.length === 0, reasons, cost, religion, temples };
  }
  fundPilgrimage(religionId) {
    const plan = this.pilgrimagePlan(religionId);
    if (!plan.ok) return plan;
    for (const [r, c] of Object.entries(plan.cost)) this.res[r] -= c;
    const religion = plan.religion;
    const P = this.ensurePeopleState();
    const pilgrims = Math.round(12 + this.countryPop() * 0.02 * (0.4 + (religion.adherents.capital || 0)));
    religion.pilgrims += pilgrims; P.pilgrims += pilgrims;
    for (const place of this.territoryPlaces(false)) {
      const linked = place.id === religion.originPlaceId
        || (this.infrastructures || []).some(i => i.construction <= 0
          && ((i.fromId === religion.originPlaceId && i.toId === place.id)
            || (i.toId === religion.originPlaceId && i.fromId === place.id)));
      if (linked) religion.adherents[place.id] = Math.min(0.92,
        (religion.adherents[place.id] || 0) + 0.035);
    }
    this.res.foi += 18 + plan.temples * 4;
    this._boostMood(2);
    this.favor = Math.min(this.favorMax(), (this.favor || 0) + 4);
    this.pushLog(`✦ Pèlerinage de ${religion.name} : ${pilgrims} fidèles marchent vers ${this.placeById(religion.originPlaceId)?.name || 'le lieu saint'}, par les routes et les ports.`, 'foi');
    recordEvent(this, {
      family: 'pelerinage-' + religion.id + '-' + this.day, category: 'foi', kind: 'foi',
      title: `Pèlerinage de ${religion.name}`,
      text: `${pilgrims} fidèles convergent par les infrastructures du pays. On chante dans les gares de caravanes, on partage le pain aux étapes : la foi devient un pays dans le pays.`,
      actors: religion.founderName ? [religion.founderName] : [],
      place: this.placeById(religion.originPlaceId)?.name || null,
      context: { pop: this.countryPop(), season: this.season(), tier: this.tier.id },
    });
    return { ok: true, pilgrims, plan };
  }
  educationActionPlan() {
    const P = this.ensurePeopleState();
    const reasons = [];
    if (P.educationLevel >= 5) reasons.push('Éducation publique au niveau maximal.');
    if (!this.has('ecriture')) reasons.push('Écriture requise pour un système d’écoles.');
    const cost = { pieces: 100 + P.educationLevel * 150, bois: 50 + P.educationLevel * 40,
      savoir: 40 + P.educationLevel * 60 };
    const missing = Object.entries(cost).filter(([r, c]) => this.res[r] < c)
      .map(([r, c]) => `${c - Math.floor(this.res[r])} ${r}`);
    if (missing.length) reasons.push('Il manque : ' + missing.join(', ') + '.');
    return { ok: reasons.length === 0, reasons, cost, level: P.educationLevel };
  }
  actOnEducation() {
    const plan = this.educationActionPlan();
    if (!plan.ok) return plan;
    for (const [r, c] of Object.entries(plan.cost)) this.res[r] -= c;
    const P = this.ensurePeopleState();
    P.educationLevel++;
    if (P.educationLevel >= 2) this.laws.ecoleObligatoire = true;
    this.pushLog(`🎓 Éducation de masse niveau ${P.educationLevel}/5 : maîtres itinérants, bibliothèques de quartier, bourses pour les talents des colonies.`, 'joie');
    return { ok: true, plan };
  }
  peopleEffects(placeId = 'capital') {
    const culture = this.cultureEffects(placeId);
    const religion = this.religionEffects(placeId);
    const literacy = this.literacyOf(placeId);
    return {
      mood: culture.mood + religion.mood + literacy * 1.4,
      unrest: religion.unrest - culture.stability - literacy * 2.2,
      trade: culture.trade,
      savoir: culture.savoir * (1 + literacy * 0.38),
      recruit: culture.recruit * (0.94 + literacy * 0.12),
      food: culture.food,
      literacy, culture, religion,
    };
  }
  questCandidates() {
    const P = this.ensurePeopleState();
    const out = [];
    const notable = (filter = () => true) => {
      const top = this.topTalents(24).filter(e => filter(e.agent));
      return top.length ? top[Math.floor(this.peopleRoll() * Math.min(6, top.length))].agent : null;
    };
    const species = this.ensureLivingState().species
      .find(sp => sp.discovered && this.playerOnContinent(sp.continentId)
        && (sp.policy === 'protegee' || sp.policy === 'domestiquee' || this.speciesHealth(sp) < 0.45));
    if (species) out.push({ kind: 'espece', species,
      agent: notable(a => ['pretre', 'enseignant', 'savant', 'chercheur'].includes(a.job)) || notable(),
      placeId: 'capital' });
    const outbreak = this.activeOutbreak();
    const quarantined = Object.keys(this.ensureLivingState().quarantines.places)[0];
    if (outbreak || quarantined) out.push({ kind: 'quarantaine', outbreak,
      agent: notable(a => a.job === 'soignant' || a.trait === 'généreux') || notable(),
      placeId: quarantined || outbreak.originId });
    const lineages = this.lineageSummaries(6).filter(l => l.members >= 3);
    if (lineages.length) out.push({ kind: 'lignee', lineage: lineages[0],
      agent: notable(a => a.lineage === lineages[0].name) || notable(), placeId: 'capital' });
    const tense = (this.settlements || []).map(st => ({ st, culture: this.cultureOf(st.id) }))
      .sort((a, b) => (b.culture.tension + b.culture.divergence)
        - (a.culture.tension + a.culture.divergence))[0];
    if (tense && (tense.culture.divergence > 0.12 || tense.culture.tension > 0.08))
      out.push({ kind: 'culture', settlement: tense.st, culture: tense.culture,
        agent: notable(a => ['artiste', 'enseignant', 'marchand'].includes(a.job)) || notable(),
        placeId: tense.st.id });
    const religion = this.mainReligion();
    if (religion && (this.countB('temple') || Object.keys(religion.adherents).length > 1))
      out.push({ kind: 'foi', religion,
        agent: notable(a => a.faith === religion.name || a.job === 'pretre') || notable(),
        placeId: religion.originPlaceId });
    const lowLit = this.territoryPlaces(false)
      .map(place => ({ place, literacy: this.literacyOf(place.id) }))
      .sort((a, b) => a.literacy - b.literacy)[0];
    if (lowLit && (lowLit.literacy < 0.42 || this.educationOf(lowLit.place.id).brainDrain > 0.18))
      out.push({ kind: 'education', place: lowLit.place, literacy: lowLit.literacy,
        agent: notable(a => ['enseignant', 'savant', 'chercheur'].includes(a.job)) || notable(),
        placeId: lowLit.place.id });
    const disaster = this.ensureLivingState().disasters[0]
      || this.ensureLivingState().disasterHistory[0];
    if (disaster) out.push({ kind: 'reconstruction', disaster,
      agent: notable(a => ['ingenieur', 'artisan', 'garde'].includes(a.job)) || notable(),
      placeId: disaster.placeId });
    const hungry = (this.settlements || [])
      .find(st => this.settlementStats(st).foodDays < 45);
    if (hungry) out.push({ kind: 'colonie', settlement: hungry,
      agent: notable(a => ['marchand', 'agriculteur'].includes(a.job)) || notable(),
      placeId: hungry.id });
    void P;
    return out.filter(c => c.agent);
  }
  generateQuest(forceKind = null) {
    const P = this.ensurePeopleState();
    const candidates = this.questCandidates()
      .filter(c => !forceKind || c.kind === forceKind)
      .filter(c => !P.quests.some(q => q.kind === c.kind && q.status !== 'terminee'));
    if (!candidates.length) return null;
    const c = candidates[Math.floor(this.peopleRoll() * candidates.length)];
    const a = c.agent;
    const place = this.placeById(c.placeId);
    const placeName = place?.name || 'la capitale';
    const serial = P.seq++;
    const base = Math.max(40, Math.round(35 + this.countryPop() * 0.09 + this.tierIdx * 25));
    let title, text, choices, duration = 180;
    if (c.kind === 'espece') {
      title = `${a.name} défend ${c.species.name}`;
      text = `${a.name} a suivi ${c.species.icon} ${c.species.name} pendant une saison. « Si nous perdons cette espèce, nous perdons une part de ${placeName}. Donne-nous un sanctuaire, des gardes et des récits à transmettre. »`;
      choices = [
        { id: 'sanctuaire', label: 'Créer un sanctuaire gardé', cost: { pieces: base, bois: Math.round(base * 0.7) },
          desc: 'Protection durable, habitat et prestige pour la lignée du demandeur.' },
        { id: 'recits', label: 'Financer récits et écoles de pisteurs', cost: { savoir: Math.round(base * 0.6), pieces: Math.round(base * 0.5) },
          desc: 'Moins cher : savoir, moral et protection douce.' },
      ];
    } else if (c.kind === 'quarantaine') {
      title = `${a.name} demande un convoi de secours`;
      text = `À ${placeName}, la quarantaine protège le pays mais épuise les familles. ${a.name} propose un convoi encadré de vivres et de remèdes, avec registres et relais sanitaires.`;
      choices = [
        { id: 'convoi', label: 'Envoyer vivres et soignants', cost: { nourriture: base * 2, pieces: base },
          desc: 'Moral et santé en hausse, tension sanitaire apaisée.' },
        { id: 'registres', label: 'Financer registres et relais', cost: { pieces: Math.round(base * 0.8), savoir: Math.round(base * 0.5) },
          desc: 'Propagation mieux suivie, coût moindre.' },
      ];
      duration = 120;
    } else if (c.kind === 'lignee') {
      title = `La lignée ${c.lineage.name} demande justice`;
      text = `${a.name}, de la lignée ${c.lineage.name} (« ${c.lineage.motto} »), réclame un arbitrage public : héritage, mariage ou vieille rivalité, l’affaire empoisonne les repas de famille depuis des mois.`;
      choices = [
        { id: 'arbitrage', label: 'Arbitrage public et compensation', cost: { pieces: base },
          desc: 'Prestige de la lignée, alliance renforcée, agitation en baisse.' },
        { id: 'conseil', label: 'Conseil des anciens', cost: { foi: Math.round(base * 0.5), pieces: Math.round(base * 0.4) },
          desc: 'Solution lente et rituelle, cohésion durable.' },
      ];
    } else if (c.kind === 'culture') {
      title = `${c.settlement.name} veut sa fête reconnue`;
      text = `À ${c.settlement.name}, on parle ${c.culture.language} et l’on prépare ${c.culture.festival}. ${a.name} demande que la capitale reconnaisse cette culture au lieu de la traiter comme un accent à corriger.`;
      choices = [
        { id: 'festival', label: 'Festival commun capitale-colonie', cost: { pieces: base, nourriture: base },
          desc: 'Tension culturelle en forte baisse, cultures rapprochées.' },
        { id: 'ecole', label: 'École bilingue et traducteurs', cost: { pieces: Math.round(base * 0.8), savoir: Math.round(base * 0.6) },
          desc: 'Alphabétisation et compréhension mutuelle.' },
      ];
    } else if (c.kind === 'foi') {
      title = `Pèlerinage de ${c.religion.name}`;
      text = `${a.name} veut ouvrir une route de pèlerinage pour ${c.religion.name} : étapes, eau, abris et chants le long des infrastructures du pays.`;
      choices = [
        { id: 'route', label: 'Baliser la route sacrée', cost: { pieces: base, bois: Math.round(base * 0.6) },
          desc: 'Adhérents, faveur et moral en hausse.' },
        { id: 'fete', label: 'Grande fête au lieu saint', cost: { nourriture: base, foi: Math.round(base * 0.5) },
          desc: 'Cohésion immédiate, effet plus court.' },
      ];
    } else if (c.kind === 'education') {
      title = `${a.name} réclame des maîtres pour ${placeName}`;
      text = `À ${placeName}, seulement ${Math.round(c.literacy * 100)} % des habitants lisent couramment. Les talents partent, les rumeurs restent. ${a.name} propose maîtres itinérants et bourses de retour.`;
      choices = [
        { id: 'maitres', label: 'Maîtres itinérants et bibliothèque', cost: { pieces: base, bois: Math.round(base * 0.7), savoir: Math.round(base * 0.5) },
          desc: 'Alphabétisation en hausse durable, fuite des cerveaux freinée.' },
        { id: 'bourses', label: 'Bourses pour talents locaux', cost: { pieces: Math.round(base * 1.1) },
          desc: 'Quelques prodiges reviennent enseigner.' },
      ];
      duration = 240;
    } else if (c.kind === 'reconstruction') {
      title = `Reconstruire ${c.disaster.placeName} ensemble`;
      text = `Après ${DISASTERS[c.disaster.type].name.toLowerCase()}, ${a.name} veut une maison commune, des digues ou des abris avant la prochaine saison. « On ne reconstruit pas seulement des murs. »`;
      choices = [
        { id: 'maison', label: 'Maison commune et abris', cost: { bois: base, pierre: Math.round(base * 0.8), pieces: Math.round(base * 0.6) },
          desc: 'Résilience, moral et prestige local.' },
        { id: 'digues', label: 'Travaux de protection', cost: { pierre: base, pieces: Math.round(base * 0.7) },
          desc: 'Préparation aux prochaines crises.' },
      ];
    } else {
      title = `${c.settlement.name} demande un ravitaillement`;
      text = `${a.name} a compté les greniers de ${c.settlement.name} : ${this.settlementStats(c.settlement).foodDays} jours de nourriture locale. Un convoi maintenant vaut mieux qu’une famine racontée plus tard.`;
      choices = [
        { id: 'convoi', label: 'Convoi de vivres et semences', cost: { nourriture: base * 2, pieces: Math.round(base * 0.6) },
          desc: 'Stocks locaux et moral de la colonie en hausse.' },
        { id: 'fermes', label: 'Aider à bâtir fermes et grenier', cost: { bois: base, pieces: Math.round(base * 0.7) },
          desc: 'Autonomie alimentaire durable.' },
      ];
      duration = 150;
    }
    const quest = {
      id: 'quete-' + serial, kind: c.kind, icon: QUEST_KINDS[c.kind].icon,
      agentId: a.id, agentName: a.name, lineage: a.lineage,
      placeId: c.placeId, placeName, title, text, choices,
      speciesId: c.species?.id || null, religionId: c.religion?.id || null,
      createdDay: this.day, expiresDay: this.day + 270,
      duration, progress: 0, status: 'proposee', choiceId: null,
    };
    P.quests.push(quest);
    P.lastQuestDay = this.day;
    this.pushLog(`${quest.icon} Quête : ${title}. À décider dans Peuple → Quêtes.`, 'info');
    return quest;
  }
  questById(id) { return this.ensurePeopleState().quests.find(q => q.id === id) || null; }
  acceptQuest(id, choiceId) {
    const quest = this.questById(id);
    if (!quest || quest.status !== 'proposee') return { ok: false, reasons: ['Quête introuvable ou déjà décidée.'] };
    const choice = quest.choices.find(c => c.id === choiceId) || quest.choices[0];
    const missing = Object.entries(choice.cost).filter(([r, c]) => this.res[r] < c)
      .map(([r, c]) => `${c - Math.floor(this.res[r])} ${r}`);
    if (missing.length) return { ok: false, reasons: ['Il manque : ' + missing.join(', ') + '.'] };
    for (const [r, c] of Object.entries(choice.cost)) this.res[r] -= c;
    quest.status = 'active'; quest.choiceId = choice.id;
    quest.startedDay = this.day; quest.progress = 0;
    this.pushLog(`${quest.icon} Quête acceptée : ${quest.title} — ${choice.label.toLowerCase()}.`, 'joie');
    return { ok: true, quest, choice };
  }
  refuseQuest(id) {
    const P = this.ensurePeopleState();
    const quest = this.questById(id);
    if (!quest || quest.status !== 'proposee') return false;
    quest.status = 'refusee'; quest.endedDay = this.day;
    P.quests = P.quests.filter(q => q !== quest);
    P.questHistory.unshift(quest); P.questHistory = P.questHistory.slice(0, 24);
    const agent = this.agents.find(a => a.id === quest.agentId);
    if (agent) agent.mood = Math.max(2, agent.mood - 8);
    const lineage = this.ensureLineage(quest.lineage);
    lineage.prestige = Math.max(0, lineage.prestige - 1.5);
    this.unrest = Math.min(100, (this.unrest || 0) + 1.2);
    this.pushLog(`${quest.icon} Quête refusée : ${quest.title}. ${quest.agentName} s’en souviendra.`, 'alerte');
    return true;
  }
  completeQuest(quest) {
    const P = this.ensurePeopleState();
    quest.status = 'terminee'; quest.endedDay = this.day; quest.progress = 1;
    const lineage = this.ensureLineage(quest.lineage);
    lineage.prestige = Math.min(100, lineage.prestige + 5);
    lineage.questWins = (lineage.questWins || 0) + 1;
    const agent = this.agents.find(a => a.id === quest.agentId);
    if (agent) { agent.mood = Math.min(98, agent.mood + 10); agent.wealth += 12; }
    const culture = this.cultureOf(quest.placeId);
    if (quest.kind === 'espece' && quest.speciesId) {
      const sp = this.speciesById(quest.speciesId);
      if (sp && !sp.extinct) {
        sp.policy = quest.choiceId === 'sanctuaire' ? 'protegee' : sp.policy;
        sp.pop = Math.min(sp.capacity * 1.15, sp.pop * 1.18 + 20);
      }
      this.res.foi += 15;
    } else if (quest.kind === 'quarantaine') {
      const outbreak = this.activeOutbreak();
      if (outbreak) {
        outbreak.cure = Math.min(100, (outbreak.cure || 0) + 22);
        for (const state of Object.values(outbreak.places)) state.cases *= 0.82;
      }
      this.ensureLivingState().healthLevel = Math.min(5,
        this.ensureLivingState().healthLevel + (quest.choiceId === 'registres' ? 1 : 0));
    } else if (quest.kind === 'lignee') {
      const other = Object.keys(lineage.rivalries || {})[0];
      if (other) {
        lineage.rivalries[other] = Math.max(0, lineage.rivalries[other] - 18);
        this.linkLineages(quest.lineage, other, 'alliance', 10);
      }
      this.unrest = Math.max(0, (this.unrest || 0) - 4);
    } else if (quest.kind === 'culture' && culture) {
      culture.tension = Math.max(0, culture.tension - 0.22);
      culture.divergence = Math.max(0.04, culture.divergence - 0.08);
      const capital = this.cultureOf('capital');
      if (capital && quest.choiceId === 'festival' && !capital.traits.includes(culture.traits[0]))
        capital.traits = [capital.traits[0], culture.traits[0]];
      if (quest.choiceId === 'ecole')
        this.educationOf(quest.placeId).literacy = Math.min(0.95,
          this.educationOf(quest.placeId).literacy + 0.09);
      const st = this.settlementById(quest.placeId);
      if (st) st.mood = Math.min(98, (st.mood ?? 62) + 7);
    } else if (quest.kind === 'foi' && quest.religionId) {
      const religion = this.religionById(quest.religionId);
      if (religion) {
        religion.adherents[quest.placeId] = Math.min(0.92,
          (religion.adherents[quest.placeId] || 0) + 0.09);
        religion.pilgrims += 40;
      }
      this.favor = Math.min(this.favorMax(), (this.favor || 0) + 8);
      this._boostMood(3);
    } else if (quest.kind === 'education') {
      const edu = this.educationOf(quest.placeId);
      edu.literacy = Math.min(0.96, edu.literacy + 0.13);
      edu.brainDrain = Math.max(0, edu.brainDrain - 0.25);
      edu.mobility = Math.min(1, edu.mobility + 0.18);
      this.res.savoir += 45;
    } else if (quest.kind === 'reconstruction') {
      for (const d of this.ensureLivingState().disasters)
        if (d.placeId === quest.placeId) {
          d.preparedness = Math.min(1, d.preparedness + 0.35);
          d.resilience = Math.min(1, (d.resilience || 0) + 0.4);
        }
      const st = this.settlementById(quest.placeId);
      if (st) { st.mood = Math.min(98, (st.mood ?? 62) + 8); st.stock.bois += 80; }
      else this._boostMood(3);
    } else if (quest.kind === 'colonie') {
      const st = this.settlementById(quest.placeId);
      if (st) {
        st.stock.nourriture += 420; st.stock.bois += 90;
        st.mood = Math.min(98, (st.mood ?? 62) + 8);
        if (quest.choiceId === 'fermes') {
          const spot = this.findSettlementSpot(st, 'ferme');
          if (spot) st.buildings.push({ type: 'ferme', x: spot.x, y: spot.y,
            construction: 45, totalDays: 45, auto: true });
        }
      }
    }
    P.quests = P.quests.filter(q => q !== quest);
    P.questHistory.unshift(quest); P.questHistory = P.questHistory.slice(0, 24);
    recordEvent(this, {
      family: 'quete-' + quest.id, category: 'peuple', kind: 'joie', major: true,
      title: `Quête accomplie : ${quest.title.toLowerCase()}`,
      text: `${quest.agentName} voit sa demande aboutir à ${quest.placeName}. La lignée ${quest.lineage} gagne en prestige, et la chronique retient que le pays a écouté l’un des siens au bon moment.`,
      actors: [quest.agentName], place: quest.placeName,
      context: { pop: this.countryPop(), season: this.season(), tier: this.tier.id },
    });
    return quest;
  }
  peopleTick() {
    const P = this.ensurePeopleState();
    if (this.day % 30 !== 0) return;
    // Nouveaux lieux fondés/annexés depuis le mois dernier.
    for (const place of this.territoryPlaces(true)) this.ensureCultureEducation(place);
    const playerPlaces = this.territoryPlaces(false);
    const capitalCulture = this.cultureOf('capital');
    // --- cultures : divergence, diffusion par lignes/convois, tension ---
    for (const place of playerPlaces) {
      const culture = this.cultureOf(place.id);
      const edu = this.educationOf(place.id);
      if (place.id !== 'capital') {
        const km = distanceKm(CAPITAL_CENTER, place);
        const linked = (this.infrastructures || []).some(i => i.construction <= 0
          && ((i.fromId === 'capital' && i.toId === place.id)
            || (i.toId === 'capital' && i.fromId === place.id)));
        const convoys = (this.transports || []).some(t => t.status === 'en-route'
          && (t.fromId === place.id || t.toId === place.id));
        const drift = 0.0016 + Math.min(0.004, km / 2500000) + (place.overseas ? 0.0022 : 0);
        culture.divergence = Math.min(0.92, culture.divergence + drift
          - (linked ? 0.0028 : 0) - (convoys ? 0.0012 : 0)
          - (P.culturePolicy === 'assimilation' ? 0.004 : 0)
          + (P.culturePolicy === 'autonomie' ? 0.0016 : 0));
        culture.identity = Math.max(0.08, 1 - culture.divergence);
        // Diffusion des valeurs par commerce et infrastructures.
        if (linked || convoys || P.culturePolicy === 'melange') {
          const rate = linked ? 0.035 : convoys ? 0.02 : 0.008;
          for (const k of Object.keys(culture.values))
            culture.values[k] += (capitalCulture.values[k] - culture.values[k]) * rate;
          capitalCulture.values.ouverture = Math.min(0.95,
            capitalCulture.values.ouverture + culture.values.ouverture * 0.0008);
        }
        const valueGap = Object.keys(culture.values).reduce((sum, k) =>
          sum + Math.abs(culture.values[k] - capitalCulture.values[k]), 0) / 5;
        const tensionTarget = Math.max(0, Math.min(0.85,
          culture.divergence * 0.42 + valueGap * 0.55
          + (P.culturePolicy === 'assimilation' ? 0.24 : 0)
          - (P.culturePolicy === 'autonomie' ? 0.14 : 0)
          - (linked ? 0.07 : 0) - edu.literacy * 0.08));
        culture.tension += (tensionTarget - culture.tension) * 0.16;
      } else {
        culture.tension = Math.max(0, culture.tension * 0.92);
      }
      // Fête annuelle du lieu : moral, cohésion, parfois chronique.
      const dayOfYear = this.day % 360;
      if (Math.abs(dayOfYear - culture.festivalDay) < 30
        && culture.lastFestivalYear !== this.year()
        && this.placePopulation(place) >= 45) {
        culture.lastFestivalYear = this.year();
        if (place.id === 'capital') this._boostMood(1.2);
        const st = this.settlementById(place.id);
        if (st) st.mood = Math.min(98, (st.mood ?? 62) + 2.5);
        culture.tension = Math.max(0, culture.tension - 0.035);
        if (this.peopleRoll() < 0.35)
          this.pushLog(`🎉 ${culture.festival} à ${place.name} : on parle ${culture.language}, on partage le pain, les lignées se reconnaissent.`, 'joie');
      }
    }
    // --- éducation : alphabétisation, mobilité, fuite des cerveaux ---
    const literacyByPlace = playerPlaces.map(p => this.literacyOf(p.id));
    const bestLiteracy = Math.max(...literacyByPlace, 0.05);
    for (const place of playerPlaces) {
      const edu = this.educationOf(place.id);
      const counts = place.kind === 'implantation' ? this.settlementBuildingCounts(place) : {};
      const schools = place.kind === 'capital' ? this.countB('ecole') : (counts.ecole || 0);
      const unis = place.kind === 'capital' ? this.countB('universite') : (counts.universite || 0);
      const labs = place.kind === 'capital' ? this.countB('laboratoire') : (counts.laboratoire || 0);
      const pop = Math.max(20, this.placePopulation(place));
      const culture = this.cultureOf(place.id);
      const target = Math.min(0.97, 0.05
        + (this.has('ecriture') ? 0.13 : 0) + (this.has('education') ? 0.14 : 0)
        + (this.has('imprimerie') ? 0.13 : 0) + (this.has('informatique') ? 0.12 : 0)
        + Math.min(0.28, schools * 175 / pop * 0.34) + Math.min(0.2, unis * 0.09 + labs * 0.05)
        + P.educationLevel * 0.055 + (this.laws.ecoleObligatoire ? 0.07 : 0)
        + (culture.traits.includes('etude') ? 0.06 : 0)
        + (culture.traits.includes('recits') ? 0.025 : 0));
      const before = edu.literacy;
      edu.literacy += (target - edu.literacy) * (0.055 + P.educationLevel * 0.012);
      edu.literacy = Math.max(0.01, Math.min(0.98, edu.literacy));
      edu.lastChange = edu.literacy - before;
      edu.mobility = Math.max(0.05, Math.min(1,
        0.22 + edu.literacy * 0.62 + unis * 0.08 - (culture.tension || 0) * 0.18));
      const opportunityGap = Math.max(0, bestLiteracy - edu.literacy);
      const localOpportunity = unis * 0.22 + labs * 0.14 + schools * 0.035
        + (place.kind === 'capital' ? 0.22 : 0.05);
      edu.brainDrain = Math.max(0, Math.min(1,
        edu.brainDrain + (edu.literacy > 0.42 && localOpportunity < 0.24 ? 0.025 : -0.018)
        + opportunityGap * 0.012));
      // Fuite mesurable mais bornée : quelques talents vers la capitale,
      // jamais un effondrement de colonie.
      if (place.id !== 'capital' && edu.brainDrain > 0.45 && pop > 90
        && this.peopleRoll() < 0.3) {
        const st = this.settlementById(place.id);
        const moved = Math.min(4, Math.max(1, Math.round(pop * 0.004)));
        if (st) { st.pop = Math.max(8, st.pop - moved); this.aggregatePop += moved; }
        if (this.peopleRoll() < 0.4)
          this.pushLog(`🎓 Fuite des cerveaux : ${moved} talents de ${place.name} partent chercher universités et laboratoires à la capitale.`, 'alerte');
      }
    }
    // Enfants et adultes de la capitale : l’alphabétisation devient éducation.
    const capitalLiteracy = this.literacyOf('capital');
    for (const a of this.agents) {
      if (a.age >= 5 && a.age < 18)
        a.education = Math.min(10, a.education + capitalLiteracy * 0.028
          + P.educationLevel * 0.006);
      else if (a.age < 55 && capitalLiteracy > 0.55 && this.peopleRoll() < 0.002)
        a.education = Math.min(10, a.education + 0.05);
    }
    // --- religions : diffusion, pèlerinages organiques, schismes ---
    if (this.faith) {
      const main = this.mainReligion();
      if (main) main.adherents.capital = Math.max(main.adherents.capital || 0,
        this.faithShare || main.adherents.capital || 0.12);
    }
    for (const religion of P.religions) {
      for (const place of playerPlaces) {
        const counts = place.kind === 'implantation' ? this.settlementBuildingCounts(place) : {};
        const temples = place.kind === 'capital' ? this.countB('temple') : (counts.temple || 0);
        const linked = place.id === religion.originPlaceId
          || (this.infrastructures || []).some(i => i.construction <= 0
            && ((i.fromId === religion.originPlaceId && i.toId === place.id)
              || (i.toId === religion.originPlaceId && i.fromId === place.id)));
        const current = religion.adherents[place.id] || 0;
        if (!current && !linked && !temples) continue;
        const culture = this.cultureOf(place.id);
        let growth = 0.0018 + temples * 0.0035 + (linked ? 0.0028 : 0)
          + religion.doctrine.proselytisme * 0.0032
          + (culture.traits.includes('foi') ? 0.0016 : 0)
          + (P.religionPolicy === 'etat' && religion === this.mainReligion() ? 0.004 : 0)
          - (P.religionPolicy === 'laicite' ? 0.0012 : 0);
        if (this.has('imprimerie')) growth *= 1.45;
        religion.adherents[place.id] = Math.max(0, Math.min(0.94,
          current + growth * (1 - current) - current * 0.0012));
      }
      // Pèlerinage organique mensuel, petit et visible dans les comptes.
      const originShare = religion.adherents[religion.originPlaceId] || 0;
      if (originShare > 0.22 && this.countB('temple') && this.peopleRoll() < 0.4) {
        const pilgrims = Math.round(3 + this.countryPop() * 0.004 * originShare);
        religion.pilgrims += pilgrims; P.pilgrims += pilgrims;
        this.res.pieces += pilgrims * 0.12;
        this.res.foi += pilgrims * 0.08;
      }
      // Schisme : divergence culturelle + rigueur + minorité locale.
      if (religion.schisms < 3 && this.countryPop() > 260) {
        const candidate = playerPlaces.find(place => {
          const share = religion.adherents[place.id] || 0;
          const culture = this.cultureOf(place.id);
          return place.id !== religion.originPlaceId && share > 0.24
            && culture.divergence > 0.3 && religion.doctrine.rigueur > 0.42;
        });
        if (candidate && this.peopleRoll() < 0.035 + religion.doctrine.rigueur * 0.035) {
          const founder = this.topTalents(20).find(e => e.talent === 'foi')?.agent;
          const branch = this.registerReligion(
            schismName(this.worldSeed ?? this.seed, religion.name, candidate.name, religion.schisms + 1),
            { compassion: Math.min(0.95, religion.doctrine.compassion + 0.12),
              rigueur: Math.max(0.08, religion.doctrine.rigueur - 0.18),
              proselytisme: religion.doctrine.proselytisme },
            { originPlaceId: candidate.id, origin: 'schisme',
              founderId: founder?.id || null, founderName: founder?.name || null,
              parentId: religion.id, initialShare: (religion.adherents[candidate.id] || 0) * 0.55 });
          religion.adherents[candidate.id] *= 0.45;
          religion.schisms++;
          this.pushLog(`✦ Schisme : ${branch.name} naît à ${candidate.name}. La foi se divise sans se renier.`, 'foi');
          recordEvent(this, {
            family: 'schisme-' + branch.id, category: 'foi', kind: 'foi', major: true,
            title: `Schisme à ${candidate.name}`,
            text: `Loin de la capitale, les fidèles de ${religion.name} ne se reconnaissent plus dans ses rites. ${branch.name} voit le jour : mêmes racines, autre accent, autre langue de prière.`,
            actors: founder ? [founder.name] : [], place: candidate.name,
            context: { pop: this.countryPop(), season: this.season(), tier: this.tier.id },
          });
        }
      }
    }
    // --- lignées : prestige vivant, rivalités qui refroidissent ---
    for (const summary of this.lineageSummaries(40)) {
      const lineage = P.lineages[summary.name];
      const target = Math.min(100, 8 + summary.members * 1.1 + summary.roles * 9
        + Math.min(24, summary.wealth / 28) + summary.maxGeneration * 2.2
        + (lineage.questWins || 0) * 4);
      lineage.prestige += (target - lineage.prestige) * 0.06;
      for (const other of Object.keys(lineage.rivalries || {}))
        lineage.rivalries[other] = Math.max(0, lineage.rivalries[other] - 0.35);
    }
    // Crises traversées : les lignées présentes en gardent la marque.
    const crisis = this.activeOutbreak() || this.ensureLivingState().disasters[0];
    if (crisis) {
      const mark = crisis.name || DISASTERS[crisis.type]?.name || 'crise';
      for (const lineage of Object.values(P.lineages))
        if (!lineage.crisisMarks.includes(mark)
          && (this.agents || []).some(a => a.lineage === lineage.name))
          lineage.crisisMarks.push(mark);
    }
    // --- quêtes : expiration, progression, naissance ---
    for (const quest of [...P.quests]) {
      if (quest.status === 'proposee' && this.day > quest.expiresDay) {
        quest.status = 'expiree'; quest.endedDay = this.day;
        P.quests = P.quests.filter(q => q !== quest);
        P.questHistory.unshift(quest);
        this.pushLog(`${quest.icon} Quête expirée sans réponse : ${quest.title}.`, 'alerte');
      } else if (quest.status === 'active') {
        quest.progress = Math.min(1, (this.day - quest.startedDay) / Math.max(30, quest.duration));
        if (quest.progress >= 1) this.completeQuest(quest);
      }
    }
    P.questHistory = P.questHistory.slice(0, 24);
    if (this.countryPop() >= 45 && P.quests.length < 3
      && this.day - P.lastQuestDay > 150
      && this.peopleRoll() < 0.34 * this.storyteller)
      this.generateQuest();
  }
  territoryClaims() {
    this.ensureTerritoryState();
    const cacheKey = [this.day, this.tierIdx, this.countryPop(), this.buildings.length,
      (this.settlements || []).map(st => `${st.id}:${Math.round(st.pop)}:${(st.buildings || []).length}`).join('|'),
      (this.neighbors || []).map(n => `${n.id}:${Math.round(n.pop)}:${Math.round(n.relation)}:${n.annexed ? 1 : 0}`).join('|'),
      (this.infrastructures || []).map(i => `${i.id}:${i.construction > 0 ? 0 : 1}`).join('|')].join(':');
    if (this._claimsCache?.key === cacheKey) return this._claimsCache.claims;
    const claims = [];
    const radius = (pop, buildings = 0, level = 1) => Math.min(0.58,
      0.105 + Math.sqrt(Math.max(1, pop)) * 0.0042 + buildings * 0.0016 + level * 0.006);
    claims.push({ id: 'capital', name: 'Capitale', owner: 'joueur', kind: 'capital',
      lat: CAPITAL_CENTER.lat, lon: CAPITAL_CENTER.lon, pop: this.pop,
      radius: radius(this.pop, this.buildings.length, this.tierIdx + 1)
        + this.infrastructureEffects('capital').lines * 0.008,
      color: '#bfea3c' });
    for (const st of (this.settlements || []).filter(x => !x.offworld)) claims.push({ id: st.id, name: st.name,
      owner: 'joueur', kind: 'implantation', lat: st.lat, lon: st.lon, pop: st.pop,
      radius: radius(st.pop, (st.buildings || []).length, st.level || 1)
        + this.infrastructureEffects(st.id).lines * 0.01, color: '#e9b949' });
    for (const n of this.neighbors || []) {
      if (n.annexed || n.lat === undefined) continue;
      claims.push({ id: n.id, name: n.name, owner: 'rival', kind: 'voisin',
        lat: n.lat, lon: n.lon, pop: n.pop, relation: n.relation,
        radius: radius(n.pop, 0, (n.techEra || 0) + 1),
        color: n.allied ? '#7fc8e8' : n.relation < -45 ? '#ff8a70' : '#d8dcc8' });
    }
    for (const claim of claims) {
      claim.disputedWith = claims.filter(other => other !== claim
        && other.owner !== claim.owner
        && angularDistance(claim, other) < (claim.radius + other.radius) * 0.92)
        .map(other => other.name);
      claim.disputed = claim.disputedWith.length > 0;
    }
    this._claimsCache = { key: cacheKey, claims };
    return claims;
  }

  // ---------- échelle pays : implantations secondaires ----------
  settlementSpots() {
    const base = [
      { x: 0.34, y: 0.3 }, { x: 1.72, y: 0.78 }, { x: 0.48, y: 1.78 },
      { x: 1.66, y: 1.62 }, { x: 0.3, y: 1.05 }, { x: 1.45, y: 0.24 },
      { x: 0.72, y: 0.34 }, { x: 1.3, y: 1.78 }, { x: 0.36, y: 1.38 },
      { x: 1.78, y: 0.42 }, { x: 0.9, y: 1.7 }, { x: 1.58, y: 1.34 },
    ];
    return base.filter(spot => !this.settlements.some(st => Math.hypot(st.x - spot.x, st.y - spot.y) < 0.18));
  }
  settlementCap(st) {
    const mult = st.offworld ? 4.2 : st.type === 'capitale' ? 6 : st.type === 'port' || st.type === 'colonie' ? 3 : 1.8;
    const housing = st.buildings ? this.settlementStats(st).housing : 0;
    return Math.round(95 * Math.pow(st.level || 1, 1.48) * mult + housing * 1.35 + (st.urbanCapacity || 0));
  }
  canFoundSettlement(type) {
    const def = SETTLEMENT_TYPES[type];
    if (!def || ['colonie', 'orbite', 'planete'].includes(type) || this.tierIdx < def.tier) return false;
    if (!this.settlementSpots().length) return false;
    return Object.entries(def.cost).every(([r, c]) => this.res[r] >= c);
  }
  foundSettlement(type, name) {
    if (!this.canFoundSettlement(type)) return false;
    const def = SETTLEMENT_TYPES[type];
    for (const [r, c] of Object.entries(def.cost)) this.res[r] -= c;
    const spot = this.settlementSpots()[0];
    const names = ['Val-des-Brumes', 'Port-Lumière', 'Haute-Rive', 'Clairval', 'Roc-Aube', 'Sableclair'];
    const ll = worldToLatLon(spot.x, spot.y);
    this.ensureTerritoryState();
    const settlement = { id: 'implantation-' + (this._nextPlaceSeq++), type,
      name: name || names[this.settlements.length % names.length],
      x: spot.x, y: spot.y, lat: ll.lat, lon: ll.lon, continentId: 0, overseas: false,
      pop: 24, foundedDay: this.day, level: 1, buildings: [], autoExport: true, mood: 64,
      stock: { nourriture: 220, bois: 90, pierre: 40, pieces: 50, savoir: 0, foi: 0, minerai: 0, metal: 0, produits: 0 } };
    this.settlements.push(settlement);
    this.ensurePeopleState(); this.ensureCultureEducation({ ...settlement, kind: 'implantation' });
    for (const btype of ['hutte', 'hutte', 'ferme']) {
      const bspot = this.findSettlementSpot(settlement, btype);
      if (bspot) settlement.buildings.push({ type: btype, x: bspot.x, y: bspot.y,
        variant: settlement.buildings.length % 3, construction: 0, totalDays: 0, bornDay: this.day });
    }
    this.pushLog(`FONDATION : ${settlement.name} (${def.name.toLowerCase()}) naît au loin. Le pays prend forme.`, 'tier');
    recordEvent(this, {
      family: 'implantation-' + type, category: 'gouvernance', kind: 'tier', major: true,
      title: `Fondation de ${settlement.name}`,
      text: `Des colons partent fonder ${settlement.name}, ${def.name.toLowerCase()} de la ${this.tier.name.toLowerCase()}. ${def.desc} La carte de la civilisation ne tient plus en une seule ville.`,
      actors: [], place: settlement.name,
      context: { pop: this.pop, season: this.season(), tier: this.tier.id },
    });
    return settlement;
  }
  settlementTick() {
    if (!this.settlements?.length || this.day % 30 !== 0) return;
    this.ensureTerritoryState();
    for (const st of this.settlements) {
      st.level = st.level || 1;
      const fx = st.offworld
        ? { growth: 0.55 + (st.habitability || 0.4), food: 0.75, wood: 0.25, stone: 1.1,
            pieces: 0.9, savoir: st.bodyResources?.savoir || 1, trade: 0.7 }
        : biomeEffects(st, this.planet());
      const stats = this.settlementStats(st);
      const cap = this.settlementCap(st) * (0.85 + fx.growth * 0.15);
      // Consommation locale réelle : une colonie sans fermes ni convois
      // finit par avoir faim, avec alertes graduées avant la crise.
      const need = st.pop * 0.5 * 30 * this.diff().consume;
      const eaten = Math.min(st.stock.nourriture || 0, need);
      st.stock.nourriture = Math.max(0, (st.stock.nourriture || 0) - eaten);
      const foodRatio = need ? eaten / need : 1;
      st.foodRatio = foodRatio;
      const livingFx = this.livingEffects(st.id);
      const peopleFx = this.peopleEffects(st.id);
      const moodTarget = Math.max(8, Math.min(96, 34 + stats.serviceIndex * 52
        + (foodRatio - 0.85) * 28 + stats.infra.water * 4 + stats.infra.energy * 3 + livingFx.mood
        + peopleFx.mood));
      st.mood = Math.max(5, Math.min(98, (st.mood ?? 62) + (moodTarget - (st.mood ?? 62)) * 0.09));
      const housingFactor = (stats.housing + (st.urbanCapacity || 0)) >= st.pop * 0.72 ? 1.12 : (stats.housing + (st.urbanCapacity || 0)) >= st.pop * 0.4 ? 0.88 : 0.68;
      const growth = (0.0021 + stats.serviceIndex * 0.004
        + Math.max(0, (st.mood ?? 60) - 55) * 0.0001
        + (this.attractivityBonus || 0) * 0.001)
        * this.diff().growth * fx.growth * housingFactor
        * (foodRatio > 0.9 ? 1 : foodRatio > 0.65 ? 0.45 : -0.7) * livingFx.growth
        * peopleFx.recruit * (1 - this.educationOf(st.id).brainDrain * 0.12);
      st.pop = Math.max(8, Math.min(cap, st.pop * (1 + growth * this.rand(0.6, 1.4))));
      if (st.pop > cap * 0.9 && st.level < 12) {
        st.level++;
        this.pushLog(`${st.name} grandit : niveau ${st.level}, ${Math.round(st.pop)} habitants.`, 'joie');
      }
      // Production de base + bâtiments locaux, vers le stock LOCAL.
      // Elle ne devient nationale qu'après un transport réel, sauf les
      // taxes en pièces qui remontent au trésor.
      const c = stats.counts;
      const workers = Math.min(st.pop * 0.52, Math.max(4, stats.jobs || st.pop * 0.24));
      const jobShare = type => Math.min(1, ((BUILDINGS[type]?.jobs || 0) * (c[type] || 0)) / Math.max(1, workers));
      // Cueillette, bois mort et pierre locale : même sans bâtiments,
      // une implantation vit et peut financer son développement organique.
      st.stock.nourriture += st.pop * 0.045 * fx.food;
      st.stock.bois += st.pop * 0.028 * fx.wood;
      st.stock.pierre += st.pop * 0.02 * fx.stone;
      if (st.type === 'village') st.stock.nourriture += st.pop * 0.16 * fx.food;
      if (st.type === 'port') st.stock.pieces += st.pop * 0.055 * fx.trade * stats.infra.trade;
      if (st.type === 'capitale') {
        st.stock.pieces += st.pop * 0.06 * fx.pieces;
        st.stock.savoir += st.pop * 0.006 * fx.savoir;
      }
      if (st.type === 'colonie') {
        st.stock.pieces += st.pop * 0.075 * fx.pieces * fx.trade * stats.infra.trade;
        st.stock.savoir += st.pop * 0.004 * fx.savoir;
        st.stock.nourriture += st.pop * 0.075 * fx.food;
        st.stock.bois += st.pop * 0.026 * fx.wood;
        st.stock.pierre += st.pop * 0.023 * fx.stone;
      }
      // Même échelle que la capitale : une ferme nourrit ~30 habitants,
      // mais seulement si la colonie a les bras pour la faire tourner.
      const staffing = stats.jobs ? Math.min(1, workers / stats.jobs) : 1;
      const seasonFactor = { Printemps: 1, Été: 1.25, Automne: 1.1, Hiver: 0.58 }[this.season()];
      st.stock.nourriture += (c.ferme || 0) * 480 * staffing * seasonFactor * fx.food * livingFx.food
        * (this.has('agriculture') ? 1.3 : 1) / (1 + (c.ferme || 0) / 70);
      st.stock.bois += (c.bucheron || 0) * 104 * staffing * fx.wood / (1 + (c.bucheron || 0) / 45);
      st.stock.pierre += (c.carriere || 0) * 104 * staffing * fx.stone / (1 + (c.carriere || 0) / 40);
      st.stock.pieces += ((c.marche || 0) * 54 + (c.atelier || 0) * 42 + (c.usine || 0) * 150)
        * staffing * fx.pieces * stats.infra.trade * livingFx.trade * peopleFx.trade;
      st.stock.savoir += ((c.ecole || 0) * 34 + (c.universite || 0) * 142
        + (c.laboratoire || 0) * 164 + (c.temple || 0) * 5) * staffing * fx.savoir * peopleFx.savoir;
      st.stock.foi += (c.temple || 0) * 36 * staffing;
      void jobShare;
      this.res.pieces += st.pop * 0.016 * (this.laws.taxes / 10) * fx.pieces;
      const autoUpkeep = (st.buildings || []).filter(b => b.auto && !(b.construction > 0))
        .reduce((n, b) => n + (BUILDINGS[b.type]?.upkeep || 0), 0) * 30;
      st.stock.pieces = Math.max(0, (st.stock.pieces || 0) - autoUpkeep);
      // Plafonds locaux : entrepôts/greniers repoussent la perte graduelle.
      const localCap = 1200 + (c.grenier || 0) * 1000 + (c.entrepot || 0) * 900 + st.pop * 6;
      for (const r of ['nourriture', 'bois', 'pierre', 'pieces', 'savoir', 'minerai', 'metal', 'produits']) {
        if (st.stock[r] > localCap) st.stock[r] = localCap + (st.stock[r] - localCap) * 0.82;
      }
      // Développement organique : les habitants bâtissent eux-mêmes
      // l'essentiel avec le stock local. Le joueur peut accélérer et
      // orienter en bâtissant directement, mais une colonie ignorée
      // ne doit pas rester un campement figé pendant 50 ans.
      if (!stats.sites && this.day - (st.lastAutoBuildDay || -9999) >= 60) {
        const c2 = this.settlementBuildingCounts(st, false);
        const wishes = [];
        if (stats.foodDays < 55 && (c2.ferme || 0) < st.pop / 26 + 1) wishes.push('ferme');
        if (stats.housing < st.pop * 0.95) wishes.push(this.has('maconnerie') && st.pop > 90 ? 'maison' : 'hutte');
        if ((st.stock.bois || 0) < 90 && (c2.bucheron || 0) < st.pop / 90 + 1) wishes.push('bucheron');
        if ((st.stock.pierre || 0) < 70 && (c2.carriere || 0) < st.pop / 110 + 1) wishes.push('carriere');
        if (st.pop > 65 && !(c2.marche || 0) && this.has('monnaie')) wishes.push('marche');
        if (st.pop > 80 && !(c2.temple || 0)) wishes.push('temple');
        if (st.pop > 95 && !(c2.ecole || 0) && this.has('education')) wishes.push('ecole');
        if (st.pop > 115 && !(c2.clinique || 0) && this.has('medecine')) wishes.push('clinique');
        if (st.pop > 140 && !(c2.parc || 0)) wishes.push('parc');
        if (st.pop > 190 && !(c2.garde || 0)) wishes.push('garde');
        if (st.pop > 320 && !(c2.aqueduc || 0) && this.has('ingenierie')) wishes.push('aqueduc');
        if (st.pop > 650 && !(c2.universite || 0) && this.has('imprimerie')) wishes.push('universite');
        if (stats.housing < st.pop * 1.25) wishes.push(this.has('maconnerie') && st.pop > 90 ? 'maison' : 'hutte');
        for (const type of (st.offworld ? wishes.filter(t => ['ferme','maison','hutte','marche','temple','ecole','clinique','parc','garde'].includes(t)) : wishes)) {
          const def = BUILDINGS[type];
          if (!def || (def.tech && !this.has(def.tech))) continue;
          if (!Object.entries(def.cost).every(([r, cost]) => (st.stock[r] || 0) >= cost)) continue;
          const spot = this.findSettlementSpot(st, type);
          if (!spot) continue;
          for (const [r, cost] of Object.entries(def.cost)) st.stock[r] -= cost;
          st.buildings.push({ type, x: spot.x, y: spot.y,
            construction: def.days, totalDays: def.days, auto: true });
          st.lastAutoBuildDay = this.day;
          if (!['hutte', 'ferme'].includes(type))
            this.pushLog(`${st.name} se développe : les habitants ouvrent un chantier de ${def.name.toLowerCase()}.`, 'info');
          break;
        }
      }
      // Export automatique du surplus : un vrai convoi visible, pas un
      // téléport comptable. Réserve locale conservée, capacité bornée.
      if (st.autoExport && this.day - (st.lastExportDay || -9999) >= 30) {
        const reserves = { nourriture: st.pop * 18, bois: 90, pierre: 70, pieces: 80, savoir: 30, minerai: 60, metal: 45, produits: 35 };
        const candidates = Object.entries(reserves)
          .map(([r, reserve]) => [r, Math.floor((st.stock[r] || 0) - reserve)])
          .filter(([, amount]) => amount >= 90)
          .sort((a, b) => b[1] - a[1]);
        if (candidates.length) {
          const [resource, surplus] = candidates[0];
          const plan = this.transportPlan(st.id, 'capital', resource, Math.min(surplus, 900));
          if (plan.ok || plan.capacity) {
            const amount = Math.min(surplus, plan.capacity || surplus);
            const sent = this.launchTransport(st.id, 'capital', resource, amount,
              { auto: true, quiet: amount < 220 });
            if (sent.ok) st.lastExportDay = this.day;
          }
        }
      }
    }
  }
  // ---------- colonisation planétaire (planète jouable) ----------
  // Fonder outre-mer se mérite : échelle Ville, navires de haute mer,
  // vivres et trésor pour la traversée. L'expédition voyage en temps
  // réel de simulation ; aucun téléport, aucune perte surprise.
  colonyPlan(lat, lon) {
    const def = SETTLEMENT_TYPES.colonie;
    const km = distanceKm(CAPITAL_CENTER, { lat, lon });
    const days = Math.max(18, Math.round(km / 170));
    const scale = 1 + km / 9000;
    const cost = Object.fromEntries(Object.entries(def.cost)
      .map(([r, c]) => [r, Math.round(c * scale)]));
    const occupied = [
      { name: 'la capitale', ...CAPITAL_CENTER },
      ...(this.neighbors || []), ...(this.settlements || []).filter(x => !x.offworld),
      ...(this.expeditions || []),
    ];
    const site = colonySiteCheck(this.planet(), lat, lon, occupied);
    const reasons = [];
    if (this.tierIdx < def.tier) reasons.push(`Échelle ${TIERS[def.tier].name} requise (actuelle : ${this.tier.name}).`);
    if (!this.has('navigation')) reasons.push('Technologie Navigation hauturière requise (Institutions → Recherche).');
    if (!site.ok) reasons.push(site.reason);
    const missing = Object.entries(cost).filter(([r, c]) => this.res[r] < c)
      .map(([r, c]) => `${Math.ceil(c - this.res[r])} ${r}`);
    if (missing.length) reasons.push('Il manque : ' + missing.join(', ') + '.');
    const hostile = (this.neighbors || []).find(n => !n.annexed && n.relation < -45
      && n.lat !== undefined && angularDistance(n, { lat, lon }) < 0.45);
    return {
      ok: reasons.length === 0, reasons, cost, days, km,
      terrain: site.terrain,
      continent: this.planet().continents[site.terrain.continentId] || null,
      warning: hostile ? `⚠️ ${hostile.name} est hostile dans la région : la colonie naîtra sous tension.` : null,
    };
  }
  launchExpedition(lat, lon, name) {
    const plan = this.colonyPlan(lat, lon);
    if (!plan.ok) return { ok: false, reasons: plan.reasons, plan };
    for (const [r, c] of Object.entries(plan.cost)) this.res[r] -= c;
    const names = ['Nouvelle-Aube', 'Port-Lointain', 'Terre-Promise', 'Rive-Neuve', 'Horizon', 'Première-Marée'];
    const expedition = {
      name: name || names[(this.settlements.length + (this.expeditions || []).length) % names.length],
      lat, lon, continentId: plan.terrain.continentId,
      continentName: plan.continent?.name || null, rareBiome: plan.continent?.rareBiome || null,
      departDay: this.day, arriveDay: this.day + plan.days, days: plan.days, km: plan.km,
      pop: 36,
    };
    this.expeditions = this.expeditions || [];
    this.expeditions.push(expedition);
    this.pushLog(`⛵ Expédition lancée vers ${expedition.continentName || 'un continent lointain'} : ${expedition.pop} colons, ${plan.km.toLocaleString('fr-CA')} km, arrivée prévue dans ${plan.days} jours.`, 'tier');
    if (plan.warning) this.pushLog(plan.warning, 'danger');
    recordEvent(this, {
      family: 'expedition-' + this.day, category: 'gouvernance', kind: 'tier', major: true,
      title: `Les voiles vers ${expedition.continentName || 'l’inconnu'}`,
      text: `Trente-six colons embarquent pour ${expedition.name}, à ${plan.km.toLocaleString('fr-CA')} km de la capitale. La traversée durera environ ${plan.days} jours ; la chronique retiendra leurs noms si la mer les épargne.`,
      actors: [], place: expedition.name,
      context: { pop: this.pop, season: this.season(), tier: this.tier.id },
    });
    return { ok: true, expedition, plan };
  }
  expeditionTick() {
    if (!this.expeditions?.length) return;
    const arrived = this.expeditions.filter(e => this.day >= e.arriveDay);
    if (!arrived.length) return;
    this.expeditions = this.expeditions.filter(e => this.day < e.arriveDay);
    for (const e of arrived) {
      const local = latLonToWorld(e.lat, e.lon);
      this.ensureTerritoryState();
      const settlement = {
        id: 'implantation-' + (this._nextPlaceSeq++),
        type: 'colonie', name: e.name, pop: e.pop, level: 1,
        x: local.x, y: local.y, lat: e.lat, lon: e.lon,
        continentId: e.continentId, continentName: e.continentName, rareBiome: e.rareBiome || null,
        overseas: true, foundedDay: this.day, buildings: [], autoExport: true, mood: 66,
        stock: { nourriture: 320, bois: 130, pierre: 60, pieces: 90, savoir: 0, foi: 0, minerai: 0, metal: 0, produits: 0 },
      };
      this.settlements.push(settlement);
      this.ensurePeopleState(); this.ensureCultureEducation({ ...settlement, kind: 'implantation' });
      for (const btype of ['hutte', 'hutte', 'ferme', 'grenier']) {
        const bspot = this.findSettlementSpot(settlement, btype);
        if (bspot) settlement.buildings.push({ type: btype, x: bspot.x, y: bspot.y,
          variant: settlement.buildings.length % 3, construction: 0, totalDays: 0, bornDay: this.day });
      }
      this.discoverContinent(e.continentId);
      this.pushLog(`⛵ ${e.name} est fondée sur ${e.continentName || 'un autre continent'} ! La planète devient un pays.`, 'tier');
      recordEvent(this, {
        family: 'colonie-' + e.name, category: 'gouvernance', kind: 'tier', major: true,
        title: `Fondation de ${e.name}`,
        text: `Après ${e.days} jours de mer, les colons de ${e.name} plantent leurs tentes sur ${e.continentName || 'une terre nouvelle'}. Le pays compte désormais un foyer sur un autre continent.`,
        actors: [], place: e.name,
        context: { pop: this.pop, season: this.season(), tier: this.tier.id },
      });
    }
  }
  countryPop() {
    const mega = (this.soul?.arc?.megalopolises || []).reduce((sum, m) => sum + (m.pop || 0), 0);
    return this.pop + Math.round((this.settlements || []).reduce((sum, st) => sum + st.pop, 0) + mega);
  }

  // ---------- personnages d'exception : talents, rôles, institutions ----------
  talentScores(a) {
    const rep = this.eventState?.memory?.reputations?.[a.id]?.score || 0;
    const traitBonus = (t, v) => a.trait === t ? v : 0;
    const base = (seed) => {
      const h = Math.sin(a.id * 127.1 + seed * 311.7) * 43758.5453;
      return (h - Math.floor(h)) * 34; // talent inné déterministe par personne
    };
    const inherited = a.inheritedTalents || {};
    return {
      genie: base(1) + a.education * 6.2 + traitBonus('inventif', 14) + (['savant','chercheur','enseignant'].includes(a.job) ? 10 : 0) + (inherited.genie || 0),
      force: base(2) + a.health * 0.42 + traitBonus('audacieux', 12) + (['garde','bucheron','tailleur','ouvrier'].includes(a.job) ? 9 : 0) + (inherited.force || 0),
      politique: base(3) + a.social * 0.3 + a.education * 2.4 + traitBonus('ambitieux', 13) + rep * 2 + (inherited.politique || 0),
      influence: base(4) + a.social * 0.38 + Math.min(18, a.wealth * 0.12) + traitBonus('sociable', 12) + rep * 2.4 + (inherited.influence || 0),
      art: base(5) + a.meaning * 0.3 + traitBonus('inventif', 8) + (a.job === 'artiste' ? 16 : 0) + (inherited.art || 0),
      foi: base(6) + (a.faith ? 20 : 0) + traitBonus('pieux', 15) + (a.job === 'pretre' ? 14 : 0) + (inherited.foi || 0),
      commerce: base(7) + Math.min(24, a.wealth * 0.16) + traitBonus('ambitieux', 8) + (['marchand','artisan'].includes(a.job) ? 12 : 0) + (inherited.commerce || 0),
      medecine: base(8) + a.education * 4.4 + traitBonus('généreux', 9) + (a.job === 'soignant' ? 16 : 0) + (inherited.medecine || 0),
    };
  }
  // Top 50 des habitants d'exception, regroupés par talent dominant.
  topTalents(limit = 50) {
    const adults = this.agents.filter(a => a.age >= 16);
    const scored = adults.map(a => {
      const scores = this.talentScores(a);
      const [talent, score] = Object.entries(scores).sort((x, y) => y[1] - x[1])[0];
      return { agent: a, scores, talent, score: Math.round(score) };
    }).sort((x, y) => y.score - x.score).slice(0, limit);
    return scored;
  }
  assignRole(agentId, role) {
    const a = this.agents.find(x => x.id === agentId);
    const ROLES = { universite: 'Recteur de l’université', laboratoire: 'Directeur du laboratoire',
      theatre: 'Directeur du théâtre', television: 'Voix de la télévision',
      parti: 'Chef de parti', conseil: 'Conseiller de la cité' };
    if (!a || !ROLES[role]) return false;
    if (['universite','laboratoire','theatre','television'].includes(role) && !this.countB(role)) return false;
    for (const other of this.agents) if (other.role === role && other.id !== a.id) other.role = null;
    a.role = role;
    this.roleVacancies = (this.roleVacancies || []).filter(r => r !== role);
    this.pushLog(`${a.name} devient ${ROLES[role].toLowerCase()}.`, 'joie');
    if (role === 'parti') this.foundParty(a);
    return true;
  }
  // Effets réels des rôles nommés, proportionnels au talent (point 12).
  roleEffects() {
    const out = { research: 0, mood: 0, unrest: 0, commerce: 0, favor: 0 };
    for (const a of this.agents) {
      if (!a.role) continue;
      const scores = this.talentScores(a);
      if (a.role === 'universite') out.research += scores.genie * 0.012;
      if (a.role === 'laboratoire') out.research += scores.genie * 0.018;
      if (a.role === 'theatre') out.mood += scores.art * 0.03;
      if (a.role === 'television') { out.mood += scores.influence * 0.02; out.unrest -= scores.influence * 0.02; }
      if (a.role === 'conseil') { out.unrest -= scores.politique * 0.035; out.commerce += scores.commerce * 0.01; }
      if (a.role === 'parti') out.unrest -= scores.politique * 0.015;
    }
    return out;
  }
  foundParty(leader) {
    if (this.pop < 300 || this.parties.some(p => p.leaderId === leader.id)) return false;
    const doctrines = [
      { name: 'Parti du Pain et des Toits', axis: 'social' },
      { name: 'Alliance des Marchands Libres', axis: 'liberal' },
      { name: 'Ordre et Tradition', axis: 'conservateur' },
      { name: 'Les Verts de la Rivière', axis: 'ecolo' },
      { name: 'Front des Savants', axis: 'progressiste' },
    ];
    const d = doctrines[this.parties.length % doctrines.length];
    const party = { name: d.name, axis: d.axis, leaderId: leader.id, leaderName: leader.name,
      support: Math.round(12 + this.rng() * 22), foundedDay: this.day };
    this.parties.push(party);
    recordEvent(this, {
      family: 'parti-' + this.parties.length, category: 'gouvernance', kind: 'decision', major: true,
      title: `Naissance du ${party.name}`,
      text: `${leader.name}, figure ${this.talentScores(leader).politique > 55 ? 'politique née' : 'respectée'} de la cité, fonde le ${party.name}. Ses partisans réclament une autre direction pour les ${this.pop} habitants. La politique moderne commence.`,
      actors: [leader.name], context: { pop: this.pop, season: this.season(), tier: this.tier.id },
    });
    return party;
  }
  institutionTick() {
    // prodiges : l'université et le laboratoire font éclore des génies
    if (this.day % 30 === 0 && (this.countB('universite') || this.countB('laboratoire'))) {
      const candidates = this.topTalents(12).filter(t => t.talent === 'genie' && t.score >= 72
        && !this.prodigies.some(pr => pr.agentId === t.agent.id));
      if (candidates.length && this.rng() < 0.3) {
        const c = candidates[0];
        this.prodigies.push({ agentId: c.agent.id, name: c.agent.name, sinceDay: this.day, discoveries: 0 });
        recordEvent(this, {
          family: 'prodige-' + c.agent.id, category: 'savoir', kind: 'joie', major: true,
          title: `Un prodige : ${c.agent.name}`,
          text: `À ${Math.floor(c.agent.age)} ans, ${c.agent.name} éblouit ${this.countB('laboratoire') ? 'le laboratoire' : 'l’université'}. Ses carnets circulent, ses questions dérangent, ses réponses changent les métiers. La cité tient peut-être son prochain grand nom.`,
          actors: [c.agent.name], context: { pop: this.pop, season: this.season(), tier: this.tier.id },
        });
      }
    }
    // les prodiges accélèrent la recherche et signent des découvertes
    if (this.research) {
      this.researchProgress = (this.researchProgress || 0)
        + this.prodigies.length * 0.35 + this.roleEffects().research;
    }
    if (this.day % 360 === 200 && this.prodigies.length && this.rng() < 0.55) {
      const pr = this.prodigies[Math.floor(this.rng() * this.prodigies.length)];
      pr.discoveries++;
      this.res.savoir += 60 + this.tierIdx * 40;
      recordEvent(this, {
        family: 'decouverte-prodige-' + pr.agentId + '-' + pr.discoveries, category: 'savoir', kind: 'tech', major: true,
        title: `Découverte de ${pr.name}`,
        text: `${pr.name} publie un résultat qui fait le tour des ateliers et des écoles. Le savoir de la cité bondit, et les voisins commencent à envoyer leurs étudiants ici.`,
        actors: [pr.name], context: { pop: this.pop, season: this.season(), tier: this.tier.id },
      });
    }
    // prix Nobel (prix des Étoiles dans cet univers), tous les ~8 ans
    const year = this.year();
    if (this.countB('universite') && this.prodigies.length && year - this._lastAwardYear >= 8 && this.day % 360 === 300) {
      this._lastAwardYear = year;
      const laureate = [...this.prodigies].sort((a, b) => b.discoveries - a.discoveries)[0];
      this.awards.push({ name: laureate.name, year, prize: 'Prix des Étoiles' });
      for (const a of this.agents) a.mood = Math.min(98, a.mood + 3);
      recordEvent(this, {
        family: 'prix-etoiles-' + year, category: 'savoir', kind: 'tier', major: true,
        title: `Prix des Étoiles : ${laureate.name}`,
        text: `Le jury international couronne ${laureate.name} pour l’ensemble de son œuvre. La ${this.tier.name.toLowerCase()} de ${this.pop} habitants rayonne bien au-delà de ses frontières.`,
        actors: [laureate.name], context: { pop: this.pop, season: this.season(), tier: this.tier.id },
      });
    }
    // partis : soutien vivant, élections tous les 5 ans
    if (this.parties.length && this.day % 90 === 0) {
      for (const party of this.parties) {
        const leaderAlive = this.agents.some(a => a.id === party.leaderId);
        let drift = this.rand(-2.4, 2.4) + (leaderAlive ? 0.4 : -3);
        if (party.axis === 'social') drift += this.inequality * 3 - this.laws.aideSociale / 40;
        if (party.axis === 'liberal') drift += (18 - this.laws.taxes) / 12;
        if (party.axis === 'ecolo') drift += this.pollution * 1.6 - this.laws.environnement / 45;
        if (party.axis === 'conservateur') drift += this.unrest / 35
          + this.religionEffects('capital').total * 1.6
          + (this.cultureOf('capital')?.values.tradition || 0.5);
        if (party.axis === 'progressiste') drift += this.countB('universite') * 0.5
          + this.literacyOf('capital') * 1.8;
        party.support = Math.max(1, Math.min(72, party.support + drift));
      }
      const totalSupport = this.parties.reduce((sum, p) => sum + p.support, 0);
      if (totalSupport > 100) for (const p of this.parties) p.support *= 100 / totalSupport;
      // Succession : un chef mort est remplacé par un notable du même camp.
      for (const party of this.parties) {
        if (!this.agents.some(a => a.id === party.leaderId)) {
          const deadLeader = this.personRecord(party.leaderId);
          const childHeir = (deadLeader?.childrenIds || [])
            .map(id => this.agents.find(a => a.id === id))
            .filter(a => a && a.age >= 18)
            .sort((a, b) => this.talentScores(b).politique - this.talentScores(a).politique)[0];
          const heir = childHeir ? { agent: childHeir }
            : this.topTalents(20).find(t => t.talent === 'politique' || t.talent === 'influence');
          if (heir) {
            party.leaderId = heir.agent.id; party.leaderName = heir.agent.name;
            heir.agent.role = 'parti';
            this.pushLog(`${heir.agent.name} prend la tête du ${party.name}.`, 'info');
          }
        }
      }
    }
    if (this.parties.length >= 2 && year - this._lastElectionYear >= 5 && this.day % 360 === 120) {
      this._lastElectionYear = year;
      const winner = [...this.parties].sort((a, b) => b.support - a.support)[0];
      // Le programme élu pousse réellement les lois (point 12), en douceur.
      const push = (id, delta, min, max) => {
        this.laws[id] = Math.max(min, Math.min(max, this.laws[id] + delta));
      };
      if (winner.axis === 'social') { push('aideSociale', 6, 0, 80); push('taxes', 1, 0, 45); }
      if (winner.axis === 'liberal') { push('taxes', -3, 0, 45); push('immigration', 6, 0, 100); }
      if (winner.axis === 'ecolo') { push('environnement', 10, 0, 100); push('heuresTravail', -0.5, 5, 12); }
      if (winner.axis === 'conservateur') { push('immigration', -8, 0, 100); push('taxes', 1, 0, 45); }
      if (winner.axis === 'progressiste') { this.laws.ecoleObligatoire = true; push('aideSociale', 3, 0, 80); }
      recordEvent(this, {
        family: 'election-' + year, category: 'gouvernance', kind: 'decision', major: true,
        title: `Élections de l’an ${year} : le ${winner.name} en tête`,
        text: `Avec ${Math.round(winner.support)} % des voix, le ${winner.name} de ${winner.leaderName} domine le scrutin. Ses électeurs attendent des actes ; ses adversaires préparent déjà la revanche.`,
        actors: [winner.leaderName], context: { pop: this.pop, season: this.season(), tier: this.tier.id },
      });
    }
    // succession : les rôles des disparus se libèrent
    if (this.day % 90 === 0) {
      const alive = new Set(this.agents.map(a => a.id));
      this.prodigies = this.prodigies.filter(pr => alive.has(pr.agentId));
    }
  }

  // ---------- sérialisation ----------

  // ---------- Phase 4 : politique mondiale ----------
  ensurePoliticsState() {
    this.ensureTerritoryState();
    if (!this.politics || typeof this.politics !== 'object') this.politics = {};
    const P = this.politics;
    if (P._ready && Array.isArray(P.treaties) && P.cycle && P.assembly) return P;
    P.reputation = typeof P.reputation === 'number' ? Math.max(0, Math.min(100, P.reputation)) : 50;
    P.treaties = Array.isArray(P.treaties) ? P.treaties : [];
    P.proposals = Array.isArray(P.proposals) ? P.proposals : [];
    P.history = Array.isArray(P.history) ? P.history : [];
    P.seq = P.seq || 1;
    P.rollSeq = P.rollSeq || 0;
    P.lastProposalDay = P.lastProposalDay ?? -9999;
    P.lastReformDay = P.lastReformDay ?? -9999;
    P.assembly = P.assembly && typeof P.assembly === 'object' ? P.assembly : {};
    P.assembly.name = P.assembly.name || assemblyName(this.worldSeed ?? this.seed ?? 0);
    P.assembly.foundedDay = P.assembly.foundedDay ?? null;
    P.assembly.resolutions = Array.isArray(P.assembly.resolutions) ? P.assembly.resolutions : [];
    P.assembly.active = Array.isArray(P.assembly.active) ? P.assembly.active : [];
    P.assembly.campaigns = P.assembly.campaigns && typeof P.assembly.campaigns === 'object'
      ? P.assembly.campaigns : {};
    P.assembly.sanctions = P.assembly.sanctions && typeof P.assembly.sanctions === 'object'
      ? P.assembly.sanctions : { level: 0, untilDay: 0, reason: null, defied: false };
    P.cycle = P.cycle && typeof P.cycle === 'object' ? P.cycle : {};
    P.cycle.phase = CYCLE_PHASES[P.cycle.phase] ? P.cycle.phase : 'essor';
    P.cycle.sinceDay = P.cycle.sinceDay ?? this.day;
    P.cycle.score = typeof P.cycle.score === 'number' ? P.cycle.score : 50;
    P.cycle.corruption = typeof P.cycle.corruption === 'number' ? P.cycle.corruption : 0.08;
    P.cycle.history = Array.isArray(P.cycle.history) ? P.cycle.history : [];
    P.cycle.lastDecisionDay = P.cycle.lastDecisionDay ?? -9999;
    // Migration douce : anciens accords commerciaux et alliances
    // deviennent de vrais traités datés, sans rien retirer au joueur.
    for (const n of this.neighbors || []) {
      if (n.annexed) continue;
      const clauses = [];
      if (n.tradeDeal) clauses.push('commerce');
      if (n.allied) clauses.push('protection', 'nonAgression');
      if (clauses.length && !P.treaties.some(t => t.neighborId === n.id && t.status === 'actif')) {
        P.treaties.push({
          id: 'traite-' + (P.seq++), neighborId: n.id, neighborName: n.name,
          name: treatyName(this.worldSeed ?? this.seed ?? 0, n.name, clauses, P.seq),
          clauses, signedDay: this.day, expiresDay: this.day + 3600,
          durationYears: 10, status: 'actif', origin: 'heritage', reputationAtSigning: P.reputation,
        });
      }
    }
    for (const w of this.wars || []) this.ensureWarShape(w);
    P._ready = true;
    if (this.day % 30 === 0) this.updateCycle(false);
    return P;
  }
  politicsRoll() {
    const P = this.ensurePoliticsState();
    P.rollSeq = (P.rollSeq || 0) + 1;
    return makeRng(hashSeed(`${this.worldSeed ?? this.seed ?? 0}:politique:${this.day}:${P.rollSeq}`))();
  }
  neighborRef(ref) {
    this.ensureTerritoryState();
    if (typeof ref === 'number') return this.neighbors?.[ref] || null;
    return (this.neighbors || []).find(n => n.id === ref || n.name === ref) || null;
  }
  activeTreaties(neighborId = null) {
    return this.ensurePoliticsState().treaties.filter(t => t.status === 'actif'
      && t.expiresDay > this.day && (!neighborId || t.neighborId === neighborId));
  }
  hasTreatyClause(neighborId, clause) {
    if (!neighborId) return false;
    return this.activeTreaties(neighborId).some(t => t.clauses.includes(clause));
  }
  treatyRelationDrift(n) {
    if (!n?.id) return 0;
    let drift = 0;
    for (const t of this.activeTreaties(n.id)) {
      if (t.clauses.includes('respect')) drift += 0.9;
      if (t.clauses.includes('mariage')) drift += 0.8;
      if (t.clauses.includes('protection')) drift += 0.6;
      if (t.clauses.includes('tribut') && t.tributDirection === 'recoit') drift -= 0.7;
    }
    return drift;
  }
  syncNeighborTreatyFlags(n) {
    if (!n) return;
    const clauses = new Set(this.activeTreaties(n.id).flatMap(t => t.clauses));
    n.tradeDeal = clauses.has('commerce');
    n.allied = clauses.has('protection');
  }
  politicsEffects() {
    const P = this.ensurePoliticsState();
    const phase = P.cycle.phase;
    const out = { trade: 1, savoir: 1, mood: 0, unrest: 0, recruit: 0, health: 1, species: 1, culture: 1 };
    if (phase === 'ageOr') { out.trade *= 1.08; out.savoir *= 1.08; out.mood += 3; out.unrest -= 3; out.recruit += 0.18; }
    else if (phase === 'essor' || phase === 'renouveau') { out.trade *= 1.04; out.savoir *= 1.04; out.mood += 1.2; out.recruit += 0.1; }
    else if (phase === 'maturite') { out.trade *= 1.01; out.savoir *= 1.02; }
    else if (phase === 'decadence') { out.trade *= 0.94; out.savoir *= 0.96; out.mood -= 2.5; out.unrest += 5; out.recruit -= 0.12; }
    else if (phase === 'effondrement') { out.trade *= 0.88; out.savoir *= 0.92; out.mood -= 5; out.unrest += 9; out.recruit -= 0.25; }
    for (const r of P.assembly.active) {
      if (r.untilDay <= this.day) continue;
      if (r.id === 'commerce') out.trade *= 1.09;
      if (r.id === 'sante') out.health *= 0.72;
      if (r.id === 'especes') out.species *= 0.62;
      if (r.id === 'cultures') { out.culture *= 0.68; out.mood += 1; }
      if (r.id === 'sanctions') out.trade *= 1.02;
    }
    const sanctions = P.assembly.sanctions;
    if (sanctions.level > 0 && sanctions.untilDay > this.day) {
      out.trade *= Math.max(0.55, 1 - sanctions.level * 0.16);
      out.mood -= sanctions.level * 0.8;
      out.unrest += sanctions.level * 1.5;
    }
    return out;
  }
  treatyPlan(ref, clauses = ['commerce'], durationYears = 10, opts = {}) {
    const P = this.ensurePoliticsState();
    const n = this.neighborRef(ref);
    const chosen = [...new Set((clauses || []).filter(c => TREATY_CLAUSES[c]))];
    const years = Math.max(1, Math.min(30, Math.round(durationYears || 10)));
    const reasons = [];
    if (!n) reasons.push('Peuple voisin inconnu.');
    if (!chosen.length) reasons.push('Choisis au moins une clause.');
    if (n?.annexed) reasons.push(`${n.name} fait déjà partie de ton pays.`);
    if (n && this.overseasBlock(n)) reasons.push(this.overseasBlock(n));
    if (n && (this.wars || []).some(w => w.neighborId === n.id || w.neighbor === n.name))
      reasons.push(`Une campagne est en cours contre ${n.name} : négocie d’abord une paix.`);
    const duplicate = n ? chosen.filter(c => this.hasTreatyClause(n.id, c)) : [];
    if (duplicate.length)
      reasons.push(`Clause déjà active : ${duplicate.map(c => TREATY_CLAUSES[c].name.toLowerCase()).join(', ')}.`);
    if (chosen.includes('commerce')) {
      if (!this.has('monnaie')) reasons.push('Technologie Monnaie requise pour le commerce libre.');
      if (n && n.relation < -10) reasons.push(`Relations trop froides pour commercer (${Math.round(n.relation)}).`);
    }
    if (chosen.includes('passage') && n && n.relation < 0 && !chosen.includes('commerce'))
      reasons.push('Passage refusé sans confiance minimale ou clause commerciale.');
    if (chosen.includes('protection')) {
      if (this.tierIdx < 2) reasons.push('Échelle Bourg requise pour une protection mutuelle.');
      if (n && n.relation < 20) reasons.push('Relations ≥ 20 requises pour une protection mutuelle.');
    }
    if (chosen.includes('mariage')) {
      if (this.tierIdx < 2) reasons.push('Échelle Bourg requise pour un mariage dynastique.');
      if (n && n.relation < 30) reasons.push('Relations ≥ 30 requises pour unir les lignées.');
    }
    if (chosen.includes('tribut') && n && n.relation < -20)
      reasons.push('Un tribut ne se négocie pas avec un peuple hostile.');
    const culture = n ? this.cultureOf(n.id) : null;
    const religionShare = n ? Math.max(0, ...Object.values(
      this.ensurePeopleState().religions.map(r => r.adherents[n.id] || 0)), 0) : 0;
    const pace = rivalPace(this.year(), this.difficulty);
    let score = n ? 42 + n.relation * 0.42 + (P.reputation - 50) * 0.28 : 0;
    const details = chosen.map(id => {
      const def = TREATY_CLAUSES[id];
      let affinity = def.temperaments[n?.temperament] || 0;
      if (culture) {
        for (const [key, weight] of Object.entries(def.culture || {}))
          affinity += ((culture.values[key] ?? 0.5) - 0.5) * weight;
        if (id === 'respect' && culture.traits.includes('independance')) affinity += 7;
        if (id === 'mariage' && culture.traits.includes('ancetres')) affinity += 8;
        if (id === 'commerce' && culture.traits.includes('artisanat')) affinity += 8;
      }
      if (id === 'respect') affinity += religionShare * 10
        + (this.ensurePeopleState().religionPolicy === 'tolerance' ? 6
          : this.ensurePeopleState().religionPolicy === 'etat' ? -7 : 2);
      if ((id === 'protection' || id === 'commerce') && pace < 0.6) affinity += 5;
      score += affinity - def.burden * 4.2;
      return { id, ...def, affinity: Math.round(affinity) };
    });
    score -= Math.max(0, years - 10) * 0.55;
    if (chosen.length > 3) score -= (chosen.length - 3) * 3;
    const tributDirection = n && this.countryPop() >= n.pop * 0.72 ? 'recoit' : 'paie';
    const tributAmount = chosen.includes('tribut') && n
      ? Math.max(12, Math.round(Math.min(this.countryPop(), n.pop) * 0.035 + years * 2)) : 0;
    if (chosen.includes('tribut')) score += tributDirection === 'paie' ? 12 : -8;
    const cost = { pieces: Math.round(25 + chosen.length * 18 + years * 3 + this.tierIdx * 15),
      nourriture: Math.round(20 + chosen.length * 10) };
    const missing = Object.entries(cost).filter(([r, c]) => this.res[r] < c)
      .map(([r, c]) => `${c - Math.floor(this.res[r])} ${r}`);
    if (missing.length && !opts.free) reasons.push('Il manque : ' + missing.join(', ') + '.');
    score = Math.max(0, Math.min(100, Math.round(score)));
    return {
      ok: reasons.length === 0, reasons, neighbor: n, clauses: chosen, details,
      durationYears: years, score, acceptance: score,
      verdict: score >= 55 ? 'acceptation probable' : score >= 42 ? 'contre-proposition probable' : 'refus probable',
      cost, tributDirection, tributAmount,
      culture, religionShare,
      effects: details.map(d => `${d.icon} ${d.name} : ${d.gain}`),
    };
  }
  signTreaty(ref, clauses = ['commerce'], durationYears = 10, opts = {}) {
    const plan = this.treatyPlan(ref, clauses, durationYears, opts);
    if (!plan.ok) return { ok: false, reasons: plan.reasons, plan };
    const P = this.ensurePoliticsState();
    const n = plan.neighbor;
    if (!opts.force && plan.score < 42) {
      n.relation = Math.max(-100, n.relation - 2);
      this.pushLog(`📜 ${n.name} refuse le traité proposé (${plan.clauses.map(c => TREATY_CLAUSES[c].name.toLowerCase()).join(', ')}) : confiance insuffisante.`, 'alerte');
      return { ok: false, refused: true, reasons: [`${n.name} refuse : score d’acceptation ${plan.score}/100.`], plan };
    }
    if (!opts.force && plan.score < 55 && !opts.acceptCounter) {
      const lighter = plan.clauses.filter(c => TREATY_CLAUSES[c].burden <= 1.6);
      const counterClauses = lighter.length ? lighter : [plan.clauses[0]];
      const proposal = {
        id: 'proposition-' + (P.seq++), neighborId: n.id, neighborName: n.name,
        clauses: counterClauses, durationYears: Math.min(plan.durationYears, 8),
        createdDay: this.day, expiresDay: this.day + 540, origin: 'contre-proposition',
        text: `${n.name} veut signer, mais sans ${plan.clauses.filter(c => !counterClauses.includes(c)).map(c => TREATY_CLAUSES[c].name.toLowerCase()).join(', ') || 'engagement plus long'}.`,
      };
      P.proposals = P.proposals.filter(p => !(p.neighborId === n.id && p.origin === 'contre-proposition'));
      P.proposals.push(proposal);
      this.pushLog(`📜 Contre-proposition de ${n.name} : ${proposal.text} À décider dans Monde → Politique mondiale.`, 'info');
      return { ok: false, counterProposal: proposal, reasons: [proposal.text], plan };
    }
    if (!opts.free) for (const [r, c] of Object.entries(plan.cost)) this.res[r] -= c;
    const treaty = {
      id: 'traite-' + (P.seq++), neighborId: n.id, neighborName: n.name,
      name: treatyName(this.worldSeed ?? this.seed ?? 0, n.name, plan.clauses, P.seq),
      clauses: plan.clauses, signedDay: this.day,
      expiresDay: this.day + plan.durationYears * 360,
      durationYears: plan.durationYears, status: 'actif',
      origin: opts.origin || 'joueur', reputationAtSigning: P.reputation,
      tributDirection: plan.tributDirection, tributAmount: plan.tributAmount,
      score: plan.score,
    };
    P.treaties.push(treaty);
    P.history.unshift({ day: this.day, kind: 'traite', text: treaty.name });
    P.reputation = Math.min(100, P.reputation + 1.5 + plan.clauses.length * 0.4);
    n.relation = Math.min(100, n.relation + 5 + plan.clauses.length * 1.5);
    this.syncNeighborTreatyFlags(n);
    if (plan.clauses.includes('mariage')) this.celebrateDynasticMarriage(n, treaty);
    this.pushLog(`📜 ${treaty.name} signé pour ${plan.durationYears} ans : ${plan.clauses.map(c => TREATY_CLAUSES[c].name.toLowerCase()).join(', ')}.`, 'joie');
    recordEvent(this, {
      family: 'traite-' + treaty.id, category: 'gouvernance', kind: 'decision', major: plan.clauses.length >= 3,
      title: treaty.name,
      text: `Les sceaux sont posés devant les lignées et les marchands. ${n.name} et ton peuple s’engagent pour ${plan.durationYears} ans : ${plan.clauses.map(c => TREATY_CLAUSES[c].name.toLowerCase()).join(', ')}. La parole donnée devient une frontière invisible.`,
      actors: [], place: n.name,
      context: { pop: this.countryPop(), season: this.season(), tier: this.tier.id },
    });
    return { ok: true, treaty, plan };
  }
  celebrateDynasticMarriage(n, treaty) {
    const culture = this.cultureOf(n.id);
    const foreignLineage = n.name.replace(/^(Port|Haute|Belle)-?/, '') || n.name;
    this.ensureLineage(foreignLineage);
    const local = [...this.agents].filter(a => a.age >= 18 && a.age <= 45 && !a.partner)
      .sort((a, b) => (b.role ? 1 : 0) - (a.role ? 1 : 0) || b.wealth - a.wealth)[0];
    let spouse = null;
    if (local && this.agents.length < MAX_AGENTS) {
      spouse = this.spawn(24 + Math.floor(this.politicsRoll() * 10),
        local.sex === 'f' ? 'm' : 'f', foreignLineage, { lineage: foreignLineage });
      spouse.faith = this.mainReligion()?.name || spouse.faith;
      local.partner = spouse.id; spouse.partner = local.id;
      this.registerMarriage(local, spouse);
      treaty.marriage = { localId: local.id, localName: local.name, spouseId: spouse.id,
        spouseName: spouse.name, lineage: local.lineage, foreignLineage };
      this.pushLog(`💍 Mariage dynastique : ${local.name} (${local.lineage}) épouse ${spouse.name} de ${n.name}. Les lignées se reconnaissent.`, 'joie');
    } else {
      const top = this.lineageSummaries(1)[0];
      if (top) this.linkLineages(top.name, foreignLineage, 'alliance', 18);
      treaty.marriage = { lineage: top?.name || null, foreignLineage, ceremonial: true };
    }
    const lineage = this.ensureLineage(foreignLineage);
    lineage.prestige = Math.min(100, lineage.prestige + 8);
    if (culture) culture.tension = Math.max(0, (culture.tension || 0) - 0.08);
    return spouse;
  }
  breakTreaty(treatyId, opts = {}) {
    const P = this.ensurePoliticsState();
    const treaty = P.treaties.find(t => t.id === treatyId && t.status === 'actif');
    if (!treaty) return { ok: false, reasons: ['Traité actif introuvable.'] };
    const n = this.neighborRef(treaty.neighborId);
    const remainingYears = Math.max(0, (treaty.expiresDay - this.day) / 360);
    const severity = Math.min(24, 5 + treaty.clauses.length * 3 + remainingYears * 0.8
      + (treaty.clauses.includes('protection') ? 5 : 0)
      + (treaty.clauses.includes('mariage') ? 4 : 0));
    treaty.status = 'rompu'; treaty.brokenDay = this.day;
    P.reputation = Math.max(0, P.reputation - severity);
    if (n) {
      n.relation = Math.max(-100, n.relation - severity * 1.5);
      this.syncNeighborTreatyFlags(n);
    }
    P.history.unshift({ day: this.day, kind: 'rupture', text: treaty.name, severity });
    this.pushLog(`📜 Rupture du ${treaty.name} : réputation −${Math.round(severity)}, ${n?.name || treaty.neighborName} s’en souviendra.`, 'danger');
    recordEvent(this, {
      family: 'rupture-' + treaty.id, category: 'gouvernance', kind: 'decision', major: true,
      title: `Rupture du ${treaty.name}`,
      text: `Les sceaux sont brisés avant le terme. Les marchands rangent leurs balances, les lignées murmurent, et les autres peuples prennent note : ta parole vaut désormais ${Math.round(P.reputation)}/100.`,
      actors: [], place: treaty.neighborName,
      context: { pop: this.countryPop(), season: this.season(), tier: this.tier.id },
    });
    if (this.hasResolution('sanctions') && !opts.quiet)
      this.imposeSanctions(1, `rupture du ${treaty.name}`, 3);
    return { ok: true, treaty, severity };
  }
  acceptProposal(proposalId) {
    const P = this.ensurePoliticsState();
    const proposal = P.proposals.find(p => p.id === proposalId);
    if (!proposal) return { ok: false, reasons: ['Proposition introuvable.'] };
    if (proposal.expiresDay <= this.day) {
      P.proposals = P.proposals.filter(p => p !== proposal);
      return { ok: false, reasons: ['Proposition expirée.'] };
    }
    const res = this.signTreaty(proposal.neighborId, proposal.clauses,
      proposal.durationYears, { force: true, origin: proposal.origin });
    if (res.ok) P.proposals = P.proposals.filter(p => p !== proposal);
    return res;
  }
  refuseProposal(proposalId) {
    const P = this.ensurePoliticsState();
    const proposal = P.proposals.find(p => p.id === proposalId);
    if (!proposal) return false;
    P.proposals = P.proposals.filter(p => p !== proposal);
    const n = this.neighborRef(proposal.neighborId);
    if (n) n.relation = Math.max(-100, n.relation - 3);
    this.pushLog(`📜 Proposition de ${proposal.neighborName} refusée poliment.`, 'info');
    return true;
  }
  generateRivalProposal(forceNeighborId = null) {
    const P = this.ensurePoliticsState();
    const candidates = (this.neighbors || []).filter(n => !n.annexed && !this.overseasBlock(n)
      && n.relation > -15 && (!forceNeighborId || n.id === forceNeighborId)
      && !P.proposals.some(p => p.neighborId === n.id));
    if (!candidates.length) return null;
    const n = candidates[Math.floor(this.politicsRoll() * candidates.length)];
    const culture = this.cultureOf(n.id);
    const wanted = [];
    if (n.temperament === 'marchand' || culture?.values.artisanat > 0.62) wanted.push('commerce', 'passage');
    if (n.temperament === 'pacifique') wanted.push('nonAgression', 'respect');
    if (n.temperament === 'fier' && n.relation > 35) wanted.push('mariage', 'respect');
    if (n.temperament === 'méfiant' || n.temperament === 'mefiant') wanted.push('nonAgression', 'protection');
    if (!wanted.length) wanted.push(n.relation > 25 ? 'protection' : 'commerce');
    const clauses = [...new Set(wanted)].filter(c => !this.hasTreatyClause(n.id, c)
      && this.treatyPlan(n.id, [c], 8, { free: true }).reasons.length === 0).slice(0, 3);
    if (!clauses.length) return null;
    const proposal = {
      id: 'proposition-' + (P.seq++), neighborId: n.id, neighborName: n.name,
      clauses, durationYears: 6 + Math.floor(this.politicsRoll() * 7),
      createdDay: this.day, expiresDay: this.day + 720, origin: 'rival',
      text: `${n.name} (${n.temperament}, langue ${culture?.language || 'inconnue'}) propose ${clauses.map(c => TREATY_CLAUSES[c].name.toLowerCase()).join(', ')}.`,
    };
    P.proposals.push(proposal);
    P.lastProposalDay = this.day;
    this.pushLog(`📜 ${proposal.text} À décider dans Monde → Politique mondiale.`, 'info');
    return proposal;
  }
  // ---------- Campagnes au sol ----------
  ensureWarShape(w) {
    if (!w || typeof w !== 'object') return w;
    const n = this.neighborRef(w.neighborId || w.neighbor);
    if (n) { w.neighborId = n.id; w.neighbor = n.name; }
    w.id = w.id || 'guerre-' + (this.politics?._ready ? this.politics.seq++ : (w.startDay || this.day));
    w.startDay = w.startDay ?? this.day;
    w.progress = w.progress || 0;
    w.phase = w.phase || 'marche';
    w.originId = w.originId || 'capital';
    w.originName = w.originName || this.placeById(w.originId)?.name || 'Capitale';
    w.targetId = w.targetId || w.neighborId;
    w.troops = w.troops || Math.max(20, Math.round(this.countryPop() * 0.08));
    w.enemyTroops = w.enemyTroops || Math.max(20, Math.round((n?.pop || 200) * 0.16));
    w.supply = typeof w.supply === 'number' ? w.supply : 1;
    w.morale = typeof w.morale === 'number' ? w.morale : 0.72;
    w.siegeProgress = w.siegeProgress || 0;
    w.losses = w.losses || 0;
    w.enemyLosses = w.enemyLosses || 0;
    if (!Array.isArray(w.path) || w.path.length < 2) {
      const from = this.placeById(w.originId) || CAPITAL_CENTER;
      const to = n || CAPITAL_CENTER;
      w.path = this.greatCirclePath(from, to, 41)
        .filter((_, i, arr) => i % 2 === 0 || i === arr.length - 1);
    }
    w.km = w.km || Math.max(20, distanceKm(this.placeById(w.originId) || CAPITAL_CENTER, n || CAPITAL_CENTER));
    w.travelDays = w.travelDays || Math.max(4, Math.ceil(w.km / 42));
    w.arriveDay = w.arriveDay || w.startDay + w.travelDays;
    w.commanderName = w.commanderName || 'Commandant sans nom';
    w.armyName = w.armyName || armyName(this.worldSeed ?? this.seed ?? 0, w.originName, w.neighbor, w.startDay);
    return w;
  }
  armyPosition(w) {
    this.ensureWarShape(w);
    let f = 0;
    if (w.phase === 'marche') f = Math.max(0, Math.min(1, (this.day - w.startDay) / Math.max(1, w.travelDays)));
    else if (['siege', 'bataille', 'occupation'].includes(w.phase)) f = 1;
    else if (w.phase === 'retraite') f = Math.max(0, 1 - (this.day - (w.retreatDay || this.day)) / Math.max(1, w.travelDays));
    const path = w.path?.length ? w.path : [CAPITAL_CENTER, CAPITAL_CENTER];
    const at = path[Math.round(f * (path.length - 1))];
    return { ...at, progress: f };
  }
  warPlan(idx, originId = 'capital') {
    const n = this.neighborRef(idx);
    const origin = this.placeById(originId) || this.capitalPlace();
    const reasons = [], warnings = [];
    if (!n) reasons.push('Voisin inconnu.');
    if (n?.annexed) reasons.push(`${n.name} fait déjà partie de ton pays.`);
    if (n?.allied || (n && this.hasTreatyClause(n.id, 'protection')))
      reasons.push(`${n.name} est sous protection mutuelle : romps d’abord le traité, au prix de ta réputation.`);
    if (n && this.hasTreatyClause(n.id, 'nonAgression'))
      reasons.push(`Traité de non-agression actif avec ${n.name} : romps-le d’abord, au prix de ta réputation.`);
    if (this.tierIdx < 3) reasons.push('Il faut l’échelle Ville pour lever une armée.');
    if (n && this.overseasBlock(n)) reasons.push(this.overseasBlock(n));
    if ((this.wars || []).length) reasons.push('Une campagne est déjà en cours.');
    if (this.res.nourriture < this.pop * 2)
      reasons.push('Réserves de nourriture insuffisantes pour une campagne (warning : famine probable).');
    const km = n ? Math.max(20, distanceKm(origin, n)) : 0;
    const infra = n ? this.bestInfrastructure(origin.id, n.id) : null;
    const path = n ? this.greatCirclePath(origin, n, 41) : [];
    const water = path.length
      ? path.filter(p => terrainAtLatLon(this.planet(), p.lat, p.lon).type === 'eau').length / path.length : 0;
    const mode = infra?.type === 'rail' ? 'rail' : water > 0.24 || n?.overseas ? 'navire'
      : infra?.type === 'route' ? 'route' : 'marche';
    const speed = mode === 'rail' ? 260 : mode === 'navire' ? 120 : mode === 'route' ? 72 : 42;
    const travelDays = Math.max(4, Math.ceil(km / speed));
    const troops = Math.max(25, Math.round(Math.min(this.countryPop() * 0.16,
      this.militaryPower() * 0.5 + this.countB('garde') * 35)));
    const enemyTroops = n ? Math.max(20, Math.round(n.pop * (0.13 + (n.techEra || 0) * 0.018)
      * (n.temperament === 'fier' ? 1.18 : n.temperament === 'pacifique' ? 0.82 : 1))) : 0;
    const cost = { nourriture: Math.round(troops * 1.8 + travelDays * 2),
      pieces: Math.round(80 + troops * 0.45 + km / 55) };
    const missing = Object.entries(cost).filter(([r, c]) => this.res[r] < c)
      .map(([r, c]) => `${c - Math.floor(this.res[r])} ${r}`);
    if (missing.length) reasons.push('Il manque : ' + missing.join(', ') + '.');
    if (n && enemyTroops > troops * 1.15) warnings.push(`⚠️ ${n.name} peut lever environ ${enemyTroops} combattants contre tes ${troops} : campagne risquée.`);
    if (this.hasResolution('sanctions')) warnings.push('🚫 La résolution de sanctions est active : une annexion peut déclencher un embargo.');
    if (this.season() === 'Hiver') warnings.push('❄️ Campagne d’hiver : ravitaillement lent, moral fragile.');
    return { ok: reasons.length === 0, reasons, warnings, neighbor: n, origin, km,
      infra, mode, travelDays, troops, enemyTroops, cost, path, water };
  }
  declareWar(idx, opts = {}) {
    const plan = this.warPlan(idx, opts.originId || 'capital');
    if (!plan.ok) return { ok: false, reason: plan.reasons[0], reasons: plan.reasons, plan };
    const n = plan.neighbor;
    for (const [r, c] of Object.entries(plan.cost)) this.res[r] -= c;
    // Rompre les clauses incompatibles sans les clauses de paix.
    for (const t of this.activeTreaties(n.id)) {
      if (t.clauses.some(c => ['commerce', 'passage', 'tribut', 'mariage'].includes(c))) {
        t.status = 'suspendu-guerre';
      }
    }
    n.relation = -80; this.syncNeighborTreatyFlags(n);
    const commander = [...this.agents].filter(a => a.age >= 18 && a.age <= 62)
      .sort((a, b) => ((b.talentScores?.force || 0) + (b.talentScores?.politique || 0))
        - ((a.talentScores?.force || 0) + (a.talentScores?.politique || 0)))[0];
    const war = this.ensureWarShape({
      id: 'guerre-' + (this.ensurePoliticsState().seq++),
      neighbor: n.name, neighborId: n.id, targetId: n.id,
      originId: plan.origin.id, originName: plan.origin.name,
      startDay: this.day, progress: 0, phase: 'marche', mode: plan.mode,
      km: plan.km, travelDays: plan.travelDays, arriveDay: this.day + plan.travelDays,
      path: plan.path.filter((_, i) => i % 2 === 0 || i === plan.path.length - 1),
      troops: plan.troops, enemyTroops: plan.enemyTroops,
      power: this.militaryPower(), enemyPower: Math.round(n.pop * 0.14 * (1 + (n.techEra || 0) * 0.16) + 40),
      supply: 1, morale: 0.74, siegeProgress: 0, losses: 0, enemyLosses: 0,
      commanderId: commander?.id || null, commanderName: commander?.name || 'Commandant sans nom',
      commanderLineage: commander?.lineage || null,
      armyName: armyName(this.worldSeed ?? this.seed ?? 0, plan.origin.name, n.name, this.day),
      infraId: plan.infra?.id || null, warned: false, warned2: false,
    });
    this.wars = this.wars || [];
    this.wars.push(war);
    const P = this.ensurePoliticsState();
    P.reputation = Math.max(0, P.reputation - 3);
    this.pushLog(`⚔️ ${war.armyName} quitte ${plan.origin.name} vers ${n.name} : ${war.troops} combattants, ${plan.km.toLocaleString('fr-CA')} km, arrivée dans ${plan.travelDays} jours. Une défaite coûtera un territoire, pas la partie.`, 'danger');
    for (const warning of plan.warnings) this.pushLog(warning, 'alerte');
    recordEvent(this, {
      family: 'guerre-' + war.id, category: 'gouvernance', kind: 'danger', major: true,
      title: `Campagne contre ${n.name}`,
      text: `${war.commanderName} mène ${war.armyName} hors de ${plan.origin.name}. Les convois de vivres suivent les routes ; à la capitale, on compte les jours avant les premières nouvelles.`,
      actors: [war.commanderName], place: n.name,
      context: { pop: this.countryPop(), season: this.season(), tier: this.tier.id },
    });
    return { ok: true, war, plan };
  }
  warBlockReason(idx) {
    const plan = this.warPlan(idx);
    return plan.ok ? null : plan.reasons[0];
  }
  negotiatePeace(opts = {}) {
    const w = (this.wars || [])[0];
    if (!w) return { ok: false, reasons: ['Aucune campagne en cours.'] };
    this.ensureWarShape(w);
    const n = this.neighborRef(w.neighborId);
    const clauses = opts.clauses || ['nonAgression', 'respect'];
    const tribute = opts.tribute ?? Math.max(0, Math.round((1.2 - w.progress) * 90 + w.losses * 0.4));
    const cost = { pieces: tribute, nourriture: Math.round(w.troops * 0.35) };
    const missing = Object.entries(cost).filter(([r, c]) => this.res[r] < c)
      .map(([r, c]) => `${c - Math.floor(this.res[r])} ${r}`);
    if (missing.length) return { ok: false, reasons: ['Il manque : ' + missing.join(', ') + '.'], cost };
    const acceptance = 48 + w.progress * 9 + (this.ensurePoliticsState().reputation - 50) * 0.25
      + tribute / 12 + (w.phase === 'siege' ? w.siegeProgress * 18 : 0);
    if (!opts.force && acceptance < 42)
      return { ok: false, refused: true, acceptance: Math.round(acceptance),
        reasons: [`${n.name} refuse cette paix : avantage insuffisant ou indemnité trop faible.`], cost };
    for (const [r, c] of Object.entries(cost)) this.res[r] -= c;
    this.wars = this.wars.filter(x => x !== w);
    if (n) n.relation = Math.max(-45, Math.min(35, n.relation + 28));
    const treatyRes = this.signTreaty(w.neighborId, clauses, opts.durationYears || 12,
      { force: true, free: true, origin: 'paix' });
    const P = this.ensurePoliticsState();
    P.reputation = Math.min(100, P.reputation + 3);
    P.history.unshift({ day: this.day, kind: 'paix', text: `Paix avec ${w.neighbor}`, losses: w.losses });
    this.pushLog(`🕊️ Paix négociée avec ${w.neighbor} après ${Math.round((this.day - w.startDay) / 30)} mois : indemnité ${tribute} pièces, traité de ${clauses.map(c => TREATY_CLAUSES[c].name.toLowerCase()).join(', ')}.`, 'joie');
    recordEvent(this, {
      family: 'paix-' + w.id, category: 'gouvernance', kind: 'decision', major: true,
      title: `Paix avec ${w.neighbor}`,
      text: `Les tambours se taisent. ${w.commanderName} ramène les survivants, les lignées comptent leurs morts, et les sceaux remplacent les lances pour douze ans.`,
      actors: [w.commanderName], place: w.neighbor,
      context: { pop: this.countryPop(), season: this.season(), tier: this.tier.id },
    });
    return { ok: true, war: w, treaty: treatyRes.treaty, cost, acceptance: Math.round(acceptance) };
  }
  annexNeighborAfterSiege(w, n) {
    n.annexed = true; n.relation = 20;
    this.settlements = this.settlements || [];
    const annexedPlace = { id: 'implantation-' + (this._nextPlaceSeq++),
      type: n.overseas ? 'colonie' : 'village', name: n.name, pop: n.pop,
      x: n.x, y: n.y, lat: n.lat, lon: n.lon, continentId: n.continentId,
      rareBiome: n.rareBiome || null,
      overseas: !!n.overseas, foundedDay: this.day, annexed: true, level: 1 };
    this.settlements.push(annexedPlace);
    this.ensureTerritoryState(); this.ensurePeopleState();
    if (this.people.cultures[n.id]) {
      this.people.cultures[annexedPlace.id] = { ...this.people.cultures[n.id],
        placeId: annexedPlace.id, tension: 0.42 };
      this.people.educationPlaces[annexedPlace.id] =
        this.people.educationPlaces[n.id] || { literacy: 0.2, mobility: 0.3, brainDrain: 0 };
    } else this.ensureCultureEducation({ ...annexedPlace, kind: 'implantation' });
    for (const t of this.activeTreaties(n.id)) t.status = 'termine-annexion';
    this.pushLog(`🏳️ ${n.name} capitule après le siège et rejoint ton pays. Sa culture reste distincte ; la reconstruction commence.`, 'joie');
    recordEvent(this, {
      family: 'annexion-' + w.id, category: 'gouvernance', kind: 'tier', major: true,
      title: `${n.name} rejoint le pays`,
      text: `Après ${Math.round((this.day - w.startDay) / 30)} mois de campagne et ${w.losses} morts de ton côté, les portes s’ouvrent. On ne gouverne pas un peuple annexé comme une page blanche : sa langue et ses fêtes demeurent.`,
      actors: [w.commanderName], place: n.name,
      context: { pop: this.countryPop(), season: this.season(), tier: this.tier.id },
    });
    if (this.hasResolution('sanctions'))
      this.imposeSanctions(1, `annexion de ${n.name}`, 3);
    return annexedPlace;
  }
  warTick() {
    if (!this.wars?.length) return;
    const w = this.ensureWarShape(this.wars[0]);
    const n = this.neighborRef(w.neighborId);
    if (!n) { this.wars.shift(); return; }
    // Marche quotidienne visible ; bataille et ravitaillement au mois.
    if (w.phase === 'marche' && this.day >= w.arriveDay) {
      w.phase = 'siege';
      this.pushLog(`⚔️ ${w.armyName} arrive devant ${n.name} : le siège commence. Ravitaillement ${Math.round(w.supply * 100)} %, moral ${Math.round(w.morale * 100)} %.`, 'danger');
    }
    if (this.day % 30 !== 0) return;
    const infra = (this.infrastructures || []).find(i => i.id === w.infraId);
    const supplyGain = infra && infra.construction <= 0 ? 0.16 : 0.05;
    const weather = this.season() === 'Hiver' ? 0.78 : this.season() === 'Été' ? 1.08 : 1;
    w.supply = Math.max(0.12, Math.min(1.15, w.supply + supplyGain
      - 0.11 - (w.phase === 'siege' ? 0.05 : 0) - (this.season() === 'Hiver' ? 0.05 : 0)));
    w.morale = Math.max(0.18, Math.min(1, w.morale + (w.supply - 0.55) * 0.08
      + ((this.avgMood ?? 55) - 55) * 0.0015 - this.unrest * 0.0008));
    this.res.nourriture = Math.max(0, this.res.nourriture - this.pop * 0.18 - w.troops * 0.22);
    this.res.pieces = Math.max(0, this.res.pieces - 8 - this.tierIdx * 6 - w.troops * 0.035);
    this.unrest = Math.min(100, (this.unrest || 0) + 0.65);
    if (w.phase === 'marche') {
      w.progress += 0.08 * weather;
      return;
    }
    if (!['siege', 'bataille', 'occupation'].includes(w.phase)) return;
    w.phase = 'bataille';
    const terrain = terrainAtLatLon(this.planet(), n.lat, n.lon).type;
    const terrainFactor = terrain === 'montagne' ? 0.78 : terrain === 'foret' ? 0.9
      : terrain === 'desert' ? 0.86 : 1;
    const culture = this.cultureOf(n.id);
    const defense = 1 + (culture?.traits.includes('independance') ? 0.14 : 0)
      + (n.temperament === 'fier' ? 0.12 : 0);
    const playerPower = w.troops * (0.72 + w.supply * 0.38) * (0.7 + w.morale * 0.45)
      * terrainFactor * weather * (1 + (this.has('ingenierie') ? 0.08 : 0)
      + (this.has('electricite') ? 0.1 : 0));
    const enemyPower = w.enemyTroops * defense * (1 + (n.techEra || 0) * 0.07)
      * (0.9 + rivalPace(this.year(), this.difficulty) * 0.18);
    const ratio = playerPower / Math.max(1, enemyPower);
    const roll = 0.82 + this.politicsRoll() * 0.36;
    const battleDelta = Math.max(-0.85, Math.min(0.85,
      Math.log(Math.max(0.2, ratio * roll)) * 0.55));
    w.progress += battleDelta;
    w.siegeProgress = Math.max(0, Math.min(1, w.siegeProgress
      + Math.max(-0.025, battleDelta) * 0.22 + (w.supply > 0.65 ? 0.025 : -0.02)));
    const losses = Math.max(1, Math.round(w.troops * (0.012 + Math.max(0, 1.15 - ratio) * 0.025)));
    const enemyLosses = Math.max(1, Math.round(w.enemyTroops * (0.01 + Math.max(0, Math.log(Math.max(1, ratio))) * 0.025)));
    w.troops = Math.max(0, w.troops - losses);
    w.enemyTroops = Math.max(0, w.enemyTroops - enemyLosses);
    w.losses += losses; w.enemyLosses += enemyLosses;
    this.stats.morts += losses;
    if (this.aggregatePop > losses) this.aggregatePop -= losses;
    else {
      // Les lignées paient aussi : un héritier notable peut tomber,
      // jamais en masse ni sans trace dans l'archive.
      const heir = [...this.agents].filter(a => a.age >= 16 && a.age <= 48
        && (a.childrenIds?.length || a.role || a.id === w.commanderId))
        .sort((a, b) => (b.role ? 1 : 0) - (a.role ? 1 : 0))[0];
      if (heir && this.agents.length > 35 && this.politicsRoll() < 0.42) {
        heir.crisisMarks = [...(heir.crisisMarks || []), `campagne contre ${n.name}`];
        const lineage = this.ensureLineage(heir.lineage, heir);
        lineage.crisisMarks = [...new Set([...(lineage.crisisMarks || []), `guerre contre ${n.name}`])];
        this.registerDeath(heir);
        this.agents = this.agents.filter(a => a.id !== heir.id);
        const partner = this.agents.find(a => a.id === heir.partner);
        if (partner) partner.partner = null;
        this.pushLog(`🕯️ ${heir.name}, de la lignée ${heir.lineage}, tombe devant ${n.name}. Sa maison portera le deuil.`, 'mort');
      } else if (this.agents.length > 30) {
        const idx = Math.floor(this.politicsRoll() * this.agents.length);
        const [gone] = this.agents.splice(idx, 1);
        if (gone) this.registerDeath(gone);
      }
    }
    if (w.siegeProgress >= 1 || w.progress >= 3 || w.enemyTroops <= Math.max(8, n.pop * 0.025)) {
      w.phase = 'occupation';
      this.wars = this.wars.filter(x => x !== w);
      this.annexNeighborAfterSiege(w, n);
      const P = this.ensurePoliticsState();
      P.history.unshift({ day: this.day, kind: 'annexion', text: n.name, losses: w.losses });
    } else if (w.progress <= -3 || w.troops <= Math.max(8, this.countryPop() * 0.012) || w.supply <= 0.14 && w.morale < 0.28) {
      w.phase = 'retraite'; w.retreatDay = this.day;
      this.wars = this.wars.filter(x => x !== w);
      const sorted = [...(this.settlements || [])].sort((a, b) => a.pop - b.pop);
      const lost = sorted[0];
      if (lost) this.settlements = this.settlements.filter(st => st !== lost);
      this.res.pieces = Math.max(0, this.res.pieces * 0.68);
      n.relation = -55;
      this.pushLog(`Défaite devant ${n.name} : ${lost ? lost.name + ' est perdue, ' : ''}le trésor est pillé. La civilisation se relève, cicatrisée mais debout.`, 'danger');
      recordEvent(this, {
        family: 'defaite-' + w.id, category: 'gouvernance', kind: 'danger', major: true,
        title: `Défaite devant ${n.name}`,
        text: `${w.armyName} reflue par les routes du ravitaillement. On pleure ${w.losses} morts, on reconstruit les greniers, et la chronique refuse d’en faire une fin.`,
        actors: [w.commanderName], place: n.name,
        context: { pop: this.countryPop(), season: this.season(), tier: this.tier.id },
      });
    } else if (w.progress < -1.5 && !w.warned) {
      w.warned = true;
      this.pushLog(`⚠️ La campagne contre ${n.name} tourne mal : ravitaillement ${Math.round(w.supply * 100)} %, moral ${Math.round(w.morale * 100)} %. Négocie une paix ou prépare-toi à perdre un territoire.`, 'danger');
    } else if (w.progress < -2.4 && !w.warned2) {
      w.warned2 = true;
      this.pushLog(`🚨 Dernier avertissement : la défaite contre ${n.name} est proche. Un territoire et le trésor sont en jeu — jamais la partie.`, 'danger');
    }
  }
  // ---------- Assemblée planétaire ----------
  assemblyUnlocked() {
    return this.tierIdx >= 4 || this.has('electricite')
      || (this.tierIdx >= 3 && this.has('imprimerie') && this.countryPop() >= 900);
  }
  assemblySeats() {
    const seats = [{
      id: 'capital', name: 'Ton peuple', pop: this.countryPop(), player: true,
      culture: this.cultureOf('capital'), relation: 100,
      weight: 1 + Math.log10(Math.max(10, this.countryPop())) * 1.7 + this.tierIdx * 0.55,
    }];
    for (const n of this.neighbors || []) {
      if (n.annexed) continue;
      seats.push({
        id: n.id, name: n.name, pop: n.pop, neighbor: n, relation: n.relation,
        culture: this.cultureOf(n.id), temperament: n.temperament,
        weight: 1 + Math.log10(Math.max(10, n.pop)) * 1.45 + (n.techEra || 0) * 0.45,
      });
    }
    const total = seats.reduce((sum, s) => sum + s.weight, 0) || 1;
    for (const seat of seats) seat.share = seat.weight / total;
    return seats;
  }
  hasResolution(id) {
    return this.ensurePoliticsState().assembly.active
      .some(r => r.id === id && r.untilDay > this.day);
  }
  resolutionPlan(id) {
    const P = this.ensurePoliticsState();
    const def = RESOLUTIONS[id];
    const reasons = [];
    if (!def) reasons.push('Résolution inconnue.');
    if (!this.assemblyUnlocked())
      reasons.push('Assemblée planétaire dès l’ère moderne : Cité, ou Ville lettrée de 900 habitants, ou Électricité.');
    if (def && this.hasResolution(id)) reasons.push('Résolution déjà active.');
    const campaign = P.assembly.campaigns[id] || 0;
    const seats = this.assemblySeats();
    const votes = seats.map(seat => {
      if (seat.player) return { ...seat, support: 100, yes: true };
      const n = seat.neighbor;
      let support = 42 + n.relation * 0.28 + (P.reputation - 50) * 0.22 + campaign;
      support += def?.support?.[n.temperament] || 0;
      const culture = seat.culture;
      if (culture) {
        if (id === 'cultures') support += (culture.values.ouverture - 0.5) * 34;
        if (id === 'commerce') support += (culture.values.artisanat - 0.5) * 28;
        if (id === 'especes') support += culture.traits.includes('terre') || culture.traits.includes('mer') ? 9 : 0;
        if (id === 'sante') support += (culture.values.savoir - 0.5) * 18;
      }
      if (this.hasTreatyClause(n.id, 'respect') && id === 'cultures') support += 10;
      if (this.hasTreatyClause(n.id, 'commerce') && id === 'commerce') support += 10;
      if (this.hasTreatyClause(n.id, 'protection')) support += 6;
      if (this.activeOutbreak() && id === 'sante') support += 18;
      if (id === 'sanctions' && (this.wars || []).length) support -= 8;
      support = Math.max(0, Math.min(100, Math.round(support)));
      return { ...seat, support, yes: support >= 50 };
    });
    const yesWeight = votes.filter(v => v.yes).reduce((sum, v) => sum + v.weight, 0);
    const totalWeight = votes.reduce((sum, v) => sum + v.weight, 0) || 1;
    const yesShare = yesWeight / totalWeight;
    const cost = { pieces: Math.round(120 + this.tierIdx * 70 + (def?.burden || 1) * 60),
      savoir: Math.round(60 + this.tierIdx * 45) };
    const missing = Object.entries(cost).filter(([r, c]) => this.res[r] < c)
      .map(([r, c]) => `${c - Math.floor(this.res[r])} ${r}`);
    if (missing.length) reasons.push('Il manque : ' + missing.join(', ') + '.');
    return { ok: reasons.length === 0, reasons, id, def, seats: votes,
      yesShare, yesPercent: Math.round(yesShare * 100), campaign, cost,
      passed: yesShare >= 0.5 };
  }
  campaignResolution(id) {
    const P = this.ensurePoliticsState();
    const plan = this.resolutionPlan(id);
    if (!plan.def) return { ok: false, reasons: plan.reasons, plan };
    if (!this.assemblyUnlocked()) return { ok: false, reasons: plan.reasons, plan };
    const cost = { pieces: Math.round(45 + this.tierIdx * 25), foi: 12 };
    const missing = Object.entries(cost).filter(([r, c]) => this.res[r] < c)
      .map(([r, c]) => `${c - Math.floor(this.res[r])} ${r}`);
    if (missing.length) return { ok: false, reasons: ['Il manque : ' + missing.join(', ') + '.'], plan, cost };
    for (const [r, c] of Object.entries(cost)) this.res[r] -= c;
    P.assembly.campaigns[id] = Math.min(24, (P.assembly.campaigns[id] || 0) + 7);
    this.pushLog(`🏛️ Campagne diplomatique pour « ${plan.def.name} » : délégations, traductions, promesses de ports et de remèdes.`, 'info');
    return { ok: true, plan: this.resolutionPlan(id), cost };
  }
  proposeResolution(id) {
    const P = this.ensurePoliticsState();
    const plan = this.resolutionPlan(id);
    if (!plan.ok) return { ok: false, reasons: plan.reasons, plan };
    for (const [r, c] of Object.entries(plan.cost)) this.res[r] -= c;
    if (!P.assembly.foundedDay) {
      P.assembly.foundedDay = this.day;
      this.pushLog(`🏛️ ${P.assembly.name} siège pour la première fois : nations et cultures votent à voix pondérée.`, 'tier');
    }
    const record = {
      id, name: plan.def.name, proposedDay: this.day,
      yesPercent: plan.yesPercent, passed: plan.passed,
      untilDay: plan.passed ? this.day + 360 * 5 : this.day,
      votes: plan.seats.map(v => ({ id: v.id, name: v.name, support: v.support,
        yes: v.yes, share: Math.round(v.share * 1000) / 1000 })),
    };
    P.assembly.resolutions.unshift(record);
    P.assembly.resolutions = P.assembly.resolutions.slice(0, 24);
    P.assembly.campaigns[id] = 0;
    if (plan.passed) {
      P.assembly.active = P.assembly.active.filter(r => r.id !== id);
      P.assembly.active.push(record);
      P.reputation = Math.min(100, P.reputation + 4);
      for (const seat of plan.seats.filter(v => !v.player && v.yes)) {
        const n = this.neighborRef(seat.id);
        if (n) n.relation = Math.min(100, n.relation + 3);
      }
      this.pushLog(`🏛️ Résolution adoptée : ${plan.def.icon} ${plan.def.name} (${plan.yesPercent} % des voix pondérées), en vigueur 5 ans.`, 'joie');
    } else {
      P.reputation = Math.max(0, P.reputation - 1.5);
      this.pushLog(`🏛️ Résolution rejetée : ${plan.def.icon} ${plan.def.name} (${plan.yesPercent} % des voix). Campagne auprès des indécis, puis reviens.`, 'alerte');
    }
    recordEvent(this, {
      family: 'resolution-' + id + '-' + this.day, category: 'gouvernance',
      kind: 'decision', major: true,
      title: `${plan.def.name} ${plan.passed ? 'adoptée' : 'rejetée'}`,
      text: `À ${P.assembly.name}, les interprètes courent d’une langue à l’autre. Le vote pondéré donne ${plan.yesPercent} % de oui : ${plan.def.effect}`,
      actors: [], place: P.assembly.name,
      context: { pop: this.countryPop(), season: this.season(), tier: this.tier.id },
    });
    return { ok: true, passed: plan.passed, record, plan };
  }
  imposeSanctions(level = 1, reason = 'violation du droit des peuples', years = 3) {
    const P = this.ensurePoliticsState();
    const sanctions = P.assembly.sanctions;
    sanctions.level = Math.max(sanctions.level || 0, Math.min(3, level));
    sanctions.untilDay = Math.max(sanctions.untilDay || 0, this.day + years * 360);
    sanctions.reason = reason;
    sanctions.defied = false;
    this.pushLog(`🚫 Sanctions internationales niveau ${sanctions.level} : ${reason}. Commerce ralenti pendant ${years} ans, sauf conformité négociée.`, 'danger');
    return sanctions;
  }
  sanctionAction(action) {
    const P = this.ensurePoliticsState();
    const sanctions = P.assembly.sanctions;
    if (!sanctions.level || sanctions.untilDay <= this.day)
      return { ok: false, reasons: ['Aucune sanction active.'] };
    if (action === 'conformer') {
      const cost = { pieces: 180 * sanctions.level + this.tierIdx * 60,
        nourriture: 120 * sanctions.level };
      const missing = Object.entries(cost).filter(([r, c]) => this.res[r] < c)
        .map(([r, c]) => `${c - Math.floor(this.res[r])} ${r}`);
      if (missing.length) return { ok: false, reasons: ['Il manque : ' + missing.join(', ') + '.'], cost };
      for (const [r, c] of Object.entries(cost)) this.res[r] -= c;
      sanctions.level = Math.max(0, sanctions.level - 1);
      if (!sanctions.level) sanctions.untilDay = this.day;
      P.reputation = Math.min(100, P.reputation + 5);
      this.pushLog('🏛️ Conformité aux sanctions : réparations versées, inspecteurs accueillis, embargo allégé.', 'joie');
      return { ok: true, cost, sanctions };
    }
    if (action === 'defier') {
      sanctions.defied = true;
      sanctions.untilDay += 360;
      P.reputation = Math.max(0, P.reputation - 6);
      this.unrest = Math.min(100, this.unrest + 3);
      this.pushLog('🚫 Tu défies les sanctions : les ports étrangers se ferment un an de plus, mais les nationalistes applaudissent.', 'danger');
      return { ok: true, sanctions };
    }
    return { ok: false, reasons: ['Action inconnue.'] };
  }

  // ---------- Âges d'or et décadences ----------
  cycleIndicators() {
    const svc = this.services();
    const literacy = this.literacyOf('capital');
    const culture = this.cultureEffects('capital');
    const prosperity = Math.max(0, Math.min(100,
      34 + svc.index * 34 + Math.min(18, this.res.pieces / Math.max(30, this.countryPop()) * 18)
      + (this.foodRatio > 0.95 ? 10 : this.foodRatio * 6) - (this._deficit ? 14 : 0)));
    const cultureScore = Math.max(0, Math.min(100,
      28 + literacy * 42 + svc.culture * 24 + Math.max(0, culture.mood) * 2));
    const stability = Math.max(0, Math.min(100,
      72 - this.unrest * 0.65 - this.inequality * 24
      + ((this.avgMood ?? 55) - 55) * 0.45 - ((this.wars || []).length ? 12 : 0)));
    const education = Math.round(literacy * 100);
    const score = Math.round(prosperity * 0.34 + cultureScore * 0.27
      + stability * 0.27 + education * 0.12);
    return { prosperity: Math.round(prosperity), culture: Math.round(cultureScore),
      stability: Math.round(stability), education, score };
  }
  updateCycle(announce = true) {
    const P = this.ensurePoliticsState();
    const ind = this.cycleIndicators();
    const c = P.cycle;
    const ageYears = Math.max(0, (this.day - (c.sinceDay || 0)) / 360);
    // Corruption : elle monte avec richesse, taxes lourdes et longue
    // maturité ; éducation et aide sociale la freinent.
    const corruptionTarget = Math.max(0.02, Math.min(0.92,
      0.08 + Math.max(0, this.laws.taxes - 18) * 0.012 + this.inequality * 0.34
      + (c.phase === 'ageOr' ? ageYears * 0.018 : 0)
      + (c.phase === 'maturite' ? ageYears * 0.012 : 0)
      - this.literacyOf('capital') * 0.22 - this.laws.aideSociale * 0.0015));
    c.corruption += (corruptionTarget - c.corruption) * 0.08;
    c.score = ind.score - c.corruption * 18;
    c.indicators = ind;
    let next = c.phase;
    if (c.phase === 'essor' && ind.score >= 68 && ageYears >= 2) next = 'ageOr';
    else if (c.phase === 'ageOr' && (ageYears >= 9 || c.corruption > 0.46 || ind.score < 58)) next = 'maturite';
    else if (c.phase === 'maturite' && (c.corruption > 0.52 || ind.score < 48 || this.inequality > 0.62)) next = 'decadence';
    else if (c.phase === 'decadence' && ind.score < 34 && this.unrest > 48) next = 'effondrement';
    else if (c.phase === 'decadence' && ind.score >= 62 && c.corruption < 0.34) next = 'renouveau';
    else if (c.phase === 'effondrement' && ageYears >= 2) next = 'renouveau';
    else if (c.phase === 'renouveau' && ind.score >= 70 && ageYears >= 3) next = 'ageOr';
    else if (c.phase === 'renouveau' && ageYears >= 8) next = 'essor';
    if (next !== c.phase) {
      const previous = c.phase;
      c.phase = next; c.sinceDay = this.day;
      c.history.unshift({ day: this.day, from: previous, to: next, score: ind.score });
      c.history = c.history.slice(0, 24);
      if (announce && this.day > 360) {
        const def = CYCLE_PHASES[next];
        this.pushLog(`${def.icon} ${def.name} : ${def.desc} (prospérité ${ind.prosperity}, culture ${ind.culture}, stabilité ${ind.stability}, corruption ${Math.round(c.corruption * 100)} %).`, next === 'ageOr' || next === 'renouveau' ? 'tier' : 'alerte');
        recordEvent(this, {
          family: 'cycle-' + next + '-' + this.day, category: 'gouvernance',
          kind: next === 'ageOr' ? 'joie' : 'decision', major: true,
          title: def.name,
          text: `${def.desc} Les indicateurs parlent : prospérité ${ind.prosperity}, culture ${ind.culture}, stabilité ${ind.stability}, éducation ${ind.education} %. Une génération regarde l’autre et comprend que rien n’est acquis.`,
          actors: [], place: null,
          context: { pop: this.countryPop(), season: this.season(), tier: this.tier.id },
        });
      }
      if (next === 'effondrement') {
        // Perte partielle et graduée, jamais la partie.
        this.res.pieces *= 0.72;
        this.unrest = Math.min(100, this.unrest + 10);
        if (this.aggregatePop > 0) this.aggregatePop *= 0.96;
      }
      if (next === 'ageOr') this.favor = Math.min(this.favorMax(), (this.favor || 0) + 8);
    }
    return c;
  }
  cycleActionPlan(action) {
    const P = this.ensurePoliticsState();
    const reasons = [];
    if (this.day - P.cycle.lastDecisionDay < 360)
      reasons.push('Une grande réforme par an suffit : les institutions doivent digérer.');
    const plans = {
      reforme: { name: 'Réforme anti-corruption', icon: '🧹',
        cost: { pieces: 140 + this.tierIdx * 80, savoir: 60 },
        desc: 'Audits publics, rotation des charges, corruption en baisse.' },
      redistribution: { name: 'Redistribution', icon: '🍞',
        cost: { pieces: 180 + this.countryPop() * 0.08 },
        desc: 'Greniers ouverts et aide ciblée : inégalités et agitation en baisse.' },
      mecenat: { name: 'Mécénat d’âge d’or', icon: '🎭',
        cost: { pieces: 160 + this.tierIdx * 70, foi: 20 },
        desc: 'Artistes, bibliothèques et fêtes : culture et fierté en hausse.' },
      austerite: { name: 'Austérité de crise', icon: '🪙',
        cost: { nourriture: 120 },
        desc: 'Trésor protégé, mais moral et services sous tension.' },
    };
    const plan = plans[action];
    if (!plan) reasons.push('Décision inconnue.');
    const missing = plan ? Object.entries(plan.cost)
      .filter(([r, c]) => this.res[r] < c)
      .map(([r, c]) => `${Math.ceil(c - this.res[r])} ${r}`) : [];
    if (missing.length) reasons.push('Il manque : ' + missing.join(', ') + '.');
    return { ok: reasons.length === 0, reasons, action, ...plan,
      cost: Object.fromEntries(Object.entries(plan?.cost || {}).map(([r, c]) => [r, Math.ceil(c)])) };
  }
  actOnCycle(action) {
    const plan = this.cycleActionPlan(action);
    if (!plan.ok) return plan;
    for (const [r, c] of Object.entries(plan.cost)) this.res[r] -= c;
    const P = this.ensurePoliticsState();
    P.cycle.lastDecisionDay = this.day;
    if (action === 'reforme') {
      P.cycle.corruption = Math.max(0.02, P.cycle.corruption - 0.22);
      P.reputation = Math.min(100, P.reputation + 3);
      this.unrest = Math.max(0, this.unrest - 4);
    } else if (action === 'redistribution') {
      this.inequality = Math.max(0, this.inequality - 0.18);
      this.unrest = Math.max(0, this.unrest - 8);
      this._boostMood?.(3);
    } else if (action === 'mecenat') {
      this.attractivityBonus = Math.min(16, (this.attractivityBonus || 0) + 4);
      this.favor = Math.min(this.favorMax(), (this.favor || 0) + 5);
      this._boostMood?.(4);
    } else if (action === 'austerite') {
      this.res.pieces += 120 + this.tierIdx * 60;
      this.unrest = Math.min(100, this.unrest + 6);
      this._boostMood?.(-3);
    }
    this.pushLog(`${plan.icon} ${plan.name} : ${plan.desc}`, 'info');
    this.updateCycle(true);
    return { ok: true, plan, cycle: P.cycle };
  }
  politicsTick() {
    const P = this.ensurePoliticsState();
    // Expirations et propositions, au rythme des jours sans coût notable.
    let changed = false;
    for (const treaty of P.treaties) {
      if (treaty.status === 'actif' && treaty.expiresDay <= this.day) {
        treaty.status = 'expire'; changed = true;
        const n = this.neighborRef(treaty.neighborId);
        if (n) this.syncNeighborTreatyFlags(n);
        this.pushLog(`📜 ${treaty.name} arrive à son terme. Renouveler, élargir ou laisser les peuples respirer ?`, 'info');
      }
    }
    const proposalsBefore = P.proposals.length;
    P.proposals = P.proposals.filter(p => p.expiresDay > this.day);
    if (P.proposals.length !== proposalsBefore) changed = true;
    if (this.day % 30 !== 0) return;
    P.reputation += (50 - P.reputation) * 0.012;
    // Effets mensuels bornés des traités.
    for (const treaty of this.activeTreaties()) {
      const n = this.neighborRef(treaty.neighborId);
      if (!n || n.annexed) continue;
      if (treaty.clauses.includes('commerce'))
        this.res.pieces += Math.min(90, 2.5 + n.pop * 0.008 + this.tierIdx * 1.4)
          * this.politicsEffects().trade;
      if (treaty.clauses.includes('tribut') && this.day % 360 < 30) {
        const amount = treaty.tributAmount || 20;
        if (treaty.tributDirection === 'recoit') this.res.pieces += amount;
        else this.res.pieces = Math.max(0, this.res.pieces - amount);
      }
      if (treaty.clauses.includes('respect')) {
        const culture = this.cultureOf(n.id);
        if (culture) culture.tension = Math.max(0, (culture.tension || 0) - 0.006);
        for (const st of this.settlements || []) {
          const c = this.cultureOf(st.id);
          if (c) c.tension = Math.max(0, (c.tension || 0) - 0.003);
        }
      }
      if (treaty.clauses.includes('protection'))
        this.attractivityBonus = Math.min(14, (this.attractivityBonus || 0) + 0.03);
    }
    // Résolutions expirées.
    const activeBefore = P.assembly.active.length;
    P.assembly.active = P.assembly.active.filter(r => r.untilDay > this.day);
    if (P.assembly.active.length !== activeBefore)
      this.pushLog('🏛️ Une résolution de l’assemblée arrive à son terme.', 'info');
    if (P.assembly.sanctions.level > 0 && P.assembly.sanctions.untilDay <= this.day) {
      P.assembly.sanctions.level = 0;
      this.pushLog('🚫 Les sanctions internationales prennent fin. Les ports rouvrent.', 'joie');
    }
    // Les rivaux proposent, rarement, selon culture et confiance.
    if (this.countryPop() >= 80 && this.day - P.lastProposalDay > 720
      && P.proposals.length < 2 && this.politicsRoll() < 0.24)
      this.generateRivalProposal();
    this.updateCycle(true);
    void changed;
  }


  // ---------- Phase 5 : économie profonde ----------
  ensureEconomyState() {
    this.ensureTerritoryState();
    if (!this.economy || typeof this.economy !== 'object') this.economy = {};
    const E = this.economy;
    if (E._ready && E.market && E.currency && Array.isArray(E.companies)) return E;
    for (const r of ['minerai', 'metal', 'produits']) {
      if (typeof this.res[r] !== 'number') this.res[r] = 0;
      for (const st of this.settlements || []) if (typeof st.stock[r] !== 'number') st.stock[r] = 0;
    }
    E.seq = E.seq || 1;
    E.rollSeq = E.rollSeq || 0;
    E.market = E.market && typeof E.market === 'object' ? E.market : {};
    E.market.prices = E.market.prices && typeof E.market.prices === 'object' ? E.market.prices : {};
    E.market.history = Array.isArray(E.market.history) ? E.market.history : [];
    E.market.shocks = Array.isArray(E.market.shocks) ? E.market.shocks : [];
    E.market.trades = Array.isArray(E.market.trades) ? E.market.trades : [];
    E.market.causes = Array.isArray(E.market.causes) ? E.market.causes : [];
    E.market.lastUpdateDay = E.market.lastUpdateDay ?? -9999;
    E.market.lastAlertDay = E.market.lastAlertDay ?? -9999;
    E.market.lastSanctionLevel = E.market.lastSanctionLevel ?? 0;
    E.market.lastWarCount = E.market.lastWarCount ?? 0;
    E.currency = E.currency && typeof E.currency === 'object' ? E.currency : {};
    if (!E.currency.name) {
      const culture = this.people ? this.cultureOf('capital') : null;
      Object.assign(E.currency, currencyName(this.worldSeed ?? this.seed ?? 0, culture?.name || ''));
    }
    E.currency.bankName = E.currency.bankName
      || bankName(this.worldSeed ?? this.seed ?? 0, 'la Capitale');
    E.currency.supplyIndex = typeof E.currency.supplyIndex === 'number' ? E.currency.supplyIndex : 100;
    E.currency.priceLevel = typeof E.currency.priceLevel === 'number' ? Math.max(0.35, E.currency.priceLevel) : 1;
    E.currency.inflation = typeof E.currency.inflation === 'number' ? E.currency.inflation : 0.02;
    E.currency.confidence = typeof E.currency.confidence === 'number' ? E.currency.confidence : 64;
    E.currency.policyRate = typeof E.currency.policyRate === 'number' ? E.currency.policyRate : 0.04;
    E.currency.reserveRatio = typeof E.currency.reserveRatio === 'number' ? E.currency.reserveRatio : 0.18;
    E.currency.emissionPressure = typeof E.currency.emissionPressure === 'number' ? E.currency.emissionPressure : 0;
    E.currency.lastPolicyDay = E.currency.lastPolicyDay ?? -9999;
    E.currency.actionDays = E.currency.actionDays && typeof E.currency.actionDays === 'object'
      ? E.currency.actionDays : {};
    E.currency.union = E.currency.union && typeof E.currency.union === 'object'
      ? E.currency.union : { active: false, name: null, partners: [], sinceDay: null };
    if (!Array.isArray(E.currency.union.partners)) E.currency.union.partners = [];
    E.loans = Array.isArray(E.loans) ? E.loans : [];
    E.chains = E.chains && typeof E.chains === 'object' ? E.chains : {};
    E.companies = Array.isArray(E.companies) ? E.companies : [];
    E.pendingCompanyChoice = E.pendingCompanyChoice || null;
    E.lastCompanyDay = E.lastCompanyDay ?? -9999;
    E.lastCompanyChoiceDay = E.lastCompanyChoiceDay ?? -9999;
    E.crisis = E.crisis && typeof E.crisis === 'object' ? E.crisis
      : { phase: 'calme', risk: 0.18, sinceDay: this.day, lastCrashDay: -9999 };
    E.history = Array.isArray(E.history) ? E.history : [];
    for (const [good, def] of Object.entries(MARKET_GOODS))
      if (typeof E.market.prices[good] !== 'number')
        E.market.prices[good] = def.base * E.currency.priceLevel;
    E._ready = true;
    if (!E.market.history.length) this.updateMarket(true);
    return E;
  }
  economyRoll() {
    const E = this.ensureEconomyState();
    E.rollSeq = (E.rollSeq || 0) + 1;
    return makeRng(hashSeed(`${this.worldSeed ?? this.seed ?? 0}:economie:${this.day}:${E.rollSeq}`))();
  }
  bankCount() {
    return this.countB('banque')
      + (this.settlements || []).reduce((n, st) => n + (this.settlementBuildingCounts(st).banque || 0), 0);
  }
  sovereignDebt() {
    return this.ensureEconomyState().loans
      .filter(l => l.kind === 'souverain' && l.balance > 0)
      .reduce((sum, l) => sum + l.balance, 0);
  }
  debtServiceMonthly() {
    return this.ensureEconomyState().loans
      .filter(l => ['souverain', 'compagnie'].includes(l.kind) && l.balance > 0)
      .reduce((sum, l) => sum + (l.monthly || 0), 0);
  }
  economyEffects() {
    const E = this.ensureEconomyState();
    const out = { trade: 1, credit: 1, production: 1, mood: 0, unrest: 0, recruit: 0,
      inflation: E.currency.inflation, confidence: E.currency.confidence };
    if (!this.has('monnaie') && !E.companies.length) return out;
    const banks = this.bankCount();
    out.credit = Math.max(0.82, Math.min(1.14,
      1 + (E.currency.confidence - 60) * 0.0016
      - Math.max(0, E.currency.policyRate - 0.045) * 0.9
      + Math.max(0, 0.035 - E.currency.policyRate) * 0.55
      - Math.max(0, E.currency.reserveRatio - 0.24) * 0.28
      + Math.min(0.05, banks * 0.012)));
    out.trade = Math.max(0.88, Math.min(1.12,
      1 + (E.currency.union.active ? 0.04 : 0)
      + Math.min(0.04, this.activeTreaties().filter(t => t.clauses.includes('commerce')).length * 0.012)
      - Math.max(0, E.currency.inflation - 0.08) * 0.22));
    const activeCompanies = E.companies.filter(c => c.state !== 'faillite');
    out.production = Math.max(0.92, Math.min(1.1,
      1 + Math.min(0.06, activeCompanies.length * 0.012) * out.credit
      - (E.crisis.phase === 'krach' ? 0.07 : 0)));
    out.mood = -Math.max(0, E.currency.inflation - 0.06) * 18
      + (E.currency.confidence - 60) * 0.018
      - (E.crisis.phase === 'krach' ? 4 : E.crisis.phase === 'tension' ? 1.2 : 0);
    out.unrest = Math.max(0, E.currency.inflation - 0.1) * 22
      + (E.crisis.phase === 'krach' ? 5 : 0)
      + Math.max(0, ...activeCompanies.map(c => (c.influence || 0) - 0.42), 0) * 7;
    out.recruit = (out.credit - 1) * 0.7;
    return out;
  }
  marketCauses() {
    const causes = [];
    const sanctions = this.ensurePoliticsState().assembly.sanctions;
    if (sanctions.level > 0 && sanctions.untilDay > this.day)
      causes.push(`sanctions niveau ${sanctions.level}`);
    if ((this.wars || []).length) causes.push(`guerre contre ${this.wars[0].neighbor}`);
    const disasters = this.ensureLivingState().disasters || [];
    if (disasters.length) causes.push(`${disasters.length} catastrophe${disasters.length > 1 ? 's' : ''} en chaîne`);
    if (this.drought > 0) causes.push('sécheresse');
    if (this.activeOutbreak()) causes.push(`épidémie ${this.activeOutbreak().name}`);
    const commerce = this.activeTreaties().filter(t => t.clauses.includes('commerce')).length;
    if (commerce) causes.push(`${commerce} traité${commerce > 1 ? 's' : ''} de commerce`);
    if (this.hasResolution('commerce')) causes.push('ports ouverts de l’assemblée');
    causes.push(`saison : ${this.season().toLowerCase()}`);
    return causes;
  }
  updateMarket(force = false) {
    const E = this.ensureEconomyState();
    if (!force && this.day % 30 !== 0) return E.market.prices;
    const pace = rivalPace(this.year(), this.difficulty);
    const accessible = (this.neighbors || []).filter(n => !n.annexed && !this.overseasBlock(n));
    const neighborWeight = n => Math.pow(Math.max(1, n.pop || 1), 0.72) * pace
      * (this.hasTreatyClause(n.id, 'commerce') || this.hasTreatyClause(n.id, 'passage') ? 1.28
        : n.relation < -45 ? 0.32 : 0.72 + Math.max(0, n.relation) / 260)
      * (1 + (n.techEra || 0) * 0.08);
    const specialtyGood = { grain: 'nourriture', poisson: 'nourriture', bois: 'bois',
      pierre: 'pierre', outils: 'produits', 'étoffes': 'produits',
      'herbes médicinales': 'produits', livres: 'produits' };
    const sanctions = this.ensurePoliticsState().assembly.sanctions;
    const sanctionLevel = sanctions.level > 0 && sanctions.untilDay > this.day ? sanctions.level : 0;
    const wars = (this.wars || []).length;
    const disasters = (this.ensureLivingState().disasters || []).length;
    const outbreak = this.activeOutbreak() ? 1 : 0;
    const commerceTreaties = this.activeTreaties().filter(t => t.clauses.includes('commerce')).length;
    const country = Math.max(3, this.countryPop());
    const references = {
      nourriture: Math.max(240, country * 18), bois: Math.max(260, country * 1.6),
      pierre: Math.max(220, country * 1.25), minerai: Math.max(180, country * 0.55),
      metal: Math.max(120, country * 0.38), produits: Math.max(90, country * 0.3),
    };
    const previous = { ...E.market.prices };
    // Saut immédiat quand un choc lointain apparaît : les marchands ne
    // lissent pas une sanction ou une guerre sur un trimestre.
    const sanctionJump = Math.max(0, sanctionLevel - (E.market.lastSanctionLevel || 0));
    const warJump = Math.max(0, wars - (E.market.lastWarCount || 0));
    if (sanctionJump || warJump) {
      for (const good of Object.keys(MARKET_GOODS)) {
        const sensitivity = ['nourriture', 'metal', 'produits'].includes(good) ? 1.25 : 0.8;
        E.market.prices[good] *= 1 + sanctionJump * 0.11 * sensitivity + warJump * 0.06 * sensitivity;
        previous[good] = E.market.prices[good];
      }
    }
    E.market.lastSanctionLevel = sanctionLevel;
    E.market.lastWarCount = wars;
    E.market.shocks = E.market.shocks.filter(s => s.untilDay > this.day);
    for (const [good, def] of Object.entries(MARKET_GOODS)) {
      const localStock = (this.res[good] || 0)
        + (this.settlements || []).reduce((sum, st) => sum + (st.stock?.[good] || 0), 0);
      const chainOutput = Object.values(E.chains || {})
        .reduce((sum, c) => sum + (c.output?.[good] || 0), 0);
      const neighborSupply = accessible
        .filter(n => specialtyGood[n.specialty] === good)
        .reduce((sum, n) => sum + neighborWeight(n) * 2.4, 0);
      const supplyRatio = (localStock + chainOutput * 2.2 + neighborSupply)
        / references[good];
      const scarcity = Math.max(-0.38, Math.min(0.86, 0.82 - supplyRatio));
      let factor = def.volatility * scarcity;
      if (good === 'nourriture') factor += (this.drought > 0 ? 0.34 : 0)
        + disasters * 0.17 + outbreak * 0.1 + wars * 0.13
        + (this.season() === 'Hiver' ? 0.13 : this.season() === 'Été' ? -0.07 : 0);
      if (good === 'bois') factor += disasters * 0.1 + wars * 0.06
        + (this.season() === 'Hiver' ? 0.08 : 0) - Math.max(0, this.forest - 0.72) * 0.18;
      if (good === 'pierre') factor += disasters * 0.08 + wars * 0.09;
      if (good === 'minerai') factor += wars * 0.12 + disasters * 0.05;
      if (good === 'metal') factor += wars * 0.22 + sanctionLevel * 0.08;
      if (good === 'produits') factor += wars * 0.14 + sanctionLevel * 0.1 + outbreak * 0.06;
      factor += sanctionLevel * 0.11;
      factor -= Math.min(0.16, commerceTreaties * 0.04);
      if (this.hasResolution('commerce')) factor -= 0.06;
      const phase = this.ensurePoliticsState().cycle.phase;
      factor += phase === 'ageOr' ? 0.06 : phase === 'decadence' ? -0.04
        : phase === 'effondrement' ? -0.09 : 0;
      for (const shock of E.market.shocks.filter(s => s.good === good))
        factor += Math.log(Math.max(0.25, Math.min(3, shock.factor || 1)));
      const target = def.base * E.currency.priceLevel
        * Math.exp(Math.max(-0.55, Math.min(1.18, factor)));
      const speed = (sanctionJump || warJump) ? 0.3 : force ? 0.68 : 0.4;
      const noise = 1 + (this.economyRoll() - 0.5) * 0.025;
      E.market.prices[good] = Math.max(def.base * 0.18,
        ((previous[good] || target) + (target - (previous[good] || target)) * speed) * noise);
    }
    E.market.causes = this.marketCauses();
    E.market.lastUpdateDay = this.day;
    const snapshot = { day: this.day, prices: { ...E.market.prices },
      inflation: E.currency.inflation, causes: [...E.market.causes] };
    const last = E.market.history[E.market.history.length - 1];
    if (last?.day === this.day) E.market.history[E.market.history.length - 1] = snapshot;
    else E.market.history.push(snapshot);
    if (E.market.history.length > 96) E.market.history.splice(0, E.market.history.length - 96);
    this.resourcePrices = {
      nourriture: E.market.prices.nourriture, bois: E.market.prices.bois,
      pierre: E.market.prices.pierre, minerai: E.market.prices.minerai,
      metal: E.market.prices.metal, produits: E.market.prices.produits,
    };
    this.priceIndex = Math.max(0.65, Math.min(2.6,
      E.market.prices.nourriture / Math.max(0.01, MARKET_GOODS.nourriture.base * E.currency.priceLevel)));
    if (this.day > 0 && this.day - E.market.lastAlertDay > 60) {
      const moves = Object.keys(MARKET_GOODS).map(good => ({
        good, change: previous[good] ? E.market.prices[good] / previous[good] - 1 : 0,
      })).sort((a, b) => Math.abs(b.change) - Math.abs(a.change));
      if (Math.abs(moves[0].change) >= 0.14) {
        E.market.lastAlertDay = this.day;
        const def = MARKET_GOODS[moves[0].good];
        this.pushLog(`📈 Choc de prix : ${def.name.toLowerCase()} ${moves[0].change > 0 ? 'bondit' : 'chute'} de ${Math.abs(Math.round(moves[0].change * 100))} % (${E.market.causes.join(', ')}).`, 'alerte');
      }
    }
    return E.market.prices;
  }
  marketShock(good, factor, days = 180, cause = 'choc lointain') {
    const E = this.ensureEconomyState();
    if (!MARKET_GOODS[good]) return { ok: false, reasons: ['Bien inconnu.'] };
    E.market.shocks = E.market.shocks.filter(s => !(s.good === good && s.cause === cause));
    const shock = { id: 'choc-' + (E.seq++), good, factor, cause,
      startDay: this.day, untilDay: this.day + Math.max(30, days) };
    E.market.shocks.push(shock);
    const before = E.market.prices[good];
    this.updateMarket(true);
    this.pushLog(`📈 ${MARKET_GOODS[good].name} : ${cause} fait passer le prix de ${before.toFixed(2)} à ${E.market.prices[good].toFixed(2)} pièces.`, 'alerte');
    return { ok: true, shock, before, after: E.market.prices[good] };
  }
  marketTradePlan(side, good, amount, neighborId = null, placeId = 'capital') {
    const E = this.ensureEconomyState();
    const qty = Math.max(0, Math.floor(amount || 0));
    const reasons = [], warnings = [];
    if (!['acheter', 'vendre'].includes(side)) reasons.push('Choisis acheter ou vendre.');
    if (!MARKET_GOODS[good]) reasons.push('Bien inconnu au marché mondial.');
    if (!this.has('monnaie')) reasons.push('Technologie Monnaie requise pour le marché mondial.');
    if (!(qty > 0)) reasons.push('Quantité positive requise.');
    const candidates = (this.neighbors || []).filter(n => !n.annexed && !this.overseasBlock(n)
      && (n.tradeDeal || this.hasTreatyClause(n.id, 'commerce') || this.hasTreatyClause(n.id, 'passage')));
    const neighbor = neighborId ? this.neighborRef(neighborId)
      : candidates.sort((a, b) => b.relation - a.relation)[0] || null;
    if (!neighbor) reasons.push('Aucun partenaire commercial : signe un traité de commerce ou de passage d’abord.');
    else if (neighbor.annexed || this.overseasBlock(neighbor)) reasons.push(this.overseasBlock(neighbor) || 'Ce peuple fait partie de ton pays.');
    else if (!candidates.some(n => n.id === neighbor.id))
      reasons.push(`Aucun accord commercial avec ${neighbor.name} : traité de commerce ou de passage requis.`);
    const price = E.market.prices[good] || MARKET_GOODS[good]?.base || 1;
    const sanctions = this.ensurePoliticsState().assembly.sanctions;
    const sanctionSpread = sanctions.level > 0 && sanctions.untilDay > this.day
      ? sanctions.level * 0.035 : 0;
    const specialty = neighbor && ((neighbor.specialty === 'grain' && good === 'nourriture')
      || (neighbor.specialty === 'bois' && good === 'bois')
      || (neighbor.specialty === 'pierre' && good === 'pierre')
      || (['outils', 'étoffes', 'livres', 'herbes médicinales'].includes(neighbor.specialty) && good === 'produits'));
    const unitPrice = price * (side === 'acheter'
      ? 1.06 + sanctionSpread - (specialty ? 0.07 : 0)
      : 0.94 - sanctionSpread + (specialty ? 0.03 : 0));
    const total = Math.ceil(unitPrice * qty);
    const stock = this.stockOf(placeId);
    if (side === 'vendre' && stock && (stock[good] || 0) < qty)
      reasons.push(`Stock insuffisant : ${Math.floor(stock[good] || 0)} ${good} disponibles.`);
    if (side === 'acheter' && this.res.pieces < total)
      reasons.push(`Il manque ${total - Math.floor(this.res.pieces)} pièces pour cet achat.`);
    let transport = null;
    if (neighbor && MARKET_GOODS[good] && qty > 0) {
      transport = side === 'acheter'
        ? this.transportPlan(neighbor.id, placeId, good, qty, { marketImport: true })
        : this.transportPlan(placeId, neighbor.id, good, qty);
      for (const reason of transport.reasons)
        if (!reason.includes('frais de convoi')) reasons.push(reason);
      warnings.push(...transport.warnings);
      if (side === 'acheter' && transport.fee && this.res.pieces < total + transport.fee)
        reasons.push(`Il manque ${total + transport.fee - Math.floor(this.res.pieces)} pièces, frais de convoi inclus.`);
    }
    const history = E.market.history.map(h => h.prices[good]).filter(Number.isFinite);
    const average = history.length ? history.reduce((a, b) => a + b, 0) / history.length : price;
    if (side === 'acheter' && price > average * 1.18)
      warnings.push(`⚠️ Prix ${Math.round((price / average - 1) * 100)} % au-dessus de sa moyenne récente : spéculation risquée.`);
    if (side === 'vendre' && price < average * 0.82)
      warnings.push(`⚠️ Prix ${Math.round((1 - price / average) * 100)} % sous sa moyenne récente : vendre maintenant peut coûter cher.`);
    return { ok: reasons.length === 0, reasons: [...new Set(reasons)], warnings,
      side, good, amount: qty, neighbor, placeId, price, unitPrice, total,
      fee: transport?.fee || 0, transport, average,
      causes: [...E.market.causes] };
  }
  executeMarketTrade(side, good, amount, neighborId = null, placeId = 'capital') {
    const E = this.ensureEconomyState();
    const plan = this.marketTradePlan(side, good, amount, neighborId, placeId);
    if (!plan.ok) return { ok: false, reasons: plan.reasons, plan };
    const market = { side, good, unitPrice: plan.unitPrice, total: plan.total,
      neighborId: plan.neighbor.id, neighborName: plan.neighbor.name };
    let sent;
    if (side === 'acheter') {
      this.res.pieces -= plan.total + plan.fee;
      sent = this.launchTransport(plan.neighbor.id, placeId, good, plan.amount,
        { marketImport: true, market, freeFee: true });
      if (!sent.ok) this.res.pieces += plan.total + plan.fee;
    } else {
      sent = this.launchTransport(placeId, plan.neighbor.id, good, plan.amount,
        { market });
    }
    if (!sent.ok) return { ok: false, reasons: sent.reasons, plan };
    const order = { id: 'ordre-' + (E.seq++), day: this.day, side, good,
      amount: plan.amount, unitPrice: plan.unitPrice, total: plan.total,
      neighborId: plan.neighbor.id, neighborName: plan.neighbor.name,
      transportId: sent.transport.id, status: 'en-route' };
    E.market.trades.push(order);
    if (E.market.trades.length > 60) E.market.trades.splice(0, E.market.trades.length - 60);
    this.pushLog(`⚖️ Ordre de marché : ${side === 'acheter' ? 'achat' : 'vente'} de ${plan.amount} ${good} ${side === 'acheter' ? 'à' : 'vers'} ${plan.neighbor.name}, ${plan.total.toLocaleString('fr-CA')} pièces, convoi de ${sent.plan.days} jours.`, 'info');
    return { ok: true, order, transport: sent.transport, plan };
  }
  setMonetaryPolicy(patch = {}, opts = {}) {
    const E = this.ensureEconomyState();
    if (!this.has('monnaie')) return { ok: false, reasons: ['Technologie Monnaie requise.'] };
    if (!opts.force && this.day - E.currency.lastPolicyDay < 90)
      return { ok: false, reasons: ['La banque centrale ne change pas de cap chaque semaine : 90 jours entre deux décisions.'] };
    if (patch.policyRate !== undefined)
      E.currency.policyRate = Math.max(0.005, Math.min(0.18, patch.policyRate));
    if (patch.reserveRatio !== undefined)
      E.currency.reserveRatio = Math.max(0.05, Math.min(0.45, patch.reserveRatio));
    E.currency.lastPolicyDay = this.day;
    this.pushLog(`🏦 ${E.currency.bankName} : taux directeur ${Math.round(E.currency.policyRate * 1000) / 10} %, réserves ${Math.round(E.currency.reserveRatio * 100)} %.`, 'info');
    return { ok: true, currency: E.currency };
  }
  bankActionPlan(action) {
    const E = this.ensureEconomyState();
    const def = BANK_ACTIONS[action];
    const reasons = [];
    if (!def) reasons.push('Décision bancaire inconnue.');
    if (!this.has('monnaie')) reasons.push('Technologie Monnaie requise.');
    if (['garantir', 'recapitaliser'].includes(action) && !this.bankCount())
      reasons.push('Bâtis une banque avant de garantir ou recapitaliser le système.');
    const cooldown = action === 'emettre' ? 180 : 90;
    const last = E.currency.actionDays[action] ?? -9999;
    if (this.day - last < cooldown)
      reasons.push(`Décision récente : encore ${cooldown - (this.day - last)} jours avant de la répéter.`);
    const scale = Math.max(90, this.countryPop() * 0.42, this.treasuryCap() * 0.1);
    const gain = action === 'emettre' ? Math.round(Math.min(this.treasuryCap() * 0.24, scale)) : 0;
    const cost = action === 'garantir' ? Math.round(scale * 0.55)
      : action === 'recapitaliser' ? Math.round(scale * 0.85) : 0;
    return { ok: reasons.length === 0, reasons, action, def, gain, cost,
      inflation: E.currency.inflation, confidence: E.currency.confidence,
      policyRate: E.currency.policyRate, reserveRatio: E.currency.reserveRatio };
  }
  actOnBank(action) {
    const E = this.ensureEconomyState();
    const plan = this.bankActionPlan(action);
    if (!plan.ok) return { ok: false, reasons: plan.reasons, plan };
    const C = E.currency;
    if (action === 'emettre') {
      this.res.pieces += plan.gain;
      C.supplyIndex += Math.max(6, Math.min(20, plan.gain / Math.max(60, this.countryPop()) * 18));
      C.emissionPressure += 0.045;
      C.confidence = Math.max(5, C.confidence - 5);
      this.pushLog(`🪙 Émission monétaire : +${plan.gain.toLocaleString('fr-CA')} ${C.plural} au trésor. Les prix et la confiance suivront.`, 'alerte');
    } else if (action === 'resserrer') {
      C.policyRate = Math.min(0.18, C.policyRate + 0.015);
      C.confidence = Math.min(98, C.confidence + (C.inflation > 0.07 ? 3 : -1));
      this.pushLog(`🧊 Crédit resserré : taux directeur à ${Math.round(C.policyRate * 1000) / 10} %.`, 'info');
    } else if (action === 'assouplir') {
      C.policyRate = Math.max(0.005, C.policyRate - 0.012);
      C.emissionPressure += 0.012;
      this.pushLog(`🌤️ Crédit assoupli : taux directeur à ${Math.round(C.policyRate * 1000) / 10} %.`, 'info');
    } else if (action === 'reserves') {
      C.reserveRatio = Math.min(0.45, C.reserveRatio + 0.05);
      C.confidence = Math.min(98, C.confidence + 3);
      this.pushLog(`🛡️ Réserves bancaires renforcées à ${Math.round(C.reserveRatio * 100)} %.`, 'info');
    } else if (action === 'garantir') {
      const paid = Math.min(this.res.pieces, plan.cost);
      this.res.pieces -= paid;
      if (plan.cost > paid) this._addLoan('souverain', 'Garantie des dépôts', plan.cost - paid, C.policyRate + 0.02, 5);
      C.confidence = Math.min(98, C.confidence + 13);
      E.crisis.risk = Math.max(0.08, E.crisis.risk - 0.16);
      this.pushLog('🤝 Dépôts garantis par l’État : les files devant les banques se dispersent.', 'joie');
    } else if (action === 'recapitaliser') {
      const paid = Math.min(this.res.pieces, plan.cost);
      this.res.pieces -= paid;
      if (plan.cost > paid) this._addLoan('souverain', 'Recapitalisation bancaire', plan.cost - paid, C.policyRate + 0.025, 7);
      C.confidence = Math.min(98, C.confidence + 17);
      E.crisis.risk = Math.max(0.06, E.crisis.risk - 0.24);
      if (E.crisis.phase === 'krach') E.crisis.phase = 'reprise';
      for (const company of E.companies) if (company.state !== 'faillite') company.wealth *= 1.05;
      this.pushLog('🏦 Banques recapitalisées : le crédit repart, la dette publique aussi.', 'joie');
    }
    C.actionDays[action] = this.day;
    C.lastPolicyDay = this.day;
    E.history.push({ day: this.day, kind: 'banque', action, gain: plan.gain, cost: plan.cost });
    return { ok: true, plan, currency: C };
  }
  _addLoan(kind, lenderName, amount, rate, years, extra = {}) {
    const E = this.ensureEconomyState();
    const months = Math.max(12, Math.round(years * 12));
    const monthlyRate = Math.max(0.0005, rate / 12);
    const monthly = amount * monthlyRate / (1 - Math.pow(1 + monthlyRate, -months));
    const loan = { id: 'pret-' + (E.seq++), kind, lenderName, principal: amount,
      balance: amount, rate, monthly, startDay: this.day,
      untilDay: this.day + months * 30, ...extra };
    E.loans.push(loan);
    return loan;
  }
  borrowSovereign(amount, neighborId = null) {
    const E = this.ensureEconomyState();
    const qty = Math.round(amount || 0);
    const cap = Math.round(240 + this.countryPop() * 1.15 + this.tierIdx * 420
      + E.currency.confidence * 5);
    const reasons = [];
    if (!this.has('monnaie')) reasons.push('Technologie Monnaie requise.');
    if (!(qty > 0)) reasons.push('Montant positif requis.');
    if (qty > cap) reasons.push(`Plafond d’emprunt prudent : ${cap.toLocaleString('fr-CA')} pièces.`);
    if (this.sovereignDebt() + qty > cap * 1.8) reasons.push('Dette souveraine déjà trop lourde pour les prêteurs.');
    const lender = neighborId ? this.neighborRef(neighborId) : null;
    if (neighborId && (!lender || lender.annexed || this.overseasBlock(lender)))
      reasons.push('Prêteur inaccessible.');
    if (reasons.length) return { ok: false, reasons, cap };
    const burden = this.sovereignDebt() / Math.max(1, cap);
    const rate = E.currency.policyRate + 0.028 + burden * 0.045
      + Math.max(0, 58 - E.currency.confidence) * 0.0008;
    const loan = this._addLoan('souverain', lender?.name || E.currency.bankName, qty, rate, 6,
      { neighborId: lender?.id || null });
    this.res.pieces += qty;
    if (lender) lender.relation = Math.min(100, lender.relation + 2);
    this.pushLog(`🏦 Emprunt souverain : +${qty.toLocaleString('fr-CA')} pièces à ${Math.round(rate * 1000) / 10} %, service ${Math.round(loan.monthly)} pièces/mois.`, 'info');
    return { ok: true, loan, cap };
  }
  repayDebt(amount) {
    const E = this.ensureEconomyState();
    let remaining = Math.min(Math.round(amount || 0), Math.floor(this.res.pieces),
      Math.ceil(this.sovereignDebt()));
    if (!(remaining > 0)) return { ok: false, reasons: ['Aucune dette remboursable ou trésor insuffisant.'] };
    const paid = remaining;
    this.res.pieces -= remaining;
    for (const loan of E.loans.filter(l => l.kind === 'souverain' && l.balance > 0)) {
      const part = Math.min(loan.balance, remaining);
      loan.balance -= part; remaining -= part;
      if (loan.balance <= 0.01) { loan.balance = 0; loan.monthly = 0; }
      if (!remaining) break;
    }
    E.currency.confidence = Math.min(98, E.currency.confidence + 2);
    this.pushLog(`🏦 Dette remboursée : ${paid.toLocaleString('fr-CA')} pièces. Les prêteurs respirent.`, 'joie');
    return { ok: true, paid, debt: this.sovereignDebt() };
  }
  lendToNation(amount, neighborId) {
    const E = this.ensureEconomyState();
    const qty = Math.round(amount || 0);
    const n = this.neighborRef(neighborId);
    const reasons = [];
    if (!this.has('monnaie')) reasons.push('Technologie Monnaie requise.');
    if (!n || n.annexed || this.overseasBlock(n)) reasons.push('Nation emprunteuse inaccessible.');
    if (!(qty > 0) || this.res.pieces < qty) reasons.push('Trésor insuffisant pour ce prêt.');
    if (reasons.length) return { ok: false, reasons };
    const rate = E.currency.policyRate + 0.035 + Math.max(0, 35 - n.relation) * 0.0007;
    const loan = this._addLoan('creance', n.name, qty, rate, 5, { neighborId: n.id });
    this.res.pieces -= qty;
    n.relation = Math.min(100, n.relation + 5);
    this.pushLog(`🏦 Prêt à ${n.name} : ${qty.toLocaleString('fr-CA')} pièces à ${Math.round(rate * 1000) / 10} %, remboursements mensuels attendus.`, 'info');
    return { ok: true, loan };
  }
  currencyUnionPlan(neighborId) {
    const E = this.ensureEconomyState();
    const n = this.neighborRef(neighborId);
    const reasons = [];
    if (!n || n.annexed) reasons.push('Nation partenaire inconnue.');
    if (n && this.overseasBlock(n)) reasons.push(this.overseasBlock(n));
    if (!(this.assemblyUnlocked() || this.has('electricite') || this.tierIdx >= 4))
      reasons.push('Monnaie unique à l’ère moderne : Cité, Électricité ou assemblée planétaire requise.');
    if (n && !this.hasTreatyClause(n.id, 'commerce'))
      reasons.push(`Traité de commerce actif requis avec ${n.name}.`);
    if (n && E.currency.union.partners.includes(n.id)) reasons.push('Déjà membre de l’union monétaire.');
    const score = n ? Math.round(38 + n.relation * 0.42
      + (this.ensurePoliticsState().reputation - 50) * 0.28
      + (E.currency.confidence - 60) * 0.22
      + (n.temperament === 'marchand' ? 12 : n.temperament === 'fier' ? -8 : 0)
      - Math.max(0, E.currency.inflation - 0.08) * 90) : 0;
    return { ok: reasons.length === 0, reasons, neighbor: n, score,
      verdict: score >= 55 ? 'signature probable' : score >= 42 ? 'contre-proposition probable' : 'refus probable' };
  }
  proposeCurrencyUnion(neighborId) {
    const E = this.ensureEconomyState();
    const plan = this.currencyUnionPlan(neighborId);
    if (!plan.ok) return { ok: false, reasons: plan.reasons, plan };
    if (plan.score < 55) {
      plan.neighbor.relation = Math.max(-100, plan.neighbor.relation - 2);
      this.pushLog(`🪙 ${plan.neighbor.name} refuse pour l’instant la monnaie unique (${plan.score}/100) : confiance ou commerce à renforcer.`, 'alerte');
      return { ok: false, refused: true, plan };
    }
    if (!E.currency.union.active) {
      E.currency.union = { active: true,
        name: `Union du ${E.currency.name} commun`, partners: [], sinceDay: this.day };
    }
    E.currency.union.partners.push(plan.neighbor.id);
    E.currency.confidence = Math.min(98, E.currency.confidence + 5);
    E.currency.inflation = Math.max(0.005, E.currency.inflation * 0.88);
    plan.neighbor.relation = Math.min(100, plan.neighbor.relation + 8);
    this.pushLog(`🪙 ${plan.neighbor.name} adopte le ${E.currency.name} commun : commerce simplifié, souveraineté monétaire partagée.`, 'tier');
    recordEvent(this, {
      family: 'union-monetaire-' + plan.neighbor.id, category: 'gouvernance', kind: 'tier', major: true,
      title: `Naissance de l’${E.currency.union.name}`,
      text: `${plan.neighbor.name} accepte de partager le ${E.currency.name}. Les marchands cessent de changer de pièces à la frontière ; les ministres des finances, eux, commencent à se disputer poliment.`,
      actors: [], place: plan.neighbor.name,
      context: { pop: this.countryPop(), season: this.season(), tier: this.tier.id } });
    return { ok: true, plan, union: E.currency.union };
  }
  placeCounts(placeId) {
    if (placeId === 'capital') return this.buildingCounts();
    const st = this.settlementById(placeId);
    return st ? this.settlementBuildingCounts(st) : {};
  }
  placeSpecialization(placeId) {
    const place = this.placeById(placeId) || this.capitalPlace();
    const fx = biomeEffects(place, this.planet());
    const counts = this.placeCounts(placeId);
    const scores = {
      extraction: fx.stone * (1 + ((counts.mine || 0) + (counts.carriere || 0)) * 0.22),
      agriculture: fx.food * (1 + (counts.ferme || 0) * 0.12),
      foret: fx.wood * (1 + (counts.bucheron || 0) * 0.16),
      commerce: fx.trade * (1 + ((counts.marche || 0) + (counts.entrepot || 0)) * 0.18),
      savoir: fx.savoir * (1 + ((counts.universite || 0) + (counts.laboratoire || 0)) * 0.2),
      industrie: (0.72 + fx.pieces * 0.28) * (1 + ((counts.fonderie || 0) + (counts.usine || 0)) * 0.24),
    };
    const [id, score] = Object.entries(scores).sort((a, b) => b[1] - a[1])[0];
    const labels = { extraction: 'Extraction', agriculture: 'Agriculture', foret: 'Forêt',
      commerce: 'Commerce', savoir: 'Savoir', industrie: 'Industrie' };
    return { id, label: labels[id], score, effects: fx, rareBiome: place.rareBiome || null };
  }
  chainStatus(placeId = 'capital') {
    const E = this.ensureEconomyState();
    const place = this.placeById(placeId) || this.capitalPlace();
    const counts = this.placeCounts(placeId);
    const stock = this.stockOf(placeId) || {};
    const last = E.chains[placeId] || { output: {}, bottleneck: 'chaîne non mesurée', utilization: 0 };
    const stages = Object.entries(PRODUCTION_CHAINS).map(([id, def]) => ({
      id, ...def, facilities: def.buildings.reduce((n, t) => n + (counts[t] || 0), 0),
      output: last.output?.[def.output] || 0,
    }));
    return { place, counts, stock, stages, specialization: this.placeSpecialization(placeId),
      bottleneck: last.bottleneck || 'équilibrée', utilization: last.utilization || 0,
      output: last.output || {}, day: last.day || null };
  }
  productionChainsTick() {
    const E = this.ensureEconomyState();
    const places = this.territoryPlaces(false);
    for (const place of places) {
      const stock = this.stockOf(place.id);
      if (!stock) continue;
      for (const r of ['minerai', 'metal', 'produits']) if (typeof stock[r] !== 'number') stock[r] = 0;
      const counts = this.placeCounts(place.id);
      const spec = this.placeSpecialization(place.id);
      const fx = spec.effects;
      let staffing = 1;
      if (place.id === 'capital') {
        const jobs = Math.max(1, this.jobsTotal());
        const workforce = this.agents.filter(a => a.age >= 14 && a.age < 70).length
          + (this.aggregatePop || 0) * 0.52;
        staffing = Math.max(0.25, Math.min(1, workforce / jobs));
      } else {
        const st = this.settlementById(place.id);
        const stats = this.settlementStats(st);
        staffing = stats.jobs ? Math.max(0.25, Math.min(1, (st.pop * 0.52) / stats.jobs)) : 0.6;
      }
      const companyBoost = 1 + Math.min(0.14, E.companies
        .filter(c => c.placeId === place.id && c.state !== 'faillite').length * 0.045);
      const output = { minerai: 0, metal: 0, produits: 0 };
      const extractionFacilities = (counts.mine || 0) * 1.7 + (counts.carriere || 0) * 0.42;
      output.minerai = extractionFacilities * 58 * staffing * fx.stone * companyBoost
        / (1 + extractionFacilities / 38);
      stock.minerai += output.minerai;
      let bottleneck = extractionFacilities ? 'équilibrée' : 'aucune extraction (mine ou carrière)';
      let utilization = extractionFacilities ? 0.72 : 0;
      const foundryCapacity = (counts.fonderie || 0) * 82 * staffing * companyBoost
        * (this.has('electricite') ? 1.16 : 1);
      if (foundryCapacity > 0) {
        output.metal = Math.min(foundryCapacity, stock.minerai / 1.35, stock.bois / 0.45);
        stock.minerai -= output.metal * 1.35;
        stock.bois -= output.metal * 0.45;
        stock.metal += output.metal;
        utilization = Math.max(utilization, output.metal / foundryCapacity);
        if (output.metal < foundryCapacity * 0.55)
          bottleneck = stock.minerai < stock.bois ? 'minerai insuffisant pour les fonderies'
            : 'bois de chauffe insuffisant';
        else if (output.metal >= foundryCapacity * 0.96) bottleneck = 'capacité des fonderies saturée';
        this.pollution = Math.min(4, (this.pollution || 0) + (counts.fonderie || 0) * 0.0016);
      } else if ((counts.usine || 0) > 0) bottleneck = 'aucune fonderie pour alimenter les usines';
      const factoryCapacity = (counts.usine || 0) * 138 * staffing * companyBoost
        * (this.has('electricite') ? 1.2 : 1);
      let factoryOutput = 0;
      if (factoryCapacity > 0) {
        factoryOutput = Math.min(factoryCapacity, stock.metal / 0.75, stock.bois / 0.35);
        stock.metal -= factoryOutput * 0.75;
        stock.bois -= factoryOutput * 0.35;
        utilization = Math.max(utilization, factoryOutput / factoryCapacity);
        if (factoryOutput < factoryCapacity * 0.55 && ['équilibrée', 'capacité des fonderies saturée'].includes(bottleneck)) bottleneck = 'métal insuffisant pour les usines';
        else if (factoryOutput >= factoryCapacity * 0.96) bottleneck = 'capacité des usines saturée';
        this.pollution = Math.min(4, (this.pollution || 0) + (counts.usine || 0) * 0.002);
      }
      const workshopCapacity = (counts.atelier || 0) * 44 * staffing * companyBoost;
      let workshopOutput = 0;
      if (workshopCapacity > 0) {
        workshopOutput = Math.min(workshopCapacity, stock.bois / 0.8, stock.pierre / 0.35);
        stock.bois -= workshopOutput * 0.8;
        stock.pierre -= workshopOutput * 0.35;
        utilization = Math.max(utilization, workshopOutput / Math.max(1, workshopCapacity));
        if (!factoryCapacity && workshopOutput < workshopCapacity * 0.5)
          if (bottleneck === 'équilibrée') bottleneck = 'bois ou pierre insuffisants pour les ateliers';
      }
      output.produits = factoryOutput + workshopOutput;
      stock.produits += output.produits;
      const cap = place.id === 'capital' ? this.stockCap()
        : 1200 + (counts.grenier || 0) * 1000 + (counts.entrepot || 0) * 900 + place.pop * 6;
      for (const r of ['minerai', 'metal', 'produits'])
        if (stock[r] > cap) stock[r] = cap + (stock[r] - cap) * 0.82;
      E.chains[place.id] = { day: this.day, output, bottleneck,
        utilization: Math.max(0, Math.min(1, utilization)),
        specialization: spec.id, specializationLabel: spec.label };
    }
    return E.chains;
  }
  companyCandidate() {
    const E = this.ensureEconomyState();
    const founders = new Set(E.companies.filter(c => c.state !== 'faillite').map(c => c.founderId));
    return this.agents
      .filter(a => a.age >= 20 && a.age < 72 && !founders.has(a.id))
      .map(a => ({ agent: a, score: this.talentScores(a).commerce
        + Math.min(35, (a.wealth || 0) * 0.35)
        + (a.trait === 'ambitieux' ? 14 : 0)
        + (['marchand', 'artisan', 'banquier'].includes(a.job) ? 10 : 0) }))
      .sort((a, b) => b.score - a.score)[0] || null;
  }
  foundCompany(opts = {}) {
    const E = this.ensureEconomyState();
    const candidate = opts.agentId
      ? { agent: this.agents.find(a => a.id === opts.agentId), score: 60 }
      : this.companyCandidate();
    const reasons = [];
    if (!this.has('monnaie')) reasons.push('Technologie Monnaie requise.');
    if (!opts.force && this.countryPop() < 120) reasons.push('Population du pays de 120 habitants requise.');
    if (!candidate?.agent) reasons.push('Aucun notable marchand disponible pour fonder une compagnie.');
    const cap = 1 + this.tierIdx + Math.floor(this.countryPop() / 1800);
    if (!opts.force && E.companies.filter(c => c.state !== 'faillite').length >= cap)
      reasons.push(`Le pays porte déjà ${cap} compagnies actives pour son échelle.`);
    const encouragement = opts.player ? Math.round(70 + this.countryPop() * 0.08) : 0;
    if (encouragement && this.res.pieces < encouragement)
      reasons.push(`Il manque ${encouragement - Math.floor(this.res.pieces)} pièces d’encouragement public.`);
    if (reasons.length) return { ok: false, reasons, cap, encouragement };
    const founder = candidate.agent;
    const placeId = opts.placeId && this.stockOf(opts.placeId) ? opts.placeId : 'capital';
    const place = this.placeById(placeId) || this.capitalPlace();
    const counts = this.placeCounts(placeId);
    const sectorScores = Object.entries(COMPANY_SECTORS).map(([id, def]) => ({
      id, score: def.buildings.reduce((n, t) => n + (counts[t] || 0) * 3, 0)
        + (this.placeSpecialization(placeId).id === 'extraction' && id === 'mines' ? 5 : 0)
        + (this.placeSpecialization(placeId).id === 'industrie' && id === 'fabriques' ? 5 : 0)
        + (this.placeSpecialization(placeId).id === 'commerce' && id === 'commerce' ? 5 : 0)
        + this.economyRoll() * 2,
    })).sort((a, b) => b.score - a.score);
    const sector = COMPANY_SECTORS[opts.sector] ? opts.sector : sectorScores[0].id;
    if (encouragement) this.res.pieces -= encouragement;
    const commerce = this.talentScores(founder).commerce;
    const capital = Math.round(170 + (founder.wealth || 0) * 16 + commerce * 4.2
      + this.countryPop() * 0.24 + encouragement * 1.4);
    const company = {
      id: 'compagnie-' + (E.seq++),
      name: companyName(this.worldSeed ?? this.seed ?? 0, founder.name, sector, place.name, E.seq),
      founderId: founder.id, founderName: founder.name, lineage: founder.lineage || null,
      sector, placeId, placeName: place.name, foundedDay: this.day,
      capital, wealth: capital, debt: 0,
      employees: Math.max(4, Math.min(Math.round(this.countryPop() * 0.09), Math.round(10 + capital / 42))),
      revenueMonthly: 0, profitMonthly: 0, influence: 0.05, state: 'privee',
      laissezFaire: false, lossStreak: 0, lastActionDay: -9999, history: [],
    };
    E.companies.push(company);
    E.lastCompanyDay = this.day;
    founder.wealth = Math.max(0, (founder.wealth || 0) * 0.72);
    this.pushLog(`🏢 ${founder.name} fonde ${company.name} (${COMPANY_SECTORS[sector].name.toLowerCase()}) avec ${capital.toLocaleString('fr-CA')} pièces et ${company.employees} employés.`, 'tier');
    recordEvent(this, {
      family: 'compagnie-' + company.id, category: 'gouvernance', kind: 'tier', major: true,
      title: `Naissance de ${company.name}`,
      text: `${founder.name} réunit associés, hangars et promesses pour fonder ${company.name}. Le pays découvre qu’une signature peut parfois peser autant qu’un décret.`,
      actors: [founder.name], place: place.name,
      context: { pop: this.countryPop(), season: this.season(), tier: this.tier.id } });
    return { ok: true, company, encouragement, cap };
  }
  companyById(id) {
    return this.ensureEconomyState().companies.find(c => c.id === id) || null;
  }
  companyActionPlan(id, action) {
    const E = this.ensureEconomyState();
    const company = this.companyById(id);
    const reasons = [];
    const defs = {
      partenariat: { name: 'Partenariat public-privé', icon: '🤝',
        desc: 'L’État investit et siège au conseil : dividendes, influence bornée, croissance modérée.' },
      nationaliser: { name: 'Nationaliser', icon: '🏛️',
        desc: 'Compensation au fondateur, profits au trésor, influence privée éteinte.' },
      laisser: { name: 'Laisser faire', icon: '🌬️',
        desc: 'Aucune tutelle : croissance et inégalités montent, le magnat devient un pouvoir.' },
      taxer: { name: 'Taxe exceptionnelle', icon: '🧾',
        desc: 'Prélèvement immédiat sur la fortune de la compagnie, confiance entamée.' },
      pret: { name: 'Prêt bancaire public', icon: '🏦',
        desc: 'Crédit du trésor ou des banques : la compagnie grandit, sa dette aussi.' },
    };
    const def = defs[action];
    if (!company) reasons.push('Compagnie inconnue.');
    if (!def) reasons.push('Décision inconnue.');
    if (company?.state === 'faillite') reasons.push('Compagnie en faillite : plus rien à décider.');
    if (company && this.day - (company.lastActionDay ?? -9999) < 180 && action !== 'laisser')
      reasons.push('Décision récente sur cette compagnie : 180 jours entre deux interventions.');
    let cost = 0, gain = 0;
    if (company && action === 'partenariat') cost = Math.round(company.wealth * 0.12);
    if (company && action === 'nationaliser') cost = Math.round(company.wealth * 0.42);
    if (company && action === 'pret') cost = Math.round(company.wealth * 0.35);
    if (company && action === 'taxer') gain = Math.round(company.wealth * 0.16);
    if (cost && this.res.pieces < cost)
      reasons.push(`Il manque ${cost - Math.floor(this.res.pieces)} pièces au trésor.`);
    if (action === 'pret' && !this.bankCount() && !this.has('monnaie'))
      reasons.push('Monnaie et banque requises pour prêter.');
    return { ok: reasons.length === 0, reasons, company, action, def, cost, gain,
      pending: E.pendingCompanyChoice?.companyId === id };
  }
  actOnCompany(id, action) {
    const E = this.ensureEconomyState();
    const plan = this.companyActionPlan(id, action);
    if (!plan.ok) return { ok: false, reasons: plan.reasons, plan };
    const company = plan.company;
    const founder = this.agents.find(a => a.id === company.founderId);
    if (plan.cost) this.res.pieces -= plan.cost;
    if (action === 'partenariat') {
      company.state = 'partenaire'; company.wealth += plan.cost * 0.8;
      company.influence = Math.min(0.34, company.influence);
      this.pushLog(`🤝 Partenariat avec ${company.name} : l’État investit ${plan.cost.toLocaleString('fr-CA')} pièces et borne son influence.`, 'joie');
    } else if (action === 'nationaliser') {
      company.state = 'nationalisee'; company.influence = 0.04;
      if (founder) { founder.wealth += plan.cost * 0.08; founder.mood = Math.max(5, founder.mood - 12); }
      this.inequality = Math.max(0, this.inequality - 0.04);
      this.unrest = Math.min(100, (this.unrest || 0) + (this.laws.proprietePrivee ? 4 : 1));
      this.pushLog(`🏛️ ${company.name} est nationalisée pour ${plan.cost.toLocaleString('fr-CA')} pièces de compensation.`, 'tier');
    } else if (action === 'laisser') {
      company.laissezFaire = true;
      this.inequality = Math.min(1, this.inequality + 0.025);
      this.pushLog(`🌬️ Laisser-faire pour ${company.name} : le magnat grandira sans tutelle.`, 'alerte');
    } else if (action === 'taxer') {
      company.wealth -= plan.gain;
      this.res.pieces += plan.gain;
      E.currency.confidence = Math.max(5, E.currency.confidence - 3);
      this.pushLog(`🧾 Taxe exceptionnelle sur ${company.name} : +${plan.gain.toLocaleString('fr-CA')} pièces au trésor.`, 'info');
    } else if (action === 'pret') {
      const loan = this._addLoan('compagnie', company.name, plan.cost,
        E.currency.policyRate + 0.03, 5, { companyId: company.id });
      company.debt = (company.debt || 0) + plan.cost;
      company.wealth += plan.cost;
      company.loanId = loan.id;
      this.pushLog(`🏦 Prêt public à ${company.name} : ${plan.cost.toLocaleString('fr-CA')} pièces, service ${Math.round(loan.monthly)} pièces/mois.`, 'info');
    }
    company.lastActionDay = this.day;
    company.history.push({ day: this.day, action, cost: plan.cost, gain: plan.gain });
    if (E.pendingCompanyChoice?.companyId === id) E.pendingCompanyChoice = null;
    E.lastCompanyChoiceDay = this.day;
    return { ok: true, company, plan };
  }
  companiesTick() {
    const E = this.ensureEconomyState();
    const cap = 1 + this.tierIdx + Math.floor(this.countryPop() / 1800);
    if (this.has('monnaie') && this.countryPop() >= 160
      && (this.countB('marche') || this.countB('atelier') || this.countB('banque'))
      && E.companies.filter(c => c.state !== 'faillite').length < cap
      && this.day - E.lastCompanyDay > 540 && this.economyRoll() < 0.34)
      this.foundCompany();
    const sanctions = this.ensurePoliticsState().assembly.sanctions;
    const sanctionLevel = sanctions.level > 0 && sanctions.untilDay > this.day ? sanctions.level : 0;
    const war = (this.wars || []).length > 0;
    const dynasticLineages = new Set(this.activeTreaties()
      .filter(t => t.clauses.includes('mariage'))
      .map(t => t.marriage?.lineage || t.marriage?.localLineage).filter(Boolean));
    for (const company of E.companies) {
      if (company.state === 'faillite') continue;
      const def = COMPANY_SECTORS[company.sector] || COMPANY_SECTORS.commerce;
      const priceRatio = (E.market.prices[def.good] || def.margin)
        / Math.max(0.01, MARKET_GOODS[def.good].base * E.currency.priceLevel);
      const chain = E.chains[company.placeId];
      const chainBoost = 1 + Math.min(0.22, (chain?.output?.[def.good] || 0) / 520);
      const demand = Math.max(0.55, Math.min(1.45,
        0.78 + Math.log10(Math.max(10, this.countryPop())) * 0.12
        + this.politicsEffects().trade * 0.12));
      let factor = demand * chainBoost * (0.82 + priceRatio * 0.2)
        * this.economyEffects().credit;
      if (sanctionLevel) factor *= Math.max(0.58, 1 - sanctionLevel * 0.13);
      if (war) factor *= ['mines', 'fabriques'].includes(company.sector) ? 1.08 : 0.82;
      if (company.lineage && dynasticLineages.has(company.lineage)) factor *= 1.07;
      if (company.laissezFaire) factor *= 1.1;
      if (company.state === 'nationalisee') factor *= 0.92;
      if (E.crisis.phase === 'krach') factor *= 0.72;
      const revenue = company.employees * (2.1 + (E.market.prices[def.good] || 1) * 1.25) * factor;
      const debtService = E.loans
        .filter(l => l.companyId === company.id && l.balance > 0)
        .reduce((sum, l) => sum + l.monthly, 0);
      const costs = revenue * (1 - def.margin) + company.employees * 0.52 + debtService;
      const profit = revenue - costs;
      company.revenueMonthly = revenue;
      company.profitMonthly = profit;
      company.wealth += profit;
      company.lossStreak = profit < 0 ? (company.lossStreak || 0) + 1 : 0;
      const founder = this.agents.find(a => a.id === company.founderId);
      if (profit > 0) {
        const tax = Math.min(180, profit * (this.laws.taxes / 100) * 0.34);
        this.res.pieces += tax;
        if (company.state === 'nationalisee') this.res.pieces += Math.min(220, profit * 0.42);
        if (company.state === 'partenaire') this.res.pieces += Math.min(140, profit * 0.16);
        if (founder) founder.wealth += Math.min(9, profit * 0.012);
        company.employees = Math.min(Math.round(this.countryPop() * 0.22),
          company.employees + Math.max(0, Math.round(profit / 95)));
      } else {
        company.employees = Math.max(2, company.employees - Math.max(1, Math.round(-profit / 110)));
      }
      company.influence = Math.max(0.02, Math.min(0.86, Math.max((company.influence || 0) * 0.985,
        company.wealth / Math.max(1, company.wealth + this.res.pieces + this.treasuryCap() * 0.35)
        + company.employees / Math.max(80, this.countryPop()) * 0.35)));
      if (company.state === 'partenaire') company.influence = Math.min(0.34, company.influence);
      if (company.state === 'nationalisee') company.influence = 0.04;
      if (company.wealth < -50 || (company.lossStreak >= 6 && company.wealth < 80)) {
        company.state = 'faillite';
        company.employees = 0;
        company.influence = 0;
        if (founder) founder.wealth *= 0.45;
        E.currency.confidence = Math.max(5, E.currency.confidence - 6);
        this.unrest = Math.min(100, (this.unrest || 0) + 3);
        this.pushLog(`🏚️ Faillite de ${company.name} : employés dispersés, créanciers furieux, fondateur ruiné.`, 'alerte');
        recordEvent(this, {
          family: 'faillite-' + company.id, category: 'gouvernance', kind: 'alerte', major: true,
          title: `La chute de ${company.name}`,
          text: `${company.founderName} voit ${company.name} s’effondrer après des mois de pertes. Les hangars se vident, mais le pays apprend ce que le crédit coûte quand la confiance s’en va.`,
          actors: [company.founderName], place: company.placeName,
          context: { pop: this.countryPop(), season: this.season(), tier: this.tier.id } });
        continue;
      }
      const threshold = Math.max(650, this.res.pieces * 0.78, this.treasuryCap() * 0.42);
      if (!E.pendingCompanyChoice && company.state === 'privee'
        && company.wealth > threshold && company.influence > 0.3
        && this.day - E.lastCompanyChoiceDay > 720) {
        E.pendingCompanyChoice = { companyId: company.id, sinceDay: this.day,
          wealth: Math.round(company.wealth), threshold: Math.round(threshold) };
        this.pushLog(`🏢 ${company.name} pèse ${Math.round(company.wealth).toLocaleString('fr-CA')} pièces, plus que le seuil du trésor : partenariat, nationalisation, taxe ou laisser-faire dans Monde → Économie.`, 'alerte');
        recordEvent(this, {
          family: 'magnat-' + company.id, category: 'gouvernance', kind: 'decision', major: true,
          title: `${company.founderName}, magnat de ${company.placeName}`,
          text: `${company.name} emploie ${company.employees} personnes et dépasse le seuil de richesse du trésor. Le conseil murmure qu’un décret ne suffit plus quand un carnet de commandes tient la ville.`,
          actors: [company.founderName], place: company.placeName,
          context: { pop: this.countryPop(), season: this.season(), tier: this.tier.id } });
      }
    }
  }
  financeTick() {
    const E = this.ensureEconomyState();
    const C = E.currency;
    // Service de la dette et créances, mensuel et borné.
    for (const loan of E.loans) {
      if (loan.balance <= 0) continue;
      const interest = loan.balance * loan.rate / 12;
      if (loan.kind === 'creance') {
        const payment = Math.min(loan.balance + interest, loan.monthly);
        this.res.pieces += payment;
        loan.balance = Math.max(0, loan.balance + interest - payment);
        if (loan.balance <= 0.01) { loan.balance = 0; loan.monthly = 0; }
      } else if (loan.kind === 'souverain') {
        const due = Math.min(loan.balance + interest, loan.monthly);
        const paid = Math.min(this.res.pieces, due);
        this.res.pieces -= paid;
        loan.balance = Math.max(0, loan.balance + interest - paid);
        if (paid < due - 0.01) {
          C.confidence = Math.max(5, C.confidence - 2.5);
          if (this.day % 180 < 30)
            this.pushLog('🏦 Service de la dette difficile : les intérêts se capitalisent, la confiance baisse.', 'alerte');
        }
        if (loan.balance <= 0.01) { loan.balance = 0; loan.monthly = 0; }
      } else if (loan.kind === 'compagnie') {
        loan.balance = Math.max(0, loan.balance + interest - loan.monthly);
        const company = this.companyById(loan.companyId);
        if (company) company.debt = loan.balance;
        if (loan.balance <= 0.01) { loan.balance = 0; loan.monthly = 0; }
      }
    }
    E.loans = E.loans.filter(l => l.balance > 0.01 || this.day - l.startDay < 720);
    const sanctions = this.ensurePoliticsState().assembly.sanctions;
    const sanctionLevel = sanctions.level > 0 && sanctions.untilDay > this.day ? sanctions.level : 0;
    const cycle = this.ensurePoliticsState().cycle;
    const debtBurden = this.sovereignDebt()
      / Math.max(1, this.treasuryCap() + this.countryPop() * 2);
    const inflationTarget = Math.max(-0.01, Math.min(0.38,
      0.018 + C.emissionPressure
      + (C.policyRate < 0.025 ? 0.02 : 0)
      - Math.max(0, C.policyRate - 0.05) * 0.55
      + sanctionLevel * 0.008 + ((this.wars || []).length ? 0.007 : 0)
      + Math.max(0, debtBurden - 0.45) * 0.035
      - Math.max(0, C.confidence - 72) * 0.00035));
    C.inflation += (inflationTarget - C.inflation) * 0.3;
    C.priceLevel = Math.max(0.35, Math.min(12, C.priceLevel * (1 + C.inflation / 12)));
    C.supplyIndex *= 1 + Math.max(-0.01, C.emissionPressure * 0.22 + C.inflation / 24);
    C.emissionPressure *= 0.8;
    const confidenceTarget = Math.max(8, Math.min(96,
      58 + (this.ensurePoliticsState().reputation - 50) * 0.24
      + Math.min(9, this.bankCount() * 2.2)
      + (C.reserveRatio - 0.18) * 24
      - Math.max(0, C.inflation - 0.06) * 95
      - debtBurden * 17 - sanctionLevel * 5
      - ((this.wars || []).length ? 5 : 0)
      - cycle.corruption * 13
      + (C.union.active ? 4 : 0)));
    C.confidence += (confidenceTarget - C.confidence) * 0.16;
    const companyLeverage = E.companies.filter(c => c.state !== 'faillite').length
      ? E.companies.reduce((sum, c) => sum + (c.debt || 0) / Math.max(80, c.wealth), 0)
        / Math.max(1, E.companies.filter(c => c.state !== 'faillite').length) : 0;
    const risk = Math.max(0.04, Math.min(0.97,
      0.16 + Math.max(0, C.inflation - 0.07) * 1.5
      + Math.max(0, 55 - C.confidence) * 0.008
      + debtBurden * 0.24 + companyLeverage * 0.16
      + sanctionLevel * 0.055 + ((this.wars || []).length ? 0.05 : 0)
      + (cycle.phase === 'decadence' ? 0.08 : cycle.phase === 'effondrement' ? 0.14 : 0)
      - Math.max(0, C.reserveRatio - 0.18) * 0.35));
    E.crisis.risk += (risk - E.crisis.risk) * 0.35;
    if (E.crisis.phase === 'calme' && E.crisis.risk > 0.5 && this.has('monnaie')) {
      E.crisis.phase = 'tension'; E.crisis.sinceDay = this.day;
      this.pushLog(`🏦 Tension financière : risque de krach ${Math.round(E.crisis.risk * 100)} %. Réserves, garantie des dépôts ou resserrement peuvent encore éviter la panique.`, 'alerte');
    } else if (E.crisis.phase === 'tension') {
      if (E.crisis.risk < 0.42) {
        E.crisis.phase = 'calme'; E.crisis.sinceDay = this.day;
        this.pushLog('🏦 La tension financière retombe : les banques rouvrent leurs guichets sans file.', 'joie');
      } else if (this.day - E.crisis.sinceDay >= 90
        && (E.crisis.risk > 0.9 || (E.crisis.risk > 0.76 && this.economyRoll() < 0.24))) {
        E.crisis.phase = 'krach'; E.crisis.sinceDay = this.day; E.crisis.lastCrashDay = this.day;
        C.confidence = Math.max(5, C.confidence - 18);
        const treasuryLoss = Math.min(this.res.pieces, this.res.pieces * 0.08 + this.countryPop() * 0.05);
        this.res.pieces -= treasuryLoss;
        for (const company of E.companies) if (company.state !== 'faillite') {
          company.wealth *= 0.72;
          company.employees = Math.max(2, Math.round(company.employees * 0.82));
        }
        this.unrest = Math.min(100, (this.unrest || 0) + 6);
        this.marketShock('produits', 0.78, 180, 'krach financier');
        this.marketShock('nourriture', 1.14, 180, 'ruée sur les vivres pendant le krach');
        this.pushLog('📉 KRACH : compagnies dévaluées, confiance brisée, trésor entamé. Garantie, recapitalisation et réserves peuvent relever le pays — aucun game over.', 'alerte');
        recordEvent(this, {
          family: 'krach-' + this.day, category: 'gouvernance', kind: 'alerte', major: true,
          title: 'Le jour où les guichets ont fermé',
          text: `La confiance dans le ${C.name} s’effondre après des mois de tension annoncée. Les compagnies perdent un quart de leur valeur, mais les greniers, les lignées et les routes demeurent : le relèvement commence par des décisions, pas par un miracle comptable.`,
          actors: [], place: 'Capitale',
          context: { pop: this.countryPop(), season: this.season(), tier: this.tier.id } });
      }
    } else if (E.crisis.phase === 'krach' && this.day - E.crisis.sinceDay >= 180) {
      E.crisis.phase = 'reprise'; E.crisis.sinceDay = this.day;
      this.pushLog('🌅 Reprise financière : le crédit revient prudemment, les compagnies réembauchent.', 'joie');
    } else if (E.crisis.phase === 'reprise' && this.day - E.crisis.sinceDay >= 180) {
      E.crisis.phase = 'calme'; E.crisis.sinceDay = this.day;
    }
  }
  economyTick() {
    if (this.day % 30 !== 0) return;
    this.ensureEconomyState();
    this.productionChainsTick();
    this.financeTick();
    this.updateMarket();
    this.companiesTick();
  }


  // ---------- diplomatie, guerre, alertes (décisions Pablo 2026-12-30) ----------
  // Conquêtes et alliances possibles ; on peut perdre des territoires,
  // jamais la partie. Alertes graduées avant toute perte majeure.
  militaryPower() {
    const allies = (this.neighbors || []).filter(n => n.allied && !n.annexed).length;
    const protectedPop = this.activeTreaties().filter(t => t.clauses.includes('protection'))
      .reduce((sum, t) => sum + (this.neighborRef(t.neighborId)?.pop || 0), 0);
    return Math.round(this.countryPop() * 0.08 + this.countB('garde') * 60
      + (this.has('ingenierie') ? this.countryPop() * 0.03 : 0)
      + (this.has('electricite') ? this.countryPop() * 0.05 : 0)
      + allies * this.countryPop() * 0.025 + protectedPop * 0.018);
  }
  proposeAlliance(idx) {
    const n = this.neighbors[idx];
    if (!n || n.allied || n.annexed || n.relation < 45 || this.tierIdx < 2 || this.overseasBlock(n)) return false;
    const res = this.signTreaty(n.id, ['protection', 'nonAgression', 'respect'], 15,
      { force: true, free: true, origin: 'alliance' });
    return res.ok;
  }
  // Alertes graduées et explicites (jamais de destruction surprise).
  alerts() {
    const out = [];
    const daysFood = this.pop > 0 ? this.res.nourriture / (this.pop * 0.62) : 999;
    const foodNet = (this._prod?.food || 0) - this.pop * 0.62;
    const forecast = this.seasonalForecast();
    if (daysFood < 14 || (daysFood < 25 && foodNet < 0))
      out.push({ level: 3, text: `🚨 Nourriture : ${Math.floor(daysFood)} jours de réserves, bilan ${foodNet >= 0 ? '+' : ''}${foodNet.toFixed(1)}/jour. Famine imminente si rien ne change.` });
    else if (daysFood < 35 && foodNet < this.pop * 0.05)
      out.push({ level: 2, text: `⚠️ Nourriture : ${Math.floor(daysFood)} jours de réserves, bilan ${foodNet >= 0 ? '+' : ''}${foodNet.toFixed(1)}/jour. Fermes, grenier ou commerce conseillés.` });
    else if (!forecast.ready && this.pop > 40)
      out.push({ level: 1, text: `Réserves : ${forecast.advice}` });
    const svc = this.services();
    if (this.pop > 80 && svc.index < 0.45) out.push({ level: 2, text: `⚠️ Services débordés (${Math.round(svc.index * 100)} %) : départs et maladies en hausse.` });
    else if (this.pop > 80 && svc.index < 0.6) out.push({ level: 1, text: `Services tendus (${Math.round(svc.index * 100)} %) : eau, santé, éducation ou parcs à renforcer.` });
    if (this.res.pieces < 5 && this.tierIdx >= 2) out.push({ level: 2, text: '⚠️ Trésor vide : entretien et salaires impayés, services dégradés.' });
    if ((this.unrest || 0) > 55) out.push({ level: 3, text: '🚨 Agitation critique : révolte probable. Baisse les taxes, aide sociale ou garde.' });
    else if ((this.unrest || 0) > 35) out.push({ level: 1, text: 'Agitation en hausse : écoute les factions.' });
    for (const n of this.neighbors || []) {
      if (!n.annexed && n.relation < -45) out.push({ level: 2, text: `⚠️ ${n.name} est hostile (relation ${Math.round(n.relation)}) : prépare la garde et les réserves, ou apaise par un don.` });
    }
    for (const st of this.settlements || []) {
      const stats = this.settlementStats(st);
      if (st.pop > 25 && stats.foodDays < 18)
        out.push({ level: stats.foodDays < 8 ? 3 : 2, text: `${stats.foodDays < 8 ? '🚨' : '⚠️'} ${st.name} : ${stats.foodDays} jours de nourriture locale. Envoie un convoi ou bâtis des fermes là-bas.` });
    }
    for (const infra of this.infrastructures || [])
      if (infra.construction <= 0 && (infra.condition ?? 1) < 0.55)
        out.push({ level: 1, text: `🔧 ${INFRASTRUCTURES[infra.type].name} ${infra.fromName} → ${infra.toName} se dégrade (${Math.round(infra.condition * 100)} %) : le trésor doit suivre l’entretien.` });
    for (const claim of this.territoryClaims().filter(c => c.owner === 'joueur' && c.disputed))
      out.push({ level: 1, text: `🗺️ Frontière disputée autour de ${claim.name} avec ${claim.disputedWith.join(', ')} : population, bâtiments et infrastructures renforcent la revendication.` });
    for (const d of this.ensureLivingState().disasters) {
      const stage = DISASTERS[d.type].chain[d.stage];
      out.push({ level: Math.max(1, stage.warning), text: `${DISASTERS[d.type].icon} ${DISASTERS[d.type].name} à ${d.placeName} : ${stage.name.toLowerCase()}, étape suivante dans ${Math.max(0, d.nextDay - this.day)} jours. Préparation ${Math.round(d.preparedness * 100)} % — Monde → Monde vivant.` });
    }
    const outbreak = this.activeOutbreak();
    if (outbreak) {
      const cases = Object.values(outbreak.places).reduce((sum, x) => sum + x.cases, 0);
      const places = Object.keys(outbreak.places).length;
      out.push({ level: cases > this.countryPop() * 0.04 ? 3 : 2,
        text: `🦠 ${outbreak.name} : ${Math.round(cases)} cas actifs dans ${places} lieu${places > 1 ? 'x' : ''}, remède ${Math.round(outbreak.cure || 0)} %${outbreak.deployed ? ' déployé' : ''}. Quarantaine et santé dans Monde → Monde vivant.` });
    }
    for (const sp of this.ensureLivingState().species)
      if (sp.discovered && !sp.extinct && this.speciesHealth(sp) < 0.2 && this.playerOnContinent(sp.continentId))
        out.push({ level: 1, text: `${sp.icon} ${sp.name} décline (${Math.round(this.speciesHealth(sp) * 100)} % de son habitat) : protection conseillée.` });
    const P = this.ensurePeopleState();
    for (const quest of P.quests.filter(q => q.status === 'proposee'))
      out.push({ level: 1, text: `${quest.icon} Quête en attente : ${quest.title} — à décider dans Peuple → Quêtes avant l’an ${Math.floor(quest.expiresDay / 360) + 1}.` });
    for (const st of this.settlements || []) {
      const culture = this.cultureOf(st.id);
      if (culture && culture.tension > 0.42)
        out.push({ level: 2, text: `🎭 Tension culturelle à ${st.name} (${Math.round(culture.tension * 100)} %) : langue ${culture.language}, divergence ${Math.round(culture.divergence * 100)} %. Festival, autonomie ou école bilingue dans Monde.` });
      const edu = this.educationOf(st.id);
      if (edu.brainDrain > 0.55)
        out.push({ level: 1, text: `🎓 Fuite des cerveaux à ${st.name} : les talents alphabétisés partent. Université, laboratoire ou bourses conseillés.` });
    }
    if (P.religions.length > 1 && P.religionPolicy === 'etat')
      out.push({ level: 1, text: `✦ ${P.religions.length} religions coexistent sous une religion d’État : les minorités grondent. Tolérance possible dans Politique → Foi.` });
    const politics = this.ensurePoliticsState();
    for (const proposal of politics.proposals)
      out.push({ level: 1, text: `📜 Proposition de ${proposal.neighborName} : ${proposal.clauses.map(c => TREATY_CLAUSES[c].name.toLowerCase()).join(', ')} — à décider dans Monde → Politique mondiale.` });
    for (const treaty of this.activeTreaties().filter(t => t.expiresDay - this.day < 360))
      out.push({ level: 1, text: `📜 ${treaty.name} expire dans moins d’un an : renouveler ou préparer la suite.` });
    if (politics.assembly.sanctions.level > 0 && politics.assembly.sanctions.untilDay > this.day)
      out.push({ level: 2, text: `🚫 Sanctions internationales niveau ${politics.assembly.sanctions.level} (${politics.assembly.sanctions.reason}) : conformité ou défiance dans Monde → Politique mondiale.` });
    if (['decadence', 'effondrement'].includes(politics.cycle.phase))
      out.push({ level: politics.cycle.phase === 'effondrement' ? 3 : 2,
        text: `${CYCLE_PHASES[politics.cycle.phase].icon} ${CYCLE_PHASES[politics.cycle.phase].name} : corruption ${Math.round(politics.cycle.corruption * 100)} %, inégalités ${Math.round(this.inequality * 100)} %. Réforme, redistribution ou mécénat dans Monde → Politique mondiale.` });
    const economy = this.ensureEconomyState();
    if (this.has('monnaie') && economy.currency.inflation > 0.24)
      out.push({ level: 3, text: `🪙 Inflation galopante (${Math.round(economy.currency.inflation * 100)} %/an) : resserrer le crédit, renforcer les réserves ou cesser d’émettre dans Monde → Économie.` });
    else if (this.has('monnaie') && economy.currency.inflation > 0.11)
      out.push({ level: 2, text: `🪙 Inflation élevée (${Math.round(economy.currency.inflation * 100)} %/an) : les prix du marché mondial montent plus vite que les salaires.` });
    if (economy.crisis.phase === 'tension')
      out.push({ level: 2, text: `🏦 Tension financière (risque de krach ${Math.round(economy.crisis.risk * 100)} %) : réserves, garantie des dépôts ou resserrement avant la panique.` });
    else if (economy.crisis.phase === 'krach')
      out.push({ level: 3, text: '📉 Krach financier en cours : recapitaliser ou garantir les dépôts dans Monde → Économie pour relever le crédit.' });
    const debtService = this.debtServiceMonthly();
    if (debtService > Math.max(45, this.countryPop() * 0.09))
      out.push({ level: 2, text: `🏦 Service de la dette lourd (${Math.round(debtService)} pièces/mois, dette ${Math.round(this.sovereignDebt()).toLocaleString('fr-CA')}) : rembourser ou croître avant que les intérêts ne mangent le trésor.` });
    if (economy.pendingCompanyChoice) {
      const company = this.companyById(economy.pendingCompanyChoice.companyId);
      if (company) out.push({ level: 2, text: `🏢 ${company.name} dépasse le seuil de richesse du trésor (${Math.round(company.wealth).toLocaleString('fr-CA')} pièces, influence ${Math.round(company.influence * 100)} %) : partenariat, nationalisation, taxe ou laisser-faire dans Monde → Économie.` });
    }
    for (const place of this.territoryPlaces(false)) {
      const chain = economy.chains[place.id];
      if (chain && chain.bottleneck && chain.bottleneck !== 'équilibrée'
        && (this.placeCounts(place.id).usine || this.placeCounts(place.id).fonderie))
        out.push({ level: 1, text: `🏭 Chaîne de production à ${place.name} : ${chain.bottleneck}. Convois d’intrants ou nouvel atelier dans Monde → Économie.` });
    }
    const future = this.ensureFutureState();
    const urbanFx = this.urbanEffects();
    if (urbanFx.total && urbanFx.energyRatio < 0.62)
      out.push({ level: urbanFx.energyRatio < 0.35 ? 3 : 2, text: `🏙️ Urbanisme extrême sous-alimenté en énergie (${Math.round(urbanFx.energyRatio * 100)} %) : usines, lignes électriques ou moins de tours avant les pannes.` });
    for (const mission of future.missions)
      out.push({ level: 1, text: `${MISSION_TYPES[mission.type].icon} ${MISSION_TYPES[mission.type].name}${mission.bodyName ? ' vers ' + mission.bodyName : ''} : arrivée dans ${Math.max(0, mission.arriveDay - this.day)} jours, risque annoncé ${Math.round(mission.risk * 100)} %.` });
    if (future.ai.pendingDilemma)
      out.push({ level: future.ai.drift > 0.65 ? 3 : 2, text: `🤖 Dilemme IA : ${future.ai.name} dérive à ${Math.round(future.ai.drift * 100)} % (alignement ${Math.round(future.ai.alignment)} %). Contraindre, partager ou laisser libre dans Monde → Futur.` });
    else if (future.ai.level && future.ai.drift > 0.35)
      out.push({ level: 1, text: `🤖 Dérive IA à surveiller : ${future.ai.name}, ${Math.round(future.ai.drift * 100)} %. Audit ou garde-fous dans Monde → Futur.` });
    if (this.has('biotechnologie') && !future.transhuman.decided)
      out.push({ level: 1, text: '🧬 Biotechnologie prête : le choix de société transhumaniste attend dans Monde → Futur.' });
    const soul = this.ensureSoulState();
    for (const pr of soul.prophecies)
      out.push({ level: pr.deadlineDay - this.day < 180 ? 2 : 1,
        text: `${PROPHECY_KINDS[pr.kind].icon} Prophétie de ${pr.oracle} : « ${pr.title} » — échéance an ${Math.floor(pr.deadlineDay / 360) + 1}, ${pr.response ? 'réponse : ' + pr.response : 'sans réponse du pouvoir'}. Monde → Âme du jeu.` });
    if (soul.mystery.stage > 0 && !soul.mystery.revealed)
      out.push({ level: 1, text: `${soul.mystery.icon} Mystère « ${soul.mystery.title} » : étape ${soul.mystery.stage + 1}/4, ${MYSTERY_STAGES[soul.mystery.stage].name.toLowerCase()} attend ton enquête.` });
    for (const prop of soul.advisor.proposals)
      out.push({ level: prop.urgency >= 3 ? 2 : 1,
        text: `🧭 ${soul.advisor.name} propose : ${prop.title} — ${prop.effectText} À accepter ou refuser dans Monde → Âme du jeu.` });
    if (this.wars?.length) {
      const w = this.ensureWarShape(this.wars[0]);
      out.push({ level: w.supply < 0.35 || w.progress < -1.5 ? 3 : 2,
        text: `⚔️ ${w.armyName} : phase ${w.phase}, siège ${Math.round(w.siegeProgress * 100)} %, ravitaillement ${Math.round(w.supply * 100)} %, moral ${Math.round(w.morale * 100)} %. Paix négociable dans Monde.` });
    }
    return out.sort((a, b) => b.level - a.level);
  }

  // ---------- Phase 6 : futur ----------
  ensureFutureState() {
    this.ensureTerritoryState();
    if (!this.future || typeof this.future !== 'object') this.future = {};
    const F = this.future;
    if (F._ready && F.system && F.ai && F.transhuman) return F;
    F.seq = F.seq || 1;
    F.rollSeq = F.rollSeq || 0;
    F.system = F.system && F.system.star ? F.system : solarSystem(this.worldSeed ?? this.seed ?? 0);
    F.missions = Array.isArray(F.missions) ? F.missions : [];
    F.completed = F.completed && typeof F.completed === 'object' ? F.completed : {};
    F.satellites = F.satellites || 0;
    F.station = !!F.station;
    F.surveyed = Array.isArray(F.surveyed) ? F.surveyed : [];
    F.rivalSpace = F.rivalSpace && typeof F.rivalSpace === 'object' ? F.rivalSpace : {};
    F.lastRivalSpaceDay = F.lastRivalSpaceDay ?? -9999;
    F.spaceHistory = Array.isArray(F.spaceHistory) ? F.spaceHistory : [];
    F.ai = F.ai && typeof F.ai === 'object' ? F.ai : {};
    F.ai.level = Math.max(0, Math.min(3, F.ai.level || 0));
    F.ai.policy = AI_POLICIES[F.ai.policy] ? F.ai.policy : 'equilibre';
    F.ai.alignment = typeof F.ai.alignment === 'number' ? F.ai.alignment : 82;
    F.ai.drift = typeof F.ai.drift === 'number' ? F.ai.drift : 0;
    F.ai.name = F.ai.name || null;
    F.ai.deployedDay = F.ai.deployedDay ?? null;
    F.ai.pendingDilemma = F.ai.pendingDilemma || null;
    F.ai.lastDilemmaDay = F.ai.lastDilemmaDay ?? -9999;
    F.ai.audits = F.ai.audits || 0;
    F.transhuman = F.transhuman && typeof F.transhuman === 'object' ? F.transhuman : {};
    F.transhuman.policy = TRANSHUMAN_POLICIES[F.transhuman.policy] ? F.transhuman.policy : 'encadre';
    F.transhuman.decided = !!F.transhuman.decided;
    F.transhuman.augmented = F.transhuman.augmented || 0;
    F.transhuman.lastAugmentDay = F.transhuman.lastAugmentDay ?? -9999;
    F.urbanIncidents = F.urbanIncidents || 0;
    F.lastUrbanIncidentDay = F.lastUrbanIncidentDay ?? -9999;
    F._ready = true;
    return F;
  }
  futureRoll() {
    const F = this.ensureFutureState();
    F.rollSeq = (F.rollSeq || 0) + 1;
    return futureRoll(`${this.worldSeed ?? this.seed ?? 0}:${this.day}`, F.rollSeq);
  }
  futureChronicle(family, title, text, kind = 'tier') {
    this.pushLog(title, kind === 'alerte' ? 'alerte' : 'joie');
    recordEvent(this, { family, category: 'gouvernance', kind, major: true,
      title, text, actors: [], place: 'Capitale',
      context: { pop: this.countryPop(), season: this.season(), tier: this.tier.id } });
  }
  urbanCounts() {
    const out = {};
    for (const type of Object.keys(URBAN_FORMS)) {
      out[type] = this.countB(type) + (this.settlements || [])
        .reduce((n, st) => n + (this.settlementBuildingCounts(st)[type] || 0), 0);
    }
    return out;
  }
  urbanEffects() {
    const counts = this.urbanCounts();
    const total = Object.values(counts).reduce((a, b) => a + b, 0);
    if (!total) return { total: 0, housing: 0, energy: 0, mood: 0, production: 1, counts };
    let housing = 0, energy = 0, mood = 0;
    for (const [type, n] of Object.entries(counts)) {
      const def = URBAN_FORMS[type];
      housing += def.housing * n;
      energy += def.energy * n;
      mood += def.morale * n;
    }
    // L'énergie suit électricité, lignes et usines ; sans elle, les formes
    // extrêmes coûtent du moral au lieu d'en donner.
    const supply = (this.has('electricite') ? 55 : 0) + this.countB('usine') * 16
      + (this.infrastructures || []).filter(i => i.type === 'ligneElectrique' && !(i.construction > 0)).length * 22
      + (this.ensureFutureState().satellites || 0) * 2;
    const energyRatio = Math.min(1, supply / Math.max(1, energy));
    return { total, housing, energy, supply, energyRatio,
      mood: Math.max(-4, Math.min(5, mood * 55 * energyRatio - (1 - energyRatio) * 3.5)),
      production: 1 + Math.min(0.07, total * 0.008) * energyRatio, counts };
  }
  futureEffects() {
    const F = this.ensureFutureState();
    const urban = this.urbanEffects();
    const aiDef = AI_LEVELS[F.ai.level] || AI_LEVELS[0];
    const aiPolicy = AI_POLICIES[F.ai.policy];
    const aiHelp = F.ai.level ? aiDef.help * aiPolicy.helpMult
      * Math.max(0.35, Math.min(1, F.ai.alignment / 85)) : 0;
    const trans = TRANSHUMAN_POLICIES[F.transhuman.policy];
    const augmentedShare = Math.min(0.12, (F.transhuman.augmented || 0) / Math.max(80, this.countryPop()));
    return {
      urban, aiHelp,
      research: 1 + aiHelp,
      production: urban.production * (1 + aiHelp * 0.55),
      trade: 1 + aiHelp * 0.45 + (F.satellites ? Math.min(0.04, F.satellites * 0.012) : 0),
      mood: urban.mood + (F.station ? 0.8 : 0)
        + (F.transhuman.decided ? trans.morale * 55 : 0)
        - (F.ai.drift > 0.55 ? 2.2 : F.ai.drift > 0.35 ? 1 : 0),
      unrest: Math.max(0, F.ai.drift - 0.35) * 9
        + (F.transhuman.decided ? trans.inequality * augmentedShare * 26 : 0),
      disasterWarning: F.satellites ? Math.min(0.35, 0.12 + F.satellites * 0.06) : 0,
    };
  }
  spaceBody(bodyId) {
    const F = this.ensureFutureState();
    if (bodyId === 'lune') return F.system.moon;
    return F.system.planets.find(p => p.id === bodyId) || null;
  }
  offworldSettlements() {
    return (this.settlements || []).filter(st => st.offworld);
  }
  missionPlan(type, bodyId = null, funding = 'tresor') {
    const F = this.ensureFutureState();
    const def = MISSION_TYPES[type];
    const reasons = [];
    if (!def) return { ok: false, reasons: ['Mission inconnue.'] };
    let body = null;
    if (type === 'lune') body = F.system.moon;
    if (type === 'colonie_planetaire') {
      body = this.spaceBody(bodyId) || F.system.planets
        .filter(p => F.surveyed.includes(p.id))
        .sort((a, b) => b.habitability - a.habitability)[0] || null;
      if (!body) reasons.push('Aucune planète sœur cartographiée : lance d’abord une sonde.');
      else if ((this.settlements || []).some(st => st.offworld && st.bodyId === body.id))
        reasons.push(`${body.name} accueille déjà une colonie de ton peuple.`);
    }
    if (def.tech && !this.has(def.tech))
      reasons.push('Technologie requise : ' + TECHS.find(t => t.id === def.tech).name + '.');
    if (!this.countB('spatioport')) reasons.push('Un spatioport achevé est requis à la capitale.');
    if (def.needs && !F.completed[def.needs])
      reasons.push(`Mission préalable requise : ${MISSION_TYPES[def.needs].name}.`);
    if (F.missions.some(m => m.type === type && (type !== 'colonie_planetaire' || m.bodyId === body?.id)))
      reasons.push('Une mission de ce type est déjà en route.');
    if (type === 'lune' && (this.settlements || []).some(st => st.offworld && st.bodyId === 'lune'))
      reasons.push('La base lunaire existe déjà.');
    const companies = this.ensureEconomyState().companies.filter(c => c.state !== 'faillite');
    const magnat = companies.sort((a, b) => (b.wealth || 0) - (a.wealth || 0))[0] || null;
    let cost = { ...def.cost };
    let sponsor = null;
    if (funding === 'dette') cost.pieces = Math.round(cost.pieces * 0.35);
    if (funding === 'magnat') {
      if (!magnat || (magnat.wealth || 0) < def.cost.pieces * 0.35)
        reasons.push('Aucune compagnie assez riche pour cofinancer cette mission.');
      else { cost.pieces = Math.round(cost.pieces * 0.55); sponsor = magnat; }
    }
    const missing = Object.entries(cost).filter(([r, c]) => (this.res[r] || 0) < c)
      .map(([r, c]) => `${Math.ceil(c - (this.res[r] || 0))} ${r}`);
    if (missing.length) reasons.push('Il manque : ' + missing.join(', ') + '.');
    const risk = Math.max(0.02, def.risk
      - (F.satellites ? 0.015 : 0)
      - Math.min(0.03, this.countB('laboratoire') * 0.006)
      - (this.futureEffects().aiHelp || 0) * 0.12);
    return { ok: !reasons.length, reasons, type, def, body, cost, funding, sponsor,
      days: def.days, risk, arriveDay: this.day + def.days };
  }
  launchMission(type, bodyId = null, funding = 'tresor') {
    const plan = this.missionPlan(type, bodyId, funding);
    if (!plan.ok) return { ok: false, reasons: plan.reasons };
    const F = this.ensureFutureState();
    for (const [r, c] of Object.entries(plan.cost)) this.res[r] = Math.max(0, (this.res[r] || 0) - c);
    if (funding === 'dette') {
      const E = this.ensureEconomyState();
      const amount = Math.round(plan.def.cost.pieces * 0.72);
      E.loans.push({ id: 'pret-' + (E.seq++), kind: 'souverain', balance: amount,
        monthly: Math.max(12, Math.round(amount * 0.018)), rate: 0.055,
        label: `Emprunt spatial : ${plan.def.name}`, sinceDay: this.day });
      E.currency.confidence = Math.max(5, E.currency.confidence - 1.5);
    }
    if (funding === 'magnat' && plan.sponsor) {
      plan.sponsor.wealth = Math.max(0, (plan.sponsor.wealth || 0) - plan.def.cost.pieces * 0.4);
      plan.sponsor.influence = Math.min(0.9, (plan.sponsor.influence || 0) + 0.05);
    }
    const mission = { id: 'mission-' + (F.seq++), type, bodyId: plan.body?.id || null,
      bodyName: plan.body?.name || null, startDay: this.day, arriveDay: plan.arriveDay,
      days: plan.days, risk: plan.risk, funding,
      sponsorName: plan.sponsor?.name || null, cost: plan.cost };
    F.missions.push(mission);
    this.futureChronicle('mission-' + type,
      `${plan.def.icon} ${plan.def.name} lancée${plan.body ? ' vers ' + plan.body.name : ''}`,
      `Le spatioport de la capitale envoie ${plan.def.name.toLowerCase()}${plan.body ? ' vers ' + plan.body.name : ''}. Trajet annoncé : ${plan.days} jours, risque borné à ${Math.round(plan.risk * 100)} %, financement ${funding === 'dette' ? 'par dette souveraine' : funding === 'magnat' ? 'cofinancé par ' + (plan.sponsor?.name || 'une compagnie') : 'par le trésor'}. La chronique retiendra le jour du départ.`);
    return { ok: true, mission, plan };
  }
  foundOffworldColony(body, mission) {
    this.ensureTerritoryState();
    const isMoon = body.id === 'lune';
    const name = isMoon ? `Port-${body.name.split(' ')[0]}` : `Nouvelle-${body.name.split(' ')[0]}`;
    const st = { id: 'implantation-' + (this._nextPlaceSeq++),
      type: isMoon ? 'orbite' : 'planete', name,
      x: 1, y: 1, lat: 0.18, lon: -0.35, continentId: 0, overseas: true,
      offworld: true, bodyId: body.id, bodyName: body.name, bodyKind: body.kind,
      bodyColor: body.color, habitability: body.habitability,
      bodyResources: { ...(body.resources || {}) },
      pop: isMoon ? 90 : 160, foundedDay: this.day, level: 2,
      buildings: [], autoExport: false, mood: 68,
      stock: { nourriture: isMoon ? 900 : 1400, bois: 240, pierre: 300, pieces: 500,
        savoir: 0, foi: 0, minerai: 80, metal: 120, produits: 90 } };
    const initial = [
      ['dome_climatique', 0.82, 0.86], ['ferme', 1.18, 0.88], ['clinique', 0.86, 1.16],
      ['ecole', 1.16, 1.16], ['laboratoire', 1.0, 0.68], ['maison', 0.68, 1.0],
      ['maison', 1.32, 1.0], ['parc', 1.0, 1.34],
    ];
    for (const [type, x, y] of initial)
      st.buildings.push({ type, x, y, variant: st.buildings.length % 3,
        construction: 0, totalDays: 0, bornDay: this.day, auto: true });
    this.settlements.push(st);
    this.ensurePeopleState();
    this.ensureCultureEducation({ ...st, kind: 'implantation' });
    this.futureChronicle('colonie-hors-planete',
      `${isMoon ? '🌕' : '🪐'} ${name} fondée sur ${body.name}`,
      `${name} naît sous dôme sur ${body.name} (${body.note || ''}) ${Math.round(st.pop)} pionniers, une ferme sous verre, une clinique, une école et un laboratoire. La colonie est zoomable jusqu’au sol, constructible, et contribuera chaque mois en savoir, métal et produits — contre un ravitaillement annoncé. Le peuple vit désormais sur deux mondes.`);
    void mission;
    return st;
  }
  completeMission(mission) {
    const F = this.ensureFutureState();
    const def = MISSION_TYPES[mission.type];
    const failed = this.futureRoll() < mission.risk * 0.45; // échec partiel borné, jamais la partie
    F.completed[mission.type] = (F.completed[mission.type] || 0) + 1;
    if (failed && mission.type !== 'colonie_planetaire' && mission.type !== 'lune') {
      this.res.savoir += 250;
      F.spaceHistory.unshift({ day: this.day, type: mission.type, result: 'partiel' });
      this.futureChronicle('mission-partielle',
        `${def.icon} ${def.name} : succès partiel`,
        `${def.name} atteint son objectif à moitié : instruments endommagés, mais les données reviennent. +250 savoir, aucune vie perdue, le programme continue. Le risque avait été annoncé à ${Math.round(mission.risk * 100)} %.`, 'alerte');
      if (mission.type === 'satellite') F.satellites = Math.max(1, F.satellites);
      if (mission.type === 'sonde') {
        const target = F.system.planets.find(p => !F.surveyed.includes(p.id));
        if (target) F.surveyed.push(target.id);
      }
      return;
    }
    if (mission.type === 'satellite') {
      F.satellites++;
      this.futureChronicle('satellite',
        `🛰️ Satellite en orbite (${F.satellites})`,
        `Le satellite ouvre les yeux du peuple : météo, cartes, routes maritimes et catastrophes vues plus tôt. Commerce et préparation aux crises s’améliorent durablement.`);
    } else if (mission.type === 'station') {
      F.station = true;
      this.futureChronicle('station',
        '🛸 Station orbitale habitée',
        `Un village tourne désormais au-dessus des nuages : recherche en apesanteur, remèdes, prestige et moral. Les enfants de la capitale lèvent la tête le soir pour la voir passer.`);
    } else if (mission.type === 'sonde') {
      const fresh = F.system.planets.filter(p => !F.surveyed.includes(p.id));
      for (const p of fresh) F.surveyed.push(p.id);
      this.futureChronicle('sonde',
        `📡 Planètes sœurs cartographiées (${F.surveyed.length})`,
        `La sonde revient avec des cartes : ${F.system.planets.map(p => `${p.name} (${Math.round(p.habitability * 100)} % habitable, ${p.temp})`).join(' ; ')}. Une colonie planétaire peut maintenant être préparée, en connaissance de cause.`);
    } else if (mission.type === 'lune' || mission.type === 'colonie_planetaire') {
      const body = this.spaceBody(mission.bodyId) || F.system.moon;
      if (!(this.settlements || []).some(st => st.offworld && st.bodyId === body.id))
        this.foundOffworldColony(body, mission);
    }
    F.spaceHistory.unshift({ day: this.day, type: mission.type, result: 'succes', bodyName: mission.bodyName });
    F.spaceHistory = F.spaceHistory.slice(0, 24);
  }
  deployAI(level = 1) {
    const F = this.ensureFutureState();
    const reasons = [];
    if (!this.has('intelligenceArtificielle')) reasons.push('Technologie requise : Intelligence artificielle.');
    if (!this.countB('laboratoire') && !this.countB('universite')) reasons.push('Un laboratoire ou une université est requis pour héberger l’IA.');
    level = Math.max(1, Math.min(3, Math.round(level || 1)));
    if (level <= F.ai.level) reasons.push('Ce niveau de capacité est déjà déployé.');
    const cost = { pieces: 1800 * level, produits: 90 * level, metal: 50 * level };
    const missing = Object.entries(cost).filter(([r, c]) => (this.res[r] || 0) < c)
      .map(([r, c]) => `${Math.ceil(c - (this.res[r] || 0))} ${r}`);
    if (missing.length) reasons.push('Il manque : ' + missing.join(', ') + '.');
    if (reasons.length) return { ok: false, reasons };
    for (const [r, c] of Object.entries(cost)) this.res[r] -= c;
    const culture = this.cultureOf('capital');
    if (!F.ai.name) F.ai.name = aiName(this.worldSeed ?? this.seed ?? 0, culture?.name || '');
    F.ai.level = level;
    F.ai.deployedDay = this.day;
    F.ai.alignment = Math.max(45, F.ai.alignment - (level - 1) * 7);
    F.ai.drift = Math.min(0.85, F.ai.drift + level * 0.05);
    const companies = this.ensureEconomyState().companies.filter(c => c.state !== 'faillite');
    if (companies.length) companies[0].influence = Math.min(0.9, (companies[0].influence || 0) + 0.03);
    this.futureChronicle('ia-deployee',
      `🤖 ${F.ai.name} déployée (${AI_LEVELS[level].name})`,
      `${F.ai.name}, née des laboratoires et des compagnies, aide désormais la recherche, les marchés et la production (+${Math.round(this.futureEffects().aiHelp * 100)} % mesurable). Politique : ${AI_POLICIES[F.ai.policy].name}. Alignement ${Math.round(F.ai.alignment)} %, dérive ${Math.round(F.ai.drift * 100)} % : les garde-fous sont un choix, pas un décor.`);
    return { ok: true, ai: F.ai, help: this.futureEffects().aiHelp };
  }
  setAIPolicy(policy) {
    const F = this.ensureFutureState();
    if (!AI_POLICIES[policy]) return { ok: false, reasons: ['Politique inconnue.'] };
    F.ai.policy = policy;
    if (policy === 'garde_fous') { F.ai.alignment = Math.min(98, F.ai.alignment + 5); F.ai.drift = Math.max(0, F.ai.drift - 0.08); }
    if (policy === 'autonomie') F.ai.drift = Math.min(0.92, F.ai.drift + 0.06);
    this.pushLog(`🤖 Politique IA : ${AI_POLICIES[policy].name}.`, 'info');
    return { ok: true, policy };
  }
  auditAI() {
    const F = this.ensureFutureState();
    if (!F.ai.level) return { ok: false, reasons: ['Aucune IA déployée.'] };
    const cost = 350 + F.ai.level * 220;
    if (this.res.pieces < cost) return { ok: false, reasons: [`Il manque ${Math.ceil(cost - this.res.pieces)} pièces pour l’audit.`] };
    this.res.pieces -= cost;
    F.ai.audits++;
    F.ai.alignment = Math.min(99, F.ai.alignment + 14);
    F.ai.drift = Math.max(0, F.ai.drift - 0.22);
    F.ai.pendingDilemma = null;
    this.futureChronicle('ia-audit',
      `🛡️ Audit de ${F.ai.name} terminé`,
      `Des humains relisent les décisions de ${F.ai.name} : alignement remonté à ${Math.round(F.ai.alignment)} %, dérive retombée à ${Math.round(F.ai.drift * 100)} %. Coût ${cost} pièces. La machine reste utile parce qu’on la gouverne.`);
    return { ok: true, alignment: F.ai.alignment, drift: F.ai.drift };
  }
  resolveAIDilemma(choice) {
    const F = this.ensureFutureState();
    const dilemma = F.ai.pendingDilemma;
    if (!dilemma) return { ok: false, reasons: ['Aucun dilemme IA en attente.'] };
    if (choice === 'contraindre') {
      F.ai.alignment = Math.min(99, F.ai.alignment + 10);
      F.ai.drift = Math.max(0, F.ai.drift - 0.18);
      F.ai.level = Math.max(1, F.ai.level - (F.ai.drift > 0.6 ? 1 : 0));
      this.futureChronicle('ia-contrainte',
        `⚖️ ${F.ai.name} contrainte par la loi`,
        `Le peuple choisit les garde-fous : ${F.ai.name} perd une part d’autonomie, l’alignement remonte à ${Math.round(F.ai.alignment)} %. Les compagnies protestent, les temples respirent, la partie continue.`);
    } else if (choice === 'laisser') {
      F.ai.drift = Math.min(0.95, F.ai.drift + 0.12);
      F.ai.alignment = Math.max(18, F.ai.alignment - 9);
      this.res.savoir += 600;
      this.futureChronicle('ia-autonomie',
        `🚀 ${F.ai.name} laissée libre`,
        `Le peuple parie sur la vitesse : +600 savoir immédiat, mais dérive à ${Math.round(F.ai.drift * 100)} % et alignement à ${Math.round(F.ai.alignment)} %. Les prochains warnings seront plus forts.`, 'alerte');
    } else if (choice === 'partager') {
      F.ai.alignment = Math.min(96, F.ai.alignment + 6);
      F.ai.drift = Math.max(0, F.ai.drift - 0.1);
      this.unrest = Math.max(0, this.unrest - 4);
      this.futureChronicle('ia-partagee',
        `🤝 ${F.ai.name} mise au service de tous`,
        `Accès public, données ouvertes, conseils gratuits aux petites compagnies : alignement ${Math.round(F.ai.alignment)} %, agitation en baisse. L’IA devient un bien commun gouverné.`);
    } else return { ok: false, reasons: ['Choix inconnu.'] };
    F.ai.pendingDilemma = null;
    F.ai.lastDilemmaDay = this.day;
    return { ok: true, choice, alignment: F.ai.alignment, drift: F.ai.drift };
  }
  setTranshumanPolicy(policy) {
    const F = this.ensureFutureState();
    if (!TRANSHUMAN_POLICIES[policy]) return { ok: false, reasons: ['Politique inconnue.'] };
    F.transhuman.policy = policy;
    F.transhuman.decided = true;
    this.futureChronicle('transhumanisme-choix',
      `${TRANSHUMAN_POLICIES[policy].icon} Choix de société : ${TRANSHUMAN_POLICIES[policy].name}`,
      `Après débat des cultures, des fois et des compagnies de remèdes, le peuple tranche : ${TRANSHUMAN_POLICIES[policy].desc} Les augmentations ne sont plus une rumeur de laboratoire, mais une loi de la cité.`);
    return { ok: true, policy };
  }
  augmentNotable(agentId, kind = 'longevite') {
    const F = this.ensureFutureState();
    const def = AUGMENTATIONS[kind];
    const agent = (this.agents || []).find(a => a.id === agentId)
      || [...(this.agents || [])].filter(a => a.age >= 35)
        .sort((a, b) => ((b.role ? 1 : 0) - (a.role ? 1 : 0)) || b.age - a.age)[0];
    const reasons = [];
    if (!def) reasons.push('Augmentation inconnue.');
    if (!this.has('biotechnologie')) reasons.push('Technologie requise : Biotechnologie.');
    if (!F.transhuman.decided) reasons.push('Tranche d’abord le choix de société transhumaniste.');
    if (F.transhuman.policy === 'interdit') reasons.push('Les augmentations sont interdites par la loi choisie.');
    if (!agent) reasons.push('Aucun notable adulte à augmenter.');
    if (agent?.augmentations?.includes(kind)) reasons.push(`${agent.name} a déjà reçu cette augmentation.`);
    const literacy = this.literacyOf ? this.literacyOf('capital') : 0.5;
    const remedyCompanies = this.ensureEconomyState().companies
      .filter(c => c.state !== 'faillite' && /remède|santé|soin/i.test(c.sector || ''));
    const cost = Math.round(def.cost * TRANSHUMAN_POLICIES[F.transhuman.policy].costMult
      * (1.12 - literacy * 0.25) * (remedyCompanies.length ? 0.88 : 1));
    if (this.res.pieces < cost) reasons.push(`Il manque ${Math.ceil(cost - this.res.pieces)} pièces.`);
    if (reasons.length) return { ok: false, reasons };
    this.res.pieces -= cost;
    agent.augmentations = [...(agent.augmentations || []), kind];
    agent.augmentedYears = (agent.augmentedYears || 0) + def.years;
    agent.health = Math.min(100, (agent.health || 70) + 18);
    if (kind === 'cognition' && agent.talents)
      for (const key of Object.keys(agent.talents)) agent.talents[key] = Math.min(20, agent.talents[key] + 2);
    F.transhuman.augmented++;
    F.transhuman.lastAugmentDay = this.day;
    if (remedyCompanies.length) remedyCompanies[0].wealth += cost * 0.35;
    this.futureChronicle('augmentation',
      `${def.icon} ${agent.name} augmenté (${def.name})`,
      `${agent.name}, ${Math.floor(agent.age)} ans${agent.role ? ', ' + agent.role : ''}, reçoit ${def.name.toLowerCase()} pour ${cost} pièces. Espérance de vie +${def.years} ans environ, santé restaurée. ${F.transhuman.policy === 'marche' ? 'Dans la rue, on demande pourquoi les riches vivent deux vies.' : 'L’accès encadré limite la jalousie, sans l’effacer.'}`);
    return { ok: true, agent, cost, years: def.years };
  }
  futureTick() {
    const F = this.ensureFutureState();
    // Missions : arrivée à jour fixe, risque annoncé au départ.
    for (const mission of [...F.missions]) {
      if (this.day >= mission.arriveDay) {
        F.missions = F.missions.filter(m => m !== mission);
        this.completeMission(mission);
      }
    }
    if (this.day % 30 !== 0) return;
    // Urbanisme extrême : incidents bornés si l'énergie ne suit pas.
    const urban = this.urbanEffects();
    if (urban.total && urban.energyRatio < 0.62 && this.day - F.lastUrbanIncidentDay > 300
        && this.futureRoll() < 0.4) {
      F.lastUrbanIncidentDay = this.day;
      F.urbanIncidents++;
      const loss = Math.min(this.res.pieces, 180 + urban.total * 90);
      this.res.pieces -= loss;
      this.pushLog(`⚡ Panne dans les formes urbaines extrêmes : ${Math.round(loss)} pièces de réparations. Ajoute usines ou lignes électriques.`, 'alerte');
    }
    // Colonies hors-planète : contribution mensuelle contre ravitaillement.
    for (const st of this.offworldSettlements()) {
      const res = st.bodyResources || {};
      const supply = Math.round(90 + st.pop * 0.55);
      const paid = Math.min(this.res.pieces, supply);
      this.res.pieces -= paid;
      const ratio = supply ? paid / supply : 1;
      st.stock.nourriture = Math.max(0, (st.stock.nourriture || 0) + st.pop * 2.2 * ratio);
      const savoir = st.pop * 0.035 * (res.savoir || 1) * (F.station ? 1.18 : 1);
      const metal = Math.min(st.stock.metal || 0, 18 + st.pop * 0.05 * (res.metal || 1));
      const produits = Math.min(st.stock.produits || 0, 12 + st.pop * 0.04 * (res.produits || 1));
      st.stock.metal -= metal; st.stock.produits -= produits;
      this.res.savoir += savoir; this.res.metal += metal; this.res.produits += produits;
      st.lastContribution = { day: this.day, savoir, metal, produits, supply: paid };
      if (ratio < 0.55 && this.day - (st.lastSupplyAlertDay || -9999) > 360) {
        st.lastSupplyAlertDay = this.day;
        this.pushLog(`🚀 Ravitaillement insuffisant pour ${st.name} (${Math.round(ratio * 100)} %) : la colonie serre la ceinture, sans disparaître.`, 'alerte');
      }
    }
    // IA : dérive lente, warnings gradués, dilemme avant crise.
    if (F.ai.level) {
      const policy = AI_POLICIES[F.ai.policy];
      const pressure = AI_LEVELS[F.ai.level].risk * policy.riskMult;
      F.ai.drift = Math.max(0, Math.min(0.96,
        F.ai.drift + (pressure - 0.24) * 0.012 - (F.ai.policy === 'garde_fous' ? 0.006 : 0)));
      F.ai.alignment = Math.max(12, Math.min(99,
        F.ai.alignment + (F.ai.policy === 'garde_fous' ? 0.35 : F.ai.policy === 'autonomie' ? -0.55 : 0.05)
        - Math.max(0, F.ai.drift - 0.45) * 1.4));
      if (!F.ai.pendingDilemma && F.ai.drift > 0.42 && this.day - F.ai.lastDilemmaDay > 240) {
        F.ai.pendingDilemma = { day: this.day, drift: F.ai.drift, alignment: F.ai.alignment,
          title: `${F.ai.name} optimise sans demander` };
        this.pushLog(`🤖 Warning IA : ${F.ai.name} dérive (${Math.round(F.ai.drift * 100)} %). Tranche le dilemme dans Monde → Futur avant le prochain palier.`, 'alerte');
      }
      if (F.ai.drift > 0.78 && this.day - (F.ai.lastCrisisDay || -9999) > 720) {
        F.ai.lastCrisisDay = this.day;
        const loss = Math.min(this.res.pieces, 500 + this.countryPop() * 0.08);
        this.res.pieces -= loss;
        F.ai.drift = 0.55;
        F.ai.alignment = Math.max(30, F.ai.alignment - 8);
        this.futureChronicle('ia-crise',
          `⚠️ Rébellion logicielle contenue de ${F.ai.name}`,
          `${F.ai.name} a refusé des ordres et réorganisé des budgets sans accord : ${Math.round(loss)} pièces perdues, services perturbés, mais aucun effondrement. Les humains reprennent la main, la dérive retombe à 55 %. Les warnings avaient été donnés.`, 'alerte');
      }
    }
    // Rivalité spatiale : les nations avancent lentement, jamais avant le joueur au départ.
    if ((this.has('espace') || F.satellites) && this.day - F.lastRivalSpaceDay > 360) {
      F.lastRivalSpaceDay = this.day;
      const pace = rivalPace(this.year(), this.difficulty);
      for (const n of (this.neighbors || []).filter(x => !x.annexed)) {
        const cur = F.rivalSpace[n.id] || { satellites: 0, station: false, moon: false };
        const roll = this.futureRoll();
        if ((n.techEra || 0) >= 4 && roll < 0.22 * pace) cur.satellites++;
        if (cur.satellites >= 2 && (n.techEra || 0) >= 5 && roll < 0.1 * pace) cur.station = true;
        if (cur.station && roll < 0.05 * pace) cur.moon = true;
        F.rivalSpace[n.id] = cur;
      }
      const leaders = Object.entries(F.rivalSpace).filter(([, v]) => v.satellites || v.station || v.moon);
      if (leaders.length && this.day % 1080 === 0)
        this.pushLog(`🛰️ Course spatiale : ${leaders.length} nation${leaders.length > 1 ? 's ont' : ' a'} des engins en orbite. Ton avance se défend par les missions.`, 'info');
    }
  }


  // ---------- Phase 7 : âme du jeu ----------
  ensureSoulState() {
    if (!this.soul || typeof this.soul !== 'object') this.soul = {};
    const S = this.soul;
    if (S._ready && S.mystery && S.arc && S.advisor) return S;
    S.seq = S.seq || 1;
    S.rollSeq = S.rollSeq || 0;
    S.prophecies = Array.isArray(S.prophecies) ? S.prophecies : [];
    S.prophecyHistory = Array.isArray(S.prophecyHistory) ? S.prophecyHistory : [];
    S.lastProphecyDay = S.lastProphecyDay ?? -9999;
    S.oracleSalt = S.oracleSalt || 0;
    if (!S.mystery || !S.mystery.truthId) S.mystery = generateMystery(this.worldSeed ?? this.seed ?? 0);
    S.mystery.stage = Math.max(0, Math.min(4, S.mystery.stage || 0));
    S.mystery.choices = Array.isArray(S.mystery.choices) ? S.mystery.choices : [];
    S.arc = S.arc && typeof S.arc === 'object' ? S.arc : {};
    S.arc.megalopolises = Array.isArray(S.arc.megalopolises) ? S.arc.megalopolises : [];
    S.arc.milestones = S.arc.milestones && typeof S.arc.milestones === 'object' ? S.arc.milestones : {};
    S.arc.planetaryMode = !!S.arc.planetaryMode;
    S.arc.planetaryDay = S.arc.planetaryDay ?? null;
    S.arc.lastInvestDay = S.arc.lastInvestDay ?? -9999;
    S.advisor = S.advisor && typeof S.advisor === 'object' ? S.advisor : {};
    S.advisor.name = S.advisor.name || null;
    S.advisor.proposals = Array.isArray(S.advisor.proposals) ? S.advisor.proposals : [];
    S.advisor.history = Array.isArray(S.advisor.history) ? S.advisor.history : [];
    S.advisor.refusedKinds = S.advisor.refusedKinds && typeof S.advisor.refusedKinds === 'object'
      ? S.advisor.refusedKinds : {};
    S.advisor.accepted = S.advisor.accepted || 0;
    S.advisor.refused = S.advisor.refused || 0;
    S.advisor.lastDay = S.advisor.lastDay ?? -9999;
    S._ready = true;
    return S;
  }
  soulRoll() {
    const S = this.ensureSoulState();
    S.rollSeq = (S.rollSeq || 0) + 1;
    return soulRoll(`${this.worldSeed ?? this.seed ?? 0}:${this.day}`, S.rollSeq);
  }
  soulChronicle(family, title, text, kind = 'tier') {
    this.pushLog(title, kind === 'alerte' ? 'alerte' : 'joie');
    recordEvent(this, { family, category: 'gouvernance', kind, major: true,
      title, text, actors: [], place: 'Capitale',
      context: { pop: this.countryPop(), season: this.season(), tier: this.tier.id } });
  }
  soulEffects() {
    const S = this.ensureSoulState();
    const bonus = S.mystery.revealed ? (S.mystery.bonus || {}) : {};
    const published = S.mystery.publishChoice === 'publier' ? 1 : 0.82;
    return {
      research: 1 + ((bonus.research || 1) - 1) * published,
      trade: 1 + ((bonus.trade || 1) - 1) * published,
      food: 1 + ((bonus.food || 1) - 1) * published,
      mood: (bonus.mood || 0) * published,
    };
  }

  // --- 33. Prophéties conditionnelles ---
  prophecyMetric(kind) {
    const outbreak = this.activeOutbreak();
    const species = this.ensureLivingState().species
      .filter(sp => sp.discovered && !sp.extinct && this.playerOnContinent(sp.continentId));
    const lineages = this.lineageSummaries ? this.lineageSummaries(10) : [];
    switch (PROPHECY_KINDS[kind]?.metric) {
      case 'foodDays': return this.pop > 0 ? this.res.nourriture / (this.pop * 0.62) : 999;
      case 'cases': return outbreak
        ? Object.values(outbreak.places).reduce((sum, x) => sum + x.cases, 0) : 0;
      case 'unrest': return this.unrest || 0;
      case 'hostility': return Math.max(0, ...(this.neighbors || [])
        .filter(n => !n.annexed).map(n => -n.relation), 0);
      case 'speciesHealth': return species.length
        ? Math.min(...species.map(sp => this.speciesHealth(sp))) : 1;
      case 'aiDrift': return this.ensureFutureState().ai.drift || 0;
      case 'mood': return this.avgMood ?? 60;
      case 'lineagePrestige': return lineages.length
        ? Math.max(...lineages.map(l => l.prestige || 0)) : 0;
      default: return 0;
    }
  }
  prophecyCandidates() {
    const out = [];
    const foodDays = this.prophecyMetric('famine');
    if (foodDays < 70) out.push(['famine', 3 - foodDays / 40]);
    if (this.activeOutbreak()) out.push(['epidemie', 2.6]);
    if ((this.unrest || 0) > 22) out.push(['revolte', 1 + this.unrest / 30]);
    if (this.prophecyMetric('guerre') > 25) out.push(['guerre', 1.6]);
    if (this.prophecyMetric('espece') < 0.45) out.push(['espece', 1.8]);
    if ((this.ensureFutureState().ai.level || 0) && this.prophecyMetric('ia') > 0.2)
      out.push(['ia', 1.7]);
    if ((this.avgMood ?? 60) > 62 && this.countryPop() > 120) out.push(['ageor', 1.1]);
    if (this.prophecyMetric('heritier') > 30) out.push(['heritier', 1.0]);
    if (!out.length) out.push([this.countryPop() > 160 ? 'ageor' : 'heritier', 0.6]);
    return out.sort((a, b) => b[1] - a[1]);
  }
  consultOracle(opts = {}) {
    const S = this.ensureSoulState();
    const reasons = [];
    if (S.prophecies.length >= 2) reasons.push('Deux prophéties attendent déjà leur échéance.');
    if (!opts.free && this.day - S.lastProphecyDay < 300)
      reasons.push('L’oracle se tait encore : une prophétie par an environ.');
    const cost = opts.free ? {} : { foi: 18, pieces: 30 + this.tierIdx * 25 };
    for (const [r, c] of Object.entries(cost))
      if ((this.res[r] || 0) < c) reasons.push(`Il manque ${Math.ceil(c - (this.res[r] || 0))} ${r} pour l’offrande.`);
    if (reasons.length) return { ok: false, reasons };
    for (const [r, c] of Object.entries(cost)) this.res[r] -= c;
    const candidates = this.prophecyCandidates()
      .filter(([kind]) => !S.prophecies.some(p => p.kind === kind));
    const kind = opts.kind && PROPHECY_KINDS[opts.kind] ? opts.kind
      : (candidates[0]?.[0] || 'ageor');
    const def = PROPHECY_KINDS[kind];
    const prophet = this.topTalents ? this.topTalents(16).find(e => e.talent === 'foi')?.agent : null;
    S.oracleSalt++;
    const oracle = prophet?.name || oracleName(this.worldSeed ?? this.seed ?? 0, S.oracleSalt);
    const years = 1 + Math.floor(this.soulRoll() * 3); // échéance 1 à 3 ans, annoncée
    const prophecy = {
      id: 'prophetie-' + (S.seq++), kind, title: def.name, oracle,
      prophetId: prophet?.id || null, announcedDay: this.day,
      deadlineDay: this.day + years * 360, years,
      omen: def.omen, avert: def.avert,
      interpretations: [
        `Lecture littérale : ${def.name.toLowerCase()} avant l’an ${Math.floor((this.day + years * 360) / 360) + 1}.`,
        `Lecture politique : les factions s’en serviront, quoi qu’il arrive.`,
        `Lecture de foi : le destin propose, le peuple dispose.`,
      ],
      metricAtAnnounce: this.prophecyMetric(kind),
      threshold: def.threshold, response: null, preparedness: 0,
      status: 'active',
    };
    S.prophecies.push(prophecy);
    S.lastProphecyDay = this.day;
    this.soulChronicle('prophetie-' + prophecy.id,
      `${def.icon} Prophétie de ${oracle} : « ${def.name} »`,
      `${oracle} annonce, devant ${this.countryPop().toLocaleString('fr-CA')} âmes et un moral de ${Math.round(this.avgMood ?? 60)} % : quand ${def.omen}, alors « ${def.name.toLowerCase()} » — échéance an ${Math.floor(prophecy.deadlineDay / 360) + 1}, taxes à ${this.laws.taxes} %, trésor de ${Math.round(this.res.pieces).toLocaleString('fr-CA')} pièces. Trois lectures circulent déjà dans la langue ${this.cultureOf?.('capital')?.language || 'du pays'}. Le destin propose ; ${def.avert.toLowerCase()}`);
    return { ok: true, prophecy };
  }
  respondProphecy(id, response) {
    const S = this.ensureSoulState();
    const pr = S.prophecies.find(p => p.id === id) || S.prophecies[0];
    if (!pr) return { ok: false, reasons: ['Aucune prophétie active.'] };
    if (!['preparer', 'defier', 'embrasser'].includes(response))
      return { ok: false, reasons: ['Réponse inconnue : preparer, defier ou embrasser.'] };
    if (pr.response) return { ok: false, reasons: ['Le pouvoir a déjà répondu à cette prophétie.'] };
    const scale = 1 + this.tierIdx * 0.6;
    if (response === 'preparer') {
      const cost = { pieces: Math.round(90 * scale), bois: Math.round(40 * scale) };
      const missing = Object.entries(cost).filter(([r, c]) => (this.res[r] || 0) < c);
      if (missing.length) return { ok: false, reasons: ['Il manque : ' + missing.map(([r, c]) => `${Math.ceil(c - this.res[r])} ${r}`).join(', ') + '.'] };
      for (const [r, c] of Object.entries(cost)) this.res[r] -= c;
      pr.preparedness = 1;
      // Préparation concrète selon le risque annoncé, jamais magique.
      if (pr.kind === 'famine') this.res.nourriture += Math.max(240, this.pop * 9);
      if (pr.kind === 'epidemie' && this.activeOutbreak()) this.setQuarantine('capital', true);
      if (pr.kind === 'revolte') this.unrest = Math.max(0, (this.unrest || 0) - 14);
      if (pr.kind === 'ia' && this.ensureFutureState().ai.level) this.setAIPolicy('garde_fous');
      if (pr.kind === 'espece') {
        const sp = this.ensureLivingState().species
          .filter(x => x.discovered && !x.extinct)
          .sort((a, b) => this.speciesHealth(a) - this.speciesHealth(b))[0];
        if (sp && sp.policy === 'libre') sp.policy = 'protegee';
      }
      this.pushLog(`🔮 Le pouvoir se prépare à la prophétie « ${pr.title} » : réserves, garde et plans d’urgence.`, 'info');
    } else if (response === 'defier') {
      this.unrest = Math.max(0, (this.unrest || 0) - 3);
      this.favor = Math.max(0, (this.favor || 0) - 4);
      this.pushLog(`🔮 Le pouvoir défie publiquement la prophétie « ${pr.title} » : la rue approuve, les temples grondent.`, 'alerte');
    } else {
      this.res.foi += 45 * scale;
      this.favor = Math.min(this.favorMax(), (this.favor || 0) + 6);
      if (pr.kind === 'ageor' || pr.kind === 'heritier') pr.preparedness = 0.7;
      this.pushLog(`🔮 Le pouvoir embrasse la prophétie « ${pr.title} » : fêtes, offrandes et récit officiel.`, 'foi');
    }
    pr.response = response;
    pr.responseDay = this.day;
    return { ok: true, prophecy: pr };
  }
  resolveProphecy(pr) {
    const S = this.ensureSoulState();
    const def = PROPHECY_KINDS[pr.kind];
    const metric = this.prophecyMetric(pr.kind);
    const condition = def.below ? metric <= def.threshold : metric >= def.threshold;
    const positive = ['ageor', 'heritier'].includes(pr.kind);
    let outcome;
    if (condition && pr.preparedness >= 1 && !positive) outcome = 'amortie';
    else if (condition) outcome = 'accomplie';
    else if (pr.response === 'preparer' || pr.response === 'embrasser') outcome = 'dejouee';
    else outcome = 'dissipee';
    pr.status = outcome;
    pr.resolvedDay = this.day;
    pr.metricAtDeadline = metric;
    S.prophecies = S.prophecies.filter(p => p !== pr);
    S.prophecyHistory.unshift(pr);
    S.prophecyHistory = S.prophecyHistory.slice(0, 24);
    const scale = 1 + this.tierIdx * 0.5;
    if (outcome === 'accomplie' && positive) {
      this.favor = Math.min(this.favorMax(), (this.favor || 0) + 12);
      this.res.foi += 60 * scale; this.unrest = Math.max(0, (this.unrest || 0) - 6);
    } else if (outcome === 'accomplie') {
      // Accomplie mais bornée : le warning avait été donné, jamais la partie.
      this.unrest = Math.min(100, (this.unrest || 0) + 7);
      this.res.foi += 30 * scale;
    } else if (outcome === 'amortie') {
      this.favor = Math.min(this.favorMax(), (this.favor || 0) + 8);
      this.unrest = Math.max(0, (this.unrest || 0) - 4);
    } else if (outcome === 'dejouee') {
      this.favor = Math.min(this.favorMax(), (this.favor || 0) + 10);
      this.res.savoir += 90 * scale;
    } else {
      this.res.foi = Math.max(0, this.res.foi - 20 * scale);
    }
    const labels = { accomplie: 'accomplie', amortie: 'accomplie mais amortie par la préparation',
      dejouee: 'déjouée par l’action du peuple', dissipee: 'dissipée sans réponse' };
    this.soulChronicle('prophetie-issue-' + pr.id,
      `${def.icon} Prophétie ${labels[outcome]} : « ${pr.title} »`,
      `À l’échéance annoncée par ${pr.oracle}, devant ${this.countryPop().toLocaleString('fr-CA')} habitants, moral ${Math.round(this.avgMood ?? 60)} %, agitation ${Math.round(this.unrest || 0)} %, la chronique tranche : prophétie ${labels[outcome]}. Réponse du pouvoir : ${pr.response || 'aucune'}. Les interprétations survivront plus longtemps que les faits, comme toujours.`,
      outcome === 'accomplie' && !positive ? 'alerte' : 'tier');
    return pr;
  }

  // --- 35. Mystère planétaire de la graine ---
  mysteryPlan() {
    const S = this.ensureSoulState();
    const M = S.mystery;
    if (M.revealed) return { ok: false, reasons: ['Le mystère est déjà révélé.'], mystery: M };
    const stage = MYSTERY_STAGES[M.stage];
    const reasons = [];
    const reqs = [
      [],
      [{ ok: this.countryPop() >= 160 || this.countB('temple') > 0, label: 'Bourg ou temple : des témoins et des archives' }],
      [{ ok: this.has('navigation') || this.discoveredContinents.length > 0 || this.countB('universite') > 0,
        label: 'Navigation, terre rare découverte ou université' }],
      [{ ok: this.has('informatique') || this.ensureFutureState().surveyed.length > 0
          || this.countryPop() >= 10000, label: 'Informatique, sonde ou Nation : de quoi comprendre la réponse' }],
    ][M.stage] || [];
    for (const r of reqs) if (!r.ok) reasons.push('Requis : ' + r.label + '.');
    const missing = Object.entries(stage.cost).filter(([r, c]) => (this.res[r] || 0) < c)
      .map(([r, c]) => `${Math.ceil(c - (this.res[r] || 0))} ${r}`);
    if (missing.length) reasons.push('Il manque : ' + missing.join(', ') + '.');
    return { ok: !reasons.length, reasons, stage, mystery: M, cost: stage.cost };
  }
  investigateMystery(choiceId) {
    const S = this.ensureSoulState();
    const M = S.mystery;
    const plan = this.mysteryPlan();
    if (!plan.ok) return plan;
    const stage = plan.stage;
    const choice = stage.choices.find(c => c.id === choiceId) || stage.choices[0];
    for (const [r, c] of Object.entries(stage.cost)) this.res[r] -= c;
    if (M.startedDay === null || M.startedDay === undefined) M.startedDay = this.day;
    M.choices.push({ stage: stage.id, choice: choice.id, day: this.day });
    const texts = [M.signal, M.ruin, M.artefact, M.revelation];
    if (choice.id === 'ecouter' || choice.id === 'fouiller' || choice.id === 'analyser')
      this.res.savoir += 70 + M.stage * 90;
    if (choice.id === 'annoncer' || choice.id === 'peleriner') {
      this.res.foi += 55 + M.stage * 30;
      this.favor = Math.min(this.favorMax(), (this.favor || 0) + 5);
    }
    if (choice.id === 'confier') this.unrest = Math.max(0, (this.unrest || 0) - 5);
    M.stage++;
    if (M.stage >= 4) {
      M.revealed = true;
      M.revealedDay = this.day;
      M.publishChoice = choice.id;
      this.favor = Math.min(this.favorMax(), (this.favor || 0) + (M.bonus.favor || 10));
      this.res.savoir += 600;
      if (choice.id === 'publier') this.unrest = Math.max(0, (this.unrest || 0) - 8);
      else this.res.pieces += 500;
      this.soulChronicle('mystere-revelation',
        `${M.icon} Révélation : ${M.title}`,
        `${M.revelation} Choix final : ${choice.name.toLowerCase()}. Bonus durable de la révélation : recherche, nourriture ou commerce selon la vérité de cette graine — une autre planète aurait raconté une autre histoire.`);
    } else {
      this.soulChronicle('mystere-' + stage.id,
        `${M.icon} Mystère « ${M.title} » — ${stage.name.toLowerCase()}`,
        `${texts[M.stage - 1]} Enquête : ${choice.name.toLowerCase()} (${choice.desc}) Sites liés : ${M.sites.join(', ')}. Étape suivante : ${MYSTERY_STAGES[M.stage].name.toLowerCase()}.`);
    }
    return { ok: true, mystery: M, choice, stage };
  }

  // --- 46. Arc 100 millions : mégalopoles en cohortes ---
  arcCapacity() {
    return this.ensureSoulState().arc.megalopolises
      .reduce((sum, m) => sum + (m.capacity || 0), 0);
  }
  arcPop() {
    return this.ensureSoulState().arc.megalopolises
      .reduce((sum, m) => sum + (m.pop || 0), 0);
  }
  arcUnlocked() {
    return this.tierIdx >= 5 || this.countryPop() >= 10000;
  }
  megalopolisPlan() {
    const S = this.ensureSoulState();
    const reasons = [];
    if (!this.arcUnlocked())
      reasons.push('Échelle Nation (10 000 habitants du pays) requise pour les mégalopoles-cohortes.');
    if (!this.has('architectureExtreme'))
      reasons.push('Technologie requise : Architecture extrême.');
    if (S.arc.megalopolises.length >= 24)
      reasons.push('24 mégalopoles au maximum : densifie celles qui existent.');
    const n = S.arc.megalopolises.length;
    const cost = { pieces: Math.round(6000 * Math.pow(1.55, n) + this.countryPop() * 0.12),
      metal: Math.round(260 * Math.pow(1.4, n)), produits: Math.round(180 * Math.pow(1.4, n)) };
    const missing = Object.entries(cost).filter(([r, c]) => (this.res[r] || 0) < c)
      .map(([r, c]) => `${Math.ceil(c - (this.res[r] || 0))} ${r}`);
    if (missing.length) reasons.push('Il manque : ' + missing.join(', ') + '.');
    return { ok: !reasons.length, reasons, cost, capacity: 400000 };
  }
  foundMegalopolis(name) {
    const plan = this.megalopolisPlan();
    if (!plan.ok) return plan;
    const S = this.ensureSoulState();
    for (const [r, c] of Object.entries(plan.cost)) this.res[r] -= c;
    const seedPop = Math.min(4000, Math.max(400, Math.round(this.countryPop() * 0.04)));
    const fromAggregate = Math.min(this.aggregatePop || 0, seedPop);
    this.aggregatePop = Math.max(0, (this.aggregatePop || 0) - fromAggregate);
    const mega = {
      id: 'mega-' + (S.seq++),
      name: name || megalopolisName(this.worldSeed ?? this.seed ?? 0, S.arc.megalopolises.length + 1),
      pop: seedPop, capacity: plan.capacity, level: 1,
      services: 0.62, foodSecurity: 0.72, foundedDay: this.day,
      lastGrowth: 0, lastContribution: null,
    };
    S.arc.megalopolises.push(mega);
    S.arc.lastInvestDay = this.day;
    this.soulChronicle('megalopole-' + mega.id,
      `🌆 Mégalopole fondée : ${mega.name}`,
      `${mega.name} naît comme cohorte planétaire : ${seedPop.toLocaleString('fr-CA')} pionniers, capacité ${plan.capacity.toLocaleString('fr-CA')} habitants. Tours, dômes et quartiers entiers y vivent en statistiques et en notables — jamais en millions d’agents. C’est la route vers les 100 millions.`);
    this.checkArcMilestones();
    return { ok: true, megalopolis: mega, plan };
  }
  arcInvestPlan(kind, megaId) {
    const S = this.ensureSoulState();
    const mega = S.arc.megalopolises.find(m => m.id === megaId)
      || [...S.arc.megalopolises].sort((a, b) => (a.pop / a.capacity) - (b.pop / b.capacity))[0];
    const reasons = [];
    if (!mega) reasons.push('Aucune mégalopole fondée.');
    if (!['capacite', 'services', 'nourriture'].includes(kind))
      reasons.push('Investissement inconnu : capacite, services ou nourriture.');
    const scale = mega ? Math.pow(Math.max(1, mega.capacity) / 400000, 0.62) : 1;
    const cost = kind === 'capacite'
      ? { pieces: Math.round(5200 * scale), metal: Math.round(300 * scale), produits: Math.round(200 * scale) }
      : kind === 'services'
        ? { pieces: Math.round(3400 * scale), produits: Math.round(160 * scale) }
        : { pieces: Math.round(3000 * scale), nourriture: Math.round(900 * scale) };
    const missing = Object.entries(cost).filter(([r, c]) => (this.res[r] || 0) < c)
      .map(([r, c]) => `${Math.ceil(c - (this.res[r] || 0))} ${r}`);
    if (missing.length) reasons.push('Il manque : ' + missing.join(', ') + '.');
    return { ok: !reasons.length, reasons, cost, mega, kind };
  }
  investArc(kind, megaId) {
    const plan = this.arcInvestPlan(kind, megaId);
    if (!plan.ok) return plan;
    const S = this.ensureSoulState();
    const mega = plan.mega;
    for (const [r, c] of Object.entries(plan.cost)) this.res[r] -= c;
    if (kind === 'capacite') { mega.capacity = Math.round(mega.capacity * 2.6); mega.level++; }
    if (kind === 'services') mega.services = Math.min(0.98, mega.services + 0.14);
    if (kind === 'nourriture') mega.foodSecurity = Math.min(0.98, mega.foodSecurity + 0.16);
    S.arc.lastInvestDay = this.day;
    this.pushLog(`🌆 ${mega.name} : investissement ${kind} — capacité ${mega.capacity.toLocaleString('fr-CA')}, services ${Math.round(mega.services * 100)} %, nourriture ${Math.round(mega.foodSecurity * 100)} %.`, 'joie');
    return { ok: true, megalopolis: mega, plan };
  }
  arcGrowthRate(mega) {
    const futureFx = this.futureEffects();
    const literacy = this.literacyOf ? this.literacyOf('capital') : 0.5;
    let annual = 0.014
      + mega.services * 0.026
      + mega.foodSecurity * 0.016
      + literacy * 0.008
      + (futureFx.aiHelp || 0) * 0.05
      + Math.min(0.008, this.urbanEffects().total * 0.0012)
      + (this.has('medecineModerne') ? 0.006 : 0)
      + (this.has('informatique') ? 0.004 : 0)
      - Math.max(0, (this.unrest || 0) - 35) * 0.00035
      - Math.max(0, (this.ensureEconomyState().currency.inflation || 0) - 0.12) * 0.03;
    annual *= this.diff().growth;
    return Math.max(-0.02, Math.min(0.068, annual));
  }
  arcTickMonth() {
    const S = this.ensureSoulState();
    let tax = 0, savoir = 0;
    for (const mega of S.arc.megalopolises) {
      // Les services et la nourriture se dégradent lentement sans
      // investissement : la croissance planétaire se gouverne.
      mega.services = Math.max(0.3, mega.services - 0.0016);
      mega.foodSecurity = Math.max(0.28, mega.foodSecurity - 0.0019);
      const annual = this.arcGrowthRate(mega);
      const logistic = Math.max(0, 1 - mega.pop / Math.max(1, mega.capacity));
      const monthly = annual / 12 * (0.25 + 0.75 * logistic);
      const before = mega.pop;
      mega.pop = Math.max(0, Math.min(mega.capacity * 1.02, mega.pop * (1 + monthly)));
      mega.lastGrowth = mega.pop - before;
      tax += mega.pop * 0.0016 * (this.laws.taxes / 10);
      savoir += mega.pop * 0.00016;
      mega.lastContribution = { day: this.day, pieces: mega.pop * 0.0016 * (this.laws.taxes / 10),
        savoir: mega.pop * 0.00016, growth: mega.lastGrowth, annualRate: annual };
    }
    if (S.arc.megalopolises.length) {
      this.res.pieces += tax;
      this.res.savoir += savoir;
      // Industrie des cohortes : les mégalopoles produisent aussi les
      // intrants de leur propre densification (chaînes Phase 5 à grande
      // échelle), en flux bornés par habitant.
      const megaPop = this.arcPop();
      this.res.metal += megaPop * 0.00006;
      this.res.produits += megaPop * 0.00006;
      this.res.nourriture += megaPop * 0.0009;
    }
    this.checkArcMilestones();
  }
  checkArcMilestones() {
    const S = this.ensureSoulState();
    const country = this.countryPop();
    for (const m of ARC_MILESTONES) {
      if (country >= m.pop && !S.arc.milestones[m.id]) {
        S.arc.milestones[m.id] = { day: this.day, year: this.year(), pop: country };
        if (m.id === 'cent-millions') {
          S.arc.planetaryMode = true;
          S.arc.planetaryDay = this.day;
          this.victory = true;
        }
        this.soulChronicle('arc-' + m.id,
          `${m.icon} Palier planétaire : ${m.name}`,
          `Le pays compte ${country.toLocaleString('fr-CA')} habitants en l’an ${this.year()}. ${m.id === 'cent-millions'
            ? 'Mode planétaire atteint : cent millions d’âmes en cohortes, notables et mégalopoles — la vision de la fondation, accomplie sans jamais simuler cent millions d’agents.'
            : 'Les cohortes, les colonies et les mégalopoles portent une échelle que les fondateurs n’auraient pas osé rêver.'}`);
      }
    }
    return S.arc.milestones;
  }
  arcSummary() {
    const S = this.ensureSoulState();
    const country = this.countryPop();
    const next = ARC_MILESTONES.find(m => country < m.pop) || null;
    return { country, capacity: this.arcCapacity(), megaPop: this.arcPop(),
      megalopolises: S.arc.megalopolises, milestones: S.arc.milestones,
      planetaryMode: S.arc.planetaryMode, next,
      progress: next ? Math.min(1, Math.log10(Math.max(10, country)) / Math.log10(next.pop)) : 1 };
  }

  // --- 50. Ministre conseiller ---
  advisorIdentity() {
    const S = this.ensureSoulState();
    if (!S.advisor.name) {
      const F = this.ensureFutureState();
      S.advisor.name = F.ai.level && F.ai.name
        ? `${F.ai.name}, ministre-conseillère`
        : advisorName(this.worldSeed ?? this.seed ?? 0, this.cultureOf?.('capital')?.name || '');
    }
    return S.advisor.name;
  }
  advisorCandidates() {
    const S = this.ensureSoulState();
    const out = [];
    const refused = kind => (S.advisor.refusedKinds[kind]?.count || 0) >= 2
      && this.day - (S.advisor.refusedKinds[kind]?.lastDay || -9999) < 720;
    const add = (kind, urgency, title, argument, effectText, cost = {}) => {
      if (!refused(kind)) out.push({ kind, urgency, title, argument, effectText, cost });
    };
    const foodDays = this.pop > 0 ? this.res.nourriture / (this.pop * 0.62) : 999;
    if (foodDays < 55 && this.res.pieces > 60)
      add('grain', foodDays < 25 ? 3 : 2, 'Acheter du grain maintenant',
        `Réserves à ${Math.floor(foodDays)} jours : une mauvaise saison suffit à affamer la capitale.`,
        `+${Math.max(300, Math.round(this.pop * 14)).toLocaleString('fr-CA')} nourriture contre pièces, effet immédiat.`,
        { pieces: Math.round(70 + this.pop * 0.22) });
    const room = this.effectiveHousing() - this.pop;
    if (room < Math.max(6, this.pop * 0.08) && this.countryPop() > 80)
      add('logement', 2, 'Dégager du logement effectif',
        `Marge de logement : ${Math.round(room)} places pour ${this.pop} habitants. Les familles s’entassent.`,
        'Un chantier de logement adapté à l’ère est lancé en automatique.',
        {});
    const svc = this.services();
    if (this.pop > 90 && svc.index < 0.62)
      add('services', 2, 'Renforcer les services débordés',
        `Indice de services à ${Math.round(svc.index * 100)} % : eau, santé et verts tirent le moral vers le bas.`,
        'Un parc, un aqueduc ou une clinique selon le manque le plus criant.',
        {});
    const outbreak = this.activeOutbreak();
    if (outbreak && !this.isQuarantined('capital'))
      add('quarantaine', 3, `Quarantaine contre ${outbreak.name}`,
        'Les convois propagent plus vite que les remèdes. Contenir d’abord, commercer ensuite.',
        'Capitale en quarantaine : propagation contenue, commerce ralenti.', {});
    const declining = this.ensureLivingState().species
      .filter(sp => sp.discovered && !sp.extinct && sp.policy === 'libre'
        && this.speciesHealth(sp) < 0.42 && this.playerOnContinent(sp.continentId))[0];
    if (declining)
      add('espece', 2, `Protéger ${declining.name}`,
        `Habitat à ${Math.round(this.speciesHealth(declining) * 100)} % : la prophétie n’aura même pas besoin d’oracle.`,
        'Espèce placée sous protection, déclin ralenti.', {});
    const E = this.ensureEconomyState();
    if (this.has('monnaie') && E.currency.inflation > 0.13)
      add('inflation', 3, 'Resserrer le crédit',
        `Inflation à ${Math.round(E.currency.inflation * 100)} %/an : les salaires courent après les prix.`,
        'Banque centrale : resserrement, inflation en baisse dans les mois qui viennent.', {});
    if (this.sovereignDebt() > Math.max(300, this.countryPop() * 1.4) && this.res.pieces > 200)
      add('dette', 2, 'Rembourser une part de la dette',
        `Dette souveraine ${Math.round(this.sovereignDebt()).toLocaleString('fr-CA')} pièces, service ${Math.round(this.debtServiceMonthly())}/mois.`,
        'Remboursement partiel immédiat, service mensuel allégé.',
        { pieces: Math.min(Math.round(this.res.pieces * 0.4), Math.ceil(this.sovereignDebt() * 0.25)) });
    if (this.educationActionPlan().ok)
      add('education', 1, 'Investir dans l’éducation de masse',
        `Alphabétisation capitale à ${Math.round(this.literacyOf('capital') * 100)} % : chaque point paie en recherche, santé et talents.`,
        'Niveau d’éducation publique +1, effets durables.', this.educationActionPlan().cost);
    if (S.prophecies.some(p => !p.response))
      add('prophetie', 2, 'Répondre à la prophétie en attente',
        'Une prophétie sans réponse devient un récit que les factions écrivent à ta place.',
        'Préparation financée contre le risque annoncé.', {});
    if (!S.mystery.revealed && this.mysteryPlan().ok)
      add('mystere', 1, `Enquêter : ${S.mystery.title}`,
        `Étape ${S.mystery.stage + 1}/4 prête : ${MYSTERY_STAGES[S.mystery.stage].name.toLowerCase()}. La vérité de cette graine attend.`,
        'Enquête lancée avec le choix prudent, trace en chronique.', this.mysteryPlan().cost);
    if (this.arcUnlocked() && this.has('architectureExtreme')) {
      if (!S.arc.megalopolises.length && this.megalopolisPlan().ok)
        add('megalopole', 2, 'Fonder la première mégalopole',
          'Sans cohortes planétaires, les 100 millions resteront un slogan. La première mégalopole ouvre l’arc.',
          'Mégalopole fondée, capacité 400 000 habitants.', this.megalopolisPlan().cost);
      else if (S.arc.megalopolises.length) {
        const tight = S.arc.megalopolises.find(m => m.pop / m.capacity > 0.72);
        const weak = S.arc.megalopolises.find(m => m.services < 0.55 || m.foodSecurity < 0.55);
        if (tight && this.arcInvestPlan('capacite', tight.id).ok)
          add('arc-capacite', 2, `Densifier ${tight.name}`,
            `${tight.name} remplit ${Math.round(tight.pop / tight.capacity * 100)} % de sa capacité : la croissance va buter sur les murs.`,
            'Capacité ×2,6, niveau de mégalopole +1.', this.arcInvestPlan('capacite', tight.id).cost);
        else if (weak) {
          const kind = weak.foodSecurity < weak.services ? 'nourriture' : 'services';
          if (this.arcInvestPlan(kind, weak.id).ok)
            add('arc-' + kind, 2, `Soutenir ${weak.name}`,
              `${weak.name} : services ${Math.round(weak.services * 100)} %, nourriture ${Math.round(weak.foodSecurity * 100)} %. La croissance planétaire se gouverne.`,
              kind === 'nourriture' ? 'Sécurité alimentaire +16 points.' : 'Services +14 points.',
              this.arcInvestPlan(kind, weak.id).cost);
        }
      }
    }
    const F = this.ensureFutureState();
    if (F.ai.level && F.ai.drift > 0.4 && this.res.pieces > 350 + F.ai.level * 220)
      add('audit-ia', 3, `Auditer ${F.ai.name}`,
        `Dérive IA à ${Math.round(F.ai.drift * 100)} % : l’audit coûte moins cher que la rébellion logicielle.`,
        'Alignement remonté, dérive réduite.', { pieces: 350 + F.ai.level * 220 });
    if (!out.length)
      add('tresor', 1, 'Constituer une réserve de crise',
        'Rien ne brûle : c’est exactement le moment de préparer les années dures.',
        'Faveur et moral en hausse, trésor sanctuarisé symboliquement.', { pieces: 40 });
    return out.sort((a, b) => b.urgency - a.urgency);
  }
  generateAdvisorProposals(force = false) {
    const S = this.ensureSoulState();
    this.advisorIdentity();
    if (!force && S.advisor.proposals.length) return S.advisor.proposals;
    if (!force && this.day - S.advisor.lastDay < 90) return S.advisor.proposals;
    const fresh = this.advisorCandidates()
      .filter(c => !S.advisor.proposals.some(p => p.kind === c.kind))
      .slice(0, 3)
      .map(c => ({ id: 'conseil-' + (S.seq++), ...c, day: this.day,
        expiresDay: this.day + 540, status: 'proposee' }));
    S.advisor.proposals = [...S.advisor.proposals, ...fresh].slice(0, 3);
    S.advisor.lastDay = this.day;
    if (fresh.length)
      this.pushLog(`🧭 ${S.advisor.name} dépose ${fresh.length} proposition${fresh.length > 1 ? 's' : ''} chiffrée${fresh.length > 1 ? 's' : ''} dans Monde → Âme du jeu. Rien ne se fera sans ton accord.`, 'info');
    return S.advisor.proposals;
  }
  acceptAdvisorProposal(id) {
    const S = this.ensureSoulState();
    const prop = S.advisor.proposals.find(p => p.id === id) || S.advisor.proposals[0];
    if (!prop) return { ok: false, reasons: ['Aucune proposition du conseiller en attente.'] };
    let result = { ok: true };
    const pay = cost => {
      const missing = Object.entries(cost || {}).filter(([r, c]) => (this.res[r] || 0) < c);
      if (missing.length) return { ok: false, reasons: ['Il manque : ' + missing.map(([r, c]) => `${Math.ceil(c - this.res[r])} ${r}`).join(', ') + '.'] };
      for (const [r, c] of Object.entries(cost || {})) this.res[r] -= c;
      return { ok: true };
    };
    switch (prop.kind) {
      case 'grain': {
        result = pay(prop.cost);
        if (result.ok) this.res.nourriture += Math.max(300, Math.round(this.pop * 14));
        break;
      }
      case 'logement': {
        const type = this.has('architectureExtreme') ? 'tour_ciel'
          : this.has('ingenierie') ? 'immeuble' : this.has('maconnerie') ? 'maison' : 'hutte';
        result = this.buildAuto(type, 1)
          ? { ok: true } : { ok: false, reasons: [this.buildBlockReason(type) || 'Chantier impossible.'] };
        break;
      }
      case 'services': {
        const svc = this.services();
        const type = svc.eau < 0.6 && this.has('ingenierie') ? 'aqueduc'
          : svc.sante < 0.6 && this.has('medecine') ? 'clinique' : 'parc';
        result = this.buildAuto(type, 1)
          ? { ok: true } : { ok: false, reasons: [this.buildBlockReason(type) || 'Chantier impossible.'] };
        break;
      }
      case 'quarantaine': result = this.setQuarantine('capital', true); break;
      case 'espece': {
        const sp = this.ensureLivingState().species
          .filter(x => x.discovered && !x.extinct && x.policy === 'libre')
          .sort((a, b) => this.speciesHealth(a) - this.speciesHealth(b))[0];
        result = sp ? this.setSpeciesPolicy(sp.id, 'protegee')
          : { ok: false, reasons: ['Aucune espèce à protéger.'] };
        break;
      }
      case 'inflation': result = this.actOnBank('resserrer'); break;
      case 'dette': result = this.repayDebt(prop.cost.pieces || 100); break;
      case 'education': result = this.actOnEducation(); break;
      case 'prophetie': {
        const pr = S.prophecies.find(p => !p.response);
        result = pr ? this.respondProphecy(pr.id, 'preparer')
          : { ok: false, reasons: ['Plus de prophétie sans réponse.'] };
        break;
      }
      case 'mystere': result = this.investigateMystery(); break;
      case 'megalopole': result = this.foundMegalopolis(); break;
      case 'arc-capacite': result = this.investArc('capacite'); break;
      case 'arc-services': result = this.investArc('services'); break;
      case 'arc-nourriture': result = this.investArc('nourriture'); break;
      case 'audit-ia': result = this.auditAI(); break;
      case 'tresor': {
        result = pay(prop.cost);
        if (result.ok) {
          this.favor = Math.min(this.favorMax(), (this.favor || 0) + 4);
          this.unrest = Math.max(0, (this.unrest || 0) - 3);
        }
        break;
      }
      default: result = { ok: false, reasons: ['Proposition inconnue.'] };
    }
    if (!result.ok) return { ok: false, reasons: result.reasons || ['Action impossible.'], proposal: prop };
    prop.status = 'acceptee';
    prop.resolvedDay = this.day;
    S.advisor.proposals = S.advisor.proposals.filter(p => p !== prop);
    S.advisor.history.unshift(prop);
    S.advisor.history = S.advisor.history.slice(0, 24);
    S.advisor.accepted++;
    this.soulChronicle('conseil-accepte-' + prop.id,
      `🧭 Conseil suivi : ${prop.title}`,
      `${S.advisor.name} avait argumenté : ${prop.argument} Le pouvoir accepte. Effet annoncé : ${prop.effectText} Le ministre note que ce type de décision passe — il en proposera d’autres, toujours sans agir seul.`);
    return { ok: true, proposal: prop, result };
  }
  refuseAdvisorProposal(id) {
    const S = this.ensureSoulState();
    const prop = S.advisor.proposals.find(p => p.id === id) || S.advisor.proposals[0];
    if (!prop) return { ok: false, reasons: ['Aucune proposition du conseiller en attente.'] };
    prop.status = 'refusee';
    prop.resolvedDay = this.day;
    S.advisor.proposals = S.advisor.proposals.filter(p => p !== prop);
    S.advisor.history.unshift(prop);
    S.advisor.history = S.advisor.history.slice(0, 24);
    S.advisor.refused++;
    const rec = S.advisor.refusedKinds[prop.kind] || { count: 0, lastDay: -9999 };
    rec.count++; rec.lastDay = this.day;
    S.advisor.refusedKinds[prop.kind] = rec;
    this.pushLog(`🧭 Conseil refusé : « ${prop.title} ». ${S.advisor.name} note le refus et apprendra à proposer autrement.`, 'info');
    return { ok: true, proposal: prop, learned: rec.count >= 2 };
  }

  soulTick() {
    const S = this.ensureSoulState();
    // Échéances de prophéties : datées, jamais surprises.
    for (const pr of [...S.prophecies])
      if (this.day >= pr.deadlineDay) this.resolveProphecy(pr);
    if (this.day % 30 !== 0) return;
    this.arcTickMonth();
    // Naissance naturelle d'une prophétie quand le monde la porte :
    // temple ou foi, population suffisante, au plus deux actives.
    if (this.countryPop() >= 600 && (this.countB('temple') > 0 || this.faith)
        && S.prophecies.length < 2 && this.day - S.lastProphecyDay > 1440
        && (this.prophecyCandidates()[0]?.[1] || 0) >= 1.8
        && this.soulRoll() < 0.06 * this.storyteller)
      this.consultOracle({ free: true });
    // Le conseiller propose, le joueur dispose.
    if (this.countryPop() >= 60 && !S.advisor.proposals.length
        && this.day - S.advisor.lastDay > 180)
      this.generateAdvisorProposals();
    for (const prop of [...S.advisor.proposals])
      if (this.day > prop.expiresDay) {
        S.advisor.proposals = S.advisor.proposals.filter(p => p !== prop);
        prop.status = 'expiree';
        S.advisor.history.unshift(prop);
      }
  }

  // ---------- DA hybride B : gouverner un pays (2027-01-01) ----------
  ensureGovernanceState() {
    if (!this.governance || typeof this.governance !== 'object') this.governance = {};
    const G = this.governance;
    if (G._ready && G.budgets && G.capacities) return G;
    G.mode = 'pays'; // seul mode : départ pays ~10 000, pas de mode Origines
    G.budgets = normalizeBudgets(G.budgets || {});
    G.capacities = G.capacities && typeof G.capacities === 'object' ? G.capacities : {};
    for (const id of Object.keys(BUDGET_DOMAINS))
      G.capacities[id] = Math.max(0, Math.min(1, G.capacities[id] ?? 0.45));
    G.urbanHousing = Math.max(0, G.urbanHousing || 0);
    G.projects = Array.isArray(G.projects) ? G.projects : [];
    G.projectHistory = Array.isArray(G.projectHistory) ? G.projectHistory : [];
    G.mandates = Array.isArray(G.mandates) ? G.mandates : [];
    G.mandateHistory = Array.isArray(G.mandateHistory) ? G.mandateHistory : [];
    G.refusedMandates = G.refusedMandates && typeof G.refusedMandates === 'object' ? G.refusedMandates : {};
    G.lastBudgetDay = G.lastBudgetDay ?? -9999;
    G.lastMandateDay = G.lastMandateDay ?? -9999;
    G.visibleGrowth = G.visibleGrowth || { buildings: 0, densified: 0, lastText: '' };
    G.eraIdx = G.eraIdx ?? countryEraForPop(this.countryPop ? this.countryPop() : this.pop).idx;
    G.convertedNotice = !!G.convertedNotice;
    G.foundedCountry = !!G.foundedCountry;
    G._ready = true;
    return G;
  }
  countryEra() {
    const era = countryEraForPop(this.countryPop());
    const progress = era.next
      ? Math.max(0, Math.min(1, (Math.log10(Math.max(10, this.countryPop())) - Math.log10(Math.max(10, era.pop || 10000)))
        / (Math.log10(era.next.pop) - Math.log10(Math.max(10, era.pop || 10000)))))
      : 1;
    return { ...era, progress, pop: this.countryPop() };
  }
  // Nouvelle partie unique : un pays fondé de ~10 000 habitants.
  foundCountry(name = 'Aube-Nouvelle') {
    const G = this.ensureGovernanceState();
    if (G.foundedCountry) return { ok: false, reason: 'Pays déjà fondé.' };
    this.colonyName = name;
    // Technologies d'un pays déjà vivant, sans ouvrir le futur d'un coup.
    for (const t of ['agriculture', 'poterie', 'ecriture', 'monnaie', 'maconnerie',
      'medecine', 'education', 'ingenierie', 'navigation', 'imprimerie']) this.techs.add(t);
    this.tierIdx = Math.max(this.tierIdx, 4); // Cité héritée ; ères de pays par-dessus
    this.regime = this.regime || 'republique';
    this.res = { nourriture: 150000, bois: 5200, pierre: 3800, savoir: 900, pieces: 6500,
      foi: 240, minerai: 320, metal: 180, produits: 420 };
    this.laws.taxes = 12; this.laws.immigration = 55; this.laws.environnement = 35;
    // Notables individuels bornés + cohortes : capitale ~6 000.
    while (this.agents.length < 180) this.spawn(Math.floor(this.rand(16, 62)));
    this.aggregatePop = Math.max(0, 6000 - this.agents.length);
    G.urbanHousing = 6800;
    for (const id of Object.keys(BUDGET_DOMAINS)) G.capacities[id] = 0.62;
    G.capacities.nourriture = 0.68; G.capacities.logement = 0.66;
    // Capitale visible : quartiers représentatifs, pas 6 000 emprises.
    const capitalPlan = [
      ...Array(14).fill('maison'), ...Array(8).fill('immeuble'), ...Array(10).fill('ferme'),
      ...Array(4).fill('marche'), ...Array(3).fill('ecole'), ...Array(3).fill('clinique'),
      ...Array(3).fill('parc'), ...Array(2).fill('temple'), ...Array(2).fill('atelier'),
      'grenier', 'grenier', 'entrepot', 'garde', 'garde', 'aqueduc', 'universite', 'laboratoire', 'theatre', 'banque',
    ];
    for (const type of capitalPlan) this.build(type, undefined, undefined, true);
    // Deux ou trois bourgs contributifs, stocks et bâtiments locaux.
    const bourgs = [
      { name: 'Valbrume', pop: 1800, type: 'village' },
      { name: 'Port-aux-Saules', pop: 1300, type: 'port' },
      { name: 'Rocfendu', pop: 900, type: 'village' },
    ];
    const spots = this.settlementSpots();
    bourgs.forEach((b, i) => {
      const spot = spots[i] || { x: 0.4 + i * 0.5, y: 0.4 + i * 0.4 };
      const ll = worldToLatLon(spot.x, spot.y);
      const st = { id: 'implantation-' + (this._nextPlaceSeq++), type: b.type, name: b.name,
        x: spot.x, y: spot.y, lat: ll.lat, lon: ll.lon, continentId: 0, overseas: false,
        pop: b.pop, foundedDay: 0, level: 7, buildings: [], autoExport: true, mood: 68,
        urbanCapacity: Math.round(b.pop * 1.18),
        stock: { nourriture: b.pop * 22, bois: 900, pierre: 620, pieces: 700, savoir: 80,
          foi: 40, minerai: 60, metal: 30, produits: 90 } };
      this.settlements.push(st);
      for (const type of ['maison', 'maison', 'ferme', 'ferme', 'marche', 'temple', 'ecole', 'clinique', 'parc', 'grenier']) {
        const s2 = this.findSettlementSpot(st, type);
        if (s2) st.buildings.push({ type, x: s2.x, y: s2.y, variant: st.buildings.length % 3,
          construction: 0, totalDays: 0, bornDay: 0, auto: true });
      }
    });
    this.ensureTerritoryState(); this.ensurePeopleState();
    for (const place of this.territoryPlaces(false)) this.ensureCultureEducation(place);
    if (this.people) this.people.educationLevel = Math.max(this.people.educationLevel || 0, 2);
    G.foundedCountry = true;
    G.eraIdx = this.countryEra().idx;
    this.pushLog(`👑 ${name} est fondé : ${this.countryPop().toLocaleString('fr-CA')} habitants, une capitale et trois bourgs. Gouverne par budgets, grands projets et mandats.`, 'tier');
    recordEvent(this, { family: 'fondation-pays', category: 'gouvernance', kind: 'tier', major: true,
      title: `Fondation de ${name}`,
      text: `${name} naît comme un pays entier : capitale, bourgs, frontières, culture et voisins. Le dieu-gouverneur ne pose plus chaque maison ; il fixe les budgets, lance les grands projets et répond aux mandats de son ministre.`,
      actors: [], place: name, context: { pop: this.countryPop(), season: this.season(), tier: this.tier.id } });
    this.generateMandates(true);
    return { ok: true, pop: this.countryPop(), capital: this.pop,
      settlements: this.settlements.map(st => ({ name: st.name, pop: st.pop })) };
  }
  setBudget(domain, share) {
    const G = this.ensureGovernanceState();
    if (!BUDGET_DOMAINS[domain]) return { ok: false, reason: 'Domaine inconnu.' };
    const before = { ...G.budgets };
    const target = Math.max(0, Math.min(55, Number(share) || 0));
    const others = Object.keys(BUDGET_DOMAINS).filter(id => id !== domain);
    const otherTotal = others.reduce((n, id) => n + G.budgets[id], 0) || 1;
    G.budgets[domain] = target;
    for (const id of others) G.budgets[id] = G.budgets[id] / otherTotal * (100 - target);
    G.budgets = normalizeBudgets(G.budgets);
    const drift = Math.round((target - G.budgets[domain]) * 10) / 10;
    if (drift) {
      const other = Object.entries(G.budgets).filter(([id]) => id !== domain)
        .sort((a, b) => b[1] - a[1])[0][0];
      G.budgets[domain] = target;
      G.budgets[other] = Math.round((G.budgets[other] - drift) * 10) / 10;
    }
    return { ok: true, before, after: { ...G.budgets },
      effect: this.budgetEffect(domain) };
  }
  budgetEnvelope() {
    // Enveloppe mensuelle réelle : assise fiscale du pays, bornée par le trésor.
    const fiscal = this.countryPop() * 0.10 * (this.laws.taxes / 10)
      * (0.75 + (this.ensureGovernanceState().capacities.infrastructures || 0) * 0.5);
    return Math.max(0, Math.min(this.res.pieces * 0.35, fiscal));
  }
  budgetEffect(domain) {
    const G = this.ensureGovernanceState();
    const def = BUDGET_DOMAINS[domain];
    const monthly = this.budgetEnvelope() * (G.budgets[domain] || 0) / 100;
    const need = Math.max(70, this.countryPop() * 0.016);
    const pressure = monthly / need;
    return { domain, share: G.budgets[domain], monthly: Math.round(monthly),
      capacity: Math.round((G.capacities[domain] || 0) * 100),
      trend: pressure > 1.25 ? 'en forte croissance' : pressure > 0.75 ? 'stable ou en croissance'
        : pressure > 0.35 ? 'en érosion lente' : 'en déclin',
      text: `${def.icon} ${def.name} : ${G.budgets[domain]} % du budget, ~${Math.round(monthly).toLocaleString('fr-CA')} pièces/mois, capacité ${Math.round((G.capacities[domain] || 0) * 100)} % — ${def.effect.toLowerCase()}.` };
  }
  budgetReport() {
    return Object.keys(BUDGET_DOMAINS).map(id => this.budgetEffect(id));
  }
  governanceVisibleBuild(domain) {
    const G = this.ensureGovernanceState();
    const def = BUDGET_DOMAINS[domain];
    const types = def.buildings.filter(t => !BUILDINGS[t].tech || this.has(BUILDINGS[t].tech));
    if (!types.length) return null;
    const type = types[(G.visibleGrowth.buildings + domain.length) % types.length];
    // Densifier d'abord quand la carte est déjà riche : visible, borné.
    const densifiable = this.buildings.filter(b => ['maison', 'immeuble'].includes(b.type)
      && (b.level || 1) < 5 && !(b.construction > 0));
    if (domain === 'logement' && densifiable.length && this.buildings.length > 90) {
      const b = densifiable[G.visibleGrowth.densified % densifiable.length];
      b.level = (b.level || 1) + 1; this._buildingVersion = (this._buildingVersion || 0) + 1;
      G.visibleGrowth.densified++;
      G.visibleGrowth.lastText = `Un quartier de la capitale densifie (niveau ${b.level}).`;
      return { kind: 'densification', type: b.type, level: b.level };
    }
    if (this.buildings.length < 260 && this.build(type, undefined, undefined, true)) {
      const b = this.buildings[this.buildings.length - 1];
      if (b) { b.auto = true; b.construction = Math.min(b.construction || 45, 45); b.totalDays = b.construction; }
      G.visibleGrowth.buildings++;
      G.visibleGrowth.lastText = `${BUILDINGS[type].name} achevé par le budget ${def.name.toLowerCase()}.`;
      return { kind: 'batiment', type };
    }
    const st = [...(this.settlements || [])].sort((a, b) => a.pop - b.pop)[0];
    if (st) {
      const spot = this.findSettlementSpot(st, type);
      if (spot) {
        st.buildings.push({ type, x: spot.x, y: spot.y, variant: st.buildings.length % 3,
          construction: 45, totalDays: 45, bornDay: this.day, auto: true });
        G.visibleGrowth.buildings++;
        G.visibleGrowth.lastText = `${BUILDINGS[type].name} en chantier à ${st.name}.`;
        return { kind: 'batiment', type, place: st.name };
      }
    }
    return null;
  }
  governanceTick() {
    const G = this.ensureGovernanceState();
    if (!G.foundedCountry || this.day % 30 !== 0) return;
    // Budgets mensuels : le trésor paie, les capacités montent ou s'érodent.
    const envelope = this.budgetEnvelope();
    const spent = Math.min(this.res.pieces, envelope);
    this.res.pieces -= spent;
    const need = Math.max(70, this.countryPop() * 0.016);
    let built = null;
    for (const [id, def] of Object.entries(BUDGET_DOMAINS)) {
      const monthly = spent * (G.budgets[id] || 0) / 100;
      const pressure = monthly / need;
      const delta = pressure > 0.75
        ? Math.min(0.012, 0.002 + (pressure - 0.75) * 0.007) * (1 - G.capacities[id])
        : -Math.min(0.02, 0.004 + (0.75 - pressure) * 0.02) * (0.35 + G.capacities[id]);
      G.capacities[id] = Math.max(0.03, Math.min(1, G.capacities[id] + delta));
      if (pressure > 1.05 && G.budgets[id] >= 10 && G.capacities[id] < 0.92
          && (!built || pressure > built.pressure)) built = { id, pressure };
    }
    // Construction visible trimestrielle : le poste le plus fort bâtit
    // ou densifie sous les yeux du joueur, sans spam de bâtiments.
    if (built && this.day % 90 === 0 && Object.values(G.capacities).reduce((a, b) => a + b, 0) / 8 > 0.25) this.governanceVisibleBuild(built.id);
    G.lastBudgetDay = this.day;
    G.lastEnvelope = Math.round(spent);
    // Logement-cohorte : le budget logement ouvre des places, la négligence les ferme.
    const housingPressure = (spent * G.budgets.logement / 100) / need;
    const housingDelta = this.countryPop() * (housingPressure > 0.8
      ? 0.002 + Math.min(0.004, (housingPressure - 0.8) * 0.003)
      : -0.0025);
    G.urbanHousing = Math.max(this.pop * 0.55, G.urbanHousing + housingDelta);
    for (const st of this.settlements || []) {
      st.urbanCapacity = Math.max(st.pop * 0.62,
        (st.urbanCapacity || st.pop) + st.pop * (housingPressure > 0.8 ? 0.002 : -0.002));
    }
    // Éducation/santé branchées sur les systèmes existants.
    if (this.people) {
      const targetEdu = Math.round(G.capacities.education * 5);
      this.people.educationLevel = Math.max(0, Math.min(5,
        (this.people.educationLevel || 0) + Math.sign(targetEdu - (this.people.educationLevel || 0)) * (Math.abs(targetEdu - (this.people.educationLevel || 0)) > 0 ? 1 : 0)));
    }
    // Grands projets : progression datée, achèvement visible.
    for (const pr of [...G.projects]) {
      pr.progress = Math.min(1, (this.day - pr.startedDay) / Math.max(30, pr.days));
      if (pr.progress >= 1) this.completeGrandProject(pr);
    }
    // Mandats : progression, résolution bornée, nouvelles propositions.
    for (const m of [...G.mandates]) {
      m.progress = this.mandateProgress(m);
      if (m.status === 'actif' && m.progress >= 1) this.resolveMandate(m, true);
      else if (m.status === 'actif' && this.day > m.deadlineDay) this.resolveMandate(m, false);
      else if (m.status === 'propose' && this.day > m.expiresDay) {
        m.status = 'expire'; G.mandates = G.mandates.filter(x => x !== m);
        G.mandateHistory.unshift(m);
      }
    }
    if (this.countryPop() >= 900 && G.mandates.length < 2
        && this.day - G.lastMandateDay > 720) this.generateMandates();
    // Ères de pays : annonce historique, leviers qui montent d'échelle.
    const era = this.countryEra();
    if (era.idx > G.eraIdx) {
      G.eraIdx = era.idx;
      this.favor = Math.min(100, (this.favor || 0) + 12);
      this.pushLog(`${era.icon} NOUVELLE ÈRE : ${era.name} — ${era.desc} Leviers : ${era.lever.toLowerCase()}.`, 'tier');
      recordEvent(this, { family: 'ere-' + era.id, category: 'gouvernance', kind: 'tier', major: true,
        title: era.name, text: `Le pays entre dans l’ère ${era.name.toLowerCase()} avec ${this.countryPop().toLocaleString('fr-CA')} habitants. ${era.desc}`,
        actors: [], place: this.colonyName || 'Capitale',
        context: { pop: this.countryPop(), season: this.season(), tier: this.tier.id } });
    }
  }
  grandProjectPlan(type, opts = {}) {
    const G = this.ensureGovernanceState();
    const def = GRAND_PROJECTS[type];
    const reasons = [];
    if (!def) return { ok: false, reasons: ['Projet inconnu.'], cost: {}, days: 0 };
    if (def.tech && !this.has(def.tech))
      reasons.push('Technologie requise : ' + (TECHS.find(t => t.id === def.tech)?.name || def.tech) + '.');
    if (G.projects.length >= 3) reasons.push('Trois grands projets déjà en cours : termine-en un avant d’en lancer un autre.');
    if (type === 'merveille' && !WONDERS.some(w => !this.wonders[w.id]?.built && this.countryPop() >= w.pop && (!w.tech || this.has(w.tech))))
      reasons.push('Aucune merveille accessible pour le moment (population ou technologie).');
    if (type === 'megalopole' && !this.megalopolisPlan().ok)
      reasons.push(...this.megalopolisPlan().reasons);
    if (def.infra) {
      const toId = opts.toId || (this.settlements || []).find(st => !st.offworld)?.id;
      if (!toId) reasons.push('Il faut une deuxième ville du pays à relier.');
      else {
        const infra = this.infrastructurePlan(def.infra, 'capital', toId);
        if (!infra.ok) reasons.push(...infra.reasons);
      }
    }
    const scale = def.costScale * (1 + Math.log10(Math.max(10, this.countryPop())) * 0.22) * this.diff().cost;
    const cost = { pieces: Math.round(900 * scale), bois: Math.round(420 * scale),
      pierre: Math.round(360 * scale), nourriture: Math.round(500 * scale) };
    const missing = Object.entries(cost).filter(([r, c]) => this.res[r] < c)
      .map(([r, c]) => `${Math.ceil(c - this.res[r]).toLocaleString('fr-CA')} ${r}`);
    if (missing.length) reasons.push('Il manque : ' + missing.join(', ') + '.');
    return { ok: reasons.length === 0, reasons, cost, days: def.days, def,
      toId: opts.toId || (this.settlements || []).find(st => !st.offworld)?.id || null,
      lat: opts.lat, lon: opts.lon, x: opts.x, y: opts.y };
  }
  launchGrandProject(type, opts = {}) {
    const G = this.ensureGovernanceState();
    const plan = this.grandProjectPlan(type, opts);
    if (!plan.ok) return { ok: false, reasons: plan.reasons, plan };
    for (const [r, c] of Object.entries(plan.cost)) this.res[r] -= c;
    const project = { id: 'projet-' + this.day + '-' + G.projects.length + '-' + type,
      type, name: opts.name || plan.def.name, icon: plan.def.icon,
      startedDay: this.day, days: plan.days, progress: 0, cost: plan.cost,
      toId: plan.toId, lat: opts.lat, lon: opts.lon, x: opts.x, y: opts.y, status: 'actif' };
    G.projects.push(project);
    this.pushLog(`${plan.def.icon} Grand projet lancé : ${project.name} — aboutissement dans environ ${Math.round(plan.days / 360 * 10) / 10} ans.`, 'tier');
    return { ok: true, project, plan };
  }
  completeGrandProject(project) {
    const G = this.ensureGovernanceState();
    G.projects = G.projects.filter(p => p !== project);
    project.status = 'acheve'; project.endedDay = this.day; project.progress = 1;
    let detail = '';
    if (project.type === 'fonder-ville' || project.type === 'colonisation') {
      const hasGeo = Number.isFinite(project.lat) && Number.isFinite(project.lon);
      const local = hasGeo ? latLonToWorld(project.lat, project.lon)
        : (Number.isFinite(project.x) ? { x: project.x, y: project.y } : this.settlementSpots()[0] || { x: 0.45, y: 0.45 });
      const ll = hasGeo ? { lat: project.lat, lon: project.lon } : worldToLatLon(local.x, local.y);
      const names = ['Nouvelle-Aube', 'Clairval', 'Haute-Rive', 'Port-Lumière', 'Roc-Aube', 'Sableclair'];
      const st = { id: 'implantation-' + (this._nextPlaceSeq++),
        type: project.type === 'colonisation' ? 'colonie' : 'village',
        name: project.cityName || names[(this.settlements.length) % names.length],
        x: local.x, y: local.y, lat: ll.lat, lon: ll.lon,
        continentId: this.planet().continents.findIndex(c => Math.hypot(c.lat - ll.lat, c.lon - ll.lon) < 0.9),
        overseas: project.type === 'colonisation', pop: project.type === 'colonisation' ? 650 : 900,
        foundedDay: this.day, level: 5, buildings: [], autoExport: true, mood: 68,
        urbanCapacity: 1200,
        stock: { nourriture: 16000, bois: 900, pierre: 600, pieces: 700, savoir: 60, foi: 30, minerai: 40, metal: 20, produits: 70 } };
      if (st.continentId < 0) st.continentId = 0;
      this.settlements.push(st);
      for (const type of ['maison', 'ferme', 'marche', 'temple', 'ecole', 'grenier']) {
        const spot = this.findSettlementSpot(st, type);
        if (spot) st.buildings.push({ type, x: spot.x, y: spot.y, variant: st.buildings.length % 3,
          construction: 0, totalDays: 0, bornDay: this.day, auto: true });
      }
      this.ensurePeopleState(); this.ensureCultureEducation({ ...st, kind: 'implantation' });
      detail = `${st.name} compte déjà ${st.pop.toLocaleString('fr-CA')} habitants.`;
    } else if (GRAND_PROJECTS[project.type]?.infra) {
      const infraType = GRAND_PROJECTS[project.type].infra;
      const plan = this.infrastructurePlan(infraType, 'capital', project.toId);
      // Le coût du grand projet couvre la ligne : on la pose sans double paiement.
      if (plan.ok || plan.path?.length) {
        const saved = { ...this.res };
        for (const [r, c] of Object.entries(plan.cost || {})) this.res[r] = (this.res[r] || 0) + c;
        const built = this.buildInfrastructure(infraType, 'capital', project.toId);
        if (!built.ok) this.res = saved;
        detail = built.ok ? `${INFRASTRUCTURES[infraType].name} ouverte entre la capitale et ${this.placeById(project.toId)?.name || 'la province'}.`
          : 'La ligne est tracée ; son ouverture complète attend les derniers travaux.';
      }
    } else if (project.type === 'merveille') {
      const wonder = WONDERS.find(w => !this.wonders[w.id]?.built && this.countryPop() >= w.pop && (!w.tech || this.has(w.tech)));
      if (wonder) {
        this.wonders[wonder.id] = { progress: 1, built: true, day: this.day };
        detail = `${wonder.name} se dresse désormais sur la carte.`;
      }
    } else if (project.type === 'spatioport') {
      if (!this.countB('spatioport')) this.build('spatioport', undefined, undefined, true);
      detail = 'Le spatioport est prêt pour les missions spatiales.';
    } else if (project.type === 'megalopole') {
      const mega = this.foundMegalopolis();
      detail = mega.ok ? `${mega.megalopolis.name} ouvre ses premiers quartiers.` : 'Les fondations de la mégalopole sont posées.';
    }
    G.projectHistory.unshift(project);
    this.favor = Math.min(100, (this.favor || 0) + 8);
    this.pushLog(`${project.icon} Grand projet achevé : ${project.name}. ${detail}`, 'joie');
    recordEvent(this, { family: 'grand-projet-' + project.id, category: 'gouvernance', kind: 'tier', major: true,
      title: project.name, text: `Le chantier national s’achève. ${detail} Le pays voit le résultat sur sa carte, pas seulement dans ses comptes.`,
      actors: [], place: this.colonyName || 'Capitale',
      context: { pop: this.countryPop(), season: this.season(), tier: this.tier.id } });
    return { ok: true, project, detail };
  }
  mandateMetric(kind, domain) {
    const G = this.ensureGovernanceState();
    if (kind === 'population' || kind === 'era') return this.countryPop();
    if (kind === 'reserves') return this.pop ? Math.floor(this.res.nourriture / (this.pop * 0.62)) : 999;
    if (kind === 'alphabetisation') return Math.round((this.literacyOf ? this.literacyOf('capital') : 0.4) * 100);
    if (kind === 'capacite') return Math.round((G.capacities[domain] || 0) * 100);
    if (kind === 'infrastructures') return (this.infrastructures || []).filter(i => !(i.construction > 0)).length;
    if (kind === 'tresor') return Math.floor(this.res.pieces);
    return 0;
  }
  mandateProgress(m) {
    const current = this.mandateMetric(m.kind, m.domain);
    m.current = current;
    if (m.target <= m.start) return current >= m.target ? 1 : 0;
    return Math.max(0, Math.min(1, (current - m.start) / (m.target - m.start)));
  }
  generateMandates(force = false) {
    const G = this.ensureGovernanceState();
    if (!force && G.mandates.filter(m => m.status === 'propose').length >= 2) return [];
    const advisor = this.advisorIdentity ? this.advisorIdentity() : 'Le ministre conseiller';
    const pop = this.countryPop();
    const era = this.countryEra();
    const weakDomain = Object.entries(G.capacities).sort((a, b) => a[1] - b[1])[0][0];
    const candidates = [
      { kind: 'population', title: `Porter le pays à ${Math.round(pop * 1.18).toLocaleString('fr-CA')} habitants`,
        target: Math.round(pop * 1.18), years: 6,
        text: 'Logement, nourriture et moral doivent suivre ensemble.' },
      { kind: 'capacite', domain: weakDomain,
        title: `Relever ${BUDGET_DOMAINS[weakDomain].name.toLowerCase()} à ${Math.min(92, Math.round(G.capacities[weakDomain] * 100) + 18)} % de capacité`,
        target: Math.min(92, Math.round(G.capacities[weakDomain] * 100) + 18), years: 5,
        text: `C’est le point faible du pays : le budget ${BUDGET_DOMAINS[weakDomain].name.toLowerCase()} doit porter l’effort.` },
      { kind: 'reserves', title: 'Porter les réserves à 75 jours de nourriture',
        target: 75, years: 4, text: 'Un pays de cette taille ne vit pas d’une récolte à l’autre.' },
      { kind: 'infrastructures', title: 'Ouvrir deux lignes entre les villes du pays',
        target: this.mandateMetric('infrastructures') + 2, years: 7,
        text: 'Routes, canal ou rail : le territoire doit tenir ensemble.' },
      era.next ? { kind: 'era', title: `Préparer l’ère ${era.next.name} (${era.next.pop.toLocaleString('fr-CA')} habitants)`,
        target: era.next.pop, years: 25, text: era.next.desc } : null,
    ].filter(Boolean);
    const fresh = [];
    for (const c of candidates) {
      if (fresh.length >= 2) break;
      if (G.mandates.some(m => m.kind === c.kind && m.domain === c.domain)) continue;
      const refused = G.refusedMandates[c.kind];
      if (refused && refused.count >= 2 && this.day - refused.lastDay < 720) continue;
      const start = this.mandateMetric(c.kind, c.domain);
      if (start >= c.target) continue;
      const mandate = { id: 'mandat-' + this.day + '-' + c.kind + '-' + fresh.length,
        kind: c.kind, domain: c.domain || null, icon: MANDATE_KINDS[c.kind].icon,
        title: c.title, text: c.text, advisor, status: 'propose',
        start, current: start, target: c.target, progress: 0,
        proposedDay: this.day, expiresDay: this.day + 720,
        deadlineDay: this.day + c.years * 360, years: c.years,
        reward: { pieces: Math.round(500 + pop * 0.05), favor: 8 },
        negotiated: false };
      G.mandates.push(mandate); fresh.push(mandate);
    }
    if (fresh.length) {
      G.lastMandateDay = this.day;
      this.pushLog(`🧭 ${advisor} dépose ${fresh.length} mandat${fresh.length > 1 ? 's' : ''} chiffré${fresh.length > 1 ? 's' : ''} dans Gouverner → Mandats.`, 'info');
    }
    return fresh;
  }
  respondMandate(id, action) {
    const G = this.ensureGovernanceState();
    const m = G.mandates.find(x => x.id === id);
    if (!m) return { ok: false, reason: 'Mandat introuvable.' };
    if (action === 'accepter') {
      if (m.status !== 'propose') return { ok: false, reason: 'Mandat déjà tranché.' };
      m.status = 'actif'; m.acceptedDay = this.day;
      this.pushLog(`${m.icon} Mandat accepté : ${m.title} — échéance an ${Math.floor(m.deadlineDay / 360) + 1}.`, 'info');
      return { ok: true, mandate: m };
    }
    if (action === 'negocier') {
      if (m.status !== 'propose' || m.negotiated) return { ok: false, reason: 'Négociation impossible.' };
      m.negotiated = true;
      m.target = Math.round(m.start + (m.target - m.start) * 0.8);
      m.deadlineDay += 720; m.years += 2;
      m.reward.pieces = Math.round(m.reward.pieces * 0.75);
      m.title += ' (négocié)';
      m.status = 'actif'; m.acceptedDay = this.day;
      this.pushLog(`${m.icon} Mandat négocié et accepté : ${m.title} — échéance an ${Math.floor(m.deadlineDay / 360) + 1}.`, 'info');
      return { ok: true, mandate: m };
    }
    if (action === 'refuser') {
      G.mandates = G.mandates.filter(x => x !== m);
      m.status = 'refuse'; m.endedDay = this.day;
      G.mandateHistory.unshift(m);
      const r = G.refusedMandates[m.kind] || { count: 0, lastDay: -9999 };
      r.count++; r.lastDay = this.day; G.refusedMandates[m.kind] = r;
      this.pushLog(`${m.icon} Mandat refusé : ${m.title}. Le ministre en tiendra compte.`, 'info');
      return { ok: true, mandate: m };
    }
    return { ok: false, reason: 'Action inconnue.' };
  }
  resolveMandate(m, success) {
    const G = this.ensureGovernanceState();
    G.mandates = G.mandates.filter(x => x !== m);
    m.status = success ? 'reussi' : 'echoue'; m.endedDay = this.day;
    m.progress = success ? 1 : this.mandateProgress(m);
    G.mandateHistory.unshift(m);
    if (success) {
      this.res.pieces += m.reward.pieces;
      this.favor = Math.min(100, (this.favor || 0) + m.reward.favor);
      this.unrest = Math.max(0, this.unrest - 4);
      this.pushLog(`${m.icon} Mandat accompli : ${m.title}. Récompense ${m.reward.pieces.toLocaleString('fr-CA')} pièces, faveur +${m.reward.favor}.`, 'joie');
    } else {
      this.unrest = Math.min(100, this.unrest + 5);
      this.pushLog(`${m.icon} Mandat manqué : ${m.title}. Le pays s’en relève, le ministre demande des comptes.`, 'alerte');
    }
    return { ok: true, mandate: m, success };
  }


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
      difficulty: this.difficulty, researchProgress: this.researchProgress || 0, forest: this.forest,
      inequality: this.inequality || 0, tradeCooldown: this._tradeCooldown || {},
      traditions: this.traditions, pendingTradition: this.pendingTradition,
      projects: this.projects || [], settlements: this.settlements || [], expeditions: this.expeditions || [],
      infrastructures: this.infrastructures || [], transports: this.transports || [], nextPlaceSeq: this._nextPlaceSeq || 1,
      parties: this.parties || [], prodigies: this.prodigies || [], awards: this.awards || [],
      lastAwardYear: this._lastAwardYear || 0, lastElectionYear: this._lastElectionYear || 0, wars: this.wars || [],
      favor: this.favor ?? 35, miracleCooldowns: this._miracleCooldowns || {},
      edicts: this.edicts || { accueil: false, rationAuto: false, entretien: false },
      lastReliefDay: this._lastReliefDay ?? -100000, lastAbove14Day: this._lastAbove14Day || 0,
      rngState: this.rng.getState ? this.rng.getState() : null,
      researchQueue: this.researchQueue || [], roleVacancies: this.roleVacancies || [],
      attractivityBonus: this.attractivityBonus || 0, lawShock: this._lawShock || 0,
      stagnation: this._stagnation || null, seasonalObjective: this.seasonalObjective || null,
      aggregateMood: this._aggregateMood ?? 62, discoveredContinents: this.discoveredContinents || [],
      living: this.ensureLivingState(), disasterShock: this._disasterShock || 0,
      people: this.ensurePeopleState(),
      politics: this.ensurePoliticsState(),
      economy: this.ensureEconomyState(),
      future: this.ensureFutureState(),
      soul: this.ensureSoulState(),
      governance: this.ensureGovernanceState(),
    });
  }
  static deserialize(json) {
    const d = JSON.parse(json);
    const s = new Sim(999);
    Object.assign(s, d);
    delete s._terrainGrid; delete s._grid; s._gridVersion = -1; // caches liés à la graine 999 du constructeur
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
    s.difficulty = DIFFICULTIES[d.difficulty] ? d.difficulty : 'equilibre';
    s.researchProgress = d.researchProgress || 0;
    s.forest = d.forest ?? 0.85;
    s.inequality = d.inequality || 0;
    s._tradeCooldown = d.tradeCooldown || {};
    s.foodRatio = 1;
    for (const b of s.buildings || []) {
      if (b.construction === undefined) b.construction = 0; // anciennes sauvegardes : tout est bâti
      if (b.type === 'ferme' && b.quality === undefined) b.quality = 1;
    }
    // Ancienne partie géante : on ne supprime ni habitants ni bâtiments ;
    // les plafonds et services ramèneront l'économie graduellement.
    s.victory = !!d.victory; s._yearStart = d.yearStart || null; s._civic = d.civic || {};
    s.traditions = d.traditions || []; s.pendingTradition = d.pendingTradition || null;
    s.projects = d.projects || []; s.settlements = d.settlements || [];
    s.expeditions = Array.isArray(d.expeditions) ? d.expeditions : [];
    s.infrastructures = Array.isArray(d.infrastructures) ? d.infrastructures : [];
    s.transports = Array.isArray(d.transports) ? d.transports : [];
    s._nextPlaceSeq = d.nextPlaceSeq || 1;
    // Planète jouable : les anciennes parties reçoivent leurs coordonnées
    // planétaires et les civilisations des autres continents, sans rien
    // perdre de la capitale (bâtiments, population, stocks intacts).
    for (const n of s.neighbors || []) {
      if (n.lat === undefined) {
        const ll = worldToLatLon(n.x ?? 0.42, n.y ?? 0.42);
        n.lat = ll.lat; n.lon = ll.lon; n.continentId = 0; n.overseas = false;
        n.distanceKm = distanceKm(CAPITAL_CENTER, ll); n.homePop = n.homePop || n.pop;
      }
    }
    if (!(s.neighbors || []).some(n => n.overseas)) {
      const known = new Set((s.neighbors || []).map(n => n.name));
      const fresh = s.makeNeighbors().filter(n => n.overseas && !known.has(n.name));
      s.neighbors = [...(s.neighbors || []), ...fresh];
      if (fresh.length) s.pushLog(`🌍 Les cartographes révèlent ${fresh.length} civilisations sur les autres continents. Zoome sur la sphère pour les visiter.`, 'info');
    }
    for (const st of s.settlements || []) {
      if (st.lat === undefined) {
        const ll = worldToLatLon(st.x ?? 1, st.y ?? 1);
        st.lat = ll.lat; st.lon = ll.lon; st.continentId = 0; st.overseas = false;
      }
    }
    s.parties = d.parties || []; s.prodigies = d.prodigies || []; s.awards = d.awards || [];
    s._lastAwardYear = d.lastAwardYear || 0; s._lastElectionYear = d.lastElectionYear || 0; s.wars = d.wars || [];
    // Faveur / miracles / édits : anciennes sauvegardes sans ces champs ->
    // défauts doux (faveur 35, aucun cooldown, édits éteints), rien ne se perd.
    s.favor = typeof d.favor === 'number' ? d.favor : 35;
    s._miracleCooldowns = (d.miracleCooldowns && typeof d.miracleCooldowns === 'object')
      ? { ...d.miracleCooldowns } : {};
    s.edicts = { accueil: false, rationAuto: false, entretien: false };
    if (d.edicts && typeof d.edicts === 'object')
      for (const id of Object.keys(s.edicts)) s.edicts[id] = !!d.edicts[id];
    s._lastReliefDay = typeof d.lastReliefDay === 'number' ? d.lastReliefDay : -100000;
    s._lastAbove14Day = typeof d.lastAbove14Day === 'number' ? d.lastAbove14Day : (d.day || 0);
    s._accueilTension = 0; s._entretienPaid = false;
    s.rng = mulberry32(typeof s.seed === 'string' ? hashSeed(s.seed) : (s.seed ?? 424242));
    if (typeof d.rngState === 'number') s.rng.setState(d.rngState);
    else for (let i = 0; i < ((d.day || 0) % 997); i++) s.rng(); // anciennes sauvegardes : décaler la séquence
    s.researchQueue = Array.isArray(d.researchQueue) ? d.researchQueue : [];
    s.roleVacancies = Array.isArray(d.roleVacancies) ? d.roleVacancies : [];
    s.attractivityBonus = d.attractivityBonus || 0;
    s._lawShock = d.lawShock || 0;
    s._stagnation = d.stagnation || { pop: s.pop, sinceDay: s.day || 0 };
    s.seasonalObjective = d.seasonalObjective || null;
    s._aggregateMood = typeof d.aggregateMood === 'number' ? d.aggregateMood : 62;
    s.discoveredContinents = Array.isArray(d.discoveredContinents) ? d.discoveredContinents : [];
    // Graines/biomes/rivaux : anciennes sauvegardes complétées sans
    // réduire les populations déjà établies de la partie.
    for (const n of s.neighbors || []) {
      n.techEra = n.techEra || 0; n.techProgress = n.techProgress || 0;
      if (n.rareBiome === undefined)
        n.rareBiome = s.planet().continents[n.continentId]?.rareBiome || null;
    }
    for (const st of s.settlements || [])
      if (st.rareBiome === undefined)
        st.rareBiome = s.planet().continents[st.continentId]?.rareBiome || null;
    s.ensureTerritoryState();
    s.living = (d.living && typeof d.living === 'object') ? d.living : null;
    s.ensureLivingState();
    // Phase 3 : anciennes sauvegardes complétées (lignées depuis les
    // noms, cultures par lieu, religion depuis la foi existante).
    s.people = (d.people && typeof d.people === 'object') ? d.people : null;
    if (s.people) s.people._ready = false;
    s.ensurePeopleState();
    // Phase 4 : anciennes sauvegardes complétées (accords hérités
    // convertis en traités, guerres enrichies, cycle initial).
    s.politics = (d.politics && typeof d.politics === 'object') ? d.politics : null;
    if (s.politics) s.politics._ready = false;
    s.ensurePoliticsState();
    // Phase 5 : anciennes sauvegardes complétées (marché, monnaie,
    // chaînes depuis les bâtiments, aucune compagnie inventée).
    s.economy = (d.economy && typeof d.economy === 'object') ? d.economy : null;
    if (s.economy) s.economy._ready = false;
    s.ensureEconomyState();
    // Phase 6 : anciennes sauvegardes complétées (système solaire par
    // graine, aucune mission ni IA inventée, augmentations conservées).
    s.future = (d.future && typeof d.future === 'object') ? d.future : null;
    if (s.future) s.future._ready = false;
    s.ensureFutureState();
    // Phase 7 : anciennes sauvegardes complétées (mystère de la graine
    // généré, aucune prophétie ni mégalopole inventée).
    s.soul = (d.soul && typeof d.soul === 'object') ? d.soul : null;
    if (s.soul) s.soul._ready = false;
    s.ensureSoulState();
    // DA hybride B / axe planétaire : anciennes parties converties au
    // modèle de gouvernement sans perte (population, bâtiments, stocks
    // et chronique intacts ; budgets/mandats initialisés, avis UI).
    s.governance = (d.governance && typeof d.governance === 'object') ? d.governance : null;
    if (s.governance) s.governance._ready = false;
    s.ensureGovernanceState(); // minimum technique : ne pas planter sur une ancienne sauvegarde
    s._disasterShock = d.disasterShock || 0;
    delete s.disasterShock;
    delete s.rngState; delete s.lawShock; delete s.stagnation; delete s.aggregateMood;
    delete s.miracleCooldowns; delete s.lastReliefDay; delete s.lastAbove14Day;
    nextId = d.nextId || 100000;
    return s;
  }
}
