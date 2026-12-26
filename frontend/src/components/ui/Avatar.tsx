import { motion } from 'motion/react';
import { cn } from '../../utils/cn';

type AvatarSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl';

interface AvatarProps {
  initials: string;
  color: string;
  size?: AvatarSize;
  layoutId?: string;
  showDot?: boolean;
  className?: string;
}

const SIZE_MAP: Record<AvatarSize, string> = {
  xs: 'w-7 h-7 text-[11px]',
  sm: 'w-9 h-9 text-[12px]',
  md: 'w-11 h-11 text-[14px]',
  lg: 'w-14 h-14 text-[17px]',
  xl: 'w-[72px] h-[72px] text-[21px]'
};

/**
 * Architectural monogram avatar: blends the member's hue gently into the surface
 * in OKLab (16%) so all 7 family members stay distinct without neon/rainbow clutter.
 */
export function Avatar({
  initials,
  color,
  size = 'md',
  layoutId,
  showDot = false,
  className
}: AvatarProps) {
  const safeColor = color || '#71717a';

  const style: React.CSSProperties = {
    background: `color-mix(in oklab, ${safeColor} 16%, var(--bg-subtle))`,
    borderColor: `color-mix(in oklab, ${safeColor} 30%, var(--border-subtle))`,
    boxShadow: 'inset 0 1px 0 rgba(255, 255, 255, 0.24)'
  };

  const dotStyle: React.CSSProperties = {
    backgroundColor: `color-mix(in oklab, ${safeColor} 78%, var(--text-primary))`
  };

  const content = (
    <>
      <span className="font-semibold tracking-[-0.02em] text-ink select-none">
        {initials}
      </span>
      {showDot && (
        <span
          className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full ring-2 ring-surface"
          style={dotStyle}
        />
      )}
    </>
  );

  const classes = cn(
    'relative inline-flex items-center justify-center rounded-full border shrink-0',
    SIZE_MAP[size],
    className
  );

  if (layoutId) {
    return (
      <motion.div
        layoutId={layoutId}
        transition={{ type: 'spring', duration: 0.42, bounce: 0.14 }}
        className={classes}
        style={style}
      >
        {content}
      </motion.div>
    );
  }

  return (
    <div className={classes} style={style}>
      {content}
    </div>
  );
}
