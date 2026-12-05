// Services métier. Toutes les écritures passent ici et sont immédiatement persistées (sauvegarde automatique).
// Séparation anonymisation : listStudents()/correctionList() ne renvoient JAMAIS de nom.
import * as db from './db.js';
import { uid, now, normalizeName } from './util.js';
import { findBatchDuplicates } from './importer.js';

export const events = new EventTarget();
const changed = (what) => events.dispatchEvent(new CustomEvent('changed', { detail: what }));

export const PRESENCE = { PRESENT: 'present', ABSENT: 'absent' };
export const CORRECTION = { NON_EVALUE: 'non_evalue', EN_COURS: 'en_cours', TERMINE: 'termine' };
export const CORRECTION_LABELS = { non_evalue: 'Non évalué', en_cours: 'Correction en cours', termine: 'Correction terminée' };

/* ---------- Classes ---------- */
export async function createClass(name) {
  name = String(name ?? '').trim();
  if (!name) throw new Error('Le nom de la classe est obligatoire.');
  const existing = (await listClasses()).find(c => normalizeName(c.name) === normalizeName(name));
  if (existing) throw new Error(`La classe « ${existing.name} » existe déjà.`);
  const c = { id: uid(), name, createdAt: now(), updatedAt: now(), deletedAt: null };
  await db.put('classes', c); changed('classes'); return c;
}
export async function updateClass(id, patch) {
  const c = await db.get('classes', id); if (!c) throw new Error('Classe introuvable.');
  const name = String(patch.name ?? c.name).trim(); if (!name) throw new Error('Nom vide.');
  Object.assign(c, { name, updatedAt: now() });
  await db.put('classes', c); changed('classes'); return c;
}
export const listClasses = async () => (await db.getAll('classes')).filter(c => !c.deletedAt).sort((a, b) => a.name.localeCompare(b.name, 'fr'));
export const getClass = id => db.get('classes', id);
/** Suppression douce : rien n'est détruit, la classe passe à la corbeille. */
export async function archiveClass(id) {
  const c = await db.get('classes', id); c.deletedAt = now(); await db.put('classes', c); changed('classes');
}
export async function restoreClass(id) {
  const c = await db.get('classes', id); c.deletedAt = null; await db.put('classes', c); changed('classes');
}
export const listArchivedClasses = async () => (await db.getAll('classes')).filter(c => c.deletedAt);

/* ---------- Élèves ---------- */
const sortByNumber = (a, b) => a.number - b.number;
/** Sans noms. */
export async function listStudents(classId, { includeDeleted = false } = {}) {
  return (await db.getAll('students', 'classId', classId)).filter(s => includeDeleted || !s.deletedAt).sort(sortByNumber);
}
/** Gestion de classe uniquement : élèves + noms. Ne jamais appeler depuis un écran de correction. */
export async function listStudentsWithIdentity(classId, opts) {
  const students = await listStudents(classId, opts);
  const ids = await Promise.all(students.map(s => db.get('identities', s.id)));
  return students.map((s, i) => ({ ...s, name: ids[i]?.name ?? '' }));
}
export const getIdentity = async studentId => (await db.get('identities', studentId))?.name ?? '';

async function assertNoDuplicate(classId, number, name, ignoreId = null) {
  const list = await listStudentsWithIdentity(classId);
  const key = normalizeName(name);
  for (const s of list) {
    if (s.id === ignoreId) continue;
    if (s.number === number) throw new Error(`Le numéro ${number} est déjà utilisé dans cette classe.`);
    if (normalizeName(s.name) === key) throw new Error(`Un élève portant ce nom existe déjà (n° ${s.number}).`);
  }
}
export async function addStudent(classId, number, name) {
  number = Number(number);
  if (!Number.isInteger(number) || number < 1) throw new Error('Numéro invalide.');
  if (!String(name ?? '').trim()) throw new Error('Nom obligatoire.');
  await assertNoDuplicate(classId, number, name);
  const s = { id: uid(), classId, number, createdAt: now(), updatedAt: now(), deletedAt: null };
  await db.batch([['put', 'students', s], ['put', 'identities', { studentId: s.id, name }]]); // nom conservé tel quel
  changed('students'); return s;
}
export async function updateStudent(id, { number, name }) {
  const s = await db.get('students', id), ident = await db.get('identities', id);
  const nn = number !== undefined ? Number(number) : s.number, nm = name !== undefined ? name : ident.name;
  await assertNoDuplicate(s.classId, nn, nm, id);
  s.number = nn; s.updatedAt = now();
  await db.batch([['put', 'students', s], ['put', 'identities', { studentId: id, name: nm }]]);
  changed('students');
}
/** Suppression douce : les corrections et présences restent en base. */
export async function deleteStudent(id) { const s = await db.get('students', id); s.deletedAt = now(); await db.put('students', s); changed('students'); }
export async function restoreStudent(id) {
  const s = await db.get('students', id), name = await getIdentity(id);
  await assertNoDuplicate(s.classId, s.number, name, id);
  s.deletedAt = null; await db.put('students', s); changed('students');
}

