import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import type {
  AppReleaseManifest,
  CashClosure,
  CreditAccount,
  Customer,
  PaymentRecord,
  PaymentSettings,
  PendingOrder,
  PendingOrderStatus,
  Product,
  PublicCatalog,
  Sale,
  ShippingStatus,
  ShippingStatusEvent,
  StoreCustomerAccount,
  StoreOrderTracking,
  Tenant,
  TenantMember,
} from '../types/pos';
import {
  appendShippingStatusHistory,
  deriveCustomerCredentialIds,
  generateSalt,
  getShippingStatusMeta,
  GITHUB_APK_RELEASES_API_URL,
  isSuperAdminEmail,
  normalizeCustomerPhone,
  parseGitHubReleaseToApkManifest,
  type GitHubReleasePayloadLike,
} from '../utils/posMath';

function requireDb() {
  if (!db) {
    throw new Error('Firebase no está configurado en este entorno.');
  }
  return db;
}

export async function ensureAdminMarker(uid: string, email: string) {
  if (!isSuperAdminEmail(email)) return;
  if (!db) return;
  const path = `admins/${uid}`;
  try {
    const ref = doc(db, 'admins', uid);
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, { email, grantedAt: new Date().toISOString() });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchAllTenantsForAdmin(): Promise<Tenant[]> {
  if (!db) return [];
  const path = 'tenants';
  try {
    const q = query(collection(db, path), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Tenant, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchUserTenants(uid: string): Promise<Tenant[]> {
  if (!db) return [];
  const path = 'tenants';
  try {
    const q = query(collection(db, path), where('ownerUid', '==', uid), limit(25));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Tenant, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export function subscribeTenantLicense(
  tenantId: string,
  onUpdate: (tenant: Tenant | null) => void
): Unsubscribe {
  if (!db) return () => {};
  const path = `tenants/${tenantId}`;
  return onSnapshot(
    doc(db, 'tenants', tenantId),
    (snap) => {
      if (!snap.exists()) {
        onUpdate(null);
        return;
      }
      onUpdate({ id: snap.id, ...(snap.data() as Omit<Tenant, 'id'>) });
    },
    (error) => {
      handleFirestoreError(error, OperationType.GET, path);
    }
  );
}

export async function saveTenantToCloud(tenant: Tenant, ownerMember?: TenantMember) {
  const path = `tenants/${tenant.id}`;
  try {
    const firestore = requireDb();
    const { id, ...payload } = tenant;
    const cleanPayload: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(payload)) {
      if (v !== undefined) cleanPayload[k] = v;
    }
    if (ownerMember) {
      const batch = writeBatch(firestore);
      batch.set(doc(firestore, 'tenants', id), cleanPayload);
      const { id: memberId, ...memberData } = ownerMember;
      batch.set(doc(firestore, 'tenants', id, 'members', memberId), memberData);
      await batch.commit();
    } else {
      await setDoc(doc(firestore, 'tenants', id), cleanPayload);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function subscribeAllTenantsForAdmin(
  onUpdate: (tenants: Tenant[]) => void,
  onError?: (error: unknown) => void
): Unsubscribe {
  if (!db) return () => {};
  const path = 'tenants';
  const q = query(collection(db, path), limit(100));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Tenant, 'id'>) }));
      onUpdate(list);
    },
    (error) => {
      if (onError) onError(error);
      else handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function updateTenantStatusCloud(
  tenantId: string,
  patch: Partial<
    Pick<
      Tenant,
      | 'status'
      | 'expiresAt'
      | 'plan'
      | 'maxUsers'
      | 'notes'
      | 'monthlyFee'
      | 'currency'
      | 'businessName'
      | 'clientUsername'
      | 'ownerEmail'
      | 'licenseKey'
    >
  >
) {
  const path = `tenants/${tenantId}`;
  try {
    const firestore = requireDb();
    const cleanPatch: Record<string, unknown> = { updatedAt: new Date().toISOString() };
    for (const [k, v] of Object.entries(patch)) {
      if (v !== undefined) cleanPatch[k] = v;
    }
    await updateDoc(doc(firestore, 'tenants', tenantId), cleanPatch);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteTenantCloud(tenantId: string) {
  const path = `tenants/${tenantId}`;
  try {
    const firestore = requireDb();
    await deleteDoc(doc(firestore, 'tenants', tenantId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function loadTenantDatabaseFromCloud(tenantId: string) {
  const base = `tenants/${tenantId}`;
  try {
    const firestore = requireDb();
    const [prodSnap, custSnap, saleSnap, credSnap, paySnap, memSnap, closureSnap, setSnap] = await Promise.all([
      getDocs(query(collection(firestore, base, 'products'), limit(200))),
      getDocs(query(collection(firestore, base, 'customers'), limit(200))),
      getDocs(query(collection(firestore, base, 'sales'), limit(200))),
      getDocs(query(collection(firestore, base, 'credits'), limit(200))),
      getDocs(query(collection(firestore, base, 'payments'), limit(200))),
      getDocs(query(collection(firestore, base, 'members'), limit(50))),
      getDocs(query(collection(firestore, base, 'cashClosures'), limit(100))),
      getDoc(doc(firestore, base, 'settings', 'payment')),
    ]);

    return {
      products: prodSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Product, 'id'>) })),
      customers: custSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Customer, 'id'>) })),
      sales: saleSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Sale, 'id'>) })),
      credits: credSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<CreditAccount, 'id'>) })),
      payments: paySnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PaymentRecord, 'id'>) })),
      members: memSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<TenantMember, 'id'>) })),
      cashClosures: closureSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<CashClosure, 'id'>) })),
      settings: setSnap.exists() ? (setSnap.data() as PaymentSettings) : null,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, base);
  }
}

