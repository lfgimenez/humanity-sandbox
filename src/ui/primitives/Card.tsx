import React from 'react';
import { cx } from './cx';

export interface CardProps extends React.HTMLAttributes<HTMLElement> {
  as?: 'div' | 'section' | 'article' | 'aside';
  /** Fundo elevado, para blocos dentro de outro cartão. */
  raised?: boolean;
}

export const Card: React.FC<CardProps> = ({ as: Tag = 'div', raised = false, className, ...rest }) => (
  <Tag
    className={cx(
      'rounded-card border border-border',
      raised ? 'bg-raised' : 'bg-surface',
      className
    )}
    {...rest}
  />
);
