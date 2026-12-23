export type LicenseStatus = 'active' | 'suspended' | 'expired';
export type LicensePlan = 'mensual' | 'anual' | 'vitalicio';
export type UserRole = 'owner' | 'manager' | 'cashier';
export type CurrencyCode = 'MXN' | 'USD' | 'COP' | 'ARS' | 'EUR';
export type PaymentMethodSale = 'efectivo' | 'tarjeta' | 'pasarela' | 'transferencia' | 'credito';
export type PaymentMethodAbono = 'efectivo' | 'tarjeta' | 'stripe' | 'mercadopago' | 'transferencia';
export type CreditFrequency = 'semanal' | 'quincenal' | 'mensual';
export type CreditStatus = 'activo' | 'vencido' | 'liquidado';
export type ActiveTab = 'pos' | 'inventory' | 'credits' | 'sales' | 'users' | 'gateway' | 'licenses';

export interface Tenant {
  id: string;
  businessName: string;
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
  email: string;
  name: string;
  role: UserRole;
  active: boolean;
  pin?: string;
  createdAt: string;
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
  creditLimit: number;
  usedCredit: number;
  notes?: string;
  createdAt: string;
}

export interface SaleLineItem {
  productId: string;
  name: string;
  sku: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
}

export interface Sale {
  id: string;
  folio: string;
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
  updatedAt: string;
}

export interface TenantDatabase {
  products: Product[];
  customers: Customer[];
  sales: Sale[];
  credits: CreditAccount[];
  payments: PaymentRecord[];
  members: TenantMember[];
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
}

export interface PublicCatalog {
  id: string;
  businessName: string;
  tagline: string;
  contactPhone: string;
  whatsappCountryCode: string;
  currency: CurrencyCode;
  mercadoPagoLink?: string;
  enabled: boolean;
  products: PublicCatalogProduct[];
  updatedAt: string;
}

