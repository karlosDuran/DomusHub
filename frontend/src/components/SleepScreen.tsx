import { useState } from 'react';
import { Calendar, Moon, Phone, RefreshCw, ShoppingCart } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useOffline } from '../context/OfflineContext';
import { Button } from './ui/Button';

export function SleepScreen() {
  const { user } = useAuth();
  const { retryConnection, setDismissSleepScreen, isOffline } = useOffline();
  const [checking, setChecking] = useState(false);
  const navigate = useNavigate();

  const sleepStart = user?.sleepStart || '00:00';
  const sleepEnd = user?.sleepEnd || '08:00';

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
    <div className="min-h-[100dvh] text-ink flex flex-col items-center justify-center px-5 py-10 safe-top safe-bottom">
      <div className="w-full max-w-md space-y-6">
        <div className="text-center space-y-3">
          <div className="surface-card w-16 h-16 mx-auto rounded-2xl flex items-center justify-center text-ink">
            <Moon className="w-7 h-7" strokeWidth={1.8} />
          </div>

          <h1 className="text-[26px] font-semibold tracking-[-0.03em] text-ink">
            {isOffline ? 'Sin conexión a Internet' : 'CasaHub en descanso'}
          </h1>
          <p className="text-[14px] text-ink-muted leading-relaxed">
            {isOffline
              ? 'No detectamos red en tu dispositivo. Puedes consultar tus vistas guardadas sin señal.'
              : `El servidor descansa de ${sleepStart} a ${sleepEnd} hrs para ahorrar energía. Vuelve a las ${sleepEnd} hrs o abre una vista offline:`}
          </p>
        </div>

        <div className="surface-card rounded-2xl divide-y divide-line overflow-hidden">
          {[
            {
              title: 'Lista de Compras (Offline)',
              subtitle: 'Disponible sin señal dentro del súper',
              icon: ShoppingCart,
              path: '/inventario?tab=shopping'
            },
            {
              title: 'Directorio de Casa (Offline)',
              subtitle: 'Teléfonos de gas, agua y técnicos',
              icon: Phone,
              path: '/directorio'
            },
            {
              title: 'Agenda de Hoy (Offline)',
              subtitle: 'Última sincronización guardada',
              icon: Calendar,
              path: '/calendario'
            }
          ].map(({ title, subtitle, icon: Icon, path }) => (
            <button
              key={title}
              type="button"
              onClick={() => openOfflineRoute(path)}
              className="pressable w-full min-h-[60px] px-4 py-3 flex items-center gap-3.5 text-left hover:bg-subtle/70 cursor-pointer"
            >
              <Icon className="w-[18px] h-[18px] text-ink shrink-0" strokeWidth={1.85} />
              <div className="min-w-0">
                <div className="font-semibold text-[14px] text-ink">{title}</div>
                <div className="text-[12.5px] text-ink-muted">{subtitle}</div>
              </div>
            </button>
          ))}
        </div>

        <Button type="button" size="lg" loading={checking} onClick={handleRetry} className="w-full">
          {!checking && <RefreshCw className="w-4 h-4" />}
          <span>{checking ? 'Verificando servidor...' : 'Reintentar conexión'}</span>
        </Button>
      </div>
    </div>
  );
}
