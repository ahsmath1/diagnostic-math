"""Génère data/grille-pilote-2ac.json (modèle importable). La grille n'est PAS dans le code de l'application.
Source : 2AC-eva.pdf (énoncés) + plages de codes/domaines validées par l'enseignant (F1-F6, P1-P19, C1-C21, EQ1-EQ11, S1-S7).
Les intitulés des erreurs n'ont pas été fournis : ils sont marqués « à renseigner » (placeholder) et qualifiés « À confirmer »."""
import json
comps = {
 'frac': 'Fractions', 'pui': 'Puissances', 'prod': 'Produits de puissances', 'rac': 'Racine carrée', 'eq': 'Équation',
 'deg': 'Degré du polynôme', 'red': 'Réduction', 'add': 'Addition', 'mul': 'Multiplication', 'dev': 'Développement',
 'trad': "Traduction d'une situation", 'inc': "Calcul d'une inconnue", 'sys': 'Traduction en système'}
# (exercice, [(ref, label, énoncé, points, comp, préfixe, a, b, sous-questions, toVerify, note)])
Q = lambda ref, label, st, pts, comp, pre, a, b, subs=None, tv=False, note='': dict(ref=ref, label=label, statement=st, points=pts, comp=comp, pre=pre, a=a, b=b, subs=subs or [], tv=tv, note=note)
exos = [
 ('Exercice 1 — Fractions', 2, "", [Q('q1', 'Q1', "Cocher la bonne réponse dans les deux cas suivants. Amina a préparé une tarte et en a offert 1/3 à sa voisine Karima. Karima a mangé 2/5 de la part qu'elle a reçue. La fraction de la tarte mangée par Karima est égale à : ☐ 1/3 + 2/5   ☐ −1/3 + 2/5   ☐ 1/3 × 2/5   ☐ 1/3 × 5/2", 2, 'frac', 'F', 1, 6, tv=True, note="L'énoncé annonce « deux cas » mais un seul est visible dans le scan : à vérifier.")]),
 ('Exercice 2 — Puissances, racine carrée, équation', 9, "", [
   Q('q2a', 'A', "Calculer les puissances suivantes :", 5, 'pui', 'P', 1, 7, [('a', "3⁴"), ('b', "(−4)³"), ('c', "(−1,2)²"), ('d', "(1/2)⁴"), ('e', "(−3/4)³")]),
   Q('q2b', 'B', "Écrire sous forme d'une puissance les produits suivants :", 2, 'prod', 'P', 8, 12, [('a', "[Expression partiellement masquée dans le scan — à saisir manuellement]"), ('b', "3 × 3 × 27")]),
   Q('q2c', 'C', "Calculer la racine carrée : √169", 1, 'rac', 'P', 13, 15),
   Q('q2d', 'D', "Résoudre l'équation suivante : x² = 36", 1, 'eq', 'P', 16, 19)]),
 ('Exercice 3 — Polynômes', 5, "", [
   Q('q3a', 'A', "Déterminer le degré du polynôme suivant : 13x² − 8y + 5", 0.5, 'deg', 'C', 1, 3),
   Q('q3b', 'B', "Réduire le polynôme suivant : 12x + 6y − 4x − 11y + 3", 1, 'red', 'C', 4, 8),
   Q('q3c', 'C', "Effectuer l'addition suivante : (5y² + 2x) + (4y² − 7x)", 1, 'add', 'C', 9, 12),
   Q('q3d', 'D', "Effectuer la multiplication suivante : (3/5)x × (−4x)", 1, 'mul', 'C', 13, 16),
   Q('q3e', 'E', "Effectuer la multiplication suivante : (3x + 2)(2x + 1)", 1.5, 'dev', 'C', 17, 21)]),
 ('Exercice 4 — Mise en équation', 2, "Nadia a des pièces de 2 DH et des pièces de 5 DH. La somme du double du nombre de pièces de 2 DH et du triple de celui des pièces de 5 DH est égale à 26. Soit x le nombre de pièces de 2 DH et y le nombre de pièces de 5 DH.", [
   Q('q4a', 'A', "Traduire cette situation par une équation du premier degré à deux inconnues.", 1, 'trad', 'EQ', 1, 6),
   Q('q4b', 'B', "Calculer la valeur de y pour x = 3 dans l'équation : 3x + 4y = 8", 1, 'inc', 'EQ', 7, 11)]),
 ('Exercice 5 — Système', 2, "Dans une librairie, Youssef achète 3 cahiers et 2 stylos pour un total de 34 DH. Son amie Yasmine achète 5 cahiers et 1 stylo du même type pour 52 DH. Soit x le prix d'un cahier et y le prix d'un stylo.", [
   Q('q5a', 'A', "Traduire cette situation par un système de deux équations du 1er degré à deux inconnues.", 2, 'sys', 'S', 1, 7)]),
]
t = dict(format='diagnostic-maths-grid', schemaVersion=1, title='Contrôle pilote 2AC',
         competences=[dict(ref=k, code='', name=v, description='') for k, v in comps.items()], exercises=[], errors=[])
for title, pts, st, qs in exos:
    ex = dict(ref=title, title=title, points=pts, statement=st, questions=[])
    for q in qs:
        subs = []
        for i, (l, s) in enumerate(q['subs']):
            masked = 'masquée' in s
            subs.append(dict(ref=f"{q['ref']}{l}", label=l, statement=s, toVerify=masked, verifyNote='Expression partiellement masquée dans le scan : ne pas deviner, la saisir à la main.' if masked else ''))
        ex['questions'].append(dict(ref=q['ref'], label=q['label'], statement=q['statement'], points=q['points'], competenceRefs=[q['comp']], toVerify=q['tv'], verifyNote=q['note'], subQuestions=subs))
        for n in range(q['a'], q['b'] + 1):
            code = f"{q['pre']}{n}"
            t['errors'].append(dict(code=code, title=f"{code} — à renseigner", description='', questionRef=q['ref'], competenceRef=q['comp'], domain=comps[q['comp']], qualification='a_confirmer', origin='anticipee', placeholder=True))
    t['exercises'].append(ex)
json.dump(t, open('data/grille-pilote-2ac.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print(len(t['exercises']), sum(len(e['questions']) for e in t['exercises']), len(t['competences']), len(t['errors']))
