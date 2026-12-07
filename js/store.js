// Services de CORRECTION : contrôles, présences, statuts, réponses. AUCUN accès aux noms (ni import de roster.js / identities.js).
import * as db from './db.js';
import { now } from './util.js';
import { events, changed } from './events.js';
import * as G from './grid.js';
import { answerSlots, deriveStatus, studentProgress } from './analysis.js';

export { events };
export const PRESENCE = { PRESENT: 'present', ABSENT: 'absent' };
export const CORRECTION = { NON_EVALUE: 'non_evalue', EN_COURS: 'en_cours', TERMINE: 'termine' };
export const CORRECTION_LABELS = { non_evalue: 'Non évalué', en_cours: 'Correction en cours', termine: 'Correction terminée' };
export const ANSWER_STATUS = { TRAITEE: 'traitee', NON_TRAITEE: 'non_traitee', NON_EVALUEE: 'non_evaluee' };

/** Élèves sans noms. */
export async function listStudents(classId, { includeDeleted = false } = {}) {
  return (await db.getAll('students', 'classId', classId)).filter(s => includeDeleted || !s.deletedAt).sort((a, b) => a.number - b.number);
}

/* ---------- Contrôles ---------- */
export const createExam = (classId, title) => G.createExamWithGrid(classId, title, null);
export const getExam = id => db.get('exams', id);
export const listExams = async classId => (await db.getAll('exams', 'classId', classId)).filter(e => !e.deletedAt).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
export const listArchivedExams = async classId => (await db.getAll('exams', 'classId', classId)).filter(e => e.deletedAt);
export async function renameExam(id, title) {
  title = String(title ?? '').trim(); if (!title) throw new Error('Intitulé obligatoire.');
  const e = await db.get('exams', id); e.title = title; e.updatedAt = now(); await db.put('exams', e); changed('exams');
}
/** Suppression douce : grille, présences et corrections restent en base. */
export async function archiveExam(id) { const e = await db.get('exams', id); e.deletedAt = now(); await db.put('exams', e); changed('exams'); }
export async function restoreExam(id) { const e = await db.get('exams', id); e.deletedAt = null; await db.put('exams', e); changed('exams'); }
/** Copie de la STRUCTURE (grille courante) seulement : jamais les corrections. */
export async function duplicateExam(id) {
  const e = await db.get('exams', id), tpl = await G.exportTemplate(id);
  return G.createExamWithGrid(e.classId, `${e.title} (copie)`, tpl);
}

/* ---------- Présences / statuts ---------- */
const attId = (examId, studentId) => `${examId}:${studentId}`;
const defaults = (examId, studentId) => ({ id: attId(examId, studentId), examId, studentId, presence: PRESENCE.PRESENT, correctionStatus: CORRECTION.NON_EVALUE, answers: {}, updatedAt: null });

/** Écriture atomique (lecture + fusion + écriture dans une seule transaction) : aucune mise à jour perdue. patch = objet ou fonction(enregistrement) -> objet. */
async function upsertAttendance(examId, studentId, patch) {
  const next = await db.rmw('attendance', attId(examId, studentId), cur => {
    const base = cur || defaults(examId, studentId);
    return { ...base, ...(typeof patch === 'function' ? patch(base) : patch), updatedAt: now() }; // fusion : aucun champ existant n'est perdu
  });
  changed('attendance'); return next;
}
export const setPresence = (examId, studentId, presence) => {
  if (!Object.values(PRESENCE).includes(presence)) throw new Error('Statut de présence inconnu.');
  return upsertAttendance(examId, studentId, { presence });
};
export const setCorrectionStatus = (examId, studentId, correctionStatus) => {
  if (!Object.values(CORRECTION).includes(correctionStatus)) throw new Error('Statut de correction inconnu.');
  return upsertAttendance(examId, studentId, { correctionStatus });
};
export async function listAttendance(examId, classId) {
  const [students, recs] = await Promise.all([listStudents(classId), db.getAll('attendance', 'examId', examId)]);
  const map = new Map(recs.map(r => [r.studentId, r]));
  return students.map(s => ({ ...defaults(examId, s.id), ...(map.get(s.id) || {}), number: s.number }));
}
export async function correctionList(examId, classId) {
  return (await listAttendance(examId, classId)).filter(a => a.presence === PRESENCE.PRESENT)
    .map(({ studentId, number, correctionStatus }) => ({ studentId, number, correctionStatus }));
}
/** derived=true : états généraux déduits des réponses enregistrées (écrans). Par défaut : états stockés (compatibilité LOT 1/2). */
export async function examSummary(examId, classId, { derived = false } = {}) {
  const att = await listAttendance(examId, classId), slots = derived ? answerSlots(await G.getCurrentGrid(examId)) : null;
  const present = att.filter(a => a.presence === PRESENCE.PRESENT).map(a => ({ ...a, st: derived ? deriveStatus(a.correctionStatus, a.answers || {}, slots) : a.correctionStatus }));
  const c = k => present.filter(a => a.st === k).length;
  return { total: att.length, present: present.length, absent: att.length - present.length, non_evalue: c('non_evalue'), en_cours: c('en_cours'), termine: c('termine') };
}

/* ---------- Réponses corrigées ----------
   Chaque réponse mémorise la VERSION de grille utilisée : relue plus tard avec la grille d'origine, elle reste exacte.
   Clé d'une réponse : idQuestion, ou idQuestion:idSousQuestion. L'état général de l'élève est recalculé à chaque écriture, dans la même transaction. */
const KEY = (questionId, subQuestionId) => (subQuestionId ? `${questionId}:${subQuestionId}` : questionId);

