// Gameplay : faveur divine et miracles, édits du règne, relèvement
// anti-soft-lock, migration des anciennes sauvegardes.
// Script Node autonome : assertions en français, exit 1 si échec.
import { Sim, BUILDINGS, MIRACLES, EDICTS } from '../src/sim.js';

let fail = 0;
function check(name, cond, detail = '') {
  if (cond) console.log(`OK   ${name}${detail ? ' — ' + detail : ''}`);
  else { console.error(`ÉCHEC ${name}${detail ? ' — ' + detail : ''}`); fail++; }
}
const tickN = (s, n) => { for (let i = 0; i < n; i++) s.tick(); };

// ---------- 1. Faveur : régénération et plafond ----------
{
  const s = new Sim(11);
  check('faveur de départ = 35', s.favor === 35, `favor=${s.favor}`);
  check('favorMax de base = 100', s.favorMax() === 100, `max=${s.favorMax()}`);
  s.favor = 0;
  tickN(s, 60);
  check('la faveur régénère avec le temps', s.favor > 2, `favor après 60 j=${s.favor.toFixed(2)}`);
  s.favor = 999;
  s.tick();
  check('la faveur ne dépasse jamais favorMax', s.favor <= s.favorMax(), `favor=${s.favor} max=${s.favorMax()}`);
  const before = s.favorMax();
  s.build('temple', undefined, undefined, true);
  check('un temple relève favorMax de 10', s.favorMax() === before + 10, `max=${s.favorMax()}`);
  s.foundFaith('Culte de l’Aube', { compassion: 0.8, rigueur: 0.2, proselytisme: 0.6 });
  check('une foi fondée relève favorMax de 15', s.favorMax() === before + 25, `max=${s.favorMax()}`);
}

// ---------- 2. Miracles : refus, effet mesurable, cooldown ----------
check('MIRACLES expose les 4 miracles attendus',
  ['pluie', 'inspiration', 'apaisement', 'caravane'].every(id =>
    MIRACLES[id] && MIRACLES[id].name && MIRACLES[id].icon && MIRACLES[id].desc
    && MIRACLES[id].cost > 0 && MIRACLES[id].cooldownDays > 0));
check('miracle inconnu refusé', new Sim(3).canCastMiracle('foudre').ok === false
  && new Sim(3).castMiracle('foudre').ok === false);

function miracleRefusEtCooldown(id, setup, effet) {
  const s = new Sim(21);
  setup(s);
  s.favor = MIRACLES[id].cost - 1;
  const refus = s.castMiracle(id);
  check(`${id} : refus si faveur insuffisante`, refus.ok === false && /Faveur insuffisante/.test(refus.reason), refus.reason);
  s.favor = 120;
  const avant = effet.mesure(s);
  const res = s.castMiracle(id);
  check(`${id} : cast accepté avec faveur suffisante`, res.ok === true && !!res.msg, res.msg || res.reason);
  check(`${id} : faveur dépensée`, Math.abs(s.favor - (120 - MIRACLES[id].cost)) < 0.001, `favor=${s.favor}`);
  effet.verifie(s, avant);
  s.favor = 120; // même pleine, la recharge bloque le second cast
  const second = s.castMiracle(id);
  check(`${id} : cooldown bloque le second cast`, second.ok === false && /Recharge/.test(second.reason), second.reason);
  check(`${id} : canCastMiracle annonce la recharge`, s.canCastMiracle(id).ok === false);
}

