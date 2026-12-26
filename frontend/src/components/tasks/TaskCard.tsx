import {
  ArrowRightLeft,
  Calendar,
  Camera,
  Check,
  CheckCircle2,
  Play,
  RotateCcw
} from 'lucide-react';
import { TaskItem, TaskPriority, TaskStatus } from '../../api/tasks';
import { Avatar } from '../ui/Avatar';
import { Button } from '../ui/Button';

interface TaskCardProps {
  task: TaskItem;
  busy?: boolean;
  onOpenDetail: (task: TaskItem) => void;
  onChangeStatus: (task: TaskItem, next: TaskStatus) => void;
  onPhotoAndComplete: (task: TaskItem) => void;
  onDelegate: (task: TaskItem) => void;
}

const PRIORITY_META: Record<TaskPriority, { label: string; barClass: string; textClass: string }> = {
  HIGH: { label: 'Alta', barClass: 'bg-sig-scarlet', textClass: 'text-danger' },
  MEDIUM: { label: 'Media', barClass: 'bg-sig-amber', textClass: 'text-warn' },
  LOW: { label: 'Baja', barClass: 'bg-sig-cobalt', textClass: 'text-sig-cobalt' }
};

function formatShortDate(isoDate: string | null): string | null {
  if (!isoDate) return null;
  const parts = isoDate.split('-').map(Number);
  if (parts.length !== 3) return isoDate;
  const d = new Date(parts[0], parts[1] - 1, parts[2]);
  return new Intl.DateTimeFormat('es-MX', { day: 'numeric', month: 'short' }).format(d);
}

export function TaskCard({
  task,
  busy = false,
  onOpenDetail,
  onChangeStatus,
  onPhotoAndComplete,
  onDelegate
}: TaskCardProps) {
  const priority = PRIORITY_META[task.priority];
  const needsPhotoBeforeDone = task.requirePhoto && task.photoCount === 0;
  const dueLabel = formatShortDate(task.dueDate);

  return (
    <article
      className={`surface-card-interactive rounded-2xl p-4 flex flex-col gap-3.5 relative overflow-hidden ${
        task.status === 'DONE' ? 'opacity-85' : ''
      }`}
    >
      {/* Left transit priority bar */}
      <span
        aria-hidden="true"
        className={`absolute left-0 top-3 bottom-3 w-[3.5px] rounded-r-full ${priority.barClass}`}
      />

      {/* Clickable header / content opens detail */}
      <button
        type="button"
        onClick={() => onOpenDetail(task)}
        className="text-left space-y-2 pl-2 cursor-pointer focus:outline-none"
      >
        <div className="flex items-start justify-between gap-2.5">
          <h3
            className={`text-[15px] font-semibold leading-snug tracking-[-0.01em] ${
              task.status === 'DONE' ? 'line-through text-ink-muted' : 'text-ink'
            }`}
          >
            {task.title}
          </h3>
          {task.assignee && (
            <Avatar
              initials={task.assignee.avatarInitials}
              color={task.assignee.avatarColor}
              size="sm"
              className="shrink-0"
            />
          )}
        </div>

        {task.description && (
          <p className="text-[13px] text-ink-muted line-clamp-2 leading-relaxed">
            {task.description}
          </p>
        )}

        {/* Metadata pills */}
        <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
          <span className={`text-[11.5px] font-semibold ${priority.textClass}`}>
            {priority.label}
          </span>

          {task.assignee && (
            <>
              <span className="text-ink-subtle text-[11px]">·</span>
              <span className="text-[12px] font-medium text-ink-muted truncate max-w-[130px]">
                {task.assignee.name}
              </span>
            </>
          )}

          {dueLabel && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-subtle border border-line text-[11px] font-medium text-ink-muted tabular-nums">
              <Calendar className="w-3 h-3" />
              {dueLabel}
            </span>
          )}

          {task.requirePhoto && (
            <span
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold tabular-nums border ${
                task.photoCount > 0
                  ? 'bg-ok-soft border-ok/25 text-ok'
                  : 'bg-warn-soft border-warn/25 text-warn'
              }`}
            >
              <Camera className="w-3 h-3" />
              {task.photoCount > 0 ? `${task.photoCount} foto${task.photoCount > 1 ? 's' : ''}` : 'Exige foto'}
            </span>
          )}

          {!task.requirePhoto && task.photoCount > 0 && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-subtle border border-line text-[11px] font-medium text-ink-muted tabular-nums">
              <Camera className="w-3 h-3" />
              {task.photoCount}
            </span>
          )}
        </div>

        {/* Delegation badge */}
        {task.delegatedFrom && (
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-accent-soft text-accent-soft-ink text-[11.5px] font-medium">
            <ArrowRightLeft className="w-3 h-3 shrink-0" />
            <span className="truncate">
              Delegada por {task.delegatedFrom.name}
              {task.delegatedReason ? ` · "${task.delegatedReason}"` : ''}
            </span>
          </div>
        )}
      </button>

      {/* One-tap actions */}
      {!task.archived && (
        <div className="pl-2 pt-2 border-t border-line flex items-center gap-2">
          {task.status === 'TODO' && (
            <>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={busy}
                onClick={() => onChangeStatus(task, 'IN_PROGRESS')}
                className="flex-1"
              >
                <Play className="w-3.5 h-3.5" />
                <span>Empezar</span>
              </Button>
              <Button
                type="button"
                variant="primary"
                size="sm"
                disabled={busy}
                onClick={() =>
                  needsPhotoBeforeDone ? onPhotoAndComplete(task) : onChangeStatus(task, 'DONE')
                }
                className="flex-1"
              >
                {needsPhotoBeforeDone ? (
                  <>
                    <Camera className="w-3.5 h-3.5" />
                    <span>Foto y listo</span>
                  </>
                ) : (
                  <>
                    <Check className="w-3.5 h-3.5" />
                    <span>Completar</span>
                  </>
                )}
              </Button>
            </>
          )}

          {task.status === 'IN_PROGRESS' && (
            <Button
              type="button"
              variant="primary"
              size="sm"
              disabled={busy}
              onClick={() =>
                needsPhotoBeforeDone ? onPhotoAndComplete(task) : onChangeStatus(task, 'DONE')
              }
              className="flex-1"
            >
              {needsPhotoBeforeDone ? (
                <>
                  <Camera className="w-3.5 h-3.5" />
                  <span>Foto y completar</span>
                </>
              ) : (
                <>
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Completar</span>
                </>
              )}
            </Button>
          )}

          {task.status === 'DONE' && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={busy}
              onClick={() => onChangeStatus(task, 'IN_PROGRESS')}
              className="flex-1"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reabrir</span>
            </Button>
          )}

          {task.status !== 'DONE' && (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              disabled={busy}
              onClick={() => onDelegate(task)}
              aria-label={`Delegar ${task.title}`}
              title="Delegar a otra persona"
              className="shrink-0"
            >
              <ArrowRightLeft className="w-4 h-4" />
            </Button>
          )}
        </div>
      )}
    </article>
  );
}
