import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  Bell,
  CreditCard,
  LogOut,
  Menu,
  Package,
  Palette,
  Receipt,
  RefreshCw,
  ShoppingCart,
  Store,
  Users,
  Volume2,
  VolumeX,
  Wallet,
  X,
} from 'lucide-react';
import type {
  ActiveTab,
  CartItem,
  CashClosure,
  CreditAccount,
  CreditFrequency,
  Customer,
  FulfillmentType,
  PaymentMethodAbono,
  PaymentMethodSale,
  PaymentRecord,
  PaymentSettings,
  PendingOrder,
  PendingOrderStatus,
  Product,
  Sale,
  ShippingStatus,
  Tenant,
  TenantDatabase,
  TenantMember,
  UserRole,
} from './types/pos';
import { SEED_DATABASES, SEED_TENANTS } from './data/seedData';
import {
  applyAbonoToCredit,
  buildBrandCssVars,
  buildCreditSchedule,
  buildPublicCatalogSnapshot,
  calculateCartTotals,
  canPerform,
  detectNewPendingOrders,
  evaluateLicenseStatus,
  formatCurrency,
  generateFolio,
  generateLicenseKey,
  getBrandCornerClasses,
  getBusinessInitials,
  getDefaultBrandingConfig,
  getDefaultTicketConfig,
  getEffectiveProductStock,
  getEffectiveUnitPrice,
  getShippingStatusMeta,
  getTenantClientUsername,
  hexToRgba,
  isProductOfferActive,
  isSuperAdminEmail,
  normalizeCustomerPhone,
  normalizeUsername,
  resolveBrandingConfig,
  resolveNotificationDeepLink,
  roleLabel,
  roundMoney,
  SUPER_ADMIN_EMAIL,
} from './utils/posMath';
import {
  getBrowserNotificationPermission,
  playSoftNotificationChime,
  requestBrowserNotificationPermission,
  sendBrowserNotification,
} from './utils/notifyUtils';
import { auth, signInWithGoogle, signOutUser, testConnection } from './lib/firebase';
import {
  deleteTenantDoc,
  deleteTenantSalesBatchCloud,
  ensureAdminMarker,
  fetchAllTenantsForAdmin,
  fetchStorefrontCustomerAccountsCloud,
  fetchUserTenants,
  loadLocalPendingOrders,
  loadTenantDatabaseFromCloud,
  savePaymentSettingsCloud,
  savePublicCatalogCloud,
  saveTenantToCloud,
  STORAGE_KEY_LOCAL_CUST_VAULTS,
  STORAGE_KEY_PENDING_ORDERS,
  subscribePendingOrdersCloud,
  subscribeTenantLicense,
  syncOrderTrackingShippingCloud,
  updateLocalOrderTracking,
  updateLocalPendingOrderStatus,
  updatePendingOrderStatusCloud,
  upsertTenantDoc,
} from './lib/firestoreStore';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LandingScreen } from './components/LandingScreen';
import { LicenseLockScreen } from './components/LicenseLockScreen';
import { POSView } from './components/POSView';
import { InventoryView } from './components/InventoryView';
import { CreditsView } from './components/CreditsView';
import { SalesView } from './components/SalesView';
import { UsersView } from './components/UsersView';
import { GatewayView } from './components/GatewayView';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallButton';
import { ShareCatalogModal } from './components/ShareCatalogModal';
import { AppUpdateModal } from './components/AppUpdateModal';
import { useAppUpdater } from './hooks/useAppUpdater';

const STORAGE_KEY_TENANTS = 'kajapos_tenants_v2';
const STORAGE_KEY_DBS = 'kajapos_dbs_v2';
const STORAGE_KEY_SESSION = 'kajapos_license_session_v1';
const STORAGE_KEY_LAST_MODE = 'kajapos_last_mode_v1';
const STORAGE_KEY_ACTIVE_TENANT = 'kajapos_active_tenant_v1';
const STORAGE_KEY_ACTIVE_TAB = 'kajapos_active_tab_v1';
const STORAGE_KEY_CASHIER_SESSIONS = 'kajapos_cashier_sessions_v1';
const STORAGE_KEY_SALES_SESSIONS = 'kajapos_sales_sessions_v1';
const STORAGE_KEY_ORDER_SOUND_MUTED = 'kajapos_order_sound_muted_v1';

interface SavedLicenseSession {
  tenantId: string;
  licenseKey: string;
  clientUsername: string;
  activatedAt: string;
}

function loadSavedSession(): SavedLicenseSession | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_SESSION);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SavedLicenseSession;
    if (!parsed?.tenantId || !parsed?.licenseKey || !parsed?.clientUsername) return null;
    return parsed;
  } catch {
    return null;
  }
}

function saveSession(session: SavedLicenseSession | null) {
  try {
    if (session) localStorage.setItem(STORAGE_KEY_SESSION, JSON.stringify(session));
    else localStorage.removeItem(STORAGE_KEY_SESSION);
  } catch {
    // Ignore storage errors
  }
}

function loadLocal<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function emptyDatabase(businessName: string, ownerEmail: string, ownerUid: string): TenantDatabase {
  const now = new Date().toISOString();
  return {
    products: [],
    customers: [],
    sales: [],
    credits: [],
    payments: [],
    cashClosures: [],
    members: [
      {
        id: `mem-${Date.now()}`,
        uid: ownerUid,
        email: ownerEmail,
        name: ownerEmail.split('@')[0] || 'Titular',
        role: 'owner',
        active: true,
        pin: '1234',
        createdAt: now,
      },
    ],
    settings: {
      enableCash: true,
      enableCardTerminal: true,
      enableStripe: false,
      stripePublicKey: '',
      enableMercadoPago: true,
      mercadoPagoLink: '',
      enableTransfer: true,
      bankName: '',
      bankAccount: '',
      beneficiary: businessName,
      taxEnabled: true,
      taxRate: 16,
      ticket: getDefaultTicketConfig(businessName),
      branding: getDefaultBrandingConfig(businessName),
      updatedAt: now,
    },
  };
}

