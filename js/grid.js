// Grille diagnostique d'un contrôle : exercices > questions > sous-questions, compétences, banque d'erreurs, versions.
// AUCUNE structure n'est figée ici : tout vient de la base. Aucun accès aux noms.
//
// VERSIONNEMENT (copie à l'écriture) : tant qu'aucune correction n'existe, la grille se modifie en place.
// Dès qu'une correction est enregistrée, la version est FIGÉE (lockedAt) et n'est plus jamais réécrite : toute modification
// crée la version suivante. Les corrections mémorisent leur version (+ identifiants stables) : elles restent donc toujours lisibles.
import * as db from './db.js';
import { uid, now, normalizeName } from './util.js';
import { changed } from './events.js';
import { parseCsv } from './importer.js';

export const QUALIF = { PONCTUELLE: 'ponctuelle', DIFFICULTE: 'difficulte_maitrise', A_CONFIRMER: 'a_confirmer' };
export const QUALIF_LABELS = { ponctuelle: 'Erreur ponctuelle', difficulte_maitrise: 'Difficulté de maîtrise', a_confirmer: 'À confirmer' };
export const ORIGINS = { ANTICIPEE: 'anticipee', IMPREVUE: 'imprevue' };
export const TEMPLATE_FORMAT = 'diagnostic-maths-grid';
const gridId = (examId, v) => `${examId}:v${v}`;
const num = (v, def = 0) => { const n = Number(String(v ?? '').replace(',', '.')); return Number.isFinite(n) && n >= 0 ? n : def; };
const str = v => String(v ?? '').trim();

const emptyGrid = (examId, version, parent = null) => ({
  id: gridId(examId, version), examId, version, parentVersion: parent, createdAt: now(), updatedAt: now(), lockedAt: null, note: '',
  exercises: [], competences: [], errors: [], aliases: {}, changelog: [],
});

/* ---------- Accès ---------- */
async function loadCurrent(examId) {
  const exam = await db.get('exams', examId); if (!exam) throw new Error('Contrôle introuvable.');
  const v = exam.currentVersion || 1;
  let g = await db.get('grids', gridId(examId, v));
  if (!g) { g = emptyGrid(examId, v); await db.batch([['put', 'exams', { ...exam, currentVersion: v }], ['put', 'grids', g]]); }
  return { exam, grid: g };
}
export const getCurrentGrid = async examId => (await loadCurrent(examId)).grid;
export const getGridVersion = (examId, v) => db.get('grids', gridId(examId, v));
export async function listVersions(examId) {
  const { exam } = await loadCurrent(examId);
  return (await db.getAll('grids', 'examId', examId)).sort((a, b) => b.version - a.version).map(g => ({
    version: g.version, parentVersion: g.parentVersion, createdAt: g.createdAt, lockedAt: g.lockedAt, current: g.version === exam.currentVersion,
    note: g.note, changelog: g.changelog, counts: counts(g),
  }));
}
export function counts(g) {
  const qs = g.exercises.flatMap(x => x.questions);
  return { exercises: g.exercises.length, questions: qs.length, subQuestions: qs.reduce((n, q) => n + q.subQuestions.length, 0), competences: g.competences.length, errors: g.errors.length,
    points: g.exercises.reduce((n, x) => n + x.points, 0) };
}

/* ---------- Écriture : copie à l'écriture, atomique ---------- */
async function mutate(examId, action, fn) {
  const { exam, grid } = await loadCurrent(examId);
  const g = structuredClone(grid); let forked = false;
  if (grid.lockedAt) {           // version utilisée par des corrections : on ne la touche pas, on crée la suivante
    Object.assign(g, { version: grid.version + 1, id: gridId(examId, grid.version + 1), parentVersion: grid.version, createdAt: now(), lockedAt: null, note: '', changelog: [] });
    forked = true;
  }
  const detail = fn(g) || '';    // si fn lève une erreur, rien n'est écrit
  g.updatedAt = now(); g.changelog.push({ at: now(), action, detail });
  const ops = [['put', 'grids', g]];
  if (forked) ops.push(['put', 'exams', { ...exam, currentVersion: g.version, updatedAt: now() }]);
  await db.batch(ops); changed('grid');
  return { grid: g, forked };
}
/** Fige la version courante (appelé à la première correction, ou manuellement). */
export async function lockCurrent(examId, reason = 'figée manuellement') {
  const { grid } = await loadCurrent(examId); if (grid.lockedAt) return grid;
  const g = structuredClone(grid); g.lockedAt = now(); g.changelog.push({ at: now(), action: 'version figée', detail: reason });
  await db.put('grids', g); changed('grid'); return g;
}

