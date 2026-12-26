import React, { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { ApiError, Profile } from '../../api/client';
import { TaskItem, TaskPriority, tasksApi } from '../../api/tasks';
import { Avatar } from '../ui/Avatar';
import { Button } from '../ui/Button';
import { ResponsiveSheet } from '../ui/ResponsiveSheet';
import { Switch } from '../ui/Switch';

interface TaskFormSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  profiles: Profile[];
  defaultUserId: number | null;
  editingTask?: TaskItem | null;
  onSaved: () => void;
}

const INPUT_CLASS =
  'w-full min-h-[46px] px-3.5 rounded-xl border border-line-strong bg-subtle text-[16px] sm:text-[14.5px] text-ink placeholder:text-ink-subtle focus:border-accent';

export function TaskFormSheet({
  open,
  onOpenChange,
  profiles,
  defaultUserId,
  editingTask,
  onSaved
}: TaskFormSheetProps) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState<TaskPriority>('MEDIUM');
  const [assignedTo, setAssignedTo] = useState<number | null>(defaultUserId);
  const [requirePhoto, setRequirePhoto] = useState(false);
  const [dueDate, setDueDate] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (editingTask) {
      setTitle(editingTask.title);
      setDescription(editingTask.description || '');
      setPriority(editingTask.priority);
      setAssignedTo(editingTask.assignee?.id ?? defaultUserId);
      setRequirePhoto(editingTask.requirePhoto);
      setDueDate(editingTask.dueDate || '');
    } else {
      setTitle('');
      setDescription('');
      setPriority('MEDIUM');
      setAssignedTo(defaultUserId);
      setRequirePhoto(false);
      setDueDate('');
    }
  }, [open, editingTask, defaultUserId]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setSaving(true);
    try {
      const payload = {
        title: title.trim(),
        description: description.trim() || null,
        priority,
        assignedTo,
        requirePhoto,
        dueDate: dueDate || null
      };
      if (editingTask) {
        await tasksApi.updateTask(editingTask.id, payload);
        toast.success('Tarea actualizada');
      } else {
        await tasksApi.createTask(payload);
        toast.success('Tarea creada en el tablero');
      }
      onOpenChange(false);
      onSaved();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'No se pudo guardar la tarea.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <ResponsiveSheet
      open={open}
      onOpenChange={onOpenChange}
      size="md"
      title={editingTask ? 'Editar tarea' : 'Nueva tarea familiar'}
      description="Agrega un pendiente único al ciclo actual de la casa."
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label htmlFor="t-title" className="block text-[13px] font-semibold text-ink-muted mb-1.5">
            Título
          </label>
          <input
            id="t-title"
            type="text"
            required
            maxLength={180}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Ej. Sacar basura, limpiar refri, regar plantas..."
            className={INPUT_CLASS}
          />
        </div>

        <div>
          <label htmlFor="t-desc" className="block text-[13px] font-semibold text-ink-muted mb-1.5">
            Detalles (opcional)
          </label>
          <textarea
            id="t-desc"
            rows={3}
            maxLength={2000}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Indicaciones o checklist breve..."
            className="w-full px-3.5 py-2.5 rounded-xl border border-line-strong bg-subtle text-[16px] sm:text-[14.5px] text-ink placeholder:text-ink-subtle focus:border-accent resize-none"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label htmlFor="t-priority" className="block text-[13px] font-semibold text-ink-muted mb-1.5">
              Prioridad
            </label>
            <select
              id="t-priority"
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
            <label htmlFor="t-due" className="block text-[13px] font-semibold text-ink-muted mb-1.5">
              Fecha límite (opcional)
            </label>
            <input
              id="t-due"
              type="date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              className={`${INPUT_CLASS} tabular-nums`}
            />
          </div>
        </div>

        <div>
          <span className="block text-[13px] font-semibold text-ink-muted mb-2">
            Asignar a
          </span>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {profiles.map((p) => {
              const selected = assignedTo === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setAssignedTo(p.id)}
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

        <div className="flex items-center justify-between gap-3 p-3.5 rounded-xl bg-subtle border border-line">
          <div className="min-w-0">
            <div className="text-[14px] font-semibold text-ink">Exigir foto de evidencia</div>
            <div className="text-[12px] text-ink-muted">
              No podrá pasarse a Hecho sin subir al menos una foto
            </div>
          </div>
          <Switch
            checked={requirePhoto}
            onCheckedChange={setRequirePhoto}
            aria-label="Exigir foto de evidencia"
          />
        </div>

        <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5 pt-2">
          <Button
            type="button"
            variant="secondary"
            size="lg"
            onClick={() => onOpenChange(false)}
            className="w-full sm:w-auto"
          >
            Cancelar
          </Button>
          <Button type="submit" size="lg" loading={saving} className="w-full sm:w-auto sm:min-w-[160px]">
            {editingTask ? 'Guardar cambios' : 'Crear tarea'}
          </Button>
        </div>
      </form>
    </ResponsiveSheet>
  );
}
