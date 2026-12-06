// PRIMITIVES DE CHIFFREMENT PRÉPARÉES (non branchées au LOT 2) : AES-GCM 256 + dérivation PBKDF2-SHA-256.
// SHA-256 seul (utilisé pour l'intégrité des sauvegardes) n'est PAS un chiffrement.
const enc = new TextEncoder(), dec = new TextDecoder();
const b64 = u8 => btoa(String.fromCharCode(...u8));
const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
export const newSalt = () => crypto.getRandomValues(new Uint8Array(16));
export async function deriveKey(passphrase, salt, iterations = 310000) {
  const base = await crypto.subtle.importKey('raw', enc.encode(passphrase), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
/** aad = identifiant de l'enregistrement : un chiffré copié sur un autre élève ne se déchiffre pas. */
export async function encryptText(key, text, aad = '') {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: enc.encode(aad) }, key, enc.encode(text));
  return { v: 1, iv: b64(iv), ct: b64(new Uint8Array(ct)) };
}
export async function decryptText(key, rec, aad = '') {
  const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(rec.iv), additionalData: enc.encode(aad) }, key, unb64(rec.ct));
  return dec.decode(pt);
}
export const saltToB64 = b64, saltFromB64 = unb64;
