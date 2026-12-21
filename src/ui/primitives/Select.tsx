import React from 'react';
import { cx } from './cx';

export interface SelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  size?: never;
  touch?: boolean;
}

/** Seleção nativa com o visual dos tokens. Mantém o teclado e o leitor de tela do navegador. */
export const Select = React.forwardRef<HTMLSelectElement, SelectProps>(function Select(
  { className, touch = false, ...rest },
  ref
) {
  return (
    <select
      ref={ref}
      className={cx(
        'rounded-control border border-control bg-surface px-2 text-[13px] text-ink',
        touch ? 'min-h-11' : 'min-h-9',
        className
      )}
      {...rest}
    />
  );
});
