import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  ExternalLink,
  MessageCircle,
  Minus,
  Plus,
  Search,
  Share2,
  ShoppingBag,
  Store,
  Trash2,
  X,
} from 'lucide-react';
import type { PublicCatalog, PublicCatalogProduct, Tenant, TenantDatabase } from '../types/pos';
import { SEED_DATABASES, SEED_TENANTS } from '../data/seedData';
import {
  buildPublicCatalogSnapshot,
  buildWhatsAppUrl,
  formatCatalogOrderWhatsApp,
  formatCatalogProductInquiryWhatsApp,
  formatCurrency,
  getBusinessInitials,
  roundMoney,
} from '../utils/posMath';
import { fetchPublicCatalogCloud } from '../lib/firestoreStore';

const STORAGE_KEY_TENANTS = 'kajapos_tenants_v2';
const STORAGE_KEY_DBS = 'kajapos_dbs_v2';

function loadLocal<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

interface BagItem {
  product: PublicCatalogProduct;
  quantity: number;
}

export function CatalogApp() {
  const [catalog, setCatalog] = useState<PublicCatalog | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('Todos');
  const [bag, setBag] = useState<BagItem[]>([]);
  const [bagOpen, setBagOpen] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState<PublicCatalogProduct | null>(null);
  const [customerName, setCustomerName] = useState('');
  const [deliveryNote, setDeliveryNote] = useState('');
  const [copiedLink, setCopiedLink] = useState(false);

  const requestedTenantId = useMemo(() => {
    if (typeof window === 'undefined') return '';
    return new URLSearchParams(window.location.search).get('negocio')?.trim() || '';
  }, []);

  // Load public catalog from Cloud Firestore first, then fall back to local demo data
  useEffect(() => {
    let active = true;
    const resolveCatalog = async () => {
      setLoading(true);
      setNotFound(false);

      const targetId = requestedTenantId || SEED_TENANTS[0].id;

      // 1) Try Cloud Firestore sanitized public snapshot
      if (requestedTenantId) {
        const cloudCatalog = await fetchPublicCatalogCloud(requestedTenantId);
        if (!active) return;
        if (cloudCatalog) {
          if (!cloudCatalog.enabled) {
            setCatalog(cloudCatalog);
            setLoading(false);
            return;
          }
          setCatalog(cloudCatalog);
          setLoading(false);
          return;
        }
      }

      // 2) Fallback to localStorage / seeded demo catalog
      const tenants = loadLocal<Tenant[]>(STORAGE_KEY_TENANTS, SEED_TENANTS);
      const dbs = loadLocal<Record<string, TenantDatabase>>(STORAGE_KEY_DBS, SEED_DATABASES);
      const hitTenant =
        tenants.find((t) => t.id === targetId) || (!requestedTenantId ? tenants[0] : undefined);

      if (!hitTenant) {
        if (active) {
          setCatalog(null);
          setNotFound(true);
          setLoading(false);
        }
        return;
      }

      const db = dbs[hitTenant.id];
      const snapshot = buildPublicCatalogSnapshot(
        hitTenant,
        db?.products || [],
        db?.settings
      );
      if (active) {
        setCatalog(snapshot);
        setLoading(false);
      }
    };

    resolveCatalog().catch(() => {
      if (active) {
        setNotFound(true);
        setLoading(false);
      }
    });

    return () => {
      active = false;
    };
  }, [requestedTenantId]);

  // Update dynamic page title, OpenGraph runtime tags & Schema.org JSON-LD for browser/crawlers
  useEffect(() => {
    if (!catalog) return;
    const title = `${catalog.businessName} — Catálogo en línea`;
    document.title = title;

    const setMeta = (selector: string, content: string) => {
      const el = document.querySelector(selector);
      if (el) el.setAttribute('content', content);
    };
    const desc = `${catalog.tagline}. Explora ${catalog.products.length} productos disponibles y pide directo por WhatsApp.`;
    setMeta('meta[name="description"]', desc);
    setMeta('meta[property="og:title"]', title);
    setMeta('meta[property="og:description"]', desc);
    setMeta('meta[name="twitter:title"]', title);
    setMeta('meta[name="twitter:description"]', desc);

    const scriptId = 'catalog-jsonld';
    let scriptEl = document.getElementById(scriptId) as HTMLScriptElement | null;
    if (!scriptEl) {
      scriptEl = document.createElement('script');
      scriptEl.id = scriptId;
      scriptEl.type = 'application/ld+json';
      document.head.appendChild(scriptEl);
    }
    scriptEl.textContent = JSON.stringify({
      '@context': 'https://schema.org',
      '@type': 'Store',
      name: catalog.businessName,
      description: desc,
      url: window.location.href,
      telephone: catalog.contactPhone || undefined,
      hasOfferCatalog: {
        '@type': 'OfferCatalog',
        name: `Catálogo ${catalog.businessName}`,
        itemListElement: catalog.products.slice(0, 25).map((p) => ({
          '@type': 'Offer',
          availability:
            p.stock > 0 ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock',
          price: p.price.toFixed(2),
          priceCurrency: catalog.currency,
          itemOffered: {
            '@type': 'Product',
            name: p.name,
            sku: p.sku,
            category: p.category,
          },
        })),
      },
    });
  }, [catalog]);

  const categories = useMemo(() => {
    if (!catalog) return ['Todos'];
    const set = new Set(catalog.products.map((p) => p.category || 'General'));
    return ['Todos', ...Array.from(set).sort()];
  }, [catalog]);

  const filteredProducts = useMemo(() => {
    if (!catalog) return [];
    const q = search.trim().toLowerCase();
    return catalog.products.filter((p) => {
      const catOk = category === 'Todos' || p.category === category;
      const qOk =
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q);
      return catOk && qOk;
    });
  }, [catalog, search, category]);

  const bagQtyFor = (productId: string) =>
    bag.find((i) => i.product.id === productId)?.quantity || 0;

  const bagCount = useMemo(() => bag.reduce((s, i) => s + i.quantity, 0), [bag]);
  const bagTotal = useMemo(
    () => roundMoney(bag.reduce((s, i) => s + i.product.price * i.quantity, 0)),
    [bag]
  );

  const addToBag = (product: PublicCatalogProduct) => {
    if (product.stock <= 0) return;
    setBag((prev) => {
      const existing = prev.find((i) => i.product.id === product.id);
      if (existing) {
        if (existing.quantity >= product.stock) return prev;
        return prev.map((i) =>
          i.product.id === product.id ? { ...i, quantity: i.quantity + 1 } : i
        );
      }
      return [...prev, { product, quantity: 1 }];
    });
  };

  const updateBagQty = (productId: string, delta: number) => {
    setBag((prev) =>
      prev
        .map((i) => {
          if (i.product.id !== productId) return i;
          const next = i.quantity + delta;
          if (next <= 0) return null;
          return { ...i, quantity: Math.min(next, i.product.stock) };
        })
        .filter((i): i is BagItem => i !== null)
    );
  };

  const currentUrl = typeof window !== 'undefined' ? window.location.href : '';

  const copyCatalogLink = () => {
    if (!currentUrl) return;
    navigator.clipboard?.writeText(currentUrl).then(() => {
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 1800);
    });
  };

  const orderHref = catalog
    ? buildWhatsAppUrl(
        catalog.contactPhone,
        formatCatalogOrderWhatsApp(catalog, bag, customerName, deliveryNote),
        catalog.whatsappCountryCode
      )
    : '#';

  const contactHref = catalog
    ? buildWhatsAppUrl(
        catalog.contactPhone,
        `Hola *${catalog.businessName}*, vi tu catálogo en línea y tengo una consulta.`,
        catalog.whatsappCountryCode
      )
    : '#';

  const fbShareHref = `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(currentUrl)}`;

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F6F7F9] flex items-center justify-center p-6">
        <p className="text-sm font-medium text-[#667085]">Cargando catálogo...</p>
      </div>
    );
  }

  if (notFound || !catalog) {
    return (
      <div className="min-h-screen bg-[#F6F7F9] flex items-center justify-center p-6">
        <div className="w-full max-w-md rounded-2xl border border-[#E4E7EC] bg-white p-8 text-center space-y-3">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-[#F2F4F7] text-[#667085]">
            <Store className="h-6 w-6" />
          </div>
          <h1 className="text-lg font-bold text-[#111827] font-display">
            Catálogo no encontrado
          </h1>
          <p className="text-sm text-[#475467]">
            Verifica el enlace que te compartieron o solicita al negocio su liga actualizada.
          </p>
          <a
            href="/"
            className="inline-flex items-center justify-center rounded-lg bg-[#0F766E] px-4 py-2 text-sm font-semibold text-white hover:bg-[#0D645E]"
          >
            Ir al inicio
          </a>
        </div>
      </div>
    );
  }

  if (!catalog.enabled) {
    return (
      <div className="min-h-screen bg-[#F6F7F9] flex items-center justify-center p-6">
        <div className="w-full max-w-md rounded-2xl border border-[#E4E7EC] bg-white p-8 text-center space-y-3">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-[#FEF2F2] text-[#B91C1C]">
            <Store className="h-6 w-6" />
          </div>
          <h1 className="text-lg font-bold text-[#111827] font-display">
            {catalog.businessName}
          </h1>
          <p className="text-sm text-[#475467]">
            Este catálogo en línea está pausado temporalmente.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F6F7F9] flex flex-col">
      {/* Storefront Header */}
      <header className="sticky top-0 z-30 border-b border-[#E4E7EC] bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 sm:px-6 py-3.5">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#0F766E] text-sm font-bold text-white font-display shrink-0">
              {getBusinessInitials(catalog.businessName)}
            </div>
            <div className="min-w-0">
              <h1 className="text-base sm:text-lg font-bold tracking-tight text-[#111827] font-display truncate">
                {catalog.businessName}
              </h1>
              <p className="text-[11px] text-[#667085] truncate">{catalog.tagline}</p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <a
              href={contactHref}
              target="_blank"
              rel="noopener noreferrer"
              className="hidden sm:inline-flex items-center gap-1.5 rounded-lg border border-[#D0D5DD] px-3 py-2 text-xs font-semibold text-[#15803D] hover:bg-[#F0FDF4] whitespace-nowrap"
            >
              <MessageCircle className="h-4 w-4" />
              WhatsApp
            </a>
            <button
              type="button"
              onClick={copyCatalogLink}
              title="Copiar enlace del catálogo"
              aria-label="Copiar enlace del catálogo"
              className="rounded-lg border border-[#D0D5DD] p-2 text-[#344054] hover:bg-[#F9FAFB]"
            >
              {copiedLink ? (
                <Check className="h-4 w-4 text-[#15803D]" />
              ) : (
                <Share2 className="h-4 w-4" />
              )}
            </button>
            <button
              type="button"
              onClick={() => setBagOpen(true)}
              aria-label={`Abrir pedido (${bagCount} artículos)`}
              className="relative inline-flex items-center gap-1.5 rounded-lg bg-[#0F766E] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#0D645E] whitespace-nowrap"
            >
              <ShoppingBag className="h-4 w-4" />
              <span>Pedido</span>
              {bagCount > 0 && (
                <span className="ml-0.5 inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-white px-1 text-[11px] font-bold text-[#0F766E] font-mono">
                  {bagCount}
                </span>
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Hero banner */}
      <section className="mx-auto w-full max-w-6xl px-4 sm:px-6 pt-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-2xl border border-[#E4E7EC] bg-white p-4 sm:p-5">
          <div className="space-y-1">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#0F766E]">
              Catálogo en línea · {catalog.products.length} productos
            </p>
            <p className="text-sm text-[#475467]">
              Elige tus productos, arma tu lista y envíanos tu pedido directo por WhatsApp.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <a
              href={fbShareHref}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#D0D5DD] px-3 py-2 text-xs font-semibold text-[#1D4ED8] hover:bg-[#EFF6FF] whitespace-nowrap"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              Compartir en Facebook
            </a>
          </div>
        </div>
      </section>

      {/* Search & Categories */}
      <main className="flex-1 mx-auto w-full max-w-6xl px-4 sm:px-6 py-6 space-y-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="relative w-full md:max-w-sm">
            <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[#98A2B3]" />
            <input
              type="search"
              aria-label="Buscar producto"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar producto o categoría..."
              className="w-full rounded-lg border border-[#D0D5DD] bg-white py-2.5 pl-9 pr-3 text-sm focus:border-[#0F766E] focus:outline-none"
            />
          </div>

          <div
            role="tablist"
            aria-label="Categorías"
            className="flex flex-wrap items-center gap-1.5"
          >
            {categories.map((cat) => {
              const active = category === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setCategory(cat)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors ${
                    active
                      ? 'bg-[#0F766E] text-white'
                      : 'border border-[#E4E7EC] bg-white text-[#475467] hover:bg-[#F9FAFB]'
                  }`}
                >
                  {cat}
                </button>
              );
            })}
          </div>
        </div>

        {/* Product Grid */}
        {filteredProducts.length === 0 ? (
          <div className="rounded-xl border border-[#E4E7EC] bg-white px-6 py-12 text-center">
            <p className="text-sm font-medium text-[#475467]">
              No encontramos productos con ese filtro.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4">
            {filteredProducts.map((p) => {
              const qty = bagQtyFor(p.id);
              const outOfStock = p.stock <= 0;
              return (
                <article
                  id={`producto-${p.id}`}
                  key={p.id}
                  className="flex flex-col overflow-hidden rounded-xl border border-[#E4E7EC] bg-white transition-shadow hover:shadow-sm"
                >
                  <button
                    type="button"
                    onClick={() => setSelectedProduct(p)}
                    className="relative aspect-square w-full overflow-hidden bg-[#F2F4F7] text-left"
                  >
                    {p.imageUrl ? (
                      <img
                        src={p.imageUrl}
                        alt={p.name}
                        loading="lazy"
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-full w-full flex-col items-center justify-center bg-[#F8FAFC] p-3 text-center">
                        <span className="font-mono text-sm font-bold text-[#94A3B8]">
                          {p.sku || getBusinessInitials(p.name)}
                        </span>
                        <span className="mt-1 text-[11px] text-[#64748B]">{p.category}</span>
                      </div>
                    )}
                    {outOfStock && (
                      <span className="absolute left-2 top-2 rounded-md bg-[#111827]/85 px-2 py-0.5 text-[10px] font-semibold text-white">
                        Agotado
                      </span>
                    )}
                  </button>

                  <div className="flex flex-1 flex-col p-3 sm:p-4">
                    <p className="text-[11px] text-[#667085] truncate">{p.category}</p>
                    <button
                      type="button"
                      onClick={() => setSelectedProduct(p)}
                      className="mt-0.5 text-left text-sm font-semibold text-[#111827] hover:text-[#0F766E] line-clamp-2"
                    >
                      {p.name}
                    </button>

                    <div className="mt-auto pt-3 space-y-2.5">
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="font-mono text-base font-bold tabular-nums text-[#111827]">
                          {formatCurrency(p.price, catalog.currency)}
                        </span>
                        <span
                          className={`text-[11px] font-medium ${
                            outOfStock
                              ? 'text-[#B91C1C]'
                              : p.stock <= 5
                              ? 'text-[#B45309]'
                              : 'text-[#15803D]'
                          }`}
                        >
                          {outOfStock ? 'Sin stock' : `${p.stock} disp.`}
                        </span>
                      </div>

                      {qty === 0 ? (
                        <button
                          type="button"
                          disabled={outOfStock}
                          onClick={() => addToBag(p)}
                          className="w-full rounded-lg bg-[#0F766E] py-2 text-xs font-semibold text-white hover:bg-[#0D645E] disabled:bg-[#E4E7EC] disabled:text-[#98A2B3]"
                        >
                          {outOfStock ? 'Agotado' : 'Agregar'}
                        </button>
                      ) : (
                        <div className="flex items-center justify-between rounded-lg border border-[#0F766E] bg-[#F0FDFA] px-1.5 py-1">
                          <button
                            type="button"
                            aria-label={`Quitar uno de ${p.name}`}
                            onClick={() => updateBagQty(p.id, -1)}
                            className="rounded-md p-1 text-[#0F766E] hover:bg-white"
                          >
                            <Minus className="h-3.5 w-3.5" />
                          </button>
                          <span className="font-mono text-xs font-bold text-[#0F766E]">{qty}</span>
                          <button
                            type="button"
                            aria-label={`Agregar otro ${p.name}`}
                            disabled={qty >= p.stock}
                            onClick={() => updateBagQty(p.id, 1)}
                            className="rounded-md p-1 text-[#0F766E] hover:bg-white disabled:opacity-40"
                          >
                            <Plus className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </main>

      {/* Footer */}
      <footer className="border-t border-[#E4E7EC] bg-white px-4 py-5 text-center text-xs text-[#667085]">
        <p className="font-medium text-[#344054]">{catalog.businessName}</p>
        <p className="mt-1">
          Catálogo digital creado con <a href="/" className="text-[#0F766E] hover:underline font-medium">KajaPOS</a>
        </p>
      </footer>

      {/* Floating mobile bag button when items selected */}
      {bagCount > 0 && !bagOpen && (
        <div className="fixed bottom-4 inset-x-4 z-30 flex justify-center sm:hidden">
          <button
            type="button"
            onClick={() => setBagOpen(true)}
            className="flex w-full max-w-sm items-center justify-between rounded-xl bg-[#0F766E] px-5 py-3 text-sm font-semibold text-white shadow-lg"
          >
            <span className="inline-flex items-center gap-2">
              <ShoppingBag className="h-4 w-4" />
              Ver pedido ({bagCount})
            </span>
            <span className="font-mono tabular-nums">
              {formatCurrency(bagTotal, catalog.currency)}
            </span>
          </button>
        </div>
      )}

      {/* Product Detail Modal */}
      {selectedProduct && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 overflow-y-auto">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="prod-detail-title"
            className="my-auto w-full max-w-md overflow-hidden rounded-2xl border border-[#E4E7EC] bg-white"
          >
            <div className="relative aspect-square w-full bg-[#F2F4F7]">
              {selectedProduct.imageUrl ? (
                <img
                  src={selectedProduct.imageUrl}
                  alt={selectedProduct.name}
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center font-mono text-xl font-bold text-[#94A3B8]">
                  {selectedProduct.sku}
                </div>
              )}
              <button
                type="button"
                onClick={() => setSelectedProduct(null)}
                aria-label="Cerrar detalle de producto"
                className="absolute right-3 top-3 rounded-full bg-white/95 p-2 text-[#111827] shadow-sm hover:bg-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="p-5 space-y-4">
              <div>
                <p className="text-xs text-[#667085]">
                  {selectedProduct.category} · SKU {selectedProduct.sku}
                </p>
                <h2
                  id="prod-detail-title"
                  className="mt-1 text-lg font-bold text-[#111827] font-display"
                >
                  {selectedProduct.name}
                </h2>
                <p className="mt-2 font-mono text-2xl font-bold text-[#0F766E] tabular-nums">
                  {formatCurrency(selectedProduct.price, catalog.currency)}
                </p>
                <p className="mt-1 text-xs text-[#475467]">
                  {selectedProduct.stock > 0
                    ? `${selectedProduct.stock} unidades disponibles`
                    : 'Producto agotado por el momento'}
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  disabled={selectedProduct.stock <= 0}
                  onClick={() => {
                    addToBag(selectedProduct);
                    setSelectedProduct(null);
                    setBagOpen(true);
                  }}
                  className="rounded-lg bg-[#0F766E] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#0D645E] disabled:bg-[#E4E7EC] disabled:text-[#98A2B3]"
                >
                  Agregar al pedido
                </button>
                <a
                  href={buildWhatsAppUrl(
                    catalog.contactPhone,
                    formatCatalogProductInquiryWhatsApp(catalog, selectedProduct),
                    catalog.whatsappCountryCode
                  )}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#D0D5DD] px-4 py-2.5 text-sm font-semibold text-[#15803D] hover:bg-[#F0FDF4]"
                >
                  <MessageCircle className="h-4 w-4" />
                  Preguntar
                </a>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Shopping Bag Drawer */}
      {bagOpen && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/45">
          <button
            type="button"
            aria-label="Cerrar fondo de pedido"
            onClick={() => setBagOpen(false)}
            className="flex-1"
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="bag-title"
            className="flex h-full w-full max-w-md flex-col bg-white border-l border-[#E4E7EC]"
          >
            <div className="flex items-center justify-between border-b border-[#E4E7EC] px-5 py-4">
              <h2 id="bag-title" className="text-lg font-bold text-[#111827] font-display">
                Tu pedido ({bagCount})
              </h2>
              <button
                type="button"
                onClick={() => setBagOpen(false)}
                aria-label="Cerrar pedido"
                className="rounded-lg p-1.5 text-[#667085] hover:bg-[#F2F4F7]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              {bag.length === 0 ? (
                <div className="py-12 text-center space-y-2">
                  <ShoppingBag className="mx-auto h-8 w-8 text-[#98A2B3]" />
                  <p className="text-sm font-medium text-[#475467]">
                    Aún no agregas productos a tu pedido.
                  </p>
                </div>
              ) : (
                <>
                  <ul className="divide-y divide-[#E4E7EC] rounded-xl border border-[#E4E7EC]">
                    {bag.map(({ product, quantity }) => (
                      <li key={product.id} className="flex items-center justify-between gap-3 p-3">
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-semibold text-[#111827] truncate">
                            {product.name}
                          </p>
                          <p className="text-xs font-mono text-[#667085]">
                            {formatCurrency(product.price, catalog.currency)} c/u
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => updateBagQty(product.id, -1)}
                            className="rounded border border-[#D0D5DD] p-1 text-[#344054]"
                          >
                            <Minus className="h-3 w-3" />
                          </button>
                          <span className="w-6 text-center font-mono text-xs font-semibold">
                            {quantity}
                          </span>
                          <button
                            type="button"
                            disabled={quantity >= product.stock}
                            onClick={() => updateBagQty(product.id, 1)}
                            className="rounded border border-[#D0D5DD] p-1 text-[#344054] disabled:opacity-40"
                          >
                            <Plus className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            aria-label={`Eliminar ${product.name}`}
                            onClick={() =>
                              setBag((prev) => prev.filter((i) => i.product.id !== product.id))
                            }
                            className="ml-1 rounded p-1 text-[#98A2B3] hover:text-[#B91C1C]"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </li>
                    ))}
                  </ul>

                  <div className="space-y-3 pt-2">
                    <div>
                      <label htmlFor="bag-name" className="block text-xs font-medium text-[#344054]">
                        Tu nombre (opcional)
                      </label>
                      <input
                        id="bag-name"
                        type="text"
                        value={customerName}
                        onChange={(e) => setCustomerName(e.target.value)}
                        placeholder="Ej. Laura Gómez"
                        className="mt-1 w-full rounded-lg border border-[#D0D5DD] px-3 py-2 text-sm focus:border-[#0F766E] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label htmlFor="bag-note" className="block text-xs font-medium text-[#344054]">
                        Entrega o nota (opcional)
                      </label>
                      <textarea
                        id="bag-note"
                        rows={2}
                        value={deliveryNote}
                        onChange={(e) => setDeliveryNote(e.target.value)}
                        placeholder="Ej. Paso a recoger hoy o envío a domicilio..."
                        className="mt-1 w-full rounded-lg border border-[#D0D5DD] px-3 py-2 text-sm focus:border-[#0F766E] focus:outline-none"
                      />
                    </div>
                  </div>
                </>
              )}
            </div>

            {bag.length > 0 && (
              <div className="border-t border-[#E4E7EC] p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-medium text-[#475467]">Total estimado</span>
                  <span className="font-mono text-xl font-bold tabular-nums text-[#111827]">
                    {formatCurrency(bagTotal, catalog.currency)}
                  </span>
                </div>
                <a
                  href={orderHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#15803D] px-4 py-3 text-sm font-semibold text-white hover:bg-[#166534]"
                >
                  <MessageCircle className="h-4 w-4" />
                  Enviar pedido por WhatsApp
                </a>
                {catalog.mercadoPagoLink && (
                  <a
                    href={catalog.mercadoPagoLink}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex w-full items-center justify-center gap-2 rounded-lg border border-[#D0D5DD] px-4 py-2 text-xs font-semibold text-[#344054] hover:bg-[#F9FAFB]"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    Ver liga de pago Mercado Pago
                  </a>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
