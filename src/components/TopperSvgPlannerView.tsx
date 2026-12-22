import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  Copy,
  Download,
  Eye,
  FileCode2,
  Image as ImageIcon,
  Layers,
  Loader2,
  Maximize2,
  Minimize2,
  Minus,
  PackageCheck,
  Paperclip,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Type,
  Upload,
  X,
} from 'lucide-react';
import { useWorkshop } from '../context/WorkshopContext';
import { loadDownscaledImageForVector } from '../lib/imageCompressor';
import { buildSafeLaserSvgFilename } from '../lib/svgFilename';
import {
  buildCleanLaserSvg,
  buildImageTopper,
  buildReligiousTopper,
  buildTextTopper,
  buildUploadedSvgTopper,
  BuiltTopperPiece,
  createDemoDesigns,
  createQuickStarterDesigns,
  exportLayoutToPng300Dpi,
  FONT_CATALOG,
  formatInstructionSummary,
  ImageDetailMode,
  loadTopperFont,
  NestingLayoutResult,
  NestingMode,
  nextTopperUid,
  packPiecesOptimallyAsync,
  parseBatchTextPrompt,
  parseInstruction,
  StrokeOutputMode,
  TopperDesign,
  TopperFontKey,
  TraceMode,
  yieldToMainThread,
} from '../lib/cad/topperSvgEngine';

const PX_PER_MM_PREVIEW = 2.6;

function buildPieceCacheKey(
  d: TopperDesign,
  fontKey: TopperFontKey,
  stickLenMm: number
): string {
  return [
    d.uid,
    d.type,
    d.label,
    d.lines?.join('|') || '',
    d.lineScale?.join(',') || '',
    d.shape || '',
    d.dimType,
    d.targetMm,
    d.hasStick ? `stick:${stickLenMm}` : 'nostick',
    d.type === 'text' ? fontKey : '',
    d.traceMode || '',
    d.detailMode || 'engrave',
    d.detailSensitivity ?? 3,
    d.minDetailAreaMm2 ?? 1.5,
    d.threshold ?? 'auto',
    d.smoothness ?? 2,
    d.invert ? '1' : '0',
    d.solidSilhouette ? '1' : '0',
    d.bridgeIslands === false ? '0' : '1',
  ].join('::');
}

export interface AttachedSvgTransfer {
  filename: string;
  svgContent: string;
  widthMm: number;
  heightMm: number;
  piecesCount: number;
  hasInnerDetails: boolean;
}

interface TopperSvgPlannerViewProps {
  onAttachToQuoter?: (payload: AttachedSvgTransfer) => void;
}

