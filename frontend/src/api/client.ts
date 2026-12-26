export type UserRole = 'ADMIN' | 'MEMBER';

export interface Profile {
  id: number;
  name: string;
  role: UserRole;
  avatarColor: string;
  avatarInitials: string;
  mustChangePin: boolean;
}

export interface UserMe extends Profile {
  email: string | null;
  appName: string;
  sleepStart: string;
  sleepEnd: string;
}

export interface AdminUser extends Profile {
  email: string | null;
  active: boolean;
  createdAt: string;
}

export interface StoredImage {
  relativePath: string;
  url: string;
  sizeBytes: number;
  width: number;
  height: number;
  originalFormat: string;
}

export class ApiError extends Error {
  status: number;
  code: string;
  retryAfterSeconds?: number;
  isServerUnavailable: boolean;

  constructor(
    status: number,
    code: string,
    message: string,
    retryAfterSeconds?: number,
    isServerUnavailable = false
  ) {
    super(message);
    this.status = status;
    this.code = code;
    this.retryAfterSeconds = retryAfterSeconds;
    this.isServerUnavailable = isServerUnavailable;
  }
}

type UnavailableListener = (unavailable: boolean) => void;
const listeners = new Set<UnavailableListener>();

export function subscribeServerUnavailable(listener: UnavailableListener) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function notifyServerUnavailable(unavailable: boolean) {
  listeners.forEach((fn) => fn(unavailable));
}

export async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const isFormData = init.body instanceof FormData;
  const headers = new Headers(init.headers);
  if (!isFormData && init.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  let res: Response;
  try {
    res = await fetch(path, {
      ...init,
      headers,
      credentials: 'include'
    });
  } catch {
    notifyServerUnavailable(true);
    throw new ApiError(0, 'SERVER_UNAVAILABLE', 'No hay conexión con CasaHub.', undefined, true);
  }

  if (res.status === 502 || res.status === 503 || res.status === 504) {
    notifyServerUnavailable(true);
    throw new ApiError(res.status, 'SERVER_SLEEPING', 'CasaHub está en horario de descanso.', undefined, true);
  }

  notifyServerUnavailable(false);

  if (!res.ok) {
    let payload: { code?: string; message?: string; retryAfterSeconds?: number } = {};
    try {
      payload = await res.json();
    } catch {
      // ignore non-JSON body
    }
    throw new ApiError(
      res.status,
      payload.code || 'API_ERROR',
      payload.message || `Error HTTP ${res.status}`,
      payload.retryAfterSeconds
    );
  }

  if (res.status === 204) {
    return undefined as T;
  }
  return res.json() as Promise<T>;
}

export const api = {
  getProfiles: () => apiFetch<Profile[]>('/api/auth/profiles'),
  login: (userId: number, pin: string) =>
    apiFetch<UserMe>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ userId, pin })
    }),
  logout: () => apiFetch<{ status: string }>('/api/auth/logout', { method: 'POST' }),
  me: () => apiFetch<UserMe>('/api/auth/me'),
  changePin: (currentPin: string, newPin: string) =>
    apiFetch<UserMe>('/api/auth/change-pin', {
      method: 'POST',
      body: JSON.stringify({ currentPin, newPin })
    }),
  uploadMedia: (file: File, type = 'general') => {
    const fd = new FormData();
    fd.append('file', file);
    fd.append('type', type);
    return apiFetch<StoredImage>('/api/media/upload', { method: 'POST', body: fd });
  },
  adminListUsers: () => apiFetch<AdminUser[]>('/api/admin/users'),
  adminCreateUser: (body: {
    name: string;
    role: UserRole;
    pin: string;
    avatarColor: string;
    avatarInitials: string;
    email?: string | null;
  }) =>
    apiFetch<AdminUser>('/api/admin/users', {
      method: 'POST',
      body: JSON.stringify(body)
    }),
  adminUpdateUser: (
    id: number,
    body: {
      name: string;
      role: UserRole;
      avatarColor: string;
      avatarInitials: string;
      email?: string | null;
      active: boolean;
      resetPin?: string | null;
    }
  ) =>
    apiFetch<AdminUser>(`/api/admin/users/${id}`, {
      method: 'PUT',
      body: JSON.stringify(body)
    }),
  adminGetSettings: () => apiFetch<Record<string, unknown>>('/api/admin/settings'),
  adminUpdateSettings: (updates: Record<string, unknown>) =>
    apiFetch<Record<string, unknown>>('/api/admin/settings', {
      method: 'PUT',
      body: JSON.stringify(updates)
    })
};
