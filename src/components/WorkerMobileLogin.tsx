import React, { useState } from 'react';
import {
  Delete,
  LogIn,
  ArrowLeft,
  AlertCircle,
  ChevronDown,
} from 'lucide-react';
import { useWorkshop } from '../context/WorkshopContext';
import { PWAInstallButton } from './PWAInstallButton';
import { BrandLogo } from './BrandLogo';

interface WorkerMobileLoginProps {
  onBackToDesktop?: () => void;
  canReturnToDesktop?: boolean;
}

export const WorkerMobileLogin: React.FC<WorkerMobileLoginProps> = ({
  onBackToDesktop,
  canReturnToDesktop = false,
}) => {
  const { loginMobileWorker, staffMembers, isMasterUser, settings } = useWorkshop();
  const isProductionMode = settings.productionMode !== false;

  const [documentId, setDocumentId] = useState('');
  const [pinCode, setPinCode] = useState('');
  const [activeField, setActiveField] = useState<'doc' | 'pin'>('doc');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const mobileOperators = staffMembers.filter((s) => s.active && s.documentId && s.isMobileOperator);

  const handleDigit = (digit: string) => {
    setError(null);
    if (activeField === 'doc') {
      if (documentId.length < 14) setDocumentId((prev) => prev + digit);
    } else if (pinCode.length < 4) {
      setPinCode((prev) => prev + digit);
    }
  };

  const handleBackspace = () => {
    setError(null);
    if (activeField === 'pin') {
      if (pinCode.length > 0) setPinCode((prev) => prev.slice(0, -1));
      else setActiveField('doc');
    } else {
      setDocumentId((prev) => prev.slice(0, -1));
    }
  };

  const handleClear = () => {
    setError(null);
    if (activeField === 'pin') setPinCode('');
    else setDocumentId('');
  };

  const handleSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!documentId.trim()) {
      setError('Ingresa tu cédula.');
      setActiveField('doc');
      return;
    }
    if (pinCode.length !== 4) {
      setError('Ingresa tu PIN de 4 dígitos.');
      setActiveField('pin');
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const result = await loginMobileWorker(documentId, pinCode);
      if (!result.ok) {
        setError(result.error || 'Credenciales inválidas.');
        setPinCode('');
        setActiveField('pin');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F8FAFB] text-slate-900 flex flex-col">
      <div className="h-1 w-full wood-oak-inlay shrink-0" />
      <header className="h-14 bg-white border-b border-[#E2ECEF] px-4 sm:px-6 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <BrandLogo variant="mark" className="w-8" />
          <span className="text-sm font-bold text-slate-900">Ingreso Operario</span>
        </div>

        <div className="flex items-center gap-2">
          <PWAInstallButton compact showGuideFallback />
          {canReturnToDesktop && onBackToDesktop && (
            <button
              type="button"
              onClick={onBackToDesktop}
              className="min-h-[40px] px-3 rounded-xl border border-[#DAE6EA] bg-white hover:bg-[#F5F9FA] text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Escritorio</span>
            </button>
          )}
        </div>
      </header>

      <main className="flex-1 w-full max-w-md mx-auto px-4 py-8 flex flex-col justify-center space-y-5">
        <form
          onSubmit={handleSubmit}
          className="bg-white rounded-3xl border border-[#DFEAEE] overflow-hidden shadow-2xs"
        >
          <div className="h-1 w-full wood-oak-inlay" />
          <div className="p-6 sm:p-7 space-y-5">
          <div className="text-center space-y-1.5">
            <BrandLogo variant="full" className="w-28 mx-auto" />
            <h1 className="text-xl font-bold text-slate-900 tracking-tight">Iniciar turno</h1>
            <p className="text-xs text-slate-500">Cédula y PIN de 4 dígitos</p>
          </div>

          <div className="space-y-4">
            <div>
              <label htmlFor="worker-doc-id" className="block text-xs font-semibold text-slate-600 mb-1.5">
                Cédula
              </label>
              <input
                id="worker-doc-id"
                type="text"
                inputMode="numeric"
                autoComplete="username"
                value={documentId}
                onFocus={() => setActiveField('doc')}
                onChange={(e) => {
                  setError(null);
                  setDocumentId(e.target.value.replace(/\D/g, '').slice(0, 14));
                }}
                placeholder="1001234567"
                className={`w-full min-h-[52px] rounded-2xl px-4 text-lg font-mono font-bold tabular-nums border-2 outline-none transition-colors ${
                  activeField === 'doc'
                    ? 'border-slate-900 bg-slate-50 text-slate-950'
                    : 'border-slate-200 bg-white text-slate-800'
                }`}
              />
            </div>

            <div>
              <label htmlFor="worker-pin-input" className="block text-xs font-semibold text-slate-600 mb-1.5">
                PIN
              </label>
              <div
                onClick={() => setActiveField('pin')}
                className={`relative grid grid-cols-4 gap-3 p-2 rounded-2xl border-2 cursor-pointer transition-colors ${
                  activeField === 'pin'
                    ? 'border-slate-900 bg-slate-50'
                    : 'border-slate-200 bg-white'
                }`}
              >
                <input
                  id="worker-pin-input"
                  type="tel"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  maxLength={4}
                  autoComplete="off"
                  value={pinCode}
                  onFocus={() => setActiveField('pin')}
                  onChange={(e) => {
                    setError(null);
                    setPinCode(e.target.value.replace(/\D/g, '').slice(0, 4));
                  }}
                  className="pin-masked sr-only"
                  aria-label="PIN de 4 dígitos"
                />
                {[0, 1, 2, 3].map((slot) => {
                  const filled = slot < pinCode.length;
                  return (
                    <div
                      key={slot}
                      className={`h-12 rounded-xl flex items-center justify-center font-mono text-xl font-black transition-colors ${
                        filled
                          ? 'bg-slate-900 text-white'
                          : 'bg-white border border-slate-200 text-slate-300'
                      }`}
                    >
                      {filled ? '•' : ''}
                    </div>
                  );
                })}
              </div>
            </div>

            {error && (
              <div
                role="alert"
                className="flex items-center gap-2 rounded-2xl bg-red-50 border border-red-200 px-4 py-3 text-xs font-semibold text-red-700"
              >
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <div className="grid grid-cols-3 gap-2.5">
              {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => handleDigit(d)}
                  className="min-h-[54px] rounded-2xl bg-slate-100 hover:bg-slate-200 active:scale-[0.97] text-slate-900 font-mono text-xl font-bold tabular-nums transition-all"
                >
                  {d}
                </button>
              ))}
              <button
                type="button"
                onClick={handleClear}
                className="min-h-[54px] rounded-2xl bg-white hover:bg-slate-50 border border-slate-200 text-slate-600 text-xs font-semibold"
              >
                Limpiar
              </button>
              <button
                type="button"
                onClick={() => handleDigit('0')}
                className="min-h-[54px] rounded-2xl bg-slate-100 hover:bg-slate-200 active:scale-[0.97] text-slate-900 font-mono text-xl font-bold tabular-nums transition-all"
              >
                0
              </button>
              <button
                type="button"
                onClick={handleBackspace}
                aria-label="Borrar"
                className="min-h-[54px] rounded-2xl bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 flex items-center justify-center"
              >
                <Delete className="w-5 h-5" />
              </button>
            </div>
          </div>

          {activeField === 'doc' && documentId.length >= 6 && pinCode.length < 4 ? (
            <button
              type="button"
              onClick={() => setActiveField('pin')}
              className="w-full min-h-[54px] rounded-2xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-sm"
            >
              Continuar al PIN
            </button>
          ) : (
            <button
              type="submit"
              disabled={submitting}
              className="w-full min-h-[54px] rounded-2xl brand-teal-btn disabled:opacity-60 text-white font-bold text-sm flex items-center justify-center gap-2"
            >
              <LogIn className="w-5 h-5" />
              <span>{submitting ? 'Ingresando...' : 'Ingresar'}</span>
            </button>
          )}
          </div>
        </form>

        {/* Progressive Disclosure: Master Quick Access — hidden in Production Mode, never exposes PINs */}
        {!isProductionMode && isMasterUser && mobileOperators.length > 0 && (
          <details className="group bg-white rounded-2xl border border-slate-200">
            <summary className="px-4 py-3 text-xs font-semibold text-slate-600 cursor-pointer flex items-center justify-between list-none">
              <span>Accesos rápidos (Modo Desarrollo)</span>
              <ChevronDown className="w-4 h-4 text-slate-400 group-open:rotate-180 transition-transform" />
            </summary>
            <div className="px-4 pb-4 space-y-2 border-t border-slate-100 pt-3">
              {mobileOperators.map((op) => (
                <button
                  key={op.id}
                  type="button"
                  onClick={() => {
                    setDocumentId(op.documentId || '');
                    setPinCode('');
                    setActiveField('pin');
                    setError(null);
                  }}
                  className="w-full text-left px-3 py-2.5 rounded-xl bg-slate-50 hover:bg-slate-100 flex items-center justify-between text-xs"
                >
                  <span className="font-semibold text-slate-900 truncate">{op.name}</span>
                  <span className="font-mono text-slate-500 tabular-nums shrink-0">
                    CC: {op.documentId}
                  </span>
                </button>
              ))}
            </div>
          </details>
        )}
      </main>
    </div>
  );
};
