import React from 'react';
import { cx } from './cx';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';
export type ButtonSize = 'md' | 'touch';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  /** Botão só com ícone: exige aria-label. Fica quadrado. */
  iconOnly?: boolean;
}

const VARIANTS: Record<ButtonVariant, string> = {
  primary: 'bg-accent text-on-accent border-transparent hover:brightness-110',
  secondary:
    'bg-surface text-ink border-control hover:bg-raised aria-pressed:border-accent aria-pressed:bg-accent/10 aria-pressed:text-accent',
  ghost: 'bg-transparent text-muted border-transparent hover:bg-raised hover:text-ink',
  danger: 'bg-surface text-bad border-bad hover:bg-raised',
};

const SIZES: Record<ButtonSize, string> = {
  md: 'min-h-9 text-[13px]',
  touch: 'min-h-11 text-[13px]',
};

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'secondary', size = 'md', iconOnly = false, className, type = 'button', ...rest },
  ref
) {
  return (
    <button
      ref={ref}
      type={type}
      className={cx(
        'inline-flex items-center justify-center gap-1.5 rounded-control border font-medium transition',
        'disabled:cursor-not-allowed disabled:opacity-50',
        VARIANTS[variant],
        SIZES[size],
        iconOnly ? (size === 'touch' ? 'w-11' : 'w-9') : 'px-3',
        className
      )}
      {...rest}
    />
  );
});
