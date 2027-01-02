# GENÈSE — Plan du chantier « beau monde réaliste »

Source de vérité du chantier lancé le 2026-12-30. Une phase à la fois :
tests verts, commit local propre, journal à jour, capture si visuel.
**Aucun push GitHub tant que le déploiement Pages n'est pas confirmé**
(chaque push annulerait le déploiement en file).

## Vision de Pablo (ses mots)

Retour de joueur (screenshot mobile, ~10 min de jeu, ancienne version :
an 51, Planète, 26 494 habitants, immeubles ×294, 67 M de savoir,
nourriture à 20) :

> « Ville surchargée, tout est débloqué, on ne sent pas vraiment la
> progression, on spam les nouvelles maisons pour faire augmenter la
> population mais pas vraiment de challenge, ce n'est pas beau
> esthétiquement parlant. On n'a pas la sensation de créer un beau monde
> réaliste, ça ne ressemble pas à une simulation. »

Vision élargie :

1. « Map énormément grande et donc possibilité éventuellement de créer
   un village, ville, pays, continent et même la planète entière en
   dézoomant »
2. Placement individuel, ou quartiers, ou « construire une maison »
   qui se place seule logiquement, avec système ×5 ×10 ×50 ×100.
3. « Créer de la valeur aux infrastructures qu'on développe, par
   exemple l'université va pouvoir faire naître des prodiges qui eux
   au fil du temps vont découvrir de nouvelles technologies, octroyer
   des prix Nobel, etc. »
4. « Beaucoup plus d'événements aléatoires, de choix, de crises, de
   menaces, d'actions à prendre pour orienter l'aventure. »
5. « De meilleurs menus avec une belle DA. Vérifie les design.md
   disponibles. Il faut que ce soit complet mais intuitifs »
6. « Donner plus d'importance aux habitants, avoir des personnages
   qui sortent du lot. Exemple on a 10 000 habitants. On voit un
   top 50 regroupés par talents (génie, force, politique, influence,
   etc.) pour pouvoir les utiliser et créer par exemple des partis
   politiques, des universités, des laboratoires de recherche, des
   centres culturels comme des théâtres, télévision, etc. »

## Décisions prises

- **Placement hybride, défaut automatique** : Construire place le
  bâtiment seul à l'endroit logique (rues, rivière, quartiers,
  services, terrain), quantités ×1 ×5 ×10 ×50 ×100 débloquées par
  échelle (×5 Village, ×10 Bourg, ×50 Ville, ×100 Cité) et limitées
  par ressources, chantiers et espace. Les **quartiers-projets**
  (résidentiel, agricole, centre-ville, campus, industriel, port)
  se développent organiquement sur des années. Le **placement manuel
  précis** (fantôme vert/rouge) reste en mode avancé.
- **Arc de progression visé** (bot équilibré) : Village an 5-10,
  Bourg 15-25, Ville 30-50, Cité 70-110, Nation 140+, Planète
  horizon de très long terme. Paliers = population + institutions +
  technologies (+ constitution, accords, merveille), jamais le seul
  logement. 10 minutes à ×16 ≈ 51 ans de jeu : Ville au mieux.
- **Économie** : consommation réelle, plafonds de stockage (greniers,
  entrepôts), entretien + salaires publics comme puits, coûts
  croissants par type, rendements décroissants (terres, forêt,
  marché), prix par ressource selon rareté, pénuries graduées.
- **Anti-spam** : chantiers simultanés limités, amélioration sur
  place (hutte → maison → immeuble), logement effectif lié aux
  services (eau, santé, éducation, sécurité, commerce, verts,
  culture), émigration et maladie quand la densité n'est pas portée.
- **Événements** : toujours procéduraux et personnalisés au monde
  joué, jamais de banque fixe (exigence permanente de Pablo).
- **DA** : inspiration des DESIGN.md publics (getdesign.md /
  awesome-design-md, format Google Stitch vérifié le 2026-12-30 :
  tokens YAML + prose de raisonnement) sans copier de marque ; on
  fait évoluer notre « Chronique vivante ».


## Décisions fermes de Pablo (2026-12-30, 16 h 34)

1. **Partie long terme, type survie Minecraft** : sessions de
   5 minutes ou 1 heure également satisfaisantes, monde persistant,
   reprise instantanée, sauvegarde robuste. Ni grind obligatoire,
   ni jeu fini en une session.
2. **Rôle** : « un genre de Dieu qui place ses pions, mais nomme
   les grands personnages influents selon les naissances et
   personnalités disponibles ; je peux influencer cependant les
   décisions des personnages importants au besoin. »
3. **Pas de game over** : « on se relève toujours même si on est
   amoché. Mais je veux avoir plusieurs warnings avant de perdre
   une partie de 100 h. » Crises graves à cicatrices durables mais
   récupérables ; alertes graduées et explicites avant toute perte
   majeure, jamais de destruction surprise.
4. **Voisins** : conquêtes militaires, alliances, diplomatie,
   commerce. On peut perdre des territoires/villes, pas la partie.
