import React, { useMemo, useState } from 'react';
import {
  Check,
  CreditCard,
  MessageCircle,
  Plus,
  Search,
  Share2,
  UserPlus,
  X,
} from 'lucide-react';
import type {
  CreditAccount,
  CurrencyCode,
  Customer,
  PaymentMethodAbono,
  PaymentRecord,
  PaymentSettings,
} from '../types/pos';
import {
  buildWhatsAppUrl,
  formatAbonoMethodLabel,
  formatAbonoTicketWhatsApp,
  formatCreditReminderWhatsApp,
  formatCurrency,
  formatShortDate,
  resolveTicketConfig,
  validateCardInput,
} from '../utils/posMath';

interface CreditsViewProps {
  businessName: string;
  currency: CurrencyCode;
  customers: Customer[];
  credits: CreditAccount[];
  payments: PaymentRecord[];
  settings: PaymentSettings;
  onAddCustomer: (customer: Omit<Customer, 'id' | 'usedCredit' | 'createdAt'>) => void;
  onRegisterAbono: (payload: {
    creditId: string;
    amount: number;
    method: PaymentMethodAbono;
    reference: string;
    mode: 'live' | 'sandbox';
  }) => { ok: true; payment: PaymentRecord; updatedCredit: CreditAccount } | { ok: false; error: string };
}

