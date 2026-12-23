import React, { useMemo, useState } from 'react';
import { Check, CreditCard, MessageCircle, Printer, Receipt, Save } from 'lucide-react';
import type { CurrencyCode, PaymentSettings, Sale, TicketCustomization } from '../types/pos';
import {
  buildWhatsAppUrl,
  formatSaleTicketWhatsApp,
  resolveTicketConfig,
} from '../utils/posMath';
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
  const [section, setSection] = useState<'tickets' | 'gateway'>('tickets');
  const [draft, setDraft] = useState<PaymentSettings>(() => ({
    ...settings,
    ticket: resolveTicketConfig(businessName, settings.ticket),
  }));
  const [savedNotice, setSavedNotice] = useState(false);

  const ticket: TicketCustomization = draft.ticket ?? resolveTicketConfig(businessName);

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

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit) return;
    onSaveSettings({
      ...draft,
      ticket: resolveTicketConfig(businessName, draft.ticket),
      updatedAt: new Date().toISOString(),
    });
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 2500);
  };

  const waPreviewText = formatSaleTicketWhatsApp(sampleSale, currency, ticket, businessName);
  const testWaUrl = buildWhatsAppUrl(ticket.contactPhone, waPreviewText, ticket.whatsappCountryCode);

  return (
    <form onSubmit={handleSave} className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Configuración del negocio"
          className="inline-flex items-center gap-1 rounded-lg bg-[#ECEFF3] p-1"
        >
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
            Personalizar tickets y WhatsApp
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
            Pasarela de pagos e IVA
          </button>
        </div>

        {canEdit && (
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#0F766E] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#0D645E] whitespace-nowrap"
          >
            {savedNotice ? <Check className="h-4 w-4" /> : <Save className="h-4 w-4" />}
            {savedNotice ? 'Cambios guardados' : 'Guardar configuración'}
          </button>
        )}
      </div>

      {section === 'tickets' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-7 space-y-5 rounded-xl border border-[#E4E7EC] bg-white p-6">
            <div>
              <h2 className="text-lg font-semibold text-[#111827] font-display">
                Diseño de ticket y mensaje WhatsApp
              </h2>
              <p className="mt-1 text-xs text-[#667085]">
                Cada negocio/licencia guarda su propio diseño de ticket independiente.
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
                          ? 'border-[#0F766E] bg-[#F0FDFA] text-[#0F766E]'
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
                    ['showLogoInitials', 'Mostrar iniciales / emblema'],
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
                      className="h-4 w-4 rounded border-[#D0D5DD] accent-[#0F766E]"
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
                    className="h-4 w-4 rounded accent-[#0F766E]"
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
            <h2 className="text-lg font-semibold text-[#111827] font-display">
              Datos bancarios e impuestos
            </h2>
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
                  className="h-4 w-4 rounded accent-[#0F766E]"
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
