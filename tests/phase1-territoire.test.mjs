// Phase 1 Territoire : colonies constructibles, infrastructures,
// transports réels, frontières, migration et performance.
import assert from 'node:assert/strict';
import { Sim, INFRASTRUCTURES } from '../src/sim.js';

let checks = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); checks++; };

function richSim(seed = 'Kali-42') {
  const sim = new Sim(seed);
  sim.tierIdx = 4;
  for (const tech of ['agriculture', 'poterie', 'ecriture', 'monnaie', 'maconnerie',
    'medecine', 'education', 'ingenierie', 'navigation', 'imprimerie', 'vapeur', 'electricite'])
    sim.techs.add(tech);
  Object.assign(sim.res, { nourriture: 30000, bois: 30000, pierre: 30000,
    pieces: 30000, savoir: 5000, foi: 1000 });
  return sim;
}
function refill(sim) {
  Object.assign(sim.res, { nourriture: 9000, bois: 9000, pierre: 9000,
    pieces: 30000, savoir: 5000, foi: 1000 });
}
function foundOverseasColony(sim, name = 'Nouvelle-Aube') {
  const cont = sim.planet().continents.find(c => !c.capital && !c.isle);
  let site = null;
  for (let dlat = -0.55; dlat <= 0.55 && !site; dlat += 0.05)
    for (let dlon = -0.55; dlon <= 0.55; dlon += 0.05) {
      const plan = sim.colonyPlan(cont.lat + dlat, cont.lon + dlon);
      if (plan.ok) { site = { lat: cont.lat + dlat, lon: cont.lon + dlon, plan }; break; }
    }
  assert.ok(site, 'site de colonie trouvé');
  const launched = sim.launchExpedition(site.lat, site.lon, name);
  assert.ok(launched.ok, 'expédition lancée');
  for (let i = 0; i < site.plan.days + 2; i++) sim.tick();
  const st = sim.settlements.find(x => x.name === name);
  assert.ok(st, 'colonie fondée après traversée');
  return { st, site, cont };
}

// 6. Construction directe dans une colonie outre-mer.
{
  const sim = richSim();
  const { st } = foundOverseasColony(sim);
  ok(st.id && Array.isArray(st.buildings) && st.buildings.length >= 4,
    'colonie avec identité et noyau bâti');
  const before = st.buildings.length;
  ok(sim.buildAt(st.id, 'marche'), 'construction automatique dans la colonie');
  ok(st.buildings.length === before + 1, 'bâtiment ajouté localement');
  const spot = sim.findSettlementSpot(st, 'ecole');
  ok(spot && sim.settlementPlacementCheck(st, 'ecole', spot.x, spot.y).ok,
    'emplacement manuel valide dans la colonie');
  ok(sim.buildAt(st.id, 'ecole', spot.x, spot.y), 'construction manuelle dans la colonie');
  ok(!sim.settlementPlacementCheck(st, 'ecole', spot.x, spot.y).ok,
    'superposition refusée dans la colonie');
  const water = sim.settlementPlacementCheck(st, 'maison', 0.03, 0.03);
  ok(typeof water.reason === 'string' && water.reason.length > 0,
    'refus de placement expliqué en français');
  const stats = sim.settlementStats(st);
  ok(stats.buildings === st.buildings.length && stats.housing > 0,
    'statistiques locales recalculées');
  const capBefore = sim.settlementCap(st);
  for (let i = 0; i < 260; i++) sim.tick();
  ok(st.buildings.filter(b => !b.auto).every(b => b.construction <= 0), 'chantiers du joueur terminés dans le temps');
  ok(sim.settlementCap(st) >= capBefore, 'capacité de colonie portée par ses bâtiments');
  ok(sim.buildAutoAt(st.id, 'hutte', 5) === 5, 'quantité ×5 en projet dans la colonie');
  ok(sim.projects.some(p => p.placeId === st.id && p.remaining === 5),
    'projet de colonie en file visible');
}

// 8. Infrastructures : refus honnêtes, coûts, chantier, effets.
{
  const sim = richSim();
  const { st } = foundOverseasColony(sim);
  refill(sim);
  const roadSea = sim.infrastructurePlan('route', 'capital', st.id);
  ok(!roadSea.ok && roadSea.reasons.some(r => r.includes('eau')),
    'route transocéanique refusée avec raison');
  const maritime = sim.buildInfrastructure('routeMaritime', 'capital', st.id);
  ok(maritime.ok, 'route maritime vers la colonie acceptée');
  ok(maritime.plan.km > 1000 && maritime.plan.days > 20 && maritime.plan.cost.pieces > 0,
    'distance, durée et coût chiffrés');
  ok(!sim.buildInfrastructure('routeMaritime', 'capital', st.id).ok,
    'ligne en double refusée');
  const neighbor = sim.neighbors.find(n => !n.overseas);
  const road = sim.buildInfrastructure('route', 'capital', neighbor.id);
  ok(road.ok, 'route terrestre vers un voisin acceptée');
  const aqueduct = sim.buildInfrastructure('aqueducLigne', 'capital', neighbor.id);
  ok(aqueduct.ok, 'aqueduc régional accepté');
  const power = sim.buildInfrastructure('ligneElectrique', 'capital', st.id);
  ok(power.ok, 'ligne électrique intercontinentale acceptée à son ère');
  for (let i = 0; i < 900; i++) sim.tick();
  ok(sim.infrastructures.every(i => i.construction <= 0 && i.progress === 1),
    'infrastructures achevées après chantier');
  const fxCapital = sim.infrastructureEffects('capital');
  const fxColony = sim.infrastructureEffects(st.id);
  ok(fxCapital.water >= 1 && fxCapital.energy >= 1 && fxCapital.trade > 1,
    'effets eau/énergie/commerce à la capitale');
  ok(fxColony.lines >= 2 && fxColony.speed > 5, 'colonie réellement reliée');
  ok(Object.keys(INFRASTRUCTURES).length >= 6, 'six familles de lignes');
}

