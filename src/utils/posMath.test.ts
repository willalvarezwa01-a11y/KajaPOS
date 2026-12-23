import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyAbonoToCredit,
  buildCatalogShareUrl,
  buildCreditSchedule,
  buildFacebookCatalogCsv,
  buildLicensesCsv,
  buildPublicCatalogSnapshot,
  buildWhatsAppUrl,
  calculateCartTotals,
  calculateCashChange,
  canPerform,
  computeAdminLicenseStats,
  evaluateLicenseStatus,
  filterTenantsForAdmin,
  formatAbonoTicketWhatsApp,
  formatCatalogOrderWhatsApp,
  formatCatalogProductInquiryWhatsApp,
  formatCreditReminderWhatsApp,
  formatLicenseDeliveryWhatsApp,
  formatLicenseExpiryReminderWhatsApp,
  formatSaleTicketWhatsApp,
  formatWhatsAppPhone,
  generateLicenseKey,
  getBusinessInitials,
  LICENSE_KEY_PATTERN,
  resolveTicketConfig,
  validateCardInput,
} from './posMath';
import type { CartItem, CreditAccount, PaymentRecord, Product, Sale, Tenant } from '../types/pos';

const sampleProduct: Product = {
  id: 'p1',
  name: 'Café Altura',
  sku: 'CAF-01',
  category: 'Bebidas',
  cost: 90,
  price: 150,
  stock: 20,
  minStock: 5,
  active: true,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
};

test('calculateCartTotals applies discount and IVA accurately', () => {
  const items: CartItem[] = [{ product: sampleProduct, quantity: 2 }]; // 300
  const result = calculateCartTotals(items, 50, true, 16);
  assert.equal(result.subtotal, 300);
  assert.equal(result.discount, 50);
  assert.equal(result.taxableBase, 250);
  assert.equal(result.tax, 40);
  assert.equal(result.total, 290);
  assert.equal(result.itemCount, 2);
});

test('calculateCartTotals clamps excessive discount to subtotal', () => {
  const items: CartItem[] = [{ product: sampleProduct, quantity: 1 }];
  const result = calculateCartTotals(items, 999, false, 16);
  assert.equal(result.discount, 150);
  assert.equal(result.total, 0);
});

test('calculateCashChange detects valid change and shortfall', () => {
  const ok = calculateCashChange(185.5, 200);
  assert.equal(ok.valid, true);
  assert.equal(ok.change, 14.5);

  const short = calculateCashChange(200, 150);
  assert.equal(short.valid, false);
  assert.equal(short.shortfall, 50);
});

test('buildCreditSchedule balances rounding onto final installment', () => {
  const schedule = buildCreditSchedule({
    principal: 1000,
    downPayment: 0,
    interestRatePercent: 0,
    installmentCount: 3,
    frequency: 'mensual',
    startDateIso: '2026-01-01T12:00:00.000Z',
  });
  assert.equal(schedule.balance, 1000);
  assert.equal(schedule.installments.length, 3);
  const sum = schedule.installments.reduce((acc, i) => acc + i.amount, 0);
  assert.equal(Math.round(sum * 100) / 100, 1000);
  assert.equal(schedule.installments[0].amount, 333.33);
  assert.equal(schedule.installments[2].amount, 333.34);
});

test('applyAbonoToCredit applies spillover and marks account liquidado', () => {
  const schedule = buildCreditSchedule({
    principal: 600,
    downPayment: 100,
    interestRatePercent: 0,
    installmentCount: 2,
    frequency: 'quincenal',
    startDateIso: '2027-01-01T12:00:00.000Z',
  });
  const account: CreditAccount = {
    id: 'c1',
    saleFolio: 'VTA-0001',
    customerId: 'cli-1',
    customerName: 'Ana Ruiz',
    principal: 600,
    downPayment: 100,
    interestRate: 0,
    totalAmount: schedule.totalAmount,
    paidAmount: 100,
    balance: schedule.balance,
    frequency: 'quincenal',
    installmentCount: 2,
    installmentAmount: schedule.installmentAmount,
    nextDueDate: schedule.nextDueDate,
    status: 'activo',
    installments: schedule.installments,
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
  };

  const partial = applyAbonoToCredit(account, 300, '2026-12-10T00:00:00.000Z');
  assert.equal(partial.ok, true);
  if (partial.ok) {
    assert.equal(partial.updated.balance, 200);
    assert.equal(partial.updated.installments[0].status, 'pagado');
    assert.equal(partial.updated.installments[1].status, 'parcial');
    assert.equal(partial.updated.status, 'activo');

    const overpay = applyAbonoToCredit(partial.updated, 500);
    assert.equal(overpay.ok, false);

    const payoff = applyAbonoToCredit(partial.updated, 200, '2026-12-15T00:00:00.000Z');
    assert.equal(payoff.ok, true);
    if (payoff.ok) {
      assert.equal(payoff.updated.balance, 0);
      assert.equal(payoff.updated.status, 'liquidado');
    }
  }
});

