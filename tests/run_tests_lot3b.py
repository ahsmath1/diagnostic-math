"""LOT 3 — partie B : T10 synthèse diagnostique (avec référence de calcul indépendante), suivi, T19 historique et versions."""
import sys, time, json
from helpers3 import *
def open_student(page, eid, n):
    page.goto(BASE + f'#/correction/{eid}/eleve/{n}'); page.wait_for_function(f"document.querySelector('#stu-number')?.textContent==='{n}' || document.querySelector('#not-found')")
pct = lambda a, b: None if not b else round(a / b * 1000) / 10
D = {1: {'1.1': ('traitee', ['F1', 'F2']), '2.1 a)': ('traitee', ['P1']), '2.1 b)': ('traitee', ['P1', 'P2']), '2.3': ('traitee', []), '2.4': ('non_traitee', [])},
     2: {'1.1': ('traitee', ['F1']), '2.1 a)': ('traitee', ['P2']), '2.1 b)': ('non_evaluee', []), '2.3': ('traitee', ['P13']), '2.4': ('traitee', ['P16'])},
     3: {'1.1': ('traitee', []), '2.1 a)': ('traitee', ['P1']), '2.1 b)': ('traitee', ['P3']), '2.3': ('non_traitee', []), '2.4': ('traitee', ['P16', 'P17'])},
     4: {'1.1': ('non_evaluee', []), '2.1 a)': ('traitee', []), '2.1 b)': ('traitee', ['P1']), '2.3': ('traitee', ['P13', 'P14']), '2.4': ('traitee', [])},
     5: {'1.1': ('traitee', ['F1']), '2.1 a)': ('non_traitee', []), '2.1 b)': ('traitee', []), '2.3': ('traitee', []), '2.4': ('non_evaluee', [])},
     6: {'1.1': ('traitee', ['F1'])}, 7: {'1.1': ('traitee', ['F2'])},
     11: {'1.1': ('traitee', ['F1']), '2.1 a)': ('traitee', ['P1'])}, 12: {'1.1': ('traitee', ['F1']), '2.1 a)': ('traitee', ['P1'])}}
QUESTION = {'1.1': 'Q1', '2.1 a)': 'q2a', '2.1 b)': 'q2a', '2.3': 'q2c', '2.4': 'q2d'}
def err_meta(code):
    n = int(''.join(c for c in code if c.isdigit()))
    q, comp = ('Q1', 'Fractions') if code[0] == 'F' else ('q2a', 'Puissances') if n <= 7 else ('q2c', 'Racine carrée') if n <= 15 else ('q2d', 'Équation')
    return q, comp, ('difficulte_maitrise' if code in ('F1', 'P13') else 'ponctuelle' if code == 'P1' else 'a_confirmer')
def reference(present):   # seconde implémentation, indépendante de analysis.js
    res = {}; slots_c = {}
    for s in present:
        for ref, (st, codes) in D.get(s, {}).items(): slots_c.setdefault(ref, []).append((s, st, codes))
    slot_rows = {}
    for ref in QUESTION:
        L = slots_c.get(ref, []); tr = [x for x in L if x[1] == 'traitee']
        extra = 1 if 10 in present else 0                      # élève 10 : toutes les cases « non évaluée »
        slot_rows[ref] = dict(traitee=len(tr), non_traitee=sum(x[1] == 'non_traitee' for x in L), non_evaluee=sum(x[1] == 'non_evaluee' for x in L) + extra, sans=len(present) - len(L) - extra,
                              withError=sum(bool(x[2]) for x in tr), occ=sum(len(x[2]) for x in tr), distinct=len({c for x in tr for c in x[2]}))
    errs = {}
    for ref, L in slots_c.items():
        for s, st, codes in L:
            if st != 'traitee': continue
            for c in codes: e = errs.setdefault(c, {'students': set(), 'occ': 0}); e['students'].add(s); e['occ'] += 1
    for c, e in errs.items():
        q = err_meta(c)[0]; e['denom'] = len({s for ref, L in slots_c.items() if QUESTION[ref] == q for s, st, _ in L if st == 'traitee'}); e['n'] = len(e['students'])
    comps = {}
    for name in ('Fractions', 'Puissances', 'Racine carrée', 'Équation'):
        qs = {q for c in errs for q, cn, _ in [err_meta(c)] if cn == name} | {QUESTION[r] for r in QUESTION if {'Fractions': 'Q1', 'Puissances': 'q2a', 'Racine carrée': 'q2c', 'Équation': 'q2d'}[name] == QUESTION[r]}
        qname = {'Fractions': 'Q1', 'Puissances': 'q2a', 'Racine carrée': 'q2c', 'Équation': 'q2d'}[name]
        treated = {s for ref, L in slots_c.items() if QUESTION[ref] == qname for s, st, _ in L if st == 'traitee'}
        conc = {s for c, e in errs.items() if err_meta(c)[1] == name for s in e['students']}
        diff = {s for c, e in errs.items() if err_meta(c)[1] == name and err_meta(c)[2] == 'difficulte_maitrise' for s in e['students']}
        occ = sum(e['occ'] for c, e in errs.items() if err_meta(c)[1] == name)
        clean = sum(1 for ref, L in slots_c.items() if QUESTION[ref] == qname for s, st, codes in L if st == 'traitee' and not codes)
        comps[name] = dict(treated=len(treated), concerned=len(conc), rate=pct(len(conc), len(treated)), difficulty=len(diff), occ=occ, clean=clean)
    return slot_rows, errs, comps
