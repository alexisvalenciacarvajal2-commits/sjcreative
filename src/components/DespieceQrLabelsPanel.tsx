import React, { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import { BrandLogo } from './BrandLogo';
import {
  QrCode,
  Printer,
  Download,
  Search,
  Check,
  Copy,
  X,
  Eye,
  Recycle,
} from 'lucide-react';
import { DespiecePiece, EdgeBandType } from '../types';
import {
  EdgeBandMap,
  ReporteOptimizacionTableros,
  formatCantosDetalleList,
  getPieceEdgeTypes,
} from '../lib/carpentry/boardOptimizer';

export interface DespieceQrLabelsPanelProps {
  pieces: DespiecePiece[];
  reporte: ReporteOptimizacionTableros;
  projectTitle: string;
  ordenTrabajoRef: string;
  activeMaterialName: string;
  defaultThicknessMm: number;
  focusedPieceId: string | null;
  initialViewMode?: 'pieces' | 'retales';
  onClearFocus: () => void;
  onNotify?: (msg: string, type?: 'success' | 'info' | 'warning' | 'error') => void;
}

type LabelScope = 'expanded' | 'unique';
type LabelFormat = 'a4_grid' | 'thermal_100x60';
type LabelCategory = 'pieces' | 'retales';

interface QrLabelItem {
  unitId: string;
  pieceId: string;
  partIndex: number;
  unitNumber: number;
  totalUnits: number;
  pieceName: string;
  materialName: string;
  lengthMm: number;
  widthMm: number;
  thicknessMm: number;
  respectGrain: boolean;
  edgeTypes: EdgeBandMap;
  cantosList: string[];
  cantosText: string;
  tableroNumero: number | null;
  isRetal?: boolean;
  qrPayload: string;
}

const getEdgeColor = (band: EdgeBandType) => {
  if (band === 'grueso_2mm') return '#D97706';
  if (band === 'delgado_045') return '#0F828F';
  return '#cbd5e1';
};

export const DespieceQrLabelsPanel: React.FC<DespieceQrLabelsPanelProps> = ({
  pieces,
  reporte,
  projectTitle,
  ordenTrabajoRef,
  activeMaterialName,
  defaultThicknessMm,
  focusedPieceId,
  initialViewMode = 'pieces',
  onClearFocus,
  onNotify,
}) => {
  const [category, setCategory] = useState<LabelCategory>(initialViewMode);
  const [scope, setScope] = useState<LabelScope>('expanded');
  const [printFormat, setPrintFormat] = useState<LabelFormat>('a4_grid');
  const [searchQuery, setSearchQuery] = useState('');
  const [singlePrintUnitId, setSinglePrintUnitId] = useState<string | null>(null);
  const [inspectPayloadItem, setInspectPayloadItem] = useState<QrLabelItem | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [qrDataUrls, setQrDataUrls] = useState<Record<string, string>>({});

  useEffect(() => {
    setCategory(initialViewMode);
  }, [initialViewMode]);

  const boardLookup = useMemo(() => {
    const map = new Map<string, number>();
    reporte.tableros.forEach((tab) => {
      tab.piezasColocadas.forEach((pt) => {
        map.set(pt.id, tab.numero);
      });
    });
    return map;
  }, [reporte]);

  const allPieceLabels = useMemo<QrLabelItem[]>(() => {
    const cleanProject = projectTitle.trim() || 'Proyecto Despiece';
    const cleanOt = ordenTrabajoRef.trim() || 'OT-MANUAL';
    const result: QrLabelItem[] = [];

    pieces.forEach((p, idx) => {
      const partIndex = idx + 1;
      const qty = Math.max(1, Math.floor(p.quantity));
      const count = scope === 'expanded' ? qty : 1;
      const edgeTypes = getPieceEdgeTypes(p);
      const cantosList = formatCantosDetalleList(edgeTypes);
      const cantosText = cantosList.length > 0 ? cantosList.join(' · ') : 'Sin tapacanto';
      const matName = p.materialName || activeMaterialName;
      const thick = p.thicknessMm || defaultThicknessMm;

      for (let u = 1; u <= count; u++) {
        const unitId = `${p.id}-${u}`;
        const tableroNumero = boardLookup.get(unitId) ?? boardLookup.get(`${p.id}-1`) ?? null;

        const payloadObj = {
          id: unitId,
          pieza: p.pieceName || `Pieza #${partIndex}`,
          codigo: `P${partIndex}-${u}/${qty}`,
          proyecto: cleanProject,
          ot: cleanOt,
          medidas: `${p.lengthMm}x${p.widthMm}x${thick}mm`,
          material: matName,
          veta: p.respectGrain ? 'Fija' : 'Libre',
          cantos: cantosText,
          cantosDetalle: {
            L1: edgeTypes.l1,
            L2: edgeTypes.l2,
            A1: edgeTypes.a1,
            A2: edgeTypes.a2,
          },
          tablero: tableroNumero ?? undefined,
        };

        result.push({
          unitId,
          pieceId: p.id,
          partIndex,
          unitNumber: u,
          totalUnits: qty,
          pieceName: p.pieceName || `Pieza #${partIndex}`,
          materialName: matName,
          lengthMm: p.lengthMm,
          widthMm: p.widthMm,
          thicknessMm: thick,
          respectGrain: p.respectGrain,
          edgeTypes,
          cantosList,
          cantosText,
          tableroNumero,
          qrPayload: JSON.stringify(payloadObj),
        });
      }
    });

    return result;
  }, [
    pieces,
    scope,
    projectTitle,
    ordenTrabajoRef,
    activeMaterialName,
    defaultThicknessMm,
    boardLookup,
  ]);

  const allRetalLabels = useMemo<QrLabelItem[]>(() => {
    const cleanProject = projectTitle.trim() || 'Proyecto Despiece';
    const cleanOt = ordenTrabajoRef.trim() || 'OT-MANUAL';
    const emptyEdges: EdgeBandMap = { l1: 'none', l2: 'none', a1: 'none', a2: 'none' };

    return reporte.retalesGenerados.map((ret, idx) => {
      const payloadObj = {
        tipo: 'RETAL_BODEGA',
        id: ret.id,
        material: ret.material,
        medidas: `${ret.largoMm}x${ret.anchoMm}x${defaultThicknessMm}mm`,
        areaM2: ret.areaM2,
        origenProyecto: cleanProject,
        ot: cleanOt,
        tableroOrigen: ret.tableroNumero,
      };
      return {
        unitId: ret.id,
        pieceId: ret.id,
        partIndex: idx + 1,
        unitNumber: 1,
        totalUnits: 1,
        pieceName: `Retal Útil · ${ret.areaM2} m²`,
        materialName: ret.material,
        lengthMm: ret.largoMm,
        widthMm: ret.anchoMm,
        thicknessMm: defaultThicknessMm,
        respectGrain: false,
        edgeTypes: emptyEdges,
        cantosList: [],
        cantosText: 'Sobrante reutilizable para bodega',
        tableroNumero: ret.tableroNumero,
        isRetal: true,
        qrPayload: JSON.stringify(payloadObj),
      };
    });
  }, [reporte.retalesGenerados, projectTitle, ordenTrabajoRef, defaultThicknessMm]);

  const visibleLabels = useMemo(() => {
    let list = category === 'retales' ? allRetalLabels : allPieceLabels;
    if (category === 'pieces' && focusedPieceId) {
      list = list.filter((item) => item.pieceId === focusedPieceId || item.unitId === focusedPieceId);
    }
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      list = list.filter(
        (item) =>
          item.pieceName.toLowerCase().includes(q) ||
          item.unitId.toLowerCase().includes(q) ||
          item.cantosText.toLowerCase().includes(q)
      );
    }
    return list;
  }, [category, allPieceLabels, allRetalLabels, focusedPieceId, searchQuery]);

  useEffect(() => {
    let cancelled = false;
    const generateAll = async () => {
      const nextMap: Record<string, string> = {};
      await Promise.all(
        visibleLabels.map(async (item) => {
          try {
            const url = await QRCode.toDataURL(item.qrPayload, {
              width: 220,
              margin: 1,
              errorCorrectionLevel: 'M',
              color: {
                dark: '#0f172a',
                light: '#ffffff',
              },
            });
            nextMap[item.unitId] = url;
          } catch {
            // Skip failed QR
          }
        })
      );
      if (!cancelled) {
        setQrDataUrls(nextMap);
      }
    };
    generateAll();
    return () => {
      cancelled = true;
    };
  }, [visibleLabels]);

  useEffect(() => {
    const handleAfterPrint = () => {
      setSinglePrintUnitId(null);
    };
    window.addEventListener('afterprint', handleAfterPrint);
    return () => window.removeEventListener('afterprint', handleAfterPrint);
  }, []);

  const handlePrintAllVisible = () => {
    setSinglePrintUnitId(null);
    window.setTimeout(() => {
      window.print();
    }, 60);
  };

  const handlePrintSingleLabel = (unitId: string) => {
    setSinglePrintUnitId(unitId);
    window.setTimeout(() => {
      window.print();
    }, 80);
  };

  const handleCopyPayload = async (item: QrLabelItem) => {
    try {
      await navigator.clipboard.writeText(item.qrPayload);
      setCopiedId(item.unitId);
      if (onNotify) onNotify('Datos del código QR copiados.', 'info');
      window.setTimeout(() => setCopiedId(null), 1600);
    } catch {
      if (onNotify) onNotify('No se pudo copiar al portapapeles.', 'warning');
    }
  };

  const handleDownloadPngLabel = async (item: QrLabelItem) => {
    const qrSrc = qrDataUrls[item.unitId];
    if (!qrSrc) return;

    const canvas = document.createElement('canvas');
    const W = 900;
    const H = 540;
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = item.isRetal ? '#059669' : '#0f172a';
    ctx.lineWidth = 6;
    ctx.strokeRect(12, 12, W - 24, H - 24);

    ctx.fillStyle = item.isRetal ? '#065f46' : '#0f172a';
    ctx.fillRect(12, 12, W - 24, 72);

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 26px sans-serif';
    const headerTitle = item.isRetal
      ? `RETAL BODEGA · ${item.materialName.slice(0, 26)}`
      : (projectTitle.trim() || 'Proyecto Despiece').slice(0, 34);
    ctx.fillText(headerTitle, 32, 57);

    ctx.font = 'bold 20px monospace';
    ctx.textAlign = 'right';
    const rightHeader = `${ordenTrabajoRef.trim() || 'OT-MANUAL'}${
      item.tableroNumero ? ` · TAB #${item.tableroNumero}` : ''
    }`;
    ctx.fillText(rightHeader, W - 32, 56);
    ctx.textAlign = 'left';

    ctx.fillStyle = item.isRetal ? '#059669' : '#0F828F';
    ctx.font = 'bold 22px monospace';
    ctx.fillText(
      `ID: ${item.unitId}   ·   #${item.partIndex} (${item.unitNumber}/${item.totalUnits})`,
      34,
      128
    );

    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 36px sans-serif';
    ctx.fillText(item.pieceName.slice(0, 26), 34, 178);

    ctx.font = 'bold 40px monospace';
    ctx.fillText(`${item.lengthMm} × ${item.widthMm} mm`, 34, 236);

    ctx.fillStyle = '#475569';
    ctx.font = '600 20px sans-serif';
    ctx.fillText(
      `${item.materialName.slice(0, 34)} · ${item.thicknessMm} mm · Veta ${
        item.respectGrain ? 'Fija' : 'Libre'
      }`,
      34,
      276
    );

    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 22px sans-serif';
    ctx.fillText(`Cantos: ${item.cantosText}`, 34, 324);

    if (!item.isRetal) {
      const rx = 56;
      const ry = 362;
      const rw = 360;
      const rh = 114;

      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(rx, ry, rw, rh);

      const drawEdge = (
        x1: number,
        y1: number,
        x2: number,
        y2: number,
        band: EdgeBandType
      ) => {
        ctx.beginPath();
        ctx.setLineDash(band === 'none' ? [8, 8] : band === 'delgado_045' ? [14, 6] : []);
        ctx.strokeStyle = getEdgeColor(band);
        ctx.lineWidth = band === 'grueso_2mm' ? 12 : band === 'delgado_045' ? 7 : 3;
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
        ctx.setLineDash([]);
      };

      drawEdge(rx, ry, rx + rw, ry, item.edgeTypes.l1);
      drawEdge(rx, ry + rh, rx + rw, ry + rh, item.edgeTypes.l2);
      drawEdge(rx, ry, rx, ry + rh, item.edgeTypes.a1);
      drawEdge(rx + rw, ry, rx + rw, ry + rh, item.edgeTypes.a2);

      ctx.font = 'bold 17px monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = getEdgeColor(item.edgeTypes.l1);
      ctx.fillText('L1', rx + rw / 2, ry - 10);
      ctx.fillStyle = getEdgeColor(item.edgeTypes.l2);
      ctx.fillText('L2', rx + rw / 2, ry + rh + 24);
      ctx.fillStyle = getEdgeColor(item.edgeTypes.a1);
      ctx.fillText('A1', rx - 22, ry + rh / 2 + 6);
      ctx.fillStyle = getEdgeColor(item.edgeTypes.a2);
      ctx.fillText('A2', rx + rw + 22, ry + rh / 2 + 6);
      ctx.fillStyle = '#334155';
      ctx.font = 'bold 20px monospace';
      ctx.fillText(`${item.lengthMm}×${item.widthMm}`, rx + rw / 2, ry + rh / 2 + 7);
      ctx.textAlign = 'left';
    }

    const qrImg = new Image();
    qrImg.onload = () => {
      const qrSize = 270;
      const qx = W - qrSize - 42;
      const qy = 128;
      ctx.drawImage(qrImg, qx, qy, qrSize, qrSize);

      ctx.fillStyle = '#0f172a';
      ctx.font = 'bold 18px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(item.unitId, qx + qrSize / 2, qy + qrSize + 28);
      ctx.fillStyle = '#64748b';
      ctx.font = '600 15px sans-serif';
      ctx.fillText('El Taller del Artesano', qx + qrSize / 2, qy + qrSize + 56);

      const link = document.createElement('a');
      link.download = `etiqueta-${item.unitId}.png`;
      link.href = canvas.toDataURL('image/png');
      link.click();
      if (onNotify) onNotify(`Etiqueta PNG descargada (${item.unitId}).`, 'success');
    };
    qrImg.src = qrSrc;
  };

  const expandedTotal = useMemo(
    () => pieces.reduce((acc, p) => acc + Math.max(1, Math.floor(p.quantity)), 0),
    [pieces]
  );

  return (
    <div className="p-6 space-y-5 overflow-y-auto print-unclipped">
      {/* Toolbar (hidden on print) */}
      <div className="space-y-4 no-print">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-extrabold text-slate-900">
              Etiquetas QR Imprimibles de Taller (Piezas y Retales)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Identificación instantánea en escuadradora y enchapadora diferenciando cantos 0.45 mm (turquesa) y 2 mm (ámbar), más etiquetas para retales de bodega.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={visibleLabels.length === 0}
              onClick={handlePrintAllVisible}
              className="px-4 py-2.5 bg-slate-900 hover:bg-black disabled:opacity-50 text-white font-bold text-xs rounded-xl flex items-center gap-2 whitespace-nowrap shrink-0"
            >
              <Printer className="w-4 h-4" />
              <span>Imprimir Etiquetas ({visibleLabels.length})</span>
            </button>
          </div>
        </div>

        {/* Controls Strip */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1 border-t border-slate-100">
          <div className="flex flex-wrap items-center gap-2">
            {/* Pieces vs Retales */}
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl text-xs">
              <button
                type="button"
                onClick={() => setCategory('pieces')}
                className={`px-3 py-1.5 rounded-lg font-bold transition-colors whitespace-nowrap shrink-0 ${
                  category === 'pieces'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Piezas ({expandedTotal})
              </button>
              <button
                type="button"
                onClick={() => setCategory('retales')}
                className={`px-3 py-1.5 rounded-lg font-bold transition-colors flex items-center gap-1 whitespace-nowrap shrink-0 ${
                  category === 'retales'
                    ? 'bg-emerald-600 text-white shadow-xs'
                    : 'text-emerald-800 hover:bg-emerald-50'
                }`}
              >
                <Recycle className="w-3.5 h-3.5" />
                <span>Retales Bodega ({allRetalLabels.length})</span>
              </button>
            </div>

            {category === 'pieces' && (
              <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl text-xs">
                <button
                  type="button"
                  onClick={() => setScope('expanded')}
                  className={`px-3 py-1.5 rounded-lg font-bold transition-colors whitespace-nowrap shrink-0 ${
                    scope === 'expanded'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Por unidad ({expandedTotal})
                </button>
                <button
                  type="button"
                  onClick={() => setScope('unique')}
                  className={`px-3 py-1.5 rounded-lg font-bold transition-colors whitespace-nowrap shrink-0 ${
                    scope === 'unique'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  1 por tipo ({pieces.length})
                </button>
              </div>
            )}

            {/* Print Format */}
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl text-xs">
              <button
                type="button"
                onClick={() => setPrintFormat('a4_grid')}
                className={`px-3 py-1.5 rounded-lg font-bold transition-colors whitespace-nowrap shrink-0 ${
                  printFormat === 'a4_grid'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Hoja A4 / Carta (2 col)
              </button>
              <button
                type="button"
                onClick={() => setPrintFormat('thermal_100x60')}
                className={`px-3 py-1.5 rounded-lg font-bold transition-colors whitespace-nowrap shrink-0 ${
                  printFormat === 'thermal_100x60'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Térmica 100×60 mm
              </button>
            </div>

            {category === 'pieces' && focusedPieceId && (
              <button
                type="button"
                onClick={onClearFocus}
                className="px-3 py-1.5 bg-[#E6F7F9] text-[#0F828F] hover:bg-cyan-100 font-bold text-xs rounded-xl flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <span>Ver todas las piezas</span>
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filtrar pieza, ID o canto..."
              className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-8 pr-3 py-1.5 text-xs text-slate-800"
            />
          </div>
        </div>
      </div>

      {/* Empty State */}
      {visibleLabels.length === 0 ? (
        <div className="p-8 rounded-2xl border border-slate-200 bg-slate-50 text-center space-y-2 no-print">
          <QrCode className="w-8 h-8 text-slate-400 mx-auto" />
          <div className="text-sm font-bold text-slate-800">
            {category === 'retales'
              ? 'No se generaron retales útiles en la optimización actual'
              : 'No hay piezas que coincidan con el filtro actual'}
          </div>
          <p className="text-xs text-slate-500">
            {category === 'retales'
              ? 'Los retales mayores al umbral útil aparecerán aquí automáticamente para etiquetar.'
              : 'Agrega piezas en la pestaña Piezas o limpia la búsqueda para generar etiquetas QR.'}
          </p>
        </div>
      ) : (
        <div
          className={
            printFormat === 'thermal_100x60'
              ? 'grid grid-cols-1 md:grid-cols-2 gap-4 print:block'
              : 'grid grid-cols-1 lg:grid-cols-2 gap-4 print:grid-cols-2 print:gap-3'
          }
        >
          {visibleLabels.map((item) => {
            const hideInSinglePrint =
              singlePrintUnitId !== null && singlePrintUnitId !== item.unitId;
            const qrUrl = qrDataUrls[item.unitId];

            return (
              <article
                key={item.unitId}
                className={`bg-white border-2 ${
                  item.isRetal ? 'border-emerald-700' : 'border-[#0E4D5B]'
                } rounded-xl overflow-hidden flex flex-col justify-between ${
                  printFormat === 'thermal_100x60' ? 'print-thermal-page' : 'print-label-card'
                } ${hideInSinglePrint ? 'print:hidden' : ''}`}
              >
                {/* Label Header Strip */}
                <div
                  className={`${
                    item.isRetal ? 'bg-emerald-800' : 'bg-[#0E4D5B]'
                  } text-white px-3 py-1.5 flex items-center justify-between gap-2 text-xs`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <BrandLogo variant="mark" framed className="w-6 shrink-0" />
                    <span className="font-extrabold truncate">
                      {item.isRetal
                        ? `RETAL BODEGA · ${projectTitle.trim() || 'Despiece'}`
                        : projectTitle.trim() || 'Proyecto Despiece'}
                    </span>
                  </div>
                  <span className="font-mono text-[11px] text-[#CBE7EE] shrink-0 tabular-nums">
                    {ordenTrabajoRef.trim() || 'OT-MANUAL'}
                    {item.tableroNumero ? ` · Tab #${item.tableroNumero}` : ''}
                  </span>
                </div>

                {/* Label Body */}
                <div className="p-3.5 flex items-stretch justify-between gap-3">
                  <div className="flex-1 min-w-0 flex flex-col justify-between gap-2.5">
                    <div>
                      <div className="font-mono text-[11px] font-bold text-[#0F828F] tabular-nums">
                        ID: {item.unitId} · #{item.partIndex} ({item.unitNumber}/{item.totalUnits})
                      </div>
                      <h3 className="text-sm font-black text-slate-900 leading-tight truncate mt-0.5">
                        {item.pieceName}
                      </h3>
                      <div className="font-mono text-base font-black text-slate-900 tabular-nums mt-1">
                        {item.lengthMm} × {item.widthMm} mm
                        <span className="text-xs font-semibold text-slate-500 ml-1.5">
                          ({item.thicknessMm}mm)
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-600 truncate mt-0.5">
                        {item.materialName} · Veta {item.respectGrain ? 'Fija' : 'Libre'}
                      </div>
                    </div>

                    {!item.isRetal ? (
                      <div className="pt-1.5 border-t border-slate-200 flex items-center gap-3">
                        <svg
                          width="112"
                          height="56"
                          viewBox="0 0 112 56"
                          className="shrink-0"
                          aria-label={`Diagrama de cantos: ${item.cantosText}`}
                        >
                          <rect x="20" y="13" width="72" height="30" fill="#f8fafc" />
                          {/* L1 Top */}
                          <line
                            x1="20"
                            y1="13"
                            x2="92"
                            y2="13"
                            stroke={getEdgeColor(item.edgeTypes.l1)}
                            strokeWidth={
                              item.edgeTypes.l1 === 'grueso_2mm'
                                ? 5
                                : item.edgeTypes.l1 === 'delgado_045'
                                ? 3
                                : 1.5
                            }
                            strokeDasharray={
                              item.edgeTypes.l1 === 'none'
                                ? '4,3'
                                : item.edgeTypes.l1 === 'delgado_045'
                                ? '6,2'
                                : undefined
                            }
                          />
                          {/* L2 Bottom */}
                          <line
                            x1="20"
                            y1="43"
                            x2="92"
                            y2="43"
                            stroke={getEdgeColor(item.edgeTypes.l2)}
                            strokeWidth={
                              item.edgeTypes.l2 === 'grueso_2mm'
                                ? 5
                                : item.edgeTypes.l2 === 'delgado_045'
                                ? 3
                                : 1.5
                            }
                            strokeDasharray={
                              item.edgeTypes.l2 === 'none'
                                ? '4,3'
                                : item.edgeTypes.l2 === 'delgado_045'
                                ? '6,2'
                                : undefined
                            }
                          />
                          {/* A1 Left */}
                          <line
                            x1="20"
                            y1="13"
                            x2="20"
                            y2="43"
                            stroke={getEdgeColor(item.edgeTypes.a1)}
                            strokeWidth={
                              item.edgeTypes.a1 === 'grueso_2mm'
                                ? 5
                                : item.edgeTypes.a1 === 'delgado_045'
                                ? 3
                                : 1.5
                            }
                            strokeDasharray={
                              item.edgeTypes.a1 === 'none'
                                ? '4,3'
                                : item.edgeTypes.a1 === 'delgado_045'
                                ? '6,2'
                                : undefined
                            }
                          />
                          {/* A2 Right */}
                          <line
                            x1="92"
                            y1="13"
                            x2="92"
                            y2="43"
                            stroke={getEdgeColor(item.edgeTypes.a2)}
                            strokeWidth={
                              item.edgeTypes.a2 === 'grueso_2mm'
                                ? 5
                                : item.edgeTypes.a2 === 'delgado_045'
                                ? 3
                                : 1.5
                            }
                            strokeDasharray={
                              item.edgeTypes.a2 === 'none'
                                ? '4,3'
                                : item.edgeTypes.a2 === 'delgado_045'
                                ? '6,2'
                                : undefined
                            }
                          />
                          <text x="56" y="9" textAnchor="middle" fontSize="8" fontFamily="monospace" fontWeight="bold" fill={getEdgeColor(item.edgeTypes.l1)}>
                            L1
                          </text>
                          <text x="56" y="54" textAnchor="middle" fontSize="8" fontFamily="monospace" fontWeight="bold" fill={getEdgeColor(item.edgeTypes.l2)}>
                            L2
                          </text>
                          <text x="10" y="31" textAnchor="middle" fontSize="8" fontFamily="monospace" fontWeight="bold" fill={getEdgeColor(item.edgeTypes.a1)}>
                            A1
                          </text>
                          <text x="102" y="31" textAnchor="middle" fontSize="8" fontFamily="monospace" fontWeight="bold" fill={getEdgeColor(item.edgeTypes.a2)}>
                            A2
                          </text>
                        </svg>

                        <div className="min-w-0 text-[11px]">
                          <div className="font-bold text-slate-800">Cantos (0.45 / 2mm)</div>
                          <div
                            className={`font-mono font-extrabold tabular-nums ${
                              item.cantosList.length > 0 ? 'text-slate-900' : 'text-slate-400'
                            }`}
                          >
                            {item.cantosText}
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div className="pt-1.5 border-t border-emerald-200 text-[11px] font-bold text-emerald-800">
                        Guardar en estantería de retales reutilizables · Prioridad automática en próximos despieces
                      </div>
                    )}
                  </div>

                  {/* Right: Scannable QR Code */}
                  <div className="w-28 shrink-0 flex flex-col items-center justify-center border-l border-slate-200 pl-3">
                    {qrUrl ? (
                      <img
                        src={qrUrl}
                        alt={`Código QR ${item.pieceName} (${item.unitId})`}
                        className="w-24 h-24 object-contain"
                      />
                    ) : (
                      <div className="w-24 h-24 bg-slate-100 rounded flex items-center justify-center text-[10px] text-slate-400 font-mono">
                        QR...
                      </div>
                    )}
                    <div className="font-mono text-[10px] font-bold text-slate-700 mt-1 text-center truncate w-full tabular-nums">
                      {item.unitId}
                    </div>
                  </div>
                </div>

                {/* Per-label Actions Footer */}
                <div className="px-3.5 py-2 bg-slate-50 border-t border-slate-200 flex items-center justify-between gap-2 text-[11px] no-print">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handlePrintSingleLabel(item.unitId)}
                      className="text-slate-700 hover:text-slate-950 font-bold flex items-center gap-1 whitespace-nowrap"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      <span>Imprimir esta</span>
                    </button>
                    <span className="text-slate-300" aria-hidden="true">
                      ·
                    </span>
                    <button
                      type="button"
                      onClick={() => handleDownloadPngLabel(item)}
                      className="text-[#0F828F] hover:text-[#179BAE] font-bold flex items-center gap-1 whitespace-nowrap"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>PNG</span>
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => setInspectPayloadItem(item)}
                    className="text-slate-500 hover:text-slate-800 font-semibold flex items-center gap-1 whitespace-nowrap"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>Datos QR</span>
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* QR Payload Inspection Modal */}
      {inspectPayloadItem && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-2 sm:p-4 no-print">
          <div className="bg-white rounded-2xl border border-slate-200 max-w-md w-full max-h-[85dvh] flex flex-col overflow-hidden shadow-xl">
            <div className="shrink-0 flex items-center justify-between border-b border-slate-100 px-5 py-3.5">
              <div>
                <h3 className="text-sm font-extrabold text-slate-900">
                  Contenido codificado en QR
                </h3>
                <p className="text-xs text-slate-500">
                  {inspectPayloadItem.pieceName} · ID {inspectPayloadItem.unitId}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setInspectPayloadItem(null)}
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5">
              <pre className="bg-slate-950 text-emerald-300 p-3.5 rounded-xl text-[11px] font-mono overflow-x-auto leading-relaxed">
                {JSON.stringify(JSON.parse(inspectPayloadItem.qrPayload), null, 2)}
              </pre>
            </div>

            <div className="shrink-0 flex items-center justify-end gap-2 px-5 py-3.5 pb-[max(0.875rem,env(safe-area-inset-bottom))] border-t border-slate-100 bg-slate-50/70">
              <button
                type="button"
                onClick={() => handleCopyPayload(inspectPayloadItem)}
                className="px-3.5 py-2 bg-white border border-slate-200 hover:bg-slate-100 text-slate-800 font-bold text-xs rounded-xl flex items-center gap-1.5"
              >
                {copiedId === inspectPayloadItem.unitId ? (
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                <span>Copiar JSON</span>
              </button>
              <button
                type="button"
                onClick={() => setInspectPayloadItem(null)}
                className="px-4 py-2 bg-slate-900 text-white font-bold text-xs rounded-xl"
              >
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
