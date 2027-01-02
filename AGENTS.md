# GENÈSE — notes pour agents

- **Design** : lire `DESIGN.md` avant de toucher à l'interface. Il contient
  les tokens (couleurs, typographie, rayons, espacements) et le sens des
  couleurs : vert pousse = croissance, or = décision, bleu rivière =
  information, braise = danger. Réutiliser les variables CSS de `style.css`,
  qui implémentent ces tokens ; ne pas inventer de valeurs en dur dans le JS
  sans les aligner sur `DESIGN.md`.
- **Zéro dépendance** : HTML/CSS/JS vanilla, modules ES, aucune librairie,
  aucune police web, aucun build step. Le jeu doit tourner tel quel sur
  GitHub Pages et hors ligne.
- **Simulation** : `src/sim.js` (moteur), `src/events.js` (événements
  procéduraux personnalisés au monde joué — jamais une banque fixe qui
  revient), `src/sprites.js` (assets procéduraux), `src/main.js` (rendu
  canvas + UI). Une passe de design ne touche pas à la logique de simulation.
- **Monde** : coordonnées 0..2 × 0..2 (`WORLD_W/H`), terrain déterministe
  par graine (`terrainAt`), emprise au sol par bâtiment (`footprintOf`).
  La validation d'emplacement vit dans la simulation (`placementCheck`) :
  zéro superposition, eau et terrains interdits refusés, sites de
  merveilles réservés. La recherche d'emplacement automatique utilise un
  RNG indépendant pour ne pas perturber démographie et événements.
- **Performance carte** : caches hors écran (terrain par saison, routes,
  sprites), grille spatiale, culling hors viewport, mini-carte throttlée.
  Le panneau se re-rend toutes les ~900 ms : aucune animation d'entrée sur
  les cartes.
- **Tests** : `npm test` (simulation + carte + playtest, ~20 s),
  `node tests/events.test.mjs` (4 gouvernements × 30 ans, ~30 s),
  `node tests/balance.mjs 20`, `node tests/progression.mjs` (long).
  Un run viable de 40 ans coûte ~15-35 s : ne pas allonger les tests
  courants sans mesurer. Tester aussi au format téléphone : c'est le
  format de jeu principal.
- **Sauvegarde** : localStorage du joueur ; ne jamais casser le format sans
  migration. `worldVersion` 2 = monde 2×2 ; les sauvegardes v1 sont
  translatées et réparées (`repairBuildingPlacement`).

## Règles d'équilibre à ne pas régresser (refonte 2026-12-30)

Retour joueur à l'origine : an 51, Planète, 26 494 habitants, immeubles ×294,
stocks absurdes, nourriture à 20 — « on spam les maisons, pas de challenge,
on ne sent pas la progression ». Les règles ci-dessous sont la réponse ;
toute modification de la sim doit les préserver ou les remplacer par mieux,
avec mesures (`tests/progression.mjs`, `tests/balance.mjs`).

- **Paliers à conditions** : Village 30, Bourg 160, Ville 600, Cité 2 400,
  Nation 10 000, Planète 35 000 habitants **plus** institutions, technologies
  (et constitution, merveille, accords selon le palier). La population seule
  ne change jamais d'échelle. Arc visé : Village an 5-10, Bourg 15-25,
  Ville 30-50, Cité 70-110, Nation 140+. 10 minutes à ×16 (≈51 ans) ne
  doivent donner ni Nation ni Planète.
- **Anti-spam** : coûts croissants par type (`costOf`, le 100e immeuble ne
  coûte pas comme le premier), chantiers dans le temps (`b.construction`,
  un bâtiment en chantier ne loge ni ne sert encore), chantiers simultanés
  bornés (`maxSites`), quantités ×5/×10/×50/×100 débloquées par échelle et
  développées comme des projets dans le temps, jamais instantanées.
- **Services et logement effectif** : `services()` donne la couverture par
  besoin (eau, santé, éducation, sécurité, commerce, vert, culture, foi) ;
  `effectiveHousing()` dégrade le logement nominal quand les services ne
  suivent pas. Densifier sans eau/santé/parcs doit faire mal (moral,
  maladies, départs), pas juste afficher un chiffre.