export async function upsertTenantDoc<T extends { id: string }>(
  tenantId: string,
  subcollection: 'products' | 'customers' | 'sales' | 'credits' | 'payments' | 'members' | 'cashClosures',
  item: T
) {
  const path = `tenants/${tenantId}/${subcollection}/${item.id}`;
  try {
    const firestore = requireDb();
    const { id, ...raw } = item;
    const data: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(raw)) {
      if (v !== undefined) data[k] = v;
    }
    await setDoc(doc(firestore, 'tenants', tenantId, subcollection, id), data);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteTenantDoc(
  tenantId: string,
  subcollection: 'products' | 'customers' | 'sales' | 'credits' | 'payments' | 'members' | 'cashClosures',
  docId: string
) {
  const path = `tenants/${tenantId}/${subcollection}/${docId}`;
  try {
    const firestore = requireDb();
    await deleteDoc(doc(firestore, 'tenants', tenantId, subcollection, docId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function deleteTenantSalesBatchCloud(tenantId: string, saleIds: string[]): Promise<void> {
  if (!saleIds.length) return;
  const firestore = requireDb();
  const chunkSize = 400;
  for (let i = 0; i < saleIds.length; i += chunkSize) {
    const slice = saleIds.slice(i, i + chunkSize);
    const batch = writeBatch(firestore);
    for (const saleId of slice) {
      batch.delete(doc(firestore, 'tenants', tenantId, 'sales', saleId));
    }
    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `tenants/${tenantId}/sales`);
    }
  }
}

export async function savePaymentSettingsCloud(tenantId: string, settings: PaymentSettings) {
  const path = `tenants/${tenantId}/settings/payment`;
  try {
    const firestore = requireDb();
    await setDoc(doc(firestore, 'tenants', tenantId, 'settings', 'payment'), settings);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function savePublicCatalogCloud(catalog: PublicCatalog) {
  const path = `publicCatalogs/${catalog.id}`;
  try {
    const firestore = requireDb();
    const { id, ...raw } = catalog;
    const data: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(raw)) {
      if (v !== undefined) data[k] = v;
    }
    await setDoc(doc(firestore, 'publicCatalogs', id), data);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchPublicCatalogCloud(tenantId: string): Promise<PublicCatalog | null> {
  if (!db) return null;
  try {
    const snap = await getDoc(doc(db, 'publicCatalogs', tenantId));
    if (!snap.exists()) return null;
    return { id: snap.id, ...(snap.data() as Omit<PublicCatalog, 'id'>) };
  } catch {
    return null;
  }
}

export async function fetchAllPublicCatalogsCloud(): Promise<PublicCatalog[]> {
  if (!db) return [];
  try {
    const q = query(
      collection(db, 'publicCatalogs'),
      where('enabled', '==', true),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<PublicCatalog, 'id'>),
    }));
  } catch {
    return [];
  }
}

export const STORAGE_KEY_PENDING_ORDERS = 'kajapos_pending_orders_v1';

export function loadLocalPendingOrders(tenantId?: string): PendingOrder[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_PENDING_ORDERS);
    if (!raw) return [];
    const list = JSON.parse(raw) as PendingOrder[];
    if (!Array.isArray(list)) return [];
    return tenantId ? list.filter((o) => o.tenantId === tenantId) : list;
  } catch {
    return [];
  }
}

export function saveLocalPendingOrder(order: PendingOrder): void {
  try {
    const all = loadLocalPendingOrders();
    const next = [order, ...all.filter((o) => o.id !== order.id)].slice(0, 100);
    localStorage.setItem(STORAGE_KEY_PENDING_ORDERS, JSON.stringify(next));
  } catch {
    // ignore quota errors in private mode
  }
}

export function updateLocalPendingOrderStatus(orderId: string, status: PendingOrderStatus): void {
  try {
    const all = loadLocalPendingOrders();
    const next = all.map((o) => (o.id === orderId ? { ...o, status } : o));
    localStorage.setItem(STORAGE_KEY_PENDING_ORDERS, JSON.stringify(next));
  } catch {
    // ignore
  }
}

export const STORAGE_KEY_ORDER_TRACKING = 'kajapos_order_tracking_v1';
export const STORAGE_KEY_LOCAL_CUST_VAULTS = 'kajapos_store_customer_vaults_v1';
export const STORAGE_KEY_ACTIVE_SHOPPER = 'kajapos_active_shopper_v1';

interface LocalCustomerVaultRecord {
  account: StoreCustomerAccount;
  salt: string;
}

function loadLocalTrackings(tenantId?: string): StoreOrderTracking[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_ORDER_TRACKING);
    if (!raw) return [];
    const list = JSON.parse(raw) as StoreOrderTracking[];
    if (!Array.isArray(list)) return [];
    return tenantId ? list.filter((t) => t.tenantId === tenantId) : list;
  } catch {
    return [];
  }
}

