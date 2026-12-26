import React, { useEffect, useState } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import { motion } from 'motion/react';
import {
  Bot,
  CheckSquare,
  ChevronRight,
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
  Wallet
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { cn } from '../utils/cn';
import { ChangePinModal } from './ChangePinModal';
import { Avatar } from './ui/Avatar';
import { ResponsiveSheet } from './ui/ResponsiveSheet';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from './ui/DropdownMenu';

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

  const [quickOpen, setQuickOpen] = useState(false);
  const [pinModalOpen, setPinModalOpen] = useState(false);
  const [meridaTime, setMeridaTime] = useState(() =>
    new Intl.DateTimeFormat('es-MX', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
      timeZone: 'America/Merida'
    }).format(new Date())
  );

  useEffect(() => {
    const id = setInterval(() => {
      setMeridaTime(
        new Intl.DateTimeFormat('es-MX', {
          hour: '2-digit',
          minute: '2-digit',
          hour12: false,
          timeZone: 'America/Merida'
        }).format(new Date())
      );
    }, 30_000);
    return () => clearInterval(id);
  }, []);

  const pageTitle = ROUTE_TITLES[location.pathname] ?? 'CasaHub';

  const handleSwitchProfile = async () => {
    await logout();
    navigate('/login');
  };

  const quickActions = [
    {
      label: 'Escanear recibo',
      hint: 'Lee tickets con IA local y suma inventario',
      lineColor: 'var(--line-amber)',
      icon: Receipt,
      to: '/gastos'
    },
    {
      label: 'Código de barras',
      hint: 'Descuenta o agrega productos en segundos',
      lineColor: 'var(--line-green)',
      icon: ScanBarcode,
      to: '/inventario'
    },
    {
      label: 'Nueva tarea',
      hint: 'Crea un pendiente en el tablero familiar',
      lineColor: 'var(--line-cobalt)',
      icon: CheckSquare,
      to: '/tareas?new=1'
    },
    {
      label: 'Gasto directo',
      hint: 'Registra un pago sin mover el inventario',
      lineColor: 'var(--line-scarlet)',
      icon: CreditCard,
      to: '/gastos'
    },
    {
      label: 'Preguntar al Agente',
      hint: 'Consulta caducidades, gastos o menú',
      lineColor: 'var(--line-cobalt)',
      icon: Bot,
      to: '/mas'
    }
  ];

  const ProfileDropdown = ({
    align = 'end',
    side = 'bottom',
    fullWidth = false
  }: {
    align?: 'start' | 'end';
    side?: 'top' | 'bottom' | 'right';
    fullWidth?: boolean;
  }) => (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label="Menú de perfil"
          className={cn(
            'pressable min-h-[44px] min-w-[44px] rounded-xl flex items-center gap-2.5 px-2 hover:bg-white/10 cursor-pointer',
            fullWidth && 'lg:w-full justify-center lg:justify-start'
          )}
        >
          <Avatar
            initials={user?.avatarInitials || 'CH'}
            color={user?.avatarColor || '#3b7bff'}
            size="sm"
            onShell
            showDot
          />
          <div className="hidden lg:block text-left min-w-0">
            <div className="text-[13px] font-semibold text-[#f8faff] truncate leading-tight">
              {user?.name}
            </div>
            <div className="text-[11px] text-[#8ea2ca] leading-tight">
              {user?.role === 'ADMIN' ? 'Administrador' : 'Integrante'}
            </div>
          </div>
        </button>
      </DropdownMenuTrigger>

      <DropdownMenuContent align={align} side={side}>
        <div className="px-3 py-2">
          <div className="text-[14px] font-semibold text-ink truncate">{user?.name}</div>
          <div className="text-[12px] text-ink-muted">
            {user?.role === 'ADMIN' ? 'Administrador de CasaHub' : 'Integrante familiar'}
          </div>
        </div>
        <DropdownMenuSeparator />

        <DropdownMenuItem onSelect={handleSwitchProfile}>
          <Users className="w-4 h-4 text-ink-muted" />
          <span>Cambiar persona</span>
        </DropdownMenuItem>

        <DropdownMenuItem onSelect={() => setPinModalOpen(true)}>
          <KeyRound className="w-4 h-4 text-ink-muted" />
          <span>Cambiar mi PIN</span>
        </DropdownMenuItem>

        <DropdownMenuItem onSelect={toggleTheme}>
          {theme === 'dark' ? (
            <Sun className="w-4 h-4 text-ink-muted" />
          ) : (
            <Moon className="w-4 h-4 text-ink-muted" />
          )}
          <span>{theme === 'dark' ? 'Modo diurno (Porcelana)' : 'Modo nocturno (Esmalte)'}</span>
        </DropdownMenuItem>

        {user?.role === 'ADMIN' && (
          <DropdownMenuItem onSelect={() => navigate('/admin')}>
            <Shield className="w-4 h-4 text-sig-cobalt" />
            <span>Administrar familia</span>
          </DropdownMenuItem>
        )}

        <DropdownMenuSeparator />

        <DropdownMenuItem destructive onSelect={handleSwitchProfile}>
          <LogOut className="w-4 h-4" />
          <span>Cerrar sesión</span>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );

  return (
    <div className="min-h-[100dvh] text-ink flex flex-col md:flex-row">
      {/* Committed Midnight-Blue Enamel Rail (Tablet) & Sidebar (Landscape Tablet / Desktop) */}
      <aside className="hidden md:flex md:flex-col md:w-[86px] lg:w-[252px] shrink-0 sticky top-0 h-[100dvh] enamel-shell border-r border-white/14 safe-top safe-bottom">
        {/* Brand header + 4-line signal stripe */}
        <div className="px-3 lg:px-5 pt-5 pb-4">
          <div className="flex items-center justify-center lg:justify-between">
            <div className="flex items-center gap-2.5 min-w-0">
              <img src="/favicon.svg" alt="" className="w-9 h-9 rounded-xl shrink-0" />
              <div className="hidden lg:block min-w-0">
                <div className="text-[16px] font-bold tracking-[-0.02em] text-[#f8faff] leading-tight truncate">
                  {user?.appName || 'CasaHub'}
                </div>
                <div className="text-[11px] text-[#7e93bd] tracking-[0.04em] uppercase">
                  Mérida · Hogar
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Cambiar modo nocturno o diurno"
              className="hidden lg:flex pressable w-9 h-9 rounded-xl items-center justify-center text-[#9bb0d8] hover:bg-white/10 hover:text-white cursor-pointer"
            >
              {theme === 'dark' ? <Sun className="w-[17px] h-[17px]" /> : <Moon className="w-[17px] h-[17px]" />}
            </button>
          </div>

          {/* Subtle 4-colour transit line ribbon */}
          <div className="mt-4 grid grid-cols-4 gap-1 h-[3px]">
            <span className="rounded-full bg-sig-cobalt" />
            <span className="rounded-full bg-sig-green" />
            <span className="rounded-full bg-sig-amber" />
            <span className="rounded-full bg-sig-scarlet" />
          </div>
        </div>

        {/* Primary Cobalt Quick Action CTA */}
        <div className="px-3 lg:px-4 pb-4">
          <button
            type="button"
            onClick={() => setQuickOpen(true)}
            className="pressable w-full min-h-[44px] rounded-xl bg-accent hover:bg-accent-hover text-white font-semibold text-[13.5px] flex items-center justify-center lg:justify-start gap-2.5 px-3 cursor-pointer"
            style={{ boxShadow: 'var(--shadow-fab)' }}
          >
            <Plus className="w-[18px] h-[18px] shrink-0" strokeWidth={2.4} />
            <span className="hidden lg:inline">Acción rápida</span>
          </button>
        </div>

        {/* Navigation Links with Signature 3px Cobalt Indicator */}
        <nav className="flex-1 px-2.5 lg:px-3 space-y-1 overflow-y-auto overscroll-contain">
          {NAV_ITEMS.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                cn(
                  'relative pressable flex flex-col lg:flex-row items-center justify-center lg:justify-start gap-1 lg:gap-3 min-h-[54px] lg:min-h-[44px] px-2 lg:px-3.5 rounded-xl text-[11px] lg:text-[14px] font-medium transition-colors',
                  isActive
                    ? 'text-white font-semibold bg-white/[0.08]'
                    : 'text-[#8ea2ca] hover:bg-white/[0.05] hover:text-white'
                )
              }
            >
              {({ isActive }) => (
                <>
                  {isActive && (
                    <motion.span
                      layoutId="rail-active-bar"
                      transition={{ type: 'spring', duration: 0.34, bounce: 0.14 }}
                      className="absolute left-0 top-2.5 bottom-2.5 w-[3px] rounded-r-full bg-sig-cobalt"
                    />
                  )}
                  <Icon className="w-[19px] h-[19px] shrink-0" strokeWidth={isActive ? 2.2 : 1.8} />
                  <span>{label}</span>
                </>
              )}
            </NavLink>
          ))}

          {user?.role === 'ADMIN' && (
            <NavLink
              to="/admin"
              className={({ isActive }) =>
                cn(
                  'relative pressable flex flex-col lg:flex-row items-center justify-center lg:justify-start gap-1 lg:gap-3 min-h-[54px] lg:min-h-[44px] px-2 lg:px-3.5 rounded-xl text-[11px] lg:text-[14px] font-medium transition-colors mt-2',
                  isActive
                    ? 'text-white font-semibold bg-white/[0.08]'
                    : 'text-[#8ea2ca] hover:bg-white/[0.05] hover:text-white'
                )
              }
            >
              {({ isActive }) => (
                <>
                  {isActive && (
                    <motion.span
                      layoutId="rail-active-bar"
                      transition={{ type: 'spring', duration: 0.34, bounce: 0.14 }}
                      className="absolute left-0 top-2.5 bottom-2.5 w-[3px] rounded-r-full bg-sig-cobalt"
                    />
                  )}
                  <Shield className="w-[19px] h-[19px] shrink-0" strokeWidth={isActive ? 2.2 : 1.8} />
                  <span>Admin</span>
                </>
              )}
            </NavLink>
          )}
        </nav>

        {/* System Status & Local Tabular Clock (signature transit sidebar detail) */}
        <div className="hidden lg:block px-5 py-3.5 border-t border-white/12 space-y-2">
          <div className="flex items-center gap-2 text-[12px] font-semibold text-white">
            <span className="w-2 h-2 rounded-full bg-sig-green live-dot" />
            <span>Servicio activo</span>
          </div>
          <div className="flex items-baseline justify-between">
            <span className="text-[22px] font-bold tracking-[-0.02em] text-white tabular-nums">
              {meridaTime}
            </span>
            <span className="text-[11px] text-[#7e93bd] uppercase tracking-[0.05em]">
              Hora local
            </span>
          </div>
        </div>

        {/* Bottom profile & compact theme toggle */}
        <div className="p-2.5 lg:p-3 border-t border-white/12 flex flex-col items-center lg:items-stretch gap-1">
          <button
            type="button"
            onClick={toggleTheme}
            aria-label="Cambiar tema"
            className="lg:hidden pressable w-11 h-11 rounded-xl flex items-center justify-center text-[#9bb0d8] hover:bg-white/10 hover:text-white cursor-pointer"
          >
            {theme === 'dark' ? <Sun className="w-[18px] h-[18px]" /> : <Moon className="w-[18px] h-[18px]" />}
          </button>
          <ProfileDropdown align="start" side="top" fullWidth />
        </div>
      </aside>

      {/* Mobile Top Bar (< 768px) — Committed Midnight Enamel */}
      <header className="md:hidden sticky top-0 z-30 enamel-shell border-b border-white/14 safe-top">
        <div className="px-4 h-14 flex items-center justify-between">
          <div className="flex items-center gap-2.5 min-w-0">
            <img src="/favicon.svg" alt="" className="w-8 h-8 rounded-lg shrink-0" />
            <span className="text-[15.5px] font-bold tracking-[-0.02em] text-white truncate">
              {pageTitle}
            </span>
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Cambiar modo nocturno o diurno"
              className="pressable w-10 h-10 rounded-xl flex items-center justify-center text-[#9bb0d8] hover:bg-white/10 hover:text-white cursor-pointer"
            >
              {theme === 'dark' ? <Sun className="w-[18px] h-[18px]" /> : <Moon className="w-[18px] h-[18px]" />}
            </button>
            <ProfileDropdown align="end" />
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 min-w-0 w-full max-w-6xl mx-auto px-4 sm:px-6 md:px-8 lg:px-10 pt-5 md:pt-8 pb-28 md:pb-12">
        <motion.div
          key={location.pathname}
          initial={{ opacity: 0, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.18, ease: [0.23, 1, 0.32, 1] }}
        >
          {children}
        </motion.div>
      </main>

      {/* Mobile Floating Midnight Enamel Dock + Cobalt Quick Action Button (< 768px) */}
      <div
        className="md:hidden fixed inset-x-3 z-30 flex items-center justify-center gap-2 pointer-events-none"
        style={{ bottom: 'calc(0.75rem + env(safe-area-inset-bottom, 0px))' }}
      >
        <nav
          aria-label="Navegación principal"
          className="pointer-events-auto enamel-dock flex-1 max-w-[366px] rounded-[20px] px-1.5 pt-1.5 pb-2 grid grid-cols-5"
        >
          {NAV_ITEMS.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                cn(
                  'relative min-h-[46px] rounded-xl flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold transition-colors',
                  isActive ? 'text-white' : 'text-[#8499c4]'
                )
              }
            >
              {({ isActive }) => (
                <>
                  <Icon className="w-[19px] h-[19px]" strokeWidth={isActive ? 2.2 : 1.75} />
                  <span>{label}</span>
                  {isActive && (
                    <motion.span
                      layoutId="mobile-active-bar"
                      transition={{ type: 'spring', duration: 0.34, bounce: 0.14 }}
                      className="absolute -bottom-1 inset-x-3 h-[3px] rounded-full bg-sig-cobalt"
                    />
                  )}
                </>
              )}
            </NavLink>
          ))}
        </nav>

        <button
          type="button"
          onClick={() => setQuickOpen(true)}
          aria-label="Abrir acciones rápidas"
          className="pointer-events-auto pressable w-[54px] h-[54px] rounded-[18px] bg-accent hover:bg-accent-hover text-white flex items-center justify-center shrink-0 cursor-pointer"
          style={{ boxShadow: 'var(--shadow-fab)' }}
        >
          <Plus className="w-6 h-6" strokeWidth={2.4} />
        </button>
      </div>

      {/* Quick Actions Responsive Sheet */}
      <ResponsiveSheet
        open={quickOpen}
        onOpenChange={setQuickOpen}
        title="Acciones rápidas"
        description="Atajos en un toque para el día a día en casa"
      >
        <div className="space-y-1.5 -mx-1">
          {quickActions.map(({ label, hint, lineColor, icon: Icon, to }) => (
            <button
              key={label}
              type="button"
              onClick={() => {
                setQuickOpen(false);
                navigate(to);
              }}
              className="pressable w-full min-h-[58px] px-3 py-2.5 flex items-center gap-3.5 text-left rounded-xl hover:bg-subtle cursor-pointer"
            >
              <span
                className="w-1.5 h-8 rounded-full shrink-0"
                style={{ backgroundColor: lineColor }}
              />
              <div className="w-9 h-9 rounded-xl bg-subtle border border-line flex items-center justify-center text-ink shrink-0">
                <Icon className="w-[18px] h-[18px]" strokeWidth={1.9} />
              </div>
              <div className="flex-1 min-w-0">
                <div className="text-[14.5px] font-semibold text-ink leading-snug">{label}</div>
                <div className="text-[12.5px] text-ink-muted truncate">{hint}</div>
              </div>
              <ChevronRight className="w-4 h-4 text-ink-subtle shrink-0" />
            </button>
          ))}
        </div>
      </ResponsiveSheet>

      <ChangePinModal
        open={Boolean(user?.mustChangePin) || pinModalOpen}
        forced={Boolean(user?.mustChangePin)}
        onClose={() => setPinModalOpen(false)}
      />
    </div>
  );
}
