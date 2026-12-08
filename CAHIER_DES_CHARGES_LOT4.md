# Cahier des charges technique — LOT 4 : sécurité des identités

**Version 1.0 — projet soumis à validation.** Aucune ligne de code ne sera écrite avant votre validation écrite de ce document (et des décisions du § 9).
Références : `SECURITE_IDENTITES.md` (étude du LOT 2), `SECURITE_RAPPORT_LOT3.md`, code du LOT 3 (85 tests sur 85).

---

## 1. Objet, périmètre, contraintes

### 1.1 Objectif
Protéger les **noms des élèves** stockés sur l'appareil : chiffrement au repos, accès par phrase de passe, verrouillage automatique, sauvegardes sûres, récupération en cas d'oubli, migration sans perte des données existantes.

### 1.2 Dans le périmètre
1. Chiffrement des identités par **AES-GCM 256**.
2. **Phrase de passe** + dérivation de clé sécurisée.
3. **Verrouillage automatique après 5 minutes d'inactivité** (et verrouillage manuel).
4. **Sauvegarde chiffrée avec identités**.
5. **Sauvegarde sans identités**.
6. **Clé de secours** et procédure de récupération.
7. Protection de l'**import Excel/CSV** et de l'**ajout / modification d'élèves**.
8. **Migration sécurisée** des identités existantes (clair → chiffré).
9. Écran « Sécurité » (configuration, état, verrouillage, changement de phrase, clé de secours).
10. Tests de sécurité et de non-régression.

### 1.3 Hors périmètre (non modifié)
Structures de correction (`attendance.answers`), grilles et versionnement (`grids`), calculs de synthèse, écrans de correction, `analysis.js`, `grid.js`, `views-correction.js`, `views-grid.js`. Pas de serveur, de compte en ligne, de multi-utilisateur, d'IA. Pas de chiffrement des numéros, des grilles ni des corrections (sans nom, elles n'identifient personne).

### 1.4 Contraintes impératives (reprises de votre demande)
C1 — ne pas supprimer de fonctionnalité validée · C2 — ne pas modifier les structures de correction et de versionnement · C3 — aucune régression LOT 1, 2, 3 · C4 — conserver la séparation identités / correction · C5 — aucun développement avant validation.

### 1.5 Invariants testables (critères de non-régression structurels)
| ID | Invariant |
|---|---|
| INV-1 | Aucun module de correction/grille n'importe `identities.js`, `roster.js`, `vault.js`, `crypto-vault.js` (graphe d'imports complet, test T20c étendu). |
| INV-2 | Les magasins `attendance`, `grids`, `exams` et leurs enregistrements ne changent pas de forme (comparaison de schéma avant/après). |
| INV-3 | Signatures et comportements de `store.js`, `grid.js`, `analysis.js` inchangés : ces fichiers sont **octet pour octet identiques** (somme de contrôle) — sinon la modification est justifiée et validée. |
| INV-4 | Avec la protection **désactivée**, les 85 tests existants passent **sans modification des scripts**. |
| INV-5 | Hors du magasin `identities`, aucun nom n'est jamais écrit (IndexedDB, caches, stockages web, fichiers exportés). |
| INV-6 | Une donnée de correction n'est jamais bloquée par le verrouillage des identités (corriger reste possible verrouillé). |
| INV-7 | Les écrans de correction n'affichent jamais de nom, verrouillé ou non. |

---

## 2. Modèle de menace

| Acteur / scénario | Couvert ? | Moyen |
|---|---|---|
| Personne qui ouvre l'appareil/l'app déverrouillé(e) sans connaître la phrase de passe | ✅ | verrouillage + auto-verrouillage 5 min |
| Vol / perte de l'appareil, lecture de la base IndexedDB | ✅ | noms chiffrés AES-GCM ; clé jamais stockée en clair |
| Fichier de sauvegarde égaré, transféré (messagerie, Drive, clé USB) | ✅ | sauvegarde chiffrée (avec identités) ou sans identités |
| Altération d'un chiffré / échange de chiffrés entre élèves | ✅ | AES-GCM authentifié, AAD = identifiant de l'élève |
| Phrase de passe devinée hors ligne sur la base copiée | ⚠️ atténué | dérivation PBKDF2 ≥ 600 000 itérations, phrase ≥ 12 caractères, indicateur de force |
| Perte de la phrase de passe | ✅ récupérable | clé de secours (256 bits) |
| Perte de la phrase **et** de la clé de secours | ❌ irrécupérable (par conception) | information explicite avant activation |
| Logiciel malveillant, extension de navigateur, appareil compromis | ❌ | hors périmètre |
| Personne qui observe l'écran pendant l'affichage des noms | ❌ | masquage automatique, mais pas de protection visuelle |
| Résidus en mémoire / fichiers du navigateur après effacement | ⚠️ limité | durée de vie minimale en mémoire ; pas de garantie d'effacement physique (voir RISQUES R-10, R-11) |

