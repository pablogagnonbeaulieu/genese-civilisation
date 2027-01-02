# 🌱 GENÈSE — Gouverne un pays, vise une planète

Simulation de civilisation dans le navigateur. Tu fondes un **pays de
10 000 habitants** — capitale et trois bourgs — et tu le gouvernes par
**budgets** (les villes construisent et densifient toutes seules),
**grands projets** placés au doigt et **mandats** de ton ministre,
du royaume naissant à la nation, au continent, puis à la civilisation
planétaire.

GENÈSE est une partie **long terme, type survie** : des sessions de 5 minutes à 1 heure
sur téléphone, un monde persistant qui grandit à son rythme, et **aucun game over** —
on peut perdre un territoire, un trésor, des années de progrès, mais la civilisation
se relève toujours, cicatrisée mais debout. Avant toute perte majeure, des
**alertes graduées** préviennent (niveaux 1 à 3 : à surveiller, danger, critique).

## Jouer

Aucune installation, aucun build : sers le dossier en statique et ouvre `index.html`.

```bash
python3 -m http.server 8000
# puis http://localhost:8000
```

Compatible GitHub Pages tel quel (fichiers statiques, modules ES natifs).

### Installer comme app (PWA)

GENÈSE est une **app installable** : manifeste, icônes, plein écran et
fonctionnement hors ligne après la première visite.

- **iPhone/iPad** : ouvre le jeu dans **Safari** → **Partager** →
  **« Sur l'écran d'accueil »** → **Ajouter**.
- **Android/Chrome** : menu du navigateur → **Installer l'application**
  (ou le bouton « Installer l'app » dans le jeu quand il est proposé).

La sauvegarde de Safari et celle de l'app installée sont séparées :
dans Safari, **Vue → Exporter la sauvegarde**, puis dans l'app,
**Importer ma sauvegarde** à l'écran d'accueil. Les icônes PNG sont
générées par `tools/generate-icons.py` et intégrées en data URI dans
le manifeste (le connecteur GitHub ne pousse que du texte et refuse
les workflows), le service worker `sw.js` sert le jeu hors ligne en
réseau-d'abord pour ne jamais coincer une vieille version.

## L'arc de progression

Chaque palier exige **population + institutions + technologies** : spammer du
logement ne fait plus changer d'échelle. Un chantier prend des semaines ou des
mois, les coûts croissent avec le nombre de bâtiments du même type, et le logement
ne « loge » vraiment que si les services suivent (eau, santé, éducation, sécurité,
commerce, espaces verts, culture, foi).

| Palier | Population | Conditions (en plus de la population) | Arc visé (bot équilibré) |
|---|---|---|---|
| Colonie | 3 | — | départ |
| Village | 30 | ferme + grenier achevés | an 5-10 |
| Bourg | 160 | monnaie ; marché, atelier, temple | an 15-25 |
| Ville | 600 | écriture, éducation, médecine ; école, clinique, garde, 2 marchés, parc | an 30-50 |
| Cité | 2 400 | imprimerie, ingénierie ; université, aqueduc, 3 parcs, une constitution | an 70-110 |
| Nation | 10 000 | électricité ; 3 usines, 2 universités, 3 aqueducs, 2 accords commerciaux | an 140+ |
| Planète | 35 000 | programme spatial, spatioport, Arche des Étoiles, 3 accords, relations ≥ 40 partout | horizon de très long terme |

Mesuré le 2026-12-30 (bot équilibré, graine 42) : Village an 5, Bourg an 14,
366 habitants à 25 ans — un peu plus rapide que l'arc visé, jamais une planète en
10 minutes. Le bot qui ne fait que spammer du logement plafonne et souffre
(famine, moral bas) : voir `tests/progression.mjs`.

**Technologies** : 15, du feu au programme spatial, avec prérequis et ères — une
ère se mérite à son échelle (l'écriture demande le Village, l'imprimerie la Ville…).
Les coûts montent de 45 (agriculture) à 48 000 (programme spatial), et le savoir
est plafonné par les institutions qui le conservent (écoles, universités,
laboratoires, Grande Bibliothèque).

**Économie bornée** : nourriture, bois, pierre, pièces, savoir et foi ont des
plafonds de stockage réels (greniers, entrepôts, marchés, temples…). L'excédent
se perd graduellement — pourriture, vols, gaspillage — plutôt que de s'accumuler
à l'infini. Une ancienne sauvegarde géante (26 494 habitants, 67 millions de
savoir, nourriture à 20) se charge sans perdre un habitant ni effacer ses stocks :
l'économie se résorbe vers les plafonds en quelques mois, la population reflue
graduellement vers ce que la ville peut porter (test de migration dans
`tests/sim.test.mjs`).

