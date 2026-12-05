# Guide d'utilisation (LOT 1)

1. **Classes** : créez une classe (ex. `2AC`). Renommer / archiver sont disponibles ; une classe archivée se restaure.
2. **Importer les élèves** : dans la classe, « Importer Excel / CSV ». L'aperçu indique le nombre d'élèves détectés et les doublons ignorés (même numéro ou même nom). Les numéros et les noms sont conservés exactement.
3. **Ajouter / modifier / retirer un élève** : « Retirer » place l'élève dans la corbeille (restaurable) ; rien n'est détruit.
4. **Créer un contrôle** : saisissez son intitulé. (La structure détaillée — exercices, questions, compétences — arrive au LOT 2.)
5. **Présences** : dans le contrôle, touchez un numéro pour basculer présent ↔ absent. Tous sont présents par défaut. « Afficher les noms (présences) » révèle temporairement les noms pour vous aider ; ils sont masqués dès que vous ouvrez la liste de correction.
6. **Liste de correction** : seuls les présents apparaissent, identifiés par leur numéro, avec leur statut (non évalué / en cours / terminé).
7. **Sauvegarde** : « Exporter » crée un fichier JSON avec empreinte SHA-256. « Restaurer » vérifie l'intégrité, demande de taper RESTAURER, conserve un instantané de l'état précédent, puis remplace les données.

Toute modification est enregistrée immédiatement (indicateur « Enregistré ✓ »).
