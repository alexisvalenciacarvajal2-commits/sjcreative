import React, { useEffect, useMemo, useState } from 'react';
import {
  Search,
  Plus,
  DollarSign,
  Printer,
  Upload,
  X,
  CheckSquare,
  Square,
  Trash2,
  RefreshCw,
  LayoutGrid,
  List,
  Save,
  ChevronDown,
  Play,
  CheckCircle2,
  Hammer,
  Zap,
  Receipt,
  Banknote,
  Landmark,
  Clock,
  MessageCircle,
  Calendar,
  AlertTriangle,
  Copy,
} from 'lucide-react';
import { useWorkshop } from '../context/WorkshopContext';
import { canSeePrices } from '../lib/rbac/permissions';
import {
  NegocioId,
  PaymentMethod,
  ReferencePhoto,
  WorkOrder,
  WorkOrderPriority,
  WorkOrderStatus,
} from '../types';
import { compressImageFile } from '../lib/imageCompressor';
import {
  BASE_DATOS_MATERIALES,
  CUSTOM_ORDER_MIN_THRESHOLD_COP,
  LISTA_MATERIALES_SJ,
  SjMaterialKey,
  buildLowCustomQuoteAlertMessage,
  buildLowCustomQuoteWhatsAppScript,
  calcularCotizacionCostosReales,
  getEffectiveSjFixedCosts,
  splitDepositAndBalance,
} from '../lib/pricing/sjCalculator';
import { getColombiaDateIso, getColombiaDateOffsetIso } from '../lib/dateColombia';
import {
  SIMPLE_STATUS_META,
  SimpleOrderState,
  getSimpleOrderState,
  getSimpleStatusMeta,
} from '../lib/statusTheme';
import { buildSafeLaserSvgFilename } from '../lib/svgFilename';

interface DailyOrdersViewProps {
  onOpenJobTicket: (order: WorkOrder) => void;
  focusOrderId?: string | null;
  onFocusOrderConsumed?: () => void;
}

const EXACT_STAGE_OPTIONS: Array<{ value: WorkOrderStatus; label: string }> = [
  { value: 'pendiente_validacion_abono', label: 'Portal · Pendiente validación / Abono' },
  { value: 'pendiente_delegacion', label: 'Pendiente · Por delegar' },
  { value: 'en_cola', label: 'Pendiente · En cola' },
  { value: 'anticipo_recibido', label: 'Pendiente · Anticipo recibido' },
  { value: 'esperando_material', label: 'Pendiente · Esperando material' },
  { value: 'preparacion_dxf', label: 'En proceso · Preparación DXF' },
  { value: 'despiece_manual', label: 'En proceso · Despiece' },
  { value: 'mecanizado', label: 'En proceso · Corte láser' },
  { value: 'carpinteria_ensamble', label: 'En proceso · Carpintería' },
  { value: 'acabados', label: 'En proceso · Acabados' },
  { value: 'listo_entrega', label: 'Terminado · Listo para entrega' },
  { value: 'entregado', label: 'Terminado · Entregado' },
  { value: 'cancelado', label: 'Cancelado (anulado / devuelve vitrina)' },
];

const CARD_CHECKLIST_ITEMS: Array<[keyof WorkOrder['technicalChecklist'], string]> = [
  ['dxfChecked', 'Plano / DXF'],
  ['materialReserved', 'Material listo'],
  ['machineSetup', 'Máquina'],
  ['cutDone', 'Corte / Ensamble'],
  ['finishCleaned', 'Acabado'],
  ['packagingDone', 'Empaque'],
];

const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  efectivo: 'Efectivo',
  consignacion: 'Consignación',
  transferencia: 'Transferencia',
  nequi_daviplata: 'Nequi / Daviplata',
  tarjeta: 'Tarjeta',
};