/** Enregistre une ou plusieurs réponses d'un élève en UNE transaction. item = {questionId, subQuestionId?, status, errorIds?, gridVersion?}.
 *  gridVersion absent = grille courante ; une réponse déjà corrigée sous une ancienne version se modifie avec CETTE version (jamais de recalcul rétroactif). */
export async function setAnswers(examId, studentId, items) {
  const cur = await G.getCurrentGrid(examId), versions = items.some(i => i.gridVersion && i.gridVersion !== cur.version) ? await G.loadAllVersions(examId) : new Map();
  const pre = (await db.get('attendance', attId(examId, studentId))) || defaults(examId, studentId);
  if (pre.presence === PRESENCE.ABSENT) throw new Error('Élève absent : aucune erreur ne peut lui être attribuée.');
  const prepared = [];
  for (const it of items) {
    const { questionId, subQuestionId = null, status, errorIds = [] } = it;
    if (!Object.values(ANSWER_STATUS).includes(status)) throw new Error('Statut de question inconnu.');
    const ver = it.gridVersion ?? cur.version, g = ver === cur.version ? cur : versions.get(ver);
    if (!g) throw new Error('Version de grille inconnue.');
    const q = g.exercises.flatMap(x => x.questions).find(x => x.id === questionId);
    if (!q) throw new Error(ver === cur.version ? 'Question inconnue dans la grille courante.' : `Question inconnue dans la version ${ver}.`);
    if (subQuestionId && !q.subQuestions.some(s => s.id === subQuestionId)) throw new Error('Sous-question inconnue.');
    if (status !== ANSWER_STATUS.TRAITEE && errorIds.length) throw new Error('Une question non traitée / non évaluée ne peut pas porter d’erreur.');
    for (const id of errorIds) {
      const e = g.errors.find(x => x.id === id);
      if (!e) throw new Error(ver === cur.version ? 'Erreur inconnue dans la grille courante.' : `Erreur inconnue dans la version ${ver}.`);
      if (e.questionId !== questionId) throw new Error("Cette erreur n'appartient pas à cette question.");
      if (e.subQuestionId && e.subQuestionId !== subQuestionId) throw new Error('Cette erreur vise une autre sous-question.');
    }
    prepared.push({ key: KEY(questionId, subQuestionId), questionId, subQuestionId, status, errorIds: [...new Set(errorIds)], gridVersion: ver });
  }
  if (prepared.some(p => p.gridVersion === cur.version)) await G.lockCurrent(examId, 'première correction enregistrée');
  const slots = answerSlots(cur);
  return upsertAttendance(examId, studentId, rec => {
    if (rec.presence === PRESENCE.ABSENT) throw new Error('Élève absent : aucune erreur ne peut lui être attribuée.');
    const answers = { ...(rec.answers || {}) };
    for (const p of prepared) answers[p.key] = { questionId: p.questionId, subQuestionId: p.subQuestionId, status: p.status, errorIds: p.errorIds, gridVersion: p.gridVersion, at: now() };
    return { answers, correctionStatus: deriveStatus(rec.correctionStatus, answers, slots) };
  });
}
export const setAnswer = (examId, studentId, questionId, { subQuestionId = null, status, errorIds = [], gridVersion } = {}) =>
  setAnswers(examId, studentId, [{ questionId, subQuestionId, status, errorIds, gridVersion }]);
export async function clearAnswer(examId, studentId, questionId, subQuestionId = null) {
  const slots = answerSlots(await G.getCurrentGrid(examId));
  if (!(await db.get('attendance', attId(examId, studentId)))) return;
  return upsertAttendance(examId, studentId, rec => { const answers = { ...(rec.answers || {}) }; delete answers[KEY(questionId, subQuestionId)]; return { answers, correctionStatus: deriveStatus(rec.correctionStatus, answers, slots) }; });
}
export async function getAnswers(examId, studentId) { return (await db.get('attendance', attId(examId, studentId)))?.answers || {}; }

/** « Terminer la correction » : refusé tant qu'une case n'a pas reçu de statut explicite (traitée / non traitée / non évaluée). */
export async function finishCorrection(examId, studentId) {
  const slots = answerSlots(await G.getCurrentGrid(examId));
  return upsertAttendance(examId, studentId, rec => {
    if (rec.presence === PRESENCE.ABSENT) throw new Error('Élève absent : pas de correction.');
    const p = studentProgress(slots, rec.answers || {});
    if (!p.complete) throw new Error(`Correction incomplète : ${p.sans} case(s) sans statut.`);
    return { correctionStatus: CORRECTION.TERMINE };
  });
}
export async function reopenCorrection(examId, studentId) {
  const slots = answerSlots(await G.getCurrentGrid(examId));
  return upsertAttendance(examId, studentId, rec => ({ correctionStatus: deriveStatus(CORRECTION.EN_COURS, rec.answers || {}, slots) }));
}

/** Toutes les données des écrans de correction, SANS noms. Les états généraux sont ceux déduits des réponses enregistrées. */
export async function correctionData(examId) {
  const exam = await getExam(examId); if (!exam) throw new Error('Contrôle introuvable.');
  const [cls, grid, versions, att] = await Promise.all([db.get('classes', exam.classId), G.getCurrentGrid(examId), G.loadAllVersions(examId), listAttendance(examId, exam.classId)]);
  const slots = answerSlots(grid);
  const students = att.filter(a => a.presence === PRESENCE.PRESENT).map(a => ({ studentId: a.studentId, number: a.number, storedStatus: a.correctionStatus, correctionStatus: deriveStatus(a.correctionStatus, a.answers || {}, slots), answers: a.answers || {} }));
  return { exam, className: cls?.name ?? '', grid, versions, slots, students, absentCount: att.length - students.length, total: att.length };
}
