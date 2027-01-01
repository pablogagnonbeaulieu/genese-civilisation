// Preuve du ressenti de progression (retour joueur du 2026-12-30) :
//  - un bot équilibré suit l'arc visé (Village 5-10, Bourg 15-25,
//    Ville 30-50, Cité 70-110, Nation 140+) ;
//  - un bot qui ne fait que spammer du logement plafonne et souffre ;
//  - 10 minutes à ×16 (≈ 51 ans de jeu) ne donnent pas une planète.
// Usage : node tests/progression.mjs [années]
import { Sim, BUILDINGS, TECHS } from '../src/sim.js';

const YEARS = +(process.argv[2] || 80);
const TECH_ORDER = ['agriculture', 'poterie', 'ecriture', 'monnaie', 'maconnerie',
  'medecine', 'education', 'ingenierie', 'imprimerie', 'vapeur', 'electricite',
  'medecineModerne', 'informatique', 'espace'];
const REGIMES = {
  equilibre: s => { s.foundFaith('Culte de l’Aube', { compassion: 0.8, rigueur: 0.2, proselytisme: 0.6 }); },
  liberal: s => { s.laws.taxes = 6; s.laws.heuresTravail = 7; s.laws.immigration = 85; s.laws.aideSociale = 45; },
  strict: s => { s.laws.taxes = 38; s.laws.heuresTravail = 11; s.laws.immigration = 15; s.laws.aideSociale = 5; },
};

function housingType(s) {
  if (s.pop >= 320 && s.has('ingenierie')) return 'immeuble';
  if (s.has('maconnerie')) return 'maison';
  return 'hutte';
}
function tryUpgrade(s) {
  const candidates = s.buildings.filter(b => (b.type === 'hutte' || b.type === 'maison') && s.canUpgrade(b));
  if (!candidates.length) return false;
  return s.upgradeBuilding(candidates[0]);
}

