---
version: alpha
name: GENÈSE — Hybride B planétaire
description: DA hybride B choisie par Pablo le 2027-01-01 : cartes crème très lisibles à bordures nettes, pastilles colorées, gros boutons tactiles, vraie carte planète au centre. Aucun logo permanent.
colors:
  ink: "#17233B"
  ink-soft: "#33415C"
  muted: "#64748B"
  bg: "#0B1D33"
  panel: "#FFF7E6"
  card: "#FFFDF4"
  card-raised: "#FFFFFF"
  line: "#17233B"
  line-soft: "#D8CFB8"
  sprout: "#A3E635"
  sprout-deep: "#65A30D"
  gold: "#F59E0B"
  river: "#0EA5E9"
  ember: "#E11D48"
  parchment: "#FFF7E6"
  on-sprout: "#17233B"
typography:
  display:
    fontFamily: "Iowan Old Style, Palatino Linotype, Palatino, Georgia, serif"
    fontWeight: 700
    letterSpacing: "0.18em"
  ui:
    fontFamily: "ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, sans-serif"
    fontSize: "15px"
    lineHeight: 1.5
  kicker:
    fontSize: "12px"
    fontWeight: 800
    letterSpacing: "0.14em"
    textTransform: uppercase
rounded:
  sm: "10px"
  md: "16px"
  lg: "22px"
  pill: "999px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "14px"
  lg: "22px"
  xl: "34px"
---

# GENÈSE — Design

Ce fichier dit comment GENÈSE doit avoir l'air et se ressentir. `AGENTS.md`
dit comment travailler sur le code ; ce fichier-ci dit comment dessiner
l'interface. Tout agent qui touche à l'UI lit ce fichier d'abord et réutilise
les tokens ci-dessus plutôt que d'inventer de nouvelles valeurs.

Format inspiré de la spécification DESIGN.md (Google Stitch) et des
collections publiques de fichiers DESIGN.md : tokens YAML en tête, puis le
raisonnement en prose, parce qu'un token dit quoi utiliser, pas où ni pourquoi.

## 1. Visual Theme & Atmosphere

**Une chronique vivante, pas un tableau de bord.** GENÈSE raconte l'histoire
d'un peuple, de trois voyageurs à une planète. L'interface doit ressembler à
un registre tenu à la lueur d'un feu : forêt profonde en fond, encre
parchemin, filets fins, titres en serif gravés comme une inscription.

- Ambiance : nocturne, organique, éditoriale. La carte est la scène ; le
  panneau est la chronique qui la commente.
- Densité : moyenne. Le jeu est riche (taxes, lois, foi, techno, peuple,
  chronique), mais chaque écran ne montre qu'une décision à la fois.
- Trois couleurs portent le sens, toujours les mêmes :
  **vert pousse** = croissance, progression, action principale ;
  **or** = décision, dilemme, moment historique ;
  **bleu rivière** = information, relations, moral.
  Le rouge braise ne sert qu'au danger réel (famine, alerte, refus).
- Le pixel art procédural de la carte fait partie de l'identité : on ne le
  remplace pas par des assets réalistes, on l'encadre mieux.

## 2. Color Palette & Roles

| Token | Hex | Rôle |
|---|---|---|
| `bg` | `#0C120C` | Fond général, la nuit de la forêt |
| `panel` | `#131A12` | Barre du haut, panneau latéral |
| `card` | `#1A2318` | Cartes, boutons au repos |
| `card-raised` | `#212D1F` | Survol, surface élevée |
| `line` / `line-soft` | `#2E3B2A` / `#232E20` | Filets et bordures, jamais plus clairs |
| `ink` | `#F2EFE3` | Texte principal, encre parchemin |
| `ink-soft` | `#D8DCC8` | Texte courant des paragraphes |
| `muted` | `#A9B39B` | Texte secondaire, légendes |
| `sprout` | `#BFEA3C` | Croissance, progression, onglet actif, action principale |
| `sprout-deep` | `#7FB069` | Dégradés de progression, état secondaire |
| `gold` | `#E9B949` | Décisions, dilemmes, traditions, merveilles, coûts |
| `river` | `#7FC8E8` | Information, moral, relations, science |
| `ember` | `#FF8A70` | Danger seulement : famine, épidémie, agitation |
| `parchment` | `#E6DCC4` | Murs des bâtiments sur la carte, accents chauds |
| `on-sprout` | `#141A0C` | Texte sur fond vert pousse |

