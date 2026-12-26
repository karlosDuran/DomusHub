import React, { useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Camera,
  Edit3,
  Play,
  Plus,
  RefreshCw,
  Repeat,
  Trash2,
  UserCheck
} from 'lucide-react';
import { toast } from 'sonner';
import { ApiError, Profile } from '../../api/client';
import {
  AssignmentMode,
  TaskPriority,
  TaskRecurrence,
  TaskTemplate,
  tasksApi
} from '../../api/tasks';
import { Avatar } from '../ui/Avatar';
import { Button } from '../ui/Button';
import { ResponsiveSheet } from '../ui/ResponsiveSheet';
import { Switch } from '../ui/Switch';

interface TemplatesViewProps {
  profiles: Profile[];
  onBoardChanged: () => void;
}

const INPUT_CLASS =
  'w-full min-h-[46px] px-3.5 rounded-xl border border-line-strong bg-subtle text-[16px] sm:text-[14.5px] text-ink placeholder:text-ink-subtle focus:border-accent';

const RECURRENCE_LABEL: Record<TaskRecurrence, string> = {
  WEEKLY: 'Semanal',
  MONTHLY: 'Mensual',
  QUARTERLY: 'Trimestral'
};

const PRIORITY_BAR: Record<TaskPriority, string> = {
  HIGH: 'bg-sig-scarlet',
  MEDIUM: 'bg-sig-amber',
  LOW: 'bg-sig-cobalt'
};

