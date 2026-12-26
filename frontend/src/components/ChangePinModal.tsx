import React, { useState } from 'react';
import { toast } from 'sonner';
import { api, ApiError } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { ResponsiveSheet } from './ui/ResponsiveSheet';
import { Button } from './ui/Button';

interface ChangePinModalProps {
  open: boolean;
  forced?: boolean;
  onClose: () => void;
}

export function ChangePinModal({ open, forced = false, onClose }: ChangePinModalProps) {
  const { setUser } = useAuth();
  const [currentPin, setCurrentPin] = useState('');
  const [newPin, setNewPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const sanitizePin = (v: string) => v.replace(/\D/g, '').slice(0, 4);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (currentPin.length !== 4 || newPin.length !== 4) {
      setError('Todos los PIN deben tener exactamente 4 dígitos.');
      return;
    }
    if (newPin !== confirmPin) {
      setError('El nuevo PIN y su confirmación no coinciden.');
      return;
    }
    setSaving(true);
    try {
      const updated = await api.changePin(currentPin, newPin);
      setUser(updated);
      setCurrentPin('');
      setNewPin('');
      setConfirmPin('');
      toast.success('PIN actualizado correctamente');
      onClose();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'No se pudo cambiar el PIN.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <ResponsiveSheet
      open={open}
      onOpenChange={(next) => {
        if (!next && !forced) onClose();
      }}
      dismissible={!forced}
      title={forced ? 'Actualiza tu PIN temporal' : 'Cambiar mi PIN'}
      description="Elige un código personal de 4 dígitos para entrar a tu perfil."
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label htmlFor="pin-current" className="block text-[13px] font-semibold text-ink-muted mb-1.5">
            PIN actual
          </label>
          <input
            id="pin-current"
            type="password"
            inputMode="numeric"
            autoComplete="current-password"
            pattern="\d{4}"
            maxLength={4}
            value={currentPin}
            onChange={(e) => setCurrentPin(sanitizePin(e.target.value))}
            placeholder="••••"
            className="w-full min-h-[48px] px-4 rounded-xl border border-line-strong bg-subtle text-center text-xl tracking-[0.45em] font-semibold tabular-nums text-ink focus:border-accent"
            required
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="pin-new" className="block text-[13px] font-semibold text-ink-muted mb-1.5">
              Nuevo PIN
            </label>
            <input
              id="pin-new"
              type="password"
              inputMode="numeric"
              autoComplete="new-password"
              pattern="\d{4}"
              maxLength={4}
              value={newPin}
              onChange={(e) => setNewPin(sanitizePin(e.target.value))}
              placeholder="••••"
              className="w-full min-h-[48px] px-4 rounded-xl border border-line-strong bg-subtle text-center text-xl tracking-[0.45em] font-semibold tabular-nums text-ink focus:border-accent"
              required
            />
          </div>
          <div>
            <label htmlFor="pin-confirm" className="block text-[13px] font-semibold text-ink-muted mb-1.5">
              Confirmar
            </label>
            <input
              id="pin-confirm"
              type="password"
              inputMode="numeric"
              autoComplete="new-password"
              pattern="\d{4}"
              maxLength={4}
              value={confirmPin}
              onChange={(e) => setConfirmPin(sanitizePin(e.target.value))}
              placeholder="••••"
              className="w-full min-h-[48px] px-4 rounded-xl border border-line-strong bg-subtle text-center text-xl tracking-[0.45em] font-semibold tabular-nums text-ink focus:border-accent"
              required
            />
          </div>
        </div>

        {error && (
          <div className="p-3 rounded-xl bg-danger-soft text-danger text-[14px] font-medium">
            {error}
          </div>
        )}

        <Button type="submit" size="lg" loading={saving} className="w-full">
          Guardar nuevo PIN
        </Button>
      </form>
    </ResponsiveSheet>
  );
}
