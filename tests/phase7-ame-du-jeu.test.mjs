// Phase 7 Âme du jeu — prophéties, mystère, arc 100 M, conseiller.
// Critères mesurés, migration d'ancienne sauvegarde, performance bornée.
import { Sim, PROPHECY_KINDS, ARC_MILESTONES, MYSTERY_STAGES } from '../src/sim.js';

let checks = 0;
const ok = (cond, msg) => { checks++; if (!cond) throw new Error('ÉCHEC: ' + msg); };

function matureCity(seed = 'Kali-42') {
  const s = new Sim(seed);
  s.tierIdx = 6;
  for (const tech of ['agriculture', 'poterie', 'ecriture', 'monnaie', 'maconnerie',
    'medecine', 'education', 'ingenierie', 'navigation', 'imprimerie', 'vapeur',
    'electricite', 'medecineModerne', 'architectureExtreme', 'informatique',
    'espace', 'propulsion', 'intelligenceArtificielle', 'biotechnologie'])
    s.techs.add(tech);
  Object.assign(s.res, { nourriture: 90000, bois: 60000, pierre: 60000,
    pieces: 400000, savoir: 60000, foi: 5000, minerai: 8000, metal: 8000, produits: 8000 });
  for (let i = 0; i < 160; i++) s.spawn(18 + i % 55);
  s.aggregatePop = 34840;
  for (const type of ['marche', 'ecole', 'clinique', 'garde', 'parc', 'temple',
    'universite', 'laboratoire', 'aqueduc', 'usine', 'usine', 'banque', 'spatioport',
    'tour_ciel', 'tour_ciel'])
    s.buildings.push({ type, x: 0.3 + s.buildings.length * 0.04, y: 0.3,
      variant: 0, construction: 0, totalDays: 0, bornDay: 0 });
  s._buildingVersion++;
  s.ensureSoulState();
  return s;
}

// ---------- 33. Prophéties conditionnelles ----------
{
  const s = matureCity();
  ok(Object.keys(PROPHECY_KINDS).length >= 8, 'familles de prophéties');
  // Famine annoncée, déjouée par la préparation.
  s.res.nourriture = s.pop * 8; // ~13 jours de réserves
  const consult = s.consultOracle({ kind: 'famine' });
  ok(consult.ok, 'oracle consulté: ' + (consult.reasons || []).join(' '));
  const pr = consult.prophecy;
  ok(pr.deadlineDay > s.day && pr.interpretations.length === 3,
    'échéance datée et trois interprétations');
  ok(s.alerts().some(a => a.text.includes('Prophétie')), 'alerte prophétie graduée');
  const food0 = s.res.nourriture;
  const resp = s.respondProphecy(pr.id, 'preparer');
  ok(resp.ok && pr.preparedness === 1, 'préparation financée');
  ok(s.res.nourriture > food0, 'préparation concrète : grain acheté');
  s.res.nourriture = s.pop * 120; // greniers pleins à l'échéance
  s.day = pr.deadlineDay;
  s.soulTick();
  ok(!s.soul.prophecies.length && s.soul.prophecyHistory[0].status === 'dejouee',
    `prophétie déjouée par l’action (${s.soul.prophecyHistory[0]?.status})`);
  // Prophétie accomplie mais amortie : condition vraie malgré préparation.
  s.soul.lastProphecyDay = -9999;
  s.unrest = 70;
  const c2 = s.consultOracle({ kind: 'revolte' });
  ok(c2.ok, 'seconde prophétie');
  ok(s.respondProphecy(c2.prophecy.id, 'preparer').ok, 'préparation révolte');
  s.unrest = 80; // la rue gronde encore à l'échéance
  s.day = c2.prophecy.deadlineDay;
  s.soulTick();
  ok(s.soul.prophecyHistory[0].status === 'amortie',
    `accomplie mais amortie (${s.soul.prophecyHistory[0]?.status})`);
  console.log(`prophéties : famine déjouée, révolte amortie, historique ${s.soul.prophecyHistory.length}`);
}

