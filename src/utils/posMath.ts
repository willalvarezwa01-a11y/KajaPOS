import type {
  CartItem,
  CartTotals,
  CreditAccount,
  CreditFrequency,
  CurrencyCode,
  Installment,
  LicenseEvaluation,
  Tenant,
} from '../types/pos';

export const SUPER_ADMIN_EMAIL = 'codemastermx20@gmail.com';
export const LICENSE_KEY_PATTERN = /^KJ-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/;

export const FIELD_LIMITS = {
  businessNameMax: 100,
  productNameMax: 100,
  skuMax: 40,
  categoryMax: 40,
  customerNameMax: 100,
  phoneMax: 30,
  emailMax: 120,
  notesMax: 300,
  memberNameMax: 80,
  pinMax: 6,
} as const;

export function roundMoney(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function formatCurrency(amount: number, currency: CurrencyCode = 'MXN'): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  try {
    return new Intl.NumberFormat('es-MX', {
      style: 'currency',
      currency,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(safe);
  } catch {
    return `$${safe.toFixed(2)} ${currency}`;
  }
}

export function formatShortDate(iso: string): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat('es-MX', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(date);
}

export function calculateCartTotals(
  items: CartItem[],
  discountAmount: number,
  taxEnabled: boolean,
  taxRatePercent: number
): CartTotals {
  const subtotal = roundMoney(
    items.reduce((sum, item) => sum + item.product.price * item.quantity, 0)
  );
  const clampedDiscount = roundMoney(Math.max(0, Math.min(discountAmount || 0, subtotal)));
  const taxableBase = roundMoney(Math.max(0, subtotal - clampedDiscount));
  const rate = taxEnabled ? Math.max(0, Math.min(taxRatePercent, 50)) / 100 : 0;
  const tax = roundMoney(taxableBase * rate);
  const total = roundMoney(taxableBase + tax);
  const itemCount = items.reduce((sum, item) => sum + item.quantity, 0);

  return {
    subtotal,
    discount: clampedDiscount,
    taxableBase,
    tax,
    total,
    itemCount,
  };
}

export function calculateCashChange(total: number, tendered: number): {
  valid: boolean;
  change: number;
  shortfall: number;
} {
  const safeTotal = roundMoney(Math.max(0, total));
  const safeTendered = roundMoney(Math.max(0, tendered));
  if (safeTendered >= safeTotal) {
    return {
      valid: true,
      change: roundMoney(safeTendered - safeTotal),
      shortfall: 0,
    };
  }
  return {
    valid: false,
    change: 0,
    shortfall: roundMoney(safeTotal - safeTendered),
  };
}

function addFrequencyDays(baseDate: Date, frequency: CreditFrequency, step: number): Date {
  const next = new Date(baseDate.getTime());
  if (frequency === 'semanal') {
    next.setDate(next.getDate() + 7 * step);
  } else if (frequency === 'quincenal') {
    next.setDate(next.getDate() + 15 * step);
  } else {
    next.setMonth(next.getMonth() + step);
  }
  return next;
}

export function buildCreditSchedule(params: {
  principal: number;
  downPayment: number;
  interestRatePercent: number;
  installmentCount: number;
  frequency: CreditFrequency;
  startDateIso?: string;
}): {
  financedBase: number;
  interestAmount: number;
  totalAmount: number;
  balance: number;
  installmentAmount: number;
  nextDueDate: string;
  installments: Installment[];
} {
  const principal = roundMoney(Math.max(0, params.principal));
  const downPayment = roundMoney(Math.max(0, Math.min(params.downPayment, principal)));
  const count = Math.max(1, Math.min(60, Math.floor(params.installmentCount)));
  const rate = Math.max(0, Math.min(100, params.interestRatePercent)) / 100;

  const financedBase = roundMoney(principal - downPayment);
  const interestAmount = roundMoney(financedBase * rate);
  const totalWithInterest = roundMoney(principal + interestAmount);
  const balance = roundMoney(financedBase + interestAmount);

  const baseInstallment = Math.floor((balance / count) * 100) / 100;
  const start = params.startDateIso ? new Date(params.startDateIso) : new Date();
  const installments: Installment[] = [];
  let allocated = 0;

  for (let i = 1; i <= count; i++) {
    const due = addFrequencyDays(start, params.frequency, i);
    const amount =
      i === count ? roundMoney(balance - allocated) : roundMoney(baseInstallment);
    allocated = roundMoney(allocated + amount);
    installments.push({
      number: i,
      dueDate: due.toISOString(),
      amount,
      paidAmount: 0,
      status: amount === 0 ? 'pagado' : 'pendiente',
    });
  }

  return {
    financedBase,
    interestAmount,
    totalAmount: totalWithInterest,
    balance,
    installmentAmount: installments[0]?.amount ?? 0,
    nextDueDate: installments[0]?.dueDate ?? start.toISOString(),
    installments,
  };
}

export function applyAbonoToCredit(
  account: CreditAccount,
  amount: number,
  nowIso: string = new Date().toISOString()
): { ok: true; updated: CreditAccount } | { ok: false; error: string } {
  const payment = roundMoney(amount);
  if (!Number.isFinite(payment) || payment <= 0) {
    return { ok: false, error: 'El monto del abono debe ser mayor a cero.' };
  }
  if (account.status === 'liquidado' || account.balance <= 0) {
    return { ok: false, error: 'Este crédito ya se encuentra liquidado.' };
  }
  if (payment > roundMoney(account.balance + 0.01)) {
    return { ok: false, error: 'El abono no puede superar el saldo pendiente.' };
  }

  let remaining = Math.min(payment, account.balance);
  const nextInstallments: Installment[] = account.installments.map((inst) => {
    if (remaining <= 0 || inst.status === 'pagado') {
      return { ...inst };
    }
    const owed = roundMoney(inst.amount - inst.paidAmount);
    const applied = roundMoney(Math.min(owed, remaining));
    const newPaid = roundMoney(inst.paidAmount + applied);
    remaining = roundMoney(remaining - applied);
    return {
      ...inst,
      paidAmount: newPaid,
      status: newPaid >= roundMoney(inst.amount - 0.009) ? 'pagado' : 'parcial',
    };
  });

  const newBalance = roundMoney(Math.max(0, account.balance - payment));
  const newPaidAmount = roundMoney(account.paidAmount + payment);
  const nextPending = nextInstallments.find((i) => i.status !== 'pagado');
  const nextStatus =
    newBalance <= 0.009
      ? 'liquidado'
      : nextPending && new Date(nextPending.dueDate).getTime() < new Date(nowIso).getTime()
      ? 'vencido'
      : 'activo';

  return {
    ok: true,
    updated: {
      ...account,
      paidAmount: newPaidAmount,
      balance: newBalance <= 0.009 ? 0 : newBalance,
      nextDueDate: nextPending ? nextPending.dueDate : account.nextDueDate,
      status: nextStatus,
      installments: nextInstallments,
      updatedAt: nowIso,
    },
  };
}

export function evaluateLicenseStatus(
  tenant: Pick<Tenant, 'status' | 'plan' | 'expiresAt'>,
  now: Date = new Date()
): LicenseEvaluation {
  if (tenant.status === 'suspended') {
    return {
      usable: false,
      reason: 'suspended',
      label: 'Cerrada por administrador',
      daysLeft: null,
    };
  }
  if (tenant.plan === 'vitalicio' && tenant.status === 'active') {
    return {
      usable: true,
      reason: 'ok',
      label: 'Vitalicia activa',
      daysLeft: null,
    };
  }
  const expiry = new Date(tenant.expiresAt);
  if (Number.isNaN(expiry.getTime())) {
    return {
      usable: false,
      reason: 'expired',
      label: 'Vigencia inválida',
      daysLeft: 0,
    };
  }
  const diffMs = expiry.getTime() - now.getTime();
  const daysLeft = Math.ceil(diffMs / (1000 * 60 * 60 * 24));
  if (tenant.status === 'expired' || daysLeft < 0) {
    return {
      usable: false,
      reason: 'expired',
      label: 'Vencida',
      daysLeft: 0,
    };
  }
  if (daysLeft <= 7) {
    return {
      usable: true,
      reason: 'ok',
      label: daysLeft === 0 ? 'Vence hoy' : `Vence en ${daysLeft} d`,
      daysLeft,
    };
  }
  return {
    usable: true,
    reason: 'ok',
    label: `Activa · ${daysLeft} d`,
    daysLeft,
  };
}

export function generateLicenseKey(seed?: () => number): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const rand = seed ?? (() => Math.random());
  const block = () =>
    Array.from({ length: 4 }, () => chars[Math.floor(rand() * chars.length)]).join('');
  return `KJ-${block()}-${block()}-${block()}`;
}

export function generateFolio(prefix: string, sequence: number): string {
  return `${prefix}-${String(Math.max(1, sequence)).padStart(4, '0')}`;
}

export function validateCardInput(cardNumber: string, expiry: string, cvv: string): {
  valid: boolean;
  error?: string;
  brand?: string;
} {
  const digits = cardNumber.replace(/\D/g, '');
  if (digits.length < 13 || digits.length > 19) {
    return { valid: false, error: 'Número de tarjeta inválido (13 a 19 dígitos).' };
  }
  // Luhn check
  let sum = 0;
  let shouldDouble = false;
  for (let i = digits.length - 1; i >= 0; i--) {
    let digit = Number(digits[i]);
    if (shouldDouble) {
      digit *= 2;
      if (digit > 9) digit -= 9;
    }
    sum += digit;
    shouldDouble = !shouldDouble;
  }
  if (sum % 10 !== 0) {
    return { valid: false, error: 'El número de tarjeta no pasó la verificación.' };
  }
  const expMatch = expiry.trim().match(/^(0[1-9]|1[0-2])\/(\d{2})$/);
  if (!expMatch) {
    return { valid: false, error: 'Usa el formato MM/AA para la expiración.' };
  }
  const expMonth = Number(expMatch[1]);
  const expYear = 2000 + Number(expMatch[2]);
  const now = new Date();
  if (expYear < now.getFullYear() || (expYear === now.getFullYear() && expMonth < now.getMonth() + 1)) {
    return { valid: false, error: 'La tarjeta se encuentra vencida.' };
  }
  if (!/^\d{3,4}$/.test(cvv.trim())) {
    return { valid: false, error: 'Código CVV inválido (3 o 4 dígitos).' };
  }
  const brand = digits.startsWith('4')
    ? 'Visa'
    : digits.startsWith('5')
    ? 'Mastercard'
    : digits.startsWith('3')
    ? 'Amex'
    : 'Tarjeta';
  return { valid: true, brand };
}

export function roleLabel(role: 'owner' | 'manager' | 'cashier'): string {
  if (role === 'owner') return 'Administrador';
  if (role === 'manager') return 'Gerente';
  return 'Cajero';
}

export function canPerform(
  role: 'owner' | 'manager' | 'cashier',
  action: 'pos' | 'credits' | 'inventory_edit' | 'users' | 'gateway'
): boolean {
  if (role === 'owner') return true;
  if (role === 'manager') {
    return action === 'pos' || action === 'credits' || action === 'inventory_edit';
  }
  return action === 'pos' || action === 'credits';
}

export function getDefaultTicketConfig(businessName: string): import('../types/pos').TicketCustomization {
  return {
    businessName: businessName || 'Mi Negocio',
    headerLine: 'Sucursal Principal · Atención al cliente',
    footerMessage: 'Conserva este ticket para cambios o aclaraciones dentro de 15 días.',
    contactPhone: '',
    whatsappCountryCode: '52',
    paperWidth: '80mm',
    showLogoInitials: true,
    showCashier: true,
    showCustomer: true,
    showItemsBreakdown: true,
    showTaxBreakdown: true,
    showPaymentMethod: true,
    showThankYou: true,
    whatsappIntro: '¡Gracias por tu compra! Aquí tienes tu comprobante:',
  };
}

export function resolveTicketConfig(
  businessName: string,
  partial?: Partial<import('../types/pos').TicketCustomization>
): import('../types/pos').TicketCustomization {
  const base = getDefaultTicketConfig(businessName);
  if (!partial) return base;
  return {
    ...base,
    ...partial,
    businessName: (partial.businessName ?? base.businessName).trim() || base.businessName,
    whatsappCountryCode: (partial.whatsappCountryCode ?? base.whatsappCountryCode).replace(/\D/g, '') || '52',
    paperWidth: partial.paperWidth === '58mm' ? '58mm' : '80mm',
  };
}

export function formatWhatsAppPhone(phone: string, defaultCountryCode = '52'): string {
  const digits = (phone || '').replace(/\D/g, '');
  if (!digits) return '';
  const cc = (defaultCountryCode || '52').replace(/\D/g, '') || '52';
  // If already includes country code (11-15 digits)
  if (digits.length >= 11 && digits.length <= 15) {
    return digits;
  }
  // Standard 10-digit local number (e.g. Mexico, US, Colombia)
  if (digits.length === 10) {
    return `${cc}${digits}`;
  }
  return digits.length >= 7 ? `${cc}${digits}` : '';
}

export function buildWhatsAppUrl(phone: string, message: string, defaultCountryCode = '52'): string {
  const cleanPhone = formatWhatsAppPhone(phone, defaultCountryCode);
  const encoded = encodeURIComponent(message);
  return cleanPhone ? `https://wa.me/${cleanPhone}?text=${encoded}` : `https://wa.me/?text=${encoded}`;
}

export function formatSaleMethodLabel(method: import('../types/pos').PaymentMethodSale): string {
  const map: Record<import('../types/pos').PaymentMethodSale, string> = {
    efectivo: 'Efectivo',
    tarjeta: 'Tarjeta (Terminal)',
    pasarela: 'Pasarela web',
    transferencia: 'Transferencia SPEI',
    credito: 'Crédito / Abonos',
  };
  return map[method] || method;
}

export function formatAbonoMethodLabel(method: import('../types/pos').PaymentMethodAbono): string {
  const map: Record<import('../types/pos').PaymentMethodAbono, string> = {
    efectivo: 'Efectivo',
    tarjeta: 'Tarjeta',
    stripe: 'Stripe',
    mercadopago: 'Mercado Pago',
    transferencia: 'Transferencia SPEI',
  };
  return map[method] || method;
}

export function formatSaleTicketWhatsApp(
  sale: import('../types/pos').Sale,
  currency: CurrencyCode,
  rawTicket: Partial<import('../types/pos').TicketCustomization> | undefined,
  fallbackBusinessName: string
): string {
  const ticket = resolveTicketConfig(fallbackBusinessName, rawTicket);
  const lines: string[] = [];

  if (ticket.whatsappIntro.trim()) {
    lines.push(ticket.whatsappIntro.trim());
    lines.push('');
  }
  lines.push(`*${ticket.businessName}*`);
  if (ticket.headerLine.trim()) lines.push(ticket.headerLine.trim());
  if (ticket.contactPhone.trim()) lines.push(`Tel: ${ticket.contactPhone.trim()}`);
  lines.push('------------------------------');
  lines.push(`Ticket: *${sale.folio}*`);
  lines.push(`Fecha: ${formatShortDate(sale.createdAt)}`);
  if (ticket.showCustomer) lines.push(`Cliente: ${sale.customerName}`);
  if (ticket.showCashier) lines.push(`Cajero: ${sale.cashierName}`);
  lines.push('------------------------------');

  if (ticket.showItemsBreakdown) {
    if (sale.items && sale.items.length > 0) {
      for (const item of sale.items) {
        lines.push(`${item.quantity}x ${item.name} — ${formatCurrency(item.lineTotal, currency)}`);
      }
    } else if (sale.itemsSummary) {
      lines.push(sale.itemsSummary);
    }
    lines.push('------------------------------');
  }

  if (ticket.showTaxBreakdown) {
    lines.push(`Subtotal: ${formatCurrency(sale.subtotal, currency)}`);
    if (sale.discount > 0) {
      lines.push(`Descuento: -${formatCurrency(sale.discount, currency)}`);
    }
    if (sale.tax > 0) {
      lines.push(`IVA: ${formatCurrency(sale.tax, currency)}`);
    }
  }
  lines.push(`*TOTAL: ${formatCurrency(sale.total, currency)}*`);

  if (ticket.showPaymentMethod) {
    lines.push(`Método: ${formatSaleMethodLabel(sale.paymentMethod)}`);
    if (sale.paymentMethod === 'efectivo' && sale.amountPaid !== undefined) {
      lines.push(`Recibido: ${formatCurrency(sale.amountPaid, currency)}`);
      if ((sale.changeDue ?? 0) > 0) {
        lines.push(`Cambio: ${formatCurrency(sale.changeDue ?? 0, currency)}`);
      }
    }
  }

  if (ticket.showThankYou && ticket.footerMessage.trim()) {
    lines.push('------------------------------');
    lines.push(ticket.footerMessage.trim());
  }

  return lines.join('\n');
}

export function formatAbonoTicketWhatsApp(
  payment: import('../types/pos').PaymentRecord,
  credit: CreditAccount,
  currency: CurrencyCode,
  rawTicket: Partial<import('../types/pos').TicketCustomization> | undefined,
  fallbackBusinessName: string
): string {
  const ticket = resolveTicketConfig(fallbackBusinessName, rawTicket);
  const previousBalance = roundMoney(credit.balance + payment.amount);
  const lines: string[] = [
    `*${ticket.businessName}*`,
    ...(ticket.headerLine.trim() ? [ticket.headerLine.trim()] : []),
    '------------------------------',
    `*COMPROBANTE DE ABONO*`,
    `Referencia: ${payment.reference}`,
    `Crédito / Folio: ${credit.saleFolio}`,
    `Fecha: ${formatShortDate(payment.createdAt)}`,
    ...(ticket.showCustomer ? [`Cliente: ${payment.customerName}`] : []),
    ...(ticket.showCashier ? [`Atendió: ${payment.receivedBy}`] : []),
    '------------------------------',
    `Saldo anterior: ${formatCurrency(previousBalance, currency)}`,
    `*Abono recibido: ${formatCurrency(payment.amount, currency)}*`,
    `Método: ${formatAbonoMethodLabel(payment.method)}`,
    `*Nuevo saldo: ${formatCurrency(credit.balance, currency)}*`,
    credit.status === 'liquidado'
      ? 'Estado: CUENTA LIQUIDADA'
      : `Próximo pago: ${formatShortDate(credit.nextDueDate)} (${formatCurrency(credit.installmentAmount, currency)})`,
  ];

  if (ticket.showThankYou && ticket.footerMessage.trim()) {
    lines.push('------------------------------');
    lines.push(ticket.footerMessage.trim());
  }

  return lines.join('\n');
}

export function formatCreditReminderWhatsApp(
  credit: CreditAccount,
  currency: CurrencyCode,
  rawTicket: Partial<import('../types/pos').TicketCustomization> | undefined,
  fallbackBusinessName: string,
  paymentLink?: string
): string {
  const ticket = resolveTicketConfig(fallbackBusinessName, rawTicket);
  const lines: string[] = [
    `Hola ${credit.customerName}, te saludamos de *${ticket.businessName}*.`,
    '',
    `Te compartimos el estado de tu crédito *${credit.saleFolio}*:`,
    `• Saldo pendiente: *${formatCurrency(credit.balance, currency)}*`,
    `• Abono sugerido: ${formatCurrency(credit.installmentAmount, currency)} (${credit.frequency})`,
    `• Próxima fecha: ${formatShortDate(credit.nextDueDate)}`,
    ...(credit.status === 'vencido' ? ['• Nota: Esta cuenta presenta un pago vencido.'] : []),
  ];
  if (paymentLink && paymentLink.trim()) {
    lines.push('');
    lines.push(`Puedes abonar en línea aquí: ${paymentLink.trim()}`);
  }
  if (ticket.contactPhone.trim()) {
    lines.push('');
    lines.push(`Dudas o comprobantes: ${ticket.contactPhone.trim()}`);
  }
  return lines.join('\n');
}

export function getBusinessInitials(name: string): string {
  const words = (name || 'KP')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length >= 2) {
    return `${words[0][0]}${words[1][0]}`.toUpperCase();
  }
  return (words[0] || 'KP').slice(0, 2).toUpperCase();
}

