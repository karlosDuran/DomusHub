import { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  CloudUpload,
  Cpu,
  Database,
  HardDrive,
  Power,
  RefreshCw,
  Server,
  Trash2,
  Zap
} from 'lucide-react';
import { toast } from 'sonner';
import { apiFetch } from '../../api/client';
import { AiModelsResponse, AiQueueStatus } from '../../api/receipts';
import { CutoffInfo } from '../../api/tasks';
import { Button } from '../ui/Button';

interface GpuMetrics {
  available: boolean;
  name: string;
  tempC: number | null;
  powerW: number | null;
  pstate: string | null;
  vramUsedMb: number | null;
  vramTotalMb: number | null;
  utilizationPct: number | null;
  status: string;
}

interface CpuRamMetrics {
  available: boolean;
  cpuModel: string;
  cpuTempC: number | null;
  cpuUsagePct: number | null;
  loadAvg1m: number | null;
  ramUsedMb: number | null;
  ramTotalMb: number | null;
  uptimeSeconds: number | null;
  status: string;
}

interface DiskMetrics {
  available: boolean;
  mount: string;
  usedGb: number | null;
  totalGb: number | null;
  freeGb: number | null;
  usedPct: number | null;
  status: string;
}

interface BackupLog {
  id: number;
  ranAt: string;
  status: 'OK' | 'ERROR';
  sizeMb: number;
  filesSynced: number;
  message: string | null;
}

interface ServerHealth {
  hostCollectorAvailable: boolean;
  hostMetricsStale: boolean;
  hostMetricsCollectedAt: string | null;
  gpu: GpuMetrics;
  cpuRam: CpuRamMetrics;
  disk: DiskMetrics;
  aiEngine: AiModelsResponse;
  aiQueue: AiQueueStatus;
  storage: {
    databaseSizeMb: number;
    uploadsSizeMb: number;
    uploadsFileCount: number;
    taskPhotoRetentionDays: number;
  };
  powerSchedule: {
    sleepEnabled: boolean;
    sleepStart: string;
    sleepEnd: string;
  };
  nextCutoff: CutoffInfo;
  lastBackup: BackupLog | null;
  recentBackups: BackupLog[];
}

interface PurgeResult {
  retentionDays: number;
  deletedPhotos: number;
  freedBytes: number;
  message: string;
}

function statusPill(status: string, labels?: { ok?: string; warn?: string; crit?: string }) {
  if (status === 'OK') {
    return {
      text: labels?.ok || 'Saludable',
      cls: 'bg-success-soft text-success border border-success/20'
    };
  }
  if (status === 'WARN') {
    return {
      text: labels?.warn || 'Atención',
      cls: 'bg-warning-soft text-warning border border-warning/20'
    };
  }
  if (status === 'CRIT' || status === 'ERROR') {
    return {
      text: labels?.crit || 'Crítico',
      cls: 'bg-danger-soft text-danger border border-danger/20'
    };
  }
  return {
    text: 'Sin datos',
    cls: 'bg-subtle text-ink-subtle border border-line'
  };
}

function formatUptime(sec: number | null): string {
  if (sec == null) return '—';
  const d = Math.floor(sec / 86400);
  const h = Math.floor((sec % 86400) / 3600);
  const m = Math.floor((sec % 3600) / 60);
  if (d > 0) return `${d}d ${h}h`;
  if (h > 0) return `${h}h ${m}m`;
  return `${m} min`;
}

function formatDateTime(iso: string | null): string {
  if (!iso) return '—';
  return new Intl.DateTimeFormat('es-MX', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false
  }).format(new Date(iso));
}

