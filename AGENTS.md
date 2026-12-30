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
- **Tests** : `npm test` (simulation + carte + playtest),
  `node tests/balance.mjs 40` (équilibre multi-graines),
  `node tests/events.test.mjs`. Tester aussi au format téléphone : c'est le
  format de jeu principal.
- **Sauvegarde** : localStorage du joueur ; ne jamais casser le format sans
  migration. `worldVersion` 2 = monde 2×2 ; les sauvegardes v1 sont
  translatées et réparées (`repairBuildingPlacement`).