const findEx = (g, id) => g.exercises.find(x => x.id === id) || (() => { throw new Error('Exercice introuvable.'); })();
function findQ(g, id) { for (const ex of g.exercises) { const q = ex.questions.find(x => x.id === id); if (q) return { ex, q }; } throw new Error('Question introuvable.'); }
const move = (arr, id, dir) => { const i = arr.findIndex(x => x.id === id); const j = i + (dir < 0 ? -1 : 1); if (i < 0) throw new Error('Élément introuvable.'); if (j < 0 || j >= arr.length) return false; [arr[i], arr[j]] = [arr[j], arr[i]]; return true; };
export const refOf = (g, questionId) => { for (const [i, ex] of g.exercises.entries()) { const j = ex.questions.findIndex(q => q.id === questionId); if (j >= 0) return `${i + 1}.${j + 1}`; } return '?'; };

/* ---------- Exercices ---------- */
export const addExercise = (examId, d = {}) => mutate(examId, 'ajout exercice', g => { const ex = { id: uid(), title: str(d.title) || `Exercice ${g.exercises.length + 1}`, points: num(d.points), statement: str(d.statement), questions: [] }; g.exercises.push(ex); return ex.title; });
export const updateExercise = (examId, id, p) => mutate(examId, 'modification exercice', g => { const ex = findEx(g, id); if ('title' in p) { if (!str(p.title)) throw new Error('Titre obligatoire.'); ex.title = str(p.title); } if ('points' in p) ex.points = num(p.points); if ('statement' in p) ex.statement = str(p.statement); return ex.title; });
export const removeExercise = (examId, id) => mutate(examId, 'suppression exercice', g => { const ex = findEx(g, id); const qids = new Set(ex.questions.map(q => q.id)); g.errors = g.errors.filter(e => !qids.has(e.questionId)); g.exercises = g.exercises.filter(x => x.id !== id); return ex.title; });
export const moveExercise = (examId, id, dir) => mutate(examId, 'réorganisation exercices', g => { move(g.exercises, id, dir); });

/* ---------- Questions et sous-questions ---------- */
const checkComps = (g, ids) => { for (const c of ids) if (!g.competences.some(x => x.id === c)) throw new Error('Compétence inconnue.'); return [...new Set(ids)]; };
export const addQuestion = (examId, exId, d = {}) => mutate(examId, 'ajout question', g => { const ex = findEx(g, exId);
  const q = { id: uid(), label: str(d.label) || `Q${ex.questions.length + 1}`, statement: str(d.statement), points: num(d.points), competenceIds: checkComps(g, d.competenceIds || []), toVerify: !!d.toVerify, verifyNote: str(d.verifyNote), subQuestions: [] };
  ex.questions.push(q); return q.label; });
export const updateQuestion = (examId, id, p) => mutate(examId, 'modification question', g => { const { q } = findQ(g, id);
  if ('label' in p) { if (!str(p.label)) throw new Error('Libellé obligatoire.'); q.label = str(p.label); }
  if ('statement' in p) q.statement = str(p.statement); if ('points' in p) q.points = num(p.points);
  if ('competenceIds' in p) q.competenceIds = checkComps(g, p.competenceIds);
  if ('toVerify' in p) q.toVerify = !!p.toVerify; if ('verifyNote' in p) q.verifyNote = str(p.verifyNote); return q.label; });
