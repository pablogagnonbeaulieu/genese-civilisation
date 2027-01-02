// Phase 6 Futur — urbanisme vertical, course spatiale, IA, transhumanisme.
// Critères mesurés, migration d'ancienne sauvegarde, performance bornée.
import { Sim, URBAN_FORMS, MISSION_TYPES, AI_LEVELS } from '../src/sim.js';

let checks = 0;
const ok = (cond, msg) => { checks++; if (!cond) throw new Error('ÉCHEC: ' + msg); };

function futureCity(seed = 'Kali-42') {
  const s = new Sim(seed);
  s.tierIdx = 5;
  for (const tech of ['agriculture', 'poterie', 'ecriture', 'monnaie', 'maconnerie',
    'medecine', 'education', 'ingenierie', 'navigation', 'imprimerie', 'vapeur',
    'electricite', 'medecineModerne', 'architectureExtreme', 'informatique',
    'espace', 'propulsion', 'intelligenceArtificielle', 'biotechnologie'])
    s.techs.add(tech);
  Object.assign(s.res, { nourriture: 90000, bois: 60000, pierre: 60000,
    pieces: 180000, savoir: 40000, foi: 5000, minerai: 5000, metal: 5000, produits: 5000 });
  for (let i = 0; i < 120; i++) s.spawn(18 + i % 55);
  s.aggregatePop = 4200;
  for (const type of ['marche', 'ecole', 'clinique', 'garde', 'parc', 'temple',
    'universite', 'laboratoire', 'aqueduc', 'usine', 'usine', 'banque', 'spatioport'])
    s.buildings.push({ type, x: 0.35 + s.buildings.length * 0.045, y: 0.35,
      variant: 0, construction: 0, totalDays: 0, bornDay: 0 });
  s._buildingVersion++;
  s.ensureFutureState();
  return s;
}
function finishMission(s, type) {
  const mission = s.future.missions.find(m => m.type === type);
  ok(mission, 'mission en route: ' + type);
  s.day = mission.arriveDay;
  s.futureTick();
}

// ---------- Système solaire déterministe ----------
{
  const a = futureCity('Kali-42'), b = futureCity('Kali-42'), c = futureCity('Brume-777');
  ok(a.future.system.star.name === b.future.system.star.name, 'même graine = même étoile');
  ok(a.future.system.planets.map(p => p.name).join() === b.future.system.planets.map(p => p.name).join(),
    'même graine = mêmes planètes sœurs');
  ok(a.future.system.planets.length >= 4 && a.future.system.planets.length <= 6,
    `4 à 6 planètes sœurs (${a.future.system.planets.length})`);
  ok(a.future.system.moon.name && a.future.system.planets.every(p => p.habitability > 0 && p.resources),
    'lune et planètes nommées, habitabilité et ressources');
  ok(c.future.system.star.name !== a.future.system.star.name
    || c.future.system.planets[0].name !== a.future.system.planets[0].name,
    'graine différente = système différent');
  console.log(`système Kali-42 : ${a.future.system.star.name}, lune ${a.future.system.moon.name}, planètes ${a.future.system.planets.map(p => `${p.name} ${Math.round(p.habitability * 100)}%`).join(', ')}`);
}

// ---------- 10. Urbanisme vertical ----------
{
  const s = futureCity();
  ok(Object.keys(URBAN_FORMS).length === 4, 'quatre formes urbaines extrêmes');
  const housing0 = s.housing();
  ok(s.build('tour_ciel', undefined, undefined, true), 'tour du ciel bâtie en automatique');
  const tour = s.buildings.find(b => b.type === 'tour_ciel');
  tour.construction = 0; s._buildingVersion++;
  ok(s.housing() >= housing0 + 240, `logement extrême mesurable (${housing0} → ${s.housing()})`);
  ok(s.urbanEffects().total === 1 && s.urbanEffects().housing === 240, 'effets urbains comptés');
  // Ville flottante : eau acceptée, plaine refusée (échantillon déterministe).
  let water = null, land = null;
  for (let x = 0.08; x < 1.95 && (!water || !land); x += 0.04)
    for (let y = 0.08; y < 1.95; y += 0.04) {
      const t = s.terrainAt(x, y).type;
      if (t === 'eau' && !water && s.placementCheck('ville_flottante', x, y).ok) water = { x, y };
      if (t === 'plaine' && !land) land = { x, y };
    }
  ok(water, 'ville flottante plaçable sur l’eau');
  ok(land && !s.placementCheck('ville_flottante', land.x, land.y).ok, 'ville flottante refusée en plaine');
  ok(!s.placementCheck('maison', water.x, water.y).ok, 'maison toujours refusée dans l’eau');
  // Énergie insuffisante = alerte graduée, pas de catastrophe surprise.
  for (let i = 0; i < 8; i++)
    s.buildings.push({ type: 'dome_climatique', x: 0.3 + i * 0.16, y: 1.7, variant: 0, construction: 0, totalDays: 0, bornDay: 0 });
  s._buildingVersion++;
  ok(s.urbanEffects().energyRatio < 0.62, 'déficit énergétique mesuré');
  ok(s.alerts().some(a => a.text.includes('Urbanisme extrême')), 'alerte urbanisme graduée');
}

