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
  par métier, saisons, sécheresses, stockage et pertes, commerce, taxes réglables,
  aide sociale, entretien des services, pollution industrielle.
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
- **Carte vivante** : terrain procédural, rivière animée, saisons (neige hivernale),
  cycle jour/nuit, bâtiments pixel-art procéduraux aux fenêtres éclairées, habitants
  qui se déplacent entre maison et travail, fumée d'usine.
- **Sauvegarde locale** automatique, export JSON, chronique de la civilisation,
  graphique population/moral, fiches d'habitants.

## Architecture

```
index.html      page unique
style.css       interface (sombre, moderne, responsive)
src/sim.js      moteur de simulation pur, déterministe et seedable (testable sous Node)
src/events.js   moteur d'événements procédural contextuel (mémoire du monde, dilemmes)
src/main.js     rendu canvas + interface (aucun framework)
tests/          tests d'équilibre et playtests automatisés
```

Le moteur est **sans DOM et sans dépendance** : `new Sim(seed)`, `sim.tick()` = 1 jour.
Cela permet de tester l'équilibre sur des décennies en quelques secondes.

## Tests

```bash
node tests/sim.test.mjs    # 25 ans, joueur-bot : croissance sans effondrement
node tests/playtest.mjs    # 4 styles de gouvernement comparés sur 15 ans
node tests/events.test.mjs # événements : 4 gouvernements × 50 ans, variété et pertinence
```

Résultats du playtest (15 ans) : taxes de 45 % + régime strict → stagnation et
2 révoltes ; régime libéral → ville de 524 habitants, moral 93 %, trésor vide ;
théocratie → foi à 92 %, trésor plein ; équilibré → ville prospère. Les choix de
gouvernement ont des conséquences mesurables et différenciées.

## Ressources et licences

**Aucune ressource externe.** Aucune bibliothèque, aucun asset, aucun son tiers :
le rendu, les sprites pixel-art, le terrain et le bruit procédural sont du code
original de ce dépôt. Choix délibéré après évaluation des options (Kenney,
OpenGameArt, itch.io, Three.js, etc.) : cohérence visuelle, bundle minuscule
(~60 Ko), performance mobile et licences sans aucune contrainte.

Code sous licence MIT (voir `LICENSE`).

## Pistes d'évolution

- Quartiers nommés avec caractères propres à partir de l'échelle Ville
- Diplomatie et commerce avec des colonies voisines, puis des nations
- Personnages historiques émergents (inventeurs, tyrans, saints)
- Mode « lois constitutionnelles » verrouillées par référendum
- Sons d'ambiance générés (WebAudio) et musique procédurale
- Vue planète : carte du monde, provinces, climat global
