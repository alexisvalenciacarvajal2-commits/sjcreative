import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Boxes,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Download,
  FileCode2,
  Layers,
  ListOrdered,
  Play,
  Scissors,
  Sparkles,
  Wrench,
  X,
} from 'lucide-react';
import { useWorkshop } from '../context/WorkshopContext';
import {
  LaserScrapReason,
  Material,
  Offcut,
  OperationalWorkOrder,
} from '../types';
import { getColombiaDateIso } from '../lib/dateColombia';
import {
  BASE_DATOS_MATERIALES,
  SjMaterialKey,
} from '../lib/pricing/sjCalculator';
import { buildSafeLaserSvgFilename } from '../lib/svgFilename';

interface LaserQueueViewProps {
  onOpenOffcuts?: () => void;
}

const PRIORITY_RANK: Record<OperationalWorkOrder['priority'], number> = {
  urgente: 0,
  alta: 1,
  normal: 2,
  baja: 3,
};

const SCRAP_REASONS: Array<{ id: LaserScrapReason; label: string }> = [
  { id: 'fallo_maquina', label: 'Fallo máquina / corte incompleto' },
  { id: 'fallo_archivo', label: 'Desfase / error de archivo .SVG' },
  { id: 'material_defectuoso', label: 'Lámina doblada / material defectuoso' },
];

