# `src/core/`

Services techniques fondamentaux indépendants des scènes 3D spécifiques.

## Contenu

- `audio.js` : Synthétiseur Web Audio API pour les bruitages procéduraux (`playCollectSound`, `playSellSound`, `playPopSound`).
- `devtools.js` : Panneau de debug local (`F2` sur localhost) pour tester l'argent, les niveaux d'outils, le nettoyage et la réinitialisation.
- `input.js` : Contrôleur des entrées clavier (`WASD` / `ZQSD` / flèches) et du joystick tactile mobile (`InputController`).
- `saveManager.js` : Chargement, sauvegarde et réinitialisation globale de la progression joueur et des mondes.
- `sdk.js` : Wrapper autour du SDK CrazyGames v3 (`sdk`) gérant cycle de vie, audio mute, contexte et stockage.
