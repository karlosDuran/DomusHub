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
    <div className="space-y-4">
      <div className="p-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-sm space-y-4">
        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-blue-100 dark:bg-blue-950 text-blue-700 dark:text-blue-300">
          <Clock className="w-3.5 h-3.5" />
          <span>Próximo en {phase}</span>
        </div>

        <div>
          <h1 className="text-xl font-bold">{title}</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">{description}</p>
        </div>

        <ul className="space-y-2 pt-1">
          {highlights.map((item) => (
            <li
              key={item}
              className="flex items-start gap-2.5 text-sm text-slate-700 dark:text-slate-300"
            >
              <span className="w-1.5 h-1.5 rounded-full bg-blue-500 mt-2 shrink-0" />
              <span>{item}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
