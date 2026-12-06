"""Tests LOT 2 — Chromium réel (Playwright) contre l'application servie en HTTP local. Complète run_tests.py (non-régression LOT 1)."""
import json, os, re, shutil, subprocess, sys, tempfile, time, glob
from playwright.sync_api import sync_playwright

BASE = os.environ.get('BASE', 'http://localhost:8765/')
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(HERE)
XLSX = f'{HERE}/2AC-noms.xlsx'; EXPECTED = json.load(open(f'{HERE}/expected-students.json', encoding='utf-8'))
results = []
def record(tid, label, ok, detail=''):
    results.append({'id': tid, 'label': label, 'ok': bool(ok), 'detail': detail}); print(('PASS' if ok else 'FAIL'), tid, label, ('— ' + detail) if detail else '', flush=True)

API = "({...await import('./js/store.js'), ...await import('./js/roster.js'), G: await import('./js/grid.js'), D: await import('./js/db.js'), B: await import('./js/backup.js')})"
def ev(page, body, arg=None):
    code = f"async (arg) => {{ const A = {API}; {body} }}"
    return page.evaluate(code, arg)
def fill_dialog(page, **vals):
    for k, v in vals.items():
        sel = f'dialog[open] [name="{k}"]'
        tag = page.eval_on_selector(sel, 'e=>e.tagName')
        if tag == 'SELECT': page.select_option(sel, v)
        else: page.fill(sel, v)
    page.click('dialog[open] button[type=submit]')
def option_value(page, select_sel, prefix):
    return page.eval_on_selector(select_sel, "(s,p)=>[...s.options].find(o=>o.textContent.startsWith(p)).value", prefix)
def code_id(page, eid, code): return ev(page, "return (await A.G.getCurrentGrid(arg[0])).errors.find(e=>e.code===arg[1])?.id", [eid, code])
def settle(page): time.sleep(0.25)