Règles : une seule couleur d'accent par composant ; l'or ne sert jamais de
décoration gratuite, il annonce un choix ou un moment historique. Sur la
carte, les couleurs saisonnières du terrain restent désaturées pour que les
habitants, les fenêtres allumées et les merveilles ressortent.

## 3. Typography Rules

Deux voix seulement :

- **Display (serif)** : `Iowan Old Style, Palatino, Georgia, serif` — le nom
  GENÈSE, les titres de dilemmes et de traditions, les années de la
  Chronique, l'écran d'introduction et de victoire. Lettres espacées
  (`0.18em`) pour le logotype, jamais pour du texte courant.
- **UI (sans)** : pile système — tout le reste. Aucune police web : le jeu
  doit rester zéro dépendance et fonctionner hors ligne.

| Niveau | Taille | Poids | Usage |
|---|---|---|---|
| Logotype / victoire | 34–40 px | 700 serif, espacé | Intro, victoire |
| Titre de décision | 24 px | 700 serif | Dilemmes, traditions |
| Titre d'onglet | 19 px | 700 | `h2` du panneau |
| Section | 15 px | 700, vert pousse | `h3` du panneau |
| Corps | 15 px / 1.5 | 400 | Paragraphes, cartes |
| Secondaire | 13.5 px | 400, `muted` | Légendes, aides |
| Kicker | 12 px | 800, majuscules, `0.14em` | Étiquettes au-dessus des titres |
| Chiffres | tabular-nums | 700–800 | Ressources, statistiques, dates |

Les chiffres utilisent toujours `font-variant-numeric: tabular-nums` pour ne
pas danser quand ils changent.

## 4. Component Stylings

- **Boutons** : pilule (`999px`), fond `card`, filet `line`. Survol : filet
  vert pousse et fond `card-raised`, léger soulèvement. Actif (`.on`) : fond
  vert pousse, texte `on-sprout`, gras. Désactivé : opacité 0.38, jamais
  masqué — le joueur doit voir ce qui lui manque. Focus clavier : anneau
  visible `river`, jamais supprimé.
- **Onglets** : rangée de pilules segmentées ; l'onglet actif est vert
  pousse plein. Sur mobile ils passent sur deux rangées, cibles ≥ 40 px.
- **Cartes** : fond `card` en léger dégradé vers `panel`, filet `line-soft`,
  rayon 16 px, ombre douce. Aucune animation d'entrée : le panneau se
  re-rend toutes les ~900 ms, elle clignoterait.
- **Chips de ressources** : pilules `card` avec icône, valeur en gras
  tabulaire, étiquette en infobulle. État `warn` : filet et texte braise.
- **Barres de progression** : piste très sombre, remplissage dégradé
  `sprout-deep → sprout` ; braise si le niveau est dangereux.
- **Cartes de construction** : icône, nom gras, description `muted`, coût en
  or. Verrouillée : la condition de déblocage remplace la description. Le coût
  affiché est le coût **réel** (`costOf`, croissant avec le nombre déjà bâti),
  jamais le coût de base : le 100e immeuble ne coûte pas comme le premier, et
  le joueur doit le voir avant de cliquer. Durée de chantier affichée en
  semaines/mois ; un chantier en cours se voit sur la carte (échafaudage,
  progression), il ne loge ni ne sert encore.
- **Choix de dilemme** : pleine largeur, rayon 16 px, titre gras + conséquence
  en `muted` ; survol filet or et soulèvement. C'est le composant le plus
  important du jeu : il doit se lire comme une décision, pas un menu.
- **Chronique** : années en kicker or, filet vertical implicite, événements
  majeurs marqués d'un liseré or, décisions d'un liseré rivière.
- **Inspecteur** (habitant/bâtiment touché sur la carte) : carte flottante
  translucide sombre, filet vert pousse, fermeture toujours visible.
