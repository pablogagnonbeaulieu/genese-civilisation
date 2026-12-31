// Planète entière jouable (retour Pablo 2026-12-31) : modèle lat/lon
// unique, continents habités, zoom focal non-capitale, colonisation
// conditionnée, migration sans perte, performance de génération.
import { Sim } from '../src/sim.js';
import {
  planetFor, generateWorldCities, localToLatLon, latLonToLocal,
  worldToLatLon, latLonToWorld, terrainAtLatLon, regionTerrainAt,
  angularDistance, CAPITAL_CENTER,
} from '../src/world.js';
import { projectLatLon, inverseProject } from '../src/planet.js';

let fails = 0;
const check = (name, cond, extra = '') => {
  console.log((cond ? '✓ ' : '✗ ÉCHEC ') + name + (extra ? ' — ' + extra : ''));
  if (!cond) fails++;
};

// --- génération déterministe, continents et villes ---
for (const seed of [42, 2026, 7]) {
  const a = planetFor(seed), b = planetFor(seed);
  check(`graine ${seed} : planète déterministe`,
    JSON.stringify(a.continents) === JSON.stringify(b.continents));
  const majors = a.continents.filter(c => c.r >= 0.3);
  check(`graine ${seed} : ≥ 4 continents majeurs`, majors.length >= 4, majors.length + ' continents');
  const cities = generateWorldCities(seed, a);
  const continentsHabites = new Set(cities.map(c => c.continentId));
  check(`graine ${seed} : villes sur ≥ 3 continents`, continentsHabites.size >= 3,
    cities.length + ' villes, ' + continentsHabites.size + ' continents');
  check(`graine ${seed} : villes sur terre ferme`,
    cities.every(c => !['eau', 'glace', 'montagne'].includes(terrainAtLatLon(a, c.lat, c.lon).type)));
  check(`graine ${seed} : noms de villes uniques`,
    new Set(cities.map(c => c.name)).size === cities.length);
}

// --- coordonnées aller-retour sphère ↔ région ---
{
  let maxErr = 0;
  for (const center of [CAPITAL_CENTER, { lat: -0.7, lon: 2.26 }, { lat: 0.9, lon: -2.8 }]) {
    for (const [x, y] of [[1, 1], [0.2, 1.8], [1.9, 0.1], [2.6, 2.6], [-0.5, 0.5]]) {
      const ll = localToLatLon(center, x, y);
      const back = latLonToLocal(center, ll.lat, ll.lon);
      maxErr = Math.max(maxErr, Math.abs(back.x - x), Math.abs(back.y - y));
    }
  }
  check('aller-retour région ↔ lat/lon < 1e-9', maxErr < 1e-9, 'erreur max ' + maxErr);
  const cap = worldToLatLon(1, 1);
  check('capitale lat 0.42 lon -0.6', cap.lat === 0.42 && cap.lon === -0.6);
  const w = latLonToWorld(cap.lat, cap.lon);
  check('aller-retour capitale exacte', w.x === 1 && w.y === 1);
}

// --- zoom focal : le point visé sur la sphère n'est pas la capitale ---
{
  const sim = new Sim(42);
  const distant = sim.neighbors.find(n => n.overseas);
  check('voisins outre-mer dès la fondation', !!distant,
    sim.neighbors.filter(n => n.overseas).length + ' villes distantes');
  // Sphère centrée sur la ville distante, zoom au centre de l'écran.
  const rot = -distant.lon, tilt = Math.max(-1.15, Math.min(1.15, distant.lat));
  const focal = inverseProject(0, 0, rot, tilt);
  check('zoom focal centre = ville distante, pas la capitale',
    angularDistance(focal, distant) < 0.05
    && angularDistance(focal, CAPITAL_CENTER) > 0.8,
    distant.name + ' à ' + distant.distanceKm + ' km');
  // Zoom focal décalé : le point sous le doigt est celui qu'on atteint.
  const q = projectLatLon(distant.lat, distant.lon, 0.6, 0.38);
  if (q.z > 0.1) {
    const back = inverseProject(q.x, q.y, 0.6, 0.38);
    check('point visé retrouvé par inverseProject',
      angularDistance(back, distant) < 1e-6);
  }
  // Terrain continu au-delà des bords de la région capitale.
  const types = new Set();
  for (let x = -1.5; x <= 3.5; x += 0.25)
    for (let y = -1.5; y <= 3.5; y += 0.25)
      types.add(regionTerrainAt(sim.planet(), CAPITAL_CENTER, x, y).type);
  check('terrain continu hors carte locale (aucun hors-carte)',
    !types.has('hors-carte') && types.size >= 3, [...types].join(','));
}

