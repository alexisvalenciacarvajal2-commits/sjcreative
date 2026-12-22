import React, { useEffect, useMemo, useState } from 'react';
import {
  Plus,
  X,
  ChevronDown,
  Camera,
  Receipt,
  Search,
  Eye,
  TrendingDown,
  Lock,
  ArrowLeftRight,
  CheckCircle2,
  AlertTriangle,
} from 'lucide-react';
import { useWorkshop } from '../context/WorkshopContext';
import { BlindCashCloseRecord, FinancialTransaction, NegocioId, PaymentMethod } from '../types';
import {
  AddCashReceiptModal,
  CashReceiptViewerModal,
  isReceiptTransaction,
} from './CashReceiptModals';
import { CashSevenDayChart } from './CashSevenDayChart';
import { computeAccountingSummary } from '../lib/finance/accountingSummary';
import { compressImageFile } from '../lib/imageCompressor';
import { getColombiaDateIso } from '../lib/dateColombia';

type LedgerTab = 'sj_creative' | 'el_artesano' | 'consolidado';
type FinanceSubView = 'movements' | 'receipts' | 'intercompany';

export const FinancesView: React.FC = () => {
  const {
    workstationProfile,
    transactions,
    workOrders,
    staffMembers,
    attendanceRecords,
    settings,
    interCompanyEntries,
    reconcileInterCompanyEntry,
    blindCashCloses,
    submitBlindCashClose,
    addTransaction,
    markTransactionPaid,
    recordPayment,
    deleteTransaction,
    recordManagementWithdrawal,
    showToast,
  } = useWorkshop();

  const isMostrador = workstationProfile === 'mostrador';
  const isOwner = workstationProfile === 'dueno';
  const isAdmin = workstationProfile === 'admin_tecnico';

  const [activeLedger, setActiveLedger] = useState<LedgerTab>(() =>
    isOwner ? 'el_artesano' : 'sj_creative'
  );
  const [subView, setSubView] = useState<FinanceSubView>('movements');
  const [receiptQuery, setReceiptQuery] = useState('');
  const [showTxModal, setShowTxModal] = useState(false);
  const [showReceiptModal, setShowReceiptModal] = useState(false);
  const [viewingReceipt, setViewingReceipt] = useState<FinancialTransaction | null>(null);

  // Blind Cash Close Modal (Mostrador SJ 1111 / Admin 9999)
  const [showBlindCloseModal, setShowBlindCloseModal] = useState(false);
  const [blindCountedCash, setBlindCountedCash] = useState('');
  const [blindCountedTransfers, setBlindCountedTransfers] = useState('');
  const [blindCloseNotes, setBlindCloseNotes] = useState('');
  const [blindCloseResult, setBlindCloseResult] = useState<BlindCashCloseRecord | null>(null);

  // Audited Management Withdrawal Modal (Dueño on SJ Creative)
  const [showWithdrawalModal, setShowWithdrawalModal] = useState(false);
  const [withdrawAmount, setWithdrawAmount] = useState('');
  const [withdrawReason, setWithdrawReason] = useState('');
  const [withdrawMethod, setWithdrawMethod] = useState<PaymentMethod>('efectivo');

  const [txType, setTxType] = useState<FinancialTransaction['type']>(
    isMostrador ? 'ingreso_venta' : 'gasto_operativo'
  );
  const [txLedger, setTxLedger] = useState<FinancialTransaction['ledger']>(
    isOwner ? 'el_artesano' : 'sj_creative'
  );
  const [txCat, setTxCat] = useState(isMostrador ? 'Venta / Abono' : 'Servicios');
  const [txAmount, setTxAmount] = useState(100000);
  const [txMethod, setTxMethod] = useState<FinancialTransaction['paymentMethod']>('efectivo');
  const [txDesc, setTxDesc] = useState('');
  const [txOrderId, setTxOrderId] = useState('');
  const [txRef, setTxRef] = useState('');
  const [txReceiptUrl, setTxReceiptUrl] = useState<string | null>(null);
  const [txReceiptName, setTxReceiptName] = useState('');
  const [txPaymentStatus, setTxPaymentStatus] = useState<'pagado' | 'pendiente_pago'>('pagado');
  const [txDueDate, setTxDueDate] = useState('');
  const [txError, setTxError] = useState<string | null>(null);
  const [blindError, setBlindError] = useState<string | null>(null);
  const [isSavingTx, setIsSavingTx] = useState(false);
  const [isSavingWithdrawal, setIsSavingWithdrawal] = useState(false);
  const [isSavingBlindClose, setIsSavingBlindClose] = useState(false);
  const [payingBillId, setPayingBillId] = useState<string | null>(null);

  useEffect(() => {
    if (isMostrador) {
      setActiveLedger('sj_creative');
      setTxType('ingreso_venta');
      setTxLedger('sj_creative');
      setTxCat('Venta / Abono');
    }
  }, [isMostrador]);

  const todayIso = getColombiaDateIso();

  // Gerencia (Dueño) tiene control completo en ambos libros + acceso rápido a Retiro de Gerencia
  const isOwnerReadOnlySJ = false;

  const metricsByBook = useMemo(() => {
    const summary = computeAccountingSummary(transactions, workOrders);

    // Mostrador turno actual (Hoy SJ ingresos/abonos y retiros)
    const sjToday = transactions.filter(
      (t) => t.ledger === 'sj_creative' && (t.date || '').slice(0, 10) === summary.todayIso
    );
    const sjTodayCash = sjToday
      .filter((t) => t.type === 'ingreso_venta' && t.paymentMethod === 'efectivo')
      .reduce((s, t) => s + t.amount, 0);
    const sjTodayDigital = sjToday
      .filter((t) => t.type === 'ingreso_venta' && t.paymentMethod !== 'efectivo')
      .reduce((s, t) => s + t.amount, 0);
    const sjTodayWithdrawals = sjToday
      .filter((t) => t.type === 'retiro_gerencia' && t.paymentMethod === 'efectivo')
      .reduce((s, t) => s + t.amount, 0);
    const sjTodayCashExpense = sjToday
      .filter(
        (t) =>
          (t.type === 'gasto_operativo' || t.type === 'compra_proveedor') &&
          t.paymentMethod === 'efectivo' &&
          t.paymentStatus !== 'pendiente_pago'
      )
      .reduce((s, t) => s + t.amount, 0);

    const sjTodayCount = sjToday.filter((t) => t.type === 'ingreso_venta').length;
    const sjTodayReceiptsCount = sjToday.filter(isReceiptTransaction).length;

    return {
      sj: { ingresos: summary.sjIncome, egresos: summary.sjExpense, utilidad: summary.sjNet },
      art: { ingresos: summary.artIncome, egresos: summary.artExpense, utilidad: summary.artNet },
      pendingSJ: summary.pendingSJ,
      pendingArt: summary.pendingArt,
      pendingBillsTotal: summary.pendingBillsTotal,
      pendingBillsCount: summary.pendingBillsCount,
      sjTodayCount,
      sjTodayReceiptsCount,
      sjTodayCash,
      sjTodayDigital,
      sjTodayTotal: sjTodayCash + sjTodayDigital,
      sjTodayWithdrawals,
      sjExpectedDrawer: Math.max(0, sjTodayCash - sjTodayWithdrawals - sjTodayCashExpense),
      consolidatedRevenue: summary.sjIncome + summary.artIncome,
      consolidatedExpenses: summary.sjExpense + summary.artExpense + summary.nominaTotal,
      consolidatedNet: summary.consolidatedNet,
    };
  }, [transactions, workOrders]);

  const todayBlindClose = useMemo(
    () => blindCashCloses.find((c) => (c.date || '').slice(0, 10) === todayIso) || null,
    [blindCashCloses, todayIso]
  );

  const effectiveTxType: FinancialTransaction['type'] = isMostrador ? 'ingreso_venta' : txType;
  const effectiveTxLedger: FinancialTransaction['ledger'] = isMostrador
    ? 'sj_creative'
    : txType === 'pago_nomina'
      ? 'nomina_consolidada'
      : txLedger;

  const linkableOrders = useMemo(() => {
    return workOrders
      .filter((o) => {
        if (o.balanceDue <= 0) return false;
        if (effectiveTxLedger === 'sj_creative' || effectiveTxLedger === 'el_artesano') {
          return o.negocioResponsable === effectiveTxLedger;
        }
        return true;
      })
      .sort((a, b) => b.balanceDue - a.balanceDue);
  }, [workOrders, effectiveTxLedger]);

  const displayedTransactions = useMemo(() => {
    if (isMostrador) {
      // Mostrador solo ve ingresos/abonos de SJ Creative del turno actual (fecha de hoy)
      return transactions.filter(
        (t) =>
          t.ledger === 'sj_creative' &&
          (t.type === 'ingreso_venta' || t.type === 'retiro_gerencia') &&
          (t.date || '').slice(0, 10) === todayIso
      );
    }
    if (activeLedger === 'consolidado') return transactions;
    return transactions.filter((t) => t.ledger === activeLedger);
  }, [transactions, activeLedger, isMostrador, todayIso]);

  const allLedgerReceipts = useMemo(
    () => displayedTransactions.filter(isReceiptTransaction),
    [displayedTransactions]
  );

  const filteredReceipts = useMemo(() => {
    const q = receiptQuery.trim().toLowerCase();
    if (!q) return allLedgerReceipts;
    return allLedgerReceipts.filter(
      (r) =>
        (r.receiptVendor || '').toLowerCase().includes(q) ||
        (r.receiptNumber || '').toLowerCase().includes(q) ||
        r.description.toLowerCase().includes(q) ||
        r.category.toLowerCase().includes(q) ||
        r.date.includes(q)
    );
  }, [allLedgerReceipts, receiptQuery]);

  const payrollRows = useMemo(() => {
    return staffMembers
      .filter((s) => s.active)
      .map((s) => {
        const loggedHours = attendanceRecords
          .filter((a) => a.staffId === s.id)
          .reduce((sum, a) => sum + (a.netHours || 0), 0);
        const totalHours = loggedHours + (s.hoursWorkedMonth || 0);
        const variablePay = Math.round(totalHours * s.hourlyRate);
        const estimatedTotal = s.salaryBase > 0 ? s.salaryBase : variablePay;
        return {
          ...s,
          loggedHours: Number(totalHours.toFixed(1)),
          estimatedTotal,
        };
      });
  }, [staffMembers, attendanceRecords]);

  const handleSaveTx = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSavingTx) return;
    setTxError(null);
    if (!Number.isFinite(txAmount) || txAmount <= 0 || !txDesc.trim()) {
      setTxError('Ingresa un monto mayor a $0 y una descripción.');
      return;
    }
    if (isOwnerReadOnlySJ) return;

    const isExpenseLike =
      effectiveTxType === 'gasto_operativo' ||
      effectiveTxType === 'compra_proveedor' ||
      effectiveTxType === 'pago_nomina';
    const effectivePaymentStatus: 'pagado' | 'pendiente_pago' =
      isExpenseLike ? txPaymentStatus : 'pagado';

    const requiresDigitalProof =
      effectivePaymentStatus === 'pagado' &&
      (txMethod === 'transferencia' ||
        txMethod === 'nequi_daviplata' ||
        txMethod === 'consignacion');
    if (requiresDigitalProof && txRef.trim().length < 4 && !txReceiptUrl) {
      setTxError(
        'Para Nequi, Transferencia o Consignación debes ingresar una referencia (mín. 4 caracteres) o adjuntar foto del comprobante.'
      );
      return;
    }

    setIsSavingTx(true);
    try {
      if (effectiveTxType === 'ingreso_venta' && txOrderId) {
        await recordPayment(txOrderId, txAmount, txMethod, {
          note: txDesc.trim(),
          referenceCode: txRef.trim() || undefined,
          receiptUrl: txReceiptUrl || undefined,
        });
      } else {
        await addTransaction({
          date: todayIso,
          type: effectiveTxType,
          ledger: effectiveTxLedger,
          category: txCat,
          amount: txAmount,
          paymentMethod: txMethod,
          paymentStatus: isExpenseLike ? effectivePaymentStatus : undefined,
          dueDate:
            isExpenseLike && effectivePaymentStatus === 'pendiente_pago' && txDueDate
              ? txDueDate
              : undefined,
          description: txDesc.trim(),
          receiptNumber: txRef.trim() || undefined,
          receiptImageUrl: txReceiptUrl || undefined,
          receiptImageName: txReceiptName || undefined,
          isReceipt: Boolean(txReceiptUrl),
        });
      }
      setShowTxModal(false);
      setTxDesc('');
      setTxOrderId('');
      setTxRef('');
      setTxReceiptUrl(null);
      setTxReceiptName('');
      setTxPaymentStatus('pagado');
      setTxDueDate('');
      setTxError(null);
    } finally {
      setIsSavingTx(false);
    }
  };

  const handleRecordWithdrawal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSavingWithdrawal) return;
    const numeric = Number(withdrawAmount);
    if (!Number.isFinite(numeric) || numeric <= 0 || !withdrawReason.trim()) return;
    setIsSavingWithdrawal(true);
    try {
      await recordManagementWithdrawal({
        amount: numeric,
        reason: withdrawReason.trim(),
        paymentMethod: withdrawMethod,
      });
      setWithdrawAmount('');
      setWithdrawReason('');
      setShowWithdrawalModal(false);
    } finally {
      setIsSavingWithdrawal(false);
    }
  };

  const handleSubmitBlindClose = (e: React.FormEvent) => {
    e.preventDefault();
    if (isSavingBlindClose) return;
    setBlindError(null);
    if (blindCountedCash.trim() === '' || blindCountedTransfers.trim() === '') {
      const msg = 'Debes ingresar ambos conteos (escribe 0 si no hubo movimientos).';
      setBlindError(msg);
      showToast(msg, 'error');
      return;
    }
    const cashVal = Number(blindCountedCash);
    const transVal = Number(blindCountedTransfers);
    if (!Number.isFinite(cashVal) || cashVal < 0 || !Number.isFinite(transVal) || transVal < 0) {
      const msg = 'Los montos contados deben ser números válidos mayores o iguales a $0.';
      setBlindError(msg);
      showToast(msg, 'error');
      return;
    }
    setIsSavingBlindClose(true);
    try {
      const record = submitBlindCashClose({
        countedCash: cashVal,
        countedTransfers: transVal,
        notes: blindCloseNotes.trim() || undefined,
      });
      setBlindCloseResult(record);
    } finally {
      setIsSavingBlindClose(false);
    }
  };

  const pendingInterCompanyTotal = useMemo(
    () =>
      interCompanyEntries
        .filter((e) => e.status === 'pendiente')
        .reduce((sum, e) => sum + e.totalTransferRate, 0),
    [interCompanyEntries]
  );

  const currentStats =
    activeLedger === 'sj_creative'
      ? {
          ing: metricsByBook.sj.ingresos,
          egr: metricsByBook.sj.egresos,
          net: metricsByBook.sj.utilidad,
          pending: metricsByBook.pendingSJ,
        }
      : activeLedger === 'el_artesano'
        ? {
            ing: metricsByBook.art.ingresos,
            egr: metricsByBook.art.egresos,
            net: metricsByBook.art.utilidad,
            pending: metricsByBook.pendingArt,
          }
        : {
            ing: metricsByBook.consolidatedRevenue,
            egr: metricsByBook.consolidatedExpenses,
            net: metricsByBook.consolidatedNet,
            pending: metricsByBook.pendingSJ + metricsByBook.pendingArt,
          };

  const ledgerTabs: Array<{ id: LedgerTab; label: string }> = isMostrador
    ? [{ id: 'sj_creative', label: 'Caja SJ Hoy' }]
    : [
        { id: 'sj_creative', label: 'SJ Creative' },
        { id: 'el_artesano', label: 'El Artesano' },
        { id: 'consolidado', label: 'Consolidado' },
      ];

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl lg:text-3xl font-bold text-slate-900 tracking-tight">
            {isMostrador ? 'Caja del Día · SJ' : 'Caja y Contabilidad Dual'}
          </h1>
          {isMostrador && (
            <p className="hidden sm:block text-xs text-slate-500 mt-0.5">
              Ingresos, abonos, comprobantes y cierre de turno ciego.
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          {(isOwner || isAdmin) && activeLedger === 'sj_creative' && (
            <button
              type="button"
              onClick={() => setShowWithdrawalModal(true)}
              className="min-h-[42px] px-3.5 sm:px-4 bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs rounded-xl inline-flex items-center gap-1.5 shadow-xs whitespace-nowrap"
            >
              <TrendingDown className="w-4 h-4" />
              <span>Retiro Gerencia (SJ)</span>
            </button>
          )}

          {(isMostrador || isOwner || isAdmin) && (
            <button
              type="button"
              onClick={() => {
                setBlindCountedCash('');
                setBlindCountedTransfers('');
                setBlindCloseNotes('');
                setBlindCloseResult(null);
                setShowBlindCloseModal(true);
              }}
              className="min-h-[42px] px-3.5 bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs rounded-xl inline-flex items-center gap-1.5 shadow-xs whitespace-nowrap"
            >
              <Lock className="w-4 h-4 text-[#67D5E8]" />
              <span>Cierre Ciego</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setShowReceiptModal(true)}
            className="min-h-[42px] px-3.5 brand-teal-btn text-white font-bold text-xs rounded-xl inline-flex items-center gap-1.5 shadow-xs whitespace-nowrap"
          >
            <Camera className="w-4 h-4 text-[#F3D9BA]" />
            <span>Recibo</span>
          </button>

          <button
            type="button"
            onClick={() => {
              if (!isMostrador && (activeLedger === 'sj_creative' || activeLedger === 'el_artesano')) {
                setTxLedger(activeLedger);
              }
              setShowTxModal(true);
            }}
            className="min-h-[42px] px-3.5 bg-white hover:bg-[#F5F9FA] border border-[#DAE6EA] text-slate-800 font-bold text-xs rounded-xl inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Plus className="w-4 h-4 text-[#229BB1]" />
            <span>{isMostrador ? '+ Ingreso' : '+ Movimiento'}</span>
          </button>
        </div>
      </div>

      {/* Strict Read-Only Banner for Dueño on SJ Creative */}
      {isOwnerReadOnlySJ && (
        <div className="rounded-2xl border border-[#BDE0E8] bg-[#EAF6F9] px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs text-[#0E5D6D]">
          <div className="flex items-center gap-2">
            <Eye className="w-4 h-4 text-[#179BAE] shrink-0" />
            <span>
              <strong>Solo Lectura (Caja SJ):</strong> Usa <strong>Retiro Gerencia</strong> para
              retiros de efectivo sin descuadrar el turno.
            </span>
          </div>
          <span className="font-mono font-extrabold text-emerald-800 bg-white px-2.5 py-1 rounded-lg border border-emerald-200 tabular-nums">
            Efectivo esperado hoy: {settings.currencySymbol}{' '}
            {metricsByBook.sjExpectedDrawer.toLocaleString('es-CO')}
          </span>
        </div>
      )}

      {/* Ledger & Sub-view Switchers (Scrollable Single Row on Mobile) */}
      <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center justify-between gap-2.5">
        <div className="flex items-center bg-[#E9F1F4] p-1 rounded-xl text-xs overflow-x-auto whitespace-nowrap w-full sm:w-auto">
          {ledgerTabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveLedger(tab.id)}
              className={`px-3.5 py-2 rounded-lg font-semibold shrink-0 transition-colors ${
                activeLedger === tab.id
                  ? 'bg-white text-[#0E5D6D] shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex items-center bg-[#E9F1F4] p-1 rounded-xl text-xs overflow-x-auto whitespace-nowrap w-full sm:w-auto">
          <button
            type="button"
            onClick={() => setSubView('movements')}
            className={`px-3.5 py-2 rounded-lg font-semibold shrink-0 transition-colors ${
              subView === 'movements'
                ? 'bg-white text-[#0E5D6D] shadow-2xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Movimientos ({displayedTransactions.length})
          </button>
          <button
            type="button"
            onClick={() => setSubView('receipts')}
            className={`px-3.5 py-2 rounded-lg font-semibold inline-flex items-center gap-1.5 shrink-0 transition-colors ${
              subView === 'receipts'
                ? 'bg-white text-[#0E5D6D] shadow-2xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Receipt className="w-3.5 h-3.5 text-[#229BB1]" />
            <span>Recibos ({allLedgerReceipts.length})</span>
          </button>
          {(isOwner || isAdmin) && (
            <button
              type="button"
              onClick={() => setSubView('intercompany')}
              className={`px-3.5 py-2 rounded-lg font-semibold inline-flex items-center gap-1.5 shrink-0 transition-colors ${
                subView === 'intercompany'
                  ? 'bg-white text-[#0E5D6D] shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <ArrowLeftRight className="w-3.5 h-3.5 text-[#B47D44]" />
              <span>
                Cruce &amp; Arqueos ({interCompanyEntries.length + blindCashCloses.length})
              </span>
            </button>
          )}
        </div>
      </div>

      {/* KPIs — Mostrador en modo Cierre Ciego REAL (CERO exposición de saldo esperado ni totales recaudados antes del arqueo) */}
      {isMostrador ? (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 font-mono tabular-nums">
          <div className="bg-white rounded-3xl p-5 border border-[#E2ECEF] space-y-1">
            <div className="font-sans text-xs font-semibold text-slate-500">
              Cobros Registrados Hoy
            </div>
            <div className="text-2xl font-bold text-slate-900">
              {metricsByBook.sjTodayCount}
            </div>
            <div className="font-sans text-[11px] text-slate-500">
              Movimientos de ingreso del turno
            </div>
          </div>

          <div className="bg-white rounded-3xl p-5 border border-[#E2ECEF] space-y-1">
            <div className="font-sans text-xs font-semibold text-slate-500">
              Comprobantes / Recibos Hoy
            </div>
            <div className="text-2xl font-bold text-[#179BAE]">
              {metricsByBook.sjTodayReceiptsCount}
            </div>
            <div className="font-sans text-[11px] text-slate-500">
              Soportes fotográficos archivados
            </div>
          </div>

          <div className="bg-white rounded-3xl p-5 border border-[#E2ECEF] space-y-1">
            <div className="font-sans text-xs font-semibold text-slate-500 flex items-center gap-1.5">
              <Lock className="w-3.5 h-3.5 text-[#179BAE]" />
              <span>Arqueo Ciego de Turno</span>
            </div>
            {todayBlindClose ? (
              <>
                <div className="font-sans text-base font-extrabold text-emerald-700">
                  Cierre registrado (
                  {new Date(todayBlindClose.closedAtIso).toLocaleTimeString('es-CO', {
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                  )
                </div>
                <div className="font-sans text-[11px] text-slate-500">
                  Conteo reportado a Gerencia para auditoría.
                </div>
              </>
            ) : (
              <>
                <div className="font-sans text-base font-extrabold text-amber-700">
                  Totales ocultos hasta cierre
                </div>
                <div className="font-sans text-[11px] text-slate-500">
                  Cuenta tu efectivo y transferencias reales y pulsa Cierre Ciego.
                </div>
              </>
            )}
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 font-mono tabular-nums">
          <div className="bg-white rounded-3xl p-6 border border-[#E2ECEF] space-y-1">
            <div className="font-sans text-xs font-semibold text-slate-500">Ingresos</div>
            <div className="text-2xl font-bold text-emerald-700">
              {settings.currencySymbol} {currentStats.ing.toLocaleString('es-CO')}
            </div>
          </div>

          <div className="bg-white rounded-3xl p-6 border border-[#E2ECEF] space-y-1">
            <div className="font-sans text-xs font-semibold text-slate-500">
              Gastos / Retiros
            </div>
            <div className="text-2xl font-bold text-slate-900">
              {settings.currencySymbol} {currentStats.egr.toLocaleString('es-CO')}
            </div>
          </div>

          <div className="bg-white rounded-3xl p-6 border border-[#E2ECEF] space-y-1">
            <div className="font-sans text-xs font-semibold text-slate-500">Resultado neto</div>
            <div
              className={`text-2xl font-bold ${
                currentStats.net >= 0 ? 'text-slate-900' : 'text-red-600'
              }`}
            >
              {settings.currencySymbol} {currentStats.net.toLocaleString('es-CO')}
            </div>
            {currentStats.pending > 0 && (
              <div className="font-sans text-[11px] text-slate-400 pt-1">
                Por cobrar: {settings.currencySymbol}{' '}
                {currentStats.pending.toLocaleString('es-CO')}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Mini 7-Day Bar Chart (hidden for Mostrador; collapsible on mobile) */}
      {!isMostrador && (
        <>
          <div className="hidden sm:block">
            <CashSevenDayChart
              transactions={displayedTransactions}
              currencySymbol={settings.currencySymbol}
            />
          </div>
          <details className="sm:hidden group bg-white rounded-2xl border border-[#E2ECEF]">
            <summary className="px-4 py-3 text-xs font-bold text-slate-700 cursor-pointer flex items-center justify-between list-none">
              <span>Ver gráfico de los últimos 7 días</span>
              <ChevronDown className="w-4 h-4 text-slate-400 group-open:rotate-180 transition-transform" />
            </summary>
            <div className="px-3 pb-3 pt-1 border-t border-slate-100">
              <CashSevenDayChart
                transactions={displayedTransactions}
                currencySymbol={settings.currencySymbol}
              />
            </div>
          </details>
        </>
      )}

      {subView === 'movements' ? (
        <div className="bg-white rounded-3xl border border-[#E2ECEF] overflow-hidden">
          <div className="px-4 sm:px-5 py-3.5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
            <span className="text-sm font-bold text-slate-900">
              Movimientos recientes ({displayedTransactions.length})
            </span>
            {metricsByBook.pendingBillsCount > 0 && !isMostrador && (
              <span className="rounded-xl bg-amber-50 border border-amber-200 px-3 py-1 text-[11px] font-bold text-amber-900 font-mono tabular-nums">
                Cuentas por pagar ({metricsByBook.pendingBillsCount}): {settings.currencySymbol}{' '}
                {metricsByBook.pendingBillsTotal.toLocaleString('es-CO')} · No descontadas de caja
              </span>
            )}
          </div>

          {/* Mobile Bank-Statement List (Monto always prominent on the right) */}
          <div className="sm:hidden divide-y divide-slate-100">
            {displayedTransactions.slice(0, 40).map((tx) => {
              const isIncome = tx.type === 'ingreso_venta';
              const isWithdrawal = tx.type === 'retiro_gerencia';
              const isPendingBill = tx.paymentStatus === 'pendiente_pago';
              const hasReceipt = isReceiptTransaction(tx);
              return (
                <div
                  key={tx.id}
                  className={`px-4 py-3 flex items-start justify-between gap-3 ${
                    isPendingBill ? 'bg-amber-50/40' : ''
                  }`}
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {isWithdrawal && (
                        <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[9px] font-extrabold text-amber-800">
                          RETIRO
                        </span>
                      )}
                      {isPendingBill && (
                        <span className="rounded bg-amber-100 border border-amber-300 px-1.5 py-0.5 text-[9px] font-extrabold text-amber-900">
                          POR PAGAR · NO TOCA CAJA
                        </span>
                      )}
                      <span className="text-xs font-semibold text-slate-900 leading-snug">
                        {tx.receiptVendor
                          ? `${tx.receiptVendor} — ${tx.receiptNotes || tx.category}`
                          : tx.description}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-400 font-mono tabular-nums">
                      {tx.date}
                      {tx.registeredAtTime ? ` ${tx.registeredAtTime}` : ''} ·{' '}
                      <span className="font-sans">
                        {tx.ledger === 'sj_creative'
                          ? 'SJ'
                          : tx.ledger === 'el_artesano'
                            ? 'Artesano'
                            : 'Nómina'}
                      </span>
                      {isPendingBill && tx.dueDate ? ` · Vence ${tx.dueDate}` : ''}
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {hasReceipt && (
                        <button
                          type="button"
                          onClick={() => setViewingReceipt(tx)}
                          className="mt-1 inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-[#EAF6F9] text-[#0E5D6D] font-bold text-[10px] border border-[#BDE0E8]"
                        >
                          <Receipt className="w-3 h-3 text-[#229BB1]" />
                          <span>Ver recibo</span>
                        </button>
                      )}
                      {isPendingBill && (isOwner || isAdmin) && (
                        <button
                          type="button"
                          disabled={payingBillId === tx.id}
                          onClick={async () => {
                            if (payingBillId) return;
                            setPayingBillId(tx.id);
                            try {
                              await markTransactionPaid(tx.id);
                            } finally {
                              setPayingBillId(null);
                            }
                          }}
                          className="mt-1 inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-bold text-[10px]"
                        >
                          <CheckCircle2 className="w-3 h-3" />
                          <span>{payingBillId === tx.id ? 'Pagando...' : 'Pagar hoy'}</span>
                        </button>
                      )}
                    </div>
                  </div>
                  <div
                    className={`shrink-0 text-right font-mono text-xs font-extrabold tabular-nums ${
                      isIncome
                        ? 'text-emerald-700'
                        : isPendingBill || isWithdrawal
                          ? 'text-amber-700'
                          : 'text-slate-900'
                    }`}
                  >
                    {isIncome ? '+' : isPendingBill ? '' : '-'}
                    {settings.currencySymbol} {tx.amount.toLocaleString('es-CO')}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Desktop Table */}
          <div className="hidden sm:block overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-100 text-xs text-slate-400">
                <tr>
                  <th className="py-3 px-5 font-semibold">Fecha</th>
                  <th className="py-3 px-4 font-semibold">Concepto</th>
                  <th className="py-3 px-4 font-semibold">Libro</th>
                  <th className="py-3 px-4 font-semibold">Soporte</th>
                  <th className="py-3 px-5 font-semibold text-right">Monto</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 tabular-nums">
                {displayedTransactions.slice(0, 40).map((tx) => {
                  const isIncome = tx.type === 'ingreso_venta';
                  const isWithdrawal = tx.type === 'retiro_gerencia';
                  const isPendingBill = tx.paymentStatus === 'pendiente_pago';
                  const hasReceipt = isReceiptTransaction(tx);
                  return (
                    <tr
                      key={tx.id}
                      className={`hover:bg-slate-50/70 ${isPendingBill ? 'bg-amber-50/40' : ''}`}
                    >
                      <td className="py-3 px-5 font-mono text-xs text-slate-500">
                        {tx.date}
                        {tx.registeredAtTime && (
                          <span className="block text-[10px] text-slate-400">
                            {tx.registeredAtTime}
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-xs font-medium text-slate-900">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {isWithdrawal && (
                            <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-extrabold text-amber-800">
                              RETIRO GERENCIA
                            </span>
                          )}
                          {isPendingBill && (
                            <span className="rounded bg-amber-100 border border-amber-300 px-1.5 py-0.5 text-[10px] font-extrabold text-amber-900">
                              POR PAGAR · NO TOCA CAJA
                            </span>
                          )}
                          <span>
                            {tx.receiptVendor
                              ? `${tx.receiptVendor} — ${tx.receiptNotes || tx.category}`
                              : tx.description}
                          </span>
                        </div>
                        <div className="text-[10px] text-slate-400">
                          {tx.registeredBy}
                          {tx.receiptNumber ? ` · Recibo #${tx.receiptNumber}` : ''}
                          {isPendingBill && tx.dueDate ? ` · Vence ${tx.dueDate}` : ''}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-500">
                        {tx.ledger === 'sj_creative'
                          ? 'SJ Creative'
                          : tx.ledger === 'el_artesano'
                            ? 'El Artesano'
                            : 'Nómina'}
                      </td>
                      <td className="py-3 px-4 text-xs">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {hasReceipt ? (
                            <button
                              type="button"
                              onClick={() => setViewingReceipt(tx)}
                              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#EAF6F9] hover:bg-[#DCF0F5] text-[#0E5D6D] font-bold text-[11px] border border-[#BDE0E8]"
                            >
                              {tx.receiptImageUrl ? (
                                <img
                                  src={tx.receiptImageUrl}
                                  alt="Recibo"
                                  className="w-4 h-4 rounded object-cover"
                                />
                              ) : (
                                <Receipt className="w-3.5 h-3.5 text-[#229BB1]" />
                              )}
                              <span>Ver recibo</span>
                            </button>
                          ) : !isPendingBill ? (
                            <span className="text-slate-300">—</span>
                          ) : null}
                          {isPendingBill && (isOwner || isAdmin) && (
                            <button
                              type="button"
                              disabled={payingBillId === tx.id}
                              onClick={async () => {
                                if (payingBillId) return;
                                setPayingBillId(tx.id);
                                try {
                                  await markTransactionPaid(tx.id);
                                } finally {
                                  setPayingBillId(null);
                                }
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-bold text-[11px]"
                            >
                              <CheckCircle2 className="w-3 h-3" />
                              <span>{payingBillId === tx.id ? 'Pagando...' : 'Pagar hoy'}</span>
                            </button>
                          )}
                        </div>
                      </td>
                      <td
                        className={`py-3 px-5 text-right font-mono text-xs font-bold ${
                          isIncome
                            ? 'text-emerald-700'
                            : isPendingBill
                              ? 'text-amber-700'
                              : isWithdrawal
                                ? 'text-amber-700'
                                : 'text-slate-900'
                        }`}
                      >
                        {isIncome ? '+' : isPendingBill ? '' : '-'}
                        {settings.currencySymbol} {tx.amount.toLocaleString('es-CO')}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      ) : subView === 'receipts' ? (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={receiptQuery}
                onChange={(e) => setReceiptQuery(e.target.value)}
                placeholder="Buscar proveedor, Nº recibo, fecha o concepto..."
                className="w-full min-h-[42px] pl-10 pr-4 rounded-xl bg-white border border-[#DAE6EA] text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#229BB1]"
              />
            </div>

            <div className="text-xs font-semibold text-slate-500">
              {filteredReceipts.length} recibo{filteredReceipts.length === 1 ? '' : 's'} archivado
              {filteredReceipts.length === 1 ? '' : 's'}
            </div>
          </div>

          {filteredReceipts.length === 0 ? (
            <div className="bg-white rounded-3xl border border-[#E2ECEF] p-10 text-center space-y-3">
              <div className="w-12 h-12 rounded-2xl bg-[#EAF6F9] text-[#229BB1] flex items-center justify-center mx-auto">
                <Camera className="w-6 h-6" />
              </div>
              <div className="space-y-1">
                <h3 className="text-base font-bold text-slate-900">
                  {receiptQuery ? 'Sin recibos coincidentes' : 'Archivo de recibos vacío'}
                </h3>
                <p className="text-xs text-slate-500 max-w-sm mx-auto">
                  Agrega fotos de facturas y comprobantes para mantenerlos ordenados en Caja.
                </p>
              </div>
              {!isOwnerReadOnlySJ && (
                <button
                  type="button"
                  onClick={() => setShowReceiptModal(true)}
                  className="min-h-[42px] px-4 rounded-xl brand-teal-btn text-white text-xs font-bold inline-flex items-center gap-1.5"
                >
                  <Camera className="w-4 h-4 text-[#F3D9BA]" />
                  <span>Agregar primer recibo</span>
                </button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredReceipts.map((rec) => {
                const isIncome = rec.type === 'ingreso_venta';
                return (
                  <button
                    key={rec.id}
                    type="button"
                    onClick={() => setViewingReceipt(rec)}
                    className="group bg-white border border-[#E2ECEF] hover:border-[#229BB1] rounded-3xl overflow-hidden text-left transition-all shadow-2xs hover:shadow-sm flex flex-col"
                  >
                    <div className="h-40 w-full bg-slate-100 overflow-hidden relative flex items-center justify-center">
                      {rec.receiptImageUrl ? (
                        <img
                          src={rec.receiptImageUrl}
                          alt={rec.receiptVendor || 'Recibo'}
                          className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-200"
                        />
                      ) : (
                        <Receipt className="w-8 h-8 text-[#229BB1]" />
                      )}
                      <span className="absolute top-2.5 left-2.5 px-2.5 py-1 rounded-lg bg-white/95 backdrop-blur-xs text-[10px] font-extrabold text-[#0E5D6D] border border-[#D4E7EC]">
                        {rec.ledger === 'sj_creative' ? 'SJ Creative' : 'El Artesano'}
                      </span>
                      {rec.receiptNumber && (
                        <span className="absolute top-2.5 right-2.5 px-2 py-1 rounded-lg bg-slate-900/80 text-white font-mono text-[10px] font-bold">
                          #{rec.receiptNumber}
                        </span>
                      )}
                    </div>

                    <div className="p-4 flex-1 flex flex-col justify-between gap-2">
                      <div>
                        <div className="flex items-center justify-between gap-2 text-[11px] text-slate-400 font-mono">
                          <span>{rec.date}</span>
                          <span className="font-sans font-semibold text-[#A67744]">
                            {rec.category}
                          </span>
                        </div>
                        <div className="text-sm font-extrabold text-slate-900 truncate mt-1">
                          {rec.receiptVendor || rec.description}
                        </div>
                        <div className="text-xs text-slate-500 line-clamp-2 mt-0.5">
                          {rec.receiptNotes || rec.description}
                        </div>
                      </div>

                      <div className="pt-2 border-t border-slate-100 flex items-center justify-between">
                        <span className="text-[11px] text-slate-400 truncate">
                          {rec.registeredBy}
                        </span>
                        <span
                          className={`text-sm font-black font-mono tabular-nums ${
                            isIncome ? 'text-emerald-700' : 'text-slate-900'
                          }`}
                        >
                          {isIncome ? '+' : '-'}
                          {settings.currencySymbol} {rec.amount.toLocaleString('es-CO')}
                        </span>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      ) : null}

      {/* Consolidated Payroll: Hidden for Mostrador */}
      {!isMostrador && (
        <details className="group bg-white rounded-2xl border border-[#E2ECEF]">
          <summary className="px-5 py-4 text-sm font-bold text-slate-800 cursor-pointer flex items-center justify-between list-none">
            <span>
              Nómina estimada ({settings.currencySymbol}{' '}
              {payrollRows.reduce((s, r) => s + r.estimatedTotal, 0).toLocaleString('es-CO')})
            </span>
            <ChevronDown className="w-4 h-4 text-slate-400 group-open:rotate-180 transition-transform" />
          </summary>
          <div className="px-5 pb-5 pt-2 border-t border-slate-100 divide-y divide-slate-100 text-xs">
            {payrollRows.map((row) => (
              <div key={row.id} className="py-3 flex items-center justify-between gap-3">
                <div>
                  <div className="font-semibold text-slate-900">{row.name}</div>
                  <div className="text-slate-500">
                    {row.roleTitle} · {row.loggedHours} h
                  </div>
                </div>
                <div className="font-mono font-bold text-slate-900 tabular-nums">
                  {settings.currencySymbol} {row.estimatedTotal.toLocaleString('es-CO')}
                </div>
              </div>
            ))}
          </div>
        </details>
      )}

      {/* Add Transaction Modal */}
      {showTxModal && !isOwnerReadOnlySJ && (
        <div
          onClick={() => setShowTxModal(false)}
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4 bg-slate-950/50 backdrop-blur-xs"
        >
          <form
            onSubmit={handleSaveTx}
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-t-3xl sm:rounded-3xl max-w-md w-full max-h-[85dvh] flex flex-col overflow-hidden shadow-2xl border border-[#DFEAEE]"
          >
            <div className="h-1.5 w-full wood-oak-inlay shrink-0" />
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between shrink-0">
              <h3 className="text-base font-bold text-slate-900">
                {isMostrador ? 'Registrar Ingreso / Abono (SJ)' : 'Nuevo movimiento'}
              </h3>
              <button
                type="button"
                onClick={() => setShowTxModal(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-6 py-4 pb-24 sm:pb-6 space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <select
                  value={isMostrador ? 'ingreso_venta' : txType}
                  disabled={isMostrador}
                  onChange={(e) => setTxType(e.target.value as FinancialTransaction['type'])}
                  className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5"
                >
                  <option value="ingreso_venta">Ingreso / Abono</option>
                  {!isMostrador && <option value="gasto_operativo">Gasto</option>}
                  {(isOwner || isAdmin) && <option value="pago_nomina">Nómina</option>}
                </select>
                <select
                  value={
                    isMostrador
                      ? 'sj_creative'
                      : txType === 'pago_nomina'
                        ? 'nomina_consolidada'
                        : txLedger
                  }
                  disabled={isMostrador || txType === 'pago_nomina'}
                  onChange={(e) => setTxLedger(e.target.value as FinancialTransaction['ledger'])}
                  className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 font-semibold"
                >
                  <option value="sj_creative">SJ Creative</option>
                  {!isMostrador && <option value="el_artesano">El Artesano</option>}
                  {(isOwner || isAdmin) && <option value="nomina_consolidada">Nómina</option>}
                </select>
              </div>

              {effectiveTxType === 'ingreso_venta' && (
                <div className="space-y-1">
                  <label className="block text-[11px] font-bold text-slate-600">
                    Orden asociada (opcional · descuenta saldo automáticamente)
                  </label>
                  <select
                    value={txOrderId}
                    onChange={(e) => {
                      const oid = e.target.value;
                      setTxOrderId(oid);
                      const found = linkableOrders.find((o) => o.id === oid);
                      if (found) {
                        setTxAmount(found.balanceDue);
                        setTxCat(
                          found.negocioResponsable === 'sj_creative'
                            ? 'Cobro Láser'
                            : 'Cobro Carpintería'
                        );
                        setTxDesc(`Abono ${found.orderNumber} · ${found.clientName}`);
                      }
                    }}
                    className="w-full bg-[#F4FAFB] border border-[#CBE7EC] rounded-xl px-3 py-2.5 text-slate-800 font-semibold"
                  >
                    <option value="">Sin orden vinculada (venta directa / mostrador)</option>
                    {linkableOrders.map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.orderNumber} · {o.clientName} · Saldo {settings.currencySymbol}
                        {o.balanceDue.toLocaleString('es-CO')}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {(effectiveTxType === 'gasto_operativo' ||
                effectiveTxType === 'compra_proveedor' ||
                effectiveTxType === 'pago_nomina') && (
                <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/70 p-2.5">
                  <div className="text-[11px] font-bold text-slate-700">
                    ¿Este egreso sale de la caja hoy o es factura pendiente?
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setTxPaymentStatus('pagado')}
                      className={`px-2.5 py-2 rounded-xl text-[11px] font-bold border text-left transition ${
                        txPaymentStatus === 'pagado'
                          ? 'bg-emerald-50 border-emerald-400 text-emerald-900'
                          : 'bg-white border-slate-200 text-slate-600'
                      }`}
                    >
                      Pagado hoy
                      <span className="block text-[10px] font-normal opacity-80">
                        Descuenta de caja del día
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setTxPaymentStatus('pendiente_pago')}
                      className={`px-2.5 py-2 rounded-xl text-[11px] font-bold border text-left transition ${
                        txPaymentStatus === 'pendiente_pago'
                          ? 'bg-amber-50 border-amber-400 text-amber-900'
                          : 'bg-white border-slate-200 text-slate-600'
                      }`}
                    >
                      Factura pendiente
                      <span className="block text-[10px] font-normal opacity-80">
                        Por pagar · No toca caja hoy
                      </span>
                    </button>
                  </div>
                  {txPaymentStatus === 'pendiente_pago' && (
                    <div className="flex items-center gap-2 pt-1">
                      <label className="text-[11px] font-semibold text-amber-900 shrink-0">
                        Fecha vencimiento (opc.):
                      </label>
                      <input
                        type="date"
                        value={txDueDate}
                        onChange={(e) => setTxDueDate(e.target.value)}
                        className="flex-1 bg-white border border-amber-300 rounded-lg px-2.5 py-1.5 font-mono text-xs"
                      />
                    </div>
                  )}
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <input
                  type="text"
                  required
                  value={txCat}
                  onChange={(e) => setTxCat(e.target.value)}
                  placeholder="Categoría"
                  className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5"
                />
                <input
                  type="number"
                  min="1"
                  required
                  value={txAmount}
                  onChange={(e) => setTxAmount(parseFloat(e.target.value) || 0)}
                  placeholder="Monto ($)"
                  className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 font-mono font-bold"
                />
              </div>

              <select
                value={txMethod}
                onChange={(e) => {
                  setTxMethod(e.target.value as PaymentMethod);
                  setTxError(null);
                }}
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5"
              >
                <option value="efectivo">Efectivo</option>
                <option value="transferencia">Transferencia</option>
                <option value="nequi_daviplata">Nequi / Daviplata</option>
                <option value="consignacion">Consignación</option>
                <option value="tarjeta">Tarjeta</option>
              </select>

              {(txMethod === 'transferencia' ||
                txMethod === 'nequi_daviplata' ||
                txMethod === 'consignacion') && (
                <div className="rounded-xl bg-[#F4FAFB] border border-[#CBE7EC] p-3 space-y-2">
                  <div className="text-[11px] font-bold text-[#0E5D6D]">
                    Soporte obligatorio (Referencia mín. 4 caracteres o Foto) *
                  </div>
                  <input
                    type="text"
                    value={txRef}
                    onChange={(e) => {
                      setTxRef(e.target.value);
                      setTxError(null);
                    }}
                    placeholder="Nº aprobación / referencia (ej. M94821)"
                    className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 font-mono text-xs"
                  />
                  <div className="flex items-center justify-between gap-2">
                    <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-[#BDE0E8] text-[#0E5D6D] text-[11px] font-bold cursor-pointer hover:bg-[#EAF6F9]">
                      <Camera className="w-3.5 h-3.5" />
                      <span>{txReceiptUrl ? 'Cambiar comprobante' : 'Adjuntar captura'}</span>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={async (e) => {
                          const file = e.target.files?.[0];
                          if (!file) return;
                          try {
                            const compressed = await compressImageFile(file, 800, 0.60);
                            setTxReceiptUrl(compressed);
                            setTxReceiptName(file.name || 'comprobante.jpg');
                            setTxError(null);
                          } catch {
                            setTxError('No se pudo procesar la foto del comprobante.');
                          }
                          e.target.value = '';
                        }}
                      />
                    </label>
                    {txReceiptUrl && (
                      <span className="text-[11px] font-semibold text-emerald-700 truncate">
                        Comprobante listo
                      </span>
                    )}
                  </div>
                </div>
              )}

              <input
                type="text"
                required
                value={txDesc}
                onChange={(e) => setTxDesc(e.target.value)}
                placeholder="Descripción *"
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5"
              />

              {txError && (
                <div className="rounded-xl bg-rose-50 border border-rose-200 px-3 py-2 text-[11px] font-semibold text-rose-700">
                  {txError}
                </div>
              )}
            </div>

            <div className="shrink-0 border-t border-slate-100 bg-white px-6 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowTxModal(false)}
                className="px-4 py-2 text-xs font-semibold text-slate-500"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={isSavingTx}
                className="px-5 py-2.5 brand-teal-btn disabled:opacity-60 text-white font-bold rounded-xl text-xs"
              >
                {isSavingTx ? 'Guardando...' : 'Guardar'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Retiro de Gerencia Modal (Dueño en SJ Creative) */}
      {showWithdrawalModal && (
        <div
          onClick={() => setShowWithdrawalModal(false)}
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4 bg-slate-950/50 backdrop-blur-xs"
        >
          <form
            onSubmit={handleRecordWithdrawal}
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-t-3xl sm:rounded-3xl max-w-md w-full max-h-[85dvh] flex flex-col overflow-hidden shadow-2xl border border-amber-200"
          >
            <div className="h-1.5 w-full bg-amber-500 shrink-0" />
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between shrink-0">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Retiro de Gerencia Auditado (SJ)
                </h3>
                <p className="text-[11px] text-slate-500">
                  Se registra con hora exacta y nombre sin alterar ventas de mostrador.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowWithdrawalModal(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-6 py-4 pb-24 sm:pb-6 space-y-3 text-xs">
              <input
                type="number"
                min={1000}
                step={1000}
                required
                value={withdrawAmount}
                onChange={(e) => setWithdrawAmount(e.target.value)}
                placeholder="Monto a retirar (COP)"
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 font-mono text-sm font-bold"
              />
              <select
                value={withdrawMethod}
                onChange={(e) => setWithdrawMethod(e.target.value as PaymentMethod)}
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5"
              >
                <option value="efectivo">Efectivo en Caja SJ</option>
                <option value="nequi_daviplata">Nequi / Daviplata SJ</option>
                <option value="transferencia">Transferencia SJ</option>
              </select>
              <input
                type="text"
                required
                value={withdrawReason}
                onChange={(e) => setWithdrawReason(e.target.value)}
                placeholder="Motivo del retiro *"
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5"
              />
            </div>

            <div className="shrink-0 border-t border-slate-100 bg-white px-6 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowWithdrawalModal(false)}
                className="px-4 py-2 text-xs font-semibold text-slate-500"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={isSavingWithdrawal}
                className="px-5 py-2.5 bg-amber-600 hover:bg-amber-700 disabled:opacity-60 text-white font-bold rounded-xl text-xs"
              >
                {isSavingWithdrawal ? 'Registrando...' : 'Registrar Retiro'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Inter-Company Ledger & Blind Cash Close Audit View (Dueño 4444 & Admin 9999 ONLY) */}
      {(isOwner || isAdmin) && subView === 'intercompany' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Cuenta Corriente Inter-Empresas */}
          <div className="bg-white rounded-3xl border border-[#E2ECEF] p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
                  <ArrowLeftRight className="w-4 h-4 text-[#B47D44]" />
                  <span>Cuenta Corriente Inter-Empresas (SJ ↔ El Artesano)</span>
                </h2>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Órdenes internas facturadas a Tarifa de Transferencia (no alteran caja diaria SJ)
                </p>
              </div>
              <div className="text-right font-mono tabular-nums">
                <div className="text-[10px] font-sans font-bold uppercase text-amber-700">
                  Pendiente Cruce
                </div>
                <div className="text-base font-extrabold text-amber-800">
                  {settings.currencySymbol} {pendingInterCompanyTotal.toLocaleString('es-CO')}
                </div>
              </div>
            </div>

            {interCompanyEntries.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-200 p-6 text-center text-xs text-slate-400">
                Aún no hay micro-órdenes internas entre Taller El Artesano y SJ Creative.
              </div>
            ) : (
              <div className="space-y-2.5 max-h-[420px] overflow-y-auto pr-1">
                {interCompanyEntries.map((entry) => (
                  <div
                    key={entry.id}
                    className={`rounded-2xl border p-3.5 text-xs space-y-2 ${
                      entry.status === 'pendiente'
                        ? 'border-amber-200 bg-amber-50/40'
                        : 'border-slate-200 bg-slate-50/60'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-mono text-[10px] font-bold text-slate-500">
                          {entry.orderNumber} · {entry.date}
                        </div>
                        <div className="font-extrabold text-slate-900 truncate">{entry.title}</div>
                        <div className="text-[11px] text-slate-500 truncate">
                          {entry.materialSpecs}
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="font-mono font-extrabold text-slate-900 tabular-nums">
                          {settings.currencySymbol} {entry.totalTransferRate.toLocaleString('es-CO')}
                        </div>
                        <span
                          className={`inline-block mt-0.5 px-2 py-0.5 rounded text-[10px] font-bold ${
                            entry.status === 'conciliado'
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-amber-200 text-amber-900'
                          }`}
                        >
                          {entry.status === 'conciliado' ? 'Conciliado' : 'Pendiente'}
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200/70 text-[11px] text-slate-600">
                      <span className="font-mono tabular-nums">
                        Mat: ${entry.materialCost.toLocaleString('es-CO')} + Máq: $
                        {entry.machineWearCost.toLocaleString('es-CO')} + Margen{' '}
                        {entry.minMarginPct}%
                      </span>
                      {entry.status === 'pendiente' && (
                        <button
                          type="button"
                          onClick={() => reconcileInterCompanyEntry(entry.id)}
                          className="px-2.5 py-1 rounded-lg bg-[#229BB1] hover:bg-[#198296] text-white font-bold inline-flex items-center gap-1"
                        >
                          <CheckCircle2 className="w-3 h-3" />
                          <span>Conciliar</span>
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Historial de Cierres de Caja Ciegos */}
          <div className="bg-white rounded-3xl border border-[#E2ECEF] p-5 space-y-4">
            <div>
              <h2 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
                <Lock className="w-4 h-4 text-[#179BAE]" />
                <span>Historial de Cierres de Turno Ciegos (Mostrador SJ)</span>
              </h2>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Conteo ciego declarado vs. saldo esperado en efectivo y Nequi / Bancolombia
              </p>
            </div>

            {blindCashCloses.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-200 p-6 text-center text-xs text-slate-400">
                Todavía no se han registrado cierres ciegos de turno.
              </div>
            ) : (
              <div className="space-y-2.5 max-h-[420px] overflow-y-auto pr-1">
                {blindCashCloses.map((rec) => {
                  const isExact = rec.totalDiff === 0;
                  const isShort = rec.totalDiff < 0;
                  return (
                    <div
                      key={rec.id}
                      className={`rounded-2xl border p-3.5 text-xs space-y-2 ${
                        isExact
                          ? 'border-emerald-200 bg-emerald-50/40'
                          : isShort
                            ? 'border-rose-200 bg-rose-50/50'
                            : 'border-amber-200 bg-amber-50/40'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <div className="font-extrabold text-slate-900">
                            {rec.closedBy} · {rec.date}
                          </div>
                          <div className="text-[10px] text-slate-500">
                            {new Date(rec.closedAtIso).toLocaleTimeString('es-CO', {
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </div>
                        </div>
                        <span
                          className={`px-2.5 py-1 rounded-lg font-mono text-[11px] font-extrabold tabular-nums ${
                            isExact
                              ? 'bg-emerald-100 text-emerald-800'
                              : isShort
                                ? 'bg-rose-100 text-rose-800'
                                : 'bg-amber-100 text-amber-900'
                          }`}
                        >
                          {isExact
                            ? 'CUADRE EXACTO'
                            : `${rec.totalDiff > 0 ? '+' : ''}${settings.currencySymbol} ${rec.totalDiff.toLocaleString('es-CO')}`}
                        </span>
                      </div>

                      <div className="grid grid-cols-2 gap-2 font-mono text-[11px] tabular-nums bg-white/80 rounded-xl p-2.5 border border-slate-200/70">
                        <div>
                          <span className="font-sans text-[10px] text-slate-500 block">
                            Efectivo (Contado / Esp.)
                          </span>
                          <strong>
                            ${rec.countedCash.toLocaleString('es-CO')} / $
                            {rec.expectedCash.toLocaleString('es-CO')}
                          </strong>
                        </div>
                        <div>
                          <span className="font-sans text-[10px] text-slate-500 block">
                            Transf. (Contado / Esp.)
                          </span>
                          <strong>
                            ${rec.countedTransfers.toLocaleString('es-CO')} / $
                            {rec.expectedTransfers.toLocaleString('es-CO')}
                          </strong>
                        </div>
                      </div>
                      {rec.notes && (
                        <p className="text-[11px] text-slate-600 italic">Nota: {rec.notes}</p>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Modal: Cierre de Turno Ciego (Mostrador SJ 1111, Dueño 4444 & Admin 9999) */}
      {showBlindCloseModal && (
        <div
          onClick={() => setShowBlindCloseModal(false)}
          className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-xs flex items-end sm:items-center justify-center sm:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-t-3xl sm:rounded-3xl border border-slate-200 max-w-md w-full max-h-[85dvh] flex flex-col overflow-hidden shadow-2xl"
          >
            <div className="h-1.5 w-full brand-teal-btn shrink-0" />
            <div className="px-6 py-4 border-b border-slate-100 flex items-start justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-slate-900 text-[#67D5E8] flex items-center justify-center shrink-0">
                  <Lock className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-extrabold text-slate-900">
                    Cierre de Turno Ciego · Caja SJ
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    {blindCloseResult
                      ? 'Arqueo calculado y enviado al historial del Dueño'
                      : 'Digita el conteo real antes de revelar los saldos esperados'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowBlindCloseModal(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {!blindCloseResult ? (
              <form
                onSubmit={handleSubmitBlindClose}
                className="flex flex-col flex-1 min-h-0"
              >
                <div className="flex-1 overflow-y-auto px-6 py-4 pb-24 sm:pb-6 space-y-3 text-xs">
                  <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 text-[11px] text-amber-900 flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                    <span>
                      Por control de arqueo, los saldos esperados permanecen ocultos hasta que
                      confirmes el efectivo físico en gaveta y el total recibido en Nequi /
                      Bancolombia.
                    </span>
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      1. Efectivo físico contado en caja (COP) *
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="500"
                      required
                      value={blindCountedCash}
                      onChange={(e) => setBlindCountedCash(e.target.value)}
                      placeholder="Ej: 245000"
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 font-mono text-sm font-extrabold text-slate-900"
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      2. Total Transferencias / Nequi / Bancolombia hoy (COP) *
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="500"
                      required
                      value={blindCountedTransfers}
                      onChange={(e) => setBlindCountedTransfers(e.target.value)}
                      placeholder="Ej: 180000"
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 font-mono text-sm font-extrabold text-slate-900"
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      Observación de turno (opcional)
                    </label>
                    <textarea
                      rows={2}
                      value={blindCloseNotes}
                      onChange={(e) => setBlindCloseNotes(e.target.value)}
                      placeholder="Ej: Novedades de cambio, base inicial..."
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5"
                    />
                  </div>

                  {blindError && (
                    <div className="rounded-xl bg-rose-50 border border-rose-200 px-3 py-2 text-[11px] font-semibold text-rose-700">
                      {blindError}
                    </div>
                  )}
                </div>

                <div className="shrink-0 border-t border-slate-100 bg-white px-6 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] flex justify-end gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() => setShowBlindCloseModal(false)}
                    className="px-4 py-2 font-semibold text-slate-500"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={isSavingBlindClose}
                    className="px-5 py-2.5 bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white font-bold rounded-xl"
                  >
                    {isSavingBlindClose ? 'Registrando arqueo...' : 'Revelar Cuadre y Registrar Arqueo'}
                  </button>
                </div>
              </form>
            ) : (
              <div className="flex flex-col flex-1 min-h-0">
                <div className="flex-1 overflow-y-auto px-6 py-4 pb-24 sm:pb-6 space-y-3 text-xs">
                  <div
                    className={`rounded-2xl p-4 border text-center ${
                      blindCloseResult.totalDiff === 0
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                        : blindCloseResult.totalDiff < 0
                          ? 'bg-rose-50 border-rose-200 text-rose-900'
                          : 'bg-amber-50 border-amber-200 text-amber-900'
                    }`}
                  >
                    <div className="text-[11px] font-bold uppercase tracking-wide">
                      Resultado del Arqueo Ciego
                    </div>
                    <div className="text-xl font-black font-mono mt-1 tabular-nums">
                      {blindCloseResult.totalDiff === 0
                        ? 'CUADRE EXACTO ($0)'
                        : `${blindCloseResult.totalDiff > 0 ? 'SOBRANTE +' : 'FALTANTE '}${settings.currencySymbol} ${blindCloseResult.totalDiff.toLocaleString('es-CO')}`}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5 font-mono tabular-nums">
                    <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 space-y-1">
                      <div className="font-sans text-[10px] font-bold uppercase text-slate-500">
                        Efectivo Gaveta
                      </div>
                      <div className="text-[11px] text-slate-600">
                        Contado: <strong>${blindCloseResult.countedCash.toLocaleString('es-CO')}</strong>
                      </div>
                      <div className="text-[11px] text-slate-600">
                        Esperado: <strong>${blindCloseResult.expectedCash.toLocaleString('es-CO')}</strong>
                      </div>
                      <div
                        className={`text-xs font-extrabold ${
                          blindCloseResult.cashDiff === 0
                            ? 'text-emerald-700'
                            : blindCloseResult.cashDiff < 0
                              ? 'text-rose-700'
                              : 'text-amber-700'
                        }`}
                      >
                        Dif: {blindCloseResult.cashDiff >= 0 ? '+' : ''}
                        ${blindCloseResult.cashDiff.toLocaleString('es-CO')}
                      </div>
                    </div>

                    <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 space-y-1">
                      <div className="font-sans text-[10px] font-bold uppercase text-slate-500">
                        Transferencias
                      </div>
                      <div className="text-[11px] text-slate-600">
                        Contado:{' '}
                        <strong>${blindCloseResult.countedTransfers.toLocaleString('es-CO')}</strong>
                      </div>
                      <div className="text-[11px] text-slate-600">
                        Esperado:{' '}
                        <strong>${blindCloseResult.expectedTransfers.toLocaleString('es-CO')}</strong>
                      </div>
                      <div
                        className={`text-xs font-extrabold ${
                          blindCloseResult.transferDiff === 0
                            ? 'text-emerald-700'
                            : blindCloseResult.transferDiff < 0
                              ? 'text-rose-700'
                              : 'text-amber-700'
                        }`}
                      >
                        Dif: {blindCloseResult.transferDiff >= 0 ? '+' : ''}
                        ${blindCloseResult.transferDiff.toLocaleString('es-CO')}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="shrink-0 border-t border-slate-100 bg-white px-6 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
                  <button
                    type="button"
                    onClick={() => setShowBlindCloseModal(false)}
                    className="w-full py-2.5 bg-[#229BB1] hover:bg-[#198296] text-white font-bold rounded-xl text-xs"
                  >
                    Finalizar Turno
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Add Receipt & Receipt Viewer Modals */}
      <AddCashReceiptModal
        isOpen={showReceiptModal}
        allowExpenses={!isMostrador}
        lockedLedger={isMostrador ? 'sj_creative' : undefined}
        defaultLedger={
          isMostrador ? 'sj_creative' : activeLedger === 'el_artesano' ? 'el_artesano' : 'sj_creative'
        }
        onClose={() => setShowReceiptModal(false)}
        onSave={async (tx) => {
          await addTransaction({
            ...tx,
            type: isMostrador ? 'ingreso_venta' : tx.type,
            ledger: isMostrador ? 'sj_creative' : tx.ledger,
          });
          setSubView('receipts');
        }}
      />

      <CashReceiptViewerModal
        receipt={viewingReceipt}
        onClose={() => setViewingReceipt(null)}
        onDelete={isMostrador ? undefined : deleteTransaction}
      />
    </div>
  );
};
