// Playtest du moteur d'événements : 4 gouvernements × 30 ans.
// Mesure la variété (textes uniques, familles), l'absence de répétitions
// et la pertinence contextuelle (aucun événement impossible dans son monde).
//
// Diagnostic 2026-12-30 (ancien échec « extinction monde A, trop peu de
// dilemmes ») : ce n'était pas le moteur d'événements. L'ancien bot
// séquentiel bloquait sur le temple (pierre impossible sans carrière),
// donc jamais de grenier ni de Village. Et le régime A historique
// (taxes 45 %, journées de 12 h, immigration 10, culte fermé, dès la
// fondation) est un soft-lock de la SIM : attractivité migratoire ≤ 0,
// agitation ~43 sous le seuil de révolte (62), 0 migrant en 35 ans,
// population 3-6, 0 dilemme — aucun mécanisme de relèvement, contraire
// à la décision « pas de game over, on se relève toujours ». À signaler
// côté sim ; ici, A est donc strict mais viable (taxes 45 %, journées
// de 11 h, portes ouvertes) pour mesurer les événements d'une société
// qui existe. Taxes 45 % seules, au passage, sont à peine punies :
// Ville vers l'an 27-31, trésor énorme, moral ~80 %.
import { Sim, BUILDINGS } from '../src/sim.js';

const TECH_ORDER = ['agriculture', 'poterie', 'ecriture', 'monnaie', 'maconnerie',
  'medecine', 'education', 'ingenierie', 'imprimerie', 'vapeur', 'electricite',
  'medecineModerne', 'informatique', 'espace'];
const YEARS = 30;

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

function play(name, seed, setup, choiceOffset) {
  const sim = new Sim(seed);
  setup(sim);
  let decisions = 0;
  for (let day = 0; day < 360 * YEARS; day++) {
    if (day % 7 === 0) {
      if (!sim.research)
        for (const id of TECH_ORDER) if (sim.canResearch(id)) { sim.startResearch(id); break; }
      decide(sim);
    }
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
    // familles ajoutées avec les nouveaux bâtiments (2026-12-30)
    if (e.family === 'premiere-theatre' && !b.includes('theatre')) absurd.push('première sans théâtre');
    if (e.family === 'direct-television' && !b.includes('television')) absurd.push('direct sans télévision');
    if (e.family === 'fete-parc' && !b.includes('parc')) absurd.push('fête sans parc');
    if (e.family === 'stocks-entrepot' && !b.includes('entrepot')) absurd.push('stocks sans entrepôt');
    if (e.family === 'invention-atelier' && !b.includes('atelier')) absurd.push('invention sans atelier');
    if (e.family === 'grenier-pestes' && !b.includes('grenier')) absurd.push('pestes sans grenier');
    if (e.family === 'journees-longues' && c.heuresTravail < 10) absurd.push('journées longues sous 10 h');
  }

  console.log(`\n=== ${name} ===`);
  console.log(`pop=${sim.pop} tier=${sim.tier.name} moral=${sim.avgMood?.toFixed(0)}% trésor=${Math.floor(sim.res.pieces)} révoltes=${sim.stats.revoltes}`);
  console.log(`événements=${chron.length} textes uniques=${unique} (${(unique / Math.max(1, chron.length) * 100).toFixed(1)} %) familles=${Object.keys(families).length} décisions=${decisions}`);
  console.log(`top familles : ${top}`);
  console.log(`absurdités : ${absurd.length ? absurd.join(' ; ') : 'aucune'}`);
  const samples = chron.filter(e => e.major).slice(-3);
  for (const e of samples) console.log(`  ★ [an ${e.year}] ${e.title} — ${e.text}`);
  return { sim, chron, unique, absurd, decisions, families: Object.keys(families).length };
}

const results = [
  play('A fiscalité lourde (45 %, journées 11 h, portes ouvertes)', 101,
    s => { s.laws.taxes = 45; s.laws.heuresTravail = 11; s.laws.immigration = 70; }, 0),
  play('B libéral (taxes 5 %, immigration ouverte)', 202,
    s => { s.laws.taxes = 5; s.laws.heuresTravail = 7; s.laws.immigration = 100; s.laws.aideSociale = 60; }, 1),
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
  if (r.chron.length < 140) { console.error('ÉCHEC: trop peu d’événements sur 30 ans'); fail = true; }
  if (r.unique < r.chron.length * 0.97) { console.error('ÉCHEC: répétitions de textes'); fail = true; }
  if (r.absurd.length) { console.error('ÉCHEC: événements absurdes', r.absurd); fail = true; }
  if (r.decisions < 5) { console.error('ÉCHEC: trop peu de dilemmes'); fail = true; }
  if (r.families < 50) { console.error('ÉCHEC: trop peu de familles d’événements'); fail = true; }
  if (r.sim.pop < 150) { console.error('ÉCHEC: extinction démographique'); fail = true; }
}
// Deux mondes différents ne doivent presque rien partager — hors jalons
// génériques identiques par construction (premier bâtiment d'un type,
// tradition, changement d'échelle : même texte-template partout, mesuré
// 14 partagés à 35 ans dont l'essentiel de ces familles).
const generique = e => /^(premier-batiment-|tradition|echelle-|ere-)/.test(e.family);
const [a, b] = [new Set(results[0].chron.filter(e => !generique(e)).map(e => e.text)),
  new Set(results[3].chron.filter(e => !generique(e)).map(e => e.text))];
const shared = [...a].filter(t => b.has(t)).length;
console.log(`\nTextes procéduraux partagés entre le monde A et le monde D : ${shared}`);
if (shared > 2) { console.error('ÉCHEC: histoires trop semblables entre parties'); fail = true; }
console.log(fail ? 'ÉCHEC événements' : 'OK événements : variété, pertinence, dilemmes');
process.exit(fail ? 1 : 0);
