import { useEffect, useState } from 'react';
import {
  AlertCircle,
  Camera,
  CheckCircle2,
  ChevronRight,
  Clock
} from 'lucide-react';
import { toast } from 'sonner';
import { ApiError } from '../../api/client';
import { TaskCycle, TaskItem, TaskRecurrence, tasksApi } from '../../api/tasks';
import { Avatar } from '../ui/Avatar';

interface CycleHistoryViewProps {
  refreshKey: number;
  onInspectTask: (taskId: number) => void;
}

const RECURRENCE_LABELS: Record<TaskRecurrence, string> = {
  WEEKLY: 'Semanal',
  MONTHLY: 'Mensual',
  QUARTERLY: 'Trimestral'
};

function formatDate(iso: string | null): string {
  if (!iso) return '—';
  return new Intl.DateTimeFormat('es-MX', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone: 'America/Merida'
  }).format(new Date(iso));
}

export function CycleHistoryView({ refreshKey, onInspectTask }: CycleHistoryViewProps) {
  const [cycles, setCycles] = useState<TaskCycle[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [cycleTasks, setCycleTasks] = useState<TaskItem[]>([]);
  const [loadingCycles, setLoadingCycles] = useState(true);
  const [loadingTasks, setLoadingTasks] = useState(false);

  useEffect(() => {
    let active = true;
    setLoadingCycles(true);
    tasksApi
      .listCycles()
      .then((list) => {
        if (!active) return;
        setCycles(list);
        if (list.length > 0 && !list.some((c) => c.id === selectedId)) {
          // Prefer most recent closed cycle, fallback to first
          const closed = list.find((c) => !c.open);
          setSelectedId((closed ?? list[0]).id);
        }
      })
      .catch((err) => {
        if (active) {
          toast.error(err instanceof ApiError ? err.message : 'No se pudo cargar el historial.');
        }
      })
      .finally(() => {
        if (active) setLoadingCycles(false);
      });
    return () => {
      active = false;
    };
  }, [refreshKey]);

  useEffect(() => {
    if (selectedId == null) {
      setCycleTasks([]);
      return;
    }
    let active = true;
    setLoadingTasks(true);
    tasksApi
      .listCycleTasks(selectedId)
      .then((list) => {
        if (active) setCycleTasks(list);
      })
      .catch((err) => {
        if (active) {
          toast.error(err instanceof ApiError ? err.message : 'No se pudieron cargar las tareas del ciclo.');
        }
      })
      .finally(() => {
        if (active) setLoadingTasks(false);
      });
    return () => {
      active = false;
    };
  }, [selectedId, refreshKey]);

  const selectedCycle = cycles.find((c) => c.id === selectedId) ?? null;

  if (loadingCycles) {
    return (
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-4 h-64 rounded-2xl bg-subtle/60 animate-pulse" />
        <div className="lg:col-span-8 h-64 rounded-2xl bg-subtle/60 animate-pulse" />
      </div>
    );
  }

  if (cycles.length === 0) {
    return (
      <div className="surface-card rounded-2xl p-8 text-center text-[14px] text-ink-muted">
        Aún no hay ciclos registrados.
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      {/* Left: Cycle list */}
      <section className="lg:col-span-4 surface-card rounded-[20px] overflow-hidden">
        <div className="px-4 py-3.5 border-b border-line flex items-center justify-between">
          <h2 className="text-[14.5px] font-bold text-ink">Ciclos</h2>
          <span className="text-[12px] text-ink-subtle tabular-nums">{cycles.length}</span>
        </div>

        <div className="divide-y divide-line max-h-[520px] overflow-y-auto overscroll-contain">
          {cycles.map((c) => {
            const isSelected = c.id === selectedId;
            return (
              <button
                key={c.id}
                type="button"
                onClick={() => setSelectedId(c.id)}
                className={`pressable w-full px-4 py-3.5 text-left flex items-center gap-3 cursor-pointer transition-colors ${
                  isSelected ? 'bg-accent-soft' : 'hover:bg-subtle/60'
                }`}
              >
                <span
                  className={`w-1.5 h-9 rounded-full shrink-0 ${
                    c.open
                      ? 'bg-sig-cobalt'
                      : (c.completionRate ?? 0) >= 80
                        ? 'bg-sig-green'
                        : 'bg-sig-amber'
                  }`}
                />
                <div className="flex-1 min-w-0">
                  <div className="text-[14px] font-semibold text-ink truncate">{c.label}</div>
                  <div className="text-[12px] text-ink-muted flex items-center gap-2 mt-0.5 tabular-nums">
                    <span>{RECURRENCE_LABELS[c.recurrenceType]}</span>
                    <span>·</span>
                    <span>
                      {c.completedTasks}/{c.totalTasks} hechas
                    </span>
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="text-[13.5px] font-bold text-ink tabular-nums">
                    {c.completionRate != null ? `${c.completionRate}%` : '—'}
                  </div>
                  <div className="text-[10.5px] text-ink-subtle">
                    {c.open ? 'En curso' : 'Cerrado'}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Right: Selected cycle tasks & photo evidences */}
      <section className="lg:col-span-8 surface-card rounded-[20px] overflow-hidden">
        {selectedCycle && (
          <div className="px-5 py-4 border-b border-line flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-[16px] font-bold text-ink">{selectedCycle.label}</h2>
              <p className="text-[12.5px] text-ink-muted tabular-nums mt-0.5">
                {selectedCycle.open
                  ? `Corte programado: ${formatDate(selectedCycle.cutoffAt)}`
                  : `Cerrado el ${formatDate(selectedCycle.closedAt)}`}
              </p>
            </div>
            <span className="px-3 py-1 rounded-full bg-subtle border border-line text-[12.5px] font-semibold text-ink tabular-nums">
              {selectedCycle.completedTasks} / {selectedCycle.totalTasks} completadas
            </span>
          </div>
        )}

        {loadingTasks ? (
          <div className="p-5 space-y-3">
            {[1, 2, 3].map((n) => (
              <div key={n} className="h-20 rounded-xl bg-subtle/60 animate-pulse" />
            ))}
          </div>
        ) : cycleTasks.length === 0 ? (
          <div className="p-8 text-center text-[14px] text-ink-muted">
            No hubo tareas registradas en este ciclo.
          </div>
        ) : (
          <div className="divide-y divide-line">
            {cycleTasks.map((t) => {
              const isDone = t.status === 'DONE';
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => onInspectTask(t.id)}
                  className="pressable w-full px-5 py-4 text-left hover:bg-subtle/50 flex flex-col gap-2.5 cursor-pointer"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-2.5 min-w-0">
                      {isDone ? (
                        <CheckCircle2 className="w-4 h-4 text-ok shrink-0 mt-0.5" />
                      ) : (
                        <AlertCircle className="w-4 h-4 text-warn shrink-0 mt-0.5" />
                      )}
                      <div className="min-w-0">
                        <div className="text-[14.5px] font-semibold text-ink leading-snug">
                          {t.title}
                        </div>
                        <div className="flex flex-wrap items-center gap-2 mt-1 text-[12px] text-ink-muted">
                          {t.assignee && (
                            <span className="inline-flex items-center gap-1.5">
                              <Avatar
                                initials={t.assignee.avatarInitials}
                                color={t.assignee.avatarColor}
                                size="xs"
                              />
                              {t.assignee.name}
                            </span>
                          )}
                          <span>·</span>
                          <span className={isDone ? 'text-ok font-semibold' : 'text-warn font-semibold'}>
                            {isDone
                              ? 'Completada'
                              : t.archived
                                ? 'Inconclusa al corte'
                                : t.status === 'IN_PROGRESS'
                                  ? 'En progreso'
                                  : 'Pendiente'}
                          </span>
                          {t.completedAt && (
                            <span className="inline-flex items-center gap-1 tabular-nums text-ink-subtle">
                              <Clock className="w-3 h-3" />
                              {formatDate(t.completedAt)}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {t.photoCount > 0 && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-subtle border border-line text-[11.5px] font-semibold text-ink-muted tabular-nums">
                          <Camera className="w-3 h-3" />
                          {t.photoCount}
                        </span>
                      )}
                      <ChevronRight className="w-4 h-4 text-ink-subtle" />
                    </div>
                  </div>

                  {/* Inline photo thumbnails preview */}
                  {t.photos && t.photos.length > 0 && (
                    <div className="flex items-center gap-2 pl-6 pt-0.5 overflow-x-auto">
                      {t.photos.slice(0, 4).map((p) => (
                        <img
                          key={p.id}
                          src={p.url}
                          alt={p.caption || 'Evidencia'}
                          className="w-12 h-12 rounded-lg object-cover border border-line shrink-0"
                        />
                      ))}
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
