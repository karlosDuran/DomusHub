import { apiFetch } from './client';
import { UserRef } from './tasks';

export type BillFrequency = 'MONTHLY' | 'BIMONTHLY';
export type BillStatus = 'OVERDUE' | 'DUE_SOON' | 'UP_TO_DATE' | 'INACTIVE';
export type DacStatus = 'NO_DATA' | 'SAFE' | 'WARNING' | 'DANGER_DAC';

export type ServiceType =
  | 'GAS'
  | 'WATER'
  | 'PLUMBER'
  | 'AC_TECH'
  | 'ELECTRICIAN'
  | 'FUMIGATOR'
  | 'MECHANIC'
  | 'OTHER';

export type AssetCategory = 'AC' | 'TINACO' | 'APPLIANCE' | 'CAR' | 'OTHER';
export type MaintenanceStatus = 'OVERDUE' | 'DUE_SOON' | 'OK';

export const SERVICE_TYPE_LABELS: Record<ServiceType, string> = {
  GAS: 'Gas',
  WATER: 'Agua',
  PLUMBER: 'Plomero',
  AC_TECH: 'Climas',
  ELECTRICIAN: 'Electricista',
  FUMIGATOR: 'Fumigador',
  MECHANIC: 'Mecánico',
  OTHER: 'Otros'
};

export const ASSET_CATEGORY_LABELS: Record<AssetCategory, string> = {
  AC: 'Minisplit / Clima',
  TINACO: 'Tinaco / Cisterna',
  APPLIANCE: 'Electrodoméstico',
  CAR: 'Auto',
  OTHER: 'Otro'
};

export interface BillPayment {
  id: number;
  billId: number;
  periodLabel: string;
  dueDate: string;
  paidDate: string;
  amountPaid: number;
  kwhConsumed: number | null;
  paidBy: UserRef | null;
  proofPath: string | null;
  proofUrl: string | null;
  linkedReceiptId: number | null;
  notes: string | null;
  createdAt: string;
}

export interface Bill {
  id: number;
  name: string;
  category: string;
  frequency: BillFrequency;
  dueDay: number;
  nextDueDate: string;
  estimatedAmount: number;
  tracksKwh: boolean;
  active: boolean;
  notes: string | null;
  status: BillStatus;
  daysUntilDue: number;
  paymentCount: number;
  lastPayment: BillPayment | null;
}

export interface CfeHistoryPoint {
  paymentId: number;
  periodLabel: string;
  paidDate: string;
  kwhConsumed: number;
  monthlyEquivalentKwh: number;
  amountPaid: number;
  costPerKwh: number;
}

export interface CfeMonitor {
  dacMonthlyLimitKwh: number;
  rollingMonthlyAvgKwh: number;
  percentOfDacLimit: number;
  dacStatus: DacStatus;
  avgCostPerKwh: number;
  periodsCounted: number;
  monthsCovered: number;
  history: CfeHistoryPoint[];
}

export interface DirectoryContact {
  id: number;
  name: string;
  serviceType: ServiceType;
  phone: string | null;
  whatsapp: string | null;
  accountNumber: string | null;
  scheduleNotes: string | null;
  notes: string | null;
  favorite: boolean;
}

export interface HomeAssetMaintenance {
  id: number;
  name: string;
  category: AssetCategory;
  lastServiceDate: string | null;
  intervalMonths: number;
  nextServiceDate: string;
  warrantyExpiry: string | null;
  warrantyPhotoPath: string | null;
  warrantyPhotoUrl: string | null;
  contactId: number | null;
  contactName: string | null;
  contactPhone: string | null;
  notes: string | null;
  status: MaintenanceStatus;
  daysUntilService: number;
  warrantyActive: boolean;
}

