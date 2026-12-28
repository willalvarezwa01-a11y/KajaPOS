export type LicenseStatus = 'active' | 'suspended' | 'expired';
export type LicensePlan = 'mensual' | 'anual' | 'vitalicio';
export type UserRole = 'owner' | 'manager' | 'cashier';
export type CurrencyCode = 'MXN' | 'USD' | 'COP' | 'ARS' | 'EUR';
export type PaymentMethodSale = 'efectivo' | 'tarjeta' | 'pasarela' | 'transferencia' | 'credito';
export type PaymentMethodAbono = 'efectivo' | 'tarjeta' | 'stripe' | 'mercadopago' | 'transferencia';
export type CreditFrequency = 'semanal' | 'quincenal' | 'mensual';
export type CreditStatus = 'activo' | 'vencido' | 'liquidado';
export type ProductTaxMode = 'excluded' | 'included' | 'exempt';
export type FulfillmentType = 'inmediata' | 'pedido';
export type ShippingStatus = 'por_pedir' | 'solicitado' | 'en_transito' | 'listo' | 'entregado' | 'cancelado';
export type OrderDeliveryMethod = 'tienda' | 'domicilio';
export type OrderPaymentPreference = 'caja' | 'mercadopago' | 'transferencia';
export type ActiveTab = 'pos' | 'inventory' | 'credits' | 'sales' | 'users' | 'gateway';
export type BrandingHeaderStyle = 'light' | 'dark' | 'brand';
export type BrandingSidebarStyle = 'light' | 'dark' | 'tinted';
export type BrandingCornerStyle = 'sharp' | 'medium' | 'soft';
export type BrandingDensity = 'comfortable' | 'compact';