test('evaluateLicenseStatus blocks suspended and expired licenses', () => {
  const now = new Date('2026-12-23T12:00:00.000Z');
  assert.equal(
    evaluateLicenseStatus({ status: 'suspended', plan: 'mensual', expiresAt: '2027-01-23T00:00:00.000Z' }, now).usable,
    false
  );
  assert.equal(
    evaluateLicenseStatus({ status: 'active', plan: 'mensual', expiresAt: '2026-12-01T00:00:00.000Z' }, now).usable,
    false
  );
  assert.equal(
    evaluateLicenseStatus({ status: 'active', plan: 'mensual', expiresAt: '2027-01-22T00:00:00.000Z' }, now).usable,
    true
  );
  assert.equal(
    evaluateLicenseStatus({ status: 'active', plan: 'vitalicio', expiresAt: '2025-01-01T00:00:00.000Z' }, now).usable,
    true
  );
});

test('generateLicenseKey produces valid format', () => {
  const key = generateLicenseKey(() => 0.42);
  assert.equal(LICENSE_KEY_PATTERN.test(key), true);
});

test('validateCardInput checks Luhn, expiry, and CVV', () => {
  assert.equal(validateCardInput('4242 4242 4242 4242', '12/29', '123').valid, true);
  assert.equal(validateCardInput('4242 4242 4242 4241', '12/29', '123').valid, false);
  assert.equal(validateCardInput('4242 4242 4242 4242', '01/20', '123').valid, false);
  assert.equal(validateCardInput('4242 4242 4242 4242', '12/29', '1').valid, false);
});

test('canPerform enforces role permissions strictly', () => {
  assert.equal(canPerform('cashier', 'pos'), true);
  assert.equal(canPerform('cashier', 'inventory_edit'), false);
  assert.equal(canPerform('cashier', 'gateway'), false);
  assert.equal(canPerform('manager', 'inventory_edit'), true);
  assert.equal(canPerform('manager', 'users'), false);
  assert.equal(canPerform('owner', 'users'), true);
});

test('formatWhatsAppPhone and buildWhatsAppUrl normalize numbers and encode text', () => {
  assert.equal(formatWhatsAppPhone('55 4120 8891', '52'), '525541208891');
  assert.equal(formatWhatsAppPhone('+52 55 4120 8891', '52'), '525541208891');
  assert.equal(formatWhatsAppPhone('', '52'), '');
  const url = buildWhatsAppUrl('55 4120 8891', 'Hola *Ticket* #1', '52');
  assert.equal(url.startsWith('https://wa.me/525541208891?text='), true);
  assert.equal(url.includes(encodeURIComponent('Hola *Ticket* #1')), true);
  const openUrl = buildWhatsAppUrl('', 'Sin numero', '52');
  assert.equal(openUrl.startsWith('https://wa.me/?text='), true);
});

test('formatSaleTicketWhatsApp respects ticket customization toggles', () => {
  const sale: Sale = {
    id: 's1',
    folio: 'VTA-0012',
    customerName: 'Pedro Salas',
    cashierName: 'Lucía Paredes',
    cashierUid: 'u1',
    subtotal: 200,
    discount: 20,
    tax: 28.8,
    total: 208.8,
    amountPaid: 250,
    changeDue: 41.2,
    paymentMethod: 'efectivo',
    status: 'completada',
    itemCount: 1,
    itemsSummary: '1x Café Altura',
    items: [
      { productId: 'p1', name: 'Café Altura', sku: 'CAF-01', quantity: 1, unitPrice: 200, lineTotal: 200 },
    ],
    createdAt: '2026-12-23T12:00:00.000Z',
  };

  const fullText = formatSaleTicketWhatsApp(
    sale,
    'MXN',
    {
      businessName: 'Café Sol',
      headerLine: 'Calle Luna 10',
      footerMessage: 'Vuelve pronto',
      showCashier: true,
      showCustomer: true,
      showTaxBreakdown: true,
      showThankYou: true,
    },
    'Fallback'
  );
  assert.equal(fullText.includes('*Café Sol*'), true);
  assert.equal(fullText.includes('Calle Luna 10'), true);
  assert.equal(fullText.includes('Lucía Paredes'), true);
  assert.equal(fullText.includes('Vuelve pronto'), true);
  assert.equal(fullText.includes('VTA-0012'), true);

  const minimalText = formatSaleTicketWhatsApp(
    sale,
    'MXN',
    {
      businessName: 'Café Sol',
      showCashier: false,
      showCustomer: false,
      showTaxBreakdown: false,
      showThankYou: false,
    },
    'Fallback'
  );
  assert.equal(minimalText.includes('Lucía Paredes'), false);
  assert.equal(minimalText.includes('Pedro Salas'), false);
  assert.equal(minimalText.includes('IVA:'), false);
});