- **Toast** : pilule centrée en haut de la carte, filet vert pousse, entrée
  en pop. Un seul à la fois.
- **Mini-carte** : coin bas-droit de la carte, filet `line`, rayon 16 px,
  terrain simplifié, bâtiments en points parchemin, merveilles en or,
  voisins en bleu rivière, viseur vert pousse. Toucher/glisser déplace la
  caméra. 132 px bureau, 96 px mobile.
- **Outils carte** (zoom +, −, recentrer) : boutons carrés 42 px, fond
  sombre translucide, filet `line`, coin haut-droit. Cibles ≥ 40 px.
- **Fantôme de placement** : emprise au sol exacte du bâtiment, vert pousse
  si l'emplacement est libre, braise pointillé si refusé, avec la raison du
  refus en pilule sombre au-dessus (et dans la barre de placement). Le
  sprite suit en semi-transparence.
- **Sites de merveilles réservés** : emprise pointillée or discrète sur la
  carte, étiquette seulement en zoom rapproché — une promesse, pas du bruit.
- **Modales** (intro, dilemme, tradition, victoire) : voile sombre flouté,
  carte rayon 22–26 px, kicker coloré selon le sens (or = décision,
  vert = fondation), action principale pleine largeur en vert pousse.

## 5. Layout Principles

- **La carte d'abord.** Bureau : carte fluide + panneau de 400 px à droite.
  Mobile (≤ 860 px) : carte 52dvh en haut, panneau en dessous, ressources
  repliées sous la barre du haut.
- Échelle d'espacement 4 / 8 / 14 / 22 / 34 px. Le panneau respire à 14 px
  de marge ; les cartes sont séparées de 10 px.
- La progression d'échelle (Colonie → Planète) vit en bas de la carte, en
  pilule translucide : c'est la boussole du jeu, toujours visible.
- Rien ne flotte sans raison : tout élément superposé à la carte (toast,
  inspecteur, placement, progression) a un fond sombre translucide et un
  filet, pour rester lisible sur toutes les saisons.

## 6. Depth & Elevation

Trois niveaux, pas plus :

1. **Sol** : la carte et le fond `bg`.
2. **Surface** : panneau, cartes, chips — filet + ombre très douce
   (`0 1px 2px rgba(0,0,0,.35)`), dégradé à peine perceptible.
3. **Flottant** : inspecteur, toast, modales — fond translucide, flou
   d'arrière-plan, ombre portée (`0 18px 50px rgba(0,0,0,.5)`).

La profondeur vient des filets et des voiles, pas d'ombres dures ni de
néons. Un halo n'est permis que pour les merveilles sur la carte et le
bouton d'action principale au survol.

## 7. Do's and Don'ts

**À faire**
- Réutiliser les tokens ; si une valeur n'existe pas, l'ajouter ici d'abord.
- Garder le sens des couleurs : pousse = croissance, or = décision,
  rivière = information, braise = danger.
- Écrire en français, ton de chronique : phrases courtes, noms propres,
  conséquences concrètes (« rancunes, réputations ») plutôt que jargon.
- Tester au format téléphone : c'est là que Pablo joue.
- Respecter `prefers-reduced-motion` : aucune animation indispensable.

**À ne pas faire**
- Pas de dégradés violets/bleus « SaaS », pas de verre dépoli partout, pas
  d'icônes génériques : les émojis du jeu (🌱 ⚖️ 🌿) sont son iconographie.
- Pas de nouvelle police web, pas de librairie CSS, pas de build step :
  zéro dépendance est une fonctionnalité.
- Pas de texte sous 12 px, pas de cible tactile sous 40 px.
- Ne jamais cacher un bouton désactivé ni une condition de déblocage.
- Ne pas toucher à la logique de simulation pour une raison de design.

## 8. Responsive Behavior

- Point de rupture unique : **860 px**. En dessous, la grille passe en
  colonne (carte 52dvh, panneau flexible), les ressources passent en
  deuxième rangée, les onglets se replient en 4 par rangée.
