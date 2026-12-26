import { useEffect, useState } from 'react';
import {
  ArrowRightLeft,
  Camera,
  CheckCircle2,
  Clock,
  Edit3,
  FileText,
  History,
  Trash2
} from 'lucide-react';
import { toast } from 'sonner';
import { ApiError } from '../../api/client';
import { TaskAuditAction, TaskDetail, TaskItem, TaskStatus, tasksApi } from '../../api/tasks';
import { useAuth } from '../../context/AuthContext';
import { CompressedImageResult } from '../../utils/compressImage';
import { CameraCaptureButton } from '../CameraCaptureButton';
import { Avatar } from '../ui/Avatar';
import { Button } from '../ui/Button';
import { ResponsiveSheet } from '../ui/ResponsiveSheet';
import { SegmentedTabs } from '../ui/SegmentedTabs';

interface TaskDetailSheetProps {
  taskId: number | null;
  autoCompleteOnPhoto?: boolean;
  onClose: () => void;
  onMutated: () => void;
  onEdit: (task: TaskItem) => void;
  onDelegate: (task: TaskItem) => void;
}

const ACTION_LABELS: Record<TaskAuditAction, string> = {
  CREATED: 'Creada',
  STATUS_CHANGED: 'Cambio de estado',
  REASSIGNED: 'Reasignada',
  DELEGATED: 'Delegada',
  PHOTO_ADDED: 'Foto agregada',
  EDITED: 'Editada',
  ARCHIVED_CUTOFF: 'Archivada en corte'
};

function formatDateTime(iso: string): string {
  return new Intl.DateTimeFormat('es-MX', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone: 'America/Merida'
  }).format(new Date(iso));
}

