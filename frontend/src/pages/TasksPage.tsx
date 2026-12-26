import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  BarChart3,
  Clock,
  History,
  KanbanSquare,
  Plus,
  Repeat
} from 'lucide-react';
import { toast } from 'sonner';
import { api, ApiError, Profile } from '../api/client';
import { CutoffInfo, TaskItem, TaskStatus, tasksApi } from '../api/tasks';
import { useAuth } from '../context/AuthContext';
import { ComplianceView } from '../components/tasks/ComplianceView';
import { CycleHistoryView } from '../components/tasks/CycleHistoryView';
import { DelegateSheet } from '../components/tasks/DelegateSheet';
import { TaskCard } from '../components/tasks/TaskCard';
import { TaskDetailSheet } from '../components/tasks/TaskDetailSheet';
import { TaskFormSheet } from '../components/tasks/TaskFormSheet';
import { TemplatesView } from '../components/tasks/TemplatesView';
import { Avatar } from '../components/ui/Avatar';
import { Button } from '../components/ui/Button';
import { SegmentedTabs } from '../components/ui/SegmentedTabs';

type TasksSubView = 'board' | 'compliance' | 'history' | 'templates';

function formatCountdown(targetIso: string | undefined, nowMs: number): string {
  if (!targetIso) return 'Programado';
  const diffMs = new Date(targetIso).getTime() - nowMs;
  if (!Number.isFinite(diffMs) || diffMs <= 0) return 'Corte inminente';
  const totalMinutes = Math.floor(diffMs / 60_000);
  const days = Math.floor(totalMinutes / (60 * 24));
  const hours = Math.floor((totalMinutes % (60 * 24)) / 60);
  const mins = totalMinutes % 60;
  if (days > 0) return `Faltan ${days}d ${hours}h ${mins}m`;
  if (hours > 0) return `Faltan ${hours}h ${mins}m`;
  return `Faltan ${mins}m`;
}