export const removeQuestion = (examId, id) => mutate(examId, 'suppression question', g => { const { ex, q } = findQ(g, id); g.errors = g.errors.filter(e => e.questionId !== id); ex.questions = ex.questions.filter(x => x.id !== id); return q.label; });
export const moveQuestion = (examId, id, dir) => mutate(examId, 'réorganisation questions', g => { move(findQ(g, id).ex.questions, id, dir); });
export const addSubQuestion = (examId, qId, d = {}) => mutate(examId, 'ajout sous-question', g => { const { q } = findQ(g, qId); const s = { id: uid(), label: str(d.label) || String.fromCharCode(97 + q.subQuestions.length), statement: str(d.statement), toVerify: !!d.toVerify, verifyNote: str(d.verifyNote) }; q.subQuestions.push(s); return s.label; });
export const updateSubQuestion = (examId, qId, id, p) => mutate(examId, 'modification sous-question', g => { const { q } = findQ(g, qId); const s = q.subQuestions.find(x => x.id === id); if (!s) throw new Error('Sous-question introuvable.');
  if ('label' in p) { if (!str(p.label)) throw new Error('Libellé obligatoire.'); s.label = str(p.label); } if ('statement' in p) s.statement = str(p.statement);
  if ('toVerify' in p) s.toVerify = !!p.toVerify; if ('verifyNote' in p) s.verifyNote = str(p.verifyNote); return s.label; });
export const removeSubQuestion = (examId, qId, id) => mutate(examId, 'suppression sous-question', g => { const { q } = findQ(g, qId); q.subQuestions = q.subQuestions.filter(x => x.id !== id); g.errors.forEach(e => { if (e.subQuestionId === id) e.subQuestionId = null; }); });
export const moveSubQuestion = (examId, qId, id, dir) => mutate(examId, 'réorganisation sous-questions', g => { move(findQ(g, qId).q.subQuestions, id, dir); });

/* ---------- Compétences (nombre libre) ---------- */
export const addCompetence = (examId, d = {}) => mutate(examId, 'ajout compétence', g => { if (!str(d.name)) throw new Error('Nom de la compétence obligatoire.'); const c = { id: uid(), code: str(d.code), name: str(d.name), description: str(d.description) }; g.competences.push(c); return c.name; });
export const updateCompetence = (examId, id, p) => mutate(examId, 'modification compétence', g => { const c = g.competences.find(x => x.id === id); if (!c) throw new Error('Compétence introuvable.'); if ('name' in p) { if (!str(p.name)) throw new Error('Nom obligatoire.'); c.name = str(p.name); } if ('code' in p) c.code = str(p.code); if ('description' in p) c.description = str(p.description); return c.name; });
export const removeCompetence = (examId, id) => mutate(examId, 'suppression compétence', g => { const c = g.competences.find(x => x.id === id); if (!c) throw new Error('Compétence introuvable.'); g.competences = g.competences.filter(x => x.id !== id);
  g.errors.forEach(e => { if (e.competenceId === id) e.competenceId = null; }); g.exercises.forEach(x => x.questions.forEach(q => { q.competenceIds = q.competenceIds.filter(i => i !== id); })); return c.name; });
export const moveCompetence = (examId, id, dir) => mutate(examId, 'réorganisation compétences', g => { move(g.competences, id, dir); });

/* ---------- Banque d'erreurs ---------- */
function cleanError(g, d, base = {}) {
  const e = { ...base };
  for (const k of ['code', 'title', 'description', 'domain', 'interpretation', 'remediation']) if (k in d) e[k] = str(d[k]);
  for (const k of ['questionId', 'subQuestionId', 'competenceId']) if (k in d) e[k] = d[k] || null;
  if ('qualification' in d) e.qualification = d.qualification;
  if ('origin' in d) e.origin = d.origin;
  if (!e.title) throw new Error("L'intitulé de l'erreur est obligatoire.");
  if (!e.questionId) throw new Error('Une erreur doit être associée à une question.');
  const { q } = findQ(g, e.questionId);
  if (e.subQuestionId && !q.subQuestions.some(s => s.id === e.subQuestionId)) throw new Error("Cette sous-question n'appartient pas à la question choisie.");
  if (e.competenceId && !g.competences.some(c => c.id === e.competenceId)) throw new Error('Compétence inconnue.');
  if (!Object.values(QUALIF).includes(e.qualification)) throw new Error('Qualification inconnue.');
  if (!Object.values(ORIGINS).includes(e.origin)) throw new Error("Origine d'erreur inconnue.");
  return e;
}
export const addError = (examId, d) => mutate(examId, 'ajout erreur', g => {
  const e = cleanError(g, { qualification: QUALIF.A_CONFIRMER, origin: ORIGINS.ANTICIPEE, ...d }, { id: uid(), code: '', description: '', domain: '', interpretation: '', remediation: '', subQuestionId: null, competenceId: null, suggestion: null, placeholder: false, createdAt: now() });
  if (!e.code) e.code = `E${g.errors.length + 1}`;
  if (!e.domain && e.competenceId) e.domain = g.competences.find(c => c.id === e.competenceId).name;
  g.errors.push(e); return `${e.code} — ${e.title}`; });
