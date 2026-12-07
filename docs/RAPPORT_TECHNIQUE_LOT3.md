# Rapport technique — LOT 3

## 1. Audit du LOT 2 (étape 1)
Dossier de travail identique à `diagnostic-maths-lot2.zip` (vérifié par comparaison). Constats utiles : `setAnswer` existait mais (a) lisait l'enregistrement puis l'écrivait dans une transaction séparée → risque de mise à jour perdue ; (b) ne maintenait pas `correctionStatus` ; (c) n'avait pas de notion de « case » pour les sous-questions ; (d) `resolveError` ne traitait qu'une erreur à la fois. Les structures IndexedDB (v2 : `grids` versionnées, `attendance.answers`) et la règle « version figée à la première correction, copie à l'écriture » ont été **conservées telles quelles**. Aucun magasin ni version de base ajoutés : les réponses restent dans `attendance.answers`.

## 2. Modifications (extension, pas réécriture)
| Fichier | Nature |
|---|---|
| `js/analysis.js` (nouveau) | Fonctions pures : cases (`answerSlots`), erreurs proposées par case, progression, état déduit, résolveur d'erreurs (`makeResolver`), synthèse, CSV. Aucun accès base, aucun nom. |
| `js/views-correction.js` (nouveau) | Suivi, individuel, tableau, synthèse, file d'écriture ordonnée. |
| `js/db.js` | + `rmw()` : lecture-modification-écriture en UNE transaction. |
| `js/store.js` | `upsertAttendance` atomique ; `setAnswers` (lot), `setAnswer`/`clearAnswer` conservés (mêmes signatures) ; état recalculé à chaque écriture ; `finishCorrection`, `reopenCorrection`, `correctionData`, `examSummary({derived})`. |
| `js/grid.js` | `resolveError` s'appuie sur `makeResolver` (même logique que les écrans) ; `loadAllVersions`. |
| `js/backup.js` | Contrôle d'intégrité des réponses (version, question, erreurs, statuts). |
| `js/main.js`, `js/ui.js`, `css/app.css`, `sw.js` | Routes, indicateur d'enregistrement, styles, cache. |
Inchangés : `identities.js`, `roster.js`, `crypto-vault.js` (vérifié par somme de contrôle, T20c), `events.js`, `importer.js`, `xlsx-reader.js`, `views-grid.js`.

## 3. Modèle de données de la correction
`attendance[examId:studentId].answers[clé] = {questionId, subQuestionId, status, errorIds[], gridVersion, at}` ; clé = `idQuestion` ou `idQuestion:idSousQuestion`. **Case de réponse** = une par question sans sous-question, sinon une par sous-question (la couche de données accepte toujours une réponse au niveau de la question, pour compatibilité LOT 2 ; l'interface travaille par cases). Règles de validité (refus avec message) : élève absent ; statut inconnu ; erreurs sur une réponse non traitée/non évaluée ; erreur absente de la version utilisée ; erreur d'une autre question ou d'une autre sous-question.

## 4. Fiabilité des écritures
- `rmw` : la lecture, la fusion et l'écriture se font dans une seule transaction IndexedDB ; deux écritures simultanées (même onglet ou deux onglets) ne peuvent pas s'écraser. Test G03 : 18 écritures parallèles sur un élève, 18 réponses, un seul enregistrement.
- Côté interface : état local optimiste + file d'écriture par élève (ordre garanti) ; avant toute navigation, `flushWrites()` attend les écritures en cours ; en cas d'échec, l'indicateur passe à « Erreur d'enregistrement » et l'écran se resynchronise depuis la base.
- L'état général est **déduit** : aucune réponse → non évalué ; réponses partielles → en cours ; toutes les cases renseignées → *terminé uniquement si l'enseignant a cliqué Terminer*, sinon en cours. Le champ stocké est maintenu à jour dans la même transaction ; `setCorrectionStatus` (LOT 1) reste disponible pour compatibilité mais n'est plus utilisé par l'interface.

## 5. Versionnement (module E)
Une réponse porte sa `gridVersion`. Affichage : libellés de la version d'origine via `resolveError` (individuel) / `makeResolver` (tableau, synthèse) — équivalence de résultat vérifiée sur toutes les erreurs enregistrées (T19b). Modifier une réponse ancienne la conserve dans sa version d'origine avec la liste d'erreurs d'origine ; une nouvelle réponse utilise la version courante. Aucune réponse n'est jamais réécrite lors d'une modification de grille (T19a : v1 et toutes les réponses identiques octet pour octet). Réponses sur un élément supprimé : listées, jamais perdues.

## 6. Définitions des indicateurs de synthèse
Présents seulement. *Élèves concernés par une erreur* : élèves distincts l'ayant cochée. *% des réponses traitées* : concernés ÷ élèves ayant traité la case (erreur de sous-question) ou au moins une case de la question (erreur de question entière) — fréquence d'erreur, pas maîtrise. *Compétence* : élèves ayant traité ≥ 1 question qui l'évalue ; élèves concernés (≥ 1 erreur rattachée à la compétence) ; taux = concernés ÷ ayant traité ; dont difficulté de maîtrise ; erreurs attribuées ; réponses traitées sans erreur. *Taux de maîtrise* : `null` (non calculé). Erreurs fusionnées comptées sous l'erreur conservée (mention « fusion : … ») ; erreurs retirées de la grille comptées avec leur libellé d'origine (mention « retirée »). La qualification affichée est celle de la grille courante (propriété de l'erreur), jamais un recalcul des réponses.

## 7. Routes
`#/correction/:examId` (suivi) · `/eleve/:numéro` · `/tableau` · `/synthese`.
