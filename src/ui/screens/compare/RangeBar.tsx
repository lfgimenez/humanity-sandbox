import React from 'react';
import { formatNum } from '../../utils/format';

const SCALE_MAX = 10;

function pct(v: number): number {
  return Math.max(0, Math.min(100, (v / SCALE_MAX) * 100));
}

/** Faixa do percentil 10 ao 90, com a mediana em destaque. Escala fixa de 0 a 10. */
export const RangeBar: React.FC<{ min: number; median: number; max: number }> = ({ min, median, max }) => {
  const left = pct(min);
  const width = Math.max(1, pct(max) - pct(min));
  return (
    <div
      role="img"
      aria-label={`Faixa de ${formatNum(min, 2)} a ${formatNum(max, 2)}, mediana ${formatNum(median, 2)}`}
      className="relative h-6 min-w-[124px] sm:min-w-[180px]"
    >
      <span className="absolute inset-x-0 top-1/2 h-px -translate-y-1/2 bg-border" aria-hidden="true" />
      <span
        aria-hidden="true"
        className="absolute top-1/2 h-2.5 -translate-y-1/2 rounded-pill bg-accent opacity-40"
        style={{ left: `${left}%`, width: `${width}%` }}
      />
      <span
        aria-hidden="true"
        className="absolute top-1/2 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-pill border-2 border-surface bg-accent"
        style={{ left: `${pct(median)}%` }}
      />
    </div>
  );
};
