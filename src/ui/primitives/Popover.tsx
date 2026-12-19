import React, { useCallback, useEffect, useId, useRef, useState } from 'react';
import { cx } from './cx';

export interface PopoverProps {
  /** Recebe as props que o botão disparador deve espalhar. */
  trigger: (props: {
    ref: React.RefObject<HTMLButtonElement | null>;
    onClick: () => void;
    'aria-expanded': boolean;
    'aria-haspopup': 'dialog';
    'aria-controls': string;
  }) => React.ReactNode;
  children: (close: () => void) => React.ReactNode;
  /** Nome acessível do painel. */
  label: string;
  align?: 'start' | 'end';
  className?: string;
  panelClassName?: string;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}

/** Painel flutuante. Fecha com Esc e com clique fora; devolve o foco ao disparador. */
export const Popover: React.FC<PopoverProps> = ({
  trigger,
  children,
  label,
  align = 'end',
  className,
  panelClassName,
  open: controlledOpen,
  onOpenChange,
}) => {
  const [innerOpen, setInnerOpen] = useState(false);
  const open = controlledOpen ?? innerOpen;
  const setOpen = useCallback(
    (v: boolean) => {
      if (controlledOpen === undefined) setInnerOpen(v);
      onOpenChange?.(v);
    },
    [controlledOpen, onOpenChange]
  );
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelId = useId();

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    const onPointer = (e: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('keydown', onKey, true);
    document.addEventListener('pointerdown', onPointer, true);
    return () => {
      document.removeEventListener('keydown', onKey, true);
      document.removeEventListener('pointerdown', onPointer, true);
    };
  }, [open, setOpen]);

  return (
    <div ref={rootRef} className={cx('relative', className)}>
      {trigger({
        ref: triggerRef,
        onClick: () => setOpen(!open),
        'aria-expanded': open,
        'aria-haspopup': 'dialog',
        'aria-controls': panelId,
      })}
      {open && (
        <div
          id={panelId}
          role="dialog"
          aria-label={label}
          className={cx(
            'absolute top-full z-50 mt-2 rounded-card border border-border bg-surface p-3 text-[13px] text-ink shadow-2xl',
            align === 'end' ? 'right-0' : 'left-0',
            panelClassName
          )}
        >
          {children(() => setOpen(false))}
        </div>
      )}
    </div>
  );
};
