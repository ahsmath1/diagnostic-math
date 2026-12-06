# Rapport de tests — LOT 2

**52/52 tests exécutés réussis** (31/31 nouveaux tests LOT 2 + 21/21 tests LOT 1 rejoués en non-régression).

Exécution : vrai Chromium (Playwright) contre l'application servie en HTTP local, fichiers réels `2AC-noms.xlsx` et grille pilote. Scripts : `tests/run_tests_lot2.py`, `tests/run_tests.py`. Résultats bruts : `tests/results_lot2.json`, `tests/results.json`.

## Tests demandés pour le LOT 2

| Demande | Test | Résultat |
|---|---|---|
| T05 chargement de la grille pilote 2AC | T05, T05b | ✅ ✅ |
| T06 ajout et modification d'une erreur | T06 | ✅ |
| T18 contrôle de structure différente | T18, T18c | ✅ ✅ |
| Contrôle 3AC avec exactement 3 compétences | T18b | ✅ |
| Modification d'une grille après utilisation | V01, V02 | ✅ ✅ |
| Conservation des anciennes corrections | V03, V04, V05, V06 | ✅ ✅ ✅ ✅ |
| Fonctionnement hors ligne | T15b | ✅ |

## Détail — LOT 2

| ID | Test | Résultat | Détail |
|---|---|---|---|
| T05 | Chargement de la grille pilote 2AC depuis l’application (5 exercices, 13 questions, 7 sous-questions, 13 compétences, 64 erreurs F1–F6, P1–P19, C1–C21, EQ1–EQ11, S1–S7) | ✅ | Version 1 · 5 exercice(s) · 13 question(s) · 7 sous-question(s) · 13 compétence(s) · 64 erreur(s) · 20 pt |
| T05b | Expression masquée (Ex.2 B, 1re expression) NON inventée : signalée « à vérifier », éditable | ✅ | [Expression partiellement masquée dans le scan — à saisir manuellement] |
| S10 | Grille non figée dans le code source (aucun code d’erreur ni énoncé du pilote dans js/*.js ; données dans data/*.json) | ✅ |  |
| S11 | Modules de correction/grille sans accès aux noms : aucun import de roster.js / identities.js ; aucune fonction exportée renvoyant un nom | ✅ | imports interdits={} |
| T06 | Ajout puis modification d’une erreur depuis l’interface (identifiant stable conservé) | ✅ | lignes 64→65 |
| Q01 | Qualification : individuelle, groupée (3 erreurs d’un coup), défaut « À confirmer », 3 valeurs distinctes | ✅ | {"F1": "difficulte_maitrise", "F2": "difficulte_maitrise", "F3": "difficulte_maitrise", "F4": "a_confirmer", "P1": "ponctuelle", "P2": "a_confirmer"} |
| Q02 | Suggestion automatique (IA) sans effet tant que l’enseignant ne la valide pas | ✅ | avant=a_confirmer, après validation=ponctuelle |
| Q03 | Filtres de la banque (exercice, qualification) | ✅ | 20 erreur(s) affichée(s) sur 65 / 4 erreur(s) affichée(s) sur 65 |
| I01 | Import CSV de la banque d’erreurs : lignes valides ajoutées, lignes invalides rejetées avec motif | ✅ | 2 erreur(s) importée(s), 2 rejetée(s) : ligne 4 (question « 9.9 » introuvable) ; ligne 5 (compétence « Inexistante » inconnue) |
| M01 | Export → import d’un modèle : structure identique ; modèle incohérent refusé ; duplication = structure seule | ✅ | copie: 67 erreurs; refus: Modèle incohérent : question « inexistante » inconnu(e). |
| T18 | Contrôle de structure différente (2 exercices, 3 questions, 1 sous-question, créé depuis l’interface) sans toucher au code | ✅ | Version 1 · 2 exercice(s) · 3 question(s) · 1 sous-question(s) · 3 compétence(s) · 3 erreur(s) · 20 pt |
| T18b | Contrôle 3AC avec EXACTEMENT 3 compétences, chacune reliée à ses questions et erreurs | ✅ | Version 1 · 2 exercice(s) · 3 question(s) · 1 sous-question(s) · 3 compétence(s) · 3 erreur(s) · 20 pt |
| T18c | Cas limites : contrôle à 1 question puis 30 compétences (nombre libre) | ✅ |  |
| V01 | Première correction : version 1 figée ; réponses refusées si erreur inconnue, question non traitée avec erreur, ou élève absent | ✅ | ["Erreur inconnue dans la grille courante.", "Une question non traitée / non évaluée ne peut pas porter d’erreur.", "Élève absent : aucune erreur ne peut lui être attribuée."] |
| V02 | Modification après usage (interface + 5 opérations structurelles) : UNE seule nouvelle version (v2), v1 intacte octet pour octet | ✅ | versions=[[2, True, False], [1, False, True]] |
| V03 | Toutes les corrections historiques conservées à l’identique après modification de la grille | ✅ | 4 réponses |
| V04 | Chaque erreur d’une ancienne correction reste retrouvable : libellé d’origine intact ; renommée / déplacée / fusionnée / supprimée résolues correctement | ✅ | {"P1": {"orig": "P1 — à renseigner", "cur": "P1 — base négative : signe oublié", "merged": false, "exists": true, "q": "753498f9-367d-4580-928d-df9cb09f442f"}, "P2": {"orig": "P2 — à renseigner", "cur": "P2 — à renseigner", "merged": false, "exists": true, "q" |
| V05 | Nouvelle correction après v2 → rattachée à v2 et la fige ; modification suivante → v3 ; erreur supprimée refusée dans la grille courante | ✅ | [[3, True, False], [2, False, True], [1, False, True]] / Erreur inconnue dans la grille courante. |
| V06 | Contrôle d’intégrité global (grilles, références, versions des corrections) sans anomalie | ✅ | [] |
| V07 | Écran Versions : historique (3 versions), journal des modifications et différences | ✅ | 3 versions |
| P01 | Fermer / rouvrir : grilles, versions et corrections conservées à l’identique | ✅ | grilles=7 |
| B01 | Export/restauration : grilles versionnées et corrections restaurées à l’identique (schéma v2) | ✅ | {"classes": 2, "students": 39, "identities": 39, "exams": 5, "attendance": 6, "grids": 7} |
| B02 | Sauvegarde altérée ou incohérente (référence cassée dans une grille) refusée | ✅ |  |
| N01 | Noms : visibles seulement sur demande dans les présences ; masqués dès qu’on quitte l’écran (grille, classes, correction) ; aucun bouton dans la correction | ✅ | affiché sur demande=True, sur grille=0, après retour=0, après classes=0, en correction=0, bouton en correction=0, libellé=Afficher les noms (présences) |
| C01 | Primitives de chiffrement préparées (AES-GCM + PBKDF2) : aller-retour exact ; mauvais code, mauvais élève, donnée altérée refusés | ✅ | {"ok": "ايت بجغي  فاطمة الزهراء", "plainInCt": false, "wrongKey": "refusé", "wrongAad": "refusé", "tamper": "refusé"} |
| T15b | Hors ligne : rechargement de la grille, ajout d’une erreur, chargement de la grille pilote (64 erreurs) | ✅ | SW actif=True |
| T16b | Grille sur téléphone 375 px : 4 onglets sans défilement horizontal de la page, cibles principales ≥ 44 px, formulaire contenu dans l’écran | ✅ | débordements={'structure': 0, 'competences': 0, 'erreurs': 0, 'versions': 0}, petites cibles={'structure': 0, 'competences': 0, 'erreurs': 0, 'versions': 0} |
| E02b | Grille et formulaires fonctionnent sous la CSP stricte (aucun script inline ni eval) | ✅ |  |
| E01 | Aucune erreur JavaScript inattendue pendant les tests | ✅ |  |
| G01 | Migration d’une base LOT 1 (v1) vers LOT 2 (v2) : données intactes, nouveau magasin créé, contrôle ancien doté d’une grille vide | ✅ | 1→2 {'classes': 1, 'students': 39, 'ident': 39, 'exams': 1, 'att': 1, 'abs': 1} |
| G02 | Une sauvegarde du LOT 1 (schéma v1) se restaure dans le LOT 2 ; la grille manquante est recréée à l’ouverture | ✅ | {"classes": 1, "students": 39, "grids": 0, "integ": []} |

## Détail — non-régression LOT 1

| ID | Test | Résultat | Détail |
|---|---|---|---|
| T01 | Importer les 39 élèves du fichier fourni | ✅ | aperçu=39, en base=39 |
| T02 | Noms arabes identiques au fichier Excel (comparaison exacte) | ✅ | 39/39 identiques=True; espaces doubles conservés=True; affichage DOM n°4 ok=True |
| S01 | Doublon de numéro refusé | ✅ | Le numéro 7 est déjà utilisé dans cette classe. |
| S02 | Doublon de nom (variantes arabes/espaces) refusé | ✅ |  |
| S03 | Injection HTML/JS neutralisée (texte affiché littéralement) | ✅ | script exécuté=None, balises injectées=0 |
| S04 | Retrait d’un élève = suppression douce (donnée conservée, restaurable) | ✅ | [True] |
| S05 | Réimport du même fichier : doublons détectés, rien d’ajouté | ✅ |  |
| S06 | Import CSV (BOM, « ; », guillemets, arabe, accents) | ✅ | [[1, 'Élève, Premier'], [2, 'سلمى الهروي'], [3, 'Jean-Luc Dupont']] |
| T03 | Marquer plusieurs élèves absents | ✅ | 36 présent(s) · 3 absent(s) · non évalués : 36 · en cours : 0 · terminés : 0 |
| T04 | Les absents sont exclus de la liste de correction | ✅ | 36 élèves listés |
| T17 | Aucun nom visible en correction ni dans les présences (par défaut) ; l’API ne renvoie pas de nom | ✅ | fuites correction=0, présences=0, champs API=['answers', 'correctionStatus', 'examId', 'id', 'number', 'presence', 'studentId', 'updatedAt'] |
| T13a | États présent/absent/non évalué/en cours/terminé distincts, sans perte au changement de statut | ✅ | {"midPresence": "absent", "midStatus": "termine", "inList": false, "backStatus": "termine", "sum": {"total": 39, "present": 36, "absent": 3, "non_evalue": 34, "en_cours": 1, "termine": 1}, "bad": "Statut de correction inconnu."} |
| T11 | Fermer et rouvrir : l’application reprend où elle en était | ✅ | absents=[5, 12, 30] |
| T12 | Conservation exacte de toutes les données après réouverture | ✅ | classes=2, élèves=43, présences=5 |
| T14a | Export complet : format, version, comptages, empreinte SHA-256 | ✅ | {"classes": 2, "students": 43, "identities": 43, "exams": 1, "attendance": 5, "grids": 1} |
| T14b | Sauvegarde altérée refusée (contrôle d’empreinte) | ✅ |  |
| T14c | Restauration : état identique à l’export, confirmation par saisie, instantané de sécurité créé | ✅ | classes avant restauration=0 |
| T15 | Fonctionnement hors ligne (rechargement, modification, export, import Excel) | ✅ | service worker actif=True, export hors ligne ok=True, import xlsx hors ligne ok=True |
| T16 | Interface téléphone 375 px : pas de défilement horizontal, cibles tactiles ≥ 44 px, saisie tactile | ✅ | débordements=(0, 0, 0), cibles trop petites=0 |
| E02 | L’application fonctionne sous la Content-Security-Policy stricte (aucun script inline, aucun eval) | ✅ |  |
| E01 | Aucune erreur JavaScript pendant l’ensemble des tests | ✅ | Error: Le numéro 7 est déjà utilisé dans cette classe.     at assertNoDuplicate (http://localhost:8765/js/roster.js:43:36)     at async Module.addStudent (http://localhost:8765/js/roster.js:51:3)     at async HTMLFormElement.onsubmit (http://localhost:8765/js/ |

## Non exécutés (hors périmètre du LOT 2)

- T07–T10 (correction individuelle, tableau global, synchronisation) et le volet « question non traitée / non évaluée » de T13 : LOT 3. Le LOT 2 fournit seulement la couche de données (`setAnswer`, versions) testée par V01–V06 ; aucune interface de saisie de correction n'existe encore.

## Réserves et défauts trouvés pendant les tests

- **Défaut corrigé (anonymat)** : en navigation très rapide, l'écran des présences pouvait encore afficher les noms une fraction de seconde après avoir été quitté, et une navigation enchaînée pouvait même ne pas les masquer. Corrigé : masquage selon l'ancienne/nouvelle adresse de l'événement, effacement immédiat de l'écran, masquage aussi quand l'onglet passe en arrière-plan. Vérifié : 0 fuite sur 25 essais rapides et test N01. Ce défaut est apparu de façon intermittente avant correction.
- **Service worker** : passé en « réseau d'abord, cache en secours » pour que les mises à jour arrivent immédiatement en ligne. Pour un utilisateur venant du LOT 1 (ancien service worker « cache d'abord »), la mise à jour demande un ou deux rechargements (test G01 : attente du remplacement de l'ancien cache).
- Hors ligne et téléphone : Chromium uniquement ; téléphone émulé (375×667, tactile), pas un vrai appareil ; Safari/iOS non testé.
- Le harnais désactive la CSP pour ses attentes internes ; E02/E02b vérifient séparément le fonctionnement sous la CSP stricte réelle.
- G01/G02 : migration testée avec un vrai code LOT 1 (base v1 créée par l'ancienne application) puis remplacement des fichiers.