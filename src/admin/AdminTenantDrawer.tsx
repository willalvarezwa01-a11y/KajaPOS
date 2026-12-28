import React, { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  Database,
  Dices,
  Lock,
  MessageCircle,
  RefreshCw,
  Save,
  Trash2,
  Unlock,
  X,
} from 'lucide-react';
import type { CurrencyCode, LicensePlan, Tenant, TenantDatabase } from '../types/pos';
import {
  buildWhatsAppUrl,
  evaluateLicenseStatus,
  formatCurrency,
  formatLicenseDeliveryWhatsApp,
  formatLicenseExpiryReminderWhatsApp,
  formatShortDate,
  generateLicenseKey,
  getTenantClientUsername,
  normalizeUsername,
} from '../utils/posMath';

export interface TenantDbMetrics {
  products: number;
  customers: number;
  sales: number;
  salesTotal: number;
  activeCredits: number;
  creditsBalance: number;
  payments: number;
  members: number;
}

interface AdminTenantDrawerProps {
  tenant: Tenant;
  posUrl: string;
  mode: 'demo' | 'cloud';
  localDb?: TenantDatabase;
  loadCloudDb: (tenantId: string) => Promise<TenantDatabase | null>;
  canDelete: boolean;
  onClose: () => void;
  onSavePatch: (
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
  ) => void;
  onToggleLicense: (tenantId: string) => void;
  onRenewLicense: (tenantId: string, daysToAdd: number) => void;
  onDeleteTenant: (tenantId: string) => void;
}

function computeMetrics(db: TenantDatabase | undefined | null): TenantDbMetrics {
  if (!db) {
    return {
      products: 0,
      customers: 0,
      sales: 0,
      salesTotal: 0,
      activeCredits: 0,
      creditsBalance: 0,
      payments: 0,
      members: 0,
    };
  }
  return {
    products: db.products.length,
    customers: db.customers.length,
    sales: db.sales.length,
    salesTotal: db.sales.reduce((sum, s) => sum + (Number(s.total) || 0), 0),
    activeCredits: db.credits.filter((c) => c.status !== 'liquidado').length,
    creditsBalance: db.credits.reduce((sum, c) => sum + (Number(c.balance) || 0), 0),
    payments: db.payments.length,
    members: db.members.length,
  };
}

