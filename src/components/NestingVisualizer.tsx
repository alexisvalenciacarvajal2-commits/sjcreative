import React, { useState } from 'react';
import { LayoutGrid, Check } from 'lucide-react';

interface NestingVisualizerProps {
  sheetWidthMm: number;
  sheetHeightMm: number;
  partWidthMm: number;
  partHeightMm: number;
  gapMm?: number;
  borderMarginMm?: number;
  materialName?: string;
  onApplyResults?: (count: number, perimeterMeters: number) => void;
}

export const NestingVisualizer: React.FC<NestingVisualizerProps> = ({
  sheetWidthMm = 1300,
  sheetHeightMm = 900,
  partWidthMm = 100,
  partHeightMm = 100,
  gapMm = 4,
  borderMarginMm = 10,
  onApplyResults,
}) => {
  const [allowRotate, setAllowRotate] = useState(true);

  const usableW = Math.max(0, sheetWidthMm - borderMarginMm * 2);
  const usableH = Math.max(0, sheetHeightMm - borderMarginMm * 2);

  const colsA = partWidthMm > 0 ? Math.floor((usableW + gapMm) / (partWidthMm + gapMm)) : 0;
  const rowsA = partHeightMm > 0 ? Math.floor((usableH + gapMm) / (partHeightMm + gapMm)) : 0;
  const countA = Math.max(0, colsA * rowsA);

  const colsB = partHeightMm > 0 ? Math.floor((usableW + gapMm) / (partHeightMm + gapMm)) : 0;
  const rowsB = partWidthMm > 0 ? Math.floor((usableH + gapMm) / (partWidthMm + gapMm)) : 0;
  const countB = allowRotate ? Math.max(0, colsB * rowsB) : 0;

  const isRotatedBest = countB > countA;
  const bestCount = Math.max(countA, countB);
  const effectiveCols = isRotatedBest ? colsB : colsA;
  const effectiveRows = isRotatedBest ? rowsB : rowsA;
  const effectivePartW = isRotatedBest ? partHeightMm : partWidthMm;
  const effectivePartH = isRotatedBest ? partWidthMm : partHeightMm;

  const singlePartArea = (partWidthMm * partHeightMm) / 1000000;
  const totalPartsArea = singlePartArea * bestCount;
  const totalSheetArea = (sheetWidthMm * sheetHeightMm) / 1000000;
  const efficiencyPercent = totalSheetArea > 0 ? Math.min(100, (totalPartsArea / totalSheetArea) * 100) : 0;

  const singlePartPerimeterMeters = (partWidthMm * 2 + partHeightMm * 2) / 1000;
  const totalPerimeterMeters = singlePartPerimeterMeters * bestCount;

  const maxViewW = 340;
  const maxViewH = 220;
  const scale = Math.min(maxViewW / sheetWidthMm, maxViewH / sheetHeightMm);
  const svgW = Math.round(sheetWidthMm * scale);
  const svgH = Math.round(sheetHeightMm * scale);

  const renderCols = Math.min(effectiveCols, 24);
  const renderRows = Math.min(effectiveRows, 15);

  return (
    <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <LayoutGrid className="w-4 h-4 text-[#179BAE]" />
          <span className="text-xs font-extrabold text-slate-900">
            Simulador de Anidado · Cama Ruijie 1390 / Pliego
          </span>
        </div>
        <label className="flex items-center gap-1.5 text-[11px] text-slate-600 font-medium cursor-pointer">
          <input
            type="checkbox"
            checked={allowRotate}
            onChange={(e) => setAllowRotate(e.target.checked)}
            className="rounded border-slate-300 text-[#179BAE] focus:ring-0"
          />
          <span>Giro 90° auto</span>
        </label>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-3 flex items-center justify-center min-h-[190px] overflow-hidden relative">
        <svg
          width={svgW}
          height={svgH}
          viewBox={`0 0 ${sheetWidthMm} ${sheetHeightMm}`}
          className="border border-dashed border-slate-300 bg-slate-50"
        >
          <rect
            x={0}
            y={0}
            width={sheetWidthMm}
            height={sheetHeightMm}
            fill="#f8fafc"
            stroke="#94a3b8"
            strokeWidth={sheetWidthMm > 1500 ? 12 : 6}
          />
          <rect
            x={borderMarginMm}
            y={borderMarginMm}
            width={usableW}
            height={usableH}
            fill="none"
            stroke="#cbd5e1"
            strokeDasharray="16,8"
            strokeWidth={sheetWidthMm > 1500 ? 6 : 3}
          />
          {Array.from({ length: renderRows }).map((_, r) =>
            Array.from({ length: renderCols }).map((_, c) => {
              const x = borderMarginMm + c * (effectivePartW + gapMm);
              const y = borderMarginMm + r * (effectivePartH + gapMm);
              if (x + effectivePartW > usableW + borderMarginMm || y + effectivePartH > usableH + borderMarginMm) {
                return null;
              }
              return (
                <rect
                  key={`${r}-${c}`}
                  x={x}
                  y={y}
                  width={effectivePartW}
                  height={effectivePartH}
                  fill="#179BAE"
                  fillOpacity="0.22"
                  stroke="#0F828F"
                  strokeWidth={sheetWidthMm > 1500 ? 5 : 2}
                  rx={2}
                />
              );
            })
          )}
        </svg>

        <div className="absolute bottom-2 left-2 text-[10px] font-mono text-slate-500 bg-white/90 px-2 py-0.5 rounded border border-slate-200 tabular-nums">
          Pliego: {sheetWidthMm} × {sheetHeightMm} mm
        </div>
      </div>

      <div className="grid grid-cols-3 gap-2 text-center text-xs">
        <div className="bg-white p-2.5 rounded-xl border border-slate-200">
          <div className="text-[10px] text-slate-500 font-semibold">Piezas / Pliego</div>
          <div className="text-base font-extrabold text-[#179BAE] font-mono tabular-nums">
            {bestCount} <span className="text-xs font-normal text-slate-400">un</span>
          </div>
          <div className="text-[10px] text-slate-400 font-mono tabular-nums">
            {effectiveCols} cols × {effectiveRows} filas
          </div>
        </div>

        <div className="bg-white p-2.5 rounded-xl border border-slate-200">
          <div className="text-[10px] text-slate-500 font-semibold">Aprovechamiento</div>
          <div className="text-base font-extrabold text-emerald-600 font-mono tabular-nums">
            {efficiencyPercent.toFixed(1)}%
          </div>
          <div className="text-[10px] text-slate-400 font-mono tabular-nums">
            Merma: {(100 - efficiencyPercent).toFixed(1)}%
          </div>
        </div>

        <div className="bg-white p-2.5 rounded-xl border border-slate-200">
          <div className="text-[10px] text-slate-500 font-semibold">Perímetro Total</div>
          <div className="text-base font-extrabold text-slate-900 font-mono tabular-nums">
            {totalPerimeterMeters.toFixed(1)} <span className="text-xs font-normal text-slate-400">m</span>
          </div>
          <div className="text-[10px] text-slate-400 font-mono tabular-nums">
            {singlePartPerimeterMeters.toFixed(2)} m / pieza
          </div>
        </div>
      </div>

      {onApplyResults && (
        <button
          type="button"
          onClick={() => onApplyResults(bestCount, totalPerimeterMeters)}
          className="w-full py-2 px-3 bg-[#E6F7F9] hover:bg-cyan-100 text-[#0F828F] text-xs font-bold rounded-xl border border-cyan-200 flex items-center justify-center gap-1.5 transition-colors"
        >
          <Check className="w-3.5 h-3.5" />
          <span>Aplicar cantidad ({bestCount} un) y corte ({totalPerimeterMeters.toFixed(1)} m)</span>
        </button>
      )}
    </div>
  );
};
