import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  CreditCard,
  KeyRound,
  LogOut,
  Menu,
  Package,
  Receipt,
  Settings2,
  ShieldCheck,
  ShoppingCart,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import type {
  ActiveTab,
  CartItem,
  CreditAccount,
  CreditFrequency,
  CurrencyCode,
  Customer,
  LicensePlan,
  PaymentMethodAbono,
  PaymentMethodSale,
  PaymentRecord,
  PaymentSettings,
  Product,
  Sale,
  Tenant,
  TenantDatabase,
  TenantMember,
  UserRole,
} from './types/pos';
import { SEED_DATABASES, SEED_TENANTS } from './data/seedData';
import {
  applyAbonoToCredit,
  buildCreditSchedule,
  calculateCartTotals,
  canPerform,
  evaluateLicenseStatus,
  generateFolio,
  generateLicenseKey,
  getDefaultTicketConfig,
  roleLabel,
  roundMoney,
  SUPER_ADMIN_EMAIL,
} from './utils/posMath';
import { auth, signInWithGoogle, signOutUser, testConnection } from './lib/firebase';
import {
  deleteTenantCloud,
  deleteTenantDoc,
  ensureAdminMarker,
  fetchAllTenantsForAdmin,
  fetchUserTenants,
  loadTenantDatabaseFromCloud,
  savePaymentSettingsCloud,
  saveTenantToCloud,
  subscribeTenantLicense,
  updateTenantStatusCloud,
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
import { LicensesView } from './components/LicensesView';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallButton';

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

function emptyDatabase(businessName: string, ownerEmail: string, ownerUid: string): TenantDatabase {
  const now = new Date().toISOString();
  return {
    products: [],
    customers: [],
    sales: [],
    credits: [],
    payments: [],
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
      updatedAt: now,
    },
  };
}

