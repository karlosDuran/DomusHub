import React, { useEffect, useState } from 'react';
import { Activity, Check, Cpu, Edit3, Plus, Save, Settings, Shield, Users } from 'lucide-react';
import { toast } from 'sonner';
import { AdminUser, api, ApiError, UserRole } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { AiLabView } from '../components/admin/AiLabView';
import { ServerHealthView } from '../components/admin/ServerHealthView';
import { Avatar } from '../components/ui/Avatar';
import { Button } from '../components/ui/Button';
import { ResponsiveSheet } from '../components/ui/ResponsiveSheet';
import { SegmentedTabs } from '../components/ui/SegmentedTabs';
import { Switch } from '../components/ui/Switch';

// Restrained mineral identity hues for family avatars (blended gently in OKLab)
const MINERAL_PALETTE = [
  { hex: '#52525b', name: 'Grafito' },
  { hex: '#64748b', name: 'Pizarra' },
  { hex: '#4f6d7a', name: 'Acero' },
  { hex: '#5f7367', name: 'Salvia' },
  { hex: '#8c6d53', name: 'Arena' },
  { hex: '#8b5e58', name: 'Arcilla' },
  { hex: '#6b6482', name: 'Malva' },
  { hex: '#4b6b63', name: 'Jade' }
];

const INPUT_CLASS =
  'w-full min-h-[46px] px-3.5 rounded-xl border border-line-strong bg-subtle text-[16px] sm:text-[14.5px] text-ink placeholder:text-ink-subtle focus:border-ink';

const TIME_24H_OPTIONS: Array<{ value: string; label: string }> = Array.from(
  { length: 24 * 4 },
  (_, idx) => {
    const h = Math.floor(idx / 4);
    const m = (idx % 4) * 15;
    const value = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
    const suffix =
      value === '00:00' ? ' (Medianoche)' : value === '12:00' ? ' (Mediodía)' : '';
    return { value, label: `${value} hrs${suffix}` };
  }
);