5. **Personnages** : vie autonome + influence directe possible.
6. **Carte immense (très important)** : à 100 000 000 d'habitants,
   mode planétaire ; éventuellement plusieurs planètes plus tard.
   Architecture cible dès maintenant : population par cohortes
   statistiques + personnages notables individuels (jamais 100 M
   d'agents), échelles village → ville → pays → continent →
   planète → (futur) multi-planètes, LOD strict. Les planètes
   multiples restent hors de ce chantier, l'architecture les prépare.

## Phases et critères d'acceptation

### Phase 0 — Plan et journal
Ce fichier. Critère : vision, décisions, arc chiffré, phases et
journal daté présents.

### Phase 1 — Fondations simulation
Rythme des ères/paliers, économie crédible, anti-spam logement.
Critères mesurables (`tests/progression.mjs`) :
- bot spam logement plafonne et souffre (famine, moral bas, pas de
  palier) ;
- bot équilibré suit l'arc visé ;
- équivalent 10 min à ×16 (≈51 ans) ≤ Ville ;
- aucun stock absurde (> 200 000) ;
- difficultés Paisible/Équilibré/Impitoyable différenciées.

### Phase 2 — Carte, échelles et urbanisme
Zooms sémantiques village → ville → pays → continent → planète
(au moins village/ville/pays jouables et dézoomables, architecture
prête pour la suite), implantations secondaires, placement auto +
quantités, quartiers-projets, LOD, beauté urbaine (avenues, anneau,
rivière, parcs, fermes en périphérie, industrie à l'écart).
Critères : captures bureau/mobile village jeune + ville dense
belles et lisibles ; performance mesurée (ms/frame scène dense).

### Phase 3 — Habitants d'exception et institutions
Top 50 par talents (génie, force, politique, influence, art, foi,
commerce, médecine) depuis les agents simulés, fiches, assignations
à des rôles ; université/laboratoire → prodiges → découvertes
datées → Prix des Étoiles (Nobel) ; théâtre, télévision, partis
politiques fondés/dirigés par des personnages, élections, effets
réels sur recherche, moral, agitation, opinion.

### Phase 4 — Événements, crises et menaces
Densité/variété nettement supérieures : guerre voisine, crise
économique, schisme, catastrophe, crise du logement, scandale de
notable, élection, grève, réfugiés… Choix à conséquences durables,
cadence sans harcèlement, unicité mesurée (`tests/events.test.mjs`).

### Phase 5 — Menus et direction artistique
Navigation par domaine (Ville, Construire, Peuple, Institutions,
Politique, Monde, Chronique), complète mais intuitive sur
téléphone, actions principales en un tap, chiffres compacts,
DESIGN.md mis à jour. Captures de chaque écran, corrigées.

### Phase 6 — Finition
Équilibrage multi-graines/multi-gouvernements, migration de
sauvegarde sans perte (partie de Pablo à 26 494 habitants),
performance, documentation (README, AGENTS.md, DESIGN.md, ce plan).

## Journal de bord

### 2026-12-30 — Phase 0/1 (terminée)
- Fait : paliers à conditions multiples (pop + institutions +
  techs), techs re-pricées avec prérequis et portes d'ère, recherche
  par progression, chantiers limités dans le temps, coûts
  croissants, amélioration sur place, services et logement
  effectif, plafonds de stockage à décroissance graduelle, entretien
  + salaires, rendements décroissants, forêt qui s'épuise, prix par
  ressource, inégalités, attentes croissantes par échelle,
  difficultés réelles. Nouveaux bâtiments : parc, entrepôt,
  laboratoire, théâtre, télévision. Placement automatique zoné
  (avenues, ceinture agricole, industrie à l'écart), quantités,
  quartiers-projets, implantations secondaires, top talents,
  prodiges, partis, élections, Prix des Étoiles (moteur, phase 3
  côté simulation déjà posée, UI à venir).
- Chiffres finaux (bot équilibré, graine 42, 40 ans) : Village
  an 5, Bourg an 14, Ville an 35, pop 787, moral 92 %, 0 jour de
  famine, stocks bornés (nourriture 6 221, savoir 4 630, pièces 79 :
  l'entretien mange le trésor, fini les millions). Libéral : Bourg
  an 30, pop 223, survit. Strict : stagne en Colonie (différenciation
  voulue, à surveiller en phase 6). Bot spam 40 ans : pop 124
  (pic 136), toujours Colonie, 188 jours de famine, 550 bâtiments
  inutiles. 10 min ×16 (51 ans, graine 2026) : Ville an 33,
  1 036 habitants, 11/15 techs — plus jamais Planète en 10 minutes.
- Phase 4 anticipée : 17 nouvelles familles d'événements procéduraux
  (guerre frontalière, crise économique, schisme, inondation,
  incendie, crise du logement, scandale de notable, élection,
  prodige, grève, réfugiés…) + sprites parc/entrepôt/laboratoire/
  théâtre/télévision, commit `94b7e14`.
- Limites : Bourg an 14 juste avant la cible 15-25 ; bâtiments
  nombreux (233 pour 787 habitants) ; Cité/Nation non mesurées sur
  très longue durée ; UI des nouveautés à brancher (phases 2/3/5).
- Commit : `c7dc6c5` (fondations) + suivants.
</content>
</atem:invoke>
</atem:function_calls>
### 2026-12-30 — Phases 2 à 6 (terminées, local seulement)
- Phase 2/3/5 UI-rendu : zooms sémantiques village → ville (LOD
  blocs/toits) → pays (implantations, voisins, routes) → continent
  → planète (océan + continent procédural, échelle en km), avenues,
  chantiers visibles, menus par domaine (Vue, Construire, Peuple,
  Institutions, Politique, Monde, Chronique), construire hybride
  auto + quantités verrouillées + manuel avancé + amélioration,
  top 50 par talents avec assignations, institutions/prodiges/Prix
  des Étoiles, partis/élections, alertes graduées, difficulté à
  l'intro, chiffres compacts. 20 captures bureau/mobile dans
  ~/workspace/your_files/genese-progression-*.png, regardées et
  corrigées en plusieurs boucles, zéro erreur console.
- Phase 4 : 17 nouvelles familles d'événements (commit `94b7e14`) ;
  test événements : 4 mondes, 151-188 événements, 100 % de textes
  uniques, 58-81 familles, 6-11 décisions, aucune absurdité.
- Diplomatie (décision Pablo) : alliances, conquêtes (campagne
  mensuelle, annexion en implantation, défaite = territoire/trésor
  perdus, jamais la partie), alertes graduées `alerts()`.
- Phase 6 : npm test vert (simulation + carte + playtest), events
  vert. Migration partie géante (26 494 hab., 294 immeubles,
  stocks absurdes) : aucun habitant ni bâtiment perdu au
  chargement (332/332), alerte famine niveau 3, résorption
  graduelle (après 1 an : bois 9 298, savoir 2 389), cité debout
  après 2 ans. Deux bugs corrigés au passage : perte de bâtiments
  à la réparation d'emplacement, cache terrain de la mauvaise
  graine après chargement.
- Arc long mesuré (bot équilibré, graine 42, 120 ans) : Village
  an 5, Bourg an 14, Ville an 35, pop 1 319 à l'an 120 — plateau
  Ville : Cité (2 400) pas encore atteinte par le bot ; attraction
  migratoire des grandes villes renforcée, à re-mesurer. C'est la
  limite principale restante : la fin d'arc (Cité/Nation/Planète,
  100 M d'habitants) est architecturée (cohortes + notables, LOD,
  échelles) mais pas encore prouvée par un bot sur plusieurs
  siècles. Performance des très longs runs : ~1 s/an de simulation.
- Reste honnête : conquête/diplomatie côté UI à vérifier en jeu
  réel ; équilibrage Cité→Planète ; planètes multiples (futur,
  architecture prête) ; aucun push tant que Pages n'est pas confirmé.

### 2026-12-30 20 h 01 — Retour de joueur n°2, chantier « planète 3D + mobile »
Pablo, après avoir joué la refonte en ligne : « Ça me semble déjà
vraiment mieux, j'imaginais par contre vraiment la planète avec petite
sphère en 3D qu'on peut pivoter et zoomer. Aussi, les menus sur mobile
ne sont pas hyper accessibles, on doit scroller beaucoup et parfois on
accroche d'autres boutons. Peut-être vérifier pour des menus plus
accessibles en mode iPhone. Fais également quelques ajouts de ta part
pour améliorer le gameplay global. »

Décisions du chantier (branche `planete-3d-mobile`) :
1. **Sphère 3D** aux échelles continent/planète : canvas 2D,
   projection orthographique propre (`src/planet.js`, pur et testé),
   texture équirectangulaire procédurale par graine/saison (continent
   joué + autres continents, banquise), terminateur jour/nuit doux,
   halo atmosphérique DA Chronique vivante. Drag = pivoter avec
   inertie, pincement/molette/boutons = zoomer, marqueurs
   implantations/voisins masqués au dos, tap = sélectionner.
   Zéro dépendance (pas de WebGL : plus robuste sur iPhone, rendu
   pixel en résolution réduite avec cache, throttlé).
2. **Menus iPhone au pouce** : navigation basse fixe (7 domaines,
   icônes + libellés, cibles ≥ 52 px, safe-area), panneaux en feuille
   glissante à 3 hauteurs (fermée / moitié / pleine) avec poignée,
   actions principales visibles sans scroller, sous-onglets collants,
   cibles ≥ 48 px et espacements anti-accrochage, carte plein écran
   derrière la feuille, gestes carte/menus sans conflit.
3. **Ajouts gameplay** : faveur divine + 4 miracles (pluie,
   inspiration, apaisement, caravane) rechargeables ; édits du règne
   (accueil, rationnement automatique, entretien prioritaire) à
   contreparties ; routes commerciales animées sur pays/planète ;
   journal de règne exportable ; alertes actionnables en un tap ;
   relèvement anti-soft-lock (errants qui rejoignent une colonie
   étouffée : on se relève toujours, mais l'oppression reste punie).
Critères : npm test + events + nouveaux tests planet/gameplay verts,
captures bureau/mobile 2 boucles, migration sans perte, critères
d'équilibre inchangés (spam plafonne, arc 5/14/35, 10 min ≠ Planète).

Résultats mesurés du chantier : sphère rendue en ~7 ms (384 px, Node),
texture 720×360 précalculée par saison ; rotation drag souris et
tactile vérifiée (inertie plafonnée), zoom boutons/molette/pincement,
marqueurs masqués au dos ; feuille mobile 3 hauteurs, nav 56 px,
zéro débordement horizontal 390×844, zéro erreur console (Playwright,
2 boucles de captures corrigées : nav prisonnière du transform de la
feuille fermée, barre du haut écrasée, étiquettes superposées).
Gameplay : faveur/miracles/édits testés ; régime extrême 35 ans :
pop 17 et croissante (avant : 5 figée), 6 relèvements, toujours
Colonie — puni mais plus éternel ; spam 20 ans toujours Colonie.
npm test, events (100 % textes uniques), planet (30 vérifications),
gameplay : verts. Migration ancienne sauvegarde sans perte vérifiée.

### Correctif bascule planète (2026-12-30 soir, branche `fix-echelle-planete`)

Signalé par la vérification du déploiement PR #4 : sur bureau, la
bascule d'échelle s'arrêtait à « Pays », sphère inaccessible.
Reproduit localement : bug réel, dépendant de la taille de fenêtre.
Cause : `ZOOM_MIN = 0,08` écrasait la cible Planète (56 px/unité)
dans `setScaleView` — carte de 1 520 px (fenêtre 1920×1080) →
échelle bloquée à Pays ; 966–1 200 px → Continent au lieu de
Planète ; 880 px et mobile 390 px fonctionnaient. Correctif :
`ZOOM_MIN = 0,02`. Bonus mobile : ouvrir Continent/Planète ferme
la feuille glissante, qui couvrait le centre de la sphère et
empêchait de la pivoter au doigt. Vérifié Playwright : 🌍, badge
(cycle complet) et boutons Monde ouvrent la sphère à 1920×1080,
1600×1000, 1440×900, 1366×768, 1280×860 et 390×844 ; drag de
rotation bureau et mobile ; navigation basse 7 domaines (56 px),
feuille 3 hauteurs, zéro débordement, zéro erreur console.
npm test + planet + gameplay verts ; sauvegarde non touchée.

### 2026-12-31 matin — Chantier « 30 points » (demande de Pablo)

Pablo : « tester Genèse et trouver 30 points d'amélioration et
optimisation, les lister et les corriger », ajouts gameplay,
progression, UX, animations, fonctionnalités et visuels inclus.
Méthode : audits simulation/UX/visuel en parallèle, playtests bots
(spam, équilibré multi-graines, arc), Chromium mobile 390×844 et
bureau. Constats de départ : arc début sain (Village an 5, Bourg
14-22, Ville 33-35, spam Colonie pop ~120 à 40 ans) mais fin d'arc
bloquée (120 ans = Ville pop ~1 209, jamais Cité), cohortes sans
flux au-delà de 1 200 agents, carte capitale plafonnée ~11 300
logements bruts, re-rendu panneau qui détruit le focus, centre de
carte sous la feuille mobile, nuit qui oscille toutes les 2 s,
hitch de saison ~1,2 s de terrain.

Les 30 points, par catégorie (constat → correction) :

**Bugs, optimisation, fiabilité**
1. RNG non sérialisé (chaque chargement rejoue la même séquence),
   sauvegarde unique silencieuse, import/nouvelle partie sans
   confirmation → état RNG sérialisé, double emplacement tournant
   avec somme de contrôle, échec d'écriture visible, confirmations
   nommant la partie effacée, copie de secours avant import.
2. Re-rendu panneau 1,1 s détruit focus/sélection ; changement
   d'onglet conserve le scroll → restauration du focus, scroll
   mémorisé par onglet, pas de re-rendu feuille fermée/modale.
3. CTA « Fonder la colonie » sous le pli mobile (y=843/844) →
   CTA collant, difficultés compactes, résumé de reprise enrichi.
4. Placement manuel au doigt : feuille ouverte, construction au
   pointerdown, fantôme sous le pouce → feuille fermée, aperçu
   glissé, bouton « Bâtir ici » ≥52 px, nom/coût/raison affichés.
5. Hitch de saison : 409 600 terrainAt (~1,2 s) + texture planète
   → champs précalculés une fois par graine, recoloration par
   palette, caches 4 saisons, fondu d'arrivée de saison.
6. Budget de frame : mini-carte dessinée masquée, rAF plein pot
   en pause/intro, allocations par frame → gardes, plafond quand
   rien ne bouge, caches mesures d'étiquettes et grands cercles.
7. Chiffres incohérents : descriptions bâtiments +30 % vs
   serviceCap réel, fmtC « 1 000,0 k », décimales anglaises →
   descriptions générées depuis les constantes, format français.

**Gameplay**
8. Cohortes zombies : au-delà de 1 200 agents, production/taxes/
   recherche = 0 pendant que consommation facture tout → flux
   agrégés (production, taxes, savoir, moral) proportionnels aux
   cohortes, notables renouvelés depuis l'agrégat.
9. Paliers lisent la capitale seule ; implantations plafonnées
   (6 sites, niveau 5) → population du pays comptée, implantations
   villes agrégées qui grandissent par niveau, densification
   verticale des immeubles (niveaux sur la même emprise).
10. ×100 mensonger (36 max, non dit), 6 chantiers éternels,
    projets empilables → quantités réelles étalées et annoncées,
    chantiers proportionnels à la population, file visible et
    annulable.
11. Plafonds de stockage non proportionnels : 8-15 jours de
    nourriture en fin de partie, alertes 60/120 j inatteignables,
    savoir/pièces absurdes → plafonds suivant population et
    institutions, seuils d'alerte relatifs au bilan net/saison.
12. Nomination décorative : rôles sans effet, doublons, pas de
    succession, partis/élections sans conséquences → effets de
    rôle selon talent, vacance à la mort avec choix, programme du
    parti élu qui pousse lois/budget.
13. Diplomatie : voisins exponentiels (12 284 hab. à 100 ans),
    guerre sans coût humain, alliance sans effet, annexés comptés
    dans les relations Planète → voisins bornés par ère, coûts de
    guerre en population/agitation avec warnings, alliance réelle
    (commerce/défense/migration), annexés exclus des calculs.
14. Lois gratuites et instantanées, rationnement sans effet moral
    annoncé, relèvement seulement pop ≤14 (stagnation 15-25
    éternelle) → inertie des ruptures, effets réels gradués,
    relèvement sur stagnation prolongée sous le prochain palier.

**Progression et rythme**
15. Plateau Ville→Cité : 70 ans sans décision, savoir/pièces
    morts → objectifs intermédiaires et grands travaux/mécénat/
    expéditions convertissant les surplus en attractivité.
16. Recherche : pas de file, pas d'ETA, ère gelée si palier
    bloqué → file de recherche, durée estimée affichée, savoir
    stocké consommé à la reprise.
17. Événements dilués : bilan/fête = ~40 % des entrées et
    réinitialisent le compteur, dilemmes rares tôt, effets en
    sqrt(pop) négligeables tard → directeur par session/échelle,
    calendrier hors compteur, effets proportionnels.
18. Saisons subies sans prévision → prévision saisonnière et
    préparation d'hiver (réserves visées), micro-objectifs
    saisonniers procéduraux dès la colonie.
19. Reprise de session muette → résumé « pendant ton absence /
    depuis ta dernière session » (population, événements,
    chantiers, alertes) pour les sessions de 5 minutes.

**UX mobile et accessibilité**
20. 9 chips ressources (545 px dans 370), l'essentiel en title
    inaccessible au tactile → chips prioritaires, nourriture en
    jours, aria-labels complets, détail dans Vue.
21. Modales sans focus/piège/Échap, feuille fermée focalisable,
    états .on visuels seuls → focus géré, inert, Échap global,
    aria-live, aria-pressed/selected, labels associés, progressbar.
22. Panneaux fleuves (Bâtir ~17 écrans, 16/22 bâtiments
    désactivés) → filtre « bâtissables maintenant », recherche,
    ancres de catégories, cartes compactes, objectif/alertes en
    tête de Vue.
23. Top 50 et Chronique d'un bloc, inspecteur passif → filtre
    par talent + pagination, recherche Chronique, actions
    d'inspecteur (centrer, améliorer, nommer).
24. Toast unique 3,4 s qui s'écrase, pas de réglages → file de
    toasts priorisée, réglages son/animations, retour systématique.

**Animations, effets, nouveaux visuels**
25. VEDETTE nuit : cycle 2 s même en pause, voile qui éteint les
    fenêtres → phase du temps de simulation, aube/crépuscule,
    couche lumières après voile (fenêtres, lampadaires, étoiles,
    lune), lumières urbaines côté nuit aux grandes échelles.
26. Terrain plat et flou (640 px étirés) → hillshade, rivages,
    canopée, parcelles agricoles, résolution supérieure bakée.
27. Foule vectorielle ~12 chemins/agent, même sous-ensemble,
    marche à l'arrêt → atlas de sprites, retournement selon
    direction, échantillon tournant, notables toujours visibles.
28. Transitions d'échelle brutales, zoom téléporté, pincement
    non ancré → fondus LOD aux seuils, tween caméra, pincement
    ancré au point focal.
29. Sphère floue nearest, sans nuages ni lumières, étiquettes
    qui se chevauchent → bilinéaire, nuages dérivants, lumières
    nocturnes, résolution adaptative, étiquettes par priorité,
    buffers réutilisés.
30. Météo/eau/profondeur : neige en carrés même en pause, lac/mer
    inertes, décor toujours derrière → particules poolées
    pluie/neige/feuilles/pollen selon saison et état, écume et
    reflets, tri de rendu par y, variantes de décor, flux sur
    les routes et lampadaires le long des avenues.


### Résultats du chantier 30 points — 2026-12-31

Livré sur la branche `ameliorations-30` : les 30 points sont
implémentés (simulation, événements, planète, interface, visuels),
avec `tests/ameliorations30.test.mjs` en garde permanente
(`npm run test:30`).

Chiffres mesurés après corrections :

- Bot équilibré graine 42 : Village an 5, Bourg an 17, Ville
  an 32, **Cité an 53** (avant : jamais Cité en 120 ans, plateau
  Ville pop ~1 209). À 60 ans : capitale 1 004 hab., pays au-delà
  du seuil Cité, 296 bâtiments, 13 technologies, famine 0 jour.
- Graine 2026, 51 ans : Village an 5, Bourg an 15, Ville an 30,
  capitale 1 078 hab., famine 0. Graine 7, 40 ans : Bourg an 24,
  capitale 382 hab. — les graines restent différenciées.
- Spam logement graine 42, 40 ans : toujours Colonie, pop 120,
  554 bâtiments, 266 jours de famine — le spam reste puni.
- Cohortes : sonde agrégat 9 000 hab. → pop 7 977 après 60 jours
  avec production nourriture/taxes/savoir mesurable et notables
  renouvelés (3 → 14 agents) ; avant, production/taxes tombaient
  à 0 et la population s'effondrait sans flux.
- ×100 réel en file (100 placés, annulable), implantation niveau 9
  possible (capacité 14 416), voisin borné par ère, file de
  recherche + ETA, grands travaux/mécénat/expédition actifs.
- Migration partie géante : 26 494 hab. et 332/332 bâtiments au
  chargement, résorption graduelle ensuite, aucun crash à 2 ans.
- Navigateur Chromium mobile 390×844 et bureau 1280×860 : CTA
  intro visible (y≈705, hauteur 56), placement manuel avec
  bouton « Bâtir ici » 52 px, sphère planète pivotée au drag,
  zéro erreur console. Captures `genese-30-*.png` regardées ;
  correctifs visuels après capture : texte de palier mobile
  raccourci, parcelles adoucies, nuages/spéculaire planète
  réduits, étiquettes clampées hors des outils, toast décalé
  pendant le placement, formule nuit corrigée (le voile suivait
  le soleil au lieu de la nuit).
- Planète : rendu sphère 384 médiane ~20,6 ms, texture 720×360
  ~343 ms (Node, machine partagée — ordre de grandeur).

Limite honnête : Nation (10 000), Planète (35 000) et le mode
100 000 000 sont désormais architecturés et mécaniquement
atteignables (cohortes productives, pays compté, implantations
villes, densification verticale), mais **non prouvés par un bot
jusqu'au bout** dans ce chantier : le bot équilibré prouve
Cité an 53, pas encore Nation/Planète. C'est le prochain
chantier d'équilibre fin d'arc, à mesurer sur 150-250 ans.

## Journal — navigation fluide et zoom continu (2026-12-31)

Retours de Pablo après test iPhone de la version 30 points :
« Je trouve encore imparfait la navigation, parfois on dézoome et
c'est la page complète qui dezoome, ou l'inverse. On dirait
également que ce n'est pas hyper fluide. » Puis : « Aussi c'est
impossible de dézoomer du village jusqu'à la vue de la planète ni
l'inverse, donc si possible corriger celle ».

Causes trouvées : seul le canvas avait `touch-action:none` (un
pincement commencé sur un bouton/badge/feuille zoomait la page sur
iOS Safari, `gesturestart` non bloqué) ; pincement ancré au centre
initial sans suivre les deux doigts ; lever un doigt après un
pincement tuait le pan du doigt restant ; zoom sphère plafonné sans
redescente possible vers pays/ville/village ; aucun lissage/inertie
pan ; re-rendu du panneau toutes les 1,1 s même pendant un geste ;
`getBoundingClientRect` à chaque pointermove ; sphère recalculée
en pleine résolution à chaque frame de pivot.

Correctifs (branche `navigation-fluide`) : `touch-action` sur toute
la zone carte et ses contrôles, `manipulation` sur le reste (anti
double-tap zoom), `overscroll-behavior:none`, blocage
`gesturestart/change/end` hors champs de saisie, filet touchmove
multi-doigts sur la carte, scroll de la feuille préservé
(`pan-y` + contain) ; pincement ancré au centre courant des deux
doigts avec pan du centre, bascule 2→1 doigt sans saut, inertie pan
avec freinage, double-tap zoom vers le point, molette/trackpad
lissés vers une cible ancrée au curseur (deltaMode + ctrl pincement
gérés) ; **zoom continu village ↔ planète** au pincement, à la
molette et aux boutons, hystérésis aux seuils (entrée sphère sous
100 px/unité, sortie à 128), taille de sphère synchronisée à
l'échelle continent/planète ; aucun re-rendu DOM ni mini-carte
pendant un geste, rect canvas mis en cache, sphère en résolution
réduite pendant le pivot (nette au repos).

Mesures headless (390×844 DSF3 / 1280×860, gestes synthétiques
1,6 s — ordres de grandeur, pas un iPhone réel) : pan mobile
max 66,7 → 33,4 ms, p95 49,9 → 33,4 ms ; sphère mobile frames
47 → 62 sur la même durée, médiane 33,3 → 16,8 ms ; sphère bureau
médiane 33,3 → 16,7 ms ; bascule 2→1 doigt : pan après levée
0 → 0,057 unité ; inertie : dérive après relâchement 0 → 0,11
unité. Tests Playwright : pincement continu village→planète et
planète→village (mobile), molette continue aller-retour (bureau),
zoom page = 1, scroll feuille sans pan carte, zéro erreur console.
Suite événements : échec « histoires trop semblables » préexistant
sur la branche de base, inchangé par ce chantier (sim/events non
touchés).

## Journal — PWA installable (2026-12-31)

Choix de Pablo : « Transforme GENÈSE en app installable (PWA) » plutôt
qu'une app iOS native (TestFlight/App Store = compte développeur Apple
99 $ US/an + signature ; la PWA donne plein écran, icône, hors ligne,
gratuitement).

Livré (branche `pwa-installable`) : `manifest.webmanifest` (standalone,
scope/start_url relatifs corrects en sous-chemin GitHub Pages, fr,
couleurs Chronique vivante) ; icônes procédurales pousse-sur-planète
192, 512, maskable 512, apple-touch 180 + SVG source ; `sw.js`
réseau-d'abord pour pages/code (jamais de vieille version coincée),
cache d'abord pour les icônes, repli navigation hors ligne, bannière
de mise à jour, sauvegardes localStorage intactes ; meta
apple-mobile-web-app + titre d'écran d'accueil ; aide à l'installation
discrète à l'intro (étapes iPhone Safari → Partager → Sur l'écran
d'accueil, masquée une fois installé ou refusée) et carte dans Vue,
invite native `beforeinstallprompt` là où elle existe ; transfert de
sauvegarde Safari → app : export dans Vue, import dès l'écran
d'accueil de l'app, aller-retour testé en navigateur.

Particularité d'outillage : le connecteur GitHub de Muse ne pousse
que des fichiers texte, et l'écriture d'un workflow Actions est
refusée (403, permission Workflows absente). Les PNG générés par
`tools/generate-icons.py` sont donc intégrés en data URI base64 dans
le manifeste et le lien apple-touch-icon (acceptés par Chromium et
Safari récent) ; le SVG reste en fichier. Si un jour les PNG peuvent
être poussés en fichiers, les remplacer et alléger le manifeste. Pas d'écrans de démarrage iOS
par taille d'appareil : `background_color` + icône suffisent, éviter
l'usine à gaz.

Limites honnêtes PWA iOS : pas d'invite d'installation native (étapes
manuelles Safari), sauvegarde séparée de Safari (d'où l'export/import),
stockage soumis aux politiques iOS (exporter avant de changer
d'appareil), pas de notifications push dans ce chantier.

## Journal — planète entière jouable (2026-12-31)

Retour Pablo (10 h 29, screenshots iPhone, partie « Kali ») : rectangle
de la carte locale visible à l'échelle Pays (« limitation à la
frontière du village ») et zoom sur un autre continent qui ramenait à
sa propre ville. Diagnostic confirmé : une seule carte locale 2×2
simulée, continents de la sphère décoratifs, sortie de sphère toujours
vers la capitale.

Architecture livrée (branche `planete-jouable`) :
- `src/world.js` nouveau, source géographique unique : continents
  nommés + îlots par graine, champ d'élévation/humidité, terrain
  lat/lon (biomes, côtes, montagnes, rivières/lacs régionaux), villes
  mondiales. La texture sphère, le sol des régions, les voisins et la
  colonisation lisent le même champ. Capitale lat 0,42 / lon −0,6,
  région = carte locale 0..2 centrée sur un point lat/lon.
- Terrain continu sans rectangle : fond régional étendu échantillonné
  dans le champ planétaire + cœur détaillé ; cœur historique de la
  capitale fondu en alpha sur les bords (placement/sauvegarde intacts).
  Caches LRU bornés, génération paresseuse par région visitée.
- Zoom focal réel : pincement/molette/boutons/double-tap/tap marqueur
  descendent vers le point visé (inverseProject), dézoomer rouvre la
  sphère centrée sur le lieu regardé, ⌂ ramène à la capitale. Deux
  pièges corrigés au playtest : sortie de sphère dès le seuil Pays
  (sinon syncCam traversait sans déplacer le focus) et entrée sphère
  dès le seuil Continent (sinon rotation périmée centrée capitale).
- Monde habité : 3 voisins proches historiques + villes sur les autres
  continents dès la fondation (graine 42 : 5 continents majeurs,
  7 îlots, 13 villes distantes de 120 à ~5 300 hab.), visitables au
  sol, diplomatie/commerce/alliance/guerre branchés, routes en arcs.
- Colonisation : technologie Navigation hauturière (ère 2), échelle
  Ville, coût et durée selon distance (ex. 10 326 km = 61 jours),
  expédition en transit visible sur la sphère, colonie = vrai lieu
  zoomable qui grandit en cohorte et contribue au pays. Avant les
  conditions, l'UI liste honnêtement ce qui manque ; guerre/commerce
  outre-mer bloqués sans navigation avec raison.
- Migration sans perte : anciennes parties géoréférencées, villes
  mondiales ajoutées, bâtiments/population/stocks conservés (testé).

Chiffres : génération planète+villes ~2 ms/graine (4 graines en
8,3 ms) ; texture sphère 720×360 ~300 ms une fois par saison ;
frames sphère mobile headless médiane 16,7 ms, p90 16,7 ms.
Playtests joueur mobile 390×844 et bureau : village → planète →
pivot autre continent → zoom sol (Port-cendre, 2 457 hab.) → retour
⌂ ; colonisation complète Solméra/Kharéos jusqu'à la colonie au sol
et dézoom sphère centrée sur elle. Zéro erreur console, 2 boucles.
Suites : planète jouable (nouvelle), planète, npm test, gameplay,
30 points, PWA vertes ; événements : échec « histoires trop
semblables » préexistant documenté, inchangé.

Limites honnêtes : les régions distantes vivent en cohortes +
clusters dessinés, pas en agents individuels bâtiment par bâtiment ;
on ne construit pas encore directement dans une colonie visitée
(elle grandit et contribue) ; l'arc complet jusqu'à 100 M reste non
prouvé par bot (voir chantier 30 points). Prochaines tranches
possibles : construction locale dans les colonies, notables des
villes distantes, frontières/politique par continent.

## Journal — 2026-12-31 : graines, biomes rares, rivaux lents

Demandes de Pablo (10 h 45) : choix/partage de graine, biomes ou
continents plus rares, colonies et pays adverses plus lents au départ.

**Graine de planète.** Champ optionnel à la fondation (texte libre,
ex. « Kali-42 », borné 48 caractères), bouton 🎲, aperçu vivant :
mini-carte planétaire + résumé (continents, îlots, civilisations,
terres rares) sans lancer la partie. Vide = graine lisible tirée au
hasard (« Brume-777 ») puis affichée. En partie : graine dans Vue
(carte copiable + partage) et Monde ; lien `?graine=…` préremplit
l'écran d'accueil sans écraser une sauvegarde (confirmation avant
nouvelle partie inchangée), `navigator.share` sur mobile sinon copie.
Même graine = même planète, mêmes continents, biomes et villes
prouvé par test ; graine texte sauvée/restaurée ; sauvegardes
existantes intactes.

**10 terres rares** (couche procédurale par graine, RNG séparé pour
ne pas déplacer la géographie existante ; capitale toujours en biome
accueillant) : 🌋 Terres de cendre fertile (nourriture/pierre, risque
éruption), 🏝️ Archipel des marées (commerce ×1,5, tempête),
🏜️ Désert des oasis d'or (pièces, sécheresse), ⛏️ Toundra des filons
(pierre/pièces, hiver rude), 🌿 Jungle des remèdes (bois/savoir,
fièvre), 🌀 Anneau de la mer intérieure (croissance/commerce, marée
exceptionnelle), 🌫️ Terres de brume savante (savoir ×1,45,
égarement), 🪨 Canyon des échos (pierre, éboulement), 🌲 Forêt des
géants (bois ×1,6, incendie), 🌾 Steppe des vents (croissance/
nourriture, vent sec). Chaque terre rare : terrain spécial visible
sphère/continent/sol, effets réels sur croissance et contributions
des colonies/implantations et sur commerce/croissance des voisins,
famille d'événements procéduraux liée au foyer réel, découverte
récompensée (+8 faveur, chronique majeure, une seule fois).
Fréquences mesurées sur 600 graines : 24,1 % des continents
non-capitale, 2,30 terres rares/planète, 555/600 planètes avec au
moins une terre rare ; par biome 1,62 % (anneau) à 3,00 %
(volcanique) des continents.

**Rivaux lents au départ.** Courbe `rivalPace(année, difficulté)` :
22 % du rythme plein jusqu'à l'an 5, 42 % à 15 ans, 72 % à 30 ans,
100 % à 50 ans, 118 % à 80 ans, 132 % ensuite ; ×0,72 Paisible,
×1 Équilibré, ×1,38 Impitoyable. Voisins proches initiaux 10-48 hab.
(avant 18-90), villes distantes 70-~1 520 hab. (avant jusqu'à
~5 300), plafond et croissance saisonnière freinés par la courbe,
ère technique rivale propre (visible dans Monde, puissance de guerre
+16 %/ère). Colonies du joueur non ralenties.
Mesures bot équilibré, avant → après (médianes) :
- Graine 42 Équilibré an 5 : joueur 24 ; proches 73 → 31, distants
  652 → 175 (max 3 901 → 734). An 15 : joueur 135 ; proches 93 → 35,
  distants 818 → 200. An 30 : joueur 552 ; proches 124 → 55,
  distants 1 115 → 311. An 50 : joueur 1 713 ; proches 218 → 148,
  distants 1 778 → 781 (max 1 817, ère technique médiane 3).
- Graine 2026 an 50 : joueur 1 622, distants médiane 503 → 1 009
  (max 2 725) ; graine 7 an 50 : joueur 1 138, distants 654.
- Paisible 42 an 50 : joueur 2 652, distants 482, ère 2.
  Impitoyable 42 an 50 : joueur 1 428, distants 1 470 (max 2 271),
  ère 4 — la menace revient en fin de partie, sans game over.
Le joueur compétent mène les proches dès ~15 ans et la médiane
distante dès ~30 ans ; les plus grandes villes lointaines restent
comparables à 50 ans.

Suites : graines-biomes-rivaux (nouvelle, 645 vérifications),
planète jouable, planète, npm test, gameplay, 30 points, PWA vertes ;
événements : échec « histoires trop semblables » préexistant (5 textes
partagés A/D), inchangé. Playtests mobile 390×844 et bureau : lien
?graine=Kali-42 prérempli, aperçu, 🎲, fondation, copie presse-papier
vérifiée (« Kali-42 »), Monde biomes/rythme, visite continent rare →
découverte toast + chronique, zoom sol, sphère bureau. Zéro erreur
console, 2 boucles de captures.

Limites honnêtes : l'aperçu de graine révèle les terres rares (choix
assumé pour choisir sa planète) ; forme des continents inchangée
(anneau/archipel se distinguent par terrain, couleur et effets, pas
par une géométrie nouvelle, pour ne pas casser les parties) ;
construction directe en colonie visitée et arc 100 M toujours ouverts.

## Journal — 2026-12-31 : correctif safe-area PWA (retour Pablo 11 h 43)

Capture iPhone en app installée : l'en-tête (GENÈSE, pause/lecture/
vitesses/son) passait sous la barre de statut iOS — heure, signal et
batterie superposés au titre et aux boutons. Cause : `viewport-fit=cover`
+ `black-translucent` dessinent sous la barre de statut en standalone,
mais seul `safe-area-inset-bottom` était appliqué (navigation basse) ;
aucun `safe-area-inset-top` sur l'en-tête.

Correctif (`style.css` seulement) : variables `--safe-top/right/bottom/
left` alimentées par `env(safe-area-inset-*,0px)`, appliquées à
l'en-tête (bureau + mobile), aux modales plein écran (padding + hauteur
max), à la feuille (hauteur pleine et moitié plafonnées en tenant compte
de l'inset haut — en paysage, la feuille recouvrait les ressources),
à la navigation basse (encoches latérales), aux éléments ancrés sur la
carte (boussole, outils, placement, inspecteur) et à la bannière de mise
à jour. Inset = 0 en navigateur classique et sur bureau : aucun
changement là.

Vérification : Chromium headless 390×844, inset haut 47 px / bas 34 px
émulés via les variables + fausse barre de statut dessinée. Avant :
marque à 22 px, boutons à 26 px (sous l'heure). Après : marque 69 px,
boutons 73 px, ressources 125 px, feuille pleine collée sous l'en-tête
(165/166 px), modale et intro sous la barre de statut, paysage
844×390 encoches 47 px respectées des deux côtés, bureau inchangé
(en-tête 92 px, padding 8 px). Zéro erreur console, 2 boucles de
captures. Garde-fou ajouté à `tests/pwa.test.mjs`. Limite honnête :
le vrai iPhone de Pablo reste la preuve finale.

## Feuille de route — 28 fonctionnalités choisies par Pablo (2027-01-01)

Pablo a choisi 28 points parmi 50 proposés : **3, 5, 6, 8, 9, 10, 11,
12, 13, 14, 15, 16, 17, 19, 20, 21, 22, 23, 24, 27, 28, 29, 32, 33,
34, 35, 46, 50**. Une phase à la fois, livrée, testée, mergée, puis
confirmée en ligne avant la suivante ; captures et chiffres à chaque
rapport ; « mergé » et « en ligne » restent deux états distincts.

1. **Territoire** (6, 8, 9, 16) — construction directe dans les
   colonies, infrastructures linéaires, transports visibles qui
   livrent réellement, frontières planétaires. Critère : fonder une
   colonie outre-mer, y bâtir, la relier par une infrastructure et un
   transport visible, voir la frontière s'étendre sur continent et
   sphère.
2. **Monde vivant** (3, 5, 14) — faune/écosystèmes, catastrophes en
   chaîne, santé publique et épidémies voyageant par les routes.
3. **Peuple** (11, 12, 13, 15, 32) — généalogies, cultures/langues,
   religions vivantes, éducation de masse, quêtes de personnages.
4. **Politique mondiale** (17, 19, 20, 34) — traités à clauses,
   guerres au sol, ONU planétaire, âges d'or et décadences sans
   game over.
5. **Économie profonde** (21, 22, 23, 24) — marché mondial, monnaies
   et banques, chaînes de production, entreprises et magnats.
6. **Futur** (10, 27, 28, 29) — urbanisme vertical/extrême, course
   spatiale et autres planètes, IA de civilisation, transhumanisme.
7. **Âme du jeu** (33, 35, 46, 50) — prophéties, mystères par graine,
   arc 100 M prouvé par bots, ministre conseiller IA.

Règles permanentes de la feuille de route : performance mobile
mesurée à chaque phase ; cohortes + notables, jamais 100 M d'agents
individuels ; chaque système crée des décisions pour le joueur, pas
seulement des chiffres ; sauvegarde migrée sans perte à chaque phase ;
alertes graduées avant toute perte majeure, jamais de game over ;
événements procéduraux personnalisés au monde joué.

### Journal — Phase 1 Territoire (lancée le 2027-01-01)
- En cours : points 6, 8, 9, 16.

### Journal — Phase 1 livrée localement (2027-01-01)

- **6. Construction directe dans les colonies** : chaque implantation
  a un ID stable, ses bâtiments locaux, son stock, son logement, ses
  services, son moral et ses jours de nourriture. Construire choisit
  capitale ou colonie ; automatique, quantités ×5/×10/×50/×100 en
  projet et manuel au doigt avec fantôme vert/rouge utilisent les
  mêmes coûts nationaux croissants, chantiers et zéro superposition.
  Le terrain réel de la région refuse eau et terrains incompatibles
  avec raison en français. Les villes rivales restent non
  constructibles. Les habitants développent aussi l'essentiel
  eux-mêmes avec le stock local (logement, fermes, services) : une
  colonie ignorée ne reste pas un campement figé, le joueur oriente
  et accélère.
- **8. Infrastructures linéaires** : route, aqueduc régional, canal,
  route maritime balisée, voie ferrée et ligne électrique, selon
  palier/technologies. Tracé automatique au grand cercle (le moteur
  accepte un tracé personnalisé, l'UI de cette phase propose
  l'automatique), coût/durée/entretien selon km et terrain échantillonné
  sur la planète, refus honnêtes (route transocéanique, canal
  transocéanique, doublon, banquise, ressources). Effets réels :
  vitesse/capacité de transport, commerce, eau, énergie, services et
  moral ; état dégradé si le trésor ne suit pas, alertes graduées.
- **9. Transports réels visibles** : caravane, convoi routier, navire
  marchand, péniche et train de fret selon eau et infrastructures.
  La cargaison est prélevée au départ, voyage en jours réels, se voit
  sur carte locale/continent/sphère, puis livre au stock de
  destination. Risque annoncé avant départ, perte bornée à 12 %,
  jamais de perte surprise majeure ; livraisons significatives au
  journal et à la chronique. Les surplus de colonies partent en
  convois automatiques visibles avec réserve locale, désactivables
  par colonie. La production des implantations vit d'abord dans leur
  stock local ; seules les taxes remontent directement.
- **16. Frontières planétaires** : revendications colorées du joueur,
  des colonies, alliés, hostiles et autres rivaux sur Pays, continent
  visité et sphère (clippées au disque), légende dans Monde →
  Territoire, bord en tirets et alerte quand les revendications se
  chevauchent. Le rayon grandit avec population, bâtiments, niveau/
  ère et infrastructures reliées.

Critère d'acceptation mesuré (graine Kali-42) : colonie Nouvelle-Aube
fondée à 14 096 km après 83 jours de traversée ; marché, maison,
ferme, école automatique et clinique manuelle bâtis sur place ;
route maritime de 14 080 km ouverte (chantier 329 jours, coût
728 bois / 514 pierre / 1 541 pièces, entretien 1,27 pièce/jour) ;
convoi de 320 bois lancé, stock local 900 → 580, navire 83 jours,
risque annoncé 12 % borné ; frontière de la colonie élargie après
construction (rayon 0,179 → 0,183 rad dans le playtest) et visible
sur continent et sphère, zones disputées capitale/Sombreval/Belle-Rive
signalées.

Vérifications : nouvelle suite `npm run test:phase1` (44
vérifications : construction locale auto/manuelle, superposition,
infrastructures et refus, transport/délai/perte bornée, export
automatique, frontières/disputes, migration ancienne sauvegarde,
720 jours avec territoire en ~0,1 s). Suites vertes : npm test,
planète, gameplay, 30 points, PWA, planète jouable,
graines-biomes-rivaux (645 vérifications). Événements : échec
« histoires trop semblables » préexistant prouvé sur la base
(5 textes partagés A/D avant, 4 après), non attribué à la phase.
Bots : spam logement 40 ans toujours Colonie (pop 119, 619 jours de
famine) ; bot équilibré Village an 6, Bourg an 16, Ville an 31,
pays 1 613 hab. à 60 ans et 1 997 à 70 ans avec seulement deux
implantations fondées par le bot — Cité visée dans la fourchette
70-110 ans du plan, plus lente que l'ancien modèle abstrait parce
que les implantations mangent, se logent et exportent réellement ;
un joueur qui fonde et relie davantage de lieux ira plus vite.
Playtests Chromium mobile 390×844 et bureau 1280×860, 2 boucles de
captures regardées, parcours complet par l'UI (Monde → Territoire,
route maritime, convoi, Bâtir → colonie auto + manuel, sphère),
zéro erreur console.

Limites honnêtes : tracé d'infrastructure automatique seulement dans
l'UI (pas encore au doigt) ; quartiers-projets et merveilles restent
capitale seulement ; coûts de construction en colonie prélevés sur
les stocks nationaux (approvisionnement du pays), production et
convois gèrent les stocks locaux ; arc Nation → Planète → 100 M
toujours point 46, phase 7 ; vrai pincement iOS et verdict iPhone de
Pablo restent la preuve tactile finale.

Phase 2 (Monde vivant) pourra brancher : épidémies suivant les
convois et lignes, catastrophes endommageant infrastructures et
stocks locaux, faune/écosystèmes par territoire et biome.

### Phase 2 — Monde vivant (points 3, 5, 14) — livrée 2027-01-01

- **3. Faune et écosystèmes** (`src/living.js`, pur) : deux espèces
  endémiques par continent, une par îlot, signature du biome plus
  espèce de terre rare quand présente ; noms français composés par
  graine (forme + épithète unique), habitat lat/lon réel, visibles au
  sol, au Pays et sur la sphère, listées dans Monde → Monde vivant.
  Rôles à effets réels : nourriture, commerce, remèdes/savoir,
  transport, merveille vivante/moral, danger/risque. Politiques du
  joueur : protéger, domestiquer (technologie requise selon espèce),
  chasser, laisser libre, réintroduire après effondrement.
  Surexploitation, pression humaine, pollution et catastrophes font
  décliner ; alerte sous 22 % d'habitat, extinction possible,
  réintroduction sous protection. Rendements mensuels livrés au plus
  grand lieu du joueur du continent, volontairement modestes en
  libre pour ne pas nourrir le spam de logement.
- **5. Catastrophes en chaîne** : éruption, séisme, sécheresse,
  inondation, incendie, tempête, candidates selon géographie réelle
  (terre rare, terrain, côte, saison). Chaque chaîne est explicite et
  affichée en chips numérotées : signes avant-coureurs → impact →
  conséquences (hiver volcanique, récoltes maigres, migrations,
  agitation) → reconstruction. Dommages bornés aux stocks locaux et
  aux infrastructures Phase 1 (état plancher 18 %), facteur de
  récolte régional par étape, préparation et reconstruction par
  décision du joueur, warnings gradués, historique archivé, aucun
  game over, récupération toujours possible. Naissance naturelle
  rare et bornée (après l'an 2, cooldown 3 ans, max 2 actives).
- **14. Santé publique** : une épidémie suivie à la fois, nom
  procédural français, foyer d'origine, cas/guéris/morts/immunité par
  lieu, courbe des cas actifs relevée tous les 5 jours et dessinée en
  SVG dans Monde → Monde vivant. Propagation locale (densité,
  services eau/santé, niveau de santé, médecine moderne), par lignes
  Phase 1 ouvertes, par commerce de voisinage, et par convois réels
  exposés au départ (risque annoncé dans le plan de convoi, source
  tracée à l'arrivée). Décisions : quarantaine de lieu/port,
  quarantaine de ligne, investissement santé 0-5, recherche puis
  déploiement de remède selon ère/institutions. Effets bornés sur
  population, moral, commerce et croissance ; guérison et immunité ;
  warnings gradués, jamais d'effondrement surprise. L'ancien champ
  `epidemic` des événements devient un vrai foyer suivi.

Critère d'acceptation mesuré (graine Kali-42, playtest UI) :
Loutre des vents contraires domestiquée, rendement 14,8 → 51,1
pièces/mois à population égale (×3,5) ; éruption gravité 1,25 à
Nouvelle-Aube préparée à 50 %, chaîne traversée jusqu'à l'hiver
volcanique dans l'UI et chaîne complète de 6 étapes prouvée en test
avec dommages stocks/ligne et récupération ; « la cendre des eaux
basses » partie de la capitale, arrivée à Nouvelle-Aube par convoi
réel, 15 cas actifs dans 2 lieux, courbe de 20 points visible,
quarantaine du port appliquée puis manipulée par bouton UI.

Vérifications : nouvelle suite `npm run test:phase2` (51
vérifications : faune déterministe/domestication/déclin/
réintroduction, chaîne complète/warnings/préparation/
reconstruction, propagation par convoi isolée/quarantaines/remède,
migration ancienne sauvegarde sans perte, 720 jours en ~0,13 s).
Suites vertes : npm test, phase1, planète, gameplay, 30 points, PWA,
planète jouable, graines-biomes-rivaux. Événements : échec
« histoires trop semblables » inchangé (5 textes partagés A/D,
préexistant documenté Phase 1). Bots progression 60 ans : équilibré
Village an 6, Bourg an 15, Ville an 30, famine 0 ; libéral Ville
an 41 ; spam logement 40 ans toujours Colonie, pop 119, 491 jours
de famine — arc conservé après calibrage des rendements passifs de
faune (savoir passif réduit, sinon le spam débloque l'agriculture
trop tôt), raréfaction des crises naturelles et tirages du monde
vivant isolés sur un RNG indépendant pour ne pas décaler la
démographie. Playtests Chromium
mobile 390×844 et bureau 1280×860, 2 boucles de captures regardées
(épithètes dédoublonnées, pourcentage d'habitat sans casse,
étiquettes faune raccourcies), zéro erreur console, sphère mobile
médiane 16,7 ms / p90 16,7 ms en headless.

Limites honnêtes : une seule épidémie active suivie à la fois ;
faune par continent plutôt que micro-habitats individuels ;
catastrophes centrées sur un lieu/continent, pas de météo globale ;
crises naturelles rares, donc peu visibles en tout début de partie ;
vrai pincement iOS et verdict iPhone de Pablo restent la preuve
tactile finale ; arc Nation → Planète → 100 M toujours point 46.

Phase 3 (Peuple) pourra brancher : généalogies des notables touchés
par maladies/catastrophes, cultures et religions réagissant aux
crises traversées, éducation de masse réduisant rumeurs et
mortalité, quêtes de personnages nées des espèces protégées et des
lieux en quarantaine.

### Phase 3 — Peuple (2027-01-01, points 11, 12, 13, 15, 32)

- **11. Arbres généalogiques** : chaque agent porte parents, enfants,
  lignée nommée avec devise, génération, lieu et jour de naissance,
  talents hérités (bonus borné 16/talent depuis les scores des
  parents), trait et foi parfois transmis, marques de crise Phase 2.
  Mariages = alliances de lignées, rivalités quand un rôle convoité
  change de famille, prestige vivant (membres, rôles, fortune,
  générations, quêtes gagnées). Décès : archive des notables
  (plafond 700, ancêtres de vivants prioritaires), fortune transmise
  au conjoint et aux enfants, rôle repris par un enfant adulte sinon
  vacance annoncée ; chef de parti succédé par son enfant d'abord.
  UI Peuple → Lignées : fiche avec arbre navigable parents /
  grands-parents / conjoint / enfants sur 3 générations, dynasties
  avec alliances, rivalités et crises traversées.
- **12. Cultures et langues** : module pur `src/people.js`, culture
  déterministe par graine et lieu (nom, langue procédurale, 2 traits
  parmi 10 selon biome/terre rare, fête annuelle, valeurs ouverture/
  tradition/artisanat/foi/savoir). La colonie hérite de la culture
  mère puis diverge (distance, outre-mer, temps) ; routes, convois
  et festivals rapprochent ; tension = divergence × politique.
  Décision joueur : mélange, autonomie, assimilation. Effets bornés
  sur moral, agitation, commerce, savoir, recrutement, nourriture,
  dans la capitale comme dans chaque colonie. UI Monde → Cultures,
  foi et éducation, par lieu.
- **13. Religions vivantes** : foi fondée par le joueur ou prophète
  notable réel, probabilité renforcée pendant épidémie/catastrophe,
  nom né du contexte (lieu, espèce vénérée, crise). Adhérents par
  lieu, diffusion par temples, lignes Phase 1, prosélytisme,
  imprimerie et politique ; pèlerinages organiques et organisés
  (coût chiffré, temple requis) ; schismes quand une colonie
  divergente et rigoureuse s'éloigne (max 3 par religion).
  Décision joueur : tolérance, religion d'État, laïcité, synchronisée
  avec les lois. Effets moraux et politiques bornés (dérive des
  partis conservateur/progressiste), jamais de punition arbitraire.
  UI Politique → Foi et Monde.
- **15. Éducation de masse** : alphabétisation par lieu (cible selon
  écriture, écoles, universités, laboratoires, imprimerie, école
  obligatoire, traits culturels), investissement joueur 0-5 à coût
  croissant et entretien borné, niveau 2 = école obligatoire.
  Effets : savoir multiplié (borné), éducation des enfants,
  propagation et mortalité épidémiques réduites, mobilité des
  talents, fuite des cerveaux des colonies sans débouchés (alerte).
  UI Institutions → Savoir et culture et Monde.
- **32. Quêtes de personnages** : demandes nées du monde joué —
  espèce protégée/domestiquée/en déclin, épidémie et quarantaine,
  lignée, culture de colonie tendue, religion, faible
  alphabétisation, catastrophe, colonie affamée — textes français
  personnalisés (personnage, lignée, lieu, espèce, chiffres du
  moment), deux choix chiffrés, durée 120-240 jours, expiration
  sans réponse, refus avec conséquence. Résolution : effet durable
  selon le type, prestige de lignée, chronique majeure, historique.
  Naissance naturelle bornée (population du pays ≥ 45, max 3,
  cooldown 150 jours). UI Peuple → Quêtes.

Critère d'acceptation mesuré (graine Kali-42) : arbre 3 générations
navigable dans l'UI (parents, conjoint, enfants cliquables) ;
Nouvelle-Aube culture « Peuple des rives de Nouvelle-Aube », langue
mirosique contre dallorais à la capitale, divergence croissante sur
6 ans, tension apaisée par l'autonomie ; religion « Voie des
Marées » fondée par un prophète nommé, religion d'État puis
tolérance par décision, pèlerinage de 20 fidèles, schisme né dans
la colonie divergente ; alphabétisation capitale en hausse de plus
de 15 points sur 5 ans avec investissement niveau 2 + écoles +
université (57 % dans le playtest UI) ; quête « défendre Loutre des
vents contraires » acceptée par bouton UI, résolue en test avec
trace chronique, historique et prestige de lignée.

Vérifications : nouvelle suite `npm run test:phase3` (58
vérifications : généalogie/héritage de rôle, culture déterministe
et divergence, religion/pèlerinage/schisme, alphabétisation,
quête complète/refus/expiration, migration ancienne sauvegarde
sans `people` ni champs de lignée, aller-retour stable, 720 jours
avec 300 agents en ~0,7 s). Suites vertes : npm test, phase1,
phase2, gameplay, 30 points, PWA, planète jouable,
graines-biomes-rivaux, planète. Événements : échec « histoires
trop semblables » préexistant (4 textes partagés A/D, contre 5 en
Phase 2 — pas une régression). Bots progression : spam logement
40 ans toujours Colonie, pop 120, 437 jours de famine ; équivalent
10 min à ×16 Ville an 31, pop 1 123 ; équilibré strict Ville
an 74 — arc conservé, effets peuple bornés, tirages isolés sur
RNG indépendant. Playtests Chromium mobile 390×844 et bureau
1280×860, parcours complet par boutons (lignées, quête acceptée,
politique culturelle autonomie, pèlerinage, investissement
éducation niveau 3), 2 boucles de captures regardées (bouton de
politique actif illisible et carte éducation absente corrigés),
zéro erreur console.

Limites honnêtes : notables de la capitale seulement pour la
généalogie individuelle (colonies en cohortes + culture propre) ;
une religion « principale » pilote encore l'ancien champ `faith`
(foi, fête, temples) ; quêtes limitées aux contextes ci-dessus ;
vrai pincement iOS et verdict iPhone de Pablo restent la preuve
tactile finale ; arc Nation → Planète → 100 M toujours point 46.

Phase 4 (Politique mondiale) pourra brancher : traités entre
cultures et religions, guerres où les lignées perdent leurs
héritiers, assemblée planétaire des cultures, âges d'or portés
par une génération alphabétisée.

### Phase 4 — Politique mondiale (2027-01-01, points 17, 19, 20, 34)

- **17. Traités détaillés** : module pur `src/politics.js`, 7 clauses
  négociables une à une (commerce, non-agression, passage des
  convois, tribut, protection, mariage dynastique, respect des
  cultures et des fois), durée 1-30 ans, coût/gain/affinité affichés
  par clause. Acceptation 0-100 selon relation, réputation,
  tempérament, culture/langue, religion, rythme rival lent, poids
  et durée : 55+ signe, 42-54 contre-propose, sous 42 refuse.
  Effets réels : revenu commercial, convois admis et moins risqués,
  tribut annuel, protection dans la puissance militaire, mariage
  entre lignées Phase 3, tensions culturelles en baisse. Rupture
  graduée (réputation, relations, sanctions possibles). Rivaux
  proposent selon tempérament et culture. UI Monde → Politique
  mondiale.
- **19. Guerres au sol** : armée levée depuis un lieu réel,
  commandant notable et lignée, marche/navigation le long du
  chemin géographique et des infrastructures, visible sol/Pays/
  continent/sphère avec route braise en tirets. Ravitaillement,
  moral, météo, terrain, culture indépendante et ère technique
  comptent ; batailles mensuelles bornées en log (un rapport de
  force écrasant ne finit plus la guerre en un mois), siège,
  pertes des deux côtés, héritier notable pouvant tomber et être
  archivé. Occupation/annexion récupérable (culture conservée),
  défaite = territoire et trésor perdus, jamais la partie,
  warnings gradués, paix négociée scellée par traité.
- **20. ONU planétaire** : assemblée nommée procéduralement à
  l'ère moderne (Cité, ou Ville lettrée 900+ avec Imprimerie, ou
  Électricité), sièges pondérés population/échelle/ère, 5
  résolutions (ports ouverts, santé mondiale branchée Phase 2,
  espèces, droits des cultures, sanctions), campagne diplomatique
  chiffrée avant vote, adoption à 50 % des voix pondérées,
  effets 5 ans. Sanctions niveau 1-3 : commerce ralenti, conformité
  payée ou défiance avec embargo prolongé et réputation entamée.
- **34. Âges d'or et décadences** : 6 phases (essor, âge d'or,
  maturité, décadence, effondrement partiel, renouveau),
  indicateurs prospérité/culture/stabilité/éducation Phase 3,
  corruption qui monte avec taxes, inégalités et longue prospérité,
  effets bornés commerce/savoir/moral/agitation/recrutement.
  Décisions annuelles : réforme anti-corruption, redistribution,
  mécénat, austérité. Effondrement partiel sans game over,
  génération alphabétisée porte le renouveau.

Critère d'acceptation mesuré (graine Kali-42, playtest UI mobile
390×844 et bureau 1280×860) : « Charte des Deux Lignées avec
Sombreval » signée à 83/100, clauses commerce + respect + passage
+ mariage (Éli Granit × Romy Sombreval), convoi admis par le
passage et revenu mensuel en test ; campagne « Colonne des Chênes
de Capitale » commandée par Lina Cendre, 2 008 km jusqu'à
Belle-Rive, 387 combattants contre ~31, siège 21 %, pertes 5/3,
armée et route visibles au Pays et sur la sphère, paix négociée
par bouton UI (2 traités actifs ensuite) ; assemblée « Conseil des
Peuples de la Planète », santé mondiale estimée 86 % avant
campagne, adoptée après campagne + vote par boutons ; décadence
corruption 58 % / inégalités 72 %, réforme anti-corruption par
bouton UI ramenant la corruption à 34 %.

Vérifications : nouvelle suite `npm run test:phase4` (60
vérifications : traité multi-clauses/effets/rupture, refus et
proposition rivale, campagne/siège/bataille/paix, annexion,
assemblée/campagne/vote/sanctions conformité+défiance, âge d'or →
décadence → réforme/redistribution → sortie, migration ancienne
sauvegarde sans `politics` avec accord/alliance/guerre hérités,
aller-retour stable, 720 jours avec 300 agents en ~1,0 s).
Suites vertes : npm test, phase1, phase2, phase3, gameplay,
30 points, PWA, planète jouable, graines-biomes-rivaux, planète.
Événements : échec préexistant « histoires trop semblables »
(6 textes partagés A/D contre seuil 2 ; 4 en Phase 3 — trajectoires
décalées par les effets politiques bornés, pas de nouvelle famille
générique). Bots progression : spam logement 40 ans toujours
Colonie, pop 127, 596 jours de famine ; équilibré Village an 5,
Bourg an 14, Ville an 28, pop 1 394 à 80 ans, famine 0 ;
10 min à ×16 Ville an 31, pop 1 104 — arc conservé, guerre jamais
requise. Playtests Chromium mobile et bureau, parcours complet
par boutons, 2 boucles de captures regardées (étiquette d'armée
raccourcie pour ne pas couvrir la capitale), zéro erreur console.

Limites honnêtes : une seule campagne à la fois ; assemblée
incluant les voisins outre-mer non contactés dès le déblocage
moderne ; effets santé/espèces/cultures des résolutions agrégés
dans `politicsEffects()` et branchés au commerce/moral, pas encore
à chaque micro-mécanique Phase 2/3 ; traités suspendus par une
guerre non réactivés automatiquement après la paix ; vrai
pincement iOS et verdict iPhone de Pablo restent la preuve
tactile finale ; arc Nation → Planète → 100 M toujours point 46.

Phase 5 (Économie profonde) pourra brancher : marché mondial sur
traités de commerce, sanctions et tributs ; monnaies/banques sur
réputation, guerres et cycles ; chaînes de production sur passage
des convois et stabilité ; entreprises et magnats enrichis ou
ruinés par mariages dynastiques et campagnes.

### Phase 5 — Économie profonde (2027-01-01, points 21, 22, 23, 24)

- **21. Marché mondial dynamique** : nouveau module pur
  `src/economy.js`, 6 biens (nourriture, bois, pierre, minerai,
  métal, produits) avec prix mensuels, historique et courbes SVG
  dans Monde → Économie profonde. Les prix bougent selon stocks et
  offre des colonies/rivaux, récoltes et saison, catastrophes
  Phase 2, guerres, sanctions et traités Phase 4 ; un choc nouveau
  (sanction/guerre) saute immédiatement au lieu d'être lissé.
  Acheter/vendre exige un traité de commerce et passe par un vrai
  convoi Phase 1 : cargaison prélevée au départ, risque annoncé
  borné, vente payée seulement à la livraison sur la quantité
  livrée, import livré au stock local. Spéculation possible avec
  avertissements (prix extrême, guerre, sanctions, quarantaine) et
  alertes de choc de prix.
- **22. Monnaies et banques** : monnaie nommée procéduralement
  depuis la culture capitale, banque centrale nommée, masse
  monétaire, niveau des prix, inflation, confiance, taux directeur
  et réserves. Décisions : émettre, resserrer, assouplir,
  renforcer les réserves, garantir les dépôts, recapitaliser.
  Dette souveraine avec service mensuel mesuré, remboursement,
  prêts entre nations et aux compagnies, monnaie unique négociable
  par traité à l'ère moderne. Krach seulement après une phase de
  tension annoncée (risque lissé par paliers), pertes bornées,
  reprise par garantie/recapitalisation, aucun game over.
- **23. Chaînes de production** : nouveaux bâtiments mine,
  fonderie et banque (sprites procéduraux, catégories Construire,
  métiers mineur/fondeur/banquier). Stocks intermédiaires minerai,
  métal et produits par lieu, transportables par convois et
  exportés automatiquement par les colonies au-delà de réserves.
  Extraction (mine/carrière) → fonderie → usine, artisanat en
  parallèle ; goulot nommé par lieu (extraction, minerai, métal,
  capacité saturée…), spécialisation selon biome/terre rare,
  produits finis à forte valeur pour le marché mondial.
- **24. Entreprises et magnats** : notables fondateurs, compagnies
  nommées en 6 secteurs, employés, revenu/profit mensuels, taxes,
  dividendes, dette et influence cumulative. Fondation naturelle
  ou encouragée par le joueur ; au-delà d'un seuil de richesse et
  d'influence, choix politique explicite : partenariat
  public-privé, taxe exceptionnelle, prêt bancaire public,
  laisser-faire ou nationalisation. Faillites bornées et racontées ;
  guerres, sanctions, krachs et mariages dynastiques enrichissent
  ou ruinent.

Critère d'acceptation mesuré (`npm run test:phase5`, 64
vérifications) : sanctions niveau 2 renchérissent la nourriture
de plus de 8 % immédiatement et le métal aussi, cause affichée ;
choc de guerre lointaine +18 % et plus sur les produits ; émission
monétaire fait monter l'inflation de plus de 1,2 point en 8 mois,
puis resserrement + réserves la font redescendre ; chaîne complète
extraction > 40 minerai/mois, fonderie > 20 métal/mois, produits
finis > 25/mois, goulot « extraction insuffisante » nommé sans
mine ni carrière, produits vendus par convoi et encaissés à la
livraison ; compagnie fondée par un notable, revenu mensuel réel,
seuil de richesse supérieur au trésor déclenchant alerte et choix
politique, partenariat bornant l'influence à 34 % ; dette
souveraine, service mesuré, remboursement, prêt à une nation et
monnaie unique adoptée en test ; tension financière annoncée avant
tout krach. Playtest Chromium mobile 390×844 et bureau 1280×860,
parcours par boutons UI (vente par convoi lancée, émission
+1 387 pièces et masse monétaire 101 → 114, partenariat magnat),
2 boucles de captures regardées — boutons compagnie « undefined »
et boutons banque en ovales corrigés entre boucles — zéro erreur
console.

