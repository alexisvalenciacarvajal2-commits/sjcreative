import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Sliders,
  Layers,
  Scissors,
  LayoutGrid,
  Printer,
  Plus,
  Trash2,
  ZoomIn,
  ZoomOut,
  ArrowRightCircle,
  CheckCircle2,
  PackagePlus,
  AlertTriangle,
  Boxes,
  Sparkles,
  Check,
  QrCode,
  RotateCw,
  RotateCcw,
  Magnet,
  Move,
  FileSpreadsheet,
  FileText,
  Recycle,
  Lock,
  PackageCheck,
  Maximize2,
  Minimize2,
  SlidersHorizontal,
} from 'lucide-react';
import { useWorkshop } from '../context/WorkshopContext';
import { CarpentryDespiece, DespiecePiece, EdgeBandType, Material } from '../types';
import { canSeePrices } from '../lib/rbac/permissions';
import {
  EJEMPLO_MDF_15MM_PIEZAS,
  OptimizadorCorteTableros,
  PiezaColocada,
  PreferenciaPrimerCorte,
  RetalDisponibleInput,
  RetalUtilGenerado,
  cycleEdgeBand,
  detectarColisionesPiezas,
  edgeTypesToBooleans,
  formatEdgeShortLabel,
  getPieceEdgeTypes,
  recalcularRetalesEnTableroManual,
} from '../lib/carpentry/boardOptimizer';
import { DespieceQrLabelsPanel } from './DespieceQrLabelsPanel';
import { DespieceImportModal } from './DespieceImportModal';
import { SawShopFloorMode } from './SawShopFloorMode';
import { DespieceQuotePdfModal } from './DespieceQuotePdfModal';
import { roundUp500COP, splitDepositAndBalance } from '../lib/pricing/sjCalculator';
import { getColombiaDateIso, getColombiaDateOffsetIso } from '../lib/dateColombia';

type DespieceToolTab = 'editor' | 'pieces' | 'parameters' | 'remnants' | 'labels';

const SHEET_PRESETS = [
  { label: 'Tablero Estándar 2440 × 1830 mm (MDF / RH)', w: 2440, h: 1830 },
  { label: 'Estándar Carpintería 2440 × 1220 mm', w: 2440, h: 1220 },
  { label: 'Formato Europeo / SketchCut 2800 × 2070 mm', w: 2800, h: 2070 },
  { label: 'Medio Tablero 1220 × 1220 mm', w: 1220, h: 1220 },
];

interface AppliedCutFeedback {
  timestamp: string;
  ordenRef: string;
  materialName: string;
  previousStock: number | null;
  newStock: number | null;
  stockInsufficient: boolean;
  boardsDeducted: number;
  retalesReutilizadosCount: number;
  retalesAddedCount: number;
}

export interface IncomingDespiecePayload {
  key: number;
  projectTitle: string;
  ordenTrabajoRef: string;
  clientName: string;
  clientPhone: string;
  pieces: DespiecePiece[];
  targetTab?: 'editor' | 'labels';
}

