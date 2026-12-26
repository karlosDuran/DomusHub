import React from 'react';
import * as TabsPrimitive from '@radix-ui/react-tabs';
import { motion } from 'motion/react';
import { cn } from '../../utils/cn';

export interface SegmentedOption<T extends string> {
  value: T;
  label: string;
  count?: number;
  icon?: React.ReactNode;
}

interface SegmentedTabsProps<T extends string> {
  value: T;
  onValueChange: (val: T) => void;
  options: SegmentedOption<T>[];
  layoutId: string;
  className?: string;
}

export function SegmentedTabs<T extends string>({
  value,
  onValueChange,
  options,
  layoutId,
  className
}: SegmentedTabsProps<T>) {
  return (
    <TabsPrimitive.Root value={value} onValueChange={(v) => onValueChange(v as T)}>
      <TabsPrimitive.List
        className={cn(
          'relative inline-grid w-full p-1 rounded-xl bg-subtle border border-line',
          className
        )}
        style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}
      >
        {options.map((opt) => {
          const active = opt.value === value;
          return (
            <TabsPrimitive.Trigger
              key={opt.value}
              value={opt.value}
              className={cn(
                'relative z-10 min-h-[42px] px-3 rounded-lg text-[14px] font-semibold flex items-center justify-center gap-2 transition-colors duration-150 cursor-pointer',
                active ? 'text-ink' : 'text-ink-muted hover:text-ink'
              )}
            >
              {active && (
                <motion.span
                  layoutId={layoutId}
                  transition={{ type: 'spring', duration: 0.34, bounce: 0.14 }}
                  className="absolute inset-0 -z-10 rounded-lg bg-elevated border border-line"
                />
              )}
              {opt.icon}
              <span className="truncate">{opt.label}</span>
              {typeof opt.count === 'number' && (
                <span className="tabular-nums text-[12px] text-ink-muted">{opt.count}</span>
              )}
            </TabsPrimitive.Trigger>
          );
        })}
      </TabsPrimitive.List>
    </TabsPrimitive.Root>
  );
}
