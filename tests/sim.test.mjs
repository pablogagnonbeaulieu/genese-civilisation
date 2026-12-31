// Tests simulation : mécaniques de la refonte progression/équilibre,
// arc lent mesuré (bot de tests/progression.mjs) et migration d'une
// sauvegarde géante type partie de Pablo (2026-12-30).
import { Sim, TIERS, TECHS, TALENTS } from '../src/sim.js';
import { play } from './progression.mjs';

let failures = 0;
const check = (name, cond, detail = '') => {
  console.log(`${cond ? '✓' : '✗ ÉCHEC'} ${name}${detail ? ' — ' + detail : ''}`);
  if (!cond) failures++;
};

// --- paliers à conditions : la population seule ne change pas d'échelle ---
{
  const sim = new Sim(42);
  sim.aggregatePop = 200; // 203 habitants, mais aucun grenier
  sim.checkTier();
  check('palier : pop sans institutions = toujours Colonie', sim.tierIdx === 0,
    sim.tierRequirements().map(r => `${r.label}:${r.ok}`).join(', '));
  sim.build('grenier'); // payé : chantier dans le temps, pas instantané
  // le grenier en chantier ne compte pas encore
  sim.checkTier();
  const enChantier = sim.tierIdx === 0;
  for (const b of sim.buildings) b.construction = 0;
  sim._buildingVersion++;
  sim.checkTier();
  check('palier : grenier en chantier ne débloque pas, achevé oui',
    enChantier && sim.tier.name === 'Village', sim.tier.name);
  check('paliers chiffrés', TIERS.map(t => t.pop).join('/') === '0/30/160/600/2400/10000/35000',
    TIERS.map(t => `${t.name} ${t.pop}`).join(', '));
}

// --- coûts croissants + difficultés ---
{
  const sim = new Sim(42);
  const c0 = sim.costOf('hutte').bois;
  for (let i = 0; i < 20; i++) sim.buildings.push({ type: 'hutte', x: 0.2, y: 0.2, construction: 0 });
  sim._buildingVersion++;
  const c20 = sim.costOf('hutte').bois;
  check('coût croissant anti-spam (hutte)', c20 > c0 * 2, `${c0} → ${c20} bois après 20 huttes`);
  const eq = sim.costOf('maison').bois;
  sim.setDifficulty('paisible'); const doux = sim.costOf('maison').bois;
  sim.setDifficulty('impitoyable'); const dur = sim.costOf('maison').bois;
  check('difficultés paisible < équilibré < impitoyable', doux < eq && eq < dur,
    `${doux} / ${eq} / ${dur}`);
}

// --- chantiers dans le temps : pas de logement instantané ---
{
  const sim = new Sim(42);
  sim.res.bois = 500;
  const housingAvant = sim.housing();
  const ok = sim.build('hutte');
  const chantier = sim.buildings[sim.buildings.length - 1];
  check('chantier : construction > 0, logement pas encore compté',
    ok && chantier.construction > 0 && sim.housing() === housingAvant,
    `construction=${chantier.construction}j`);
  for (let d = 0; d < 240 && chantier.construction > 0; d++) sim.tick();
  check('chantier : achevé après des semaines, logement +4',
    chantier.construction <= 0 && sim.housing() === housingAvant + 4);
  check('chantiers simultanés bornés', sim.maxSites() >= 2 && sim.maxSites() <= 6,
    `maxSites=${sim.maxSites()}`);
}

// --- quantités de construction automatique débloquées par échelle ---
{
  const sim = new Sim(42);
  check('quantités ×1 seul en Colonie',
    sim.quantityUnlocked(1) && !sim.quantityUnlocked(5) && sim.buildAuto('hutte', 5) === 0);
  sim.tierIdx = 2;
  check('quantités ×10 au Bourg, ×50 pas encore',
    sim.quantityUnlocked(10) && !sim.quantityUnlocked(50));
}

// --- plafonds de stockage : l'excédent se résorbe, pas d'effacement sec ---
{
  const sim = new Sim(42);
  sim.res.bois = 100000; sim.res.savoir = 100000; sim.res.pieces = 100000;
  sim.tick();
  check('plafonds : décroissance graduelle dès le premier jour',
    sim.res.bois < 100000 && sim.res.bois > sim.stockCap()
    && sim.res.savoir < 100000 && sim.res.savoir > sim.savoirCap(),
    `bois=${Math.round(sim.res.bois)} (plafond ${Math.round(sim.stockCap())})`);
}