function normalizeText(raw: string): string {
  return (raw || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractJobDimensionsCm(
  order: OperationalWorkOrder
): { widthCm: number; heightCm: number } | null {
  if (order.laserDetails?.widthCm && order.laserDetails?.heightCm) {
    return {
      widthCm: Number(order.laserDetails.widthCm),
      heightCm: Number(order.laserDetails.heightCm),
    };
  }
  if (
    order.laserDetails?.attachedSvg?.widthMm &&
    order.laserDetails?.attachedSvg?.heightMm
  ) {
    return {
      widthCm: Number((order.laserDetails.attachedSvg.widthMm / 10).toFixed(1)),
      heightCm: Number((order.laserDetails.attachedSvg.heightMm / 10).toFixed(1)),
    };
  }
  const combined = `${order.title} ${order.description || ''} ${order.materialSpecs || ''}`;
  const cmMatch = combined.match(/(\d+(?:\.\d+)?)\s*[x×]\s*(\d+(?:\.\d+)?)\s*cm/i);
  if (cmMatch) {
    const w = parseFloat(cmMatch[1]);
    const h = parseFloat(cmMatch[2]);
    if (w > 0 && h > 0) return { widthCm: w, heightCm: h };
  }
  const mmMatch = combined.match(/(\d+(?:\.\d+)?)\s*[x×]\s*(\d+(?:\.\d+)?)\s*mm/i);
  if (mmMatch) {
    const w = parseFloat(mmMatch[1]) / 10;
    const h = parseFloat(mmMatch[2]) / 10;
    if (w > 0 && h > 0) {
      return { widthCm: Number(w.toFixed(1)), heightCm: Number(h.toFixed(1)) };
    }
  }
  return null;
}

function estimateOrderAreaCm2(
  order: OperationalWorkOrder,
  dimsCm: { widthCm: number; heightCm: number } | null
): number {
  const qty = Math.max(1, order.quantity || 1);
  if (dimsCm) {
    return Math.round(dimsCm.widthCm * dimsCm.heightCm * qty * 1.15);
  }
  return 400 * qty;
}

function estimateOrderMinutes(order: OperationalWorkOrder): number {
  const qty = Math.max(1, order.quantity || 1);
  const passes = Math.max(1, order.laserDetails?.passes || 1);
  return order.laserDetails?.estimatedMinutes || Math.max(3, Math.round(qty * 2.5 * passes));
}

function formatAreaLabel(areaCm2: number): string {
  if (areaCm2 >= 10000) {
    return `${(areaCm2 / 10000).toFixed(2)} m²`;
  }
  return `${Math.round(areaCm2).toLocaleString('es-CO')} cm²`;
}

function getProcessTags(order: OperationalWorkOrder): string[] {
  if (order.laserDetails?.processes && order.laserDetails.processes.length > 0) {
    return order.laserDetails.processes;
  }
  const tags: string[] = [];
  const passes = Math.max(1, order.laserDetails?.passes || 1);
  const text = `${order.title} ${order.description || ''} ${order.materialSpecs || ''}`.toLowerCase();

  tags.push(passes > 1 ? `CORTE · ${passes} pasadas` : 'CORTE · 1 pasada');
  if (text.includes('marcad') || text.includes('deline') || text.includes('azul')) {
    tags.push('MARCADO');
  }
  if (text.includes('grabad') || text.includes('relleno')) {
    tags.push('GRABADO');
  }
  if (text.includes('laminad') || text.includes('adhesiv') || text.includes('vinil')) {
    tags.push('LAMINADO');
  }
  return tags;
}

interface CanonicalMaterialInfo {
  key: string;
  label: string;
  matchedMaterial: Material | null;
}

function inferSjMaterialKeyFromText(rawText: string): SjMaterialKey | null {
  const text = normalizeText(rawText);
  if (!text) return null;

  if (text.includes('espejo') && text.includes('plata')) return 'acrilico_espejo_plata';
  if (text.includes('espejo') && text.includes('dorad')) return 'acrilico_espejo_dorado';
  if (text.includes('dorad') && (text.includes('acril') || text.includes('espejo'))) {
    return 'acrilico_dorado';
  }
  if (text.includes('acril')) return 'acrilico_3mm';

  if (text.includes('cara blanca') || (text.includes('mdf') && text.includes('blanc'))) {
    return 'mdf_cara_blanca';
  }
  if (text.includes('mdf') && text.includes('9')) return 'mdf_9mm';
  if (text.includes('mdf') && (text.includes('5.5') || text.includes('5,5') || text.includes('5mm'))) {
    return 'mdf_5_5mm';
  }
  if (text.includes('mdf') && text.includes('4')) return 'mdf_4mm';
  if (text.includes('mdf')) return 'mdf_3mm';

  if (text.includes('cartulin')) return 'cartulina';
  if (text.includes('adhesiv') && text.includes('metal')) return 'adhesivo_metalizado';
  if (text.includes('adhesiv') || text.includes('vinil')) return 'adhesivo_color';

  return null;
}

function matchSjMaterialRecord(
  canonicalKey: string,
  label: string,
  specText: string,
  sjMaterials: Material[]
): Material | null {
  if (sjMaterials.length === 0) return null;
  const normSpec = normalizeText(`${label} ${specText}`);

  // 1. Direct name match
  const direct = sjMaterials.find((m) => {
    const nm = normalizeText(m.name);
    return nm === normSpec || normSpec.includes(nm) || nm.includes(normalizeText(label));
  });
  if (direct) return direct;

  // 2. Key-guided match
  if (canonicalKey.startsWith('acrilico_espejo') || canonicalKey === 'acrilico_dorado') {
    const mirror = sjMaterials.find((m) => {
      const nm = normalizeText(m.name);
      return nm.includes('espejo') || nm.includes('dorad');
    });
    if (mirror) return mirror;
  }
  if (canonicalKey.startsWith('acrilico')) {
    const acril = sjMaterials.find((m) => normalizeText(m.name).includes('acril'));
    if (acril) return acril;
  }
  if (canonicalKey === 'mdf_cara_blanca') {
    const whiteMdf = sjMaterials.find((m) => {
      const nm = normalizeText(m.name);
      return nm.includes('mdf') && nm.includes('blanc');
    });
    if (whiteMdf) return whiteMdf;
  }
  if (canonicalKey.startsWith('mdf')) {
    const thicknessHint =
      canonicalKey === 'mdf_9mm'
        ? '9'
        : canonicalKey === 'mdf_5_5mm'
          ? '5'
          : canonicalKey === 'mdf_4mm'
            ? '4'
            : '3';
    const exactMdf = sjMaterials.find((m) => {
      const nm = normalizeText(m.name);
      return nm.includes('mdf') && (nm.includes(thicknessHint) || String(m.thicknessMm).startsWith(thicknessHint));
    });
    if (exactMdf) return exactMdf;
    const anyMdf = sjMaterials.find((m) => normalizeText(m.name).includes('mdf'));
    if (anyMdf) return anyMdf;
  }
  if (canonicalKey === 'cartulina') {
    const cart = sjMaterials.find((m) => normalizeText(m.name).includes('cartulin'));
    if (cart) return cart;
  }
  if (canonicalKey.startsWith('adhesivo')) {
    const adh = sjMaterials.find((m) => {
      const nm = normalizeText(m.name);
      return nm.includes('adhesiv') || nm.includes('vinil');
    });
    if (adh) return adh;
  }

  return null;
}

function resolveCanonicalMaterial(
  order: OperationalWorkOrder,
  sjMaterials: Material[]
): CanonicalMaterialInfo {
  const explicitKey = order.laserDetails?.materialKey as SjMaterialKey | undefined;
  if (explicitKey && BASE_DATOS_MATERIALES[explicitKey]) {
    const matDef = BASE_DATOS_MATERIALES[explicitKey];
    return {
      key: explicitKey,
      label: matDef.nombre,
      matchedMaterial: matchSjMaterialRecord(
        explicitKey,
        matDef.nombre,
        order.materialSpecs || '',
        sjMaterials
      ),
    };
  }

  const inferredKey = inferSjMaterialKeyFromText(
    `${order.materialSpecs || ''} ${order.title || ''}`
  );
  if (inferredKey && BASE_DATOS_MATERIALES[inferredKey]) {
    const matDef = BASE_DATOS_MATERIALES[inferredKey];
    return {
      key: inferredKey,
      label: matDef.nombre,
      matchedMaterial: matchSjMaterialRecord(
        inferredKey,
        matDef.nombre,
        order.materialSpecs || '',
        sjMaterials
      ),
    };
  }

  const rawLabel = (order.materialSpecs || 'Material Láser').trim() || 'Material Láser';
  const normKey = normalizeText(rawLabel) || 'material_laser';
  return {
    key: normKey,
    label: rawLabel,
    matchedMaterial: matchSjMaterialRecord(normKey, rawLabel, rawLabel, sjMaterials),
  };
}

function offcutMatchesMaterialSpec(offcutName: string, specText: string): boolean {
  const o = normalizeText(offcutName);
  const spec = normalizeText(specText);
  if (spec.includes('espejo') || spec.includes('dorad')) {
    return o.includes('espejo') || o.includes('dorad');
  }
  if (spec.includes('acril')) return o.includes('acril');
  if (spec.includes('cara blanca') || (spec.includes('mdf') && spec.includes('blanc'))) {
    return o.includes('cara blanca') || (o.includes('mdf') && o.includes('blanc'));
  }
  if (spec.includes('cartulin')) return o.includes('cartulin');
  if (spec.includes('adhesiv') || spec.includes('vinil')) {
    return o.includes('adhesiv') || o.includes('vinil');
  }
  if (spec.includes('mdf')) return o.includes('mdf');
  return o.includes(spec.slice(0, 8)) || spec.includes(o.slice(0, 8));
}

function findMatchingOffcut(
  order: OperationalWorkOrder,
  dimsCm: { widthCm: number; heightCm: number } | null,
  availableOffcuts: Offcut[]
): Offcut | null {
  if (!dimsCm || availableOffcuts.length === 0) return null;
  const needW = dimsCm.widthCm * 10;
  const needH = dimsCm.heightCm * 10;
  const spec = `${order.materialSpecs || ''} ${order.title}`;

  const candidates = availableOffcuts.filter((o) => {
    if (o.status !== 'disponible') return false;
    const fitsNormal = o.widthMm >= needW && o.heightMm >= needH;
    const fitsRotated = o.widthMm >= needH && o.heightMm >= needW;
    return (fitsNormal || fitsRotated) && offcutMatchesMaterialSpec(o.materialName, spec);
  });

  if (candidates.length === 0) return null;
  candidates.sort((a, b) => a.widthMm * a.heightMm - b.widthMm * b.heightMm);
  return candidates[0];
}

function findSharedBatchOffcut(
  orders: OperationalWorkOrder[],
  materialLabel: string,
  availableOffcuts: Offcut[]
): { offcut: Offcut; usedWidthMm: number; usedHeightMm: number } | null {
  if (orders.length === 0 || availableOffcuts.length === 0) return null;
  const ordersNeedingMaterial = orders.filter((o) => !o.laserDetails?.usedOffcutId);
  if (ordersNeedingMaterial.length === 0) return null;

  let totalAreaMm2 = 0;
  let maxPieceW = 0;
  let maxPieceH = 0;

  for (const o of ordersNeedingMaterial) {
    const dims = extractJobDimensionsCm(o);
    const qty = Math.max(1, o.quantity || 1);
    const pieceW = dims ? Math.round(dims.widthCm * 10) : 200;
    const pieceH = dims ? Math.round(dims.heightCm * 10) : 200;
    maxPieceW = Math.max(maxPieceW, pieceW);
    maxPieceH = Math.max(maxPieceH, pieceH);
    totalAreaMm2 += pieceW * pieceH * qty * 1.15;
  }

  const candidates = availableOffcuts.filter((offcut) => {
    if (offcut.status !== 'disponible') return false;
    if (!offcutMatchesMaterialSpec(offcut.materialName, materialLabel)) return false;
    const offcutArea = offcut.widthMm * offcut.heightMm;
    if (offcutArea < totalAreaMm2) return false;
    const fitsMaxNormal = offcut.widthMm >= maxPieceW && offcut.heightMm >= maxPieceH;
    const fitsMaxRotated = offcut.widthMm >= maxPieceH && offcut.heightMm >= maxPieceW;
    return fitsMaxNormal || fitsMaxRotated;
  });

  if (candidates.length === 0) return null;
  candidates.sort((a, b) => a.widthMm * a.heightMm - b.widthMm * b.heightMm);
  const best = candidates[0];

  // Estimate compact bounding footprint inside the selected offcut for residual recalculation
  const usedWidthMm = Math.min(best.widthMm, Math.max(maxPieceW, Math.round(Math.sqrt(totalAreaMm2))));
  const usedHeightMm = Math.min(
    best.heightMm,
    Math.max(maxPieceH, Math.ceil(totalAreaMm2 / Math.max(1, usedWidthMm)))
  );

  return { offcut: best, usedWidthMm, usedHeightMm };
}

interface MaterialGroupDiagnostic {
  status: 'retal' | 'stock_ok' | 'revisar';
  badgeText: string;
  sharedOffcutMatch: { offcut: Offcut; usedWidthMm: number; usedHeightMm: number } | null;
}

function evaluateMaterialGroupStock(
  orders: OperationalWorkOrder[],
  materialInfo: CanonicalMaterialInfo,
  totalAreaCm2: number,
  availableOffcuts: Offcut[]
): MaterialGroupDiagnostic {
  const sharedOffcutMatch = findSharedBatchOffcut(
    orders,
    materialInfo.label,
    availableOffcuts
  );

  if (sharedOffcutMatch) {
    const o = sharedOffcutMatch.offcut;
    return {
      status: 'retal',
      badgeText: `Cabe en retal (${Math.round(o.widthMm / 10)}×${Math.round(o.heightMm / 10)} cm · ${o.locationShelf})`,
      sharedOffcutMatch,
    };
  }

  const mat = materialInfo.matchedMaterial;
  if (mat) {
    const sheetWcm = (mat.sheetWidthMm || 1200) / 10;
    const sheetHcm = (mat.sheetHeightMm || 1750) / 10;
    const sheetAreaCm2 = Math.max(1000, sheetWcm * sheetHcm);
    const sheetsNeeded = totalAreaCm2 / sheetAreaCm2;
    const stockFormatted = Number(mat.stockQty.toFixed(1));

    if (mat.stockQty >= Math.max(0.05, sheetsNeeded) && mat.stockQty > mat.minStockAlert) {
      return {
        status: 'stock_ok',
        badgeText: `Stock suficiente (${stockFormatted} lám.)`,
        sharedOffcutMatch: null,
      };
    }

    return {
      status: 'revisar',
      badgeText:
        mat.stockQty <= 0
          ? 'Revisar stock (sin láminas)'
          : `Revisar stock (${stockFormatted} lám. disp.)`,
      sharedOffcutMatch: null,
    };
  }

  return {
    status: 'revisar',
    badgeText: 'Revisar stock en estante',
    sharedOffcutMatch: null,
  };
}

function downloadLightBurnSvg(filename: string, svgContent: string) {
  const safeName = filename.toLowerCase().endsWith('.svg') ? filename : `${filename}.svg`;
  const blob = new Blob([svgContent], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = safeName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function getSvgPreviewDataUrl(svgContent: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgContent)}`;
}

export const LaserQueueView: React.FC<LaserQueueViewProps> = ({ onOpenOffcuts }) => {
  const {
    operationalOrders,
    offcuts,
    materials,
    ruijieMachine,
    completeLaserOrderFromStation,
    assignOrderOffcutMetadata,
    updateLaserBatchStatus,
    completeLaserBatchFromStation,
    reportLaserScrap,
    assignOffcutToProduction,
    resetLaserMaintenanceCycle,
    showToast,
  } = useWorkshop();

  const [queueFilter, setQueueFilter] = useState<'pending' | 'done_today'>('pending');
  const [queueViewMode, setQueueViewMode] = useState<'queue' | 'material'>('queue');
  const [selectedOrderIds, setSelectedOrderIds] = useState<string[]>([]);
  const [useSharedBatchOffcut, setUseSharedBatchOffcut] = useState<boolean>(false);
  const [busyOrderId, setBusyOrderId] = useState<string | null>(null);
  const [batchBusy, setBatchBusy] = useState<boolean>(false);

  // Preventive maintenance collapsible checklist (Ruijie 1390)
  const weightedMinutes =
    ruijieMachine.weightedMaintenanceMinutes ?? ruijieMachine.maintenanceCycleMinutes ?? 0;
  const maintenanceHours = Number((weightedMinutes / 60).toFixed(1));
  const maintenanceDue = maintenanceHours >= 15;
  const [careOpen, setCareOpen] = useState<boolean>(maintenanceDue);
  const [careChecks, setCareChecks] = useState({
    optics: false,
    focus: false,
    chiller: false,
  });

  // Scrap modal state
  const [scrapOrder, setScrapOrder] = useState<OperationalWorkOrder | null>(null);
  const [scrapMaterialId, setScrapMaterialId] = useState<string>('');
  const [scrapWidthCm, setScrapWidthCm] = useState<string>('20');
  const [scrapHeightCm, setScrapHeightCm] = useState<string>('20');
  const [scrapReason, setScrapReason] = useState<LaserScrapReason>('fallo_maquina');
  const [scrapNotes, setScrapNotes] = useState<string>('');
  const [submittingScrap, setSubmittingScrap] = useState(false);

  const sjMaterials = useMemo(
    () => materials.filter((m) => m.negocioId === 'sj_creative'),
    [materials]
  );

  const sjOffcuts = useMemo(
    () => offcuts.filter((o) => o.negocioId === 'sj_creative' && o.status === 'disponible'),
    [offcuts]
  );

  const todayIso = getColombiaDateIso();

  const { pendingOrders, doneTodayOrders, nextBatchNumber } = useMemo(() => {
    const sjOrders = operationalOrders.filter((o) => o.negocioResponsable === 'sj_creative');

    const pending = sjOrders
      .filter(
        (o) =>
          o.status !== 'listo_entrega' &&
          o.status !== 'entregado' &&
          o.status !== 'pendiente_validacion_abono'
      )
      .sort((a, b) => {
        const prDiff = (PRIORITY_RANK[a.priority] ?? 2) - (PRIORITY_RANK[b.priority] ?? 2);
        if (prDiff !== 0) return prDiff;
        const dateA = `${a.promiseDate || '9999-12-31'} ${a.promiseTime || '23:59'}`;
        const dateB = `${b.promiseDate || '9999-12-31'} ${b.promiseTime || '23:59'}`;
        return dateA.localeCompare(dateB);
      });

    const doneToday = sjOrders
      .filter((o) => o.status === 'listo_entrega' || o.completedAt === todayIso)
      .sort((a, b) => (b.completedAt || '').localeCompare(a.completedAt || ''));

    let maxBatchNum = 0;
    for (const o of sjOrders) {
      const m = (o.laserDetails?.batchLabel || '').match(/Tanda\s*#(\d+)/i);
      if (m) {
        maxBatchNum = Math.max(maxBatchNum, parseInt(m[1], 10) || 0);
      }
    }

    return {
      pendingOrders: pending,
      doneTodayOrders: doneToday,
      nextBatchNumber: maxBatchNum + 1,
    };
  }, [operationalOrders, todayIso]);

  // Keep selection strictly synced with currently pending orders
  useEffect(() => {
    const pendingIdSet = new Set(pendingOrders.map((o) => o.id));
    setSelectedOrderIds((prev) => {
      const next = prev.filter((id) => pendingIdSet.has(id));
      return next.length === prev.length ? prev : next;
    });
  }, [pendingOrders]);

  // Precompute canonical material info for every pending order
  const orderMaterialMap = useMemo(() => {
    const map = new Map<string, CanonicalMaterialInfo>();
    for (const o of pendingOrders) {
      map.set(o.id, resolveCanonicalMaterial(o, sjMaterials));
    }
    return map;
  }, [pendingOrders, sjMaterials]);

  // Build ordered material groups (ordered by first/highest-priority appearance in pendingOrders)
  const materialGroups = useMemo(() => {
    const groupsMap = new Map<
      string,
      {
        materialInfo: CanonicalMaterialInfo;
        orders: OperationalWorkOrder[];
        totalAreaCm2: number;
        totalMinutes: number;
        svgReadyCount: number;
      }
    >();

    for (const order of pendingOrders) {
      const matInfo = orderMaterialMap.get(order.id) || resolveCanonicalMaterial(order, sjMaterials);
      const dims = extractJobDimensionsCm(order);
      const area = order.laserDetails?.usedOffcutId ? 0 : estimateOrderAreaCm2(order, dims);
      const mins = estimateOrderMinutes(order);
      const hasSvg = Boolean(order.laserDetails?.attachedSvg);

      const existing = groupsMap.get(matInfo.key);
      if (existing) {
        existing.orders.push(order);
        existing.totalAreaCm2 += area;
        existing.totalMinutes += mins;
        if (hasSvg) existing.svgReadyCount += 1;
      } else {
        groupsMap.set(matInfo.key, {
          materialInfo: matInfo,
          orders: [order],
          totalAreaCm2: area,
          totalMinutes: mins,
          svgReadyCount: hasSvg ? 1 : 0,
        });
      }
    }

    return Array.from(groupsMap.values()).map((g) => ({
      ...g,
      diagnostic: evaluateMaterialGroupStock(
        g.orders,
        g.materialInfo,
        g.totalAreaCm2,
        sjOffcuts
      ),
    }));
  }, [pendingOrders, orderMaterialMap, sjMaterials, sjOffcuts]);

  // Non-intrusive suggestions: only groups with 2+ pending orders of the same material
  const batchSuggestions = useMemo(
    () => materialGroups.filter((g) => g.orders.length >= 2),
    [materialGroups]
  );

  // Active selection & batch metadata
  const selectedOrders = useMemo(
    () => pendingOrders.filter((o) => selectedOrderIds.includes(o.id)),
    [pendingOrders, selectedOrderIds]
  );

  const lockedMaterialKey = useMemo(() => {
    if (selectedOrders.length === 0) return null;
    return orderMaterialMap.get(selectedOrders[0].id)?.key || null;
  }, [selectedOrders, orderMaterialMap]);

  const activeBatchSummary = useMemo(() => {
    if (selectedOrders.length === 0) return null;
    const matInfo =
      orderMaterialMap.get(selectedOrders[0].id) ||
      resolveCanonicalMaterial(selectedOrders[0], sjMaterials);

    let totalAreaCm2 = 0;
    let totalMinutes = 0;
    let svgCount = 0;

    for (const o of selectedOrders) {
      const dims = extractJobDimensionsCm(o);
      if (!o.laserDetails?.usedOffcutId) {
        totalAreaCm2 += estimateOrderAreaCm2(o, dims);
      }
      totalMinutes += estimateOrderMinutes(o);
      if (o.laserDetails?.attachedSvg) svgCount += 1;
    }

    const diagnostic = evaluateMaterialGroupStock(
      selectedOrders,
      matInfo,
      totalAreaCm2,
      sjOffcuts
    );

    const existingBatchLabel = selectedOrders.find((o) => o.laserDetails?.batchLabel)?.laserDetails
      ?.batchLabel;
    const batchLabel = existingBatchLabel || `Tanda #${nextBatchNumber} · ${matInfo.label}`;
    const allInMachine = selectedOrders.every((o) => o.status === 'mecanizado');

    return {
      materialInfo: matInfo,
      totalAreaCm2,
      totalMinutes,
      svgCount,
      diagnostic,
      batchLabel,
      allInMachine,
    };
  }, [selectedOrders, orderMaterialMap, sjMaterials, sjOffcuts, nextBatchNumber]);

  // Reset shared offcut toggle whenever selection no longer has a matching shared offcut
  useEffect(() => {
    if (!activeBatchSummary?.diagnostic.sharedOffcutMatch) {
      setUseSharedBatchOffcut(false);
    }
  }, [activeBatchSummary?.diagnostic.sharedOffcutMatch?.offcut.id]);

  const toggleSelectOrder = (order: OperationalWorkOrder) => {
    const matKey = orderMaterialMap.get(order.id)?.key;
    if (selectedOrderIds.includes(order.id)) {
      setSelectedOrderIds((prev) => prev.filter((id) => id !== order.id));
      return;
    }
    if (lockedMaterialKey && matKey && matKey !== lockedMaterialKey) {
      showToast('Solo puedes agrupar en una tanda pedidos del mismo material.', 'warning');
      return;
    }
    setSelectedOrderIds((prev) => [...prev, order.id]);
  };

  const selectGroupForBatch = (groupOrderIds: string[]) => {
    const allSelected =
      groupOrderIds.length > 0 &&
      groupOrderIds.every((id) => selectedOrderIds.includes(id)) &&
      selectedOrderIds.length === groupOrderIds.length;
    if (allSelected) {
      setSelectedOrderIds([]);
    } else {
      setSelectedOrderIds(groupOrderIds);
    }
  };

  const handleUseOffcut = async (
    order: OperationalWorkOrder,
    offcut: Offcut,
    dimsCm: { widthCm: number; heightCm: number }
  ) => {
    setBusyOrderId(order.id);
    try {
      const offcutLabel = `${offcut.materialName} (${Math.round(offcut.widthMm / 10)}×${Math.round(offcut.heightMm / 10)} cm · ${offcut.locationShelf})`;
      await assignOffcutToProduction({
        offcutId: offcut.id,
        usedWidthMm: Math.round(dimsCm.widthCm * 10),
        usedHeightMm: Math.round(dimsCm.heightCm * 10),
        contextLabel: `${order.orderNumber} · ${order.title}`,
      });
      await assignOrderOffcutMetadata(order.id, {
        offcutId: offcut.id,
        offcutLabel,
      });
    } finally {
      setBusyOrderId(null);
    }
  };

  const handleToggleSingleMachineStatus = async (order: OperationalWorkOrder) => {
    setBusyOrderId(order.id);
    try {
      const nextStatus = order.status === 'mecanizado' ? 'en_cola' : 'mecanizado';
      await updateLaserBatchStatus({
        orderIds: [order.id],
        status: nextStatus,
      });
    } finally {
      setBusyOrderId(null);
    }
  };

  const handleCompleteOrder = async (
    order: OperationalWorkOrder,
    dimsCm: { widthCm: number; heightCm: number } | null
  ) => {
    setBusyOrderId(order.id);
    try {
      const usedRetalLabel = order.laserDetails?.usedOffcutLabel;
      const areaCm2 = usedRetalLabel ? 0 : estimateOrderAreaCm2(order, dimsCm);
      const tubeMinutes = estimateOrderMinutes(order);

      await completeLaserOrderFromStation(order.id, {
        areaCm2,
        tubeMinutes,
        materialSpecs: order.materialSpecs,
        notes: usedRetalLabel
          ? `Cortado con retal: ${usedRetalLabel}`
          : 'Cortado en LightBurn (Ruijie 1390)',
      });
      setSelectedOrderIds((prev) => prev.filter((id) => id !== order.id));
    } finally {
      setBusyOrderId(null);
    }
  };

  const handleDownloadBatchSvgs = () => {
    if (selectedOrders.length === 0) return;
    const withSvg = selectedOrders.filter((o) => Boolean(o.laserDetails?.attachedSvg));
    if (withSvg.length === 0) {
      showToast('Ningún pedido de la tanda tiene archivo .SVG adjunto todavía.', 'warning');
      return;
    }

    withSvg.forEach((order, idx) => {
      const svg = order.laserDetails!.attachedSvg!;
      const safeName = buildSafeLaserSvgFilename({
        folio: order.orderNumber,
        material: order.materialSpecs,
        widthMm: svg.widthMm,
        heightMm: svg.heightMm,
        widthCm: order.laserDetails?.widthCm,
        heightCm: order.laserDetails?.heightCm,
        fallbackName: svg.filename,
      });
      setTimeout(() => {
        downloadLightBurnSvg(safeName, svg.svgContent);
      }, idx * 160);
    });

    const missing = selectedOrders.length - withSvg.length;
    showToast(
      missing > 0
        ? `Descargando ${withSvg.length} archivo(s) .SVG (1:1 mm). ${missing} pedido(s) sin .SVG adjunto.`
        : `Descargando ${withSvg.length} archivo(s) .SVG listos para LightBurn.`,
      'success'
    );
  };

  const handleToggleBatchMachineStatus = async () => {
    if (!activeBatchSummary || selectedOrders.length === 0) return;
    setBatchBusy(true);
    try {
      const nextStatus = activeBatchSummary.allInMachine ? 'en_cola' : 'mecanizado';
      const batchId = `batch-${Date.now()}`;
      await updateLaserBatchStatus({
        orderIds: selectedOrders.map((o) => o.id),
        status: nextStatus,
        batchId,
        batchLabel: activeBatchSummary.batchLabel,
      });
    } finally {
      setBatchBusy(false);
    }
  };

  const handleCompleteBatch = async () => {
    if (!activeBatchSummary || selectedOrders.length === 0) return;
    setBatchBusy(true);
    try {
      const sharedMatch =
        useSharedBatchOffcut && activeBatchSummary.diagnostic.sharedOffcutMatch
          ? activeBatchSummary.diagnostic.sharedOffcutMatch
          : null;

      const items = selectedOrders.map((order) => {
        const dimsCm = extractJobDimensionsCm(order);
        const alreadyRetal = Boolean(order.laserDetails?.usedOffcutId);
        return {
          orderId: order.id,
          areaCm2: alreadyRetal || sharedMatch ? 0 : estimateOrderAreaCm2(order, dimsCm),
          tubeMinutes: estimateOrderMinutes(order),
          materialSpecs: order.materialSpecs,
          notes: sharedMatch
            ? `${activeBatchSummary.batchLabel} · Retal compartido ${sharedMatch.offcut.materialName}`
            : order.laserDetails?.usedOffcutLabel
              ? `${activeBatchSummary.batchLabel} · Retal: ${order.laserDetails.usedOffcutLabel}`
              : `${activeBatchSummary.batchLabel} · Cortado en LightBurn (Ruijie 1390)`,
        };
      });

      await completeLaserBatchFromStation({
        items,
        batchLabel: activeBatchSummary.batchLabel,
        sharedOffcut: sharedMatch
          ? {
              offcutId: sharedMatch.offcut.id,
              offcutLabel: `${sharedMatch.offcut.materialName} (${Math.round(sharedMatch.offcut.widthMm / 10)}×${Math.round(sharedMatch.offcut.heightMm / 10)} cm · ${sharedMatch.offcut.locationShelf})`,
              usedWidthMm: sharedMatch.usedWidthMm,
              usedHeightMm: sharedMatch.usedHeightMm,
            }
          : undefined,
      });

      setSelectedOrderIds([]);
      setUseSharedBatchOffcut(false);
    } finally {
      setBatchBusy(false);
    }
  };

  const openScrapModal = (order: OperationalWorkOrder) => {
    const dims = extractJobDimensionsCm(order);
    setScrapOrder(order);
    setScrapWidthCm(dims ? String(Math.round(dims.widthCm)) : '20');
    setScrapHeightCm(dims ? String(Math.round(dims.heightCm)) : '20');
    const matched = sjMaterials.find((m) =>
      order.materialSpecs.toLowerCase().includes(m.name.toLowerCase().slice(0, 8))
    );
    setScrapMaterialId(matched?.id || sjMaterials[0]?.id || '');
    setScrapReason('fallo_maquina');
    setScrapNotes('');
  };

  const handleSubmitScrap = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!scrapOrder) return;
    const w = Math.max(1, Number(scrapWidthCm) || 0);
    const h = Math.max(1, Number(scrapHeightCm) || 0);
    const mat = sjMaterials.find((m) => m.id === scrapMaterialId);
    setSubmittingScrap(true);
    try {
      await reportLaserScrap({
        materialId: mat?.id,
        materialName: mat?.name || scrapOrder.materialSpecs || 'Material Láser',
        widthCm: w,
        heightCm: h,
        reason: scrapReason,
        notes: `${scrapOrder.orderNumber}${scrapNotes.trim() ? ` · ${scrapNotes.trim()}` : ''}`,
      });
      setScrapOrder(null);
    } finally {
      setSubmittingScrap(false);
    }
  };

  const handleRegisterMaintenance = () => {
    resetLaserMaintenanceCycle();
    setCareChecks({ optics: false, focus: false, chiller: false });
    setCareOpen(false);
  };

  const maintenancePct = Math.min(100, Math.round((maintenanceHours / 15) * 100));

  const renderOrderCard = (order: OperationalWorkOrder, queuePosition?: number) => {
    const dimsCm = extractJobDimensionsCm(order);
    const processTags = getProcessTags(order);
    const attachedSvg = order.laserDetails?.attachedSvg;
    const photoUrl = order.referencePhotos?.[0]?.url;
    const persistedOffcutLabel = order.laserDetails?.usedOffcutLabel;
    const matchingOffcut =
      queueFilter === 'pending' && !persistedOffcutLabel
        ? findMatchingOffcut(order, dimsCm, sjOffcuts)
        : null;
    const isBusy = busyOrderId === order.id || batchBusy;
    const isUrgent = order.priority === 'urgente' || order.priority === 'alta';
    const isInMachine = order.status === 'mecanizado';
    const isSelected = selectedOrderIds.includes(order.id);
    const orderMatKey = orderMaterialMap.get(order.id)?.key;
    const checkboxDisabled =
      queueFilter === 'pending' &&
      Boolean(lockedMaterialKey) &&
      !isSelected &&
      orderMatKey !== lockedMaterialKey;

    return (
      <article
        key={order.id}
        className={`rounded-2xl border bg-white p-3.5 sm:p-4 shadow-2xs space-y-3 transition-colors ${
          isSelected
            ? 'border-[#229BB1] ring-2 ring-[#229BB1]/20 bg-[#F7FCFD]'
            : isInMachine
              ? 'border-amber-300 bg-amber-50/20'
              : 'border-[#DDE8EC]'
        }`}
      >
        {/* 1. Title, Optional Batch Checkbox, Client, Delivery, Material & Exact Dimensions */}
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2.5">
          <div className="flex items-start gap-2.5 min-w-0 flex-1">
            {queueFilter === 'pending' && (
              <button
                type="button"
                disabled={checkboxDisabled}
                onClick={() => toggleSelectOrder(order)}
                title={
                  checkboxDisabled
                    ? 'Solo puedes agrupar pedidos del mismo material'
                    : isSelected
                      ? 'Quitar de la tanda'
                      : 'Seleccionar para tanda del mismo material'
                }
                aria-label={isSelected ? 'Quitar de la tanda' : 'Seleccionar para tanda'}
                className={`mt-0.5 w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition ${
                  isSelected
                    ? 'bg-[#0E5D6D] border-[#0E5D6D] text-white'
                    : checkboxDisabled
                      ? 'bg-slate-100 border-slate-200 text-slate-300 cursor-not-allowed'
                      : 'bg-white border-slate-300 hover:border-[#229BB1]'
                }`}
              >
                {isSelected && <Check className="w-3.5 h-3.5" />}
              </button>
            )}

            <div className="min-w-0 space-y-1 flex-1">
              <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold">
                {typeof queuePosition === 'number' && (
                  <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 tabular-nums">
                    #{queuePosition}
                  </span>
                )}
                <span className="text-[#0E5D6D] tabular-nums">{order.orderNumber}</span>
                <span className="text-slate-300">·</span>
                <span className="text-slate-700 truncate">{order.clientName}</span>
                {isInMachine && queueFilter === 'pending' && (
                  <span className="px-2 py-0.5 rounded-md bg-amber-100 text-amber-800 border border-amber-300 text-[10px] font-extrabold uppercase tracking-wide">
                    En Máquina
                  </span>
                )}
                {order.laserDetails?.batchLabel && (
                  <span className="px-2 py-0.5 rounded-md bg-[#EAF6F9] text-[#0E5D6D] border border-[#BDE0E8] text-[10px] font-extrabold">
                    {order.laserDetails.batchLabel}
                  </span>
                )}
                {isUrgent && (
                  <>
                    <span className="text-slate-300">·</span>
                    <span className="text-rose-600 uppercase tracking-wide">
                      {order.priority}
                    </span>
                  </>
                )}
                {order.alertLabel && order.status !== 'listo_entrega' && (
                  <>
                    <span className="text-slate-300">·</span>
                    <span
                      className={
                        order.alertLabel === 'RETRASADO' || order.alertLabel === 'HOY'
                          ? 'text-rose-600'
                          : 'text-amber-700'
                      }
                    >
                      {order.alertLabel}
                    </span>
                  </>
                )}
              </div>

              <h2 className="text-base font-extrabold text-slate-900 leading-snug">
                {order.title}
              </h2>

              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-600">
                <span className="inline-flex items-center gap-1 font-bold text-slate-800">
                  <Layers className="w-3.5 h-3.5 text-[#229BB1]" />
                  {order.materialSpecs}
                </span>
                <span className="text-slate-300">·</span>
                <span className="font-bold text-slate-800 tabular-nums">
                  Cant: {order.quantity}
                </span>
                {dimsCm && (
                  <>
                    <span className="text-slate-300">·</span>
                    <span className="font-extrabold text-[#0E5D6D] tabular-nums">
                      {dimsCm.widthCm} × {dimsCm.heightCm} cm
                    </span>
                  </>
                )}
                <span className="text-slate-300">·</span>
                <span className="text-slate-500 tabular-nums">
                  ~{estimateOrderMinutes(order)} min
                </span>
              </div>
            </div>
          </div>

          {/* Delivery Date & Time */}
          <div className="flex items-center gap-1.5 text-xs font-bold text-slate-700 bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-1.5 shrink-0 self-start tabular-nums">
            <Clock className="w-3.5 h-3.5 text-[#229BB1]" />
            <span>{order.promiseDate}</span>
            {order.promiseTime && <span className="text-slate-400">· {order.promiseTime}</span>}
          </div>
        </div>

        {/* 2. Clear Process Tags (CORTE · pasadas, MARCADO, GRABADO, LAMINADO) */}
        <div className="flex flex-wrap items-center gap-1.5">
          {processTags.map((tag) => {
            const isCut = tag.startsWith('CORTE');
            const isMark = tag.includes('MARCADO');
            const isEngrave = tag.includes('GRABADO');
            return (
              <span
                key={tag}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-extrabold tracking-wide border ${
                  isCut
                    ? 'bg-slate-900 text-white border-slate-900'
                    : isMark
                      ? 'bg-blue-50 text-blue-800 border-blue-200'
                      : isEngrave
                        ? 'bg-amber-50 text-amber-800 border-amber-200'
                        : 'bg-teal-50 text-[#0E5D6D] border-[#BDE0E8]'
                }`}
              >
                {tag}
              </span>
            );
          })}
        </div>

        {/* Optional brief operator note if present */}
        {order.description && order.description.trim() !== order.title.trim() && (
          <p className="text-xs text-slate-600 leading-relaxed line-clamp-2">
            {order.description}
          </p>
        )}

        {/* 3. Single-Line Offcut Compatibility Alert (Persisted across reload) */}
        {persistedOffcutLabel ? (
          <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-2 flex items-center gap-2 text-xs font-bold text-emerald-800">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span className="truncate">Retal asignado: {persistedOffcutLabel}</span>
          </div>
        ) : matchingOffcut && dimsCm ? (
          <div className="rounded-xl bg-[#EAF6F9] border border-[#BDE0E8] px-3 py-2 flex items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 min-w-0 text-[#0E5D6D] font-bold">
              <Boxes className="w-4 h-4 text-[#229BB1] shrink-0" />
              <span className="truncate">
                Retal disponible: {matchingOffcut.materialName}{' '}
                <span className="tabular-nums">
                  ({Math.round(matchingOffcut.widthMm / 10)}×{Math.round(matchingOffcut.heightMm / 10)} cm · {matchingOffcut.locationShelf})
                </span>
              </span>
            </div>
            <button
              type="button"
              disabled={isBusy}
              onClick={() => handleUseOffcut(order, matchingOffcut, dimsCm)}
              className="min-h-[30px] px-2.5 rounded-lg bg-[#0E5D6D] hover:bg-[#0B4B58] text-white text-[11px] font-extrabold shrink-0 whitespace-nowrap disabled:opacity-50"
            >
              Usar retal
            </button>
          </div>
        ) : null}

        {/* 4. Pre-design Thumbnail + 1-Click LightBurn .SVG Download */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 pt-0.5">
          {(attachedSvg || photoUrl) && (
            <div className="w-full sm:w-20 h-20 rounded-xl border border-slate-200 bg-slate-50 overflow-hidden flex items-center justify-center shrink-0 p-1">
              <img
                src={attachedSvg ? getSvgPreviewDataUrl(attachedSvg.svgContent) : photoUrl}
                alt={`Pre-diseño ${order.orderNumber}`}
                className="w-full h-full object-contain"
              />
            </div>
          )}

          {attachedSvg ? (
            <button
              type="button"
              onClick={() => {
                const safeName = buildSafeLaserSvgFilename({
                  folio: order.orderNumber,
                  material: order.materialSpecs,
                  widthMm: attachedSvg.widthMm,
                  heightMm: attachedSvg.heightMm,
                  widthCm: order.laserDetails?.widthCm,
                  heightCm: order.laserDetails?.heightCm,
                  fallbackName: attachedSvg.filename,
                });
                downloadLightBurnSvg(safeName, attachedSvg.svgContent);
                showToast(
                  `Descargado ${safeName} (escala 1:1 mm para LightBurn)`,
                  'success'
                );
              }}
              className="flex-1 min-h-[46px] px-4 py-2.5 rounded-xl bg-[#229BB1] hover:bg-[#198296] text-white font-extrabold text-sm flex items-center justify-center gap-2 shadow-xs transition active:scale-[0.99]"
            >
              <Download className="w-4 h-4 shrink-0" />
              <span className="truncate">Descargar .SVG listo para LightBurn</span>
              <span className="hidden sm:inline text-[11px] font-bold opacity-90 tabular-nums shrink-0">
                ({Math.round(attachedSvg.widthMm)}×{Math.round(attachedSvg.heightMm)} mm)
              </span>
            </button>
          ) : (
            <div className="flex-1 min-h-[44px] px-3.5 py-2 rounded-xl border border-dashed border-slate-300 bg-slate-50 text-slate-500 text-xs font-semibold flex items-center gap-2">
              <FileCode2 className="w-4 h-4 text-slate-400 shrink-0" />
              <span>Pendiente archivo .SVG desde Mostrador (Planos .SVG)</span>
            </div>
          )}
        </div>

        {/* 5. Station Action Buttons (Pending orders only) */}
        {queueFilter === 'pending' && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1 border-t border-slate-100">
            <button
              type="button"
              disabled={isBusy}
              onClick={() => handleToggleSingleMachineStatus(order)}
              className={`min-h-[42px] px-3 rounded-xl border text-xs font-extrabold flex items-center justify-center gap-1.5 transition disabled:opacity-50 ${
                isInMachine
                  ? 'border-amber-300 bg-amber-100 text-amber-900 hover:bg-amber-200'
                  : 'border-[#BDE0E8] bg-[#EAF6F9] text-[#0E5D6D] hover:bg-[#D8EFF4]'
              }`}
            >
              <Play className="w-3.5 h-3.5 shrink-0" />
              <span>{isInMachine ? 'Volver a En Cola' : 'Pasar a En Máquina'}</span>
            </button>

            <button
              type="button"
              disabled={isBusy}
              onClick={() => handleCompleteOrder(order, dimsCm)}
              className="min-h-[42px] px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-extrabold flex items-center justify-center gap-1.5 transition disabled:opacity-50"
            >
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{busyOrderId === order.id ? 'Procesando...' : 'Marcar Terminado'}</span>
            </button>

            <button
              type="button"
              disabled={isBusy}
              onClick={() => openScrapModal(order)}
              className="min-h-[42px] px-3 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-extrabold flex items-center justify-center gap-1.5 transition disabled:opacity-50"
            >
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>Reportar Merma</span>
            </button>
          </div>
        )}

        {queueFilter === 'done_today' && (
          <div className="pt-1 border-t border-slate-100 flex items-center justify-between text-xs font-bold text-emerald-700">
            <span className="inline-flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5" />
              Terminado · Mostrador notificado
            </span>
            {order.completedAt && (
              <span className="text-slate-400 tabular-nums">{order.completedAt}</span>
            )}
          </div>
        )}
      </article>
    );
  };

  return (
    <div className="max-w-5xl mx-auto space-y-4">
      {/* Compact Header & Filter/View Toggles */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-xl brand-petrol-surface text-white flex items-center justify-center shrink-0">
            <Scissors className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h1 className="text-lg sm:text-xl font-extrabold text-slate-900 tracking-tight leading-tight">
              Cola Láser · Ruijie 1390
            </h1>
            <p className="text-xs text-slate-500 font-medium">
              {pendingOrders.length} en cola · Orden por prioridad y entrega · Agrupación opcional por material
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center p-1 bg-slate-100 rounded-xl text-xs">
            <button
              type="button"
              onClick={() => setQueueFilter('pending')}
              className={`min-h-[34px] px-3 rounded-lg font-bold transition whitespace-nowrap tabular-nums ${
                queueFilter === 'pending'
                  ? 'bg-white text-[#0E5D6D] shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Pendientes ({pendingOrders.length})
            </button>
            <button
              type="button"
              onClick={() => setQueueFilter('done_today')}
              className={`min-h-[34px] px-3 rounded-lg font-bold transition whitespace-nowrap tabular-nums ${
                queueFilter === 'done_today'
                  ? 'bg-white text-emerald-700 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Listos ({doneTodayOrders.length})
            </button>
          </div>

          {queueFilter === 'pending' && (
            <div className="inline-flex items-center p-1 bg-slate-100 rounded-xl text-xs">
              <button
                type="button"
                onClick={() => setQueueViewMode('queue')}
                className={`min-h-[34px] px-2.5 rounded-lg font-bold transition inline-flex items-center gap-1.5 whitespace-nowrap ${
                  queueViewMode === 'queue'
                    ? 'bg-white text-[#0E5D6D] shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <ListOrdered className="w-3.5 h-3.5" />
                <span>Orden de cola</span>
              </button>
              <button
                type="button"
                onClick={() => setQueueViewMode('material')}
                className={`min-h-[34px] px-2.5 rounded-lg font-bold transition inline-flex items-center gap-1.5 whitespace-nowrap ${
                  queueViewMode === 'material'
                    ? 'bg-white text-[#0E5D6D] shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Layers className="w-3.5 h-3.5" />
                <span>Agrupar por material</span>
              </button>
            </div>
          )}

          {onOpenOffcuts && (
            <button
              type="button"
              onClick={onOpenOffcuts}
              className="min-h-[36px] px-3 rounded-xl border border-[#DAE6EA] bg-white hover:bg-[#EAF6F9] text-xs font-bold text-[#0E5D6D] inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Boxes className="w-3.5 h-3.5 text-[#229BB1]" />
              <span className="hidden sm:inline">Retales ({sjOffcuts.length})</span>
              <span className="sm:hidden tabular-nums">{sjOffcuts.length}</span>
            </button>
          )}
        </div>
      </div>

      {/* Collapsible Ruijie 1390 Quick Care Checklist */}
      <div
        className={`rounded-2xl border bg-white transition-colors ${
          maintenanceDue ? 'border-amber-300 bg-amber-50/40' : 'border-[#E2ECEF]'
        }`}
      >
        <button
          type="button"
          onClick={() => setCareOpen((v) => !v)}
          className="w-full px-3.5 py-2.5 flex items-center justify-between gap-3 text-left"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <Wrench
              className={`w-4 h-4 shrink-0 ${
                maintenanceDue ? 'text-amber-600' : 'text-[#229BB1]'
              }`}
            />
            <span className="text-xs font-extrabold text-slate-900 truncate">
              Cuidado Rápido de la Ruijie 1390
            </span>
            <span
              className={`text-[11px] font-bold tabular-nums shrink-0 ${
                maintenanceDue ? 'text-amber-700' : 'text-slate-500'
              }`}
            >
              · {maintenanceHours} / 15.0 h eq.
            </span>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <div className="hidden sm:block w-24 h-1.5 rounded-full bg-slate-200 overflow-hidden">
              <div
                className={`h-full rounded-full transition-all ${
                  maintenanceDue ? 'bg-amber-500' : 'bg-[#229BB1]'
                }`}
                style={{ width: `${maintenancePct}%` }}
              />
            </div>
            {careOpen ? (
              <ChevronUp className="w-4 h-4 text-slate-400" />
            ) : (
              <ChevronDown className="w-4 h-4 text-slate-400" />
            )}
          </div>
        </button>

        {careOpen && (
          <div className="px-3.5 pb-3.5 pt-1 border-t border-slate-100 space-y-2.5">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {[
                {
                  key: 'optics' as const,
                  label: 'Limpiar lente focal y espejos con alcohol isopropílico',
                },
                {
                  key: 'focus' as const,
                  label: 'Verificar distancia focal en mesa antes de cortar',
                },
                {
                  key: 'chiller' as const,
                  label: 'Revisar temperatura del chiller (18 – 22 °C)',
                },
              ].map((item) => {
                const checked = careChecks[item.key];
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() =>
                      setCareChecks((prev) => ({ ...prev, [item.key]: !prev[item.key] }))
                    }
                    className={`min-h-[42px] px-3 py-2 rounded-xl border text-left text-xs font-semibold flex items-center gap-2 transition ${
                      checked
                        ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                        : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <span
                      className={`w-4 h-4 rounded flex items-center justify-center shrink-0 border ${
                        checked
                          ? 'bg-emerald-600 border-emerald-600 text-white'
                          : 'bg-white border-slate-300'
                      }`}
                    >
                      {checked && <Check className="w-3 h-3" />}
                    </span>
                    <span className="leading-snug">{item.label}</span>
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
              <span className="text-[11px] text-slate-500">
                Última limpieza:{' '}
                <strong className="text-slate-700">
                  {ruijieMachine.lastMaintenanceDate || 'Sin registro'}
                </strong>
              </span>
              <button
                type="button"
                onClick={handleRegisterMaintenance}
                className="min-h-[34px] px-3 rounded-xl bg-[#0E5D6D] hover:bg-[#0B4B58] text-white text-xs font-bold inline-flex items-center gap-1.5"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Registrar limpieza realizada</span>
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Optional Non-Intrusive Batch Suggestions Banner (only when 2+ pending share material) */}
      {queueFilter === 'pending' && batchSuggestions.length > 0 && (
        <section className="rounded-2xl border border-[#CBE4EA] bg-[#F3FAFC] p-3 sm:p-3.5 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Layers className="w-4 h-4 text-[#0E5D6D] shrink-0" />
              <span className="text-xs font-extrabold text-[#0E5D6D]">
                Sugerencia opcional de tanda por material
              </span>
              <span className="text-[11px] text-slate-500 hidden sm:inline">
                (Puedes cortar uno a uno o agrupar en la misma lámina)
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
            {batchSuggestions.map((group) => {
              const ids = group.orders.map((o) => o.id);
              const isGroupSelected =
                ids.length > 0 &&
                ids.every((id) => selectedOrderIds.includes(id)) &&
                selectedOrderIds.length === ids.length;
              const diag = group.diagnostic;

              return (
                <div
                  key={group.materialInfo.key}
                  className="rounded-xl bg-white border border-[#D8EBF0] px-3 py-2.5 flex flex-wrap items-center justify-between gap-2"
                >
                  <div className="min-w-0 space-y-1 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5 text-xs">
                      <span className="font-extrabold text-slate-900">
                        {group.orders.length} pedidos de {group.materialInfo.label}
                      </span>
                      <span className="text-slate-400">·</span>
                      <span className="font-bold text-[#0E5D6D] tabular-nums">
                        {formatAreaLabel(group.totalAreaCm2)}
                      </span>
                      <span className="text-slate-400">·</span>
                      <span className="text-slate-500 tabular-nums">
                        ~{group.totalMinutes} min
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold border ${
                          diag.status === 'retal'
                            ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                            : diag.status === 'stock_ok'
                              ? 'bg-[#EAF6F9] text-[#0E5D6D] border-[#BDE0E8]'
                              : 'bg-amber-50 text-amber-800 border-amber-200'
                        }`}
                      >
                        {diag.status === 'retal' ? (
                          <Boxes className="w-3 h-3 shrink-0" />
                        ) : diag.status === 'revisar' ? (
                          <AlertTriangle className="w-3 h-3 shrink-0" />
                        ) : (
                          <CheckCircle2 className="w-3 h-3 shrink-0" />
                        )}
                        <span className="truncate">{diag.badgeText}</span>
                      </span>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => selectGroupForBatch(ids)}
                    className={`min-h-[34px] px-3 rounded-lg text-xs font-extrabold shrink-0 transition ${
                      isGroupSelected
                        ? 'bg-[#0E5D6D] text-white'
                        : 'border border-[#229BB1] text-[#0E5D6D] bg-white hover:bg-[#EAF6F9]'
                    }`}
                  >
                    {isGroupSelected ? 'Seleccionados ✓' : 'Seleccionar para tanda'}
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Active Batch (Tanda) Sticky Action Bar when 1+ orders are selected */}
      {queueFilter === 'pending' && activeBatchSummary && (
        <section className="sticky top-2 z-20 rounded-2xl border border-[#0E5D6D] bg-[#0B3C49] text-white p-3.5 shadow-lg space-y-2.5">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0 space-y-0.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-extrabold tracking-tight">
                  {activeBatchSummary.batchLabel}
                </span>
                <span className="px-2 py-0.5 rounded-md bg-white/15 text-[11px] font-bold tabular-nums">
                  {selectedOrders.length} {selectedOrders.length === 1 ? 'pedido' : 'pedidos'}
                </span>
                <span className="text-xs text-cyan-100 font-semibold tabular-nums">
                  · {formatAreaLabel(activeBatchSummary.totalAreaCm2)} · ~{activeBatchSummary.totalMinutes} min
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2 text-[11px] text-cyan-100">
                <span>
                  Órdenes: {selectedOrders.map((o) => o.orderNumber).join(', ')}
                </span>
                <span>·</span>
                <span className="font-bold text-white">
                  {activeBatchSummary.diagnostic.badgeText}
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                setSelectedOrderIds([]);
                setUseSharedBatchOffcut(false);
              }}
              className="min-h-[30px] px-2.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-bold inline-flex items-center gap-1 shrink-0"
            >
              <X className="w-3.5 h-3.5" />
              <span>Limpiar</span>
            </button>
          </div>

          {activeBatchSummary.diagnostic.sharedOffcutMatch && (
            <label className="flex items-center gap-2 rounded-xl bg-white/10 px-3 py-2 text-xs font-semibold cursor-pointer">
              <input
                type="checkbox"
                checked={useSharedBatchOffcut}
                onChange={(e) => setUseSharedBatchOffcut(e.target.checked)}
                className="w-4 h-4 rounded accent-emerald-400"
              />
              <span>
                Cortar toda la tanda en el retal compartido:{' '}
                <strong>
                  {activeBatchSummary.diagnostic.sharedOffcutMatch.offcut.materialName} (
                  {Math.round(activeBatchSummary.diagnostic.sharedOffcutMatch.offcut.widthMm / 10)}×
                  {Math.round(activeBatchSummary.diagnostic.sharedOffcutMatch.offcut.heightMm / 10)} cm ·{' '}
                  {activeBatchSummary.diagnostic.sharedOffcutMatch.offcut.locationShelf})
                </strong>{' '}
                (evita descontar lámina entera)
              </span>
            </label>
          )}

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={batchBusy}
              onClick={handleDownloadBatchSvgs}
              className="min-h-[38px] px-3.5 rounded-xl bg-[#229BB1] hover:bg-[#1B8498] text-white text-xs font-extrabold inline-flex items-center gap-1.5 transition disabled:opacity-50"
            >
              <Download className="w-3.5 h-3.5" />
              <span>
                Descargar .SVG ({activeBatchSummary.svgCount}/{selectedOrders.length})
              </span>
            </button>

            <button
              type="button"
              disabled={batchBusy}
              onClick={handleToggleBatchMachineStatus}
              className="min-h-[38px] px-3.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-extrabold inline-flex items-center gap-1.5 transition disabled:opacity-50"
            >
              <Play className="w-3.5 h-3.5" />
              <span>
                {activeBatchSummary.allInMachine
                  ? 'Devolver tanda a En Cola'
                  : 'Pasar tanda a En Máquina'}
              </span>
            </button>

            <button
              type="button"
              disabled={batchBusy}
              onClick={handleCompleteBatch}
              className="min-h-[38px] px-3.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-extrabold inline-flex items-center gap-1.5 transition disabled:opacity-50"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>
                {batchBusy
                  ? 'Cerrando tanda...'
                  : `Terminar Tanda (${selectedOrders.length})`}
              </span>
            </button>
          </div>
        </section>
      )}

      {/* Queue List — Either strict priority/delivery order OR optional material grouping */}
      {queueFilter === 'pending' ? (
        pendingOrders.length === 0 ? (
          <div className="rounded-2xl border border-[#E2ECEF] bg-white p-10 text-center space-y-2">
            <CheckCircle2 className="w-9 h-9 text-emerald-500 mx-auto" />
            <div className="text-sm font-extrabold text-slate-900">
              No hay trabajos pendientes en Cola Láser
            </div>
            <p className="text-xs text-slate-500">
              Los pedidos aprobados desde Mostrador aparecerán aquí ordenados por entrega.
            </p>
          </div>
        ) : queueViewMode === 'queue' ? (
          <div className="space-y-3">
            {pendingOrders.map((order, idx) => renderOrderCard(order, idx + 1))}
          </div>
        ) : (
          <div className="space-y-5">
            {materialGroups.map((group) => {
              const ids = group.orders.map((o) => o.id);
              const isGroupSelected =
                ids.length > 0 &&
                ids.every((id) => selectedOrderIds.includes(id)) &&
                selectedOrderIds.length === ids.length;
              const diag = group.diagnostic;

              return (
                <section key={group.materialInfo.key} className="space-y-2.5">
                  <div className="rounded-2xl border border-[#CFE3E8] bg-[#EEF7F9] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2 min-w-0">
                      <Layers className="w-4 h-4 text-[#0E5D6D] shrink-0" />
                      <h2 className="text-sm font-extrabold text-[#0E5D6D]">
                        {group.materialInfo.label}
                      </h2>
                      <span className="px-2 py-0.5 rounded-md bg-white text-[#0E5D6D] border border-[#CBE4EA] text-[11px] font-extrabold tabular-nums">
                        {group.orders.length}{' '}
                        {group.orders.length === 1 ? 'pedido' : 'pedidos'}
                      </span>
                      <span className="text-xs font-bold text-slate-600 tabular-nums">
                        · {formatAreaLabel(group.totalAreaCm2)} · ~{group.totalMinutes} min
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold border ${
                          diag.status === 'retal'
                            ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                            : diag.status === 'stock_ok'
                              ? 'bg-white text-[#0E5D6D] border-[#BDE0E8]'
                              : 'bg-amber-50 text-amber-800 border-amber-200'
                        }`}
                      >
                        {diag.badgeText}
                      </span>
                    </div>

                    {group.orders.length >= 2 && (
                      <button
                        type="button"
                        onClick={() => selectGroupForBatch(ids)}
                        className={`min-h-[32px] px-3 rounded-lg text-xs font-extrabold transition ${
                          isGroupSelected
                            ? 'bg-[#0E5D6D] text-white'
                            : 'bg-white border border-[#229BB1] text-[#0E5D6D] hover:bg-[#E1F3F7]'
                        }`}
                      >
                        {isGroupSelected
                          ? 'Grupo seleccionado ✓'
                          : `Seleccionar grupo (${group.orders.length})`}
                      </button>
                    )}
                  </div>

                  <div className="space-y-3">
                    {group.orders.map((order) => renderOrderCard(order))}
                  </div>
                </section>
              );
            })}
          </div>
        )
      ) : doneTodayOrders.length === 0 ? (
        <div className="rounded-2xl border border-[#E2ECEF] bg-white p-10 text-center space-y-2">
          <CheckCircle2 className="w-9 h-9 text-emerald-500 mx-auto" />
          <div className="text-sm font-extrabold text-slate-900">
            Aún no hay trabajos terminados hoy
          </div>
          <p className="text-xs text-slate-500">
            Cuando marques un corte o una tanda como terminados, aparecerán aquí.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {doneTodayOrders.map((order) => renderOrderCard(order))}
        </div>
      )}

      {/* Compact Scrap Report Modal (Zero Prices) */}
      {scrapOrder && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-2 sm:p-4 bg-slate-900/50 backdrop-blur-xs">
          <div className="w-full max-w-md max-h-[85dvh] flex flex-col rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden">
            <div className="shrink-0 px-4 py-3 border-b border-slate-100 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-extrabold text-slate-900">Reportar Merma de Corte</h3>
                <p className="text-[11px] text-slate-500">
                  {scrapOrder.orderNumber} · {scrapOrder.title}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setScrapOrder(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100"
                aria-label="Cerrar"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitScrap} className="flex flex-col flex-1 min-h-0 overflow-hidden">
              <div className="flex-1 overflow-y-auto p-4 space-y-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">
                    Material perdido
                  </label>
                  <select
                    value={scrapMaterialId}
                    onChange={(e) => setScrapMaterialId(e.target.value)}
                    className="w-full min-h-[40px] px-3 rounded-xl border border-slate-200 text-xs font-semibold text-slate-800 bg-white"
                  >
                    {sjMaterials.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">
                      Ancho perdido (cm)
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={300}
                      required
                      value={scrapWidthCm}
                      onChange={(e) => setScrapWidthCm(e.target.value)}
                      className="w-full min-h-[40px] px-3 rounded-xl border border-slate-200 text-sm font-bold tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">
                      Alto perdido (cm)
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={300}
                      required
                      value={scrapHeightCm}
                      onChange={(e) => setScrapHeightCm(e.target.value)}
                      className="w-full min-h-[40px] px-3 rounded-xl border border-slate-200 text-sm font-bold tabular-nums"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">
                    Motivo
                  </label>
                  <select
                    value={scrapReason}
                    onChange={(e) => setScrapReason(e.target.value as LaserScrapReason)}
                    className="w-full min-h-[40px] px-3 rounded-xl border border-slate-200 text-xs font-semibold text-slate-800 bg-white"
                  >
                    {SCRAP_REASONS.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">
                    Nota breve (opcional)
                  </label>
                  <input
                    type="text"
                    value={scrapNotes}
                    onChange={(e) => setScrapNotes(e.target.value)}
                    placeholder="Ej: faltó potencia en esquina derecha"
                    className="w-full min-h-[40px] px-3 rounded-xl border border-slate-200 text-xs"
                  />
                </div>
              </div>

              <div className="shrink-0 flex items-center justify-end gap-2 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] border-t border-slate-100 bg-slate-50/70">
                <button
                  type="button"
                  onClick={() => setScrapOrder(null)}
                  className="min-h-[40px] px-4 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-600 hover:bg-slate-50"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={submittingScrap}
                  className="min-h-[40px] px-4 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-extrabold disabled:opacity-50"
                >
                  {submittingScrap ? 'Guardando...' : 'Registrar Merma'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
