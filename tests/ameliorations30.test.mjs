// Chantier 30 points (2026-12-31) : cohortes, pays, quantités réelles,
// rôles, diplomatie bornée, lois, recherche, saisons, RNG, descriptions.
import { Sim, BUILDINGS } from '../src/sim.js';

let failures = 0;
const check = (name, cond, detail = '') => {
  console.log(`${cond ? '✓' : '✗ ÉCHEC'} ${name}${detail ? ' — ' + detail : ''}`);
  if (!cond) failures++;
};
const tick = (s, n) => { for (let i = 0; i < n; i++) s.tick(); };

// RNG sérialisé : même séquence après chargement, pas de rejeu identique au départ.
{
  const s = new Sim(42);
  tick(s, 90);
  const loaded = Sim.deserialize(s.serialize());
  const a = [s.rng(), s.rng(), s.rng()];
  const b = [loaded.rng(), loaded.rng(), loaded.rng()];
  check('RNG sérialisé restauré', JSON.stringify(a) === JSON.stringify(b), `${a} vs ${b}`);
}
// Descriptions cohérentes avec constantes.
{
  const temple = BUILDINGS.temple;
  check('description temple = serviceCap réel', temple.desc.includes(String(temple.serviceCap)), temple.desc);
  check('description ferme = emplois réels', BUILDINGS.ferme.desc.includes(String(BUILDINGS.ferme.jobs)), BUILDINGS.ferme.desc);
}
// Cohortes productives et notables renouvelés.
{
  const s = new Sim(7);
  s.aggregatePop = 9000;
  s.res.nourriture = 100000;
  for (let i = 0; i < 30; i++) s.buildings.push({ type: 'ferme', x: 0.2 + (i % 10) * 0.03, y: 0.2 + Math.floor(i / 10) * 0.03, construction: 0 });
  s._buildingVersion++;
  const agentsBefore = s.agents.length;
  tick(s, 60);
  check('cohortes produisent nourriture/taxes/savoir', (s._prod?.food || 0) > 0 && s.pop > 1000,
    `pop=${s.pop} food/j=${Math.round(s._prod?.food || 0)} agents=${s.agents.length}`);
  check('notables renouvelés depuis agrégat', s.agents.length > agentsBefore,
    `${agentsBefore} -> ${s.agents.length}`);
}
// Population du pays et implantations agrégées.
{
  const s = new Sim(8);
  s.tierIdx = 3;
  s.res.bois = 5000; s.res.pierre = 5000; s.res.pieces = 5000;
  const st = s.foundSettlement('village');
  check('implantation fondable et comptée au pays', !!st && s.countryPop() > s.pop,
    `capitale=${s.pop} pays=${s.countryPop()}`);
  st.level = 8; st.pop = s.settlementCap(st) * 0.95;
  tick(s, 31);
  check('implantation niveau >5 possible', st.level >= 8, `niveau=${st.level} cap=${s.settlementCap(st)}`);
}
// Quantité réelle ×100 et annulation.
{
  const s = new Sim(9);
  s.tierIdx = 4;
  const placed = s.buildAuto('hutte', 100);
  check('×100 réel en file', placed === 100 && s.projects[0]?.remaining === 100,
    `placed=${placed} remaining=${s.projects[0]?.remaining}`);
  check('projet annulable', s.cancelProject(0) && s.projects.length === 0);
}
// Densification verticale.
{
  const s = new Sim(10);
  s.res.bois = 5000; s.res.pierre = 5000; s.res.pieces = 5000;
  const b = { type: 'immeuble', x: 1, y: 1, construction: 0, level: 1 };
  s.buildings.push(b); s._buildingVersion++;
  const before = s.housing();
  check('immeuble densifiable', s.canUpgrade(b) && s.upgradeBuilding(b) && b.upgradingLevel === 2);
  b.construction = 1; tick(s, 2);
  check('niveau appliqué et logement augmenté', b.level === 2 && s.housing() > before,
    `level=${b.level} logement ${before}->${s.housing()}`);
}
// Plafonds proportionnels et alertes relatives.
{
  const small = new Sim(11);
  const big = new Sim(11); big.aggregatePop = 5000;
  check('plafonds suivent population', big.foodCap() > small.foodCap() * 3 && big.savoirCap() > small.savoirCap(),
    `food ${Math.round(small.foodCap())}->${Math.round(big.foodCap())}`);
}
// Rôles uniques, effets, vacances.
{
  const s = new Sim(12);
  for (let i = 0; i < 30; i++) s.spawn(25 + i);
  s.buildings.push({ type: 'universite', x: 1, y: 1, construction: 0 }); s._buildingVersion++;
  const top = s.topTalents(10);
  const a = top[0].agent, b = top[1].agent;
  s.assignRole(a.id, 'universite');
  s.assignRole(b.id, 'universite');
  check('rôle unique', s.agents.filter(x => x.role === 'universite').length === 1);
  check('effet de rôle mesurable', s.roleEffects().research > 0, JSON.stringify(s.roleEffects()));
  s.roleVacancies = ['conseil'];
  s.assignRole(a.id, 'conseil');
  check('vacance fermée par nomination', !s.roleVacancies.includes('conseil'));
}
// Diplomatie bornée et alliance.
{
  const s = new Sim(13);
  s.tierIdx = 2;
  s.neighbors[0].relation = 80;
  check('alliance proposable', s.proposeAlliance(0) && s.neighbors[0].allied);
  s.neighbors[1].pop = 100000;
  tick(s, 91);
  check('voisin borné par ère', s.neighbors[1].pop < 5000, `pop=${s.neighbors[1].pop}`);
}
// Lois inertie + rationnement + relèvement stagnation.
{
  const s = new Sim(14);
  s.setLaw('taxes', 55);
  check('rupture de loi crée un choc', s._lawShock > 0, `shock=${s._lawShock}`);
  const r = new Sim(15);
  r.aggregatePop = 18; r.day = 1500; r._stagnation = { pop: r.pop, sinceDay: 0 };
  r.laws.taxes = 40; r.laws.immigration = 10;
  const before = r.pop;
  tick(r, 40);
  check('relèvement stagnation possible', r._lastReliefDay > 0, `${before}->${r.pop} relief=${r._lastReliefDay}`);
}
// Recherche file + ETA + grands travaux/mécénat/expédition.
{
  const s = new Sim(16);
  s.startResearch('agriculture');
  s.techs.add('agriculture');
  const queued = s.startResearch('poterie');
  check('file de recherche', queued && s.researchQueue.includes('poterie') && s.researchETA() > 0,
    `queue=${s.researchQueue} eta=${s.researchETA()}`);
  s.tierIdx = 3; s.res.pieces = 10000; s.res.savoir = 5000;
  check('grands travaux convertissent surplus', s.civicAction('grandsTravaux') && s.attractivityBonus > 0);
  s._civic = {};
  check('mécénat', s.civicAction('mecenat'));
  s._civic = {};
  check('expédition', s.civicAction('expedition'));
}
// Saison prévision + objectif.
{
  const s = new Sim(17);
  const f = s.seasonalForecast();
  tick(s, 91);
  check('prévision saisonnière', !!f.next && f.target > 0, JSON.stringify(f));
  check('objectif saisonnier procédural', !!s.seasonalObjective?.title, s.seasonalObjective?.title);
}
// Migration ancienne sauvegarde sans nouveaux champs.
{
  const data = JSON.parse(new Sim(18).serialize());
  delete data.rngState; delete data.researchQueue; delete data.roleVacancies;
  delete data.seasonalObjective; delete data.attractivityBonus;
  const loaded = Sim.deserialize(JSON.stringify(data));
  tick(loaded, 30);
  check('ancienne sauvegarde migrée sans crash', loaded.pop > 0 && Array.isArray(loaded.researchQueue));
}
console.log(failures ? `\n${failures} ÉCHEC(S) 30 points` : '\nOK 30 points');
process.exit(failures ? 1 : 0);
