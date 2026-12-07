# Rapport de tests — LOT 3

**85/85 tests exécutés réussis** : 33/33 nouveaux tests LOT 3 + 31/31 (LOT 2) + 21/21 (LOT 1) rejoués en non-régression. Aucun test ignoré.

Exécution dans un vrai Chromium (Playwright) contre l'application servie en HTTP local ; classe réelle `2AC-noms.xlsx` (39 élèves, noms arabes) et grille pilote. Commande : `python3 -m http.server 8765` puis `python3 tests/run_tests.py`, `tests/run_tests_lot2.py`, et dans `tests/` : `run_tests_lot3a.py`, `run_tests_lot3b.py`, `run_tests_lot3c.py`. Résultats bruts : `tests/results*.json`. Captures : `tests/captures/`.

## Tests demandés par le prompt LOT 3

| Demande | Tests | Résultat |
|---|---|---|
| T07 Correction individuelle | T07, A01, A02, A03 | ✅ ✅ ✅ ✅ |
| T08 Correction collective | T08 | ✅ |
| T09 Synchronisation des modes | T09, G03 | ✅ ✅ |
| T10 Synthèse diagnostique | T10a, T10b, T10c, T10d, T10e, T10f | ✅ ✅ ✅ ✅ ✅ ✅ |
| T13 États des questions | T13, A04 | ✅ ✅ |
| T19 Historique | T19a, T19b, T19c, T19d, T19e | ✅ ✅ ✅ ✅ ✅ |
| T20 Sécurité | T20a, T20b, T20c | ✅ ✅ ✅ |
| T21 Ergonomie 375 px | T21a, T21b, T21c | ✅ ✅ ✅ |
| T22 Hors ligne et persistance | T22a, G04, G05 | ✅ ✅ ✅ |

Module G (sauvegarde, hors ligne, doublons, modifications rapides) : G03, G04, G05, T22a. Sous CSP stricte réelle : E02c.

## Détail — LOT 3 (A : individuel/tableau/états)

