import React, { useEffect, useMemo, useState } from 'react';
import {
  FileText,
  Zap,
  Hammer,
  Plus,
  Trash2,
  Printer,
  MessageSquare,
  ArrowRightCircle,
  Upload,
  X,
  ClipboardPaste,
  BookOpen,
  LayoutGrid,
  ChevronDown,
  ShoppingBag,
  Sparkles,
  Store,
  Eye,
  ShieldAlert,
  CalendarPlus,
  Paperclip,
  Check,
  RotateCcw,
  Search,
  FolderOpen,
  CheckCircle2,
  AlertTriangle,
  Clock,
  Ban,
  Copy,
  ExternalLink,
} from 'lucide-react';
import { useWorkshop } from '../context/WorkshopContext';
import {
  CarpentryDespiece,
  CatalogProduct,
  DespiecePiece,
  NegocioId,
  PaymentMethod,
  Quote,
  QuoteItem,
  ReferencePhoto,
  WorkOrder,
} from '../types';
import { NestingVisualizer } from './NestingVisualizer';
import { CatalogView } from './CatalogView';
import { QuickSketchGenerator } from './QuickSketchGenerator';
import { VitrinaQuickSalePanel } from './VitrinaQuickSalePanel';
import { AttachedSvgTransfer } from './TopperSvgPlannerView';
import { compressImageFile } from '../lib/imageCompressor';
import {
  BASE_DATOS_MATERIALES,
  B2BCategory,
  B2BPresetProduct,
  CATALOGO_MAYORISTA_B2B,
  CUSTOM_ORDER_MIN_THRESHOLD_COP,
  DesignWorkTier,
  LISTA_MATERIALES_SJ,
  MaterialPricingOverrides,
  QuotationLane,
  SjMaterialKey,
  applyGrossMarginOnSales,
  buildLowCustomQuoteAlertMessage,
  buildLowCustomQuoteWhatsAppScript,
  calcularCotizacionCostosReales,
  findSuggestedUnitsForCustomMinimum,
  formatCOP,
  formatExactCOP,
  formatMinuteRateCOP,
  getEffectiveMaterialsMap,
  getEffectiveSjFixedCosts,
  roundUp500COP,
  splitDepositAndBalance,
} from '../lib/pricing/sjCalculator';
import { canView } from '../lib/rbac/permissions';
import { getColombiaDateIso, getColombiaDateOffsetIso } from '../lib/dateColombia';
import { getSimpleStatusMeta } from '../lib/statusTheme';

interface QuoterViewProps {
  onOpenWhatsApp: (quote: Quote) => void;
  onOpenPrint: (quote: Quote) => void;
  onConvertedToOrder: (orderId: string) => void;
  incomingSvg?: (AttachedSvgTransfer & { key: number }) | null;
  onIncomingSvgConsumed?: () => void;
  onOpenInDespiece?: (payload: {
    projectTitle: string;
    ordenTrabajoRef: string;
    clientName: string;
    clientPhone: string;
    pieces: DespiecePiece[];
    targetTab?: 'editor' | 'labels';
  }) => void;
}

