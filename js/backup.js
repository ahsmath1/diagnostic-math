// Export / import de sauvegarde avec empreinte SHA-256 et contrôle d'intégrité.
import * as db from './db.js';
import { sha256, now } from './util.js';
export const APP_VERSION = '1.0.0-lot1';
export const SCHEMA_VERSION = 1;
export const FORMAT = 'diagnostic-maths-backup';

export async function buildBackup() {
  const data = await db.dumpAll();
  delete data.meta; // les métadonnées techniques (ex. instantané de pré-restauration) ne font pas partie de la sauvegarde
  const counts = Object.fromEntries(Object.entries(data).map(([k, v]) => [k, v.length]));
  const json = JSON.stringify(data);
  return { format: FORMAT, schemaVersion: SCHEMA_VERSION, appVersion: APP_VERSION, exportedAt: now(), counts, sha256: await sha256(json), data };
}

/** Contrôle d'intégrité référentielle d'un jeu de données. Renvoie une liste de problèmes (vide = OK). */
export function checkData(data) {
  const issues = [];
  const ids = n => new Set((data[n] || []).map(r => r.id));
  const classes = ids('classes'), students = ids('students'), exams = ids('exams');
  const identities = new Set((data.identities || []).map(r => r.studentId));
  const numbers = new Map();
  for (const s of data.students || []) {
    if (!classes.has(s.classId)) issues.push(`Élève ${s.id} : classe inconnue`);
    if (!identities.has(s.id)) issues.push(`Élève n° ${s.number} : identité manquante`);
    if (!s.deletedAt) { const k = `${s.classId}#${s.number}`; if (numbers.has(k)) issues.push(`Numéro ${s.number} en double dans une classe`); numbers.set(k, 1); }
  }
  for (const i of data.identities || []) if (!students.has(i.studentId)) issues.push(`Identité orpheline ${i.studentId}`);
  for (const e of data.exams || []) if (!classes.has(e.classId)) issues.push(`Contrôle « ${e.title} » : classe inconnue`);
  for (const a of data.attendance || []) {
    if (!exams.has(a.examId)) issues.push(`Présence ${a.id} : contrôle inconnu`);
    if (!students.has(a.studentId)) issues.push(`Présence ${a.id} : élève inconnu`);
  }
  return issues;
}
export const checkIntegrity = async () => { const d = await db.dumpAll(); return checkData(d); };

export async function validateBackup(text) {
  let b; try { b = JSON.parse(text); } catch { throw new Error("Fichier illisible : ce n'est pas du JSON valide."); }
  if (b?.format !== FORMAT) throw new Error("Ce fichier n'est pas une sauvegarde de cette application.");
  if (b.schemaVersion > SCHEMA_VERSION) throw new Error('Sauvegarde issue d’une version plus récente : mettez l’application à jour.');
  if (!b.data || typeof b.data !== 'object') throw new Error('Sauvegarde incomplète (données absentes).');
  const sum = await sha256(JSON.stringify(b.data));
  if (sum !== b.sha256) throw new Error("Empreinte invalide : le fichier a été modifié ou est corrompu. Restauration refusée.");
  for (const [k, n] of Object.entries(b.counts || {})) if ((b.data[k] || []).length !== n) throw new Error(`Comptage incohérent pour « ${k} ».`);
  const issues = checkData(b.data);
  if (issues.length) throw new Error('Incohérences détectées : ' + issues.slice(0, 5).join(' ; '));
  return b;
}

/** Restauration : instantané automatique de l'état actuel, puis remplacement atomique. */
export async function restoreBackup(b) {
  const snapshot = await buildBackup();
  await db.put('meta', { key: 'preRestoreSnapshot', value: snapshot, savedAt: now() });
  const data = { ...b.data, meta: [{ key: 'preRestoreSnapshot', value: snapshot, savedAt: now() }] };
  await db.replaceAll(data);
}
