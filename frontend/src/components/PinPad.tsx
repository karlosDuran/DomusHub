import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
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
      const t = setTimeout(() => setShaking(false), 340);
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
    <div className="w-full max-w-[292px] mx-auto select-none">
      {/* PIN station nodes */}
      <div
        className={`flex items-center justify-center gap-4 mb-4 ${shaking ? 'animate-pin-shake' : ''}`}
        aria-label={`${digits.length} de 4 dígitos ingresados`}
      >
        {[0, 1, 2, 3].map((i) => {
          const filled = i < digits.length;
          return (
            <motion.div
              key={i}
              animate={{
                scale: filled ? 1.2 : 1
              }}
              transition={{ type: 'spring', duration: 0.24, bounce: 0.26 }}
              className={`w-3.5 h-3.5 rounded-full transition-colors duration-150 ${
                filled
                  ? 'bg-sig-cobalt shadow-[0_0_0_4px_var(--accent-soft)]'
                  : 'border-[2px] border-line-strong bg-transparent'
              }`}
            />
          );
        })}
      </div>

      {/* Blur-masked status / error */}
      <div className="min-h-[26px] mb-4 flex items-center justify-center">
        <AnimatePresence mode="wait">
          {error ? (
            <motion.p
              key={error}
              initial={{ opacity: 0, filter: 'blur(2px)', y: -2 }}
              animate={{ opacity: 1, filter: 'blur(0px)', y: 0 }}
              exit={{ opacity: 0, filter: 'blur(2px)' }}
              transition={{ duration: 0.18, ease: [0.23, 1, 0.32, 1] }}
              className="text-[13px] font-semibold text-danger text-center px-2"
            >
              {error}
            </motion.p>
          ) : (
            <motion.p
              key="hint"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.15 }}
              className="text-[13px] text-ink-muted text-center"
            >
              Ingresa tu PIN de 4 dígitos
            </motion.p>
          )}
        </AnimatePresence>
      </div>

      {/* Physical enamel keycaps */}
      <div className="grid grid-cols-3 gap-2.5">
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
                className="pressable min-h-[60px] rounded-2xl flex items-center justify-center text-ink-muted hover:bg-subtle hover:text-ink disabled:opacity-25 cursor-pointer"
              >
                <Delete className="w-[22px] h-[22px]" strokeWidth={1.85} />
              </button>
            );
          }
          return (
            <button
              key={idx}
              type="button"
              disabled={disabled}
              onClick={() => pushDigit(key)}
              className="keycap min-h-[60px] rounded-2xl text-[22px] font-semibold tabular-nums text-ink disabled:opacity-40 cursor-pointer"
            >
              {key}
            </button>
          );
        })}
      </div>
    </div>
  );
}
