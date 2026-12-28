// Playtest du moteur d'événements : 4 gouvernements × 50 ans.
// Mesure la variété (textes uniques, familles), l'absence de répétitions
// et la pertinence contextuelle (aucun événement impossible dans son monde).
import { Sim } from '../src/sim.js';

const PLAN = ['bucheron', 'hutte', 'ferme', 'temple', 'grenier', 'carriere', 'atelier', 'garde', 'marche', 'ecole', 'clinique', 'maison', 'universite', 'immeuble', 'usine', 'aqueduc', 'immeuble', 'spatioport'];
const TECHS = ['agriculture', 'poterie', 'ecriture', 'monnaie', 'maconnerie', 'medecine', 'education', 'ingenierie', 'imprimerie', 'vapeur', 'electricite', 'medecineModerne', 'informatique', 'espace'];

function play(name, seed, setup, choiceOffset) {
  const sim = new Sim(seed);
  setup(sim);
  let pi = 0, ti = 0, decisions = 0;
  for (let day = 0; day < 360 * 50; day++) {
    if (day % 4 === 0) {
      const forcePlan = day % 28 === 0 && pi < PLAN.length && sim.canBuild(PLAN[pi]);
      const farmSlots = sim.buildings.filter(b => b.type === 'ferme').length * 4;
      if (forcePlan) { sim.build(PLAN[pi]); pi++; }
      else if ((sim.res.nourriture < sim.pop * 8 || farmSlots < sim.pop / 5) && sim.canBuild('ferme')) sim.build('ferme');
      else if (sim.housing() - sim.pop < 8 && sim.canBuild(sim.has('maconnerie') ? 'maison' : 'hutte')) sim.build(sim.has('maconnerie') ? 'maison' : 'hutte');
      else if (sim.res.bois < 60 && sim.canBuild('bucheron')) sim.build('bucheron');
      else if (pi < PLAN.length && sim.canBuild(PLAN[pi])) { sim.build(PLAN[pi]); pi++; }
    }
    if (!sim.research && ti < TECHS.length) { if (sim.startResearch(TECHS[ti])) ti++; }
    sim.tick();
    if (sim.pendingTradition) sim.chooseTradition(sim.pendingTradition.choices[0].id);
    if (sim.pendingEvent) {
      const choices = sim.pendingEvent.choices;
      sim.resolveEvent(choices[(decisions + choiceOffset) % choices.length].id);
      decisions++;
    }
  }
  const chron = sim.chronicle;
  const texts = chron.map(e => e.text);
  const unique = new Set(texts).size;
  const families = {};
  for (const e of chron) families[e.family] = (families[e.family] || 0) + 1;
  const top = Object.entries(families).sort((a, b) => b[1] - a[1]).slice(0, 6)
    .map(([f, n]) => `${f}×${n}`).join(', ');

  // --- audit anti-absurdité : les conditions de chaque événement existaient ---
  const absurd = [];
  for (const e of chron) {
    const c = e.context || {};
    const b = c.buildings || [];
    if (e.family === 'caravane' && !b.includes('marche')) absurd.push('caravane sans marché');
    if (e.family === 'prix-marche' && !b.includes('marche')) absurd.push('prix sans marché');
    if (['charite-foi', 'sermon'].includes(e.family) && !b.includes('temple')) absurd.push(e.family + ' sans temple');
    if (['charite-foi', 'schisme', 'sermon', 'fete-foi'].includes(e.family) && !c.faith) absurd.push(e.family + ' sans foi');
    if (e.family === 'epidemie' && c.pop <= 60) absurd.push('épidémie sous 60 habitants');
    if (e.family === 'secheresse' && !['Été', 'Printemps'].includes(c.season)) absurd.push('sécheresse hors saison');
    if (e.family === 'crue' && c.season !== 'Printemps') absurd.push('crue hors printemps');
    if (e.family === 'hiver-rude' && c.season !== 'Hiver') absurd.push('hiver rude hors hiver');
    if (e.family === 'petition-taxes' && c.taxes < 30) absurd.push('pétition taxes sous 30 %');
    if (e.family === 'pollution-usine' && !b.includes('usine')) absurd.push('pollution sans usine');
    if (e.family === 'enfant-prodige' && !b.includes('ecole')) absurd.push('prodige sans école');
    if (e.family === 'etoiles' && !b.includes('universite')) absurd.push('étoiles sans université');
  }

  console.log(`\n=== ${name} ===`);
  console.log(`pop=${sim.pop} tier=${sim.tier.name} moral=${sim.avgMood?.toFixed(0)}% trésor=${Math.floor(sim.res.pieces)} révoltes=${sim.stats.revoltes}`);
  console.log(`événements=${chron.length} textes uniques=${unique} (${(unique / Math.max(1, chron.length) * 100).toFixed(1)} %) familles=${Object.keys(families).length} décisions=${decisions}`);
  console.log(`top familles : ${top}`);
  console.log(`absurdités : ${absurd.length ? absurd.join(' ; ') : 'aucune'}`);
  const samples = chron.filter(e => e.major).slice(-3);
  for (const e of samples) console.log(`  ★ [an ${e.year}] ${e.title} — ${e.text}`);
  return { sim, chron, unique, absurd, decisions };
}

const results = [
  play('A taxes hautes (45 %) + strict', 101, s => { s.laws.taxes = 45; s.laws.heuresTravail = 12; s.laws.liberteCulte = false; s.laws.immigration = 10; }, 0),
  play('B libéral (taxes 5 %, immigration ouverte)', 202, s => { s.laws.taxes = 5; s.laws.heuresTravail = 7; s.laws.immigration = 100; s.laws.aideSociale = 60; }, 1),
  play('C théocratie (religion d’État, rigueur)', 303, s => {
    s.foundFaith('Ordre du Soleil Levant', { compassion: 0.35, rigueur: 0.9, proselytisme: 0.95 });
    s.laws.religionEtat = true; s.laws.liberteCulte = false; s.laws.taxes = 20;
  }, 2),
  play('D équilibré + foi douce', 404, s => {
    s.foundFaith('Culte de l’Aube', { compassion: 0.85, rigueur: 0.2, proselytisme: 0.6 });
  }, 0),
];

let fail = false;
for (const r of results) {
  if (r.chron.length < 60) { console.error('ÉCHEC: trop peu d’événements sur 50 ans'); fail = true; }
  if (r.unique < r.chron.length * 0.97) { console.error('ÉCHEC: répétitions de textes'); fail = true; }
  if (r.absurd.length) { console.error('ÉCHEC: événements absurdes', r.absurd); fail = true; }
  if (r.decisions < 3) { console.error('ÉCHEC: trop peu de dilemmes'); fail = true; }
  if (r.sim.pop < 18) { console.error('ÉCHEC: extinction démographique'); fail = true; }
}
// Deux mondes différents ne doivent presque rien partager.
const [a, b] = [new Set(results[0].chron.map(e => e.text)), new Set(results[3].chron.map(e => e.text))];
const shared = [...a].filter(t => b.has(t)).length;
console.log(`\nTextes partagés entre le monde A et le monde D : ${shared}`);
if (shared > 2) { console.error('ÉCHEC: histoires trop semblables entre parties'); fail = true; }
console.log(fail ? 'ÉCHEC événements' : 'OK événements : variété, pertinence, dilemmes');
process.exit(fail ? 1 : 0);
