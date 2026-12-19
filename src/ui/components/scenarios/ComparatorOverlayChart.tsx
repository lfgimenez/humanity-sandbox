import React from 'react';
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { CHART } from '../../theme/chartColors';
import { formatNum, formatUsdShort } from '../../utils/format';

export const OverlayChart: React.FC<{
  title: string;
  data: Array<Record<string, number | null>>;
  keyA: string;
  keyB: string;
  colorA: string;
  colorB: string;
  syncYear: number;
  domain?: [number, number];
}> = ({ title, data, keyA, keyB, colorA, colorB, syncYear, domain }) => (
  <div className="rounded-xl border border-border bg-surface p-2.5">
    <h4 className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-muted">
      {title}
    </h4>
    <div className="h-36 w-full tabular-nums">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 4, right: 10, left: -12, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.15} />
          <XAxis dataKey="year" tick={{ fontSize: 10 }} />
          <YAxis domain={domain} tick={{ fontSize: 10 }} tickFormatter={formatAxisTick} />
          <Tooltip
            formatter={(v: unknown) => (typeof v === 'number' ? formatNum(v, Math.abs(v) < 10 ? 2 : 1) : String(v))}
            labelFormatter={(label: unknown) => `Ano ${String(label)}`}
            contentStyle={{
              fontSize: '11px',
              backgroundColor: CHART.surface,
              borderColor: CHART.border,
              color: CHART.ink,
              borderRadius: '8px',
            }}
          />
          <Legend wrapperStyle={{ fontSize: '10px' }} />
          <ReferenceLine x={syncYear} stroke={CHART.vermilion} strokeDasharray="2 2" />
          <Line type="monotone" dataKey={keyA} name="Cenário A" stroke={colorA} dot={false} strokeWidth={2} isAnimationActive={false} />
          <Line type="monotone" dataKey={keyB} name="Cenário B" stroke={colorB} dot={false} strokeWidth={2} isAnimationActive={false} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  </div>
);

/** Número do eixo em pt-BR: milhares abreviados, frações com duas casas. */
function formatAxisTick(v: number): string {
  if (Math.abs(v) >= 10) return formatUsdShort(v);
  return formatNum(v, Number.isInteger(v) ? 0 : 2);
}