## Économie profonde

Depuis la Phase 5 (2027-01-01), Monde → **Économie profonde** réunit
quatre systèmes branchés les uns sur les autres :

- **Marché mondial** : prix de la nourriture, du bois, de la pierre, du
  minerai, du métal et des produits finis, avec courbes et causes
  affichées. Récoltes, catastrophes, guerres, sanctions et traités font
  bouger les prix ; acheter et vendre passe par de **vrais convois**,
  payés à la livraison — la spéculation voyage et peut arriver amputée.
- **Monnaie et banques** : monnaie nommée du pays, banque centrale,
  inflation, confiance, taux directeur, réserves, dette souveraine avec
  service mensuel, prêts entre nations et monnaie unique négociable.
  Un krach est toujours précédé d'une tension annoncée.
- **Chaînes de production** : mine ou carrière → minerai, fonderie →
  métal, usine ou atelier → produits finis, avec goulots nommés par lieu
  et spécialisation des colonies selon leur biome.
- **Entreprises et magnats** : des notables fondent des compagnies qui
  embauchent et investissent ; plus riches que le trésor, elles posent
  un choix politique — partenariat, taxe, prêt, laisser-faire ou
  nationalisation.

## Futur

Depuis la Phase 6 (2027-01-01), Monde → **Futur** ouvre la fin d'arc :

