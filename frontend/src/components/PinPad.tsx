import { useEffect, useState } from 'react';
import { Delete } from 'lucide-react';

interface PinPadProps {
  onComplete: (pin: string) => Promise<void> | void;
  disabled?: boolean;
  error?: string | null;
  resetSignal?: number;
}

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'del'];

export function PinPad({ onComplete, disabled = false, error, resetSignal = 0 }: PinPadProps) {
  const [digits, setDigits] = useState('');
  const [shaking, setShaking] = useState(false);

  useEffect(() => {
    setDigits('');
  }, [resetSignal]);

  useEffect(() => {
    if (error) {
      setShaking(true);
      setDigits('');
      const t = setTimeout(() => setShaking(false), 380);
      return () => clearTimeout(t);
    }
  }, [error]);

  const pushDigit = (d: string) => {
    if (disabled || digits.length >= 4) return;
    const next = digits + d;
    setDigits(next);
    if (next.length === 4) {
      Promise.resolve(onComplete(next));
    }
  };

  const popDigit = () => {
    if (disabled || digits.length === 0) return;
    setDigits((prev) => prev.slice(0, -1));
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (disabled) return;
      if (e.key >= '0' && e.key <= '9') {
        e.preventDefault();
        pushDigit(e.key);
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        popDigit();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  return (
    <div className="w-full max-w-[296px] mx-auto select-none">
      {/* PIN dots */}
      <div className={`flex items-center justify-center gap-4 mb-6 ${shaking ? 'animate-shake' : ''}`}>
        {[0, 1, 2, 3].map((i) => {
          const filled = i < digits.length;
          return (
            <div
              key={i}
              className={`w-4 h-4 rounded-full transition-all duration-150 ${
                filled
                  ? 'bg-blue-600 dark:bg-blue-400 scale-110'
                  : 'border-2 border-slate-300 dark:border-slate-600 bg-transparent'
              }`}
            />
          );
        })}
      </div>

      {error && (
        <p className="text-center text-sm font-medium text-red-600 dark:text-red-400 mb-4 px-2">
          {error}
        </p>
      )}

      {/* Numeric grid */}
      <div className="grid grid-cols-3 gap-3">
        {KEYS.map((key, idx) => {
          if (key === '') {
            return <div key={idx} className="min-h-[60px]" />;
          }
          if (key === 'del') {
            return (
              <button
                key={idx}
                type="button"
                disabled={disabled || digits.length === 0}
                onClick={popDigit}
                aria-label="Borrar dígito"
                className="min-h-[60px] rounded-2xl flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800 active:scale-95 transition disabled:opacity-30"
              >
                <Delete className="w-6 h-6" />
              </button>
            );
          }
          return (
            <button
              key={idx}
              type="button"
              disabled={disabled}
              onClick={() => pushDigit(key)}
              className="min-h-[60px] rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm text-2xl font-semibold text-slate-900 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 active:scale-95 active:bg-blue-50 dark:active:bg-blue-950/60 transition disabled:opacity-40"
            >
              {key}
            </button>
          );
        })}
      </div>
    </div>
  );
}
