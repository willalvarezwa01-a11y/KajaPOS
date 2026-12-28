import React, { useState } from 'react';
import { Download, Smartphone, WifiOff, X } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  compact?: boolean;
  label?: string;
  appTitle?: string;
  darkSurface?: boolean;
  showHelperFallback?: boolean;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  compact = false,
  label = 'Instalar App',
  appTitle = 'KajaPOS',
  darkSurface = false,
  showHelperFallback = false,
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  const btnStyleClass = darkSurface
    ? 'border border-white/25 bg-white/10 text-white hover:bg-white/20'
    : 'border border-[#D0D5DD] bg-white text-[#111827] hover:bg-[#F9FAFB]';

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className={`inline-flex items-center gap-1.5 rounded-lg transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[var(--brand-primary)] ${btnStyleClass} ${
          compact ? 'px-2.5 py-1.5 text-xs font-semibold' : 'px-4 py-2 text-sm font-medium'
        }`}
      >
        <Download className={`h-3.5 w-3.5 ${darkSurface ? 'text-white' : 'text-[var(--brand-primary)]'}`} />
        <span>{label}</span>
      </button>
    );
  }

  if (isIOS || showHelperFallback) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowGuide(true)}
          className={`inline-flex items-center gap-1.5 rounded-lg transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[var(--brand-primary)] ${btnStyleClass} ${
            compact ? 'px-2.5 py-1.5 text-xs font-semibold' : 'px-4 py-2 text-sm font-medium'
          }`}
        >
          <Smartphone className={`h-3.5 w-3.5 ${darkSurface ? 'text-white' : 'text-[var(--brand-primary)]'}`} />
          <span>{isIOS ? 'Instalar en iPhone' : label}</span>
        </button>

        {showGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 text-left">
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="app-install-title"
              className="w-full max-w-sm rounded-xl border border-[#E4E7EC] bg-white p-6 text-[#111827] shadow-xl"
            >
              <div className="flex items-start justify-between gap-4">
                <h3 id="app-install-title" className="text-lg font-bold font-display text-[#111827]">
                  {isIOS ? `Instalar ${appTitle} en iPhone` : `Instalar ${appTitle}`}
                </h3>
                <button
                  type="button"
                  onClick={() => setShowGuide(false)}
                  aria-label="Cerrar guía de instalación"
                  className="rounded-lg p-1.5 text-[#667085] hover:bg-[#F2F4F7] hover:text-[#111827]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              {isIOS ? (
                <ol className="mt-4 space-y-2.5 text-sm text-[#475467] leading-relaxed">
                  <li>
                    1. Toca el botón <strong className="text-[#111827]">Compartir</strong> en la
                    barra de Safari.
                  </li>
                  <li>
                    2. Desliza y elige{' '}
                    <strong className="text-[#111827]">Agregar a pantalla de inicio</strong>.
                  </li>
                  <li>
                    3. Confirma en <strong className="text-[#111827]">Agregar</strong> para abrir{' '}
                    {appTitle} en pantalla completa.
                  </li>
                </ol>
              ) : (
                <ol className="mt-4 space-y-2.5 text-sm text-[#475467] leading-relaxed">
                  <li>
                    1. En <strong className="text-[#111827]">Chrome (Android o PC)</strong> abre el
                    menú <strong className="text-[#111827]">⋮</strong> o el icono de instalar en la
                    barra de direcciones.
                  </li>
                  <li>
                    2. Selecciona <strong className="text-[#111827]">Instalar aplicación</strong>.
                  </li>
                  <li>
                    3. Se creará <strong className="text-[#111827]">{appTitle}</strong> como app
                    independiente con acceso directo y notificaciones propias.
                  </li>
                </ol>
              )}
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="mt-5 w-full rounded-lg bg-[#0F766E] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#0D645E] transition-colors"
              >
                Entendido
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed bottom-20 md:bottom-4 left-4 z-50 inline-flex items-center gap-2 rounded-lg border border-[#F59E0B] bg-[#FFFBEB] px-3.5 py-2 text-xs font-medium text-[#92400E]"
    >
      <WifiOff className="h-3.5 w-3.5" />
      <span>Sin conexión — trabajando con datos en caché local.</span>
    </div>
  );
};