- **Urbanisme vertical** : tour du ciel, dôme climatique, cité
  souterraine et ville flottante (sur l'eau !) logent des centaines
  d'habitants par emprise — si l'énergie suit.
- **Course spatiale** : dézoome de la planète au **système solaire**
  de ta graine (étoile, lune et planètes sœurs nommées), lance
  satellites, station, sondes, base lunaire puis colonie sur une
  autre planète — zoomable jusqu'au sol et contributive, financée
  par le trésor, la dette ou un magnat.
- **IA de civilisation** : une intelligence nommée aide recherche,
  marchés et production ; son alignement se gouverne par
  garde-fous, audits et dilemmes, avec warnings avant toute crise.
- **Transhumanisme** : longévité et augmentations pour les notables,
  après un choix de société — santé publique encadrée, marché libre
  inégalitaire ou interdiction.

## Âme du jeu

Depuis la Phase 7 (2027-01-01), Monde → **Âme du jeu** clôt la feuille
de route des 28 fonctionnalités :

- **Prophéties** : un oracle annonce un événement daté et conditionnel,
  avec trois interprétations. Prépare-toi, défie le présage ou
  embrasse-le : la chronique dira s'il s'est accompli, amorti ou déjoué.
- **Mystère de la graine** : chaque planète cache une vérité (ruine
  engloutie, bibliothèque de glace, signal d'une étoile sœur…).
  Quatre étapes d'enquête, puis publier la révélation ou la garder.
- **Arc 100 millions** : fonde des mégalopoles-cohortes, densifie-les,
  tiens leurs services et leur nourriture, et vise le mode planétaire
  à 100 000 000 d'habitants — prouvé par bot en ~198 ans depuis
  l'échelle Planète.
- **Ministre conseiller** : il lit ton pays réel et propose des
  décisions chiffrées. Rien ne se fait sans ton accord, et il apprend
  de tes refus.

## Placement hybride

Tu es un dieu qui place ses pions, pas un urbaniste condamné au clic par clic :

- **Automatique logique par défaut** : le jeu choisit l'emplacement selon le type
  (fermes en ceinture près de la rivière, densité au centre, usines à l'écart,
  cœur civique près des logements, avenues et anneau central). Quantités
  ×1 / ×5 / ×10 / ×50 / ×100 débloquées par échelle ; au-delà de ×1, les bâtiments
  deviennent un projet qui se développe dans le temps, borné par ressources,
  chantiers simultanés et espace.
- **Quartiers-projets** : résidentiel, agricole, centre-ville, campus, industriel,
  port fluvial — ils grandissent bâtiment après bâtiment sur des années, pas d'un coup.
- **Manuel précis en mode avancé** : fantôme de placement vert/rouge avec la raison
  du refus. La validation vit dans la simulation : zéro superposition, emprise au
  sol par bâtiment, eau et terrains interdits refusés, sites de merveilles réservés.
- **Amélioration sur place** : hutte → maison → immeuble, sans étaler la ville.

## Échelles et carte

La carte actuelle fait 2×2 (4× la surface d'origine) : mer et côte à l'ouest, lac
au nord-est, rivière au sud, forêts, collines, roche, chaîne de montagnes, plaine
fondatrice au centre. Terrain déterministe par graine, caméra pan/zoom, mini-carte
cliquable, quartiers nommés, peuples voisins visibles.

La vision à terme (décision de Pablo, 2026-12-30) : une carte **énormément grande
et dézoomable** — village → ville → pays → continent → planète, mode planétaire à
**100 000 000 d'habitants**, et éventuellement plusieurs planètes. L'architecture
visée pour y arriver sans faire exploser le coût de simulation : **cohortes
statistiques + notables individuels**. Aujourd'hui, jusqu'à 1 200 habitants sont
des agents individuels (âge, santé, moral, faim, métier, trait, foi, famille,
richesse, éducation) et l'excédent est agrégé ; les implantations secondaires
(villages satellites, ports, nouvelle capitale) et les annexions font déjà grandir
le pays au-delà de la capitale. Le passage complet aux cohortes (production et
consommation agrégées à grande échelle) reste à faire : à 26 494 habitants, la
nourriture produite par les seuls agents ne suffit pas, d'où le reflux mesuré
dans le test de migration.

Aux échelles **continent et planète**, la carte devient une **petite sphère 3D**
qu'on pivote au doigt ou à la souris (inertie douce) et qu'on zoome au pincement,
à la molette ou aux boutons. **La planète entière est jouable** : chaque continent
visible est un vrai lieu du monde simulé (`src/world.js`, coordonnées
latitude/longitude uniques entre sphère et sol), habité dès la fondation par des
civilisations voisines nommées. Zoomer sur n'importe quel continent descend vers
**ce** continent jusqu'au sol — jamais téléporté à la capitale — et le terrain se
continue sans rectangle au-delà du village. Dès l'échelle Ville et la technologie
**Navigation hauturière**, on fonde des **colonies outre-mer** : expédition en
temps de traversée réel, puis un vrai foyer zoomable qui grandit et contribue au
pays. Rendu canvas 2D par projection orthographique (`src/planet.js`, pur et
testé), zéro dépendance.

Le sol est un **territoire** : on bâtit directement dans ses colonies
(automatique, quantités ou au doigt), on trace routes, aqueducs, canaux,
routes maritimes, voies ferrées et lignes électriques entre lieux réels,
et des **convois visibles** transportent nourriture, bois, pierre,
pièces et savoir en jours réels, risque annoncé et perte bornée. Les
**frontières** du joueur et des rivaux se dessinent sur le continent et
la sphère, grandissent avec population, bâtiments et infrastructures, et
les zones disputées sont signalées. Les surplus des colonies partent en
convois automatiques ; une colonie ignorée se développe aussi d'elle-même.

Le monde est **vivant** : chaque continent porte ses espèces endémiques
(noms composés par la graine, habitat réel sur la carte) qu'on protège,
domestique, chasse ou réintroduit, avec des effets réels sur nourriture,
commerce, savoir et moral. Les **catastrophes** suivent la géographie —
éruption sur terre volcanique, tempête sur les côtes, sécheresse dans les
déserts — et se déroulent en chaînes causales annoncées : signes
avant-coureurs, impact, récoltes maigres, migrations, reconstruction.
Les **épidémies** naissent dans un lieu, voyagent par les convois et les
lignes ouvertes, et se contiennent par quarantaine, investissement santé
et recherche de remède, courbe de cas à l'appui dans Monde → Monde vivant.

Sur **iPhone**, les menus vivent en **navigation basse fixe** (7 domaines au
pouce, safe-area) avec panneau en **feuille glissante** à trois hauteurs
(fermée / moitié / pleine) : la carte reste plein écran derrière, les cibles
font ≥ 48 px, les sous-onglets sont collants et chaque écran principal est à
≤ 2 taps.

## Faveur, miracles et édits

- **Faveur divine** : elle grandit avec la foi, les temples et le moral, et se
  dépense en **miracles** rechargeables — pluie fertile, inspiration, apaisement,
  caravane providentielle — mis à l'échelle de la population et bornés par les
  plafonds de stockage. Le dieu aide, il ne triche pas en permanence.
- **Édits du règne** : automatisations à contrepartie (terre d'accueil,
  rationnement automatique selon les réserves, entretien prioritaire payé par
  le trésor), pensées pour les sessions de 5 minutes.
- **Alertes actionnables en un tap** (rationner, bâtir la ferme, lancer la
  recherche conseillée, baisser les taxes), **routes commerciales animées** et
  **journal de règne exportable** en Markdown depuis la Chronique.
- **On se relève toujours** : une colonie étouffée par un régime extrême reçoit
  des errants qui demandent asile — l'oppression reste punie, le soft-lock
  éternel ne l'est plus.

## Institutions et personnages d'exception

- **22 bâtiments**, dont parc, entrepôt, laboratoire, théâtre et télévision :
  chacun a une emprise, un coût croissant, une durée de chantier, un entretien
  réel et, pour les services, une capacité en habitants desservis.
- **Habitants d'exception** : top 50 par talent (génie, force, politique,
  influence, art, foi, commerce, médecine), assignables à l'université, au
  laboratoire, au théâtre, à la télévision, à un parti politique ou au conseil.
  Ils vivent aussi leur vie autonome ; tu peux influencer leurs décisions au besoin.
- **Prodiges et prix** : l'université et le laboratoire font éclore des génies ;
  découvertes publiées, Prix des Étoiles tous les ~8 ans.
- **Partis politiques** : fondés par un leader, soutien vivant selon tes lois,
  élections tous les 5 ans. **Groupes d'intérêt** (paysans, artisans, clergé,
  savants, garde, libres-penseurs) avec demandes explicites.
- **Constitution** à l'échelle Ville : République, Monarchie, Théocratie ou
  Commune libre. **Traditions fondatrices** à chaque échelle (1 choix parmi 3).
- **Diplomatie** : trois peuples voisins vivants (tempérament, spécialité,
  relations qui dérivent selon tes lois), commerce, dons, **alliances** dès le
  Bourg, **conquêtes** dès la Ville — campagnes longues, avertissements avant
  la défaite, perte d'un territoire au pire, jamais de la partie.
- **Six merveilles** (Phare, Grande Bibliothèque, Cathédrale, Palais du Conseil,
  Observatoire, Arche des Étoiles), chantiers de plusieurs années, effets permanents.

## Lois, foi, événements

- **Lois et droits configurables**, à effets réels : taxes, heures de travail,
  rationnement, liberté de culte, religion d'État, propriété privée, école
  obligatoire, santé gratuite, immigration, environnement. L'agitation monte avec
  l'oppression ; crime et révolte sont des issues réelles (une révolte force la
  baisse des taxes).