// --- services et logement effectif ---
{
  const sim = new Sim(42);
  sim.aggregatePop = 500;
  const svc = sim.services();
  check('services : indice 0..1, logement effectif ≤ logement nominal',
    svc.index >= 0 && svc.index <= 1 && sim.effectiveHousing() <= sim.housing(),
    `index=${svc.index.toFixed(2)} eff=${sim.effectiveHousing()}/${sim.housing()}`);
  sim.res.nourriture = 0;
  check('alertes graduées : famine = niveau 3',
    sim.alerts().some(a => a.level === 3), sim.alerts().map(a => a.level).join(','));
}

// --- personnages d'exception ---
{
  const sim = new Sim(42);
  for (let i = 0; i < 40; i++) sim.spawn(20 + (i % 30));
  const top = sim.topTalents(50);
  check('topTalents : ≤50, triés, talents valides',
    top.length <= 50 && top.every((t, i) => TALENTS.includes(t.talent)
      && (i === 0 || top[i - 1].score >= t.score)),
    top.slice(0, 3).map(t => `${t.agent.name}:${t.talent} ${t.score}`).join(', '));
}

// --- arc de progression mesuré : 25 ans de bot équilibré ---
{
  const r = play({ seed: 42, years: 25 });
  console.log(`arc 25 ans : paliers=${JSON.stringify(r.tierYear)} pop=${r.pop} ${r.tier} `
    + `moral=${r.moral}% bâtiments=${r.batiments} techs=${r.techs.length} stocks=${JSON.stringify(r.res)}`);
  check('arc : Village entre les ans 3 et 14',
    r.tierYear.village >= 3 && r.tierYear.village <= 14, `an ${r.tierYear.village}`);
  check('arc : Bourg atteint en 25 ans, pas de Ville éclair',
    r.tierYear.bourg >= 10 && r.tierYear.bourg <= 25 && !r.tierYear.ville,
    `Bourg an ${r.tierYear.bourg}`);
  check('arc : population crédible à 25 ans', r.pop >= 200 && r.pop <= 1500, `pop=${r.pop}`);
  check('arc : aucun stock absurde',
    Object.values(r.res).every(v => v >= 0 && v < 200000), JSON.stringify(r.res));
}