function KajaPOSApp() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [mode, setMode] = useState<'landing' | 'demo' | 'cloud'>(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      if (params.get('autostart') === '1') return 'demo';
    }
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
    return stored[0]?.id || SEED_TENANTS[0].id;
  });
  const [activeTab, setActiveTab] = useState<ActiveTab>('pos');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [cloudLoading, setCloudLoading] = useState(false);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 2800);
  }, []);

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

  // Startup Firebase connectivity check + Auth state listener
  useEffect(() => {
    testConnection().catch(() => {});
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (nextUser) {
        setCloudLoading(true);
        try {
          const email = nextUser.email || '';
          const isAdmin = email.toLowerCase() === SUPER_ADMIN_EMAIL.toLowerCase();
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

  const isSuperAdmin = useMemo(() => {
    if (mode === 'demo') return true;
    return (user?.email || '').toLowerCase() === SUPER_ADMIN_EMAIL.toLowerCase();
  }, [mode, user]);

  const currentRole: UserRole = useMemo(() => {
    if (isSuperAdmin) return 'owner';
    const member = activeDb.members.find(
      (m) => m.uid === user?.uid || m.email.toLowerCase() === (user?.email || '').toLowerCase()
    );
    return member?.role || 'owner';
  }, [isSuperAdmin, activeDb.members, user]);

  const currentUserName = useMemo(() => {
    if (user?.displayName) return user.displayName;
    const owner = activeDb.members.find((m) => m.role === 'owner');
    return owner?.name || 'Administrador';
  }, [user, activeDb.members]);

  const licenseEval = useMemo(
    () => (activeTenant ? evaluateLicenseStatus(activeTenant) : { usable: false, reason: 'expired' as const, label: 'Sin licencia', daysLeft: 0 }),
    [activeTenant]
  );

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

  const handleUnlockWithKey = (licenseKey: string): { ok: boolean; error?: string } => {
    const match = tenants.find((t) => t.licenseKey.toUpperCase() === licenseKey.toUpperCase());
    if (!match) {
      return { ok: false, error: 'Clave no encontrada en el sistema. Verifica tu licencia.' };
    }
    setActiveTenantId(match.id);
    setMode('demo');
    setActiveTab('pos');
    return { ok: true };
  };

  const handleLogout = async () => {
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
    creditConfig?: {
      downPayment: number;
      installmentCount: number;
      frequency: CreditFrequency;
      interestRate: number;
    };
    gatewayRef?: string;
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
    const lineItems = payload.items.map(({ product, quantity }) => ({
      productId: product.id,
      name: product.name,
      sku: product.sku,
      quantity,
      unitPrice: product.price,
      lineTotal: roundMoney(product.price * quantity),
    }));

    const sale: Sale = {
      id: `sale-${Date.now()}`,
      folio,
      customerId: payload.customerId,
      customerName: payload.customerName,
      customerPhone: payload.customerPhone,
      cashierName: currentUserName,
      cashierUid: user?.uid || 'demo-owner',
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
      createdAt: now,
    };

    const updatedProducts: Product[] = activeDb.products.map((p) => {
      const hit = payload.items.find((i) => i.product.id === p.id);
      if (!hit) return p;
      return { ...p, stock: Math.max(0, p.stock - hit.quantity), updatedAt: now };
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
      for (const item of payload.items) {
        const up = updatedProducts.find((p) => p.id === item.product.id);
        if (up) upsertTenantDoc(activeTenant.id, 'products', up).catch(console.error);
      }
      if (newCredit) {
        upsertTenantDoc(activeTenant.id, 'credits', newCredit).catch(console.error);
        const upCust = updatedCustomers.find((c) => c.id === payload.customerId);
        if (upCust) upsertTenantDoc(activeTenant.id, 'customers', upCust).catch(console.error);
      }
    }

    showToast(`Venta ${folio} registrada correctamente.`);
    return sale;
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
    updateActiveDb((prev) => ({
      ...prev,
      products: prev.products.map((p) => (p.id === productId ? updated : p)),
    }));
    if (mode === 'cloud') {
      upsertTenantDoc(activeTenant.id, 'products', updated).catch(console.error);
    }
  };

  const handleDeleteProduct = (productId: string) => {
    if (!activeTenant) return;
    updateActiveDb((prev) => ({
      ...prev,
      products: prev.products.filter((p) => p.id !== productId),
    }));
    if (mode === 'cloud') {
      deleteTenantDoc(activeTenant.id, 'products', productId).catch(console.error);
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
    if (!activeTenant) return { ok: false, error: 'Sin licencia activa.' };
    if (activeDb.members.length >= activeTenant.maxUsers) {
      return { ok: false, error: 'Alcanzaste el límite de usuarios de esta licencia.' };
    }
    const member: TenantMember = {
      ...data,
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
    }
    showToast('Configuración de tickets y pasarela guardada.');
  };

  const handleCreateTenant = (payload: {
    businessName: string;
    ownerEmail: string;
    plan: LicensePlan;
    currency: CurrencyCode;
    maxUsers: number;
    monthlyFee: number;
    daysValid: number;
    notes?: string;
  }) => {
    const now = new Date().toISOString();
    const exp = new Date();
    exp.setDate(exp.getDate() + payload.daysValid);
    const id = `neg-${Date.now().toString(36)}`;
    const newTenant: Tenant = {
      id,
      businessName: payload.businessName,
      licenseKey: generateLicenseKey(),
      status: 'active',
      plan: payload.plan,
      ownerEmail: payload.ownerEmail,
      ownerUid: user?.uid || 'demo-owner',
      maxUsers: payload.maxUsers,
      currency: payload.currency,
      monthlyFee: payload.monthlyFee,
      expiresAt: exp.toISOString(),
      notes: payload.notes,
      createdAt: now,
      updatedAt: now,
    };
    const dbInit = emptyDatabase(payload.businessName, payload.ownerEmail, user?.uid || 'demo-owner');
    setTenants((prev) => [newTenant, ...prev]);
    setDatabases((prev) => ({ ...prev, [id]: dbInit }));
    if (mode === 'cloud') {
      saveTenantToCloud(newTenant, dbInit.members[0]).catch(console.error);
      savePaymentSettingsCloud(id, dbInit.settings).catch(console.error);
    }
    showToast(`Licencia ${newTenant.licenseKey} emitida.`);
  };

  const handleToggleLicense = (tenantId: string) => {
    const target = tenants.find((t) => t.id === tenantId);
    if (!target) return;
    const nextStatus = target.status === 'suspended' ? 'active' : 'suspended';
    setTenants((prev) =>
      prev.map((t) =>
        t.id === tenantId ? { ...t, status: nextStatus, updatedAt: new Date().toISOString() } : t
      )
    );
    if (mode === 'cloud') {
      updateTenantStatusCloud(tenantId, { status: nextStatus }).catch(console.error);
    }
    showToast(
      nextStatus === 'suspended'
        ? `Licencia de ${target.businessName} cerrada.`
        : `Licencia de ${target.businessName} reactivada.`
    );
  };

  const handleRenewLicense = (tenantId: string, daysToAdd: number) => {
    const target = tenants.find((t) => t.id === tenantId);
    if (!target) return;
    const base = new Date(target.expiresAt).getTime() > Date.now() ? new Date(target.expiresAt) : new Date();
    base.setDate(base.getDate() + daysToAdd);
    const nextExp = base.toISOString();
    setTenants((prev) =>
      prev.map((t) =>
        t.id === tenantId ? { ...t, status: 'active', expiresAt: nextExp, updatedAt: new Date().toISOString() } : t
      )
    );
    if (mode === 'cloud') {
      updateTenantStatusCloud(tenantId, { status: 'active', expiresAt: nextExp }).catch(console.error);
    }
    showToast(`Vigencia extendida +${daysToAdd} días.`);
  };

  const handleDeleteTenant = (tenantId: string) => {
    if (tenants.length <= 1) return;
    const remaining = tenants.filter((t) => t.id !== tenantId);
    setTenants(remaining);
    if (activeTenantId === tenantId) {
      setActiveTenantId(remaining[0].id);
    }
    if (mode === 'cloud') {
      deleteTenantCloud(tenantId).catch(console.error);
    }
    showToast('Negocio eliminado.');
  };

  const navItems: { id: ActiveTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'pos', label: 'Caja', icon: ShoppingCart },
    { id: 'inventory', label: 'Inventario', icon: Package },
    { id: 'credits', label: 'Créditos', icon: Wallet },
    { id: 'sales', label: 'Ventas', icon: Receipt },
    { id: 'users', label: 'Usuarios', icon: Users },
    { id: 'gateway', label: 'Tickets y pagos', icon: Settings2 },
    ...(isSuperAdmin ? [{ id: 'licenses' as ActiveTab, label: 'Licencias', icon: KeyRound }] : []),
  ];

  const pageTitles: Record<ActiveTab, string> = {
    pos: 'Punto de venta',
    inventory: 'Inventario',
    credits: 'Créditos y abonos',
    sales: 'Historial de ventas',
    users: 'Control de usuarios',
    gateway: 'Tickets, WhatsApp y pasarela',
    licenses: 'Panel de licencias web',
  };

  const mobileTitles: Record<ActiveTab, string> = {
    pos: 'Caja',
    inventory: 'Stock',
    credits: 'Créditos',
    sales: 'Ventas',
    users: 'Usuarios',
    gateway: 'Tickets',
    licenses: 'Licencias',
  };

  if (mode === 'landing') {
    return (
      <>
        <LandingScreen
          onGoogleLogin={handleGoogleLogin}
          onEnterDemo={() => setMode('demo')}
          onUnlockWithKey={handleUnlockWithKey}
          authLoading={authLoading || cloudLoading}
          authError={authError}
        />
        <OfflineIndicator />
      </>
    );
  }

  return (
    <div className="min-h-screen bg-[#F6F7F9] flex flex-col lg:flex-row">
      {/* Desktop sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 border-r border-[#E4E7EC] bg-white">
        <div className="flex h-16 items-center justify-between px-5 border-b border-[#E4E7EC]">
          <span className="text-xl font-bold tracking-tight text-[#111827] font-display">
            KajaPOS
          </span>
          <span className="text-[11px] font-medium text-[#667085]">
            {mode === 'cloud' ? 'Nube' : 'Demo'}
          </span>
        </div>

        {/* Independent tenant selector */}
        <div className="p-4 border-b border-[#E4E7EC]">
          <label htmlFor="desktop-tenant-select" className="block text-[11px] font-medium text-[#667085]">
            Base de datos activa
          </label>
          <select
            id="desktop-tenant-select"
            value={activeTenant?.id || ''}
            onChange={(e) => setActiveTenantId(e.target.value)}
            className="mt-1.5 w-full rounded-lg border border-[#D0D5DD] bg-[#F9FAFB] px-2.5 py-2 text-xs font-semibold text-[#111827] focus:border-[#0F766E] focus:outline-none"
          >
            {tenants.map((t) => (
              <option key={t.id} value={t.id}>
                {t.businessName} {t.status === 'suspended' ? '(Cerrada)' : ''}
              </option>
            ))}
          </select>
          <p className="mt-1.5 text-[11px] text-[#667085] font-mono truncate">
            {activeTenant?.licenseKey}
          </p>
        </div>

        <nav aria-label="Navegación principal" className="flex-1 overflow-y-auto p-3 space-y-1">
          {navItems.map(({ id, label, icon: Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setActiveTab(id)}
                className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[#F0FDFA] text-[#0F766E] font-semibold'
                    : 'text-[#475467] hover:bg-[#F2F4F7] hover:text-[#111827]'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-[#E4E7EC] space-y-2.5">
          <div className="text-xs">
            <p className="font-semibold text-[#111827] truncate">{currentUserName}</p>
            <p className="text-[#667085]">{roleLabel(currentRole)}</p>
          </div>
          <PWAInstallButton compact />
          {isSuperAdmin && (
            <a
              href="/admin.html"
              className="flex w-full items-center justify-center gap-2 rounded-lg border border-[#0F766E]/30 bg-[#F0FDFA] px-3 py-2 text-xs font-semibold text-[#0F766E] hover:bg-[#CCFBF1]/60"
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              Consola admin
            </a>
          )}
          <button
            type="button"
            onClick={handleLogout}
            className="flex w-full items-center justify-center gap-2 rounded-lg border border-[#D0D5DD] px-3 py-2 text-xs font-semibold text-[#344054] hover:bg-[#F9FAFB]"
          >
            <LogOut className="h-3.5 w-3.5" />
            Salir
          </button>
        </div>
      </aside>

      {/* Main area */}
      <div className="flex-1 lg:pl-64 flex flex-col min-h-screen pb-16 lg:pb-0">
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-3 border-b border-[#E4E7EC] bg-white px-4 sm:px-6">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Abrir menú de navegación"
              className="lg:hidden rounded-lg border border-[#E4E7EC] p-2 text-[#111827] hover:bg-[#F2F4F7] shrink-0"
            >
              <Menu className="h-4 w-4" />
            </button>
            <h1 className="text-base sm:text-lg font-bold tracking-tight text-[#111827] font-display whitespace-nowrap">
              <span className="sm:hidden">{mobileTitles[activeTab]}</span>
              <span className="hidden sm:inline">{pageTitles[activeTab]}</span>
            </h1>
          </div>

          <div className="flex items-center gap-2 shrink-0">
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
            <span
              className={`hidden sm:inline text-xs font-medium whitespace-nowrap ${
                licenseEval.usable ? 'text-[#15803D]' : 'text-[#B91C1C]'
              }`}
            >
              {licenseEval.label}
            </span>
          </div>
        </header>

        <main className="flex-1 mx-auto w-full max-w-7xl px-4 sm:px-6 py-6">
          {!licenseEval.usable && activeTab !== 'licenses' && activeTenant ? (
            <LicenseLockScreen
              tenant={activeTenant}
              evaluation={licenseEval}
              isSuperAdmin={isSuperAdmin}
              onReactivateNow={() => handleToggleLicense(activeTenant.id)}
              onOpenLicensesPanel={() => setActiveTab('licenses')}
              onSwitchTenant={() => {
                const other = tenants.find((t) => evaluateLicenseStatus(t).usable);
                if (other) setActiveTenantId(other.id);
                else setActiveTab('licenses');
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
                  settings={activeDb.settings}
                  cashierName={currentUserName}
                  onCompleteSale={handleCompleteSale}
                />
              )}
              {activeTab === 'inventory' && activeTenant && (
                <InventoryView
                  key={activeTenant.id}
                  currency={activeTenant.currency}
                  products={activeDb.products}
                  canEdit={canPerform(currentRole, 'inventory_edit')}
                  onSaveProduct={handleSaveProduct}
                  onAdjustStock={handleAdjustStock}
                  onDeleteProduct={handleDeleteProduct}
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
                  settings={activeDb.settings}
                />
              )}
              {activeTab === 'users' && activeTenant && (
                <UsersView
                  key={activeTenant.id}
                  members={activeDb.members}
                  maxUsers={activeTenant.maxUsers}
                  canManage={canPerform(currentRole, 'users')}
                  onSaveMember={handleSaveMember}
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
              {activeTab === 'licenses' && isSuperAdmin && activeTenant && (
                <LicensesView
                  tenants={tenants}
                  activeTenantId={activeTenant.id}
                  onSelectTenant={(id) => {
                    setActiveTenantId(id);
                    setActiveTab('pos');
                  }}
                  onCreateTenant={handleCreateTenant}
                  onToggleLicense={handleToggleLicense}
                  onRenewLicense={handleRenewLicense}
                  onDeleteTenant={handleDeleteTenant}
                />
              )}
            </>
          )}
        </main>
      </div>

      {/* Mobile slide-out menu drawer (all 7 sections) */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden bg-black/45">
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Menú completo"
            className="flex h-full w-72 max-w-[82vw] flex-col bg-white border-r border-[#E4E7EC]"
          >
            <div className="flex h-16 items-center justify-between px-5 border-b border-[#E4E7EC]">
              <span className="text-lg font-bold text-[#111827] font-display">KajaPOS</span>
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
                    className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium ${
                      active
                        ? 'bg-[#F0FDFA] text-[#0F766E] font-semibold'
                        : 'text-[#475467] hover:bg-[#F2F4F7]'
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
              <PWAInstallButton compact />
              {isSuperAdmin && (
                <a
                  href="/admin.html"
                  className="flex w-full items-center justify-center gap-2 rounded-lg border border-[#0F766E]/30 bg-[#F0FDFA] px-3 py-2 text-xs font-semibold text-[#0F766E]"
                >
                  <ShieldCheck className="h-3.5 w-3.5" />
                  Consola admin
                </a>
              )}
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

      {/* Mobile bottom navigation bar (compact, <= 56px) */}
      <nav
        aria-label="Navegación móvil"
        className="fixed bottom-0 inset-x-0 z-30 flex h-14 items-center justify-around border-t border-[#E4E7EC] bg-white px-1 lg:hidden"
      >
        {(
          [
            { id: 'pos', label: 'Caja', icon: ShoppingCart },
            { id: 'inventory', label: 'Stock', icon: Package },
            { id: 'credits', label: 'Créditos', icon: Wallet },
            { id: 'gateway', label: 'Tickets', icon: CreditCard },
            ...(isSuperAdmin
              ? [{ id: 'licenses' as ActiveTab, label: 'Licencias', icon: KeyRound }]
              : [{ id: 'sales' as ActiveTab, label: 'Ventas', icon: Receipt }]),
          ] as const
        ).map(({ id, label, icon: Icon }) => {
          const active = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setActiveTab(id)}
              className={`flex flex-col items-center justify-center gap-0.5 px-2 py-1 text-[10px] font-medium ${
                active ? 'text-[#0F766E] font-semibold' : 'text-[#667085]'
              }`}
            >
              <Icon className="h-4 w-4" />
              <span className="whitespace-nowrap">{label}</span>
            </button>
          );
        })}
      </nav>

      {toast && (
        <div
          role="status"
          className="fixed top-20 right-4 z-50 rounded-lg bg-[#111827] px-4 py-2.5 text-xs font-semibold text-white shadow-lg"
        >
          {toast}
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
