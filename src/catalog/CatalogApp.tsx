import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Bell,
  Building2,
  Camera,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Copy,
  CreditCard,
  ExternalLink,
  Heart,
  ImagePlus,
  LogOut,
  MapPin,
  MessageCircle,
  Minus,
  Package,
  Plus,
  RefreshCw,
  Search,
  Share2,
  ShieldCheck,
  ShoppingBag,
  Store,
  Tag,
  Trash2,
  Truck,
  User,
  X,
} from 'lucide-react';
import type {
  OrderDeliveryMethod,
  OrderPaymentPreference,
  PendingOrder,
  PublicCatalog,
  PublicCatalogProduct,
  StoreCustomerAccount,
  StoreOrderTracking,
  Tenant,
  TenantDatabase,
} from '../types/pos';
import { SEED_DATABASES, SEED_TENANTS } from '../data/seedData';
import {
  buildBrandCssVars,
  buildCatalogShareUrl,
  buildPublicCatalogSnapshot,
  buildTrackingSignature,
  buildWhatsAppUrl,
  detectTrackingStatusChanges,
  evaluateLicenseStatus,
  formatCatalogOrderWhatsApp,
  formatCatalogProductInquiryWhatsApp,
  formatCurrency,
  formatProductTaxBadge,
  formatShortDate,
  getBrandCornerClasses,
  getBusinessInitials,
  getEffectiveUnitPrice,
  getOfferDiscountPercent,
  getProductImages,
  getShippingStatusMeta,
  isProductOfferActive,
  resolveBrandingConfig,
  resolveNotificationDeepLink,
  roundMoney,
} from '../utils/posMath';
import {
  getBrowserNotificationPermission,
  playSoftNotificationChime,
  requestBrowserNotificationPermission,
  sendBrowserNotification,
} from '../utils/notifyUtils';
import { PWAInstallButton } from '../components/PWAInstallButton';
import { AppUpdateModal } from '../components/AppUpdateModal';
import { useAppUpdater } from '../hooks/useAppUpdater';
import {
  createPendingOrderCloud,
  fetchAllPublicCatalogsCloud,
  fetchMarketplaceOrderTrackings,
  fetchPublicCatalogCloud,
  loadActiveShopperSession,
  loginStoreCustomerAccount,
  registerStoreCustomerAccount,
  saveActiveShopperSession,
  saveLocalPendingOrder,
  updateStoreCustomerProfile,
} from '../lib/firestoreStore';
import { compressImageToDataUrl } from '../utils/imageUtils';

const STORAGE_KEY_TENANTS = 'kajapos_tenants_v2';
const STORAGE_KEY_DBS = 'kajapos_dbs_v2';
const STORAGE_KEY_GUEST_ORDERS_META = 'kajapos_guest_orders_meta_v1';
const STORAGE_KEY_GUEST_FAVORITES = 'kajapos_guest_favorites_v2';
const STORAGE_KEY_SEEN_ORDER_SIGS = 'kajapos_seen_order_statuses_v1';

function loadLocal<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

interface GuestOrderRef {
  tenantId: string;
  orderId: string;
  sellerName: string;
}

interface MarketplaceProductEntry {
  seller: PublicCatalog;
  product: PublicCatalogProduct;
}

interface BagItem {
  seller: PublicCatalog;
  product: PublicCatalogProduct;
  quantity: number;
}

function bagItemKey(sellerId: string, productId: string): string {
  return `${sellerId}::${productId}`;
}

