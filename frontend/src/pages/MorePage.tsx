import { useNavigate } from 'react-router-dom';
import {
  Bot,
  Calendar,
  ChevronRight,
  Phone,
  Shield,
  UtensilsCrossed,
  Zap
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export function MorePage() {
  const { user } = useAuth();
  const navigate = useNavigate();

  const items = [
    ...(user?.role === 'ADMIN'
      ? [
          {
            title: 'Administración Familiar y Ajustes',
            subtitle: 'Editar los 7 perfiles, PINs, horarios y modelos de IA',
            icon: Shield,
            color: 'bg-blue-600',
            badge: 'Activo',
            to: '/admin'
          }
        ]
      : []),
    {
      title: 'Servicios Fijos y Monitor CFE',
      subtitle: 'Recibos mensuales/bimestrales y semáforo DAC Yucatán',
      icon: Zap,
      color: 'bg-amber-500',
      badge: 'Fase 5',
      to: null
    },
    {
      title: 'Directorio de Casa',
      subtitle: 'Gas, agua, técnicos y garantías (con modo offline)',
      icon: Phone,
      color: 'bg-emerald-600',
      badge: 'Fase 5',
      to: null
    },
    {
      title: 'Calendario Familiar',
      subtitle: 'Horarios fijos, salidas y espacios libres de los 7',
      icon: Calendar,
      color: 'bg-sky-600',
      badge: 'Fase 6',
      to: null
    },
    {
      title: 'Menú Semanal y Recetario',
      subtitle: 'Planeación semanal conectada a la Lista de Compras',
      icon: UtensilsCrossed,
      color: 'bg-orange-500',
      badge: 'Fase 6',
      to: null
    },
    {
      title: 'Agente IA Familiar',
      subtitle: 'Asistente conectado a tu RTX 3060 con confirmación segura',
      icon: Bot,
      color: 'bg-violet-600',
      badge: 'Fase 7',
      to: null
    }
  ];

  return (
    <div className="space-y-3">
      {items.map((item) => {
        const Icon = item.icon;
        const clickable = Boolean(item.to);
        return (
          <button
            key={item.title}
            type="button"
            disabled={!clickable}
            onClick={() => item.to && navigate(item.to)}
            className={`w-full p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-sm flex items-center gap-3.5 text-left transition ${
              clickable
                ? 'hover:border-blue-400 active:scale-[0.99]'
                : 'opacity-70 cursor-default'
            }`}
          >
            <div className={`w-11 h-11 rounded-2xl ${item.color} text-white flex items-center justify-center shrink-0`}>
              <Icon className="w-5 h-5" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="font-semibold text-sm truncate">{item.title}</div>
              <div className="text-xs text-slate-500 dark:text-slate-400 line-clamp-1">
                {item.subtitle}
              </div>
            </div>
            <span
              className={`px-2.5 py-1 rounded-full text-[11px] font-semibold shrink-0 ${
                clickable
                  ? 'bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
              }`}
            >
              {item.badge}
            </span>
            {clickable && <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />}
          </button>
        );
      })}
    </div>
  );
}
