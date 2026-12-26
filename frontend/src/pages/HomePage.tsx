import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  CheckCircle2,
  CheckSquare,
  Package,
  Receipt,
  Shield,
  Sparkles,
  Wallet
} from 'lucide-react';
import { api, ApiError, StoredImage } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { CameraCaptureButton } from '../components/CameraCaptureButton';
import { CompressedImageResult } from '../utils/compressImage';

export function HomePage() {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [lastUpload, setLastUpload] = useState<{
    image: StoredImage;
    originalKb: number;
    clientCompressedKb: number;
  } | null>(null);

  const greeting = () => {
    const h = new Date().getHours();
    if (h < 12) return 'Buenos días';
    if (h < 19) return 'Buenas tardes';
    return 'Buenas noches';
  };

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
    } catch (err) {
      setUploadError(err instanceof ApiError ? err.message : 'No se pudo subir la imagen.');
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Greeting Banner */}
      <section className="p-5 rounded-3xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white shadow-lg shadow-blue-600/20">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-blue-100 text-xs font-medium uppercase tracking-wider">
              {greeting()}
            </p>
            <h1 className="text-2xl font-bold mt-0.5">Hola, {user?.name}</h1>
            <p className="text-sm text-blue-100/90 mt-1">
              CasaHub activo · Descanso nocturno {user?.sleepStart || '22:00'}–{user?.sleepEnd || '08:00'}
            </p>
          </div>
          <span
            className="w-12 h-12 rounded-2xl flex items-center justify-center text-white font-bold text-base ring-2 ring-white/30 shrink-0"
            style={{ backgroundColor: user?.avatarColor || '#1d4ed8' }}
          >
            {user?.avatarInitials}
          </span>
        </div>
      </section>

      {/* 4 Quick Access Cards */}
      <section className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          { label: 'Tareas', sub: 'Fase 2', icon: CheckSquare, color: 'text-amber-500', to: '/tareas' },
          { label: 'Inventario', sub: 'Fase 3', icon: Package, color: 'text-emerald-500', to: '/inventario' },
          { label: 'Recibos', sub: 'Fase 4', icon: Receipt, color: 'text-blue-500', to: '/gastos' },
          {
            label: user?.role === 'ADMIN' ? 'Admin Familia' : 'Gastos',
            sub: user?.role === 'ADMIN' ? 'Activo ahora' : 'Fase 4',
            icon: user?.role === 'ADMIN' ? Shield : Wallet,
            color: user?.role === 'ADMIN' ? 'text-indigo-500' : 'text-rose-500',
            to: user?.role === 'ADMIN' ? '/admin' : '/gastos'
          }
        ].map(({ label, sub, icon: Icon, color, to }) => (
          <button
            key={label}
            type="button"
            onClick={() => navigate(to)}
            className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-sm text-left hover:border-blue-400 active:scale-[0.98] transition min-h-[96px] flex flex-col justify-between"
          >
            <Icon className={`w-6 h-6 ${color}`} />
            <div>
              <div className="font-semibold text-sm">{label}</div>
              <div className="text-xs text-slate-500 dark:text-slate-400">{sub}</div>
            </div>
          </button>
        ))}
      </section>

      {/* Phase 1 Mobile Camera & Image Pipeline Verification Card */}
      <section className="p-5 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-sm space-y-4">
        <div className="flex items-center gap-2.5">
          <div className="w-10 h-10 rounded-2xl bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center">
            <Sparkles className="w-5 h-5" />
          </div>
          <div>
            <h2 className="font-bold text-base">Prueba de Cámara y Compresión (Fase 1)</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Comprime en tu celular (~200 KB) antes de subir y guarda seguro en /api/media
            </p>
          </div>
        </div>

        <CameraCaptureButton onCaptured={handlePhotoTest} disabled={uploading} />

        {uploading && (
          <p className="text-sm text-blue-600 dark:text-blue-400 font-medium">
            Subiendo foto comprimida al servidor...
          </p>
        )}

        {uploadError && (
          <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300 text-sm">
            {uploadError}
          </div>
        )}

        {lastUpload && (
          <div className="rounded-2xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/60 dark:bg-emerald-950/20 p-3.5 space-y-3">
            <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-300 text-sm font-semibold">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>
                Guardada: {lastUpload.originalKb} KB → {lastUpload.clientCompressedKb} KB (celular) →{' '}
                {Math.round(lastUpload.image.sizeBytes / 1024)} KB (servidor, {lastUpload.image.width}×
                {lastUpload.image.height})
              </span>
            </div>
            <img
              src={lastUpload.image.url}
              alt="Vista previa subida"
              className="w-full max-h-64 object-contain rounded-xl bg-slate-950/5 dark:bg-slate-950"
            />
          </div>
        )}
      </section>
    </div>
  );
}
