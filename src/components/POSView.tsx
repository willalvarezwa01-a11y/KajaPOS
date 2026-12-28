import React, { useEffect, useMemo, useState } from 'react';
import {
  Banknote,
  Bell,
  Building2,
  Check,
  CreditCard,
  ImagePlus,
  KeyRound,
  Lock,
  LogOut,
  MessageCircle,
  Minus,
  Plus,
  Printer,
  Search,
  Share2,
  ShoppingCart,
  Tag,
  Trash2,
  Truck,
  Wallet,
  X,
} from 'lucide-react';
import type {
  CartItem,
  CreditFrequency,
  CurrencyCode,
  Customer,
  FulfillmentType,
  PaymentMethodSale,
  PaymentSettings,
  PendingOrder,
  PendingOrderStatus,
  Product,
  Sale,
  ShippingStatus,
  TenantMember,
} from '../types/pos';
import {
  buildCreditSchedule,
  buildWhatsAppUrl,
  calculateCartTotals,
  calculateCashChange,
  formatCurrency,
  formatKitSummary,
  formatProductTaxBadge,
  formatSaleTicketWhatsApp,
  getEffectiveProductStock,
  getEffectiveUnitPrice,
  getOfferDiscountPercent,
  hashSubUserPassword,
  isProductOfferActive,
  normalizeCustomerPhone,
  normalizeUsername,
  resolveTicketConfig,
  SHIPPING_STATUS_OPTIONS,
  validateCardInput,
} from '../utils/posMath';
import { TicketPreview } from './TicketPreview';

interface POSViewProps {
  businessName: string;
  currency: CurrencyCode;
  products: Product[];
  customers: Customer[];
  members: TenantMember[];
  settings: PaymentSettings;
  cashierName: string;
  activeCashier: TenantMember | null;
  isDemoMode?: boolean;
  pendingOrders?: PendingOrder[];
  openOrdersSignal?: number;
  onUpdatePendingOrderStatus?: (orderId: string, status: PendingOrderStatus) => void;
  onOpenShareCatalog?: () => void;
  onCashierSignIn: (member: TenantMember) => void;
  onCashierSignOut: () => void;
  onCompleteSale: (payload: {
    items: CartItem[];
    discount: number;
    taxApplied: boolean;
    paymentMethod: PaymentMethodSale;
    customerId?: string;
    customerName: string;
    customerPhone?: string;
    amountPaid?: number;
    changeDue?: number;
    pendingOrderId?: string;
    creditConfig?: {
      downPayment: number;
      installmentCount: number;
      frequency: CreditFrequency;
      interestRate: number;
    };
    gatewayRef?: string;
    fulfillmentType?: FulfillmentType;
    shippingStatus?: ShippingStatus;
    shippingCarrier?: string;
    trackingNumber?: string;
    estimatedDelivery?: string;
    shippingNotes?: string;
  }) => Sale | null;
}

