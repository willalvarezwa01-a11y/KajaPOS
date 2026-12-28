import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  Activity,
  ArrowUpRight,
  Check,
  Copy,
  Download,
  KeyRound,
  Lock,
  LogOut,
  MessageCircle,
  Package,
  Plus,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Unlock,
} from 'lucide-react';
import { PWAInstallButton } from '../components/PWAInstallButton';
import { AppUpdateModal } from '../components/AppUpdateModal';
import { useAppUpdater } from '../hooks/useAppUpdater';
import { AdminApkReleaseModal } from './AdminApkReleaseModal';
import type { CurrencyCode, Tenant, TenantDatabase, TenantMember } from '../types/pos';
import { SEED_DATABASES, SEED_TENANTS } from '../data/seedData';
import {
  type AdminLicenseFilter,
  buildLicensesCsv,
  buildWhatsAppUrl,
  computeAdminLicenseStats,
  evaluateLicenseStatus,
  filterTenantsForAdmin,
  formatCurrency,
  formatLicenseExpiryReminderWhatsApp,
  formatShortDate,
  generateLicenseKey,
  getDefaultTicketConfig,
  getTenantClientUsername,
  isSuperAdminEmail,
  normalizeUsername,
  SUPER_ADMIN_EMAIL,
  SUPER_ADMIN_EMAILS,
  withAppBase,
} from '../utils/posMath';
import { auth, signInWithGoogle, signOutUser, testConnection } from '../lib/firebase';
import {
  deleteTenantCloud,
  ensureAdminMarker,
  loadTenantDatabaseFromCloud,
  savePaymentSettingsCloud,
  saveTenantToCloud,
  subscribeAllTenantsForAdmin,
  updateTenantStatusCloud,
} from '../lib/firestoreStore';
import { AdminGeneratorModal, type GenerateLicensePayload } from './AdminGeneratorModal';
import { AdminTenantDrawer } from './AdminTenantDrawer';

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

