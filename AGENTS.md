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
  revient), `src/main.js` (rendu canvas + UI). Une passe de design ne touche
  pas à la logique de simulation.
- **Tests** : `npm test` (simulation + playtest). Tester aussi au format
  téléphone : c'est le format de jeu principal.
- **Sauvegarde** : localStorage du joueur ; ne jamais casser le format sans
  migration.