| ID | Test | Résultat | Détail |
|---|---|---|---|
| T07 | Correction individuelle : 7 réponses enregistrées (traitée + erreurs, non traitée, non évaluée en lot, 6 cases cochées sans pause) ; fermeture/réouverture à l’identique | ✅ | 7/7 réponses conformes; états={'1.1': 'traitee', '2.1 a)': 'non_traitee', '2.2 a)': 'non_evaluee', '3.1': 'none'} |
| A01 | En-tête individuel : numéro, présence, état, progression ; recherche d’erreur (liste > 8) ; indicateur « Enregistré » ; Terminer refusé tant que des cases sont vides | ✅ | ('1', 'Présent', 'Non évalué', '0/18 case(s) renseignée(s) · 0 erreur(s) attribuée(s)') / 7/18 case(s) renseignée(s) · 11 erreur(s) attribuée(s) / Correction en cours / Enregistré ✓ |
| A02 | Terminer la correction : refusée si incomplète (API) ; possible seulement quand toutes les cases ont un statut ; état recalculé (effacer une case → en cours ; re-remplir → reste en cours jusqu’à « Terminer ») | ✅ | Correction incomplète : 18 case(s) sans statut. / termine/en_cours/en_cours |
| A03 | Navigation : suivant saute l’absent (4 → 6), précédent, accès direct à un numéro, absent refusé (saisie et URL), précédent désactivé au premier élève | ✅ | n° 6 → / Le n° 5 n’est pas dans la liste de correction (absent ou ine |
| T13 | États de réponse : traitée / non traitée / non évaluée ; changement (avec confirmation si des erreurs sont retirées, annulation respectée) ; refus d’erreur sur question non traitée/non évaluée, d’une autre question, d’une autre sous-question | ✅ | [['traitee', 1]] [['non_traitee', 0]] {'nt+err': 'Une question non traitée / non évaluée ne peut pas porter d’erreur.', 'ne+err': 'Une question non traitée / non évaluée ne peut pas porter d’erreur.', 'autre question': "Cette erreur n'appar |
| A04 | Absent : aucune réponse acceptée ; échec d’enregistrement signalé (« Erreur d’enregistrement ») et écran resynchronisé | ✅ | Élève absent : aucune erreur ne peut lui être attribuée. / Erreur d'enregistrement |
| T08 | Correction collective : tableau 18 colonnes × 38 présents (absent exclu), 3 cellules corrigées dont « Valider et élève suivant », états NT / NE / codes affichés, données enregistrées | ✅ | {8: 'F3', 9: 'NT', 10: 'F4', 11: 'NE'} {'8': [['traitee', ['F3']]], '9': [['non_traitee', []]], '10': [['traitee', ['F4']]], '11': [['non_evaluee', []]]} |
| T09 | Synchronisation : individuel → tableau (P13 visible), tableau → individuel (P16 visible, progression à jour), individuel → tableau (NE) | ✅ | P13 {'2.3': ('traitee', ['P13']), '2.4': ('traitee', ['P16'])} NE 2/18 case(s) renseignée(s) · 2 erreur(s) attribuée(s) |
| G03 | Écritures concurrentes : 18 enregistrements simultanés sur un même élève, aucun perdu, aucun doublon d’enregistrement | ✅ | 18 réponses, 1 enregistrement |
| E01 | Aucune erreur JavaScript inattendue | ✅ |  |

## Détail — LOT 3 (B : synthèse et historique)

| ID | Test | Résultat | Détail |
|---|---|---|---|
| T10a | Synthèse générale : effectifs 12 / 10 présents / 2 absents ; 2 non commencées, 7 en cours, 1 terminée | ✅ | {"total": 12, "presents": 10, "absents": 2, "non_evalue": 2, "en_cours": 7, "termine": 1} |
| T10b | Analyse par question : 5 cases comparées à une seconde implémentation indépendante + contrôles manuels (ex. 1.1 : 6 traitées, 83,3 % avec erreur) | ✅ | {"1.1": [6, 5, 83.3], "2.1 a)": [4, 3, 75], "2.1 b)": [4, 3, 75], "2.3": [4, 2, 50], "2.4": [3, 2, 66.7]} |
| T10c | Analyse par erreur : élèves concernés, dénominateur, % ; classement (F1, P1, F2, P2, P13) ; occurrences par qualification (6 difficultés / 4 ponctuelles / 9 à confirmer) ; absents exclus (F1 = 4 élèves, non 6) | ✅ | {"F1": [4, 6, 66.7], "P1": [3, 5, 60], "F2": [2, 6, 33.3], "P2": [2, 5, 40], "P13": [2, 4, 50], "P16": [2, 3, 66.7], "P3": [1, 5, 20], "P14": [1, 4, 25], "P17": [1, 3, 33.3]} |
| T10d | Analyse par compétence : indicateurs conformes à la seconde implémentation et aux calculs manuels ; taux de maîtrise NON calculé (null) ; aucun taux inventé pour les compétences sans donnée | ✅ | {"Fractions": [6, 5, 83.3], "Puissances": [5, 4, 80], "Racine carr\u00e9e": [4, 2, 50], "\u00c9quation": [3, 2, 66.7]} |
| T10e | Écran de synthèse : effectifs, classement, ligne d’erreur (4/6, 66,7 %), compétence (83,3 %, « non calculé »), filtre par qualification, définitions des indicateurs affichées | ✅ | {'total': '12', 'presents': '10', 'absents': '2', 'non_evalue': '2', 'en_cours': '7', 'termine': '1'} / F1 — F1 — à renseigner : 4 élève(s) (66,7 % des réponses traitées) |
| T10f | Suivi : 10 élèves présents (absents exclus), compteurs par élève (élève 1 : 4 traitées, 1 non traitée, 0 non évaluée, 13 sans réponse, 5 erreurs), états cohérents, bouton « Reprendre » mène au 1er élève inachevé | ✅ | [1, 'en_cours', [4, 1, 0, 13, 5]] Reprendre : élève n° 1 / 10 présent(s) · 2 absent(s) · non évalués : 2 · en cours : 7 · terminés : 1 · 18 case(s) de réponse par élève |
| T19a | Grille modifiée après correction (renommage, fusion, suppression d’erreur, déplacement, suppression d’une question) : v2 créée, v1 identique, TOUTES les réponses identiques | ✅ | [[2, True, False], [1, False, True]] |
| T19b | resolveError() (fonction du LOT 2) et le résolveur des écrans donnent exactement les mêmes résultats pour toutes les erreurs enregistrées | ✅ | {"same": 9, "diff": [], "n": 9} |
| T19c | Réouverture des corrections de la version 1 : libellés ORIGINAUX exacts + état actuel (P14 fusionnée dans P13 ; F1 renommée avec le nouveau libellé ; P3 déplacée) ; réponses sur la question supprimée listées avec P16/P17 d’origine ; bandeau « version 1 » | ✅ | 'Traitée\nTraitée\nNon traitée\nNon évaluée\nEffacer\n\nCorrigée avec la version 1 de la grille (version actuelle : 2). Les libellés sont ceux de la version 1.\n\nP13\nP13 — à renseigner\ndifficulté\nP14\nP14 — à renseigner\nà confirmer\nP1 |
| T19d | Aucun recalcul rétroactif : modifier une réponse de v1 la garde en v1 avec les libellés d’origine ; une nouvelle réponse utilise v2 et le nouveau libellé | ✅ | F1 — F1 — à renseigner / F1 — F1 — signe oublié (renommée) / [1, 3] 2 |
| T19e | Tableau et synthèse après v2 : codes d’origine dans les cellules anciennes (P13 P14), 17 colonnes ; synthèse : P17 « retirée », P13 « fusion : P14 » (2 élèves, 3 occurrences), compteurs d’élèves inchangés | ✅ | P13 P14 17 39 / 2/3 |
| E01 | Aucune erreur JavaScript inattendue | ✅ |  |

## Détail — LOT 3 (C : sécurité, ergonomie, hors ligne)

| ID | Test | Résultat | Détail |
|---|---|---|---|
| T20a | Aucun nom (ni caractère arabe) dans le HTML, le texte, les attributs des 5 écrans de correction (suivi, individuel, tableau, fenêtre de cellule, synthèse) ; aucun bouton « afficher les noms » | ✅ | [('suivi', True), ('tableau', True), ('synthèse', True), ('individuel', True), ('fenêtre de cellule', True)] |
| T20b | Données exportées : matrice CSV (numéros uniquement), données des écrans (correctionData), sauvegarde : les noms n’existent que dans le magasin « identities » ; corrections, grilles, contrôles sans nom | ✅ | CSV ok=True, correctionData ok=True, sauvegarde ok=True (39 identités isolées) |
| T20c | Restrictions d’accès aux identités : aucun module de correction n’atteint roster.js / identities.js (graphe d’imports complet, y compris indirect) ; aucune fonction exportée ne manipule un nom ; identities.js, roster.js et crypto-vault.js strictement inchangés depuis le LOT 2 ; chiffrement non activé | ✅ | chemins interdits={}, fichiers inchangés=True |
| T22a | Hors ligne (service worker actif) : correction individuelle + tableau + synthèse ; fermeture de l’onglet puis réouverture hors ligne : données identiques, cases restaurées | ✅ | SW=True traitee 1 non_traitee C9 |
| G04 | Modifications rapides : 35 clics enchaînés sans pause, état en base = état affiché ; aucun doublon d’enregistrement (identifiants et élèves uniques) | ✅ | 7 cochées ; enregistrements [9, 9, 9] |
| G05 | Sauvegarde : les corrections et toutes les versions de grille sont dans l’export ; après suppression puis restauration : base identique, intégrité sans anomalie, corrections relues à l’écran | ✅ | 98 réponses exportées ; intégrité=[] |
| E01 | Aucune erreur JavaScript inattendue | ✅ |  |
| T21a | Écran 375 px, tactile : correction individuelle (touches sur état et erreurs enregistrées, cibles ≥ 44 px, cases à cocher ≥ 24 px) sans débordement horizontal | ✅ | cochées par tap=['F2', 'F5'], cibles trop petites=0, case=24px, débordement=0 |
| T21b | Tableau sur 375 px : défilement horizontal ET vertical dans le tableau seul, première colonne (numéro) et en-têtes fixes pendant le défilement, cellules ≥ 44 × 48 px, page sans débordement | ✅ | {"h1": 38, "leak": 0, "canX": true, "canY": true, "sx": 420, "sy": 260, "colDelta": 1, "headDelta": 1, "numVisible": true, "minH": 48, "minW": 56} |
| T21c | Fenêtre de cellule sur 375 px : contenue dans l’écran, boutons ≥ 44 px, correction par tap enregistrée (C13) ; suivi et synthèse sans débordement | ✅ | fit=True, petits=0, cellule=C13, débordements=(0, 0) |
| E02c | Les 4 écrans de correction fonctionnent sous la CSP stricte réelle (aucun script inline, aucun eval) | ✅ |  |

## Non-régression LOT 1 et LOT 2

52/52 réussis (détail dans `RAPPORT_TESTS_LOT2.md`, `tests/results.json`, `tests/results_lot2.json`).

Deux adaptations de sélecteurs, sans changer ce qui est vérifié : l'ancienne « liste de correction » du LOT 1 (une grille de pastilles, `#correction-grid`) est remplacée par le vrai suivi de correction (`#progress-table`) ; T04, T16 (LOT 1) et N01 (LOT 2) lisent désormais ce tableau. Les contrôles restent les mêmes : seuls les présents sont listés, par numéro, sans nom, sans débordement sur 375 px.

## Défauts trouvés et corrigés pendant les tests

- **Mise à jour perdue possible (audit LOT 2)** : `setAnswer` lisait puis écrivait en deux transactions ; deux saisies rapides sur un même élève pouvaient s'écraser. Corrigé par une lecture-modification-écriture atomique (`db.rmw`). Prouvé par G03 (18 écritures simultanées, 0 perdue) et G04 (35 clics enchaînés).
- **État de correction non relié aux réponses (audit LOT 2)** : désormais recalculé à chaque écriture dans la même transaction.
- **Défaut visuel trouvé sur capture** : l'en-tête fixe du tableau laissait entrevoir des cases quand un titre d'exercice passait à la ligne. Hauteurs d'en-tête fixées ; T21b mesure désormais ce cas (échantillonnage de points) et la hauteur d'en-tête.
- **Test corrigé par moi (pas l'application)** : mes comptages manuels de la synthèse contenaient deux erreurs (5 erreurs et non 7 pour l'élève 1 ; F1 concerne 4 élèves et non 5) ; un bloc replié masquait un texte lu par le test. L'application et la seconde implémentation de référence concordaient ; les attentes ont été recomptées à la main.
- Les premières exécutions ont aussi révélé des erreurs d'attente de test (écran périmé encore affiché pendant une navigation) : corrigées dans les tests ; l'application nettoie désormais ses saisies en attente avant chaque navigation (`flushWrites`).

## Réserves

- Chromium uniquement ; téléphone **émulé** (375×667, tactile) ; Safari/iOS non testé ; aucun test sur très grande classe (testé : 39 élèves × 18 cases).
- La synthèse est vérifiée contre une **seconde implémentation indépendante** écrite dans le test (Python) et contre des calculs manuels ; elle ne remplace pas une relecture pédagogique des définitions (écran « Définitions des indicateurs »).
- Les intitulés des 64 erreurs de la grille pilote restent « à renseigner » (non fournis) : les écrans les affichent tels quels.