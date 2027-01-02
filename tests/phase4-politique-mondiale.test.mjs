// Phase 4 Politique mondiale — traités à clauses, guerres au sol,
// assemblée planétaire, âges d'or et décadences. Critères mesurés,
// migration d'ancienne sauvegarde, performance bornée.
import { Sim, TREATY_CLAUSES, RESOLUTIONS, CYCLE_PHASES } from '../src/sim.js';

let checks = 0;
const ok = (cond, msg) => { checks++; if (!cond) throw new Error('ÉCHEC: ' + msg); };

function richCity(seed = 'Kali-42') {
  const s = new Sim(seed);
  s.tierIdx = 4;
  for (const tech of ['agriculture', 'poterie', 'ecriture', 'monnaie', 'maconnerie',
    'medecine', 'education', 'ingenierie', 'navigation', 'imprimerie', 'vapeur', 'electricite'])
    s.techs.add(tech);
  Object.assign(s.res, { nourriture: 60000, bois: 30000, pierre: 30000,
    pieces: 60000, savoir: 20000, foi: 5000 });
  for (let i = 0; i < 90; i++) s.spawn(18 + i % 42);
  s.aggregatePop = 1800;
  for (const type of ['marche', 'marche', 'ecole', 'clinique', 'garde', 'garde', 'parc', 'temple', 'universite', 'aqueduc'])
    s.buildings.push({ type, x: 0.4 + s.buildings.length * 0.05, y: 0.4,
      variant: 0, construction: 0, totalDays: 0, bornDay: 0 });
  s._buildingVersion++;
  return s;
}

// ---------- 17. Traité à clauses multiples, effets, rupture ----------
{
  const s = richCity();
  const n = s.neighbors.find(x => !x.overseas);
  n.relation = 82; n.temperament = 'marchand';
  const clauses = ['commerce', 'passage', 'respect', 'mariage'];
  const plan = s.treatyPlan(n.id, clauses, 12);
  ok(plan.ok, 'plan de traité valide: ' + plan.reasons.join(' '));
  ok(plan.details.length === 4 && plan.details.every(d => d.cost && d.gain),
    'chaque clause affiche coût et gain');
  ok(plan.culture?.language, 'culture et langue du voisin lues');
  const pieces0 = s.res.pieces;
  const signed = s.signTreaty(n.id, clauses, 12);
  ok(signed.ok, `traité signé (score ${plan.score})`);
  ok(s.activeTreaties(n.id).length === 1, 'traité actif enregistré');
  ok(n.tradeDeal && s.hasTreatyClause(n.id, 'passage'), 'commerce et passage actifs');
  ok(s.res.pieces < pieces0, 'coût de signature payé');
  ok(signed.treaty.marriage?.spouseName || signed.treaty.marriage?.ceremonial,
    'mariage dynastique célébré entre lignées');
  const transport = s.transportPlan('capital', n.id, 'nourriture', 100);
  ok(transport.ok, 'convoi admis par la clause de passage: ' + transport.reasons.join(' '));
  ok(transport.risk <= 0.12, 'risque de convoi borné');
  const beforeMonthly = s.res.pieces;
  s.day += 30 - (s.day % 30);
  s.politicsTick();
  ok(s.res.pieces > beforeMonthly, 'revenu commercial mensuel du traité');
  const reputation0 = s.politics.reputation;
  const broken = s.breakTreaty(signed.treaty.id);
  ok(broken.ok && broken.severity > 5, 'rupture graduée');
  ok(s.politics.reputation < reputation0, 'réputation entamée par la rupture');
  ok(!s.hasTreatyClause(n.id, 'commerce') && !n.tradeDeal, 'clauses éteintes après rupture');
  ok(s.log.some(l => l.msg.includes('Rupture')), 'rupture racontée dans le journal');
}

// Refus, contre-proposition et proposition rivale.
{
  const s = richCity();
  const n = s.neighbors.find(x => !x.overseas);
  n.relation = -8; n.temperament = 'fier';
  const refused = s.signTreaty(n.id, ['tribut', 'protection'], 20);
  ok(!refused.ok && (refused.refused || refused.counterProposal || refused.reasons.length),
    'traité humiliant refusé ou contre-proposé');
  const m = s.neighbors.filter(x => !x.overseas)[1];
  m.relation = 55; m.temperament = 'marchand';
  const proposal = s.generateRivalProposal(m.id);
  ok(proposal && proposal.clauses.length >= 1, 'proposition rivale née de son tempérament');
  const accepted = s.acceptProposal(proposal.id);
  ok(accepted.ok && s.activeTreaties(m.id).length >= 1, 'proposition rivale acceptée et signée');
  ok(Object.keys(TREATY_CLAUSES).length === 7, 'sept clauses négociables');
}