export function TaskDetailSheet({
  taskId,
  autoCompleteOnPhoto = false,
  onClose,
  onMutated,
  onEdit,
  onDelegate
}: TaskDetailSheetProps) {
  const { user } = useAuth();
  const [detail, setDetail] = useState<TaskDetail | null>(null);
  const [loading, setLoading] = useState(false);
  const [tab, setTab] = useState<'details' | 'audit'>('details');
  const [caption, setCaption] = useState('');
  const [uploading, setUploading] = useState(false);
  const [statusBusy, setStatusBusy] = useState(false);
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);

  const loadDetail = async (id: number) => {
    setLoading(true);
    try {
      const data = await tasksApi.getDetail(id);
      setDetail(data);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'No se pudo cargar el detalle.');
      onClose();
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (taskId != null) {
      setTab('details');
      setCaption('');
      setLightboxUrl(null);
      loadDetail(taskId);
    } else {
      setDetail(null);
    }
  }, [taskId]);

  const task = detail?.task ?? null;
  const canDelete =
    task && !task.archived && (user?.role === 'ADMIN' || task.createdBy?.id === user?.id);

  const handleStatus = async (next: TaskStatus) => {
    if (!task) return;
    setStatusBusy(true);
    try {
      await tasksApi.updateStatus(task.id, next);
      toast.success(
        next === 'DONE'
          ? 'Tarea completada'
          : next === 'IN_PROGRESS'
            ? 'Tarea en progreso'
            : 'Movida a Por hacer'
      );
      await loadDetail(task.id);
      onMutated();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'No se pudo cambiar el estado.');
    } finally {
      setStatusBusy(false);
    }
  };

  const handlePhotoUpload = async (compressed: CompressedImageResult) => {
    if (!task) return;
    setUploading(true);
    try {
      const shouldComplete =
        autoCompleteOnPhoto || (task.requirePhoto && task.status !== 'DONE');
      const updated = await tasksApi.uploadPhoto(task.id, compressed.file, {
        caption: caption.trim() || undefined,
        completeTask: shouldComplete
      });
      setDetail(updated);
      setCaption('');
      toast.success(
        shouldComplete
          ? 'Evidencia subida y tarea completada'
          : 'Foto de evidencia agregada'
      );
      onMutated();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'No se pudo subir la foto.');
    } finally {
      setUploading(false);
    }
  };

  const handleDelete = async () => {
    if (!task) return;
    try {
      await tasksApi.deleteTask(task.id);
      toast.success('Tarea eliminada');
      onClose();
      onMutated();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'No se pudo eliminar.');
    }
  };

  return (
    <ResponsiveSheet
      open={taskId != null}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      size="lg"
      title={task?.title ?? 'Cargando tarea...'}
      description={
        task?.archived
          ? 'Registro archivado de un ciclo cerrado (solo lectura).'
          : autoCompleteOnPhoto
            ? 'Sube una foto de evidencia para completar esta tarea automáticamente.'
            : 'Evidencia fotográfica, delegación y bitácora completa.'
      }
    >
      {loading || !detail || !task ? (
        <div className="space-y-3 py-4">
          <div className="h-12 rounded-xl bg-subtle animate-pulse" />
          <div className="h-32 rounded-xl bg-subtle animate-pulse" />
        </div>
      ) : (
        <div className="space-y-5">
          {/* Sub-tabs: Details & Photos vs Audit Log */}
          <SegmentedTabs
            value={tab}
            onValueChange={setTab}
            layoutId="task-detail-tabs"
            options={[
              {
                value: 'details',
                label: 'Detalle y fotos',
                count: detail.photos.length,
                icon: <FileText className="w-4 h-4" />
              },
              {
                value: 'audit',
                label: 'Bitácora',
                count: detail.auditLogs.length,
                icon: <History className="w-4 h-4" />
              }
            ]}
          />

          {tab === 'details' ? (
            <div className="space-y-5">
              {/* Assignee & Metadata Strip */}
              <div className="p-3.5 rounded-2xl bg-subtle/70 border border-line flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  {task.assignee && (
                    <Avatar
                      initials={task.assignee.avatarInitials}
                      color={task.assignee.avatarColor}
                      size="md"
                      showDot
                    />
                  )}
                  <div className="min-w-0">
                    <div className="text-[14px] font-semibold text-ink truncate">
                      {task.assignee?.name ?? 'Sin asignar'}
                    </div>
                    <div className="text-[12px] text-ink-muted">
                      {task.delegatedFrom
                        ? `Delegada por ${task.delegatedFrom.name}${task.delegatedReason ? ` · "${task.delegatedReason}"` : ''}`
                        : task.requirePhoto
                          ? 'Exige foto de evidencia'
                          : 'Evidencia fotográfica opcional'}
                    </div>
                  </div>
                </div>

                {!task.archived && (
                  <div className="flex items-center gap-1.5">
                    {task.status !== 'DONE' && (
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() => {
                          onClose();
                          onDelegate(task);
                        }}
                      >
                        <ArrowRightLeft className="w-3.5 h-3.5" />
                        <span>Delegar</span>
                      </Button>
                    )}
                    <Button
                      type="button"
                      variant="secondary"
                      size="icon"
                      onClick={() => {
                        onClose();
                        onEdit(task);
                      }}
                      aria-label="Editar tarea"
                    >
                      <Edit3 className="w-4 h-4" />
                    </Button>
                    {canDelete && (
                      <Button
                        type="button"
                        variant="danger"
                        size="icon"
                        onClick={handleDelete}
                        aria-label="Eliminar tarea"
                      >
                        <Trash2 className="w-4 h-4" />
                      </Button>
                    )}
                  </div>
                )}
              </div>

              {task.description && (
                <p className="text-[14px] text-ink leading-relaxed whitespace-pre-line">
                  {task.description}
                </p>
              )}

              {/* Quick Status Selector */}
              {!task.archived && (
                <div>
                  <span className="block text-[12.5px] font-semibold text-ink-muted mb-2">
                    Estado
                  </span>
                  <div className="grid grid-cols-3 gap-2">
                    {(
                      [
                        { val: 'TODO', label: 'Por hacer' },
                        { val: 'IN_PROGRESS', label: 'En progreso' },
                        { val: 'DONE', label: 'Hecho' }
                      ] as const
                    ).map(({ val, label }) => {
                      const active = task.status === val;
                      return (
                        <button
                          key={val}
                          type="button"
                          disabled={statusBusy}
                          onClick={() => handleStatus(val)}
                          className={`pressable min-h-[44px] rounded-xl border text-[13px] font-semibold cursor-pointer ${
                            active
                              ? val === 'DONE'
                                ? 'bg-ok-soft border-ok text-ok'
                                : 'bg-accent-soft border-accent text-ink'
                              : 'bg-subtle/60 border-line text-ink-muted hover:bg-subtle hover:text-ink'
                          }`}
                        >
                          {label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Photo Upload Section */}
              {!task.archived && (
                <div className="p-4 rounded-2xl bg-subtle/60 border border-line space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Camera className="w-4 h-4 text-sig-cobalt" />
                      <span className="text-[14px] font-semibold text-ink">
                        {autoCompleteOnPhoto || (task.requirePhoto && task.status !== 'DONE')
                          ? 'Subir evidencia y completar'
                          : 'Agregar foto de evidencia'}
                      </span>
                    </div>
                    {task.requirePhoto && detail.photos.length === 0 && (
                      <span className="text-[11.5px] font-semibold text-warn">Obligatoria</span>
                    )}
                  </div>

                  <input
                    type="text"
                    maxLength={240}
                    value={caption}
                    onChange={(e) => setCaption(e.target.value)}
                    placeholder="Nota breve para la foto (opcional)"
                    className="w-full min-h-[42px] px-3 rounded-xl border border-line-strong bg-surface text-[16px] sm:text-[13.5px] text-ink placeholder:text-ink-subtle focus:border-accent"
                  />

                  <CameraCaptureButton
                    onCaptured={handlePhotoUpload}
                    disabled={uploading}
                  />

                  {uploading && (
                    <p className="text-[13px] font-semibold text-sig-cobalt">
                      Subiendo evidencia comprimida...
                    </p>
                  )}
                </div>
              )}

              {/* Photos Gallery */}
              <div className="space-y-2.5">
                <h3 className="text-[13px] font-semibold text-ink-muted">
                  Fotos guardadas ({detail.photos.length})
                </h3>
                {detail.photos.length === 0 ? (
                  <p className="text-[13px] text-ink-subtle py-2">
                    Aún no hay fotos adjuntas a esta tarea.
                  </p>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                    {detail.photos.map((photo) => (
                      <button
                        key={photo.id}
                        type="button"
                        onClick={() => setLightboxUrl(photo.url)}
                        className="pressable group relative rounded-xl overflow-hidden border border-line bg-subtle aspect-square cursor-pointer text-left"
                      >
                        <img
                          src={photo.url}
                          alt={photo.caption || 'Evidencia de tarea'}
                          className="w-full h-full object-cover"
                        />
                        <div className="absolute inset-x-0 bottom-0 p-2 bg-gradient-to-t from-[#080d24]/90 to-transparent">
                          <div className="text-[11px] font-semibold text-white truncate">
                            {photo.caption || photo.uploadedBy?.name || 'Evidencia'}
                          </div>
                          <div className="text-[10px] text-white/75 tabular-nums">
                            {formatDateTime(photo.createdAt)}
                          </div>
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {lightboxUrl && (
                <div
                  role="dialog"
                  aria-label="Vista completa de evidencia"
                  onClick={() => setLightboxUrl(null)}
                  className="fixed inset-0 z-[60] bg-black/85 backdrop-blur-sm flex items-center justify-center p-4 cursor-zoom-out"
                >
                  <img
                    src={lightboxUrl}
                    alt="Evidencia ampliada"
                    className="max-w-full max-h-[88dvh] rounded-2xl object-contain border border-white/15"
                  />
                </div>
              )}
            </div>
          ) : (
            /* Immutable Audit Log Timeline */
            <div className="space-y-2.5">
              {detail.auditLogs.length === 0 ? (
                <p className="text-[13px] text-ink-muted py-4 text-center">
                  Sin eventos en la bitácora.
                </p>
              ) : (
                detail.auditLogs.map((entry) => (
                  <div
                    key={entry.id}
                    className="p-3.5 rounded-xl bg-subtle/60 border border-line flex items-start gap-3"
                  >
                    {entry.actor ? (
                      <Avatar
                        initials={entry.actor.avatarInitials}
                        color={entry.actor.avatarColor}
                        size="xs"
                        className="mt-0.5 shrink-0"
                      />
                    ) : (
                      <div className="w-7 h-7 rounded-full bg-surface border border-line flex items-center justify-center shrink-0 mt-0.5">
                        <Clock className="w-3.5 h-3.5 text-ink-muted" />
                      </div>
                    )}
                    <div className="flex-1 min-w-0">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-[13px] font-semibold text-ink">
                          {ACTION_LABELS[entry.action] ?? entry.action}
                        </span>
                        <span className="text-[11.5px] text-ink-subtle tabular-nums">
                          {formatDateTime(entry.createdAt)}
                        </span>
                      </div>
                      <div className="text-[12.5px] text-ink-muted mt-0.5">
                        {entry.actor ? `${entry.actor.name} · ` : 'Sistema · '}
                        {entry.note || 'Cambio registrado'}
                      </div>
                    </div>
                    {entry.action === 'STATUS_CHANGED' &&
                      entry.newValue?.status === 'DONE' && (
                        <CheckCircle2 className="w-4 h-4 text-ok shrink-0 mt-1" />
                      )}
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      )}
    </ResponsiveSheet>
  );
}
