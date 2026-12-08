"""Génère les trois documents d'audit à partir de donnees/audit_donnees.json (lecture seule du fichier de la grille)."""
import json, collections
d=json.load(open('donnees/audit_donnees.json',encoding='utf-8')); E=d['errors']; V=d['V']; sha=d['sha']
T=json.load(open('/home/claude/diagnostic-maths/data/grille-pilote-2ac.json',encoding='utf-8'))
Q={}
for ei,ex in enumerate(T['exercises'],1):
    for qi,q in enumerate(ex['questions'],1): Q[f'{ei}.{qi}']=(f'{ei}.{qi}',q,ex)
by=collections.OrderedDict()
for e in E: by.setdefault(e['qref'],[]).append(e)
rng=lambda L: f"{L[0]['code']} – {L[-1]['code']}" if len(L)>1 else L[0]['code']
L=["# Liste des 64 erreurs à renseigner — grille pilote 2AC","",
"Source : `data/grille-pilote-2ac.json` (SHA-256 `"+sha[:16]+"…`), lue sans modification. Les 64 erreurs portent l'intitulé « *Code* — à renseigner », une description, une interprétation et une remédiation **vides**, la qualification « À confirmer » et aucune sous-question visée.","",
"Pour les renseigner : classeur `grille-pilote-2ac_a_completer.xlsx` (feuille « Erreurs ») ou fichier `donnees/liste_64_erreurs_a_renseigner.csv`.","",
"| Exercice | Question | Plage de codes | Nb | Compétence rattachée | Sous-questions de la question |","|---|---|---|---|---|---|"]
for qr,es in by.items():
    ref,q,ex=Q[qr]; L.append(f"| {ex['title'].split(' — ')[0]} | {ref} ({q['label']}) | {rng(es)} | {len(es)} | {es[0]['comp']} | {', '.join(s['label'] for s in q['subQuestions']) or '—'} |")
L+=["| **Total** | 13 questions | | **64** | 13 compétences | 7 |","","## Détail, question par question",""]
for qr,es in by.items():
    ref,q,ex=Q[qr]
    L+=[f"### {ref} — {ex['title']} — question « {q['label']} » ({q['points']} pt) — compétence : {es[0]['comp']}","",f"> {q['statement']}"+(" "+" ; ".join(f"{s['label']}) {s['statement']}" for s in q['subQuestions']) if q['subQuestions'] else ''),"",
        "| Code | Intitulé précis | Description | Remédiation | Qualification |","|---|---|---|---|---|"]
    for e in es: L.append(f"| {e['code']} | *à renseigner* | *à renseigner* | *à renseigner* | À confirmer |")
    L.append("")
