import React, { useState } from 'react';
import type { CurrencyCode, PosBranding, Sale, TicketCustomization } from '../types/pos';
import {
  formatCurrency,
  formatSaleMethodLabel,
  formatShortDate,
  getBusinessInitials,
  getShippingStatusMeta,
  resolveBrandingConfig,
  resolveTicketConfig,
} from '../utils/posMath';

interface TicketPreviewProps {
  sale: Sale;
  currency: CurrencyCode;
  ticket?: Partial<TicketCustomization>;
  branding?: Partial<PosBranding>;
  fallbackBusinessName: string;
  printable?: boolean;
}

export const TicketPreview: React.FC<TicketPreviewProps> = ({
  sale,
  currency,
  ticket,
  branding,
  fallbackBusinessName,
  printable = false,
}) => {
  const cfg = resolveTicketConfig(fallbackBusinessName, ticket);
  const brand = resolveBrandingConfig(fallbackBusinessName, branding, ticket);
  const [brokenLogo, setBrokenLogo] = useState(false);
  const widthClass = cfg.paperWidth === '58mm' ? 'max-w-[240px]' : 'max-w-[310px]';
  const showLogoImage =
    cfg.showLogoInitials && brand.showLogoInTicket && Boolean(brand.logoUrl) && !brokenLogo;

  return (
    <div
      id={printable ? 'printable-receipt' : undefined}
      data-paper-width={cfg.paperWidth}
      className={`mx-auto w-full ${widthClass} rounded-lg border border-dashed border-[#D0D5DD] bg-white px-4 py-5 text-[#111827] font-mono text-[11px] leading-relaxed`}
    >
      <div className="text-center">
        {showLogoImage ? (
          <img
            src={brand.logoUrl}
            alt={`Logo de ${cfg.businessName}`}
            referrerPolicy="no-referrer"
            onError={() => setBrokenLogo(true)}
            className="mx-auto mb-2 max-h-14 max-w-[140px] object-contain"
          />
        ) : cfg.showLogoInitials ? (
          <div
            style={{ backgroundColor: brand.primaryColor }}
            className="mx-auto mb-2 flex h-9 w-9 items-center justify-center rounded-lg font-display text-sm font-bold text-white tracking-tight"
          >
            {getBusinessInitials(cfg.businessName)}
          </div>
        ) : null}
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
              sale.items.map((item, idx) => {
                const hasOffer =
                  item.originalUnitPrice !== undefined && item.originalUnitPrice > item.unitPrice;
                return (
                  <div key={`${item.productId}-${idx}`} className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="leading-snug font-medium">{item.name}</p>
                      {item.description?.trim() && (
                        <p className="text-[9.5px] leading-snug text-[#475467] whitespace-pre-line break-words">
                          {item.description.trim()}
                        </p>
                      )}
                      <p className="text-[10px] text-[#667085] tabular-nums">
                        {item.quantity} x {formatCurrency(item.unitPrice, currency)}
                        {hasOffer && (
                          <span className="ml-1 text-[#C2410C]">
                            ({item.offerLabel || 'Oferta'} · antes{' '}
                            <span className="line-through">
                              {formatCurrency(item.originalUnitPrice!, currency)}
                            </span>
                            )
                          </span>
                        )}
                      </p>
                    </div>
                    <span className="font-medium tabular-nums shrink-0">
                      {formatCurrency(item.lineTotal, currency)}
                    </span>
                  </div>
                );
              })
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

      {sale.fulfillmentType === 'pedido' && (
        <div className="mt-2 space-y-0.5 border-t border-dashed border-[#D0D5DD] pt-2 text-[10px] text-[#344054]">
          <div className="flex justify-between gap-2">
            <span>Entrega</span>
            <span className="font-semibold">Por pedido</span>
          </div>
          <div className="flex justify-between gap-2">
            <span>Estado envío</span>
            <span className="font-semibold">{getShippingStatusMeta(sale.shippingStatus).label}</span>
          </div>
          {sale.shippingCarrier?.trim() && (
            <div className="flex justify-between gap-2">
              <span>Paquetería</span>
              <span className="truncate max-w-[60%] text-right">{sale.shippingCarrier}</span>
            </div>
          )}
          {sale.trackingNumber?.trim() && (
            <div className="flex justify-between gap-2">
              <span>Guía</span>
              <span className="truncate max-w-[60%] text-right">{sale.trackingNumber}</span>
            </div>
          )}
          {sale.estimatedDelivery?.trim() && (
            <div className="flex justify-between gap-2">
              <span>Entrega est.</span>
              <span className="truncate max-w-[60%] text-right">{sale.estimatedDelivery}</span>
            </div>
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
