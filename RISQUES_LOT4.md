# Risques techniques et mesures de protection — LOT 4

Probabilité (P) et impact (I) : **F**aible, **M**oyen, **É**levé. « Résiduel » = niveau après mesures. Chaque risque renvoie à des exigences (SEC-…) et des tests (`PLAN_TESTS_LOT4.md`).

## A. Constats sur le code actuel (relevés en lecture seule)
| ID | Constat | Gravité | Traitement prévu |
|---|---|---|---|
| F1 | `restoreBackup` enregistre dans `meta.preRestoreSnapshot` une sauvegarde **avec les noms en clair** | Élevée | SEC-510 ; tests B-11, M-09, M-10 |
| F2 | L'export actuel contient les identités en clair | Élevée | SEC-501/502/504 |
| F3 | `checkData` traite l'absence d'identité comme une anomalie | Moyenne (bloquerait les sauvegardes sans identités) | SEC-509 ; test B-10 |
| F4 | `restoreBackup`/`replaceAll` écrasent le magasin `identities` | Moyenne | SEC-506 ; test B-06 |
| F5 | Dérivation par défaut à 310 000 itérations dans `crypto-vault.js` | Moyenne | SEC-201 (≥ 600 000, mesuré) ; U-06 |

## B. Registre des risques
| ID | Risque | P | I | Mesures | Tests | Résiduel |
|---|---|---|---|---|---|---|
| R-01 | **Perte de la phrase et de la clé de secours** : noms définitivement illisibles | M | É | Clé de secours obligatoire et confirmée ; impression ; rappel ; sauvegarde sans identités toujours possible ; avertissement explicite | R-01, R-06, R-08 | Faible (accepté, par conception) |
| R-02 | **Phrase de passe faible** devinée hors ligne sur une base copiée | M | É | ≥ 12 caractères, liste de phrases courantes, indicateur de force, PBKDF2 ≥ 600 000 ; information sur les limites | U-13, U-06 | Moyen (dépend de l'utilisateur) |
| R-03 | **Échec de la migration** (bug, coupure) laissant des données illisibles | F | É | Préparation et vérification en mémoire ; transaction unique ; contrôle post-migration ; retour arrière ; sauvegarde de sécurité obligatoire | M-03, M-04, M-07, M-11 | Faible |
| R-04 | **Régression** des LOT 1–3 par modification de `main.js`, `roster.js`, `backup.js` | M | É | Étapes courtes avec portes ; fichiers de correction/versionnement gelés (empreintes) ; 85 tests en 2 modes ; INV-2/3 | N-A à N-H | Faible |
| R-05 | **Fuite de noms** par un canal oublié (caches, instantanés, journaux, URL, titres) | M | É | Scanner de fuite sur toute la base, caches, stockages, fichiers ; interdiction de journaliser noms/clés ; revue de code ciblée | M-10, B-01, B-05, P-14, N-H | Faible |
| R-06 | **Mauvais usage de l'IV** (réutilisation) ou erreur de conception AES-GCM | F | É | IV aléatoire par chiffrement ; AAD ; WebCrypto natif (pas de code cryptographique maison) ; vecteurs et cas négatifs | U-02 à U-04 | Très faible |
| R-07 | **Clé conservée en mémoire trop longtemps** | M | M | Auto-verrouillage 5 min par horodatage, veille, arrière-plan, `pagehide`, abandon à la sortie des écrans nominatifs (D5), multi-onglets | L-01 à L-13 | Moyen (limite du navigateur) |
| R-08 | **Minuteur trompé** (onglet en arrière-plan, veille, horloge modifiée) | M | M | Double horodatage, contrôle au retour d'onglet, verrouillage en arrière-plan > 60 s (D6) | L-05 | Faible |
| R-09 | **Deux onglets** : état incohérent, migration concurrente | M | M | BroadcastChannel (verrouillage commun), verrou de migration, refus si autre onglet ouvert | L-09, M-05 | Faible |
| R-10 | **Données en clair résiduelles** dans les fichiers internes d'IndexedDB après chiffrement (non effacées physiquement) | M | M | Suppression de l'instantané de restauration ; chiffrement dans une transaction unique ; conseil de purger les anciennes sauvegardes ; assainissement par copie écarté (D10) | M-10 (couvre ce que l'application peut lire) | **Moyen — non éliminable par l'application** |
| R-11 | **Résidus en mémoire** (tas JavaScript, tampons) après verrouillage | M | F | Durée de vie minimale des noms, aucune copie globale, libération des références ; pas de garantie de « mise à zéro » | revue de code | Moyen (limite du navigateur) |
| R-12 | **Sauvegarde chiffrée illisible** (phrase changée depuis, clé de secours régénérée) | M | M | Dates affichées ; la sauvegarde embarque ses propres enveloppes ; avertissement au changement de phrase (« refaites une sauvegarde ») ; récupération par la clé de l'époque | B-02, B-03, R-05 | Moyen |
| R-13 | **Sauvegarde sans identités mal comprise** : noms perdus à la restauration sur un autre appareil | M | M | Restauration conservant les identités existantes ; réassociation par numéro ; messages explicites | B-06, B-07 | Faible |
| R-14 | **Anciennes sauvegardes en clair** (v1/v2) restant sur l'appareil, Drive ou messageries | É | M | Avertissement ; conseil de suppression ; l'application ne peut pas les effacer | B-09 | Moyen (hors du contrôle de l'application) |
| R-15 | **Perte de la base** par le navigateur (purge de stockage, Safari sur site non installé, vidage manuel) | M | É | Stockage persistant demandé ; installation en PWA ; rappels de sauvegarde ; sauvegardes des deux modes ; comportement iOS à vérifier sur appareil | MAN-1/2 | Moyen |
| R-16 | **Incompatibilité navigateur** (WebCrypto, `navigator.locks`, BroadcastChannel absents) | F | M | Détection ; repli documenté (verrouillage par onglet, migration refusée si non garantie) ; message clair | P-12, MAN-2 | Faible |
| R-17 | **Performance** : dérivation lente sur téléphone d'entrée de gamme | M | F | Mesure à l'activation, plafond de durée, indicateur de progression ; seuil minimal conservé | U-11, M-13 | Faible |
| R-18 | **Erreur d'ergonomie** : enseignant verrouillé en pleine séance de gestion de classe, perte de saisie | M | M | Conservation de la saisie du formulaire, déverrouillage rapide, correction jamais bloquée (INV-6) | P-02, L-07, L-08 | Faible |
| R-19 | **Mise à jour du service worker** : mélange d'anciens et de nouveaux fichiers pendant l'activation | M | M | Réseau d'abord (déjà en place), nom de cache versionné, vérification au démarrage de la cohérence de version ; test de mise à jour depuis LOT 3 | N-F, M-08 | Faible |
| R-20 | **Injection (XSS) ou extension malveillante** lisant les noms affichés | F | É | CSP stricte conservée ; aucun `innerHTML` avec des données ; noms affichés seulement sur demande | E02-type, P-12 | Moyen (hors périmètre pour les extensions) |
| R-21 | **Faux sentiment de sécurité** : le hachage SHA-256 pris pour un chiffrement | M | M | Textes d'aide explicites (intégrité ≠ confidentialité) ; deux modes clairement nommés | SEC-511, B-13 | Faible |
| R-22 | **Dérive de périmètre** : modification involontaire des structures de correction | F | É | Empreintes des fichiers gelés ; comparaison de schéma ; revue avant livraison | N-D, N-E | Très faible |
| R-23 | **Attaque par force brute en ligne** sur l'écran de déverrouillage | F | F | Délais croissants (limitation d'usage uniquement) ; sans effet contre une attaque hors ligne (dit clairement) | L-11 | Faible |
| R-24 | **Compatibilité des données** : sauvegardes v1/v2, bases LOT 1/2/3 non restaurables | F | É | Format v3 rétro-compatible ; tests de chaîne complète | B-09, M-08, G01/G02 | Très faible |
| R-25 | **Fuite par l'écran** (capture, observation) | M | F | Hors périmètre ; masquage automatique ; avertissement dans l'aide | — | Accepté |

## C. Limites que le LOT 4 ne supprimera pas
1. Pas de protection contre un appareil compromis ou une extension malveillante.
2. Pas de garantie d'effacement physique des anciennes valeurs en clair (R-10).
3. Pas de garantie de « mise à zéro » de la mémoire (R-11).
4. Aucune récupération possible si la phrase et la clé de secours sont perdues (R-01).
5. Un fichier de sauvegarde **sans identités** reste, avec la liste de classe, ré-identifiable : la protection porte sur le lien numéro ↔ nom, pas sur la liste Excel conservée ailleurs.

## D. Mesures transversales de pilotage
- Étapes courtes avec porte de sortie (cahier § 8) ; arrêt si un test critique échoue.
- Fichiers de correction et de versionnement **gelés par empreinte** pendant tout le lot.
- Scanner de fuite exécuté à chaque étape.
- Sauvegarde de la base d'essai avant chaque test de migration ; données de test fictives sauf la classe 2AC fournie.
- Revue de sécurité finale (check-list : aucun secret journalisé, aucun nom hors `identities`, aucune dépendance nouvelle, CSP inchangée).
