import type {
  BrandingCornerStyle,
  BrandingHeaderStyle,
  BrandingSidebarStyle,
  CartItem,
  CartTotals,
  CreditAccount,
  CreditFrequency,
  CurrencyCode,
  Installment,
  LicenseEvaluation,
  PosBranding,
  Product,
  ProductTaxMode,
  ShippingStatus,
  ShippingStatusEvent,
  Tenant,
} from '../types/pos';

export const SUPER_ADMIN_EMAIL = 'codemastermx20@gmail.com';
export const SUPER_ADMIN_EMAILS = [
  'codemastermx20@gmail.com',
  'will.alvarez.wa01@gmail.com',
] as const;

export function isSuperAdminEmail(email?: string | null): boolean {
  if (!email) return false;
  const normalized = email.trim().toLowerCase();
  return SUPER_ADMIN_EMAILS.some((entry) => entry.toLowerCase() === normalized);
}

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

export function resolveProductTax(
  product: Pick<Product, 'taxMode' | 'taxRate'>,
  defaultTaxRatePercent: number
): { mode: ProductTaxMode; ratePercent: number } {
  const mode: ProductTaxMode =
    product.taxMode === 'included' || product.taxMode === 'exempt' ? product.taxMode : 'excluded';
  const rawRate =
    product.taxRate !== undefined && Number.isFinite(product.taxRate)
      ? product.taxRate
      : defaultTaxRatePercent;
  const ratePercent = mode === 'exempt' ? 0 : Math.max(0, Math.min(rawRate, 50));
  return { mode, ratePercent };
}

export function formatProductTaxBadge(
  product: Pick<Product, 'taxMode' | 'taxRate'>,
  defaultTaxRatePercent: number
): string {
  const { mode, ratePercent } = resolveProductTax(product, defaultTaxRatePercent);
  if (mode === 'exempt' || ratePercent <= 0) return 'Sin IVA';
  const rateStr = Number.isInteger(ratePercent) ? String(ratePercent) : ratePercent.toFixed(1);
  return mode === 'included' ? `IVA incl. ${rateStr}%` : `+IVA ${rateStr}%`;
}

export function getEffectiveProductStock(product: Product, allProducts: Product[]): number {
  if (!product.isKit || !product.kitItems || product.kitItems.length === 0) {
    return Math.max(0, Math.floor(Number(product.stock) || 0));
  }
  let minKits = Infinity;
  for (const item of product.kitItems) {
    const qtyNeeded = Math.max(1, Math.floor(Number(item.quantity) || 1));
    const child = allProducts.find((p) => p.id === item.productId && !p.isKit);
    if (!child) return 0;
    const avail = Math.floor(Math.max(0, Number(child.stock) || 0) / qtyNeeded);
    if (avail < minKits) minKits = avail;
  }
  return Number.isFinite(minKits) ? Math.max(0, minKits) : 0;
}

export function getEffectiveProductCost(product: Product, allProducts: Product[]): number {
  if (!product.isKit || !product.kitItems || product.kitItems.length === 0) {
    return roundMoney(Math.max(0, Number(product.cost) || 0));
  }
  let totalCost = 0;
  for (const item of product.kitItems) {
    const qty = Math.max(1, Math.floor(Number(item.quantity) || 1));
    const child = allProducts.find((p) => p.id === item.productId);
    if (child) totalCost += child.cost * qty;
  }
  return roundMoney(totalCost);
}

export function getKitIndividualPriceSum(kitItems: Product['kitItems'], allProducts: Product[]): number {
  if (!kitItems || kitItems.length === 0) return 0;
  let total = 0;
  for (const item of kitItems) {
    const qty = Math.max(1, Math.floor(Number(item.quantity) || 1));
    const child = allProducts.find((p) => p.id === item.productId);
    if (child) total += child.price * qty;
  }
  return roundMoney(total);
}

export function formatKitSummary(product: Pick<Product, 'isKit' | 'kitItems'>): string {
  if (!product.isKit || !product.kitItems || product.kitItems.length === 0) return '';
  return product.kitItems.map((i) => `${i.quantity}× ${i.name}`).join(' + ');
}

export function isProductOfferActive(
  product: Pick<Product, 'price' | 'offerEnabled' | 'offerPrice'>
): boolean {
  if (!product.offerEnabled) return false;
  const regular = Number(product.price);
  const offer = Number(product.offerPrice);
  if (!Number.isFinite(regular) || !Number.isFinite(offer)) return false;
  return offer > 0 && offer < regular;
}

export function getEffectiveUnitPrice(
  product: Pick<Product, 'price' | 'offerEnabled' | 'offerPrice'>
): number {
  if (isProductOfferActive(product)) {
    return roundMoney(Number(product.offerPrice));
  }
  return roundMoney(Math.max(0, Number(product.price) || 0));
}

export function getOfferDiscountPercent(
  product: Pick<Product, 'price' | 'offerEnabled' | 'offerPrice'>
): number {
  if (!isProductOfferActive(product)) return 0;
  const regular = Number(product.price);
  const offer = Number(product.offerPrice);
  if (regular <= 0) return 0;
  return Math.max(1, Math.min(99, Math.round(((regular - offer) / regular) * 100)));
}

