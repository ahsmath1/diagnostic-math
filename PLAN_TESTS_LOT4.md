# Plan de tests — LOT 4 : sécurité des identités

Document de préparation (aucun test n'est encore écrit ni exécuté). Rattaché à `CAHIER_DES_CHARGES_LOT4.md` : chaque exigence a au moins un test ; chaque test indique sa méthode et son résultat attendu.

## 1. Principes
- **Vrai navigateur** (Chromium via Playwright), vraies données (`2AC-noms.xlsx`, 39 noms arabes), service worker réel, hors ligne réel, CSP stricte réelle.
- **Aucun test déclaré réussi sans exécution** ; aucun test ignoré ; les défauts trouvés sont listés dans le rapport.
- **Deux modes** pour la non-régression : **A** protection désactivée (scripts des 85 tests **inchangés**) ; **B** protection activée (mêmes assertions, déverrouillage préalable fourni par une fonction d'aide dans l'initialisation du test).
- **Horloge simulée** (API `page.clock` de Playwright) pour les 5 minutes ; **injection de pannes** uniquement dans l'environnement de test (point d'interruption nommé par étape, désactivé et absent du code livré, vérifié par un test statique).
- **Scanner de fuite** : outil réutilisable qui exporte tous les magasins IndexedDB (y compris `meta`), les caches du service worker, `localStorage`/`sessionStorage`, les fichiers téléchargés, puis recherche **tout nom** (chaînes exactes et jetons arabes) et tout caractère arabe hors champs binaires autorisés.
- Alertes : tout test sur la cryptographie compare aussi un **cas négatif** (donnée altérée, mauvaise clé, mauvais AAD).

## 2. Niveaux
| Niveau | Contenu | Outil |
|---|---|---|
| U | Unitaires cryptographiques (primitives, formats) | page de test Playwright + vecteurs |
| I | Intégration (coffre, fournisseur, sauvegardes, migration) | Playwright, API des modules |
| E | Bout en bout par l'interface | Playwright (clavier, souris, tactile) |
| N | Non-régression des 85 tests | scripts existants |
| M | Manuels sur appareils réels | liste de contrôle signée |

## 3. Tests unitaires et d'intégration cryptographiques (étape 4.1)
| ID | Exigence | Test | Résultat attendu |
|---|---|---|---|
| U-01 | SEC-101/105 | Aller-retour de 39 noms réels (arabes, espaces doubles, accents, 200 caractères, caractères de contrôle autorisés) | Identiques octet pour octet |
| U-02 | SEC-102 | 1 000 chiffrements du même nom | 1 000 IV distincts, 1 000 chiffrés distincts |
| U-03 | SEC-103 | Échange de deux enregistrements d'élèves | Déchiffrement refusé (AAD) |
| U-04 | SEC-104 | Altération d'un octet de `ct`, de `iv`, tronquage | Refus ; aucun texte partiel |
| U-05 | SEC-204 | Mauvaise phrase ; phrase presque juste (1 caractère) ; phrase vide | Refus identique, sans indication |
| U-06 | SEC-201 | Paramètres KDF : itérations ≥ 600 000, sel aléatoire unique par coffre | Valeurs lues dans `meta.vault` |
| U-07 | SEC-106 | Propriété `extractable` de la clé en usage ; recherche de la DEK brute dans la base | `false` ; introuvable |
| U-08 | SEC-401 | Encodage/décodage de la clé de secours : espaces, tirets, minuscules, confusions (O/0, I/1), erreur de frappe | Décodage tolérant ; erreur de frappe détectée par le contrôle |
| U-09 | SEC-401/404 | Déverrouillage par la phrase puis par la clé de secours | Même DEK (déchiffrement identique) |
| U-10 | SEC-206 | Changement de phrase | Identités non réécrites (empreinte identique) ; ancienne phrase refusée |
| U-11 | NFR-1 | Chronométrage : déverrouillage ; déchiffrement de 40 et de 1 000 identités | Seuils NFR-1 |
| U-12 | SEC-501 | MAC de sauvegarde : calcul, vérification, altération de `data` | Altération détectée |
| U-13 | SEC-202 | Politique de phrase (courte, courante, répétitive, suite, 12+ caractères variés, phrase de mots) | Refus / acceptation conformes |

