// Lecteur .xlsx natif (ZIP + XML) : aucune dépendance, fonctionne hors ligne.
// Remplaçable par SheetJS (vendor/xlsx.mjs) sans changer l'API : readXlsx(arrayBuffer) -> {sheetName, rows: any[][]}
async function inflateRaw(u8) {
  const stream = new Blob([u8]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}
function readZip(buf) {
  const u8 = new Uint8Array(buf), dv = new DataView(buf), dec = new TextDecoder('utf-8');
  let eocd = -1;
  for (let i = u8.length - 22; i >= Math.max(0, u8.length - 65557); i--) if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw new Error("Ce fichier n'est pas un classeur .xlsx valide.");
  const count = dv.getUint16(eocd + 10, true);
  let p = dv.getUint32(eocd + 16, true);
  const files = new Map();
  for (let n = 0; n < count; n++) {
    if (dv.getUint32(p, true) !== 0x02014b50) throw new Error('Archive .xlsx corrompue.');
    const method = dv.getUint16(p + 10, true), csize = dv.getUint32(p + 20, true);
    const nl = dv.getUint16(p + 28, true), el = dv.getUint16(p + 30, true), cl = dv.getUint16(p + 32, true);
    const lo = dv.getUint32(p + 42, true);
    const name = dec.decode(u8.subarray(p + 46, p + 46 + nl));
    files.set(name, async () => {
      const start = lo + 30 + dv.getUint16(lo + 26, true) + dv.getUint16(lo + 28, true);
      const raw = u8.subarray(start, start + csize);
      const data = method === 0 ? raw : await inflateRaw(raw);
      return dec.decode(data);
    });
    p += 46 + nl + el + cl;
  }
  return files;
}
const parseXml = s => new DOMParser().parseFromString(s, 'application/xml');
const colIndex = ref => { let n = 0; for (const ch of ref.replace(/[0-9]/g, '')) n = n * 26 + ch.charCodeAt(0) - 64; return n - 1; };
const textOf = el => { // concatène les <t>, ignore la phonétique <rPh>
  let s = '';
  const walk = n => { for (const c of n.childNodes) { if (c.nodeName === 'rPh') continue; if (c.nodeName === 't') s += c.textContent; else walk(c); } };
  walk(el); return s;
};

export async function readXlsx(buffer) {
  const files = readZip(buffer);
  const get = async n => { const f = files.get(n); if (!f) throw new Error('Partie manquante dans le .xlsx : ' + n); return f(); };
  const wb = parseXml(await get('xl/workbook.xml'));
  const sheet = wb.getElementsByTagName('sheet')[0];
  if (!sheet) throw new Error('Aucune feuille dans le classeur.');
  const rid = sheet.getAttribute('r:id') || sheet.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id');
  let path = 'xl/worksheets/sheet1.xml';
  if (files.has('xl/_rels/workbook.xml.rels')) {
    for (const r of parseXml(await get('xl/_rels/workbook.xml.rels')).getElementsByTagName('Relationship'))
      if (r.getAttribute('Id') === rid) { const t = r.getAttribute('Target'); path = t.startsWith('/') ? t.slice(1) : 'xl/' + t; }
  }
  const shared = [];
  if (files.has('xl/sharedStrings.xml'))
    for (const si of parseXml(await get('xl/sharedStrings.xml')).getElementsByTagName('si')) shared.push(textOf(si));
  const rows = [];
  for (const row of parseXml(await get(path)).getElementsByTagName('row')) {
    const r = parseInt(row.getAttribute('r'), 10) - 1, arr = [];
    for (const c of row.getElementsByTagName('c')) {
      const t = c.getAttribute('t'), v = c.getElementsByTagName('v')[0];
      let val = null;
      if (t === 'inlineStr') val = textOf(c.getElementsByTagName('is')[0]);
      else if (v) val = t === 's' ? shared[+v.textContent] : t === 'str' ? v.textContent : t === 'b' ? v.textContent === '1' : Number(v.textContent);
      if (val !== null) arr[colIndex(c.getAttribute('r'))] = val;
    }
    rows[r] = arr;
  }
  return { sheetName: sheet.getAttribute('name'), rows: Array.from(rows, x => x || []) };
}
