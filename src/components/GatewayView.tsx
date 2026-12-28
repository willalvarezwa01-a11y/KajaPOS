import React, { useMemo, useRef, useState } from 'react';
import {
  Check,
  CreditCard,
  ImagePlus,
  MessageCircle,
  Palette,
  Printer,
  Receipt,
  RotateCcw,
  Save,
  Trash2,
} from 'lucide-react';
import type {
  BrandingCornerStyle,
  BrandingDensity,
  BrandingHeaderStyle,
  BrandingSidebarStyle,
  CurrencyCode,
  PaymentSettings,
  PosBranding,
  Sale,
  TicketCustomization,
} from '../types/pos';
import {
  BRAND_THEME_PRESETS,
  buildWhatsAppUrl,
  formatSaleTicketWhatsApp,
  getBrandCornerClasses,
  getBusinessInitials,
  getContrastTextColor,
  getDefaultBrandingConfig,
  hexToRgba,
  resolveBrandingConfig,
  resolveTicketConfig,
  sanitizeHexColor,
} from '../utils/posMath';
import { compressImageToDataUrl } from '../utils/imageUtils';
import { TicketPreview } from './TicketPreview';

interface GatewayViewProps {
  businessName: string;
  currency: CurrencyCode;
  settings: PaymentSettings;
  canEdit: boolean;
  onSaveSettings: (next: PaymentSettings) => void;
}

