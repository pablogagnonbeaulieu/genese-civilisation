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
