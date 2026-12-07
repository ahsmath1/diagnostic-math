# Fonctionnalités réalisées et limitations — LOT 3

## Réalisées et testées
**A. Correction individuelle** : identification (contrôle, classe, n°, présence, état, progression), navigation (précédent/suivant sans les absents, accès direct, retour), grille dans son organisation (exercices, questions, sous-questions, énoncés, points), trois états par case (traitée / non traitée / non évaluée) modifiables, sélection multiple d'erreurs avec code, libellé, description, remédiation et recherche, enregistrement automatique avec indicateur, terminer/rouvrir.
**B. Correction collective** : tableau élèves × cases réelles du contrôle, cellule cliquable → fenêtre compacte (état, erreurs, valider / valider et suivant), filtre par exercice, export CSV (numéros), colonne des numéros et en-têtes fixes, défilement horizontal/vertical, cibles tactiles ≥ 44 px, synchronisation avec l'individuel (mêmes fonctions de stockage).
**C. Suivi** : compteurs par élève, états cohérents avec les données, « Reprendre ».
**D. Synthèse** : effectifs ; par question ; par erreur (fréquence, % des réponses traitées, classement, qualification) ; par compétence (indicateurs explicitement définis) ; difficultés collectives les plus fréquentes ; définitions affichées ; absents exclus.
**E. Historique** : corrections liées à leur version ; libellés d'origine via `resolveError` ; fusions, renommages, déplacements, suppressions signalés ; aucun recalcul rétroactif.
**F. Sécurité** : séparation des identités préservée et vérifiée (voir rapport de sécurité).
**G. Persistance** : reprise après fermeture, corrections dans les sauvegardes et restaurations, hors ligne, aucun doublon, écritures concurrentes sans perte.

## Non réalisé / hors périmètre
- Chiffrement et code d'accès aux identités (reporté à un lot dédié, comme demandé).
- Taux de maîtrise par compétence : volontairement **non calculé** (aucun critère de réussite enregistré).
- Export de la synthèse (seule la matrice de correction s'exporte) ; impression/PDF de la synthèse.
- Annuler/rétablir ; raccourcis clavier ; marquage « toute la copie non traitée » en un clic (seulement par question à sous-questions).

## Limitations connues
- Les intitulés des 64 erreurs du pilote sont toujours « à renseigner » (non fournis) ; ils s'affichent sous la forme « F1 — à renseigner ».
- Mathématiques en texte Unicode (1/3, x², √) : pas de mise en forme de fractions.
- Complétude mesurée sur la **grille courante** : ajouter une question après qu'un élève a été « terminé » le repasse « en cours » (comportement voulu).
- Une erreur déplacée dans la grille est comptée dans la synthèse sous sa question **actuelle** ; la correction elle-même n'est pas modifiée.
- La qualification affichée en synthèse est celle de la grille courante.
- Deux onglets ouverts : les écritures ne se perdent pas (transaction atomique), mais l'écran d'un onglet n'est rafraîchi qu'à sa prochaine navigation.
- Testé sous Chromium ; téléphone émulé ; Safari/iOS non testé ; classe testée : 39 élèves × 18 cases.
- Mise à jour depuis le LOT 2 : un à deux rechargements de la page.