with sync_playwright() as p:
    browser = p.chromium.launch()
    ctx = browser.new_context(locale='fr-FR', accept_downloads=True, bypass_csp=True)
    page = ctx.new_page(); errors = []
    page.on('pageerror', lambda e: errors.append(str(e))); page.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
    page.goto(BASE); page.wait_for_selector('html[data-ready="1"]')
    page.fill('#new-class', '2AC'); page.click('#btn-add-class'); page.wait_for_selector('#lbl-import'); cid = page.url.split('/classe/')[1]
    page.set_input_files('#file-import', XLSX); page.wait_for_selector('dialog[open] #imp-count'); page.click('dialog[open] button.primary')
    page.wait_for_function("document.querySelectorAll('#students-table tbody tr').length === 39")

    # ---------- T05 : chargement de la grille pilote (UI) ----------
    page.click('#btn-pilot'); page.wait_for_selector('#grid-view'); eid = page.url.split('/grille/')[1]
    g = ev(page, "return await A.G.getCurrentGrid(arg)", eid)
    codes = [e['code'] for e in g['errors']]
    expect = [f'F{i}' for i in range(1, 7)] + [f'P{i}' for i in range(1, 20)] + [f'C{i}' for i in range(1, 22)] + [f'EQ{i}' for i in range(1, 12)] + [f'S{i}' for i in range(1, 8)]
    qs = [q for x in g['exercises'] for q in x['questions']]
    per_q = {q['label'] + str(i): sorted(e['code'] for e in g['errors'] if e['questionId'] == q['id']) for i, q in enumerate(qs)}
    ids_ok = len({e['id'] for e in g['errors']}) == 64 and all(any(q['id'] == e['questionId'] for q in qs) for e in g['errors'])
    masked = [s for q in qs for s in q['subQuestions'] if s['toVerify']]
    summary = page.inner_text('#grid-summary')
    ok = (len(g['exercises']) == 5 and len(qs) == 13 and len(g['competences']) == 13 and codes == expect and ids_ok and sum(x['points'] for x in g['exercises']) == 20
          and sum(len(q['subQuestions']) for q in qs) == 7 and len(masked) == 1 and 'masquée' in masked[0]['statement'] and all(e['qualification'] == 'a_confirmer' for e in g['errors']))
    record('T05', 'Chargement de la grille pilote 2AC depuis l’application (5 exercices, 13 questions, 7 sous-questions, 13 compétences, 64 erreurs F1–F6, P1–P19, C1–C21, EQ1–EQ11, S1–S7)', ok, summary)
    record('T05b', 'Expression masquée (Ex.2 B, 1re expression) NON inventée : signalée « à vérifier », éditable', len(masked) == 1 and masked[0]['label'] == 'a' and '(2/5)' not in masked[0]['statement'] and page.locator('.badge.verify').count() >= 2, masked[0]['statement'] if masked else '')
    src = ''.join(open(f, encoding='utf-8').read() for f in glob.glob(f'{ROOT}/js/*.js'))
    record('S10', 'Grille non figée dans le code source (aucun code d’erreur ni énoncé du pilote dans js/*.js ; données dans data/*.json)', not any(x in src for x in ['Karima', '"P13"', "'P13'", 'Youssef', 'Nadia', '169']) and os.path.exists(f'{ROOT}/data/grille-pilote-2ac.json'))
    imports = {f: re.findall(r"from '\./([\w-]+)\.js'", open(f'{ROOT}/js/{f}.js', encoding='utf-8').read()) for f in ['store', 'grid', 'events', 'db', 'views-grid', 'ui', 'backup', 'importer', 'util']}
    leaks = {f: [m for m in ms if m in ('roster', 'identities')] for f, ms in imports.items()}
    store_exports = ev(page, "return Object.keys(await import('./js/store.js'))")
    record('S11', 'Modules de correction/grille sans accès aux noms : aucun import de roster.js / identities.js ; aucune fonction exportée renvoyant un nom', not any(leaks.values()) and not any(re.search(r'Identity|WithName|getName', k) for k in store_exports), f'imports interdits={ {k: v for k, v in leaks.items() if v} }')

    # ---------- T06 : ajouter / modifier une erreur (UI) ----------
    page.goto(BASE + f'#/grille/{eid}/erreurs'); page.wait_for_selector('#errors-table tbody tr')
    nrows0 = page.locator('#errors-table tbody tr').count()
    page.click('#btn-add-error'); page.wait_for_selector('dialog[open] [name=title]')
    qv = option_value(page, 'dialog[open] [name=questionId]', '2.1')
    cv = page.eval_on_selector('dialog[open] [name=competenceId]', "s=>[...s.options].find(o=>o.textContent==='Puissances').value")
    fill_dialog(page, code='P20', title='Oubli du signe pour une base négative', description='L’élève ignore le signe.', questionId=qv, competenceId=cv, domain='Puissances', qualification='a_confirmer', interpretation='Hypothèse', remediation='Revoir la règle des signes')
    page.wait_for_selector('#errors-table tbody tr[data-code="P20"]')
    e = ev(page, "return (await A.G.getCurrentGrid(arg)).errors.find(e=>e.code==='P20')", eid)
    added_ok = e['title'].startswith('Oubli') and e['qualification'] == 'a_confirmer' and e['origin'] == 'anticipee' and e['questionId'] == qv and e['competenceId'] == cv and e['remediation'] and len(e['id']) > 10
    page.click('#errors-table tbody tr[data-code="P20"] button[data-act=edit]'); page.wait_for_selector('dialog[open] [name=title]')
    fill_dialog(page, title='Oubli du signe (base négative, exposant impair)', qualification='difficulte_maitrise'); settle(page)
    e2 = ev(page, "return (await A.G.getCurrentGrid(arg)).errors.find(e=>e.id===arg2)", eid) if False else ev(page, "return (await A.G.getCurrentGrid(arg[0])).errors.find(e=>e.id===arg[1])", [eid, e['id']])
    record('T06', 'Ajout puis modification d’une erreur depuis l’interface (identifiant stable conservé)', added_ok and e2['id'] == e['id'] and e2['title'].endswith('impair)') and e2['qualification'] == 'difficulte_maitrise' and e2['code'] == 'P20', f"lignes {nrows0}→{page.locator('#errors-table tbody tr').count()}")

    # ---------- Qualification individuelle / groupée / suggestion IA ----------
    page.select_option('select[aria-label="Qualification P1"]', 'ponctuelle'); settle(page)
    for c in ('F1', 'F2', 'F3'): page.check(f'input[aria-label="Sélectionner {c}"]'); page.wait_for_function("document.querySelector('#sel-count')") ; settle(page)
    cnt = page.inner_text('#sel-count'); page.click('button[data-bulk="difficulte_maitrise"]'); settle(page)
    q = ev(page, "const g=await A.G.getCurrentGrid(arg); return Object.fromEntries(g.errors.filter(e=>['P1','P2','F1','F2','F3','F4'].includes(e.code)).map(e=>[e.code,e.qualification]))", eid)
    id_p2 = code_id(page, eid, 'P2')
    ev(page, "await A.G.suggestQualification(arg[0], arg[1], 'ponctuelle')", [eid, id_p2]); settle(page)
    before = ev(page, "return (await A.G.getCurrentGrid(arg[0])).errors.find(e=>e.id===arg[1]).qualification", [eid, id_p2])
    ev(page, "await A.G.acceptSuggestion(arg[0], arg[1])", [eid, id_p2])
    after = ev(page, "return (await A.G.getCurrentGrid(arg[0])).errors.find(e=>e.id===arg[1]).qualification", [eid, id_p2])
    record('Q01', 'Qualification : individuelle, groupée (3 erreurs d’un coup), défaut « À confirmer », 3 valeurs distinctes', q['P1'] == 'ponctuelle' and q['F1'] == q['F2'] == q['F3'] == 'difficulte_maitrise' and q['F4'] == 'a_confirmer' and cnt.startswith('3'), json.dumps(q))
    record('Q02', 'Suggestion automatique (IA) sans effet tant que l’enseignant ne la valide pas', before == 'a_confirmer' and after == 'ponctuelle', f'avant={before}, après validation={after}')
    # filtres
    page.select_option('#f-exercise', index=2); settle(page); n_ex2 = page.inner_text('#err-count')
    page.select_option('#f-exercise', index=0); settle(page)
    page.select_option('#f-qual', 'difficulte_maitrise'); settle(page); n_dm = page.inner_text('#err-count'); page.select_option('#f-qual', ''); settle(page)
    record('Q03', 'Filtres de la banque (exercice, qualification)', n_ex2.startswith('20 ') and n_dm.startswith('4 '), f'{n_ex2} | {n_dm}')

    # ---------- Import CSV d'erreurs ----------
    csvf = tempfile.NamedTemporaryFile('wb', suffix='.csv', delete=False)
    csvf.write('\ufeffcode;intitulé;description;question;compétence;domaine;qualification\r\nX1;Erreur test 1;desc;2.1;Puissances;Puissances;ponctuelle\r\nX2;Erreur test 2;;2.2;;;difficulté\r\nX3;Question inconnue;;9.9;;;\r\nX4;Compétence inconnue;;2.1;Inexistante;;\r\n'.encode('utf-8')); csvf.close()
    page.set_input_files('#file-errors-csv', csvf.name); page.wait_for_selector('.toast:has-text("importée")'); settle(page)
    t = page.inner_text('.toast'); gx = ev(page, "return (await A.G.getCurrentGrid(arg)).errors.filter(e=>e.code.startsWith('X')).map(e=>[e.code,e.qualification,e.origin])", eid)
    record('I01', 'Import CSV de la banque d’erreurs : lignes valides ajoutées, lignes invalides rejetées avec motif', sorted(gx) == [['X1', 'ponctuelle', 'anticipee'], ['X2', 'difficulte_maitrise', 'anticipee']] and 'rejetée' in t, t[:160])

    # ---------- Modèles : export / import / duplication ----------
    tpl = ev(page, "return await A.G.exportTemplate(arg)", eid)
    r = ev(page, """try { const t = A.G.parseTemplate(JSON.stringify(arg)); const ex = await A.G.createExamWithGrid(arg2, 'Copie via modèle', t); const g = await A.G.getCurrentGrid(ex.id); return {ok:true, e:g.errors.length, q:g.exercises.flatMap(x=>x.questions).length, c:g.competences.length, ids: ex.id}; } catch(x) { return {ok:false,msg:x.message}; }""".replace('arg2', 'arg.cid').replace('JSON.stringify(arg)', 'JSON.stringify(arg.tpl)'), {'tpl': tpl, 'cid': cid})
    bad = json.loads(json.dumps(tpl)); bad['errors'][0]['questionRef'] = 'inexistante'
    r2 = ev(page, "try { A.G.parseTemplate(JSON.stringify(arg)); return 'accepté'; } catch(x) { return x.message; }", bad)
    dup = ev(page, "const d = await A.duplicateExam(arg); const g = await A.G.getCurrentGrid(d.id); return {title:d.title, e:g.errors.length, answers: (await A.D.getAll('attendance','examId',d.id)).length}", eid)
    record('M01', 'Export → import d’un modèle : structure identique ; modèle incohérent refusé ; duplication = structure seule', r['ok'] and r['e'] == len(g['errors']) + 3 and r['q'] == 13 and r['c'] == 13 and 'inconnu' in r2 and dup['e'] == r['e'] and dup['answers'] == 0 and dup['title'].endswith('(copie)'), f"copie: {r['e']} erreurs; refus: {r2}")

    # ---------- T18 + 3AC : structure totalement différente, sans modifier le code ----------
    pilot_before = json.dumps(ev(page, "return await A.G.getCurrentGrid(arg)", eid), sort_keys=True)
    ev(page, "await A.createClass('3AC')"); cid3 = ev(page, "return (await A.listClasses()).find(c=>c.name==='3AC').id")
    page.goto(BASE + f'#/classe/{cid3}'); page.wait_for_selector('#new-exam'); page.fill('#new-exam', 'Contrôle 3AC — 3 compétences'); page.click('#btn-add-exam'); page.wait_for_selector('#grid-view'); eid3 = page.url.split('/grille/')[1]
    page.goto(BASE + f'#/grille/{eid3}/competences'); page.wait_for_selector('#btn-add-competence')
    for nme in ('Identités remarquables', 'Équations du second degré', 'Théorème de Thalès'):
        page.click('#btn-add-competence'); page.wait_for_selector('dialog[open] [name=name]'); fill_dialog(page, name=nme); page.wait_for_selector(f'li.card:has-text("{nme}")')
    comp = ev(page, "return (await A.G.getCurrentGrid(arg)).competences.map(c=>[c.id,c.name])", eid3)
    page.goto(BASE + f'#/grille/{eid3}/structure'); page.wait_for_selector('#btn-add-exercise')
    page.click('#btn-add-exercise'); page.wait_for_selector('dialog[open] [name=title]'); fill_dialog(page, title='Algèbre', points='12'); page.wait_for_selector('.ex')
    ev(page, """const G=A.G, [id, comp] = arg; let g=(await G.addExercise(id,{title:'Géométrie',points:8})).grid;
      const [a,b]=g.exercises; const c=comp.map(x=>x[0]);
      await G.addQuestion(id,a.id,{label:'1',statement:'Développer (x+3)²',points:4,competenceIds:[c[0]]});
      await G.addQuestion(id,a.id,{label:'2',statement:'Résoudre x²−5x+6=0',points:8,competenceIds:[c[1]]});
      g=(await G.addQuestion(id,b.id,{label:'1',statement:'Calculer AD',points:8,competenceIds:[c[2]]})).grid;
      const q=g.exercises[1].questions[0]; await G.addSubQuestion(id,q.id,{label:'a',statement:'Énoncer la propriété'});
      g=await G.getCurrentGrid(id);
      for (const [i,qq] of g.exercises.flatMap(x=>x.questions).entries()) await G.addError(id,{code:'T'+(i+1),title:'Erreur type '+(i+1),questionId:qq.id,competenceId:qq.competenceIds[0]});""", [eid3, comp])
    g3 = ev(page, "return await A.G.getCurrentGrid(arg)", eid3); page.goto(BASE + f'#/grille/{eid3}/structure'); page.wait_for_selector('.ex'); s3 = page.inner_text('#grid-summary')
    q3 = [q for x in g3['exercises'] for q in x['questions']]
    pilot_after = json.dumps(ev(page, "return await A.G.getCurrentGrid(arg)", eid), sort_keys=True)
    record('T18', 'Contrôle de structure différente (2 exercices, 3 questions, 1 sous-question, créé depuis l’interface) sans toucher au code', len(g3['exercises']) == 2 and len(q3) == 3 and sum(len(q['subQuestions']) for q in q3) == 1 and 'Version 1' in s3 and pilot_before == pilot_after, s3)
    record('T18b', 'Contrôle 3AC avec EXACTEMENT 3 compétences, chacune reliée à ses questions et erreurs', len(g3['competences']) == 3 and all(len(q['competenceIds']) == 1 for q in q3) and {e['competenceId'] for e in g3['errors']} == {c[0] for c in comp} and 'compétence(s)' in s3 and ' 3 compétence(s)' in s3, s3)
    eid0 = ev(page, "return (await A.createExam(arg, 'Mini sans compétence')).id", cid3)
    ev(page, "const g=(await A.G.addExercise(arg,{title:'Seul',points:1})).grid; await A.G.addQuestion(arg,g.exercises[0].id,{label:'Q',points:1})", eid0)
    ev(page, """const id=arg; let g=await A.G.getCurrentGrid(id); const ex=g.exercises[0]; for(let i=0;i<30;i++) await A.G.addCompetence(id,{name:'Comp '+i});""", eid0)
    g0 = ev(page, "return await A.G.getCurrentGrid(arg)", eid0)
    record('T18c', 'Cas limites : contrôle à 1 question puis 30 compétences (nombre libre)', len(g0['competences']) == 30 and len(g0['exercises']) == 1)

    # ---------- Modification d'une grille APRÈS utilisation + conservation des corrections ----------
    ids = {c: code_id(page, eid, c) for c in ['P1', 'P2', 'P3', 'P4', 'P16', 'P17', 'C17', 'F1']}
    gq = lambda lbl_ex, lbl_q: ev(page, "const g=await A.G.getCurrentGrid(arg[0]); return g.exercises[arg[1]].questions.find(q=>q.label===arg[2]).id", [eid, lbl_ex, lbl_q])
    q2a, q2b, q2d, q3e = gq(1, 'A'), gq(1, 'B'), gq(1, 'D'), gq(2, 'E')
    sts = ev(page, "return (await A.listStudents(arg)).map(s=>s.id)", cid)
    ev(page, """const [e,s,ids,q]=arg; const S=A;
      await S.setAnswer(e,s[0],q.q2a,{status:'traitee',errorIds:[ids.P1,ids.P2,ids.P3]});
      await S.setAnswer(e,s[1],q.q2d,{status:'traitee',errorIds:[ids.P16,ids.P17]});
      await S.setAnswer(e,s[2],q.q3e,{status:'traitee',errorIds:[ids.C17]});
      await S.setAnswer(e,s[3],q.q2d,{status:'non_traitee'});""", [eid, sts, ids, {'q2a': q2a, 'q2d': q2d, 'q3e': q3e}])
    guards = ev(page, """const [e,s,ids,q]=arg; const out=[]; const t=async f=>{try{await f();out.push('ok')}catch(x){out.push(x.message)}};
      await t(()=>A.setAnswer(e,s[4],q.q2d,{status:'traitee',errorIds:['inconnu']}));
      await t(()=>A.setAnswer(e,s[4],q.q2d,{status:'non_evaluee',errorIds:[ids.P16]}));
      await A.setPresence(e,s[5],'absent'); await t(()=>A.setAnswer(e,s[5],q.q2d,{status:'traitee',errorIds:[ids.P16]}));
      return out;""", [eid, sts, ids, {'q2d': q2d}])
    v1 = ev(page, "return await A.G.getGridVersion(arg,1)", eid); answers_before = ev(page, "return (await A.D.getAll('attendance','examId',arg)).map(a=>[a.studentId,a.answers]).sort()", eid)
    record('V01', 'Première correction : version 1 figée ; réponses refusées si erreur inconnue, question non traitée avec erreur, ou élève absent', v1['lockedAt'] and all(x != 'ok' for x in guards), json.dumps(guards, ensure_ascii=False))
    v1_json = json.dumps(v1, sort_keys=True)
    page.goto(BASE + f'#/grille/{eid}/structure'); page.wait_for_selector('#lock-note'); lock_txt = page.inner_text('#lock-note')
    # modification par l'interface : renommer l'erreur P1
    page.goto(BASE + f'#/grille/{eid}/erreurs'); page.wait_for_selector('#errors-table tbody tr[data-code="P1"]')
    page.click('#errors-table tbody tr[data-code="P1"] button[data-act=edit]'); page.wait_for_selector('dialog[open] [name=title]'); fill_dialog(page, title='P1 — base négative : signe oublié'); settle(page)
    vnum = page.get_attribute('#grid-summary', 'data-version')
    ev(page, """const [e,ids,q]=arg; const G=A.G;
      await G.moveError(e,ids.P2,{questionId:q.q2b});
      await G.mergeErrors(e,ids.P4,[ids.P3]);
      await G.removeQuestion(e,q.q2d);
      const g=await G.getCurrentGrid(e); await G.removeCompetence(e,g.competences.find(c=>c.name==='Puissances').id);
      await G.addExercise(e,{title:'Exercice 6 ajouté',points:1});""", [eid, ids, {'q2b': q2b, 'q2d': q2d}])
    vers = ev(page, "return (await A.G.listVersions(arg)).map(v=>[v.version,v.current,!!v.lockedAt])", eid)
    v1_after = json.dumps(ev(page, "return await A.G.getGridVersion(arg,1)", eid), sort_keys=True)
    answers_after = ev(page, "return (await A.D.getAll('attendance','examId',arg)).map(a=>[a.studentId,a.answers]).sort()", eid)
    record('V02', 'Modification après usage (interface + 5 opérations structurelles) : UNE seule nouvelle version (v2), v1 intacte octet pour octet', vnum == '2' and vers == [[2, True, False], [1, False, True]] and v1_json == v1_after and 'version 2' in lock_txt, f'versions={vers}')
    record('V03', 'Toutes les corrections historiques conservées à l’identique après modification de la grille', answers_before == answers_after and len(answers_after) >= 4, f'{sum(len(a[1]) for a in answers_after)} réponses')
    res = ev(page, """const [e,ids]=arg; const out={}; for (const c of ['P1','P2','P3','P16','C17']) { const r=await A.G.resolveError(e,1,ids[c]); out[c]={orig:r.original?.title, cur:r.current?.title, merged:r.mergedInto===ids.P4, exists:r.existsInCurrent, q:r.current?.questionId}; } return out;""", [eid, ids])
    record('V04', 'Chaque erreur d’une ancienne correction reste retrouvable : libellé d’origine intact ; renommée / déplacée / fusionnée / supprimée résolues correctement',
           res['P1']['orig'] == 'P1 — à renseigner' and res['P1']['cur'].startswith('P1 — base négative') and res['P2']['q'] == q2b and res['P3']['merged'] and res['P3']['exists'] and res['P16']['orig'] and not res['P16']['exists'] and res['C17']['exists'], json.dumps(res, ensure_ascii=False)[:300])
    refuse = ev(page, "const [e,ids]=arg; const s=(await A.listStudents(arg[2]))[6]; try { await A.setAnswer(e,s.id,arg[3],{status:'traitee',errorIds:[ids.P16]}); return 'accepté'; } catch(x) { return x.message; }", [eid, ids, cid, q2b])
    ev(page, "const [e,s,q,id]=arg; await A.setAnswer(e,s[6],q,{status:'traitee',errorIds:[id]})", [eid, sts, q2b, ids['P2']])
    a7 = ev(page, "return (await A.getAnswers(arg[0],arg[1]))", [eid, sts[6]]); gv = list(a7.values())[0]['gridVersion']
    ev(page, "await A.G.addCompetence(arg,{name:'Après v2'})", eid)
    vers3 = ev(page, "return (await A.G.listVersions(arg)).map(v=>[v.version,v.current,!!v.lockedAt])", eid)
    record('V05', 'Nouvelle correction après v2 → rattachée à v2 et la fige ; modification suivante → v3 ; erreur supprimée refusée dans la grille courante', gv == 2 and vers3 == [[3, True, False], [2, False, True], [1, False, True]] and 'inconnue' in refuse, f'{vers3} | {refuse}')
    integ = ev(page, "return await A.B.checkIntegrity()")
    record('V06', 'Contrôle d’intégrité global (grilles, références, versions des corrections) sans anomalie', integ == [], str(integ))
    page.goto(BASE + f'#/grille/{eid}/versions'); page.wait_for_selector('#versions details'); n_det = page.locator('#versions details').count(); txt_v = page.text_content('#versions')
    record('V07', 'Écran Versions : historique (3 versions), journal des modifications et différences', n_det == 3 and 'fusion erreurs' in txt_v and 'suppression question' in txt_v, f'{n_det} versions')

    # ---------- Persistance (T11/T12) ----------
    dump1 = ev(page, "return await A.D.dumpAll()")
    page.close(); page = ctx.new_page(); page.on('pageerror', lambda e: errors.append(str(e)))
    page.goto(BASE + f'#/grille/{eid}/erreurs'); page.wait_for_selector('#errors-table tbody tr')
    dump2 = ev(page, "return await A.D.dumpAll()")
    record('P01', 'Fermer / rouvrir : grilles, versions et corrections conservées à l’identique', json.dumps(dump1, sort_keys=True) == json.dumps(dump2, sort_keys=True), f"grilles={len(dump2['grids'])}")

    # ---------- Sauvegarde avec grilles ----------
    page.goto(BASE + '#/sauvegarde'); page.wait_for_selector('#btn-export')
    with page.expect_download() as dl: page.click('#btn-export')
    bk = json.load(open(dl.value.path(), encoding='utf-8'))
    ev(page, "for (const c of await A.listClasses()) await A.archiveClass(c.id); const g=(await A.D.getAll('grids')); await A.D.batch(g.map(x=>['delete','grids',x.id]))")
    page.set_input_files('#file-restore', dl.value.path()); page.wait_for_selector('dialog[open] input'); page.fill('dialog[open] input', 'RESTAURER'); page.click('dialog[open] button.danger'); page.wait_for_selector('.toast:has-text("restaurée")')
    dump3 = ev(page, "const d = await A.D.dumpAll(); delete d.meta; return d")
    d1 = {k: v for k, v in dump1.items() if k != 'meta'}
    record('B01', 'Export/restauration : grilles versionnées et corrections restaurées à l’identique (schéma v2)', json.dumps(d1, sort_keys=True) == json.dumps(dump3, sort_keys=True) and bk['schemaVersion'] == 2 and bk['counts']['grids'] == len(dump1['grids']), json.dumps(bk['counts']))
    tam = json.loads(json.dumps(bk)); tam['data']['grids'][0]['errors'][0]['title'] = 'altéré'
    tf = tempfile.NamedTemporaryFile('w', suffix='.json', delete=False, encoding='utf-8'); json.dump(tam, tf, ensure_ascii=False); tf.close()
    page.set_input_files('#file-restore', tf.name); page.wait_for_selector('.toast.err:has-text("Empreinte")')
    broken = json.loads(json.dumps(bk)); broken['data']['grids'][0]['errors'][0]['questionId'] = 'zzz'
    import hashlib; broken['sha256'] = hashlib.sha256(json.dumps(broken['data'], ensure_ascii=False, separators=(',', ':')).encode()).hexdigest()
    bf = tempfile.NamedTemporaryFile('w', suffix='.json', delete=False, encoding='utf-8'); json.dump(broken, bf, ensure_ascii=False, separators=(',', ':')); bf.close()
    page.set_input_files('#file-restore', bf.name); page.wait_for_selector('.toast.err', timeout=5000)
    record('B02', 'Sauvegarde altérée ou incohérente (référence cassée dans une grille) refusée', page.locator('dialog[open]').count() == 0)

    # ---------- Anonymat : écrans de présences / grille ----------
    names = [n for _, n in EXPECTED]; first = lambda t: [n for n in names if n.split()[0] in t]
    page.goto(BASE + f'#/controle/{eid}'); page.wait_for_selector('#presence-grid .chip'); page.click('#btn-reveal'); page.wait_for_selector('#presence-grid .name')
    shown = bool(first(page.inner_text('#presence-grid')))
    page.click('#btn-grid'); page.wait_for_selector('#grid-view'); on_grid = first(page.inner_text('body'))
    page.goto(BASE + f'#/controle/{eid}'); page.wait_for_selector('#presence-grid .chip'); time.sleep(0.4); after_leave = first(page.inner_text('body')); lbl = page.inner_text('#btn-reveal')
    page.click('#btn-reveal'); page.wait_for_selector('#presence-grid .name'); page.goto(BASE + '#/classes'); page.goto(BASE + f'#/controle/{eid}'); page.wait_for_selector('#presence-grid .chip'); time.sleep(0.4); after_classes = first(page.inner_text('body'))
    page.click('#btn-correction'); page.wait_for_selector('#correction-grid'); in_corr = first(page.inner_text('body')); has_btn = page.locator('#btn-reveal').count()
    record('N01', 'Noms : visibles seulement sur demande dans les présences ; masqués dès qu’on quitte l’écran (grille, classes, correction) ; aucun bouton dans la correction', shown and not on_grid and not after_leave and not after_classes and not in_corr and has_btn == 0 and 'Afficher' in lbl, f'affiché sur demande={shown}, sur grille={len(on_grid)}, après retour={len(after_leave)}, après classes={len(after_classes)}, en correction={len(in_corr)}, bouton en correction={has_btn}, libellé={lbl}')

    # ---------- Chiffrement : primitives préparées ----------
    cr = page.evaluate("""async () => { const V = await import('./js/crypto-vault.js'); const salt = V.newSalt(); const k = await V.deriveKey('code-secret', salt, 100000); const rec = await V.encryptText(k, 'ايت بجغي  فاطمة الزهراء', 'student-1');
      const ok = await V.decryptText(k, rec, 'student-1'); const k2 = await V.deriveKey('mauvais', salt, 100000); const t = async f => { try { await f(); return 'ouvert'; } catch { return 'refusé'; } };
      const tampered = { ...rec, ct: rec.ct.slice(0, -4) + (rec.ct.endsWith('AAAA') ? 'BBBB' : 'AAAA') };
      return { ok, plainInCt: rec.ct.includes('ايت'), wrongKey: await t(() => V.decryptText(k2, rec, 'student-1')), wrongAad: await t(() => V.decryptText(k, rec, 'student-2')), tamper: await t(() => V.decryptText(k, tampered, 'student-1')) }; }""")
    record('C01', 'Primitives de chiffrement préparées (AES-GCM + PBKDF2) : aller-retour exact ; mauvais code, mauvais élève, donnée altérée refusés', cr['ok'] == 'ايت بجغي  فاطمة الزهراء' and not cr['plainInCt'] and cr['wrongKey'] == cr['wrongAad'] == cr['tamper'] == 'refusé', json.dumps(cr, ensure_ascii=False))

    # ---------- Hors ligne ----------
    page.goto(BASE + f'#/grille/{eid}/erreurs'); page.wait_for_selector('#errors-table tbody tr'); page.evaluate("navigator.serviceWorker.ready.then(()=>1)"); time.sleep(1.2)
    if not page.evaluate("!!navigator.serviceWorker.controller"): page.reload(); page.wait_for_selector('#errors-table tbody tr')
    ctrl = page.evaluate("!!navigator.serviceWorker.controller")
    ctx.set_offline(True)
    page.reload(); page.wait_for_selector('#errors-table tbody tr', timeout=8000)
    page.click('#btn-add-error'); page.wait_for_selector('dialog[open] [name=title]'); fill_dialog(page, code='OFF1', title='Erreur saisie hors ligne', questionId=option_value(page, 'dialog[open] [name=questionId]', '2.1') if False else page.eval_on_selector('dialog[open] [name=questionId]', 's=>s.options[0].value'))
    page.wait_for_selector('#errors-table tbody tr[data-code="OFF1"]')
    page.goto(BASE + f'#/classe/{cid}'); page.wait_for_selector('#btn-pilot'); n_ex_before = ev(page, "return (await A.D.getAll('exams')).length")
    page.click('#btn-pilot'); page.wait_for_selector('#grid-view'); off_pilot = ev(page, "const ex=(await A.D.getAll('exams')).sort((a,b)=>b.createdAt.localeCompare(a.createdAt))[0]; return (await A.G.getCurrentGrid(ex.id)).errors.length")
    ctx.set_offline(False)
    persisted = ev(page, "return (await A.G.getCurrentGrid(arg)).errors.some(e=>e.code==='OFF1')", eid)
    record('T15b', 'Hors ligne : rechargement de la grille, ajout d’une erreur, chargement de la grille pilote (64 erreurs)', ctrl and persisted and off_pilot == 64, f'SW actif={ctrl}')

    # ---------- Mobile ----------
    m = browser.new_context(viewport={'width': 375, 'height': 667}, device_scale_factor=2, has_touch=True, is_mobile=True, locale='fr-FR', bypass_csp=True)
    mp = m.new_page(); mp.goto(BASE); mp.wait_for_selector('html[data-ready="1"]'); mp.fill('#new-class', 'Mobile'); mp.click('#btn-add-class'); mp.wait_for_selector('#btn-pilot'); mp.tap('#btn-pilot'); mp.wait_for_selector('#grid-view'); me = mp.url.split('/grille/')[1]
    ov = {}; small = {}
    for tab in ('structure', 'competences', 'erreurs', 'versions'):
        mp.goto(BASE + f'#/grille/{me}/{tab}'); mp.wait_for_selector(f'#tab-{tab}.active'); time.sleep(0.4)
        ov[tab] = mp.evaluate('document.documentElement.scrollWidth - window.innerWidth')
        small[tab] = mp.evaluate("[...document.querySelectorAll('#grid-view .btn:not(.small), #grid-view .tabs a, #grid-view select, #grid-view input[type=text]')].filter(e=>e.getBoundingClientRect().height>0 && e.getBoundingClientRect().height<44).length")
        mp.screenshot(path=f'{HERE}/shot-grille-{tab}-mobile.png')
    mp.goto(BASE + f'#/grille/{me}/erreurs'); mp.wait_for_selector('#btn-add-error'); mp.tap('#btn-add-error'); mp.wait_for_selector('dialog[open] [name=title]'); dlg_fit = mp.evaluate("(()=>{const r=document.querySelector('dialog[open]').getBoundingClientRect(); return r.width<=window.innerWidth && r.height<=window.innerHeight})()"); mp.screenshot(path=f'{HERE}/shot-dialog-mobile.png')
    record('T16b', 'Grille sur téléphone 375 px : 4 onglets sans défilement horizontal de la page, cibles principales ≥ 44 px, formulaire contenu dans l’écran', all(v <= 0 for v in ov.values()) and all(v == 0 for v in small.values()) and dlg_fit, f'débordements={ov}, petites cibles={small}')
    m.close()

    # ---------- CSP réelle ----------
    c3 = browser.new_context(locale='fr-FR'); p3 = c3.new_page(); msgs = []
    p3.on('console', lambda x: msgs.append(x.text) if ('Content Security' in x.text or 'Refused' in x.text) else None); p3.on('pageerror', lambda e: msgs.append(str(e)))
    p3.goto(BASE); p3.wait_for_selector('html[data-ready="1"]'); p3.fill('#new-class', 'CSP'); p3.click('#btn-add-class'); p3.wait_for_selector('#btn-pilot'); p3.click('#btn-pilot'); p3.wait_for_selector('#grid-view'); ce = p3.url.split('/grille/')[1]
    for tab in ('competences', 'erreurs', 'versions', 'structure'): p3.goto(BASE + f'#/grille/{ce}/{tab}'); p3.wait_for_selector(f'#tab-{tab}.active')
    p3.click('#btn-add-exercise'); p3.wait_for_selector('dialog[open]'); csp_ok = p3.locator('dialog[open] [name=title]').count() == 1
    record('E02b', 'Grille et formulaires fonctionnent sous la CSP stricte (aucun script inline ni eval)', csp_ok and not msgs, '; '.join(msgs[:2])); c3.close()

    record('E01', 'Aucune erreur JavaScript inattendue pendant les tests', not [e for e in errors if not any(x in e for x in ('Failed to load resource', 'ERR_INTERNET_DISCONNECTED', 'inconnue', 'inconnu', 'Élève absent', 'ne peut pas porter', 'Empreinte', 'Incohérences', 'Modèle incohérent', 'Colonnes'))], '; '.join(errors[:3]))
    browser.close()

