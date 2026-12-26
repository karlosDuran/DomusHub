import React from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { Drawer } from 'vaul';
import { X } from 'lucide-react';
import { useMediaQuery } from '../../hooks/useMediaQuery';
import { cn } from '../../utils/cn';

interface ResponsiveSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  dismissible?: boolean;
  size?: 'md' | 'lg' | 'xl';
  children: React.ReactNode;
  className?: string;
}

const DIALOG_WIDTH: Record<'md' | 'lg' | 'xl', string> = {
  md: 'w-[min(92vw,31rem)]',
  lg: 'w-[min(92vw,42rem)]',
  xl: 'w-[min(94vw,52rem)]'
};

/**
 * Mobile (< 768px): Vaul native bottom sheet with iOS background scaling & 1:1 drag-to-dismiss.
 * Tablet / Desktop (>= 768px): Centered frosted Radix Dialog with layout-based centering (no transform conflict).
 */
export function ResponsiveSheet({
  open,
  onOpenChange,
  title,
  description,
  dismissible = true,
  size = 'md',
  children,
  className
}: ResponsiveSheetProps) {
  const isTabletOrDesktop = useMediaQuery('(min-width: 768px)');

  if (isTabletOrDesktop) {
    return (
      <Dialog.Root
        open={open}
        onOpenChange={(next) => {
          if (!dismissible && !next) return;
          onOpenChange(next);
        }}
      >
        <Dialog.Portal>
          <Dialog.Overlay
            className="radix-dialog-scrim fixed inset-0 z-50 backdrop-blur-[4px]"
            style={{ backgroundColor: 'var(--scrim)' }}
          />
          <Dialog.Content
            onEscapeKeyDown={(e) => {
              if (!dismissible) e.preventDefault();
            }}
            onPointerDownOutside={(e) => {
              if (!dismissible) e.preventDefault();
            }}
            className={cn(
              'radix-dialog-content fixed inset-0 z-50 m-auto h-fit max-h-[86dvh] rounded-2xl bg-elevated border border-line flex flex-col overflow-hidden focus:outline-none',
              DIALOG_WIDTH[size],
              className
            )}
            style={{ boxShadow: 'var(--shadow-popover)' }}
          >
            <div className="flex items-start justify-between gap-3 px-6 pt-5 pb-4 border-b border-line shrink-0">
              <div className="min-w-0">
                <Dialog.Title className="text-[17px] font-semibold tracking-[-0.015em] text-ink">
                  {title}
                </Dialog.Title>
                {description && (
                  <Dialog.Description className="text-[13px] text-ink-muted mt-0.5">
                    {description}
                  </Dialog.Description>
                )}
              </div>
              {dismissible && (
                <Dialog.Close asChild>
                  <button
                    type="button"
                    aria-label="Cerrar"
                    className="pressable w-9 h-9 -mr-1.5 -mt-0.5 rounded-xl flex items-center justify-center text-ink-muted hover:bg-subtle hover:text-ink shrink-0 cursor-pointer"
                  >
                    <X className="w-[18px] h-[18px]" />
                  </button>
                </Dialog.Close>
              )}
            </div>
            <div className="flex-1 min-h-0 px-6 py-5 overflow-y-auto overscroll-contain">{children}</div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    );
  }

  return (
    <Drawer.Root
      open={open}
      onOpenChange={(next) => {
        if (!dismissible && !next) return;
        onOpenChange(next);
      }}
      dismissible={dismissible}
      shouldScaleBackground
    >
      <Drawer.Portal>
        <Drawer.Overlay
          className="fixed inset-0 z-50 backdrop-blur-[2px]"
          style={{ backgroundColor: 'var(--scrim)' }}
        />
        <Drawer.Content
          className={cn(
            'fixed inset-x-0 bottom-0 z-50 max-h-[90dvh] rounded-t-[22px] bg-elevated border-t border-line flex flex-col focus:outline-none',
            className
          )}
          style={{ boxShadow: 'var(--shadow-popover)' }}
        >
          <div className="pt-3 pb-1 flex justify-center shrink-0">
            <div className="w-9 h-1 rounded-full bg-line-strong" />
          </div>

          <div className="flex items-start justify-between gap-3 px-5 pt-2 pb-3.5 border-b border-line shrink-0">
            <div className="min-w-0">
              <Drawer.Title className="text-[17px] font-semibold tracking-[-0.015em] text-ink">
                {title}
              </Drawer.Title>
              {description && (
                <Drawer.Description className="text-[13px] text-ink-muted mt-0.5">
                  {description}
                </Drawer.Description>
              )}
            </div>
            {dismissible && (
              <button
                type="button"
                onClick={() => onOpenChange(false)}
                aria-label="Cerrar"
                className="pressable w-9 h-9 -mr-1 -mt-0.5 rounded-xl flex items-center justify-center text-ink-muted hover:bg-subtle hover:text-ink shrink-0 cursor-pointer"
              >
                <X className="w-[18px] h-[18px]" />
              </button>
            )}
          </div>

          <div
            className="flex-1 min-h-0 px-5 pt-4 overflow-y-auto overscroll-contain"
            style={{ paddingBottom: 'calc(1.25rem + env(safe-area-inset-bottom, 0px))' }}
          >
            {children}
          </div>
        </Drawer.Content>
      </Drawer.Portal>
    </Drawer.Root>
  );
}