---

## 3. Point de départ (relevé du code LOT 3, lecture seule)

| Constat | Conséquence pour le LOT 4 |
|---|---|
| `identities.js` : interface asynchrone avec fournisseur remplaçable (`setProvider`), `LockedError`, `putNameOp`, `getName(s)` | Base d'accueil du fournisseur chiffré ; peu de changements d'API. |
| `roster.js` est le seul module (avec `main.js`, écran de présences) à lire les noms | Périmètre de modification restreint et vérifiable. |
| `crypto-vault.js` : AES-GCM 256, PBKDF2 (**310 000** itérations par défaut), AAD par élève ; testé, non branché | À renforcer : 600 000 itérations minimum, enveloppement de clé (DEK), HKDF, clé de secours. |
| **F1** `backup.js › restoreBackup` enregistre dans `meta.preRestoreSnapshot` une **sauvegarde complète avec les noms en clair** | Fuite de confidentialité à corriger (exclure ou chiffrer). |
| **F2** `buildBackup` exporte `identities` en clair | Remplacé par les deux modes de sauvegarde (§ 5.5). |
| **F3** `checkData` signale « identité manquante » comme anomalie | À adapter : une sauvegarde sans identités est un cas **normal**. |
| **F4** `restoreBackup` appelle `replaceAll` : remplace tous les magasins, `identities` compris | À adapter pour « restaurer sans écraser les identités existantes ». |
| Aucun usage de `localStorage` / `sessionStorage` ; le service worker ne met en cache que des fichiers de l'application | Pas de fuite par ces canaux (à garder vérifié par test). |
| L'écran de présences masque les noms en quittant l'écran, en arrière-plan et à la navigation rapide | Comportement à conserver ; l'auto-verrouillage s'ajoute. |

---

## 4. Architecture cible

### 4.1 Modules
| Module | Statut | Rôle |
|---|---|---|
| `js/vault.js` | **nouveau** | Cycle de vie du coffre : configuration, état (verrouillé/déverrouillé), clé en mémoire, auto-verrouillage, verrouillage multi-onglets, journal. |
| `js/crypto-vault.js` | modifié (primitives) | + dérivation PBKDF2 renforcée, HKDF, enveloppement/désenveloppement de la DEK, encodage de la clé de secours, MAC de sauvegarde. Primitives existantes conservées. |
| `js/identities.js` | modifié (interne) | Choix du fournisseur (clair / chiffré) ; même API publique ; `LockedError` ; événement « verrouillé ». |
| `js/roster.js` | modifié (léger) | Opérations nominatives exigent le déverrouillage ; comportement « verrouillé » (numéros seuls). |
| `js/backup.js` | modifié | Deux modes d'export, format v3, restauration adaptée, correction de F1/F3/F4. |
| `js/views-security.js` | **nouveau** | Assistant d'activation, déverrouillage, écran « Sécurité », sauvegardes, récupération. |
| `js/main.js`, `js/ui.js`, `css/app.css`, `sw.js` | modifiés | Routes, boîtes de dialogue, indicateurs, précache. |
| `store.js`, `grid.js`, `analysis.js`, `views-correction.js`, `views-grid.js`, `db.js` (structure), `events.js`, `xlsx-reader.js` | **inchangés** | INV-2, INV-3. |

`db.js` : **pas de nouveau magasin ni de nouvelle version de base**. Le coffre est stocké dans le magasin `meta` existant ; les identités chiffrées restent dans `identities` (même clé `studentId`).

### 4.2 Hiérarchie de clés
```
Phrase de passe ──PBKDF2-HMAC-SHA-256 (sel 16 o, ≥ 600 000 it.)──► KEK-P (AES-GCM 256, non extractable)
Clé de secours (256 bits aléatoires) ──HKDF-SHA-256 (sel 16 o)──► KEK-R (AES-GCM 256, non extractable)
DEK (256 bits aléatoires, CSPRNG) ◄── enveloppée par KEK-P  ET  par KEK-R   (deux « enveloppes »)
DEK ──► chiffre chaque identité (AES-GCM, IV 96 bits aléatoire, AAD = « diag-maths|id|v2|<studentId> »)
DEK ──HKDF──► clé MAC de sauvegarde (authenticité des sauvegardes chiffrées)
```
Changer de phrase de passe = ré-envelopper la DEK (rapide, **aucun** rechiffrement des identités). Régénérer la clé de secours = nouvelle enveloppe KEK-R. Rotation de la DEK (rechiffrement complet) = fonction optionnelle (§ 9, D9).