export const QuoterView: React.FC<QuoterViewProps> = ({
  onOpenWhatsApp,
  onOpenPrint,
  onConvertedToOrder,
  incomingSvg,
  onIncomingSvgConsumed,
  onOpenInDespiece,
}) => {
  const {
    workstationProfile,
    clients,
    quotes,
    workOrders,
    laserParams,
    settings,
    saveQuote,
    updateQuoteStatus,
    convertQuoteToWorkOrder,
    createApprovalRequest,
    scheduleArtesanoVisitLead,
    showToast,
  } = useWorkshop();

  const isMostrador = workstationProfile === 'mostrador';
  const isOwner = workstationProfile === 'dueno';
  const isAdmin = workstationProfile === 'admin_tecnico';
  const canUseVitrina = canView(workstationProfile, 'vitrina_sj');

  const [activeSubTab, setActiveSubTab] = useState<
    'quoter' | 'saved' | 'b2b' | 'sketch' | 'vitrina' | 'catalog'
  >('quoter');
  const [savedSearch, setSavedSearch] = useState('');
  const [savedBizFilter, setSavedBizFilter] = useState<'all' | NegocioId>('all');
  const [savedStatusFilter, setSavedStatusFilter] = useState<'pendientes' | 'aprobadas' | 'todas'>('todas');
  const [negocioResponsable, setNegocioResponsable] = useState<NegocioId>(() =>
    isOwner ? 'el_artesano' : 'sj_creative'
  );
  const [sjOrderMode, setSjOrderMode] = useState<'personalizado' | 'estandar' | 'mayorista'>('personalizado');
  const [copiedLowCustomScript, setCopiedLowCustomScript] = useState(false);
  const [b2bCategoryFilter, setB2bCategoryFilter] = useState<'Todas' | B2BCategory>('Todas');

  // Modal compacto 100% prellenado: "Cliente Aprobó / Pasar a Pedido"
  type ApprovalModalSource =
    | { mode: 'saved'; quote: Quote }
    | {
        mode: 'draft';
        summaryTitle: string;
        clientName: string;
        clientPhone: string;
        materialSummary: string;
        total: number;
        negocio: NegocioId;
      };
  const [approvalSource, setApprovalSource] = useState<ApprovalModalSource | null>(null);
  const [approvalDeliveryDate, setApprovalDeliveryDate] = useState('');
  const [approvalDeliveryTime, setApprovalDeliveryTime] = useState('17:00');
  const [approvalPayMode, setApprovalPayMode] = useState<'abono' | 'total' | 'sin_abono'>('abono');
  const [approvalDepositAmount, setApprovalDepositAmount] = useState(0);
  const [approvalPayMethod, setApprovalPayMethod] = useState<PaymentMethod>('efectivo');
  const [approvalRefCode, setApprovalRefCode] = useState('');
  const [approvalReceipt, setApprovalReceipt] = useState<{ url: string; name: string } | null>(null);
  const [approvalSpecsChecked, setApprovalSpecsChecked] = useState(false);
  const [approvalWorkshopNotes, setApprovalWorkshopNotes] = useState('');
  const [isConfirmingApproval, setIsConfirmingApproval] = useState(false);
  const [isSavingQuote, setIsSavingQuote] = useState(false);

  // Resolución real de orden generada (por linkedOrderId, quoteId, folio PED o coincidencia histórica)
  const linkedOrderByQuoteId = useMemo(() => {
    const map = new Map<string, WorkOrder>();
    for (const q of quotes) {
      let match =
        (q.linkedOrderId ? workOrders.find((o) => o.id === q.linkedOrderId) : undefined) ||
        workOrders.find((o) => o.quoteId === q.id) ||
        (q.linkedOrderNumber
          ? workOrders.find((o) => o.orderNumber === q.linkedOrderNumber)
          : undefined);

      if (!match && q.status === 'aprobada') {
        const qClient = (q.clientName || '').trim().toLowerCase();
        const qTitle = (q.title || '').trim().toLowerCase();
        match = workOrders.find(
          (o) =>
            o.negocioResponsable === q.negocioResponsable &&
            (o.clientName || '').trim().toLowerCase() === qClient &&
            (o.title || '').trim().toLowerCase() === qTitle &&
            Math.round(o.totalAmount || 0) === Math.round(q.total || 0)
        );
      }

      if (match) {
        map.set(q.id, match);
      }
    }
    return map;
  }, [quotes, workOrders]);

  const getLinkedOrder = (q: Quote): WorkOrder | undefined => linkedOrderByQuoteId.get(q.id);
  const isQuoteDiscarded = (q: Quote) => q.status === 'descartada' || q.status === 'rechazada';
  const isQuoteApproved = (q: Quote) => Boolean(getLinkedOrder(q));
  const isQuotePending = (q: Quote) => !getLinkedOrder(q) && !isQuoteDiscarded(q);

  const visibleQuotesBase = useMemo(() => {
    return quotes.filter((q) => {
      if (isMostrador && q.negocioResponsable !== 'sj_creative') return false;
      if (!isMostrador && savedBizFilter !== 'all' && q.negocioResponsable !== savedBizFilter) {
        return false;
      }
      return true;
    });
  }, [quotes, isMostrador, savedBizFilter]);

  const savedQuotesCounts = useMemo(() => {
    const pendientes = visibleQuotesBase.filter(isQuotePending).length;
    const aprobadas = visibleQuotesBase.filter(isQuoteApproved).length;
    return { pendientes, aprobadas, todas: visibleQuotesBase.length };
  }, [visibleQuotesBase, linkedOrderByQuoteId]);

  const scopedQuotes = useMemo(() => {
    return visibleQuotesBase.filter((q) => {
      if (savedStatusFilter === 'pendientes' && !isQuotePending(q)) return false;
      if (savedStatusFilter === 'aprobadas' && !isQuoteApproved(q)) return false;
      const term = savedSearch.trim().toLowerCase();
      if (!term) return true;
      const linked = getLinkedOrder(q);
      return (
        (q.title || '').toLowerCase().includes(term) ||
        (q.clientName || '').toLowerCase().includes(term) ||
        (q.folio || '').toLowerCase().includes(term) ||
        (q.linkedOrderNumber || '').toLowerCase().includes(term) ||
        (linked?.orderNumber || '').toLowerCase().includes(term)
      );
    });
  }, [visibleQuotesBase, savedStatusFilter, savedSearch, linkedOrderByQuoteId]);

  const totalVisibleQuotesCount = useMemo(
    () =>
      isMostrador
        ? quotes.filter((q) => q.negocioResponsable === 'sj_creative').length
        : quotes.length,
    [quotes, isMostrador]
  );

  // Mostrador lead modal: Agendar Visita de Medidas (El Artesano)
  const [showVisitLeadModal, setShowVisitLeadModal] = useState(false);
  const [visitClientName, setVisitClientName] = useState('');
  const [visitClientPhone, setVisitClientPhone] = useState('+57 ');
  const [visitAddress, setVisitAddress] = useState('');
  const [visitDate, setVisitDate] = useState(() => getColombiaDateOffsetIso(1));
  const [visitNotes, setVisitNotes] = useState('');

  useEffect(() => {
    if (isMostrador) {
      setNegocioResponsable('sj_creative');
    } else if (isOwner) {
      setNegocioResponsable('el_artesano');
      if (activeSubTab === 'vitrina') setActiveSubTab('quoter');
    }
  }, [isMostrador, isOwner]);

  const isOwnerReadOnlySJ = false;

  // General info
  const [clientId, setClientId] = useState('');
  const [clientName, setClientName] = useState('');
  const [clientPhone, setClientPhone] = useState('+57 ');
  const [clientEmail, setClientEmail] = useState('');
  const [title, setTitle] = useState('');
  const [promiseDate, setPromiseDate] = useState(() => getColombiaDateOffsetIso(3));
  const [promiseTime, setPromiseTime] = useState('17:00');
  const [notes, setNotes] = useState('');
  const [referencePhotos, setReferencePhotos] = useState<ReferencePhoto[]>([]);

  // Secondary commercial adjustments
  const [designFee, setDesignFee] = useState(0);
  const [setupFee, setSetupFee] = useState(0);
  const [discountPercent, setDiscountPercent] = useState(0);

  // Real-Cost Calculator State (SJ Creative)
  const [sjMaterialKey, setSjMaterialKey] = useState<SjMaterialKey>('mdf_3mm');
  const [largoCm, setLargoCm] = useState(30);
  const [anchoCm, setAnchoCm] = useState(16);
  const [qty, setQty] = useState(1);
  const [includeAdhesiveLaminate, setIncludeAdhesiveLaminate] = useState(false);
  const [includeCut, setIncludeCut] = useState(true);
  const [includeMark, setIncludeMark] = useState(false);
  const [includeEngrave, setIncludeEngrave] = useState(false);
  const [includeManualFinish, setIncludeManualFinish] = useState(false);
  const [passes, setPasses] = useState<1 | 2 | 3>(1);
  const [manualMinutesOverride, setManualMinutesOverride] = useState<number | null>(null);
  const [designTier, setDesignTier] = useState<DesignWorkTier>('ready_file');
  const [attachedSvg, setAttachedSvg] = useState<AttachedSvgTransfer | null>(null);
  const [sjCartItems, setSjCartItems] = useState<QuoteItem[]>([]);

  // Receive .SVG plan directly from Planos .SVG (Mostrador workflow)
  useEffect(() => {
    if (!incomingSvg) return;
    setNegocioResponsable('sj_creative');
    setActiveSubTab('quoter');
    setLargoCm(Math.max(1, Number((incomingSvg.widthMm / 10).toFixed(1))));
    setAnchoCm(Math.max(1, Number((incomingSvg.heightMm / 10).toFixed(1))));
    setQty(1);
    setIncludeCut(true);
    if (incomingSvg.hasInnerDetails) setIncludeMark(true);
    setManualMinutesOverride(null);
    setAttachedSvg(incomingSvg);
    if (!title.trim()) {
      setTitle(`Plano láser (${incomingSvg.piecesCount} pzs)`);
    }
    showToast(`Plano .SVG adjuntado al cotizador (${(incomingSvg.widthMm / 10).toFixed(1)}×${(incomingSvg.heightMm / 10).toFixed(1)} cm).`, 'success');
    onIncomingSvgConsumed?.();
  }, [incomingSvg]);

  // Carpentry Mode (El Artesano)
  const [despieceSource, setDespieceSource] = useState<'manual' | 'sketchcut'>('manual');
  const [sketchCutRaw, setSketchCutRaw] = useState('');
  const [pieces, setPieces] = useState<DespiecePiece[]>([
    {
      id: 'pc-1',
      pieceName: 'Costado Principal',
      materialName: 'Tablero 18mm',
      quantity: 2,
      lengthMm: 1200,
      widthMm: 450,
      thicknessMm: 18,
      respectGrain: true,
      edges: { l1: true, l2: false, a1: true, a2: true },
    },
  ]);
  const [woodCost, setWoodCost] = useState(180000);
  const [hardwareCost, setHardwareCost] = useState(45000);
  const [lacquerCost, setLacquerCost] = useState(55000);
  const [estLaborHours, setEstLaborHours] = useState(8);
  const [laborRate, setLaborRate] = useState(settings.defaultCarpenterHourlyRate || 28000);
  const [carpentryMarginPct, setCarpentryMarginPct] = useState(40);

  const firestoreMaterialOverrides = useMemo(
    () => ((settings.materialPricingOverrides as MaterialPricingOverrides | undefined) ?? {}),
    [settings.materialPricingOverrides]
  );
  const effectiveMaterials = useMemo(
    () => getEffectiveMaterialsMap(firestoreMaterialOverrides),
    [firestoreMaterialOverrides]
  );
  const selectedSjMaterial = effectiveMaterials[sjMaterialKey] || BASE_DATOS_MATERIALES[sjMaterialKey];
  const fixedCostsConfig = useMemo(
    () => getEffectiveSjFixedCosts(settings.sjFixedCosts),
    [settings.sjFixedCosts]
  );

  const activeSjLane: QuotationLane =
    sjOrderMode === 'mayorista'
      ? qty >= 6
        ? 'estandar_mayorista'
        : 'personalizado_detal'
      : sjOrderMode === 'estandar'
        ? 'estandar_catalogo'
        : 'personalizado_detal';

  const laserSummary = useMemo(() => {
    return calcularCotizacionCostosReales({
      materialKey: sjMaterialKey,
      anchoCm: largoCm,
      altoCm: anchoCm,
      cantidad: qty,
      includeAdhesiveLaminate,
      includeCut,
      includeMark,
      includeEngrave,
      includeManualFinish,
      passes,
      manualMinutesOverride,
      designTier: activeSjLane === 'personalizado_detal' ? designTier : 'ready_file',
      tarifa: sjOrderMode === 'mayorista' ? 'mayorista' : 'detal',
      lane: activeSjLane,
      fixedCosts: settings.sjFixedCosts,
      materialPricingOverrides: firestoreMaterialOverrides,
    });
  }, [
    sjMaterialKey,
    largoCm,
    anchoCm,
    qty,
    includeAdhesiveLaminate,
    includeCut,
    includeMark,
    includeEngrave,
    includeManualFinish,
    passes,
    manualMinutesOverride,
    designTier,
    sjOrderMode,
    activeSjLane,
    settings.sjFixedCosts,
    firestoreMaterialOverrides,
  ]);

  const buildCurrentLaserItem = (): QuoteItem => {
    const isCustomLane = laserSummary.lane === 'personalizado_detal';
    const pieceSubtotal = isCustomLane
      ? roundUp500COP(laserSummary.variableSellingPrice)
      : laserSummary.totalCobrar;
    return {
      id: `qi-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      description: `${selectedSjMaterial.nombre} (${largoCm}×${anchoCm} cm · ${qty} und)`,
      materialId: sjMaterialKey,
      materialName: selectedSjMaterial.nombre,
      thicknessMm: selectedSjMaterial.espesorMm,
      operation: includeEngrave
        ? 'grabado_relleno'
        : includeMark && !includeCut
          ? 'grabado_linea'
          : 'corte_laser',
      widthMm: Math.round(largoCm * 10),
      heightMm: Math.round(anchoCm * 10),
      quantity: qty,
      perimeterMeters: Number(((2 * (largoCm + anchoCm) * qty) / 100).toFixed(2)),
      estimatedMinutes: laserSummary.estimatedMinutesBreakdown.effectiveMachineMinutes,
      materialCost: laserSummary.costBreakdown.materialCostWithWaste,
      machineCost: laserSummary.costBreakdown.machineFixedCost,
      unitPrice: Math.round(pieceSubtotal / Math.max(1, qty)),
      subtotal: pieceSubtotal,
      variableSubtotal: laserSummary.variableSellingPrice,
      lane: laserSummary.lane,
    };
  };

  const handleAddSjPieceToCart = () => {
    if (laserSummary.totalCobrar <= 0) return;
    const item = buildCurrentLaserItem();
    setSjCartItems((prev) => [...prev, item]);
    showToast(`Pieza agregada (${item.description})`, 'success');
  };

  const handleRemoveSjPieceFromCart = (itemId: string) => {
    setSjCartItems((prev) => prev.filter((it) => it.id !== itemId));
  };

  const sjCartBreakdown = useMemo(() => {
    if (sjCartItems.length === 0) {
      const isCustomSingle = laserSummary.lane === 'personalizado_detal';
      return {
        total: laserSummary.totalCobrar,
        standardSubtotal: isCustomSingle ? 0 : laserSummary.totalCobrar,
        customConsolidated: isCustomSingle ? laserSummary.totalCobrar : 0,
        hasCustomItems: isCustomSingle,
        customQty: isCustomSingle ? qty : 0,
      };
    }
    const standardSubtotal = sjCartItems
      .filter((it) => it.lane === 'estandar_mayorista' || it.lane === 'estandar_catalogo')
      .reduce((sum, item) => sum + item.subtotal, 0);
    const customItems = sjCartItems.filter(
      (it) => !it.lane || it.lane === 'personalizado_detal'
    );
    if (customItems.length === 0) {
      return {
        total: roundUp500COP(standardSubtotal),
        standardSubtotal: roundUp500COP(standardSubtotal),
        customConsolidated: 0,
        hasCustomItems: false,
        customQty: 0,
      };
    }
    const customVariableSum = customItems.reduce(
      (sum, item) => sum + (item.variableSubtotal ?? item.subtotal),
      0
    );
    const singleSetupSelling = Math.max(0, fixedCostsConfig.customSetupDesignFee ?? 5000);
    const customConsolidated = roundUp500COP(customVariableSum + singleSetupSelling);
    const customQty = customItems.reduce((sum, it) => sum + Math.max(1, it.quantity), 0);
    return {
      total: roundUp500COP(standardSubtotal + customConsolidated),
      standardSubtotal: roundUp500COP(standardSubtotal),
      customConsolidated,
      hasCustomItems: true,
      customQty,
    };
  }, [
    sjCartItems,
    laserSummary.totalCobrar,
    laserSummary.lane,
    qty,
    fixedCostsConfig.customSetupDesignFee,
  ]);

  const sjConsolidatedTotal = sjCartBreakdown.total;

  const carpentrySummary = useMemo(() => {
    const directMaterials = woodCost + hardwareCost + lacquerCost;
    const laborTotal = estLaborHours * laborRate;
    const baseCost = directMaterials + laborTotal;
    const suggestedSubtotal = roundUp500COP(applyGrossMarginOnSales(baseCost, carpentryMarginPct));
    return {
      directMaterials,
      laborTotal,
      baseCost,
      suggestedSubtotal,
    };
  }, [woodCost, hardwareCost, lacquerCost, estLaborHours, laborRate, carpentryMarginPct]);

  const activeItemsSubtotal =
    negocioResponsable === 'sj_creative'
      ? sjConsolidatedTotal
      : carpentrySummary.suggestedSubtotal;

  const extraFees = negocioResponsable === 'sj_creative' ? setupFee : designFee + setupFee;
  const grossSubtotal = activeItemsSubtotal + extraFees;
  const discountVal = Math.round((grossSubtotal * discountPercent) / 100);
  // Valor exacto calculado (SIN mínimo forzado de $10.000 COP en productos estándar ni inflado en personalizados)
  const netTotal = roundUp500COP(Math.max(0, grossSubtotal - discountVal));

  const isCustomSjQuote = negocioResponsable === 'sj_creative' && sjCartBreakdown.hasCustomItems;
  const customPortionNetTotal = useMemo(() => {
    if (!isCustomSjQuote) return 0;
    if (sjCartItems.length === 0) return netTotal;
    const rawCustom = sjCartBreakdown.customConsolidated + extraFees;
    const discountedCustom = rawCustom * (1 - discountPercent / 100);
    return roundUp500COP(Math.max(0, discountedCustom));
  }, [
    isCustomSjQuote,
    sjCartItems.length,
    netTotal,
    sjCartBreakdown.customConsolidated,
    extraFees,
    discountPercent,
  ]);

  const isBelowCustomMinimum =
    isCustomSjQuote &&
    customPortionNetTotal > 0 &&
    customPortionNetTotal < CUSTOM_ORDER_MIN_THRESHOLD_COP;

  const suggestedUnitsForCustomMin = useMemo(() => {
    if (!isBelowCustomMinimum) return qty;
    if (sjCartItems.length === 0) {
      return findSuggestedUnitsForCustomMinimum(
        qty,
        (testQty) => {
          const r = calcularCotizacionCostosReales({
            materialKey: sjMaterialKey,
            anchoCm: largoCm,
            altoCm: anchoCm,
            cantidad: testQty,
            includeAdhesiveLaminate,
            includeCut,
            includeMark,
            includeEngrave,
            includeManualFinish,
            passes,
            manualMinutesOverride:
              manualMinutesOverride !== null ? (manualMinutesOverride / Math.max(1, qty)) * testQty : null,
            designTier: 'personalizado_detal' === activeSjLane ? designTier : 'ready_file',
            tarifa: 'detal',
            lane: 'personalizado_detal',
            fixedCosts: settings.sjFixedCosts,
            materialPricingOverrides: firestoreMaterialOverrides,
          });
          const rawWithFees = r.totalCobrar + extraFees;
          return roundUp500COP(Math.max(0, rawWithFees * (1 - discountPercent / 100)));
        },
        customPortionNetTotal,
        CUSTOM_ORDER_MIN_THRESHOLD_COP
      );
    }
    const baseQty = Math.max(1, sjCartBreakdown.customQty || 1);
    const approxUnit = Math.max(500, Math.round(customPortionNetTotal / baseQty));
    return Math.max(baseQty + 1, Math.ceil(CUSTOM_ORDER_MIN_THRESHOLD_COP / approxUnit));
  }, [
    isBelowCustomMinimum,
    qty,
    sjCartItems.length,
    sjCartBreakdown.customQty,
    customPortionNetTotal,
    sjMaterialKey,
    largoCm,
    anchoCm,
    includeAdhesiveLaminate,
    includeCut,
    includeMark,
    includeEngrave,
    includeManualFinish,
    passes,
    manualMinutesOverride,
    activeSjLane,
    designTier,
    settings.sjFixedCosts,
    firestoreMaterialOverrides,
    extraFees,
    discountPercent,
  ]);

  const lowCustomAlertText = buildLowCustomQuoteAlertMessage(customPortionNetTotal);
  const lowCustomWhatsAppScript = buildLowCustomQuoteWhatsAppScript(
    customPortionNetTotal,
    suggestedUnitsForCustomMin
  );
  const lowCustomWaUrl = useMemo(() => {
    const cleanPhone = (clientPhone || '').replace(/\D/g, '');
    const encoded = encodeURIComponent(lowCustomWhatsAppScript);
    return cleanPhone.length >= 7
      ? `https://wa.me/${cleanPhone}?text=${encoded}`
      : `https://wa.me/?text=${encoded}`;
  }, [clientPhone, lowCustomWhatsAppScript]);

  // Direct deposit field for Counter / Mostrador (auto-syncs to 50% rounded cleanly so Anticipo + Saldo === Precio Final)
  const [depositAmount, setDepositAmount] = useState<number>(
    () => splitDepositAndBalance(netTotal, 50).deposit
  );
  const [depositTouched, setDepositTouched] = useState(false);
  const [depositPaymentMethod, setDepositPaymentMethod] = useState<PaymentMethod>('efectivo');
  const [depositRef, setDepositRef] = useState('');
  const [depositReceipt, setDepositReceipt] = useState<{ url: string; name: string } | null>(null);

  useEffect(() => {
    if (!depositTouched) {
      setDepositAmount(splitDepositAndBalance(netTotal, 50).deposit);
    }
  }, [netTotal, depositTouched]);

  const effectiveDeposit = Math.max(0, Math.min(netTotal, Math.round(depositAmount || 0)));
  const remainingBalance = netTotal - effectiveDeposit;
  const depositRequiresProof =
    effectiveDeposit > 0 &&
    (depositPaymentMethod === 'transferencia' ||
      depositPaymentMethod === 'nequi_daviplata' ||
      depositPaymentMethod === 'consignacion');

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []).slice(0, 3 - referencePhotos.length);
    for (const f of files) {
      const url = await compressImageFile(f, 800, 0.60);
      setReferencePhotos((prev) =>
        [
          ...prev,
          {
            id: `qph-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            name: f.name,
            url,
            uploadedAt: new Date().toISOString(),
          },
        ].slice(0, 3)
      );
    }
  };

  const handleImportSketchCut = () => {
    if (!sketchCutRaw.trim()) return;
    const lines = sketchCutRaw
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    const parsed: DespiecePiece[] = [];
    lines.forEach((line, idx) => {
      const cols = line.split(/[;\t,]+/).map((c) => c.trim());
      if (cols.length >= 4) {
        const hasMat = cols.length >= 5 && Number.isNaN(Number(cols[1]));
        const pieceName = cols[0] || `Pieza ${idx + 1}`;
        const materialName = hasMat ? cols[1] : 'Tablero / Madera';
        const numOffset = hasMat ? 2 : 1;
        const quantity = parseInt(cols[numOffset], 10) || 1;
        const lengthMm = parseFloat(cols[numOffset + 1]) || 400;
        const widthMm = parseFloat(cols[numOffset + 2]) || 300;
        const thicknessMm = parseFloat(cols[numOffset + 3]) || 18;
        parsed.push({
          id: `sk-${Date.now()}-${idx}`,
          pieceName,
          materialName,
          quantity,
          lengthMm,
          widthMm,
          thicknessMm,
          respectGrain: true,
          edges: { l1: true, l2: false, a1: false, a2: false },
        });
      }
    });
    if (parsed.length > 0) {
      setPieces(parsed);
      setDespieceSource('sketchcut');
      showToast(`${parsed.length} piezas cargadas.`, 'success');
    } else {
      showToast('Usa formato: Nombre;Material;Cant;Largo(mm);Ancho(mm);Espesor(mm)', 'warning');
    }
  };

  const requiresOwnerDiscountApproval = isMostrador && discountPercent > 15;

  const handleRequestDiscountApproval = () => {
    const reasonLabel = `Descuento ${discountPercent}%`;
    createApprovalRequest({
      kind: 'descuento_especial',
      title: `${reasonLabel} · ${title.trim() || 'Cotización SJ'}`,
      details: `Cliente: ${clientName || 'Mostrador'} · Subtotal ${formatCOP(grossSubtotal)} → Neto ${formatCOP(netTotal)} (${discountPercent}% dto.)`,
      amount: netTotal,
      discountPercent,
    });
  };

  const handleCopyLowCustomScript = async () => {
    try {
      await navigator.clipboard.writeText(lowCustomWhatsAppScript);
      setCopiedLowCustomScript(true);
      showToast('Mensaje copiado para enviar al cliente.', 'success');
      setTimeout(() => setCopiedLowCustomScript(false), 2400);
    } catch {
      showToast('No se pudo copiar automáticamente; usa el botón de WhatsApp.', 'info');
    }
  };

  const handleApplyB2BPreset = (preset: B2BPresetProduct) => {
    setNegocioResponsable('sj_creative');
    setSjOrderMode('mayorista');
    setSjMaterialKey(preset.materialKey);
    setLargoCm(preset.largoCm);
    setAnchoCm(preset.anchoCm);
    setQty(preset.minQty);
    setManualMinutesOverride(preset.minutosEstPorLote);
    setTitle(`${preset.nombre} (Lote B2B ×${preset.minQty})`);
    setNotes(`Tarifa Mayorista B2B · Precio sugerido ref: ${formatCOP(preset.precioMayoristaUnit)}/un.`);
    setActiveSubTab('quoter');
    showToast(`Producto B2B "${preset.nombre}" cargado en modo Mayorista.`, 'success');
  };

  const handleSaveVisitLead = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!visitClientName.trim()) return;
    await scheduleArtesanoVisitLead({
      clientName: visitClientName.trim(),
      clientPhone: visitClientPhone.trim(),
      address: visitAddress.trim() || 'Por confirmar',
      projectNotes: visitNotes.trim() || 'Visita de toma de medidas en melamina / carpintería',
      visitDate,
    });
    setVisitClientName('');
    setVisitClientPhone('+57 ');
    setVisitAddress('');
    setVisitNotes('');
    setShowVisitLeadModal(false);
  };

  const buildQuoteDraftPayload = (
    statusOverride: Quote['status'] = 'pendiente'
  ): Omit<Quote, 'id' | 'folio' | 'orderNumber'> => {
    const today = getColombiaDateIso();
    const validUntil = getColombiaDateOffsetIso(15);

    const items: QuoteItem[] =
      negocioResponsable === 'sj_creative'
        ? sjCartItems.length > 0
          ? sjCartItems
          : [
              {
                ...buildCurrentLaserItem(),
                description: `${title} (${laserSummary.dimensiones})`,
              },
            ]
        : [
            {
              id: `qi-${Date.now()}`,
              description: `${title} (${pieces.length} piezas)`,
              materialName: 'Carpintería a medida',
              thicknessMm: pieces[0]?.thicknessMm || 18,
              operation: 'carpinteria_medida',
              widthMm: pieces[0]?.lengthMm || 0,
              heightMm: pieces[0]?.widthMm || 0,
              quantity: 1,
              perimeterMeters: 0,
              estimatedMinutes: estLaborHours * 60,
              materialCost: carpentrySummary.directMaterials,
              machineCost: carpentrySummary.laborTotal,
              unitPrice: carpentrySummary.suggestedSubtotal,
              subtotal: carpentrySummary.suggestedSubtotal,
            },
          ];

    const carpentryDespiece: CarpentryDespiece | undefined =
      negocioResponsable === 'el_artesano'
        ? {
            source: despieceSource,
            pieces,
            componentsCost: {
              woodAndBoards: woodCost,
              hardware: hardwareCost,
              lacquerAndFinish: lacquerCost,
              estimatedLaborHours: estLaborHours,
              laborHourlyRate: laborRate,
              marginPercent: carpentryMarginPct,
              suggestedTotal: carpentrySummary.suggestedSubtotal,
            },
            notes,
          }
        : undefined;

    const laserDetails: WorkOrder['laserDetails'] | undefined =
      negocioResponsable === 'sj_creative'
        ? {
            dxfFileReady: Boolean(attachedSvg),
            materialKey: sjMaterialKey,
            powerPercent: 70,
            speedMmS: selectedSjMaterial.velocidadCorteMmS || 18,
            passes,
            tubeMinutesLogged: 0,
            sheetsUsed: 0,
            scrapWastePercent: 15,
            cuttingCompleted: false,
            airPressureBar: 2.5,
            widthCm: largoCm,
            heightCm: anchoCm,
            processes: laserSummary.processTags,
            estimatedMinutes:
              sjCartItems.length > 0
                ? Number(
                    sjCartItems.reduce((sum, it) => sum + (it.estimatedMinutes || 0), 0).toFixed(1)
                  )
                : laserSummary.estimatedMinutesBreakdown.effectiveMachineMinutes,
            attachedSvg: attachedSvg
              ? {
                  filename: attachedSvg.filename,
                  svgContent: attachedSvg.svgContent,
                  widthMm: attachedSvg.widthMm,
                  heightMm: attachedSvg.heightMm,
                  attachedAtIso: new Date().toISOString(),
                }
              : undefined,
          }
        : undefined;

    const depositPct = netTotal > 0 ? Math.round((effectiveDeposit / netTotal) * 100) : 50;

    return {
      origen: 'mostrador',
      negocioResponsable,
      materialKey: negocioResponsable === 'sj_creative' ? sjMaterialKey : undefined,
      clientId: clientId || 'cli-mostrador',
      clientName: clientName || 'Cliente Mostrador',
      clientPhone: clientPhone || '+57',
      clientEmail,
      title: title.trim(),
      date: today,
      validUntil,
      promiseDate,
      promiseTime,
      referencePhotos,
      items,
      carpentryDespiece,
      laserDetails,
      setupFee,
      designFee: negocioResponsable === 'sj_creative' ? laserSummary.costBreakdown.designCost : designFee,
      wasteMarginPercent: negocioResponsable === 'sj_creative' ? 15 : settings.defaultWastePercent || 10,
      profitMarginPercent:
        negocioResponsable === 'sj_creative'
          ? laserSummary.costBreakdown.marginPercentApplied
          : carpentryMarginPct,
      discountPercent,
      subtotal: grossSubtotal,
      taxPercent: 0,
      taxAmount: 0,
      total: netTotal,
      depositRequiredPercent: depositPct,
      notes,
      status: statusOverride,
      estimatedDays: 3,
    };
  };

  const openApprovalModalForDraft = () => {
    if (isOwnerReadOnlySJ) {
      showToast('Modo Supervisión: en SJ Creative el Dueño solo consulta precios.', 'info');
      return;
    }
    if (requiresOwnerDiscountApproval) {
      showToast(
        'Bloqueado: descuentos >15% requieren aprobación del Dueño.',
        'warning'
      );
      return;
    }
    if (isBelowCustomMinimum) {
      showToast(lowCustomAlertText, 'warning');
      return;
    }
    if (!title.trim()) {
      showToast('Ingresa el nombre del trabajo antes de pasarlo a pedido.', 'warning');
      return;
    }

    const materialSummary =
      negocioResponsable === 'sj_creative'
        ? sjCartItems.length > 0
          ? `${sjCartItems.length} piezas láser · ${sjCartItems[0].materialName}`
          : `${selectedSjMaterial.nombre} · ${laserSummary.dimensiones} · ${qty} und`
        : `Carpintería · ${pieces.length} piezas`;

    setApprovalSource({
      mode: 'draft',
      summaryTitle: title.trim(),
      clientName: clientName.trim() || 'Cliente Mostrador',
      clientPhone: clientPhone.trim() || '+57',
      materialSummary,
      total: netTotal,
      negocio: negocioResponsable,
    });
    setApprovalDeliveryDate(promiseDate || getColombiaDateOffsetIso(3));
    setApprovalDeliveryTime(promiseTime || '17:00');
    const minMostrador = Math.ceil(netTotal * 0.5);
    const initialDeposit =
      isMostrador && netTotal > 0 && effectiveDeposit < minMostrador
        ? splitDepositAndBalance(netTotal, 50).deposit
        : effectiveDeposit;
    if (initialDeposit >= netTotal && netTotal > 0) {
      setApprovalPayMode('total');
      setApprovalDepositAmount(netTotal);
    } else if (initialDeposit <= 0 && !isMostrador) {
      setApprovalPayMode('sin_abono');
      setApprovalDepositAmount(0);
    } else {
      setApprovalPayMode('abono');
      setApprovalDepositAmount(initialDeposit);
    }
    setApprovalPayMethod(depositPaymentMethod);
    setApprovalRefCode(depositRef);
    setApprovalReceipt(depositReceipt);
    setApprovalSpecsChecked(false);
    setApprovalWorkshopNotes(notes);
  };

  const isSavedQuoteBelowCustomMin = (q: Quote): boolean => {
    if (q.negocioResponsable !== 'sj_creative') return false;
    const isCustom =
      q.items?.some((it) => it.lane === 'personalizado_detal') ||
      !q.items?.some((it) => it.lane === 'estandar_mayorista' || it.lane === 'estandar_catalogo');
    return isCustom && q.total > 0 && q.total < CUSTOM_ORDER_MIN_THRESHOLD_COP;
  };

  const openApprovalModalForSavedQuote = (q: Quote) => {
    const linked = getLinkedOrder(q);
    if (linked) {
      showToast(
        `Esta cotización ya tiene la orden ${linked.orderNumber}. Abriendo orden...`,
        'info'
      );
      onConvertedToOrder(linked.id);
      return;
    }
    if (isMostrador && (q.discountPercent || 0) > 15) {
      showToast(
        'Bloqueado: descuentos >15% requieren aprobación del Dueño.',
        'warning'
      );
      return;
    }
    if (isSavedQuoteBelowCustomMin(q)) {
      showToast(buildLowCustomQuoteAlertMessage(q.total), 'warning');
      return;
    }
    const minPct = isMostrador ? Math.max(50, q.depositRequiredPercent || 50) : q.depositRequiredPercent || 50;
    const suggested = splitDepositAndBalance(q.total, minPct).deposit;
    setApprovalSource({ mode: 'saved', quote: q });
    setApprovalDeliveryDate(q.promiseDate || getColombiaDateOffsetIso(q.estimatedDays || 3));
    setApprovalDeliveryTime(q.promiseTime || '17:00');
    if (suggested >= q.total && q.total > 0) {
      setApprovalPayMode('total');
      setApprovalDepositAmount(q.total);
    } else if (suggested <= 0 && !isMostrador) {
      setApprovalPayMode('sin_abono');
      setApprovalDepositAmount(0);
    } else {
      setApprovalPayMode('abono');
      setApprovalDepositAmount(suggested);
    }
    setApprovalPayMethod('efectivo');
    setApprovalRefCode('');
    setApprovalReceipt(null);
    setApprovalSpecsChecked(false);
    setApprovalWorkshopNotes(q.notes || '');
  };

  const handleConfirmApprovalModal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!approvalSource || isConfirmingApproval) return;

    const targetTotal =
      approvalSource.mode === 'saved' ? approvalSource.quote.total : approvalSource.total;
    const finalDeposit =
      approvalPayMode === 'total'
        ? targetTotal
        : approvalPayMode === 'sin_abono'
          ? 0
          : Math.max(0, Math.min(targetTotal, Math.round(approvalDepositAmount || 0)));

    if (isMostrador && targetTotal > 0) {
      const minRequiredMostrador = Math.ceil(targetTotal * 0.5);
      if (approvalPayMode === 'sin_abono' || finalDeposit < minRequiredMostrador) {
        showToast(
          `En Mostrador se requiere un abono mínimo del 50% ($${minRequiredMostrador.toLocaleString('es-CO')} COP) para enviar a producción.`,
          'warning'
        );
        return;
      }
    }

    if (approvalPayMode === 'abono' && finalDeposit <= 0) {
      showToast('Ingresa un abono mayor a $0 o selecciona "Aprobado sin abono".', 'warning');
      return;
    }

    const isDigital =
      finalDeposit > 0 &&
      (approvalPayMethod === 'transferencia' ||
        approvalPayMethod === 'nequi_daviplata' ||
        approvalPayMethod === 'consignacion');

    if (isDigital && approvalRefCode.trim().length < 4 && !approvalReceipt?.url) {
      showToast(
        'Obligatorio: ingresa Nº de referencia (mín. 4 caracteres) o adjunta foto del comprobante.',
        'error'
      );
      return;
    }

    if (!approvalSpecsChecked) {
      showToast('Confirma que el cliente aprobó texto, ortografía y medidas.', 'warning');
      return;
    }

    setIsConfirmingApproval(true);
    try {
      let targetQuote: Quote;
      if (approvalSource.mode === 'draft') {
        targetQuote = await saveQuote(buildQuoteDraftPayload('pendiente'));
      } else {
        targetQuote = approvalSource.quote;
      }

      const createdOrder = await convertQuoteToWorkOrder(
        targetQuote.id,
        finalDeposit,
        approvalDeliveryDate,
        approvalDeliveryTime,
        {
          paymentMethod: approvalPayMethod,
          referenceCode: approvalRefCode.trim() || undefined,
          receiptImageUrl: approvalReceipt?.url,
          receiptImageName: approvalReceipt?.name,
          workshopNotes: approvalWorkshopNotes.trim() || undefined,
          clientSpecsApproved: true,
          quoteOverride: targetQuote,
        }
      );

      if (createdOrder) {
        if (approvalSource.mode === 'draft') {
          setAttachedSvg(null);
          setSjCartItems([]);
          setDepositRef('');
          setDepositReceipt(null);
        }
        setApprovalSource(null);
        onConvertedToOrder(createdOrder.id);
      }
    } finally {
      setIsConfirmingApproval(false);
    }
  };

  const handleSaveQuote = async (createOrderImmediately = false) => {
    if (createOrderImmediately) {
      openApprovalModalForDraft();
      return;
    }
    if (isSavingQuote) return;
    if (isOwnerReadOnlySJ) {
      showToast('Modo Supervisión: en SJ Creative el Dueño solo consulta precios.', 'info');
      return;
    }
    if (requiresOwnerDiscountApproval) {
      showToast(
        'Bloqueado: descuentos >15% requieren aprobación del Dueño.',
        'warning'
      );
      return;
    }
    if (!title.trim()) {
      showToast('Ingresa el nombre del trabajo.', 'warning');
      return;
    }

    setIsSavingQuote(true);
    try {
      await saveQuote(buildQuoteDraftPayload('pendiente'));
      if (negocioResponsable === 'sj_creative' && sjCartItems.length > 0) {
        setSjCartItems([]);
      }
    } finally {
      setIsSavingQuote(false);
    }
  };

  const handleApplyCatalogProduct = (product: CatalogProduct) => {
    setNegocioResponsable(product.negocioId);
    if (product.negocioId === 'sj_creative') {
      setSjOrderMode('estandar');
    }
    setTitle(product.name);
    setNotes(`${product.description} · Incluye: ${product.materialsIncluded}`);
    if (product.negocioId === 'el_artesano') {
      setWoodCost(Math.round(product.basePrice * 0.45));
      setCarpentryMarginPct(product.marginPercent || 40);
    }
    setActiveSubTab('quoter');
    showToast(`"${product.name}" cargado.`, 'success');
  };

  return (
    <div className="space-y-6">
      {/* Header with Role-Filtered Sub-Tabs */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h1 className="text-xl sm:text-2xl lg:text-3xl font-bold text-slate-900 tracking-tight truncate">
              {isOwner ? 'Cotizador Melamina & SJ' : 'Cotizador y Vitrina'}
            </h1>
            {isMostrador && (
              <p className="hidden sm:block text-xs text-slate-500 mt-0.5">
                Cotizador Express (Detal / Mayorista B2B), Boceto Rápido y Vitrina.
              </p>
            )}
          </div>

          {isMostrador && (
            <button
              type="button"
              onClick={() => setShowVisitLeadModal(true)}
              className="lg:hidden px-3 py-2 rounded-xl border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-900 text-[11px] font-extrabold inline-flex items-center gap-1 whitespace-nowrap shrink-0 transition"
            >
              <CalendarPlus className="w-3.5 h-3.5 text-amber-700" />
              <span>+ Visita</span>
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isMostrador && (
            <button
              type="button"
              onClick={() => setShowVisitLeadModal(true)}
              className="hidden lg:inline-flex px-3.5 py-2 rounded-xl border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-900 text-xs font-extrabold items-center gap-1.5 whitespace-nowrap transition"
            >
              <CalendarPlus className="w-3.5 h-3.5 text-amber-700" />
              <span>+ Visita Medidas</span>
            </button>
          )}

          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl text-xs overflow-x-auto whitespace-nowrap w-full sm:w-auto">
            <button
              type="button"
              onClick={() => setActiveSubTab('quoter')}
              className={`px-3 py-2 rounded-lg font-semibold flex items-center gap-1.5 shrink-0 transition-colors ${
                activeSubTab === 'quoter'
                  ? 'bg-white text-slate-900 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <FileText className="w-3.5 h-3.5" />
              <span>Cotizar</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveSubTab('saved')}
              className={`px-3 py-2 rounded-lg font-semibold flex items-center gap-1.5 shrink-0 transition-colors ${
                activeSubTab === 'saved'
                  ? 'bg-white text-[#0E5D6D] shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <FolderOpen className="w-3.5 h-3.5 text-[#179BAE]" />
              <span>Guardadas</span>
              <span
                className={`rounded-md px-1.5 py-0.5 text-[10px] font-extrabold font-mono tabular-nums ${
                  activeSubTab === 'saved'
                    ? 'bg-[#EAF6F9] text-[#0E5D6D]'
                    : 'bg-slate-200/80 text-slate-700'
                }`}
              >
                {totalVisibleQuotesCount}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActiveSubTab('b2b')}
              className={`px-3 py-2 rounded-lg font-semibold flex items-center gap-1.5 shrink-0 transition-colors ${
                activeSubTab === 'b2b'
                  ? 'bg-white text-[#0E5D6D] shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Store className="w-3.5 h-3.5 text-[#179BAE]" />
              <span>B2B</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveSubTab('sketch')}
              className={`px-3 py-2 rounded-lg font-semibold flex items-center gap-1.5 shrink-0 transition-colors ${
                activeSubTab === 'sketch'
                  ? 'bg-white text-[#0E5D6D] shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5 text-[#A67744]" />
              <span>Boceto</span>
            </button>

            {canUseVitrina && (
              <button
                type="button"
                onClick={() => setActiveSubTab('vitrina')}
                className={`px-3 py-2 rounded-lg font-semibold flex items-center gap-1.5 shrink-0 transition-colors ${
                  activeSubTab === 'vitrina'
                    ? 'bg-white text-emerald-800 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <ShoppingBag className="w-3.5 h-3.5 text-emerald-600" />
                <span>Vitrina</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setActiveSubTab('catalog')}
              className={`px-3 py-2 rounded-lg font-semibold flex items-center gap-1.5 shrink-0 transition-colors ${
                activeSubTab === 'catalog'
                  ? 'bg-white text-slate-900 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <BookOpen className="w-3.5 h-3.5" />
              <span>Catálogo</span>
            </button>
          </div>
        </div>
      </div>

      {activeSubTab === 'saved' ? (
        <div className="bg-white rounded-3xl border border-slate-200 p-4 sm:p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-extrabold text-slate-900">
                Cotizaciones guardadas ({scopedQuotes.length})
              </h2>
              <p className="text-xs text-slate-500">
                Cuando el cliente apruebe o pague, pásala a Orden de Trabajo en 1 clic sin volver a
                digitar nada.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setActiveSubTab('quoter')}
              className="min-h-[40px] px-4 rounded-xl bg-[#179BAE] hover:bg-[#138495] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 self-start sm:self-auto"
            >
              <Plus className="w-4 h-4" />
              <span>Nueva cotización</span>
            </button>
          </div>

          <div className="flex flex-col lg:flex-row items-stretch lg:items-center gap-2.5">
            <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-100 text-xs shrink-0 overflow-x-auto">
              {[
                { id: 'pendientes' as const, label: 'Sin Orden / Borrador', count: savedQuotesCounts.pendientes },
                { id: 'aprobadas' as const, label: 'Con Orden', count: savedQuotesCounts.aprobadas },
                { id: 'todas' as const, label: 'Todas', count: savedQuotesCounts.todas },
              ].map((st) => (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => setSavedStatusFilter(st.id)}
                  className={`px-3 py-1.5 rounded-lg font-bold transition whitespace-nowrap inline-flex items-center gap-1.5 ${
                    savedStatusFilter === st.id
                      ? 'bg-white text-[#0E5D6D] shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <span>{st.label}</span>
                  <span className="font-mono text-[10px] opacity-80 tabular-nums">({st.count})</span>
                </button>
              ))}
            </div>

            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={savedSearch}
                onChange={(e) => setSavedSearch(e.target.value)}
                placeholder="Buscar por cliente, proyecto, folio o pedido (PED-...)..."
                className="w-full min-h-[40px] pl-10 pr-3 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-900"
              />
            </div>

            {!isMostrador && (
              <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-100 text-xs shrink-0">
                {[
                  { id: 'all' as const, label: 'Todos' },
                  { id: 'sj_creative' as const, label: 'SJ Creative' },
                  { id: 'el_artesano' as const, label: 'El Artesano' },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setSavedBizFilter(opt.id)}
                    className={`px-3 py-1.5 rounded-lg font-bold transition ${
                      savedBizFilter === opt.id
                        ? 'bg-white text-slate-900 shadow-2xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          {scopedQuotes.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-200 p-8 text-center space-y-2">
              <FolderOpen className="w-8 h-8 text-slate-300 mx-auto" />
              <div className="text-sm font-bold text-slate-800">
                {savedSearch || savedStatusFilter !== 'todas'
                  ? 'No hay cotizaciones en esta vista'
                  : 'Aún no hay cotizaciones guardadas'}
              </div>
              <p className="text-xs text-slate-500 max-w-sm mx-auto">
                Cuando pulses &ldquo;Guardar cotización&rdquo; en el Cotizador o desde Despiece 2D,
                aparecerán aquí listas para aprobar y pasar a producción.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
              {scopedQuotes.map((q) => {
                const linkedOrder = getLinkedOrder(q);
                const hasOrder = Boolean(linkedOrder);
                const discarded = isQuoteDiscarded(q);
                const orderStatusMeta = linkedOrder ? getSimpleStatusMeta(linkedOrder) : null;
                const firstItem = q.items?.[0];
                const dimsLabel =
                  q.laserDetails?.widthCm && q.laserDetails?.heightCm
                    ? `${q.laserDetails.widthCm}×${q.laserDetails.heightCm} cm`
                    : firstItem && firstItem.widthMm > 0 && firstItem.heightMm > 0
                      ? `${Number((firstItem.widthMm / 10).toFixed(1))}×${Number((firstItem.heightMm / 10).toFixed(1))} cm`
                      : null;

                return (
                  <div
                    key={q.id}
                    className={`rounded-2xl border p-4 flex flex-col justify-between gap-3 ${
                      hasOrder
                        ? 'border-emerald-200 bg-emerald-50/30'
                        : discarded
                          ? 'border-rose-200/70 bg-slate-50/70'
                          : 'border-slate-200 bg-slate-50/70'
                    }`}
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-[11px] font-bold text-[#0E5D6D]">
                          {q.folio}
                        </span>
                        <span
                          className={`rounded-md px-2 py-0.5 text-[10px] font-extrabold uppercase ${
                            hasOrder
                              ? 'bg-emerald-100 text-emerald-800'
                              : discarded
                                ? 'bg-rose-100 text-rose-700'
                                : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {linkedOrder
                            ? `${linkedOrder.orderNumber} · ${orderStatusMeta?.label || 'Activa'}`
                            : discarded
                              ? 'Descartada · Sin orden'
                              : q.status === 'aprobada'
                                ? 'Sin orden activa'
                                : 'Borrador / Pendiente'}
                        </span>
                      </div>

                      <div className="text-sm font-extrabold text-slate-900 leading-snug">
                        {q.title}
                      </div>
                      <div className="text-xs text-slate-600 truncate">
                        {q.clientName} · {q.date}
                      </div>
                      <div className="text-[11px] text-slate-500 truncate">
                        {firstItem?.materialName ||
                          (q.negocioResponsable === 'sj_creative' ? 'SJ Creative' : 'El Artesano')}
                        {dimsLabel ? ` · ${dimsLabel}` : ''}
                        {q.laserDetails?.passes && q.laserDetails.passes > 1
                          ? ` · ${q.laserDetails.passes} pasadas`
                          : ''}
                      </div>

                      <div className="flex items-center justify-between pt-1">
                        <span className="text-[11px] font-semibold text-slate-500">
                          {q.negocioResponsable === 'sj_creative' ? 'SJ Creative' : 'El Artesano'} ·{' '}
                          {q.items?.reduce((s, i) => s + (i.quantity || 1), 0) || 1} und
                        </span>
                        <span className="font-mono text-base font-black text-slate-900 tabular-nums">
                          {settings.currencySymbol} {q.total.toLocaleString('es-CO')}
                        </span>
                      </div>
                    </div>

                    <div className="pt-2.5 border-t border-slate-200/80 space-y-2">
                      {linkedOrder ? (
                        <button
                          type="button"
                          onClick={() => onConvertedToOrder(linkedOrder.id)}
                          className="w-full min-h-[38px] px-3 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-extrabold text-xs inline-flex items-center justify-center gap-1.5 transition"
                        >
                          <Eye className="w-3.5 h-3.5 shrink-0" />
                          <span>
                            Ver Orden {linkedOrder.orderNumber} ({orderStatusMeta?.label || 'En taller'})
                          </span>
                        </button>
                      ) : isSavedQuoteBelowCustomMin(q) ? (
                        <div className="rounded-xl border border-amber-300 bg-amber-50 p-2.5 text-[11px] font-bold text-amber-900 space-y-1">
                          <div>{buildLowCustomQuoteAlertMessage(q.total)}</div>
                          <div className="text-[10px] font-semibold text-amber-800">
                            Sugiere ajustar cantidad para llegar a $10.000 COP o elegir vitrina.
                          </div>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => openApprovalModalForSavedQuote(q)}
                          className={`w-full min-h-[38px] px-3 py-2 text-white rounded-xl font-extrabold text-xs inline-flex items-center justify-center gap-1.5 transition ${
                            discarded
                              ? 'bg-slate-800 hover:bg-slate-900'
                              : 'bg-[#179BAE] hover:bg-[#138495]'
                          }`}
                        >
                          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                          <span>
                            {discarded
                              ? 'Reactivar y Convertir en Orden'
                              : 'Convertir en Orden (Cliente Aprobó)'}
                          </span>
                        </button>
                      )}

                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onOpenWhatsApp(q)}
                          className="px-2.5 py-1.5 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 rounded-lg font-bold text-[11px] inline-flex items-center gap-1"
                        >
                          <MessageSquare className="w-3.5 h-3.5" />
                          <span>WhatsApp</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onOpenPrint(q)}
                          className="px-2.5 py-1.5 bg-white border border-slate-200 text-slate-700 hover:bg-slate-100 rounded-lg font-bold text-[11px] inline-flex items-center gap-1"
                        >
                          <Printer className="w-3.5 h-3.5" />
                          <span>PDF</span>
                        </button>
                        {!hasOrder && !discarded && (
                          <button
                            type="button"
                            onClick={() => {
                              updateQuoteStatus(q.id, 'descartada');
                              showToast(`Cotización ${q.folio} marcada como descartada.`, 'info');
                            }}
                            className="ml-auto px-2.5 py-1.5 text-slate-500 hover:text-rose-700 hover:bg-rose-50 rounded-lg font-semibold text-[11px] inline-flex items-center gap-1"
                          >
                            <Ban className="w-3 h-3" />
                            <span>Descartar</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : activeSubTab === 'catalog' ? (
        <CatalogView embedded onSelectProductForOrder={handleApplyCatalogProduct} />
      ) : activeSubTab === 'vitrina' && canUseVitrina ? (
        <VitrinaQuickSalePanel />
      ) : activeSubTab === 'sketch' ? (
        <QuickSketchGenerator
          clientName={clientName}
          clientPhone={clientPhone}
          defaultWidthCm={largoCm}
          defaultHeightCm={anchoCm}
          onAttachSketch={(photo, meta) => {
            setReferencePhotos((prev) => [...prev, photo].slice(0, 3));
            if (!title.trim()) setTitle(`Diseño personalizado: ${meta.text}`);
            setLargoCm(meta.widthCm);
            setAnchoCm(meta.heightCm);
            setActiveSubTab('quoter');
            showToast('Boceto con marca de agua adjuntado a la cotización.', 'success');
          }}
        />
      ) : activeSubTab === 'b2b' ? (
        <div className="bg-white rounded-3xl border border-slate-200 p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-extrabold text-slate-900">
                Tarifario Mayorista B2B (Panaderías, Reposterías y Comercios)
              </h2>
              <p className="text-xs text-slate-500">
                Precios precargados desde 6 o 12 unidades. Haz clic en cualquier referencia para
                cargarla al Cotizador con tarifa Mayorista.
              </p>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {(['Todas', 'Blondas', 'Toppers Acrílico', 'Letreros MDF', 'Pines'] as const).map(
                (cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setB2bCategoryFilter(cat)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition ${
                      b2bCategoryFilter === cat
                        ? 'bg-[#179BAE] text-white'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {cat}
                  </button>
                )
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {CATALOGO_MAYORISTA_B2B.filter(
              (p) => b2bCategoryFilter === 'Todas' || p.categoria === b2bCategoryFilter
            ).map((preset) => (
              <div
                key={preset.id}
                className="rounded-2xl border border-slate-200 bg-[#FBFDFE] p-4 flex flex-col justify-between gap-3 hover:border-[#229BB1] transition"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="rounded-lg bg-[#EAF6F9] text-[#0E5D6D] px-2 py-0.5 text-[10px] font-extrabold">
                      {preset.categoria}
                    </span>
                    <span className="text-[11px] font-bold text-slate-400">
                      Mín. {preset.minQty} un.
                    </span>
                  </div>
                  <div className="text-sm font-extrabold text-slate-900 mt-1.5">
                    {preset.nombre}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    {preset.largoCm} × {preset.anchoCm} cm · ~{preset.minutosEstPorLote} min lote
                  </div>
                </div>

                <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2">
                  <div>
                    <div className="text-[10px] font-semibold text-slate-400">
                      Mayorista / un.
                    </div>
                    <div className="text-base font-black font-mono text-emerald-700 tabular-nums">
                      {formatCOP(preset.precioMayoristaUnit)}
                    </div>
                    <div className="text-[10px] text-slate-400 line-through font-mono">
                      Detal {formatCOP(preset.precioDetalUnit)}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleApplyB2BPreset(preset)}
                    className="rounded-xl bg-slate-900 hover:bg-[#179BAE] text-white px-3 py-2 text-xs font-bold transition"
                  >
                    Cargar Lote
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-8 items-start">
          {/* Left: Clean Essentials Form */}
          <div className="xl:col-span-8 space-y-6">
            {/* Business Switch (hidden for Mostrador who quotes SJ Creative only) */}
            {!isMostrador && (
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setNegocioResponsable('el_artesano')}
                  className={`p-4 rounded-2xl border text-left flex items-center gap-3 transition-colors ${
                    negocioResponsable === 'el_artesano'
                      ? 'border-amber-500 bg-amber-50/70 text-slate-900'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <div className="w-10 h-10 rounded-xl bg-amber-600 text-white flex items-center justify-center shrink-0">
                    <Hammer className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="font-bold text-sm truncate">El Artesano</div>
                    <div className="text-xs text-slate-500 truncate">
                      Carpintería &amp; Melamina (Control Total)
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setNegocioResponsable('sj_creative')}
                  className={`p-4 rounded-2xl border text-left flex items-center gap-3 transition-colors ${
                    negocioResponsable === 'sj_creative'
                      ? 'border-[#179BAE] bg-[#E6F7F9]/60 text-slate-900'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <div className="w-10 h-10 rounded-xl bg-[#179BAE] text-white flex items-center justify-center shrink-0">
                    <Zap className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="font-bold text-sm truncate">SJ Creative</div>
                    <div className="text-xs text-slate-500 truncate">
                      Corte y grabado láser
                    </div>
                  </div>
                </button>
              </div>
            )}

            {isOwnerReadOnlySJ && (
              <div className="rounded-2xl border border-[#BDE0E8] bg-[#EAF6F9] px-4 py-3 flex items-center gap-2.5 text-xs text-[#0E5D6D]">
                <Eye className="w-4 h-4 text-[#179BAE] shrink-0" />
                <span>
                  <strong>Modo Supervisión · Solo Lectura (Cotizador SJ):</strong> Puedes simular
                  precios de corte láser. Las ventas de mostrador las crea Mostrador SJ para evitar
                  descuadres.
                </span>
              </div>
            )}

            {/* Client & Project Card */}
            <div className="bg-white rounded-3xl p-6 border border-slate-200 space-y-5">
              <h2 className="text-sm font-bold text-slate-900">Datos del trabajo</h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                    Nombre del trabajo *
                  </label>
                  <input
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="Ej: Letrero acrílico o Mueble TV"
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                    Cliente
                  </label>
                  <input
                    type="text"
                    list="quoter-clients-list"
                    value={clientName}
                    onChange={(e) => {
                      const val = e.target.value;
                      setClientName(val);
                      const match = clients.find((c) => c.name === val);
                      if (match) {
                        setClientId(match.id);
                        setClientPhone(match.phone);
                        setClientEmail(match.email);
                      } else {
                        setClientId('');
                      }
                    }}
                    placeholder="Nombre del cliente"
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm"
                  />
                  <datalist id="quoter-clients-list">
                    {clients.slice(0, 60).map((c) => (
                      <option key={c.id} value={c.name} />
                    ))}
                  </datalist>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                    WhatsApp
                  </label>
                  <input
                    type="text"
                    value={clientPhone}
                    onChange={(e) => setClientPhone(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm font-mono"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                    Fecha de entrega
                  </label>
                  <input
                    type="date"
                    value={promiseDate}
                    onChange={(e) => setPromiseDate(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm font-mono"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                    Hora de entrega
                  </label>
                  <input
                    type="time"
                    value={promiseTime}
                    onChange={(e) => setPromiseTime(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm font-mono"
                  />
                </div>
              </div>

              {/* Photo Attachment */}
              <div className="flex flex-wrap items-center gap-3 pt-1">
                <label className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-xs rounded-xl cursor-pointer inline-flex items-center gap-2 transition-colors">
                  <Upload className="w-4 h-4" />
                  <span>Adjuntar foto</span>
                  <input
                    type="file"
                    accept="image/*"
                    multiple
                    disabled={referencePhotos.length >= 3}
                    onChange={handlePhotoUpload}
                    className="hidden"
                  />
                </label>
                {referencePhotos.map((ph) => (
                  <div
                    key={ph.id}
                    className="relative w-12 h-12 rounded-xl overflow-hidden border border-slate-200"
                  >
                    <img
                      src={ph.url}
                      alt={ph.name}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                    <button
                      type="button"
                      onClick={() => setReferencePhotos((prev) => prev.filter((x) => x.id !== ph.id))}
                      className="absolute top-0 right-0 bg-slate-900/75 text-white p-0.5"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            </div>

            {/* Clean Production Inputs */}
            {negocioResponsable === 'sj_creative' ? (
              <div className="bg-white rounded-3xl p-5 sm:p-6 border border-slate-200 space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-2.5">
                  <div>
                    <h2 className="text-sm font-bold text-slate-900">
                      Calculadora de Costos Reales · SJ
                    </h2>
                    <p className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                      {laserSummary.lane === 'estandar_mayorista'
                        ? `Carril 1 · Mayorista B2B: $0 alistamiento · ${laserSummary.volumeScaleLabel} · Sin mínimo`
                        : laserSummary.lane === 'estandar_catalogo'
                          ? 'Carril 1 · Catálogo / Stock: $0 alistamiento · Precio exacto sin mínimo'
                          : `Carril 2 · Personalizado: +15% merma ×${laserSummary.multiplicadorAplicado} + Láser + ${formatCOP(fixedCostsConfig.customSetupDesignFee ?? 5000)} alistamiento · Mín. $10.000`}
                    </p>
                  </div>
                  <div className="inline-flex flex-wrap rounded-xl bg-slate-100 p-1 text-xs">
                    <button
                      type="button"
                      onClick={() => {
                        setSjOrderMode('personalizado');
                      }}
                      className={`px-3 py-1 rounded-lg font-bold transition ${
                        sjOrderMode === 'personalizado'
                          ? 'bg-white text-slate-900 shadow-2xs'
                          : 'text-slate-500'
                      }`}
                    >
                      Personalizado
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSjOrderMode('estandar');
                      }}
                      className={`px-3 py-1 rounded-lg font-bold transition ${
                        sjOrderMode === 'estandar'
                          ? 'bg-white text-emerald-800 shadow-2xs'
                          : 'text-slate-500'
                      }`}
                    >
                      Estándar / Stock
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSjOrderMode('mayorista');
                        setQty((prev) => Math.max(6, prev));
                      }}
                      className={`px-3 py-1 rounded-lg font-bold transition ${
                        sjOrderMode === 'mayorista'
                          ? 'bg-white text-[#0E5D6D] shadow-2xs'
                          : 'text-slate-500'
                      }`}
                    >
                      Mayorista (6+)
                    </button>
                  </div>
                </div>

                {/* Attached .SVG Indicator if coming from Planos .SVG */}
                {attachedSvg && (
                  <div className="rounded-xl bg-[#EAF6F9] border border-[#BDE0E8] px-3 py-2 flex items-center justify-between gap-2 text-xs text-[#0E5D6D]">
                    <div className="flex items-center gap-2 min-w-0 font-bold">
                      <Paperclip className="w-4 h-4 text-[#229BB1] shrink-0" />
                      <span className="truncate">
                        .SVG adjunto: {attachedSvg.filename} ({(attachedSvg.widthMm / 10).toFixed(1)}×
                        {(attachedSvg.heightMm / 10).toFixed(1)} cm)
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setAttachedSvg(null)}
                      className="p-1 rounded-lg hover:bg-[#D7EEF3] text-[#0E5D6D] shrink-0"
                      aria-label="Quitar SVG adjunto"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}

                {sjOrderMode === 'mayorista' && qty < 6 && (
                  <div className="rounded-xl bg-amber-50 border border-amber-200 px-3.5 py-2.5 text-xs text-amber-900 flex items-center justify-between gap-2">
                    <span>
                      <strong>Candado Mayorista B2B:</strong> aplica desde <strong>6 unidades</strong>. Con{' '}
                      {qty} un. usa Estándar / Stock o ajusta a 6.
                    </span>
                    <button
                      type="button"
                      onClick={() => setQty(6)}
                      className="shrink-0 px-2.5 py-1 rounded-lg bg-amber-600 text-white font-bold text-[11px] hover:bg-amber-700"
                    >
                      Ajustar a 6
                    </button>
                  </div>
                )}

                {/* BLOQUE 1: MATERIAL Y MEDIDAS (+15% merma técnica automática) */}
                <div className="space-y-3">
                  <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
                    1. Material y medidas
                  </div>
                  <div className="grid grid-cols-3 gap-3">
                    <div className="col-span-3">
                      <label className="block text-xs font-semibold text-slate-600 mb-1">
                        Material principal
                      </label>
                      <select
                        value={sjMaterialKey}
                        onChange={(e) => setSjMaterialKey(e.target.value as SjMaterialKey)}
                        className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm font-medium text-slate-900"
                      >
                        {(['MDF', 'Acrílicos', 'Cartulina', 'Adhesivos'] as const).map((cat) => (
                          <optgroup key={cat} label={cat}>
                            {LISTA_MATERIALES_SJ.filter((m) => m.categoria === cat).map((m) => (
                              <option key={m.key} value={m.key}>
                                {m.nombre}
                              </option>
                            ))}
                          </optgroup>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-600 mb-1">
                        Ancho (cm)
                      </label>
                      <input
                        type="number"
                        min="0.5"
                        step="0.5"
                        value={largoCm}
                        onChange={(e) => {
                          setLargoCm(parseFloat(e.target.value) || 0);
                          setManualMinutesOverride(null);
                        }}
                        className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 text-sm font-mono tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 mb-1">
                        Alto (cm)
                      </label>
                      <input
                        type="number"
                        min="0.5"
                        step="0.5"
                        value={anchoCm}
                        onChange={(e) => {
                          setAnchoCm(parseFloat(e.target.value) || 0);
                          setManualMinutesOverride(null);
                        }}
                        className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 text-sm font-mono tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 mb-1">
                        Cantidad
                      </label>
                      <input
                        type="number"
                        min="1"
                        value={qty}
                        onChange={(e) => {
                          setQty(Math.max(1, parseInt(e.target.value, 10) || 1));
                          setManualMinutesOverride(null);
                        }}
                        className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 text-sm font-mono tabular-nums"
                      />
                    </div>
                  </div>

                  {sjOrderMode === 'mayorista' && (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#EAF6F9]/80 border border-[#BDE0E8] px-3 py-2">
                      <span className="text-[11px] font-bold text-[#0E5D6D]">
                        Escala B2B automática: {laserSummary.volumeScaleLabel}
                      </span>
                      <div className="flex flex-wrap items-center gap-1">
                        {[6, 12, 50, 100].map((tierQty) => (
                          <button
                            key={tierQty}
                            type="button"
                            onClick={() => {
                              setQty(tierQty);
                              setManualMinutesOverride(null);
                            }}
                            className={`px-2.5 py-1 rounded-lg text-[11px] font-extrabold font-mono tabular-nums transition ${
                              qty >= tierQty &&
                              ((tierQty === 6 && qty < 12) ||
                                (tierQty === 12 && qty < 50) ||
                                (tierQty === 50 && qty < 100) ||
                                tierQty === 100)
                                ? 'bg-[#0E5D6D] text-white'
                                : 'bg-white border border-[#BDE0E8] text-[#0E5D6D] hover:bg-[#D7EEF3]'
                            }`}
                          >
                            {tierQty}+
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer select-none pt-0.5">
                    <input
                      type="checkbox"
                      checked={includeAdhesiveLaminate}
                      onChange={(e) => setIncludeAdhesiveLaminate(e.target.checked)}
                      className="w-4 h-4 rounded accent-[#229BB1]"
                    />
                    <span>Incluye Adhesivo / Laminado</span>
                    <span className="text-[11px] font-normal text-slate-400">
                      (incluye +15% merma técnica automática)
                    </span>
                  </label>
                </div>

                {/* BLOQUE 2: TRABAJO REAL DE MÁQUINA (Ruijie 1390) */}
                <div className="space-y-3 pt-4 border-t border-slate-100">
                  <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
                    2. Trabajo de máquina y pasadas (Ruijie 1390)
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {[
                      {
                        label: 'Solo Corte',
                        active: includeCut,
                        toggle: () => {
                          setIncludeCut((v) => !v);
                          setManualMinutesOverride(null);
                        },
                      },
                      {
                        label: 'Marcado / Delineado',
                        active: includeMark,
                        toggle: () => {
                          setIncludeMark((v) => !v);
                          setManualMinutesOverride(null);
                        },
                      },
                      {
                        label: 'Grabado / Relleno',
                        active: includeEngrave,
                        toggle: () => {
                          setIncludeEngrave((v) => !v);
                          setManualMinutesOverride(null);
                        },
                      },
                      {
                        label: 'Acabado / Ensamble',
                        active: includeManualFinish,
                        toggle: () => setIncludeManualFinish((v) => !v),
                      },
                    ].map((proc) => (
                      <button
                        key={proc.label}
                        type="button"
                        onClick={proc.toggle}
                        className={`min-h-[40px] px-2.5 py-2 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 transition text-center ${
                          proc.active
                            ? 'bg-[#EAF6F9] border-[#229BB1] text-[#0E5D6D]'
                            : 'bg-slate-50 border-slate-200 text-slate-500 hover:bg-slate-100'
                        }`}
                      >
                        {proc.active && <Check className="w-3.5 h-3.5 text-[#229BB1] shrink-0" />}
                        <span className="leading-tight">{proc.label}</span>
                      </button>
                    ))}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 mb-1">
                        Pasadas de corte en máquina
                      </label>
                      <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-xl">
                        {([1, 2, 3] as const).map((p) => (
                          <button
                            key={p}
                            type="button"
                            onClick={() => {
                              setPasses(p);
                              setManualMinutesOverride(null);
                            }}
                            className={`min-h-[36px] rounded-lg text-xs font-extrabold transition ${
                              passes === p
                                ? 'bg-slate-900 text-white shadow-2xs'
                                : 'text-slate-600 hover:text-slate-900'
                            }`}
                          >
                            {p === 1 ? '1x Normal' : `${p}x Pasadas`}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="text-xs font-semibold text-slate-600">
                          Minutos de máquina
                        </label>
                        {manualMinutesOverride !== null && (
                          <button
                            type="button"
                            onClick={() => setManualMinutesOverride(null)}
                            className="text-[11px] font-bold text-[#179BAE] hover:underline inline-flex items-center gap-1"
                          >
                            <RotateCcw className="w-3 h-3" />
                            Auto ({laserSummary.estimatedMinutesBreakdown.totalAutoMachineMinutes}m)
                          </button>
                        )}
                      </div>
                      <input
                        type="number"
                        min="0.5"
                        step="0.5"
                        value={
                          manualMinutesOverride !== null
                            ? manualMinutesOverride
                            : laserSummary.estimatedMinutesBreakdown.totalAutoMachineMinutes
                        }
                        onChange={(e) => {
                          const v = parseFloat(e.target.value);
                          setManualMinutesOverride(Number.isFinite(v) && v >= 0 ? v : null);
                        }}
                        className="w-full min-h-[44px] bg-slate-50 border border-slate-200 rounded-xl px-3 text-sm font-mono font-bold tabular-nums"
                      />
                    </div>
                  </div>
                </div>

                {/* BLOQUE 3: TRABAJO DE DISEÑO EN MOSTRADOR */}
                <div className="space-y-2.5 pt-4 border-t border-slate-100">
                  <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
                    3. Diseño en Mostrador
                  </div>
                  {activeSjLane === 'personalizado_detal' ? (
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      {[
                        {
                          id: 'ready_file' as DesignWorkTier,
                          label: 'Archivo listo',
                          sub: '$0',
                        },
                        {
                          id: 'quick_adjust' as DesignWorkTier,
                          label: 'Texto / Vectorizar / Ajuste',
                          sub: formatCOP(fixedCostsConfig.designQuickFee),
                        },
                        {
                          id: 'custom_complex' as DesignWorkTier,
                          label: 'Diseño personalizado complejo',
                          sub: formatCOP(fixedCostsConfig.designComplexFee),
                        },
                      ].map((tier) => (
                        <button
                          key={tier.id}
                          type="button"
                          onClick={() => setDesignTier(tier.id)}
                          className={`min-h-[50px] px-3 py-2 rounded-xl border text-left transition flex flex-col justify-center ${
                            designTier === tier.id
                              ? 'bg-[#EAF6F9] border-[#229BB1] text-[#0E5D6D]'
                              : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                          }`}
                        >
                          <span className="text-xs font-extrabold leading-tight">{tier.label}</span>
                          <span className="text-[11px] font-mono font-bold opacity-80 mt-0.5 tabular-nums">
                            {tier.sub}
                          </span>
                        </button>
                      ))}
                    </div>
                  ) : (
                    <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 px-3.5 py-2.5 text-xs font-semibold text-emerald-900">
                      Producto estándar / catálogo de stock: tarifa de diseño $0 y sin mínimo de compra (se cobra el valor exacto calculado).
                    </div>
                  )}
                </div>

                {/* BLOQUE 4: CARRITO MULTIPIEZA SJ CREATIVE */}
                <div className="space-y-3 pt-4 border-t border-slate-100">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
                        4. Piezas en esta cotización ({sjCartItems.length})
                      </div>
                      <p className="text-[11px] text-slate-500">
                        Agrega varias piezas/materiales en un solo comprobante o cotiza directamente la pieza actual.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={handleAddSjPieceToCart}
                      className="min-h-[38px] px-3.5 py-2 rounded-xl bg-[#0E4D5B] hover:bg-[#0A3D49] text-white text-xs font-extrabold inline-flex items-center gap-1.5 shadow-2xs"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>+ Agregar pieza a la cotización</span>
                    </button>
                  </div>

                  {sjCartItems.length > 0 && (
                    <div className="space-y-2 rounded-2xl border border-[#BDE0E8] bg-[#F4FAFB] p-3">
                      {sjCartItems.map((item, idx) => (
                        <div
                          key={item.id}
                          className="flex items-center justify-between gap-2 rounded-xl bg-white border border-slate-200 px-3 py-2 text-xs"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="font-bold text-slate-900 truncate">
                              {idx + 1}. {item.materialName} · {(item.widthMm / 10).toFixed(1)}×
                              {(item.heightMm / 10).toFixed(1)} cm × {item.quantity} und
                            </div>
                            <div className="text-[11px] text-slate-500 font-mono tabular-nums">
                              Unit: {formatCOP(item.unitPrice)} · Máq: {item.estimatedMinutes} min
                            </div>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <span className="font-mono font-extrabold text-[#0E5D6D] tabular-nums">
                              {formatCOP(item.subtotal)}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleRemoveSjPieceFromCart(item.id)}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                              aria-label="Quitar pieza"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                      <div className="flex items-center justify-between pt-1.5 px-1 text-xs font-extrabold text-[#0E5D6D]">
                        <span>
                          Total consolidado ({sjCartItems.length}{' '}
                          {sjCartItems.length === 1 ? 'pieza' : 'piezas'}) · Redondeo $500 ·{' '}
                          {sjCartBreakdown.hasCustomItems ? 'Mín. personalizado $10.000' : 'Sin mínimo en estándar'}
                        </span>
                        <span className="font-mono text-sm tabular-nums">
                          {formatCOP(sjConsolidatedTotal)}
                        </span>
                      </div>
                    </div>
                  )}
                </div>

                {/* Progressive Disclosure: Commercial Discount & Admin Nesting */}
                <details className="group rounded-2xl border border-slate-200 bg-slate-50/70">
                  <summary className="px-4 py-3 text-xs font-semibold text-slate-600 cursor-pointer flex items-center justify-between list-none">
                    <span>
                      {isAdmin ? 'Descuento y vista de anidado' : 'Aplicar descuento comercial'}
                    </span>
                    <ChevronDown className="w-4 h-4 text-slate-400 group-open:rotate-180 transition-transform" />
                  </summary>
                  <div className="p-4 pt-2 space-y-4 border-t border-slate-200/70">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                      <div>
                        <label className="block font-semibold text-slate-600 mb-1">
                          Descuento (%) {isMostrador ? '· Máx 15%' : ''}
                        </label>
                        <input
                          type="number"
                          min="0"
                          max="60"
                          value={discountPercent}
                          onChange={(e) => setDiscountPercent(parseFloat(e.target.value) || 0)}
                          className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 font-mono tabular-nums"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-600 mb-1">
                          Notas para Cola Láser (opcional)
                        </label>
                        <input
                          type="text"
                          value={notes}
                          onChange={(e) => setNotes(e.target.value)}
                          placeholder="Ej: entregar con cinta doble faz"
                          className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2"
                        />
                      </div>
                    </div>

                    {isAdmin && (
                      <NestingVisualizer
                        sheetWidthMm={selectedSjMaterial.anchoHojaMm}
                        sheetHeightMm={selectedSjMaterial.altoHojaMm}
                        partWidthMm={Math.max(10, Math.round(largoCm * 10))}
                        partHeightMm={Math.max(10, Math.round(anchoCm * 10))}
                        materialName={selectedSjMaterial.nombre}
                        onApplyResults={(count) => {
                          setQty(count);
                          setManualMinutesOverride(null);
                          showToast(`Anidado aplicado: ${count} un.`, 'info');
                        }}
                      />
                    )}
                  </div>
                </details>
              </div>
            ) : (
              <div className="bg-white rounded-3xl p-6 border border-slate-200 space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h2 className="text-sm font-bold text-slate-900">
                    Piezas de carpintería ({pieces.length})
                  </h2>
                  <div className="flex items-center gap-2">
                    {onOpenInDespiece && pieces.length > 0 && (
                      <button
                        type="button"
                        onClick={() =>
                          onOpenInDespiece({
                            projectTitle: title.trim() || 'Despiece desde Mostrador',
                            ordenTrabajoRef: `COT-${Date.now().toString().slice(-4)}`,
                            clientName: clientName.trim() || 'Cliente Mostrador',
                            clientPhone: clientPhone.trim() || '+57 ',
                            pieces,
                            targetTab: 'editor',
                          })
                        }
                        className="px-3.5 py-2 bg-slate-900 hover:bg-black text-white font-semibold text-xs rounded-xl inline-flex items-center gap-1.5"
                      >
                        <LayoutGrid className="w-3.5 h-3.5" />
                        <span>Plano 2D</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        setPieces((prev) => [
                          ...prev,
                          {
                            id: `pc-${Date.now()}`,
                            pieceName: `Pieza ${prev.length + 1}`,
                            materialName: 'Tablero RH 18mm',
                            quantity: 1,
                            lengthMm: 600,
                            widthMm: 400,
                            thicknessMm: 18,
                            respectGrain: true,
                            edges: { l1: true, l2: false, a1: false, a2: false },
                          },
                        ])
                      }
                      className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 font-semibold text-xs rounded-xl inline-flex items-center gap-1"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Pieza</span>
                    </button>
                  </div>
                </div>

                {/* Responsive Pieces List: 2 clean labeled lines on <640px, inline 12-col grid on sm+ */}
                <div className="space-y-2.5">
                  <div className="hidden sm:grid sm:grid-cols-12 gap-2 px-2.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    <span className="col-span-5">Pieza</span>
                    <span className="col-span-2">Cant</span>
                    <span className="col-span-2">Largo (mm)</span>
                    <span className="col-span-2">Ancho (mm)</span>
                    <span className="col-span-1" />
                  </div>
                  {pieces.map((p, i) => (
                    <div
                      key={p.id}
                      className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-2 sm:space-y-0 sm:grid sm:grid-cols-12 sm:gap-2 sm:items-center"
                    >
                      {/* Mobile Line 1 / Desktop Col 1-5: Piece Name + Mobile Delete */}
                      <div className="flex items-center gap-2 sm:contents">
                        <div className="flex-1 sm:col-span-5">
                          <label className="block sm:hidden text-[10px] font-bold uppercase text-slate-400 mb-0.5">
                            Pieza
                          </label>
                          <input
                            type="text"
                            value={p.pieceName}
                            onChange={(e) => {
                              const next = [...pieces];
                              next[i] = { ...p, pieceName: e.target.value };
                              setPieces(next);
                            }}
                            placeholder="Nombre de pieza"
                            className="w-full bg-white border border-slate-200 rounded-lg px-2.5 py-2 sm:py-1.5 font-medium text-slate-900"
                          />
                        </div>
                        <button
                          type="button"
                          onClick={() => setPieces((prev) => prev.filter((x) => x.id !== p.id))}
                          className="sm:hidden mt-4 min-w-[38px] min-h-[38px] rounded-lg border border-slate-200 bg-white flex items-center justify-center text-slate-400 hover:text-red-600 shrink-0"
                          aria-label="Eliminar pieza"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>

                      {/* Mobile Line 2 (3 comfortable labeled columns) / Desktop Cols 6-11 */}
                      <div className="grid grid-cols-3 gap-2 sm:contents">
                        <div className="sm:col-span-2">
                          <label className="block sm:hidden text-[10px] font-bold uppercase text-slate-400 mb-0.5">
                            Cant
                          </label>
                          <input
                            type="number"
                            min="1"
                            value={p.quantity}
                            onChange={(e) => {
                              const next = [...pieces];
                              next[i] = { ...p, quantity: parseInt(e.target.value, 10) || 1 };
                              setPieces(next);
                            }}
                            title="Cantidad"
                            className="w-full bg-white border border-slate-200 rounded-lg px-2 py-2 sm:py-1.5 font-mono tabular-nums"
                          />
                        </div>
                        <div className="sm:col-span-2">
                          <label className="block sm:hidden text-[10px] font-bold uppercase text-slate-400 mb-0.5">
                            Largo (mm)
                          </label>
                          <input
                            type="number"
                            value={p.lengthMm}
                            onChange={(e) => {
                              const next = [...pieces];
                              next[i] = { ...p, lengthMm: parseInt(e.target.value, 10) || 0 };
                              setPieces(next);
                            }}
                            title="Largo mm"
                            className="w-full bg-white border border-slate-200 rounded-lg px-2 py-2 sm:py-1.5 font-mono tabular-nums"
                          />
                        </div>
                        <div className="sm:col-span-2">
                          <label className="block sm:hidden text-[10px] font-bold uppercase text-slate-400 mb-0.5">
                            Ancho (mm)
                          </label>
                          <input
                            type="number"
                            value={p.widthMm}
                            onChange={(e) => {
                              const next = [...pieces];
                              next[i] = { ...p, widthMm: parseInt(e.target.value, 10) || 0 };
                              setPieces(next);
                            }}
                            title="Ancho mm"
                            className="w-full bg-white border border-slate-200 rounded-lg px-2 py-2 sm:py-1.5 font-mono tabular-nums"
                          />
                        </div>
                      </div>

                      {/* Desktop Delete */}
                      <button
                        type="button"
                        onClick={() => setPieces((prev) => prev.filter((x) => x.id !== p.id))}
                        className="hidden sm:flex sm:col-span-1 justify-center text-slate-400 hover:text-red-600"
                        aria-label="Eliminar pieza"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>

                {/* Progressive Disclosure: Internal Carpentry Costing & SketchCut Import */}
                <details className="group rounded-2xl border border-slate-200 bg-slate-50/70">
                  <summary className="px-4 py-3 text-xs font-semibold text-slate-600 cursor-pointer flex items-center justify-between list-none">
                    <span>Ajustar costos internos e importar SketchCut</span>
                    <ChevronDown className="w-4 h-4 text-slate-400 group-open:rotate-180 transition-transform" />
                  </summary>
                  <div className="p-4 pt-2 space-y-4 border-t border-slate-200/70 text-xs">
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 font-mono tabular-nums">
                      <div>
                        <label className="block font-sans font-semibold text-slate-600 mb-1">
                          Madera / Tableros ($)
                        </label>
                        <input
                          type="number"
                          value={woodCost}
                          onChange={(e) => setWoodCost(parseFloat(e.target.value) || 0)}
                          className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2"
                        />
                      </div>
                      <div>
                        <label className="block font-sans font-semibold text-slate-600 mb-1">
                          Herrajes ($)
                        </label>
                        <input
                          type="number"
                          value={hardwareCost}
                          onChange={(e) => setHardwareCost(parseFloat(e.target.value) || 0)}
                          className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2"
                        />
                      </div>
                      <div>
                        <label className="block font-sans font-semibold text-slate-600 mb-1">
                          Laca / Acabado ($)
                        </label>
                        <input
                          type="number"
                          value={lacquerCost}
                          onChange={(e) => setLacquerCost(parseFloat(e.target.value) || 0)}
                          className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2"
                        />
                      </div>
                      <div>
                        <label className="block font-sans font-semibold text-slate-600 mb-1">
                          Horas hombre
                        </label>
                        <input
                          type="number"
                          value={estLaborHours}
                          onChange={(e) => setEstLaborHours(parseFloat(e.target.value) || 0)}
                          className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2"
                        />
                      </div>
                      <div>
                        <label className="block font-sans font-semibold text-slate-600 mb-1">
                          Valor hora ($)
                        </label>
                        <input
                          type="number"
                          value={laborRate}
                          onChange={(e) => setLaborRate(parseFloat(e.target.value) || 0)}
                          className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2"
                        />
                      </div>
                      <div>
                        <label className="block font-sans font-semibold text-slate-600 mb-1">
                          Margen (%)
                        </label>
                        <input
                          type="number"
                          value={carpentryMarginPct}
                          onChange={(e) => setCarpentryMarginPct(parseFloat(e.target.value) || 0)}
                          className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2"
                        />
                      </div>
                    </div>

                    <div className="pt-2 border-t border-slate-200 space-y-2">
                      <div className="font-semibold text-slate-700 flex items-center gap-1.5">
                        <ClipboardPaste className="w-3.5 h-3.5" />
                        <span>Pegar lista desde SketchCut</span>
                      </div>
                      <div className="flex flex-col sm:flex-row gap-2">
                        <textarea
                          rows={2}
                          value={sketchCutRaw}
                          onChange={(e) => setSketchCutRaw(e.target.value)}
                          placeholder="Puerta;Melamina 18mm;2;700;400;18"
                          className="flex-1 bg-white border border-slate-200 rounded-xl p-2 font-mono text-[11px]"
                        />
                        <button
                          type="button"
                          onClick={handleImportSketchCut}
                          className="px-4 py-2 bg-slate-800 hover:bg-slate-900 text-white font-semibold rounded-xl shrink-0"
                        >
                          Importar
                        </button>
                      </div>
                    </div>
                  </div>
                </details>
              </div>
            )}
          </div>

          {/* Right: Clean Counter Summary (Final Sale Price + Deposit Field ONLY) */}
          <div id="quoter-summary-card" className="xl:col-span-4 space-y-5 xl:sticky xl:top-24">
            <div className="bg-white rounded-3xl p-5 sm:p-6 border border-slate-200 space-y-5">
              <div className="space-y-1">
                <div className="text-xs font-semibold text-slate-500">
                  Precio de venta final
                </div>
                <div className="text-4xl font-bold text-slate-900 font-mono tabular-nums tracking-tight">
                  {settings.currencySymbol} {netTotal.toLocaleString('es-CO')}
                </div>
              </div>

              {/* Deposit Input */}
              <div className="space-y-2 pt-2 border-t border-slate-100">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="counter-deposit-input"
                    className="text-xs font-semibold text-slate-700"
                  >
                    Anticipo ({settings.currencySymbol}){isMostrador && netTotal > 0 ? ' · Mín. 50%' : ''}
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setDepositTouched(false);
                      setDepositAmount(splitDepositAndBalance(netTotal, 50).deposit);
                    }}
                    className="text-[11px] font-semibold text-[#179BAE] hover:underline"
                  >
                    50% sugerido
                  </button>
                </div>
                <input
                  id="counter-deposit-input"
                  type="number"
                  min={isMostrador && netTotal > 0 ? Math.ceil(netTotal * 0.5) : 0}
                  max={netTotal}
                  step="1000"
                  value={depositAmount}
                  onChange={(e) => {
                    setDepositTouched(true);
                    setDepositAmount(parseFloat(e.target.value) || 0);
                  }}
                  className="w-full min-h-[48px] bg-slate-50 border border-slate-200 rounded-2xl px-4 text-lg font-mono font-bold text-slate-900 tabular-nums"
                />
                {isMostrador && netTotal > 0 && effectiveDeposit < Math.ceil(netTotal * 0.5) && (
                  <p className="text-[11px] font-bold text-amber-700">
                    Mínimo obligatorio en Mostrador: {settings.currencySymbol}{' '}
                    {Math.ceil(netTotal * 0.5).toLocaleString('es-CO')} (50%)
                  </p>
                )}
                <div className="flex items-center justify-between text-xs text-slate-500 pt-1">
                  <span>Saldo contra entrega</span>
                  <strong className="font-mono text-slate-800 tabular-nums">
                    {settings.currencySymbol} {remainingBalance.toLocaleString('es-CO')}
                  </strong>
                </div>

                {effectiveDeposit > 0 && (
                  <div className="space-y-2 pt-2 border-t border-slate-100">
                    <label className="block text-[11px] font-semibold text-slate-600">
                      Medio de pago del anticipo
                    </label>
                    <select
                      value={depositPaymentMethod}
                      onChange={(e) => setDepositPaymentMethod(e.target.value as PaymentMethod)}
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-semibold text-slate-800"
                    >
                      <option value="efectivo">Efectivo</option>
                      <option value="nequi_daviplata">Nequi / Daviplata</option>
                      <option value="transferencia">Transferencia</option>
                      <option value="consignacion">Consignación</option>
                      <option value="tarjeta">Tarjeta</option>
                    </select>

                    {depositRequiresProof && (
                      <div className="rounded-xl bg-[#F4FAFB] border border-[#BDE0E8] p-2.5 space-y-2">
                        <input
                          type="text"
                          value={depositRef}
                          onChange={(e) => setDepositRef(e.target.value)}
                          placeholder="Nº referencia (mín. 4 car.) o adjunta foto *"
                          className="w-full bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 font-mono text-xs"
                        />
                        <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white border border-[#229BB1]/40 text-[#0E5D6D] text-[11px] font-bold cursor-pointer hover:bg-[#EAF6F9]">
                          <Upload className="w-3.5 h-3.5" />
                          <span>{depositReceipt ? 'Comprobante ✓' : 'Adjuntar captura'}</span>
                          <input
                            type="file"
                            accept="image/*"
                            className="hidden"
                            onChange={async (e) => {
                              const file = e.target.files?.[0];
                              if (!file) return;
                              try {
                                const url = await compressImageFile(file, 800, 0.60);
                                setDepositReceipt({ url, name: file.name || 'anticipo.jpg' });
                              } catch {
                                showToast('No se pudo procesar el comprobante.', 'error');
                              }
                              e.target.value = '';
                            }}
                          />
                        </label>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Primary Actions with RBAC, >15% Discount Gate, & Custom $10.000 Viability Threshold */}
              <div className="space-y-2.5 pt-1">
                {isOwnerReadOnlySJ ? (
                  <div className="rounded-2xl border border-[#BDE0E8] bg-[#EAF6F9] p-3 text-center text-xs font-bold text-[#0E5D6D]">
                    Solo consulta de precios SJ · Cambia a &ldquo;El Artesano&rdquo; para cotizar
                    carpintería
                  </div>
                ) : requiresOwnerDiscountApproval ? (
                  <div className="space-y-2 rounded-2xl border border-amber-300 bg-amber-50 p-3.5">
                    <div className="flex items-start gap-2 text-xs font-bold text-amber-900">
                      <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" />
                      <span>
                        Descuento de {discountPercent}% supera el límite de 15% de Mostrador.
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={handleRequestDiscountApproval}
                      className="w-full min-h-[44px] px-4 bg-amber-600 hover:bg-amber-700 text-white font-extrabold text-xs rounded-xl transition"
                    >
                      Solicitar Aprobación al Dueño
                    </button>
                  </div>
                ) : isBelowCustomMinimum ? (
                  <div className="space-y-3 rounded-2xl border border-rose-300 bg-rose-50 p-3.5">
                    <div className="flex items-start gap-2 text-xs font-extrabold text-rose-900 leading-snug">
                      <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
                      <span>{lowCustomAlertText}</span>
                    </div>

                    <div className="rounded-xl border border-rose-200 bg-white/80 p-2.5 text-[11px] text-slate-700 leading-relaxed">
                      {lowCustomWhatsAppScript}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={handleCopyLowCustomScript}
                        className={`min-h-[40px] px-3 py-2 rounded-xl text-xs font-extrabold inline-flex items-center justify-center gap-1.5 border transition ${
                          copiedLowCustomScript
                            ? 'bg-emerald-600 border-emerald-600 text-white'
                            : 'bg-white border-slate-200 text-slate-800 hover:bg-slate-100'
                        }`}
                      >
                        {copiedLowCustomScript ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                        <span>{copiedLowCustomScript ? 'Texto copiado ✓' : 'Copiar respuesta'}</span>
                      </button>

                      <a
                        href={lowCustomWaUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="min-h-[40px] px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 transition"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        <span>WhatsApp ({suggestedUnitsForCustomMin} uds)</span>
                      </a>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      {sjCartItems.length === 0 && (
                        <button
                          type="button"
                          onClick={() => setQty(suggestedUnitsForCustomMin)}
                          className="flex-1 min-h-[38px] px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-bold transition"
                        >
                          Ajustar a {suggestedUnitsForCustomMin} uds (≥ {formatExactCOP(CUSTOM_ORDER_MIN_THRESHOLD_COP)})
                        </button>
                      )}
                      {canUseVitrina && (
                        <button
                          type="button"
                          onClick={() => setActiveSubTab('vitrina')}
                          className="flex-1 min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-[11px] font-bold transition"
                        >
                          Ver opciones en Vitrina
                        </button>
                      )}
                    </div>

                    <button
                      type="button"
                      disabled
                      className="w-full min-h-[44px] px-4 bg-slate-200 text-slate-500 font-bold text-xs rounded-2xl flex items-center justify-center gap-2 cursor-not-allowed"
                    >
                      <Ban className="w-4 h-4 shrink-0" />
                      <span>Producción personalizada bloqueada (&lt; $10.000 COP)</span>
                    </button>
                  </div>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={openApprovalModalForDraft}
                      className="w-full min-h-[50px] px-4 bg-[#179BAE] hover:bg-[#138495] text-white font-bold text-sm rounded-2xl flex items-center justify-center gap-2 transition-colors"
                    >
                      <ArrowRightCircle className="w-4 h-4 shrink-0" />
                      <span>Cliente Aprobó / Pasar a Pedido</span>
                    </button>

                    <button
                      type="button"
                      disabled={isSavingQuote || isConfirmingApproval}
                      onClick={() => handleSaveQuote(false)}
                      className="w-full min-h-[46px] px-4 bg-slate-100 hover:bg-slate-200 disabled:opacity-60 text-slate-800 font-semibold text-sm rounded-2xl transition-colors"
                    >
                      {isSavingQuote ? 'Guardando cotización...' : 'Guardar cotización'}
                    </button>
                  </>
                )}
              </div>

              {/* Progressive Disclosure: Internal Cost Breakdown (Dueño 4444 & Admin 9999 ONLY) */}
              {(isOwner || isAdmin) && (
                <details className="group border-t border-slate-100 pt-3">
                  <summary className="text-xs font-semibold text-slate-500 hover:text-slate-800 cursor-pointer flex items-center justify-between list-none">
                    <span>Ver desglose interno</span>
                    <ChevronDown className="w-4 h-4 text-slate-400 group-open:rotate-180 transition-transform" />
                  </summary>
                  <div className="mt-3 space-y-2 text-xs font-mono tabular-nums text-slate-600 bg-slate-50 rounded-2xl p-3.5 border border-slate-200/80">
                    {negocioResponsable === 'sj_creative' ? (
                      <>
                        <div className="flex justify-between">
                          <span className="font-sans">
                            Material +15% merma (×{laserSummary.multiplicadorAplicado})
                          </span>
                          <span>
                            {formatCOP(laserSummary.costBreakdown.materialCostWithWaste)} →{' '}
                            {formatCOP(laserSummary.materialSellingPrice)}
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span className="font-sans">
                            Láser ({laserSummary.estimatedMinutesBreakdown.effectiveMachineMinutes}m ×{' '}
                            {formatMinuteRateCOP(laserSummary.effectiveMinuteRate)}/m)
                          </span>
                          <span>
                            {formatCOP(laserSummary.laserSellingPrice)}
                          </span>
                        </div>
                        {laserSummary.setupSellingPrice > 0 && (
                          <div className="flex justify-between">
                            <span className="font-sans">Alistamiento Carril 2</span>
                            <span>{formatCOP(laserSummary.setupSellingPrice)}</span>
                          </div>
                        )}
                        {laserSummary.volumeDiscountPct > 0 && (
                          <div className="flex justify-between text-[#0E5D6D]">
                            <span className="font-sans">{laserSummary.volumeScaleLabel}</span>
                            <span>-{laserSummary.volumeDiscountPct}%</span>
                          </div>
                        )}
                        {(laserSummary.costBreakdown.designCost > 0 ||
                          laserSummary.costBreakdown.manualFinishCost > 0) && (
                          <div className="flex justify-between">
                            <span className="font-sans">Diseño y acabado manual</span>
                            <span>
                              {formatCOP(
                                laserSummary.costBreakdown.designCost +
                                  laserSummary.costBreakdown.manualFinishCost
                              )}
                            </span>
                          </div>
                        )}
                        <div className="flex justify-between pt-1.5 border-t border-slate-200 font-bold text-slate-800">
                          <span className="font-sans">Costo base equilibrio</span>
                          <span>{formatCOP(laserSummary.costBreakdown.breakEvenBaseCost)}</span>
                        </div>
                        <div className="flex justify-between text-emerald-700 font-bold">
                          <span className="font-sans">
                            Margen ({laserSummary.costBreakdown.marginPercentApplied}%)
                          </span>
                          <span>+{formatCOP(laserSummary.costBreakdown.targetProfitCop)}</span>
                        </div>
                        <div className="flex justify-between pt-1.5 border-t border-slate-200">
                          <span className="font-sans">Unitario ({qty} un)</span>
                          <strong>{formatCOP(laserSummary.precioUnitarioFinal)}</strong>
                        </div>
                      </>
                    ) : (
                      <>
                        <div className="flex justify-between">
                          <span className="font-sans">Insumos directos</span>
                          <span>
                            {settings.currencySymbol}{' '}
                            {carpentrySummary.directMaterials.toLocaleString('es-CO')}
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span className="font-sans">Mano de obra ({estLaborHours}h)</span>
                          <span>
                            {settings.currencySymbol}{' '}
                            {carpentrySummary.laborTotal.toLocaleString('es-CO')}
                          </span>
                        </div>
                        <div className="flex justify-between pt-1.5 border-t border-slate-200">
                          <span className="font-sans">Margen aplicado</span>
                          <strong>{carpentryMarginPct}%</strong>
                        </div>
                      </>
                    )}
                  </div>
                </details>
              )}
            </div>

            {/* Quick Access: Saved Quotes / Registro de recibos (100% con botón Ver Orden o Convertir en Orden) */}
            <details
              open={totalVisibleQuotesCount > 0}
              className="group bg-white rounded-3xl border border-slate-200"
            >
              <summary className="px-5 py-4 text-xs font-bold text-slate-700 cursor-pointer flex items-center justify-between list-none">
                <span>Cotizaciones y recibos guardados ({visibleQuotesBase.length})</span>
                <ChevronDown className="w-4 h-4 text-slate-400 group-open:rotate-180 transition-transform" />
              </summary>
              <div className="px-4 pb-4 space-y-2.5 max-h-[28rem] overflow-y-auto border-t border-slate-100 pt-3">
                {visibleQuotesBase.length === 0 ? (
                  <p className="text-xs text-slate-400 text-center py-3">
                    Aún no hay cotizaciones guardadas.
                  </p>
                ) : (
                  visibleQuotesBase.map((q) => {
                    const linkedOrder = getLinkedOrder(q);
                    const hasOrder = Boolean(linkedOrder);
                    const discarded = isQuoteDiscarded(q);
                    const orderStatusMeta = linkedOrder
                      ? getSimpleStatusMeta(linkedOrder)
                      : null;

                    return (
                      <div
                        key={q.id}
                        className={`p-3.5 rounded-2xl border space-y-2 text-xs ${
                          hasOrder
                            ? 'border-emerald-200 bg-emerald-50/35'
                            : 'border-slate-200 bg-slate-50/70'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-slate-900 truncate">{q.title}</span>
                          <span className="font-mono font-bold text-slate-900 tabular-nums shrink-0">
                            {settings.currencySymbol} {q.total.toLocaleString('es-CO')}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500">
                          <span className="truncate">
                            {q.clientName} · {q.folio}
                          </span>
                          <span
                            className={`text-[10px] font-extrabold uppercase shrink-0 ${
                              hasOrder
                                ? 'text-emerald-700'
                                : discarded
                                  ? 'text-rose-600'
                                  : 'text-amber-700'
                            }`}
                          >
                            {linkedOrder
                              ? `${linkedOrder.orderNumber} · ${orderStatusMeta?.label || 'Activa'}`
                              : discarded
                                ? 'Descartada'
                                : q.status === 'aprobada'
                                  ? 'Sin orden activa'
                                  : 'Borrador'}
                          </span>
                        </div>

                        {/* Acción principal obligatoria en TODAS las cotizaciones */}
                        {linkedOrder ? (
                          <button
                            type="button"
                            onClick={() => onConvertedToOrder(linkedOrder.id)}
                            className="w-full min-h-[34px] px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-extrabold text-[11px] inline-flex items-center justify-center gap-1.5 transition"
                          >
                            <Eye className="w-3.5 h-3.5 shrink-0" />
                            <span>Ver Orden {linkedOrder.orderNumber}</span>
                          </button>
                        ) : isSavedQuoteBelowCustomMin(q) ? (
                          <div className="rounded-xl border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-[10px] font-bold text-amber-900">
                            {buildLowCustomQuoteAlertMessage(q.total)}
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => openApprovalModalForSavedQuote(q)}
                            className={`w-full min-h-[34px] px-3 py-1.5 text-white rounded-xl font-extrabold text-[11px] inline-flex items-center justify-center gap-1.5 transition ${
                              discarded
                                ? 'bg-slate-800 hover:bg-slate-900'
                                : 'bg-[#179BAE] hover:bg-[#138495]'
                            }`}
                          >
                            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                            <span>
                              {discarded ? 'Reactivar y Convertir en Orden' : 'Convertir en Orden'}
                            </span>
                          </button>
                        )}

                        <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                          <button
                            type="button"
                            onClick={() => onOpenWhatsApp(q)}
                            className="px-2.5 py-1.5 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 rounded-lg font-semibold text-[11px] inline-flex items-center gap-1"
                          >
                            <MessageSquare className="w-3 h-3" />
                            <span>WhatsApp</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => onOpenPrint(q)}
                            className="px-2.5 py-1.5 bg-white border border-slate-200 text-slate-700 hover:bg-slate-100 rounded-lg font-semibold text-[11px] inline-flex items-center gap-1"
                          >
                            <Printer className="w-3 h-3" />
                            <span>PDF</span>
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
                {visibleQuotesBase.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setActiveSubTab('saved')}
                    className="w-full py-2 rounded-xl bg-[#EAF6F9] hover:bg-[#DCF0F5] text-[#0E5D6D] text-xs font-bold"
                  >
                    Abrir panel completo de cotizaciones ({visibleQuotesBase.length})
                  </button>
                )}
              </div>
            </details>
          </div>

          {/* Mobile Sticky Total Summary Bar (<xl) */}
          <div className="xl:hidden sticky bottom-2 z-20 rounded-2xl bg-slate-900 text-white px-4 py-3 shadow-lg flex items-center justify-between gap-3">
            <div>
              <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-300">
                Total cotizado
              </div>
              <div className="text-lg font-black font-mono tabular-nums leading-tight">
                {settings.currencySymbol} {netTotal.toLocaleString('es-CO')}
              </div>
            </div>
            <button
              type="button"
              onClick={() =>
                document
                  .getElementById('quoter-summary-card')
                  ?.scrollIntoView({ behavior: 'smooth', block: 'start' })
              }
              className="min-h-[40px] px-3.5 rounded-xl bg-[#179BAE] hover:bg-[#138495] text-white text-xs font-extrabold whitespace-nowrap"
            >
              Ver resumen &amp; crear
            </button>
          </div>
        </div>
      )}

      {/* Modal Mostrador: Agendar Visita de Medidas (El Artesano) */}
      {showVisitLeadModal && (
        <div
          onClick={() => setShowVisitLeadModal(false)}
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-2 sm:p-4 bg-slate-950/60 backdrop-blur-xs"
        >
          <form
            onSubmit={handleSaveVisitLead}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl bg-white border border-slate-200 shadow-2xl max-h-[85dvh] flex flex-col overflow-hidden"
          >
            <div className="h-1.5 w-full wood-oak-inlay shrink-0" />
            <div className="shrink-0 flex items-center justify-between px-5 py-4 border-b border-slate-100">
              <div>
                <h3 className="text-sm font-extrabold text-slate-900">
                  Agendar Visita de Medidas · El Artesano
                </h3>
                <p className="text-[11px] text-slate-500">
                  Crea un lead directo en la bandeja del Dueño (Carpintería &amp; Melamina).
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowVisitLeadModal(false)}
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 pb-24 sm:pb-6 space-y-3 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Nombre del Cliente *</label>
                <input
                  type="text"
                  required
                  value={visitClientName}
                  onChange={(e) => setVisitClientName(e.target.value)}
                  placeholder="Ej. Familia Rodríguez"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">WhatsApp / Teléfono</label>
                  <input
                    type="text"
                    required
                    value={visitClientPhone}
                    onChange={(e) => setVisitClientPhone(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Fecha visita</label>
                  <input
                    type="date"
                    value={visitDate}
                    onChange={(e) => setVisitDate(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 font-mono"
                  />
                </div>
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Dirección de la obra</label>
                <input
                  type="text"
                  value={visitAddress}
                  onChange={(e) => setVisitAddress(e.target.value)}
                  placeholder="Ej. Barrio Centro Calle 12 #5-30"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Proyecto solicitado (cocina, clóset, mueble...)
                </label>
                <textarea
                  rows={3}
                  value={visitNotes}
                  onChange={(e) => setVisitNotes(e.target.value)}
                  placeholder="Ej. Cocina integral en L en melamina roble y blanco brillante."
                  className="w-full rounded-xl border border-slate-200 px-3 py-2"
                />
              </div>
            </div>

            <div className="shrink-0 border-t border-slate-100 bg-white px-5 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowVisitLeadModal(false)}
                className="px-4 py-2 font-semibold text-slate-500 text-xs"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-extrabold text-xs"
              >
                Enviar Lead a El Artesano
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal Compacto 100% Prellenado: Cliente Aprobó / Pasar a Pedido */}
      {approvalSource && (() => {
        const isSaved = approvalSource.mode === 'saved';
        const modalTotal = isSaved ? approvalSource.quote.total : approvalSource.total;
        const modalTitle = isSaved ? approvalSource.quote.title : approvalSource.summaryTitle;
        const modalClient = isSaved ? approvalSource.quote.clientName : approvalSource.clientName;
        const modalFolio = isSaved ? approvalSource.quote.folio : 'Nueva cotización';
        const modalMatSummary = isSaved
          ? approvalSource.quote.items?.[0]?.materialName ||
            (approvalSource.quote.negocioResponsable === 'sj_creative' ? 'SJ Creative' : 'El Artesano')
          : approvalSource.materialSummary;
        const modalEffectiveDeposit =
          approvalPayMode === 'total'
            ? modalTotal
            : approvalPayMode === 'sin_abono'
              ? 0
              : Math.max(0, Math.min(modalTotal, Math.round(approvalDepositAmount || 0)));
        const modalBalance = Math.max(0, modalTotal - modalEffectiveDeposit);
        const modalRequiresProof =
          modalEffectiveDeposit > 0 &&
          (approvalPayMethod === 'transferencia' ||
            approvalPayMethod === 'nequi_daviplata' ||
            approvalPayMethod === 'consignacion');

        return (
          <div
            onClick={() => !isConfirmingApproval && setApprovalSource(null)}
            className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-2 sm:p-4 bg-slate-950/60 backdrop-blur-xs"
          >
            <form
              onSubmit={handleConfirmApprovalModal}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-lg rounded-2xl bg-white border border-slate-200 shadow-2xl max-h-[85dvh] flex flex-col overflow-hidden"
            >
              <div className="shrink-0 flex items-center justify-between px-5 py-3.5 border-b border-slate-100 bg-[#F4FAFB]">
                <div className="min-w-0">
                  <div className="text-[11px] font-bold text-[#0E5D6D] font-mono">
                    {modalFolio} · 1 clic a Producción
                  </div>
                  <h3 className="text-sm font-extrabold text-slate-900 truncate">
                    Cliente Aprobó / Pasar a Pedido
                  </h3>
                </div>
                <button
                  type="button"
                  disabled={isConfirmingApproval}
                  onClick={() => setApprovalSource(null)}
                  className="p-1.5 rounded-lg text-slate-400 hover:bg-white hover:text-slate-700"
                  aria-label="Cerrar"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-5 space-y-4 text-xs">
                {/* Resumen 100% prellenado */}
                <div className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="font-extrabold text-slate-900 truncate">{modalTitle}</div>
                    <div className="text-[11px] text-slate-600 truncate">
                      {modalClient} · {modalMatSummary}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-[10px] font-bold uppercase text-slate-400">Total</div>
                    <div className="font-mono text-base font-black text-slate-900 tabular-nums">
                      {settings.currencySymbol} {modalTotal.toLocaleString('es-CO')}
                    </div>
                  </div>
                </div>

                {/* 1. Fecha y hora de entrega */}
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      Fecha de entrega *
                    </label>
                    <input
                      type="date"
                      required
                      value={approvalDeliveryDate}
                      onChange={(e) => setApprovalDeliveryDate(e.target.value)}
                      className="w-full min-h-[40px] rounded-xl border border-slate-200 bg-white px-3 py-2 font-mono text-xs"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      Hora programada *
                    </label>
                    <div className="relative">
                      <Clock className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="time"
                        required
                        value={approvalDeliveryTime}
                        onChange={(e) => setApprovalDeliveryTime(e.target.value)}
                        className="w-full min-h-[40px] rounded-xl border border-slate-200 bg-white pl-8 pr-3 py-2 font-mono text-xs"
                      />
                    </div>
                  </div>
                </div>

                {/* 2. Pago inicial */}
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <label className="block font-bold text-slate-700">Pago inicial recibido</label>
                    {isMostrador && modalTotal > 0 && (
                      <span className="text-[11px] font-bold text-[#0E5D6D]">
                        Mín. 50% obligatorio ({settings.currencySymbol}{' '}
                        {Math.ceil(modalTotal * 0.5).toLocaleString('es-CO')})
                      </span>
                    )}
                  </div>
                  <div className={`grid gap-1.5 ${isMostrador && modalTotal > 0 ? 'grid-cols-2' : 'grid-cols-3'}`}>
                    {[
                      { id: 'abono' as const, label: isMostrador ? 'Abono (≥ 50%)' : 'Abono recibido' },
                      { id: 'total' as const, label: 'Pago 100%' },
                      ...(!isMostrador || modalTotal <= 0
                        ? [{ id: 'sin_abono' as const, label: 'Sin abono ($0)' }]
                        : []),
                    ].map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          setApprovalPayMode(opt.id);
                          if (opt.id === 'total') setApprovalDepositAmount(modalTotal);
                          if (opt.id === 'sin_abono') setApprovalDepositAmount(0);
                          if (opt.id === 'abono') {
                            const minDep = splitDepositAndBalance(modalTotal, 50).deposit;
                            if (approvalDepositAmount < (isMostrador ? Math.ceil(modalTotal * 0.5) : 1)) {
                              setApprovalDepositAmount(minDep);
                            }
                          }
                        }}
                        className={`min-h-[38px] px-2 py-1.5 rounded-xl border font-bold text-[11px] transition ${
                          approvalPayMode === opt.id
                            ? opt.id === 'sin_abono'
                              ? 'border-amber-400 bg-amber-50 text-amber-900'
                              : 'border-[#179BAE] bg-[#EAF6F9] text-[#0E5D6D]'
                            : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>

                  {approvalPayMode === 'sin_abono' ? (
                    <div className="rounded-xl border border-amber-300 bg-amber-50 px-3 py-2.5 flex items-start gap-2 text-[11px] font-semibold text-amber-900">
                      <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                      <span>
                        Aprobado sin abono: el pedido entra a Cola Láser con saldo pendiente del 100%
                        ({settings.currencySymbol} {modalTotal.toLocaleString('es-CO')}) contra entrega.
                      </span>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                          Monto recibido ({settings.currencySymbol})
                        </label>
                        <input
                          type="number"
                          min={isMostrador && modalTotal > 0 ? Math.ceil(modalTotal * 0.5) : 0}
                          max={modalTotal}
                          step={500}
                          disabled={approvalPayMode === 'total'}
                          value={modalEffectiveDeposit}
                          onChange={(e) =>
                            setApprovalDepositAmount(
                              Math.max(0, Math.min(modalTotal, parseFloat(e.target.value) || 0))
                            )
                          }
                          className="w-full min-h-[40px] rounded-xl border border-slate-200 bg-white px-3 py-2 font-mono font-bold text-sm tabular-nums disabled:bg-slate-100"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                          Medio de pago real
                        </label>
                        <select
                          value={approvalPayMethod}
                          onChange={(e) => setApprovalPayMethod(e.target.value as PaymentMethod)}
                          className="w-full min-h-[40px] rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-800"
                        >
                          <option value="efectivo">Efectivo</option>
                          <option value="nequi_daviplata">Nequi / Daviplata</option>
                          <option value="transferencia">Transferencia</option>
                          <option value="consignacion">Consignación</option>
                          <option value="tarjeta">Tarjeta</option>
                        </select>
                      </div>
                    </div>
                  )}

                  {modalRequiresProof && (
                    <div className="rounded-xl bg-[#F4FAFB] border border-[#BDE0E8] p-3 space-y-2">
                      <div className="text-[11px] font-bold text-[#0E5D6D]">
                        Comprobante obligatorio (Nequi / Transferencia / Consignación)
                      </div>
                      <input
                        type="text"
                        value={approvalRefCode}
                        onChange={(e) => setApprovalRefCode(e.target.value)}
                        placeholder="Nº referencia (mín. 4 caracteres) o adjunta captura *"
                        className="w-full min-h-[38px] bg-white border border-slate-200 rounded-lg px-3 py-1.5 font-mono text-xs"
                      />
                      <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-[#229BB1]/40 text-[#0E5D6D] text-[11px] font-bold cursor-pointer hover:bg-[#EAF6F9]">
                        <Upload className="w-3.5 h-3.5" />
                        <span>{approvalReceipt ? `Comprobante: ${approvalReceipt.name}` : 'Adjuntar foto comprobante'}</span>
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={async (e) => {
                            const file = e.target.files?.[0];
                            if (!file) return;
                            try {
                              const url = await compressImageFile(file, 800, 0.60);
                              setApprovalReceipt({ url, name: file.name || 'comprobante.jpg' });
                            } catch {
                              showToast('No se pudo procesar la foto del comprobante.', 'error');
                            }
                            e.target.value = '';
                          }}
                        />
                      </label>
                    </div>
                  )}

                  <div className="flex items-center justify-between text-[11px] text-slate-500 px-1">
                    <span>Ingreso inmediato a Caja: <strong className="font-mono text-emerald-700">{settings.currencySymbol} {modalEffectiveDeposit.toLocaleString('es-CO')}</strong></span>
                    <span>Saldo entrega: <strong className="font-mono text-slate-800">{settings.currencySymbol} {modalBalance.toLocaleString('es-CO')}</strong></span>
                  </div>
                </div>

                {/* 3. Check obligatorio */}
                <label className="flex items-start gap-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3 cursor-pointer hover:bg-slate-100/70">
                  <input
                    type="checkbox"
                    checked={approvalSpecsChecked}
                    onChange={(e) => setApprovalSpecsChecked(e.target.checked)}
                    className="mt-0.5 w-4 h-4 rounded accent-[#179BAE]"
                  />
                  <span className="font-bold text-slate-800 leading-snug">
                    Cliente aprobó texto, ortografía y medidas
                  </span>
                </label>

                {/* 4. Notas rápidas para taller */}
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Notas rápidas para taller (opcional)
                  </label>
                  <textarea
                    rows={2}
                    value={approvalWorkshopNotes}
                    onChange={(e) => setApprovalWorkshopNotes(e.target.value)}
                    placeholder="Ej: cliente recoge a las 4pm, proteger acrílico con papel kraft..."
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                  />
                </div>
              </div>

              <div className="shrink-0 border-t border-slate-100 bg-white px-5 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] flex items-center justify-end gap-2">
                <button
                  type="button"
                  disabled={isConfirmingApproval}
                  onClick={() => setApprovalSource(null)}
                  className="min-h-[40px] px-4 rounded-xl border border-slate-200 font-semibold text-slate-600 text-xs hover:bg-slate-50"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={!approvalSpecsChecked || isConfirmingApproval}
                  className="min-h-[40px] px-4 rounded-xl bg-[#179BAE] hover:bg-[#138495] text-white font-extrabold text-xs inline-flex items-center gap-1.5 disabled:opacity-50"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>{isConfirmingApproval ? 'Creando orden...' : 'Confirmar y Enviar a Producción'}</span>
                </button>
              </div>
            </form>
          </div>
        );
      })()}
    </div>
  );
};