export type AdminLicenseFilter = 'all' | 'active' | 'expiring' | 'blocked';

export interface AdminLicenseStats {
  total: number;
  active: number;
  expiringSoon: number;
  suspended: number;
  expired: number;
  blocked: number;
  activeSeats: number;
  mrrByCurrency: Partial<Record<CurrencyCode, number>>;
}

export function computeAdminLicenseStats(
  tenants: Tenant[],
  now: Date = new Date()
): AdminLicenseStats {
  let active = 0;
  let expiringSoon = 0;
  let suspended = 0;
  let expired = 0;
  let activeSeats = 0;
  const mrrByCurrency: Partial<Record<CurrencyCode, number>> = {};

  for (const t of tenants) {
    const ev = evaluateLicenseStatus(t, now);
    if (ev.usable) {
      active += 1;
      activeSeats += Math.max(1, Number(t.maxUsers) || 0);
      if (ev.daysLeft !== null && ev.daysLeft <= 7) {
        expiringSoon += 1;
      }
      const fee = Math.max(0, Number(t.monthlyFee) || 0);
      mrrByCurrency[t.currency] = roundMoney((mrrByCurrency[t.currency] || 0) + fee);
    } else if (ev.reason === 'suspended') {
      suspended += 1;
    } else {
      expired += 1;
    }
  }

  return {
    total: tenants.length,
    active,
    expiringSoon,
    suspended,
    expired,
    blocked: suspended + expired,
    activeSeats,
    mrrByCurrency,
  };
}