- **Plafonds de stockage** : nourriture, bois/pierre, trésor, savoir et foi
  sont plafonnés par les institutions qui les conservent ; l'excédent décroît
  graduellement chaque jour, il n'est ni accumulable à l'infini ni effacé
  d'un coup au chargement d'une vieille sauvegarde.
- **Technologies à prérequis et ères** : une ère se mérite à son échelle
  (`canResearch` exige `tierIdx >= era`), coûts croissants (45 → 48 000).
  Ne pas rouvrir l'arbre entier dès la colonie.
- **Événements procéduraux** : chaque famille a une garde `when(sim)` —
  sans ses conditions dans le monde joué, l'événement n'existe pas. Textes
  uniques, habitants nommés de la partie, mémoire (réputations, rancunes,
  anniversaires, conséquences différées). Audit anti-absurdité dans
  `tests/events.test.mjs` : l'étendre à toute nouvelle famille.
- **Pas de game over, alertes graduées** : on peut perdre un territoire, un
  trésor, des années — jamais la partie. `alerts()` niveaux 1-3 avant toute
  perte majeure ; reflux graduels (population, stocks), pas d'effondrement
  binaire. Attention au soft-lock connu : un régime oppressif dès la
  fondation étouffe la colonie sans mécanisme de relèvement (diagnostic
  dans `tests/events.test.mjs`) — ne pas l'aggraver.
- **Difficultés** : paisible / équilibré / impitoyable modulent coûts,
  consommation, croissance, entretien et intensité du destin. Les tester
  via `costOf` et les bots, pas au feeling.
- **Institutions vivantes** : quartiers-projets qui se développent dans le
  temps, implantations secondaires, top 50 des talents assignables
  (université, laboratoire, théâtre, télévision, parti, conseil), prodiges,
  prix, partis et élections, alliances et conquêtes bornées par des
  avertissements. Les personnages gardent une vie autonome.

## Architecture grande échelle : cohortes + notables (cible 100 M)

Vision de Pablo : carte immense dézoomable village → ville → pays →
continent → planète, mode planétaire à 100 000 000 d'habitants, plusieurs
planètes éventuellement. L'architecture qui doit y mener, à ne pas casser
en chemin :

- **Notables individuels** : un nombre borné d'agents complets (aujourd'hui
  `MAX_AGENTS = 1200`) — ceux qu'on inspecte, nomme, assigne, dont les
  événements racontent la vie. Le top 50 des talents en est la vitrine.
- **Cohortes statistiques** : le reste de la population en agrégats par
  âge/métier/quartier/implantation, avec production, consommation, naissances
  et mortalité calculées en flux, pas par individu. Aujourd'hui seul le
  compteur est agrégé (`aggregatePop`) et la production vient des seuls
  agents : c'est la limite mesurée à 26 494 habitants (famine structurelle,
  reflux). Toute montée en échelle doit d'abord agréger les flux.
- **Échelles emboîtées** : bâtiment → quartier → ville → implantation →
  pays → continent → planète. Chaque niveau agrège le précédent ; le rendu
  suit en LOD (voir `DESIGN.md`), la simulation aussi (tick agrégé loin du
  centre, détaillé près des notables).
- **Coût borné** : le prix d'un tick ne doit pas croître avec la population
  totale. Grille spatiale, caches, seuils d'agrégation explicites, et des
  tests de migration géante (`tests/sim.test.mjs`) qui mesurent le reflux
  au lieu de le découvrir en partie.

## Bugs connus encodés dans les tests

Deux checks « BUG CONNU » dans `tests/sim.test.mjs` échoueront quand la sim
sera corrigée — c'est voulu : les inverser alors en assertions strictes.

- `deserialize` construit `Sim(999)` : son cache terrain (graine 999) survit
  à l'écrasement de `worldSeed`, la validation d'emplacement d'une partie
  chargée juge un autre monde (~40 % de points discordants, graine 42).
- La réparation d'emplacement perd des bâtiments quand la carte est pleine
  sous les nouvelles emprises (ville géante : 271/332 gardés). Une ville de
  294 immeubles + institutions tient à peine, au packing optimal, sur la
  carte 2×2 : la grande carte et les cohortes sont la vraie réponse.

## Planète 3D, mobile au pouce, faveur (chantier 2026-12-30 soir)

