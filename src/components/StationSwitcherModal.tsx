import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Cpu,
  Crown,
  Hammer,
  KeyRound,
  ShieldCheck,
  Store,
  X,
} from 'lucide-react';
import { useWorkshop } from '../context/WorkshopContext';
import { STATION_ROLES_LIST, StationRoleId } from '../lib/rbac/permissions';

interface StationSwitcherModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const ROLE_ICONS: Record<StationRoleId, React.ComponentType<{ className?: string }>> = {
  dueno: Crown,
  mostrador: Store,
  operador_laser: Cpu,
  auxiliar_carpinteria: Hammer,
  admin_tecnico: ShieldCheck,
};

export const StationSwitcherModal: React.FC<StationSwitcherModalProps> = ({ isOpen, onClose }) => {
  const { workstationProfile, switchWorkstationProfile } = useWorkshop();

  const [selected, setSelected] = useState<StationRoleId>(workstationProfile);
  const [pinInput, setPinInput] = useState('');
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setSelected(workstationProfile);
      setPinInput('');
      setError('');
      setIsSubmitting(false);
    }
  }, [isOpen, workstationProfile]);

  if (!isOpen) return null;

  const handleConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    setError('');
    if (selected === workstationProfile) {
      onClose();
      return;
    }
    setIsSubmitting(true);
    try {
      const res = await switchWorkstationProfile(selected, pinInput);
      if (!res.ok) {
        setError(res.error || 'PIN incorrecto para el perfil seleccionado.');
        setPinInput('');
        return;
      }
      setPinInput('');
      onClose();
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 p-2 sm:p-4 backdrop-blur-xs">
      <div className="w-full max-w-2xl max-h-[85dvh] flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        <div className="h-1.5 w-full wood-oak-inlay shrink-0" />

        <div className="flex items-center justify-between border-b border-slate-100 px-5 sm:px-6 py-4 shrink-0">
          <div>
            <h2 className="text-base font-extrabold text-slate-900">Cambiar Usuario / Estación</h2>
            <p className="text-xs text-slate-500">
              Requiere PIN válido del puesto destino (verificación SHA-256 · RBAC 5 Roles).
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            aria-label="Cerrar selector de usuario"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleConfirm} className="flex flex-col flex-1 min-h-0 overflow-hidden">
          <div className="flex-1 overflow-y-auto space-y-4 p-5 sm:p-6">
            <div className="space-y-2">
              {STATION_ROLES_LIST.map((role) => {
                const Icon = ROLE_ICONS[role.id];
                const isSelected = selected === role.id;
                const isCurrent = workstationProfile === role.id;
                return (
                  <button
                    key={role.id}
                    type="button"
                    onClick={() => {
                      setSelected(role.id);
                      setError('');
                      setPinInput('');
                    }}
                    className={`flex w-full items-start gap-3 rounded-xl border-2 p-3 text-left transition ${
                      isSelected
                        ? role.activeBorder
                        : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/70'
                    }`}
                  >
                    <div
                      className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${role.accentBg}`}
                    >
                      <Icon className="h-4 w-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-extrabold text-slate-900">{role.label}</span>
                        {isCurrent && (
                          <span className="rounded-md bg-slate-900 px-1.5 py-0.5 text-[10px] font-bold text-white">
                            Activo
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] font-semibold text-slate-600">{role.subtitle}</p>
                      <p className="mt-0.5 text-[11px] leading-snug text-slate-500">{role.summary}</p>
                    </div>
                    {isSelected && <CheckCircle2 className="mt-1 h-4 w-4 shrink-0 text-[#179BAE]" />}
                  </button>
                );
              })}
            </div>

            {selected !== workstationProfile && (
              <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3.5">
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <label className="flex items-center gap-1.5 text-xs font-bold text-amber-900">
                    <KeyRound className="h-3.5 w-3.5" />
                    PIN de 4 dígitos para {STATION_ROLES_LIST.find((r) => r.id === selected)?.shortLabel}
                  </label>
                  <span className="text-[11px] font-semibold text-amber-700">
                    Validación obligatoria
                  </span>
                </div>
                <input
                  type="tel"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  autoComplete="off"
                  maxLength={4}
                  value={pinInput}
                  disabled={isSubmitting}
                  onChange={(e) => {
                    setPinInput(e.target.value.replace(/\D/g, '').slice(0, 4));
                    setError('');
                  }}
                  placeholder="••••"
                  className="pin-masked w-full rounded-lg border border-amber-300 bg-white px-3 py-2 text-center font-mono text-lg font-bold tracking-[0.4em] text-slate-900 focus:border-[#229BB1] focus:outline-none disabled:opacity-60"
                  autoFocus
                />
              </div>
            )}

            {error && (
              <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-red-700">
                {error}
              </div>
            )}
          </div>

          <div className="shrink-0 flex items-center justify-end gap-2 border-t border-slate-100 bg-slate-50/70 px-5 sm:px-6 py-3.5 pb-[max(0.875rem,env(safe-area-inset-bottom))]">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={isSubmitting || (selected !== workstationProfile && pinInput.length !== 4)}
              className="rounded-xl bg-[#229BB1] px-5 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-[#179BAE] disabled:opacity-50"
            >
              {isSubmitting ? 'Verificando...' : 'Confirmar Cambio'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