Vérifications : suites vertes npm test, phase1, phase2, phase3,
phase4, phase5 (720 jours économie en ~1,1 s), gameplay, 30 points,
PWA, planète jouable, graines-biomes-rivaux (645), planète.
Événements : échec préexistant « histoires trop semblables »
(5 textes partagés A/D contre seuil 2 ; 6 en Phase 4, pas une
régression). Migration ancienne sauvegarde sans `economy` ni
stocks intermédiaires testée sans perte ; aller-retour stable.

Limites honnêtes : l'ancien commerce de voisinage (acheter du grain
/ vendre du bois chez un voisin, une caravane par mois) reste
instantané et borné ; seul le marché mondial passe par convois
réels. Une seule monnaie du joueur et une union à la fois ; prix
mondiaux agrégés, pas de carnet d'ordres par nation ; compagnies
limitées à la capitale et aux colonies du joueur ; vrai pincement
iOS et verdict iPhone de Pablo restent la preuve tactile finale ;
arc Nation → Planète → 100 M toujours point 46, Phase 7.

Phase 6 (Futur) pourra brancher : urbanisme vertical sur
compagnies et chaînes ; course spatiale financée par marché,
banques et magnats ; IA dans le jeu sur marchés et production ;
transhumanisme sur éducation, santé et entreprises de remèdes.