# ---------- Migration LOT 1 → LOT 2 (base v1 réelle) + restauration d'une sauvegarde LOT 1 ----------
mig = '/tmp/mig'; shutil.rmtree(mig, ignore_errors=True); shutil.copytree('/tmp/lot1', mig)
srv = subprocess.Popen(['python3', '-m', 'http.server', '8766'], cwd=mig, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(1)
MB = 'http://localhost:8766/'
try:
    with sync_playwright() as p:
        b = p.chromium.launch(); c = b.new_context(locale='fr-FR', accept_downloads=True, bypass_csp=True); pg = c.new_page()
        pg.goto(MB); pg.wait_for_selector('html[data-ready="1"]'); pg.fill('#new-class', 'Ancienne'); pg.click('#btn-add-class'); pg.wait_for_selector('#lbl-import')
        pg.set_input_files('#file-import', XLSX); pg.wait_for_selector('dialog[open] #imp-count'); pg.click('dialog[open] button.primary'); pg.wait_for_function("document.querySelectorAll('#students-table tbody tr').length===39")
        pg.fill('#new-exam', 'Contrôle ancien'); pg.click('#btn-add-exam'); pg.wait_for_selector('#presence-grid .chip'); pg.click('#presence-grid .chip[data-number="3"]'); pg.wait_for_selector('.chip[data-number="3"].absent')
        v_old = pg.evaluate("new Promise(r=>{const q=indexedDB.open('diagnostic-maths'); q.onsuccess=()=>{const v=q.result.version; q.result.close(); r(v)}})")
        pg.goto(MB + '#/sauvegarde'); pg.wait_for_selector('#btn-export')
        with pg.expect_download() as dl: pg.click('#btn-export')
        old_backup = dl.value.path(); old_b = json.load(open(old_backup, encoding='utf-8'))
        # mise à jour du code (mêmes fichiers servis)
        for d in ('js', 'css', 'icons', 'data'): shutil.rmtree(f'{mig}/{d}', ignore_errors=True); shutil.copytree(f'{ROOT}/{d}', f'{mig}/{d}')
        for f in ('index.html', 'sw.js', 'manifest.webmanifest'): shutil.copy(f'{ROOT}/{f}', f'{mig}/{f}')
        pg.reload(); pg.wait_for_selector('html[data-ready="1"]')
        for _ in range(40):   # attendre que le nouveau service worker ait remplacé l'ancien cache (mise à jour réelle d'un utilisateur)
            if 'diag-maths-v1-lot1' not in pg.evaluate("caches.keys()"): break
            time.sleep(0.25)
        pg.reload(); pg.wait_for_selector('html[data-ready="1"]'); time.sleep(0.5)
        v_new = pg.evaluate("new Promise(r=>{const q=indexedDB.open('diagnostic-maths'); q.onsuccess=()=>{const v=q.result.version; const s=[...q.result.objectStoreNames]; q.result.close(); r([v,s])}})")
        newcode = pg.evaluate("import('./js/grid.js').then(()=>true).catch(()=>false)")
        cnt = ev(pg, "const d = await A.D.dumpAll(); return {classes:d.classes.length, students:d.students.length, ident:d.identities.length, exams:d.exams.length, att:d.attendance.length, abs:d.attendance.filter(a=>a.presence==='absent').length}")
        exid = ev(pg, "return (await A.D.getAll('exams'))[0].id")
        pg.goto(MB + f'#/grille/{exid}/structure'); pg.wait_for_selector('#grid-summary'); sm = pg.inner_text('#grid-summary')
        ev(pg, "await A.G.addCompetence(arg,{name:'Test migration'})", exid)
        pg.goto(MB + '#/classes'); pg.wait_for_selector('.card'); names_ok = ev(pg, "const c=(await A.listClasses())[0]; const s=await A.listStudentsWithIdentity(c.id); return s.length===39 && s[3].name===arg", EXPECTED[3][1])
        record('G01', 'Migration d’une base LOT 1 (v1) vers LOT 2 (v2) : données intactes, nouveau magasin créé, contrôle ancien doté d’une grille vide', v_old == 1 and v_new[0] == 2 and 'grids' in v_new[1] and newcode and cnt == {'classes': 1, 'students': 39, 'ident': 39, 'exams': 1, 'att': 1, 'abs': 1} and 'Version 1' in sm and ' 0 erreur' in sm and names_ok, f'{v_old}→{v_new[0]} {cnt}')
        # restauration d'une sauvegarde LOT 1 dans l'application LOT 2
        ev(pg, "for (const c of await A.listClasses()) await A.archiveClass(c.id)")
        pg.goto(MB + '#/sauvegarde'); pg.wait_for_selector('#file-restore'); pg.set_input_files('#file-restore', old_backup); pg.wait_for_selector('dialog[open] input'); pg.fill('dialog[open] input', 'RESTAURER'); pg.click('dialog[open] button.danger'); pg.wait_for_selector('.toast:has-text("restaurée")')
        after = ev(pg, "const d=await A.D.dumpAll(); return {classes:d.classes.filter(c=>!c.deletedAt).length, students:d.students.length, grids:d.grids.length, integ:await A.B.checkIntegrity()}")
        pg.goto(MB + f'#/grille/{exid}/structure'); pg.wait_for_selector('#grid-summary'); ok_lazy = 'Version 1' in pg.inner_text('#grid-summary')
        record('G02', 'Une sauvegarde du LOT 1 (schéma v1) se restaure dans le LOT 2 ; la grille manquante est recréée à l’ouverture', old_b['schemaVersion'] == 1 and after['classes'] == 1 and after['students'] == 39 and after['integ'] == [] and ok_lazy, json.dumps(after))
        b.close()
finally:
    srv.terminate()

json.dump(results, open(f'{HERE}/results_lot2.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
failed = [r for r in results if not r['ok']]; print(f"\n{len(results)-len(failed)}/{len(results)} réussis"); sys.exit(1 if failed else 0)
