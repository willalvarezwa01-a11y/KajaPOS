import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowUpRight,
  Bell,
  Check,
  Copy,
  Download,
  ExternalLink,
  Globe,
  Package,
  ShieldCheck,
  ShoppingBag,
  Smartphone,
  Store,
} from 'lucide-react';
import {
  DEFAULT_GITHUB_APK_URLS,
  getKajaAppDefinitions,
  resolveAppBasePath,
  withAppBase,
} from '../utils/posMath';

const GITHUB_PAGES_BASE_URL = 'https://willalvarezwa01-a11y.github.io/KajaPOS';
const LIVE_APP_BASE_URL = 'https://ais-pre-j34apaufyahtr22qmixdxt-800205625901.us-west2.run.app';
const GITHUB_APK_WORKFLOW_URL =
  'https://github.com/willalvarezwa01-a11y/KajaPOS/actions/workflows/build-apks.yml';

function buildTargetUrl(baseUrl: string, rolePathSuffix: string): string {
  const cleanBase = (baseUrl || '').trim().replace(/\/+$/, '');
  const cleanSuffix = rolePathSuffix.replace(/^\/+/, '');
  return cleanSuffix ? `${cleanBase}/${cleanSuffix}` : `${cleanBase}/`;
}

function buildPwaBuilderUrl(appUrl: string): string {
  return `https://www.pwabuilder.com/reportcard?site=${encodeURIComponent(appUrl)}`;
}