- La barre du haut reste collante ; la date et la vitesse ne quittent jamais
  l'écran.
- Les modales tiennent dans 92dvh avec défilement interne ; l'action
  principale reste atteignable au pouce.
- La carte gère pincer/zoomer et glisser ; l'UI ne doit jamais intercepter
  ces gestes hors de ses propres éléments.

## 9. Agent Prompt Guide

Résumé express pour un agent qui génère de l'UI GENÈSE :

> Fond forêt `#0C120C`, panneaux `#131A12`, cartes `#1A2318` à filet
> `#2E3B2A`, texte parchemin `#F2EFE3`, secondaire `#A9B39B`. Vert pousse
> `#BFEA3C` pour croissance et action principale, or `#E9B949` pour les
> décisions, bleu rivière `#7FC8E8` pour l'information, braise `#FF8A70`
> pour le danger seulement. Titres en serif (Palatino/Georgia), interface en
> sans système, kickers en majuscules espacées, chiffres tabulaires. Pilules
> et rayons 16 px, filets fins, ombres douces, une seule couleur d'accent par
> composant. Français, ton de chronique. Zéro dépendance, testé au téléphone.

Exemples de demandes conformes : « ajoute une carte d'événement majeur à la
Chronique avec liseré or et kicker année », « un nouvel onglet suit le modèle
des onglets segmentés, actif en vert pousse », « le bouton de fondation est
pleine largeur, vert pousse, texte `on-sprout` ».

## 10. Échelles et niveaux de détail (LOD)

GENÈSE grandit de 3 habitants à une planète, et à terme (vision de Pablo) une
carte immense dézoomable : village → ville → pays → continent → planète, mode
planétaire à 100 M d'habitants. L'interface doit rester la même chronique à
toutes les échelles ; seul le niveau de détail change.

| Échelle | Population | Ce que la carte montre | Ce que le panneau montre |
|---|---|---|---|
| Colonie / Village | 3 – 160 | habitants individuels, chaque bâtiment, feux et fumées | noms, métiers, pensées lisibles |
| Bourg / Ville | 160 – 2 400 | quartiers nommés, routes, foule en points | services par besoin, factions, partis naissants |
| Cité / Nation | 2 400 – 35 000 | implantations, provinces, voisins, frontières | top 50 des talents, élections, diplomatie |
| Planète (cible) | 35 000 – 100 M | continents, capitales, flux commerciaux | cohortes agrégées + notables individuels |

Règles LOD :

- **Le dézoom agrège, il ne miniaturise pas.** Au loin, un quartier devient une
  tache de toits teintée par son caractère (résidentiel parchemin, industriel
  braise désaturée, vert parc), une ville un point nommé, un pays une frontière
  et une capitale. Jamais 10 000 sprites illisibles.
- **Les notables restent des personnes.** Même à l'échelle planète, le top 50
  des talents, les chefs de parti et les prodiges gardent nom, visage de
  chronique et fiche inspectable : ce sont eux que le joueur nomme et influence.
- **Transition douce** : fondu entre niveaux de détail au zoom, étiquettes qui
  apparaissent par rang (capitale > ville > quartier > bâtiment), jamais de
  saut brutal. Respecter `prefers-reduced-motion`.
- **La boussole d'échelle** (pilule en bas de carte) montre le palier actuel,
  le suivant, et ses conditions une par une — population, institutions,
  technologies — cochées en vert pousse, manquantes en `muted`, jamais un
  simple pourcentage opaque. Un palier se mérite, il se lit.

## 11. Menus par domaine

Le jeu est riche ; chaque écran ne montre qu'une décision à la fois. Les
onglets sont des **domaines de gouvernement**, pas des listes techniques :

- **Bâtir** : cartes de construction par famille (logement, nourriture,
  services, culture, industrie), quantités (section 12), quartiers-projets,
  merveilles. Verrouillées visibles avec leur condition.
- **Lois** : taxes, heures, droits, immigration, environnement — chaque curseur
  dit son effet concret (« agitation + », « trésor − ») avant confirmation.
  Constitution et traditions vivent ici, en or, comme des moments historiques.
