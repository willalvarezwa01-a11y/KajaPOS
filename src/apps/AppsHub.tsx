import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowUpRight,
  Bell,
  Check,
  Copy,
  Download,
  Package,
  ShieldCheck,
  ShoppingBag,
  Smartphone,
  Store,
} from 'lucide-react';
import { getKajaAppDefinitions } from '../utils/posMath';

export const AppsHub: React.FC = () => {
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const params = useMemo(() => {
    if (typeof window === 'undefined') return new URLSearchParams();
    return new URLSearchParams(window.location.search);
  }, []);

  const showAdmin = params.get('modo') === 'admin';
  const tenantId = params.get('negocio') || undefined;
  const origin = typeof window !== 'undefined' ? window.location.origin : '';

  const apps = useMemo(() => {
    const all = getKajaAppDefinitions(origin, tenantId);
    return showAdmin ? all : all.filter((a) => a.id !== 'admin');
  }, [origin, tenantId, showAdmin]);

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
              href="/"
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

                <div className="border-t border-[#E4E7EC] bg-[#F9FAFB] p-4 flex items-center justify-between gap-2">
                  <span className="text-[11px] text-[#667085]">
                    Abre en Chrome → Instalar aplicación
                  </span>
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
              </article>
            );
          })}
        </section>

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
                Si quieres enviar instaladores <code className="font-mono">.apk</code> por WhatsApp
                o subirlos a Google Play, usa los identificadores{' '}
                <code className="font-mono">com.kajapos.*</code> con PWABuilder o Bubblewrap TWA
                apuntando a las URLs de arriba. Cada una generará su APK firmado independiente sin
                tocar código.
              </p>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
};
