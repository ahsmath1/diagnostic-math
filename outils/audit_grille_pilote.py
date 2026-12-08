"""Audit en LECTURE SEULE de data/grille-pilote-2ac.json : produit le classeur à compléter, le CSV et les données d'audit.
N'écrit rien dans le code de l'application. Ne crée aucun contenu pédagogique : les champs à renseigner restent vides."""
import json, csv, hashlib
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
from openpyxl.worksheet.datavalidation import DataValidation
SRC = '/home/claude/diagnostic-maths/data/grille-pilote-2ac.json'
raw = open(SRC, 'rb').read(); T = json.loads(raw.decode('utf-8'))
sha = hashlib.sha256(raw).hexdigest()
comp = {c['ref']: c for c in T['competences']}
Q = {}; order = []
for ei, ex in enumerate(T['exercises'], 1):
    for qi, q in enumerate(ex['questions'], 1):
        Q[q['ref']] = dict(ref=f'{ei}.{qi}', label=q['label'], q=q, ex=ex, ei=ei); order.append(q['ref'])
subs_text = lambda q: ' ; '.join(f"{s['label']}) {s['statement']}" for s in q['subQuestions'])
def enonce(qr):
    d = Q[qr]; q = d['q']; parts = []
    if d['ex']['statement']: parts.append(d['ex']['statement'])
    parts.append(q['statement'])
    if q['subQuestions']: parts.append(subs_text(q))
    return ' '.join(parts)
errors = []
for e in T['errors']:
    d = Q[e['questionRef']]
    errors.append(dict(code=e['code'], ex=d['ex']['title'], qref=d['ref'], qlabel=d['label'], qtxt=enonce(e['questionRef']), subs=[s['label'] for s in d['q']['subQuestions']],
                       comp=comp[e['competenceRef']]['name'], domain=e['domain'], qual=e['qualification'], title=e['title'], placeholder=e['placeholder']))
