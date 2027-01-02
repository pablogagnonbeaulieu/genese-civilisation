// Tests carte : monde élargi, terrain, anti-superposition, migration.
import { Sim, BUILDINGS, WONDERS, WORLD_W, WORLD_H, WORLD_CENTER, footprintOf, terrainAt } from '../src/sim.js';

let failures = 0;
const check = (name, cond, detail = '') => {
  console.log(`${cond ? '✓' : '✗ ÉCHEC'} ${name}${detail ? ' — ' + detail : ''}`);
  if (!cond) failures++;
};
const rich = sim => { sim.techs.add('maconnerie'); sim.res = { nourriture: 99999, bois: 99999, pierre: 99999, pieces: 99999, savoir: 99999, foi: 9999 }; return sim; };
const overlaps = (a, b) => {
  const fa = footprintOf(a.type), fb = footprintOf(b.type);
  return Math.abs(a.x - b.x) < (fa.w + fb.w) / 2 && Math.abs(a.y - b.y) < (fa.h + fb.h) / 2;
};
const anyOverlap = buildings => {
  for (let i = 0; i < buildings.length; i++)
    for (let j = i + 1; j < buildings.length; j++)
      if (overlaps(buildings[i], buildings[j])) return [buildings[i], buildings[j]];
  return null;
};

// --- monde et terrain ---
check('monde 2×2 (4× la surface)', WORLD_W === 2 && WORLD_H === 2);
for (const seed of [42, 1, 777, 9999, 31337]) {
  const types = new Set();
  for (let x = 0.02; x < 2; x += 0.04) for (let y = 0.02; y < 2; y += 0.04) types.add(terrainAt(x, y, seed).type);
  check(`terrain complet graine ${seed}`,
    ['eau', 'plage', 'plaine', 'foret', 'colline', 'roche', 'montagne'].every(t => types.has(t)),
    [...types].join(','));
  const sim = new Sim(seed);
  check(`départ jouable graine ${seed}`, sim.buildings.length === 3 && !anyOverlap(sim.buildings),
    sim.buildings.map(b => b.type).join(','));
}

// --- spam 100× au même endroit : exactement 1 accepté ---
{
  const sim = rich(new Sim(42));
  const spot = sim.findBuildSpot('maison');
  const before = { ...sim.res };
  const cost = sim.costOf('maison'); // coût réel avant construction, croissant ensuite
  let accepted = 0;
  for (let i = 0; i < 100; i++) if (sim.build('maison', spot.x, spot.y)) accepted++;
  check('spam 100× même endroit : 1 seul accepté', accepted === 1, `${accepted}/100`);
  check('aucun coût prélevé pour les 99 refus',
    sim.res.bois === before.bois - (cost.bois || 0) && sim.res.pierre === before.pierre - (cost.pierre || 0),
    `coût réel ${JSON.stringify(cost)} vs base ${JSON.stringify(BUILDINGS.maison.cost)}`);
  check('raison du refus explicite', sim.placementCheck('maison', spot.x, spot.y).code === 'occupe');
  // le chantier occupe déjà le sol, même s'il ne loge encore personne
  const chantier = sim.buildings[sim.buildings.length - 1];
  check('chantier en cours : emplacement occupé, pas encore compté comme logement',
    chantier.construction > 0 && sim.countB('maison') === 0 && sim.totalB('maison') === 1);
}

// --- chevauchement partiel refusé, adjacence avec respiration acceptée ---
{
  const sim = rich(new Sim(42));
  const spot = sim.findBuildSpot('maison');
  sim.build('maison', spot.x, spot.y);
  const f = footprintOf('maison');
  check('chevauchement partiel refusé', !sim.canPlace('maison', spot.x + f.w * 0.5, spot.y));
  // respiration logement-logement : 0,017 (plus large que le 0,012 générique,
  // pour des rues lisibles) — à 0,012 le voisin est encore refusé
  check('voisin logement à 0,012 refusé (respiration 0,017)',
    sim.placementCheck('maison', spot.x + f.w + 0.012, spot.y).code === 'occupe');
  const adjacent = { x: spot.x + f.w + 0.018, y: spot.y };
  if (sim.placementCheck('maison', adjacent.x, adjacent.y).code !== 'terrain')
    check('voisin adjacent (avec respiration) accepté', sim.canPlace('maison', adjacent.x, adjacent.y));
}

