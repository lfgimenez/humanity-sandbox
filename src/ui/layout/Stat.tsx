import React from 'react';
import { fixedKey } from '../utils/format';

export type StatTone = 'good' | 'bad' | 'muted';

const TONE: Record<StatTone, string> = {
  good: 'text-good',
  bad: 'text-bad',
  muted: 'text-muted',
};

/** Minigráfico de 48×20 px. Só mostra o formato da série, sem eixo. */
const Sparkline: React.FC<{ series: number[] }> = ({ series }) => {
  if (series.length < 2) return <div className="hidden h-5 w-12 @[165px]:block" aria-hidden="true" />;
  let min = Infinity;
  let max = -Infinity;
  for (const v of series) {
    if (v < min) min = v;
    if (v > max) max = v;
  }
  const span = max - min || 1;
  const w = 64;
  const h = 20;
  const pts = series
    .map((v, i) => {
      const x = (i / (series.length - 1)) * w;
      const y = h - 2 - ((v - min) / span) * (h - 4);
      return `${fixedKey(x, 1)},${fixedKey(y, 1)}`;
    })
    .join(' ');
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="hidden h-5 w-12 shrink-0 @[165px]:block" aria-hidden="true" focusable="false">
      <polyline points={pts} fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" className="text-muted" />
    </svg>
  );
};

export interface StatProps {
  label: string;
  value: string;
  unit?: string;
  /** Texto da variação: "+7 em 10 anos". */
  delta: string;
  deltaTone: StatTone;
  series: number[];
  /** Explicação em uma frase, para o leitor de tela e a dica do mouse. */
  title: string;
  className?: string;
}

/** Indicador da faixa superior: rótulo, valor em Plex Mono, variação em 10 anos e minigráfico. */
export const Stat: React.FC<StatProps> = ({ label, value, unit, delta, deltaTone, series, title, className }) => (
  <div
    role="group"
    aria-label={`${label}: ${value}${unit ? ` ${unit}` : ''}, ${delta}`}
    title={title}
    className={`@container min-w-0 flex-col gap-1 bg-surface px-3 py-3 xl:px-4 ${className ?? 'flex'}`}
  >
    <span className="label truncate text-muted">{label}</span>
    <div className="flex items-baseline gap-1">
      <span className="num whitespace-nowrap text-[20px] font-medium leading-6 text-ink">{value}</span>
      {unit && <span className="truncate text-[12px] text-muted">{unit}</span>}
    </div>
    <div className="flex items-center justify-between gap-2">
      <span className={`tabular-nums whitespace-nowrap text-[12px] ${TONE[deltaTone]}`}>{delta}</span>
      <Sparkline series={series} />
    </div>
  </div>
);
