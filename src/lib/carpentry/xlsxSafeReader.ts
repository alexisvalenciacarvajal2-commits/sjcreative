/**
 * Lector seguro OOXML (.xlsx) en TypeScript puro sin dependencias vulnerables.
 * Reemplaza a `xlsx` 0.18.x (CVEs de Prototype Pollution y ReDoS).
 * Usa descompresión nativa `DecompressionStream('deflate-raw')` + `DOMParser` con límites anti Zip-Bomb.
 */

const MAX_COMPRESSED_BYTES = 15 * 1024 * 1024; // 15 MB
const MAX_ENTRY_UNCOMPRESSED_BYTES = 20 * 1024 * 1024; // 20 MB
const MAX_ZIP_ENTRIES = 200;
const MAX_ROWS = 5000;
const MAX_COLS = 100;

interface ZipEntryMeta {
  name: string;
  compressionMethod: number;
  compressedSize: number;
  uncompressedSize: number;
  localHeaderOffset: number;
}

function readUint16LE(view: DataView, offset: number): number {
  return view.getUint16(offset, true);
}

function readUint32LE(view: DataView, offset: number): number {
  return view.getUint32(offset, true);
}

function isLegacyOle2Xls(bytes: Uint8Array): boolean {
  return (
    bytes.length >= 8 &&
    bytes[0] === 0xd0 &&
    bytes[1] === 0xcf &&
    bytes[2] === 0x11 &&
    bytes[3] === 0xe0
  );
}

function parseZipCentralDirectory(buffer: ArrayBuffer): Map<string, ZipEntryMeta> {
  const bytes = new Uint8Array(buffer);
  const view = new DataView(buffer);

  if (isLegacyOle2Xls(bytes)) {
    throw new Error(
      'El archivo está en formato Excel antiguo (.xls). Guárdalo como Excel moderno (.xlsx) o .CSV para importarlo.'
    );
  }
  if (bytes.length < 22 || bytes[0] !== 0x50 || bytes[1] !== 0x4b) {
    throw new Error('El archivo no es un libro .xlsx válido.');
  }

  // Locate End of Central Directory (EOCD) signature 0x06054b50 from the end
  const minEocdPos = Math.max(0, bytes.length - 65557);
  let eocdOffset = -1;
  for (let i = bytes.length - 22; i >= minEocdPos; i -= 1) {
    if (
      bytes[i] === 0x50 &&
      bytes[i + 1] === 0x4b &&
      bytes[i + 2] === 0x05 &&
      bytes[i + 3] === 0x06
    ) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset < 0) {
    throw new Error('Estructura ZIP incompleta en el archivo .xlsx.');
  }

  const totalEntries = readUint16LE(view, eocdOffset + 10);
  const centralDirOffset = readUint32LE(view, eocdOffset + 16);

  if (totalEntries > MAX_ZIP_ENTRIES) {
    throw new Error('El archivo .xlsx contiene demasiados elementos internos.');
  }

  const decoder = new TextDecoder('utf-8');
  const entries = new Map<string, ZipEntryMeta>();
  let cursor = centralDirOffset;

  for (let i = 0; i < totalEntries; i += 1) {
    if (cursor + 46 > bytes.length) break;
    const sig = readUint32LE(view, cursor);
    if (sig !== 0x02014b50) break;

    const compressionMethod = readUint16LE(view, cursor + 10);
    const compressedSize = readUint32LE(view, cursor + 20);
    const uncompressedSize = readUint32LE(view, cursor + 24);
    const nameLen = readUint16LE(view, cursor + 28);
    const extraLen = readUint16LE(view, cursor + 30);
    const commentLen = readUint16LE(view, cursor + 32);
    const localHeaderOffset = readUint32LE(view, cursor + 42);

    const nameBytes = bytes.subarray(cursor + 46, cursor + 46 + nameLen);
    const rawName = decoder.decode(nameBytes).replace(/^\/+/, '');
    if (!rawName.includes('..')) {
      entries.set(rawName, {
        name: rawName,
        compressionMethod,
        compressedSize,
        uncompressedSize,
        localHeaderOffset,
      });
    }

    cursor += 46 + nameLen + extraLen + commentLen;
  }

  return entries;
}