export const updateError = (examId, id, p) => mutate(examId, 'modification erreur', g => { const i = g.errors.findIndex(e => e.id === id); if (i < 0) throw new Error('Erreur introuvable.');
  const patch = { ...p }; delete patch.id; const e = cleanError(g, patch, g.errors[i]); if ('title' in p) e.placeholder = false; g.errors[i] = e; return `${e.code} — ${e.title}`; });
export const removeError = (examId, id) => mutate(examId, 'suppression erreur', g => { const e = g.errors.find(x => x.id === id); if (!e) throw new Error('Erreur introuvable.'); g.errors = g.errors.filter(x => x.id !== id); return `${e.code} — ${e.title}`; });
export const moveError = (examId, id, { questionId, subQuestionId = null }) => mutate(examId, 'déplacement erreur', g => { const i = g.errors.findIndex(e => e.id === id); if (i < 0) throw new Error('Erreur introuvable.'); g.errors[i] = cleanError(g, { questionId, subQuestionId }, g.errors[i]); return g.errors[i].code; });
/** Fusion : les erreurs fusionnées disparaissent de la grille mais leur identifiant reste résolu vers l'erreur conservée (alias). */
export const mergeErrors = (examId, keepId, removeIds) => mutate(examId, 'fusion erreurs', g => {
  const keep = g.errors.find(e => e.id === keepId); if (!keep) throw new Error("Erreur à conserver introuvable.");
  const rm = [...new Set(removeIds)].filter(i => i !== keepId); if (!rm.length) throw new Error('Rien à fusionner.');
  for (const id of rm) { if (!g.errors.some(e => e.id === id)) throw new Error('Erreur à fusionner introuvable.'); g.aliases[id] = keepId; }
  for (const [k, v] of Object.entries(g.aliases)) if (rm.includes(v)) g.aliases[k] = keepId;
  g.errors = g.errors.filter(e => !rm.includes(e.id)); return `${rm.length} erreur(s) fusionnée(s) dans ${keep.code}`; });
/** Qualification par l'enseignant : individuelle (1 id) ou groupée (plusieurs ids), en une seule version. */
export const qualifyErrors = (examId, ids, qualification) => mutate(examId, 'qualification', g => {
  if (!Object.values(QUALIF).includes(qualification)) throw new Error('Qualification inconnue.');
  let n = 0; for (const id of ids) { const e = g.errors.find(x => x.id === id); if (!e) throw new Error('Erreur introuvable.'); e.qualification = qualification; n++; }
  return `${n} erreur(s) → ${QUALIF_LABELS[qualification]}`; });
/** L'IA (ou un outil) peut SUGGÉRER ; la suggestion n'a aucun effet tant que l'enseignant ne l'accepte pas. */
export const suggestQualification = (examId, id, qualification, source = 'ia') => mutate(examId, 'suggestion de qualification', g => { const e = g.errors.find(x => x.id === id); if (!e) throw new Error('Erreur introuvable.'); if (!Object.values(QUALIF).includes(qualification)) throw new Error('Qualification inconnue.'); e.suggestion = { qualification, source, at: now() }; });
export const acceptSuggestion = (examId, id) => mutate(examId, 'suggestion acceptée', g => { const e = g.errors.find(x => x.id === id); if (!e?.suggestion) throw new Error('Aucune suggestion.'); e.qualification = e.suggestion.qualification; e.suggestion = null; return e.code; });
export const rejectSuggestion = (examId, id) => mutate(examId, 'suggestion refusée', g => { const e = g.errors.find(x => x.id === id); if (e) e.suggestion = null; });

