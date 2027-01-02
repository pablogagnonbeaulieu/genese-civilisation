// Phase 5 Économie profonde — marché mondial, monnaie/banque,
// chaînes de production, entreprises et magnats. Critères mesurés,
// migration d'ancienne sauvegarde, performance bornée.
import { Sim, MARKET_GOODS, PRODUCTION_CHAINS, COMPANY_SECTORS, BANK_ACTIONS } from '../src/sim.js';

let checks = 0;
const ok = (cond, msg) => { checks++; if (!cond) throw new Error('ÉCHEC: ' + msg); };

function richCity(seed = 'Kali-42') {
  const s = new Sim(seed);
  s.tierIdx = 4;
  for (const tech of ['agriculture', 'poterie', 'ecriture', 'monnaie', 'maconnerie',
    'medecine', 'education', 'ingenierie', 'navigation', 'imprimerie', 'vapeur', 'electricite'])
    s.techs.add(tech);
  Object.assign(s.res, { nourriture: 60000, bois: 30000, pierre: 30000,
    pieces: 60000, savoir: 20000, foi: 5000, minerai: 0, metal: 0, produits: 0 });
  for (let i = 0; i < 90; i++) s.spawn(18 + i % 42);
  s.aggregatePop = 1800;
  for (const type of ['marche', 'marche', 'ecole', 'clinique', 'garde', 'garde', 'parc',
    'temple', 'universite', 'aqueduc', 'mine', 'fonderie', 'atelier', 'usine', 'banque'])
    s.buildings.push({ type, x: 0.4 + s.buildings.length * 0.05, y: 0.4,
      variant: 0, construction: 0, totalDays: 0, bornDay: 0 });
  s._buildingVersion++;
  s.ensureEconomyState();
  s.updateMarket(true);
  return s;
}

// ---------- 21. Marché mondial : choc lointain, courbes, convois ----------
{
  const s = richCity();
  const n = s.neighbors.find(x => !x.overseas);
  n.relation = 82; n.temperament = 'marchand';
  const signed = s.signTreaty(n.id, ['commerce', 'passage'], 12);
  ok(signed.ok, 'traité commercial pour le marché');
  ok(Object.keys(MARKET_GOODS).length === 6, 'six biens au marché mondial');
  const food0 = s.economy.market.prices.nourriture;
  const metal0 = s.economy.market.prices.metal;
  s.imposeSanctions(2, 'test de choc de prix', 3);
  s.updateMarket(true);
  ok(s.economy.market.prices.nourriture > food0 * 1.08,
    `sanctions lointaines renchérissent la nourriture (${food0.toFixed(2)} → ${s.economy.market.prices.nourriture.toFixed(2)})`);
  ok(s.economy.market.prices.metal > metal0,
    'sanctions renchérissent aussi le métal');
  ok(s.economy.market.causes.some(c => c.includes('sanctions')),
    'cause du choc affichée');
  const shock = s.marketShock('produits', 1.65, 180, 'guerre lointaine sur les routes');
  ok(shock.ok && shock.after > shock.before * 1.18,
    `guerre lointaine mesurable sur les produits (${shock.before.toFixed(2)} → ${shock.after.toFixed(2)})`);
  // Courbe de prix : plusieurs relevés mensuels.
  for (let i = 0; i < 6; i++) { s.day += 30; s.updateMarket(true); }
  ok(s.economy.market.history.length >= 6, 'historique de prix pour les courbes');
  // Vente par convoi réel, payée à la livraison.
  s.res.produits = 500;
  const pieces0 = s.res.pieces;
  const sellPlan = s.marketTradePlan('vendre', 'produits', 180, n.id);
  ok(sellPlan.ok, 'plan de vente valide: ' + sellPlan.reasons.join(' '));
  ok(sellPlan.transport.days >= 2 && sellPlan.total > 0,
    `vente chiffrée (${sellPlan.total} pièces, convoi ${sellPlan.transport.days} jours)`);
  const sold = s.executeMarketTrade('vendre', 'produits', 180, n.id);
  ok(sold.ok && sold.transport.market?.side === 'vendre', 'convoi de vente lancé');
  ok(s.res.produits === 320, 'cargaison prélevée au départ');
  s.day = sold.transport.arriveDay;
  s.transportTick();
  ok(s.res.pieces > pieces0 - sellPlan.fee, 'vente payée à la livraison');
  ok(s.economy.market.trades[0].status === 'livré', 'ordre de marché livré');
  // Achat importé par convoi réel.
  const buyPlan = s.marketTradePlan('acheter', 'nourriture', 200, n.id);
  ok(buyPlan.ok, 'plan d’achat valide: ' + buyPlan.reasons.join(' '));
  const foodBefore = s.res.nourriture;
  const bought = s.executeMarketTrade('acheter', 'nourriture', 200, n.id);
  ok(bought.ok && bought.transport.fromId === n.id, 'convoi d’import lancé depuis le partenaire');
  s.day = bought.transport.arriveDay;
  s.transportTick();
  ok(s.res.nourriture > foodBefore, 'import livré au stock de la capitale');
}