test('formatAbonoTicketWhatsApp and formatCreditReminderWhatsApp include balances and payment link', () => {
  const credit: CreditAccount = {
    id: 'c9',
    saleFolio: 'VTA-0050',
    customerId: 'cli-9',
    customerName: 'Sofía Ramírez',
    principal: 1000,
    downPayment: 200,
    interestRate: 0,
    totalAmount: 1000,
    paidAmount: 400,
    balance: 600,
    frequency: 'quincenal',
    installmentCount: 4,
    installmentAmount: 200,
    nextDueDate: '2027-01-10T12:00:00.000Z',
    status: 'activo',
    installments: [],
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-23T00:00:00.000Z',
  };
  const payment: PaymentRecord = {
    id: 'pay-9',
    creditId: 'c9',
    customerName: 'Sofía Ramírez',
    amount: 200,
    method: 'mercadopago',
    reference: 'MP-123456',
    receivedBy: 'Alejandro',
    receivedByUid: 'u1',
    mode: 'sandbox',
    createdAt: '2026-12-23T12:00:00.000Z',
  };

  const abonoMsg = formatAbonoTicketWhatsApp(payment, credit, 'MXN', undefined, 'Mi Tienda');
  assert.equal(abonoMsg.includes('COMPROBANTE DE ABONO'), true);
  assert.equal(abonoMsg.includes('MP-123456'), true);
  assert.equal(abonoMsg.includes('800.00'), true); // previous balance = 600 + 200
  assert.equal(abonoMsg.includes('600.00'), true);

  const reminderMsg = formatCreditReminderWhatsApp(
    credit,
    'MXN',
    { businessName: 'Mi Tienda', contactPhone: '55 1111 2222' },
    'Mi Tienda',
    'https://link.mercadopago.com.mx/ejemplo'
  );
  assert.equal(reminderMsg.includes('https://link.mercadopago.com.mx/ejemplo'), true);
  assert.equal(reminderMsg.includes('VTA-0050'), true);
});

test('resolveTicketConfig and getBusinessInitials apply safe defaults', () => {
  const cfg = resolveTicketConfig('Tienda Norte', { paperWidth: '58mm', whatsappCountryCode: '+57' });
  assert.equal(cfg.paperWidth, '58mm');
  assert.equal(cfg.whatsappCountryCode, '57');
  assert.equal(cfg.businessName, 'Tienda Norte');
  assert.equal(getBusinessInitials('Tienda Norte Express'), 'TN');
  assert.equal(getBusinessInitials('KajaPOS'), 'KA');
});

test('computeAdminLicenseStats and filterTenantsForAdmin aggregate statuses accurately', () => {
  const now = new Date('2026-12-23T12:00:00.000Z');
  const list: Tenant[] = [
    {
      id: 't1',
      businessName: 'Café Norte',
      licenseKey: 'KJ-1111-2222-3333',
      status: 'active',
      plan: 'mensual',
      ownerEmail: 'norte@ejemplo.mx',
      ownerUid: 'u1',
      maxUsers: 5,
      currency: 'MXN',
      monthlyFee: 399,
      expiresAt: '2027-01-20T00:00:00.000Z',
      createdAt: '2026-11-01T00:00:00.000Z',
      updatedAt: '2026-12-22T00:00:00.000Z',
    },
    {
      id: 't2',
      businessName: 'Boutique Sur',
      licenseKey: 'KJ-4444-5555-6666',
      status: 'active',
      plan: 'mensual',
      ownerEmail: 'sur@ejemplo.mx',
      ownerUid: 'u2',
      maxUsers: 3,
      currency: 'MXN',
      monthlyFee: 299,
      expiresAt: '2026-12-27T00:00:00.000Z',
      createdAt: '2026-11-15T00:00:00.000Z',
      updatedAt: '2026-12-23T00:00:00.000Z',
    },
    {
      id: 't3',
      businessName: 'Taller Centro',
      licenseKey: 'KJ-7777-8888-9999',
      status: 'suspended',
      plan: 'mensual',
      ownerEmail: 'taller@ejemplo.mx',
      ownerUid: 'u3',
      maxUsers: 4,
      currency: 'MXN',
      monthlyFee: 350,
      expiresAt: '2026-12-30T00:00:00.000Z',
      createdAt: '2026-10-01T00:00:00.000Z',
      updatedAt: '2026-12-20T00:00:00.000Z',
    },
  ];

  const stats = computeAdminLicenseStats(list, now);
  assert.equal(stats.total, 3);
  assert.equal(stats.active, 2);
  assert.equal(stats.expiringSoon, 1);
  assert.equal(stats.suspended, 1);
  assert.equal(stats.blocked, 1);
  assert.equal(stats.activeSeats, 8);
  assert.equal(stats.mrrByCurrency.MXN, 698);

  assert.equal(filterTenantsForAdmin(list, '', 'expiring', now).length, 1);
  assert.equal(filterTenantsForAdmin(list, '', 'blocked', now)[0].id, 't3');
  assert.equal(filterTenantsForAdmin(list, '4444', 'all', now)[0].id, 't2');
});

