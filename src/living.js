// GENÈSE — Phase 2 « Monde vivant » : définitions pures et génération
// déterministe de la faune, des catastrophes et des maladies.
// Aucun DOM, aucune dépendance. La simulation (sim.js) possède l'état
// dynamique ; ce module dit seulement quelles espèces vivent où, quelles
// chaînes causales une catastrophe suit et comment une maladie se nomme.
// Les noms sont composés par graine + lieu + trait : jamais une banque
// fixe qui revient identique d'une partie à l'autre.

import { hashSeed, makeRng, terrainAtLatLon, wrapLon } from './world.js';

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

// ------------------------------------------------------------- faune
// Archétypes écologiques par biome ordinaire et par terre rare. Le rôle
// décide de l'effet réel : nourriture, commerce, savoir/remèdes, moral,
// transport ou danger. `domesticable` + `tech` bornent la domestication.
export const SPECIES_ROLES = {
  nourriture: { name: 'Nourriture', icon: '🍖', resource: 'nourriture' },
  commerce: { name: 'Commerce', icon: '🧶', resource: 'pieces' },
  remede: { name: 'Remèdes', icon: '🌿', resource: 'savoir' },
  transport: { name: 'Transport', icon: '🐎', resource: 'pieces' },
  merveille: { name: 'Merveille vivante', icon: '✨', resource: 'foi' },
  danger: { name: 'Danger', icon: '⚠️', resource: 'pieces' },
};

const BIOME_SPECIES = {
  'tempéré': [
    { form: 'cerf', icon: '🦌', role: 'nourriture', domesticable: true, tech: 'agriculture' },
    { form: 'chouette', icon: '🦉', role: 'merveille', domesticable: false },
  ],
  'tempéré humide': [
    { form: 'loutre', icon: '🦦', role: 'commerce', domesticable: true, tech: 'agriculture' },
    { form: 'grenouille', icon: '🐸', role: 'remede', domesticable: false },
  ],
  tropical: [
    { form: 'perroquet', icon: '🦜', role: 'commerce', domesticable: true, tech: 'monnaie' },
    { form: 'singe', icon: '🐒', role: 'merveille', domesticable: false },
  ],
  désertique: [
    { form: 'chameau', icon: '🐫', role: 'transport', domesticable: true, tech: 'agriculture' },
    { form: 'scorpion', icon: '🦂', role: 'danger', domesticable: false },
  ],
  boréal: [
    { form: 'renne', icon: '🦌', role: 'transport', domesticable: true, tech: 'agriculture' },
    { form: 'loup', icon: '🐺', role: 'danger', domesticable: true, tech: 'ecriture' },
  ],
  polaire: [
    { form: 'phoque', icon: '🦭', role: 'nourriture', domesticable: false },
    { form: 'ours blanc', icon: '🐻‍❄️', role: 'danger', domesticable: false },
  ],
};

const RARE_SPECIES = {
  volcanique: { form: 'salamandre', icon: '🦎', role: 'remede', domesticable: true, tech: 'medecine' },
  archipel: { form: 'tortue', icon: '🐢', role: 'commerce', domesticable: true, tech: 'navigation' },
  oasis: { form: 'gazelle', icon: '🦌', role: 'nourriture', domesticable: true, tech: 'agriculture' },
  toundraMinerale: { form: 'bœuf musqué', icon: '🐂', role: 'transport', domesticable: true, tech: 'agriculture' },
  jungle: { form: 'papillon', icon: '🦋', role: 'remede', domesticable: false },
  anneau: { form: 'dauphin', icon: '🐬', role: 'commerce', domesticable: false },
  brume: { form: 'corbeau', icon: '🐦‍⬛', role: 'merveille', domesticable: true, tech: 'ecriture' },
  canyon: { form: 'condor', icon: '🦅', role: 'merveille', domesticable: false },
  foretGeante: { form: 'élan', icon: '🫎', role: 'transport', domesticable: true, tech: 'ingenierie' },
  steppeVents: { form: 'cheval', icon: '🐎', role: 'transport', domesticable: true, tech: 'agriculture' },
};

const EPITHETS = ['des brumes', 'à crinière d’argent', 'des hautes herbes', 'au pas de velours',
  'des rives claires', 'à robe de cendre', 'des vents contraires', 'aux yeux d’ambre',
  'des marées lentes', 'à cornes de lune', 'des forêts profondes', 'au chant grave',
  'des pierres chaudes', 'à queue de comète', 'des nuits longues', 'aux sabots de silex'];
const PLACE_WORDS = ['Aube', 'Brume', 'Cendre', 'Écume', 'Forêt', 'Granit', 'Lune', 'Marée',
  'Ombre', 'Rosée', 'Sable', 'Source', 'Vent', 'Verger', 'Vigie', 'Zéphyr'];

