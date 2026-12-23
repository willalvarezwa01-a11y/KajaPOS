import React from 'react';
import type { CurrencyCode, Sale, TicketCustomization } from '../types/pos';
import {
  formatCurrency,
  formatSaleMethodLabel,
  formatShortDate,
  getBusinessInitials,
  resolveTicketConfig,
} from '../utils/posMath';

interface TicketPreviewProps {
  sale: Sale;
  currency: CurrencyCode;
  ticket?: Partial<TicketCustomization>;
  fallbackBusinessName: string;
  printable?: boolean;
}

export const TicketPreview: React.FC<TicketPreviewProps> = ({
  sale,
  currency,
  ticket,
  fallbackBusinessName,
  printable = false,
}) => {
  const cfg = resolveTicketConfig(fallbackBusinessName, ticket);
  const widthClass = cfg.paperWidth === '58mm' ? 'max-w-[240px]' : 'max-w-[310px]';

  return (
    <div
      id={printable ? 'printable-receipt' : undefined}
      data-paper-width={cfg.paperWidth}
      className={`mx-auto w-full ${widthClass} rounded-lg border border-dashed border-[#D0D5DD] bg-white px-4 py-5 text-[#111827] font-mono text-[11px] leading-relaxed`}
    >
      <div className="text-center">
        {cfg.showLogoInitials && (
          <div className="mx-auto mb-2 flex h-9 w-9 items-center justify-center rounded-lg bg-[#111827] font-display text-sm font-bold text-white tracking-tight">
            {getBusinessInitials(cfg.businessName)}
          </div>
        )}
        <p className="text-sm font-bold text-[#111827] leading-snug">{cfg.businessName}</p>
        {cfg.headerLine.trim() && (
          <p className="mt-0.5 text-[10px] text-[#475467] whitespace-pre-line">{cfg.headerLine}</p>
        )}
        {cfg.contactPhone.trim() && (
          <p className="mt-0.5 text-[10px] text-[#475467]">Tel: {cfg.contactPhone}</p>
        )}
      </div>

      <div className="my-3 border-t border-dashed border-[#98A2B3]" />

      <div className="space-y-0.5 text-[11px]">
        <div className="flex justify-between gap-2">
          <span className="text-[#475467]">Folio</span>
          <span className="font-semibold tabular-nums">{sale.folio}</span>
        </div>
        <div className="flex justify-between gap-2">
          <span className="text-[#475467]">Fecha</span>
          <span className="tabular-nums">{formatShortDate(sale.createdAt)}</span>
        </div>
        {cfg.showCustomer && (
          <div className="flex justify-between gap-2">
            <span className="text-[#475467]">Cliente</span>
            <span className="truncate text-right max-w-[65%]">{sale.customerName}</span>
          </div>
        )}
        {cfg.showCashier && (
          <div className="flex justify-between gap-2">
            <span className="text-[#475467]">Cajero</span>
            <span className="truncate text-right max-w-[65%]">{sale.cashierName}</span>
          </div>
        )}
      </div>

      {cfg.showItemsBreakdown && (
        <>
          <div className="my-3 border-t border-dashed border-[#98A2B3]" />
          <div className="space-y-1.5">
            {sale.items && sale.items.length > 0 ? (
              sale.items.map((item, idx) => (
                <div key={`${item.productId}-${idx}`} className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="leading-snug">{item.name}</p>
                    <p className="text-[10px] text-[#667085] tabular-nums">
                      {item.quantity} x {formatCurrency(item.unitPrice, currency)}
                    </p>
                  </div>
                  <span className="font-medium tabular-nums shrink-0">
                    {formatCurrency(item.lineTotal, currency)}
                  </span>
                </div>
              ))
            ) : (
              <p className="text-[11px] text-[#344054]">{sale.itemsSummary}</p>
            )}
          </div>
        </>
      )}

      <div className="my-3 border-t border-dashed border-[#98A2B3]" />

      <div className="space-y-0.5 tabular-nums">
        {cfg.showTaxBreakdown && (
          <>
            <div className="flex justify-between">
              <span className="text-[#475467]">Subtotal</span>
              <span>{formatCurrency(sale.subtotal, currency)}</span>
            </div>
            {sale.discount > 0 && (
              <div className="flex justify-between">
                <span className="text-[#475467]">Descuento</span>
                <span>-{formatCurrency(sale.discount, currency)}</span>
              </div>
            )}
            {sale.tax > 0 && (
              <div className="flex justify-between">
                <span className="text-[#475467]">IVA</span>
                <span>{formatCurrency(sale.tax, currency)}</span>
              </div>
            )}
          </>
        )}
        <div className="flex justify-between pt-1.5 text-sm font-bold text-[#111827]">
          <span>TOTAL</span>
          <span>{formatCurrency(sale.total, currency)}</span>
        </div>
      </div>

      {cfg.showPaymentMethod && (
        <div className="mt-2 space-y-0.5 border-t border-dashed border-[#D0D5DD] pt-2 text-[10px] text-[#344054] tabular-nums">
          <div className="flex justify-between">
            <span>Método</span>
            <span>{formatSaleMethodLabel(sale.paymentMethod)}</span>
          </div>
          {sale.paymentMethod === 'efectivo' && sale.amountPaid !== undefined && (
            <>
              <div className="flex justify-between">
                <span>Recibido</span>
                <span>{formatCurrency(sale.amountPaid, currency)}</span>
              </div>
              {(sale.changeDue ?? 0) > 0 && (
                <div className="flex justify-between font-semibold text-[#111827]">
                  <span>Cambio</span>
                  <span>{formatCurrency(sale.changeDue ?? 0, currency)}</span>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {cfg.showThankYou && cfg.footerMessage.trim() && (
        <>
          <div className="my-3 border-t border-dashed border-[#98A2B3]" />
          <p className="text-center text-[10px] text-[#475467] whitespace-pre-line">
            {cfg.footerMessage}
          </p>
        </>
      )}

      <p className="mt-3 text-center text-[9px] text-[#98A2B3]">
        Formato térmico {cfg.paperWidth}
      </p>
    </div>
  );
};
