// Playtests d'équilibre : multi-graines, multi-gouvernements, 40 ans.
// Usage : node tests/balance.mjs [années]
import { Sim } from '../src/sim.js';

const YEARS = +(process.argv[2] || 40);
const REGIMES = {
  'strict-taxes': s => { s.laws.taxes = 45; s.laws.heuresTravail = 12; s.laws.liberteCulte = false; s.laws.immigration = 10; },
  'liberal': s => { s.laws.taxes = 5; s.laws.heuresTravail = 7; s.laws.immigration = 100; s.laws.aideSociale = 60; },
  'theocratie': s => {
    s.foundFaith('Ordre du Soleil Levant', { compassion: 0.4, rigueur: 0.9, proselytisme: 0.95 });
    s.laws.religionEtat = true; s.laws.liberteCulte = false; s.laws.taxes = 20;
  },
  'equilibre': s => { s.foundFaith('Culte de l’Aube', { compassion: 0.8, rigueur: 0.2, proselytisme: 0.6 }); },
};
const PLAN = ['bucheron', 'hutte', 'ferme', 'temple', 'grenier', 'carriere', 'atelier', 'garde', 'marche', 'ecole', 'clinique', 'maison', 'universite', 'immeuble', 'usine', 'aqueduc', 'immeuble', 'spatioport'];
const TECHS = ['agriculture', 'poterie', 'ecriture', 'monnaie', 'maconnerie', 'medecine', 'education', 'ingenierie', 'imprimerie', 'vapeur', 'electricite', 'medecineModerne', 'informatique', 'espace'];

function play(seed, regime) {
  const sim = new Sim(seed);
  REGIMES[regime](sim);
  let pi = 0, ti = 0, buildFails = 0;
  const tierYear = {};
  for (let day = 0; day < 360 * YEARS; day++) {
    if (day % 4 === 0) {
      const fermes = sim.buildings.filter(b => b.type === 'ferme').length;
      const housingType = sim.pop >= 160 && sim.has('ingenierie') ? 'immeuble'
        : sim.has('maconnerie') ? 'maison' : 'hutte';
      const candidates = [];
      if (day % 28 === 0 && pi < PLAN.length) candidates.push(PLAN[pi]);
      if ((sim.res.nourriture < sim.pop * 8 || fermes * 4 < sim.pop / 5) && fermes < sim.pop / 6 + 8) candidates.push('ferme');
      if (sim.housing() - sim.pop < Math.max(8, sim.pop * 0.06)) candidates.push(housingType);
      if (sim.res.bois < 120) candidates.push('bucheron');
      if (sim.res.pierre < 120 && sim.has('maconnerie')) candidates.push('carriere');
      if (pi < PLAN.length) candidates.push(PLAN[pi]);
      for (const type of candidates) {
        if (!sim.canBuild(type)) continue;
        if (sim.build(type)) { if (type === PLAN[pi]) pi++; break; }
        buildFails++;
      }
    }
    if (!sim.research && ti < TECHS.length && sim.startResearch(TECHS[ti])) ti++;
    sim.tick();
    if (sim.pendingTradition) sim.chooseTradition(sim.pendingTradition.choices[0].id);
    if (sim.pendingEvent) sim.resolveEvent(sim.pendingEvent.choices[day % sim.pendingEvent.choices.length].id);
    if (!(sim.tier.id in tierYear)) tierYear[sim.tier.id] = sim.year();
  }
  return {
    seed, regime, pop: sim.pop, tier: sim.tier.name, mood: Math.round(sim.avgMood ?? 0),
    tresor: Math.floor(sim.res.pieces), bat: sim.buildings.length, techs: sim.techs.size,
    revoltes: sim.stats.revoltes, morts: sim.stats.morts, migrants: sim.stats.migrants,
    buildFails, tierYear,
  };
}

const rows = [];
for (const seed of [42, 777, 2026])
  for (const regime of Object.keys(REGIMES)) {
    const r = play(seed, regime);
    rows.push(r);
    console.log(`${r.regime.padEnd(13)} graine ${String(seed).padEnd(5)} pop=${String(r.pop).padEnd(5)} ${r.tier.padEnd(8)} moral=${r.mood}% trésor=${r.tresor} bat=${r.bat} techs=${r.techs} révoltes=${r.revoltes} échecsPlacement=${r.buildFails} paliers=${JSON.stringify(r.tierYear)}`);
  }
const reasonable = rows.filter(r => r.regime !== 'strict-taxes');
console.log(`\nRésumé ${YEARS} ans : régimes raisonnables pop min=${Math.min(...reasonable.map(r => r.pop))} max=${Math.max(...reasonable.map(r => r.pop))}, ` +
  `Ville (400+) atteinte : ${reasonable.filter(r => r.pop >= 400).length}/${reasonable.length}, effondrements (pop<25) : ${rows.filter(r => r.pop < 25).length}/${rows.length}`);