export function saveLocalOrderTracking(tracking: StoreOrderTracking): void {
  try {
    const all = loadLocalTrackings();
    const next = [tracking, ...all.filter((t) => t.id !== tracking.id)].slice(0, 120);
    localStorage.setItem(STORAGE_KEY_ORDER_TRACKING, JSON.stringify(next));
  } catch {
    // ignore
  }
}

export function updateLocalOrderTracking(
  orderId: string,
  patch: Partial<StoreOrderTracking>,
  historyEvent?: ShippingStatusEvent
): void {
  try {
    const all = loadLocalTrackings();
    const next = all.map((t) => {
      if (t.id !== orderId) return t;
      const mergedHistory = historyEvent
        ? appendShippingStatusHistory(t.statusHistory, historyEvent)
        : patch.statusHistory ?? t.statusHistory;
      return {
        ...t,
        ...patch,
        ...(mergedHistory ? { statusHistory: mergedHistory } : {}),
        updatedAt: new Date().toISOString(),
      };
    });
    localStorage.setItem(STORAGE_KEY_ORDER_TRACKING, JSON.stringify(next));
  } catch {
    // ignore
  }
}

function buildTrackingFromOrder(order: PendingOrder): Omit<StoreOrderTracking, 'id'> {
  const summary = order.items
    .map((i) => `${i.quantity}x ${i.name}`)
    .join(', ')
    .slice(0, 300);
  const initialStatus: ShippingStatus = order.shippingStatus || 'por_pedir';
  const initialEvent: ShippingStatusEvent = {
    status: initialStatus,
    label: 'Pedido recibido en tienda',
    note: order.deliveryMethod === 'domicilio' ? 'Envío a domicilio solicitado' : 'Para recoger en tienda',
    createdAt: order.createdAt,
  };
  return {
    folio: order.folio,
    tenantId: order.tenantId,
    itemCount: order.itemCount,
    estimatedTotal: order.estimatedTotal,
    currency: order.currency,
    ...(order.deliveryMethod ? { deliveryMethod: order.deliveryMethod } : {}),
    status: order.status,
    ...(order.shippingStatus ? { shippingStatus: order.shippingStatus } : {}),
    ...(order.shippingCarrier ? { shippingCarrier: order.shippingCarrier } : {}),
    ...(order.trackingNumber ? { trackingNumber: order.trackingNumber } : {}),
    ...(order.estimatedDelivery ? { estimatedDelivery: order.estimatedDelivery } : {}),
    ...(order.saleFolio ? { saleFolio: order.saleFolio } : {}),
    ...(summary ? { itemsSummary: summary } : {}),
    ...(order.transferReceiptUrl ? { hasTransferReceipt: true } : {}),
    statusHistory: [initialEvent],
    createdAt: order.createdAt,
    updatedAt: order.updatedAt || order.createdAt,
  };
}

