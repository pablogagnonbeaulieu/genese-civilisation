// Graines de planète, biomes rares, rivaux lents au départ (2026-12-31).
import assert from 'node:assert/strict';
import { planetFor, planetSummary, normalizeSeedInput, terrainAtLatLon, RARE_BIOMES, generateWorldCities } from '../src/world.js';
import { Sim, rivalPace, DIFFICULTIES } from '../src/sim.js';

let checks = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); checks++; };

// --- graine : normalisation et déterminisme ---
ok(normalizeSeedInput('  Kali-42  ') === 'Kali-42', 'graine texte nettoyée');
ok(normalizeSeedInput('') === null && normalizeSeedInput('   ') === null, 'graine vide = aléatoire');
ok(normalizeSeedInput(null) === null && normalizeSeedInput(undefined) === null, 'graine absente gérée');
ok(normalizeSeedInput('a'.repeat(80)).length === 48, 'graine bornée à 48 caractères');
const p1 = planetFor('Kali-42'), p2 = planetFor('Kali-42');
ok(JSON.stringify(p1.continents) === JSON.stringify(p2.continents), 'même graine = mêmes continents et biomes');
const cities1 = generateWorldCities('Kali-42', p1), cities2 = generateWorldCities('Kali-42', p2);
ok(JSON.stringify(cities1) === JSON.stringify(cities2), 'même graine = mêmes villes lointaines');
ok(JSON.stringify(planetFor('Kali-43').continents) !== JSON.stringify(p1.continents), 'graine différente = planète différente');
const s1 = new Sim('Kali-42'), s2 = new Sim('Kali-42');
ok(s1.worldSeed === 'Kali-42' && s2.worldSeed === 'Kali-42', 'graine texte sauvée dans la partie');
ok(s1.neighbors.map(n => n.name + n.pop).join() === s2.neighbors.map(n => n.name + n.pop).join(),
  'même graine = mêmes voisins au départ');
ok(planetSummary('Kali-42').seed === 'Kali-42', 'résumé de planète par graine');

// --- biomes rares : fréquences mesurées sur 600 graines ---
const counts = {}; let continents = 0, rareContinents = 0, planetsWithRare = 0;
const N = 600;
for (let i = 0; i < N; i++) {
  const planet = planetFor('graine-' + i);
  ok(!planet.continents[0].rareBiome, 'capitale toujours en biome accueillant');
  let has = false;
  for (const cont of planet.continents.slice(1)) {
    continents++;
    if (cont.rareBiome) { rareContinents++; has = true; counts[cont.rareBiome] = (counts[cont.rareBiome] || 0) + 1; }
  }
  if (has) planetsWithRare++;
}
const rarePct = rareContinents / continents;
ok(rarePct > 0.20 && rarePct < 0.28, `~24 % des continents non-capitale sont rares (${(rarePct * 100).toFixed(1)} %)`);
ok(planetsWithRare / N > 0.85, `la plupart des planètes ont au moins une terre rare (${planetsWithRare}/${N})`);
ok(rareContinents / N > 1.8 && rareContinents / N < 2.8, `~2,3 terres rares par planète (${(rareContinents / N).toFixed(2)})`);
for (const id of Object.keys(RARE_BIOMES)) {
  const pct = (counts[id] || 0) / continents;
  ok(pct > 0.008 && pct < 0.05, `${id} présent mais rare (${(pct * 100).toFixed(2)} % des continents)`);
}
// terrain spécial visible au sol d'un continent rare
let specialSeen = false;
for (let i = 0; i < 40 && !specialSeen; i++) {
  const planet = planetFor('sol-' + i);
  const cont = planet.continents.find(c => c.rareBiome);
  if (!cont) continue;
  for (let dlat = -0.5; dlat <= 0.5 && !specialSeen; dlat += 0.05)
    for (let dlon = -0.5; dlon <= 0.5; dlon += 0.05) {
      const t = terrainAtLatLon(planet, cont.lat + dlat, cont.lon + dlon);
      if (t.type === RARE_BIOMES[cont.rareBiome].terrain) { specialSeen = true; break; }
    }
}
ok(specialSeen, 'terrain spécial du biome rare présent au sol');

