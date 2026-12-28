import React, { useMemo, useState } from 'react';
import {
  Check,
  KeyRound,
  Lock,
  LogOut,
  MessageCircle,
  Printer,
  Receipt,
  Search,
  Share2,
  Trash2,
  Truck,
  X,
} from 'lucide-react';
import type {
  CashClosure,
  CurrencyCode,
  Customer,
  FulfillmentType,
  PaymentSettings,
  Sale,
  ShippingStatus,
  TenantMember,
} from '../types/pos';
import {
  buildWhatsAppUrl,
  computeShiftSummary,
  formatCashClosureWhatsApp,
  formatCurrency,
  formatSaleMethodLabel,
  formatSaleTicketWhatsApp,
  formatShippingUpdateWhatsApp,
  formatShortDate,
  generateFolio,
  generateSalt,
  getShippingStatusMeta,
  hashSubUserPassword,
  normalizeUsername,
  resolveTicketConfig,
  roundMoney,
  SHIPPING_STATUS_OPTIONS,
} from '../utils/posMath';
import { TicketPreview } from './TicketPreview';

interface SalesViewProps {
  businessName: string;
  currency: CurrencyCode;
  sales: Sale[];
  customers: Customer[];
  members: TenantMember[];
  cashClosures: CashClosure[];
  settings: PaymentSettings;
  isDemoMode?: boolean;
  initialAuthMember?: TenantMember | null;
  onAuthSignIn?: (member: TenantMember) => void;
  onAuthSignOut?: () => void;
  onCloseRegister: (closure: CashClosure) => void;
  onUpdateSaleShipping?: (
    saleId: string,
    patch: {
      fulfillmentType: FulfillmentType;
      shippingStatus: ShippingStatus;
      shippingCarrier?: string;
      trackingNumber?: string;
      estimatedDelivery?: string;
      shippingNotes?: string;
    }
  ) => void;
  canDeleteSales?: boolean;
  onDeleteSale?: (saleId: string) => void;
  onClearSalesHistory?: () => void;
  onSetupInitialSubUser?: (
    memberId: string,
    payload: { username: string; passwordHash?: string; passwordSalt?: string }
  ) => { ok: boolean; error?: string };
}

type InnerTab = 'ventas' | 'envios' | 'corte' | 'historial';
type ShippingFilter = 'activos' | 'en_transito' | 'listo' | 'entregado' | 'todos';

