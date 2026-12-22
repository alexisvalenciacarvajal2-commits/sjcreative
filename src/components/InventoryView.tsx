import React, { useMemo, useState } from 'react';
import {
  Plus,
  AlertTriangle,
  Scissors,
  ShoppingCart,
  X,
  Check,
  Trash2,
  ChevronDown,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import { useWorkshop } from '../context/WorkshopContext';
import { canSeeMargins } from '../lib/rbac/permissions';
import { MaterialCategory, NegocioId, PurchaseItem } from '../types';
import { getColombiaDateIso } from '../lib/dateColombia';

export const InventoryView: React.FC = () => {
  const {
    materials,
    offcuts,
    purchases,
    settings,
    workstationProfile,
    hasPermission,
    addMaterial,
    updateMaterialStock,
    addOffcut,
    useOffcut,
    registerUnifiedPurchase,
    createApprovalRequest,
    showToast,
  } = useWorkshop();

  const isMostrador = workstationProfile === 'mostrador';
  const isLaserOp = workstationProfile === 'operador_laser';
  const isAuxiliar = workstationProfile === 'auxiliar_carpinteria';
  const isDueno = workstationProfile === 'dueno';
  const isAdminTech = workstationProfile === 'admin_tecnico';
  const showUnitCosts = canSeeMargins(workstationProfile);

  const canManage = (isDueno || isAdminTech) && hasPermission('inventario.gestionar');
  const canBuy = (isDueno || isAdminTech) && hasPermission('compras.unificadas');
  const canAddOffcut = canManage || isLaserOp || isAuxiliar;
  const canUseOffcut = !isMostrador;
  const canSeePurchasesAndChart = isDueno || isAdminTech;

  const [activeNegocio, setActiveNegocio] = useState<'all' | NegocioId>(
    isAuxiliar ? 'el_artesano' : 'sj_creative'
  );
  const effectiveNegocio: 'all' | NegocioId =
    isMostrador || isLaserOp
      ? 'sj_creative'
      : isAuxiliar
        ? 'el_artesano'
        : activeNegocio;
  const [showAddMat, setShowAddMat] = useState(false);
  const [showAddOffcut, setShowAddOffcut] = useState(false);
  const [showPurchaseModal, setShowPurchaseModal] = useState(false);

  // New Material form
  const [mNegocio, setMNegocio] = useState<NegocioId>('sj_creative');
  const [mName, setMName] = useState('');
  const [mCat, setMCat] = useState<MaterialCategory>('MDF');
  const [mThick, setMThick] = useState(3);
  const [mW, setMW] = useState(1220);
  const [mH, setMH] = useState(2440);
  const [mCost, setMCost] = useState(65000);
  const [mUnit, setMUnit] = useState<'pliego' | 'metro' | 'unidad' | 'galon'>('pliego');
  const [mStock, setMStock] = useState(5);
  const [mMin, setMMin] = useState(2);
  const [mSupplier, setMSupplier] = useState('');

  // New Offcut form
  const [oMatId, setOMatId] = useState(materials[0]?.id || '');
  const [oWidth, setOWidth] = useState(600);
  const [oHeight, setOHeight] = useState(400);
  const [oShelf, setOShelf] = useState('Estante R-1');

  // Unified Purchase modal state
  const [pSupplier, setPSupplier] = useState('');
  const [pInvoice, setPInvoice] = useState('');
  const [pNotes, setPNotes] = useState('');
  const [pLines, setPLines] = useState<PurchaseItem[]>([
    {
      materialId: materials[0]?.id || '',
      materialName: materials[0]?.name || '',
      destinoNegocio: materials[0]?.negocioId || 'sj_creative',
      quantity: 2,
      unitCost: materials[0]?.unitCost || 50000,
      subtotal: (materials[0]?.unitCost || 50000) * 2,
    },
  ]);

  const filteredMaterials = useMemo(() => {
    if (effectiveNegocio === 'all') return materials;
    return materials.filter((m) => m.negocioId === effectiveNegocio);
  }, [materials, effectiveNegocio]);

  const filteredOffcuts = useMemo(() => {
    const avail = offcuts.filter((o) => o.status === 'disponible');
    if (effectiveNegocio === 'all') return avail;
    return avail.filter((o) => o.negocioId === effectiveNegocio);
  }, [offcuts, effectiveNegocio]);

  const lowStockCount = useMemo(
    () => filteredMaterials.filter((m) => m.stockQty <= m.minStockAlert).length,
    [filteredMaterials]
  );

  const chartData = useMemo(
    () =>
      filteredMaterials.slice(0, 8).map((m) => ({
        name: m.name.slice(0, 14),
        Stock: m.stockQty,
        ConsumoM2: m.monthlyConsumptionM2 || 0,
      })),
    [filteredMaterials]
  );

  const handleSaveMaterial = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mName.trim()) return;
    await addMaterial({
      name: mName.trim(),
      category: mCat,
      negocioId: mNegocio,
      thicknessMm: mThick,
      sheetWidthMm: mW,
      sheetHeightMm: mH,
      unitCost: mCost,
      unitLabel: mUnit,
      stockQty: mStock,
      minStockAlert: mMin,
      supplier: mSupplier.trim() || 'Proveedor General',
      monthlyConsumptionM2: 0,
    });
    setShowAddMat(false);
    setMName('');
  };

  const handleSaveOffcut = async (e: React.FormEvent) => {
    e.preventDefault();
    const mat =
      filteredMaterials.find((m) => m.id === oMatId) ||
      filteredMaterials[0] ||
      materials[0];
    if (!mat) return;
    await addOffcut({
      materialId: mat.id,
      materialName: mat.name,
      category: mat.category,
      negocioId: mat.negocioId,
      thicknessMm: mat.thicknessMm,
      widthMm: oWidth,
      heightMm: oHeight,
      locationShelf: oShelf.trim() || 'Estante General',
      status: 'disponible',
    });
    setShowAddOffcut(false);
  };

  const handleConfirmPurchase = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pSupplier.trim() || pLines.length === 0) {
      showToast('Completa el proveedor y al menos un ítem.', 'warning');
      return;
    }
    const totalAmount = pLines.reduce((s, l) => s + l.subtotal, 0);
    await registerUnifiedPurchase({
      date: getColombiaDateIso(),
      supplier: pSupplier.trim(),
      invoiceRef: pInvoice.trim() || undefined,
      totalAmount,
      items: pLines,
      notes: pNotes.trim() || undefined,
    });
    setShowPurchaseModal(false);
    setPSupplier('');
    setPInvoice('');
    setPNotes('');
  };

  return (
    <div className="space-y-7">
      {/* Minimal Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl lg:text-3xl font-bold text-slate-900 tracking-tight">
            {isMostrador
              ? 'Stock SJ Creative'
              : isLaserOp
                ? 'Banco de Retales · SJ Creative'
                : isAuxiliar
                  ? 'Consumo & Retales · El Artesano'
                  : 'Inventario'}
          </h1>
          {isMostrador && (
            <p className="text-xs text-slate-500 mt-0.5">
              Solo lectura para confirmar disponibilidad antes de cotizar
            </p>
          )}
          {isLaserOp && (
            <p className="text-xs text-[#0E5D6D] font-semibold mt-0.5">
              Registra y reutiliza sobrantes de corte láser SJ (sin precios ni compras)
            </p>
          )}
          {isAuxiliar && (
            <p className="text-xs text-orange-700 font-semibold mt-0.5">
              Marca herrajes, tableros y retales en obra (sin costos ni precios)
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {isMostrador && (
            <button
              type="button"
              onClick={() =>
                createApprovalRequest({
                  kind: 'compra_laminas',
                  title: 'Solicitud de compra de láminas SJ',
                  details: `Solicitado desde Mostrador SJ (${lowStockCount} material(es) con stock bajo).`,
                  amount: 0,
                })
              }
              className="min-h-[42px] px-4 bg-[#179BAE] hover:bg-[#138495] text-white font-bold text-xs rounded-xl inline-flex items-center gap-1.5"
            >
              <ShoppingCart className="w-3.5 h-3.5" />
              <span>Solicitar Compra al Dueño</span>
            </button>
          )}
          {canBuy && (
            <button
              type="button"
              onClick={() => {
                if (materials.length > 0 && pLines.length === 0) {
                  const m = materials[0];
                  setPLines([
                    {
                      materialId: m.id,
                      materialName: m.name,
                      destinoNegocio: m.negocioId,
                      quantity: 1,
                      unitCost: m.unitCost,
                      subtotal: m.unitCost,
                    },
                  ]);
                }
                setShowPurchaseModal(true);
              }}
              className="min-h-[42px] px-4 bg-white hover:bg-slate-50 border border-slate-200 text-slate-800 font-semibold text-xs rounded-xl inline-flex items-center gap-1.5"
            >
              <ShoppingCart className="w-3.5 h-3.5" />
              <span>Registrar compra</span>
            </button>
          )}
          {canManage && (
            <button
              type="button"
              onClick={() => setShowAddMat(true)}
              className="min-h-[42px] px-4 bg-[#179BAE] hover:bg-[#138495] text-white font-bold text-xs rounded-xl inline-flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4" />
              <span>Nuevo material</span>
            </button>
          )}
        </div>
      </div>

      {/* Low Stock Notice */}
      {lowStockCount > 0 && (
        <div className="px-4 py-3 rounded-2xl bg-amber-50 border border-amber-200 flex items-center gap-2.5 text-xs font-semibold text-amber-900">
          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
          <span>{lowStockCount} material(es) con stock bajo.</span>
        </div>
      )}

      {/* Warehouse Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        {!isMostrador && !isAuxiliar && !isLaserOp ? (
          <div className="inline-flex items-center bg-slate-100 p-1 rounded-xl text-xs">
            {([
              { id: 'sj_creative', label: 'SJ Creative' },
              { id: 'el_artesano', label: 'El Artesano' },
              { id: 'all', label: 'Todos' },
            ] as const).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveNegocio(t.id)}
                className={`px-3.5 py-2 rounded-lg font-semibold transition-colors ${
                  effectiveNegocio === t.id
                    ? 'bg-white text-slate-900 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        ) : (
          <div className="text-xs font-bold text-slate-500">
            Bodega activa: {isAuxiliar ? 'Taller El Artesano' : 'SJ Creative'}
          </div>
        )}

        {canAddOffcut && (
          <button
            type="button"
            onClick={() => {
              if (filteredMaterials.length > 0 && !filteredMaterials.some((m) => m.id === oMatId)) {
                setOMatId(filteredMaterials[0].id);
              }
              setShowAddOffcut(true);
            }}
            className="min-h-[40px] px-3.5 py-2 bg-[#179BAE] hover:bg-[#138495] text-white font-bold text-xs rounded-xl inline-flex items-center gap-1.5 shadow-2xs"
          >
            <Scissors className="w-3.5 h-3.5" />
            <span>Registrar retal</span>
          </button>
        )}
      </div>

      {/* Banco de Retazos (Open by default for Operador Láser & Auxiliar) */}
      {isLaserOp && (
        <div className="bg-white rounded-3xl border border-slate-200 p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-slate-900">
              Banco de retales SJ ({filteredOffcuts.length})
            </h2>
          </div>
          {filteredOffcuts.length === 0 ? (
            <p className="text-xs text-slate-400 py-3">No hay retales disponibles aún.</p>
          ) : (
            <div className="space-y-2">
              {filteredOffcuts.map((off) => (
                <div
                  key={off.id}
                  className="p-3.5 rounded-2xl border border-slate-200 bg-slate-50/70 flex items-center justify-between gap-3 text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-slate-900 truncate">{off.materialName}</div>
                    <div className="font-mono text-slate-500 tabular-nums">
                      {off.widthMm}×{off.heightMm}mm · {off.locationShelf}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => useOffcut(off.id)}
                    className="min-h-[38px] px-3.5 py-1.5 bg-slate-900 hover:bg-slate-800 text-white font-semibold rounded-xl text-xs shrink-0"
                  >
                    Usar
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Clean Scannable Materials List: Mobile 2-line cards + Desktop table */}
      <div className="bg-white rounded-3xl border border-slate-200 overflow-hidden">
        {/* Mobile Stacked Cards (Stock & Costo never clipped) */}
        <div className="sm:hidden divide-y divide-slate-100">
          {filteredMaterials.map((mat) => {
            const isLow = mat.stockQty <= mat.minStockAlert;
            const canDecrement =
              isAdminTech ||
              (isDueno && mat.negocioId === 'el_artesano') ||
              (isAuxiliar && mat.negocioId === 'el_artesano');
            const canIncrement =
              isAdminTech || (isDueno && mat.negocioId === 'el_artesano');
            return (
              <div
                key={mat.id}
                className={`p-4 space-y-2.5 ${isLow ? 'bg-amber-50/50' : ''}`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-semibold text-sm text-slate-900 truncate">{mat.name}</div>
                    <div className="text-[11px] text-slate-400">
                      {mat.category} · {mat.thicknessMm}mm
                    </div>
                  </div>
                  <span
                    className={`shrink-0 text-[11px] font-bold px-2 py-0.5 rounded-lg ${
                      isLow
                        ? 'bg-amber-100 text-amber-800'
                        : 'bg-emerald-50 text-emerald-700'
                    }`}
                  >
                    {isLow ? 'Reponer' : 'OK'}
                  </span>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 font-mono text-xs tabular-nums">
                    {canDecrement && (
                      <button
                        type="button"
                        onClick={() => updateMaterialStock(mat.id, -1)}
                        className="w-9 h-9 rounded-xl bg-slate-100 hover:bg-slate-200 font-bold text-slate-700"
                        title={isAuxiliar ? 'Registrar consumo (-1)' : 'Disminuir stock'}
                      >
                        -
                      </button>
                    )}
                    <span className="font-bold text-slate-900">
                      {mat.stockQty} {mat.unitLabel}
                    </span>
                    {canIncrement && (
                      <button
                        type="button"
                        onClick={() => updateMaterialStock(mat.id, 1)}
                        className="w-9 h-9 rounded-xl bg-slate-100 hover:bg-slate-200 font-bold text-slate-700"
                      >
                        +
                      </button>
                    )}
                  </div>

                  {showUnitCosts && (
                    <div className="font-mono text-xs font-bold text-slate-700 tabular-nums">
                      {settings.currencySymbol} {mat.unitCost.toLocaleString('es-CO')}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Desktop Table */}
        <div className="hidden sm:block overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 text-xs text-slate-500">
              <tr>
                <th className="py-3.5 px-5 font-semibold">Material</th>
                <th className="py-3.5 px-4 font-semibold">Estado</th>
                <th className="py-3.5 px-4 font-semibold text-center">Stock</th>
                {showUnitCosts && <th className="py-3.5 px-5 font-semibold text-right">Costo</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredMaterials.map((mat) => {
                const isLow = mat.stockQty <= mat.minStockAlert;
                const canDecrement =
                  isAdminTech ||
                  (isDueno && mat.negocioId === 'el_artesano') ||
                  (isAuxiliar && mat.negocioId === 'el_artesano');
                const canIncrement =
                  isAdminTech || (isDueno && mat.negocioId === 'el_artesano');
                return (
                  <tr key={mat.id} className={isLow ? 'bg-amber-50/50' : 'hover:bg-slate-50/60'}>
                    <td className="py-3.5 px-5">
                      <div className="font-semibold text-slate-900">{mat.name}</div>
                      <div className="text-xs text-slate-400">
                        {mat.category} · {mat.thicknessMm}mm
                      </div>
                    </td>
                    <td className="py-3.5 px-4">
                      <span
                        className={`inline-flex items-center gap-1.5 text-xs font-semibold ${
                          isLow ? 'text-amber-700' : 'text-emerald-700'
                        }`}
                      >
                        <span
                          className={`w-2 h-2 rounded-full ${
                            isLow ? 'bg-amber-500' : 'bg-emerald-500'
                          }`}
                        />
                        <span>{isLow ? 'Reponer' : 'Disponible'}</span>
                      </span>
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="flex items-center justify-center gap-2 font-mono text-xs tabular-nums">
                        {canDecrement && (
                          <button
                            type="button"
                            onClick={() => updateMaterialStock(mat.id, -1)}
                            className="w-7 h-7 rounded-lg bg-slate-100 hover:bg-slate-200 font-bold text-slate-700"
                            title={isAuxiliar ? 'Registrar consumo (-1)' : 'Disminuir stock'}
                          >
                            -
                          </button>
                        )}
                        <span className="min-w-[68px] text-center font-bold text-slate-900">
                          {mat.stockQty} {mat.unitLabel}
                        </span>
                        {canIncrement && (
                          <button
                            type="button"
                            onClick={() => updateMaterialStock(mat.id, 1)}
                            className="w-7 h-7 rounded-lg bg-slate-100 hover:bg-slate-200 font-bold text-slate-700"
                          >
                            +
                          </button>
                        )}
                      </div>
                    </td>
                    {showUnitCosts && (
                      <td className="py-3.5 px-5 text-right font-mono text-xs font-semibold text-slate-700 tabular-nums">
                        {settings.currencySymbol} {mat.unitCost.toLocaleString('es-CO')}
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Progressive Disclosure: Secondary Sections */}
      <div className="space-y-3">
        {!isLaserOp && (
          <details open={isAuxiliar} className="group bg-white rounded-2xl border border-slate-200">
            <summary className="px-5 py-4 text-sm font-bold text-slate-800 cursor-pointer flex items-center justify-between list-none">
              <span>Banco de retazos ({filteredOffcuts.length})</span>
              <ChevronDown className="w-4 h-4 text-slate-400 group-open:rotate-180 transition-transform" />
            </summary>
            <div className="px-5 pb-5 pt-2 border-t border-slate-100 space-y-2.5">
              {filteredOffcuts.length === 0 ? (
                <p className="text-xs text-slate-400 py-3">No hay retazos disponibles.</p>
              ) : (
                filteredOffcuts.map((off) => (
                  <div
                    key={off.id}
                    className="p-3.5 rounded-2xl border border-slate-200 bg-slate-50/70 flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-semibold text-slate-900 truncate">{off.materialName}</div>
                      <div className="font-mono text-slate-500 tabular-nums">
                        {off.widthMm}×{off.heightMm}mm · {off.locationShelf}
                      </div>
                    </div>
                    {canUseOffcut && (
                      <button
                        type="button"
                        onClick={() => useOffcut(off.id)}
                        className="px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-white font-semibold rounded-xl text-xs shrink-0"
                      >
                        Usar
                      </button>
                    )}
                  </div>
                ))
              )}
            </div>
          </details>
        )}

        {canSeePurchasesAndChart && (
          <>
            <details className="group bg-white rounded-2xl border border-slate-200">
              <summary className="px-5 py-4 text-sm font-bold text-slate-800 cursor-pointer flex items-center justify-between list-none">
                <span>Historial de compras ({purchases.length})</span>
                <ChevronDown className="w-4 h-4 text-slate-400 group-open:rotate-180 transition-transform" />
              </summary>
              <div className="px-5 pb-5 pt-2 border-t border-slate-100 space-y-2.5">
                {purchases.map((p) => (
                  <div
                    key={p.id}
                    className="p-3.5 rounded-2xl border border-slate-200 bg-slate-50/60 flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-semibold text-slate-900 truncate">{p.supplier}</div>
                      <div className="text-slate-500 truncate">{p.date}</div>
                    </div>
                    <div className="font-mono font-bold text-slate-900 tabular-nums shrink-0">
                      {settings.currencySymbol} {p.totalAmount.toLocaleString('es-CO')}
                    </div>
                  </div>
                ))}
              </div>
            </details>

            <details className="group bg-white rounded-2xl border border-slate-200">
              <summary className="px-5 py-4 text-sm font-bold text-slate-800 cursor-pointer flex items-center justify-between list-none">
                <span>Gráfico de consumo y stock</span>
                <ChevronDown className="w-4 h-4 text-slate-400 group-open:rotate-180 transition-transform" />
              </summary>
              <div className="px-5 pb-5 pt-3 border-t border-slate-100 h-60">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="name" tick={{ fontSize: 10, fill: '#64748b' }} />
                    <YAxis tick={{ fontSize: 10, fill: '#64748b' }} />
                    <Tooltip />
                    <Bar dataKey="Stock" fill="#179BAE" radius={[6, 6, 0, 0]} />
                    <Bar dataKey="ConsumoM2" fill="#f59e0b" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </details>
          </>
        )}
      </div>

      {/* Unified Supplier Purchase Modal */}
      {showPurchaseModal && (
        <div
          onClick={() => setShowPurchaseModal(false)}
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4 bg-slate-950/50 backdrop-blur-xs"
        >
          <form
            onSubmit={handleConfirmPurchase}
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-t-3xl sm:rounded-3xl max-w-2xl w-full max-h-[85dvh] flex flex-col overflow-hidden shadow-2xl border border-slate-200"
          >
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between shrink-0">
              <h3 className="text-base font-bold text-slate-900">Registrar compra</h3>
              <button
                type="button"
                onClick={() => setShowPurchaseModal(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-6 py-4 pb-24 sm:pb-6 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <input
                  type="text"
                  required
                  value={pSupplier}
                  onChange={(e) => setPSupplier(e.target.value)}
                  placeholder="Proveedor *"
                  className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5"
                />
                <input
                  type="text"
                  value={pInvoice}
                  onChange={(e) => setPInvoice(e.target.value)}
                  placeholder="Factura (opcional)"
                  className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 font-mono"
                />
              </div>

              <div className="space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-slate-600">Materiales</span>
                  <button
                    type="button"
                    onClick={() => {
                      const m = materials[0];
                      if (!m) return;
                      setPLines((prev) => [
                        ...prev,
                        {
                          materialId: m.id,
                          materialName: m.name,
                          destinoNegocio: m.negocioId,
                          quantity: 1,
                          unitCost: m.unitCost,
                          subtotal: m.unitCost,
                        },
                      ]);
                    }}
                    className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 font-semibold rounded-lg"
                  >
                    + Ítem
                  </button>
                </div>

                {pLines.map((line, idx) => (
                  <div
                    key={idx}
                    className="grid grid-cols-1 sm:grid-cols-12 gap-2 p-2.5 bg-slate-50 rounded-xl border border-slate-200 items-center"
                  >
                    <select
                      value={line.materialId}
                      onChange={(e) => {
                        const m = materials.find((x) => x.id === e.target.value);
                        if (!m) return;
                        const next = [...pLines];
                        next[idx] = {
                          ...line,
                          materialId: m.id,
                          materialName: m.name,
                          destinoNegocio: m.negocioId,
                          unitCost: m.unitCost,
                          subtotal: m.unitCost * line.quantity,
                        };
                        setPLines(next);
                      }}
                      className="sm:col-span-5 bg-white border border-slate-200 rounded-lg px-2 py-1.5"
                    >
                      {materials.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.name}
                        </option>
                      ))}
                    </select>
                    <select
                      value={line.destinoNegocio}
                      onChange={(e) => {
                        const next = [...pLines];
                        next[idx] = { ...line, destinoNegocio: e.target.value as NegocioId };
                        setPLines(next);
                      }}
                      className="sm:col-span-2 bg-white border border-slate-200 rounded-lg px-2 py-1.5"
                    >
                      <option value="sj_creative">SJ</option>
                      <option value="el_artesano">Artesano</option>
                    </select>
                    <input
                      type="number"
                      min="1"
                      value={line.quantity}
                      onChange={(e) => {
                        const qty = parseInt(e.target.value, 10) || 1;
                        const next = [...pLines];
                        next[idx] = { ...line, quantity: qty, subtotal: qty * line.unitCost };
                        setPLines(next);
                      }}
                      className="sm:col-span-2 bg-white border border-slate-200 rounded-lg px-2 py-1.5 font-mono"
                    />
                    <input
                      type="number"
                      min="0"
                      value={line.unitCost}
                      onChange={(e) => {
                        const uc = parseFloat(e.target.value) || 0;
                        const next = [...pLines];
                        next[idx] = { ...line, unitCost: uc, subtotal: uc * line.quantity };
                        setPLines(next);
                      }}
                      className="sm:col-span-2 bg-white border border-slate-200 rounded-lg px-2 py-1.5 font-mono"
                    />
                    <button
                      type="button"
                      onClick={() => setPLines((prev) => prev.filter((_, i) => i !== idx))}
                      className="sm:col-span-1 text-slate-400 hover:text-red-600 flex justify-center"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>

            <div className="shrink-0 border-t border-slate-100 bg-white px-6 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] flex justify-between items-center gap-2">
              <div className="text-sm font-mono font-bold text-slate-900 tabular-nums">
                Total: {settings.currencySymbol}{' '}
                {pLines.reduce((s, l) => s + l.subtotal, 0).toLocaleString('es-CO')}
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setShowPurchaseModal(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-500"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 bg-[#179BAE] hover:bg-[#138495] text-white font-bold rounded-xl text-xs inline-flex items-center gap-1.5"
                >
                  <Check className="w-4 h-4" />
                  <span>Guardar</span>
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* Add Material Modal */}
      {showAddMat && (
        <div
          onClick={() => setShowAddMat(false)}
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4 bg-slate-950/50 backdrop-blur-xs"
        >
          <form
            onSubmit={handleSaveMaterial}
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-t-3xl sm:rounded-3xl max-w-md w-full max-h-[85dvh] flex flex-col overflow-hidden shadow-2xl border border-slate-200"
          >
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between shrink-0">
              <h3 className="text-base font-bold text-slate-900">Nuevo material</h3>
              <button
                type="button"
                onClick={() => setShowAddMat(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto px-6 py-4 pb-24 sm:pb-6 space-y-3 text-xs">
              <select
                value={mNegocio}
                onChange={(e) => setMNegocio(e.target.value as NegocioId)}
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 font-semibold"
              >
                <option value="sj_creative">SJ Creative</option>
                <option value="el_artesano">El Artesano</option>
              </select>
              <input
                type="text"
                required
                value={mName}
                onChange={(e) => setMName(e.target.value)}
                placeholder="Nombre del material *"
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5"
              />
              <div className="grid grid-cols-2 gap-3">
                <select
                  value={mCat}
                  onChange={(e) => setMCat(e.target.value as MaterialCategory)}
                  className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5"
                >
                  <option value="MDF">MDF</option>
                  <option value="Acrílico">Acrílico</option>
                  <option value="Tablero_Carpinteria">Tablero</option>
                  <option value="Madera">Madera</option>
                  <option value="Herrajes/Insumos">Herrajes</option>
                  <option value="Acabados/Laca">Acabados</option>
                </select>
                <select
                  value={mUnit}
                  onChange={(e) => setMUnit(e.target.value as any)}
                  className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5"
                >
                  <option value="pliego">Pliego</option>
                  <option value="metro">Metro</option>
                  <option value="unidad">Unidad</option>
                  <option value="galon">Galón</option>
                </select>
              </div>
              <div className="grid grid-cols-3 gap-2 font-mono">
                <div>
                  <label className="block font-sans text-slate-500 mb-1">Costo</label>
                  <input
                    type="number"
                    value={mCost}
                    onChange={(e) => setMCost(parseFloat(e.target.value) || 0)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-2"
                  />
                </div>
                <div>
                  <label className="block font-sans text-slate-500 mb-1">Stock</label>
                  <input
                    type="number"
                    value={mStock}
                    onChange={(e) => setMStock(parseFloat(e.target.value) || 0)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-2"
                  />
                </div>
                <div>
                  <label className="block font-sans text-slate-500 mb-1">Mínimo</label>
                  <input
                    type="number"
                    value={mMin}
                    onChange={(e) => setMMin(parseFloat(e.target.value) || 0)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-2"
                  />
                </div>
              </div>
            </div>
            <div className="shrink-0 border-t border-slate-100 bg-white px-6 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowAddMat(false)}
                className="px-4 py-2 text-xs font-semibold text-slate-500"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="px-5 py-2.5 bg-[#179BAE] text-white font-bold rounded-xl text-xs"
              >
                Guardar
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Add Offcut Modal */}
      {showAddOffcut && (
        <div
          onClick={() => setShowAddOffcut(false)}
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4 bg-slate-950/50 backdrop-blur-xs"
        >
          <form
            onSubmit={handleSaveOffcut}
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-t-3xl sm:rounded-3xl max-w-sm w-full max-h-[85dvh] flex flex-col overflow-hidden shadow-2xl border border-slate-200"
          >
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between shrink-0">
              <h3 className="text-base font-bold text-slate-900">Registrar retazo</h3>
              <button
                type="button"
                onClick={() => setShowAddOffcut(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto px-6 py-4 pb-24 sm:pb-6 space-y-3 text-xs">
              <select
                value={oMatId}
                onChange={(e) => setOMatId(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5"
              >
                {filteredMaterials.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
              <div className="grid grid-cols-2 gap-2 font-mono">
                <div>
                  <label className="block font-sans text-slate-500 mb-1">Ancho (mm)</label>
                  <input
                    type="number"
                    value={oWidth}
                    onChange={(e) => setOWidth(parseInt(e.target.value, 10) || 0)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block font-sans text-slate-500 mb-1">Alto (mm)</label>
                  <input
                    type="number"
                    value={oHeight}
                    onChange={(e) => setOHeight(parseInt(e.target.value, 10) || 0)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2"
                  />
                </div>
              </div>
              <input
                type="text"
                value={oShelf}
                onChange={(e) => setOShelf(e.target.value)}
                placeholder="Estante / ubicación"
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5"
              />
            </div>
            <div className="shrink-0 border-t border-slate-100 bg-white px-6 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowAddOffcut(false)}
                className="px-4 py-2 text-xs font-semibold text-slate-500"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="px-5 py-2.5 bg-[#179BAE] text-white font-bold rounded-xl text-xs"
              >
                Guardar
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
