/**
 * Reads subscriber lists from Excel (.xlsx) or CSV/TXT files in the browser.
 *
 * .xlsx is a ZIP of XML files; it is read with the browser's built-in
 * DecompressionStream, so no extra library is needed. Only the first
 * worksheet is used. In every row the first cell that looks like an email is
 * the address, and the first other non-empty text cell is the name.
 */

export interface ImportedSubscriber {
  email: string;
  full_name: string;
}

export interface ImportResult {
  rows: ImportedSubscriber[];
  invalid: string[];
  duplicates: number;
}

const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

export async function parseSubscriberFile(file: File): Promise<ImportResult> {
  const name = file.name.toLowerCase();
  if (name.endsWith('.xlsx')) {
    return extractSubscribers(await readXlsxFirstSheet(await file.arrayBuffer()));
  }
  if (name.endsWith('.csv') || name.endsWith('.txt')) {
    return extractSubscribers(parseCsv(await file.text()));
  }
  if (name.endsWith('.xls')) {
    throw new Error('صيغة Excel القديمة (.xls) غير مدعومة. احفظ الملف بصيغة .xlsx أو .csv ثم أعد المحاولة.');
  }
  throw new Error('صيغة الملف غير مدعومة. استخدم ملف Excel (.xlsx) أو CSV.');
}

export function extractSubscribers(table: string[][]): ImportResult {
  const seen = new Set<string>();
  const rows: ImportedSubscriber[] = [];
  const invalid: string[] = [];
  let duplicates = 0;

  for (const raw of table) {
    const cells = raw.map((c) => (c ?? '').toString().trim()).filter((c) => c !== '');
    if (cells.length === 0) continue;

    const emailCell = cells.find((c) => EMAIL_RE.test(c.replace(/^mailto:/i, '')));
    if (!emailCell) {
      // A cell with "@" that is not a valid address is reported; header rows are ignored.
      const broken = cells.find((c) => c.includes('@'));
      if (broken) invalid.push(broken);
      continue;
    }

    const email = emailCell.replace(/^mailto:/i, '').toLowerCase();
    if (seen.has(email)) {
      duplicates++;
      continue;
    }
    seen.add(email);

    const nameCell = cells.find((c) => c !== emailCell && !c.includes('@') && !/^\d+$/.test(c)) || '';
    rows.push({ email, full_name: nameCell.slice(0, 200) });
  }

  return { rows, invalid, duplicates };
}

// ---------------------------------------------------------------------------
// CSV
// ---------------------------------------------------------------------------
export function parseCsv(text: string): string[][] {
  const clean = text.replace(/^\uFEFF/, '');
  const firstLine = clean.split(/\r?\n/, 1)[0] || '';
  const delimiter = [',', ';', '\t'].reduce((best, d) =>
    firstLine.split(d).length > firstLine.split(best).length ? d : best
  , ',');

  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;

  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    if (quoted) {
      if (ch === '"' && clean[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') {
        quoted = false;
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      quoted = true;
    } else if (ch === delimiter) {
      row.push(cell);
      cell = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && clean[i + 1] === '\n') i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }
  if (cell !== '' || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
}

// ---------------------------------------------------------------------------
// XLSX (minimal ZIP + SpreadsheetML reader)
// ---------------------------------------------------------------------------
interface ZipEntry {
  name: string;
  method: number;
  compressedSize: number;
  localHeaderOffset: number;
}

function readZipDirectory(buf: ArrayBuffer): Map<string, ZipEntry> {
  const view = new DataView(buf);
  let eocd = -1;
  for (let i = buf.byteLength - 22; i >= Math.max(0, buf.byteLength - 65557); i--) {
    if (view.getUint32(i, true) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new Error('الملف ليس ملف Excel صالحاً (.xlsx).');

  const count = view.getUint16(eocd + 10, true);
  let offset = view.getUint32(eocd + 16, true);
  const decoder = new TextDecoder();
  const entries = new Map<string, ZipEntry>();

  for (let i = 0; i < count; i++) {
    if (view.getUint32(offset, true) !== 0x02014b50) break;
    const method = view.getUint16(offset + 10, true);
    const compressedSize = view.getUint32(offset + 20, true);
    const nameLength = view.getUint16(offset + 28, true);
    const extraLength = view.getUint16(offset + 30, true);
    const commentLength = view.getUint16(offset + 32, true);
    const localHeaderOffset = view.getUint32(offset + 42, true);
    const name = decoder.decode(new Uint8Array(buf, offset + 46, nameLength));
    entries.set(name, { name, method, compressedSize, localHeaderOffset });
    offset += 46 + nameLength + extraLength + commentLength;
  }
  return entries;
}

async function readZipText(buf: ArrayBuffer, entry: ZipEntry): Promise<string> {
  const view = new DataView(buf);
  const o = entry.localHeaderOffset;
  if (view.getUint32(o, true) !== 0x04034b50) throw new Error('ملف Excel تالف.');
  const start = o + 30 + view.getUint16(o + 26, true) + view.getUint16(o + 28, true);
  const data = new Uint8Array(buf, start, entry.compressedSize);

  if (entry.method === 0) return new TextDecoder().decode(data);
  if (entry.method !== 8) throw new Error('ضغط ملف Excel غير مدعوم.');
  if (typeof DecompressionStream === 'undefined') {
    throw new Error('المتصفح لا يدعم قراءة ملفات Excel. استخدم أحدث إصدار من Chrome أو Edge أو Firefox، أو ملف CSV.');
  }
  const stream = new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  return await new Response(stream).text();
}

function columnIndex(ref: string): number {
  const letters = (ref.match(/^[A-Z]+/i)?.[0] || 'A').toUpperCase();
  let n = 0;
  for (const ch of letters) n = n * 26 + (ch.charCodeAt(0) - 64);
  return n - 1;
}

async function readXlsxFirstSheet(buf: ArrayBuffer): Promise<string[][]> {
  const entries = readZipDirectory(buf);
  const sheets = [...entries.keys()]
    .filter((n) => /^xl\/worksheets\/sheet\d+\.xml$/.test(n))
    .sort((a, b) => Number(a.match(/\d+/)![0]) - Number(b.match(/\d+/)![0]));
  if (sheets.length === 0) throw new Error('لم يتم العثور على أي ورقة عمل في ملف Excel.');

  const parser = new DOMParser();
  const shared: string[] = [];
  const sharedEntry = entries.get('xl/sharedStrings.xml');
  if (sharedEntry) {
    const doc = parser.parseFromString(await readZipText(buf, sharedEntry), 'application/xml');
    for (const si of Array.from(doc.getElementsByTagName('si'))) {
      shared.push(Array.from(si.getElementsByTagName('t')).map((t) => t.textContent || '').join(''));
    }
  }

  const sheetDoc = parser.parseFromString(await readZipText(buf, entries.get(sheets[0])!), 'application/xml');
  const table: string[][] = [];
  for (const rowEl of Array.from(sheetDoc.getElementsByTagName('row'))) {
    const row: string[] = [];
    for (const c of Array.from(rowEl.getElementsByTagName('c'))) {
      const type = c.getAttribute('t');
      const v = c.getElementsByTagName('v')[0]?.textContent ?? '';
      let value: string;
      if (type === 's') value = shared[Number(v)] ?? '';
      else if (type === 'inlineStr') {
        value = Array.from(c.getElementsByTagName('t')).map((t) => t.textContent || '').join('');
      } else value = v;
      row[columnIndex(c.getAttribute('r') || '')] = value;
    }
    table.push(Array.from(row, (x) => x ?? ''));
  }
  return table;
}
