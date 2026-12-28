import React from 'react';
import {
  CheckCircle2,
  Download,
  ExternalLink,
  Package,
  RefreshCw,
  Smartphone,
  Sparkles,
  X,
} from 'lucide-react';
import type { AppReleaseManifest } from '../types/pos';
import { formatShortDate, type KajaAppRole } from '../utils/posMath';

interface AppUpdateModalProps {
  open: boolean;
  onClose: () => void;
  role: KajaAppRole;
  appLabel: string;
  accentColor?: string;
  installedVersionCode: number;
  installedVersionName: string;
  remoteRelease: AppReleaseManifest | null;
  hasApkUpdate: boolean;
  hasSwUpdate: boolean;
  checking: boolean;
  applyingWebUpdate: boolean;
  lastCheckedAt: string | null;
  apkDownloadUrl: string;
  onCheckNow: () => Promise<unknown>;
  onApplyWebUpdate: () => Promise<void>;
  onMarkInstalled: (code: number, name: string) => void;
}

const APK_FILE_NAMES: Record<KajaAppRole, string> = {
  vendedor: 'KajaPOS-Vendedor.apk',
  tienda: 'KajaPOS-Tienda.apk',
  admin: 'KajaPOS-Admin.apk',
};

export const AppUpdateModal: React.FC<AppUpdateModalProps> = ({
  open,
  onClose,
  role,
  appLabel,
  accentColor = '#0F766E',
  installedVersionCode,
  installedVersionName,
  remoteRelease,
  hasApkUpdate,
  hasSwUpdate,
  checking,
  applyingWebUpdate,
  lastCheckedAt,
  apkDownloadUrl,
  onCheckNow,
  onApplyWebUpdate,
  onMarkInstalled,
}) => {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 p-0 sm:p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="app-updater-title"
        className="w-full sm:max-w-md rounded-t-2xl sm:rounded-2xl border border-[#E4E7EC] bg-white text-[#111827] shadow-xl overflow-hidden max-h-[90vh] flex flex-col"
      >
        <div className="flex items-start justify-between gap-3 border-b border-[#E4E7EC] px-5 py-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              style={{ backgroundColor: `${accentColor}16`, color: accentColor }}
              className="flex h-9 w-9 items-center justify-center rounded-xl shrink-0"
            >
              <Smartphone className="h-4.5 w-4.5" />
            </div>
            <div className="min-w-0">
              <h2 id="app-updater-title" className="text-base font-bold font-display truncate">
                Actualizar {appLabel}
              </h2>
              <p className="text-[11px] text-[#667085] font-mono">
                Versión actual: v{installedVersionName} (Build {installedVersionCode})
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar panel de actualización"
            className="rounded-lg p-1.5 text-[#667085] hover:bg-[#F2F4F7]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {/* Web / PWA instant update */}
          <div className="rounded-xl border border-[#E4E7EC] bg-[#F9FAFB] p-4 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#111827]">
                <Sparkles className="h-4 w-4" style={{ color: accentColor }} />
                Actualización rápida de la app
              </span>
              {hasSwUpdate ? (
                <span className="rounded-full bg-[#FEF3C7] px-2 py-0.5 text-[10px] font-bold text-[#92400E]">
                  Mejora lista
                </span>
              ) : (
                <span className="rounded-full bg-[#DCFCE7] px-2 py-0.5 text-[10px] font-bold text-[#166534]">
                  Al día
                </span>
              )}
            </div>
            <p className="text-xs text-[#475467] leading-relaxed">
              Las funciones nuevas, ofertas y diseño se actualizan directo aquí sin perder tus datos ni tu sesión.
            </p>
            <button
              type="button"
              onClick={onApplyWebUpdate}
              disabled={applyingWebUpdate}
              style={hasSwUpdate ? { backgroundColor: accentColor } : undefined}
              className={`flex w-full items-center justify-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors disabled:opacity-60 ${
                hasSwUpdate
                  ? 'text-white hover:opacity-95'
                  : 'border border-[#D0D5DD] bg-white text-[#344054] hover:bg-[#F2F4F7]'
              }`}
            >
              <RefreshCw className={`h-3.5 w-3.5 ${applyingWebUpdate ? 'animate-spin' : ''}`} />
              {applyingWebUpdate
                ? 'Actualizando...'
                : hasSwUpdate
                ? 'Aplicar actualización ahora'
                : 'Recargar y verificar funciones'}
            </button>
          </div>

          {/* Android APK binary update */}
          <div className="rounded-xl border border-[#E4E7EC] bg-white p-4 space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="inline-flex items-center gap-1.5 text-xs font-bold text-[#111827]">
                  <Package className="h-4 w-4 text-[#0F766E]" />
                  Instalador Android ({APK_FILE_NAMES[role]})
                </p>
                <p className="mt-0.5 text-[11px] text-[#667085]">
                  {remoteRelease
                    ? `Disponible: v${remoteRelease.versionName} (Build ${remoteRelease.versionCode})`
                    : 'Sin nueva versión APK publicada todavía'}
                </p>
              </div>
              {hasApkUpdate ? (
                <span className="rounded-full bg-[#FFEDD5] px-2 py-0.5 text-[10px] font-bold text-[#C2410C] shrink-0">
                  Nueva APK
                </span>
              ) : remoteRelease ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-[#DCFCE7] px-2 py-0.5 text-[10px] font-bold text-[#166534] shrink-0">
                  <CheckCircle2 className="h-3 w-3" />
                  Instalada
                </span>
              ) : null}
            </div>

            {remoteRelease?.notes && (
              <div className="rounded-lg border border-[#E4E7EC] bg-[#F9FAFB] px-3 py-2 text-xs text-[#344054] whitespace-pre-line">
                {remoteRelease.notes}
                {remoteRelease.updatedAt && (
                  <p className="mt-1 text-[10px] text-[#667085]">
                    Publicado: {formatShortDate(remoteRelease.updatedAt)}
                  </p>
                )}
              </div>
            )}

            <div className="flex flex-col gap-2">
              <a
                href={apkDownloadUrl}
                target="_blank"
                rel="noopener noreferrer"
                style={{ backgroundColor: accentColor }}
                className="flex w-full items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-xs font-semibold text-white hover:opacity-95"
              >
                <Download className="h-4 w-4" />
                {hasApkUpdate
                  ? `Descargar e instalar v${remoteRelease?.versionName || ''}`
                  : `Descargar ${APK_FILE_NAMES[role]}`}
                <ExternalLink className="h-3.5 w-3.5" />
              </a>

              {remoteRelease && hasApkUpdate && (
                <button
                  type="button"
                  onClick={() =>
                    onMarkInstalled(remoteRelease.versionCode, remoteRelease.versionName)
                  }
                  className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-[#D0D5DD] bg-white px-3 py-2 text-xs font-semibold text-[#344054] hover:bg-[#F9FAFB]"
                >
                  <CheckCircle2 className="h-3.5 w-3.5 text-[#15803D]" />
                  Ya instalé v{remoteRelease.versionName}
                </button>
              )}
            </div>

            <p className="text-[11px] text-[#667085] leading-relaxed">
              Al descargar la APK en Android, toca <strong>Abrir → Actualizar</strong>. Si el sistema pregunta, habilita <em>Instalar apps desconocidas</em> para Chrome o KajaPOS.
            </p>
          </div>
        </div>

        <div className="flex items-center justify-between gap-3 border-t border-[#E4E7EC] bg-[#F9FAFB] px-5 py-3">
          <span className="text-[11px] text-[#667085]">
            {lastCheckedAt ? `Revisado hoy` : 'Listo para comprobar'}
          </span>
          <button
            type="button"
            onClick={() => onCheckNow()}
            disabled={checking}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#D0D5DD] bg-white px-3 py-1.5 text-xs font-semibold text-[#344054] hover:bg-[#F2F4F7] disabled:opacity-60"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${checking ? 'animate-spin' : ''}`} />
            {checking ? 'Buscando...' : 'Buscar actualización'}
          </button>
        </div>
      </div>
    </div>
  );
};
