// Export / import de sauvegarde avec empreinte SHA-256 et contrôle d'intégrité.
import * as db from './db.js';
import { sha256, now } from './util.js';
export const APP_VERSION = '1.2.0-lot3';
export const SCHEMA_VERSION = 2; // 2 : ajout des grilles versionnées (les sauvegardes v1 restent restaurables)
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
  const gk = new Set();
  for (const g of data.grids || []) {
    if (!exams.has(g.examId)) issues.push(`Grille ${g.id} : contrôle inconnu`);
    const qs = new Set(g.exercises.flatMap(x => x.questions.map(q => q.id))), cs = new Set(g.competences.map(c => c.id));
    const subs = new Set(g.exercises.flatMap(x => x.questions.flatMap(q => q.subQuestions.map(s => s.id))));
    const all = [...g.exercises.map(x => x.id), ...qs, ...cs, ...subs, ...g.errors.map(e => e.id)];
    if (new Set(all).size !== all.length) issues.push(`Grille ${g.id} : identifiants en double`);
    for (const e of g.errors) { if (!qs.has(e.questionId)) issues.push(`Grille ${g.id} : erreur ${e.code} sans question valide`); if (e.competenceId && !cs.has(e.competenceId)) issues.push(`Grille ${g.id} : erreur ${e.code} avec compétence inconnue`); if (e.subQuestionId && !subs.has(e.subQuestionId)) issues.push(`Grille ${g.id} : erreur ${e.code} avec sous-question inconnue`); }
    gk.add(g.id);
  }
  for (const e of data.exams || []) if ((data.grids || []).length && e.currentVersion && !gk.has(`${e.id}:v${e.currentVersion}`) && (data.grids || []).some(g => g.examId === e.id)) issues.push(`Contrôle « ${e.title} » : version courante introuvable`);
  const gmap = new Map((data.grids || []).map(g => [g.id, g]));
  for (const a of data.attendance || []) for (const [k, r] of Object.entries(a.answers || {})) {
    const g = gmap.get(`${a.examId}:v${r.gridVersion}`);
    if (!g) { issues.push(`Correction ${a.id} : version de grille ${r.gridVersion} introuvable`); continue; }
    if (!['traitee', 'non_traitee', 'non_evaluee'].includes(r.status)) issues.push(`Correction ${a.id} : statut de réponse inconnu`);
    if (k !== (r.subQuestionId ? `${r.questionId}:${r.subQuestionId}` : r.questionId)) issues.push(`Correction ${a.id} : clé de réponse incohérente`);
    if (!g.exercises.some(x => x.questions.some(q => q.id === r.questionId))) issues.push(`Correction ${a.id} : question absente de la version ${r.gridVersion}`);
    if (r.status !== 'traitee' && r.errorIds.length) issues.push(`Correction ${a.id} : erreurs sur une réponse non traitée`);
    for (const id of r.errorIds) if (!g.errors.some(e => e.id === id)) issues.push(`Correction ${a.id} : erreur absente de la version ${r.gridVersion}`);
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