### 4.3 Formats de données
**Enregistrement d'identité chiffrée** (magasin `identities`, même `keyPath`) :
```json
{ "studentId": "…", "v": 2, "iv": "<base64 12 o>", "ct": "<base64 AES-GCM>" }
```
Un enregistrement clair LOT 1–3 est `{ "studentId", "name" }` ; le fournisseur distingue les deux par la présence de `v`/`ct`.

**Coffre** (`meta`, clé `vault`) :
```json
{ "key": "vault", "v": 1, "state": "active",
  "kdf": { "name": "PBKDF2-SHA-256", "iterations": 600000 },
  "wrappers": [
    { "type": "passphrase", "salt": "…", "iv": "…", "ct": "…" },
    { "type": "recovery",   "salt": "…", "iv": "…", "ct": "…", "check": "<4 caractères>" } ],
  "createdAt": "…", "updatedAt": "…", "attempts": { "count": 0, "lastAt": null } }
```
Aucune phrase de passe, aucune clé de secours, aucune DEK en clair n'est stockée.

**Sauvegarde v3** : `format`, `schemaVersion: 3`, `mode` (`identites_chiffrees` | `sans_identites`), `exportedAt`, `counts`, `sha256` (intégrité), `data` (tous les magasins **sauf** `meta`, avec `identities` selon le mode), et pour le mode chiffré : `vault` (enveloppes + paramètres KDF) et `mac` (HMAC-SHA-256 de `data`). Les sauvegardes v1 et v2 restent restaurables.

### 4.4 États du coffre
```
NON CONFIGURÉ ──activation (§5.7)──► ACTIF-VERROUILLÉ ⇄ ACTIF-DÉVERROUILLÉ
        ▲                                   │ désactivation (option D8, phrase exigée)
        └───────────────────────────────────┘
```
La migration est atomique : l'état est soit NON CONFIGURÉ (clair), soit ACTIF (chiffré), jamais intermédiaire.

### 4.5 Matrice opérations × état
| Opération | Non configuré | Verrouillé | Déverrouillé |
|---|---|---|---|
| Correction, tableau, synthèse, suivi, grilles, présences (numéros) | ✅ | ✅ | ✅ |
| Liste des élèves (numéros) | ✅ | ✅ (noms remplacés par 🔒) | ✅ (noms) |
| Afficher les noms (présences) | ✅ | ➜ demande de déverrouillage | ✅ |
| Importer Excel/CSV, ajouter, modifier un élève | ✅ | ➜ déverrouillage requis | ✅ |
| Retirer un élève (corbeille) | ✅ | ✅ (aucun nom nécessaire) | ✅ |
| Restaurer un élève de la corbeille | ✅ | ➜ déverrouillage (contrôle des doublons) | ✅ |
| Sauvegarde **sans identités** | ✅ | ✅ | ✅ |
| Sauvegarde **chiffrée avec identités** | — | ➜ déverrouillage requis | ✅ |
| Restaurer une sauvegarde | ✅ | ➜ selon le mode (§ 5.5) | ✅ |
| Changer de phrase / clé de secours / désactiver | — | ➜ phrase (ou clé de secours) requise | ✅ + nouvelle saisie |

---

## 5. Exigences fonctionnelles détaillées
Priorités : **M** = obligatoire · **S** = recommandée · **C** = optionnelle. Chaque exigence a un critère d'acceptation vérifié par un test du `PLAN_TESTS_LOT4.md`.

### 5.1 Chiffrement AES-GCM 256 (SEC-1xx)
| ID | P | Exigence | Acceptation |
|---|---|---|---|
| SEC-101 | M | Le champ nom de chaque élève est chiffré en AES-GCM 256 avant écriture ; aucun nom en clair n'existe dans `identities` quand la protection est active. | Export brut de la base : aucune chaîne de nom, aucun caractère arabe (hors `identities.ct`, binaire). |
| SEC-102 | M | IV de 96 bits tiré par `crypto.getRandomValues` à **chaque** chiffrement ; jamais réutilisé. | Deux chiffrements du même nom donnent des IV et chiffrés différents. |
| SEC-103 | M | AAD = identifiant de l'élève (+ version de format) : un chiffré recopié sur un autre élève est refusé. | Échange de deux enregistrements → déchiffrement refusé. |
| SEC-104 | M | Toute altération (octet modifié) est détectée et refusée sans afficher de donnée partielle. | Altération d'1 octet → erreur « donnée altérée », rien d'affiché. |
| SEC-105 | M | Conservation exacte des noms arabes et français (espaces doubles inclus) après chiffrement/déchiffrement. | 39 noms identiques à l'Excel d'origine. |
| SEC-106 | M | La DEK n'est jamais stockée en clair ; en mémoire, elle est un `CryptoKey` **non extractable**. | Inspection : aucune clé en clair dans la base ; `key.extractable === false`. |
| SEC-107 | S | La DEK brute n'existe en mémoire que le temps de l'enveloppement/désenveloppement. | Revue de code. |

