// Gestion de classe (classes, élèves, import) — module « identité » : il lit les noms.
// Jamais importé par les modules de correction (store.js, grid.js) : vérifié par un test statique.
import * as db from './db.js';
import { uid, now, normalizeName } from './util.js';
import { findBatchDuplicates } from './importer.js';
import { changed } from './events.js';
import { listStudents } from './store.js';
import * as ID from './identities.js';

/* ---------- Classes ---------- */
export const listClasses = async () => (await db.getAll('classes')).filter(c => !c.deletedAt).sort((a, b) => a.name.localeCompare(b.name, 'fr'));
export const getClass = id => db.get('classes', id);
export const listArchivedClasses = async () => (await db.getAll('classes')).filter(c => c.deletedAt);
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
  Object.assign(c, { name, updatedAt: now() }); await db.put('classes', c); changed('classes'); return c;
}
/** Suppression douce : rien n'est détruit. */
export async function archiveClass(id) { const c = await db.get('classes', id); c.deletedAt = now(); await db.put('classes', c); changed('classes'); }
export async function restoreClass(id) { const c = await db.get('classes', id); c.deletedAt = null; await db.put('classes', c); changed('classes'); }

/* ---------- Élèves (avec identité) ---------- */
export async function listStudentsWithIdentity(classId, opts) {
  const students = await listStudents(classId, opts);
  const names = await ID.getNames(students.map(s => s.id));
  return students.map(s => ({ ...s, name: names.get(s.id) ?? '' }));
}
export const getIdentity = studentId => ID.getName(studentId);

async function assertNoDuplicate(classId, number, name, ignoreId = null) {
  const key = normalizeName(name);
  for (const s of await listStudentsWithIdentity(classId)) {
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
  await db.batch([['put', 'students', s], await ID.putNameOp(s.id, name)]); // nom conservé tel quel
  changed('students'); return s;
}
export async function updateStudent(id, { number, name }) {
  const s = await db.get('students', id), cur = await ID.getName(id);
  const nn = number !== undefined ? Number(number) : s.number, nm = name !== undefined ? name : cur;
  await assertNoDuplicate(s.classId, nn, nm, id);
  s.number = nn; s.updatedAt = now();
  await db.batch([['put', 'students', s], await ID.putNameOp(id, nm)]); changed('students');
}
/** Suppression douce : présences et corrections conservées. */
export async function deleteStudent(id) { const s = await db.get('students', id); s.deletedAt = now(); await db.put('students', s); changed('students'); }
export async function restoreStudent(id) {
  const s = await db.get('students', id);
  await assertNoDuplicate(s.classId, s.number, await ID.getName(id), id);
  s.deletedAt = null; await db.put('students', s); changed('students');
}

/** Importation : jamais d'écrasement silencieux ; les doublons sont écartés et signalés. */
export async function previewImport(classId, parsed) {
  const existing = await listStudentsWithIdentity(classId);
  const exN = new Set(existing.map(s => s.number)), exName = new Set(existing.map(s => normalizeName(s.name)));
  const batchDup = findBatchDuplicates(parsed.students, normalizeName);
  const dupRows = new Set(batchDup.map(d => d.rowIndex));
  const toAdd = [], conflicts = [];
  for (const s of parsed.students) (exN.has(s.number) || exName.has(normalizeName(s.name)) || dupRows.has(s.rowIndex) ? conflicts : toAdd).push(s);
  return { toAdd, conflicts, batchDup };
}
export async function commitImport(classId, students) {
  const ops = [];
  for (const st of students) {
    const s = { id: uid(), classId, number: st.number, createdAt: now(), updatedAt: now(), deletedAt: null };
    ops.push(['put', 'students', s], await ID.putNameOp(s.id, st.name));
  }
  await db.batch(ops); changed('students'); return students.length;
}
