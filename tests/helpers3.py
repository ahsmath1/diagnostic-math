"""Outils communs aux tests LOT 3 (Chromium réel, Playwright)."""
import json, os, tempfile, time
from playwright.sync_api import sync_playwright
BASE = os.environ.get('BASE', 'http://localhost:8765/')
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(HERE)
XLSX = f'{HERE}/2AC-noms.xlsx'; EXPECTED = json.load(open(f'{HERE}/expected-students.json', encoding='utf-8'))
NAMES = [n for _, n in EXPECTED]
results = []
def record(tid, label, ok, detail=''):
    results.append({'id': tid, 'label': label, 'ok': bool(ok), 'detail': detail}); print(('PASS' if ok else 'FAIL'), tid, label, ('— ' + detail) if detail else '', flush=True)
API = "({...await import('./js/store.js'), ...await import('./js/roster.js'), G: await import('./js/grid.js'), D: await import('./js/db.js'), B: await import('./js/backup.js'), AN: await import('./js/analysis.js'), V: await import('./js/views-correction.js')})"
def ev(page, body, arg=None): return page.evaluate(f"async (arg) => {{ const A = {API}; {body} }}", arg)
def flush(page): ev(page, "await A.V.flushWrites()")
def leaks(text): return [n for n in NAMES if n.split()[0] in text]
def code_id(page, eid, code): return ev(page, "return (await A.G.getCurrentGrid(arg[0])).errors.find(e=>e.code===arg[1])?.id", [eid, code])
def slots(page, eid): return {s['ref']: s['key'] for s in ev(page, "return (await A.correctionData(arg)).slots", eid)}
def qid(page, eid, ex, lbl): return ev(page, "const g=await A.G.getCurrentGrid(arg[0]); return g.exercises[arg[1]].questions.find(q=>q.label===arg[2]).id", [eid, ex, lbl])
def new_browser(p, **kw): return p.chromium.launch()
def setup_2ac(page):
    """Classe 2AC (xlsx réel, 39 élèves) + grille pilote, entièrement par l'interface."""
    page.goto(BASE); page.wait_for_selector('html[data-ready="1"]')
    page.fill('#new-class', '2AC'); page.click('#btn-add-class'); page.wait_for_selector('#lbl-import'); cid = page.url.split('/classe/')[1]
    page.set_input_files('#file-import', XLSX); page.wait_for_selector('dialog[open] #imp-count'); page.click('dialog[open] button.primary')
    page.wait_for_selector('#students-table tbody tr:nth-child(39)')
    page.click('#btn-pilot'); page.wait_for_selector('#grid-view'); eid = page.url.split('/grille/')[1]
    return cid, eid
def setup_small(page, n=12, name='T10'):
    page.goto(BASE); page.wait_for_selector('html[data-ready="1"]')
    page.fill('#new-class', name); page.click('#btn-add-class'); page.wait_for_selector('#lbl-import'); cid = page.url.split('/classe/')[1]
    csv = ('N°;Nom\r\n' + ''.join(f'{i};Élève fictif {i}\r\n' for i in range(1, n + 1))).encode('utf-8')
    page.set_input_files('#file-import', {'name': 'liste.csv', 'mimeType': 'text/csv', 'buffer': csv}); page.wait_for_selector('dialog[open] #imp-count'); page.click('dialog[open] button.primary')
    page.wait_for_selector(f'#students-table tbody tr:nth-child({n})')
    page.click('#btn-pilot'); page.wait_for_selector('#grid-view'); eid = page.url.split('/grille/')[1]
    return cid, eid
def finish(name):
    json.dump(results, open(f'{HERE}/results_{name}.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    failed = [r for r in results if not r['ok']]; print(f"\n{len(results)-len(failed)}/{len(results)} réussis"); return 1 if failed else 0