export const POSView: React.FC<POSViewProps> = ({
  businessName,
  currency,
  products,
  customers,
  members,
  settings,
  activeCashier,
  isDemoMode = false,
  pendingOrders = [],
  openOrdersSignal = 0,
  onUpdatePendingOrderStatus,
  onOpenShareCatalog,
  onCashierSignIn,
  onCashierSignOut,
  onCompleteSale,
}) => {
  const [cashierUser, setCashierUser] = useState('');
  const [cashierPass, setCashierPass] = useState('');
  const [cashierError, setCashierError] = useState<string | null>(null);
  const [cashierBusy, setCashierBusy] = useState(false);

  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('Todos');
  const [cart, setCart] = useState<CartItem[]>([]);
  const [discount, setDiscount] = useState<string>('0');
  const [taxEnabled, setTaxEnabled] = useState<boolean>(settings.taxEnabled);
  const [mobileCartOpen, setMobileCartOpen] = useState(false);
  const [ordersDrawerOpen, setOrdersDrawerOpen] = useState(false);
  const [activePendingOrder, setActivePendingOrder] = useState<PendingOrder | null>(null);
  const [loadedOrderNotice, setLoadedOrderNotice] = useState<string | null>(null);
  const [previewReceiptOrder, setPreviewReceiptOrder] = useState<PendingOrder | null>(null);

  // Checkout state
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethodSale>('efectivo');
  const [cashTendered, setCashTendered] = useState<string>('');
  const [selectedCustomerId, setSelectedCustomerId] = useState<string>('');
  const [downPayment, setDownPayment] = useState<string>('0');
  const [installmentCount, setInstallmentCount] = useState<number>(4);
  const [frequency, setFrequency] = useState<CreditFrequency>('quincenal');
  const [interestRate, setInterestRate] = useState<string>('0');
  const [cardNumber, setCardNumber] = useState('');
  const [cardExpiry, setCardExpiry] = useState('');
  const [cardCvv, setCardCvv] = useState('');
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [fulfillmentType, setFulfillmentType] = useState<FulfillmentType>('inmediata');
  const [shippingStatus, setShippingStatus] = useState<ShippingStatus>('por_pedir');
  const [shippingCarrier, setShippingCarrier] = useState('');
  const [trackingNumber, setTrackingNumber] = useState('');
  const [estimatedDelivery, setEstimatedDelivery] = useState('');
  const [shippingNotes, setShippingNotes] = useState('');
  const [receiptSale, setReceiptSale] = useState<Sale | null>(null);
  const [whatsappPhone, setWhatsappPhone] = useState('');
  const [copiedTicket, setCopiedTicket] = useState(false);

  useEffect(() => {
    if (openOrdersSignal > 0) {
      setOrdersDrawerOpen(true);
    }
  }, [openOrdersSignal]);

  const categories = useMemo(() => {
    const unique = Array.from(new Set(products.filter((p) => p.active).map((p) => p.category)));
    return ['Todos', ...unique];
  }, [products]);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      if (!p.active) return false;
      const matchesCat = category === 'Todos' || p.category === category;
      const matchesQuery =
        !q || p.name.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q);
      return matchesCat && matchesQuery;
    });
  }, [products, search, category]);

  const totals = useMemo(
    () =>
      calculateCartTotals(cart, Number(discount) || 0, taxEnabled, settings.taxRate),
    [cart, discount, taxEnabled, settings.taxRate]
  );

  const creditPreview = useMemo(
    () =>
      buildCreditSchedule({
        principal: totals.total,
        downPayment: Number(downPayment) || 0,
        interestRatePercent: Number(interestRate) || 0,
        installmentCount,
        frequency,
      }),
    [totals.total, downPayment, interestRate, installmentCount, frequency]
  );

  const addToCart = (product: Product) => {
    const effStock = getEffectiveProductStock(product, products);
    if (!product.isBackorder && effStock <= 0) return;
    setCart((prev) => {
      const existing = prev.find((i) => i.product.id === product.id);
      if (existing) {
        if (!product.isBackorder && existing.quantity >= effStock) return prev;
        return prev.map((i) =>
          i.product.id === product.id ? { ...i, quantity: i.quantity + 1 } : i
        );
      }
      return [...prev, { product, quantity: 1 }];
    });
  };

  const updateQty = (productId: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((i) => {
          if (i.product.id !== productId) return i;
          const effStock = getEffectiveProductStock(i.product, products);
          const nextQty = i.quantity + delta;
          if (nextQty <= 0) return null;
          if (!i.product.isBackorder && nextQty > effStock) return i;
          return { ...i, quantity: nextQty };
        })
        .filter((item): item is CartItem => item !== null)
    );
  };

  const openCheckout = () => {
    if (cart.length === 0) return;
    const hasBackorder = cart.some((i) => i.product.isBackorder);
    const wantsShipping = hasBackorder || activePendingOrder?.deliveryMethod === 'domicilio';
    setCheckoutError(null);
    setCashTendered(String(Math.ceil(totals.total)));
    setDownPayment('0');
    setFulfillmentType(wantsShipping ? 'pedido' : 'inmediata');
    setShippingStatus(activePendingOrder?.deliveryMethod === 'domicilio' ? 'solicitado' : 'por_pedir');
    setShippingCarrier('');
    setTrackingNumber('');
    setEstimatedDelivery('');
    setShippingNotes(activePendingOrder?.shippingAddress || activePendingOrder?.note || '');
    setCheckoutOpen(true);
    setMobileCartOpen(false);
  };

  const handleConfirmCheckout = (e: React.FormEvent) => {
    e.preventDefault();
    setCheckoutError(null);

    let gatewayRef: string | undefined;
    let amountPaid: number | undefined = totals.total;
    let changeDue: number | undefined = 0;

    if (paymentMethod === 'efectivo') {
      const check = calculateCashChange(totals.total, Number(cashTendered) || 0);
      if (!check.valid) {
        setCheckoutError(
          `Faltan ${formatCurrency(check.shortfall, currency)} para cubrir el total.`
        );
        return;
      }
      amountPaid = Number(cashTendered);
      changeDue = check.change;
    }

    if (paymentMethod === 'pasarela') {
      const check = validateCardInput(cardNumber, cardExpiry, cardCvv);
      if (!check.valid) {
        setCheckoutError(check.error || 'Revisa los datos de la tarjeta.');
        return;
      }
      gatewayRef = `PAY-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
    }

    let customerName = 'Público general';
    let customerId: string | undefined;
    let customerPhone: string | undefined;

    if (paymentMethod === 'credito') {
      const customer = customers.find((c) => c.id === selectedCustomerId);
      if (!customer) {
        setCheckoutError('Selecciona un cliente para registrar la venta a crédito.');
        return;
      }
      const available = customer.creditLimit - customer.usedCredit;
      if (creditPreview.balance > available + 0.01) {
        setCheckoutError(
          `Crédito insuficiente. Disponible para ${customer.name}: ${formatCurrency(available, currency)}.`
        );
        return;
      }
      customerId = customer.id;
      customerName = customer.name;
      customerPhone = customer.phone;
      amountPaid = Number(downPayment) || 0;
      changeDue = 0;
    } else if (selectedCustomerId) {
      const customer = customers.find((c) => c.id === selectedCustomerId);
      if (customer) {
        customerId = customer.id;
        customerName = customer.name;
        customerPhone = customer.phone;
      }
    }

    if (!customerId && activePendingOrder) {
      customerName = activePendingOrder.customerName;
      customerPhone = activePendingOrder.customerPhone;
    }

    const sale = onCompleteSale({
      items: cart,
      discount: totals.discount,
      taxApplied: taxEnabled,
      paymentMethod,
      customerId,
      customerName,
      customerPhone,
      amountPaid,
      changeDue,
      gatewayRef,
      pendingOrderId: activePendingOrder?.id,
      fulfillmentType,
      shippingStatus: fulfillmentType === 'pedido' ? shippingStatus : undefined,
      shippingCarrier:
        fulfillmentType === 'pedido' && shippingCarrier.trim() ? shippingCarrier.trim() : undefined,
      trackingNumber:
        fulfillmentType === 'pedido' && trackingNumber.trim() ? trackingNumber.trim() : undefined,
      estimatedDelivery:
        fulfillmentType === 'pedido' && estimatedDelivery.trim()
          ? estimatedDelivery.trim()
          : undefined,
      shippingNotes:
        fulfillmentType === 'pedido' && shippingNotes.trim() ? shippingNotes.trim() : undefined,
      creditConfig:
        paymentMethod === 'credito'
          ? {
              downPayment: Number(downPayment) || 0,
              installmentCount,
              frequency,
              interestRate: Number(interestRate) || 0,
            }
          : undefined,
    });

    if (sale) {
      setCart([]);
      setDiscount('0');
      setActivePendingOrder(null);
      setLoadedOrderNotice(null);
      setCardNumber('');
      setCardExpiry('');
      setCardCvv('');
      setCheckoutOpen(false);
      setWhatsappPhone(customerPhone || '');
      setReceiptSale(sale);
    }
  };

  const openOrders = useMemo(
    () => pendingOrders.filter((o) => o.status === 'pending' || o.status === 'loaded'),
    [pendingOrders]
  );

  const handleLoadPendingOrder = (order: PendingOrder) => {
    const nextCart: CartItem[] = [];
    const warnings: string[] = [];

    for (const item of order.items) {
      const liveProd = products.find((p) => p.id === item.productId && p.active);
      if (!liveProd) {
        warnings.push(`${item.name} ya no está disponible`);
        continue;
      }
      const effStock = getEffectiveProductStock(liveProd, products);
      if (!liveProd.isBackorder && effStock <= 0) {
        warnings.push(`${liveProd.name} agotado`);
        continue;
      }
      const clampedQty = liveProd.isBackorder ? item.quantity : Math.min(item.quantity, effStock);
      if (!liveProd.isBackorder && clampedQty < item.quantity) {
        warnings.push(`${liveProd.name} ajustado a ${clampedQty} disp.`);
      }
      nextCart.push({ product: liveProd, quantity: clampedQty });
    }

    if (nextCart.length === 0) {
      setLoadedOrderNotice('Ninguno de los productos de este pedido tiene existencia disponible.');
      return;
    }

    setCart(nextCart);
    setDiscount('0');
    setActivePendingOrder(order);
    const normOrderPhone = normalizeCustomerPhone(order.customerPhone || '');
    const matchedCustomer = customers.find(
      (c) =>
        (order.customerAccountId && c.accountId === order.customerAccountId) ||
        (normOrderPhone && normalizeCustomerPhone(c.phone) === normOrderPhone)
    );
    setSelectedCustomerId(matchedCustomer ? matchedCustomer.id : '');
    if (order.paymentPreference === 'transferencia' && settings.enableTransfer) {
      setPaymentMethod('transferencia');
    } else if (
      order.paymentPreference === 'mercadopago' &&
      (settings.enableMercadoPago || settings.enableStripe)
    ) {
      setPaymentMethod('pasarela');
    } else {
      setPaymentMethod('efectivo');
    }
    setLoadedOrderNotice(warnings.length > 0 ? warnings.join(' · ') : null);
    onUpdatePendingOrderStatus?.(order.id, 'loaded');
    setOrdersDrawerOpen(false);
    setMobileCartOpen(true);
  };

  const ticketConfig = resolveTicketConfig(businessName, settings.ticket);

  const shareReceiptText = () => {
    if (!receiptSale) return;
    const text = formatSaleTicketWhatsApp(receiptSale, currency, settings.ticket, businessName);
    navigator.clipboard?.writeText(text).then(() => {
      setCopiedTicket(true);
      setTimeout(() => setCopiedTicket(false), 2000);
    });
  };

  const renderCartContent = () => (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between border-b border-[#E4E7EC] px-5 py-4">
        <div className="flex items-center gap-2">
          <ShoppingCart className="h-4 w-4 text-[var(--brand-primary)]" />
          <h2 className="text-base font-semibold text-[#111827] font-display">Ticket actual</h2>
        </div>
        {cart.length > 0 && (
          <button
            type="button"
            onClick={() => {
              setCart([]);
              setActivePendingOrder(null);
              setLoadedOrderNotice(null);
            }}
            className="text-xs font-medium text-[#667085] hover:text-[#B91C1C] transition-colors"
          >
            Vaciar
          </button>
        )}
      </div>

      {activePendingOrder && (
        <div className="flex items-center justify-between gap-2 border-b border-[var(--brand-soft-border)] bg-[var(--brand-soft)] px-5 py-2.5 text-xs">
          <div className="min-w-0">
            <p className="font-semibold text-[var(--brand-primary)] truncate">
              Pedido {activePendingOrder.folio} · {activePendingOrder.customerName}
            </p>
            {(activePendingOrder.deliveryMethod === 'domicilio' || activePendingOrder.customerPhone) && (
              <p className="text-[11px] text-[#475467] truncate">
                {activePendingOrder.deliveryMethod === 'domicilio' ? 'Envío a domicilio' : 'Recoger en tienda'}
                {activePendingOrder.customerPhone ? ` · ${activePendingOrder.customerPhone}` : ''}
              </p>
            )}
            {loadedOrderNotice && (
              <p className="text-[11px] text-[#B45309] truncate">{loadedOrderNotice}</p>
            )}
            {activePendingOrder.transferReceiptUrl && (
              <button
                type="button"
                onClick={() => setPreviewReceiptOrder(activePendingOrder)}
                className="mt-1 inline-flex items-center gap-1 font-semibold text-[#15803D] hover:underline"
              >
                <ImagePlus className="h-3 w-3" />
                Ver comprobante de transferencia
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={() => {
              setActivePendingOrder(null);
              setLoadedOrderNotice(null);
            }}
            className="text-[var(--brand-primary)] hover:underline font-medium shrink-0"
          >
            Desvincular
          </button>
        </div>
      )}

      <div className="flex-1 overflow-y-auto px-5 py-4">
        {cart.length === 0 ? (
          <div className="flex h-full min-h-[200px] flex-col items-center justify-center text-center">
            <ShoppingCart className="h-8 w-8 text-[#D0D5DD]" />
            <p className="mt-3 text-sm font-medium text-[#344054]">Carrito vacío</p>
            <p className="mt-1 text-xs text-[#667085] max-w-[200px]">
              Toca cualquier producto del catálogo para agregarlo a la venta.
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-[#E4E7EC]">
            {cart.map(({ product, quantity }) => {
              const hasOffer = isProductOfferActive(product);
              const unitPrice = getEffectiveUnitPrice(product);
              const discPct = getOfferDiscountPercent(product);
              return (
              <li key={product.id} className="py-3 first:pt-0">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-[#111827]">{product.name}</p>
                    {hasOffer && (
                      <p className="mt-0.5 inline-flex items-center gap-1 rounded bg-[#FFF7ED] border border-[#FED7AA] px-1.5 py-0.5 text-[10px] font-bold text-[#C2410C]">
                        <Tag className="h-2.5 w-2.5" />
                        {product.offerLabel || `Oferta -${discPct}%`}
                      </p>
                    )}
                    {product.isBackorder && (
                      <p className="text-[10px] font-semibold text-[#6D28D9] truncate">
                        Por pedido{product.leadTime ? ` · ${product.leadTime}` : ''}
                      </p>
                    )}
                    {product.isKit && product.kitItems && product.kitItems.length > 0 && (
                      <p className="text-[10px] text-[var(--brand-primary)] truncate">
                        Incluye: {formatKitSummary(product)}
                      </p>
                    )}
                    <p className="mt-0.5 text-xs text-[#667085] font-mono tabular-nums">
                      {hasOffer && (
                        <span className="mr-1 line-through text-[#98A2B3]">
                          {formatCurrency(product.price, currency)}
                        </span>
                      )}
                      <span className={hasOffer ? 'font-bold text-[#C2410C]' : ''}>
                        {formatCurrency(unitPrice, currency)}
                      </span>{' '}
                      c/u ·{' '}
                      <span className="font-sans text-[11px]">
                        {formatProductTaxBadge(product, settings.taxRate)}
                      </span>
                    </p>
                  </div>
                  <p className={`text-sm font-semibold font-mono tabular-nums shrink-0 ${hasOffer ? 'text-[#C2410C]' : 'text-[#111827]'}`}>
                    {formatCurrency(unitPrice * quantity, currency)}
                  </p>
                </div>
                <div className="mt-2.5 flex items-center justify-between">
                  <div className="inline-flex items-center rounded-lg border border-[#D0D5DD] bg-white">
                    <button
                      type="button"
                      onClick={() => updateQty(product.id, -1)}
                      aria-label={`Quitar una unidad de ${product.name}`}
                      className="flex h-8 w-8 items-center justify-center text-[#475467] hover:bg-[#F2F4F7] rounded-l-lg"
                    >
                      <Minus className="h-3.5 w-3.5" />
                    </button>
                    <span className="w-8 text-center text-xs font-semibold font-mono tabular-nums text-[#111827]">
                      {quantity}
                    </span>
                    <button
                      type="button"
                      onClick={() => updateQty(product.id, 1)}
                      aria-label={`Agregar una unidad de ${product.name}`}
                      disabled={!product.isBackorder && quantity >= getEffectiveProductStock(product, products)}
                      className="flex h-8 w-8 items-center justify-center text-[#475467] hover:bg-[#F2F4F7] disabled:opacity-40 rounded-r-lg"
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => setCart((prev) => prev.filter((i) => i.product.id !== product.id))}
                    aria-label={`Eliminar ${product.name} del carrito`}
                    className="rounded-lg p-1.5 text-[#98A2B3] hover:bg-[#FEF2F2] hover:text-[#B91C1C]"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </li>
              );
            })}
          </ul>
        )}
      </div>

      <div className="border-t border-[#E4E7EC] bg-[#F9FAFB] px-5 py-4 space-y-3">
        <div className="flex items-center justify-between gap-3">
          <label htmlFor="pos-discount" className="text-xs font-medium text-[#475467]">
            Descuento ({currency})
          </label>
          <input
            id="pos-discount"
            type="number"
            min={0}
            step="1"
            value={discount}
            onChange={(e) => setDiscount(e.target.value)}
            className="w-24 rounded-md border border-[#D0D5DD] bg-white px-2.5 py-1 text-right font-mono text-xs tabular-nums text-[#111827] focus:border-[var(--brand-primary)] focus:outline-none"
          />
        </div>

        <label className="flex items-center justify-between gap-2 text-xs text-[#475467] cursor-pointer">
          <span>Aplicar IVA ({settings.taxRate}%)</span>
          <input
            type="checkbox"
            checked={taxEnabled}
            onChange={(e) => setTaxEnabled(e.target.checked)}
            className="h-4 w-4 rounded border-[#D0D5DD] accent-[var(--brand-primary)]"
          />
        </label>

        <div className="space-y-1.5 border-t border-[#E4E7EC] pt-3 text-xs text-[#475467]">
          <div className="flex justify-between">
            <span>Subtotal ({totals.itemCount} art.)</span>
            <span className="font-mono tabular-nums">{formatCurrency(totals.subtotal, currency)}</span>
          </div>
          {totals.discount > 0 && (
            <div className="flex justify-between text-[#15803D]">
              <span>Descuento</span>
              <span className="font-mono tabular-nums">-{formatCurrency(totals.discount, currency)}</span>
            </div>
          )}
          {taxEnabled && (totals.taxAdded ?? 0) > 0 && (
            <div className="flex justify-between">
              <span>IVA agregado</span>
              <span className="font-mono tabular-nums">{formatCurrency(totals.taxAdded ?? 0, currency)}</span>
            </div>
          )}
          {taxEnabled && (totals.taxIncluded ?? 0) > 0 && (
            <div className="flex justify-between text-[var(--brand-primary)]">
              <span>IVA incluido (ya en precio)</span>
              <span className="font-mono tabular-nums">{formatCurrency(totals.taxIncluded ?? 0, currency)}</span>
            </div>
          )}
          <div className="flex justify-between pt-2 text-base font-bold text-[#111827]">
            <span>Total</span>
            <span data-testid="cart-total" className="font-mono tabular-nums">
              {formatCurrency(totals.total, currency)}
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={openCheckout}
          disabled={cart.length === 0}
          className="w-full rounded-lg bg-[var(--brand-primary)] px-4 py-3 text-sm font-semibold text-white hover:bg-[var(--brand-primary-hover)] disabled:opacity-45 transition-colors"
        >
          Cobrar {cart.length > 0 ? formatCurrency(totals.total, currency) : ''}
        </button>
      </div>
    </div>
  );

  const handleCashierLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setCashierError(null);
    const cleanUser = normalizeUsername(cashierUser);
    if (!cleanUser) {
      setCashierError('Ingresa tu usuario de cajero.');
      return;
    }

    setCashierBusy(true);
    try {
      const target = members.find(
        (m) => m.username && normalizeUsername(m.username) === cleanUser
      );
      if (!target || !target.active) {
        setCashierError('Usuario no encontrado o desactivado.');
        return;
      }

      // Password is optional for cashiers: only verify if configured on this member
      if (target.passwordHash && target.passwordSalt) {
        if (!cashierPass) {
          setCashierError('Este usuario tiene contraseña. Ingrésala para abrir caja.');
          return;
        }
        const computed = await hashSubUserPassword(target.passwordSalt, cleanUser, cashierPass);
        if (computed !== target.passwordHash) {
          setCashierError('Contraseña incorrecta. Verifica tus datos.');
          return;
        }
      }

      setCashierPass('');
      setCashierError(null);
      onCashierSignIn(target);
    } finally {
      setCashierBusy(false);
    }
  };

  if (!activeCashier) {
    const availableMembers = members.filter((m) => m.active && m.username);
    return (
      <div className="mx-auto max-w-md py-6">
        <div className="overflow-hidden rounded-2xl border border-[#E4E7EC] bg-white">
          <div className="bg-[#0F172A] px-6 py-5 text-white">
            <div className="flex items-center gap-2 text-teal-400">
              <Lock className="h-4 w-4" />
              <span className="text-xs font-semibold">Abrir turno de caja</span>
            </div>
            <h2 className="mt-1.5 text-xl font-bold font-display">
              Iniciar como cajero
            </h2>
            <p className="mt-1 text-xs text-slate-300 leading-relaxed">
              Ingresa tu usuario para comenzar a cobrar en <strong>{businessName}</strong>. Si tu
              cuenta no tiene contraseña, deja el campo vacío.
            </p>
          </div>

          <form onSubmit={handleCashierLogin} className="p-6 space-y-4">
            <div>
              <label htmlFor="pos-cashier-user" className="block text-xs font-medium text-[#344054]">
                Usuario de cajero
              </label>
              <input
                id="pos-cashier-user"
                type="text"
                autoComplete="username"
                required
                value={cashierUser}
                onChange={(e) => {
                  setCashierUser(normalizeUsername(e.target.value));
                  setCashierError(null);
                }}
                placeholder={availableMembers[0]?.username || 'caja1'}
                className="mt-1 w-full rounded-lg border border-[#D0D5DD] px-3 py-2.5 font-mono text-sm text-[#111827] focus:border-[var(--brand-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--brand-primary)]/15"
              />
            </div>

            <div>
              <label htmlFor="pos-cashier-pass" className="block text-xs font-medium text-[#344054]">
                Contraseña (opcional si no tienes una)
              </label>
              <input
                id="pos-cashier-pass"
                type="password"
                autoComplete="current-password"
                value={cashierPass}
                onChange={(e) => {
                  setCashierPass(e.target.value);
                  setCashierError(null);
                }}
                placeholder="Dejar vacía si no aplica"
                className="mt-1 w-full rounded-lg border border-[#D0D5DD] px-3 py-2.5 text-sm text-[#111827] focus:border-[var(--brand-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--brand-primary)]/15"
              />
            </div>

            {cashierError && (
              <p role="alert" className="text-xs font-medium text-[#B91C1C]">
                {cashierError}
              </p>
            )}

            <button
              type="submit"
              disabled={cashierBusy || availableMembers.length === 0}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-[var(--brand-primary)] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[var(--brand-primary-hover)] disabled:opacity-50"
            >
              <KeyRound className="h-4 w-4" />
              {cashierBusy ? 'Verificando...' : 'Entrar a caja'}
            </button>

            {availableMembers.length === 0 ? (
              <p className="border-t border-[#E4E7EC] pt-3 text-[11px] text-[#B45309]">
                No hay usuarios activos con nombre de usuario. Créalos desde la sección{' '}
                <strong>Usuarios</strong>.
              </p>
            ) : isDemoMode ? (
              <p className="border-t border-[#E4E7EC] pt-3 text-[11px] text-[#667085] leading-relaxed">
                Usuarios disponibles:{' '}
                <span className="font-mono text-[#111827]">
                  {availableMembers.map((m) => m.username).join(', ')}
                </span>
                . Si un cajero no tiene contraseña, déjala vacía.
              </p>
            ) : null}
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E4E7EC] bg-white px-4 py-2.5 text-xs">
        <span className="text-[#475467]">
          Atiende en caja: <strong className="text-[#111827]">{activeCashier.name}</strong>{' '}
          {activeCashier.username ? (
            <span className="font-mono text-[var(--brand-primary)]">@{activeCashier.username}</span>
          ) : null}
        </span>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setOrdersDrawerOpen(true)}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors ${
              openOrders.length > 0
                ? 'border-[var(--brand-primary)] bg-[var(--brand-soft)] text-[var(--brand-primary)]'
                : 'border-[#D0D5DD] text-[#344054] hover:bg-[#F9FAFB]'
            }`}
          >
            <Bell className="h-3.5 w-3.5" />
            <span>Pedidos de clientes</span>
            {openOrders.length > 0 && (
              <span className="inline-flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[var(--brand-primary)] px-1 font-mono text-[10px] font-bold text-white">
                {openOrders.length}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={onCashierSignOut}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#D0D5DD] px-2.5 py-1 text-xs font-semibold text-[#344054] hover:bg-[#F9FAFB]"
          >
            <LogOut className="h-3.5 w-3.5" />
            Cambiar cajero
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Catalog column */}
      <div className="lg:col-span-8 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#98A2B3]" />
            <label htmlFor="pos-search" className="sr-only">
              Buscar producto o código SKU
            </label>
            <input
              id="pos-search"
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar producto o SKU..."
              className="w-full rounded-lg border border-[#D0D5DD] bg-white pl-9 pr-3.5 py-2.5 text-sm text-[#111827] placeholder:text-[#98A2B3] focus:border-[var(--brand-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--brand-primary)]/15"
            />
          </div>

          <div
            role="tablist"
            aria-label="Filtrar por categoría"
            className="flex items-center gap-1 overflow-x-auto rounded-lg bg-[#ECEFF3] p-1"
          >
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                role="tab"
                aria-selected={category === cat}
                onClick={() => setCategory(cat)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                  category === cat
                    ? 'bg-white text-[#111827] font-semibold'
                    : 'text-[#475467] hover:text-[#111827]'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        {filteredProducts.length === 0 ? (
          <div className="rounded-xl border border-[#E4E7EC] bg-white p-10 text-center">
            <p className="text-sm font-medium text-[#111827]">Sin productos coincidentes</p>
            <p className="mt-1 text-xs text-[#667085]">
              Cambia el filtro o agrega productos desde la sección Inventario.
            </p>
          </div>
        ) : (
          <div
            className={`grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 ${
              settings.branding?.density === 'compact' ? 'gap-2.5' : 'gap-3.5'
            }`}
          >
            {filteredProducts.map((product) => {
              const inCart = cart.find((i) => i.product.id === product.id)?.quantity ?? 0;
              const effStock = getEffectiveProductStock(product, products);
              const isOrderItem = Boolean(product.isBackorder);
              const lowStock = !isOrderItem && effStock <= product.minStock;
              const outOfStock = !isOrderItem && effStock <= 0;
              const hasOffer = isProductOfferActive(product);
              const unitPrice = getEffectiveUnitPrice(product);
              const discPct = getOfferDiscountPercent(product);
              return (
                <button
                  key={product.id}
                  type="button"
                  disabled={outOfStock}
                  onClick={() => addToCart(product)}
                  aria-label={`Agregar ${product.name} por ${formatCurrency(unitPrice, currency)}`}
                  className="group flex flex-col overflow-hidden rounded-xl border border-[#E4E7EC] bg-white text-left transition-colors hover:border-[var(--brand-primary)] disabled:opacity-55 focus-visible:outline-2 focus-visible:outline-[var(--brand-primary)]"
                >
                  <div className="relative aspect-square w-full overflow-hidden bg-[#F2F4F7]">
                    {product.imageUrl ? (
                      <img
                        src={product.imageUrl}
                        alt={product.name}
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-[1.03]"
                      />
                    ) : (
                      <div className="flex h-full w-full flex-col items-center justify-center p-3 text-center bg-gradient-to-br from-[#F2F4F7] to-[#E4E7EC]">
                        <span className="font-mono text-xs font-semibold text-[#475467]">
                          {product.sku}
                        </span>
                        <span className="mt-1 text-[11px] text-[#667085]">{product.category}</span>
                      </div>
                    )}
                    <div className="absolute left-2 top-2 flex flex-col items-start gap-1">
                      {hasOffer && (
                        <span className="inline-flex items-center gap-0.5 rounded-md bg-[#EA580C] px-1.5 py-0.5 text-[10px] font-bold text-white shadow-xs">
                          <Tag className="h-2.5 w-2.5" />
                          {product.offerLabel || `-${discPct}%`}
                        </span>
                      )}
                      {isOrderItem ? (
                        <span className="rounded-md bg-[#5B21B6]/90 px-1.5 py-0.5 text-[10px] font-bold text-white">
                          Por pedido
                        </span>
                      ) : product.isKit ? (
                        <span className="rounded-md bg-[#0F172A]/85 px-1.5 py-0.5 font-mono text-[10px] font-bold text-white">
                          KIT · {product.kitItems?.length || 0}
                        </span>
                      ) : null}
                    </div>
                    {inCart > 0 && (
                      <span className="absolute right-2 top-2 flex h-6 min-w-6 items-center justify-center rounded-md bg-[var(--brand-primary)] px-1.5 font-mono text-xs font-semibold text-white">
                        {inCart}
                      </span>
                    )}
                  </div>
                  <div className="flex flex-1 flex-col justify-between p-3">
                    <div>
                      <p className="text-[11px] text-[#667085] truncate">
                        {product.category} · {product.sku}
                      </p>
                      <h3 className="mt-1 line-clamp-2 text-sm font-semibold text-[#111827] leading-snug">
                        {product.name}
                      </h3>
                    </div>
                    <div className="mt-3 flex items-baseline justify-between gap-2">
                      <div>
                        {hasOffer && (
                          <span className="block font-mono text-[10px] text-[#98A2B3] line-through tabular-nums">
                            {formatCurrency(product.price, currency)}
                          </span>
                        )}
                        <span
                          className={`font-mono text-sm font-bold tabular-nums ${
                            hasOffer ? 'text-[#C2410C]' : 'text-[#111827]'
                          }`}
                        >
                          {formatCurrency(unitPrice, currency)}
                        </span>
                        <span className="block text-[10px] font-medium text-[#667085]">
                          {formatProductTaxBadge(product, settings.taxRate)}
                        </span>
                      </div>
                      <span
                        className={`text-[11px] font-medium tabular-nums text-right ${
                          isOrderItem
                            ? 'text-[#6D28D9]'
                            : outOfStock
                            ? 'text-[#B91C1C]'
                            : lowStock
                            ? 'text-[#B45309]'
                            : 'text-[#667085]'
                        }`}
                      >
                        {isOrderItem
                          ? 'Bajo pedido'
                          : outOfStock
                          ? 'Agotado'
                          : product.isKit
                          ? `${effStock} kits`
                          : `${effStock} disp.`}
                      </span>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Desktop cart panel */}
      <aside className="hidden lg:block lg:col-span-4 sticky top-20 h-[calc(100vh-7rem)] overflow-hidden rounded-xl border border-[#E4E7EC] bg-white">
        {renderCartContent()}
      </aside>

      {/* Mobile cart bar (kept compact for thumb access) */}
      {cart.length > 0 && (
        <div className="fixed bottom-16 left-3 right-3 z-30 lg:hidden">
          <button
            type="button"
            onClick={() => setMobileCartOpen(true)}
            className="flex w-full items-center justify-between rounded-xl bg-[var(--brand-primary)] px-4 py-3 text-sm font-semibold text-white shadow-lg"
          >
            <span className="inline-flex items-center gap-2">
              <ShoppingCart className="h-4 w-4" />
              <span>Ver ticket ({totals.itemCount})</span>
            </span>
            <span className="font-mono tabular-nums">{formatCurrency(totals.total, currency)}</span>
          </button>
        </div>
      )}

      {/* Mobile cart drawer */}
      {mobileCartOpen && (
        <div className="fixed inset-0 z-50 flex flex-col justify-end bg-black/45 lg:hidden">
          <div className="max-h-[85vh] overflow-hidden rounded-t-2xl bg-white">
            <div className="flex justify-end px-4 pt-3">
              <button
                type="button"
                onClick={() => setMobileCartOpen(false)}
                aria-label="Cerrar ticket"
                className="rounded-lg p-2 text-[#667085] hover:bg-[#F2F4F7]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="h-[72vh]">{renderCartContent()}</div>
          </div>
        </div>
      )}

      {/* Incoming Customer Self-Orders Modal */}
      {ordersDrawerOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 overflow-y-auto">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="pos-orders-title"
            className="my-auto w-full max-w-lg rounded-2xl border border-[#E4E7EC] bg-white overflow-hidden"
          >
            <div className="flex items-center justify-between border-b border-[#E4E7EC] px-6 py-4">
              <div>
                <h2 id="pos-orders-title" className="text-lg font-bold text-[#111827] font-display">
                  Pedidos de clientes ({openOrders.length})
                </h2>
                <p className="text-xs text-[#667085]">
                  Carga cualquier pedido directo al ticket para cobrarlo en caja.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setOrdersDrawerOpen(false)}
                aria-label="Cerrar pedidos"
                className="rounded-lg p-1.5 text-[#667085] hover:bg-[#F2F4F7]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="max-h-[62vh] overflow-y-auto p-5 space-y-3">
              {openOrders.length === 0 ? (
                <div className="py-10 text-center space-y-3">
                  <Bell className="mx-auto h-8 w-8 text-[#98A2B3]" />
                  <div>
                    <p className="text-sm font-semibold text-[#111827]">
                      No hay pedidos pendientes en caja
                    </p>
                    <p className="mt-1 text-xs text-[#667085] max-w-xs mx-auto leading-relaxed">
                      Comparte el enlace de <strong>Pedido directo a Caja</strong> para que tus
                      clientes elijan productos y te lleguen aquí al instante.
                    </p>
                  </div>
                  {onOpenShareCatalog && (
                    <button
                      type="button"
                      onClick={() => {
                        setOrdersDrawerOpen(false);
                        onOpenShareCatalog();
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--brand-primary)] px-4 py-2 text-xs font-semibold text-white hover:bg-[var(--brand-primary-hover)]"
                    >
                      <Share2 className="h-3.5 w-3.5" />
                      Obtener enlace para clientes
                    </button>
                  )}
                </div>
              ) : (
                openOrders.map((order) => (
                  <div
                    key={order.id}
                    className={`rounded-xl border p-4 space-y-3 ${
                      order.status === 'loaded'
                        ? 'border-[var(--brand-soft-border)] bg-[var(--brand-soft)]'
                        : 'border-[#E4E7EC] bg-white'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-sm font-bold text-[var(--brand-primary)]">
                            {order.folio}
                          </span>
                          <span className="text-xs font-semibold text-[#111827] truncate">
                            {order.customerName}
                          </span>
                          {order.deliveryMethod && (
                            <span
                              className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                                order.deliveryMethod === 'domicilio'
                                  ? 'bg-[#EDE9FE] text-[#5B21B6]'
                                  : 'bg-[#F2F4F7] text-[#344054]'
                              }`}
                            >
                              {order.deliveryMethod === 'domicilio' ? 'Envío a domicilio' : 'En tienda'}
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 text-[11px] text-[#667085]">
                          {order.itemCount} {order.itemCount === 1 ? 'artículo' : 'artículos'} ·{' '}
                          {new Date(order.createdAt).toLocaleTimeString('es-MX', {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                          {order.customerPhone ? ` · Tel ${order.customerPhone}` : ''}
                          {order.paymentPreference ? ` · Pago: ${order.paymentPreference}` : ''}
                          {order.status === 'loaded' ? ' · En caja' : ''}
                        </p>
                        {order.shippingAddress && (
                          <p className="mt-1 text-xs text-[#344054]">
                            Dirección: <strong>{order.shippingAddress}</strong>
                          </p>
                        )}
                        {order.note && (
                          <p className="mt-1 text-xs text-[#475467] italic">“{order.note}”</p>
                        )}
                      </div>
                      <p className="font-mono text-base font-bold tabular-nums text-[#111827] shrink-0">
                        {formatCurrency(order.estimatedTotal, currency)}
                      </p>
                    </div>

                    <ul className="divide-y divide-[#E4E7EC] rounded-lg border border-[#E4E7EC] bg-white text-xs">
                      {order.items.map((it) => (
                        <li key={it.productId} className="flex items-center justify-between gap-2 px-3 py-1.5">
                          <span className="truncate text-[#344054]">
                            <strong className="font-mono">{it.quantity}×</strong> {it.name}
                          </span>
                          <span className="font-mono text-[#667085] shrink-0">
                            {formatCurrency(it.lineTotal, currency)}
                          </span>
                        </li>
                      ))}
                    </ul>

                    {order.transferReceiptUrl && (
                      <div className="flex items-center gap-3 rounded-lg border border-[#BBF7D0] bg-[#F0FDF4] p-2.5">
                        <button
                          type="button"
                          onClick={() => setPreviewReceiptOrder(order)}
                          aria-label={`Ampliar comprobante del pedido ${order.folio}`}
                          className="h-12 w-12 shrink-0 overflow-hidden rounded-md border border-[#86EFAC] bg-white"
                        >
                          <img
                            src={order.transferReceiptUrl}
                            alt={`Comprobante de transferencia ${order.folio}`}
                            className="h-full w-full object-cover"
                          />
                        </button>
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-semibold text-[#166534]">
                            Comprobante de transferencia adjunto
                          </p>
                          <button
                            type="button"
                            onClick={() => setPreviewReceiptOrder(order)}
                            className="mt-0.5 text-[11px] font-semibold text-[#15803D] hover:underline"
                          >
                            Ver imagen completa
                          </button>
                        </div>
                      </div>
                    )}

                    <div className="flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => onUpdatePendingOrderStatus?.(order.id, 'cancelled')}
                        className="rounded-lg border border-[#D0D5DD] bg-white px-3 py-1.5 text-xs font-semibold text-[#B91C1C] hover:bg-[#FEF2F2]"
                      >
                        Descartar
                      </button>
                      <button
                        type="button"
                        onClick={() => handleLoadPendingOrder(order)}
                        className="rounded-lg bg-[var(--brand-primary)] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[var(--brand-primary-hover)]"
                      >
                        Cargar en caja
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>

            {onOpenShareCatalog && openOrders.length > 0 && (
              <div className="border-t border-[#E4E7EC] bg-[#F9FAFB] px-5 py-3 flex items-center justify-between gap-3">
                <span className="text-[11px] text-[#667085]">
                  Comparte el enlace de pedido con nuevos clientes.
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setOrdersDrawerOpen(false);
                    onOpenShareCatalog();
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#D0D5DD] bg-white px-3 py-1.5 text-xs font-semibold text-[#111827] hover:bg-[#F9FAFB] whitespace-nowrap"
                >
                  <Share2 className="h-3.5 w-3.5 text-[var(--brand-primary)]" />
                  Ver enlace
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Checkout Modal */}
      {checkoutOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 overflow-y-auto">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="checkout-modal-title"
            className="my-auto w-full max-w-lg rounded-xl border border-[#E4E7EC] bg-white overflow-hidden"
          >
            <div className="flex items-center justify-between border-b border-[#E4E7EC] px-6 py-4">
              <div>
                <h2 id="checkout-modal-title" className="text-lg font-bold text-[#111827] font-display">
                  Finalizar cobro
                </h2>
                <p className="text-xs text-[#667085] font-mono tabular-nums">
                  Total a cobrar: {formatCurrency(totals.total, currency)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCheckoutOpen(false)}
                aria-label="Cerrar ventana de cobro"
                className="rounded-lg p-1.5 text-[#667085] hover:bg-[#F2F4F7]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleConfirmCheckout} className="p-6 space-y-5 max-h-[80vh] overflow-y-auto">
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {(
                  [
                    { id: 'efectivo', label: 'Efectivo', icon: Banknote, show: settings.enableCash },
                    { id: 'tarjeta', label: 'Terminal', icon: CreditCard, show: settings.enableCardTerminal },
                    {
                      id: 'pasarela',
                      label: 'Pasarela web',
                      icon: Wallet,
                      show: settings.enableStripe || settings.enableMercadoPago,
                    },
                    { id: 'transferencia', label: 'SPEI / Banco', icon: Building2, show: settings.enableTransfer },
                    { id: 'credito', label: 'Crédito / Abonos', icon: Share2, show: true },
                  ] as const
                )
                  .filter((m) => m.show)
                  .map(({ id, label, icon: Icon }) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => {
                        setPaymentMethod(id);
                        setCheckoutError(null);
                      }}
                      className={`flex flex-col items-center justify-center gap-1.5 rounded-lg border px-3 py-3 text-xs font-semibold transition-colors ${
                        paymentMethod === id
                          ? 'border-[var(--brand-primary)] bg-[var(--brand-soft)] text-[var(--brand-primary)]'
                          : 'border-[#E4E7EC] bg-white text-[#344054] hover:bg-[#F9FAFB]'
                      }`}
                    >
                      <Icon className="h-4 w-4" />
                      <span className="whitespace-nowrap">{label}</span>
                    </button>
                  ))}
              </div>

              {paymentMethod !== 'credito' && customers.length > 0 && (
                <div>
                  <label htmlFor="sale-customer-optional" className="block text-xs font-medium text-[#344054]">
                    Cliente (opcional, para ticket por WhatsApp)
                  </label>
                  <select
                    id="sale-customer-optional"
                    value={selectedCustomerId}
                    onChange={(e) => setSelectedCustomerId(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-[#D0D5DD] bg-white px-3 py-2 text-sm text-[#111827]"
                  >
                    <option value="">Público general</option>
                    {customers.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} · {c.phone}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {paymentMethod === 'efectivo' && (
                <div className="space-y-3 rounded-lg border border-[#E4E7EC] bg-[#F9FAFB] p-4">
                  <label htmlFor="cash-tendered" className="block text-sm font-medium text-[#344054]">
                    Efectivo recibido ({currency})
                  </label>
                  <input
                    id="cash-tendered"
                    type="number"
                    min={0}
                    step="0.01"
                    value={cashTendered}
                    onChange={(e) => setCashTendered(e.target.value)}
                    className="w-full rounded-lg border border-[#D0D5DD] bg-white px-3.5 py-2.5 font-mono text-base tabular-nums text-[#111827] focus:border-[var(--brand-primary)] focus:outline-none"
                  />
                  {(() => {
                    const c = calculateCashChange(totals.total, Number(cashTendered) || 0);
                    return c.valid ? (
                      <p className="text-sm font-semibold text-[#15803D] font-mono tabular-nums">
                        Cambio a entregar: {formatCurrency(c.change, currency)}
                      </p>
                    ) : (
                      <p className="text-xs font-medium text-[#B91C1C] font-mono tabular-nums">
                        Falta cubrir: {formatCurrency(c.shortfall, currency)}
                      </p>
                    );
                  })()}
                </div>
              )}

              {paymentMethod === 'pasarela' && (
                <div className="space-y-3 rounded-lg border border-[#E4E7EC] bg-[#F9FAFB] p-4">
                  <p className="text-xs font-medium text-[#475467]">
                    Pasarela integrada · Modo prueba local si no hay llaves en servidor
                  </p>
                  <div>
                    <label htmlFor="sale-card-num" className="block text-xs font-medium text-[#344054]">
                      Número de tarjeta
                    </label>
                    <input
                      id="sale-card-num"
                      type="text"
                      inputMode="numeric"
                      value={cardNumber}
                      onChange={(e) => setCardNumber(e.target.value)}
                      placeholder="4242 4242 4242 4242"
                      className="mt-1 w-full rounded-lg border border-[#D0D5DD] bg-white px-3 py-2 font-mono text-sm text-[#111827]"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="sale-card-exp" className="block text-xs font-medium text-[#344054]">
                        Vencimiento (MM/AA)
                      </label>
                      <input
                        id="sale-card-exp"
                        type="text"
                        value={cardExpiry}
                        onChange={(e) => setCardExpiry(e.target.value)}
                        placeholder="12/29"
                        className="mt-1 w-full rounded-lg border border-[#D0D5DD] bg-white px-3 py-2 font-mono text-sm text-[#111827]"
                      />
                    </div>
                    <div>
                      <label htmlFor="sale-card-cvv" className="block text-xs font-medium text-[#344054]">
                        CVV
                      </label>
                      <input
                        id="sale-card-cvv"
                        type="password"
                        inputMode="numeric"
                        maxLength={4}
                        value={cardCvv}
                        onChange={(e) => setCardCvv(e.target.value)}
                        placeholder="123"
                        className="mt-1 w-full rounded-lg border border-[#D0D5DD] bg-white px-3 py-2 font-mono text-sm text-[#111827]"
                      />
                    </div>
                  </div>
                </div>
              )}

              {paymentMethod === 'transferencia' && (
                <div className="rounded-lg border border-[#E4E7EC] bg-[#F9FAFB] p-4 space-y-1 text-sm">
                  <p className="font-semibold text-[#111827]">
                    {settings.bankName || 'Cuenta bancaria no configurada'}
                  </p>
                  <p className="font-mono text-xs text-[#344054]">
                    CLABE / Cuenta: {settings.bankAccount || '—'}
                  </p>
                  <p className="text-xs text-[#667085]">
                    Beneficiario: {settings.beneficiary || businessName}
                  </p>
                </div>
              )}

              {paymentMethod === 'credito' && (
                <div className="space-y-3 rounded-lg border border-[#E4E7EC] bg-[#F9FAFB] p-4">
                  <div>
                    <label htmlFor="credit-customer" className="block text-xs font-medium text-[#344054]">
                      Cliente con línea de crédito
                    </label>
                    <select
                      id="credit-customer"
                      value={selectedCustomerId}
                      onChange={(e) => setSelectedCustomerId(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-[#D0D5DD] bg-white px-3 py-2 text-sm text-[#111827]"
                    >
                      <option value="">Selecciona un cliente...</option>
                      {customers.map((c) => {
                        const disp = c.creditLimit - c.usedCredit;
                        return (
                          <option key={c.id} value={c.id}>
                            {c.name} — Disp. {formatCurrency(disp, currency)}
                          </option>
                        );
                      })}
                    </select>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="credit-down" className="block text-xs font-medium text-[#344054]">
                        Enganche hoy ({currency})
                      </label>
                      <input
                        id="credit-down"
                        type="number"
                        min={0}
                        max={totals.total}
                        step="0.01"
                        value={downPayment}
                        onChange={(e) => setDownPayment(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-[#D0D5DD] bg-white px-3 py-2 font-mono text-sm text-[#111827]"
                      />
                    </div>
                    <div>
                      <label htmlFor="credit-count" className="block text-xs font-medium text-[#344054]">
                        Número de abonos
                      </label>
                      <input
                        id="credit-count"
                        type="number"
                        min={1}
                        max={36}
                        value={installmentCount}
                        onChange={(e) => setInstallmentCount(Math.max(1, Number(e.target.value) || 1))}
                        className="mt-1 w-full rounded-lg border border-[#D0D5DD] bg-white px-3 py-2 font-mono text-sm text-[#111827]"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="credit-freq" className="block text-xs font-medium text-[#344054]">
                        Frecuencia
                      </label>
                      <select
                        id="credit-freq"
                        value={frequency}
                        onChange={(e) => setFrequency(e.target.value as CreditFrequency)}
                        className="mt-1 w-full rounded-lg border border-[#D0D5DD] bg-white px-3 py-2 text-sm text-[#111827]"
                      >
                        <option value="semanal">Semanal</option>
                        <option value="quincenal">Quincenal</option>
                        <option value="mensual">Mensual</option>
                      </select>
                    </div>
                    <div>
                      <label htmlFor="credit-rate" className="block text-xs font-medium text-[#344054]">
                        Interés (%)
                      </label>
                      <input
                        id="credit-rate"
                        type="number"
                        min={0}
                        max={60}
                        step="0.5"
                        value={interestRate}
                        onChange={(e) => setInterestRate(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-[#D0D5DD] bg-white px-3 py-2 font-mono text-sm text-[#111827]"
                      />
                    </div>
                  </div>
                  <div className="border-t border-[#E4E7EC] pt-2.5 text-xs text-[#344054] flex flex-wrap justify-between gap-2">
                    <span>
                      Saldo a financiar:{' '}
                      <strong className="font-mono tabular-nums">
                        {formatCurrency(creditPreview.balance, currency)}
                      </strong>
                    </span>
                    <span>
                      {installmentCount} pagos de{' '}
                      <strong className="font-mono tabular-nums">
                        {formatCurrency(creditPreview.installmentAmount, currency)}
                      </strong>
                    </span>
                  </div>
                </div>
              )}

              {/* Fulfillment / Shipping tracking toggle */}
              <div className="space-y-3 rounded-xl border border-[#E4E7EC] bg-[#F9FAFB] p-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 text-xs font-semibold text-[#344054]">
                    <Truck className="h-3.5 w-3.5 text-[#6D28D9]" />
                    Tipo de entrega
                  </span>
                  {cart.some((i) => i.product.isBackorder) && (
                    <span className="text-[10px] font-semibold text-[#6D28D9]">
                      Incluye producto por pedido
                    </span>
                  )}
                </div>
                <div className="grid grid-cols-2 gap-1.5" role="radiogroup" aria-label="Tipo de entrega">
                  <button
                    type="button"
                    role="radio"
                    aria-checked={fulfillmentType === 'inmediata'}
                    onClick={() => setFulfillmentType('inmediata')}
                    className={`rounded-lg border px-3 py-2 text-xs font-semibold transition-colors ${
                      fulfillmentType === 'inmediata'
                        ? 'border-[var(--brand-primary)] bg-white text-[var(--brand-primary)]'
                        : 'border-[#E4E7EC] bg-transparent text-[#475467] hover:bg-white'
                    }`}
                  >
                    Entrega inmediata
                  </button>
                  <button
                    type="button"
                    role="radio"
                    aria-checked={fulfillmentType === 'pedido'}
                    onClick={() => setFulfillmentType('pedido')}
                    className={`rounded-lg border px-3 py-2 text-xs font-semibold transition-colors ${
                      fulfillmentType === 'pedido'
                        ? 'border-[#6D28D9] bg-white text-[#5B21B6]'
                        : 'border-[#E4E7EC] bg-transparent text-[#475467] hover:bg-white'
                    }`}
                  >
                    Por pedido / Envío
                  </button>
                </div>
                {fulfillmentType === 'pedido' && (
                  <div className="space-y-2.5 pt-1">
                    <div>
                      <label htmlFor="checkout-ship-status" className="block text-xs font-medium text-[#344054]">
                        Estado inicial del envío
                      </label>
                      <select
                        id="checkout-ship-status"
                        value={shippingStatus}
                        onChange={(e) => setShippingStatus(e.target.value as ShippingStatus)}
                        className="mt-1 w-full rounded-lg border border-[#D0D5DD] bg-white px-3 py-2 text-xs font-medium text-[#111827]"
                      >
                        {SHIPPING_STATUS_OPTIONS.map((opt) => (
                          <option key={opt.id} value={opt.id}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <label htmlFor="checkout-carrier" className="block text-xs font-medium text-[#344054]">
                          Paquetería / envío
                        </label>
                        <input
                          id="checkout-carrier"
                          type="text"
                          maxLength={60}
                          value={shippingCarrier}
                          onChange={(e) => setShippingCarrier(e.target.value)}
                          placeholder="Ej. Estafeta, DHL..."
                          className="mt-1 w-full rounded-lg border border-[#D0D5DD] bg-white px-2.5 py-1.5 text-xs text-[#111827]"
                        />
                      </div>
                      <div>
                        <label htmlFor="checkout-tracking" className="block text-xs font-medium text-[#344054]">
                          No. de guía (opc.)
                        </label>
                        <input
                          id="checkout-tracking"
                          type="text"
                          maxLength={80}
                          value={trackingNumber}
                          onChange={(e) => setTrackingNumber(e.target.value)}
                          placeholder="Ej. 123456789"
                          className="mt-1 w-full rounded-lg border border-[#D0D5DD] bg-white px-2.5 py-1.5 font-mono text-xs text-[#111827]"
                        />
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <label htmlFor="checkout-eta" className="block text-xs font-medium text-[#344054]">
                          Entrega estimada
                        </label>
                        <input
                          id="checkout-eta"
                          type="date"
                          value={estimatedDelivery}
                          onChange={(e) => setEstimatedDelivery(e.target.value)}
                          className="mt-1 w-full rounded-lg border border-[#D0D5DD] bg-white px-2.5 py-1.5 text-xs text-[#111827]"
                        />
                      </div>
                      <div>
                        <label htmlFor="checkout-ship-notes" className="block text-xs font-medium text-[#344054]">
                          Nota de envío
                        </label>
                        <input
                          id="checkout-ship-notes"
                          type="text"
                          maxLength={240}
                          value={shippingNotes}
                          onChange={(e) => setShippingNotes(e.target.value)}
                          placeholder="Ej. Color negro, entrega..."
                          className="mt-1 w-full rounded-lg border border-[#D0D5DD] bg-white px-2.5 py-1.5 text-xs text-[#111827]"
                        />
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {checkoutError && (
                <p role="alert" className="text-sm font-medium text-[#B91C1C]">
                  {checkoutError}
                </p>
              )}

              <div className="flex items-center justify-end gap-3 border-t border-[#E4E7EC] pt-4">
                <button
                  type="button"
                  onClick={() => setCheckoutOpen(false)}
                  className="rounded-lg border border-[#D0D5DD] bg-white px-4 py-2.5 text-sm font-semibold text-[#344054] hover:bg-[#F9FAFB]"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-[var(--brand-primary)] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[var(--brand-primary-hover)]"
                >
                  Confirmar venta
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Printable & WhatsApp Receipt Modal */}
      {receiptSale && (() => {
        const waText = formatSaleTicketWhatsApp(receiptSale, currency, settings.ticket, businessName);
        const waUrl = buildWhatsAppUrl(whatsappPhone, waText, ticketConfig.whatsappCountryCode);
        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 overflow-y-auto">
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="receipt-title"
              className="my-auto w-full max-w-md rounded-xl border border-[#E4E7EC] bg-white p-5"
            >
              <div className="flex items-center justify-between gap-3 mb-3">
                <div>
                  <h2 id="receipt-title" className="text-lg font-bold text-[#111827] font-display">
                    Ticket de venta
                  </h2>
                  <p className="text-xs text-[#667085]">
                    Folio {receiptSale.folio} · Imprimir o enviar por WhatsApp
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setReceiptSale(null)}
                  aria-label="Cerrar ticket"
                  className="rounded-lg p-1.5 text-[#667085] hover:bg-[#F2F4F7]"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <div className="max-h-[50vh] overflow-y-auto rounded-lg bg-[#F6F7F9] p-3">
                <TicketPreview
                  sale={receiptSale}
                  currency={currency}
                  ticket={settings.ticket}
                  branding={settings.branding}
                  fallbackBusinessName={businessName}
                  printable
                />
              </div>

              <div className="mt-4">
                <label htmlFor="receipt-wa-phone" className="block text-xs font-medium text-[#344054]">
                  WhatsApp del cliente (con o sin código +{ticketConfig.whatsappCountryCode})
                </label>
                <input
                  id="receipt-wa-phone"
                  type="tel"
                  inputMode="tel"
                  value={whatsappPhone}
                  onChange={(e) => setWhatsappPhone(e.target.value)}
                  placeholder="Ej. 55 4120 8891"
                  className="mt-1 w-full rounded-lg border border-[#D0D5DD] bg-white px-3 py-2 font-mono text-sm text-[#111827] focus:border-[var(--brand-primary)] focus:outline-none"
                />
              </div>

              <a
                href={waUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-3 flex w-full items-center justify-center gap-2 rounded-lg bg-[#16A34A] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#15803D] transition-colors"
              >
                <MessageCircle className="h-4 w-4" />
                <span>Enviar ticket por WhatsApp</span>
              </a>

              <div className="mt-2.5 grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#D0D5DD] bg-white px-3 py-2 text-xs font-semibold text-[#111827] hover:bg-[#F9FAFB]"
                >
                  <Printer className="h-3.5 w-3.5" />
                  Imprimir ({ticketConfig.paperWidth})
                </button>
                <button
                  type="button"
                  onClick={shareReceiptText}
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#D0D5DD] bg-white px-3 py-2 text-xs font-semibold text-[#111827] hover:bg-[#F9FAFB]"
                >
                  {copiedTicket ? <Check className="h-3.5 w-3.5 text-[#15803D]" /> : <Share2 className="h-3.5 w-3.5" />}
                  {copiedTicket ? 'Copiado' : 'Copiar texto'}
                </button>
              </div>
              <button
                type="button"
                onClick={() => setReceiptSale(null)}
                className="mt-2.5 w-full rounded-lg bg-[var(--brand-primary)] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[var(--brand-primary-hover)]"
              >
                Nueva venta
              </button>
            </div>
          </div>
        );
      })()}

      {/* Full-size Transfer Receipt Lightbox Modal */}
      {previewReceiptOrder?.transferReceiptUrl && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/75 p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="receipt-img-title"
            className="w-full max-w-lg overflow-hidden rounded-2xl border border-[#E4E7EC] bg-white shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-[#E4E7EC] px-5 py-3.5">
              <div>
                <h2 id="receipt-img-title" className="text-sm font-bold text-[#111827] font-display">
                  Comprobante de transferencia · {previewReceiptOrder.folio}
                </h2>
                <p className="text-xs text-[#667085]">
                  {previewReceiptOrder.customerName} ·{' '}
                  {formatCurrency(previewReceiptOrder.estimatedTotal, currency)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewReceiptOrder(null)}
                aria-label="Cerrar comprobante"
                className="rounded-lg p-1.5 text-[#667085] hover:bg-[#F2F4F7]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="bg-[#F8FAFC] p-4 flex items-center justify-center max-h-[70vh] overflow-auto">
              <img
                src={previewReceiptOrder.transferReceiptUrl}
                alt={`Comprobante de transferencia de ${previewReceiptOrder.customerName}`}
                className="max-h-[62vh] w-auto rounded-lg object-contain border border-[#E4E7EC] bg-white"
              />
            </div>
            <div className="flex justify-end border-t border-[#E4E7EC] px-5 py-3">
              <button
                type="button"
                onClick={() => setPreviewReceiptOrder(null)}
                className="rounded-lg bg-[var(--brand-primary)] px-4 py-2 text-xs font-semibold text-white hover:bg-[var(--brand-primary-hover)]"
              >
                Listo
              </button>
            </div>
          </div>
        </div>
      )}
      </div>
    </div>
  );
};
