import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ClipboardCheck,
  Clock,
  Cpu,
  DollarSign,
  Eye,
  Hammer,
  Send,
  ShieldAlert,
  TrendingDown,
  Wallet,
  X,
  XCircle,
  ArrowLeftRight,
  Lock,
  Percent,
  Save,
  SlidersHorizontal,
  Target,
} from 'lucide-react';
import { useWorkshop } from '../context/WorkshopContext';
import { PaymentMethod, SjFixedCostsConfig, WorkOrderStatus } from '../types';
import { MainNavTab } from './Sidebar';
import { computeAccountingSummary } from '../lib/finance/accountingSummary';
import {
  BASE_DATOS_MATERIALES,
  MaterialPricingOverrides,
  SjMaterialKey,
  computeSjFixedCostSummary,
  formatMinuteRateCOP,
  getEffectiveSjFixedCosts,
  saveMaterialPricingOverrides,
} from '../lib/pricing/sjCalculator';
import { getColombiaDateIso } from '../lib/dateColombia';

interface OwnerHubViewProps {
  onNavigateTab: (tab: MainNavTab) => void;
}

const fmtCOP = (n: number) =>
  new Intl.NumberFormat('es-CO', {
    style: 'currency',
    currency: 'COP',
    maximumFractionDigits: 0,
  }).format(Math.round(n || 0));

const STAGE_NEXT: Partial<Record<WorkOrderStatus, { next: WorkOrderStatus; label: string }>> = {
  pendiente_delegacion: { next: 'despiece_manual', label: 'Iniciar Despiece' },
  en_cola: { next: 'despiece_manual', label: 'Iniciar Despiece' },
  anticipo_recibido: { next: 'despiece_manual', label: 'Iniciar Despiece' },
  esperando_material: { next: 'despiece_manual', label: 'Material Listo → Despiece' },
  despiece_manual: { next: 'carpinteria_ensamble', label: 'Pasar a Ensamble' },
  mecanizado: { next: 'carpinteria_ensamble', label: 'Pasar a Ensamble' },
  carpinteria_ensamble: { next: 'acabados', label: 'Pasar a Acabados' },
  acabados: { next: 'listo_entrega', label: 'Marcar Listo' },
  listo_entrega: { next: 'entregado', label: 'Marcar Entregado' },
};