// ---------- 22. Monnaie, banque, dette, union, krach borné ----------
{
  const s = richCity();
  ok(s.economy.currency.name && s.economy.currency.bankName,
    `monnaie nommée (${s.economy.currency.name}) et banque centrale`);
  ok(Object.keys(BANK_ACTIONS).length === 6, 'six décisions bancaires');
  const pieces0 = s.res.pieces;
  const inflation0 = s.economy.currency.inflation;
  const issued = s.actOnBank('emettre');
  ok(issued.ok && s.res.pieces > pieces0, 'émission monétaire alimente le trésor');
  for (let i = 0; i < 8; i++) { s.day += 30; s.financeTick(); }
  ok(s.economy.currency.inflation > inflation0 + 0.012,
    `inflation visible après émission (${Math.round(inflation0 * 1000) / 10} % → ${Math.round(s.economy.currency.inflation * 1000) / 10} %)`);
  const inflationPeak = s.economy.currency.inflation;
  s.economy.currency.actionDays = {};
  const tightened = s.actOnBank('resserrer');
  ok(tightened.ok && s.economy.currency.policyRate > 0.04, 'resserrement du crédit');
  s.setMonetaryPolicy({ policyRate: 0.11, reserveRatio: 0.34 }, { force: true });
  for (let i = 0; i < 14; i++) { s.day += 30; s.financeTick(); }
  ok(s.economy.currency.inflation < inflationPeak,
    `inflation maîtrisée par décision (${Math.round(s.economy.currency.inflation * 1000) / 10} %)`);
  const borrowed = s.borrowSovereign(900);
  ok(borrowed.ok && s.sovereignDebt() >= 900, 'dette souveraine enregistrée');
  ok(s.debtServiceMonthly() > 0, `service de la dette mesuré (${Math.round(s.debtServiceMonthly())} pièces/mois)`);
  const repaid = s.repayDebt(350);
  ok(repaid.ok && s.sovereignDebt() < borrowed.loan.balance + 1, 'remboursement partiel');
  const n = s.neighbors.find(x => !x.overseas);
  n.relation = 86; n.temperament = 'marchand';
  s.signTreaty(n.id, ['commerce', 'respect'], 15, { force: true });
  const lent = s.lendToNation(420, n.id);
  ok(lent.ok && s.economy.loans.some(l => l.kind === 'creance'), 'prêt entre nations');
  const unionPlan = s.currencyUnionPlan(n.id);
  ok(unionPlan.ok, 'plan d’union monétaire: ' + unionPlan.reasons.join(' '));
  const union = s.proposeCurrencyUnion(n.id);
  ok(union.ok && s.economy.currency.union.partners.includes(n.id),
    `monnaie unique adoptée par ${n.name} (${unionPlan.score}/100)`);
  // Krach : tension annoncée d'abord, jamais de surprise binaire.
  s.economy.crisis.phase = 'calme';
  s.economy.crisis.risk = 0.66;
  s.economy.currency.confidence = 34;
  s.economy.currency.inflation = 0.19;
  s.financeTick();
  ok(s.economy.crisis.phase === 'tension', 'tension financière annoncée avant le krach');
  s.day += 120;
  s.economy.crisis.risk = 0.96;
  s.financeTick();
  ok(['krach', 'tension'].includes(s.economy.crisis.phase), 'krach borné ou tension persistante');
  if (s.economy.crisis.phase === 'krach') {
    s.economy.currency.actionDays = {};
    const rescue = s.actOnBank('recapitaliser');
    ok(rescue.ok && s.economy.crisis.phase === 'reprise', 'recapitalisation relève le système');
  }
  ok(s.res.pieces >= 0 && s.pop > 0, 'aucun game over financier');
}