export function CatalogApp() {
  const [catalogs, setCatalogs] = useState<PublicCatalog[]>([]);
  const [activeSellerId, setActiveSellerId] = useState<string>('ALL');
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('Todos');
  const [onlyFavorites, setOnlyFavorites] = useState(false);

  const [bag, setBag] = useState<BagItem[]>([]);
  const [bagOpen, setBagOpen] = useState(false);
  const [bagStep, setBagStep] = useState<'cart' | 'checkout' | 'done'>('cart');

  // Product detail modal + gallery index
  const [selectedEntry, setSelectedEntry] = useState<MarketplaceProductEntry | null>(null);
  const [detailPhotoIdx, setDetailPhotoIdx] = useState(0);
  const [detailQty, setDetailQty] = useState(1);

  // Customer account state
  const [shopper, setShopper] = useState<StoreCustomerAccount | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authTab, setAuthTab] = useState<'login' | 'register'>('login');
  const [authName, setAuthName] = useState('');
  const [authPhone, setAuthPhone] = useState('');
  const [authEmail, setAuthEmail] = useState('');
  const [authAddress, setAuthAddress] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [profileOpen, setProfileOpen] = useState(false);
  const [profileName, setProfileName] = useState('');
  const [profileEmail, setProfileEmail] = useState('');
  const [profileAddress, setProfileAddress] = useState('');
  const [profileSaved, setProfileSaved] = useState(false);

  // Checkout state
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [deliveryMethod, setDeliveryMethod] = useState<OrderDeliveryMethod>('tienda');
  const [shippingAddress, setShippingAddress] = useState('');
  const [paymentPreference, setPaymentPreference] = useState<OrderPaymentPreference>('caja');
  const [transferReceiptUrl, setTransferReceiptUrl] = useState<string>('');
  const [transferReceiptUploading, setTransferReceiptUploading] = useState(false);
  const [transferReceiptError, setTransferReceiptError] = useState<string | null>(null);
  const [copiedBankKey, setCopiedBankKey] = useState<string | null>(null);
  const transferInputRef = useRef<HTMLInputElement | null>(null);
  const [deliveryNote, setDeliveryNote] = useState('');
  const [createAccountOnCheckout, setCreateAccountOnCheckout] = useState(false);
  const [checkoutPassword, setCheckoutPassword] = useState('');
  const [submittingOrder, setSubmittingOrder] = useState(false);
  const [orderError, setOrderError] = useState<string | null>(null);
  const [submittedOrders, setSubmittedOrders] = useState<
    { order: PendingOrder; seller: PublicCatalog }[]
  >([]);

  // Mis compras / order tracking drawer
  const [ordersOpen, setOrdersOpen] = useState(() => {
    if (typeof window !== 'undefined') {
      return new URLSearchParams(window.location.search).get('compras') === '1';
    }
    return false;
  });
  const [guestOrdersMeta, setGuestOrdersMeta] = useState<GuestOrderRef[]>(() =>
    loadLocal<GuestOrderRef[]>(STORAGE_KEY_GUEST_ORDERS_META, [])
  );
  const [guestFavorites, setGuestFavorites] = useState<string[]>(() =>
    loadLocal<string[]>(STORAGE_KEY_GUEST_FAVORITES, [])
  );
  const [trackings, setTrackings] = useState<StoreOrderTracking[]>([]);
  const [trackingsLoading, setTrackingsLoading] = useState(false);
  const [unreadShippingCount, setUnreadShippingCount] = useState(0);
  const [shippingToast, setShippingToast] = useState<{ title: string; message: string } | null>(
    null
  );
  const [notifPermission, setNotifPermission] = useState(() =>
    getBrowserNotificationPermission()
  );
  const [notifBannerDismissed, setNotifBannerDismissed] = useState(false);
  const [brokenImageKeys, setBrokenImageKeys] = useState<Record<string, boolean>>({});
  const [updateModalOpen, setUpdateModalOpen] = useState(false);
  const appUpdater = useAppUpdater('tienda');

  const [copiedLink, setCopiedLink] = useState(false);

  const handleEnableNotifications = async () => {
    const perm = await requestBrowserNotificationPermission();
    setNotifPermission(perm);
    if (perm === 'granted') {
      playSoftNotificationChime();
      sendBrowserNotification(
        'Avisos de envío activos',
        'Te notificaremos cuando tu pedido esté En tránsito, Listo o Entregado.',
        {
          tag: 'kajapos-shopper-ready',
          url: resolveNotificationDeepLink('tienda', {
            tenantId: focusedSeller?.id || requestedTenantId || undefined,
          }),
          icon: '/tienda-192x192.png',
        }
      );
    }
  };

  const handleSendTestNotification = () => {
    playSoftNotificationChime();
    sendBrowserNotification(
      'Prueba de aviso · Tienda Kaja',
      'Así recibirás tus actualizaciones de pedido en el celular.',
      {
        tag: `kajapos-shopper-test-${Date.now()}`,
        url: resolveNotificationDeepLink('tienda', {
          tenantId: focusedSeller?.id || requestedTenantId || undefined,
        }),
        icon: '/tienda-192x192.png',
      }
    );
  };

  const requestedTenantId = useMemo(() => {
    if (typeof window === 'undefined') return '';
    const params = new URLSearchParams(window.location.search);
    return (
      params.get('negocio')?.trim() ||
      params.get('catalogo')?.trim() ||
      ''
    );
  }, []);

  const isOrderToPosMode = useMemo(() => {
    if (typeof window === 'undefined') return false;
    return new URLSearchParams(window.location.search).get('modo')?.toLowerCase() === 'caja';
  }, []);

  // Load either single seller store (?negocio=...) OR full multi-seller Marketplace (/catalogo.html)
  useEffect(() => {
    let active = true;
    const loadMarketplace = async () => {
      setLoading(true);
      setNotFound(false);

      const tenants = loadLocal<Tenant[]>(STORAGE_KEY_TENANTS, SEED_TENANTS);
      const dbs = loadLocal<Record<string, TenantDatabase>>(STORAGE_KEY_DBS, SEED_DATABASES);
      const localCatalogs = tenants
        .filter((t) => evaluateLicenseStatus(t).usable)
        .map((t) => buildPublicCatalogSnapshot(t, dbs[t.id]?.products || [], dbs[t.id]?.settings));

      if (requestedTenantId) {
        const cloudOne = await fetchPublicCatalogCloud(requestedTenantId);
        if (!active) return;
        const chosen =
          cloudOne || localCatalogs.find((c) => c.id === requestedTenantId) || null;
        if (!chosen) {
          setCatalogs([]);
          setNotFound(true);
          setLoading(false);
          return;
        }
        // Also fetch sibling cloud catalogs in background so buyer can switch to General Marketplace
        const allCloud = await fetchAllPublicCatalogsCloud();
        if (!active) return;
        const merged = new Map<string, PublicCatalog>();
        for (const c of [...localCatalogs, ...allCloud]) merged.set(c.id, c);
        merged.set(chosen.id, chosen);
        setCatalogs(Array.from(merged.values()));
        setActiveSellerId(chosen.id);
        setLoading(false);
        return;
      }

      // General Marketplace mode: fetch all enabled public catalogs from Cloud, fallback to local active sellers
      const cloudCatalogs = await fetchAllPublicCatalogsCloud();
      if (!active) return;
      const list = cloudCatalogs.length > 0 ? cloudCatalogs : localCatalogs;
      setCatalogs(list);
      setActiveSellerId('ALL');
      setLoading(false);
    };

    loadMarketplace().catch(() => {
      if (active) {
        setNotFound(true);
        setLoading(false);
      }
    });

    return () => {
      active = false;
    };
  }, [requestedTenantId]);

  const focusedSeller = useMemo(
    () => (activeSellerId !== 'ALL' ? catalogs.find((c) => c.id === activeSellerId) || null : null),
    [catalogs, activeSellerId]
  );

  const accountScopeId = useMemo(() => {
    if (requestedTenantId) return requestedTenantId;
    if (focusedSeller) return focusedSeller.id;
    return catalogs[0]?.id || 'marketplace';
  }, [requestedTenantId, focusedSeller, catalogs]);

  // Restore active shopper session whenever scope loads
  useEffect(() => {
    if (!accountScopeId) return;
    const saved =
      loadActiveShopperSession(accountScopeId) ||
      (catalogs[0]?.id ? loadActiveShopperSession(catalogs[0].id) : null);
    if (saved) {
      setShopper(saved);
      setCustomerName(saved.name);
      setCustomerPhone(saved.phone);
      setCustomerEmail(saved.email || '');
      setShippingAddress(saved.shippingAddress || '');
      if (saved.shippingAddress) setDeliveryMethod('domicilio');
    }
  }, [accountScopeId, catalogs]);

  // Dynamic title & SEO tags
  useEffect(() => {
    const title = focusedSeller
      ? `${focusedSeller.businessName} — Tienda en línea`
      : 'Catálogo General KajaPOS — Tiendas y vendedores en línea';
    document.title = title;
  }, [focusedSeller]);

  const catalogBranding = useMemo(
    () =>
      resolveBrandingConfig(focusedSeller?.businessName || 'Catálogo General', {
        brandName: focusedSeller?.businessName || 'Catálogo General',
        tagline: focusedSeller?.tagline || 'Explora tiendas verificadas, compara y compra en línea',
        logoUrl: focusedSeller?.logoUrl,
        primaryColor: focusedSeller?.primaryColor || '#0F766E',
        accentColor: focusedSeller?.accentColor || '#0D9488',
        headerStyle: focusedSeller?.headerStyle || 'light',
        cornerStyle: focusedSeller?.cornerStyle || 'medium',
        socialInstagram: focusedSeller?.socialInstagram,
        socialFacebook: focusedSeller?.socialFacebook,
      }),
    [focusedSeller]
  );

  const catalogVars = useMemo(
    () => buildBrandCssVars(catalogBranding) as React.CSSProperties,
    [catalogBranding]
  );
  const catalogCorner = useMemo(
    () => getBrandCornerClasses(catalogBranding.cornerStyle),
    [catalogBranding.cornerStyle]
  );

  const sellerMap = useMemo(() => {
    const map = new Map<string, PublicCatalog>();
    for (const c of catalogs) map.set(c.id, c);
    return map;
  }, [catalogs]);

  const allEntries = useMemo<MarketplaceProductEntry[]>(() => {
    const out: MarketplaceProductEntry[] = [];
    for (const seller of catalogs) {
      if (!seller.enabled) continue;
      if (activeSellerId !== 'ALL' && seller.id !== activeSellerId) continue;
      for (const product of seller.products) {
        out.push({ seller, product });
      }
    }
    return out;
  }, [catalogs, activeSellerId]);

  const favoriteIds = useMemo(() => {
    return shopper?.favorites && shopper.favorites.length > 0 ? shopper.favorites : guestFavorites;
  }, [shopper?.favorites, guestFavorites]);

  const trackedEntries = useMemo(() => {
    const list: { tenantId: string; orderId: string }[] = guestOrdersMeta.map((g) => ({
      tenantId: g.tenantId,
      orderId: g.orderId,
    }));
    if (shopper?.orderIds) {
      for (const oid of shopper.orderIds) {
        list.push({ tenantId: shopper.tenantId, orderId: oid });
      }
    }
    return list;
  }, [guestOrdersMeta, shopper?.orderIds, shopper?.tenantId]);

  const refreshTrackings = useCallback(
    async (silent = false) => {
      if (trackedEntries.length === 0) {
        setTrackings([]);
        return;
      }
      if (!silent) setTrackingsLoading(true);
      try {
        const list = await fetchMarketplaceOrderTrackings(trackedEntries);
        setTrackings(list);

        // Detect shipping / delivery status updates vs previously seen signatures
        const stored = loadLocal<Record<string, string> | null>(STORAGE_KEY_SEEN_ORDER_SIGS, null);
        const changes = stored ? detectTrackingStatusChanges(stored, list) : [];
        const nextSeen: Record<string, string> = { ...(stored || {}) };
        for (const item of list) {
          nextSeen[`${item.tenantId}:${item.id}`] = buildTrackingSignature(item);
        }
        try {
          localStorage.setItem(STORAGE_KEY_SEEN_ORDER_SIGS, JSON.stringify(nextSeen));
        } catch {
          // ignore storage quota
        }

        if (stored !== null && changes.length > 0) {
          const latest = changes[0];
          setUnreadShippingCount((prev) => prev + changes.length);
          setShippingToast({ title: latest.title, message: latest.message });
          playSoftNotificationChime();
          sendBrowserNotification(latest.title, latest.message, {
            tag: `kajapos-ship-${latest.orderId}`,
            url: resolveNotificationDeepLink('tienda', { tenantId: latest.tenantId }),
            icon: '/tienda-192x192.png',
          });
          window.setTimeout(() => {
            setShippingToast((cur) => (cur?.message === latest.message ? null : cur));
          }, 7000);
        }
      } finally {
        if (!silent) setTrackingsLoading(false);
      }
    },
    [trackedEntries]
  );

  useEffect(() => {
    if (ordersOpen) {
      setUnreadShippingCount(0);
      refreshTrackings();
    }
  }, [ordersOpen, refreshTrackings]);

  // Initial check + refresh on window focus / localStorage update (cross-tab demo sync)
  useEffect(() => {
    if (trackedEntries.length === 0) return;
    refreshTrackings(true);

    const onFocus = () => {
      if (!document.hidden) refreshTrackings(true);
    };
    const onStorage = (e: StorageEvent) => {
      if (e.key === 'kajapos_order_tracking_v1') refreshTrackings(true);
    };
    window.addEventListener('focus', onFocus);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener('focus', onFocus);
      window.removeEventListener('storage', onStorage);
    };
  }, [trackedEntries.length, refreshTrackings]);

  // Quota-conscious 60s poll ONLY while tab is visible AND there is at least one active non-final order
  const hasActiveOrders = useMemo(
    () =>
      trackings.some(
        (t) => t.status !== 'cancelled' && t.shippingStatus !== 'entregado'
      ),
    [trackings]
  );

  useEffect(() => {
    if (!hasActiveOrders || trackedEntries.length === 0) return;
    const id = window.setInterval(() => {
      if (!document.hidden) refreshTrackings(true);
    }, 60000);
    return () => window.clearInterval(id);
  }, [hasActiveOrders, trackedEntries.length, refreshTrackings]);

  const categories = useMemo(() => {
    const set = new Set(allEntries.map((e) => e.product.category || 'General'));
    return ['Todos', ...Array.from(set).sort()];
  }, [allEntries]);

  const filteredEntries = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allEntries.filter(({ seller, product }) => {
      const favKey = bagItemKey(seller.id, product.id);
      if (onlyFavorites && !favoriteIds.includes(product.id) && !favoriteIds.includes(favKey)) {
        return false;
      }
      const catOk = category === 'Todos' || product.category === category;
      const qOk =
        !q ||
        product.name.toLowerCase().includes(q) ||
        product.sku.toLowerCase().includes(q) ||
        product.category.toLowerCase().includes(q) ||
        seller.businessName.toLowerCase().includes(q) ||
        (product.description || '').toLowerCase().includes(q);
      return catOk && qOk;
    });
  }, [allEntries, search, category, onlyFavorites, favoriteIds]);

  const bagQtyFor = (sellerId: string, productId: string) =>
    bag.find((i) => i.seller.id === sellerId && i.product.id === productId)?.quantity || 0;

  const bagCount = useMemo(() => bag.reduce((s, i) => s + i.quantity, 0), [bag]);
  const bagTotal = useMemo(
    () => roundMoney(bag.reduce((s, i) => s + getEffectiveUnitPrice(i.product) * i.quantity, 0)),
    [bag]
  );

  // Group bag items by seller for clean multi-vendor POS checkout
  const bagGroupedBySeller = useMemo(() => {
    const map = new Map<string, { seller: PublicCatalog; items: BagItem[]; total: number }>();
    for (const item of bag) {
      const cur = map.get(item.seller.id) || { seller: item.seller, items: [], total: 0 };
      cur.items.push(item);
      cur.total = roundMoney(cur.total + getEffectiveUnitPrice(item.product) * item.quantity);
      map.set(item.seller.id, cur);
    }
    return Array.from(map.values());
  }, [bag]);

  const addToBag = (seller: PublicCatalog, product: PublicCatalogProduct, qty = 1) => {
    if (!product.isBackorder && product.stock <= 0) return;
    setBag((prev) => {
      const existing = prev.find((i) => i.seller.id === seller.id && i.product.id === product.id);
      if (existing) {
        const nextQty = existing.quantity + qty;
        const clamped = product.isBackorder ? nextQty : Math.min(nextQty, product.stock);
        return prev.map((i) =>
          i.seller.id === seller.id && i.product.id === product.id
            ? { ...i, quantity: clamped }
            : i
        );
      }
      const initialQty = product.isBackorder ? qty : Math.min(qty, product.stock);
      return [...prev, { seller, product, quantity: Math.max(1, initialQty) }];
    });
  };

  const handleBuyNow = (seller: PublicCatalog, product: PublicCatalogProduct, qty = 1) => {
    if (!product.isBackorder && product.stock <= 0) return;
    addToBag(seller, product, qty);
    setSelectedEntry(null);
    setSubmittedOrders([]);
    setOrderError(null);
    setBagStep('checkout');
    setBagOpen(true);
  };

  const updateBagQty = (sellerId: string, productId: string, delta: number) => {
    setBag((prev) =>
      prev
        .map((i) => {
          if (i.seller.id !== sellerId || i.product.id !== productId) return i;
          const next = i.quantity + delta;
          if (next <= 0) return null;
          return { ...i, quantity: i.product.isBackorder ? next : Math.min(next, i.product.stock) };
        })
        .filter((i): i is BagItem => i !== null)
    );
  };

  const toggleFavorite = async (sellerId: string, productId: string) => {
    const key = bagItemKey(sellerId, productId);
    const isFav = favoriteIds.includes(productId) || favoriteIds.includes(key);
    const nextFavs = isFav
      ? favoriteIds.filter((id) => id !== productId && id !== key)
      : [...favoriteIds, key].slice(0, 100);
    setGuestFavorites(nextFavs);
    try {
      localStorage.setItem(STORAGE_KEY_GUEST_FAVORITES, JSON.stringify(nextFavs));
    } catch {
      // ignore
    }
    if (shopper) {
      const updated = await updateStoreCustomerProfile(shopper.tenantId, shopper, { favorites: nextFavs });
      setShopper(updated);
    }
  };

  const openProductDetail = (entry: MarketplaceProductEntry) => {
    setSelectedEntry(entry);
    setDetailPhotoIdx(0);
    setDetailQty(1);
  };

  const openAuthModal = (tab: 'login' | 'register') => {
    setAuthTab(tab);
    setAuthError(null);
    setAuthPassword('');
    setAuthModalOpen(true);
  };

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!accountScopeId || authLoading) return;
    setAuthError(null);
    setAuthLoading(true);
    try {
      const targetTid =
        bagGroupedBySeller[0]?.seller.id || focusedSeller?.id || catalogs[0]?.id || accountScopeId;

      const result =
        authTab === 'register'
          ? await registerStoreCustomerAccount({
              tenantId: targetTid,
              name: authName,
              phone: authPhone,
              email: authEmail,
              shippingAddress: authAddress,
              password: authPassword,
            })
          : await loginStoreCustomerAccount({
              tenantId: targetTid,
              phone: authPhone,
              password: authPassword,
            });

      if (!result.ok) {
        setAuthError(result.error);
        return;
      }

      setShopper(result.account);
      setCustomerName(result.account.name);
      setCustomerPhone(result.account.phone);
      setCustomerEmail(result.account.email || '');
      setShippingAddress(result.account.shippingAddress || '');
      if (result.account.shippingAddress) setDeliveryMethod('domicilio');
      setAuthModalOpen(false);
    } finally {
      setAuthLoading(false);
    }
  };

  const handleShopperLogout = () => {
    if (shopper) saveActiveShopperSession(shopper.tenantId, null);
    saveActiveShopperSession(accountScopeId, null);
    setShopper(null);
    setProfileOpen(false);
    setOnlyFavorites(false);
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!shopper) return;
    const updated = await updateStoreCustomerProfile(shopper.tenantId, shopper, {
      name: profileName,
      email: profileEmail,
      shippingAddress: profileAddress,
    });
    setShopper(updated);
    setCustomerName(updated.name);
    setCustomerEmail(updated.email || '');
    setShippingAddress(updated.shippingAddress || '');
    setProfileSaved(true);
    setTimeout(() => setProfileSaved(false), 1800);
  };

  const currentUrl = typeof window !== 'undefined' ? window.location.href : '';

  const copyCatalogLink = () => {
    if (!currentUrl) return;
    navigator.clipboard?.writeText(currentUrl).then(() => {
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 1800);
    });
  };

  const primarySellerForShare = bagGroupedBySeller[0]?.seller || focusedSeller || catalogs[0] || null;

  const orderHref = primarySellerForShare
    ? buildWhatsAppUrl(
        primarySellerForShare.contactPhone,
        formatCatalogOrderWhatsApp(
          primarySellerForShare,
          (bagGroupedBySeller[0]?.items || bag).map((i) => ({ product: i.product, quantity: i.quantity })),
          customerName,
          [
            deliveryMethod === 'domicilio' ? `Envío a: ${shippingAddress}` : 'Recoger en tienda',
            deliveryNote,
          ]
            .filter(Boolean)
            .join(' · ')
        ),
        primarySellerForShare.whatsappCountryCode
      )
    : '#';

  const contactHref = focusedSeller
    ? buildWhatsAppUrl(
        focusedSeller.contactPhone,
        `Hola *${focusedSeller.businessName}*, vi tu tienda en línea y tengo una consulta.`,
        focusedSeller.whatsappCountryCode
      )
    : '#';

  const handleTransferReceiptUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setTransferReceiptError(null);
    setTransferReceiptUploading(true);
    try {
      const dataUrl = await compressImageToDataUrl(file, {
        maxDimensions: [720, 560, 420, 320],
        maxLength: 75000,
      });
      setTransferReceiptUrl(dataUrl);
    } catch (err) {
      setTransferReceiptError(
        err instanceof Error ? err.message : 'No se pudo procesar la imagen del comprobante.'
      );
    } finally {
      setTransferReceiptUploading(false);
      if (transferInputRef.current) transferInputRef.current.value = '';
    }
  };

  const handleCopyTransferAccount = (sellerId: string, account: string) => {
    const digitsOnly = account.replace(/\s+/g, '');
    navigator.clipboard?.writeText(digitsOnly).then(() => {
      setCopiedBankKey(sellerId);
      setTimeout(() => setCopiedBankKey((prev) => (prev === sellerId ? null : prev)), 2000);
    });
  };

  const handleSendToPos = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (bagGroupedBySeller.length === 0 || submittingOrder) return;
    setOrderError(null);

    const cleanName = customerName.trim().slice(0, 80);
    const cleanPhone = customerPhone.trim().slice(0, 30);
    const cleanEmail = customerEmail.trim().slice(0, 120);
    const cleanAddress = shippingAddress.trim().slice(0, 240);

    if (cleanName.length < 2) {
      setOrderError('Escribe tu nombre completo para registrar tu compra.');
      return;
    }
    if (deliveryMethod === 'domicilio' && cleanAddress.length < 6) {
      setOrderError('Ingresa tu dirección completa para el envío a domicilio.');
      return;
    }
    if (deliveryMethod === 'domicilio' && cleanPhone.replace(/\D/g, '').length < 7) {
      setOrderError('Ingresa un teléfono o WhatsApp para coordinar el envío.');
      return;
    }

    setSubmittingOrder(true);
    try {
      let activeAccount = shopper;

      if (!activeAccount && createAccountOnCheckout) {
        if (checkoutPassword.length < 4) {
          setOrderError('La contraseña para crear tu cuenta debe tener al menos 4 caracteres.');
          setSubmittingOrder(false);
          return;
        }
        const reg = await registerStoreCustomerAccount({
          tenantId: bagGroupedBySeller[0].seller.id,
          name: cleanName,
          phone: cleanPhone,
          email: cleanEmail,
          shippingAddress: cleanAddress,
          password: checkoutPassword,
        });
        if (!reg.ok) {
          setOrderError(reg.error);
          setSubmittingOrder(false);
          return;
        }
        activeAccount = reg.account;
        setShopper(activeAccount);
      }

      const created: { order: PendingOrder; seller: PublicCatalog }[] = [];
      const nextMetaRefs: GuestOrderRef[] = [...guestOrdersMeta];

      for (const group of bagGroupedBySeller) {
        const codeNum = Math.floor(100 + Math.random() * 900);
        const nowIso = new Date().toISOString();
        const cleanNote = deliveryNote.trim().slice(0, 240);
        const hasBackorder = group.items.some((b) => b.product.isBackorder);
        const groupCount = group.items.reduce((s, i) => s + i.quantity, 0);

        const order: PendingOrder = {
          id: `ord-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
          folio: `PED-${codeNum}`,
          tenantId: group.seller.id,
          ...(activeAccount ? { customerAccountId: activeAccount.id } : {}),
          customerName: cleanName,
          ...(cleanPhone ? { customerPhone: cleanPhone } : {}),
          ...(cleanEmail ? { customerEmail: cleanEmail } : {}),
          deliveryMethod,
          ...(deliveryMethod === 'domicilio' && cleanAddress ? { shippingAddress: cleanAddress } : {}),
          paymentPreference,
          ...(paymentPreference === 'transferencia' && transferReceiptUrl
            ? { transferReceiptUrl }
            : {}),
          ...(cleanNote ? { note: cleanNote } : {}),
          items: group.items.slice(0, 50).map(({ product, quantity }) => {
            const offerActive = isProductOfferActive(product);
            const unitPrice = getEffectiveUnitPrice(product);
            return {
              productId: product.id,
              name: product.name.slice(0, 100),
              sku: (product.sku || '').slice(0, 40),
              quantity,
              unitPrice,
              lineTotal: roundMoney(unitPrice * quantity),
              ...(product.description?.trim()
                ? { description: product.description.trim().slice(0, 600) }
                : {}),
              ...(offerActive ? { originalUnitPrice: roundMoney(product.price) } : {}),
              ...(offerActive && product.offerLabel
                ? { offerLabel: product.offerLabel.slice(0, 40) }
                : {}),
            };
          }),
          itemCount: groupCount,
          estimatedTotal: group.total,
          currency: group.seller.currency,
          status: 'pending',
          shippingStatus: hasBackorder || deliveryMethod === 'domicilio' ? 'por_pedir' : undefined,
          createdAt: nowIso,
        };

        saveLocalPendingOrder(order);
        await createPendingOrderCloud(order);
        created.push({ order, seller: group.seller });
        nextMetaRefs.push({
          tenantId: group.seller.id,
          orderId: order.id,
          sellerName: group.seller.businessName,
        });
      }

      const trimmedMeta = nextMetaRefs.slice(-60);
      setGuestOrdersMeta(trimmedMeta);
      try {
        localStorage.setItem(STORAGE_KEY_GUEST_ORDERS_META, JSON.stringify(trimmedMeta));
      } catch {
        // ignore
      }

      if (activeAccount) {
        const sameTenantOrderIds = created
          .filter((c) => c.seller.id === activeAccount!.tenantId)
          .map((c) => c.order.id);
        if (sameTenantOrderIds.length > 0) {
          const updatedAcc = await updateStoreCustomerProfile(activeAccount.tenantId, activeAccount, {
            orderIds: [...(activeAccount.orderIds || []), ...sameTenantOrderIds].slice(-50),
            ...(cleanAddress && !activeAccount.shippingAddress ? { shippingAddress: cleanAddress } : {}),
          });
          setShopper(updatedAcc);
        }
      }

      setSubmittedOrders(created);
      setBag([]);
      setDeliveryNote('');
      setTransferReceiptUrl('');
      setTransferReceiptError(null);
      setBagStep('done');
    } catch {
      setOrderError('No se pudo enviar tu compra. Intenta de nuevo o envíala por WhatsApp.');
    } finally {
      setSubmittingOrder(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F5F5F5] flex items-center justify-center p-6">
        <p className="text-sm font-medium text-[#667085]">Cargando catálogo...</p>
      </div>
    );
  }

  if (notFound) {
    return (
      <div className="min-h-screen bg-[#F5F5F5] flex items-center justify-center p-6">
        <div className="w-full max-w-md rounded-2xl border border-[#E4E7EC] bg-white p-8 text-center space-y-3">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-[#F2F4F7] text-[#667085]">
            <Store className="h-6 w-6" />
          </div>
          <h1 className="text-lg font-bold text-[#111827] font-display">
            Tienda no encontrada
          </h1>
          <p className="text-sm text-[#475467]">
            Verifica el enlace que te compartieron o explora todas las tiendas disponibles en el catálogo general.
          </p>
          <a
            href="/catalogo.html"
            className="inline-flex items-center justify-center rounded-lg bg-[#0F766E] px-4 py-2 text-sm font-semibold text-white hover:bg-[#0D645E]"
          >
            Ver catálogo general
          </a>
        </div>
      </div>
    );
  }

  if (focusedSeller && !focusedSeller.enabled) {
    return (
      <div className="min-h-screen bg-[#F5F5F5] flex items-center justify-center p-6">
        <div className="w-full max-w-md rounded-2xl border border-[#E4E7EC] bg-white p-8 text-center space-y-3">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-[#FEF2F2] text-[#B91C1C]">
            <Store className="h-6 w-6" />
          </div>
          <h1 className="text-lg font-bold text-[#111827] font-display">
            {focusedSeller.businessName}
          </h1>
          <p className="text-sm text-[#475467]">
            Esta tienda está pausada temporalmente.
          </p>
          {!isOrderToPosMode && (
            <button
              type="button"
              onClick={() => setActiveSellerId('ALL')}
              className="inline-flex items-center justify-center rounded-lg bg-[#0F766E] px-4 py-2 text-sm font-semibold text-white"
            >
              Ver otras tiendas
            </button>
          )}
        </div>
      </div>
    );
  }

  const headerIsBrand = focusedSeller?.headerStyle === 'brand';
  const headerIsDark = focusedSeller?.headerStyle === 'dark';
  const detailImages = selectedEntry ? getProductImages(selectedEntry.product) : [];
  const activeDetailPhoto = detailImages[detailPhotoIdx] || detailImages[0];
  const displayCurrency = focusedSeller?.currency || catalogs[0]?.currency || 'MXN';
  const activeSellers = catalogs.filter((c) => c.enabled);

  return (
    <div style={catalogVars} className="min-h-screen bg-[#F5F5F5] flex flex-col">
      {/* Mercado Libre-style Marketplace / Seller Header */}
      <header
        style={
          headerIsBrand
            ? {
                backgroundColor: 'var(--brand-primary)',
                color: 'var(--brand-primary-text)',
                borderColor: 'transparent',
              }
            : headerIsDark
            ? { backgroundColor: '#0F172A', color: '#FFFFFF', borderColor: '#1E293B' }
            : undefined
        }
        className={`sticky top-0 z-30 border-b ${
          headerIsBrand || headerIsDark ? '' : 'border-[#E4E7EC] bg-white text-[#111827]'
        }`}
      >
        <div className="mx-auto max-w-6xl px-4 sm:px-6 py-3 space-y-2.5">
          <div className="flex items-center justify-between gap-2 sm:gap-3">
            {/* Brand Logo + Name */}
            <div className="flex items-center gap-2 sm:gap-2.5 min-w-0 flex-1 md:flex-none">
              {focusedSeller?.logoUrl ? (
                <img
                  src={focusedSeller.logoUrl}
                  alt={`Logo de ${focusedSeller.businessName}`}
                  referrerPolicy="no-referrer"
                  className={`h-9 w-9 sm:h-10 sm:w-10 object-contain bg-white p-0.5 border border-black/10 shrink-0 ${catalogCorner.control}`}
                />
              ) : (
                <div
                  style={{
                    backgroundColor: headerIsBrand ? '#FFFFFF' : 'var(--brand-primary)',
                    color: headerIsBrand ? 'var(--brand-primary)' : 'var(--brand-primary-text)',
                  }}
                  className={`flex h-9 w-9 sm:h-10 sm:w-10 items-center justify-center text-sm font-bold font-display shrink-0 ${catalogCorner.control}`}
                >
                  {focusedSeller ? getBusinessInitials(focusedSeller.businessName) : <Store className="h-5 w-5" />}
                </div>
              )}
              <div className="min-w-0 flex-1 md:flex-none">
                <h1 className="text-sm sm:text-base font-bold tracking-tight font-display truncate max-w-full sm:max-w-[220px]">
                  {focusedSeller ? focusedSeller.businessName : 'Catálogo General'}
                </h1>
                <p
                  className={`text-[10px] sm:text-[11px] truncate max-w-full sm:max-w-[220px] ${
                    headerIsBrand || headerIsDark ? 'opacity-80' : 'text-[#667085]'
                  }`}
                >
                  {focusedSeller
                    ? focusedSeller.tagline
                    : `${activeSellers.length} ${activeSellers.length === 1 ? 'tienda' : 'tiendas'} · ${allEntries.length} ${allEntries.length === 1 ? 'producto' : 'productos'}`}
                </p>
              </div>
            </div>

            {/* Desktop Search */}
            <div className="hidden md:block flex-1 max-w-xl">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#667085]" />
                <input
                  type="search"
                  aria-label="Buscar productos, categorías o tiendas"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={
                    focusedSeller
                      ? `Buscar en ${focusedSeller.businessName}...`
                      : 'Buscar productos, categorías o vendedores...'
                  }
                  className={`w-full border border-[#D0D5DD] bg-white py-2 pl-10 pr-4 text-sm text-[#111827] placeholder:text-[#667085] focus:border-[var(--brand-primary)] focus:outline-none shadow-xs ${catalogCorner.control}`}
                />
              </div>
            </div>

            {/* Navigation actions */}
            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              <div className="hidden md:block">
                <PWAInstallButton
                  compact
                  label="Instalar App"
                  appTitle="Tienda Kaja"
                  darkSurface={headerIsBrand || headerIsDark}
                  showHelperFallback
                />
              </div>
              {shopper ? (
                <button
                  type="button"
                  onClick={() => {
                    setProfileName(shopper.name);
                    setProfileEmail(shopper.email || '');
                    setProfileAddress(shopper.shippingAddress || '');
                    setProfileSaved(false);
                    setProfileOpen(true);
                  }}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-2 text-xs font-semibold whitespace-nowrap ${catalogCorner.control} ${
                    headerIsBrand || headerIsDark
                      ? 'bg-white/15 text-white hover:bg-white/25'
                      : 'border border-[#E4E7EC] bg-[#F9FAFB] text-[#111827] hover:bg-[#F2F4F7]'
                  }`}
                >
                  <User className="h-4 w-4" />
                  <span className="hidden sm:inline max-w-[110px] truncate">
                    Hola, {shopper.name.split(' ')[0]}
                  </span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => openAuthModal('register')}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-2 text-xs font-semibold whitespace-nowrap ${catalogCorner.control} ${
                    headerIsBrand || headerIsDark
                      ? 'border border-white/25 bg-white/10 text-white hover:bg-white/20'
                      : 'border border-[#D0D5DD] text-[#111827] hover:bg-[#F9FAFB]'
                  }`}
                >
                  <User className="h-4 w-4" />
                  <span className="hidden sm:inline">Crea tu cuenta</span>
                  <span className="sm:hidden">Entrar</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  setUnreadShippingCount(0);
                  setOrdersOpen(true);
                }}
                aria-label="Mis compras y rastreo"
                className={`relative inline-flex items-center gap-1.5 px-2.5 py-2 text-xs font-semibold whitespace-nowrap ${catalogCorner.control} ${
                  headerIsBrand || headerIsDark
                    ? 'hover:bg-white/15 text-white'
                    : 'text-[#344054] hover:bg-[#F2F4F7]'
                }`}
              >
                <Package className="h-4 w-4" />
                <span className="hidden lg:inline">Mis compras</span>
                {unreadShippingCount > 0 ? (
                  <span className="inline-flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#DC2626] px-1 text-[10px] font-bold text-white">
                    {unreadShippingCount}
                  </span>
                ) : trackedEntries.length > 0 ? (
                  <span className="inline-flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#16A34A] px-1 text-[10px] font-bold text-white">
                    {trackedEntries.length}
                  </span>
                ) : null}
              </button>

              <button
                type="button"
                onClick={() => setOnlyFavorites((v) => !v)}
                aria-label="Favoritos"
                title="Favoritos"
                className={`relative hidden sm:inline-flex items-center gap-1 px-2.5 py-2 text-xs font-semibold ${catalogCorner.control} ${
                  onlyFavorites
                    ? 'bg-[#FEE2E2] text-[#B91C1C]'
                    : headerIsBrand || headerIsDark
                    ? 'hover:bg-white/15 text-white'
                    : 'text-[#344054] hover:bg-[#F2F4F7]'
                }`}
              >
                <Heart className={`h-4 w-4 ${onlyFavorites ? 'fill-[#B91C1C]' : ''}`} />
                {favoriteIds.length > 0 && (
                  <span className="text-[11px] font-mono">{favoriteIds.length}</span>
                )}
              </button>

              <button
                type="button"
                onClick={() => {
                  setBagStep('cart');
                  setSubmittedOrders([]);
                  setBagOpen(true);
                }}
                aria-label={`Abrir carrito (${bagCount} artículos)`}
                style={
                  headerIsBrand
                    ? { backgroundColor: '#FFFFFF', color: 'var(--brand-primary)' }
                    : {
                        backgroundColor: 'var(--brand-primary)',
                        color: 'var(--brand-primary-text)',
                      }
                }
                className={`relative inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold whitespace-nowrap ${catalogCorner.control}`}
              >
                <ShoppingBag className="h-4 w-4" />
                <span className="hidden sm:inline">Carrito</span>
                {bagCount > 0 && (
                  <span
                    style={
                      headerIsBrand
                        ? { backgroundColor: 'var(--brand-primary)', color: 'var(--brand-primary-text)' }
                        : { backgroundColor: '#FFFFFF', color: 'var(--brand-primary)' }
                    }
                    className="inline-flex h-4 min-w-[18px] items-center justify-center rounded-full px-1 text-[10px] font-bold font-mono"
                  >
                    {bagCount}
                  </span>
                )}
              </button>
            </div>
          </div>

          {/* Mobile Search Bar */}
          <div className="md:hidden">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[#667085]" />
              <input
                type="search"
                aria-label="Buscar producto"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar productos, categoría o tienda..."
                className={`w-full border border-[#D0D5DD] bg-white py-2 pl-9 pr-3 text-sm text-[#111827] placeholder:text-[#667085] focus:border-[var(--brand-primary)] focus:outline-none ${catalogCorner.control}`}
              />
            </div>
          </div>
        </div>
      </header>

      {/* Banner + Seller Switcher Strip (General Marketplace vs Focused Storefront) */}
      <section className="mx-auto w-full max-w-6xl px-4 sm:px-6 pt-4 space-y-3">
        {notifPermission === 'default' && !notifBannerDismissed && !isOrderToPosMode && (
          <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-[#FED7AA] bg-[#FFF7ED] px-3.5 py-2.5 text-xs text-[#9A3412]">
            <div className="flex items-center gap-2 min-w-0">
              <Bell className="h-4 w-4 text-[#EA580C] shrink-0" />
              <span className="font-medium leading-snug">
                Activa notificaciones reales para enterarte cuando envíen o entreguen tu pedido.
              </span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <PWAInstallButton
                compact
                label="Instalar App"
                appTitle="Tienda Kaja"
                showHelperFallback
              />
              <button
                type="button"
                onClick={handleEnableNotifications}
                className="rounded-lg bg-[#EA580C] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#C2410C]"
              >
                Activar avisos
              </button>
              <button
                type="button"
                aria-label="Cerrar aviso de notificaciones"
                onClick={() => setNotifBannerDismissed(true)}
                className="rounded-md p-1 text-[#9A3412]/70 hover:bg-[#FFEDD5]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}
        {appUpdater.showBanner && !isOrderToPosMode && (
          <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-[#FDE68A] bg-[#FFFBEB] px-3.5 py-2.5 text-xs text-[#92400E]">
            <div className="flex items-center gap-2 min-w-0">
              <RefreshCw className="h-4 w-4 text-[#D97706] shrink-0" />
              <span className="font-medium leading-snug">
                {appUpdater.hasApkUpdate
                  ? `Nueva versión APK v${appUpdater.remoteRelease?.versionName || ''} lista para Tienda Kaja.`
                  : 'Hay una actualización rápida lista para Tienda Kaja.'}
              </span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setUpdateModalOpen(true)}
                className="rounded-lg bg-[#D97706] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#B45309]"
              >
                Actualizar app
              </button>
              <button
                type="button"
                aria-label="Ocultar aviso de actualización"
                onClick={appUpdater.dismissBanner}
                className="rounded-md p-1 text-[#92400E]/70 hover:bg-[#FEF3C7]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}
        <div
          style={
            isOrderToPosMode
              ? { backgroundColor: 'var(--brand-soft)', borderColor: 'var(--brand-soft-border)' }
              : undefined
          }
          className={`flex flex-col sm:flex-row sm:items-center justify-between gap-3 border p-4 ${catalogCorner.card} ${
            isOrderToPosMode ? '' : 'border-[#E4E7EC] bg-white'
          }`}
        >
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-[#475467]">
            {focusedSeller && !isOrderToPosMode && (
              <button
                type="button"
                onClick={() => {
                  setActiveSellerId('ALL');
                  setCategory('Todos');
                }}
                className="inline-flex items-center gap-1 font-semibold text-[var(--brand-primary)] hover:underline"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Catálogo general
              </button>
            )}
            <span className="inline-flex items-center gap-1.5 font-semibold text-[#111827]">
              <ShieldCheck className="h-4 w-4 text-[var(--brand-primary)]" />
              {isOrderToPosMode
                ? 'Modo pedido directo a caja'
                : focusedSeller
                ? `Tienda verificada · ${focusedSeller.businessName}`
                : 'Catálogo general · Todas las tiendas'}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Truck className="h-4 w-4 text-[#15803D]" />
              Envío a domicilio o retiro en sucursal
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={copyCatalogLink}
              className={`inline-flex items-center gap-1.5 border border-[#D0D5DD] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#344054] hover:bg-[#F9FAFB] ${catalogCorner.control}`}
            >
              {copiedLink ? <Check className="h-3.5 w-3.5 text-[#16A34A]" /> : <Share2 className="h-3.5 w-3.5" />}
              {copiedLink ? 'Enlace copiado' : 'Compartir'}
            </button>
            {focusedSeller?.contactPhone && (
              <a
                href={contactHref}
                target="_blank"
                rel="noopener noreferrer"
                className={`inline-flex items-center gap-1.5 border border-[#D0D5DD] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#15803D] hover:bg-[#F0FDF4] ${catalogCorner.control}`}
              >
                <MessageCircle className="h-3.5 w-3.5" />
                WhatsApp
              </a>
            )}
          </div>
        </div>

        {/* Multi-Seller Directory Bar (hidden in kiosk modo=caja) */}
        {!isOrderToPosMode && activeSellers.length > 1 && (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#667085]">
                Vendedores y tiendas ({activeSellers.length})
              </p>
              {activeSellerId !== 'ALL' && (
                <button
                  type="button"
                  onClick={() => {
                    setActiveSellerId('ALL');
                    setCategory('Todos');
                  }}
                  className="text-xs font-semibold text-[var(--brand-primary)] hover:underline"
                >
                  Ver todas las tiendas
                </button>
              )}
            </div>
            <div className="flex items-stretch gap-2.5 overflow-x-auto pb-1">
              <button
                type="button"
                onClick={() => {
                  setActiveSellerId('ALL');
                  setCategory('Todos');
                }}
                className={`flex items-center gap-2.5 border px-3.5 py-2.5 text-left shrink-0 transition-colors ${catalogCorner.control} ${
                  activeSellerId === 'ALL'
                    ? 'border-[var(--brand-primary)] bg-[var(--brand-soft)] text-[var(--brand-primary)]'
                    : 'border-[#E4E7EC] bg-white text-[#344054] hover:border-[#D0D5DD]'
                }`}
              >
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#111827] text-white shrink-0">
                  <Store className="h-4 w-4" />
                </div>
                <div>
                  <p className="text-xs font-bold whitespace-nowrap">Todos los vendedores</p>
                  <p className="text-[10px] text-[#667085] whitespace-nowrap">
                    {catalogs.reduce((s, c) => s + (c.enabled ? c.products.length : 0), 0)} productos
                  </p>
                </div>
              </button>

              {activeSellers.map((seller) => {
                const selected = activeSellerId === seller.id;
                const sellerColor = seller.primaryColor || '#0F766E';
                return (
                  <button
                    key={seller.id}
                    type="button"
                    onClick={() => {
                      setActiveSellerId(seller.id);
                      setCategory('Todos');
                    }}
                    style={
                      selected
                        ? { borderColor: sellerColor, backgroundColor: `${sellerColor}14` }
                        : undefined
                    }
                    className={`flex items-center gap-2.5 border px-3.5 py-2.5 text-left shrink-0 transition-colors ${catalogCorner.control} ${
                      selected
                        ? 'text-[#111827]'
                        : 'border-[#E4E7EC] bg-white text-[#344054] hover:border-[#D0D5DD]'
                    }`}
                  >
                    {seller.logoUrl ? (
                      <img
                        src={seller.logoUrl}
                        alt={seller.businessName}
                        className="h-8 w-8 rounded-lg object-contain border border-[#E4E7EC] bg-white p-0.5 shrink-0"
                      />
                    ) : (
                      <div
                        style={{ backgroundColor: sellerColor }}
                        className="flex h-8 w-8 items-center justify-center rounded-lg text-[11px] font-bold text-white shrink-0"
                      >
                        {getBusinessInitials(seller.businessName)}
                      </div>
                    )}
                    <div className="min-w-0">
                      <p className="text-xs font-bold truncate max-w-[140px]">
                        {seller.businessName}
                      </p>
                      <p className="text-[10px] text-[#667085] whitespace-nowrap">
                        {seller.products.length} {seller.products.length === 1 ? 'producto' : 'productos'}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </section>

      {/* Categories & Product Grid */}
      <main className="flex-1 mx-auto w-full max-w-6xl px-4 sm:px-6 py-5 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div
            role="tablist"
            aria-label="Categorías"
            className="flex flex-wrap items-center gap-1.5"
          >
            {categories.map((cat) => {
              const active = category === cat && !onlyFavorites;
              return (
                <button
                  key={cat}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => {
                    setOnlyFavorites(false);
                    setCategory(cat);
                  }}
                  className={`${catalogCorner.control} px-3 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors ${
                    active
                      ? 'bg-[var(--brand-primary)] text-[var(--brand-primary-text)]'
                      : 'border border-[#E4E7EC] bg-white text-[#475467] hover:bg-[#F9FAFB]'
                  }`}
                >
                  {cat}
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => setOnlyFavorites((v) => !v)}
              className={`${catalogCorner.control} inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors ${
                onlyFavorites
                  ? 'bg-[#DC2626] text-white'
                  : 'border border-[#E4E7EC] bg-white text-[#475467] hover:bg-[#F9FAFB]'
              }`}
            >
              <Heart className={`h-3 w-3 ${onlyFavorites ? 'fill-white' : ''}`} />
              Favoritos ({favoriteIds.length})
            </button>
          </div>
          <p className="text-xs text-[#667085]">
            {filteredEntries.length} {filteredEntries.length === 1 ? 'resultado' : 'resultados'}
          </p>
        </div>

        {/* Product Grid */}
        {filteredEntries.length === 0 ? (
          <div className={`${catalogCorner.card} border border-[#E4E7EC] bg-white px-6 py-12 text-center space-y-2`}>
            <p className="text-sm font-medium text-[#475467]">
              {onlyFavorites
                ? 'Aún no guardas productos en tus favoritos.'
                : 'No encontramos productos con ese filtro.'}
            </p>
            {(onlyFavorites || activeSellerId !== 'ALL' || category !== 'Todos' || search) && (
              <button
                type="button"
                onClick={() => {
                  setOnlyFavorites(false);
                  setCategory('Todos');
                  setSearch('');
                  if (!requestedTenantId) setActiveSellerId('ALL');
                }}
                className="text-xs font-semibold text-[var(--brand-primary)] hover:underline"
              >
                Ver todo el catálogo
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4">
            {filteredEntries.map((entry) => {
              const { seller, product: p } = entry;
              const qty = bagQtyFor(seller.id, p.id);
              const isOrderItem = Boolean(p.isBackorder);
              const outOfStock = !isOrderItem && p.stock <= 0;
              const imgs = getProductImages(p);
              const favKey = bagItemKey(seller.id, p.id);
              const isFav = favoriteIds.includes(p.id) || favoriteIds.includes(favKey);
              const sellerAccent = seller.primaryColor || '#0F766E';
              return (
                <article
                  id={`producto-${seller.id}-${p.id}`}
                  key={`${seller.id}-${p.id}`}
                  className={`group flex flex-col overflow-hidden border border-[#E4E7EC] bg-white transition-all hover:shadow-md ${catalogCorner.card}`}
                >
                  <div className="relative aspect-square w-full overflow-hidden bg-white border-b border-[#F2F4F7]">
                    <button
                      type="button"
                      onClick={() => openProductDetail(entry)}
                      className="h-full w-full text-left block p-2"
                    >
                      {imgs[0] && !brokenImageKeys[`${seller.id}-${p.id}`] ? (
                        <img
                          src={imgs[0]}
                          alt={p.name}
                          loading="lazy"
                          onError={() =>
                            setBrokenImageKeys((prev) => ({
                              ...prev,
                              [`${seller.id}-${p.id}`]: true,
                            }))
                          }
                          className="h-full w-full object-contain transition-transform duration-300 group-hover:scale-105"
                        />
                      ) : (
                        <div className="flex h-full w-full flex-col items-center justify-center rounded-lg bg-[#F8FAFC] p-3 text-center">
                          <span className="font-mono text-sm font-bold text-[#94A3B8]">
                            {p.sku || getBusinessInitials(p.name)}
                          </span>
                          <span className="mt-1 text-[11px] text-[#64748B]">{p.category}</span>
                        </div>
                      )}
                    </button>

                    <div className="absolute left-2 top-2 flex flex-col items-start gap-1">
                      {isProductOfferActive(p) && (
                        <span className="inline-flex items-center gap-0.5 rounded-md bg-[#EA580C] px-2 py-0.5 text-[10px] font-bold text-white shadow-xs">
                          <Tag className="h-2.5 w-2.5" />
                          {p.offerLabel || `-${getOfferDiscountPercent(p)}%`}
                        </span>
                      )}
                      {isOrderItem ? (
                        <span className="rounded-md bg-[#5B21B6]/90 px-2 py-0.5 text-[10px] font-semibold text-white">
                          Por pedido
                        </span>
                      ) : outOfStock ? (
                        <span className="rounded-md bg-[#111827]/85 px-2 py-0.5 text-[10px] font-semibold text-white">
                          Agotado
                        </span>
                      ) : null}
                    </div>

                    {imgs.length > 1 && (
                      <span className="absolute bottom-2 left-2 inline-flex items-center gap-1 rounded bg-black/70 px-1.5 py-0.5 text-[10px] font-mono font-semibold text-white">
                        <Camera className="h-2.5 w-2.5" />
                        {imgs.length}
                      </span>
                    )}

                    <button
                      type="button"
                      onClick={() => toggleFavorite(seller.id, p.id)}
                      aria-label={isFav ? `Quitar ${p.name} de favoritos` : `Guardar ${p.name} en favoritos`}
                      className="absolute right-2 top-2 flex h-7 w-7 items-center justify-center rounded-full bg-white/95 text-[#667085] shadow-xs hover:text-[#DC2626]"
                    >
                      <Heart className={`h-3.5 w-3.5 ${isFav ? 'fill-[#DC2626] text-[#DC2626]' : ''}`} />
                    </button>
                  </div>

                  <div className="flex flex-1 flex-col p-3 sm:p-4">
                    <div className="flex items-center justify-between gap-1 text-[11px] text-[#667085]">
                      <span className="truncate">{p.category}</span>
                      {activeSellerId === 'ALL' && (
                        <button
                          type="button"
                          onClick={() => {
                            setActiveSellerId(seller.id);
                            setCategory('Todos');
                          }}
                          style={{ color: sellerAccent }}
                          className="font-semibold hover:underline truncate max-w-[115px] shrink-0"
                        >
                          {seller.businessName}
                        </button>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => openProductDetail(entry)}
                      className="mt-0.5 text-left text-sm font-semibold text-[#111827] hover:text-[var(--brand-primary)] line-clamp-2 leading-snug"
                    >
                      {p.name}
                    </button>

                    <div className="mt-auto pt-3 space-y-2.5">
                      <div>
                        {isProductOfferActive(p) ? (
                          <div>
                            <p className="font-mono text-[11px] text-[#98A2B3] line-through tabular-nums">
                              {formatCurrency(p.price, seller.currency)}
                            </p>
                            <div className="flex items-baseline gap-1.5">
                              <p className="font-mono text-lg font-bold tabular-nums text-[#C2410C]">
                                {formatCurrency(getEffectiveUnitPrice(p), seller.currency)}
                              </p>
                              <span className="text-[11px] font-bold text-[#15803D]">
                                -{getOfferDiscountPercent(p)}%
                              </span>
                            </div>
                          </div>
                        ) : (
                          <p className="font-mono text-lg font-bold tabular-nums text-[#111827]">
                            {formatCurrency(p.price, seller.currency)}
                          </p>
                        )}
                        <div className="mt-0.5 flex items-center justify-between gap-1 text-[11px]">
                          <span
                            className={`font-semibold ${
                              isOrderItem
                                ? 'text-[#6D28D9]'
                                : outOfStock
                                ? 'text-[#B91C1C]'
                                : 'text-[#00A650]'
                            }`}
                          >
                            {isOrderItem
                              ? p.leadTime ? `Llega en ${p.leadTime}` : 'Bajo pedido'
                              : outOfStock
                              ? 'Sin stock'
                              : 'Disponible hoy'}
                          </span>
                          <span className="text-[#667085] truncate">
                            {formatProductTaxBadge(p, 16)}
                          </span>
                        </div>
                      </div>

                      {qty === 0 ? (
                        <div className="grid grid-cols-1 gap-1.5">
                          <button
                            type="button"
                            disabled={outOfStock}
                            onClick={() => handleBuyNow(seller, p, 1)}
                            className={`w-full py-2 text-xs font-semibold bg-[var(--brand-primary)] text-[var(--brand-primary-text)] hover:bg-[var(--brand-primary-hover)] disabled:bg-[#E4E7EC] disabled:text-[#98A2B3] ${catalogCorner.control}`}
                          >
                            {outOfStock ? 'Agotado' : 'Comprar ahora'}
                          </button>
                          {!outOfStock && (
                            <button
                              type="button"
                              onClick={() => addToBag(seller, p, 1)}
                              className={`w-full py-1.5 text-[11px] font-semibold bg-[var(--brand-soft)] text-[var(--brand-primary)] hover:opacity-90 ${catalogCorner.control}`}
                            >
                              + Agregar al carrito
                            </button>
                          )}
                        </div>
                      ) : (
                        <div className={`flex items-center justify-between border border-[var(--brand-primary)] bg-[var(--brand-soft)] px-1.5 py-1 ${catalogCorner.control}`}>
                          <button
                            type="button"
                            aria-label={`Quitar uno de ${p.name}`}
                            onClick={() => updateBagQty(seller.id, p.id, -1)}
                            className="rounded-md p-1 text-[var(--brand-primary)] hover:bg-white"
                          >
                            <Minus className="h-3.5 w-3.5" />
                          </button>
                          <span className="font-mono text-xs font-bold text-[var(--brand-primary)]">
                            {qty} en carrito
                          </span>
                          <button
                            type="button"
                            aria-label={`Agregar otro ${p.name}`}
                            disabled={!isOrderItem && qty >= p.stock}
                            onClick={() => updateBagQty(seller.id, p.id, 1)}
                            className="rounded-md p-1 text-[var(--brand-primary)] hover:bg-white disabled:opacity-40"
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
      <footer className="border-t border-[#E4E7EC] bg-white px-4 py-6 text-center text-xs text-[#667085] space-y-2">
        <p className="font-semibold text-[#344054]">
          {focusedSeller ? focusedSeller.businessName : 'Catálogo General · Tiendas KajaPOS'}
        </p>
        {focusedSeller && (focusedSeller.socialInstagram || focusedSeller.socialFacebook) && (
          <div className="flex flex-wrap items-center justify-center gap-4 text-xs">
            {focusedSeller.socialInstagram && (
              <span className="font-medium text-[var(--brand-primary)]">
                Instagram: {focusedSeller.socialInstagram}
              </span>
            )}
            {focusedSeller.socialFacebook && (
              <a
                href={
                  focusedSeller.socialFacebook.startsWith('http')
                    ? focusedSeller.socialFacebook
                    : `https://facebook.com/${focusedSeller.socialFacebook}`
                }
                target="_blank"
                rel="noopener noreferrer"
                className="font-medium text-[var(--brand-primary)] hover:underline"
              >
                Facebook
              </a>
            )}
          </div>
        )}
        <p>
          Tienda en línea ·{' '}
          <a href="/catalogo.html" className="text-[var(--brand-primary)] hover:underline font-medium">
            Catálogo general
          </a>{' '}
          ·{' '}
          <a href="/" className="text-[#475467] hover:underline">
            Acceso negocios
          </a>
        </p>
      </footer>

      {/* Floating mobile bag bar */}
      {bagCount > 0 && !bagOpen && (
        <div className="fixed bottom-4 inset-x-4 z-30 flex justify-center sm:hidden">
          <button
            type="button"
            onClick={() => {
              setBagStep('cart');
              setBagOpen(true);
            }}
            className={`flex w-full max-w-sm items-center justify-between px-5 py-3 text-sm font-semibold bg-[var(--brand-primary)] text-[var(--brand-primary-text)] shadow-lg ${catalogCorner.control}`}
          >
            <span className="inline-flex items-center gap-2">
              <ShoppingBag className="h-4 w-4" />
              Ver carrito ({bagCount})
            </span>
            <span className="font-mono tabular-nums">
              {formatCurrency(bagTotal, displayCurrency)}
            </span>
          </button>
        </div>
      )}

      {/* Mercado Libre-style 2-Column Product Detail Modal */}
      {selectedEntry && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-3 sm:p-5 overflow-y-auto">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="prod-detail-title"
            className="my-auto w-full max-w-4xl overflow-hidden rounded-2xl border border-[#E4E7EC] bg-white shadow-xl"
          >
            <div className="flex items-center justify-between border-b border-[#E4E7EC] px-4 sm:px-6 py-3">
              <div className="flex items-center gap-2 min-w-0 text-xs text-[#667085]">
                <button
                  type="button"
                  onClick={() => {
                    setActiveSellerId(selectedEntry.seller.id);
                    setSelectedEntry(null);
                  }}
                  className="font-semibold text-[var(--brand-primary)] hover:underline truncate"
                >
                  {selectedEntry.seller.businessName}
                </button>
                <span>·</span>
                <span className="truncate">
                  {selectedEntry.product.category} · SKU {selectedEntry.product.sku}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setSelectedEntry(null)}
                aria-label="Cerrar detalle de producto"
                className="rounded-lg p-1.5 text-[#475467] hover:bg-[#F2F4F7]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 max-h-[85vh] overflow-y-auto">
              {/* Left Column: Multi-Image Gallery */}
              <div className="md:col-span-7 bg-[#F8FAFC] p-4 sm:p-6 flex flex-col-reverse sm:flex-row gap-3">
                {detailImages.length > 1 && (
                  <div className="flex sm:flex-col gap-2 overflow-x-auto sm:overflow-y-auto sm:w-16 shrink-0">
                    {detailImages.map((imgSrc, i) => (
                      <button
                        key={`${i}-${imgSrc.slice(0, 18)}`}
                        type="button"
                        onClick={() => setDetailPhotoIdx(i)}
                        aria-label={`Ver foto ${i + 1}`}
                        className={`h-14 w-14 sm:h-16 sm:w-16 rounded-lg border-2 bg-white overflow-hidden shrink-0 ${
                          detailPhotoIdx === i
                            ? 'border-[var(--brand-primary)]'
                            : 'border-[#E4E7EC] opacity-75 hover:opacity-100'
                        }`}
                      >
                        <img
                          src={imgSrc}
                          alt={`${selectedEntry.product.name} miniatura ${i + 1}`}
                          className="h-full w-full object-contain p-0.5"
                        />
                      </button>
                    ))}
                  </div>
                )}

                <div className="relative flex-1 aspect-square rounded-xl border border-[#E4E7EC] bg-white overflow-hidden flex items-center justify-center">
                  {activeDetailPhoto ? (
                    <img
                      src={activeDetailPhoto}
                      alt={selectedEntry.product.name}
                      className="h-full w-full object-contain"
                    />
                  ) : (
                    <div className="flex flex-col items-center justify-center font-mono text-xl font-bold text-[#94A3B8]">
                      <span>{selectedEntry.product.sku}</span>
                      <span className="mt-1 text-xs font-sans font-normal text-[#64748B]">
                        Sin fotografía
                      </span>
                    </div>
                  )}

                  {detailImages.length > 1 && (
                    <>
                      <button
                        type="button"
                        aria-label="Foto anterior"
                        onClick={() =>
                          setDetailPhotoIdx((prev) =>
                            prev === 0 ? detailImages.length - 1 : prev - 1
                          )
                        }
                        className="absolute left-2 top-1/2 -translate-y-1/2 rounded-full bg-white/90 p-1.5 text-[#111827] shadow hover:bg-white"
                      >
                        <ChevronLeft className="h-5 w-5" />
                      </button>
                      <button
                        type="button"
                        aria-label="Siguiente foto"
                        onClick={() =>
                          setDetailPhotoIdx((prev) =>
                            prev >= detailImages.length - 1 ? 0 : prev + 1
                          )
                        }
                        className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full bg-white/90 p-1.5 text-[#111827] shadow hover:bg-white"
                      >
                        <ChevronRight className="h-5 w-5" />
                      </button>
                      <span className="absolute bottom-3 left-1/2 -translate-x-1/2 rounded-full bg-black/70 px-2.5 py-0.5 text-[11px] font-mono text-white">
                        {detailPhotoIdx + 1} / {detailImages.length}
                      </span>
                    </>
                  )}
                </div>
              </div>

              {/* Right Column: Info & Buy Now */}
              <div className="md:col-span-5 p-5 sm:p-6 flex flex-col justify-between space-y-5 border-t md:border-t-0 md:border-l border-[#E4E7EC]">
                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`text-xs font-semibold ${
                        selectedEntry.product.isBackorder
                          ? 'text-[#6D28D9]'
                          : selectedEntry.product.stock > 0
                          ? 'text-[#00A650]'
                          : 'text-[#B91C1C]'
                      }`}
                    >
                      {selectedEntry.product.isBackorder
                        ? `Bajo pedido${
                            selectedEntry.product.leadTime
                              ? ` · ${selectedEntry.product.leadTime}`
                              : ''
                          }`
                        : selectedEntry.product.stock > 0
                        ? `Stock disponible (${selectedEntry.product.stock} u.)`
                        : 'Agotado'}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        toggleFavorite(selectedEntry.seller.id, selectedEntry.product.id)
                      }
                      className="inline-flex items-center gap-1 text-xs font-medium text-[#475467] hover:text-[#DC2626]"
                    >
                      <Heart
                        className={`h-4 w-4 ${
                          favoriteIds.includes(selectedEntry.product.id) ||
                          favoriteIds.includes(
                            bagItemKey(selectedEntry.seller.id, selectedEntry.product.id)
                          )
                            ? 'fill-[#DC2626] text-[#DC2626]'
                            : ''
                        }`}
                      />
                      Favorito
                    </button>
                  </div>

                  <h2
                    id="prod-detail-title"
                    className="text-xl font-bold text-[#111827] font-display leading-snug"
                  >
                    {selectedEntry.product.name}
                  </h2>

                  <div>
                    {isProductOfferActive(selectedEntry.product) ? (
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-sm text-[#98A2B3] line-through tabular-nums">
                            {formatCurrency(selectedEntry.product.price, selectedEntry.seller.currency)}
                          </span>
                          <span className="inline-flex items-center gap-1 rounded bg-[#EA580C] px-2 py-0.5 text-[11px] font-bold text-white">
                            <Tag className="h-3 w-3" />
                            {selectedEntry.product.offerLabel ||
                              `-${getOfferDiscountPercent(selectedEntry.product)}%`}
                          </span>
                        </div>
                        <p className="font-mono text-3xl font-bold text-[#C2410C] tabular-nums">
                          {formatCurrency(
                            getEffectiveUnitPrice(selectedEntry.product),
                            selectedEntry.seller.currency
                          )}
                        </p>
                      </div>
                    ) : (
                      <p className="font-mono text-3xl font-bold text-[#111827] tabular-nums">
                        {formatCurrency(selectedEntry.product.price, selectedEntry.seller.currency)}
                      </p>
                    )}
                    <p className="mt-0.5 text-xs text-[#667085]">
                      {formatProductTaxBadge(selectedEntry.product, 16)} · Vendido por{' '}
                      <a
                        href={buildCatalogShareUrl(
                          typeof window !== 'undefined' ? window.location.origin : '',
                          '',
                          selectedEntry.seller.id
                        )}
                        className="font-semibold text-[var(--brand-primary)] hover:underline"
                      >
                        {selectedEntry.seller.businessName}
                      </a>
                    </p>
                  </div>

                  {selectedEntry.product.description && (
                    <div className="rounded-xl border border-[#E4E7EC] bg-[#F9FAFB] p-3.5">
                      <p className="text-xs font-semibold text-[#344054] mb-1">
                        Descripción del producto
                      </p>
                      <p className="text-xs text-[#475467] whitespace-pre-line leading-relaxed">
                        {selectedEntry.product.description}
                      </p>
                    </div>
                  )}

                  <div className="rounded-xl border border-[#DCFCE7] bg-[#F0FDF4] p-3 text-xs text-[#166534] space-y-1">
                    <p className="font-semibold inline-flex items-center gap-1.5">
                      <Truck className="h-4 w-4" />
                      {selectedEntry.product.isBackorder
                        ? 'Seguimiento de envío incluido desde tu cuenta'
                        : 'Recoge hoy en tienda o pide envío a domicilio'}
                    </p>
                    <p className="text-[11px] text-[#15803D]">
                      Compra protegida directamente con {selectedEntry.seller.businessName}.
                    </p>
                  </div>

                  {(selectedEntry.product.isBackorder || selectedEntry.product.stock > 0) && (
                    <div className="flex items-center justify-between rounded-lg border border-[#E4E7EC] px-3 py-2">
                      <span className="text-xs font-medium text-[#344054]">Cantidad</span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setDetailQty((q) => Math.max(1, q - 1))}
                          className="rounded border border-[#D0D5DD] p-1 text-[#344054]"
                        >
                          <Minus className="h-3.5 w-3.5" />
                        </button>
                        <span className="w-7 text-center font-mono text-sm font-bold">
                          {detailQty}
                        </span>
                        <button
                          type="button"
                          disabled={
                            !selectedEntry.product.isBackorder &&
                            detailQty >= selectedEntry.product.stock
                          }
                          onClick={() => setDetailQty((q) => q + 1)}
                          className="rounded border border-[#D0D5DD] p-1 text-[#344054] disabled:opacity-40"
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                <div className="space-y-2 pt-2">
                  <button
                    type="button"
                    disabled={
                      !selectedEntry.product.isBackorder && selectedEntry.product.stock <= 0
                    }
                    onClick={() =>
                      handleBuyNow(selectedEntry.seller, selectedEntry.product, detailQty)
                    }
                    className={`w-full py-3 text-sm font-semibold bg-[var(--brand-primary)] text-[var(--brand-primary-text)] hover:bg-[var(--brand-primary-hover)] disabled:bg-[#E4E7EC] disabled:text-[#98A2B3] ${catalogCorner.control}`}
                  >
                    Comprar ahora
                  </button>
                  <button
                    type="button"
                    disabled={
                      !selectedEntry.product.isBackorder && selectedEntry.product.stock <= 0
                    }
                    onClick={() => {
                      addToBag(selectedEntry.seller, selectedEntry.product, detailQty);
                      setSelectedEntry(null);
                      setBagStep('cart');
                      setBagOpen(true);
                    }}
                    className={`w-full py-2.5 text-sm font-semibold bg-[var(--brand-soft)] text-[var(--brand-primary)] hover:opacity-90 disabled:opacity-40 ${catalogCorner.control}`}
                  >
                    Agregar al carrito
                  </button>
                  {selectedEntry.seller.contactPhone && (
                    <a
                      href={buildWhatsAppUrl(
                        selectedEntry.seller.contactPhone,
                        formatCatalogProductInquiryWhatsApp(
                          selectedEntry.seller,
                          selectedEntry.product
                        ),
                        selectedEntry.seller.whatsappCountryCode
                      )}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={`flex w-full items-center justify-center gap-1.5 border border-[#D0D5DD] py-2 text-xs font-semibold text-[#15803D] hover:bg-[#F0FDF4] ${catalogCorner.control}`}
                    >
                      <MessageCircle className="h-4 w-4" />
                      Preguntar al vendedor
                    </a>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Customer Registration / Sign In Modal */}
      {authModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 overflow-y-auto">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="shopper-auth-title"
            className="my-auto w-full max-w-md rounded-2xl border border-[#E4E7EC] bg-white overflow-hidden shadow-xl"
          >
            <div className="flex items-center justify-between border-b border-[#E4E7EC] px-6 py-4">
              <h2 id="shopper-auth-title" className="text-lg font-bold text-[#111827] font-display">
                {authTab === 'register' ? 'Crea tu cuenta de cliente' : 'Ingresa a tu cuenta'}
              </h2>
              <button
                type="button"
                onClick={() => setAuthModalOpen(false)}
                aria-label="Cerrar acceso de cliente"
                className="rounded-lg p-1.5 text-[#667085] hover:bg-[#F2F4F7]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="px-6 pt-4">
              <div className="grid grid-cols-2 gap-1 rounded-xl bg-[#ECEFF3] p-1">
                <button
                  type="button"
                  onClick={() => {
                    setAuthTab('login');
                    setAuthError(null);
                  }}
                  className={`rounded-lg py-2 text-xs font-semibold ${
                    authTab === 'login' ? 'bg-white text-[#111827]' : 'text-[#475467]'
                  }`}
                >
                  Ya tengo cuenta
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAuthTab('register');
                    setAuthError(null);
                  }}
                  className={`rounded-lg py-2 text-xs font-semibold ${
                    authTab === 'register' ? 'bg-white text-[var(--brand-primary)]' : 'text-[#475467]'
                  }`}
                >
                  Soy cliente nuevo
                </button>
              </div>
            </div>

            <form onSubmit={handleAuthSubmit} className="p-6 space-y-3.5">
              {authTab === 'register' && (
                <div>
                  <label htmlFor="auth-name" className="block text-xs font-medium text-[#344054]">
                    Nombre completo
                  </label>
                  <input
                    id="auth-name"
                    type="text"
                    required
                    value={authName}
                    onChange={(e) => setAuthName(e.target.value)}
                    placeholder="Ej. Andrea Morales"
                    className="mt-1 w-full rounded-lg border border-[#D0D5DD] px-3 py-2 text-sm text-[#111827]"
                  />
                </div>
              )}

              <div>
                <label htmlFor="auth-phone" className="block text-xs font-medium text-[#344054]">
                  Teléfono / WhatsApp (tu usuario)
                </label>
                <input
                  id="auth-phone"
                  type="tel"
                  required
                  value={authPhone}
                  onChange={(e) => setAuthPhone(e.target.value)}
                  placeholder="Ej. 55 1234 5678"
                  className="mt-1 w-full rounded-lg border border-[#D0D5DD] px-3 py-2 font-mono text-sm text-[#111827]"
                />
              </div>

              {authTab === 'register' && (
                <>
                  <div>
                    <label htmlFor="auth-address" className="block text-xs font-medium text-[#344054]">
                      Dirección de envío (opcional)
                    </label>
                    <input
                      id="auth-address"
                      type="text"
                      maxLength={240}
                      value={authAddress}
                      onChange={(e) => setAuthAddress(e.target.value)}
                      placeholder="Calle, número, colonia y C.P."
                      className="mt-1 w-full rounded-lg border border-[#D0D5DD] px-3 py-2 text-sm text-[#111827]"
                    />
                  </div>
                  <div>
                    <label htmlFor="auth-email" className="block text-xs font-medium text-[#344054]">
                      Correo electrónico (opcional)
                    </label>
                    <input
                      id="auth-email"
                      type="email"
                      value={authEmail}
                      onChange={(e) => setAuthEmail(e.target.value)}
                      placeholder="correo@ejemplo.com"
                      className="mt-1 w-full rounded-lg border border-[#D0D5DD] px-3 py-2 text-sm text-[#111827]"
                    />
                  </div>
                </>
              )}

              <div>
                <label htmlFor="auth-pass" className="block text-xs font-medium text-[#344054]">
                  Contraseña
                </label>
                <input
                  id="auth-pass"
                  type="password"
                  required
                  minLength={4}
                  value={authPassword}
                  onChange={(e) => setAuthPassword(e.target.value)}
                  placeholder="Mínimo 4 caracteres"
                  className="mt-1 w-full rounded-lg border border-[#D0D5DD] px-3 py-2 text-sm text-[#111827]"
                />
              </div>

              {authError && (
                <p role="alert" className="text-xs font-medium text-[#B91C1C]">
                  {authError}
                </p>
              )}

              <button
                type="submit"
                disabled={authLoading}
                className="w-full rounded-lg bg-[var(--brand-primary)] py-2.5 text-sm font-semibold text-[var(--brand-primary-text)] hover:bg-[var(--brand-primary-hover)] disabled:opacity-50"
              >
                {authLoading
                  ? 'Procesando...'
                  : authTab === 'register'
                  ? 'Registrarme y comprar'
                  : 'Entrar a mi cuenta'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Signed-In Customer Profile Modal */}
      {profileOpen && shopper && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 overflow-y-auto">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="profile-title"
            className="my-auto w-full max-w-md rounded-2xl border border-[#E4E7EC] bg-white overflow-hidden shadow-xl"
          >
            <div className="flex items-center justify-between border-b border-[#E4E7EC] px-6 py-4">
              <div>
                <h2 id="profile-title" className="text-lg font-bold text-[#111827] font-display">
                  Mi cuenta de cliente
                </h2>
                <p className="text-xs font-mono text-[#667085]">{shopper.phone}</p>
              </div>
              <button
                type="button"
                onClick={() => setProfileOpen(false)}
                aria-label="Cerrar perfil"
                className="rounded-lg p-1.5 text-[#667085] hover:bg-[#F2F4F7]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleSaveProfile} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-medium text-[#344054]">Nombre</label>
                <input
                  type="text"
                  required
                  value={profileName}
                  onChange={(e) => setProfileName(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#D0D5DD] px-3 py-2 text-sm text-[#111827]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#344054]">Dirección de envío guardada</label>
                <textarea
                  rows={2}
                  maxLength={240}
                  value={profileAddress}
                  onChange={(e) => setProfileAddress(e.target.value)}
                  placeholder="Calle, número, colonia, ciudad y C.P."
                  className="mt-1 w-full rounded-lg border border-[#D0D5DD] px-3 py-2 text-sm text-[#111827]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#344054]">Correo</label>
                <input
                  type="email"
                  value={profileEmail}
                  onChange={(e) => setProfileEmail(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#D0D5DD] px-3 py-2 text-sm text-[#111827]"
                />
              </div>
              <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#E4E7EC]">
                <button
                  type="button"
                  onClick={handleShopperLogout}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#FECACA] px-3 py-2 text-xs font-semibold text-[#B91C1C] hover:bg-[#FEF2F2]"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  Cerrar sesión
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-[var(--brand-primary)] px-4 py-2 text-xs font-semibold text-[var(--brand-primary-text)] hover:bg-[var(--brand-primary-hover)]"
                >
                  {profileSaved ? '¡Guardado!' : 'Guardar cambios'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Shopping Bag & Multi-Vendor Checkout Drawer */}
      {bagOpen && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/45">
          <button
            type="button"
            aria-label="Cerrar carrito"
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
              <div className="flex items-center gap-2">
                {bagStep === 'checkout' && submittedOrders.length === 0 && (
                  <button
                    type="button"
                    onClick={() => setBagStep('cart')}
                    aria-label="Volver al carrito"
                    className="rounded-lg p-1 text-[#475467] hover:bg-[#F2F4F7]"
                  >
                    <ArrowLeft className="h-4 w-4" />
                  </button>
                )}
                <h2 id="bag-title" className="text-lg font-bold text-[#111827] font-display">
                  {submittedOrders.length > 0
                    ? '¡Compra registrada!'
                    : bagStep === 'checkout'
                    ? 'Finalizar compra'
                    : `Carrito (${bagCount})`}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setBagOpen(false)}
                aria-label="Cerrar panel"
                className="rounded-lg p-1.5 text-[#667085] hover:bg-[#F2F4F7]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              {submittedOrders.length > 0 ? (
                <div className="py-4 text-center space-y-4">
                  <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[#DCFCE7] text-[#15803D]">
                    <CheckCircle2 className="h-8 w-8" />
                  </div>
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wider text-[var(--brand-primary)]">
                      {submittedOrders.length > 1
                        ? `${submittedOrders.length} pedidos enviados a tienda`
                        : `Pedido enviado a ${submittedOrders[0].seller.businessName}`}
                    </p>
                    <p className="mt-1 font-mono text-3xl font-bold tracking-tight text-[#111827]">
                      {submittedOrders.map((s) => s.order.folio).join(' · ')}
                    </p>
                  </div>

                  <div className="space-y-2.5 text-left">
                    {submittedOrders.map(({ order, seller }) => (
                      <div
                        key={order.id}
                        className="rounded-xl border border-[#E4E7EC] bg-[#F9FAFB] p-3.5 text-xs space-y-1.5"
                      >
                        <div className="flex items-center justify-between font-semibold text-[#111827]">
                          <span>{seller.businessName}</span>
                          <span className="font-mono">{order.folio}</span>
                        </div>
                        <p className="text-[#475467]">
                          {order.customerName} ·{' '}
                          {order.deliveryMethod === 'domicilio'
                            ? 'Envío a domicilio'
                            : 'Recoger en tienda'}
                        </p>
                        {order.shippingAddress && (
                          <p className="text-[#475467] flex items-start gap-1">
                            <MapPin className="h-3.5 w-3.5 shrink-0 mt-0.5 text-[var(--brand-primary)]" />
                            <span>{order.shippingAddress}</span>
                          </p>
                        )}
                        {order.items.map((it) => (
                          <div key={it.productId} className="flex justify-between gap-2 text-[#475467] pt-0.5">
                            <span className="truncate">
                              {it.quantity}× {it.name}
                            </span>
                            <span className="font-mono shrink-0">
                              {formatCurrency(it.lineTotal, seller.currency)}
                            </span>
                          </div>
                        ))}
                        {order.paymentPreference === 'mercadopago' && seller.mercadoPagoLink && (
                          <a
                            href={seller.mercadoPagoLink}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="mt-2 flex w-full items-center justify-center gap-2 rounded-lg bg-[#009EE3] px-3 py-2 text-xs font-semibold text-white"
                          >
                            <ExternalLink className="h-3.5 w-3.5" />
                            Pagar con Mercado Pago ({seller.businessName})
                          </a>
                        )}
                        {order.paymentPreference === 'transferencia' && (
                          <div className="mt-2 rounded-lg border border-[#BAE6FD] bg-[#F0F9FF] p-2.5 text-[11px] text-[#0C4A6E] space-y-1">
                            <p className="font-semibold flex items-center gap-1.5">
                              <Building2 className="h-3.5 w-3.5 shrink-0" />
                              Pago por transferencia bancaria
                            </p>
                            {seller.transferAccount ? (
                              <>
                                {seller.transferBank && <p>Banco: <strong>{seller.transferBank}</strong></p>}
                                {seller.transferBeneficiary && (
                                  <p>Beneficiario: <strong>{seller.transferBeneficiary}</strong></p>
                                )}
                                <div className="flex items-center justify-between gap-2 pt-0.5">
                                  <span className="font-mono font-bold text-[#0F172A] break-all">
                                    {seller.transferAccount}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => handleCopyTransferAccount(`done-${seller.id}`, seller.transferAccount!)}
                                    className="inline-flex items-center gap-1 rounded border border-[#7DD3FC] bg-white px-2 py-0.5 text-[10px] font-semibold text-[#0369A1] shrink-0"
                                  >
                                    {copiedBankKey === `done-${seller.id}` ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                                    {copiedBankKey === `done-${seller.id}` ? 'Copiado' : 'Copiar'}
                                  </button>
                                </div>
                              </>
                            ) : (
                              <p>Solicita la cuenta de transferencia al vendedor por WhatsApp.</p>
                            )}
                            {order.transferReceiptUrl && (
                              <p className="pt-1 font-semibold text-[#15803D] inline-flex items-center gap-1">
                                <CheckCircle2 className="h-3.5 w-3.5" />
                                Comprobante de transferencia adjuntado
                              </p>
                            )}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>

                  <div className="space-y-2 pt-2">
                    {notifPermission === 'default' && (
                      <button
                        type="button"
                        onClick={handleEnableNotifications}
                        className="flex w-full items-center justify-center gap-2 rounded-lg border border-[#FED7AA] bg-[#FFF7ED] px-4 py-2.5 text-xs font-bold text-[#C2410C] hover:bg-[#FFEDD5]"
                      >
                        <Bell className="h-4 w-4" />
                        Activar notificaciones de envío en este dispositivo
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setBagOpen(false);
                        setSubmittedOrders([]);
                        setOrdersOpen(true);
                      }}
                      className="w-full rounded-lg bg-[var(--brand-primary)] px-4 py-2.5 text-sm font-semibold text-[var(--brand-primary-text)] hover:bg-[var(--brand-primary-hover)]"
                    >
                      Rastrear en Mis compras
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSubmittedOrders([]);
                        setBagStep('cart');
                        setBagOpen(false);
                      }}
                      className="w-full rounded-lg border border-[#D0D5DD] px-4 py-2.5 text-sm font-semibold text-[#344054] hover:bg-[#F9FAFB]"
                    >
                      Seguir explorando
                    </button>
                  </div>
                </div>
              ) : bag.length === 0 ? (
                <div className="py-12 text-center space-y-2">
                  <ShoppingBag className="mx-auto h-8 w-8 text-[#98A2B3]" />
                  <p className="text-sm font-medium text-[#475467]">
                    Tu carrito está vacío.
                  </p>
                </div>
              ) : bagStep === 'cart' ? (
                <div className="space-y-4">
                  {bagGroupedBySeller.map((group) => (
                    <div
                      key={group.seller.id}
                      className="rounded-xl border border-[#E4E7EC] overflow-hidden"
                    >
                      <div className="flex items-center justify-between bg-[#F9FAFB] px-3.5 py-2 border-b border-[#E4E7EC] text-xs">
                        <span className="font-semibold text-[#111827] truncate">
                          Tienda: {group.seller.businessName}
                        </span>
                        <span className="font-mono font-bold text-[#344054]">
                          {formatCurrency(group.total, group.seller.currency)}
                        </span>
                      </div>
                      <ul className="divide-y divide-[#E4E7EC]">
                        {group.items.map(({ product, quantity }) => {
                          const thumb = getProductImages(product)[0];
                          return (
                            <li key={product.id} className="flex items-center gap-3 p-3">
                              <div className="h-12 w-12 rounded-lg border border-[#E4E7EC] bg-[#F8FAFC] overflow-hidden shrink-0 flex items-center justify-center">
                                {thumb ? (
                                  <img
                                    src={thumb}
                                    alt={product.name}
                                    className="h-full w-full object-cover"
                                  />
                                ) : (
                                  <span className="font-mono text-[10px] font-bold text-[#94A3B8]">
                                    {product.sku.slice(0, 4)}
                                  </span>
                                )}
                              </div>
                              <div className="min-w-0 flex-1">
                                <p className="text-sm font-semibold text-[#111827] truncate">
                                  {product.name}
                                </p>
                                {isProductOfferActive(product) ? (
                                  <p className="text-xs font-mono">
                                    <span className="mr-1.5 text-[#98A2B3] line-through">
                                      {formatCurrency(product.price, group.seller.currency)}
                                    </span>
                                    <span className="font-bold text-[#C2410C]">
                                      {formatCurrency(getEffectiveUnitPrice(product), group.seller.currency)} c/u
                                    </span>
                                  </p>
                                ) : (
                                  <p className="text-xs font-mono text-[#667085]">
                                    {formatCurrency(product.price, group.seller.currency)} c/u
                                  </p>
                                )}
                              </div>
                              <div className="flex items-center gap-1 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => updateBagQty(group.seller.id, product.id, -1)}
                                  className="rounded border border-[#D0D5DD] p-1 text-[#344054]"
                                >
                                  <Minus className="h-3 w-3" />
                                </button>
                                <span className="w-6 text-center font-mono text-xs font-semibold">
                                  {quantity}
                                </span>
                                <button
                                  type="button"
                                  disabled={!product.isBackorder && quantity >= product.stock}
                                  onClick={() => updateBagQty(group.seller.id, product.id, 1)}
                                  className="rounded border border-[#D0D5DD] p-1 text-[#344054] disabled:opacity-40"
                                >
                                  <Plus className="h-3 w-3" />
                                </button>
                                <button
                                  type="button"
                                  aria-label={`Eliminar ${product.name}`}
                                  onClick={() =>
                                    setBag((prev) =>
                                      prev.filter(
                                        (i) =>
                                          !(
                                            i.seller.id === group.seller.id &&
                                            i.product.id === product.id
                                          )
                                      )
                                    )
                                  }
                                  className="ml-1 rounded p-1 text-[#98A2B3] hover:text-[#B91C1C]"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                  ))}
                </div>
              ) : (
                <form id="checkout-form" onSubmit={handleSendToPos} className="space-y-4">
                  {bagGroupedBySeller.length > 1 && (
                    <div className="rounded-xl border border-[#DBEAFE] bg-[#EFF6FF] p-3 text-xs text-[#1E40AF]">
                      Tu carrito incluye productos de {bagGroupedBySeller.length} tiendas. Se generará un pedido directo en cada vendedor.
                    </div>
                  )}

                  {!shopper ? (
                    <div className="rounded-xl border border-[var(--brand-soft-border)] bg-[var(--brand-soft)] p-3 flex items-center justify-between gap-2">
                      <span className="text-xs text-[#344054]">¿Ya compraste antes aquí?</span>
                      <button
                        type="button"
                        onClick={() => openAuthModal('login')}
                        className="text-xs font-bold text-[var(--brand-primary)] hover:underline shrink-0"
                      >
                        Iniciar sesión
                      </button>
                    </div>
                  ) : (
                    <div className="rounded-xl border border-[#DCFCE7] bg-[#F0FDF4] px-3 py-2 text-xs text-[#166534] flex items-center justify-between">
                      <span>
                        Comprando como <strong>{shopper.name}</strong>
                      </span>
                      <span className="font-mono">{shopper.phone}</span>
                    </div>
                  )}

                  <div className="space-y-1.5">
                    <span className="block text-xs font-semibold text-[#344054]">
                      ¿Cómo quieres recibir tu compra?
                    </span>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setDeliveryMethod('tienda')}
                        className={`rounded-xl border p-2.5 text-left text-xs transition-colors ${
                          deliveryMethod === 'tienda'
                            ? 'border-[var(--brand-primary)] bg-[var(--brand-soft)] text-[var(--brand-primary)]'
                            : 'border-[#E4E7EC] text-[#475467]'
                        }`}
                      >
                        <Store className="h-4 w-4 mb-1" />
                        <span className="block font-semibold">Recoger en tienda</span>
                        <span className="text-[10px] opacity-80">Pasa directo a caja</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeliveryMethod('domicilio')}
                        className={`rounded-xl border p-2.5 text-left text-xs transition-colors ${
                          deliveryMethod === 'domicilio'
                            ? 'border-[var(--brand-primary)] bg-[var(--brand-soft)] text-[var(--brand-primary)]'
                            : 'border-[#E4E7EC] text-[#475467]'
                        }`}
                      >
                        <Truck className="h-4 w-4 mb-1" />
                        <span className="block font-semibold">Envío a domicilio</span>
                        <span className="text-[10px] opacity-80">Con seguimiento</span>
                      </button>
                    </div>
                  </div>

                  <div className="space-y-3">
                    <div>
                      <label htmlFor="chk-name" className="block text-xs font-medium text-[#344054]">
                        Nombre completo
                      </label>
                      <input
                        id="chk-name"
                        type="text"
                        required
                        value={customerName}
                        onChange={(e) => setCustomerName(e.target.value)}
                        placeholder="Ej. Laura Gómez"
                        className="mt-1 w-full rounded-lg border border-[#D0D5DD] px-3 py-2 text-sm focus:border-[var(--brand-primary)] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label htmlFor="chk-phone" className="block text-xs font-medium text-[#344054]">
                        Teléfono / WhatsApp
                      </label>
                      <input
                        id="chk-phone"
                        type="tel"
                        required={deliveryMethod === 'domicilio' || createAccountOnCheckout}
                        value={customerPhone}
                        onChange={(e) => setCustomerPhone(e.target.value)}
                        placeholder="Ej. 55 1234 5678"
                        className="mt-1 w-full rounded-lg border border-[#D0D5DD] px-3 py-2 font-mono text-sm focus:border-[var(--brand-primary)] focus:outline-none"
                      />
                    </div>
                    {deliveryMethod === 'domicilio' && (
                      <div>
                        <label htmlFor="chk-addr" className="block text-xs font-medium text-[#344054]">
                          Dirección de entrega
                        </label>
                        <textarea
                          id="chk-addr"
                          rows={2}
                          required
                          maxLength={240}
                          value={shippingAddress}
                          onChange={(e) => setShippingAddress(e.target.value)}
                          placeholder="Calle, número exterior/interior, colonia, ciudad y C.P."
                          className="mt-1 w-full rounded-lg border border-[#D0D5DD] px-3 py-2 text-sm focus:border-[var(--brand-primary)] focus:outline-none"
                        />
                      </div>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <span className="block text-xs font-semibold text-[#344054]">
                      Forma de pago preferida
                    </span>
                    <div className="grid grid-cols-3 gap-1.5">
                      {(
                        [
                          { id: 'caja', label: 'En caja / efectivo' },
                          { id: 'transferencia', label: 'Transferencia SPEI' },
                          ...(bagGroupedBySeller.some((g) => Boolean(g.seller.mercadoPagoLink))
                            ? [{ id: 'mercadopago', label: 'Mercado Pago' }]
                            : []),
                        ] as { id: OrderPaymentPreference; label: string }[]
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setPaymentPreference(opt.id)}
                          className={`rounded-lg border px-2 py-2 text-center text-[11px] font-semibold leading-tight ${
                            paymentPreference === opt.id
                              ? 'border-[var(--brand-primary)] bg-[var(--brand-soft)] text-[var(--brand-primary)]'
                              : 'border-[#E4E7EC] text-[#475467]'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>

                    {paymentPreference === 'transferencia' && (
                      <div className="mt-2.5 rounded-xl border border-[#BAE6FD] bg-[#F0F9FF] p-3.5 space-y-3">
                        <div className="flex items-center gap-2 text-xs font-bold text-[#0C4A6E]">
                          <Building2 className="h-4 w-4 shrink-0 text-[#0284C7]" />
                          Datos para realizar tu transferencia
                        </div>

                        <div className="space-y-2">
                          {bagGroupedBySeller.map((group) => (
                            <div
                              key={`bank-${group.seller.id}`}
                              className="rounded-lg border border-[#E0F2FE] bg-white p-2.5 text-xs space-y-1"
                            >
                              {bagGroupedBySeller.length > 1 && (
                                <p className="font-semibold text-[#111827]">{group.seller.businessName}</p>
                              )}
                              {group.seller.transferAccount ? (
                                <>
                                  {group.seller.transferBank && (
                                    <p className="text-[#475467]">
                                      Banco: <strong className="text-[#111827]">{group.seller.transferBank}</strong>
                                    </p>
                                  )}
                                  {group.seller.transferBeneficiary && (
                                    <p className="text-[#475467]">
                                      Titular: <strong className="text-[#111827]">{group.seller.transferBeneficiary}</strong>
                                    </p>
                                  )}
                                  <div className="flex items-center justify-between gap-2 rounded-md bg-[#F8FAFC] border border-[#E4E7EC] px-2.5 py-2 mt-1">
                                    <div className="min-w-0">
                                      <span className="block text-[10px] font-medium text-[#667085]">
                                        CLABE / Número de cuenta
                                      </span>
                                      <span className="font-mono text-xs sm:text-sm font-bold text-[#111827] break-all">
                                        {group.seller.transferAccount}
                                      </span>
                                    </div>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleCopyTransferAccount(group.seller.id, group.seller.transferAccount!)
                                      }
                                      className="inline-flex items-center gap-1 rounded-md border border-[#BAE6FD] bg-[#F0F9FF] px-2.5 py-1.5 text-[11px] font-semibold text-[#0369A1] hover:bg-[#E0F2FE] shrink-0"
                                    >
                                      {copiedBankKey === group.seller.id ? (
                                        <Check className="h-3.5 w-3.5" />
                                      ) : (
                                        <Copy className="h-3.5 w-3.5" />
                                      )}
                                      {copiedBankKey === group.seller.id ? 'Copiado' : 'Copiar'}
                                    </button>
                                  </div>
                                  <p className="text-[11px] font-mono text-[#0369A1] pt-0.5">
                                    Monto a transferir: <strong>{formatCurrency(group.total, group.seller.currency)}</strong>
                                  </p>
                                </>
                              ) : (
                                <p className="text-[11px] text-[#475467]">
                                  Este vendedor aún no ha publicado su número de cuenta. Confírmalo por WhatsApp al enviar tu pedido.
                                </p>
                              )}
                            </div>
                          ))}
                        </div>

                        <div className="border-t border-[#BAE6FD] pt-3 space-y-2">
                          <label
                            htmlFor="transfer-receipt-file"
                            className="block text-xs font-semibold text-[#0C4A6E]"
                          >
                            Adjuntar comprobante de transferencia (imagen)
                          </label>
                          <input
                            ref={transferInputRef}
                            id="transfer-receipt-file"
                            type="file"
                            accept="image/*"
                            disabled={transferReceiptUploading}
                            onChange={handleTransferReceiptUpload}
                            className="hidden"
                          />
                          {transferReceiptUrl ? (
                            <div className="flex items-center gap-3 rounded-lg border border-[#86EFAC] bg-white p-2">
                              <img
                                src={transferReceiptUrl}
                                alt="Vista previa del comprobante de transferencia"
                                className="h-14 w-14 rounded-md border border-[#E4E7EC] object-cover shrink-0"
                              />
                              <div className="min-w-0 flex-1">
                                <p className="text-xs font-semibold text-[#166534]">
                                  Comprobante listo
                                </p>
                                <p className="text-[11px] text-[#475467]">
                                  Se enviará junto con tu pedido a la caja.
                                </p>
                                <div className="mt-1 flex items-center gap-3 text-[11px]">
                                  <button
                                    type="button"
                                    onClick={() => transferInputRef.current?.click()}
                                    className="font-semibold text-[var(--brand-primary)] hover:underline"
                                  >
                                    Cambiar imagen
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setTransferReceiptUrl('');
                                      setTransferReceiptError(null);
                                    }}
                                    className="font-semibold text-[#B91C1C] hover:underline"
                                  >
                                    Quitar
                                  </button>
                                </div>
                              </div>
                            </div>
                          ) : (
                            <button
                              type="button"
                              disabled={transferReceiptUploading}
                              onClick={() => transferInputRef.current?.click()}
                              className="flex w-full items-center justify-center gap-2 rounded-lg border border-dashed border-[#0284C7] bg-white px-3 py-3 text-xs font-semibold text-[#0369A1] hover:bg-[#E0F2FE]/50 disabled:opacity-60"
                            >
                              <ImagePlus className="h-4 w-4" />
                              {transferReceiptUploading
                                ? 'Procesando imagen...'
                                : 'Subir captura o foto del comprobante'}
                            </button>
                          )}
                          {transferReceiptError && (
                            <p role="alert" className="text-[11px] font-medium text-[#B91C1C]">
                              {transferReceiptError}
                            </p>
                          )}
                        </div>
                      </div>
                    )}
                  </div>

                  <div>
                    <label htmlFor="chk-note" className="block text-xs font-medium text-[#344054]">
                      Referencias o notas (opcional)
                    </label>
                    <input
                      id="chk-note"
                      type="text"
                      maxLength={240}
                      value={deliveryNote}
                      onChange={(e) => setDeliveryNote(e.target.value)}
                      placeholder="Ej. Entre calles, horario, color preferido..."
                      className="mt-1 w-full rounded-lg border border-[#D0D5DD] px-3 py-2 text-xs focus:border-[var(--brand-primary)] focus:outline-none"
                    />
                  </div>

                  {!shopper && (
                    <div className="rounded-xl border border-[#E4E7EC] bg-[#F9FAFB] p-3 space-y-2">
                      <label className="flex items-center gap-2 text-xs font-medium text-[#111827] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={createAccountOnCheckout}
                          onChange={(e) => setCreateAccountOnCheckout(e.target.checked)}
                          style={{ accentColor: 'var(--brand-primary)' }}
                          className="h-4 w-4 rounded"
                        />
                        Guardar mi cuenta para próximas compras y rastreo
                      </label>
                      {createAccountOnCheckout && (
                        <input
                          type="password"
                          required
                          minLength={4}
                          value={checkoutPassword}
                          onChange={(e) => setCheckoutPassword(e.target.value)}
                          placeholder="Elige una contraseña (mín. 4 caracteres)"
                          className="w-full rounded-lg border border-[#D0D5DD] bg-white px-3 py-1.5 text-xs text-[#111827]"
                        />
                      )}
                    </div>
                  )}

                  {orderError && (
                    <p role="alert" className="text-xs font-medium text-[#B91C1C]">
                      {orderError}
                    </p>
                  )}
                </form>
              )}
            </div>

            {submittedOrders.length === 0 && bag.length > 0 && (
              <div className="border-t border-[#E4E7EC] p-5 space-y-2.5 bg-white">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-medium text-[#475467]">
                    Total ({bagCount} art.)
                  </span>
                  <span className="font-mono text-xl font-bold tabular-nums text-[#111827]">
                    {formatCurrency(bagTotal, displayCurrency)}
                  </span>
                </div>

                {bagStep === 'cart' ? (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        setOrderError(null);
                        setBagStep('checkout');
                      }}
                      className="flex w-full items-center justify-center gap-2 rounded-lg bg-[var(--brand-primary)] px-4 py-3 text-sm font-semibold text-[var(--brand-primary-text)] hover:bg-[var(--brand-primary-hover)]"
                    >
                      Continuar compra
                    </button>
                    {bagGroupedBySeller.length === 1 && primarySellerForShare?.contactPhone && (
                      <a
                        href={orderHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex w-full items-center justify-center gap-2 rounded-lg border border-[#D0D5DD] px-4 py-2 text-xs font-semibold text-[#15803D] hover:bg-[#F0FDF4]"
                      >
                        <MessageCircle className="h-4 w-4" />
                        O pedir rápido por WhatsApp
                      </a>
                    )}
                  </>
                ) : (
                  <button
                    type="submit"
                    form="checkout-form"
                    disabled={submittingOrder}
                    className="flex w-full items-center justify-center gap-2 rounded-lg bg-[var(--brand-primary)] px-4 py-3 text-sm font-semibold text-[var(--brand-primary-text)] hover:bg-[var(--brand-primary-hover)] disabled:opacity-60"
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    {submittingOrder ? 'Confirmando compra...' : 'Confirmar compra'}
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Mis compras & Live Order Tracking Drawer */}
      {ordersOpen && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/45">
          <button
            type="button"
            aria-label="Cerrar Mis compras"
            onClick={() => setOrdersOpen(false)}
            className="flex-1"
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="orders-title"
            className="flex h-full w-full max-w-md flex-col bg-white border-l border-[#E4E7EC]"
          >
            <div className="flex items-center justify-between border-b border-[#E4E7EC] px-5 py-4">
              <div>
                <h2 id="orders-title" className="text-lg font-bold text-[#111827] font-display">
                  Mis compras
                </h2>
                <p className="text-xs text-[#667085]">
                  Seguimiento en vivo de tus pedidos y envíos
                </p>
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => refreshTrackings(false)}
                  aria-label="Actualizar estado de pedidos"
                  className="rounded-lg p-1.5 text-[#475467] hover:bg-[#F2F4F7]"
                >
                  <RefreshCw className={`h-4 w-4 ${trackingsLoading ? 'animate-spin' : ''}`} />
                </button>
                <button
                  type="button"
                  onClick={() => setOrdersOpen(false)}
                  aria-label="Cerrar"
                  className="rounded-lg p-1.5 text-[#667085] hover:bg-[#F2F4F7]"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="md:hidden">
                  <PWAInstallButton
                    compact
                    label="Instalar App Tienda"
                    appTitle="Tienda Kaja"
                    showHelperFallback
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setUpdateModalOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#D0D5DD] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#344054] hover:bg-[#F9FAFB]"
                >
                  <RefreshCw className="h-3.5 w-3.5 text-[#EA580C]" />
                  <span>Actualizar app / APK</span>
                  {(appUpdater.hasApkUpdate || appUpdater.hasSwUpdate) && (
                    <span className="h-2 w-2 rounded-full bg-[#EA580C]" />
                  )}
                </button>
              </div>
              {notifPermission === 'default' ? (
                <div className="flex items-center justify-between gap-2 rounded-xl border border-[#FED7AA] bg-[#FFF7ED] px-3.5 py-2.5 text-xs text-[#9A3412]">
                  <span className="inline-flex items-center gap-1.5 font-medium">
                    <Bell className="h-3.5 w-3.5 shrink-0 text-[#EA580C]" />
                    Activa avisos cuando tu envío cambie de estado
                  </span>
                  <button
                    type="button"
                    onClick={handleEnableNotifications}
                    className="rounded-md bg-[#EA580C] px-2.5 py-1 text-[11px] font-bold text-white hover:bg-[#C2410C] shrink-0"
                  >
                    Activar
                  </button>
                </div>
              ) : notifPermission === 'granted' ? (
                <div className="flex items-center justify-between gap-2 rounded-xl border border-[#BBF7D0] bg-[#F0FDF4] px-3.5 py-2.5 text-xs text-[#166534]">
                  <span className="inline-flex items-center gap-1.5 font-medium">
                    <Bell className="h-3.5 w-3.5 shrink-0 text-[#15803D]" />
                    Avisos reales activos en este teléfono
                  </span>
                  <button
                    type="button"
                    onClick={handleSendTestNotification}
                    className="rounded-md border border-[#86EFAC] bg-white px-2.5 py-1 text-[11px] font-bold text-[#15803D] hover:bg-[#DCFCE7] shrink-0"
                  >
                    Probar aviso
                  </button>
                </div>
              ) : notifPermission === 'denied' ? (
                <div className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-3.5 py-2.5 text-[11px] text-[#B91C1C]">
                  Permiso de notificaciones bloqueado. Actívalo en el icono del candado de Chrome para recibir alertas de envío.
                </div>
              ) : null}
              {!shopper && trackedEntries.length === 0 && (
                <div className="rounded-xl border border-[#E4E7EC] bg-[#F9FAFB] p-4 text-center space-y-2.5">
                  <Package className="mx-auto h-7 w-7 text-[#98A2B3]" />
                  <p className="text-sm font-semibold text-[#111827]">
                    Inicia sesión o realiza una compra
                  </p>
                  <p className="text-xs text-[#667085]">
                    Con tu cuenta podrás ver tus compras y recibir seguimiento de envío.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setOrdersOpen(false);
                      openAuthModal('login');
                    }}
                    className="rounded-lg bg-[var(--brand-primary)] px-4 py-2 text-xs font-semibold text-[var(--brand-primary-text)]"
                  >
                    Entrar a mi cuenta
                  </button>
                </div>
              )}

              {trackings.length === 0 && trackedEntries.length > 0 && !trackingsLoading && (
                <p className="text-center text-xs text-[#667085] py-8">
                  Aún no hay actualizaciones registradas para tus pedidos recientes.
                </p>
              )}

              {trackings.map((ord) => {
                const shipMeta = ord.shippingStatus
                  ? getShippingStatusMeta(ord.shippingStatus)
                  : null;
                const sellerInfo = sellerMap.get(ord.tenantId);
                const statusBadge =
                  ord.status === 'paid'
                    ? { label: 'Cobrado en caja', cls: 'bg-[#DCFCE7] text-[#166534]' }
                    : ord.status === 'loaded'
                    ? { label: 'En caja', cls: 'bg-[#FEF3C7] text-[#92400E]' }
                    : ord.status === 'cancelled'
                    ? { label: 'Cancelado', cls: 'bg-[#FEE2E2] text-[#991B1B]' }
                    : { label: 'Recibido en tienda', cls: 'bg-[#E0F2FE] text-[#075985]' };

                return (
                  <div
                    key={`${ord.tenantId}-${ord.id}`}
                    className="rounded-xl border border-[#E4E7EC] bg-white p-4 space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-mono text-sm font-bold text-[#111827]">
                          {ord.folio}
                          {ord.saleFolio ? ` · Ticket ${ord.saleFolio}` : ''}
                        </p>
                        <p className="text-[11px] text-[#667085]">
                          {sellerInfo?.businessName || ord.tenantId} ·{' '}
                          {formatShortDate(ord.createdAt)} ·{' '}
                          {ord.deliveryMethod === 'domicilio'
                            ? 'Envío a domicilio'
                            : 'Retiro en tienda'}
                        </p>
                      </div>
                      <span
                        className={`rounded-md px-2 py-0.5 text-[11px] font-semibold shrink-0 ${statusBadge.cls}`}
                      >
                        {statusBadge.label}
                      </span>
                    </div>

                    {ord.itemsSummary && (
                      <p className="text-xs text-[#475467] line-clamp-2">{ord.itemsSummary}</p>
                    )}

                    {ord.hasTransferReceipt && (
                      <p className="inline-flex items-center gap-1.5 rounded-md bg-[#F0FDF4] border border-[#BBF7D0] px-2.5 py-1 text-[11px] font-semibold text-[#166534]">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Comprobante de transferencia enviado
                      </p>
                    )}

                    {shipMeta && (
                      <div className={`rounded-lg border px-3 py-2 text-xs space-y-1 ${shipMeta.toneClass}`}>
                        <p className="font-semibold inline-flex items-center gap-1.5">
                          <Truck className="h-3.5 w-3.5" />
                          Estado de envío: {shipMeta.label}
                        </p>
                        {ord.shippingCarrier && (
                          <p className="text-[11px]">Paquetería: {ord.shippingCarrier}</p>
                        )}
                        {ord.trackingNumber && (
                          <p className="text-[11px] font-mono font-semibold">
                            Guía: {ord.trackingNumber}
                          </p>
                        )}
                        {ord.estimatedDelivery && (
                          <p className="text-[11px]">Entrega est.: {ord.estimatedDelivery}</p>
                        )}
                      </div>
                    )}

                    {ord.statusHistory && ord.statusHistory.length > 0 && (
                      <div className="rounded-lg border border-[#E4E7EC] bg-[#F9FAFB] px-3 py-2.5">
                        <p className="text-[11px] font-semibold text-[#344054] mb-1.5">
                          Historial de seguimiento
                        </p>
                        <ol className="space-y-2 border-l-2 border-[#D0D5DD] pl-3">
                          {ord.statusHistory.map((ev, idx) => {
                            const isLatest = idx === ord.statusHistory!.length - 1;
                            return (
                              <li key={`${ev.createdAt}-${idx}`} className="relative text-[11px]">
                                <span
                                  className={`absolute -left-[17px] top-1 h-2 w-2 rounded-full ${
                                    isLatest ? 'bg-[var(--brand-primary)]' : 'bg-[#98A2B3]'
                                  }`}
                                />
                                <p className={`font-semibold ${isLatest ? 'text-[#111827]' : 'text-[#475467]'}`}>
                                  {ev.label}
                                </p>
                                {ev.note && (
                                  <p className="text-[#475467] leading-snug">{ev.note}</p>
                                )}
                                {(ev.carrier || ev.trackingNumber) && (
                                  <p className="font-mono text-[10px] text-[#667085]">
                                    {[ev.carrier, ev.trackingNumber ? `Guía: ${ev.trackingNumber}` : '']
                                      .filter(Boolean)
                                      .join(' · ')}
                                  </p>
                                )}
                                <p className="text-[10px] text-[#98A2B3]">
                                  {formatShortDate(ev.createdAt)}
                                </p>
                              </li>
                            );
                          })}
                        </ol>
                      </div>
                    )}

                    <div className="flex items-center justify-between pt-1 border-t border-[#F2F4F7] text-xs">
                      <span className="text-[#667085]">{ord.itemCount} art.</span>
                      <span className="font-mono font-bold text-[#111827]">
                        {formatCurrency(ord.estimatedTotal, ord.currency)}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {shippingToast && (
        <div
          role="status"
          className="fixed bottom-4 right-4 z-[60] max-w-sm rounded-xl border border-[#E4E7EC] bg-[#111827] px-4 py-3 text-white shadow-2xl"
        >
          <div className="flex items-start gap-3">
            <Truck className="h-4 w-4 text-[#FB923C] shrink-0 mt-0.5" />
            <div className="min-w-0 flex-1">
              <p className="text-xs font-bold">{shippingToast.title}</p>
              <p className="mt-0.5 text-[11px] text-[#E2E8F0] leading-snug">
                {shippingToast.message}
              </p>
              <button
                type="button"
                onClick={() => {
                  setShippingToast(null);
                  setUnreadShippingCount(0);
                  setOrdersOpen(true);
                }}
                className="mt-2 rounded-md bg-[#EA580C] px-2.5 py-1 text-[11px] font-bold text-white hover:bg-[#C2410C]"
              >
                Ver seguimiento
              </button>
            </div>
            <button
              type="button"
              onClick={() => setShippingToast(null)}
              aria-label="Cerrar notificación"
              className="text-[#94A3B8] hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}
      <AppUpdateModal
        open={updateModalOpen}
        onClose={() => setUpdateModalOpen(false)}
        role="tienda"
        appLabel="Tienda Kaja"
        accentColor="#EA580C"
        installedVersionCode={appUpdater.installedVersionCode}
        installedVersionName={appUpdater.installedVersionName}
        remoteRelease={appUpdater.remoteRelease}
        hasApkUpdate={appUpdater.hasApkUpdate}
        hasSwUpdate={appUpdater.hasSwUpdate}
        checking={appUpdater.checking}
        applyingWebUpdate={appUpdater.applyingWebUpdate}
        lastCheckedAt={appUpdater.lastCheckedAt}
        apkDownloadUrl={appUpdater.apkDownloadUrl}
        onCheckNow={appUpdater.checkNow}
        onApplyWebUpdate={appUpdater.applyWebUpdate}
        onMarkInstalled={appUpdater.markInstalledVersion}
      />
    </div>
  );
}
