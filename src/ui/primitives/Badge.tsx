import React from 'react';
import { cx } from './cx';

export type BadgeTone = 'neutral' | 'good' | 'warn' | 'bad' | 'accent';

const TONES: Record<BadgeTone, string> = {
  neutral: 'border-border text-muted',
  good: 'border-good text-good',
  warn: 'border-warn text-warn',
  bad: 'border-bad text-bad',
  accent: 'border-accent text-accent',
};

export const Badge: React.FC<React.HTMLAttributes<HTMLSpanElement> & { tone?: BadgeTone }> = ({
  tone = 'neutral',
  className,
  ...rest
}) => (
  <span
    className={cx(
      'inline-flex items-center gap-1 rounded-pill border px-2 py-0.5 text-[11px] font-medium uppercase tracking-[0.06em]',
      TONES[tone],
      className
    )}
    {...rest}
  />
);
