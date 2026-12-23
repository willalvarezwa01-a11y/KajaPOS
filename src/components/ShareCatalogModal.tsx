import React, { useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  MessageCircle,
  Share2,
  X,
} from 'lucide-react';
import type { PaymentSettings, Product, Tenant } from '../types/pos';
import {
  buildCatalogShareUrl,
  buildFacebookCatalogCsv,
  buildPublicCatalogSnapshot,
  buildWhatsAppUrl,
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
  const [copied, setCopied] = useState(false);
  const [fbDownloaded, setFbDownloaded] = useState(false);

  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const pathname = typeof window !== 'undefined' ? window.location.pathname : '/';
  const catalogUrl = useMemo(
    () => buildCatalogShareUrl(origin, pathname, tenant.id),
    [origin, pathname, tenant.id]
  );
  const snapshot = useMemo(
    () => buildPublicCatalogSnapshot(tenant, products, settings),
    [tenant, products, settings]
  );

  const copyUrl = () => {
    navigator.clipboard?.writeText(catalogUrl).then(() => {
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
    `Mira el catálogo actualizado de *${snapshot.businessName}* (${snapshot.products.length} productos) y haz tu pedido aquí:\n${catalogUrl}`,
    snapshot.whatsappCountryCode
  );
  const fbShareHref = `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(catalogUrl)}`;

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
              Compartir catálogo en línea
            </h2>
            <p className="text-xs text-[#667085]">
              Tus clientes verán {snapshot.products.length} productos públicos sin iniciar sesión.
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
          {/* Social preview card mockup */}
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

          {/* Share URL copy box */}
          <div>
            <label htmlFor="cat-share-url" className="block text-xs font-medium text-[#344054]">
              Enlace para clientes
            </label>
            <div className="mt-1.5 flex gap-2">
              <input
                id="cat-share-url"
                type="text"
                readOnly
                value={catalogUrl}
                className="flex-1 rounded-lg border border-[#D0D5DD] bg-[#F9FAFB] px-3 py-2 font-mono text-xs text-[#111827]"
              />
              <button
                type="button"
                onClick={copyUrl}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F766E] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#0D645E] shrink-0"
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
              href={fbShareHref}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#1D4ED8] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#1E40AF]"
            >
              <Share2 className="h-4 w-4" />
              Compartir en Facebook
            </a>
            <a
              href={catalogUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-2 rounded-lg border border-[#D0D5DD] px-4 py-2.5 text-xs font-semibold text-[#344054] hover:bg-[#F9FAFB]"
            >
              <ExternalLink className="h-4 w-4" />
              Abrir catálogo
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

          <p className="text-[11px] text-[#667085] leading-relaxed">
            No se comparten costos, clientes ni llaves privadas. El CSV incluye el formato oficial
            de <strong>Meta Commerce Manager</strong> para subir tus productos a Facebook e Instagram.
          </p>
        </div>
      </div>
    </div>
  );
};
