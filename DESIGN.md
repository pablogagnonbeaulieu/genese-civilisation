---
version: alpha
name: GENÈSE — Chronique vivante
description: Système de design de GENÈSE, simulation de civilisation. Forêt profonde, parchemin, or des décisions, vert pousse de la croissance.
colors:
  ink: "#F2EFE3"
  ink-soft: "#D8DCC8"
  muted: "#A9B39B"
  bg: "#0C120C"
  panel: "#131A12"
  card: "#1A2318"
  card-raised: "#212D1F"
  line: "#2E3B2A"
  line-soft: "#232E20"
  sprout: "#BFEA3C"
  sprout-deep: "#7FB069"
  gold: "#E9B949"
  river: "#7FC8E8"
  ember: "#FF8A70"
  parchment: "#E6DCC4"
  on-sprout: "#141A0C"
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
  or. Verrouillée : la condition de déblocage remplace la description.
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
