import React, { useEffect, useRef, useState } from 'react';
import {
  Camera,
  Image as ImageIcon,
  X,
  Receipt,
  Calendar,
  Building2,
  Hash,
  CreditCard,
  Tag,
  Trash2,
  RefreshCw,
} from 'lucide-react';
import { FinancialTransaction, NegocioId, PaymentMethod } from '../types';
import { compressImageFile } from '../lib/imageCompressor';
import { BrandLogo } from './BrandLogo';
import { getColombiaDateIso } from '../lib/dateColombia';

const fmtCOP = (n: number) => `$${Math.round(n || 0).toLocaleString('es-CO')}`;

const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  efectivo: 'Efectivo',
  transferencia: 'Transferencia',
  nequi_daviplata: 'Nequi / Daviplata',
  consignacion: 'Consignación',
  tarjeta: 'Tarjeta',
};

const RECEIPT_CATEGORIES = [
  'Materiales',
  'Insumos',
  'Servicios',
  'Herramientas',
  'Transporte',
  'Mantenimiento',
  'Venta / Abono',
  'Otro',
];

export const isReceiptTransaction = (tx: FinancialTransaction): boolean =>
  Boolean(tx.isReceipt || tx.receiptImageUrl || tx.receiptNumber || tx.receiptVendor);

interface AddCashReceiptModalProps {
  isOpen: boolean;
  defaultLedger?: NegocioId;
  allowExpenses?: boolean;
  lockedLedger?: NegocioId;
  onClose: () => void;
  onSave: (tx: Omit<FinancialTransaction, 'id' | 'registeredBy'>) => Promise<void>;
}

