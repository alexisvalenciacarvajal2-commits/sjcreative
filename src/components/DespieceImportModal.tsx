import React, { useMemo, useRef, useState } from 'react';
import {
  FileSpreadsheet,
  Upload,
  ClipboardPaste,
  X,
  Check,
  AlertTriangle,
  Download,
} from 'lucide-react';
import { DespiecePiece } from '../types';
import {
  ColumnMapping,
  ImportUnit,
  ParsedTabularSheet,
  buildDespiecePiecesFromSheet,
  parseFileToTabularSheet,
  parseRawTextToTabularSheet,
} from '../lib/carpentry/importParser';
import { formatCantosDetalleList, getPieceEdgeTypes } from '../lib/carpentry/boardOptimizer';

interface DespieceImportModalProps {
  defaultMaterialName: string;
  defaultThicknessMm: number;
  onImportPieces: (pieces: DespiecePiece[], mode: 'replace' | 'append') => void;
  onClose: () => void;
}

const SAMPLE_SKETCHUP_CSV = `Nombre;Largo;Ancho;Cantidad;Veta;Cantos
Lateral Mueble Alto;1800;500;2;Si;L1:2mm, A1:0.45, A2:0.45
Tapa Superior;1200;500;1;Si;L1:2mm, L2:0.45, A1:2mm, A2:2mm
Entrepaño Interno;564;460;4;No;L1:0.45
Puerta Derecha/Izquierda;720;395;2;Si;L1:2mm, L2:2mm, A1:2mm, A2:2mm
Zócalo Base;1164;100;2;No;L1:0.45`;