export async function createPendingOrderCloud(order: PendingOrder): Promise<boolean> {
  const trackingData = buildTrackingFromOrder(order);
  saveLocalOrderTracking({ id: order.id, ...trackingData });

  if (!db) return false;
  try {
    const { id, ...raw } = order;
    const data: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(raw)) {
      if (v !== undefined) data[k] = v;
    }
    const batch = writeBatch(db);
    batch.set(doc(db, 'publicCatalogs', order.tenantId, 'orders', id), data);
    batch.set(doc(db, 'publicCatalogs', order.tenantId, 'orderTracking', id), trackingData);
    await batch.commit();
    return true;
  } catch (error) {
    console.warn('No se pudo enviar pedido a la nube:', error);
    return false;
  }
}

export function subscribePendingOrdersCloud(
  tenantId: string,
  onUpdate: (orders: PendingOrder[]) => void
): Unsubscribe {
  if (!db) return () => {};
  const path = `publicCatalogs/${tenantId}/orders`;
  const q = query(
    collection(db, 'publicCatalogs', tenantId, 'orders'),
    where('status', 'in', ['pending', 'loaded']),
    limit(50)
  );
  return onSnapshot(
    q,
    (snap) => {
      const orders = snap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<PendingOrder, 'id'>) }))
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      onUpdate(orders);
    },
    (error) => {
      console.warn(`Error escuchando ${path}:`, error);
    }
  );
}

