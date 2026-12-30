// Playtests d'équilibre : multi-graines, multi-gouvernements.
// Usage : node tests/balance.mjs [années]   (défaut 20 ans, 2 graines ×
// 4 régimes ; un run de 40 ans coûte ~15-35 s par régime viable, donc
// 80 ans × 12 runs n'est pas un test, c'est une pause café.)
// Pour l'arc long mesuré, voir tests/progression.mjs.
import { Sim, BUILDINGS } from '../src/sim.js';

const YEARS = +(process.argv[2] || 20);
const REGIMES = {
  // soft-lock de fondation connu (diagnostic 2026-12-30, voir events.test)
  'strict-taxes': s => { s.laws.taxes = 45; s.laws.heuresTravail = 12; s.laws.liberteCulte = false; s.laws.immigration = 10; },
  'liberal': s => { s.laws.taxes = 5; s.laws.heuresTravail = 7; s.laws.immigration = 100; s.laws.aideSociale = 60; },
  'theocratie': s => {
    s.foundFaith('Ordre du Soleil Levant', { compassion: 0.4, rigueur: 0.9, proselytisme: 0.95 });
    s.laws.religionEtat = true; s.laws.liberteCulte = false; s.laws.taxes = 20;
  },
  'equilibre': s => { s.foundFaith('Culte de l’Aube', { compassion: 0.8, rigueur: 0.2, proselytisme: 0.6 }); },
};
const TECH_ORDER = ['agriculture', 'poterie', 'ecriture', 'monnaie', 'maconnerie',
  'medecine', 'education', 'ingenierie', 'imprimerie', 'vapeur', 'electricite',
  'medecineModerne', 'informatique', 'espace'];

// Bot joueur compétent, aligné sur tests/progression.mjs : institutions du
// prochain palier, services, logement effectif, améliorations sur place,
// crise alimentaire gérée (rationnement/commerce). Il ne touche pas aux
// lois du régime testé, sauf le rationnement d'urgence.
function housingType(s) {
  if (s.pop >= 320 && s.has('ingenierie')) return 'immeuble';
  if (s.has('maconnerie')) return 'maison';
  return 'hutte';
}
function tryUpgrade(s) {
  const c = s.buildings.filter(b => (b.type === 'hutte' || b.type === 'maison') && s.canUpgrade(b));
  return c.length ? s.upgradeBuilding(c[0]) : false;
}
function decide(s) {
  if (s.day % 360 === 0 && s.pop > 120) {
    const top = s.topTalents(10);
    const genius = top.find(t => t.talent === 'genie');
    if (genius && s.countB('laboratoire')) s.assignRole(genius.agent.id, 'laboratoire');
    else if (genius && s.countB('universite')) s.assignRole(genius.agent.id, 'universite');
    const politician = top.find(t => t.talent === 'politique' || t.talent === 'influence');
    if (politician && s.pop > 420 && s.parties.length < 3) s.assignRole(politician.agent.id, 'parti');
  }
  if (s.tierIdx >= 2 && !s.settlements.length && s.res.bois > 500 && s.res.pierre > 260) s.foundSettlement('village');
  if (s.tierIdx >= 3 && s.settlements.length === 1 && s.res.pieces > 900) s.foundSettlement('port');
  if (s.tierIdx >= 2 && !s.projects.length && s.pop > 260 && s.day % 720 < 7) s.startDistrictProject('residentiel');
  if (s.tierIdx >= 3 && !s.regime) s.enactRegime('republique');
  for (const id of ['phare', 'bibliotheque']) if (s.canStartWonder(id) && s.res.pierre > 500) s.startWonder(id);
  const svc = s.services();
  const foodDays = s.pop ? s.res.nourriture / (s.pop * 0.62) : 99;
  const farmJobs = s.countB('ferme') * BUILDINGS.ferme.jobs;
  const room = s.effectiveHousing() - s.pop;
  const cueilleurs = s._jobCounts?.cueilleur || 0;
  const adults = Math.max(1, s.agents.filter(a => a.age >= 14 && a.age < 70).length);
  const want = [];
  s.laws.rationnement = foodDays < 12;
  if (foodDays < 14 && s.res.pieces > 60) s.tradeResource(0, 'nourriture', 200);
  // institutions de base tôt : sans elles, services et moral étouffent la colonie
  if (!s.totalB('carriere') && s.pop >= 10) want.push('carriere');
  if (!s.totalB('atelier') && s.pop >= 15) want.push('atelier');
  if (!s.totalB('temple') && s.pop >= 18 && s.res.pierre >= 40) want.push('temple');
  if (!s.totalB('parc') && s.pop >= 20) want.push('parc');
  if (!s.totalB('garde') && s.pop >= 25 && s.res.pierre >= 35) want.push('garde');
  if ((foodDays < 30 || farmJobs * 8.5 < s.pop * 1.18) && s.totalB('ferme') < s.pop / 14 + 3) want.push('ferme');
  if (room < Math.max(7, s.pop * 0.14) && foodDays > 22) want.push('__logement');
  for (const r of s.tierRequirements()) {
    if (r.ok) continue;
    const m = Object.keys(BUILDINGS).find(t => r.label.startsWith(BUILDINGS[t].name));
    if (m) want.push(m);
  }
  if (s.pop > 90 && svc.sante < 0.78 && s.has('medecine')) want.push('clinique');
  if (s.pop > 90 && svc.education < 0.75 && s.has('education')) want.push('ecole');
  if (s.pop > 160 && svc.securite < 0.78) want.push('garde');
  if (s.pop > 200 && svc.vert < 0.72) want.push('parc');
  if (s.pop > 500 && svc.eau < 0.8 && s.has('ingenierie')) want.push('aqueduc');
  if (s.pop > 250 && svc.commerce < 0.75 && s.has('monnaie')) want.push('marche');
  if (s.res.nourriture > s.foodCap() * 0.9 && foodDays > 70 && s.totalB('grenier') < s.pop / 450 + 1) want.push('grenier');
  if ((s.res.bois > s.stockCap() * 0.92 || s.res.pierre > s.stockCap() * 0.9)
    && s.has('monnaie') && s.totalB('entrepot') < s.pop / 700 + 1) want.push('entrepot');
  if (s.res.bois < 90 && s.totalB('bucheron') < s.pop / 25 + 2) want.push('bucheron');
  if (s.res.pierre < 120 && s.pop > 45 && s.totalB('carriere') < s.pop / 60 + 2) want.push('carriere');
  if (cueilleurs / adults > 0.42 && s.pop > 35) {
    want.push(s.has('monnaie') ? 'marche' : 'atelier', 'atelier', 'temple', 'carriere');
    if (s.totalB('bucheron') < s.pop / 25 + 2) want.push('bucheron');
  }
  if (!s.totalB('temple') && s.pop > 55) want.push('temple');
  if (!s.totalB('atelier') && s.pop > 45) want.push('atelier');
  if (s.has('imprimerie') && svc.culture < 0.7) want.push('universite');
  if (s.has('vapeur') && s.pop > 900 && s.countB('usine') < 3) want.push('usine');
  if (s.has('imprimerie') && !s.totalB('laboratoire')) want.push('laboratoire');
  if (s.has('imprimerie') && s.pop > 700 && !s.totalB('theatre')) want.push('theatre');
  if (s.has('electricite') && !s.totalB('television')) want.push('television');
  const budget = 16 + s.pop * 0.34;
  const treasuryTight = s.pop > 150 && s.res.pieces < 160 && (s._expenseDay || 0) > (s._taxDay || 0);
  for (const type of want) {
    if (s.buildings.length > budget
      && !['ferme', '__logement', 'clinique', 'ecole', 'parc', 'aqueduc', 'carriere', 'marche', 'atelier', 'temple', 'grenier', 'garde'].includes(type)) continue;
    if (foodDays < 16 && !['ferme', 'grenier', 'carriere'].includes(type)) continue;
    if (treasuryTight && !['ferme', 'carriere', 'bucheron', 'marche', 'atelier'].includes(type)) continue;
    if (type === '__logement') {
      if (tryUpgrade(s)) return;
      const ht = housingType(s);
      if (s.canBuild(ht) && s.build(ht)) return;
      continue;
    }
    if (s.canBuild(type) && s.build(type)) return;
  }
}