assert len(errors) == 64 and all(x['placeholder'] for x in errors) and len({x['code'] for x in errors}) == 64
QUAL = {'a_confirmer': 'À confirmer', 'ponctuelle': 'Erreur ponctuelle', 'difficulte_maitrise': 'Difficulté de maîtrise'}
V = [
 ('V01', 'Haute', 'Déjà signalé dans le fichier', '1.1 Q1 (Exercice 1)', "L'énoncé annonce « deux cas suivants » ; un seul cas (tarte, Amina, Karima, 1/3 et 2/5) figure sur le scan.", "Quel est le second cas ? Q1 comporte-t-elle deux sous-questions (a et b) ? Quelles sont les options de réponse du second cas ?"),
 ('V02', 'Haute', 'Déjà signalé dans le fichier', '2.2 B, sous-question a (Exercice 2)', "Première expression de la question B partiellement masquée dans le scan ; le fichier contient un texte de substitution, pas l'expression.", "Quelle est l'expression exacte à écrire sous forme d'une puissance ?"),
 ('V03', 'Moyenne', 'Non signalé dans le fichier', '1.1 Q1 (Exercice 1)', "Sur le scan, la ligne « Amina a préparé une tarte … reçue. » est barrée par un trait/une zone du QR code : la transcription a été faite sur une ligne dégradée. Les quatre options (1/3 + 2/5 ; −1/3 + 2/5 ; 1/3 × 2/5 ; 1/3 × 5/2) sont lisibles.", "Confirmer l'énoncé et les quatre options sur l'original. Quelle est la bonne réponse attendue ?"),
 ('V04', 'Moyenne', 'Non signalé dans le fichier', '2.1 A, sous-questions a à e (Exercice 2)', "Le scan montre une déchirure / un pli à droite des lignes de réponse a) à e). Transcription : 3⁴ ; (−4)³ ; (−1,2)² ; (1/2)⁴ ; (−3/4)³.", "Confirmer chaque expression sur l'original (notamment la virgule décimale de (−1,2)² et les signes)."),
 ('V05', 'Basse', 'Non signalé dans le fichier', '2.2 B, sous-question b (Exercice 2)', "« 3 × 3 × 27 » est lisible mais la ligne de réponse est bruitée sur le scan.", "Confirmer l'expression."),
 ('V06', 'Moyenne', 'Non signalé dans le fichier', '5.1 A (Exercice 5) et 4.1 A (Exercice 4)', "La consigne de 5.1 est coupée par le QR code (« … à d » puis « inconnues. ») : « à deux inconnues » est une reconstitution par déduction. La fin de la consigne de 4.1 est aussi au bord du QR code.", "Confirmer la formulation exacte des deux consignes."),
 ('V07', 'Moyenne', 'Non signalé dans le fichier', '4.2 B (Exercice 4)', "L'équation de 4.2 (3x + 4y = 8) n'est pas celle de la situation de 4.1 (« double de x + triple de y = 26 »). Avec x = 3, la valeur de y n'est pas entière.", "Confirmer que 3x + 4y = 8 et x = 3 sont bien les données voulues (et non une erreur de recopie)."),
 ('V08', 'Moyenne', 'Convention posée par moi', 'Toutes les questions', "Le scan ne porte aucune lettre de question (seules les sous-questions a) à e) existent). Libellés utilisés dans le fichier : Q1 (Ex.1) ; A–D (Ex.2) ; A–E (Ex.3) ; A–B (Ex.4) ; A (Ex.5). Seul « B » de l'Ex.2 provient de vos échanges.", "Quelle numérotation utiliser (A, B, C… / a, b, c… / Q1, Q2… / numéro de question) ?"),
 ('V09', 'Basse', 'Convention posée par moi', 'Titres des 5 exercices', "Le scan indique « Exercice N (x points) » seulement. Titres descriptifs ajoutés : Fractions ; Puissances, racine carrée, équation ; Polynômes ; Mise en équation ; Système.", "Conserver, modifier ou supprimer ces titres."),
 ('V10', 'Haute', 'Convention posée par moi', '13 compétences', "Les noms des 13 compétences reprennent les intitulés de domaine de votre grille (Fractions, Puissances, Produits de puissances, Racine carrée, Équation, Degré du polynôme, Réduction, Addition, Multiplication, Développement, Traduction d'une situation, Calcul d'une inconnue, Traduction en système). Une compétence = une question.", "Intitulés définitifs des compétences ? Une compétence doit-elle couvrir plusieurs questions (ex. « Calcul algébrique » pour Réduction + Addition + Multiplication + Développement) ?"),
 ('V11', 'Haute', 'Rattachement posé par moi', '64 erreurs → questions', "Chaque erreur est rattachée à la question correspondant à sa plage de codes : F1–F6 → 1.1 ; P1–P7 → 2.1 ; P8–P12 → 2.2 ; P13–P15 → 2.3 ; P16–P19 → 2.4 ; C1–C3 → 3.1 ; C4–C8 → 3.2 ; C9–C12 → 3.3 ; C13–C16 → 3.4 ; C17–C21 → 3.5 ; EQ1–EQ6 → 4.1 ; EQ7–EQ11 → 4.2 ; S1–S7 → 5.1.", "Confirmer chaque rattachement."),
 ('V12', 'Moyenne', 'Choix à faire', 'Erreurs de 2.1 (P1–P7) et 2.2 (P8–P12)', "Aucune des 64 erreurs n'est limitée à une sous-question : celles de 2.1 sont proposées pour a, b, c, d et e ; celles de 2.2 pour a et b.", "Pour chaque erreur de 2.1 et 2.2 : s'applique-t-elle à toutes les sous-questions ou à certaines seulement ?"),
 ('V13', 'Moyenne', 'Choix à faire', 'Champ « domaine » des 64 erreurs', "Le domaine est aujourd'hui identique au nom de la compétence.", "Souhaitez-vous un domaine plus large (ex. « Calcul numérique », « Calcul littéral », « Mise en équation ») distinct de la compétence ?"),
 ('V14', 'Haute', 'Choix à faire', '64 erreurs', "Les 64 erreurs sont « À confirmer » (valeur par défaut).", "Pour chaque erreur : Erreur ponctuelle, Difficulté de maîtrise ou À confirmer."),
 ('V15', 'Moyenne', 'Information absente', 'Réponses attendues', "Le fichier ne contient ni réponse attendue ni corrigé : le modèle de grille n'a pas de champ prévu.", "Disposez-vous du corrigé ? Il aiderait à rédiger les descriptions (colonne « Description »). Souhaitez-vous un champ « réponse attendue » dans une évolution ultérieure ?"),
]
ok_points = {ex['title']: (ex['points'], sum(q['points'] for q in ex['questions'])) for ex in T['exercises']}
with open('donnees/liste_64_erreurs_a_renseigner.csv', 'w', encoding='utf-8-sig', newline='') as f:
    w = csv.writer(f, delimiter=';'); w.writerow(['code', 'question', 'competence', 'domaine', 'qualification_actuelle', 'intitule', 'description', 'remediation', 'interpretation', 'sous_question_visee'])
    for e in errors: w.writerow([e['code'], f"{e['qref']} ({e['qlabel']})", e['comp'], e['domain'], QUAL[e['qual']], '', '', '', '', ''])
