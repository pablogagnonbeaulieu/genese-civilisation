// Phase 3 Peuple — généalogie, cultures/langues, religions vivantes,
// éducation de masse, quêtes de personnages. Critères d'acceptation
// mesurés, migration d'ancienne sauvegarde, performance bornée.
import { Sim } from '../src/sim.js';

let checks = 0;
const ok = (cond, msg) => { checks++; if (!cond) throw new Error('ÉCHEC: ' + msg); };
const near = (a, b, eps = 1e-9) => Math.abs(a - b) <= eps;

// ---------- 11. Généalogie sur 3 générations ----------
{
  const s = new Sim('Kali-42');
  const [a, b] = s.agents;
  a.education = 9; b.education = 8; a.wealth = 120; a.role = 'maire';
  s.registerMarriage(a, b);
  const child = s.spawn(24, 'f', a.lineage, { parentIds: [a.id, b.id], lineage: a.lineage });
  const partner = s.spawn(25, 'm');
  const grand = s.spawn(2, null, child.lineage, { parentIds: [child.id, partner.id], lineage: child.lineage });
  ok(child.parents.includes(a.id) && child.parents.includes(b.id), 'parents enregistrés');
  ok(a.childrenIds.includes(child.id), 'enfant relié au parent');
  ok(grand.generation === a.generation + 2, `3 générations (${a.generation} → ${grand.generation})`);
  ok((child.inheritedTalents.genie || 0) > 0, 'talent hérité des parents éduqués');
  const tree = s.familyTree(grand.id, 3);
  ok(tree.parents.length === 2, 'arbre : 2 parents');
  ok(tree.parents[0].parents.length === 2, 'arbre : grands-parents navigables');
  ok(tree.lineageInfo?.motto, 'lignée nommée avec devise');
  const summary = s.lineageSummaries(10).find(l => l.name === a.lineage);
  ok(summary && summary.maxGeneration >= 3, 'dynastie visible, 3 générations');
  ok(summary.topAlliance, 'alliance de lignées par mariage');
  // Mort : archive, fortune et rôle transmis à l'enfant adulte.
  const wealthBefore = child.wealth;
  const heir = s.registerDeath(a);
  ok(s.personRecord(a.id)?.alive === false, 'défunt archivé, fiche conservée');
  ok(child.wealth > wealthBefore, 'fortune héritée');
  ok(heir?.id === child.id && child.role === 'maire', 'rôle hérité par l’enfant adulte');
  const treeAfter = s.familyTree(grand.id, 3);
  ok(treeAfter.parents[0].parents.some(p => p.alive === false), 'ancêtre décédé toujours dans l’arbre');
}

// ---------- 12. Culture distincte de colonie + interaction capitale ----------
{
  const s = new Sim('Kali-42');
  s.tierIdx = 4;
  for (const tech of ['agriculture', 'poterie', 'ecriture', 'monnaie', 'maconnerie',
    'medecine', 'education', 'ingenierie', 'navigation', 'imprimerie', 'vapeur', 'electricite'])
    s.techs.add(tech);
  Object.assign(s.res, { nourriture: 30000, bois: 30000, pierre: 30000,
    pieces: 30000, savoir: 5000, foi: 1000 });
  const cont = s.planet().continents.find(c => !c.capital && !c.isle);
  let site = null;
  for (let dlat = -0.55; dlat <= 0.55 && !site; dlat += 0.05)
    for (let dlon = -0.55; dlon <= 0.55; dlon += 0.05) {
      const plan = s.colonyPlan(cont.lat + dlat, cont.lon + dlon);
      if (plan.ok) { site = { lat: cont.lat + dlat, lon: cont.lon + dlon, plan }; break; }
    }
  ok(site, 'site de colonie trouvé');
  ok(s.launchExpedition(site.lat, site.lon, 'Nouvelle-Aube').ok, 'expédition lancée');
  for (let i = 0; i < site.plan.days + 5; i++) s.tick();
  const colony = s.settlements.find(st => st.name === 'Nouvelle-Aube');
  ok(colony, 'colonie fondée');
  const cap = s.cultureOf('capital');
  const col = s.cultureOf(colony.id);
  ok(col && col.language !== cap.language, `langue distincte (${cap.language} vs ${col.language})`);
  ok(col.name !== cap.name && col.traits.length === 2, 'culture nommée avec traits');
  ok(col.parentPlaceId === 'capital', 'culture fille de la capitale');
  const div0 = col.divergence;
  for (let i = 0; i < 360 * 6; i++) s.tick();
  ok(col.divergence > div0, `divergence croissante (${div0.toFixed(2)} → ${col.divergence.toFixed(2)})`);
  ok(col.tension >= 0 && col.tension <= 1, 'tension bornée');
  const fx = s.peopleEffects(colony.id);
  ok(Number.isFinite(fx.mood) && fx.savoir > 0.8 && fx.savoir < 1.3, 'effets culturels bornés');
  const tensionBefore = col.tension;
  ok(s.setCulturePolicy('autonomie'), 'politique culturelle autonomie');
  for (let i = 0; i < 360; i++) s.tick();
  ok(col.tension <= tensionBefore + 0.05, 'autonomie n’aggrave pas la tension');
  // Déterminisme : même graine, même culture capitale.
  const s2 = new Sim('Kali-42');
  ok(s2.cultureOf('capital').language === cap.language, 'culture déterministe par graine');
}