open('LISTE_64_ERREURS_A_RENSEIGNER.md','w',encoding='utf-8').write('\n'.join(L))
L=["# Éléments du contrôle 2AC à vérifier par l'enseignant","",
"Constats établis par comparaison du fichier `grille-pilote-2ac.json` et du scan `2AC-eva.pdf` (3 pages : 2/4, 3/4 et la dernière). **Aucun contenu manquant n'a été inventé** : chaque point est une question posée. Les mêmes lignes figurent dans la feuille « À vérifier » du classeur, avec une colonne pour vos réponses.","",
"Priorité : **Haute** = bloque une structure ou le chargement des libellés ; **Moyenne** = à confirmer avant usage en classe ; **Basse** = confort.","",
"| ID | Priorité | Origine | Où | Constat | Question à l'enseignant |","|---|---|---|---|---|---|"]
for v in V: L.append("| "+" | ".join(x.replace('|','/') for x in v)+" |")
L+=["","## Ce qui a été vérifié et ne pose pas de problème","",
"- **Barème** : 2 + 9 + 5 + 2 + 2 = **20 points** ; pour chaque exercice, la somme des points des questions égale le total annoncé (Ex.1 : 2 ; Ex.2 : 5+2+1+1 = 9 ; Ex.3 : 0,5+1+1+1+1,5 = 5 ; Ex.4 : 1+1 = 2 ; Ex.5 : 2).",
"- **Structure** : 5 exercices, 13 questions, 7 sous-questions (2.1 : a–e ; 2.2 : a–b), 13 compétences, 64 erreurs ; aucune référence cassée.",
"- **Codes** : 64 codes distincts, plages conformes à votre grille (F1–F6, P1–P19, C1–C21, EQ1–EQ11, S1–S7).",
"- **Énoncés lisibles sur le scan** (sous réserve de V03–V07) : 2.3 « √169 », 2.4 « x² = 36 », 3.1 à 3.5, 4.1, 4.2, 5.1 et les énoncés communs des exercices 4 et 5 (le système 3x + 2y = 34, 5x + y = 52 admet une solution entière).",
"- **Page 1 d'origine** (identification seulement, d'après vos indications) : non fournie, non nécessaire.","",
"## Ce que le fichier ne peut pas contenir aujourd'hui","",
"- Réponse attendue / corrigé par question (V15).",
"- Restriction d'une erreur à une sous-question (possible dans le modèle, non renseignée : V12).",
"- Barème détaillé par erreur (hors périmètre du modèle actuel)."]
open('ELEMENTS_A_VERIFIER_CONTROLE_2AC.md','w',encoding='utf-8').write('\n'.join(L))
A=["# Rapport d'audit — grille pilote 2AC (étape 1)","",
"**Statut** : audit en lecture seule. Le code de l'application, le fichier `grille-pilote-2ac.json` et les données du LOT 3 n'ont **pas** été modifiés (empreintes dans `INTEGRITE_LOT3.txt`).","",
"## 1. Objet et méthode",
"Contrôle automatique du fichier (`outils/audit_grille_pilote.py`, rejouable) puis comparaison avec le scan `2AC-eva.pdf`. Règle appliquée : **ne jamais inventer** un contenu manquant ; tout doute devient une question à l'enseignant.","",
"## 2. Fichier audité","",
"| Élément | Valeur |","|---|---|","| Fichier | `data/grille-pilote-2ac.json` (23 753 octets) |",f"| SHA-256 | `{sha}` |","| Format | `diagnostic-maths-grid`, schéma 1 (modèle importable) |","| Contenu | 5 exercices · 13 questions · 7 sous-questions · 13 compétences · 64 erreurs · 20 points |","",
"## 3. Résultats des contrôles automatiques","",
"| Contrôle | Résultat |","|---|---|",
"| Références (questions, sous-questions, compétences) toutes résolues | ✅ |",
"| Codes d'erreurs uniques | ✅ 64 / 64 |",
"| Plages de codes conformes à la grille validée | ✅ F1–F6, P1–P19, C1–C21, EQ1–EQ11, S1–S7 |",
"| Totaux de points par exercice = somme des questions | ✅ (20 points au total) |",
"| Chaque compétence est utilisée par au moins une question | ✅ 13 / 13 (une question par compétence) |",
"| Erreurs dont l'intitulé est « à renseigner » (drapeau `placeholder`) | ⚠️ **64 / 64** |",
"| Erreurs avec description / interprétation / remédiation | ⚠️ **0 / 64** pour chacun des trois champs |",
"| Qualification | ⚠️ 64 / 64 « À confirmer » (valeur par défaut, jamais choisie par l'enseignant) |",
"| Origine | 64 / 64 « anticipée » |",
"| Erreurs restreintes à une sous-question | 0 / 64 |",
"| Éléments déjà signalés « à vérifier » dans le fichier | 2 (question 1.1 ; sous-question 2.2 a) |","",
"## 4. Les 64 erreurs à renseigner","",
"Répartition par question (liste complète et gabarit : `LISTE_64_ERREURS_A_RENSEIGNER.md`, `grille-pilote-2ac_a_completer.xlsx`) :","",
"| Question | Codes | Nb | Compétence |","|---|---|---|---|"]
for qr,es in by.items():
    ref,q,ex=Q[qr]; A.append(f"| {ref} ({q['label']}) | {rng(es)} | {len(es)} | {es[0]['comp']} |")