// Deux espèces par continent (une par îlot) : une signature du biome,
// plus l'espèce de la terre rare quand le continent en porte une. La
// capitale a aussi sa faune : le joueur peut protéger/domestiquer dès
// le départ, sans attendre un autre continent.
export function generateSpecies(seed, planet) {
  const rng = makeRng(hashSeed(seed) ^ 0xFA0E5);
  const out = [];
  const usedNames = new Set();
  const usedEpithets = new Set();
  for (const cont of planet.continents) {
    const pool = BIOME_SPECIES[cont.biome] || BIOME_SPECIES['tempéré'];
    const picks = [];
    const first = pool[Math.floor(rng() * pool.length)];
    picks.push(first);
    if (cont.rareBiome && RARE_SPECIES[cont.rareBiome]) picks.push(RARE_SPECIES[cont.rareBiome]);
    else if (!cont.isle) picks.push(pool.find(p => p !== first) || pool[0]);
    picks.forEach((arch, i) => {
      const word = PLACE_WORDS[Math.floor(rng() * PLACE_WORDS.length)];
      let epithet = EPITHETS[Math.floor(rng() * EPITHETS.length)];
      let name = `${arch.form[0].toUpperCase()}${arch.form.slice(1)} ${epithet}`;
      for (let guard = 0; (usedNames.has(name) || usedEpithets.has(epithet)) && guard < 40; guard++) {
        epithet = EPITHETS[Math.floor(rng() * EPITHETS.length)];
        name = `${arch.form[0].toUpperCase()}${arch.form.slice(1)} ${epithet}`;
      }
      usedNames.add(name); usedEpithets.add(epithet);
      // Habitat déterministe sur terre ferme près du centre du continent.
      let lat = cont.lat, lon = cont.lon;
      for (let guard = 0; guard < 80; guard++) {
        const ang = rng() * Math.PI * 2;
        const off = cont.r * (0.18 + rng() * 0.5);
        const la = clamp(cont.lat + Math.sin(ang) * off, -1.25, 1.25);
        const lo = wrapLon(cont.lon + Math.cos(ang) * off / Math.max(0.4, Math.cos(cont.lat)));
        const t = terrainAtLatLon(planet, la, lo);
        if (t.type !== 'eau' && t.type !== 'glace') { lat = la; lon = lo; break; }
      }
      const capacity = Math.round((cont.isle ? 260 : 900) * (0.65 + rng() * 0.9));
      out.push({
        id: `espece-${cont.id}-${i}`,
        name, shortName: `${arch.form} de ${word}`,
        form: arch.form, icon: arch.icon, role: arch.role,
        continentId: cont.id, continentName: cont.name || null,
        biome: cont.biome, rareBiome: cont.rareBiome || null,
        lat, lon, capacity,
        pop: Math.round(capacity * (0.55 + rng() * 0.35)),
        domesticable: !!arch.domesticable, tech: arch.tech || null,
        policy: 'libre', // libre | protegee | domestiquee | chasse
        discovered: !!cont.capital,
      });
    });
  }
  return out;
}

