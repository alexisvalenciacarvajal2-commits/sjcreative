import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  Link2,
  Package,
  Percent,
  Plus,
  RefreshCw,
  ShieldAlert,
  ShoppingBag,
  Sparkles,
  Tag,
} from 'lucide-react';
import { useWorkshop } from '../context/WorkshopContext';
import {
  formatCOP,
  resolveProductFallbackImage,
} from '../lib/pricing/sjCalculator';
import {
  PaymentMethod,
  StorefrontProductType,
  VitrinaProductItem,
  WholesaleCategoryKey,
} from '../types';
import { compressImageFile } from '../lib/imageCompressor';
import { getColombiaDateIso } from '../lib/dateColombia';

type VitrinaItem = VitrinaProductItem;

const PRODUCT_TYPE_LABELS: Record<StorefrontProductType, string> = {
  exhibicion: 'Vitrina · Entrega inmediata',
  estandar_laser: 'Estándar / Mayorista',
  personalizado: 'Personalizado',
};

export const VitrinaQuickSalePanel: React.FC = () => {
  const {
    workstationProfile,
    addTransaction,
    createApprovalRequest,
    showToast,
    vitrinaItems,
    saveVitrinaItem,
    seedDefaultVitrinaCatalog,
  } = useWorkshop();
  const isMostrador = workstationProfile === 'mostrador';
  const canManageBodegazo =
    workstationProfile === 'dueno' || workstationProfile === 'admin_tecnico';

  const items = vitrinaItems;
  const [typeFilter, setTypeFilter] = useState<'all' | StorefrontProductType>('all');
  const [discountPct, setDiscountPct] = useState<0 | 30 | 50>(0);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('efectivo');
  const [transferRef, setTransferRef] = useState('');
  const [receiptPhoto, setReceiptPhoto] = useState<{ url: string; name: string } | null>(null);
  const [lastSoldId, setLastSoldId] = useState<string | null>(null);

  // Add catalog product to synced Vitrina / Portal 3-type inventory
  const [showAddVitrina, setShowAddVitrina] = useState(false);
  const [newProdName, setNewProdName] = useState('');
  const [newProdCat, setNewProdCat] = useState('Exhibición');
  const [newProdType, setNewProdType] = useState<StorefrontProductType>('exhibicion');
  const [newProdWholesaleCat, setNewProdWholesaleCat] = useState<WholesaleCategoryKey>('decoracion');
  const [newProdPrice, setNewProdPrice] = useState<number>(20000);
  const [newProdStock, setNewProdStock] = useState<number>(4);
  const [newProdMinStock, setNewProdMinStock] = useState<number>(2);
  const [newProdDims, setNewProdDims] = useState<string>('');
  const [newProdDesc, setNewProdDesc] = useState<string>('');
  const [newProdImageUrl, setNewProdImageUrl] = useState<string>('');

  // Quick custom vitrina sale
  const [customTitle, setCustomTitle] = useState('');
  const [customPrice, setCustomPrice] = useState<number>(15000);
  const [customCategory, setCustomCategory] = useState('Saldo Vitrina');

  const requiresTransferProof =
    paymentMethod === 'nequi_daviplata' ||
    paymentMethod === 'transferencia' ||
    paymentMethod === 'consignacion';

  const filteredItems = useMemo(() => {
    if (typeFilter === 'all') return items;
    return items.filter((it) => (it.productType || 'exhibicion') === typeFilter);
  }, [items, typeFilter]);

  const lowStockExhibicionItems = useMemo(
    () =>
      items.filter((it) => {
        const pType = it.productType || 'exhibicion';
        if (pType !== 'exhibicion') return false;
        const minAlert = it.stockMinimo ?? 2;
        return it.stockExhibido <= minAlert;
      }),
    [items]
  );

  const handleAddVitrinaProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newProdName.trim() || newProdPrice <= 0) return;

    const defaultLeadTime =
      newProdType === 'exhibicion'
        ? newProdStock > 0
          ? 'Entrega inmediata'
          : 'Agotado'
        : newProdType === 'estandar_laser'
          ? newProdStock > 0
            ? 'Entrega inmediata'
            : '24 a 48 horas hábiles'
          : '2 a 4 días hábiles tras aprobación de diseño y abono del 50%';

    await saveVitrinaItem({
      id: `vit-${Date.now()}`,
      nombre: newProdName.trim(),
      categoria: newProdCat.trim() || 'Exhibición',
      productType: newProdType,
      categoriaMayorista:
        newProdType === 'estandar_laser'
          ? newProdWholesaleCat
          : newProdType === 'exhibicion'
            ? 'exhibicion'
            : 'personalizado',
      precioBase: Math.max(500, Math.round(newProdPrice)),
      stockExhibido: Math.max(0, Math.round(newProdStock)),
      stockMinimo: Math.max(0, Math.round(newProdMinStock)),
      tiempoEntregaEstimado: defaultLeadTime,
      dimensiones: newProdDims.trim() || undefined,
      descripcion: newProdDesc.trim() || undefined,
      imageUrl: newProdImageUrl || undefined,
      visibleEnPortal: true,
      isBodegazo: false,
    });
    setNewProdName('');
    setNewProdPrice(20000);
    setNewProdStock(4);
    setNewProdDims('');
    setNewProdDesc('');
    setNewProdImageUrl('');
    setShowAddVitrina(false);
    showToast('Producto agregado y publicado en Vitrina y Portal Público (/portal).', 'success');
  };

  const validateTransferProof = (): boolean => {
    if (!requiresTransferProof) return true;
    if (transferRef.trim().length < 4 && !receiptPhoto?.url) {
      showToast(
        'Obligatorio: ingresa Nº de referencia (mín. 4 caracteres) o adjunta foto del comprobante Nequi/Transferencia.',
        'error'
      );
      return false;
    }
    return true;
  };

  const resetTransferProof = () => {
    setTransferRef('');
    setReceiptPhoto(null);
  };

  const handleToggleBodegazo = async (id: string) => {
    if (!canManageBodegazo) return;
    const target = items.find((it) => it.id === id);
    if (!target) return;
    await saveVitrinaItem({ ...target, isBodegazo: !target.isBodegazo });
  };

  const handleQuickSell = async (item: VitrinaItem) => {
    const pType = item.productType || 'exhibicion';
    if (pType === 'exhibicion' && item.stockExhibido <= 0) {
      showToast('Artículo de exhibición agotado en vitrina. Repon stock antes de vender.', 'warning');
      return;
    }

    const isApprovedBodegazo = Boolean(item.isBodegazo);
    const appliedDiscount = discountPct;
    const finalPrice = Math.round((item.precioBase * (100 - appliedDiscount)) / 100);

    // Antifraud Rule 2: Mostrador can ONLY apply -30%/-50% on items pre-marked as Bodegazo by Dueño/Admin
    if (isMostrador && appliedDiscount > 15 && !isApprovedBodegazo) {
      createApprovalRequest({
        kind: 'descuento_especial',
        title: `Descuento Vitrina -${appliedDiscount}% · ${item.nombre}`,
        details: `Artículo NO marcado en Bodegazo. Base ${formatCOP(item.precioBase)} → Solicitado ${formatCOP(finalPrice)}.`,
        amount: finalPrice,
        discountPercent: appliedDiscount,
      });
      showToast(
        'Bloqueado: solo artículos marcados en Bodegazo por Gerencia aceptan -30%/-50%. Solicitud enviada a Bandeja de Aprobaciones.',
        'warning'
      );
      return;
    }

    if (!validateTransferProof()) return;

    const today = getColombiaDateIso();

    await addTransaction({
      date: today,
      type: 'ingreso_venta',
      ledger: 'sj_creative',
      category: appliedDiscount > 0 ? 'Venta Vitrina / Bodegazo' : 'Venta Rápida Vitrina',
      amount: finalPrice,
      paymentMethod,
      description: `Vitrina: ${item.nombre}${appliedDiscount > 0 ? ` (-${appliedDiscount}% Bodegazo)` : ''}${
        transferRef.trim() ? ` · Ref: ${transferRef.trim()}` : ''
      } · Entrega inmediata sin orden de máquina`,
      receiptNumber: transferRef.trim() || undefined,
      receiptImageUrl: receiptPhoto?.url,
      receiptImageName: receiptPhoto?.name,
      isReceipt: Boolean(receiptPhoto?.url),
    });

    if (item.stockExhibido > 0) {
      const nextStock = Math.max(0, item.stockExhibido - 1);
      await saveVitrinaItem({
        ...item,
        stockExhibido: nextStock,
        tiempoEntregaEstimado:
          pType === 'exhibicion'
            ? nextStock > 0
              ? 'Entrega inmediata'
              : 'Agotado'
            : nextStock > 0
              ? 'Entrega inmediata'
              : '24 a 48 horas hábiles',
      });
    }
    resetTransferProof();
    setLastSoldId(item.id);
    setTimeout(() => setLastSoldId(null), 2200);
    showToast(
      `Venta de vitrina registrada en Caja: ${formatCOP(finalPrice)} (sin crear OT).`,
      'success'
    );
  };

  const handleSellCustom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customTitle.trim() || customPrice <= 0) return;

    const finalPrice = Math.round((customPrice * (100 - discountPct)) / 100);

    // Antifraud Rule 2: Manual vitrina sales CANNOT bypass >15% discount
    if (isMostrador && discountPct > 15) {
      createApprovalRequest({
        kind: 'descuento_especial',
        title: `Venta manual Vitrina · ${customTitle.trim()}`,
        details: `Precio base ${formatCOP(customPrice)}, descuento ${discountPct}% → Final ${formatCOP(finalPrice)} (requiere autorización de Gerencia).`,
        amount: finalPrice,
        discountPercent: discountPct,
      });
      showToast(
        'Bloqueado: en ventas manuales de vitrina, descuentos >15% requieren aprobación del Dueño. Solicitud enviada.',
        'warning'
      );
      return;
    }

    if (!validateTransferProof()) return;

    const today = getColombiaDateIso();

    await addTransaction({
      date: today,
      type: 'ingreso_venta',
      ledger: 'sj_creative',
      category: discountPct > 0 ? 'Venta Vitrina / Bodegazo' : 'Venta Rápida Vitrina',
      amount: finalPrice,
      paymentMethod,
      description: `Vitrina (${customCategory}): ${customTitle.trim()}${
        discountPct > 0 ? ` (-${discountPct}% Bodegazo)` : ''
      }${transferRef.trim() ? ` · Ref: ${transferRef.trim()}` : ''} · Venta directa sin orden de máquina`,
      receiptNumber: transferRef.trim() || undefined,
      receiptImageUrl: receiptPhoto?.url,
      receiptImageName: receiptPhoto?.name,
      isReceipt: Boolean(receiptPhoto?.url),
    });

    setCustomTitle('');
    resetTransferProof();
    showToast(
      `Saldo vendido en 1 clic: ${formatCOP(finalPrice)} registrado en Caja del Día.`,
      'success'
    );
  };

  const handleRestock = async (id: string) => {
    if (!canManageBodegazo) return;
    const target = items.find((it) => it.id === id);
    if (!target) return;
    const nextStock = target.stockExhibido + 1;
    await saveVitrinaItem({
      ...target,
      stockExhibido: nextStock,
      tiempoEntregaEstimado:
        (target.productType || 'exhibicion') === 'exhibicion' || nextStock > 0
          ? 'Entrega inmediata'
          : target.tiempoEntregaEstimado,
    });
  };

  const totalStockUnits = useMemo(
    () => items.reduce((acc, it) => acc + it.stockExhibido, 0),
    [items]
  );

  return (
    <div className="space-y-5">
      {/* Barra superior de descuento rápido y método de pago */}
      <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-100 text-amber-800">
              <ShoppingBag className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Catálogo 3 Tipos · Vitrina, Mayorista y Portal Público
              </h3>
              <p className="text-xs text-slate-500">
                Sincronizado en vivo con <code className="font-mono font-bold text-[#0E5D6D]">/portal</code> ·{' '}
                {totalStockUnits} un. listas para entrega inmediata
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {/* Descuentos rápidos 0%, -30%, -50% (Bodegazo autorizado) */}
            <div className="flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 p-1">
              <span className="px-2 text-[11px] font-bold text-slate-500">
                <Percent className="mr-1 inline h-3 w-3" />
                Descuento:
              </span>
              {([0, 30, 50] as const).map((pct) => (
                <button
                  key={pct}
                  type="button"
                  onClick={() => setDiscountPct(pct)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-bold tabular-nums transition ${
                    discountPct === pct
                      ? pct === 0
                        ? 'bg-slate-900 text-white'
                        : 'bg-amber-600 text-white'
                      : 'text-slate-600 hover:bg-white'
                  }`}
                >
                  {pct === 0 ? '0% Normal' : `-${pct}%`}
                </button>
              ))}
            </div>

            <select
              value={paymentMethod}
              onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
              className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-800 focus:border-[#229BB1] focus:outline-none"
            >
              <option value="efectivo">Efectivo</option>
              <option value="nequi_daviplata">Nequi / Daviplata</option>
              <option value="transferencia">Transferencia</option>
              <option value="consignacion">Consignación</option>
              <option value="tarjeta">Tarjeta / Datáfono</option>
            </select>
          </div>
        </div>

        {/* Low stock alert for Gerencia */}
        {canManageBodegazo && lowStockExhibicionItems.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
            <div className="flex items-center gap-2 font-semibold">
              <AlertTriangle className="h-4 w-4 text-amber-700 shrink-0" />
              <span>
                Stock mínimo en vitrina ({lowStockExhibicionItems.length}):{' '}
                <strong>
                  {lowStockExhibicionItems
                    .slice(0, 3)
                    .map((i) => `${i.nombre} (${i.stockExhibido} un.)`)
                    .join(', ')}
                </strong>
              </span>
            </div>
          </div>
        )}

        {/* Transfer Proof Bar (P0-8 mandatory for digital methods) */}
        {requiresTransferProof && (
          <div className="flex flex-wrap items-center gap-2.5 rounded-xl border border-[#BDE0E8] bg-[#F4FAFB] p-3 text-xs">
            <span className="font-bold text-[#0E5D6D]">
              Soporte transferencia obligatorio (Ref mín. 4 caracteres o Foto):
            </span>
            <input
              type="text"
              value={transferRef}
              onChange={(e) => setTransferRef(e.target.value)}
              placeholder="Nº referencia / aprobación *"
              className="min-w-[180px] flex-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-mono text-xs text-slate-900"
            />
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#229BB1]/40 bg-white px-3 py-1.5 font-bold text-[#0E5D6D] hover:bg-[#EAF6F9]">
              <Camera className="h-3.5 w-3.5" />
              <span>{receiptPhoto ? 'Comprobante ✓' : 'Adjuntar captura'}</span>
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  try {
                    const url = await compressImageFile(file, 800, 0.60);
                    setReceiptPhoto({ url, name: file.name || 'comprobante-vitrina.jpg' });
                  } catch {
                    showToast('No se pudo procesar la imagen del comprobante.', 'error');
                  }
                  e.target.value = '';
                }}
              />
            </label>
          </div>
        )}

        {isMostrador && discountPct > 0 && (
          <div className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] font-semibold text-amber-900">
            <ShieldAlert className="h-4 w-4 shrink-0 text-amber-700" />
            <span>
              Los descuentos de Bodegazo (-30% / -50%) aplican directamente solo en artículos
              marcados como <strong>Bodegazo</strong> por Gerencia. En otros artículos se enviará
              solicitud de aprobación al Dueño.
            </span>
          </div>
        )}
      </div>

      {/* Filtro por los 3 Tipos de Producto + Controles de publicación */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 p-1 text-xs overflow-x-auto">
          {([
            { id: 'all', label: `Todos (${items.length})` },
            {
              id: 'exhibicion',
              label: `Vitrina (${items.filter((i) => (i.productType || 'exhibicion') === 'exhibicion').length})`,
            },
            {
              id: 'estandar_laser',
              label: `Estándar / Mayorista (${items.filter((i) => i.productType === 'estandar_laser').length})`,
            },
            {
              id: 'personalizado',
              label: `Personalizados (${items.filter((i) => i.productType === 'personalizado').length})`,
            },
          ] as const).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setTypeFilter(tab.id)}
              className={`rounded-lg px-2.5 py-1.5 font-bold whitespace-nowrap transition ${
                typeFilter === tab.id
                  ? 'bg-white text-[#0E5D6D] shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={async () => {
              const portalUrl = `${window.location.origin}/portal`;
              try {
                await navigator.clipboard.writeText(portalUrl);
                showToast(`Enlace público copiado: ${portalUrl}`, 'success');
              } catch {
                showToast(`Portal público disponible en: ${portalUrl}`, 'info');
              }
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-[#0E5D6D] hover:bg-[#EAF6F9]"
            title="Copiar enlace de la tienda pública para compartir por WhatsApp"
          >
            <Link2 className="h-3.5 w-3.5 text-[#179BAE]" />
            <span>Copiar enlace /portal</span>
          </button>
          <button
            type="button"
            onClick={() => seedDefaultVitrinaCatalog()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
            title="Publicar catálogo base de los 3 tipos (blondas, souvenirs, toppers, letreros) en Firestore y /portal"
          >
            <RefreshCw className="h-3.5 w-3.5 text-[#179BAE]" />
            <span>Sincronizar catálogo 3 tipos</span>
          </button>
          <button
            type="button"
            onClick={() => setShowAddVitrina((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#229BB1]/40 bg-[#EAF6F9] px-3 py-1.5 text-xs font-bold text-[#0E5D6D] hover:bg-[#d8eff4]"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>{showAddVitrina ? 'Cerrar formulario' : 'Agregar producto'}</span>
          </button>
        </div>
      </div>

      {showAddVitrina && (
        <form
          onSubmit={handleAddVitrinaProduct}
          className="rounded-2xl border border-[#BDE0E8] bg-[#F4FAFB] p-4 space-y-3 text-xs"
        >
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
            <input
              type="text"
              required
              value={newProdName}
              onChange={(e) => setNewProdName(e.target.value)}
              placeholder="Nombre del producto *"
              className="sm:col-span-5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-slate-900"
            />
            <select
              value={newProdType}
              onChange={(e) => setNewProdType(e.target.value as StorefrontProductType)}
              className="sm:col-span-3 rounded-xl border border-slate-200 bg-white px-3 py-2 font-semibold text-slate-900"
            >
              <option value="exhibicion">Tipo 1 · Exhibición (Vitrina)</option>
              <option value="estandar_laser">Tipo 2 · Estándar / Mayorista</option>
              <option value="personalizado">Tipo 3 · Personalizado</option>
            </select>
            <input
              type="text"
              value={newProdCat}
              onChange={(e) => setNewProdCat(e.target.value)}
              placeholder="Categoría"
              className="sm:col-span-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-slate-900"
            />
            <input
              type="text"
              value={newProdDims}
              onChange={(e) => setNewProdDims(e.target.value)}
              placeholder="Medidas (ej. 30×16 cm)"
              className="sm:col-span-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-slate-900"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-center">
            <input
              type="number"
              min={500}
              step={500}
              required
              value={newProdPrice}
              onChange={(e) => setNewProdPrice(Number(e.target.value) || 0)}
              placeholder="Precio COP"
              className="sm:col-span-2 rounded-xl border border-slate-200 bg-white px-3 py-2 font-mono font-bold text-slate-900"
            />
            <input
              type="number"
              min={0}
              value={newProdStock}
              onChange={(e) => setNewProdStock(Number(e.target.value) || 0)}
              placeholder="Stock actual"
              title="Stock actual disponible"
              className="sm:col-span-2 rounded-xl border border-slate-200 bg-white px-2.5 py-2 font-mono font-bold text-slate-900"
            />
            <input
              type="number"
              min={0}
              value={newProdMinStock}
              onChange={(e) => setNewProdMinStock(Number(e.target.value) || 0)}
              placeholder="Stock mín."
              title="Alerta de stock mínimo"
              className="sm:col-span-2 rounded-xl border border-slate-200 bg-white px-2.5 py-2 font-mono text-slate-900"
            />
            {newProdType === 'estandar_laser' ? (
              <select
                value={newProdWholesaleCat}
                onChange={(e) => setNewProdWholesaleCat(e.target.value as WholesaleCategoryKey)}
                className="sm:col-span-2 rounded-xl border border-slate-200 bg-white px-2.5 py-2 font-semibold text-slate-800"
              >
                <option value="reposteria">Repostería</option>
                <option value="souvenirs">Souvenirs</option>
                <option value="decoracion">Decoración</option>
              </select>
            ) : (
              <input
                type="text"
                value={newProdDesc}
                onChange={(e) => setNewProdDesc(e.target.value)}
                placeholder="Descripción breve para /portal"
                className="sm:col-span-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-slate-900"
              />
            )}
            <label className="sm:col-span-2 inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-[#229BB1]/40 bg-white px-3 py-2 font-bold text-[#0E5D6D] hover:bg-[#EAF6F9]">
              <Camera className="h-3.5 w-3.5" />
              <span>{newProdImageUrl ? 'Foto lista ✓' : 'Foto (Base64)'}</span>
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  try {
                    const url = await compressImageFile(file, 800, 0.60);
                    setNewProdImageUrl(url);
                  } catch {
                    showToast('No se pudo comprimir la foto del producto.', 'error');
                  }
                  e.target.value = '';
                }}
              />
            </label>
            <button
              type="submit"
              className="sm:col-span-2 rounded-xl bg-[#0E4D5B] hover:bg-[#0A3D49] text-white font-bold px-3 py-2"
            >
              Guardar y Publicar
            </button>
          </div>
        </form>
      )}

      {/* Grilla de artículos en vitrina y catálogo */}
      {filteredItems.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-center text-xs text-slate-500">
          No hay artículos en esta categoría todavía. Usa <strong>&quot;Sincronizar catálogo 3 tipos&quot;</strong> o{' '}
          <strong>&quot;Agregar producto&quot;</strong>.
        </div>
      ) : null}
      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
        {filteredItems.map((item) => {
          const pType: StorefrontProductType = item.productType || 'exhibicion';
          const isBodegazo = Boolean(item.isBodegazo);
          const discounted = Math.round((item.precioBase * (100 - discountPct)) / 100);
          const isJustSold = lastSoldId === item.id;
          const isOutOfStock = pType === 'exhibicion' && item.stockExhibido <= 0;
          const isLowStock =
            pType === 'exhibicion' &&
            item.stockExhibido > 0 &&
            item.stockExhibido <= (item.stockMinimo ?? 2);
          const needsApproval = isMostrador && discountPct > 15 && !isBodegazo;
          const thumbSrc = resolveProductFallbackImage(item);

          return (
            <div
              key={item.id}
              className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white overflow-hidden shadow-xs transition hover:border-[#229BB1]/50"
            >
              <div>
                <div className="relative h-32 w-full bg-stone-100 overflow-hidden">
                  <img
                    src={thumbSrc}
                    alt={item.nombre}
                    className="h-full w-full object-cover"
                    loading="lazy"
                  />
                  <div className="absolute top-2 left-2 flex items-center gap-1.5">
                    <span className="rounded-md bg-white/95 backdrop-blur-xs px-2 py-0.5 text-[10px] font-bold text-slate-800 shadow-xs">
                      {PRODUCT_TYPE_LABELS[pType]}
                    </span>
                    {isBodegazo && (
                      <span className="rounded-md bg-amber-500 px-2 py-0.5 text-[10px] font-extrabold text-white">
                        BODEGAZO
                      </span>
                    )}
                  </div>
                </div>

                <div className="p-4">
                  <div className="mb-1.5 flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500">
                      <Tag className="h-3 w-3" />
                      {item.categoria}
                      {item.dimensiones ? ` · ${item.dimensiones}` : ''}
                    </span>
                    <div className="flex items-center gap-1.5 text-xs font-semibold tabular-nums">
                      <span
                        className={
                          isOutOfStock
                            ? 'text-rose-600 font-bold'
                            : isLowStock
                              ? 'text-amber-700 font-bold'
                              : 'text-slate-500'
                        }
                      >
                        {isOutOfStock
                          ? 'Agotado'
                          : pType === 'estandar_laser' && item.stockExhibido === 0
                            ? 'Bajo pedido'
                            : `Stock: ${item.stockExhibido}`}
                      </span>
                      {canManageBodegazo && (
                        <button
                          type="button"
                          onClick={() => handleRestock(item.id)}
                          className="rounded border border-slate-200 px-1.5 py-0.5 text-[10px] font-bold text-slate-600 hover:bg-slate-100"
                          title="Sumar 1 unidad a stock"
                        >
                          +1
                        </button>
                      )}
                    </div>
                  </div>

                  <h4 className="text-sm font-bold text-slate-900">{item.nombre}</h4>
                  <div className="mt-1 text-[11px] text-slate-500 flex items-center gap-1">
                    <Package className="w-3 h-3 shrink-0" />
                    <span>
                      {pType === 'exhibicion'
                        ? item.stockExhibido > 0
                          ? 'Entrega inmediata'
                          : 'Agotado en vitrina'
                        : item.stockExhibido > 0
                          ? 'Entrega inmediata'
                          : item.tiempoEntregaEstimado || '24 a 48 horas hábiles'}
                    </span>
                  </div>

                  <div className="mt-3 flex items-baseline gap-2 tabular-nums">
                    <span className="text-xl font-black text-slate-900">{formatCOP(discounted)}</span>
                    {discountPct > 0 && (
                      <>
                        <span className="text-xs text-slate-400 line-through">
                          {formatCOP(item.precioBase)}
                        </span>
                        <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800">
                          -{discountPct}%
                        </span>
                      </>
                    )}
                  </div>

                  {item.preciosEscalonados && item.preciosEscalonados.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-1 text-[10px] font-mono tabular-nums text-slate-600">
                      {item.preciosEscalonados.map((t) => (
                        <span
                          key={t.minQty}
                          className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5"
                        >
                          {t.minQty}+: {formatCOP(t.unitPrice)}
                        </span>
                      ))}
                    </div>
                  )}

                  {canManageBodegazo && (
                    <button
                      type="button"
                      onClick={() => handleToggleBodegazo(item.id)}
                      className={`mt-2.5 rounded-lg border px-2.5 py-1 text-[11px] font-bold transition ${
                        isBodegazo
                          ? 'border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100'
                          : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      {isBodegazo ? 'Quitar de Bodegazo' : 'Marcar Bodegazo (-30%/-50%)'}
                    </button>
                  )}
                </div>
              </div>

              <div className="px-4 pb-4">
                <button
                  type="button"
                  disabled={isOutOfStock}
                  onClick={() => handleQuickSell(item)}
                  className={`inline-flex w-full items-center justify-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-bold transition disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-500 ${
                    isJustSold
                      ? 'bg-emerald-600 text-white'
                      : needsApproval
                        ? 'bg-amber-600 text-white hover:bg-amber-700'
                        : 'bg-[#229BB1] text-white hover:bg-[#179BAE]'
                  }`}
                >
                  {isOutOfStock ? (
                    <span>Agotado en vitrina</span>
                  ) : isJustSold ? (
                    <>
                      <CheckCircle2 className="h-4 w-4" />
                      Cobrado y en Caja
                    </>
                  ) : needsApproval ? (
                    <>
                      <ShieldAlert className="h-4 w-4" />
                      Solicitar Aprobación ({formatCOP(discounted)})
                    </>
                  ) : (
                    <>
                      <Sparkles className="h-4 w-4" />
                      Vender en 1 Clic ({formatCOP(discounted)})
                    </>
                  )}
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Venta libre de saldo o artículo exhibido */}
      <form
        onSubmit={handleSellCustom}
        className="rounded-2xl border border-slate-200 bg-slate-50/80 p-4"
      >
        <div className="mb-3 flex items-center justify-between gap-2 text-xs font-bold text-slate-800">
          <div className="flex items-center gap-2">
            <Plus className="h-4 w-4 text-[#179BAE]" />
            <span>Registrar artículo suelto o saldo de vitrina (sin OT)</span>
          </div>
          {isMostrador && (
            <span className="text-[11px] font-semibold text-slate-500">
              Sin mínimo de venta · Máx. 15% dto. sin aprobación
            </span>
          )}
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
          <input
            type="text"
            value={customTitle}
            onChange={(e) => setCustomTitle(e.target.value)}
            placeholder="Ej: Letrero vitrina 'Bienvenidos' MDF 30x16"
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 sm:col-span-5 focus:border-[#229BB1] focus:outline-none"
          />
          <input
            type="text"
            value={customCategory}
            onChange={(e) => setCustomCategory(e.target.value)}
            placeholder="Categoría"
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 sm:col-span-2 focus:border-[#229BB1] focus:outline-none"
          />
          <input
            type="number"
            min={500}
            step={500}
            value={customPrice}
            onChange={(e) => setCustomPrice(Number(e.target.value) || 0)}
            placeholder="Precio base COP"
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 font-mono text-xs font-bold text-slate-900 tabular-nums sm:col-span-2 focus:border-[#229BB1] focus:outline-none"
          />
          <button
            type="submit"
            disabled={!customTitle.trim() || customPrice <= 0}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white hover:bg-slate-800 disabled:opacity-50 sm:col-span-3"
          >
            {isMostrador && discountPct > 15
              ? 'Solicitar aprobación'
              : `Cobrar ${formatCOP(Math.round((customPrice * (100 - discountPct)) / 100))}`}
          </button>
        </div>
      </form>
    </div>
  );
};