function play(seed, regime) {
  const sim = new Sim(seed);
  REGIMES[regime](sim);
  const tierYear = { colonie: 1 };
  let famineDays = 0;
  for (let day = 0; day < 360 * YEARS; day++) {
    if (day % 7 === 0) {
      if (!sim.research)
        for (const id of TECH_ORDER) if (sim.canResearch(id)) { sim.startResearch(id); break; }
      decide(sim);
    }
    sim.tick();
    if (sim.pendingTradition) sim.chooseTradition(sim.pendingTradition.choices[0].id);
    if (sim.pendingEvent) sim.resolveEvent(sim.pendingEvent.choices[day % sim.pendingEvent.choices.length].id);
    if (sim.famine) famineDays++;
    if (!(sim.tier.id in tierYear)) tierYear[sim.tier.id] = sim.year();
  }
  return {
    seed, regime, pop: sim.pop, tier: sim.tier.name, mood: Math.round(sim.avgMood ?? 0),
    tresor: Math.floor(sim.res.pieces), bat: sim.buildings.length, techs: sim.techs.size,
    services: Math.round(sim.services().index * 100), famineDays,
    revoltes: sim.stats.revoltes, morts: sim.stats.morts, migrants: sim.stats.migrants,
    tierYear,
    res: Object.fromEntries(Object.entries(sim.res).map(([k, v]) => [k, Math.round(v)])),
  };
}

const rows = [];
for (const seed of [42, 777])
  for (const regime of Object.keys(REGIMES)) {
    const r = play(seed, regime);
    rows.push(r);
    console.log(`${r.regime.padEnd(13)} graine ${String(seed).padEnd(5)} pop=${String(r.pop).padEnd(5)} `
      + `${r.tier.padEnd(8)} moral=${r.mood}% services=${r.services}% trésor=${r.tresor} bat=${r.bat} `
      + `techs=${r.techs} famine=${r.famineDays}j révoltes=${r.revoltes} paliers=${JSON.stringify(r.tierYear)}`);
  }
const reasonable = rows.filter(r => r.regime !== 'strict-taxes');
console.log(`\nRésumé ${YEARS} ans : régimes raisonnables pop min=${Math.min(...reasonable.map(r => r.pop))} `
  + `max=${Math.max(...reasonable.map(r => r.pop))}, Bourg+ atteint : `
  + `${reasonable.filter(r => r.tierYear.bourg).length}/${reasonable.length}, `
  + `effondrements (pop<25) : ${rows.filter(r => r.pop < 25).length}/${rows.length} `
  + `(strict-taxes = soft-lock connu)`);
const absurd = rows.flatMap(r => Object.entries(r.res).filter(([, v]) => v > 200000)
  .map(([k, v]) => `${r.regime}/${r.seed} ${k}=${v}`));
if (absurd.length) { console.error('ÉCHEC stocks absurdes :', absurd.join(', ')); process.exit(1); }
