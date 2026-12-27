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

  const sections: {
    title: string;
    items: {
      title: string;
      subtitle: string;
      icon: typeof Zap;
      to?: string;
      badge?: string;
    }[];
  }[] = [
    {
      title: 'Servicios y hogar',
      items: [
        {
          title: 'Servicios Fijos y Monitor CFE',
          subtitle: 'Recibos mensuales/bimestrales y semáforo DAC Yucatán',
          icon: Zap,
          to: '/servicios'
        },
        {
          title: 'Directorio de Casa',
          subtitle: 'Gas, agua, técnicos y garantías disponibles offline',
          icon: Phone,
          to: '/directorio'
        }
      ]
    },
    {
      title: 'Organización familiar',
      items: [
        {
          title: 'Calendario Familiar',
          subtitle: 'Horarios fijos, salidas y espacios libres de los 7',
          icon: Calendar,
          to: '/calendario'
        },
        {
          title: 'Menú Semanal y Recetario',
          subtitle: 'Planeación conectada a la Lista de Compras',
          icon: UtensilsCrossed,
          badge: 'Fase 6'
        },
        {
          title: 'Agente IA Familiar',
          subtitle: 'Consultas reales sobre tu casa con confirmación segura',
          icon: Bot,
          badge: 'Fase 7'
        }
      ]
    }
  ];

  return (
    <div className="space-y-6 max-w-2xl">
      <div>
        <h1 className="text-[26px] sm:text-[30px] font-semibold tracking-[-0.03em] text-ink">
          Más secciones
        </h1>
        <p className="text-[14px] text-ink-muted mt-0.5">
          Herramientas complementarias y administración de CasaHub.
        </p>
      </div>

      {user?.role === 'ADMIN' && (
        <div className="surface-card-interactive rounded-2xl overflow-hidden">
          <button
            type="button"
            onClick={() => navigate('/admin')}
            className="w-full px-4 sm:px-5 py-4 flex items-center gap-3.5 text-left cursor-pointer"
          >
            <div className="w-10 h-10 rounded-xl bg-subtle border border-line text-ink flex items-center justify-center shrink-0">
              <Shield className="w-[18px] h-[18px]" strokeWidth={1.9} />
            </div>
            <div className="flex-1 min-w-0">
              <div className="font-semibold text-[15px] text-ink">
                Administración Familiar y Ajustes
              </div>
              <div className="text-[13px] text-ink-muted truncate">
                Editar los 7 perfiles, PINs, horarios y modelos IA
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-ink-subtle shrink-0" />
          </button>
        </div>
      )}

      {sections.map((section) => (
        <div key={section.title} className="space-y-2">
          <h2 className="text-[13px] font-semibold text-ink-muted px-1">{section.title}</h2>
          <div className="surface-card rounded-2xl divide-y divide-line overflow-hidden">
            {section.items.map(({ title, subtitle, icon: Icon, to, badge }) =>
              to ? (
                <button
                  key={title}
                  type="button"
                  onClick={() => navigate(to)}
                  className="pressable w-full px-4 sm:px-5 py-4 flex items-center gap-3.5 text-left hover:bg-subtle/70 transition-colors cursor-pointer"
                >
                  <div className="w-10 h-10 rounded-xl bg-subtle border border-line flex items-center justify-center text-ink shrink-0">
                    <Icon className="w-[18px] h-[18px]" strokeWidth={1.9} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="font-semibold text-[15px] text-ink truncate">{title}</div>
                    <div className="text-[13px] text-ink-muted line-clamp-1">{subtitle}</div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-ink-subtle shrink-0" />
                </button>
              ) : (
                <div
                  key={title}
                  className="px-4 sm:px-5 py-4 flex items-center gap-3.5 opacity-75"
                >
                  <div className="w-10 h-10 rounded-xl bg-subtle border border-line flex items-center justify-center text-ink-muted shrink-0">
                    <Icon className="w-[18px] h-[18px]" strokeWidth={1.8} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="font-semibold text-[15px] text-ink truncate">{title}</div>
                    <div className="text-[13px] text-ink-muted line-clamp-1">{subtitle}</div>
                  </div>
                  {badge && (
                    <span className="text-[12px] font-medium text-ink-subtle tabular-nums shrink-0">
                      {badge}
                    </span>
                  )}
                </div>
              )
            )}
          </div>
        </div>
      ))}
    </div>
  );
}
