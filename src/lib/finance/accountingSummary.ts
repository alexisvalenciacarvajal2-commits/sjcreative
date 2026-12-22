import { FinancialTransaction, WorkOrder } from '../../types';
import { getColombiaDateIso } from '../dateColombia';

export interface UnifiedAccountingSummary {
  todayIso: string;
  monthPrefix: string;
  // Monthly KPIs (Single Source of Truth)
  monthIncomeSJ: number;
  monthIncomeArt: number;
  monthIncomeTotal: number;
  monthExpenseSJ: number;
  monthExpenseArt: number;
  monthExpenseNomina: number;
  monthExpenseTotal: number;
  monthWithdrawalsTotal: number;
  monthNetProfit: number;
  // Cumulative ledger totals (all recorded transactions)
  sjIncome: number;
  sjExpense: number;
  sjNet: number;
  artIncome: number;
  artExpense: number;
  artNet: number;
  nominaTotal: number;
  withdrawalsTotal: number;
  consolidatedNet: number;
  // Daily cash drawer KPIs (Caja Hoy)
  todayIncomeSJ: number;
  todayIncomeArt: number;
  todayIncomeTotal: number;
  todayCashIncome: number;
  todayDigitalIncome: number;
  todayCashExpense: number;
  todayWithdrawals: number;
  expectedDrawerCash: number;
  // Accounts Receivable (Por Cobrar) & Accounts Payable (Facturas Pendientes)
  pendingSJ: number;
  pendingArt: number;
  pendingTotal: number;
  pendingOrdersCount: number;
  pendingBillsTotal: number;
  pendingBillsCount: number;
}

export function computeAccountingSummary(
  transactions: FinancialTransaction[],
  workOrders: WorkOrder[],
  now: Date = new Date()
): UnifiedAccountingSummary {
  const todayIso = getColombiaDateIso(now);
  const monthPrefix = todayIso.slice(0, 7);

  let monthIncomeSJ = 0;
  let monthIncomeArt = 0;
  let monthExpenseSJ = 0;
  let monthExpenseArt = 0;
  let monthExpenseNomina = 0;
  let monthWithdrawalsTotal = 0;

  let sjIncome = 0;
  let sjExpense = 0;
  let artIncome = 0;
  let artExpense = 0;
  let nominaTotal = 0;
  let withdrawalsTotal = 0;

  let todayIncomeSJ = 0;
  let todayIncomeArt = 0;
  let todayCashIncome = 0;
  let todayDigitalIncome = 0;
  let todayCashExpense = 0;
  let todayWithdrawals = 0;
  let pendingBillsTotal = 0;
  let pendingBillsCount = 0;

  for (const t of transactions) {
    const amt = Math.max(0, Number(t.amount) || 0);
    const txDate = (t.date || '').slice(0, 10);
    const isThisMonth = txDate.startsWith(monthPrefix);
    const isToday = txDate === todayIso;

    // Facturas pendientes / Cuentas por pagar NO descuentan de la caja del día hasta marcarse como pagadas
    if (
      t.paymentStatus === 'pendiente_pago' &&
      (t.type === 'gasto_operativo' || t.type === 'compra_proveedor' || t.type === 'pago_nomina')
    ) {
      pendingBillsTotal += amt;
      pendingBillsCount += 1;
      continue;
    }

    if (t.type === 'ingreso_venta') {
      if (t.ledger === 'sj_creative') {
        sjIncome += amt;
        if (isThisMonth) monthIncomeSJ += amt;
        if (isToday) todayIncomeSJ += amt;
      } else if (t.ledger === 'el_artesano') {
        artIncome += amt;
        if (isThisMonth) monthIncomeArt += amt;
        if (isToday) todayIncomeArt += amt;
      } else {
        // Fallback if ledger is consolidated
        sjIncome += amt;
        if (isThisMonth) monthIncomeSJ += amt;
        if (isToday) todayIncomeSJ += amt;
      }

      if (isToday) {
        if (t.paymentMethod === 'efectivo') {
          todayCashIncome += amt;
        } else {
          todayDigitalIncome += amt;
        }
      }
    } else if (t.type === 'retiro_gerencia') {
      withdrawalsTotal += amt;
      if (isThisMonth) monthWithdrawalsTotal += amt;
      if (isToday && t.paymentMethod === 'efectivo') {
        todayWithdrawals += amt;
      }
    } else if (t.ledger === 'nomina_consolidada' || t.type === 'pago_nomina') {
      nominaTotal += amt;
      if (isThisMonth) monthExpenseNomina += amt;
      if (isToday && t.paymentMethod === 'efectivo') {
        todayCashExpense += amt;
      }
    } else {
      // gasto_operativo or compra_proveedor
      if (t.ledger === 'sj_creative') {
        sjExpense += amt;
        if (isThisMonth) monthExpenseSJ += amt;
      } else {
        artExpense += amt;
        if (isThisMonth) monthExpenseArt += amt;
      }
      if (isToday && t.paymentMethod === 'efectivo') {
        todayCashExpense += amt;
      }
    }
  }

  let pendingSJ = 0;
  let pendingArt = 0;
  let pendingOrdersCount = 0;

  for (const o of workOrders) {
    if (o.status === 'cancelado') continue;
    const bal = Math.max(0, Number(o.balanceDue) || 0);
    if (bal <= 0) continue;
    pendingOrdersCount++;
    if (o.negocioResponsable === 'sj_creative') {
      pendingSJ += bal;
    } else {
      pendingArt += bal;
    }
  }

  const monthIncomeTotal = monthIncomeSJ + monthIncomeArt;
  const monthExpenseTotal = monthExpenseSJ + monthExpenseArt + monthExpenseNomina;
  const monthNetProfit = monthIncomeTotal - monthExpenseTotal;

  const sjNet = sjIncome - sjExpense;
  const artNet = artIncome - artExpense;
  const consolidatedNet = sjNet + artNet - nominaTotal;

  const todayIncomeTotal = todayIncomeSJ + todayIncomeArt;
  const expectedDrawerCash = Math.max(0, todayCashIncome - todayWithdrawals - todayCashExpense);
  const pendingTotal = pendingSJ + pendingArt;

  return {
    todayIso,
    monthPrefix,
    monthIncomeSJ,
    monthIncomeArt,
    monthIncomeTotal,
    monthExpenseSJ,
    monthExpenseArt,
    monthExpenseNomina,
    monthExpenseTotal,
    monthWithdrawalsTotal,
    monthNetProfit,
    sjIncome,
    sjExpense,
    sjNet,
    artIncome,
    artExpense,
    artNet,
    nominaTotal,
    withdrawalsTotal,
    consolidatedNet,
    todayIncomeSJ,
    todayIncomeArt,
    todayIncomeTotal,
    todayCashIncome,
    todayDigitalIncome,
    todayCashExpense,
    todayWithdrawals,
    expectedDrawerCash,
    pendingSJ,
    pendingArt,
    pendingTotal,
    pendingOrdersCount,
    pendingBillsTotal,
    pendingBillsCount,
  };
}