export function TasksPage() {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();

  const [subView, setSubView] = useState<TasksSubView>('board');
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [cutoffInfo, setCutoffInfo] = useState<CutoffInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyTaskId, setBusyTaskId] = useState<number | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  // Filter: 'all' | 'mine' | number (profileId)
  const [filter, setFilter] = useState<'all' | 'mine' | number>('all');
  // Mobile active status column
  const [mobileStatus, setMobileStatus] = useState<TaskStatus>('TODO');

  // Modals / Sheets
  const [formOpen, setFormOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<TaskItem | null>(null);
  const [detailTaskId, setDetailTaskId] = useState<number | null>(null);
  const [detailAutoCompletePhoto, setDetailAutoCompletePhoto] = useState(false);
  const [delegatingTask, setDelegatingTask] = useState<TaskItem | null>(null);

  // Live countdown ticker
  const [nowMs, setNowMs] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 30_000);
    return () => clearInterval(id);
  }, []);

  // Open new task sheet if navigated with ?new=1 (from quick action)
  useEffect(() => {
    if (searchParams.get('new') === '1') {
      setEditingTask(null);
      setFormOpen(true);
      searchParams.delete('new');
      setSearchParams(searchParams, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  const loadBoard = useCallback(async () => {
    try {
      const [taskList, info, profs] = await Promise.all([
        tasksApi.listTasks(),
        tasksApi.getCutoffInfo(),
        api.getProfiles()
      ]);
      setTasks(taskList);
      setCutoffInfo(info);
      setProfiles(profs);
      setRefreshKey((k) => k + 1);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'No se pudo cargar el tablero.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadBoard();
  }, [loadBoard]);

  const filteredTasks = useMemo(() => {
    if (filter === 'all') return tasks;
    if (filter === 'mine') return tasks.filter((t) => t.assignee?.id === user?.id);
    return tasks.filter((t) => t.assignee?.id === filter);
  }, [tasks, filter, user?.id]);

  const columns = useMemo(() => {
    const todo = filteredTasks.filter((t) => t.status === 'TODO');
    const inProgress = filteredTasks.filter((t) => t.status === 'IN_PROGRESS');
    const done = filteredTasks.filter((t) => t.status === 'DONE');
    return { TODO: todo, IN_PROGRESS: inProgress, DONE: done };
  }, [filteredTasks]);

  const handleChangeStatus = async (task: TaskItem, next: TaskStatus) => {
    setBusyTaskId(task.id);
    try {
      await tasksApi.updateStatus(task.id, next);
      toast.success(
        next === 'DONE'
          ? `"${task.title}" completada`
          : next === 'IN_PROGRESS'
            ? `"${task.title}" en progreso`
            : `"${task.title}" movida a Por hacer`
      );
      await loadBoard();
    } catch (err) {
      if (err instanceof ApiError && err.code === 'PHOTO_REQUIRED') {
        toast.info('Esta tarea exige foto de evidencia para completarse.');
        setDetailAutoCompletePhoto(true);
        setDetailTaskId(task.id);
      } else {
        toast.error(err instanceof ApiError ? err.message : 'No se pudo actualizar el estado.');
      }
    } finally {
      setBusyTaskId(null);
    }
  };

  const handlePhotoAndComplete = (task: TaskItem) => {
    setDetailAutoCompletePhoto(true);
    setDetailTaskId(task.id);
  };

  const handleOpenDetail = (task: TaskItem) => {
    setDetailAutoCompletePhoto(false);
    setDetailTaskId(task.id);
  };

  const subViewOptions = useMemo(() => {
    const base: Array<{ value: TasksSubView; label: string; icon: React.ReactNode }> = [
      { value: 'board', label: 'Tablero', icon: <KanbanSquare className="w-4 h-4" /> },
      { value: 'compliance', label: 'Cumplimiento', icon: <BarChart3 className="w-4 h-4" /> },
      { value: 'history', label: 'Historial', icon: <History className="w-4 h-4" /> }
    ];
    if (user?.role === 'ADMIN') {
      base.push({ value: 'templates', label: 'Plantillas', icon: <Repeat className="w-4 h-4" /> });
    }
    return base;
  }, [user?.role]);

  const countdownLabel = formatCountdown(cutoffInfo?.nextCutoffAt, nowMs);
  const doneCount = cutoffInfo ? cutoffInfo.activeTaskCount - cutoffInfo.pendingTaskCount : 0;

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-[26px] sm:text-[32px] font-bold tracking-[-0.03em] text-ink leading-tight">
            Tablero de Tareas
          </h1>
          <p className="text-[14px] text-ink-muted mt-0.5">
            {cutoffInfo?.activeCycle?.label ?? 'Ciclo semanal activo'}
          </p>
        </div>

        <Button
          type="button"
          size="md"
          onClick={() => {
            setEditingTask(null);
            setFormOpen(true);
          }}
          className="self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" strokeWidth={2.4} />
          <span>Nueva tarea</span>
        </Button>
      </div>

      {/* Cutoff Countdown Transit Banner */}
      <section className="surface-card rounded-2xl px-4 sm:px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <span className="w-2.5 h-2.5 rounded-full bg-sig-cobalt live-dot shrink-0" />
          <div className="min-w-0">
            <div className="text-[13.5px] font-semibold text-ink flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <span>Próximo corte</span>
              <span className="text-sig-cobalt tabular-nums">{countdownLabel}</span>
            </div>
            <div className="text-[12px] text-ink-muted tabular-nums">
              {cutoffInfo?.weeklyCutoffTime ?? '08:05'} hora Mérida · {doneCount} de{' '}
              {cutoffInfo?.activeTaskCount ?? tasks.length} completadas
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 text-[12px] font-semibold text-ink-muted tabular-nums">
          <Clock className="w-3.5 h-3.5 text-ink-subtle" />
          <span>{cutoffInfo?.pendingTaskCount ?? 0} pendientes</span>
        </div>
      </section>

      {/* Sub-navigation Tabs */}
      <div className="overflow-x-auto pb-1 -mx-1 px-1">
        <SegmentedTabs
          value={subView}
          onValueChange={setSubView}
          layoutId="kanban-subview-pill"
          className="min-w-max sm:min-w-0 sm:max-w-xl"
          options={subViewOptions}
        />
      </div>

      {/* Main Board View */}
      {subView === 'board' && (
        <div className="space-y-4">
          {/* Family Filter Pills */}
          <div className="flex items-center gap-2 overflow-x-auto pb-1 -mx-1 px-1">
            <button
              type="button"
              onClick={() => setFilter('all')}
              className={`pressable min-h-[38px] px-3.5 rounded-full text-[13px] font-semibold border shrink-0 cursor-pointer tabular-nums ${
                filter === 'all'
                  ? 'bg-accent text-accent-fg border-accent'
                  : 'bg-surface border-line text-ink-muted hover:text-ink hover:border-line-strong'
              }`}
            >
              Todas ({tasks.length})
            </button>

            <button
              type="button"
              onClick={() => setFilter('mine')}
              className={`pressable min-h-[38px] px-3.5 rounded-full text-[13px] font-semibold border shrink-0 cursor-pointer tabular-nums ${
                filter === 'mine'
                  ? 'bg-accent text-accent-fg border-accent'
                  : 'bg-surface border-line text-ink-muted hover:text-ink hover:border-line-strong'
              }`}
            >
              Mías ({tasks.filter((t) => t.assignee?.id === user?.id).length})
            </button>

            {profiles.map((p) => {
              const count = tasks.filter((t) => t.assignee?.id === p.id).length;
              const active = filter === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setFilter(p.id)}
                  className={`pressable min-h-[38px] pl-1.5 pr-3 rounded-full text-[13px] font-semibold border shrink-0 flex items-center gap-2 cursor-pointer tabular-nums ${
                    active
                      ? 'bg-accent-soft text-ink border-accent'
                      : 'bg-surface border-line text-ink-muted hover:text-ink hover:border-line-strong'
                  }`}
                >
                  <Avatar initials={p.avatarInitials} color={p.avatarColor} size="xs" />
                  <span>{p.name}</span>
                  {count > 0 && <span className="text-[11.5px] opacity-75">{count}</span>}
                </button>
              );
            })}
          </div>

          {/* Mobile Status Tabs (< 768px) */}
          <div className="md:hidden">
            <SegmentedTabs
              value={mobileStatus}
              onValueChange={setMobileStatus}
              layoutId="mobile-kanban-status-pill"
              options={[
                { value: 'TODO', label: 'Por hacer', count: columns.TODO.length },
                { value: 'IN_PROGRESS', label: 'En curso', count: columns.IN_PROGRESS.length },
                { value: 'DONE', label: 'Hecho', count: columns.DONE.length }
              ]}
            />
          </div>

          {loading ? (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {[1, 2, 3].map((n) => (
                <div key={n} className="h-44 rounded-2xl bg-subtle/60 animate-pulse" />
              ))}
            </div>
          ) : (
            <>
              {/* Mobile Single-Column List (< 768px) */}
              <div className="md:hidden space-y-3">
                {columns[mobileStatus].length === 0 ? (
                  <div className="surface-card rounded-2xl p-8 text-center text-[14px] text-ink-muted">
                    No hay tareas en esta columna.
                  </div>
                ) : (
                  columns[mobileStatus].map((task) => (
                    <TaskCard
                      key={task.id}
                      task={task}
                      busy={busyTaskId === task.id}
                      onOpenDetail={handleOpenDetail}
                      onChangeStatus={handleChangeStatus}
                      onPhotoAndComplete={handlePhotoAndComplete}
                      onDelegate={setDelegatingTask}
                    />
                  ))
                )}
              </div>

              {/* Tablet & Desktop 3-Column Board (>= 768px) */}
              <div className="hidden md:grid md:grid-cols-3 gap-4 items-start">
                {(
                  [
                    {
                      status: 'TODO' as TaskStatus,
                      title: 'Por hacer',
                      dotClass: 'bg-ink-subtle',
                      items: columns.TODO
                    },
                    {
                      status: 'IN_PROGRESS' as TaskStatus,
                      title: 'En progreso',
                      dotClass: 'bg-sig-cobalt',
                      items: columns.IN_PROGRESS
                    },
                    {
                      status: 'DONE' as TaskStatus,
                      title: 'Hecho',
                      dotClass: 'bg-sig-green',
                      items: columns.DONE
                    }
                  ]
                ).map(({ status, title, dotClass, items }) => (
                  <section
                    key={status}
                    className="rounded-[20px] bg-subtle/45 border border-line p-3.5 space-y-3 min-h-[260px]"
                  >
                    <header className="px-1.5 flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className={`w-2.5 h-2.5 rounded-full ${dotClass}`} />
                        <h2 className="text-[14px] font-bold tracking-[-0.01em] text-ink">
                          {title}
                        </h2>
                      </div>
                      <span className="px-2 py-0.5 rounded-full bg-surface border border-line text-[12px] font-semibold text-ink-muted tabular-nums">
                        {items.length}
                      </span>
                    </header>

                    {items.length === 0 ? (
                      <div className="rounded-xl border border-dashed border-line p-6 text-center text-[13px] text-ink-subtle">
                        Sin tareas aquí
                      </div>
                    ) : (
                      <div className="space-y-3">
                        {items.map((task) => (
                          <TaskCard
                            key={task.id}
                            task={task}
                            busy={busyTaskId === task.id}
                            onOpenDetail={handleOpenDetail}
                            onChangeStatus={handleChangeStatus}
                            onPhotoAndComplete={handlePhotoAndComplete}
                            onDelegate={setDelegatingTask}
                          />
                        ))}
                      </div>
                    )}
                  </section>
                ))}
              </div>
            </>
          )}
        </div>
      )}

      {subView === 'compliance' && <ComplianceView refreshKey={refreshKey} />}

      {subView === 'history' && (
        <CycleHistoryView
          refreshKey={refreshKey}
          onInspectTask={(id) => {
            setDetailAutoCompletePhoto(false);
            setDetailTaskId(id);
          }}
        />
      )}

      {subView === 'templates' && user?.role === 'ADMIN' && (
        <TemplatesView profiles={profiles} onBoardChanged={loadBoard} />
      )}

      {/* Sheets */}
      <TaskFormSheet
        open={formOpen}
        onOpenChange={setFormOpen}
        profiles={profiles}
        defaultUserId={user?.id ?? null}
        editingTask={editingTask}
        onSaved={loadBoard}
      />

      <TaskDetailSheet
        taskId={detailTaskId}
        autoCompleteOnPhoto={detailAutoCompletePhoto}
        onClose={() => {
          setDetailTaskId(null);
          setDetailAutoCompletePhoto(false);
        }}
        onMutated={loadBoard}
        onEdit={(task) => {
          setEditingTask(task);
          setFormOpen(true);
        }}
        onDelegate={setDelegatingTask}
      />

      <DelegateSheet
        task={delegatingTask}
        onClose={() => setDelegatingTask(null)}
        profiles={profiles}
        onDelegated={loadBoard}
      />
    </div>
  );
}
