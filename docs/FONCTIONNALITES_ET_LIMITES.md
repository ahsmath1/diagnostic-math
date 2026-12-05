# Fonctionnalités réalisées et limitations — LOT 1

## Réalisé (et testé)
- Classes : création, renommage, archivage/restauration, détection de nom déjà utilisé.
- Élèves : import Excel (.xlsx) et CSV (BOM, `;` `,` tabulation, UTF-8 / Windows-1256), numéros et noms arabes/français conservés à l'identique, détection de doublons (numéro, nom normalisé), ajout, modification, retrait doux + corbeille.
- Anonymisation : noms stockés dans un magasin séparé (`identities`) ; les services de correction (`listStudents`, `listAttendance`, `correctionList`) ne renvoient aucun nom ; les écrans de correction n'affichent que les numéros.
- Contrôles : enveloppe minimale (intitulé, classe, version de structure).
- Présences : présent/absent par contrôle, statut de correction distinct (non évalué / en cours / terminé), aucune perte lors des changements, absents exclus de la liste de correction et des totaux.
- Sauvegarde : écriture automatique IndexedDB, reprise après fermeture, export avec SHA-256, validation (format, version, empreinte, comptages, intégrité référentielle), restauration atomique avec instantané de sécurité.
- PWA : manifeste, service worker, hors ligne ; CSP stricte ; aucune donnée injectée via innerHTML.

## Écarts par rapport à la spécification
- **SheetJS non intégré** : le bac à sable de développement n'avait pas accès au réseau. J'ai écrit un lecteur .xlsx natif (ZIP + XML, sans dépendance) derrière la même interface ; SheetJS pourra être ajouté dans `vendor/` si vous le souhaitez (utile pour les anciens .xls, non gérés).
- **PDF.js non intégré** : inutile au LOT 1 ; prévu au LOT 2 si la lecture automatique du PDF est retenue.

## Limitations restantes
- Pas de verrouillage par code : toute personne ayant accès au navigateur déverrouillé peut voir les noms dans la gestion de classe. Les données ne sont pas chiffrées dans IndexedDB.
- Les statuts de correction ne sont pas encore modifiables depuis l'interface (LOT 3) ; la règle « terminé seulement si toutes les questions ont un statut » sera appliquée au LOT 3.
- Le bouton « Afficher les noms » de l'écran de présences est un compromis volontaire pour pouvoir marquer les absents ; dites-moi si vous préférez l'interdire totalement.
- Fichiers .xls (ancien format) non pris en charge.
- Testé sous Chromium uniquement ; Safari/iOS et téléphone réel à vérifier.
- Liste de précache du service worker maintenue à la main.