export interface Tenant {
  id: string;
  businessName: string;
  clientUsername?: string;
  licenseKey: string;
  status: LicenseStatus;
  plan: LicensePlan;
  ownerEmail: string;
  ownerUid: string;
  maxUsers: number;
  currency: CurrencyCode;
  monthlyFee: number;
  expiresAt: string;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface TenantMember {
  id: string;
  uid?: string;
  email?: string;
  name: string;
  username?: string;
  passwordHash?: string;
  passwordSalt?: string;
  role: UserRole;
  active: boolean;
  pin?: string;
  createdAt: string;
}

export interface ProductKitItem {
  productId: string;
  name: string;
  quantity: number;
}

export interface Product {
  id: string;
  name: string;
  sku: string;
  category: string;
  cost: number;
  price: number;
  stock: number;
  minStock: number;
  imageUrl?: string;
  images?: string[];
  description?: string;
  taxMode?: ProductTaxMode;
  taxRate?: number;
  offerEnabled?: boolean;
  offerPrice?: number;
  offerLabel?: string;
  isKit?: boolean;
  kitItems?: ProductKitItem[];
  isBackorder?: boolean;
  leadTime?: string;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CartItem {
  product: Product;
  quantity: number;
}

export interface Customer {
  id: string;
  name: string;
  phone: string;
  email?: string;
  address?: string;
  accountId?: string;
  creditLimit: number;
  usedCredit: number;
  notes?: string;
  createdAt: string;
}

export interface SaleLineItem {
  productId: string;
  name: string;
  sku: string;
  description?: string;
  quantity: number;
  unitPrice: number;
  originalUnitPrice?: number;
  offerLabel?: string;
  lineTotal: number;
  taxMode?: ProductTaxMode;
  taxRate?: number;
  isBackorder?: boolean;
  leadTime?: string;
}

export interface Sale {
  id: string;
  folio: string;
  pendingOrderId?: string;
  customerId?: string;
  customerName: string;
  customerPhone?: string;
  cashierName: string;
  cashierUid: string;
  subtotal: number;
  discount: number;
  tax: number;
  total: number;
  amountPaid?: number;
  changeDue?: number;
  paymentMethod: PaymentMethodSale;
  status: 'completada' | 'credito_activo' | 'cancelada';
  itemCount: number;
  itemsSummary: string;
  items?: SaleLineItem[];
  fulfillmentType?: FulfillmentType;
  shippingStatus?: ShippingStatus;
  shippingCarrier?: string;
  trackingNumber?: string;
  estimatedDelivery?: string;
  shippingNotes?: string;
  shippingUpdatedAt?: string;
  createdAt: string;
}

export interface Installment {
  number: number;
  dueDate: string;
  amount: number;
  paidAmount: number;
  status: 'pendiente' | 'parcial' | 'pagado';
}

export interface CreditAccount {
  id: string;
  saleFolio: string;
  customerId: string;
  customerName: string;
  principal: number;
  downPayment: number;
  interestRate: number;
  totalAmount: number;
  paidAmount: number;
  balance: number;
  frequency: CreditFrequency;
  installmentCount: number;
  installmentAmount: number;
  nextDueDate: string;
  status: CreditStatus;
  installments: Installment[];
  createdAt: string;
  updatedAt: string;
}

export interface PaymentRecord {
  id: string;
  creditId: string;
  customerName: string;
  amount: number;
  method: PaymentMethodAbono;
  reference: string;
  receivedBy: string;
  receivedByUid: string;
  mode: 'live' | 'sandbox';
  createdAt: string;
}

export type TicketPaperWidth = '58mm' | '80mm';

export interface TicketCustomization {
  businessName: string;
  headerLine: string;
  footerMessage: string;
  contactPhone: string;
  whatsappCountryCode: string;
  paperWidth: TicketPaperWidth;
  showLogoInitials: boolean;
  showCashier: boolean;
  showCustomer: boolean;
  showItemsBreakdown: boolean;
  showTaxBreakdown: boolean;
  showPaymentMethod: boolean;
  showThankYou: boolean;
  whatsappIntro: string;
}

export interface PosBranding {
  brandName?: string;
  tagline?: string;
  logoUrl?: string;
  primaryColor: string;
  accentColor?: string;
  headerStyle: BrandingHeaderStyle;
  sidebarStyle: BrandingSidebarStyle;
  cornerStyle: BrandingCornerStyle;
  density?: BrandingDensity;
  showLogoInPos: boolean;
  showLogoInCatalog: boolean;
  showLogoInTicket: boolean;
  welcomeMessage?: string;
  socialInstagram?: string;
  socialFacebook?: string;
}

export interface PaymentSettings {
  enableCash: boolean;
  enableCardTerminal: boolean;
  enableStripe: boolean;
  stripePublicKey: string;
  enableMercadoPago: boolean;
  mercadoPagoLink: string;
  enableTransfer: boolean;
  bankName: string;
  bankAccount: string;
  beneficiary: string;
  taxEnabled: boolean;
  taxRate: number;
  ticket?: TicketCustomization;
  branding?: PosBranding;
  updatedAt: string;
}

export interface CashClosure {
  id: string;
  folio: string;
  closedByMemberId: string;
  closedByName: string;
  closedByUsername: string;
  openedAt: string;
  closedAt: string;
  openingFloat: number;
  salesCount: number;
  cashSales: number;
  cardSales: number;
  transferSales: number;
  creditSales: number;
  totalSales: number;
  expectedCash: number;
  countedCash: number;
  difference: number;
  notes?: string;
}

export interface TenantDatabase {
  products: Product[];
  customers: Customer[];
  sales: Sale[];
  credits: CreditAccount[];
  payments: PaymentRecord[];
  members: TenantMember[];
  cashClosures?: CashClosure[];
  settings: PaymentSettings;
}

export interface LicenseEvaluation {
  usable: boolean;
  reason: 'ok' | 'suspended' | 'expired';
  label: string;
  daysLeft: number | null;
}

export interface CartTotals {
  subtotal: number;
  discount: number;
  taxableBase: number;
  tax: number;
  taxAdded?: number;
  taxIncluded?: number;
  total: number;
  itemCount: number;
}

export interface PublicCatalogProduct {
  id: string;
  name: string;
  sku: string;
  category: string;
  price: number;
  stock: number;
  imageUrl?: string;
  images?: string[];
  description?: string;
  taxMode?: ProductTaxMode;
  taxRate?: number;
  offerEnabled?: boolean;
  offerPrice?: number;
  offerLabel?: string;
  isBackorder?: boolean;
  leadTime?: string;
}

export interface PublicCatalog {
  id: string;
  businessName: string;
  tagline: string;
  contactPhone: string;
  whatsappCountryCode: string;
  currency: CurrencyCode;
  mercadoPagoLink?: string;
  enableTransfer?: boolean;
  transferBank?: string;
  transferAccount?: string;
  transferBeneficiary?: string;
  logoUrl?: string;
  primaryColor?: string;
  accentColor?: string;
  headerStyle?: BrandingHeaderStyle;
  cornerStyle?: BrandingCornerStyle;
  socialInstagram?: string;
  socialFacebook?: string;
  enabled: boolean;
  products: PublicCatalogProduct[];
  updatedAt: string;
}

export type PendingOrderStatus = 'pending' | 'loaded' | 'paid' | 'cancelled';

export interface PendingOrderItem {
  productId: string;
  name: string;
  sku: string;
  description?: string;
  quantity: number;
  unitPrice: number;
  originalUnitPrice?: number;
  offerLabel?: string;
  lineTotal: number;
}

export interface PendingOrder {
  id: string;
  folio: string;
  tenantId: string;
  customerAccountId?: string;
  customerName: string;
  customerPhone?: string;
  customerEmail?: string;
  deliveryMethod?: OrderDeliveryMethod;
  shippingAddress?: string;
  paymentPreference?: OrderPaymentPreference;
  transferReceiptUrl?: string;
  note?: string;
  items: PendingOrderItem[];
  itemCount: number;
  estimatedTotal: number;
  currency: CurrencyCode;
  status: PendingOrderStatus;
  shippingStatus?: ShippingStatus;
  shippingCarrier?: string;
  trackingNumber?: string;
  estimatedDelivery?: string;
  saleFolio?: string;
  createdAt: string;
  updatedAt?: string;
}

export interface StoreCustomerAccount {
  id: string;
  tenantId: string;
  phoneHash: string;
  name: string;
  phone: string;
  email?: string;
  shippingAddress?: string;
  favorites?: string[];
  orderIds?: string[];
  createdAt: string;
  updatedAt: string;
}

export interface ShippingStatusEvent {
  status: ShippingStatus;
  label: string;
  note?: string;
  carrier?: string;
  trackingNumber?: string;
  createdAt: string;
}

export interface StoreOrderTracking {
  id: string;
  folio: string;
  tenantId: string;
  itemCount: number;
  estimatedTotal: number;
  currency: CurrencyCode;
  deliveryMethod?: OrderDeliveryMethod;
  status: PendingOrderStatus;
  shippingStatus?: ShippingStatus;
  shippingCarrier?: string;
  trackingNumber?: string;
  estimatedDelivery?: string;
  saleFolio?: string;
  itemsSummary?: string;
  hasTransferReceipt?: boolean;
  statusHistory?: ShippingStatusEvent[];
  createdAt: string;
  updatedAt?: string;
}

export interface AppReleaseManifest {
  versionCode: number;
  versionName: string;
  notes: string;
  vendedorApkUrl?: string;
  tiendaApkUrl?: string;
  adminApkUrl?: string;
  publishedBy?: string;
  updatedAt: string;
  source?: 'firestore' | 'github' | 'local';
}
