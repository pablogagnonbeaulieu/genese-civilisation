# 🌱 GENÈSE — De trois âmes à une planète

Simulation de civilisation **par agents** dans le navigateur. Tu fondes une colonie de
3 habitants au bord d'une rivière, et tu la guides — village, bourg, ville, cité,
nation, planète — en fixant les **taxes**, les **lois**, les **droits**, la **foi** et
les **technologies**. Tout le reste émerge du comportement des habitants.

## Jouer

Aucune installation, aucun build : sers le dossier en statique et ouvre `index.html`.

```bash
python3 -m http.server 8000
# puis http://localhost:8000
```

Compatible GitHub Pages tel quel (fichiers statiques, modules ES natifs).

## Les systèmes simulés

- **Agents individuels** (jusqu'à 1 600 simulés un par un, population agrégée au-delà) :
  âge, santé, moral, faim, énergie, vie sociale, quête de sens, métier, trait de
  caractère, foi, conjoint, enfants, richesse, éducation. Ils naissent, aiment,
  travaillent, tombent malades, vieillissent et meurent.
- **Économie émergente** : nourriture, bois, pierre, pièces, savoir, foi. Production
  par métier, saisons, sécheresses, stockage borné et pertes, revenu privé dont
  seul l'impôt nourrit le trésor, dépenses publiques réelles (entretien, aide
  sociale financée ou non, coût des services gratuits), évasion fiscale aux
  taux élevés, prix du marché selon la rareté, pollution industrielle.
- **Lois et droits configurables**, à effets réels et immédiats : taux de taxes,
  heures de travail, rationnement, liberté de culte, religion d'État, propriété
  privée, école obligatoire, santé gratuite, ouverture à l'immigration, protection
  de l'environnement. L'agitation monte avec l'oppression ; le crime et la révolte
  sont des issues réelles (une révolte force la baisse des taxes).
- **Religion** : fonde ta foi (nom, compassion, rigueur, prosélytisme) ou laisse un
  prophète émerger de la foule. Conversion par contact et par les temples, apostasie
  des sceptiques, fêtes de la foi, cohésion sociale.
- **Métiers et services** : agriculteurs, bûcherons, tailleurs, artisans, marchands,
  prêtres, enseignants, savants, soignants, gardes, ingénieurs, ouvriers…
  Attribution automatique pondérée avec socle alimentaire garanti.
- **Arbre technologique** : 15 technologies, du feu au programme spatial, chacune
  débloquant bâtiments et effets systémiques (monnaie → taxes efficaces, imprimerie →
  diffusion des idées et de la foi, médecine moderne → espérance de vie…).
- **Échelle croissante** : Colonie (3) → Village (25) → Bourg (100) → Ville (400) →
  Cité (1 500) → Nation (6 000) → Planète (25 000), avec barre de progression.
- **Événements procéduraux contextuels** (`src/events.js`) : aucune banque
  d'événements génériques. Chaque événement n'existe que si ses conditions
  sont réunies dans le monde joué (un marché construit, une loi en vigueur,
  une saison, une tension réelle), met en scène des habitants nommés de
  cette partie (métier, âge, trait, famille, foi) et laisse une trace en
  mémoire : réputations, rancunes entre familles, anniversaires des jalons
  et conséquences différées qui engendrent les événements suivants.
  Dilemmes à choix avec effets réels et différés (disette, réfugiés,
  schisme, crime organisé, trésor, forêt…), chronique consultable par
  année avec filtres. Mesuré sur 4 gouvernements × 50 ans : ~150-180
  événements par partie, 100 % de textes uniques, aucune absurdité
  contextuelle, histoires quasi disjointes d'une partie à l'autre.
- **Groupes d'intérêt** : paysans, artisans et marchands, clergé, savants, garde,
  libres-penseurs — membres réels, demandes explicites, satisfaction selon tes
  lois ; le camp le plus mécontent nourrit l'agitation et envoie des délégations.
- **Quartiers et voisins** : quartiers spatiaux nommés avec caractère dominant
  dès 250 habitants ; trois peuples voisins vivants (tempérament, spécialité,
  relations qui dérivent selon tes lois, dons, accords commerciaux, disputes
  de frontière en dilemmes).
- **Grands projets** : six merveilles (Phare, Grande Bibliothèque, Cathédrale,
  Palais du Conseil, Observatoire, Arche des Étoiles), chantiers de plusieurs
  années, effets permanents, monuments sur la carte.
- **Traditions fondatrices** : à chaque échelle, choisir 1 tradition parmi 3 (grenier commun, forêt sacrée, écoles ouvertes…) aux effets permanents. Pensées lisibles sur chaque habitant inspecté. Le directeur dramatique a pitié après deux crises rapprochées.
- **Constitution** à l'échelle Ville : République, Monarchie, Théocratie ou
  Commune libre — choix définitif aux effets systémiques. Ères affichées du
  feu au spatial, bilan annuel et fête des récoltes dans la Chronique,
  écran de victoire à l'unification planétaire.
