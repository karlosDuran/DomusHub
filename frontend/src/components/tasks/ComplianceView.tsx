import { useEffect, useState } from 'react';
import { ArrowRightLeft, CheckCircle2, Clock } from 'lucide-react';
import { toast } from 'sonner';
import { ApiError } from '../../api/client';
import { ComplianceReport, TaskCycle, tasksApi } from '../../api/tasks';
import { Avatar } from '../ui/Avatar';

interface ComplianceViewProps {
  refreshKey: number;
}

function barColor(pct: number | null): string {
  if (pct == null) return 'bg-line-strong';
  if (pct >= 80) return 'bg-sig-green';
  if (pct >= 50) return 'bg-sig-cobalt';
  return 'bg-sig-amber';
}

function pctTextColor(pct: number | null): string {
  if (pct == null) return 'text-ink-subtle';
  if (pct >= 80) return 'text-ok';
  if (pct >= 50) return 'text-sig-cobalt';
  return 'text-warn';
}

export function ComplianceView({ refreshKey }: ComplianceViewProps) {
  const [cycles, setCycles] = useState<TaskCycle[]>([]);
  const [selectedCycleId, setSelectedCycleId] = useState<number | null>(null);
  const [report, setReport] = useState<ComplianceReport | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    Promise.all([tasksApi.listCycles(), tasksApi.getCompliance(selectedCycleId)])
      .then(([cycleList, comp]) => {
        if (!active) return;
        setCycles(cycleList);
        setReport(comp);
        if (selectedCycleId == null && comp.cycle) {
          setSelectedCycleId(comp.cycle.id);
        }
      })
      .catch((err) => {
        if (active) {
          toast.error(err instanceof ApiError ? err.message : 'No se pudo cargar el cumplimiento.');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [selectedCycleId, refreshKey]);

  return (
    <div className="space-y-5">
      {/* Cycle Selector & Family Summary */}
      <div className="surface-card rounded-[20px] p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-[17px] font-bold tracking-[-0.015em] text-ink">
              Cumplimiento familiar
            </h2>
            <p className="text-[13px] text-ink-muted mt-0.5">
              Tareas asignadas, completadas a tiempo y delegadas por integrante.
            </p>
          </div>

          {cycles.length > 0 && (
            <select
              aria-label="Seleccionar ciclo"
              value={selectedCycleId ?? ''}
              onChange={(e) => setSelectedCycleId(e.target.value ? Number(e.target.value) : null)}
              className="min-h-[42px] px-3.5 rounded-xl border border-line-strong bg-subtle text-[14px] font-semibold text-ink focus:border-accent sm:max-w-xs"
            >
              {cycles.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label} {c.open ? '(En curso)' : '(Cerrado)'}
                </option>
              ))}
            </select>
          )}
        </div>

        {loading || !report ? (
          <div className="h-16 rounded-xl bg-subtle/60 animate-pulse" />
        ) : (
          <div className="pt-1 space-y-2.5">
            <div className="flex items-baseline justify-between gap-3">
              <div className="flex items-baseline gap-2.5">
                <span className="text-[32px] font-bold tracking-[-0.03em] text-ink tabular-nums">
                  {report.overallPercent != null ? `${report.overallPercent}%` : '—'}
                </span>
                <span className="text-[13px] text-ink-muted tabular-nums">
                  {report.completedTasks} de {report.totalTasks} tareas completadas
                </span>
              </div>
              {report.cycle && (
                <span
                  className={`px-2.5 py-1 rounded-full text-[11.5px] font-semibold border ${
                    report.cycle.open
                      ? 'bg-accent-soft border-accent/30 text-accent-soft-ink'
                      : 'bg-subtle border-line text-ink-muted'
                  }`}
                >
                  {report.cycle.open ? 'Ciclo activo' : 'Ciclo cerrado'}
                </span>
              )}
            </div>

            <div className="h-2.5 rounded-full bg-subtle overflow-hidden">
              <div
                className={`h-full rounded-full transition-[width] duration-500 ease-[cubic-bezier(0.23,1,0.32,1)] ${barColor(
                  report.overallPercent
                )}`}
                style={{ width: `${report.overallPercent ?? 0}%` }}
              />
            </div>
          </div>
        )}
      </div>

      {/* Per-Member Rows */}
      {loading || !report ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="h-28 rounded-2xl bg-subtle/60 animate-pulse" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {report.users.map((row) => (
            <div
              key={row.user.id}
              className="surface-card rounded-2xl p-4 sm:p-5 space-y-3.5"
            >
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <Avatar
                    initials={row.user.avatarInitials}
                    color={row.user.avatarColor}
                    size="md"
                    showDot
                  />
                  <div className="min-w-0">
                    <div className="font-semibold text-[15px] text-ink truncate">
                      {row.user.name}
                    </div>
                    <div className="text-[12.5px] text-ink-muted tabular-nums">
                      {row.assigned === 0
                        ? 'Sin tareas asignadas'
                        : `${row.completed} de ${row.assigned} completadas`}
                    </div>
                  </div>
                </div>

                <span
                  className={`text-[22px] font-bold tracking-[-0.02em] tabular-nums shrink-0 ${pctTextColor(
                    row.compliancePercent
                  )}`}
                >
                  {row.compliancePercent != null ? `${row.compliancePercent}%` : '—'}
                </span>
              </div>

              <div className="h-2 rounded-full bg-subtle overflow-hidden">
                <div
                  className={`h-full rounded-full transition-[width] duration-500 ease-[cubic-bezier(0.23,1,0.32,1)] ${barColor(
                    row.compliancePercent
                  )}`}
                  style={{ width: `${row.compliancePercent ?? 0}%` }}
                />
              </div>

              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px] text-ink-muted tabular-nums">
                <span className="inline-flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5 text-ok" />
                  {row.completed} hechas
                </span>
                <span className="inline-flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5 text-ink-subtle" />
                  {row.pending} pendientes
                </span>
                {(row.delegatedOut > 0 || row.delegatedIn > 0) && (
                  <span className="inline-flex items-center gap-1 text-accent-soft-ink">
                    <ArrowRightLeft className="w-3.5 h-3.5" />
                    {row.delegatedOut > 0 ? `${row.delegatedOut} delegó` : ''}
                    {row.delegatedOut > 0 && row.delegatedIn > 0 ? ' · ' : ''}
                    {row.delegatedIn > 0 ? `${row.delegatedIn} recibió` : ''}
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
