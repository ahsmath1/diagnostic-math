"""Tests LOT 1 — exécutés dans un vrai Chromium (Playwright) contre l'application servie en HTTP local."""
import json, sys, time, tempfile, os
from playwright.sync_api import sync_playwright, expect

BASE = os.environ.get('BASE', 'http://localhost:8765/')
HERE = os.path.dirname(os.path.abspath(__file__))
EXPECTED = json.load(open(f'{HERE}/expected-students.json', encoding='utf-8'))
XLSX = f'{HERE}/2AC-noms.xlsx'
results = []

def record(tid, label, ok, detail=''):
    results.append({'id': tid, 'label': label, 'ok': bool(ok), 'detail': detail})
    print(('PASS' if ok else 'FAIL'), tid, label, ('— ' + detail) if detail else '', flush=True)

def js(page, code, *args):
    return page.evaluate(code, *args) if args else page.evaluate(code)

LIST_JS = """async (cid) => { const S = ({...await import('./js/store.js'), ...await import('./js/roster.js')}); return await S.listStudentsWithIdentity(cid); }"""

with sync_playwright() as p:
    browser = p.chromium.launch()
    ctx = browser.new_context(locale='fr-FR', accept_downloads=True, bypass_csp=True)  # bypass uniquement pour les attentes Playwright (eval) ; E02 teste la CSP réelle
    page = ctx.new_page()
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
    page.goto(BASE); page.wait_for_selector('html[data-ready="1"]')

    # --- Création de la classe + T01 import ---
    page.fill('#new-class', '2AC'); page.click('#btn-add-class')
    page.wait_for_selector('#lbl-import')
    cid = page.url.split('/classe/')[1]
    page.set_input_files('#file-import', XLSX)
    page.wait_for_selector('dialog[open] #imp-count')
    imp_count = page.inner_text('#imp-count')
    page.click('dialog[open] button.primary')
    page.wait_for_function("document.querySelectorAll('#students-table tbody tr').length === 39", timeout=10000)
    rows = js(page, LIST_JS, cid)
    record('T01', 'Importer les 39 élèves du fichier fourni', imp_count == '39' and len(rows) == 39 and [r['number'] for r in rows] == list(range(1, 40)), f'aperçu={imp_count}, en base={len(rows)}')

    # --- T02 noms arabes exacts (octet par octet, espaces doubles inclus) ---
    got = [[r['number'], r['name']] for r in rows]
    exact = got == EXPECTED
    dom4 = page.inner_text('#students-table tbody tr[data-number="4"] .name')
    has_double = '  ' in EXPECTED[3][1] and '  ' in got[3][1]
    record('T02', 'Noms arabes identiques au fichier Excel (comparaison exacte)', exact and dom4 == EXPECTED[3][1], f'39/39 identiques={exact}; espaces doubles conservés={has_double}; affichage DOM n°4 ok={dom4 == EXPECTED[3][1]}')
    page.screenshot(path=f'{HERE}/shot-classe-desktop.png', full_page=False)

    # --- Doublons, saisie invalide, XSS ---
    page.fill('#add-number', '7'); page.fill('#add-name', 'Quelqu un'); page.click('#btn-add-student')
    page.wait_for_selector('.toast.err'); msg_num = page.inner_text('.toast.err')
    page.fill('#add-number', '99'); page.fill('#add-name', 'أيت   تيتي إبراهيم'.replace('إبراهيم', 'ابراهيم')); page.click('#btn-add-student')
    time.sleep(0.4)
    xss = '<img src=x onerror="window.__xss=1"><script>window.__xss=2</script>'
    page.fill('#add-number', '40'); page.fill('#add-name', xss); page.click('#btn-add-student')
    page.wait_for_selector('#students-table tbody tr[data-number="40"]')
    cell = page.inner_text('#students-table tbody tr[data-number="40"] .name')
    xss_flag = page.evaluate('window.__xss')
    n_imgs = page.evaluate("document.querySelectorAll('#students-table img, #students-table script').length")
    record('S01', 'Doublon de numéro refusé', 'déjà utilisé' in msg_num, msg_num)
    rows2 = js(page, LIST_JS, cid)
    dup_name_blocked = not any(r['number'] == 99 for r in rows2)
    record('S02', 'Doublon de nom (variantes arabes/espaces) refusé', dup_name_blocked)
    record('S03', 'Injection HTML/JS neutralisée (texte affiché littéralement)', xss_flag is None and n_imgs == 0 and cell == xss, f'script exécuté={xss_flag}, balises injectées={n_imgs}')
    # retirer l'élève 40 (suppression douce) puis restaurer
    page.once('dialog', lambda d: None)
    page.click('#students-table tbody tr[data-number="40"] button.danger'); page.wait_for_selector('dialog[open]'); page.click('dialog[open] button.danger')
    page.wait_for_function("!document.querySelector('#students-table tbody tr[data-number=\"40\"]')")
    soft = js(page, """async (cid) => { const S = ({...await import('./js/store.js'), ...await import('./js/roster.js')}); return (await S.listStudents(cid,{includeDeleted:true})).filter(s=>s.number===40).map(s=>!!s.deletedAt); }""", cid)
    record('S04', 'Retrait d’un élève = suppression douce (donnée conservée, restaurable)', soft == [True], str(soft))
    page.click('summary:has-text("Corbeille")'); page.click('details button:has-text("Restaurer")')
    page.wait_for_selector('#students-table tbody tr[data-number="40"]')
    # on retire définitivement l'élève de test de la liste active pour la suite
    page.click('#students-table tbody tr[data-number="40"] button.danger'); page.wait_for_selector('dialog[open]'); page.click('dialog[open] button.danger')
    page.wait_for_function("!document.querySelector('#students-table tbody tr[data-number=\"40\"]')")

    # --- Réimport du même fichier : tout est doublon ---
    page.set_input_files('#file-import', XLSX); page.wait_for_selector('.toast.err:has-text("Rien à importer")', timeout=5000)
    record('S05', 'Réimport du même fichier : doublons détectés, rien d’ajouté', len(js(page, LIST_JS, cid)) == 39)

    # --- Import CSV (BOM, point-virgule, guillemets) dans une autre classe ---
    page.goto(BASE + '#/classes'); page.fill('#new-class', '3AC-test'); page.click('#btn-add-class'); page.wait_for_selector('#lbl-import')
    cid2 = page.url.split('/classe/')[1]
    csvp = tempfile.NamedTemporaryFile('wb', suffix='.csv', delete=False)
    csvp.write('\ufeffN°;Nom\r\n1;"Élève, Premier"\r\n2;سلمى الهروي\r\n3;Jean-Luc Dupont\r\n'.encode('utf-8')); csvp.close()
    page.set_input_files('#file-import', csvp.name); page.wait_for_selector('dialog[open] #imp-count'); page.click('dialog[open] button.primary')
    page.wait_for_function("document.querySelectorAll('#students-table tbody tr').length === 3")
    csvrows = [[r['number'], r['name']] for r in js(page, LIST_JS, cid2)]
    record('S06', 'Import CSV (BOM, « ; », guillemets, arabe, accents)', csvrows == [[1, 'Élève, Premier'], [2, 'سلمى الهروي'], [3, 'Jean-Luc Dupont']], str(csvrows))
    page.goto(BASE + f'#/classe/{cid}'); page.wait_for_function("document.querySelector('h2')?.textContent==='2AC' && document.querySelectorAll('#students-table tbody tr').length===39")

    # --- Contrôle + T03 absents ---
    page.fill('#new-exam', 'Contrôle pilote 2AC'); page.click('#btn-add-exam'); page.wait_for_selector('#grid-view')
    eid = page.url.split('/grille/')[1]; page.goto(BASE + f'#/controle/{eid}'); page.wait_for_selector('#presence-grid .chip')
    for n in (5, 12, 30):
        page.click(f'#presence-grid .chip[data-number="{n}"]')
        page.wait_for_selector(f'#presence-grid .chip[data-number="{n}"].absent')
    summ = page.inner_text('#summary')
    record('T03', 'Marquer plusieurs élèves absents', summ.startswith('36 présent(s) · 3 absent(s)'), summ)

    # --- T04 absents exclus de la correction ---
    page.click('#btn-correction'); page.wait_for_selector('#progress-table tbody tr')
    nums = [int(x) for x in page.eval_on_selector_all('#progress-table tbody tr', 'els=>els.map(e=>e.dataset.number)')]
    record('T04', 'Les absents sont exclus de la liste de correction', len(nums) == 36 and not ({5, 12, 30} & set(nums)), f'{len(nums)} élèves listés')

    # --- T17 anonymat dans les écrans de correction/présence ---
    names = [n for _, n in EXPECTED]
    body_corr = page.inner_text('body')
    leak_corr = [n for n in names if n.strip() and n.split()[0] in body_corr]
    page.goto(BASE + f'#/controle/{eid}'); page.wait_for_selector('#presence-grid .chip')
    body_exam = page.inner_text('body')
    leak_exam = [n for n in names if n.strip() and n.split()[0] in body_exam]
    api_keys = js(page, """async ([e,c]) => { const S = ({...await import('./js/store.js'), ...await import('./js/roster.js')}); const l = await S.correctionList(e,c); const a = await S.listAttendance(e,c); return [...new Set([...l,...a].flatMap(o=>Object.keys(o)))]; }""", [eid, cid])
    record('T17', 'Aucun nom visible en correction ni dans les présences (par défaut) ; l’API ne renvoie pas de nom', not leak_corr and not leak_exam and 'name' not in api_keys, f'fuites correction={len(leak_corr)}, présences={len(leak_exam)}, champs API={sorted(api_keys)}')

    # --- T13 (volet LOT 1) états distincts ---
    st = js(page, """async ([e,c]) => { const S = ({...await import('./js/store.js'), ...await import('./js/roster.js')}); const l = await S.listAttendance(e,c);
      const id = n => l.find(x=>x.number===n).studentId;
      await S.setCorrectionStatus(e,id(1),'en_cours'); await S.setCorrectionStatus(e,id(2),'termine');
      await S.setPresence(e,id(2),'absent');           // absent : statut de correction conservé en base
      const mid = (await S.listAttendance(e,c)).find(x=>x.number===2);
      const inList = (await S.correctionList(e,c)).some(x=>x.number===2);
      await S.setPresence(e,id(2),'present');          // retour présent : rien n'est perdu
      const back = (await S.listAttendance(e,c)).find(x=>x.number===2);
      const sum = await S.examSummary(e,c);
      let bad = null; try { await S.setCorrectionStatus(e,id(3),'n_importe_quoi'); } catch(x) { bad = x.message; }
      return {midPresence: mid.presence, midStatus: mid.correctionStatus, inList, backStatus: back.correctionStatus, sum, bad}; }""", [eid, cid])
    ok13 = st['midPresence'] == 'absent' and st['midStatus'] == 'termine' and not st['inList'] and st['backStatus'] == 'termine' and st['sum']['en_cours'] == 1 and st['sum']['termine'] == 1 and st['sum']['absent'] == 3 and st['bad']
    record('T13a', 'États présent/absent/non évalué/en cours/terminé distincts, sans perte au changement de statut', ok13, json.dumps(st, ensure_ascii=False))

    # --- T11/T12 fermeture et réouverture ---
    before = js(page, "async () => { const D = await import('./js/db.js'); return await D.dumpAll(); }")
    page.close(); page2 = ctx.new_page(); page2.goto(BASE + f'#/controle/{eid}'); page2.wait_for_selector('#presence-grid .chip')
    after = js(page2, "async () => { const D = await import('./js/db.js'); return await D.dumpAll(); }")
    abs_after = page2.eval_on_selector_all('#presence-grid .chip.absent', 'els=>els.map(e=>+e.dataset.number)')
    record('T11', 'Fermer et rouvrir : l’application reprend où elle en était', sorted(abs_after) == [5, 12, 30] and page2.inner_text('#summary').startswith('36 présent'), f'absents={sorted(abs_after)}')
    record('T12', 'Conservation exacte de toutes les données après réouverture', json.dumps(before, sort_keys=True) == json.dumps(after, sort_keys=True), f"classes={len(after['classes'])}, élèves={len(after['students'])}, présences={len(after['attendance'])}")
    page = page2
    page.on('pageerror', lambda e: errors.append(str(e)))

    # --- T14 export / restauration ---
    page.goto(BASE + '#/sauvegarde'); page.wait_for_selector('#btn-export')
    integ = page.inner_text('#integrity')
    with page.expect_download() as dl: page.click('#btn-export')
    path = dl.value.path(); raw = open(path, encoding='utf-8').read(); b = json.loads(raw)
    record('T14a', 'Export complet : format, version, comptages, empreinte SHA-256', b['format'] == 'diagnostic-maths-backup' and b['counts']['students'] == len(after['students']) and len(b['sha256']) == 64 and 'Aucun problème' in integ, json.dumps(b['counts']))
    # altération du fichier -> refus
    tampered = json.loads(raw); tampered['data']['identities'][0]['name'] = 'MODIFIÉ'
    tp = tempfile.NamedTemporaryFile('w', suffix='.json', delete=False, encoding='utf-8'); json.dump(tampered, tp, ensure_ascii=False); tp.close()
    page.set_input_files('#file-restore', tp.name); page.wait_for_selector('.toast.err:has-text("Empreinte")', timeout=5000)
    record('T14b', 'Sauvegarde altérée refusée (contrôle d’empreinte)', page.locator('dialog[open]').count() == 0)
    # fichier étranger -> refus
    fp = tempfile.NamedTemporaryFile('w', suffix='.json', delete=False); fp.write('{"hello":1}'); fp.close()
    page.set_input_files('#file-restore', fp.name); page.wait_for_selector('.toast.err:has-text("pas une sauvegarde")', timeout=5000)
    # on détruit des données puis on restaure
    js(page, """async () => { const S = ({...await import('./js/store.js'), ...await import('./js/roster.js')}); const D = await import('./js/db.js'); const cl = await S.listClasses(); for (const c of cl) await S.archiveClass(c.id);
       const st = await D.getAll('students'); for (const s of st.slice(0,10)) await S.deleteStudent(s.id); }""")
    mid_state = js(page, "async () => { const S = ({...await import('./js/store.js'), ...await import('./js/roster.js')}); return (await S.listClasses()).length; }")
    page.set_input_files('#file-restore', path); page.wait_for_selector('dialog[open] input')
    page.fill('dialog[open] input', 'restaurer'); disabled_lower = page.locator('dialog[open] button.danger').is_disabled()
    page.fill('dialog[open] input', 'RESTAURER'); page.click('dialog[open] button.danger')
    page.wait_for_selector('.toast:has-text("restaurée")')
    after_restore = js(page, "async () => { const D = await import('./js/db.js'); const d = await D.dumpAll(); delete d.meta; return d; }")
    ref = {k: v for k, v in before.items() if k != 'meta'}
    snap = js(page, "async () => { const D = await import('./js/db.js'); return (await D.get('meta','preRestoreSnapshot')) ? true : false; }")
    record('T14c', 'Restauration : état identique à l’export, confirmation par saisie, instantané de sécurité créé', json.dumps(after_restore, sort_keys=True) == json.dumps(ref, sort_keys=True) and mid_state == 0 and disabled_lower and snap, f'classes avant restauration={mid_state}')

    # --- T15 hors ligne ---
    page.goto(BASE + f'#/controle/{eid}'); page.wait_for_selector('#presence-grid')
    page.evaluate("navigator.serviceWorker.ready.then(()=>1)"); time.sleep(1.0)
    controlled = page.evaluate("!!navigator.serviceWorker.controller")
    if not controlled: page.reload(); page.wait_for_selector('#presence-grid'); controlled = page.evaluate("!!navigator.serviceWorker.controller")
    ctx.set_offline(True)
    page.reload(); page.wait_for_selector('#presence-grid .chip', timeout=8000)
    page.click('#presence-grid .chip[data-number="9"]'); page.wait_for_selector('#presence-grid .chip[data-number="9"].absent')
    page.goto(BASE + '#/sauvegarde'); page.wait_for_selector('#btn-export')
    with page.expect_download() as dl2: page.click('#btn-export')
    off_ok = json.load(open(dl2.value.path(), encoding='utf-8'))['counts']['students'] == len(after['students'])
    # import xlsx hors ligne
    page.goto(BASE + '#/classes'); page.fill('#new-class', 'Hors-ligne'); page.click('#btn-add-class'); page.wait_for_selector('#lbl-import')
    page.set_input_files('#file-import', XLSX); page.wait_for_selector('dialog[open] #imp-count')
    off_import = page.inner_text('#imp-count') == '39'; page.click('dialog[open] button.btn:not(.primary)')
    ctx.set_offline(False)
    record('T15', 'Fonctionnement hors ligne (rechargement, modification, export, import Excel)', controlled and off_ok and off_import, f'service worker actif={controlled}, export hors ligne ok={off_ok}, import xlsx hors ligne ok={off_import}')

    # --- T16 téléphone ---
    m = browser.new_context(viewport={'width': 375, 'height': 667}, device_scale_factor=2, has_touch=True, is_mobile=True, locale='fr-FR', bypass_csp=True)
    mp = m.new_page(); mp.goto(BASE); mp.wait_for_selector('html[data-ready="1"]')
    mp.set_input_files if False else None
    mp.fill('#new-class', '2AC-mobile'); mp.click('#btn-add-class'); mp.wait_for_selector('#lbl-import')
    mp.set_input_files('#file-import', XLSX); mp.wait_for_selector('dialog[open] #imp-count'); mp.screenshot(path=f'{HERE}/shot-import-mobile.png'); mp.click('dialog[open] button.primary')
    mp.wait_for_function("document.querySelectorAll('#students-table tbody tr').length === 39")
    mp.screenshot(path=f'{HERE}/shot-classe-mobile.png')
    ov1 = mp.evaluate('document.documentElement.scrollWidth - window.innerWidth')
    mp.fill('#new-exam', 'Contrôle mobile'); mp.click('#btn-add-exam'); mp.wait_for_selector('#grid-view'); mp.goto(BASE + '#/controle/' + mp.url.split('/grille/')[1]); mp.wait_for_selector('#presence-grid .chip')
    mp.tap('#presence-grid .chip[data-number="3"]'); mp.wait_for_selector('#presence-grid .chip[data-number="3"].absent')
    mp.screenshot(path=f'{HERE}/shot-presence-mobile.png')
    ov2 = mp.evaluate('document.documentElement.scrollWidth - window.innerWidth')
    small = mp.evaluate("[...document.querySelectorAll('#presence-grid .chip, .btn:not(.small), input')].filter(e=>e.getBoundingClientRect().height<44).length")
    mp.click('#btn-correction'); mp.wait_for_selector('#progress-table tbody tr'); mp.screenshot(path=f'{HERE}/shot-correction-mobile.png')
    ov3 = mp.evaluate('document.documentElement.scrollWidth - window.innerWidth')
    record('T16', 'Interface téléphone 375 px : pas de défilement horizontal, cibles tactiles ≥ 44 px, saisie tactile', ov1 <= 0 and ov2 <= 0 and ov3 <= 0 and small == 0, f'débordements={ov1,ov2,ov3}, cibles trop petites={small}')
    m.close()

    # --- E02 : CSP réelle (sans contournement) ---
    c3 = browser.new_context(locale='fr-FR'); p3 = c3.new_page(); csp_msgs = []
    p3.on('console', lambda m: csp_msgs.append(m.text) if 'Content Security Policy' in m.text or 'Refused' in m.text else None)
    p3.on('pageerror', lambda e: csp_msgs.append(str(e)))
    p3.goto(BASE); p3.wait_for_selector('html[data-ready="1"]'); p3.fill('#new-class', 'CSP'); p3.click('#btn-add-class'); p3.wait_for_selector('#lbl-import')
    p3.set_input_files('#file-import', XLSX); p3.wait_for_selector('dialog[open] #imp-count'); csp_ok = p3.inner_text('#imp-count') == '39'
    record('E02', 'L’application fonctionne sous la Content-Security-Policy stricte (aucun script inline, aucun eval)', csp_ok and not csp_msgs, '; '.join(csp_msgs[:2]))
    c3.close()

    # --- erreurs console ---
    record('E01', 'Aucune erreur JavaScript pendant l’ensemble des tests', not [e for e in errors if 'Failed to load resource' not in e and 'ERR_INTERNET_DISCONNECTED' not in e and not any(x in e for x in ('Le numéro 7 est déjà', 'Un élève portant ce nom', 'Rien à importer', 'Empreinte invalide', 'pas une sauvegarde'))], '; '.join(errors[:3]))
    browser.close()

json.dump(results, open(f'{HERE}/results.json', 'w'), ensure_ascii=False, indent=1)
failed = [r for r in results if not r['ok']]
print(f"\n{len(results)-len(failed)}/{len(results)} réussis"); sys.exit(1 if failed else 0)