### 5.2 Phrase de passe et dérivation de clé (SEC-2xx)
| ID | P | Exigence | Acceptation |
|---|---|---|---|
| SEC-201 | M | Dérivation **PBKDF2-HMAC-SHA-256**, sel aléatoire de 16 octets, **≥ 600 000 itérations** ; le nombre d'itérations est mesuré à l'activation (cible 0,5 à 1,5 s sur l'appareil), jamais inférieur à 600 000, et enregistré dans le coffre. | Paramètres lus dans `meta.vault`. |
| SEC-202 | M | Politique de phrase de passe : **≥ 12 caractères**, refus des phrases triviales (liste de mots de passe courants embarquée, répétitions, suites) ; double saisie à l'activation ; indicateur de force. | Phrases faibles refusées ; messages clairs en français. |
| SEC-203 | M | La phrase de passe n'est jamais stockée, journalisée, ni placée dans l'URL, le presse-papiers ou un attribut du DOM persistant ; le champ est vidé après usage. | Scan du DOM/stockages après usage. |
| SEC-204 | M | Une phrase erronée est détectée par l'échec d'authentification AES-GCM de l'enveloppe (pas de « vérificateur » séparé). | Mauvaise phrase → refus ; aucune différence observable selon la nature de l'erreur. |
| SEC-205 | S | Après 3 échecs consécutifs : délai croissant (2, 4, 8… 60 s). Compteur dans `meta.vault.attempts` (limitation d'usage, **pas** une barrière contre une attaque hors ligne — le dire dans l'écran d'aide). | Délais observés. |
| SEC-206 | M | Changement de phrase : exige l'ancienne phrase (ou la clé de secours), ré-enveloppe la DEK, ne touche pas aux identités. | Identités identiques avant/après ; ancienne phrase refusée ensuite. |
| SEC-207 | C | Argon2id (plus résistant) via module WebAssembly audité : **non retenu par défaut** (nécessite `wasm-unsafe-eval` dans la CSP). Voir D2. | Décision D2. |

### 5.3 Verrouillage automatique (SEC-3xx)
| ID | P | Exigence | Acceptation |
|---|---|---|---|
| SEC-301 | M | **Verrouillage après 5 minutes d'inactivité** (aucun clic, toucher, frappe, défilement dans l'application). | Test d'horloge simulée : verrouillé à 5 min 00 s, pas avant. |
| SEC-302 | M | L'inactivité est mesurée par horodatage (`Date.now()` **et** `performance.now()`), contrôlée toutes les 5 s et au retour de l'onglet (`visibilitychange`, `focus`, `pageshow`) : un téléphone mis en veille plus de 5 min est verrouillé au réveil. | Simulation de veille : verrouillé au retour. |
| SEC-303 | M | Verrouiller = supprimer la référence à la clé, fermer les boîtes de dialogue contenant des noms, remplacer tout nom affiché par 🔒, annuler l'état « noms affichés », faire échouer proprement les opérations nominatives en cours (`LockedError`) avec message clair. | DOM sans nom après verrouillage ; aucun plantage. |
| SEC-304 | M | Bouton « Verrouiller maintenant » (en-tête et écran Sécurité). | Verrouillage immédiat. |
| SEC-305 | M | Le verrouillage **n'interrompt aucune écriture de correction** et ne perd aucune donnée (INV-6). | Correction en cours pendant le verrouillage : réponses enregistrées. |
| SEC-306 | M | Verrouillage de **tous les onglets** de l'application (BroadcastChannel) ; le déverrouillage reste propre à chaque onglet. | Deux onglets : verrou d'un côté → verrou de l'autre. |
| SEC-307 | S | Verrouillage au `pagehide` (fermeture, mise en arrière-plan définitive). | La clé n'est pas conservée. |
| SEC-308 | S | Voir D5 : abandon de la clé dès qu'on **quitte les écrans nominatifs** (liste de classe, présences), sans attendre 5 min. | Décision D5. |
| SEC-309 | M | Aucune activité automatique (timers, événements programmatiques) ne remet le compteur à zéro. | Test : événements synthétiques ignorés. |

### 5.4 Clé de secours et récupération (SEC-4xx)
| ID | P | Exigence | Acceptation |
|---|---|---|---|
| SEC-401 | M | À l'activation, génération d'une **clé de secours de 256 bits** (CSPRNG), affichée **une seule fois** en 13 groupes de 4 caractères (Base32) + groupe de contrôle ; stockée **uniquement** sous forme d'enveloppe de la DEK. | Clé non retrouvable dans la base. |
| SEC-402 | M | L'activation n'est pas finalisée tant que l'enseignant n'a pas **confirmé** l'avoir conservée (ressaisie de 2 groupes tirés au hasard + case à cocher « je comprends que sans phrase ni clé les noms sont irrécupérables »). | Activation impossible sans confirmation. |
| SEC-403 | M | Présentation imprimable (feuille unique, grande police) et copie texte ; la clé n'est jamais envoyée sur le réseau. | Impression OK ; aucune requête réseau. |
| SEC-404 | M | **Récupération** : saisie de la clé (tolérante aux espaces/tirets/casse, contrôle d'erreur de frappe) → déverrouillage → **obligation de définir une nouvelle phrase** (ré-enveloppe) → proposition de régénérer la clé de secours. | Parcours complet testé ; anciennes phrase refusée. |
| SEC-405 | M | Régénérer la clé de secours exige d'être déverrouillé + saisie de la phrase ; l'ancienne clé cesse de fonctionner. | Ancienne clé refusée. |
| SEC-406 | M | Perte de la phrase **et** de la clé : aucune récupération possible ; message explicite à l'activation et dans l'écran Sécurité. | Texte présent. |
| SEC-407 | S | Rappel périodique (bandeau) tant que la clé de secours n'a pas été confirmée comme sauvegardée. | Bandeau visible. |

### 5.5 Sauvegardes (SEC-5xx)
| ID | P | Exigence | Acceptation |
|---|---|---|---|
| SEC-501 | M | **Sauvegarde chiffrée avec identités** : `data.identities` contient les **chiffrés** (jamais de nom en clair) ; le fichier embarque les enveloppes du coffre (`vault`) et un `mac` ; elle s'ouvre avec la phrase de passe **ou** la clé de secours **du moment de la sauvegarde**. Exige un déverrouillage. | Aucun nom dans le fichier ; restauration sur un autre navigateur avec la phrase. |
| SEC-502 | M | **Sauvegarde sans identités** : le magasin `identities` est exclu ; numéros, présences, grilles, versions, corrections inclus ; utilisable verrouillé. | Aucune chaîne de nom ; restauration possible. |
| SEC-503 | M | Sélecteur explicite du mode à chaque export, avec une phrase d'explication ; nom de fichier distinct (`…-avec-identites-chiffrees…` / `…-sans-identites…`). | Libellés et noms de fichier. |
| SEC-504 | M | **Plus d'export en clair des identités** quand la protection est active (voir D4 pour la dérogation éventuelle). | Option absente. |
| SEC-505 | M | Restauration d'une sauvegarde chiffrée : vérification de `sha256` + `mac` + contrôle d'intégrité référentielle **avant** toute écriture ; saisie de la phrase/clé de la sauvegarde ; aperçu (date, classes, élèves) ; confirmation « RESTAURER » ; instantané de sécurité **sans identités en clair** (correction de F1) ; remplacement atomique. | Fichier altéré refusé ; mauvaise phrase refusée ; état antérieur intact en cas d'échec. |
| SEC-506 | M | Restauration d'une sauvegarde **sans identités** : par défaut **conserver les identités existantes** pour les élèves présents dans la sauvegarde (mêmes `studentId`) ; élèves sans identité affichés par leur numéro (« identité à réassocier ») ; **aucune** perte des identités existantes sans confirmation. | Identités conservées après restauration. |
| SEC-507 | M | Réassociation : import Excel/CSV en mode « par numéro » pour les élèves sans identité (jamais d'écrasement d'une identité existante). | Test dédié. |
| SEC-508 | M | Anciennes sauvegardes v1/v2 (noms en clair) restaurables ; si la protection est active, les noms sont **chiffrés à la restauration** (déverrouillage requis) et un avertissement rappelle que le fichier d'origine contient des noms en clair. | Test de compatibilité. |
| SEC-509 | M | `checkData` : l'absence d'identité n'est plus une anomalie (F3) ; les autres contrôles sont conservés. | Test d'intégrité. |
| SEC-510 | M | Correction de F1 : aucun nom en clair dans `meta.preRestoreSnapshot` (instantané sans identités ou chiffré). | Scan de la base après restauration. |
| SEC-511 | S | Intégrité SHA-256 conservée pour tous les modes ; le texte d'aide précise qu'elle ne protège pas la confidentialité. | Texte présent. |

### 5.6 Import Excel/CSV et ajout d'élèves (SEC-6xx)
| ID | P | Exigence | Acceptation |
|---|---|---|---|
| SEC-601 | M | Importer, ajouter ou modifier un élève exige le coffre **déverrouillé** ; sinon invitation à déverrouiller, sans perte de la saisie déjà faite dans le formulaire. | Verrouillé : dialogue de déverrouillage puis poursuite. |
| SEC-602 | M | Les noms lus dans le fichier ne vivent qu'en mémoire : aucun brouillon persistant ; chiffrés un à un avant écriture ; écriture de l'ensemble en **une seule transaction**. | Coupure en cours d'import : rien d'écrit. |
| SEC-603 | M | L'aperçu d'import n'affiche **que des effectifs** (comme aujourd'hui) ; pas de liste de noms. | Aperçu sans nom. |
| SEC-604 | M | Détection de doublons conservée (numéro, nom normalisé) en comparant avec les noms déchiffrés **en mémoire** ; aucun index de noms ou de condensat stocké. | Doublons détectés ; pas d'index en base. |
| SEC-605 | M | Le champ du fichier (input file) est vidé après import ; les tableaux de noms sont libérés ; le champ de saisie du nom est vidé après ajout. | Revue de code + test DOM. |
| SEC-606 | S | Limites de robustesse : ≤ 5 000 lignes, ≤ 200 caractères par nom, fichiers ≤ 5 Mo ; rejet explicite au-delà. | Tests de limites. |
| SEC-607 | M | Conservation **exacte** des noms (aucune normalisation à l'écriture) : exigence LOT 1 maintenue. | Test T02 en mode protégé. |

### 5.7 Migration sécurisée des données existantes (SEC-7xx)
Déroulement (assistant « Activer la protection ») :
1. **Pré-contrôles** : `checkIntegrity()` sans anomalie ; aucun autre onglet ouvert (verrou `navigator.locks`/BroadcastChannel) ; `crypto.subtle` disponible ; stockage persistant demandé.
2. **Information et consentement** : explication des risques (perte phrase + clé = noms irrécupérables).
3. **Phrase de passe** (double saisie, politique SEC-202) → mesure des itérations → KEK-P.
4. **Génération** DEK + clé de secours → enveloppes → **confirmation de conservation** (SEC-402).
5. **Préparation en mémoire** : chiffrement de **toutes** les identités ; déchiffrement de contrôle de chacune et comparaison avec l'original ; échec = abandon sans écriture.
6. **Sauvegarde de sécurité obligatoire** : export « chiffrée avec identités » construit à partir des chiffrés préparés (le fichier est téléchargé et l'enseignant confirme l'avoir enregistré).
7. **Validation atomique** : **une seule transaction** `readwrite` sur `identities` + `meta` : vérifie que les enregistrements en clair n'ont pas changé depuis l'étape 5, remplace chaque enregistrement par son chiffré, écrit `meta.vault`, supprime `meta.preRestoreSnapshot`. Toute erreur annule la transaction : la base reste intacte en clair.
8. **Contrôle post-migration** : relecture et déchiffrement de toutes les identités, comparaison avec les originaux en mémoire ; en cas d'écart (théorique), **retour arrière** depuis la copie en mémoire dans une transaction et message d'erreur.
9. **Nettoyage** : variables en clair libérées ; conseil de supprimer les anciens fichiers de sauvegarde en clair.
| ID | P | Exigence | Acceptation |
|---|---|---|---|
| SEC-701 | M | Atomicité : état final tout-clair **ou** tout-chiffré, jamais mixte, y compris en cas de fermeture/coupure à n'importe quelle étape. | Tests de panne à chaque étape. |
| SEC-702 | M | Aucune perte : 39/39 noms identiques après migration ; correspondance numéro ↔ identité inchangée. | Test sur la classe 2AC. |
| SEC-703 | M | Les données de correction, grilles, versions, présences sont **strictement identiques** avant/après (comparaison d'empreintes par magasin). | Comparaison automatique. |
| SEC-704 | M | Migration refusée si un autre onglet est ouvert ou si l'intégrité est en défaut. | Tests dédiés. |
| SEC-705 | S | Migration depuis une base LOT 1 (v1) → LOT 4 : chaîne de migration LOT 1 → v2 → coffre testée de bout en bout. | Test G01 étendu. |
| SEC-706 | S | Désactivation de la protection (retour au clair) : voir D8 ; exige la phrase, atomique, avec avertissement. | Si retenue. |
| SEC-707 | C | Assainissement par copie vers une nouvelle base + suppression de l'ancienne (effacement plus probable des clairs) : voir D10 ; **non retenu par défaut** (risque élevé). | Décision D10. |
Limite assumée : IndexedDB peut conserver physiquement d'anciennes valeurs (fichiers internes du navigateur) jusqu'à leur compactage ; le LOT 4 ne peut pas garantir l'effacement (RISQUES R-10).

### 5.8 Interface (SEC-8xx)
| ID | P | Exigence |
|---|---|---|
| SEC-801 | M | Entrée « Sécurité » dans la navigation : état (non configuré / protégé et verrouillé / déverrouillé), délai d'auto-verrouillage (5 min, affiché), boutons Verrouiller, Changer la phrase, Clé de secours (régénérer), Sauvegardes, (Désactiver si D8). |
| SEC-802 | M | Boîte de déverrouillage accessible (focus, clavier, lecteur d'écran), champ avec bouton afficher/masquer, option « Utiliser la clé de secours », messages d'erreur sobres. |
| SEC-803 | M | Indicateur permanent 🔒 / 🔓 dans l'en-tête ; message au verrouillage automatique (« Identités verrouillées après 5 min d'inactivité »). |
| SEC-804 | M | Textes en français, ton sobre ; conservation de l'identité visuelle et des cibles tactiles ≥ 44 px ; aucun débordement sur 375 px. |
| SEC-805 | M | Compatible CSP stricte actuelle (aucun script inline, aucun `eval`). |
| SEC-806 | M | Fonctionnement **hors ligne** complet (aucune requête réseau). |
| SEC-807 | S | Aide intégrée (pages « Pourquoi une phrase de passe ? », « Que faire si j'ai oublié ? »). |

### 5.9 Journal de sécurité local (SEC-9xx) — optionnel
`meta.securityLog` : 100 dernières entrées (activation, verrouillages, échecs de déverrouillage, exports par mode, restaurations) **sans** secret ni nom. Affichage dans l'écran Sécurité. Priorité **S**.

---

## 6. Exigences non fonctionnelles
| ID | Exigence |
|---|---|
| NFR-1 | Performance : déverrouillage ≤ 1,5 s (téléphone moyen) ; déchiffrement des identités d'une classe de 40 élèves ≤ 100 ms ; chiffrement de 1 000 identités à la migration ≤ 5 s. |
| NFR-2 | Compatibilité : Chrome/Edge (bureau, Android) ; Firefox ; Safari iOS ≥ 16 (WebCrypto, `navigator.locks` à vérifier ; repli documenté). Contexte sécurisé (https/localhost) requis. |
| NFR-3 | Aucune dépendance externe nouvelle (WebCrypto natif). |
| NFR-4 | Accessibilité : navigation clavier, libellés ARIA, contraste. |
| NFR-5 | Sobriété : écrans ≤ 3 actions principales ; aucune animation superflue. |
| NFR-6 | Taille : ajout ≤ 60 Ko de JavaScript non minifié. |
| NFR-7 | Journalisation console : jamais de secret, de nom ni de clé. |

---

## 7. Compatibilité et gestion des versions
Application `1.3.0-lot4` · sauvegarde `schemaVersion: 3` · base IndexedDB **inchangée (v2)** · cache du service worker `diag-maths-v4-lot4`. Les sauvegardes v1 et v2 et les bases LOT 1/2/3 restent utilisables sans action. Un utilisateur qui n'active pas la protection retrouve **exactement** le comportement du LOT 3 (INV-4) ; un bandeau l'invite à l'activer (désactivable).

---

## 8. Plan de réalisation (après validation)
| Étape | Contenu | Porte de sortie (obligatoire pour continuer) |
|---|---|---|
| 4.0 | Banc de test : scripts de non-régression paramétrés (mode clair / mode protégé), outils de scan de la base, injection de pannes **côté test** ; vérification des 85 tests sur la base du LOT 3 | 85/85 ; empreintes de référence |
| 4.1 | Primitives (`crypto-vault.js`), tests unitaires cryptographiques (vecteurs, altérations, AAD) | Tous les tests SEC-1xx/2xx unitaires |
| 4.2 | Coffre (`vault.js`) + fournisseur chiffré (`identities.js`) + auto-verrouillage ; **sans** interface de migration | Tests SEC-3xx |
| 4.3 | Interface sécurité, déverrouillage, protection de `roster.js` (import, ajout, modification) | Tests SEC-6xx, INV-1, T20 étendus |
| 4.4 | Sauvegardes (deux modes, v3, restauration, F1/F3/F4) | Tests SEC-5xx |
| 4.5 | Migration sécurisée + clé de secours + récupération | Tests SEC-4xx/7xx, tests de panne |
| 4.6 | Durcissement, régression complète (modes clair **et** protégé), ergonomie 375 px, hors ligne, CSP, rapport, ZIP | Critères du § 10 |
À la fin de **chaque** étape : exécution des tests, rapport, ZIP intermédiaire ; je m'arrête et j'attends votre validation avant l'étape suivante si un test critique échoue.

---

## 9. Décisions à prendre (avec recommandation)
| ID | Question | Recommandation |
|---|---|---|
| D1 | Longueur minimale de la phrase de passe | **12 caractères** (ou 5 mots) ; plus court (8) accélérerait une attaque hors ligne. |
| D2 | PBKDF2 (natif) ou Argon2id (WebAssembly) | **PBKDF2 600 000+** ; Argon2id exigerait d'assouplir la CSP et une bibliothèque tierce à auditer. |
| D3 | Sauvegarde chiffrée : mêmes secrets que le coffre, ou mot de passe de sauvegarde distinct | **Mêmes secrets** (phrase ou clé de secours) : plus simple, un seul secret à retenir. Un mot de passe distinct est possible mais double les risques d'oubli. |
| D4 | Autoriser un export **en clair** des identités quand la protection est active | **Non.** Seule dérogation possible : export CSV nominal ponctuel après saisie de la phrase, avec avertissement (à votre choix). |
| D5 | Abandonner la clé dès la sortie des écrans nominatifs, en plus des 5 min | **Oui** (réduit la durée d'exposition ; sans effet sur la correction). |
| D6 | Verrouiller aussi quand l'application passe en arrière-plan | **Oui au-delà de 60 s** (réglable plus tard) ; 5 min d'inactivité reste la règle générale. |
| D7 | Protection **facultative** (bandeau d'invitation) ou **obligatoire** au premier lancement | **Facultative** au départ (zéro surprise pour la base existante), avec rappel. |
| D8 | Permettre de **désactiver** la protection (retour au clair) | **Oui**, phrase exigée + avertissement ; utile pour tests et pour un changement d'appareil. |
| D9 | Fonction de **rotation de la DEK** (rechiffrement complet) | **Non dans ce lot** ; l'architecture la permet (lot ultérieur). |
| D10 | Assainissement par copie de base | **Non** (risque élevé pour un gain incertain) ; recommander l'effacement des anciens fichiers. |
| D11 | Livraison de la clé de secours | **Impression + copie texte** ; pas de fichier téléchargé automatiquement. |
| D12 | Journal de sécurité local (§ 5.9) | **Oui**, limité à 100 entrées, sans secret. |

---

## 10. Critères d'acceptation globaux (définition de « terminé »)
1. Toutes les exigences **M** implémentées ; exigences **S** réalisées ou écartées par décision écrite.
2. **Tous** les tests du `PLAN_TESTS_LOT4.md` exécutés et réussis ; aucun test ignoré ; défauts restants listés.
3. Les 85 tests existants : réussis **sans modification** en mode protection désactivée ; réussis en mode protégé avec un simple déverrouillage préalable (sans changer leurs assertions).
4. INV-1 à INV-7 vérifiés ; `store.js`, `grid.js`, `analysis.js`, `views-correction.js`, `views-grid.js` octet pour octet identiques (ou écarts justifiés et validés).
5. Aucun nom en clair retrouvé dans : IndexedDB (tous magasins, `meta` compris), caches du service worker, stockages web, fichiers de sauvegarde (modes chiffré et sans identités), CSV de correction.
6. Migration testée sur la classe 2AC réelle (39 noms arabes) et sur une base issue du LOT 1.
7. Livrables : code complet, ZIP, guide d'utilisation sécurité (dont procédure de récupération), rapport technique, rapport de tests, rapport de sécurité actualisé, liste des fonctionnalités et limitations.

## 11. Glossaire
**DEK** : clé qui chiffre les noms. **KEK** : clé qui protège la DEK (dérivée de la phrase ou de la clé de secours). **AAD** : donnée authentifiée liée au chiffré (ici l'identifiant de l'élève). **IV** : valeur aléatoire unique par chiffrement. **PBKDF2** : fonction qui ralentit les essais de phrases de passe. **HKDF** : dérivation de clés à partir d'un secret déjà aléatoire.

## 12. Paramètres cryptographiques (récapitulatif)
| Élément | Valeur |
|---|---|
| Chiffrement | AES-GCM, clé 256 bits, tag 128 bits, IV 96 bits aléatoire |
| Dérivation phrase | PBKDF2-HMAC-SHA-256, sel 128 bits, ≥ 600 000 itérations (mesuré, enregistré) |
| Clé de secours | 256 bits CSPRNG, Base32, 13 groupes de 4 + contrôle ; enveloppe via HKDF-SHA-256 (sel 128 bits) |
| DEK | 256 bits CSPRNG ; `CryptoKey` non extractable en usage |
| AAD identité | `diag-maths|id|v2|<studentId>` |
| MAC de sauvegarde | HMAC-SHA-256, clé = HKDF(DEK, « backup-mac v1 ») |
| Intégrité de sauvegarde | SHA-256 (inchangé) |
| Inactivité | 300 000 ms, contrôle toutes les 5 s |
