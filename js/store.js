// Services de CORRECTION : contrôles, présences, statuts, réponses. AUCUN accès aux noms (ni import de roster.js / identities.js).
import * as db from './db.js';
import { now } from './util.js';
import { events, changed } from './events.js';
import * as G from './grid.js';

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

async function upsertAttendance(examId, studentId, patch) {
  const cur = (await db.get('attendance', attId(examId, studentId))) || defaults(examId, studentId);
  const next = { ...cur, ...patch, updatedAt: now() }; // fusion : aucun champ existant n'est perdu
  await db.put('attendance', next); changed('attendance'); return next;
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
export async function examSummary(examId, classId) {
  const att = await listAttendance(examId, classId);
  const present = att.filter(a => a.presence === PRESENCE.PRESENT);
  const c = k => present.filter(a => a.correctionStatus === k).length;
  return { total: att.length, present: present.length, absent: att.length - present.length, non_evalue: c('non_evalue'), en_cours: c('en_cours'), termine: c('termine') };
}

/* ---------- Réponses corrigées (socle de données du LOT 3 ; pas d'interface de saisie au LOT 2) ----------
   Chaque réponse mémorise la VERSION de grille utilisée : relue plus tard avec la grille d'origine, elle reste exacte. */
export async function setAnswer(examId, studentId, questionId, { subQuestionId = null, status, errorIds = [] }) {
  if (!Object.values(ANSWER_STATUS).includes(status)) throw new Error('Statut de question inconnu.');
  const rec = (await db.get('attendance', attId(examId, studentId))) || defaults(examId, studentId);
  if (rec.presence === PRESENCE.ABSENT) throw new Error('Élève absent : aucune erreur ne peut lui être attribuée.');
  const g = await G.getCurrentGrid(examId);
  const q = g.exercises.flatMap(x => x.questions).find(x => x.id === questionId);
  if (!q) throw new Error('Question inconnue dans la grille courante.');
  if (subQuestionId && !q.subQuestions.some(s => s.id === subQuestionId)) throw new Error('Sous-question inconnue.');
  if (status !== ANSWER_STATUS.TRAITEE && errorIds.length) throw new Error('Une question non traitée / non évaluée ne peut pas porter d’erreur.');
  for (const id of errorIds) if (!g.errors.some(e => e.id === id)) throw new Error('Erreur inconnue dans la grille courante.');
  await G.lockCurrent(examId, 'première correction enregistrée');
  const key = subQuestionId ? `${questionId}:${subQuestionId}` : questionId;
  const answers = { ...(rec.answers || {}), [key]: { questionId, subQuestionId, status, errorIds: [...new Set(errorIds)], gridVersion: g.version, at: now() } };
  return upsertAttendance(examId, studentId, { answers });
}
export async function clearAnswer(examId, studentId, questionId, subQuestionId = null) {
  const rec = await db.get('attendance', attId(examId, studentId)); if (!rec) return;
  const answers = { ...(rec.answers || {}) }; delete answers[subQuestionId ? `${questionId}:${subQuestionId}` : questionId];
  return upsertAttendance(examId, studentId, { answers });
}
export async function getAnswers(examId, studentId) { return (await db.get('attendance', attId(examId, studentId)))?.answers || {}; }
