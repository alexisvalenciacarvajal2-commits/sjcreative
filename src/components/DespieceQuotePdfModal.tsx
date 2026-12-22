import React, { useEffect, useState } from 'react';
import { Printer, X, Save, CheckCircle2 } from 'lucide-react';
import { Client, DespiecePiece, WorkshopSettings } from '../types';
import {
  ReporteOptimizacionTableros,
  formatCantosDetalleList,
  getPieceEdgeTypes,
} from '../lib/carpentry/boardOptimizer';
import { BrandLogo } from './BrandLogo';
import { splitDepositAndBalance } from '../lib/pricing/sjCalculator';
import { COLOMBIA_TIMEZONE } from '../lib/dateColombia';

interface DespieceQuotePdfModalProps {
  projectTitle: string;
  ordenTrabajoRef: string;
  pieces: DespiecePiece[];
  reporte: ReporteOptimizacionTableros;
  settings: WorkshopSettings;
  clients: Client[];
  selectedClientId: string;
  onSelectClientId: (id: string) => void;
  costs: {
    boardsSubtotal: number;
    edging045Subtotal: number;
    edging2mmSubtotal: number;
    edgingSubtotal: number;
    cuttingSubtotal: number;
    hardwareCost: number;
    lacquerCost: number;
    laborSubtotal: number;
    baseCost: number;
    marginPct: number;
    subtotalBeforeTax: number;
    taxAmount: number;
    suggestedPrice: number;
  };
  sheetCost: number;
  edgePrice045: number;
  edgePrice2mm: number;
  cuttingPricePerMeter: number;
  includeTax: boolean;
  onToggleTax: (val: boolean) => void;
  onSaveToQuotesHistory: (clientName: string, clientPhone: string, deliveryDays: number, notes: string) => Promise<void>;
  onClose: () => void;
}

const formatCOP = (n: number) => `$${Math.round(n).toLocaleString('es-CO')}`;

