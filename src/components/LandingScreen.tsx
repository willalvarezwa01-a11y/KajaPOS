import React, { useState } from 'react';
import { ArrowRight, KeyRound, ShieldCheck, Smartphone, Store } from 'lucide-react';
import { PWAInstallButton } from './PWAInstallButton';

interface LandingScreenProps {
  onGoogleLogin: () => Promise<void>;
  onEnterDemo: () => void;
  onUnlockWithKey: (licenseKey: string) => { ok: boolean; error?: string };
  initialLicenseKey?: string;
  authLoading: boolean;
  authError: string | null;
}

export const LandingScreen: React.FC<LandingScreenProps> = ({
  onGoogleLogin,
  onEnterDemo,
  onUnlockWithKey,
  initialLicenseKey = '',
  authLoading,
  authError,
}) => {
  const [licenseInput, setLicenseInput] = useState(initialLicenseKey);
  const [keyError, setKeyError] = useState<string | null>(null);

  const handleKeySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setKeyError(null);
    const trimmed = licenseInput.trim().toUpperCase();
    if (!trimmed) {
      setKeyError('Ingresa una clave de licencia válida (ej. KJ-7N4M-9X2P-4T8K).');
      return;
    }
    const result = onUnlockWithKey(trimmed);
    if (!result.ok) {
      setKeyError(result.error || 'No se encontró esa clave de licencia.');
    }
  };

  return (
    <div className="min-h-screen bg-[#F6F7F9] flex flex-col">
      <header className="w-full border-b border-[#E4E7EC] bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-8 px-6 py-4">
          <a
            href="#inicio"
            className="text-xl font-bold tracking-tight text-[#111827] font-display whitespace-nowrap shrink-0"
          >
            KajaPOS
          </a>
          <div className="flex items-center gap-3 shrink-0">
            <a
              href="/catalogo.html"
              className="hidden sm:inline-flex items-center rounded-lg border border-[#D0D5DD] bg-white px-3.5 py-2 text-sm font-semibold text-[#344054] hover:bg-[#F9FAFB] transition-colors whitespace-nowrap shrink-0"
            >
              Ver catálogo
            </a>
            <PWAInstallButton compact />
            <button
              type="button"
              onClick={onEnterDemo}
              className="rounded-lg bg-[#0F766E] px-4 py-2 text-sm font-semibold text-white hover:bg-[#0D645E] transition-colors whitespace-nowrap shrink-0"
            >
              Abrir caja demo
            </button>
          </div>
        </div>
      </header>

      <main id="inicio" className="flex-1 mx-auto w-full max-w-6xl px-6 py-12 lg:py-20">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
          <div className="lg:col-span-7 flex flex-col justify-center">
            <p className="text-sm font-medium text-[#0F766E]">
              Punto de venta web multi-empresa
            </p>
            <h1 className="mt-3 text-4xl sm:text-5xl font-bold tracking-tight text-[#111827] leading-[1.1] text-balance font-display">
              Vende, controla créditos y administra licencias desde cualquier pantalla
            </h1>
            <p className="mt-5 max-w-xl text-base text-[#475467] leading-relaxed">
              Cada negocio opera con su propia base de datos independiente, roles de usuarios,
              inventario en tiempo real, planes de abonos con pasarela de pagos y cierre remoto
              de licencias cuando lo necesites.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={onGoogleLogin}
                disabled={authLoading}
                className="inline-flex items-center justify-center gap-2.5 rounded-lg bg-[#111827] px-5 py-3 text-sm font-semibold text-white hover:bg-[#1F2937] disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
              >
                <ShieldCheck className="h-4 w-4" />
                <span>{authLoading ? 'Conectando...' : 'Iniciar con Google (Nube)'}</span>
              </button>
              <button
                type="button"
                onClick={onEnterDemo}
                className="inline-flex items-center justify-center gap-2 rounded-lg border border-[#D0D5DD] bg-white px-5 py-3 text-sm font-semibold text-[#111827] hover:bg-[#F9FAFB] transition-colors whitespace-nowrap shrink-0"
              >
                <span>Probar demostración</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>

            {authError && (
              <p role="alert" className="mt-3 text-sm font-medium text-[#B91C1C]">
                {authError}
              </p>
            )}

            <dl className="mt-10 grid grid-cols-1 sm:grid-cols-3 gap-6 border-t border-[#E4E7EC] pt-8">
              <div>
                <dt className="text-sm font-semibold text-[#111827] flex items-center gap-2">
                  <Store className="h-4 w-4 text-[#0F766E]" />
                  <span>Datos aislados</span>
                </dt>
                <dd className="mt-1.5 text-sm text-[#475467]">
                  Inventario, clientes y ventas separados por licencia.
                </dd>
              </div>
              <div>
                <dt className="text-sm font-semibold text-[#111827] flex items-center gap-2">
                  <KeyRound className="h-4 w-4 text-[#0F766E]" />
                  <span>Cierre remoto</span>
                </dt>
                <dd className="mt-1.5 text-sm text-[#475467]">
                  Suspende o reactiva accesos web al instante.
                </dd>
              </div>
              <div>
                <dt className="text-sm font-semibold text-[#111827] flex items-center gap-2">
                  <Smartphone className="h-4 w-4 text-[#0F766E]" />
                  <span>Android, iPhone y PC</span>
                </dt>
                <dd className="mt-1.5 text-sm text-[#475467]">
                  Instalable como app desde tu navegador.
                </dd>
              </div>
            </dl>
          </div>

          <div className="lg:col-span-5 flex flex-col justify-center">
            <div className="rounded-xl border border-[#E4E7EC] bg-white p-6 sm:p-8">
              <h2 className="text-lg font-semibold text-[#111827] font-display">
                Acceso por clave de licencia
              </h2>
              <p className="mt-1.5 text-sm text-[#475467]">
                Ingresa la clave asignada a tu sucursal para abrir tu base de datos independiente.
              </p>

              <form onSubmit={handleKeySubmit} className="mt-5 space-y-4">
                <div>
                  <label htmlFor="license-key-input" className="block text-sm font-medium text-[#344054]">
                    Clave de licencia
                  </label>
                  <input
                    id="license-key-input"
                    type="text"
                    value={licenseInput}
                    onChange={(e) => setLicenseInput(e.target.value.toUpperCase())}
                    placeholder="KJ-7N4M-9X2P-4T8K"
                    className="mt-1.5 w-full rounded-lg border border-[#D0D5DD] bg-white px-3.5 py-2.5 font-mono text-sm uppercase tracking-wider text-[#111827] placeholder:text-[#98A2B3] focus:border-[#0F766E] focus:outline-none focus:ring-2 focus:ring-[#0F766E]/15"
                  />
                  {keyError && (
                    <p role="alert" className="mt-1.5 text-xs font-medium text-[#B91C1C]">
                      {keyError}
                    </p>
                  )}
                </div>

                <button
                  type="submit"
                  className="w-full rounded-lg bg-[#0F766E] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#0D645E] transition-colors"
                >
                  Entrar con licencia
                </button>
              </form>

              <div className="mt-6 border-t border-[#E4E7EC] pt-5">
                <p className="text-xs font-medium text-[#667085]">
                  Claves de prueba incluidas en modo demo
                </p>
                <div className="mt-2.5 space-y-2 text-xs">
                  <button
                    type="button"
                    onClick={() => setLicenseInput('KJ-7N4M-9X2P-4T8K')}
                    className="flex w-full items-center justify-between rounded-lg border border-[#E4E7EC] px-3 py-2 text-left hover:bg-[#F9FAFB] transition-colors"
                  >
                    <span className="font-medium text-[#111827]">Tienda Norte Express</span>
                    <span className="font-mono text-[#0F766E]">KJ-7N4M-9X2P-4T8K</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setLicenseInput('KJ-9K2L-8F4D-6J5Y')}
                    className="flex w-full items-center justify-between rounded-lg border border-[#E4E7EC] px-3 py-2 text-left hover:bg-[#F9FAFB] transition-colors"
                  >
                    <span className="font-medium text-[#111827]">Refaccionaria (Suspendida)</span>
                    <span className="font-mono text-[#B91C1C]">KJ-9K2L-8F4D-6J5Y</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
};