// ------------------------------------------------------- catastrophes
// Chaque catastrophe est une chaîne causale explicite : signes avant-
// coureurs (warning, décision possible) → impact → conséquences en
// cascade → reconstruction. `days` = durée de l'étape, `food` = facteur
// de récolte régional pendant l'étape, `damage` = fraction bornée des
// stocks/infrastructures touchée à l'entrée de l'étape.
export const DISASTERS = {
  eruption: { name: 'Éruption', icon: '🌋', terrain: 'volcanique',
    chain: [
      { id: 'signes', name: 'Signes avant-coureurs', days: 45, warning: 2, food: 1 },
      { id: 'eruption', name: 'Éruption', days: 30, warning: 3, food: 0.55, damage: 0.10 },
      { id: 'hiver', name: 'Hiver volcanique', days: 240, warning: 2, food: 0.62 },
      { id: 'recoltes', name: 'Récoltes maigres', days: 180, warning: 2, food: 0.78 },
      { id: 'migration', name: 'Migrations et agitation', days: 120, warning: 1, food: 0.92 },
      { id: 'reconstruction', name: 'Reconstruction', days: 180, warning: 0, food: 1.05 },
    ] },
  seisme: { name: 'Séisme', icon: '🫨', terrain: 'montagne',
    chain: [
      { id: 'signes', name: 'Secousses annonciatrices', days: 25, warning: 2, food: 1 },
      { id: 'secousse', name: 'Grande secousse', days: 20, warning: 3, food: 0.8, damage: 0.12 },
      { id: 'routes', name: 'Routes et lignes coupées', days: 120, warning: 2, food: 0.9 },
      { id: 'reconstruction', name: 'Reconstruction', days: 210, warning: 0, food: 1.02 },
    ] },
  secheresse: { name: 'Sécheresse', icon: '☀️', terrain: 'desert',
    chain: [
      { id: 'signes', name: 'Pluies en retard', days: 60, warning: 1, food: 0.92 },
      { id: 'secheresse', name: 'Sécheresse', days: 210, warning: 2, food: 0.5, damage: 0.05 },
      { id: 'recoltes', name: 'Récoltes perdues', days: 150, warning: 2, food: 0.72 },
      { id: 'migration', name: 'Départs vers les rivières', days: 120, warning: 1, food: 0.9 },
      { id: 'reconstruction', name: 'Retour des pluies', days: 150, warning: 0, food: 1.08 },
    ] },
  inondation: { name: 'Inondation', icon: '🌊', terrain: 'cote',
    chain: [
      { id: 'signes', name: 'Rivières gonflées', days: 30, warning: 2, food: 1 },
      { id: 'crue', name: 'Crue', days: 35, warning: 3, food: 0.65, damage: 0.09 },
      { id: 'recoltes', name: 'Champs noyés', days: 150, warning: 2, food: 0.8 },
      { id: 'reconstruction', name: 'Digues et reconstruction', days: 180, warning: 0, food: 1.04 },
    ] },
  incendie: { name: 'Incendie de forêt', icon: '🔥', terrain: 'foret',
    chain: [
      { id: 'signes', name: 'Forêt sèche, vents chauds', days: 35, warning: 1, food: 1 },
      { id: 'feu', name: 'Grand feu', days: 28, warning: 3, food: 0.78, damage: 0.08 },
      { id: 'cendres', name: 'Terres de cendre', days: 150, warning: 1, food: 0.86 },
      { id: 'reconstruction', name: 'Repousse et replantation', days: 240, warning: 0, food: 1.06 },
    ] },
  tempete: { name: 'Tempête', icon: '🌀', terrain: 'archipel',
    chain: [
      { id: 'signes', name: 'Mer qui se lève', days: 22, warning: 2, food: 1 },
      { id: 'tempete', name: 'Tempête', days: 18, warning: 3, food: 0.82, damage: 0.09 },
      { id: 'ports', name: 'Ports et lignes endommagés', days: 110, warning: 2, food: 0.92 },
      { id: 'reconstruction', name: 'Reconstruction des quais', days: 170, warning: 0, food: 1.03 },
    ] },
};

// Quels désastres un lieu peut-il connaître ? Géographie réelle : terre
// rare, terrain au sol, latitude et saison décident, pas un tirage aveugle.
export function disasterCandidates(place, planet, season) {
  const out = [];
  const t = terrainAtLatLon(planet, place.lat, place.lon);
  const rare = place.rareBiome || t.rareBiome;
  if (rare === 'volcanique') out.push(['eruption', 3]);
  if (['montagne', 'roche', 'canyon', 'filon'].includes(t.type) || rare === 'canyon') out.push(['seisme', 1.4]);
  if (t.type === 'desert' || t.type === 'oasis' || t.type === 'steppe' || rare === 'oasis' || rare === 'steppeVents')
    out.push(['secheresse', season === 'Été' ? 2.2 : 1]);
  if (['plage', 'atoll', 'lagune'].includes(t.type) || rare === 'archipel' || rare === 'anneau')
    out.push(['inondation', 1.5], ['tempete', 1.7]);
  if (['foret', 'jungle', 'foret-geante'].includes(t.type) || rare === 'foretGeante' || rare === 'jungle')
    out.push(['incendie', season === 'Été' ? 1.9 : 0.8]);
  if (!out.length) out.push(['secheresse', 0.45], ['inondation', 0.4]);
  return out;
}

// ------------------------------------------------------------ maladies
const DISEASE_ROOTS = ['fièvre', 'toux', 'mal', 'sueur', 'frisson', 'voile', 'cendre', 'brume'];
const DISEASE_QUALITIES = ['des ports', 'des marais', 'du vent sec', 'des greniers', 'des caravanes',
  'des eaux basses', 'du premier froid', 'des marchés', 'des rives', 'des nuits chaudes'];
export function diseaseName(seed, placeName, serial) {
  const rng = makeRng(hashSeed(`${seed}:${placeName}:${serial}`) ^ 0xD15EA5E);
  const root = DISEASE_ROOTS[Math.floor(rng() * DISEASE_ROOTS.length)];
  const quality = DISEASE_QUALITIES[Math.floor(rng() * DISEASE_QUALITIES.length)];
  return `la ${root} ${quality}`;
}