- **Guidage** : chaîne d'objectifs un par un, conseiller contextuel avec
  alertes actionnables (cause, chiffres, correctif), prévisions dans le HUD
  (tendances, jours de réserve, flux du trésor), intensité du destin réglable.
- **Carte vivante et monde élargi** : monde 2×2 (4× la surface d'origine) avec
  vrai terrain procédural déterministe — mer et côte à l'ouest, lac au
  nord-est, rivière au sud, forêts, collines, roche et chaîne de montagnes,
  plaine fondatrice au centre. Chaque bâtiment a une **emprise au sol** :
  superposition impossible (validée dans la simulation, pas seulement
  l'interface), placement refusé dans l'eau et sur terrain interdit, sites
  de merveilles réservés, fantôme de placement vert/rouge avec la raison du
  refus. Caméra pan/zoom bornée, boutons tactiles, **mini-carte** cliquable,
  peuples voisins visibles sur la carte, quartiers nommés, saisons, cycle
  jour/nuit, routes en cache, fumée, inspection au clic.
- **Assets procéduraux détaillés** (`src/sprites.js`) : les 17 bâtiments et
  les 6 merveilles ont chacun une silhouette propre dessinée en code
  (toits, matériaux, fenêtres allumées, détails de métier : silo et champ
  labouré pour la ferme, grue pour la carrière, fusée pour le spatioport…),
  variantes et saisons (neige sur les toits, feuillages), arbres/pins/saules,
  rochers, buissons et habitants lisibles par métier. Sprites, terrain et
  routes sont rendus dans des **canvas hors écran en cache**, avec grille
  spatiale et culling hors viewport.
- **Audio procédural** WebAudio sans fichiers : construction, jalons, dilemmes,
  ambiance pentatonique clairsemée, bouton muet persistant.
- **Sauvegarde locale** automatique, export et import JSON, pause automatique
  quand l'onglet est caché, graphique population/moral. Les anciennes
  sauvegardes (monde 0..1) sont migrées automatiquement : la ville est
  translatée au centre du nouveau monde et les bâtiments superposés sont
  relocalisés proprement, sans perte.

## Architecture

```
index.html      page unique
DESIGN.md       système de design « Chronique vivante » (tokens + règles, format DESIGN.md)
AGENTS.md       notes pour les agents qui travaillent sur le dépôt
style.css       interface, implémentation des tokens de DESIGN.md
src/sim.js      moteur de simulation pur, déterministe et seedable (testable sous Node)
src/events.js   moteur d'événements procédural contextuel (mémoire du monde, dilemmes)
src/sprites.js  assets procéduraux : bâtiments, merveilles, décor, habitants
src/main.js     rendu canvas + interface (aucun framework)
tests/          tests d'équilibre et playtests automatisés
```

Le moteur est **sans DOM et sans dépendance** : `new Sim(seed)`, `sim.tick()` = 1 jour.
Cela permet de tester l'équilibre sur des décennies en quelques secondes.

## Tests

```bash
npm test                   # simulation + carte + playtest
node tests/map.test.mjs    # terrain, anti-superposition (spam 100×), migration de sauvegarde
node tests/balance.mjs 40  # équilibre : 3 graines × 4 gouvernements × 40 ans
node tests/events.test.mjs # événements : 4 gouvernements × 50 ans, variété et pertinence
```

Les choix de gouvernement ont des conséquences mesurables et différenciées :
un régime de taxes à 45 % stagne en petite colonie mécontente, un régime
libéral grandit vite avec un trésor tendu, une théocratie soude la population
autour de la foi, un régime équilibré prospère sans excès. Le test
d'événements (4 gouvernements × 50 ans) mesure la variété des histoires
racontées et l'absence d'événements impossibles dans leur monde.

## Ressources et licences

**Aucune ressource externe.** Aucune bibliothèque, aucun asset, aucun son tiers :
le rendu, les sprites procéduraux, le terrain et le bruit sont du code
original de ce dépôt. Choix délibéré après évaluation des options (Kenney,
OpenGameArt, itch.io, Three.js, etc.) : cohérence visuelle, bundle minuscule
(~60 Ko), performance mobile et licences sans aucune contrainte.

Code sous licence MIT (voir `LICENSE`).

## Pistes d'évolution

- Diplomatie approfondie : alliances formelles, mariages entre peuples, guerres
- Personnages historiques émergents (inventeurs, tyrans, saints) avec arcs de vie
- Lois constitutionnelles verrouillées par référendum
- Vue planète : carte du monde, provinces, climat global
- Commerce de ressources entre voisins à prix dynamiques
