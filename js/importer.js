// Importation Excel / CSV -> lignes {number, name, rowIndex}. Les noms sont conservés EXACTEMENT (aucun trim, aucune normalisation).
import { readXlsx } from './xlsx-reader.js';

const isIntLike = v => (typeof v === 'number' && Number.isInteger(v) && v > 0) || (typeof v === 'string' && /^\s*\d{1,4}\s*$/.test(v));
const isName = v => typeof v === 'string' && /[\p{L}]/u.test(v) && !/^\s*\d+\s*$/.test(v);

export function extractStudents(rows) {
  const students = [], skipped = []; let label = null;
  rows.forEach((row, i) => {
    const cells = (row || []).map((v, c) => [c, v]).filter(([, v]) => v !== null && v !== undefined && String(v).trim() !== '');
    if (!cells.length) return;
    const numCell = cells.find(([, v]) => isIntLike(v));
    const nameCell = numCell && cells.find(([c, v]) => c > numCell[0] && isName(v));
    if (numCell && nameCell) {
      students.push({ number: Number(numCell[1]), name: nameCell[1], rowIndex: i + 1 });
    } else {
      skipped.push({ rowIndex: i + 1, cells: cells.map(([, v]) => String(v)) });
      const t = cells.map(([, v]) => String(v).trim()).find(s => /^[0-9]\s?[A-Za-z]{2,4}[-\s]?\d*$/.test(s)); // ex. « 2AC »
      if (t && !label) label = t;
    }
  });
  return { students, skipped, guessedClass: label };
}

export function parseCsv(text) {
  text = text.replace(/^\uFEFF/, '');
  const first = text.split(/\r?\n/, 1)[0] || '';
  const delim = [';', '\t', ','].map(d => [d, first.split(d).length]).sort((a, b) => b[1] - a[1])[0][0];
  const rows = []; let row = [], cur = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) { if (ch === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += ch; }
    else if (ch === '"') q = true;
    else if (ch === delim) { row.push(cur); cur = ''; }
    else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; row.push(cur); rows.push(row); row = []; cur = ''; }
    else cur += ch;
  }
  if (cur !== '' || row.length) { row.push(cur); rows.push(row); }
  return rows.map(r => r.map(v => (v === '' ? null : /^\d+$/.test(v) ? Number(v) : v)));
}

function decodeText(buf) {
  const utf8 = new TextDecoder('utf-8').decode(buf);
  if (!utf8.includes('\uFFFD')) return utf8;
  try { return new TextDecoder('windows-1256').decode(buf); } catch { return utf8; }
}

export async function parseStudentFile(file) {
  const buf = await file.arrayBuffer();
  const lower = file.name.toLowerCase();
  let rows, sheetName = null;
  if (lower.endsWith('.xlsx') || lower.endsWith('.xlsm')) ({ rows, sheetName } = await readXlsx(buf));
  else if (lower.endsWith('.csv') || lower.endsWith('.txt') || lower.endsWith('.tsv')) rows = parseCsv(decodeText(buf));
  else throw new Error('Format non pris en charge (utilisez .xlsx ou .csv).');
  const res = extractStudents(rows);
  return { ...res, sheetName, fileName: file.name };
}

/** Détection de doublons dans un lot importé (numéros ou noms répétés). */
export function findBatchDuplicates(students, normalize) {
  const seenN = new Map(), seenName = new Map(), out = [];
  for (const s of students) {
    const k = normalize(s.name);
    if (seenN.has(s.number)) out.push({ type: 'numéro', number: s.number, rowIndex: s.rowIndex, with: seenN.get(s.number) });
    else seenN.set(s.number, s.rowIndex);
    if (seenName.has(k)) out.push({ type: 'nom', number: s.number, rowIndex: s.rowIndex, with: seenName.get(k) });
    else seenName.set(k, s.rowIndex);
  }
  return out;
}
