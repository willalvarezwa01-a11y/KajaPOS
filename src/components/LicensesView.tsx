import React, { useState } from 'react';
import {
  ArrowUpRight,
  Check,
  Copy,
  KeyRound,
  Lock,
  Plus,
  RefreshCw,
  Trash2,
  Unlock,
  X,
} from 'lucide-react';
import type { CurrencyCode, LicensePlan, Tenant } from '../types/pos';
import { evaluateLicenseStatus, formatCurrency, formatShortDate } from '../utils/posMath';

interface LicensesViewProps {
  tenants: Tenant[];
  activeTenantId: string;
  onSelectTenant: (tenantId: string) => void;
  onCreateTenant: (payload: {
    businessName: string;
    ownerEmail: string;
    plan: LicensePlan;
    currency: CurrencyCode;
    maxUsers: number;
    monthlyFee: number;
    daysValid: number;
    notes?: string;
  }) => void;
  onToggleLicense: (tenantId: string) => void;
  onRenewLicense: (tenantId: string, daysToAdd: number) => void;
  onDeleteTenant: (tenantId: string) => void;
}

export const LicensesView: React.FC<LicensesViewProps> = ({
  tenants,
  activeTenantId,
  onSelectTenant,
  onCreateTenant,
  onToggleLicense,
  onRenewLicense,
  onDeleteTenant,
}) => {
  const [modalOpen, setModalOpen] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [form, setForm] = useState({
    businessName: '',
    ownerEmail: '',
    plan: 'mensual' as LicensePlan,
    currency: 'MXN' as CurrencyCode,
    maxUsers: '5',
    monthlyFee: '399',
    daysValid: '30',
    notes: '',
  });
  const [error, setError] = useState<string | null>(null);

  const activeLicenses = tenants.filter((t) => evaluateLicenseStatus(t).usable).length;
  const blockedLicenses = tenants.length - activeLicenses;

  const copyKey = (tenant: Tenant) => {
    navigator.clipboard?.writeText(tenant.licenseKey).then(() => {
      setCopiedId(tenant.id);
      setTimeout(() => setCopiedId(null), 1800);
    });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (form.businessName.trim().length < 2) {
      setError('Ingresa el nombre del negocio.');
      return;
    }
    if (!form.ownerEmail.includes('@')) {
      setError('Ingresa el correo del titular de la licencia.');
      return;
    }
    onCreateTenant({
      businessName: form.businessName.trim(),
      ownerEmail: form.ownerEmail.trim().toLowerCase(),
      plan: form.plan,
      currency: form.currency,
      maxUsers: Math.max(1, Number(form.maxUsers) || 5),
      monthlyFee: Math.max(0, Number(form.monthlyFee) || 0),
      daysValid: form.plan === 'anual' ? 365 : Math.max(1, Number(form.daysValid) || 30),
      notes: form.notes.trim() || undefined,
    });
    setForm({
      businessName: '',
      ownerEmail: '',
      plan: 'mensual',
      currency: 'MXN',
      maxUsers: '5',
      monthlyFee: '399',
      daysValid: '30',
      notes: '',
    });
    setModalOpen(false);
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-xl border border-[#E4E7EC] bg-white px-5 py-4">
          <p className="text-xs font-medium text-[#667085]">Empresas / bases de datos</p>
          <p className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-[#111827]">
            {tenants.length}
          </p>
        </div>
        <div className="rounded-xl border border-[#E4E7EC] bg-white px-5 py-4">
          <p className="text-xs font-medium text-[#667085]">Licencias activas</p>
          <p className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-[#15803D]">
            {activeLicenses}
          </p>
        </div>
        <div className="rounded-xl border border-[#E4E7EC] bg-white px-5 py-4">
          <p className="text-xs font-medium text-[#667085]">Cerradas o vencidas</p>
          <p className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-[#B91C1C]">
            {blockedLicenses}
          </p>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-[#111827] font-display">
            Control remoto de licencias web
          </h2>
          <p className="text-xs text-[#667085]">
            Cierra o reactiva el acceso de cualquier sucursal en un clic. Cada licencia aísla sus datos.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <a
            href="/admin.html"
            className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#D0D5DD] bg-white px-3.5 py-2 text-sm font-semibold text-[#344054] hover:bg-[#F9FAFB] whitespace-nowrap shrink-0"
          >
            Consola admin externa
            <ArrowUpRight className="h-4 w-4" />
          </a>
          <button
            type="button"
            onClick={() => {
              setError(null);
              setModalOpen(true);
            }}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#0F766E] px-4 py-2 text-sm font-semibold text-white hover:bg-[#0D645E] whitespace-nowrap shrink-0"
          >
            <Plus className="h-4 w-4" />
            Nueva licencia / negocio
          </button>
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-[#E4E7EC] bg-white">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#E4E7EC] bg-[#F9FAFB] text-xs font-medium text-[#667085]">
                <th className="px-4 py-3">Negocio / Titular</th>
                <th className="px-4 py-3">Clave de licencia</th>
                <th className="px-4 py-3">Estado</th>
                <th className="px-4 py-3">Vigencia</th>
                <th className="px-4 py-3 text-right">Cuota</th>
                <th className="px-4 py-3 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E4E7EC] text-sm">
              {tenants.map((t) => {
                const ev = evaluateLicenseStatus(t);
                const isSelected = t.id === activeTenantId;
                return (
                  <tr key={t.id} className={isSelected ? 'bg-[#F0FDFA]/50' : 'hover:bg-[#F9FAFB]'}>
                    <td className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() => onSelectTenant(t.id)}
                        className="text-left group"
                      >
                        <p className="font-semibold text-[#111827] group-hover:text-[#0F766E]">
                          {t.businessName} {isSelected ? '· Actual' : ''}
                        </p>
                        <p className="text-xs text-[#667085]">{t.ownerEmail}</p>
                      </button>
                    </td>
                    <td className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() => copyKey(t)}
                        className="inline-flex items-center gap-1.5 font-mono text-xs text-[#344054] hover:text-[#0F766E]"
                        title="Copiar clave de licencia"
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
                    <td className="px-4 py-3">
                      <span
                        className={`text-xs font-semibold ${
                          ev.usable ? 'text-[#15803D]' : 'text-[#B91C1C]'
                        }`}
                      >
                        {ev.label}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-xs text-[#475467] tabular-nums">
                      {t.plan === 'vitalicio' ? 'Sin vencimiento' : formatShortDate(t.expiresAt)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-xs tabular-nums text-[#111827]">
                      {formatCurrency(t.monthlyFee, t.currency)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onRenewLicense(t.id, 30)}
                          title="Renovar +30 días"
                          aria-label={`Renovar 30 días ${t.businessName}`}
                          className="rounded-lg border border-[#D0D5DD] p-1.5 text-[#344054] hover:bg-[#F9FAFB]"
                        >
                          <RefreshCw className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onToggleLicense(t.id)}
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
                        {tenants.length > 1 && (
                          <button
                            type="button"
                            onClick={() => onDeleteTenant(t.id)}
                            aria-label={`Eliminar ${t.businessName}`}
                            className="rounded-lg p-1.5 text-[#98A2B3] hover:bg-[#FEF2F2] hover:text-[#B91C1C]"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 overflow-y-auto">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="lic-modal-title"
            className="my-auto w-full max-w-md rounded-xl border border-[#E4E7EC] bg-white"
          >
            <div className="flex items-center justify-between border-b border-[#E4E7EC] px-6 py-4">
              <h2 id="lic-modal-title" className="text-lg font-bold text-[#111827] font-display">
                Crear negocio y licencia
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Cerrar formulario de licencia"
                className="rounded-lg p-1.5 text-[#667085] hover:bg-[#F2F4F7]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleSubmit} className="p-6 space-y-4">
              <div>
                <label htmlFor="lic-name" className="block text-xs font-medium text-[#344054]">
                  Nombre del negocio
                </label>
                <input
                  id="lic-name"
                  type="text"
                  required
                  value={form.businessName}
                  onChange={(e) => setForm({ ...form, businessName: e.target.value })}
                  placeholder="Ej. Ferretería El Sol"
                  className="mt-1 w-full rounded-lg border border-[#D0D5DD] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label htmlFor="lic-email" className="block text-xs font-medium text-[#344054]">
                  Correo del titular
                </label>
                <input
                  id="lic-email"
                  type="email"
                  required
                  value={form.ownerEmail}
                  onChange={(e) => setForm({ ...form, ownerEmail: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-[#D0D5DD] px-3 py-2 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="lic-plan" className="block text-xs font-medium text-[#344054]">Plan</label>
                  <select
                    id="lic-plan"
                    value={form.plan}
                    onChange={(e) => setForm({ ...form, plan: e.target.value as LicensePlan })}
                    className="mt-1 w-full rounded-lg border border-[#D0D5DD] bg-white px-3 py-2 text-sm"
                  >
                    <option value="mensual">Mensual (30 d)</option>
                    <option value="anual">Anual (365 d)</option>
                    <option value="vitalicio">Vitalicio</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="lic-curr" className="block text-xs font-medium text-[#344054]">Moneda</label>
                  <select
                    id="lic-curr"
                    value={form.currency}
                    onChange={(e) => setForm({ ...form, currency: e.target.value as CurrencyCode })}
                    className="mt-1 w-full rounded-lg border border-[#D0D5DD] bg-white px-3 py-2 text-sm"
                  >
                    <option value="MXN">MXN ($)</option>
                    <option value="USD">USD ($)</option>
                    <option value="COP">COP ($)</option>
                    <option value="ARS">ARS ($)</option>
                    <option value="EUR">EUR (€)</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="lic-users" className="block text-xs font-medium text-[#344054]">Máximo usuarios</label>
                  <input
                    id="lic-users"
                    type="number"
                    min={1}
                    max={100}
                    value={form.maxUsers}
                    onChange={(e) => setForm({ ...form, maxUsers: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-[#D0D5DD] px-3 py-2 font-mono text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="lic-fee" className="block text-xs font-medium text-[#344054]">Cuota</label>
                  <input
                    id="lic-fee"
                    type="number"
                    min={0}
                    value={form.monthlyFee}
                    onChange={(e) => setForm({ ...form, monthlyFee: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-[#D0D5DD] px-3 py-2 font-mono text-sm"
                  />
                </div>
              </div>
              {error && <p role="alert" className="text-xs font-medium text-[#B91C1C]">{error}</p>}
              <div className="flex justify-end gap-3 border-t border-[#E4E7EC] pt-4">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-lg border border-[#D0D5DD] px-4 py-2 text-sm font-semibold text-[#344054]"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-[#0F766E] px-5 py-2 text-sm font-semibold text-white hover:bg-[#0D645E]"
                >
                  Emitir licencia
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