- **Peuple** : services par besoin (barres de couverture), factions et leur
  satisfaction, top 50 des talents avec assignation aux institutions et partis.
- **Savoir** : arbre technologique par ère, prérequis lisibles, ère verrouillée
  nommée (« requiert l'échelle Ville »), prodiges et prix.
- **Monde** : voisins, relations, commerce, alliances, guerres en cours avec
  leur avantage et leurs avertissements, implantations du pays.
- **Chronique** : l'histoire de la partie, par année, filtrable ; c'est la
  mémoire du monde, pas un journal technique.

Règles : onglet actif vert pousse plein ; badge braise seulement pour une
alerte de niveau ≥ 2 dans le domaine ; aucun menu ne cache un bouton désactivé
ni une condition. Sur mobile, les domaines passent en rangées de pilules
≥ 40 px, le domaine courant reste visible sans défilement horizontal caché.

## 12. Quantités et placement hybride

Le placement par défaut est **automatique et logique** (le jeu urbanise :
fermes en ceinture, densité au centre, usines à l'écart) ; le manuel précis
est le mode avancé, pas l'obligation.

- **Sélecteur de quantité** ×1 / ×5 / ×10 / ×50 / ×100, débloqué par échelle
  (×5 au Village, ×10 au Bourg, ×50 à la Ville, ×100 à la Cité). Verrouillé :
  visible, désactivé, condition nommée. Jamais masqué.
- Au-delà de ×1, c'est un **projet dans le temps** : la carte de confirmation
  dit le coût total réel, le nombre de chantiers simultanés disponibles et
  l'horizon (« 50 maisons, ~3 ans de chantiers »), pas un prix unitaire trompeur.
- **Quartiers-projets** : présentés comme des ensembles nommés (résidentiel,
  campus, port…) avec leur plan en icônes et leur avancement bâtiment par
  bâtiment. Ils grandissent organiquement ; l'interface montre la progression,
  elle ne téléporte rien.
- **Fantôme manuel** : emprise exacte, vert pousse si libre, braise pointillé
  si refusé, raison du refus en pilule (eau, terrain, occupé, site de
  merveille réservé). Le refus est une information, pas une punition.

## 13. Alertes graduées

Aucun game over, aucune destruction surprise : avant de perdre gros, le joueur
est prévenu, plusieurs fois, de plus en plus fort. Trois niveaux, trois voix :

| Niveau | Sens | Couleur / forme | Exemple |
|---|---|---|---|
| 1 | À surveiller | `muted`, ligne discrète dans le panneau | « Nourriture : 90 jours de réserves, à surveiller. » |
| 2 | Danger | or ou braise en filet, badge sur l'onglet du domaine | « Services débordés (40 %) : départs et maladies en hausse. » |
| 3 | Critique | braise pleine, toast + entrée de Chronique | « Nourriture : 0 jour de réserves. Famine imminente. » |

Règles :

- Une alerte dit **cause, chiffres, correctif** (« fermes, grenier ou commerce
  conseillés »), jamais un simple « attention ! ».
- L'escalade est **graduée dans le temps** : niveau 1 des mois avant le niveau 3
  quand la trajectoire le permet (réserves qui fondent, campagne qui tourne mal).
- Pas de spam : une alerte par cause, mise à jour en place quand le chiffre
  change ; elle disparaît quand la cause disparaît, avec une ligne de
  Chronique si elle avait atteint le niveau 3 (« la famine a été évitée »).
- La braise reste réservée au danger réel : si tout est rouge, plus rien ne l'est.

## 14. Chiffres compacts et lisibles

À 26 494 habitants et 67 millions de savoir, les chiffres bruts deviennent du
bruit — et un symptôme d'économie cassée. L'affichage doit rester honnête et
lisible à toutes les échelles :

- **Compact au-delà de 10 000** : `12,4 k`, `1,9 M`, `100 M` — virgule
  décimale française, une décimale maximum, valeur exacte en infobulle et
  dans l'inspecteur. Chiffres tabulaires toujours, pour ne pas danser.
- **Plafond visible** : une ressource affiche `stock / plafond` ou une barre
  de remplissage ; au-delà du plafond, l'excédent qui se perd est dit
  (« excédent en perte : entrepôts conseillés »), pas caché.
- **Réserves en jours** plutôt qu'en unités pour la nourriture (« 42 jours »),
  flux par mois pour le trésor, couverture en % pour les services : l'unité
  que le joueur peut actionner.
- **Population par échelle** : exacte sous 10 000, compacte au-delà, avec le
  détail (agents notables, cohortes, implantations) dans l'onglet Peuple.
- Aucun chiffre absurde sans explication : si un stock dépasse son plafond de
  100× après une migration de sauvegarde, l'interface le montre en résorption
  (« retour graduel aux plafonds »), elle ne le tronque pas en silence.

## 15. Sphère planète et menus au pouce (retour joueur 2026-12-30)

- **Planète = petite sphère 3D** : aux échelles continent/planète, la
  carte plate laisse place à une sphère pivotable au doigt (drag avec
  inertie), zoomable (pincement, molette, boutons), rendue en canvas 2D
  par projection orthographique (`src/planet.js`), texture
  équirectangulaire procédurale par graine/saison. Terminateur
  jour/nuit doux, halo bleu rivière, étoiles sobres, banquise aux
  pôles. Marqueurs et étiquettes disparaissent au dos ; un tap
  sélectionne (cible ≥ 48 px). Le dézoom pays → continent « sort »
  vers la sphère (intro douce, coupée si `prefers-reduced-motion`) ;
  dézoomer au minimum de la sphère revient à l'échelle pays.
  Routes commerciales = arcs de grand cercle avec caravanes animées.
- **Menus iPhone au pouce** : navigation basse fixe (7 domaines,
  icône + libellé, cibles ≥ 56 px, `safe-area-inset-bottom`), panneau
  en feuille glissante à 3 hauteurs (fermée / moitié / pleine,
  poignée draggable, boutons agrandir/fermer ≥ 48 px). Re-toucher le
  domaine actif agrandit puis ferme ; toucher un autre domaine ouvre
  à moitié. Carte plein écran derrière la feuille, boussole d'échelle
  et progression en haut, outils carte 52 px, mini-carte masquée sur
  mobile (source d'accrochage), inspecteur en mini-feuille.
  Sous-onglets collants dans la feuille, cibles ≥ 48 px partout,
  scroll interne contenu (`overscroll-behavior: contain`) sans
  conflit avec le pan/zoom de la carte. Chaque écran principal est
  accessible en ≤ 2 taps depuis la carte.


## DA hybride B + axe planétaire (2027-01-01, choix de Pablo)

Hybride des concepts 1 (verre vivant) et 4 (néo-brutalisme doux),
variante B plus lisible : la **vraie carte** reste la scène (sphère,
continents, frontières, villes, zoom continu pays → planète →
système), l'interface autour devient crème, nette et tactile.

- **Aucun logo GENÈSE permanent** : barre du haut compacte (chip
  d'ère lime, pastilles ressources colorées lime/orange/jaune/rose,
  date, vitesses rondes). Logo seulement à l'accueil et dans Vue.
- **Cartes crème** `#FFFDF4` sur panneau `#FFF7E6`, bordures nettes
  2 px encre `#17233B`, ombre dure décalée, rayons 18-24 px.
- **Gros boutons** ≥ 48 px, primaires lime `#A3E635` ≥ 54 px,
  animations ressort fluides, `prefers-reduced-motion` respecté,
  safe-areas iPhone inchangées.
- **Navigation basse** en modules : Vue, Gouverner, Peuple, Instit.,
  Politique, Monde, Chronique. Gouverner regroupe Budgets (sliders
  colorés par domaine, effets chiffrés), Grands projets (cartes,
  placement au doigt) et Mandats (accepter/négocier/refuser).
- **Pop-ups** cartes crème à bordure 3 px, flou d'arrière-plan,
  entrée en ressort. Objectif = carte mandat/ère claire, plus de
  barre « Village 2/3 ».
- Départ unique : **pays de 10 000 habitants**. Aucun mode Origines,
  aucun achat individuel de bâtiments dans l'UI par défaut.