export async function updatePendingOrderStatusCloud(
  tenantId: string,
  orderId: string,
  status: PendingOrderStatus,
  extra?: {
    saleFolio?: string;
    shippingStatus?: ShippingStatus;
    shippingCarrier?: string;
    trackingNumber?: string;
    estimatedDelivery?: string;
    shippingNotes?: string;
  }
): Promise<void> {
  const now = new Date().toISOString();
  const evStatus: ShippingStatus =
    extra?.shippingStatus ||
    (status === 'cancelled' ? 'cancelado' : status === 'paid' ? 'listo' : 'por_pedir');
  const eventLabel =
    status === 'paid'
      ? `Pago confirmado${extra?.saleFolio ? ` (${extra.saleFolio})` : ''}`
      : status === 'loaded'
      ? 'Pedido en caja'
      : status === 'cancelled'
      ? 'Pedido cancelado'
      : getShippingStatusMeta(evStatus).label;
  const historyEvent: ShippingStatusEvent = {
    status: evStatus,
    label: eventLabel,
    ...(extra?.shippingNotes?.trim() ? { note: extra.shippingNotes.trim().slice(0, 160) } : {}),
    ...(extra?.shippingCarrier?.trim() ? { carrier: extra.shippingCarrier.trim().slice(0, 60) } : {}),
    ...(extra?.trackingNumber?.trim() ? { trackingNumber: extra.trackingNumber.trim().slice(0, 80) } : {}),
    createdAt: now,
  };
  updateLocalOrderTracking(orderId, { status, ...extra, updatedAt: now }, historyEvent);
  if (!db) return;
  const path = `publicCatalogs/${tenantId}/orders/${orderId}`;
  try {
    const cleanOrderPatch: Record<string, unknown> = { status, updatedAt: now };
    if (extra) {
      for (const [k, v] of Object.entries(extra)) {
        if (k !== 'shippingNotes' && v !== undefined && v !== '') cleanOrderPatch[k] = v;
      }
    }
    await updateDoc(doc(db, 'publicCatalogs', tenantId, 'orders', orderId), cleanOrderPatch);
    try {
      const trackRef = doc(db, 'publicCatalogs', tenantId, 'orderTracking', orderId);
      const trackSnap = await getDoc(trackRef);
      const existingHistory = trackSnap.exists()
        ? (trackSnap.data() as Partial<StoreOrderTracking>).statusHistory
        : undefined;
      await updateDoc(trackRef, {
        ...cleanOrderPatch,
        statusHistory: appendShippingStatusHistory(existingHistory, historyEvent),
      });
    } catch {
      // Legacy orders created prior to orderTracking split might not have a tracking doc
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function syncOrderTrackingShippingCloud(
  tenantId: string,
  orderId: string,
  patch: {
    shippingStatus: ShippingStatus;
    shippingCarrier?: string;
    trackingNumber?: string;
    estimatedDelivery?: string;
    shippingNotes?: string;
    saleFolio?: string;
  }
): Promise<void> {
  const now = new Date().toISOString();
  const meta = getShippingStatusMeta(patch.shippingStatus);
  const historyEvent: ShippingStatusEvent = {
    status: patch.shippingStatus,
    label: meta.label,
    ...(patch.shippingNotes?.trim() ? { note: patch.shippingNotes.trim().slice(0, 160) } : {}),
    ...(patch.shippingCarrier?.trim() ? { carrier: patch.shippingCarrier.trim().slice(0, 60) } : {}),
    ...(patch.trackingNumber?.trim() ? { trackingNumber: patch.trackingNumber.trim().slice(0, 80) } : {}),
    createdAt: now,
  };
  updateLocalOrderTracking(
    orderId,
    {
      status: 'paid',
      shippingStatus: patch.shippingStatus,
      shippingCarrier: patch.shippingCarrier,
      trackingNumber: patch.trackingNumber,
      estimatedDelivery: patch.estimatedDelivery,
      saleFolio: patch.saleFolio,
      updatedAt: now,
    },
    historyEvent
  );
  if (!db) return;
  try {
    const trackRef = doc(db, 'publicCatalogs', tenantId, 'orderTracking', orderId);
    const trackSnap = await getDoc(trackRef);
    const existingHistory = trackSnap.exists()
      ? (trackSnap.data() as Partial<StoreOrderTracking>).statusHistory
      : undefined;
    const cleanPatch: Record<string, unknown> = {
      status: 'paid',
      shippingStatus: patch.shippingStatus,
      statusHistory: appendShippingStatusHistory(existingHistory, historyEvent),
      updatedAt: now,
    };
    if (patch.shippingCarrier) cleanPatch.shippingCarrier = patch.shippingCarrier.slice(0, 60);
    if (patch.trackingNumber) cleanPatch.trackingNumber = patch.trackingNumber.slice(0, 80);
    if (patch.estimatedDelivery) cleanPatch.estimatedDelivery = patch.estimatedDelivery.slice(0, 40);
    if (patch.saleFolio) cleanPatch.saleFolio = patch.saleFolio.slice(0, 32);
    await updateDoc(trackRef, cleanPatch);
  } catch {
    // non-fatal if doc doesn't exist
  }
}

export async function fetchCustomerOrderTrackings(
  tenantId: string,
  orderIds: string[]
): Promise<StoreOrderTracking[]> {
  const localMap = new Map<string, StoreOrderTracking>();
  for (const t of loadLocalTrackings(tenantId)) {
    localMap.set(t.id, t);
  }
  for (const o of loadLocalPendingOrders(tenantId)) {
    if (!localMap.has(o.id)) {
      localMap.set(o.id, { id: o.id, ...buildTrackingFromOrder(o) });
    }
  }

  const targetIds = Array.from(new Set(orderIds.filter(Boolean))).slice(-20);
  if (db && targetIds.length > 0) {
    const results = await Promise.all(
      targetIds.map(async (oid) => {
        try {
          const snap = await getDoc(doc(db!, 'publicCatalogs', tenantId, 'orderTracking', oid));
          if (!snap.exists()) return null;
          return { id: snap.id, ...(snap.data() as Omit<StoreOrderTracking, 'id'>) };
        } catch {
          return null;
        }
      })
    );
    for (const r of results) {
      if (r) localMap.set(r.id, r);
    }
  }

  return Array.from(localMap.values())
    .filter((t) => targetIds.length === 0 || targetIds.includes(t.id))
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
}

export async function fetchMarketplaceOrderTrackings(
  entries: { tenantId: string; orderId: string }[]
): Promise<StoreOrderTracking[]> {
  const localMap = new Map<string, StoreOrderTracking>();
  for (const t of loadLocalTrackings()) {
    localMap.set(`${t.tenantId}:${t.id}`, t);
  }
  for (const o of loadLocalPendingOrders()) {
    const key = `${o.tenantId}:${o.id}`;
    if (!localMap.has(key)) {
      localMap.set(key, { id: o.id, ...buildTrackingFromOrder(o) });
    }
  }

  const dedup = new Map<string, { tenantId: string; orderId: string }>();
  for (const e of entries) {
    if (e.tenantId && e.orderId) dedup.set(`${e.tenantId}:${e.orderId}`, e);
  }
  const list = Array.from(dedup.values()).slice(-25);

  if (db && list.length > 0) {
    const results = await Promise.all(
      list.map(async ({ tenantId, orderId }) => {
        try {
          const snap = await getDoc(doc(db!, 'publicCatalogs', tenantId, 'orderTracking', orderId));
          if (!snap.exists()) return null;
          return { id: snap.id, ...(snap.data() as Omit<StoreOrderTracking, 'id'>) };
        } catch {
          return null;
        }
      })
    );
    for (const r of results) {
      if (r) localMap.set(`${r.tenantId}:${r.id}`, r);
    }
  }

  const allowedKeys = new Set(list.map((e) => `${e.tenantId}:${e.orderId}`));
  return Array.from(localMap.entries())
    .filter(([k]) => allowedKeys.size === 0 || allowedKeys.has(k))
    .map(([, v]) => v)
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
}

export async function deletePendingOrderCloud(tenantId: string, orderId: string): Promise<void> {
  if (!db) return;
  const path = `publicCatalogs/${tenantId}/orders/${orderId}`;
  try {
    await deleteDoc(doc(db, 'publicCatalogs', tenantId, 'orders', orderId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

function loadLocalCustomerVaults(): Record<string, LocalCustomerVaultRecord> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_LOCAL_CUST_VAULTS);
    if (!raw) return {};
    return JSON.parse(raw) as Record<string, LocalCustomerVaultRecord>;
  } catch {
    return {};
  }
}

function saveLocalCustomerVault(accountId: string, record: LocalCustomerVaultRecord) {
  try {
    const all = loadLocalCustomerVaults();
    all[accountId] = record;
    localStorage.setItem(STORAGE_KEY_LOCAL_CUST_VAULTS, JSON.stringify(all));
  } catch {
    // ignore quota errors
  }
}

export function loadActiveShopperSession(tenantId: string): StoreCustomerAccount | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_ACTIVE_SHOPPER);
    if (!raw) return null;
    const map = JSON.parse(raw) as Record<string, StoreCustomerAccount>;
    const acc = map?.[tenantId];
    if (!acc || acc.tenantId !== tenantId) return null;
    return acc;
  } catch {
    return null;
  }
}

export function saveActiveShopperSession(tenantId: string, account: StoreCustomerAccount | null): void {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_ACTIVE_SHOPPER);
    const map = raw ? (JSON.parse(raw) as Record<string, StoreCustomerAccount>) : {};
    if (account) map[tenantId] = account;
    else delete map[tenantId];
    localStorage.setItem(STORAGE_KEY_ACTIVE_SHOPPER, JSON.stringify(map));
  } catch {
    // ignore
  }
}

