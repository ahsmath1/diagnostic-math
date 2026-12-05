# Guide d'installation

L'application est un dossier de fichiers statiques : aucune compilation, aucun serveur de base de données.

## Essai rapide (ordinateur)
1. Décompressez le ZIP.
2. Dans le dossier, lancez un serveur local : `python3 -m http.server 8765` (ou `npx serve`).
3. Ouvrez `http://localhost:8765/` dans Chrome, Edge ou Firefox.

> Ouvrir `index.html` par double-clic (`file://`) ne fonctionne pas : les modules JavaScript et le service worker exigent http(s).

## Installation sur téléphone / usage hors ligne
Hébergez le dossier en HTTPS (GitHub Pages, Netlify, etc.), ouvrez l'adresse une première fois en ligne, puis « Ajouter à l'écran d'accueil » (ou « Installer l'application »). Après ce premier chargement, tout fonctionne sans connexion.

## Important
- Les données sont stockées **dans le navigateur de l'appareil** (IndexedDB). Elles ne sont envoyées nulle part.
- Elles sont propres à chaque navigateur et à chaque adresse : exportez régulièrement une sauvegarde (menu Sauvegarde).
- Lors d'une mise à jour, changez la constante `CACHE` dans `sw.js` pour forcer le rafraîchissement du cache.
