import React, { useCallback, useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from 'recharts';
import {
  Calendar,
  CheckCircle2,
  CreditCard,
  Edit3,
  History,
  Image as ImageIcon,
  Plus,
  Trash2,
  Zap
} from 'lucide-react';
import { toast } from 'sonner';
import { api, ApiError, Profile } from '../api/client';
import {
  Bill,
  BillFrequency,
  BillPayment,
  billsApi,
  CfeMonitor,
  DacStatus
} from '../api/billsDirectory';
import { useAuth } from '../context/AuthContext';
import { CompressedImageResult } from '../utils/compressImage';
import { CameraCaptureButton } from '../components/CameraCaptureButton';
import { Avatar } from '../components/ui/Avatar';
import { Button } from '../components/ui/Button';
import { ResponsiveSheet } from '../components/ui/ResponsiveSheet';
import { Switch } from '../components/ui/Switch';

const INPUT_CLASS =
  'w-full min-h-[46px] px-3.5 rounded-xl border border-line-strong bg-subtle text-[16px] sm:text-[14.5px] text-ink placeholder:text-ink-subtle focus:border-ink';

function formatMxn(v: number): string {
  return new Intl.NumberFormat('es-MX', {
    style: 'currency',
    currency: 'MXN',
    maximumFractionDigits: 2
  }).format(v || 0);
}

function todayMeridaIso(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Merida',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).format(new Date());
}

const DAC_META: Record<DacStatus, { label: string; badgeClass: string; barClass: string }> = {
  NO_DATA: {
    label: 'Sin lecturas kWh',
    badgeClass: 'bg-subtle border-line text-ink-muted',
    barClass: 'bg-line-strong'
  },
  SAFE: {
    label: 'Seguro (Tarifa subsidiada)',
    badgeClass: 'bg-ok-soft border-ok/25 text-ok',
    barClass: 'bg-sig-green'
  },
  WARNING: {
    label: 'Precaución (cerca de DAC)',
    badgeClass: 'bg-warn-soft border-warn/25 text-warn',
    barClass: 'bg-sig-amber'
  },
  DANGER_DAC: {
    label: 'Riesgo Alto DAC',
    badgeClass: 'bg-danger-soft border-danger/25 text-danger',
    barClass: 'bg-sig-scarlet'
  }
};

export function BillsPage() {
  const { user } = useAuth();

  const [bills, setBills] = useState<Bill[]>([]);
  const [cfe, setCfe] = useState<CfeMonitor | null>(null);
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [loading, setLoading] = useState(true);

  // Bill Create/Edit Sheet
  const [billSheetOpen, setBillSheetOpen] = useState(false);
  const [editingBill, setEditingBill] = useState<Bill | null>(null);
  const [bName, setBName] = useState('');
  const [bFreq, setBFreq] = useState<BillFrequency>('MONTHLY');
  const [bDueDay, setBDueDay] = useState('15');
  const [bNextDate, setBNextDate] = useState(todayMeridaIso);
  const [bAmount, setBAmount] = useState('');
  const [bTracksKwh, setBTracksKwh] = useState(false);
  const [bNotes, setBNotes] = useState('');
  const [savingBill, setSavingBill] = useState(false);

  // Pay Bill Sheet
  const [payingBill, setPayingBill] = useState<Bill | null>(null);
  const [pPeriod, setPPeriod] = useState('');
  const [pDate, setPDate] = useState(todayMeridaIso);
  const [pAmount, setPAmount] = useState('');
  const [pKwh, setPKwh] = useState('');
  const [pPayerId, setPPayerId] = useState<number | null>(null);
  const [pProofPath, setPProofPath] = useState<string | null>(null);
  const [pProofUrl, setPProofUrl] = useState<string | null>(null);
  const [pNotes, setPNotes] = useState('');
  const [uploadingProof, setUploadingProof] = useState(false);
  const [savingPay, setSavingPay] = useState(false);

  // History Sheet
  const [historyBill, setHistoryBill] = useState<Bill | null>(null);
  const [payments, setPayments] = useState<BillPayment[]>([]);
  const [loadingPayments, setLoadingPayments] = useState(false);
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    try {
      const [billList, monitor, profs] = await Promise.all([
        billsApi.list(),
        billsApi.cfeMonitor(),
        api.getProfiles()
      ]);
      setBills(billList);
      setCfe(monitor);
      setProfiles(profs);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'No se pudieron cargar los servicios.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const openCreateBill = () => {
    setEditingBill(null);
    setBName('');
    setBFreq('MONTHLY');
    setBDueDay('15');
    setBNextDate(todayMeridaIso());
    setBAmount('');
    setBTracksKwh(false);
    setBNotes('');
    setBillSheetOpen(true);
  };

  const openEditBill = (b: Bill) => {
    setEditingBill(b);
    setBName(b.name);
    setBFreq(b.frequency);
    setBDueDay(String(b.dueDay));
    setBNextDate(b.nextDueDate);
    setBAmount(String(b.estimatedAmount));
    setBTracksKwh(b.tracksKwh);
    setBNotes(b.notes || '');
    setBillSheetOpen(true);
  };

  const handleSaveBill = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bName.trim()) return;
    setSavingBill(true);
    try {
      const payload = {
        name: bName.trim(),
        category: 'Servicios',
        frequency: bFreq,
        dueDay: Math.max(1, Math.min(31, Number(bDueDay) || 15)),
        nextDueDate: bNextDate,
        estimatedAmount: Math.max(0, Number(bAmount) || 0),
        tracksKwh: bTracksKwh,
        active: true,
        notes: bNotes.trim() || null
      };
      if (editingBill) {
        await billsApi.update(editingBill.id, payload);
        toast.success('Servicio actualizado');
      } else {
        await billsApi.create(payload);
        toast.success(`Servicio "${bName}" agregado`);
      }
      setBillSheetOpen(false);
      await loadAll();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'No se pudo guardar el servicio.');
    } finally {
      setSavingBill(false);
    }
  };

  const handleDeleteBill = async (b: Bill) => {
    try {
      await billsApi.delete(b.id);
      toast.success(`"${b.name}" eliminado`);
      await loadAll();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'No se pudo eliminar.');
    }
  };

  const openPaySheet = (b: Bill) => {
    setPayingBill(b);
    setPPeriod('');
    setPDate(todayMeridaIso());
    setPAmount(b.estimatedAmount > 0 ? String(b.estimatedAmount) : '');
    setPKwh('');
    setPPayerId(user?.id ?? profiles[0]?.id ?? null);
    setPProofPath(null);
    setPProofUrl(null);
    setPNotes('');
  };

  const handleProofCapture = async (compressed: CompressedImageResult) => {
    setUploadingProof(true);
    try {
      const stored = await api.uploadMedia(compressed.file, 'bills');
      setPProofPath(stored.relativePath);
      setPProofUrl(stored.url);
      toast.success('Comprobante adjuntado');
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'No se pudo subir el comprobante.');
    } finally {
      setUploadingProof(false);
    }
  };

  const handleRegisterPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payingBill) return;
    setSavingPay(true);
    try {
      const res = await billsApi.pay(payingBill.id, {
        periodLabel: pPeriod.trim() || null,
        paidDate: pDate,
        amountPaid: Math.max(0, Number(pAmount) || 0),
        kwhConsumed: pKwh.trim() !== '' ? Math.max(0, Math.round(Number(pKwh))) : null,
        paidByUserId: pPayerId,
        proofPath: pProofPath,
        notes: pNotes.trim() || null
      });
      toast.success(
        `Pago registrado · Próximo vencimiento: ${res.bill.nextDueDate} · Sumado a Gastos`
      );
      setPayingBill(null);
      await loadAll();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'No se pudo registrar el pago.');
    } finally {
      setSavingPay(false);
    }
  };

  const openHistory = async (b: Bill) => {
    setHistoryBill(b);
    setLoadingPayments(true);
    try {
      const list = await billsApi.payments(b.id);
      setPayments(list);
    } catch {
      setPayments([]);
    } finally {
      setLoadingPayments(false);
    }
  };

  const dacMeta = DAC_META[cfe?.dacStatus ?? 'NO_DATA'];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-[26px] sm:text-[32px] font-bold tracking-[-0.03em] text-ink leading-tight">
            Servicios Fijos y CFE
          </h1>
          <p className="text-[14px] text-ink-muted mt-0.5">
            Control de recibos mensuales/bimestrales y vigilancia de tarifa DAC en Yucatán.
          </p>
        </div>

        <Button type="button" size="md" onClick={openCreateBill} className="self-start sm:self-auto">
          <Plus className="w-4 h-4" strokeWidth={2.4} />
          <span>Nuevo servicio</span>
        </Button>
      </div>

      {/* Monitor CFE Yucatán DAC Card */}
      <section className="surface-card rounded-[20px] p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-subtle border border-line flex items-center justify-center text-ink shrink-0">
              <Zap className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-[16.5px] font-bold text-ink">Monitor CFE Yucatán (Tarifa DAC)</h2>
              <p className="text-[12.5px] text-ink-muted">
                Promedio móvil últimos 12 meses vs límite configurado ({cfe?.dacMonthlyLimitKwh ?? 1000} kWh/mes)
              </p>
            </div>
          </div>

          <span
            className={`px-3 py-1 rounded-full text-[12px] font-semibold border ${dacMeta.badgeClass}`}
          >
            {dacMeta.label}
          </span>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
          <div className="lg:col-span-5 space-y-4">
            <div className="flex items-baseline gap-2.5 tabular-nums">
              <span className="text-[36px] font-bold tracking-[-0.035em] text-ink leading-none">
                {cfe ? cfe.rollingMonthlyAvgKwh.toFixed(0) : '0'}
              </span>
              <span className="text-[14px] font-semibold text-ink-muted">
                kWh/mes promedio ({cfe?.percentOfDacLimit ?? 0}%)
              </span>
            </div>

            <div className="space-y-1.5">
              <div className="h-2.5 rounded-full bg-subtle overflow-hidden border border-line">
                <div
                  className={`h-full rounded-full transition-[width] duration-500 ${dacMeta.barClass}`}
                  style={{ width: `${Math.min(100, cfe?.percentOfDacLimit ?? 0)}%` }}
                />
              </div>
              <div className="flex items-center justify-between text-[12px] text-ink-muted tabular-nums">
                <span>0 kWh</span>
                <span>Límite DAC: {cfe?.dacMonthlyLimitKwh ?? 1000} kWh/mes</span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5 tabular-nums">
              <div className="p-3 rounded-xl bg-subtle/70 border border-line">
                <div className="text-[11px] text-ink-subtle">Costo promedio kWh</div>
                <div className="text-[16px] font-bold text-ink">
                  {cfe && cfe.avgCostPerKwh > 0 ? `$${cfe.avgCostPerKwh.toFixed(2)}` : '—'}
                </div>
              </div>
              <div className="p-3 rounded-xl bg-subtle/70 border border-line">
                <div className="text-[11px] text-ink-subtle">Ventana medida</div>
                <div className="text-[16px] font-bold text-ink">
                  {cfe && cfe.monthsCovered > 0 ? `${cfe.monthsCovered} meses` : 'Sin datos'}
                </div>
              </div>
            </div>
          </div>

          <div className="lg:col-span-7">
            {cfe && cfe.history.length > 0 ? (
              <div className="h-48 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={cfe.history.map((h) => ({
                      name: h.periodLabel,
                      mensual: h.monthlyEquivalentKwh,
                      total: h.kwhConsumed
                    }))}
                    margin={{ top: 10, right: 8, left: -12, bottom: 0 }}
                  >
                    <XAxis
                      dataKey="name"
                      tick={{ fill: 'var(--text-secondary)', fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      tick={{ fill: 'var(--text-tertiary)', fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      cursor={{ fill: 'var(--accent-soft)' }}
                      contentStyle={{
                        backgroundColor: 'var(--bg-elevated)',
                        borderColor: 'var(--border-strong)',
                        borderRadius: '12px',
                        color: 'var(--text-primary)',
                        fontSize: '12.5px'
                      }}
                      formatter={(v) => [`${v} kWh/mes`, 'Equivalente mensual']}
                    />
                    <ReferenceLine
                      y={cfe.dacMonthlyLimitKwh}
                      stroke="var(--status-danger)"
                      strokeDasharray="4 4"
                    />
                    <Bar
                      dataKey="mensual"
                      fill="var(--text-primary)"
                      radius={[8, 8, 4, 4]}
                      maxBarSize={36}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <div className="rounded-2xl border border-dashed border-line p-6 text-center text-[13px] text-ink-muted">
                Agrega tu servicio <strong>CFE</strong> marcando <em>“Registrar consumo en kWh”</em> y captura tus recibos bimestrales para ver la gráfica hacia tarifa DAC.
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Bills List */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="h-40 rounded-2xl bg-subtle/60 animate-pulse" />
          ))}
        </div>
      ) : bills.length === 0 ? (
        <div className="surface-card rounded-2xl p-8 text-center space-y-3">
          <CreditCard className="w-7 h-7 mx-auto text-ink-subtle" />
          <div className="text-[15.5px] font-semibold text-ink">Aún no hay servicios fijos</div>
          <p className="text-[13.5px] text-ink-muted max-w-md mx-auto">
            Agrega CFE (bimestral con kWh), agua, internet o gas para recibir alertas de vencimiento y registrar los pagos directo en Gastos.
          </p>
          <Button type="button" onClick={openCreateBill}>
            <Plus className="w-4 h-4" />
            <span>Agregar primer servicio</span>
          </Button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {bills.map((b) => {
            const statusPill =
              b.status === 'OVERDUE'
                ? {
                    label: `Vencido hace ${Math.abs(b.daysUntilDue)}d`,
                    cls: 'bg-danger-soft border-danger/25 text-danger',
                    bar: 'bg-sig-scarlet'
                  }
                : b.status === 'DUE_SOON'
                  ? {
                      label:
                        b.daysUntilDue === 0
                          ? 'Vence hoy'
                          : `Vence en ${b.daysUntilDue}d`,
                      cls: 'bg-warn-soft border-warn/25 text-warn',
                      bar: 'bg-sig-amber'
                    }
                  : {
                      label: 'Al corriente',
                      cls: 'bg-ok-soft border-ok/25 text-ok',
                      bar: 'bg-sig-green'
                    };

            return (
              <article
                key={b.id}
                className="surface-card rounded-2xl p-4 sm:p-5 relative overflow-hidden flex flex-col justify-between gap-4"
              >
                <span
                  aria-hidden="true"
                  className={`absolute left-0 top-3 bottom-3 w-[3px] rounded-r-full ${statusPill.bar}`}
                />

                <div className="pl-2 space-y-3">
                  <div className="flex items-start justify-between gap-2.5">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-[16px] font-bold text-ink truncate">{b.name}</h3>
                        {b.tracksKwh && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-subtle border border-line text-[11px] font-semibold text-ink-muted">
                            <Zap className="w-3 h-3 text-warn" />
                            kWh
                          </span>
                        )}
                      </div>
                      <div className="text-[12.5px] text-ink-muted mt-0.5 flex flex-wrap items-center gap-1.5 tabular-nums">
                        <span>{b.frequency === 'BIMONTHLY' ? 'Bimestral' : 'Mensual'}</span>
                        <span>·</span>
                        <span className="inline-flex items-center gap-1">
                          <Calendar className="w-3.5 h-3.5 text-ink-subtle" />
                          Próximo: {b.nextDueDate}
                        </span>
                      </div>
                    </div>

                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[11.5px] font-semibold border shrink-0 tabular-nums ${statusPill.cls}`}
                    >
                      {statusPill.label}
                    </span>
                  </div>

                  <div className="flex items-baseline justify-between gap-2 tabular-nums">
                    <div>
                      <span className="text-[11.5px] text-ink-subtle block">Estimado</span>
                      <span className="text-[22px] font-bold text-ink">
                        {formatMxn(b.estimatedAmount)}
                      </span>
                    </div>
                    {b.lastPayment && (
                      <div className="text-right text-[12px] text-ink-muted">
                        Último pago: {b.lastPayment.paidDate}
                        {b.lastPayment.kwhConsumed != null
                          ? ` · ${b.lastPayment.kwhConsumed} kWh`
                          : ''}
                      </div>
                    )}
                  </div>
                </div>

                <div className="pl-2 pt-3 border-t border-line flex items-center gap-2">
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => openPaySheet(b)}
                    className="flex-1"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Registrar pago</span>
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    size="icon"
                    onClick={() => openHistory(b)}
                    aria-label={`Historial de ${b.name}`}
                    title="Historial de pagos"
                  >
                    <History className="w-4 h-4" />
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    size="icon"
                    onClick={() => openEditBill(b)}
                    aria-label={`Editar ${b.name}`}
                  >
                    <Edit3 className="w-4 h-4" />
                  </Button>
                  <Button
                    type="button"
                    variant="danger"
                    size="icon"
                    onClick={() => handleDeleteBill(b)}
                    aria-label={`Eliminar ${b.name}`}
                  >
                    <Trash2 className="w-4 h-4" />
                  </Button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Create / Edit Bill Sheet */}
      <ResponsiveSheet
        open={billSheetOpen}
        onOpenChange={setBillSheetOpen}
        size="md"
        title={editingBill ? 'Editar servicio' : 'Nuevo servicio fijo'}
        description="Configura periodicidad, fecha límite y si mide consumo eléctrico (CFE)."
      >
        <form onSubmit={handleSaveBill} className="space-y-4">
          <div>
            <label htmlFor="b-name" className="block text-[13px] font-semibold text-ink-muted mb-1.5">
              Nombre del servicio
            </label>
            <input
              id="b-name"
              type="text"
              required
              value={bName}
              onChange={(e) => setBName(e.target.value)}
              placeholder="Ej. CFE Luz, Agua JAPAY, Internet Telmex..."
              className={INPUT_CLASS}
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="b-freq" className="block text-[13px] font-semibold text-ink-muted mb-1.5">
                Frecuencia
              </label>
              <select
                id="b-freq"
                value={bFreq}
                onChange={(e) => setBFreq(e.target.value as BillFrequency)}
                className={INPUT_CLASS}
              >
                <option value="MONTHLY">Mensual</option>
                <option value="BIMONTHLY">Bimestral</option>
              </select>
            </div>
            <div>
              <label htmlFor="b-day" className="block text-[13px] font-semibold text-ink-muted mb-1.5">
                Día de corte (1–31)
              </label>
              <input
                id="b-day"
                type="number"
                inputMode="numeric"
                min="1"
                max="31"
                required
                value={bDueDay}
                onChange={(e) => setBDueDay(e.target.value)}
                className={`${INPUT_CLASS} tabular-nums`}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="b-next" className="block text-[13px] font-semibold text-ink-muted mb-1.5">
                Próximo vencimiento
              </label>
              <input
                id="b-next"
                type="date"
                required
                value={bNextDate}
                onChange={(e) => setBNextDate(e.target.value)}
                className={`${INPUT_CLASS} tabular-nums`}
              />
            </div>
            <div>
              <label htmlFor="b-est" className="block text-[13px] font-semibold text-ink-muted mb-1.5">
                Monto estimado ($)
              </label>
              <input
                id="b-est"
                type="number"
                inputMode="decimal"
                step="0.01"
                min="0"
                required
                value={bAmount}
                onChange={(e) => setBAmount(e.target.value)}
                placeholder="0.00"
                className={`${INPUT_CLASS} tabular-nums`}
              />
            </div>
          </div>

          <div className="flex items-center justify-between gap-3 p-3.5 rounded-xl bg-subtle border border-line">
            <div>
              <div className="text-[14px] font-semibold text-ink">Registrar consumo en kWh (CFE)</div>
              <div className="text-[12px] text-ink-muted">
                Alimenta automáticamente el Monitor CFE Yucatán hacia tarifa DAC
              </div>
            </div>
            <Switch checked={bTracksKwh} onCheckedChange={setBTracksKwh} aria-label="Medir kWh" />
          </div>

          <div>
            <label htmlFor="b-notes" className="block text-[13px] font-semibold text-ink-muted mb-1.5">
              Notas o número de servicio (opcional)
            </label>
            <input
              id="b-notes"
              type="text"
              value={bNotes}
              onChange={(e) => setBNotes(e.target.value)}
              placeholder="Ej. RPU 123456789012"
              className={INPUT_CLASS}
            />
          </div>

          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5 pt-2">
            <Button
              type="button"
              variant="secondary"
              size="lg"
              onClick={() => setBillSheetOpen(false)}
              className="w-full sm:w-auto"
            >
              Cancelar
            </Button>
            <Button type="submit" size="lg" loading={savingBill} className="w-full sm:w-auto">
              {editingBill ? 'Guardar cambios' : 'Crear servicio'}
            </Button>
          </div>
        </form>
      </ResponsiveSheet>

      {/* Register Payment Sheet */}
      <ResponsiveSheet
        open={Boolean(payingBill)}
        onOpenChange={(open) => {
          if (!open) setPayingBill(null);
        }}
        size="md"
        title={payingBill ? `Pagar ${payingBill.name}` : 'Registrar pago'}
        description="Creará automáticamente el gasto en Servicios y avanzará el próximo vencimiento."
      >
        {payingBill && (
          <form onSubmit={handleRegisterPayment} className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="pay-amt" className="block text-[13px] font-semibold text-ink-muted mb-1.5">
                  Monto pagado (MXN)
                </label>
                <input
                  id="pay-amt"
                  type="number"
                  inputMode="decimal"
                  step="0.01"
                  min="0"
                  required
                  value={pAmount}
                  onChange={(e) => setPAmount(e.target.value)}
                  className={`${INPUT_CLASS} tabular-nums font-semibold`}
                />
              </div>

              <div>
                <label htmlFor="pay-date" className="block text-[13px] font-semibold text-ink-muted mb-1.5">
                  Fecha de pago
                </label>
                <input
                  id="pay-date"
                  type="date"
                  required
                  value={pDate}
                  onChange={(e) => setPDate(e.target.value)}
                  className={`${INPUT_CLASS} tabular-nums`}
                />
              </div>
            </div>

            {payingBill.tracksKwh && (
              <div className="p-3.5 rounded-xl bg-warn-soft/50 border border-warn/25 space-y-2">
                <label
                  htmlFor="pay-kwh"
                  className="flex items-center gap-1.5 text-[13px] font-semibold text-ink"
                >
                  <Zap className="w-4 h-4 text-warn" />
                  <span>Consumo del recibo (kWh)</span>
                </label>
                <input
                  id="pay-kwh"
                  type="number"
                  inputMode="numeric"
                  min="0"
                  value={pKwh}
                  onChange={(e) => setPKwh(e.target.value)}
                  placeholder="Ej. 1450"
                  className={`${INPUT_CLASS} tabular-nums`}
                />
              </div>
            )}

            <div>
              <label htmlFor="pay-period" className="block text-[13px] font-semibold text-ink-muted mb-1.5">
                Periodo (opcional, auto si queda vacío)
              </label>
              <input
                id="pay-period"
                type="text"
                value={pPeriod}
                onChange={(e) => setPPeriod(e.target.value)}
                placeholder="Ej. Nov–Dic 2026"
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <span className="block text-[13px] font-semibold text-ink-muted mb-2">
                ¿Quién pagó?
              </span>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {profiles.map((p) => {
                  const selected = pPayerId === p.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setPPayerId(p.id)}
                      className={`pressable min-h-[42px] px-2.5 py-1.5 rounded-xl border flex items-center gap-2 text-left cursor-pointer ${
                        selected
                          ? 'bg-accent-soft border-ink text-ink'
                          : 'bg-subtle/60 border-line text-ink-muted hover:text-ink'
                      }`}
                    >
                      <Avatar initials={p.avatarInitials} color={p.avatarColor} size="xs" />
                      <span className="text-[12.5px] font-semibold truncate">{p.name}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2">
              <span className="block text-[13px] font-semibold text-ink-muted">
                Comprobante de pago (opcional)
              </span>
              <CameraCaptureButton onCaptured={handleProofCapture} disabled={uploadingProof} />
              {pProofUrl && (
                <img
                  src={pProofUrl}
                  alt="Comprobante adjunto"
                  className="w-full max-h-36 object-contain rounded-xl border border-line bg-canvas"
                />
              )}
            </div>

            <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5 pt-2">
              <Button
                type="button"
                variant="secondary"
                size="lg"
                onClick={() => setPayingBill(null)}
                className="w-full sm:w-auto"
              >
                Cancelar
              </Button>
              <Button type="submit" size="lg" loading={savingPay} className="w-full sm:w-auto">
                <CheckCircle2 className="w-4 h-4" />
                <span>Confirmar pago</span>
              </Button>
            </div>
          </form>
        )}
      </ResponsiveSheet>

      {/* Payment History Sheet */}
      <ResponsiveSheet
        open={Boolean(historyBill)}
        onOpenChange={(open) => {
          if (!open) setHistoryBill(null);
        }}
        size="lg"
        title={historyBill ? `Pagos de ${historyBill.name}` : 'Historial'}
        description="Registro histórico de pagos, kWh y comprobantes."
      >
        {loadingPayments ? (
          <div className="h-24 rounded-xl bg-subtle animate-pulse" />
        ) : payments.length === 0 ? (
          <div className="p-6 text-center text-[13.5px] text-ink-muted">
            Sin pagos registrados todavía.
          </div>
        ) : (
          <div className="divide-y divide-line rounded-2xl border border-line overflow-hidden bg-surface">
            {payments.map((p) => (
              <div key={p.id} className="p-4 flex items-center justify-between gap-3">
                <div className="min-w-0 space-y-0.5">
                  <div className="text-[14.5px] font-semibold text-ink">{p.periodLabel}</div>
                  <div className="text-[12px] text-ink-muted tabular-nums flex flex-wrap items-center gap-1.5">
                    <span>Pagado el {p.paidDate}</span>
                    {p.paidBy && (
                      <>
                        <span>·</span>
                        <span>{p.paidBy.name}</span>
                      </>
                    )}
                    {p.kwhConsumed != null && (
                      <>
                        <span>·</span>
                        <span className="text-warn font-semibold">{p.kwhConsumed} kWh</span>
                      </>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2.5 shrink-0">
                  {p.proofUrl && (
                    <button
                      type="button"
                      onClick={() => setLightboxUrl(p.proofUrl)}
                      aria-label="Ver comprobante"
                      className="pressable w-9 h-9 rounded-xl bg-subtle border border-line flex items-center justify-center text-ink cursor-pointer"
                    >
                      <ImageIcon className="w-4 h-4" />
                    </button>
                  )}
                  <span className="text-[15.5px] font-bold text-ink tabular-nums">
                    {formatMxn(p.amountPaid)}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}

        {lightboxUrl && (
          <div
            role="dialog"
            onClick={() => setLightboxUrl(null)}
            className="fixed inset-0 z-[60] bg-black/85 backdrop-blur-sm flex items-center justify-center p-4 cursor-zoom-out"
          >
            <img
              src={lightboxUrl}
              alt="Comprobante de pago"
              className="max-w-full max-h-[88dvh] rounded-2xl object-contain border border-white/15"
            />
          </div>
        )}
      </ResponsiveSheet>
    </div>
  );
}