export const SalesView: React.FC<SalesViewProps> = ({
  businessName,
  currency,
  sales,
  customers,
  members,
  cashClosures,
  settings,
  isDemoMode = false,
  initialAuthMember = null,
  onAuthSignIn,
  onAuthSignOut,
  onCloseRegister,
  onUpdateSaleShipping,
  canDeleteSales = false,
  onDeleteSale,
  onClearSalesHistory,
  onSetupInitialSubUser,
}) => {
  const [localAuthMember, setLocalAuthMember] = useState<TenantMember | null>(initialAuthMember);
  const authMember = onAuthSignIn ? initialAuthMember : localAuthMember;
  const setAuthMember = (m: TenantMember | null) => {
    setLocalAuthMember(m);
    if (m) onAuthSignIn?.(m);
    else onAuthSignOut?.();
  };
  const [loginUser, setLoginUser] = useState('');
  const [loginPass, setLoginPass] = useState('');
  const [loginError, setLoginError] = useState<string | null>(null);
  const [loginBusy, setLoginBusy] = useState(false);

  const [tab, setTab] = useState<InnerTab>('ventas');
  const [search, setSearch] = useState('');
  const [viewingSale, setViewingSale] = useState<Sale | null>(null);
  const [waPhone, setWaPhone] = useState('');
  const [copied, setCopied] = useState(false);

  const [openingFloat, setOpeningFloat] = useState('0');
  const [countedCash, setCountedCash] = useState('');
  const [closureNotes, setClosureNotes] = useState('');
  const [closureError, setClosureError] = useState<string | null>(null);
  const [viewingClosure, setViewingClosure] = useState<CashClosure | null>(null);
  const [closureWaPhone, setClosureWaPhone] = useState('');
  const [closureCopied, setClosureCopied] = useState(false);

  const [shippingFilter, setShippingFilter] = useState<ShippingFilter>('activos');
  const [editingShippingSale, setEditingShippingSale] = useState<Sale | null>(null);
  const [shipStatusDraft, setShipStatusDraft] = useState<ShippingStatus>('por_pedir');
  const [shipCarrierDraft, setShipCarrierDraft] = useState('');
  const [shipTrackingDraft, setShipTrackingDraft] = useState('');
  const [shipEtaDraft, setShipEtaDraft] = useState('');
  const [shipNotesDraft, setShipNotesDraft] = useState('');
  const [confirmDeleteSale, setConfirmDeleteSale] = useState<Sale | null>(null);
  const [confirmClearAllOpen, setConfirmClearAllOpen] = useState(false);

  const ticketConfig = resolveTicketConfig(businessName, settings.ticket);

  const sortedClosures = useMemo(
    () => [...cashClosures].sort((a, b) => b.closedAt.localeCompare(a.closedAt)),
    [cashClosures]
  );
  const lastClosedAt = sortedClosures[0]?.closedAt || null;

  const shiftSummary = useMemo(
    () => computeShiftSummary(sales, lastClosedAt, Number(openingFloat) || 0),
    [sales, lastClosedAt, openingFloat]
  );

  const filteredSales = useMemo(() => {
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

  const shippingSales = useMemo(
    () =>
      sales
        .filter((s) => s.fulfillmentType === 'pedido')
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    [sales]
  );

  const activeShippingCount = useMemo(
    () =>
      shippingSales.filter(
        (s) => s.shippingStatus !== 'entregado' && s.shippingStatus !== 'cancelado'
      ).length,
    [shippingSales]
  );

  const filteredShippingSales = useMemo(() => {
    const q = search.trim().toLowerCase();
    return shippingSales.filter((s) => {
      const st = s.shippingStatus || 'por_pedir';
      const matchFilter =
        shippingFilter === 'todos'
          ? true
          : shippingFilter === 'activos'
          ? st !== 'entregado' && st !== 'cancelado'
          : st === shippingFilter;
      const matchQ =
        !q ||
        s.folio.toLowerCase().includes(q) ||
        s.customerName.toLowerCase().includes(q) ||
        s.itemsSummary.toLowerCase().includes(q) ||
        (s.trackingNumber || '').toLowerCase().includes(q) ||
        (s.shippingCarrier || '').toLowerCase().includes(q);
      return matchFilter && matchQ;
    });
  }, [shippingSales, shippingFilter, search]);

  const openShippingEditor = (sale: Sale) => {
    setEditingShippingSale(sale);
    setShipStatusDraft(sale.shippingStatus || 'por_pedir');
    setShipCarrierDraft(sale.shippingCarrier || '');
    setShipTrackingDraft(sale.trackingNumber || '');
    setShipEtaDraft(sale.estimatedDelivery || '');
    setShipNotesDraft(sale.shippingNotes || '');
  };

  const saveShippingDraft = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingShippingSale || !onUpdateSaleShipping) return;
    onUpdateSaleShipping(editingShippingSale.id, {
      fulfillmentType: 'pedido',
      shippingStatus: shipStatusDraft,
      shippingCarrier: shipCarrierDraft.trim() || undefined,
      trackingNumber: shipTrackingDraft.trim() || undefined,
      estimatedDelivery: shipEtaDraft.trim() || undefined,
      shippingNotes: shipNotesDraft.trim() || undefined,
    });
    setEditingShippingSale(null);
  };

  const quickSetShippingStatus = (sale: Sale, nextStatus: ShippingStatus) => {
    if (!onUpdateSaleShipping) return;
    onUpdateSaleShipping(sale.id, {
      fulfillmentType: 'pedido',
      shippingStatus: nextStatus,
      shippingCarrier: sale.shippingCarrier,
      trackingNumber: sale.trackingNumber,
      estimatedDelivery: sale.estimatedDelivery,
      shippingNotes: sale.shippingNotes,
    });
  };

  const countedNumber = countedCash.trim() === '' ? null : Number(countedCash);
  const difference =
    countedNumber !== null && Number.isFinite(countedNumber)
      ? roundMoney(countedNumber - shiftSummary.expectedCash)
      : null;

  const handleUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError(null);
    const cleanUser = normalizeUsername(loginUser);
    if (!cleanUser) {
      setLoginError('Ingresa tu usuario.');
      return;
    }

    setLoginBusy(true);
    try {
      // If no subuser has a username yet, allow creating the first owner credential right here
      if (members.every((m) => !m.username) && members[0] && onSetupInitialSubUser) {
        if (cleanUser.length < 3) {
          setLoginError('Usa al menos 3 caracteres para el usuario.');
          return;
        }
        if (loginPass.length > 0 && loginPass.length < 4) {
          setLoginError('Si asignas contraseña, usa al menos 4 caracteres (o déjala vacía).');
          return;
        }
        let salt: string | undefined;
        let passwordHash: string | undefined;
        if (loginPass.length >= 4) {
          salt = generateSalt();
          passwordHash = await hashSubUserPassword(salt, cleanUser, loginPass);
        }
        const res = onSetupInitialSubUser(members[0].id, {
          username: cleanUser,
          passwordSalt: salt,
          passwordHash,
        });
        if (!res.ok) {
          setLoginError(res.error || 'No se pudo configurar el usuario inicial.');
          return;
        }
        setAuthMember({ ...members[0], username: cleanUser, passwordSalt: salt, passwordHash });
        setLoginPass('');
        return;
      }

      const target = members.find(
        (m) => m.username && normalizeUsername(m.username) === cleanUser
      );
      if (!target || !target.active) {
        setLoginError('Usuario no encontrado o suspendido.');
        return;
      }

      // If this user has a password configured, verify it; otherwise allow entry with just username
      if (target.passwordHash && target.passwordSalt) {
        if (!loginPass) {
          setLoginError('Este usuario requiere contraseña.');
          return;
        }
        const computed = await hashSubUserPassword(target.passwordSalt, cleanUser, loginPass);
        if (computed !== target.passwordHash) {
          setLoginError('Contraseña incorrecta. Verifica tus credenciales.');
          return;
        }
      }

      setAuthMember(target);
      setLoginPass('');
      setLoginError(null);
    } finally {
      setLoginBusy(false);
    }
  };

  const handlePerformClose = (e: React.FormEvent) => {
    e.preventDefault();
    if (!authMember || !authMember.username) return;
    setClosureError(null);

    if (countedCash.trim() === '' || !Number.isFinite(Number(countedCash)) || Number(countedCash) < 0) {
      setClosureError('Ingresa el efectivo físico contado en caja.');
      return;
    }

    const nowIso = new Date().toISOString();
    const floatVal = roundMoney(Math.max(0, Number(openingFloat) || 0));
    const countedVal = roundMoney(Math.max(0, Number(countedCash)));
    const closure: CashClosure = {
      id: `corte-${Date.now()}`,
      folio: generateFolio('CRT', cashClosures.length + 1),
      closedByMemberId: authMember.id,
      closedByName: authMember.name,
      closedByUsername: authMember.username,
      openedAt: lastClosedAt || sales[sales.length - 1]?.createdAt || nowIso,
      closedAt: nowIso,
      openingFloat: floatVal,
      salesCount: shiftSummary.salesCount,
      cashSales: shiftSummary.cashSales,
      cardSales: shiftSummary.cardSales,
      transferSales: shiftSummary.transferSales,
      creditSales: shiftSummary.creditSales,
      totalSales: shiftSummary.totalSales,
      expectedCash: shiftSummary.expectedCash,
      countedCash: countedVal,
      difference: roundMoney(countedVal - shiftSummary.expectedCash),
      notes: closureNotes.trim() || undefined,
    };

    onCloseRegister(closure);
    setCountedCash('');
    setOpeningFloat('0');
    setClosureNotes('');
    setClosureWaPhone(settings.ticket?.contactPhone || '');
    setClosureCopied(false);
    setViewingClosure(closure);
    setTab('historial');
  };

  const openTicket = (sale: Sale) => {
    const matched = customers.find((c) => c.id === sale.customerId);
    setWaPhone(sale.customerPhone || matched?.phone || '');
    setCopied(false);
    setViewingSale(sale);
  };

  // --- Locked Cashier / Subuser Authentication Gate ---
  if (!authMember) {
    const membersWithUsername = members.filter((m) => m.active && m.username);
    const needsFirstSetup = membersWithUsername.length === 0;
    const demoHintUser = isDemoMode ? membersWithUsername[0]?.username : undefined;

    return (
      <div className="mx-auto max-w-md py-6">
        <div className="overflow-hidden rounded-2xl border border-[#E4E7EC] bg-white">
          <div className="bg-[#0F172A] px-6 py-5 text-white">
            <div className="flex items-center gap-2 text-teal-400">
              <Lock className="h-4 w-4" />
              <span className="text-xs font-semibold">Acceso protegido</span>
            </div>
            <h2 className="mt-1.5 text-xl font-bold font-display">
              {needsFirstSetup ? 'Configura tu usuario de caja' : 'Ventas y corte de caja'}
            </h2>
            <p className="mt-1 text-xs text-slate-300 leading-relaxed">
              {needsFirstSetup
                ? 'Crea un usuario (y contraseña opcional) para registrar ventas y cortes de caja.'
                : 'Ingresa tu usuario y contraseña (si tu cuenta tiene una asignada) para ver ventas y cerrar caja.'}
            </p>
          </div>

          <form onSubmit={handleUnlock} className="p-6 space-y-4">
            <div>
              <label htmlFor="sales-login-user" className="block text-xs font-medium text-[#344054]">
                Usuario
              </label>
              <input
                id="sales-login-user"
                type="text"
                autoComplete="username"
                required
                value={loginUser}
                onChange={(e) => setLoginUser(normalizeUsername(e.target.value))}
                placeholder={demoHintUser || 'cajero1'}
                className="mt-1 w-full rounded-lg border border-[#D0D5DD] px-3 py-2.5 font-mono text-sm text-[#111827] focus:border-[var(--brand-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--brand-primary)]/15"
              />
            </div>

            <div>
              <label htmlFor="sales-login-pass" className="block text-xs font-medium text-[#344054]">
                Contraseña (opcional si no tienes una)
              </label>
              <input
                id="sales-login-pass"
                type="password"
                autoComplete="current-password"
                value={loginPass}
                onChange={(e) => setLoginPass(e.target.value)}
                placeholder="Dejar vacía si no aplica"
                className="mt-1 w-full rounded-lg border border-[#D0D5DD] px-3 py-2.5 text-sm text-[#111827] focus:border-[var(--brand-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--brand-primary)]/15"
              />
            </div>

            {loginError && (
              <p role="alert" className="text-xs font-medium text-[#B91C1C]">
                {loginError}
              </p>
            )}

            <button
              type="submit"
              disabled={loginBusy}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-[var(--brand-primary)] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[var(--brand-primary-hover)] disabled:opacity-50"
            >
              <KeyRound className="h-4 w-4" />
              {loginBusy
                ? 'Verificando...'
                : needsFirstSetup
                ? 'Crear acceso y entrar'
                : 'Entrar a ventas y corte'}
            </button>

            {demoHintUser && (
              <p className="border-t border-[#E4E7EC] pt-3 text-[11px] text-[#667085] leading-relaxed">
                Usuarios disponibles aquí:{' '}
                <span className="font-mono text-[#111827]">
                  {membersWithUsername.map((m) => m.username).join(', ')}
                </span>
                . Si un cajero no tiene contraseña, déjala vacía.
              </p>
            )}
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Authenticated Subuser Session Header + Segmented Tabs */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-[#E4E7EC] bg-white px-4 py-3">
        <div className="flex items-center gap-1 p-1 rounded-lg bg-[#F2F4F7] overflow-x-auto">
          {(
            [
              { id: 'ventas', label: 'Registro de ventas' },
              {
                id: 'envios',
                label:
                  activeShippingCount > 0
                    ? `Pedidos y envíos (${activeShippingCount})`
                    : 'Pedidos y envíos',
              },
              { id: 'corte', label: 'Corte de caja' },
              { id: 'historial', label: `Cortes (${sortedClosures.length})` },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors ${
                tab === t.id
                  ? 'bg-white text-[#111827] shadow-sm'
                  : 'text-[#475467] hover:text-[#111827]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="flex items-center justify-between sm:justify-end gap-3 text-xs">
          <span className="text-[#475467] truncate">
            Sesión: <strong className="text-[#111827]">{authMember.name}</strong>{' '}
            <span className="font-mono text-[var(--brand-primary)]">@{authMember.username}</span>
          </span>
          <button
            type="button"
            onClick={() => {
              setAuthMember(null);
              setLoginPass('');
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#D0D5DD] bg-white px-3 py-1.5 font-semibold text-[#344054] hover:bg-[#F9FAFB] whitespace-nowrap"
          >
            <LogOut className="h-3.5 w-3.5" />
            Bloquear
          </button>
        </div>
      </div>

      {/* Tab 1: Sales Log */}
      {tab === 'ventas' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="rounded-xl border border-[#E4E7EC] bg-white px-5 py-4">
              <p className="text-xs font-medium text-[#667085]">Ventas registradas</p>
              <p className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-[#111827]">
                {sales.length}
              </p>
            </div>
            <div className="rounded-xl border border-[#E4E7EC] bg-white px-5 py-4">
              <p className="text-xs font-medium text-[#667085]">Volumen vendido total</p>
              <p className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-[var(--brand-primary)]">
                {formatCurrency(totalRevenue, currency)}
              </p>
            </div>
            <div className="rounded-xl border border-[#E4E7EC] bg-white px-5 py-4">
              <p className="text-xs font-medium text-[#667085]">Pendiente de corte</p>
              <p className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-[#B45309]">
                {formatCurrency(shiftSummary.totalSales, currency)}
              </p>
              <p className="mt-0.5 text-[11px] text-[#667085]">
                {shiftSummary.salesCount} {shiftSummary.salesCount === 1 ? 'venta' : 'ventas'} desde el último cierre
              </p>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-sm">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#98A2B3]" />
              <label htmlFor="sales-search" className="sr-only">Buscar venta</label>
              <input
                id="sales-search"
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar por folio, cliente o artículo..."
                className="w-full rounded-lg border border-[#D0D5DD] bg-white pl-9 pr-3.5 py-2 text-sm text-[#111827] focus:border-[var(--brand-primary)] focus:outline-none"
              />
            </div>

            {canDeleteSales && onClearSalesHistory && sales.length > 0 && (
              <button
                type="button"
                onClick={() => setConfirmClearAllOpen(true)}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-3.5 py-2 text-xs font-semibold text-[#B91C1C] hover:bg-[#FEE2E2] whitespace-nowrap transition-colors"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Borrar historial
              </button>
            )}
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
                  {filteredSales.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-4 py-10 text-center text-sm text-[#667085]">
                        Aún no hay ventas registradas con este criterio.
                      </td>
                    </tr>
                  ) : (
                    filteredSales.map((s) => (
                      <tr key={s.id} className="hover:bg-[#F9FAFB] transition-colors">
                        <td className="px-4 py-3">
                          <p className="font-mono text-sm font-semibold text-[#111827]">{s.folio}</p>
                          <p className="text-xs text-[#667085] tabular-nums">{formatShortDate(s.createdAt)}</p>
                        </td>
                        <td className="px-4 py-3">
                          <p className="font-medium text-[#111827]">
                            {s.customerName}
                            {s.fulfillmentType === 'pedido' && (() => {
                              const meta = getShippingStatusMeta(s.shippingStatus);
                              return (
                                <span
                                  className={`ml-2 inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-semibold ${meta.toneClass}`}
                                >
                                  <span className={`h-1.5 w-1.5 rounded-full ${meta.dotClass}`} />
                                  {meta.shortLabel}
                                </span>
                              );
                            })()}
                          </p>
                          <p className="text-xs text-[#667085] truncate max-w-[260px]">{s.itemsSummary}</p>
                        </td>
                        <td className="px-4 py-3 text-xs text-[#344054]">
                          {formatSaleMethodLabel(s.paymentMethod)}
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-sm font-semibold tabular-nums text-[#111827]">
                          {formatCurrency(s.total, currency)}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            {onUpdateSaleShipping && (
                              <button
                                type="button"
                                onClick={() => openShippingEditor(s)}
                                title={
                                  s.fulfillmentType === 'pedido'
                                    ? 'Actualizar envío'
                                    : 'Marcar como pedido / envío'
                                }
                                className="inline-flex items-center gap-1 rounded-lg border border-[#D0D5DD] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#5B21B6] hover:bg-[#F5F3FF] whitespace-nowrap"
                              >
                                <Truck className="h-3.5 w-3.5" />
                                {s.fulfillmentType === 'pedido' ? 'Envío' : 'Pedir'}
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => openTicket(s)}
                              className="inline-flex items-center gap-1.5 rounded-lg border border-[#D0D5DD] bg-white px-3 py-1.5 text-xs font-semibold text-[#111827] hover:bg-[#F9FAFB] whitespace-nowrap"
                            >
                              <Receipt className="h-3.5 w-3.5 text-[var(--brand-primary)]" />
                              Ver / WhatsApp
                            </button>
                            {canDeleteSales && onDeleteSale && (
                              <button
                                type="button"
                                aria-label={`Eliminar venta ${s.folio}`}
                                title={`Eliminar venta ${s.folio}`}
                                onClick={() => setConfirmDeleteSale(s)}
                                className="inline-flex items-center justify-center rounded-lg border border-[#FECACA] bg-white p-1.5 text-[#B91C1C] hover:bg-[#FEF2F2] transition-colors"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Tab: Pedidos y envíos */}
      {tab === 'envios' && (
        <div className="space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5 rounded-lg bg-[#ECEFF3] p-1">
              {(
                [
                  { id: 'activos', label: `Activos (${activeShippingCount})` },
                  { id: 'en_transito', label: 'En tránsito' },
                  { id: 'listo', label: 'Listos' },
                  { id: 'entregado', label: 'Entregados' },
                  { id: 'todos', label: `Todos (${shippingSales.length})` },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setShippingFilter(f.id)}
                  className={`rounded-md px-3 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors ${
                    shippingFilter === f.id
                      ? 'bg-white text-[#111827] shadow-sm'
                      : 'text-[#475467] hover:text-[#111827]'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            <div className="relative w-full sm:max-w-xs">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#98A2B3]" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar folio, cliente o guía..."
                className="w-full rounded-lg border border-[#D0D5DD] bg-white pl-9 pr-3 py-2 text-xs text-[#111827] focus:border-[var(--brand-primary)] focus:outline-none"
              />
            </div>
          </div>

          {filteredShippingSales.length === 0 ? (
            <div className="rounded-xl border border-[#E4E7EC] bg-white px-6 py-12 text-center space-y-2">
              <Truck className="mx-auto h-8 w-8 text-[#98A2B3]" />
              <p className="text-sm font-semibold text-[#111827]">
                No hay pedidos en esta categoría
              </p>
              <p className="text-xs text-[#667085] max-w-sm mx-auto">
                Al cobrar un producto marcado como <strong>Por pedido</strong> (o al activar{' '}
                <strong>Por pedido / Envío</strong> en Caja), aparecerá aquí para controlar si está
                en tránsito, listo o entregado.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {filteredShippingSales.map((s) => {
                const meta = getShippingStatusMeta(s.shippingStatus);
                const matchedCustomer = customers.find((c) => c.id === s.customerId);
                const phone = s.customerPhone || matchedCustomer?.phone || '';
                const waUrl = buildWhatsAppUrl(
                  phone,
                  formatShippingUpdateWhatsApp(s, currency, businessName),
                  ticketConfig.whatsappCountryCode
                );
                return (
                  <div
                    key={s.id}
                    className="rounded-xl border border-[#E4E7EC] bg-white p-5 space-y-4"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-sm font-bold text-[#111827]">
                            {s.folio}
                          </span>
                          <span
                            className={`inline-flex items-center gap-1.5 rounded border px-2 py-0.5 text-[11px] font-semibold ${meta.toneClass}`}
                          >
                            <span className={`h-1.5 w-1.5 rounded-full ${meta.dotClass}`} />
                            {meta.label}
                          </span>
                        </div>
                        <p className="mt-1 text-sm font-semibold text-[#111827] truncate">
                          {s.customerName}
                        </p>
                        <p className="text-xs text-[#667085] truncate">{s.itemsSummary}</p>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="font-mono text-sm font-bold tabular-nums text-[#111827]">
                          {formatCurrency(s.total, currency)}
                        </p>
                        <p className="text-[11px] text-[#667085]">{formatShortDate(s.createdAt)}</p>
                      </div>
                    </div>

                    {(s.shippingCarrier || s.trackingNumber || s.estimatedDelivery || s.shippingNotes) && (
                      <div className="rounded-lg border border-[#E4E7EC] bg-[#F9FAFB] px-3.5 py-2.5 text-xs text-[#475467] space-y-1">
                        {s.shippingCarrier && (
                          <p>
                            Paquetería: <strong className="text-[#111827]">{s.shippingCarrier}</strong>
                          </p>
                        )}
                        {s.trackingNumber && (
                          <p>
                            Guía: <strong className="font-mono text-[#111827]">{s.trackingNumber}</strong>
                          </p>
                        )}
                        {s.estimatedDelivery && (
                          <p>
                            Entrega estimada:{' '}
                            <strong className="text-[#111827]">{s.estimatedDelivery}</strong>
                          </p>
                        )}
                        {s.shippingNotes && <p className="italic">“{s.shippingNotes}”</p>}
                      </div>
                    )}

                    {onUpdateSaleShipping && (
                      <div className="space-y-1.5">
                        <p className="text-[11px] font-medium text-[#667085]">
                          Cambiar estado rápido
                        </p>
                        <div className="flex flex-wrap gap-1.5">
                          {SHIPPING_STATUS_OPTIONS.map((opt) => {
                            const active = (s.shippingStatus || 'por_pedir') === opt.id;
                            return (
                              <button
                                key={opt.id}
                                type="button"
                                onClick={() => quickSetShippingStatus(s, opt.id)}
                                className={`rounded-md border px-2 py-1 text-[11px] font-semibold transition-colors ${
                                  active
                                    ? `${opt.toneClass}`
                                    : 'border-[#E4E7EC] bg-white text-[#475467] hover:bg-[#F9FAFB]'
                                }`}
                              >
                                {opt.shortLabel}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    <div className="flex flex-wrap items-center justify-end gap-2 border-t border-[#E4E7EC] pt-3">
                      {onUpdateSaleShipping && (
                        <button
                          type="button"
                          onClick={() => openShippingEditor(s)}
                          className="rounded-lg border border-[#D0D5DD] bg-white px-3 py-1.5 text-xs font-semibold text-[#344054] hover:bg-[#F9FAFB]"
                        >
                          Editar guía / datos
                        </button>
                      )}
                      <a
                        href={waUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#16A34A] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#15803D]"
                      >
                        <MessageCircle className="h-3.5 w-3.5" />
                        Avisar por WhatsApp
                      </a>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Tab 2: Cash Register Close (Corte de caja) */}
      {tab === 'corte' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 space-y-4">
            <div className="rounded-xl border border-[#E4E7EC] bg-white p-6 space-y-5">
              <div>
                <h2 className="text-lg font-bold text-[#111827] font-display">
                  Resumen del turno actual
                </h2>
                <p className="mt-1 text-xs text-[#667085]">
                  {lastClosedAt
                    ? `Ventas registradas después del último corte (${formatShortDate(lastClosedAt)}).`
                    : 'Incluye todas las ventas activas aún sin cerrar.'}
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3 text-sm">
                <div className="rounded-lg border border-[#E4E7EC] bg-[#F9FAFB] p-3.5">
                  <p className="text-xs text-[#667085]">Efectivo</p>
                  <p className="mt-1 font-mono text-lg font-bold tabular-nums text-[#111827]">
                    {formatCurrency(shiftSummary.cashSales, currency)}
                  </p>
                </div>
                <div className="rounded-lg border border-[#E4E7EC] bg-[#F9FAFB] p-3.5">
                  <p className="text-xs text-[#667085]">Tarjeta / Pasarela</p>
                  <p className="mt-1 font-mono text-lg font-bold tabular-nums text-[#111827]">
                    {formatCurrency(shiftSummary.cardSales, currency)}
                  </p>
                </div>
                <div className="rounded-lg border border-[#E4E7EC] bg-[#F9FAFB] p-3.5">
                  <p className="text-xs text-[#667085]">Transferencia</p>
                  <p className="mt-1 font-mono text-lg font-bold tabular-nums text-[#111827]">
                    {formatCurrency(shiftSummary.transferSales, currency)}
                  </p>
                </div>
                <div className="rounded-lg border border-[#E4E7EC] bg-[#F9FAFB] p-3.5">
                  <p className="text-xs text-[#667085]">Crédito</p>
                  <p className="mt-1 font-mono text-lg font-bold tabular-nums text-[#111827]">
                    {formatCurrency(shiftSummary.creditSales, currency)}
                  </p>
                </div>
              </div>

              <div className="flex items-center justify-between border-t border-[#E4E7EC] pt-4 text-sm">
                <span className="text-[#475467]">
                  Total vendido en el turno ({shiftSummary.salesCount}{' '}
                  {shiftSummary.salesCount === 1 ? 'venta' : 'ventas'})
                </span>
                <span className="font-mono text-xl font-bold tabular-nums text-[var(--brand-primary)]">
                  {formatCurrency(shiftSummary.totalSales, currency)}
                </span>
              </div>
            </div>
          </div>

          <form
            onSubmit={handlePerformClose}
            className="lg:col-span-5 rounded-xl border border-[#E4E7EC] bg-white p-6 space-y-4"
          >
            <h2 className="text-lg font-bold text-[#111827] font-display">Cerrar caja</h2>

            <div>
              <label htmlFor="corte-float" className="block text-xs font-medium text-[#344054]">
                Fondo inicial en caja ({currency})
              </label>
              <input
                id="corte-float"
                type="number"
                min={0}
                step="0.01"
                value={openingFloat}
                onChange={(e) => setOpeningFloat(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#D0D5DD] px-3 py-2 font-mono text-sm text-[#111827]"
              />
            </div>

            <div className="flex items-center justify-between rounded-lg bg-[var(--brand-soft)] px-3.5 py-2.5 text-sm">
              <span className="text-[var(--brand-primary)] font-medium">Efectivo esperado en caja</span>
              <span className="font-mono font-bold tabular-nums text-[var(--brand-primary)]">
                {formatCurrency(shiftSummary.expectedCash, currency)}
              </span>
            </div>

            <div>
              <label htmlFor="corte-counted" className="block text-xs font-medium text-[#344054]">
                Efectivo contado físico ({currency})
              </label>
              <input
                id="corte-counted"
                type="number"
                min={0}
                step="0.01"
                required
                value={countedCash}
                onChange={(e) => setCountedCash(e.target.value)}
                placeholder="Ej. 1500.00"
                className="mt-1 w-full rounded-lg border border-[#D0D5DD] px-3 py-2 font-mono text-sm text-[#111827]"
              />
            </div>

            {difference !== null && (
              <div className="flex items-center justify-between rounded-lg border border-[#E4E7EC] px-3.5 py-2 text-xs">
                <span className="text-[#475467]">Diferencia</span>
                <span
                  className={`font-mono font-bold tabular-nums ${
                    difference === 0
                      ? 'text-[#15803D]'
                      : difference > 0
                      ? 'text-[var(--brand-primary)]'
                      : 'text-[#B91C1C]'
                  }`}
                >
                  {difference === 0
                    ? 'Cuadrada exacta ($0.00)'
                    : difference > 0
                    ? `Sobrante +${formatCurrency(difference, currency)}`
                    : `Faltante ${formatCurrency(difference, currency)}`}
                </span>
              </div>
            )}

            <div>
              <label htmlFor="corte-notes" className="block text-xs font-medium text-[#344054]">
                Notas u observaciones (opcional)
              </label>
              <textarea
                id="corte-notes"
                rows={2}
                maxLength={300}
                value={closureNotes}
                onChange={(e) => setClosureNotes(e.target.value)}
                placeholder="Ej. Retiro parcial a bóveda o billetes chicos"
                className="mt-1 w-full rounded-lg border border-[#D0D5DD] px-3 py-2 text-sm text-[#111827]"
              />
            </div>

            {closureError && (
              <p role="alert" className="text-xs font-medium text-[#B91C1C]">
                {closureError}
              </p>
            )}

            <button
              type="submit"
              className="w-full rounded-lg bg-[#0F172A] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#1E293B]"
            >
              Cerrar caja y guardar corte
            </button>
            <p className="text-[11px] text-[#667085] text-center">
              Registrado a nombre de <strong className="text-[#111827]">{authMember.name}</strong> (@{authMember.username})
            </p>
          </form>
        </div>
      )}

      {/* Tab 3: Closures History */}
      {tab === 'historial' && (
        <div className="overflow-hidden rounded-xl border border-[#E4E7EC] bg-white">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E4E7EC] bg-[#F9FAFB] text-xs font-medium text-[#667085]">
                  <th className="px-4 py-3">Folio / Fecha</th>
                  <th className="px-4 py-3">Cerrado por</th>
                  <th className="px-4 py-3 text-right">Ventas</th>
                  <th className="px-4 py-3 text-right">Esperado / Contado</th>
                  <th className="px-4 py-3 text-right">Diferencia</th>
                  <th className="px-4 py-3 text-right">Resumen</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E4E7EC] text-sm">
                {sortedClosures.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-10 text-center text-sm text-[#667085]">
                      Aún no se han realizado cortes de caja en esta sucursal.
                    </td>
                  </tr>
                ) : (
                  sortedClosures.map((c) => (
                    <tr key={c.id} className="hover:bg-[#F9FAFB]">
                      <td className="px-4 py-3">
                        <p className="font-mono text-sm font-semibold text-[#111827]">{c.folio}</p>
                        <p className="text-xs text-[#667085] tabular-nums">{formatShortDate(c.closedAt)}</p>
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-medium text-[#111827]">{c.closedByName}</p>
                        <p className="font-mono text-xs text-[#667085]">@{c.closedByUsername}</p>
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-xs tabular-nums text-[#111827]">
                        {formatCurrency(c.totalSales, currency)}
                        <span className="block text-[11px] text-[#667085]">{c.salesCount} art./vta</span>
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-xs tabular-nums text-[#475467]">
                        {formatCurrency(c.expectedCash, currency)} / {formatCurrency(c.countedCash, currency)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-xs font-semibold tabular-nums">
                        <span
                          className={
                            c.difference === 0
                              ? 'text-[#15803D]'
                              : c.difference > 0
                              ? 'text-[var(--brand-primary)]'
                              : 'text-[#B91C1C]'
                          }
                        >
                          {c.difference > 0 ? '+' : ''}
                          {formatCurrency(c.difference, currency)}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => {
                            setClosureWaPhone(settings.ticket?.contactPhone || '');
                            setClosureCopied(false);
                            setViewingClosure(c);
                          }}
                          className="rounded-lg border border-[#D0D5DD] bg-white px-3 py-1.5 text-xs font-semibold text-[#111827] hover:bg-[#F9FAFB]"
                        >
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
      )}

      {/* Sale Ticket Modal */}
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
                  branding={settings.branding}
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

      {/* Cash Closure Summary Modal */}
      {viewingClosure && (() => {
        const waText = formatCashClosureWhatsApp(viewingClosure, currency, businessName);
        const waUrl = buildWhatsAppUrl(closureWaPhone, waText, ticketConfig.whatsappCountryCode);
        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 overflow-y-auto">
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="closure-modal-title"
              className="my-auto w-full max-w-md rounded-xl border border-[#E4E7EC] bg-white p-5 space-y-4"
            >
              <div className="flex items-center justify-between gap-2">
                <h2 id="closure-modal-title" className="text-lg font-bold text-[#111827] font-display">
                  Comprobante de corte {viewingClosure.folio}
                </h2>
                <button
                  type="button"
                  onClick={() => setViewingClosure(null)}
                  aria-label="Cerrar resumen de corte"
                  className="rounded-lg p-1.5 text-[#667085] hover:bg-[#F2F4F7]"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <pre className="whitespace-pre-wrap rounded-lg border border-[#E4E7EC] bg-[#F9FAFB] p-4 font-mono text-xs text-[#111827] leading-relaxed">
                {waText}
              </pre>

              <div>
                <label htmlFor="closure-wa-phone" className="block text-xs font-medium text-[#344054]">
                  Enviar por WhatsApp al teléfono
                </label>
                <input
                  id="closure-wa-phone"
                  type="tel"
                  value={closureWaPhone}
                  onChange={(e) => setClosureWaPhone(e.target.value)}
                  placeholder="Ej. 55 4120 8891"
                  className="mt-1 w-full rounded-lg border border-[#D0D5DD] px-3 py-2 font-mono text-sm"
                />
              </div>

              <div className="flex items-center gap-2.5">
                <a
                  href={waUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex-1 inline-flex items-center justify-center gap-2 rounded-lg bg-[#16A34A] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#15803D]"
                >
                  <MessageCircle className="h-4 w-4" />
                  Enviar WhatsApp
                </a>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(waText).then(() => {
                      setClosureCopied(true);
                      setTimeout(() => setClosureCopied(false), 2000);
                    });
                  }}
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#D0D5DD] px-3.5 py-2.5 text-xs font-semibold text-[#111827] hover:bg-[#F9FAFB]"
                >
                  {closureCopied ? <Check className="h-4 w-4 text-[#15803D]" /> : <Share2 className="h-4 w-4" />}
                  {closureCopied ? 'Copiado' : 'Copiar'}
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Edit Shipping Status Modal */}
      {editingShippingSale && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 overflow-y-auto">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="shipping-edit-title"
            className="my-auto w-full max-w-md rounded-xl border border-[#E4E7EC] bg-white overflow-hidden"
          >
            <div className="flex items-center justify-between border-b border-[#E4E7EC] px-5 py-4">
              <div>
                <h2 id="shipping-edit-title" className="text-lg font-bold text-[#111827] font-display">
                  Estado de envío · {editingShippingSale.folio}
                </h2>
                <p className="text-xs text-[#667085]">{editingShippingSale.customerName}</p>
              </div>
              <button
                type="button"
                onClick={() => setEditingShippingSale(null)}
                aria-label="Cerrar seguimiento"
                className="rounded-lg p-1.5 text-[#667085] hover:bg-[#F2F4F7]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={saveShippingDraft} className="p-5 space-y-4">
              <div>
                <label htmlFor="edit-ship-status" className="block text-xs font-medium text-[#344054]">
                  Estado actual
                </label>
                <select
                  id="edit-ship-status"
                  value={shipStatusDraft}
                  onChange={(e) => setShipStatusDraft(e.target.value as ShippingStatus)}
                  className="mt-1 w-full rounded-lg border border-[#D0D5DD] bg-white px-3 py-2 text-sm text-[#111827]"
                >
                  {SHIPPING_STATUS_OPTIONS.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.label} — {opt.description}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="edit-ship-carrier" className="block text-xs font-medium text-[#344054]">
                    Paquetería / envío
                  </label>
                  <input
                    id="edit-ship-carrier"
                    type="text"
                    maxLength={60}
                    value={shipCarrierDraft}
                    onChange={(e) => setShipCarrierDraft(e.target.value)}
                    placeholder="Ej. DHL, Estafeta..."
                    className="mt-1 w-full rounded-lg border border-[#D0D5DD] px-3 py-2 text-sm text-[#111827]"
                  />
                </div>
                <div>
                  <label htmlFor="edit-ship-tracking" className="block text-xs font-medium text-[#344054]">
                    Número de guía
                  </label>
                  <input
                    id="edit-ship-tracking"
                    type="text"
                    maxLength={80}
                    value={shipTrackingDraft}
                    onChange={(e) => setShipTrackingDraft(e.target.value)}
                    placeholder="Ej. EST-778899"
                    className="mt-1 w-full rounded-lg border border-[#D0D5DD] px-3 py-2 font-mono text-sm text-[#111827]"
                  />
                </div>
              </div>
              <div>
                <label htmlFor="edit-ship-eta" className="block text-xs font-medium text-[#344054]">
                  Fecha estimada de entrega
                </label>
                <input
                  id="edit-ship-eta"
                  type="date"
                  value={shipEtaDraft}
                  onChange={(e) => setShipEtaDraft(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#D0D5DD] px-3 py-2 text-sm text-[#111827]"
                />
              </div>
              <div>
                <label htmlFor="edit-ship-notes" className="block text-xs font-medium text-[#344054]">
                  Notas de seguimiento
                </label>
                <textarea
                  id="edit-ship-notes"
                  rows={2}
                  maxLength={240}
                  value={shipNotesDraft}
                  onChange={(e) => setShipNotesDraft(e.target.value)}
                  placeholder="Ej. Salió de bodega, en camino a sucursal..."
                  className="mt-1 w-full rounded-lg border border-[#D0D5DD] px-3 py-2 text-sm text-[#111827]"
                />
              </div>
              <div className="flex justify-end gap-2.5 border-t border-[#E4E7EC] pt-4">
                <button
                  type="button"
                  onClick={() => setEditingShippingSale(null)}
                  className="rounded-lg border border-[#D0D5DD] px-4 py-2 text-sm font-semibold text-[#344054]"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-[var(--brand-primary)] px-5 py-2 text-sm font-semibold text-white hover:bg-[var(--brand-primary-hover)]"
                >
                  Guardar estado
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Confirm Delete Single Sale Modal */}
      {confirmDeleteSale && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="del-sale-title"
            className="w-full max-w-sm rounded-xl border border-[#E4E7EC] bg-white p-5 space-y-4 shadow-xl"
          >
            <div>
              <h2 id="del-sale-title" className="text-base font-bold text-[#111827] font-display">
                ¿Eliminar venta {confirmDeleteSale.folio}?
              </h2>
              <p className="mt-1.5 text-xs text-[#475467] leading-relaxed">
                Se borrará del historial la venta de <strong>{confirmDeleteSale.customerName}</strong> por{' '}
                <strong className="font-mono">{formatCurrency(confirmDeleteSale.total, currency)}</strong>.
                Esta acción no se puede deshacer y no altera los saldos de créditos existentes.
              </p>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteSale(null)}
                className="rounded-lg border border-[#D0D5DD] bg-white px-3.5 py-2 text-xs font-semibold text-[#344054] hover:bg-[#F9FAFB]"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  onDeleteSale?.(confirmDeleteSale.id);
                  setConfirmDeleteSale(null);
                }}
                className="rounded-lg bg-[#DC2626] px-4 py-2 text-xs font-semibold text-white hover:bg-[#B91C1C]"
              >
                Sí, eliminar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirm Clear All Sales History Modal */}
      {confirmClearAllOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="clear-sales-title"
            className="w-full max-w-sm rounded-xl border border-[#E4E7EC] bg-white p-5 space-y-4 shadow-xl"
          >
            <div>
              <h2 id="clear-sales-title" className="text-base font-bold text-[#111827] font-display">
                ¿Borrar todo el historial de ventas?
              </h2>
              <p className="mt-1.5 text-xs text-[#475467] leading-relaxed">
                Se eliminarán permanentemente <strong>{sales.length}</strong>{' '}
                {sales.length === 1 ? 'venta registrada' : 'ventas registradas'} del historial (incluidos
                sus registros de envío en esta lista). Tus productos, clientes, cortes de caja y cuentas de crédito se conservarán intactos.
              </p>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmClearAllOpen(false)}
                className="rounded-lg border border-[#D0D5DD] bg-white px-3.5 py-2 text-xs font-semibold text-[#344054] hover:bg-[#F9FAFB]"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  onClearSalesHistory?.();
                  setConfirmClearAllOpen(false);
                }}
                className="rounded-lg bg-[#DC2626] px-4 py-2 text-xs font-semibold text-white hover:bg-[#B91C1C]"
              >
                Borrar historial
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