export const AdminTenantDrawer: React.FC<AdminTenantDrawerProps> = ({
  tenant,
  posUrl,
  mode,
  localDb,
  loadCloudDb,
  canDelete,
  onClose,
  onSavePatch,
  onToggleLicense,
  onRenewLicense,
  onDeleteTenant,
}) => {
  const ev = evaluateLicenseStatus(tenant);
  const [metrics, setMetrics] = useState<TenantDbMetrics>(() => computeMetrics(localDb));
  const [loadingMetrics, setLoadingMetrics] = useState(mode === 'cloud');
  const [copiedKey, setCopiedKey] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const [form, setForm] = useState({
    businessName: tenant.businessName,
    clientUsername: getTenantClientUsername(tenant),
    ownerEmail: tenant.ownerEmail,
    plan: tenant.plan as LicensePlan,
    currency: tenant.currency as CurrencyCode,
    monthlyFee: String(tenant.monthlyFee ?? 0),
    maxUsers: String(tenant.maxUsers),
    expiresAt: tenant.expiresAt ? tenant.expiresAt.slice(0, 10) : '',
    notes: tenant.notes || '',
    licenseKey: tenant.licenseKey,
  });

  useEffect(() => {
    setForm({
      businessName: tenant.businessName,
      clientUsername: getTenantClientUsername(tenant),
      ownerEmail: tenant.ownerEmail,
      plan: tenant.plan,
      currency: tenant.currency,
      monthlyFee: String(tenant.monthlyFee ?? 0),
      maxUsers: String(tenant.maxUsers),
      expiresAt: tenant.expiresAt ? tenant.expiresAt.slice(0, 10) : '',
      notes: tenant.notes || '',
      licenseKey: tenant.licenseKey,
    });
  }, [tenant]);

  useEffect(() => {
    if (mode !== 'cloud') {
      setMetrics(computeMetrics(localDb));
      setLoadingMetrics(false);
      return;
    }
    let active = true;
    setLoadingMetrics(true);
    loadCloudDb(tenant.id)
      .then((dbData) => {
        if (!active) return;
        setMetrics(computeMetrics(dbData));
      })
      .catch(() => {
        if (active) setMetrics(computeMetrics(null));
      })
      .finally(() => {
        if (active) setLoadingMetrics(false);
      });
    return () => {
      active = false;
    };
  }, [mode, tenant.id, localDb, loadCloudDb]);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const expiryIso =
      form.plan === 'vitalicio'
        ? tenant.expiresAt
        : form.expiresAt
        ? new Date(`${form.expiresAt}T23:59:59.000Z`).toISOString()
        : tenant.expiresAt;

    onSavePatch(tenant.id, {
      businessName: form.businessName.trim() || tenant.businessName,
      clientUsername: normalizeUsername(form.clientUsername) || getTenantClientUsername(tenant),
      ownerEmail: form.ownerEmail.trim().toLowerCase() || tenant.ownerEmail,
      plan: form.plan,
      currency: form.currency,
      monthlyFee: Math.max(0, Number(form.monthlyFee) || 0),
      maxUsers: Math.max(1, Math.min(200, Math.floor(Number(form.maxUsers) || 1))),
      expiresAt: expiryIso,
      notes: form.notes.trim(),
      licenseKey: form.licenseKey,
    });
  };

  const copyKey = () => {
    navigator.clipboard?.writeText(tenant.licenseKey).then(() => {
      setCopiedKey(true);
      setTimeout(() => setCopiedKey(false), 1800);
    });
  };

  const deliveryHref = buildWhatsAppUrl('', formatLicenseDeliveryWhatsApp(tenant, posUrl), '52');
  const reminderHref = buildWhatsAppUrl('', formatLicenseExpiryReminderWhatsApp(tenant), '52');

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/45">
      <button
        type="button"
        aria-label="Cerrar panel de monitoreo"
        onClick={onClose}
        className="flex-1"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="drawer-title"
        className="flex h-full w-full max-w-lg flex-col bg-white border-l border-[#E4E7EC] overflow-hidden"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-[#E4E7EC] bg-[#0F172A] px-6 py-5 text-white">
          <div className="min-w-0">
            <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
              Monitor de licencia y base aislada
            </p>
            <h2 id="drawer-title" className="mt-0.5 text-lg font-bold font-display truncate">
              {tenant.businessName}
            </h2>
            <p className="mt-1 flex items-center gap-2 text-xs">
              <span
                className={`inline-block h-2 w-2 rounded-full ${
                  ev.usable ? 'bg-emerald-400' : 'bg-red-400'
                }`}
              />
              <span className={ev.usable ? 'text-emerald-300 font-medium' : 'text-red-300 font-medium'}>
                {ev.label}
              </span>
              <span className="text-slate-400">·</span>
              <span className="font-mono text-teal-300">@{getTenantClientUsername(tenant)}</span>
              <span className="text-slate-400">·</span>
              <span className="font-mono text-slate-300">{tenant.licenseKey}</span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar detalle"
            className="rounded-lg p-1.5 text-slate-300 hover:bg-white/10 hover:text-white shrink-0"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {/* Quick kill-switch & renewal */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => onToggleLicense(tenant.id)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold ${
                  tenant.status === 'suspended'
                    ? 'bg-[#0F766E] text-white hover:bg-[#0D645E]'
                    : 'border border-[#FCA5A5] bg-[#FEF2F2] text-[#B91C1C] hover:bg-[#FEE2E2]'
                }`}
              >
                {tenant.status === 'suspended' ? (
                  <>
                    <Unlock className="h-3.5 w-3.5" />
                    Reactivar licencia
                  </>
                ) : (
                  <>
                    <Lock className="h-3.5 w-3.5" />
                    Cerrar acceso ahora
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => onRenewLicense(tenant.id, 30)}
                className="inline-flex items-center gap-1 rounded-lg border border-[#D0D5DD] px-3 py-2 text-xs font-semibold text-[#344054] hover:bg-[#F9FAFB]"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                +30 d
              </button>
              <button
                type="button"
                onClick={() => onRenewLicense(tenant.id, 90)}
                className="rounded-lg border border-[#D0D5DD] px-3 py-2 text-xs font-semibold text-[#344054] hover:bg-[#F9FAFB]"
              >
                +90 d
              </button>
              <button
                type="button"
                onClick={() => onRenewLicense(tenant.id, 365)}
                className="rounded-lg border border-[#D0D5DD] px-3 py-2 text-xs font-semibold text-[#344054] hover:bg-[#F9FAFB]"
              >
                +1 año
              </button>
            </div>

            <div className="flex flex-wrap gap-2">
              <a
                href={deliveryHref}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#15803D] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#166534]"
              >
                <MessageCircle className="h-3.5 w-3.5" />
                Enviar acceso por WhatsApp
              </a>
              <a
                href={reminderHref}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#D0D5DD] px-3 py-1.5 text-xs font-semibold text-[#344054] hover:bg-[#F9FAFB]"
              >
                <MessageCircle className="h-3.5 w-3.5 text-[#15803D]" />
                Recordatorio de pago
              </a>
              <button
                type="button"
                onClick={copyKey}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#D0D5DD] px-3 py-1.5 text-xs font-semibold text-[#344054] hover:bg-[#F9FAFB]"
              >
                {copiedKey ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-[#15803D]" />
                    Copiada
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    Copiar clave
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Live database metrics */}
          <div className="rounded-xl border border-[#E4E7EC] bg-[#F8FAFC] p-4">
            <div className="flex items-center justify-between mb-3">
              <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#475467]">
                <Database className="h-3.5 w-3.5 text-[#0F766E]" />
                Uso de base de datos aislada
              </h3>
              <span className="text-[11px] font-mono text-[#64748B] truncate max-w-[170px]">
                /{tenant.id}
              </span>
            </div>

            {loadingMetrics ? (
              <p className="text-xs text-[#64748B] py-3">Consultando colecciones del negocio...</p>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                <div className="rounded-lg border border-[#E4E7EC] bg-white px-3 py-2.5">
                  <p className="text-[11px] text-[#667085]">Productos</p>
                  <p className="text-lg font-bold font-mono tabular-nums text-[#111827]">
                    {metrics.products}
                  </p>
                </div>
                <div className="rounded-lg border border-[#E4E7EC] bg-white px-3 py-2.5">
                  <p className="text-[11px] text-[#667085]">Clientes</p>
                  <p className="text-lg font-bold font-mono tabular-nums text-[#111827]">
                    {metrics.customers}
                  </p>
                </div>
                <div className="rounded-lg border border-[#E4E7EC] bg-white px-3 py-2.5">
                  <p className="text-[11px] text-[#667085]">Usuarios</p>
                  <p className="text-lg font-bold font-mono tabular-nums text-[#111827]">
                    {metrics.members}/{tenant.maxUsers}
                  </p>
                </div>
                <div className="rounded-lg border border-[#E4E7EC] bg-white px-3 py-2.5">
                  <p className="text-[11px] text-[#667085]">Ventas ({metrics.sales})</p>
                  <p className="text-sm font-bold font-mono tabular-nums text-[#111827]">
                    {formatCurrency(metrics.salesTotal, tenant.currency)}
                  </p>
                </div>
                <div className="rounded-lg border border-[#E4E7EC] bg-white px-3 py-2.5">
                  <p className="text-[11px] text-[#667085]">Créditos ({metrics.activeCredits})</p>
                  <p className="text-sm font-bold font-mono tabular-nums text-[#B45309]">
                    {formatCurrency(metrics.creditsBalance, tenant.currency)}
                  </p>
                </div>
                <div className="rounded-lg border border-[#E4E7EC] bg-white px-3 py-2.5">
                  <p className="text-[11px] text-[#667085]">Abonos</p>
                  <p className="text-lg font-bold font-mono tabular-nums text-[#15803D]">
                    {metrics.payments}
                  </p>
                </div>
              </div>
            )}
            <p className="mt-2.5 text-[11px] text-[#64748B]">
              Creada: {formatShortDate(tenant.createdAt)} · Último cambio:{' '}
              {formatShortDate(tenant.updatedAt)}
            </p>
          </div>

          {/* Edit license parameters */}
          <form onSubmit={handleSave} className="space-y-3.5 border-t border-[#E4E7EC] pt-5">
            <h3 className="text-sm font-semibold text-[#111827]">Editar licencia</h3>

            <div>
              <label htmlFor="ed-name" className="block text-xs font-medium text-[#344054]">
                Nombre del negocio
              </label>
              <input
                id="ed-name"
                type="text"
                value={form.businessName}
                onChange={(e) => setForm({ ...form, businessName: e.target.value })}
                className="mt-1 w-full rounded-lg border border-[#D0D5DD] px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label htmlFor="ed-username" className="block text-xs font-medium text-[#344054]">
                Usuario de acceso del cliente
              </label>
              <div className="relative mt-1">
                <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs font-mono text-[#667085]">
                  @
                </span>
                <input
                  id="ed-username"
                  type="text"
                  maxLength={32}
                  value={form.clientUsername}
                  onChange={(e) => setForm({ ...form, clientUsername: normalizeUsername(e.target.value) })}
                  className="w-full rounded-lg border border-[#D0D5DD] pl-7 pr-3 py-2 font-mono text-sm"
                />
              </div>
            </div>

            <div>
              <label htmlFor="ed-email" className="block text-xs font-medium text-[#344054]">
                Correo del titular
              </label>
              <input
                id="ed-email"
                type="email"
                value={form.ownerEmail}
                onChange={(e) => setForm({ ...form, ownerEmail: e.target.value })}
                className="mt-1 w-full rounded-lg border border-[#D0D5DD] px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label htmlFor="ed-key" className="block text-xs font-medium text-[#344054]">
                Clave de licencia (rotar si se filtró)
              </label>
              <div className="mt-1 flex gap-2">
                <input
                  id="ed-key"
                  type="text"
                  readOnly
                  value={form.licenseKey}
                  className="flex-1 rounded-lg border border-[#D0D5DD] bg-[#F9FAFB] px-3 py-2 font-mono text-xs text-[#111827]"
                />
                <button
                  type="button"
                  onClick={() => setForm({ ...form, licenseKey: generateLicenseKey() })}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#D0D5DD] px-3 py-2 text-xs font-semibold text-[#344054] hover:bg-[#F9FAFB]"
                >
                  <Dices className="h-3.5 w-3.5" />
                  Rotar
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="ed-plan" className="block text-xs font-medium text-[#344054]">
                  Plan
                </label>
                <select
                  id="ed-plan"
                  value={form.plan}
                  onChange={(e) => setForm({ ...form, plan: e.target.value as LicensePlan })}
                  className="mt-1 w-full rounded-lg border border-[#D0D5DD] bg-white px-3 py-2 text-sm"
                >
                  <option value="mensual">Mensual</option>
                  <option value="anual">Anual</option>
                  <option value="vitalicio">Vitalicio</option>
                </select>
              </div>
              <div>
                <label htmlFor="ed-exp" className="block text-xs font-medium text-[#344054]">
                  Vencimiento
                </label>
                <input
                  id="ed-exp"
                  type="date"
                  disabled={form.plan === 'vitalicio'}
                  value={form.expiresAt}
                  onChange={(e) => setForm({ ...form, expiresAt: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-[#D0D5DD] px-3 py-2 text-sm disabled:bg-[#F2F4F7]"
                />
              </div>
              <div>
                <label htmlFor="ed-fee" className="block text-xs font-medium text-[#344054]">
                  Cuota
                </label>
                <input
                  id="ed-fee"
                  type="number"
                  min={0}
                  step="0.01"
                  value={form.monthlyFee}
                  onChange={(e) => setForm({ ...form, monthlyFee: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-[#D0D5DD] px-3 py-2 font-mono text-sm"
                />
              </div>
              <div>
                <label htmlFor="ed-users" className="block text-xs font-medium text-[#344054]">
                  Máx. usuarios
                </label>
                <input
                  id="ed-users"
                  type="number"
                  min={1}
                  max={200}
                  value={form.maxUsers}
                  onChange={(e) => setForm({ ...form, maxUsers: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-[#D0D5DD] px-3 py-2 font-mono text-sm"
                />
              </div>
            </div>

            <div>
              <label htmlFor="ed-notes" className="block text-xs font-medium text-[#344054]">
                Notas internas
              </label>
              <textarea
                id="ed-notes"
                rows={2}
                maxLength={350}
                value={form.notes}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
                className="mt-1 w-full rounded-lg border border-[#D0D5DD] px-3 py-2 text-sm"
              />
            </div>

            <button
              type="submit"
              className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#0F766E] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#0D645E]"
            >
              <Save className="h-4 w-4" />
              Guardar cambios
            </button>
          </form>

          {/* Delete tenant zone */}
          {canDelete && (
            <div className="border-t border-[#E4E7EC] pt-4">
              {!confirmDelete ? (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#B91C1C] hover:underline"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Eliminar licencia y negocio
                </button>
              ) : (
                <div className="rounded-lg border border-[#FCA5A5] bg-[#FEF2F2] p-3 flex items-center justify-between gap-3">
                  <p className="text-xs font-medium text-[#991B1B]">
                    ¿Seguro que deseas eliminar <strong>{tenant.businessName}</strong>?
                  </p>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(false)}
                      className="rounded-lg border border-[#D0D5DD] bg-white px-2.5 py-1 text-xs font-semibold text-[#344054]"
                    >
                      No
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onDeleteTenant(tenant.id);
                        onClose();
                      }}
                      className="rounded-lg bg-[#B91C1C] px-2.5 py-1 text-xs font-semibold text-white hover:bg-[#991B1B]"
                    >
                      Sí, eliminar
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