export async function registerStoreCustomerAccount(params: {
  tenantId: string;
  name: string;
  phone: string;
  email?: string;
  shippingAddress?: string;
  password: string;
}): Promise<{ ok: true; account: StoreCustomerAccount } | { ok: false; error: string }> {
  const cleanName = params.name.trim().slice(0, 100);
  const cleanPhoneDisplay = params.phone.trim().slice(0, 30);
  const normalizedPhone = normalizeCustomerPhone(params.phone);
  if (cleanName.length < 2) {
    return { ok: false, error: 'Escribe tu nombre completo (mínimo 2 caracteres).' };
  }
  if (normalizedPhone.length < 7) {
    return { ok: false, error: 'Ingresa un teléfono o WhatsApp válido (mínimo 7 dígitos).' };
  }
  if (params.password.length < 4) {
    return { ok: false, error: 'La contraseña debe tener al menos 4 caracteres.' };
  }

  const salt = generateSalt();
  const now = new Date().toISOString();
  const { phoneHash, accountId } = await deriveCustomerCredentialIds(
    params.tenantId,
    normalizedPhone,
    salt,
    params.password
  );

  // Check local duplicate first
  const localVaults = loadLocalCustomerVaults();
  const existingLocal = Object.values(localVaults).find(
    (v) => v.account.tenantId === params.tenantId && v.account.phoneHash === phoneHash
  );
  if (existingLocal && !db) {
    return { ok: false, error: 'Ya existe una cuenta registrada con ese teléfono. Inicia sesión.' };
  }

  const account: StoreCustomerAccount = {
    id: accountId,
    tenantId: params.tenantId,
    phoneHash,
    name: cleanName,
    phone: cleanPhoneDisplay,
    ...(params.email?.trim() ? { email: params.email.trim().slice(0, 120) } : {}),
    ...(params.shippingAddress?.trim()
      ? { shippingAddress: params.shippingAddress.trim().slice(0, 240) }
      : {}),
    favorites: [],
    orderIds: [],
    createdAt: now,
    updatedAt: now,
  };

  if (db) {
    try {
      const indexRef = doc(db, 'publicCatalogs', params.tenantId, 'customerIndex', phoneHash);
      const indexSnap = await getDoc(indexRef);
      if (indexSnap.exists()) {
        return { ok: false, error: 'Este teléfono ya está registrado en la tienda. Inicia sesión con tu contraseña.' };
      }
      const { id: _aid, ...accountPayload } = account;
      const batch = writeBatch(db);
      batch.set(indexRef, { exists: true, passwordSalt: salt, createdAt: now });
      batch.set(doc(db, 'publicCatalogs', params.tenantId, 'customerAccounts', accountId), accountPayload);
      await batch.commit();
    } catch (error) {
      console.warn('Registro en nube falló, guardando sesión local:', error);
    }
  }

  saveLocalCustomerVault(accountId, { account, salt });
  saveActiveShopperSession(params.tenantId, account);
  return { ok: true, account };
}

