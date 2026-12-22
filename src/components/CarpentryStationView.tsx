import React, { useMemo, useState } from 'react';
import {
  Hammer,
  Clock,
  CheckCircle2,
  X,
  LayoutGrid,
  QrCode,
  ChevronDown,
} from 'lucide-react';
import { useWorkshop } from '../context/WorkshopContext';
import { WorkOrder } from '../types';
import { getSimpleStatusMeta } from '../lib/statusTheme';

interface CarpentryStationViewProps {
  onOpenOrderInDespiece?: (order: WorkOrder, targetTab: 'editor' | 'labels') => void;
}

export const CarpentryStationView: React.FC<CarpentryStationViewProps> = ({
  onOpenOrderInDespiece,
}) => {
  const {
    workstationProfile,
    currentUser,
    staffMembers,
    workOrders,
    hasPermission,
    delegateArtesanoOrder,
    reportCarpentryExecution,
  } = useWorkshop();

  const isAuxiliar = workstationProfile === 'auxiliar_carpinteria';
  const isOwnerOrAdmin = workstationProfile === 'dueno' || workstationProfile === 'admin_tecnico';
  // Only Dueño (4444) and Admin Técnico (9999) can delegate or reassign carpentry orders
  const canDelegate = isOwnerOrAdmin && hasPermission('ot.delegar_artesano');
  const canOperateCarpentry = isAuxiliar || isOwnerOrAdmin || hasPermission('ot.operar_carpinteria');

  const carpentryWorkers = useMemo(
    () =>
      staffMembers.filter(
        (s) =>
          s.active &&
          (s.role === 'maestro_corte' ||
            s.role === 'carpintero_jefe' ||
            s.role === 'auxiliar_taller')
      ),
    [staffMembers]
  );

  const artesanoOrders = useMemo(
    () =>
      workOrders.filter(
        (o) => o.negocioResponsable === 'el_artesano' && o.status !== 'entregado'
      ),
    [workOrders]
  );

  const delegationInbox = useMemo(
    () =>
      canDelegate
        ? artesanoOrders.filter((o) => o.status === 'pendiente_delegacion' || !o.assignedWorkerId)
        : [],
    [artesanoOrders, canDelegate]
  );

  const activeCarpentryQueue = useMemo(() => {
    const delegated = artesanoOrders.filter(
      (o) => o.status !== 'pendiente_delegacion' && Boolean(o.assignedWorkerId)
    );
    if (isOwnerOrAdmin || isAuxiliar) return delegated;
    return delegated.filter((o) => o.assignedWorkerId === currentUser.id);
  }, [artesanoOrders, isOwnerOrAdmin, isAuxiliar, currentUser.id]);

  const [selectedOrder, setSelectedOrder] = useState<WorkOrder | null>(null);
  const [hoursLogged, setHoursLogged] = useState<number>(3);
  const [notes, setNotes] = useState<string>('');
  const [markCompleted, setMarkCompleted] = useState<boolean>(false);
  const [previewPhoto, setPreviewPhoto] = useState<string | null>(null);

  const handleOpenProgress = (order: WorkOrder) => {
    setSelectedOrder(order);
    setHoursLogged(2);
    setNotes('');
    setMarkCompleted(false);
  };

  const handleSubmitProgress = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedOrder) return;
    await reportCarpentryExecution(selectedOrder.id, {
      hoursLogged,
      notes,
      markCompleted,
    });
    setSelectedOrder(null);
  };

  return (
    <div className="space-y-6">
      {/* Compact Delegation Queue (only shown when items exist) */}
      {canDelegate && delegationInbox.length > 0 && (
        <section className="bg-white rounded-3xl p-6 border border-slate-200 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-slate-400" />
              <span>Pendientes por delegar ({delegationInbox.length})</span>
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {delegationInbox.map((order) => (
              <div
                key={order.id}
                className="p-4 rounded-2xl border border-slate-200 bg-slate-50/70 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="font-bold text-sm text-slate-900 truncate">{order.title}</div>
                  <div className="text-xs text-slate-500 truncate">{order.clientName}</div>
                </div>
                <select
                  defaultValue=""
                  onChange={(e) => {
                    if (e.target.value) delegateArtesanoOrder(order.id, e.target.value);
                  }}
                  className="bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-semibold text-slate-800 shrink-0"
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
        </section>
      )}

      {/* Active Carpentry Orders */}
      {activeCarpentryQueue.length === 0 ? (
        <div className="bg-white rounded-3xl border border-slate-200 py-14 text-center space-y-1.5">
          <Hammer className="w-8 h-8 text-slate-300 mx-auto" />
          <p className="text-sm font-bold text-slate-800">Sin órdenes activas</p>
          <p className="text-xs text-slate-500">Las órdenes delegadas aparecerán aquí.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {activeCarpentryQueue.map((order) => {
            const statusMeta = getSimpleStatusMeta(order);
            const coverPhoto = order.referencePhotos?.[0]?.url;
            const pieceCount = order.carpentryDespiece?.pieces.length || 0;

            return (
              <article
                key={order.id}
                className="bg-white rounded-3xl border border-slate-200 overflow-hidden flex flex-col"
              >
                {/* Photo (only when available) + Summary */}
                <div className="flex items-start gap-3.5 p-4 sm:p-5">
                  {coverPhoto && (
                    <button
                      type="button"
                      onClick={() => setPreviewPhoto(coverPhoto)}
                      className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-slate-100 overflow-hidden shrink-0 flex items-center justify-center border border-slate-200"
                    >
                      <img
                        src={coverPhoto}
                        alt={order.title}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    </button>
                  )}

                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span
                        className={`inline-flex items-center gap-1.5 font-semibold ${statusMeta.textClass}`}
                      >
                        <span className={`w-2 h-2 rounded-full ${statusMeta.dotClass}`} />
                        <span>{statusMeta.label}</span>
                      </span>
                      <span className="font-mono text-slate-400">{order.orderNumber}</span>
                    </div>

                    <h3 className="text-base font-bold text-slate-900 leading-snug truncate">
                      {order.title}
                    </h3>

                    <div className="text-xs text-slate-500 truncate">
                      {order.clientName} · {order.assignedWorkerName || 'Sin asignar'}
                    </div>
                  </div>
                </div>

                {/* Primary Actions */}
                <div className="px-5 pb-4 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={!canOperateCarpentry && !canDelegate}
                    onClick={() => handleOpenProgress(order)}
                    className="flex-1 min-h-[42px] px-4 bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white text-xs font-bold rounded-xl inline-flex items-center justify-center gap-1.5"
                  >
                    <Clock className="w-3.5 h-3.5" />
                    <span>Registrar avance</span>
                  </button>

                  {onOpenOrderInDespiece && pieceCount > 0 && (
                    <button
                      type="button"
                      onClick={() => onOpenOrderInDespiece(order, 'editor')}
                      className="min-h-[42px] px-3.5 bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold rounded-xl inline-flex items-center gap-1.5"
                    >
                      <LayoutGrid className="w-3.5 h-3.5" />
                      <span>Plano 2D</span>
                    </button>
                  )}
                </div>

                {/* Progressive Disclosure: Despiece Table & Reassignment */}
                <details className="group border-t border-slate-100">
                  <summary className="px-5 py-3 text-xs font-semibold text-slate-500 hover:text-slate-800 cursor-pointer flex items-center justify-between list-none">
                    <span>
                      {pieceCount > 0 ? `Ver despiece (${pieceCount} piezas)` : 'Opciones de orden'}
                    </span>
                    <ChevronDown className="w-4 h-4 text-slate-400 group-open:rotate-180 transition-transform" />
                  </summary>
                  <div className="px-5 pb-5 pt-2 space-y-3 border-t border-slate-100 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      {canDelegate && (
                        <select
                          value={order.assignedWorkerId || ''}
                          onChange={(e) => {
                            if (e.target.value) delegateArtesanoOrder(order.id, e.target.value);
                          }}
                          className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-1.5 text-xs font-semibold text-slate-700"
                        >
                          {carpentryWorkers.map((w) => (
                            <option key={w.id} value={w.id}>
                              {w.name}
                            </option>
                          ))}
                        </select>
                      )}

                      {onOpenOrderInDespiece && pieceCount > 0 && (
                        <button
                          type="button"
                          onClick={() => onOpenOrderInDespiece(order, 'labels')}
                          className="px-3 py-1.5 bg-slate-50 border border-slate-200 hover:bg-slate-100 text-slate-700 font-semibold rounded-xl inline-flex items-center gap-1.5"
                        >
                          <QrCode className="w-3.5 h-3.5" />
                          <span>Etiquetas QR</span>
                        </button>
                      )}
                    </div>

                    {order.carpentryDespiece && pieceCount > 0 && (
                      <div className="space-y-1.5 max-h-48 overflow-y-auto">
                        {order.carpentryDespiece.pieces.map((p) => (
                          <div
                            key={p.id}
                            className="flex items-center justify-between py-1.5 border-b border-slate-100 last:border-0"
                          >
                            <span className="font-semibold text-slate-800 truncate">
                              {p.quantity}× {p.pieceName}
                            </span>
                            <span className="font-mono text-slate-500 tabular-nums shrink-0">
                              {p.lengthMm}×{p.widthMm} mm
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </details>
              </article>
            );
          })}
        </div>
      )}

      {/* Report Progress Modal */}
      {selectedOrder && (
        <div
          onClick={() => setSelectedOrder(null)}
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-2 sm:p-4 bg-slate-950/50 backdrop-blur-xs"
        >
          <form
            onSubmit={handleSubmitProgress}
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-3xl max-w-md w-full max-h-[85dvh] flex flex-col overflow-hidden shadow-2xl border border-slate-200"
          >
            <div className="shrink-0 flex items-center justify-between px-6 py-4 border-b border-slate-100">
              <h3 className="text-base font-bold text-slate-900 truncate pr-2">{selectedOrder.title}</h3>
              <button
                type="button"
                onClick={() => setSelectedOrder(null)}
                className="p-1.5 text-slate-400 hover:text-slate-700 shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-6 py-4 space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-600 mb-1">Horas trabajadas</label>
                <input
                  type="number"
                  step="0.5"
                  min="0.5"
                  required
                  value={hoursLogged}
                  onChange={(e) => setHoursLogged(parseFloat(e.target.value) || 0)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 font-mono"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-600 mb-1">Nota (opcional)</label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Ej: Armado listo"
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5"
                />
              </div>

              <label className="flex items-center gap-2 font-semibold text-slate-800 cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={markCompleted}
                  onChange={(e) => setMarkCompleted(e.target.checked)}
                  className="rounded border-slate-300 text-emerald-600"
                />
                <span>
                  {isAuxiliar
                    ? 'Avance listo para revisión del Dueño (no cierra la orden)'
                    : 'Marcar como terminado / listo para entrega'}
                </span>
              </label>
            </div>

            <div className="shrink-0 flex justify-end gap-2 px-6 py-3.5 pb-[max(0.875rem,env(safe-area-inset-bottom))] border-t border-slate-100 bg-slate-50/70">
              <button
                type="button"
                onClick={() => setSelectedOrder(null)}
                className="px-4 py-2 text-xs font-semibold text-slate-500"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="px-5 py-2.5 bg-slate-900 hover:bg-slate-800 text-white font-bold rounded-xl text-xs inline-flex items-center gap-1.5"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>Guardar</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Photo Lightbox */}
      {previewPhoto && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/90 flex items-center justify-center p-4"
          onClick={() => setPreviewPhoto(null)}
        >
          <img
            src={previewPhoto}
            alt="Referencia"
            referrerPolicy="no-referrer"
            className="max-w-full max-h-[85vh] rounded-2xl object-contain"
          />
        </div>
      )}
    </div>
  );
};
