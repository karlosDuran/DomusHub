import { useState } from 'react';
import { Calendar, Moon, Phone, RefreshCw, ShoppingCart } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useOffline } from '../context/OfflineContext';

export function SleepScreen() {
  const { retryConnection, setDismissSleepScreen, isOffline } = useOffline();
  const [checking, setChecking] = useState(false);
  const navigate = useNavigate();

  const handleRetry = async () => {
    setChecking(true);
    await retryConnection();
    setChecking(false);
  };

  const openOfflineRoute = (path: string) => {
    setDismissSleepScreen(true);
    navigate(path);
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col items-center justify-center px-6 py-10 safe-top safe-bottom">
      <div className="w-full max-w-md text-center space-y-6">
        <div className="w-20 h-20 mx-auto rounded-3xl bg-indigo-500/15 border border-indigo-400/30 flex items-center justify-center text-indigo-300 shadow-lg shadow-indigo-950/50">
          <Moon className="w-10 h-10" />
        </div>

        <div className="space-y-2">
          <h1 className="text-2xl font-bold tracking-tight">
            {isOffline ? 'Sin conexión a Internet' : 'CasaHub en descanso'}
          </h1>
          <p className="text-slate-400 text-sm leading-relaxed">
            {isOffline
              ? 'No detectamos red en tu celular. Puedes consultar tus vistas guardadas sin señal.'
              : 'El servidor de casa descansa de 10:00 PM a 8:00 AM para ahorrar energía (CFE). Vuelve mañana a las 8:00 AM o consulta tus vistas offline:'}
          </p>
        </div>

        <div className="grid grid-cols-1 gap-3 text-left">
          <button
            type="button"
            onClick={() => openOfflineRoute('/inventario')}
            className="min-h-[52px] px-4 rounded-2xl bg-slate-900 border border-slate-800 hover:border-slate-700 flex items-center gap-3 transition"
          >
            <ShoppingCart className="w-5 h-5 text-emerald-400 shrink-0" />
            <div>
              <div className="font-semibold text-sm">Lista de Compras (Offline)</div>
              <div className="text-xs text-slate-400">Disponible sin señal dentro del súper</div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => openOfflineRoute('/mas')}
            className="min-h-[52px] px-4 rounded-2xl bg-slate-900 border border-slate-800 hover:border-slate-700 flex items-center gap-3 transition"
          >
            <Phone className="w-5 h-5 text-sky-400 shrink-0" />
            <div>
              <div className="font-semibold text-sm">Directorio de Casa (Offline)</div>
              <div className="text-xs text-slate-400">Teléfonos de gas, agua y técnicos</div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => openOfflineRoute('/')}
            className="min-h-[52px] px-4 rounded-2xl bg-slate-900 border border-slate-800 hover:border-slate-700 flex items-center gap-3 transition"
          >
            <Calendar className="w-5 h-5 text-amber-400 shrink-0" />
            <div>
              <div className="font-semibold text-sm">Agenda de Hoy (Offline)</div>
              <div className="text-xs text-slate-400">Última sincronización guardada</div>
            </div>
          </button>
        </div>

        <button
          type="button"
          onClick={handleRetry}
          disabled={checking}
          className="w-full min-h-[48px] rounded-2xl bg-blue-600 hover:bg-blue-500 text-white font-semibold flex items-center justify-center gap-2 transition disabled:opacity-50"
        >
          <RefreshCw className={`w-4 h-4 ${checking ? 'animate-spin' : ''}`} />
          <span>{checking ? 'Verificando servidor...' : 'Reintentar conexión'}</span>
        </button>
      </div>
    </div>
  );
}