export const AddCashReceiptModal: React.FC<AddCashReceiptModalProps> = ({
  isOpen,
  defaultLedger = 'sj_creative',
  allowExpenses = true,
  lockedLedger,
  onClose,
  onSave,
}) => {
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const galleryInputRef = useRef<HTMLInputElement | null>(null);

  const [kind, setKind] = useState<'gasto' | 'ingreso'>(allowExpenses ? 'gasto' : 'ingreso');
  const [ledger, setLedger] = useState<NegocioId>(lockedLedger || defaultLedger);
  const [vendor, setVendor] = useState('');
  const [receiptNumber, setReceiptNumber] = useState('');
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(() => getColombiaDateIso());
  const [category, setCategory] = useState(allowExpenses ? 'Materiales' : 'Venta / Abono');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('efectivo');
  const [paymentStatus, setPaymentStatus] = useState<'pagado' | 'pendiente_pago'>('pagado');
  const [dueDate, setDueDate] = useState('');
  const [description, setDescription] = useState('');
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [photoName, setPhotoName] = useState<string>('');
  const [compressing, setCompressing] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!allowExpenses) {
      setKind('ingreso');
      setCategory('Venta / Abono');
    }
    if (lockedLedger) {
      setLedger(lockedLedger);
    }
  }, [allowExpenses, lockedLedger, isOpen]);

  if (!isOpen) return null;

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setCompressing(true);
    try {
      const dataUrl = await compressImageFile(file, 800, 0.60);
      setPhotoUrl(dataUrl);
      setPhotoName(file.name || `recibo-${Date.now()}.jpg`);
    } catch {
      setError('No se pudo procesar la foto del recibo. Intenta de nuevo.');
    } finally {
      setCompressing(false);
      e.target.value = '';
    }
  };

  const resetForm = () => {
    setKind(allowExpenses ? 'gasto' : 'ingreso');
    setLedger(lockedLedger || defaultLedger);
    setVendor('');
    setReceiptNumber('');
    setAmount('');
    setDate(getColombiaDateIso());
    setCategory(allowExpenses ? 'Materiales' : 'Venta / Abono');
    setPaymentMethod('efectivo');
    setPaymentStatus('pagado');
    setDueDate('');
    setDescription('');
    setPhotoUrl(null);
    setPhotoName('');
    setError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    const rawAmount = amount.trim();
    if (!rawAmount || rawAmount.includes('-')) {
      setError('Ingresa un monto positivo válido mayor a $0.');
      return;
    }
    const numericAmount = Number(rawAmount.replace(/[^\d.]/g, ''));
    if (!photoUrl) {
      setError('Toma o adjunta la foto del recibo para archivarlo.');
      return;
    }
    if (!vendor.trim()) {
      setError('Especifica el proveedor o emisor del recibo.');
      return;
    }
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      setError('Ingresa un monto válido mayor a 0.');
      return;
    }
    const effectiveKind: 'gasto' | 'ingreso' = allowExpenses ? kind : 'ingreso';
    const effectiveLedger: NegocioId = lockedLedger || ledger;

    setSubmitting(true);
    setError(null);
    try {
      const conceptText = description.trim()
        ? `${vendor.trim()} — ${description.trim()}`
        : `Recibo ${receiptNumber.trim() ? `#${receiptNumber.trim()} · ` : ''}${vendor.trim()}`;

      await onSave({
        date: date || getColombiaDateIso(),
        type: effectiveKind === 'ingreso' ? 'ingreso_venta' : 'gasto_operativo',
        ledger: effectiveLedger,
        category,
        amount: Math.round(numericAmount),
        paymentMethod,
        paymentStatus: effectiveKind === 'gasto' ? paymentStatus : undefined,
        dueDate:
          effectiveKind === 'gasto' && paymentStatus === 'pendiente_pago' && dueDate
            ? dueDate
            : undefined,
        description: conceptText,
        isReceipt: true,
        receiptVendor: vendor.trim(),
        receiptNumber: receiptNumber.trim() || undefined,
        receiptImageUrl: photoUrl,
        receiptImageName: photoName || 'recibo.jpg',
        receiptNotes: description.trim() || undefined,
      });
      resetForm();
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-[2px] flex items-end sm:items-center justify-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg bg-white rounded-t-3xl sm:rounded-3xl max-h-[85dvh] flex flex-col overflow-hidden shadow-2xl border border-[#DFEAEE]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Tertiary Oak Inlay */}
        <div className="h-1.5 w-full wood-oak-inlay shrink-0" />

        {/* Header */}
        <div className="px-5 py-3.5 border-b border-[#EBF2F4] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <BrandLogo variant="mark" className="w-8" />
            <div className="min-w-0">
              <h3 className="text-base font-extrabold text-slate-900 truncate">
                Agregar recibo a Caja
              </h3>
              <p className="text-[11px] text-slate-500">
                Toma la foto y registra los datos del soporte
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-600 shrink-0"
            aria-label="Cerrar"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Form */}
        <form
          onSubmit={handleSubmit}
          className="flex flex-col flex-1 min-h-0"
        >
          <div className="flex-1 overflow-y-auto px-5 py-4 pb-24 sm:pb-6 space-y-4">
          {/* Hidden camera & gallery inputs */}
          <input
            ref={cameraInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            onChange={handleFileChange}
            className="hidden"
          />
          <input
            ref={galleryInputRef}
            type="file"
            accept="image/*"
            onChange={handleFileChange}
            className="hidden"
          />

          {/* Photo Capture Zone */}
          <div className="space-y-2">
            <label className="block text-xs font-bold text-slate-700">
              1. Foto del recibo *
            </label>

            {photoUrl ? (
              <div className="relative rounded-2xl overflow-hidden border border-[#CBE4EA] bg-slate-950/5">
                <img
                  src={photoUrl}
                  alt="Vista previa del recibo"
                  className="w-full max-h-56 object-contain bg-slate-100"
                />
                <div className="p-2.5 bg-white border-t border-[#EBF2F4] flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold text-emerald-700 truncate">
                    Foto capturada lista para archivar
                  </span>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => cameraInputRef.current?.click()}
                      className="px-2.5 py-1.5 rounded-xl bg-[#EAF6F9] text-[#0E5D6D] text-[11px] font-bold inline-flex items-center gap-1"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>Retomar</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setPhotoUrl(null);
                        setPhotoName('');
                      }}
                      className="px-2.5 py-1.5 rounded-xl bg-rose-50 text-rose-600 text-[11px] font-bold"
                    >
                      Quitar
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  disabled={compressing}
                  onClick={() => cameraInputRef.current?.click()}
                  className="min-h-[96px] rounded-2xl border-2 border-dashed border-[#8CCBD7] bg-[#EAF6F9]/70 hover:bg-[#EAF6F9] active:scale-[0.98] flex flex-col items-center justify-center gap-1.5 text-[#0E5D6D] transition-all"
                >
                  <Camera className="w-6 h-6 text-[#229BB1]" />
                  <span className="text-xs font-extrabold">
                    {compressing ? 'Procesando...' : 'Tomar foto'}
                  </span>
                  <span className="text-[10px] text-[#197C8F]">Abrir cámara</span>
                </button>

                <button
                  type="button"
                  disabled={compressing}
                  onClick={() => galleryInputRef.current?.click()}
                  className="min-h-[96px] rounded-2xl border-2 border-dashed border-[#DFD2C3] bg-[#FAF6F0]/70 hover:bg-[#F5ECE0] active:scale-[0.98] flex flex-col items-center justify-center gap-1.5 text-slate-700 transition-all"
                >
                  <ImageIcon className="w-6 h-6 text-[#A67744]" />
                  <span className="text-xs font-extrabold">Subir imagen</span>
                  <span className="text-[10px] text-slate-500">Galería o captura</span>
                </button>
              </div>
            )}
          </div>

          {/* Type & Business */}
          <div className="space-y-2.5">
            <label className="block text-xs font-bold text-slate-700">
              2. Datos del recibo
            </label>

            {allowExpenses ? (
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setKind('gasto')}
                  className={`min-h-[42px] rounded-xl text-xs font-bold border transition-colors ${
                    kind === 'gasto'
                      ? 'bg-rose-600 text-white border-rose-600'
                      : 'bg-slate-50 text-slate-600 border-slate-200'
                  }`}
                >
                  Gasto / Compra (-)
                </button>
                <button
                  type="button"
                  onClick={() => setKind('ingreso')}
                  className={`min-h-[42px] rounded-xl text-xs font-bold border transition-colors ${
                    kind === 'ingreso'
                      ? 'bg-emerald-600 text-white border-emerald-600'
                      : 'bg-slate-50 text-slate-600 border-slate-200'
                  }`}
                >
                  Ingreso / Soporte (+)
                </button>
              </div>
            ) : (
              <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3.5 py-2.5 text-xs font-bold text-emerald-800">
                Ingreso / Soporte de Cobro (+) · Mostrador SJ
              </div>
            )}

            {allowExpenses && kind === 'gasto' && (
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-2.5 space-y-2">
                <div className="text-[11px] font-bold text-slate-700">
                  Estado del egreso (evita doble descuento en caja)
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setPaymentStatus('pagado')}
                    className={`px-2.5 py-2 rounded-xl text-[11px] font-bold border text-left transition-colors ${
                      paymentStatus === 'pagado'
                        ? 'bg-emerald-50 border-emerald-400 text-emerald-900'
                        : 'bg-white border-slate-200 text-slate-600'
                    }`}
                  >
                    Pagado hoy
                    <span className="block text-[10px] font-normal opacity-80">
                      Descuenta caja hoy
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPaymentStatus('pendiente_pago')}
                    className={`px-2.5 py-2 rounded-xl text-[11px] font-bold border text-left transition-colors ${
                      paymentStatus === 'pendiente_pago'
                        ? 'bg-amber-50 border-amber-400 text-amber-900'
                        : 'bg-white border-slate-200 text-slate-600'
                    }`}
                  >
                    Factura pendiente
                    <span className="block text-[10px] font-normal opacity-80">
                      Por pagar · No toca caja
                    </span>
                  </button>
                </div>
                {paymentStatus === 'pendiente_pago' && (
                  <div className="flex items-center gap-2 pt-0.5">
                    <label className="text-[11px] font-semibold text-amber-900 shrink-0">
                      Vencimiento (opc.):
                    </label>
                    <input
                      type="date"
                      value={dueDate}
                      onChange={(e) => setDueDate(e.target.value)}
                      className="flex-1 bg-white border border-amber-300 rounded-lg px-2.5 py-1.5 font-mono text-xs"
                    />
                  </div>
                )}
              </div>
            )}

            {lockedLedger ? (
              <div className="rounded-xl bg-[#EAF6F9] border border-[#BDE0E8] px-3.5 py-2 text-xs font-bold text-[#0E5D6D]">
                Libro contable: {lockedLedger === 'sj_creative' ? 'SJ Creative' : 'El Artesano'}
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setLedger('sj_creative')}
                  className={`min-h-[40px] rounded-xl text-xs font-bold border transition-colors ${
                    ledger === 'sj_creative'
                      ? 'bg-[#229BB1] text-white border-[#229BB1]'
                      : 'bg-white text-slate-600 border-slate-200'
                  }`}
                >
                  SJ Creative
                </button>
                <button
                  type="button"
                  onClick={() => setLedger('el_artesano')}
                  className={`min-h-[40px] rounded-xl text-xs font-bold border transition-colors ${
                    ledger === 'el_artesano'
                      ? 'bg-[#229BB1] text-white border-[#229BB1]'
                      : 'bg-white text-slate-600 border-slate-200'
                  }`}
                >
                  El Artesano
                </button>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                  Proveedor / Emisor *
                </label>
                <input
                  type="text"
                  required
                  value={vendor}
                  onChange={(e) => setVendor(e.target.value)}
                  placeholder="Ej. Homecenter, Ferretería..."
                  className="w-full min-h-[46px] px-3.5 rounded-xl bg-[#F8FAFB] border border-[#DAE6EA] focus:bg-white focus:border-[#229BB1] focus:outline-none text-base sm:text-sm text-slate-900"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                  Nº Recibo / Factura
                </label>
                <input
                  type="text"
                  value={receiptNumber}
                  onChange={(e) => setReceiptNumber(e.target.value)}
                  placeholder="Ej. FAC-0452"
                  className="w-full min-h-[46px] px-3.5 rounded-xl bg-[#F8FAFB] border border-[#DAE6EA] focus:bg-white focus:border-[#229BB1] focus:outline-none text-base sm:text-sm font-mono text-slate-900"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                  Monto ($) *
                </label>
                <input
                  type="number"
                  inputMode="numeric"
                  min="1"
                  required
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="0"
                  className="w-full min-h-[46px] px-3.5 rounded-xl bg-[#F8FAFB] border border-[#DAE6EA] focus:bg-white focus:border-[#229BB1] focus:outline-none text-base sm:text-sm font-mono font-bold text-slate-900"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                  Fecha
                </label>
                <input
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="w-full min-h-[46px] px-3.5 rounded-xl bg-[#F8FAFB] border border-[#DAE6EA] focus:bg-white focus:border-[#229BB1] focus:outline-none text-base sm:text-sm text-slate-900"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                  Categoría
                </label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full min-h-[46px] px-3 rounded-xl bg-[#F8FAFB] border border-[#DAE6EA] focus:bg-white focus:border-[#229BB1] focus:outline-none text-sm text-slate-900 font-medium"
                >
                  {RECEIPT_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                  Método de pago
                </label>
                <select
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                  className="w-full min-h-[46px] px-3 rounded-xl bg-[#F8FAFB] border border-[#DAE6EA] focus:bg-white focus:border-[#229BB1] focus:outline-none text-sm text-slate-900 font-medium"
                >
                  <option value="efectivo">Efectivo</option>
                  <option value="transferencia">Transferencia</option>
                  <option value="nequi_daviplata">Nequi / Daviplata</option>
                  <option value="consignacion">Consignación</option>
                  <option value="tarjeta">Tarjeta</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                Detalle / Concepto
              </label>
              <textarea
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Ej. 2 láminas MDF 18mm, bisagras y tornillería..."
                className="w-full p-3 rounded-xl bg-[#F8FAFB] border border-[#DAE6EA] focus:bg-white focus:border-[#229BB1] focus:outline-none text-base sm:text-sm text-slate-900"
              />
            </div>
          </div>

          {error && (
            <div className="px-3.5 py-2.5 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-700">
              {error}
            </div>
          )}
          </div>

          <div className="shrink-0 border-t border-slate-100 bg-white px-5 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
            <button
              type="submit"
              disabled={submitting || compressing}
              className="w-full min-h-[48px] rounded-2xl brand-teal-btn disabled:opacity-60 text-white font-bold text-sm flex items-center justify-center gap-2 shadow-xs"
            >
              <Receipt className="w-4 h-4 text-[#F3D9BA]" />
              <span>{submitting ? 'Guardando recibo...' : 'Guardar recibo en Caja'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

interface CashReceiptViewerModalProps {
  receipt: FinancialTransaction | null;
  onClose: () => void;
  onDelete?: (id: string) => Promise<void>;
}

export const CashReceiptViewerModal: React.FC<CashReceiptViewerModalProps> = ({
  receipt,
  onClose,
  onDelete,
}) => {
  const [confirmDelete, setConfirmDelete] = useState(false);

  if (!receipt) return null;

  const isIncome = receipt.type === 'ingreso_venta';

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-[2px] flex items-end sm:items-center justify-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg bg-white rounded-t-3xl sm:rounded-3xl max-h-[85dvh] flex flex-col overflow-hidden shadow-2xl border border-[#DFEAEE]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="h-1.5 w-full wood-oak-inlay shrink-0" />

        <div className="px-5 py-3.5 border-b border-[#EBF2F4] flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <div className="text-[11px] font-bold text-[#229BB1] uppercase tracking-wide">
              Recibo archivado {receipt.receiptNumber ? `· #${receipt.receiptNumber}` : ''}
            </div>
            <h3 className="text-base font-extrabold text-slate-900 truncate">
              {receipt.receiptVendor || receipt.description}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-600 shrink-0"
            aria-label="Cerrar"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4 pb-24 sm:pb-6 space-y-4">
          {receipt.receiptImageUrl && (
            <div className="rounded-2xl overflow-hidden border border-[#E2ECEF] bg-slate-950/5">
              <img
                src={receipt.receiptImageUrl}
                alt={receipt.receiptVendor || 'Foto de recibo'}
                className="w-full max-h-[46vh] object-contain bg-slate-100"
              />
            </div>
          )}

          {/* Amount highlight */}
          <div className="rounded-2xl bg-[#F8FAFB] border border-[#E2ECEF] p-4 flex items-center justify-between gap-3">
            <div>
              <div className="text-[11px] font-semibold text-slate-500">
                {isIncome ? 'Ingreso registrado' : 'Gasto registrado'}
              </div>
              <div
                className={`text-2xl font-black font-mono tabular-nums ${
                  isIncome ? 'text-emerald-700' : 'text-slate-900'
                }`}
              >
                {isIncome ? '+' : '-'}
                {fmtCOP(receipt.amount)}
              </div>
            </div>
            <span className="px-3 py-1 rounded-xl bg-[#EAF6F9] text-[#0E5D6D] border border-[#BDE0E8] text-xs font-bold">
              {receipt.ledger === 'sj_creative'
                ? 'SJ Creative'
                : receipt.ledger === 'el_artesano'
                ? 'El Artesano'
                : 'General'}
            </span>
          </div>

          {/* Structured Receipt Data */}
          <div className="grid grid-cols-2 gap-2.5 text-xs">
            <div className="p-3 rounded-xl bg-white border border-[#EBF2F4]">
              <div className="flex items-center gap-1.5 text-slate-400 text-[11px] font-semibold">
                <Building2 className="w-3.5 h-3.5 text-[#229BB1]" />
                <span>Proveedor / Emisor</span>
              </div>
              <div className="font-bold text-slate-900 mt-1 truncate">
                {receipt.receiptVendor || 'Sin especificar'}
              </div>
            </div>

            <div className="p-3 rounded-xl bg-white border border-[#EBF2F4]">
              <div className="flex items-center gap-1.5 text-slate-400 text-[11px] font-semibold">
                <Hash className="w-3.5 h-3.5 text-[#A67744]" />
                <span>Nº Recibo</span>
              </div>
              <div className="font-mono font-bold text-slate-900 mt-1 truncate">
                {receipt.receiptNumber || '—'}
              </div>
            </div>

            <div className="p-3 rounded-xl bg-white border border-[#EBF2F4]">
              <div className="flex items-center gap-1.5 text-slate-400 text-[11px] font-semibold">
                <Calendar className="w-3.5 h-3.5 text-[#229BB1]" />
                <span>Fecha</span>
              </div>
              <div className="font-mono font-bold text-slate-900 mt-1">{receipt.date}</div>
            </div>

            <div className="p-3 rounded-xl bg-white border border-[#EBF2F4]">
              <div className="flex items-center gap-1.5 text-slate-400 text-[11px] font-semibold">
                <CreditCard className="w-3.5 h-3.5 text-[#A67744]" />
                <span>Método</span>
              </div>
              <div className="font-bold text-slate-900 mt-1">
                {PAYMENT_METHOD_LABELS[receipt.paymentMethod] || receipt.paymentMethod}
              </div>
            </div>

            <div className="p-3 rounded-xl bg-white border border-[#EBF2F4] col-span-2">
              <div className="flex items-center gap-1.5 text-slate-400 text-[11px] font-semibold">
                <Tag className="w-3.5 h-3.5 text-[#229BB1]" />
                <span>Categoría & Concepto</span>
              </div>
              <div className="font-bold text-slate-900 mt-1">{receipt.category}</div>
              <div className="text-slate-600 mt-0.5 leading-relaxed">
                {receipt.receiptNotes || receipt.description}
              </div>
              <div className="text-[11px] text-slate-400 mt-2">
                Registrado por {receipt.registeredBy}
              </div>
            </div>
          </div>

          {onDelete && (
            <div className="pt-2">
              {!confirmDelete ? (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  className="w-full min-h-[44px] rounded-xl border border-rose-200 text-rose-600 hover:bg-rose-50 text-xs font-bold inline-flex items-center justify-center gap-1.5"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Eliminar recibo</span>
                </button>
              ) : (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(false)}
                    className="flex-1 min-h-[44px] rounded-xl bg-slate-100 text-slate-700 text-xs font-bold"
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await onDelete(receipt.id);
                      setConfirmDelete(false);
                      onClose();
                    }}
                    className="flex-1 min-h-[44px] rounded-xl bg-rose-600 text-white text-xs font-bold"
                  >
                    Sí, eliminar
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