export async function loginStoreCustomerAccount(params: {
  tenantId: string;
  phone: string;
  password: string;
}): Promise<{ ok: true; account: StoreCustomerAccount } | { ok: false; error: string }> {
  const normalizedPhone = normalizeCustomerPhone(params.phone);
  if (normalizedPhone.length < 7) {
    return { ok: false, error: 'Ingresa tu número de teléfono registrado.' };
  }
  if (!params.password) {
    return { ok: false, error: 'Ingresa tu contraseña.' };
  }

  const dummyIds = await deriveCustomerCredentialIds(params.tenantId, normalizedPhone, '00', params.password);

  if (db) {
    try {
      const indexSnap = await getDoc(
        doc(db, 'publicCatalogs', params.tenantId, 'customerIndex', dummyIds.phoneHash)
      );
      if (indexSnap.exists()) {
        const salt = String((indexSnap.data() as { passwordSalt?: string }).passwordSalt || '');
        const { accountId } = await deriveCustomerCredentialIds(
          params.tenantId,
          normalizedPhone,
          salt,
          params.password
        );
        const accSnap = await getDoc(
          doc(db, 'publicCatalogs', params.tenantId, 'customerAccounts', accountId)
        );
        if (!accSnap.exists()) {
          return { ok: false, error: 'Contraseña incorrecta. Intenta de nuevo.' };
        }
        const account: StoreCustomerAccount = {
          id: accSnap.id,
          ...(accSnap.data() as Omit<StoreCustomerAccount, 'id'>),
        };
        saveLocalCustomerVault(accountId, { account, salt });
        saveActiveShopperSession(params.tenantId, account);
        return { ok: true, account };
      }
    } catch (error) {
      console.warn('Login en nube falló, probando respaldo local:', error);
    }
  }

  const localVaults = loadLocalCustomerVaults();
  const byPhone = Object.values(localVaults).find(
    (v) => v.account.tenantId === params.tenantId && v.account.phoneHash === dummyIds.phoneHash
  );
  if (!byPhone) {
    return { ok: false, error: 'No encontramos una cuenta con ese teléfono. Regístrate en 1 paso.' };
  }
  const { accountId } = await deriveCustomerCredentialIds(
    params.tenantId,
    normalizedPhone,
    byPhone.salt,
    params.password
  );
  if (accountId !== byPhone.account.id) {
    return { ok: false, error: 'Contraseña incorrecta.' };
  }
  saveActiveShopperSession(params.tenantId, byPhone.account);
  return { ok: true, account: byPhone.account };
}

export async function updateStoreCustomerProfile(
  tenantId: string,
  account: StoreCustomerAccount,
  patch: Partial<Pick<StoreCustomerAccount, 'name' | 'email' | 'shippingAddress' | 'favorites' | 'orderIds'>>
): Promise<StoreCustomerAccount> {
  const now = new Date().toISOString();
  const next: StoreCustomerAccount = {
    ...account,
    ...(patch.name !== undefined ? { name: patch.name.trim().slice(0, 100) } : {}),
    ...(patch.email !== undefined ? { email: patch.email.trim().slice(0, 120) } : {}),
    ...(patch.shippingAddress !== undefined
      ? { shippingAddress: patch.shippingAddress.trim().slice(0, 240) }
      : {}),
    ...(patch.favorites !== undefined ? { favorites: patch.favorites.slice(0, 100) } : {}),
    ...(patch.orderIds !== undefined ? { orderIds: patch.orderIds.slice(-50) } : {}),
    updatedAt: now,
  };

  saveActiveShopperSession(tenantId, next);
  const vaults = loadLocalCustomerVaults();
  if (vaults[account.id]) {
    saveLocalCustomerVault(account.id, { ...vaults[account.id], account: next });
  }

  if (db) {
    try {
      const cleanPatch: Record<string, unknown> = { updatedAt: now };
      if (patch.name !== undefined) cleanPatch.name = next.name;
      if (patch.email !== undefined) cleanPatch.email = next.email || '';
      if (patch.shippingAddress !== undefined) cleanPatch.shippingAddress = next.shippingAddress || '';
      if (patch.favorites !== undefined) cleanPatch.favorites = next.favorites || [];
      if (patch.orderIds !== undefined) cleanPatch.orderIds = next.orderIds || [];
      await updateDoc(doc(db, 'publicCatalogs', tenantId, 'customerAccounts', account.id), cleanPatch);
    } catch (error) {
      console.warn('No se pudo actualizar perfil en nube:', error);
    }
  }
  return next;
}

