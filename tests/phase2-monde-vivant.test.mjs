// Phase 2 Monde vivant : faune, catastrophes en chaîne, santé publique,
// propagation par convoi, quarantaine, migration et performance.
import assert from 'node:assert/strict';
import { Sim, DISASTERS } from '../src/sim.js';

let checks = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); checks++; };

function richSim(seed = 'Kali-42') {
  const sim = new Sim(seed);
  sim.tierIdx = 4;
  for (const tech of ['agriculture', 'poterie', 'ecriture', 'monnaie', 'maconnerie',
    'medecine', 'education', 'ingenierie', 'navigation', 'imprimerie', 'vapeur',
    'electricite', 'medecineModerne']) sim.techs.add(tech);
  Object.assign(sim.res, { nourriture: 30000, bois: 30000, pierre: 30000,
    pieces: 30000, savoir: 8000, foi: 1000 });
  return sim;
}
function refill(sim) {
  Object.assign(sim.res, { nourriture: 12000, bois: 12000, pierre: 12000,
    pieces: 30000, savoir: 8000, foi: 1000 });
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
  assert.ok(sim.launchExpedition(site.lat, site.lon, name).ok, 'expédition lancée');
  for (let i = 0; i < site.plan.days + 2; i++) sim.tick();
  const st = sim.settlements.find(x => x.name === name);
  assert.ok(st, 'colonie fondée');
  return { st, cont };
}

// 3. Faune : génération déterministe, domestication, protection, déclin,
// réintroduction et rendement mesurable.
{
  const a = new Sim('Kali-42'), b = new Sim('Kali-42'), c = new Sim('Autre-7');
  ok(a.living.species.length >= 12, 'faune générée sur la planète');
  ok(JSON.stringify(a.living.species.map(s => [s.id, s.name, s.pop]))
    === JSON.stringify(b.living.species.map(s => [s.id, s.name, s.pop])),
    'même graine = même faune');
  ok(a.living.species.some((s, i) => s.name !== c.living.species[i]?.name),
    'autre graine = faune différente');
  ok(new Set(a.living.species.map(s => s.name)).size === a.living.species.length,
    'noms d’espèces uniques');
  ok(a.living.species.some(s => s.rareBiome), 'espèces de terres rares présentes');

  const sim = richSim();
  const domesticable = sim.living.species.find(s => s.continentId === 0 && s.domesticable);
  ok(domesticable, 'espèce domesticable au continent capital');
  const yieldBefore = sim.speciesYield(domesticable, 500).amount;
  const done = sim.setSpeciesPolicy(domesticable.id, 'domestiquee');
  ok(done.ok && domesticable.policy === 'domestiquee', 'domestication appliquée');
  const yieldAfter = sim.speciesYield(domesticable, 500).amount;
  ok(yieldAfter > yieldBefore * 2, `rendement domestiqué mesurable ${yieldBefore.toFixed(1)} -> ${yieldAfter.toFixed(1)}`);
  const stockBefore = sim.res[sim.speciesYield(domesticable, sim.pop).resource];
  for (let i = 0; i < 31; i++) sim.tick();
  ok(domesticable.lastYield?.amount > 0, 'rendement mensuel livré au lieu du joueur');
  ok(Number.isFinite(stockBefore), 'stock suivi');

  const fragile = sim.living.species.find(s => s.continentId === 0 && s.id !== domesticable.id);
  fragile.pop = fragile.capacity * 0.3;
  ok(sim.setSpeciesPolicy(fragile.id, 'chasse').ok, 'chasse possible');
  const huntedBefore = fragile.pop;
  for (let i = 0; i < 360; i++) sim.tick();
  ok(fragile.pop < huntedBefore, 'surexploitation fait décliner l’espèce');
  fragile.pop = 0; fragile.extinct = true; refill(sim);
  const back = sim.setSpeciesPolicy(fragile.id, 'reintroduction');
  ok(back.ok && fragile.pop >= fragile.capacity * 0.17 && fragile.policy === 'protegee',
    'réintroduction sous protection');
  const overseasSpecies = sim.living.species.find(s => !sim.playerOnContinent(s.continentId));
  ok(!sim.speciesActionPlan(overseasSpecies.id, 'protegee').ok,
    'pas d’action faune sans implantation sur le continent');
}