- **Sphère** : `src/planet.js` est pur (aucun DOM) : projection
  orthographique, texture équirectangulaire procédurale, rendu pixel
  avec terminateur. `main.js` cache la texture par graine/saison et le
  rendu sphère par rotation arrondie (300 px en drag, 400 px au repos).
  Capital à lat 0,42 / lon −0,6 ; `globe.rot = 0,6` la centre.
  Échelles continent/planète = sphère ; dézoomer au minimum revient
  au pays. Tests : `tests/planet.test.mjs`.
- **Mobile** : navigation basse fixe + feuille à 3 hauteurs
  (`body.sheet-closed/full`, `setSheet`). Ne pas réintroduire de
  panneau en colonne sur mobile ni de mini-carte (accrochages).
  Cibles ≥ 48 px, safe-area respectée, sous-onglets collants.
- **Faveur/miracles/édits** : `MIRACLES`, `EDICTS`, `castMiracle`,
  `setEdict` dans `sim.js`, sérialisés avec défauts pour anciennes
  sauvegardes. Gains bornés par les plafonds. Tests :
  `tests/gameplay.test.mjs`. Relèvement anti-soft-lock : errants
  rejoignent une colonie étouffée (pop ≤ 14, après 2 ans, recharge
  2 ans) — l'oppression reste punie, jamais éternelle.

## Planète jouable (chantier 2026-12-31)

- **Géographie unique** : `src/world.js` (pur) génère continents,
  élévation, terrain lat/lon et villes mondiales par graine.
  `planet.js` (texture sphère), le sol des régions (`main.js`
  `regionTerrainCanvas`), les voisins distants et la colonisation
  (`sim.js` `colonyPlan`/`launchExpedition`) lisent ce même champ :
  ne jamais réintroduire de continent décoratif séparé.
- **Focus** : `main.js` `focus` = lieu lat/lon regardé par la carte
  locale 0..2 ; capitale par défaut, ⌂ y ramène. Zoom sphère =
  focal (`globeFocal`/`exitGlobeContinuous`), dézoom = sphère centrée
  sur le lieu regardé. Seuils : entrée sphère dès unit < 105, sortie
  dès que le zoom atteindrait Pays (globe.zoom > 1,18) — sinon le
  focus ne se déplace pas et on « téléporte » à la capitale.
- Cœur historique de la capitale fondu en alpha sur fond régional
  planétaire : aucun rectangle de carte locale ne doit réapparaître.
  Tests : `tests/planet-playable.test.mjs`.

## Graines, biomes rares, rivaux (2026-12-31)
- Graine texte libre (« Kali-42 ») : monde + RNG déterministes, lien
  `?graine=` préremplit l'accueil sans écraser de sauvegarde.
- 10 terres rares dans `RARE_BIOMES` (world.js), ~24 % des continents
  non-capitale, capitale jamais rare, effets gameplay réels +
  découverte chronique une seule fois. Ne pas régresser les
  fréquences ni rendre un biome rare purement cosmétique.
- Courbe rivale `rivalPace` : 22 % → 132 % du rythme plein entre
  l'an 5 et l'an 80+, différenciée par difficulté ; joueur compétent
  devant tôt, rivaux menaçants tard. Mesures dans docs/PLAN.md.

## Safe-area PWA (2026-12-31)
- `viewport-fit=cover` + `black-translucent` : en app installée, le jeu
  dessine sous la barre de statut. Tout élément ancré à un bord utilise
  les variables `--safe-top/right/bottom/left` (`env(safe-area-inset-*)`)
  de `style.css` — en-tête, modales, feuille, navigation, carte. Ne pas
  réintroduire de padding/offset fixe sur un bord sans l'inset.

## Territoire — Phase 1 feuille de route (2027-01-01)
- **Lieux stables** : capitale `capital`, implantations
  `implantation-N`, voisins par slug. `territoryPlaces()`,
  `placeById()`, `settlementById()` sont le registre ; ne pas
  réintroduire d'identité par nom seul dans les nouveaux systèmes.