function KajaPOSApp() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [licenseSession, setLicenseSession] = useState<SavedLicenseSession | null>(() => {
    const saved = loadSavedSession();
    if (!saved) return null;
    const storedTenants = loadLocal<Tenant[]>(STORAGE_KEY_TENANTS, SEED_TENANTS);
    const exists = storedTenants.some(
      (t) =>
        t.id === saved.tenantId &&
        t.licenseKey.toUpperCase() === saved.licenseKey.toUpperCase()
    );
    return exists ? saved : null;
  });

  const [mode, setMode] = useState<'landing' | 'demo' | 'cloud'>(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      if (params.get('autostart') === '1') return 'demo';
    }
    const saved = loadSavedSession();
    if (saved) {
      const storedTenants = loadLocal<Tenant[]>(STORAGE_KEY_TENANTS, SEED_TENANTS);
      const exists = storedTenants.some(
        (t) =>
          t.id === saved.tenantId &&
          t.licenseKey.toUpperCase() === saved.licenseKey.toUpperCase()
      );
      if (exists) return 'demo';
    }
    if (loadLocal<string>(STORAGE_KEY_LAST_MODE, '') === 'demo') return 'demo';
    return 'landing';
  });

  const [tenants, setTenants] = useState<Tenant[]>(() =>
    loadLocal(STORAGE_KEY_TENANTS, SEED_TENANTS)
  );
  const [databases, setDatabases] = useState<Record<string, TenantDatabase>>(() =>
    loadLocal(STORAGE_KEY_DBS, SEED_DATABASES)
  );
  const [activeTenantId, setActiveTenantId] = useState<string>(() => {
    const stored = loadLocal<Tenant[]>(STORAGE_KEY_TENANTS, SEED_TENANTS);
    const saved = loadSavedSession();
    if (saved) {
      const matched = stored.find(
        (t) =>
          t.id === saved.tenantId &&
          t.licenseKey.toUpperCase() === saved.licenseKey.toUpperCase()
      );
      if (matched) return matched.id;
    }
    const lastId = loadLocal<string>(STORAGE_KEY_ACTIVE_TENANT, '');
    if (lastId && stored.some((t) => t.id === lastId)) return lastId;
    return stored[0]?.id || SEED_TENANTS[0].id;
  });
  const [activeTab, setActiveTab] = useState<ActiveTab>(() => {
    if (typeof window !== 'undefined') {
      const p = new URLSearchParams(window.location.search);
      if (p.get('pedidos') === '1') return 'pos';
    }
    const savedTab = loadLocal<string>(STORAGE_KEY_ACTIVE_TAB, 'pos');
    const valid: ActiveTab[] = ['pos', 'inventory', 'credits', 'sales', 'users', 'gateway'];
    return valid.includes(savedTab as ActiveTab) ? (savedTab as ActiveTab) : 'pos';
  });
  const [cashierSessions, setCashierSessions] = useState<Record<string, string>>(() =>
    loadLocal<Record<string, string>>(STORAGE_KEY_CASHIER_SESSIONS, {})
  );
  const [salesSessions, setSalesSessions] = useState<Record<string, string>>(() =>
    loadLocal<Record<string, string>>(STORAGE_KEY_SALES_SESSIONS, {})
  );
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [shareCatalogOpen, setShareCatalogOpen] = useState(false);
  const [pendingOrders, setPendingOrders] = useState<PendingOrder[]>([]);
  const [openOrdersSignal, setOpenOrdersSignal] = useState(() => {
    if (typeof window !== 'undefined') {
      const p = new URLSearchParams(window.location.search);
      if (p.get('pedidos') === '1') return 1;
    }
    return 0;
  });
  const [orderBellOpen, setOrderBellOpen] = useState(false);
  const [unreadOrderAlerts, setUnreadOrderAlerts] = useState(0);
  const [alertSoundMuted, setAlertSoundMuted] = useState<boolean>(() =>
    loadLocal<boolean>(STORAGE_KEY_ORDER_SOUND_MUTED, false)
  );
  const [notifPermission, setNotifPermission] = useState(() =>
    getBrowserNotificationPermission()
  );
  const [notifBannerDismissed, setNotifBannerDismissed] = useState(false);
  const [updateModalOpen, setUpdateModalOpen] = useState(false);
  const appUpdater = useAppUpdater('vendedor');
  const [toast, setToast] = useState<string | null>(null);
  const [toastAction, setToastAction] = useState<{ label: string; onClick: () => void } | null>(
    null
  );
  const [cloudLoading, setCloudLoading] = useState(false);

  const seenOrderIdsRef = useRef<Set<string> | null>(null);
  const alertSoundMutedRef = useRef(alertSoundMuted);
  const orderBellRef = useRef<HTMLDivElement | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  useEffect(() => {
    alertSoundMutedRef.current = alertSoundMuted;
    try {
      localStorage.setItem(STORAGE_KEY_ORDER_SOUND_MUTED, JSON.stringify(alertSoundMuted));
    } catch {
      // Ignore storage errors
    }
  }, [alertSoundMuted]);

  useEffect(() => {
    if (!orderBellOpen) return;
    const onDocClick = (e: MouseEvent) => {
      if (orderBellRef.current && !orderBellRef.current.contains(e.target as Node)) {
        setOrderBellOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, [orderBellOpen]);

  const showToast = useCallback(
    (msg: string, action?: { label: string; onClick: () => void }) => {
      setToast(msg);
      setToastAction(action || null);
      if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = window.setTimeout(
        () => {
          setToast((cur) => (cur === msg ? null : cur));
          setToastAction(null);
        },
        action ? 6500 : 2800
      );
    },
    []
  );

  // Persist navigation & session state so refreshes never force logging in again
  useEffect(() => {
    try {
      if (mode === 'demo') localStorage.setItem(STORAGE_KEY_LAST_MODE, JSON.stringify('demo'));
      else if (mode === 'landing') localStorage.removeItem(STORAGE_KEY_LAST_MODE);
      localStorage.setItem(STORAGE_KEY_ACTIVE_TENANT, JSON.stringify(activeTenantId));
      localStorage.setItem(STORAGE_KEY_ACTIVE_TAB, JSON.stringify(activeTab));
      localStorage.setItem(STORAGE_KEY_CASHIER_SESSIONS, JSON.stringify(cashierSessions));
      localStorage.setItem(STORAGE_KEY_SALES_SESSIONS, JSON.stringify(salesSessions));
    } catch {
      // Ignore storage quota errors
    }
  }, [mode, activeTenantId, activeTab, cashierSessions, salesSessions]);

  // Persist demo state locally
  useEffect(() => {
    if (mode !== 'cloud') {
      try {
        localStorage.setItem(STORAGE_KEY_TENANTS, JSON.stringify(tenants));
        localStorage.setItem(STORAGE_KEY_DBS, JSON.stringify(databases));
      } catch {
        // Ignore storage quota errors
      }
    }
  }, [tenants, databases, mode]);

  // Listen to incoming customer self-orders (Firestore live sync in cloud mode + localStorage cross-tab in demo)
  useEffect(() => {
    const tid = activeTenantId;
    seenOrderIdsRef.current = null;
    setUnreadOrderAlerts(0);
    setOrderBellOpen(false);

    if (!tid || mode === 'landing') {
      setPendingOrders([]);
      return;
    }

    const handleIncomingOrders = (orders: PendingOrder[]) => {
      setPendingOrders(orders);
      const prevSeen = seenOrderIdsRef.current;
      const nextSeen = new Set(orders.map((o) => o.id));
      seenOrderIdsRef.current = nextSeen;

      if (prevSeen === null) return;
      const newOrders = detectNewPendingOrders(prevSeen, orders);
      if (newOrders.length > 0) {
        const latest = newOrders[0];
        setUnreadOrderAlerts((prev) => prev + newOrders.length);
        if (!alertSoundMutedRef.current) {
          playSoftNotificationChime();
        }
        const totalLabel = formatCurrency(latest.estimatedTotal, latest.currency);
        const title =
          newOrders.length === 1
            ? `Nuevo pedido web · ${latest.folio}`
            : `${newOrders.length} nuevos pedidos web`;
        const body =
          newOrders.length === 1
            ? `${latest.customerName} pidió ${latest.itemCount} art. (${totalLabel})`
            : `Último: ${latest.customerName} · ${totalLabel}`;
        sendBrowserNotification(title, body, {
          tag: `kajapos-order-${latest.id}`,
          url: resolveNotificationDeepLink('vendedor'),
          icon: '/pwa-192x192.png',
        });
        showToast(`${title}: ${latest.customerName} (${totalLabel})`, {
          label: 'Ver pedido',
          onClick: () => {
            setActiveTab('pos');
            setUnreadOrderAlerts(0);
            setOpenOrdersSignal((s) => s + 1);
          },
        });
      }
    };

    const mergeLocal = () => {
      const localList = loadLocalPendingOrders(tid).filter(
        (o) => o.status === 'pending' || o.status === 'loaded'
      );
      handleIncomingOrders(localList);
    };

    if (mode === 'cloud') {
      const unsub = subscribePendingOrdersCloud(tid, (cloudOrders) => {
        handleIncomingOrders(cloudOrders);
      });
      return () => unsub();
    }

    mergeLocal();
    const onStorage = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY_PENDING_ORDERS) mergeLocal();
    };
    window.addEventListener('storage', onStorage);
    const interval = window.setInterval(mergeLocal, 2500);
    return () => {
      window.removeEventListener('storage', onStorage);
      window.clearInterval(interval);
    };
  }, [activeTenantId, mode, showToast]);

  // Sync self-registered storefront customers into POS Clientes automatically
  useEffect(() => {
    const tid = activeTenantId;
    if (!tid || mode === 'landing') return;
    let cancelled = false;

    const syncStoreCustomers = async () => {
      if (mode === 'cloud' && !user) return;
      try {
        const accounts = await fetchStorefrontCustomerAccountsCloud(tid);
        if (cancelled || accounts.length === 0) return;

        setDatabases((prev) => {
          const curDb = prev[tid];
          if (!curDb) return prev;
          const existingAccountIds = new Set(
            curDb.customers.map((c) => c.accountId).filter((v): v is string => Boolean(v))
          );
          const existingPhones = new Set(
            curDb.customers.map((c) => normalizeCustomerPhone(c.phone)).filter(Boolean)
          );

          const toAdd: Customer[] = [];
          for (const acc of accounts) {
            const normPhone = normalizeCustomerPhone(acc.phone);
            if (existingAccountIds.has(acc.id) || (normPhone && existingPhones.has(normPhone))) {
              continue;
            }
            existingAccountIds.add(acc.id);
            if (normPhone) existingPhones.add(normPhone);
            toAdd.push({
              id: acc.id,
              accountId: acc.id,
              name: acc.name,
              phone: acc.phone,
              ...(acc.email ? { email: acc.email } : {}),
              ...(acc.shippingAddress ? { address: acc.shippingAddress } : {}),
              creditLimit: 0,
              usedCredit: 0,
              notes: 'Cliente registrado desde tienda en línea',
              createdAt: acc.createdAt,
            });
          }

          if (toAdd.length === 0) return prev;
          if (mode === 'cloud') {
            for (const c of toAdd) {
              upsertTenantDoc(tid, 'customers', c).catch(console.error);
            }
          }
          return {
            ...prev,
            [tid]: {
              ...curDb,
              customers: [...toAdd, ...curDb.customers],
            },
          };
        });
      } catch {
        // Ignore if non-owner role doesn't have list permission on customerAccounts
      }
    };

    syncStoreCustomers();
    const onStorage = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY_LOCAL_CUST_VAULTS) syncStoreCustomers();
    };
    window.addEventListener('storage', onStorage);
    return () => {
      cancelled = true;
      window.removeEventListener('storage', onStorage);
    };
  }, [activeTenantId, mode, user]);

  // Startup Firebase connectivity check + Auth state listener
  useEffect(() => {
    if (!auth) {
      setAuthReady(true);
      return;
    }
    testConnection().catch(() => {});
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (nextUser) {
        setCloudLoading(true);
        try {
          const email = nextUser.email || '';
          const isAdmin = isSuperAdminEmail(email);
          if (isAdmin) {
            await ensureAdminMarker(nextUser.uid, email);
          }
          const loaded = isAdmin
            ? await fetchAllTenantsForAdmin()
            : await fetchUserTenants(nextUser.uid);

          if (loaded.length > 0) {
            setTenants(loaded);
            setActiveTenantId(loaded[0].id);
            setMode('cloud');
          } else {
            // Provision initial independent cloud tenant for new owner
            const now = new Date().toISOString();
            const exp = new Date();
            exp.setDate(exp.getDate() + 30);
            const firstTenant: Tenant = {
              id: `neg-${nextUser.uid.slice(0, 8)}-${Date.now().toString(36)}`,
              businessName: 'Mi Negocio Principal',
              licenseKey: generateLicenseKey(),
              status: 'active',
              plan: 'mensual',
              ownerEmail: email,
              ownerUid: nextUser.uid,
              maxUsers: 5,
              currency: 'MXN',
              monthlyFee: 399,
              expiresAt: exp.toISOString(),
              createdAt: now,
              updatedAt: now,
            };
            const ownerMem: TenantMember = {
              id: nextUser.uid,
              uid: nextUser.uid,
              email,
              name: nextUser.displayName || email.split('@')[0] || 'Titular',
              role: 'owner',
              active: true,
              pin: '1234',
              createdAt: now,
            };
            await saveTenantToCloud(firstTenant, ownerMem);
            const seedDb = emptyDatabase(firstTenant.businessName, email, nextUser.uid);
            seedDb.members = [ownerMem];
            await savePaymentSettingsCloud(firstTenant.id, seedDb.settings);
            setTenants([firstTenant]);
            setDatabases({ [firstTenant.id]: seedDb });
            setActiveTenantId(firstTenant.id);
            setMode('cloud');
          }
        } catch (err) {
          console.error(err);
          setAuthError('No se pudo sincronizar la nube. Puedes continuar en modo demo local.');
        } finally {
          setCloudLoading(false);
        }
      }
    });
    return unsub;
  }, []);

  // Live Firestore license kill-switch + database load when in cloud mode
  useEffect(() => {
    if (mode !== 'cloud' || !authReady || !user || !activeTenantId) return;
    let cancelled = false;
    loadTenantDatabaseFromCloud(activeTenantId)
      .then((dbData) => {
        if (cancelled) return;
        const tenantObj = tenants.find((t) => t.id === activeTenantId);
        const fallback = emptyDatabase(
          tenantObj?.businessName || 'Mi Negocio',
          user.email || '',
          user.uid
        );
        setDatabases((prev) => ({
          ...prev,
          [activeTenantId]: {
            products: dbData.products,
            customers: dbData.customers,
            sales: dbData.sales,
            credits: dbData.credits,
            payments: dbData.payments,
            cashClosures: dbData.cashClosures || [],
            members: dbData.members.length > 0 ? dbData.members : fallback.members,
            settings: dbData.settings ?? fallback.settings,
          },
        }));
      })
      .catch((err) => console.error(err));

    const unsubLicense = subscribeTenantLicense(activeTenantId, (updatedTenant) => {
      if (!updatedTenant) return;
      setTenants((prev) =>
        prev.map((t) => (t.id === updatedTenant.id ? updatedTenant : t))
      );
    });

    return () => {
      cancelled = true;
      unsubLicense();
    };
  }, [mode, authReady, user, activeTenantId]);

  const activeTenant = useMemo(
    () => tenants.find((t) => t.id === activeTenantId) || tenants[0],
    [tenants, activeTenantId]
  );

  const activeDb: TenantDatabase = useMemo(() => {
    if (!activeTenant) {
      return emptyDatabase('KajaPOS', SUPER_ADMIN_EMAIL, 'demo-owner');
    }
    return (
      databases[activeTenant.id] ||
      emptyDatabase(activeTenant.businessName, activeTenant.ownerEmail, activeTenant.ownerUid)
    );
  }, [databases, activeTenant]);

  const activeCashier: TenantMember | null = useMemo(() => {
    if (!activeTenant) return null;
    const savedId = cashierSessions[activeTenant.id];
    if (!savedId) return null;
    return activeDb.members.find((m) => m.id === savedId && m.active) || null;
  }, [activeTenant, cashierSessions, activeDb.members]);

  const activeSalesMember: TenantMember | null = useMemo(() => {
    if (!activeTenant) return null;
    const savedId = salesSessions[activeTenant.id];
    if (!savedId) return null;
    return activeDb.members.find((m) => m.id === savedId && m.active) || null;
  }, [activeTenant, salesSessions, activeDb.members]);

  const isSuperAdmin = useMemo(() => {
    if (mode === 'demo' && !licenseSession) return true;
    return isSuperAdminEmail(user?.email);
  }, [mode, user, licenseSession]);

  const currentRole: UserRole = useMemo(() => {
    if (isSuperAdmin || licenseSession) return 'owner';
    const member = activeDb.members.find(
      (m) => m.uid === user?.uid || (m.email || '').toLowerCase() === (user?.email || '').toLowerCase()
    );
    return member?.role || 'owner';
  }, [isSuperAdmin, licenseSession, activeDb.members, user]);

  const currentUserName = useMemo(() => {
    if (user?.displayName) return user.displayName;
    const owner = activeDb.members.find((m) => m.role === 'owner');
    if (owner?.name) return owner.name;
    if (licenseSession) return `@${licenseSession.clientUsername}`;
    return 'Administrador';
  }, [user, activeDb.members, licenseSession]);

  const licenseEval = useMemo(
    () => (activeTenant ? evaluateLicenseStatus(activeTenant) : { usable: false, reason: 'expired' as const, label: 'Pausada', daysLeft: 0 }),
    [activeTenant]
  );

  const activeBranding = useMemo(
    () =>
      resolveBrandingConfig(
        activeTenant?.businessName || 'KajaPOS',
        activeDb.settings.branding,
        activeDb.settings.ticket
      ),
    [activeTenant?.businessName, activeDb.settings.branding, activeDb.settings.ticket]
  );

  const brandCssVars = useMemo(() => buildBrandCssVars(activeBranding), [activeBranding]);
  const brandCorner = useMemo(
    () => getBrandCornerClasses(activeBranding.cornerStyle),
    [activeBranding.cornerStyle]
  );
  const displayBrandName = activeBranding.brandName || activeTenant?.businessName || 'KajaPOS';

  const updateActiveDb = useCallback(
    (updater: (prev: TenantDatabase) => TenantDatabase) => {
      if (!activeTenant) return;
      const tid = activeTenant.id;
      setDatabases((prev) => {
        const current =
          prev[tid] ||
          emptyDatabase(activeTenant.businessName, activeTenant.ownerEmail, activeTenant.ownerUid);
        return { ...prev, [tid]: updater(current) };
      });
    },
    [activeTenant]
  );

  const handleGoogleLogin = async () => {
    setAuthLoading(true);
    setAuthError(null);
    try {
      await signInWithGoogle();
    } catch (err) {
      setAuthError(
        err instanceof Error ? err.message : 'No se pudo completar el inicio de sesión con Google.'
      );
    } finally {
      setAuthLoading(false);
    }
  };

  const handleCheckClientUsername = (
    rawUsername: string
  ): { ok: true; username: string; businessName: string } | { ok: false; error: string } => {
    const clean = normalizeUsername(rawUsername);
    if (!clean) {
      return { ok: false, error: 'Ingresa un usuario válido (letras, números, punto o guion).' };
    }
    const match = tenants.find((t) => getTenantClientUsername(t) === clean);
    if (!match) {
      return {
        ok: false,
        error: `No se encontró ninguna sucursal con el usuario @${clean}.`,
      };
    }
    return {
      ok: true,
      username: getTenantClientUsername(match),
      businessName: match.businessName,
    };
  };

  const handleUnlockWithKey = (
    rawUsername: string,
    licenseKey: string
  ): { ok: boolean; error?: string } => {
    const cleanUser = normalizeUsername(rawUsername);
    const cleanKey = licenseKey.trim().toUpperCase();
    const match = tenants.find((t) => getTenantClientUsername(t) === cleanUser);
    if (!match) {
      return { ok: false, error: 'Usuario no encontrado. Verifica e intenta de nuevo.' };
    }
    if (match.licenseKey.toUpperCase() !== cleanKey) {
      return {
        ok: false,
        error: `La clave ingresada no corresponde al usuario @${cleanUser}.`,
      };
    }
    const nextSession: SavedLicenseSession = {
      tenantId: match.id,
      licenseKey: match.licenseKey,
      clientUsername: cleanUser,
      activatedAt: new Date().toISOString(),
    };
    saveSession(nextSession);
    setLicenseSession(nextSession);
    setActiveTenantId(match.id);
    setMode('demo');
    setActiveTab('pos');
    showToast(`Bienvenido a ${match.businessName}.`);
    return { ok: true };
  };

  const handleLogout = async () => {
    saveSession(null);
    setLicenseSession(null);
    setCashierSessions({});
    setSalesSessions({});
    try {
      localStorage.removeItem(STORAGE_KEY_LAST_MODE);
      localStorage.removeItem(STORAGE_KEY_ACTIVE_TAB);
      localStorage.removeItem(STORAGE_KEY_CASHIER_SESSIONS);
      localStorage.removeItem(STORAGE_KEY_SALES_SESSIONS);
    } catch {
      // Ignore storage errors
    }
    if (mode === 'cloud') {
      await signOutUser();
    }
    setMode('landing');
    setActiveTab('pos');
  };

  // --- Domain actions ---
  const handleCompleteSale = (payload: {
    items: CartItem[];
    discount: number;
    taxApplied: boolean;
    paymentMethod: PaymentMethodSale;
    customerId?: string;
    customerName: string;
    customerPhone?: string;
    amountPaid?: number;
    changeDue?: number;
    pendingOrderId?: string;
    creditConfig?: {
      downPayment: number;
      installmentCount: number;
      frequency: CreditFrequency;
      interestRate: number;
    };
    gatewayRef?: string;
    fulfillmentType?: FulfillmentType;
    shippingStatus?: ShippingStatus;
    shippingCarrier?: string;
    trackingNumber?: string;
    estimatedDelivery?: string;
    shippingNotes?: string;
  }): Sale | null => {
    if (!activeTenant) return null;
    const totals = calculateCartTotals(
      payload.items,
      payload.discount,
      payload.taxApplied,
      activeDb.settings.taxRate
    );
    const now = new Date().toISOString();
    const folio = generateFolio('VTA', activeDb.sales.length + 1);
    const lineItems = payload.items.map(({ product, quantity }) => {
      const offerActive = isProductOfferActive(product);
      const unitPrice = getEffectiveUnitPrice(product);
      return {
        productId: product.id,
        name: product.name,
        sku: product.sku,
        quantity,
        unitPrice,
        lineTotal: roundMoney(unitPrice * quantity),
        ...(product.description?.trim()
          ? { description: product.description.trim().slice(0, 600) }
          : {}),
        ...(offerActive ? { originalUnitPrice: roundMoney(product.price) } : {}),
        ...(offerActive && product.offerLabel ? { offerLabel: product.offerLabel.slice(0, 40) } : {}),
        ...(product.taxMode ? { taxMode: product.taxMode } : {}),
        ...(product.taxRate !== undefined ? { taxRate: product.taxRate } : {}),
        ...(product.isBackorder ? { isBackorder: true } : {}),
        ...(product.isBackorder && product.leadTime ? { leadTime: product.leadTime } : {}),
      };
    });
    const hasBackorder = payload.items.some((i) => i.product.isBackorder);
    const fulfillmentType: FulfillmentType =
      payload.fulfillmentType || (hasBackorder ? 'pedido' : 'inmediata');

    const sale: Sale = {
      id: `sale-${Date.now()}`,
      folio,
      customerId: payload.customerId,
      customerName: payload.customerName,
      customerPhone: payload.customerPhone,
      ...(payload.pendingOrderId ? { pendingOrderId: payload.pendingOrderId } : {}),
      cashierName: activeCashier?.name || currentUserName,
      cashierUid: activeCashier?.id || user?.uid || 'demo-owner',
      subtotal: totals.subtotal,
      discount: totals.discount,
      tax: totals.tax,
      total: totals.total,
      amountPaid: payload.amountPaid,
      changeDue: payload.changeDue,
      paymentMethod: payload.paymentMethod,
      status: payload.paymentMethod === 'credito' ? 'credito_activo' : 'completada',
      itemCount: totals.itemCount,
      itemsSummary: payload.items.map((i) => `${i.quantity}x ${i.product.name}`).join(', '),
      items: lineItems,
      ...(fulfillmentType === 'pedido'
        ? {
            fulfillmentType: 'pedido' as const,
            shippingStatus: payload.shippingStatus || ('por_pedir' as const),
            ...(payload.shippingCarrier ? { shippingCarrier: payload.shippingCarrier.slice(0, 60) } : {}),
            ...(payload.trackingNumber ? { trackingNumber: payload.trackingNumber.slice(0, 80) } : {}),
            ...(payload.estimatedDelivery ? { estimatedDelivery: payload.estimatedDelivery.slice(0, 40) } : {}),
            ...(payload.shippingNotes ? { shippingNotes: payload.shippingNotes.slice(0, 240) } : {}),
            shippingUpdatedAt: now,
          }
        : {}),
      createdAt: now,
    };

    const deductedByProductId: Record<string, number> = {};
    for (const item of payload.items) {
      if (item.product.isBackorder) continue;
      if (item.product.isKit && item.product.kitItems && item.product.kitItems.length > 0) {
        for (const comp of item.product.kitItems) {
          const qtyToDeduct = Math.max(1, Math.floor(comp.quantity)) * item.quantity;
          deductedByProductId[comp.productId] =
            (deductedByProductId[comp.productId] || 0) + qtyToDeduct;
        }
      } else {
        deductedByProductId[item.product.id] =
          (deductedByProductId[item.product.id] || 0) + item.quantity;
      }
    }

    const baseUpdated: Product[] = activeDb.products.map((p) => {
      const deduct = deductedByProductId[p.id];
      if (!deduct) return p;
      return { ...p, stock: Math.max(0, p.stock - deduct), updatedAt: now };
    });

    // Keep stored stock on kits synced with their live component availability
    const touchedIds = new Set<string>(Object.keys(deductedByProductId));
    const updatedProducts: Product[] = baseUpdated.map((p) => {
      if (!p.isKit) return p;
      const syncedStock = getEffectiveProductStock(p, baseUpdated);
      if (syncedStock !== p.stock) {
        touchedIds.add(p.id);
        return { ...p, stock: syncedStock, updatedAt: now };
      }
      return p;
    });

    let newCredit: CreditAccount | null = null;
    let updatedCustomers = activeDb.customers;
    if (payload.paymentMethod === 'credito' && payload.creditConfig && payload.customerId) {
      const sch = buildCreditSchedule({
        principal: totals.total,
        downPayment: payload.creditConfig.downPayment,
        interestRatePercent: payload.creditConfig.interestRate,
        installmentCount: payload.creditConfig.installmentCount,
        frequency: payload.creditConfig.frequency,
        startDateIso: now,
      });
      newCredit = {
        id: `cred-${Date.now()}`,
        saleFolio: folio,
        customerId: payload.customerId,
        customerName: payload.customerName,
        principal: totals.total,
        downPayment: payload.creditConfig.downPayment,
        interestRate: payload.creditConfig.interestRate,
        totalAmount: sch.totalAmount,
        paidAmount: payload.creditConfig.downPayment,
        balance: sch.balance,
        frequency: payload.creditConfig.frequency,
        installmentCount: payload.creditConfig.installmentCount,
        installmentAmount: sch.installmentAmount,
        nextDueDate: sch.nextDueDate,
        status: sch.balance <= 0 ? 'liquidado' : 'activo',
        installments: sch.installments,
        createdAt: now,
        updatedAt: now,
      };
      updatedCustomers = activeDb.customers.map((c) =>
        c.id === payload.customerId
          ? { ...c, usedCredit: roundMoney(c.usedCredit + sch.balance) }
          : c
      );
    }

    updateActiveDb((prev) => ({
      ...prev,
      products: updatedProducts,
      customers: updatedCustomers,
      sales: [sale, ...prev.sales],
      credits: newCredit ? [newCredit, ...prev.credits] : prev.credits,
    }));

    if (mode === 'cloud') {
      upsertTenantDoc(activeTenant.id, 'sales', sale).catch(console.error);
      for (const pid of touchedIds) {
        const up = updatedProducts.find((p) => p.id === pid);
        if (up) upsertTenantDoc(activeTenant.id, 'products', up).catch(console.error);
      }
      if (newCredit) {
        upsertTenantDoc(activeTenant.id, 'credits', newCredit).catch(console.error);
        const upCust = updatedCustomers.find((c) => c.id === payload.customerId);
        if (upCust) upsertTenantDoc(activeTenant.id, 'customers', upCust).catch(console.error);
      }
      savePublicCatalogCloud(
        buildPublicCatalogSnapshot(activeTenant, updatedProducts, activeDb.settings)
      ).catch(console.error);
    }

    if (payload.pendingOrderId) {
      updateLocalPendingOrderStatus(payload.pendingOrderId, 'paid');
      setPendingOrders((prev) => prev.filter((o) => o.id !== payload.pendingOrderId));
      const paidExtra = {
        saleFolio: folio,
        ...(sale.shippingStatus
          ? { shippingStatus: sale.shippingStatus }
          : { shippingStatus: 'listo' as ShippingStatus }),
        ...(payload.shippingCarrier ? { shippingCarrier: payload.shippingCarrier } : {}),
        ...(payload.trackingNumber ? { trackingNumber: payload.trackingNumber } : {}),
        ...(payload.estimatedDelivery ? { estimatedDelivery: payload.estimatedDelivery } : {}),
      };
      updateLocalOrderTracking(payload.pendingOrderId, { status: 'paid', ...paidExtra });
      if (mode === 'cloud') {
        updatePendingOrderStatusCloud(
          activeTenant.id,
          payload.pendingOrderId,
          'paid',
          paidExtra
        ).catch(console.error);
      }
    }

    showToast(`Venta ${folio} registrada correctamente.`);
    return sale;
  };

  const handleUpdatePendingOrderStatus = (orderId: string, status: PendingOrderStatus) => {
    if (!activeTenant) return;
    updateLocalPendingOrderStatus(orderId, status);
    updateLocalOrderTracking(orderId, { status });
    setPendingOrders((prev) =>
      status === 'paid' || status === 'cancelled'
        ? prev.filter((o) => o.id !== orderId)
        : prev.map((o) => (o.id === orderId ? { ...o, status } : o))
    );
    if (mode === 'cloud') {
      updatePendingOrderStatusCloud(activeTenant.id, orderId, status).catch(console.error);
    }
  };

  const handleUpdateSaleShipping = (
    saleId: string,
    patch: {
      fulfillmentType: FulfillmentType;
      shippingStatus: ShippingStatus;
      shippingCarrier?: string;
      trackingNumber?: string;
      estimatedDelivery?: string;
      shippingNotes?: string;
    }
  ) => {
    if (!activeTenant) return;
    const target = activeDb.sales.find((s) => s.id === saleId);
    if (!target) return;
    const now = new Date().toISOString();
    const updated: Sale = {
      ...target,
      fulfillmentType: patch.fulfillmentType,
      shippingStatus: patch.shippingStatus,
      shippingCarrier: patch.shippingCarrier?.slice(0, 60) || undefined,
      trackingNumber: patch.trackingNumber?.slice(0, 80) || undefined,
      estimatedDelivery: patch.estimatedDelivery?.slice(0, 40) || undefined,
      shippingNotes: patch.shippingNotes?.slice(0, 240) || undefined,
      shippingUpdatedAt: now,
    };
    updateActiveDb((prev) => ({
      ...prev,
      sales: prev.sales.map((s) => (s.id === saleId ? updated : s)),
    }));
    if (mode === 'cloud') {
      upsertTenantDoc(activeTenant.id, 'sales', updated).catch(console.error);
    }
    if (updated.pendingOrderId) {
      updateLocalOrderTracking(
        updated.pendingOrderId,
        {
          status: 'paid',
          shippingStatus: patch.shippingStatus,
          shippingCarrier: updated.shippingCarrier,
          trackingNumber: updated.trackingNumber,
          estimatedDelivery: updated.estimatedDelivery,
          saleFolio: updated.folio,
        },
        {
          status: patch.shippingStatus,
          label: getShippingStatusMeta(patch.shippingStatus).label,
          createdAt: now,
          ...(updated.shippingNotes ? { note: updated.shippingNotes } : {}),
          ...(updated.shippingCarrier ? { carrier: updated.shippingCarrier } : {}),
          ...(updated.trackingNumber ? { trackingNumber: updated.trackingNumber } : {}),
        }
      );
      if (mode === 'cloud') {
        syncOrderTrackingShippingCloud(activeTenant.id, updated.pendingOrderId, {
          shippingStatus: patch.shippingStatus,
          shippingCarrier: updated.shippingCarrier,
          trackingNumber: updated.trackingNumber,
          estimatedDelivery: updated.estimatedDelivery,
          shippingNotes: updated.shippingNotes,
          saleFolio: updated.folio,
        }).catch(console.error);
      }
    }
    showToast(`Envío de ${updated.folio} actualizado.`);
  };

  const handleDeleteSale = (saleId: string) => {
    if (!activeTenant) return;
    const target = activeDb.sales.find((s) => s.id === saleId);
    if (!target) return;
    updateActiveDb((prev) => ({
      ...prev,
      sales: prev.sales.filter((s) => s.id !== saleId),
    }));
    if (mode === 'cloud') {
      deleteTenantDoc(activeTenant.id, 'sales', saleId).catch(console.error);
    }
    showToast(`Venta ${target.folio} eliminada del historial.`);
  };

  const handleClearSalesHistory = () => {
    if (!activeTenant) return;
    const ids = activeDb.sales.map((s) => s.id);
    if (ids.length === 0) return;
    updateActiveDb((prev) => ({
      ...prev,
      sales: [],
    }));
    if (mode === 'cloud') {
      deleteTenantSalesBatchCloud(activeTenant.id, ids).catch(console.error);
    }
    showToast(`Historial de ventas borrado (${ids.length} registro${ids.length === 1 ? '' : 's'}).`);
  };

  const handleSaveProduct = (
    data: Omit<Product, 'id' | 'createdAt' | 'updatedAt'>,
    existingId?: string
  ) => {
    if (!activeTenant) return;
    const now = new Date().toISOString();
    const existing = existingId ? activeDb.products.find((p) => p.id === existingId) : undefined;
    const next: Product = {
      ...data,
      id: existingId || `prod-${Date.now()}`,
      createdAt: existing?.createdAt || now,
      updatedAt: now,
    };
    updateActiveDb((prev) => ({
      ...prev,
      products: existingId
        ? prev.products.map((p) => (p.id === existingId ? next : p))
        : [next, ...prev.products],
    }));
    if (mode === 'cloud') {
      upsertTenantDoc(activeTenant.id, 'products', next).catch(console.error);
      const nextProducts = existingId
        ? activeDb.products.map((p) => (p.id === existingId ? next : p))
        : [next, ...activeDb.products];
      savePublicCatalogCloud(
        buildPublicCatalogSnapshot(activeTenant, nextProducts, activeDb.settings)
      ).catch(console.error);
    }
    showToast(existingId ? 'Producto actualizado.' : 'Producto agregado al inventario.');
  };

  const handleAdjustStock = (productId: string, delta: number) => {
    if (!activeTenant) return;
    const target = activeDb.products.find((p) => p.id === productId);
    if (!target) return;
    const updated: Product = {
      ...target,
      stock: Math.max(0, target.stock + delta),
      updatedAt: new Date().toISOString(),
    };
    const nextProducts = activeDb.products.map((p) => (p.id === productId ? updated : p));
    updateActiveDb((prev) => ({
      ...prev,
      products: nextProducts,
    }));
    if (mode === 'cloud') {
      upsertTenantDoc(activeTenant.id, 'products', updated).catch(console.error);
      savePublicCatalogCloud(
        buildPublicCatalogSnapshot(activeTenant, nextProducts, activeDb.settings)
      ).catch(console.error);
    }
  };

  const handleToggleOffer = (productId: string) => {
    if (!activeTenant) return;
    const target = activeDb.products.find((p) => p.id === productId);
    if (!target) return;
    const hasValidPrice =
      typeof target.offerPrice === 'number' &&
      target.offerPrice > 0 &&
      target.offerPrice < target.price;
    if (!hasValidPrice) {
      showToast('Edita el producto para asignar un precio de oferta menor al precio normal.');
      return;
    }
    const nextEnabled = !target.offerEnabled;
    const updated: Product = {
      ...target,
      offerEnabled: nextEnabled,
      updatedAt: new Date().toISOString(),
    };
    const nextProducts = activeDb.products.map((p) => (p.id === productId ? updated : p));
    updateActiveDb((prev) => ({
      ...prev,
      products: nextProducts,
    }));
    if (mode === 'cloud') {
      upsertTenantDoc(activeTenant.id, 'products', updated).catch(console.error);
      savePublicCatalogCloud(
        buildPublicCatalogSnapshot(activeTenant, nextProducts, activeDb.settings)
      ).catch(console.error);
    }
    showToast(
      nextEnabled
        ? `Oferta activada en ${target.name} (${formatCurrency(target.offerPrice!, activeTenant.currency)}).`
        : `Oferta desactivada en ${target.name}.`
    );
  };

  const handleDeleteProduct = (productId: string) => {
    if (!activeTenant) return;
    const nextProducts = activeDb.products.filter((p) => p.id !== productId);
    updateActiveDb((prev) => ({
      ...prev,
      products: nextProducts,
    }));
    if (mode === 'cloud') {
      deleteTenantDoc(activeTenant.id, 'products', productId).catch(console.error);
      savePublicCatalogCloud(
        buildPublicCatalogSnapshot(activeTenant, nextProducts, activeDb.settings)
      ).catch(console.error);
    }
    showToast('Producto eliminado.');
  };

  const handleAddCustomer = (data: Omit<Customer, 'id' | 'usedCredit' | 'createdAt'>) => {
    if (!activeTenant) return;
    const customer: Customer = {
      ...data,
      id: `cli-${Date.now()}`,
      usedCredit: 0,
      createdAt: new Date().toISOString(),
    };
    updateActiveDb((prev) => ({
      ...prev,
      customers: [customer, ...prev.customers],
    }));
    if (mode === 'cloud') {
      upsertTenantDoc(activeTenant.id, 'customers', customer).catch(console.error);
    }
    showToast(`Cliente ${customer.name} registrado.`);
  };

  const handleRegisterAbono = (payload: {
    creditId: string;
    amount: number;
    method: PaymentMethodAbono;
    reference: string;
    mode: 'live' | 'sandbox';
  }) => {
    if (!activeTenant) return { ok: false as const, error: 'Sin negocio activo.' };
    const credit = activeDb.credits.find((c) => c.id === payload.creditId);
    if (!credit) return { ok: false as const, error: 'Crédito no encontrado.' };

    const res = applyAbonoToCredit(credit, payload.amount);
    if (!res.ok) return res;

    const payment: PaymentRecord = {
      id: `pay-${Date.now()}`,
      creditId: credit.id,
      customerName: credit.customerName,
      amount: roundMoney(payload.amount),
      method: payload.method,
      reference: payload.reference,
      receivedBy: currentUserName,
      receivedByUid: user?.uid || 'demo-owner',
      mode: payload.mode,
      createdAt: new Date().toISOString(),
    };

    const updatedCustomers = activeDb.customers.map((c) =>
      c.id === credit.customerId
        ? { ...c, usedCredit: Math.max(0, roundMoney(c.usedCredit - payload.amount)) }
        : c
    );

    updateActiveDb((prev) => ({
      ...prev,
      credits: prev.credits.map((c) => (c.id === credit.id ? res.updated : c)),
      payments: [payment, ...prev.payments],
      customers: updatedCustomers,
    }));

    if (mode === 'cloud') {
      upsertTenantDoc(activeTenant.id, 'credits', res.updated).catch(console.error);
      upsertTenantDoc(activeTenant.id, 'payments', payment).catch(console.error);
      const upCust = updatedCustomers.find((c) => c.id === credit.customerId);
      if (upCust) upsertTenantDoc(activeTenant.id, 'customers', upCust).catch(console.error);
    }

    showToast(`Abono registrado (${payload.reference}).`);
    return { ok: true as const, payment, updatedCredit: res.updated };
  };

  const handleSaveMember = (data: Omit<TenantMember, 'id' | 'createdAt'>) => {
    if (!activeTenant) return { ok: false, error: 'Sin negocio activo.' };
    if (activeDb.members.length >= activeTenant.maxUsers) {
      return { ok: false, error: 'Alcanzaste el límite de usuarios de tu plan actual.' };
    }
    const cleanUsername = data.username ? normalizeUsername(data.username) : undefined;
    if (cleanUsername) {
      const taken = activeDb.members.some(
        (m) => m.username && normalizeUsername(m.username) === cleanUsername
      );
      if (taken) {
        return {
          ok: false,
          error: `El subusuario @${cleanUsername} ya está en uso en esta caja.`,
        };
      }
    }
    const member: TenantMember = {
      ...data,
      username: cleanUsername || undefined,
      id: `mem-${Date.now()}`,
      createdAt: new Date().toISOString(),
    };
    updateActiveDb((prev) => ({ ...prev, members: [...prev.members, member] }));
    if (mode === 'cloud') {
      upsertTenantDoc(activeTenant.id, 'members', member).catch(console.error);
    }
    showToast(`Usuario ${member.name} agregado.`);
    return { ok: true };
  };

  const handleUpdateMemberCredentials = (
    memberId: string,
    payload: { username: string; passwordHash?: string; passwordSalt?: string }
  ): { ok: boolean; error?: string } => {
    if (!activeTenant) return { ok: false, error: 'Sin negocio activo.' };
    const cleanUsername = normalizeUsername(payload.username);
    if (cleanUsername.length < 3) {
      return { ok: false, error: 'El usuario debe tener al menos 3 caracteres.' };
    }
    const conflict = activeDb.members.some(
      (m) => m.id !== memberId && m.username && normalizeUsername(m.username) === cleanUsername
    );
    if (conflict) {
      return {
        ok: false,
        error: `El usuario @${cleanUsername} ya está asignado a otro usuario.`,
      };
    }
    const target = activeDb.members.find((m) => m.id === memberId);
    if (!target) return { ok: false, error: 'Usuario no encontrado.' };
    const updated: TenantMember = {
      ...target,
      username: cleanUsername,
      passwordHash: payload.passwordHash,
      passwordSalt: payload.passwordSalt,
    };
    updateActiveDb((prev) => ({
      ...prev,
      members: prev.members.map((m) => (m.id === memberId ? updated : m)),
    }));
    if (mode === 'cloud') {
      upsertTenantDoc(activeTenant.id, 'members', updated).catch(console.error);
    }
    showToast(`Credenciales actualizadas para @${cleanUsername}.`);
    return { ok: true };
  };

  const handleCloseRegister = (closure: CashClosure) => {
    if (!activeTenant) return;
    updateActiveDb((prev) => ({
      ...prev,
      cashClosures: [closure, ...(prev.cashClosures || [])],
    }));
    if (mode === 'cloud') {
      upsertTenantDoc(activeTenant.id, 'cashClosures', closure).catch(console.error);
    }
    showToast(`Corte de caja ${closure.folio} registrado.`);
  };

  const handleToggleMember = (memberId: string) => {
    if (!activeTenant) return;
    const target = activeDb.members.find((m) => m.id === memberId);
    if (!target) return;
    const next = { ...target, active: !target.active };
    updateActiveDb((prev) => ({
      ...prev,
      members: prev.members.map((m) => (m.id === memberId ? next : m)),
    }));
    if (mode === 'cloud') {
      upsertTenantDoc(activeTenant.id, 'members', next).catch(console.error);
    }
  };

  const handleDeleteMember = (memberId: string) => {
    if (!activeTenant) return;
    updateActiveDb((prev) => ({
      ...prev,
      members: prev.members.filter((m) => m.id !== memberId),
    }));
    if (mode === 'cloud') {
      deleteTenantDoc(activeTenant.id, 'members', memberId).catch(console.error);
    }
  };

  const handleSaveSettings = (next: PaymentSettings) => {
    if (!activeTenant) return;
    updateActiveDb((prev) => ({ ...prev, settings: next }));
    if (mode === 'cloud') {
      savePaymentSettingsCloud(activeTenant.id, next).catch(console.error);
      savePublicCatalogCloud(
        buildPublicCatalogSnapshot(activeTenant, activeDb.products, next)
      ).catch(console.error);
    }
    showToast('Apariencia y configuración guardadas.');
  };

  const navItems: { id: ActiveTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'pos', label: 'Caja', icon: ShoppingCart },
    { id: 'inventory', label: 'Inventario', icon: Package },
    { id: 'credits', label: 'Créditos', icon: Wallet },
    { id: 'sales', label: 'Ventas', icon: Receipt },
    { id: 'users', label: 'Usuarios', icon: Users },
    { id: 'gateway', label: 'Personalizar y pagos', icon: Palette },
  ];

  const pageTitles: Record<ActiveTab, string> = {
    pos: 'Punto de venta',
    inventory: 'Inventario',
    credits: 'Créditos y abonos',
    sales: 'Historial de ventas',
    users: 'Control de usuarios',
    gateway: 'Personalización y pagos',
  };

  const mobileTitles: Record<ActiveTab, string> = {
    pos: 'Caja',
    inventory: 'Stock',
    credits: 'Créditos',
    sales: 'Ventas',
    users: 'Usuarios',
    gateway: 'Personalizar',
  };

  if (mode === 'landing') {
    return (
      <>
        <LandingScreen
          onGoogleLogin={handleGoogleLogin}
          onEnterDemo={() => {
            saveSession(null);
            setLicenseSession(null);
            setMode('demo');
          }}
          onCheckUsername={handleCheckClientUsername}
          onUnlockWithKey={handleUnlockWithKey}
          authLoading={authLoading || cloudLoading}
          authError={authError}
        />
        <OfflineIndicator />
      </>
    );
  }

  const sidebarDark = activeBranding.sidebarStyle === 'dark';
  const sidebarTinted = activeBranding.sidebarStyle === 'tinted';
  const headerDark = activeBranding.headerStyle === 'dark';
  const headerBrand = activeBranding.headerStyle === 'brand';

  return (
    <div
      style={brandCssVars as React.CSSProperties}
      data-brand-corners={activeBranding.cornerStyle}
      data-brand-density={activeBranding.density || 'comfortable'}
      className="min-h-screen bg-[#F6F7F9] flex flex-col lg:flex-row"
    >
      {/* Desktop sidebar */}
      <aside
        style={
          sidebarDark
            ? { backgroundColor: '#0F172A', borderColor: '#1E293B', color: '#E2E8F0' }
            : sidebarTinted
            ? { backgroundColor: hexToRgba(activeBranding.primaryColor, 0.06) }
            : undefined
        }
        className={`hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 border-r ${
          sidebarDark ? 'border-[#1E293B] bg-[#0F172A] text-[#E2E8F0]' : 'border-[#E4E7EC] bg-white'
        }`}
      >
        <div
          className={`flex h-16 items-center justify-between gap-2 px-4 border-b ${
            sidebarDark ? 'border-[#1E293B]' : 'border-[#E4E7EC]'
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            {activeBranding.showLogoInPos && activeBranding.logoUrl ? (
              <img
                src={activeBranding.logoUrl}
                alt={`Logo de ${displayBrandName}`}
                referrerPolicy="no-referrer"
                className={`h-8 w-8 object-contain bg-white p-0.5 shrink-0 border border-black/10 ${brandCorner.control}`}
              />
            ) : (
              <div
                style={{
                  backgroundColor: 'var(--brand-primary)',
                  color: 'var(--brand-primary-text)',
                }}
                className={`flex h-8 w-8 items-center justify-center text-xs font-bold font-display shrink-0 ${brandCorner.control}`}
              >
                {getBusinessInitials(displayBrandName)}
              </div>
            )}
            <span
              className={`text-base font-bold tracking-tight font-display truncate ${
                sidebarDark ? 'text-white' : 'text-[#111827]'
              }`}
            >
              {displayBrandName}
            </span>
          </div>
          <span
            className={`text-[11px] font-medium shrink-0 ${
              sidebarDark ? 'text-[#94A3B8]' : 'text-[#667085]'
            }`}
          >
            {mode === 'cloud' ? 'Nube' : licenseSession ? 'Conectado' : 'Demo'}
          </span>
        </div>

        {/* Independent store selector (demo/superadmin) or active store info */}
        <div className={`p-4 border-b ${sidebarDark ? 'border-[#1E293B]' : 'border-[#E4E7EC]'}`}>
          {licenseSession ? (
            <div>
              <p className={`text-[11px] font-medium ${sidebarDark ? 'text-[#94A3B8]' : 'text-[#667085]'}`}>
                Sucursal activa
              </p>
              <p className={`mt-1 text-sm font-semibold truncate ${sidebarDark ? 'text-white' : 'text-[#111827]'}`}>
                {displayBrandName}
              </p>
              <p
                style={sidebarDark ? { color: '#CBD5E1' } : { color: 'var(--brand-primary)' }}
                className="mt-0.5 text-[11px] font-mono truncate"
              >
                @{licenseSession.clientUsername}
              </p>
            </div>
          ) : (
            <>
              <label
                htmlFor="desktop-tenant-select"
                className={`block text-[11px] font-medium ${sidebarDark ? 'text-[#94A3B8]' : 'text-[#667085]'}`}
              >
                Negocio activo
              </label>
              <select
                id="desktop-tenant-select"
                value={activeTenant?.id || ''}
                onChange={(e) => setActiveTenantId(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-[#D0D5DD] bg-[#F9FAFB] px-2.5 py-2 text-xs font-semibold text-[#111827] focus:border-[var(--brand-primary)] focus:outline-none"
              >
                {tenants.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.businessName}
                  </option>
                ))}
              </select>
            </>
          )}
        </div>

        <nav aria-label="Navegación principal" className="flex-1 overflow-y-auto p-3 space-y-1">
          {navItems.map(({ id, label, icon: Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setActiveTab(id)}
                style={
                  active
                    ? sidebarDark
                      ? { backgroundColor: 'var(--brand-primary)', color: 'var(--brand-primary-text)' }
                      : { backgroundColor: 'var(--brand-soft)', color: 'var(--brand-primary)' }
                    : undefined
                }
                className={`flex w-full items-center gap-3 px-3 py-2.5 text-sm font-medium transition-colors whitespace-nowrap ${brandCorner.control} ${
                  active
                    ? 'font-semibold'
                    : sidebarDark
                    ? 'text-[#CBD5E1] hover:bg-white/10 hover:text-white'
                    : 'text-[#475467] hover:bg-[#F2F4F7] hover:text-[#111827]'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{label}</span>
              </button>
            );
          })}
        </nav>

        <div className={`p-4 border-t space-y-2.5 ${sidebarDark ? 'border-[#1E293B]' : 'border-[#E4E7EC]'}`}>
          <div className="text-xs">
            <p className={`font-semibold truncate ${sidebarDark ? 'text-white' : 'text-[#111827]'}`}>
              {currentUserName}
            </p>
            <p className={sidebarDark ? 'text-[#94A3B8]' : 'text-[#667085]'}>{roleLabel(currentRole)}</p>
          </div>
          <PWAInstallButton
            compact
            label="Instalar App Vendedor"
            appTitle="KajaPOS Negocio"
            darkSurface={sidebarDark}
            showHelperFallback
          />
          <button
            type="button"
            onClick={() => setShareCatalogOpen(true)}
            className={`flex w-full items-center justify-center gap-2 border border-[#D0D5DD] bg-white px-3 py-2 text-xs font-semibold text-[#344054] hover:bg-[#F9FAFB] ${brandCorner.control}`}
          >
            <Store className="h-3.5 w-3.5 text-[var(--brand-primary)]" />
            Compartir catálogo
          </button>
          <button
            type="button"
            onClick={() => setUpdateModalOpen(true)}
            className={`flex w-full items-center justify-center gap-2 border px-3 py-2 text-xs font-semibold ${brandCorner.control} ${
              sidebarDark
                ? 'border-[#334155] text-[#E2E8F0] hover:bg-white/10'
                : 'border-[#D0D5DD] bg-white text-[#344054] hover:bg-[#F9FAFB]'
            }`}
          >
            <RefreshCw className="h-3.5 w-3.5 text-[var(--brand-primary)]" />
            <span>Actualizar app / APK</span>
            {(appUpdater.hasApkUpdate || appUpdater.hasSwUpdate) && (
              <span className="h-2 w-2 rounded-full bg-[#EA580C]" />
            )}
          </button>
          <button
            type="button"
            onClick={handleLogout}
            className={`flex w-full items-center justify-center gap-2 border px-3 py-2 text-xs font-semibold ${brandCorner.control} ${
              sidebarDark
                ? 'border-[#334155] text-[#E2E8F0] hover:bg-white/10'
                : 'border-[#D0D5DD] text-[#344054] hover:bg-[#F9FAFB]'
            }`}
          >
            <LogOut className="h-3.5 w-3.5" />
            Salir
          </button>
        </div>
      </aside>

      {/* Main area */}
      <div className="flex-1 lg:pl-64 flex flex-col min-h-screen pb-[calc(4rem+env(safe-area-inset-bottom))] lg:pb-0">
        <header
          style={
            headerBrand
              ? {
                  backgroundColor: 'var(--brand-primary)',
                  color: 'var(--brand-primary-text)',
                  borderColor: 'transparent',
                }
              : headerDark
              ? { backgroundColor: '#0F172A', color: '#FFFFFF', borderColor: '#1E293B' }
              : undefined
          }
          className={`sticky top-0 z-20 flex h-16 items-center justify-between gap-3 border-b px-4 sm:px-6 ${
            headerBrand || headerDark ? '' : 'border-[#E4E7EC] bg-white text-[#111827]'
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Abrir menú de navegación"
              className={`lg:hidden rounded-lg border p-2 shrink-0 ${
                headerBrand || headerDark
                  ? 'border-white/25 text-white hover:bg-white/10'
                  : 'border-[#E4E7EC] text-[#111827] hover:bg-[#F2F4F7]'
              }`}
            >
              <Menu className="h-4 w-4" />
            </button>
            <h1 className="text-base sm:text-lg font-bold tracking-tight font-display whitespace-nowrap truncate">
              <span className="sm:hidden">{mobileTitles[activeTab]}</span>
              <span className="hidden sm:inline">{pageTitles[activeTab]}</span>
            </h1>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {activeBranding.welcomeMessage ? (
              <span
                className={`hidden md:inline text-xs font-medium truncate max-w-[260px] ${
                  headerBrand || headerDark ? 'opacity-90' : 'text-[#667085]'
                }`}
              >
                {activeBranding.welcomeMessage}
              </span>
            ) : null}

            {/* Web-order Notification Bell */}
            <div ref={orderBellRef} className="relative">
              <button
                type="button"
                onClick={() => {
                  setOrderBellOpen((open) => !open);
                  setUnreadOrderAlerts(0);
                }}
                aria-label="Notificaciones de pedidos web"
                className={`relative inline-flex h-9 w-9 items-center justify-center rounded-lg border transition-colors ${
                  headerBrand || headerDark
                    ? 'border-white/25 text-white hover:bg-white/10'
                    : unreadOrderAlerts > 0
                    ? 'border-[#EA580C]/40 bg-[#FFF7ED] text-[#C2410C] hover:bg-[#FFEDD5]'
                    : 'border-[#E4E7EC] bg-white text-[#475467] hover:bg-[#F2F4F7]'
                }`}
              >
                <Bell className="h-4 w-4" />
                {(unreadOrderAlerts > 0 || pendingOrders.length > 0) && (
                  <span
                    className={`absolute -right-1 -top-1 inline-flex h-4 min-w-[16px] items-center justify-center rounded-full px-1 font-mono text-[10px] font-bold text-white ${
                      unreadOrderAlerts > 0 ? 'bg-[#DC2626]' : 'bg-[var(--brand-primary)]'
                    }`}
                  >
                    {unreadOrderAlerts > 0 ? unreadOrderAlerts : pendingOrders.length}
                  </span>
                )}
              </button>

              {orderBellOpen && (
                <div
                  role="dialog"
                  aria-label="Pedidos de la tienda web"
                  className="absolute right-0 mt-2 w-80 max-w-[90vw] overflow-hidden rounded-xl border border-[#E4E7EC] bg-white text-[#111827] shadow-xl z-40"
                >
                  <div className="flex items-center justify-between border-b border-[#E4E7EC] px-4 py-3">
                    <div>
                      <p className="text-xs font-bold text-[#111827]">Pedidos de tienda web</p>
                      <p className="text-[11px] text-[#667085]">
                        {pendingOrders.length === 0
                          ? 'Sin pedidos pendientes'
                          : `${pendingOrders.length} pendiente${pendingOrders.length === 1 ? '' : 's'} por atender`}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setAlertSoundMuted((m) => !m)}
                      title={alertSoundMuted ? 'Activar sonido' : 'Silenciar alertas'}
                      aria-label={alertSoundMuted ? 'Activar sonido de alertas' : 'Silenciar alertas'}
                      className="rounded-lg border border-[#E4E7EC] p-1.5 text-[#475467] hover:bg-[#F2F4F7]"
                    >
                      {alertSoundMuted ? (
                        <VolumeX className="h-3.5 w-3.5 text-[#98A2B3]" />
                      ) : (
                        <Volume2 className="h-3.5 w-3.5 text-[var(--brand-primary)]" />
                      )}
                    </button>
                  </div>

                  {notifPermission === 'default' ? (
                    <div className="flex items-center justify-between gap-2 border-b border-[#E4E7EC] bg-[#F8FAFC] px-4 py-2 text-[11px]">
                      <span className="text-[#475467]">Recibir avisos en celular o PC</span>
                      <button
                        type="button"
                        onClick={async () => {
                          const perm = await requestBrowserNotificationPermission();
                          setNotifPermission(perm);
                          if (perm === 'granted') {
                            playSoftNotificationChime();
                            sendBrowserNotification(
                              'Notificaciones activas en KajaPOS',
                              'Cuando entre un pedido web te avisaremos al instante.',
                              {
                                tag: 'kajapos-vendor-ready',
                                url: resolveNotificationDeepLink('vendedor'),
                                icon: '/pwa-192x192.png',
                              }
                            );
                          }
                        }}
                        className="font-semibold text-[var(--brand-primary)] hover:underline shrink-0"
                      >
                        Activar alertas
                      </button>
                    </div>
                  ) : notifPermission === 'granted' ? (
                    <div className="flex items-center justify-between gap-2 border-b border-[#E4E7EC] bg-[#F0FDFA] px-4 py-2 text-[11px]">
                      <span className="text-[#0F766E] font-medium">Alertas del sistema activas</span>
                      <button
                        type="button"
                        onClick={() => {
                          playSoftNotificationChime();
                          sendBrowserNotification(
                            'Prueba de notificación · KajaPOS',
                            'Así recibirás cada nuevo pedido web en tu celular.',
                            {
                              tag: `kajapos-test-${Date.now()}`,
                              url: resolveNotificationDeepLink('vendedor'),
                              icon: '/pwa-192x192.png',
                            }
                          );
                        }}
                        className="font-semibold text-[#0F766E] hover:underline shrink-0"
                      >
                        Probar aviso
                      </button>
                    </div>
                  ) : notifPermission === 'denied' ? (
                    <div className="border-b border-[#E4E7EC] bg-[#FEF2F2] px-4 py-2 text-[11px] text-[#B91C1C]">
                      Notificaciones bloqueadas en Chrome. Actívalas desde el candado de la barra de direcciones.
                    </div>
                  ) : null}

                  <div className="max-h-72 overflow-y-auto divide-y divide-[#F2F4F7]">
                    {pendingOrders.length === 0 ? (
                      <p className="px-4 py-6 text-center text-xs text-[#667085]">
                        Cuando un cliente haga un pedido en tu tienda, aparecerá aquí al instante.
                      </p>
                    ) : (
                      pendingOrders.slice(0, 8).map((ord) => (
                        <button
                          key={ord.id}
                          type="button"
                          onClick={() => {
                            setOrderBellOpen(false);
                            setUnreadOrderAlerts(0);
                            setActiveTab('pos');
                            setOpenOrdersSignal((s) => s + 1);
                          }}
                          className="flex w-full items-start justify-between gap-2 px-4 py-3 text-left hover:bg-[#F9FAFB] transition-colors"
                        >
                          <div className="min-w-0">
                            <p className="font-mono text-xs font-bold text-[#111827]">
                              {ord.folio} · <span className="font-sans font-semibold">{ord.customerName}</span>
                            </p>
                            <p className="mt-0.5 text-[11px] text-[#667085] truncate">
                              {ord.itemCount} art. ·{' '}
                              {ord.deliveryMethod === 'domicilio' ? 'Envío a domicilio' : 'Retiro en tienda'}
                              {ord.transferReceiptUrl ? ' · Con comprobante' : ''}
                            </p>
                          </div>
                          <span className="font-mono text-xs font-bold text-[var(--brand-primary)] shrink-0">
                            {formatCurrency(ord.estimatedTotal, ord.currency)}
                          </span>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            {licenseSession ? (
              <span
                className={`lg:hidden max-w-[165px] truncate rounded-lg px-2.5 py-1.5 text-xs font-semibold ${
                  headerBrand || headerDark
                    ? 'bg-white/15 text-white'
                    : 'border border-[#E4E7EC] bg-[#F9FAFB] text-[#344054]'
                }`}
              >
                {displayBrandName}
              </span>
            ) : (
              <select
                aria-label="Cambiar negocio"
                value={activeTenant?.id || ''}
                onChange={(e) => setActiveTenantId(e.target.value)}
                className="lg:hidden max-w-[155px] rounded-lg border border-[#D0D5DD] bg-[#F9FAFB] px-2.5 py-1.5 text-xs font-semibold text-[#111827] truncate"
              >
                {tenants.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.businessName}
                  </option>
                ))}
              </select>
            )}
          </div>
        </header>

        <main className="flex-1 mx-auto w-full max-w-7xl px-4 sm:px-6 py-6 space-y-4">
          {notifPermission === 'default' && !notifBannerDismissed && licenseEval.usable && activeTenant && (
            <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-[#CCFBF1] bg-[#F0FDFA] px-4 py-2.5 text-xs text-[#134E4A]">
              <div className="flex items-center gap-2 min-w-0">
                <Bell className="h-4 w-4 text-[#0F766E] shrink-0" />
                <span className="font-medium">
                  Activa notificaciones reales para enterarte al instante cuando te hagan un pedido web.
                </span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={async () => {
                    const perm = await requestBrowserNotificationPermission();
                    setNotifPermission(perm);
                    if (perm === 'granted') {
                      playSoftNotificationChime();
                      sendBrowserNotification(
                        'Notificaciones activas en KajaPOS',
                        'Cuando entre un pedido web recibirás alerta real en tu celular.',
                        {
                          tag: 'kajapos-vendor-ready',
                          url: resolveNotificationDeepLink('vendedor'),
                          icon: '/pwa-192x192.png',
                        }
                      );
                    }
                  }}
                  className="rounded-lg bg-[#0F766E] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#0D645E]"
                >
                  Activar alertas
                </button>
                <button
                  type="button"
                  aria-label="Ocultar aviso de notificaciones"
                  onClick={() => setNotifBannerDismissed(true)}
                  className="rounded-md p-1 text-[#0F766E]/70 hover:bg-[#CCFBF1]"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          )}
          {appUpdater.showBanner && (
            <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-[#FDE68A] bg-[#FFFBEB] px-4 py-2.5 text-xs text-[#92400E]">
              <div className="flex items-center gap-2 min-w-0">
                <RefreshCw className="h-4 w-4 text-[#D97706] shrink-0" />
                <span className="font-medium">
                  {appUpdater.hasApkUpdate
                    ? `Nueva versión APK v${appUpdater.remoteRelease?.versionName || ''} disponible para KajaPOS.`
                    : 'Hay una mejora lista para aplicar en la app.'}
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
          {!licenseEval.usable && activeTenant ? (
            <LicenseLockScreen
              tenant={activeTenant}
              evaluation={licenseEval}
              canSwitchTenant={tenants.length > 1 && !licenseSession}
              onSwitchTenant={() => {
                const other = tenants.find((t) => evaluateLicenseStatus(t).usable);
                if (other) setActiveTenantId(other.id);
              }}
            />
          ) : (
            <>
              {activeTab === 'pos' && activeTenant && (
                <POSView
                  key={activeTenant.id}
                  businessName={activeTenant.businessName}
                  currency={activeTenant.currency}
                  products={activeDb.products}
                  customers={activeDb.customers}
                  members={activeDb.members}
                  settings={activeDb.settings}
                  cashierName={activeCashier?.name || currentUserName}
                  activeCashier={activeCashier}
                  isDemoMode={mode !== 'cloud'}
                  pendingOrders={pendingOrders}
                  openOrdersSignal={openOrdersSignal}
                  onUpdatePendingOrderStatus={handleUpdatePendingOrderStatus}
                  onOpenShareCatalog={() => {
                    if (mode === 'cloud' && activeTenant) {
                      savePublicCatalogCloud(
                        buildPublicCatalogSnapshot(activeTenant, activeDb.products, activeDb.settings)
                      ).catch(console.error);
                    }
                    setShareCatalogOpen(true);
                  }}
                  onCashierSignIn={(member) => {
                    setCashierSessions((prev) => ({ ...prev, [activeTenant.id]: member.id }));
                    setSalesSessions((prev) =>
                      prev[activeTenant.id] ? prev : { ...prev, [activeTenant.id]: member.id }
                    );
                  }}
                  onCashierSignOut={() =>
                    setCashierSessions((prev) => {
                      const next = { ...prev };
                      delete next[activeTenant.id];
                      return next;
                    })
                  }
                  onCompleteSale={handleCompleteSale}
                />
              )}
              {activeTab === 'inventory' && activeTenant && (
                <InventoryView
                  key={activeTenant.id}
                  currency={activeTenant.currency}
                  products={activeDb.products}
                  defaultTaxRate={activeDb.settings.taxRate}
                  canEdit={canPerform(currentRole, 'inventory_edit')}
                  onSaveProduct={handleSaveProduct}
                  onAdjustStock={handleAdjustStock}
                  onToggleOffer={handleToggleOffer}
                  onDeleteProduct={handleDeleteProduct}
                  onOpenShareCatalog={() => setShareCatalogOpen(true)}
                />
              )}
              {activeTab === 'credits' && activeTenant && (
                <CreditsView
                  key={activeTenant.id}
                  businessName={activeTenant.businessName}
                  currency={activeTenant.currency}
                  customers={activeDb.customers}
                  credits={activeDb.credits}
                  payments={activeDb.payments}
                  settings={activeDb.settings}
                  onAddCustomer={handleAddCustomer}
                  onRegisterAbono={handleRegisterAbono}
                />
              )}
              {activeTab === 'sales' && activeTenant && (
                <SalesView
                  key={activeTenant.id}
                  businessName={activeTenant.businessName}
                  currency={activeTenant.currency}
                  sales={activeDb.sales}
                  customers={activeDb.customers}
                  members={activeDb.members}
                  cashClosures={activeDb.cashClosures || []}
                  settings={activeDb.settings}
                  isDemoMode={mode !== 'cloud'}
                  initialAuthMember={activeSalesMember}
                  onAuthSignIn={(member) =>
                    setSalesSessions((prev) => ({ ...prev, [activeTenant.id]: member.id }))
                  }
                  onAuthSignOut={() =>
                    setSalesSessions((prev) => {
                      const next = { ...prev };
                      delete next[activeTenant.id];
                      return next;
                    })
                  }
                  onCloseRegister={handleCloseRegister}
                  onUpdateSaleShipping={handleUpdateSaleShipping}
                  canDeleteSales={currentRole === 'owner' || currentRole === 'manager'}
                  onDeleteSale={handleDeleteSale}
                  onClearSalesHistory={handleClearSalesHistory}
                  onSetupInitialSubUser={handleUpdateMemberCredentials}
                />
              )}
              {activeTab === 'users' && activeTenant && (
                <UsersView
                  key={activeTenant.id}
                  members={activeDb.members}
                  maxUsers={activeTenant.maxUsers}
                  canManage={canPerform(currentRole, 'users')}
                  onSaveMember={handleSaveMember}
                  onUpdateMemberCredentials={handleUpdateMemberCredentials}
                  onToggleMember={handleToggleMember}
                  onDeleteMember={handleDeleteMember}
                />
              )}
              {activeTab === 'gateway' && activeTenant && (
                <GatewayView
                  key={activeTenant.id}
                  businessName={activeTenant.businessName}
                  currency={activeTenant.currency}
                  settings={activeDb.settings}
                  canEdit={canPerform(currentRole, 'gateway')}
                  onSaveSettings={handleSaveSettings}
                />
              )}
            </>
          )}
        </main>
      </div>

      {/* Mobile slide-out menu drawer (all 6 sections) */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden bg-black/45">
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Menú completo"
            className="flex h-full w-72 max-w-[82vw] flex-col bg-white border-r border-[#E4E7EC]"
          >
            <div className="flex h-16 items-center justify-between gap-2 px-5 border-b border-[#E4E7EC]">
              <span className="text-lg font-bold text-[#111827] font-display truncate">
                {displayBrandName}
              </span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Cerrar menú"
                className="rounded-lg p-1.5 text-[#667085] hover:bg-[#F2F4F7]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-3 space-y-1">
              {navItems.map(({ id, label, icon: Icon }) => {
                const active = activeTab === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => {
                      setActiveTab(id);
                      setMobileMenuOpen(false);
                    }}
                    style={
                      active
                        ? { backgroundColor: 'var(--brand-soft)', color: 'var(--brand-primary)' }
                        : undefined
                    }
                    className={`flex w-full items-center gap-3 px-3 py-2.5 text-sm font-medium ${brandCorner.control} ${
                      active ? 'font-semibold' : 'text-[#475467] hover:bg-[#F2F4F7]'
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span>{label}</span>
                  </button>
                );
              })}
            </div>
            <div className="p-4 border-t border-[#E4E7EC] space-y-2.5">
              <div className="text-xs">
                <p className="font-semibold text-[#111827] truncate">{currentUserName}</p>
                <p className="text-[#667085]">{roleLabel(currentRole)}</p>
              </div>
              <PWAInstallButton
                compact
                label="Instalar App Vendedor"
                appTitle="KajaPOS Negocio"
                showHelperFallback
              />
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  setShareCatalogOpen(true);
                }}
                className="flex w-full items-center justify-center gap-2 rounded-lg border border-[#D0D5DD] bg-white px-3 py-2 text-xs font-semibold text-[#344054]"
              >
                <Store className="h-3.5 w-3.5 text-[var(--brand-primary)]" />
                Compartir catálogo
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  setUpdateModalOpen(true);
                }}
                className="flex w-full items-center justify-center gap-2 rounded-lg border border-[#D0D5DD] bg-white px-3 py-2 text-xs font-semibold text-[#344054]"
              >
                <RefreshCw className="h-3.5 w-3.5 text-[var(--brand-primary)]" />
                <span>Actualizar app / APK</span>
                {(appUpdater.hasApkUpdate || appUpdater.hasSwUpdate) && (
                  <span className="h-2 w-2 rounded-full bg-[#EA580C]" />
                )}
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  handleLogout();
                }}
                className="flex w-full items-center justify-center gap-2 rounded-lg border border-[#D0D5DD] px-3 py-2 text-xs font-semibold text-[#344054]"
              >
                <LogOut className="h-3.5 w-3.5" />
                Salir
              </button>
            </div>
          </div>
          <button
            type="button"
            aria-label="Cerrar fondo de menú"
            onClick={() => setMobileMenuOpen(false)}
            className="flex-1"
          />
        </div>
      )}

      {/* Mobile bottom navigation bar with safe-area padding */}
      <nav
        aria-label="Navegación móvil"
        className="fixed bottom-0 inset-x-0 z-30 flex min-h-14 pb-[env(safe-area-inset-bottom)] items-center justify-around border-t border-[#E4E7EC] bg-white/95 backdrop-blur-sm px-1 lg:hidden"
      >
        {(
          [
            { id: 'pos', label: 'Caja', icon: ShoppingCart },
            { id: 'inventory', label: 'Stock', icon: Package },
            { id: 'credits', label: 'Créditos', icon: Wallet },
            { id: 'sales', label: 'Ventas', icon: Receipt },
            { id: 'gateway', label: 'Personalizar', icon: Palette },
          ] as const
        ).map(({ id, label, icon: Icon }) => {
          const active = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setActiveTab(id)}
              style={active ? { color: 'var(--brand-primary)' } : undefined}
              className={`flex flex-col items-center justify-center gap-0.5 px-2 py-1 text-[10px] font-medium ${
                active ? 'font-semibold' : 'text-[#667085]'
              }`}
            >
              <Icon className="h-4 w-4" />
              <span className="whitespace-nowrap">{label}</span>
            </button>
          );
        })}
      </nav>

      {shareCatalogOpen && activeTenant && (
        <ShareCatalogModal
          tenant={activeTenant}
          products={activeDb.products}
          settings={activeDb.settings}
          onClose={() => setShareCatalogOpen(false)}
        />
      )}

      <AppUpdateModal
        open={updateModalOpen}
        onClose={() => setUpdateModalOpen(false)}
        role="vendedor"
        appLabel="KajaPOS Negocio"
        accentColor={activeBranding.primaryColor}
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

      {toast && (
        <div
          role="status"
          className="fixed top-20 right-4 z-50 flex max-w-sm items-center gap-3 rounded-lg bg-[#111827] px-4 py-2.5 text-xs font-semibold text-white shadow-lg"
        >
          <span className="leading-snug">{toast}</span>
          {toastAction && (
            <button
              type="button"
              onClick={() => {
                toastAction.onClick();
                setToast(null);
                setToastAction(null);
              }}
              className="rounded-md bg-[#EA580C] px-2.5 py-1 text-[11px] font-bold text-white hover:bg-[#C2410C] shrink-0"
            >
              {toastAction.label}
            </button>
          )}
        </div>
      )}
      <OfflineIndicator />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <KajaPOSApp />
    </ErrorBoundary>
  );
}
