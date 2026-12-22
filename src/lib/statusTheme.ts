import { OperationalWorkOrder, WorkOrder, WorkOrderStatus } from '../types';

export type SimpleOrderState = 'pendiente' | 'en_proceso' | 'terminado';

export interface SimpleStatusMeta {
  state: SimpleOrderState;
  label: string;
  dotClass: string;
  badgeClass: string;
  surfaceClass: string;
  borderClass: string;
  textClass: string;
}

export const SIMPLE_STATUS_META: Record<SimpleOrderState, SimpleStatusMeta> = {
  pendiente: {
    state: 'pendiente',
    label: 'Pendiente',
    dotClass: 'bg-slate-400',
    badgeClass: 'bg-slate-100 text-slate-700 border-slate-200',
    surfaceClass: 'bg-slate-50',
    borderClass: 'border-slate-200',
    textClass: 'text-slate-600',
  },
  en_proceso: {
    state: 'en_proceso',
    label: 'En proceso',
    dotClass: 'bg-amber-500',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
    surfaceClass: 'bg-amber-50/70',
    borderClass: 'border-amber-200',
    textClass: 'text-amber-700',
  },
  terminado: {
    state: 'terminado',
    label: 'Terminado',
    dotClass: 'bg-emerald-500',
    badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    surfaceClass: 'bg-emerald-50/70',
    borderClass: 'border-emerald-200',
    textClass: 'text-emerald-700',
  },
};

export function getSimpleStatusFromOrderStatus(status: WorkOrderStatus): SimpleOrderState {
  if (status === 'listo_entrega' || status === 'entregado') {
    return 'terminado';
  }
  if (
    status === 'preparacion_dxf' ||
    status === 'despiece_manual' ||
    status === 'mecanizado' ||
    status === 'carpinteria_ensamble' ||
    status === 'acabados'
  ) {
    return 'en_proceso';
  }
  return 'pendiente';
}

export function getSimpleOrderState(
  order: Pick<WorkOrder | OperationalWorkOrder, 'status' | 'taskTracking'>
): SimpleOrderState {
  if (
    order.status === 'listo_entrega' ||
    order.status === 'entregado' ||
    order.taskTracking?.state === 'terminada'
  ) {
    return 'terminado';
  }
  if (order.taskTracking?.state === 'en_proceso') {
    return 'en_proceso';
  }
  if (order.taskTracking?.state === 'pausada') {
    return 'pendiente';
  }
  return getSimpleStatusFromOrderStatus(order.status);
}

export function getSimpleStatusMeta(
  order: Pick<WorkOrder | OperationalWorkOrder, 'status' | 'taskTracking'>
): SimpleStatusMeta {
  if (order.status === 'pendiente_validacion_abono') {
    return {
      state: 'pendiente',
      label: 'Pendiente validación / Abono',
      dotClass: 'bg-amber-500',
      badgeClass: 'bg-amber-50 text-amber-900 border-amber-300',
      surfaceClass: 'bg-amber-50/70',
      borderClass: 'border-amber-300',
      textClass: 'text-amber-800',
    };
  }
  if (order.status === 'cancelado') {
    return {
      state: 'pendiente',
      label: 'Cancelado',
      dotClass: 'bg-rose-500',
      badgeClass: 'bg-rose-50 text-rose-800 border-rose-200',
      surfaceClass: 'bg-rose-50/60',
      borderClass: 'border-rose-200',
      textClass: 'text-rose-700',
    };
  }
  return SIMPLE_STATUS_META[getSimpleOrderState(order)];
}
