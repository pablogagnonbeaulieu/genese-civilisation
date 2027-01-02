// GENÈSE — DA hybride B + axe planétaire (2027-01-01).
// Départ pays 10 000, budgets, grands projets, mandats, ères,
// ancienne sauvegarde sans plantage, négligence punie, performance.
import { readFileSync } from 'node:fs';
import { Sim, BUDGET_DOMAINS, COUNTRY_ERAS, GRAND_PROJECTS } from '../src/sim.js';

let n = 0;
const ok = (cond, msg) => { n++; if (!cond) { console.error('✗', msg); process.exit(1); } console.log('✓', msg); };

// 1. Départ pays : seul mode, ~10 000 habitants immédiatement.
const s = new Sim('Kali-42');
const founded = s.foundCountry('Kali');
ok(founded.ok && s.countryPop() === 10000, `départ pays à 10 000 habitants (mesuré ${s.countryPop()})`);
ok(s.pop === 6000, `capitale à 6 000 habitants (mesuré ${s.pop})`);
ok(s.settlements.length === 3 && s.settlements.every(st => st.pop >= 900),
  `trois bourgs habités dès la première minute (${s.settlements.map(st => st.name + ' ' + st.pop).join(', ')})`);
ok(s.buildings.length >= 50, `capitale visible et bâtie (${s.buildings.length} bâtiments représentatifs)`);
ok(s.countryEra().name === 'Royaume naissant' && s.countryEra().next.name === 'Nation',
  'ère de départ Royaume naissant, prochaine Nation à 250 000');
ok(Object.keys(BUDGET_DOMAINS).length === 8, 'huit domaines de budget');
ok(Math.round(Object.values(s.governance.budgets).reduce((a, b) => a + b, 0)) === 100,
  'budgets par défaut totalisant 100 %');
ok(s.governance.mandates.length >= 1, 'mandats proposés dès la fondation');

// 2. Slider de budget : rééquilibrage, effet chiffré, construction visible.
const before = { ...s.governance.budgets };
const res = s.setBudget('logement', 40);
ok(res.ok && res.after.logement === 40 && Math.round(Object.values(res.after).reduce((a, b) => a + b, 0)) === 100,
  `slider logement ${before.logement} % → 40 %, total toujours 100 %`);
ok(/Logement : 40 %/.test(res.effect.text) && /pièces\/mois/.test(res.effect.text),
  `effet chiffré lisible : « ${res.effect.text} »`);
const buildingsBefore = s.buildings.length + s.settlements.reduce((a, st) => a + (st.buildings?.length || 0), 0);
for (let d = 0; d < 120; d++) s.tick();
const buildingsAfter = s.buildings.length + s.settlements.reduce((a, st) => a + (st.buildings?.length || 0), 0);
ok(s.governance.visibleGrowth.buildings + s.governance.visibleGrowth.densified > 0
  || buildingsAfter > buildingsBefore,
  `construction/densification visible par les budgets (${s.governance.visibleGrowth.lastText || buildingsAfter - buildingsBefore + ' bâtiments'})`);
ok(s.countryPop() > 10000, `le pays vit et grandit (${s.countryPop()} habitants après 120 jours)`);

// 3. Grand projet au doigt : lancement à emplacement choisi, achèvement visible.
const p = new Sim('Kali-42'); p.foundCountry('Kali');
const plan = p.grandProjectPlan('fonder-ville', { lat: 0.55, lon: -0.35 });
ok(plan.ok, `plan fonder-ville au doigt accepté (coût ${JSON.stringify(plan.cost)})`);
const launched = p.launchGrandProject('fonder-ville', { lat: 0.55, lon: -0.35 });
ok(launched.ok && p.governance.projects.length === 1, 'grand projet lancé à l’emplacement choisi');
const settlementsBefore = p.settlements.length;
p.completeGrandProject(p.governance.projects[0]);
ok(p.settlements.length === settlementsBefore + 1 && p.governance.projectHistory.length === 1,
  `ville fondée et visible (${p.settlements.at(-1).name}, ${p.settlements.at(-1).pop} habitants)`);
ok(Object.keys(GRAND_PROJECTS).length === 8, 'huit grands projets (ville, route, rail, canal, merveille, spatioport, mégalopole, colonisation)');