// ---------- 27. Course spatiale complète ----------
{
  const s = futureCity();
  ok(Object.keys(MISSION_TYPES).length === 5, 'cinq types de missions');
  const plan = s.missionPlan('satellite');
  ok(plan.ok && plan.days === 18 && plan.risk > 0 && plan.risk <= 0.06,
    `satellite chiffré (${plan.days} j, risque ${Math.round(plan.risk * 100)} %)`);
  const pieces0 = s.res.pieces;
  ok(s.launchMission('satellite', null, 'dette').ok, 'satellite lancé, financement par dette');
  ok(s.sovereignDebt() > 0 && s.res.pieces < pieces0, 'dette souveraine spatiale créée');
  finishMission(s, 'satellite');
  ok(s.future.satellites >= 1, 'satellite en orbite');
  ok(s.futureEffects().disasterWarning > 0, 'satellite = catastrophes vues plus tôt');
  ok(s.launchMission('station').ok, 'station lancée');
  finishMission(s, 'station');
  ok(s.future.station, 'station orbitale habitée');
  ok(s.launchMission('sonde').ok, 'sonde lancée');
  finishMission(s, 'sonde');
  ok(s.future.surveyed.length >= 1, `planètes cartographiées (${s.future.surveyed.length})`);
  ok(s.launchMission('lune').ok, 'mission lunaire lancée');
  finishMission(s, 'lune');
  const moon = s.offworldSettlements().find(st => st.bodyId === 'lune');
  ok(moon && moon.pop >= 90 && moon.buildings.length >= 6, 'base lunaire zoomable et bâtie');
  ok(s.countryPop() >= s.pop + moon.pop, 'colonie hors-planète dans la population du pays');
  ok(s.buildBlockReasonAt(moon.id, 'maison') === '' || s.canBuildAt(moon.id, 'maison'),
    'construction directe possible sur la Lune');
  ok(!s.transportPlan(moon.id, 'capital', 'metal', 50).ok, 'convoi terrestre hors-planète refusé honnêtement');
  ok(!s.infrastructurePlan('route', moon.id, 'capital').ok, 'route terrestre hors-planète refusée');
  ok(!s.territoryClaims().some(c => c.id === moon.id), 'pas de frontière terrestre sur la sphère mère');
  // Contribution mensuelle contre ravitaillement.
  s.day += 30 - (s.day % 30);
  const savoir0 = s.res.savoir, pieces1 = s.res.pieces;
  s.futureTick();
  ok(moon.lastContribution && moon.lastContribution.savoir > 0, 'contribution lunaire mesurée');
  ok(s.res.savoir > savoir0 && s.res.pieces < pieces1, 'savoir reçu, ravitaillement payé');
  // Colonie planétaire sur la meilleure planète cartographiée.
  const target = s.future.system.planets.filter(p => s.future.surveyed.includes(p.id))
    .sort((a, b) => b.habitability - a.habitability)[0];
  const colonyPlan = s.missionPlan('colonie_planetaire', target.id);
  ok(colonyPlan.ok, 'plan colonie planétaire: ' + colonyPlan.reasons.join(' '));
  ok(s.launchMission('colonie_planetaire', target.id).ok, 'colonie planétaire lancée');
  finishMission(s, 'colonie_planetaire');
  const colony = s.offworldSettlements().find(st => st.bodyId === target.id);
  ok(colony && colony.pop >= 160, `colonie planétaire fondée sur ${target.name}`);
  console.log(`espace : satellite, station, sonde (${s.future.surveyed.length} planètes), ${moon.name}, ${colony.name} sur ${target.name}`);
}