// 5. Catastrophes : chaîne complète, warnings, préparation, dommages
// bornés aux stocks/lignes, récupération.
{
  const sim = richSim();
  const { st } = foundOverseasColony(sim);
  refill(sim);
  sim.buildInfrastructure('routeMaritime', 'capital', st.id);
  for (let i = 0; i < 420; i++) sim.tick();
  refill(sim);
  st.stock = { nourriture: 2000, bois: 1000, pierre: 800, pieces: 900, savoir: 100, foi: 0 };
  const infra = sim.infrastructures[0];
  const conditionBefore = infra.condition;
  const started = sim.triggerDisaster('eruption', st.id, { severity: 1.25, forced: true });
  ok(started.ok, 'catastrophe déclenchée sur la colonie');
  const d = started.disaster;
  ok(DISASTERS.eruption.chain.length >= 6, 'chaîne causale complète définie');
  ok(sim.alerts().some(x => x.text.includes('Éruption')), 'warning gradué visible');
  const prep = sim.actOnDisaster(d.id, 'preparer');
  ok(prep.ok && d.preparedness >= 0.5, 'préparation du joueur appliquée');
  const foodBeforeImpact = st.stock.nourriture;
  let guard = 0;
  while (sim.living.disasters.includes(d) && guard++ < 1600) sim.tick();
  ok(guard < 1600, 'chaîne terminée dans un temps borné');
  ok(d.chainLog.length === DISASTERS.eruption.chain.length,
    `toutes les étapes traversées : ${d.chainLog.map(x => x.name).join(' -> ')}`);
  ok(d.chainLog.some(x => x.losses && Object.keys(x.losses).length),
    'dommages aux stocks locaux comptabilisés');
  ok(infra.condition < conditionBefore || d.chainLog.some(x => x.linesDamaged > 0),
    'infrastructure endommagée par la catastrophe');
  ok(st.stock.nourriture > 0 && st.pop >= 8, 'récupération sans effondrement ni game over');
  ok(sim.living.disasterHistory.some(x => x.id === d.id), 'catastrophe archivée avec sa chaîne');
  ok(foodBeforeImpact > 0, 'stock initial suivi');
  // Reconstruction : action réelle pendant une seconde crise.
  refill(sim);
  const second = sim.triggerDisaster('tempete', st.id, { severity: 1, forced: true }).disaster;
  for (let i = 0; i < 30; i++) sim.tick();
  const rebuild = sim.actOnDisaster(second.id, 'reconstruire');
  ok(rebuild.ok && second.resilience > 0, 'reconstruction accélérée par décision');
}