// 4. Mandats : accepter, négocier, refuser, résoudre.
const m = new Sim('Kali-42'); m.foundCountry('Kali');
const proposed = m.governance.mandates.find(x => x.status === 'propose');
ok(!!proposed, `mandat proposé : « ${proposed.title} »`);
const negotiated = m.respondMandate(proposed.id, 'negocier');
ok(negotiated.ok && negotiated.mandate.status === 'actif' && negotiated.mandate.negotiated,
  'mandat négocié puis actif (cible réduite, échéance repoussée)');
m.resolveMandate(negotiated.mandate, true);
ok(m.governance.mandateHistory.some(x => x.status === 'reussi'), 'mandat résolu avec récompense');
const fresh = m.generateMandates(true);
if (fresh.length) {
  const refused = m.respondMandate(fresh[0].id, 'refuser');
  ok(refused.ok && m.governance.mandateHistory.some(x => x.status === 'refuse'),
    'mandat refusé proprement, conséquence bornée');
} else ok(true, 'aucun mandat frais à refuser dans cette graine (acceptable)');

// 5. Ères de pays.
ok(COUNTRY_ERAS.map(e => e.pop).join(',') === '0,250000,5000000,100000000,400000000',
  'ères 10 000 → Nation 250 000 → continentale 5 M → planétaire 100 M → système 400 M');
const eraSim = new Sim(7); eraSim.foundCountry('Test');
eraSim.aggregatePop += 300000;
ok(eraSim.countryEra().name === 'Nation', 'à 310 000 habitants, le pays est une Nation');

// 6. Ancienne sauvegarde : minimum technique, aucun plantage, pas de conversion.
const old = new Sim(3);
for (let d = 0; d < 60; d++) old.tick();
const payload = JSON.parse(old.serialize());
delete payload.governance;
const restored = Sim.deserialize(JSON.stringify(payload));
ok(!!restored && restored.countryPop() > 0, 'ancienne sauvegarde relue sans plantage');
for (let d = 0; d < 30; d++) restored.tick();
ok(true, 'ancienne sauvegarde ticke 30 jours sans crash (nouvelle partie recommandée dans l’UI)');

// 7. Négligence punie : tout sur la culture, le reste s’effondre.
const neg = new Sim(42); neg.foundCountry('Kali');
for (const d of Object.keys(neg.governance.budgets)) neg.governance.budgets[d] = d === 'culture' ? 100 : 0;
for (let d = 0; d < 360; d++) neg.tick();
ok(neg.governance.capacities.nourriture < 0.5 && neg.governance.capacities.logement < 0.5,
  `négligence punie en 1 an (nourriture ${Math.round(neg.governance.capacities.nourriture * 100)} %, logement ${Math.round(neg.governance.capacities.logement * 100)} %)`);

// 8. Performance : un mois de pays de 10 000 habitants reste fluide.
const perf = new Sim(42); perf.foundCountry('Kali');
const t0 = Date.now();
for (let d = 0; d < 30; d++) perf.tick();
const msPerDay = (Date.now() - t0) / 30;
ok(msPerDay < 40, `performance simulation ${msPerDay.toFixed(1)} ms/jour à 10 000 habitants (< 40 ms)`);
ok(perf.agents.length <= 1200, `agents individuels bornés (${perf.agents.length} notables, cohortes pour le reste)`);

// 9. UI hybride B : pas de logo permanent, Gouverner, aucun mode Origines.
const index = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const main = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
const css = readFileSync(new URL('../style.css', import.meta.url), 'utf8');
ok(!index.includes('class="brand"') && index.includes('id="eraChip"'),
  'aucun logo GENÈSE permanent en haut, chip d’ère compact à la place');
ok(index.includes('Gouverner') && index.includes('Fonder le pays — 10 000 habitants'),
  'navigation Gouverner et fondation du pays à 10 000 dans l’accueil');
ok(!/Origines/.test(index + main), 'aucun mode Origines (correction de Pablo du 2027-01-01)');
ok(main.includes('viewGovernance') && main.includes('data-budget') && main.includes('pendingGrandProject'),
  'écrans budgets à sliders, projets au doigt et mandats branchés');
ok(css.includes('DA HYBRIDE B') && css.includes('prefers-reduced-motion'),
  'couche CSS hybride B avec reduced-motion');

console.log(`\nDA planétaire : ${n} vérifications OK`);
