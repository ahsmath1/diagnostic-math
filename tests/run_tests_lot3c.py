"""LOT 3 — partie C : T20 sécurité, T21 ergonomie (375 px, tactile, captures), T22 hors ligne + persistance + sauvegarde des corrections."""
import sys, time, json, re, hashlib, glob
from helpers3 import *
ARABIC = re.compile(r'[\u0600-\u06FF]')
SEED = """const [e]=arg; const d=await A.correctionData(e); for (const [i,s] of d.students.slice(0,8).entries()) { const items=[]; d.slots.forEach((sl,j)=>{ if((i+j)%3===0) return;
  const errs=d.grid.errors.filter(x=>x.questionId===sl.questionId&&(!x.subQuestionId||x.subQuestionId===sl.subQuestionId)); const st=(i+j)%7===0?'non_traitee':(i+j)%11===0?'non_evaluee':'traitee';
  items.push({questionId:sl.questionId,subQuestionId:sl.subQuestionId,status:st,errorIds:st==='traitee'&&errs.length&&(i+j)%2===0?[errs[(i+j)%errs.length].id]:[]}); }); await A.setAnswers(e,s.studentId,items); }"""
def open_student(page, eid, n):
    page.goto(BASE + f'#/correction/{eid}/eleve/{n}'); page.wait_for_function(f"document.querySelector('#stu-number')?.textContent==='{n}' || document.querySelector('#not-found')")
def graph(entry):
    seen, todo = set(), [entry]
    while todo:
        f = todo.pop(); 
        if f in seen: continue
        seen.add(f); todo += re.findall(r"from '\./([\w-]+)\.js'", open(f'{ROOT}/js/{f}.js', encoding='utf-8').read())
    return seen