export const DailyOrdersView: React.FC<DailyOrdersViewProps> = ({
  onOpenJobTicket,
  focusOrderId,
  onFocusOrderConsumed,
}) => {
  const {
    currentUser,
    workstationProfile,
    activeRole,
    staffMembers,
    clients,
    workOrders,
    settings,
    hasPermission,
    createDirectOrder,
    updateOrderInline,
    assignOrderResponsible,
    delegateArtesanoOrder,
    recordPayment,
    attachPaymentReceipt,
    toggleChecklistItem,
    deleteWorkOrder,
    createApprovalRequest,
    approvePortalOrderForCutting,
    syncDriveOrders,
    showToast,
  } = useWorkshop();

  const isAuxiliar = workstationProfile === 'auxiliar_carpinteria';
  const isMostrador = workstationProfile === 'mostrador';
  const isDueno = workstationProfile === 'dueno';
  const isLaserOp = workstationProfile === 'operador_laser';
  const isSingleBusinessRole = isAuxiliar || isMostrador || isLaserOp;
  const showOrderPrices = canSeePrices(workstationProfile);

  const canCreate = !isAuxiliar && !isLaserOp && hasPermission('pedidos.crear');
  const canEditInline = hasPermission('pedidos.editar_inline');
  const canDelegate =
    !isAuxiliar && !isMostrador && !isLaserOp && hasPermission('ot.delegar_artesano');

  const activeStaff = useMemo(
    () => staffMembers.filter((s) => s.active),
    [staffMembers]
  );

  const staffGroups = useMemo(() => {
    const sj = activeStaff.filter((s) => s.businessScope === 'sj_creative');
    const artesano = activeStaff.filter((s) => s.businessScope === 'el_artesano');
    const ambos = activeStaff.filter((s) => s.businessScope === 'ambos');
    return { sj, artesano, ambos };
  }, [activeStaff]);

  const carpentryWorkers = useMemo(
    () =>
      activeStaff.filter(
        (s) =>
          s.role === 'maestro_corte' ||
          s.role === 'carpintero_jefe' ||
          s.role === 'auxiliar_taller'
      ),
    [activeStaff]
  );

  // Clean filters (default to active orders + delivery date filter)
  const [viewMode, setViewMode] = useState<'cards' | 'table'>('cards');
  const [searchQuery, setSearchQuery] = useState('');
  const [businessFilter, setBusinessFilter] = useState<'all' | NegocioId>('all');
  const [statusFilter, setStatusFilter] = useState<'active' | 'all' | SimpleOrderState>('active');
  const [deliveryDateFilter, setDeliveryDateFilter] = useState<
    'all' | 'today' | 'tomorrow' | 'week' | 'overdue' | 'custom'
  >('all');
  const [customDateFrom, setCustomDateFrom] = useState('');
  const [customDateTo, setCustomDateTo] = useState('');
  const [previewPhotoUrl, setPreviewPhotoUrl] = useState<string | null>(null);

  // Selected Order Detail Modal
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);
  const selectedOrder = useMemo(
    () => (selectedOrderId ? workOrders.find((o) => o.id === selectedOrderId) || null : null),
    [selectedOrderId, workOrders]
  );

  // Direct focus from Quoter ("Ver Orden PED-XXX")
  useEffect(() => {
    if (!focusOrderId) return;
    const target = workOrders.find((o) => o.id === focusOrderId);
    if (!target) return;
    setStatusFilter('all');
    setBusinessFilter('all');
    setDeliveryDateFilter('all');
    setSearchQuery('');
    setSelectedOrderId(target.id);
    onFocusOrderConsumed?.();
  }, [focusOrderId, workOrders, onFocusOrderConsumed]);

  // Editable draft inside modal
  const [draftTitle, setDraftTitle] = useState('');
  const [draftMaterialSpecs, setDraftMaterialSpecs] = useState('');
  const [draftDescription, setDraftDescription] = useState('');
  const [draftOperatorNotes, setDraftOperatorNotes] = useState('');
  const [draftQty, setDraftQty] = useState(1);
  const [savingDetails, setSavingDetails] = useState(false);
  const [uploadingDetailPhoto, setUploadingDetailPhoto] = useState(false);

  // Inline Payment inside modal
  const [showInlinePaymentForm, setShowInlinePaymentForm] = useState(false);
  const [inlinePayMode, setInlinePayMode] = useState<'consignacion' | 'efectivo'>('consignacion');
  const [inlinePayMethod, setInlinePayMethod] = useState<PaymentMethod>('consignacion');
  const [inlinePayAmount, setInlinePayAmount] = useState<number>(0);
  const [inlinePayRef, setInlinePayRef] = useState('');
  const [inlinePayNote, setInlinePayNote] = useState('');
  const [inlinePayReceipt, setInlinePayReceipt] = useState<{ url: string; name: string } | null>(null);
  const [uploadingReceipt, setUploadingReceipt] = useState(false);
  const [savingPayment, setSavingPayment] = useState(false);
  const [editingTotalAmount, setEditingTotalAmount] = useState(false);
  const [draftTotalAmount, setDraftTotalAmount] = useState<number>(0);
  const [openPaymentOnSelect, setOpenPaymentOnSelect] = useState(false);
  const [isCreatingOrder, setIsCreatingOrder] = useState(false);
  const [isApprovingPortal, setIsApprovingPortal] = useState(false);
  const [isCancellingOrder, setIsCancellingOrder] = useState(false);
  const [confirmUnpaidDeliveryOrderId, setConfirmUnpaidDeliveryOrderId] = useState<string | null>(null);

  useEffect(() => {
    setConfirmUnpaidDeliveryOrderId(null);
    if (!selectedOrder) return;
    setDraftTitle(selectedOrder.title || '');
    setDraftMaterialSpecs(selectedOrder.materialSpecs || '');
    setDraftDescription(selectedOrder.description || '');
    setDraftOperatorNotes(selectedOrder.operatorNotes || '');
    setDraftQty(selectedOrder.quantity || 1);
    setDraftTotalAmount(selectedOrder.totalAmount || 0);
    setEditingTotalAmount(false);
    setShowInlinePaymentForm(openPaymentOnSelect);
    if (openPaymentOnSelect) setOpenPaymentOnSelect(false);
    setInlinePayAmount(selectedOrder.balanceDue > 0 ? selectedOrder.balanceDue : 0);
    setInlinePayRef('');
    setInlinePayNote('');
    setInlinePayReceipt(null);
  }, [
    selectedOrder?.id,
    selectedOrder?.title,
    selectedOrder?.materialSpecs,
    selectedOrder?.description,
    selectedOrder?.operatorNotes,
    selectedOrder?.quantity,
    selectedOrder?.totalAmount,
  ]);

  const isDetailDirty = useMemo(() => {
    if (!selectedOrder) return false;
    return (
      draftTitle !== (selectedOrder.title || '') ||
      draftMaterialSpecs !== (selectedOrder.materialSpecs || '') ||
      draftDescription !== (selectedOrder.description || '') ||
      draftOperatorNotes !== (selectedOrder.operatorNotes || '') ||
      draftQty !== (selectedOrder.quantity || 1)
    );
  }, [selectedOrder, draftTitle, draftMaterialSpecs, draftDescription, draftOperatorNotes, draftQty]);

  // New Order Modal (Mostrador)
  const [showNewModal, setShowNewModal] = useState(false);
  const [newNegocio, setNewNegocio] = useState<NegocioId>('sj_creative');
  const [newOrderKind, setNewOrderKind] = useState<'personalizado' | 'estandar'>('personalizado');
  const [copiedLowOrderScript, setCopiedLowOrderScript] = useState(false);
  const [selectedClientId, setSelectedClientId] = useState<string>('');
  const [newClientName, setNewClientName] = useState('');
  const [newClientPhone, setNewClientPhone] = useState('+57 ');
  const [newTitle, setNewTitle] = useState('');
  const [newMaterialSpecs, setNewMaterialSpecs] = useState('');
  const [newDescription, setNewDescription] = useState('');
  const [newQty, setNewQty] = useState(1);
  const [newTotal, setNewTotal] = useState(80000);
  const [newDeposit, setNewDeposit] = useState(40000);
  const [newDepositMethod, setNewDepositMethod] = useState<PaymentMethod>('efectivo');
  const [newDepositRef, setNewDepositRef] = useState('');
  const [newDepositReceipt, setNewDepositReceipt] = useState<{ url: string; name: string } | null>(
    null
  );
  const [newPromiseDate, setNewPromiseDate] = useState(() => getColombiaDateOffsetIso(2));
  const [newPromiseTime, setNewPromiseTime] = useState('17:00');
  const [newPriority, setNewPriority] = useState<WorkOrderPriority>('normal');
  const [newPhotos, setNewPhotos] = useState<ReferencePhoto[]>([]);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);

  // Hidden quick calculator inside New Order Modal (uses unified real-cost break-even engine)
  const [quickMatKey, setQuickMatKey] = useState<SjMaterialKey>('mdf_3mm');
  const [quickLargoCm, setQuickLargoCm] = useState(30);
  const [quickAnchoCm, setQuickAnchoCm] = useState(16);
  const [quickMinLaser, setQuickMinLaser] = useState(3);

  const quickCalcResult = useMemo(
    () =>
      calcularCotizacionCostosReales({
        materialKey: quickMatKey,
        anchoCm: quickLargoCm,
        altoCm: quickAnchoCm,
        cantidad: newQty,
        includeAdhesiveLaminate: false,
        includeCut: true,
        includeMark: false,
        includeEngrave: false,
        includeManualFinish: false,
        passes: 1,
        manualMinutesOverride: quickMinLaser > 0 ? quickMinLaser : undefined,
        designTier: 'ready_file',
        tarifa: 'detal',
        lane: newOrderKind === 'estandar' ? 'estandar_catalogo' : 'personalizado_detal',
        fixedCosts: getEffectiveSjFixedCosts(settings.sjFixedCosts),
      }),
    [quickMatKey, quickLargoCm, quickAnchoCm, quickMinLaser, newQty, newOrderKind, settings.sjFixedCosts]
  );

  const safeNewOrderTotal = Number(newTotal) || 0;
  const newOrderCustomBelowMin =
    newNegocio === 'sj_creative' &&
    newOrderKind === 'personalizado' &&
    safeNewOrderTotal > 0 &&
    safeNewOrderTotal < CUSTOM_ORDER_MIN_THRESHOLD_COP;

  const newOrderSuggestedUnits = useMemo(() => {
    if (!newOrderCustomBelowMin) return Math.max(1, newQty);
    const unitVal = Math.max(500, safeNewOrderTotal / Math.max(1, newQty));
    return Math.max(Math.max(1, newQty) + 1, Math.ceil(CUSTOM_ORDER_MIN_THRESHOLD_COP / unitVal));
  }, [newOrderCustomBelowMin, safeNewOrderTotal, newQty]);

  // Strict RBAC Scoping
  const roleScopedOrders = useMemo(() => {
    return workOrders.filter((order) => {
      if (isLaserOp) return order.negocioResponsable === 'sj_creative';
      if (isAuxiliar) return order.negocioResponsable === 'el_artesano';
      if (isMostrador) return order.negocioResponsable === 'sj_creative';
      if (activeRole.isMaster || currentUser.role === 'gerencia') return true;
      if (currentUser.role === 'asesor_ventas') {
        return order.negocioResponsable === 'sj_creative' || order.origen === 'mostrador';
      }
      if (currentUser.role === 'operador_laser') {
        return order.negocioResponsable === 'sj_creative';
      }
      return (
        order.negocioResponsable === 'el_artesano' &&
        order.assignedWorkerId === currentUser.id
      );
    });
  }, [workOrders, isLaserOp, isAuxiliar, isMostrador, activeRole.isMaster, currentUser.role, currentUser.id]);

  const gerenciaInbox = useMemo(() => {
    if (!canDelegate) return [];
    return workOrders.filter(
      (o) =>
        o.negocioResponsable === 'el_artesano' &&
        (o.status === 'pendiente_delegacion' || !o.assignedWorkerId)
    );
  }, [workOrders, canDelegate]);

  const todayIso = useMemo(() => getColombiaDateIso(), []);
  const tomorrowIso = useMemo(() => getColombiaDateOffsetIso(1), []);
  const weekEndIso = useMemo(() => getColombiaDateOffsetIso(7), []);

  const preStatusOrders = useMemo(() => {
    return roleScopedOrders.filter((o) => {
      if (isAuxiliar && o.negocioResponsable !== 'el_artesano') return false;
      if ((isMostrador || isLaserOp) && o.negocioResponsable !== 'sj_creative') return false;
      if (!isSingleBusinessRole && businessFilter !== 'all' && o.negocioResponsable !== businessFilter) {
        return false;
      }

      if (deliveryDateFilter !== 'all') {
        const pd = (o.promiseDate || '').slice(0, 10);
        if (!pd) return false;
        if (deliveryDateFilter === 'today' && pd !== todayIso) return false;
        if (deliveryDateFilter === 'tomorrow' && pd !== tomorrowIso) return false;
        if (deliveryDateFilter === 'week' && (pd < todayIso || pd > weekEndIso)) return false;
        if (
          deliveryDateFilter === 'overdue' &&
          !(pd < todayIso && getSimpleOrderState(o) !== 'terminado')
        ) {
          return false;
        }
        if (deliveryDateFilter === 'custom') {
          if (customDateFrom && pd < customDateFrom) return false;
          if (customDateTo && pd > customDateTo) return false;
        }
      }

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (
          o.orderNumber.toLowerCase().includes(q) ||
          o.clientName.toLowerCase().includes(q) ||
          o.title.toLowerCase().includes(q) ||
          (o.assignedWorkerName && o.assignedWorkerName.toLowerCase().includes(q))
        );
      }
      return true;
    });
  }, [
    roleScopedOrders,
    isAuxiliar,
    isMostrador,
    isLaserOp,
    isSingleBusinessRole,
    businessFilter,
    deliveryDateFilter,
    todayIso,
    tomorrowIso,
    weekEndIso,
    customDateFrom,
    customDateTo,
    searchQuery,
  ]);

  const statusCounts = useMemo(() => {
    const counts = {
      active: 0,
      all: preStatusOrders.length,
      pendiente: 0,
      en_proceso: 0,
      terminado: 0,
    };
    for (const o of preStatusOrders) {
      const st = getSimpleOrderState(o);
      counts[st] += 1;
      if (st === 'pendiente' || st === 'en_proceso') {
        counts.active += 1;
      }
    }
    return counts;
  }, [preStatusOrders]);

  const filteredOrders = useMemo(() => {
    if (statusFilter === 'all') return preStatusOrders;
    if (statusFilter === 'active') {
      return preStatusOrders.filter((o) => getSimpleOrderState(o) !== 'terminado');
    }
    return preStatusOrders.filter((o) => getSimpleOrderState(o) === statusFilter);
  }, [preStatusOrders, statusFilter]);

  const canApprovePortalOrders =
    workstationProfile === 'mostrador' ||
    workstationProfile === 'dueno' ||
    workstationProfile === 'admin_tecnico';

  const portalPendingOrders = useMemo(
    () =>
      preStatusOrders.filter(
        (o) => o.status === 'pendiente_validacion_abono'
      ),
    [preStatusOrders]
  );

  const [portalApproveDeposit, setPortalApproveDeposit] = useState<string>('');
  const [portalApproveMethod, setPortalApproveMethod] = useState<PaymentMethod>('nequi_daviplata');
  const [portalApproveRef, setPortalApproveRef] = useState<string>('');

  const canModifyOrder = (order: WorkOrder) => {
    if (isDueno && order.negocioResponsable === 'sj_creative' && order.status !== 'pendiente_validacion_abono') return false;
    if (isAuxiliar) return order.negocioResponsable === 'el_artesano';
    if (isLaserOp) return order.negocioResponsable === 'sj_creative' && order.status !== 'entregado';
    if (order.status === 'entregado' && !activeRole.isMaster && currentUser.role !== 'gerencia') {
      return false;
    }
    return (
      activeRole.isMaster ||
      canEditInline ||
      canDelegate ||
      order.assignedWorkerId === currentUser.id
    );
  };

  const canEditSensitiveOrder = (order: WorkOrder) => {
    if (workstationProfile === 'admin_tecnico') return true;
    if (isDueno && order.negocioResponsable === 'el_artesano') return true;
    return false;
  };

  const canModifySelectedOrder = selectedOrder ? canModifyOrder(selectedOrder) : false;
  const canEditSensitiveSelectedOrder = selectedOrder
    ? canEditSensitiveOrder(selectedOrder)
    : false;
  const canAssignResponsible = Boolean(
    selectedOrder &&
      !isLaserOp &&
      !isAuxiliar &&
      canModifySelectedOrder &&
      (selectedOrder.status !== 'entregado' || canEditSensitiveSelectedOrder) &&
      (activeRole.isMaster || canDelegate || canEditInline)
  );

  const isOrderUnpriced = (order: WorkOrder): boolean =>
    order.totalAmount <= 0 && order.origen !== 'interno_artesano';

  const hasUnverifiedTransferPayment = (order: WorkOrder): boolean => {
    const payments = order.paymentRecords || [];
    return payments.some((p) => {
      const isTransfer =
        p.method === 'transferencia' ||
        p.method === 'nequi_daviplata' ||
        p.method === 'consignacion';
      if (!isTransfer) return false;
      const hasRef = Boolean(p.referenceCode && p.referenceCode.trim().length >= 4);
      const hasReceipt = Boolean(p.receiptUrl && p.receiptUrl.trim().length > 0);
      return !hasRef && !hasReceipt;
    });
  };

  const isAuxiliarCarpinteria = workstationProfile === 'auxiliar_carpinteria';

  const buildOrderWhatsAppUrl = (order: WorkOrder, statusLabel: string) => {
    const cleanPhone = (order.clientPhone || '').replace(/\D/g, '');
    const balanceText = isOrderUnpriced(order)
      ? 'Pedido en etapa de cotización (precio por definir).'
      : order.balanceDue > 0
        ? `Saldo pendiente actualizado: ${settings.currencySymbol}${order.balanceDue.toLocaleString('es-CO')}.`
        : 'Pedido pagado en su totalidad.';
    const msg = `Hola ${order.clientName}, te escribimos de ${
      order.negocioResponsable === 'el_artesano' ? 'Taller El Artesano' : 'SJ Creative'
    } sobre tu pedido "${order.title}" (${order.orderNumber}). Estado actual: ${statusLabel}. ${balanceText}`;
    return `https://wa.me/${cleanPhone}?text=${encodeURIComponent(msg)}`;
  };

  const handleQuickStateChange = async (order: WorkOrder, target: SimpleOrderState) => {
    let nextStatus: WorkOrderStatus = 'en_cola';
    if (target === 'en_proceso') {
      nextStatus =
        order.negocioResponsable === 'el_artesano' ? 'carpinteria_ensamble' : 'mecanizado';
    } else if (target === 'terminado') {
      if (isAuxiliarCarpinteria) {
        await updateOrderInline(
          order.id,
          { status: 'acabados' },
          'Avance completado por Auxiliar — Listo para revisión del Dueño'
        );
        showToast(`Avance registrado en ${order.orderNumber} (listo para revisión del Dueño).`, 'success');
        return;
      }
      if (isOrderUnpriced(order)) {
        showToast(
          'Bloqueado: Esta orden figura "Por cotizar" ($0). Asigna un precio de venta > $0 antes de marcarla como terminada o entregada.',
          'error'
        );
        return;
      }
      if (hasUnverifiedTransferPayment(order)) {
        showToast(
          'Bloqueado: Esta orden tiene un abono por transferencia sin comprobante ni número de referencia (mín. 4 caracteres). Adjúntalo antes de marcar Terminado / Entregado.',
          'error'
        );
        return;
      }
      nextStatus = 'listo_entrega';
    }
    await updateOrderInline(order.id, { status: nextStatus });
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []).slice(0, 3 - newPhotos.length);
    if (files.length === 0) return;
    setUploadingPhoto(true);
    try {
      const uploaded: ReferencePhoto[] = [];
      for (const file of files) {
        const url = await compressImageFile(file, 800, 0.60);
        uploaded.push({
          id: `ph-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          name: file.name,
          url,
          uploadedAt: new Date().toISOString(),
        });
      }
      setNewPhotos((prev) => [...prev, ...uploaded].slice(0, 3));
    } catch {
      showToast('No se pudo procesar la foto.', 'error');
    } finally {
      setUploadingPhoto(false);
      e.target.value = '';
    }
  };

  const handleDetailPhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!selectedOrder) return;
    const currentPhotos = selectedOrder.referencePhotos || [];
    const remainingSlots = Math.max(0, 3 - currentPhotos.length);
    const files = Array.from(e.target.files || []).slice(0, remainingSlots);
    if (files.length === 0) {
      e.target.value = '';
      return;
    }

    setUploadingDetailPhoto(true);
    try {
      const uploaded: ReferencePhoto[] = [];
      for (const file of files) {
        const url = await compressImageFile(file, 800, 0.60);
        uploaded.push({
          id: `ph-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          name: file.name,
          url,
          uploadedAt: new Date().toISOString(),
        });
      }
      await updateOrderInline(selectedOrder.id, {
        referencePhotos: [...currentPhotos, ...uploaded].slice(0, 3),
      });
      showToast('Foto agregada.', 'success');
    } catch {
      showToast('No se pudo guardar la foto.', 'error');
    } finally {
      setUploadingDetailPhoto(false);
      e.target.value = '';
    }
  };

  const handleRemoveDetailPhoto = async (photoId: string) => {
    if (!selectedOrder) return;
    const nextPhotos = (selectedOrder.referencePhotos || []).filter((p) => p.id !== photoId);
    await updateOrderInline(selectedOrder.id, { referencePhotos: nextPhotos });
  };

  const handleSaveOrderDetails = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedOrder || !isDetailDirty) return;
    setSavingDetails(true);
    try {
      const patch: Parameters<typeof updateOrderInline>[1] = {
        materialSpecs: draftMaterialSpecs.trim() || selectedOrder.materialSpecs,
        description: draftDescription.trim(),
        operatorNotes: draftOperatorNotes.trim(),
      };
      if (canEditSensitiveSelectedOrder) {
        patch.title = draftTitle.trim() || selectedOrder.title;
        patch.quantity = Math.max(1, draftQty);
      }
      await updateOrderInline(selectedOrder.id, patch);
    } finally {
      setSavingDetails(false);
    }
  };

  const handleCreateOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isCreatingOrder) return;
    if (!newTitle.trim()) return;

    const safeQty = Math.max(1, Math.round(Number(newQty) || 1));
    const safeTotal = Number(newTotal);
    const safeDeposit = Number(newDeposit);

    if (
      !Number.isFinite(safeTotal) ||
      !Number.isFinite(safeDeposit) ||
      safeTotal < 0 ||
      safeDeposit < 0 ||
      safeDeposit > safeTotal
    ) {
      showToast('Verifica los montos: deben ser números válidos y el anticipo entre $0 y el total.', 'error');
      return;
    }

    if (isMostrador && safeTotal > 0 && safeDeposit < Math.ceil(safeTotal * 0.5)) {
      const minRequired = Math.ceil(safeTotal * 0.5);
      showToast(
        `En Mostrador se requiere un anticipo mínimo del 50% ($${minRequired.toLocaleString('es-CO')} COP) para enviar a producción.`,
        'warning'
      );
      return;
    }

    if (
      newNegocio === 'sj_creative' &&
      newOrderKind === 'personalizado' &&
      safeTotal > 0 &&
      safeTotal < CUSTOM_ORDER_MIN_THRESHOLD_COP
    ) {
      showToast(buildLowCustomQuoteAlertMessage(safeTotal), 'warning');
      return;
    }

    const depositIsDigital =
      safeDeposit > 0 &&
      (newDepositMethod === 'transferencia' ||
        newDepositMethod === 'nequi_daviplata' ||
        newDepositMethod === 'consignacion');
    if (depositIsDigital && newDepositRef.trim().length < 4 && !newDepositReceipt?.url) {
      showToast(
        'Obligatorio: ingresa Nº de referencia (mín. 4 caracteres) o adjunta foto del comprobante del anticipo por transferencia.',
        'error'
      );
      return;
    }

    setIsCreatingOrder(true);
    try {
      const created = await createDirectOrder({
        negocioResponsable: newNegocio,
        clientId: selectedClientId || undefined,
        clientName: newClientName || 'Cliente Mostrador',
        clientPhone: newClientPhone || '+57',
        title: newTitle,
        materialSpecs: newMaterialSpecs,
        description: newDescription || newTitle,
        quantity: safeQty,
        totalAmount: safeTotal,
        depositPaid: safeDeposit,
        paymentMethod: newDepositMethod,
        referenceCode: newDepositRef.trim() || undefined,
        receiptImageUrl: newDepositReceipt?.url,
        receiptImageName: newDepositReceipt?.name,
        promiseDate: newPromiseDate,
        promiseTime: newPromiseTime,
        priority: newPriority,
        referencePhotos: newPhotos,
      });
      if (!created) return;

      setShowNewModal(false);
      setNewTitle('');
      setNewDescription('');
      setNewMaterialSpecs('');
      setNewPhotos([]);
      setNewDepositMethod('efectivo');
      setNewDepositRef('');
      setNewDepositReceipt(null);
    } finally {
      setIsCreatingOrder(false);
    }
  };

  const handleInlineReceiptUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingReceipt(true);
    try {
      const url = await compressImageFile(file, 800, 0.60);
      setInlinePayReceipt({ url, name: file.name });
    } catch {
      showToast('No se pudo procesar el comprobante.', 'error');
    } finally {
      setUploadingReceipt(false);
      e.target.value = '';
    }
  };

  const handleAttachExistingReceipt = async (
    paymentId: string,
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file || !selectedOrder) return;
    setUploadingReceipt(true);
    try {
      const url = await compressImageFile(file, 800, 0.60);
      await attachPaymentReceipt(selectedOrder.id, paymentId, url, file.name);
    } catch {
      showToast('No se pudo adjuntar el comprobante.', 'error');
    } finally {
      setUploadingReceipt(false);
      e.target.value = '';
    }
  };

  const handleInlinePaymentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedOrder || inlinePayAmount <= 0) return;
    if (isOrderUnpriced(selectedOrder)) {
      showToast(
        'No se pueden registrar pagos en una orden "Por cotizar" ($0). Asigna primero el precio de venta.',
        'error'
      );
      return;
    }
    const chosenMethod: PaymentMethod =
      inlinePayMode === 'efectivo' ? 'efectivo' : inlinePayMethod;
    const isTransferMethod =
      chosenMethod === 'transferencia' ||
      chosenMethod === 'nequi_daviplata' ||
      chosenMethod === 'consignacion';
    if (isTransferMethod && inlinePayRef.trim().length < 4 && !inlinePayReceipt?.url) {
      showToast(
        'Obligatorio: ingresa el número de referencia (mín. 4 caracteres) o adjunta la captura del comprobante de transferencia.',
        'error'
      );
      return;
    }
    setSavingPayment(true);
    try {
      await recordPayment(selectedOrder.id, inlinePayAmount, chosenMethod, {
        referenceCode: inlinePayRef.trim(),
        note: inlinePayNote,
        receiptUrl: inlinePayReceipt?.url,
        receiptName: inlinePayReceipt?.name,
      });
      setShowInlinePaymentForm(false);
      setInlinePayRef('');
      setInlinePayNote('');
      setInlinePayReceipt(null);
    } finally {
      setSavingPayment(false);
    }
  };

  const handleSaveTotalAmount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedOrder) return;
    await updateOrderInline(selectedOrder.id, { totalAmount: Math.max(0, draftTotalAmount) });
    setEditingTotalAmount(false);
  };

  const handleDeleteOrder = async (orderId: string) => {
    await deleteWorkOrder(orderId);
    if (selectedOrderId === orderId) setSelectedOrderId(null);
  };

  const renderStaffOptions = () => (
    <>
      <option value="">Sin asignar</option>
      {staffGroups.sj.length > 0 && (
        <optgroup label="SJ Creative">
          {staffGroups.sj.map((w) => (
            <option key={w.id} value={w.id}>
              {w.name}
            </option>
          ))}
        </optgroup>
      )}
      {staffGroups.artesano.length > 0 && (
        <optgroup label="El Artesano">
          {staffGroups.artesano.map((w) => (
            <option key={w.id} value={w.id}>
              {w.name}
            </option>
          ))}
        </optgroup>
      )}
      {staffGroups.ambos.length > 0 && (
        <optgroup label="Dirección">
          {staffGroups.ambos.map((w) => (
            <option key={w.id} value={w.id}>
              {w.name}
            </option>
          ))}
        </optgroup>
      )}
    </>
  );

  return (
    <div className="space-y-7">
      {/* Minimal Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
          Órdenes del día
        </h1>

        {canCreate && (
          <div className="flex items-center gap-2.5 self-start sm:self-auto">
            <button
              type="button"
              onClick={() => syncDriveOrders(true)}
              className="min-h-[42px] px-3.5 bg-white hover:bg-slate-50 text-slate-600 border border-slate-200 font-semibold text-xs rounded-xl inline-flex items-center gap-1.5 transition-colors"
              title="Sincronizar pedidos desde Drive"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Sincronizar</span>
            </button>
            <button
              type="button"
              onClick={() => setShowNewModal(true)}
              className="min-h-[42px] px-5 bg-[#179BAE] hover:bg-[#138495] text-white font-bold text-xs sm:text-sm rounded-xl inline-flex items-center gap-2 transition-colors"
            >
              <Plus className="w-4 h-4" />
              <span>Nuevo pedido</span>
            </button>
          </div>
        )}
      </div>

      {/* Portal Público Inbox: 1-Click Validar Abono y Aprobar para Corte */}
      {canApprovePortalOrders && portalPendingOrders.length > 0 && (
        <div className="rounded-2xl border border-amber-300 bg-amber-50/90 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-extrabold text-amber-950">
                Pedidos desde Portal Público (/portal) pendientes de validación ({portalPendingOrders.length})
              </h2>
              <p className="text-xs text-amber-800">
                Verifica el abono del 50% en Nequi/Bancolombia y aprueba en 1 clic para enviar a la cola de la Ruijie 1390.
              </p>
            </div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {portalPendingOrders.map((order) => {
              const suggested50 = Math.round(order.totalAmount * 0.5);
              return (
                <div
                  key={order.id}
                  className="rounded-xl border border-amber-200 bg-white p-3.5 flex flex-col justify-between gap-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 text-xs">
                        <span className="font-mono font-extrabold text-slate-900 tabular-nums">
                          {order.orderNumber}
                        </span>
                        <span className="text-slate-400">·</span>
                        <span className="font-semibold text-slate-700 truncate">
                          {order.clientName}
                        </span>
                      </div>
                      <div className="text-sm font-bold text-slate-900 mt-0.5 truncate">
                        {order.title}
                      </div>
                      <div className="text-xs text-slate-500 mt-0.5 tabular-nums">
                        Total {settings.currencySymbol}
                        {order.totalAmount.toLocaleString('es-CO')} · Abono 50%:{' '}
                        <strong className="text-amber-800">
                          {settings.currencySymbol}
                          {suggested50.toLocaleString('es-CO')}
                        </strong>
                        {order.referencePhotos && order.referencePhotos.length > 0
                          ? ` · ${order.referencePhotos.length} foto(s) adjunta(s)`
                          : ''}
                      </div>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        approvePortalOrderForCutting(order.id, {
                          amount: suggested50,
                          method: 'nequi_daviplata',
                          referenceCode: 'PORTAL-50',
                        })
                      }
                      className="flex-1 min-h-[38px] px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-colors"
                    >
                      Validar Abono ({settings.currencySymbol}
                      {suggested50.toLocaleString('es-CO')}) y Aprobar para Corte
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedOrderId(order.id);
                        setPortalApproveDeposit(String(suggested50));
                        setPortalApproveRef('');
                      }}
                      className="min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-bold"
                    >
                      Revisar detalle
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Collapsible Gerencia Delegation Alert (only when pending items exist) */}
      {gerenciaInbox.length > 0 && (
        <details className="group bg-white rounded-2xl border border-slate-200">
          <summary className="px-5 py-3.5 text-sm font-semibold text-slate-800 cursor-pointer flex items-center justify-between list-none">
            <span className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-slate-400" />
              <span>{gerenciaInbox.length} trabajos de carpintería pendientes por delegar</span>
            </span>
            <ChevronDown className="w-4 h-4 text-slate-400 group-open:rotate-180 transition-transform" />
          </summary>
          <div className="px-5 pb-4 pt-2 border-t border-slate-100 grid grid-cols-1 md:grid-cols-2 gap-3">
            {gerenciaInbox.map((order) => (
              <div
                key={order.id}
                className="flex items-center justify-between gap-3 p-3 rounded-xl bg-slate-50 border border-slate-200"
              >
                <div className="min-w-0">
                  <div className="text-sm font-bold text-slate-900 truncate">{order.title}</div>
                  <div className="text-xs text-slate-500 truncate">{order.clientName}</div>
                </div>
                <select
                  defaultValue=""
                  onChange={(e) => {
                    if (e.target.value) delegateArtesanoOrder(order.id, e.target.value);
                  }}
                  className="bg-white border border-slate-200 rounded-xl px-2.5 py-2 text-xs font-semibold text-slate-800 shrink-0"
                >
                  <option value="" disabled>
                    Asignar...
                  </option>
                  {carpentryWorkers.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.name}
                    </option>
                  ))}
                </select>
              </div>
            ))}
          </div>
        </details>
      )}

      {/* Clean Filter Strip (Active-first States + Delivery Date Filter + Search) */}
      <div className="space-y-2.5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 -mx-1 px-1">
            <button
              type="button"
              onClick={() => setStatusFilter('active')}
              className={`min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-semibold border whitespace-nowrap shrink-0 transition-colors ${
                statusFilter === 'active'
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
              }`}
            >
              Activas <span className="font-mono ml-1 opacity-75 tabular-nums">{statusCounts.active}</span>
            </button>

            {(['pendiente', 'en_proceso', 'terminado'] as SimpleOrderState[]).map((st) => {
              const meta = SIMPLE_STATUS_META[st];
              const active = statusFilter === st;
              return (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-semibold border inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
                    active
                      ? `${meta.badgeClass} ring-1 ring-inset ring-black/5`
                      : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <span className={`w-2 h-2 rounded-full ${meta.dotClass}`} />
                  <span>{meta.label}</span>
                  <span className="font-mono opacity-75 tabular-nums">{statusCounts[st]}</span>
                </button>
              );
            })}

            <button
              type="button"
              onClick={() => setStatusFilter('all')}
              className={`min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-semibold border whitespace-nowrap shrink-0 transition-colors ${
                statusFilter === 'all'
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
              }`}
            >
              Todas <span className="font-mono ml-1 opacity-75 tabular-nums">{statusCounts.all}</span>
            </button>
          </div>

          <div className="flex items-center gap-2">
            <div className="relative flex-1 sm:w-52">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Buscar trabajo o cliente..."
                className="w-full min-h-[38px] pl-9 pr-3 py-1.5 bg-white border border-slate-200 rounded-xl text-xs focus:outline-none focus:border-[#229BB1]"
              />
            </div>

            {!isSingleBusinessRole && (
              <select
                value={businessFilter}
                onChange={(e) => setBusinessFilter(e.target.value as 'all' | NegocioId)}
                aria-label="Filtrar por taller"
                className="min-h-[38px] bg-white border border-slate-200 rounded-xl px-2.5 py-1.5 text-xs font-semibold text-slate-700 shrink-0"
              >
                <option value="all">Ambos talleres</option>
                <option value="sj_creative">SJ Creative</option>
                <option value="el_artesano">El Artesano</option>
              </select>
            )}

            <div className="inline-flex items-center bg-slate-100 p-1 rounded-xl shrink-0">
              <button
                type="button"
                onClick={() => setViewMode('cards')}
                className={`p-1.5 rounded-lg ${
                  viewMode === 'cards' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-500'
                }`}
                title="Vista tarjetas"
              >
                <LayoutGrid className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setViewMode('table')}
                className={`p-1.5 rounded-lg ${
                  viewMode === 'table' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-500'
                }`}
                title="Vista lista"
              >
                <List className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>

        {/* Delivery Date Filter Strip (Works identically on iPhone and Desktop) */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 max-w-full">
            <span className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-500 shrink-0 mr-0.5">
              <Calendar className="w-3.5 h-3.5 text-[#179BAE]" />
              <span>Entrega:</span>
            </span>
            {(
              [
                { id: 'all', label: 'Todas' },
                { id: 'today', label: 'Hoy' },
                { id: 'tomorrow', label: 'Mañana' },
                { id: 'week', label: '7 días' },
                { id: 'overdue', label: 'Atrasadas' },
                { id: 'custom', label: 'Rango' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setDeliveryDateFilter(opt.id)}
                className={`min-h-[34px] px-2.5 py-1 rounded-lg text-[11px] font-bold border whitespace-nowrap shrink-0 transition-colors ${
                  deliveryDateFilter === opt.id
                    ? opt.id === 'overdue'
                      ? 'bg-rose-600 text-white border-rose-600'
                      : 'bg-[#EAF6F9] text-[#0E5D6D] border-[#229BB1]'
                    : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {deliveryDateFilter === 'custom' && (
            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              <input
                type="date"
                value={customDateFrom}
                onChange={(e) => setCustomDateFrom(e.target.value)}
                aria-label="Entrega desde"
                className="min-h-[34px] bg-white border border-slate-200 rounded-lg px-2 py-1 text-xs font-mono"
              />
              <span className="text-slate-400">a</span>
              <input
                type="date"
                value={customDateTo}
                onChange={(e) => setCustomDateTo(e.target.value)}
                aria-label="Entrega hasta"
                className="min-h-[34px] bg-white border border-slate-200 rounded-lg px-2 py-1 text-xs font-mono"
              />
              {(customDateFrom || customDateTo) && (
                <button
                  type="button"
                  onClick={() => {
                    setCustomDateFrom('');
                    setCustomDateTo('');
                    setDeliveryDateFilter('all');
                  }}
                  className="px-2 py-1 text-[11px] font-bold text-slate-500 hover:text-slate-800"
                >
                  Limpiar
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Orders Display */}
      {filteredOrders.length === 0 ? (
        <div className="bg-white rounded-3xl border border-slate-200 py-14 text-center space-y-1.5">
          <p className="text-base font-bold text-slate-800">Sin órdenes para mostrar</p>
          <p className="text-xs text-slate-500">Prueba otro filtro de estado o fecha de entrega.</p>
        </div>
      ) : viewMode === 'cards' ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredOrders.map((order) => {
            const statusMeta = getSimpleStatusMeta(order);
            const coverPhoto = order.referencePhotos?.[0]?.url;
            const modifiable = canModifyOrder(order);
            const isOverdue =
              Boolean(order.promiseDate) &&
              order.promiseDate.slice(0, 10) < todayIso &&
              statusMeta.state !== 'terminado';
            const hasQuickAction =
              modifiable && (statusMeta.state === 'pendiente' || statusMeta.state === 'en_proceso');

            return (
              <article
                key={order.id}
                className="bg-white rounded-2xl sm:rounded-3xl border border-slate-200 overflow-hidden flex flex-col hover:border-slate-300 transition-colors"
              >
                {/* Tappable Photo (ONLY if photo exists) + Compact Card Body */}
                <button
                  type="button"
                  onClick={() => setSelectedOrderId(order.id)}
                  className="text-left flex-1 flex flex-col focus:outline-none group"
                >
                  {coverPhoto && (
                    <div className="w-full aspect-[16/9] bg-slate-100 overflow-hidden relative">
                      <img
                        src={coverPhoto}
                        alt={order.title}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-200"
                      />
                    </div>
                  )}

                  <div className="p-4 pb-2.5 space-y-1.5 flex-1">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span
                        className={`inline-flex items-center gap-1.5 font-semibold ${statusMeta.textClass}`}
                      >
                        <span className={`w-2 h-2 rounded-full ${statusMeta.dotClass}`} />
                        <span>{statusMeta.label}</span>
                      </span>

                      {showOrderPrices ? (
                        isOrderUnpriced(order) ? (
                          <span className="inline-flex items-center rounded-md bg-amber-100 border border-amber-200 px-2 py-0.5 text-[11px] font-extrabold text-amber-800">
                            Por cotizar
                          </span>
                        ) : order.balanceDue > 0 ? (
                          <span className="font-mono text-xs font-bold text-amber-700 tabular-nums">
                            Saldo {settings.currencySymbol} {order.balanceDue.toLocaleString('es-CO')}
                          </span>
                        ) : (
                          <span className="text-xs font-semibold text-emerald-600">Pagado</span>
                        )
                      ) : (
                        <span className="font-mono text-[11px] font-semibold text-slate-500">
                          {order.orderNumber}
                        </span>
                      )}
                    </div>

                    <h2 className="text-[15px] font-bold text-slate-900 leading-snug line-clamp-2">
                      {order.title}
                    </h2>

                    <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500">
                      <span className="truncate">
                        {order.clientName}
                        {order.assignedWorkerName ? ` · ${order.assignedWorkerName}` : ''}
                      </span>
                      {order.promiseDate && (
                        <span
                          className={`font-mono shrink-0 tabular-nums ${
                            isOverdue ? 'text-rose-600 font-extrabold' : 'text-slate-500'
                          }`}
                        >
                          {order.promiseDate.slice(5)}
                        </span>
                      )}
                    </div>
                  </div>
                </button>

                {/* Clean Single-Row Action Footer (zero duplicate buttons) */}
                <div className="px-4 pb-4 pt-2 flex items-center gap-2">
                  {statusMeta.state === 'pendiente' && modifiable ? (
                    <button
                      type="button"
                      onClick={() => handleQuickStateChange(order, 'en_proceso')}
                      className="flex-1 min-h-[42px] rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors"
                    >
                      <Play className="w-3.5 h-3.5 fill-current" />
                      <span>Iniciar</span>
                    </button>
                  ) : statusMeta.state === 'en_proceso' && modifiable ? (
                    <button
                      type="button"
                      onClick={() => handleQuickStateChange(order, 'terminado')}
                      className={`flex-1 min-h-[42px] rounded-xl text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors ${
                        isAuxiliarCarpinteria
                          ? 'bg-amber-600 hover:bg-amber-700'
                          : 'bg-emerald-600 hover:bg-emerald-700'
                      }`}
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>
                        {isAuxiliarCarpinteria ? 'Avance / Listo para revisión' : 'Terminar'}
                      </span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setSelectedOrderId(order.id)}
                      className="flex-1 min-h-[42px] rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold transition-colors"
                    >
                      Ver detalles
                    </button>
                  )}

                  {showOrderPrices && order.clientPhone && (
                    <a
                      href={buildOrderWhatsAppUrl(order, statusMeta.label)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="min-h-[42px] min-w-[42px] px-3 rounded-xl border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 text-xs font-bold inline-flex items-center justify-center transition-colors"
                      title="Avisar por WhatsApp con estado y saldo actualizado"
                    >
                      <MessageCircle className="w-4 h-4" />
                    </a>
                  )}

                  {hasQuickAction && (
                    <button
                      type="button"
                      onClick={() => setSelectedOrderId(order.id)}
                      className="min-h-[42px] px-3.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 text-xs font-semibold transition-colors"
                    >
                      Detalles
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <div className="bg-white rounded-2xl sm:rounded-3xl border border-slate-200 overflow-hidden">
          {/* Mobile Stacked List Rows (<640px) — zero horizontal truncation */}
          <div className="sm:hidden divide-y divide-slate-100">
            {filteredOrders.map((order) => {
              const statusMeta = getSimpleStatusMeta(order);
              const isOverdue =
                Boolean(order.promiseDate) &&
                order.promiseDate.slice(0, 10) < todayIso &&
                statusMeta.state !== 'terminado';
              return (
                <div
                  key={order.id}
                  className="px-4 py-3.5 hover:bg-slate-50 transition-colors flex items-center gap-2.5"
                >
                  <button
                    type="button"
                    onClick={() => setSelectedOrderId(order.id)}
                    className="flex-1 min-w-0 text-left space-y-1"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="font-bold text-sm text-slate-900 line-clamp-1">
                        {order.title}
                      </div>
                      {showOrderPrices &&
                        (isOrderUnpriced(order) ? (
                          <span className="rounded-md bg-amber-100 border border-amber-200 px-1.5 py-0.5 text-[10px] font-extrabold text-amber-800 shrink-0">
                            Por cotizar
                          </span>
                        ) : (
                          <span
                            className={`font-mono text-xs font-extrabold tabular-nums shrink-0 ${
                              order.balanceDue > 0 ? 'text-amber-700' : 'text-emerald-600'
                            }`}
                          >
                            {order.balanceDue > 0
                              ? `${settings.currencySymbol} ${order.balanceDue.toLocaleString('es-CO')}`
                              : 'Pagado'}
                          </span>
                        ))}
                    </div>
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="text-slate-500 truncate">
                        {order.clientName} · {order.orderNumber}
                      </span>
                      <div className="flex items-center gap-2 shrink-0">
                        {order.promiseDate && (
                          <span
                            className={`font-mono tabular-nums ${
                              isOverdue ? 'text-rose-600 font-bold' : 'text-slate-400'
                            }`}
                          >
                            {order.promiseDate.slice(5)}
                          </span>
                        )}
                        <span className={`inline-flex items-center gap-1 font-semibold ${statusMeta.textClass}`}>
                          <span className={`w-1.5 h-1.5 rounded-full ${statusMeta.dotClass}`} />
                          <span>{statusMeta.label}</span>
                        </span>
                      </div>
                    </div>
                  </button>
                  {showOrderPrices && order.clientPhone && (
                    <a
                      href={buildOrderWhatsAppUrl(order, statusMeta.label)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="min-h-[40px] min-w-[40px] rounded-xl border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 inline-flex items-center justify-center shrink-0"
                      title="Avisar por WhatsApp con estado y saldo"
                    >
                      <MessageCircle className="w-4 h-4" />
                    </a>
                  )}
                </div>
              );
            })}
          </div>

          {/* Desktop Table (>=640px) */}
          <div className="hidden sm:block overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 text-xs text-slate-500">
                <tr>
                  <th className="py-3.5 px-5 font-semibold">Trabajo</th>
                  <th className="py-3.5 px-4 font-semibold">Cliente</th>
                  <th className="py-3.5 px-4 font-semibold">Entrega</th>
                  <th className="py-3.5 px-4 font-semibold">Estado</th>
                  {showOrderPrices && (
                    <th className="py-3.5 px-4 font-semibold text-right">Saldo</th>
                  )}
                  <th className="py-3.5 px-5 font-semibold text-right">Acción</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredOrders.map((order) => {
                  const statusMeta = getSimpleStatusMeta(order);
                  const isOverdue =
                    Boolean(order.promiseDate) &&
                    order.promiseDate.slice(0, 10) < todayIso &&
                    statusMeta.state !== 'terminado';
                  return (
                    <tr
                      key={order.id}
                      onClick={() => setSelectedOrderId(order.id)}
                      className="hover:bg-slate-50/80 cursor-pointer transition-colors"
                    >
                      <td className="py-3.5 px-5">
                        <div className="font-semibold text-slate-900">{order.title}</div>
                        <div className="text-xs text-slate-400 font-mono">{order.orderNumber}</div>
                      </td>
                      <td className="py-3.5 px-4 text-xs text-slate-600">{order.clientName}</td>
                      <td
                        className={`py-3.5 px-4 font-mono text-xs tabular-nums ${
                          isOverdue ? 'text-rose-600 font-bold' : 'text-slate-600'
                        }`}
                      >
                        {order.promiseDate || '—'}
                      </td>
                      <td className="py-3.5 px-4">
                        <span
                          className={`inline-flex items-center gap-1.5 text-xs font-semibold ${statusMeta.textClass}`}
                        >
                          <span className={`w-2 h-2 rounded-full ${statusMeta.dotClass}`} />
                          <span>{statusMeta.label}</span>
                        </span>
                      </td>
                      {showOrderPrices && (
                        <td className="py-3.5 px-4 text-right font-mono text-xs tabular-nums text-slate-700">
                          {isOrderUnpriced(order) ? (
                            <span className="inline-flex items-center rounded-md bg-amber-100 border border-amber-200 px-2 py-0.5 font-sans text-[11px] font-extrabold text-amber-800">
                              Por cotizar
                            </span>
                          ) : order.balanceDue > 0 ? (
                            `${settings.currencySymbol} ${order.balanceDue.toLocaleString('es-CO')}`
                          ) : (
                            <span className="font-sans font-semibold text-emerald-600">Pagado</span>
                          )}
                        </td>
                      )}
                      <td className="py-3.5 px-5 text-right" onClick={(e) => e.stopPropagation()}>
                        <div className="inline-flex items-center gap-1.5 justify-end">
                          {showOrderPrices && order.clientPhone && (
                            <a
                              href={buildOrderWhatsAppUrl(order, statusMeta.label)}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="p-1.5 rounded-lg border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 inline-flex items-center justify-center"
                              title="Avisar por WhatsApp"
                            >
                              <MessageCircle className="w-3.5 h-3.5" />
                            </a>
                          )}
                          <button
                            type="button"
                            onClick={() => setSelectedOrderId(order.id)}
                            className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold"
                          >
                            Abrir
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Order Detail Modal (Progressive Disclosure) */}
      {selectedOrder && (() => {
        const statusMeta = getSimpleStatusMeta(selectedOrder);
        const photos = selectedOrder.referencePhotos || [];
        const payments = selectedOrder.paymentRecords || [];

        return (
          <div
            onClick={() => setSelectedOrderId(null)}
            className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4 bg-slate-950/50 backdrop-blur-xs"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="bg-white rounded-t-3xl sm:rounded-3xl max-w-2xl w-full max-h-[85dvh] flex flex-col overflow-hidden shadow-2xl border border-slate-200"
            >
              {/* Clean Header */}
              <div className="px-6 py-4 border-b border-slate-100 flex items-start justify-between gap-4 shrink-0">
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-2 text-xs">
                    <span className={`inline-flex items-center gap-1.5 font-semibold ${statusMeta.textClass}`}>
                      <span className={`w-2 h-2 rounded-full ${statusMeta.dotClass}`} />
                      <span>{statusMeta.label}</span>
                    </span>
                    <span className="text-slate-300">·</span>
                    <span className="font-mono text-slate-500">{selectedOrder.orderNumber}</span>
                    <span className="text-slate-300">·</span>
                    <span className="text-slate-500 truncate">{selectedOrder.clientName}</span>
                  </div>
                  <h2 className="text-xl font-bold text-slate-900 leading-snug">
                    {selectedOrder.title}
                  </h2>
                </div>

                <button
                  type="button"
                  onClick={() => setSelectedOrderId(null)}
                  className="p-2 rounded-xl text-slate-400 hover:bg-slate-100 hover:text-slate-700 shrink-0"
                  aria-label="Cerrar"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Scrollable Body */}
              <div className="flex-1 overflow-y-auto px-6 py-5 pb-24 sm:pb-6 space-y-6">
                {/* 1-Click Portal Validation & Approval Banner inside Detail Modal */}
                {canApprovePortalOrders && selectedOrder.status === 'pendiente_validacion_abono' && (
                  <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 space-y-3">
                    <div>
                      <div className="text-xs font-extrabold text-amber-950 uppercase tracking-wider">
                        Pedido desde Portal Público — Pendiente de Validación
                      </div>
                      <p className="text-xs text-amber-800 mt-0.5">
                        Al aprobar, esta orden pasará a <strong>En cola</strong> para el Operador Láser (Ruijie 1390) y registrará el abono verificado en Caja.
                      </p>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                      <div>
                        <label className="block text-[11px] font-bold text-amber-900 mb-1">
                          Abono recibido (COP)
                        </label>
                        <input
                          type="number"
                          min={0}
                          max={selectedOrder.balanceDue}
                          step={1000}
                          value={
                            portalApproveDeposit !== ''
                              ? portalApproveDeposit
                              : String(Math.round(selectedOrder.totalAmount * 0.5))
                          }
                          onChange={(e) => setPortalApproveDeposit(e.target.value)}
                          className="w-full rounded-xl border border-amber-300 bg-white px-3 py-2 font-mono font-bold text-slate-900 tabular-nums"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-amber-900 mb-1">
                          Medio de pago
                        </label>
                        <select
                          value={portalApproveMethod}
                          onChange={(e) => setPortalApproveMethod(e.target.value as PaymentMethod)}
                          className="w-full rounded-xl border border-amber-300 bg-white px-3 py-2 font-semibold text-slate-900"
                        >
                          <option value="nequi_daviplata">Nequi / Daviplata</option>
                          <option value="transferencia">Transferencia Bancolombia</option>
                          <option value="efectivo">Efectivo en mostrador</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-amber-900 mb-1">
                          Nº Ref / Comprobante
                        </label>
                        <input
                          type="text"
                          value={portalApproveRef}
                          onChange={(e) => setPortalApproveRef(e.target.value)}
                          placeholder="Ej: NQ-8492"
                          className="w-full rounded-xl border border-amber-300 bg-white px-3 py-2 font-mono text-slate-900"
                        />
                      </div>
                    </div>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <button
                        type="button"
                        disabled={isApprovingPortal || isCancellingOrder}
                        onClick={async () => {
                          if (isApprovingPortal) return;
                          const rawAmt =
                            portalApproveDeposit !== ''
                              ? Number(portalApproveDeposit)
                              : Math.round(selectedOrder.totalAmount * 0.5);
                          if (!Number.isFinite(rawAmt) || rawAmt < 0 || rawAmt > selectedOrder.balanceDue) {
                            showToast('Ingresa un monto de abono válido entre $0 y el saldo pendiente.', 'error');
                            return;
                          }
                          setIsApprovingPortal(true);
                          try {
                            await approvePortalOrderForCutting(selectedOrder.id, {
                              amount: rawAmt,
                              method: portalApproveMethod,
                              referenceCode: portalApproveRef.trim() || 'PORTAL-OK',
                            });
                            setPortalApproveDeposit('');
                            setPortalApproveRef('');
                          } finally {
                            setIsApprovingPortal(false);
                          }
                        }}
                        className="flex-1 min-h-[42px] rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-extrabold px-4 py-2.5 transition-colors"
                      >
                        {isApprovingPortal
                          ? 'Aprobando y enviando a corte...'
                          : 'Validar Abono y Aprobar para Corte (Ruijie 1390)'}
                      </button>
                      <button
                        type="button"
                        disabled={isApprovingPortal || isCancellingOrder}
                        onClick={async () => {
                          if (isCancellingOrder) return;
                          setIsCancellingOrder(true);
                          try {
                            await updateOrderInline(
                              selectedOrder.id,
                              { status: 'cancelado' },
                              'Pedido de /portal rechazado por falta de abono (stock vitrina restaurado si aplica)'
                            );
                          } finally {
                            setIsCancellingOrder(false);
                          }
                        }}
                        className="min-h-[42px] rounded-xl border border-rose-300 bg-white hover:bg-rose-50 disabled:opacity-60 text-rose-700 text-xs font-bold px-3.5 py-2.5 transition-colors whitespace-nowrap"
                      >
                        {isCancellingOrder ? 'Cancelando...' : 'Rechazar / Devolver stock'}
                      </button>
                    </div>
                  </div>
                )}

                {/* Photos (hidden when empty unless adding) + Attached LightBurn .SVG */}
                {(photos.length > 0 || canModifySelectedOrder || selectedOrder.laserDetails?.attachedSvg) && (
                  <div className="space-y-3">
                    {selectedOrder.laserDetails?.attachedSvg && (
                      <div className="rounded-2xl border border-[#BDE0E8] bg-[#EAF6F9] px-3.5 py-2.5 flex items-center justify-between gap-2.5">
                        <div className="min-w-0">
                          <div className="text-xs font-extrabold text-[#0E5D6D] truncate">
                            .SVG LightBurn listo: {selectedOrder.laserDetails.attachedSvg.filename}
                          </div>
                          <div className="text-[11px] text-[#198296] font-mono tabular-nums">
                            {(selectedOrder.laserDetails.attachedSvg.widthMm / 10).toFixed(1)} ×{' '}
                            {(selectedOrder.laserDetails.attachedSvg.heightMm / 10).toFixed(1)} cm (1:1 mm)
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            const svg = selectedOrder.laserDetails?.attachedSvg;
                            if (!svg) return;
                            const safeFilename = buildSafeLaserSvgFilename({
                              folio: selectedOrder.orderNumber,
                              material: selectedOrder.materialSpecs,
                              widthMm: svg.widthMm,
                              heightMm: svg.heightMm,
                              widthCm: selectedOrder.laserDetails?.widthCm,
                              heightCm: selectedOrder.laserDetails?.heightCm,
                              fallbackName: svg.filename,
                            });
                            const blob = new Blob([svg.svgContent], { type: 'image/svg+xml;charset=utf-8' });
                            const url = URL.createObjectURL(blob);
                            const a = document.createElement('a');
                            a.href = url;
                            a.download = safeFilename;
                            document.body.appendChild(a);
                            a.click();
                            a.remove();
                            URL.revokeObjectURL(url);
                          }}
                          className="px-3 py-1.5 rounded-xl bg-[#0E5D6D] hover:bg-[#0B4B58] text-white text-xs font-bold shrink-0"
                        >
                          Descargar .SVG
                        </button>
                      </div>
                    )}

                    {(photos.length > 0 || canModifySelectedOrder) && (
                      <div className="flex flex-wrap items-center gap-3">
                        {photos.map((photo) => (
                          <div
                            key={photo.id}
                            className="relative w-24 h-24 rounded-2xl overflow-hidden border border-slate-200 bg-slate-100 group"
                          >
                            <button
                              type="button"
                              onClick={() => setPreviewPhotoUrl(photo.url)}
                              className="w-full h-full"
                            >
                              <img
                                src={photo.url}
                                alt={photo.name}
                                referrerPolicy="no-referrer"
                                className="w-full h-full object-cover"
                              />
                            </button>
                            {canModifySelectedOrder && (
                              <button
                                type="button"
                                onClick={() => handleRemoveDetailPhoto(photo.id)}
                                className="absolute top-1 right-1 p-1 rounded-lg bg-slate-900/75 text-white opacity-0 group-hover:opacity-100 transition-opacity"
                                aria-label="Quitar foto"
                              >
                                <X className="w-3 h-3" />
                              </button>
                            )}
                          </div>
                        ))}
                        {canModifySelectedOrder && photos.length < 3 && (
                          <label
                            className={
                              photos.length === 0
                                ? 'px-3.5 py-2 rounded-xl border border-dashed border-slate-300 hover:border-slate-400 bg-slate-50 inline-flex items-center gap-1.5 text-slate-600 cursor-pointer text-xs font-semibold'
                                : 'w-24 h-24 rounded-2xl border border-dashed border-slate-300 hover:border-slate-400 bg-slate-50 flex flex-col items-center justify-center gap-1 text-slate-500 cursor-pointer text-[11px] font-semibold'
                            }
                          >
                            <Upload className="w-4 h-4" />
                            <span>
                              {uploadingDetailPhoto
                                ? 'Subiendo...'
                                : photos.length === 0
                                  ? 'Adjuntar foto de referencia'
                                  : 'Foto'}
                            </span>
                            <input
                              type="file"
                              accept="image/*"
                              multiple
                              disabled={uploadingDetailPhoto}
                              onChange={handleDetailPhotoUpload}
                              className="hidden"
                            />
                          </label>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {/* Essential Controls: 3-State Status + Responsible */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label className="block text-xs font-semibold text-slate-500">Estado</label>
                    <div className="grid grid-cols-3 gap-1.5">
                      {(['pendiente', 'en_proceso', 'terminado'] as SimpleOrderState[]).map((st) => {
                        const meta = SIMPLE_STATUS_META[st];
                        const active = statusMeta.state === st;
                        return (
                          <button
                            key={st}
                            type="button"
                            disabled={!canModifySelectedOrder}
                            onClick={() => handleQuickStateChange(selectedOrder, st)}
                            className={`min-h-[40px] px-2 rounded-xl text-xs font-semibold border transition-colors disabled:opacity-50 ${
                              active
                                ? meta.badgeClass
                                : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                            }`}
                          >
                            {meta.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label className="block text-xs font-semibold text-slate-500">Responsable</label>
                    <select
                      disabled={!canAssignResponsible}
                      value={selectedOrder.assignedWorkerId || ''}
                      onChange={(e) => assignOrderResponsible(selectedOrder.id, e.target.value)}
                      className="w-full min-h-[40px] bg-slate-50 border border-slate-200 rounded-xl px-3 text-xs font-semibold text-slate-800 disabled:opacity-60"
                    >
                      {renderStaffOptions()}
                    </select>
                  </div>
                </div>

                {/* Clean Financial Summary & Quick Payment (Strictly hidden for price-isolated roles) */}
                {showOrderPrices && (
                <div className="rounded-2xl bg-slate-50 border border-slate-200 p-4 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    {isOrderUnpriced(selectedOrder) ? (
                      <div className="flex flex-wrap items-center gap-2.5">
                        <span className="inline-flex items-center rounded-lg bg-amber-100 border border-amber-200 px-2.5 py-1 text-xs font-extrabold text-amber-800">
                          Por cotizar
                        </span>
                        <span className="text-xs text-slate-600">
                          Asigna un precio de venta mayor a $0 antes de registrar pagos o marcar como entregada.
                        </span>
                      </div>
                    ) : (
                      <div className="flex items-center gap-6 text-xs font-mono tabular-nums">
                        <div>
                          <span className="block font-sans text-slate-500">Total</span>
                          <strong className="text-base text-slate-900">
                            {settings.currencySymbol} {selectedOrder.totalAmount.toLocaleString('es-CO')}
                          </strong>
                        </div>
                        <div>
                          <span className="block font-sans text-slate-500">Abonado</span>
                          <strong className="text-base text-emerald-700">
                            {settings.currencySymbol} {selectedOrder.depositPaid.toLocaleString('es-CO')}
                          </strong>
                        </div>
                        <div>
                          <span className="block font-sans text-slate-500">Saldo</span>
                          <strong className="text-base text-slate-900">
                            {settings.currencySymbol} {selectedOrder.balanceDue.toLocaleString('es-CO')}
                          </strong>
                        </div>
                      </div>
                    )}

                    {!isOrderUnpriced(selectedOrder) &&
                      selectedOrder.balanceDue > 0 &&
                      canModifySelectedOrder && (
                        <button
                          type="button"
                          onClick={() => setShowInlinePaymentForm((prev) => !prev)}
                          className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center gap-1.5"
                        >
                          <DollarSign className="w-3.5 h-3.5" />
                          <span>Registrar pago</span>
                        </button>
                      )}
                  </div>

                  {showInlinePaymentForm && !isOrderUnpriced(selectedOrder) && (
                    <form
                      onSubmit={handleInlinePaymentSubmit}
                      className="pt-3 border-t border-slate-200 space-y-3 text-xs"
                    >
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setInlinePayMode('consignacion');
                            setInlinePayMethod('consignacion');
                          }}
                          className={`py-2 rounded-xl font-semibold border inline-flex items-center justify-center gap-1.5 ${
                            inlinePayMode === 'consignacion'
                              ? 'bg-slate-900 text-white border-slate-900'
                              : 'bg-white text-slate-600 border-slate-200'
                          }`}
                        >
                          <Landmark className="w-3.5 h-3.5" />
                          <span>Transferencia</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setInlinePayMode('efectivo');
                            setInlinePayMethod('efectivo');
                          }}
                          className={`py-2 rounded-xl font-semibold border inline-flex items-center justify-center gap-1.5 ${
                            inlinePayMode === 'efectivo'
                              ? 'bg-slate-900 text-white border-slate-900'
                              : 'bg-white text-slate-600 border-slate-200'
                          }`}
                        >
                          <Banknote className="w-3.5 h-3.5" />
                          <span>Efectivo</span>
                        </button>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <input
                          type="number"
                          min="1"
                          required
                          value={inlinePayAmount}
                          onChange={(e) => setInlinePayAmount(parseFloat(e.target.value) || 0)}
                          placeholder="Monto ($)"
                          className="bg-white border border-slate-200 rounded-xl px-3 py-2 font-mono font-bold"
                        />
                        {inlinePayMode === 'consignacion' ? (
                          <select
                            value={inlinePayMethod}
                            onChange={(e) => setInlinePayMethod(e.target.value as PaymentMethod)}
                            className="bg-white border border-slate-200 rounded-xl px-3 py-2"
                          >
                            <option value="consignacion">Consignación</option>
                            <option value="transferencia">Transferencia</option>
                            <option value="nequi_daviplata">Nequi / Daviplata</option>
                            <option value="tarjeta">Tarjeta</option>
                          </select>
                        ) : (
                          <input
                            type="text"
                            value={inlinePayNote}
                            onChange={(e) => setInlinePayNote(e.target.value)}
                            placeholder="Nota (opcional)"
                            className="bg-white border border-slate-200 rounded-xl px-3 py-2"
                          />
                        )}
                      </div>

                      {inlinePayMode === 'consignacion' && (
                        <div className="space-y-1.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <input
                              type="text"
                              value={inlinePayRef}
                              onChange={(e) => setInlinePayRef(e.target.value)}
                              placeholder="N° Referencia obligatorio (si no adjuntas foto) *"
                              className="flex-1 bg-white border border-amber-300 rounded-xl px-3 py-2"
                            />
                            <label className="px-3 py-2 bg-white border border-amber-300 hover:bg-amber-50 rounded-xl font-semibold cursor-pointer inline-flex items-center gap-1.5 text-amber-900">
                              <Receipt className="w-3.5 h-3.5" />
                              <span>{uploadingReceipt ? '...' : inlinePayReceipt ? 'Comprobante ✓' : 'Adjuntar foto *'}</span>
                              <input
                                type="file"
                                accept="image/*"
                                onChange={handleInlineReceiptUpload}
                                className="hidden"
                              />
                            </label>
                          </div>
                          <p className="text-[10px] text-amber-700 font-semibold">
                            Validación anti-descuadre: se exige comprobante fotográfico o número de referencia para entregar el pedido.
                          </p>
                        </div>
                      )}

                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setShowInlinePaymentForm(false)}
                          className="px-3 py-1.5 text-slate-500 font-semibold"
                        >
                          Cancelar
                        </button>
                        <button
                          type="submit"
                          disabled={savingPayment}
                          className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl"
                        >
                          {savingPayment ? 'Guardando...' : 'Confirmar pago'}
                        </button>
                      </div>
                    </form>
                  )}
                </div>
                )}

                {/* Progressive Disclosure 1: Technical Specs & Editing */}
                <details className="group rounded-2xl border border-slate-200">
                  <summary className="px-4 py-3.5 text-xs font-bold text-slate-700 cursor-pointer flex items-center justify-between list-none">
                    <span>Detalles técnicos, etapa y notas</span>
                    <ChevronDown className="w-4 h-4 text-slate-400 group-open:rotate-180 transition-transform" />
                  </summary>
                  <form
                    onSubmit={handleSaveOrderDetails}
                    className="px-4 pb-4 pt-2 border-t border-slate-100 space-y-3 text-xs"
                  >
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block font-semibold text-slate-500 mb-1">Etapa detallada</label>
                        <select
                          disabled={!canModifySelectedOrder}
                          value={selectedOrder.status}
                          onChange={(e) => {
                            const next = e.target.value as WorkOrderStatus;
                            if (
                              (next === 'listo_entrega' || next === 'entregado') &&
                              isOrderUnpriced(selectedOrder)
                            ) {
                              showToast(
                                'Bloqueado: Esta orden figura "Por cotizar" ($0). Asigna un precio > $0 antes de marcarla como lista o entregada.',
                                'error'
                              );
                              return;
                            }
                            if (
                              (next === 'listo_entrega' || next === 'entregado') &&
                              hasUnverifiedTransferPayment(selectedOrder)
                            ) {
                              showToast(
                                'Bloqueado: Adjunta foto de comprobante o número de referencia (mín. 4 car.) en el abono por transferencia antes de marcar Terminado / Entregado.',
                                'error'
                              );
                              return;
                            }
                            if (next === 'entregado' && selectedOrder.balanceDue > 0) {
                              if (isMostrador) {
                                showToast(
                                  `Bloqueado: Esta orden tiene saldo pendiente de ${settings.currencySymbol}${selectedOrder.balanceDue.toLocaleString('es-CO')}. Registra el pago antes de entregar o pide autorización a Gerencia.`,
                                  'error'
                                );
                                return;
                              }
                              setConfirmUnpaidDeliveryOrderId(selectedOrder.id);
                              return;
                            }
                            setConfirmUnpaidDeliveryOrderId(null);
                            updateOrderInline(selectedOrder.id, { status: next });
                          }}
                          className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2"
                        >
                          {EXACT_STAGE_OPTIONS.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                        {confirmUnpaidDeliveryOrderId === selectedOrder.id && (
                          <div className="mt-2 rounded-xl border border-amber-300 bg-amber-50 p-2.5 space-y-2">
                            <p className="text-[11px] font-bold text-amber-900">
                              Saldo pendiente de {settings.currencySymbol}
                              {selectedOrder.balanceDue.toLocaleString('es-CO')}. ¿Autorizar entrega como excepción de Gerencia?
                            </p>
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  setConfirmUnpaidDeliveryOrderId(null);
                                  updateOrderInline(
                                    selectedOrder.id,
                                    { status: 'entregado' },
                                    `Excepción Gerencia: entrega autorizada con saldo pendiente de $${selectedOrder.balanceDue.toLocaleString('es-CO')}`
                                  );
                                }}
                                className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-bold text-[11px]"
                              >
                                Autorizar entrega con saldo
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmUnpaidDeliveryOrderId(null)}
                                className="px-2.5 py-1.5 rounded-lg bg-white border border-amber-200 text-amber-900 font-semibold text-[11px]"
                              >
                                Cancelar
                              </button>
                            </div>
                          </div>
                        )}
                      </div>

                      <div>
                        <label className="block font-semibold text-slate-500 mb-1">Entrega</label>
                        <div className="flex items-center gap-2">
                          <input
                            type="date"
                            disabled={!canModifySelectedOrder}
                            value={selectedOrder.promiseDate}
                            onChange={(e) =>
                              updateOrderInline(selectedOrder.id, { promiseDate: e.target.value })
                            }
                            className="flex-1 bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-2 font-mono"
                          />
                          <input
                            type="time"
                            disabled={!canModifySelectedOrder}
                            value={selectedOrder.promiseTime || '17:00'}
                            onChange={(e) =>
                              updateOrderInline(selectedOrder.id, { promiseTime: e.target.value })
                            }
                            className="w-24 bg-slate-50 border border-slate-200 rounded-xl px-2 py-2 font-mono"
                          />
                        </div>
                      </div>
                    </div>

                    {canEditSensitiveSelectedOrder && (
                      <div className="grid grid-cols-3 gap-3">
                        <div className="col-span-2">
                          <label className="block font-semibold text-slate-500 mb-1">Título</label>
                          <input
                            type="text"
                            value={draftTitle}
                            onChange={(e) => setDraftTitle(e.target.value)}
                            className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2"
                          />
                        </div>
                        <div>
                          <label className="block font-semibold text-slate-500 mb-1">Cantidad</label>
                          <input
                            type="number"
                            min="1"
                            value={draftQty}
                            onChange={(e) => setDraftQty(parseInt(e.target.value, 10) || 1)}
                            className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 font-mono"
                          />
                        </div>
                      </div>
                    )}

                    <div>
                      <label className="block font-semibold text-slate-500 mb-1">Material</label>
                      <input
                        type="text"
                        disabled={!canModifySelectedOrder}
                        value={draftMaterialSpecs}
                        onChange={(e) => setDraftMaterialSpecs(e.target.value)}
                        className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2"
                      />
                    </div>

                    <div>
                      <label className="block font-semibold text-slate-500 mb-1">Descripción</label>
                      <textarea
                        rows={2}
                        disabled={!canModifySelectedOrder}
                        value={draftDescription}
                        onChange={(e) => setDraftDescription(e.target.value)}
                        className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5"
                      />
                    </div>

                    <div>
                      <label className="block font-semibold text-slate-500 mb-1">Nota interna</label>
                      <input
                        type="text"
                        disabled={!canModifySelectedOrder}
                        value={draftOperatorNotes}
                        onChange={(e) => setDraftOperatorNotes(e.target.value)}
                        className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2"
                      />
                    </div>

                    {(canEditSensitiveSelectedOrder || (isDetailDirty && canModifySelectedOrder)) && (
                      <div className="pt-1 flex items-center justify-between gap-2">
                        {canEditSensitiveSelectedOrder && showOrderPrices ? (
                          editingTotalAmount ? (
                            <div className="flex items-center gap-2">
                              <input
                                type="number"
                                value={draftTotalAmount}
                                onChange={(e) => setDraftTotalAmount(parseFloat(e.target.value) || 0)}
                                className="w-32 bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-1.5 font-mono"
                              />
                              <button
                                type="button"
                                onClick={handleSaveTotalAmount}
                                className="px-3 py-1.5 bg-slate-900 text-white rounded-lg font-semibold"
                              >
                                Actualizar valor
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setEditingTotalAmount(true)}
                              className="text-slate-500 hover:text-slate-800 underline"
                            >
                              Ajustar precio total
                            </button>
                          )
                        ) : (
                          <span />
                        )}

                        {isDetailDirty && canModifySelectedOrder && (
                          <button
                            type="submit"
                            disabled={savingDetails}
                            className="px-4 py-2 bg-[#179BAE] hover:bg-[#138495] text-white font-bold rounded-xl inline-flex items-center gap-1.5"
                          >
                            <Save className="w-3.5 h-3.5" />
                            <span>{savingDetails ? 'Guardando...' : 'Guardar'}</span>
                          </button>
                        )}
                      </div>
                    )}
                  </form>
                </details>

                {/* Progressive Disclosure 2: Checklist */}
                <details className="group rounded-2xl border border-slate-200">
                  <summary className="px-4 py-3.5 text-xs font-bold text-slate-700 cursor-pointer flex items-center justify-between list-none">
                    <span>Checklist de taller</span>
                    <ChevronDown className="w-4 h-4 text-slate-400 group-open:rotate-180 transition-transform" />
                  </summary>
                  <div className="px-4 pb-4 pt-2 border-t border-slate-100 grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {CARD_CHECKLIST_ITEMS.map(([key, label]) => {
                      const checked = selectedOrder.technicalChecklist[key];
                      return (
                        <button
                          key={key}
                          type="button"
                          disabled={!canModifySelectedOrder}
                          onClick={() => toggleChecklistItem(selectedOrder.id, key)}
                          className={`px-3 py-2 rounded-xl border text-xs font-medium flex items-center gap-2 text-left ${
                            checked
                              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                              : 'bg-slate-50 border-slate-200 text-slate-600'
                          }`}
                        >
                          {checked ? (
                            <CheckSquare className="w-4 h-4 text-emerald-600 shrink-0" />
                          ) : (
                            <Square className="w-4 h-4 text-slate-400 shrink-0" />
                          )}
                          <span className="truncate">{label}</span>
                        </button>
                      );
                    })}
                  </div>
                </details>

                {/* Progressive Disclosure 3: Payments History (Hidden for price-isolated roles) */}
                {showOrderPrices && payments.length > 0 && (
                  <details className="group rounded-2xl border border-slate-200">
                    <summary className="px-4 py-3.5 text-xs font-bold text-slate-700 cursor-pointer flex items-center justify-between list-none">
                      <span>Historial de pagos ({payments.length})</span>
                      <ChevronDown className="w-4 h-4 text-slate-400 group-open:rotate-180 transition-transform" />
                    </summary>
                    <div className="px-4 pb-4 pt-2 border-t border-slate-100 space-y-2 text-xs">
                      {payments.map((pay) => (
                        <div
                          key={pay.id}
                          className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-50 border border-slate-200"
                        >
                          <div>
                            <div className="font-mono font-bold text-slate-900 tabular-nums">
                              {settings.currencySymbol} {pay.amount.toLocaleString('es-CO')}
                            </div>
                            <div className="text-[11px] text-slate-500">
                              {PAYMENT_METHOD_LABELS[pay.method]} · {pay.dateIso.slice(0, 10)}
                            </div>
                          </div>
                          {pay.receiptUrl ? (
                            <button
                              type="button"
                              onClick={() => setPreviewPhotoUrl(pay.receiptUrl!)}
                              className="px-2.5 py-1 bg-white border border-slate-200 rounded-lg text-[11px] font-semibold text-slate-700"
                            >
                              Ver soporte
                            </button>
                          ) : (
                            canModifySelectedOrder && (
                              <label className="px-2.5 py-1 bg-white border border-slate-200 rounded-lg text-[11px] font-semibold text-slate-600 cursor-pointer">
                                Subir soporte
                                <input
                                  type="file"
                                  accept="image/*"
                                  onChange={(e) => handleAttachExistingReceipt(pay.id, e)}
                                  className="hidden"
                                />
                              </label>
                            )
                          )}
                        </div>
                      ))}
                    </div>
                  </details>
                )}

                {/* Progressive Disclosure 4: Audit History (P0-5: financiero oculto a operadores sin permiso de precios) */}
                {(() => {
                  const visibleAudit = (selectedOrder.auditTrail || []).filter((ev) => {
                    if (showOrderPrices) return true;
                    const text = `${ev.field} ${ev.oldValue} ${ev.newValue}`;
                    return !/monto|pago|abono|saldo|precio|descuento|total|\$/i.test(text);
                  });
                  if (visibleAudit.length === 0) return null;
                  return (
                    <details className="group rounded-2xl border border-slate-200">
                      <summary className="px-4 py-3.5 text-xs font-bold text-slate-700 cursor-pointer flex items-center justify-between list-none">
                        <span>Historial de cambios ({visibleAudit.length})</span>
                        <ChevronDown className="w-4 h-4 text-slate-400 group-open:rotate-180 transition-transform" />
                      </summary>
                      <div className="px-4 pb-4 pt-2 border-t border-slate-100 space-y-1.5 text-[11px] text-slate-600 max-h-40 overflow-y-auto">
                        {visibleAudit.slice(-8).reverse().map((ev, i) => (
                          <div key={i} className="flex items-center justify-between gap-2">
                            <span className="truncate">
                              <strong>{ev.userName}</strong>: {ev.field} → {ev.newValue}
                            </span>
                            <span className="font-mono text-slate-400 shrink-0">
                              {ev.timestampIso.slice(5, 16).replace('T', ' ')}
                            </span>
                          </div>
                        ))}
                      </div>
                    </details>
                  );
                })()}
              </div>

              {/* Clean Footer */}
              <div className="shrink-0 border-t border-slate-100 bg-white px-6 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onOpenJobTicket(selectedOrder)}
                    className="px-3.5 py-2 bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 text-xs font-semibold rounded-xl inline-flex items-center gap-1.5"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>Ticket</span>
                  </button>
                  {canEditSensitiveSelectedOrder && (
                    <button
                      type="button"
                      onClick={() => handleDeleteOrder(selectedOrder.id)}
                      className="px-3 py-2 text-red-600 hover:bg-red-50 text-xs font-semibold rounded-xl inline-flex items-center gap-1"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Eliminar</span>
                    </button>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => setSelectedOrderId(null)}
                  className="px-5 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold rounded-xl"
                >
                  Listo
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Clean New Order Modal (Mostrador: Final Price + Deposit ONLY, formulas hidden) */}
      {showNewModal && (
        <div
          onClick={() => setShowNewModal(false)}
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4 bg-slate-950/50 backdrop-blur-xs"
        >
          <form
            onSubmit={handleCreateOrder}
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-t-3xl sm:rounded-3xl max-w-lg w-full max-h-[85dvh] flex flex-col overflow-hidden shadow-2xl border border-slate-200"
          >
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between shrink-0">
              <h2 className="text-lg font-bold text-slate-900">Nuevo pedido</h2>
              <button
                type="button"
                onClick={() => setShowNewModal(false)}
                className="p-2 rounded-xl text-slate-400 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-6 py-4 pb-24 sm:pb-6 space-y-5">

            {/* Taller Selector */}
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setNewNegocio('sj_creative')}
                className={`py-3 px-3 rounded-2xl border text-xs font-bold flex items-center justify-center gap-2 ${
                  newNegocio === 'sj_creative'
                    ? 'border-[#179BAE] bg-[#E6F7F9] text-slate-900'
                    : 'border-slate-200 bg-white text-slate-600'
                }`}
              >
                <Zap className="w-4 h-4 text-[#179BAE]" />
                <span>SJ Creative</span>
              </button>
              <button
                type="button"
                onClick={() => setNewNegocio('el_artesano')}
                className={`py-3 px-3 rounded-2xl border text-xs font-bold flex items-center justify-center gap-2 ${
                  newNegocio === 'el_artesano'
                    ? 'border-amber-500 bg-amber-50 text-slate-900'
                    : 'border-slate-200 bg-white text-slate-600'
                }`}
              >
                <Hammer className="w-4 h-4 text-amber-600" />
                <span>El Artesano</span>
              </button>
            </div>

            {newNegocio === 'sj_creative' && (
              <div className="grid grid-cols-2 gap-2 rounded-2xl bg-slate-100 p-1 text-xs">
                <button
                  type="button"
                  onClick={() => setNewOrderKind('personalizado')}
                  className={`rounded-xl py-2 px-2.5 font-bold transition ${
                    newOrderKind === 'personalizado'
                      ? 'bg-white text-slate-900 shadow-2xs'
                      : 'text-slate-600'
                  }`}
                >
                  Personalizado (Mín. $10.000)
                </button>
                <button
                  type="button"
                  onClick={() => setNewOrderKind('estandar')}
                  className={`rounded-xl py-2 px-2.5 font-bold transition ${
                    newOrderKind === 'estandar'
                      ? 'bg-white text-emerald-800 shadow-2xs'
                      : 'text-slate-600'
                  }`}
                >
                  Estándar / Stock (Sin mín.)
                </button>
              </div>
            )}

            <div className="space-y-3.5 text-sm">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Nombre del trabajo *
                </label>
                <input
                  type="text"
                  required
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="Ej: Letrero acrílico 60x30"
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Cliente</label>
                  <input
                    type="text"
                    list="new-order-clients"
                    value={newClientName}
                    onChange={(e) => {
                      setNewClientName(e.target.value);
                      const c = clients.find((cl) => cl.name === e.target.value);
                      if (c) {
                        setSelectedClientId(c.id);
                        setNewClientPhone(c.phone);
                      } else {
                        setSelectedClientId('');
                      }
                    }}
                    placeholder="Nombre"
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-sm"
                  />
                  <datalist id="new-order-clients">
                    {clients.slice(0, 50).map((c) => (
                      <option key={c.id} value={c.name} />
                    ))}
                  </datalist>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">WhatsApp</label>
                  <input
                    type="text"
                    value={newClientPhone}
                    onChange={(e) => setNewClientPhone(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-sm font-mono"
                  />
                </div>
              </div>

              {/* Clean Final Sale Price + Deposit + Payment Method */}
              <div className="space-y-3 p-4 rounded-2xl bg-slate-50 border border-slate-200">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">
                      Precio de venta ({settings.currencySymbol})
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="1000"
                      value={newTotal}
                      onChange={(e) => {
                        const val = Math.max(0, parseFloat(e.target.value) || 0);
                        setNewTotal(val);
                        setNewDeposit(val > 0 ? Math.round(val * 0.5) : 0);
                      }}
                      className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2.5 text-base font-mono font-bold tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">
                      Anticipo ({settings.currencySymbol}){isMostrador && newTotal > 0 ? ' · Mín. 50%' : ''}
                    </label>
                    <input
                      type="number"
                      min={isMostrador && newTotal > 0 ? Math.ceil(newTotal * 0.5) : 0}
                      max={newTotal}
                      step="1000"
                      value={newDeposit}
                      onChange={(e) => setNewDeposit(Math.max(0, parseFloat(e.target.value) || 0))}
                      className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2.5 text-base font-mono font-bold tabular-nums"
                    />
                    {isMostrador && newTotal > 0 && newDeposit < Math.ceil(newTotal * 0.5) && (
                      <p className="mt-1 text-[11px] font-bold text-amber-700">
                        Mín. 50%: {settings.currencySymbol} {Math.ceil(newTotal * 0.5).toLocaleString('es-CO')}
                      </p>
                    )}
                  </div>
                </div>

                {newDeposit > 0 && (
                  <div className="space-y-2 pt-2 border-t border-slate-200/80 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <label className="font-semibold text-slate-600">Medio de pago del anticipo</label>
                      <select
                        value={newDepositMethod}
                        onChange={(e) => setNewDepositMethod(e.target.value as PaymentMethod)}
                        className="bg-white border border-slate-200 rounded-xl px-3 py-1.5 font-semibold text-slate-800"
                      >
                        <option value="efectivo">Efectivo</option>
                        <option value="nequi_daviplata">Nequi / Daviplata</option>
                        <option value="transferencia">Transferencia</option>
                        <option value="consignacion">Consignación</option>
                        <option value="tarjeta">Tarjeta</option>
                      </select>
                    </div>

                    {(newDepositMethod === 'nequi_daviplata' ||
                      newDepositMethod === 'transferencia' ||
                      newDepositMethod === 'consignacion') && (
                      <div className="flex flex-wrap items-center gap-2 rounded-xl bg-white border border-amber-300 p-2.5">
                        <input
                          type="text"
                          value={newDepositRef}
                          onChange={(e) => setNewDepositRef(e.target.value)}
                          placeholder="Nº referencia (mín. 4 car.) o foto *"
                          className="flex-1 min-w-[150px] bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 font-mono text-xs"
                        />
                        <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-amber-50 border border-amber-300 text-amber-900 font-bold cursor-pointer hover:bg-amber-100">
                          <Receipt className="w-3.5 h-3.5" />
                          <span>{newDepositReceipt ? 'Comprobante ✓' : 'Adjuntar foto'}</span>
                          <input
                            type="file"
                            accept="image/*"
                            className="hidden"
                            onChange={async (e) => {
                              const file = e.target.files?.[0];
                              if (!file) return;
                              try {
                                const url = await compressImageFile(file, 800, 0.60);
                                setNewDepositReceipt({ url, name: file.name || 'anticipo.jpg' });
                              } catch {
                                showToast('No se pudo procesar la foto del comprobante.', 'error');
                              }
                              e.target.value = '';
                            }}
                          />
                        </label>
                      </div>
                    )}
                  </div>
                )}
                {newOrderCustomBelowMin && (
                  <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 space-y-2 text-xs text-amber-950">
                    <div className="font-bold flex items-start gap-1.5 leading-snug">
                      <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                      <span>{buildLowCustomQuoteAlertMessage(safeNewOrderTotal)}</span>
                    </div>
                    <p className="text-[11px] text-amber-900 leading-relaxed">
                      {buildLowCustomQuoteWhatsAppScript(safeNewOrderTotal, newOrderSuggestedUnits)}
                    </p>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          const unit = Math.max(500, safeNewOrderTotal / Math.max(1, newQty));
                          const nextTotal = Math.round(unit * newOrderSuggestedUnits);
                          setNewQty(newOrderSuggestedUnits);
                          setNewTotal(nextTotal);
                          setNewDeposit(Math.round(nextTotal * 0.5));
                        }}
                        className="rounded-lg bg-amber-700 hover:bg-amber-800 text-white px-2.5 py-1 text-[11px] font-bold"
                      >
                        Ajustar a {newOrderSuggestedUnits} uds
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await navigator.clipboard.writeText(
                              buildLowCustomQuoteWhatsAppScript(
                                safeNewOrderTotal,
                                newOrderSuggestedUnits
                              )
                            );
                            setCopiedLowOrderScript(true);
                            setTimeout(() => setCopiedLowOrderScript(false), 2000);
                          } catch {
                            showToast('Copia el mensaje sugerido manualmente.', 'info');
                          }
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-amber-300 bg-white px-2.5 py-1 text-[11px] font-bold text-amber-950"
                      >
                        <Copy className="w-3 h-3" />
                        <span>{copiedLowOrderScript ? '¡Copiado!' : 'Copiar'}</span>
                      </button>
                      <a
                        href={`https://wa.me/${newClientPhone.replace(/\D/g, '')}?text=${encodeURIComponent(
                          buildLowCustomQuoteWhatsAppScript(
                            safeNewOrderTotal,
                            newOrderSuggestedUnits
                          )
                        )}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white px-2.5 py-1 text-[11px] font-bold"
                      >
                        <MessageCircle className="w-3 h-3" />
                        <span>WhatsApp</span>
                      </a>
                    </div>
                  </div>
                )}
              </div>

              {/* Optional Collapsible Quick Calculator (Hides raw formulas, outputs ONLY final sale price) */}
              {newNegocio === 'sj_creative' && (
                <details className="group rounded-2xl border border-slate-200">
                  <summary className="px-4 py-3 text-xs font-semibold text-slate-600 cursor-pointer flex items-center justify-between list-none">
                    <span>Calcular precio por medidas</span>
                    <ChevronDown className="w-4 h-4 text-slate-400 group-open:rotate-180 transition-transform" />
                  </summary>
                  <div className="px-4 pb-4 pt-2 border-t border-slate-100 space-y-3 text-xs">
                    <select
                      value={quickMatKey}
                      onChange={(e) => setQuickMatKey(e.target.value as SjMaterialKey)}
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2"
                    >
                      {LISTA_MATERIALES_SJ.map((m) => (
                        <option key={m.key} value={m.key}>
                          {m.nombre}
                        </option>
                      ))}
                    </select>
                    <div className="grid grid-cols-3 gap-2 font-mono">
                      <div>
                        <label className="block font-sans text-[11px] text-slate-500 mb-1">Largo cm</label>
                        <input
                          type="number"
                          value={quickLargoCm}
                          onChange={(e) => setQuickLargoCm(parseFloat(e.target.value) || 0)}
                          className="w-full bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-1.5"
                        />
                      </div>
                      <div>
                        <label className="block font-sans text-[11px] text-slate-500 mb-1">Ancho cm</label>
                        <input
                          type="number"
                          value={quickAnchoCm}
                          onChange={(e) => setQuickAnchoCm(parseFloat(e.target.value) || 0)}
                          className="w-full bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-1.5"
                        />
                      </div>
                      <div>
                        <label className="block font-sans text-[11px] text-slate-500 mb-1">Min láser</label>
                        <input
                          type="number"
                          value={quickMinLaser}
                          onChange={(e) => setQuickMinLaser(parseFloat(e.target.value) || 0)}
                          className="w-full bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-1.5"
                        />
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        const split = splitDepositAndBalance(quickCalcResult.totalCobrar, 50);
                        setNewTotal(split.total);
                        setNewDeposit(split.deposit);
                        setNewMaterialSpecs(`${BASE_DATOS_MATERIALES[quickMatKey].nombre} (${quickLargoCm}×${quickAnchoCm} cm)`);
                      }}
                      className="w-full py-2.5 bg-slate-900 hover:bg-slate-800 text-white font-bold rounded-xl font-mono tabular-nums"
                    >
                      Usar precio calculado: {settings.currencySymbol}{' '}
                      {quickCalcResult.totalCobrar.toLocaleString('es-CO')}
                    </button>
                  </div>
                </details>
              )}

              {/* Optional Collapsible Extra Fields */}
              <details className="group rounded-2xl border border-slate-200">
                <summary className="px-4 py-3 text-xs font-semibold text-slate-600 cursor-pointer flex items-center justify-between list-none">
                  <span>Foto, fecha de entrega y detalles</span>
                  <ChevronDown className="w-4 h-4 text-slate-400 group-open:rotate-180 transition-transform" />
                </summary>
                <div className="px-4 pb-4 pt-2 border-t border-slate-100 space-y-3 text-xs">
                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="block font-semibold text-slate-500 mb-1">Entrega</label>
                      <input
                        type="date"
                        value={newPromiseDate}
                        onChange={(e) => setNewPromiseDate(e.target.value)}
                        className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 font-mono"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-500 mb-1">Cantidad</label>
                      <input
                        type="number"
                        min="1"
                        value={newQty}
                        onChange={(e) => setNewQty(parseInt(e.target.value, 10) || 1)}
                        className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 font-mono"
                      />
                    </div>
                  </div>

                  <input
                    type="text"
                    value={newMaterialSpecs}
                    onChange={(e) => setNewMaterialSpecs(e.target.value)}
                    placeholder="Material (ej: MDF 3mm)"
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2"
                  />

                  <textarea
                    rows={2}
                    value={newDescription}
                    onChange={(e) => setNewDescription(e.target.value)}
                    placeholder="Notas o medidas adicionales"
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5"
                  />

                  <div className="flex flex-wrap items-center gap-2">
                    <label className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold rounded-xl cursor-pointer inline-flex items-center gap-1.5">
                      <Upload className="w-3.5 h-3.5" />
                      <span>{uploadingPhoto ? 'Subiendo...' : 'Adjuntar foto'}</span>
                      <input
                        type="file"
                        accept="image/*"
                        multiple
                        disabled={uploadingPhoto || newPhotos.length >= 3}
                        onChange={handlePhotoUpload}
                        className="hidden"
                      />
                    </label>
                    {newPhotos.map((ph) => (
                      <div key={ph.id} className="relative w-11 h-11 rounded-xl overflow-hidden border border-slate-200">
                        <img src={ph.url} alt={ph.name} referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                        <button
                          type="button"
                          onClick={() => setNewPhotos((prev) => prev.filter((x) => x.id !== ph.id))}
                          className="absolute top-0 right-0 bg-slate-900/75 text-white p-0.5"
                        >
                          <X className="w-2.5 h-2.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              </details>
            </div>

            </div>

            <div className="shrink-0 border-t border-slate-100 bg-white px-6 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setShowNewModal(false)}
                className="px-4 py-2.5 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={isCreatingOrder || uploadingPhoto || newOrderCustomBelowMin}
                className="px-6 py-2.5 bg-[#179BAE] hover:bg-[#138495] disabled:opacity-60 disabled:cursor-not-allowed text-white font-bold text-sm rounded-xl"
              >
                {isCreatingOrder
                  ? 'Creando pedido...'
                  : newOrderCustomBelowMin
                    ? 'Personalizado < $10.000 bloqueado'
                    : 'Crear pedido'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Fullscreen Photo Preview */}
      {previewPhotoUrl && (
        <div
          onClick={() => setPreviewPhotoUrl(null)}
          className="fixed inset-0 z-50 bg-slate-950/90 flex items-center justify-center p-4"
        >
          <button
            type="button"
            onClick={() => setPreviewPhotoUrl(null)}
            className="absolute top-4 right-4 p-2.5 rounded-full bg-white/15 text-white"
            aria-label="Cerrar"
          >
            <X className="w-5 h-5" />
          </button>
          <img
            src={previewPhotoUrl}
            alt="Referencia"
            referrerPolicy="no-referrer"
            className="max-w-full max-h-[85vh] rounded-2xl object-contain"
          />
        </div>
      )}
    </div>
  );
};
