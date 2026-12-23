import React, { useMemo, useState } from 'react';
import { Check, MessageCircle, Printer, Receipt, Search, Share2, X } from 'lucide-react';
import type { CurrencyCode, Customer, PaymentSettings, Sale } from '../types/pos';
import {
  buildWhatsAppUrl,
  formatCurrency,
  formatSaleMethodLabel,
  formatSaleTicketWhatsApp,
  formatShortDate,
  resolveTicketConfig,
} from '../utils/posMath';
import { TicketPreview } from './TicketPreview';

interface SalesViewProps {
  businessName: string;
  currency: CurrencyCode;
  sales: Sale[];
  customers: Customer[];
  settings: PaymentSettings;
}

export const SalesView: React.FC<SalesViewProps> = ({
  businessName,
  currency,
  sales,
  customers,
  settings,
}) => {
  const [search, setSearch] = useState('');
  const [viewingSale, setViewingSale] = useState<Sale | null>(null);
  const [waPhone, setWaPhone] = useState('');
  const [copied, setCopied] = useState(false);

  const ticketConfig = resolveTicketConfig(businessName, settings.ticket);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return sales
      .filter((s) => {
        if (!q) return true;
        return (
          s.folio.toLowerCase().includes(q) ||
          s.customerName.toLowerCase().includes(q) ||
          s.itemsSummary.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }, [sales, search]);

  const totalRevenue = useMemo(
    () => sales.reduce((sum, s) => sum + s.total, 0),
    [sales]
  );

  const openTicket = (sale: Sale) => {
    const matched = customers.find((c) => c.id === sale.customerId);
    setWaPhone(sale.customerPhone || matched?.phone || '');
    setCopied(false);
    setViewingSale(sale);
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-xl border border-[#E4E7EC] bg-white px-5 py-4">
          <p className="text-xs font-medium text-[#667085]">Ventas registradas</p>
          <p className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-[#111827]">
            {sales.length}
          </p>
        </div>
        <div className="rounded-xl border border-[#E4E7EC] bg-white px-5 py-4">
          <p className="text-xs font-medium text-[#667085]">Volumen vendido</p>
          <p className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-[#0F766E]">
            {formatCurrency(totalRevenue, currency)}
          </p>
        </div>
        <div className="rounded-xl border border-[#E4E7EC] bg-white px-5 py-4">
          <p className="text-xs font-medium text-[#667085]">Formato de ticket activo</p>
          <p className="mt-1.5 text-2xl font-bold font-mono text-[#111827]">
            {ticketConfig.paperWidth}
          </p>
        </div>
      </div>

      <div className="relative max-w-sm">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#98A2B3]" />
        <label htmlFor="sales-search" className="sr-only">Buscar venta</label>
        <input
          id="sales-search"
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Buscar por folio, cliente o artículo..."
          className="w-full rounded-lg border border-[#D0D5DD] bg-white pl-9 pr-3.5 py-2 text-sm text-[#111827] focus:border-[#0F766E] focus:outline-none"
        />
      </div>

      <div className="overflow-hidden rounded-xl border border-[#E4E7EC] bg-white">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#E4E7EC] bg-[#F9FAFB] text-xs font-medium text-[#667085]">
                <th className="px-4 py-3">Folio / Fecha</th>
                <th className="px-4 py-3">Cliente</th>
                <th className="px-4 py-3">Método</th>
                <th className="px-4 py-3 text-right">Total</th>
                <th className="px-4 py-3 text-right">Ticket</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E4E7EC] text-sm">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-10 text-center text-sm text-[#667085]">
                    Aún no hay ventas registradas con este criterio.
                  </td>
                </tr>
              ) : (
                filtered.map((s) => (
                  <tr key={s.id} className="hover:bg-[#F9FAFB] transition-colors">
                    <td className="px-4 py-3">
                      <p className="font-mono text-sm font-semibold text-[#111827]">{s.folio}</p>
                      <p className="text-xs text-[#667085] tabular-nums">{formatShortDate(s.createdAt)}</p>
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-[#111827]">{s.customerName}</p>
                      <p className="text-xs text-[#667085] truncate max-w-[260px]">{s.itemsSummary}</p>
                    </td>
                    <td className="px-4 py-3 text-xs text-[#344054]">
                      {formatSaleMethodLabel(s.paymentMethod)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-sm font-semibold tabular-nums text-[#111827]">
                      {formatCurrency(s.total, currency)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => openTicket(s)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[#D0D5DD] bg-white px-3 py-1.5 text-xs font-semibold text-[#111827] hover:bg-[#F9FAFB] whitespace-nowrap"
                      >
                        <Receipt className="h-3.5 w-3.5 text-[#0F766E]" />
                        Ver / WhatsApp
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {viewingSale && (() => {
        const waText = formatSaleTicketWhatsApp(viewingSale, currency, settings.ticket, businessName);
        const waUrl = buildWhatsAppUrl(waPhone, waText, ticketConfig.whatsappCountryCode);
        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 overflow-y-auto">
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="sale-ticket-modal-title"
              className="my-auto w-full max-w-md rounded-xl border border-[#E4E7EC] bg-white p-5"
            >
              <div className="flex items-center justify-between gap-2 mb-3">
                <h2 id="sale-ticket-modal-title" className="text-lg font-bold text-[#111827] font-display">
                  Reimprimir o enviar ticket
                </h2>
                <button
                  type="button"
                  onClick={() => setViewingSale(null)}
                  aria-label="Cerrar ticket de venta"
                  className="rounded-lg p-1.5 text-[#667085] hover:bg-[#F2F4F7]"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <div className="max-h-[50vh] overflow-y-auto rounded-lg bg-[#F6F7F9] p-3">
                <TicketPreview
                  sale={viewingSale}
                  currency={currency}
                  ticket={settings.ticket}
                  fallbackBusinessName={businessName}
                  printable
                />
              </div>

              <div className="mt-4">
                <label htmlFor="hist-wa-phone" className="block text-xs font-medium text-[#344054]">
                  WhatsApp del cliente
                </label>
                <input
                  id="hist-wa-phone"
                  type="tel"
                  value={waPhone}
                  onChange={(e) => setWaPhone(e.target.value)}
                  placeholder="Ej. 55 4120 8891"
                  className="mt-1 w-full rounded-lg border border-[#D0D5DD] px-3 py-2 font-mono text-sm"
                />
              </div>

              <a
                href={waUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-3 flex w-full items-center justify-center gap-2 rounded-lg bg-[#16A34A] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#15803D]"
              >
                <MessageCircle className="h-4 w-4" />
                Enviar por WhatsApp
              </a>

              <div className="mt-2.5 grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#D0D5DD] px-3 py-2 text-xs font-semibold text-[#111827] hover:bg-[#F9FAFB]"
                >
                  <Printer className="h-3.5 w-3.5" />
                  Imprimir ({ticketConfig.paperWidth})
                </button>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(waText).then(() => {
                      setCopied(true);
                      setTimeout(() => setCopied(false), 2000);
                    });
                  }}
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#D0D5DD] px-3 py-2 text-xs font-semibold text-[#111827] hover:bg-[#F9FAFB]"
                >
                  {copied ? <Check className="h-3.5 w-3.5 text-[#15803D]" /> : <Share2 className="h-3.5 w-3.5" />}
                  {copied ? 'Copiado' : 'Copiar texto'}
                </button>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
};
