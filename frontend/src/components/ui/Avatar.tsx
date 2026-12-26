import { motion } from 'motion/react';
import { cn } from '../../utils/cn';

type AvatarSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl';

interface AvatarProps {
  initials: string;
  color: string;
  size?: AvatarSize;
  layoutId?: string;
  showDot?: boolean;
  onShell?: boolean;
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
 * Transit interchange badge avatar: crisp enamel medallion ringed with the member's
 * restrained signal line hue — unified and legible without rainbow stickers.
 */
export function Avatar({
  initials,
  color,
  size = 'md',
  layoutId,
  showDot = false,
  onShell = false,
  className
}: AvatarProps) {
  const safeColor = color || '#3b7bff';

  const style: React.CSSProperties = onShell
    ? {
        background: '#132152',
        borderColor: `color-mix(in oklab, ${safeColor} 70%, #ffffff)`,
        color: '#f8faff'
      }
    : {
        background: `color-mix(in oklab, ${safeColor} 14%, var(--bg-subtle))`,
        borderColor: `color-mix(in oklab, ${safeColor} 52%, var(--border-strong))`
      };

  const dotStyle: React.CSSProperties = {
    backgroundColor: safeColor
  };

  const content = (
    <>
      <span
        className={cn(
          'font-bold tracking-[-0.02em] select-none',
          onShell ? 'text-[#f8faff]' : 'text-ink'
        )}
      >
        {initials}
      </span>
      {showDot && (
        <span
          className={cn(
            'absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full ring-2',
            onShell ? 'ring-[#080d24]' : 'ring-surface'
          )}
          style={dotStyle}
        />
      )}
    </>
  );

  const classes = cn(
    'relative inline-flex items-center justify-center rounded-full border-[2px] shrink-0',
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