## 4. Verrouillage et coffre (étape 4.2)
| ID | Exigence | Test | Attendu |
|---|---|---|---|
| L-01 | SEC-301 | Déverrouiller, simuler 4 min 59 s sans activité | Toujours déverrouillé |
| L-02 | SEC-301 | … puis 5 min 00 s | Verrouillé ; message affiché |
| L-03 | SEC-309 | Événements synthétiques/minuteurs de l'application pendant l'attente | Compteur **non** remis à zéro |
| L-04 | SEC-301 | Clic, frappe, toucher, défilement réels à 4 min | Compteur remis à zéro |
| L-05 | SEC-302 | Veille simulée (horloge avancée de 6 min d'un coup), retour de l'onglet | Verrouillé au retour |
| L-06 | SEC-303 | Verrouillage pendant l'affichage des noms (présences, liste de classe) | Plus aucun nom dans le DOM ; 🔒 |
| L-07 | SEC-303 | Verrouillage pendant un dialogue nominatif (modifier un nom) | Dialogue fermé ; pas de plantage |
| L-08 | SEC-305 / INV-6 | Verrouillage **pendant** une série d'enregistrements de correction | Toutes les réponses enregistrées |
| L-09 | SEC-306 | Deux onglets : verrouillage dans l'un | L'autre se verrouille ; déverrouillage non propagé |
| L-10 | SEC-304 | Bouton « Verrouiller maintenant » | Immédiat |
| L-11 | SEC-205 | 3, 4, 6 échecs consécutifs | Délais croissants ; compteur persistant |
| L-12 | SEC-307/308 | Navigation hors écrans nominatifs (si D5 retenue) ; `pagehide` | Clé abandonnée |
| L-13 | SEC-301 | Déverrouillage → inactivité 5 min → ré-déverrouillage → nouveau cycle de 5 min | Chaque cycle correct |

## 5. Interface et opérations nominatives (étape 4.3)
| ID | Exigence | Test | Attendu |
|---|---|---|---|
| P-01 | SEC-601 | Verrouillé : importer l'Excel | Demande de déverrouillage, import poursuivi ensuite |
| P-02 | SEC-601 | Verrouillé : ajouter / modifier / restaurer un élève | Idem ; saisie conservée |
| P-03 | SEC-602 | Import de 39 élèves : coupure forcée avant/pendant l'écriture | Aucun élève ajouté, aucun nom en clair |
| P-04 | SEC-603 | Aperçu d'import | Effectifs seulement, aucun nom |
| P-05 | SEC-604 | Réimport (tous doublons) ; doublon de nom (variantes arabes) ; doublon de numéro | Doublons détectés ; **aucun index de noms** en base |
| P-06 | SEC-605 | Après import/ajout : champ fichier, champ nom | Vidés |
| P-07 | SEC-606 | 5 001 lignes ; nom de 201 caractères ; fichier de 6 Mo ; format inconnu | Rejets clairs |
| P-08 | SEC-607 | Reprise de T01/T02 en mode protégé | 39/39 identiques à l'Excel |
| P-09 | §4.5 | Verrouillé : liste de classe | Numéros + 🔒 ; « Retirer » possible |
| P-10 | SEC-801–804 | Écran Sécurité : états, boutons, textes, focus clavier, lecteur d'écran (rôles ARIA) | Conformes |
| P-11 | SEC-804 | 375 px, tactile : assistant, déverrouillage, écran Sécurité | Pas de débordement, cibles ≥ 44 px |
| P-12 | SEC-805/806 | CSP réelle ; hors ligne complet | Aucune violation ; aucune requête réseau |
| P-13 | INV-1 | Graphe d'imports des modules de correction | Aucun accès à `identities`, `roster`, `vault`, `crypto-vault` |
| P-14 | INV-7 | Scan des 5 écrans de correction (HTML, texte, attributs) | Aucun nom, aucun caractère arabe |

## 6. Sauvegardes (étape 4.4)
| ID | Exigence | Test | Attendu |
|---|---|---|---|
| B-01 | SEC-501/INV-5 | Export **chiffré avec identités** ; scan du fichier | Aucun nom ; `vault` et `mac` présents |
| B-02 | SEC-501 | Restauration du B-01 dans un **navigateur vierge** avec la phrase | 39 noms identiques ; corrections et versions identiques |
| B-03 | SEC-501 | Idem avec la **clé de secours** | Idem |
| B-04 | SEC-505 | Mauvaise phrase ; fichier altéré (data, vault, mac, sha256) ; fichier tronqué ; format étranger | Refus ; **état antérieur intact** (comparaison d'empreintes) |
| B-05 | SEC-502 | Export **sans identités** ; scan | Aucun nom ni caractère arabe |
| B-06 | SEC-506 | Restauration du B-05 sur la base d'origine | Identités existantes **conservées** ; corrections restaurées |
| B-07 | SEC-506/507 | Restauration du B-05 sur un navigateur vierge, puis réassociation par import (par numéro) | Numéros seuls puis noms réassociés ; aucune identité écrasée |
| B-08 | SEC-504 | Protection active : chercher un export en clair | Introuvable |
| B-09 | SEC-508 | Restauration de sauvegardes **v1 et v2** (noms en clair) en mode protégé | Noms chiffrés à la restauration ; avertissement affiché |
| B-10 | SEC-509 | Intégrité sur sauvegarde sans identités | Aucune « identité manquante » |
| B-11 | SEC-510/F1 | Après toute restauration : scan de `meta.preRestoreSnapshot` | Aucun nom en clair |
| B-12 | SEC-505 | Coupure pendant la restauration | Base inchangée ou entièrement restaurée |
| B-13 | SEC-503 | Noms de fichiers, libellés de mode | Conformes |
| B-14 | SEC-501 | Export exige un déverrouillage récent | Verrouillé → demande de saisie |
| B-15 | — | Rejouer G05 (corrections + versions dans l'export/restauration) dans les deux modes | Identique |

## 7. Clé de secours et récupération (étape 4.5)
| ID | Exigence | Test | Attendu |
|---|---|---|---|
| R-01 | SEC-402 | Activation sans confirmation / avec mauvaise ressaisie | Impossible |
| R-02 | SEC-401 | Scan de la base après activation | Clé de secours introuvable |
| R-03 | SEC-404 | « Phrase oubliée » : clé de secours → nouvelle phrase obligatoire | Parcours complet ; ancienne phrase refusée |
| R-04 | SEC-404 | Clé de secours avec fautes de frappe / mauvaise casse / espaces | Tolérée ou refusée avec message précis |
| R-05 | SEC-405 | Régénération de la clé ; ancienne clé | Ancienne refusée, nouvelle acceptée |
| R-06 | SEC-406 | Perte des deux (simulation) | Message explicite ; aucune porte dérobée (aucun contournement trouvé) |
| R-07 | SEC-403 | Impression de la feuille de clé | Lisible, une page ; aucune requête réseau |
| R-08 | SEC-407 | Bandeau de rappel | Visible jusqu'à confirmation |

## 8. Migration sécurisée (étape 4.5)
| ID | Exigence | Test | Attendu |
|---|---|---|---|
| M-01 | SEC-702 | Migration de la classe 2AC (39 noms arabes) | 39/39 identiques ; numéros ↔ identités inchangés |
| M-02 | SEC-703 | Empreintes par magasin (`attendance`, `grids`, `exams`, `classes`, `students`) avant/après | **Identiques** |
| M-03 | SEC-701 | **Panne à chaque étape** (points d'interruption 1 à 9) | État final tout-clair ou tout-chiffré, jamais mixte ; application utilisable |
| M-04 | SEC-701 | Fermeture de l'onglet pendant la transaction | Idem |
| M-05 | SEC-704 | Deuxième onglet ouvert | Migration refusée |
| M-06 | SEC-704 | Base avec incohérence | Migration refusée avec message |
| M-07 | SEC-701 | Modification concurrente d'une identité entre préparation et validation | Validation refusée, rien écrit |
| M-08 | SEC-705 | Base **issue du LOT 1** (code réel LOT 1) → mise à jour → migration | Chaîne complète sans perte |
| M-09 | SEC-510 | `meta.preRestoreSnapshot` après migration | Supprimé / sans nom |
| M-10 | INV-5 | Scan complet de la base, des caches et stockages après migration | Aucun nom en clair |
| M-11 | SEC-701 | Contrôle post-migration : écart simulé | Retour arrière depuis la mémoire, message |
| M-12 | SEC-706 | (si D8) Désactivation : atomique, phrase exigée | Noms identiques à l'original |
| M-13 | NFR-1 | 1 000 identités | ≤ 5 s ; pas de blocage de l'interface |
| M-14 | SEC-701 | Migration puis activité de correction immédiate | Corrections intactes |

## 9. Non-régression (étape 4.6)
| ID | Test | Attendu |
|---|---|---|
| N-A | Les **85 tests** (LOT 1 : 21, LOT 2 : 31, LOT 3 : 33), scripts **inchangés**, protection **désactivée** | 85/85 |
| N-B | Les 85 tests avec protection **activée** (déverrouillage dans l'initialisation uniquement) | 85/85 ; seules les vérifications qui lisent les noms passent par le déverrouillage |
| N-C | Tests impactés à revoir explicitement : T01/T02 et S01–S06 (import/noms), N01 (affichage des noms), T14/T14c et B01/B02 (sauvegardes), G01/G02 (migration), T20a–c, G05 | Chacun exécuté dans les deux modes, assertions inchangées |
| N-D | Somme de contrôle de `store.js`, `grid.js`, `analysis.js`, `views-correction.js`, `views-grid.js`, `events.js`, `xlsx-reader.js` | Identiques au LOT 3 |
| N-E | Comparaison de schéma IndexedDB (magasins, index, clés) | Identique (INV-2) |
| N-F | Hors ligne, CSP réelle, 375 px sur les écrans existants | Inchangés |
| N-G | Test statique : aucun point d'injection de panne dans le code livré | Aucun |
| N-H | Scan de fuite complet (IndexedDB, caches, stockages, fichiers, CSV de correction) en fin de parcours complet | Aucun nom |

## 10. Tests manuels sur appareils réels (étape 4.6)
| ID | Appareil | Vérifications |
|---|---|---|
| MAN-1 | Android (Chrome) installé en PWA | Activation, verrouillage à 5 min, veille, restauration, impression/partage de la clé |
| MAN-2 | iPhone (Safari, PWA) | Idem ; comportement de `navigator.locks`, persistance du stockage |
| MAN-3 | Windows 11 (Edge/Chrome) | Idem + impression |
| MAN-4 | Appareil prêté (scénario d'intrusion) | Impossible d'afficher les noms sans phrase ; correction restant possible |
Chaque test manuel est consigné avec date, appareil, version de navigateur, résultat.

## 11. Critères de sortie
Zéro test ignoré ; zéro échec ; zéro nom retrouvé par le scanner de fuite ; INV-1 à INV-7 vérifiés ; rapport de tests complet (identifiants, méthode, résultat réel, captures) livré avec chaque étape.
