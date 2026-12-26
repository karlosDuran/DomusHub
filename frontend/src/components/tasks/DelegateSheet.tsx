import React, { useEffect, useState } from 'react';
import { ArrowRightLeft } from 'lucide-react';
import { toast } from 'sonner';
import { ApiError, Profile } from '../../api/client';
import { TaskItem, tasksApi } from '../../api/tasks';
import { Avatar } from '../ui/Avatar';
import { Button } from '../ui/Button';
import { ResponsiveSheet } from '../ui/ResponsiveSheet';

interface DelegateSheetProps {
  task: TaskItem | null;
  onClose: () => void;
  profiles: Profile[];
  onDelegated: () => void;
}

export function DelegateSheet({ task, onClose, profiles, onDelegated }: DelegateSheetProps) {
  const [targetId, setTargetId] = useState<number | null>(null);
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);

  const candidates = profiles.filter((p) => p.id !== task?.assignee?.id);

  useEffect(() => {
    if (task) {
      setTargetId(candidates[0]?.id ?? null);
      setReason('');
    }
  }, [task?.id]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!task || !targetId) return;
    setSaving(true);
    try {
      const updated = await tasksApi.delegateTask(task.id, targetId, reason.trim() || null);
      toast.success(`Tarea delegada a ${updated.assignee?.name ?? 'integrante'}`);
      onClose();
      onDelegated();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'No se pudo delegar la tarea.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <ResponsiveSheet
      open={Boolean(task)}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      size="md"
      title="Delegar tarea"
      description={
        task
          ? `Cambia quién hace "${task.title}" solo en este ciclo sin alterar la rotación futura.`
          : undefined
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <span className="block text-[13px] font-semibold text-ink-muted mb-2">
            ¿A quién le pasas esta tarea?
          </span>
          <div className="grid grid-cols-2 gap-2">
            {candidates.map((p) => {
              const selected = targetId === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setTargetId(p.id)}
                  className={`pressable min-h-[48px] px-3 py-2 rounded-xl border flex items-center gap-2.5 text-left cursor-pointer ${
                    selected
                      ? 'bg-accent-soft border-accent text-ink'
                      : 'bg-subtle/70 border-line text-ink-muted hover:bg-subtle hover:text-ink'
                  }`}
                >
                  <Avatar initials={p.avatarInitials} color={p.avatarColor} size="sm" />
                  <span className="text-[13.5px] font-semibold truncate">{p.name}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <label htmlFor="del-reason" className="block text-[13px] font-semibold text-ink-muted mb-1.5">
            Motivo (opcional)
          </label>
          <input
            id="del-reason"
            type="text"
            maxLength={280}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Ej. Salgo tarde de clases, cambiamos turno..."
            className="w-full min-h-[46px] px-3.5 rounded-xl border border-line-strong bg-subtle text-[16px] sm:text-[14.5px] text-ink placeholder:text-ink-subtle focus:border-accent"
          />
        </div>

        <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5 pt-2">
          <Button
            type="button"
            variant="secondary"
            size="lg"
            onClick={onClose}
            className="w-full sm:w-auto"
          >
            Cancelar
          </Button>
          <Button
            type="submit"
            size="lg"
            loading={saving}
            disabled={!targetId}
            className="w-full sm:w-auto sm:min-w-[160px]"
          >
            <ArrowRightLeft className="w-4 h-4" />
            <span>Confirmar delegación</span>
          </Button>
        </div>
      </form>
    </ResponsiveSheet>
  );
}