export const billsApi = {
  list: () => apiFetch<Bill[]>('/api/bills'),
  cfeMonitor: () => apiFetch<CfeMonitor>('/api/bills/cfe-monitor'),
  payments: (billId: number) => apiFetch<BillPayment[]>(`/api/bills/${billId}/payments`),
  create: (body: {
    name: string;
    category?: string;
    frequency: BillFrequency;
    dueDay: number;
    nextDueDate: string;
    estimatedAmount: number;
    tracksKwh: boolean;
    active?: boolean;
    notes?: string | null;
  }) => apiFetch<Bill>('/api/bills', { method: 'POST', body: JSON.stringify(body) }),
  update: (
    id: number,
    body: {
      name: string;
      category?: string;
      frequency: BillFrequency;
      dueDay: number;
      nextDueDate: string;
      estimatedAmount: number;
      tracksKwh: boolean;
      active?: boolean;
      notes?: string | null;
    }
  ) => apiFetch<Bill>(`/api/bills/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
  pay: (
    id: number,
    body: {
      periodLabel?: string | null;
      paidDate?: string | null;
      amountPaid: number;
      kwhConsumed?: number | null;
      paidByUserId?: number | null;
      proofPath?: string | null;
      notes?: string | null;
    }
  ) =>
    apiFetch<{ bill: Bill; payment: BillPayment; linkedReceiptId: number }>(`/api/bills/${id}/pay`, {
      method: 'POST',
      body: JSON.stringify(body)
    }),
  delete: (id: number) => apiFetch<void>(`/api/bills/${id}`, { method: 'DELETE' })
};

export const directoryApi = {
  listContacts: (params?: {
    serviceType?: ServiceType | '';
    favoriteOnly?: boolean;
    search?: string;
  }) => {
    const qs = new URLSearchParams();
    if (params?.serviceType) qs.set('serviceType', params.serviceType);
    if (params?.favoriteOnly) qs.set('favoriteOnly', 'true');
    if (params?.search?.trim()) qs.set('search', params.search.trim());
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return apiFetch<DirectoryContact[]>(`/api/directory/contacts${suffix}`);
  },
  createContact: (body: {
    name: string;
    serviceType: ServiceType;
    phone?: string | null;
    whatsapp?: string | null;
    accountNumber?: string | null;
    scheduleNotes?: string | null;
    notes?: string | null;
    favorite?: boolean;
  }) =>
    apiFetch<DirectoryContact>('/api/directory/contacts', {
      method: 'POST',
      body: JSON.stringify(body)
    }),
  updateContact: (
    id: number,
    body: {
      name: string;
      serviceType: ServiceType;
      phone?: string | null;
      whatsapp?: string | null;
      accountNumber?: string | null;
      scheduleNotes?: string | null;
      notes?: string | null;
      favorite?: boolean;
    }
  ) =>
    apiFetch<DirectoryContact>(`/api/directory/contacts/${id}`, {
      method: 'PUT',
      body: JSON.stringify(body)
    }),
  toggleFavorite: (id: number) =>
    apiFetch<DirectoryContact>(`/api/directory/contacts/${id}/favorite`, {
      method: 'PATCH'
    }),
  deleteContact: (id: number) =>
    apiFetch<void>(`/api/directory/contacts/${id}`, { method: 'DELETE' }),

  listMaintenance: () => apiFetch<HomeAssetMaintenance[]>('/api/directory/maintenance'),
  createMaintenance: (body: {
    name: string;
    category: AssetCategory;
    lastServiceDate?: string | null;
    intervalMonths: number;
    nextServiceDate?: string | null;
    warrantyExpiry?: string | null;
    warrantyPhotoPath?: string | null;
    contactId?: number | null;
    notes?: string | null;
  }) =>
    apiFetch<HomeAssetMaintenance>('/api/directory/maintenance', {
      method: 'POST',
      body: JSON.stringify(body)
    }),
  updateMaintenance: (
    id: number,
    body: {
      name: string;
      category: AssetCategory;
      lastServiceDate?: string | null;
      intervalMonths: number;
      nextServiceDate?: string | null;
      warrantyExpiry?: string | null;
      warrantyPhotoPath?: string | null;
      contactId?: number | null;
      notes?: string | null;
    }
  ) =>
    apiFetch<HomeAssetMaintenance>(`/api/directory/maintenance/${id}`, {
      method: 'PUT',
      body: JSON.stringify(body)
    }),
  completeMaintenance: (id: number, body?: { serviceDate?: string | null; notes?: string | null }) =>
    apiFetch<HomeAssetMaintenance>(`/api/directory/maintenance/${id}/complete`, {
      method: 'POST',
      body: JSON.stringify(body ?? {})
    }),
  deleteMaintenance: (id: number) =>
    apiFetch<void>(`/api/directory/maintenance/${id}`, { method: 'DELETE' })
};
