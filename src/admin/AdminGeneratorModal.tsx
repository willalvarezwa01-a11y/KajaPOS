import React, { useState } from 'react';
import { Check, Copy, Dices, MessageCircle, X } from 'lucide-react';
import type { CurrencyCode, LicensePlan, Tenant } from '../types/pos';
import {
  buildWhatsAppUrl,
  formatCurrency,
  formatLicenseDeliveryWhatsApp,
  generateLicenseKey,
  getTenantClientUsername,
  normalizeUsername,
  suggestClientUsername,
} from '../utils/posMath';

export interface GenerateLicensePayload {
  businessName: string;
  clientUsername: string;
  ownerEmail: string;
  plan: LicensePlan;
  currency: CurrencyCode;
  maxUsers: number;
  monthlyFee: number;
  daysValid: number;
  notes?: string;
  quantity: number;
  firstKey?: string;
  clientPhone?: string;
}

interface AdminGeneratorModalProps {
  posUrl: string;
  onClose: () => void;
  onGenerate: (payload: GenerateLicensePayload) => Tenant[];
}

export const AdminGeneratorModal: React.FC<AdminGeneratorModalProps> = ({
  posUrl,
  onClose,
  onGenerate,
}) => {
  const [form, setForm] = useState({
    businessName: '',
    clientUsername: '',
    ownerEmail: '',
    clientPhone: '',
    plan: 'mensual' as LicensePlan,
    currency: 'MXN' as CurrencyCode,
    maxUsers: '5',
    monthlyFee: '399',
    daysValid: '30',
    quantity: '1',
    notes: '',
  });
  const [usernameTouched, setUsernameTouched] = useState(false);
  const [previewKey, setPreviewKey] = useState(() => generateLicenseKey());
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState<Tenant[] | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const qty = Math.max(1, Math.min(10, Math.floor(Number(form.quantity) || 1)));

  const handlePlanChange = (plan: LicensePlan) => {
    setForm((prev) => ({
      ...prev,
      plan,
      daysValid: plan === 'anual' ? '365' : plan === 'vitalicio' ? '3650' : '30',
    }));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (form.businessName.trim().length < 2) {
      setError('Escribe el nombre del negocio o prefijo del lote.');
      return;
    }
    const cleanUser = normalizeUsername(form.clientUsername || suggestClientUsername(form.businessName));
    if (cleanUser.length < 3) {
      setError('El usuario de acceso debe tener al menos 3 caracteres (letras, números, punto o guion).');
      return;
    }
    if (!form.ownerEmail.includes('@')) {
      setError('Ingresa un correo electrónico válido para el titular.');
      return;
    }
    const result = onGenerate({
      businessName: form.businessName.trim(),
      clientUsername: cleanUser,
      ownerEmail: form.ownerEmail.trim().toLowerCase(),
      plan: form.plan,
      currency: form.currency,
      maxUsers: Math.max(1, Math.min(200, Math.floor(Number(form.maxUsers) || 5))),
      monthlyFee: Math.max(0, Number(form.monthlyFee) || 0),
      daysValid: form.plan === 'vitalicio' ? 3650 : Math.max(1, Math.floor(Number(form.daysValid) || 30)),
      notes: form.notes.trim() || undefined,
      quantity: qty,
      firstKey: qty === 1 ? previewKey : undefined,
      clientPhone: form.clientPhone.trim() || undefined,
    });
    setCreated(result);
  };

  const copyText = (id: string, text: string) => {
    navigator.clipboard?.writeText(text).then(() => {
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1800);
    });
  };

  if (created) {
    const allKeysText = created
      .map((t) => `${t.businessName} | Usuario: ${getTenantClientUsername(t)} | Clave: ${t.licenseKey}`)
      .join('\n');
    const first = created[0];
    const waText =
      created.length === 1
        ? formatLicenseDeliveryWhatsApp(first, posUrl)
        : [
            '*Accesos KajaPOS generados*',
            `Titular: ${first.ownerEmail}`,
            `Total: ${created.length} licencias`,
            '',
            ...created.map(
              (t) =>
                `• ${t.businessName}: Usuario *@${getTenantClientUsername(t)}* · Clave *${t.licenseKey}*`
            ),
            '',
            `Acceso POS: ${posUrl}`,
          ].join('\n');
    const waHref = buildWhatsAppUrl(form.clientPhone, waText, '52');

    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 overflow-y-auto">
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="gen-done-title"
          className="my-auto w-full max-w-lg rounded-xl border border-[#E4E7EC] bg-white overflow-hidden"
        >
          <div className="flex items-center justify-between border-b border-[#E4E7EC] bg-[#F0FDFA] px-6 py-4">
            <div>
              <h2 id="gen-done-title" className="text-lg font-bold text-[#111827] font-display">
                {created.length === 1 ? 'Licencia generada' : `${created.length} licencias generadas`}
              </h2>
              <p className="text-xs text-[#0F766E]">
                {created.length === 1
                  ? 'Ya está activa y lista para entregar al cliente.'
                  : 'Ya están activas y listas para entregar al cliente.'}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar resumen"
              className="rounded-lg p-1.5 text-[#475467] hover:bg-white/80"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <div className="p-6 space-y-4">
            <div className="max-h-60 overflow-y-auto divide-y divide-[#E4E7EC] rounded-lg border border-[#E4E7EC]">
              {created.map((t) => (
                <div key={t.id} className="flex items-center justify-between gap-3 px-4 py-3">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#111827] truncate">{t.businessName}</p>
                    <p className="text-xs font-mono text-[#344054]">
                      Usuario: <span className="font-semibold text-[#111827]">@{getTenantClientUsername(t)}</span>
                    </p>
                    <p className="text-xs font-mono font-semibold text-[#0F766E]">{t.licenseKey}</p>
                    <p className="text-[11px] text-[#667085]">
                      {t.plan} · {t.maxUsers} usuarios · {formatCurrency(t.monthlyFee, t.currency)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => copyText(t.id, `Usuario: ${getTenantClientUsername(t)}\nClave: ${t.licenseKey}`)}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#D0D5DD] px-2.5 py-1.5 text-xs font-semibold text-[#344054] hover:bg-[#F9FAFB] shrink-0"
                  >
                    {copiedId === t.id ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-[#15803D]" />
                        Copiada
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        Copiar
                      </>
                    )}
                  </button>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <a
                href={waHref}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#15803D] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#166534]"
              >
                <MessageCircle className="h-4 w-4" />
                Enviar por WhatsApp
              </a>
              <button
                type="button"
                onClick={() => copyText('all', created.length === 1 ? first.licenseKey : allKeysText)}
                className="inline-flex items-center justify-center gap-2 rounded-lg border border-[#D0D5DD] px-4 py-2.5 text-sm font-semibold text-[#344054] hover:bg-[#F9FAFB]"
              >
                {copiedId === 'all' ? (
                  <>
                    <Check className="h-4 w-4 text-[#15803D]" />
                    Copiado
                  </>
                ) : (
                  <>
                    <Copy className="h-4 w-4" />
                    {created.length === 1 ? 'Copiar clave' : 'Copiar todas'}
                  </>
                )}
              </button>
            </div>

            <div className="flex justify-end border-t border-[#E4E7EC] pt-3">
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg bg-[#0F172A] px-5 py-2 text-sm font-semibold text-white hover:bg-[#1E293B]"
              >
                Listo
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 overflow-y-auto">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="gen-modal-title"
        className="my-auto w-full max-w-lg rounded-xl border border-[#E4E7EC] bg-white overflow-hidden"
      >
        <div className="flex items-center justify-between border-b border-[#E4E7EC] px-6 py-4">
          <div>
            <h2 id="gen-modal-title" className="text-lg font-bold text-[#111827] font-display">
              Generar licencia web
            </h2>
            <p className="text-xs text-[#667085]">
              Emite una clave individual o un lote de hasta 10 bases aisladas.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar generador"
            className="rounded-lg p-1.5 text-[#667085] hover:bg-[#F2F4F7]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {qty === 1 && (
            <div className="flex items-center justify-between gap-3 rounded-lg border border-[#E4E7EC] bg-[#F8FAFC] px-4 py-3">
              <div>
                <p className="text-[11px] font-medium text-[#64748B]">Clave asignada</p>
                <p className="font-mono text-base font-semibold tracking-wider text-[#0F172A]">
                  {previewKey}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewKey(generateLicenseKey())}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#D0D5DD] bg-white px-3 py-1.5 text-xs font-semibold text-[#344054] hover:bg-[#F9FAFB]"
              >
                <Dices className="h-3.5 w-3.5" />
                Otra clave
              </button>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="sm:col-span-2">
              <label htmlFor="gen-biz" className="block text-xs font-medium text-[#344054]">
                Nombre del negocio
              </label>
              <input
                id="gen-biz"
                type="text"
                required
                value={form.businessName}
                onChange={(e) => {
                  const nextBiz = e.target.value;
                  setForm((prev) => ({
                    ...prev,
                    businessName: nextBiz,
                    clientUsername: usernameTouched ? prev.clientUsername : suggestClientUsername(nextBiz),
                  }));
                }}
                placeholder="Ej. Farmacia San Lucas"
                className="mt-1 w-full rounded-lg border border-[#D0D5DD] px-3 py-2 text-sm focus:border-[#0F766E] focus:outline-none"
              />
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="gen-user" className="block text-xs font-medium text-[#344054]">
                Usuario Admin del negocio (pedirá la clave al entrar)
              </label>
              <div className="relative mt-1">
                <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm font-mono text-[#667085]">
                  @
                </span>
                <input
                  id="gen-user"
                  type="text"
                  required
                  maxLength={32}
                  value={form.clientUsername}
                  onChange={(e) => {
                    setUsernameTouched(true);
                    setForm({ ...form, clientUsername: normalizeUsername(e.target.value) });
                  }}
                  placeholder="farmaciasanlucas"
                  className="w-full rounded-lg border border-[#D0D5DD] pl-7 pr-3 py-2 font-mono text-sm focus:border-[#0F766E] focus:outline-none"
                />
              </div>
              <p className="mt-1 text-[11px] text-[#667085]">
                Este usuario será el <strong>Administrador</strong> y podrá crear hasta{' '}
                <strong>{Math.max(0, (Math.floor(Number(form.maxUsers) || 5)) - 1)} cajeros</strong>{' '}
                dentro de su caja.
                {qty > 1 &&
                  ` En lotes se numera automáticamente (ej. ${form.clientUsername || 'cliente'}1, ${form.clientUsername || 'cliente'}2).`}
              </p>
            </div>

            <div>
              <label htmlFor="gen-email" className="block text-xs font-medium text-[#344054]">
                Correo del titular
              </label>
              <input
                id="gen-email"
                type="email"
                required
                value={form.ownerEmail}
                onChange={(e) => setForm({ ...form, ownerEmail: e.target.value })}
                placeholder="cliente@negocio.mx"
                className="mt-1 w-full rounded-lg border border-[#D0D5DD] px-3 py-2 text-sm focus:border-[#0F766E] focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="gen-phone" className="block text-xs font-medium text-[#344054]">
                WhatsApp del cliente (opcional)
              </label>
              <input
                id="gen-phone"
                type="tel"
                value={form.clientPhone}
                onChange={(e) => setForm({ ...form, clientPhone: e.target.value })}
                placeholder="55 1234 5678"
                className="mt-1 w-full rounded-lg border border-[#D0D5DD] px-3 py-2 text-sm focus:border-[#0F766E] focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="gen-plan" className="block text-xs font-medium text-[#344054]">
                Plan
              </label>
              <select
                id="gen-plan"
                value={form.plan}
                onChange={(e) => handlePlanChange(e.target.value as LicensePlan)}
                className="mt-1 w-full rounded-lg border border-[#D0D5DD] bg-white px-3 py-2 text-sm focus:border-[#0F766E] focus:outline-none"
              >
                <option value="mensual">Mensual</option>
                <option value="anual">Anual</option>
                <option value="vitalicio">Vitalicio</option>
              </select>
            </div>

            <div>
              <label htmlFor="gen-days" className="block text-xs font-medium text-[#344054]">
                Días de vigencia
              </label>
              <input
                id="gen-days"
                type="number"
                min={1}
                max={3650}
                disabled={form.plan === 'vitalicio'}
                value={form.daysValid}
                onChange={(e) => setForm({ ...form, daysValid: e.target.value })}
                className="mt-1 w-full rounded-lg border border-[#D0D5DD] px-3 py-2 font-mono text-sm disabled:bg-[#F2F4F7] disabled:text-[#667085]"
              />
            </div>

            <div>
              <label htmlFor="gen-fee" className="block text-xs font-medium text-[#344054]">
                Cuota mensual
              </label>
              <input
                id="gen-fee"
                type="number"
                min={0}
                step="0.01"
                value={form.monthlyFee}
                onChange={(e) => setForm({ ...form, monthlyFee: e.target.value })}
                className="mt-1 w-full rounded-lg border border-[#D0D5DD] px-3 py-2 font-mono text-sm focus:border-[#0F766E] focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="gen-curr" className="block text-xs font-medium text-[#344054]">
                Moneda
              </label>
              <select
                id="gen-curr"
                value={form.currency}
                onChange={(e) => setForm({ ...form, currency: e.target.value as CurrencyCode })}
                className="mt-1 w-full rounded-lg border border-[#D0D5DD] bg-white px-3 py-2 text-sm focus:border-[#0F766E] focus:outline-none"
              >
                <option value="MXN">MXN ($)</option>
                <option value="USD">USD ($)</option>
                <option value="COP">COP ($)</option>
                <option value="ARS">ARS ($)</option>
                <option value="EUR">EUR (€)</option>
              </select>
            </div>

            <div>
              <label htmlFor="gen-users" className="block text-xs font-medium text-[#344054]">
                Límite total (admin + cajeros)
              </label>
              <input
                id="gen-users"
                type="number"
                min={1}
                max={200}
                value={form.maxUsers}
                onChange={(e) => setForm({ ...form, maxUsers: e.target.value })}
                className="mt-1 w-full rounded-lg border border-[#D0D5DD] px-3 py-2 font-mono text-sm focus:border-[#0F766E] focus:outline-none"
              />
              <p className="mt-1 text-[11px] text-[#667085]">
                1 admin + {Math.max(0, Math.floor(Number(form.maxUsers) || 5) - 1)} cajeros
              </p>
            </div>

            <div>
              <label htmlFor="gen-qty" className="block text-xs font-medium text-[#344054]">
                Cantidad a generar
              </label>
              <input
                id="gen-qty"
                type="number"
                min={1}
                max={10}
                value={form.quantity}
                onChange={(e) => setForm({ ...form, quantity: e.target.value })}
                className="mt-1 w-full rounded-lg border border-[#D0D5DD] px-3 py-2 font-mono text-sm focus:border-[#0F766E] focus:outline-none"
              />
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="gen-notes" className="block text-xs font-medium text-[#344054]">
                Notas internas (opcional)
              </label>
              <textarea
                id="gen-notes"
                rows={2}
                maxLength={350}
                value={form.notes}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
                placeholder="Ej. Pago por transferencia, sucursal centro, vendedor..."
                className="mt-1 w-full rounded-lg border border-[#D0D5DD] px-3 py-2 text-sm focus:border-[#0F766E] focus:outline-none"
              />
            </div>
          </div>

          {error && (
            <p role="alert" className="text-xs font-medium text-[#B91C1C]">
              {error}
            </p>
          )}

          <div className="flex justify-end gap-3 border-t border-[#E4E7EC] pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-[#D0D5DD] px-4 py-2 text-sm font-semibold text-[#344054] hover:bg-[#F9FAFB]"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="rounded-lg bg-[#0F766E] px-5 py-2 text-sm font-semibold text-white hover:bg-[#0D645E]"
            >
              {qty === 1 ? 'Emitir licencia' : `Emitir ${qty} licencias`}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
