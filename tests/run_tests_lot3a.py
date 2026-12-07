"""LOT 3 — partie A : T07 correction individuelle, T08 tableau collectif, T09 synchronisation, T13 états, indicateur d'enregistrement."""
import sys, time
from helpers3 import *
def open_student(page, eid, n):
    page.goto(BASE + f'#/correction/{eid}/eleve/{n}'); page.wait_for_function(f"document.querySelector('#stu-number')?.textContent==='{n}' || document.querySelector('#not-found')")
with sync_playwright() as p:
    b = p.chromium.launch(); ctx = b.new_context(locale='fr-FR', bypass_csp=True, accept_downloads=True); page = ctx.new_page(); errors = []
    page.on('pageerror', lambda e: errors.append(str(e))); page.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
    cid, eid = setup_2ac(page)
    q2a = qid(page, eid, 1, 'A'); comp = ev(page, "return (await A.G.getCurrentGrid(arg)).competences.find(c=>c.name==='Puissances').id", eid)
    for i in (1, 2, 3): ev(page, "await A.G.addError(arg[0],{code:'X'+arg[2],title:'Erreur test X'+arg[2],questionId:arg[1],competenceId:arg[3]})", [eid, q2a, i, comp])
    sts = ev(page, "return (await A.listStudents(arg)).map(s=>({id:s.id,n:s.number}))", cid); sid = {s['n']: s['id'] for s in sts}
    ev(page, "await A.setPresence(arg[0], arg[1], 'absent')", [eid, sid[5]])
    sl = slots(page, eid); assert len(sl) == 18, sl
    S = lambda ref: f'.slotcard[data-slot="{sl[ref]}"]'
    err = lambda c: code_id(page, eid, c)
    open_student(page, eid, 1)
    head0 = (page.inner_text('#stu-number'), page.inner_text('#stu-presence'), page.inner_text('#stu-status'), page.inner_text('#stu-progress'))
    # ---------- T07 ----------
    page.click(f'{S("1.1")} [data-status=traitee]'); page.wait_for_selector(f'{S("1.1")} input[data-error]')
    for c in ('F1', 'F2'): page.check(f'{S("1.1")} input[data-error="{err(c)}"]')
    page.click(f'{S("2.1 a)")} [data-status=non_traitee]')
    page.click(f'{S("2.1 b)")} [data-status=traitee]'); page.wait_for_selector(f'{S("2.1 b)")} input[data-error]')
    for c in ('P1', 'P2', 'P3'): page.check(f'{S("2.1 b)")} input[data-error="{err(c)}"]')
    page.click(f'{S("2.1 c)")} [data-status=traitee]'); page.wait_for_selector(f'{S("2.1 c)")} .esearch')
    page.fill(f'{S("2.1 c)")} .esearch', 'X2'); hidden = page.eval_on_selector_all(f'{S("2.1 c)")} .errrow', "r=>r.filter(x=>!x.hidden).map(x=>x.dataset.code)")
    page.fill(f'{S("2.1 c)")} .esearch', '')
    page.click(f'[data-bulk=non_evaluee][data-question="{qid(page, eid, 1, "B")}"]')
    page.click(f'{S("2.1 d)")} [data-status=traitee]'); page.wait_for_selector(f'{S("2.1 d)")} input[data-error]')
    for c in ('P4', 'P5', 'P6', 'P7', 'X1', 'X3'): page.check(f'{S("2.1 d)")} input[data-error="{err(c)}"]')   # saisies rapides, sans pause
    flush(page); time.sleep(0.2)
    ans = ev(page, """const g=await A.G.getCurrentGrid(arg[0]); const code=Object.fromEntries(g.errors.map(e=>[e.id,e.code])); const a=await A.getAnswers(arg[0],arg[1]);
      return Object.fromEntries(Object.entries(a).map(([k,v])=>[k,[v.status,v.errorIds.map(i=>code[i]).sort(),v.gridVersion]]));""", [eid, sid[1]])
    inv = {v: k for k, v in sl.items()}; got = {inv[k]: v for k, v in ans.items()}
    expect = {'1.1': ['traitee', ['F1', 'F2'], 1], '2.1 a)': ['non_traitee', [], 1], '2.1 b)': ['traitee', ['P1', 'P2', 'P3'], 1], '2.1 c)': ['traitee', [], 1], '2.1 d)': ['traitee', ['P4', 'P5', 'P6', 'P7', 'X1', 'X3'], 1], '2.2 a)': ['non_evaluee', [], 1], '2.2 b)': ['non_evaluee', [], 1]}
    save_txt = page.inner_text('#save-state'); prog = page.inner_text('#stu-progress'); stat = page.inner_text('#stu-status'); fin_dis = page.is_disabled('#btn-finish')
    dump1 = ev(page, "return await A.D.getAll('attendance')")
    page.close(); page = ctx.new_page(); open_student(page, eid, 1)
    dump2 = ev(page, "return await A.D.getAll('attendance')")
    checked = page.eval_on_selector_all(f'{S("2.1 d)")} input[data-error]:checked', "e=>e.map(x=>x.getAttribute('aria-label').split(' ')[0]).sort()")
    states = {r: page.get_attribute(f'{S(r)} .editor', 'data-state') for r in ('1.1', '2.1 a)', '2.2 a)', '3.1')}
    record('T07', 'Correction individuelle : 7 réponses enregistrées (traitée + erreurs, non traitée, non évaluée en lot, 6 cases cochées sans pause) ; fermeture/réouverture à l’identique', got == expect and json.dumps(dump1, sort_keys=True) == json.dumps(dump2, sort_keys=True) and checked == ['P4', 'P5', 'P6', 'P7', 'X1', 'X3'] and states == {'1.1': 'traitee', '2.1 a)': 'non_traitee', '2.2 a)': 'non_evaluee', '3.1': 'none'}, f'{got if got != expect else "7/7 réponses conformes"}; états={states}')
    record('A01', 'En-tête individuel : numéro, présence, état, progression ; recherche d’erreur (liste > 8) ; indicateur « Enregistré » ; Terminer refusé tant que des cases sont vides', head0 == ('1', 'Présent', 'Non évalué', '0/18 case(s) renseignée(s) · 0 erreur(s) attribuée(s)') and hidden == ['X2'] and 'Enregistré' in save_txt and prog.startswith('7/18') and stat == 'Correction en cours' and fin_dis, f'{head0} | {prog} | {stat} | {save_txt}')
    # finir : cases restantes via l'API puis bouton
    rest = [k for r, k in sl.items() if r not in expect]
    ev(page, "await A.setAnswers(arg[0],arg[1],arg[2].map(k=>{const [q,s]=k.split(':'); return {questionId:q, subQuestionId:s||null, status:'non_traitee'}}))", [eid, sid[1], rest])
    refuse = ev(page, "try { await A.finishCorrection(arg[0], arg[2]); return 'accepté'; } catch(x) { return x.message; }", [eid, sid[1], sid[2]])
    page.reload(); page.wait_for_selector('#student-view'); en_before = page.is_disabled('#btn-finish'); page.click('#btn-finish'); page.wait_for_function("document.querySelector('#stu-status').dataset.status==='termine'"); flush(page)
    st_db = ev(page, "return (await A.D.getAll('attendance')).find(a=>a.studentId===arg).correctionStatus", sid[1])
    page.click(f'{S("2.2 a)")} [data-act=clear]'); page.wait_for_function("document.querySelector('#stu-status').dataset.status==='en_cours'"); flush(page)
    st_db2 = ev(page, "return (await A.D.getAll('attendance')).find(a=>a.studentId===arg).correctionStatus", sid[1])
    page.click(f'{S("2.2 a)")} [data-status=non_traitee]'); flush(page); time.sleep(.2); st_after = page.get_attribute('#stu-status', 'data-status')
    record('A02', 'Terminer la correction : refusée si incomplète (API) ; possible seulement quand toutes les cases ont un statut ; état recalculé (effacer une case → en cours ; re-remplir → reste en cours jusqu’à « Terminer »)', 'incomplète' in refuse and not en_before and st_db == 'termine' and st_db2 == 'en_cours' and st_after == 'en_cours', f'{refuse} | {st_db}/{st_db2}/{st_after}')
    # navigation
    open_student(page, eid, 4); nxt = page.inner_text('#btn-next'); page.click('#btn-next'); page.wait_for_function("document.querySelector('#stu-number')?.textContent==='6'")
    page.click('#btn-prev'); page.wait_for_function("document.querySelector('#stu-number')?.textContent==='4'")
    page.fill('#jump', '5'); page.click('#btn-jump'); page.wait_for_selector('.toast.err'); toast_txt = page.inner_text('.toast.err')
    page.fill('#jump', '12'); page.click('#btn-jump'); page.wait_for_function("document.querySelector('#stu-number')?.textContent==='12'")
    open_student(page, eid, 1); prev_dis = page.is_disabled('#btn-prev')
    open_student(page, eid, 5); page.wait_for_selector('#not-found'); nf = page.inner_text('#not-found')
    record('A03', 'Navigation : suivant saute l’absent (4 → 6), précédent, accès direct à un numéro, absent refusé (saisie et URL), précédent désactivé au premier élève', '6' in nxt and 'pas dans la liste' in toast_txt and prev_dis and 'absent' in nf, f'{nxt} | {toast_txt[:60]}')

    # ---------- T13 ----------
    open_student(page, eid, 2)
    page.click(f'{S("1.1")} [data-status=traitee]'); page.check(f'{S("1.1")} input[data-error="{err("F1")}"]'); flush(page)
    page.click(f'{S("1.1")} [data-status=non_evaluee]'); page.wait_for_selector('dialog[open]'); page.click('dialog[open] button:has-text("Annuler")'); time.sleep(.2)
    kept = ev(page, "const a=(await A.getAnswers(arg[0],arg[1])); return Object.values(a).map(v=>[v.status,v.errorIds.length])", [eid, sid[2]])
    page.click(f'{S("1.1")} [data-status=non_traitee]'); page.wait_for_selector('dialog[open]'); page.click('dialog[open] button.danger'); flush(page); time.sleep(.2)
    a2 = ev(page, "const a=(await A.getAnswers(arg[0],arg[1])); return Object.values(a).map(v=>[v.status,v.errorIds.length])", [eid, sid[2]])
    chk = page.eval_on_selector_all(f'{S("1.1")} input[data-error]', 'e=>e.length')
    sub_a = ev(page, "const g=await A.G.getCurrentGrid(arg[0]); const q=g.exercises[1].questions[0]; await A.G.addError(arg[0],{code:'XS',title:'Erreur propre à la sous-question a',questionId:q.id,subQuestionId:q.subQuestions[0].id}); return q.subQuestions.map(s=>s.id)", [eid])
    refusals = ev(page, """const [e,s,q2a,subs,ids]=arg; const out={}; const t=async(k,f)=>{try{await f(); out[k]='accepté'}catch(x){out[k]=x.message}}; const XS=(await A.G.getCurrentGrid(e)).errors.find(x=>x.code==='XS').id;
      await t('nt+err',()=>A.setAnswer(e,s,q2a,{subQuestionId:subs[0],status:'non_traitee',errorIds:[ids.P1]}));
      await t('ne+err',()=>A.setAnswer(e,s,q2a,{subQuestionId:subs[0],status:'non_evaluee',errorIds:[ids.P1]}));
      await t('autre question',()=>A.setAnswer(e,s,q2a,{subQuestionId:subs[0],status:'traitee',errorIds:[ids.F1]}));
      await t('autre sous-question',()=>A.setAnswer(e,s,q2a,{subQuestionId:subs[1],status:'traitee',errorIds:[XS]}));
      await t('ok sous-question',()=>A.setAnswer(e,s,q2a,{subQuestionId:subs[0],status:'traitee',errorIds:[XS]}));
      return out;""", [eid, sid[3], q2a, sub_a, {'P1': err('P1'), 'F1': err('F1')}])
    seq = ev(page, """const [e,s,q]=arg; const out=[]; for (const st of ['traitee','non_traitee','non_evaluee','traitee']) { await A.setAnswer(e,s,q,{subQuestionId:null,status:st}); out.push((await A.getAnswers(e,s))[q].status); } return out;""", [eid, sid[4], qid(page, eid, 2, 'A')])
    record('T13', 'États de réponse : traitée / non traitée / non évaluée ; changement (avec confirmation si des erreurs sont retirées, annulation respectée) ; refus d’erreur sur question non traitée/non évaluée, d’une autre question, d’une autre sous-question',
           kept == [['traitee', 1]] and a2 == [['non_traitee', 0]] and chk == 0 and 'ne peut pas porter' in refusals['nt+err'] and 'ne peut pas porter' in refusals['ne+err'] and "n'appartient pas" in refusals['autre question'] and 'autre sous-question' in refusals['autre sous-question'] and refusals['ok sous-question'] == 'accepté' and seq == ['traitee', 'non_traitee', 'non_evaluee', 'traitee'], f'{kept} {a2} {refusals} {seq}')
    # absent : aucune erreur
    ab = ev(page, "try { await A.setAnswer(arg[0],arg[1],arg[2],{status:'traitee'}); return 'accepté'; } catch(x) { return x.message; }", [eid, sid[5], qid(page, eid, 0, 'Q1')])
    # indicateur d'erreur : élève passé absent dans un autre onglet pendant la saisie
    open_student(page, eid, 20); ev(page, "await A.setPresence(arg[0],arg[1],'absent')", [eid, sid[20]])
    page.click(f'{S("3.1")} [data-status=traitee]'); page.wait_for_function("document.querySelector('#save-state').dataset.state==='error'", timeout=5000); err_txt = page.inner_text('#save-state')
    ev(page, "await A.setPresence(arg[0],arg[1],'present')", [eid, sid[20]])
    record('A04', 'Absent : aucune réponse acceptée ; échec d’enregistrement signalé (« Erreur d’enregistrement ») et écran resynchronisé', 'absent' in ab and 'Erreur' in err_txt, f'{ab} | {err_txt}')

    # ---------- T08 tableau collectif ----------
    page.goto(BASE + f'#/correction/{eid}/tableau'); page.wait_for_selector('#mtx')
    ncols = page.locator('#mtx .colh').count(); rows = page.eval_on_selector_all('#mtx tbody tr', 'r=>r.map(x=>+x.dataset.number)')
    cell = lambda n, ref: f'.cell[data-number="{n}"][data-slot="{sl[ref]}"]'
    page.click(cell(8, '1.1')); page.wait_for_selector('#cell-dialog'); page.click('#cell-dialog [data-status=traitee]'); page.check(f'#cell-dialog input[data-error="{err("F3")}"]'); page.click('#cell-ok'); page.wait_for_selector('#cell-dialog', state='detached')
    t8 = page.inner_text(cell(8, '1.1'))
    page.click(cell(9, '1.1')); page.wait_for_selector('#cell-dialog'); page.click('#cell-dialog [data-status=non_traitee]'); page.click('#cell-next'); page.wait_for_function("document.querySelector('#cell-dialog h3')?.textContent.includes('n° 10')")
    page.click('#cell-dialog [data-status=traitee]'); page.check(f'#cell-dialog input[data-error="{err("F4")}"]'); page.click('#cell-ok'); page.wait_for_selector('#cell-dialog', state='detached')
    page.click(cell(11, '3.2')); page.wait_for_selector('#cell-dialog'); page.click('#cell-dialog [data-status=non_evaluee]'); page.click('#cell-ok'); page.wait_for_selector('#cell-dialog', state='detached'); flush(page); time.sleep(.2)
    txt = {n: page.inner_text(cell(n, r)) for n, r in ((8, '1.1'), (9, '1.1'), (10, '1.1'), (11, '3.2'))}
    db8 = ev(page, """const g=await A.G.getCurrentGrid(arg[0]); const code=Object.fromEntries(g.errors.map(e=>[e.id,e.code])); const out={}; for (const [n,id] of Object.entries(arg[1])) { const a=await A.getAnswers(arg[0],id); out[n]=Object.entries(a).map(([k,v])=>[v.status,v.errorIds.map(i=>code[i])]); } return out;""", [eid, {'8': sid[8], '9': sid[9], '10': sid[10], '11': sid[11]}])
    first_col = page.eval_on_selector_all('#mtx tbody tr th a', 'e=>e.map(x=>x.textContent)')
    record('T08', 'Correction collective : tableau 18 colonnes × 38 présents (absent exclu), 3 cellules corrigées dont « Valider et élève suivant », états NT / NE / codes affichés, données enregistrées', ncols == 18 and len(rows) == 38 and 5 not in rows and txt == {8: 'F3', 9: 'NT', 10: 'F4', 11: 'NE'} and db8 == {'8': [['traitee', ['F3']]], '9': [['non_traitee', []]], '10': [['traitee', ['F4']]], '11': [['non_evaluee', []]]} and all(x.isdigit() for x in first_col), f'{txt} {db8}')

    # ---------- T09 synchronisation des deux modes ----------
    open_student(page, eid, 14)
    page.click(f'{S("2.3")} [data-status=traitee]'); page.check(f'{S("2.3")} input[data-error="{err("P13")}"]')
    page.click('#ctab-tableau'); page.wait_for_selector('#mtx'); in_table = page.inner_text(cell(14, '2.3'))
    page.click(cell(14, '2.4')); page.wait_for_selector('#cell-dialog'); page.click('#cell-dialog [data-status=traitee]'); page.check(f'#cell-dialog input[data-error="{err("P16")}"]'); page.click('#cell-ok'); page.wait_for_selector('#cell-dialog', state='detached')
    page.click(f'#mtx tbody tr[data-number="14"] th a'); page.wait_for_selector('#student-view')
    ind = {r: (page.get_attribute(f'{S(r)} .editor', 'data-state'), page.eval_on_selector_all(f'{S(r)} input[data-error]:checked', "e=>e.map(x=>x.getAttribute('aria-label').split(' ')[0])")) for r in ('2.3', '2.4')}
    prog14 = page.inner_text('#stu-progress')
    page.click(f'{S("2.3")} [data-status=non_evaluee]'); page.wait_for_selector('dialog[open]'); page.click('dialog[open] button.danger'); flush(page)
    page.click('#ctab-tableau'); page.wait_for_selector('#mtx'); back = page.inner_text(cell(14, '2.3'))
    # saisies concurrentes sur un même élève (atomicité)
    conc = ev(page, """const [e,s,keys]=arg; await Promise.all(keys.map(k=>{const [q,sub]=k.split(':'); return A.setAnswer(e,s,q,{subQuestionId:sub||null,status:'non_evaluee'})})); const a=await A.getAnswers(e,s); return Object.keys(a).length;""", [eid, sid[30], list(sl.values())])
    nrec = ev(page, "return (await A.D.getAll('attendance','examId',arg[0])).filter(a=>a.studentId===arg[1]).length", [eid, sid[30]])
    record('T09', 'Synchronisation : individuel → tableau (P13 visible), tableau → individuel (P16 visible, progression à jour), individuel → tableau (NE)', in_table == 'P13' and ind == {'2.3': ('traitee', ['P13']), '2.4': ('traitee', ['P16'])} and back == 'NE' and '2/18' in prog14, f'{in_table} {ind} {back} {prog14}')
    record('G03', 'Écritures concurrentes : 18 enregistrements simultanés sur un même élève, aucun perdu, aucun doublon d’enregistrement', conc == 18 and nrec == 1, f'{conc} réponses, {nrec} enregistrement')
    record('E01', 'Aucune erreur JavaScript inattendue', not [x for x in errors if not any(k in x for k in ('Failed to load', 'absent', 'Élève absent', 'inconnue', "n'appartient", 'ne peut pas', 'incomplète', 'autre sous-question'))], '; '.join(errors[:3]))
    b.close()
sys.exit(finish('lot3a'))