// 9. Transports réels : stock prélevé, délai, livraison, perte bornée.
{
  const sim = richSim();
  const { st } = foundOverseasColony(sim);
  refill(sim);
  sim.buildInfrastructure('routeMaritime', 'capital', st.id);
  st.stock.bois = 700;
  const plan = sim.transportPlan(st.id, 'capital', 'bois', 320);
  ok(plan.ok && plan.mode === 'navire' && plan.days > 10, 'plan de transport maritime chiffré');
  ok(plan.risk <= 0.12, 'risque annoncé borné');
  const stockBefore = st.stock.bois;
  const sent = sim.launchTransport(st.id, 'capital', 'bois', 320);
  ok(sent.ok && st.stock.bois === stockBefore - 320, 'cargaison prélevée au départ');
  ok(sent.transport.status === 'en-route', 'convoi en route, pas téléporté');
  const pos0 = sim.transportPosition(sent.transport);
  for (let i = 0; i < Math.floor(plan.days / 2); i++) sim.tick();
  const pos1 = sim.transportPosition(sent.transport);
  ok(pos1.progress > pos0.progress && pos1.progress < 1, 'position du convoi progresse');
  for (let i = 0; i < plan.days + 3; i++) sim.tick();
  ok(sent.transport.status === 'livré', 'convoi livré après le délai');
  ok(sent.transport.delivered + sent.transport.lost === 320, 'cargaison comptabilisée');
  ok(sent.transport.lost <= Math.ceil(320 * 0.12), 'perte maximale bornée à 12 %');
  const tooMuch = sim.transportPlan(st.id, 'capital', 'bois', 99999);
  ok(!tooMuch.ok && tooMuch.reasons.length >= 1, 'capacité/stock refusés honnêtement');
  // Export automatique du surplus local.
  st.stock.pierre = 900; st.autoExport = true; st.lastExportDay = -9999;
  const transportsBefore = sim.transports.length;
  for (let i = 0; i < 31; i++) sim.tick();
  ok(sim.transports.length > transportsBefore, 'surplus de colonie exporté en convoi visible');
}

// 16. Frontières : joueur, rivaux, croissance, zones disputées.
{
  const sim = richSim();
  const { st } = foundOverseasColony(sim);
  const claims = sim.territoryClaims();
  ok(claims.some(c => c.id === 'capital' && c.owner === 'joueur'), 'revendication capitale');
  ok(claims.some(c => c.id === st.id && c.owner === 'joueur'), 'revendication colonie');
  ok(claims.some(c => c.owner === 'rival'), 'revendications rivales');
  const radiusBefore = claims.find(c => c.id === st.id).radius;
  st.pop *= 8;
  for (let i = 0; i < 6; i++) sim.buildAt(st.id, 'maison');
  sim._claimsCache = null;
  const radiusAfter = sim.territoryClaims().find(c => c.id === st.id).radius;
  ok(radiusAfter > radiusBefore, 'frontière grandit avec population et bâtiments');
  // Zone disputée synthétique : voisin collé à la capitale.
  const n = sim.neighbors.find(x => !x.overseas);
  n.lat = 0.48; n.lon = -0.54; n.pop = 900; n.relation = -70;
  sim._claimsCache = null;
  const disputed = sim.territoryClaims().filter(c => c.disputed);
  ok(disputed.length >= 2, 'chevauchement joueur/rival marqué disputé');
}

// Migration sans perte + performance bornée.
{
  const sim = richSim();
  const { st } = foundOverseasColony(sim);
  refill(sim);
  sim.buildAt(st.id, 'atelier');
  sim.buildInfrastructure('routeMaritime', 'capital', st.id);
  st.stock.bois = 500;
  sim.launchTransport(st.id, 'capital', 'bois', 200);
  const json = sim.serialize();
  const restored = Sim.deserialize(json);
  ok(restored.settlements.length === sim.settlements.length, 'colonies migrées');
  ok(restored.settlements[0].buildings.length === st.buildings.length,
    'bâtiments de colonie migrés');
  ok(restored.infrastructures.length === 1 && restored.transports.length >= 1,
    'lignes et convois migrés');
  // Ancienne sauvegarde sans champs Phase 1.
  const old = JSON.parse(json);
  delete old.infrastructures; delete old.transports; delete old.nextPlaceSeq;
  for (const s of old.settlements) { delete s.id; delete s.buildings; delete s.stock; delete s.autoExport; }
  const migrated = Sim.deserialize(JSON.stringify(old));
  ok(migrated.settlements[0].id && migrated.settlements[0].buildings.length >= 3,
    'ancienne colonie complétée sans perte');
  ok(Array.isArray(migrated.infrastructures) && Array.isArray(migrated.transports),
    'anciens champs territoire initialisés');
  const t0 = performance.now();
  for (let i = 0; i < 720; i++) restored.tick();
  const ms = performance.now() - t0;
  ok(ms < 5000, `720 jours avec territoire en ${Math.round(ms)} ms`);
  console.log(`Phase 1 territoire : ${checks} vérifications, 720 jours en ${Math.round(ms)} ms`);
}
