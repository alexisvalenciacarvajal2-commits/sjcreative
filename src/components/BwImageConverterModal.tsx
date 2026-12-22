import React, { useEffect, useRef, useState } from 'react';
import {
  Contrast,
  Download,
  FileCode2,
  FlipHorizontal,
  FlipVertical,
  Layers,
  RefreshCw,
  Sparkles,
  Spline,
  Upload,
  X,
} from 'lucide-react';
import { CadShape, LASER_PALETTE, LayerColorHex } from '../lib/cad/types';
import {
  BwProcessingMode,
  VectorOutputTarget,
  VectorizeHDResult,
  createSampleBwDataUrl,
  vectorizeImageHD,
} from '../lib/cad/vectorizer';

interface BwImageConverterModalProps {
  isOpen: boolean;
  initialImageUrl?: string | null;
  initialFileName?: string;
  onClose: () => void;
  onInsertVectors: (shapes: CadShape[], summaryLabel: string) => void;
}

export const BwImageConverterModal: React.FC<BwImageConverterModalProps> = ({
  isOpen,
  initialImageUrl,
  initialFileName,
  onClose,
  onInsertVectors,
}) => {
  const [sourceUrl, setSourceUrl] = useState<string>(() =>
    initialImageUrl || createSampleBwDataUrl('placa')
  );
  const [sourceName, setSourceName] = useState<string>(initialFileName || 'placa_sj_bw.png');

  // Parámetros del Motor HD
  const [mode, setMode] = useState<BwProcessingMode>('adaptive');
  const [outputTarget, setOutputTarget] = useState<VectorOutputTarget>('fill_shapes');
  const [maxResolution, setMaxResolution] = useState<number>(1800);
  const [windowSize, setWindowSize] = useState<number>(21);
  const [contrastC, setContrastC] = useState<number>(6);
  const [globalThreshold, setGlobalThreshold] = useState<number>(135);
  const [minContourPoints, setMinContourPoints] = useState<number>(14);
  const [simplifyEpsilon, setSimplifyEpsilon] = useState<number>(0.25);
  const [curveSmoothing, setCurveSmoothing] = useState<boolean>(true);
  const [invertBW, setInvertBW] = useState<boolean>(false);
  const [flipH, setFlipH] = useState<boolean>(false);
  const [flipV, setFlipV] = useState<boolean>(false);
  const [targetWidthMm, setTargetWidthMm] = useState<number>(200);
  const [cutLayerColor, setCutLayerColor] = useState<LayerColorHex>('#000000');
  const [fillLayerColor, setFillLayerColor] = useState<LayerColorHex>('#0000FF');

  const [previewTab, setPreviewTab] = useState<'svg' | 'mask'>('svg');
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [result, setResult] = useState<VectorizeHDResult | null>(null);
  const maskCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const lastImageUrlRef = useRef<string>('');

  useEffect(() => {
    if (initialImageUrl) {
      setSourceUrl(initialImageUrl);
      if (initialFileName) setSourceName(initialFileName);
    }
  }, [initialImageUrl, initialFileName]);

  useEffect(() => {
    if (!isOpen || !sourceUrl) return;
    let cancelled = false;
    setIsProcessing(true);

    const isNewSource = lastImageUrlRef.current !== sourceUrl;
    lastImageUrlRef.current = sourceUrl;
    const minDisplayMs = isNewSource ? 2100 : 250;
    const startedAt = performance.now();

    const timer = window.setTimeout(() => {
      vectorizeImageHD(sourceUrl, {
        maxResolution,
        mode,
        windowSize,
        contrastC,
        globalThreshold,
        invert: invertBW,
        flipH,
        flipV,
        minContourPoints,
        simplifyEpsilon,
        curveSmoothing,
        targetWidthMm,
        originXMm: 45,
        originYMm: 45,
        outputTarget,
        cutLayerColor,
        fillLayerColor,
        label: sourceName.replace(/\.[^/.]+$/, ''),
      })
        .then((res) => {
          if (cancelled) return;
          const elapsed = performance.now() - startedAt;
          const remaining = Math.max(0, minDisplayMs - elapsed);
          window.setTimeout(() => {
            if (cancelled) return;
            setResult(res);
            setIsProcessing(false);
          }, remaining);
        })
        .catch((err) => {
          if (cancelled) return;
          console.error('Error vectorizando imagen HD:', err);
          setIsProcessing(false);
        });
    }, 120);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [
    isOpen,
    sourceUrl,
    sourceName,
    maxResolution,
    mode,
    windowSize,
    contrastC,
    globalThreshold,
    invertBW,
    flipH,
    flipV,
    minContourPoints,
    simplifyEpsilon,
    curveSmoothing,
    targetWidthMm,
    outputTarget,
    cutLayerColor,
    fillLayerColor,
  ]);

  useEffect(() => {
    if (!result || previewTab !== 'mask') return;
    const canvas = maskCanvasRef.current;
    if (!canvas) return;
    canvas.width = result.binaryWidth;
    canvas.height = result.binaryHeight;
    const ctx = canvas.getContext('2d');
    if (ctx) ctx.putImageData(result.previewImageData, 0, 0);
  }, [result, previewTab]);

  if (!isOpen) return null;

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setSourceName(file.name);
    const objectUrl = URL.createObjectURL(file);
    setSourceUrl(objectUrl);
    e.target.value = '';
  };

  const handleDownloadBwPng = () => {
    if (!result) return;
    const tmp = document.createElement('canvas');
    tmp.width = result.binaryWidth;
    tmp.height = result.binaryHeight;
    const ctx = tmp.getContext('2d');
    if (!ctx) return;
    ctx.putImageData(result.previewImageData, 0, 0);
    const link = document.createElement('a');
    link.download = `BN_HD_${sourceName.replace(/\.[^/.]+$/, '')}.png`;
    link.href = tmp.toDataURL('image/png');
    link.click();
  };

  const handleDownloadSvg = () => {
    if (!result?.svgString) return;
    const blob = new Blob([result.svgString], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.download = `Vector_HD_${sourceName.replace(/\.[^/.]+$/, '')}.svg`;
    link.href = url;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleInsert = () => {
    if (!result || result.cadShapes.length === 0) return;
    onInsertVectors(
      result.cadShapes,
      `${sourceName.replace(/\.[^/.]+$/, '')} (HD ${result.contoursCount} trazos)`
    );
    onClose();
  };

  const baseName = sourceName.replace(/\.[^/.]+$/, '');

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-2 sm:p-4 bg-slate-950/60 backdrop-blur-xs">
      <div className="bg-white rounded-2xl max-w-6xl w-full border border-slate-200 shadow-2xl overflow-hidden flex flex-col max-h-[85dvh]">
        {/* Header */}
        <div className="shrink-0 px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-4 bg-slate-50/70">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-[#E6F7F9] text-[#0F828F] flex items-center justify-center shrink-0">
              <Contrast className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-extrabold text-slate-900 truncate">
                Motor de Vectorización HD → Mesa Láser 800×800 mm
              </h2>
              <p className="text-[11px] text-slate-500 truncate">
                Imagen Integral O(1) · Contornos paso 1 · Despeckle · RDP sub-píxel · Curvas Bézier Cuadráticas
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-800 hover:bg-slate-200/60"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 grid grid-cols-1 lg:grid-cols-12 gap-5 overflow-y-auto text-xs">
          {/* Left Fine-Tuning Controls */}
          <div className="lg:col-span-5 space-y-3.5">
            <div className="space-y-2">
              <label className="w-full py-3 px-4 border-2 border-dashed border-slate-300 hover:border-[#179BAE] rounded-xl bg-slate-50 hover:bg-[#E6F7F9]/30 transition-colors cursor-pointer flex items-center justify-center gap-2.5">
                <Upload className="w-4 h-4 text-[#179BAE] shrink-0" />
                <div className="text-left min-w-0">
                  <div className="font-bold text-slate-900">Cargar imagen o foto (PNG, JPG, WebP)</div>
                  <div className="text-[11px] text-slate-500 truncate">{sourceName}</div>
                </div>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleFileUpload}
                  className="hidden"
                />
              </label>

              <div className="grid grid-cols-3 gap-1.5">
                {([
                  ['placa', 'Placa SJ'],
                  ['mandala', 'Mandala'],
                  ['silueta', 'Escudo EA'],
                ] as const).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => {
                      setSourceUrl(createSampleBwDataUrl(key));
                      setSourceName(`muestra_${key}.png`);
                    }}
                    className="py-1.5 px-2 bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold rounded-lg text-[11px]"
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {/* 1. Binarización HD */}
            <div className="space-y-2.5 pt-2 border-t border-slate-100">
              <div className="font-bold text-slate-700 flex items-center justify-between">
                <span className="flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-[#179BAE]" />
                  <span>1. Binarización & Rescate de Trazos</span>
                </span>
                <select
                  value={maxResolution}
                  onChange={(e) => setMaxResolution(parseInt(e.target.value, 10))}
                  className="bg-slate-100 border border-slate-200 rounded-md px-1.5 py-0.5 text-[10px] font-mono font-bold text-slate-700"
                  title="Resolución interna de análisis HD (mínimo 1600px)"
                >
                  <option value={1600}>1600 px (HD Estándar)</option>
                  <option value={1800}>1800 px (Máxima Nitidez)</option>
                  <option value={2000}>2000 px (Ultra HD)</option>
                </select>
              </div>

              <div className="grid grid-cols-3 gap-1">
                <button
                  type="button"
                  onClick={() => {
                    setMode('adaptive');
                    setMaxResolution(1800);
                    setWindowSize(21);
                    setContrastC(6);
                    setSimplifyEpsilon(0.25);
                    setCurveSmoothing(true);
                    setOutputTarget('fill_shapes');
                  }}
                  className="py-1 px-1.5 rounded-md bg-cyan-50 hover:bg-cyan-100 text-[#0F828F] border border-cyan-200 font-bold text-[10px]"
                >
                  Retrato / WhatsApp
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode('adaptive');
                    setMaxResolution(1800);
                    setWindowSize(21);
                    setContrastC(4);
                    setSimplifyEpsilon(0.25);
                    setCurveSmoothing(true);
                    setOutputTarget('fill_shapes');
                  }}
                  className="py-1 px-1.5 rounded-md bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200 font-bold text-[10px]"
                >
                  Líneas Tenues (C=4)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode('global');
                    setGlobalThreshold(135);
                    setSimplifyEpsilon(0.25);
                    setCurveSmoothing(true);
                  }}
                  className="py-1 px-1.5 rounded-md bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200 font-bold text-[10px]"
                >
                  Silueta / Logo Sólido
                </button>
              </div>

              <div className="grid grid-cols-3 gap-1 bg-slate-100 p-1 rounded-lg">
                {([
                  ['adaptive', 'Adaptativo (Retratos)'],
                  ['global', 'Global (Siluetas)'],
                  ['dither', 'Semitono'],
                ] as const).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => {
                      setMode(id);
                      if (id === 'dither') setOutputTarget('dither_scan');
                      else if (outputTarget === 'dither_scan') setOutputTarget('fill_shapes');
                    }}
                    className={`py-1.5 px-1 rounded-md font-bold text-[11px] transition-colors ${
                      mode === id ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-500'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {mode === 'adaptive' ? (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <div className="flex justify-between font-semibold text-slate-700 mb-1">
                      <span>Ventana Local</span>
                      <span className="font-mono text-[#0F828F] tabular-nums">{windowSize} px</span>
                    </div>
                    <input
                      type="range"
                      min="11"
                      max="51"
                      step="2"
                      value={windowSize}
                      onChange={(e) => setWindowSize(parseInt(e.target.value, 10))}
                      className="w-full accent-[#179BAE]"
                    />
                  </div>
                  <div>
                    <div className="flex justify-between font-semibold text-slate-700 mb-1">
                      <span>Sensibilidad (C)</span>
                      <span className="font-mono text-[#0F828F] tabular-nums">{contrastC}</span>
                    </div>
                    <input
                      type="range"
                      min="2"
                      max="20"
                      step="1"
                      value={contrastC}
                      onChange={(e) => setContrastC(parseInt(e.target.value, 10))}
                      className="w-full accent-[#179BAE]"
                    />
                  </div>
                </div>
              ) : (
                <div>
                  <div className="flex justify-between font-semibold text-slate-700 mb-1">
                    <span>Umbral Global B/N</span>
                    <span className="font-mono text-[#0F828F] tabular-nums">{globalThreshold}</span>
                  </div>
                  <input
                    type="range"
                    min="20"
                    max="235"
                    value={globalThreshold}
                    onChange={(e) => setGlobalThreshold(parseInt(e.target.value, 10))}
                    className="w-full accent-[#179BAE]"
                  />
                </div>
              )}

              {/* 2. Geometría Bézier y Despeckle */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <div className="flex justify-between font-semibold text-slate-700 mb-1">
                    <span>Tolerancia RDP</span>
                    <span className="font-mono text-[#0F828F] tabular-nums">
                      {simplifyEpsilon.toFixed(2)} px
                    </span>
                  </div>
                  <input
                    type="range"
                    min="0.15"
                    max="1.5"
                    step="0.05"
                    value={simplifyEpsilon}
                    onChange={(e) => setSimplifyEpsilon(parseFloat(e.target.value))}
                    className="w-full accent-[#179BAE]"
                  />
                </div>
                <div>
                  <div className="flex justify-between font-semibold text-slate-700 mb-1">
                    <span>Despeckle (Min pts)</span>
                    <span className="font-mono text-[#0F828F] tabular-nums">{minContourPoints}</span>
                  </div>
                  <input
                    type="range"
                    min="4"
                    max="50"
                    step="2"
                    value={minContourPoints}
                    onChange={(e) => setMinContourPoints(parseInt(e.target.value, 10))}
                    className="w-full accent-[#179BAE]"
                  />
                </div>
              </div>

              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => setCurveSmoothing((v) => !v)}
                  className={`flex-1 py-1.5 px-2.5 rounded-lg font-bold border flex items-center justify-center gap-1 ${
                    curveSmoothing
                      ? 'bg-[#E6F7F9] text-[#0F828F] border-[#179BAE]'
                      : 'bg-slate-50 text-slate-700 border-slate-200'
                  }`}
                  title="Suavizado Midpoint Spline con curvas Bézier cuadráticas"
                >
                  <Spline className="w-3.5 h-3.5" />
                  <span>{curveSmoothing ? 'Curvas Bézier (Q)' : 'Polígonos (L)'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setInvertBW((v) => !v)}
                  className={`py-1.5 px-2.5 rounded-lg font-bold border flex items-center justify-center gap-1 ${
                    invertBW
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-slate-50 text-slate-700 border-slate-200'
                  }`}
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Invertir</span>
                </button>
                <button
                  type="button"
                  onClick={() => setFlipH((v) => !v)}
                  className={`py-1.5 px-2 rounded-lg font-bold border flex items-center gap-1 ${
                    flipH
                      ? 'bg-[#179BAE] text-white border-[#179BAE]'
                      : 'bg-slate-50 text-slate-700 border-slate-200'
                  }`}
                >
                  <FlipHorizontal className="w-3.5 h-3.5" />
                  <span>H</span>
                </button>
                <button
                  type="button"
                  onClick={() => setFlipV((v) => !v)}
                  className={`py-1.5 px-2 rounded-lg font-bold border flex items-center gap-1 ${
                    flipV
                      ? 'bg-[#179BAE] text-white border-[#179BAE]'
                      : 'bg-slate-50 text-slate-700 border-slate-200'
                  }`}
                >
                  <FlipVertical className="w-3.5 h-3.5" />
                  <span>V</span>
                </button>
              </div>
            </div>

            {/* 3. Salida a Mesa */}
            <div className="space-y-2 pt-2 border-t border-slate-100">
              <div className="font-bold text-slate-700 flex items-center gap-1.5">
                <Layers className="w-3.5 h-3.5 text-[#179BAE]" />
                <span>2. Salida a Mesa de Trabajo (Líneas y Relleno)</span>
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                {([
                  ['fill_shapes', 'Relleno Grabado (Even-Odd)'],
                  ['hybrid', 'Híbrido (Corte + Relleno)'],
                  ['contour_lines', 'Solo Líneas (Corte)'],
                  ['dither_scan', 'Semitono Foto (Barrido)'],
                ] as const).map(([val, label]) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => {
                      setOutputTarget(val);
                      if (val === 'dither_scan') setMode('dither');
                      else if (mode === 'dither') setMode('adaptive');
                    }}
                    className={`py-2 px-2.5 rounded-lg border text-left font-bold text-[11px] transition-colors ${
                      outputTarget === val
                        ? 'bg-[#E6F7F9] border-[#179BAE] text-[#0F828F]'
                        : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Ancho en Mesa (mm)</label>
                  <input
                    type="number"
                    min="15"
                    max="750"
                    value={targetWidthMm}
                    onChange={(e) => setTargetWidthMm(Math.max(15, parseInt(e.target.value, 10) || 150))}
                    className="w-full bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 font-mono font-bold"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Capa Líneas</label>
                  <select
                    value={cutLayerColor}
                    onChange={(e) => setCutLayerColor(e.target.value as LayerColorHex)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-lg px-2 py-1.5 font-semibold"
                  >
                    {LASER_PALETTE.map((p) => (
                      <option key={p.hex} value={p.hex}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Capa Relleno</label>
                  <select
                    value={fillLayerColor}
                    onChange={(e) => setFillLayerColor(e.target.value as LayerColorHex)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-lg px-2 py-1.5 font-semibold"
                  >
                    {LASER_PALETTE.map((p) => (
                      <option key={p.hex} value={p.hex}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>
          </div>

          {/* Right Preview */}
          <div className="lg:col-span-7 flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600">
              <div className="inline-flex bg-slate-100 p-0.5 rounded-lg">
                <button
                  type="button"
                  onClick={() => setPreviewTab('svg')}
                  className={`px-2.5 py-1 rounded-md font-bold transition-colors ${
                    previewTab === 'svg' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-500'
                  }`}
                >
                  Vector SVG HD (Bézier)
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewTab('mask')}
                  className={`px-2.5 py-1 rounded-md font-bold transition-colors ${
                    previewTab === 'mask' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-500'
                  }`}
                >
                  Máscara B&N ({result?.binaryWidth ?? 0}×{result?.binaryHeight ?? 0} px)
                </button>
              </div>

              <div className="font-mono tabular-nums">
                {result ? (
                  <>
                    {result.widthMm} × {result.heightMm} mm · {result.blackRatioPct}% B/N ·{' '}
                    <strong className="text-[#0F828F]">{result.contoursCount} contornos cerrados</strong>
                  </>
                ) : (
                  'Calculando...'
                )}
              </div>
            </div>

            <div className="flex-1 min-h-[340px] bg-slate-100 border border-slate-200 rounded-xl p-4 flex items-center justify-center overflow-hidden relative">
              {isProcessing && (
                <div className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-3 bg-slate-950/75 backdrop-blur-xs text-white">
                  <div className="h-10 w-10 animate-spin rounded-full border-4 border-cyan-300/30 border-t-cyan-400" />
                  <div className="text-center">
                    <div className="text-sm font-extrabold tracking-tight">
                      Procesando en Alta Definición...
                    </div>
                    <div className="mt-1 text-[11px] text-cyan-200 font-mono">
                      {maxResolution}px · step=1 · Imagen Integral (W={windowSize}, C={contrastC}) · Bézier Q + evenodd
                    </div>
                  </div>
                </div>
              )}

              {previewTab === 'svg' ? (
                result && result.svgPathData ? (
                  <svg
                    viewBox={`0 0 ${result.widthMm} ${result.heightMm}`}
                    className="max-w-full max-h-[410px] bg-white border border-slate-300 shadow-xs p-2"
                  >
                    <path
                      d={result.svgPathData}
                      fill={outputTarget === 'contour_lines' || outputTarget === 'dither_scan' ? 'none' : '#0F172A'}
                      fillRule="evenodd"
                      stroke={outputTarget === 'contour_lines' ? cutLayerColor : '#0F172A'}
                      strokeWidth={
                        outputTarget === 'contour_lines'
                          ? Math.max(0.25, result.widthMm * 0.002)
                          : outputTarget === 'dither_scan'
                          ? Math.max(0.2, result.widthMm * 0.0025)
                          : Math.max(0.1, result.widthMm * 0.0006)
                      }
                    />
                  </svg>
                ) : (
                  <div className="text-slate-400 font-semibold">Sin contornos detectados — ajusta sensibilidad o umbral</div>
                )
              ) : (
                <canvas
                  ref={maskCanvasRef}
                  className="max-w-full max-h-[410px] object-contain bg-white border border-slate-300 shadow-xs"
                />
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={!result?.svgPathData}
                  onClick={handleDownloadSvg}
                  className="px-3 py-2 bg-white border border-slate-200 hover:border-slate-400 disabled:opacity-40 text-slate-800 font-bold rounded-xl flex items-center gap-1.5"
                >
                  <FileCode2 className="w-3.5 h-3.5 text-[#179BAE]" />
                  <span>Descargar SVG ({baseName})</span>
                </button>
                <button
                  type="button"
                  disabled={!result}
                  onClick={handleDownloadBwPng}
                  className="px-3 py-2 bg-white border border-slate-200 hover:border-slate-400 disabled:opacity-40 text-slate-700 font-bold rounded-xl flex items-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>PNG B&N</span>
                </button>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 text-slate-600 font-semibold hover:text-slate-900"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  disabled={!result || result.cadShapes.length === 0 || isProcessing}
                  onClick={handleInsert}
                  className="px-5 py-2.5 bg-[#179BAE] hover:bg-[#138495] disabled:opacity-50 text-white font-extrabold rounded-xl flex items-center gap-2 shadow-sm"
                >
                  <Sparkles className="w-4 h-4" />
                  <span>Insertar Vectores HD en Mesa</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