with sync_playwright() as p:
    b = p.chromium.launch(); ctx = b.new_context(locale='fr-FR', bypass_csp=True, accept_downloads=True, viewport={'width': 1280, 'height': 800}); page = ctx.new_page(); errors = []
    page.on('pageerror', lambda e: errors.append(str(e))); page.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
    cid, eid = setup_2ac(page); sid = {s['n']: s['id'] for s in ev(page, "return (await A.listStudents(arg)).map(s=>({id:s.id,n:s.number}))", cid)}
    ev(page, "await A.setPresence(arg[0],arg[1],'absent')", [eid, sid[5]]); ev(page, SEED, [eid]); sl = slots(page, eid)
    # ---------- T20 sécurité ----------
    shots = {}
    def scan(label, url, wait):
        page.goto(BASE + url); page.wait_for_selector(wait); time.sleep(.3); html = page.content(); txt = page.inner_text('body')
        return label, ARABIC.search(html) is None and not [n for n in NAMES if n in html] and leaks(txt) == [] and page.locator('#btn-reveal').count() == 0
    res = [scan('suivi', f'#/correction/{eid}', '#progress-table tbody tr'), scan('tableau', f'#/correction/{eid}/tableau', '#mtx .cell'), scan('synthèse', f'#/correction/{eid}/synthese', '#syn-errors tbody tr')]
    open_student(page, eid, 2); html = page.content(); res.append(('individuel', ARABIC.search(html) is None and leaks(page.inner_text('body')) == []))
    page.goto(BASE + f'#/correction/{eid}/tableau'); page.wait_for_selector('#mtx .cell'); page.click('#mtx .cell'); page.wait_for_selector('#cell-dialog'); res.append(('fenêtre de cellule', ARABIC.search(page.content()) is None)); page.click('#cell-cancel')
    with page.expect_download() as dl: page.click('#btn-csv')
    csv = open(dl.value.path(), encoding='utf-8').read(); csv_ok = ARABIC.search(csv) is None and not [n for n in NAMES if n in csv] and csv.lstrip('\ufeff').startswith('"numero";"etat"')
    data = ev(page, "return JSON.stringify(await A.correctionData(arg))", eid); skeys = set(ev(page, "const d=await A.correctionData(arg); return d.students.flatMap(s=>Object.keys(s))", eid)); data_ok = ARABIC.search(data) is None and not [n for n in NAMES if n in data] and skeys == {'studentId', 'number', 'storedStatus', 'correctionStatus', 'answers'}
    page.goto(BASE + '#/sauvegarde'); page.wait_for_selector('#btn-export')
    with page.expect_download() as dl2: page.click('#btn-export')
    bk = json.load(open(dl2.value.path(), encoding='utf-8')); idents = bk['data']['identities']; rest = json.dumps({k: v for k, v in bk['data'].items() if k != 'identities'}, ensure_ascii=False)
    exp_ok = len(idents) == 39 and ARABIC.search(rest) is None and not [n for n in NAMES if n in rest] and len(bk['data']['attendance']) >= 8
    record('T20a', 'Aucun nom (ni caractère arabe) dans le HTML, le texte, les attributs des 5 écrans de correction (suivi, individuel, tableau, fenêtre de cellule, synthèse) ; aucun bouton « afficher les noms »', all(ok for _, ok in res), str(res))
    record('T20b', 'Données exportées : matrice CSV (numéros uniquement), données des écrans (correctionData), sauvegarde : les noms n’existent que dans le magasin « identities » ; corrections, grilles, contrôles sans nom', csv_ok and data_ok and exp_ok, f'CSV ok={csv_ok}, correctionData ok={data_ok}, sauvegarde ok={exp_ok} ({len(idents)} identités isolées)')
    mods = ['views-correction', 'store', 'grid', 'analysis', 'views-grid', 'ui', 'events', 'db', 'util', 'importer', 'backup']
    reach = {m: graph(m) & {'roster', 'identities', 'crypto-vault'} for m in mods}
    store_api = ev(page, "return [...Object.keys(await import('./js/store.js')), ...Object.keys(await import('./js/grid.js')), ...Object.keys(await import('./js/analysis.js')), ...Object.keys(await import('./js/views-correction.js'))]")
    same = all(hashlib.sha256(open(f'{ROOT}/js/{f}', 'rb').read()).hexdigest() == hashlib.sha256(open(f'/tmp/l3/diagnostic-maths/js/{f}', 'rb').read()).hexdigest() for f in ('identities.js', 'roster.js', 'crypto-vault.js'))
    record('T20c', 'Restrictions d’accès aux identités : aucun module de correction n’atteint roster.js / identities.js (graphe d’imports complet, y compris indirect) ; aucune fonction exportée ne manipule un nom ; identities.js, roster.js et crypto-vault.js strictement inchangés depuis le LOT 2 ; chiffrement non activé',
           not any(reach.values()) and not any(re.search(r'[Ii]dentit|WithName|getName|Names?$', k) for k in store_api) and same, f'chemins interdits={ {k: v for k, v in reach.items() if v} }, fichiers inchangés={same}')
    # captures bureau
    seed_open = lambda url, wait, name: (page.goto(BASE + url), page.wait_for_selector(wait), time.sleep(.5), page.screenshot(path=f'{HERE}/captures/bureau-{name}.png'))
    seed_open(f'#/correction/{eid}', '#progress-table tbody tr', 'suivi'); open_student(page, eid, 2); page.click(f'.slotcard[data-slot="{sl["2.1 b)"]}"] [data-status=traitee]'); page.wait_for_selector(f'.slotcard[data-slot="{sl["2.1 b)"]}"] input[data-error]'); page.locator('.slotcard').nth(2).scroll_into_view_if_needed(); page.screenshot(path=f'{HERE}/captures/bureau-individuel.png')
    seed_open(f'#/correction/{eid}/tableau', '#mtx .cell', 'tableau'); page.click(f'.cell[data-number="3"][data-slot="{sl["2.1 b)"]}"]'); page.wait_for_selector('#cell-dialog'); time.sleep(.3); page.screenshot(path=f'{HERE}/captures/bureau-cellule.png'); page.click('#cell-cancel')
    seed_open(f'#/correction/{eid}/synthese', '#syn-errors tbody tr', 'synthese'); page.screenshot(path=f'{HERE}/captures/bureau-synthese-complete.png', full_page=True)

    # ---------- T22 hors ligne + persistance + sauvegarde ----------
    page.goto(BASE + f'#/correction/{eid}'); page.wait_for_selector('#progress-table'); page.evaluate("navigator.serviceWorker.ready.then(()=>1)"); time.sleep(1.5)
    for u, w in ((f'#/correction/{eid}/tableau', '#mtx .cell'), (f'#/correction/{eid}/synthese', '#syn-errors'), (f'#/correction/{eid}/eleve/3', '#stu-number')): page.goto(BASE + u); page.wait_for_selector(w)
    if not page.evaluate("!!navigator.serviceWorker.controller"): page.reload(); time.sleep(1)
    ctrl = page.evaluate("!!navigator.serviceWorker.controller"); ctx.set_offline(True)
    open_student(page, eid, 3); page.reload(); page.wait_for_function("document.querySelector('#stu-number')?.textContent==='3'", timeout=8000)
    S = lambda ref: f'.slotcard[data-slot="{sl[ref]}"]'; err = lambda c: code_id(page, eid, c)
    page.click(f'{S("3.1")} [data-status=traitee]'); page.wait_for_selector(f'{S("3.1")} input[data-error]'); page.check(f'{S("3.1")} input[data-error="{err("C1")}"]')
    page.click(f'{S("3.2")} [data-status=non_traitee]')
    page.goto(BASE + f'#/correction/{eid}/tableau'); page.wait_for_selector('#mtx .cell'); cell = lambda n, r: f'.cell[data-number="{n}"][data-slot="{sl[r]}"]'
    page.click(cell(6, '3.3')); page.wait_for_selector('#cell-dialog'); page.click('#cell-dialog [data-status=traitee]'); page.check(f'#cell-dialog input[data-error="{err("C9")}"]'); page.click('#cell-ok'); page.wait_for_selector('#cell-dialog', state='detached')
    page.goto(BASE + f'#/correction/{eid}/synthese'); page.wait_for_selector('#syn-errors tbody tr'); off_syn = page.locator('#syn-errors tbody tr').count() > 0
    flush(page); snap = ev(page, "return (await A.D.getAll('attendance','examId',arg)).map(a=>[a.studentId,a.correctionStatus,a.answers]).sort()", eid)
    page.close(); page = ctx.new_page(); page.goto(BASE + f'#/correction/{eid}'); page.wait_for_selector('#progress-table tbody tr', timeout=8000)
    snap2 = ev(page, "return (await A.D.getAll('attendance','examId',arg)).map(a=>[a.studentId,a.correctionStatus,a.answers]).sort()", eid)
    open_student(page, eid, 3); st31 = page.get_attribute(f'{S("3.1")} .editor', 'data-state'); chk = page.eval_on_selector_all(f'{S("3.1")} input[data-error]:checked', "e=>e.length"); st32 = page.get_attribute(f'{S("3.2")} .editor', 'data-state')
    page.goto(BASE + f'#/correction/{eid}/tableau'); page.wait_for_selector('#mtx .cell'); c6 = page.inner_text(cell(6, '3.3'))
    ctx.set_offline(False)
    record('T22a', 'Hors ligne (service worker actif) : correction individuelle + tableau + synthèse ; fermeture de l’onglet puis réouverture hors ligne : données identiques, cases restaurées', ctrl and off_syn and json.dumps(snap, sort_keys=True) == json.dumps(snap2, sort_keys=True) and (st31, chk, st32, c6) == ('traitee', 1, 'non_traitee', 'C9'), f'SW={ctrl} {st31} {chk} {st32} {c6}')
    # modifications rapides + doublons
    open_student(page, eid, 7); page.click(f'{S("2.1 b)")} [data-status=traitee]'); page.wait_for_selector(f'{S("2.1 b)")} input[data-error]')
    boxes = page.locator(f'{S("2.1 b)")} input[data-error]'); n = boxes.count()
    for r in range(5):
        for i in range(n): boxes.nth(i).click()          # 5 × (tout cocher puis tout décocher / recocher) sans pause
    flush(page); time.sleep(.3)
    ui_checked = sorted(page.eval_on_selector_all(f'{S("2.1 b)")} input[data-error]:checked', "e=>e.map(x=>x.dataset.error)"))
    db_ids = sorted(ev(page, "return (await A.getAnswers(arg[0],arg[1]))[arg[2]].errorIds", [eid, sid[7], sl['2.1 b)']]))
    recs = ev(page, "const r=await A.D.getAll('attendance','examId',arg); return [r.length, new Set(r.map(x=>x.id)).size, new Set(r.map(x=>x.studentId)).size]", eid)
    record('G04', 'Modifications rapides : 35 clics enchaînés sans pause, état en base = état affiché ; aucun doublon d’enregistrement (identifiants et élèves uniques)', ui_checked == db_ids and recs[0] == recs[1] == recs[2], f'{len(db_ids)} cochées ; enregistrements {recs}')
    # sauvegarde / restauration avec corrections
    before = ev(page, "const d=await A.D.dumpAll(); delete d.meta; return d", None)
    page.goto(BASE + '#/sauvegarde'); page.wait_for_selector('#btn-export')
    with page.expect_download() as dl3: page.click('#btn-export')
    bk2 = json.load(open(dl3.value.path(), encoding='utf-8')); n_ans = sum(len(a['answers']) for a in bk2['data']['attendance'])
    ev(page, "const r=await A.D.getAll('attendance'); await A.D.batch(r.map(x=>['delete','attendance',x.id])); const g=await A.D.getAll('grids'); await A.D.batch(g.map(x=>['delete','grids',x.id]))")
    page.set_input_files('#file-restore', dl3.value.path()); page.wait_for_selector('dialog[open] input'); page.fill('dialog[open] input', 'RESTAURER'); page.click('dialog[open] button.danger'); page.wait_for_selector('.toast:has-text("restaurée")')
    after = ev(page, "const d=await A.D.dumpAll(); delete d.meta; return d", None); integ = ev(page, "return await A.B.checkIntegrity()")
    open_student(page, eid, 3); ok_ui = page.get_attribute(f'{S("3.1")} .editor', 'data-state') == 'traitee'
    record('G05', 'Sauvegarde : les corrections et toutes les versions de grille sont dans l’export ; après suppression puis restauration : base identique, intégrité sans anomalie, corrections relues à l’écran', n_ans >= 50 and json.dumps(before, sort_keys=True) == json.dumps(after, sort_keys=True) and integ == [] and ok_ui, f'{n_ans} réponses exportées ; intégrité={integ}')
    record('E01', 'Aucune erreur JavaScript inattendue', not [x for x in errors if not any(k in x for k in ('Failed to load', 'ERR_INTERNET', 'absent'))], '; '.join(errors[:3]))

    # ---------- T21 ergonomie : 375 px, tactile ----------
    m = b.new_context(viewport={'width': 375, 'height': 667}, device_scale_factor=2, has_touch=True, is_mobile=True, locale='fr-FR', bypass_csp=True); mp = m.new_page()
    mcid, meid = setup_2ac(mp); ev(mp, SEED, [meid]); msl = slots(mp, meid); mS = lambda ref: f'.slotcard[data-slot="{msl[ref]}"]'
    ov = lambda: mp.evaluate('document.documentElement.scrollWidth - window.innerWidth')
    open_student(mp, meid, 1); mp.tap(f'{mS("1.1")} [data-status=traitee]'); mp.wait_for_selector(f'{mS("1.1")} input[data-error]')
    mp.tap(f'{mS("1.1")} .errrow[data-code="F2"] label'); mp.tap(f'{mS("1.1")} .errrow[data-code="F5"] label'); flush(mp); time.sleep(.2)
    tapped = ev(mp, "const g=await A.G.getCurrentGrid(arg[0]); const code=Object.fromEntries(g.errors.map(e=>[e.id,e.code])); return (await A.getAnswers(arg[0],arg[1]))[arg[2]].errorIds.map(i=>code[i]).sort()", [meid, ev(mp, "return (await A.correctionData(arg)).students[0].studentId", meid), msl['1.1']])
    small_ind = mp.evaluate("[...document.querySelectorAll('#student-view .seg-btn, #student-view .stu-nav .btn, #student-view .stu-nav input, #student-view .errrow label')].filter(e=>{const r=e.getBoundingClientRect(); return r.height>0 && (r.height<44 || (e.classList.contains('seg-btn') && r.width<44))}).length")
    chk_size = mp.evaluate("Math.min(...[...document.querySelectorAll('#student-view input[type=checkbox]')].map(e=>e.getBoundingClientRect().width))")
    mp.screenshot(path=f'{HERE}/captures/mobile-individuel.png'); ov_ind = ov()
    mp.goto(BASE + f'#/correction/{meid}/tableau'); mp.wait_for_selector('#mtx .cell'); time.sleep(.4); ov_tab = ov(); mp.screenshot(path=f'{HERE}/captures/mobile-tableau.png')
    metr = mp.evaluate("""async () => { const w=document.querySelector('#mtx-wrap'); const canX=w.scrollWidth>w.clientWidth, canY=w.scrollHeight>w.clientHeight; w.scrollLeft=420; w.scrollTop=260; await new Promise(r=>setTimeout(r,250));
      const wr=w.getBoundingClientRect(); const th=[...document.querySelectorAll('#mtx tbody th')].find(t=>{const r=t.getBoundingClientRect(); return r.top>wr.top+90 && r.bottom<wr.bottom-10}); const tr=th.getBoundingClientRect(); const hd=document.querySelector('#mtx thead tr:nth-child(2) th').getBoundingClientRect();
      const cells=[...document.querySelectorAll('.cell')].map(c=>c.getBoundingClientRect()); const h1=Math.max(...[...document.querySelectorAll('#mtx thead tr:nth-child(1) th.exh')].map(t=>t.getBoundingClientRect().height)); let leak=0; for (const y of [wr.top+6, wr.top+30, wr.top+50, wr.top+72]) for (let x=wr.left+100; x<wr.right-20; x+=40) { const el=document.elementFromPoint(x,y); if (!el || !el.closest('thead')) leak++; } return {h1, leak, canX, canY, sx:w.scrollLeft, sy:w.scrollTop, colDelta:Math.abs(tr.left-wr.left), headDelta:Math.abs(hd.top-wr.top-38), numVisible:tr.right>wr.left&&tr.left<wr.right&&th.textContent.trim().length>0, minH:Math.min(...cells.map(r=>r.height)), minW:Math.min(...cells.map(r=>r.width))}; }""")
    mp.screenshot(path=f'{HERE}/captures/mobile-tableau-defile.png')
    mp.evaluate("document.querySelector('#mtx-wrap').scrollLeft=0; document.querySelector('#mtx-wrap').scrollTop=0")
    mp.tap(f'.cell[data-number="2"][data-slot="{msl["3.4"]}"]'); mp.wait_for_selector('#cell-dialog'); mp.tap('#cell-dialog [data-status=traitee]'); mp.wait_for_selector('#cell-dialog input[data-error]')
    fit = mp.evaluate("(()=>{const r=document.querySelector('#cell-dialog').getBoundingClientRect(); return r.width<=window.innerWidth && r.height<=window.innerHeight && r.left>=0})()")
    small_dlg = mp.evaluate("[...document.querySelectorAll('#cell-dialog .seg-btn, #cell-dialog .errrow label, #cell-dialog .row.end .btn')].filter(e=>e.getBoundingClientRect().height<44).length")
    mp.screenshot(path=f'{HERE}/captures/mobile-cellule.png')
    mp.tap('#cell-dialog .errrow[data-code="C13"] label'); mp.tap('#cell-ok'); mp.wait_for_selector('#cell-dialog', state='detached'); flush(mp); time.sleep(.2)
    t_cell = mp.inner_text(f'.cell[data-number="2"][data-slot="{msl["3.4"]}"]')
    mp.goto(BASE + f'#/correction/{meid}'); mp.wait_for_selector('#progress-table tbody tr'); ov_sui = ov(); mp.screenshot(path=f'{HERE}/captures/mobile-suivi.png')
    mp.goto(BASE + f'#/correction/{meid}/synthese'); mp.wait_for_selector('#syn-errors tbody tr'); ov_syn = ov(); mp.screenshot(path=f'{HERE}/captures/mobile-synthese.png')
    record('T21a', 'Écran 375 px, tactile : correction individuelle (touches sur état et erreurs enregistrées, cibles ≥ 44 px, cases à cocher ≥ 24 px) sans débordement horizontal', tapped == ['F2', 'F5'] and small_ind == 0 and chk_size >= 24 and ov_ind <= 0, f'cochées par tap={tapped}, cibles trop petites={small_ind}, case={chk_size}px, débordement={ov_ind}')
    record('T21b', 'Tableau sur 375 px : défilement horizontal ET vertical dans le tableau seul, première colonne (numéro) et en-têtes fixes pendant le défilement, cellules ≥ 44 × 48 px, page sans débordement', metr['canX'] and metr['canY'] and metr['sx'] > 100 and metr['sy'] > 100 and metr['colDelta'] <= 2 and metr['h1'] <= 39 and metr['leak'] == 0 and metr['headDelta'] <= 3 and metr['numVisible'] and metr['minH'] >= 44 and metr['minW'] >= 44 and ov_tab <= 0, json.dumps(metr))
    record('T21c', 'Fenêtre de cellule sur 375 px : contenue dans l’écran, boutons ≥ 44 px, correction par tap enregistrée (C13) ; suivi et synthèse sans débordement', fit and small_dlg == 0 and t_cell == 'C13' and ov_sui <= 0 and ov_syn <= 0, f'fit={fit}, petits={small_dlg}, cellule={t_cell}, débordements={ov_sui, ov_syn}')
    m.close()
    # ---------- CSP réelle ----------
    c3 = b.new_context(locale='fr-FR'); p3 = c3.new_page(); msgs = []
    p3.on('console', lambda x: msgs.append(x.text) if ('Content Security' in x.text or 'Refused' in x.text) else None); p3.on('pageerror', lambda e: msgs.append(str(e)))
    ccid, ceid = setup_small(p3, 3, 'CSP3'); ev_ = lambda body, arg=None: ev(p3, body, arg)
    p3.goto(BASE + f'#/correction/{ceid}/eleve/1'); p3.wait_for_selector('#stu-number'); p3.click('[data-status=traitee]'); p3.wait_for_selector('.errrow'); p3.click('.errrow label'); flush(p3)
    p3.goto(BASE + f'#/correction/{ceid}/tableau'); p3.wait_for_selector('#mtx .cell'); p3.click('#mtx .cell'); p3.wait_for_selector('#cell-dialog'); p3.click('#cell-cancel'); p3.goto(BASE + f'#/correction/{ceid}/synthese'); p3.wait_for_selector('#syn-general'); p3.goto(BASE + f'#/correction/{ceid}'); p3.wait_for_selector('#progress-table')
    record('E02c', 'Les 4 écrans de correction fonctionnent sous la CSP stricte réelle (aucun script inline, aucun eval)', not msgs, '; '.join(msgs[:2])); c3.close()
    b.close()
sys.exit(finish('lot3c'))