export function calculateCartTotals(
  items: CartItem[],
  discountAmount: number,
  taxEnabled: boolean,
  taxRatePercent: number
): CartTotals {
  const subtotal = roundMoney(
    items.reduce((sum, item) => sum + getEffectiveUnitPrice(item.product) * item.quantity, 0)
  );
  const clampedDiscount = roundMoney(Math.max(0, Math.min(discountAmount || 0, subtotal)));
  const netAfterDiscount = roundMoney(Math.max(0, subtotal - clampedDiscount));
  const itemCount = items.reduce((sum, item) => sum + item.quantity, 0);

  let remainingDiscount = clampedDiscount;
  let taxableBase = 0;
  let taxAdded = 0;
  let taxIncluded = 0;

  items.forEach((item, idx) => {
    const lineGross = roundMoney(getEffectiveUnitPrice(item.product) * item.quantity);
    let lineDiscount = 0;
    if (subtotal > 0 && clampedDiscount > 0) {
      if (idx === items.length - 1) {
        lineDiscount = roundMoney(Math.min(remainingDiscount, lineGross));
      } else {
        lineDiscount = roundMoney((lineGross / subtotal) * clampedDiscount);
        lineDiscount = Math.min(lineDiscount, remainingDiscount, lineGross);
      }
      remainingDiscount = roundMoney(Math.max(0, remainingDiscount - lineDiscount));
    }

    const lineAmount = roundMoney(Math.max(0, lineGross - lineDiscount));
    const { mode, ratePercent } = resolveProductTax(item.product, taxRatePercent);
    const rate = taxEnabled ? ratePercent / 100 : 0;

    if (mode === 'exempt' || rate <= 0) {
      taxableBase += lineAmount;
    } else if (mode === 'included') {
      const base = roundMoney(lineAmount / (1 + rate));
      const embedded = roundMoney(lineAmount - base);
      taxableBase += base;
      taxIncluded += embedded;
    } else {
      const added = roundMoney(lineAmount * rate);
      taxableBase += lineAmount;
      taxAdded += added;
    }
  });

  taxableBase = roundMoney(taxableBase);
  taxAdded = roundMoney(taxAdded);
  taxIncluded = roundMoney(taxIncluded);
  const tax = roundMoney(taxAdded + taxIncluded);
  const total = roundMoney(netAfterDiscount + taxAdded);

  return {
    subtotal,
    discount: clampedDiscount,
    taxableBase,
    tax,
    taxAdded,
    taxIncluded,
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
        const hasOffer =
          item.originalUnitPrice !== undefined && item.originalUnitPrice > item.unitPrice;
        const offerSuffix = hasOffer
          ? ` (${item.offerLabel || 'Oferta'} · antes ${formatCurrency(item.originalUnitPrice!, currency)})`
          : '';
        lines.push(`${item.quantity}x ${item.name}${offerSuffix} — ${formatCurrency(item.lineTotal, currency)}`);
        if (item.description?.trim()) {
          lines.push(`   _${item.description.trim().slice(0, 180)}_`);
        }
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

  if (sale.fulfillmentType === 'pedido') {
    const statusMeta = getShippingStatusMeta(sale.shippingStatus);
    lines.push('------------------------------');
    lines.push(`Modalidad: *Por pedido / Envío*`);
    lines.push(`Estado envío: *${statusMeta.label}*`);
    if (sale.shippingCarrier?.trim()) lines.push(`Paquetería: ${sale.shippingCarrier.trim()}`);
    if (sale.trackingNumber?.trim()) lines.push(`Guía: ${sale.trackingNumber.trim()}`);
    if (sale.estimatedDelivery?.trim()) lines.push(`Entrega est.: ${sale.estimatedDelivery.trim()}`);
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
        (t.clientUsername || '').toLowerCase().includes(q) ||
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

export function suggestClientUsername(businessName: string): string {
  return businessName
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')
    .slice(0, 24);
}

export function getTenantClientUsername(
  tenant: Pick<Tenant, 'clientUsername' | 'businessName' | 'id'>
): string {
  if (tenant.clientUsername && normalizeUsername(tenant.clientUsername)) {
    return normalizeUsername(tenant.clientUsername);
  }
  const fromName = suggestClientUsername(tenant.businessName);
  return fromName || normalizeUsername(tenant.id) || 'cliente';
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
  const clientUser = getTenantClientUsername(tenant);
  const lines = [
    '*Acceso KajaPOS*',
    `Negocio: *${tenant.businessName}*`,
    `Usuario Admin: *@${clientUser}*`,
    `Código de acceso: *${tenant.licenseKey}*`,
    `Plan: ${planText}`,
    `Usuarios incluidos: 1 Admin + ${Math.max(0, tenant.maxUsers - 1)} cajeros`,
    `Cuota: ${formatCurrency(tenant.monthlyFee, tenant.currency)}`,
    `Correo titular: ${tenant.ownerEmail}`,
  ];
  if (posUrl && posUrl.trim()) {
    lines.push('');
    lines.push(`Ingresa a tu caja aquí: ${posUrl.trim()}`);
  }
  lines.push('');
  lines.push('Entra primero con tu usuario y luego ingresa tu código de acceso. Tu sesión quedará iniciada en el dispositivo.');
  return lines.join('\n');
}

export function formatLicenseExpiryReminderWhatsApp(
  tenant: Tenant,
  now: Date = new Date()
): string {
  const ev = evaluateLicenseStatus(tenant, now);
  const statusLine = !ev.usable
    ? ev.reason === 'suspended'
      ? 'Actualmente tu cuenta se encuentra pausada temporalmente.'
      : 'Tu suscripción se encuentra vencida.'
    : `Tu suscripción vence en ${ev.daysLeft ?? 0} día(s) (${formatShortDate(tenant.expiresAt)}).`;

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
    'UsuarioAcceso',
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
      escapeCsvCell(getTenantClientUsername(t)),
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

export const BRAND_THEME_PRESETS: {
  id: string;
  label: string;
  primaryColor: string;
  accentColor: string;
}[] = [
  { id: 'emerald', label: 'Esmeralda', primaryColor: '#0F766E', accentColor: '#0D9488' },
  { id: 'indigo', label: 'Azul Índigo', primaryColor: '#1D4ED8', accentColor: '#2563EB' },
  { id: 'terracotta', label: 'Terracota', primaryColor: '#C2410C', accentColor: '#EA580C' },
  { id: 'violet', label: 'Morado', primaryColor: '#6D28D9', accentColor: '#7C3AED' },
  { id: 'slate', label: 'Grafito', primaryColor: '#111827', accentColor: '#334155' },
  { id: 'wine', label: 'Vino', primaryColor: '#9F1239', accentColor: '#BE123C' },
];

export function sanitizeHexColor(hex?: string, fallback = '#0F766E'): string {
  const clean = (hex || '').trim();
  if (/^#[0-9a-fA-F]{6}$/.test(clean)) return clean.toUpperCase();
  if (/^#[0-9a-fA-F]{3}$/.test(clean)) {
    const [, r, g, b] = clean;
    return `#${r}${r}${g}${g}${b}${b}`.toUpperCase();
  }
  return fallback;
}

function parseHexRgb(hex: string): [number, number, number] {
  const safe = sanitizeHexColor(hex);
  const r = parseInt(safe.slice(1, 3), 16);
  const g = parseInt(safe.slice(3, 5), 16);
  const b = parseInt(safe.slice(5, 7), 16);
  return [r, g, b];
}

export function getContrastTextColor(hex: string): '#111827' | '#FFFFFF' {
  const [r, g, b] = parseHexRgb(hex);
  const toLinear = (c: number) => {
    const v = c / 255;
    return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  };
  const lum = 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
  return lum > 0.36 ? '#111827' : '#FFFFFF';
}

export function hexToRgba(hex: string, alpha: number): string {
  const [r, g, b] = parseHexRgb(hex);
  const a = Math.min(1, Math.max(0, alpha));
  return `rgba(${r}, ${g}, ${b}, ${a})`;
}

export function darkenHex(hex: string, amount = 0.14): string {
  const [r, g, b] = parseHexRgb(hex);
  const factor = Math.max(0, Math.min(1, 1 - amount));
  const toHex = (n: number) => Math.round(n * factor).toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`.toUpperCase();
}

export function getDefaultBrandingConfig(businessName: string): PosBranding {
  return {
    brandName: (businessName || 'Mi Negocio').trim(),
    tagline: 'Catálogo en línea y atención directa por WhatsApp',
    logoUrl: undefined,
    primaryColor: '#0F766E',
    accentColor: '#0D9488',
    headerStyle: 'light',
    sidebarStyle: 'light',
    cornerStyle: 'medium',
    density: 'comfortable',
    showLogoInPos: true,
    showLogoInCatalog: true,
    showLogoInTicket: true,
    welcomeMessage: '',
    socialInstagram: '',
    socialFacebook: '',
  };
}

export function resolveBrandingConfig(
  businessName: string,
  partial?: Partial<PosBranding>,
  ticketFallback?: Partial<import('../types/pos').TicketCustomization>
): PosBranding {
  const base = getDefaultBrandingConfig(businessName);
  const fallbackName = (ticketFallback?.businessName || businessName || base.brandName || 'Mi Negocio').trim();
  if (!partial) {
    return {
      ...base,
      brandName: fallbackName,
      tagline: (ticketFallback?.headerLine || base.tagline || '').trim().slice(0, 160),
    };
  }
  const primaryColor = sanitizeHexColor(partial.primaryColor, base.primaryColor);
  const accentColor = sanitizeHexColor(partial.accentColor, darkenHex(primaryColor, -0.05));
  const headerStyle: BrandingHeaderStyle =
    partial.headerStyle === 'dark' || partial.headerStyle === 'brand' ? partial.headerStyle : 'light';
  const sidebarStyle: BrandingSidebarStyle =
    partial.sidebarStyle === 'dark' || partial.sidebarStyle === 'tinted' ? partial.sidebarStyle : 'light';
  const cornerStyle: BrandingCornerStyle =
    partial.cornerStyle === 'sharp' || partial.cornerStyle === 'soft' ? partial.cornerStyle : 'medium';

  return {
    ...base,
    ...partial,
    brandName: (partial.brandName ?? fallbackName).trim() || fallbackName,
    tagline: (partial.tagline ?? ticketFallback?.headerLine ?? base.tagline ?? '').trim().slice(0, 160),
    logoUrl: partial.logoUrl?.trim() ? partial.logoUrl.trim().slice(0, 80000) : undefined,
    primaryColor,
    accentColor,
    headerStyle,
    sidebarStyle,
    cornerStyle,
    density: partial.density === 'compact' ? 'compact' : 'comfortable',
    showLogoInPos: partial.showLogoInPos !== false,
    showLogoInCatalog: partial.showLogoInCatalog !== false,
    showLogoInTicket: partial.showLogoInTicket !== false,
    welcomeMessage: (partial.welcomeMessage || '').trim().slice(0, 180),
    socialInstagram: (partial.socialInstagram || '').trim().slice(0, 120),
    socialFacebook: (partial.socialFacebook || '').trim().slice(0, 160),
  };
}

export function buildBrandCssVars(branding: PosBranding): Record<string, string> {
  const primary = sanitizeHexColor(branding.primaryColor);
  const accent = sanitizeHexColor(branding.accentColor, primary);
  return {
    '--brand-primary': primary,
    '--brand-primary-hover': darkenHex(primary, 0.14),
    '--brand-primary-text': getContrastTextColor(primary),
    '--brand-accent': accent,
    '--brand-soft': hexToRgba(primary, 0.09),
    '--brand-soft-border': hexToRgba(primary, 0.28),
  };
}

export function getBrandCornerClasses(cornerStyle?: BrandingCornerStyle): {
  card: string;
  control: string;
  badge: string;
} {
  if (cornerStyle === 'sharp') {
    return { card: 'rounded-md', control: 'rounded', badge: 'rounded-sm' };
  }
  if (cornerStyle === 'soft') {
    return { card: 'rounded-2xl', control: 'rounded-xl', badge: 'rounded-lg' };
  }
  return { card: 'rounded-xl', control: 'rounded-lg', badge: 'rounded-md' };
}

export const MAX_PRODUCT_IMAGES = 5;

export function getProductImages(
  product: Pick<import('../types/pos').Product, 'imageUrl' | 'images'> | Pick<import('../types/pos').PublicCatalogProduct, 'imageUrl' | 'images'>
): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  const candidates = [
    ...(Array.isArray(product.images) ? product.images : []),
    ...(product.imageUrl ? [product.imageUrl] : []),
  ];
  for (const raw of candidates) {
    const clean = typeof raw === 'string' ? raw.trim() : '';
    if (!clean || seen.has(clean)) continue;
    seen.add(clean);
    out.push(clean);
    if (out.length >= MAX_PRODUCT_IMAGES) break;
  }
  return out;
}

export function buildPublicCatalogSnapshot(
  tenant: Pick<Tenant, 'id' | 'businessName' | 'currency' | 'status'>,
  products: import('../types/pos').Product[],
  settings?: Partial<import('../types/pos').PaymentSettings>
): import('../types/pos').PublicCatalog {
  const ticket = resolveTicketConfig(tenant.businessName, settings?.ticket);
  const branding = resolveBrandingConfig(tenant.businessName, settings?.branding, settings?.ticket);
  let imageBudgetBytes = 650000;
  const activeProducts = products.filter((p) => p.active !== false).slice(0, 150);

  const allocateImage = (raw: string): string | undefined => {
    if (!raw) return undefined;
    if (raw.startsWith('data:image/')) {
      if (raw.length <= 65000 && imageBudgetBytes >= raw.length) {
        imageBudgetBytes -= raw.length;
        return raw;
      }
      return undefined;
    }
    return raw.slice(0, 500);
  };

  // Pass 1: allocate at least one main image per product so gallery images don't starve later items
  const collectedImages: string[][] = activeProducts.map((p) => {
    const all = getProductImages(p);
    if (all.length === 0) return [];
    const primary = allocateImage(all[0]);
    return primary ? [primary] : [];
  });

  // Pass 2: allocate secondary gallery photos while doc budget remains
  activeProducts.forEach((p, idx) => {
    const all = getProductImages(p);
    for (let i = 1; i < all.length; i++) {
      const extra = allocateImage(all[i]);
      if (extra) collectedImages[idx].push(extra);
    }
  });

  const publicProducts: import('../types/pos').PublicCatalogProduct[] = activeProducts.map((p, idx) => {
    const imgs = collectedImages[idx];
    const desc = p.description?.trim().slice(0, 600);
    const hasOffer = isProductOfferActive(p);
    const cleanOfferLabel = p.offerLabel?.trim().slice(0, 40);
    return {
      id: p.id,
      name: p.name.slice(0, 100),
      sku: (p.sku || '').slice(0, 40),
      category: (p.category || 'General').slice(0, 40),
      price: roundMoney(Math.max(0, Number(p.price) || 0)),
      stock: getEffectiveProductStock(p, products),
      ...(imgs[0] ? { imageUrl: imgs[0] } : {}),
      ...(imgs.length > 0 ? { images: imgs } : {}),
      ...(desc ? { description: desc } : {}),
      ...(p.taxMode ? { taxMode: p.taxMode } : {}),
      ...(p.taxRate !== undefined ? { taxRate: p.taxRate } : {}),
      ...(hasOffer
        ? {
            offerEnabled: true,
            offerPrice: roundMoney(Number(p.offerPrice)),
            ...(cleanOfferLabel ? { offerLabel: cleanOfferLabel } : {}),
          }
        : {}),
      ...(p.isBackorder ? { isBackorder: true } : {}),
      ...(p.isBackorder && p.leadTime?.trim() ? { leadTime: p.leadTime.trim().slice(0, 60) } : {}),
    };
  });

  const safeLogoUrl =
    branding.showLogoInCatalog && branding.logoUrl && branding.logoUrl.length <= 80000
      ? branding.logoUrl
      : undefined;

  const hasTransferEnabled = Boolean(settings?.enableTransfer);
  const cleanTransferBank = settings?.bankName?.trim().slice(0, 60);
  const cleanTransferAccount = settings?.bankAccount?.trim().slice(0, 40);
  const cleanTransferBeneficiary = settings?.beneficiary?.trim().slice(0, 100);

  return {
    id: tenant.id,
    businessName: (branding.brandName || ticket.businessName).slice(0, 100),
    tagline: (branding.tagline || ticket.headerLine || 'Catálogo en línea · Pedidos directos por WhatsApp').slice(0, 200),
    contactPhone: (ticket.contactPhone || '').slice(0, 30),
    whatsappCountryCode: ticket.whatsappCountryCode || '52',
    currency: tenant.currency,
    ...(settings?.enableMercadoPago && settings?.mercadoPagoLink?.trim()
      ? { mercadoPagoLink: settings.mercadoPagoLink.trim().slice(0, 240) }
      : {}),
    ...(hasTransferEnabled
      ? {
          enableTransfer: true,
          ...(cleanTransferBank ? { transferBank: cleanTransferBank } : {}),
          ...(cleanTransferAccount ? { transferAccount: cleanTransferAccount } : {}),
          ...(cleanTransferBeneficiary ? { transferBeneficiary: cleanTransferBeneficiary } : {}),
        }
      : {}),
    ...(safeLogoUrl ? { logoUrl: safeLogoUrl } : {}),
    primaryColor: branding.primaryColor,
    ...(branding.accentColor ? { accentColor: branding.accentColor } : {}),
    headerStyle: branding.headerStyle,
    cornerStyle: branding.cornerStyle,
    ...(branding.socialInstagram ? { socialInstagram: branding.socialInstagram } : {}),
    ...(branding.socialFacebook ? { socialFacebook: branding.socialFacebook } : {}),
    enabled: tenant.status === 'active',
    products: publicProducts,
    updatedAt: new Date().toISOString(),
  };
}

export function buildCatalogShareUrl(baseOrigin: string, basePath: string, tenantId: string): string {
  const cleanOrigin = baseOrigin.replace(/\/+$/, '');
  const cleanPath = basePath.replace(/\/(index\.html|admin\.html|catalogo\.html|demo\.html)?$/, '').replace(/\/+$/, '');
  const prefix = cleanPath ? `${cleanOrigin}${cleanPath}` : cleanOrigin;
  return `${prefix}/catalogo.html?negocio=${encodeURIComponent(tenantId)}`;
}

export function buildOrderToPosUrl(baseOrigin: string, basePath: string, tenantId: string): string {
  return `${buildCatalogShareUrl(baseOrigin, basePath, tenantId)}&modo=caja`;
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
    const unit = getEffectiveUnitPrice(item.product);
    const lineTotal = roundMoney(unit * item.quantity);
    total = roundMoney(total + lineTotal);
    const tag = isProductOfferActive(item.product) ? ` [${item.product.offerLabel || 'Oferta'}]` : '';
    lines.push(`• ${item.quantity}x ${item.product.name}${tag} (${formatCurrency(lineTotal, catalog.currency)})`);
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
  const unit = getEffectiveUnitPrice(product);
  const offerNote = isProductOfferActive(product)
    ? ` (antes ${formatCurrency(product.price, catalog.currency)})`
    : '';
  return [
    `Hola *${catalog.businessName}*, vi este producto en tu catálogo:`,
    `*${product.name}* (${product.sku}) — ${formatCurrency(unit, catalog.currency)}${offerNote}`,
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
    const availability = p.stock > 0 || p.isBackorder ? 'in stock' : 'out of stock';
    const price = `${getEffectiveUnitPrice(p).toFixed(2)} ${catalog.currency}`;
    const desc = p.description?.trim()
      ? `${p.description.trim()} · ${catalog.businessName}`
      : `${p.name} · Categoría: ${p.category} · SKU: ${p.sku}. Disponible en ${catalog.businessName}.`;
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

export function normalizeUsername(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._-]/g, '');
}

export function generateSalt(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const bytes = new Uint8Array(12);
    crypto.getRandomValues(bytes);
    return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  }
  return `${Date.now().toString(16)}${Math.random().toString(16).slice(2, 10)}`;
}

export async function hashSubUserPassword(salt: string, username: string, password: string): Promise<string> {
  const input = `${salt}:${normalizeUsername(username)}:${password}`;
  if (typeof crypto !== 'undefined' && crypto.subtle && typeof TextEncoder !== 'undefined') {
    const encoded = new TextEncoder().encode(input);
    const digest = await crypto.subtle.digest('SHA-256', encoded);
    return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
  }
  // Fallback FNV-1a hex if crypto.subtle is unavailable in an insecure context
  let h1 = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    h1 ^= input.charCodeAt(i);
    h1 = Math.imul(h1, 0x01000193);
  }
  return (h1 >>> 0).toString(16).padStart(8, '0');
}

export function normalizeCustomerPhone(raw: string): string {
  const digits = (raw || '').replace(/\D/g, '');
  if (digits.length >= 10) return digits.slice(-10);
  if (digits.length >= 7) return digits;
  return normalizeUsername(raw);
}

export async function sha256Hex(input: string): Promise<string> {
  if (typeof crypto !== 'undefined' && crypto.subtle && typeof TextEncoder !== 'undefined') {
    const encoded = new TextEncoder().encode(input);
    const digest = await crypto.subtle.digest('SHA-256', encoded);
    return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
  }
  // Deterministic 64-char hex fallback if crypto.subtle is unavailable
  let out = '';
  for (let seed = 0; seed < 8; seed++) {
    let h = 0x811c9dc5 ^ (seed * 0x9e3779b9);
    for (let i = 0; i < input.length; i++) {
      h ^= input.charCodeAt(i) + seed;
      h = Math.imul(h, 0x01000193);
    }
    out += (h >>> 0).toString(16).padStart(8, '0');
  }
  return out;
}

export async function deriveCustomerCredentialIds(
  tenantId: string,
  phone: string,
  salt: string,
  password: string
): Promise<{ cleanPhone: string; phoneHash: string; accountId: string }> {
  const cleanPhone = normalizeCustomerPhone(phone);
  const phoneHash = (await sha256Hex(`${tenantId}:phone:${cleanPhone}`)).slice(0, 40);
  const secretDigest = await sha256Hex(`${tenantId}:vault:${phoneHash}:${salt}:${password}`);
  const accountId = `cust-${secretDigest.slice(0, 44)}`;
  return { cleanPhone, phoneHash, accountId };
}

export interface ShiftSummary {
  shiftSales: import('../types/pos').Sale[];
  salesCount: number;
  cashSales: number;
  cardSales: number;
  transferSales: number;
  creditSales: number;
  totalSales: number;
  expectedCash: number;
}

export function computeShiftSummary(
  sales: import('../types/pos').Sale[],
  lastClosedAt: string | null,
  openingFloat: number
): ShiftSummary {
  const cutoff = lastClosedAt ? new Date(lastClosedAt).getTime() : 0;
  const shiftSales = sales.filter((s) => {
    if (s.status === 'cancelada') return false;
    if (!cutoff) return true;
    return new Date(s.createdAt).getTime() > cutoff;
  });

  let cashSales = 0;
  let cardSales = 0;
  let transferSales = 0;
  let creditSales = 0;
  for (const s of shiftSales) {
    if (s.paymentMethod === 'efectivo') cashSales += s.total;
    else if (s.paymentMethod === 'tarjeta' || s.paymentMethod === 'pasarela') cardSales += s.total;
    else if (s.paymentMethod === 'transferencia') transferSales += s.total;
    else if (s.paymentMethod === 'credito') creditSales += s.total;
  }

  cashSales = roundMoney(cashSales);
  cardSales = roundMoney(cardSales);
  transferSales = roundMoney(transferSales);
  creditSales = roundMoney(creditSales);
  const totalSales = roundMoney(cashSales + cardSales + transferSales + creditSales);
  const safeFloat = roundMoney(Math.max(0, Number.isFinite(openingFloat) ? openingFloat : 0));

  return {
    shiftSales,
    salesCount: shiftSales.length,
    cashSales,
    cardSales,
    transferSales,
    creditSales,
    totalSales,
    expectedCash: roundMoney(safeFloat + cashSales),
  };
}

export function formatCashClosureWhatsApp(
  closure: import('../types/pos').CashClosure,
  currency: CurrencyCode,
  businessName: string
): string {
  const diffLabel =
    closure.difference === 0
      ? 'Cuadrada exacta'
      : closure.difference > 0
      ? `Sobrante +${formatCurrency(closure.difference, currency)}`
      : `Faltante ${formatCurrency(closure.difference, currency)}`;

  return [
    `*CORTE DE CAJA — ${businessName}*`,
    `Folio: ${closure.folio}`,
    `Fecha: ${formatShortDate(closure.closedAt)}`,
    `Cerrado por: ${closure.closedByName} (@${closure.closedByUsername})`,
    '--------------------',
    `Ventas en el turno: ${closure.salesCount}`,
    `Efectivo: ${formatCurrency(closure.cashSales, currency)}`,
    `Tarjeta / Pasarela: ${formatCurrency(closure.cardSales, currency)}`,
    `Transferencia: ${formatCurrency(closure.transferSales, currency)}`,
    `Crédito: ${formatCurrency(closure.creditSales, currency)}`,
    `Total vendido: ${formatCurrency(closure.totalSales, currency)}`,
    '--------------------',
    `Fondo inicial: ${formatCurrency(closure.openingFloat, currency)}`,
    `Efectivo esperado: ${formatCurrency(closure.expectedCash, currency)}`,
    `Efectivo contado: ${formatCurrency(closure.countedCash, currency)}`,
    `Diferencia: ${diffLabel}`,
    closure.notes ? `Notas: ${closure.notes}` : '',
  ]
    .filter(Boolean)
    .join('\n');
}

export const SHIPPING_STATUS_OPTIONS: {
  id: ShippingStatus;
  label: string;
  shortLabel: string;
  toneClass: string;
  dotClass: string;
  description: string;
}[] = [
  {
    id: 'por_pedir',
    label: 'Por pedir',
    shortLabel: 'Por pedir',
    toneClass: 'bg-[#FEF3C7] text-[#92400E] border-[#FDE68A]',
    dotClass: 'bg-[#D97706]',
    description: 'Pendiente de solicitar o preparar',
  },
  {
    id: 'solicitado',
    label: 'Pedido al proveedor',
    shortLabel: 'Solicitado',
    toneClass: 'bg-[#E0F2FE] text-[#075985] border-[#BAE6FD]',
    dotClass: 'bg-[#0284C7]',
    description: 'Ya se solicitó al proveedor',
  },
  {
    id: 'en_transito',
    label: 'En tránsito',
    shortLabel: 'En tránsito',
    toneClass: 'bg-[#EDE9FE] text-[#5B21B6] border-[#DDD6FE]',
    dotClass: 'bg-[#7C3AED]',
    description: 'En camino hacia tienda o cliente',
  },
  {
    id: 'listo',
    label: 'Listo para entregar',
    shortLabel: 'Listo',
    toneClass: 'bg-[#CCFBF1] text-[#115E59] border-[#99F6E4]',
    dotClass: 'bg-[#0F766E]',
    description: 'Disponible para entrega o recolección',
  },
  {
    id: 'entregado',
    label: 'Entregado',
    shortLabel: 'Entregado',
    toneClass: 'bg-[#DCFCE7] text-[#166534] border-[#BBF7D0]',
    dotClass: 'bg-[#16A34A]',
    description: 'Pedido entregado al cliente',
  },
  {
    id: 'cancelado',
    label: 'Cancelado',
    shortLabel: 'Cancelado',
    toneClass: 'bg-[#FEE2E2] text-[#991B1B] border-[#FECACA]',
    dotClass: 'bg-[#DC2626]',
    description: 'Envío o pedido cancelado',
  },
];

export function getShippingStatusMeta(status?: ShippingStatus) {
  return (
    SHIPPING_STATUS_OPTIONS.find((opt) => opt.id === status) ||
    SHIPPING_STATUS_OPTIONS[0]
  );
}

export function formatShippingUpdateWhatsApp(
  sale: import('../types/pos').Sale,
  currency: CurrencyCode,
  businessName: string
): string {
  const meta = getShippingStatusMeta(sale.shippingStatus);
  const lines: string[] = [
    `Hola ${sale.customerName}, te actualizamos tu pedido en *${businessName}*:`,
    '',
    `Folio: *${sale.folio}*`,
    `Estado actual: *${meta.label}*`,
  ];
  if (sale.shippingCarrier?.trim()) lines.push(`Paquetería / envío: ${sale.shippingCarrier.trim()}`);
  if (sale.trackingNumber?.trim()) lines.push(`No. de guía: *${sale.trackingNumber.trim()}*`);
  if (sale.estimatedDelivery?.trim()) lines.push(`Entrega estimada: ${sale.estimatedDelivery.trim()}`);
  if (sale.itemsSummary?.trim()) lines.push(`Artículos: ${sale.itemsSummary.trim()}`);
  lines.push(`Total: ${formatCurrency(sale.total, currency)}`);
  if (sale.shippingNotes?.trim()) {
    lines.push('');
    lines.push(`Nota: ${sale.shippingNotes.trim()}`);
  }
  lines.push('');
  lines.push('Cualquier duda, quedamos al pendiente.');
  return lines.join('\n');
}

export function appendShippingStatusHistory(
  existing: ShippingStatusEvent[] | undefined,
  event: ShippingStatusEvent,
  maxItems = 20
): ShippingStatusEvent[] {
  const list = Array.isArray(existing) ? existing.slice() : [];
  const last = list[list.length - 1];
  // Avoid duplicating identical consecutive status/note/tracking snapshots
  if (
    last &&
    last.status === event.status &&
    (last.note || '') === (event.note || '') &&
    (last.trackingNumber || '') === (event.trackingNumber || '') &&
    (last.carrier || '') === (event.carrier || '')
  ) {
    return list;
  }
  const cleanEvent: ShippingStatusEvent = {
    status: event.status,
    label: event.label.slice(0, 60),
    createdAt: event.createdAt,
    ...(event.note?.trim() ? { note: event.note.trim().slice(0, 160) } : {}),
    ...(event.carrier?.trim() ? { carrier: event.carrier.trim().slice(0, 60) } : {}),
    ...(event.trackingNumber?.trim() ? { trackingNumber: event.trackingNumber.trim().slice(0, 80) } : {}),
  };
  return [...list, cleanEvent].slice(-maxItems);
}

export function formatShippingNotificationMessage(
  folio: string,
  status: ShippingStatus,
  carrier?: string,
  trackingNumber?: string
): string {
  const meta = getShippingStatusMeta(status);
  const details: string[] = [];
  if (carrier?.trim()) details.push(carrier.trim());
  if (trackingNumber?.trim()) details.push(`Guía ${trackingNumber.trim()}`);
  const suffix = details.length > 0 ? ` (${details.join(' · ')})` : '';
  return `Pedido ${folio}: ${meta.label}${suffix}`;
}

export function detectNewPendingOrders<T extends { id: string }>(
  seenIds: Set<string>,
  currentOrders: T[]
): T[] {
  return currentOrders.filter((o) => !seenIds.has(o.id));
}

export interface TrackingStatusChange {
  orderId: string;
  tenantId: string;
  folio: string;
  prevSignature: string | null;
  nextSignature: string;
  title: string;
  message: string;
}

export function buildTrackingSignature(
  tracking: Pick<
    import('../types/pos').StoreOrderTracking,
    'status' | 'shippingStatus' | 'trackingNumber'
  >
): string {
  return `${tracking.status}|${tracking.shippingStatus || ''}|${tracking.trackingNumber || ''}`;
}

export function detectTrackingStatusChanges(
  seenSignatures: Record<string, string>,
  trackings: import('../types/pos').StoreOrderTracking[]
): TrackingStatusChange[] {
  const changes: TrackingStatusChange[] = [];
  for (const t of trackings) {
    const key = `${t.tenantId}:${t.id}`;
    const prev = seenSignatures[key] ?? null;
    const next = buildTrackingSignature(t);
    if (prev !== null && prev !== next) {
      let msg = '';
      if (t.shippingStatus) {
        msg = formatShippingNotificationMessage(
          t.folio,
          t.shippingStatus,
          t.shippingCarrier,
          t.trackingNumber
        );
      } else if (t.status === 'paid') {
        msg = `Tu pedido ${t.folio} fue cobrado y confirmado en caja.`;
      } else if (t.status === 'loaded') {
        msg = `Tu pedido ${t.folio} está siendo preparado en caja.`;
      } else if (t.status === 'cancelled') {
        msg = `Tu pedido ${t.folio} fue cancelado.`;
      } else {
        msg = `Actualización en tu pedido ${t.folio}.`;
      }
      changes.push({
        orderId: t.id,
        tenantId: t.tenantId,
        folio: t.folio,
        prevSignature: prev,
        nextSignature: next,
        title: t.shippingStatus
          ? `Envío: ${getShippingStatusMeta(t.shippingStatus).label}`
          : 'Actualización de pedido',
        message: msg,
      });
    }
  }
  return changes;
}

export type KajaAppRole = 'vendedor' | 'tienda' | 'admin';

export interface KajaAppDefinition {
  id: KajaAppRole;
  name: string;
  shortName: string;
  androidPackageId: string;
  audience: string;
  description: string;
  path: string;
  url: string;
  manifestPath: string;
  iconPath: string;
  accentColor: string;
  notificationsSummary: string;
}

export function resolveAppBasePath(explicitBase?: string): string {
  const raw =
    explicitBase ??
    (typeof import.meta !== 'undefined'
      ? (import.meta as unknown as { env?: { BASE_URL?: string } }).env?.BASE_URL
      : undefined) ??
    '/';
  let clean = raw.trim() || '/';
  if (!clean.startsWith('/')) clean = `/${clean}`;
  if (!clean.endsWith('/')) clean = `${clean}/`;
  return clean;
}

export function withAppBase(subPath: string, explicitBase?: string): string {
  const base = resolveAppBasePath(explicitBase);
  const trimmed = (subPath || '').replace(/^\/+/, '');
  return trimmed ? `${base}${trimmed}` : base;
}

export function getKajaAppDefinitions(
  origin: string,
  tenantId?: string,
  explicitBase?: string
): KajaAppDefinition[] {
  const cleanOrigin = (origin || '').replace(/\/$/, '');
  const base = resolveAppBasePath(explicitBase);
  const join = (p: string) => withAppBase(p, base);
  const tiendaSub = tenantId
    ? `catalogo.html?negocio=${encodeURIComponent(tenantId)}`
    : 'catalogo.html';
  const vendedorPath = join('?app=vendedor');
  const tiendaPath = join(tiendaSub);
  const adminPath = join('admin.html');
  return [
    {
      id: 'vendedor',
      name: 'KajaPOS Negocio',
      shortName: 'KajaPOS',
      androidPackageId: 'com.kajapos.vendedor',
      audience: 'Para dueños y cajeros',
      description:
        'Publica productos, activa ofertas, cobra en caja, maneja créditos y actualiza el estado de los envíos.',
      path: vendedorPath,
      url: `${cleanOrigin}${vendedorPath}`,
      manifestPath: join('manifest.webmanifest'),
      iconPath: join('pwa-192x192.png'),
      accentColor: '#0F766E',
      notificationsSummary: 'Recibe alertas en tiempo real cuando un cliente realiza un pedido web.',
    },
    {
      id: 'tienda',
      name: 'KajaPOS Tienda',
      shortName: 'Tienda Kaja',
      androidPackageId: 'com.kajapos.tienda',
      audience: 'Para tus clientes compradores',
      description:
        'Explora tiendas y categorías, aprovecha ofertas, adjunta comprobante de transferencia y rastrea entregas.',
      path: tiendaPath,
      url: `${cleanOrigin}${tiendaPath}`,
      manifestPath: join('manifest-tienda.webmanifest'),
      iconPath: join('tienda-192x192.png'),
      accentColor: '#EA580C',
      notificationsSummary: 'Avisa al cliente cuando su pedido pasa a En tránsito, Listo o Entregado.',
    },
    {
      id: 'admin',
      name: 'KajaPOS Admin',
      shortName: 'Kaja Admin',
      androidPackageId: 'com.kajapos.admin',
      audience: 'Solo para ti (Licencias)',
      description:
        'Genera claves, renueva vencimientos, suspende o reactiva sucursales y monitorea ingresos por licencia.',
      path: adminPath,
      url: `${cleanOrigin}${adminPath}`,
      manifestPath: join('manifest-admin.webmanifest'),
      iconPath: join('admin-192x192.png'),
      accentColor: '#0F172A',
      notificationsSummary: 'Acceso privado directo protegido con tu cuenta administradora.',
    },
  ];
}

export function resolveNotificationDeepLink(
  role: KajaAppRole,
  opts?: { tenantId?: string; basePath?: string }
): string {
  const join = (p: string) => withAppBase(p, opts?.basePath);
  if (role === 'vendedor') {
    return join('?app=vendedor&pedidos=1');
  }
  if (role === 'tienda') {
    const base = join('catalogo.html?compras=1');
    return opts?.tenantId ? `${base}&negocio=${encodeURIComponent(opts.tenantId)}` : base;
  }
  return join('admin.html');
}

export const APP_APK_BASELINE_VERSION = {
  versionCode: 1,
  versionName: '1.0.0',
} as const;

export const GITHUB_APK_RELEASES_API_URL =
  'https://api.github.com/repos/willalvarezwa01-a11y/KajaPOS/releases?per_page=5';

export const DEFAULT_GITHUB_APK_URLS: Record<KajaAppRole, string> = {
  vendedor:
    'https://github.com/willalvarezwa01-a11y/KajaPOS/releases/latest/download/KajaPOS-Vendedor.apk',
  tienda:
    'https://github.com/willalvarezwa01-a11y/KajaPOS/releases/latest/download/KajaPOS-Tienda.apk',
  admin:
    'https://github.com/willalvarezwa01-a11y/KajaPOS/releases/latest/download/KajaPOS-Admin.apk',
};

export interface GitHubReleaseAssetLike {
  name?: string;
  browser_download_url?: string;
}

export interface GitHubReleasePayloadLike {
  tag_name?: string;
  name?: string;
  body?: string;
  published_at?: string;
  updated_at?: string;
  draft?: boolean;
  prerelease?: boolean;
  assets?: GitHubReleaseAssetLike[];
}

export function parseGitHubReleaseToApkManifest(
  payload: GitHubReleasePayloadLike | GitHubReleasePayloadLike[] | null | undefined
): import('../types/pos').AppReleaseManifest | null {
  if (!payload) return null;
  if (Array.isArray(payload)) {
    for (const entry of payload) {
      if (entry?.draft || entry?.prerelease) continue;
      const parsed = parseGitHubReleaseToApkManifest(entry);
      if (parsed) return parsed;
    }
    return null;
  }
  if (payload.draft) return null;
  const assets = Array.isArray(payload.assets) ? payload.assets : [];
  const findApk = (needle: string): string | undefined => {
    const match = assets.find((a) => {
      const n = (a?.name || '').toLowerCase();
      return n.endsWith('.apk') && n.includes(needle);
    });
    return match?.browser_download_url?.trim().slice(0, 300) || undefined;
  };

  const vendedorApkUrl = findApk('vendedor');
  const tiendaApkUrl = findApk('tienda');
  const adminApkUrl = findApk('admin');
  if (!vendedorApkUrl && !tiendaApkUrl && !adminApkUrl) {
    return null;
  }

  const rawTag = String(payload.tag_name || payload.name || '').trim();
  let versionCode = 0;
  const explicitBuildMatch = rawTag.match(/(?:v|build|apk-v)[^\d]*(\d{2,6})/i);
  if (explicitBuildMatch) {
    versionCode = Number(explicitBuildMatch[1]) || 0;
  }
  const semverMatch = rawTag.match(/(\d+)\.(\d+)\.(\d+)/);
  if (semverMatch) {
    const major = Number(semverMatch[1]) || 0;
    const minor = Number(semverMatch[2]) || 0;
    const patch = Number(semverMatch[3]) || 0;
    const derived = major * 10000 + minor * 100 + patch;
    if (derived > versionCode) versionCode = derived;
  }
  if (versionCode < 2) {
    // Any published release with APK assets is newer than baseline v1.0.0 (code 1)
    versionCode = 101;
  }

  const versionName = semverMatch
    ? `${semverMatch[1]}.${semverMatch[2]}.${semverMatch[3]}`
    : rawTag.replace(/^apk-v/i, '').slice(0, 32) || '1.0.1';

  return {
    versionCode: Math.min(999999, Math.max(1, Math.round(versionCode))),
    versionName: versionName.slice(0, 32),
    notes: (payload.body || 'Mejoras generales, notificaciones y compatibilidad móvil.').trim().slice(0, 600),
    ...(vendedorApkUrl ? { vendedorApkUrl } : {}),
    ...(tiendaApkUrl ? { tiendaApkUrl } : {}),
    ...(adminApkUrl ? { adminApkUrl } : {}),
    updatedAt: payload.published_at || payload.updated_at || new Date().toISOString(),
    source: 'github',
  };
}

export function pickNewerApkRelease(
  primary: import('../types/pos').AppReleaseManifest | null,
  secondary: import('../types/pos').AppReleaseManifest | null
): import('../types/pos').AppReleaseManifest | null {
  if (!primary) return secondary;
  if (!secondary) return primary;
  if (secondary.versionCode > primary.versionCode) return secondary;
  if (primary.versionCode > secondary.versionCode) return primary;
  const tPrimary = Date.parse(primary.updatedAt || '') || 0;
  const tSecondary = Date.parse(secondary.updatedAt || '') || 0;
  return tSecondary > tPrimary ? secondary : primary;
}

export function hasApkUpdateAvailable(
  installedVersionCode: number,
  remote: Pick<import('../types/pos').AppReleaseManifest, 'versionCode'> | null | undefined
): boolean {
  if (!remote) return false;
  return Number(remote.versionCode || 0) > Number(installedVersionCode || 0);
}

export function resolveApkDownloadUrlForRole(
  role: KajaAppRole,
  remote?: Pick<
    import('../types/pos').AppReleaseManifest,
    'vendedorApkUrl' | 'tiendaApkUrl' | 'adminApkUrl'
  > | null
): string {
  const custom =
    role === 'vendedor'
      ? remote?.vendedorApkUrl
      : role === 'tienda'
      ? remote?.tiendaApkUrl
      : remote?.adminApkUrl;
  return custom?.trim() || DEFAULT_GITHUB_APK_URLS[role];
}
