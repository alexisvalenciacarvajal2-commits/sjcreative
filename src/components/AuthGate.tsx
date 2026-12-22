import React, { useState } from 'react';
import {
  ArrowRight,
  Cloud,
  CloudOff,
  Cpu,
  Crown,
  Hammer,
  KeyRound,
  Lock,
  ShieldCheck,
  Store,
} from 'lucide-react';
import { useWorkshop } from '../context/WorkshopContext';
import { STATION_ROLES_LIST, StationRoleId } from '../lib/rbac/permissions';
import { BrandLogo } from './BrandLogo';

const ROLE_ICONS: Record<StationRoleId, React.ComponentType<{ className?: string }>> = {
  dueno: Crown,
  mostrador: Store,
  operador_laser: Cpu,
  auxiliar_carpinteria: Hammer,
  admin_tecnico: ShieldCheck,
};

const COMPACT_ROLE_TAGLINE: Record<StationRoleId, string> = {
  dueno: 'Taller & Supervisión',
  mostrador: 'Ventas, .SVG y Caja',
  operador_laser: 'Cola Láser & Retales',
  auxiliar_carpinteria: 'Despiece & Obras',
  admin_tecnico: 'Sistemas y PINs',
};

export const AuthGate: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { quickSession, loginWithStation, firebaseUser, signIn, authError } = useWorkshop();
  const [selectedRole, setSelectedRole] = useState<StationRoleId>('dueno');
  const [pinInput, setPinInput] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isConnectingCloud, setIsConnectingCloud] = useState(false);

  if (quickSession) {
    return <>{children}</>;
  }

  const activeMeta =
    STATION_ROLES_LIST.find((r) => r.id === selectedRole) || STATION_ROLES_LIST[0];

  const handleConnectCloud = async () => {
    if (isConnectingCloud) return;
    setIsConnectingCloud(true);
    try {
      await signIn();
    } finally {
      setIsConnectingCloud(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    setError(null);
    setIsSubmitting(true);
    try {
      const res = await loginWithStation(selectedRole, pinInput);
      if (!res.ok) {
        setError(res.error || 'PIN incorrecto.');
        setPinInput('');
      } else {
        setPinInput('');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-[100dvh] bg-[#F8FAFB] flex flex-col items-center justify-center px-3.5 py-4 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1rem,env(safe-area-inset-bottom))]">
      <div className="w-full max-w-lg bg-white border border-[#DFEAEE] rounded-3xl overflow-hidden shadow-sm">
        <div className="h-1.5 w-full wood-oak-inlay" />

        <div className="p-4 sm:p-6 space-y-4">
          {/* Compact Brand Header */}
          <div className="flex items-center justify-between gap-3 border-b border-[#EBF2F4] pb-3.5">
            <div className="flex items-center gap-3 min-w-0">
              <BrandLogo variant="mark" className="w-10 shrink-0" />
              <div className="min-w-0">
                <h1 className="text-base sm:text-lg font-extrabold text-slate-900 tracking-tight truncate">
                  Selecciona tu Estación
                </h1>
                <p className="text-[11px] font-bold tracking-wide text-[#A67744] uppercase truncate">
                  SJ Creative &amp; Taller El Artesano
                </p>
              </div>
            </div>
            {firebaseUser && (
              <span
                title={firebaseUser.email || 'Sincronización en tiempo real activa'}
                className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-800 shrink-0"
              >
                <Cloud className="w-3.5 h-3.5 text-emerald-600" />
                <span>Nube conectada</span>
              </span>
            )}
          </div>

          {!firebaseUser && (
            <div className="rounded-2xl border border-amber-300 bg-amber-50/90 p-3.5 space-y-2 text-xs text-amber-950">
              <div className="flex items-start gap-2">
                <CloudOff className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <p className="font-extrabold text-amber-900">
                    Sincronización en nube desconectada
                  </p>
                  <p className="mt-0.5 text-[11px] text-amber-800 leading-snug">
                    Conecta esta estación con la cuenta del taller para sincronizar órdenes, caja,
                    tarifas y vitrina en tiempo real.
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={isConnectingCloud}
                onClick={handleConnectCloud}
                className="w-full min-h-[42px] rounded-xl bg-[#0E4D5B] hover:bg-[#0A3D49] disabled:opacity-60 text-white font-bold text-xs px-3.5 py-2 flex items-center justify-center gap-2 transition-colors shadow-xs"
              >
                <Cloud className="w-4 h-4 text-[#7ADCF0] shrink-0" />
                <span>
                  {isConnectingCloud
                    ? 'Conectando con Google / Taller...'
                    : 'Conectar estación a la nube (Google / Taller)'}
                </span>
              </button>
              {authError && (
                <p role="alert" className="text-[11px] font-semibold text-rose-700">
                  {authError}
                </p>
              )}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-3.5">
            {/* Compact 2-column role grid fitting 1 iPhone screen without scroll */}
            <div className="grid grid-cols-2 gap-2">
              {STATION_ROLES_LIST.map((role, index) => {
                const Icon = ROLE_ICONS[role.id];
                const isSelected = selectedRole === role.id;
                const isLastOdd =
                  STATION_ROLES_LIST.length % 2 === 1 && index === STATION_ROLES_LIST.length - 1;
                return (
                  <button
                    key={role.id}
                    type="button"
                    onClick={() => {
                      setSelectedRole(role.id);
                      setError(null);
                      setPinInput('');
                    }}
                    className={`min-h-[56px] flex items-center gap-2.5 rounded-2xl border-2 px-3 py-2.5 text-left transition active:scale-[0.99] ${
                      isLastOdd ? 'col-span-2' : ''
                    } ${
                      isSelected
                        ? role.activeBorder
                        : 'border-[#E6EFF2] bg-[#FBFDFE] hover:border-slate-300'
                    }`}
                  >
                    <div
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${role.accentBg}`}
                    >
                      <Icon className="h-4 w-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-extrabold text-slate-900 leading-tight truncate">
                        {role.shortLabel}
                      </div>
                      <div className="mt-0.5 text-[10px] font-medium text-slate-500 leading-tight truncate">
                        {COMPACT_ROLE_TAGLINE[role.id]}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Clean PIN Entry + Submit */}
            <div className="rounded-2xl border border-[#E2ECEF] bg-[#F8FAFB] p-3.5 space-y-2.5">
              <label
                htmlFor="station-pin-input"
                className="flex items-center justify-between gap-1.5 text-xs font-bold text-slate-700"
              >
                <span className="inline-flex items-center gap-1.5">
                  <KeyRound className="w-3.5 h-3.5 text-[#A67744]" />
                  <span>PIN de acceso · {activeMeta.shortLabel}</span>
                </span>
                <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-slate-400">
                  <Lock className="w-3 h-3" />
                  SHA-256
                </span>
              </label>

              <div className="flex gap-2">
                <input
                  id="station-pin-input"
                  type="tel"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  autoComplete="off"
                  maxLength={4}
                  value={pinInput}
                  disabled={isSubmitting}
                  onChange={(e) => {
                    setPinInput(e.target.value.replace(/\D/g, '').slice(0, 4));
                    if (error) setError(null);
                  }}
                  placeholder="••••"
                  className="pin-masked w-32 sm:w-36 min-h-[48px] px-3 rounded-xl bg-white border border-[#DAE6EA] focus:border-[#229BB1] focus:outline-none text-center font-mono text-xl font-extrabold tracking-[0.4em] text-slate-900 disabled:opacity-60"
                />

                <button
                  type="submit"
                  disabled={isSubmitting || pinInput.length !== 4}
                  className="flex-1 min-h-[48px] px-4 rounded-xl brand-teal-btn active:scale-[0.99] disabled:opacity-50 text-white font-bold text-sm flex items-center justify-center gap-2 transition-all shadow-xs"
                >
                  <span>{isSubmitting ? 'Verificando...' : 'Entrar'}</span>
                  <ArrowRight className="w-4 h-4 text-[#F3D9BA] shrink-0" />
                </button>
              </div>
            </div>

            {error && (
              <div
                role="alert"
                className="px-3.5 py-2.5 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-700"
              >
                {error}
              </div>
            )}
          </form>

          <div className="border-t border-[#EBF2F4] pt-3 text-center">
            <a
              href="#/portal"
              className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#0E5D6D] hover:text-[#179BAE] hover:underline"
            >
              <Store className="w-3.5 h-3.5" />
              <span>¿Eres cliente? Ir a la Tienda y Catálogo Público (/portal)</span>
            </a>
          </div>
        </div>
      </div>
    </div>
  );
};