export const TopperSvgPlannerView: React.FC<TopperSvgPlannerViewProps> = ({
  onAttachToQuoter,
}) => {
  const { workstationProfile, offcuts, workOrders, assignOffcutToProduction, attachSvgToOrder } =
    useWorkshop();
  const isMostrador = workstationProfile === 'mostrador';
  const canConsumeOffcut =
    workstationProfile === 'operador_laser' || workstationProfile === 'admin_tecnico';
  const [designs, setDesigns] = useState<TopperDesign[]>(() => createQuickStarterDesigns());
  const [inputMode, setInputMode] = useState<'upload' | 'text'>('upload');
  const [uploadInstruction, setUploadInstruction] = useState('10cm alto con palo');
  const [textBatchInput, setTextBatchInput] = useState('');

  const [fontKey, setFontKey] = useState<TopperFontKey>('pacifico');
  const [nestingMode, setNestingMode] = useState<NestingMode>('optimal');
  const [strokeMode, setStrokeMode] = useState<StrokeOutputMode>('cut_black');
  const [isAttachModalOpen, setIsAttachModalOpen] = useState<boolean>(false);
  const [attachingOrderId, setAttachingOrderId] = useState<string | null>(null);
  const [reservedOffcutId, setReservedOffcutId] = useState<string | null>(null);
  const [consumedOffcutId, setConsumedOffcutId] = useState<string | null>(null);
  const [gapMm, setGapMm] = useState<number>(3);
  const [stickLenMm, setStickLenMm] = useState<number>(60);
  const [inspectMode, setInspectMode] = useState<boolean>(false);

  const [expandedUid, setExpandedUid] = useState<string | null>(null);
  const [isDragOver, setIsDragOver] = useState<boolean>(false);

  const [builtPieces, setBuiltPieces] = useState<BuiltTopperPiece[]>([]);
  const [layoutResult, setLayoutResult] = useState<NestingLayoutResult>({
    placed: [],
    sheetWidthMm: 100,
    sheetHeightMm: 100,
    savedPct: 0,
  });
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [loadingLabel, setLoadingLabel] = useState<string>('Generando vectores de corte láser...');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [copiedSvg, setCopiedSvg] = useState<boolean>(false);
  const [zoom, setZoom] = useState<number>(1);
  const [mobilePane, setMobilePane] = useState<'controls' | 'preview'>('controls');
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const rebuildVersionRef = useRef<number>(0);
  const packVersionRef = useRef<number>(0);
  const pieceCacheRef = useRef<Map<string, BuiltTopperPiece>>(new Map());
  const pieceKeyByUidRef = useRef<Map<string, string>>(new Map());
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToastMsg(null), 2800);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  const fitZoomToViewport = useCallback((layout: NestingLayoutResult) => {
    if (!layout.placed.length || !viewportRef.current) return;
    const isNarrow = viewportRef.current.clientWidth < 520;
    const pad = isNarrow ? 24 : 64;
    const availW = Math.max(200, viewportRef.current.clientWidth - pad);
    const availH = Math.max(220, viewportRef.current.clientHeight - pad);
    const baseW = layout.sheetWidthMm * PX_PER_MM_PREVIEW;
    const baseH = layout.sheetHeightMm * PX_PER_MM_PREVIEW;
    const z = Math.min(1.35, Math.max(0.2, Math.min(availW / baseW, availH / baseH)));
    setZoom(Math.round(z * 20) / 20);
  }, []);

  // Re-fit SVG canvas automatically whenever mobile user switches to Preview pane or toggles fullscreen
  useEffect(() => {
    if ((mobilePane === 'preview' || isFullscreen) && layoutResult.placed.length > 0) {
      const id = window.requestAnimationFrame(() => fitZoomToViewport(layoutResult));
      return () => window.cancelAnimationFrame(id);
    }
  }, [mobilePane, isFullscreen, layoutResult, fitZoomToViewport]);

  // Build vector geometry asynchronously with per-piece cache & main-thread yielding (never freezes mobile)
  useEffect(() => {
    const version = ++rebuildVersionRef.current;

    if (!designs.length) {
      setBuiltPieces([]);
      setLayoutResult({ placed: [], sheetWidthMm: 100, sheetHeightMm: 100, savedPct: 0 });
      setErrorMessage(null);
      setIsLoading(false);
      return;
    }

    let cancelled = false;
    setIsLoading(true);
    setLoadingLabel('Preparando vectores...');
    setErrorMessage(null);

    const debounceMs = designs.length > 3 ? 160 : 60;
    const timer = window.setTimeout(async () => {
      try {
        const needsFont = designs.some((d) => {
          if (d.type !== 'text') return false;
          const k = buildPieceCacheKey(d, fontKey, stickLenMm);
          return !pieceCacheRef.current.has(k);
        });
        if (needsFont) {
          setLoadingLabel(`Cargando tipografía ${FONT_CATALOG[fontKey].name}...`);
        }
        const font = needsFont ? await loadTopperFont(fontKey) : null;
        if (cancelled || version !== rebuildVersionRef.current) return;

        const fontConfig = FONT_CATALOG[fontKey];
        const pieces: BuiltTopperPiece[] = [];
        const warnings: string[] = [];
        const detectedThresholds: Record<string, number> = {};
        const nextKeyByUid = new Map<string, string>();

        for (let i = 0; i < designs.length; i++) {
          if (cancelled || version !== rebuildVersionRef.current) return;
          const design = designs[i];
          const cacheKey = buildPieceCacheKey(design, fontKey, stickLenMm);
          nextKeyByUid.set(design.uid, cacheKey);

          const cached = pieceCacheRef.current.get(cacheKey);
          if (cached) {
            pieces.push({ ...cached, qty: Math.max(1, design.qty || 1) });
            continue;
          }

          setLoadingLabel(`Vectorizando ${i + 1}/${designs.length}: ${design.label}...`);
          await yieldToMainThread();
          if (cancelled || version !== rebuildVersionRef.current) return;

          try {
            let built: BuiltTopperPiece | null = null;
            if (design.type === 'text' && font) {
              built = buildTextTopper(design, font, fontConfig, stickLenMm);
            } else if (design.type === 'shape') {
              built = buildReligiousTopper(design, stickLenMm);
            } else if (design.type === 'image') {
              const res = buildImageTopper(design, stickLenMm);
              built = res.piece;
              if (res.detectedAutoThreshold !== undefined && design.autoThreshold === undefined) {
                detectedThresholds[design.uid] = res.detectedAutoThreshold;
              }
            } else if (design.type === 'svg') {
              built = buildUploadedSvgTopper(design, stickLenMm);
            }

            if (built) {
              if (pieceCacheRef.current.size > 60) {
                pieceCacheRef.current.clear();
              }
              pieceCacheRef.current.set(cacheKey, built);
              pieces.push(built);
            }
          } catch (itemErr) {
            warnings.push(itemErr instanceof Error ? itemErr.message : 'Error en diseño');
          }
        }

        if (cancelled || version !== rebuildVersionRef.current) return;

        pieceKeyByUidRef.current = nextKeyByUid;

        if (Object.keys(detectedThresholds).length > 0) {
          setDesigns((prev) =>
            prev.map((d) =>
              detectedThresholds[d.uid] !== undefined
                ? { ...d, autoThreshold: detectedThresholds[d.uid] }
                : d
            )
          );
        }

        setBuiltPieces(pieces);
        if (warnings.length) showToast(warnings[0]);
      } catch (err) {
        if (!cancelled && version === rebuildVersionRef.current) {
          setErrorMessage(err instanceof Error ? err.message : 'Error generando vectores.');
          setIsLoading(false);
        }
      }
    }, debounceMs);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [designs, fontKey, stickLenMm, showToast]);

  // Pack pieces asynchronously with main-thread yields whenever builtPieces, nestingMode, or gapMm change
  useEffect(() => {
    const packVer = ++packVersionRef.current;

    if (!builtPieces.length) {
      setLayoutResult({ placed: [], sheetWidthMm: 100, sheetHeightMm: 100, savedPct: 0 });
      setIsLoading(false);
      return;
    }

    let cancelled = false;
    setIsLoading(true);
    setLoadingLabel('Optimizando acomodo en la lámina...');

    const timer = window.setTimeout(async () => {
      try {
        const packed = await packPiecesOptimallyAsync(builtPieces, nestingMode, gapMm, {
          isCancelled: () => cancelled || packVer !== packVersionRef.current,
          onProgress: (label) => {
            if (!cancelled && packVer === packVersionRef.current) {
              setLoadingLabel(label);
            }
          },
          pieceKeyByUid: pieceKeyByUidRef.current,
        });
        if (!packed || cancelled || packVer !== packVersionRef.current) return;
        setLayoutResult(packed);
        fitZoomToViewport(packed);
      } catch (err) {
        if (!cancelled && packVer === packVersionRef.current) {
          setErrorMessage(err instanceof Error ? err.message : 'Error optimizando el plano.');
        }
      } finally {
        if (!cancelled && packVer === packVersionRef.current) {
          setIsLoading(false);
        }
      }
    }, 90);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [builtPieces, nestingMode, gapMm, fitZoomToViewport]);

  const hasExportableLayout = layoutResult.placed.length > 0;

  const totalPiecesCount = useMemo(
    () => designs.reduce((acc, d) => acc + Math.max(1, d.qty || 1), 0),
    [designs]
  );

  const solidPiecesCount = useMemo(
    () => builtPieces.filter((p) => p.isSingleSolid).length,
    [builtPieces]
  );

  const handleUploadedFiles = useCallback(
    async (fileList: FileList | File[]) => {
      const files = Array.from(fileList || []).filter(
        (f) => f.type.startsWith('image/') || f.name.toLowerCase().endsWith('.svg')
      );
      if (!files.length) {
        showToast('Selecciona archivos de imagen (JPG, PNG, WebP) o .SVG');
        return;
      }

      const globalInstr = uploadInstruction.trim();
      const added: TopperDesign[] = [];

      for (const file of files) {
        const cleanName =
          file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim() || 'Diseño subido';
        const uid = nextTopperUid();
        const safeId =
          cleanName
            .toLowerCase()
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .replace(/[^a-z0-9]+/g, '_')
            .replace(/^_|_$/g, '') || `img_${uid}`;

        if (file.name.toLowerCase().endsWith('.svg') || file.type === 'image/svg+xml') {
          const svgRaw = await file.text();
          const parsed = parseInstruction(globalInstr, {
            targetMm: 100,
            dimType: 'height',
            hasStick: true,
            qty: 1,
          });
          added.push({
            uid,
            id: `${safeId}_${uid}`,
            label: cleanName,
            type: 'svg',
            svgRaw,
            dimType: parsed.dimType,
            targetMm: parsed.targetMm,
            hasStick: parsed.hasStick,
            qty: parsed.qty,
            solidSilhouette: parsed.solidSilhouette,
            bridgeIslands: true,
            instruction: formatInstructionSummary(parsed),
          });
        } else {
          // Strict 800px max anti-OOM downscale before vectorization
          const { imageEl: imgEl, thumbUrl } = await loadDownscaledImageForVector(file, 800, 0.65);

          const parsed = parseInstruction(globalInstr, {
            targetMm: 100,
            dimType: 'height',
            hasStick: true,
            qty: 1,
          });

          added.push({
            uid,
            id: `${safeId}_${uid}`,
            label: cleanName,
            type: 'image',
            imageEl: imgEl,
            thumbUrl,
            dimType: parsed.dimType,
            targetMm: parsed.targetMm,
            hasStick: parsed.hasStick,
            qty: parsed.qty,
            traceMode: parsed.traceMode,
            detailMode: parsed.solidSilhouette ? 'silhouette' : 'engrave',
            detailSensitivity: 3,
            minDetailAreaMm2: 1.5,
            threshold: null,
            smoothness: 2,
            invert: parsed.invert,
            solidSilhouette: parsed.solidSilhouette,
            bridgeIslands: true,
            instruction: formatInstructionSummary(parsed),
          });
        }
      }

      if (added.length) {
        setDesigns((prev) => [...prev, ...added]);
        if (added[0].type === 'image') {
          setExpandedUid(added[0].uid);
        }
        showToast(
          added.length === 1
            ? `"${added[0].label}" vectorizado con bordes y detalles internos`
            : `${added.length} diseños agregados al plano`
        );
      }
    },
    [uploadInstruction, showToast]
  );

  // Global Ctrl+V clipboard image paste while panel is mounted
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      const imageFiles: File[] = [];
      for (let i = 0; i < items.length; i++) {
        if (items[i].type.startsWith('image/')) {
          const file = items[i].getAsFile();
          if (file) imageFiles.push(file);
        }
      }
      if (imageFiles.length) {
        e.preventDefault();
        handleUploadedFiles(imageFiles);
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [handleUploadedFiles]);

  const handleAddTextBatch = (replaceAll: boolean) => {
    if (!textBatchInput.trim()) {
      showToast('Escribe al menos un nombre o figura para agregar');
      return;
    }
    const parsed = parseBatchTextPrompt(textBatchInput);
    if (!parsed.length) return;
    setDesigns((prev) => (replaceAll ? parsed : [...prev, ...parsed]));
    setTextBatchInput('');
    showToast(
      replaceAll
        ? `Plano reemplazado con ${parsed.length} diseño(s)`
        : `${parsed.length} diseño(s) agregado(s) al plano`
    );
  };

  const handleUpdateInstruction = (uid: string, rawText: string) => {
    setDesigns((prev) =>
      prev.map((d) => {
        if (d.uid !== uid) return d;
        const parsed = parseInstruction(rawText, {
          targetMm: d.targetMm,
          dimType: d.dimType,
          hasStick: d.hasStick,
          qty: d.qty,
          invert: d.invert,
          solidSilhouette: d.solidSilhouette,
          traceMode: d.traceMode,
          bridgeIslands: d.bridgeIslands,
        });
        return {
          ...d,
          targetMm: parsed.targetMm,
          dimType: parsed.dimType,
          hasStick: parsed.hasStick,
          qty: parsed.qty,
          invert: parsed.invert,
          solidSilhouette: parsed.solidSilhouette,
          traceMode: parsed.traceMode,
          instruction: rawText,
        };
      })
    );
  };

  const handleToggleStick = (uid: string) => {
    setDesigns((prev) =>
      prev.map((d) => {
        if (d.uid !== uid) return d;
        const nextStick = !d.hasStick;
        const updated = { ...d, hasStick: nextStick };
        return { ...updated, instruction: formatInstructionSummary(updated) };
      })
    );
  };

  const handleUpdateDesignField = <K extends keyof TopperDesign>(
    uid: string,
    field: K,
    value: TopperDesign[K]
  ) => {
    setDesigns((prev) =>
      prev.map((d) => {
        if (d.uid !== uid) return d;
        const updated = { ...d, [field]: value };
        return { ...updated, instruction: formatInstructionSummary(updated) };
      })
    );
  };

  const handleRemoveDesign = (uid: string) => {
    setDesigns((prev) => prev.filter((d) => d.uid !== uid));
    if (expandedUid === uid) setExpandedUid(null);
  };

  const handleDownloadSvg = () => {
    if (!hasExportableLayout) return;
    const svgStr = buildCleanLaserSvg(layoutResult, strokeMode);
    const blob = new Blob([svgStr], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const firstDesignName = designs[0]?.label || 'Plano-SJ';
    const safeFilename = buildSafeLaserSvgFilename({
      folio: 'PLANO',
      material: firstDesignName,
      widthMm: layoutResult.sheetWidthMm,
      heightMm: layoutResult.sheetHeightMm,
    });
    a.download = safeFilename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    showToast(`Archivo ${safeFilename} (1:1 mm) descargado para LightBurn`);
  };

  const handleDownloadPng = async () => {
    if (!hasExportableLayout) return;
    try {
      const svgStr = buildCleanLaserSvg(layoutResult, strokeMode);
      const wCm = (layoutResult.sheetWidthMm / 10).toFixed(0);
      const hCm = (layoutResult.sheetHeightMm / 10).toFixed(0);
      await exportLayoutToPng300Dpi(
        svgStr,
        layoutResult,
        `plano_toppers_SJ_${wCm}x${hCm}cm_300dpi.png`
      );
      showToast('Imagen PNG 300 DPI descargada');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Error exportando PNG');
    }
  };

  const handleCopySvg = async () => {
    if (!hasExportableLayout) return;
    try {
      const svgStr = buildCleanLaserSvg(layoutResult, strokeMode);
      await navigator.clipboard.writeText(svgStr);
      setCopiedSvg(true);
      showToast('Código SVG vectorial copiado al portapapeles');
      window.setTimeout(() => setCopiedSvg(false), 1800);
    } catch {
      showToast('No se pudo copiar al portapapeles');
    }
  };

  const sheetWidthCm = (layoutResult.sheetWidthMm / 10).toFixed(1);
  const sheetHeightCm = (layoutResult.sheetHeightMm / 10).toFixed(1);
  const sheetAreaCm2 = Math.round((layoutResult.sheetWidthMm * layoutResult.sheetHeightMm) / 100);
  const displayW = Math.round(layoutResult.sheetWidthMm * PX_PER_MM_PREVIEW);
  const displayH = Math.round(layoutResult.sheetHeightMm * PX_PER_MM_PREVIEW);

  // Active Offcut Bank Matching (SJ Creative — allows 90° rotation)
  const matchingSjOffcut = useMemo(() => {
    if (!layoutResult.placed.length) return null;
    const reqW = layoutResult.sheetWidthMm;
    const reqH = layoutResult.sheetHeightMm;
    const candidates = offcuts
      .filter((o) => o.status === 'disponible' && o.negocioId === 'sj_creative')
      .filter((o) => {
        const fitsNormal = o.widthMm >= reqW && o.heightMm >= reqH;
        const fitsRotated = o.widthMm >= reqH && o.heightMm >= reqW;
        return fitsNormal || fitsRotated;
      })
      .sort((a, b) => a.widthMm * a.heightMm - b.widthMm * b.heightMm);
    return candidates[0] || null;
  }, [offcuts, layoutResult]);

  // Reactive check: if user enlarges or adds designs so reserved offcut no longer fits, auto-release it
  useEffect(() => {
    if (!reservedOffcutId) return;
    const reserved = offcuts.find(
      (o) => o.id === reservedOffcutId && o.status === 'disponible'
    );
    if (!reserved) {
      setReservedOffcutId(null);
      return;
    }
    const reqW = layoutResult.sheetWidthMm;
    const reqH = layoutResult.sheetHeightMm;
    const fitsNormal = reserved.widthMm >= reqW && reserved.heightMm >= reqH;
    const fitsRotated = reserved.widthMm >= reqH && reserved.heightMm >= reqW;
    if (!fitsNormal && !fitsRotated) {
      setReservedOffcutId(null);
      showToast(
        `El plano ahora mide ${(reqW / 10).toFixed(1)}×${(reqH / 10).toFixed(
          1
        )} cm y ya no cabe en el retal reservado; retal liberado.`
      );
    }
  }, [reservedOffcutId, offcuts, layoutResult.sheetWidthMm, layoutResult.sheetHeightMm, showToast]);

  const handleReserveOffcut = () => {
    if (!matchingSjOffcut) return;
    if (reservedOffcutId === matchingSjOffcut.id) {
      setReservedOffcutId(null);
      showToast(isMostrador ? 'Sugerencia de retal quitada.' : 'Reserva de retal liberada.');
      return;
    }
    setReservedOffcutId(matchingSjOffcut.id);
    setConsumedOffcutId(null);
    if (isMostrador) {
      showToast(
        `Retal "${matchingSjOffcut.materialName}" sugerido para el Operador Láser (no descuenta inventario desde Mostrador).`
      );
      return;
    }
    showToast(
      `Retal "${matchingSjOffcut.materialName}" reservado. Se descontará solo al confirmar corte en máquina.`
    );
  };

  const consolidateReservedOffcut = async () => {
    // MA-2: Mostrador nunca descuenta inventario al previsualizar o adjuntar SVG; solo Operador Láser / Admin al producir.
    if (!canConsumeOffcut) return;
    if (!reservedOffcutId || consumedOffcutId === reservedOffcutId) return;
    const reserved = offcuts.find(
      (o) => o.id === reservedOffcutId && o.status === 'disponible'
    );
    if (!reserved) return;
    const reqW = Math.round(layoutResult.sheetWidthMm);
    const reqH = Math.round(layoutResult.sheetHeightMm);
    const fits =
      (reserved.widthMm >= reqW && reserved.heightMm >= reqH) ||
      (reserved.widthMm >= reqH && reserved.heightMm >= reqW);
    if (!fits) {
      setReservedOffcutId(null);
      showToast('El retal reservado ya no cubre el plano actual; no se descontó.');
      return;
    }
    await assignOffcutToProduction({
      offcutId: reserved.id,
      usedWidthMm: reqW,
      usedHeightMm: reqH,
      contextLabel: `Planos .SVG Toppers (${layoutResult.placed.length} piezas)`,
    });
    setConsumedOffcutId(reserved.id);
    setReservedOffcutId(null);
  };

  const activeSjOrders = useMemo(
    () =>
      workOrders
        .filter((o) => o.negocioResponsable === 'sj_creative' && o.status !== 'entregado')
        .sort((a, b) => (a.promiseDate || '9999').localeCompare(b.promiseDate || '9999')),
    [workOrders]
  );

  const buildCurrentSvgPayload = (): AttachedSvgTransfer | null => {
    if (!hasExportableLayout) return null;
    const svgContent = buildCleanLaserSvg(layoutResult, strokeMode);
    if (!svgContent) return null;
    const wCm = Math.round(layoutResult.sheetWidthMm / 10);
    const hCm = Math.round(layoutResult.sheetHeightMm / 10);
    const firstSlug =
      (designs[0]?.label || 'plano_sj')
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_|_$/g, '')
        .slice(0, 24) || 'plano_sj';
    return {
      filename: `${firstSlug}_${wCm}x${hCm}cm.svg`,
      svgContent,
      widthMm: Math.round(layoutResult.sheetWidthMm),
      heightMm: Math.round(layoutResult.sheetHeightMm),
      piecesCount: layoutResult.placed.length,
      hasInnerDetails: layoutResult.placed.some((pl) => Boolean(pl.variant.detailRotD)),
    };
  };

  const handleAttachToExistingOrder = async (orderId: string) => {
    const payload = buildCurrentSvgPayload();
    if (!payload) return;
    setAttachingOrderId(orderId);
    try {
      if (canConsumeOffcut) {
        await consolidateReservedOffcut();
      }
      const ok = await attachSvgToOrder(orderId, {
        filename: payload.filename,
        svgContent: payload.svgContent,
        widthMm: payload.widthMm,
        heightMm: payload.heightMm,
      });
      if (ok) {
        setIsAttachModalOpen(false);
        showToast(
          isMostrador && reservedOffcutId
            ? 'Plano .SVG adjuntado a la orden (retal sugerido informativo; el Operador lo consume al cortar).'
            : 'Plano .SVG adjuntado a la orden para Cola Láser'
        );
      }
    } finally {
      setAttachingOrderId(null);
    }
  };

  const handleSendToNewQuote = () => {
    if (!onAttachToQuoter) return;
    const payload = buildCurrentSvgPayload();
    if (!payload) return;
    setIsAttachModalOpen(false);
    onAttachToQuoter(payload);
  };

  const previewStrokeColor =
    strokeMode === 'cut_black'
      ? '#000000'
      : strokeMode === 'cut_blue'
        ? '#0000FF'
        : strokeMode === 'cut_red'
          ? '#FF0000'
          : strokeMode === 'cut_green'
            ? '#00E000'
            : strokeMode === 'cut_yellow'
              ? '#D0D000'
              : strokeMode === 'cut_orange'
                ? '#FF8000'
                : 'none';

  return (
    <div className="flex flex-col lg:h-[calc(100vh-4.5rem)] lg:min-h-[620px] min-h-[calc(100dvh-7.5rem)] bg-white rounded-2xl border border-stone-200 overflow-hidden shadow-sm">
      {/* Compact Top Action Header (Responsive for Mobile & Desktop) */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 sm:px-4 py-2.5 border-b border-stone-200 bg-[#FAF7F2]/80">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-[#229BB1] text-white flex items-center justify-center shrink-0 shadow-xs">
            <Sparkles className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h2 className="text-sm font-bold text-slate-900 truncate">
              Planos .SVG (1:1 mm)
            </h2>
            <p className="hidden sm:block text-[11px] text-stone-500 truncate">
              Vectorizador · Palitos · Anidado Ruijie 1390
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setIsAttachModalOpen(true)}
            disabled={isLoading || !hasExportableLayout}
            className="inline-flex items-center justify-center gap-1.5 px-3 min-h-[38px] text-xs font-bold rounded-lg bg-[#0E4D5B] hover:bg-[#0A3A45] text-white disabled:opacity-40 transition shadow-sm whitespace-nowrap"
            title="Adjuntar este .SVG 1:1 mm a una orden activa o enviarlo a nueva cotización"
          >
            <Paperclip className="w-3.5 h-3.5 text-[#F3D9BA] shrink-0" />
            <span>Adjuntar .SVG a la Orden</span>
          </button>

          <button
            type="button"
            onClick={handleCopySvg}
            disabled={isLoading || !hasExportableLayout}
            className="inline-flex items-center justify-center gap-1 px-2.5 min-h-[38px] text-[11px] font-semibold rounded-lg border border-stone-300 bg-white text-slate-700 hover:bg-stone-50 disabled:opacity-40 transition whitespace-nowrap"
            title="Copiar código SVG"
          >
            {copiedSvg ? <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" /> : <Copy className="w-3.5 h-3.5 shrink-0" />}
            <span className="hidden sm:inline">{copiedSvg ? 'Copiado' : 'Copiar'}</span>
          </button>

          <button
            type="button"
            onClick={handleDownloadPng}
            disabled={isLoading || !hasExportableLayout}
            className="inline-flex items-center justify-center gap-1 px-2.5 min-h-[38px] text-[11px] font-semibold rounded-lg border border-stone-300 bg-white text-slate-700 hover:bg-stone-50 disabled:opacity-40 transition whitespace-nowrap"
            title="Descargar PNG 300 DPI"
          >
            <ImageIcon className="w-3.5 h-3.5 text-[#B47D44] shrink-0" />
            <span>PNG</span>
          </button>

          <button
            type="button"
            onClick={handleDownloadSvg}
            disabled={isLoading || !hasExportableLayout}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 min-h-[38px] text-xs font-bold rounded-lg bg-[#229BB1] hover:bg-[#198296] text-white disabled:opacity-40 transition shadow-sm whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5 shrink-0" />
            <span>.SVG</span>
          </button>
        </div>
      </div>

      {/* Mobile-Only Segmented Switcher: Diseños y Ajustes <-> Vista Previa Plano .SVG */}
      <div className="lg:hidden sticky top-0 z-20 px-3 py-2 bg-white border-b border-stone-200">
        <div className="grid grid-cols-2 p-1 rounded-xl bg-stone-100 border border-stone-200 gap-1">
          <button
            type="button"
            onClick={() => setMobilePane('controls')}
            className={`min-h-[40px] flex items-center justify-center gap-1.5 px-2.5 rounded-lg text-xs font-bold transition ${
              mobilePane === 'controls'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-stone-600'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5 text-[#229BB1]" />
            <span>Diseños ({designs.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setMobilePane('preview')}
            className={`min-h-[40px] flex items-center justify-center gap-1.5 px-2.5 rounded-lg text-xs font-bold transition ${
              mobilePane === 'preview'
                ? 'bg-[#229BB1] text-white shadow-xs'
                : 'text-stone-700'
            }`}
          >
            {isLoading ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
            ) : (
              <Eye className="w-3.5 h-3.5 shrink-0" />
            )}
            <span className="truncate">
              {isLoading
                ? 'Calculando...'
                : `Plano ${layoutResult.placed.length ? `${sheetWidthCm}×${sheetHeightCm}cm` : '.SVG'}`}
            </span>
          </button>
        </div>
      </div>

      {/* Main Split Workspace */}
      <div className="flex-1 flex flex-col lg:flex-row min-h-0 lg:overflow-hidden">
        {/* Left Sidebar Controls (Slimmed to give priority width to SVG viewport) */}
        <aside
          className={`${
            mobilePane === 'controls' ? 'flex' : 'hidden'
          } lg:flex w-full lg:w-[340px] xl:w-[360px] lg:border-r border-stone-200 bg-white flex-col min-h-0 lg:overflow-y-auto`}
        >
          <div className="p-3 sm:p-4 space-y-4">
            {/* Segmented Mode Selector */}
            <div className="grid grid-cols-2 p-1 rounded-xl bg-stone-100 border border-stone-200">
              <button
                type="button"
                onClick={() => setInputMode('upload')}
                className={`flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-xs font-bold transition ${
                  inputMode === 'upload'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-stone-600 hover:text-slate-900'
                }`}
              >
                <Upload className="w-3.5 h-3.5 text-[#229BB1]" />
                Subir Foto / SVG
              </button>
              <button
                type="button"
                onClick={() => setInputMode('text')}
                className={`flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-xs font-bold transition ${
                  inputMode === 'text'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-stone-600 hover:text-slate-900'
                }`}
              >
                <Type className="w-3.5 h-3.5 text-[#B47D44]" />
                Agregar por Texto
              </button>
            </div>

            {/* Panel 1: Upload Photo / SVG */}
            {inputMode === 'upload' ? (
              <div className="space-y-2.5">
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wide text-stone-500 mb-1">
                    Indicación al subir (tamaño, palito, copias)
                  </label>
                  <input
                    type="text"
                    value={uploadInstruction}
                    onChange={(e) => setUploadInstruction(e.target.value)}
                    placeholder="Ej: 10cm alto con palo x2, foto sombra"
                    className="w-full px-3 py-2 text-xs rounded-lg border border-stone-300 bg-white text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#229BB1]/30 focus:border-[#229BB1]"
                  />
                  <div className="mt-1.5 flex flex-wrap gap-x-2 gap-y-1 text-[11px] text-stone-500">
                    {[
                      '10cm alto con palo',
                      '12cm ancho sin palo',
                      '8cm alto x3',
                      '10cm solo silueta',
                      '10cm foto sombra',
                    ].map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setUploadInstruction(preset)}
                        className="underline decoration-stone-300 hover:text-[#229BB1] hover:decoration-[#229BB1] transition"
                      >
                        {preset}
                      </button>
                    ))}
                  </div>
                </div>

                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setIsDragOver(true);
                  }}
                  onDragLeave={() => setIsDragOver(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setIsDragOver(false);
                    if (e.dataTransfer.files?.length) {
                      handleUploadedFiles(e.dataTransfer.files);
                    }
                  }}
                  onClick={() => fileInputRef.current?.click()}
                  className={`cursor-pointer rounded-xl border-2 border-dashed p-5 text-center transition ${
                    isDragOver
                      ? 'border-[#229BB1] bg-[#229BB1]/5'
                      : 'border-stone-300 bg-[#FAF7F2]/60 hover:border-[#229BB1] hover:bg-[#FAF7F2]'
                  }`}
                >
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*,.svg"
                    multiple
                    className="hidden"
                    onChange={(e) => {
                      if (e.target.files?.length) {
                        handleUploadedFiles(e.target.files);
                        e.target.value = '';
                      }
                    }}
                  />
                  <Upload className="w-6 h-6 text-[#229BB1] mx-auto mb-1.5" />
                  <p className="text-xs font-bold text-slate-800">
                    Arrastra fotos, logos o .SVG aquí — o haz clic
                  </p>
                  <p className="text-[11px] text-stone-500 mt-0.5">
                    JPG, PNG transparente, WebP, SVG · También puedes pegar con <kbd className="font-mono font-semibold text-slate-700">Ctrl+V</kbd>
                  </p>
                </div>
              </div>
            ) : (
              /* Panel 2: Batch Text Entry */
              <div className="space-y-2.5">
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wide text-stone-500 mb-1">
                    Nombres o figuras (uno por línea o separados por coma)
                  </label>
                  <textarea
                    rows={4}
                    value={textBatchInput}
                    onChange={(e) => setTextBatchInput(e.target.value)}
                    placeholder={'Celeste 8cm ancho con palo\n2 Mi Primera Comunión 11cm\nHappy Birthday 10cm x2\nCruz con Paloma 10cm alto, Cáliz 10cm'}
                    className="w-full px-3 py-2 text-xs rounded-lg border border-stone-300 bg-white text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#229BB1]/30 focus:border-[#229BB1] resize-none"
                  />
                  <p className="text-[11px] text-stone-500 mt-1">
                    Incluye figuras integradas: <strong className="text-slate-700">Cruz</strong>,{' '}
                    <strong className="text-slate-700">Cruz con Paloma</strong> y{' '}
                    <strong className="text-slate-700">Cáliz</strong>.
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => handleAddTextBatch(false)}
                    className="inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-xs font-bold bg-[#229BB1] hover:bg-[#198296] text-white transition"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Agregar al Plano
                  </button>
                  <button
                    type="button"
                    onClick={() => handleAddTextBatch(true)}
                    className="inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-xs font-semibold border border-stone-300 bg-white hover:bg-stone-50 text-slate-700 transition"
                  >
                    Reemplazar todo
                  </button>
                </div>
              </div>
            )}

            {/* Compact 1-Line Acrylic Sheet Summary Strip */}
            <div className="rounded-xl border border-slate-800 bg-slate-900 text-white px-3 py-2.5 flex items-center justify-between gap-2 text-xs">
              <div className="min-w-0">
                <div className="font-mono font-extrabold tabular-nums text-white truncate">
                  {layoutResult.placed.length ? `${sheetWidthCm} × ${sheetHeightCm} cm` : '-- × -- cm'}
                  <span className="text-slate-400 font-normal ml-1.5 text-[11px]">
                    ({layoutResult.placed.length ? `${sheetAreaCm2} cm²` : '--'})
                  </span>
                </div>
                <div className="text-[10px] text-slate-300 truncate">
                  {layoutResult.placed.length
                    ? `${layoutResult.placed.length} pzs · ${solidPiecesCount}/${builtPieces.length} sólidas`
                    : 'Agrega fotos o nombres'}
                </div>
              </div>
              <span className="font-mono text-[11px] font-bold text-[#67D5E8] tabular-nums shrink-0">
                {layoutResult.placed.length
                  ? nestingMode === 'optimal'
                    ? `~${Math.max(15, layoutResult.savedPct)}% ahorro`
                    : nestingMode === 'flip'
                      ? 'Intercalado'
                      : 'Lineal'
                  : 'Vacío'}
              </span>
            </div>

            {/* Active Designs List */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <div className="text-xs font-bold text-slate-800 tabular-nums">
                  Diseños en el Plano ({designs.length} · {totalPiecesCount} pzs)
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setDesigns(createDemoDesigns());
                      showToast('Cargando plantilla completa (9 toppers)...');
                    }}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#229BB1] hover:underline"
                  >
                    <RotateCcw className="w-3 h-3" />
                    Ejemplo (9)
                  </button>
                  <span className="text-stone-300">·</span>
                  <button
                    type="button"
                    onClick={() => setDesigns([])}
                    disabled={!designs.length}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-stone-500 hover:text-red-600 disabled:opacity-40"
                  >
                    <Trash2 className="w-3 h-3" />
                    Vaciar
                  </button>
                </div>
              </div>

              {!designs.length ? (
                <div className="rounded-xl border border-dashed border-stone-300 py-6 px-4 text-center text-xs text-stone-500 bg-stone-50/60">
                  No hay diseños en el plano todavía. Sube una imagen o escribe nombres arriba.
                </div>
              ) : (
                <div className="space-y-2 lg:max-h-[300px] lg:overflow-y-auto lg:pr-1">
                  {designs.map((d, idx) => {
                    const isImg = d.type === 'image';
                    const isSvg = d.type === 'svg';
                    const isExpanded = expandedUid === d.uid;

                    return (
                      <div
                        key={d.uid}
                        className="rounded-xl border border-stone-200 bg-stone-50/70 p-2.5 space-y-2 hover:border-stone-300 transition"
                      >
                        <div className="flex items-start gap-2.5">
                          {isImg && d.thumbUrl ? (
                            <img
                              src={d.thumbUrl}
                              alt={d.label}
                              className="w-10 h-10 rounded-lg object-contain bg-white border border-stone-200 shrink-0 p-0.5"
                            />
                          ) : isSvg ? (
                            <div className="w-10 h-10 rounded-lg bg-[#229BB1]/10 border border-[#229BB1]/30 text-[#198296] text-[10px] font-extrabold flex items-center justify-center shrink-0">
                              <FileCode2 className="w-4 h-4" />
                            </div>
                          ) : d.type === 'shape' ? (
                            <div className="w-10 h-10 rounded-lg bg-[#FAF7F2] border border-[#D8BE9B] text-[#8E5F2D] text-[10px] font-extrabold flex items-center justify-center shrink-0">
                              FIG
                            </div>
                          ) : (
                            <div className="w-10 h-10 rounded-lg bg-white border border-stone-200 text-slate-700 text-xs font-serif italic font-bold flex items-center justify-center shrink-0">
                              Aa
                            </div>
                          )}

                          <div className="flex-1 min-w-0">
                            <div className="flex items-center justify-between gap-1">
                              <span
                                className="text-xs font-bold text-slate-800 truncate"
                                title={d.label}
                              >
                                {idx + 1}. {d.label}
                              </span>
                              <div className="flex items-center gap-1 shrink-0">
                                {(isImg || isSvg) && (
                                  <button
                                    type="button"
                                    onClick={() => setExpandedUid(isExpanded ? null : d.uid)}
                                    className={`inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-semibold rounded border transition ${
                                      isExpanded
                                        ? 'bg-slate-900 text-white border-slate-900'
                                        : 'bg-white border-stone-200 text-stone-600 hover:bg-stone-100'
                                    }`}
                                  >
                                    <SlidersHorizontal className="w-2.5 h-2.5" />
                                    Ajustar
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => handleRemoveDesign(d.uid)}
                                  className="w-6 h-6 rounded text-stone-400 hover:text-red-600 hover:bg-red-50 flex items-center justify-center transition"
                                  title="Eliminar diseño"
                                >
                                  <X className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>

                            <div className="mt-1.5 flex items-center gap-1.5">
                              <input
                                type="text"
                                defaultValue={d.instruction || formatInstructionSummary(d)}
                                key={`${d.uid}_${d.hasStick}_${d.solidSilhouette}_${d.invert}_${d.traceMode}`}
                                onBlur={(e) => handleUpdateInstruction(d.uid, e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') {
                                    handleUpdateInstruction(d.uid, e.currentTarget.value);
                                    e.currentTarget.blur();
                                  }
                                }}
                                placeholder="Ej: 10cm alto con palo x2"
                                className="flex-1 min-w-0 text-[11px] bg-white border border-stone-200 rounded-md px-2 py-1 text-slate-700 focus:outline-none focus:ring-1 focus:ring-[#229BB1]"
                              />
                              <button
                                type="button"
                                onClick={() => handleToggleStick(d.uid)}
                                className={`px-2 py-1 text-[10px] font-bold rounded-md border transition shrink-0 ${
                                  d.hasStick
                                    ? 'bg-[#229BB1] text-white border-[#229BB1]'
                                    : 'bg-white text-stone-500 border-stone-200 hover:bg-stone-100'
                                }`}
                              >
                                {d.hasStick ? 'Palito ✓' : 'Sin palo'}
                              </button>
                            </div>
                          </div>
                        </div>

                        {/* Collapsible Advanced Vectorization Panel for Image / SVG */}
                        {(isImg || isSvg) && isExpanded && (
                          <div className="pt-2 border-t border-stone-200 space-y-2.5 text-[11px]">
                            {isImg && (
                              <>
                                <div>
                                  <label className="block text-stone-600 font-semibold mb-0.5">
                                    Bordes y lo que lleva por dentro
                                  </label>
                                  <select
                                    value={
                                      d.solidSilhouette
                                        ? 'silhouette'
                                        : d.detailMode || 'engrave'
                                    }
                                    onChange={(e) => {
                                      const mode = e.target.value as ImageDetailMode;
                                      setDesigns((prev) =>
                                        prev.map((item) =>
                                          item.uid === d.uid
                                            ? {
                                                ...item,
                                                detailMode: mode,
                                                solidSilhouette: mode === 'silhouette',
                                              }
                                            : item
                                        )
                                      );
                                    }}
                                    className="w-full rounded border border-stone-300 bg-white px-2 py-1.5 text-[11px] font-semibold text-slate-800"
                                  >
                                    <option value="engrave">
                                      Borde Corte + Detalles internos (Azul C01)
                                    </option>
                                    <option value="cut">
                                      Calar huecos y detalles (1 sola capa corte)
                                    </option>
                                    <option value="silhouette">
                                      Solo borde / silueta externa
                                    </option>
                                  </select>
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                                  <div>
                                    <label className="block text-stone-600 font-semibold mb-0.5">
                                      Modo de fondo
                                    </label>
                                    <select
                                      value={d.traceMode || 'auto'}
                                      onChange={(e) =>
                                        handleUpdateDesignField(
                                          d.uid,
                                          'traceMode',
                                          e.target.value as TraceMode
                                        )
                                      }
                                      className="w-full rounded border border-stone-300 bg-white px-1.5 py-1 text-[11px]"
                                    >
                                      <option value="auto">Auto (Fondo + Detalles)</option>
                                      <option value="color">Dibujo / Logo a color</option>
                                      <option value="adaptive">Foto con sombras / Lápiz</option>
                                    </select>
                                  </div>
                                  <div>
                                    <div className="flex justify-between text-stone-600 font-semibold mb-0.5">
                                      <span>Suavizado</span>
                                      <span className="font-mono">{d.smoothness ?? 2}/5</span>
                                    </div>
                                    <input
                                      type="range"
                                      min={1}
                                      max={5}
                                      step={1}
                                      value={d.smoothness ?? 2}
                                      onChange={(e) =>
                                        handleUpdateDesignField(
                                          d.uid,
                                          'smoothness',
                                          Number(e.target.value)
                                        )
                                      }
                                      className="w-full accent-[#229BB1] cursor-pointer"
                                    />
                                  </div>
                                </div>

                                {(d.detailMode || 'engrave') !== 'silhouette' &&
                                  !d.solidSilhouette && (
                                    <div className="space-y-2.5">
                                      <div>
                                        <div className="flex justify-between text-stone-600 font-semibold mb-0.5">
                                          <span>Nivel de detalles internos</span>
                                          <span className="font-mono text-[#0000FF] font-bold">
                                            {d.detailSensitivity ?? 3}/5
                                          </span>
                                        </div>
                                        <input
                                          type="range"
                                          min={1}
                                          max={5}
                                          step={1}
                                          value={d.detailSensitivity ?? 3}
                                          onChange={(e) =>
                                            handleUpdateDesignField(
                                              d.uid,
                                              'detailSensitivity',
                                              Number(e.target.value)
                                            )
                                          }
                                          className="w-full accent-[#0000FF] cursor-pointer"
                                        />
                                      </div>

                                      <div>
                                        <div className="flex justify-between text-stone-600 font-semibold mb-0.5">
                                          <span>Limpieza de ruido (Área mín.)</span>
                                          <span className="font-mono text-[#0E5D6D] font-bold">
                                            {(d.minDetailAreaMm2 ?? 1.5).toFixed(1)} mm²
                                          </span>
                                        </div>
                                        <input
                                          type="range"
                                          min={0.5}
                                          max={12}
                                          step={0.5}
                                          value={d.minDetailAreaMm2 ?? 1.5}
                                          onChange={(e) =>
                                            handleUpdateDesignField(
                                              d.uid,
                                              'minDetailAreaMm2',
                                              Number(e.target.value)
                                            )
                                          }
                                          className="w-full accent-[#229BB1] cursor-pointer"
                                        />
                                      </div>
                                    </div>
                                  )}

                                <div>
                                  <div className="flex justify-between text-stone-600 font-semibold mb-0.5">
                                    <span>Sensibilidad de borde (Fondo)</span>
                                    <span className="font-mono">
                                      {d.threshold !== null && d.threshold !== undefined
                                        ? d.threshold
                                        : `Auto (${d.autoThreshold ?? 140})`}
                                    </span>
                                  </div>
                                  <input
                                    type="range"
                                    min={25}
                                    max={235}
                                    step={5}
                                    value={
                                      d.threshold !== null && d.threshold !== undefined
                                        ? d.threshold
                                        : d.autoThreshold ?? 140
                                    }
                                    onChange={(e) =>
                                      handleUpdateDesignField(
                                        d.uid,
                                        'threshold',
                                        Number(e.target.value)
                                      )
                                    }
                                    className="w-full accent-[#229BB1] cursor-pointer"
                                  />
                                </div>
                              </>
                            )}

                            <div className="flex flex-wrap gap-3 pt-0.5">
                              {isImg && (
                                <label className="inline-flex items-center gap-1.5 cursor-pointer text-slate-700">
                                  <input
                                    type="checkbox"
                                    checked={Boolean(d.invert)}
                                    onChange={(e) =>
                                      handleUpdateDesignField(d.uid, 'invert', e.target.checked)
                                    }
                                    className="accent-[#229BB1]"
                                  />
                                  Invertir B/N
                                </label>
                              )}
                              {!isImg && (
                                <label className="inline-flex items-center gap-1.5 cursor-pointer text-slate-700">
                                  <input
                                    type="checkbox"
                                    checked={Boolean(d.solidSilhouette)}
                                    onChange={(e) =>
                                      handleUpdateDesignField(
                                        d.uid,
                                        'solidSilhouette',
                                        e.target.checked
                                      )
                                    }
                                    className="accent-[#229BB1]"
                                  />
                                  Solo silueta
                                </label>
                              )}
                              <label className="inline-flex items-center gap-1.5 cursor-pointer text-slate-700">
                                <input
                                  type="checkbox"
                                  checked={d.bridgeIslands !== false}
                                  onChange={(e) =>
                                    handleUpdateDesignField(
                                      d.uid,
                                      'bridgeIslands',
                                      e.target.checked
                                    )
                                  }
                                  className="accent-[#229BB1]"
                                />
                                Unir islas sueltas
                              </label>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Global Nesting & Cutting Parameters (Folded by default to prioritize canvas & image controls) */}
            <details className="group rounded-xl border border-stone-200 bg-stone-50/60 overflow-hidden">
              <summary className="px-3 py-2.5 cursor-pointer flex items-center justify-between gap-2 list-none hover:bg-stone-100/70 transition">
                <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800 min-w-0">
                  <Layers className="w-3.5 h-3.5 text-[#B47D44] shrink-0" />
                  <span className="truncate">Ajustes de corte y anidado</span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <span className="text-[10px] font-mono text-stone-500">
                    {gapMm}mm · {(stickLenMm / 10).toFixed(0)}cm
                  </span>
                  <ChevronDown className="w-3.5 h-3.5 text-stone-400 group-open:rotate-180 transition-transform" />
                </div>
              </summary>

              <div className="px-3 pb-3 pt-2 border-t border-stone-200 space-y-3 bg-white">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-semibold text-stone-600 mb-1">
                      Acomodo en Lámina
                    </label>
                    <select
                      value={nestingMode}
                      onChange={(e) => setNestingMode(e.target.value as NestingMode)}
                      className="w-full rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-xs text-slate-800 focus:outline-none focus:border-[#229BB1]"
                    >
                      <option value="optimal">Óptimo (0°/90°/180°/270°)</option>
                      <option value="flip">Intercalado (0° / 180°)</option>
                      <option value="upright">Todos derechos (0°)</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-stone-600 mb-1">
                      Caligrafía (Textos)
                    </label>
                    <select
                      value={fontKey}
                      onChange={(e) => setFontKey(e.target.value as TopperFontKey)}
                      className="w-full rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-xs text-slate-800 focus:outline-none focus:border-[#229BB1]"
                    >
                      <option value="pacifico">Pacifico (Script Clásica)</option>
                      <option value="lobster">Lobster (Gruesa Firme)</option>
                      <option value="grandhotel">Grand Hotel (Elegante)</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-stone-600 mb-1">
                      Capa LightBurn / RDWorks (.SVG)
                    </label>
                    <select
                      value={strokeMode}
                      onChange={(e) => setStrokeMode(e.target.value as StrokeOutputMode)}
                      className="w-full rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-xs text-slate-800 focus:outline-none focus:border-[#229BB1]"
                    >
                      <option value="cut_red">Rojo C02 (#FF0000) · Corte 0.15mm</option>
                      <option value="cut_black">Negro C00 (#000000) · Corte 0.15mm</option>
                      <option value="cut_blue">Azul C01 (#0000FF) · Grabado / Corte</option>
                      <option value="cut_green">Verde C03 (#00E000) · Delineado</option>
                      <option value="cut_yellow">Amarillo C04 (#D0D000) · Capa C04</option>
                      <option value="cut_orange">Naranja C05 (#FF8000) · Capa C05</option>
                      <option value="fill">Relleno Negro Sólido (#000000)</option>
                    </select>
                  </div>

                  <div>
                    <div className="flex justify-between text-[11px] font-semibold text-stone-600 mb-1">
                      <span>Separación</span>
                      <span className="font-mono tabular-nums">{gapMm} mm</span>
                    </div>
                    <input
                      type="range"
                      min={2}
                      max={8}
                      step={1}
                      value={gapMm}
                      onChange={(e) => setGapMm(Number(e.target.value))}
                      className="w-full accent-[#229BB1] cursor-pointer mt-1"
                    />
                  </div>
                </div>

                <div>
                  <div className="flex justify-between text-[11px] font-semibold text-stone-600 mb-1">
                    <span>Largo del Palito de Acrílico</span>
                    <span className="font-mono tabular-nums">{(stickLenMm / 10).toFixed(1)} cm</span>
                  </div>
                  <input
                    type="range"
                    min={40}
                    max={90}
                    step={5}
                    value={stickLenMm}
                    onChange={(e) => setStickLenMm(Number(e.target.value))}
                    className="w-full accent-[#B47D44] cursor-pointer"
                  />
                </div>

                <label className="flex items-center gap-2 pt-1 cursor-pointer text-xs text-slate-700 select-none">
                  <input
                    type="checkbox"
                    checked={inspectMode}
                    onChange={(e) => setInspectMode(e.target.checked)}
                    className="accent-[#229BB1] rounded w-4 h-4"
                  />
                  <span>Mostrar medidas y rótulos en pantalla</span>
                </label>
              </div>
            </details>

            {/* Mobile Quick Jump CTA to Preview Plano */}
            <button
              type="button"
              onClick={() => setMobilePane('preview')}
              className="lg:hidden w-full min-h-[44px] rounded-xl bg-[#229BB1] hover:bg-[#198296] text-white font-bold text-xs flex items-center justify-center gap-2 shadow-sm"
            >
              <Eye className="w-4 h-4" />
              <span>
                Ver Plano .SVG ({sheetWidthCm} × {sheetHeightCm} cm)
              </span>
            </button>
          </div>
        </aside>

        {/* Right Interactive SVG Viewport (Supports True Fullscreen) */}
        <section
          className={
            isFullscreen
              ? 'fixed inset-0 z-50 flex flex-col bg-stone-100 pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]'
              : `${
                  mobilePane === 'preview' ? 'flex' : 'hidden'
                } lg:flex flex-1 relative flex-col min-w-0 min-h-[440px] lg:min-h-[380px] bg-stone-100`
          }
        >
          {/* Floating Zoom & Fullscreen Bar */}
          <div
            className={
              isFullscreen
                ? 'z-20 flex items-center justify-between gap-2 bg-white border-b border-stone-200 px-3 py-2 shadow-xs'
                : 'lg:absolute lg:top-3 lg:right-3 z-20 flex items-center justify-between lg:justify-start gap-1 bg-white/95 backdrop-blur-sm border-b lg:border border-stone-200 lg:rounded-xl px-2.5 lg:px-1.5 py-1.5 lg:py-1 lg:shadow-sm'
            }
          >
            <span
              className={`${
                isFullscreen ? 'inline' : 'lg:hidden'
              } text-[11px] font-mono font-bold text-slate-700 tabular-nums truncate`}
            >
              {layoutResult.placed.length
                ? `${sheetWidthCm}×${sheetHeightCm} cm · ${layoutResult.placed.length} pzs`
                : 'Sin piezas'}
            </span>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => setZoom((z) => Math.max(0.2, Math.round((z - 0.15) * 20) / 20))}
                className="p-2 lg:p-1.5 rounded-lg text-slate-600 hover:bg-stone-100 transition"
                title="Alejar"
              >
                <Minus className="w-3.5 h-3.5" />
              </button>
              <span className="px-1.5 text-xs font-mono font-bold text-slate-700 tabular-nums min-w-[42px] text-center">
                {Math.round(zoom * 100)}%
              </span>
              <button
                type="button"
                onClick={() => setZoom((z) => Math.min(2.5, Math.round((z + 0.15) * 20) / 20))}
                className="p-2 lg:p-1.5 rounded-lg text-slate-600 hover:bg-stone-100 transition"
                title="Acercar"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
              <div className="w-px h-4 bg-stone-200 mx-0.5" />
              <button
                type="button"
                onClick={() => fitZoomToViewport(layoutResult)}
                className="inline-flex items-center gap-1 px-2 py-1.5 lg:py-1 rounded-lg text-xs font-semibold text-slate-700 hover:bg-stone-100 transition"
                title="Ajustar a pantalla"
              >
                <span>Ajustar</span>
              </button>
              <button
                type="button"
                onClick={() => setIsFullscreen((prev) => !prev)}
                className={`inline-flex items-center gap-1 px-2 py-1.5 lg:py-1 rounded-lg text-xs font-bold transition ${
                  isFullscreen
                    ? 'bg-slate-900 text-white'
                    : 'bg-[#EAF6F9] text-[#0E5D6D] hover:bg-[#D7EEF3]'
                }`}
                title={isFullscreen ? 'Salir de pantalla completa' : 'Ver en pantalla completa'}
              >
                {isFullscreen ? (
                  <>
                    <Minimize2 className="w-3.5 h-3.5" />
                    <span>Salir</span>
                  </>
                ) : (
                  <>
                    <Maximize2 className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Pantalla Completa</span>
                  </>
                )}
              </button>
              {isFullscreen && (
                <button
                  type="button"
                  onClick={handleDownloadSvg}
                  disabled={isLoading || !hasExportableLayout}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#229BB1] text-white text-xs font-bold disabled:opacity-40"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>.SVG</span>
                </button>
              )}
            </div>
          </div>

          {/* Loading Overlay */}
          {isLoading && (
            <div className="absolute inset-0 z-30 bg-white/75 backdrop-blur-[2px] flex flex-col items-center justify-center gap-2.5">
              <Loader2 className="w-7 h-7 text-[#229BB1] animate-spin" />
              <p className="text-xs font-semibold text-slate-700 px-4 text-center">{loadingLabel}</p>
            </div>
          )}

          {/* Error Banner */}
          {errorMessage && (
            <div className="m-3 sm:m-4 p-3 rounded-xl border border-red-200 bg-red-50 text-xs text-red-700 flex items-center justify-between gap-2 z-20">
              <span>{errorMessage}</span>
              <button
                type="button"
                onClick={() => setErrorMessage(null)}
                className="p-1 rounded hover:bg-red-100"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Active Offcut Bank Priority Banner (Reactive Reservation — deducts only on production confirm) */}
          {matchingSjOffcut && (
            <div className="mx-3 sm:mx-4 mt-3 z-20 flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-xl border border-[#D8BE9B] bg-[#FAF7F2] px-3 py-2.5 shadow-sm">
              <div className="flex items-start sm:items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-lg bg-[#B47D44] text-white flex items-center justify-center shrink-0">
                  <PackageCheck className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-extrabold text-slate-900 leading-snug">
                    Retal disponible: {matchingSjOffcut.materialName} de{' '}
                    {(matchingSjOffcut.widthMm / 10).toFixed(0)} ×{' '}
                    {(matchingSjOffcut.heightMm / 10).toFixed(0)} cm en{' '}
                    {matchingSjOffcut.locationShelf || 'Estantería Retales'}
                  </div>
                  <div className="text-[11px] text-stone-600">
                    {isMostrador
                      ? reservedOffcutId === matchingSjOffcut.id
                        ? `Sugerido para el Operador Láser (${sheetWidthCm}×${sheetHeightCm} cm) · Sin descontar inventario`
                        : `Sugerencia informativa: cubre este plano (${sheetWidthCm} × ${sheetHeightCm} cm) sin abrir lámina nueva`
                      : reservedOffcutId === matchingSjOffcut.id
                        ? `Reservado para este plano (${sheetWidthCm}×${sheetHeightCm} cm) · Se descontará al confirmar corte`
                        : `Cubre este plano (${sheetWidthCm} × ${sheetHeightCm} cm) sin abrir lámina nueva`}
                  </div>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-1.5 w-full sm:w-auto">
                <button
                  type="button"
                  onClick={handleReserveOffcut}
                  className={`flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3 min-h-[38px] sm:min-h-0 sm:py-1.5 rounded-lg text-xs font-bold transition shadow-xs whitespace-nowrap ${
                    reservedOffcutId === matchingSjOffcut.id
                      ? 'bg-emerald-700 hover:bg-emerald-800 text-white'
                      : 'bg-[#B47D44] hover:bg-[#996633] text-white'
                  }`}
                >
                  <Check className="w-3.5 h-3.5" />
                  {isMostrador
                    ? reservedOffcutId === matchingSjOffcut.id
                      ? 'Retal Sugerido'
                      : 'Sugerir Retal'
                    : reservedOffcutId === matchingSjOffcut.id
                      ? 'Retal Reservado'
                      : 'Reservar Retal'}
                </button>
                {canConsumeOffcut && reservedOffcutId === matchingSjOffcut.id && (
                  <button
                    type="button"
                    onClick={consolidateReservedOffcut}
                    className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1 px-3 min-h-[38px] sm:min-h-0 sm:py-1.5 rounded-lg bg-slate-900 hover:bg-black text-white text-xs font-bold transition whitespace-nowrap"
                  >
                    <span>Confirmar corte</span>
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Two-Layer Laser Legend (shown once when inner details are detected) */}
          {layoutResult.placed.some((pl) => Boolean(pl.variant.detailRotD)) && (
            <div className="mx-3 sm:mx-4 mt-2 z-10 flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-1.5 rounded-lg bg-white/95 border border-stone-200 text-[11px] font-semibold text-slate-700">
              <span className="inline-flex items-center gap-1.5">
                <span
                  className="w-3 h-0.5 rounded-full"
                  style={{
                    backgroundColor: strokeMode === 'fill' ? '#000000' : previewStrokeColor,
                  }}
                />
                Borde exterior (Corte)
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span
                  className="w-3 h-0.5 rounded-full"
                  style={{
                    backgroundColor: strokeMode === 'cut_blue' ? '#00E000' : '#0000FF',
                  }}
                />
                Detalles internos ({strokeMode === 'cut_blue' ? 'Verde C03' : 'Azul C01'} · Grabado/Marcado)
              </span>
            </div>
          )}

          {/* Canvas Scrollable Viewport (Crisp native Retina SVG sizing + smooth touch scroll) */}
          <div
            ref={viewportRef}
            className="flex-1 overflow-auto flex p-3 sm:p-6 lg:p-10 touch-pan-x touch-pan-y"
            style={{
              backgroundImage:
                'radial-gradient(#cbd5e1 1px, transparent 1px)',
              backgroundSize: '18px 18px',
            }}
          >
            {!layoutResult.placed.length ? (
              <div className="text-center max-w-xs space-y-2 p-4">
                <div className="w-12 h-12 rounded-2xl bg-white border border-stone-200 flex items-center justify-center mx-auto text-stone-400">
                  <Layers className="w-6 h-6" />
                </div>
                <p className="text-sm font-bold text-slate-700">Plano vacío</p>
                <p className="text-xs text-stone-500">
                  Sube una foto desde tu celular o agrega nombres en la pestaña Diseños para generar
                  el archivo .SVG listo para corte láser.
                </p>
              </div>
            ) : (
              <div className="bg-white shadow-xl border border-stone-300 shrink-0 m-auto">
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  width={Math.max(120, Math.round(displayW * zoom))}
                  height={Math.max(120, Math.round(displayH * zoom))}
                  viewBox={`0 0 ${layoutResult.sheetWidthMm.toFixed(2)} ${layoutResult.sheetHeightMm.toFixed(2)}`}
                  className="block bg-white"
                >
                  {layoutResult.placed.map((pl) => {
                    const key = `${pl.piece.uid}_${pl.copyIndex}`;
                    const detailPreviewColor = strokeMode === 'cut_blue' ? '#00E000' : '#0000FF';
                    return (
                      <g
                        key={key}
                        transform={`translate(${pl.x.toFixed(2)}, ${pl.y.toFixed(2)})`}
                      >
                        <path
                          d={pl.variant.rotD}
                          fill={strokeMode === 'fill' ? '#000000' : 'none'}
                          stroke={previewStrokeColor}
                          strokeWidth={strokeMode === 'fill' ? undefined : 0.3}
                          fillRule="evenodd"
                        />
                        {pl.variant.detailRotD && (
                          <path
                            d={pl.variant.detailRotD}
                            fill="none"
                            stroke={detailPreviewColor}
                            strokeWidth={0.24}
                          />
                        )}
                      </g>
                    );
                  })}

                  {inspectMode && (
                    <g pointerEvents="none">
                      {layoutResult.placed.map((pl) => {
                        const cx = pl.x + pl.variant.width / 2;
                        const cy = pl.y + pl.variant.height / 2;
                        const rotTxt = pl.variant.angleDeg ? ` (${pl.variant.angleDeg}°)` : '';
                        return (
                          <g key={`insp_${pl.piece.uid}_${pl.copyIndex}`}>
                            <rect
                              x={pl.x}
                              y={pl.y}
                              width={pl.variant.width}
                              height={pl.variant.height}
                              fill="none"
                              stroke="#229BB1"
                              strokeWidth={0.5}
                              strokeDasharray="2.5,2"
                              rx={1}
                            />
                            <g transform={`translate(${cx.toFixed(2)}, ${cy.toFixed(2)})`}>
                              <rect
                                x={-28}
                                y={-5.5}
                                width={56}
                                height={11}
                                rx={2.5}
                                fill="rgba(15,23,42,0.88)"
                              />
                              <text
                                x={0}
                                y={-0.6}
                                textAnchor="middle"
                                fill="#ffffff"
                                fontSize={3.3}
                                fontFamily="sans-serif"
                                fontWeight="bold"
                              >
                                {pl.piece.label.slice(0, 20)}
                              </text>
                              <text
                                x={0}
                                y={3.6}
                                textAnchor="middle"
                                fill="#67D5E8"
                                fontSize={2.8}
                                fontFamily="sans-serif"
                              >
                                {`${pl.piece.specText}${rotTxt}`}
                              </text>
                            </g>
                          </g>
                        );
                      })}
                    </g>
                  )}
                </svg>
              </div>
            )}
          </div>

          {/* Floating Toast Feedback */}
          {toastMsg && (
            <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-40 bg-slate-900 text-white text-xs font-semibold px-4 py-2 rounded-xl shadow-lg border border-slate-700">
              {toastMsg}
            </div>
          )}
        </section>
      </div>

      {/* Modal: Adjuntar .SVG a la Orden (LightBurn 1:1 mm) */}
      {isAttachModalOpen && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-2 sm:p-4 bg-slate-900/50 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl bg-white border border-stone-200 shadow-2xl overflow-hidden flex flex-col max-h-[85dvh]">
            <div className="shrink-0 px-4 py-3 border-b border-stone-200 flex items-center justify-between gap-2 bg-[#FAF7F2]">
              <div className="min-w-0">
                <h3 className="text-sm font-extrabold text-slate-900 truncate">
                  Adjuntar .SVG a una Orden SJ
                </h3>
                <p className="text-[11px] text-stone-600 tabular-nums">
                  {sheetWidthCm} × {sheetHeightCm} cm · {layoutResult.placed.length} piezas · LightBurn 1:1 mm
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsAttachModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-stone-200/70"
                aria-label="Cerrar"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3.5 space-y-2.5 overflow-y-auto flex-1">
              {onAttachToQuoter && (
                <button
                  type="button"
                  onClick={handleSendToNewQuote}
                  className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-[#EAF6F9] hover:bg-[#D7EEF3] border border-[#BDE0E8] text-[#0E5D6D] text-xs font-extrabold flex items-center justify-between gap-2 transition"
                >
                  <span>+ Crear nueva cotización / orden con este .SVG</span>
                  <Plus className="w-4 h-4 shrink-0" />
                </button>
              )}

              <div className="text-[11px] font-bold uppercase tracking-wider text-stone-500 pt-1">
                Órdenes activas de SJ Creative ({activeSjOrders.length})
              </div>

              {activeSjOrders.length === 0 ? (
                <div className="rounded-xl border border-dashed border-stone-300 p-5 text-center text-xs text-stone-500">
                  No hay órdenes SJ activas. Usa el botón superior para cotizar y crear una nueva orden.
                </div>
              ) : (
                <div className="space-y-1.5">
                  {activeSjOrders.map((ord) => {
                    const hasSvg = Boolean(ord.laserDetails?.attachedSvg);
                    const isBusy = attachingOrderId === ord.id;
                    return (
                      <button
                        key={ord.id}
                        type="button"
                        disabled={Boolean(attachingOrderId)}
                        onClick={() => handleAttachToExistingOrder(ord.id)}
                        className="w-full text-left p-2.5 rounded-xl border border-stone-200 hover:border-[#229BB1] hover:bg-[#F5FBFD] transition flex items-center justify-between gap-2 disabled:opacity-50"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5 text-[11px] font-bold">
                            <span className="text-[#0E5D6D] tabular-nums">{ord.orderNumber}</span>
                            <span className="text-stone-300">·</span>
                            <span className="text-slate-600 truncate">{ord.clientName}</span>
                            <span className="text-stone-300">·</span>
                            <span className="text-stone-500 tabular-nums shrink-0">{ord.promiseDate}</span>
                          </div>
                          <div className="text-xs font-extrabold text-slate-900 truncate mt-0.5">
                            {ord.title}
                          </div>
                          {hasSvg && (
                            <div className="text-[10px] font-semibold text-emerald-700 mt-0.5">
                              Ya tiene .SVG ({ord.laserDetails?.attachedSvg?.filename}) · tocar reemplaza
                            </div>
                          )}
                        </div>
                        <span className="px-2.5 py-1.5 rounded-lg bg-[#0E4D5B] text-white text-[11px] font-bold shrink-0">
                          {isBusy ? '...' : 'Adjuntar'}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