test('formatLicenseDeliveryWhatsApp, reminder, and buildLicensesCsv format outputs cleanly', () => {
  const now = new Date('2026-12-23T12:00:00.000Z');
  const tenant: Tenant = {
    id: 't-wa',
    businessName: 'Papelería "La Estrella", SA',
    licenseKey: 'KJ-ABCD-EFGH-2345',
    status: 'active',
    plan: 'anual',
    ownerEmail: 'owner@estrella.mx',
    ownerUid: 'u9',
    maxUsers: 6,
    currency: 'MXN',
    monthlyFee: 450,
    expiresAt: '2026-12-28T00:00:00.000Z',
    notes: 'Pago SPEI, sucursal 2',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-12-23T00:00:00.000Z',
  };

  const delivery = formatLicenseDeliveryWhatsApp(tenant, 'https://mi-pos.github.io/kajapos/');
  assert.equal(delivery.includes('KJ-ABCD-EFGH-2345'), true);
  assert.equal(delivery.includes('https://mi-pos.github.io/kajapos/'), true);

  const reminder = formatLicenseExpiryReminderWhatsApp(tenant, now);
  assert.equal(reminder.includes('5 día(s)'), true);
  assert.equal(reminder.includes('KJ-ABCD-EFGH-2345'), true);

  const csv = buildLicensesCsv([tenant], now);
  assert.equal(csv.startsWith('ID,Negocio,Titular,Clave,Estado'), true);
  assert.equal(csv.includes('"Papelería ""La Estrella"", SA"'), true);
  assert.equal(csv.includes('"Pago SPEI, sucursal 2"'), true);
});

test('buildPublicCatalogSnapshot strips private fields and buildFacebookCatalogCsv matches Meta format', () => {
  const snapshot = buildPublicCatalogSnapshot(
    { id: 'tienda-norte', businessName: 'Tienda Norte', currency: 'MXN', status: 'active' },
    [
      { ...sampleProduct, cost: 99, stock: 5, imageUrl: '/src/assets/images/cafe.jpg' },
      { ...sampleProduct, id: 'p-off', name: 'Oculto', active: false, stock: 10 },
    ],
    {
      enableMercadoPago: true,
      mercadoPagoLink: 'https://link.mercadopago.com.mx/norte',
      stripePublicKey: 'pk_test_secretish',
      ticket: {
        businessName: 'Tienda Norte Express',
        headerLine: 'Av. Reforma 420',
        contactPhone: '55 8120 4400',
        whatsappCountryCode: '52',
        footerMessage: '',
        paperWidth: '80mm',
        showLogoInitials: true,
        showCashier: true,
        showCustomer: true,
        showItemsBreakdown: true,
        showTaxBreakdown: true,
        showPaymentMethod: true,
        showThankYou: true,
        whatsappIntro: '',
      },
    }
  );

  assert.equal(snapshot.enabled, true);
  assert.equal(snapshot.products.length, 1);
  assert.equal('cost' in snapshot.products[0], false);
  assert.equal('stripePublicKey' in snapshot, false);

  const shareUrl = buildCatalogShareUrl('https://miusuario.github.io', '/kajapos/index.html', 'tienda-norte');
  assert.equal(shareUrl, 'https://miusuario.github.io/kajapos/catalogo.html?negocio=tienda-norte');

  const orderMsg = formatCatalogOrderWhatsApp(
    snapshot,
    [{ product: snapshot.products[0], quantity: 2 }],
    'Ana Pérez',
    'Paso a recoger a las 5pm'
  );
  assert.equal(orderMsg.includes('2x Café Altura'), true);
  assert.equal(orderMsg.includes('$300.00'), true);
  assert.equal(orderMsg.includes('Ana Pérez'), true);

  const inquiry = formatCatalogProductInquiryWhatsApp(snapshot, snapshot.products[0]);
  assert.equal(inquiry.includes('CAF-01'), true);

  const fbCsv = buildFacebookCatalogCsv(snapshot, shareUrl, 'https://miusuario.github.io/kajapos');
  assert.equal(fbCsv.startsWith('id,title,description,availability,condition,price,link,image_link,brand'), true);
  assert.equal(fbCsv.includes('in stock,new,150.00 MXN'), true);
  assert.equal(fbCsv.includes('https://miusuario.github.io/kajapos/src/assets/images/cafe.jpg'), true);
});


