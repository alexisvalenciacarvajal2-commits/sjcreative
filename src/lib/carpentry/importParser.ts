import { DespiecePiece, EdgeBandType } from '../../types';
import { EdgeBandMap, edgeTypesToBooleans } from './boardOptimizer';
import { readFirstXlsxSheetMatrix } from './xlsxSafeReader';

export type ImportUnit = 'mm' | 'cm';

export interface ColumnMapping {
  nameCol: number;
  lengthCol: number;
  widthCol: number;
  qtyCol: number;
  grainCol: number;
  edgesCol: number;
  l1Col: number;
  l2Col: number;
  a1Col: number;
  a2Col: number;
}

export interface ParsedTabularSheet {
  headers: string[];
  rows: string[][];
  hasHeaderRow: boolean;
  suggestedMapping: ColumnMapping;
  detectedSource: 'excel' | 'csv' | 'sketchup_opencutlist' | 'manual_paste';
}

const cleanNum = (raw: string | number | undefined): number => {
  if (raw === undefined || raw === null) return 0;
  if (typeof raw === 'number') return Number.isFinite(raw) ? raw : 0;
  // Handle European decimals or unit suffixes like "1200 mm", "60,5 cm"
  const s = String(raw)
    .trim()
    .replace(/mm|cm|m|in|"/gi, '')
    .replace(/\s+/g, '')
    .replace(',', '.');
  const match = s.match(/-?\d+(\.\d+)?/);
  return match ? parseFloat(match[0]) : 0;
};

const parseEdgeToken = (raw: string | undefined): EdgeBandType => {
  if (!raw) return 'none';
  const v = String(raw).trim().toLowerCase();
  if (!v || v === '0' || v === 'no' || v === 'false' || v === '-' || v === 'none' || v === 'sin') {
    return 'none';
  }
  if (
    v.includes('2') ||
    v.includes('grues') ||
    v.includes('pvc') ||
    v.includes('thick') ||
    v === 'g'
  ) {
    return 'grueso_2mm';
  }
  return 'delgado_045';
};

const parseCombinedEdgesCell = (raw: string | undefined): EdgeBandMap => {
  const result: EdgeBandMap = { l1: 'none', l2: 'none', a1: 'none', a2: 'none' };
  if (!raw) return result;
  const s = String(raw).trim().toLowerCase();
  if (!s || s === '0' || s === 'sin' || s === 'ninguno' || s === 'none') return result;

  // Format like "L1:2mm, L2:0.45, A1:2mm" or "L1 L2 A1"
  const pairRegex = /(l1|l2|a1|a2|w1|w2|h1|h2)\s*[:=]?\s*([0-9.,a-z]*)/gi;
  let matchedAny = false;
  let m: RegExpExecArray | null;
  while ((m = pairRegex.exec(s)) !== null) {
    matchedAny = true;
    const keyRaw = m[1].toLowerCase();
    const valRaw = m[2]?.trim();
    const band: EdgeBandType = valRaw ? parseEdgeToken(valRaw) : 'delgado_045';
    if (keyRaw === 'l1' || keyRaw === 'h1') result.l1 = band;
    if (keyRaw === 'l2' || keyRaw === 'h2') result.l2 = band;
    if (keyRaw === 'a1' || keyRaw === 'w1') result.a1 = band;
    if (keyRaw === 'a2' || keyRaw === 'w2') result.a2 = band;
  }
  if (matchedAny) return result;

  // Format like "4 lados 2mm" or "todos 0.45"
  if (s.includes('todo') || s.includes('4') || s.includes('all')) {
    const b = parseEdgeToken(s);
    return { l1: b, l2: b, a1: b, a2: b };
  }
  if (s.includes('2l') || s.includes('dos')) {
    const b = parseEdgeToken(s);
    return { l1: b, l2: b, a1: 'none', a2: 'none' };
  }
  if (s.includes('1l') || s.includes('frente') || s === '1' || s === 'si' || s === 'sí') {
    const b = parseEdgeToken(s);
    return { l1: b, l2: 'none', a1: 'none', a2: 'none' };
  }

  return result;
};

const parseGrainCell = (raw: string | undefined): boolean => {
  if (!raw) return false;
  const v = String(raw).trim().toLowerCase();
  if (!v) return false;
  return (
    v === '1' ||
    v === 'si' ||
    v === 'sí' ||
    v === 'true' ||
    v.includes('fij') ||
    v.includes('veta') ||
    v.includes('yes') ||
    v.includes('length') ||
    v.includes('largo')
  );
};

function detectColumnMapping(headers: string[], firstDataRow: string[]): ColumnMapping {
  const norm = headers.map((h) =>
    String(h || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .trim()
  );

  const findCol = (patterns: RegExp[]): number => {
    for (const pat of patterns) {
      const idx = norm.findIndex((h) => pat.test(h));
      if (idx >= 0) return idx;
    }
    return -1;
  };

  let nameCol = findCol([
    /^(pieza|nombre|etiqueta|descripcion|designation|name|part|label|component)/,
    /(pieza|nombre|designation|part)/,
  ]);
  let lengthCol = findCol([
    /^(largo|longitud|alto|length|cutting length|len|l\b|l\s*\(mm\))/,
    /(largo|length|longitud)/,
  ]);
  let widthCol = findCol([
    /^(ancho|fondo|profundidad|width|cutting width|w\b|a\s*\(mm\))/,
    /(ancho|width)/,
  ]);
  let qtyCol = findCol([/^(cant|cantidad|qty|count|unid|pcs|numero)/, /(cant|qty|count)/]);
  const grainCol = findCol([/(veta|grain|rotar|girar|orienta)/]);
  const edgesCol = findCol([/^(cantos|tapacanto|edges|banding|enchape|canto)$/]);
  const l1Col = findCol([/^l1\b/, /canto\s*l1/, /edge\s*ymin/, /largo\s*1/]);
  const l2Col = findCol([/^l2\b/, /canto\s*l2/, /edge\s*ymax/, /largo\s*2/]);
  const a1Col = findCol([/^a1\b/, /canto\s*a1/, /edge\s*xmin/, /ancho\s*1/]);
  const a2Col = findCol([/^a2\b/, /canto\s*a2/, /edge\s*xmax/, /ancho\s*2/]);

  // Heuristic fallback when there are no recognizable headers (e.g., pasted "Lateral | 1800 | 500 | 2" or "1800 | 500 | 2 | Lateral")
  if (lengthCol < 0 || widthCol < 0) {
    const numCols: number[] = [];
    const textCols: number[] = [];
    firstDataRow.forEach((cell, idx) => {
      const n = cleanNum(cell);
      if (n > 0 && /^\s*\d+([.,]\d+)?\s*(mm|cm)?\s*$/i.test(String(cell).trim())) {
        numCols.push(idx);
      } else if (String(cell).trim().length > 0) {
        textCols.push(idx);
      }
    });

    if (nameCol < 0 && textCols.length > 0) nameCol = textCols[0];
    if (lengthCol < 0 && numCols.length >= 1) lengthCol = numCols[0];
    if (widthCol < 0 && numCols.length >= 2) widthCol = numCols[1];
    if (qtyCol < 0 && numCols.length >= 3) qtyCol = numCols[2];
  }

  return {
    nameCol,
    lengthCol,
    widthCol,
    qtyCol,
    grainCol,
    edgesCol,
    l1Col,
    l2Col,
    a1Col,
    a2Col,
  };
}

function isLikelyHeaderRow(row: string[]): boolean {
  if (row.length === 0) return false;
  const joined = row.join(' ').toLowerCase();
  if (
    /(largo|ancho|length|width|cantidad|qty|count|pieza|designation|nombre|cantos|edges|material)/i.test(
      joined
    )
  ) {
    return true;
  }
  // If none of the cells look like numbers > 20, likely a header
  const numericCount = row.filter((c) => cleanNum(c) >= 20).length;
  return numericCount === 0;
}

export function parseMatrixToTabularSheet(
  matrix: string[][],
  sourceHint: ParsedTabularSheet['detectedSource']
): ParsedTabularSheet {
  const nonEmpty = matrix
    .map((r) => r.map((c) => (c === undefined || c === null ? '' : String(c).trim())))
    .filter((r) => r.some((cell) => cell.length > 0));

  if (nonEmpty.length === 0) {
    return {
      headers: [],
      rows: [],
      hasHeaderRow: false,
      suggestedMapping: {
        nameCol: -1,
        lengthCol: -1,
        widthCol: -1,
        qtyCol: -1,
        grainCol: -1,
        edgesCol: -1,
        l1Col: -1,
        l2Col: -1,
        a1Col: -1,
        a2Col: -1,
      },
      detectedSource: sourceHint,
    };
  }

  const maxCols = nonEmpty.reduce((m, r) => Math.max(m, r.length), 0);
  const padded = nonEmpty.map((r) => {
    const copy = [...r];
    while (copy.length < maxCols) copy.push('');
    return copy;
  });

  const hasHeaderRow = isLikelyHeaderRow(padded[0]);
  const headers = hasHeaderRow
    ? padded[0].map((h, i) => h || `Columna ${i + 1}`)
    : Array.from({ length: maxCols }, (_, i) => `Columna ${i + 1}`);
  const rows = hasHeaderRow ? padded.slice(1) : padded;

  const headerJoin = headers.join(' ').toLowerCase();
  const isSketchUp =
    headerJoin.includes('designation') ||
    headerJoin.includes('cutting length') ||
    headerJoin.includes('opencutlist') ||
    headerJoin.includes('edge ymin');

  const suggestedMapping = detectColumnMapping(headers, rows[0] || []);

  return {
    headers,
    rows,
    hasHeaderRow,
    suggestedMapping,
    detectedSource: isSketchUp ? 'sketchup_opencutlist' : sourceHint,
  };
}

export async function parseFileToTabularSheet(file: File): Promise<ParsedTabularSheet> {
  const lower = file.name.toLowerCase();
  if (lower.endsWith('.csv') || lower.endsWith('.tsv') || lower.endsWith('.txt')) {
    const text = await file.text();
    return parseRawTextToTabularSheet(text, 'csv');
  }

  const buffer = await file.arrayBuffer();
  const matrix = await readFirstXlsxSheetMatrix(buffer);
  return parseMatrixToTabularSheet(matrix, 'excel');
}

export function parseRawTextToTabularSheet(
  rawText: string,
  sourceHint: ParsedTabularSheet['detectedSource'] = 'manual_paste'
): ParsedTabularSheet {
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length === 0) {
    return parseMatrixToTabularSheet([], sourceHint);
  }

  // Detect dominant delimiter across first lines: tab, semicolon, pipe, or comma
  const sample = lines.slice(0, 5).join('\n');
  const counts = {
    '\t': (sample.match(/\t/g) || []).length,
    ';': (sample.match(/;/g) || []).length,
    '|': (sample.match(/\|/g) || []).length,
    ',': (sample.match(/,/g) || []).length,
  };

  let delim: string | RegExp = '\t';
  if (counts['\t'] >= 2) delim = '\t';
  else if (counts[';'] >= 2) delim = ';';
  else if (counts['|'] >= 2) delim = '|';
  else if (counts[','] >= 2) delim = ',';
  else delim = /\s{2,}|\s+x\s+|\t/i;

  const matrix = lines.map((line) => {
    if (typeof delim === 'string') {
      // Handle quoted CSV cells lightly
      return line.split(delim).map((c) => c.replace(/^"|"$/g, '').trim());
    }
    return line.split(delim).map((c) => c.trim());
  });

  return parseMatrixToTabularSheet(matrix, sourceHint);
}

export function buildDespiecePiecesFromSheet(
  sheet: ParsedTabularSheet,
  mapping: ColumnMapping,
  unit: ImportUnit,
  defaultMaterialName: string,
  defaultThicknessMm: number
): { pieces: DespiecePiece[]; skippedCount: number } {
  const mult = unit === 'cm' ? 10 : 1;
  const pieces: DespiecePiece[] = [];
  let skippedCount = 0;

  sheet.rows.forEach((row, idx) => {
    const rawLen = mapping.lengthCol >= 0 ? cleanNum(row[mapping.lengthCol]) : 0;
    const rawWid = mapping.widthCol >= 0 ? cleanNum(row[mapping.widthCol]) : 0;
    const lengthMm = Math.round(rawLen * mult);
    const widthMm = Math.round(rawWid * mult);

    if (lengthMm < 10 || widthMm < 10) {
      skippedCount += 1;
      return;
    }

    const rawQty = mapping.qtyCol >= 0 ? Math.round(cleanNum(row[mapping.qtyCol])) : 1;
    const quantity = Math.max(1, rawQty || 1);
    const pieceName =
      (mapping.nameCol >= 0 ? row[mapping.nameCol]?.trim() : '') || `Pieza Importada #${idx + 1}`;
    const respectGrain =
      mapping.grainCol >= 0 ? parseGrainCell(row[mapping.grainCol]) : false;

    let edgeTypes: EdgeBandMap =
      mapping.edgesCol >= 0
        ? parseCombinedEdgesCell(row[mapping.edgesCol])
        : { l1: 'none', l2: 'none', a1: 'none', a2: 'none' };

    if (mapping.l1Col >= 0) edgeTypes.l1 = parseEdgeToken(row[mapping.l1Col]);
    if (mapping.l2Col >= 0) edgeTypes.l2 = parseEdgeToken(row[mapping.l2Col]);
    if (mapping.a1Col >= 0) edgeTypes.a1 = parseEdgeToken(row[mapping.a1Col]);
    if (mapping.a2Col >= 0) edgeTypes.a2 = parseEdgeToken(row[mapping.a2Col]);

    pieces.push({
      id: `imp-${Date.now()}-${idx}-${Math.floor(Math.random() * 900 + 100)}`,
      pieceName,
      materialName: defaultMaterialName,
      quantity,
      lengthMm,
      widthMm,
      thicknessMm: defaultThicknessMm,
      respectGrain,
      edges: edgeTypesToBooleans(edgeTypes),
      edgeTypes,
    });
  });

  return { pieces, skippedCount };
}