export const DespieceView: React.FC<{
  onOrderCreated?: () => void;
  incomingDespiece?: IncomingDespiecePayload | null;
  compactHeader?: boolean;
}> = ({ onOrderCreated, incomingDespiece, compactHeader }) => {
  const {
    settings,
    materials,
    offcuts,
    clients,
    workstationProfile,
    addOffcut,
    useOffcut,
    assignOffcutToProduction,
    applyBoardCutToInventory,
    createDirectOrder,
    saveQuote,
    showToast,
  } = useWorkshop();
  const showDespiecePrices = canSeePrices(workstationProfile);

  // Board/sheet materials from live inventory (El Artesano boards prioritized)
  const boardMaterials = useMemo(() => {
    return materials
      .filter((m) => m.sheetWidthMm > 0 && m.sheetHeightMm > 0)
      .sort((a, b) => {
        if (a.negocioId !== b.negocioId) {
          return a.negocioId === 'el_artesano' ? -1 : 1;
        }
        return a.name.localeCompare(b.name);
      });
  }, [materials]);

  const [toolTab, setToolTab] = useState<DespieceToolTab>('editor');
  const [isBoardFullscreen, setIsBoardFullscreen] = useState(false);
  const [showSawOptions, setShowSawOptions] = useState(false);
  const [focusedLabelPieceId, setFocusedLabelPieceId] = useState<string | null>(null);
  const [qrInitialViewMode, setQrInitialViewMode] = useState<'pieces' | 'retales'>('pieces');
  const [projectTitle, setProjectTitle] = useState('Mueble / Proyecto Despiece');
  const [ordenTrabajoRef, setOrdenTrabajoRef] = useState('OT-2026-DESPIECE');
  const [clientName, setClientName] = useState('Cliente Mostrador');
  const [clientPhone, setClientPhone] = useState('+57 ');
  const [selectedQuoteClientId, setSelectedQuoteClientId] = useState('');

  // Modals & Shop-Floor Mode
  const [showImportModal, setShowImportModal] = useState(false);
  const [showSawMode, setShowSawMode] = useState(false);
  const [showQuotePdfModal, setShowQuotePdfModal] = useState(false);
  const [cutPieceIds, setCutPieceIds] = useState<Set<string>>(() => new Set());

  const handleOpenPieceLabel = (id: string | null) => {
    setQrInitialViewMode('pieces');
    setFocusedLabelPieceId(id);
    setToolTab('labels');
  };

  // Inventory material link
  const [selectedMaterialId, setSelectedMaterialId] = useState<string>('');
  const [customMaterialName, setCustomMaterialName] = useState<string>('MDF 15mm');
  const [materialThicknessMm, setMaterialThicknessMm] = useState<number>(18);

  // Board, Guillotine, Edge Banding & Cost Parameters
  const [sheetWidthMm, setSheetWidthMm] = useState(2440);
  const [sheetHeightMm, setSheetHeightMm] = useState(1830);
  const [kerfMm, setKerfMm] = useState(4);
  const [trimMarginMm, setTrimMarginMm] = useState(0);
  const [umbralRetalUtil, setUmbralRetalUtil] = useState(300);
  const [preferenciaPrimerCorte, setPreferenciaPrimerCorte] =
    useState<PreferenciaPrimerCorte>('auto');
  const [usarRetalesPrimero, setUsarRetalesPrimero] = useState(true);
  const [respectBoardGrain, setRespectBoardGrain] = useState(false);
  const [tapacantosWastePct, setTapacantosWastePct] = useState<number>(
    settings.tapacantosWasteFactorPct ?? 12
  );
  const [assignedOffcutBannerId, setAssignedOffcutBannerId] = useState<string | null>(null);
  const [showGuillotineCuts, setShowGuillotineCuts] = useState(true);
  const [despunteCantoMm, setDespunteCantoMm] = useState(40);
  const [sheetCost, setSheetCost] = useState(145000);
  const [edgeBandPrice045, setEdgeBandPrice045] = useState(2800);
  const [edgeBandPrice2mm, setEdgeBandPrice2mm] = useState(5400);
  const [cuttingPricePerMeter, setCuttingPricePerMeter] = useState(1200);
  const [hardwareCost, setHardwareCost] = useState(45000);
  const [lacquerCost, setLacquerCost] = useState(0);
  const [estLaborHours, setEstLaborHours] = useState(6);
  const [marginPct, setMarginPct] = useState(40);
  const [includeTaxInQuote, setIncludeTaxInQuote] = useState(false);
  const [autoSyncInventoryOnOrder, setAutoSyncInventoryOnOrder] = useState(true);
  const [isApplyingInventory, setIsApplyingInventory] = useState(false);
  const [lastAppliedCut, setLastAppliedCut] = useState<AppliedCutFeedback | null>(null);

  // Sync default carpentry board material once materials load
  useEffect(() => {
    if (!selectedMaterialId && boardMaterials.length > 0) {
      const preferred =
        boardMaterials.find(
          (m) => m.negocioId === 'el_artesano' && m.category === 'Tablero_Carpinteria'
        ) || boardMaterials[0];
      if (preferred) {
        setSelectedMaterialId(preferred.id);
        setCustomMaterialName(preferred.name);
        setSheetWidthMm(Math.max(preferred.sheetWidthMm, preferred.sheetHeightMm));
        setSheetHeightMm(Math.min(preferred.sheetWidthMm, preferred.sheetHeightMm));
        setSheetCost(preferred.unitCost);
        setMaterialThicknessMm(preferred.thicknessMm || 18);
      }
    }
  }, [boardMaterials, selectedMaterialId]);

  // Apply incoming handoff from Carpentry orders or Quoter
  useEffect(() => {
    if (!incomingDespiece) return;
    if (incomingDespiece.projectTitle) setProjectTitle(incomingDespiece.projectTitle);
    if (incomingDespiece.ordenTrabajoRef) setOrdenTrabajoRef(incomingDespiece.ordenTrabajoRef);
    if (incomingDespiece.clientName) setClientName(incomingDespiece.clientName);
    if (incomingDespiece.clientPhone) setClientPhone(incomingDespiece.clientPhone);
    if (incomingDespiece.pieces.length > 0) {
      setPieces(incomingDespiece.pieces);
      setSelectedSheetIdx(0);
    }
    setFocusedLabelPieceId(null);
    setLastAppliedCut(null);
    if (incomingDespiece.targetTab) {
      setToolTab(incomingDespiece.targetTab);
    }
  }, [incomingDespiece]);

  const selectedMaterial: Material | undefined = useMemo(
    () => boardMaterials.find((m) => m.id === selectedMaterialId),
    [boardMaterials, selectedMaterialId]
  );

  const activeMaterialName = selectedMaterial?.name || customMaterialName || 'Tablero Carpintería';

  const handleSelectInventoryMaterial = (matId: string) => {
    setSelectedMaterialId(matId);
    setSelectedSheetIdx(0);
    setLastAppliedCut(null);
    if (!matId) return;
    const mat = boardMaterials.find((m) => m.id === matId);
    if (mat) {
      setCustomMaterialName(mat.name);
      setSheetWidthMm(Math.max(mat.sheetWidthMm, mat.sheetHeightMm));
      setSheetHeightMm(Math.min(mat.sheetWidthMm, mat.sheetHeightMm));
      setSheetCost(mat.unitCost);
      setMaterialThicknessMm(mat.thicknessMm || 18);
      setPieces((prev) =>
        prev.map((p) => ({
          ...p,
          materialName: mat.name,
          thicknessMm: mat.thicknessMm || p.thicknessMm,
        }))
      );
    }
  };

  // Parts list (with differentiated 0.45mm & 2mm edge banding)
  const [pieces, setPieces] = useState<DespiecePiece[]>([
    {
      id: 'dp-1',
      pieceName: 'Laterales Altos',
      materialName: 'Tablero RH Melamina 18 mm (Carpintería)',
      quantity: 2,
      lengthMm: 1002,
      widthMm: 298,
      thicknessMm: 18,
      respectGrain: true,
      edges: { l1: true, l2: false, a1: true, a2: true },
      edgeTypes: { l1: 'grueso_2mm', l2: 'none', a1: 'delgado_045', a2: 'delgado_045' },
    },
    {
      id: 'dp-2',
      pieceName: 'Entrepaños',
      materialName: 'Tablero RH Melamina 18 mm (Carpintería)',
      quantity: 4,
      lengthMm: 568,
      widthMm: 282,
      thicknessMm: 18,
      respectGrain: false,
      edges: { l1: true, l2: false, a1: false, a2: false },
      edgeTypes: { l1: 'delgado_045', l2: 'none', a1: 'none', a2: 'none' },
    },
    {
      id: 'dp-3',
      pieceName: 'Puertas Frontales',
      materialName: 'Tablero RH Melamina 18 mm (Carpintería)',
      quantity: 3,
      lengthMm: 768,
      widthMm: 301,
      thicknessMm: 18,
      respectGrain: true,
      edges: { l1: true, l2: true, a1: true, a2: true },
      edgeTypes: { l1: 'grueso_2mm', l2: 'grueso_2mm', a1: 'grueso_2mm', a2: 'grueso_2mm' },
    },
    {
      id: 'dp-4',
      pieceName: 'Base y Tapa',
      materialName: 'Tablero RH Melamina 18 mm (Carpintería)',
      quantity: 2,
      lengthMm: 902,
      widthMm: 298,
      thicknessMm: 18,
      respectGrain: false,
      edges: { l1: true, l2: false, a1: false, a2: false },
      edgeTypes: { l1: 'grueso_2mm', l2: 'none', a1: 'none', a2: 'none' },
    },
    {
      id: 'dp-5',
      pieceName: 'Zócalos',
      materialName: 'Tablero RH Melamina 18 mm (Carpintería)',
      quantity: 4,
      lengthMm: 526,
      widthMm: 151,
      thicknessMm: 18,
      respectGrain: false,
      edges: { l1: true, l2: false, a1: false, a2: false },
      edgeTypes: { l1: 'delgado_045', l2: 'none', a1: 'none', a2: 'none' },
    },
  ]);

  const [selectedSheetIdx, setSelectedSheetIdx] = useState(0);
  const [zoomScale, setZoomScale] = useState(1);

  // Interactive 2D Board Manual Arrangement State
  interface ManualPieceOverride {
    x: number;
    y: number;
    w: number;
    h: number;
    rotada: boolean;
    sheetIndex: number;
  }

  const [manualOverrides, setManualOverrides] = useState<Record<string, ManualPieceOverride>>({});
  const [selectedPartId, setSelectedPartId] = useState<string | null>(null);
  const [snapEnabled, setSnapEnabled] = useState<boolean>(true);
  const [snapGuides, setSnapGuides] = useState<{ x?: number; y?: number }>({});
  const svgRef = useRef<SVGSVGElement | null>(null);
  const dragStateRef = useRef<{
    partId: string;
    sheetIndex: number;
    w: number;
    h: number;
    rotada: boolean;
    offsetX: number;
    offsetY: number;
    moved: boolean;
  } | null>(null);

  // Compatible warehouse offcuts available for smart prioritization
  const compatibleWarehouseOffcuts = useMemo<RetalDisponibleInput[]>(() => {
    const activeThick = selectedMaterial?.thicknessMm || materialThicknessMm;
    const matNorm = activeMaterialName.toLowerCase();
    return offcuts
      .filter((o) => {
        if (o.negocioId !== 'el_artesano' || o.status !== 'disponible') return false;
        if (selectedMaterial && o.materialId === selectedMaterial.id) return true;
        const sameThickness = Math.abs((o.thicknessMm || 0) - activeThick) <= 1;
        const nameMatch =
          o.materialName.toLowerCase().includes(matNorm.slice(0, 8)) ||
          matNorm.includes(o.materialName.toLowerCase().slice(0, 8));
        return sameThickness && nameMatch;
      })
      .map((o) => ({
        id: o.id,
        materialName: o.materialName,
        thicknessMm: o.thicknessMm,
        largoMm: Math.max(o.widthMm, o.heightMm),
        anchoMm: Math.min(o.widthMm, o.heightMm),
        locationShelf: o.locationShelf,
      }));
  }, [offcuts, selectedMaterial, materialThicknessMm, activeMaterialName]);

  // Reset manual overrides when core board geometry, offcut mode, or piece list changes structurally
  const pieceStructureSignature = useMemo(
    () =>
      pieces
        .map((p) => `${p.id}:${p.quantity}:${p.lengthMm}x${p.widthMm}:${p.respectGrain}`)
        .join('|') +
      `|${sheetWidthMm}x${sheetHeightMm}|${trimMarginMm}|${kerfMm}|${preferenciaPrimerCorte}|${usarRetalesPrimero}|${respectBoardGrain}|${compatibleWarehouseOffcuts
        .map((r) => r.id)
        .join(',')}`,
    [
      pieces,
      sheetWidthMm,
      sheetHeightMm,
      trimMarginMm,
      kerfMm,
      preferenciaPrimerCorte,
      usarRetalesPrimero,
      respectBoardGrain,
      compatibleWarehouseOffcuts,
    ]
  );

  useEffect(() => {
    setManualOverrides({});
    setSelectedPartId(null);
    setSnapGuides({});
  }, [pieceStructureSignature]);

  // Base 2D Through-Guillotine Optimizer with Smart Offcut Prioritization
  const baseReporte = useMemo(() => {
    const motor = new OptimizadorCorteTableros({
      largoTablero: sheetWidthMm,
      anchoTablero: sheetHeightMm,
      material: activeMaterialName,
      kerf: kerfMm,
      trimMarginMm,
      umbralRetalUtil,
      preferenciaPrimerCorte,
      usarRetalesPrimero,
      retalesDisponibles: compatibleWarehouseOffcuts,
      despunteCantoMm,
      costoLamNuevo: sheetCost,
      bloquearVetaTablero: respectBoardGrain,
    });
    const inputs = OptimizadorCorteTableros.fromDespiecePieces(pieces);
    return motor.ejecutarOptimizacion(inputs, ordenTrabajoRef.trim() || 'OT-MANUAL');
  }, [
    pieces,
    sheetWidthMm,
    sheetHeightMm,
    activeMaterialName,
    kerfMm,
    trimMarginMm,
    umbralRetalUtil,
    preferenciaPrimerCorte,
    usarRetalesPrimero,
    compatibleWarehouseOffcuts,
    despunteCantoMm,
    sheetCost,
    respectBoardGrain,
    ordenTrabajoRef,
  ]);

  const hasManualEdits = Object.keys(manualOverrides).length > 0;

  // Apply manual piece positions/rotations/sheet transfers on top of baseReporte + recalculate retales live
  const reporte = useMemo(() => {
    if (!hasManualEdits) return baseReporte;

    const maxOverrideSheet = Object.values(manualOverrides).reduce(
      (max, ov) => Math.max(max, ov.sheetIndex),
      Math.max(0, baseReporte.tableros.length - 1)
    );

    const sheetBuckets: PiezaColocada[][] = Array.from({ length: maxOverrideSheet + 1 }, () => []);
    const dirtySheets = new Set<number>();

    baseReporte.tableros.forEach((tab) => {
      tab.piezasColocadas.forEach((pt) => {
        const ov = manualOverrides[pt.id];
        if (ov) {
          dirtySheets.add(tab.sheetIndex);
          dirtySheets.add(ov.sheetIndex);
          sheetBuckets[ov.sheetIndex].push({
            ...pt,
            x: ov.x,
            y: ov.y,
            w: ov.w,
            h: ov.h,
            rotada: ov.rotada,
          });
        } else {
          sheetBuckets[tab.sheetIndex].push(pt);
        }
      });
    });

    const allRetales: RetalUtilGenerado[] = [];
    let areaUsadaTotal = 0;
    let areaRetalesTotal = 0;
    let areaTotalConsumida = 0;
    let largoCorteTotal = 0;

    const tableros = sheetBuckets
      .map((bucket, idx) => {
        const baseTab = baseReporte.tableros[idx];
        const wMm = baseTab ? baseTab.widthMm : sheetWidthMm;
        const hMm = baseTab ? baseTab.heightMm : sheetHeightMm;
        const origen = baseTab ? baseTab.origen : ('lamina_nueva' as const);
        const tabTrim = origen === 'retal_bodega' ? 0 : trimMarginMm;
        const areaTableroMm2 = wMm * hMm;
        const isDirty = dirtySheets.has(idx) || !baseTab;

        const retalesUtiles = isDirty
          ? recalcularRetalesEnTableroManual(
              bucket,
              wMm,
              hMm,
              tabTrim,
              kerfMm,
              umbralRetalUtil,
              activeMaterialName,
              idx + 1
            )
          : baseTab.retalesUtiles;

        const areaUsadaMm2 = bucket.reduce((s, p) => s + p.w * p.h, 0);
        const areaRetalesMm2 = retalesUtiles.reduce((s, r) => s + r.largoMm * r.anchoMm, 0);
        const largoCorteMm = isDirty
          ? bucket.reduce((s, p) => s + p.w + p.h, 0)
          : baseTab.largoCorteMm;
        const areaDesperdicioMm2 = Math.max(0, areaTableroMm2 - areaUsadaMm2 - areaRetalesMm2);

        return {
          numero: idx + 1,
          sheetIndex: idx,
          origen,
          retalOrigenId: baseTab?.retalOrigenId,
          ubicacionEstante: baseTab?.ubicacionEstante,
          widthMm: wMm,
          heightMm: hMm,
          piezasColocadas: bucket,
          cortesGuillotina: isDirty ? [] : baseTab.cortesGuillotina,
          retalesUtiles,
          desperdicioRects: isDirty ? [] : baseTab.desperdicioRects,
          areaUsadaMm2,
          areaRetalesMm2,
          areaDesperdicioMm2,
          largoCorteMm,
          aprovechamientoPct: areaTableroMm2 > 0 ? (areaUsadaMm2 / areaTableroMm2) * 100 : 0,
        };
      })
      .filter((t) => t.piezasColocadas.length > 0 || t.sheetIndex === selectedSheetIdx);

    tableros.forEach((t) => {
      t.retalesUtiles.forEach((r) => allRetales.push(r));
      areaUsadaTotal += t.areaUsadaMm2;
      areaRetalesTotal += t.areaRetalesMm2;
      areaTotalConsumida += t.widthMm * t.heightMm;
      largoCorteTotal += t.largoCorteMm;
    });

    const laminasNuevasConsumidas = tableros.filter((t) => t.origen === 'lamina_nueva').length;
    const retalesUsados = tableros.filter((t) => t.origen === 'retal_bodega');
    const porcentajeAprovechamiento =
      areaTotalConsumida > 0
        ? Number(((areaUsadaTotal / areaTotalConsumida) * 100).toFixed(2))
        : 0;
    const porcentajeRetalRecuperable =
      areaTotalConsumida > 0
        ? Number(((areaRetalesTotal / areaTotalConsumida) * 100).toFixed(2))
        : 0;

    return {
      ...baseReporte,
      tablerosConsumidos: tableros.length,
      laminasNuevasConsumidas,
      retalesReutilizadosCount: retalesUsados.length,
      retalesConsumidosIds: retalesUsados
        .map((t) => t.retalOrigenId)
        .filter((id): id is string => Boolean(id)),
      porcentajeAprovechamiento,
      porcentajeRetalRecuperable,
      porcentajeDesperdicio: Number(
        Math.max(0, 100 - porcentajeAprovechamiento - porcentajeRetalRecuperable).toFixed(2)
      ),
      metrosCorteLineal: Number((largoCorteTotal / 1000).toFixed(2)),
      areaRetalesTotalM2: Number((areaRetalesTotal / 1_000_000).toFixed(2)),
      retalesGenerados: allRetales,
      tableros,
    };
  }, [
    baseReporte,
    hasManualEdits,
    manualOverrides,
    sheetWidthMm,
    sheetHeightMm,
    trimMarginMm,
    kerfMm,
    umbralRetalUtil,
    activeMaterialName,
    selectedSheetIdx,
  ]);

  // Exact Cost Calculation (only new sheets billed + separated 0.45mm / 2mm edge banding w/ despunte + waste factor + saw cutting)
  const tapacantoMultiplier = 1 + Math.max(0, tapacantosWastePct) / 100;
  const tapacanto045ConDesperdicio = Number((reporte.metrosTapacanto045 * tapacantoMultiplier).toFixed(2));
  const tapacanto2mmConDesperdicio = Number((reporte.metrosTapacanto2mm * tapacantoMultiplier).toFixed(2));

  const costs = useMemo(() => {
    const boardsSubtotal = reporte.laminasNuevasConsumidas * sheetCost;
    const edging045Subtotal = Math.round(tapacanto045ConDesperdicio * edgeBandPrice045);
    const edging2mmSubtotal = Math.round(tapacanto2mmConDesperdicio * edgeBandPrice2mm);
    const edgingSubtotal = edging045Subtotal + edging2mmSubtotal;
    const cuttingSubtotal = Math.round(reporte.metrosCorteLineal * cuttingPricePerMeter);
    const laborSubtotal = Math.round(
      estLaborHours * (settings.defaultCarpenterHourlyRate || 28000)
    );
    const baseCost =
      boardsSubtotal + edgingSubtotal + cuttingSubtotal + hardwareCost + lacquerCost + laborSubtotal;
    const subtotalBeforeTax = Math.round(baseCost * (1 + marginPct / 100));
    const taxRate = includeTaxInQuote ? settings.defaultTaxRate || 19 : 0;
    const taxAmount = Math.round(subtotalBeforeTax * (taxRate / 100));
    const suggestedPrice = roundUp500COP(subtotalBeforeTax + taxAmount);
    return {
      boardsSubtotal,
      edging045Subtotal,
      edging2mmSubtotal,
      edgingSubtotal,
      cuttingSubtotal,
      hardwareCost,
      lacquerCost,
      laborSubtotal,
      baseCost,
      marginPct,
      subtotalBeforeTax,
      taxAmount,
      suggestedPrice,
    };
  }, [
    reporte.laminasNuevasConsumidas,
    tapacanto045ConDesperdicio,
    tapacanto2mmConDesperdicio,
    reporte.metrosCorteLineal,
    sheetCost,
    edgeBandPrice045,
    edgeBandPrice2mm,
    cuttingPricePerMeter,
    hardwareCost,
    lacquerCost,
    estLaborHours,
    marginPct,
    includeTaxInQuote,
    settings.defaultCarpenterHourlyRate,
    settings.defaultTaxRate,
  ]);

  const activeSheet =
    reporte.tableros.find((t) => t.sheetIndex === selectedSheetIdx) || reporte.tableros[0];
  const nextNewSheetIndex =
    reporte.tableros.reduce((max, t) => Math.max(max, t.sheetIndex), -1) + 1;
  const activeBoardW = activeSheet?.widthMm ?? sheetWidthMm;
  const activeBoardH = activeSheet?.heightMm ?? sheetHeightMm;
  const activeTrimMm = activeSheet?.origen === 'retal_bodega' ? 0 : trimMarginMm;

  // Active Offcut Bank Matching for current sheet bounding box (respects Grain Lock!)
  const activeSheetRequiredCm = useMemo(() => {
    if (!activeSheet || activeSheet.piezasColocadas.length === 0) return null;
    const maxX = Math.max(...activeSheet.piezasColocadas.map((p) => p.x + p.w));
    const maxY = Math.max(...activeSheet.piezasColocadas.map((p) => p.y + p.h));
    return {
      widthCm: Number((maxX / 10).toFixed(1)),
      heightCm: Number((maxY / 10).toFixed(1)),
    };
  }, [activeSheet]);

  const matchingCarpentryOffcut = useMemo(() => {
    if (!activeSheetRequiredCm || activeSheet?.origen === 'retal_bodega') return null;
    const reqWMm = activeSheetRequiredCm.widthCm * 10;
    const reqHMm = activeSheetRequiredCm.heightCm * 10;
    const candidates = offcuts
      .filter((o) => o.status === 'disponible' && o.negocioId === 'el_artesano')
      .filter((o) => {
        const fitsNormal = o.widthMm >= reqWMm && o.heightMm >= reqHMm;
        const fitsRotated = !respectBoardGrain && o.widthMm >= reqHMm && o.heightMm >= reqWMm;
        return fitsNormal || fitsRotated;
      })
      .sort((a, b) => a.widthMm * a.heightMm - b.widthMm * b.heightMm);
    return candidates[0] || null;
  }, [offcuts, activeSheetRequiredCm, activeSheet, respectBoardGrain]);

  const handleAssignCarpentryOffcut = async () => {
    if (!matchingCarpentryOffcut || !activeSheetRequiredCm) return;
    await assignOffcutToProduction({
      offcutId: matchingCarpentryOffcut.id,
      usedWidthMm: Math.round(activeSheetRequiredCm.widthCm * 10),
      usedHeightMm: Math.round(activeSheetRequiredCm.heightCm * 10),
      contextLabel: `Despiece 2D · ${ordenTrabajoRef} (${projectTitle})`,
    });
    setAssignedOffcutBannerId(matchingCarpentryOffcut.id);
  };

  const allSheetsCollisionInfo = useMemo(() => {
    const bySheetIndex = new Map<number, Set<string>>();
    const affectedSheetNumbers: number[] = [];
    let totalCollidingPieces = 0;

    reporte.tableros.forEach((tab) => {
      const cols = detectarColisionesPiezas(tab.piezasColocadas, kerfMm);
      bySheetIndex.set(tab.sheetIndex, cols);
      if (cols.size > 0) {
        totalCollidingPieces += cols.size;
        affectedSheetNumbers.push(tab.numero);
      }
    });

    return {
      bySheetIndex,
      affectedSheetNumbers,
      totalCollidingPieces,
      hasAnyCollision: totalCollidingPieces > 0,
    };
  }, [reporte.tableros, kerfMm]);

  const collidingPartIds = useMemo(
    () =>
      activeSheet
        ? allSheetsCollisionInfo.bySheetIndex.get(activeSheet.sheetIndex) || new Set<string>()
        : new Set<string>(),
    [activeSheet, allSheetsCollisionInfo]
  );

  // Al cambiar parámetros globales de corte/orientación/veta, restaurar acomodo automático limpio (0 colisiones)
  useEffect(() => {
    setManualOverrides({});
    setSelectedPartId(null);
  }, [
    preferenciaPrimerCorte,
    respectBoardGrain,
    usarRetalesPrimero,
    sheetWidthMm,
    sheetHeightMm,
    kerfMm,
    trimMarginMm,
  ]);

  const selectedPart = useMemo(
    () =>
      activeSheet && selectedPartId
        ? activeSheet.piezasColocadas.find((p) => p.id === selectedPartId) || null
        : null,
    [activeSheet, selectedPartId]
  );

  const clientToBoardMm = (clientX: number, clientY: number) => {
    const svg = svgRef.current;
    if (!svg || !activeSheet) return { x: 0, y: 0 };
    const rect = svg.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return { x: 0, y: 0 };
    return {
      x: ((clientX - rect.left) / rect.width) * activeSheet.widthMm,
      y: ((clientY - rect.top) / rect.height) * activeSheet.heightMm,
    };
  };

  const clampPosition = (
    x: number,
    y: number,
    w: number,
    h: number,
    boardW = activeBoardW,
    boardH = activeBoardH,
    trim = activeTrimMm
  ) => {
    const minX = trim;
    const minY = trim;
    const maxX = Math.max(minX, boardW - trim - w);
    const maxY = Math.max(minY, boardH - trim - h);
    return {
      x: Math.round(Math.max(minX, Math.min(maxX, x))),
      y: Math.round(Math.max(minY, Math.min(maxY, y))),
    };
  };

  const handlePiecePointerDown = (e: React.PointerEvent<SVGGElement>, pt: PiezaColocada) => {
    e.stopPropagation();
    if (!activeSheet) return;
    setSelectedPartId(pt.id);
    const pos = clientToBoardMm(e.clientX, e.clientY);
    dragStateRef.current = {
      partId: pt.id,
      sheetIndex: activeSheet.sheetIndex,
      w: pt.w,
      h: pt.h,
      rotada: pt.rotada,
      offsetX: pos.x - pt.x,
      offsetY: pos.y - pt.y,
      moved: false,
    };
    svgRef.current?.setPointerCapture?.(e.pointerId);
  };

  const handleBoardPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const drag = dragStateRef.current;
    if (!drag || !activeSheet) return;
    const pos = clientToBoardMm(e.clientX, e.clientY);
    let nextX = pos.x - drag.offsetX;
    let nextY = pos.y - drag.offsetY;
    let guideX: number | undefined;
    let guideY: number | undefined;

    if (snapEnabled) {
      const SNAP = 28;
      const xCandidates: Array<{ target: number; guide: number }> = [
        { target: activeTrimMm, guide: activeTrimMm },
        { target: activeBoardW - activeTrimMm - drag.w, guide: activeBoardW - activeTrimMm },
      ];
      const yCandidates: Array<{ target: number; guide: number }> = [
        { target: activeTrimMm, guide: activeTrimMm },
        { target: activeBoardH - activeTrimMm - drag.h, guide: activeBoardH - activeTrimMm },
      ];

      activeSheet.piezasColocadas.forEach((other) => {
        if (other.id === drag.partId) return;
        xCandidates.push(
          { target: other.x + other.w + kerfMm, guide: other.x + other.w + kerfMm },
          { target: other.x - drag.w - kerfMm, guide: other.x - kerfMm },
          { target: other.x, guide: other.x },
          { target: other.x + other.w - drag.w, guide: other.x + other.w }
        );
        yCandidates.push(
          { target: other.y + other.h + kerfMm, guide: other.y + other.h + kerfMm },
          { target: other.y - drag.h - kerfMm, guide: other.y - kerfMm },
          { target: other.y, guide: other.y },
          { target: other.y + other.h - drag.h, guide: other.y + other.h }
        );
      });

      let bestDx = SNAP + 1;
      for (const c of xCandidates) {
        const d = Math.abs(nextX - c.target);
        if (d < bestDx) {
          bestDx = d;
          nextX = c.target;
          guideX = c.guide;
        }
      }
      let bestDy = SNAP + 1;
      for (const c of yCandidates) {
        const d = Math.abs(nextY - c.target);
        if (d < bestDy) {
          bestDy = d;
          nextY = c.target;
          guideY = c.guide;
        }
      }
    }

    const clamped = clampPosition(nextX, nextY, drag.w, drag.h);
    drag.moved = true;
    setSnapGuides({ x: guideX, y: guideY });
    setManualOverrides((prev) => ({
      ...prev,
      [drag.partId]: {
        x: clamped.x,
        y: clamped.y,
        w: drag.w,
        h: drag.h,
        rotada: drag.rotada,
        sheetIndex: drag.sheetIndex,
      },
    }));
  };

  const handleBoardPointerUp = (e: React.PointerEvent<SVGSVGElement>) => {
    if (dragStateRef.current) {
      svgRef.current?.releasePointerCapture?.(e.pointerId);
      dragStateRef.current = null;
      setSnapGuides({});
    }
  };

  const handleRotateSelectedPart = () => {
    if (!selectedPart || !activeSheet) return;
    if (respectBoardGrain) {
      showToast(
        'Bloqueo de Veta activo: desactiva "Respetar Veta (No rotar 90°)" si el tablero es color liso.',
        'warning'
      );
      return;
    }
    const usableW = Math.max(100, activeBoardW - activeTrimMm * 2);
    const usableH = Math.max(100, activeBoardH - activeTrimMm * 2);
    const nextW = selectedPart.h;
    const nextH = selectedPart.w;
    if (nextW > usableW || nextH > usableH) {
      showToast('La pieza rotada excede las dimensiones útiles del tablero actual.', 'warning');
      return;
    }
    if (selectedPart.vetaFija) {
      showToast('Aviso: esta pieza tenía veta fija; verifica el sentido de la fibra al girar.', 'warning');
    }
    const clamped = clampPosition(selectedPart.x, selectedPart.y, nextW, nextH);
    setManualOverrides((prev) => ({
      ...prev,
      [selectedPart.id]: {
        x: clamped.x,
        y: clamped.y,
        w: nextW,
        h: nextH,
        rotada: !selectedPart.rotada,
        sheetIndex: activeSheet.sheetIndex,
      },
    }));
  };

  const handleNudgeSelectedPart = (nextX: number, nextY: number) => {
    if (!selectedPart || !activeSheet) return;
    const clamped = clampPosition(nextX, nextY, selectedPart.w, selectedPart.h);
    setManualOverrides((prev) => ({
      ...prev,
      [selectedPart.id]: {
        x: clamped.x,
        y: clamped.y,
        w: selectedPart.w,
        h: selectedPart.h,
        rotada: selectedPart.rotada,
        sheetIndex: activeSheet.sheetIndex,
      },
    }));
  };

  const handleMoveSelectedPartToSheet = (targetSheetIndex: number) => {
    if (!selectedPart) return;
    const targetSheet = reporte.tableros.find((t) => t.sheetIndex === targetSheetIndex);
    const tW = targetSheet?.widthMm ?? sheetWidthMm;
    const tH = targetSheet?.heightMm ?? sheetHeightMm;
    const tTrim = targetSheet?.origen === 'retal_bodega' ? 0 : trimMarginMm;
    const clamped = clampPosition(tTrim, tTrim, selectedPart.w, selectedPart.h, tW, tH, tTrim);
    setManualOverrides((prev) => ({
      ...prev,
      [selectedPart.id]: {
        x: clamped.x,
        y: clamped.y,
        w: selectedPart.w,
        h: selectedPart.h,
        rotada: selectedPart.rotada,
        sheetIndex: targetSheetIndex,
      },
    }));
    setSelectedSheetIdx(targetSheetIndex);
  };

  const handleToggleCutPiece = (pieceUnitId: string) => {
    setCutPieceIds((prev) => {
      const next = new Set(prev);
      if (next.has(pieceUnitId)) next.delete(pieceUnitId);
      else next.add(pieceUnitId);
      return next;
    });
  };

  const handleMarkSheetAllCut = (pieceUnitIds: string[], markCut: boolean) => {
    setCutPieceIds((prev) => {
      const next = new Set(prev);
      pieceUnitIds.forEach((id) => {
        if (markCut) next.add(id);
        else next.delete(id);
      });
      return next;
    });
  };

  const stockInsufficient =
    selectedMaterial !== undefined && selectedMaterial.stockQty < reporte.laminasNuevasConsumidas;

  const handleLoadMdfExample = () => {
    const mdfMat = boardMaterials.find(
      (m) => m.name.toLowerCase().includes('mdf 15') || m.thicknessMm === 15
    );
    if (mdfMat) {
      setSelectedMaterialId(mdfMat.id);
      setCustomMaterialName(mdfMat.name);
      setSheetCost(mdfMat.unitCost);
      setMaterialThicknessMm(mdfMat.thicknessMm || 15);
    } else {
      setSelectedMaterialId('');
      setCustomMaterialName('MDF 15mm');
      setSheetCost(85000);
      setMaterialThicknessMm(15);
    }
    setProjectTitle('Mueble Modular MDF 15mm');
    setOrdenTrabajoRef('OT-2026-MUEBLE-01');
    setSheetWidthMm(2440);
    setSheetHeightMm(1830);
    setKerfMm(4);
    setTrimMarginMm(0);
    setUmbralRetalUtil(300);
    setPieces(
      EJEMPLO_MDF_15MM_PIEZAS.map((p) => ({
        ...p,
        materialName: mdfMat?.name || 'MDF 15mm',
      }))
    );
    setSelectedSheetIdx(0);
    setLastAppliedCut(null);
    setToolTab('editor');
    showToast('Ejemplo MDF 15mm (2440×1830mm · kerf 4mm · retal ≥300mm) cargado.', 'info');
  };

  const handleImportedPieces = (imported: DespiecePiece[], mode: 'replace' | 'append') => {
    if (mode === 'replace') {
      setPieces(imported);
    } else {
      setPieces((prev) => [...prev, ...imported]);
    }
    setSelectedSheetIdx(0);
    setLastAppliedCut(null);
    setCutPieceIds(new Set());
    setToolTab('editor');
    showToast(
      `${imported.length} tipo(s) de pieza importados (${
        mode === 'replace' ? 'lista reemplazada' : 'agregados a la lista'
      }).`,
      'success'
    );
  };

  const handleSaveSingleRetal = async (retal: RetalUtilGenerado) => {
    await addOffcut({
      materialId: selectedMaterial?.id || 'despiece-retal',
      materialName: activeMaterialName,
      category: selectedMaterial?.category || 'Tablero_Carpinteria',
      negocioId: 'el_artesano',
      thicknessMm: selectedMaterial?.thicknessMm || materialThicknessMm,
      widthMm: Math.round(retal.largoMm),
      heightMm: Math.round(retal.anchoMm),
      locationShelf: 'Bodega El Artesano · Rack Retales',
      status: 'disponible',
      notes: `${ordenTrabajoRef || projectTitle} · Tablero #${retal.tableroNumero} · ${retal.areaM2.toFixed(2)} m²`,
    });
  };

  const handleRegisterAllRetalesOnly = async () => {
    if (reporte.retalesGenerados.length === 0) {
      showToast('No hay retales útiles sobre el umbral configurado.', 'info');
      return;
    }
    setIsApplyingInventory(true);
    try {
      await applyBoardCutToInventory({
        materialId: selectedMaterial?.id,
        materialName: activeMaterialName,
        thicknessMm: selectedMaterial?.thicknessMm || materialThicknessMm,
        boardsConsumed: 0,
        retales: reporte.retalesGenerados.map((r) => ({
          largoMm: r.largoMm,
          anchoMm: r.anchoMm,
          tableroNumero: r.tableroNumero,
          areaM2: r.areaM2,
        })),
        ordenTrabajoRef: ordenTrabajoRef.trim() || projectTitle,
      });
    } finally {
      setIsApplyingInventory(false);
    }
  };

  const handleExecuteCutAndSyncInventory = async () => {
    if (reporte.tablerosConsumidos === 0) {
      showToast('Agrega al menos una pieza válida antes de ejecutar el corte.', 'warning');
      return;
    }
    if (allSheetsCollisionInfo.hasAnyCollision) {
      showToast(
        `Corte bloqueado: hay ${allSheetsCollisionInfo.totalCollidingPieces} piezas superpuestas en Tablero(s) #${allSheetsCollisionInfo.affectedSheetNumbers.join(', #')}. Usa "Auto-acomodar" o sepáralas primero.`,
        'error'
      );
      return;
    }
    setIsApplyingInventory(true);
    try {
      const refLabel = ordenTrabajoRef.trim() || projectTitle.trim() || 'OT-DESPIECE';
      const res = await applyBoardCutToInventory({
        materialId: selectedMaterial?.id,
        materialName: activeMaterialName,
        thicknessMm: selectedMaterial?.thicknessMm || materialThicknessMm,
        boardsConsumed: reporte.laminasNuevasConsumidas,
        consumedOffcutIds: reporte.retalesConsumidosIds,
        retales: reporte.retalesGenerados.map((r) => ({
          largoMm: r.largoMm,
          anchoMm: r.anchoMm,
          tableroNumero: r.tableroNumero,
          areaM2: r.areaM2,
        })),
        ordenTrabajoRef: refLabel,
      });
      setLastAppliedCut({
        timestamp: new Date().toLocaleTimeString('es-CO', {
          hour: '2-digit',
          minute: '2-digit',
        }),
        ordenRef: refLabel,
        materialName: res.materialName,
        previousStock: res.previousStock,
        newStock: res.newStock,
        stockInsufficient: res.stockInsufficient,
        boardsDeducted: res.boardsDeducted,
        retalesReutilizadosCount: res.retalesReutilizadosCount,
        retalesAddedCount: res.retalesAddedCount,
      });
    } finally {
      setIsApplyingInventory(false);
    }
  };

  const buildDespiecePayload = (): CarpentryDespiece => ({
    source: 'sketchcut',
    pieces,
    cutPieceIds: Array.from(cutPieceIds),
    componentsCost: {
      woodAndBoards: costs.boardsSubtotal + costs.edgingSubtotal + costs.cuttingSubtotal,
      hardware: hardwareCost,
      lacquerAndFinish: lacquerCost,
      estimatedLaborHours: estLaborHours,
      laborHourlyRate: settings.defaultCarpenterHourlyRate || 28000,
      marginPercent: marginPct,
      suggestedTotal: costs.suggestedPrice,
    },
    notes: `${reporte.laminasNuevasConsumidas} lám. nueva(s) + ${reporte.retalesReutilizadosCount} retal(es) ${activeMaterialName} (${sheetWidthMm}×${sheetHeightMm}mm, kerf ${kerfMm}mm) · 0.45mm: ${reporte.metrosTapacanto045.toFixed(
      1
    )}m · 2mm: ${reporte.metrosTapacanto2mm.toFixed(1)}m (+${despunteCantoMm}mm despunte) · ${reporte.porcentajeAprovechamiento.toFixed(1)}% uso`,
  });

  const handleSendToOrder = async () => {
    if (allSheetsCollisionInfo.hasAnyCollision) {
      showToast(
        `Orden bloqueada: corrige la superposición en Tablero(s) #${allSheetsCollisionInfo.affectedSheetNumbers.join(', #')} antes de enviar a producción.`,
        'error'
      );
      return;
    }
    const promiseDate = getColombiaDateOffsetIso(4);
    const { deposit } = splitDepositAndBalance(costs.suggestedPrice, 50);
    const createdOrder = await createDirectOrder({
      negocioResponsable: 'el_artesano',
      clientName: clientName.trim() || 'Cliente Mostrador',
      clientPhone: clientPhone.trim() || '+57',
      title: projectTitle.trim() || 'Proyecto Despiece Carpintería',
      materialSpecs: `${reporte.laminasNuevasConsumidas} lám. nueva(s) + ${reporte.retalesReutilizadosCount} retal(es) ${activeMaterialName} · ${pieces.length} tipos de pieza`,
      description: `Despiece guillotina (${reporte.porcentajeAprovechamiento.toFixed(
        1
      )}% uso, 0.45mm: ${reporte.metrosTapacanto045}m, 2mm: ${reporte.metrosTapacanto2mm}m): ${pieces
        .map((p) => `${p.quantity}× ${p.pieceName} (${p.lengthMm}×${p.widthMm}mm)`)
        .join(', ')}`,
      quantity: 1,
      totalAmount: costs.suggestedPrice,
      depositPaid: deposit,
      promiseDate,
      promiseTime: '17:00',
      priority: 'normal',
      carpentryDespiece: buildDespiecePayload(),
    });

    if (autoSyncInventoryOnOrder && reporte.tablerosConsumidos > 0) {
      await applyBoardCutToInventory({
        materialId: selectedMaterial?.id,
        materialName: activeMaterialName,
        thicknessMm: selectedMaterial?.thicknessMm || materialThicknessMm,
        boardsConsumed: reporte.laminasNuevasConsumidas,
        consumedOffcutIds: reporte.retalesConsumidosIds,
        retales: reporte.retalesGenerados.map((r) => ({
          largoMm: r.largoMm,
          anchoMm: r.anchoMm,
          tableroNumero: r.tableroNumero,
          areaM2: r.areaM2,
        })),
        ordenTrabajoRef: createdOrder.orderNumber || ordenTrabajoRef || projectTitle,
      });
    }

    if (onOrderCreated) onOrderCreated();
  };

  const handleSaveAsQuoteFromModal = async (
    targetClientName: string,
    targetClientPhone: string,
    deliveryDays: number,
    notes: string
  ) => {
    const today = getColombiaDateIso();
    const future = getColombiaDateOffsetIso(15);
    const promiseDate = getColombiaDateOffsetIso(deliveryDays);
    await saveQuote({
      origen: 'mostrador',
      negocioResponsable: 'el_artesano',
      clientId: selectedQuoteClientId || 'cli-mostrador',
      clientName: targetClientName.trim() || 'Cliente Mostrador',
      clientPhone: targetClientPhone.trim() || '+57',
      clientEmail: '',
      title: projectTitle.trim() || 'Cotización Despiece Carpintería',
      date: today,
      validUntil: future,
      promiseDate,
      promiseTime: '17:00',
      items: [
        {
          id: `desp-${Date.now()}`,
          description: `${projectTitle} (${reporte.laminasNuevasConsumidas} lám. + ${reporte.retalesReutilizadosCount} retales ${activeMaterialName} · 0.45mm: ${reporte.metrosTapacanto045}m · 2mm: ${reporte.metrosTapacanto2mm}m)`,
          materialName: activeMaterialName,
          thicknessMm: selectedMaterial?.thicknessMm || materialThicknessMm,
          operation: 'carpinteria_medida',
          widthMm: sheetWidthMm,
          heightMm: sheetHeightMm,
          quantity: 1,
          perimeterMeters: reporte.metrosCorteLineal,
          estimatedMinutes: estLaborHours * 60,
          materialCost:
            costs.boardsSubtotal +
            costs.edgingSubtotal +
            costs.cuttingSubtotal +
            hardwareCost +
            lacquerCost,
          machineCost: costs.laborSubtotal,
          unitPrice: costs.subtotalBeforeTax,
          subtotal: costs.subtotalBeforeTax,
        },
      ],
      carpentryDespiece: buildDespiecePayload(),
      setupFee: 0,
      designFee: 0,
      wasteMarginPercent: Math.max(0, Math.round(reporte.porcentajeDesperdicio)),
      profitMarginPercent: marginPct,
      discountPercent: 0,
      subtotal: costs.subtotalBeforeTax,
      taxPercent: includeTaxInQuote ? settings.defaultTaxRate || 19 : 0,
      taxAmount: costs.taxAmount,
      total: costs.suggestedPrice,
      depositRequiredPercent: 50,
      notes,
      status: 'enviada',
      estimatedDays: deliveryDays,
    });
  };

  const artesanoOffcuts = useMemo(
    () => offcuts.filter((o) => o.negocioId === 'el_artesano' && o.status === 'disponible'),
    [offcuts]
  );

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 no-print">
        {!compactHeader ? (
          <div>
            <h1 className="text-xl sm:text-2xl lg:text-3xl font-black text-slate-900 tracking-tight">
              Despiece 2D &amp; Retales
            </h1>
            <p className="hidden sm:block text-xs text-slate-500 mt-0.5">
              El Taller del Artesano · Cortes guillotina pasantes, Modo Sierra y cantos 0.45mm/2mm
            </p>
          </div>
        ) : (
          <div className="text-xs text-slate-500">
            Guillotina pasante · Retales primero ({compatibleWarehouseOffcuts.length} compatibles)
          </div>
        )}

        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={() => setShowSawMode(true)}
            disabled={reporte.tableros.length === 0}
            className="px-3 sm:px-4 py-2 bg-slate-900 hover:bg-black disabled:opacity-50 text-white font-extrabold text-xs rounded-xl flex items-center gap-1.5 shadow-sm whitespace-nowrap"
          >
            <Scissors className="w-4 h-4 text-amber-400" />
            <span>Modo Sierra</span>
          </button>

          <button
            type="button"
            onClick={() => setShowImportModal(true)}
            className="px-3 py-2 bg-white border border-slate-200 hover:border-[#179BAE] text-slate-800 font-bold text-xs rounded-xl flex items-center gap-1.5 whitespace-nowrap"
          >
            <FileSpreadsheet className="w-4 h-4 text-[#179BAE]" />
            <span className="hidden sm:inline">Importar Excel / SketchUp</span>
            <span className="sm:hidden">Importar</span>
          </button>

          {showDespiecePrices && (
            <>
              <button
                type="button"
                onClick={() => setShowQuotePdfModal(true)}
                className="px-3 py-2 bg-white border border-slate-200 hover:border-[#179BAE] text-slate-800 font-bold text-xs rounded-xl flex items-center gap-1.5 whitespace-nowrap"
              >
                <FileText className="w-4 h-4 text-[#0F828F]" />
                <span>PDF</span>
              </button>

              <button
                type="button"
                disabled={allSheetsCollisionInfo.hasAnyCollision}
                onClick={handleSendToOrder}
                title={
                  allSheetsCollisionInfo.hasAnyCollision
                    ? 'Corrige las piezas superpuestas antes de crear la orden'
                    : 'Enviar despiece a orden de trabajo'
                }
                className="px-3 sm:px-4 py-2 bg-[#179BAE] hover:bg-[#138495] disabled:bg-slate-300 disabled:cursor-not-allowed text-white font-bold text-xs rounded-xl flex items-center gap-1.5 shadow-sm whitespace-nowrap"
              >
                <ArrowRightCircle className="w-4 h-4" />
                <span>Crear Orden</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Main Shell */}
      <div className="bg-white rounded-3xl border border-slate-200 shadow-xs overflow-hidden flex flex-col lg:flex-row min-h-[660px] print-unclipped">
        {/* Left Tool Strip */}
        <div className="lg:w-20 bg-slate-50 border-b lg:border-b-0 lg:border-r border-slate-200 flex lg:flex-col items-center p-2 gap-1.5 shrink-0 no-print overflow-x-auto">
          {([
            { id: 'editor', label: 'Plano 2D', icon: LayoutGrid },
            { id: 'pieces', label: 'Piezas', icon: Layers },
            { id: 'parameters', label: 'Tablero', icon: Sliders },
            {
              id: 'remnants',
              label: `Retales (${reporte.retalesGenerados.length})`,
              icon: Scissors,
            },
            { id: 'labels', label: 'Etiquetas QR', icon: QrCode },
          ] as const).map((btn) => {
            const Icon = btn.icon;
            const active = toolTab === btn.id;
            return (
              <button
                key={btn.id}
                type="button"
                onClick={() => {
                  if (btn.id === 'labels') {
                    setFocusedLabelPieceId(null);
                  }
                  setToolTab(btn.id);
                }}
                className={`w-16 py-2.5 px-1 rounded-2xl flex flex-col items-center justify-center gap-1 text-[10px] font-bold transition-colors shrink-0 text-center leading-tight ${
                  active
                    ? 'bg-[#179BAE] text-white shadow-xs'
                    : 'text-slate-600 hover:bg-white hover:text-slate-900'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{btn.label}</span>
              </button>
            );
          })}
        </div>

        {/* Workspace Area */}
        <div className="flex-1 flex flex-col min-w-0">
          {/* EDITOR / VISUAL SHEET LAYOUT VIEW */}
          {toolTab === 'editor' && (
            <div className="flex-1 grid grid-cols-1 xl:grid-cols-12 min-h-[620px]">
              {/* Left Sheet Thumbnails Strip (horizontal scrollable on <xl, vertical on xl) */}
              <div className="xl:col-span-2 border-b xl:border-b-0 xl:border-r border-slate-200 bg-slate-50/60 p-2.5 sm:p-3 space-y-2 xl:max-h-[740px] xl:overflow-y-auto no-print">
                <div className="flex items-center justify-between text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
                  <span>Tableros ({reporte.tablerosConsumidos})</span>
                  {reporte.retalesReutilizadosCount > 0 && (
                    <span className="text-emerald-700 font-mono">
                      {reporte.retalesReutilizadosCount} retal
                    </span>
                  )}
                </div>
                <div className="flex xl:flex-col gap-2 overflow-x-auto xl:overflow-x-visible pb-1 xl:pb-0">
                {reporte.tableros.map((sh) => {
                  const isSel = sh.sheetIndex === (activeSheet?.sheetIndex ?? 0);
                  const isRetal = sh.origen === 'retal_bodega';
                  const sheetColsCount = allSheetsCollisionInfo.bySheetIndex.get(sh.sheetIndex)?.size || 0;
                  const cutOnThisSheet = sh.piezasColocadas.filter((p) =>
                    cutPieceIds.has(p.id)
                  ).length;
                  return (
                    <button
                      key={sh.sheetIndex}
                      type="button"
                      onClick={() => setSelectedSheetIdx(sh.sheetIndex)}
                      className={`min-w-[144px] xl:min-w-0 xl:w-full shrink-0 text-left p-2 rounded-2xl border transition-all ${
                        sheetColsCount > 0
                          ? 'bg-red-50/70 border-red-400 shadow-xs'
                          : isSel
                          ? isRetal
                            ? 'bg-emerald-50/70 border-emerald-500 shadow-xs'
                            : 'bg-white border-[#179BAE] shadow-xs'
                          : isRetal
                          ? 'bg-emerald-50/30 border-emerald-200 hover:border-emerald-400'
                          : 'bg-white/70 border-slate-200 hover:border-slate-300'
                      }`}
                    >
                      <div className="flex items-center justify-between mb-1 text-[9px] font-extrabold uppercase tracking-wide">
                        <span className={sheetColsCount > 0 ? 'text-red-700' : isRetal ? 'text-emerald-800' : 'text-slate-500'}>
                          {sheetColsCount > 0
                            ? `⚠ Choque (${sheetColsCount})`
                            : isRetal
                            ? 'Retal Bodega'
                            : `Lámina #${sh.numero}`}
                        </span>
                        <span className="font-mono text-slate-500 tabular-nums">
                          {sh.widthMm}×{sh.heightMm}
                        </span>
                      </div>
                      <svg
                        viewBox={`0 0 ${sh.widthMm} ${sh.heightMm}`}
                        className="w-full h-16 bg-slate-100 border border-slate-200 rounded"
                      >
                        {sh.piezasColocadas.map((pt) => (
                          <rect
                            key={pt.id}
                            x={pt.x}
                            y={pt.y}
                            width={pt.w}
                            height={pt.h}
                            fill={cutPieceIds.has(pt.id) ? '#a7f3d0' : pt.fillColor}
                            stroke="#475569"
                            strokeWidth={18}
                          />
                        ))}
                        {sh.retalesUtiles.map((r) => (
                          <rect
                            key={r.id}
                            x={r.ubicacionCorte.x}
                            y={r.ubicacionCorte.y}
                            width={r.largoMm}
                            height={r.anchoMm}
                            fill="#d1fae5"
                            stroke="#059669"
                            strokeWidth={14}
                          />
                        ))}
                      </svg>
                      <div className="mt-1.5 flex items-center justify-between font-mono text-[10px] tabular-nums">
                        <span className="font-bold text-slate-800">
                          {sh.piezasColocadas.length} pzas
                          {cutOnThisSheet > 0 ? ` (${cutOnThisSheet}✓)` : ''}
                        </span>
                        <span
                          className={`font-extrabold ${
                            isRetal ? 'text-emerald-700' : 'text-[#179BAE]'
                          }`}
                        >
                          {sh.aprovechamientoPct.toFixed(0)}%
                        </span>
                      </div>
                      {isRetal && sh.ubicacionEstante && (
                        <div className="text-[9px] text-emerald-800 font-semibold truncate mt-0.5">
                          Estante: {sh.ubicacionEstante}
                        </div>
                      )}
                      {sh.retalesUtiles.length > 0 && (
                        <div className="text-[9px] font-mono text-emerald-700 font-semibold mt-0.5">
                          +{sh.retalesUtiles.length} retal útil
                        </div>
                      )}
                    </button>
                  );
                })}
                </div>
              </div>

              {/* Center Interactive Cutting Board */}
              <div
                className={
                  isBoardFullscreen
                    ? 'fixed inset-0 z-50 flex flex-col bg-slate-100'
                    : 'xl:col-span-7 flex flex-col bg-slate-100/70'
                }
              >
                {/* Editor Top Subbar */}
                <div className="px-3 sm:px-4 py-2.5 bg-white border-b border-slate-200 space-y-2 text-xs no-print">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="font-mono font-extrabold text-slate-900 tabular-nums flex items-center gap-1.5 text-[11px] sm:text-xs">
                      {activeSheet ? (
                        <>
                          <span
                            className={
                              activeSheet.origen === 'retal_bodega'
                                ? 'text-emerald-800'
                                : 'text-slate-900'
                            }
                          >
                            {activeSheet.origen === 'retal_bodega'
                              ? `Retal #${activeSheet.numero}`
                              : `Lámina #${activeSheet.numero}`}
                          </span>
                          <span className="text-slate-400">·</span>
                          <span>
                            {activeSheet.widthMm}×{activeSheet.heightMm}
                          </span>
                          <span className="text-slate-400">·</span>
                          <span className="text-[#0F828F]">
                            {activeSheet.aprovechamientoPct.toFixed(0)}%
                          </span>
                          <span className="text-slate-400 hidden sm:inline">·</span>
                          <span className="text-slate-600 hidden sm:inline">
                            Kerf {kerfMm}mm
                          </span>
                        </>
                      ) : (
                        'Agrega piezas para calcular tableros'
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setRespectBoardGrain((v) => !v)}
                        className={`px-2 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1 border transition-colors ${
                          respectBoardGrain
                            ? 'bg-[#FAF7F2] border-[#B47D44] text-[#8E5F2D]'
                            : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                        }`}
                        title="Bloquea la rotación de 90° en todo el tablero para proteger melaminas maderadas o con veta"
                      >
                        <Lock className="w-3 h-3" />
                        <span>{respectBoardGrain ? 'Veta Fija' : 'Veta'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setUsarRetalesPrimero((v) => !v)}
                        className={`px-2 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1 border transition-colors ${
                          usarRetalesPrimero
                            ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                            : 'bg-slate-50 border-slate-200 text-slate-500'
                        }`}
                        title="Priorizar retales compatibles de bodega antes de abrir láminas nuevas"
                      >
                        <Recycle className="w-3 h-3" />
                        <span>Retales ({compatibleWarehouseOffcuts.length})</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setShowSawOptions((v) => !v)}
                        className={`px-2 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1 border transition-colors ${
                          showSawOptions
                            ? 'bg-slate-900 text-white border-slate-900'
                            : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                        }`}
                        title="Opciones de sierra: primer corte, líneas C1..Cn e imán"
                      >
                        <SlidersHorizontal className="w-3 h-3" />
                        <span className="hidden sm:inline">Sierra</span>
                      </button>

                      {(hasManualEdits || allSheetsCollisionInfo.hasAnyCollision) && (
                        <button
                          type="button"
                          onClick={() => {
                            setManualOverrides({});
                            setSelectedPartId(null);
                            showToast('Auto-acomodo guillotina aplicado sin colisiones (0% traslape).', 'success');
                          }}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1 border transition-colors ${
                            allSheetsCollisionInfo.hasAnyCollision
                              ? 'bg-red-600 border-red-700 text-white hover:bg-red-700 shadow-xs'
                              : 'bg-amber-50 border-amber-300 text-amber-900 hover:bg-amber-100'
                          }`}
                        >
                          <RotateCcw className="w-3 h-3" />
                          <span>Auto-acomodar</span>
                        </button>
                      )}

                      <div className="flex items-center gap-0.5">
                        <button
                          type="button"
                          onClick={() =>
                            setZoomScale((z) => Math.max(0.7, Number((z - 0.15).toFixed(2))))
                          }
                          className="p-1 bg-slate-100 hover:bg-slate-200 rounded-lg text-slate-700"
                          title="Alejar"
                        >
                          <ZoomOut className="w-3.5 h-3.5" />
                        </button>
                        <span className="font-mono text-[10px] font-bold text-slate-600 px-1 tabular-nums">
                          {Math.round(zoomScale * 100)}%
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setZoomScale((z) => Math.min(1.6, Number((z + 0.15).toFixed(2))))
                          }
                          className="p-1 bg-slate-100 hover:bg-slate-200 rounded-lg text-slate-700"
                          title="Acercar"
                        >
                          <ZoomIn className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => setIsBoardFullscreen((v) => !v)}
                        className={`px-2 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1 border transition-colors ${
                          isBoardFullscreen
                            ? 'bg-slate-900 text-white border-slate-900'
                            : 'bg-[#E6F7F9] text-[#0F828F] border-cyan-200 hover:bg-cyan-100'
                        }`}
                        title={isBoardFullscreen ? 'Salir de pantalla completa' : 'Ver plano en pantalla completa'}
                      >
                        {isBoardFullscreen ? (
                          <>
                            <Minimize2 className="w-3 h-3" />
                            <span>Salir</span>
                          </>
                        ) : (
                          <>
                            <Maximize2 className="w-3 h-3" />
                            <span className="hidden sm:inline">Pantalla Completa</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>

                  {showSawOptions && (
                    <div className="pt-1.5 border-t border-slate-100 flex flex-wrap items-center gap-1.5">
                      <select
                        value={preferenciaPrimerCorte}
                        onChange={(e) =>
                          setPreferenciaPrimerCorte(e.target.value as PreferenciaPrimerCorte)
                        }
                        className="bg-slate-50 border border-slate-200 rounded-lg px-2 py-1 text-[11px] font-bold text-slate-700"
                      >
                        <option value="auto">1er corte: Auto</option>
                        <option value="horizontal">1er corte: Largo (H)</option>
                        <option value="vertical">1er corte: Ancho (V)</option>
                      </select>

                      <button
                        type="button"
                        onClick={() => setShowGuillotineCuts((v) => !v)}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1 border transition-colors ${
                          showGuillotineCuts
                            ? 'bg-amber-50 border-amber-300 text-amber-900'
                            : 'bg-slate-50 border-slate-200 text-slate-500'
                        }`}
                      >
                        <Scissors className="w-3.5 h-3.5" />
                        <span>Cortes C1..Cn</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setSnapEnabled((s) => !s)}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1 border transition-colors ${
                          snapEnabled
                            ? 'bg-[#E6F7F9] border-cyan-300 text-[#0F828F]'
                            : 'bg-slate-50 border-slate-200 text-slate-500'
                        }`}
                      >
                        <Magnet className="w-3.5 h-3.5" />
                        <span>Imán Kerf</span>
                      </button>
                    </div>
                  )}
                </div>

                {/* Live Warehouse Offcut Savings Banner */}
                {reporte.retalesReutilizadosCount > 0 && (
                  <div className="px-4 py-2 bg-emerald-50 border-b border-emerald-200 flex flex-wrap items-center justify-between gap-2 text-xs text-emerald-950 no-print">
                    <div className="flex items-center gap-2 font-bold">
                      <Recycle className="w-4 h-4 text-emerald-700 shrink-0" />
                      <span>
                        Ahorro en bodega: {reporte.retalesReutilizadosCount} retal(es)
                        reutilizado(s)
                        {reporte.laminasNuevasAhorradas > 0
                          ? ` · ${reporte.laminasNuevasAhorradas} lámina(s) ahorrada(s)`
                          : ''}
                      </span>
                    </div>
                    {showDespiecePrices && reporte.ahorroEstimadoRetales > 0 && (
                      <span className="font-mono font-black text-emerald-800 tabular-nums">
                        Ahorro estimado: {settings.currencySymbol}{' '}
                        {Math.round(reporte.ahorroEstimadoRetales).toLocaleString('es-CO')}
                      </span>
                    )}
                  </div>
                )}

                {/* Selected Piece Interactive Manipulation Bar */}
                <div className="px-4 py-2 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 text-[11px] no-print">
                  {selectedPart ? (
                    <>
                      <div className="flex flex-wrap items-center gap-2 font-mono tabular-nums">
                        <span className="font-sans font-extrabold text-slate-900">
                          #{selectedPart.partIndex} {selectedPart.etiqueta}
                        </span>
                        <span className="text-slate-500">
                          ({Math.round(selectedPart.w)}×{Math.round(selectedPart.h)} mm)
                        </span>
                        <label className="inline-flex items-center gap-1 text-slate-600">
                          <span>X:</span>
                          <input
                            type="number"
                            value={Math.round(selectedPart.x)}
                            onChange={(e) =>
                              handleNudgeSelectedPart(
                                parseInt(e.target.value, 10) || 0,
                                selectedPart.y
                              )
                            }
                            className="w-16 bg-white border border-slate-300 rounded px-1.5 py-0.5 text-slate-900 font-bold"
                          />
                        </label>
                        <label className="inline-flex items-center gap-1 text-slate-600">
                          <span>Y:</span>
                          <input
                            type="number"
                            value={Math.round(selectedPart.y)}
                            onChange={(e) =>
                              handleNudgeSelectedPart(
                                selectedPart.x,
                                parseInt(e.target.value, 10) || 0
                              )
                            }
                            className="w-16 bg-white border border-slate-300 rounded px-1.5 py-0.5 text-slate-900 font-bold"
                          />
                        </label>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={handleRotateSelectedPart}
                          className="px-2.5 py-1 bg-white border border-slate-300 hover:border-[#179BAE] text-slate-800 font-bold rounded-lg inline-flex items-center gap-1"
                        >
                          <RotateCw className="w-3.5 h-3.5 text-[#179BAE]" />
                          <span>Rotar 90°</span>
                        </button>

                        <select
                          value={activeSheet?.sheetIndex ?? 0}
                          onChange={(e) =>
                            handleMoveSelectedPartToSheet(parseInt(e.target.value, 10))
                          }
                          className="bg-white border border-slate-300 rounded-lg px-2 py-1 font-bold text-slate-700"
                          title="Mover pieza a otro tablero"
                        >
                          {reporte.tableros.map((t) => (
                            <option key={t.sheetIndex} value={t.sheetIndex}>
                              Tablero #{t.numero}
                            </option>
                          ))}
                          <option value={nextNewSheetIndex}>
                            + Mover a nuevo Tablero #{reporte.tableros.length + 1}
                          </option>
                        </select>

                        <button
                          type="button"
                          onClick={() => handleOpenPieceLabel(selectedPart.id)}
                          className="px-2.5 py-1 bg-slate-900 hover:bg-black text-white font-bold rounded-lg inline-flex items-center gap-1"
                        >
                          <QrCode className="w-3.5 h-3.5 text-cyan-400" />
                          <span>Etiqueta QR</span>
                        </button>
                      </div>
                    </>
                  ) : (
                    <div className="flex items-center justify-between w-full gap-2 text-slate-500">
                      <span className="inline-flex items-center gap-1.5">
                        <Move className="w-3.5 h-3.5 text-[#179BAE]" />
                        <span>
                          Arrastra cualquier pieza sobre el tablero para moverla a gusto o haz clic para rotar / ajustar X-Y.
                        </span>
                      </span>
                      <span className="hidden md:inline text-[10px] font-semibold text-emerald-700">
                        Retales verdes (≥{umbralRetalUtil}mm) se recalculan al instante
                      </span>
                    </div>
                  )}
                </div>

                {/* Collision Alert Banner */}
                {(collidingPartIds.size > 0 || allSheetsCollisionInfo.hasAnyCollision) && (
                  <div className="px-4 py-2 bg-red-50 border-b border-red-200 text-red-800 text-[11px] font-bold flex flex-wrap items-center justify-between gap-2 no-print">
                    <div className="flex items-center gap-1.5">
                      <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
                      <span>
                        {collidingPartIds.size > 0
                          ? `Superposición detectada entre ${collidingPartIds.size} piezas en este tablero.`
                          : `Superposición detectada en Tablero(s) #${allSheetsCollisionInfo.affectedSheetNumbers.join(', #')}.`}{' '}
                        El corte está bloqueado hasta separarlas.
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setManualOverrides({});
                        setSelectedPartId(null);
                        showToast('Piezas re-acomodadas automáticamente sin colisiones.', 'success');
                      }}
                      className="px-2.5 py-1 bg-red-600 hover:bg-red-700 text-white rounded-lg text-[11px] font-extrabold whitespace-nowrap"
                    >
                      Auto-acomodar ahora
                    </button>
                  </div>
                )}

                {/* Board Canvas */}
                <div className="flex-1 p-3 sm:p-5 overflow-auto flex items-center justify-center">
                  {activeSheet ? (
                    <div
                      style={{
                        transform: `scale(${zoomScale})`,
                        transformOrigin: 'center center',
                      }}
                      className={`transition-transform duration-150 bg-white p-2.5 sm:p-4 rounded-2xl border border-slate-300 shadow-sm print-sheet w-full ${
                        isBoardFullscreen ? 'max-w-[980px]' : 'max-w-[740px]'
                      }`}
                    >
                      <svg
                        ref={svgRef}
                        viewBox={`0 0 ${activeSheet.widthMm} ${activeSheet.heightMm}`}
                        className="w-full h-auto bg-slate-50 border-2 border-slate-800 select-none touch-none"
                        onPointerMove={handleBoardPointerMove}
                        onPointerUp={handleBoardPointerUp}
                        onPointerCancel={handleBoardPointerUp}
                        onPointerDown={() => setSelectedPartId(null)}
                      >
                        <defs>
                          <pattern
                            id="usefulRetalHatch"
                            width="56"
                            height="56"
                            patternTransform="rotate(45 0 0)"
                            patternUnits="userSpaceOnUse"
                          >
                            <rect width="56" height="56" fill="#ecfdf5" />
                            <line
                              x1="0"
                              y1="0"
                              x2="0"
                              y2="56"
                              stroke="#6ee7b7"
                              strokeWidth="12"
                            />
                          </pattern>
                          <pattern
                            id="scrapHatch"
                            width="44"
                            height="44"
                            patternTransform="rotate(-45 0 0)"
                            patternUnits="userSpaceOnUse"
                          >
                            <rect width="44" height="44" fill="#fef2f2" />
                            <line
                              x1="0"
                              y1="0"
                              x2="0"
                              y2="44"
                              stroke="#fecaca"
                              strokeWidth="10"
                            />
                          </pattern>
                        </defs>

                        {/* Trim margin border */}
                        {trimMarginMm > 0 && (
                          <rect
                            x={trimMarginMm}
                            y={trimMarginMm}
                            width={activeSheet.widthMm - trimMarginMm * 2}
                            height={activeSheet.heightMm - trimMarginMm * 2}
                            fill="none"
                            stroke="#cbd5e1"
                            strokeDasharray="18,10"
                            strokeWidth={4}
                          />
                        )}

                        {/* Small Waste / Aserrín (< umbralRetalUtil) */}
                        {activeSheet.desperdicioRects.map((wRect, wIdx) => (
                          <rect
                            key={`waste-${wIdx}`}
                            x={wRect.x}
                            y={wRect.y}
                            width={wRect.w}
                            height={wRect.h}
                            fill="url(#scrapHatch)"
                            stroke="#f87171"
                            strokeWidth={3}
                            strokeDasharray="12,8"
                          />
                        ))}

                        {/* Useful Reusable Retales (>= umbralRetalUtil) */}
                        {activeSheet.retalesUtiles.map((ret) => (
                          <g
                            key={ret.id}
                            className="cursor-pointer"
                            onPointerDown={(e) => e.stopPropagation()}
                            onClick={() => handleSaveSingleRetal(ret)}
                          >
                            <rect
                              x={ret.ubicacionCorte.x}
                              y={ret.ubicacionCorte.y}
                              width={ret.largoMm}
                              height={ret.anchoMm}
                              fill="url(#usefulRetalHatch)"
                              stroke="#059669"
                              strokeWidth={6}
                            />
                            {ret.largoMm >= 280 && ret.anchoMm >= 180 && (
                              <>
                                <text
                                  x={ret.ubicacionCorte.x + ret.largoMm / 2}
                                  y={ret.ubicacionCorte.y + ret.anchoMm / 2 - 22}
                                  textAnchor="middle"
                                  dominantBaseline="middle"
                                  fill="#065f46"
                                  fontSize={Math.min(54, Math.min(ret.largoMm, ret.anchoMm) * 0.16)}
                                  fontWeight="bold"
                                  fontFamily="monospace"
                                >
                                  RETAL {ret.largoMm}×{ret.anchoMm}
                                </text>
                                <text
                                  x={ret.ubicacionCorte.x + ret.largoMm / 2}
                                  y={ret.ubicacionCorte.y + ret.anchoMm / 2 + 34}
                                  textAnchor="middle"
                                  dominantBaseline="middle"
                                  fill="#047857"
                                  fontSize={Math.min(44, Math.min(ret.largoMm, ret.anchoMm) * 0.13)}
                                  fontWeight="bold"
                                  fontFamily="monospace"
                                >
                                  {ret.areaM2.toFixed(2)} m² · clic guardar
                                </text>
                              </>
                            )}
                          </g>
                        ))}

                        {/* Live Snap Alignment Guides */}
                        {snapGuides.x !== undefined && (
                          <line
                            x1={snapGuides.x}
                            y1={0}
                            x2={snapGuides.x}
                            y2={activeSheet.heightMm}
                            stroke="#0891b2"
                            strokeWidth={6}
                            strokeDasharray="18,12"
                          />
                        )}
                        {snapGuides.y !== undefined && (
                          <line
                            x1={0}
                            y1={snapGuides.y}
                            x2={activeSheet.widthMm}
                            y2={snapGuides.y}
                            stroke="#0891b2"
                            strokeWidth={6}
                            strokeDasharray="18,12"
                          />
                        )}

                        {/* Draggable Packed Pieces with Grain & Differentiated 0.45mm / 2mm Edges */}
                        {activeSheet.piezasColocadas.map((pt) => {
                          const fontSize = Math.max(36, Math.min(60, Math.min(pt.w, pt.h) * 0.18));
                          const isSelected = selectedPartId === pt.id;
                          const isColliding = collidingPartIds.has(pt.id);
                          const isCut = cutPieceIds.has(pt.id);

                          const renderEdgeBandLine = (
                            side: 'l1' | 'l2' | 'a1' | 'a2',
                            bandType: EdgeBandType
                          ) => {
                            if (bandType === 'none') return null;
                            const isThick = bandType === 'grueso_2mm';
                            const strokeColor = isThick ? '#D97706' : '#0F828F';
                            const strokeWidth = isThick ? 22 : 12;
                            const dashArray = isThick ? undefined : '28,12';
                            const inset = isThick ? 12 : 8;

                            if (side === 'l1') {
                              return (
                                <line
                                  key={`${pt.id}-${side}`}
                                  x1={pt.x}
                                  y1={pt.y + inset}
                                  x2={pt.x + pt.w}
                                  y2={pt.y + inset}
                                  stroke={strokeColor}
                                  strokeWidth={strokeWidth}
                                  strokeDasharray={dashArray}
                                />
                              );
                            }
                            if (side === 'l2') {
                              return (
                                <line
                                  key={`${pt.id}-${side}`}
                                  x1={pt.x}
                                  y1={pt.y + pt.h - inset}
                                  x2={pt.x + pt.w}
                                  y2={pt.y + pt.h - inset}
                                  stroke={strokeColor}
                                  strokeWidth={strokeWidth}
                                  strokeDasharray={dashArray}
                                />
                              );
                            }
                            if (side === 'a1') {
                              return (
                                <line
                                  key={`${pt.id}-${side}`}
                                  x1={pt.x + inset}
                                  y1={pt.y}
                                  x2={pt.x + inset}
                                  y2={pt.y + pt.h}
                                  stroke={strokeColor}
                                  strokeWidth={strokeWidth}
                                  strokeDasharray={dashArray}
                                />
                              );
                            }
                            return (
                              <line
                                key={`${pt.id}-${side}`}
                                x1={pt.x + pt.w - inset}
                                y1={pt.y}
                                x2={pt.x + pt.w - inset}
                                y2={pt.y + pt.h}
                                stroke={strokeColor}
                                strokeWidth={strokeWidth}
                                strokeDasharray={dashArray}
                              />
                            );
                          };

                          return (
                            <g
                              key={pt.id}
                              className="cursor-grab active:cursor-grabbing"
                              onPointerDown={(e) => handlePiecePointerDown(e, pt)}
                            >
                              <title>
                                {`${pt.etiqueta} (${pt.id}) · Arrastra para mover o selecciona para rotar / QR`}
                              </title>
                              <rect
                                x={pt.x}
                                y={pt.y}
                                width={pt.w}
                                height={pt.h}
                                fill={
                                  isColliding
                                    ? '#fee2e2'
                                    : isCut
                                    ? '#d1fae5'
                                    : pt.fillColor
                                }
                                stroke={
                                  isColliding
                                    ? '#dc2626'
                                    : isSelected
                                    ? '#0F828F'
                                    : isCut
                                    ? '#059669'
                                    : '#1e293b'
                                }
                                strokeWidth={isSelected || isColliding ? 12 : 6}
                              />

                              {/* Grain direction visual guide when vetaFija is active */}
                              {pt.vetaFija && pt.w >= 140 && pt.h >= 110 && (
                                <g opacity={0.28} pointerEvents="none">
                                  {!pt.rotada ? (
                                    <>
                                      <line
                                        x1={pt.x + 28}
                                        y1={pt.y + pt.h * 0.32}
                                        x2={pt.x + pt.w - 28}
                                        y2={pt.y + pt.h * 0.32}
                                        stroke="#475569"
                                        strokeWidth={5}
                                        strokeDasharray="36,18"
                                      />
                                      <line
                                        x1={pt.x + 28}
                                        y1={pt.y + pt.h * 0.68}
                                        x2={pt.x + pt.w - 28}
                                        y2={pt.y + pt.h * 0.68}
                                        stroke="#475569"
                                        strokeWidth={5}
                                        strokeDasharray="36,18"
                                      />
                                    </>
                                  ) : (
                                    <>
                                      <line
                                        x1={pt.x + pt.w * 0.32}
                                        y1={pt.y + 28}
                                        x2={pt.x + pt.w * 0.32}
                                        y2={pt.y + pt.h - 28}
                                        stroke="#475569"
                                        strokeWidth={5}
                                        strokeDasharray="36,18"
                                      />
                                      <line
                                        x1={pt.x + pt.w * 0.68}
                                        y1={pt.y + 28}
                                        x2={pt.x + pt.w * 0.68}
                                        y2={pt.y + pt.h - 28}
                                        stroke="#475569"
                                        strokeWidth={5}
                                        strokeDasharray="36,18"
                                      />
                                    </>
                                  )}
                                </g>
                              )}

                              {/* Differentiated Edge Banding Lines (0.45mm teal dashed vs 2mm amber solid) */}
                              {renderEdgeBandLine('l1', pt.edgeTypes.l1)}
                              {renderEdgeBandLine('l2', pt.edgeTypes.l2)}
                              {renderEdgeBandLine('a1', pt.edgeTypes.a1)}
                              {renderEdgeBandLine('a2', pt.edgeTypes.a2)}

                              {/* Top width label */}
                              <text
                                x={pt.x + pt.w / 2}
                                y={pt.y + 58}
                                textAnchor="middle"
                                fill="#0f172a"
                                fontSize={fontSize}
                                fontWeight="bold"
                                fontFamily="monospace"
                              >
                                {Math.round(pt.w)}
                              </text>
                              {/* Left height label */}
                              <text
                                x={pt.x + 48}
                                y={pt.y + pt.h / 2}
                                textAnchor="middle"
                                dominantBaseline="middle"
                                fill="#0f172a"
                                fontSize={fontSize * 0.88}
                                fontWeight="bold"
                                fontFamily="monospace"
                                transform={`rotate(-90 ${pt.x + 48} ${pt.y + pt.h / 2})`}
                              >
                                {Math.round(pt.h)}
                              </text>
                              {/* Center piece label if big enough */}
                              {pt.w >= 340 && pt.h >= 220 && (
                                <text
                                  x={pt.x + pt.w / 2}
                                  y={pt.y + pt.h / 2}
                                  textAnchor="middle"
                                  dominantBaseline="middle"
                                  fill={isCut ? '#065f46' : '#334155'}
                                  fontSize={Math.max(30, fontSize * 0.78)}
                                  fontWeight="600"
                                  fontFamily="sans-serif"
                                >
                                  {pt.etiqueta.length > 18
                                    ? `${pt.etiqueta.slice(0, 17)}…`
                                    : pt.etiqueta}
                                </text>
                              )}
                              {/* Grain lock indicator */}
                              {pt.vetaFija && pt.w >= 200 && pt.h >= 150 && (
                                <text
                                  x={pt.x + 32}
                                  y={pt.y + pt.h - 28}
                                  fill="#64748b"
                                  fontSize={Math.max(26, fontSize * 0.72)}
                                  fontWeight="bold"
                                  fontFamily="monospace"
                                >
                                  {pt.rotada ? '↕V' : '↔V'}
                                </text>
                              )}
                              {/* Index, cut status & rotation marker */}
                              <text
                                x={pt.x + pt.w - 28}
                                y={pt.y + pt.h - 28}
                                textAnchor="end"
                                fill={isCut ? '#059669' : '#0F828F'}
                                fontSize={fontSize}
                                fontWeight="bold"
                                fontFamily="monospace"
                              >
                                #{pt.partIndex} {isCut ? '✓' : pt.rotada ? '↻' : ''}
                              </text>
                            </g>
                          );
                        })}

                        {/* Numbered Through-Guillotine Cut Lines (C1, C2, ...) */}
                        {showGuillotineCuts &&
                          !hasManualEdits &&
                          activeSheet.cortesGuillotina.map((cut) => {
                            const isVert = cut.orientacion === 'vertical';
                            const x1 = isVert ? cut.coordenadaMm : cut.desdeMm;
                            const x2 = isVert ? cut.coordenadaMm : cut.hastaMm;
                            const y1 = isVert ? cut.desdeMm : cut.coordenadaMm;
                            const y2 = isVert ? cut.hastaMm : cut.coordenadaMm;
                            const midX = (x1 + x2) / 2;
                            const midY = (y1 + y2) / 2;
                            return (
                              <g key={`cut-${cut.paso}`} pointerEvents="none">
                                <line
                                  x1={x1}
                                  y1={y1}
                                  x2={x2}
                                  y2={y2}
                                  stroke="#dc2626"
                                  strokeWidth={6}
                                  strokeDasharray="24,14"
                                  opacity={0.72}
                                />
                                <rect
                                  x={midX - 42}
                                  y={midY - 26}
                                  width={84}
                                  height={52}
                                  rx={12}
                                  fill="#0f172a"
                                  stroke="#f59e0b"
                                  strokeWidth={4}
                                />
                                <text
                                  x={midX}
                                  y={midY + 3}
                                  textAnchor="middle"
                                  dominantBaseline="middle"
                                  fill="#fbbf24"
                                  fontSize={30}
                                  fontWeight="900"
                                  fontFamily="monospace"
                                >
                                  C{cut.paso}
                                </text>
                              </g>
                            );
                          })}
                      </svg>
                    </div>
                  ) : (
                    <div className="text-xs text-slate-500">Sin piezas cargadas.</div>
                  )}
                </div>

                {/* Legend & Guillotine Sequence Strip */}
                {activeSheet && (
                  <div className="px-4 py-2.5 bg-white border-t border-slate-200 space-y-2 text-[11px] no-print">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-slate-600">
                      <div className="flex flex-wrap items-center gap-3 font-semibold">
                        <span className="inline-flex items-center gap-1.5">
                          <span className="w-5 h-0 border-t-2 border-dashed border-[#0F828F]" />
                          <span>Canto 0.45 mm</span>
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <span className="w-5 h-1 bg-[#D97706] rounded-full" />
                          <span>Canto 2 mm</span>
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <span className="font-mono font-bold text-slate-500">↔V</span>
                          <span>Veta fija</span>
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <span className="w-3.5 h-3.5 bg-emerald-100 border border-emerald-600 rounded-xs" />
                          <span>Retal útil</span>
                        </span>
                      </div>
                      {activeSheet.cortesGuillotina.length > 0 && !hasManualEdits && (
                        <span className="font-mono font-bold text-slate-700 tabular-nums">
                          {activeSheet.cortesGuillotina.length} cortes guillotina pasantes
                        </span>
                      )}
                    </div>

                    {showGuillotineCuts &&
                      !hasManualEdits &&
                      activeSheet.cortesGuillotina.length > 0 && (
                        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 font-mono text-[10px] tabular-nums">
                          {activeSheet.cortesGuillotina.slice(0, 12).map((c) => (
                            <span
                              key={`step-${c.paso}`}
                              className="px-2 py-1 bg-slate-50 border border-slate-200 rounded-lg text-slate-700 whitespace-nowrap shrink-0"
                              title={c.etiqueta}
                            >
                              <strong className="text-amber-700">C{c.paso}</strong>{' '}
                              {c.orientacion === 'horizontal' ? 'H' : 'V'} · guía{' '}
                              {Math.round(c.medidaGuiaMm)}mm
                            </span>
                          ))}
                          {activeSheet.cortesGuillotina.length > 12 && (
                            <span className="text-slate-400 font-sans shrink-0">
                              +{activeSheet.cortesGuillotina.length - 12} más en Modo Sierra
                            </span>
                          )}
                        </div>
                      )}
                  </div>
                )}
              </div>

              {/* Right Panel: Live Inventory Connection, Metrics & Cost */}
              <div className="xl:col-span-3 border-t xl:border-t-0 xl:border-l border-slate-200 p-4 space-y-4 bg-white overflow-y-auto">
                {/* Project & OT Ref */}
                <div className="grid grid-cols-1 gap-2">
                  <div>
                    <label className="block text-[10px] font-extrabold uppercase text-slate-400 mb-1">
                      Proyecto de Despiece
                    </label>
                    <input
                      type="text"
                      value={projectTitle}
                      onChange={(e) => setProjectTitle(e.target.value)}
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-1.5 text-xs font-bold text-slate-900"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-extrabold uppercase text-slate-400 mb-1">
                      Referencia OT / Lote
                    </label>
                    <input
                      type="text"
                      value={ordenTrabajoRef}
                      onChange={(e) => setOrdenTrabajoRef(e.target.value)}
                      placeholder="OT-2026-MUEBLE-01"
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-1.5 text-xs font-mono font-bold text-slate-800"
                    />
                  </div>
                </div>

                {/* Live Inventory Material Link */}
                <div className="p-3.5 rounded-2xl border border-slate-200 bg-slate-50 space-y-2.5 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-extrabold text-slate-800 uppercase flex items-center gap-1.5">
                      <Boxes className="w-3.5 h-3.5 text-[#179BAE]" />
                      Insumo en Bodega
                    </span>
                    {selectedMaterial && (
                      <span
                        className={`font-mono text-[11px] font-extrabold tabular-nums ${
                          stockInsufficient ? 'text-red-600' : 'text-emerald-700'
                        }`}
                      >
                        Stock: {selectedMaterial.stockQty} un
                      </span>
                    )}
                  </div>

                  <select
                    value={selectedMaterialId}
                    onChange={(e) => handleSelectInventoryMaterial(e.target.value)}
                    className="w-full bg-white border border-slate-200 rounded-xl px-2.5 py-2 text-xs font-semibold text-slate-800"
                  >
                    {boardMaterials.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name} ({m.stockQty} un · {Math.max(m.sheetWidthMm, m.sheetHeightMm)}×
                        {Math.min(m.sheetWidthMm, m.sheetHeightMm)})
                      </option>
                    ))}
                    <option value="">Personalizado (sin descuento de stock)</option>
                  </select>

                  {stockInsufficient && selectedMaterial && (
                    <div className="p-2 rounded-xl bg-amber-50 border border-amber-200 text-[11px] text-amber-900 flex items-start gap-1.5">
                      <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
                      <span>
                        Stock insuficiente: hay <strong>{selectedMaterial.stockQty}</strong> y se
                        requieren <strong>{reporte.laminasNuevasConsumidas}</strong> lámina(s) nueva(s).
                      </span>
                    </div>
                  )}

                  {allSheetsCollisionInfo.hasAnyCollision && (
                    <div className="p-2.5 rounded-xl bg-red-50 border border-red-200 text-[11px] text-red-800 font-semibold flex items-start gap-1.5">
                      <Lock className="w-3.5 h-3.5 text-red-600 shrink-0 mt-0.5" />
                      <span>
                        <strong>Candado de Corte Activo:</strong> hay{' '}
                        {allSheetsCollisionInfo.totalCollidingPieces} piezas superpuestas en
                        Tablero(s) #{allSheetsCollisionInfo.affectedSheetNumbers.join(', #')}.
                        Sepáralas o pulsa <strong>Auto-acomodar</strong> para desbloquear.
                      </span>
                    </div>
                  )}

                  <button
                    type="button"
                    disabled={
                      isApplyingInventory ||
                      reporte.tablerosConsumidos === 0 ||
                      allSheetsCollisionInfo.hasAnyCollision
                    }
                    onClick={handleExecuteCutAndSyncInventory}
                    className="w-full py-2.5 px-3 bg-slate-900 hover:bg-black disabled:bg-slate-300 disabled:text-slate-500 disabled:cursor-not-allowed text-white font-bold rounded-xl text-xs flex items-center justify-center gap-1.5 transition-colors"
                  >
                    {allSheetsCollisionInfo.hasAnyCollision ? (
                      <Lock className="w-4 h-4 text-red-500" />
                    ) : (
                      <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                    )}
                    <span>
                      {allSheetsCollisionInfo.hasAnyCollision
                        ? 'Corte Bloqueado (Colisiones Activas)'
                        : isApplyingInventory
                        ? 'Actualizando bodega...'
                        : 'Ejecutar Corte y Actualizar Inventario'}
                    </span>
                  </button>

                  <label className="flex items-center gap-2 text-[11px] text-slate-600 cursor-pointer pt-0.5">
                    <input
                      type="checkbox"
                      checked={autoSyncInventoryOnOrder}
                      onChange={(e) => setAutoSyncInventoryOnOrder(e.target.checked)}
                    />
                    <span>Descontar láminas, consumir retales y guardar sobrantes al crear OT</span>
                  </label>

                  {lastAppliedCut && (
                    <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-[11px] text-emerald-900 space-y-0.5 font-mono tabular-nums">
                      <div className="font-sans font-extrabold flex items-center gap-1 text-emerald-800">
                        <Check className="w-3.5 h-3.5" />
                        <span>Corte aplicado ({lastAppliedCut.timestamp})</span>
                      </div>
                      {lastAppliedCut.boardsDeducted > 0 && (
                        <div>
                          -{lastAppliedCut.boardsDeducted} lámina(s) · Stock:{' '}
                          {lastAppliedCut.previousStock} → {lastAppliedCut.newStock}
                        </div>
                      )}
                      {lastAppliedCut.retalesReutilizadosCount > 0 && (
                        <div>
                          -{lastAppliedCut.retalesReutilizadosCount} retal(es) consumido(s) de bodega
                        </div>
                      )}
                      <div>+{lastAppliedCut.retalesAddedCount} retal(es) útil(es) nuevo(s)</div>
                    </div>
                  )}
                </div>

                {/* Technical Results */}
                <div className="space-y-2 text-xs font-mono tabular-nums bg-slate-50 p-3.5 rounded-2xl border border-slate-200">
                  <div className="font-sans text-[11px] font-extrabold text-slate-800 uppercase">
                    Reporte Técnico 2D
                  </div>
                  <div className="flex justify-between">
                    <span className="font-sans text-slate-500">Láminas nuevas:</span>
                    <strong className="text-[#179BAE]">{reporte.laminasNuevasConsumidas} un</strong>
                  </div>
                  <div className="flex justify-between">
                    <span className="font-sans text-slate-500">Retales Bodega usados:</span>
                    <strong
                      className={
                        reporte.retalesReutilizadosCount > 0
                          ? 'text-emerald-700'
                          : 'text-slate-600'
                      }
                    >
                      {reporte.retalesReutilizadosCount} un
                    </strong>
                  </div>
                  <div className="flex justify-between">
                    <span className="font-sans text-slate-500">Piezas colocadas:</span>
                    <strong>{reporte.piezasColocadasTotal} pzas</strong>
                  </div>
                  <div className="flex justify-between">
                    <span className="font-sans text-slate-500">Aprovechamiento:</span>
                    <strong className="text-emerald-600">
                      {reporte.porcentajeAprovechamiento.toFixed(1)}%
                    </strong>
                  </div>
                  <div className="flex justify-between">
                    <span className="font-sans text-slate-500">Retales útiles (≥{umbralRetalUtil}mm):</span>
                    <strong className="text-emerald-700">
                      {reporte.retalesGenerados.length} ({reporte.areaRetalesTotalM2.toFixed(2)} m²)
                    </strong>
                  </div>
                  <div className="flex justify-between">
                    <span className="font-sans text-slate-500">Desperdicio / aserrín:</span>
                    <strong className="text-red-600">
                      {reporte.porcentajeDesperdicio.toFixed(1)}%
                    </strong>
                  </div>
                  <div className="flex justify-between">
                    <span className="font-sans text-slate-500">Corte sierra lineal:</span>
                    <strong>{reporte.metrosCorteLineal.toFixed(1)} m</strong>
                  </div>
                  {/* Active Offcut Bank Priority Banner (Carpintería) */}
                  {matchingCarpentryOffcut && activeSheetRequiredCm && (
                    <div className="rounded-2xl border border-[#D8BE9B] bg-[#FAF7F2] p-3 space-y-2 text-xs">
                      <div className="flex items-start gap-2">
                        <PackageCheck className="w-4 h-4 text-[#B47D44] shrink-0 mt-0.5" />
                        <div className="min-w-0">
                          <div className="font-extrabold text-slate-900 leading-snug">
                            Retal disponible: {matchingCarpentryOffcut.materialName} de{' '}
                            {(matchingCarpentryOffcut.widthMm / 10).toFixed(0)} ×{' '}
                            {(matchingCarpentryOffcut.heightMm / 10).toFixed(0)} cm en{' '}
                            {matchingCarpentryOffcut.locationShelf || 'Bodega'}
                          </div>
                          <div className="text-[11px] text-stone-600 mt-0.5">
                            Cubre el área útil ({activeSheetRequiredCm.widthCm} × {activeSheetRequiredCm.heightCm} cm) sin abrir tablero nuevo.
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={handleAssignCarpentryOffcut}
                        className="w-full py-1.5 px-3 rounded-xl bg-[#B47D44] hover:bg-[#996633] text-white font-bold text-[11px] flex items-center justify-center gap-1.5 transition-colors"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>
                          {assignedOffcutBannerId === matchingCarpentryOffcut.id
                            ? 'Retal Asignado al Lote'
                            : 'Asignar este Retal'}
                        </span>
                      </button>
                    </div>
                  )}

                  <div className="pt-1.5 border-t border-slate-200 space-y-1">
                    <div className="flex justify-between">
                      <span className="font-sans text-[#0F828F] font-semibold">
                        Tapacanto 0.45 mm (neto / +{tapacantosWastePct}%):
                      </span>
                      <strong className="text-[#0F828F]">
                        {reporte.metrosTapacanto045.toFixed(1)}m → {tapacanto045ConDesperdicio.toFixed(1)}m
                      </strong>
                    </div>
                    <div className="flex justify-between">
                      <span className="font-sans text-amber-700 font-semibold">
                        Tapacanto 2 mm (neto / +{tapacantosWastePct}%):
                      </span>
                      <strong className="text-amber-700">
                        {reporte.metrosTapacanto2mm.toFixed(1)}m → {tapacanto2mmConDesperdicio.toFixed(1)}m
                      </strong>
                    </div>
                    <div className="font-sans text-[10px] text-slate-500">
                      Incluye +{despunteCantoMm} mm despunte/lado ({reporte.metrosDespunteIncluido.toFixed(1)} m) + {tapacantosWastePct}% factor desperdicio tapacantos
                    </div>
                  </div>
                </div>

                {/* Cost Breakdown (Hidden for Auxiliar Carpintería 3333) */}
                {showDespiecePrices && (
                  <div className="space-y-2 text-xs font-mono tabular-nums bg-[#E6F7F9]/50 p-3.5 rounded-2xl border border-cyan-200">
                    <div className="font-sans text-[11px] font-extrabold text-slate-800 uppercase">
                      Costeo del Proyecto
                    </div>
                    <div className="flex justify-between">
                      <span className="font-sans text-slate-600">Láminas nuevas:</span>
                      <strong>
                        {settings.currencySymbol} {costs.boardsSubtotal.toLocaleString('es-CO')}
                      </strong>
                    </div>
                    <div className="flex justify-between">
                      <span className="font-sans text-slate-600">
                        Tapacanto (+{tapacantosWastePct}% desp.):
                      </span>
                      <strong>
                        {settings.currencySymbol} {costs.edgingSubtotal.toLocaleString('es-CO')}
                      </strong>
                    </div>
                    <div className="flex justify-between">
                      <span className="font-sans text-slate-600">Corte escuadradora:</span>
                      <strong>
                        {settings.currencySymbol} {costs.cuttingSubtotal.toLocaleString('es-CO')}
                      </strong>
                    </div>
                    <div className="flex justify-between">
                      <span className="font-sans text-slate-600">Mano obra + Herrajes:</span>
                      <strong>
                        {settings.currencySymbol}{' '}
                        {(costs.laborSubtotal + hardwareCost + lacquerCost).toLocaleString('es-CO')}
                      </strong>
                    </div>
                    <div className="pt-2 border-t border-cyan-200 flex justify-between items-baseline">
                      <span className="font-sans font-extrabold text-slate-900">Precio Venta:</span>
                      <strong className="text-base font-black text-[#0F828F]">
                        {settings.currencySymbol} {costs.suggestedPrice.toLocaleString('es-CO')}
                      </strong>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowQuotePdfModal(true)}
                      className="w-full mt-1 py-2 px-3 bg-white hover:bg-slate-50 border border-cyan-300 text-[#0F828F] font-sans font-extrabold rounded-xl text-[11px] flex items-center justify-center gap-1.5 transition-colors"
                    >
                      <FileText className="w-3.5 h-3.5" />
                      <span>Generar Cotización PDF Cliente</span>
                    </button>
                  </div>
                )}

                {/* Unnested / Oversized Warning */}
                {reporte.piezasNoAnidadas.length > 0 && (
                  <div className="p-3 rounded-2xl bg-red-50 border border-red-200 space-y-1.5 text-xs">
                    <div className="font-extrabold text-red-700">
                      Piezas no anidadas ({reporte.piezasNoAnidadas.length})
                    </div>
                    {reporte.piezasNoAnidadas.map((u) => (
                      <div key={u.id} className="font-mono text-[11px] text-red-600">
                        #{u.partIndex} {u.etiqueta}: {u.largoMm}×{u.anchoMm} mm — {u.motivo}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* PIECES LIST & EXCEL / SKETCHUP IMPORT TAB */}
          {toolTab === 'pieces' && (
            <div className="p-6 space-y-5 overflow-y-auto">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-extrabold text-slate-900">
                    Lista de Piezas del Despiece
                  </h2>
                  <p className="text-xs text-slate-500">
                    Captura manual, ejemplo MDF 15mm o importación directa desde Excel (.xlsx), CSV y SketchUp / OpenCutList. Clic en L1/L2/A1/A2 alterna: Sin canto → 0.45 mm → 2 mm.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowImportModal(true)}
                    className="px-3.5 py-2 bg-slate-900 hover:bg-black text-white font-bold text-xs rounded-xl flex items-center gap-1.5"
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5 text-cyan-400" />
                    <span>Importar Excel / CSV / SketchUp</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleLoadMdfExample}
                    className="px-3.5 py-2 bg-amber-50 border border-amber-200 hover:border-amber-400 text-amber-900 font-bold text-xs rounded-xl flex items-center gap-1.5"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-amber-600" />
                    <span>Ejemplo MDF 15mm</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setPieces((prev) => [
                        ...prev,
                        {
                          id: `dp-${Date.now()}`,
                          pieceName: `Pieza ${prev.length + 1}`,
                          materialName: activeMaterialName,
                          quantity: 1,
                          lengthMm: 600,
                          widthMm: 400,
                          thicknessMm: selectedMaterial?.thicknessMm || materialThicknessMm,
                          respectGrain: false,
                          edges: { l1: true, l2: false, a1: false, a2: false },
                          edgeTypes: { l1: 'delgado_045', l2: 'none', a1: 'none', a2: 'none' },
                        },
                      ])
                    }
                    className="px-4 py-2 bg-[#179BAE] hover:bg-[#138495] text-white font-bold text-xs rounded-xl flex items-center gap-1.5"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Nueva Pieza</span>
                  </button>
                </div>
              </div>

              {/* Differentiated Edge Banding Legend */}
              <div className="px-4 py-2.5 bg-slate-50 rounded-2xl border border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex flex-wrap items-center gap-4 text-slate-600 font-semibold">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200 font-mono text-[10px] text-slate-400">
                      L1
                    </span>
                    <span>Sin canto</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="px-1.5 py-0.5 rounded bg-[#E6F7F9] border border-[#0F828F] font-mono text-[10px] text-[#0F828F] font-bold">
                      L1·0.45
                    </span>
                    <span>Canto delgado 0.45 mm</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="px-1.5 py-0.5 rounded bg-amber-500 border border-amber-600 font-mono text-[10px] text-white font-bold">
                      L1·2mm
                    </span>
                    <span>Canto grueso PVC 2 mm</span>
                  </span>
                </div>
                <span className="font-mono text-[11px] font-bold text-slate-700 tabular-nums">
                  0.45mm: {reporte.metrosTapacanto045.toFixed(1)}m · 2mm:{' '}
                  {reporte.metrosTapacanto2mm.toFixed(1)}m (+{despunteCantoMm}mm despunte)
                </span>
              </div>

              {/* Parts Editor Table */}
              <div className="border border-slate-200 rounded-2xl overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-[10px] font-mono uppercase text-slate-500 border-b border-slate-200">
                    <tr>
                      <th className="py-2.5 px-3">#</th>
                      <th className="py-2.5 px-3">Nombre Pieza</th>
                      <th className="py-2.5 px-3">Cant.</th>
                      <th className="py-2.5 px-3">Largo (mm)</th>
                      <th className="py-2.5 px-3">Ancho (mm)</th>
                      <th className="py-2.5 px-3 text-center">Veta Fija</th>
                      <th className="py-2.5 px-3">Cantos (L1 · L2 · A1 · A2)</th>
                      <th className="py-2.5 px-3"></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-mono text-[11px] tabular-nums">
                    {pieces.map((p, idx) => (
                      <tr key={p.id}>
                        <td className="py-2 px-3 font-bold text-[#179BAE]">#{idx + 1}</td>
                        <td className="py-2 px-3">
                          <input
                            type="text"
                            value={p.pieceName}
                            onChange={(e) => {
                              const next = [...pieces];
                              next[idx] = { ...p, pieceName: e.target.value };
                              setPieces(next);
                            }}
                            className="w-full bg-slate-50 border border-slate-200 rounded-lg px-2 py-1 font-sans font-bold"
                          />
                        </td>
                        <td className="py-2 px-3 w-16">
                          <input
                            type="number"
                            min="1"
                            value={p.quantity}
                            onChange={(e) => {
                              const next = [...pieces];
                              next[idx] = { ...p, quantity: parseInt(e.target.value, 10) || 1 };
                              setPieces(next);
                            }}
                            className="w-full bg-slate-50 border border-slate-200 rounded-lg px-2 py-1"
                          />
                        </td>
                        <td className="py-2 px-3 w-24">
                          <input
                            type="number"
                            min="10"
                            value={p.lengthMm}
                            onChange={(e) => {
                              const next = [...pieces];
                              next[idx] = { ...p, lengthMm: parseInt(e.target.value, 10) || 10 };
                              setPieces(next);
                            }}
                            className="w-full bg-slate-50 border border-slate-200 rounded-lg px-2 py-1"
                          />
                        </td>
                        <td className="py-2 px-3 w-24">
                          <input
                            type="number"
                            min="10"
                            value={p.widthMm}
                            onChange={(e) => {
                              const next = [...pieces];
                              next[idx] = { ...p, widthMm: parseInt(e.target.value, 10) || 10 };
                              setPieces(next);
                            }}
                            className="w-full bg-slate-50 border border-slate-200 rounded-lg px-2 py-1"
                          />
                        </td>
                        <td className="py-2 px-3 text-center">
                          <input
                            type="checkbox"
                            checked={p.respectGrain}
                            onChange={(e) => {
                              const next = [...pieces];
                              next[idx] = { ...p, respectGrain: e.target.checked };
                              setPieces(next);
                            }}
                          />
                        </td>
                        <td className="py-2 px-3">
                          <div className="flex items-center gap-1.5">
                            {(['l1', 'l2', 'a1', 'a2'] as const).map((edgeKey) => {
                              const currentTypes = getPieceEdgeTypes(p);
                              const band = currentTypes[edgeKey];
                              const shortLabel = formatEdgeShortLabel(band);
                              return (
                                <button
                                  key={edgeKey}
                                  type="button"
                                  onClick={() => {
                                    const nextBand = cycleEdgeBand(band);
                                    const updatedEdgeTypes = {
                                      ...currentTypes,
                                      [edgeKey]: nextBand,
                                    };
                                    const next = [...pieces];
                                    next[idx] = {
                                      ...p,
                                      edgeTypes: updatedEdgeTypes,
                                      edges: edgeTypesToBooleans(updatedEdgeTypes),
                                    };
                                    setPieces(next);
                                  }}
                                  title="Clic para cambiar: Sin canto → 0.45 mm → 2 mm"
                                  className={`px-2 py-0.5 rounded font-bold uppercase text-[10px] border whitespace-nowrap transition-colors ${
                                    band === 'grueso_2mm'
                                      ? 'bg-amber-500 text-white border-amber-600'
                                      : band === 'delgado_045'
                                      ? 'bg-[#E6F7F9] text-[#0F828F] border-[#0F828F]'
                                      : 'bg-slate-50 text-slate-400 border-slate-200'
                                  }`}
                                >
                                  {edgeKey}
                                  {band !== 'none' ? `·${shortLabel}` : ''}
                                </button>
                              );
                            })}
                          </div>
                        </td>
                        <td className="py-2 px-3 text-right">
                          <div className="flex items-center justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => handleOpenPieceLabel(p.id)}
                              className="text-slate-500 hover:text-[#0F828F]"
                              title="Generar etiqueta QR imprimible de esta pieza"
                            >
                              <QrCode className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setPieces((prev) => prev.filter((x) => x.id !== p.id))}
                              className="text-slate-400 hover:text-red-600"
                              title="Eliminar pieza"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* BOARD PARAMETERS TAB */}
          {toolTab === 'parameters' && (
            <div className="p-6 space-y-5 text-xs max-w-3xl">
              <div>
                <h2 className="text-base font-extrabold text-slate-900">
                  Parámetros de Tablero, Sierra (Kerf), Umbral de Retal y Costos
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Configura el grosor del disco de sierra y el tamaño mínimo que define si un sobrante ingresa al inventario de retales útiles.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {SHEET_PRESETS.map((pr) => (
                  <button
                    key={pr.label}
                    type="button"
                    onClick={() => {
                      setSheetWidthMm(pr.w);
                      setSheetHeightMm(pr.h);
                      setSelectedSheetIdx(0);
                    }}
                    className={`p-3 rounded-2xl border text-left transition-colors ${
                      sheetWidthMm === pr.w && sheetHeightMm === pr.h
                        ? 'border-[#179BAE] bg-[#E6F7F9]/60 font-bold text-slate-900'
                        : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    {pr.label}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 font-mono tabular-nums">
                <div>
                  <label className="block font-sans font-bold text-slate-700 mb-1">
                    Largo Tablero (mm)
                  </label>
                  <input
                    type="number"
                    value={sheetWidthMm}
                    onChange={(e) => setSheetWidthMm(parseInt(e.target.value, 10) || 1000)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block font-sans font-bold text-slate-700 mb-1">
                    Ancho Tablero (mm)
                  </label>
                  <input
                    type="number"
                    value={sheetHeightMm}
                    onChange={(e) => setSheetHeightMm(parseInt(e.target.value, 10) || 1000)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block font-sans font-bold text-slate-700 mb-1">
                    Sierra / Kerf (mm)
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={kerfMm}
                    onChange={(e) => setKerfMm(parseInt(e.target.value, 10) || 0)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block font-sans font-bold text-slate-700 mb-1">
                    Refilado Borde (mm)
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={trimMarginMm}
                    onChange={(e) => setTrimMarginMm(parseInt(e.target.value, 10) || 0)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block font-sans font-bold text-emerald-800 mb-1">
                    Umbral Retal (mm)
                  </label>
                  <input
                    type="number"
                    min="50"
                    value={umbralRetalUtil}
                    onChange={(e) => setUmbralRetalUtil(parseInt(e.target.value, 10) || 300)}
                    className="w-full bg-emerald-50 border border-emerald-300 rounded-xl px-3 py-2 text-emerald-900 font-bold"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 font-mono tabular-nums pt-2 border-t border-slate-100">
                {showDespiecePrices && (
                  <>
                    <div>
                      <label className="block font-sans font-bold text-slate-700 mb-1">
                        Precio Lámina Nueva ($)
                      </label>
                      <input
                        type="number"
                        value={sheetCost}
                        onChange={(e) => setSheetCost(parseFloat(e.target.value) || 0)}
                        className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2"
                      />
                    </div>
                    <div>
                      <label className="block font-sans font-bold text-[#0F828F] mb-1">
                        Tapacanto 0.45 mm ($ / m)
                      </label>
                      <input
                        type="number"
                        value={edgeBandPrice045}
                        onChange={(e) => setEdgeBandPrice045(parseFloat(e.target.value) || 0)}
                        className="w-full bg-[#E6F7F9]/50 border border-cyan-200 rounded-xl px-3 py-2 text-[#0F828F] font-bold"
                      />
                    </div>
                    <div>
                      <label className="block font-sans font-bold text-amber-700 mb-1">
                        Tapacanto 2 mm ($ / m)
                      </label>
                      <input
                        type="number"
                        value={edgeBandPrice2mm}
                        onChange={(e) => setEdgeBandPrice2mm(parseFloat(e.target.value) || 0)}
                        className="w-full bg-amber-50/70 border border-amber-200 rounded-xl px-3 py-2 text-amber-900 font-bold"
                      />
                    </div>
                  </>
                )}
                <div>
                  <label className="block font-sans font-bold text-slate-700 mb-1">
                    Despunte Canto (mm/lado)
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={despunteCantoMm}
                    onChange={(e) => setDespunteCantoMm(parseInt(e.target.value, 10) || 0)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block font-sans font-bold text-[#8E5F2D] mb-1">
                    Factor Desperdicio Tapacantos (%)
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="40"
                    step="1"
                    value={tapacantosWastePct}
                    onChange={(e) => setTapacantosWastePct(Math.max(0, parseFloat(e.target.value) || 0))}
                    className="w-full bg-[#FAF7F2] border border-[#D8BE9B] rounded-xl px-3 py-2 font-bold text-[#8E5F2D]"
                  />
                </div>
                {showDespiecePrices && (
                  <>
                    <div>
                      <label className="block font-sans font-bold text-slate-700 mb-1">
                        Corte Escuadradora ($ / m)
                      </label>
                      <input
                        type="number"
                        min="0"
                        value={cuttingPricePerMeter}
                        onChange={(e) => setCuttingPricePerMeter(parseFloat(e.target.value) || 0)}
                        className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2"
                      />
                    </div>
                    <div>
                      <label className="block font-sans font-bold text-slate-700 mb-1">
                        Herrajes ($)
                      </label>
                      <input
                        type="number"
                        value={hardwareCost}
                        onChange={(e) => setHardwareCost(parseFloat(e.target.value) || 0)}
                        className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2"
                      />
                    </div>
                    <div>
                      <label className="block font-sans font-bold text-slate-700 mb-1">
                        Laca / Acabado ($)
                      </label>
                      <input
                        type="number"
                        value={lacquerCost}
                        onChange={(e) => setLacquerCost(parseFloat(e.target.value) || 0)}
                        className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2"
                      />
                    </div>
                  </>
                )}
                <div>
                  <label className="block font-sans font-bold text-slate-700 mb-1">
                    Horas Carpintería
                  </label>
                  <input
                    type="number"
                    value={estLaborHours}
                    onChange={(e) => setEstLaborHours(parseFloat(e.target.value) || 0)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2"
                  />
                </div>
                {showDespiecePrices && (
                  <div>
                    <label className="block font-sans font-bold text-slate-700 mb-1">
                      Margen Taller %
                    </label>
                    <input
                      type="number"
                      value={marginPct}
                      onChange={(e) => setMarginPct(parseFloat(e.target.value) || 0)}
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2"
                    />
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-100">
                <div>
                  <label className="block font-sans font-bold text-slate-700 mb-1">
                    Cliente Destino
                  </label>
                  <input
                    type="text"
                    value={clientName}
                    onChange={(e) => setClientName(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block font-sans font-bold text-slate-700 mb-1">
                    Teléfono WhatsApp
                  </label>
                  <input
                    type="text"
                    value={clientPhone}
                    onChange={(e) => setClientPhone(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 font-mono"
                  />
                </div>
              </div>
            </div>
          )}

          {/* REMNANTS TAB */}
          {toolTab === 'remnants' && (
            <div className="p-6 space-y-5 overflow-y-auto">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-extrabold text-slate-900">
                    Retales Útiles Generados & Bodega El Artesano
                  </h2>
                  <p className="text-xs text-slate-500">
                    Todo sobrante ≥ {umbralRetalUtil}×{umbralRetalUtil} mm se clasifica automáticamente como retal inventariable; los recortes menores cuentan como aserrín.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={isApplyingInventory || reporte.retalesGenerados.length === 0}
                    onClick={handleRegisterAllRetalesOnly}
                    className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-bold text-xs rounded-xl flex items-center gap-1.5"
                  >
                    <PackagePlus className="w-4 h-4" />
                    <span>
                      Ingresar Todos los Retales ({reporte.retalesGenerados.length})
                    </span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 font-mono tabular-nums text-xs">
                <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200">
                  <div className="font-sans text-[10px] font-bold uppercase text-emerald-700">
                    Retales Útiles Detectados
                  </div>
                  <div className="text-xl font-black text-emerald-900 mt-0.5">
                    {reporte.retalesGenerados.length} pzas
                  </div>
                </div>
                <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200">
                  <div className="font-sans text-[10px] font-bold uppercase text-slate-500">
                    Área Recuperable Total
                  </div>
                  <div className="text-xl font-black text-slate-900 mt-0.5">
                    {reporte.areaRetalesTotalM2.toFixed(2)} m²
                  </div>
                </div>
                <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200">
                  <div className="font-sans text-[10px] font-bold uppercase text-slate-500">
                    Retales Activos en Bodega
                  </div>
                  <div className="text-xl font-black text-[#179BAE] mt-0.5">
                    {artesanoOffcuts.length} disp.
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Generated Useful Offcuts */}
                <div className="space-y-2.5">
                  <h3 className="text-xs font-extrabold text-slate-700 uppercase">
                    Retales Útiles de este Despiece (≥{umbralRetalUtil} mm)
                  </h3>
                  {reporte.retalesGenerados.length === 0 ? (
                    <div className="p-4 rounded-2xl border border-slate-200 bg-slate-50 text-xs text-slate-500">
                      No se generaron sobrantes mayores o iguales a {umbralRetalUtil}×
                      {umbralRetalUtil} mm en este despiece.
                    </div>
                  ) : (
                    reporte.retalesGenerados.map((r) => (
                      <div
                        key={r.id}
                        className="p-3 rounded-2xl border border-emerald-200 bg-emerald-50/40 flex items-center justify-between gap-2 text-xs"
                      >
                        <div>
                          <div className="font-mono font-bold text-slate-900 tabular-nums">
                            Tablero #{r.tableroNumero} · {r.largoMm} × {r.anchoMm} mm
                          </div>
                          <div className="text-[11px] font-mono text-emerald-700 tabular-nums">
                            {r.areaM2.toFixed(2)} m² · Corte X:{r.ubicacionCorte.x} Y:
                            {r.ubicacionCorte.y} · {r.material}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleSaveSingleRetal(r)}
                          className="px-3 py-1.5 bg-white border border-emerald-300 hover:border-[#179BAE] rounded-xl font-bold text-[11px] flex items-center gap-1 shrink-0"
                        >
                          <PackagePlus className="w-3.5 h-3.5 text-emerald-700" />
                          <span>Guardar</span>
                        </button>
                      </div>
                    ))
                  )}
                </div>

                {/* Live Active Offcuts in Bodega El Artesano */}
                <div className="space-y-2.5">
                  <h3 className="text-xs font-extrabold text-slate-700 uppercase">
                    Retales Activos en Bodega El Artesano ({artesanoOffcuts.length})
                  </h3>
                  {artesanoOffcuts.length === 0 ? (
                    <div className="p-4 rounded-2xl border border-slate-200 bg-slate-50 text-xs text-slate-500">
                      Aún no hay retales disponibles en bodega de El Artesano.
                    </div>
                  ) : (
                    artesanoOffcuts.map((o) => {
                      const areaM2 = ((o.widthMm * o.heightMm) / 1_000_000).toFixed(2);
                      return (
                        <div
                          key={o.id}
                          className="p-3 rounded-2xl border border-slate-200 bg-slate-50 text-xs flex items-center justify-between gap-3"
                        >
                          <div className="min-w-0">
                            <div className="font-bold text-slate-900 truncate">{o.materialName}</div>
                            <div className="font-mono text-[11px] text-[#0F828F] font-bold tabular-nums">
                              {o.widthMm} × {o.heightMm} × {o.thicknessMm}mm · {areaM2} m²
                            </div>
                            <div className="text-[11px] text-slate-500 truncate">
                              {o.notes || o.locationShelf}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => useOffcut(o.id)}
                            className="px-3 py-1.5 bg-[#E6F7F9] hover:bg-cyan-100 text-[#0F828F] font-bold rounded-xl text-[11px] shrink-0"
                          >
                            Usar Retal
                          </button>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            </div>
          )}

          {/* QR PRINTABLE LABELS TAB */}
          {toolTab === 'labels' && (
            <DespieceQrLabelsPanel
              pieces={pieces}
              reporte={reporte}
              projectTitle={projectTitle}
              ordenTrabajoRef={ordenTrabajoRef}
              activeMaterialName={activeMaterialName}
              defaultThicknessMm={selectedMaterial?.thicknessMm || materialThicknessMm}
              focusedPieceId={focusedLabelPieceId}
              initialViewMode={qrInitialViewMode}
              onClearFocus={() => setFocusedLabelPieceId(null)}
              onNotify={showToast}
            />
          )}
        </div>
      </div>

      {/* Excel / CSV / SketchUp Fast Import Modal */}
      {showImportModal && (
        <DespieceImportModal
          defaultMaterialName={activeMaterialName}
          defaultThicknessMm={selectedMaterial?.thicknessMm || materialThicknessMm}
          onImportPieces={handleImportedPieces}
          onClose={() => setShowImportModal(false)}
        />
      )}

      {/* Full-Screen Touch Shop-Floor Saw Mode */}
      {showSawMode && (
        <SawShopFloorMode
          reporte={reporte}
          projectTitle={projectTitle}
          ordenTrabajoRef={ordenTrabajoRef}
          cutPieceIds={cutPieceIds}
          onToggleCutPiece={handleToggleCutPiece}
          onMarkSheetAllCut={handleMarkSheetAllCut}
          onOpenQrLabelsForRetales={() => {
            setShowSawMode(false);
            setQrInitialViewMode('retales');
            setFocusedLabelPieceId(null);
            setToolTab('labels');
          }}
          onClose={() => setShowSawMode(false)}
        />
      )}

      {/* Commercial Client Quote PDF Modal */}
      {showDespiecePrices && showQuotePdfModal && (
        <DespieceQuotePdfModal
          projectTitle={projectTitle}
          ordenTrabajoRef={ordenTrabajoRef}
          pieces={pieces}
          reporte={reporte}
          settings={settings}
          clients={clients}
          selectedClientId={selectedQuoteClientId}
          onSelectClientId={(id) => {
            setSelectedQuoteClientId(id);
            const found = clients.find((c) => c.id === id);
            if (found) {
              setClientName(found.name);
              setClientPhone(found.phone || '+57 ');
            }
          }}
          costs={costs}
          sheetCost={sheetCost}
          edgePrice045={edgeBandPrice045}
          edgePrice2mm={edgeBandPrice2mm}
          cuttingPricePerMeter={cuttingPricePerMeter}
          includeTax={includeTaxInQuote}
          onToggleTax={setIncludeTaxInQuote}
          onSaveToQuotesHistory={handleSaveAsQuoteFromModal}
          onClose={() => setShowQuotePdfModal(false)}
        />
      )}
    </div>
  );
};