F = 'Arial'; thin = Side(style='thin', color='B0B7BF'); BR = Border(left=thin, right=thin, top=thin, bottom=thin)
hdr = PatternFill('solid', fgColor='1F4E79'); ro = PatternFill('solid', fgColor='EDEFF2'); inp = PatternFill('solid', fgColor='FFF7D6'); dash = PatternFill('solid', fgColor='F7F7F7')
H = Font(name=F, bold=True, color='FFFFFF', size=10); N = Font(name=F, size=10); B = Font(name=F, bold=True, size=10)
def style(ws):
    for c in ws[1]: c.font = H; c.fill = hdr; c.alignment = Alignment(wrap_text=True, vertical='center'); c.border = BR
wb = Workbook(); ws = wb.active; ws.title = "Mode d'emploi"
lines = [("Grille pilote 2AC — informations à compléter par l'enseignant", B),
 ("Ce classeur ne contient AUCUN contenu pédagogique inventé : les cases jaunes sont vides et attendent votre rédaction.", N), ("", N),
 ("1. Que remplir ?", B),
 ("Feuille « Erreurs » : 64 lignes. Cases JAUNES = à remplir (Intitulé précis, Description, Remédiation, Qualification, Statut ; Interprétation et Sous-question visée facultatives). Cases GRISES = déjà connues, à contrôler (Code, Question, Compétence, Domaine) : corrigez-les si elles sont fausses.", N),
 ("Feuille « À vérifier » : 15 points d'incertitude sur le contrôle ; écrivez votre réponse dans la colonne jaune.", N),
 ("Feuilles « Questions » et « Compétences » : structure actuelle du fichier, à confirmer ou corriger (colonnes jaunes).", N), ("", N),
 ("2. Règles de rédaction conseillées", B),
 ("• Intitulé précis : une phrase courte, qui nomme l'erreur observable (pas la compétence).", N),
 ("• Description : ce que l'élève fait ou écrit, de façon reconnaissable en correction.", N),
 ("• Remédiation pédagogique : l'action proposée (explication, exercice, rappel de règle…).", N),
 ("• Qualification : Erreur ponctuelle (étourderie), Difficulté de maîtrise (erreur de fond), ou À confirmer (en attendant les observations de la classe).", N),
 ("• Le code reste un repère modifiable ; ne le réutilisez pas pour deux erreurs.", N), ("", N),
 ("3. Format attendu (illustration de FORME uniquement — à ne pas recopier)", B)]
for i, (t, f) in enumerate(lines, 1): ws.cell(i, 1, t).font = f; ws.cell(i, 1).alignment = Alignment(wrap_text=True, vertical='top')
r0 = len(lines) + 1
for j, h in enumerate(['Code', 'Intitulé précis', 'Description', 'Remédiation pédagogique', 'Qualification'], 1):
    c = ws.cell(r0, j, h); c.font = H; c.fill = hdr; c.border = BR; c.alignment = Alignment(wrap_text=True)