export function TemplatesView({ profiles, onBoardChanged }: TemplatesViewProps) {
  const [templates, setTemplates] = useState<TaskTemplate[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<number | null>(null);

  // Template create/edit sheet
  const [sheetOpen, setSheetOpen] = useState(false);
  const [editing, setEditing] = useState<TaskTemplate | null>(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState<TaskPriority>('MEDIUM');
  const [recurrence, setRecurrence] = useState<TaskRecurrence>('WEEKLY');
  const [assignmentMode, setAssignmentMode] = useState<AssignmentMode>('ROTATION');
  const [fixedUserId, setFixedUserId] = useState<number | null>(null);
  const [rotationIds, setRotationIds] = useState<number[]>([]);
  const [requirePhoto, setRequirePhoto] = useState(false);
  const [active, setActive] = useState(true);
  const [spawnNow, setSpawnNow] = useState(true);
  const [saving, setSaving] = useState(false);

  // Manual cutoff confirmation sheet
  const [cutoffOpen, setCutoffOpen] = useState(false);
  const [cutoffRecurrence, setCutoffRecurrence] = useState<TaskRecurrence>('WEEKLY');
  const [runningCutoff, setRunningCutoff] = useState(false);

  const loadTemplates = async () => {
    setLoading(true);
    try {
      const list = await tasksApi.listTemplates();
      setTemplates(list);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'No se pudieron cargar las plantillas.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadTemplates();
  }, []);

  const openCreate = () => {
    setEditing(null);
    setTitle('');
    setDescription('');
    setPriority('MEDIUM');
    setRecurrence('WEEKLY');
    setAssignmentMode('ROTATION');
    setFixedUserId(profiles[0]?.id ?? null);
    setRotationIds(profiles.slice(0, Math.min(3, profiles.length)).map((p) => p.id));
    setRequirePhoto(false);
    setActive(true);
    setSpawnNow(true);
    setSheetOpen(true);
  };

  const openEdit = (t: TaskTemplate) => {
    setEditing(t);
    setTitle(t.title);
    setDescription(t.description || '');
    setPriority(t.priority);
    setRecurrence(t.recurrence);
    setAssignmentMode(t.assignmentMode);
    setFixedUserId(t.fixedUser?.id ?? profiles[0]?.id ?? null);
    setRotationIds(t.rotationUsers.map((u) => u.id));
    setRequirePhoto(t.requirePhoto);
    setActive(t.active);
    setSpawnNow(false);
    setSheetOpen(true);
  };

  const toggleRotationUser = (userId: number) => {
    setRotationIds((prev) =>
      prev.includes(userId) ? prev.filter((id) => id !== userId) : [...prev, userId]
    );
  };

  const moveRotationUser = (idx: number, dir: -1 | 1) => {
    setRotationIds((prev) => {
      const target = idx + dir;
      if (target < 0 || target >= prev.length) return prev;
      const copy = [...prev];
      const [item] = copy.splice(idx, 1);
      copy.splice(target, 0, item);
      return copy;
    });
  };

  const handleSaveTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    if (assignmentMode === 'ROTATION' && rotationIds.length < 2) {
      toast.error('Selecciona al menos 2 integrantes para la rotación.');
      return;
    }
    if (assignmentMode === 'FIXED' && !fixedUserId) {
      toast.error('Selecciona una persona fija.');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        title: title.trim(),
        description: description.trim() || null,
        priority,
        recurrence,
        assignmentMode,
        fixedUserId: assignmentMode === 'FIXED' ? fixedUserId : null,
        rotationUserIds: assignmentMode === 'ROTATION' ? rotationIds : [],
        requirePhoto,
        active
      };

      if (editing) {
        await tasksApi.updateTemplate(editing.id, payload);
        toast.success(`Plantilla "${title}" actualizada`);
      } else {
        await tasksApi.createTemplate({ ...payload, spawnNow });
        toast.success(
          spawnNow
            ? `Plantilla "${title}" creada y agregada al tablero`
            : `Plantilla "${title}" creada`
        );
      }

      setSheetOpen(false);
      await loadTemplates();
      onBoardChanged();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'No se pudo guardar la plantilla.');
    } finally {
      setSaving(false);
    }
  };

  const handleSpawnNow = async (t: TaskTemplate) => {
    setBusyId(t.id);
    try {
      const spawned = await tasksApi.spawnTemplate(t.id);
      toast.success(`"${spawned.title}" generada para ${spawned.assignee?.name ?? 'el tablero'}`);
      await loadTemplates();
      onBoardChanged();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'No se pudo generar la tarea.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (t: TaskTemplate) => {
    setBusyId(t.id);
    try {
      await tasksApi.deleteTemplate(t.id);
      toast.success(`Plantilla "${t.title}" eliminada`);
      await loadTemplates();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'No se pudo eliminar la plantilla.');
    } finally {
      setBusyId(null);
    }
  };

  const handleRunCutoff = async () => {
    setRunningCutoff(true);
    try {
      const res = await tasksApi.runCutoff(cutoffRecurrence);
      toast.success(
        `Corte ${RECURRENCE_LABEL[cutoffRecurrence].toLowerCase()} listo: ${res.archivedTasks} archivadas, ${res.spawnedTasks} nuevas`
      );
      setCutoffOpen(false);
      await loadTemplates();
      onBoardChanged();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'No se pudo ejecutar el corte.');
    } finally {
      setRunningCutoff(false);
    }
  };

  const profileById = new Map(profiles.map((p) => [p.id, p]));

  return (
    <div className="space-y-5">
      {/* Admin Actions Bar */}
      <div className="surface-card rounded-[20px] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-[16.5px] font-bold text-ink">Plantillas recurrentes y corte</h2>
          <p className="text-[13px] text-ink-muted mt-0.5">
            Configura tareas semanales, mensuales o trimestrales con persona fija o rotación automática.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Button
            type="button"
            variant="secondary"
            size="md"
            onClick={() => setCutoffOpen(true)}
          >
            <RefreshCw className="w-4 h-4" />
            <span>Ejecutar corte</span>
          </Button>
          <Button type="button" size="md" onClick={openCreate}>
            <Plus className="w-4 h-4" />
            <span>Nueva plantilla</span>
          </Button>
        </div>
      </div>

      {/* Templates Grid */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {[1, 2].map((n) => (
            <div key={n} className="h-36 rounded-2xl bg-subtle/60 animate-pulse" />
          ))}
        </div>
      ) : templates.length === 0 ? (
        <div className="surface-card rounded-2xl p-8 text-center space-y-3">
          <Repeat className="w-7 h-7 mx-auto text-ink-subtle" />
          <div className="text-[15px] font-semibold text-ink">Aún no hay plantillas recurrentes</div>
          <p className="text-[13.5px] text-ink-muted max-w-md mx-auto">
            Crea plantillas semanales o mensuales para que cada lunes a las 08:05 se generen solas y roten entre la familia.
          </p>
          <Button type="button" onClick={openCreate}>
            <Plus className="w-4 h-4" />
            <span>Crear primera plantilla</span>
          </Button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {templates.map((t) => (
            <article
              key={t.id}
              className={`surface-card rounded-2xl p-4 sm:p-5 relative overflow-hidden space-y-3.5 ${
                !t.active ? 'opacity-60' : ''
              }`}
            >
              <span
                aria-hidden="true"
                className={`absolute left-0 top-3 bottom-3 w-[3.5px] rounded-r-full ${PRIORITY_BAR[t.priority]}`}
              />

              <div className="pl-2 flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-[15.5px] font-bold text-ink leading-snug">{t.title}</h3>
                    {!t.active && (
                      <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-subtle text-ink-subtle">
                        Pausada
                      </span>
                    )}
                  </div>
                  {t.description && (
                    <p className="text-[13px] text-ink-muted line-clamp-2 mt-1">{t.description}</p>
                  )}
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <Button
                    type="button"
                    variant="secondary"
                    size="icon"
                    disabled={busyId === t.id}
                    onClick={() => openEdit(t)}
                    aria-label={`Editar ${t.title}`}
                  >
                    <Edit3 className="w-4 h-4" />
                  </Button>
                  <Button
                    type="button"
                    variant="danger"
                    size="icon"
                    disabled={busyId === t.id}
                    onClick={() => handleDelete(t)}
                    aria-label={`Eliminar ${t.title}`}
                  >
                    <Trash2 className="w-4 h-4" />
                  </Button>
                </div>
              </div>

              {/* Badges */}
              <div className="pl-2 flex flex-wrap items-center gap-2 text-[12px]">
                <span className="px-2.5 py-0.5 rounded-full bg-subtle border border-line font-semibold text-ink-muted">
                  {RECURRENCE_LABEL[t.recurrence]}
                </span>
                <span className="px-2.5 py-0.5 rounded-full bg-subtle border border-line font-semibold text-ink-muted inline-flex items-center gap-1">
                  {t.assignmentMode === 'ROTATION' ? (
                    <>
                      <Repeat className="w-3 h-3 text-sig-cobalt" />
                      Rotación ({t.rotationUsers.length})
                    </>
                  ) : (
                    <>
                      <UserCheck className="w-3 h-3 text-sig-green" />
                      Persona fija
                    </>
                  )}
                </span>
                {t.requirePhoto && (
                  <span className="px-2.5 py-0.5 rounded-full bg-warn-soft border border-warn/25 font-semibold text-warn inline-flex items-center gap-1">
                    <Camera className="w-3 h-3" />
                    Exige foto
                  </span>
                )}
              </div>

              {/* Assignment preview */}
              <div className="pl-2 p-3 rounded-xl bg-subtle/65 border border-line flex items-center justify-between gap-3">
                {t.assignmentMode === 'FIXED' ? (
                  <div className="flex items-center gap-2.5 min-w-0">
                    {t.fixedUser && (
                      <Avatar
                        initials={t.fixedUser.avatarInitials}
                        color={t.fixedUser.avatarColor}
                        size="sm"
                      />
                    )}
                    <div className="min-w-0">
                      <div className="text-[11px] text-ink-subtle uppercase tracking-[0.04em]">
                        Asignación fija
                      </div>
                      <div className="text-[13.5px] font-semibold text-ink truncate">
                        {t.fixedUser?.name ?? 'Sin persona'}
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-1.5 min-w-0 flex-1">
                    <div className="text-[11px] text-ink-subtle uppercase tracking-[0.04em]">
                      Orden de rotación · Próximo:{' '}
                      <span className="text-sig-cobalt font-bold">
                        {t.nextAssignedUser?.name ?? '—'}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {t.rotationUsers.map((u, idx) => {
                        const isNext =
                          t.rotationUsers.length > 0 &&
                          idx === t.rotationCursor % t.rotationUsers.length;
                        return (
                          <span
                            key={u.id}
                            className={`inline-flex items-center gap-1.5 pl-1 pr-2 py-0.5 rounded-full text-[11.5px] font-semibold border ${
                              isNext
                                ? 'bg-accent-soft border-accent text-ink'
                                : 'bg-surface border-line text-ink-muted'
                            }`}
                          >
                            <Avatar initials={u.avatarInitials} color={u.avatarColor} size="xs" />
                            <span>{u.name}</span>
                          </span>
                        );
                      })}
                    </div>
                  </div>
                )}

                {t.active && (
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    loading={busyId === t.id}
                    onClick={() => handleSpawnNow(t)}
                    className="shrink-0"
                  >
                    <Play className="w-3.5 h-3.5" />
                    <span>Generar</span>
                  </Button>
                )}
              </div>
            </article>
          ))}
        </div>
      )}

      {/* Create / Edit Template Sheet */}
      <ResponsiveSheet
        open={sheetOpen}
        onOpenChange={setSheetOpen}
        size="lg"
        title={editing ? 'Editar plantilla' : 'Nueva plantilla recurrente'}
        description="Se generará automáticamente en cada fecha de corte con el turno que corresponda."
      >
        <form onSubmit={handleSaveTemplate} className="space-y-4">
          <div>
            <label htmlFor="tpl-title" className="block text-[13px] font-semibold text-ink-muted mb-1.5">
              Título de la tarea
            </label>
            <input
              id="tpl-title"
              type="text"
              required
              maxLength={180}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Ej. Lavar baños, sacar basura, limpiar patio..."
              className={INPUT_CLASS}
            />
          </div>

          <div>
            <label htmlFor="tpl-desc" className="block text-[13px] font-semibold text-ink-muted mb-1.5">
              Instrucciones (opcional)
            </label>
            <textarea
              id="tpl-desc"
              rows={2}
              maxLength={2000}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Detalles de cómo debe quedar lista..."
              className="w-full px-3.5 py-2.5 rounded-xl border border-line-strong bg-subtle text-[16px] sm:text-[14.5px] text-ink placeholder:text-ink-subtle focus:border-accent resize-none"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label htmlFor="tpl-rec" className="block text-[13px] font-semibold text-ink-muted mb-1.5">
                Frecuencia
              </label>
              <select
                id="tpl-rec"
                value={recurrence}
                onChange={(e) => setRecurrence(e.target.value as TaskRecurrence)}
                className={INPUT_CLASS}
              >
                <option value="WEEKLY">Semanal</option>
                <option value="MONTHLY">Mensual</option>
                <option value="QUARTERLY">Trimestral</option>
              </select>
            </div>

            <div>
              <label htmlFor="tpl-prio" className="block text-[13px] font-semibold text-ink-muted mb-1.5">
                Prioridad
              </label>
              <select
                id="tpl-prio"
                value={priority}
                onChange={(e) => setPriority(e.target.value as TaskPriority)}
                className={INPUT_CLASS}
              >
                <option value="HIGH">Alta</option>
                <option value="MEDIUM">Media</option>
                <option value="LOW">Baja</option>
              </select>
            </div>

            <div>
              <label htmlFor="tpl-mode" className="block text-[13px] font-semibold text-ink-muted mb-1.5">
                Asignación
              </label>
              <select
                id="tpl-mode"
                value={assignmentMode}
                onChange={(e) => setAssignmentMode(e.target.value as AssignmentMode)}
                className={INPUT_CLASS}
              >
                <option value="ROTATION">Rotación por turnos</option>
                <option value="FIXED">Persona fija</option>
              </select>
            </div>
          </div>

          {assignmentMode === 'FIXED' ? (
            <div>
              <span className="block text-[13px] font-semibold text-ink-muted mb-2">
                Persona fija
              </span>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {profiles.map((p) => {
                  const selected = fixedUserId === p.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setFixedUserId(p.id)}
                      className={`pressable min-h-[46px] px-2.5 py-2 rounded-xl border flex items-center gap-2 text-left cursor-pointer ${
                        selected
                          ? 'bg-accent-soft border-accent text-ink'
                          : 'bg-subtle/70 border-line text-ink-muted hover:bg-subtle hover:text-ink'
                      }`}
                    >
                      <Avatar initials={p.avatarInitials} color={p.avatarColor} size="xs" />
                      <span className="text-[13px] font-semibold truncate">{p.name}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <div>
                <span className="block text-[13px] font-semibold text-ink-muted mb-2">
                  Selecciona quiénes participan en la rotación (mín. 2)
                </span>
                <div className="flex flex-wrap gap-2">
                  {profiles.map((p) => {
                    const included = rotationIds.includes(p.id);
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => toggleRotationUser(p.id)}
                        className={`pressable min-h-[40px] pl-1.5 pr-3 rounded-full border flex items-center gap-2 text-[13px] font-semibold cursor-pointer ${
                          included
                            ? 'bg-accent-soft border-accent text-ink'
                            : 'bg-subtle/70 border-line text-ink-muted hover:text-ink'
                        }`}
                      >
                        <Avatar initials={p.avatarInitials} color={p.avatarColor} size="xs" />
                        <span>{p.name}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {rotationIds.length > 0 && (
                <div className="p-3 rounded-xl bg-subtle/60 border border-line space-y-2">
                  <div className="text-[12px] font-semibold text-ink-muted">
                    Orden de turnos (usa las flechas para acomodar)
                  </div>
                  <div className="space-y-1.5">
                    {rotationIds.map((uid, idx) => {
                      const prof = profileById.get(uid);
                      if (!prof) return null;
                      return (
                        <div
                          key={uid}
                          className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-surface border border-line"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span className="w-5 text-[12px] font-bold text-sig-cobalt tabular-nums">
                              #{idx + 1}
                            </span>
                            <Avatar
                              initials={prof.avatarInitials}
                              color={prof.avatarColor}
                              size="xs"
                            />
                            <span className="text-[13.5px] font-semibold text-ink truncate">
                              {prof.name}
                            </span>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              disabled={idx === 0}
                              onClick={() => moveRotationUser(idx, -1)}
                              aria-label={`Subir a ${prof.name}`}
                              className="pressable w-8 h-8 rounded-lg flex items-center justify-center text-ink-muted hover:bg-subtle hover:text-ink disabled:opacity-30 cursor-pointer"
                            >
                              <ArrowUp className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              disabled={idx === rotationIds.length - 1}
                              onClick={() => moveRotationUser(idx, 1)}
                              aria-label={`Bajar a ${prof.name}`}
                              className="pressable w-8 h-8 rounded-lg flex items-center justify-center text-ink-muted hover:bg-subtle hover:text-ink disabled:opacity-30 cursor-pointer"
                            >
                              <ArrowDown className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-3 p-3.5 rounded-xl bg-subtle border border-line">
              <div>
                <div className="text-[14px] font-semibold text-ink">Exigir foto de evidencia</div>
                <div className="text-[12px] text-ink-muted">
                  Todas las tareas generadas pedirán foto antes de marcarse Hecho
                </div>
              </div>
              <Switch checked={requirePhoto} onCheckedChange={setRequirePhoto} aria-label="Exigir foto" />
            </div>

            <div className="flex items-center justify-between gap-3 p-3.5 rounded-xl bg-subtle border border-line">
              <div>
                <div className="text-[14px] font-semibold text-ink">Plantilla activa</div>
                <div className="text-[12px] text-ink-muted">
                  Si se pausa, dejará de generarse en los próximos cortes
                </div>
              </div>
              <Switch checked={active} onCheckedChange={setActive} aria-label="Plantilla activa" />
            </div>

            {!editing && active && (
              <div className="flex items-center justify-between gap-3 p-3.5 rounded-xl bg-subtle border border-line">
                <div>
                  <div className="text-[14px] font-semibold text-ink">
                    Crear primera tarea ahora mismo
                  </div>
                  <div className="text-[12px] text-ink-muted">
                    Aparecerá de inmediato en el tablero del ciclo actual
                  </div>
                </div>
                <Switch checked={spawnNow} onCheckedChange={setSpawnNow} aria-label="Crear ahora" />
              </div>
            )}
          </div>

          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5 pt-2">
            <Button
              type="button"
              variant="secondary"
              size="lg"
              onClick={() => setSheetOpen(false)}
              className="w-full sm:w-auto"
            >
              Cancelar
            </Button>
            <Button type="submit" size="lg" loading={saving} className="w-full sm:w-auto sm:min-w-[170px]">
              {editing ? 'Guardar plantilla' : 'Crear plantilla'}
            </Button>
          </div>
        </form>
      </ResponsiveSheet>

      {/* Manual Cutoff Confirmation Sheet */}
      <ResponsiveSheet
        open={cutoffOpen}
        onOpenChange={setCutoffOpen}
        size="md"
        title="Ejecutar corte manual"
        description="Cierra el ciclo actual, archiva tareas hechas e inconclusas en el historial y genera el nuevo ciclo."
      >
        <div className="space-y-4">
          <div>
            <label htmlFor="cutoff-rec" className="block text-[13px] font-semibold text-ink-muted mb-1.5">
              Tipo de corte
            </label>
            <select
              id="cutoff-rec"
              value={cutoffRecurrence}
              onChange={(e) => setCutoffRecurrence(e.target.value as TaskRecurrence)}
              className={INPUT_CLASS}
            >
              <option value="WEEKLY">Semanal (archiva tablero activo y rota semanales)</option>
              <option value="MONTHLY">Mensual (cierra ciclo mensual y rota mensuales)</option>
              <option value="QUARTERLY">Trimestral (cierra ciclo trimestral y rota trimestrales)</option>
            </select>
          </div>

          <div className="p-3.5 rounded-xl bg-warn-soft border border-warn/25 text-[13px] text-warn leading-relaxed">
            Las tareas pendientes del ciclo actual pasarán al Historial de Ciclos como inconclusas y las plantillas activas avanzarán al siguiente turno de rotación.
          </div>

          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5 pt-1">
            <Button
              type="button"
              variant="secondary"
              size="lg"
              onClick={() => setCutoffOpen(false)}
              className="w-full sm:w-auto"
            >
              Cancelar
            </Button>
            <Button
              type="button"
              size="lg"
              loading={runningCutoff}
              onClick={handleRunCutoff}
              className="w-full sm:w-auto"
            >
              <RefreshCw className="w-4 h-4" />
              <span>Confirmar corte</span>
            </Button>
          </div>
        </div>
      </ResponsiveSheet>
    </div>
  );
}