export const CreditsView: React.FC<CreditsViewProps> = ({
  businessName,
  currency,
  customers,
  credits,
  payments,
  settings,
  onAddCustomer,
  onRegisterAbono,
}) => {
  const [filterStatus, setFilterStatus] = useState<'todos' | 'activo' | 'vencido' | 'liquidado'>('todos');
  const [search, setSearch] = useState('');
  const [selectedCredit, setSelectedCredit] = useState<CreditAccount | null>(null);
  const [abonoAmount, setAbonoAmount] = useState('');
  const [abonoMethod, setAbonoMethod] = useState<PaymentMethodAbono>('efectivo');
  const [abonoRef, setAbonoRef] = useState('');
  const [cardNum, setCardNum] = useState('');
  const [cardExp, setCardExp] = useState('');
  const [cardCvv, setCardCvv] = useState('');
  const [abonoError, setAbonoError] = useState<string | null>(null);

  const [abonoReceipt, setAbonoReceipt] = useState<{
    payment: PaymentRecord;
    credit: CreditAccount;
    phone: string;
  } | null>(null);
  const [copiedReceipt, setCopiedReceipt] = useState(false);

  const [customerModalOpen, setCustomerModalOpen] = useState(false);
  const [custForm, setCustForm] = useState({ name: '', phone: '', email: '', creditLimit: '5000', notes: '' });
  const [custError, setCustError] = useState<string | null>(null);

  const ticketConfig = resolveTicketConfig(businessName, settings.ticket);

  const filteredCredits = useMemo(() => {
    const q = search.trim().toLowerCase();
    return credits.filter((c) => {
      const matchStatus = filterStatus === 'todos' || c.status === filterStatus;
      const matchQ =
        !q || c.customerName.toLowerCase().includes(q) || c.saleFolio.toLowerCase().includes(q);
      return matchStatus && matchQ;
    });
  }, [credits, filterStatus, search]);

  const totalReceivable = useMemo(
    () => credits.filter((c) => c.status !== 'liquidado').reduce((sum, c) => sum + c.balance, 0),
    [credits]
  );
  const overdueCount = useMemo(() => credits.filter((c) => c.status === 'vencido').length, [credits]);
  const totalCollected = useMemo(() => payments.reduce((sum, p) => sum + p.amount, 0), [payments]);

  const openAbono = (credit: CreditAccount) => {
    setSelectedCredit(credit);
    setAbonoAmount(String(Math.min(credit.installmentAmount || credit.balance, credit.balance)));
    setAbonoMethod(settings.enableMercadoPago ? 'mercadopago' : 'efectivo');
    setAbonoRef('');
    setCardNum('');
    setCardExp('');
    setCardCvv('');
    setAbonoError(null);
  };

  const handleAbonoSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCredit) return;
    setAbonoError(null);
    const amount = Number(abonoAmount);
    if (!Number.isFinite(amount) || amount <= 0) {
      setAbonoError('Ingresa un monto válido mayor a cero.');
      return;
    }

    let reference = abonoRef.trim();
    if (abonoMethod === 'stripe') {
      const check = validateCardInput(cardNum, cardExp, cardCvv);
      if (!check.valid) {
        setAbonoError(check.error || 'Revisa los datos de tarjeta.');
        return;
      }
      if (!reference) reference = `STR-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
    } else if (!reference) {
      const prefix = abonoMethod === 'mercadopago' ? 'MP' : abonoMethod === 'transferencia' ? 'SPEI' : 'ABN';
      reference = `${prefix}-${Math.floor(100000 + Math.random() * 900000)}`;
    }

    const res = onRegisterAbono({
      creditId: selectedCredit.id,
      amount,
      method: abonoMethod,
      reference,
      mode: 'sandbox',
    });

    if (!res.ok) {
      setAbonoError(res.error);
      return;
    }

    const customer = customers.find((c) => c.id === selectedCredit.customerId);
    setSelectedCredit(null);
    setAbonoReceipt({
      payment: res.payment,
      credit: res.updatedCredit,
      phone: customer?.phone || '',
    });
  };

  const handleCreateCustomer = (e: React.FormEvent) => {
    e.preventDefault();
    setCustError(null);
    if (custForm.name.trim().length < 2) {
      setCustError('Ingresa el nombre del cliente.');
      return;
    }
    if (custForm.phone.trim().length < 7) {
      setCustError('Ingresa un teléfono válido para enviar tickets por WhatsApp.');
      return;
    }
    onAddCustomer({
      name: custForm.name.trim(),
      phone: custForm.phone.trim(),
      email: custForm.email.trim() || undefined,
      creditLimit: Math.max(0, Number(custForm.creditLimit) || 0),
      notes: custForm.notes.trim() || undefined,
    });
    setCustForm({ name: '', phone: '', email: '', creditLimit: '5000', notes: '' });
    setCustomerModalOpen(false);
  };

  const findCustomerPhone = (customerId: string) =>
    customers.find((c) => c.id === customerId)?.phone || '';

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-xl border border-[#E4E7EC] bg-white px-5 py-4">
          <p className="text-xs font-medium text-[#667085]">Por cobrar</p>
          <p className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-[#111827]">
            {formatCurrency(totalReceivable, currency)}
          </p>
        </div>
        <div className="rounded-xl border border-[#E4E7EC] bg-white px-5 py-4">
          <p className="text-xs font-medium text-[#667085]">Cuentas vencidas</p>
          <p
            className={`mt-1.5 text-2xl font-bold font-mono tabular-nums ${
              overdueCount > 0 ? 'text-[#B91C1C]' : 'text-[#15803D]'
            }`}
          >
            {overdueCount}
          </p>
        </div>
        <div className="rounded-xl border border-[#E4E7EC] bg-white px-5 py-4">
          <p className="text-xs font-medium text-[#667085]">Abonos cobrados</p>
          <p className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-[var(--brand-primary)]">
            {formatCurrency(totalCollected, currency)}
          </p>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 flex-1">
          <div className="relative flex-1 min-w-[200px] max-w-xs">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#98A2B3]" />
            <label htmlFor="cred-search" className="sr-only">Buscar crédito o cliente</label>
            <input
              id="cred-search"
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar cliente o folio..."
              className="w-full rounded-lg border border-[#D0D5DD] bg-white pl-9 pr-3.5 py-2 text-sm text-[#111827] focus:border-[var(--brand-primary)] focus:outline-none"
            />
          </div>
          <div
            role="tablist"
            aria-label="Filtrar estado de crédito"
            className="flex items-center gap-1 rounded-lg bg-[#ECEFF3] p-1"
          >
            {(['todos', 'activo', 'vencido', 'liquidado'] as const).map((st) => (
              <button
                key={st}
                type="button"
                role="tab"
                aria-selected={filterStatus === st}
                onClick={() => setFilterStatus(st)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium capitalize whitespace-nowrap transition-colors ${
                  filterStatus === st
                    ? 'bg-white text-[#111827] font-semibold'
                    : 'text-[#475467] hover:text-[#111827]'
                }`}
              >
                {st}
              </button>
            ))}
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            setCustError(null);
            setCustomerModalOpen(true);
          }}
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-[var(--brand-primary)] px-4 py-2 text-sm font-semibold text-white hover:bg-[var(--brand-primary-hover)] whitespace-nowrap shrink-0"
        >
          <UserPlus className="h-4 w-4" />
          Nuevo cliente
        </button>
      </div>

      <div className="overflow-hidden rounded-xl border border-[#E4E7EC] bg-white">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#E4E7EC] bg-[#F9FAFB] text-xs font-medium text-[#667085]">
                <th className="px-4 py-3">Cliente / Folio</th>
                <th className="px-4 py-3">Estado</th>
                <th className="px-4 py-3 text-right">Total</th>
                <th className="px-4 py-3 text-right">Saldo</th>
                <th className="px-4 py-3">Próximo pago</th>
                <th className="px-4 py-3 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E4E7EC] text-sm">
              {filteredCredits.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-sm text-[#667085]">
                    No hay créditos registrados con este filtro.
                  </td>
                </tr>
              ) : (
                filteredCredits.map((credit) => {
                  const phone = findCustomerPhone(credit.customerId);
                  const reminderText = formatCreditReminderWhatsApp(
                    credit,
                    currency,
                    settings.ticket,
                    businessName,
                    settings.enableMercadoPago ? settings.mercadoPagoLink : undefined
                  );
                  const reminderUrl = buildWhatsAppUrl(phone, reminderText, ticketConfig.whatsappCountryCode);
                  return (
                    <tr key={credit.id} className="hover:bg-[#F9FAFB] transition-colors">
                      <td className="px-4 py-3">
                        <p className="font-medium text-[#111827]">{credit.customerName}</p>
                        <p className="text-xs font-mono text-[#667085]">
                          {credit.saleFolio} · {credit.installmentCount} pagos {credit.frequency}
                        </p>
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`text-xs font-semibold capitalize ${
                            credit.status === 'liquidado'
                              ? 'text-[#15803D]'
                              : credit.status === 'vencido'
                              ? 'text-[#B91C1C]'
                              : 'text-[#B45309]'
                          }`}
                        >
                          {credit.status}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-xs tabular-nums text-[#475467]">
                        {formatCurrency(credit.totalAmount, currency)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-sm font-semibold tabular-nums text-[#111827]">
                        {formatCurrency(credit.balance, currency)}
                      </td>
                      <td className="px-4 py-3 text-xs text-[#475467] tabular-nums">
                        {credit.status === 'liquidado'
                          ? 'Pagado'
                          : formatShortDate(credit.nextDueDate)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-2">
                          {credit.status !== 'liquidado' && (
                            <>
                              <a
                                href={reminderUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                title="Enviar recordatorio por WhatsApp"
                                aria-label={`Recordatorio WhatsApp a ${credit.customerName}`}
                                className="inline-flex items-center justify-center rounded-lg border border-[#D0D5DD] p-1.5 text-[#15803D] hover:bg-[#F0FDF4]"
                              >
                                <MessageCircle className="h-4 w-4" />
                              </a>
                              <button
                                type="button"
                                onClick={() => openAbono(credit)}
                                className="rounded-lg bg-[var(--brand-primary)] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[var(--brand-primary-hover)] whitespace-nowrap"
                              >
                                Registrar abono
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Customers directory */}
      <section className="space-y-3">
        <h3 className="text-base font-semibold text-[#111827] font-display">
          Líneas de crédito por cliente ({customers.length})
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {customers.map((c) => {
            const avail = Math.max(0, c.creditLimit - c.usedCredit);
            return (
              <div key={c.id} className="rounded-xl border border-[#E4E7EC] bg-white p-4">
                <p className="font-semibold text-[#111827]">{c.name}</p>
                <p className="mt-0.5 text-xs font-mono text-[#667085]">{c.phone}</p>
                <div className="mt-3 flex justify-between border-t border-[#E4E7EC] pt-3 text-xs tabular-nums">
                  <span className="text-[#667085]">
                    Usado: <strong className="font-mono text-[#111827]">{formatCurrency(c.usedCredit, currency)}</strong>
                  </span>
                  <span className="text-[#667085]">
                    Disp.: <strong className="font-mono text-[var(--brand-primary)]">{formatCurrency(avail, currency)}</strong>
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Register Abono Modal */}
      {selectedCredit && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 overflow-y-auto">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="abono-modal-title"
            className="my-auto w-full max-w-md rounded-xl border border-[#E4E7EC] bg-white"
          >
            <div className="flex items-center justify-between border-b border-[#E4E7EC] px-6 py-4">
              <div>
                <h2 id="abono-modal-title" className="text-lg font-bold text-[#111827] font-display">
                  Cobrar abono
                </h2>
                <p className="text-xs text-[#667085]">
                  {selectedCredit.customerName} · Saldo {formatCurrency(selectedCredit.balance, currency)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedCredit(null)}
                aria-label="Cerrar ventana de abono"
                className="rounded-lg p-1.5 text-[#667085] hover:bg-[#F2F4F7]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleAbonoSubmit} className="p-6 space-y-4">
              <div>
                <label htmlFor="abono-amount" className="block text-xs font-medium text-[#344054]">
                  Monto del abono ({currency})
                </label>
                <input
                  id="abono-amount"
                  type="number"
                  min={0.01}
                  max={selectedCredit.balance}
                  step="0.01"
                  required
                  value={abonoAmount}
                  onChange={(e) => setAbonoAmount(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#D0D5DD] px-3 py-2 font-mono text-base tabular-nums text-[#111827]"
                />
              </div>

              <div>
                <label htmlFor="abono-method" className="block text-xs font-medium text-[#344054]">
                  Pasarela / método de pago
                </label>
                <select
                  id="abono-method"
                  value={abonoMethod}
                  onChange={(e) => setAbonoMethod(e.target.value as PaymentMethodAbono)}
                  className="mt-1 w-full rounded-lg border border-[#D0D5DD] bg-white px-3 py-2 text-sm text-[#111827]"
                >
                  <option value="efectivo">Efectivo en caja</option>
                  <option value="tarjeta">Terminal bancaria</option>
                  <option value="mercadopago">Mercado Pago</option>
                  <option value="stripe">Stripe (tarjeta en línea)</option>
                  <option value="transferencia">Transferencia SPEI</option>
                </select>
              </div>

              {abonoMethod === 'stripe' && (
                <div className="space-y-3 rounded-lg border border-[#E4E7EC] bg-[#F9FAFB] p-3.5">
                  <p className="text-xs font-medium text-[#475467] flex items-center gap-1.5">
                    <CreditCard className="h-3.5 w-3.5" />
                    Cobro tarjeta · modo sandbox
                  </p>
                  <input
                    type="text"
                    inputMode="numeric"
                    aria-label="Número de tarjeta"
                    placeholder="4242 4242 4242 4242"
                    value={cardNum}
                    onChange={(e) => setCardNum(e.target.value)}
                    className="w-full rounded-lg border border-[#D0D5DD] bg-white px-3 py-2 font-mono text-sm"
                  />
                  <div className="grid grid-cols-2 gap-2.5">
                    <input
                      type="text"
                      aria-label="Expiración MM/AA"
                      placeholder="12/29"
                      value={cardExp}
                      onChange={(e) => setCardExp(e.target.value)}
                      className="w-full rounded-lg border border-[#D0D5DD] bg-white px-3 py-2 font-mono text-sm"
                    />
                    <input
                      type="password"
                      inputMode="numeric"
                      aria-label="Código CVV"
                      maxLength={4}
                      placeholder="123"
                      value={cardCvv}
                      onChange={(e) => setCardCvv(e.target.value)}
                      className="w-full rounded-lg border border-[#D0D5DD] bg-white px-3 py-2 font-mono text-sm"
                    />
                  </div>
                </div>
              )}

              <div>
                <label htmlFor="abono-ref" className="block text-xs font-medium text-[#344054]">
                  Referencia / folio (opcional)
                </label>
                <input
                  id="abono-ref"
                  type="text"
                  value={abonoRef}
                  onChange={(e) => setAbonoRef(e.target.value)}
                  placeholder="Se genera automático si lo dejas vacío"
                  className="mt-1 w-full rounded-lg border border-[#D0D5DD] px-3 py-2 font-mono text-sm text-[#111827]"
                />
              </div>

              {abonoError && (
                <p role="alert" className="text-xs font-medium text-[#B91C1C]">
                  {abonoError}
                </p>
              )}

              <div className="flex justify-end gap-3 border-t border-[#E4E7EC] pt-4">
                <button
                  type="button"
                  onClick={() => setSelectedCredit(null)}
                  className="rounded-lg border border-[#D0D5DD] px-4 py-2 text-sm font-semibold text-[#344054]"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-[var(--brand-primary)] px-5 py-2 text-sm font-semibold text-white hover:bg-[var(--brand-primary-hover)]"
                >
                  Aplicar abono
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Abono WhatsApp Receipt Modal */}
      {abonoReceipt && (() => {
        const msg = formatAbonoTicketWhatsApp(
          abonoReceipt.payment,
          abonoReceipt.credit,
          currency,
          settings.ticket,
          businessName
        );
        const waUrl = buildWhatsAppUrl(abonoReceipt.phone, msg, ticketConfig.whatsappCountryCode);
        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4">
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="abono-receipt-title"
              className="w-full max-w-md rounded-xl border border-[#E4E7EC] bg-white p-6"
            >
              <div className="flex items-center justify-between gap-2 mb-3">
                <h2 id="abono-receipt-title" className="text-lg font-bold text-[#111827] font-display">
                  Comprobante de abono
                </h2>
                <button
                  type="button"
                  onClick={() => setAbonoReceipt(null)}
                  aria-label="Cerrar comprobante"
                  className="rounded-lg p-1.5 text-[#667085] hover:bg-[#F2F4F7]"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              <div className="rounded-lg border border-dashed border-[#D0D5DD] bg-[#F9FAFB] p-4 font-mono text-xs whitespace-pre-wrap text-[#111827]">
                {msg}
              </div>
              <div className="mt-4">
                <label htmlFor="abono-wa-phone" className="block text-xs font-medium text-[#344054]">
                  WhatsApp del cliente
                </label>
                <input
                  id="abono-wa-phone"
                  type="tel"
                  value={abonoReceipt.phone}
                  onChange={(e) => setAbonoReceipt({ ...abonoReceipt, phone: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-[#D0D5DD] px-3 py-2 font-mono text-sm"
                />
              </div>
              <p className="mt-2 text-xs text-[#667085]">
                Método: {formatAbonoMethodLabel(abonoReceipt.payment.method)} · Ref. {abonoReceipt.payment.reference}
              </p>
              <a
                href={waUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-3 flex w-full items-center justify-center gap-2 rounded-lg bg-[#16A34A] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#15803D]"
              >
                <MessageCircle className="h-4 w-4" />
                Enviar comprobante por WhatsApp
              </a>
              <div className="mt-2.5 grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(msg).then(() => {
                      setCopiedReceipt(true);
                      setTimeout(() => setCopiedReceipt(false), 2000);
                    });
                  }}
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#D0D5DD] px-3 py-2 text-xs font-semibold text-[#111827]"
                >
                  {copiedReceipt ? <Check className="h-3.5 w-3.5 text-[#15803D]" /> : <Share2 className="h-3.5 w-3.5" />}
                  {copiedReceipt ? 'Copiado' : 'Copiar texto'}
                </button>
                <button
                  type="button"
                  onClick={() => setAbonoReceipt(null)}
                  className="rounded-lg bg-[var(--brand-primary)] px-3 py-2 text-xs font-semibold text-white hover:bg-[var(--brand-primary-hover)]"
                >
                  Listo
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Create Customer Modal */}
      {customerModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="cust-modal-title"
            className="w-full max-w-md rounded-xl border border-[#E4E7EC] bg-white"
          >
            <div className="flex items-center justify-between border-b border-[#E4E7EC] px-6 py-4">
              <h2 id="cust-modal-title" className="text-lg font-bold text-[#111827] font-display">
                Registrar cliente
              </h2>
              <button
                type="button"
                onClick={() => setCustomerModalOpen(false)}
                aria-label="Cerrar formulario de cliente"
                className="rounded-lg p-1.5 text-[#667085] hover:bg-[#F2F4F7]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleCreateCustomer} className="p-6 space-y-4">
              <div>
                <label htmlFor="cust-name" className="block text-xs font-medium text-[#344054]">
                  Nombre completo
                </label>
                <input
                  id="cust-name"
                  type="text"
                  required
                  value={custForm.name}
                  onChange={(e) => setCustForm({ ...custForm, name: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-[#D0D5DD] px-3 py-2 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="cust-phone" className="block text-xs font-medium text-[#344054]">
                    Teléfono / WhatsApp
                  </label>
                  <input
                    id="cust-phone"
                    type="tel"
                    required
                    value={custForm.phone}
                    onChange={(e) => setCustForm({ ...custForm, phone: e.target.value })}
                    placeholder="55 1234 5678"
                    className="mt-1 w-full rounded-lg border border-[#D0D5DD] px-3 py-2 font-mono text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="cust-limit" className="block text-xs font-medium text-[#344054]">
                    Límite de crédito
                  </label>
                  <input
                    id="cust-limit"
                    type="number"
                    min={0}
                    value={custForm.creditLimit}
                    onChange={(e) => setCustForm({ ...custForm, creditLimit: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-[#D0D5DD] px-3 py-2 font-mono text-sm"
                  />
                </div>
              </div>
              <div>
                <label htmlFor="cust-email" className="block text-xs font-medium text-[#344054]">
                  Correo electrónico (opcional)
                </label>
                <input
                  id="cust-email"
                  type="email"
                  value={custForm.email}
                  onChange={(e) => setCustForm({ ...custForm, email: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-[#D0D5DD] px-3 py-2 text-sm"
                />
              </div>
              {custError && (
                <p role="alert" className="text-xs font-medium text-[#B91C1C]">
                  {custError}
                </p>
              )}
              <div className="flex justify-end gap-3 border-t border-[#E4E7EC] pt-4">
                <button
                  type="button"
                  onClick={() => setCustomerModalOpen(false)}
                  className="rounded-lg border border-[#D0D5DD] px-4 py-2 text-sm font-semibold text-[#344054]"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--brand-primary)] px-5 py-2 text-sm font-semibold text-white hover:bg-[var(--brand-primary-hover)]"
                >
                  <Plus className="h-4 w-4" />
                  Guardar cliente
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