// ---------- 19. Campagne visible, siège, paix négociée ----------
{
  const s = richCity();
  const n = s.neighbors.find(x => !x.overseas);
  n.pop = 260; n.relation = -20; n.temperament = 'fier';
  const plan = s.warPlan(s.neighbors.indexOf(n));
  ok(plan.ok, 'plan de campagne valide: ' + plan.reasons.join(' '));
  ok(plan.troops > 50 && plan.travelDays >= 4 && plan.km > 100,
    `armée levée (${plan.troops} combattants, ${plan.travelDays} jours de marche)`);
  const declared = s.declareWar(s.neighbors.indexOf(n));
  ok(declared.ok && declared.war.phase === 'marche', 'armée en marche');
  ok(declared.war.path.length >= 10, 'chemin de campagne géographique');
  const pos0 = s.armyPosition(declared.war).progress;
  s.day += Math.ceil(declared.war.travelDays / 2);
  const pos1 = s.armyPosition(declared.war).progress;
  ok(pos1 > pos0, `armée visible en déplacement (${Math.round(pos0 * 100)} % → ${Math.round(pos1 * 100)} %)`);
  s.day = declared.war.arriveDay;
  s.warTick();
  ok(declared.war.phase === 'siege', 'arrivée et début du siège');
  // Bataille mensuelle : pertes des deux côtés, siège qui avance ou recule.
  declared.war.troops *= 3;
  s.day += 30 - (s.day % 30);
  const losses0 = declared.war.losses;
  s.warTick();
  ok(declared.war.losses > losses0 || declared.war.enemyLosses > 0,
    'bataille coûteuse des deux côtés');
  ok(declared.war.supply > 0 && declared.war.morale > 0, 'ravitaillement et moral suivis');
  const peace = s.negotiatePeace({ force: true, tribute: 120 });
  ok(peace.ok && s.wars.length === 0, 'paix négociée, campagne terminée');
  ok(s.hasTreatyClause(n.id, 'nonAgression') && s.hasTreatyClause(n.id, 'respect'),
    'paix scellée par un traité');
  ok(s.politics.history.some(h => h.kind === 'paix'), 'paix dans l’historique politique');
}

// Annexions récupérables et occupation après siège gagné.
{
  const s = richCity();
  const n = s.neighbors.find(x => !x.overseas);
  n.pop = 90; n.relation = -30;
  const declared = s.declareWar(s.neighbors.indexOf(n));
  ok(declared.ok, 'campagne d’annexion déclarée');
  declared.war.phase = 'siege';
  declared.war.siegeProgress = 0.99;
  declared.war.troops = 4000;
  declared.war.enemyTroops = 30;
  declared.war.supply = 1; declared.war.morale = 0.95;
  s.day += 30 - (s.day % 30);
  s.warTick();
  ok(n.annexed && s.settlements.some(st => st.name === n.name),
    'ville annexée devient une implantation réelle');
  ok(s.cultureOf(s.settlements.find(st => st.name === n.name).id),
    'culture annexée conservée, pas effacée');
}

// ---------- 20. Assemblée, vote, sanctions ----------
{
  const s = richCity();
  for (const n of s.neighbors) n.relation = Math.max(n.relation, 48);
  ok(s.assemblyUnlocked(), 'assemblée débloquée à l’ère moderne');
  const seats = s.assemblySeats();
  ok(seats.length > 5 && seats[0].player && seats[0].share > 0,
    `sièges pondérés (${seats.length} délégations)`);
  const before = s.resolutionPlan('sante');
  ok(before.seats.length === seats.length, 'vote estimé délégation par délégation');
  const campaign = s.campaignResolution('sante');
  ok(campaign.ok && campaign.plan.yesPercent >= before.yesPercent,
    'campagne diplomatique améliore le soutien');
  const vote = s.proposeResolution('sante');
  ok(vote.ok && vote.passed, `résolution santé adoptée (${vote.record.yesPercent} %)`);
  ok(s.hasResolution('sante') && s.politicsEffects().health < 1,
    'effet sanitaire mondial actif');
  ok(Object.keys(RESOLUTIONS).length === 5, 'cinq résolutions proposables');
  const sanctionsVote = s.proposeResolution('sanctions');
  ok(sanctionsVote.ok, 'résolution de sanctions votée');
  if (sanctionsVote.passed) {
    s.imposeSanctions(2, 'test de conformité', 3);
    ok(s.politicsEffects().trade < 0.8, 'sanctions ralentissent le commerce');
    const comply = s.sanctionAction('conformer');
    ok(comply.ok && s.politics.assembly.sanctions.level === 1,
      'conformité allège les sanctions');
    const defy = s.sanctionAction('defier');
    ok(defy.ok && s.politics.assembly.sanctions.defied,
      'défiance possible avec conséquences');
  }
}