// ---------- 13. Religion née d'un prophète, politique, pèlerinage, schisme ----------
{
  const s = new Sim('Kali-42');
  for (let i = 0; i < 40; i++) s.spawn(20 + i % 30);
  const prophet = s.agents[3];
  prophet.trait = 'pieux';
  const religion = s.foundFaith('Voie des Marées', { compassion: 0.8, rigueur: 0.85, proselytisme: 0.9 },
    { founder: prophet, origin: 'prophète émergent' });
  ok(religion && religion.founderName === prophet.name, 'religion fondée par un prophète nommé');
  ok(s.people.religions.length === 1, 'religion enregistrée');
  ok((religion.adherents.capital || 0) > 0.1, 'adhérents à la capitale');
  ok(s.setReligionPolicy('etat') && s.laws.religionEtat, 'religion d’État par décision');
  ok(s.setReligionPolicy('tolerance') && s.laws.liberteCulte && !s.laws.religionEtat, 'tolérance par décision');
  // Temple + pèlerinage sur le territoire.
  s.buildings.push({ type: 'temple', x: 1, y: 1, variant: 0, construction: 0, totalDays: 0, bornDay: 0 });
  s.res.pieces = 5000; s.res.nourriture = 5000;
  const pilgrims0 = religion.pilgrims;
  const res = s.fundPilgrimage(religion.id);
  ok(res.ok && religion.pilgrims > pilgrims0, `pèlerinage organisé (${res.pilgrims} pèlerins)`);
  // Diffusion vers une colonie reliée + schisme conditionné.
  s.settlements.push({ id: 'implantation-test', type: 'colonie', name: 'Port-Lointain', pop: 600,
    lat: 0.4, lon: 1.2, continentId: 1, overseas: true, foundedDay: 0, level: 2,
    buildings: [{ type: 'temple', x: 0, y: 0, construction: 0 }], autoExport: true, mood: 60,
    stock: { nourriture: 500, bois: 100, pierre: 50, pieces: 100, savoir: 0, foi: 0 } });
  s.ensurePeopleState();
  s.people._ready = false; s.ensurePeopleState();
  s.ensureCultureEducation({ ...s.settlements.at(-1), kind: 'implantation' });
  s.cultureOf('implantation-test').divergence = 0.9;
  religion.adherents['implantation-test'] = 0.55;
  let schism = null;
  for (let i = 0; i < 60 && !schism; i++) {
    s.day += 30; s.peopleTick();
    schism = s.people.religions.find(r => r.parentId === religion.id);
  }
  ok(schism, 'schisme né dans la colonie divergente');
  ok(schism.adherents['implantation-test'] > 0.1, 'schisme enraciné localement');
  const fx = s.religionEffects('capital');
  ok(Number.isFinite(fx.mood) && Math.abs(fx.mood) < 8, 'effet moral religieux borné');
}

// ---------- 15. Alphabétisation mesurable avec investissement ----------
{
  const s = new Sim('Kali-42');
  s.techs.add('ecriture');
  const before = s.literacyOf('capital');
  s.res = { nourriture: 5000, bois: 5000, pierre: 5000, pieces: 5000, savoir: 5000, foi: 0 };
  const plan = s.educationActionPlan();
  ok(plan.ok, 'investissement éducation possible');
  ok(s.actOnEducation().ok && s.people.educationLevel === 1, 'niveau 1 investi');
  ok(s.actOnEducation().ok && s.laws.ecoleObligatoire, 'niveau 2 = école obligatoire');
  for (let i = 0; i < 12; i++) s.buildings.push({ type: 'ecole', x: i * 0.1, y: 0, variant: 0, construction: 0, totalDays: 0, bornDay: 0 });
  s.buildings.push({ type: 'universite', x: 1.5, y: 1.5, variant: 0, construction: 0, totalDays: 0, bornDay: 0 });
  for (let i = 0; i < 360 * 5; i++) s.tick();
  const after = s.literacyOf('capital');
  ok(after > before + 0.15, `alphabétisation en hausse (${Math.round(before * 100)} % → ${Math.round(after * 100)} %)`);
  ok(s.peopleEffects('capital').savoir > 1, 'effet recherche positif');
}