// ---------- 28. IA utile puis risque géré ----------
{
  const s = futureCity();
  const research0 = s.futureEffects().research;
  const deployed = s.deployAI(2);
  ok(deployed.ok && s.future.ai.name, 'IA déployée et nommée: ' + s.future.ai.name);
  ok(s.futureEffects().aiHelp > 0.05 && s.futureEffects().research > research0,
    `aide IA mesurable (+${Math.round(s.futureEffects().aiHelp * 100)} %)`);
  ok(AI_LEVELS[s.future.ai.level].name === 'Gestionnaire', 'niveau de capacité');
  s.setAIPolicy('autonomie');
  s.future.ai.drift = 0.5;
  s.day += 30 - (s.day % 30);
  s.futureTick();
  ok(s.future.ai.pendingDilemma, 'warning gradué : dilemme avant crise');
  ok(s.alerts().some(a => a.text.includes('Dilemme IA')), 'alerte dilemme IA');
  const drift0 = s.future.ai.drift;
  const resolved = s.resolveAIDilemma('contraindre');
  ok(resolved.ok && s.future.ai.drift < drift0 && !s.future.ai.pendingDilemma,
    'risque d’alignement géré par décision');
  s.future.ai.drift = 0.6;
  const audit = s.auditAI();
  ok(audit.ok && audit.drift < 0.6 && audit.alignment > 60, 'audit humain efficace');
  // Crise bornée même en dérive extrême : jamais de game over.
  s.future.ai.drift = 0.9; s.future.ai.lastCrisisDay = -9999;
  s.day += 30; s.futureTick();
  ok(s.future.ai.drift <= 0.55 && s.pop > 0, 'rébellion logicielle contenue, partie intacte');
}

// ---------- 29. Transhumanisme ----------
{
  const s = futureCity();
  const elder = [...s.agents].sort((a, b) => b.age - a.age)[0];
  elder.age = 72; elder.role = elder.role || 'conseiller';
  const refused = s.augmentNotable(elder.id, 'longevite');
  ok(!refused.ok, 'augmentation refusée avant choix de société');
  ok(s.setTranshumanPolicy('encadre').ok && s.future.transhuman.decided, 'choix de société tranché');
  const aug = s.augmentNotable(elder.id, 'longevite');
  ok(aug.ok && elder.augmentedYears === 35, `notable augmenté +35 ans (${elder.name})`);
  // Longévité mesurable : vieillissement ralenti après 45 ans.
  const age0 = elder.age;
  for (let i = 0; i < 360; i++) s.ageAndHealth();
  ok(elder.age - age0 < 0.6, `vieillissement ralenti mesuré (${(elder.age - age0).toFixed(2)} an en 1 an)`);
  ok(s.agents.includes(elder), 'notable augmenté toujours vivant après un an à 72 ans');
  // Politique marché = inégalités et agitation plus fortes.
  const s2 = futureCity();
  s2.setTranshumanPolicy('marche');
  s2.future.transhuman.augmented = 40;
  const s3 = futureCity();
  s3.setTranshumanPolicy('encadre');
  s3.future.transhuman.augmented = 40;
  ok(s2.futureEffects().unrest > s3.futureEffects().unrest, 'marché libre = inégalités mesurables');
  s3.setTranshumanPolicy('interdit');
  const elder3 = [...s3.agents].sort((a, b) => b.age - a.age)[0];
  ok(!s3.augmentNotable(elder3.id, 'corps').ok, 'interdiction respectée');
}

// ---------- Migration + aller-retour ----------
{
  const s = futureCity();
  s.deployAI(1);
  s.setTranshumanPolicy('encadre');
  const elder = [...s.agents].sort((a, b) => b.age - a.age)[0];
  s.augmentNotable(elder.id, 'longevite');
  s.launchMission('satellite');
  const json = s.serialize();
  const restored = Sim.deserialize(json);
  ok(restored.future.ai.level === 1 && restored.future.missions.length === 1,
    'aller-retour : IA et mission conservées');
  ok(restored.agents.find(a => a.id === elder.id)?.augmentedYears === 35,
    'aller-retour : augmentation conservée');
  ok(restored.future.system.star.name === s.future.system.star.name, 'aller-retour : même système');
  // Ancienne sauvegarde sans future : complétée sans perte.
  const old = JSON.parse(json);
  delete old.future;
  const pop0 = old.agents.length + Math.round(old.aggregatePop);
  const migrated = Sim.deserialize(JSON.stringify(old));
  ok(migrated.future.system.planets.length >= 4 && migrated.future.ai.level === 0,
    'ancienne sauvegarde : système créé, aucune IA inventée');
  ok(migrated.pop === pop0, 'migration sans perte de population');
}

// ---------- Performance bornée ----------
{
  const s = futureCity();
  s.deployAI(2);
  s.launchMission('satellite');
  const t0 = performance.now();
  for (let i = 0; i < 720; i++) s.tick();
  const ms = performance.now() - t0;
  ok(ms < 4000, `720 jours avec futur en ${Math.round(ms)} ms`);
  ok(Number.isFinite(s.res.pieces) && s.pop > 0, 'aucun NaN après 2 ans de futur');
  console.log(`performance : 720 jours futur en ${Math.round(ms)} ms, pop ${s.pop}, pays ${s.countryPop()}`);
}

console.log(`OK phase6 futur — ${checks} vérifications`);
