import { X } from 'lucide-react';
import React, { useRef } from 'react';
import { useAccessibleModal } from '../hooks/useAccessibleModal';
import { Button } from './Button';
import { cx } from './cx';

export type ModalSize = 'md' | 'lg' | '2xl' | '3xl' | '4xl' | '5xl' | '7xl';

const SIZES: Record<ModalSize, string> = {
  md: 'sm:max-w-md',
  lg: 'sm:max-w-lg',
  '2xl': 'sm:max-w-2xl',
  '3xl': 'sm:max-w-3xl',
  '4xl': 'sm:max-w-4xl',
  '5xl': 'sm:max-w-5xl',
  '7xl': 'sm:max-w-7xl',
};

export interface ModalProps {
  open: boolean;
  onClose: () => void;
  /** Id do elemento que dá o nome ao diálogo (o título). */
  labelledBy: string;
  size?: ModalSize;
  /** Altura fixa de 92vh, para conteúdo que rola por dentro. */
  tall?: boolean;
  className?: string;
  children: React.ReactNode;
}

/**
 * Classes de altura do card. Com `tall`, a altura é fixa (92% da tela) para o corpo rolar
 * por dentro; sem `tall`, o card cresce até 90% da tela. As duas regras não podem conviver:
 * `sm:h-auto` junto de `sm:h-[92vh]` deixava o card do tamanho do conteúdo, cortado e sem rolagem.
 */
export function modalHeightClasses(tall: boolean): string {
  return tall ? 'h-full sm:h-[92vh]' : 'h-full sm:h-auto sm:max-h-[90vh]';
}

/**
 * Casca única dos diálogos. Cuida de fundo, foco preso, Esc e restauração do foco.
 * No celular ocupa a tela toda (D-08).
 */
export const Modal: React.FC<ModalProps> = ({
  open,
  onClose,
  labelledBy,
  size = '2xl',
  tall = false,
  className,
  children,
}) => {
  const ref = useRef<HTMLDivElement>(null);
  useAccessibleModal(open, ref, onClose);
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-stretch justify-center overflow-y-auto bg-black/60 backdrop-blur-xs sm:items-center sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby={labelledBy}
      data-modal-open="true"
    >
      <div
        ref={ref}
        tabIndex={-1}
        className={cx(
          'flex w-full flex-col overflow-hidden border-border bg-surface text-ink shadow-2xl focus:outline-none',
          'sm:rounded-card sm:border',
          modalHeightClasses(tall),
          SIZES[size],
          className
        )}
      >
        {children}
      </div>
    </div>
  );
};

export const ModalHeader: React.FC<{
  id: string;
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  icon?: React.ReactNode;
  onClose: () => void;
  closeLabel?: string;
  actions?: React.ReactNode;
}> = ({ id, title, subtitle, icon, onClose, closeLabel = 'Fechar', actions }) => (
  <div className="flex items-center justify-between gap-3 border-b border-border px-5 py-3">
    <div className="flex min-w-0 items-center gap-2">
      {icon}
      <div className="min-w-0">
        <h2 id={id} className="text-[15px] font-semibold text-ink">
          {title}
        </h2>
        {subtitle && <p className="text-[13px] text-muted">{subtitle}</p>}
      </div>
    </div>
    <div className="flex shrink-0 items-center gap-1">
      {actions}
      <Button variant="ghost" size="md" iconOnly onClick={onClose} aria-label={closeLabel}>
        <X className="h-4 w-4" />
      </Button>
    </div>
  </div>
);
