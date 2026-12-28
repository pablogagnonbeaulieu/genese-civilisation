// Playtest automatisé : trois styles de gouvernement, 15 ans chacun.
import { Sim } from '../src/sim.js';

function play(name, setup) {
  const sim = new Sim(777);
  setup(sim);
  const plan = ['bucheron','hutte','ferme','temple','grenier','carriere','atelier','garde','marche','ecole','clinique','maison','universite','immeuble','usine','aqueduc','immeuble','spatioport'];
  let pi = 0;
  const techs = ['agriculture','poterie','ecriture','monnaie','maconnerie','medecine','education','ingenierie','imprimerie','vapeur','electricite','medecineModerne','informatique','espace'];
  let ti = 0;
  for (let day = 0; day < 360 * 15; day++) {
    if (day % 4 === 0) {
      const forcePlan = day % 28 === 0 && pi < plan.length && sim.canBuild(plan[pi]);
      const farmSlots = sim.buildings.filter(b => b.type === 'ferme').length * 4;
      if (forcePlan) { sim.build(plan[pi]); pi++; }
      else if ((sim.res.nourriture < sim.pop * 8 || farmSlots < sim.pop / 5) && sim.canBuild('ferme')) sim.build('ferme');
      else if (sim.housing() - sim.pop < 8 && sim.canBuild(sim.has('maconnerie') ? 'maison' : 'hutte')) sim.build(sim.has('maconnerie') ? 'maison' : 'hutte');
      else if (sim.res.bois < 60 && sim.canBuild('bucheron')) sim.build('bucheron');
      else if (pi < plan.length && sim.canBuild(plan[pi])) { sim.build(plan[pi]); pi++; }
    }
    if (!sim.research && ti < techs.length) { if (sim.startResearch(techs[ti])) ti++; }
    sim.tick();
    if (sim.pendingTradition) sim.chooseTradition(sim.pendingTradition.choices[0].id);
    if (sim.pendingEvent) sim.resolveEvent(sim.pendingEvent.choices[day % sim.pendingEvent.choices.length].id);
  }
  console.log(`${name}: pop=${sim.pop} tier=${sim.tier.name} moral=${sim.avgMood?.toFixed(0)}% tresor=${Math.floor(sim.res.pieces)} techs=${sim.techs.size} revoltes=${sim.stats.revoltes} crimes=${sim.stats.crimes} morts=${sim.stats.morts} foi=${Math.round((sim.faithShare || 0) * 100)}%`);
  return sim;
}

play('A taxes hautes (45%) + strict', s => { s.laws.taxes = 45; s.laws.heuresTravail = 12; s.laws.liberteCulte = false; s.laws.immigration = 10; });
play('B libéral (taxes 5%, immigration ouverte)', s => { s.laws.taxes = 5; s.laws.heuresTravail = 7; s.laws.immigration = 100; s.laws.aideSociale = 60; });
play('C théocratie (religion d’État)', s => {
  s.foundFaith('Ordre du Soleil Levant', { compassion: 0.4, rigueur: 0.9, proselytisme: 0.95 });
  s.laws.religionEtat = true; s.laws.liberteCulte = false; s.laws.taxes = 20;
});
play('D équilibré (défaut + foi douce)', s => {
  s.foundFaith('Culte de l’Aube', { compassion: 0.8, rigueur: 0.2, proselytisme: 0.6 });
});