async function inflateRawBytes(compressed: Uint8Array): Promise<Uint8Array> {
  if (typeof DecompressionStream === 'undefined') {
    throw new Error(
      'Tu navegador no soporta descompresión nativa de .xlsx. Exporta la tabla como .CSV o copia y pega las celdas.'
    );
  }
  const safeBytes = new Uint8Array(compressed.byteLength);
  safeBytes.set(compressed);
  const stream = new Blob([safeBytes.buffer])
    .stream()
    .pipeThrough(new DecompressionStream('deflate-raw'));
  const reader = stream.getReader();
  const chunks: Uint8Array[] = [];
  let totalLen = 0;

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    if (value) {
      totalLen += value.byteLength;
      if (totalLen > MAX_ENTRY_UNCOMPRESSED_BYTES) {
        await reader.cancel();
        throw new Error('El contenido descomprimido del .xlsx excede el límite seguro (20 MB).');
      }
      chunks.push(value);
    }
  }

  const out = new Uint8Array(totalLen);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return out;
}

async function readZipEntryText(
  buffer: ArrayBuffer,
  entry: ZipEntryMeta | undefined
): Promise<string | null> {
  if (!entry) return null;
  if (entry.uncompressedSize > MAX_ENTRY_UNCOMPRESSED_BYTES) {
    throw new Error('Hoja de cálculo demasiado grande para procesar de forma segura.');
  }

  const bytes = new Uint8Array(buffer);
  const view = new DataView(buffer);
  const lh = entry.localHeaderOffset;
  if (lh + 30 > bytes.length || readUint32LE(view, lh) !== 0x04034b50) {
    return null;
  }

  const nameLen = readUint16LE(view, lh + 26);
  const extraLen = readUint16LE(view, lh + 28);
  const dataStart = lh + 30 + nameLen + extraLen;
  const dataEnd = dataStart + entry.compressedSize;
  if (dataEnd > bytes.length) return null;

  const slice = bytes.subarray(dataStart, dataEnd);
  let rawBytes: Uint8Array;
  if (entry.compressionMethod === 0) {
    rawBytes = slice;
  } else if (entry.compressionMethod === 8) {
    rawBytes = await inflateRawBytes(slice);
  } else {
    throw new Error(`Método de compresión ZIP no soportado (${entry.compressionMethod}).`);
  }

  return new TextDecoder('utf-8').decode(rawBytes);
}

function columnLettersToIndex(ref: string): number {
  const match = ref.match(/^([A-Z]+)/i);
  if (!match) return -1;
  const letters = match[1].toUpperCase();
  let col = 0;
  for (let i = 0; i < letters.length; i += 1) {
    col = col * 26 + (letters.charCodeAt(i) - 64);
  }
  return col - 1;
}

function parseSharedStrings(xmlText: string | null): string[] {
  if (!xmlText) return [];
  const doc = new DOMParser().parseFromString(xmlText, 'application/xml');
  const items = Array.from(doc.getElementsByTagName('si'));
  return items.map((si) => {
    const tNodes = Array.from(si.getElementsByTagName('t'));
    return tNodes.map((n) => n.textContent || '').join('');
  });
}

