import React, { useEffect, useState } from 'react';
import { Check, Edit3, Plus, Save, Settings, Shield, UserPlus, Users, X } from 'lucide-react';
import { AdminUser, api, ApiError, UserRole } from '../api/client';
import { useAuth } from '../context/AuthContext';

const COLOR_PALETTE = [
  '#2563EB',
  '#10B981',
  '#F59E0B',
  '#EF4444',
  '#8B5CF6',
  '#EC4899',
  '#06B6D4',
  '#14B8A6',
  '#F97316',
  '#6366F1'
];

export function AdminPage() {
  const { user, refreshMe } = useAuth();
  const [tab, setTab] = useState<'users' | 'settings'>('users');
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [settings, setSettings] = useState<Record<string, unknown>>({});
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // User modal state
  const [editing, setEditing] = useState<AdminUser | null>(null);
  const [creating, setCreating] = useState(false);
  const [formName, setFormName] = useState('');
  const [formRole, setFormRole] = useState<UserRole>('MEMBER');
  const [formColor, setFormColor] = useState(COLOR_PALETTE[0]);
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
      setFeedback({
        type: 'err',
        text: err instanceof ApiError ? err.message : 'No se pudo cargar la administración.'
      });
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
      <div className="p-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-center space-y-2">
        <Shield className="w-8 h-8 mx-auto text-red-500" />
        <h1 className="font-bold text-lg">Acceso restringido</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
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
    setFeedback(null);
  };

  const openCreate = () => {
    setEditing(null);
    setCreating(true);
    setFormName('');
    setFormRole('MEMBER');
    setFormColor(COLOR_PALETTE[users.length % COLOR_PALETTE.length]);
    setFormInitials('');
    setFormEmail('');
    setFormActive(true);
    setFormPin('1234');
    setFeedback(null);
  };

  const closeModal = () => {
    setEditing(null);
    setCreating(false);
  };

  const handleSaveUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingUser(true);
    setFeedback(null);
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
        setFeedback({ type: 'ok', text: `Perfil "${formName}" creado.` });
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
        setFeedback({ type: 'ok', text: `Perfil "${formName}" actualizado.` });
      }
      closeModal();
      await loadData();
      await refreshMe();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof ApiError ? err.message : 'No se pudo guardar el perfil.'
      });
    } finally {
      setSavingUser(false);
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    setFeedback(null);
    try {
      const updated = await api.adminUpdateSettings(settings);
      setSettings(updated);
      await refreshMe();
      setFeedback({ type: 'ok', text: 'Ajustes guardados correctamente.' });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof ApiError ? err.message : 'No se pudieron guardar los ajustes.'
      });
    } finally {
      setSavingSettings(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Sub-tabs */}
      <div className="grid grid-cols-2 gap-2 p-1 rounded-2xl bg-slate-200/70 dark:bg-slate-900">
        <button
          type="button"
          onClick={() => setTab('users')}
          className={`min-h-[44px] rounded-xl text-sm font-semibold flex items-center justify-center gap-2 transition ${
            tab === 'users'
              ? 'bg-white dark:bg-slate-800 text-blue-600 dark:text-blue-400 shadow-sm'
              : 'text-slate-600 dark:text-slate-400'
          }`}
        >
          <Users className="w-4 h-4" />
          <span>Perfiles ({users.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setTab('settings')}
          className={`min-h-[44px] rounded-xl text-sm font-semibold flex items-center justify-center gap-2 transition ${
            tab === 'settings'
              ? 'bg-white dark:bg-slate-800 text-blue-600 dark:text-blue-400 shadow-sm'
              : 'text-slate-600 dark:text-slate-400'
          }`}
        >
          <Settings className="w-4 h-4" />
          <span>Ajustes</span>
        </button>
      </div>

      {feedback && (
        <div
          className={`p-3.5 rounded-2xl text-sm font-medium ${
            feedback.type === 'ok'
              ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-900'
              : 'bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300 border border-red-200 dark:border-red-900'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="h-20 rounded-2xl bg-slate-200/70 dark:bg-slate-900 animate-pulse" />
          ))}
        </div>
      ) : tab === 'users' ? (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-bold text-base">Integrantes de CasaHub</h2>
            <button
              type="button"
              onClick={openCreate}
              className="min-h-[44px] px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4" />
              <span>Nuevo</span>
            </button>
          </div>

          <div className="space-y-2.5">
            {users.map((u) => (
              <div
                key={u.id}
                className={`p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-sm flex items-center gap-3.5 ${
                  !u.active ? 'opacity-55' : ''
                }`}
              >
                <div
                  className="w-12 h-12 rounded-full flex items-center justify-center text-white font-bold text-sm shrink-0"
                  style={{ backgroundColor: u.avatarColor }}
                >
                  {u.avatarInitials}
                </div>

                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-sm truncate">{u.name}</span>
                    {u.role === 'ADMIN' && (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-blue-100 dark:bg-blue-950 text-blue-700 dark:text-blue-300">
                        ADMIN
                      </span>
                    )}
                    {!u.active && (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400">
                        Inactivo
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                    {u.email || 'Sin correo registrado'}
                    {u.mustChangePin ? ' · PIN temporal' : ''}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => openEdit(u)}
                  className="min-w-[44px] min-h-[44px] rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 flex items-center justify-center text-slate-700 dark:text-slate-200"
                  aria-label={`Editar ${u.name}`}
                >
                  <Edit3 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <form
          onSubmit={handleSaveSettings}
          className="p-5 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-sm space-y-4"
        >
          <h2 className="font-bold text-base">Ajustes Generales de CasaHub</h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1">
                Nombre de la aplicación
              </label>
              <input
                type="text"
                value={String(settings.app_name ?? 'CasaHub')}
                onChange={(e) => setSettings({ ...settings, app_name: e.target.value })}
                className="w-full min-h-[46px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1">
                Límite mensual CFE DAC (kWh/mes)
              </label>
              <input
                type="number"
                inputMode="numeric"
                value={Number(settings.cfe_dac_monthly_limit_kwh ?? 1000)}
                onChange={(e) =>
                  setSettings({ ...settings, cfe_dac_monthly_limit_kwh: Number(e.target.value) })
                }
                className="w-full min-h-[46px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1">
                Inicio descanso nocturno
              </label>
              <input
                type="time"
                value={String(settings.sleep_start ?? '22:00')}
                onChange={(e) => setSettings({ ...settings, sleep_start: e.target.value })}
                className="w-full min-h-[46px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1">
                Fin descanso nocturno
              </label>
              <input
                type="time"
                value={String(settings.sleep_end ?? '08:00')}
                onChange={(e) => setSettings({ ...settings, sleep_end: e.target.value })}
                className="w-full min-h-[46px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1">
                Día de corte semanal
              </label>
              <select
                value={String(settings.weekly_cutoff_day ?? 'MONDAY')}
                onChange={(e) => setSettings({ ...settings, weekly_cutoff_day: e.target.value })}
                className="w-full min-h-[46px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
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
              <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1">
                Hora de corte semanal
              </label>
              <input
                type="time"
                value={String(settings.weekly_cutoff_time ?? '08:05')}
                onChange={(e) => setSettings({ ...settings, weekly_cutoff_time: e.target.value })}
                className="w-full min-h-[46px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1">
                Modelo IA Visión (recibos)
              </label>
              <input
                type="text"
                value={String(settings.ai_vision_model ?? 'gemma-4-12b')}
                onChange={(e) => setSettings({ ...settings, ai_vision_model: e.target.value })}
                className="w-full min-h-[46px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1">
                Modelo IA Agente (chat)
              </label>
              <input
                type="text"
                value={String(settings.ai_agent_model ?? 'qwen3.5-9b')}
                onChange={(e) => setSettings({ ...settings, ai_agent_model: e.target.value })}
                className="w-full min-h-[46px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={savingSettings}
            className="w-full min-h-[48px] rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold flex items-center justify-center gap-2 transition disabled:opacity-50"
          >
            <Save className="w-4 h-4" />
            <span>{savingSettings ? 'Guardando...' : 'Guardar ajustes'}</span>
          </button>
        </form>
      )}

      {/* Create / Edit User Modal */}
      {(creating || editing) && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="w-full sm:max-w-md max-h-[90vh] overflow-y-auto bg-white dark:bg-slate-900 rounded-t-3xl sm:rounded-3xl p-6 shadow-2xl border border-slate-200 dark:border-slate-800 safe-bottom">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2.5">
                <UserPlus className="w-5 h-5 text-blue-600 dark:text-blue-400" />
                <h3 className="font-bold text-lg">
                  {creating ? 'Nuevo integrante' : `Editar: ${editing?.name}`}
                </h3>
              </div>
              <button
                type="button"
                onClick={closeModal}
                className="w-11 h-11 rounded-xl flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveUser} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-500 mb-1">Nombre</label>
                <input
                  type="text"
                  required
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  placeholder="Ej. Mamá, Papá, Carlos..."
                  className="w-full min-h-[46px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-500 mb-1">Rol</label>
                  <select
                    value={formRole}
                    onChange={(e) => setFormRole(e.target.value as UserRole)}
                    className="w-full min-h-[46px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
                  >
                    <option value="MEMBER">Miembro</option>
                    <option value="ADMIN">Admin</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-500 mb-1">
                    Iniciales (2 letras)
                  </label>
                  <input
                    type="text"
                    maxLength={4}
                    value={formInitials}
                    onChange={(e) => setFormInitials(e.target.value.toUpperCase())}
                    placeholder="Auto"
                    className="w-full min-h-[46px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm uppercase"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-500 mb-1">
                  Correo (opcional, referencia Cloudflare Access)
                </label>
                <input
                  type="email"
                  value={formEmail}
                  onChange={(e) => setFormEmail(e.target.value)}
                  placeholder="familiar@gmail.com"
                  className="w-full min-h-[46px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-500 mb-2">
                  Color del avatar
                </label>
                <div className="flex flex-wrap gap-2.5">
                  {COLOR_PALETTE.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setFormColor(c)}
                      className="w-9 h-9 rounded-full flex items-center justify-center text-white shadow-sm ring-2 ring-offset-2 ring-offset-white dark:ring-offset-slate-900 transition"
                      style={{
                        backgroundColor: c,
                        borderColor: c,
                        boxShadow: formColor === c ? `0 0 0 2px ${c}` : undefined
                      }}
                    >
                      {formColor === c && <Check className="w-4 h-4" />}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-500 mb-1">
                  {creating ? 'PIN inicial (4 dígitos)' : 'Restablecer PIN (dejar vacío para no cambiar)'}
                </label>
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={4}
                  required={creating}
                  value={formPin}
                  onChange={(e) => setFormPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                  placeholder={creating ? '1234' : 'Opcional (4 dígitos)'}
                  className="w-full min-h-[46px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm tracking-widest"
                />
              </div>

              {!creating && (
                <label className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 cursor-pointer">
                  <span className="text-sm font-medium">Perfil activo</span>
                  <input
                    type="checkbox"
                    checked={formActive}
                    onChange={(e) => setFormActive(e.target.checked)}
                    className="w-5 h-5 accent-blue-600"
                  />
                </label>
              )}

              <button
                type="submit"
                disabled={savingUser}
                className="w-full min-h-[48px] rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold transition disabled:opacity-50"
              >
                {savingUser ? 'Guardando...' : creating ? 'Crear perfil' : 'Guardar cambios'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
