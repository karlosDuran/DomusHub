import { apiFetch } from './client';
import { UserRef } from './tasks';

export type ScheduleCategory = 'SCHOOL' | 'WORK' | 'SPORT' | 'MEDICAL' | 'OTHER';
export type EventCategory = 'FAMILY' | 'OUTING' | 'MEDICAL' | 'SCHOOL' | 'BIRTHDAY' | 'OTHER';
export type MealType = 'BREAKFAST' | 'LUNCH' | 'DINNER';
export type CalendarLayer = 'schedules' | 'events' | 'bills' | 'task_cutoffs' | 'maintenance';

export const SCHEDULE_CATEGORY_LABELS: Record<ScheduleCategory, string> = {
  SCHOOL: 'Escuela',
  WORK: 'Trabajo',
  SPORT: 'Deporte / Clase',
  MEDICAL: 'Médico',
  OTHER: 'Otro'
};

export const EVENT_CATEGORY_LABELS: Record<EventCategory, string> = {
  FAMILY: 'Familiar',
  OUTING: 'Salida',
  MEDICAL: 'Cita médica',
  SCHOOL: 'Escuela',
  BIRTHDAY: 'Cumpleaños',
  OTHER: 'Otro'
};

export const MEAL_TYPE_LABELS: Record<MealType, string> = {
  BREAKFAST: 'Desayuno',
  LUNCH: 'Comida',
  DINNER: 'Cena'
};

export const LAYER_LABELS: Record<CalendarLayer, string> = {
  schedules: 'Horarios fijos',
  events: 'Salidas y eventos',
  bills: 'Recibos',
  task_cutoffs: 'Cortes tareas',
  maintenance: 'Mantenimientos'
};

export interface CalendarSchedule {
  id: number;
  userId: number;
  user: UserRef | null;
  title: string;
  category: ScheduleCategory;
  daysOfWeek: number[];
  startTime: string;
  endTime: string;
  location: string | null;
  paused: boolean;
  notes: string | null;
}

export interface CalendarEvent {
  id: number;
  title: string;
  category: EventCategory;
  startAt: string;
  endAt: string;
  allDay: boolean;
  location: string | null;
  allFamily: boolean;
  participantIds: number[];
  participants: UserRef[];
  createdBy: UserRef | null;
  notes: string | null;
}

export interface CalendarFeedItem {
  id: string;
  layer: CalendarLayer;
  sourceId: number;
  title: string;
  category: string;
  date: string;
  startTime: string | null;
  endTime: string | null;
  allDay: boolean;
  location: string | null;
  allFamily: boolean;
  participants: UserRef[];
  notes: string | null;
  meta: Record<string, unknown>;
}

export interface FreeSlot {
  startTime: string;
  endTime: string;
  durationMinutes: number;
}

export interface FreeSlotsResponse {
  date: string;
  participants: UserRef[];
  windowStart: string;
  windowEnd: string;
  minMinutes: number;
  busyBlocksCount: number;
  slots: FreeSlot[];
}

export interface RecipeIngredient {
  id: number;
  productId: number | null;
  productName: string | null;
  name: string;
  quantity: number;
  unit: string;
  notes: string | null;
  currentStock: number | null;
  inStock: boolean | null;
  missingQuantity: number;
}

export interface Recipe {
  id: number;
  name: string;
  description: string | null;
  servings: number;
  prepMinutes: number | null;
  instructions: string | null;
  tags: string | null;
  ingredients: RecipeIngredient[];
  linkedIngredientsCount: number;
  missingIngredientsCount: number;
  canCookNow: boolean;
}

export interface MealSlot {
  id: number;
  planDate: string;
  mealType: MealType;
  recipeId: number | null;
  recipeName: string | null;
  customTitle: string | null;
  displayTitle: string;
  servings: number;
  cook: UserRef | null;
  notes: string | null;
}

export interface DayPlan {
  date: string;
  breakfast: MealSlot | null;
  lunch: MealSlot | null;
  dinner: MealSlot | null;
}

export interface WeekPlan {
  mondayDate: string;
  sundayDate: string;
  days: DayPlan[];
}

export interface SyncShoppingItem {
  productId: number | null;
  name: string;
  requiredQuantity: number;
  inStockQuantity: number;
  missingQuantity: number;
  unit: string;
  category: string;
  status: 'MISSING' | 'ADDED' | 'WOULD_UPDATE' | 'UPDATED' | 'ALREADY_IN_LIST';
}

export interface SyncShoppingResponse {
  mondayDate: string;
  applied: boolean;
  plannedRecipesCount: number;
  addedCount: number;
  updatedCount: number;
  alreadyInListCount: number;
  items: SyncShoppingItem[];
}