- **Colonies réelles** : `buildings`, `stock`, `autoExport`, `mood`
  par implantation, sérialisés ; `ensureTerritoryState()` complète les
  anciennes sauvegardes sans perte (noyau hutte/hutte/ferme).
  Construction joueur via `buildAt/buildAutoAt` (coûts nationaux
  croissants, anti-superposition locale) ; développement organique
  `auto:true` payé par le stock local, exclu des coûts nationaux et
  des chantiers du joueur. Production locale → stock local → convois ;
  seules les taxes remontent directement. Ne pas retéléporter les
  contributions.
- **Infrastructures/transports** : `INFRASTRUCTURES`,
  `infrastructurePlan/buildInfrastructure/infrastructureEffects`,
  `TRANSPORT_MODES`, `transportPlan/launchTransport/transportTick`.
  Refus avec raisons, risque annoncé, perte ≤ 12 %, jamais de perte
  surprise majeure. Tracé UI automatique au grand cercle ; le moteur
  accepte `customPath` pour un futur tracé au doigt.
- **Frontières** : `territoryClaims()` (cache par jour/population/
  bâtiments/lignes), rendu local + sphère clippée, disputé = bord en
  tirets + alerte. Légende dans Monde → Territoire.
- Tests : `npm run test:phase1`. Phase 2 branchera épidémies sur les
  convois/lignes et catastrophes sur lignes/stocks locaux.

## Monde vivant — Phase 2 feuille de route (2027-01-01)
- **Module pur** : `src/living.js` définit espèces par biome/terre
  rare, chaînes de catastrophes, candidats géographiques et noms de
  maladies. `sim.js` possède l'état (`this.living`, sérialisé,
  `ensureLivingState()` complète les anciennes sauvegardes sans
  perte ; garde `_ready` obligatoire, régénérer la faune à chaque
  appel coûte 10× sur 720 jours). `main.js` dessine sol/Pays/sphère
  et la carte Monde → Monde vivant.
- **Faune** : politiques libre/protégée/domestiquée/chasse/
  réintroduction, rendements mensuels modestes en libre (sinon le
  spam logement ne souffre plus : famine 18 j mesurée avant
  correction, 491 j après). Ne pas regonfler les rendements passifs
  sans relancer `tests/progression.mjs`.
- **Catastrophes** : chaînes causales explicites, signes avant
  l'impact, dommages bornés stocks locaux + lignes (plancher d'état
  18 %), préparation/reconstruction par décision, aucun game over.
  Naissance naturelle rare (cooldown 1080 j, max 2 actives).
- **Santé** : propagation par convois exposés (risque annoncé dans
  `transportPlan`), lignes ouvertes et commerce de voisinage ;
  quarantaines lieu/ligne bloquent réellement les convois ;
  courbe de cas tous les 5 jours. Transmission calibrée pour
  croître sans soins et plier sous quarantaine/remède.
- Tests : `npm run test:phase2`. Phase 3 branchera peuple/cultures/
  religions sur les crises et espèces de cette phase.

## Peuple — Phase 3 feuille de route (2027-01-01)
- **Module pur** : `src/people.js` définit traits culturels,
  génération déterministe culture/langue/fête, devises de lignées,
  noms de religions et schismes, types de quêtes. `sim.js` possède
  l'état (`this.people`, sérialisé : lignées, archive des morts
  notables plafonnée 700, cultures, religions, éducation par lieu,
  quêtes + historique, politiques) ; `ensurePeopleState()` complète
  les anciennes sauvegardes (lignées depuis les noms, religion
  depuis `faith`) avec garde `_ready` — dans `deserialize`, remettre
  `_ready = false` avant l'appel. Tirages peuple sur RNG
  indépendant (`peopleRoll`) pour ne pas décaler la démographie.
- **Généalogie** : `spawn(..., { parentIds, lineage })` relie
  parents/enfants, talents hérités bornés ajoutés dans
  `talentScores`, `registerDeath` archive + transmet fortune et
  rôle à un enfant adulte (sinon vacance). `familyTree(id, 3)` et
  `lineageSummaries()` alimentent Peuple → Lignées ; la sélection
  de fiche ne doit pas être réinitialisée hors top 50.
- **Cultures/religions/éducation** : effets agrégés par
  `peopleEffects(placeId)`, toujours bornés (savoir ×~0,85-1,25,
  moral ±quelques points) — ne pas regonfler sans relancer
  `tests/progression.mjs` (spam doit rester Colonie). Alphabétisation
  réduit propagation/mortalité épidémiques Phase 2. Politiques
  culture (mélange/autonomie/assimilation) et religion
  (tolérance/État/laïcité) synchronisées avec les lois.