miracleRefusEtCooldown('pluie',
  s => { s.drought = 100; s.res.nourriture = 10; },
  {
    mesure: s => s.res.nourriture,
    verifie: (s, avant) => {
      check('pluie : nourriture gagnée (≥ 60)', s.res.nourriture >= avant + 60, `${avant} -> ${Math.round(s.res.nourriture)}`);
      check('pluie : sécheresse terminée', s.drought === 0);
      check('pluie : gain borné par le plafond ×1,15', s.res.nourriture <= s.foodCap() * 1.15);
    },
  });
{
  const s = new Sim(22);
  s.res.nourriture = s.foodCap() * 2; // stock hérité absurde : le miracle ne rajoute rien, ne retire rien
  const avant = s.res.nourriture;
  s.favor = 120;
  s.castMiracle('pluie');
  check('pluie : aucun gain au-delà du plafond, stock hérité intact', s.res.nourriture === avant);
}
miracleRefusEtCooldown('inspiration',
  s => { s.res.savoir = 0; s.startResearch('agriculture'); },
  {
    mesure: s => ({ savoir: s.res.savoir, progress: s.researchProgress }),
    verifie: (s, avant) => {
      check('inspiration : savoir gagné (≥ 40)', s.res.savoir >= avant.savoir + 40, `savoir=${Math.round(s.res.savoir)}`);
      check('inspiration : recherche en cours boostée (+30 % du coût)',
        Math.abs(s.researchProgress - (avant.progress + 45 * 0.3)) < 0.001,
        `progress=${s.researchProgress}`);
    },
  });
miracleRefusEtCooldown('apaisement',
  s => { s.unrest = 50; for (const a of s.agents) { a.sick = 5; a.mood = 50; } },
  {
    mesure: s => s.agents.filter(a => a.sick > 0).length,
    verifie: (s, maladesAvant) => {
      check('apaisement : agitation −22', s.unrest === 28, `unrest=${s.unrest}`);
      const maladesApres = s.agents.filter(a => a.sick > 0).length;
      check('apaisement : environ moitié des malades guéris',
        maladesApres <= Math.ceil(maladesAvant / 2), `${maladesAvant} -> ${maladesApres}`);
      check('apaisement : moral +5', s.agents.every(a => a.mood >= 55));
    },
  });
miracleRefusEtCooldown('caravane',
  s => {
    s.res.pieces = 0; s.res.nourriture = 0;
    s.neighbors.forEach((n, i) => { n.relation = 0; n.annexed = i === 0; });
  },
  {
    mesure: () => null,
    verifie: s => {
      check('caravane : pièces gagnées (≥ 50)', s.res.pieces >= 50, `pieces=${Math.round(s.res.pieces)}`);
      check('caravane : nourriture gagnée (≥ 40)', s.res.nourriture >= 40, `nourriture=${Math.round(s.res.nourriture)}`);
      check('caravane : relations +4 (voisins non annexés seulement)',
        s.neighbors[0].relation === 0 && s.neighbors.slice(1).every(n => n.relation === 4),
        s.neighbors.map(n => n.relation).join(','));
    },
  });

// ---------- 3. Édits du règne ----------
check('EDICTS expose les 3 édits attendus',
  ['accueil', 'rationAuto', 'entretien'].every(id => EDICTS[id]?.name && EDICTS[id]?.icon && EDICTS[id]?.desc));
{
  const s = new Sim(31);
  check('édits éteints par défaut',
    s.edicts.accueil === false && s.edicts.rationAuto === false && s.edicts.entretien === false);
  check('setEdict inconnu refusé', s.setEdict('dictature', true) === false);
  check('setEdict active puis éteint', s.setEdict('accueil', true) === true && s.edicts.accueil === true
    && s.setEdict('accueil', false) === true && s.edicts.accueil === false);
}
{ // accueil : contrepartie mesurable (tensions au-delà de 200 habitants)
  const s = new Sim(32);
  for (let i = 0; i < 210; i++) s.spawn(30);
  s.setEdict('accueil', true);
  tickN(s, 30);
  check('accueil : tensions accumulées à grande échelle (+0,01/jour)',
    s._accueilTension > 0.2, `tension=${s._accueilTension.toFixed(2)} pop=${s.pop}`);
}
{ // rationAuto : bascule selon les réserves
  const s = new Sim(33);
  s.setEdict('rationAuto', true);
  // Réserves forcées chaque jour : sinon la production d'une minuscule
  // colonie remplit les greniers avant le contrôle mensuel.
  for (let i = 0; i < 60; i++) { s.res.nourriture = 5; s.tick(); }
  check('rationAuto : rationnement activé sous 45 jours de réserves',
    s.laws.rationnement === true, `pop=${s.pop} nourriture=${Math.round(s.res.nourriture)}`);
  for (let i = 0; i < 60; i++) { s.res.nourriture = 5000; s.tick(); } // greniers pleins
  check('rationAuto : rationnement levé au-delà de 90 jours de réserves',
    s.laws.rationnement === false, `pop=${s.pop} nourriture=${Math.round(s.res.nourriture)}`);
}
{ // entretien : payé = services protégés en déficit ; impayé = pas de protection
  const s = new Sim(34);
  for (let i = 0; i < 400; i++) s.spawn(30);
  s.build('clinique', undefined, undefined, true);
  s.res.pieces = 10000;
  s.setEdict('entretien', true);
  s.tick();
  check('entretien : payé quand le trésor suit', s._entretienPaid === true,
    `coût/jour=${s._entretienCost?.toFixed(2)}`);
  s._deficit = true; // forcer le déficit pour mesurer l'effet sur les services
  const santeProtegee = s.services().sante;
  s.setEdict('entretien', false);
  const santeDegradee = s.services().sante;
  check('entretien : services presque non dégradés en déficit quand payé',
    santeProtegee > santeDegradee + 0.05,
    `santé protégée=${santeProtegee.toFixed(2)} dégradée=${santeDegradee.toFixed(2)}`);
  s.setEdict('entretien', true);
  s.laws.taxes = 0; s.res.pieces = 0; // trésor vide : l'édit ne peut pas payer
  s.tick();
  check('entretien : impayé si le trésor est vide (pas gratuit)', s._entretienPaid === false);
}

