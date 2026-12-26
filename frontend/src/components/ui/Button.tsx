import React from 'react';
import { Loader2 } from 'lucide-react';
import { cn } from '../../utils/cn';

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';
type ButtonSize = 'sm' | 'md' | 'lg' | 'icon';

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    'bg-accent text-accent-fg hover:bg-accent-hover shadow-[inset_0_1px_0_rgba(255,255,255,0.18),0_2px_6px_rgba(0,0,0,0.16)]',
  secondary:
    'bg-surface text-ink border border-line hover:border-line-strong hover:bg-elevated shadow-[inset_0_1px_0_var(--rim-top),0_1px_2px_rgba(0,0,0,0.06)]',
  ghost: 'bg-transparent text-ink-muted hover:bg-subtle hover:text-ink',
  danger: 'bg-danger-soft text-danger border border-danger/25 hover:bg-danger/15'
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: 'min-h-[40px] px-3 text-[13px] rounded-xl gap-1.5',
  md: 'min-h-[44px] px-4 text-[14px] rounded-xl gap-2',
  lg: 'min-h-[48px] px-5 text-[15px] rounded-xl gap-2',
  icon: 'w-11 h-11 rounded-xl p-0'
};

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = 'primary', size = 'md', loading = false, disabled, children, ...props }, ref) => {
    return (
      <button
        ref={ref}
        disabled={disabled || loading}
        className={cn(
          'pressable inline-flex items-center justify-center font-semibold tracking-[-0.01em] disabled:opacity-45 disabled:pointer-events-none cursor-pointer',
          VARIANT_CLASSES[variant],
          SIZE_CLASSES[size],
          className
        )}
        {...props}
      >
        {loading && <Loader2 className="w-4 h-4 animate-spin shrink-0" />}
        {children}
      </button>
    );
  }
);

Button.displayName = 'Button';