// ---------- 34. Âge d’or, décadence infléchie, renouveau ----------
{
  const s = richCity();
  s.avgMood = 82; s.unrest = 4; s.inequality = 0.12;
  s.people.educationPlaces.capital.literacy = 0.82;
  s.politics.cycle.phase = 'essor';
  s.politics.cycle.sinceDay = s.day - 360 * 3;
  s.updateCycle(false);
  ok(s.politics.cycle.phase === 'ageOr',
    `âge d’or atteint (score ${s.cycleIndicators().score})`);
  ok(s.politicsEffects().trade > 1 && s.politicsEffects().mood > 0,
    'bonus d’âge d’or mesurables');
  s.politics.cycle.sinceDay = s.day - 360 * 10;
  s.politics.cycle.corruption = 0.58;
  s.inequality = 0.72; s.unrest = 42; s.avgMood = 42;
  s.updateCycle(false);
  ok(s.politics.cycle.phase === 'maturite', 'âge d’or fatigué devient maturité');
  s.updateCycle(false);
  ok(s.politics.cycle.phase === 'decadence', 'corruption et inégalités mènent à la décadence');
  ok(s.politicsEffects().unrest > 0, 'décadence nourrit l’agitation');
  const corruption0 = s.politics.cycle.corruption;
  const reform = s.actOnCycle('reforme');
  ok(reform.ok && s.politics.cycle.corruption < corruption0,
    'réforme anti-corruption infléchit la courbe');
  s.politics.cycle.lastDecisionDay = -9999;
  const redistribution = s.actOnCycle('redistribution');
  ok(redistribution.ok && s.inequality < 0.72, 'redistribution réduit les inégalités');
  s.avgMood = 84; s.unrest = 3; s.inequality = 0.1;
  s.politics.cycle.corruption = 0.2;
  s.updateCycle(false);
  ok(['renouveau', 'ageOr', 'essor'].includes(s.politics.cycle.phase),
    `sortie de décadence par décision (${s.politics.cycle.phase})`);
  ok(Object.keys(CYCLE_PHASES).length === 6, 'six phases de cycle');
}

// ---------- Migration ancienne sauvegarde + aller-retour ----------
{
  const s = richCity();
  const n = s.neighbors.find(x => !x.overseas);
  n.tradeDeal = true; n.allied = true;
  s.wars = [{ neighbor: n.name, startDay: 0, progress: 0.4, losses: 12 }];
  const json = JSON.parse(s.serialize());
  delete json.politics; // sauvegarde d'avant Phase 4
  const restored = Sim.deserialize(JSON.stringify(json));
  ok(restored.activeTreaties(n.id).some(t => t.clauses.includes('commerce')),
    'ancien accord commercial converti en traité');
  ok(restored.activeTreaties(n.id).some(t => t.clauses.includes('protection')),
    'ancienne alliance convertie en protection');
  ok(restored.wars[0].armyName && restored.wars[0].path.length >= 2,
    'ancienne guerre enrichie en campagne au sol');
  ok(restored.politics.cycle.phase && restored.politics.reputation === 50,
    'cycle et réputation initialisés sans perte');
  const again = Sim.deserialize(restored.serialize());
  ok(again.activeTreaties().length === restored.activeTreaties().length,
    'aller-retour traités stable');
  ok(again.wars[0].neighborId === restored.wars[0].neighborId,
    'aller-retour campagne stable');
}

// ---------- Performance : 720 jours avec politique ----------
{
  const s = new Sim('Kali-42');
  for (let i = 0; i < 300; i++) s.spawn(5 + i % 60);
  const t0 = performance.now();
  for (let i = 0; i < 720; i++) s.tick();
  const ms = performance.now() - t0;
  ok(ms < 5000, `720 jours en ${Math.round(ms)} ms (< 5000)`);
  console.log(`Phase 4 : 720 jours politique en ${Math.round(ms)} ms`);
}

console.log(`Phase 4 Politique mondiale : ${checks} vérifications OK`);