// --- migration sauvegarde géante (partie de Pablo, 2026-12-30) ---
// An 51, Planète, 26 494 habitants, immeubles ×294, stocks absurdes
// (236 076 bois / 1 936 127 pièces / 66 994 973 savoir), nourriture 20.
// Ancienne sauvegarde : coordonnées 0..1 superposées, pas de worldVersion.
{
  const comp = { immeuble: 294, ferme: 6, parc: 4, marche: 2, ecole: 2, clinique: 2,
    garde: 2, aqueduc: 2, temple: 2, universite: 1, laboratoire: 1, theatre: 1,
    television: 1, entrepot: 2, grenier: 2, atelier: 2, usine: 1, bucheron: 2,
    carriere: 2, spatioport: 1 };
  const data = JSON.parse(new Sim(42).serialize());
  delete data.worldVersion;
  data.day = 50 * 360; data.tierIdx = 6; data.victory = true;
  data.techs = TECHS.map(t => t.id);
  data.res = { nourriture: 20, bois: 236076, pierre: 150000, pieces: 1936127,
    savoir: 66994973, foi: 50000 };
  data.buildings = [];
  let i = 0;
  for (const [type, n] of Object.entries(comp))
    for (let k = 0; k < n; k++, i++)
      data.buildings.push({ type, x: 0.42 + (i % 18) * 0.008, y: 0.42 + Math.floor(i / 18) * 0.008 });
  const base = data.agents[0];
  data.agents = Array.from({ length: 1200 }, (_, j) => ({ ...base, id: j + 1,
    age: 5 + (j % 70), x: 0.5, y: 0.5, tx: 0.5, ty: 0.5, partner: null }));
  data.aggregatePop = 26494 - 1200;
  data.nextId = 5000; data.regime = 'republique';
  const totalBat = data.buildings.length;

  const sim = Sim.deserialize(JSON.stringify(data));
  console.log(`migration géante : pop=${sim.pop} bâtiments=${sim.buildings.length}/${totalBat} `
    + `immeubles=${sim.totalB('immeuble')}/294 logement=${sim.housing()} effectif=${sim.effectiveHousing()} `
    + `services=${sim.services().index.toFixed(2)} rapport=${JSON.stringify(sim.migrationReport)}`);
  check('migration : aucun habitant perdu au chargement', sim.pop === 26494, `pop=${sim.pop}`);
  check('migration : stocks intacts au chargement (résorption ensuite, pas d’effacement)',
    sim.res.bois === 236076 && sim.res.pieces === 1936127 && sim.res.savoir === 66994973
    && sim.res.nourriture === 20);
  // BUG CONNU (sim, signalé 2026-12-30) : la réparation d'emplacement perd
  // des bâtiments quand la carte 2×2 est pleine sous les nouvelles emprises
  // (mesuré : 271/332 gardés, immeubles 255/294), aggravé par le cache
  // terrain de la graine 999 dans deserialize (voir sonde ci-dessous).
  // Quand la sim corrigera, ce check échouera : l'inverser alors en
  // « aucune perte » strict.
  check('migration : aucun bâtiment perdu à la réparation',
    sim.buildings.length === totalBat,
    `${sim.buildings.length}/${totalBat} gardés, immeubles ${sim.totalB('immeuble')}/294`);
  check('migration : alerte famine niveau 3 dès le chargement',
    sim.alerts().some(a => a.level === 3));

  const tickDays = days => {
    for (let d = 0; d < days; d++) {
      sim.tick();
      if (sim.pendingTradition) sim.chooseTradition(sim.pendingTradition.choices[0].id);
      if (sim.pendingEvent) sim.resolveEvent(sim.pendingEvent.choices[0].id);
    }
  };
  tickDays(7);
  check('migration : après 7 j, excédents encore massifs (graduel, pas sec)',
    sim.res.bois > 100000 && sim.res.savoir > 1000000,
    `bois=${Math.round(sim.res.bois)} savoir=${Math.round(sim.res.savoir)}`);
  tickDays(23);
  const pop30 = sim.pop;
  check('migration : reflux démographique graduel à 30 j (>85 % restants)',
    pop30 > 26494 * 0.85 && pop30 <= 26494, `pop=${pop30}`);
  tickDays(330); // 1 an après chargement
  console.log(`migration +1 an : pop=${sim.pop} bâtiments=${sim.buildings.length} `
    + `stocks=${JSON.stringify(Object.fromEntries(Object.entries(sim.res).map(([k, v]) => [k, Math.round(v)])))} `
    + `plafonds nourriture=${Math.round(sim.foodCap())} stock=${Math.round(sim.stockCap())} `
    + `trésor=${Math.round(sim.treasuryCap())} savoir=${Math.round(sim.savoirCap())}`);
  check('migration : après 1 an, stocks résorbés vers les plafonds',
    sim.res.bois < sim.stockCap() * 2 && sim.res.savoir < sim.savoirCap() * 3
    && sim.res.pieces < sim.treasuryCap() * 2,
    `bois=${Math.round(sim.res.bois)} pièces=${Math.round(sim.res.pieces)} savoir=${Math.round(sim.res.savoir)}`);
  check('migration : bâtiments stables après chargement',
    sim.buildings.length >= 240);
  tickDays(360); // 2 ans
  check('migration : après 2 ans, pas de crash ni NaN, cité encore debout',
    sim.pop > 26494 * 0.15 && sim.pop < 26494
    && Object.values(sim.res).every(v => Number.isFinite(v) && v >= 0),
    `pop=${sim.pop} moral=${Math.round(sim.avgMood ?? 0)} révoltes=${sim.stats.revoltes}`);
}

// --- sonde bug connu : cache terrain de deserialize ---
{
  const sim = Sim.deserialize(new Sim(42).serialize());
  let mismatch = 0, total = 0;
  for (let x = 0.05; x < 2; x += 0.05) for (let y = 0.05; y < 2; y += 0.05) {
    total++;
    if (sim.terrainTypeFast(x, y) !== sim.terrainAt(x, y).type) mismatch++;
  }
  // BUG CONNU (sim) : deserialize construit Sim(999), dont le cache terrain
  // (graine 999) survit à l'écrasement de worldSeed — la validation
  // d'emplacement d'une partie chargée juge donc un autre monde
  // (mesuré ~40 % de points discordants pour la graine 42).
  // Quand corrigé, ce check échouera : le remplacer par mismatch === 0.
  check('cache terrain cohérent avec la graine après deserialize',
    mismatch <= total * 0.05, `${mismatch}/${total} points discordants (bordures de grille)`);
}

console.log(failures ? `\n${failures} ÉCHEC(S) simulation` : '\nOK simulation');
process.exit(failures ? 1 : 0);
