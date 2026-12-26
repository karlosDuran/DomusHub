import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Camera,
  CheckCircle2,
  Shield
} from 'lucide-react';
import { toast } from 'sonner';
import { api, ApiError, Profile, StoredImage } from '../api/client';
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
    const pct = Math.max(4, Math.min(96, Math.round(((currentMin - startMin) / span) * 100)));

    const remMin = Math.max(0, endMin - currentMin);
    const remH = Math.floor(remMin / 60);
    const remM = remMin % 60;
    const rem =
      remMin === 0
        ? 'Horario de descanso'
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
      toast.success('Foto comprimida y guardada en CasaHub');
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'No se pudo subir la imagen.';
      setUploadError(msg);
      toast.error(msg);
    } finally {
      setUploading(false);
    }
  };

  // Disciplined Transit Signal Lines for Household Areas
  const lines = [
    {
      name: 'Línea Tareas',
      detail: cutoffInfo?.activeCycle
        ? `${cutoffInfo.activeCycle.label} · ${cutoffInfo.pendingTaskCount} pendientes`
        : 'Kanban familiar · corte semanal automático',
      rightText: cutoffInfo ? `${cutoffInfo.pendingTaskCount} pend.` : 'Activo',
      colorClass: 'bg-sig-cobalt',
      to: '/tareas'
    },
    {
      name: 'Línea Inventario',
      detail: 'Código de barras, caducidad y lista offline',
      rightText: 'Fase 3',
      colorClass: 'bg-sig-green',
      to: '/inventario'
    },
    {
      name: 'Línea Gastos y CFE',
      detail: 'Escáner IA local (RTX 3060) y monitor DAC',
      rightText: 'Fase 4–5',
      colorClass: 'bg-sig-amber',
      to: '/gastos'
    },
    {
      name: 'Línea Familia y Ajustes',
      detail: `${profiles.length || 7} perfiles · horarios y modelos IA`,
      rightText: user?.role === 'ADMIN' ? 'Activo' : 'Ver',
      colorClass: 'bg-sig-scarlet',
      to: user?.role === 'ADMIN' ? '/admin' : '/mas'
    }
  ];

  return (
    <div className="space-y-6">
      {/* Header with Live Mérida Clock Pill */}
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-[28px] sm:text-[34px] font-bold tracking-[-0.03em] text-ink leading-tight">
            Hola, {user?.name}
          </h1>
          <p className="text-[15px] text-ink-muted mt-1">{dateLabel}</p>
        </div>

        <div className="surface-card rounded-full px-3.5 py-2 self-start sm:self-auto flex items-center gap-2.5 text-[13px] font-semibold">
          <span className="w-2 h-2 rounded-full bg-sig-green live-dot shrink-0" />
          <span className="text-ink-muted">Mérida</span>
          <span className="text-ink-subtle">·</span>
          <span className="text-ink tabular-nums">{timeLabel}</span>
        </div>
      </header>

      {/* Signature Move: Route of the Day (Transit Station Diagram 08:00 → Now → 21:45 → 22:00) */}
      <section className="surface-card rounded-[20px] p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-[16px] font-bold tracking-[-0.015em] text-ink">
            Ruta del día
          </h2>
          <span className="text-[13px] font-medium text-ink-muted tabular-nums">
            {remainingLabel}
          </span>
        </div>

        {/* Interactive Station Line */}
        <div className="pt-2 pb-1">
          <div className="relative h-6 flex items-center">
            {/* Base track */}
            <div className="w-full h-[4px] rounded-full bg-subtle overflow-hidden">
              <div
                className="h-full rounded-full bg-sig-cobalt transition-[width] duration-500 ease-[cubic-bezier(0.23,1,0.32,1)]"
                style={{ width: `${dayProgressPct}%` }}
              />
            </div>

            {/* Start station (08:00) */}
            <span
              className="absolute left-0 w-3.5 h-3.5 rounded-full bg-surface border-[3px] border-sig-cobalt"
              title="Inicio 08:00"
            />

            {/* Live Current Interchange Ring */}
            <span
              className="absolute -translate-x-1/2 w-5 h-5 rounded-full bg-surface border-[3.5px] border-ink shadow-[0_0_0_4px_var(--accent-soft)] transition-[left] duration-500 ease-[cubic-bezier(0.23,1,0.32,1)]"
              style={{ left: `${dayProgressPct}%` }}
              title={`Ahora ${timeLabel}`}
            />

            {/* Backup station (21:45 ~ 96%) */}
            <span
              className="absolute left-[91%] -translate-x-1/2 w-3 h-3 rounded-full bg-surface border-[2.5px] border-sig-amber"
              title="Respaldo Drive 21:45"
            />

            {/* End station (22:00) */}
            <span
              className="absolute right-0 w-3.5 h-3.5 rounded-full bg-surface border-[3px] border-line-strong"
              title="Reposo 22:00"
            />
          </div>

          <div className="mt-3 flex items-center justify-between text-[12px] font-medium text-ink-muted tabular-nums">
            <span>{user?.sleepEnd || '08:00'} Inicio</span>
            <span className="hidden sm:inline text-ink font-semibold">Ahora · {timeLabel}</span>
            <span className="hidden sm:inline text-sig-amber">21:45 Drive</span>
            <span>{user?.sleepStart || '22:00'} Reposo</span>
          </div>
        </div>
      </section>

      {/* Responsive 2-Column Operational Workspace (Tablet & Desktop: 7 + 5) */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-start">
        {/* Household Transit Lines Card */}
        <section className="md:col-span-7 surface-card rounded-[20px] overflow-hidden">
          <div className="px-5 py-4 border-b border-line flex items-center justify-between">
            <h2 className="text-[15.5px] font-bold tracking-[-0.015em] text-ink">
              Líneas del hogar
            </h2>
            <span className="text-[12px] font-medium text-ink-subtle tabular-nums">
              4 áreas
            </span>
          </div>

          <div className="divide-y divide-line">
            {lines.map(({ name, detail, rightText, colorClass, to }) => (
              <button
                key={name}
                type="button"
                onClick={() => navigate(to)}
                className="pressable w-full px-5 py-4 flex items-center gap-3.5 text-left hover:bg-subtle/60 cursor-pointer"
              >
                <span className={`w-6 h-[4px] rounded-full shrink-0 ${colorClass}`} />
                <div className="flex-1 min-w-0">
                  <div className="text-[15px] font-semibold text-ink leading-snug">{name}</div>
                  <div className="text-[13px] text-ink-muted truncate mt-0.5">{detail}</div>
                </div>
                <span className="text-[12.5px] font-semibold text-ink-muted tabular-nums shrink-0">
                  {rightText}
                </span>
                <ArrowRight className="w-4 h-4 text-ink-subtle shrink-0" />
              </button>
            ))}
          </div>
        </section>

        {/* Right Column: Family Station & Mobile Capture */}
        <div className="md:col-span-5 space-y-5">
          {/* Family Profiles Card */}
          <section className="surface-card rounded-[20px] p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-[15.5px] font-bold tracking-[-0.015em] text-ink">
                Familia
              </h2>
              <span className="text-[12px] font-semibold text-ink-muted tabular-nums">
                {profiles.length || 7} activos
              </span>
            </div>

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

            {user?.role === 'ADMIN' && (
              <Button
                type="button"
                variant="secondary"
                onClick={() => navigate('/admin')}
                className="w-full justify-between"
              >
                <span className="flex items-center gap-2">
                  <Shield className="w-4 h-4 text-sig-cobalt" />
                  <span>Administrar perfiles y ajustes</span>
                </span>
                <ArrowRight className="w-4 h-4 text-ink-subtle" />
              </Button>
            )}
          </section>

          {/* Private Camera Capture Card */}
          <section className="surface-card rounded-[20px] p-5 space-y-4">
            <div>
              <h2 className="text-[15.5px] font-bold tracking-[-0.015em] text-ink">
                Captura móvil
              </h2>
              <p className="text-[13px] text-ink-muted mt-1 leading-relaxed">
                Comprime fotos en tu teléfono (~200 KB) antes de guardarlas en tu servidor.
              </p>
            </div>

            {lastUpload ? (
              <button
                type="button"
                onClick={() => setCameraSheetOpen(true)}
                className="pressable relative overflow-hidden rounded-xl border border-line bg-subtle h-32 w-full cursor-pointer"
              >
                <img
                  src={lastUpload.image.url}
                  alt="Última captura guardada"
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-x-0 bottom-0 px-3 py-2 bg-gradient-to-t from-[#080d24]/90 to-transparent text-left">
                  <span className="text-[11.5px] font-semibold text-white tabular-nums">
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
      </div>

      {/* Camera Sheet */}
      <ResponsiveSheet
        open={cameraSheetOpen}
        onOpenChange={setCameraSheetOpen}
        title="Captura y compresión"
        description="Reduce la foto en tu dispositivo antes de guardarla en /api/media."
      >
        <div className="space-y-4">
          <CameraCaptureButton onCaptured={handlePhotoTest} disabled={uploading} />

          {uploading && (
            <p className="text-[14px] font-medium text-sig-cobalt">
              Subiendo imagen comprimida...
            </p>
          )}

          {uploadError && (
            <div className="p-3 rounded-xl bg-danger-soft text-danger text-[14px] font-medium">
              {uploadError}
            </div>
          )}

          {lastUpload && (
            <div className="rounded-xl border border-line bg-subtle p-3.5 space-y-3">
              <div className="flex items-start gap-2 text-ok text-[13px] font-semibold tabular-nums">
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
