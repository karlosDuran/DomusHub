import { apiFetch } from './client';
import { ProductCategory, ProductLocation, ProductUnit } from './inventory';
import { UserRef } from './tasks';

export type ReceiptMode = 'INVENTORY_PURCHASE' | 'DIRECT_EXPENSE';

export const EXPENSE_CATEGORIES = [
  'Despensa',
  'Limpieza',
  'Higiene',
  'Casa',
  'Servicios',
  'Farmacia',
  'Restaurantes',
  'Transporte',
  'Otros'
] as const;

export interface AiQueueStatus {
  busy: boolean;
  queueLength: number;
  activeModel: string | null;
  currentJob: string | null;
}

export interface AiModelInfo {
  id: string;
  ownedBy: string;
  status: string;
  loaded: boolean;
}

export interface AiConfig {
  visionModel: string;
  agentModel: string;
  visionTemperature: number;
  visionTimeoutSec: number;
  baseUrl: string;
}

export interface AiModelsResponse {
  online: boolean;
  baseUrl: string;
  error: string | null;
  models: AiModelInfo[];
  config: AiConfig;
}

export interface BenchmarkMatchedItem {
  rawTicketName: string;
  normalizedName: string;
  quantity: number;
  unitPrice: number;
  subtotal: number;
  suggestedUnit: string;
  matchedProductId: number | null;
  matchedProductName: string | null;
  suggestedPackMultiplier: number;
  matchSource: string;
}

export interface BenchmarkReceiptResponse {
  modelUsed: string;
  latencyMs: number;
  promptTokens: number;
  completionTokens: number;
  tokensPerSecond: number;
  storeName: string;
  purchaseDate: string;
  category: string;
  totalAmount: number;
  items: BenchmarkMatchedItem[];
  rawJson: unknown;
  rawText: string;
}

export interface ScanItemDraft {
  rawTicketName: string;
  normalizedName: string;
  quantity: number;
  packMultiplier: number;
  unitPrice: number;
  subtotal: number;
  addToInventory: boolean;
  matchedProductId: number | null;
  matchedProductName: string | null;
  matchSource: 'ALIAS' | 'SIMILARITY' | 'NEW' | string;
  location: ProductLocation;
  productCategory: ProductCategory;
  unit: ProductUnit;
  expiryDate: string | null;
}

export interface ScanReceiptResponse {
  mode: ReceiptMode;
  photoPath: string;
  photoUrl: string;
  modelUsed: string;
  latencyMs: number;
  tokensPerSecond: number;
  storeName: string;
  purchaseDate: string;
  category: string;
  totalAmount: number;
  rawAiJson: unknown;
  items: ScanItemDraft[];
}

export interface ReceiptItemResponse {
  id: number;
  rawTicketName: string;
  normalizedName: string;
  quantity: number;
  packMultiplier: number;
  unitPrice: number;
  subtotal: number;
  addedToInventory: boolean;
  productId: number | null;
  expiryDate: string | null;
}

export interface ReceiptRecord {
  id: number;
  mode: ReceiptMode;
  storeName: string;
  category: string;
  purchaseDate: string;
  totalAmount: number;
  paidBy: UserRef | null;
  photoPath: string | null;
  photoUrl: string | null;
  modelUsed: string | null;
  notes: string | null;
  createdBy: UserRef | null;
  createdAt: string;
  itemCount: number;
  items: ReceiptItemResponse[];
}

export interface ConfirmReceiptResponse {
  receipt: ReceiptRecord;
  inventoryUpdatedCount: number;
  aliasesLearnedCount: number;
}

export interface PersonSpendRow {
  user: UserRef;
  totalAmount: number;
  receiptCount: number;
}

export interface NamedSpendRow {
  name: string;
  totalAmount: number;
  receiptCount: number;
}

export interface MonthlyTrendPoint {
  month: string;
  label: string;
  totalAmount: number;
}

export interface ExpenseSummary {
  month: string;
  totalAmount: number;
  receiptCount: number;
  byPerson: PersonSpendRow[];
  byCategory: NamedSpendRow[];
  byStore: NamedSpendRow[];
  monthlyTrend: MonthlyTrendPoint[];
}

export interface PriceHistoryEntry {
  receiptId: number;
  purchaseDate: string;
  storeName: string;
  quantity: number;
  packMultiplier: number;
  unitPrice: number;
  effectiveUnitPrice: number;
  subtotal: number;
}

export interface StorePriceSummary {
  storeName: string;
  latestPrice: number;
  minPrice: number;
  avgPrice: number;
  purchases: number;
}

export interface PriceHistoryResponse {
  productId: number;
  productName: string;
  unit: string;
  latestPrice: number | null;
  averagePrice: number | null;
  cheapestStore: string | null;
  byStore: StorePriceSummary[];
  entries: PriceHistoryEntry[];
}

export const receiptsApi = {
  queueStatus: () => apiFetch<AiQueueStatus>('/api/ai/queue-status'),

  scan: (file: File, mode: ReceiptMode, model?: string) => {
    const fd = new FormData();
    fd.append('file', file);
    fd.append('mode', mode);
    if (model) fd.append('model', model);
    return apiFetch<ScanReceiptResponse>('/api/receipts/scan', {
      method: 'POST',
      body: fd
    });
  },

  confirm: (body: {
    mode: ReceiptMode;
    storeName: string;
    category: string;
    purchaseDate: string;
    totalAmount: number;
    paidByUserId: number | null;
    photoPath?: string | null;
    modelUsed?: string | null;
    rawAiJson?: unknown;
    notes?: string | null;
    items: Array<{
      rawTicketName: string;
      normalizedName: string;
      quantity: number;
      packMultiplier: number;
      unitPrice: number;
      subtotal: number;
      addToInventory: boolean;
      productId: number | null;
      location: ProductLocation;
      productCategory: ProductCategory;
      unit: string;
      expiryDate: string | null;
    }>;
  }) =>
    apiFetch<ConfirmReceiptResponse>('/api/receipts/confirm', {
      method: 'POST',
      body: JSON.stringify(body)
    }),

  list: (month?: string) =>
    apiFetch<ReceiptRecord[]>(month ? `/api/receipts?month=${encodeURIComponent(month)}` : '/api/receipts'),

  delete: (id: number) => apiFetch<void>(`/api/receipts/${id}`, { method: 'DELETE' }),

  summary: (month?: string) =>
    apiFetch<ExpenseSummary>(
      month ? `/api/expenses/summary?month=${encodeURIComponent(month)}` : '/api/expenses/summary'
    ),

  priceHistory: (productId: number) =>
    apiFetch<PriceHistoryResponse>(`/api/expenses/price-history/${productId}`),

  csvUrl: (month?: string) =>
    month ? `/api/expenses/export.csv?month=${encodeURIComponent(month)}` : '/api/expenses/export.csv',

  adminModels: () => apiFetch<AiModelsResponse>('/api/admin/ai/models'),

  adminUpdateConfig: (body: {
    visionModel?: string;
    agentModel?: string;
    visionTemperature?: number;
    visionTimeoutSec?: number;
  }) =>
    apiFetch<AiConfig>('/api/admin/ai/config', {
      method: 'PUT',
      body: JSON.stringify(body)
    }),

  adminBenchmarkReceipt: (file: File, model: string, mode: ReceiptMode = 'INVENTORY_PURCHASE') => {
    const fd = new FormData();
    fd.append('file', file);
    fd.append('model', model);
    fd.append('mode', mode);
    return apiFetch<BenchmarkReceiptResponse>('/api/admin/ai/benchmark-receipt', {
      method: 'POST',
      body: fd
    });
  }
};