/** Retrouve une erreur à partir d'une correction : version d'origine (inchangée) + état actuel (alias de fusion suivis). */
export async function resolveError(examId, version, errorId) {
  const old = await getGridVersion(examId, version); const original = old?.errors.find(e => e.id === errorId) || null;
  const { grid: cur } = await loadCurrent(examId); let id = errorId; const seen = new Set();
  while (cur.aliases[id] && !seen.has(id)) { seen.add(id); id = cur.aliases[id]; }
  const current = cur.errors.find(e => e.id === id) || null;
  return { original, current, mergedInto: id !== errorId ? id : null, existsInCurrent: !!current };
}

/* ---------- Contrôles : création, modèles (import/export) ---------- */
export async function createExamWithGrid(classId, title, template = null) {
  title = str(title); if (!title) throw new Error('Intitulé obligatoire.');
  const e = { id: uid(), classId, title, createdAt: now(), updatedAt: now(), deletedAt: null, currentVersion: 1 };
  const g = emptyGrid(e.id, 1); if (template) applyTemplate(g, template);
  g.changelog.push({ at: now(), action: template ? 'import d’un modèle' : 'création', detail: template ? `${template.title || 'modèle'}` : 'grille vide' });
  await db.batch([['put', 'exams', e], ['put', 'grids', g]]); changed('exams'); return e;
}
export function parseTemplate(text) {
  let t; try { t = JSON.parse(text); } catch { throw new Error('Modèle illisible (JSON invalide).'); }
  if (t?.format !== TEMPLATE_FORMAT) throw new Error("Ce fichier n'est pas un modèle de grille de cette application.");
  for (const k of ['exercises', 'competences', 'errors']) if (!Array.isArray(t[k])) throw new Error(`Modèle incomplet : « ${k} » manquant.`);
  const refs = { c: new Set(), q: new Set(), s: new Set() };
  const need = (set, r, what) => { if (!set.has(r)) throw new Error(`Modèle incohérent : ${what} « ${r} » inconnu(e).`); };
  const uniq = (set, r, what) => { if (!r || set.has(r)) throw new Error(`Modèle incohérent : référence ${what} manquante ou en double (« ${r} »).`); set.add(r); };
  t.competences.forEach(c => uniq(refs.c, c.ref, 'compétence'));
  t.exercises.forEach(x => (x.questions || []).forEach(q => { uniq(refs.q, q.ref, 'question'); (q.subQuestions || []).forEach(s => uniq(refs.s, s.ref, 'sous-question')); }));
  t.exercises.forEach(x => (x.questions || []).forEach(q => (q.competenceRefs || []).forEach(r => need(refs.c, r, 'compétence'))));
  t.errors.forEach(e => { need(refs.q, e.questionRef, 'question'); if (e.subQuestionRef) need(refs.s, e.subQuestionRef, 'sous-question'); if (e.competenceRef) need(refs.c, e.competenceRef, 'compétence'); });
  return t;
}
function applyTemplate(g, t) {
  const map = new Map(); const rid = r => { if (!map.has(r)) map.set(r, uid()); return map.get(r); };
  g.competences = t.competences.map(c => ({ id: rid('c:' + c.ref), code: str(c.code), name: str(c.name), description: str(c.description) }));
  g.exercises = t.exercises.map(x => ({ id: uid(), title: str(x.title), points: num(x.points), statement: str(x.statement), questions: (x.questions || []).map(q => ({
    id: rid('q:' + q.ref), label: str(q.label), statement: str(q.statement), points: num(q.points), competenceIds: (q.competenceRefs || []).map(r => rid('c:' + r)), toVerify: !!q.toVerify, verifyNote: str(q.verifyNote),
    subQuestions: (q.subQuestions || []).map(s => ({ id: rid('s:' + s.ref), label: str(s.label), statement: str(s.statement), toVerify: !!s.toVerify, verifyNote: str(s.verifyNote) })) })) }));
  g.errors = t.errors.map(e => ({ id: uid(), code: str(e.code), title: str(e.title) || str(e.code), description: str(e.description), questionId: rid('q:' + e.questionRef), subQuestionId: e.subQuestionRef ? rid('s:' + e.subQuestionRef) : null,
    competenceId: e.competenceRef ? rid('c:' + e.competenceRef) : null, domain: str(e.domain), interpretation: str(e.interpretation), remediation: str(e.remediation),
    qualification: Object.values(QUALIF).includes(e.qualification) ? e.qualification : QUALIF.A_CONFIRMER, origin: Object.values(ORIGINS).includes(e.origin) ? e.origin : ORIGINS.ANTICIPEE, suggestion: null, placeholder: !!e.placeholder, createdAt: now() }));
}
export async function exportTemplate(examId) {
  const { exam, grid: g } = await loadCurrent(examId);
  return { format: TEMPLATE_FORMAT, schemaVersion: 1, title: exam.title, exportedAt: now(),
    competences: g.competences.map(c => ({ ref: c.id, code: c.code, name: c.name, description: c.description })),
    exercises: g.exercises.map(x => ({ ref: x.id, title: x.title, points: x.points, statement: x.statement, questions: x.questions.map(q => ({ ref: q.id, label: q.label, statement: q.statement, points: q.points, competenceRefs: q.competenceIds, toVerify: q.toVerify, verifyNote: q.verifyNote, subQuestions: q.subQuestions.map(s => ({ ref: s.id, label: s.label, statement: s.statement, toVerify: s.toVerify, verifyNote: s.verifyNote })) })) })),
    errors: g.errors.map(e => ({ code: e.code, title: e.title, description: e.description, questionRef: e.questionId, subQuestionRef: e.subQuestionId, competenceRef: e.competenceId, domain: e.domain, interpretation: e.interpretation, remediation: e.remediation, qualification: e.qualification, origin: e.origin, placeholder: e.placeholder })) };
}