export const AppsHub: React.FC = () => {
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const params = useMemo(() => {
    if (typeof window === 'undefined') return new URLSearchParams();
    return new URLSearchParams(window.location.search);
  }, []);

  const showAdmin = params.get('modo') === 'admin';
  const tenantId = params.get('negocio') || undefined;
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const detectedBasePath = resolveAppBasePath();
  const currentBaseUrl = useMemo(() => {
    if (!origin) return GITHUB_PAGES_BASE_URL;
    return detectedBasePath === '/' ? origin : `${origin}${detectedBasePath.replace(/\/$/, '')}`;
  }, [origin, detectedBasePath]);

  const [apkBaseUrl, setApkBaseUrl] = useState<string>(() => {
    if (typeof window === 'undefined') return GITHUB_PAGES_BASE_URL;
    const h = window.location.hostname;
    if (h === 'localhost' || h === '127.0.0.1') {
      return LIVE_APP_BASE_URL;
    }
    return currentBaseUrl || GITHUB_PAGES_BASE_URL;
  });

  const apps = useMemo(() => {
    const all = getKajaAppDefinitions(origin, tenantId);
    return showAdmin ? all : all.filter((a) => a.id !== 'admin');
  }, [origin, tenantId, showAdmin]);

  const apkTargets = useMemo(() => {
    const vendedorSuffix = '?app=vendedor';
    const tiendaSuffix = tenantId
      ? `catalogo.html?negocio=${encodeURIComponent(tenantId)}`
      : 'catalogo.html';
    const adminSuffix = 'admin.html';
    return {
      vendedor: buildTargetUrl(apkBaseUrl, vendedorSuffix),
      tienda: buildTargetUrl(apkBaseUrl, tiendaSuffix),
      admin: buildTargetUrl(apkBaseUrl, adminSuffix),
    };
  }, [apkBaseUrl, tenantId]);

  const copyText = (key: string, text: string) => {
    navigator.clipboard?.writeText(text).then(() => {
      setCopiedId(key);
      window.setTimeout(() => setCopiedId((cur) => (cur === key ? null : cur)), 2000);
    });
  };

  return (
    <div className="min-h-screen bg-[#F6F7F9] text-[#111827] flex flex-col">
      <header className="border-b border-[#E4E7EC] bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-4">
          <div className="flex items-center gap-3">
            <a
              href={withAppBase(showAdmin ? 'admin.html' : '')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#D0D5DD] bg-white px-3 py-1.5 text-xs font-semibold text-[#344054] hover:bg-[#F9FAFB]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Volver
            </a>
            <div>
              <h1 className="text-lg font-bold tracking-tight font-display">
                Apps instalables KajaPOS
              </h1>
              <p className="text-xs text-[#667085]">
                Aplicaciones separadas para Android, iPhone y computadora, enlazadas en tiempo real
              </p>
            </div>
          </div>
        </div>
      </header>

      <main className="flex-1 mx-auto w-full max-w-6xl px-5 py-8 space-y-8">
        <section
          className={`grid grid-cols-1 gap-5 ${
            apps.length >= 3 ? 'md:grid-cols-2 lg:grid-cols-3' : 'md:grid-cols-2'
          }`}
        >
          {apps.map((app) => {
            const Icon =
              app.id === 'vendedor' ? Store : app.id === 'tienda' ? ShoppingBag : ShieldCheck;
            const apkSiteUrl = apkTargets[app.id];
            return (
              <article
                key={app.id}
                className="flex flex-col rounded-2xl border border-[#E4E7EC] bg-white overflow-hidden shadow-xs"
              >
                <div className="p-5 flex items-start gap-3.5 border-b border-[#F2F4F7]">
                  <img
                    src={app.iconPath}
                    alt={`Icono ${app.name}`}
                    className="h-14 w-14 rounded-2xl border border-[#E4E7EC] shrink-0 object-cover"
                  />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <Icon className="h-3.5 w-3.5 shrink-0" style={{ color: app.accentColor }} />
                      <span
                        className="text-[11px] font-bold uppercase tracking-wide"
                        style={{ color: app.accentColor }}
                      >
                        {app.audience}
                      </span>
                    </div>
                    <h2 className="mt-0.5 text-lg font-bold text-[#111827] font-display truncate">
                      {app.name}
                    </h2>
                    <p className="font-mono text-[11px] text-[#667085] truncate">
                      {app.androidPackageId}
                    </p>
                  </div>
                </div>

                <div className="flex-1 p-5 space-y-4">
                  <p className="text-sm text-[#475467] leading-relaxed">{app.description}</p>

                  <div className="rounded-xl border border-[#E4E7EC] bg-[#F9FAFB] p-3 text-xs text-[#344054] flex items-start gap-2">
                    <Bell className="h-4 w-4 shrink-0 mt-0.5" style={{ color: app.accentColor }} />
                    <span>{app.notificationsSummary}</span>
                  </div>

                  <div>
                    <p className="text-[11px] font-medium text-[#667085] mb-1">
                      Enlace directo de esta app
                    </p>
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        readOnly
                        aria-label={`URL de ${app.name}`}
                        value={app.url}
                        className="flex-1 rounded-lg border border-[#D0D5DD] bg-[#F9FAFB] px-2.5 py-1.5 font-mono text-[11px] text-[#111827]"
                      />
                      <button
                        type="button"
                        onClick={() => copyText(app.id, app.url)}
                        className="inline-flex items-center gap-1 rounded-lg border border-[#D0D5DD] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#344054] hover:bg-[#F2F4F7] shrink-0"
                      >
                        {copiedId === app.id ? (
                          <Check className="h-3.5 w-3.5 text-[#15803D]" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" />
                        )}
                        {copiedId === app.id ? 'Copiado' : 'Copiar'}
                      </button>
                    </div>
                  </div>
                </div>

                <div className="border-t border-[#E4E7EC] bg-[#F9FAFB] p-4 flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] text-[#667085]">
                    {showAdmin ? 'Instala en móvil o genera .APK' : 'Abre en Chrome → Instalar aplicación'}
                  </span>
                  <div className="flex items-center gap-2">
                    {showAdmin && (
                      <a
                        href={buildPwaBuilderUrl(apkSiteUrl)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[#D0D5DD] bg-white px-3 py-2 text-xs font-semibold text-[#111827] hover:bg-[#F2F4F7] whitespace-nowrap"
                      >
                        <Package className="h-3.5 w-3.5 text-[#0F766E]" />
                        Crear APK
                      </a>
                    )}
                    <a
                      href={app.path}
                      style={{ backgroundColor: app.accentColor }}
                      className="inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold text-white hover:opacity-95 whitespace-nowrap"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Abrir e instalar
                      <ArrowUpRight className="h-3.5 w-3.5" />
                    </a>
                  </div>
                </div>
              </article>
            );
          })}
        </section>

        {showAdmin && (
          <section
            id="generar-apk"
            className="rounded-2xl border border-[#0F766E]/25 bg-white p-6 space-y-5 shadow-xs"
          >
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="flex items-start gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#0F172A] text-white shrink-0">
                  <Package className="h-5 w-5 text-teal-400" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-[#111827] font-display">
                    Generador directo de los 3 archivos .APK (Android)
                  </h2>
                  <p className="mt-1 text-xs text-[#475467] leading-relaxed">
                    Elige el dominio público que quieres dentro de las apps y descarga los{' '}
                    <code className="font-mono">.apk</code> listos para compartir por WhatsApp.
                  </p>
                </div>
              </div>

              <a
                href={GITHUB_APK_WORKFLOW_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 rounded-lg bg-[#0F172A] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#1E293B] whitespace-nowrap"
              >
                <Download className="h-3.5 w-3.5 text-teal-400" />
                Compilar y descargar 3 APK en GitHub
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </div>

            <div className="rounded-xl border border-[#E4E7EC] bg-[#F9FAFB] p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label
                  htmlFor="apk-base-url"
                  className="text-xs font-semibold text-[#344054] inline-flex items-center gap-1.5"
                >
                  <Globe className="h-3.5 w-3.5 text-[#0F766E]" />
                  URL pública donde vive tu sistema:
                </label>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setApkBaseUrl(LIVE_APP_BASE_URL)}
                    className={`rounded-md border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                      apkBaseUrl === LIVE_APP_BASE_URL
                        ? 'border-[#0F766E] bg-[#F0FDFA] text-[#0F766E]'
                        : 'border-[#D0D5DD] bg-white text-[#475467] hover:bg-[#F2F4F7]'
                    }`}
                  >
                    Web en vivo (AI Studio)
                  </button>
                  <button
                    type="button"
                    onClick={() => setApkBaseUrl(GITHUB_PAGES_BASE_URL)}
                    className={`rounded-md border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                      apkBaseUrl === GITHUB_PAGES_BASE_URL
                        ? 'border-[#0F766E] bg-[#F0FDFA] text-[#0F766E]'
                        : 'border-[#D0D5DD] bg-white text-[#475467] hover:bg-[#F2F4F7]'
                    }`}
                  >
                    GitHub Pages
                  </button>
                </div>
              </div>
              <input
                id="apk-base-url"
                type="url"
                value={apkBaseUrl}
                onChange={(e) => setApkBaseUrl(e.target.value)}
                placeholder="https://..."
                className="w-full rounded-lg border border-[#D0D5DD] bg-white px-3 py-2 font-mono text-xs text-[#111827] focus:border-[#0F766E] focus:outline-none focus:ring-2 focus:ring-[#0F766E]/15"
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {apps.map((app) => {
                const targetUrl = apkTargets[app.id];
                return (
                  <div
                    key={`apk-${app.id}`}
                    className="rounded-xl border border-[#E4E7EC] bg-[#F9FAFB] p-4 flex flex-col justify-between gap-3"
                  >
                    <div>
                      <p className="text-xs font-bold text-[#111827]">{app.name}.apk</p>
                      <p className="font-mono text-[11px] text-[#667085] mt-0.5 truncate">
                        {app.androidPackageId}
                      </p>
                      <p className="font-mono text-[10px] text-[#475467] mt-1.5 break-all line-clamp-2">
                        {targetUrl}
                      </p>
                    </div>
                    <div className="space-y-1.5">
                      <a
                        href={DEFAULT_GITHUB_APK_URLS[app.id]}
                        target="_blank"
                        rel="noopener noreferrer"
                        style={{ backgroundColor: app.accentColor }}
                        className="flex w-full items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold text-white hover:opacity-95"
                      >
                        <Download className="h-3.5 w-3.5" />
                        Descargar {app.name}.apk
                        <ExternalLink className="h-3 w-3" />
                      </a>
                      <a
                        href={buildPwaBuilderUrl(targetUrl)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-[#D0D5DD] bg-white px-3 py-1.5 text-[11px] font-semibold text-[#344054] hover:bg-[#F2F4F7]"
                      >
                        Empaquetar en PWABuilder
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        <section className="rounded-2xl border border-[#E4E7EC] bg-white p-6 space-y-4">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#F0FDFA] text-[#0F766E] shrink-0">
              <Smartphone className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-[#111827] font-display">
                Cómo instalarlas en celular y recibir notificaciones reales
              </h2>
              <p className="mt-1 text-xs text-[#475467] leading-relaxed">
                Cada enlace tiene su propio manifiesto e icono independiente, por lo que Android los
                instala como apps separadas (WebAPK) compartiendo pedidos y avisos en tiempo real.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
            <div className="rounded-xl border border-[#E4E7EC] bg-[#F9FAFB] p-4 space-y-2">
              <p className="text-xs font-bold text-[#111827] inline-flex items-center gap-1.5">
                <Package className="h-4 w-4 text-[#0F766E]" />
                Instalación directa en Android / iPhone (1 toque)
              </p>
              <ol className="space-y-1.5 text-xs text-[#475467] leading-relaxed">
                <li>
                  1. Abre el botón <strong>Abrir e instalar</strong> de la app que deseas instalar.
                </li>
                <li>
                  2. Toca <strong>Instalar App</strong> (o en Chrome ⋮ →{' '}
                  <strong>Instalar aplicación</strong>; en Safari iPhone →{' '}
                  <strong>Compartir → Agregar a inicio</strong>).
                </li>
                <li>
                  3. Al abrir la app instalada, toca la campana o el botón de avisos y acepta los
                  permisos de notificaciones del teléfono.
                </li>
              </ol>
            </div>

            <div className="rounded-xl border border-[#E4E7EC] bg-[#F9FAFB] p-4 space-y-2">
              <p className="text-xs font-bold text-[#111827] inline-flex items-center gap-1.5">
                <Download className="h-4 w-4 text-[#EA580C]" />
                Empaquetar archivos .APK firmados (Android)
              </p>
              <p className="text-xs text-[#475467] leading-relaxed">
                {showAdmin
                  ? 'Usa los botones Generar APK online de arriba (PWABuilder) para bajar cada .apk al instante, o ejecuta el flujo Build 3 Android APKs en GitHub Actions.'
                  : 'Solicita al administrador los archivos instaladores .apk si deseas instalarlos manualmente fuera del navegador.'}
              </p>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
};
