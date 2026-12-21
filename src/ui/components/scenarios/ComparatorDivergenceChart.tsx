import React, { useMemo } from 'react';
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
import { SCORE_PILLAR_META } from '../../../engine/scoring';
import type { ScorePillarKey } from '../../../engine/types';
import type { ComparatorYearRow } from '../../narrative/comparatorDivergence';
import { CHART } from '../../theme/chartColors';
import { downsampleRows } from '../../utils/downsample';
import { formatNum } from '../../utils/format';

const PILLAR_KEYS = Object.keys(SCORE_PILLAR_META) as ScorePillarKey[];
const PILLAR_COLORS: Record<ScorePillarKey, string> = {
  wellbeing: CHART.blue,
  prosperity: CHART.orange,
  equity: CHART.green,
  institutions: CHART.pink,
  environment: CHART.sky,
  demography: CHART.yellow,
};

/** R13: diferença por pilar (B − A) ao longo do tempo, com a Nota do ano em destaque. */
export const ComparatorDivergenceChart: React.FC<{ rows: readonly ComparatorYearRow[]; divergenceYear: number | null }> = ({
  rows,
  divergenceYear,
}) => {
  const data = useMemo(() => downsampleRows(rows, ['gap', ...PILLAR_KEYS]), [rows]);
  if (data.length < 2) return null;
  return (
    <div className="h-56 w-full tabular-nums" role="img" aria-label="Diferença por pilar, B menos A, ao longo dos anos">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 4, right: 10, left: -12, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.15} />
          <XAxis dataKey="year" tick={{ fontSize: 10 }} />
          <YAxis tick={{ fontSize: 10 }} tickFormatter={(v: number) => formatNum(v, Number.isInteger(v) ? 0 : 1)} />
          <Tooltip
            formatter={(v: unknown) => (typeof v === 'number' ? formatNum(v, 2) : String(v))}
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
          <ReferenceLine y={0} stroke={CHART.muted} />
          {divergenceYear !== null && (
            <ReferenceLine x={divergenceYear} stroke={CHART.vermilion} strokeDasharray="2 2" />
          )}
          <Line
            type="monotone"
            dataKey="gap"
            name="Nota do ano"
            stroke={CHART.ink}
            dot={false}
            strokeWidth={2.5}
            isAnimationActive={false}
          />
          {PILLAR_KEYS.map((k) => (
            <Line
              key={k}
              type="monotone"
              dataKey={k}
              name={SCORE_PILLAR_META[k].labelPt}
              stroke={PILLAR_COLORS[k]}
              dot={false}
              strokeWidth={1.5}
              isAnimationActive={false}
            />
          ))}
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
};
