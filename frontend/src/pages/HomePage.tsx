import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowUpRight,
  Bot,
  Calendar,
  Camera,
  CheckCircle2,
  CheckSquare,
  Package,
  Phone,
  Receipt,
  ScanBarcode,
  Send,
  Shield,
  ShoppingCart,
  UtensilsCrossed,
  Wrench,
  Zap
} from 'lucide-react';
import { api, Profile } from '../api/client';
import { dashboardApi, DashboardToday } from '../api/agentDashboard';
import { LAYER_LABELS } from '../api/calendarMeals';
import { useAuth } from '../context/AuthContext';
import { Avatar } from '../components/ui/Avatar';
import { Button } from '../components/ui/Button';

function formatMxn(v: number): string {
  return new Intl.NumberFormat('es-MX', {
    style: 'currency',
    currency: 'MXN',
    maximumFractionDigits: 0
  }).format(v || 0);
}

export function HomePage() {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [now, setNow] = useState(() => new Date());
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [dashboard, setDashboard] = useState<DashboardToday | null>(null);
  const [loading, setLoading] = useState(true);
  const [agentQuery, setAgentQuery] = useState('');

  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    Promise.all([
      dashboardApi.getToday().then(setDashboard).catch(() => {}),
      api.getProfiles().then(setProfiles).catch(() => {})
    ]).finally(() => setLoading(false));
  }, []);

  const { dateLabel, timeLabel } = useMemo(() => {
    const dateFmt = new Intl.DateTimeFormat('es-MX', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      timeZone: 'America/Merida'
    }).format(now);

    const timeFmt = new Intl.DateTimeFormat('es-MX', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
      timeZone: 'America/Merida'
    }).format(now);

    return {
      dateLabel: dateFmt.charAt(0).toUpperCase() + dateFmt.slice(1),
      timeLabel: timeFmt
    };
  }, [now]);

  const handleAskAgent = (e: React.FormEvent) => {
    e.preventDefault();
    const q = agentQuery.trim();
    if (!q) {
      navigate('/agente');
      return;
    }
    navigate(`/agente?q=${encodeURIComponent(q)}`);
  };

  const alerts = useMemo(() => {
    if (!dashboard) return [];
    const list: Array<{
      id: string;
      title: string;
      detail: string;
      tone: 'danger' | 'warning';
      icon: typeof AlertTriangle;
      to: string;
    }> = [];

    const expiringTotal =
      dashboard.inventorySummary.expiredCount +
      dashboard.inventorySummary.expiringWithin7DaysCount;
    if (expiringTotal > 0) {
      const names = dashboard.expiringProducts
        .slice(0, 3)
        .map((p) => p.name)
        .join(', ');
      list.push({
        id: 'expiring',
        title: `${expiringTotal} ${expiringTotal === 1 ? 'producto por caducar' : 'productos por caducar'}`,
        detail: names || 'Revisa el refrigerador y alacena',
        tone: dashboard.inventorySummary.expiredCount > 0 ? 'danger' : 'warning',
        icon: Package,
        to: '/inventario'
      });
    }

    if (dashboard.inventorySummary.lowStockCount > 0) {
      list.push({
        id: 'low-stock',
        title: `${dashboard.inventorySummary.lowStockCount} en stock bajo`,
        detail: `${dashboard.inventorySummary.shoppingPendingCount} artículos en Lista de Compras`,
        tone: 'warning',
        icon: ShoppingCart,
        to: '/inventario?tab=shopping'
      });
    }

    if (dashboard.upcomingBills.length > 0) {
      const first = dashboard.upcomingBills[0];
      const hasOverdue = dashboard.upcomingBills.some((b) => b.status === 'OVERDUE');
      list.push({
        id: 'bills',
        title: `${dashboard.upcomingBills.length} ${dashboard.upcomingBills.length === 1 ? 'recibo próximo' : 'recibos próximos'}`,
        detail: `${first.name} · ${formatMxn(first.estimatedAmount)}`,
        tone: hasOverdue ? 'danger' : 'warning',
        icon: Zap,
        to: '/servicios'
      });
    }

    if (
      dashboard.cfeMonitor.dacStatus === 'WARNING' ||
      dashboard.cfeMonitor.dacStatus === 'DANGER_DAC'
    ) {
      list.push({
        id: 'cfe-dac',
        title:
          dashboard.cfeMonitor.dacStatus === 'DANGER_DAC'
            ? 'Alerta CFE: límite DAC alcanzado'
            : 'Monitor CFE: acercándose a tarifa DAC',
        detail: `Promedio ${Math.round(dashboard.cfeMonitor.rollingMonthlyAvgKwh)} / ${dashboard.cfeMonitor.dacMonthlyLimitKwh} kWh/mes`,
        tone: dashboard.cfeMonitor.dacStatus === 'DANGER_DAC' ? 'danger' : 'warning',
        icon: Zap,
        to: '/servicios'
      });
    }

    if (dashboard.upcomingMaintenance.length > 0) {
      const first = dashboard.upcomingMaintenance[0];
      list.push({
        id: 'maintenance',
        title: `${dashboard.upcomingMaintenance.length} ${dashboard.upcomingMaintenance.length === 1 ? 'mantenimiento pendiente' : 'mantenimientos pendientes'}`,
        detail: first.name,
        tone: first.status === 'OVERDUE' ? 'danger' : 'warning',
        icon: Wrench,
        to: '/directorio'
      });
    }

    return list;
  }, [dashboard]);

  const quickShortcuts = [
    {
      label: 'Escanear recibo',
      hint: 'Ticket IA local',
      icon: Receipt,
      to: '/gastos?scan=inventory'
    },
    {
      label: 'Código de barras',
      hint: 'Sumar o descontar',
      icon: ScanBarcode,
      to: '/inventario?scan=1'
    },
    {
      label: 'Lista de compras',
      hint: dashboard
        ? `${dashboard.inventorySummary.shoppingPendingCount} pendientes`
        : 'Modo offline',
      icon: ShoppingCart,
      to: '/inventario?tab=shopping'
    },
    {
      label: 'Directorio',
      hint: 'Gas, agua y técnicos',
      icon: Phone,
      to: '/directorio'
    }
  ];

  const todayMeals = [
    { label: 'Desayuno', slot: dashboard?.todayMenu?.breakfast ?? null },
    { label: 'Comida', slot: dashboard?.todayMenu?.lunch ?? null },
    { label: 'Cena', slot: dashboard?.todayMenu?.dinner ?? null }
  ];

  return (
    <div className="space-y-5 sm:space-y-6">
      {/* Studio Editorial Header */}
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-[28px] sm:text-[34px] font-semibold tracking-[-0.03em] text-ink leading-tight">
            Hola, {user?.name}
          </h1>
          <p className="text-[14.5px] text-ink-muted mt-0.5">{dateLabel}</p>
        </div>

        <div className="flex items-center gap-2.5 self-start sm:self-auto">
          <div className="surface-card rounded-full px-3.5 py-2 flex items-center gap-2 text-[12.5px] font-medium text-ink-muted">
            <span className="w-2 h-2 rounded-full bg-ok live-dot shrink-0" />
            <span>Mérida</span>
            <span className="text-ink-subtle">·</span>
            <span className="font-semibold text-ink tabular-nums">{timeLabel}</span>
            <span className="text-ink-subtle">·</span>
            <span className="tabular-nums">
              {dashboard && !dashboard.sleepEnabled
                ? '24h'
                : `${dashboard?.sleepEnd || user?.sleepEnd || '08:00'}–${
                    dashboard?.sleepStart || user?.sleepStart || '00:00'
                  }`}
            </span>
          </div>
        </div>
      </header>

      {/* Ask Family AI Agent Bar */}
      <form
        onSubmit={handleAskAgent}
        className="surface-card rounded-2xl p-2 flex items-center gap-2"
      >
        <div className="w-10 h-10 rounded-xl bg-subtle border border-line flex items-center justify-center text-ink shrink-0">
          <Bot className="w-[18px] h-[18px]" strokeWidth={1.9} />
        </div>
        <input
          type="text"
          value={agentQuery}
          onChange={(e) => setAgentQuery(e.target.value)}
          placeholder={`Pregúntale al Agente IA (${dashboard?.activeAgentModel || 'local'})…`}
          className="flex-1 min-h-[42px] bg-transparent text-[16px] sm:text-[14.5px] text-ink placeholder:text-ink-subtle focus:outline-none px-1"
        />
        <Button type="submit" size="sm" className="shrink-0">
          <Send className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Preguntar</span>
        </Button>
      </form>

      {/* 4 Tactile Quick Shortcuts */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3">
        {quickShortcuts.map(({ label, hint, icon: Icon, to }) => (
          <button
            key={label}
            type="button"
            onClick={() => navigate(to)}
            className="surface-card-interactive rounded-2xl p-3.5 sm:p-4 text-left flex items-center gap-3 cursor-pointer"
          >
            <div className="w-10 h-10 rounded-xl bg-subtle border border-line flex items-center justify-center text-ink shrink-0">
              <Icon className="w-[18px] h-[18px]" strokeWidth={1.85} />
            </div>
            <div className="min-w-0">
              <div className="text-[14px] font-semibold text-ink truncate">{label}</div>
              <div className="text-[12px] text-ink-muted truncate">{hint}</div>
            </div>
          </button>
        ))}
      </section>

      {/* Prioritized Alerts Strip */}
      {!loading && alerts.length > 0 && (
        <section className="space-y-2.5">
          <h2 className="text-[13px] font-semibold text-ink-muted px-0.5">
            Atención prioritaria
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 sm:gap-3">
            {alerts.map(({ id, title, detail, tone, icon: Icon, to }) => (
              <button
                key={id}
                type="button"
                onClick={() => navigate(to)}
                className={`pressable rounded-2xl border p-3.5 text-left flex items-start gap-3 transition-colors cursor-pointer ${
                  tone === 'danger'
                    ? 'bg-danger-soft/60 border-danger/30 hover:bg-danger-soft'
                    : 'bg-warning-soft/50 border-warning/30 hover:bg-warning-soft/80'
                }`}
              >
                <div
                  className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                    tone === 'danger'
                      ? 'bg-danger-soft text-danger'
                      : 'bg-warning-soft text-warning'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-[13.5px] font-semibold text-ink leading-snug">{title}</div>
                  <div className="text-[12px] text-ink-muted truncate mt-0.5">{detail}</div>
                </div>
                <ArrowUpRight className="w-4 h-4 text-ink-subtle shrink-0 mt-0.5" />
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Main 2-Column Hoy en Casa Bento */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5">
        {/* Left Column: My Tasks + Today's Agenda */}
        <div className="lg:col-span-7 space-y-4">
          {/* My Pending Tasks */}
          <section className="surface-card rounded-2xl p-4 sm:p-5 space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <CheckSquare className="w-4 h-4 text-ink" strokeWidth={1.9} />
                <h2 className="text-[15.5px] font-semibold text-ink">Mis tareas pendientes</h2>
              </div>
              <button
                type="button"
                onClick={() => navigate('/tareas')}
                className="text-[12.5px] font-semibold text-ink-muted hover:text-ink inline-flex items-center gap-1 cursor-pointer"
              >
                <span>Ver tablero</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {dashboard?.cutoffInfo?.activeCycle && (
              <div className="px-3 py-2 rounded-xl bg-subtle border border-line flex items-center justify-between text-[12px] text-ink-muted">
                <span>{dashboard.cutoffInfo.activeCycle.label}</span>
                <span className="font-semibold text-ink tabular-nums">
                  {dashboard.cutoffInfo.pendingTaskCount} en casa
                </span>
              </div>
            )}

            {loading ? (
              <div className="h-24 rounded-xl bg-subtle animate-pulse" />
            ) : !dashboard || dashboard.myPendingTasks.length === 0 ? (
              <div className="rounded-xl border border-line bg-subtle/60 p-4 flex items-center gap-2.5 text-[13.5px] text-ink-muted">
                <CheckCircle2 className="w-4 h-4 text-success shrink-0" />
                <span>¡No tienes tareas pendientes asignadas por ahora!</span>
              </div>
            ) : (
              <div className="space-y-2">
                {dashboard.myPendingTasks.slice(0, 5).map((task) => (
                  <button
                    key={task.id}
                    type="button"
                    onClick={() => navigate('/tareas')}
                    className="pressable w-full px-3.5 py-2.5 rounded-xl bg-subtle border border-line hover:bg-elevated flex items-center justify-between gap-2 text-left cursor-pointer"
                  >
                    <div className="min-w-0">
                      <div className="text-[14px] font-semibold text-ink truncate">
                        {task.title}
                      </div>
                      <div className="text-[12px] text-ink-muted">
                        {task.status === 'IN_PROGRESS' ? 'En progreso' : 'Por hacer'}
                        {task.dueDate ? ` · Vence ${task.dueDate}` : ''}
                      </div>
                    </div>

                    {task.requirePhoto && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-surface border border-line text-[11px] font-semibold text-ink-muted shrink-0">
                        <Camera className="w-3 h-3" />
                        Foto
                      </span>
                    )}
                  </button>
                ))}
              </div>
            )}
          </section>

          {/* Today's Calendar Agenda */}
          <section className="surface-card rounded-2xl p-4 sm:p-5 space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Calendar className="w-4 h-4 text-ink" strokeWidth={1.9} />
                <h2 className="text-[15.5px] font-semibold text-ink">Agenda de hoy</h2>
              </div>
              <button
                type="button"
                onClick={() => navigate('/calendario')}
                className="text-[12.5px] font-semibold text-ink-muted hover:text-ink inline-flex items-center gap-1 cursor-pointer"
              >
                <span>Calendario</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {loading ? (
              <div className="h-24 rounded-xl bg-subtle animate-pulse" />
            ) : !dashboard || dashboard.todayAgenda.length === 0 ? (
              <div className="rounded-xl border border-line bg-subtle/60 p-4 text-[13.5px] text-ink-muted">
                Sin horarios, salidas ni vencimientos programados para hoy.
              </div>
            ) : (
              <div className="space-y-2">
                {dashboard.todayAgenda.slice(0, 6).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => navigate('/calendario')}
                    className="pressable w-full px-3.5 py-2.5 rounded-xl bg-subtle border border-line hover:bg-elevated flex items-center justify-between gap-3 text-left cursor-pointer"
                  >
                    <div className="min-w-0">
                      <div className="text-[14px] font-semibold text-ink truncate">
                        {item.title}
                      </div>
                      <div className="text-[12px] text-ink-muted tabular-nums">
                        {item.allDay
                          ? 'Todo el día'
                          : item.endTime
                          ? `${item.startTime} – ${item.endTime}`
                          : item.startTime || ''}{' '}
                        · {LAYER_LABELS[item.layer]}
                      </div>
                    </div>

                    {item.participants.length > 0 && (
                      <div className="flex -space-x-1.5 shrink-0">
                        {item.participants.slice(0, 3).map((p) => (
                          <Avatar
                            key={p.id}
                            initials={p.avatarInitials}
                            color={p.avatarColor}
                            size="xs"
                          />
                        ))}
                      </div>
                    )}
                  </button>
                ))}
              </div>
            )}
          </section>
        </div>

        {/* Right Column: Today's Menu + Month Expenses + Family Strip */}
        <div className="lg:col-span-5 space-y-4">
          {/* Today's Menu */}
          <section className="surface-card rounded-2xl p-4 sm:p-5 space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <UtensilsCrossed className="w-4 h-4 text-ink" strokeWidth={1.9} />
                <h2 className="text-[15.5px] font-semibold text-ink">Menú de hoy</h2>
              </div>
              <button
                type="button"
                onClick={() => navigate('/menu')}
                className="text-[12.5px] font-semibold text-ink-muted hover:text-ink inline-flex items-center gap-1 cursor-pointer"
              >
                <span>Ver semana</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="space-y-2">
              {todayMeals.map(({ label, slot }) => (
                <button
                  key={label}
                  type="button"
                  onClick={() => navigate('/menu')}
                  className="pressable w-full px-3.5 py-2.5 rounded-xl bg-subtle border border-line hover:bg-elevated flex items-center justify-between gap-3 text-left cursor-pointer"
                >
                  <div className="min-w-0">
                    <div className="text-[11px] font-semibold uppercase tracking-wide text-ink-subtle">
                      {label}
                    </div>
                    <div
                      className={`text-[14px] truncate ${
                        slot ? 'font-semibold text-ink' : 'text-ink-subtle'
                      }`}
                    >
                      {slot ? slot.displayTitle : 'Sin asignar'}
                    </div>
                  </div>
                  {slot?.cook && (
                    <Avatar
                      initials={slot.cook.avatarInitials}
                      color={slot.cook.avatarColor}
                      size="xs"
                    />
                  )}
                </button>
              ))}
            </div>
          </section>

          {/* Month Expenses & CFE Snapshot */}
          <section className="surface-card rounded-2xl p-4 sm:p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Receipt className="w-4 h-4 text-ink" strokeWidth={1.9} />
                <h2 className="text-[15.5px] font-semibold text-ink">Gastos del mes</h2>
              </div>
              <button
                type="button"
                onClick={() => navigate('/gastos')}
                className="text-[12.5px] font-semibold text-ink-muted hover:text-ink inline-flex items-center gap-1 cursor-pointer"
              >
                <span>Detalle</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="flex items-baseline justify-between gap-2">
              <div className="text-[28px] font-semibold tracking-[-0.03em] text-ink tabular-nums">
                {formatMxn(dashboard?.monthExpenses?.totalAmount ?? 0)}
              </div>
              <span className="text-[12.5px] text-ink-muted tabular-nums">
                {dashboard?.monthExpenses?.receiptCount ?? 0} recibos
              </span>
            </div>

            <div className="pt-2.5 border-t border-line flex items-center justify-between text-[12.5px]">
              <span className="text-ink-muted">Monitor CFE Yucatán</span>
              <button
                type="button"
                onClick={() => navigate('/servicios')}
                className="font-semibold text-ink hover:underline cursor-pointer tabular-nums"
              >
                {dashboard?.cfeMonitor?.periodsCounted
                  ? `${Math.round(dashboard.cfeMonitor.rollingMonthlyAvgKwh)} kWh/mes`
                  : 'Sin lecturas aún'}
              </button>
            </div>
          </section>

          {/* Family Connected Strip */}
          <section className="surface-card rounded-2xl p-4 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="flex items-center -space-x-2">
                {profiles.slice(0, 7).map((p) => (
                  <Avatar
                    key={p.id}
                    initials={p.avatarInitials}
                    color={p.avatarColor}
                    size="sm"
                    className="ring-2 ring-surface"
                  />
                ))}
              </div>
              <div className="text-[12.5px] text-ink-muted tabular-nums truncate">
                {profiles.length || 7} integrantes
              </div>
            </div>

            {user?.role === 'ADMIN' && (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => navigate('/admin')}
              >
                <Shield className="w-3.5 h-3.5 text-ink-muted" />
                <span>Admin</span>
              </Button>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