### Phase 6 — Futur (2027-01-01, points 10, 27, 28, 29)

- **10. Urbanisme vertical** : nouveau module pur `src/future.js`,
  technologie Architecture extrême (ère Cité) et quatre formes
  bâtissables à la capitale et dans les colonies — tour du ciel
  (240 hab.), dôme climatique (180, eau recyclée), cité
  souterraine (210, roche/montagne), ville flottante (170, sur
  l'eau ou la rive, seule exception aquatique). Sprites
  procéduraux, LOD distinct (tour 34 px de haut), coûts en
  métal/pièces des chaînes Phase 5, énergie comptée (électricité,
  usines, lignes) : sous-alimentées, les formes extrêmes coûtent
  du moral et des pannes bornées annoncées par alerte graduée.
- **27. Course spatiale** : système solaire déterministe par
  graine (étoile nommée, lune nommée, 4 à 6 planètes sœurs avec
  habitabilité, climat, ressources), nouvelle échelle **Système**
  (dézoom planète → système, bouton −, badge, Monde → échelles).
  Missions chiffrées avec durée et risque annoncés, échec partiel
  borné jamais la partie : satellite (18 j, catastrophes vues
  plus tôt), station orbitale, sonde (cartographie les planètes
  sœurs), base lunaire et colonie planétaire. Financement trésor,
  dette souveraine Phase 5 ou cofinancement magnat. Les colonies
  hors-planète sont de vraies implantations zoomables jusqu'au
  sol, constructibles, comptées dans la population du pays,
  contributives chaque mois (savoir, métal, produits) contre un
  ravitaillement payé et annoncé ; aucun convoi ni route terrestre
  ne les dessert, aucune frontière terrestre sur la sphère mère.
  Rivalité spatiale lente au départ, comme les rivaux terrestres.
  Architecture prête pour plusieurs planètes : chaque corps est
  un lieu stable, une colonie par corps pour l'instant.
- **28. IA dans le jeu** : technologie Intelligence artificielle
  (ère Nation), IA nommée depuis la culture, 3 niveaux de
  capacité, aide mesurable recherche/production/marchés
  (niveau 2 ≈ +8 %), politiques garde-fous/équilibre/autonomie,
  alignement et dérive, dilemme gradué avant crise, audit humain
  payé, rébellion logicielle contenue et bornée — jamais de
  perte surprise de la partie. Dilemmes branchés compagnies,
  temples et lois existantes.
- **29. Transhumanisme** : technologie Biotechnologie (ère
  Nation), choix de société explicite (santé publique encadrée,
  marché libre inégalitaire, interdiction respectée),
  augmentations de notables nommés (longévité +35 ans, cognition,
  corps renforcé), vieillissement réellement ralenti après 45 ans
  et seuils de mortalité décalés, coût réduit par l'alphabétisation
  Phase 3 et les compagnies de remèdes Phase 5, inégalités et
  agitation mesurables selon la politique choisie.

Critère d'acceptation mesuré (`npm run test:phase6`, 63
vérifications) : système Kali-42 déterministe (Soleil des
veilleurs, lune Foudre de fer, 6 planètes de 36 à 78 %
habitables) ; tour du ciel +240 logement mesuré, ville flottante
sur l'eau seulement, déficit énergétique alerté ; satellite
lancé par dette puis en orbite, station habitée, sonde
cartographiant 6 planètes, base lunaire Port-Foudre (90 hab.,
constructible, contribution mensuelle contre ravitaillement),
colonie planétaire Nouvelle-Éclat fondée et comptée dans le
pays ; IA Gestionnaire +8 % mesurable, dilemme de dérive tranché
par décision, audit efficace, crise contenue ; notable de 72 ans
augmenté +35 ans après choix de société, vieillissement
0,42 an/an mesuré, marché libre plus inégalitaire que l'encadré,
interdiction respectée ; migration ancienne sauvegarde sans
`future` sans perte, aller-retour stable ; 720 jours futur en
~0,55 s. Playtests Chromium mobile 390×844 et bureau 1280×860,
parcours complet par boutons UI (tour bâtie au clic, satellite
lancé → vue Système, chaîne spatiale complète, sol lunaire
visité, IA niveau 2 déployée + garde-fous, politique encadrée +
augmentation), 2 boucles de captures regardées — étiquettes du
système étalées (angle d'or, décalage radial, allègement mobile)
entre boucles — zéro erreur console, frame mobile ~1,4 ms en
headless.

Vérifications : suites vertes npm test, phase1 (44), phase2
(51), phase3 (58), phase4 (60), phase5 (64), phase6 (63),
gameplay (spam logement 20 ans : pop 91, toujours Colonie),
30 points, PWA, planète jouable, graines-biomes-rivaux (645),
planète. Test carte mis à jour : la ville flottante est la seule
exception aquatique légitime. Événements : échec préexistant
« histoires trop semblables » (5 textes partagés A/D contre
seuil 2, comme en Phase 5, pas une régression).

Limites honnêtes : une colonie par corps céleste et pas encore
de construction de spatioport hors-planète ni de missions entre
colonies ; sol hors-planète rendu avec le terrain régional +
teinte/dôme/ciel étoilé, pas un générateur de surface par planète ;
IA et transhumanisme débloqués à l'ère Nation, donc fin d'arc ;
vrai pincement iOS et verdict iPhone de Pablo restent la preuve
tactile finale ; arc Nation → Planète → 100 M toujours point 46,
Phase 7.

Phase 7 (Âme du jeu) pourra brancher : prophéties sur IA,
religions et lignées augmentées ; mystères planétaires sur
planètes sœurs et terres rares ; arc 100 M sur urbanisme extrême,
colonies hors-planète et cohortes ; assistant conseiller sur
alertes, IA déployée et objectifs de saison.

### Phase 7 — Âme du jeu (2027-01-01, points 33, 35, 46, 50) — feuille de route complétée

Dernière phase : les 28 fonctionnalités choisies par Pablo sont livrées
en 7 phases. Module pur `src/soul.js`, état `this.soul` sérialisé,
tirages sur RNG indépendant (`soulRoll`), UI Monde → Âme du jeu.

- **33. Prophéties** : 8 familles conditionnelles (famine, épidémie,
  révolte, guerre, espèce, IA, âge d'or, héritier) annoncées par un
  oracle ou un prophète notable de talent foi, échéance datée 1-3 ans,
  trois interprétations (littérale, politique, foi), moyen de déjouer
  explicite. Réponses : se préparer (effets concrets : grain, quarantaine,
  apaisement, garde-fous IA, protection d'espèce), défier, embrasser.
  Issues : accomplie, amortie, déjouée, dissipée — jamais de punition
  arbitraire, effets bornés faveur/foi/agitation/savoir, chronique
  personnalisée (population, moral, taxes, trésor, langue).
- **35. Mystères planétaires** : 5 vérités déterministes par graine
  (Jardin orbital, Première Cité engloutie, Signal de l'étoile sœur,
  Mer sous la mer, Bibliothèque de glace — Kali-42), enquête en
  4 étapes (signal, ruine, artefact, révélation) avec prérequis,
  coûts et deux choix par étape, sites liés terres rares / fond marin /
  planète sœur Phase 6, révélation publiée ou gardée secrète avec
  bonus durable borné (recherche, nourriture ou commerce).
- **46. Arc 100 millions prouvé** : mégalopoles-cohortes dès Nation +
  Architecture extrême (capacité initiale 400 000, max 24, densification
  ×2,6, investissements services/nourriture, dégradation lente sans
  entretien, taxes/savoir/industrie proportionnels), comptées dans
  `countryPop()`, croissance logistique bornée −2 % à +6,8 %/an selon
  services, nourriture, alphabétisation, IA, urbanisme extrême, unrest,
  inflation et difficulté. Paliers datés Nation 10 k → Planète 35 k →
  100 k → 1 M → 10 M → 50 M → 100 M, mode planétaire à 100 M.
- **50. Ministre conseiller** : analyse le pays réel (grain, logement,
  services, épidémie, espèce, inflation, dette, éducation, prophétie,
  mystère, mégalopoles, audit IA), propositions chiffrées et argumentées,
  acceptation = vraie action existante, refus répétés appris (type écarté
  720 jours), branché sur l'IA Phase 6 si déployée, jamais d'action
  sans accord du joueur.

Critère d'acceptation mesuré (`npm run test:phase7`, 58 vérifications) :
prophétie de famine déjouée par préparation + greniers pleins, prophétie
de révolte accomplie mais amortie ; mystère Kali-42 « La Bibliothèque de
glace » enquêté en 4 étapes jusqu'à révélation publiée, bonus recherche
×1,120, même graine = même mystère ; bot équilibré mature de 35 003
habitants à plus de 100 M en ~198 ans de simulation (8 mégalopoles,
plus de 100 investissements, auto-financé par taxes et industrie des
cohortes) — Cent mille âmes an 39, Premier million an 95, Dix millions
an 147, Cinquante millions an 183, Mode planétaire an 199 — en ~0,12 s,
120 mois supplémentaires à 100 M bornés, agents toujours ≤ 1 200 ;
négligence services/nourriture punie en croissance ; conseiller :
réserves critiques → achat de grain accepté produit l'effet annoncé,
deux refus appris ; migration ancienne sauvegarde sans `soul` sans
perte, mystère régénéré depuis la graine ; 720 jours en ~0,17 s.
Playtests Chromium mobile 390×844 et bureau 1280×860, parcours par
boutons UI (analyse du conseiller acceptée, oracle consulté + réponse
préparer, mystère étape 1, mégalopole Port-Aurores fondée et densifiée
à 1,04 M de capacité), 2 boucles de captures regardées — débordement
des boutons mégalopole et libellé de réponse corrigés entre boucles —
zéro erreur console.

Vérifications : suites vertes npm test, phase1 (44), phase2 (51),
phase3 (58), phase4 (60), phase5 (64), phase6 (63), phase7 (58),
gameplay (spam logement 20 ans : pop 91, toujours Colonie), 30 points,
PWA, planète jouable, graines-biomes-rivaux (645), planète. Événements :
échec préexistant « histoires trop semblables », 5 textes partagés A/D,
identique à la base Phase 6 mesurée en worktree — pas une régression.

Limites honnêtes : l'arc 100 M est prouvé depuis un état mature Planète
par politique de bot mensuelle, pas encore par une partie humaine
complète de la colonie à 100 M ; les mégalopoles sont des cohortes
gouvernées (capacité/services/nourriture), pas des cartes bâtissables
bâtiment par bâtiment ; une prophétie naturelle reste rare (consultation
manuelle toujours possible) ; le conseiller propose et exécute des
actions existantes, il ne joue pas à la place du joueur ; vrai
pincement iOS et verdict iPhone de Pablo restent la preuve tactile finale.

**Feuille de route 28 points / 7 phases : complétée.** Prochaine étape :
le verdict de joueur de Pablo sur l'app installée, avant tout nouveau
chantier.


## Chantier DA hybride B + axe planétaire (2027-01-01, lancé 21 h 47 EST)

Vision validée par Pablo à 100 % : nouvelle DA hybride B (cartes
crème, bordures nettes, pastilles colorées, gros boutons, aucun logo
permanent, vraie carte planète), départ pays ~10 000 habitants,
gouverner par budgets / grands projets / mandats au lieu d'acheter
chaque bâtiment, ères de pays. Corrections de Pablo : **aucun mode
Origines** (21 h 48) et **aucune migration de l'ancienne partie
Kali** (21 h 49) — on repart en neuf, minimum technique seulement
pour ne pas planter sur une ancienne sauvegarde.

Étapes livrées :
1. **Simulation** (`src/governance.js` + branchement `sim.js`) :
   `foundCountry()` capitale 6 000 + Valbrume 1 800 + Port-aux-Saules
   1 300 + Rocfendu 900 = 10 000, 52 bâtiments représentatifs,
   technologies d'un pays vivant, réserves ~41 jours. Budgets 8
   domaines (17/16/12/12/10/10/11/12 = 100), enveloppe fiscale
   mensuelle ~1 272 pièces au départ, capacités qui montent ou
   s'érodent, construction/densification visible trimestrielle par le
   poste le plus fort. Grands projets 8 (fonder-ville et colonisation
   au doigt), mandats négociables. Ères : Royaume naissant →
   Nation 250 000 → Puissance continentale 5 M → Civilisation
   planétaire 100 M → système 400 M, leviers qui montent d'échelle.
2. **Équilibre mesuré** (graine 42) : bot équilibré 10 000 →
   10 423 (an 1) → 12 161 (an 5) → 14 426 (an 10), nourriture
   41 jours, moral 58 %, capacités 75-86 % sauf culture/défense à
   arbitrer ; bot négligent (tout culture) : capacités nourriture et
   logement effondrées, famine, population en déclin dès l'an 5.
   Spam impossible par construction : aucun achat de bâtiment.
3. **DA hybride B** (`index.html`, `style.css`, `src/main.js`) :
   chip d'ère sans logo permanent, pastilles ressources colorées,
   navigation modules, panneau Gouverner Budgets/Projets/Mandats,
   sliders animés avec effet chiffré avant/après, pop-ups crème,
   objectif mandat/ère, anciens objectifs et achats individuels
   retirés de l'UI. Phases 1-7 regroupées dans les zones existantes.
4. **Vérifications** : `npm run test:da-planetaire` 32 vérifications
   (départ, slider, construction visible, projet au doigt abouti,
   mandat négocié/résolu/refusé, ères, ancienne sauvegarde sans
   crash, négligence, performance 5,3 ms/jour, UI sans logo ni
   Origines). Playtests Chromium mobile 390×844 et bureau 1280×860,
   parcours complet par boutons UI, captures regardées en boucles
   avec corrections (nav tronquée, bande sombre sous-onglets, toasts
   d'anciens objectifs, réserves initiales), zéro erreur console.

Limites honnêtes : arc 10 000 → Nation 250 000 mesuré sur 10 ans
(14 426) et extrapolé par ères, pas encore joué par bot jusqu'à
250 000 dans le nouveau modèle (l'arc 100 M phase 7 reste prouvé
depuis un état mature) ; vrai pincement iOS et verdict iPhone de
Pablo restent la preuve tactile finale.