export const GatewayView: React.FC<GatewayViewProps> = ({
  businessName,
  currency,
  settings,
  canEdit,
  onSaveSettings,
}) => {
  const [section, setSection] = useState<'branding' | 'tickets' | 'gateway'>('branding');
  const [draft, setDraft] = useState<PaymentSettings>(() => ({
    ...settings,
    ticket: resolveTicketConfig(businessName, settings.ticket),
    branding: resolveBrandingConfig(businessName, settings.branding, settings.ticket),
  }));
  const [savedNotice, setSavedNotice] = useState(false);
  const [logoUploading, setLogoUploading] = useState(false);
  const [logoError, setLogoError] = useState<string | null>(null);
  const logoInputRef = useRef<HTMLInputElement | null>(null);

  const ticket: TicketCustomization = draft.ticket ?? resolveTicketConfig(businessName);
  const branding: PosBranding =
    draft.branding ?? resolveBrandingConfig(businessName, settings.branding, draft.ticket);

  const sampleSale: Sale = useMemo(
    () => ({
      id: 'preview-sale',
      folio: 'VTA-0099',
      customerName: 'Mariana López',
      cashierName: 'Alejandro Cruz',
      cashierUid: 'preview',
      subtotal: 630,
      discount: 30,
      tax: draft.taxEnabled ? Math.round(600 * (draft.taxRate / 100) * 100) / 100 : 0,
      total: draft.taxEnabled ? Math.round(600 * (1 + draft.taxRate / 100) * 100) / 100 : 600,
      amountPaid: 1000,
      changeDue: draft.taxEnabled
        ? Math.max(0, Math.round((1000 - 600 * (1 + draft.taxRate / 100)) * 100) / 100)
        : 400,
      paymentMethod: 'efectivo',
      status: 'completada',
      itemCount: 3,
      itemsSummary: '2x Café de Especialidad, 1x Termo Térmico',
      items: [
        {
          productId: 'p1',
          name: 'Café de Especialidad 250g',
          sku: 'CAF-250',
          quantity: 2,
          unitPrice: 105,
          lineTotal: 210,
        },
        {
          productId: 'p2',
          name: 'Termo Térmico 600ml',
          sku: 'HOG-220',
          quantity: 1,
          unitPrice: 420,
          lineTotal: 420,
        },
      ],
      createdAt: new Date().toISOString(),
    }),
    [draft.taxEnabled, draft.taxRate]
  );

  const updateTicket = (patch: Partial<TicketCustomization>) => {
    setDraft((prev) => ({
      ...prev,
      ticket: {
        ...resolveTicketConfig(businessName, prev.ticket),
        ...patch,
      },
    }));
  };

  const updateBranding = (patch: Partial<PosBranding>) => {
    setDraft((prev) => ({
      ...prev,
      branding: {
        ...resolveBrandingConfig(businessName, prev.branding, prev.ticket),
        ...patch,
      },
    }));
  };

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setLogoError(null);
    setLogoUploading(true);
    try {
      const dataUrl = await compressImageToDataUrl(file, {
        maxDimensions: [260, 200, 160],
        maxLength: 52000,
        preserveAlpha: true,
      });
      updateBranding({ logoUrl: dataUrl });
    } catch (err) {
      setLogoError(err instanceof Error ? err.message : 'No se pudo procesar el logo.');
    } finally {
      setLogoUploading(false);
      if (logoInputRef.current) logoInputRef.current.value = '';
    }
  };

  const handleResetBranding = () => {
    setLogoError(null);
    updateBranding(getDefaultBrandingConfig(businessName));
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit) return;
    const cleanTicket = resolveTicketConfig(businessName, draft.ticket);
    const cleanBranding = resolveBrandingConfig(businessName, draft.branding, cleanTicket);
    onSaveSettings({
      ...draft,
      ticket: cleanTicket,
      branding: cleanBranding,
      updatedAt: new Date().toISOString(),
    });
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 2500);
  };

  const waPreviewText = formatSaleTicketWhatsApp(sampleSale, currency, ticket, businessName);
  const testWaUrl = buildWhatsAppUrl(ticket.contactPhone, waPreviewText, ticket.whatsappCountryCode);

  const previewPrimary = sanitizeHexColor(branding.primaryColor);
  const previewTextOnPrimary = getContrastTextColor(previewPrimary);
  const previewSoft = hexToRgba(previewPrimary, 0.1);
  const previewCorner = getBrandCornerClasses(branding.cornerStyle);
  const previewDisplayName = branding.brandName || businessName;

  return (
    <form onSubmit={handleSave} className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Personalización y configuración del negocio"
          className="inline-flex flex-wrap items-center gap-1 rounded-lg bg-[#ECEFF3] p-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={section === 'branding'}
            onClick={() => setSection('branding')}
            className={`inline-flex items-center gap-2 rounded-md px-3.5 py-2 text-xs font-semibold whitespace-nowrap transition-colors ${
              section === 'branding' ? 'bg-white text-[#111827]' : 'text-[#475467] hover:text-[#111827]'
            }`}
          >
            <Palette className="h-3.5 w-3.5" />
            Apariencia y marca
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={section === 'tickets'}
            onClick={() => setSection('tickets')}
            className={`inline-flex items-center gap-2 rounded-md px-3.5 py-2 text-xs font-semibold whitespace-nowrap transition-colors ${
              section === 'tickets' ? 'bg-white text-[#111827]' : 'text-[#475467] hover:text-[#111827]'
            }`}
          >
            <Receipt className="h-3.5 w-3.5" />
            Tickets y WhatsApp
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={section === 'gateway'}
            onClick={() => setSection('gateway')}
            className={`inline-flex items-center gap-2 rounded-md px-3.5 py-2 text-xs font-semibold whitespace-nowrap transition-colors ${
              section === 'gateway' ? 'bg-white text-[#111827]' : 'text-[#475467] hover:text-[#111827]'
            }`}
          >
            <CreditCard className="h-3.5 w-3.5" />
            Pagos e IVA
          </button>
        </div>

        {canEdit && (
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-[var(--brand-primary)] px-5 py-2.5 text-sm font-semibold text-[var(--brand-primary-text)] hover:bg-[var(--brand-primary-hover)] whitespace-nowrap"
          >
            {savedNotice ? <Check className="h-4 w-4" /> : <Save className="h-4 w-4" />}
            {savedNotice ? 'Cambios guardados' : 'Guardar configuración'}
          </button>
        )}
      </div>

      {section === 'branding' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Controls Column */}
          <div className="lg:col-span-7 space-y-5 rounded-xl border border-[#E4E7EC] bg-white p-6">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h2 className="text-lg font-semibold text-[#111827] font-display">
                  Personaliza tu punto de venta y catálogo
                </h2>
                <p className="mt-1 text-xs text-[#667085]">
                  Sube tu logotipo, elige los colores de tu marca y define el estilo de tu caja, tickets y tienda en línea.
                </p>
              </div>
              {canEdit && (
                <button
                  type="button"
                  onClick={handleResetBranding}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#D0D5DD] px-2.5 py-1.5 text-xs font-medium text-[#475467] hover:bg-[#F9FAFB]"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Restablecer
                </button>
              )}
            </div>

            {/* Logo uploader & URL */}
            <div className="rounded-xl border border-[#E4E7EC] bg-[#F9FAFB] p-4 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center gap-4">
                <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-[#D0D5DD] bg-white">
                  {branding.logoUrl ? (
                    <img
                      src={branding.logoUrl}
                      alt={`Logo de ${previewDisplayName}`}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-contain p-1"
                    />
                  ) : (
                    <span
                      style={{ backgroundColor: previewPrimary, color: previewTextOnPrimary }}
                      className="flex h-full w-full items-center justify-center font-display text-lg font-bold"
                    >
                      {getBusinessInitials(previewDisplayName)}
                    </span>
                  )}
                </div>

                <div className="flex-1 min-w-0 space-y-2">
                  <p className="text-xs font-semibold text-[#111827]">Logotipo del negocio</p>
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      ref={logoInputRef}
                      type="file"
                      accept="image/*"
                      disabled={!canEdit || logoUploading}
                      onChange={handleLogoUpload}
                      className="hidden"
                      id="brand-logo-file"
                    />
                    <button
                      type="button"
                      disabled={!canEdit || logoUploading}
                      onClick={() => logoInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#D0D5DD] bg-white px-3 py-1.5 text-xs font-semibold text-[#111827] hover:bg-[#F2F4F7] disabled:opacity-50"
                    >
                      <ImagePlus className="h-3.5 w-3.5 text-[var(--brand-primary)]" />
                      {logoUploading ? 'Procesando...' : 'Subir logo'}
                    </button>
                    {branding.logoUrl && canEdit && (
                      <button
                        type="button"
                        onClick={() => updateBranding({ logoUrl: undefined })}
                        className="inline-flex items-center gap-1 rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-2.5 py-1.5 text-xs font-semibold text-[#B91C1C] hover:bg-[#FEE2E2]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Quitar
                      </button>
                    )}
                  </div>
                  {logoError && (
                    <p role="alert" className="text-[11px] font-medium text-[#B91C1C]">
                      {logoError}
                    </p>
                  )}
                </div>
              </div>

              <div>
                <label htmlFor="br-logo-url" className="block text-[11px] font-medium text-[#475467]">
                  O pega una URL de imagen pública (PNG, JPG o SVG)
                </label>
                <input
                  id="br-logo-url"
                  type="url"
                  disabled={!canEdit}
                  value={branding.logoUrl?.startsWith('data:') ? '' : branding.logoUrl || ''}
                  onChange={(e) => updateBranding({ logoUrl: e.target.value || undefined })}
                  placeholder={
                    branding.logoUrl?.startsWith('data:')
                      ? 'Logo subido desde tu dispositivo'
                      : 'https://mi-sitio.com/logo.png'
                  }
                  className="mt-1 w-full rounded-lg border border-[#D0D5DD] bg-white px-3 py-1.5 text-xs"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1 text-xs text-[#344054]">
                {(
                  [
                    ['showLogoInPos', 'Mostrar en el POS'],
                    ['showLogoInCatalog', 'Mostrar en catálogo'],
                    ['showLogoInTicket', 'Mostrar en ticket'],
                  ] as const
                ).map(([field, label]) => (
                  <label key={field} className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      disabled={!canEdit}
                      checked={branding[field]}
                      onChange={(e) => updateBranding({ [field]: e.target.checked })}
                      className="h-4 w-4 rounded accent-[var(--brand-primary)]"
                    />
                    <span>{label}</span>
                  </label>
                ))}
              </div>
            </div>

            {/* Identity Fields */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="br-name" className="block text-xs font-medium text-[#344054]">
                  Nombre visible de tu marca
                </label>
                <input
                  id="br-name"
                  type="text"
                  disabled={!canEdit}
                  value={branding.brandName || ''}
                  onChange={(e) => updateBranding({ brandName: e.target.value })}
                  placeholder={businessName}
                  className="mt-1 w-full rounded-lg border border-[#D0D5DD] px-3 py-2 text-sm disabled:bg-[#F9FAFB]"
                />
              </div>
              <div>
                <label htmlFor="br-welcome" className="block text-xs font-medium text-[#344054]">
                  Mensaje corto en barra superior (opcional)
                </label>
                <input
                  id="br-welcome"
                  type="text"
                  disabled={!canEdit}
                  value={branding.welcomeMessage || ''}
                  onChange={(e) => updateBranding({ welcomeMessage: e.target.value })}
                  placeholder="Ej. Sucursal Centro · Horario 9am - 8pm"
                  className="mt-1 w-full rounded-lg border border-[#D0D5DD] px-3 py-2 text-sm disabled:bg-[#F9FAFB]"
                />
              </div>
            </div>

            <div>
              <label htmlFor="br-tagline" className="block text-xs font-medium text-[#344054]">
                Eslogan o descripción en tu catálogo
              </label>
              <input
                id="br-tagline"
                type="text"
                disabled={!canEdit}
                value={branding.tagline || ''}
                onChange={(e) => updateBranding({ tagline: e.target.value })}
                placeholder="Envíos el mismo día y atención por WhatsApp"
                className="mt-1 w-full rounded-lg border border-[#D0D5DD] px-3 py-2 text-sm disabled:bg-[#F9FAFB]"
              />
            </div>

            {/* Color Palette */}
            <div className="border-t border-[#E4E7EC] pt-4 space-y-3">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-[#111827]">Paleta de colores</p>
                <span className="font-mono text-[11px] text-[#667085]">{previewPrimary}</span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {BRAND_THEME_PRESETS.map((preset) => {
                  const selected =
                    sanitizeHexColor(branding.primaryColor) === preset.primaryColor.toUpperCase();
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      disabled={!canEdit}
                      onClick={() =>
                        updateBranding({
                          primaryColor: preset.primaryColor,
                          accentColor: preset.accentColor,
                        })
                      }
                      className={`flex items-center gap-2.5 rounded-lg border px-3 py-2 text-left text-xs font-semibold transition-colors ${
                        selected
                          ? 'border-[#111827] bg-[#F8FAFC] text-[#111827]'
                          : 'border-[#E4E7EC] bg-white text-[#475467] hover:bg-[#F9FAFB]'
                      }`}
                    >
                      <span
                        style={{ backgroundColor: preset.primaryColor }}
                        className="h-4 w-4 rounded-full shrink-0 border border-black/10"
                      />
                      <span className="truncate">{preset.label}</span>
                    </button>
                  );
                })}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <div>
                  <label htmlFor="br-color-primary" className="block text-xs font-medium text-[#344054]">
                    Color principal personalizado
                  </label>
                  <div className="mt-1 flex items-center gap-2">
                    <input
                      id="br-color-primary"
                      type="color"
                      disabled={!canEdit}
                      value={previewPrimary}
                      onChange={(e) => updateBranding({ primaryColor: e.target.value.toUpperCase() })}
                      className="h-9 w-11 cursor-pointer rounded border border-[#D0D5DD] bg-white p-0.5"
                    />
                    <input
                      type="text"
                      aria-label="Código hex color principal"
                      disabled={!canEdit}
                      value={branding.primaryColor}
                      onChange={(e) => updateBranding({ primaryColor: e.target.value })}
                      placeholder="#0F766E"
                      className="flex-1 rounded-lg border border-[#D0D5DD] px-3 py-2 font-mono text-xs uppercase"
                    />
                  </div>
                </div>
                <div>
                  <label htmlFor="br-color-accent" className="block text-xs font-medium text-[#344054]">
                    Color secundario / detalle
                  </label>
                  <div className="mt-1 flex items-center gap-2">
                    <input
                      id="br-color-accent"
                      type="color"
                      disabled={!canEdit}
                      value={sanitizeHexColor(branding.accentColor, previewPrimary)}
                      onChange={(e) => updateBranding({ accentColor: e.target.value.toUpperCase() })}
                      className="h-9 w-11 cursor-pointer rounded border border-[#D0D5DD] bg-white p-0.5"
                    />
                    <input
                      type="text"
                      aria-label="Código hex color secundario"
                      disabled={!canEdit}
                      value={branding.accentColor || previewPrimary}
                      onChange={(e) => updateBranding({ accentColor: e.target.value })}
                      placeholder="#0D9488"
                      className="flex-1 rounded-lg border border-[#D0D5DD] px-3 py-2 font-mono text-xs uppercase"
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Layout & Surface Styles */}
            <div className="border-t border-[#E4E7EC] pt-4 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <span className="block text-xs font-medium text-[#344054]">
                    Estilo de barra lateral (POS)
                  </span>
                  <div className="mt-1.5 grid grid-cols-3 gap-1.5">
                    {(
                      [
                        ['light', 'Clara'],
                        ['tinted', 'Tintada'],
                        ['dark', 'Oscura'],
                      ] as [BrandingSidebarStyle, string][]
                    ).map(([id, label]) => (
                      <button
                        key={id}
                        type="button"
                        disabled={!canEdit}
                        onClick={() => updateBranding({ sidebarStyle: id })}
                        className={`rounded-lg border px-2.5 py-2 text-xs font-semibold transition-colors ${
                          branding.sidebarStyle === id
                            ? 'border-[var(--brand-primary)] bg-[var(--brand-soft)] text-[var(--brand-primary)]'
                            : 'border-[#D0D5DD] bg-white text-[#475467]'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <span className="block text-xs font-medium text-[#344054]">
                    Estilo de encabezado (POS y Tienda)
                  </span>
                  <div className="mt-1.5 grid grid-cols-3 gap-1.5">
                    {(
                      [
                        ['light', 'Blanco'],
                        ['brand', 'De marca'],
                        ['dark', 'Oscuro'],
                      ] as [BrandingHeaderStyle, string][]
                    ).map(([id, label]) => (
                      <button
                        key={id}
                        type="button"
                        disabled={!canEdit}
                        onClick={() => updateBranding({ headerStyle: id })}
                        className={`rounded-lg border px-2.5 py-2 text-xs font-semibold transition-colors ${
                          branding.headerStyle === id
                            ? 'border-[var(--brand-primary)] bg-[var(--brand-soft)] text-[var(--brand-primary)]'
                            : 'border-[#D0D5DD] bg-white text-[#475467]'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <span className="block text-xs font-medium text-[#344054]">Bordes de tarjetas y botones</span>
                  <div className="mt-1.5 grid grid-cols-3 gap-1.5">
                    {(
                      [
                        ['sharp', 'Recto'],
                        ['medium', 'Medio'],
                        ['soft', 'Suave'],
                      ] as [BrandingCornerStyle, string][]
                    ).map(([id, label]) => (
                      <button
                        key={id}
                        type="button"
                        disabled={!canEdit}
                        onClick={() => updateBranding({ cornerStyle: id })}
                        className={`rounded-lg border px-2.5 py-2 text-xs font-semibold transition-colors ${
                          branding.cornerStyle === id
                            ? 'border-[var(--brand-primary)] bg-[var(--brand-soft)] text-[var(--brand-primary)]'
                            : 'border-[#D0D5DD] bg-white text-[#475467]'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <span className="block text-xs font-medium text-[#344054]">Densidad de vista en Caja</span>
                  <div className="mt-1.5 grid grid-cols-2 gap-1.5">
                    {(
                      [
                        ['comfortable', 'Cómoda'],
                        ['compact', 'Compacta'],
                      ] as [BrandingDensity, string][]
                    ).map(([id, label]) => (
                      <button
                        key={id}
                        type="button"
                        disabled={!canEdit}
                        onClick={() => updateBranding({ density: id })}
                        className={`rounded-lg border px-2.5 py-2 text-xs font-semibold transition-colors ${
                          (branding.density || 'comfortable') === id
                            ? 'border-[var(--brand-primary)] bg-[var(--brand-soft)] text-[var(--brand-primary)]'
                            : 'border-[#D0D5DD] bg-white text-[#475467]'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* Social Links */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 border-t border-[#E4E7EC] pt-4">
              <div>
                <label htmlFor="br-ig" className="block text-xs font-medium text-[#344054]">
                  Instagram (opcional en catálogo)
                </label>
                <input
                  id="br-ig"
                  type="text"
                  disabled={!canEdit}
                  value={branding.socialInstagram || ''}
                  onChange={(e) => updateBranding({ socialInstagram: e.target.value })}
                  placeholder="@tunegocio"
                  className="mt-1 w-full rounded-lg border border-[#D0D5DD] px-3 py-2 text-xs disabled:bg-[#F9FAFB]"
                />
              </div>
              <div>
                <label htmlFor="br-fb" className="block text-xs font-medium text-[#344054]">
                  Facebook (opcional en catálogo)
                </label>
                <input
                  id="br-fb"
                  type="text"
                  disabled={!canEdit}
                  value={branding.socialFacebook || ''}
                  onChange={(e) => updateBranding({ socialFacebook: e.target.value })}
                  placeholder="https://facebook.com/tunegocio"
                  className="mt-1 w-full rounded-lg border border-[#D0D5DD] px-3 py-2 text-xs disabled:bg-[#F9FAFB]"
                />
              </div>
            </div>
          </div>

          {/* Live Brand Preview Column */}
          <div className="lg:col-span-5 space-y-4">
            <div className="rounded-xl border border-[#E4E7EC] bg-[#F6F7F9] p-5 space-y-4">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-[#344054]">Vista previa de tu POS</p>
                <span className="text-[11px] text-[#667085]">En vivo</span>
              </div>

              <div
                className={`overflow-hidden border border-[#D0D5DD] bg-[#F6F7F9] shadow-xs ${previewCorner.card}`}
              >
                {/* Mini Header */}
                <div
                  style={
                    branding.headerStyle === 'brand'
                      ? { backgroundColor: previewPrimary, color: previewTextOnPrimary }
                      : branding.headerStyle === 'dark'
                      ? { backgroundColor: '#0F172A', color: '#FFFFFF' }
                      : { backgroundColor: '#FFFFFF', color: '#111827' }
                  }
                  className="flex items-center justify-between gap-2 border-b border-black/10 px-3.5 py-2.5"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    {branding.showLogoInPos && branding.logoUrl ? (
                      <img
                        src={branding.logoUrl}
                        alt=""
                        className="h-7 w-7 rounded bg-white/95 object-contain p-0.5 shrink-0"
                      />
                    ) : (
                      <div
                        style={{
                          backgroundColor:
                            branding.headerStyle === 'brand' ? '#FFFFFF' : previewPrimary,
                          color: branding.headerStyle === 'brand' ? previewPrimary : previewTextOnPrimary,
                        }}
                        className={`flex h-7 w-7 items-center justify-center text-[11px] font-bold shrink-0 ${previewCorner.control}`}
                      >
                        {getBusinessInitials(previewDisplayName)}
                      </div>
                    )}
                    <span className="text-xs font-bold truncate font-display">
                      {previewDisplayName}
                    </span>
                  </div>
                  {branding.welcomeMessage ? (
                    <span className="text-[10px] opacity-80 truncate max-w-[120px]">
                      {branding.welcomeMessage}
                    </span>
                  ) : null}
                </div>

                {/* Mini Sidebar + Content */}
                <div className="grid grid-cols-12 min-h-[210px]">
                  <div
                    style={
                      branding.sidebarStyle === 'dark'
                        ? { backgroundColor: '#0F172A', color: '#E2E8F0' }
                        : branding.sidebarStyle === 'tinted'
                        ? { backgroundColor: previewSoft, color: '#111827' }
                        : { backgroundColor: '#FFFFFF', color: '#344054' }
                    }
                    className="col-span-4 border-r border-black/10 p-2.5 space-y-1.5 text-[11px]"
                  >
                    <div
                      style={
                        branding.sidebarStyle === 'dark'
                          ? { backgroundColor: previewPrimary, color: previewTextOnPrimary }
                          : { backgroundColor: previewSoft, color: previewPrimary }
                      }
                      className={`px-2 py-1.5 font-semibold ${previewCorner.control}`}
                    >
                      Caja
                    </div>
                    <div className="px-2 py-1 opacity-75">Inventario</div>
                    <div className="px-2 py-1 opacity-75">Créditos</div>
                    <div className="px-2 py-1 opacity-75">Ventas</div>
                  </div>

                  <div className="col-span-8 p-3 space-y-2.5 bg-[#F6F7F9]">
                    <div className={`border border-[#E4E7EC] bg-white p-2.5 ${previewCorner.card}`}>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-[#111827] truncate">
                          Producto ejemplo
                        </span>
                        <span
                          style={{ color: previewPrimary }}
                          className="font-mono text-xs font-bold"
                        >
                          $250.00
                        </span>
                      </div>
                      <button
                        type="button"
                        tabIndex={-1}
                        style={{ backgroundColor: previewPrimary, color: previewTextOnPrimary }}
                        className={`mt-2 w-full py-1.5 text-[11px] font-semibold ${previewCorner.control}`}
                      >
                        Cobrar en caja
                      </button>
                    </div>

                    <div className={`border border-[#E4E7EC] bg-white p-2.5 ${previewCorner.card}`}>
                      <p className="text-[10px] font-semibold uppercase tracking-wider text-[#667085]">
                        Catálogo público
                      </p>
                      <p className="mt-0.5 text-xs font-semibold text-[#111827] truncate">
                        {previewDisplayName}
                      </p>
                      <p className="text-[10px] text-[#667085] truncate">
                        {branding.tagline || 'Catálogo en línea'}
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      ) : section === 'tickets' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-7 space-y-5 rounded-xl border border-[#E4E7EC] bg-white p-6">
            <div>
              <h2 className="text-lg font-semibold text-[#111827] font-display">
                Diseño de ticket y mensaje WhatsApp
              </h2>
              <p className="mt-1 text-xs text-[#667085]">
                Cada negocio guarda su propio diseño de ticket independiente.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="tk-biz" className="block text-xs font-medium text-[#344054]">
                  Nombre comercial en el ticket
                </label>
                <input
                  id="tk-biz"
                  type="text"
                  disabled={!canEdit}
                  value={ticket.businessName}
                  onChange={(e) => updateTicket({ businessName: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-[#D0D5DD] px-3 py-2 text-sm disabled:bg-[#F9FAFB]"
                />
              </div>
              <div>
                <label htmlFor="tk-phone" className="block text-xs font-medium text-[#344054]">
                  Teléfono de atención / WhatsApp
                </label>
                <input
                  id="tk-phone"
                  type="tel"
                  disabled={!canEdit}
                  value={ticket.contactPhone}
                  onChange={(e) => updateTicket({ contactPhone: e.target.value })}
                  placeholder="55 8120 4400"
                  className="mt-1 w-full rounded-lg border border-[#D0D5DD] px-3 py-2 font-mono text-sm disabled:bg-[#F9FAFB]"
                />
              </div>
            </div>

            <div>
              <label htmlFor="tk-header" className="block text-xs font-medium text-[#344054]">
                Encabezado (dirección, RFC, sucursal)
              </label>
              <textarea
                id="tk-header"
                rows={2}
                disabled={!canEdit}
                value={ticket.headerLine}
                onChange={(e) => updateTicket({ headerLine: e.target.value })}
                className="mt-1 w-full rounded-lg border border-[#D0D5DD] px-3 py-2 text-sm disabled:bg-[#F9FAFB]"
              />
            </div>

            <div>
              <label htmlFor="tk-wa-intro" className="block text-xs font-medium text-[#344054]">
                Saludo inicial al enviar por WhatsApp
              </label>
              <input
                id="tk-wa-intro"
                type="text"
                disabled={!canEdit}
                value={ticket.whatsappIntro}
                onChange={(e) => updateTicket({ whatsappIntro: e.target.value })}
                className="mt-1 w-full rounded-lg border border-[#D0D5DD] px-3 py-2 text-sm disabled:bg-[#F9FAFB]"
              />
            </div>

            <div>
              <label htmlFor="tk-footer" className="block text-xs font-medium text-[#344054]">
                Pie de ticket / política de garantía
              </label>
              <textarea
                id="tk-footer"
                rows={2}
                disabled={!canEdit}
                value={ticket.footerMessage}
                onChange={(e) => updateTicket({ footerMessage: e.target.value })}
                className="mt-1 w-full rounded-lg border border-[#D0D5DD] px-3 py-2 text-sm disabled:bg-[#F9FAFB]"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <span className="block text-xs font-medium text-[#344054]">Ancho de impresora térmica</span>
                <div className="mt-1.5 flex gap-2">
                  {(['58mm', '80mm'] as const).map((w) => (
                    <button
                      key={w}
                      type="button"
                      disabled={!canEdit}
                      onClick={() => updateTicket({ paperWidth: w })}
                      className={`flex-1 rounded-lg border px-3 py-2 text-xs font-semibold font-mono transition-colors ${
                        ticket.paperWidth === w
                          ? 'border-[var(--brand-primary)] bg-[var(--brand-soft)] text-[var(--brand-primary)]'
                          : 'border-[#D0D5DD] bg-white text-[#344054]'
                      }`}
                    >
                      {w}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label htmlFor="tk-cc" className="block text-xs font-medium text-[#344054]">
                  Código de país WhatsApp
                </label>
                <select
                  id="tk-cc"
                  disabled={!canEdit}
                  value={ticket.whatsappCountryCode}
                  onChange={(e) => updateTicket({ whatsappCountryCode: e.target.value })}
                  className="mt-1.5 w-full rounded-lg border border-[#D0D5DD] bg-white px-3 py-2 text-sm"
                >
                  <option value="52">+52 México</option>
                  <option value="57">+57 Colombia</option>
                  <option value="54">+54 Argentina</option>
                  <option value="1">+1 EE. UU. / Canadá</option>
                  <option value="34">+34 España</option>
                  <option value="51">+51 Perú</option>
                  <option value="56">+56 Chile</option>
                </select>
              </div>
            </div>

            <div className="border-t border-[#E4E7EC] pt-4">
              <p className="text-xs font-semibold text-[#111827] mb-3">
                Secciones visibles en el ticket
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs text-[#344054]">
                {(
                  [
                    ['showLogoInitials', 'Mostrar logo / iniciales'],
                    ['showCustomer', 'Mostrar cliente'],
                    ['showCashier', 'Mostrar cajero'],
                    ['showItemsBreakdown', 'Desglose de artículos'],
                    ['showTaxBreakdown', 'Subtotal, descuento e IVA'],
                    ['showPaymentMethod', 'Método de pago y cambio'],
                    ['showThankYou', 'Pie de garantía / gracias'],
                  ] as const
                ).map(([key, label]) => (
                  <label key={key} className="flex items-center gap-2.5 cursor-pointer py-1">
                    <input
                      type="checkbox"
                      disabled={!canEdit}
                      checked={ticket[key]}
                      onChange={(e) => updateTicket({ [key]: e.target.checked })}
                      className="h-4 w-4 rounded border-[#D0D5DD] accent-[var(--brand-primary)]"
                    />
                    <span>{label}</span>
                  </label>
                ))}
              </div>
            </div>
          </div>

          <div className="lg:col-span-5 space-y-4">
            <div className="rounded-xl border border-[#E4E7EC] bg-[#F6F7F9] p-5">
              <div className="flex items-center justify-between mb-3">
                <p className="text-xs font-semibold text-[#344054]">Vista previa en vivo</p>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#D0D5DD] bg-white px-2.5 py-1 text-xs font-medium text-[#111827] hover:bg-[#F9FAFB]"
                >
                  <Printer className="h-3.5 w-3.5" />
                  Imprimir prueba
                </button>
              </div>
              <TicketPreview
                sale={sampleSale}
                currency={currency}
                ticket={ticket}
                branding={branding}
                fallbackBusinessName={businessName}
                printable
              />
            </div>

            <div className="rounded-xl border border-[#E4E7EC] bg-white p-5 space-y-3">
              <p className="text-xs font-semibold text-[#111827]">
                Vista previa mensaje WhatsApp
              </p>
              <pre className="max-h-52 overflow-y-auto whitespace-pre-wrap rounded-lg bg-[#F0FDF4] border border-[#DCFCE7] p-3 font-mono text-[11px] text-[#14532D] leading-relaxed">
                {waPreviewText}
              </pre>
              <a
                href={testWaUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#16A34A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#15803D]"
              >
                <MessageCircle className="h-4 w-4" />
                Probar envío por WhatsApp
              </a>
            </div>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="rounded-xl border border-[#E4E7EC] bg-white p-6 space-y-4">
            <h2 className="text-lg font-semibold text-[#111827] font-display">
              Métodos de cobro activos
            </h2>
            <div className="space-y-3 text-sm text-[#344054]">
              {(
                [
                  ['enableCash', 'Efectivo en caja'],
                  ['enableCardTerminal', 'Terminal bancaria física'],
                  ['enableStripe', 'Pasarela Stripe (modo prueba o llave pública)'],
                  ['enableMercadoPago', 'Mercado Pago (liga de cobro)'],
                  ['enableTransfer', 'Transferencia bancaria / SPEI'],
                ] as const
              ).map(([field, label]) => (
                <label key={field} className="flex items-center justify-between py-1.5 border-b border-[#F2F4F7] cursor-pointer">
                  <span>{label}</span>
                  <input
                    type="checkbox"
                    disabled={!canEdit}
                    checked={draft[field]}
                    onChange={(e) => setDraft({ ...draft, [field]: e.target.checked })}
                    className="h-4 w-4 rounded accent-[var(--brand-primary)]"
                  />
                </label>
              ))}
            </div>

            <div className="pt-2 space-y-3">
              <div>
                <label htmlFor="gw-stripe" className="block text-xs font-medium text-[#344054]">
                  Llave pública Stripe (nunca pongas llave secreta aquí)
                </label>
                <input
                  id="gw-stripe"
                  type="text"
                  disabled={!canEdit}
                  value={draft.stripePublicKey}
                  onChange={(e) => setDraft({ ...draft, stripePublicKey: e.target.value })}
                  placeholder="pk_test_..."
                  className="mt-1 w-full rounded-lg border border-[#D0D5DD] px-3 py-2 font-mono text-xs"
                />
              </div>
              <div>
                <label htmlFor="gw-mp" className="block text-xs font-medium text-[#344054]">
                  Liga de pago Mercado Pago (se incluye en recordatorios WhatsApp)
                </label>
                <input
                  id="gw-mp"
                  type="url"
                  disabled={!canEdit}
                  value={draft.mercadoPagoLink}
                  onChange={(e) => setDraft({ ...draft, mercadoPagoLink: e.target.value })}
                  placeholder="https://link.mercadopago.com.mx/tu-negocio"
                  className="mt-1 w-full rounded-lg border border-[#D0D5DD] px-3 py-2 text-xs"
                />
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-[#E4E7EC] bg-white p-6 space-y-4">
            <div>
              <h2 className="text-lg font-semibold text-[#111827] font-display">
                Datos bancarios e impuestos
              </h2>
              <p className="mt-1 text-xs text-[#667085]">
                Si activas <strong>Transferencia bancaria / SPEI</strong>, estos datos aparecerán en tu modo tienda para que tus clientes transfieran y adjunten su comprobante.
              </p>
            </div>
            <div>
              <label htmlFor="gw-bank" className="block text-xs font-medium text-[#344054]">Banco</label>
              <input
                id="gw-bank"
                type="text"
                disabled={!canEdit}
                value={draft.bankName}
                onChange={(e) => setDraft({ ...draft, bankName: e.target.value })}
                className="mt-1 w-full rounded-lg border border-[#D0D5DD] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label htmlFor="gw-clabe" className="block text-xs font-medium text-[#344054]">CLABE / Cuenta</label>
              <input
                id="gw-clabe"
                type="text"
                disabled={!canEdit}
                value={draft.bankAccount}
                onChange={(e) => setDraft({ ...draft, bankAccount: e.target.value })}
                className="mt-1 w-full rounded-lg border border-[#D0D5DD] px-3 py-2 font-mono text-sm"
              />
            </div>
            <div>
              <label htmlFor="gw-ben" className="block text-xs font-medium text-[#344054]">Beneficiario</label>
              <input
                id="gw-ben"
                type="text"
                disabled={!canEdit}
                value={draft.beneficiary}
                onChange={(e) => setDraft({ ...draft, beneficiary: e.target.value })}
                className="mt-1 w-full rounded-lg border border-[#D0D5DD] px-3 py-2 text-sm"
              />
            </div>
            <div className="grid grid-cols-2 gap-3 border-t border-[#E4E7EC] pt-4 items-center">
              <label className="flex items-center gap-2 text-sm text-[#344054] cursor-pointer">
                <input
                  type="checkbox"
                  disabled={!canEdit}
                  checked={draft.taxEnabled}
                  onChange={(e) => setDraft({ ...draft, taxEnabled: e.target.checked })}
                  className="h-4 w-4 rounded accent-[var(--brand-primary)]"
                />
                IVA por defecto
              </label>
              <div>
                <label htmlFor="gw-tax" className="sr-only">Tasa de IVA %</label>
                <input
                  id="gw-tax"
                  type="number"
                  min={0}
                  max={50}
                  disabled={!canEdit}
                  value={draft.taxRate}
                  onChange={(e) => setDraft({ ...draft, taxRate: Number(e.target.value) || 0 })}
                  className="w-full rounded-lg border border-[#D0D5DD] px-3 py-2 font-mono text-sm text-right"
                />
              </div>
            </div>
          </div>
        </div>
      )}
    </form>
  );
};