export const DespieceQuotePdfModal: React.FC<DespieceQuotePdfModalProps> = ({
  projectTitle,
  ordenTrabajoRef,
  pieces,
  reporte,
  settings,
  clients,
  selectedClientId,
  onSelectClientId,
  costs,
  sheetCost,
  edgePrice045,
  edgePrice2mm,
  cuttingPricePerMeter,
  includeTax,
  onToggleTax,
  onSaveToQuotesHistory,
  onClose,
}) => {
  const matchedClient = clients.find((c) => c.id === selectedClientId);
  const [clientName, setClientName] = useState(matchedClient?.name || 'Cliente Mostrador');
  const [clientPhone, setClientPhone] = useState(matchedClient?.phone || '');
  const [validDays, setValidDays] = useState(15);
  const [deliveryDays, setDeliveryDays] = useState(5);
  const [quoteNotes, setQuoteNotes] = useState(
    'Incluye optimización de corte guillotina, enchape de cantos especificados y revisión de medidas.'
  );
  const [isSaving, setIsSaving] = useState(false);
  const [savedOk, setSavedOk] = useState(false);

  // Sync client fields if dropdown changes
  useEffect(() => {
    if (matchedClient) {
      setClientName(matchedClient.name);
      setClientPhone(matchedClient.phone || '');
    }
  }, [matchedClient]);

  // Add body class during print so ONLY this clean quote document prints
  useEffect(() => {
    const cleanup = () => document.body.classList.remove('print-quote-only');
    window.addEventListener('afterprint', cleanup);
    return () => {
      cleanup();
      window.removeEventListener('afterprint', cleanup);
    };
  }, []);

  const todayStr = new Date().toLocaleDateString('es-CO', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    timeZone: COLOMBIA_TIMEZONE,
  });
  const validUntilStr = new Date(Date.now() + validDays * 86400000).toLocaleDateString('es-CO', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    timeZone: COLOMBIA_TIMEZONE,
  });
  const { deposit: depositSuggested, balance: balanceSuggested } = splitDepositAndBalance(
    costs.suggestedPrice,
    50
  );

  const handlePrintPdf = () => {
    document.body.classList.add('print-quote-only');
    window.setTimeout(() => {
      window.print();
    }, 60);
  };

  const handleSave = async () => {
    setIsSaving(true);
    try {
      await onSaveToQuotesHistory(clientName, clientPhone, deliveryDays, quoteNotes);
      setSavedOk(true);
    } finally {
      setIsSaving(false);
    }
  };

  const marginMultiplier = 1 + costs.marginPct / 100;
  const lineItems = [
    {
      concept: `Tableros y Material (${reporte.material})`,
      detail:
        reporte.retalesReutilizadosCount > 0
          ? `${reporte.laminasNuevasConsumidas} lámina(s) nueva(s) + ${reporte.retalesReutilizadosCount} retal(es) optimizados (${reporte.largoTablero}×${reporte.anchoTablero} mm)`
          : `${reporte.laminasNuevasConsumidas} lámina(s) completa(s) (${reporte.largoTablero}×${reporte.anchoTablero} mm · Uso ${reporte.porcentajeAprovechamiento.toFixed(1)}%)`,
      qty: `${reporte.laminasNuevasConsumidas} lám.`,
      unitPrice: Math.round(sheetCost * marginMultiplier),
      subtotal: Math.round(costs.boardsSubtotal * marginMultiplier),
    },
    ...(reporte.metrosTapacanto045 > 0
      ? [
          {
            concept: 'Tapacanto Delgado 0.45 mm',
            detail: `Incluye excedente de despunte (+${reporte.despunteCantoMm} mm por lado enchapado)`,
            qty: `${reporte.metrosTapacanto045.toFixed(2)} m`,
            unitPrice: Math.round(edgePrice045 * marginMultiplier),
            subtotal: Math.round(costs.edging045Subtotal * marginMultiplier),
          },
        ]
      : []),
    ...(reporte.metrosTapacanto2mm > 0
      ? [
          {
            concept: 'Tapacanto Grueso PVC 2 mm',
            detail: `Incluye excedente de despunte (+${reporte.despunteCantoMm} mm por lado enchapado)`,
            qty: `${reporte.metrosTapacanto2mm.toFixed(2)} m`,
            unitPrice: Math.round(edgePrice2mm * marginMultiplier),
            subtotal: Math.round(costs.edging2mmSubtotal * marginMultiplier),
          },
        ]
      : []),
    ...(costs.cuttingSubtotal > 0
      ? [
          {
            concept: 'Servicio de Corte en Escuadradora (Guillotina)',
            detail: `${reporte.piezasColocadasTotal} piezas cortadas · Kerf ${reporte.kerf} mm`,
            qty: `${reporte.metrosCorteLineal.toFixed(1)} m`,
            unitPrice: Math.round(cuttingPricePerMeter * marginMultiplier),
            subtotal: Math.round(costs.cuttingSubtotal * marginMultiplier),
          },
        ]
      : []),
    ...(costs.hardwareCost > 0
      ? [
          {
            concept: 'Herrajes, Bisagras y Correderas',
            detail: 'Insumos de armado y fijación según diseño',
            qty: '1 lote',
            unitPrice: Math.round(costs.hardwareCost * marginMultiplier),
            subtotal: Math.round(costs.hardwareCost * marginMultiplier),
          },
        ]
      : []),
    ...(costs.lacquerCost > 0
      ? [
          {
            concept: 'Acabados, Pintura / Laca y Sellado',
            detail: 'Proceso de terminación en taller',
            qty: '1 serv.',
            unitPrice: Math.round(costs.lacquerCost * marginMultiplier),
            subtotal: Math.round(costs.lacquerCost * marginMultiplier),
          },
        ]
      : []),
    ...(costs.laborSubtotal > 0
      ? [
          {
            concept: 'Mano de Obra Especializada y Ensamble',
            detail: 'Armado, ajuste de cantos y control de calidad en El Taller del Artesano',
            qty: '1 serv.',
            unitPrice: Math.round(costs.laborSubtotal * marginMultiplier),
            subtotal: Math.round(costs.laborSubtotal * marginMultiplier),
          },
        ]
      : []),
  ];

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-2 sm:p-4 overflow-y-auto print-quote-overlay">
      <div className="bg-white rounded-2xl border border-slate-200 max-w-4xl w-full max-h-[85dvh] flex flex-col overflow-hidden shadow-2xl print-quote-modal">
        {/* Top Action Bar (hidden in PDF print) */}
        <div className="shrink-0 px-5 py-3.5 brand-petrol-surface text-white flex flex-wrap items-center justify-between gap-3 no-print">
          <div className="flex items-center gap-3">
            <BrandLogo variant="mark" framed className="w-9" />
            <div>
              <h2 className="text-sm font-extrabold">
                Cotización Comercial PDF — SJ Creative & El Artesano
              </h2>
              <p className="text-[11px] text-[#C6E7EE]">
                Ajusta los datos del cliente y exporta en PDF listo para enviar por WhatsApp o correo.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={isSaving || savedOk}
              onClick={handleSave}
              className="px-3.5 py-2 bg-white/10 hover:bg-white/20 disabled:opacity-60 text-white font-bold text-xs rounded-xl flex items-center gap-1.5 border border-white/15"
            >
              {savedOk ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-300" />
              ) : (
                <Save className="w-4 h-4 text-[#E3BA8A]" />
              )}
              <span>{savedOk ? 'Guardada en historial' : isSaving ? 'Guardando...' : 'Guardar Cotización'}</span>
            </button>
            <button
              type="button"
              onClick={handlePrintPdf}
              className="px-4 py-2 brand-teal-btn text-white font-extrabold text-xs rounded-xl flex items-center gap-1.5"
            >
              <Printer className="w-4 h-4" />
              <span>Imprimir / Guardar PDF</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-2 text-slate-400 hover:text-white rounded-xl"
              aria-label="Cerrar cotización"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Editable Quick Fields Strip (hidden in PDF print) */}
        <div className="px-5 py-3 bg-slate-50 border-b border-slate-200 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 text-xs no-print">
          <div>
            <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
              Cliente CRM
            </label>
            <select
              value={selectedClientId}
              onChange={(e) => onSelectClientId(e.target.value)}
              className="w-full bg-white border border-slate-200 rounded-lg px-2 py-1.5 text-xs font-semibold"
            >
              <option value="">Personalizado</option>
              {clients.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
              Nombre en PDF
            </label>
            <input
              type="text"
              value={clientName}
              onChange={(e) => setClientName(e.target.value)}
              className="w-full bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs font-semibold"
            />
          </div>
          <div>
            <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
              Teléfono / WhatsApp
            </label>
            <input
              type="text"
              value={clientPhone}
              onChange={(e) => setClientPhone(e.target.value)}
              placeholder="300 000 0000"
              className="w-full bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs"
            />
          </div>
          <div>
            <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
              Entrega (días) / Validez
            </label>
            <div className="flex items-center gap-1.5">
              <input
                type="number"
                min={1}
                value={deliveryDays}
                onChange={(e) => setDeliveryDays(Math.max(1, parseInt(e.target.value, 10) || 1))}
                className="w-1/2 bg-white border border-slate-200 rounded-lg px-2 py-1.5 text-xs font-mono font-bold"
              />
              <input
                type="number"
                min={1}
                value={validDays}
                onChange={(e) => setValidDays(Math.max(1, parseInt(e.target.value, 10) || 1))}
                className="w-1/2 bg-white border border-slate-200 rounded-lg px-2 py-1.5 text-xs font-mono font-bold"
              />
            </div>
          </div>
          <div className="flex items-end pb-1">
            <label className="inline-flex items-center gap-2 font-bold text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={includeTax}
                onChange={(e) => onToggleTax(e.target.checked)}
              />
              <span>Incluir IVA ({settings.defaultTaxRate || 19}%)</span>
            </label>
          </div>
        </div>

        {/* Printable Commercial Document */}
        <div className="p-4 sm:p-8 overflow-y-auto flex-1 bg-white print-quote-document min-w-0">
          <div className="h-1 w-full wood-oak-inlay rounded-full mb-5" />
          {/* Document Header */}
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-5 border-b-2 border-[#0E4D5B]">
            <div className="flex items-start gap-3 sm:gap-4 min-w-0">
              <BrandLogo variant="full" className="w-24 sm:w-28 shrink-0 mt-0.5" />
              <div className="min-w-0">
                <div className="text-xs font-extrabold tracking-wide text-[#229BB1] uppercase">
                  SJ Creative · El Taller del Artesano
                </div>
                <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight mt-0.5 break-words">
                  COTIZACIÓN DE PROYECTO
                </h1>
                <div className="text-xs text-slate-600 mt-1.5 space-y-0.5 break-words">
                  <div>{settings.address}</div>
                  <div>
                    Tel: {settings.phone} · {settings.email}
                  </div>
                  {settings.taxNumber && <div>NIT / RUT: {settings.taxNumber}</div>}
                </div>
              </div>
            </div>

            <div className="sm:text-right font-mono text-xs space-y-1 tabular-nums shrink-0">
              <div className="text-sm font-black text-[#0E4D5B] break-all">
                REF: {ordenTrabajoRef || 'COT-DESPIECE'}
              </div>
              <div className="text-slate-600">Fecha: {todayStr}</div>
              <div className="text-slate-600">Válida hasta: {validUntilStr}</div>
              <div className="text-slate-800 font-bold">
                Entrega estimada: {deliveryDays} día(s) hábiles
              </div>
            </div>
          </div>

          {/* Client & Project Summary */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-6 py-4 border-b border-slate-200 text-xs">
            <div className="min-w-0">
              <div className="text-[11px] font-extrabold uppercase text-slate-400">
                Preparado para
              </div>
              <div className="text-base font-extrabold text-slate-900 mt-1 break-words">
                {clientName}
              </div>
              {clientPhone && <div className="text-slate-600 mt-0.5 break-words">Tel: {clientPhone}</div>}
            </div>
            <div className="min-w-0">
              <div className="text-[11px] font-extrabold uppercase text-slate-400">
                Proyecto y Especificación Técnica
              </div>
              <div className="text-base font-extrabold text-slate-900 mt-1 break-words">
                {projectTitle || 'Mueble / Despiece a Medida'}
              </div>
              <div className="text-slate-600 mt-0.5 font-mono tabular-nums break-words">
                {reporte.material} · {reporte.piezasColocadasTotal} piezas ·{' '}
                {reporte.metrosTapacanto.toFixed(1)} m de tapacanto
              </div>
            </div>
          </div>

          {/* Itemized Commercial Table — table-fixed prevents overflow/overlap in PDF & mobile */}
          <div className="py-5 overflow-x-auto">
            <table className="w-full min-w-[520px] table-fixed text-left text-xs border-collapse">
              <colgroup>
                <col className="w-[48%]" />
                <col className="w-[14%]" />
                <col className="w-[19%]" />
                <col className="w-[19%]" />
              </colgroup>
              <thead>
                <tr className="border-b-2 border-slate-900 text-slate-700">
                  <th className="py-2.5 pr-3 font-extrabold">Concepto y Especificación</th>
                  <th className="py-2.5 px-2 font-extrabold text-right">Cant.</th>
                  <th className="py-2.5 px-2 font-extrabold text-right">Valor Unit.</th>
                  <th className="py-2.5 pl-2 font-extrabold text-right">Subtotal</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {lineItems.map((item, idx) => (
                  <tr key={idx} className="align-top">
                    <td className="py-3 pr-3 break-words [word-break:break-word]">
                      <div className="font-bold text-slate-900 leading-snug">{item.concept}</div>
                      <div className="text-[11px] text-slate-500 mt-0.5 leading-snug break-words">
                        {item.detail}
                      </div>
                    </td>
                    <td className="py-3 px-2 text-right font-mono tabular-nums text-slate-700 break-words">
                      {item.qty}
                    </td>
                    <td className="py-3 px-2 text-right font-mono tabular-nums text-slate-700 break-words">
                      {formatCOP(item.unitPrice)}
                    </td>
                    <td className="py-3 pl-2 text-right font-mono tabular-nums font-bold text-slate-900 break-words">
                      {formatCOP(item.subtotal)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Totals Box */}
          <div className="flex flex-col sm:flex-row justify-between items-start gap-6 pt-4 border-t border-slate-200">
            <div className="w-full sm:flex-1 min-w-0 text-xs space-y-2">
              <div className="font-extrabold text-slate-800">Notas y Condiciones</div>
              <textarea
                rows={3}
                value={quoteNotes}
                onChange={(e) => setQuoteNotes(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 rounded-lg p-2.5 text-xs text-slate-700 leading-relaxed resize-y no-print"
              />
              <p className="hidden print-only text-slate-700 leading-relaxed break-words [word-break:break-word] whitespace-pre-wrap">
                {quoteNotes}
              </p>
              {settings.paymentBankInfo && (
                <div className="text-[11px] text-slate-600 pt-1 break-words [word-break:break-word]">
                  <strong>Datos de pago:</strong> {settings.paymentBankInfo}
                </div>
              )}
              <div className="text-[11px] text-slate-600 bg-slate-50 border border-slate-200 rounded-lg p-2.5 flex flex-wrap gap-x-4 gap-y-1 font-mono tabular-nums">
                <span>
                  <span className="font-sans text-slate-500">Anticipo (50%):</span>{' '}
                  <strong className="text-slate-900">{formatCOP(depositSuggested)}</strong>
                </span>
                <span>
                  <span className="font-sans text-slate-500">Saldo entrega:</span>{' '}
                  <strong className="text-slate-900">{formatCOP(balanceSuggested)}</strong>
                </span>
              </div>
            </div>

            <div className="w-full sm:w-72 shrink-0 space-y-1.5 font-mono text-xs tabular-nums">
              <div className="flex justify-between gap-2 text-slate-600">
                <span className="font-sans">Subtotal Comercial</span>
                <span className="font-bold text-slate-900">
                  {formatCOP(costs.subtotalBeforeTax)}
                </span>
              </div>
              {includeTax && (
                <div className="flex justify-between gap-2 text-slate-600">
                  <span className="font-sans">IVA ({settings.defaultTaxRate || 19}%)</span>
                  <span className="font-bold text-slate-900">{formatCOP(costs.taxAmount)}</span>
                </div>
              )}
              <div className="flex justify-between items-baseline gap-2 pt-2.5 mt-2 border-t-2 border-[#0E4D5B]">
                <span className="font-sans font-black text-sm text-slate-900">TOTAL CLIENTE</span>
                <span className="text-xl font-black text-[#229BB1]">
                  {formatCOP(costs.suggestedPrice)}
                </span>
              </div>
            </div>
          </div>

          {/* Compact Piece Breakdown Appendix */}
          <div className="mt-6 pt-5 border-t border-slate-200">
            <div className="text-xs font-extrabold text-slate-900 mb-2">
              Anexo Técnico: Listado de Piezas Incluidas ({pieces.length} tipos ·{' '}
              {reporte.piezasColocadasTotal} unidades)
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1.5 text-[11px] text-slate-600 font-mono tabular-nums">
              {pieces.map((p, i) => {
                const cantos = formatCantosDetalleList(getPieceEdgeTypes(p));
                return (
                  <div
                    key={p.id}
                    className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5 py-1.5 border-b border-slate-100 min-w-0"
                  >
                    <span className="font-sans font-semibold text-slate-800 break-words min-w-0">
                      #{i + 1} {p.pieceName} (×{p.quantity})
                    </span>
                    <span className="text-right text-slate-600 break-words">
                      {p.lengthMm}×{p.widthMm}mm
                      {cantos.length > 0 ? ` · ${cantos.join(', ')}` : ''}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
