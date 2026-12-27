import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Bar,
  BarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from 'recharts';
import {
  Camera,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  Download,
  Image as ImageIcon,
  Receipt,
  Store
} from 'lucide-react';
import { toast } from 'sonner';
import { api, ApiError, Profile } from '../api/client';
import {
  ExpenseSummary,
  ReceiptMode,
  ReceiptRecord,
  receiptsApi
} from '../api/receipts';
import { useAuth } from '../context/AuthContext';
import { ReceiptDetailSheet } from '../components/receipts/ReceiptDetailSheet';
import { ReceiptScannerSheet } from '../components/receipts/ReceiptScannerSheet';
import { Avatar } from '../components/ui/Avatar';
import { Button } from '../components/ui/Button';

const MONTHS_ES = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'
];

function currentMeridaMonth(): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Merida',
    year: 'numeric',
    month: '2-digit'
  }).format(new Date());
  return parts.slice(0, 7);
}

function shiftMonth(ym: string, delta: number): string {
  const [y, m] = ym.split('-').map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function formatMonthLabel(ym: string): string {
  const [y, m] = ym.split('-').map(Number);
  return `${MONTHS_ES[(m || 1) - 1]} ${y}`;
}

function formatMxn(v: number): string {
  return new Intl.NumberFormat('es-MX', {
    style: 'currency',
    currency: 'MXN',
    maximumFractionDigits: 2
  }).format(v || 0);
}

export function ExpensesPage() {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();

  const [month, setMonth] = useState(currentMeridaMonth);
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [summary, setSummary] = useState<ExpenseSummary | null>(null);
  const [receipts, setReceipts] = useState<ReceiptRecord[]>([]);
  const [loading, setLoading] = useState(true);

  const [scannerOpen, setScannerOpen] = useState(false);
  const [scannerMode, setScannerMode] = useState<ReceiptMode>('INVENTORY_PURCHASE');
  const [selectedReceipt, setSelectedReceipt] = useState<ReceiptRecord | null>(null);

  // Handle quick action deep links ?scan=inventory or ?scan=direct
  useEffect(() => {
    const scanParam = searchParams.get('scan');
    if (scanParam === 'inventory' || scanParam === 'direct') {
      setScannerMode(scanParam === 'direct' ? 'DIRECT_EXPENSE' : 'INVENTORY_PURCHASE');
      setScannerOpen(true);
      searchParams.delete('scan');
      setSearchParams(searchParams, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [sum, list, profs] = await Promise.all([
        receiptsApi.summary(month),
        receiptsApi.list(month),
        api.getProfiles()
      ]);
      setSummary(sum);
      setReceipts(list);
      setProfiles(profs);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'No se pudieron cargar los gastos.');
    } finally {
      setLoading(false);
    }
  }, [month]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const categoryChartData = useMemo(
    () =>
      (summary?.byCategory ?? []).slice(0, 6).map((c) => ({
        name: c.name,
        total: Number(c.totalAmount)
      })),
    [summary]
  );

  const trendChartData = useMemo(
    () =>
      (summary?.monthlyTrend ?? []).map((p) => ({
        name: p.label,
        total: Number(p.totalAmount)
      })),
    [summary]
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-[26px] sm:text-[32px] font-bold tracking-[-0.03em] text-ink leading-tight">
            Recibos y Gastos
          </h1>
          <p className="text-[14px] text-ink-muted mt-0.5">
            Escáner con IA local, compras de súper y control mensual por integrante.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          <Button
            type="button"
            variant="secondary"
            size="md"
            onClick={() => {
              setScannerMode('DIRECT_EXPENSE');
              setScannerOpen(true);
            }}
          >
            <CreditCard className="w-4 h-4" />
            <span>Gasto directo</span>
          </Button>

          <Button
            type="button"
            size="md"
            onClick={() => {
              setScannerMode('INVENTORY_PURCHASE');
              setScannerOpen(true);
            }}
          >
            <Camera className="w-4 h-4" />
            <span>Escanear recibo</span>
          </Button>
        </div>
      </div>

      {/* Month Navigator + Total Spotlight */}
      <section className="surface-card rounded-[20px] p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setMonth((m) => shiftMonth(m, -1))}
              aria-label="Mes anterior"
              className="pressable w-9 h-9 rounded-xl bg-subtle border border-line flex items-center justify-center text-ink-muted hover:text-ink cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="text-[15px] font-semibold text-ink min-w-[140px] text-center">
              {formatMonthLabel(month)}
            </span>
            <button
              type="button"
              onClick={() => setMonth((m) => shiftMonth(m, 1))}
              aria-label="Mes siguiente"
              className="pressable w-9 h-9 rounded-xl bg-subtle border border-line flex items-center justify-center text-ink-muted hover:text-ink cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <div className="pt-2">
            <div className="text-[34px] sm:text-[40px] font-bold tracking-[-0.035em] text-ink tabular-nums leading-none">
              {loading ? '—' : formatMxn(summary?.totalAmount ?? 0)}
            </div>
            <div className="text-[13px] text-ink-muted mt-1.5 tabular-nums">
              {summary?.receiptCount ?? 0} recibo{(summary?.receiptCount ?? 0) === 1 ? '' : 's'} registrado
              {(summary?.receiptCount ?? 0) === 1 ? '' : 's'} en el mes
            </div>
          </div>
        </div>

        <a
          href={receiptsApi.csvUrl(month)}
          download={`casahub-gastos-${month}.csv`}
          className="pressable inline-flex items-center justify-center gap-2 min-h-[44px] px-4 rounded-xl bg-surface text-ink border border-line hover:border-line-strong hover:bg-elevated text-[13.5px] font-semibold self-start sm:self-center"
        >
          <Download className="w-4 h-4" />
          <span>Exportar CSV</span>
        </a>
      </section>

      {/* Spend by Person (All Active Family Members) */}
      {summary && summary.byPerson.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-[14px] font-semibold text-ink-muted px-0.5">
            Gasto por persona
          </h2>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
            {summary.byPerson.map((row) => (
              <div
                key={row.user.id}
                className="surface-card rounded-2xl p-3.5 sm:p-4 flex items-center gap-3"
              >
                <Avatar
                  initials={row.user.avatarInitials}
                  color={row.user.avatarColor}
                  size="sm"
                  showDot
                />
                <div className="min-w-0">
                  <div className="text-[13px] font-semibold text-ink truncate">{row.user.name}</div>
                  <div className="text-[15px] font-bold text-ink tabular-nums">
                    {formatMxn(row.totalAmount)}
                  </div>
                  <div className="text-[11px] text-ink-subtle tabular-nums">
                    {row.receiptCount} pago{row.receiptCount === 1 ? '' : 's'}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Charts: 6-Month Trend & Categories */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <section className="lg:col-span-7 surface-card rounded-[20px] p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-[15.5px] font-bold text-ink">Tendencia (6 meses)</h2>
            <span className="text-[12px] text-ink-subtle">MXN</span>
          </div>
          <div className="h-52 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={trendChartData} margin={{ top: 8, right: 4, left: -12, bottom: 0 }}>
                <XAxis
                  dataKey="name"
                  tick={{ fill: 'var(--text-secondary)', fontSize: 12 }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fill: 'var(--text-tertiary)', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v) => `$${v}`}
                />
                <Tooltip
                  cursor={{ fill: 'var(--accent-soft)' }}
                  contentStyle={{
                    backgroundColor: 'var(--bg-elevated)',
                    borderColor: 'var(--border-strong)',
                    borderRadius: '12px',
                    color: 'var(--text-primary)',
                    fontSize: '13px'
                  }}
                  formatter={(v) => [formatMxn(Number(v ?? 0)), 'Total']}
                />
                <Bar dataKey="total" fill="var(--text-primary)" radius={[8, 8, 4, 4]} maxBarSize={38} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="lg:col-span-5 surface-card rounded-[20px] p-5 space-y-4">
          <h2 className="text-[15.5px] font-bold text-ink">Por categoría y tienda</h2>

          {categoryChartData.length === 0 ? (
            <div className="py-12 text-center text-[13.5px] text-ink-muted">
              Aún no hay gastos en {formatMonthLabel(month)}.
            </div>
          ) : (
            <div className="space-y-4">
              <div className="space-y-2.5">
                {summary?.byCategory.slice(0, 5).map((cat) => {
                  const pct =
                    summary.totalAmount > 0
                      ? Math.round((cat.totalAmount / summary.totalAmount) * 100)
                      : 0;
                  return (
                    <div key={cat.name} className="space-y-1">
                      <div className="flex items-center justify-between text-[13px] tabular-nums">
                        <span className="font-semibold text-ink">{cat.name}</span>
                        <span className="text-ink-muted">
                          {formatMxn(cat.totalAmount)} ({pct}%)
                        </span>
                      </div>
                      <div className="h-1.5 rounded-full bg-subtle overflow-hidden">
                        <div
                          className="h-full rounded-full bg-ink"
                          style={{ width: `${Math.max(4, pct)}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>

              {summary && summary.byStore.length > 0 && (
                <div className="pt-3 border-t border-line space-y-2">
                  <div className="text-[12px] font-semibold text-ink-subtle uppercase tracking-[0.04em]">
                    Principales tiendas
                  </div>
                  {summary.byStore.slice(0, 4).map((st) => (
                    <div
                      key={st.name}
                      className="flex items-center justify-between text-[13px] tabular-nums"
                    >
                      <span className="text-ink-muted truncate flex items-center gap-1.5">
                        <Store className="w-3.5 h-3.5 text-ink-subtle shrink-0" />
                        {st.name}
                      </span>
                      <span className="font-semibold text-ink shrink-0">
                        {formatMxn(st.totalAmount)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </section>
      </div>

      {/* Receipt History List */}
      <section className="space-y-3">
        <div className="flex items-center justify-between px-0.5">
          <h2 className="text-[14px] font-semibold text-ink-muted">
            Historial de recibos ({receipts.length})
          </h2>
        </div>

        {loading ? (
          <div className="space-y-2.5">
            {[1, 2, 3].map((n) => (
              <div key={n} className="h-16 rounded-2xl bg-subtle/60 animate-pulse" />
            ))}
          </div>
        ) : receipts.length === 0 ? (
          <div className="surface-card rounded-2xl p-8 text-center space-y-3">
            <Receipt className="w-7 h-7 mx-auto text-ink-subtle" />
            <div className="text-[15px] font-semibold text-ink">
              Sin recibos en {formatMonthLabel(month)}
            </div>
            <p className="text-[13.5px] text-ink-muted max-w-md mx-auto">
              Fotografía un ticket de Chedraui, Walmart o registra un gasto directo para comenzar a medir el mes.
            </p>
            <Button
              type="button"
              onClick={() => {
                setScannerMode('INVENTORY_PURCHASE');
                setScannerOpen(true);
              }}
            >
              <Camera className="w-4 h-4" />
              <span>Escanear primer recibo</span>
            </Button>
          </div>
        ) : (
          <div className="surface-card rounded-2xl divide-y divide-line overflow-hidden">
            {receipts.map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => setSelectedReceipt(r)}
                className="pressable w-full px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-subtle/50 cursor-pointer"
              >
                <div className="flex items-center gap-3 min-w-0">
                  {r.paidBy ? (
                    <Avatar
                      initials={r.paidBy.avatarInitials}
                      color={r.paidBy.avatarColor}
                      size="sm"
                    />
                  ) : (
                    <div className="w-9 h-9 rounded-full bg-subtle border border-line flex items-center justify-center shrink-0">
                      <Receipt className="w-4 h-4 text-ink-muted" />
                    </div>
                  )}
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-[14.5px] font-semibold text-ink truncate">
                        {r.storeName}
                      </span>
                      {r.photoUrl && (
                        <ImageIcon className="w-3.5 h-3.5 text-ink-subtle shrink-0" />
                      )}
                    </div>
                    <div className="text-[12px] text-ink-muted flex flex-wrap items-center gap-1.5 tabular-nums mt-0.5">
                      <span>{r.purchaseDate}</span>
                      <span>·</span>
                      <span>{r.category}</span>
                      {r.paidBy && (
                        <>
                          <span>·</span>
                          <span>{r.paidBy.name}</span>
                        </>
                      )}
                      {r.itemCount > 0 && (
                        <>
                          <span>·</span>
                          <span>{r.itemCount} art.</span>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                <div className="text-[15.5px] font-bold text-ink tabular-nums shrink-0">
                  {formatMxn(r.totalAmount)}
                </div>
              </button>
            ))}
          </div>
        )}
      </section>

      {/* Modals */}
      <ReceiptScannerSheet
        open={scannerOpen}
        onOpenChange={setScannerOpen}
        initialMode={scannerMode}
        profiles={profiles}
        defaultPayerId={user?.id ?? null}
        onSaved={loadData}
      />

      <ReceiptDetailSheet
        receipt={selectedReceipt}
        onClose={() => setSelectedReceipt(null)}
        onDeleted={loadData}
      />
    </div>
  );
}