// --- colonisation : conditions honnêtes, traversée, fondation ---
{
  const sim = new Sim(42);
  const cont = sim.planet().continents[1];
  let site = null;
  outer: for (let dlat = -0.5; dlat <= 0.5; dlat += 0.05)
    for (let dlon = -0.5; dlon <= 0.5; dlon += 0.05) {
      const plan = sim.colonyPlan(cont.lat + dlat, cont.lon + dlon);
      if (!plan.reasons.some(r => /mer|Banquise|montagne|Trop près/i.test(r))) {
        site = { lat: cont.lat + dlat, lon: cont.lon + dlon }; break outer;
      }
    }
  check('site de colonie trouvé sur un autre continent', !!site);
  let plan = sim.colonyPlan(site.lat, site.lon);
  check('colonie bloquée sans échelle Ville ni navigation',
    !plan.ok && plan.reasons.some(r => r.includes('Ville'))
    && plan.reasons.some(r => r.includes('Navigation')),
    plan.reasons.join(' '));
  check('lancement refusé sans conditions', sim.launchExpedition(site.lat, site.lon).ok === false);
  sim.tierIdx = 3; sim.techs.add('navigation');
  sim.res = { nourriture: 99999, bois: 99999, pierre: 99999, pieces: 99999, savoir: 0, foi: 0 };
  plan = sim.colonyPlan(site.lat, site.lon);
  check('colonie possible avec Ville + navigation + ressources', plan.ok,
    plan.km + ' km, ' + plan.days + ' jours');
  const before = { ...sim.res };
  const res = sim.launchExpedition(site.lat, site.lon);
  check('expédition lancée, coût prélevé, pas de téléport',
    res.ok && sim.expeditions.length === 1 && sim.settlements.length === 0
    && sim.res.pieces < before.pieces);
  for (let i = 0; i < plan.days + 2; i++) sim.tick();
  const colony = sim.settlements.find(s => s.type === 'colonie');
  check('colonie fondée après la traversée, géoréférencée',
    !!colony && colony.overseas && colony.lat === site.lat && colony.pop >= 36,
    colony && colony.name + ' sur ' + colony.continentName);
  check('colonie compte dans la population du pays',
    sim.countryPop() >= sim.pop + 36);
  // Guerre outre-mer sans navigation : bloquée avec raison.
  const sim2 = new Sim(42);
  sim2.tierIdx = 3;
  const idx = sim2.neighbors.findIndex(n => n.overseas);
  check('guerre outre-mer bloquée sans navigation',
    /Navigation/.test(sim2.warBlockReason(idx) || ''));
}

// --- migration sans perte : ancienne sauvegarde sans lat/lon ---
{
  const sim = new Sim(2026);
  for (let i = 0; i < 400; i++) sim.tick();
  const data = JSON.parse(sim.serialize());
  // Simuler une sauvegarde d'avant la planète jouable.
  data.neighbors = data.neighbors.filter(n => !n.overseas)
    .map(({ lat, lon, continentId, overseas, distanceKm, homePop, continentName, biome, ...n }) => n);
  delete data.expeditions;
  const buildings = data.buildings.length, pop = data.agents.length;
  const loaded = Sim.deserialize(JSON.stringify(data));
  check('migration : bâtiments et population conservés',
    loaded.buildings.length === buildings && loaded.agents.length === pop,
    buildings + ' bâtiments, ' + pop + ' habitants');
  check('migration : voisins géoréférencés + villes mondiales ajoutées',
    loaded.neighbors.every(n => n.lat !== undefined)
    && loaded.neighbors.some(n => n.overseas),
    loaded.neighbors.length + ' voisins');
  check('migration : stocks conservés',
    Math.abs(loaded.res.nourriture - data.res.nourriture) < 0.001);
  const round = Sim.deserialize(loaded.serialize());
  check('aller-retour sauvegarde avec colonies/expéditions',
    round.neighbors.length === loaded.neighbors.length
    && Array.isArray(round.expeditions));
}

// --- performance génération ---
{
  const t0 = performance.now();
  for (const seed of [11, 222, 3333, 44444]) {
    const p = planetFor(seed);
    generateWorldCities(seed, p);
  }
  const ms = performance.now() - t0;
  check('génération 4 planètes + villes < 250 ms', ms < 250, ms.toFixed(1) + ' ms');
}

console.log(fails ? `\n${fails} échec(s).` : '\nTous les tests planète jouable passent.');
process.exit(fails ? 1 : 0);
