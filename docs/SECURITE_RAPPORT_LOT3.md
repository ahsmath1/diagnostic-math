# Rapport de sécurité actualisé — LOT 3

## Périmètre
Le LOT 3 n'active pas le chiffrement et ne modifie pas le système d'identités (consigne). `identities.js`, `roster.js`, `crypto-vault.js` sont strictement identiques à ceux du LOT 2 (somme de contrôle comparée, test T20c). `SECURITE_IDENTITES.md` (étude et plan de chiffrement) reste la référence.

## Vérifications effectuées (tests)
| Contrôle | Résultat |
|---|---|
| Aucun nom ni caractère arabe dans le HTML, le texte et les attributs des 5 écrans de correction (suivi, individuel, tableau, fenêtre de cellule, synthèse) | ✅ T20a |
| Aucun bouton « afficher les noms » dans les écrans de correction | ✅ T20a |
| Aucun module de correction n'atteint `roster.js` / `identities.js`, y compris indirectement (graphe d'imports complet) | ✅ T20c |
| Aucune fonction de correction n'accepte ni ne renvoie un nom ; `correctionData` ne contient que `studentId, number, états, answers` | ✅ T20b/T20c |
| Matrice CSV exportée : numéros uniquement | ✅ T20b |
| Sauvegarde : les noms n'existent que dans le magasin `identities` ; corrections, grilles, contrôles sans nom | ✅ T20b |
| Absents : aucune réponse acceptée ; données conservées mais exclues des calculs | ✅ A04, T10 |
| Intégrité : contrôle des réponses (version, question, erreurs, statuts) dans l'export/restauration | ✅ G05 |
| CSP stricte (aucun script inline, aucun eval) sur les 4 écrans | ✅ E02c |

## Risques résiduels (inchangés, à traiter dans le lot « identités »)
- Noms stockés **en clair** dans IndexedDB et dans le fichier de sauvegarde (magasin `identities`).
- Pas de code d'accès ni de verrouillage.
- Le numéro d'élève reste lié à une identité par la liste de classe : un fichier de correction (CSV, sauvegarde partielle) n'est anonyme que tant que la liste de classe n'est pas jointe.
- Intégrité de la sauvegarde par SHA-256 : détecte une altération accidentelle, ne protège ni la confidentialité ni contre une falsification volontaire recalculée.