export const DespieceImportModal: React.FC<DespieceImportModalProps> = ({
  defaultMaterialName,
  defaultThicknessMm,
  onImportPieces,
  onClose,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [inputMode, setInputMode] = useState<'file' | 'paste'>('file');
  const [pasteText, setPasteText] = useState('');
  const [sheet, setSheet] = useState<ParsedTabularSheet | null>(null);
  const [mapping, setMapping] = useState<ColumnMapping>({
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
  });
  const [unit, setUnit] = useState<ImportUnit>('mm');
  const [importAction, setImportAction] = useState<'append' | 'replace'>('replace');
  const [fileName, setFileName] = useState<string>('');
  const [parseError, setParseError] = useState<string | null>(null);

  const loadParsedSheet = (parsed: ParsedTabularSheet, label: string) => {
    if (parsed.rows.length === 0) {
      setParseError('No se encontraron filas con datos en el archivo o texto.');
      setSheet(null);
      return;
    }
    setParseError(null);
    setFileName(label);
    setSheet(parsed);
    setMapping(parsed.suggestedMapping);
  };

  const handleFileChange = async (file: File | undefined) => {
    if (!file) return;
    try {
      const parsed = await parseFileToTabularSheet(file);
      loadParsedSheet(parsed, file.name);
    } catch {
      setParseError(
        'No se pudo leer el archivo. Verifica que sea un Excel (.xlsx / .xls) o CSV válido.'
      );
    }
  };

  const handleAnalyzePaste = () => {
    if (!pasteText.trim()) {
      setParseError('Pega primero tus filas desde Excel, SketchUp/OpenCutList o SketchCut.');
      return;
    }
    const parsed = parseRawTextToTabularSheet(pasteText, 'manual_paste');
    loadParsedSheet(parsed, 'Pegado directo');
  };

  const handleDownloadTemplateCsv = () => {
    const blob = new Blob([SAMPLE_SKETCHUP_CSV], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'plantilla-despiece-el-artesano.csv';
    link.click();
    URL.revokeObjectURL(url);
  };

  const previewResult = useMemo(() => {
    if (!sheet) return { pieces: [] as DespiecePiece[], skippedCount: 0 };
    return buildDespiecePiecesFromSheet(
      sheet,
      mapping,
      unit,
      defaultMaterialName,
      defaultThicknessMm
    );
  }, [sheet, mapping, unit, defaultMaterialName, defaultThicknessMm]);

  const handleConfirm = () => {
    if (previewResult.pieces.length === 0) return;
    onImportPieces(previewResult.pieces, importAction);
    onClose();
  };

  const colOptions = sheet ? sheet.headers.map((h, i) => ({ value: i, label: h })) : [];

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-2 sm:p-4 no-print">
      <div className="bg-white rounded-2xl border border-slate-200 max-w-4xl w-full max-h-[85dvh] flex flex-col overflow-hidden shadow-2xl">
        {/* Header */}
        <div className="shrink-0 px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-extrabold text-slate-900">
              Importar Lista de Piezas (Excel, CSV y SketchUp)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Compatible con archivos .xlsx, .xls, .csv, reportes de SketchUp / OpenCutList y pegado desde hojas de cálculo.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-slate-400 hover:text-slate-800 hover:bg-slate-100"
            aria-label="Cerrar importador"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-5 flex-1">
          {/* Source Mode Switch + Template Download */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl text-xs">
              <button
                type="button"
                onClick={() => setInputMode('file')}
                className={`px-3.5 py-2 rounded-lg font-bold flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                  inputMode === 'file'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-[#179BAE]" />
                <span>Subir archivo Excel / CSV / SketchUp</span>
              </button>
              <button
                type="button"
                onClick={() => setInputMode('paste')}
                className={`px-3.5 py-2 rounded-lg font-bold flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                  inputMode === 'paste'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <ClipboardPaste className="w-3.5 h-3.5 text-[#179BAE]" />
                <span>Pegar desde Excel / SketchUp</span>
              </button>
            </div>

            <button
              type="button"
              onClick={handleDownloadTemplateCsv}
              className="px-3 py-2 text-xs font-bold text-[#0F828F] hover:text-[#179BAE] flex items-center gap-1.5 whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Descargar plantilla CSV</span>
            </button>
          </div>

          {/* Upload or Paste Area */}
          {inputMode === 'file' ? (
            <div
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                handleFileChange(e.dataTransfer.files?.[0]);
              }}
              className="border-2 border-dashed border-slate-300 hover:border-[#179BAE] rounded-2xl p-6 text-center bg-slate-50/70 transition-colors"
            >
              <input
                ref={fileInputRef}
                type="file"
                accept=".xlsx,.xls,.csv,.tsv,.txt"
                onChange={(e) => handleFileChange(e.target.files?.[0])}
                className="hidden"
              />
              <Upload className="w-8 h-8 text-[#179BAE] mx-auto mb-2" />
              <div className="text-sm font-bold text-slate-900">
                {fileName
                  ? `Archivo cargado: ${fileName}`
                  : 'Arrastra aquí tu archivo Excel (.xlsx), CSV o reporte de SketchUp'}
              </div>
              <p className="text-xs text-slate-500 mt-1">
                Detecta automáticamente columnas de Nombre, Largo, Ancho, Cantidad, Veta y Tapacantos (0.45 mm / 2 mm).
              </p>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="mt-3 px-4 py-2 bg-slate-900 hover:bg-black text-white font-bold text-xs rounded-xl"
              >
                Seleccionar archivo del computador
              </button>
            </div>
          ) : (
            <div className="space-y-2.5">
              <textarea
                rows={5}
                value={pasteText}
                onChange={(e) => setPasteText(e.target.value)}
                placeholder={SAMPLE_SKETCHUP_CSV}
                className="w-full bg-slate-50 border border-slate-300 rounded-xl p-3 text-xs font-mono text-slate-800 focus:outline-none focus:border-[#179BAE]"
              />
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setPasteText(SAMPLE_SKETCHUP_CSV);
                    const parsed = parseRawTextToTabularSheet(
                      SAMPLE_SKETCHUP_CSV,
                      'sketchup_opencutlist'
                    );
                    loadParsedSheet(parsed, 'Ejemplo SketchUp / Excel');
                  }}
                  className="text-xs font-bold text-[#0F828F] hover:underline"
                >
                  Cargar ejemplo con cantos 0.45mm y 2mm
                </button>
                <button
                  type="button"
                  onClick={handleAnalyzePaste}
                  className="px-4 py-2 bg-[#179BAE] hover:bg-[#0F828F] text-white font-bold text-xs rounded-xl"
                >
                  Analizar filas pegadas
                </button>
              </div>
            </div>
          )}

          {parseError && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{parseError}</span>
            </div>
          )}

          {/* Column Mapping & Unit Selector */}
          {sheet && (
            <div className="space-y-4 pt-2 border-t border-slate-200">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="text-xs text-slate-600">
                  <strong className="text-slate-900">Mapeo de columnas detectado</strong>
                  <span className="mx-1.5 text-slate-300">·</span>
                  <span>
                    {sheet.detectedSource === 'sketchup_opencutlist'
                      ? 'Formato SketchUp / OpenCutList'
                      : sheet.detectedSource === 'excel'
                      ? 'Hoja Excel'
                      : 'Tabla delimitada'}
                  </span>
                </div>

                {/* Unit toggle */}
                <div className="flex items-center gap-2 text-xs">
                  <span className="font-semibold text-slate-500">Unidad del archivo:</span>
                  <div className="flex items-center gap-1 p-0.5 bg-slate-100 rounded-lg">
                    <button
                      type="button"
                      onClick={() => setUnit('mm')}
                      className={`px-2.5 py-1 rounded-md font-bold ${
                        unit === 'mm' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500'
                      }`}
                    >
                      Milímetros (mm)
                    </button>
                    <button
                      type="button"
                      onClick={() => setUnit('cm')}
                      className={`px-2.5 py-1 rounded-md font-bold ${
                        unit === 'cm' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500'
                      }`}
                    >
                      Centímetros (cm → mm)
                    </button>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-2.5 text-xs">
                {[
                  { key: 'nameCol' as const, label: 'Nombre pieza' },
                  { key: 'lengthCol' as const, label: 'Largo *' },
                  { key: 'widthCol' as const, label: 'Ancho *' },
                  { key: 'qtyCol' as const, label: 'Cantidad' },
                  { key: 'grainCol' as const, label: 'Veta fija' },
                  { key: 'edgesCol' as const, label: 'Cantos (0.45/2mm)' },
                ].map((field) => (
                  <div key={field.key}>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">
                      {field.label}
                    </label>
                    <select
                      value={mapping[field.key]}
                      onChange={(e) =>
                        setMapping((prev) => ({
                          ...prev,
                          [field.key]: parseInt(e.target.value, 10),
                        }))
                      }
                      className="w-full bg-slate-50 border border-slate-200 rounded-lg px-2 py-1.5 text-xs font-semibold text-slate-800"
                    >
                      <option value={-1}>— No usar —</option>
                      {colOptions.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>
                ))}
              </div>

              {/* Preview Table */}
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-slate-900 tabular-nums">
                    Vista previa: {previewResult.pieces.length} tipo(s) de pieza válidos (
                    {previewResult.pieces.reduce((s, p) => s + p.quantity, 0)} unidades)
                  </span>
                  {previewResult.skippedCount > 0 && (
                    <span className="text-amber-700 font-semibold">
                      {previewResult.skippedCount} fila(s) omitida(s) sin medidas válidas
                    </span>
                  )}
                </div>

                {previewResult.pieces.length > 0 ? (
                  <div className="border border-slate-200 rounded-xl overflow-x-auto max-h-56">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                        <tr>
                          <th className="py-2 px-3">Pieza</th>
                          <th className="py-2 px-3 text-right">Largo (mm)</th>
                          <th className="py-2 px-3 text-right">Ancho (mm)</th>
                          <th className="py-2 px-3 text-right">Cant.</th>
                          <th className="py-2 px-3">Veta</th>
                          <th className="py-2 px-3">Tapacantos</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {previewResult.pieces.slice(0, 25).map((p) => {
                          const cantos = formatCantosDetalleList(getPieceEdgeTypes(p));
                          return (
                            <tr key={p.id}>
                              <td className="py-2 px-3 font-semibold text-slate-900">
                                {p.pieceName}
                              </td>
                              <td className="py-2 px-3 text-right font-mono tabular-nums font-bold">
                                {p.lengthMm}
                              </td>
                              <td className="py-2 px-3 text-right font-mono tabular-nums font-bold">
                                {p.widthMm}
                              </td>
                              <td className="py-2 px-3 text-right font-mono tabular-nums">
                                {p.quantity}
                              </td>
                              <td className="py-2 px-3 text-slate-600">
                                {p.respectGrain ? 'Fija' : 'Libre'}
                              </td>
                              <td className="py-2 px-3 font-mono text-[11px] text-slate-700">
                                {cantos.length > 0 ? cantos.join(' · ') : 'Sin canto'}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-800">
                    Ajusta las columnas de <strong>Largo</strong> y <strong>Ancho</strong> arriba para previsualizar las piezas.
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 text-xs">
            <label className="inline-flex items-center gap-1.5 cursor-pointer font-semibold text-slate-700">
              <input
                type="radio"
                name="importAction"
                checked={importAction === 'replace'}
                onChange={() => setImportAction('replace')}
              />
              <span>Reemplazar lista actual</span>
            </label>
            <label className="inline-flex items-center gap-1.5 cursor-pointer font-semibold text-slate-700">
              <input
                type="radio"
                name="importAction"
                checked={importAction === 'append'}
                onChange={() => setImportAction('append')}
              />
              <span>Agregar a la lista actual</span>
            </label>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-bold text-slate-600 hover:text-slate-900"
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={previewResult.pieces.length === 0}
              onClick={handleConfirm}
              className="px-5 py-2.5 bg-slate-900 hover:bg-black disabled:opacity-40 text-white font-bold text-xs rounded-xl flex items-center gap-1.5"
            >
              <Check className="w-4 h-4 text-emerald-400" />
              <span>Importar {previewResult.pieces.length} pieza(s) al despiece</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
