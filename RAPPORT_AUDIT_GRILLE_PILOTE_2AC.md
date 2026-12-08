# Rapport d'audit — grille pilote 2AC (étape 1)

**Statut** : audit en lecture seule. Le code de l'application, le fichier `grille-pilote-2ac.json` et les données du LOT 3 n'ont **pas** été modifiés (empreintes dans `INTEGRITE_LOT3.txt`).

## 1. Objet et méthode
Contrôle automatique du fichier (`outils/audit_grille_pilote.py`, rejouable) puis comparaison avec le scan `2AC-eva.pdf`. Règle appliquée : **ne jamais inventer** un contenu manquant ; tout doute devient une question à l'enseignant.

## 2. Fichier audité

| Élément | Valeur |
|---|---|
| Fichier | `data/grille-pilote-2ac.json` (23 753 octets) |
| SHA-256 | `90b37554738f0d40c2c58a1280deb95dcc89ba080ce52fbec5649d41106b04bc` |
| Format | `diagnostic-maths-grid`, schéma 1 (modèle importable) |
| Contenu | 5 exercices · 13 questions · 7 sous-questions · 13 compétences · 64 erreurs · 20 points |

## 3. Résultats des contrôles automatiques

| Contrôle | Résultat |
|---|---|
| Références (questions, sous-questions, compétences) toutes résolues | ✅ |
| Codes d'erreurs uniques | ✅ 64 / 64 |
| Plages de codes conformes à la grille validée | ✅ F1–F6, P1–P19, C1–C21, EQ1–EQ11, S1–S7 |
| Totaux de points par exercice = somme des questions | ✅ (20 points au total) |
| Chaque compétence est utilisée par au moins une question | ✅ 13 / 13 (une question par compétence) |
| Erreurs dont l'intitulé est « à renseigner » (drapeau `placeholder`) | ⚠️ **64 / 64** |
| Erreurs avec description / interprétation / remédiation | ⚠️ **0 / 64** pour chacun des trois champs |
| Qualification | ⚠️ 64 / 64 « À confirmer » (valeur par défaut, jamais choisie par l'enseignant) |
| Origine | 64 / 64 « anticipée » |
| Erreurs restreintes à une sous-question | 0 / 64 |
| Éléments déjà signalés « à vérifier » dans le fichier | 2 (question 1.1 ; sous-question 2.2 a) |

## 4. Les 64 erreurs à renseigner

Répartition par question (liste complète et gabarit : `LISTE_64_ERREURS_A_RENSEIGNER.md`, `grille-pilote-2ac_a_completer.xlsx`) :

| Question | Codes | Nb | Compétence |
|---|---|---|---|
| 1.1 (Q1) | F1 – F6 | 6 | Fractions |
| 2.1 (A) | P1 – P7 | 7 | Puissances |
| 2.2 (B) | P8 – P12 | 5 | Produits de puissances |
| 2.3 (C) | P13 – P15 | 3 | Racine carrée |
| 2.4 (D) | P16 – P19 | 4 | Équation |
| 3.1 (A) | C1 – C3 | 3 | Degré du polynôme |
| 3.2 (B) | C4 – C8 | 5 | Réduction |
| 3.3 (C) | C9 – C12 | 4 | Addition |
| 3.4 (D) | C13 – C16 | 4 | Multiplication |
| 3.5 (E) | C17 – C21 | 5 | Développement |
| 4.1 (A) | EQ1 – EQ6 | 6 | Traduction d'une situation |
| 4.2 (B) | EQ7 – EQ11 | 5 | Calcul d'une inconnue |
| 5.1 (A) | S1 – S7 | 7 | Traduction en système |

## 5. Structure de saisie préparée (par erreur)

Le classeur reprend les champs du modèle de l'application, plus des colonnes d'aide à la rédaction :

| Champ demandé | Colonne du classeur | Champ du modèle (LOT 2) | Pré-rempli ? | Règle |
|---|---|---|---|---|
| Code | A | `code` | oui (à contrôler) | repère modifiable, jamais réutilisé |
| Question concernée | B, C, D | `questionRef` | oui (à confirmer, V11) | une question par erreur |
| (sous-question visée) | E | `subQuestionRef` | non | facultatif ; liste a–e (2.1) ou a–b (2.2) |
| Compétence concernée | F | `competenceRef` | oui (à confirmer, V10) | nom parmi les 13 (ou nouveau nom) |
| (domaine) | G | `domain` | oui (= compétence, V13) | texte libre |
| **Intitulé précis** | H | `title` | **non** | phrase courte nommant l'erreur observable |
| **Description de l'erreur** | I | `description` | **non** | ce que l'élève fait ou écrit |
| **Remédiation pédagogique** | J | `remediation` | **non** | action proposée |
| (interprétation) | K | `interpretation` | non | facultatif |
| **Qualification** | L | `qualification` | « À confirmer » | liste : Erreur ponctuelle / Difficulté de maîtrise / À confirmer |
| (suivi de rédaction) | M, N | — (hors modèle) | « À renseigner » | À renseigner / Renseignée / À faire valider / Validée |

Compatibilité : les colonnes A, C, F, G, H, I, J, K, L correspondent aux colonnes de l'import CSV du LOT 2 (`code ; intitulé ; description ; question ; compétence ; domaine ; interpretation ; remediation ; qualification`) ; la colonne E (sous-question) n'existe pas dans cet import mais existe dans le modèle JSON.

## 6. Éléments incertains

15 points identifiés (`ELEMENTS_A_VERIFIER_CONTROLE_2AC.md`) : **2** déjà signalés dans le fichier (V01, V02), **5** non signalés mais incertains sur le scan (V03–V07), **8** conventions ou choix à confirmer (V08–V15). Les plus structurants : **V01** (un second cas absent peut imposer deux sous-questions en 1.1), **V10** (granularité des compétences), **V11** (rattachement erreur → question), **V14** (qualification).

## 7. Comment charger vos libellés ensuite (aucune action tant que vous n'avez pas validé)

| Voie | Principe | Effet sur le LOT 3 | Avis |
|---|---|---|---|
| **A. Régénérer le modèle** | un petit script **hors application** (comme `tools/make_pilot.py`) lit votre classeur, produit un nouveau `grille-pilote-2ac.json`, importé via « Importer un modèle de grille » | crée un **nouveau** contrôle (version 1) ; aucun code de l'application modifié | **recommandée**, à faire **avant** toute correction réelle sur ce contrôle |
| B. Saisie dans l'application | modifier les 64 erreurs une à une (écran Banque d'erreurs) | si des corrections existent déjà : une version suivante est créée (comportement validé) | possible, long |
| C. Mise à jour par import CSV | l'import actuel **ajoute** des erreurs, il ne met pas à jour par code : il créerait des doublons | — | **déconseillée** ; nécessiterait une évolution (LOT 3.1) |

Dans tous les cas, le contrôle pilote déjà corrigé (s'il existe) n'est pas touché : ses corrections restent liées à leur version.

## 8. Ce dont j'ai besoin de votre part

1. Réponses aux points de la feuille « À vérifier » (au minimum V01, V02, V10, V11, V14).
2. Pour les 64 erreurs : intitulé, description, remédiation, qualification (par lots possibles : une question à la fois).
3. Votre choix de voie de chargement (§ 7).

## 9. Garantie de non-modification

`INTEGRITE_LOT3.txt` liste l'empreinte SHA-256 de chaque fichier de l'application (`js/`, `css/`, `data/`, `icons/`, `index.html`, `sw.js`, `manifest.webmanifest`) et indique le résultat de la vérification faite à la fin de cette phase.