export const calendarApi = {
  listSchedules: (userId?: number) =>
    apiFetch<CalendarSchedule[]>(
      userId ? `/api/calendar/schedules?userId=${userId}` : '/api/calendar/schedules'
    ),
  createSchedule: (body: {
    userId: number;
    title: string;
    category: ScheduleCategory;
    daysOfWeek: number[];
    startTime: string;
    endTime: string;
    location?: string | null;
    paused?: boolean;
    notes?: string | null;
  }) =>
    apiFetch<CalendarSchedule>('/api/calendar/schedules', {
      method: 'POST',
      body: JSON.stringify(body)
    }),
  updateSchedule: (
    id: number,
    body: {
      userId: number;
      title: string;
      category: ScheduleCategory;
      daysOfWeek: number[];
      startTime: string;
      endTime: string;
      location?: string | null;
      paused?: boolean;
      notes?: string | null;
    }
  ) =>
    apiFetch<CalendarSchedule>(`/api/calendar/schedules/${id}`, {
      method: 'PUT',
      body: JSON.stringify(body)
    }),
  togglePauseSchedule: (id: number) =>
    apiFetch<CalendarSchedule>(`/api/calendar/schedules/${id}/toggle-pause`, {
      method: 'PATCH'
    }),
  deleteSchedule: (id: number) =>
    apiFetch<void>(`/api/calendar/schedules/${id}`, { method: 'DELETE' }),

  listEvents: (start?: string, end?: string) => {
    const qs = new URLSearchParams();
    if (start) qs.set('start', start);
    if (end) qs.set('end', end);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return apiFetch<CalendarEvent[]>(`/api/calendar/events${suffix}`);
  },
  createEvent: (body: {
    title: string;
    category: EventCategory;
    startAt: string;
    endAt: string;
    allDay: boolean;
    location?: string | null;
    allFamily: boolean;
    participantIds?: number[];
    notes?: string | null;
  }) =>
    apiFetch<CalendarEvent>('/api/calendar/events', {
      method: 'POST',
      body: JSON.stringify(body)
    }),
  updateEvent: (
    id: number,
    body: {
      title: string;
      category: EventCategory;
      startAt: string;
      endAt: string;
      allDay: boolean;
      location?: string | null;
      allFamily: boolean;
      participantIds?: number[];
      notes?: string | null;
    }
  ) =>
    apiFetch<CalendarEvent>(`/api/calendar/events/${id}`, {
      method: 'PUT',
      body: JSON.stringify(body)
    }),
  deleteEvent: (id: number) =>
    apiFetch<void>(`/api/calendar/events/${id}`, { method: 'DELETE' }),

  getFeed: (params: {
    start: string;
    end: string;
    layers?: CalendarLayer[];
    userId?: number | null;
  }) => {
    const qs = new URLSearchParams();
    qs.set('start', params.start);
    qs.set('end', params.end);
    if (params.layers && params.layers.length > 0) {
      qs.set('layers', params.layers.join(','));
    }
    if (params.userId) {
      qs.set('userId', String(params.userId));
    }
    return apiFetch<CalendarFeedItem[]>(`/api/calendar/feed?${qs.toString()}`);
  },

  findFreeSlots: (params: {
    date: string;
    userIds?: number[];
    minMinutes?: number;
    windowStart?: string;
    windowEnd?: string;
  }) => {
    const qs = new URLSearchParams();
    qs.set('date', params.date);
    if (params.userIds && params.userIds.length > 0) {
      qs.set('userIds', params.userIds.join(','));
    }
    if (params.minMinutes) qs.set('minMinutes', String(params.minMinutes));
    if (params.windowStart) qs.set('windowStart', params.windowStart);
    if (params.windowEnd) qs.set('windowEnd', params.windowEnd);
    return apiFetch<FreeSlotsResponse>(`/api/calendar/free-slots?${qs.toString()}`);
  }
};

export const mealsApi = {
  listRecipes: (params?: { cookableOnly?: boolean; search?: string }) => {
    const qs = new URLSearchParams();
    if (params?.cookableOnly) qs.set('cookableOnly', 'true');
    if (params?.search?.trim()) qs.set('search', params.search.trim());
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return apiFetch<Recipe[]>(`/api/recipes${suffix}`);
  },
  createRecipe: (body: {
    name: string;
    description?: string | null;
    servings: number;
    prepMinutes?: number | null;
    instructions?: string | null;
    tags?: string | null;
    ingredients: Array<{
      productId?: number | null;
      name: string;
      quantity: number;
      unit: string;
      notes?: string | null;
    }>;
  }) =>
    apiFetch<Recipe>('/api/recipes', {
      method: 'POST',
      body: JSON.stringify(body)
    }),
  updateRecipe: (
    id: number,
    body: {
      name: string;
      description?: string | null;
      servings: number;
      prepMinutes?: number | null;
      instructions?: string | null;
      tags?: string | null;
      ingredients: Array<{
        productId?: number | null;
        name: string;
        quantity: number;
        unit: string;
        notes?: string | null;
      }>;
    }
  ) =>
    apiFetch<Recipe>(`/api/recipes/${id}`, {
      method: 'PUT',
      body: JSON.stringify(body)
    }),
  deleteRecipe: (id: number) => apiFetch<void>(`/api/recipes/${id}`, { method: 'DELETE' }),

  getWeekPlan: (mondayDate: string) => apiFetch<WeekPlan>(`/api/meals/week/${mondayDate}`),
  saveWeekPlan: (
    mondayDate: string,
    slots: Array<{
      planDate: string;
      mealType: MealType;
      recipeId?: number | null;
      customTitle?: string | null;
      cookUserId?: number | null;
      servings?: number;
      notes?: string | null;
    }>
  ) =>
    apiFetch<WeekPlan>(`/api/meals/week/${mondayDate}`, {
      method: 'PUT',
      body: JSON.stringify({ slots })
    }),
  syncShopping: (mondayDate: string, apply: boolean) =>
    apiFetch<SyncShoppingResponse>(
      `/api/meals/week/${mondayDate}/sync-shopping?apply=${apply ? 'true' : 'false'}`,
      { method: 'POST' }
    )
};