- **Quêtes** : candidates nées du monde joué uniquement, jamais de
  banque fixe ; deux choix chiffrés, coût payé à l'acceptation,
  trace chronique + historique à la résolution.
- Tests : `npm run test:phase3`. Phase 4 branchera politique
  mondiale sur cultures, religions et lignées.

## Politique mondiale — Phase 4 feuille de route (2027-01-01)
- **Module pur** : `src/politics.js` définit clauses de traités,
  résolutions, phases de cycle et noms procéduraux. `sim.js`
  possède l'état (`this.politics`, sérialisé : réputation, traités,
  propositions, assemblée, sanctions, cycle, historique) ;
  `ensurePoliticsState()` complète les anciennes sauvegardes
  (accord commercial → traité commerce, alliance → protection,
  guerre héritée enrichie en campagne) avec garde `_ready` — dans
  `deserialize`, remettre `_ready = false` avant l'appel. Tirages
  politique sur RNG indépendant (`politicsRoll`).
- **Traités** : `treatyPlan/signTreaty/breakTreaty`, acceptation
  55/42, contre-propositions stockées, effets via
  `politicsEffects()` bornés — ne pas regonfler sans relancer
  `tests/progression.mjs` (spam doit rester Colonie). Le mariage
  dynastique relie de vraies lignées Phase 3.
- **Guerres** : `warPlan/declareWar/warTick/negotiatePeace`,
  armée géoréférencée (`armyPosition`), batailles mensuelles en
  log borné ±0,85 d'avantage — un rapport écrasant ne doit pas
  annexer en un mois. Défaite récupérable, warnings gradués.
- **Assemblée/cycles** : votes pondérés, campagne avant scrutin,
  sanctions conformité/défiance ; cycle mesuré
  prospérité/culture/stabilité/éducation, décisions annuelles,
  effondrement partiel sans game over.
- Tests : `npm run test:phase4`. Phase 5 branchera économie
  profonde sur traités, sanctions, tributs et cycles.

## Économie profonde — Phase 5 feuille de route (2027-01-01)
- **Module pur** : `src/economy.js` définit biens du marché,
  chaînes, secteurs de compagnies, décisions bancaires et noms
  procéduraux monnaie/banque/compagnie. `sim.js` possède l'état
  (`this.economy`, sérialisé : marché prix/historique/chocs/ordres,
  monnaie, prêts, chaînes par lieu, compagnies, choix magnat en
  attente, crise) ; `ensureEconomyState()` complète les anciennes
  sauvegardes avec garde `_ready` — dans `deserialize`, remettre
  `_ready = false` avant l'appel. Tirages économie sur RNG
  indépendant (`economyRoll`). Attention : la méthode quotidienne
  s'appelle `economyDaily(workers)`, jamais `economy` (collision
  avec l'état).
- **Marché** : `updateMarket` mensuel, saut immédiat quand
  sanctions/guerres augmentent (`lastSanctionLevel/lastWarCount`),
  effets bornés via `economyEffects()` — ne pas regonfler sans
  relancer `tests/progression.mjs` (spam doit rester Colonie).
  Ordres par convois réels : `marketTradePlan/executeMarketTrade`,
  import voisin seulement avec `opts.marketImport`, vente payée à
  la livraison dans `transportTick` via `transport.market`.
- **Monnaie/banque** : inflation cible selon émission, taux,
  confiance, sanctions, guerre, dette ; risque de krach lissé par
  paliers (tension annoncée avant krach, jamais de surprise).
  Dette souveraine et créances dans `economy.loans` avec service
  mensuel ; monnaie unique par `proposeCurrencyUnion`.
- **Chaînes/compagnies** : stocks intermédiaires minerai/métal/
  produits par lieu (plafond ½ stockCap à la capitale), goulot
  prioritaire amont (extraction avant métal) ; influence des
  compagnies cumulative à décroissance lente, seuil magnat =
  richesse > trésor et influence > 34 %.
- Tests : `npm run test:phase5`. Phase 6 branchera futur sur
  compagnies, chaînes, banques et marché.