export const OwnerHubView: React.FC<OwnerHubViewProps> = ({ onNavigateTab }) => {
  const {
    settings,
    updateSettings,
    workOrders,
    transactions,
    materials,
    offcuts,
    ruijieMachine,
    approvalRequests,
    interCompanyEntries,
    reconcileInterCompanyEntry,
    blindCashCloses,
    scrapReports,
    weeklyScrapPercent,
    resolveApprovalRequest,
    recordManagementWithdrawal,
    sendInternalLaserOrderFromArtesano,
    updateOrderInline,
  } = useWorkshop();

  const [activeHubTab, setActiveHubTab] = useState<'artesano' | 'supervision_sj'>('artesano');
  const [fixedDraft, setFixedDraft] = useState<SjFixedCostsConfig>(() =>
    getEffectiveSjFixedCosts(settings.sjFixedCosts)
  );
  const [materialOverridesDraft, setMaterialOverridesDraft] = useState<MaterialPricingOverrides>(
    () => ((settings.materialPricingOverrides as MaterialPricingOverrides) || {})
  );
  const [savingFixed, setSavingFixed] = useState(false);

  React.useEffect(() => {
    setFixedDraft(getEffectiveSjFixedCosts(settings.sjFixedCosts));
  }, [settings.sjFixedCosts]);

  React.useEffect(() => {
    setMaterialOverridesDraft(
      (settings.materialPricingOverrides as MaterialPricingOverrides) || {}
    );
  }, [settings.materialPricingOverrides]);

  // Modal: Enviar orden interna a Láser SJ desde El Artesano
  const [showInternalLaserModal, setShowInternalLaserModal] = useState(false);
  const [laserTitle, setLaserTitle] = useState('');
  const [laserMaterial, setLaserMaterial] = useState('Acrílico 3mm Dorado / Espejo');
  const [laserQty, setLaserQty] = useState(1);
  const [laserDate, setLaserDate] = useState(() => getColombiaDateIso());
  const [laserDesc, setLaserDesc] = useState('');

  // Modal: Retiro de Gerencia (SJ) auditado
  const [showWithdrawalModal, setShowWithdrawalModal] = useState(false);
  const [withdrawAmount, setWithdrawAmount] = useState('');
  const [withdrawReason, setWithdrawReason] = useState('');
  const [withdrawMethod, setWithdrawMethod] = useState<PaymentMethod>('efectivo');

  const todayIso = getColombiaDateIso();
  const monthPrefix = todayIso.slice(0, 7);

  // --- El Artesano Data ---
  const artesanoOrders = useMemo(
    () => workOrders.filter((o) => o.negocioResponsable === 'el_artesano'),
    [workOrders]
  );

  const artesanoKanban = useMemo(() => {
    const pendiente = artesanoOrders.filter((o) =>
      ['pendiente_delegacion', 'en_cola', 'anticipo_recibido', 'esperando_material'].includes(
        o.status
      )
    );
    const proceso = artesanoOrders.filter((o) =>
      ['preparacion_dxf', 'despiece_manual', 'mecanizado', 'carpinteria_ensamble', 'acabados'].includes(
        o.status
      )
    );
    const listo = artesanoOrders.filter((o) => o.status === 'listo_entrega');
    return { pendiente, proceso, listo };
  }, [artesanoOrders]);

  const accounting = useMemo(
    () => computeAccountingSummary(transactions, workOrders),
    [transactions, workOrders]
  );

  const artesanoBalancePending = accounting.pendingArt;
  const artesanoMonthIncome = accounting.monthIncomeArt;

  // --- Supervisión Almacén SJ (Estricto Modo Solo Lectura · Fuente Única de Verdad) ---
  const sjCashSummary = useMemo(() => {
    const sjToday = transactions.filter(
      (t) => t.ledger === 'sj_creative' && (t.date || '').slice(0, 10) === accounting.todayIso
    );

    const todayCash = sjToday
      .filter((t) => t.type === 'ingreso_venta' && t.paymentMethod === 'efectivo')
      .reduce((s, t) => s + t.amount, 0);
    const todayDigital = sjToday
      .filter((t) => t.type === 'ingreso_venta' && t.paymentMethod !== 'efectivo')
      .reduce((s, t) => s + t.amount, 0);
    const todayWithdrawals = sjToday
      .filter((t) => t.type === 'retiro_gerencia' && t.paymentMethod === 'efectivo')
      .reduce((s, t) => s + t.amount, 0);
    const todayCashExpenses = sjToday
      .filter(
        (t) =>
          (t.type === 'gasto_operativo' || t.type === 'compra_proveedor') &&
          t.paymentMethod === 'efectivo'
      )
      .reduce((s, t) => s + t.amount, 0);

    const recentWithdrawals = transactions
      .filter((t) => t.ledger === 'sj_creative' && t.type === 'retiro_gerencia')
      .slice(0, 5);

    return {
      todayCash,
      todayDigital,
      todayTotal: todayCash + todayDigital,
      todayWithdrawals,
      expectedDrawerCash: Math.max(0, todayCash - todayWithdrawals - todayCashExpenses),
      monthIncome: accounting.monthIncomeSJ,
      monthWithdrawals: accounting.monthWithdrawalsTotal,
      sjReceivables: accounting.pendingSJ,
      recentWithdrawals,
    };
  }, [transactions, accounting]);

  const sjQueueSummary = useMemo(() => {
    const active = workOrders.filter(
      (o) => o.negocioResponsable === 'sj_creative' && o.status !== 'entregado'
    );
    const enCola = active.filter((o) =>
      ['pendiente_delegacion', 'en_cola', 'anticipo_recibido', 'esperando_material', 'preparacion_dxf'].includes(
        o.status
      )
    );
    const enMaquina = active.filter((o) =>
      ['mecanizado', 'acabados'].includes(o.status)
    );
    const listos = active.filter((o) => o.status === 'listo_entrega');

    const sorted = [...active].sort((a, b) => a.promiseDate.localeCompare(b.promiseDate));
    return { enCola, enMaquina, listos, active: sorted };
  }, [workOrders]);

  const sjLowStockSheets = useMemo(
    () =>
      materials.filter(
        (m) => m.negocioId === 'sj_creative' && (m.stockQty < 2 || m.stockQty <= m.minStockAlert)
      ),
    [materials]
  );

  const sjSheetsCount = useMemo(
    () => materials.filter((m) => m.negocioId === 'sj_creative'),
    [materials]
  );

  const sjAvailableOffcuts = useMemo(
    () => offcuts.filter((o) => o.negocioId === 'sj_creative' && o.status === 'disponible'),
    [offcuts]
  );

  const pendingApprovals = useMemo(
    () => approvalRequests.filter((r) => r.status === 'pendiente'),
    [approvalRequests]
  );

  const resolvedApprovals = useMemo(
    () => approvalRequests.filter((r) => r.status !== 'pendiente').slice(0, 6),
    [approvalRequests]
  );

  // Desgaste Ponderado del Tubo CO2: Minutos reales * (% Potencia promedio / 100)
  const maintenanceMinutes =
    ruijieMachine.weightedMaintenanceMinutes ?? ruijieMachine.maintenanceCycleMinutes ?? 0;
  const maintenanceHours = +(maintenanceMinutes / 60).toFixed(1);
  const maintenancePct = Math.min(100, Math.round((maintenanceMinutes / 900) * 100));
  const maintenanceOverdue = maintenanceMinutes >= 900;

  // Margen Neto Real y Base de Comisiones (Solo Dueño 4444 / Admin 9999)
  const netMarginAnalytics = useMemo(() => {
    const sjOrders = workOrders.filter((o) => o.negocioResponsable === 'sj_creative');
    const totalScrapCost = scrapReports.reduce((sum, r) => sum + (r.estimatedCostCop || 0), 0);
    const weeklyScrapCount = scrapReports.filter((r) => {
      const diffDays = (Date.now() - new Date(r.reportedAtIso).getTime()) / 86400000;
      return diffDays <= 7;
    }).length;

    let grossSales = 0;
    let collectedTotal = 0;
    let totalMaterialCost = 0;

    const perOrderRows = sjOrders.map((o) => {
      const gross = o.totalAmount || 0;
      const collected = Math.min(gross, o.depositPaid || 0);
      const matUsed = o.laserDetails?.materialIdUsed
        ? materials.find((m) => m.id === o.laserDetails?.materialIdUsed)
        : undefined;
      const matCost =
        matUsed && o.laserDetails?.sheetsUsed
          ? Math.round(matUsed.unitCost * o.laserDetails.sheetsUsed)
          : Math.round(collected * 0.28);
      const netCollectedProfit = Math.max(0, collected - matCost);
      const marginPct = collected > 0 ? Math.round((netCollectedProfit / collected) * 100) : 0;

      grossSales += gross;
      collectedTotal += collected;
      totalMaterialCost += matCost;

      return {
        id: o.id,
        orderNumber: o.orderNumber,
        title: o.title,
        clientName: o.clientName,
        gross,
        collected,
        matCost,
        netCollectedProfit,
        marginPct,
      };
    });

    const netCollectedUtility = Math.max(
      0,
      collectedTotal - totalMaterialCost - totalScrapCost
    );
    const overallMarginPct =
      collectedTotal > 0 ? Math.round((netCollectedUtility / collectedTotal) * 100) : 0;

    const pendingInterCompany = interCompanyEntries.filter((e) => e.status === 'pendiente');
    const pendingInterCompanyAmount = pendingInterCompany.reduce(
      (sum, e) => sum + e.totalTransferRate,
      0
    );

    return {
      grossSales,
      collectedTotal,
      totalMaterialCost,
      totalScrapCost,
      weeklyScrapCount,
      netCollectedUtility,
      overallMarginPct,
      topOrders: perOrderRows.filter((r) => r.collected > 0).slice(0, 5),
      pendingInterCompany,
      pendingInterCompanyAmount,
      latestBlindClose: blindCashCloses[0] || null,
    };
  }, [workOrders, materials, scrapReports, interCompanyEntries, blindCashCloses]);

  // Monitor de Punto de Equilibrio Mensual (SJ Creative)
  const fixedCostSummary = useMemo(
    () => computeSjFixedCostSummary(settings.sjFixedCosts),
    [settings.sjFixedCosts]
  );

  const draftFixedSummary = useMemo(
    () => computeSjFixedCostSummary(fixedDraft),
    [fixedDraft]
  );

  const breakEvenAnalytics = useMemo(() => {
    const now = new Date();
    const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
    const remainingDays = Math.max(1, daysInMonth - now.getDate() + 1);

    const monthSalesSJ = accounting.monthIncomeSJ;
    const monthSjOrders = workOrders.filter(
      (o) =>
        o.negocioResponsable === 'sj_creative' &&
        ((o.createdAt || '').startsWith(monthPrefix) || (o.completedAt || '').startsWith(monthPrefix))
    );

    const loggedMatCost = monthSjOrders.reduce((sum, o) => {
      const matUsed = o.laserDetails?.materialIdUsed
        ? materials.find((m) => m.id === o.laserDetails?.materialIdUsed)
        : undefined;
      if (matUsed && o.laserDetails?.sheetsUsed) {
        return sum + Math.round(matUsed.unitCost * o.laserDetails.sheetsUsed);
      }
      return sum + Math.round(Math.min(o.totalAmount || 0, o.depositPaid || 0) * 0.28);
    }, 0);

    const monthMaterialCost =
      monthSjOrders.length > 0
        ? Math.min(monthSalesSJ, loggedMatCost)
        : Math.round(monthSalesSJ * 0.28);

    const monthScrapCost = scrapReports
      .filter((r) => (r.reportedAtIso || '').startsWith(monthPrefix))
      .reduce((sum, r) => sum + (r.estimatedCostCop || 0), 0);

    const realContribution = Math.max(0, monthSalesSJ - monthMaterialCost - monthScrapCost);
    const fixedMonthly = fixedCostSummary.totalFixedMonthly;
    const pctReached =
      fixedMonthly > 0 ? Math.min(100, Math.round((realContribution / fixedMonthly) * 100)) : 100;
    const reached = realContribution >= fixedMonthly;
    const missingContribution = Math.max(0, fixedMonthly - realContribution);
    const surplusNetProfit = Math.max(0, realContribution - fixedMonthly);

    const effectiveContributionRatio =
      monthSalesSJ > 0 ? Math.max(0.4, Math.min(0.85, realContribution / monthSalesSJ)) : 0.72;
    const missingSalesEstimate =
      missingContribution > 0
        ? Math.ceil(missingContribution / effectiveContributionRatio / 500) * 500
        : 0;
    const suggestedDailySales =
      missingSalesEstimate > 0
        ? Math.ceil(missingSalesEstimate / remainingDays / 500) * 500
        : 0;

    return {
      monthSalesSJ,
      monthMaterialCost,
      monthScrapCost,
      realContribution,
      fixedMonthly,
      pctReached,
      reached,
      missingContribution,
      missingSalesEstimate,
      surplusNetProfit,
      remainingDays,
      suggestedDailySales,
    };
  }, [accounting.monthIncomeSJ, workOrders, materials, scrapReports, monthPrefix, fixedCostSummary.totalFixedMonthly]);

  const handleSaveFixedCosts = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingFixed(true);
    try {
      saveMaterialPricingOverrides(materialOverridesDraft);
      await updateSettings({
        sjFixedCosts: fixedDraft,
        materialPricingOverrides: materialOverridesDraft,
      });
    } finally {
      setSavingFixed(false);
    }
  };

  const handleSendInternalLaser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!laserTitle.trim()) return;
    await sendInternalLaserOrderFromArtesano({
      title: laserTitle.trim(),
      materialSpecs: laserMaterial,
      description: laserDesc.trim() || 'Solicitud interna de carpintería Taller El Artesano',
      quantity: Math.max(1, laserQty),
      promiseDate: laserDate,
    });
    setLaserTitle('');
    setLaserDesc('');
    setLaserQty(1);
    setShowInternalLaserModal(false);
  };

  const handleRecordWithdrawal = async (e: React.FormEvent) => {
    e.preventDefault();
    const numeric = Number(withdrawAmount);
    if (!Number.isFinite(numeric) || numeric <= 0) return;
    if (!withdrawReason.trim()) return;
    await recordManagementWithdrawal({
      amount: numeric,
      reason: withdrawReason.trim(),
      paymentMethod: withdrawMethod,
    });
    setWithdrawAmount('');
    setWithdrawReason('');
    setShowWithdrawalModal(false);
  };

  return (
    <div className="space-y-5">
      {/* Compact Header & Dual Switcher */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight truncate">
            Centro de Dirección · Dueño
          </h1>
          <p className="text-xs text-slate-500 truncate">
            Taller El Artesano (operación) · Almacén SJ (supervisión)
          </p>
        </div>

        <div className="grid grid-cols-2 sm:inline-flex rounded-2xl bg-slate-100 p-1 border border-slate-200 w-full sm:w-auto shrink-0">
          <button
            type="button"
            onClick={() => setActiveHubTab('artesano')}
            className={`min-h-[40px] px-3 sm:px-4 py-2 rounded-xl text-xs font-extrabold inline-flex items-center justify-center gap-1.5 transition whitespace-nowrap ${
              activeHubTab === 'artesano'
                ? 'bg-white text-slate-900 shadow-xs border border-amber-200'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Hammer className="w-3.5 h-3.5 text-[#A67744] shrink-0" />
            <span>El Artesano</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveHubTab('supervision_sj')}
            className={`min-h-[40px] px-3 sm:px-4 py-2 rounded-xl text-xs font-extrabold inline-flex items-center justify-center gap-1.5 transition whitespace-nowrap ${
              activeHubTab === 'supervision_sj'
                ? 'bg-white text-[#0E5D6D] shadow-xs border border-[#BDE0E8]'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Eye className="w-3.5 h-3.5 text-[#179BAE] shrink-0" />
            <span>Supervisión SJ</span>
            {pendingApprovals.length > 0 && (
              <span className="rounded-full bg-rose-600 text-white px-1.5 py-0.5 text-[10px] font-extrabold tabular-nums">
                {pendingApprovals.length}
              </span>
            )}
          </button>
        </div>
      </div>

      {/* ================================================================= */}
      {/* PESTAÑA A — MI TALLER (EL ARTESANO) · CONTROL TOTAL               */}
      {/* ================================================================= */}
      {activeHubTab === 'artesano' && (
        <div className="space-y-5">
          {/* KPI Strip El Artesano */}
          <div className="grid grid-cols-2 lg:grid-cols-3 gap-3">
            <div className="rounded-2xl bg-white border border-[#E2ECEF] p-3.5 sm:p-4 shadow-2xs">
              <div className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wide text-slate-400">
                Ingresos Mes
              </div>
              <div className="mt-1 text-lg sm:text-2xl font-extrabold text-slate-900 tabular-nums truncate">
                {fmtCOP(artesanoMonthIncome)}
              </div>
              <div className="mt-0.5 text-[11px] text-emerald-700 font-semibold truncate">
                El Artesano
              </div>
            </div>

            <div className="rounded-2xl bg-white border border-[#E2ECEF] p-3.5 sm:p-4 shadow-2xs">
              <div className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wide text-slate-400">
                Por Cobrar
              </div>
              <div className="mt-1 text-lg sm:text-2xl font-extrabold text-amber-700 tabular-nums truncate">
                {fmtCOP(artesanoBalancePending)}
              </div>
              <div className="mt-0.5 text-[11px] text-slate-500 font-medium truncate">
                {artesanoOrders.filter((o) => o.status !== 'entregado').length} obras activas
              </div>
            </div>

            <div className="col-span-2 lg:col-span-1 rounded-2xl bg-gradient-to-br from-slate-900 to-[#0E4A56] text-white p-3.5 sm:p-4 shadow-sm flex flex-col justify-between gap-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-[11px] font-bold uppercase tracking-wide text-[#F3D9BA]">
                    Puente Interno → Láser SJ
                  </div>
                  <p className="text-[11px] text-slate-200 mt-0.5 truncate">
                    Solicita placas o logos directo a cola Ruijie 1390.
                  </p>
                </div>
                <Cpu className="w-5 h-5 text-[#67D5E8] shrink-0" />
              </div>
              <button
                type="button"
                onClick={() => setShowInternalLaserModal(true)}
                className="w-full min-h-[40px] rounded-xl bg-[#229BB1] hover:bg-[#179BAE] px-3.5 py-2 text-xs font-extrabold text-white inline-flex items-center justify-center gap-2 transition"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Enviar orden interna a Láser SJ</span>
              </button>
            </div>
          </div>

          {/* Interactive Kanban — Taller El Artesano */}
          <div className="rounded-2xl bg-white border border-[#E2ECEF] p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-extrabold text-slate-900">
                Tablero Activo · Taller El Artesano
              </h2>
              <button
                type="button"
                onClick={() => onNavigateTab('daily_orders')}
                className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
              >
                Ver todas las órdenes
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {[
                {
                  title: 'Pendiente / Visita',
                  accent: 'border-amber-200 bg-amber-50/40',
                  badge: 'bg-amber-100 text-amber-800',
                  items: artesanoKanban.pendiente,
                },
                {
                  title: 'En Corte y Armado',
                  accent: 'border-cyan-200 bg-cyan-50/40',
                  badge: 'bg-cyan-100 text-cyan-800',
                  items: artesanoKanban.proceso,
                },
                {
                  title: 'Listo para Instalación',
                  accent: 'border-emerald-200 bg-emerald-50/40',
                  badge: 'bg-emerald-100 text-emerald-800',
                  items: artesanoKanban.listo,
                },
              ].map((col) => (
                <div key={col.title} className={`rounded-2xl border p-3.5 space-y-2.5 ${col.accent}`}>
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-extrabold text-slate-800">{col.title}</span>
                    <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${col.badge}`}>
                      {col.items.length}
                    </span>
                  </div>

                  {col.items.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-slate-200 bg-white/70 p-4 text-center text-[11px] text-slate-400">
                      Sin proyectos en esta etapa
                    </div>
                  ) : (
                    col.items.map((order) => {
                      const nextAction = STAGE_NEXT[order.status];
                      return (
                        <div
                          key={order.id}
                          className="rounded-xl bg-white border border-slate-200 p-3 space-y-2 shadow-2xs"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="text-[10px] font-mono font-bold text-[#A67744]">
                                {order.orderNumber}
                              </div>
                              <div className="text-xs font-extrabold text-slate-900 truncate">
                                {order.title}
                              </div>
                              <div className="text-[11px] text-slate-500 truncate">
                                {order.clientName}
                              </div>
                            </div>
                            <span className="text-[11px] font-extrabold text-slate-900 tabular-nums shrink-0">
                              {fmtCOP(order.totalAmount)}
                            </span>
                          </div>
                          <div className="flex items-center justify-between text-[11px] text-slate-500">
                            <span>Entrega: {order.promiseDate}</span>
                            {order.balanceDue > 0 && (
                              <span className="font-bold text-amber-700 tabular-nums">
                                Saldo {fmtCOP(order.balanceDue)}
                              </span>
                            )}
                          </div>
                          {nextAction && (
                            <button
                              type="button"
                              onClick={() => updateOrderInline(order.id, { status: nextAction.next })}
                              className="w-full rounded-lg bg-slate-900 hover:bg-[#179BAE] text-white py-1.5 text-[11px] font-bold transition"
                            >
                              {nextAction.label}
                            </button>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* PESTAÑA B — SUPERVISIÓN ALMACÉN SJ (MODO SOLO LECTURA + APROB.)   */}
      {/* ================================================================= */}
      {activeHubTab === 'supervision_sj' && (
        <div className="space-y-4">
          {/* Compact 1-line Supervision Bar */}
          <div className="rounded-2xl border border-[#BDE0E8] bg-[#EAF6F9] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex items-center gap-2 text-xs text-[#0E5D6D] font-bold min-w-0">
              <Eye className="w-4 h-4 text-[#179BAE] shrink-0" />
              <span className="truncate">Supervisión SJ · Solo Lectura + Aprobaciones</span>
            </div>
            <button
              type="button"
              onClick={() => setShowWithdrawalModal(true)}
              className="min-h-[38px] rounded-xl bg-amber-600 hover:bg-amber-700 text-white px-3.5 py-2 text-xs font-extrabold inline-flex items-center gap-1.5 shadow-xs transition shrink-0"
            >
              <TrendingDown className="w-3.5 h-3.5" />
              <span>Retiro Gerencia (SJ)</span>
            </button>
          </div>

          {/* MONITOR DE PUNTO DE EQUILIBRIO DEL MES + BASE DE GASTOS FIJOS (SJ CREATIVE) */}
          <section className="rounded-2xl bg-white border border-[#E2ECEF] p-4 sm:p-5 space-y-4 shadow-2xs">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div
                  className={`h-9 w-9 rounded-xl flex items-center justify-center shrink-0 ${
                    breakEvenAnalytics.reached
                      ? 'bg-emerald-50 text-emerald-700'
                      : 'bg-[#EAF6F9] text-[#0E5D6D]'
                  }`}
                >
                  <Target className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h2 className="text-sm font-extrabold text-slate-900">
                    Punto de Equilibrio del Mes · SJ Creative
                  </h2>
                  <p className="text-[11px] text-slate-500">
                    Contribución real (Ventas − Material − Mermas) vs Gastos Fijos · Costo base{' '}
                    <strong className="font-mono text-[#0E5D6D] tabular-nums">
                      {formatMinuteRateCOP(fixedCostSummary.fixedCostPerMinute)}/min
                    </strong>
                    {(fixedCostSummary.config.laserMinuteRateCop ?? 0) > 0 && (
                      <span>
                        {' '}· Tarifa activa{' '}
                        <strong className="font-mono text-slate-900 tabular-nums">
                          {formatMinuteRateCOP(fixedCostSummary.config.laserMinuteRateCop || 0)}/min
                        </strong>
                      </span>
                    )}
                  </p>
                </div>
              </div>

              <span
                className={`rounded-xl px-3 py-1 text-xs font-extrabold font-mono tabular-nums shrink-0 ${
                  breakEvenAnalytics.reached
                    ? 'bg-emerald-100 text-emerald-800'
                    : 'bg-[#EAF6F9] text-[#0E5D6D]'
                }`}
              >
                {breakEvenAnalytics.pctReached}% cubierto
              </span>
            </div>

            {/* Visual Break-Even Progress Bar */}
            <div className="space-y-1.5">
              <div className="h-3 w-full rounded-full bg-slate-100 overflow-hidden border border-slate-200/70">
                <div
                  className={`h-full rounded-full transition-all duration-500 ${
                    breakEvenAnalytics.reached
                      ? 'bg-emerald-600'
                      : breakEvenAnalytics.pctReached >= 75
                        ? 'bg-[#229BB1]'
                        : 'bg-amber-500'
                  }`}
                  style={{ width: `${Math.max(2, breakEvenAnalytics.pctReached)}%` }}
                />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono tabular-nums text-slate-500">
                <span>
                  Contribución mes: <strong className="text-slate-900">{fmtCOP(breakEvenAnalytics.realContribution)}</strong>
                </span>
                <span>
                  Meta gastos fijos: <strong className="text-slate-900">{fmtCOP(breakEvenAnalytics.fixedMonthly)}</strong>
                </span>
              </div>
            </div>

            {/* 3 Clear KPIs */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div className="rounded-xl bg-[#F8FAFB] border border-[#E6EFF2] p-3">
                <div className="text-[10px] font-bold uppercase text-slate-400">
                  Recaudo Mes − Costos Directos
                </div>
                <div className="text-base font-extrabold text-slate-900 font-mono tabular-nums mt-0.5">
                  {fmtCOP(breakEvenAnalytics.realContribution)}
                </div>
                <div className="text-[10px] text-slate-500 mt-0.5 tabular-nums">
                  Ventas {fmtCOP(breakEvenAnalytics.monthSalesSJ)} · Mat/Merma −
                  {fmtCOP(breakEvenAnalytics.monthMaterialCost + breakEvenAnalytics.monthScrapCost)}
                </div>
              </div>

              <div
                className={`rounded-xl border p-3 ${
                  breakEvenAnalytics.reached
                    ? 'bg-emerald-50/70 border-emerald-200'
                    : 'bg-amber-50/70 border-amber-200'
                }`}
              >
                <div
                  className={`text-[10px] font-bold uppercase ${
                    breakEvenAnalytics.reached ? 'text-emerald-700' : 'text-amber-700'
                  }`}
                >
                  {breakEvenAnalytics.reached
                    ? 'Utilidad Neta Superada'
                    : 'Falta en Ventas para Equilibrio'}
                </div>
                <div
                  className={`text-base font-black font-mono tabular-nums mt-0.5 ${
                    breakEvenAnalytics.reached ? 'text-emerald-900' : 'text-amber-900'
                  }`}
                >
                  {breakEvenAnalytics.reached
                    ? `+${fmtCOP(breakEvenAnalytics.surplusNetProfit)}`
                    : fmtCOP(breakEvenAnalytics.missingSalesEstimate)}
                </div>
                <div className="text-[10px] opacity-80 mt-0.5 tabular-nums">
                  {breakEvenAnalytics.reached
                    ? 'Gastos fijos del mes 100% cubiertos'
                    : `Falta ${fmtCOP(breakEvenAnalytics.missingContribution)} en contribución`}
                </div>
              </div>

              <div className="rounded-xl bg-[#EAF6F9]/70 border border-[#BDE0E8] p-3">
                <div className="text-[10px] font-bold uppercase text-[#0E5D6D]">
                  Meta Diaria Sugerida ({breakEvenAnalytics.remainingDays} d)
                </div>
                <div className="text-base font-black text-[#0E5D6D] font-mono tabular-nums mt-0.5">
                  {breakEvenAnalytics.reached
                    ? 'Meta cumplida'
                    : `${fmtCOP(breakEvenAnalytics.suggestedDailySales)} / día`}
                </div>
                <div className="text-[10px] text-slate-600 mt-0.5">
                  {breakEvenAnalytics.reached
                    ? 'Cada venta suma utilidad neta directa'
                    : 'Para cerrar el mes en punto de equilibrio'}
                </div>
              </div>
            </div>

            {/* Editable Fixed Costs Base (Collapsible) */}
            <details className="group rounded-xl border border-slate-200 bg-slate-50/70 overflow-hidden">
              <summary className="px-3.5 py-2.5 cursor-pointer flex items-center justify-between gap-2 list-none hover:bg-slate-100/70 transition text-xs font-bold text-slate-700">
                <span className="inline-flex items-center gap-1.5">
                  <SlidersHorizontal className="w-3.5 h-3.5 text-[#229BB1]" />
                  <span>Editar Base de Gastos Fijos y Costo por Minuto (SJ)</span>
                </span>
                <ChevronDown className="w-4 h-4 text-slate-400 group-open:rotate-180 transition-transform" />
              </summary>

              <form
                onSubmit={handleSaveFixedCosts}
                className="p-3.5 pt-3 border-t border-slate-200 bg-white space-y-3 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 border border-slate-200 px-3 py-2">
                  <span className="font-sans text-[11px] font-bold text-slate-700">
                    Escenario de Nómina Activa:
                  </span>
                  <div className="inline-flex items-center p-0.5 rounded-lg bg-white border border-slate-200">
                    <button
                      type="button"
                      onClick={() =>
                        setFixedDraft((p) => ({
                          ...p,
                          payrollMode: 'actual',
                          payrollMonthly: p.payrollCurrentMonthly ?? p.payrollMonthly,
                        }))
                      }
                      className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition ${
                        fixedDraft.payrollMode !== 'legal'
                          ? 'bg-slate-900 text-white'
                          : 'text-slate-600'
                      }`}
                    >
                      Nómina Actual ({fmtCOP(fixedDraft.payrollCurrentMonthly ?? fixedDraft.payrollMonthly)})
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setFixedDraft((p) => ({
                          ...p,
                          payrollMode: 'legal',
                          payrollMonthly: p.payrollLegalMonthly ?? 2450000,
                        }))
                      }
                      className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition ${
                        fixedDraft.payrollMode === 'legal'
                          ? 'bg-[#0E5D6D] text-white'
                          : 'text-slate-600'
                      }`}
                    >
                      Meta Legal ({fmtCOP(fixedDraft.payrollLegalMonthly ?? 2450000)})
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 font-mono tabular-nums">
                  <div>
                    <label className="block font-sans text-[11px] font-semibold text-slate-600 mb-1">
                      Arriendo ($)
                    </label>
                    <input
                      type="number"
                      min={0}
                      step={50000}
                      value={fixedDraft.rentMonthly}
                      onChange={(e) =>
                        setFixedDraft((p) => ({ ...p, rentMonthly: Number(e.target.value) || 0 }))
                      }
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 text-slate-900"
                    />
                  </div>
                  <div>
                    <label className="block font-sans text-[11px] font-semibold text-slate-600 mb-1">
                      Servicios ($)
                    </label>
                    <input
                      type="number"
                      min={0}
                      step={10000}
                      value={fixedDraft.utilitiesMonthly}
                      onChange={(e) =>
                        setFixedDraft((p) => ({
                          ...p,
                          utilitiesMonthly: Number(e.target.value) || 0,
                        }))
                      }
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 text-slate-900"
                    />
                  </div>
                  <div>
                    <label className="block font-sans text-[11px] font-semibold text-slate-600 mb-1">
                      Impuestos I&amp;C ($)
                    </label>
                    <input
                      type="number"
                      min={0}
                      step={10000}
                      value={fixedDraft.taxesMonthly ?? 0}
                      onChange={(e) =>
                        setFixedDraft((p) => ({
                          ...p,
                          taxesMonthly: Number(e.target.value) || 0,
                        }))
                      }
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 text-slate-900"
                    />
                  </div>
                  <div>
                    <label className="block font-sans text-[11px] font-semibold text-slate-600 mb-1">
                      Nómina Activa ($)
                    </label>
                    <input
                      type="number"
                      min={0}
                      step={50000}
                      value={fixedDraft.payrollMonthly}
                      onChange={(e) => {
                        const val = Number(e.target.value) || 0;
                        setFixedDraft((p) => ({
                          ...p,
                          payrollMonthly: val,
                          ...(p.payrollMode === 'legal'
                            ? { payrollLegalMonthly: val }
                            : { payrollCurrentMonthly: val }),
                        }));
                      }}
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 text-slate-900"
                    />
                  </div>
                  <div>
                    <label className="block font-sans text-[11px] font-semibold text-slate-600 mb-1">
                      Mant. Láser CO₂ ($)
                    </label>
                    <input
                      type="number"
                      min={0}
                      step={20000}
                      value={fixedDraft.maintenanceTubeMonthly}
                      onChange={(e) =>
                        setFixedDraft((p) => ({
                          ...p,
                          maintenanceTubeMonthly: Number(e.target.value) || 0,
                        }))
                      }
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 text-slate-900"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 font-mono tabular-nums pt-1 border-t border-slate-100">
                  <div>
                    <label className="block font-sans text-[11px] font-semibold text-slate-600 mb-1">
                      Días labor./mes
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={31}
                      value={fixedDraft.workingDaysPerMonth ?? 26}
                      onChange={(e) => {
                        const d = Math.max(1, Number(e.target.value) || 26);
                        setFixedDraft((p) => ({
                          ...p,
                          workingDaysPerMonth: d,
                          productiveHoursMonthly: Number(
                            (d * (p.productiveLaserHoursPerDay ?? 4)).toFixed(2)
                          ),
                        }));
                      }}
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 text-slate-900"
                    />
                  </div>
                  <div>
                    <label className="block font-sans text-[11px] font-semibold text-slate-600 mb-1">
                      Horas láser/día
                    </label>
                    <input
                      type="number"
                      min={0.5}
                      max={16}
                      step={0.5}
                      value={fixedDraft.productiveLaserHoursPerDay ?? 4}
                      onChange={(e) => {
                        const h = Math.max(0.5, Number(e.target.value) || 4);
                        setFixedDraft((p) => ({
                          ...p,
                          productiveLaserHoursPerDay: h,
                          productiveHoursMonthly: Number(
                            ((p.workingDaysPerMonth ?? 26) * h).toFixed(2)
                          ),
                        }));
                      }}
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 text-slate-900"
                    />
                  </div>
                  <div>
                    <label className="block font-sans text-[11px] font-semibold text-slate-600 mb-1">
                      Alistam. Carril 2 ($)
                    </label>
                    <input
                      type="number"
                      min={0}
                      step={500}
                      value={fixedDraft.customSetupDesignFee ?? 0}
                      onChange={(e) =>
                        setFixedDraft((p) => ({
                          ...p,
                          customSetupDesignFee: Math.max(0, Number(e.target.value) || 0),
                        }))
                      }
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 text-slate-900"
                    />
                  </div>
                  <div>
                    <label className="block font-sans text-[11px] font-semibold text-slate-600 mb-1">
                      Margen Detal (%)
                    </label>
                    <input
                      type="number"
                      min={5}
                      max={200}
                      value={fixedDraft.targetMarginPercent}
                      onChange={(e) =>
                        setFixedDraft((p) => ({
                          ...p,
                          targetMarginPercent: Math.max(0, Number(e.target.value) || 0),
                        }))
                      }
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 text-slate-900"
                    />
                  </div>
                  <div className="col-span-2 sm:col-span-1">
                    <label className="block font-sans text-[11px] font-semibold text-slate-600 mb-1">
                      Umbral Personaliz. ($)
                    </label>
                    <input
                      type="number"
                      min={0}
                      step={500}
                      value={fixedDraft.minRetailFee}
                      onChange={(e) =>
                        setFixedDraft((p) => ({
                          ...p,
                          minRetailFee: Math.max(0, Number(e.target.value) || 0),
                        }))
                      }
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 text-slate-900"
                    />
                  </div>
                </div>

                {/* Tarifa configurable minuto láser (Base $609,78 hasta $800 COP/min) */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 items-end pt-2 border-t border-slate-100">
                  <div>
                    <label className="block font-sans text-[11px] font-semibold text-slate-600 mb-1">
                      Tarifa Minuto Láser ($ · 0 = Auto Base)
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={1500}
                      step={10}
                      value={fixedDraft.laserMinuteRateCop ?? 0}
                      onChange={(e) =>
                        setFixedDraft((p) => ({
                          ...p,
                          laserMinuteRateCop: Math.max(0, Number(e.target.value) || 0),
                        }))
                      }
                      className="w-full rounded-xl border border-[#BDE0E8] bg-[#EAF6F9]/50 px-2.5 py-2 font-mono font-bold text-[#0E5D6D]"
                    />
                  </div>
                  <div className="sm:col-span-2 flex flex-wrap items-center gap-1.5 text-[11px]">
                    <button
                      type="button"
                      onClick={() => setFixedDraft((p) => ({ ...p, laserMinuteRateCop: 0 }))}
                      className={`px-2.5 py-1.5 rounded-lg font-bold border transition ${
                        !(fixedDraft.laserMinuteRateCop && fixedDraft.laserMinuteRateCop > 0)
                          ? 'bg-[#0E5D6D] border-[#0E5D6D] text-white'
                          : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      Auto Base ({formatMinuteRateCOP(draftFixedSummary.fixedCostPerMinute)}/min)
                    </button>
                    <button
                      type="button"
                      onClick={() => setFixedDraft((p) => ({ ...p, laserMinuteRateCop: 800 }))}
                      className={`px-2.5 py-1.5 rounded-lg font-bold border transition ${
                        fixedDraft.laserMinuteRateCop === 800
                          ? 'bg-slate-900 border-slate-900 text-white'
                          : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      Usar $800 / min
                    </button>
                  </div>
                </div>

                {/* Multiplicadores y láminas por material (Control Dueño) */}
                <div className="pt-2 border-t border-slate-100 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-sans text-[11px] font-bold text-slate-700">
                      Multiplicadores y Láminas por Material (SJ Creative)
                    </span>
                    <button
                      type="button"
                      onClick={() => setMaterialOverridesDraft({})}
                      className="text-[11px] font-bold text-slate-500 hover:text-slate-900"
                    >
                      Restablecer tabla
                    </button>
                  </div>
                  <div className="overflow-x-auto rounded-xl border border-slate-200">
                    <table className="w-full text-left text-[11px]">
                      <thead className="bg-slate-50 border-b border-slate-200 text-slate-500">
                        <tr>
                          <th className="py-1.5 px-2.5 font-bold">Material</th>
                          <th className="py-1.5 px-2 font-bold">Lámina ($)</th>
                          <th className="py-1.5 px-2 font-bold">× Detal</th>
                          <th className="py-1.5 px-2 font-bold">× Mayorista</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                        {(Object.keys(BASE_DATOS_MATERIALES) as SjMaterialKey[]).map((key) => {
                          const base = BASE_DATOS_MATERIALES[key];
                          const ov = materialOverridesDraft[key] || {};
                          return (
                            <tr key={key}>
                              <td className="py-1.5 px-2.5 font-sans font-semibold text-slate-800 whitespace-nowrap">
                                {base.nombre}
                              </td>
                              <td className="py-1 px-2">
                                <input
                                  type="number"
                                  min={0}
                                  step={1000}
                                  value={ov.valorLamina ?? base.valorLamina}
                                  onChange={(e) =>
                                    setMaterialOverridesDraft((prev) => ({
                                      ...prev,
                                      [key]: {
                                        ...prev[key],
                                        valorLamina: Math.max(0, Number(e.target.value) || 0),
                                      },
                                    }))
                                  }
                                  className="w-24 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-slate-900"
                                />
                              </td>
                              <td className="py-1 px-2">
                                <input
                                  type="number"
                                  min={1}
                                  max={20}
                                  step={0.1}
                                  value={ov.multiplicador ?? base.multiplicador}
                                  onChange={(e) =>
                                    setMaterialOverridesDraft((prev) => ({
                                      ...prev,
                                      [key]: {
                                        ...prev[key],
                                        multiplicador: Math.max(1, Number(e.target.value) || base.multiplicador),
                                      },
                                    }))
                                  }
                                  className="w-16 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-slate-900"
                                />
                              </td>
                              <td className="py-1 px-2">
                                <input
                                  type="number"
                                  min={1}
                                  max={20}
                                  step={0.1}
                                  value={ov.multiplicadorMayor ?? base.multiplicadorMayor ?? base.multiplicador}
                                  onChange={(e) =>
                                    setMaterialOverridesDraft((prev) => ({
                                      ...prev,
                                      [key]: {
                                        ...prev[key],
                                        multiplicadorMayor: Math.max(
                                          1,
                                          Number(e.target.value) ||
                                            base.multiplicadorMayor ||
                                            base.multiplicador
                                        ),
                                      },
                                    }))
                                  }
                                  className="w-16 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-slate-900"
                                />
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
                  <div className="text-[11px] text-slate-600 font-mono tabular-nums">
                    Total Fijo: <strong className="text-slate-900">{fmtCOP(draftFixedSummary.totalFixedMonthly)}</strong> ·{' '}
                    {draftFixedSummary.workingDaysPerMonth}d × {draftFixedSummary.productiveLaserHoursPerDay}h ({draftFixedSummary.productiveMinutesMonthly.toLocaleString('es-CO')} min) → Base{' '}
                    <strong className="text-[#0E5D6D]">{formatMinuteRateCOP(draftFixedSummary.fixedCostPerMinute)} / min</strong>
                  </div>
                  <button
                    type="submit"
                    disabled={savingFixed}
                    className="min-h-[36px] px-4 rounded-xl bg-[#0E5D6D] hover:bg-[#0B4B58] text-white text-xs font-extrabold inline-flex items-center gap-1.5 disabled:opacity-50"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>{savingFixed ? 'Guardando...' : 'Guardar Base de Costos'}</span>
                  </button>
                </div>
              </form>
            </details>
          </section>

          {/* 4-Card Executive Dashboard */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* CARD 1: Caja Hoy y Mes (SJ) */}
            <section className="rounded-2xl bg-white border border-[#E2ECEF] p-5 space-y-4 shadow-2xs">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <div className="h-9 w-9 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center">
                    <Wallet className="w-4 h-4" />
                  </div>
                  <div>
                    <h2 className="text-sm font-extrabold text-slate-900">1. Caja Hoy y Mes (SJ)</h2>
                    <p className="text-[11px] text-slate-500">Solo lectura · Cero descuadres de turno</p>
                  </div>
                </div>
                <span className="rounded-lg bg-slate-100 px-2 py-1 text-[10px] font-bold text-slate-600">
                  Solo Lectura
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-xl bg-[#F8FAFB] border border-[#E6EFF2] p-3">
                  <div className="text-[10px] font-bold uppercase text-slate-400">Efectivo Hoy</div>
                  <div className="text-lg font-extrabold text-slate-900 tabular-nums mt-0.5">
                    {fmtCOP(sjCashSummary.todayCash)}
                  </div>
                </div>
                <div className="rounded-xl bg-[#F8FAFB] border border-[#E6EFF2] p-3">
                  <div className="text-[10px] font-bold uppercase text-slate-400">
                    Nequi / Transf. Hoy
                  </div>
                  <div className="text-lg font-extrabold text-[#179BAE] tabular-nums mt-0.5">
                    {fmtCOP(sjCashSummary.todayDigital)}
                  </div>
                </div>
                <div className="rounded-xl bg-amber-50/70 border border-amber-200 p-3">
                  <div className="text-[10px] font-bold uppercase text-amber-700">
                    Retiros Gerencia Hoy
                  </div>
                  <div className="text-lg font-extrabold text-amber-900 tabular-nums mt-0.5">
                    {fmtCOP(sjCashSummary.todayWithdrawals)}
                  </div>
                </div>
                <div className="rounded-xl bg-emerald-50/70 border border-emerald-200 p-3">
                  <div className="text-[10px] font-bold uppercase text-emerald-700">
                    Efectivo Esperado en Caja
                  </div>
                  <div className="text-lg font-extrabold text-emerald-900 tabular-nums mt-0.5">
                    {fmtCOP(sjCashSummary.expectedDrawerCash)}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 px-3.5 py-2.5 text-xs">
                <span className="text-slate-600">
                  Acumulado Mes SJ:{' '}
                  <strong className="text-slate-900 tabular-nums">
                    {fmtCOP(sjCashSummary.monthIncome)}
                  </strong>
                </span>
                <span className="text-slate-600">
                  Por cobrar SJ:{' '}
                  <strong className="text-amber-700 tabular-nums">
                    {fmtCOP(sjCashSummary.sjReceivables)}
                  </strong>
                </span>
              </div>

              {sjCashSummary.recentWithdrawals.length > 0 && (
                <div className="space-y-1.5 border-t border-slate-100 pt-3">
                  <div className="text-[11px] font-bold text-slate-500">
                    Últimos Retiros de Gerencia auditados
                  </div>
                  {sjCashSummary.recentWithdrawals.map((w) => (
                    <div
                      key={w.id}
                      className="flex items-center justify-between gap-2 text-[11px] bg-amber-50/50 border border-amber-100 rounded-lg px-2.5 py-1.5"
                    >
                      <div className="min-w-0">
                        <span className="font-bold text-slate-800 truncate block">
                          {w.description}
                        </span>
                        <span className="text-[10px] text-slate-500">
                          {w.date} {w.registeredAtTime ? `· ${w.registeredAtTime}` : ''} ·{' '}
                          {w.registeredBy}
                        </span>
                      </div>
                      <span className="font-extrabold text-amber-800 tabular-nums shrink-0">
                        -{fmtCOP(w.amount)}
                      </span>
                    </div>
                  ))}
                </div>
              )}

              {netMarginAnalytics.latestBlindClose && (
                <div className="border-t border-slate-100 pt-3">
                  <div className="flex items-center justify-between text-[11px] rounded-xl bg-slate-50 border border-slate-200 px-3 py-2">
                    <span className="font-bold text-slate-700 inline-flex items-center gap-1.5">
                      <Lock className="w-3.5 h-3.5 text-[#179BAE]" />
                      Último Cierre Ciego ({netMarginAnalytics.latestBlindClose.date}):
                    </span>
                    <span
                      className={`font-mono font-extrabold tabular-nums ${
                        netMarginAnalytics.latestBlindClose.totalDiff === 0
                          ? 'text-emerald-700'
                          : netMarginAnalytics.latestBlindClose.totalDiff < 0
                            ? 'text-rose-700'
                            : 'text-amber-700'
                      }`}
                    >
                      {netMarginAnalytics.latestBlindClose.totalDiff === 0
                        ? 'Cuadre Exacto'
                        : `Dif. ${fmtCOP(netMarginAnalytics.latestBlindClose.totalDiff)}`}
                    </span>
                  </div>
                </div>
              )}
            </section>

            {/* CARD 2: Semáforo de Producción SJ */}
            <section className="rounded-2xl bg-white border border-[#E2ECEF] p-5 space-y-4 shadow-2xs">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <div className="h-9 w-9 rounded-xl bg-[#EAF6F9] text-[#179BAE] flex items-center justify-center">
                    <Clock className="w-4 h-4" />
                  </div>
                  <div>
                    <h2 className="text-sm font-extrabold text-slate-900">
                      2. Semáforo de Producción SJ
                    </h2>
                    <p className="text-[11px] text-slate-500">
                      Atrasos y entregas inminentes resaltadas en rojo
                    </p>
                  </div>
                </div>
                <span className="rounded-lg bg-slate-100 px-2 py-1 text-[10px] font-bold text-slate-600">
                  Solo Lectura
                </span>
              </div>

              <div className="grid grid-cols-3 gap-2.5 text-center">
                <div className="rounded-xl bg-amber-50 border border-amber-200 py-2.5 px-2">
                  <div className="text-xl font-extrabold text-amber-800 tabular-nums">
                    {sjQueueSummary.enCola.length}
                  </div>
                  <div className="text-[11px] font-bold text-amber-700">En Cola</div>
                </div>
                <div className="rounded-xl bg-cyan-50 border border-cyan-200 py-2.5 px-2">
                  <div className="text-xl font-extrabold text-cyan-800 tabular-nums">
                    {sjQueueSummary.enMaquina.length}
                  </div>
                  <div className="text-[11px] font-bold text-cyan-700">En Máquina</div>
                </div>
                <div className="rounded-xl bg-emerald-50 border border-emerald-200 py-2.5 px-2">
                  <div className="text-xl font-extrabold text-emerald-800 tabular-nums">
                    {sjQueueSummary.listos.length}
                  </div>
                  <div className="text-[11px] font-bold text-emerald-700">Listos</div>
                </div>
              </div>

              <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                {sjQueueSummary.active.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-slate-200 p-4 text-center text-xs text-slate-400">
                    Sin pedidos pendientes en SJ Creative
                  </div>
                ) : (
                  sjQueueSummary.active.map((order) => {
                    const isOverdue = order.promiseDate <= todayIso && order.status !== 'listo_entrega';
                    return (
                      <div
                        key={order.id}
                        className={`rounded-xl border p-3 flex items-center justify-between gap-3 ${
                          isOverdue
                            ? 'border-rose-300 bg-rose-50/70'
                            : 'border-slate-200 bg-[#FBFDFE]'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="font-mono text-[10px] font-bold text-slate-500">
                              {order.orderNumber}
                            </span>
                            {isOverdue && (
                              <span className="rounded bg-rose-600 px-1.5 py-0.5 text-[9px] font-extrabold text-white">
                                URGENTE / HOY
                              </span>
                            )}
                            {order.origen === 'interno_artesano' && (
                              <span className="rounded bg-amber-200 px-1.5 py-0.5 text-[9px] font-extrabold text-amber-900">
                                INTERNO ARTESANO
                              </span>
                            )}
                          </div>
                          <div className="text-xs font-extrabold text-slate-900 truncate">
                            {order.title}
                          </div>
                          <div className="text-[11px] text-slate-500 truncate">
                            {order.clientName} · Entrega {order.promiseDate} {order.promiseTime || ''}
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <div className="text-[10px] font-bold uppercase text-slate-500">
                            {order.status.replace('_', ' ')}
                          </div>
                          {order.balanceDue > 0 && (
                            <div className="text-[11px] font-extrabold text-amber-700 tabular-nums">
                              Saldo {fmtCOP(order.balanceDue)}
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </section>

            {/* CARD 3: Alertas Insumos y Ruijie 1390 */}
            <section className="rounded-2xl bg-white border border-[#E2ECEF] p-5 space-y-4 shadow-2xs">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <div className="h-9 w-9 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center">
                    <ShieldAlert className="w-4 h-4" />
                  </div>
                  <div>
                    <h2 className="text-sm font-extrabold text-slate-900">
                      3. Alertas Insumos y Ruijie 1390
                    </h2>
                    <p className="text-[11px] text-slate-500">
                      Láminas SJ críticas (&lt; 2 unid.) y ciclo preventivo del tubo láser
                    </p>
                  </div>
                </div>
                <span className="rounded-lg bg-slate-100 px-2 py-1 text-[10px] font-bold text-slate-600">
                  Solo Lectura
                </span>
              </div>

              {/* 15h Weighted CO2 Tube Maintenance Gauge */}
              <div
                className={`rounded-xl border p-3.5 space-y-2 ${
                  maintenanceOverdue
                    ? 'border-rose-300 bg-rose-50'
                    : 'border-slate-200 bg-[#F8FAFB]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-extrabold text-slate-900">
                    Desgaste Ponderado Tubo CO2 (Ciclo 15h eq.)
                  </span>
                  <span
                    className={`font-mono text-xs font-extrabold tabular-nums ${
                      maintenanceOverdue ? 'text-rose-700' : 'text-[#179BAE]'
                    }`}
                  >
                    {maintenanceHours}h eq. / 15.0h ({maintenancePct}%)
                  </span>
                </div>
                <div className="h-2.5 w-full rounded-full bg-slate-200 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all ${
                      maintenanceOverdue
                        ? 'bg-rose-600'
                        : maintenancePct >= 80
                          ? 'bg-amber-500'
                          : 'bg-[#229BB1]'
                    }`}
                    style={{ width: `${maintenancePct}%` }}
                  />
                </div>
                {maintenanceOverdue ? (
                  <div className="flex items-start gap-2 text-[11px] font-bold text-rose-800">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>
                      Mantenimiento preventivo Ruijie 1390 requerido (15h eq. ponderadas por potencia):
                      limpiar lente focal, espejos y revisar nivel de agua del chiller.
                    </span>
                  </div>
                ) : (
                  <p className="text-[11px] text-slate-500">
                    Fórmula ponderada: Minutos reales × (% Potencia / 100). Recetas bloqueadas para el operador.
                  </p>
                )}
              </div>

              {/* KPI % de Merma Semanal (Alerta roja > 6%) */}
              <div
                className={`rounded-xl border p-3.5 flex items-center justify-between gap-3 ${
                  weeklyScrapPercent > 6
                    ? 'border-rose-300 bg-rose-50 text-rose-900'
                    : 'border-slate-200 bg-[#F8FAFB] text-slate-800'
                }`}
              >
                <div className="min-w-0">
                  <div className="text-xs font-extrabold flex items-center gap-1.5">
                    <Percent className="w-3.5 h-3.5 text-rose-600" />
                    <span>Merma Semanal Láser ({netMarginAnalytics.weeklyScrapCount} reportes)</span>
                  </div>
                  <div className="text-[11px] opacity-80">
                    {weeklyScrapPercent > 6
                      ? 'Alerta crítica (> 6%): revisar archivos, alineación o lotes de material'
                      : 'Dentro del rango operativo saludable (meta ≤ 6.0%)'}
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div
                    className={`font-mono text-lg font-black tabular-nums ${
                      weeklyScrapPercent > 6 ? 'text-rose-700' : 'text-emerald-700'
                    }`}
                  >
                    {weeklyScrapPercent.toFixed(1)}%
                  </div>
                  {netMarginAnalytics.totalScrapCost > 0 && (
                    <div className="font-mono text-[10px] font-bold text-slate-500">
                      Costo est. {fmtCOP(netMarginAnalytics.totalScrapCost)}
                    </div>
                  )}
                </div>
              </div>

              {/* Low Stock Sheets */}
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs font-bold text-slate-700">
                  <span>Láminas SJ en nivel bajo ({sjLowStockSheets.length})</span>
                  <span className="text-[11px] font-normal text-slate-400">
                    {sjSheetsCount.length} refs · {sjAvailableOffcuts.length} retales disp.
                  </span>
                </div>
                {sjLowStockSheets.length === 0 ? (
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-3 text-xs font-semibold text-emerald-800 flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>Todas las láminas de acrílico y MDF tienen stock saludable.</span>
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    {sjLowStockSheets.map((mat) => (
                      <div
                        key={mat.id}
                        className="flex items-center justify-between rounded-xl border border-amber-200 bg-amber-50/70 px-3 py-2 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="font-bold text-slate-900 truncate">{mat.name}</div>
                          <div className="text-[10px] text-slate-500">
                            {mat.sheetWidthMm}×{mat.sheetHeightMm}mm · Mínimo {mat.minStockAlert}{' '}
                            {mat.unitLabel}
                          </div>
                        </div>
                        <span className="rounded-lg bg-rose-600 text-white px-2 py-0.5 text-[11px] font-extrabold tabular-nums shrink-0">
                          {mat.stockQty} {mat.unitLabel}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </section>

            {/* CARD 4: Bandeja de Aprobaciones */}
            <section className="rounded-2xl bg-white border border-[#E2ECEF] p-5 space-y-4 shadow-2xs">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <div className="h-9 w-9 rounded-xl bg-rose-50 text-rose-700 flex items-center justify-center">
                    <ClipboardCheck className="w-4 h-4" />
                  </div>
                  <div>
                    <h2 className="text-sm font-extrabold text-slate-900">
                      4. Bandeja de Aprobaciones
                    </h2>
                    <p className="text-[11px] text-slate-500">
                      Descuentos &gt;15% y solicitudes de compra de láminas SJ
                    </p>
                  </div>
                </div>
                <span className="rounded-full bg-rose-100 text-rose-800 px-2.5 py-0.5 text-[11px] font-extrabold">
                  {pendingApprovals.length} pendientes
                </span>
              </div>

              <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
                {pendingApprovals.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-slate-200 p-5 text-center text-xs text-slate-400">
                    No hay solicitudes pendientes de aprobación.
                  </div>
                ) : (
                  pendingApprovals.map((req) => (
                    <div
                      key={req.id}
                      className="rounded-xl border border-amber-200 bg-amber-50/50 p-3.5 space-y-2.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <span className="inline-block rounded bg-slate-900 text-white px-1.5 py-0.5 text-[9px] font-extrabold uppercase tracking-wide">
                            {req.kind === 'descuento_especial'
                              ? `Descuento ${req.discountPercent || 0}%`
                              : 'Compra de Láminas SJ'}
                          </span>
                          <div className="text-xs font-extrabold text-slate-900 mt-1">
                            {req.title}
                          </div>
                          <p className="text-[11px] text-slate-600 mt-0.5">{req.details}</p>
                        </div>
                        {typeof req.amount === 'number' && req.amount > 0 && (
                          <span className="text-xs font-extrabold text-slate-900 tabular-nums shrink-0">
                            {fmtCOP(req.amount)}
                          </span>
                        )}
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-1 border-t border-amber-200/70">
                        <span className="text-[10px] text-slate-500">
                          Solicitó: <strong>{req.requestedBy}</strong>
                        </span>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => resolveApprovalRequest(req.id, 'rechazada')}
                            className="rounded-lg border border-rose-200 bg-white hover:bg-rose-50 text-rose-700 px-2.5 py-1 text-[11px] font-bold inline-flex items-center gap-1"
                          >
                            <XCircle className="w-3.5 h-3.5" />
                            <span>Rechazar</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => resolveApprovalRequest(req.id, 'aprobada')}
                            className="rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white px-2.5 py-1 text-[11px] font-bold inline-flex items-center gap-1"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Aprobar</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  ))
                )}

                {resolvedApprovals.length > 0 && (
                  <details className="group pt-2 border-t border-slate-100">
                    <summary className="text-[11px] font-bold text-slate-500 hover:text-slate-800 cursor-pointer flex items-center justify-between list-none py-1">
                      <span>Historial reciente ({resolvedApprovals.length})</span>
                      <ChevronDown className="w-3.5 h-3.5 text-slate-400 group-open:rotate-180 transition-transform" />
                    </summary>
                    <div className="mt-1.5 space-y-1.5">
                      {resolvedApprovals.map((req) => (
                        <div
                          key={req.id}
                          className="flex items-center justify-between gap-2 text-[11px] rounded-lg bg-slate-50 px-2.5 py-1.5"
                        >
                          <span className="truncate text-slate-600">{req.title}</span>
                          <span
                            className={`rounded px-1.5 py-0.5 text-[10px] font-bold shrink-0 ${
                              req.status === 'aprobada'
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-rose-100 text-rose-700'
                            }`}
                          >
                            {req.status === 'aprobada' ? 'Aprobada' : 'Rechazada'}
                          </span>
                        </div>
                      ))}
                    </div>
                  </details>
                )}
              </div>
            </section>

            {/* CARD 5 (Folded by default): Margen Neto Real y Base de Comisiones */}
            <details className="group rounded-2xl bg-white border border-[#E2ECEF] shadow-2xs overflow-hidden">
              <summary className="p-4 sm:p-5 cursor-pointer flex items-center justify-between gap-2 list-none hover:bg-slate-50/70 transition">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="h-9 w-9 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
                    <DollarSign className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <h2 className="text-sm font-extrabold text-slate-900 truncate">
                      5. Margen Neto &amp; Comisiones
                    </h2>
                    <p className="text-[11px] text-slate-500 font-mono tabular-nums truncate">
                      Utilidad {fmtCOP(netMarginAnalytics.netCollectedUtility)} · Margen{' '}
                      {netMarginAnalytics.overallMarginPct}%
                    </p>
                  </div>
                </div>
                <ChevronDown className="w-4 h-4 text-slate-400 shrink-0 group-open:rotate-180 transition-transform" />
              </summary>

              <div className="px-4 sm:px-5 pb-5 pt-1 border-t border-slate-100 space-y-4">
                <div className="grid grid-cols-2 gap-3 font-mono tabular-nums pt-3">
                  <div className="rounded-xl bg-[#F8FAFB] border border-[#E6EFF2] p-3">
                    <div className="font-sans text-[10px] font-bold uppercase text-slate-400">
                      Venta Bruta SJ
                    </div>
                    <div className="text-sm sm:text-base font-extrabold text-slate-900 mt-0.5">
                      {fmtCOP(netMarginAnalytics.grossSales)}
                    </div>
                    <div className="font-sans text-[10px] text-slate-500 mt-0.5">
                      Recaudado: {fmtCOP(netMarginAnalytics.collectedTotal)}
                    </div>
                  </div>
                  <div className="rounded-xl bg-emerald-50/70 border border-emerald-200 p-3">
                    <div className="font-sans text-[10px] font-bold uppercase text-emerald-700">
                      Utilidad Neta (Base Com.)
                    </div>
                    <div className="text-sm sm:text-base font-black text-emerald-900 mt-0.5">
                      {fmtCOP(netMarginAnalytics.netCollectedUtility)}
                    </div>
                    <div className="font-sans text-[10px] text-emerald-700 mt-0.5">
                      Mat: -{fmtCOP(netMarginAnalytics.totalMaterialCost)} · Mermas: -{fmtCOP(netMarginAnalytics.totalScrapCost)}
                    </div>
                  </div>
                </div>

                {netMarginAnalytics.topOrders.length > 0 && (
                  <div className="space-y-1.5 border-t border-slate-100 pt-3">
                    <div className="text-[10px] font-bold uppercase text-slate-400">
                      Desglose por Orden Recaudada
                    </div>
                    {netMarginAnalytics.topOrders.map((row) => (
                      <div
                        key={row.id}
                        className="flex items-center justify-between gap-2 text-[11px] rounded-xl bg-slate-50 border border-slate-100 px-3 py-2"
                      >
                        <div className="min-w-0">
                          <span className="font-bold text-slate-800 truncate block">
                            {row.orderNumber} · {row.title}
                          </span>
                          <span className="text-[10px] text-slate-500 font-mono">
                            Recaudado {fmtCOP(row.collected)} · Mat {fmtCOP(row.matCost)}
                          </span>
                        </div>
                        <div className="text-right shrink-0 font-mono tabular-nums">
                          <div className="font-extrabold text-emerald-700">
                            {fmtCOP(row.netCollectedProfit)}
                          </div>
                          <div className="text-[10px] text-slate-500">{row.marginPct}% neto</div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </details>

            {/* CARD 6 (Folded by default): Cuenta Corriente Inter-Empresas */}
            <details className="group rounded-2xl bg-white border border-[#E2ECEF] shadow-2xs overflow-hidden">
              <summary className="p-4 sm:p-5 cursor-pointer flex items-center justify-between gap-2 list-none hover:bg-slate-50/70 transition">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="h-9 w-9 rounded-xl bg-[#FAF7F2] text-[#A67744] border border-[#D8BE9B] flex items-center justify-center shrink-0">
                    <ArrowLeftRight className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <h2 className="text-sm font-extrabold text-slate-900 truncate">
                      6. Cruce Inter-Empresas (SJ ↔ Artesano)
                    </h2>
                    <p className="text-[11px] text-amber-800 font-mono font-bold tabular-nums truncate">
                      Por conciliar: {fmtCOP(netMarginAnalytics.pendingInterCompanyAmount)} (
                      {netMarginAnalytics.pendingInterCompany.length})
                    </p>
                  </div>
                </div>
                <ChevronDown className="w-4 h-4 text-slate-400 shrink-0 group-open:rotate-180 transition-transform" />
              </summary>

              <div className="px-4 sm:px-5 pb-5 pt-3 border-t border-slate-100">
                <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                  {interCompanyEntries.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-slate-200 p-4 text-center text-xs text-slate-400">
                      Sin cruces internos registrados.
                    </div>
                  ) : (
                    interCompanyEntries.slice(0, 6).map((entry) => (
                      <div
                        key={entry.id}
                        className={`rounded-xl border p-3 text-xs flex items-center justify-between gap-2 ${
                          entry.status === 'pendiente'
                            ? 'border-amber-200 bg-amber-50/50'
                            : 'border-slate-200 bg-slate-50/60'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="font-mono text-[10px] text-slate-500">
                            {entry.orderNumber} · {entry.date}
                          </div>
                          <div className="font-extrabold text-slate-900 truncate">{entry.title}</div>
                          <div className="text-[10px] text-slate-500 font-mono">
                            Mat {fmtCOP(entry.materialCost)} + Láser {fmtCOP(entry.machineWearCost)} (+
                            {entry.minMarginPct}%)
                          </div>
                        </div>
                        <div className="text-right shrink-0 space-y-1">
                          <div className="font-mono font-extrabold text-slate-900 tabular-nums">
                            {fmtCOP(entry.totalTransferRate)}
                          </div>
                          {entry.status === 'pendiente' ? (
                            <button
                              type="button"
                              onClick={() => reconcileInterCompanyEntry(entry.id)}
                              className="px-2 py-0.5 rounded-lg bg-[#229BB1] hover:bg-[#198296] text-white text-[10px] font-bold"
                            >
                              Conciliar
                            </button>
                          ) : (
                            <span className="inline-block px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                              Conciliado
                            </span>
                          )}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </details>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* MODAL 1: Enviar Orden Interna a Láser SJ desde El Artesano        */}
      {/* ================================================================= */}
      {showInternalLaserModal && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 p-2 sm:p-4 backdrop-blur-xs">
          <div className="w-full max-w-md max-h-[85dvh] flex flex-col rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden">
            <div className="h-1.5 w-full wood-oak-inlay shrink-0" />
            <div className="shrink-0 flex items-center justify-between px-5 py-4 border-b border-slate-100">
              <div>
                <h3 className="text-sm font-extrabold text-slate-900">
                  Enviar Orden Interna a Láser SJ
                </h3>
                <p className="text-[11px] text-slate-500">
                  Entra a la Ruijie 1390 y liquida Tarifa Interna en el libro de Cruce Inter-Empresas.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowInternalLaserModal(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSendInternalLaser} className="flex flex-col flex-1 min-h-0 overflow-hidden">
              <div className="flex-1 overflow-y-auto p-5 space-y-3.5">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Pieza / placa / plantilla requerida
                  </label>
                  <input
                    type="text"
                    required
                    value={laserTitle}
                    onChange={(e) => setLaserTitle(e.target.value)}
                    placeholder="Ej. Placa logo dorado cocina Sra. Marta 12×4cm"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs focus:border-[#229BB1] focus:outline-none"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">Material SJ</label>
                    <select
                      value={laserMaterial}
                      onChange={(e) => setLaserMaterial(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs focus:border-[#229BB1] focus:outline-none"
                    >
                      <option>Acrílico 3mm Dorado / Espejo</option>
                      <option>Acrílico 3mm Color / Transparente</option>
                      <option>MDF 3mm Crudo</option>
                      <option>MDF 5.5mm Crudo</option>
                      <option>MDF 9mm Crudo</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">Cantidad</label>
                    <input
                      type="number"
                      min={1}
                      value={laserQty}
                      onChange={(e) => setLaserQty(Math.max(1, Number(e.target.value) || 1))}
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs focus:border-[#229BB1] focus:outline-none"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Fecha requerida
                  </label>
                  <input
                    type="date"
                    value={laserDate}
                    onChange={(e) => setLaserDate(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs focus:border-[#229BB1] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Medidas e instrucciones para el Operador Láser
                  </label>
                  <textarea
                    rows={3}
                    value={laserDesc}
                    onChange={(e) => setLaserDesc(e.target.value)}
                    placeholder="Ej. Cortar en acrílico espejo dorado, incluir cinta doble faz 3M atrás."
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs focus:border-[#229BB1] focus:outline-none"
                  />
                </div>
              </div>
              <div className="shrink-0 flex justify-end gap-2 px-5 py-3.5 pb-[max(0.875rem,env(safe-area-inset-bottom))] border-t border-slate-100 bg-slate-50/70">
                <button
                  type="button"
                  onClick={() => setShowInternalLaserModal(false)}
                  className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-600"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-[#229BB1] hover:bg-[#179BAE] px-4 py-2 text-xs font-extrabold text-white"
                >
                  Enviar a Cola Ruijie 1390
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* MODAL 2: Retiro de Gerencia (SJ) Auditado                         */}
      {/* ================================================================= */}
      {showWithdrawalModal && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 p-2 sm:p-4 backdrop-blur-xs">
          <div className="w-full max-w-md max-h-[85dvh] flex flex-col rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden">
            <div className="h-1.5 w-full bg-amber-500 shrink-0" />
            <div className="shrink-0 flex items-center justify-between px-5 py-4 border-b border-slate-100">
              <div>
                <h3 className="text-sm font-extrabold text-slate-900">
                  Registrar Retiro de Gerencia (SJ)
                </h3>
                <p className="text-[11px] text-slate-500">
                  Queda auditado con hora exacta y nombre sin tocar los recibos de Mostrador.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowWithdrawalModal(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleRecordWithdrawal} className="flex flex-col flex-1 min-h-0 overflow-hidden">
              <div className="flex-1 overflow-y-auto p-5 space-y-3.5">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Monto a retirar (COP)
                  </label>
                  <input
                    type="number"
                    min={1000}
                    step={1000}
                    required
                    value={withdrawAmount}
                    onChange={(e) => setWithdrawAmount(e.target.value)}
                    placeholder="Ej. 150000"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm font-extrabold tabular-nums focus:border-amber-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Origen</label>
                  <select
                    value={withdrawMethod}
                    onChange={(e) => setWithdrawMethod(e.target.value as PaymentMethod)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs focus:border-amber-500 focus:outline-none"
                  >
                    <option value="efectivo">Efectivo en Caja SJ</option>
                    <option value="nequi_daviplata">Nequi / Daviplata SJ</option>
                    <option value="transferencia">Transferencia Bancaria SJ</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Concepto / Motivo del retiro
                  </label>
                  <input
                    type="text"
                    required
                    value={withdrawReason}
                    onChange={(e) => setWithdrawReason(e.target.value)}
                    placeholder="Ej. Compra urgente de melamina / pago proveedor"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs focus:border-amber-500 focus:outline-none"
                  />
                </div>
              </div>
              <div className="shrink-0 flex justify-end gap-2 px-5 py-3.5 pb-[max(0.875rem,env(safe-area-inset-bottom))] border-t border-slate-100 bg-slate-50/70">
                <button
                  type="button"
                  onClick={() => setShowWithdrawalModal(false)}
                  className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-600"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-amber-600 hover:bg-amber-700 px-4 py-2 text-xs font-extrabold text-white"
                >
                  Confirmar Retiro Auditado
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
