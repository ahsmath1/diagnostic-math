# Guide d'installation

Dossier de fichiers statiques : aucune compilation, aucun serveur de base de données.

## Essai rapide (ordinateur)
1. Décompressez le ZIP.
2. Dans le dossier : `python3 -m http.server 8765` (ou `npx serve`).
3. Ouvrez `http://localhost:8765/` dans Chrome, Edge ou Firefox.

> Le double-clic sur `index.html` (`file://`) ne fonctionne pas : modules JavaScript et service worker exigent http(s).

## Téléphone / hors ligne
Hébergez le dossier en HTTPS (GitHub Pages, Netlify…), ouvrez l'adresse une fois en ligne, puis « Ajouter à l'écran d'accueil ». Ensuite tout fonctionne sans connexion, y compris le chargement de la grille pilote.

## Mise à jour depuis le LOT 1 ou le LOT 2
Remplacez les fichiers puis rechargez la page **deux fois**. La base (version 2) n'a pas changé de structure au LOT 3 : toutes vos données sont conservées (testé : migration LOT 1 → v2, sauvegardes LOT 1 et LOT 2 restaurables).

## Important
- Les données restent **dans le navigateur de l'appareil** (IndexedDB) et ne sont envoyées nulle part.
- Elles sont propres à chaque navigateur et à chaque adresse : exportez régulièrement une sauvegarde (menu Sauvegarde).
- À chaque nouvelle version, changez la constante `CACHE` de `sw.js`.
