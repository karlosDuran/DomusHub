import { apiFetch } from './client';

export type TaskPriority = 'LOW' | 'MEDIUM' | 'HIGH';
export type TaskRecurrence = 'WEEKLY' | 'MONTHLY' | 'QUARTERLY';
export type AssignmentMode = 'FIXED' | 'ROTATION';
export type TaskStatus = 'TODO' | 'IN_PROGRESS' | 'DONE';
export type TaskAuditAction =
  | 'CREATED'
  | 'STATUS_CHANGED'
  | 'REASSIGNED'
  | 'DELEGATED'
  | 'PHOTO_ADDED'
  | 'EDITED'
  | 'ARCHIVED_CUTOFF';

export interface UserRef {
  id: number;
  name: string;
  avatarColor: string;
  avatarInitials: string;
}

export interface TaskPhoto {
  id: number;
  taskId: number;
  filePath: string;
  url: string;
  uploadedBy: UserRef | null;
  caption: string | null;
  createdAt: string;
}

export interface TaskAuditEntry {
  id: number;
  taskId: number;
  actor: UserRef | null;
  action: TaskAuditAction;
  oldValue: Record<string, unknown> | null;
  newValue: Record<string, unknown> | null;
  note: string | null;
  createdAt: string;
}

export interface TaskItem {
  id: number;
  templateId: number | null;
  cycleId: number | null;
  title: string;
  description: string | null;
  priority: TaskPriority;
  status: TaskStatus;
  assignee: UserRef | null;
  delegatedFrom: UserRef | null;
  delegatedReason: string | null;
  requirePhoto: boolean;
  dueDate: string | null;
  archived: boolean;
  completedAt: string | null;
  completedBy: UserRef | null;
  createdBy: UserRef | null;
  createdAt: string;
  updatedAt: string;
  photoCount: number;
  photos: TaskPhoto[];
}

export interface TaskDetail {
  task: TaskItem;
  photos: TaskPhoto[];
  auditLogs: TaskAuditEntry[];
}

export interface TaskTemplate {
  id: number;
  title: string;
  description: string | null;
  priority: TaskPriority;
  recurrence: TaskRecurrence;
  assignmentMode: AssignmentMode;
  fixedUser: UserRef | null;
  rotationUsers: UserRef[];
  rotationCursor: number;
  nextAssignedUser: UserRef | null;
  requirePhoto: boolean;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface TaskCycle {
  id: number;
  recurrenceType: TaskRecurrence;
  label: string;
  startedAt: string;
  cutoffAt: string;
  closedAt: string | null;
  totalTasks: number;
  completedTasks: number;
  completionRate: number | null;
  open: boolean;
}

export interface CutoffInfo {
  activeCycle: TaskCycle | null;
  nextCutoffAt: string;
  weeklyCutoffDay: string;
  weeklyCutoffTime: string;
  activeTaskCount: number;
  pendingTaskCount: number;
}

export interface CutoffResult {
  closedCycle: TaskCycle;
  newCycle: TaskCycle;
  archivedTasks: number;
  spawnedTasks: number;
}

export interface UserComplianceRow {
  user: UserRef;
  assigned: number;
  completed: number;
  pending: number;
  delegatedOut: number;
  delegatedIn: number;
  compliancePercent: number | null;
}

export interface ComplianceReport {
  cycle: TaskCycle | null;
  totalTasks: number;
  completedTasks: number;
  overallPercent: number | null;
  users: UserComplianceRow[];
}

export const tasksApi = {
  listTasks: (assignedTo?: number | null) =>
    apiFetch<TaskItem[]>(assignedTo ? `/api/tasks?assignedTo=${assignedTo}` : '/api/tasks'),

  getCutoffInfo: () => apiFetch<CutoffInfo>('/api/tasks/cutoff-info'),

  getDetail: (id: number) => apiFetch<TaskDetail>(`/api/tasks/${id}`),

  createTask: (body: {
    title: string;
    description?: string | null;
    priority: TaskPriority;
    assignedTo: number | null;
    requirePhoto: boolean;
    dueDate?: string | null;
  }) =>
    apiFetch<TaskItem>('/api/tasks', {
      method: 'POST',
      body: JSON.stringify(body)
    }),

  updateTask: (
    id: number,
    body: {
      title: string;
      description?: string | null;
      priority: TaskPriority;
      assignedTo: number | null;
      requirePhoto: boolean;
      dueDate?: string | null;
    }
  ) =>
    apiFetch<TaskItem>(`/api/tasks/${id}`, {
      method: 'PUT',
      body: JSON.stringify(body)
    }),

  updateStatus: (id: number, status: TaskStatus) =>
    apiFetch<TaskItem>(`/api/tasks/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status })
    }),

  uploadPhoto: (id: number, file: File, opts?: { caption?: string; completeTask?: boolean }) => {
    const fd = new FormData();
    fd.append('file', file);
    if (opts?.caption) fd.append('caption', opts.caption);
    if (opts?.completeTask) fd.append('completeTask', 'true');
    return apiFetch<TaskDetail>(`/api/tasks/${id}/photos`, {
      method: 'POST',
      body: fd
    });
  },

  delegateTask: (id: number, toUserId: number, reason?: string | null) =>
    apiFetch<TaskItem>(`/api/tasks/${id}/delegate`, {
      method: 'POST',
      body: JSON.stringify({ toUserId, reason: reason || null })
    }),

  deleteTask: (id: number) => apiFetch<void>(`/api/tasks/${id}`, { method: 'DELETE' }),

  listTemplates: () => apiFetch<TaskTemplate[]>('/api/tasks/templates'),

  createTemplate: (body: {
    title: string;
    description?: string | null;
    priority: TaskPriority;
    recurrence: TaskRecurrence;
    assignmentMode: AssignmentMode;
    fixedUserId?: number | null;
    rotationUserIds?: number[];
    requirePhoto: boolean;
    active: boolean;
    spawnNow?: boolean;
  }) =>
    apiFetch<TaskTemplate>('/api/tasks/templates', {
      method: 'POST',
      body: JSON.stringify(body)
    }),

  updateTemplate: (
    id: number,
    body: {
      title: string;
      description?: string | null;
      priority: TaskPriority;
      recurrence: TaskRecurrence;
      assignmentMode: AssignmentMode;
      fixedUserId?: number | null;
      rotationUserIds?: number[];
      requirePhoto: boolean;
      active: boolean;
    }
  ) =>
    apiFetch<TaskTemplate>(`/api/tasks/templates/${id}`, {
      method: 'PUT',
      body: JSON.stringify(body)
    }),

  spawnTemplate: (id: number) =>
    apiFetch<TaskItem>(`/api/tasks/templates/${id}/spawn`, { method: 'POST' }),

  deleteTemplate: (id: number) =>
    apiFetch<void>(`/api/tasks/templates/${id}`, { method: 'DELETE' }),

  listCycles: () => apiFetch<TaskCycle[]>('/api/tasks/cycles'),

  listCycleTasks: (cycleId: number) =>
    apiFetch<TaskItem[]>(`/api/tasks/cycles/${cycleId}/tasks`),

  runCutoff: (recurrence: TaskRecurrence = 'WEEKLY') =>
    apiFetch<CutoffResult>(`/api/tasks/cycles/run-cutoff?recurrence=${recurrence}`, {
      method: 'POST'
    }),

  getCompliance: (cycleId?: number | null) =>
    apiFetch<ComplianceReport>(
      cycleId ? `/api/tasks/compliance?cycleId=${cycleId}` : '/api/tasks/compliance'
    )
};