// --- découverte récompensée, une seule fois ---
{
  const sim = new Sim('Kali-42');
  const cont = sim.planet().continents.find(c => c.rareBiome);
  ok(!!cont, 'Kali-42 a une terre rare à découvrir');
  const favorBefore = sim.favor;
  const found = sim.discoverContinent(cont.id);
  ok(found && sim.discoveredContinents.includes(cont.id), 'découverte enregistrée');
  ok(sim.favor >= favorBefore, 'découverte récompensée en faveur');
  ok(sim.discoverContinent(cont.id) === null, 'pas de double découverte');
  const restored = Sim.deserialize(sim.serialize());
  ok(restored.discoveredContinents.includes(cont.id), 'découverte sauvée et restaurée');
  ok(restored.worldSeed === 'Kali-42', 'graine texte restaurée');
}

// --- effets de biome sur une colonie du joueur ---
{
  const mk = rareBiome => {
    const sim = new Sim(42);
    sim.day = 360 * 20;
    sim.settlements = [{ type: 'colonie', name: 'Test', pop: 300, level: 1, foundedDay: 0,
      continentId: 1, continentName: 'Loin', rareBiome, lat: 0, lon: 1 }];
    sim.res = { nourriture: 0, bois: 0, pierre: 0, pieces: 0, savoir: 0 };
    sim.settlementTick();
    // Phase 1 : la production vit d'abord dans le stock local, puis
    // voyage par convoi ; seules les taxes remontent directement.
    return { ...sim.settlements[0].stock, pieces: sim.settlements[0].stock.pieces + sim.res.pieces };
  };
  const neutral = mk(null), archipel = mk('archipel'), jungle = mk('jungle');
  ok(archipel.pieces > neutral.pieces, 'archipel : commerce et pièces supérieurs');
  ok(jungle.bois > neutral.bois && jungle.savoir > neutral.savoir, 'jungle : bois et savoir supérieurs');
}

// --- rivaux lents au départ, rattrapage, difficultés différenciées ---
ok(rivalPace(1, 'equilibre') < 0.3, 'rivaux très lents en début de partie');
ok(rivalPace(15, 'equilibre') > rivalPace(5, 'equilibre'), 'rattrapage entre 5 et 15 ans');
ok(rivalPace(50, 'equilibre') >= 1, 'rythme plein vers 50 ans');
ok(rivalPace(90, 'equilibre') > 1.2, 'pression de fin de partie');
ok(rivalPace(10, 'paisible') < rivalPace(10, 'equilibre')
  && rivalPace(10, 'equilibre') < rivalPace(10, 'impitoyable'), 'difficultés différenciées');
ok(DIFFICULTIES.paisible.rival < 1 && DIFFICULTIES.impitoyable.rival > 1, 'multiplicateurs rivaux par difficulté');
{
  const sim = new Sim(42);
  ok(sim.neighbors.filter(n => !n.overseas).every(n => n.pop <= 48), 'voisins proches petits au départ');
  ok(sim.neighbors.filter(n => n.overseas).every(n => n.pop <= 1600), 'villes distantes bornées au départ');
  ok(sim.neighbors.every(n => n.techEra === 0), 'ère technique rivale initialisée');
  const before = sim.neighbors.map(n => n.pop);
  sim.day = 360; sim.neighborTick();
  const growth = sim.neighbors.map((n, i) => n.pop / Math.max(1, before[i]));
  ok(Math.max(...growth) < 1.03, `croissance rivale freinée tôt (max ${(Math.max(...growth) * 100 - 100).toFixed(2)} %/saison)`);
}

// --- migration : ancienne sauvegarde sans les nouveaux champs ---
{
  const sim = new Sim(42);
  sim.day = 360 * 12; const popBefore = sim.pop;
  const data = JSON.parse(sim.serialize());
  delete data.discoveredContinents;
  for (const n of data.neighbors) { delete n.techEra; delete n.techProgress; delete n.rareBiome; }
  const restored = Sim.deserialize(JSON.stringify(data));
  ok(restored.pop === popBefore && restored.day === 360 * 12, 'migration sans perte population/jour');
  ok(Array.isArray(restored.discoveredContinents), 'discoveredContinents migré');
  ok(restored.neighbors.every(n => Number.isFinite(n.techEra)), 'techEra migré sur les voisins');
}

console.log(`graines-biomes-rivaux: ${checks} vérifications OK`);
console.log(`fréquences: ${(rarePct * 100).toFixed(1)} % des continents rares, ${(rareContinents / N).toFixed(2)}/planète, ${planetsWithRare}/${N} planètes avec terre rare`);