// ---------- 32. Quête acceptée, résolue, trace durable ----------
{
  const s = new Sim('Kali-42');
  for (let i = 0; i < 30; i++) s.spawn(18 + i);
  // Contexte réel : espèce protégée du continent capital.
  const species = s.ensureLivingState().species.find(sp => sp.continentId === 0);
  species.policy = 'protegee'; species.discovered = true;
  s.res = { nourriture: 8000, bois: 8000, pierre: 8000, pieces: 8000, savoir: 8000, foi: 100 };
  const quest = s.generateQuest('espece');
  ok(quest && quest.status === 'proposee', 'quête née du monde joué (espèce protégée)');
  ok(quest.text.includes(species.name) || quest.title.includes(species.name), 'texte personnalisé avec l’espèce');
  ok(quest.choices.length === 2, 'deux choix réels');
  const pieces0 = s.res.pieces;
  const acc = s.acceptQuest(quest.id, quest.choices[0].id);
  ok(acc.ok && quest.status === 'active', 'quête acceptée');
  ok(s.res.pieces < pieces0 || quest.choices[0].cost.pieces === undefined, 'coût payé');
  const chronicle0 = s.eventState?.chronicle?.length || 0;
  for (let i = 0; i < quest.duration + 35; i++) s.tick();
  ok(quest.status === 'terminee', 'quête résolue');
  ok(s.people.questHistory.some(q => q.id === quest.id && q.status === 'terminee'), 'trace dans l’historique');
  ok((s.eventState?.chronicle?.length || 0) > chronicle0
    || s.log.some(l => l.msg.includes(quest.agentName)), 'trace chronique ou journal');
  const lineage = s.people.lineages[quest.lineage];
  ok(lineage && lineage.questWins >= 1, 'prestige de lignée durable');
  // Refus et expiration.
  const q2 = s.generateQuest('lignee');
  if (q2) {
    ok(s.refuseQuest(q2.id) && q2.status === 'refusee', 'refus possible avec conséquence');
  }
  const q3 = s.generateQuest('education');
  if (q3) {
    s.day = Math.ceil((q3.expiresDay + 31) / 30) * 30;
    s.peopleTick();
    ok(q3.status === 'expiree', 'expiration sans réponse');
  }
}

// ---------- Migration ancienne sauvegarde + aller-retour ----------
{
  const s = new Sim('Kali-42');
  for (let i = 0; i < 720; i++) s.tick();
  s.foundFaith('Culte Ancien', { compassion: 0.6, rigueur: 0.4, proselytisme: 0.5 });
  const json = JSON.parse(s.serialize());
  delete json.people; // sauvegarde d'avant Phase 3
  for (const a of json.agents) { delete a.lineage; delete a.parents; delete a.childrenIds; }
  const restored = Sim.deserialize(JSON.stringify(json));
  ok(restored.agents.length === s.agents.length, 'aucun agent perdu');
  ok(restored.cultureOf('capital')?.language, 'culture complétée à la migration');
  ok(restored.people.religions.some(r => r.name === 'Culte Ancien'), 'foi ancienne convertie en religion');
  ok(restored.agents.every(a => a.lineage), 'lignées complétées');
  const again = Sim.deserialize(restored.serialize());
  ok(again.cultureOf('capital').language === restored.cultureOf('capital').language, 'aller-retour culture stable');
  ok(again.people.religions.length === restored.people.religions.length, 'aller-retour religions stable');
  ok(near(again.literacyOf('capital'), restored.literacyOf('capital'), 0.02), 'aller-retour alphabétisation');
}

// ---------- Performance : 720 jours avec peuple ----------
{
  const s = new Sim('Kali-42');
  for (let i = 0; i < 300; i++) s.spawn(5 + i % 60);
  const t0 = performance.now();
  for (let i = 0; i < 720; i++) s.tick();
  const ms = performance.now() - t0;
  ok(ms < 4000, `720 jours en ${Math.round(ms)} ms (< 4000)`);
  console.log(`Phase 3 : 720 jours peuple en ${Math.round(ms)} ms`);
}

console.log(`Phase 3 Peuple : ${checks} vérifications OK`);
