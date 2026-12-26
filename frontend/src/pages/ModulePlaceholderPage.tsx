import { Clock } from 'lucide-react';

interface ModulePlaceholderPageProps {
  title: string;
  phase: string;
  description: string;
  highlights: string[];
}

export function ModulePlaceholderPage({
  title,
  phase,
  description,
  highlights
}: ModulePlaceholderPageProps) {
  return (
    <div className="max-w-2xl space-y-5">
      <div>
        <h1 className="text-[26px] sm:text-[30px] font-semibold tracking-[-0.03em] text-ink">
          {title}
        </h1>
        <p className="text-[15px] text-ink-muted mt-1">{description}</p>
      </div>

      <div className="surface-card p-5 sm:p-6 rounded-2xl space-y-4">
        <div className="inline-flex items-center gap-2 text-[13px] font-semibold text-ink-muted">
          <Clock className="w-4 h-4 text-ink" />
          <span>Disponible en {phase}</span>
        </div>

        <ul className="space-y-2.5">
          {highlights.map((item) => (
            <li
              key={item}
              className="flex items-start gap-2.5 text-[14px] text-ink leading-relaxed"
            >
              <span className="w-1.5 h-1.5 rounded-full bg-ink-subtle mt-2 shrink-0" />
              <span>{item}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