function resolveFirstWorksheetPath(
  entries: Map<string, ZipEntryMeta>,
  workbookXml: string | null,
  relsXml: string | null
): string | null {
  if (workbookXml && relsXml) {
    const wbDoc = new DOMParser().parseFromString(workbookXml, 'application/xml');
    const relsDoc = new DOMParser().parseFromString(relsXml, 'application/xml');
    const firstSheet = wbDoc.getElementsByTagName('sheet')[0];
    const rId =
      firstSheet?.getAttribute('r:id') ||
      firstSheet?.getAttributeNS(
        'http://schemas.openxmlformats.org/officeDocument/2006/relationships',
        'id'
      );
    if (rId) {
      const rels = Array.from(relsDoc.getElementsByTagName('Relationship'));
      const match = rels.find((rel) => rel.getAttribute('Id') === rId);
      const target = match?.getAttribute('Target');
      if (target) {
        const cleaned = target.replace(/^\/+/, '');
        const fullPath = cleaned.startsWith('xl/') ? cleaned : `xl/${cleaned}`;
        if (entries.has(fullPath)) return fullPath;
      }
    }
  }

  if (entries.has('xl/worksheets/sheet1.xml')) return 'xl/worksheets/sheet1.xml';
  for (const key of entries.keys()) {
    if (key.startsWith('xl/worksheets/') && key.endsWith('.xml')) {
      return key;
    }
  }
  return null;
}

export async function readFirstXlsxSheetMatrix(buffer: ArrayBuffer): Promise<string[][]> {
  if (buffer.byteLength > MAX_COMPRESSED_BYTES) {
    throw new Error('El archivo .xlsx supera el límite máximo permitido (15 MB).');
  }

  const entries = parseZipCentralDirectory(buffer);
  const [sharedStringsXml, workbookXml, relsXml] = await Promise.all([
    readZipEntryText(buffer, entries.get('xl/sharedStrings.xml')),
    readZipEntryText(buffer, entries.get('xl/workbook.xml')),
    readZipEntryText(buffer, entries.get('xl/_rels/workbook.xml.rels')),
  ]);

  const sheetPath = resolveFirstWorksheetPath(entries, workbookXml, relsXml);
  if (!sheetPath) {
    throw new Error('No se encontró ninguna hoja de datos dentro del archivo .xlsx.');
  }

  const sheetXml = await readZipEntryText(buffer, entries.get(sheetPath));
  if (!sheetXml) {
    throw new Error('No se pudo leer el contenido de la primera hoja del archivo .xlsx.');
  }

  const sharedStrings = parseSharedStrings(sharedStringsXml);
  const doc = new DOMParser().parseFromString(sheetXml, 'application/xml');
  const rowNodes = Array.from(doc.getElementsByTagName('row')).slice(0, MAX_ROWS);

  const matrix: string[][] = [];
  for (const rowNode of rowNodes) {
    const rowCells: string[] = [];
    const cellNodes = Array.from(rowNode.getElementsByTagName('c'));
    let fallbackCol = 0;

    for (const cell of cellNodes) {
      const ref = cell.getAttribute('r') || '';
      const colIdx = ref ? columnLettersToIndex(ref) : fallbackCol;
      if (colIdx < 0 || colIdx >= MAX_COLS) continue;
      fallbackCol = colIdx + 1;

      while (rowCells.length <= colIdx) rowCells.push('');

      const cellType = cell.getAttribute('t') || '';
      let value = '';

      if (cellType === 's') {
        const vText = cell.getElementsByTagName('v')[0]?.textContent?.trim();
        const idx = vText ? parseInt(vText, 10) : -1;
        value = idx >= 0 && idx < sharedStrings.length ? sharedStrings[idx] : '';
      } else if (cellType === 'inlineStr') {
        const tNodes = Array.from(cell.getElementsByTagName('t'));
        value = tNodes.map((t) => t.textContent || '').join('');
      } else if (cellType === 'b') {
        const vText = cell.getElementsByTagName('v')[0]?.textContent?.trim();
        value = vText === '1' ? 'SI' : 'NO';
      } else {
        value = cell.getElementsByTagName('v')[0]?.textContent?.trim() || '';
      }

      rowCells[colIdx] = value.trim();
    }

    matrix.push(rowCells);
  }

  return matrix;
}