/* ---------- Import CSV de la banque d'erreurs ---------- */
const hnorm = s => normalizeName(String(s ?? '')).normalize('NFD').replace(/[\u0300-\u036f]/g, '');
export async function importErrorsCsv(examId, text) {
  const rows = parseCsv(text).filter(r => r.some(v => v !== null && String(v).trim() !== ''));
  if (!rows.length) throw new Error('Fichier vide.');
  const COLS = ['code', 'intitule', 'description', 'question', 'competence', 'domaine', 'interpretation', 'remediation', 'qualification'];
  let idx = Object.fromEntries(COLS.map((c, i) => [c, i])), body = rows;
  const head = rows[0].map(hnorm);
  if (head.includes('code') || head.includes('intitule')) { idx = {}; head.forEach((h, i) => { const k = h === 'titre' ? 'intitule' : h; if (COLS.includes(k)) idx[k] = i; }); body = rows.slice(1); }
  if (idx.intitule === undefined || idx.question === undefined) throw new Error('Colonnes « intitulé » et « question » obligatoires.');
  const cell = (r, k) => (idx[k] === undefined ? '' : String(r[idx[k]] ?? '').trim());
  const rejected = []; let added = 0;
  if (!body.length) return { added: 0, rejected };
  await mutate(examId, 'import CSV d’erreurs', g => {
    body.forEach((r, i) => {
      const line = i + 1 + (body === rows ? 0 : 1);
      try {
        const qref = cell(r, 'question'); let q = null;
        const m = qref.match(/^(\d+)\.(\d+)$/); if (m) q = g.exercises[m[1] - 1]?.questions[m[2] - 1];
        if (!q) q = g.exercises.flatMap(x => x.questions).find(x => hnorm(x.label) === hnorm(qref));
        if (!q) throw new Error(`question « ${qref} » introuvable`);
        const cn = cell(r, 'competence'); let comp = null;
        if (cn) { comp = g.competences.find(c => hnorm(c.name) === hnorm(cn) || (c.code && hnorm(c.code) === hnorm(cn))); if (!comp) throw new Error(`compétence « ${cn} » inconnue`); }
        const ql = hnorm(cell(r, 'qualification')); const qualification = ql.startsWith('ponct') ? QUALIF.PONCTUELLE : ql.startsWith('diff') ? QUALIF.DIFFICULTE : QUALIF.A_CONFIRMER;
        const e = cleanError(g, { code: cell(r, 'code'), title: cell(r, 'intitule'), description: cell(r, 'description'), questionId: q.id, competenceId: comp?.id || null, domain: cell(r, 'domaine') || comp?.name || '', interpretation: cell(r, 'interpretation'), remediation: cell(r, 'remediation'), qualification, origin: ORIGINS.ANTICIPEE },
          { id: uid(), suggestion: null, placeholder: false, subQuestionId: null, createdAt: now() });
        if (!e.code) e.code = `E${g.errors.length + 1}`;
        g.errors.push(e); added++;
      } catch (er) { rejected.push({ line, reason: er.message }); }
    });
    if (!added) throw new Error('Aucune ligne valide : ' + rejected.slice(0, 3).map(x => `ligne ${x.line} (${x.reason})`).join(' ; '));
    return `${added} erreur(s) importée(s), ${rejected.length} rejetée(s)`;
  });
  return { added, rejected };
}

