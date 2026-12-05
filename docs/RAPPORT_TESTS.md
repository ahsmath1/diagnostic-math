# Rapport de tests — LOT 1

Exécutés dans un vrai Chromium (Playwright 1.63) contre l'application servie en HTTP local, avec les fichiers réels `2AC-noms.xlsx`. Script : `tests/run_tests.py` ; résultats bruts : `tests/results.json`.

**Résultat : 21/21 tests exécutés réussis.**

| ID | Test | Résultat | Détail |
|---|---|---|---|
| T01 | Importer les 39 élèves du fichier fourni | ✅ réussi | aperçu=39, en base=39 |
| T02 | Noms arabes identiques au fichier Excel (comparaison exacte) | ✅ réussi | 39/39 identiques=True; espaces doubles conservés=True; affichage DOM n°4 ok=True |
| S01 | Doublon de numéro refusé | ✅ réussi | Le numéro 7 est déjà utilisé dans cette classe. |
| S02 | Doublon de nom (variantes arabes/espaces) refusé | ✅ réussi |  |
| S03 | Injection HTML/JS neutralisée (texte affiché littéralement) | ✅ réussi | script exécuté=None, balises injectées=0 |
| S04 | Retrait d’un élève = suppression douce (donnée conservée, restaurable) | ✅ réussi | [True] |
| S05 | Réimport du même fichier : doublons détectés, rien d’ajouté | ✅ réussi |  |
| S06 | Import CSV (BOM, « ; », guillemets, arabe, accents) | ✅ réussi | [[1, 'Élève, Premier'], [2, 'سلمى الهروي'], [3, 'Jean-Luc Dupont']] |
| T03 | Marquer plusieurs élèves absents | ✅ réussi | 36 présent(s) · 3 absent(s) · non évalués : 36 · en cours : 0 · terminés : 0 |
| T04 | Les absents sont exclus de la liste de correction | ✅ réussi | 36 élèves listés |
| T17 | Aucun nom visible en correction ni dans les présences (par défaut) ; l’API ne renvoie pas de nom | ✅ réussi | fuites correction=0, présences=0, champs API=['correctionStatus', 'examId', 'id', 'number', 'presence', 'studentId', 'updatedAt'] |
| T13a | États présent/absent/non évalué/en cours/terminé distincts, sans perte au changement de statut | ✅ réussi | {"midPresence": "absent", "midStatus": "termine", "inList": false, "backStatus": "termine", "sum": {"total": 39, "present": 36, "absent": 3, "non_evalue": 34, "en_cours": 1, "termine": 1}, "bad": "Statut de correction inconnu."} |
| T11 | Fermer et rouvrir : l’application reprend où elle en était | ✅ réussi | absents=[5, 12, 30] |
| T12 | Conservation exacte de toutes les données après réouverture | ✅ réussi | classes=2, élèves=43, présences=5 |
| T14a | Export complet : format, version, comptages, empreinte SHA-256 | ✅ réussi | {"classes": 2, "students": 43, "identities": 43, "exams": 1, "attendance": 5} |
| T14b | Sauvegarde altérée refusée (contrôle d’empreinte) | ✅ réussi |  |
| T14c | Restauration : état identique à l’export, confirmation par saisie, instantané de sécurité créé | ✅ réussi | classes avant restauration=0 |
| T15 | Fonctionnement hors ligne (rechargement, modification, export, import Excel) | ✅ réussi | service worker actif=True, export hors ligne ok=True, import xlsx hors ligne ok=True |
| T16 | Interface téléphone 375 px : pas de défilement horizontal, cibles tactiles ≥ 44 px, saisie tactile | ✅ réussi | débordements=(0, 0, 0), cibles trop petites=0 |
| E02 | L’application fonctionne sous la Content-Security-Policy stricte (aucun script inline, aucun eval) | ✅ réussi |  |
| E01 | Aucune erreur JavaScript pendant l’ensemble des tests | ✅ réussi | Error: Le numéro 7 est déjà utilisé dans cette classe.
    at assertNoDuplicate (http://localhost:8765/js/store.js:59:36)
    at async Module.addStudent (http://localhost:8765/js/store.js:67:3)
    at async HTMLFormElement.onsubmit (http://localhost:8765/js/main.js:117:82); Error: Un élève portant ce nom existe déjà (n° 37).
    at assertNoDuplicate (http://localhost:8765/js/store.js:60:46)
    at async Module.addStudent (http://localhost:8765/js/store.js:67:3)
    at async HTMLFormElement.onsubmit (http://localhost:8765/js/main.js:117:82) |

## Tests de la spécification non exécutés à ce stade

| ID | Raison |
|---|---|
| T05 Charger la grille du contrôle pilote | LOT 2 |
| T06 Ajouter/modifier une erreur | LOT 2 |
| T07 Corriger un élève (mode individuel) | LOT 3 |
| T08 Synchronisation vers le tableau global | LOT 3 |
| T09 Modifier une case du tableau global | LOT 3 |
| T10 Synchronisation vers le mode individuel | LOT 3 |
| T13 (volet questions « non traitée » / « non évaluée ») | LOT 3 — seul le volet statuts d'élève est testé (T13a) |
| T18 Contrôle à structure différente | LOT 2 |

## Réserves honnêtes

- T15 : hors ligne vérifié avec le service worker de Chromium (rechargement, modification, export, import Excel). Pas testé sur Safari/iOS.
- T16 : téléphone **émulé** (Chromium 375×667, tactile) ; à confirmer sur un vrai téléphone.
- Le harnais de test désactive la CSP pour ses attentes internes ; E02 vérifie séparément que l'application fonctionne sous la CSP stricte réelle.
- Un défaut réel a été trouvé et corrigé pendant les tests : un rendu périmé pouvait écraser l'écran courant (course entre sauvegarde et navigation) ; corrigé par un jeton de rendu.