// ---------- 35. Mystère de la graine ----------
{
  const a = matureCity('Kali-42'), b = matureCity('Kali-42'), c = matureCity('Brume-777');
  ok(a.soul.mystery.title === b.soul.mystery.title, 'même graine = même mystère');
  ok(c.soul.mystery.title !== a.soul.mystery.title
    || c.soul.mystery.sites.join() !== a.soul.mystery.sites.join(),
    'graine différente = mystère différent');
  ok(MYSTERY_STAGES.length === 4, 'quatre étapes d’enquête');
  const research0 = a.soulEffects().research;
  for (let stage = 0; stage < 4; stage++) {
    const plan = a.mysteryPlan();
    ok(plan.ok, `étape ${stage + 1} prête: ` + plan.reasons.join(' '));
    const res = a.investigateMystery(stage === 3 ? 'publier' : undefined);
    ok(res.ok, `enquête étape ${stage + 1}`);
  }
  ok(a.soul.mystery.revealed && a.soul.mystery.publishChoice === 'publier',
    'révélation publiée');
  ok(a.soulEffects().research > research0 || a.soulEffects().food > 1
    || a.soulEffects().trade > 1, 'bonus durable de la révélation');
  ok(a.chronicle.some(e => e.title.includes('Révélation')), 'révélation en chronique');
  console.log(`mystère Kali-42 : ${a.soul.mystery.title}, bonus recherche ×${a.soulEffects().research.toFixed(3)}`);
}

// ---------- 46. Arc 100 millions prouvé par bot équilibré ----------
{
  const s = matureCity();
  ok(ARC_MILESTONES.at(-1).pop === 100000000, 'palier final 100 M');
  ok(s.countryPop() >= 35000, `départ Planète (${s.countryPop()})`);
  ok(s.megalopolisPlan().ok, 'mégalopole débloquée à l’échelle Planète');
  const t0 = Date.now();
  let months = 0, founded = 0, invests = 0;
  const startYear = s.year();
  while (s.countryPop() < 100000000 && months < 3600) {
    if (months % 12 === 0) {
      // Bot équilibré : fonder jusqu’à 8 mégalopoles, densifier avant
      // saturation, soutenir services et nourriture. Aucune injection :
      // taxes et industrie des cohortes financent la suite.
      if (s.soul.arc.megalopolises.length < 8 && s.megalopolisPlan().ok) {
        s.foundMegalopolis(); founded++;
      }
      for (const m of [...s.soul.arc.megalopolises]) {
        if (m.pop / m.capacity > 0.55 && s.arcInvestPlan('capacite', m.id).ok) {
          s.investArc('capacite', m.id); invests++;
        }
        if (m.services < 0.78 && s.arcInvestPlan('services', m.id).ok) {
          s.investArc('services', m.id); invests++;
        }
        if (m.foodSecurity < 0.78 && s.arcInvestPlan('nourriture', m.id).ok) {
          s.investArc('nourriture', m.id); invests++;
        }
      }
    }
    s.day += 30;
    s.arcTickMonth();
    months++;
  }
  const elapsed = Date.now() - t0;
  ok(s.countryPop() >= 100000000, `100 M atteints (${s.countryPop().toLocaleString('fr-CA')})`);
  ok(s.soul.arc.planetaryMode && s.victory, 'mode planétaire activé');
  ok(founded === 8 && invests > 100, `bot actif : ${founded} mégalopoles, ${invests} investissements`);
  const years = Math.round(months / 12);
  ok(years >= 80 && years <= 300, `arc long mais fini : ${years} ans depuis Planète`);
  for (const m of ARC_MILESTONES)
    ok(s.soul.arc.milestones[m.id], `palier ${m.name} daté`);
  ok(elapsed < 5000, `performance cohortes : ${elapsed} ms pour ${months} mois`);
  // Un mois à 100 M reste borné : cohortes, jamais d’agents.
  const t1 = Date.now();
  for (let i = 0; i < 120; i++) { s.day += 30; s.arcTickMonth(); }
  ok(Date.now() - t1 < 2000, `120 mois à 100 M en ${Date.now() - t1} ms`);
  ok(s.agents.length <= 1200, `agents bornés (${s.agents.length})`);
  console.log(`arc 100 M : ${s.countryPop().toLocaleString('fr-CA')} hab. en ${years} ans de bot ` +
    `(an ${startYear} → ${s.year()}), paliers ` +
    ARC_MILESTONES.map(m => `${m.name} an ${s.soul.arc.milestones[m.id].year}`).join(', ') +
    `, ${elapsed} ms`);
  // Spam sans services ni nourriture : la croissance planétaire cale.
  const spam = matureCity();
  spam.foundMegalopolis();
  const m0 = spam.soul.arc.megalopolises[0];
  m0.services = 0.3; m0.foodSecurity = 0.28; spam.unrest = 80;
  const spamRate = spam.arcGrowthRate(m0);
  const good = matureCity();
  good.foundMegalopolis();
  const goodRate = good.arcGrowthRate(good.soul.arc.megalopolises[0]);
  ok(spamRate < goodRate * 0.55,
    `négligence punie : ${(spamRate * 100).toFixed(1)} %/an contre ${(goodRate * 100).toFixed(1)} %/an gouverné`);
}