with sync_playwright() as p:
    b = p.chromium.launch(); ctx = b.new_context(locale='fr-FR', bypass_csp=True, accept_downloads=True); page = ctx.new_page(); errors = []
    page.on('pageerror', lambda e: errors.append(str(e))); page.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
    cid, eid = setup_small(page, 12)
    sid = {s['n']: s['id'] for s in ev(page, "return (await A.listStudents(arg)).map(s=>({id:s.id,n:s.number}))", cid)}
    sl = slots(page, eid); inv = {v: k for k, v in sl.items()}
    ids = {c: code_id(page, eid, c) for c in ['F1', 'F2', 'F3', 'P1', 'P2', 'P3', 'P13', 'P14', 'P16', 'P17']}
    ev(page, "await A.G.qualifyErrors(arg[0],[arg[1].F1,arg[1].P13],'difficulte_maitrise'); await A.G.qualifyErrors(arg[0],[arg[1].P1],'ponctuelle')", [eid, ids])   # avant toute correction : pas de nouvelle version
    allids = ev(page, "return Object.fromEntries((await A.G.getCurrentGrid(arg)).errors.map(e=>[e.code,e.id]))", eid)
    for n, row in D.items():
        items = [{'ref': r, 'key': sl[r], 'status': st, 'codes': [allids[c] for c in codes]} for r, (st, codes) in row.items()]
        ev(page, "await A.setAnswers(arg[0],arg[1],arg[2].map(i=>{const [q,s]=i.key.split(':'); return {questionId:q,subQuestionId:s||null,status:i.status,errorIds:i.codes}}))", [eid, sid[n], items])
    ev(page, "await A.setAnswers(arg[0],arg[1],arg[2].map(k=>{const [q,s]=k.split(':'); return {questionId:q,subQuestionId:s||null,status:'non_evaluee'}})); await A.finishCorrection(arg[0],arg[1])", [eid, sid[10], list(sl.values())])
    for n in (11, 12): ev(page, "await A.setPresence(arg[0],arg[1],'absent')", [eid, sid[n]])   # absents : données conservées, exclues des calculs
    kept_abs = ev(page, "return Object.keys((await A.getAnswers(arg[0],arg[1]))).length", [eid, sid[11]])
    # ---------- T10 ----------
    syn = ev(page, "const d=await A.correctionData(arg); return A.AN.synthesize({grid:d.grid,versions:d.versions,students:d.students,absentCount:d.absentCount,slots:d.slots})", eid)
    present = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]; ref_slots, ref_errs, ref_comps = reference(present)
    g = syn['general']
    record('T10a', 'Synthèse générale : effectifs 12 / 10 présents / 2 absents ; 2 non commencées, 7 en cours, 1 terminée', g == {'total': 12, 'presents': 10, 'absents': 2, 'non_evalue': 2, 'en_cours': 7, 'termine': 1}, json.dumps(g))
    rows = {inv[r['key']]: r for r in syn['slotRows']}
    ok_slots = all(all([rows[ref]['traitee'] == v['traitee'], rows[ref]['non_traitee'] == v['non_traitee'], rows[ref]['non_evaluee'] == v['non_evaluee'], rows[ref]['sans'] == v['sans'], rows[ref]['withError'] == v['withError'], rows[ref]['occurrences'] == v['occ'], rows[ref]['distinctErrors'] == v['distinct']]) for ref, v in ref_slots.items())
    hand = rows['1.1']['traitee'] == 6 and rows['1.1']['pctWithError'] == 83.3 and rows['2.1 a)']['pctWithError'] == 75 and rows['2.3']['pctWithError'] == 50 and rows['2.4']['pctWithError'] == 66.7
    record('T10b', 'Analyse par question : 5 cases comparées à une seconde implémentation indépendante + contrôles manuels (ex. 1.1 : 6 traitées, 83,3 % avec erreur)', ok_slots and hand, json.dumps({r: [rows[r]['traitee'], rows[r]['withError'], rows[r]['pctWithError']] for r in ref_slots}))
    er = {e['code']: e for e in syn['errRows']}
    ok_err = set(er) == set(ref_errs) and all(er[c]['students'] == v['n'] and er[c]['occurrences'] == v['occ'] and er[c]['denominator'] == v['denom'] and er[c]['pct'] == pct(v['n'], v['denom']) for c, v in ref_errs.items())
    hand_e = (er['F1']['students'], er['F1']['denominator'], er['F1']['pct']) == (4, 6, 66.7) and (er['P1']['students'], er['P1']['denominator'], er['P1']['pct']) == (3, 5, 60) and er['P16']['pct'] == 66.7 and [e['code'] for e in syn['topErrors']] == ['F1', 'P1', 'F2', 'P2', 'P13'] and syn['byQual'] == {'ponctuelle': 4, 'difficulte_maitrise': 6, 'a_confirmer': 9}
    record('T10c', 'Analyse par erreur : élèves concernés, dénominateur, % ; classement (F1, P1, F2, P2, P13) ; occurrences par qualification (6 difficultés / 4 ponctuelles / 9 à confirmer) ; absents exclus (F1 = 4 élèves, non 6)', ok_err and hand_e, json.dumps({c: [e['students'], e['denominator'], e['pct']] for c, e in er.items()}))
    cp = {c['name']: c for c in syn['compRows']}
    ok_c = all(cp[n]['treated'] == v['treated'] and cp[n]['concerned'] == v['concerned'] and cp[n]['rate'] == v['rate'] and cp[n]['difficulty'] == v['difficulty'] and cp[n]['occurrences'] == v['occ'] and cp[n]['clean'] == v['clean'] for n, v in ref_comps.items())
    hand_c = [(cp[n]['treated'], cp[n]['concerned'], cp[n]['rate']) for n in ('Fractions', 'Puissances', 'Racine carrée', 'Équation')] == [(6, 5, 83.3), (5, 4, 80), (4, 2, 50), (3, 2, 66.7)] and all(c['masteryRate'] is None for c in syn['compRows']) and cp['Addition']['rate'] is None
    record('T10d', 'Analyse par compétence : indicateurs conformes à la seconde implémentation et aux calculs manuels ; taux de maîtrise NON calculé (null) ; aucun taux inventé pour les compétences sans donnée', ok_c and hand_c and kept_abs == 2, json.dumps({n: [c['treated'], c['concerned'], c['rate']] for n, c in cp.items() if c['treated']}))
    page.goto(BASE + f'#/correction/{eid}/synthese'); page.wait_for_selector('#syn-errors tbody tr')
    gen = {k: page.inner_text(f'#syn-general li[data-k="{k}"] strong') for k in ('total', 'presents', 'absents', 'non_evalue', 'en_cours', 'termine')}
    top1 = page.inner_text('#syn-top li').strip(); f1 = page.inner_text('#syn-errors tbody tr[data-code="F1"]'); fr = page.inner_text('#syn-comps tbody tr[data-comp="Fractions"]')
    page.select_option('#syn-qf', 'difficulte_maitrise'); page.wait_for_function("document.querySelectorAll('#syn-errors tbody tr').length===2"); codes_dm = page.eval_on_selector_all('#syn-errors tbody tr', 'r=>r.map(x=>x.dataset.code).sort()')
    defs = page.text_content('#definitions'); body = page.inner_text('body')
    record('T10e', 'Écran de synthèse : effectifs, classement, ligne d’erreur (4/6, 66,7 %), compétence (83,3 %, « non calculé »), filtre par qualification, définitions des indicateurs affichées',
           gen == {'total': '12', 'presents': '10', 'absents': '2', 'non_evalue': '2', 'en_cours': '7', 'termine': '1'} and top1.startswith('F1') and '4/6' in f1 and '66,7 %' in f1 and '83,3 %' in fr and 'non calculé' in fr and codes_dm == ['F1', 'P13'] and 'taux de maîtrise' in defs.lower() and leaks(body) == [], f'{gen} | {top1}')
    # suivi
    page.goto(BASE + f'#/correction/{eid}'); page.wait_for_selector('#progress-table tbody tr')
    prow = page.eval_on_selector_all('#progress-table tbody tr', 'r=>r.map(x=>[+x.dataset.number,x.dataset.status,[...x.querySelectorAll("td")].slice(1,6).map(t=>+t.textContent)])')
    resume = page.inner_text('#btn-resume'); sumtxt = page.inner_text('#progress-summary')
    page.click('#btn-resume'); page.wait_for_function("document.querySelector('#stu-number')?.textContent==='1'")
    byn = {r[0]: r for r in prow}
    record('T10f', 'Suivi : 10 élèves présents (absents exclus), compteurs par élève (élève 1 : 4 traitées, 1 non traitée, 0 non évaluée, 13 sans réponse, 5 erreurs), états cohérents, bouton « Reprendre » mène au 1er élève inachevé',
           len(prow) == 10 and byn[1][1] == 'en_cours' and byn[1][2][:5] == [4, 1, 0, 13, 5] and byn[10][1] == 'termine' and byn[8][1] == 'non_evalue' and 11 not in byn and resume.startswith('Reprendre') and 'n° 1' in resume and 'en cours : 7' in sumtxt and 'terminés : 1' in sumtxt, f'{byn[1]} {resume} | {sumtxt}')

    # ---------- T19 historique ----------
    v1_before = json.dumps(ev(page, "return await A.G.getGridVersion(arg,1)", eid), sort_keys=True); ans_before = json.dumps(ev(page, "return (await A.D.getAll('attendance','examId',arg)).map(a=>[a.studentId,a.answers]).sort()", eid), sort_keys=True)
    q2b = qid(page, eid, 1, 'B'); q2d = qid(page, eid, 1, 'D')
    ev(page, """const [e,ids,q2b,q2d]=arg; const G=A.G;
      await G.updateError(e,ids.F1,{title:'F1 — signe oublié (renommée)'}); await G.mergeErrors(e,ids.P13,[ids.P14]); await G.removeError(e,ids.P17);
      await G.moveError(e,ids.P3,{questionId:q2b}); await G.removeQuestion(e,q2d); await G.qualifyErrors(e,[ids.P2],'ponctuelle');""", [eid, ids, q2b, q2d])
    vers = ev(page, "return (await A.G.listVersions(arg)).map(v=>[v.version,v.current,!!v.lockedAt])", eid)
    v1_after = json.dumps(ev(page, "return await A.G.getGridVersion(arg,1)", eid), sort_keys=True); ans_after = json.dumps(ev(page, "return (await A.D.getAll('attendance','examId',arg)).map(a=>[a.studentId,a.answers]).sort()", eid), sort_keys=True)
    record('T19a', 'Grille modifiée après correction (renommage, fusion, suppression d’erreur, déplacement, suppression d’une question) : v2 créée, v1 identique, TOUTES les réponses identiques', vers == [[2, True, False], [1, False, True]] and v1_before == v1_after and ans_before == ans_after, f'{vers}')
    equiv = ev(page, """const d=await A.correctionData(arg); const res=A.AN.makeResolver(d.versions,d.grid); const pairs=new Set(); for (const s of d.students) for (const a of Object.values(s.answers)) for (const id of a.errorIds) pairs.add(a.gridVersion+'|'+id);
      let same=0, diff=[]; for (const k of pairs) { const [v,id]=k.split('|'); const r1=await A.G.resolveError(arg,Number(v),id), r2=res(Number(v),id); if (JSON.stringify(r1)===JSON.stringify(r2)) same++; else diff.push(k); } return {same, diff, n:pairs.size};""", eid)
    record('T19b', 'resolveError() (fonction du LOT 2) et le résolveur des écrans donnent exactement les mêmes résultats pour toutes les erreurs enregistrées', equiv['n'] == 9 and not equiv['diff'] and equiv['same'] == equiv['n'], json.dumps(equiv))
    open_student(page, eid, 4)
    c24 = page.inner_text(f'.slotcard[data-slot="{sl["2.3"]}"]'); old_banner = page.locator('.warn[data-old-version="1"]').count(); n_cards = page.locator('.slotcard').count()
    open_student(page, eid, 1); c1 = page.inner_text(f'.slotcard[data-slot="{sl["1.1"]}"] .chips')
    open_student(page, eid, 3); orph = page.inner_text('#orphans'); c3 = page.inner_text(f'.slotcard[data-slot="{sl["2.1 b)"]}"] .chips')
    record('T19c', 'Réouverture des corrections de la version 1 : libellés ORIGINAUX exacts + état actuel (P14 fusionnée dans P13 ; F1 renommée avec le nouveau libellé ; P3 déplacée) ; réponses sur la question supprimée listées avec P16/P17 d’origine ; bandeau « version 1 »',
           'P14' in c24 and 'fusionnée dans P13' in c24 and old_banner >= 1 and n_cards == 17 and 'F1' in c1 and 'à renseigner' in c1 and 'renommée' in c1 and 'signe oublié' in c1 and 'déplacée' in c3 and 'Version 1' in orph and 'P16' in orph and 'P17' in orph and 'à renseigner' in orph, f'{c24!r} | {c1!r} | {c3!r}')
    # modifier une réponse ancienne : reste en version 1, avec la liste d'origine
    open_student(page, eid, 1); lab = page.get_attribute(f'.slotcard[data-slot="{sl["1.1"]}"] input[data-error="{ids["F1"]}"]', 'aria-label')
    f5 = ev(page, "return (await A.G.getGridVersion(arg[0],1)).errors.find(e=>e.code==='F5').id", [eid]); page.check(f'.slotcard[data-slot="{sl["1.1"]}"] input[data-error="{f5}"]'); flush(page); time.sleep(.2)
    a1 = ev(page, "const a=(await A.getAnswers(arg[0],arg[1]))[arg[2]]; return [a.gridVersion, a.errorIds.length]", [eid, sid[1], sl['1.1']])
    open_student(page, eid, 8); page.click(f'.slotcard[data-slot="{sl["1.1"]}"] [data-status=traitee]'); page.wait_for_selector(f'.slotcard[data-slot="{sl["1.1"]}"] input[data-error]'); newlab = page.get_attribute(f'.slotcard[data-slot="{sl["1.1"]}"] input[data-error="{ids["F1"]}"]', 'aria-label'); flush(page); time.sleep(.2)
    a8 = ev(page, "return (await A.getAnswers(arg[0],arg[1]))[arg[2]].gridVersion", [eid, sid[8], sl['1.1']])
    record('T19d', 'Aucun recalcul rétroactif : modifier une réponse de v1 la garde en v1 avec les libellés d’origine ; une nouvelle réponse utilise v2 et le nouveau libellé', 'à renseigner' in lab and 'signe oublié' not in lab and a1 == [1, 3] and 'signe oublié' in newlab and a8 == 2, f'{lab} | {newlab} | {a1} {a8}')
    page.goto(BASE + f'#/correction/{eid}/tableau'); page.wait_for_selector('#mtx'); t4 = page.inner_text(f'.cell[data-number="4"][data-slot="{sl["2.3"]}"]'); ncol = page.locator('#mtx .colh').count(); oldv = page.locator('.cell.oldv').count()
    syn2 = ev(page, "const d=await A.correctionData(arg); return A.AN.synthesize({grid:d.grid,versions:d.versions,students:d.students,absentCount:d.absentCount,slots:d.slots})", eid); e2 = {e['code']: e for e in syn2['errRows']}
    page.goto(BASE + f'#/correction/{eid}/synthese'); page.wait_for_selector('#syn-errors tbody tr'); p17 = page.inner_text('#syn-errors tbody tr[data-code="P17"]'); p13 = page.inner_text('#syn-errors tbody tr[data-code="P13"]')
    record('T19e', 'Tableau et synthèse après v2 : codes d’origine dans les cellules anciennes (P13 P14), 17 colonnes ; synthèse : P17 « retirée », P13 « fusion : P14 » (2 élèves, 3 occurrences), compteurs d’élèves inchangés',
           t4 == 'P13 P14' and ncol == 17 and oldv >= 10 and e2['P17']['removed'] and e2['P16']['removed'] and e2['P13']['mergedFrom'] == ['P14'] and e2['P13']['students'] == 2 and e2['P13']['occurrences'] == 3 and e2['F1']['students'] == 4 and 'retirée' in p17 and 'fusion : P14' in p13, f'{t4} {ncol} {oldv} | {e2["P13"]["students"]}/{e2["P13"]["occurrences"]}')
    record('E01', 'Aucune erreur JavaScript inattendue', not [x for x in errors if not any(k in x for k in ('Failed to load', 'absent'))], '; '.join(errors[:3]))
    b.close()
sys.exit(finish('lot3b'))
