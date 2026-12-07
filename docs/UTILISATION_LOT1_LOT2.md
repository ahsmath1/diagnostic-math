# Guide d'utilisation (LOT 1 + LOT 2)

## Classes, élèves, présences (LOT 1)
Créer une classe, importer Excel/CSV, ajouter/modifier/retirer des élèves (corbeille), marquer les absents par contrôle, exporter/restaurer. Les noms ne s'affichent dans les présences que sur demande (bouton « Afficher les noms »), et disparaissent dès que vous quittez l'écran ou mettez l'application en arrière-plan. Jamais de noms en correction.

## Contrôles (LOT 2)
Sur la page d'une classe :
- **Créer un contrôle vide** ; **Charger la grille pilote 2AC** ; **Importer un modèle de grille (JSON)**.
- Pour chaque contrôle : **Grille**, **Renommer**, **Dupliquer** (structure seule, jamais les corrections), **Archiver** (restaurable).

## Grille diagnostique (bouton « Grille »)
Quatre onglets :
1. **Structure** : exercices, questions, sous-questions ; ajouter / modifier / supprimer / réorganiser (↑ ↓). Un élément douteux peut être marqué « À vérifier ».
2. **Compétences** : nombre libre (0, 3, 13, 30…). Une question peut en évaluer plusieurs ; une compétence peut concerner plusieurs questions.
3. **Banque d'erreurs** : ajouter, modifier, déplacer vers une autre question, supprimer, **fusionner** (cocher ≥ 2 erreurs). Qualification : *Erreur ponctuelle*, *Difficulté de maîtrise*, *À confirmer* (défaut), individuellement (liste déroulante) ou **par groupe** (cocher puis cliquer). Une suggestion automatique n'a d'effet qu'après votre validation. Filtres par exercice, question, qualification, texte. **Importer un CSV** : `code ; intitulé ; description ; question (ex. 2.1 ou libellé) ; compétence ; domaine ; interpretation ; remediation ; qualification`.
4. **Versions** : historique, journal des modifications, différences, « Figer la version ». Voir ci-dessous.

## Versions et corrections historiques
Tant qu'aucune correction n'existe, la grille se modifie sur place. Dès qu'une correction est enregistrée, la version est **figée** : toute modification crée automatiquement la version suivante, la version figée et les corrections restent intactes. Les codes (F1, P1…) sont modifiables ; l'identité technique d'une erreur ne change jamais.

## Modèles
« Exporter le modèle de grille » produit un JSON réutilisable (autre classe, autre année). Le pilote 2AC est lui-même un modèle (`data/grille-pilote-2ac.json`), pas du code.
