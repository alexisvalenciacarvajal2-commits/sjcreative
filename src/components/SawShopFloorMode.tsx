import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  QrCode,
  Scissors,
  X,
  RotateCcw,
  Layers,
  Check,
  AlertTriangle,
} from 'lucide-react';
import {
  PiezaColocada,
  ReporteOptimizacionTableros,
  formatCantosDetalleList,
} from '../lib/carpentry/boardOptimizer';
import { EdgeBandType } from '../types';

interface SawShopFloorModeProps {
  reporte: ReporteOptimizacionTableros;
  projectTitle: string;
  ordenTrabajoRef: string;
  cutPieceIds: Set<string>;
  onToggleCutPiece: (pieceUnitId: string) => void;
  onMarkSheetAllCut: (pieceUnitIds: string[], markCut: boolean) => void;
  onOpenQrLabelsForRetales: () => void;
  onClose: () => void;
}

const getEdgeStroke = (band: EdgeBandType) => {
  if (band === 'grueso_2mm') return { color: '#D97706', width: 22, dash: undefined };
  if (band === 'delgado_045') return { color: '#0F828F', width: 12, dash: '26,12' };
  return null;
};

export const SawShopFloorMode: React.FC<SawShopFloorModeProps> = ({
  reporte,
  projectTitle,
  ordenTrabajoRef,
  cutPieceIds,
  onToggleCutPiece,
  onMarkSheetAllCut,
  onOpenQrLabelsForRetales,
  onClose,
}) => {
  const [sheetIdx, setSheetIdx] = useState(0);
  const [activeCutStep, setActiveCutStep] = useState(0);
  const [listFilter, setListFilter] = useState<'pendientes' | 'todas'>('todas');

  const safeSheetIdx = Math.min(sheetIdx, Math.max(0, reporte.tableros.length - 1));
  const currentSheet = reporte.tableros[safeSheetIdx] || null;

  const totalPiecesAll = reporte.piezasColocadasTotal;
  const totalCutAll = useMemo(() => {
    let count = 0;
    reporte.tableros.forEach((t) => {
      t.piezasColocadas.forEach((p) => {
        if (cutPieceIds.has(p.id)) count += 1;
      });
    });
    return count;
  }, [reporte, cutPieceIds]);

  const currentSheetPieces = currentSheet?.piezasColocadas || [];
  const currentSheetCutCount = currentSheetPieces.filter((p) => cutPieceIds.has(p.id)).length;
  const isCurrentSheetComplete =
    currentSheetPieces.length > 0 && currentSheetCutCount === currentSheetPieces.length;

  const cortes = currentSheet?.cortesGuillotina || [];
  const safeCutIdx = Math.min(activeCutStep, Math.max(0, cortes.length - 1));
  const activeCut = cortes[safeCutIdx] || null;

  const visibleListPieces = useMemo(() => {
    if (listFilter === 'pendientes') {
      return currentSheetPieces.filter((p) => !cutPieceIds.has(p.id));
    }
    return currentSheetPieces;
  }, [currentSheetPieces, listFilter, cutPieceIds]);

  const handleSelectSheet = (idx: number) => {
    setSheetIdx(idx);
    setActiveCutStep(0);
  };

  const handleNextSheet = () => {
    if (safeSheetIdx < reporte.tableros.length - 1) {
      handleSelectSheet(safeSheetIdx + 1);
    }
  };

  const renderPieceEdges = (pt: PiezaColocada) => {
    const l1 = getEdgeStroke(pt.edgeTypes.l1);
    const l2 = getEdgeStroke(pt.edgeTypes.l2);
    const a1 = getEdgeStroke(pt.edgeTypes.a1);
    const a2 = getEdgeStroke(pt.edgeTypes.a2);
    return (
      <>
        {l1 && (
          <line
            x1={pt.x}
            y1={pt.y + l1.width / 2}
            x2={pt.x + pt.w}
            y2={pt.y + l1.width / 2}
            stroke={l1.color}
            strokeWidth={l1.width}
            strokeDasharray={l1.dash}
          />
        )}
        {l2 && (
          <line
            x1={pt.x}
            y1={pt.y + pt.h - l2.width / 2}
            x2={pt.x + pt.w}
            y2={pt.y + pt.h - l2.width / 2}
            stroke={l2.color}
            strokeWidth={l2.width}
            strokeDasharray={l2.dash}
          />
        )}
        {a1 && (
          <line
            x1={pt.x + a1.width / 2}
            y1={pt.y}
            x2={pt.x + a1.width / 2}
            y2={pt.y + pt.h}
            stroke={a1.color}
            strokeWidth={a1.width}
            strokeDasharray={a1.dash}
          />
        )}
        {a2 && (
          <line
            x1={pt.x + pt.w - a2.width / 2}
            y1={pt.y}
            x2={pt.x + pt.w - a2.width / 2}
            y2={pt.y + pt.h}
            stroke={a2.color}
            strokeWidth={a2.width}
            strokeDasharray={a2.dash}
          />
        )}
      </>
    );
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950 text-white flex flex-col no-print">
      {/* Compact High-Contrast Top Bar */}
      <header className="px-4 py-3 bg-slate-900 border-b border-slate-800 flex items-center justify-between gap-3 shrink-0">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-xs text-cyan-400 font-bold">
            <Scissors className="w-4 h-4 shrink-0" />
            <span>MODO SIERRA</span>
            <span className="text-slate-600">·</span>
            <span className="font-mono text-slate-300 truncate">{ordenTrabajoRef}</span>
          </div>
          <h1 className="text-sm sm:text-base font-extrabold text-white truncate">
            {projectTitle || 'Corte en Escuadradora'}
          </h1>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <div className="text-right font-mono tabular-nums">
            <div className="text-xs sm:text-sm font-black text-emerald-400">
              {totalCutAll} / {totalPiecesAll} cortadas
            </div>
            <div className="text-[11px] text-slate-400">
              {reporte.tablerosConsumidos} tablero(s)
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] px-3 bg-slate-800 hover:bg-slate-700 text-white font-bold text-xs rounded-xl flex items-center justify-center gap-1.5"
          >
            <X className="w-4 h-4" />
            <span className="hidden sm:inline">Salir</span>
          </button>
        </div>
      </header>

      {/* Sheet Switcher Strip (Touch-Friendly) */}
      <div className="px-4 py-2.5 bg-slate-900/70 border-b border-slate-800 flex items-center gap-2 overflow-x-auto shrink-0">
        {reporte.tableros.map((tab, idx) => {
          const cutInTab = tab.piezasColocadas.filter((p) => cutPieceIds.has(p.id)).length;
          const done = tab.piezasColocadas.length > 0 && cutInTab === tab.piezasColocadas.length;
          const active = idx === safeSheetIdx;
          return (
            <button
              key={tab.sheetIndex}
              type="button"
              onClick={() => handleSelectSheet(idx)}
              className={`min-h-[44px] px-3.5 py-2 rounded-xl border text-left transition-colors shrink-0 flex items-center gap-2 ${
                active
                  ? 'bg-[#179BAE] border-cyan-300 text-white'
                  : done
                  ? 'bg-emerald-950/60 border-emerald-700 text-emerald-200'
                  : 'bg-slate-900 border-slate-700 text-slate-300 hover:border-slate-500'
              }`}
            >
              {done ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-300 shrink-0" />
              ) : (
                <Layers className="w-4 h-4 shrink-0 opacity-80" />
              )}
              <div className="leading-tight">
                <div className="text-xs font-extrabold whitespace-nowrap">
                  {tab.origen === 'retal_bodega'
                    ? `Retal Bodega #${tab.numero}`
                    : `Lámina Nueva #${tab.numero}`}
                </div>
                <div className="font-mono text-[10px] opacity-85 tabular-nums whitespace-nowrap">
                  {cutInTab}/{tab.piezasColocadas.length} pzas · {tab.widthMm}×{tab.heightMm}
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {/* Main Split Workspace: Touch SVG Plan + Large Piece Checklist */}
      <div className="flex-1 overflow-y-auto grid grid-cols-1 lg:grid-cols-12 gap-4 p-4 pb-24">
        {/* Left/Top: Interactive High-Contrast Cutting Plan */}
        <div className="lg:col-span-7 flex flex-col gap-3">
          {currentSheet ? (
            <>
              {/* Active Sheet Metadata & Active Guillotine Step */}
              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-3.5 flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <div className="text-xs font-bold text-slate-300">
                    {currentSheet.origen === 'retal_bodega' ? (
                      <span className="text-emerald-400">
                        Retal de Bodega ({currentSheet.ubicacionEstante || 'Rack Retales'})
                      </span>
                    ) : (
                      <span>Lámina Nueva · {reporte.material}</span>
                    )}
                    <span className="mx-1.5 text-slate-600">·</span>
                    <span className="font-mono tabular-nums">
                      {currentSheet.widthMm} × {currentSheet.heightMm} mm
                    </span>
                  </div>
                  {activeCut ? (
                    <div className="text-sm sm:text-base font-black text-amber-300 font-mono tabular-nums">
                      Paso {activeCut.paso}/{cortes.length}: Ajustar guía a {activeCut.medidaGuiaMm} mm (
                      {activeCut.orientacion === 'vertical' ? 'Corte Vertical' : 'Corte Horizontal'})
                    </div>
                  ) : (
                    <div className="text-xs text-slate-400">
                      Toca cualquier pieza en el plano o en la lista para tacharla como cortada.
                    </div>
                  )}
                </div>

                {/* Legend */}
                <div className="flex flex-wrap items-center gap-3 text-[11px] font-bold">
                  <span className="inline-flex items-center gap-1.5 text-cyan-300">
                    <span className="w-4 h-1 bg-[#0F828F] inline-block" />
                    Canto 0.45mm
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-amber-300">
                    <span className="w-4 h-1.5 bg-[#D97706] inline-block" />
                    Canto 2mm
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-emerald-300">
                    <Check className="w-3.5 h-3.5" />
                    Cortada
                  </span>
                </div>
              </div>

              {/* High-Contrast Touch SVG Board */}
              <div className="bg-white rounded-2xl p-3 border-2 border-slate-700 overflow-x-auto">
                <svg
                  viewBox={`0 0 ${currentSheet.widthMm} ${currentSheet.heightMm}`}
                  className="w-full h-auto max-h-[52vh] bg-slate-100 border-2 border-slate-900 select-none"
                >
                  {/* Useful retales */}
                  {currentSheet.retalesUtiles.map((ret) => (
                    <g key={ret.id}>
                      <rect
                        x={ret.ubicacionCorte.x}
                        y={ret.ubicacionCorte.y}
                        width={ret.largoMm}
                        height={ret.anchoMm}
                        fill="#ecfdf5"
                        stroke="#059669"
                        strokeWidth={10}
                        strokeDasharray="24,14"
                      />
                      {ret.largoMm >= 300 && ret.anchoMm >= 220 && (
                        <text
                          x={ret.ubicacionCorte.x + ret.largoMm / 2}
                          y={ret.ubicacionCorte.y + ret.anchoMm / 2}
                          textAnchor="middle"
                          dominantBaseline="middle"
                          fill="#047857"
                          fontSize={48}
                          fontWeight="bold"
                          fontFamily="monospace"
                        >
                          RETAL {ret.largoMm}×{ret.anchoMm}
                        </text>
                      )}
                    </g>
                  ))}

                  {/* Placed Pieces (Tap directly to mark cut) */}
                  {currentSheetPieces.map((pt) => {
                    const isCut = cutPieceIds.has(pt.id);
                    const minDim = Math.min(pt.w, pt.h);
                    const fontSize = Math.max(36, Math.min(64, minDim * 0.19));

                    return (
                      <g
                        key={pt.id}
                        className="cursor-pointer"
                        onClick={() => onToggleCutPiece(pt.id)}
                      >
                        <rect
                          x={pt.x}
                          y={pt.y}
                          width={pt.w}
                          height={pt.h}
                          fill={isCut ? '#d1fae5' : pt.fillColor}
                          fillOpacity={isCut ? 0.55 : 0.95}
                          stroke={isCut ? '#059669' : '#0f172a'}
                          strokeWidth={isCut ? 8 : 6}
                        />

                        {/* Grain direction indicator lines when vetaFija */}
                        {pt.vetaFija && !isCut && (
                          <g opacity={0.28} stroke="#334155" strokeWidth={4}>
                            <line
                              x1={pt.x + 36}
                              y1={pt.y + pt.h * 0.35}
                              x2={pt.x + pt.w - 36}
                              y2={pt.y + pt.h * 0.35}
                            />
                            <line
                              x1={pt.x + 36}
                              y1={pt.y + pt.h * 0.65}
                              x2={pt.x + pt.w - 36}
                              y2={pt.y + pt.h * 0.65}
                            />
                          </g>
                        )}

                        {/* Differentiated 0.45mm vs 2mm Edge Bands */}
                        {renderPieceEdges(pt)}

                        {/* Crossed-out lines when cut */}
                        {isCut && (
                          <g stroke="#059669" strokeWidth={10} opacity={0.7}>
                            <line x1={pt.x + 18} y1={pt.y + 18} x2={pt.x + pt.w - 18} y2={pt.y + pt.h - 18} />
                            <line x1={pt.x + pt.w - 18} y1={pt.y + 18} x2={pt.x + 18} y2={pt.y + pt.h - 18} />
                          </g>
                        )}

                        {/* Dimensions & Label */}
                        <text
                          x={pt.x + pt.w / 2}
                          y={pt.y + 56}
                          textAnchor="middle"
                          fill={isCut ? '#065f46' : '#0f172a'}
                          fontSize={fontSize}
                          fontWeight="bold"
                          fontFamily="monospace"
                        >
                          {Math.round(pt.w)}
                        </text>
                        <text
                          x={pt.x + 44}
                          y={pt.y + pt.h / 2}
                          textAnchor="middle"
                          dominantBaseline="middle"
                          fill={isCut ? '#065f46' : '#0f172a'}
                          fontSize={fontSize * 0.85}
                          fontWeight="bold"
                          fontFamily="monospace"
                          transform={`rotate(-90 ${pt.x + 44} ${pt.y + pt.h / 2})`}
                        >
                          {Math.round(pt.h)}
                        </text>
                        {pt.w >= 320 && pt.h >= 200 && (
                          <text
                            x={pt.x + pt.w / 2}
                            y={pt.y + pt.h / 2}
                            textAnchor="middle"
                            dominantBaseline="middle"
                            fill={isCut ? '#047857' : '#1e293b'}
                            fontSize={Math.max(32, fontSize * 0.78)}
                            fontWeight="bold"
                            fontFamily="sans-serif"
                          >
                            {isCut ? `✓ #${pt.partIndex}` : `#${pt.partIndex} ${pt.etiqueta.slice(0, 14)}`}
                          </text>
                        )}
                      </g>
                    );
                  })}

                  {/* Active Guillotine Through-Cut Highlight */}
                  {activeCut && (
                    <g>
                      {activeCut.orientacion === 'vertical' ? (
                        <line
                          x1={activeCut.coordenadaMm}
                          y1={activeCut.desdeMm}
                          x2={activeCut.coordenadaMm}
                          y2={activeCut.hastaMm}
                          stroke="#DC2626"
                          strokeWidth={18}
                          strokeDasharray="34,18"
                        />
                      ) : (
                        <line
                          x1={activeCut.desdeMm}
                          y1={activeCut.coordenadaMm}
                          x2={activeCut.hastaMm}
                          y2={activeCut.coordenadaMm}
                          stroke="#DC2626"
                          strokeWidth={18}
                          strokeDasharray="34,18"
                        />
                      )}
                    </g>
                  )}
                </svg>
              </div>

              {/* Sheet Completion & Offcut Labeling Alert */}
              {isCurrentSheetComplete && (
                <div className="bg-emerald-950 border-2 border-emerald-500 rounded-2xl p-4 space-y-3">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      <CheckCircle2 className="w-6 h-6 text-emerald-400 shrink-0" />
                      <div>
                        <div className="text-sm font-black text-white">
                          ¡Tablero #{currentSheet.numero} 100% cortado!
                        </div>
                        <div className="text-xs text-emerald-200">
                          {currentSheet.retalesUtiles.length > 0
                            ? `Etiqueta ${currentSheet.retalesUtiles.length} sobrante(s) útil(es) para bodega antes de retirar de máquina.`
                            : 'Sin retales útiles grandes en este tablero. Puedes avanzar al siguiente.'}
                        </div>
                      </div>
                    </div>
                  </div>

                  {currentSheet.retalesUtiles.length > 0 && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {currentSheet.retalesUtiles.map((ret) => (
                        <div
                          key={ret.id}
                          className="bg-emerald-900/60 border border-emerald-700 rounded-xl px-3 py-2 flex items-center justify-between text-xs font-mono tabular-nums"
                        >
                          <span className="font-bold text-white">
                            Retal {ret.largoMm} × {ret.anchoMm} mm
                          </span>
                          <span className="text-emerald-300">{ret.areaM2} m²</span>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-2">
                    {currentSheet.retalesUtiles.length > 0 && (
                      <button
                        type="button"
                        onClick={onOpenQrLabelsForRetales}
                        className="min-h-[48px] px-4 py-2.5 bg-white text-slate-950 font-extrabold text-xs rounded-xl flex items-center gap-2"
                      >
                        <QrCode className="w-4 h-4 text-[#0F828F]" />
                        <span>Etiquetar QR de Retales</span>
                      </button>
                    )}
                    {safeSheetIdx < reporte.tableros.length - 1 && (
                      <button
                        type="button"
                        onClick={handleNextSheet}
                        className="min-h-[48px] px-5 py-2.5 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-xs rounded-xl flex items-center gap-2"
                      >
                        <span>Cargar Siguiente Tablero (#{safeSheetIdx + 2})</span>
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              )}
            </>
          ) : (
            <div className="p-8 bg-slate-900 rounded-2xl text-center text-slate-400">
              No hay tableros calculados para cortar.
            </div>
          )}
        </div>

        {/* Right/Bottom: Giant Tactile Piece Checklist */}
        <div className="lg:col-span-5 flex flex-col gap-3">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-3.5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs font-extrabold text-white">
                Piezas de este tablero ({currentSheetCutCount}/{currentSheetPieces.length})
              </div>
              <div className="flex items-center gap-1 bg-slate-800 p-1 rounded-xl text-xs">
                <button
                  type="button"
                  onClick={() => setListFilter('todas')}
                  className={`px-3 py-1.5 rounded-lg font-bold ${
                    listFilter === 'todas' ? 'bg-white text-slate-950' : 'text-slate-300'
                  }`}
                >
                  Todas
                </button>
                <button
                  type="button"
                  onClick={() => setListFilter('pendientes')}
                  className={`px-3 py-1.5 rounded-lg font-bold ${
                    listFilter === 'pendientes' ? 'bg-white text-slate-950' : 'text-slate-300'
                  }`}
                >
                  Pendientes ({currentSheetPieces.length - currentSheetCutCount})
                </button>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  onMarkSheetAllCut(
                    currentSheetPieces.map((p) => p.id),
                    !isCurrentSheetComplete
                  )
                }
                className="flex-1 min-h-[44px] px-3 py-2 bg-slate-800 hover:bg-slate-700 text-slate-100 font-bold text-xs rounded-xl flex items-center justify-center gap-1.5"
              >
                {isCurrentSheetComplete ? (
                  <>
                    <RotateCcw className="w-4 h-4" />
                    <span>Desmarcar tablero</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                    <span>Marcar todo el tablero cortado</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Tactile Piece Cards */}
          <div className="space-y-2">
            {visibleListPieces.length === 0 ? (
              <div className="p-6 bg-slate-900 border border-slate-800 rounded-2xl text-center text-xs text-emerald-300 font-bold">
                Todas las piezas de este tablero ya están cortadas.
              </div>
            ) : (
              visibleListPieces.map((pt) => {
                const isCut = cutPieceIds.has(pt.id);
                const cantosDetalle = formatCantosDetalleList(pt.edgeTypes);
                return (
                  <button
                    key={pt.id}
                    type="button"
                    onClick={() => onToggleCutPiece(pt.id)}
                    className={`w-full min-h-[68px] p-3.5 rounded-2xl border text-left transition-all flex items-center justify-between gap-3 active:scale-[0.99] ${
                      isCut
                        ? 'bg-emerald-950/50 border-emerald-700 text-emerald-200'
                        : 'bg-slate-900 border-slate-700 hover:border-cyan-400 text-white'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-black text-cyan-400">
                          #{pt.partIndex}
                        </span>
                        <span
                          className={`text-sm font-extrabold truncate ${
                            isCut ? 'line-through text-emerald-300/80' : 'text-white'
                          }`}
                        >
                          {pt.etiqueta}
                        </span>
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs font-mono tabular-nums">
                        <span className="font-black text-base text-white">
                          {Math.round(pt.w)} × {Math.round(pt.h)} mm
                        </span>
                        <span className="text-slate-500">·</span>
                        <span className={pt.vetaFija ? 'text-amber-300 font-bold' : 'text-slate-400'}>
                          {pt.vetaFija ? 'Veta FIJA (no girar)' : 'Veta libre'}
                        </span>
                      </div>
                      <div className="mt-1 text-xs font-mono text-slate-300">
                        Cantos:{' '}
                        <strong className={cantosDetalle.length > 0 ? 'text-amber-300' : 'text-slate-500'}>
                          {cantosDetalle.length > 0 ? cantosDetalle.join(' · ') : 'Sin tapacanto'}
                        </strong>
                      </div>
                    </div>

                    <div
                      className={`w-12 h-12 rounded-xl flex items-center justify-center shrink-0 border-2 ${
                        isCut
                          ? 'bg-emerald-500 border-emerald-400 text-slate-950'
                          : 'bg-slate-800 border-slate-600 text-slate-400'
                      }`}
                    >
                      <Check className="w-6 h-6 stroke-[3]" />
                    </div>
                  </button>
                );
              })
            )}
          </div>

          {reporte.piezasNoAnidadas.length > 0 && (
            <div className="p-3.5 rounded-2xl bg-red-950/60 border border-red-700 text-xs text-red-200 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
              <span>
                Hay {reporte.piezasNoAnidadas.length} pieza(s) fuera de medida máxima de tablero.
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Thumb-Zone Fixed Bottom Action Bar (<= 15% height, >= 48px buttons) */}
      <footer className="fixed bottom-0 left-0 right-0 bg-slate-900/95 backdrop-blur-md border-t border-slate-800 px-4 py-2.5 flex items-center justify-between gap-2 z-50">
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={safeCutIdx <= 0}
            onClick={() => setActiveCutStep((s) => Math.max(0, s - 1))}
            className="min-h-[48px] px-3.5 bg-slate-800 hover:bg-slate-700 disabled:opacity-35 text-white font-bold text-xs rounded-xl flex items-center gap-1"
          >
            <ChevronLeft className="w-4 h-4" />
            <span>Corte Ant.</span>
          </button>

          <button
            type="button"
            disabled={cortes.length === 0 || safeCutIdx >= cortes.length - 1}
            onClick={() => setActiveCutStep((s) => Math.min(cortes.length - 1, s + 1))}
            className="min-h-[48px] px-4 bg-amber-500 hover:bg-amber-400 disabled:opacity-35 text-slate-950 font-extrabold text-xs rounded-xl flex items-center gap-1"
          >
            <span>
              Siguiente Corte ({cortes.length > 0 ? `${safeCutIdx + 1}/${cortes.length}` : '0'})
            </span>
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        <button
          type="button"
          disabled={safeSheetIdx >= reporte.tableros.length - 1}
          onClick={handleNextSheet}
          className="min-h-[48px] px-4 bg-[#179BAE] hover:bg-cyan-500 disabled:opacity-35 text-white font-extrabold text-xs rounded-xl flex items-center gap-1.5"
        >
          <span>Sig. Tablero</span>
          <ChevronRight className="w-4 h-4" />
        </button>
      </footer>
    </div>
  );
};
