import { h, downloadBlob } from './util.js';
import * as S from './store.js';
import * as R from './roster.js';
import * as G from './grid.js';
import { toast, fail, confirmDialog, promptDialog, formDialog, nameCell } from './ui.js';
import { viewGrid } from './views-grid.js';
import { parseStudentFile } from './importer.js';
import { buildBackup, validateBackup, restoreBackup, checkIntegrity } from './backup.js';

const app = document.getElementById('app');
const nav = document.getElementById('nav');
const saveState = document.getElementById('save-state');
let revealNames = false; // jamais persisté ; remis à false dès qu'on quitte l'écran des présences
let current = null; let renderSeq = 0; // fonction de rendu courante, rappelée à chaque changement de données

/* ---------- Routeur ---------- */
const routes = [
  [/^#\/classes$/, viewClasses],
  [/^#\/classe\/([^/]+)$/, viewClass],
  [/^#\/controle\/([^/]+)$/, viewExam],
  [/^#\/correction\/([^/]+)$/, viewCorrection],
  [/^#\/grille\/([^/]+)(?:\/([a-z]+))?$/, viewGrid],
  [/^#\/sauvegarde$/, viewBackup],
];
async function render() {
  const hash = location.hash || '#/classes';
  if (!/^#\/controle\//.test(hash)) revealNames = false; // noms masqués dès qu'on quitte l'écran des présences
  for (const [re, fn] of routes) {
    const m = hash.match(re);
    if (m) {
      const params = m.slice(1).map(decodeURIComponent);
      current = async () => { // jeton : un rendu périmé (lent) ne peut jamais écraser un rendu plus récent
        const tok = ++renderSeq;
        try { const view = await fn(...params); if (tok === renderSeq) app.replaceChildren(view); }
        catch (e) { fail(e); if (tok === renderSeq) app.replaceChildren(h('p', { class: 'error' }, 'Erreur : ' + e.message)); }
      };
      await current();
      nav.querySelectorAll('a').forEach(a => a.classList.toggle('active', hash.startsWith(a.getAttribute('href'))));
      return;
    }
  }
  location.hash = '#/classes';
}
window.addEventListener('hashchange', e => {
  // Noms masqués dès qu'on quitte l'écran des présences, même si deux navigations s'enchaînent très vite (on lit l'ancienne et la nouvelle adresse de l'événement).
  const oh = new URL(e.oldURL).hash, nh = new URL(e.newURL).hash;
  if (/^#\/controle\//.test(oh) && oh !== nh && revealNames) { revealNames = false; app.replaceChildren(h('p', {}, 'Chargement…')); } // efface aussitôt l'écran qui affichait les noms
  render();
});
// Noms aussi masqués si l'onglet / l'application passe en arrière-plan (téléphone verrouillé, changement d'onglet).
document.addEventListener('visibilitychange', () => { if (document.hidden && revealNames) { revealNames = false; app.replaceChildren(h('p', {}, 'Chargement…')); current && current(); } });
document.addEventListener('rerender', () => current && current());
// Synchronisation : tout écran est reconstruit depuis la base à chaque modification.
let t = null;
S.events.addEventListener('changed', () => {
  saveState.textContent = 'Enregistré ✓'; saveState.dataset.state = 'saved';
  clearTimeout(t); t = setTimeout(() => current && !document.querySelector('dialog[open]') && current(), 0);
});

/* ---------- Vue : classes ---------- */
async function viewClasses() {
  const [classes, archived] = await Promise.all([R.listClasses(), R.listArchivedClasses()]);
  const rows = await Promise.all(classes.map(async c => [c, (await S.listStudents(c.id)).length]));
  const input = h('input', { type: 'text', id: 'new-class', placeholder: 'Nouvelle classe (ex. 2AC-1)', 'aria-label': 'Nom de la classe', dir: 'auto' });
  return h('section', {},
    h('h2', {}, 'Classes'),
    h('form', { class: 'row', onsubmit: async e => { e.preventDefault(); try { const c = await R.createClass(input.value); location.hash = '#/classe/' + c.id; } catch (er) { fail(er); } } },
      input, h('button', { class: 'btn primary', type: 'submit', id: 'btn-add-class' }, 'Créer la classe')),
    rows.length ? h('ul', { class: 'cards' }, rows.map(([c, n]) => h('li', { class: 'card' },
      h('a', { href: '#/classe/' + encodeURIComponent(c.id), class: 'card-main' }, h('strong', { dir: 'auto' }, c.name), h('span', { class: 'muted' }, `${n} élève${n > 1 ? 's' : ''}`)),
      h('button', { class: 'btn small', onclick: async () => { const v = await promptDialog({ title: 'Renommer la classe', label: 'Nom', value: c.name }); if (v !== null) R.updateClass(c.id, { name: v }).catch(fail); } }, 'Renommer'),
      h('button', { class: 'btn small danger', onclick: async () => { if (await confirmDialog({ title: 'Archiver la classe ?', body: `« ${c.name} » sera déplacée dans les archives. Les élèves et les contrôles sont conservés et la classe peut être restaurée.`, confirmLabel: 'Archiver', danger: true })) R.archiveClass(c.id).catch(fail); } }, 'Archiver'))))
      : h('p', { class: 'muted' }, 'Aucune classe. Créez-en une pour commencer.'),
    archived.length ? h('details', {}, h('summary', {}, `Classes archivées (${archived.length})`),
      archived.map(c => h('div', { class: 'row' }, h('span', { dir: 'auto' }, c.name), h('button', { class: 'btn small', onclick: () => R.restoreClass(c.id).catch(fail) }, 'Restaurer')))) : null);
}

/* ---------- Vue : une classe (gestion des élèves, import, contrôles) ---------- */
async function viewClass(classId) {
  const cls = await R.getClass(classId);
  if (!cls || cls.deletedAt) return h('p', {}, 'Classe introuvable. ', h('a', { href: '#/classes' }, 'Retour'));
  const [students, deleted, exams, archivedExams] = await Promise.all([R.listStudentsWithIdentity(classId), R.listStudentsWithIdentity(classId, { includeDeleted: true }), S.listExams(classId), S.listArchivedExams(classId)]);
  const trash = deleted.filter(s => s.deletedAt);
  const fileInput = h('input', { type: 'file', id: 'file-import', accept: '.xlsx,.xlsm,.csv,.tsv,.txt', class: 'sr-only', onchange: async e => {
    const f = e.target.files[0]; e.target.value = ''; if (!f) return;
    try { await importFlow(cls, f); } catch (er) { fail(er); }
  } });
  const num = h('input', { type: 'number', min: 1, id: 'add-number', placeholder: 'N°', 'aria-label': 'Numéro', class: 'num' });
  const nm = h('input', { type: 'text', id: 'add-name', placeholder: 'Nom et prénom', 'aria-label': 'Nom', dir: 'auto' });
  const examTitle = h('input', { type: 'text', id: 'new-exam', placeholder: 'Nouveau contrôle (ex. Contrôle 1 – S1)', 'aria-label': 'Intitulé du contrôle', dir: 'auto' });
  return h('section', {},
    h('p', {}, h('a', { href: '#/classes' }, '← Classes')),
    h('h2', { dir: 'auto' }, cls.name),
    h('div', { class: 'panel' }, h('h3', {}, 'Contrôles'),
      h('form', { class: 'row', onsubmit: async e => { e.preventDefault(); try { const ex = await S.createExam(classId, examTitle.value); location.hash = '#/grille/' + ex.id; } catch (er) { fail(er); } } },
        examTitle, h('button', { class: 'btn primary', type: 'submit', id: 'btn-add-exam' }, 'Créer un contrôle vide')),
      h('div', { class: 'row' },
        h('button', { class: 'btn small', id: 'btn-pilot', onclick: async () => { try {
          const r = await fetch('data/grille-pilote-2ac.json'); if (!r.ok) throw new Error('Modèle pilote introuvable.');
          const ex = await G.createExamWithGrid(classId, 'Contrôle pilote 2AC', G.parseTemplate(await r.text())); toast('Grille pilote chargée'); location.hash = '#/grille/' + ex.id; } catch (er) { fail(er); } } }, 'Charger la grille pilote 2AC'),
        h('label', { class: 'btn small', for: 'file-template', id: 'lbl-template', tabindex: 0 }, 'Importer un modèle de grille (JSON)'),
        h('input', { type: 'file', id: 'file-template', accept: '.json,application/json', class: 'sr-only', onchange: async e => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; try {
          const t = G.parseTemplate(await f.text()); const ex = await G.createExamWithGrid(classId, t.title || f.name.replace(/\.json$/i, ''), t); toast('Modèle importé'); location.hash = '#/grille/' + ex.id; } catch (er) { fail(er); } } })),
      exams.length ? h('ul', { class: 'cards', id: 'exam-list' }, exams.map(ex => h('li', { class: 'card', dataset: { exam: ex.id } },
        h('a', { class: 'card-main', href: '#/controle/' + encodeURIComponent(ex.id) }, h('strong', { dir: 'auto' }, ex.title)),
        h('a', { class: 'btn small', href: '#/grille/' + encodeURIComponent(ex.id) }, 'Grille'),
        h('button', { class: 'btn small', onclick: async () => { const v = await promptDialog({ title: 'Renommer le contrôle', label: 'Intitulé', value: ex.title }); if (v !== null) S.renameExam(ex.id, v).catch(fail); } }, 'Renommer'),
        h('button', { class: 'btn small', onclick: () => S.duplicateExam(ex.id).then(() => toast('Structure dupliquée (sans corrections)')).catch(fail) }, 'Dupliquer'),
        h('button', { class: 'btn small danger', onclick: async () => { if (await confirmDialog({ title: 'Archiver le contrôle ?', danger: true, confirmLabel: 'Archiver', body: 'Grille, présences et corrections sont conservées ; le contrôle peut être restauré.' })) S.archiveExam(ex.id).catch(fail); } }, 'Archiver')))) : h('p', { class: 'muted' }, 'Aucun contrôle.'),
      archivedExams.length ? h('details', {}, h('summary', {}, `Contrôles archivés (${archivedExams.length})`), archivedExams.map(ex => h('div', { class: 'row' }, h('span', { dir: 'auto' }, ex.title), h('button', { class: 'btn small', onclick: () => S.restoreExam(ex.id).catch(fail) }, 'Restaurer')))) : null),
    h('div', { class: 'panel' }, h('h3', {}, `Élèves (${students.length})`),
      h('div', { class: 'row' }, h('label', { class: 'btn', for: 'file-import', id: 'lbl-import', tabindex: 0 }, 'Importer Excel / CSV'), fileInput),
      h('form', { class: 'row', onsubmit: async e => { e.preventDefault(); try { await R.addStudent(classId, num.value, nm.value); toast('Élève ajouté'); } catch (er) { fail(er); } } },
        num, nm, h('button', { class: 'btn', type: 'submit', id: 'btn-add-student' }, 'Ajouter')),
      h('div', { class: 'tablewrap' }, h('table', { id: 'students-table' },
        h('thead', {}, h('tr', {}, h('th', {}, 'N°'), h('th', {}, 'Nom'), h('th', {}, ''))),
        h('tbody', {}, students.map(s => h('tr', { dataset: { number: s.number } },
          h('td', { class: 'n' }, s.number), h('td', {}, nameCell(s.name)),
          h('td', { class: 'actions' },
            h('button', { class: 'btn small', onclick: async () => { const v = await promptDialog({ title: `Modifier l'élève n° ${s.number}`, label: 'Nom', value: s.name }); if (v !== null) R.updateStudent(s.id, { name: v }).catch(fail); } }, 'Modifier'),
            h('button', { class: 'btn small danger', onclick: async () => { if (await confirmDialog({ title: `Retirer l'élève n° ${s.number} ?`, body: 'Il passera dans la corbeille ; ses présences et corrections éventuelles sont conservées.', confirmLabel: 'Retirer', danger: true })) R.deleteStudent(s.id).catch(fail); } }, 'Retirer'))))))),
      trash.length ? h('details', {}, h('summary', {}, `Corbeille (${trash.length})`), trash.map(s => h('div', { class: 'row' }, h('span', {}, `${s.number} — `), nameCell(s.name), h('button', { class: 'btn small', onclick: () => R.restoreStudent(s.id).catch(fail) }, 'Restaurer')))) : null));
}

async function importFlow(cls, file) {
  const parsed = await parseStudentFile(file);
  if (!parsed.students.length) throw new Error("Aucun élève détecté : il faut une colonne de numéros et une colonne de noms.");
  const prev = await R.previewImport(cls.id, parsed);
  const body = h('div', {},
    h('p', {}, `Fichier : ${parsed.fileName}${parsed.sheetName ? ' (feuille « ' + parsed.sheetName + ' »)' : ''}`),
    h('p', {}, h('strong', { id: 'imp-count' }, `${prev.toAdd.length}`), ` élève(s) à ajouter sur ${parsed.students.length} détecté(s).`),
    prev.conflicts.length ? h('div', { class: 'warn' }, h('p', {}, `${prev.conflicts.length} doublon(s) ignoré(s) (même numéro ou même nom) :`),
      h('ul', {}, prev.conflicts.slice(0, 10).map(s => h('li', {}, `ligne ${s.rowIndex} — n° ${s.number}`)))) : null,
    parsed.skipped.length ? h('p', { class: 'muted' }, `${parsed.skipped.length} ligne(s) sans élève ignorée(s) (titres, lignes vides).`) : null);
  if (!prev.toAdd.length) { toast('Rien à importer : tous les élèves existent déjà.', 'err'); return; }
  if (await confirmDialog({ title: "Importer la liste d'élèves", body, confirmLabel: `Importer ${prev.toAdd.length} élèves` })) {
    const n = await R.commitImport(cls.id, prev.toAdd); toast(`${n} élèves importés`);
  }
}

/* ---------- Vue : contrôle (présences) ---------- */
async function viewExam(examId) {
  const exam = await S.getExam(examId); if (!exam) return h('p', {}, 'Contrôle introuvable.');
  const att = await S.listAttendance(examId, exam.classId);
  const sum = await S.examSummary(examId, exam.classId);
  const names = revealNames ? new Map((await R.listStudentsWithIdentity(exam.classId)).map(s => [s.id, s.name])) : null; // seul accès aux noms hors gestion de classe, sur demande explicite
  return h('section', {},
    h('p', {}, h('a', { href: '#/classe/' + encodeURIComponent(exam.classId) }, '← Classe')),
    h('h2', { dir: 'auto' }, exam.title),
    h('p', { class: 'summary', id: 'summary' }, `${sum.present} présent(s) · ${sum.absent} absent(s) · non évalués : ${sum.non_evalue} · en cours : ${sum.en_cours} · terminés : ${sum.termine}`),
    h('div', { class: 'row' },
      h('a', { class: 'btn', id: 'btn-grid', href: '#/grille/' + encodeURIComponent(examId) }, 'Grille diagnostique'),
      h('a', { class: 'btn primary', id: 'btn-correction', href: '#/correction/' + encodeURIComponent(examId) }, 'Ouvrir la liste de correction'),
      h('button', { class: 'btn small', id: 'btn-reveal', 'aria-pressed': String(revealNames), onclick: () => { revealNames = !revealNames; current(); } }, revealNames ? 'Masquer les noms' : 'Afficher les noms (présences)')),
    h('p', { class: 'muted' }, 'Touchez un numéro pour basculer présent / absent. Par défaut, tous les élèves sont présents.'),
    h('div', { class: 'grid', id: 'presence-grid' }, att.map(a => h('button', {
      class: 'chip ' + a.presence, dataset: { number: a.number, presence: a.presence }, 'aria-pressed': String(a.presence === 'absent'),
      'aria-label': `Élève ${a.number} : ${a.presence === 'absent' ? 'absent' : 'présent'}`,
      onclick: () => S.setPresence(examId, a.studentId, a.presence === 'absent' ? 'present' : 'absent').catch(fail),
    }, h('span', { class: 'n' }, a.number), names ? h('span', { class: 'name small', dir: 'auto' }, names.get(a.studentId)) : null, h('span', { class: 'tag' }, a.presence === 'absent' ? 'Absent' : 'Présent')))));
}

/* ---------- Vue : liste de correction (numéros uniquement ; correction détaillée = LOT 3) ---------- */
async function viewCorrection(examId) {
  const exam = await S.getExam(examId); if (!exam) return h('p', {}, 'Contrôle introuvable.');
  const list = await S.correctionList(examId, exam.classId);
  return h('section', {},
    h('p', {}, h('a', { href: '#/controle/' + encodeURIComponent(examId) }, '← Présences')),
    h('h2', {}, 'Liste de correction'), h('p', { class: 'muted', dir: 'auto' }, exam.title),
    h('p', { class: 'muted' }, 'Seuls les élèves présents sont listés, identifiés par leur numéro. La saisie des erreurs sera ajoutée au LOT 3.'),
    h('div', { class: 'grid', id: 'correction-grid' }, list.map(s => h('div', { class: 'chip status-' + s.correctionStatus, dataset: { number: s.number, status: s.correctionStatus } },
      h('span', { class: 'n' }, s.number), h('span', { class: 'tag' }, S.CORRECTION_LABELS[s.correctionStatus])))));
}

/* ---------- Vue : sauvegarde ---------- */
async function viewBackup() {
  const issues = await checkIntegrity();
  const fileInput = h('input', { type: 'file', accept: '.json,application/json', id: 'file-restore', class: 'sr-only', onchange: async e => {
    const f = e.target.files[0]; e.target.value = ''; if (!f) return;
    try {
      const b = await validateBackup(await f.text());
      const c = b.counts;
      if (await confirmDialog({ title: 'Restaurer cette sauvegarde ?', danger: true, confirmLabel: 'Restaurer', requireText: 'RESTAURER',
        body: h('div', {}, h('p', {}, `Sauvegarde du ${new Date(b.exportedAt).toLocaleString('fr-FR')} : ${c.classes} classe(s), ${c.students} élève(s), ${c.exams} contrôle(s).`),
          h('p', {}, 'Les données actuelles seront remplacées. Un instantané de l’état actuel est conservé automatiquement avant la restauration.')) })) {
        await restoreBackup(b); toast('Sauvegarde restaurée'); await render();
      }
    } catch (er) { fail(er); }
  } });
  return h('section', {},
    h('h2', {}, 'Sauvegarde'),
    h('p', { class: 'muted' }, 'Toutes vos modifications sont enregistrées automatiquement dans ce navigateur. Exportez régulièrement un fichier de sauvegarde (conservez-le hors de l’appareil).'),
    h('div', { class: 'row' },
      h('button', { class: 'btn primary', id: 'btn-export', onclick: async () => { try { const b = await buildBackup(); downloadBlob(`sauvegarde-diagnostic-maths-${new Date().toISOString().slice(0, 10)}.json`, new Blob([JSON.stringify(b)], { type: 'application/json' })); toast('Sauvegarde exportée'); } catch (e) { fail(e); } } }, 'Exporter la sauvegarde'),
      h('label', { class: 'btn', for: 'file-restore', id: 'lbl-restore', tabindex: 0 }, 'Restaurer une sauvegarde…'), fileInput),
    h('div', { class: 'panel' }, h('h3', {}, 'Intégrité des données'),
      issues.length ? h('ul', { class: 'error', id: 'integrity' }, issues.map(i => h('li', {}, i))) : h('p', { id: 'integrity', class: 'okmsg' }, 'Aucun problème détecté ✓')));
}

/* ---------- Démarrage ---------- */
(async () => {
  try {
    if (navigator.storage?.persist) navigator.storage.persist().catch(() => {});
    if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(e => console.warn('SW', e));
    await render();
    const issues = await checkIntegrity();
    if (issues.length) toast('Attention : incohérences détectées (voir Sauvegarde).', 'err');
    document.documentElement.dataset.ready = '1';
  } catch (e) { fail(e); }
})();