function balancedDecision(s) {
  // institutions vivantes : rôles, partis, implantations, quartiers-projets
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
  for (const id of ['phare', 'bibliotheque']) {
    if (s.canStartWonder(id) && s.res.pierre > 500) s.startWonder(id);
  }
  const svc = s.services();
  const foodDays = s.pop ? s.res.nourriture / (s.pop * 0.62) : 99;
  const farmJobs = s.countB('ferme') * BUILDINGS.ferme.jobs;
  const room = s.effectiveHousing() - s.pop;
  const cueilleurs = s._jobCounts?.cueilleur || 0;
  const adults = Math.max(1, s.agents.filter(a => a.age >= 14 && a.age < 70).length);
  const want = [];
  // crise alimentaire : rationner, acheter, ne bâtir que l'essentiel
  s.laws.rationnement = foodDays < 12;
  if (foodDays < 18) s.laws.immigration = Math.min(s.laws.immigration, 20);
  if (foodDays < 14 && s.res.pieces > 60) s.tradeResource(0, 'nourriture', 200);
  if (s.res.pierre < 70 && s.pop > 35 && !s.countB('carriere')) want.push('carriere');
  if ((foodDays < 30 || farmJobs * 8.5 < s.pop * 1.18) && s.countB('ferme') < s.pop / 14 + 3) want.push('ferme');
  if (room < Math.max(7, s.pop * 0.14) && foodDays > 22) want.push('__logement');
  // institutions du prochain palier
  const nextReq = s.tierRequirements();
  for (const r of nextReq) {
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
  if (s.res.nourriture > s.foodCap() * 0.9 && foodDays > 70 && s.countB('grenier') < s.pop / 450 + 1) want.push('grenier');
  if ((s.res.bois > s.stockCap() * 0.92 || s.res.pierre > s.stockCap() * 0.9) && s.has('monnaie') && s.countB('entrepot') < s.pop / 700 + 1) want.push('entrepot');
  if (s.res.bois < 90) want.push('bucheron');
  if (s.res.pierre < 120 && s.pop > 45) want.push('carriere');
  if (cueilleurs / adults > 0.42 && s.pop > 35) {
    want.push(s.has('monnaie') ? 'marche' : 'atelier', 'atelier', 'temple', 'carriere', 'bucheron');
  }
  if (!s.countB('temple') && s.pop > 55) want.push('temple');
  if (!s.countB('atelier') && s.pop > 45) want.push('atelier');
  if (s.has('imprimerie') && svc.culture < 0.7) want.push('universite');
  if (s.has('vapeur') && s.pop > 900 && s.countB('usine') < 3) want.push('usine');
  if (s.has('imprimerie') && !s.countB('laboratoire')) want.push('laboratoire');
  if (s.has('imprimerie') && s.pop > 700 && !s.countB('theatre')) want.push('theatre');
  if (s.has('electricite') && !s.countB('television')) want.push('television');
  const buildingBudget = 16 + s.pop * 0.34;
  if (s.day % 360 === 0 && s.pop > 200) s.laws.taxes = s.res.pieces < 250 ? Math.min(24, s.laws.taxes + 3) : Math.max(8, s.laws.taxes - 1);
  const treasuryTight = s.pop > 150 && s.res.pieces < 160 && (s._expenseDay || 0) > (s._taxDay || 0);
  for (const type of want) {
    if (s.buildings.length > buildingBudget && !['ferme', '__logement', 'clinique', 'ecole', 'parc', 'aqueduc', 'carriere', 'marche', 'atelier', 'temple', 'grenier', 'garde'].includes(type)) continue;
    if (foodDays < 16 && !['ferme','grenier','carriere'].includes(type)) continue;
    if (treasuryTight && !['ferme','carriere','bucheron','marche','atelier'].includes(type)) continue;
    if (type === '__logement') {
      if (tryUpgrade(s)) return;
      const ht = housingType(s);
      if (s.canBuild(ht) && s.build(ht)) return;
      continue;
    }
    if (s.canBuild(type) && s.build(type)) return;
  }
}

function spamDecision(s) {
  // Le joueur qui spamme les maisons : logement, logement, logement.
  if (tryUpgrade(s)) return;
  const ht = housingType(s);
  if (s.canBuild(ht)) { s.build(ht); return; }
  if (s.res.bois < 40 && s.canBuild('bucheron')) s.build('bucheron');
  if (s.res.pierre < 40 && s.canBuild('carriere')) s.build('carriere');
}

export function play({ seed = 42, regime = 'equilibre', difficulty = 'equilibre', years = YEARS, bot = 'equilibre' } = {}) {
  const s = new Sim(seed);
  s.setDifficulty(difficulty);
  if (bot === 'equilibre') REGIMES[regime](s);
  const tierYear = { colonie: 1 };
  const snapshots = [];
  const rivalSnapshots = [];
  const rivalSnapshot = an => {
    const near = s.neighbors.filter(n => !n.overseas && !n.annexed);
    const far = s.neighbors.filter(n => n.overseas && !n.annexed);
    const stat = list => ({
      count: list.length,
      medianPop: list.length ? [...list].sort((a, b) => a.pop - b.pop)[Math.floor(list.length / 2)].pop : 0,
      maxPop: Math.max(0, ...list.map(n => n.pop)),
      medianTechEra: list.length ? [...list].sort((a, b) => (a.techEra || 0) - (b.techEra || 0))[Math.floor(list.length / 2)].techEra || 0 : 0,
      maxTechEra: Math.max(0, ...list.map(n => n.techEra || 0)),
    });
    rivalSnapshots.push({ an, joueurPop: s.countryPop(), joueurTechs: s.techs.size,
      joueurEra: Math.max(...[...s.techs].map(id => TECHS.find(t => t.id === id)?.era || 0)),
      proches: stat(near), distants: stat(far) });
  };
  let famineDays = 0, peakPop = 0;
  for (let day = 0; day < 360 * years; day++) {
    if (day % 7 === 0) {
      if (!s.research) {
        for (const id of TECH_ORDER) if (s.canResearch(id)) { s.startResearch(id); break; }
      }
      if (bot === 'spam') spamDecision(s); else balancedDecision(s);
    }
    s.tick();
    if (s.pendingTradition) s.chooseTradition(s.pendingTradition.choices[0].id);
    if (s.pendingEvent) s.resolveEvent(s.pendingEvent.choices[day % s.pendingEvent.choices.length].id);
    if (s.famine) famineDays++;
    peakPop = Math.max(peakPop, s.pop);
    if (!(s.tier.id in tierYear)) tierYear[s.tier.id] = s.year();
    if ([5, 15, 30, 50].includes(s.year()) && day % 360 === 359) rivalSnapshot(s.year());
    if (day % (360 * 10) === 359) {
      snapshots.push({ an: s.year(), pop: s.pop, palier: s.tier.name,
        nourriture: Math.round(s.res.nourriture), bois: Math.round(s.res.bois),
        pierre: Math.round(s.res.pierre), pieces: Math.round(s.res.pieces),
        savoir: Math.round(s.res.savoir), batiments: s.buildings.length,
        moral: Math.round(s.avgMood ?? 0), techs: s.techs.size });
    }
  }
  return { seed, regime, difficulty, bot, years, pop: s.pop, peakPop, tier: s.tier.name,
    tierYear, rivalSnapshots, famineDays, moral: Math.round(s.avgMood ?? 0), unrest: Math.round(s.unrest),
    batiments: s.buildings.length, techs: [...s.techs], snapshots,
    res: Object.fromEntries(Object.entries(s.res).map(([k, v]) => [k, Math.round(v)])),
    services: Object.fromEntries(Object.entries(s.services()).map(([k, v]) => [k, +v.toFixed(2)])),
    revoltes: s.stats.revoltes, morts: s.stats.morts, migrants: s.stats.migrants,
    countryPop: Math.round(s.countryPop()),
    settlements: (s.settlements || []).map(st => ({ name: st.name, type: st.type,
      pop: Math.round(st.pop), level: st.level, buildings: (st.buildings || []).length,
      foodDays: s.settlementStats(st).foodDays, mood: Math.round(st.mood ?? 0) })),
    infrastructures: (s.infrastructures || []).length,
    transports: (s.transports || []).length };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const runs = [];
  for (const regime of ['equilibre', 'liberal', 'strict']) {
    const r = play({ seed: 42, regime });
    runs.push(r);
    console.log(`\n== Bot équilibré · ${regime} · ${YEARS} ans ==`);
    console.log(`paliers=${JSON.stringify(r.tierYear)} pop=${r.pop} (${r.tier}) moral=${r.moral}% bâtiments=${r.batiments} techs=${r.techs.length} famine=${r.famineDays}j révoltes=${r.revoltes}`);
    console.log('stocks finaux:', JSON.stringify(r.res), 'services:', JSON.stringify(r.services));
    for (const snap of r.snapshots) console.log(' ', JSON.stringify(snap));
  }
  const spam = play({ seed: 42, bot: 'spam', years: Math.min(YEARS, 40) });
  console.log(`\n== Bot SPAM logement · ${spam.years} ans ==`);
  console.log(`paliers=${JSON.stringify(spam.tierYear)} pop=${spam.pop} (pic ${spam.peakPop}, ${spam.tier}) moral=${spam.moral}% agitation=${spam.unrest}% bâtiments=${spam.batiments} famine=${spam.famineDays}j`);
  console.log('stocks finaux:', JSON.stringify(spam.res), 'services:', JSON.stringify(spam.services));
  // 10 minutes à ×16 : 1 jour = 0,5 s à ×1, donc 32 jours/s, ≈ 51 ans.
  const dixMin = play({ seed: 2026, years: 51 });
  console.log(`\n== Équivalent 10 min à ×16 (51 ans, graine 2026) ==`);
  console.log(`paliers=${JSON.stringify(dixMin.tierYear)} pop=${dixMin.pop} (${dixMin.tier}) techs=${dixMin.techs.length}/15`);

  // Assertions de l'arc visé (fourchettes larges, le ressenti d'abord)
  const eq = runs[0];
  const fail = [];
  if (!(eq.tierYear.village >= 3 && eq.tierYear.village <= 14)) fail.push(`Village an ${eq.tierYear.village} hors 3-14`);
  if (YEARS >= 40 && !(eq.tierYear.bourg >= 10 && eq.tierYear.bourg <= 32)) fail.push(`Bourg an ${eq.tierYear.bourg} hors 10-32`);
  if (YEARS >= 60 && !(eq.tierYear.ville >= 22 && eq.tierYear.ville <= 60)) fail.push(`Ville an ${eq.tierYear.ville} hors 22-60`);
  if (dixMin.tier === 'Planète' || dixMin.tier === 'Nation') fail.push(`10 min ×16 atteint ${dixMin.tier} : trop rapide`);
  if (spam.pop > eq.pop * 0.75 && spam.moral > 55) fail.push(`Spam logement trop efficace : pop ${spam.pop}, moral ${spam.moral}`);
  if (spam.famineDays < 60 && spam.moral > 60) fail.push('Spam logement ne souffre pas assez');
  for (const r of [...runs, spam, dixMin]) {
    for (const [k, v] of Object.entries(r.res)) if (v > 200000) fail.push(`stock absurde ${k}=${v} (${r.regime}/${r.bot})`);
  }
  if (fail.length) { console.error('\nÉCHEC progression :\n- ' + fail.join('\n- ')); process.exit(1); }
  console.log('\nOK progression : arc lent, spam puni, stocks crédibles.');
}