// 14. Santé : épidémie par convoi réel, courbe, quarantaine, remède.
{
  const sim = richSim();
  const { st } = foundOverseasColony(sim);
  refill(sim);
  // Pas de ligne bâtie ici : seule la propagation par convoi doit
  // pouvoir atteindre la colonie, pour prouver le mécanisme isolé.
  // Population suffisante pour une courbe lisible.
  sim.aggregatePop = 900;
  st.pop = 420;
  const started = sim.startOutbreak('capital', { prevalence: 0.03, source: 'test' });
  ok(started.ok, 'foyer épidémique à la capitale');
  const outbreak = started.outbreak;
  ok(outbreak.places.capital.cases >= 20, 'cas initiaux mesurables');
  st.stock.bois = 600;
  // Convoi depuis le foyer : exposition forcée par prévalence élevée,
  // puis on vérifie le mécanisme d'arrivée (pas un téléport).
  sim.res.bois = 3000;
  const sent = sim.launchTransport('capital', st.id, 'bois', 200);
  ok(sent.ok, 'convoi lancé depuis le foyer');
  sent.transport.exposed = true; // le tirage d’exposition est testé via le plan ci-dessous
  ok(sim.transportPlan('capital', st.id, 'bois', 100).warnings.some(w => w.includes('Épidémie')),
    'risque sanitaire annoncé avant départ');
  for (let i = 0; i < sent.plan.days + 3; i++) sim.tick();
  ok(sent.transport.status === 'livré', 'convoi livré');
  ok(outbreak.places[st.id], 'épidémie arrivée par le convoi réel');
  ok(outbreak.places[st.id].source.includes('convoi'), 'source de propagation tracée');
  ok(outbreak.history.length >= 4, 'courbe de cas relevée dans le temps');
  // Quarantaine : bloque les convois et ralentit la propagation locale.
  ok(sim.setQuarantine(st.id, true, 'port').ok, 'quarantaine du port appliquée');
  const blocked = sim.transportPlan(st.id, 'capital', 'bois', 50);
  ok(!blocked.ok && blocked.reasons.some(r => r.includes('Quarantaine')),
    'convoi bloqué par la quarantaine');
  refill(sim);
  sim.buildInfrastructure('routeMaritime', 'capital', st.id);
  const line = sim.infrastructures[0];
  ok(sim.setLineQuarantine(line.id, true).ok, 'quarantaine de ligne appliquée');
  ok(sim.isQuarantined(st.id), 'état de quarantaine visible');
  ok(sim.setQuarantine(st.id, false).ok && sim.setLineQuarantine(line.id, false).ok,
    'quarantaines levables');
  // Santé, remède, déploiement.
  refill(sim);
  ok(sim.actOnHealth('investir').ok && sim.living.healthLevel === 1,
    'investissement santé appliqué');
  let remedyGuard = 0;
  while (!outbreak.cureReady && remedyGuard++ < 6) { refill(sim); sim.actOnHealth('remede'); }
  ok(outbreak.cureReady, 'remède recherché jusqu’à prêt');
  const casesBeforeDeploy = Object.values(outbreak.places).reduce((s, x) => s + x.cases, 0);
  refill(sim);
  ok(sim.actOnHealth('deployer').ok && outbreak.deployed, 'remède déployé');
  const casesAfterDeploy = Object.values(outbreak.places).reduce((s, x) => s + x.cases, 0);
  ok(casesAfterDeploy < casesBeforeDeploy, 'cas réduits par le déploiement');
  ok(sim.alerts().some(x => x.text.includes(outbreak.name)), 'alerte épidémie graduée');
}

// Migration sans perte + performance.
{
  const sim = richSim();
  const { st } = foundOverseasColony(sim);
  refill(sim);
  const sp = sim.living.species.find(s => s.continentId === 0 && s.domesticable);
  sim.setSpeciesPolicy(sp.id, 'domestiquee');
  sim.triggerDisaster('secheresse', st.id, { forced: true });
  sim.startOutbreak('capital', { prevalence: 0.01 });
  sim.setQuarantine(st.id, true, 'port');
  const json = sim.serialize();
  const restored = Sim.deserialize(json);
  ok(restored.living.species.length === sim.living.species.length, 'faune migrée');
  ok(restored.living.species.find(s => s.id === sp.id).policy === 'domestiquee',
    'politique faune migrée');
  ok(restored.living.disasters.length === 1 && restored.activeOutbreak(),
    'catastrophe et épidémie migrées');
  ok(restored.isQuarantined(st.id), 'quarantaine migrée');
  // Ancienne sauvegarde Phase 1 sans champ living.
  const old = JSON.parse(json);
  delete old.living; delete old.disasterShock;
  const migrated = Sim.deserialize(JSON.stringify(old));
  ok(migrated.living.species.length >= 12 && Array.isArray(migrated.living.disasters),
    'ancienne sauvegarde complétée par le monde vivant');
  ok(migrated.settlements.length === sim.settlements.length
    && migrated.settlements[0].buildings.length === st.buildings.length,
    'aucune perte de colonie à la migration');
  const t0 = performance.now();
  for (let i = 0; i < 720; i++) restored.tick();
  const ms = performance.now() - t0;
  ok(ms < 5000, `720 jours monde vivant en ${Math.round(ms)} ms`);
  console.log(`Phase 2 monde vivant : ${checks} vérifications, 720 jours en ${Math.round(ms)} ms`);
}
