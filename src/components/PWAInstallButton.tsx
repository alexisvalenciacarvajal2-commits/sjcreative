import React, { useState } from 'react';
import { Download, Share, X, Smartphone } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { BrandLogo } from './BrandLogo';

interface PWAInstallButtonProps {
  compact?: boolean;
  showGuideFallback?: boolean;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  compact = false,
  showGuideFallback = false,
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className={`inline-flex items-center justify-center gap-1.5 rounded-xl brand-teal-btn text-white font-bold transition-colors whitespace-nowrap shrink-0 ${
          compact ? 'px-3 py-2 text-xs min-h-[40px]' : 'px-4 py-2.5 text-xs min-h-[44px]'
        }`}
      >
        <Download className="w-4 h-4 shrink-0" />
        <span>Instalar App</span>
      </button>
    );
  }

  if (isIOS || showGuideFallback) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowGuide(true)}
          className={`inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#CBE4EA] bg-[#EAF6F9] hover:bg-[#DCF0F5] text-[#0E5D6D] font-bold transition-colors whitespace-nowrap shrink-0 ${
            compact ? 'px-3 py-2 text-xs min-h-[40px]' : 'px-4 py-2.5 text-xs min-h-[44px]'
          }`}
        >
          <Smartphone className="w-4 h-4 text-[#229BB1] shrink-0" />
          <span>{isIOS ? 'Instalar en iPhone' : 'Añadir a Inicio'}</span>
        </button>

        {showGuide && (
          <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-xs p-2 sm:p-4">
            <div className="w-full max-w-sm max-h-[85dvh] flex flex-col rounded-3xl bg-white overflow-hidden shadow-2xl border border-[#DFEAEE]">
              <div className="h-1.5 w-full wood-oak-inlay shrink-0" />
              <div className="shrink-0 flex items-start justify-between gap-3 px-6 pt-5 pb-3 border-b border-slate-100">
                <div className="flex items-center gap-3">
                  <BrandLogo variant="mark" framed className="w-11" />
                  <div>
                    <h3 className="text-base font-black text-slate-900">
                      Instalar SJ Creative
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Acceso directo desde tu pantalla de inicio.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowGuide(false)}
                  className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100"
                  aria-label="Cerrar instrucciones"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto px-6 py-4">
                {isIOS ? (
                  <ol className="space-y-2.5 text-xs text-slate-700 leading-relaxed">
                    <li className="flex items-start gap-2.5">
                      <span className="font-mono font-bold text-[#229BB1]">1.</span>
                      <span>
                        Toca el botón <strong className="inline-flex items-center gap-1 text-slate-900">Compartir <Share className="w-3.5 h-3.5 inline" /></strong> en la barra inferior de Safari.
                      </span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <span className="font-mono font-bold text-[#229BB1]">2.</span>
                      <span>
                        Desliza hacia abajo y elige <strong className="text-slate-900">Añadir a pantalla de inicio</strong>.
                      </span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <span className="font-mono font-bold text-[#229BB1]">3.</span>
                      <span>
                        Confirma tocando <strong className="text-slate-900">Añadir</strong> arriba a la derecha.
                      </span>
                    </li>
                  </ol>
                ) : (
                  <ol className="space-y-2.5 text-xs text-slate-700 leading-relaxed">
                    <li className="flex items-start gap-2.5">
                      <span className="font-mono font-bold text-[#229BB1]">1.</span>
                      <span>Abre el menú de tu navegador (tres puntos arriba a la derecha en Chrome).</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <span className="font-mono font-bold text-[#229BB1]">2.</span>
                      <span>
                        Selecciona <strong className="text-slate-900">Instalar aplicación</strong> o <strong className="text-slate-900">Añadir a la pantalla principal</strong>.
                      </span>
                    </li>
                  </ol>
                )}
              </div>

              <div className="shrink-0 px-6 py-4 pb-[max(1rem,env(safe-area-inset-bottom))] border-t border-slate-100 bg-slate-50/70">
                <button
                  type="button"
                  onClick={() => setShowGuide(false)}
                  className="w-full min-h-[44px] rounded-xl brand-teal-btn text-white text-xs font-bold transition-colors"
                >
                  Entendido
                </button>
              </div>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};