for j, v in enumerate(['XX0 (exemple de forme)', '[phrase courte nommant l’erreur observable]', '[ce que l’élève fait ou écrit]', '[action pédagogique proposée]', 'À confirmer'], 1):
    c = ws.cell(r0 + 1, j, v); c.font = Font(name=F, italic=True, size=10, color='666666'); c.border = BR; c.alignment = Alignment(wrap_text=True, vertical='top')
r1 = r0 + 3; ws.cell(r1, 1, "4. Avancement (se met à jour tout seul)").font = B
prog = [("Erreurs avec un intitulé précis", "=COUNTA(Erreurs!H2:H65)", 64), ("Erreurs avec une description", "=COUNTA(Erreurs!I2:I65)", 64), ("Erreurs avec une remédiation", "=COUNTA(Erreurs!J2:J65)", 64),
        ("Erreurs qualifiées (ponctuelle ou difficulté de maîtrise)", '=COUNTIF(Erreurs!L2:L65,"Erreur ponctuelle")+COUNTIF(Erreurs!L2:L65,"Difficulté de maîtrise")', 64),
        ("Points « À vérifier » ayant une réponse", "=COUNTA('À vérifier'!G2:G16)", 15)]
for k, (lab, f1, tot) in enumerate(prog, 1):
    r = r1 + k; ws.cell(r, 1, lab).font = N; ws.cell(r, 2, f1).font = N; c = ws.cell(r, 3, f"=B{r}/{tot}"); c.font = N; c.number_format = '0%'
ws.cell(r1 + len(prog) + 2, 1, f"Source : data/grille-pilote-2ac.json (SHA-256 {sha[:16]}…). Lecture seule : le fichier de l'application n'a pas été modifié.").font = Font(name=F, italic=True, size=9, color='666666')
ws.column_dimensions['A'].width = 62
for col in 'BCDE': ws.column_dimensions[col].width = 34
we = wb.create_sheet('Erreurs')
we.append(['Code', 'Exercice', 'Question (réf. — libellé)', 'Énoncé (tel que dans le fichier)', 'Sous-question visée (facultatif)', 'Compétence concernée', 'Domaine', 'Intitulé précis', "Description de l'erreur", 'Remédiation pédagogique', 'Interprétation (facultatif)', 'Qualification', 'Statut', 'Remarques']); style(we)
dv_q = DataValidation(type='list', formula1='"Erreur ponctuelle,Difficulté de maîtrise,À confirmer"', allow_blank=True); dv_s = DataValidation(type='list', formula1='"À renseigner,Renseignée,À faire valider,Validée"', allow_blank=True)
we.add_data_validation(dv_q); we.add_data_validation(dv_s); dvs = {}
for i, e in enumerate(errors, 2):
    we.append([e['code'], e['ex'], f"{e['qref']} — {e['qlabel']}", e['qtxt'], None, e['comp'], e['domain'], None, None, None, None, QUAL[e['qual']], 'À renseigner', None])
    for j in range(1, 15):
        c = we.cell(i, j); c.font = N; c.border = BR; c.alignment = Alignment(wrap_text=True, vertical='top'); c.fill = ro if j in (1, 2, 3, 4, 6, 7) else inp
    if e['subs']:
        key = ','.join(e['subs']); dvs.setdefault(key, DataValidation(type='list', formula1=f'"{key}"', allow_blank=True)); dvs[key].add(f'E{i}')
    else:
        we.cell(i, 5, '(pas de sous-question)').fill = dash; we.cell(i, 5).font = Font(name=F, size=9, color='888888')
    dv_q.add(f'L{i}'); dv_s.add(f'M{i}')
