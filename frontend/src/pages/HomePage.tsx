import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowUpRight,
  Camera,
  CheckCircle2,
  CheckSquare,
  Package,
  Receipt,
  Shield
} from 'lucide-react';
import { toast } from 'sonner';
import { api, ApiError, Profile, StoredImage } from '../api/client';
import { inventoryApi, InventorySummary } from '../api/inventory';
import { ExpenseSummary, receiptsApi } from '../api/receipts';
import { CutoffInfo, tasksApi } from '../api/tasks';
import { useAuth } from '../context/AuthContext';
import { CameraCaptureButton } from '../components/CameraCaptureButton';
import { Avatar } from '../components/ui/Avatar';
import { Button } from '../components/ui/Button';
import { ResponsiveSheet } from '../components/ui/ResponsiveSheet';
import { CompressedImageResult } from '../utils/compressImage';

function parseHHMM(val: string, fallbackMinutes: number): number {
  const [h, m] = (val || '').split(':').map(Number);
  if (Number.isFinite(h) && Number.isFinite(m)) return h * 60 + m;
  return fallbackMinutes;
}

export function HomePage() {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [now, setNow] = useState(() => new Date());
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [cutoffInfo, setCutoffInfo] = useState<CutoffInfo | null>(null);
  const [invSummary, setInvSummary] = useState<InventorySummary | null>(null);
  const [expSummary, setExpSummary] = useState<ExpenseSummary | null>(null);
  const [cameraSheetOpen, setCameraSheetOpen] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [lastUpload, setLastUpload] = useState<{
    image: StoredImage;
    originalKb: number;
    clientCompressedKb: number;
  } | null>(null);

  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    api.getProfiles().then(setProfiles).catch(() => {});
    tasksApi.getCutoffInfo().then(setCutoffInfo).catch(() => {});
    inventoryApi.summary().then(setInvSummary).catch(() => {});
    receiptsApi.summary().then(setExpSummary).catch(() => {});
  }, []);

  const { dateLabel, timeLabel, dayProgressPct, remainingLabel } = useMemo(() => {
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

    const [hh, mm] = timeFmt.split(':').map(Number);
    const currentMin = (Number.isFinite(hh) ? hh : 12) * 60 + (Number.isFinite(mm) ? mm : 0);
    const startMin = parseHHMM(user?.sleepEnd || '08:00', 8 * 60);
    const endMin = parseHHMM(user?.sleepStart || '22:00', 22 * 60);
    const span = Math.max(60, endMin - startMin);
    const pct = Math.max(0, Math.min(100, Math.round(((currentMin - startMin) / span) * 100)));

    const remMin = Math.max(0, endMin - currentMin);
    const remH = Math.floor(remMin / 60);
    const remM = remMin % 60;
    const rem =
      remMin === 0
        ? 'En horario de descanso'
        : remH > 0
          ? `${remH}h ${remM}m antes del descanso`
          : `${remM}m antes del descanso`;

    return {
      dateLabel: dateFmt.charAt(0).toUpperCase() + dateFmt.slice(1),
      timeLabel: timeFmt,
      dayProgressPct: pct,
      remainingLabel: rem
    };
  }, [now, user?.sleepEnd, user?.sleepStart]);

  const handlePhotoTest = async (compressed: CompressedImageResult) => {
    setUploadError(null);
    setUploading(true);
    try {
      const stored = await api.uploadMedia(compressed.file, 'general');
      setLastUpload({
        image: stored,
        originalKb: Math.round(compressed.originalBytes / 1024),
        clientCompressedKb: Math.round(compressed.compressedBytes / 1024)
      });
      toast.success('Foto guardada de forma privada');
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'No se pudo subir la imagen.';
      setUploadError(msg);
      toast.error(msg);
    } finally {
      setUploading(false);
    }
  };

  const spaces = [
    {
      name: 'Tareas',
      detail: cutoffInfo?.activeCycle
        ? `${cutoffInfo.activeCycle.label} · ${cutoffInfo.pendingTaskCount} pendientes`
        : 'Kanban familiar, rotación semanal y evidencias',
      stage: cutoffInfo ? `${cutoffInfo.pendingTaskCount} pend.` : 'Activo',
      icon: CheckSquare,
      to: '/tareas'
    },
    {
      name: 'Inventario',
      detail: invSummary
        ? `${invSummary.totalProducts} productos · ${invSummary.lowStockCount} stock bajo · ${invSummary.shoppingPendingCount} en compras`
        : 'Código de barras, caducidad y lista offline',
      stage: invSummary
        ? invSummary.expiredCount + invSummary.expiringWithin7DaysCount > 0
          ? `${invSummary.expiredCount + invSummary.expiringWithin7DaysCount} caduc.`
          : `${invSummary.shoppingPendingCount} compras`
        : 'Activo',
      icon: Package,
      to: '/inventario'
    },
    {
      name: 'Gastos',
      detail: expSummary
        ? `${expSummary.receiptCount} recibos este mes · escáner IA local`
        : 'Escáner de recibos con IA local y resúmenes',
      stage: expSummary
        ? new Intl.NumberFormat('es-MX', {
            style: 'currency',
            currency: 'MXN',
            maximumFractionDigits: 0
          }).format(expSummary.totalAmount)
        : 'Activo',
      icon: Receipt,
      to: '/gastos'
    }
  ];

  return (
    <div className="space-y-6">
      {/* Studio Editorial Header with Live Mérida Time */}
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-[28px] sm:text-[34px] font-semibold tracking-[-0.03em] text-ink leading-tight">
            Hola, {user?.name}
          </h1>
          <p className="text-[15px] text-ink-muted mt-1">{dateLabel}</p>
        </div>

        <div className="flex items-center gap-3 self-start sm:self-auto">
          <div className="surface-card rounded-full px-3.5 py-2 flex items-center gap-2.5 text-[13px] font-medium text-ink-muted">
            <span className="w-2 h-2 rounded-full bg-ok live-dot shrink-0" />
            <span>Mérida</span>
            <span className="text-ink-subtle">·</span>
            <span className="font-semibold text-ink tabular-nums">{timeLabel}</span>
          </div>
        </div>
      </header>

      {/* Asymmetric 2-Column Bento (Phone: 1 col | Tablet & Desktop: 7 + 5 cols) */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-4 sm:gap-5">
        {/* Primary Spotlight Card: Live Household Status & Family Profiles */}
        <section className="md:col-span-7 surface-card rounded-[20px] p-5 sm:p-6 flex flex-col justify-between gap-6">
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-[16px] font-semibold tracking-[-0.015em] text-ink">
                Hogar conectado
              </h2>
              <span className="text-[12.5px] font-medium text-ink-subtle tabular-nums">
                {user?.sleepEnd || '08:00'} — {user?.sleepStart || '22:00'}
              </span>
            </div>

            {/* Real-time active schedule progress bar */}
            <div className="space-y-2">
              <div className="h-2 rounded-full bg-subtle overflow-hidden border border-line">
                <div
                  className="h-full rounded-full bg-ink transition-[width] duration-500 ease-[cubic-bezier(0.23,1,0.32,1)]"
                  style={{ width: `${dayProgressPct}%` }}
                />
              </div>
              <div className="flex items-center justify-between text-[12.5px] text-ink-muted tabular-nums">
                <span>{remainingLabel}</span>
                <span>{dayProgressPct}% del día</span>
              </div>
            </div>
          </div>

          {/* Live Family Avatar Stack + Direct Action */}
          <div className="pt-4 border-t border-line flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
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
              <div className="text-[13px] text-ink-muted tabular-nums">
                {profiles.length > 0 ? `${profiles.length} perfiles` : 'Familia'}
              </div>
            </div>

            {user?.role === 'ADMIN' && (
              <Button
                type="button"
                variant="secondary"
                onClick={() => navigate('/admin')}
                className="text-[13px]"
              >
                <Shield className="w-4 h-4 text-ink-muted" />
                <span>Administrar</span>
              </Button>
            )}
          </div>
        </section>

        {/* Secondary Card: Mobile Camera & Private Media Capture */}
        <section className="md:col-span-5 surface-card rounded-[20px] p-5 sm:p-6 flex flex-col justify-between gap-4">
          <div className="space-y-1.5">
            <h2 className="text-[16px] font-semibold tracking-[-0.015em] text-ink">
              Captura móvil
            </h2>
            <p className="text-[13.5px] text-ink-muted leading-relaxed">
              Comprime fotos en tu teléfono antes de subirlas a tu almacenamiento privado.
            </p>
          </div>

          {lastUpload ? (
            <button
              type="button"
              onClick={() => setCameraSheetOpen(true)}
              className="pressable group relative overflow-hidden rounded-xl border border-line bg-subtle h-32 w-full cursor-pointer"
            >
              <img
                src={lastUpload.image.url}
                alt="Última foto subida"
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-x-0 bottom-0 px-3 py-2 bg-gradient-to-t from-black/75 to-transparent text-left">
                <span className="text-[11.5px] font-medium text-white tabular-nums">
                  {lastUpload.originalKb} KB → {Math.round(lastUpload.image.sizeBytes / 1024)} KB
                </span>
              </div>
            </button>
          ) : (
            <Button
              type="button"
              variant="primary"
              size="lg"
              onClick={() => setCameraSheetOpen(true)}
              className="w-full"
            >
              <Camera className="w-[18px] h-[18px]" />
              <span>Tomar o subir foto</span>
            </Button>
          )}
        </section>
      </div>

      {/* Minimal Monochrome Module Navigation Strip */}
      <section className="space-y-3">
        <h2 className="text-[14px] font-semibold text-ink-muted px-0.5">
          Espacios de CasaHub
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {spaces.map(({ name, detail, stage, icon: Icon, to }) => (
            <button
              key={name}
              type="button"
              onClick={() => navigate(to)}
              className="surface-card-interactive rounded-2xl p-4 sm:p-5 text-left flex flex-col justify-between gap-5 min-h-[124px] cursor-pointer"
            >
              <div className="flex items-center justify-between">
                <Icon className="w-5 h-5 text-ink" strokeWidth={1.8} />
                <span className="inline-flex items-center gap-1 text-[12px] font-medium text-ink-subtle tabular-nums">
                  {stage}
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </span>
              </div>
              <div>
                <div className="text-[15.5px] font-semibold text-ink tracking-[-0.01em]">
                  {name}
                </div>
                <p className="text-[13px] text-ink-muted mt-0.5 leading-snug">{detail}</p>
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* Camera & Private Media Sheet */}
      <ResponsiveSheet
        open={cameraSheetOpen}
        onOpenChange={setCameraSheetOpen}
        title="Captura y compresión"
        description="Reduce automáticamente a ~200 KB en tu dispositivo antes de guardar."
      >
        <div className="space-y-4">
          <CameraCaptureButton onCaptured={handlePhotoTest} disabled={uploading} />

          {uploading && (
            <p className="text-[14px] font-medium text-ink-muted">
              Subiendo imagen comprimida al servidor...
            </p>
          )}

          {uploadError && (
            <div className="p-3 rounded-xl bg-danger-soft text-danger text-[14px] font-medium">
              {uploadError}
            </div>
          )}

          {lastUpload && (
            <div className="rounded-xl border border-line bg-subtle p-3.5 space-y-3">
              <div className="flex items-start gap-2 text-ok text-[13px] font-medium tabular-nums">
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                <span>
                  {lastUpload.originalKb} KB → {lastUpload.clientCompressedKb} KB (celular) →{' '}
                  {Math.round(lastUpload.image.sizeBytes / 1024)} KB ({lastUpload.image.width}×
                  {lastUpload.image.height})
                </span>
              </div>
              <img
                src={lastUpload.image.url}
                alt="Vista previa guardada en CasaHub"
                className="w-full max-h-64 object-contain rounded-lg bg-canvas"
              />
            </div>
          )}
        </div>
      </ResponsiveSheet>
    </div>
  );
}
