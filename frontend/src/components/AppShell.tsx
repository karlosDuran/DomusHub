import React, { useState } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  Bot,
  CheckSquare,
  CreditCard,
  Home,
  KeyRound,
  LogOut,
  Menu,
  Moon,
  Package,
  Plus,
  Receipt,
  ScanBarcode,
  Shield,
  Sun,
  Users,
  Wallet,
  X
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { ChangePinModal } from './ChangePinModal';

interface AppShellProps {
  children: React.ReactNode;
}

const NAV_ITEMS = [
  { to: '/', label: 'Inicio', icon: Home, end: true },
  { to: '/tareas', label: 'Tareas', icon: CheckSquare },
  { to: '/inventario', label: 'Inventario', icon: Package },
  { to: '/gastos', label: 'Gastos', icon: Wallet },
  { to: '/mas', label: 'Más', icon: Menu }
];

const ROUTE_TITLES: Record<string, string> = {
  '/': 'Hoy en Casa',
  '/tareas': 'Tareas',
  '/inventario': 'Inventario',
  '/gastos': 'Gastos',
  '/mas': 'Más',
  '/admin': 'Administración'
};

export function AppShell({ children }: AppShellProps) {
  const { user, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const location = useLocation();
  const navigate = useNavigate();

  const [menuOpen, setMenuOpen] = useState(false);
  const [dialOpen, setDialOpen] = useState(false);
  const [pinModalOpen, setPinModalOpen] = useState(false);

  const pageTitle = ROUTE_TITLES[location.pathname] ?? 'CasaHub';

  const handleSwitchProfile = async () => {
    setMenuOpen(false);
    await logout();
    navigate('/login');
  };

  const quickActions = [
    { label: 'Escanear recibo', icon: Receipt, color: 'bg-blue-600', to: '/gastos' },
    { label: 'Código de barras', icon: ScanBarcode, color: 'bg-emerald-600', to: '/inventario' },
    { label: 'Nueva tarea', icon: CheckSquare, color: 'bg-amber-500', to: '/tareas' },
    { label: 'Gasto directo', icon: CreditCard, color: 'bg-rose-600', to: '/gastos' },
    { label: 'Preguntar al Agente', icon: Bot, color: 'bg-violet-600', to: '/mas' }
  ];

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Sticky compact mobile header */}
      <header className="sticky top-0 z-30 bg-white/85 dark:bg-slate-900/85 backdrop-blur-md border-b border-slate-200/80 dark:border-slate-800 safe-top">
        <div className="max-w-5xl mx-auto px-4 h-14 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-blue-600 to-indigo-600 flex items-center justify-center text-white font-bold text-sm shadow-sm">
              CH
            </div>
            <div>
              <div className="text-sm font-bold leading-tight">{user?.appName || 'CasaHub'}</div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 leading-tight">{pageTitle}</div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Cambiar tema claro/oscuro"
              className="w-11 h-11 rounded-xl flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
            >
              {theme === 'dark' ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}
            </button>

            <div className="relative">
              <button
                type="button"
                onClick={() => setMenuOpen((v) => !v)}
                aria-label="Menú de perfil"
                className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 transition"
              >
                <span
                  className="w-9 h-9 rounded-full flex items-center justify-center text-white text-xs font-bold shadow-sm ring-2 ring-white dark:ring-slate-900"
                  style={{ backgroundColor: user?.avatarColor || '#2563EB' }}
                >
                  {user?.avatarInitials || 'CH'}
                </span>
              </button>

              {menuOpen && (
                <>
                  <div className="fixed inset-0 z-40" onClick={() => setMenuOpen(false)} />
                  <div className="absolute right-0 mt-2 w-60 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl py-2 z-50">
                    <div className="px-4 py-2.5 border-b border-slate-100 dark:border-slate-800">
                      <div className="font-semibold text-sm truncate">{user?.name}</div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        {user?.role === 'ADMIN' ? 'Administrador' : 'Integrante familiar'}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={handleSwitchProfile}
                      className="w-full min-h-[44px] px-4 text-left text-sm flex items-center gap-3 hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                      <Users className="w-4 h-4 text-slate-500" />
                      <span>Cambiar persona</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        setPinModalOpen(true);
                      }}
                      className="w-full min-h-[44px] px-4 text-left text-sm flex items-center gap-3 hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                      <KeyRound className="w-4 h-4 text-slate-500" />
                      <span>Cambiar mi PIN</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        toggleTheme();
                        setMenuOpen(false);
                      }}
                      className="w-full min-h-[44px] px-4 text-left text-sm flex items-center gap-3 hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                      {theme === 'dark' ? (
                        <Sun className="w-4 h-4 text-slate-500" />
                      ) : (
                        <Moon className="w-4 h-4 text-slate-500" />
                      )}
                      <span>{theme === 'dark' ? 'Modo Claro' : 'Modo Oscuro'}</span>
                    </button>

                    {user?.role === 'ADMIN' && (
                      <button
                        type="button"
                        onClick={() => {
                          setMenuOpen(false);
                          navigate('/admin');
                        }}
                        className="w-full min-h-[44px] px-4 text-left text-sm flex items-center gap-3 hover:bg-slate-50 dark:hover:bg-slate-800 text-blue-600 dark:text-blue-400"
                      >
                        <Shield className="w-4 h-4" />
                        <span>Panel Admin</span>
                      </button>
                    )}

                    <div className="my-1 border-t border-slate-100 dark:border-slate-800" />

                    <button
                      type="button"
                      onClick={handleSwitchProfile}
                      className="w-full min-h-[44px] px-4 text-left text-sm flex items-center gap-3 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30"
                    >
                      <LogOut className="w-4 h-4" />
                      <span>Cerrar sesión</span>
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* Main content with bottom padding for fixed tab bar */}
      <main className="flex-1 w-full max-w-5xl mx-auto px-4 pt-4 pb-28">{children}</main>

      {/* Speed Dial backdrop + menu */}
      {dialOpen && (
        <div
          className="fixed inset-0 z-30 bg-slate-950/45 backdrop-blur-[2px]"
          onClick={() => setDialOpen(false)}
        />
      )}

      <div className="fixed right-4 bottom-[calc(5.25rem+env(safe-area-inset-bottom))] z-40 flex flex-col items-end gap-2.5">
        {dialOpen && (
          <div className="flex flex-col items-end gap-2 mb-1">
            {quickActions.map((act) => {
              const Icon = act.icon;
              return (
                <button
                  key={act.label}
                  type="button"
                  onClick={() => {
                    setDialOpen(false);
                    navigate(act.to);
                  }}
                  className="flex items-center gap-3 pl-4 pr-2.5 py-2 min-h-[46px] rounded-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-lg active:scale-95 transition"
                >
                  <span className="text-sm font-semibold">{act.label}</span>
                  <span className={`w-9 h-9 rounded-full ${act.color} text-white flex items-center justify-center`}>
                    <Icon className="w-4 h-4" />
                  </span>
                </button>
              );
            })}
          </div>
        )}

        <button
          type="button"
          onClick={() => setDialOpen((v) => !v)}
          aria-label={dialOpen ? 'Cerrar acciones rápidas' : 'Acciones rápidas'}
          className={`w-14 h-14 rounded-full shadow-lg shadow-blue-600/30 flex items-center justify-center text-white transition-transform active:scale-95 ${
            dialOpen ? 'bg-slate-800 dark:bg-slate-700 rotate-45' : 'bg-blue-600 hover:bg-blue-700'
          }`}
        >
          {dialOpen ? <X className="w-6 h-6 -rotate-45" /> : <Plus className="w-7 h-7" />}
        </button>
      </div>

      {/* Fixed Bottom Navigation (Thumb-friendly 5 tabs) */}
      <nav className="fixed bottom-0 inset-x-0 z-30 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 safe-bottom">
        <div className="max-w-5xl mx-auto grid grid-cols-5">
          {NAV_ITEMS.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                `min-h-[60px] flex flex-col items-center justify-center gap-1 text-[11px] font-medium transition ${
                  isActive
                    ? 'text-blue-600 dark:text-blue-400'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                }`
              }
            >
              <Icon className="w-5 h-5" />
              <span>{label}</span>
            </NavLink>
          ))}
        </div>
      </nav>

      {/* Forced or manual Change PIN modal */}
      <ChangePinModal
        open={Boolean(user?.mustChangePin) || pinModalOpen}
        forced={Boolean(user?.mustChangePin)}
        onClose={() => setPinModalOpen(false)}
      />
    </div>
  );
}