A+=["","## 5. Structure de saisie préparée (par erreur)","",
"Le classeur reprend les champs du modèle de l'application, plus des colonnes d'aide à la rédaction :","",
"| Champ demandé | Colonne du classeur | Champ du modèle (LOT 2) | Pré-rempli ? | Règle |","|---|---|---|---|---|",
"| Code | A | `code` | oui (à contrôler) | repère modifiable, jamais réutilisé |",
"| Question concernée | B, C, D | `questionRef` | oui (à confirmer, V11) | une question par erreur |",
"| (sous-question visée) | E | `subQuestionRef` | non | facultatif ; liste a–e (2.1) ou a–b (2.2) |",
"| Compétence concernée | F | `competenceRef` | oui (à confirmer, V10) | nom parmi les 13 (ou nouveau nom) |",
"| (domaine) | G | `domain` | oui (= compétence, V13) | texte libre |",
"| **Intitulé précis** | H | `title` | **non** | phrase courte nommant l'erreur observable |",
"| **Description de l'erreur** | I | `description` | **non** | ce que l'élève fait ou écrit |",
"| **Remédiation pédagogique** | J | `remediation` | **non** | action proposée |",
"| (interprétation) | K | `interpretation` | non | facultatif |",
"| **Qualification** | L | `qualification` | « À confirmer » | liste : Erreur ponctuelle / Difficulté de maîtrise / À confirmer |",
"| (suivi de rédaction) | M, N | — (hors modèle) | « À renseigner » | À renseigner / Renseignée / À faire valider / Validée |","",
"Compatibilité : les colonnes A, C, F, G, H, I, J, K, L correspondent aux colonnes de l'import CSV du LOT 2 (`code ; intitulé ; description ; question ; compétence ; domaine ; interpretation ; remediation ; qualification`) ; la colonne E (sous-question) n'existe pas dans cet import mais existe dans le modèle JSON.","",
"## 6. Éléments incertains","",
"15 points identifiés (`ELEMENTS_A_VERIFIER_CONTROLE_2AC.md`) : **2** déjà signalés dans le fichier (V01, V02), **5** non signalés mais incertains sur le scan (V03–V07), **8** conventions ou choix à confirmer (V08–V15). Les plus structurants : **V01** (un second cas absent peut imposer deux sous-questions en 1.1), **V10** (granularité des compétences), **V11** (rattachement erreur → question), **V14** (qualification).","",
"## 7. Comment charger vos libellés ensuite (aucune action tant que vous n'avez pas validé)","",
"| Voie | Principe | Effet sur le LOT 3 | Avis |","|---|---|---|---|",
"| **A. Régénérer le modèle** | un petit script **hors application** (comme `tools/make_pilot.py`) lit votre classeur, produit un nouveau `grille-pilote-2ac.json`, importé via « Importer un modèle de grille » | crée un **nouveau** contrôle (version 1) ; aucun code de l'application modifié | **recommandée**, à faire **avant** toute correction réelle sur ce contrôle |",
"| B. Saisie dans l'application | modifier les 64 erreurs une à une (écran Banque d'erreurs) | si des corrections existent déjà : une version suivante est créée (comportement validé) | possible, long |",
"| C. Mise à jour par import CSV | l'import actuel **ajoute** des erreurs, il ne met pas à jour par code : il créerait des doublons | — | **déconseillée** ; nécessiterait une évolution (LOT 3.1) |","",
"Dans tous les cas, le contrôle pilote déjà corrigé (s'il existe) n'est pas touché : ses corrections restent liées à leur version.","",
"## 8. Ce dont j'ai besoin de votre part","",
"1. Réponses aux points de la feuille « À vérifier » (au minimum V01, V02, V10, V11, V14).",
"2. Pour les 64 erreurs : intitulé, description, remédiation, qualification (par lots possibles : une question à la fois).",
"3. Votre choix de voie de chargement (§ 7).","",
"## 9. Garantie de non-modification","",
"`INTEGRITE_LOT3.txt` liste l'empreinte SHA-256 de chaque fichier de l'application (`js/`, `css/`, `data/`, `icons/`, `index.html`, `sw.js`, `manifest.webmanifest`) et indique le résultat de la vérification faite à la fin de cette phase."]
open('RAPPORT_AUDIT_GRILLE_PILOTE_2AC.md','w',encoding='utf-8').write('\n'.join(A))
print('ok', len(A))