export function AdminPage() {
  const { user, refreshMe } = useAuth();
  const [tab, setTab] = useState<'users' | 'ai' | 'health' | 'settings'>('users');
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [settings, setSettings] = useState<Record<string, unknown>>({});
  const [loading, setLoading] = useState(true);

  const [editing, setEditing] = useState<AdminUser | null>(null);
  const [creating, setCreating] = useState(false);
  const [formName, setFormName] = useState('');
  const [formRole, setFormRole] = useState<UserRole>('MEMBER');
  const [formColor, setFormColor] = useState(MINERAL_PALETTE[0].hex);
  const [formInitials, setFormInitials] = useState('');
  const [formEmail, setFormEmail] = useState('');
  const [formActive, setFormActive] = useState(true);
  const [formPin, setFormPin] = useState('');
  const [savingUser, setSavingUser] = useState(false);
  const [savingSettings, setSavingSettings] = useState(false);

  const loadData = async () => {
    setLoading(true);
    try {
      const [uList, sMap] = await Promise.all([api.adminListUsers(), api.adminGetSettings()]);
      setUsers(uList);
      setSettings(sMap);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'No se pudo cargar la administración.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (user?.role === 'ADMIN') {
      loadData();
    }
  }, [user?.role]);

  if (user?.role !== 'ADMIN') {
    return (
      <div className="surface-card p-8 rounded-2xl text-center space-y-2 max-w-md mx-auto mt-8">
        <Shield className="w-7 h-7 mx-auto text-ink-muted" />
        <h1 className="font-semibold text-[18px] text-ink">Acceso restringido</h1>
        <p className="text-[14px] text-ink-muted">
          Esta sección es exclusiva para administradores de CasaHub.
        </p>
      </div>
    );
  }

  const openEdit = (u: AdminUser) => {
    setCreating(false);
    setEditing(u);
    setFormName(u.name);
    setFormRole(u.role);
    setFormColor(u.avatarColor);
    setFormInitials(u.avatarInitials);
    setFormEmail(u.email || '');
    setFormActive(u.active);
    setFormPin('');
  };

  const openCreate = () => {
    setEditing(null);
    setCreating(true);
    setFormName('');
    setFormRole('MEMBER');
    setFormColor(MINERAL_PALETTE[users.length % MINERAL_PALETTE.length].hex);
    setFormInitials('');
    setFormEmail('');
    setFormActive(true);
    setFormPin('1234');
  };

  const closeSheet = () => {
    setEditing(null);
    setCreating(false);
  };

  const handleSaveUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingUser(true);
    try {
      if (creating) {
        await api.adminCreateUser({
          name: formName,
          role: formRole,
          pin: formPin,
          avatarColor: formColor,
          avatarInitials: formInitials || formName.slice(0, 2).toUpperCase(),
          email: formEmail || null
        });
        toast.success(`Perfil "${formName}" creado`);
      } else if (editing) {
        await api.adminUpdateUser(editing.id, {
          name: formName,
          role: formRole,
          avatarColor: formColor,
          avatarInitials: formInitials || formName.slice(0, 2).toUpperCase(),
          email: formEmail || null,
          active: formActive,
          resetPin: formPin.length === 4 ? formPin : null
        });
        toast.success(`Perfil "${formName}" actualizado`);
      }
      closeSheet();
      await loadData();
      await refreshMe();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'No se pudo guardar el perfil.');
    } finally {
      setSavingUser(false);
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    try {
      const updated = await api.adminUpdateSettings(settings);
      setSettings(updated);
      await refreshMe();
      toast.success('Ajustes guardados');
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'No se pudieron guardar los ajustes.');
    } finally {
      setSavingSettings(false);
    }
  };

  const previewInitials = (formInitials || formName.trim().slice(0, 2) || 'CH').toUpperCase();

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-[26px] sm:text-[30px] font-semibold tracking-[-0.03em] text-ink">
            Administración
          </h1>
          <p className="text-[14px] text-ink-muted mt-0.5">
            Perfiles familiares, horarios del servidor y modelos de IA local.
          </p>
        </div>

        <SegmentedTabs
          value={tab}
          onValueChange={setTab}
          layoutId="admin-tabs-pill"
          className="sm:w-[460px]"
          options={[
            {
              value: 'users',
              label: 'Perfiles',
              count: users.length,
              icon: <Users className="w-4 h-4" />
            },
            {
              value: 'ai',
              label: 'Lab IA',
              icon: <Cpu className="w-4 h-4" />
            },
            {
              value: 'health',
              label: 'Salud',
              icon: <Activity className="w-4 h-4" />
            },
            {
              value: 'settings',
              label: 'Ajustes',
              icon: <Settings className="w-4 h-4" />
            }
          ]}
        />
      </div>

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="h-[78px] rounded-2xl bg-subtle/70 animate-pulse" />
          ))}
        </div>
      ) : tab === 'users' ? (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-[15px] font-semibold text-ink-muted">
              Integrantes de la familia
            </h2>
            <Button type="button" onClick={openCreate}>
              <Plus className="w-4 h-4" />
              <span>Nuevo perfil</span>
            </Button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {users.map((u) => (
              <div
                key={u.id}
                className={`surface-card p-4 rounded-2xl flex items-center gap-3.5 ${
                  !u.active ? 'opacity-50' : ''
                }`}
              >
                <Avatar initials={u.avatarInitials} color={u.avatarColor} size="md" showDot />

                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-[15px] text-ink truncate">{u.name}</span>
                    {u.role === 'ADMIN' && (
                      <span className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-subtle border border-line text-ink-muted shrink-0">
                        Admin
                      </span>
                    )}
                    {!u.active && (
                      <span className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-subtle text-ink-subtle shrink-0">
                        Inactivo
                      </span>
                    )}
                  </div>
                  <div className="text-[13px] text-ink-muted truncate mt-0.5">
                    {u.email || 'Sin correo registrado'}
                    {u.mustChangePin ? ' · PIN temporal' : ''}
                  </div>
                </div>

                <Button
                  type="button"
                  variant="secondary"
                  size="icon"
                  onClick={() => openEdit(u)}
                  aria-label={`Editar ${u.name}`}
                >
                  <Edit3 className="w-4 h-4" />
                </Button>
              </div>
            ))}
          </div>
        </div>
      ) : tab === 'ai' ? (
        <AiLabView />
      ) : tab === 'health' ? (
        <ServerHealthView />
      ) : (
        <form onSubmit={handleSaveSettings} className="surface-card p-5 sm:p-6 rounded-2xl space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="s-app-name" className="block text-[13px] font-medium text-ink-muted mb-1.5">
                Nombre de la aplicación
              </label>
              <input
                id="s-app-name"
                type="text"
                value={String(settings.app_name ?? 'CasaHub')}
                onChange={(e) => setSettings({ ...settings, app_name: e.target.value })}
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label htmlFor="s-cfe-limit" className="block text-[13px] font-medium text-ink-muted mb-1.5">
                Límite mensual CFE DAC (kWh/mes)
              </label>
              <input
                id="s-cfe-limit"
                type="number"
                inputMode="numeric"
                value={Number(settings.cfe_dac_monthly_limit_kwh ?? 1000)}
                onChange={(e) =>
                  setSettings({ ...settings, cfe_dac_monthly_limit_kwh: Number(e.target.value) })
                }
                className={`${INPUT_CLASS} tabular-nums`}
              />
            </div>

            <div className="sm:col-span-2 rounded-xl border border-line bg-subtle/60 p-4 space-y-4">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <div className="text-[14px] font-semibold text-ink">
                    Apagado automático nocturno del servidor
                  </div>
                  <div className="text-[12.5px] text-ink-muted">
                    {settings.sleep_enabled === false
                      ? 'Desactivado — el servidor permanece encendido las 24 horas.'
                      : 'Ubuntu lee este horario en formato 24h y programa apagado y encendido RTC automáticamente.'}
                  </div>
                </div>
                <Switch
                  checked={settings.sleep_enabled !== false}
                  onCheckedChange={(checked) =>
                    setSettings({ ...settings, sleep_enabled: checked })
                  }
                />
              </div>

              {settings.sleep_enabled !== false && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
                  <div>
                    <label
                      htmlFor="s-sleep-start"
                      className="block text-[13px] font-medium text-ink-muted mb-1.5"
                    >
                      Hora de apagado (formato 24h)
                    </label>
                    <select
                      id="s-sleep-start"
                      value={String(settings.sleep_start ?? '00:00')}
                      onChange={(e) => setSettings({ ...settings, sleep_start: e.target.value })}
                      className={`${INPUT_CLASS} tabular-nums`}
                    >
                      {!TIME_24H_OPTIONS.some(
                        (o) => o.value === String(settings.sleep_start ?? '00:00')
                      ) && (
                        <option value={String(settings.sleep_start)}>
                          {String(settings.sleep_start)} hrs
                        </option>
                      )}
                      {TIME_24H_OPTIONS.map((o) => (
                        <option key={o.value} value={o.value}>
                          {o.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="s-sleep-end"
                      className="block text-[13px] font-medium text-ink-muted mb-1.5"
                    >
                      Hora de encendido automático (formato 24h)
                    </label>
                    <select
                      id="s-sleep-end"
                      value={String(settings.sleep_end ?? '08:00')}
                      onChange={(e) => setSettings({ ...settings, sleep_end: e.target.value })}
                      className={`${INPUT_CLASS} tabular-nums`}
                    >
                      {!TIME_24H_OPTIONS.some(
                        (o) => o.value === String(settings.sleep_end ?? '08:00')
                      ) && (
                        <option value={String(settings.sleep_end)}>
                          {String(settings.sleep_end)} hrs
                        </option>
                      )}
                      {TIME_24H_OPTIONS.map((o) => (
                        <option key={o.value} value={o.value}>
                          {o.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              )}
            </div>

            <div>
              <label htmlFor="s-cutoff-day" className="block text-[13px] font-medium text-ink-muted mb-1.5">
                Día de corte semanal
              </label>
              <select
                id="s-cutoff-day"
                value={String(settings.weekly_cutoff_day ?? 'MONDAY')}
                onChange={(e) => setSettings({ ...settings, weekly_cutoff_day: e.target.value })}
                className={INPUT_CLASS}
              >
                <option value="MONDAY">Lunes</option>
                <option value="TUESDAY">Martes</option>
                <option value="WEDNESDAY">Miércoles</option>
                <option value="THURSDAY">Jueves</option>
                <option value="FRIDAY">Viernes</option>
                <option value="SATURDAY">Sábado</option>
                <option value="SUNDAY">Domingo</option>
              </select>
            </div>

            <div>
              <label htmlFor="s-cutoff-time" className="block text-[13px] font-medium text-ink-muted mb-1.5">
                Hora de corte semanal
              </label>
              <input
                id="s-cutoff-time"
                type="time"
                value={String(settings.weekly_cutoff_time ?? '08:05')}
                onChange={(e) => setSettings({ ...settings, weekly_cutoff_time: e.target.value })}
                className={`${INPUT_CLASS} tabular-nums`}
              />
            </div>

            <div>
              <label htmlFor="s-ai-vision" className="block text-[13px] font-medium text-ink-muted mb-1.5">
                Modelo IA Visión (recibos)
              </label>
              <input
                id="s-ai-vision"
                type="text"
                autoCapitalize="none"
                autoCorrect="off"
                value={String(settings.ai_vision_model ?? 'gemma-4-12b')}
                onChange={(e) => setSettings({ ...settings, ai_vision_model: e.target.value })}
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label htmlFor="s-ai-agent" className="block text-[13px] font-medium text-ink-muted mb-1.5">
                Modelo IA Agente (chat)
              </label>
              <input
                id="s-ai-agent"
                type="text"
                autoCapitalize="none"
                autoCorrect="off"
                value={String(settings.ai_agent_model ?? 'qwen3.5-9b')}
                onChange={(e) => setSettings({ ...settings, ai_agent_model: e.target.value })}
                className={INPUT_CLASS}
              />
            </div>
          </div>

          <div className="flex justify-end pt-3 border-t border-line">
            <Button type="submit" size="lg" loading={savingSettings} className="w-full sm:w-auto">
              {!savingSettings && <Save className="w-4 h-4" />}
              <span>Guardar ajustes</span>
            </Button>
          </div>
        </form>
      )}

      {/* Responsive Sheet for Create / Edit Profile with Live Avatar Preview */}
      <ResponsiveSheet
        open={creating || Boolean(editing)}
        onOpenChange={(open) => {
          if (!open) closeSheet();
        }}
        title={creating ? 'Nuevo integrante' : `Editar a ${editing?.name}`}
        description="Define nombre, rol, tono personal y PIN de acceso."
      >
        <form onSubmit={handleSaveUser} className="space-y-4">
          <div className="flex items-center gap-3.5 p-3.5 rounded-2xl bg-subtle/70 border border-line">
            <Avatar initials={previewInitials} color={formColor} size="lg" showDot />
            <div className="min-w-0">
              <div className="font-semibold text-[15px] text-ink truncate">
                {formName.trim() || 'Nuevo integrante'}
              </div>
              <div className="text-[12.5px] text-ink-muted">
                {formRole === 'ADMIN' ? 'Administrador' : 'Integrante familiar'}
              </div>
            </div>
          </div>

          <div>
            <label htmlFor="u-name" className="block text-[13px] font-medium text-ink-muted mb-1.5">
              Nombre
            </label>
            <input
              id="u-name"
              type="text"
              required
              value={formName}
              onChange={(e) => setFormName(e.target.value)}
              placeholder="Ej. Mamá, Papá, Carlos..."
              className={INPUT_CLASS}
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="u-role" className="block text-[13px] font-medium text-ink-muted mb-1.5">
                Rol
              </label>
              <select
                id="u-role"
                value={formRole}
                onChange={(e) => setFormRole(e.target.value as UserRole)}
                className={INPUT_CLASS}
              >
                <option value="MEMBER">Miembro</option>
                <option value="ADMIN">Admin</option>
              </select>
            </div>
            <div>
              <label htmlFor="u-initials" className="block text-[13px] font-medium text-ink-muted mb-1.5">
                Iniciales
              </label>
              <input
                id="u-initials"
                type="text"
                maxLength={4}
                value={formInitials}
                onChange={(e) => setFormInitials(e.target.value.toUpperCase())}
                placeholder="Auto"
                className={`${INPUT_CLASS} uppercase`}
              />
            </div>
          </div>

          <div>
            <label htmlFor="u-email" className="block text-[13px] font-medium text-ink-muted mb-1.5">
              Correo (opcional, referencia Cloudflare Access)
            </label>
            <input
              id="u-email"
              type="email"
              autoCapitalize="none"
              autoCorrect="off"
              value={formEmail}
              onChange={(e) => setFormEmail(e.target.value)}
              placeholder="familiar@gmail.com"
              className={INPUT_CLASS}
            />
          </div>

          <div>
            <span className="block text-[13px] font-medium text-ink-muted mb-2">
              Tono identificador
            </span>
            <div className="flex flex-wrap gap-2">
              {MINERAL_PALETTE.map(({ hex, name }) => {
                const isSelected = formColor.toLowerCase() === hex.toLowerCase();
                return (
                  <button
                    key={hex}
                    type="button"
                    title={name}
                    onClick={() => setFormColor(hex)}
                    aria-label={`Tono ${name}`}
                    className="pressable w-9 h-9 rounded-full flex items-center justify-center text-white cursor-pointer border border-black/10 dark:border-white/15"
                    style={{
                      backgroundColor: hex,
                      outline: isSelected ? '2px solid var(--text-primary)' : undefined,
                      outlineOffset: isSelected ? '2px' : undefined
                    }}
                  >
                    {isSelected && <Check className="w-4 h-4" strokeWidth={2.5} />}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label htmlFor="u-pin" className="block text-[13px] font-medium text-ink-muted mb-1.5">
              {creating ? 'PIN inicial (4 dígitos)' : 'Restablecer PIN (opcional)'}
            </label>
            <input
              id="u-pin"
              type="password"
              inputMode="numeric"
              maxLength={4}
              required={creating}
              value={formPin}
              onChange={(e) => setFormPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
              placeholder={creating ? '1234' : 'Vacío para conservar actual'}
              className={`${INPUT_CLASS} tracking-[0.25em] tabular-nums`}
            />
          </div>

          {!creating && (
            <div className="flex items-center justify-between p-3.5 rounded-xl bg-subtle border border-line">
              <div>
                <div className="text-[14px] font-semibold text-ink">Perfil activo</div>
                <div className="text-[12px] text-ink-muted">
                  Visible en la pantalla de entrada familiar
                </div>
              </div>
              <Switch checked={formActive} onCheckedChange={setFormActive} aria-label="Perfil activo" />
            </div>
          )}

          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5 pt-2">
            <Button
              type="button"
              variant="secondary"
              size="lg"
              onClick={closeSheet}
              className="w-full sm:w-auto"
            >
              Cancelar
            </Button>
            <Button type="submit" size="lg" loading={savingUser} className="w-full sm:w-auto sm:min-w-[160px]">
              {creating ? 'Crear perfil' : 'Guardar cambios'}
            </Button>
          </div>
        </form>
      </ResponsiveSheet>
    </div>
  );
}