export function ServerHealthView() {
  const [health, setHealth] = useState<ServerHealth | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [purging, setPurging] = useState(false);

  const loadHealth = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    try {
      const data = await apiFetch<ServerHealth>('/api/admin/server-health');
      setHealth(data);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'No se pudo leer la salud del servidor.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadHealth();
    const id = setInterval(() => loadHealth(), 30_000);
    return () => clearInterval(id);
  }, [loadHealth]);

  const handlePurgePhotos = async () => {
    setPurging(true);
    try {
      const res = await apiFetch<PurgeResult>('/api/admin/server-health/purge-task-photos', {
        method: 'POST'
      });
      toast.success(res.message);
      await loadHealth(true);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Error ejecutando purga de fotos.');
    } finally {
      setPurging(false);
    }
  };

  if (loading) {
    return (
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="surface-card rounded-2xl h-44 animate-pulse bg-subtle/60" />
        ))}
      </div>
    );
  }

  if (!health) {
    return (
      <div className="surface-card rounded-2xl p-6 text-center text-[14px] text-ink-muted">
        No se pudo obtener telemetría del servidor.
      </div>
    );
  }

  const gpuPill = statusPill(health.gpu.status);
  const cpuPill = statusPill(health.cpuRam.status);
  const diskPill = statusPill(health.disk.status);
  const aiPill = statusPill(health.aiEngine.online ? 'OK' : 'ERROR', {
    ok: 'Conectado',
    crit: 'Sin conexión'
  });
  const backupPill = health.lastBackup
    ? statusPill(health.lastBackup.status, { ok: 'Al día', crit: 'Error' })
    : statusPill('UNKNOWN');

  const vramPct =
    health.gpu.vramUsedMb != null && health.gpu.vramTotalMb
      ? Math.min(100, Math.round((health.gpu.vramUsedMb / health.gpu.vramTotalMb) * 100))
      : 0;
  const ramPct =
    health.cpuRam.ramUsedMb != null && health.cpuRam.ramTotalMb
      ? Math.min(100, Math.round((health.cpuRam.ramUsedMb / health.cpuRam.ramTotalMb) * 100))
      : 0;

  return (
    <div className="space-y-5">
      {/* Header Strip */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-[18px] font-semibold tracking-[-0.02em] text-ink">
            Salud del Servidor (Ubuntu Homelab)
          </h2>
          <p className="text-[13px] text-ink-muted">
            {health.hostCollectorAvailable
              ? `Última lectura del host: ${formatDateTime(health.hostMetricsCollectedAt)}${
                  health.hostMetricsStale ? ' (desactualizada > 5 min)' : ''
                }`
              : 'Esperando primera lectura de scripts/host_metrics.sh en el servidor Ubuntu.'}
          </p>
        </div>

        <Button
          type="button"
          variant="secondary"
          size="sm"
          loading={refreshing}
          onClick={() => loadHealth(true)}
        >
          {!refreshing && <RefreshCw className="w-3.5 h-3.5" />}
          <span>Actualizar</span>
        </Button>
      </div>

      {/* Hardware Telemetry Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {/* RTX 3060 GPU Card */}
        <section className="surface-card rounded-2xl p-4 sm:p-5 space-y-3.5">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-subtle border border-line flex items-center justify-center text-ink shrink-0">
                <Zap className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="text-[14.5px] font-semibold text-ink truncate">
                  {health.gpu.name || 'RTX 3060 12 GB'}
                </div>
                <div className="text-[12px] text-ink-muted">Estado energía: {health.gpu.pstate || '—'}</div>
              </div>
            </div>
            <span className={`px-2 py-0.5 rounded-md text-[11px] font-semibold shrink-0 ${gpuPill.cls}`}>
              {gpuPill.text}
            </span>
          </div>

          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="rounded-xl bg-subtle border border-line p-2.5">
              <div className="text-[11px] text-ink-subtle">Temp</div>
              <div className="text-[16px] font-semibold text-ink tabular-nums">
                {health.gpu.tempC != null ? `${health.gpu.tempC}°C` : '—'}
              </div>
            </div>
            <div className="rounded-xl bg-subtle border border-line p-2.5">
              <div className="text-[11px] text-ink-subtle">Consumo</div>
              <div className="text-[16px] font-semibold text-ink tabular-nums">
                {health.gpu.powerW != null ? `${health.gpu.powerW} W` : '—'}
              </div>
            </div>
            <div className="rounded-xl bg-subtle border border-line p-2.5">
              <div className="text-[11px] text-ink-subtle">Uso</div>
              <div className="text-[16px] font-semibold text-ink tabular-nums">
                {health.gpu.utilizationPct != null ? `${health.gpu.utilizationPct}%` : '—'}
              </div>
            </div>
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-between text-[12px] text-ink-muted tabular-nums">
              <span>VRAM</span>
              <span>
                {health.gpu.vramUsedMb != null && health.gpu.vramTotalMb != null
                  ? `${(health.gpu.vramUsedMb / 1024).toFixed(1)} / ${(health.gpu.vramTotalMb / 1024).toFixed(0)} GB`
                  : '—'}
              </span>
            </div>
            <div className="h-2 rounded-full bg-subtle border border-line overflow-hidden">
              <div
                className="h-full rounded-full bg-ink transition-[width] duration-300"
                style={{ width: `${vramPct}%` }}
              />
            </div>
          </div>
        </section>

        {/* CPU & RAM Card */}
        <section className="surface-card rounded-2xl p-4 sm:p-5 space-y-3.5">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-subtle border border-line flex items-center justify-center text-ink shrink-0">
                <Cpu className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="text-[14.5px] font-semibold text-ink truncate">CPU y RAM</div>
                <div className="text-[12px] text-ink-muted truncate">
                  {health.cpuRam.cpuModel || 'Host Ubuntu'}
                </div>
              </div>
            </div>
            <span className={`px-2 py-0.5 rounded-md text-[11px] font-semibold shrink-0 ${cpuPill.cls}`}>
              {cpuPill.text}
            </span>
          </div>

          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="rounded-xl bg-subtle border border-line p-2.5">
              <div className="text-[11px] text-ink-subtle">Temp CPU</div>
              <div className="text-[16px] font-semibold text-ink tabular-nums">
                {health.cpuRam.cpuTempC != null ? `${health.cpuRam.cpuTempC}°C` : '—'}
              </div>
            </div>
            <div className="rounded-xl bg-subtle border border-line p-2.5">
              <div className="text-[11px] text-ink-subtle">Uso CPU</div>
              <div className="text-[16px] font-semibold text-ink tabular-nums">
                {health.cpuRam.cpuUsagePct != null ? `${health.cpuRam.cpuUsagePct}%` : '—'}
              </div>
            </div>
            <div className="rounded-xl bg-subtle border border-line p-2.5">
              <div className="text-[11px] text-ink-subtle">Encendido</div>
              <div className="text-[15px] font-semibold text-ink tabular-nums">
                {formatUptime(health.cpuRam.uptimeSeconds)}
              </div>
            </div>
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-between text-[12px] text-ink-muted tabular-nums">
              <span>Memoria RAM</span>
              <span>
                {health.cpuRam.ramUsedMb != null && health.cpuRam.ramTotalMb != null
                  ? `${(health.cpuRam.ramUsedMb / 1024).toFixed(1)} / ${(health.cpuRam.ramTotalMb / 1024).toFixed(0)} GB`
                  : '—'}
              </span>
            </div>
            <div className="h-2 rounded-full bg-subtle border border-line overflow-hidden">
              <div
                className="h-full rounded-full bg-ink transition-[width] duration-300"
                style={{ width: `${ramPct}%` }}
              />
            </div>
          </div>
        </section>

        {/* SSD Disk & CasaHub Storage Card */}
        <section className="surface-card rounded-2xl p-4 sm:p-5 space-y-3.5">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-subtle border border-line flex items-center justify-center text-ink shrink-0">
                <HardDrive className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="text-[14.5px] font-semibold text-ink">Disco SSD y Datos</div>
                <div className="text-[12px] text-ink-muted tabular-nums">
                  {health.disk.freeGb != null
                    ? `${health.disk.freeGb} GB libres de ${health.disk.totalGb} GB`
                    : 'PostgreSQL y archivos'}
                </div>
              </div>
            </div>
            <span className={`px-2 py-0.5 rounded-md text-[11px] font-semibold shrink-0 ${diskPill.cls}`}>
              {diskPill.text}
            </span>
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-between text-[12px] text-ink-muted tabular-nums">
              <span>Uso SSD ({health.disk.mount})</span>
              <span>{health.disk.usedPct != null ? `${health.disk.usedPct}%` : '—'}</span>
            </div>
            <div className="h-2 rounded-full bg-subtle border border-line overflow-hidden">
              <div
                className="h-full rounded-full bg-ink transition-[width] duration-300"
                style={{ width: `${health.disk.usedPct ?? 0}%` }}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2 pt-1 text-[12.5px]">
            <div className="rounded-xl bg-subtle border border-line px-3 py-2 flex items-center gap-2">
              <Database className="w-3.5 h-3.5 text-ink-subtle shrink-0" />
              <div className="min-w-0">
                <div className="text-[11px] text-ink-subtle">PostgreSQL</div>
                <div className="font-semibold text-ink tabular-nums">
                  {health.storage.databaseSizeMb} MB
                </div>
              </div>
            </div>
            <div className="rounded-xl bg-subtle border border-line px-3 py-2">
              <div className="text-[11px] text-ink-subtle">Fotos ({health.storage.uploadsFileCount})</div>
              <div className="font-semibold text-ink tabular-nums">
                {health.storage.uploadsSizeMb} MB
              </div>
            </div>
          </div>
        </section>
      </div>

      {/* AI Engine + Power Schedule Row */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <section className="surface-card rounded-2xl p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Server className="w-4 h-4 text-ink" />
              <h3 className="text-[15px] font-semibold text-ink">Motor IA Local</h3>
            </div>
            <span className={`px-2 py-0.5 rounded-md text-[11px] font-semibold ${aiPill.cls}`}>
              {aiPill.text}
            </span>
          </div>

          <div className="text-[12.5px] text-ink-muted space-y-1">
            <div>
              Visión: <span className="font-semibold text-ink">{health.aiEngine.config.visionModel}</span> · Agente:{' '}
              <span className="font-semibold text-ink">{health.aiEngine.config.agentModel}</span>
            </div>
            <div>
              Cola GPU:{' '}
              <span className="font-semibold text-ink">
                {health.aiQueue.busy ? health.aiQueue.currentJob || 'Ocupada' : 'Libre'}
              </span>
            </div>
          </div>

          {health.aiEngine.models.length > 0 && (
            <div className="flex flex-wrap gap-1.5 pt-1">
              {health.aiEngine.models.map((m) => (
                <span
                  key={m.id}
                  className={`px-2.5 py-1 rounded-lg text-[11.5px] font-medium border ${
                    m.loaded
                      ? 'bg-accent text-accent-fg border-accent'
                      : 'bg-subtle text-ink-muted border-line'
                  }`}
                >
                  {m.id}
                  {m.loaded ? ' · VRAM' : ''}
                </span>
              ))}
            </div>
          )}
        </section>

        <section className="surface-card rounded-2xl p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Power className="w-4 h-4 text-ink" />
              <h3 className="text-[15px] font-semibold text-ink">Energía y Mantenimiento</h3>
            </div>
            <span className="px-2 py-0.5 rounded-md text-[11px] font-semibold bg-subtle border border-line text-ink-muted">
              {health.powerSchedule.sleepEnabled
                ? `${health.powerSchedule.sleepStart}–${health.powerSchedule.sleepEnd} hrs`
                : '24 horas'}
            </span>
          </div>

          <div className="text-[12.5px] text-ink-muted space-y-1">
            <div>
              Próximo corte tareas:{' '}
              <span className="font-semibold text-ink">
                {health.nextCutoff?.activeCycle?.label || 'Sin ciclo activo'}
              </span>
            </div>
            <div>
              Retención fotos tareas:{' '}
              <span className="font-semibold text-ink">
                {health.storage.taskPhotoRetentionDays > 0
                  ? `${health.storage.taskPhotoRetentionDays} días`
                  : 'Desactivada (conservar todas)'}
              </span>
            </div>
          </div>

          <div className="pt-1">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              loading={purging}
              onClick={handlePurgePhotos}
            >
              {!purging && <Trash2 className="w-3.5 h-3.5" />}
              <span>Ejecutar purga de fotos de tareas</span>
            </Button>
          </div>
        </section>
      </div>

      {/* Google Drive Backups History */}
      <section className="surface-card rounded-2xl p-4 sm:p-5 space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-subtle border border-line flex items-center justify-center text-ink">
              <CloudUpload className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-[15px] font-semibold text-ink">Respaldos Google Drive (21:45)</h3>
              <p className="text-[12px] text-ink-muted">
                PostgreSQL + fotos de recibos/garantías + CSV mensual vía rclone
              </p>
            </div>
          </div>
          <span className={`px-2.5 py-1 rounded-md text-[11.5px] font-semibold ${backupPill.cls}`}>
            {backupPill.text}
          </span>
        </div>

        {health.recentBackups.length === 0 ? (
          <div className="rounded-xl border border-line bg-subtle p-4 text-[13px] text-ink-muted">
            Aún no hay reportes de respaldo registrados. Se ejecutará automáticamente a las 21:45 o al correr{' '}
            <code className="text-ink font-mono">scripts/backup_gdrive.sh</code> en el homelab.
          </div>
        ) : (
          <div className="divide-y divide-line rounded-xl border border-line bg-subtle overflow-hidden">
            {health.recentBackups.map((b) => {
              const p = statusPill(b.status, { ok: 'OK', crit: 'ERROR' });
              return (
                <div
                  key={b.id}
                  className="px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[13px]"
                >
                  <div className="flex items-start gap-2.5 min-w-0">
                    <span className={`px-2 py-0.5 rounded text-[11px] font-semibold shrink-0 mt-0.5 ${p.cls}`}>
                      {p.text}
                    </span>
                    <div className="min-w-0">
                      <div className="text-ink font-medium truncate">
                        {b.message || 'Respaldo completado'}
                      </div>
                      <div className="text-[11.5px] text-ink-subtle tabular-nums">
                        {formatDateTime(b.ranAt)} · {b.sizeMb} MB · {b.filesSynced} archivos
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Family Launch Checklist */}
      <section className="surface-card rounded-2xl p-4 sm:p-5 space-y-3">
        <div className="flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-ink" />
          <h3 className="text-[15px] font-semibold text-ink">Checklist de Lanzamiento Familiar</h3>
        </div>
        <ul className="space-y-2 text-[13px] text-ink-muted">
          <li className="flex items-start gap-2">
            <span className="font-semibold text-ink">1.</span>
            <span>Configurar los 7 perfiles, colores, correos de Cloudflare Access y PINs finales en la pestaña Usuarios.</span>
          </li>
          <li className="flex items-start gap-2">
            <span className="font-semibold text-ink">2.</span>
            <span>Cargar plantillas semanales de tareas, recibos fijos (CFE Yucatán con límite DAC), horarios fijos y teléfonos clave del Directorio.</span>
          </li>
          <li className="flex items-start gap-2">
            <span className="font-semibold text-ink">3.</span>
            <span>Enlazar Google Drive con <code className="text-ink font-mono">rclone config</code> (remote <code className="text-ink font-mono">gdrive</code>) y probar <code className="text-ink font-mono">scripts/backup_gdrive.sh</code>.</span>
          </li>
          <li className="flex items-start gap-2">
            <span className="font-semibold text-ink">4.</span>
            <span>Instalar CasaHub como PWA en los 7 celulares/tablets desde <code className="text-ink font-mono">crm.karlosduran.com</code>.</span>
          </li>
        </ul>
      </section>
    </div>
  );
}
