# Fonctionnalités réalisées et limitations — LOT 2

## Réalisé et testé
1. **Gestion des contrôles** : créer vide, depuis un modèle JSON ou la grille pilote ; renommer, dupliquer (structure seule), archiver/restaurer.
2. **Exercices, questions, sous-questions** : création, modification, suppression, réorganisation ; points décimaux ; contrôle de cohérence des totaux ; marquage « À vérifier ».
3. **Compétences** sans nombre prédéfini, liées aux questions (plusieurs par question) et aux erreurs.
4. **Banque d'erreurs** : identifiant stable, code modifiable, intitulé, description, question (et sous-question), compétence, domaine, interprétation, remédiation, origine (anticipée / imprévue) ; ajout, modification, déplacement, suppression, fusion (les corrections qui citaient une erreur fusionnée restent valides), import CSV, filtres.
5. **Qualification** : ponctuelle / difficulté de maîtrise / À confirmer ; individuelle ou groupée ; suggestion automatique sans effet avant validation.
6. **Grille pilote 2AC** chargée depuis un fichier de données : 5 exercices, 13 questions, 7 sous-questions, 13 compétences, 64 erreurs (F1–F6, P1–P19, C1–C21, EQ1–EQ11, S1–S7), 20 points.
7. **Versions** : copie à l'écriture, versions figées immuables, journal, différences, intégrité contrôlée ; sauvegarde/restauration incluant grilles et corrections (schéma v2, sauvegardes v1 restaurables) ; migration automatique depuis le LOT 1.
8. **Socle de données de la correction** (`setAnswer`, `resolveError`) avec règles : pas d'erreur pour un absent, pas d'erreur sur une question non traitée/non évaluée, erreur inconnue refusée. Aucune interface de saisie (LOT 3).
9. **Sécurité** : séparation stricte des identités vérifiée par test statique ; masquage automatique des noms (navigation, arrière-plan) ; primitives de chiffrement testées ; étude dans `SECURITE_IDENTITES.md`.

## Limites et points à traiter
- **Contenu de la grille pilote** : seules les plages de codes et les domaines m'ont été transmis. Les 64 erreurs portent un intitulé « Fx — à renseigner » et la qualification « À confirmer » ; je n'ai rien inventé. Pour charger vos libellés validés : fournissez la grille (texte ou tableau), ou saisissez-la en CSV (import prévu).
- **Exercice 1** : l'énoncé annonce « deux cas » mais le scan n'en montre qu'un : marqué « à vérifier ». **Exercice 2 B, 1re expression** : masquée, non inventée, marquée « à vérifier ».
- **Pas encore d'interface de correction ni de tableau global** (LOT 3). Une correction faite sous une ancienne version devra être affichée par le LOT 3 via sa version d'origine (`resolveError`).
- Toute modification d'une grille utilisée crée une nouvelle version complète, même pour une simple faute de frappe (choix de sécurité).
- Supprimer une question retire aussi ses erreurs de la grille courante (confirmation demandée) ; si la version n'était pas figée, aucune copie n'est conservée.
- Pas de glisser-déposer (boutons ↑ ↓) ; une question ne peut pas être déplacée vers un autre exercice (les erreurs, si).
- Une erreur n'a qu'une compétence principale ; une question peut en avoir plusieurs.
- Mathématiques en texte Unicode (1/3, x², √) : lisible, sans mise en forme de fractions.
- **Chiffrement et code d'accès non activés** (préparés et étudiés) ; la sauvegarde exportée contient encore les noms en clair.
- Testé sous Chromium ; téléphone émulé ; Safari/iOS non testé.
- Mise à jour depuis le LOT 1 : un à deux rechargements nécessaires.