export function filterTenantsForAdmin(
  tenants: Tenant[],
  search: string,
  filter: AdminLicenseFilter,
  now: Date = new Date()
): Tenant[] {
  const q = search.trim().toLowerCase();
  return tenants
    .filter((t) => {
      const ev = evaluateLicenseStatus(t, now);
      if (filter === 'active' && !ev.usable) return false;
      if (filter === 'expiring' && !(ev.usable && ev.daysLeft !== null && ev.daysLeft <= 7)) {
        return false;
      }
      if (filter === 'blocked' && ev.usable) return false;
      if (!q) return true;
      return (
        t.businessName.toLowerCase().includes(q) ||
        t.ownerEmail.toLowerCase().includes(q) ||
        t.licenseKey.toLowerCase().includes(q) ||
        (t.notes || '').toLowerCase().includes(q)
      );
    })
    .sort((a, b) => {
      const timeA = new Date(a.updatedAt || a.createdAt).getTime() || 0;
      const timeB = new Date(b.updatedAt || b.createdAt).getTime() || 0;
      return timeB - timeA;
    });
}

export function formatLicenseDeliveryWhatsApp(
  tenant: Tenant,
  posUrl?: string
): string {
  const planText =
    tenant.plan === 'vitalicio'
      ? 'Vitalicio (sin vencimiento)'
      : tenant.plan === 'anual'
      ? `Anual (vence ${formatShortDate(tenant.expiresAt)})`
      : `Mensual (vence ${formatShortDate(tenant.expiresAt)})`;
  const lines = [
    '*Licencia KajaPOS*',
    `Negocio: *${tenant.businessName}*`,
    `Clave de acceso: *${tenant.licenseKey}*`,
    `Plan: ${planText}`,
    `Usuarios permitidos: ${tenant.maxUsers}`,
    `Cuota: ${formatCurrency(tenant.monthlyFee, tenant.currency)}`,
    `Correo titular: ${tenant.ownerEmail}`,
  ];
  if (posUrl && posUrl.trim()) {
    lines.push('');
    lines.push(`Ingresa a tu caja aquí: ${posUrl.trim()}`);
  }
  lines.push('');
  lines.push('Conserva esta clave para activar o recuperar tu acceso.');
  return lines.join('\n');
}