/** Importation : renvoie un rapport. mode 'ajouter' (saute les doublons) ; jamais d'écrasement silencieux. */
export async function previewImport(classId, parsed) {
  const existing = await listStudentsWithIdentity(classId);
  const exN = new Set(existing.map(s => s.number)), exName = new Set(existing.map(s => normalizeName(s.name)));
  const batchDup = findBatchDuplicates(parsed.students, normalizeName);
  const dupRows = new Set(batchDup.map(d => d.rowIndex));
  const toAdd = [], conflicts = [];
  for (const s of parsed.students) {
    if (exN.has(s.number) || exName.has(normalizeName(s.name)) || dupRows.has(s.rowIndex)) conflicts.push(s); else toAdd.push(s);
  }
  return { toAdd, conflicts, batchDup };
}
export async function commitImport(classId, students) {
  const ops = [], created = [];
  for (const st of students) {
    const s = { id: uid(), classId, number: st.number, createdAt: now(), updatedAt: now(), deletedAt: null };
    ops.push(['put', 'students', s], ['put', 'identities', { studentId: s.id, name: st.name }]); created.push(s);
  }
  await db.batch(ops); changed('students'); return created.length;
}

/* ---------- Contrôles (LOT 1 : enveloppe minimale ; la structure détaillée arrive au LOT 2) ---------- */
export async function createExam(classId, title) {
  title = String(title ?? '').trim(); if (!title) throw new Error('Intitulé obligatoire.');
  const e = { id: uid(), classId, title, createdAt: now(), updatedAt: now(), deletedAt: null, structureVersion: 1 };
  await db.put('exams', e); changed('exams'); return e;
}
export const listExams = async classId => (await db.getAll('exams', 'classId', classId)).filter(e => !e.deletedAt).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
export const getExam = id => db.get('exams', id);

/* ---------- Présences / statuts ---------- */
const attId = (examId, studentId) => `${examId}:${studentId}`;
const defaults = (examId, studentId) => ({ id: attId(examId, studentId), examId, studentId, presence: PRESENCE.PRESENT, correctionStatus: CORRECTION.NON_EVALUE, updatedAt: null });

async function upsertAttendance(examId, studentId, patch) {
  const cur = (await db.get('attendance', attId(examId, studentId))) || defaults(examId, studentId);
  const next = { ...cur, ...patch, updatedAt: now() }; // fusion : aucun champ existant (réponses futures incluses) n'est perdu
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
/** Sans noms. Un élève sans enregistrement est présent / non évalué par défaut. */
export async function listAttendance(examId, classId) {
  const [students, recs] = await Promise.all([listStudents(classId), db.getAll('attendance', 'examId', examId)]);
  const map = new Map(recs.map(r => [r.studentId, r]));
  return students.map(s => ({ ...defaults(examId, s.id), ...(map.get(s.id) || {}), number: s.number }));
}
/** Liste de correction : uniquement les présents, numéros seulement. */
export async function correctionList(examId, classId) {
  return (await listAttendance(examId, classId)).filter(a => a.presence === PRESENCE.PRESENT)
    .map(({ studentId, number, correctionStatus }) => ({ studentId, number, correctionStatus }));
}
export async function examSummary(examId, classId) {
  const att = await listAttendance(examId, classId);
  const present = att.filter(a => a.presence === PRESENCE.PRESENT);
  const c = k => present.filter(a => a.correctionStatus === k).length;
  return { total: att.length, present: present.length, absent: att.length - present.length,
    non_evalue: c(CORRECTION.NON_EVALUE), en_cours: c(CORRECTION.EN_COURS), termine: c(CORRECTION.TERMINE) };
}
