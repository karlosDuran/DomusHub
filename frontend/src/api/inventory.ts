import { apiFetch } from './client';
import { UserRef } from './tasks';

export type ProductCategory = 'DESPENSA' | 'LIMPIEZA' | 'HIGIENE' | 'CASA' | 'OTROS';
export type ProductLocation = 'REFRI' | 'ALACENA' | 'BODEGA' | 'COCINA' | 'BANO' | 'OTRA';
export type ProductUnit = 'pzas' | 'kg' | 'g' | 'L' | 'ml' | 'paq';
export type InventoryLogSource = 'RECEIPT' | 'BARCODE' | 'MANUAL' | 'SHOPPING' | 'AGENT';
export type ExpiryStatus = 'NONE' | 'OK' | 'EXPIRING_SOON' | 'EXPIRED';
export type ShoppingItemSource = 'AUTO_LOW_STOCK' | 'MANUAL' | 'MEAL_PLAN' | 'AGENT';

export interface Product {
  id: number;
  name: string;
  category: ProductCategory;
  location: ProductLocation;
  quantity: number;
  unit: ProductUnit;
  minStock: number;
  barcode: string | null;
  expiryDate: string | null;
  defaultPackMultiplier: number;
  notes: string | null;
  lowStock: boolean;
  expiryStatus: ExpiryStatus;
  daysUntilExpiry: number | null;
  updatedAt: string;
}

export interface InventoryLog {
  id: number;
  productId: number;
  actor: UserRef | null;
  delta: number;
  quantityAfter: number;
  source: InventoryLogSource;
  referenceId: number | null;
  note: string | null;
  createdAt: string;
}

export interface AdjustInventoryResult {
  product: Product;
  log: InventoryLog;
  addedToShoppingList: boolean;
}

export interface InventorySummary {
  totalProducts: number;
  lowStockCount: number;
  expiringWithin7DaysCount: number;
  expiredCount: number;
  shoppingPendingCount: number;
}

export interface ShoppingItem {
  id: number;
  productId: number | null;
  name: string;
  quantity: number;
  unit: string;
  category: ProductCategory;
  source: ShoppingItemSource;
  checked: boolean;
  addedBy: UserRef | null;
  checkedBy: UserRef | null;
  checkedAt: string | null;
  createdAt: string;
  /** True only for locally queued offline creations before server sync */
  pendingOffline?: boolean;
}

export interface CheckoutResult {
  checkedOutCount: number;
  inventoryUpdatedCount: number;
}

export interface SaveProductPayload {
  name: string;
  category: ProductCategory;
  location: ProductLocation;
  quantity: number;
  unit: ProductUnit;
  minStock: number;
  barcode?: string | null;
  expiryDate?: string | null;
  defaultPackMultiplier?: number;
  notes?: string | null;
}

export const CATEGORY_LABELS: Record<ProductCategory, string> = {
  DESPENSA: 'Despensa',
  LIMPIEZA: 'Limpieza',
  HIGIENE: 'Higiene',
  CASA: 'Casa',
  OTROS: 'Otros'
};

export const LOCATION_LABELS: Record<ProductLocation, string> = {
  REFRI: 'Refri',
  ALACENA: 'Alacena',
  BODEGA: 'Bodega',
  COCINA: 'Cocina',
  BANO: 'Baño',
  OTRA: 'Otra'
};

export const UNITS: ProductUnit[] = ['pzas', 'kg', 'g', 'L', 'ml', 'paq'];

export const inventoryApi = {
  list: (params?: {
    search?: string;
    category?: ProductCategory | '';
    location?: ProductLocation | '';
    lowStockOnly?: boolean;
    expiringWithinDays?: number;
  }) => {
    const qs = new URLSearchParams();
    if (params?.search?.trim()) qs.set('search', params.search.trim());
    if (params?.category) qs.set('category', params.category);
    if (params?.location) qs.set('location', params.location);
    if (params?.lowStockOnly) qs.set('lowStockOnly', 'true');
    if (params?.expiringWithinDays != null) {
      qs.set('expiringWithinDays', String(params.expiringWithinDays));
    }
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return apiFetch<Product[]>(`/api/inventory${suffix}`);
  },

  summary: () => apiFetch<InventorySummary>('/api/inventory/summary'),

  getById: (id: number) => apiFetch<Product>(`/api/inventory/${id}`),

  findByBarcode: (code: string) =>
    apiFetch<Product>(`/api/inventory/by-barcode/${encodeURIComponent(code.trim())}`),

  create: (body: SaveProductPayload) =>
    apiFetch<Product>('/api/inventory', {
      method: 'POST',
      body: JSON.stringify(body)
    }),

  update: (id: number, body: SaveProductPayload) =>
    apiFetch<Product>(`/api/inventory/${id}`, {
      method: 'PUT',
      body: JSON.stringify(body)
    }),

  adjust: (
    id: number,
    body: {
      delta: number;
      source?: InventoryLogSource;
      note?: string | null;
      expiryDate?: string | null;
    }
  ) =>
    apiFetch<AdjustInventoryResult>(`/api/inventory/${id}/adjust`, {
      method: 'POST',
      body: JSON.stringify(body)
    }),

  logs: (id: number) => apiFetch<InventoryLog[]>(`/api/inventory/${id}/logs`),

  delete: (id: number) => apiFetch<void>(`/api/inventory/${id}`, { method: 'DELETE' })
};

export const shoppingApi = {
  list: () => apiFetch<ShoppingItem[]>('/api/shopping'),

  create: (body: {
    productId?: number | null;
    name: string;
    quantity?: number;
    unit?: string;
    category?: ProductCategory;
    source?: ShoppingItemSource;
  }) =>
    apiFetch<ShoppingItem>('/api/shopping', {
      method: 'POST',
      body: JSON.stringify(body)
    }),

  update: (
    id: number,
    body: {
      name: string;
      quantity?: number;
      unit?: string;
      category?: ProductCategory;
    }
  ) =>
    apiFetch<ShoppingItem>(`/api/shopping/${id}`, {
      method: 'PUT',
      body: JSON.stringify(body)
    }),

  toggle: (id: number, checked?: boolean) =>
    apiFetch<ShoppingItem>(`/api/shopping/${id}/toggle`, {
      method: 'PATCH',
      body: JSON.stringify(checked === undefined ? {} : { checked })
    }),

  delete: (id: number) => apiFetch<void>(`/api/shopping/${id}`, { method: 'DELETE' }),

  checkoutChecked: (addToInventory: boolean) =>
    apiFetch<CheckoutResult>('/api/shopping/checkout-checked', {
      method: 'POST',
      body: JSON.stringify({ addToInventory })
    })
};