for dv in dvs.values(): we.add_data_validation(dv)
for col, wd in zip('ABCDEFGHIJKLMN', [8, 24, 16, 52, 14, 20, 20, 34, 44, 44, 30, 22, 16, 28]): we.column_dimensions[col].width = wd
we.freeze_panes = 'B2'; we.auto_filter.ref = f'A1:N{len(errors)+1}'; we.row_dimensions[1].height = 32
wv = wb.create_sheet('À vérifier'); wv.append(['ID', 'Priorité', 'Origine', 'Où', 'Constat', "Question posée à l'enseignant", "Réponse de l'enseignant", 'Statut']); style(wv)
for i, v in enumerate(V, 2):
    wv.append(list(v) + [None, 'À traiter'])
    for j in range(1, 9):
        c = wv.cell(i, j); c.font = N; c.border = BR; c.alignment = Alignment(wrap_text=True, vertical='top'); c.fill = inp if j in (7, 8) else ro
dv_v = DataValidation(type='list', formula1='"À traiter,Traité"', allow_blank=True); wv.add_data_validation(dv_v); dv_v.add(f'H2:H{len(V)+1}')
for col, wd in zip('ABCDEFGH', [7, 10, 22, 28, 60, 54, 44, 12]): wv.column_dimensions[col].width = wd
wv.freeze_panes = 'A2'
wq = wb.create_sheet('Questions'); wq.append(['Réf.', 'Exercice', 'Libellé actuel', 'Libellé souhaité (si différent)', 'Points', 'Sous-questions', 'Énoncé (tel que dans le fichier)', 'Compétence', "Nombre d'erreurs"]); style(wq)
for i, qr in enumerate(order, 2):
    d = Q[qr]; q = d['q']
    wq.append([d['ref'], d['ex']['title'], d['label'], None, q['points'], ', '.join(s['label'] for s in q['subQuestions']) or '—', enonce(qr), comp[q['competenceRefs'][0]]['name'], f'=COUNTIF(Erreurs!$C$2:$C$65,A{i}&" — "&C{i})'])
    for j in range(1, 10):
        c = wq.cell(i, j); c.font = N; c.border = BR; c.alignment = Alignment(wrap_text=True, vertical='top'); c.fill = inp if j == 4 else ro
n = len(order) + 1
wq.cell(n + 1, 4, 'Total').font = B; wq.cell(n + 1, 5, f'=SUM(E2:E{n})').font = B; wq.cell(n + 1, 9, f'=SUM(I2:I{n})').font = B
for col, wd in zip('ABCDEFGHI', [7, 34, 12, 20, 8, 14, 60, 26, 12]): wq.column_dimensions[col].width = wd
wq.freeze_panes = 'A2'
wc = wb.create_sheet('Compétences'); wc.append(['Compétence actuelle', 'Question(s) liée(s)', "Nombre d'erreurs", 'Intitulé définitif (si différent)', 'Regroupement souhaité (facultatif)']); style(wc)
for i, c in enumerate(T['competences'], 2):
    qs = [Q[r]['ref'] + ' ' + Q[r]['label'] for r in order if c['ref'] in Q[r]['q']['competenceRefs']]
    wc.append([c['name'], ', '.join(qs), f'=COUNTIF(Erreurs!$F$2:$F$65,A{i})', None, None])
    for j in range(1, 6):
        x = wc.cell(i, j); x.font = N; x.border = BR; x.alignment = Alignment(wrap_text=True, vertical='top'); x.fill = inp if j in (4, 5) else ro
wc.cell(len(T['competences']) + 2, 2, 'Total').font = B; wc.cell(len(T['competences']) + 2, 3, f"=SUM(C2:C{len(T['competences'])+1})").font = B
for col, wd in zip('ABCDE', [30, 28, 14, 30, 36]): wc.column_dimensions[col].width = wd
wb.save('grille-pilote-2ac_a_completer.xlsx')
json.dump(dict(sha=sha, errors=errors, V=V, points=ok_points, order=order, Q={k: dict(ref=v['ref'], label=v['label']) for k, v in Q.items()}), open('donnees/audit_donnees.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print('ok', len(errors), len(V), sha[:12])