function emptyDatabase(
  businessName: string,
  ownerEmail: string,
  ownerUid: string,
  clientUsername?: string
): TenantDatabase {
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
        name: ownerEmail.split('@')[0] || 'Administrador',
        username: clientUsername ? normalizeUsername(clientUsername) : undefined,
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

export function AdminApp() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [mode, setMode] = useState<'gate' | 'demo' | 'cloud'>(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      if (params.get('autostart') === '1') return 'demo';
      try {
        if (localStorage.getItem('kajapos_admin_mode_v1') === 'demo') return 'demo';
      } catch {
        // ignore storage errors
      }
    }
    return 'gate';
  });

  const [tenants, setTenants] = useState<Tenant[]>(() =>
    loadLocal(STORAGE_KEY_TENANTS, SEED_TENANTS)
  );
  const [databases, setDatabases] = useState<Record<string, TenantDatabase>>(() =>
    loadLocal(STORAGE_KEY_DBS, SEED_DATABASES)
  );
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<AdminLicenseFilter>('all');
  const [generatorOpen, setGeneratorOpen] = useState(false);
  const [selectedTenantId, setSelectedTenantId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [apkReleaseModalOpen, setApkReleaseModalOpen] = useState(false);
  const [gateUpdateModalOpen, setGateUpdateModalOpen] = useState(false);
  const appUpdater = useAppUpdater('admin');
  const [toast, setToast] = useState<string | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);

  const posUrl = useMemo(() => {
    if (typeof window === 'undefined') return '/';
    return `${window.location.origin}/`;
  }, []);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 2800);
  }, []);

  // Keep demo changes synced with the main POS localStorage keys
  useEffect(() => {
    if (mode === 'demo') {
      try {
        localStorage.setItem('kajapos_admin_mode_v1', 'demo');
      } catch {
        // ignore storage errors
      }
    }
    if (mode !== 'cloud') {
      try {
        localStorage.setItem(STORAGE_KEY_TENANTS, JSON.stringify(tenants));
        localStorage.setItem(STORAGE_KEY_DBS, JSON.stringify(databases));
      } catch {
        // ignore quota errors
      }
    }
  }, [tenants, databases, mode]);

  // Listen to Firebase Auth state and require super admin email for cloud access
  useEffect(() => {
    if (!auth) {
      setAuthReady(true);
      return;
    }
    testConnection().catch(() => {});
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (!nextUser) return;
      const email = (nextUser.email || '').toLowerCase();
      if (isSuperAdminEmail(email)) {
        setAuthError(null);
        try {
          await ensureAdminMarker(nextUser.uid, nextUser.email || email);
          setMode('cloud');
        } catch (err) {
          console.error(err);
          setAuthError('No se pudo validar tu sesión de administrador en la nube.');
        }
      } else {
        setAuthError(`Acceso restringido: ${nextUser.email} no tiene permisos de super administrador.`);
      }
    });
    return unsub;
  }, []);

  // Real-time monitoring subscription for all tenants in Cloud mode
  useEffect(() => {
    if (mode !== 'cloud' || !authReady || !user) return;
    if (!isSuperAdminEmail(user.email)) return;

    setSyncError(null);
    const unsub = subscribeAllTenantsForAdmin(
      (list) => {
        setTenants(list);
      },
      (err) => {
        console.error(err);
        setSyncError('No se pudieron sincronizar las licencias en tiempo real.');
      }
    );
    return unsub;
  }, [mode, authReady, user]);

  const stats = useMemo(() => computeAdminLicenseStats(tenants), [tenants]);
  const filtered = useMemo(
    () => filterTenantsForAdmin(tenants, search, filter),
    [tenants, search, filter]
  );
  const selectedTenant = useMemo(
    () => (selectedTenantId ? tenants.find((t) => t.id === selectedTenantId) || null : null),
    [tenants, selectedTenantId]
  );

  const mrrSummary = useMemo(() => {
    const entries = Object.entries(stats.mrrByCurrency) as [CurrencyCode, number][];
    if (entries.length === 0) return formatCurrency(0, 'MXN');
    return entries.map(([curr, val]) => formatCurrency(val, curr)).join(' · ');
  }, [stats.mrrByCurrency]);

  const handleGoogleLogin = async () => {
    setAuthLoading(true);
    setAuthError(null);
    try {
      await signInWithGoogle();
    } catch (err) {
      setAuthError(
        err instanceof Error ? err.message : 'No se pudo iniciar sesión con Google.'
      );
    } finally {
      setAuthLoading(false);
    }
  };

  const handleLogout = async () => {
    try {
      localStorage.removeItem('kajapos_admin_mode_v1');
    } catch {
      // ignore storage errors
    }
    if (user) {
      await signOutUser();
    }
    setMode('gate');
    setSelectedTenantId(null);
    setAuthError(null);
  };

  const copyKey = (tenant: Tenant) => {
    navigator.clipboard?.writeText(tenant.licenseKey).then(() => {
      setCopiedId(tenant.id);
      setTimeout(() => setCopiedId(null), 1800);
    });
  };

  const handleExportCsv = () => {
    const csv = buildLicensesCsv(tenants);
    const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `kajapos-licencias-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('CSV de licencias descargado.');
  };

  const handleGenerate = (payload: GenerateLicensePayload): Tenant[] => {
    const now = new Date();
    const nowIso = now.toISOString();
    const createdTenants: Tenant[] = [];
    const createdDbs: Record<string, TenantDatabase> = {};

    for (let i = 0; i < payload.quantity; i++) {
      const exp = new Date(now.getTime());
      exp.setDate(exp.getDate() + payload.daysValid);
      const id = `neg-${Date.now().toString(36)}-${i}`;
      const name =
        payload.quantity > 1 ? `${payload.businessName} #${i + 1}` : payload.businessName;
      const clientUsername =
        payload.quantity > 1
          ? `${normalizeUsername(payload.clientUsername)}${i + 1}`
          : normalizeUsername(payload.clientUsername);
      const key = i === 0 && payload.firstKey ? payload.firstKey : generateLicenseKey();

      const newTenant: Tenant = {
        id,
        businessName: name,
        clientUsername,
        licenseKey: key,
        status: 'active',
        plan: payload.plan,
        ownerEmail: payload.ownerEmail,
        ownerUid: user?.uid || 'demo-owner',
        maxUsers: payload.maxUsers,
        currency: payload.currency,
        monthlyFee: payload.monthlyFee,
        expiresAt: exp.toISOString(),
        notes: payload.notes,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      const dbInit = emptyDatabase(name, payload.ownerEmail, user?.uid || 'demo-owner', clientUsername);
      createdTenants.push(newTenant);
      createdDbs[id] = dbInit;

      if (mode === 'cloud') {
        const ownerMember: TenantMember = dbInit.members[0];
        saveTenantToCloud(newTenant, ownerMember).catch(console.error);
        savePaymentSettingsCloud(id, dbInit.settings).catch(console.error);
      }
    }

    setTenants((prev) => [...createdTenants, ...prev]);
    setDatabases((prev) => ({ ...prev, ...createdDbs }));
    showToast(
      createdTenants.length === 1
        ? `Licencia ${createdTenants[0].licenseKey} emitida.`
        : `${createdTenants.length} licencias emitidas correctamente.`
    );
    return createdTenants;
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
        ? `Acceso cerrado para ${target.businessName}.`
        : `Licencia reactivada para ${target.businessName}.`
    );
  };

  const handleRenewLicense = (tenantId: string, daysToAdd: number) => {
    const target = tenants.find((t) => t.id === tenantId);
    if (!target) return;
    const base =
      new Date(target.expiresAt).getTime() > Date.now() ? new Date(target.expiresAt) : new Date();
    base.setDate(base.getDate() + daysToAdd);
    const nextExp = base.toISOString();
    setTenants((prev) =>
      prev.map((t) =>
        t.id === tenantId
          ? { ...t, status: 'active', expiresAt: nextExp, updatedAt: new Date().toISOString() }
          : t
      )
    );
    if (mode === 'cloud') {
      updateTenantStatusCloud(tenantId, { status: 'active', expiresAt: nextExp }).catch(
        console.error
      );
    }
    showToast(`Vigencia de ${target.businessName} extendida +${daysToAdd} días.`);
  };

  const handleSavePatch = (
    tenantId: string,
    patch: Partial<
      Pick<
        Tenant,
        | 'businessName'
        | 'clientUsername'
        | 'ownerEmail'
        | 'plan'
        | 'currency'
        | 'monthlyFee'
        | 'maxUsers'
        | 'expiresAt'
        | 'notes'
        | 'licenseKey'
      >
    >
  ) => {
    const nowIso = new Date().toISOString();
    setTenants((prev) =>
      prev.map((t) => (t.id === tenantId ? { ...t, ...patch, updatedAt: nowIso } : t))
    );
    if (mode === 'cloud') {
      updateTenantStatusCloud(tenantId, patch).catch(console.error);
    }
    showToast('Licencia actualizada correctamente.');
  };

  const handleDeleteTenant = (tenantId: string) => {
    if (tenants.length <= 1) return;
    setTenants((prev) => prev.filter((t) => t.id !== tenantId));
    if (mode === 'cloud') {
      deleteTenantCloud(tenantId).catch(console.error);
    }
    showToast('Licencia eliminada.');
  };

  const loadCloudDbForDrawer = useCallback(async (tenantId: string): Promise<TenantDatabase | null> => {
    const dbData = await loadTenantDatabaseFromCloud(tenantId);
    const fallback = emptyDatabase('Negocio', SUPER_ADMIN_EMAIL, 'admin');
    return {
      products: dbData.products,
      customers: dbData.customers,
      sales: dbData.sales,
      credits: dbData.credits,
      payments: dbData.payments,
      cashClosures: dbData.cashClosures || [],
      members: dbData.members,
      settings: dbData.settings ?? fallback.settings,
    };
  }, []);

  // --- Gate / Auth screen ---
  if (mode === 'gate') {
    const isUnauthorizedUser = Boolean(user && !isSuperAdminEmail(user.email));

    return (
      <div className="min-h-screen bg-[#0F172A] flex flex-col justify-center px-4 py-10">
        <div className="mx-auto w-full max-w-md rounded-2xl border border-slate-700/80 bg-white overflow-hidden">
          <div className="bg-[#0F172A] px-7 py-6 border-b border-slate-700/60">
            <div className="flex items-center gap-2.5 text-teal-400">
              <ShieldCheck className="h-5 w-5" />
              <span className="text-xs font-semibold uppercase tracking-widest">
                Consola Privada
              </span>
            </div>
            <h1 className="mt-2 text-2xl font-bold tracking-tight text-white font-display">
              KajaPOS Admin
            </h1>
            <p className="mt-1 text-sm text-slate-300">
              Genera licencias web, monitorea cada base de datos y cierra accesos de forma remota.
            </p>
          </div>

          <div className="p-7 space-y-4">
            {isUnauthorizedUser ? (
              <div className="rounded-lg border border-[#FCA5A5] bg-[#FEF2F2] p-4 space-y-2">
                <div className="flex items-center gap-2 text-[#B91C1C]">
                  <ShieldAlert className="h-4 w-4 shrink-0" />
                  <p className="text-xs font-semibold">Cuenta sin permiso de administrador</p>
                </div>
                <p className="text-xs text-[#7F1D1D]">
                  Iniciaste sesión como <strong>{user?.email}</strong>. Esta página es exclusiva para{' '}
                  <strong>{SUPER_ADMIN_EMAILS.join(' o ')}</strong>.
                </p>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="mt-1 rounded-lg border border-[#FCA5A5] bg-white px-3 py-1.5 text-xs font-semibold text-[#B91C1C] hover:bg-[#FEE2E2]"
                >
                  Cambiar cuenta
                </button>
              </div>
            ) : (
              <>
                <button
                  type="button"
                  onClick={handleGoogleLogin}
                  disabled={authLoading}
                  className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#0F766E] px-4 py-3 text-sm font-semibold text-white hover:bg-[#0D645E] disabled:opacity-60"
                >
                  <ShieldCheck className="h-4 w-4" />
                  {authLoading ? 'Verificando acceso...' : 'Entrar con Google (Nube en vivo)'}
                </button>

                <button
                  type="button"
                  onClick={() => setMode('demo')}
                  className="flex w-full items-center justify-center gap-2 rounded-lg border border-[#D0D5DD] px-4 py-3 text-sm font-semibold text-[#344054] hover:bg-[#F9FAFB]"
                >
                  <KeyRound className="h-4 w-4" />
                  Entrar en modo demo local
                </button>

                <p className="text-[11px] text-center text-[#667085]">
                  Exclusivo para <span className="font-mono">{SUPER_ADMIN_EMAILS.join(' · ')}</span> en modo nube.
                </p>
              </>
            )}

            {authError && !isUnauthorizedUser && (
              <p role="alert" className="text-xs font-medium text-[#B91C1C] text-center">
                {authError}
              </p>
            )}

            <div className="border-t border-[#E4E7EC] pt-4 flex flex-wrap items-center justify-between gap-2">
              <PWAInstallButton
                compact
                label="Instalar App Admin"
                appTitle="Kaja Admin"
                showHelperFallback
              />
              <a
                href={withAppBase('apps.html?modo=admin')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#D0D5DD] bg-[#F9FAFB] px-3 py-1.5 text-xs font-semibold text-[#111827] hover:bg-[#F2F4F7]"
              >
                <Smartphone className="h-3.5 w-3.5 text-[#0F766E]" />
                <span>3 Apps / APK</span>
              </a>
              <button
                type="button"
                onClick={() => setGateUpdateModalOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#D0D5DD] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#344054] hover:bg-[#F9FAFB]"
              >
                <RefreshCw className="h-3.5 w-3.5 text-[#0F766E]" />
                <span>Actualizar</span>
                {(appUpdater.hasApkUpdate || appUpdater.hasSwUpdate) && (
                  <span className="h-2 w-2 rounded-full bg-[#EA580C]" />
                )}
              </button>
              <a
                href={withAppBase('')}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#475467] hover:text-[#0F766E]"
              >
                Ver POS
                <ArrowUpRight className="h-3.5 w-3.5" />
              </a>
            </div>
          </div>
        </div>
        <AppUpdateModal
          open={gateUpdateModalOpen}
          onClose={() => setGateUpdateModalOpen(false)}
          role="admin"
          appLabel="KajaPOS Admin"
          accentColor="#0F172A"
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

  return (
    <div className="min-h-screen bg-[#F6F7F9]">
      {/* Executive Command Header */}
      <header className="sticky top-0 z-30 bg-[#0F172A] text-white border-b border-slate-800">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 sm:px-6 py-3.5">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#0F766E] text-white shrink-0">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="text-base sm:text-lg font-bold tracking-tight font-display truncate">
                  KajaPOS Admin
                </h1>
                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-300 whitespace-nowrap">
                  <Activity className="h-3 w-3" />
                  {mode === 'cloud' ? 'En vivo' : 'Demo local'}
                </span>
              </div>
              <p className="text-[11px] text-slate-400 truncate">
                {mode === 'cloud' ? user?.email : `Vista previa · ${SUPER_ADMIN_EMAIL}`}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <PWAInstallButton
              compact
              label="Instalar App Admin"
              appTitle="Kaja Admin"
              darkSurface
              showHelperFallback
            />
            <a
              href={withAppBase('apps.html?modo=admin')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-teal-500/40 bg-teal-950/60 px-3 py-2 text-xs font-semibold text-teal-200 hover:bg-teal-900/70 whitespace-nowrap"
            >
              <Smartphone className="h-3.5 w-3.5 text-teal-300" />
              <span>3 Apps / APK</span>
            </a>
            <button
              type="button"
              onClick={() => setApkReleaseModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-800 whitespace-nowrap"
            >
              <Package className="h-3.5 w-3.5 text-amber-400" />
              <span>Actualizar APKs</span>
              {(appUpdater.hasApkUpdate || appUpdater.hasSwUpdate) && (
                <span className="h-2 w-2 rounded-full bg-[#EA580C]" />
              )}
            </button>
            <a
              href={withAppBase('')}
              className="hidden sm:inline-flex items-center gap-1 rounded-lg border border-slate-700 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-800 whitespace-nowrap"
            >
              Ver POS
              <ArrowUpRight className="h-3.5 w-3.5" />
            </a>
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-800 whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Exportar CSV</span>
            </button>
            <button
              type="button"
              onClick={() => setGeneratorOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F766E] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#0D645E] whitespace-nowrap"
            >
              <Plus className="h-4 w-4" />
              Generar licencia
            </button>
            <button
              type="button"
              onClick={handleLogout}
              aria-label="Cerrar sesión de administrador"
              className="rounded-lg border border-slate-700 p-2 text-slate-300 hover:bg-slate-800 hover:text-white"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 sm:px-6 py-6 space-y-6">
        {syncError && (
          <div role="alert" className="rounded-lg border border-[#FCA5A5] bg-[#FEF2F2] px-4 py-3 text-xs font-medium text-[#B91C1C]">
            {syncError}
          </div>
        )}

        {/* Monitoring KPIs */}
        <section aria-label="Resumen de licencias" className="grid grid-cols-2 lg:grid-cols-5 gap-3 sm:gap-4">
          <div className="rounded-xl border border-[#E4E7EC] bg-white px-4 py-4">
            <p className="text-xs font-medium text-[#667085]">Total licencias</p>
            <p className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-[#111827]">
              {stats.total}
            </p>
            <p className="mt-1 text-[11px] text-[#667085]">{stats.activeSeats} cupos activos</p>
          </div>
          <div className="rounded-xl border border-[#E4E7EC] bg-white px-4 py-4">
            <p className="text-xs font-medium text-[#667085]">Activas</p>
            <p className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-[#15803D]">
              {stats.active}
            </p>
            <p className="mt-1 text-[11px] text-[#667085]">
              {stats.total > 0 ? Math.round((stats.active / stats.total) * 100) : 0}% operando
            </p>
          </div>
          <div className="rounded-xl border border-[#E4E7EC] bg-white px-4 py-4">
            <p className="text-xs font-medium text-[#667085]">Por vencer (≤ 7 d)</p>
            <p className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-[#B45309]">
              {stats.expiringSoon}
            </p>
            <p className="mt-1 text-[11px] text-[#667085]">Para dar seguimiento</p>
          </div>
          <div className="rounded-xl border border-[#E4E7EC] bg-white px-4 py-4">
            <p className="text-xs font-medium text-[#667085]">Cerradas / Vencidas</p>
            <p className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-[#B91C1C]">
              {stats.blocked}
            </p>
            <p className="mt-1 text-[11px] text-[#667085]">
              {stats.suspended} {stats.suspended === 1 ? 'cerrada' : 'cerradas'} · {stats.expired}{' '}
              {stats.expired === 1 ? 'vencida' : 'vencidas'}
            </p>
          </div>
          <div className="col-span-2 lg:col-span-1 rounded-xl border border-[#E4E7EC] bg-white px-4 py-4">
            <p className="text-xs font-medium text-[#667085]">Ingreso mensual est.</p>
            <p className="mt-1.5 text-xl font-bold font-mono tabular-nums text-[#0F766E] truncate">
              {mrrSummary}
            </p>
            <p className="mt-1 text-[11px] text-[#667085]">Solo licencias activas</p>
          </div>
        </section>

        {/* Filter & search bar */}
        <section className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'all', label: `Todas (${stats.total})` },
                { id: 'active', label: `Activas (${stats.active})` },
                { id: 'expiring', label: `Por vencer (${stats.expiringSoon})` },
                { id: 'blocked', label: `Cerradas (${stats.blocked})` },
              ] as const
            ).map((tab) => {
              const active = filter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilter(tab.id)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors ${
                    active
                      ? 'bg-[#0F172A] text-white'
                      : 'border border-[#E4E7EC] bg-white text-[#475467] hover:bg-[#F9FAFB]'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <div className="relative w-full md:w-80">
            <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[#98A2B3]" />
            <input
              type="search"
              aria-label="Buscar licencias"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar negocio, correo o clave KJ-..."
              className="w-full rounded-lg border border-[#D0D5DD] bg-white py-2 pl-9 pr-3 text-sm focus:border-[#0F766E] focus:outline-none"
            />
          </div>
        </section>

        {/* Monitoring Table (desktop) & Cards (mobile) */}
        <section className="overflow-hidden rounded-xl border border-[#E4E7EC] bg-white">
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E4E7EC] bg-[#F9FAFB] text-xs font-medium text-[#667085]">
                  <th className="px-4 py-3">Negocio / Titular</th>
                  <th className="px-4 py-3">Clave</th>
                  <th className="px-4 py-3">Estado</th>
                  <th className="px-4 py-3">Vigencia</th>
                  <th className="px-4 py-3 text-right">Cuota</th>
                  <th className="px-4 py-3 text-right">Control</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E4E7EC] text-sm">
                {filtered.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-10 text-center text-sm text-[#667085]">
                      No hay licencias que coincidan con tu búsqueda o filtro.
                    </td>
                  </tr>
                ) : (
                  filtered.map((t) => {
                    const ev = evaluateLicenseStatus(t);
                    const waHref = buildWhatsAppUrl(
                      '',
                      formatLicenseExpiryReminderWhatsApp(t),
                      '52'
                    );
                    return (
                      <tr key={t.id} className="hover:bg-[#F9FAFB]">
                        <td className="px-4 py-3.5">
                          <button
                            type="button"
                            onClick={() => setSelectedTenantId(t.id)}
                            className="text-left group"
                          >
                            <p className="font-semibold text-[#111827] group-hover:text-[#0F766E]">
                              {t.businessName}
                            </p>
                            <p className="text-xs text-[#667085]">
                              <span className="font-mono font-semibold text-[#0F766E]">
                                @{getTenantClientUsername(t)}
                              </span>{' '}
                              · {t.ownerEmail} · {t.maxUsers} usuarios · {t.plan}
                            </p>
                          </button>
                        </td>
                        <td className="px-4 py-3.5">
                          <button
                            type="button"
                            onClick={() => copyKey(t)}
                            title="Copiar clave"
                            className="inline-flex items-center gap-1.5 font-mono text-xs text-[#344054] hover:text-[#0F766E]"
                          >
                            <KeyRound className="h-3.5 w-3.5" />
                            <span>{t.licenseKey}</span>
                            {copiedId === t.id ? (
                              <Check className="h-3.5 w-3.5 text-[#15803D]" />
                            ) : (
                              <Copy className="h-3 w-3 text-[#98A2B3]" />
                            )}
                          </button>
                        </td>
                        <td className="px-4 py-3.5">
                          <span
                            className={`inline-flex items-center gap-1.5 text-xs font-semibold ${
                              !ev.usable
                                ? 'text-[#B91C1C]'
                                : ev.daysLeft !== null && ev.daysLeft <= 7
                                ? 'text-[#B45309]'
                                : 'text-[#15803D]'
                            }`}
                          >
                            <span
                              className={`h-1.5 w-1.5 rounded-full ${
                                !ev.usable
                                  ? 'bg-[#B91C1C]'
                                  : ev.daysLeft !== null && ev.daysLeft <= 7
                                  ? 'bg-[#B45309]'
                                  : 'bg-[#15803D]'
                              }`}
                            />
                            {ev.label}
                          </span>
                        </td>
                        <td className="px-4 py-3.5 text-xs text-[#475467] tabular-nums">
                          {t.plan === 'vitalicio' ? 'Sin vencimiento' : formatShortDate(t.expiresAt)}
                        </td>
                        <td className="px-4 py-3.5 text-right font-mono text-xs tabular-nums text-[#111827]">
                          {formatCurrency(t.monthlyFee, t.currency)}
                        </td>
                        <td className="px-4 py-3.5 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setSelectedTenantId(t.id)}
                              className="rounded-lg border border-[#D0D5DD] px-2.5 py-1.5 text-xs font-semibold text-[#344054] hover:bg-[#F2F4F7]"
                            >
                              Monitorear
                            </button>
                            <a
                              href={waHref}
                              target="_blank"
                              rel="noopener noreferrer"
                              title="Enviar recordatorio por WhatsApp"
                              aria-label={`WhatsApp ${t.businessName}`}
                              className="rounded-lg border border-[#D0D5DD] p-1.5 text-[#15803D] hover:bg-[#F0FDF4]"
                            >
                              <MessageCircle className="h-3.5 w-3.5" />
                            </a>
                            <button
                              type="button"
                              onClick={() => handleRenewLicense(t.id, 30)}
                              title="Renovar +30 días"
                              aria-label={`Renovar 30 días ${t.businessName}`}
                              className="rounded-lg border border-[#D0D5DD] p-1.5 text-[#344054] hover:bg-[#F9FAFB]"
                            >
                              <RefreshCw className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleToggleLicense(t.id)}
                              className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold whitespace-nowrap ${
                                t.status === 'suspended'
                                  ? 'bg-[#0F766E] text-white hover:bg-[#0D645E]'
                                  : 'border border-[#FCA5A5] bg-[#FEF2F2] text-[#B91C1C] hover:bg-[#FEE2E2]'
                              }`}
                            >
                              {t.status === 'suspended' ? (
                                <>
                                  <Unlock className="h-3 w-3" />
                                  Reactivar
                                </>
                              ) : (
                                <>
                                  <Lock className="h-3 w-3" />
                                  Cerrar
                                </>
                              )}
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Mobile cards */}
          <div className="md:hidden divide-y divide-[#E4E7EC]">
            {filtered.length === 0 ? (
              <p className="px-4 py-8 text-center text-sm text-[#667085]">
                No hay licencias para mostrar.
              </p>
            ) : (
              filtered.map((t) => {
                const ev = evaluateLicenseStatus(t);
                return (
                  <div key={t.id} className="p-4 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-semibold text-[#111827] truncate">{t.businessName}</p>
                        <p className="text-xs text-[#667085] truncate">
                          <span className="font-mono font-semibold text-[#0F766E]">
                            @{getTenantClientUsername(t)}
                          </span>{' '}
                          · {t.ownerEmail}
                        </p>
                      </div>
                      <span
                        className={`text-xs font-semibold whitespace-nowrap ${
                          !ev.usable
                            ? 'text-[#B91C1C]'
                            : ev.daysLeft !== null && ev.daysLeft <= 7
                            ? 'text-[#B45309]'
                            : 'text-[#15803D]'
                        }`}
                      >
                        {ev.label}
                      </span>
                    </div>

                    <div className="flex items-center justify-between text-xs">
                      <button
                        type="button"
                        onClick={() => copyKey(t)}
                        className="inline-flex items-center gap-1 font-mono text-[#344054]"
                      >
                        <KeyRound className="h-3 w-3" />
                        {t.licenseKey}
                      </button>
                      <span className="font-mono font-semibold text-[#111827]">
                        {formatCurrency(t.monthlyFee, t.currency)}
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setSelectedTenantId(t.id)}
                        className="flex-1 rounded-lg border border-[#D0D5DD] py-1.5 text-xs font-semibold text-[#344054]"
                      >
                        Monitorear
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRenewLicense(t.id, 30)}
                        className="rounded-lg border border-[#D0D5DD] px-2.5 py-1.5 text-xs font-semibold text-[#344054]"
                      >
                        +30 d
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggleLicense(t.id)}
                        className={`flex-1 rounded-lg py-1.5 text-xs font-semibold ${
                          t.status === 'suspended'
                            ? 'bg-[#0F766E] text-white'
                            : 'border border-[#FCA5A5] bg-[#FEF2F2] text-[#B91C1C]'
                        }`}
                      >
                        {t.status === 'suspended' ? 'Reactivar' : 'Cerrar'}
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </section>
      </main>

      {generatorOpen && (
        <AdminGeneratorModal
          posUrl={posUrl}
          onClose={() => setGeneratorOpen(false)}
          onGenerate={handleGenerate}
        />
      )}

      {selectedTenant && (
        <AdminTenantDrawer
          tenant={selectedTenant}
          posUrl={posUrl}
          mode={mode === 'cloud' ? 'cloud' : 'demo'}
          localDb={databases[selectedTenant.id]}
          loadCloudDb={loadCloudDbForDrawer}
          canDelete={tenants.length > 1}
          onClose={() => setSelectedTenantId(null)}
          onSavePatch={handleSavePatch}
          onToggleLicense={handleToggleLicense}
          onRenewLicense={handleRenewLicense}
          onDeleteTenant={handleDeleteTenant}
        />
      )}

      <AdminApkReleaseModal
        open={apkReleaseModalOpen}
        onClose={() => setApkReleaseModalOpen(false)}
        adminEmail={user?.email || SUPER_ADMIN_EMAIL}
        isCloudMode={mode === 'cloud'}
        installedVersionCode={appUpdater.installedVersionCode}
        installedVersionName={appUpdater.installedVersionName}
        remoteRelease={appUpdater.remoteRelease}
        hasApkUpdate={appUpdater.hasApkUpdate}
        hasSwUpdate={appUpdater.hasSwUpdate}
        applyingWebUpdate={appUpdater.applyingWebUpdate}
        apkDownloadUrl={appUpdater.apkDownloadUrl}
        onApplyWebUpdate={appUpdater.applyWebUpdate}
        onMarkInstalled={appUpdater.markInstalledVersion}
        onPublished={() => {
          appUpdater.checkNow().catch(() => {});
        }}
      />

      {toast && (
        <div
          role="status"
          className="fixed bottom-5 right-5 z-50 rounded-lg bg-[#0F172A] px-4 py-2.5 text-xs font-semibold text-white shadow-lg"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