export function formatLicenseExpiryReminderWhatsApp(
  tenant: Tenant,
  now: Date = new Date()
): string {
  const ev = evaluateLicenseStatus(tenant, now);
  const statusLine = !ev.usable
    ? ev.reason === 'suspended'
      ? 'Actualmente tu licencia se encuentra cerrada temporalmente.'
      : 'Tu licencia se encuentra vencida.'
    : `Tu licencia vence en ${ev.daysLeft ?? 0} día(s) (${formatShortDate(tenant.expiresAt)}).`;

  return [
    `Hola, te escribimos de *KajaPOS* respecto a *${tenant.businessName}*.`,
    '',
    statusLine,
    `Clave: ${tenant.licenseKey}`,
    `Renovación: ${formatCurrency(tenant.monthlyFee, tenant.currency)} (${tenant.plan})`,
    '',
    'Avísanos cuando realices tu renovación para mantener tu punto de venta activo.',
  ].join('\n');
}

function escapeCsvCell(value: string | number | undefined): string {
  const str = String(value ?? '');
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildLicensesCsv(tenants: Tenant[], now: Date = new Date()): string {
  const header = [
    'ID',
    'Negocio',
    'Titular',
    'Clave',
    'Estado',
    'Plan',
    'Moneda',
    'Cuota',
    'MaxUsuarios',
    'Vencimiento',
    'Notas',
  ].join(',');
  const rows = tenants.map((t) => {
    const ev = evaluateLicenseStatus(t, now);
    return [
      escapeCsvCell(t.id),
      escapeCsvCell(t.businessName),
      escapeCsvCell(t.ownerEmail),
      escapeCsvCell(t.licenseKey),
      escapeCsvCell(ev.label),
      escapeCsvCell(t.plan),
      escapeCsvCell(t.currency),
      escapeCsvCell(t.monthlyFee),
      escapeCsvCell(t.maxUsers),
      escapeCsvCell(t.plan === 'vitalicio' ? 'Vitalicio' : t.expiresAt),
      escapeCsvCell(t.notes || ''),
    ].join(',');
  });
  return [header, ...rows].join('\n');
}

export function buildPublicCatalogSnapshot(
  tenant: Pick<Tenant, 'id' | 'businessName' | 'currency' | 'status'>,
  products: import('../types/pos').Product[],
  settings?: Partial<import('../types/pos').PaymentSettings>
): import('../types/pos').PublicCatalog {
  const ticket = resolveTicketConfig(tenant.businessName, settings?.ticket);
  const publicProducts: import('../types/pos').PublicCatalogProduct[] = products
    .filter((p) => p.active !== false)
    .slice(0, 150)
    .map((p) => ({
      id: p.id,
      name: p.name.slice(0, 100),
      sku: (p.sku || '').slice(0, 40),
      category: (p.category || 'General').slice(0, 40),
      price: roundMoney(Math.max(0, Number(p.price) || 0)),
      stock: Math.max(0, Math.floor(Number(p.stock) || 0)),
      ...(p.imageUrl ? { imageUrl: p.imageUrl.slice(0, 300) } : {}),
    }));

  return {
    id: tenant.id,
    businessName: ticket.businessName,
    tagline: (ticket.headerLine || 'Catálogo en línea · Pedidos directos por WhatsApp').slice(0, 200),
    contactPhone: (ticket.contactPhone || '').slice(0, 30),
    whatsappCountryCode: ticket.whatsappCountryCode || '52',
    currency: tenant.currency,
    ...(settings?.enableMercadoPago && settings?.mercadoPagoLink?.trim()
      ? { mercadoPagoLink: settings.mercadoPagoLink.trim().slice(0, 240) }
      : {}),
    enabled: tenant.status === 'active',
    products: publicProducts,
    updatedAt: new Date().toISOString(),
  };
}

export function buildCatalogShareUrl(baseOrigin: string, basePath: string, tenantId: string): string {
  const cleanOrigin = baseOrigin.replace(/\/+$/, '');
  const cleanPath = basePath.replace(/\/(index\.html|admin\.html|catalogo\.html)?$/, '').replace(/\/+$/, '');
  const prefix = cleanPath ? `${cleanOrigin}${cleanPath}` : cleanOrigin;
  return `${prefix}/catalogo.html?negocio=${encodeURIComponent(tenantId)}`;
}

export function formatCatalogOrderWhatsApp(
  catalog: Pick<import('../types/pos').PublicCatalog, 'businessName' | 'currency' | 'mercadoPagoLink'>,
  items: { product: import('../types/pos').PublicCatalogProduct; quantity: number }[],
  customerName: string,
  deliveryNote: string
): string {
  const lines: string[] = [
    `Hola *${catalog.businessName}*, me gustaría hacer el siguiente pedido desde tu catálogo en línea:`,
    '',
  ];
  let total = 0;
  for (const item of items) {
    const lineTotal = roundMoney(item.product.price * item.quantity);
    total = roundMoney(total + lineTotal);
    lines.push(`• ${item.quantity}x ${item.product.name} (${formatCurrency(lineTotal, catalog.currency)})`);
  }
  lines.push('');
  lines.push(`*Total estimado: ${formatCurrency(total, catalog.currency)}*`);
  if (customerName.trim()) lines.push(`Nombre: ${customerName.trim()}`);
  if (deliveryNote.trim()) lines.push(`Entrega / nota: ${deliveryNote.trim()}`);
  if (catalog.mercadoPagoLink) {
    lines.push('');
    lines.push(`(Vi que aceptan pago en línea en tu tienda)`);
  }
  return lines.join('\n');
}

export function formatCatalogProductInquiryWhatsApp(
  catalog: Pick<import('../types/pos').PublicCatalog, 'businessName' | 'currency'>,
  product: import('../types/pos').PublicCatalogProduct
): string {
  return [
    `Hola *${catalog.businessName}*, vi este producto en tu catálogo:`,
    `*${product.name}* (${product.sku}) — ${formatCurrency(product.price, catalog.currency)}`,
    '¿Me confirmas disponibilidad?',
  ].join('\n');
}

export function buildFacebookCatalogCsv(
  catalog: import('../types/pos').PublicCatalog,
  catalogUrl: string,
  originUrl: string
): string {
  // Meta Commerce Manager required columns
  const header = [
    'id',
    'title',
    'description',
    'availability',
    'condition',
    'price',
    'link',
    'image_link',
    'brand',
  ].join(',');

  const cleanOrigin = originUrl.replace(/\/+$/, '');
  const rows = catalog.products.map((p) => {
    const availability = p.stock > 0 ? 'in stock' : 'out of stock';
    const price = `${p.price.toFixed(2)} ${catalog.currency}`;
    const desc = `${p.name} · Categoría: ${p.category} · SKU: ${p.sku}. Disponible en ${catalog.businessName}.`;
    const imageLink = p.imageUrl
      ? p.imageUrl.startsWith('http')
        ? p.imageUrl
        : `${cleanOrigin}${p.imageUrl.startsWith('/') ? '' : '/'}${p.imageUrl}`
      : `${cleanOrigin}/og-catalogo.jpg`;
    const productLink = `${catalogUrl}#producto-${encodeURIComponent(p.id)}`;

    return [
      escapeCsvCell(p.sku || p.id),
      escapeCsvCell(p.name),
      escapeCsvCell(desc),
      escapeCsvCell(availability),
      escapeCsvCell('new'),
      escapeCsvCell(price),
      escapeCsvCell(productLink),
      escapeCsvCell(imageLink),
      escapeCsvCell(catalog.businessName),
    ].join(',');
  });

  return [header, ...rows].join('\n');
}