// ---------- 23. Chaîne mine → fonderie → usine → marché ----------
{
  const s = richCity();
  ok(Object.keys(PRODUCTION_CHAINS).length === 4, 'quatre étapes de chaîne');
  s.res.bois = 5000; s.res.pierre = 5000;
  s.res.minerai = 0; s.res.metal = 0; s.res.produits = 0;
  s.productionChainsTick();
  const status = s.chainStatus('capital');
  ok(status.output.minerai > 40, `extraction réelle (${Math.round(status.output.minerai)} minerai/mois)`);
  ok(status.output.metal > 20, `fonderie réelle (${Math.round(status.output.metal)} métal/mois)`);
  ok(status.output.produits > 25, `produits finis réels (${Math.round(status.output.produits)}/mois)`);
  ok(status.specialization.label, `spécialisation du lieu (${status.specialization.label})`);
  ok(status.stages.every(stage => stage.facilities > 0), 'chaque étape a ses bâtiments');
  // Goulot nommé quand un intrant manque.
  const s2 = richCity();
  s2.buildings = s2.buildings.filter(b => b.type !== 'mine' && b.type !== 'carriere');
  s2._buildingVersion++;
  s2.res.minerai = 0; s2.res.metal = 0; s2.res.bois = 5000; s2.res.pierre = 5000;
  s2.productionChainsTick();
  ok(/minerai|extraction/.test(s2.chainStatus('capital').bottleneck),
    `goulot nommé (${s2.chainStatus('capital').bottleneck})`);
  // La chaîne livre par convoi et se vend au marché.
  const n = s.neighbors.find(x => !x.overseas);
  n.relation = 80; n.temperament = 'marchand';
  s.signTreaty(n.id, ['commerce', 'passage'], 10);
  s.res.produits = Math.max(s.res.produits, 220);
  const sale = s.executeMarketTrade('vendre', 'produits', 160, n.id);
  ok(sale.ok, 'produits de la chaîne vendus par convoi');
  s.day = sale.transport.arriveDay;
  const pieces0 = s.res.pieces;
  s.transportTick();
  ok(s.res.pieces > pieces0, 'vente de la chaîne encaissée à la livraison');
}