## Futur — Phase 6 feuille de route (2027-01-01)
- **Module pur** : `src/future.js` définit formes urbaines
  extrêmes, missions, niveaux/politiques IA, politiques
  transhumanistes, augmentations et système solaire déterministe
  par graine (angle d'or pour étaler les planètes). `sim.js`
  possède l'état (`this.future`, sérialisé : système, missions,
  complétées, satellites/station, planètes cartographiées,
  rivalité spatiale, IA, transhumanisme) ;
  `ensureFutureState()` complète les anciennes sauvegardes avec
  garde `_ready` — dans `deserialize`, remettre `_ready = false`
  avant l'appel. Tirages futur sur RNG indépendant
  (`futureRoll`). Effets bornés via `futureEffects()` — ne pas
  regonfler sans relancer `tests/progression.mjs`.
- **Urbanisme** : tour/dôme/souterraine/flottante sont de vrais
  bâtiments (logement, emplois, services, sprites, LOD) ;
  ville flottante = seule exception aquatique (test carte à
  jour). Énergie comptée dans `urbanEffects()`.
- **Espace** : colonies hors-planète = implantations
  `offworld` (zoom sol, construction, population du pays,
  contribution mensuelle contre ravitaillement dans
  `futureTick`). Ne jamais les traiter comme lieux terrestres :
  exclues de `territoryClaims`, refusées par
  `infrastructurePlan`/`transportPlan`, filtrées des marqueurs
  sphère et des voisins de région dans `main.js`. Échelle
  Système = `systemView` + `drawSolarSystem`, dézoom planète →
  système par bouton −/badge/segmented.
- **IA/transhumanisme** : dérive graduée avec dilemme avant
  crise bornée, jamais de game over ; augmentations sur agents
  (`augmentedYears`, vieillissement ralenti dans
  `ageAndHealth`), choix de société obligatoire avant toute
  augmentation, interdiction respectée.
- Tests : `npm run test:phase6`. Phase 7 branchera âme du jeu
  sur prophéties, mystères, arc 100 M et conseiller.

## Âme du jeu — Phase 7 feuille de route (2027-01-01, dernière)
- **Module pur** : `src/soul.js` définit familles de prophéties,
  paliers d'arc, vérités et étapes du mystère, noms procéduraux.
  `sim.js` possède l'état (`this.soul`, sérialisé : prophéties +
  historique, mystère, arc/mégalopoles/paliers, conseiller) ;
  `ensureSoulState()` complète les anciennes sauvegardes avec garde
  `_ready` — dans `deserialize`, remettre `_ready = false` avant
  l'appel. Tirages âme sur RNG indépendant (`soulRoll`).
- **Prophéties** : conditionnelles et datées, trois interprétations,
  moyen de déjouer explicite, issues accomplie/amortie/déjouée/
  dissipée, effets bornés — jamais de punition arbitraire déguisée
  en destin. Textes de chronique personnalisés avec l'état du monde.
- **Mystère** : déterministe par graine, 4 étapes avec prérequis,
  révélation publiée ou secrète, bonus borné via `soulEffects()`.
- **Arc 100 M** : mégalopoles-cohortes comptées dans `countryPop()`,
  croissance logistique bornée, dégradation services/nourriture sans
  entretien, taxes/industrie proportionnelles. Ne jamais simuler la
  population en agents ; coût mensuel borné par le nombre de
  mégalopoles (max 24).
- **Conseiller** : propositions depuis le pays réel, acceptation =
  vraie action existante, refus appris, jamais d'action sans accord.
- Tests : `npm run test:phase7` (58 vérifications, arc 100 M par bot).
  Feuille de route 28 points / 7 phases complétée — aucun nouveau
  chantier sans demande explicite de Pablo.

- **DA hybride B + axe planétaire (2027-01-01)** : départ unique pays
  10 000 habitants (`foundCountry`), gouverner par budgets (sliders,
  construction visible trimestrielle), grands projets (au doigt pour
  fonder-ville/colonisation) et mandats négociables ; ères Royaume
  naissant → Nation 250 k → continentale 5 M → planétaire 100 M →
  système 400 M. Aucun mode Origines, aucun achat individuel dans
  l'UI, aucun logo permanent. Module pur `src/governance.js`, état
  `sim.governance`, tests `npm run test:da-planetaire` (32).
