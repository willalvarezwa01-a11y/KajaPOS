import test from 'node:test';
import assert from 'node:assert/strict';
import {
  appendShippingStatusHistory,
  applyAbonoToCredit,
  buildBrandCssVars,
  buildCatalogShareUrl,
  buildCreditSchedule,
  buildFacebookCatalogCsv,
  buildLicensesCsv,
  buildPublicCatalogSnapshot,
  buildTrackingSignature,
  buildWhatsAppUrl,
  calculateCartTotals,
  calculateCashChange,
  canPerform,
  computeAdminLicenseStats,
  deriveCustomerCredentialIds,
  detectNewPendingOrders,
  detectTrackingStatusChanges,
  evaluateLicenseStatus,
  filterTenantsForAdmin,
  formatAbonoTicketWhatsApp,
  formatCatalogOrderWhatsApp,
  formatCatalogProductInquiryWhatsApp,
  formatCreditReminderWhatsApp,
  formatLicenseDeliveryWhatsApp,
  formatLicenseExpiryReminderWhatsApp,
  formatSaleTicketWhatsApp,
  formatShippingNotificationMessage,
  formatShippingUpdateWhatsApp,
  formatWhatsAppPhone,
  generateLicenseKey,
  getBusinessInitials,
  getContrastTextColor,
  getEffectiveProductCost,
  getEffectiveProductStock,
  getEffectiveUnitPrice,
  getKajaAppDefinitions,
  getOfferDiscountPercent,
  hasApkUpdateAvailable,
  parseGitHubReleaseToApkManifest,
  pickNewerApkRelease,
  resolveApkDownloadUrlForRole,
  resolveNotificationDeepLink,
  getProductImages,
  getShippingStatusMeta,
  isProductOfferActive,
  LICENSE_KEY_PATTERN,
  normalizeCustomerPhone,
  resolveBrandingConfig,
  resolveTicketConfig,
  sanitizeHexColor,
  validateCardInput,
  withAppBase,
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

test('calculateCartTotals supports per-product excluded, included, exempt and custom IVA', () => {
  const items: CartItem[] = [
    { product: { ...sampleProduct, id: 'p-inc', price: 116, taxMode: 'included', taxRate: 16 }, quantity: 1 },
    { product: { ...sampleProduct, id: 'p-exc', price: 100, taxMode: 'excluded', taxRate: 8 }, quantity: 1 },
    { product: { ...sampleProduct, id: 'p-exe', price: 50, taxMode: 'exempt' }, quantity: 1 },
  ];
  const result = calculateCartTotals(items, 0, true, 16);
  assert.equal(result.subtotal, 266);
  assert.equal(result.taxIncluded, 16);
  assert.equal(result.taxAdded, 8);
  assert.equal(result.tax, 24);
  assert.equal(result.total, 274);
  assert.equal(result.taxableBase, 250);
});

test('kit helpers compute effective assemblable stock and combined cost', () => {
  const printer: Product = { ...sampleProduct, id: 'p-prn', name: 'Impresora', cost: 800, price: 1200, stock: 5 };
  const drawer: Product = { ...sampleProduct, id: 'p-drw', name: 'Cajón', cost: 500, price: 850, stock: 3 };
  const cable: Product = { ...sampleProduct, id: 'p-cbl', name: 'Cable', cost: 50, price: 100, stock: 10 };
  const kit: Product = {
    ...sampleProduct,
    id: 'kit-1',
    name: 'Kit POS Completo',
    isKit: true,
    kitItems: [
      { productId: 'p-prn', name: 'Impresora', quantity: 1 },
      { productId: 'p-drw', name: 'Cajón', quantity: 1 },
      { productId: 'p-cbl', name: 'Cable', quantity: 2 },
    ],
    stock: 99,
    cost: 0,
    price: 1999,
  };
  const all = [printer, drawer, cable, kit];
  assert.equal(getEffectiveProductStock(kit, all), 3);
  assert.equal(getEffectiveProductCost(kit, all), 1400);
});

test('shipping status helpers and backorder catalog fields work cleanly', () => {
  const snapshot = buildPublicCatalogSnapshot(
    { id: 't-ord', businessName: 'Tienda Envíos', currency: 'MXN', status: 'active' },
    [{ ...sampleProduct, id: 'p-bo', stock: 0, isBackorder: true, leadTime: '3 a 5 días hábiles' }]
  );
  assert.equal(snapshot.products[0].isBackorder, true);
  assert.equal(snapshot.products[0].leadTime, '3 a 5 días hábiles');

  assert.equal(getShippingStatusMeta('en_transito').label, 'En tránsito');

  const sale: Sale = {
    id: 's-ship',
    folio: 'VTA-0099',
    customerName: 'Carlos Méndez',
    cashierName: 'Ana',
    cashierUid: 'u1',
    subtotal: 500,
    discount: 0,
    tax: 0,
    total: 500,
    paymentMethod: 'transferencia',
    status: 'completada',
    itemCount: 1,
    itemsSummary: '1x Impresora Térmica',
    fulfillmentType: 'pedido',
    shippingStatus: 'en_transito',
    shippingCarrier: 'Estafeta',
    trackingNumber: 'EST-778899',
    estimatedDelivery: '2026-12-28',
    createdAt: '2026-12-23T12:00:00.000Z',
  };
  const msg = formatShippingUpdateWhatsApp(sale, 'MXN', 'Tienda Envíos');
  assert.equal(msg.includes('En tránsito'), true);
  assert.equal(msg.includes('Estafeta'), true);
  assert.equal(msg.includes('EST-778899'), true);
  assert.equal(msg.includes('VTA-0099'), true);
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
  assert.equal(csv.startsWith('ID,Negocio,UsuarioAcceso,Titular,Clave,Estado'), true);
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

test('resolveBrandingConfig sanitizes colors, contrast text, CSS vars, and syncs to public catalog', () => {
  assert.equal(sanitizeHexColor('#abc'), '#AABBCC');
  assert.equal(sanitizeHexColor('invalid', '#0F766E'), '#0F766E');
  assert.equal(getContrastTextColor('#F8FAFC'), '#111827');
  assert.equal(getContrastTextColor('#1D4ED8'), '#FFFFFF');

  const branding = resolveBrandingConfig('Café Aurora', {
    brandName: 'Aurora Coffee Roasters',
    tagline: 'Café de especialidad y envíos locales',
    primaryColor: '#c2410c',
    headerStyle: 'brand',
    sidebarStyle: 'dark',
    cornerStyle: 'soft',
    logoUrl: 'data:image/png;base64,iVBORw0KGgo=',
    showLogoInCatalog: true,
    showLogoInPos: true,
    showLogoInTicket: true,
    socialInstagram: '@auroraroasters',
  });

  assert.equal(branding.primaryColor, '#C2410C');
  assert.equal(branding.headerStyle, 'brand');
  assert.equal(branding.sidebarStyle, 'dark');
  assert.equal(branding.cornerStyle, 'soft');

  const vars = buildBrandCssVars(branding);
  assert.equal(vars['--brand-primary'], '#C2410C');
  assert.equal(vars['--brand-primary-text'], '#FFFFFF');

  const catalog = buildPublicCatalogSnapshot(
    { id: 'aurora', businessName: 'Café Aurora', currency: 'MXN', status: 'active' },
    [sampleProduct],
    { branding }
  );

  assert.equal(catalog.businessName, 'Aurora Coffee Roasters');
  assert.equal(catalog.primaryColor, '#C2410C');
  assert.equal(catalog.headerStyle, 'brand');
  assert.equal(catalog.logoUrl, 'data:image/png;base64,iVBORw0KGgo=');
  assert.equal(catalog.socialInstagram, '@auroraroasters');

  const hiddenLogoCatalog = buildPublicCatalogSnapshot(
    { id: 'aurora', businessName: 'Café Aurora', currency: 'MXN', status: 'active' },
    [sampleProduct],
    { branding: { ...branding, showLogoInCatalog: false } }
  );
  assert.equal(hiddenLogoCatalog.logoUrl, undefined);
});

test('multi-image product helper and storefront customer IDs work deterministically', async () => {
  const multiProd: Product = {
    ...sampleProduct,
    imageUrl: 'https://cdn.example.com/1.jpg',
    images: [
      'https://cdn.example.com/1.jpg',
      'https://cdn.example.com/2.jpg',
      'https://cdn.example.com/3.jpg',
      'https://cdn.example.com/4.jpg',
      'https://cdn.example.com/5.jpg',
      'https://cdn.example.com/6.jpg',
    ],
    description: 'Edición especial con envío rápido.',
  };

  const gallery = getProductImages(multiProd);
  assert.equal(gallery.length, 5);
  assert.equal(gallery[0], 'https://cdn.example.com/1.jpg');
  assert.equal(gallery[4], 'https://cdn.example.com/5.jpg');

  const catalog = buildPublicCatalogSnapshot(
    { id: 'tienda-ml', businessName: 'Tienda ML', currency: 'MXN', status: 'active' },
    [multiProd]
  );
  assert.equal(catalog.products[0].images?.length, 5);
  assert.equal(catalog.products[0].description, 'Edición especial con envío rápido.');

  assert.equal(normalizeCustomerPhone('+52 (55) 1234-5678'), '5512345678');
  const credsA = await deriveCustomerCredentialIds('tienda-ml', '+52 55 1234 5678', 'salt123', 'secret');
  const credsB = await deriveCustomerCredentialIds('tienda-ml', '5512345678', 'salt123', 'secret');
  const credsWrong = await deriveCustomerCredentialIds('tienda-ml', '5512345678', 'salt123', 'wrong');
  assert.equal(credsA.phoneHash, credsB.phoneHash);
  assert.equal(credsA.accountId, credsB.accountId);
  assert.notEqual(credsA.accountId, credsWrong.accountId);
});

test('buildPublicCatalogSnapshot publishes transfer details only when enableTransfer is enabled', () => {
  const withTransfer = buildPublicCatalogSnapshot(
    { id: 'tienda-tr', businessName: 'Tienda Transfer', currency: 'MXN', status: 'active' },
    [sampleProduct],
    {
      enableTransfer: true,
      bankName: 'BBVA Bancomer',
      bankAccount: '0121 8000 1234 5678 90',
      beneficiary: 'Tienda Transfer SA',
    }
  );
  assert.equal(withTransfer.enableTransfer, true);
  assert.equal(withTransfer.transferBank, 'BBVA Bancomer');
  assert.equal(withTransfer.transferAccount, '0121 8000 1234 5678 90');
  assert.equal(withTransfer.transferBeneficiary, 'Tienda Transfer SA');

  const withoutTransfer = buildPublicCatalogSnapshot(
    { id: 'tienda-tr', businessName: 'Tienda Transfer', currency: 'MXN', status: 'active' },
    [sampleProduct],
    {
      enableTransfer: false,
      bankName: 'BBVA Bancomer',
      bankAccount: '0121 8000 1234 5678 90',
      beneficiary: 'Tienda Transfer SA',
    }
  );
  assert.equal(withoutTransfer.enableTransfer, undefined);
  assert.equal(withoutTransfer.transferAccount, undefined);
});

test('product offers apply discounted price in cart, catalog, WhatsApp, and ticket descriptions', () => {
  const activeOffer: Product = {
    ...sampleProduct,
    price: 200,
    offerEnabled: true,
    offerPrice: 150,
    offerLabel: 'Promo Flash',
    description: 'Tueste medio 500g recién molido',
  };
  const disabledOffer: Product = {
    ...activeOffer,
    id: 'p-off-2',
    offerEnabled: false,
  };
  const invalidOffer: Product = {
    ...activeOffer,
    id: 'p-off-3',
    offerPrice: 250,
  };

  assert.equal(isProductOfferActive(activeOffer), true);
  assert.equal(getEffectiveUnitPrice(activeOffer), 150);
  assert.equal(getOfferDiscountPercent(activeOffer), 25);

  assert.equal(isProductOfferActive(disabledOffer), false);
  assert.equal(getEffectiveUnitPrice(disabledOffer), 200);
  assert.equal(getOfferDiscountPercent(disabledOffer), 0);

  assert.equal(isProductOfferActive(invalidOffer), false);
  assert.equal(getEffectiveUnitPrice(invalidOffer), 200);

  const totals = calculateCartTotals([{ product: activeOffer, quantity: 2 }], 0, false, 16);
  assert.equal(totals.subtotal, 300);
  assert.equal(totals.total, 300);

  const catalog = buildPublicCatalogSnapshot(
    { id: 't-offer', businessName: 'Tienda Oferta', currency: 'MXN', status: 'active' },
    [activeOffer, disabledOffer]
  );
  assert.equal(catalog.products[0].offerEnabled, true);
  assert.equal(catalog.products[0].offerPrice, 150);
  assert.equal(catalog.products[0].offerLabel, 'Promo Flash');
  assert.equal(catalog.products[1].offerEnabled, undefined);
  assert.equal(catalog.products[1].offerPrice, undefined);

  const orderMsg = formatCatalogOrderWhatsApp(
    catalog,
    [{ product: catalog.products[0], quantity: 2 }],
    'Luis',
    ''
  );
  assert.equal(orderMsg.includes('[Promo Flash]'), true);
  assert.equal(orderMsg.includes('$300.00'), true);

  const sale: Sale = {
    id: 's-desc',
    folio: 'VTA-0123',
    customerName: 'Sofía',
    cashierName: 'Ana',
    cashierUid: 'u1',
    subtotal: 150,
    discount: 0,
    tax: 0,
    total: 150,
    paymentMethod: 'efectivo',
    status: 'completada',
    itemCount: 1,
    itemsSummary: '1x Café Altura',
    items: [
      {
        productId: 'p1',
        name: 'Café Altura',
        sku: 'CAF-01',
        description: 'Tueste medio 500g recién molido',
        quantity: 1,
        unitPrice: 150,
        originalUnitPrice: 200,
        offerLabel: 'Promo Flash',
        lineTotal: 150,
      },
    ],
    createdAt: '2026-12-28T12:00:00.000Z',
  };
  const ticketText = formatSaleTicketWhatsApp(sale, 'MXN', undefined, 'Café Sol');
  assert.equal(ticketText.includes('Tueste medio 500g recién molido'), true);
  assert.equal(ticketText.includes('Promo Flash'), true);
  assert.equal(ticketText.includes('antes $200.00'), true);
});

test('shipping history and order/delivery notification detectors work accurately', () => {
  const h1 = appendShippingStatusHistory(undefined, {
    status: 'por_pedir',
    label: 'Pedido recibido',
    createdAt: '2026-12-28T10:00:00.000Z',
  });
  const hDup = appendShippingStatusHistory(h1, {
    status: 'por_pedir',
    label: 'Pedido recibido',
    createdAt: '2026-12-28T10:05:00.000Z',
  });
  assert.equal(hDup.length, 1);

  const h2 = appendShippingStatusHistory(hDup, {
    status: 'en_transito',
    label: 'En tránsito',
    carrier: 'DHL',
    trackingNumber: 'DHL-99',
    createdAt: '2026-12-28T11:00:00.000Z',
  });
  assert.equal(h2.length, 2);
  assert.equal(h2[1].trackingNumber, 'DHL-99');

  const msg = formatShippingNotificationMessage('PED-1234', 'en_transito', 'DHL', 'DHL-99');
  assert.equal(msg.includes('PED-1234'), true);
  assert.equal(msg.includes('En tránsito'), true);
  assert.equal(msg.includes('DHL-99'), true);

  const newOrders = detectNewPendingOrders(new Set(['o1']), [{ id: 'o1' }, { id: 'o2' }]);
  assert.equal(newOrders.length, 1);
  assert.equal(newOrders[0].id, 'o2');

  const prevSig = buildTrackingSignature({
    status: 'paid',
    shippingStatus: 'por_pedir',
  });
  const changes = detectTrackingStatusChanges(
    { 't1:o1': prevSig },
    [
      {
        id: 'o1',
        folio: 'PED-1001',
        tenantId: 't1',
        itemCount: 1,
        estimatedTotal: 200,
        currency: 'MXN',
        status: 'paid',
        shippingStatus: 'en_transito',
        shippingCarrier: 'Estafeta',
        trackingNumber: 'EST-55',
        createdAt: '2026-12-28T10:00:00.000Z',
      },
    ]
  );
  assert.equal(changes.length, 1);
  assert.equal(changes[0].title, 'Envío: En tránsito');
  assert.equal(changes[0].message.includes('EST-55'), true);
});

test('3-app architecture definitions and notification deep-links stay distinct and valid', () => {
  const apps = getKajaAppDefinitions('https://kajapos.example.com/', 'tienda-norte');
  assert.equal(apps.length, 3);
  assert.deepEqual(
    apps.map((a) => a.androidPackageId),
    ['com.kajapos.vendedor', 'com.kajapos.tienda', 'com.kajapos.admin']
  );
  assert.deepEqual(
    apps.map((a) => a.manifestPath),
    ['/manifest.webmanifest', '/manifest-tienda.webmanifest', '/manifest-admin.webmanifest']
  );
  assert.equal(apps[0].url, 'https://kajapos.example.com/?app=vendedor');
  assert.equal(apps[1].url, 'https://kajapos.example.com/catalogo.html?negocio=tienda-norte');
  assert.equal(apps[2].url, 'https://kajapos.example.com/admin.html');

  assert.equal(resolveNotificationDeepLink('vendedor'), '/?app=vendedor&pedidos=1');
  assert.equal(
    resolveNotificationDeepLink('tienda', { tenantId: 'tienda-norte' }),
    '/catalogo.html?compras=1&negocio=tienda-norte'
  );
  assert.equal(resolveNotificationDeepLink('admin'), '/admin.html');

  // Subpath hosting (e.g. GitHub Pages /KajaPOS/)
  assert.equal(withAppBase('apps.html?modo=admin', '/KajaPOS'), '/KajaPOS/apps.html?modo=admin');
  const ghApps = getKajaAppDefinitions('https://willalvarezwa01-a11y.github.io', undefined, '/KajaPOS/');
  assert.equal(ghApps[0].url, 'https://willalvarezwa01-a11y.github.io/KajaPOS/?app=vendedor');
  assert.equal(ghApps[1].url, 'https://willalvarezwa01-a11y.github.io/KajaPOS/catalogo.html');
  assert.equal(ghApps[2].url, 'https://willalvarezwa01-a11y.github.io/KajaPOS/admin.html');
  assert.equal(
    resolveNotificationDeepLink('tienda', { tenantId: 'tienda-norte', basePath: '/KajaPOS/' }),
    '/KajaPOS/catalogo.html?compras=1&negocio=tienda-norte'
  );
});

test('in-app APK release parser, comparator, and role download resolver work accurately', () => {
  assert.equal(parseGitHubReleaseToApkManifest(null), null);
  assert.equal(parseGitHubReleaseToApkManifest([]), null);
  assert.equal(
    parseGitHubReleaseToApkManifest({ tag_name: 'v1.0.2', assets: [{ name: 'readme.txt', browser_download_url: 'https://x/r.txt' }] }),
    null
  );

  const gh = parseGitHubReleaseToApkManifest({
    tag_name: 'v1.0.12',
    body: 'Nueva versión con actualización desde la app',
    published_at: '2026-12-28T18:00:00.000Z',
    assets: [
      { name: 'KajaPOS-Vendedor.apk', browser_download_url: 'https://github.com/org/repo/releases/download/v1.0.12/KajaPOS-Vendedor.apk' },
      { name: 'KajaPOS-Tienda.apk', browser_download_url: 'https://github.com/org/repo/releases/download/v1.0.12/KajaPOS-Tienda.apk' },
      { name: 'KajaPOS-Admin.apk', browser_download_url: 'https://github.com/org/repo/releases/download/v1.0.12/KajaPOS-Admin.apk' },
    ],
  });
  assert.ok(gh);
  assert.equal(gh?.versionName, '1.0.12');
  assert.equal(gh?.versionCode, 10012);
  assert.equal(hasApkUpdateAvailable(1, gh), true);
  assert.equal(hasApkUpdateAvailable(10012, gh), false);

  const customFirestore = {
    versionCode: 10020,
    versionName: '1.0.20',
    notes: 'Versión manual publicada desde Admin',
    tiendaApkUrl: 'https://cdn.example.com/KajaPOS-Tienda-1020.apk',
    updatedAt: '2026-12-28T19:00:00.000Z',
    source: 'firestore' as const,
  };
  const chosen = pickNewerApkRelease(gh, customFirestore);
  assert.equal(chosen?.versionCode, 10020);
  assert.equal(
    resolveApkDownloadUrlForRole('tienda', chosen),
    'https://cdn.example.com/KajaPOS-Tienda-1020.apk'
  );
  assert.equal(
    resolveApkDownloadUrlForRole('vendedor', chosen),
    'https://github.com/willalvarezwa01-a11y/KajaPOS/releases/latest/download/KajaPOS-Vendedor.apk'
  );
});