// ---------- 24. Entreprise de notable, seuil, choix politique ----------
{
  const s = richCity();
  ok(Object.keys(COMPANY_SECTORS).length === 6, 'six secteurs de compagnies');
  const candidate = s.companyCandidate();
  ok(candidate?.agent, 'notable fondateur disponible');
  candidate.agent.wealth = 180;
  const founded = s.foundCompany({ player: true });
  ok(founded.ok, 'compagnie fondée: ' + (founded.reasons || []).join(' '));
  const company = founded.company;
  ok(company.name && company.employees >= 4 && company.wealth > 300,
    `${company.name} : ${company.employees} employés, ${Math.round(company.wealth)} pièces`);
  const wealth0 = company.wealth;
  for (let i = 0; i < 12; i++) { s.day += 30; s.productionChainsTick(); s.updateMarket(true); s.companiesTick(); }
  ok(company.revenueMonthly > 0, `revenu mensuel réel (${Math.round(company.revenueMonthly)} pièces)`);
  ok(company.wealth !== wealth0, 'fortune de la compagnie vivante');
  // Seuil de richesse : choix politique explicite.
  company.wealth = Math.max(4000, s.res.pieces * 1.05);
  company.influence = 0.52;
  s.economy.pendingCompanyChoice = null;
  s.economy.lastCompanyChoiceDay = -9999;
  s.companiesTick();
  ok(s.economy.pendingCompanyChoice?.companyId === company.id,
    'seuil de richesse déclenche un choix politique');
  ok(s.alerts().some(a => a.text.includes(company.name)), 'alerte magnat visible');
  const partnerPlan = s.companyActionPlan(company.id, 'partenariat');
  ok(partnerPlan.ok, 'partenariat chiffré: ' + partnerPlan.reasons.join(' '));
  const partnered = s.actOnCompany(company.id, 'partenariat');
  ok(partnered.ok && company.state === 'partenaire' && company.influence <= 0.34,
    'partenariat borne l’influence');
  ok(!s.economy.pendingCompanyChoice, 'choix politique tranché');
  // Prêt, taxe, nationalisation, faillite.
  company.lastActionDay = -9999;
  const loan = s.actOnCompany(company.id, 'pret');
  ok(loan.ok && company.debt > 0, 'prêt bancaire à la compagnie');
  company.lastActionDay = -9999;
  const taxed = s.actOnCompany(company.id, 'taxer');
  ok(taxed.ok && taxed.plan.gain > 0, 'taxe exceptionnelle encaissée');
  company.lastActionDay = -9999;
  s.res.pieces = 100000;
  const nationalized = s.actOnCompany(company.id, 'nationaliser');
  ok(nationalized.ok && company.state === 'nationalisee', 'nationalisation possible');
  const second = s.foundCompany({ force: true });
  if (second.ok) {
    second.company.wealth = -500;
    second.company.lossStreak = 7;
    s.companiesTick();
    ok(second.company.state === 'faillite', 'faillite bornée et racontée');
  }
}

// ---------- Migration ancienne sauvegarde + aller-retour ----------
{
  const s = richCity();
  const founded = s.foundCompany({ force: true });
  ok(founded.ok, 'compagnie avant migration');
  s.borrowSovereign(500);
  const json = JSON.parse(s.serialize());
  const restored = Sim.deserialize(JSON.stringify(json));
  ok(restored.economy.companies.length === s.economy.companies.length,
    'compagnies restaurées');
  ok(Math.abs(restored.sovereignDebt() - s.sovereignDebt()) < 1, 'dette restaurée');
  ok(restored.economy.currency.name === s.economy.currency.name, 'monnaie restaurée');
  delete json.economy; // sauvegarde d'avant Phase 5
  delete json.res.minerai; delete json.res.metal; delete json.res.produits;
  const migrated = Sim.deserialize(JSON.stringify(json));
  ok(migrated.economy.currency.name && migrated.economy.market.prices.produits > 0,
    'ancienne sauvegarde complétée sans perte');
  ok(migrated.res.minerai === 0 && migrated.res.produits === 0,
    'stocks intermédiaires initialisés');
  ok(migrated.chainStatus('capital').stages.length === 4,
    'chaînes relues depuis les bâtiments hérités');
  const again = Sim.deserialize(migrated.serialize());
  ok(again.economy.market.history.length >= 1, 'aller-retour marché stable');
}

// ---------- Performance : 720 jours avec économie ----------
{
  const s = new Sim('Kali-42');
  for (let i = 0; i < 300; i++) s.spawn(5 + i % 60);
  const t0 = performance.now();
  for (let i = 0; i < 720; i++) s.tick();
  const ms = performance.now() - t0;
  ok(ms < 5000, `720 jours en ${Math.round(ms)} ms (< 5000)`);
  console.log(`Phase 5 : 720 jours économie en ${Math.round(ms)} ms`);
}

console.log(`Phase 5 Économie profonde : ${checks} vérifications OK`);