/* ---------- Contrôles de cohérence et comparaison ---------- */
export function validateGrid(g) {
  const w = [];
  for (const [i, ex] of g.exercises.entries()) {
    const sum = ex.questions.reduce((n, q) => n + q.points, 0);
    if (ex.questions.length && Math.abs(sum - ex.points) > 1e-9) w.push({ level: 'warn', text: `Exercice ${i + 1} : ${ex.points} pt annoncés mais ${sum} pt au total dans les questions.` });
    if (!ex.questions.length) w.push({ level: 'info', text: `Exercice ${i + 1} : aucune question.` });
  }
  const tv = g.exercises.flatMap(x => x.questions.flatMap(q => [q.toVerify && `question ${refOf(g, q.id)}`, ...q.subQuestions.filter(s => s.toVerify).map(s => `question ${refOf(g, q.id)} (${s.label})`)])).filter(Boolean);
  if (tv.length) w.push({ level: 'warn', text: `À vérifier manuellement : ${tv.join(', ')}.` });
  const ph = g.errors.filter(e => e.placeholder).length; if (ph) w.push({ level: 'warn', text: `${ph} erreur(s) au libellé « à renseigner ».` });
  const nc = g.errors.filter(e => e.qualification === QUALIF.A_CONFIRMER).length; if (nc) w.push({ level: 'info', text: `${nc} erreur(s) « À confirmer ».` });
  const nocomp = g.errors.filter(e => !e.competenceId).length; if (nocomp) w.push({ level: 'info', text: `${nocomp} erreur(s) sans compétence associée.` });
  const seen = new Set(), dup = new Set(); g.errors.forEach(e => { if (seen.has(e.code)) dup.add(e.code); seen.add(e.code); });
  if (dup.size) w.push({ level: 'warn', text: `Codes en double : ${[...dup].join(', ')} (les codes ne sont pas des identifiants).` });
  return w;
}
export function diffGrids(a, b) {
  const flat = g => ({ questions: g.exercises.flatMap(x => x.questions.map(q => [q.id, `${q.label}`, JSON.stringify([q.statement, q.points, q.competenceIds, q.subQuestions])])), competences: g.competences.map(c => [c.id, c.name, JSON.stringify(c)]), errors: g.errors.map(e => [e.id, e.code, JSON.stringify(e)]) });
  const A = flat(a), B = flat(b), out = {};
  for (const k of Object.keys(A)) { const ma = new Map(A[k].map(x => [x[0], x])), mb = new Map(B[k].map(x => [x[0], x]));
    out[k] = { added: [...mb.values()].filter(x => !ma.has(x[0])).map(x => x[1]), removed: [...ma.values()].filter(x => !mb.has(x[0])).map(x => x[1]), changed: [...mb.values()].filter(x => ma.has(x[0]) && ma.get(x[0])[2] !== x[2]).map(x => x[1]) }; }
  return out;
}
