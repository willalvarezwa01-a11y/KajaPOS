import React, { useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  MessageCircle,
  Share2,
  ShoppingBag,
  X,
} from 'lucide-react';
import type { PaymentSettings, Product, Tenant } from '../types/pos';
import {
  buildCatalogShareUrl,
  buildFacebookCatalogCsv,
  buildOrderToPosUrl,
  buildPublicCatalogSnapshot,
  buildWhatsAppUrl,
  withAppBase,
} from '../utils/posMath';

interface ShareCatalogModalProps {
  tenant: Tenant;
  products: Product[];
  settings: PaymentSettings;
  onClose: () => void;
}

export const ShareCatalogModal: React.FC<ShareCatalogModalProps> = ({
  tenant,
  products,
  settings,
  onClose,
}) => {
  const [linkMode, setLinkMode] = useState<'catalog' | 'pos' | 'marketplace'>('catalog');
  const [copied, setCopied] = useState(false);
  const [fbDownloaded, setFbDownloaded] = useState(false);

  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const pathname = typeof window !== 'undefined' ? window.location.pathname : '/';
  const catalogUrl = useMemo(
    () => buildCatalogShareUrl(origin, pathname, tenant.id),
    [origin, pathname, tenant.id]
  );
  const marketplaceUrl = useMemo(() => {
    const cleanOrigin = (origin || '').replace(/\/$/, '');
    const cleanPath = (pathname || '/').replace(/\/(?:index\.html|admin\.html|catalogo\.html)?$/, '');
    return `${cleanOrigin}${cleanPath}/catalogo.html`;
  }, [origin, pathname]);
  const orderToPosUrl = useMemo(
    () => buildOrderToPosUrl(origin, pathname, tenant.id),
    [origin, pathname, tenant.id]
  );
  const activeUrl =
    linkMode === 'pos'
      ? orderToPosUrl
      : linkMode === 'marketplace'
      ? marketplaceUrl
      : catalogUrl;

  const snapshot = useMemo(
    () => buildPublicCatalogSnapshot(tenant, products, settings),
    [tenant, products, settings]
  );

  const copyUrl = () => {
    navigator.clipboard?.writeText(activeUrl).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    });
  };

  const handleDownloadFacebookCsv = () => {
    const csv = buildFacebookCatalogCsv(snapshot, catalogUrl, origin);
    const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `facebook-catalogo-${tenant.id}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    setFbDownloaded(true);
    setTimeout(() => setFbDownloaded(false), 2400);
  };

  const waShareHref = buildWhatsAppUrl(
    '',
    linkMode === 'pos'
      ? `Selecciona tus productos en *${snapshot.businessName}* y tu pedido llegará directo a caja para pagar:\n${orderToPosUrl}`
      : linkMode === 'marketplace'
      ? `Explora el catálogo general de tiendas y encuentra los productos de *${snapshot.businessName}* aquí:\n${marketplaceUrl}`
      : `Mira el catálogo actualizado de *${snapshot.businessName}* (${snapshot.products.length} productos) y haz tu pedido aquí:\n${catalogUrl}`,
    snapshot.whatsappCountryCode
  );
  const fbShareHref = `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(activeUrl)}`;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 overflow-y-auto">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="share-cat-title"
        className="my-auto w-full max-w-lg rounded-2xl border border-[#E4E7EC] bg-white overflow-hidden"
      >
        <div className="flex items-center justify-between border-b border-[#E4E7EC] px-6 py-4">
          <div>
            <h2 id="share-cat-title" className="text-lg font-bold text-[#111827] font-display">
              Compartir tienda en línea
            </h2>
            <p className="text-xs text-[#667085]">
              {snapshot.products.length} productos públicos listos para tus clientes sin iniciar sesión.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar ventana de compartir catálogo"
            className="rounded-lg p-1.5 text-[#667085] hover:bg-[#F2F4F7]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          {/* Mode selector: Public Catalog vs Order-to-POS vs General Marketplace */}
          <div className="grid grid-cols-3 gap-1.5 rounded-xl bg-[#ECEFF3] p-1" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={linkMode === 'catalog'}
              onClick={() => {
                setLinkMode('catalog');
                setCopied(false);
              }}
              className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-2 text-xs font-semibold transition-colors ${
                linkMode === 'catalog'
                  ? 'bg-white text-[#111827]'
                  : 'text-[#475467] hover:text-[#111827]'
              }`}
            >
              <Share2 className="h-3.5 w-3.5 text-[var(--brand-primary)] shrink-0" />
              <span className="truncate">Tu tienda</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={linkMode === 'pos'}
              onClick={() => {
                setLinkMode('pos');
                setCopied(false);
              }}
              className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-2 text-xs font-semibold transition-colors ${
                linkMode === 'pos'
                  ? 'bg-white text-[#111827]'
                  : 'text-[#475467] hover:text-[#111827]'
              }`}
            >
              <ShoppingBag className="h-3.5 w-3.5 text-[var(--brand-primary)] shrink-0" />
              <span className="truncate">Pedido a Caja</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={linkMode === 'marketplace'}
              onClick={() => {
                setLinkMode('marketplace');
                setCopied(false);
              }}
              className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-2 text-xs font-semibold transition-colors ${
                linkMode === 'marketplace'
                  ? 'bg-white text-[#111827]'
                  : 'text-[#475467] hover:text-[#111827]'
              }`}
            >
              <ExternalLink className="h-3.5 w-3.5 text-[var(--brand-primary)] shrink-0" />
              <span className="truncate">Catálogo general</span>
            </button>
          </div>

          {linkMode === 'pos' ? (
            <div className="rounded-xl border border-[var(--brand-soft-border)] bg-[var(--brand-soft)] p-4 space-y-1.5">
              <p className="text-xs font-bold text-[var(--brand-primary)]">
                Enlace de pedido directo a tu Caja
              </p>
              <p className="text-xs text-[#344054] leading-relaxed">
                Tus clientes abren este enlace, escogen lo que llevan, ponen su nombre o mesa y lo
                envían. El pedido aparece al instante en el botón{' '}
                <strong>Pedidos de clientes</strong> dentro de tu <strong>Caja</strong> para cargarlo
                y cobrarlo en un clic.
              </p>
            </div>
          ) : linkMode === 'marketplace' ? (
            <div className="rounded-xl border border-[var(--brand-soft-border)] bg-[var(--brand-soft)] p-4 space-y-1.5">
              <p className="text-xs font-bold text-[var(--brand-primary)]">
                Catálogo general de tiendas (Panel de clientes)
              </p>
              <p className="text-xs text-[#344054] leading-relaxed">
                Muestra todas las tiendas activas juntas con filtro por vendedor y categorías, galería
                de fotos, registro de clientes y carrito con seguimiento de envíos.
              </p>
            </div>
          ) : (
            <div className="overflow-hidden rounded-xl border border-[#E4E7EC] bg-[#F8FAFC]">
              <img
                src="/og-catalogo.jpg"
                alt="Vista previa al compartir en Facebook y WhatsApp"
                className="aspect-video w-full object-cover"
              />
              <div className="p-3.5">
                <p className="text-[11px] uppercase tracking-wider text-[#64748B] truncate">
                  {origin.replace(/^https?:\/\//, '')}
                </p>
                <p className="mt-0.5 text-sm font-bold text-[#111827] truncate">
                  {snapshot.businessName} — Catálogo en línea
                </p>
                <p className="mt-0.5 text-xs text-[#475467] line-clamp-2">{snapshot.tagline}</p>
              </div>
            </div>
          )}

          {/* Share URL copy box */}
          <div>
            <label htmlFor="cat-share-url" className="block text-xs font-medium text-[#344054]">
              {linkMode === 'pos'
                ? 'Enlace para que el cliente elija y te llegue a Caja'
                : linkMode === 'marketplace'
                ? 'Enlace al catálogo general por vendedores y categorías'
                : 'Enlace público de tu tienda'}
            </label>
            <div className="mt-1.5 flex gap-2">
              <input
                id="cat-share-url"
                type="text"
                readOnly
                value={activeUrl}
                className="flex-1 rounded-lg border border-[#D0D5DD] bg-[#F9FAFB] px-3 py-2 font-mono text-xs text-[#111827]"
              />
              <button
                type="button"
                onClick={copyUrl}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--brand-primary)] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[var(--brand-primary-hover)] shrink-0"
              >
                {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                {copied ? 'Copiado' : 'Copiar'}
              </button>
            </div>
          </div>

          {/* Action buttons */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <a
              href={waShareHref}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#15803D] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#166534]"
            >
              <MessageCircle className="h-4 w-4" />
              Enviar por WhatsApp
            </a>
            <a
              href={activeUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-2 rounded-lg border border-[#D0D5DD] px-4 py-2.5 text-xs font-semibold text-[#111827] hover:bg-[#F9FAFB]"
            >
              <ExternalLink className="h-4 w-4" />
              {linkMode === 'pos'
                ? 'Probar enlace de pedido'
                : linkMode === 'marketplace'
                ? 'Abrir catálogo general'
                : 'Abrir tienda'}
            </a>
            <a
              href={fbShareHref}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#1D4ED8] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#1E40AF]"
            >
              <Share2 className="h-4 w-4" />
              Compartir en Facebook
            </a>
            <button
              type="button"
              onClick={handleDownloadFacebookCsv}
              className="inline-flex items-center justify-center gap-2 rounded-lg border border-[#D0D5DD] px-4 py-2.5 text-xs font-semibold text-[#344054] hover:bg-[#F9FAFB]"
            >
              {fbDownloaded ? (
                <Check className="h-4 w-4 text-[#15803D]" />
              ) : (
                <Download className="h-4 w-4" />
              )}
              {fbDownloaded ? 'CSV descargado' : 'CSV para Facebook'}
            </button>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px] text-[#667085]">
            <p className="leading-relaxed">
              No se comparten costos, clientes ni llaves privadas. El enlace siempre abre tu tienda.
            </p>
            <a
              href={withAppBase(`apps.html?negocio=${encodeURIComponent(tenant.id)}`)}
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold text-[var(--brand-primary)] hover:underline whitespace-nowrap shrink-0"
            >
              Instalar como App en celular →
            </a>
          </div>
        </div>
      </div>
    </div>
  );
};
