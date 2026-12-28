import React, { useState } from 'react';
import { ArrowLeft, ArrowRight, KeyRound, ShieldCheck, Smartphone, Store, UserCheck } from 'lucide-react';
import { PWAInstallButton } from './PWAInstallButton';
import { withAppBase } from '../utils/posMath';

interface LandingScreenProps {
  onGoogleLogin: () => Promise<void>;
  onEnterDemo: () => void;
  onCheckUsername: (
    username: string
  ) => { ok: true; username: string; businessName: string } | { ok: false; error: string };
  onUnlockWithKey: (username: string, licenseKey: string) => { ok: boolean; error?: string };
  initialUsername?: string;
  initialLicenseKey?: string;
  authLoading: boolean;
  authError: string | null;
}

export const LandingScreen: React.FC<LandingScreenProps> = ({
  onGoogleLogin,
  onEnterDemo,
  onCheckUsername,
  onUnlockWithKey,
  initialUsername = '',
  initialLicenseKey = '',
  authLoading,
  authError,
}) => {
  const [step, setStep] = useState<'user' | 'key'>('user');
  const [usernameInput, setUsernameInput] = useState(initialUsername);
  const [verifiedBusiness, setVerifiedBusiness] = useState<string>('');
  const [licenseInput, setLicenseInput] = useState(initialLicenseKey);
  const [formError, setFormError] = useState<string | null>(null);

  const handleUserSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const trimmed = usernameInput.trim();
    if (!trimmed) {
      setFormError('Ingresa el usuario asignado a tu negocio.');
      return;
    }
    const result = onCheckUsername(trimmed);
    if (!result.ok) {
      setFormError(result.error);
      return;
    }
    setUsernameInput(result.username);
    setVerifiedBusiness(result.businessName);
    setStep('key');
  };

  const handleKeySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const trimmedKey = licenseInput.trim().toUpperCase();
    if (!trimmedKey) {
      setFormError('Ingresa tu código de acceso.');
      return;
    }
    const result = onUnlockWithKey(usernameInput, trimmedKey);
    if (!result.ok) {
      setFormError(result.error || 'El código no corresponde a este usuario.');
    }
  };

  const handleBackToUser = () => {
    setStep('user');
    setLicenseInput('');
    setFormError(null);
  };

  const fillDemo = (user: string, key: string) => {
    setFormError(null);
    setUsernameInput(user);
    setLicenseInput(key);
    const check = onCheckUsername(user);
    if (check.ok) {
      setVerifiedBusiness(check.businessName);
      setStep('key');
    } else {
      setStep('user');
    }
  };

  return (
    <div className="min-h-screen bg-[#F6F7F9] flex flex-col">
      <header className="w-full border-b border-[#E4E7EC] bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-2 sm:gap-8 px-4 sm:px-6 py-3.5 sm:py-4">
          <a
            href="#inicio"
            className="text-lg sm:text-xl font-bold tracking-tight text-[#111827] font-display whitespace-nowrap shrink-0"
          >
            KajaPOS
          </a>
          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <a
              href={withAppBase('catalogo.html')}
              className="hidden sm:inline-flex items-center rounded-lg border border-[#D0D5DD] bg-white px-3.5 py-2 text-sm font-semibold text-[#344054] hover:bg-[#F9FAFB] transition-colors whitespace-nowrap shrink-0"
            >
              Ver catálogo
            </a>
            <PWAInstallButton compact label="Instalar App" appTitle="KajaPOS Negocio" showHelperFallback />
            <button
              type="button"
              onClick={onEnterDemo}
              className="rounded-lg bg-[#0F766E] px-3 sm:px-4 py-2 text-xs sm:text-sm font-semibold text-white hover:bg-[#0D645E] transition-colors whitespace-nowrap shrink-0"
            >
              <span className="sm:hidden">Caja demo</span>
              <span className="hidden sm:inline">Abrir caja demo</span>
            </button>
          </div>
        </div>
      </header>

      <main id="inicio" className="flex-1 mx-auto w-full max-w-6xl px-6 py-12 lg:py-20">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
          <div className="lg:col-span-7 flex flex-col justify-center">
            <p className="text-sm font-medium text-[#0F766E]">
              Punto de venta web en la nube
            </p>
            <h1 className="mt-3 text-4xl sm:text-5xl font-bold tracking-tight text-[#111827] leading-[1.1] text-balance font-display">
              Vende más rápido, controla créditos y personaliza tu tienda
            </h1>
            <p className="mt-5 max-w-xl text-base text-[#475467] leading-relaxed">
              Administra tu caja con fotos y kits, envíos por pedido, abonos con pasarela de pagos,
              catálogo en línea y la identidad visual de tu marca desde cualquier pantalla.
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
                  <span>Marca y estilo propios</span>
                </dt>
                <dd className="mt-1.5 text-sm text-[#475467]">
                  Personaliza logo, colores, tickets y tu catálogo en línea.
                </dd>
              </div>
              <div>
                <dt className="text-sm font-semibold text-[#111827] flex items-center gap-2">
                  <KeyRound className="h-4 w-4 text-[#0F766E]" />
                  <span>Equipo por sucursal</span>
                </dt>
                <dd className="mt-1.5 text-sm text-[#475467]">
                  Control de cajeros, cortes de caja y seguimiento de envíos.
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
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-lg font-semibold text-[#111827] font-display">
                  {step === 'user' ? 'Entrar a tu punto de venta' : 'Código de acceso'}
                </h2>
                <span className="text-[11px] font-medium text-[#667085] whitespace-nowrap">
                  Paso {step === 'user' ? '1' : '2'} de 2
                </span>
              </div>

              {step === 'user' ? (
                <>
                  <p className="mt-1.5 text-sm text-[#475467]">
                    Ingresa el usuario de tu negocio. En el siguiente paso te pediremos tu código
                    de acceso.
                  </p>

                  <form onSubmit={handleUserSubmit} className="mt-5 space-y-4">
                    <div>
                      <label
                        htmlFor="client-username-input"
                        className="block text-sm font-medium text-[#344054]"
                      >
                        Usuario de acceso
                      </label>
                      <div className="relative mt-1.5">
                        <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 font-mono text-sm text-[#667085]">
                          @
                        </span>
                        <input
                          id="client-username-input"
                          type="text"
                          autoComplete="username"
                          value={usernameInput}
                          onChange={(e) => {
                            setUsernameInput(e.target.value);
                            setFormError(null);
                          }}
                          placeholder="ej. tiendanorte"
                          className="w-full rounded-lg border border-[#D0D5DD] bg-white pl-8 pr-3.5 py-2.5 font-mono text-sm text-[#111827] placeholder:text-[#98A2B3] focus:border-[#0F766E] focus:outline-none focus:ring-2 focus:ring-[#0F766E]/15"
                        />
                      </div>
                      {formError && (
                        <p role="alert" className="mt-1.5 text-xs font-medium text-[#B91C1C]">
                          {formError}
                        </p>
                      )}
                    </div>

                    <button
                      type="submit"
                      className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#0F766E] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#0D645E] transition-colors"
                    >
                      <span>Continuar</span>
                      <ArrowRight className="h-4 w-4" />
                    </button>
                  </form>
                </>
              ) : (
                <>
                  <div className="mt-3 flex items-center justify-between gap-2 rounded-lg border border-[#CCFBF1] bg-[#F0FDFA] px-3.5 py-2.5">
                    <div className="flex items-center gap-2 min-w-0">
                      <UserCheck className="h-4 w-4 text-[#0F766E] shrink-0" />
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-[#111827] truncate">
                          {verifiedBusiness}
                        </p>
                        <p className="font-mono text-[11px] text-[#0F766E]">@{usernameInput}</p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={handleBackToUser}
                      className="inline-flex items-center gap-1 rounded-md border border-[#99F6E4] bg-white px-2 py-1 text-[11px] font-semibold text-[#0F766E] hover:bg-[#F0FDFA] shrink-0"
                    >
                      <ArrowLeft className="h-3 w-3" />
                      Cambiar
                    </button>
                  </div>

                  <form onSubmit={handleKeySubmit} className="mt-4 space-y-4">
                    <div>
                      <label
                        htmlFor="license-key-input"
                        className="block text-sm font-medium text-[#344054]"
                      >
                        Código de acceso
                      </label>
                      <input
                        id="license-key-input"
                        type="text"
                        autoFocus
                        value={licenseInput}
                        onChange={(e) => {
                          setLicenseInput(e.target.value.toUpperCase());
                          setFormError(null);
                        }}
                        placeholder="KJ-7N4M-9X2P-4T8K"
                        className="mt-1.5 w-full rounded-lg border border-[#D0D5DD] bg-white px-3.5 py-2.5 font-mono text-sm uppercase tracking-wider text-[#111827] placeholder:text-[#98A2B3] focus:border-[#0F766E] focus:outline-none focus:ring-2 focus:ring-[#0F766E]/15"
                      />
                      {formError && (
                        <p role="alert" className="mt-1.5 text-xs font-medium text-[#B91C1C]">
                          {formError}
                        </p>
                      )}
                    </div>

                    <button
                      type="submit"
                      className="w-full rounded-lg bg-[#0F766E] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#0D645E] transition-colors"
                    >
                      Entrar y mantener sesión
                    </button>

                    <p className="text-[11px] text-center text-[#667085]">
                      Tu sesión quedará iniciada en este dispositivo hasta que presiones{' '}
                      <strong>Salir</strong>.
                    </p>
                  </form>
                </>
              )}

              <div className="mt-6 border-t border-[#E4E7EC] pt-5">
                <p className="text-xs font-medium text-[#667085]">
                  Sucursales de prueba incluidas en modo demo
                </p>
                <div className="mt-2.5 space-y-2 text-xs">
                  <button
                    type="button"
                    onClick={() => fillDemo('tiendanorte', 'KJ-7N4M-9X2P-4T8K')}
                    className="flex w-full items-center justify-between gap-2 rounded-lg border border-[#E4E7EC] px-3 py-2 text-left hover:bg-[#F9FAFB] transition-colors"
                  >
                    <div className="min-w-0">
                      <p className="font-medium text-[#111827] truncate">Tienda Norte Express</p>
                      <p className="font-mono text-[11px] text-[#667085]">@tiendanorte</p>
                    </div>
                    <span className="font-mono text-[#0F766E] shrink-0">KJ-7N4M-9X2P-4T8K</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => fillDemo('boutiquesur', 'KJ-3Q8R-5W6V-2C9H')}
                    className="flex w-full items-center justify-between gap-2 rounded-lg border border-[#E4E7EC] px-3 py-2 text-left hover:bg-[#F9FAFB] transition-colors"
                  >
                    <div className="min-w-0">
                      <p className="font-medium text-[#111827] truncate">Boutique Sur Moda</p>
                      <p className="font-mono text-[11px] text-[#667085]">@boutiquesur</p>
                    </div>
                    <span className="font-mono text-[#0F766E] shrink-0">KJ-3Q8R-5W6V-2C9H</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </main>

      <footer className="border-t border-[#E4E7EC] bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-6 py-4 text-xs text-[#667085]">
          <span>KajaPOS</span>
          <div className="flex items-center gap-5">
            <a
              href={withAppBase('apps.html')}
              className="font-semibold text-[#111827] hover:text-[#0F766E] transition-colors whitespace-nowrap"
            >
              Apps para celular (Vendedor y Tienda)
            </a>
            <a
              href={withAppBase('demo.html')}
              className="font-semibold text-[#0F766E] hover:underline transition-colors whitespace-nowrap"
            >
              Video de presentación
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
};