export async function fetchStorefrontCustomerAccountsCloud(
  tenantId: string
): Promise<StoreCustomerAccount[]> {
  const localVaults = loadLocalCustomerVaults();
  const localList = Object.values(localVaults)
    .map((v) => v.account)
    .filter((a) => a.tenantId === tenantId);

  if (!db) return localList;
  try {
    const snap = await getDocs(
      query(collection(db, 'publicCatalogs', tenantId, 'customerAccounts'), limit(150))
    );
    const cloudList = snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<StoreCustomerAccount, 'id'>),
    }));
    const byId = new Map<string, StoreCustomerAccount>();
    for (const acc of [...localList, ...cloudList]) byId.set(acc.id, acc);
    return Array.from(byId.values());
  } catch {
    return localList;
  }
}

export const STORAGE_KEY_APK_RELEASE = 'kajapos_public_apk_release_v1';

export function loadLocalApkRelease(): AppReleaseManifest | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_APK_RELEASE);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as AppReleaseManifest;
    if (!parsed || typeof parsed.versionCode !== 'number') return null;
    return parsed;
  } catch {
    return null;
  }
}

export async function fetchPublicApkReleaseCloud(): Promise<AppReleaseManifest | null> {
  const local = loadLocalApkRelease();
  if (!db) return local;
  try {
    const snap = await getDoc(doc(db, 'publicReleases', 'apks'));
    if (!snap.exists()) return local;
    const data = snap.data() as Omit<AppReleaseManifest, 'source'>;
    const release: AppReleaseManifest = { ...data, source: 'firestore' };
    try {
      localStorage.setItem(STORAGE_KEY_APK_RELEASE, JSON.stringify(release));
    } catch {
      // ignore storage errors
    }
    return release;
  } catch {
    return local;
  }
}

export async function savePublicApkReleaseCloud(
  manifest: Omit<AppReleaseManifest, 'source'>
): Promise<void> {
  const clean: Omit<AppReleaseManifest, 'source'> = {
    versionCode: Math.min(999999, Math.max(1, Math.round(Number(manifest.versionCode) || 1))),
    versionName: (manifest.versionName || '1.0.0').trim().slice(0, 32),
    notes: (manifest.notes || '').trim().slice(0, 600),
    ...(manifest.vendedorApkUrl?.trim()
      ? { vendedorApkUrl: manifest.vendedorApkUrl.trim().slice(0, 300) }
      : {}),
    ...(manifest.tiendaApkUrl?.trim()
      ? { tiendaApkUrl: manifest.tiendaApkUrl.trim().slice(0, 300) }
      : {}),
    ...(manifest.adminApkUrl?.trim()
      ? { adminApkUrl: manifest.adminApkUrl.trim().slice(0, 300) }
      : {}),
    ...(manifest.publishedBy?.trim()
      ? { publishedBy: manifest.publishedBy.trim().slice(0, 120) }
      : {}),
    updatedAt: manifest.updatedAt || new Date().toISOString(),
  };

  try {
    localStorage.setItem(
      STORAGE_KEY_APK_RELEASE,
      JSON.stringify({ ...clean, source: 'local' satisfies AppReleaseManifest['source'] })
    );
  } catch {
    // ignore storage errors
  }

  if (!db) return;
  try {
    await setDoc(doc(db, 'publicReleases', 'apks'), clean);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'publicReleases/apks');
  }
}

export async function fetchGitHubLatestApkRelease(): Promise<AppReleaseManifest | null> {
  try {
    const res = await fetch(GITHUB_APK_RELEASES_API_URL, {
      headers: { Accept: 'application/vnd.github+json' },
      cache: 'no-store',
    });
    if (!res.ok) return null;
    const json = (await res.json()) as GitHubReleasePayloadLike | GitHubReleasePayloadLike[];
    return parseGitHubReleaseToApkManifest(json);
  } catch {
    return null;
  }
}



