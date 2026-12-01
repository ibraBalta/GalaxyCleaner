# GalaxyCleaner

Jeu 3D WebGL (Three.js + Vite) avec intégration CrazyGames SDK v3 : explorez le Space Hub, améliorez votre rover et nettoyez les planètes (Terre, Mars, Saturne).

## Structure du projet

- `index.html` : Point d'entrée HTML (structure du HUD, joystick mobile, chargement du SDK CrazyGames).
- `package.json` & `vite.config.js` : Dépendances (`three`, `vite`) et configuration du bundler.
- `src/` : Code source modulaire de l'application (voir `src/README.md`).

## Scripts

- `npm run dev` : Lance le serveur de développement Vite.
- `npm run build` : Génère le build de production dans `dist/`.
- `npm run preview` : Prévisualise le build de production.
