// SEUL module qui lit/écrit les noms. Importé uniquement par roster.js (gestion de classe) et main.js (écran de présences, sur demande).
// Les modules de correction (store.js, grid.js) ne doivent JAMAIS l'importer : vérifié par un test statique.
// Évolution prévue (voir docs/SECURITE_IDENTITES.md) : remplacer `provider` par un fournisseur chiffré (crypto-vault.js)
// et déverrouiller par code local. L'API ci-dessous est déjà asynchrone et prévoit l'état « verrouillé ».
import * as db from './db.js';

export class LockedError extends Error { constructor() { super('Identités verrouillées : saisissez le code local.'); this.name = 'LockedError'; } }

const plainProvider = {
  kind: 'clair',
  locked: false,
  async read(rec) { return rec?.name ?? ''; },
  async write(studentId, name) { return { studentId, name }; },
};
let provider = plainProvider;
/** Point d'extension : installe un fournisseur (ex. chiffré AES-GCM). */
export function setProvider(p) { provider = p; }
export const providerKind = () => provider.kind;
export const isLocked = () => !!provider.locked;
const guard = () => { if (provider.locked) throw new LockedError(); };

export async function getName(studentId) { guard(); return provider.read(await db.get('identities', studentId)); }
export async function getNames(ids) { guard(); const m = new Map(); await Promise.all(ids.map(async id => m.set(id, await provider.read(await db.get('identities', id))))); return m; }
/** Opération d'écriture à passer à db.batch (permet l'atomicité avec l'élève). */
export async function putNameOp(studentId, name) { guard(); return ['put', 'identities', await provider.write(studentId, name)]; }
