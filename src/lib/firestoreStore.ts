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
  CreditAccount,
  Customer,
  PaymentRecord,
  PaymentSettings,
  Product,
  PublicCatalog,
  Sale,
  Tenant,
  TenantMember,
} from '../types/pos';
import { SUPER_ADMIN_EMAIL } from '../utils/posMath';

export async function ensureAdminMarker(uid: string, email: string) {
  if (email.toLowerCase() !== SUPER_ADMIN_EMAIL.toLowerCase()) return;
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
    const { id, ...payload } = tenant;
    const cleanPayload: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(payload)) {
      if (v !== undefined) cleanPayload[k] = v;
    }
    if (ownerMember) {
      const batch = writeBatch(db);
      batch.set(doc(db, 'tenants', id), cleanPayload);
      const { id: memberId, ...memberData } = ownerMember;
      batch.set(doc(db, 'tenants', id, 'members', memberId), memberData);
      await batch.commit();
    } else {
      await setDoc(doc(db, 'tenants', id), cleanPayload);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function subscribeAllTenantsForAdmin(
  onUpdate: (tenants: Tenant[]) => void,
  onError?: (error: unknown) => void
): Unsubscribe {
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
      | 'ownerEmail'
      | 'licenseKey'
    >
  >
) {
  const path = `tenants/${tenantId}`;
  try {
    const cleanPatch: Record<string, unknown> = { updatedAt: new Date().toISOString() };
    for (const [k, v] of Object.entries(patch)) {
      if (v !== undefined) cleanPatch[k] = v;
    }
    await updateDoc(doc(db, 'tenants', tenantId), cleanPatch);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteTenantCloud(tenantId: string) {
  const path = `tenants/${tenantId}`;
  try {
    await deleteDoc(doc(db, 'tenants', tenantId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function loadTenantDatabaseFromCloud(tenantId: string) {
  const base = `tenants/${tenantId}`;
  try {
    const [prodSnap, custSnap, saleSnap, credSnap, paySnap, memSnap, setSnap] = await Promise.all([
      getDocs(query(collection(db, base, 'products'), limit(200))),
      getDocs(query(collection(db, base, 'customers'), limit(200))),
      getDocs(query(collection(db, base, 'sales'), limit(200))),
      getDocs(query(collection(db, base, 'credits'), limit(200))),
      getDocs(query(collection(db, base, 'payments'), limit(200))),
      getDocs(query(collection(db, base, 'members'), limit(50))),
      getDoc(doc(db, base, 'settings', 'payment')),
    ]);

    return {
      products: prodSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Product, 'id'>) })),
      customers: custSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Customer, 'id'>) })),
      sales: saleSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Sale, 'id'>) })),
      credits: credSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<CreditAccount, 'id'>) })),
      payments: paySnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PaymentRecord, 'id'>) })),
      members: memSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<TenantMember, 'id'>) })),
      settings: setSnap.exists() ? (setSnap.data() as PaymentSettings) : null,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, base);
  }
}

export async function upsertTenantDoc<T extends { id: string }>(
  tenantId: string,
  subcollection: 'products' | 'customers' | 'sales' | 'credits' | 'payments' | 'members',
  item: T
) {
  const path = `tenants/${tenantId}/${subcollection}/${item.id}`;
  try {
    const { id, ...raw } = item;
    const data: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(raw)) {
      if (v !== undefined) data[k] = v;
    }
    await setDoc(doc(db, 'tenants', tenantId, subcollection, id), data);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteTenantDoc(
  tenantId: string,
  subcollection: 'products' | 'customers' | 'sales' | 'credits' | 'payments' | 'members',
  docId: string
) {
  const path = `tenants/${tenantId}/${subcollection}/${docId}`;
  try {
    await deleteDoc(doc(db, 'tenants', tenantId, subcollection, docId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function savePaymentSettingsCloud(tenantId: string, settings: PaymentSettings) {
  const path = `tenants/${tenantId}/settings/payment`;
  try {
    await setDoc(doc(db, 'tenants', tenantId, 'settings', 'payment'), settings);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function savePublicCatalogCloud(catalog: PublicCatalog) {
  const path = `publicCatalogs/${catalog.id}`;
  try {
    const { id, ...raw } = catalog;
    const data: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(raw)) {
      if (v !== undefined) data[k] = v;
    }
    await setDoc(doc(db, 'publicCatalogs', id), data);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchPublicCatalogCloud(tenantId: string): Promise<PublicCatalog | null> {
  const path = `publicCatalogs/${tenantId}`;
  try {
    const snap = await getDoc(doc(db, 'publicCatalogs', tenantId));
    if (!snap.exists()) return null;
    return { id: snap.id, ...(snap.data() as Omit<PublicCatalog, 'id'>) };
  } catch {
    return null;
  }
}

