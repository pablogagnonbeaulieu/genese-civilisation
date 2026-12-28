// Test d'équilibre : un joueur-bot raisonnable doit faire croître la colonie
// sur 25 ans de jeu sans effondrement ni explosion.
import { Sim } from '../src/sim.js';

const sim = new Sim(42);
sim.foundFaith('Culte de l’Aube', { compassion: 0.7, rigueur: 0.3, proselytisme: 0.6 });
const plan = ['hutte','ferme','bucheron','hutte','ferme','temple','grenier','carriere','hutte','ferme','atelier','hutte','ferme','garde','hutte','ferme','marche','ecole','clinique','maison','maison','ferme','universite','immeuble','usine','aqueduc','immeuble','ferme','immeuble','spatioport'];
let pi = 0;
const techOrder = ['agriculture','poterie','ecriture','monnaie','maconnerie','medecine','education','ingenierie','imprimerie','vapeur','electricite','medecineModerne','informatique','espace'];
let ti = 0;

for (let day = 0; day < 360 * 25; day++) {
  const canAct = day % 4 === 0;
  const forcePlan = day % 28 === 0 && pi < plan.length && sim.canBuild(plan[pi]);
  if (forcePlan) { sim.build(plan[pi]); pi++; }
  // construire quand possible, priorité logement/nourriture
  const farmSlots = sim.buildings.filter(b=>b.type==='ferme').length*4;
  if (false) {}
  else if (canAct && (sim.res.nourriture < sim.pop * 8 || farmSlots < sim.pop/5) && sim.canBuild('ferme')) sim.build('ferme');
  else if (canAct && sim.housing() - sim.pop < 8 && sim.canBuild(sim.has('maconnerie')?'maison':'hutte')) sim.build(sim.has('maconnerie')?'maison':'hutte');
  else if (canAct && sim.res.bois < 60 && sim.canBuild('bucheron')) sim.build('bucheron');
  else if (canAct && sim.res.pierre < 60 && sim.has('maconnerie') && sim.canBuild('carriere')) sim.build('carriere');
  else if (canAct && pi < plan.length && sim.canBuild(plan[pi])) { sim.build(plan[pi]); pi++; }
  if (!sim.research && ti < techOrder.length) { if (sim.startResearch(techOrder[ti])) ti++; }
  sim.tick();
    if (sim.pendingTradition) sim.chooseTradition(sim.pendingTradition.choices[0].id);
    if (sim.pendingEvent) sim.resolveEvent(sim.pendingEvent.choices[day % sim.pendingEvent.choices.length].id);
  if (day % (360 * 5) === 0) {
    console.log(`An ${sim.year()} pop=${sim.pop} tier=${sim.tier.name} mood=${sim.avgMood?.toFixed(0)} food=${sim.res.nourriture.toFixed(0)} pieces=${sim.res.pieces.toFixed(0)} savoir=${sim.res.savoir.toFixed(0)} techs=${sim.techs.size} bat=${sim.buildings.length}`);
  }
}
console.log(`FINAL an=${sim.year()} pop=${sim.pop} tier=${sim.tier.name} mood=${sim.avgMood?.toFixed(1)} naissances=${sim.stats.naissances} morts=${sim.stats.morts} migrants=${sim.stats.migrants} revoltes=${sim.stats.revoltes}`);
if (sim.pop < 60) { console.error('ÉCHEC: population trop faible'); process.exit(1); }
if (sim.pop > 200000) { console.error('ÉCHEC: explosion démographique'); process.exit(1); }
console.log('OK équilibre');
