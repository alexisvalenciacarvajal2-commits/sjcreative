import React from 'react';
import { X, Printer, CheckSquare, Square } from 'lucide-react';
import { Quote, WorkOrder, WorkshopSettings } from '../types';
import { BrandLogo } from './BrandLogo';
import { useWorkshop } from '../context/WorkshopContext';
import { canSeePrices } from '../lib/rbac/permissions';

interface QuotePrintModalProps {
  quote: Quote | null;
  settings: WorkshopSettings;
  onClose: () => void;
}

export const QuotePrintModal: React.FC<QuotePrintModalProps> = ({
  quote,
  settings,
  onClose,
}) => {
  if (!quote) return null;

  const handlePrint = () => {
    window.print();
  };

  const depositAmount = Math.round(quote.total * (quote.depositRequiredPercent / 100));
  const balanceAmount = quote.total - depositAmount;
  const businessLabel = quote.negocioResponsable === 'sj_creative'
    ? 'SJ CREATIVE · LÁSER RUIJIE ER-1390'
    : 'EL TALLER DEL ARTESANO · CARPINTERÍA A MEDIDA';

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-2 sm:p-4 bg-black/55 backdrop-blur-xs overflow-y-auto">
      <div className="bg-white border border-slate-200 rounded-3xl max-w-3xl w-full max-h-[85dvh] flex flex-col shadow-2xl overflow-hidden">
        {/* Modal Controls - Hidden when printing */}
        <div className="shrink-0 flex items-center justify-between px-6 py-3.5 border-b border-slate-100 bg-slate-50 no-print">
          <div className="flex items-center gap-2">
            <span className="text-sm font-extrabold text-slate-900">Vista Previa para Imprimir / PDF</span>
            <span className="text-xs font-mono text-slate-500">· {quote.folio}</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handlePrint}
              className="px-4 py-1.5 text-xs font-bold text-white bg-[#179BAE] hover:bg-[#138495] rounded-xl flex items-center gap-1.5 transition-colors"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Imprimir / Guardar PDF</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-200/60 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Printable Paper Canvas */}
        <div className="p-6 overflow-y-auto flex-1 bg-slate-100 flex justify-center">
          <div className="bg-white text-slate-900 w-full max-w-2xl p-8 rounded-xl shadow-md text-xs font-sans print-sheet">
            <div className="h-1 w-full wood-oak-inlay rounded-full mb-5" />
            <div className="flex justify-between items-start border-b border-slate-200 pb-5 gap-4">
              <div className="flex items-start gap-4">
                <BrandLogo variant="full" className="w-28 shrink-0 mt-0.5" />
                <div>
                  <h1 className="text-lg font-black tracking-tight text-slate-900 uppercase">
                    {settings.workshopName}
                  </h1>
                  <p className="text-[#229BB1] text-[11px] font-extrabold mt-0.5 uppercase">
                    {businessLabel}
                  </p>
                  <div className="text-slate-600 text-[10px] mt-1.5 space-y-0.5">
                    <p>{settings.address}</p>
                    <p>Email: {settings.email} · Tel/WA: {settings.phone}</p>
                    <p>{settings.taxNumber}</p>
                  </div>
                </div>
              </div>

              <div className="text-right shrink-0">
                <div className="inline-block bg-[#0E4D5B] text-white font-mono font-bold px-3 py-1 text-sm rounded">
                  {quote.folio}
                </div>
                <div className="mt-2 text-[11px] text-slate-600 font-mono tabular-nums">
                  <p><strong>Fecha:</strong> {quote.date}</p>
                  <p><strong>Validez:</strong> {quote.validUntil}</p>
                  <p><strong>Entrega est.:</strong> {quote.promiseDate} {quote.promiseTime}</p>
                </div>
              </div>
            </div>

            <div className="my-5 p-3.5 bg-slate-50 rounded-xl border border-slate-200">
              <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">
                Datos del Cliente
              </div>
              <div className="grid grid-cols-2 gap-2 text-slate-800">
                <div>
                  <p className="font-bold text-sm text-slate-900">{quote.clientName}</p>
                  <p>{quote.clientEmail || 'Sin correo registrado'}</p>
                </div>
                <div className="text-right">
                  <p className="font-mono">Tel: {quote.clientPhone}</p>
                  <p className="text-slate-500 font-medium">Proyecto: {quote.title}</p>
                </div>
              </div>
            </div>

            <div className="mt-4">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b-2 border-slate-300 text-[10px] uppercase font-bold text-slate-600">
                    <th className="py-2">Descripción del Trabajo</th>
                    <th className="py-2">Material / Medidas</th>
                    <th className="py-2 text-center">Cant.</th>
                    <th className="py-2 text-right">Unitario</th>
                    <th className="py-2 text-right">Subtotal</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {quote.items.map((item, idx) => (
                    <tr key={item.id || idx}>
                      <td className="py-2.5 font-medium text-slate-900 pr-2">
                        {item.description}
                      </td>
                      <td className="py-2.5 text-slate-600 text-[11px]">
                        <div>{item.materialName}</div>
                        {item.widthMm > 0 && item.heightMm > 0 && (
                          <div className="font-mono text-[10px] text-slate-500 tabular-nums">
                            {item.widthMm} × {item.heightMm} mm
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 text-center font-mono font-medium tabular-nums">
                        {item.quantity}
                      </td>
                      <td className="py-2.5 text-right font-mono text-slate-700 tabular-nums">
                        {settings.currencySymbol} {item.unitPrice.toLocaleString('es-CO')}
                      </td>
                      <td className="py-2.5 text-right font-mono font-bold text-slate-900 tabular-nums">
                        {settings.currencySymbol} {item.subtotal.toLocaleString('es-CO')}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {quote.carpentryDespiece && quote.carpentryDespiece.pieces.length > 0 && (
              <div className="mt-4 p-3 bg-slate-50 rounded-xl border border-slate-200">
                <div className="text-[10px] font-bold text-slate-500 uppercase mb-1.5">
                  Resumen de Despiece Carpintería ({quote.carpentryDespiece.pieces.length} piezas)
                </div>
                <div className="grid grid-cols-2 gap-1.5 text-[10px] font-mono text-slate-700 tabular-nums">
                  {quote.carpentryDespiece.pieces.map((p) => (
                    <div key={p.id}>
                      • {p.quantity}× {p.pieceName}: {p.lengthMm}×{p.widthMm}×{p.thicknessMm}mm
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="mt-6 border-t border-slate-200 pt-4 flex justify-between items-start gap-4">
              <div className="max-w-xs text-[10px] text-slate-500 space-y-1">
                {quote.notes && (
                  <p><strong>Observaciones:</strong> {quote.notes}</p>
                )}
                <p>
                  <strong>Condición de Pago:</strong> Anticipo {quote.depositRequiredPercent}% ({settings.currencySymbol} {depositAmount.toLocaleString('es-CO')}) y saldo ({settings.currencySymbol} {balanceAmount.toLocaleString('es-CO')}) contra entrega.
                </p>
              </div>

              <div className="w-56 space-y-1 text-[11px] tabular-nums">
                <div className="flex justify-between text-slate-600">
                  <span>Subtotal:</span>
                  <span className="font-mono">{settings.currencySymbol} {quote.subtotal.toLocaleString('es-CO')}</span>
                </div>
                {quote.setupFee > 0 && (
                  <div className="flex justify-between text-slate-600">
                    <span>Alistamiento:</span>
                    <span className="font-mono">{settings.currencySymbol} {quote.setupFee.toLocaleString('es-CO')}</span>
                  </div>
                )}
                {quote.designFee > 0 && (
                  <div className="flex justify-between text-slate-600">
                    <span>Diseño / Vectorizado:</span>
                    <span className="font-mono">{settings.currencySymbol} {quote.designFee.toLocaleString('es-CO')}</span>
                  </div>
                )}
                {quote.discountPercent > 0 && (
                  <div className="flex justify-between text-emerald-700 font-medium">
                    <span>Descuento ({quote.discountPercent}%):</span>
                    <span className="font-mono">-{settings.currencySymbol} {Math.round((quote.subtotal * quote.discountPercent) / 100).toLocaleString('es-CO')}</span>
                  </div>
                )}
                {quote.taxAmount > 0 && (
                  <div className="flex justify-between text-slate-600">
                    <span>IVA ({quote.taxPercent}%):</span>
                    <span className="font-mono">{settings.currencySymbol} {quote.taxAmount.toLocaleString('es-CO')}</span>
                  </div>
                )}
                <div className="flex justify-between text-base font-extrabold text-slate-950 border-t-2 border-slate-900 pt-2 mt-2">
                  <span>TOTAL:</span>
                  <span className="font-mono">{settings.currencySymbol} {quote.total.toLocaleString('es-CO')}</span>
                </div>
              </div>
            </div>

            <div className="mt-8 pt-4 border-t border-slate-200 grid grid-cols-2 gap-4 text-[10px] text-slate-600">
              <div>
                <p className="font-bold uppercase tracking-wider text-slate-700 mb-1">Cuentas para Transferencia</p>
                <p className="font-mono whitespace-pre-line leading-relaxed">{settings.paymentBankInfo}</p>
              </div>
              <div className="flex flex-col justify-end items-center">
                <div className="w-36 border-b border-slate-400 mb-1" />
                <p className="text-center font-medium">Firma & Aprobación Cliente</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

interface JobTicketModalProps {
  order: WorkOrder | null;
  settings: WorkshopSettings;
  onClose: () => void;
}

export const JobTicketModal: React.FC<JobTicketModalProps> = ({
  order,
  settings,
  onClose,
}) => {
  const { workstationProfile } = useWorkshop();
  if (!order) return null;

  const showFinancials = canSeePrices(workstationProfile);
  const isUnpriced = order.totalAmount <= 0 && order.origen !== 'interno_artesano';

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-2 sm:p-4 bg-black/55 backdrop-blur-xs overflow-y-auto">
      <div className="bg-white border border-slate-200 rounded-3xl max-w-2xl w-full max-h-[85dvh] flex flex-col shadow-2xl overflow-hidden">
        <div className="shrink-0 flex items-center justify-between px-6 py-3.5 border-b border-slate-100 bg-slate-50 no-print">
          <div className="flex items-center gap-2">
            <span className="text-sm font-extrabold text-slate-900">Orden de Trabajo (Job Ticket)</span>
            <span className="text-xs font-mono text-slate-500">· {order.orderNumber}</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handlePrint}
              className="px-4 py-1.5 text-xs font-bold text-white bg-[#179BAE] hover:bg-[#138495] rounded-xl flex items-center gap-1.5 transition-colors"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Imprimir Ticket</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-200/60 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-6 overflow-y-auto flex-1 bg-slate-100 flex justify-center">
          <div className="bg-white text-slate-900 w-full p-8 rounded-xl shadow-md text-xs font-sans print-sheet border-2 border-[#0E4D5B]">
            <div className="h-1 w-full wood-oak-inlay rounded-full mb-4" />
            <div className="flex justify-between items-center border-b-2 border-[#0E4D5B] pb-4 gap-4">
              <div className="flex items-center gap-3.5">
                <BrandLogo variant="full" className="w-24 shrink-0" />
                <div>
                  <span className="text-[10px] font-bold text-[#A67744] uppercase tracking-widest">
                    {order.negocioResponsable === 'sj_creative'
                      ? 'ORDEN DE PRODUCCIÓN · SJ CREATIVE'
                      : 'ORDEN DE PRODUCCIÓN · EL TALLER DEL ARTESANO'}
                  </span>
                  <h1 className="text-3xl font-black font-mono tracking-tight text-slate-900">
                    {order.orderNumber}
                  </h1>
                  <p className="text-xs font-bold text-slate-600">{settings.workshopName}</p>
                </div>
              </div>

              <div className="text-right font-mono tabular-nums shrink-0">
                <div className="text-xs font-black uppercase text-slate-900">
                  PRIORIDAD: {order.priority.toUpperCase()}
                </div>
                <div className="text-xs mt-1 font-bold text-[#229BB1]">
                  Promesa: {order.promiseDate} {order.promiseTime}
                </div>
                {order.assignedWorkerName && (
                  <div className="text-[11px] text-slate-600 mt-0.5">
                    Responsable: {order.assignedWorkerName}
                  </div>
                )}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4 my-4 p-3 bg-slate-50 rounded-xl border border-slate-200">
              <div>
                <p className="text-[10px] font-bold text-slate-500 uppercase">Cliente</p>
                <p className="text-sm font-black text-slate-900">{order.clientName}</p>
                <p className="text-slate-600 font-mono">{order.clientPhone}</p>
              </div>
              <div>
                <p className="text-[10px] font-bold text-slate-500 uppercase">Estación / Equipo</p>
                <p className="text-sm font-black text-slate-900">{order.machineName}</p>
                <p className="text-slate-600 font-mono">Cant: {order.quantity} un</p>
              </div>
            </div>

            <div className="mb-4">
              <p className="text-[10px] font-bold text-slate-500 uppercase mb-1">Proyecto & Especificaciones</p>
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
                <p className="font-bold text-sm text-slate-900 mb-1">{order.title}</p>
                <p className="text-slate-700 whitespace-pre-wrap">{order.description}</p>
              </div>
            </div>

            <div className="mb-4">
              <p className="text-[10px] font-bold text-slate-500 uppercase mb-1">Material</p>
              <div className="p-2.5 bg-cyan-50/70 border border-cyan-200 rounded-xl font-bold text-slate-900">
                {order.materialSpecs}
              </div>
            </div>

            <div className="my-4 border-t border-slate-200 pt-4">
              <p className="text-xs font-black text-slate-900 uppercase tracking-wider mb-2">
                Checklist Operativo
              </p>
              <div className="grid grid-cols-2 gap-2 text-[11px]">
                <div className="flex items-center gap-2 p-1.5 border border-slate-200 rounded-lg">
                  {order.technicalChecklist.dxfChecked ? <CheckSquare className="w-4 h-4 text-emerald-600" /> : <Square className="w-4 h-4 text-slate-400" />}
                  <span>1. Plano / DXF / Despiece verificado</span>
                </div>
                <div className="flex items-center gap-2 p-1.5 border border-slate-200 rounded-lg">
                  {order.technicalChecklist.materialReserved ? <CheckSquare className="w-4 h-4 text-emerald-600" /> : <Square className="w-4 h-4 text-slate-400" />}
                  <span>2. Material apartado y escuadrado</span>
                </div>
                <div className="flex items-center gap-2 p-1.5 border border-slate-200 rounded-lg">
                  {order.technicalChecklist.machineSetup ? <CheckSquare className="w-4 h-4 text-emerald-600" /> : <Square className="w-4 h-4 text-slate-400" />}
                  <span>3. Parámetros Ruijie / Herramienta listos</span>
                </div>
                <div className="flex items-center gap-2 p-1.5 border border-slate-200 rounded-lg">
                  {order.technicalChecklist.cutDone ? <CheckSquare className="w-4 h-4 text-emerald-600" /> : <Square className="w-4 h-4 text-slate-400" />}
                  <span>4. Corte / Ensamble completado</span>
                </div>
                <div className="flex items-center gap-2 p-1.5 border border-slate-200 rounded-lg">
                  {order.technicalChecklist.finishCleaned ? <CheckSquare className="w-4 h-4 text-emerald-600" /> : <Square className="w-4 h-4 text-slate-400" />}
                  <span>5. Lijado / Laca / Limpieza</span>
                </div>
                <div className="flex items-center gap-2 p-1.5 border border-slate-200 rounded-lg">
                  {order.technicalChecklist.packagingDone ? <CheckSquare className="w-4 h-4 text-emerald-600" /> : <Square className="w-4 h-4 text-slate-400" />}
                  <span>6. Empaque y rotulado {order.orderNumber}</span>
                </div>
              </div>
            </div>

            {showFinancials && (
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 flex justify-between items-center text-xs font-mono tabular-nums">
                <div>
                  <span className="text-slate-500">Anticipo:</span>{' '}
                  <strong>{settings.currencySymbol} {order.depositPaid.toLocaleString('es-CO')}</strong>
                </div>
                <div>
                  <span className="text-slate-500">Saldo:</span>{' '}
                  {isUnpriced ? (
                    <strong className="text-amber-700 font-sans">POR COTIZAR</strong>
                  ) : (
                    <strong className={order.balanceDue > 0 ? 'text-red-600 text-sm' : 'text-emerald-700'}>
                      {order.balanceDue > 0
                        ? `${settings.currencySymbol} ${order.balanceDue.toLocaleString('es-CO')}`
                        : 'PAGADO 100%'}
                    </strong>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