- **Religion** : fonde ta foi (nom, compassion, rigueur, prosélytisme) ou laisse
  un prophète émerger. Conversion par contact et par les temples, apostasie,
  fêtes de la foi, schismes.
- **Événements procéduraux contextuels** (`src/events.js`) : aucune banque
  générique qui revient. 63 familles candidates, chacune n'existe que si ses
  conditions sont réunies dans le monde joué (un marché construit, une loi en
  vigueur, une saison, une tension réelle), met en scène des habitants nommés de
  cette partie et laisse une trace en mémoire : réputations, rancunes entre
  familles, anniversaires, conséquences différées. Mesuré sur 4 gouvernements ×
  30 ans : 151-188 événements par partie, 100 % de textes uniques, 58-81 familles,
  6-11 dilemmes à choix, aucune absurdité contextuelle, histoires quasi disjointes
  d'une partie à l'autre (`tests/events.test.mjs`).

## Difficultés

- **Paisible** : coûts ×0,85, consommation ×0,92, croissance ×1,15, destin clément —
  pour bâtir un beau monde sans se battre contre lui.
- **Équilibré** : la simulation telle qu'elle est pensée ; chaque échelle se mérite.
- **Impitoyable** : coûts ×1,2, consommation ×1,12, croissance ×0,85, entretien
  ×1,25, destin dramatique ×1,7. Bonne chance.

## Décisions de design (Pablo, 2026-12-30)

- Partie long terme type survie : sessions de 5 min à 1 h sur téléphone,
  progression naturelle, monde persistant.
- Rôle de dieu qui place ses pions, nomme les grands personnages parmi les
  naissances et personnalités disponibles, influence leurs décisions au besoin.
- Aucun game over : on se relève toujours, même amoché, mais plusieurs
  avertissements gradués avant de perdre gros dans une partie de 100 h.
- Conquêtes, alliances, diplomatie et commerce avec les voisins.
- Personnages en mélange d'influence directe et de vie autonome.
- Carte immense dézoomable, mode planétaire à 100 M d'habitants, plusieurs
  planètes éventuellement.
