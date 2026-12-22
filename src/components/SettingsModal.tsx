import React, { useEffect, useState } from 'react';
import {
  X,
  Settings,
  Save,
  Check,
  LogOut,
  KeyRound,
  Database,
  Download,
  RotateCcw,
  ShieldCheck,
} from 'lucide-react';
import { useWorkshop } from '../context/WorkshopContext';
import { STATION_ROLES_LIST, StationRoleId } from '../lib/rbac/permissions';
import {
  BASE_DATOS_MATERIALES,
  MaterialPricingOverrides,
  SjMaterialKey,
  computeSjFixedCostSummary,
  formatCOP,
  formatMinuteRateCOP,
  getEffectiveSjFixedCosts,
  saveMaterialPricingOverrides,
} from '../lib/pricing/sjCalculator';

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

type AdminTab = 'general' | 'pins' | 'architecture';

export const SettingsModal: React.FC<SettingsModalProps> = ({ isOpen, onClose }) => {
  const {
    workstationProfile,
    settings,
    updateSettings,
    firebaseUser,
    signOut,
    stationPinHashes,
    updateStationPin,
    exportDatabaseBackup,
    workOrders,
    quotes,
    clients,
    materials,
    offcuts,
    transactions,
    staffMembers,
    approvalRequests,
    showToast,
  } = useWorkshop();

  const isAdminTech = workstationProfile === 'admin_tecnico';
  const [adminTab, setAdminTab] = useState<AdminTab>('general');
  const [formData, setFormData] = useState(settings);
  const [saveSuccess, setSaveSuccess] = useState(false);

  // 5-role PIN editor state (siempre vacío: nunca se exponen PINs en texto plano)
  const [pinDrafts, setPinDrafts] = useState<Record<StationRoleId, string>>({
    dueno: '',
    mostrador: '',
    operador_laser: '',
    auxiliar_carpinteria: '',
    admin_tecnico: '',
  });
  const [savingPinRole, setSavingPinRole] = useState<StationRoleId | null>(null);

  // Master pricing overrides (Gerencia & Admin Técnico) — fuente de verdad directa desde Firestore settings
  const [pricingOverrides, setPricingOverrides] = useState<MaterialPricingOverrides>(
    () => ((settings.materialPricingOverrides as MaterialPricingOverrides) || {})
  );

  useEffect(() => {
    if (isOpen) {
      setFormData({
        ...settings,
        sjFixedCosts: getEffectiveSjFixedCosts(settings.sjFixedCosts),
      });
      setPinDrafts({
        dueno: '',
        mostrador: '',
        operador_laser: '',
        auxiliar_carpinteria: '',
        admin_tecnico: '',
      });
      setPricingOverrides(
        (settings.materialPricingOverrides as MaterialPricingOverrides) || {}
      );
    }
  }, [settings, isOpen]);

  const sjFixedCfg = getEffectiveSjFixedCosts(formData.sjFixedCosts);
  const sjFixedSummary = computeSjFixedCostSummary(sjFixedCfg);

  if (!isOpen) return null;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    await updateSettings(formData);
    setSaveSuccess(true);
    setTimeout(() => setSaveSuccess(false), 2000);
  };

  const handleSavePin = async (roleId: StationRoleId) => {
    setSavingPinRole(roleId);
    try {
      const res = await updateStationPin(roleId, pinDrafts[roleId] || '');
      if (!res.ok) {
        showToast(res.error || 'PIN inválido (debe tener 4 dígitos).', 'error');
      } else {
        setPinDrafts((prev) => ({ ...prev, [roleId]: '' }));
      }
    } finally {
      setSavingPinRole(null);
    }
  };

  const handleSaveOverrides = async () => {
    saveMaterialPricingOverrides(pricingOverrides);
    await updateSettings({ materialPricingOverrides: pricingOverrides });
    showToast('Fórmulas maestras de materiales guardadas y sincronizadas.', 'success');
  };

  const handleResetOverrides = async () => {
    setPricingOverrides({});
    saveMaterialPricingOverrides({});
    await updateSettings({ materialPricingOverrides: {} });
    showToast('Fórmulas maestras restablecidas a valores calibrados oficiales.', 'info');
  };

  const dbCollections = [
    { name: 'workOrders (Órdenes SJ + Artesano)', count: workOrders.length },
    { name: 'quotes (Cotizaciones)', count: quotes.length },
    { name: 'clients (CRM Unificado)', count: clients.length },
    { name: 'materials (Láminas y Tableros)', count: materials.length },
    { name: 'offcuts (Inventario de Retales)', count: offcuts.length },
    { name: 'transactions (Contabilidad Dual + Recibos)', count: transactions.length },
    { name: 'staffMembers (Equipo & Fichajes)', count: staffMembers.length },
    { name: 'approvalRequests (Aprobaciones Dueño)', count: approvalRequests.length },
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-2 sm:p-4 bg-black/50 backdrop-blur-xs">
      <div className="bg-white border border-slate-200 rounded-3xl max-w-3xl w-full max-h-[85dvh] flex flex-col shadow-2xl overflow-hidden">
        <div className="h-1.5 w-full wood-oak-inlay shrink-0" />

        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 bg-slate-50/70 shrink-0">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="w-5 h-5 text-slate-900" />
            <div>
              <h3 className="text-sm font-extrabold text-slate-900">
                {isAdminTech
                  ? 'Gerencia & Sistemas · Rentabilidad, Costos Base, PINs y DB'
                  : 'Gerencia · Rentabilidad Real, Gastos Fijos y Costos Base'}
              </h3>
              <p className="text-[11px] text-slate-500">
                Sincronizado en tiempo real con Firestore (settings/workshop) y Portal Público (/portal).
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-800 rounded-lg hover:bg-slate-200/50 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Admin Tabs */}
        <div className="px-6 pt-3 pb-2 border-b border-slate-100 flex flex-wrap gap-1.5 bg-white shrink-0">
          {[
            { id: 'general' as AdminTab, label: 'Gastos Fijos & Rentabilidad', icon: Settings, visible: true },
            { id: 'architecture' as AdminTab, label: isAdminTech ? 'Costos Base & Arquitectura DB' : 'Costos Base de Materia Prima', icon: Database, visible: true },
            { id: 'pins' as AdminTab, label: 'PINs de Estaciones (5 Roles)', icon: KeyRound, visible: isAdminTech },
          ]
            .filter((t) => t.visible)
            .map((t) => {
              const Icon = t.icon;
              const active = adminTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setAdminTab(t.id)}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 transition ${
                    active
                      ? 'bg-slate-900 text-white shadow-2xs'
                      : 'bg-slate-100 text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{t.label}</span>
                </button>
              );
            })}
        </div>

        {/* TAB 1: General & Tarifas */}
        {adminTab === 'general' && (
          <form onSubmit={handleSave} className="flex flex-col flex-1 min-h-0 overflow-hidden text-xs">
            <div className="p-5 sm:p-6 pb-24 sm:pb-6 overflow-y-auto space-y-5 flex-1">
            <div>
              <h4 className="text-[11px] font-extrabold text-slate-500 uppercase tracking-wider mb-2.5">
                Identidad Comercial Unificada
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-600 font-semibold mb-1">Nombre Comercial</label>
                  <input
                    type="text"
                    value={formData.workshopName}
                    onChange={(e) => setFormData({ ...formData, workshopName: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-900 font-semibold"
                  />
                </div>

                <div>
                  <label className="block text-slate-600 font-semibold mb-1">Eslogan / Bajada</label>
                  <input
                    type="text"
                    value={formData.tagline}
                    onChange={(e) => setFormData({ ...formData, tagline: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-900"
                  />
                </div>

                <div>
                  <label className="block text-slate-600 font-semibold mb-1">Teléfono / WhatsApp</label>
                  <input
                    type="text"
                    value={formData.phone}
                    onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-900 font-mono"
                  />
                </div>

                <div>
                  <label className="block text-slate-600 font-semibold mb-1">Email de Contacto</label>
                  <input
                    type="email"
                    value={formData.email}
                    onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-900"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-slate-600 font-semibold mb-1">Dirección de Sedes</label>
                  <input
                    type="text"
                    value={formData.address}
                    onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-900"
                  />
                </div>
              </div>
            </div>

            <div className="pt-3 border-t border-slate-100">
              <h4 className="text-[11px] font-extrabold text-slate-500 uppercase tracking-wider mb-2.5">
                Tarifas Base &amp; Márgenes de Cotización
              </h4>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono tabular-nums">
                <div>
                  <label className="block font-sans font-semibold text-slate-600 text-[11px] mb-1">
                    Hora Láser Ruijie ($)
                  </label>
                  <input
                    type="number"
                    value={formData.defaultLaserHourlyRate}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        defaultLaserHourlyRate: parseFloat(e.target.value) || 0,
                      })
                    }
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-2 text-slate-900"
                  />
                </div>

                <div>
                  <label className="block font-sans font-semibold text-slate-600 text-[11px] mb-1">
                    Hora Carpintero ($)
                  </label>
                  <input
                    type="number"
                    value={formData.defaultCarpenterHourlyRate}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        defaultCarpenterHourlyRate: parseFloat(e.target.value) || 0,
                      })
                    }
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-2 text-slate-900"
                  />
                </div>

                <div>
                  <label className="block font-sans font-semibold text-slate-600 text-[11px] mb-1">
                    Margen Ganancia %
                  </label>
                  <input
                    type="number"
                    value={formData.defaultMarginPercent}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        defaultMarginPercent: parseFloat(e.target.value) || 0,
                      })
                    }
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-2 text-slate-900"
                  />
                </div>

                <div>
                  <label className="block font-sans font-semibold text-slate-600 text-[11px] mb-1">
                    Merma Material %
                  </label>
                  <input
                    type="number"
                    value={formData.defaultWastePercent}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        defaultWastePercent: parseFloat(e.target.value) || 0,
                      })
                    }
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-2 text-slate-900"
                  />
                </div>

                <div className="col-span-2">
                  <label className="block font-sans font-semibold text-[#0E5D6D] text-[11px] mb-1">
                    Margen Mín. Transferencia Inter-Empresas SJ↔Artesano (%)
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    step="1"
                    value={formData.interCompanyMinMarginPct ?? 15}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        interCompanyMinMarginPct: Math.max(0, parseFloat(e.target.value) || 0),
                      })
                    }
                    className="w-full bg-[#EAF6F9] border border-[#BDE0E8] rounded-xl px-2.5 py-2 text-[#0E5D6D] font-bold"
                  />
                </div>

                <div className="col-span-2">
                  <label className="block font-sans font-semibold text-[#8E5F2D] text-[11px] mb-1">
                    Factor Desperdicio Tapacantos Carpintería (%)
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="40"
                    step="1"
                    value={formData.tapacantosWasteFactorPct ?? 12}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        tapacantosWasteFactorPct: Math.max(0, parseFloat(e.target.value) || 0),
                      })
                    }
                    className="w-full bg-[#FAF7F2] border border-[#D8BE9B] rounded-xl px-2.5 py-2 text-[#8E5F2D] font-bold"
                  />
                </div>
              </div>

              {/* Motor Contable: Gastos Fijos Mensuales, Costo por Minuto Real y Regla de 2 Carriles */}
              <div className="mt-4 pt-3 border-t border-slate-100 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h4 className="text-[11px] font-extrabold text-[#0E5D6D] uppercase tracking-wider">
                      Gastos Fijos Mensuales &amp; Costo por Minuto Real de Taller
                    </h4>
                    <p className="text-[11px] text-slate-500">
                      Fórmula: Gastos Fijos ÷ ({sjFixedSummary.workingDaysPerMonth} días × {sjFixedSummary.productiveLaserHoursPerDay} h/día × 60 min)
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 font-mono text-[11px] font-extrabold tabular-nums">
                    <span className="text-slate-700 bg-slate-100 px-2.5 py-1 rounded-lg">
                      Fijos: {formatCOP(sjFixedSummary.totalFixedMonthly)}/mes
                    </span>
                    <span className="text-[#0E5D6D] bg-[#EAF6F9] border border-[#BDE0E8] px-2.5 py-1 rounded-lg">
                      Costo real: {formatMinuteRateCOP(sjFixedSummary.fixedCostPerMinute)} / min
                    </span>
                  </div>
                </div>

                {/* Selector Nómina Actual vs Meta Legal con Prestaciones */}
                <div className="rounded-2xl border border-slate-200 bg-slate-50/80 p-3 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] font-bold text-slate-700">
                      Escenario de Nómina Mensual Activa
                    </span>
                    <div className="inline-flex items-center p-0.5 rounded-xl bg-white border border-slate-200">
                      <button
                        type="button"
                        onClick={() =>
                          setFormData({
                            ...formData,
                            sjFixedCosts: {
                              ...sjFixedCfg,
                              payrollMode: 'actual',
                              payrollMonthly: sjFixedCfg.payrollCurrentMonthly ?? sjFixedCfg.payrollMonthly,
                            },
                          })
                        }
                        className={`px-3 py-1 rounded-lg text-[11px] font-bold transition ${
                          sjFixedCfg.payrollMode !== 'legal'
                            ? 'bg-slate-900 text-white'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        Nómina Actual
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setFormData({
                            ...formData,
                            sjFixedCosts: {
                              ...sjFixedCfg,
                              payrollMode: 'legal',
                              payrollMonthly: sjFixedCfg.payrollLegalMonthly ?? 5531000,
                            },
                          })
                        }
                        className={`px-3 py-1 rounded-lg text-[11px] font-bold transition ${
                          sjFixedCfg.payrollMode === 'legal'
                            ? 'bg-[#0E5D6D] text-white'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        Meta Legal 2026 ($6.636k)
                      </button>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 font-mono tabular-nums">
                    <div>
                      <label className="block font-sans font-semibold text-slate-600 text-[11px] mb-1">
                        Nómina Actual Mensual ($)
                      </label>
                      <input
                        type="number"
                        min={0}
                        step={50000}
                        value={sjFixedCfg.payrollCurrentMonthly ?? sjFixedCfg.payrollMonthly}
                        onChange={(e) => {
                          const val = Math.max(0, Number(e.target.value) || 0);
                          setFormData({
                            ...formData,
                            sjFixedCosts: {
                              ...sjFixedCfg,
                              payrollCurrentMonthly: val,
                              payrollMonthly: sjFixedCfg.payrollMode === 'legal' ? sjFixedCfg.payrollMonthly : val,
                            },
                          });
                        }}
                        className="w-full bg-white border border-slate-200 rounded-xl px-2.5 py-2 text-slate-900"
                      />
                    </div>
                    <div>
                      <label className="block font-sans font-semibold text-slate-600 text-[11px] mb-1">
                        Meta Legal 2026 con Prestaciones ($)
                      </label>
                      <input
                        type="number"
                        min={0}
                        step={50000}
                        value={sjFixedCfg.payrollLegalMonthly ?? 5531000}
                        onChange={(e) => {
                          const val = Math.max(0, Number(e.target.value) || 0);
                          setFormData({
                            ...formData,
                            sjFixedCosts: {
                              ...sjFixedCfg,
                              payrollLegalMonthly: val,
                              payrollMonthly: sjFixedCfg.payrollMode === 'legal' ? val : sjFixedCfg.payrollMonthly,
                            },
                          });
                        }}
                        className="w-full bg-white border border-slate-200 rounded-xl px-2.5 py-2 text-slate-900"
                      />
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-200/80 text-[11px]">
                    <span className="text-slate-600">
                      Reserva opcional mant. láser CO₂ (tubo/lente/chiller):
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setFormData({
                          ...formData,
                          sjFixedCosts: {
                            ...sjFixedCfg,
                            maintenanceTubeMonthly:
                              (sjFixedCfg.maintenanceTubeMonthly || 0) > 0 ? 0 : 300000,
                          },
                        })
                      }
                      className={`px-2.5 py-1 rounded-lg font-bold border transition ${
                        (sjFixedCfg.maintenanceTubeMonthly || 0) > 0
                          ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                          : 'bg-white border-slate-300 text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      {(sjFixedCfg.maintenanceTubeMonthly || 0) > 0
                        ? `Activa ($${(sjFixedCfg.maintenanceTubeMonthly || 0).toLocaleString('es-CO')}/mes)`
                        : 'Opcional ($0) · Activar $300.000/mes'}
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 font-mono tabular-nums">
                  {[
                    { key: 'rentMonthly' as const, label: 'Arriendo ($)' },
                    { key: 'utilitiesMonthly' as const, label: 'Servicios ($)' },
                    { key: 'taxesMonthly' as const, label: 'Impuestos I&C ($)' },
                    { key: 'maintenanceTubeMonthly' as const, label: 'Mant. Láser CO₂ ($)' },
                    { key: 'workingDaysPerMonth' as const, label: 'Días labor./mes' },
                    { key: 'productiveLaserHoursPerDay' as const, label: 'Horas láser/día' },
                    { key: 'customSetupDesignFee' as const, label: 'Alistam. Carril 2 ($)' },
                    { key: 'minRetailFee' as const, label: 'Umbral Personaliz. ($)' },
                    { key: 'laserMinuteRateCop' as const, label: 'Tarifa Min. Láser ($, 0=Base)' },
                    { key: 'targetMarginPercent' as const, label: 'Margen Detal (%)' },
                    { key: 'b2bMarginPercent' as const, label: 'Margen Mayor. (%)' },
                    { key: 'designQuickFee' as const, label: 'Ajuste Diseño ($)' },
                    { key: 'designComplexFee' as const, label: 'Vector Complejo ($)' },
                  ].map((field) => (
                    <div key={field.key}>
                      <label className="block font-sans font-semibold text-slate-600 text-[11px] mb-1">
                        {field.label}
                      </label>
                      <input
                        type="number"
                        min={0}
                        step={field.key === 'productiveLaserHoursPerDay' ? 0.5 : 1}
                        value={sjFixedCfg[field.key] ?? 0}
                        onChange={(e) => {
                          const val = Math.max(0, Number(e.target.value) || 0);
                          const nextFixed = {
                            ...sjFixedCfg,
                            [field.key]: val,
                          };
                          if (field.key === 'workingDaysPerMonth' || field.key === 'productiveLaserHoursPerDay') {
                            const d = field.key === 'workingDaysPerMonth' ? Math.max(1, val) : (sjFixedCfg.workingDaysPerMonth || 26);
                            const h = field.key === 'productiveLaserHoursPerDay' ? Math.max(0.5, val) : (sjFixedCfg.productiveLaserHoursPerDay || 4);
                            nextFixed.productiveHoursMonthly = Number((d * h).toFixed(2));
                          }
                          setFormData({
                            ...formData,
                            sjFixedCosts: nextFixed,
                          });
                        }}
                        className="w-full bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-2 text-slate-900"
                      />
                    </div>
                  ))}
                </div>

                {/* Tiempos de entrega prometidos en /portal */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                  <div>
                    <label className="block font-sans font-semibold text-slate-600 text-[11px] mb-1">
                      Entrega Catálogo Estándar bajo pedido (Portal)
                    </label>
                    <input
                      type="text"
                      value={sjFixedCfg.standardLeadTimeText || ''}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          sjFixedCosts: { ...sjFixedCfg, standardLeadTimeText: e.target.value },
                        })
                      }
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-2 text-slate-900 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block font-sans font-semibold text-slate-600 text-[11px] mb-1">
                      Entrega Pedidos Personalizados (Portal)
                    </label>
                    <input
                      type="text"
                      value={sjFixedCfg.customLeadTimeText || ''}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          sjFixedCosts: { ...sjFixedCfg, customLeadTimeText: e.target.value },
                        })
                      }
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-2 text-slate-900 text-xs"
                    />
                  </div>
                </div>
              </div>

              <label className="mt-3 flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 cursor-pointer">
                <div className="space-y-0.5">
                  <div className="font-sans text-xs font-extrabold text-slate-900">
                    Modo Producción (Blindaje de PINs y Accesos)
                  </div>
                  <div className="font-sans text-[11px] text-slate-500">
                    Activo por defecto: oculta los botones de prueba 1-clic sin PIN en el selector de estaciones y login móvil.
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={formData.productionMode !== false}
                  onChange={(e) =>
                    setFormData({ ...formData, productionMode: e.target.checked })
                  }
                  className="h-4 w-4 accent-[#0E4D5B] shrink-0"
                />
              </label>
            </div>

            <div className="pt-3 border-t border-slate-100">
              <h4 className="text-[11px] font-extrabold text-slate-500 uppercase tracking-wider mb-2">
                Datos Bancarios / Nequi / Bancolombia
              </h4>
              <textarea
                rows={3}
                value={formData.paymentBankInfo}
                onChange={(e) => setFormData({ ...formData, paymentBankInfo: e.target.value })}
                className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5 text-slate-900 font-mono text-xs"
              />
            </div>

            {firebaseUser && (
              <div className="pt-3 border-t border-slate-100 flex items-center justify-between bg-slate-50 p-3 rounded-2xl">
                <div className="text-[11px] text-slate-600">
                  Sesión Cloud conectada como{' '}
                  <strong className="text-slate-900">{firebaseUser.email}</strong>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    await signOut();
                    onClose();
                  }}
                  className="px-3 py-1.5 text-xs font-bold text-red-600 hover:bg-red-50 rounded-xl flex items-center gap-1.5 transition-colors"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Cerrar Sesión Google</span>
                </button>
              </div>
            )}

            </div>

            <div className="shrink-0 px-5 sm:px-6 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] border-t border-slate-100 bg-white flex items-center justify-between gap-2">
              {saveSuccess ? (
                <span className="text-emerald-600 flex items-center gap-1 font-bold text-xs">
                  <Check className="w-4 h-4" />
                  <span>Configuración guardada</span>
                </span>
              ) : (
                <span />
              )}

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 text-slate-500 hover:text-slate-800 font-semibold"
                >
                  Cerrar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 bg-[#179BAE] hover:bg-[#138495] text-white font-bold rounded-xl flex items-center gap-1.5 shadow-sm"
                >
                  <Save className="w-4 h-4" />
                  <span>Guardar Configuración</span>
                </button>
              </div>
            </div>
          </form>
        )}

        {/* TAB 2: PINs de los 5 Usuarios */}
        {adminTab === 'pins' && (
          <div className="p-5 sm:p-6 pb-24 sm:pb-6 overflow-y-auto space-y-4 text-xs flex-1">
            <p className="text-slate-600">
              Cambia el PIN numérico de 4 dígitos de cada estación RBAC. Los PINs se protegen con
              hash SHA-256 + sal única y nunca se almacenan ni exportan en texto plano.
            </p>
            <div className="space-y-2.5">
              {STATION_ROLES_LIST.map((role) => {
                const hashMeta = stationPinHashes[role.id];
                const isCustom = Boolean(hashMeta?.updatedAt);
                return (
                  <div
                    key={role.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-extrabold text-slate-900">{role.label}</span>
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                            isCustom
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {isCustom ? 'PIN personalizado (SHA-256)' : 'PIN inicial · Cambiar'}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-500">{role.subtitle}</div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <input
                        type="tel"
                        inputMode="numeric"
                        autoComplete="off"
                        maxLength={4}
                        placeholder="••••"
                        value={pinDrafts[role.id] || ''}
                        onChange={(e) =>
                          setPinDrafts((prev) => ({
                            ...prev,
                            [role.id]: e.target.value.replace(/\D/g, '').slice(0, 4),
                          }))
                        }
                        className="pin-masked w-24 rounded-xl border border-slate-300 bg-white px-3 py-2 text-center font-mono text-sm font-extrabold tracking-widest text-slate-900"
                      />
                      <button
                        type="button"
                        disabled={savingPinRole === role.id || (pinDrafts[role.id] || '').length !== 4}
                        onClick={() => handleSavePin(role.id)}
                        className="rounded-xl bg-slate-900 hover:bg-[#179BAE] disabled:opacity-40 text-white px-3.5 py-2 font-bold transition"
                      >
                        {savingPinRole === role.id ? 'Guardando...' : 'Cambiar PIN'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* TAB 3: Arquitectura DB, Respaldo JSON & Fórmulas Maestras */}
        {adminTab === 'architecture' && (
          <div className="p-5 sm:p-6 pb-24 sm:pb-6 overflow-y-auto space-y-6 text-xs flex-1">
            {/* DB Collections & JSON Backup */}
            <div className="rounded-2xl border border-slate-200 bg-slate-50/80 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h4 className="text-xs font-extrabold text-slate-900">
                    Arquitectura de Base de Datos &amp; Respaldo JSON
                  </h4>
                  <p className="text-[11px] text-slate-500">
                    Persistencia híbrida Firestore + localStorage. Descarga una copia íntegra de
                    todas las colecciones.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={exportDatabaseBackup}
                  className="rounded-xl bg-[#229BB1] hover:bg-[#179BAE] text-white px-4 py-2 font-extrabold inline-flex items-center gap-1.5 shadow-xs"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Exportar Respaldo JSON</span>
                </button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {dbCollections.map((col) => (
                  <div
                    key={col.name}
                    className="rounded-xl bg-white border border-slate-200 px-3 py-2"
                  >
                    <div className="font-mono text-base font-extrabold text-slate-900 tabular-nums">
                      {col.count}
                    </div>
                    <div className="text-[10px] font-semibold text-slate-500 leading-tight">
                      {col.name}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Costos Base Reales de Materia Prima SJ */}
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h4 className="text-xs font-extrabold text-slate-900">
                    Costos Base de Materia Prima (Precios Reales de Mercado · COP)
                  </h4>
                  <p className="text-[11px] text-slate-500">
                    Motor real: (Área × Costo/m² × 1.15 merma × Multiplicador) + (Minutos × {formatMinuteRateCOP(sjFixedSummary.effectiveLaserMinuteRate)}/min) + Alistamiento Carril 2 · Umbral personalizado {formatCOP(sjFixedCfg.minRetailFee)} (sin mínimo en estándar/vitrina).
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleResetOverrides}
                    className="rounded-xl border border-slate-200 px-3 py-1.5 font-bold text-slate-600 hover:bg-slate-100 inline-flex items-center gap-1"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Restablecer</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleSaveOverrides}
                    className="rounded-xl bg-slate-900 hover:bg-[#179BAE] text-white px-3.5 py-1.5 font-bold inline-flex items-center gap-1"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>Guardar Costos Base</span>
                  </button>
                </div>
              </div>

              <div className="border border-slate-200 rounded-2xl overflow-x-auto">
                <table className="w-full text-left text-[11px]">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-500">
                    <tr>
                      <th className="py-2 px-3 font-bold">Material</th>
                      <th className="py-2 px-2 font-bold">Área (m²)</th>
                      <th className="py-2 px-2 font-bold">Valor Lámina (COP)</th>
                      <th className="py-2 px-2 font-bold">× Detal</th>
                      <th className="py-2 px-2 font-bold">× Mayor.</th>
                      <th className="py-2 px-2 font-bold">Con +15% merma / m²</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                    {(Object.keys(BASE_DATOS_MATERIALES) as SjMaterialKey[]).map((key) => {
                      const base = BASE_DATOS_MATERIALES[key];
                      const ov = pricingOverrides[key] || {};
                      const currentSheet = ov.valorLamina ?? base.valorLamina;
                      const currentMult = ov.multiplicador ?? base.multiplicador;
                      const currentMultMayor = ov.multiplicadorMayor ?? base.multiplicadorMayor ?? base.multiplicador;
                      const costM2 = Math.round(currentSheet / Math.max(0.1, base.divisorArea));
                      const costM2Waste = Math.round(costM2 * 1.15);
                      return (
                        <tr key={key}>
                          <td className="py-2 px-3 font-sans font-bold text-slate-800">
                            {base.nombre}
                          </td>
                          <td className="py-2 px-2 text-slate-500">{base.divisorArea}</td>
                          <td className="py-2 px-2">
                            <input
                              type="number"
                              step={1000}
                              value={currentSheet}
                              onChange={(e) =>
                                setPricingOverrides((prev) => ({
                                  ...prev,
                                  [key]: {
                                    ...prev[key],
                                    valorLamina: Number(e.target.value) || base.valorLamina,
                                  },
                                }))
                              }
                              className="w-28 rounded-lg border border-slate-200 px-2 py-1 text-slate-900"
                            />
                          </td>
                          <td className="py-2 px-2">
                            <input
                              type="number"
                              min={1}
                              max={20}
                              step={0.1}
                              value={currentMult}
                              onChange={(e) =>
                                setPricingOverrides((prev) => ({
                                  ...prev,
                                  [key]: {
                                    ...prev[key],
                                    multiplicador: Math.max(1, Number(e.target.value) || base.multiplicador),
                                  },
                                }))
                              }
                              className="w-16 rounded-lg border border-slate-200 px-2 py-1 text-slate-900"
                            />
                          </td>
                          <td className="py-2 px-2">
                            <input
                              type="number"
                              min={1}
                              max={20}
                              step={0.1}
                              value={currentMultMayor}
                              onChange={(e) =>
                                setPricingOverrides((prev) => ({
                                  ...prev,
                                  [key]: {
                                    ...prev[key],
                                    multiplicadorMayor: Math.max(
                                      1,
                                      Number(e.target.value) ||
                                        base.multiplicadorMayor ||
                                        base.multiplicador
                                    ),
                                  },
                                }))
                              }
                              className="w-16 rounded-lg border border-slate-200 px-2 py-1 text-slate-900"
                            />
                          </td>
                          <td className="py-2 px-2 text-[#0E5D6D] font-bold">
                            {formatCOP(costM2Waste)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