// --- eau, hors-carte, terrain interdit, merveilles réservées ---
{
  const sim = rich(new Sim(42));
  const water = sim.placementCheck('maison', 0.05, 1);
  check('mer refusée', !water.ok && water.code === 'terrain' && water.terrain === 'eau', water.reason);
  check('lac refusé', !sim.canPlace('maison', 1.52, 0.52));
  check('rivière refusée', !sim.canPlace('maison', 1.0, 1.44) || sim.terrainAt(1.0, 1.44).type !== 'eau');
  check('hors-carte refusé', sim.placementCheck('maison', -0.2, 1).code === 'hors-carte'
    && sim.placementCheck('maison', 2.2, 1).code === 'hors-carte');
  check('ferme en montagne refusée', !sim.canPlace('ferme', 1.8, 0.3));
  for (const w of WONDERS) {
    const c = sim.placementCheck('maison', w.x, w.y);
    check(`site réservé : ${w.name}`, !c.ok && c.code === 'merveille', c.reason);
  }
  // carrière : bienvenue en colline/roche
  let quarryOk = false;
  outer: for (let x = 0.1; x < 2; x += 0.03) for (let y = 0.1; y < 2; y += 0.03) {
    const t = sim.terrainAt(x, y).type;
    if ((t === 'colline' || t === 'roche') && sim.canPlace('carriere', x, y)) { quarryOk = true; break outer; }
  }
  check('carrière acceptée en colline/roche', quarryOk);
}

// --- croissance automatique : 220 bâtiments, zéro chevauchement ---
{
  const sim = rich(new Sim(777));
  for (const t of ['agriculture', 'poterie', 'ecriture', 'monnaie', 'maconnerie', 'medecine', 'education', 'ingenierie', 'imprimerie', 'vapeur', 'electricite', 'architectureExtreme', 'informatique', 'espace'])
    sim.techs.add(t);
  const types = Object.keys(BUILDINGS);
  let built = 0;
  for (let i = 0; i < 220; i++) if (sim.build(types[i % types.length], undefined, undefined, true)) built++;
  check('croissance automatique massive', built >= 200, `${built}/220 placés`);
  check('zéro chevauchement après croissance auto', !anyOverlap(sim.buildings));
  check('tous dans les bornes', sim.buildings.every(b => b.x > 0 && b.x < 2 && b.y > 0 && b.y < 2));
  check('aucun bâtiment terrestre dans l’eau (ville flottante exceptée)', sim.buildings.every(b => b.type === 'ville_flottante' ? ['eau', 'plage'].includes(sim.terrainAt(b.x, b.y).type) : sim.terrainAt(b.x, b.y).type !== 'eau'));
}

// --- grille spatiale ---
{
  const sim = rich(new Sim(42));
  const spot = sim.findBuildSpot('temple');
  sim.build('temple', spot.x, spot.y);
  check('buildingAt retrouve le bâtiment', sim.buildingAt(spot.x, spot.y)?.type === 'temple');
  check('buildingsNear voit les voisins', sim.buildingsNear(WORLD_CENTER.x, WORLD_CENTER.y, 0.3).length >= 3);
}

// --- migration : ancienne sauvegarde 0..1 avec 100 bâtiments superposés ---
{
  const sim = rich(new Sim(42));
  const data = JSON.parse(sim.serialize());
  delete data.worldVersion; delete data.worldSeed;
  data.buildings = [];
  for (let i = 0; i < 100; i++) data.buildings.push({ type: i % 5 === 0 ? 'ferme' : 'hutte', x: 0.5, y: 0.5 });
  data.agents = data.agents.map(a => ({ ...a, x: 0.5, y: 0.5, tx: 0.5, ty: 0.5 }));
  const migrated = Sim.deserialize(JSON.stringify(data));
  check('migration : aucun bâtiment perdu', migrated.buildings.length === 100, `${migrated.buildings.length}/100`);
  check('migration : zéro chevauchement', !anyOverlap(migrated.buildings));
  check('migration : coordonnées dans le nouveau monde',
    migrated.buildings.every(b => b.x > 0 && b.x < 2 && b.y > 0 && b.y < 2));
  check('migration : habitants translatés au centre',
    migrated.agents.every(a => Math.abs(a.x - 1) < 0.01 && Math.abs(a.y - 1) < 0.01));
  check('migration : rapport de relocalisation',
    migrated.worldVersion === 2 && migrated.migrationReport?.relocated >= 99,
    JSON.stringify(migrated.migrationReport));
  // aller-retour v2 : rien ne bouge
  const again = Sim.deserialize(migrated.serialize());
  check('aller-retour v2 stable', again.buildings.length === 100 && !anyOverlap(again.buildings)
    && again.buildings.every((b, i) => Math.abs(b.x - migrated.buildings[i].x) < 1e-9));
}

console.log(failures ? `\n${failures} ÉCHEC(S)` : '\nOK carte');
process.exit(failures ? 1 : 0);