// ---------- 50. Ministre conseiller ----------
{
  const s = matureCity();
  s.res.nourriture = s.pop * 6; // réserves critiques
  const props = s.generateAdvisorProposals(true);
  ok(props.length >= 1, 'propositions générées depuis le pays réel');
  ok(s.advisorIdentity().length > 3, `conseiller nommé : ${s.advisorIdentity()}`);
  const grain = props.find(p => p.kind === 'grain') || props[0];
  const food0 = s.res.nourriture, pieces0 = s.res.pieces;
  const accepted = s.acceptAdvisorProposal(grain.id);
  ok(accepted.ok, 'conseil accepté: ' + (accepted.reasons || []).join(' '));
  if (grain.kind === 'grain') {
    ok(s.res.nourriture > food0 && s.res.pieces < pieces0,
      'effet annoncé produit : grain acheté contre pièces');
  }
  ok(s.soul.advisor.accepted === 1 && s.soul.advisor.history.length >= 1,
    'historique du conseiller');
  // Refus répétés : le conseiller apprend.
  for (let i = 0; i < 2; i++) {
    const fresh = s.generateAdvisorProposals(true);
    const target = fresh.find(p => p.kind === 'tresor') || fresh[0];
    if (!target) break;
    const kind = target.kind;
    const refused = s.refuseAdvisorProposal(target.id);
    ok(refused.ok, 'refus enregistré');
    if (i === 1) {
      const again = s.advisorCandidates().some(c => c.kind === kind);
      ok(!again || kind !== 'tresor', `apprentissage : ${kind} écarté après deux refus`);
    }
  }
  ok(s.soul.advisor.refused >= 1, 'refus comptés');
  console.log(`conseiller : ${s.advisorIdentity()}, acceptés ${s.soul.advisor.accepted}, refusés ${s.soul.advisor.refused}`);
}

// ---------- Migration + aller-retour + performance ----------
{
  const s = matureCity();
  s.consultOracle({ kind: 'ageor' });
  s.foundMegalopolis();
  s.generateAdvisorProposals(true);
  const json = s.serialize();
  const back = Sim.deserialize(json);
  ok(back.soul.mystery.title === s.soul.mystery.title, 'mystère conservé');
  ok(back.soul.arc.megalopolises.length === 1, 'mégalopole conservée');
  ok(back.countryPop() === s.countryPop(), 'population du pays conservée');
  // Ancienne sauvegarde sans soul : complétée sans perte.
  const old = JSON.parse(json);
  delete old.soul;
  const migrated = Sim.deserialize(JSON.stringify(old));
  ok(migrated.soul.mystery.title === s.soul.mystery.title,
    'mystère régénéré depuis la graine');
  ok(migrated.soul.arc.megalopolises.length === 0, 'aucune mégalopole inventée');
  ok(migrated.agents.length === s.agents.length, 'agents conservés en migration');
  // 720 jours avec âme du jeu active : coût borné.
  const t0 = Date.now();
  const run = new Sim('Kali-42');
  run.res.pieces += 400; run.res.foi += 100;
  for (let d = 0; d < 720; d++) run.tick();
  ok(Date.now() - t0 < 20000, `720 jours en ${Date.now() - t0} ms`);
  console.log(`migration sans perte, 720 jours en ${Date.now() - t0} ms`);
}

console.log(`Phase 7 Âme du jeu : ${checks} vérifications OK`);
