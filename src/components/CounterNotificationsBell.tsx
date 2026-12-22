import React, { useEffect, useRef, useState } from 'react';
import { Bell, CheckCircle2, AlertTriangle, CheckCheck, ArrowRight, ShoppingBag } from 'lucide-react';
import { useWorkshop } from '../context/WorkshopContext';

interface CounterNotificationsBellProps {
  onNavigateToOrders: (orderId?: string) => void;
}

export const CounterNotificationsBell: React.FC<CounterNotificationsBellProps> = ({
  onNavigateToOrders,
}) => {
  const {
    notifications,
    unreadNotificationsCount,
    markNotificationRead,
    markAllNotificationsRead,
  } = useWorkshop();

  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [open]);

  const formatTime = (iso: string) => {
    try {
      return new Date(iso).toLocaleTimeString('es-CO', {
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return '';
    }
  };

  return (
    <div className="relative" ref={containerRef}>
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="relative min-h-[40px] min-w-[40px] px-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 flex items-center justify-center gap-1.5 transition-colors"
        aria-label={`Notificaciones de taller (${unreadNotificationsCount} sin leer)`}
        title="Alertas en tiempo real (Pedidos Portal, órdenes listas y material)"
      >
        <Bell className="w-4 h-4 text-slate-700 shrink-0" />
        {unreadNotificationsCount > 0 && (
          <span className="font-mono text-[11px] font-black text-white bg-red-600 rounded-md px-1.5 py-0.5 leading-none tabular-nums">
            {unreadNotificationsCount > 99 ? '99+' : unreadNotificationsCount}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 mt-2 w-80 sm:w-96 bg-white rounded-2xl border border-slate-200 shadow-2xl z-50 overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between gap-2 bg-slate-50/80">
            <div>
              <div className="text-xs font-extrabold text-slate-900">
                Avisos en Tiempo Real
              </div>
              <div className="text-[11px] text-slate-500">
                Portal Público (/portal) y estación láser
              </div>
            </div>
            {unreadNotificationsCount > 0 && (
              <button
                type="button"
                onClick={markAllNotificationsRead}
                className="text-[11px] font-bold text-[#179BAE] hover:text-[#0F6E7A] inline-flex items-center gap-1 whitespace-nowrap"
              >
                <CheckCheck className="w-3.5 h-3.5" />
                <span>Leer todas</span>
              </button>
            )}
          </div>

          <div className="max-h-96 overflow-y-auto divide-y divide-slate-100">
            {notifications.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500">
                Sin avisos recientes. Aquí llegarán al instante los pedidos del Portal Público y las órdenes listas de la láser.
              </div>
            ) : (
              notifications.slice(0, 20).map((notif) => {
                const isReady = notif.type === 'orden_lista';
                const isPortal = notif.type === 'nuevo_pedido_portal';
                return (
                  <div
                    key={notif.id}
                    className={`p-3.5 flex items-start gap-3 transition-colors ${
                      notif.read
                        ? 'bg-white'
                        : isPortal
                          ? 'bg-amber-50/80'
                          : 'bg-[#F0FBFD]/70'
                    }`}
                  >
                    <div
                      className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 mt-0.5 ${
                        isReady
                          ? 'bg-emerald-100 text-emerald-700'
                          : isPortal
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-amber-100 text-amber-700'
                      }`}
                    >
                      {isReady ? (
                        <CheckCircle2 className="w-4 h-4" />
                      ) : isPortal ? (
                        <ShoppingBag className="w-4 h-4" />
                      ) : (
                        <AlertTriangle className="w-4 h-4" />
                      )}
                    </div>

                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2 text-[11px]">
                        <span className="font-mono font-extrabold text-slate-900 tabular-nums">
                          {notif.orderNumber}
                        </span>
                        <span className="font-mono text-slate-400 tabular-nums">
                          {formatTime(notif.createdAtIso)}
                        </span>
                      </div>
                      <p className="text-xs text-slate-800 font-semibold mt-0.5 leading-snug">
                        {notif.message}
                      </p>
                      <div className="mt-2 flex items-center justify-between gap-2">
                        <span className="text-[11px] text-slate-500 truncate">
                          {isPortal
                            ? 'Portal Público (/portal)'
                            : notif.negocioId === 'sj_creative'
                              ? 'SJ Creative'
                              : 'El Artesano'}{' '}
                          · {notif.triggeredByWorkerName}
                        </span>
                        <div className="flex items-center gap-2 shrink-0">
                          {!notif.read && (
                            <button
                              type="button"
                              onClick={() => markNotificationRead(notif.id)}
                              className="text-[11px] font-bold text-slate-500 hover:text-slate-900"
                            >
                              Leída
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              if (!notif.read) markNotificationRead(notif.id);
                              setOpen(false);
                              onNavigateToOrders(notif.orderId);
                            }}
                            className="text-[11px] font-bold text-[#179BAE] hover:text-[#0F6E7A] inline-flex items-center gap-0.5"
                          >
                            <span>{isPortal ? 'Validar' : 'Ver'}</span>
                            <ArrowRight className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
};

