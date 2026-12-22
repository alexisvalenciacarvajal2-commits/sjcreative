import React, { useState } from 'react';
import { X, Copy, Check, MessageSquare, ExternalLink } from 'lucide-react';
import { Quote, WorkshopSettings } from '../types';

interface WhatsAppQuoteModalProps {
  quote: Quote | null;
  settings: WorkshopSettings;
  onClose: () => void;
}

export const WhatsAppQuoteModal: React.FC<WhatsAppQuoteModalProps> = ({
  quote,
  settings,
  onClose,
}) => {
  const [copied, setCopied] = useState(false);

  if (!quote) return null;

  const depositAmount = Math.round(quote.total * (quote.depositRequiredPercent / 100));
  const balanceAmount = quote.total - depositAmount;
  const businessUnit =
    quote.negocioResponsable === 'sj_creative'
      ? 'SJ CREATIVE · Corte y Grabado Láser'
      : 'EL TALLER DEL ARTESANO · Carpintería a Medida';

  const buildMessage = () => {
    const lines = [
      `✨ *${businessUnit}* ✨`,
      ``,
      `📋 *COTIZACIÓN:* ${quote.folio}`,
      `👤 *Cliente:* ${quote.clientName}`,
      `📅 *Fecha:* ${quote.date} · Entrega estimada: ${quote.promiseDate} ${quote.promiseTime}`,
      `📌 *Proyecto:* ${quote.title}`,
      ``,
      `*DETALLE:*`,
    ];

    quote.items.forEach((item, index) => {
      lines.push(`${index + 1}. *${item.description}*`);
      lines.push(`   • Material: ${item.materialName}`);
      if (item.widthMm > 0 && item.heightMm > 0) {
        lines.push(`   • Medidas: ${item.widthMm} × ${item.heightMm} mm`);
      }
      lines.push(`   • Cantidad: ${item.quantity} un`);
      lines.push(`   • Subtotal: ${settings.currencySymbol} ${item.subtotal.toLocaleString('es-CO')}`);
      lines.push(``);
    });

    if (quote.carpentryDespiece && quote.carpentryDespiece.pieces.length > 0) {
      lines.push(`🪚 *Despiece incluido:* ${quote.carpentryDespiece.pieces.length} piezas técnicas`);
      lines.push(``);
    }

    if (quote.setupFee > 0 || quote.designFee > 0) {
      lines.push(`*Costos adicionales:*`);
      if (quote.designFee > 0) lines.push(`• Diseño / Vectorizado: ${settings.currencySymbol} ${quote.designFee.toLocaleString('es-CO')}`);
      if (quote.setupFee > 0) lines.push(`• Alistamiento de producción: ${settings.currencySymbol} ${quote.setupFee.toLocaleString('es-CO')}`);
      lines.push(``);
    }

    if (quote.discountPercent > 0) {
      lines.push(`🏷️ *Descuento aplicado:* ${quote.discountPercent}%`);
    }

    lines.push(`━━━━━━━━━━━━━━━━━━━━━`);
    lines.push(`💰 *TOTAL:* ${settings.currencySymbol} ${quote.total.toLocaleString('es-CO')}`);
    lines.push(`━━━━━━━━━━━━━━━━━━━━━`);
    lines.push(``);
    lines.push(`💳 *CONDICIONES DE PAGO:*`);
    lines.push(`• Anticipo ${quote.depositRequiredPercent}% para iniciar producción: *${settings.currencySymbol} ${depositAmount.toLocaleString('es-CO')}*`);
    lines.push(`• Saldo contra entrega: *${settings.currencySymbol} ${balanceAmount.toLocaleString('es-CO')}*`);
    lines.push(``);
    if (settings.paymentBankInfo) {
      lines.push(`🏦 *CUENTAS PARA PAGO:*`);
      lines.push(settings.paymentBankInfo);
      lines.push(``);
    }
    lines.push(`¡Quedamos atentos para confirmar tu pedido!`);
    lines.push(`📍 ${settings.address}`);

    return lines.join('\n');
  };

  const messageText = buildMessage();

  const handleCopy = () => {
    navigator.clipboard.writeText(messageText);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  const cleanPhone = (quote.clientPhone || '').replace(/\D/g, '');
  const waUrl = cleanPhone
    ? `https://wa.me/${cleanPhone}?text=${encodeURIComponent(messageText)}`
    : `https://wa.me/?text=${encodeURIComponent(messageText)}`;

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-2 sm:p-4 bg-black/50 backdrop-blur-xs">
      <div className="bg-white border border-slate-200 rounded-3xl max-w-xl w-full max-h-[85dvh] flex flex-col shadow-2xl overflow-hidden">
        <div className="shrink-0 flex items-center justify-between px-5 py-4 border-b border-slate-100 bg-slate-50/70">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center border border-emerald-200">
              <MessageSquare className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-extrabold text-slate-900">
                Cotización para WhatsApp
              </h3>
              <p className="text-xs text-slate-500">
                {quote.folio} · {quote.clientName}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-200/60 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 flex-1 overflow-y-auto">
          <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 font-mono text-xs text-slate-800 whitespace-pre-wrap leading-relaxed select-all">
            {messageText}
          </div>
        </div>

        <div className="shrink-0 flex items-center justify-between gap-3 px-5 py-3.5 pb-[max(0.875rem,env(safe-area-inset-bottom))] border-t border-slate-100 bg-slate-50/70">
          <button
            type="button"
            onClick={handleCopy}
            className={`px-4 py-2 text-xs font-bold rounded-xl flex items-center gap-1.5 transition-colors ${
              copied
                ? 'bg-emerald-600 text-white'
                : 'bg-white hover:bg-slate-100 text-slate-700 border border-slate-200'
            }`}
          >
            {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
            <span>{copied ? 'Copiado al portapapeles' : 'Copiar Texto'}</span>
          </button>

          <a
            href={waUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="px-4 py-2 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-500 rounded-xl transition-colors flex items-center gap-1.5 shadow-sm"
          >
            <ExternalLink className="w-4 h-4" />
            <span>Enviar por WhatsApp</span>
          </a>
        </div>
      </div>
    </div>
  );
};