// ---------- 4. Sérialisation : ancienne sauvegarde et aller-retour ----------
{
  const s = new Sim(41);
  tickN(s, 400);
  const popAvant = s.pop, batimentsAvant = s.buildings.length;
  const d = JSON.parse(s.serialize());
  delete d.favor; delete d.miracleCooldowns; delete d.edicts;
  delete d.lastReliefDay; delete d.lastAbove14Day; // sauvegarde d'avant les miracles
  const chargee = Sim.deserialize(JSON.stringify(d));
  check('ancienne sauvegarde : faveur par défaut 35', chargee.favor === 35);
  check('ancienne sauvegarde : cooldowns vides',
    chargee._miracleCooldowns && Object.keys(chargee._miracleCooldowns).length === 0);
  check('ancienne sauvegarde : édits tous éteints',
    chargee.edicts.accueil === false && chargee.edicts.rationAuto === false && chargee.edicts.entretien === false);
  check('ancienne sauvegarde : population inchangée', chargee.pop === popAvant,
    `${popAvant} -> ${chargee.pop}`);
  check('ancienne sauvegarde : bâtiments inchangés', chargee.buildings.length === batimentsAvant);
  chargee.tick();
  check('ancienne sauvegarde : la partie repart sans casse', chargee.day === s.day + 1);
}
{
  const s = new Sim(42);
  s.favor = 120;
  s.castMiracle('pluie');
  s.setEdict('accueil', true);
  const chargee = Sim.deserialize(s.serialize());
  check('aller-retour : faveur conservée', Math.abs(chargee.favor - 90) < 0.001, `favor=${chargee.favor}`);
  check('aller-retour : cooldown conservé', chargee.canCastMiracle('pluie').ok === false);
  check('aller-retour : édit conservé', chargee.edicts.accueil === true && chargee.edicts.entretien === false);
}

// ---------- 5. Anti-soft-lock : régime extrême 35 ans ----------
// Même bot compétent que le playtest (il bâtit, il ne touche pas aux lois du
// régime, sauf rationnement d'urgence). Avant le relèvement : pop 5 à 35 ans,
// figée entre 3 et 6 (mesuré le 2026-12-30, graine 777).
const TECH_ORDER = ['agriculture', 'poterie', 'ecriture', 'monnaie', 'maconnerie',
  'medecine', 'education', 'ingenierie', 'imprimerie', 'vapeur', 'electricite',
  'medecineModerne', 'informatique', 'espace'];
