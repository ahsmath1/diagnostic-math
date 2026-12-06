# Protection des identités : étude et préparation

## 1. Ce qui est en place (LOT 2)
- Les noms sont dans un magasin séparé (`identities`), lu **uniquement** par `identities.js`, importé seulement par `roster.js` (gestion de classe) et par l'écran de présences sur demande. Les modules de correction (`store.js`, `grid.js`) n'importent ni l'un ni l'autre (test statique S11).
- `identities.js` expose une interface asynchrone avec un **fournisseur remplaçable** (`setProvider`) et un état « verrouillé » (`LockedError`). Aujourd'hui le fournisseur est « clair » ; un fournisseur chiffré se branche sans toucher au reste.
- `crypto-vault.js` contient des primitives **testées mais non branchées** : AES-GCM 256, dérivation PBKDF2-SHA-256, liaison du chiffré à l'élève (AAD). Test C01 : aller-retour exact, mauvais code / mauvais élève / donnée altérée refusés.
- SHA-256 sert uniquement à l'**intégrité** des sauvegardes. Ce n'est pas un chiffrement et ne protège pas la confidentialité.

## 2. Menace visée
Appareil prêté, perdu ou consulté par quelqu'un qui ouvre l'application ou les outils du navigateur ; fichier de sauvegarde égaré. **Non visé** : logiciel malveillant sur l'appareil, ou personne observant l'écran pendant que les noms sont affichés.

## 3. Conception proposée
- **Quoi chiffrer** : le champ nom (le lien numéro ↔ identité est la donnée sensible). Les numéros, grilles et corrections restent en clair : sans les noms ils n'identifient personne.
- **Clés** : une clé de données aléatoire (DEK, AES-GCM 256) chiffre chaque nom (IV unique, AAD = identifiant de l'élève). La DEK est elle-même chiffrée par une clé dérivée du code local (PBKDF2-SHA-256, ≥ 310 000 itérations, sel aléatoire). Changer de code ne demande pas de tout rechiffrer. Stockage : `meta.vault = {sel, itérations, DEK chiffrée, vérificateur}`.
- **Session** : la clé reste en mémoire (CryptoKey non extractible), verrouillage après inactivité et quand l'application passe en arrière-plan. Verrouillé : les écrans de gestion affichent un cadenas et demandent le code ; correction et présences par numéros restent utilisables.
- **Force du code** : un code à 4–6 chiffres ne résiste pas à une attaque hors ligne sur la base copiée (1 million de combinaisons seulement). Recommandation : phrase de passe d'au moins 8 caractères variés ou quelques mots. WebCrypto n'offre pas Argon2 (plus résistant) ; à réévaluer si une bibliothèque auditée est acceptée.
- **Authentification locale** : le déverrouillage biométrique (WebAuthn) est possible mais le support de l'extension nécessaire (PRF) varie selon les appareils : à étudier plus tard comme option, jamais comme seul moyen.
- **Perte du code** : sans code ni clé de secours, les noms sont irrécupérables (propre au chiffrement). Prévoir une clé de secours à imprimer.

## 4. Points bloquants à traiter avant d'activer
1. **Sauvegardes** : le JSON exporté contient aujourd'hui les noms en clair. Il faudra proposer (a) sauvegarde chiffrée par phrase de passe, ou (b) sauvegarde sans identités. Sans cela, le chiffrement local serait contourné par l'export.
2. **Import Excel / ajout d'élève** : nécessitent le déverrouillage.
3. **Migration** : sauvegarde automatique préalable, chiffrement de tous les noms dans une seule transaction, relecture complète pour vérifier, puis bascule du fournisseur.
4. **Limites résiduelles** : noms visibles à l'écran quand on les affiche ; captures d'écran ; mémoire du navigateur pendant la session.

## 5. Décisions à prendre
- Code court (confort) ou phrase de passe (sécurité) ?
- Sauvegardes : chiffrées, sans identités, ou les deux ?
- Verrouillage automatique : délai souhaité.