- Événements procéduraux personnalisés au monde joué, jamais une banque fixe.
- Menus complets mais intuitifs, belle direction artistique « Chronique vivante »
  (voir `DESIGN.md`), inspirée des DESIGN.md publics sans copier une marque.

## Limites connues (mesurées, 2026-12-30)

- **Soft-lock de fondation** : taxes 45 % + journées de 12 h + immigration 10 +
  culte fermé dès le départ étouffent la colonie (3-6 habitants pendant 35 ans,
  0 migrant, 0 dilemme) sans mécanisme de relèvement. Les taxes seules, en
  revanche, sont à peine punies. Diagnostic dans `tests/events.test.mjs`.
- **Migration d'une ville géante** : les habitants et les stocks sont intacts au
  chargement, mais la réparation d'emplacement perd des bâtiments quand la carte
  est pleine sous les nouvelles emprises (mesuré : 271/332 gardés, immeubles
  255/294), aggravé par un cache terrain de mauvaise graine dans `deserialize`.
  Les deux sont encodés comme « bug connu » dans `tests/sim.test.mjs`.
- **Grande échelle** : production par les seuls agents individuels (≤1 200),
  consommation de toute la population — les cohortes productives restent à faire
  avant le mode planétaire à 100 M.

## Architecture

```
index.html      page unique
DESIGN.md       système de design « Chronique vivante » (tokens + règles, format DESIGN.md)
AGENTS.md       notes pour les agents qui travaillent sur le dépôt
style.css       interface, implémentation des tokens de DESIGN.md
src/sim.js      moteur de simulation pur, déterministe et seedable (testable sous Node)
src/events.js   moteur d'événements procédural contextuel (mémoire du monde, dilemmes)
src/world.js    géographie planétaire : continents, terrain lat/lon, villes mondiales
src/planet.js   sphère 3D : projection, texture procédurale (lit world.js)
src/sprites.js  assets procéduraux : bâtiments, merveilles, décor, habitants
src/main.js     rendu canvas + interface (aucun framework)
tests/          tests d'équilibre, de carte, d'événements et playtests automatisés
```

Le moteur est **sans DOM et sans dépendance** : `new Sim(seed)`, `sim.tick()` = 1 jour.
Cela permet de tester l'équilibre sur des décennies en quelques secondes.

**Sauvegarde locale** automatique, export et import JSON. Les anciennes
sauvegardes (monde 0..1) sont migrées : translation au centre du nouveau monde,
relocalisation des chevauchements (voir limites connues ci-dessus pour les
villes géantes).

## Tests

```bash
npm test                    # simulation + carte + playtest (~20 s)
node tests/map.test.mjs     # terrain, anti-superposition (spam 100×), migration
node tests/events.test.mjs  # événements : 4 gouvernements × 30 ans (~30 s)
node tests/balance.mjs 20   # équilibre : 2 graines × 4 régimes × 20 ans
node tests/progression.mjs  # arc lent, spam puni, 10 min à ×16 ≠ planète (long)
node tests/planet.test.mjs  # projection sphère, texture, terminateur, perf
node tests/gameplay.test.mjs # faveur/miracles, édits, anti-soft-lock, migration
node tests/ameliorations30.test.mjs # chantier 30 points : cohortes, pays, file, rôles, saisons
node tests/pwa.test.mjs     # manifeste, icônes, service worker, transfert de sauvegarde
node tests/planet-playable.test.mjs # planète jouable : focal, colonisation, migration
npm run test:phase1          # territoire : colonies constructibles, lignes, convois, frontières
npm run test:phase2          # monde vivant : faune, catastrophes en chaîne, santé publique
npm run test:phase3          # peuple : généalogies, cultures/langues, religions, éducation, quêtes
npm run test:phase4          # politique mondiale : traités, guerres au sol, assemblée, cycles
```

Attention aux durées : un run viable de 40 ans coûte ~15-35 s, 80 ans ~45 s et
plus. Garder les tests courants courts ; les longs runs sont des diagnostics
manuels, pas des barrières.

## Ressources et licences

**Aucune ressource externe.** Aucune bibliothèque, aucun asset, aucun son tiers :
le rendu, les sprites procéduraux, le terrain et le bruit sont du code
original de ce dépôt. Choix délibéré après évaluation des options (Kenney,
OpenGameArt, itch.io, Three.js, etc.) : cohérence visuelle, bundle minuscule,
performance mobile et licences sans aucune contrainte.

Code sous licence MIT (voir `LICENSE`).