function decide(s) {
  const foodDays = s.pop ? s.res.nourriture / (s.pop * 0.62) : 99;
  const room = s.effectiveHousing() - s.pop;
  const want = [];
  s.laws.rationnement = foodDays < 12;
  if (!s.totalB('carriere') && s.pop >= 10) want.push('carriere');
  if (!s.totalB('atelier') && s.pop >= 15) want.push('atelier');
  if (!s.totalB('temple') && s.pop >= 18 && s.res.pierre >= 40) want.push('temple');
  if (!s.totalB('parc') && s.pop >= 20) want.push('parc');
  if (!s.totalB('garde') && s.pop >= 25 && s.res.pierre >= 35) want.push('garde');
  if ((foodDays < 30 || s.countB('ferme') * BUILDINGS.ferme.jobs * 8.5 < s.pop * 1.18)
    && s.totalB('ferme') < s.pop / 14 + 3) want.push('ferme');
  if (room < Math.max(7, s.pop * 0.14) && foodDays > 22) want.push(s.has('maconnerie') ? 'maison' : 'hutte');
  for (const r of s.tierRequirements()) {
    if (r.ok) continue;
    const m = Object.keys(BUILDINGS).find(t => r.label.startsWith(BUILDINGS[t].name));
    if (m) want.push(m);
  }
  if (s.res.bois < 90 && s.totalB('bucheron') < s.pop / 25 + 2) want.push('bucheron');
  if (s.res.pierre < 120 && s.pop > 45 && s.totalB('carriere') < s.pop / 60 + 2) want.push('carriere');
  for (const type of want) if (s.canBuild(type) && s.build(type)) return;
}
{
  const s = new Sim(777);
  s.laws.taxes = 45; s.laws.heuresTravail = 12;
  s.laws.liberteCulte = false; s.laws.immigration = 10;
  let pop30 = null, relevements = 0, dernierRelevement = s._lastReliefDay;
  for (let day = 0; day < 360 * 35; day++) {
    if (day % 7 === 0) {
      if (!s.research)
        for (const id of TECH_ORDER) if (s.canResearch(id)) { s.startResearch(id); break; }
      decide(s);
    }
    s.tick();
    if (s._lastReliefDay !== dernierRelevement) { relevements++; dernierRelevement = s._lastReliefDay; }
    if (s.pendingTradition) s.chooseTradition(s.pendingTradition.choices[0].id);
    if (s.pendingEvent) s.resolveEvent(s.pendingEvent.choices[day % s.pendingEvent.choices.length].id);
    if (day === 360 * 30) pop30 = s.pop;
  }
  console.log(`Régime extrême 35 ans : pop an 30=${pop30}, pop an 35=${s.pop}, `
    + `relèvements=${relevements}, palier=${s.tier.name}, moral=${s.avgMood?.toFixed(0)}%`);
  check('anti-soft-lock : des errants sont venus relever la colonie', relevements >= 1,
    `${relevements} relèvement(s)`);
  check('anti-soft-lock : pop finale > 10 (avant : 5, figée)', s.pop > 10, `pop=${s.pop}`);
  check('anti-soft-lock : croissante sur les 5 dernières années ou > 18',
    s.pop > pop30 || s.pop > 18, `an30=${pop30} an35=${s.pop}`);
}

// ---------- 6. Sanity : bot spam logement 20 ans reste bas ----------
{
  const s = new Sim(777);
  for (let day = 0; day < 360 * 20; day++) {
    if (day % 7 === 0) {
      const type = s.has('maconnerie') ? 'maison' : 'hutte';
      if (s.canBuild(type)) s.build(type); // que du logement, rien d'autre
    }
    s.tick();
    if (s.pendingTradition) s.chooseTradition(s.pendingTradition.choices[0].id);
    if (s.pendingEvent) s.resolveEvent(s.pendingEvent.choices[day % s.pendingEvent.choices.length].id);
  }
  console.log(`Bot spam logement 20 ans : pop=${s.pop}, palier=${s.tier.name}, `
    + `bâtiments=${s.buildings.length}, moral=${s.avgMood?.toFixed(0)}%`);
  check('spam logement : reste Colonie ou Village bas à 20 ans',
    s.tierIdx <= 1 && s.pop < 160, `pop=${s.pop} palier=${s.tier.name}`);
}

console.log(fail ? `ÉCHEC gameplay : ${fail} assertion(s)` : 'OK gameplay : miracles, édits, relèvement, migration');
process.exit(fail ? 1 : 0);
