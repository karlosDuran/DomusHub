import { apiFetch } from './client';
import { Bill, CfeMonitor, HomeAssetMaintenance } from './billsDirectory';
import { CalendarFeedItem, DayPlan } from './calendarMeals';
import { InventorySummary, Product } from './inventory';
import { ExpenseSummary } from './receipts';
import { CutoffInfo, TaskItem } from './tasks';

export type AgentMessageRole = 'USER' | 'ASSISTANT' | 'TOOL';
export type AgentActionType =
  | 'INVENTORY_ADJUST'
  | 'ADD_SHOPPING_ITEM'
  | 'TASK_STATUS_CHANGE'
  | 'CREATE_CALENDAR_EVENT';
export type AgentActionStatus = 'PENDING' | 'CONFIRMED' | 'CANCELLED' | 'BLOCKED_PHOTO';

export interface AgentPendingAction {
  id: number;
  conversationId: number;
  actionType: AgentActionType;
  status: AgentActionStatus;
  summary: string;
  payload: Record<string, unknown>;
  resultMessage: string | null;
  blockedTaskId: number | null;
  createdAt: string;
  resolvedAt: string | null;
}

export interface AgentMessage {
  id: number;
  role: AgentMessageRole;
  content: string;
  modelUsed: string | null;
  toolsUsed: string[];
  latencyMs: number | null;
  createdAt: string;
}

export interface AgentConversationSummary {
  id: number;
  title: string;
  createdAt: string;
  updatedAt: string;
}

export interface AgentConversationDetail {
  id: number;
  title: string;
  activeAgentModel: string;
  messages: AgentMessage[];
  actions: AgentPendingAction[];
}

export interface AgentChatResponse {
  conversationId: number;
  conversationTitle: string;
  assistantMessage: AgentMessage;
  createdActions: AgentPendingAction[];
}

export interface DashboardToday {
  today: string;
  sleepEnabled: boolean;
  sleepStart: string;
  sleepEnd: string;
  activeAgentModel: string;
  cutoffInfo: CutoffInfo;
  myPendingTasks: TaskItem[];
  inventorySummary: InventorySummary;
  expiringProducts: Product[];
  upcomingBills: Bill[];
  cfeMonitor: CfeMonitor;
  upcomingMaintenance: HomeAssetMaintenance[];
  todayAgenda: CalendarFeedItem[];
  todayMenu: DayPlan;
  monthExpenses: ExpenseSummary;
}

export const agentApi = {
  listConversations: () => apiFetch<AgentConversationSummary[]>('/api/agent/conversations'),
  getConversation: (id: number) => apiFetch<AgentConversationDetail>(`/api/agent/conversations/${id}`),
  deleteConversation: (id: number) =>
    apiFetch<void>(`/api/agent/conversations/${id}`, { method: 'DELETE' }),
  chat: (body: { conversationId?: number | null; message: string; modelOverride?: string | null }) =>
    apiFetch<AgentChatResponse>('/api/agent/chat', {
      method: 'POST',
      body: JSON.stringify(body)
    }),
  confirmAction: (id: number) =>
    apiFetch<AgentPendingAction>(`/api/agent/actions/${id}/confirm`, { method: 'POST' }),
  cancelAction: (id: number) =>
    apiFetch<AgentPendingAction>(`/api/agent/actions/${id}/cancel`, { method: 'POST' })
};

export const dashboardApi = {
  getToday: () => apiFetch<DashboardToday>('/api/dashboard/today')
};
