import React, { useState } from 'react';
import {
  CheckCircle2,
  CloudUpload,
  Download,
  ExternalLink,
  Package,
  RefreshCw,
  Smartphone,
  Sparkles,
  X,
} from 'lucide-react';
import type { AppReleaseManifest } from '../types/pos';
import { DEFAULT_GITHUB_APK_URLS, formatShortDate } from '../utils/posMath';
import {
  fetchGitHubLatestApkRelease,
  savePublicApkReleaseCloud,
} from '../lib/firestoreStore';

const GITHUB_APK_WORKFLOW_URL =
  'https://github.com/willalvarezwa01-a11y/KajaPOS/actions/workflows/build-apks.yml';

interface AdminApkReleaseModalProps {
  open: boolean;
  onClose: () => void;
  adminEmail: string;
  isCloudMode: boolean;
  installedVersionCode: number;
  installedVersionName: string;
  remoteRelease: AppReleaseManifest | null;
  hasApkUpdate: boolean;
  hasSwUpdate: boolean;
  applyingWebUpdate: boolean;
  apkDownloadUrl: string;
  onApplyWebUpdate: () => Promise<void>;
  onMarkInstalled: (code: number, name: string) => void;
  onPublished: (manifest: AppReleaseManifest) => void;
}

export const AdminApkReleaseModal: React.FC<AdminApkReleaseModalProps> = ({
  open,
  onClose,
  adminEmail,
  isCloudMode,
  installedVersionCode,
  installedVersionName,
  remoteRelease,
  hasApkUpdate,
  hasSwUpdate,
  applyingWebUpdate,
  apkDownloadUrl,
  onApplyWebUpdate,
  onMarkInstalled,
  onPublished,
}) => {
  const [tab, setTab] = useState<'publish' | 'self'>('publish');
  const [versionCode, setVersionCode] = useState<string>(() =>
    String(Math.max(101, (remoteRelease?.versionCode || 100) + 1))
  );
  const [versionName, setVersionName] = useState<string>(
    () => remoteRelease?.versionName || '1.0.1'
  );
  const [notes, setNotes] = useState<string>(
    () =>
      remoteRelease?.notes ||
      'Mejoras en notificaciones reales, diseño móvil y actualización directa desde la app.'
  );
  const [vendedorApkUrl, setVendedorApkUrl] = useState<string>(
    () => remoteRelease?.vendedorApkUrl || DEFAULT_GITHUB_APK_URLS.vendedor
  );
  const [tiendaApkUrl, setTiendaApkUrl] = useState<string>(
    () => remoteRelease?.tiendaApkUrl || DEFAULT_GITHUB_APK_URLS.tienda
  );
  const [adminApkUrl, setAdminApkUrl] = useState<string>(
    () => remoteRelease?.adminApkUrl || DEFAULT_GITHUB_APK_URLS.admin
  );

  const [syncingGithub, setSyncingGithub] = useState(false);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  if (!open) return null;

  const handleSyncGithub = async () => {
    setSyncingGithub(true);
    setFeedback(null);
    try {
      const gh = await fetchGitHubLatestApkRelease();
      if (!gh) {
        setFeedback({
          ok: false,
          text: 'No se encontró aún un Release publicado con archivos .apk en GitHub. Primero ejecuta Build 3 Android APKs en GitHub.',
        });
        return;
      }
      setVersionCode(String(gh.versionCode));
      setVersionName(gh.versionName);
      if (gh.notes) setNotes(gh.notes);
      if (gh.vendedorApkUrl) setVendedorApkUrl(gh.vendedorApkUrl);
      if (gh.tiendaApkUrl) setTiendaApkUrl(gh.tiendaApkUrl);
      if (gh.adminApkUrl) setAdminApkUrl(gh.adminApkUrl);
      setFeedback({
        ok: true,
        text: `Datos importados desde GitHub Release v${gh.versionName} (Build ${gh.versionCode}). Pulsa "Publicar aviso" para enviarlo a todas las apps.`,
      });
    } finally {
      setSyncingGithub(false);
    }
  };

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);
    try {
      const now = new Date().toISOString();
      const parsedCode = Math.max(1, Math.min(999999, Math.round(Number(versionCode) || 101)));
      const manifest: Omit<AppReleaseManifest, 'source'> = {
        versionCode: parsedCode,
        versionName: versionName.trim() || '1.0.1',
        notes: notes.trim() || 'Actualización disponible.',
        vendedorApkUrl: vendedorApkUrl.trim() || DEFAULT_GITHUB_APK_URLS.vendedor,
        tiendaApkUrl: tiendaApkUrl.trim() || DEFAULT_GITHUB_APK_URLS.tienda,
        adminApkUrl: adminApkUrl.trim() || DEFAULT_GITHUB_APK_URLS.admin,
        publishedBy: adminEmail,
        updatedAt: now,
      };
      await savePublicApkReleaseCloud(manifest);
      onPublished({ ...manifest, source: isCloudMode ? 'firestore' : 'local' });
      setFeedback({
        ok: true,
        text: isCloudMode
          ? `Versión v${manifest.versionName} publicada en vivo para Vendedor, Tienda y Admin.`
          : `Versión v${manifest.versionName} guardada localmente. Inicia sesión en Nube para enviarla a todos los celulares.`,
      });
    } catch (err) {
      setFeedback({
        ok: false,
        text:
          err instanceof Error
            ? err.message
            : 'No se pudo publicar la actualización. Verifica tu sesión de super administrador.',
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 p-0 sm:p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="admin-apk-release-title"
        className="w-full sm:max-w-lg rounded-t-2xl sm:rounded-2xl border border-[#E4E7EC] bg-white text-[#111827] shadow-xl overflow-hidden max-h-[92vh] flex flex-col"
      >
        <div className="flex items-start justify-between gap-3 bg-[#0F172A] px-5 py-4 text-white">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#0F766E] text-white shrink-0">
              <Package className="h-4.5 w-4.5" />
            </div>
            <div className="min-w-0">
              <h2 id="admin-apk-release-title" className="text-base font-bold font-display truncate">
                Actualizaciones APK (3 Apps)
              </h2>
              <p className="text-[11px] text-slate-300 truncate">
                Publica nuevas versiones o actualiza tu propia app desde aquí
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar panel de actualizaciones"
            className="rounded-lg p-1.5 text-slate-300 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex border-b border-[#E4E7EC] bg-[#F9FAFB] px-5 pt-2 gap-2">
          <button
            type="button"
            onClick={() => setTab('publish')}
            className={`border-b-2 pb-2.5 px-1 text-xs font-semibold transition-colors ${
              tab === 'publish'
                ? 'border-[#0F766E] text-[#0F766E]'
                : 'border-transparent text-[#667085] hover:text-[#111827]'
            }`}
          >
            Publicar nueva APK
          </button>
          <button
            type="button"
            onClick={() => setTab('self')}
            className={`inline-flex items-center gap-1.5 border-b-2 pb-2.5 px-1 text-xs font-semibold transition-colors ${
              tab === 'self'
                ? 'border-[#0F766E] text-[#0F766E]'
                : 'border-transparent text-[#667085] hover:text-[#111827]'
            }`}
          >
            <span>Actualizar mi App Admin</span>
            {(hasApkUpdate || hasSwUpdate) && (
              <span className="h-2 w-2 rounded-full bg-[#EA580C]" />
            )}
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5">
          {tab === 'publish' ? (
            <form onSubmit={handlePublish} className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E4E7EC] bg-[#F9FAFB] p-3">
                <div className="text-xs text-[#475467]">
                  <p className="font-semibold text-[#111827]">1. Compila o sincroniza desde GitHub</p>
                  <p className="text-[11px] text-[#667085]">
                    Cada compilación crea un Release público descargable desde las apps.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleSyncGithub}
                    disabled={syncingGithub}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#D0D5DD] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#111827] hover:bg-[#F2F4F7] disabled:opacity-60"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${syncingGithub ? 'animate-spin' : ''}`} />
                    {syncingGithub ? 'Leyendo...' : 'Leer GitHub Release'}
                  </button>
                  <a
                    href={GITHUB_APK_WORKFLOW_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 rounded-lg bg-[#0F172A] px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-[#1E293B]"
                  >
                    Compilar APK
                    <ExternalLink className="h-3 w-3" />
                  </a>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="apk-ver-name" className="block text-xs font-semibold text-[#344054]">
                    Versión visible
                  </label>
                  <input
                    id="apk-ver-name"
                    type="text"
                    required
                    maxLength={32}
                    value={versionName}
                    onChange={(e) => setVersionName(e.target.value)}
                    placeholder="1.0.2"
                    className="mt-1 w-full rounded-lg border border-[#D0D5DD] px-3 py-2 font-mono text-xs text-[#111827]"
                  />
                </div>
                <div>
                  <label htmlFor="apk-ver-code" className="block text-xs font-semibold text-[#344054]">
                    Build / Código
                  </label>
                  <input
                    id="apk-ver-code"
                    type="number"
                    required
                    min={1}
                    max={999999}
                    value={versionCode}
                    onChange={(e) => setVersionCode(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-[#D0D5DD] px-3 py-2 font-mono text-xs text-[#111827]"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="apk-notes" className="block text-xs font-semibold text-[#344054]">
                  Novedades que verán vendedores y clientes
                </label>
                <textarea
                  id="apk-notes"
                  rows={2}
                  maxLength={600}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#D0D5DD] px-3 py-2 text-xs text-[#111827]"
                />
              </div>

              <div className="space-y-2.5">
                <p className="text-xs font-semibold text-[#344054]">
                  Enlaces directos de descarga (.apk)
                </p>
                <div>
                  <label htmlFor="apk-url-vendedor" className="block text-[11px] text-[#667085]">
                    APK Vendedor (KajaPOS Negocio)
                  </label>
                  <input
                    id="apk-url-vendedor"
                    type="url"
                    maxLength={300}
                    value={vendedorApkUrl}
                    onChange={(e) => setVendedorApkUrl(e.target.value)}
                    className="mt-0.5 w-full rounded-lg border border-[#D0D5DD] px-3 py-1.5 font-mono text-[11px] text-[#111827]"
                  />
                </div>
                <div>
                  <label htmlFor="apk-url-tienda" className="block text-[11px] text-[#667085]">
                    APK Cliente (KajaPOS Tienda)
                  </label>
                  <input
                    id="apk-url-tienda"
                    type="url"
                    maxLength={300}
                    value={tiendaApkUrl}
                    onChange={(e) => setTiendaApkUrl(e.target.value)}
                    className="mt-0.5 w-full rounded-lg border border-[#D0D5DD] px-3 py-1.5 font-mono text-[11px] text-[#111827]"
                  />
                </div>
                <div>
                  <label htmlFor="apk-url-admin" className="block text-[11px] text-[#667085]">
                    APK Admin (KajaPOS Admin)
                  </label>
                  <input
                    id="apk-url-admin"
                    type="url"
                    maxLength={300}
                    value={adminApkUrl}
                    onChange={(e) => setAdminApkUrl(e.target.value)}
                    className="mt-0.5 w-full rounded-lg border border-[#D0D5DD] px-3 py-1.5 font-mono text-[11px] text-[#111827]"
                  />
                </div>
              </div>

              {feedback && (
                <p
                  role="status"
                  className={`rounded-lg border px-3 py-2 text-xs font-medium ${
                    feedback.ok
                      ? 'border-[#BBF7D0] bg-[#F0FDF4] text-[#166534]'
                      : 'border-[#FCA5A5] bg-[#FEF2F2] text-[#B91C1C]'
                  }`}
                >
                  {feedback.text}
                </p>
              )}

              <button
                type="submit"
                disabled={saving}
                className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#0F766E] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#0D645E] disabled:opacity-60"
              >
                <CloudUpload className="h-4 w-4" />
                {saving ? 'Publicando...' : 'Publicar actualización para todas las apps'}
              </button>
            </form>
          ) : (
            <div className="space-y-4">
              <div className="rounded-xl border border-[#E4E7EC] bg-[#F9FAFB] p-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#111827]">
                    <Sparkles className="h-4 w-4 text-[#0F766E]" />
                    Interfaz web instantánea
                  </span>
                  <span className="text-[11px] font-mono text-[#667085]">
                    v{installedVersionName} (Build {installedVersionCode})
                  </span>
                </div>
                <button
                  type="button"
                  onClick={onApplyWebUpdate}
                  disabled={applyingWebUpdate}
                  className="flex w-full items-center justify-center gap-2 rounded-lg border border-[#D0D5DD] bg-white px-3.5 py-2 text-xs font-semibold text-[#111827] hover:bg-[#F2F4F7]"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${applyingWebUpdate ? 'animate-spin' : ''}`} />
                  {hasSwUpdate ? 'Aplicar nueva interfaz ahora' : 'Recargar y limpiar caché'}
                </button>
              </div>

              <div className="rounded-xl border border-[#E4E7EC] bg-white p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#111827]">
                    <Smartphone className="h-4 w-4 text-[#0F172A]" />
                    KajaPOS-Admin.apk
                  </span>
                  {remoteRelease && (
                    <span className="text-[11px] font-mono text-[#667085]">
                      Última: v{remoteRelease.versionName} ·{' '}
                      {remoteRelease.updatedAt ? formatShortDate(remoteRelease.updatedAt) : ''}
                    </span>
                  )}
                </div>

                <a
                  href={apkDownloadUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#0F172A] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#1E293B]"
                >
                  <Download className="h-4 w-4 text-teal-400" />
                  Descargar e instalar KajaPOS-Admin.apk
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>

                {remoteRelease && hasApkUpdate && (
                  <button
                    type="button"
                    onClick={() =>
                      onMarkInstalled(remoteRelease.versionCode, remoteRelease.versionName)
                    }
                    className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-[#D0D5DD] px-3 py-2 text-xs font-semibold text-[#344054] hover:bg-[#F9FAFB]"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5 text-[#15803D]" />
                    Marcar v{remoteRelease.versionName} como instalada
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
