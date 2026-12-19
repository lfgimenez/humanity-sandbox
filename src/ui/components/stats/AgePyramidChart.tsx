import React, { useMemo } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { PersonStaticMeta, PersonYearSnapshot } from '../../../engine/types';
import { formatNum } from '../../utils/format';
import { buildAgePyramidData } from '../../utils/statsHelpers';
import { CHART } from '../../theme/chartColors';

interface AgePyramidChartProps {
  snapshots: PersonYearSnapshot[];
  metaMap: Map<number, PersonStaticMeta>;
  viewYear: number;
}

export const AgePyramidChart: React.FC<AgePyramidChartProps> = ({
  snapshots,
  metaMap,
  viewYear,
}) => {
  const pyramid = useMemo(
    () => buildAgePyramidData(snapshots, metaMap),
    [snapshots, metaMap]
  );

  const maxSide = useMemo(() => {
    let m = 4;
    for (const b of pyramid.bands) {
      if (b.male > m) m = b.male;
      if (b.female > m) m = b.female;
    }
    // Round up to an even number so symmetric X-axis ticks are clean integers
    const raw = Math.ceil(m * 1.15);
    return raw % 2 === 0 ? raw : raw + 1;
  }, [pyramid.bands]);

  const xTicks = useMemo(() => {
    const half = Math.round(maxSide / 2);
    return [-maxSide, -half, 0, half, maxSide];
  }, [maxSide]);

  const maleColor = CHART.blue;
  const femaleColor = CHART.vermilion;

  return (
    <div className="rounded-lg border border-border bg-surface p-3">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-[11px] font-semibold uppercase tracking-wider text-ink">
          Pirâmide Etária — Ano {viewYear} ({pyramid.livingCount} vivos)
        </h3>
        <div className="flex items-center gap-3 text-[13px] text-muted">
          <span className="inline-flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-xs" style={{ backgroundColor: maleColor }} />
            Homens
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-xs" style={{ backgroundColor: femaleColor }} />
            Mulheres
          </span>
        </div>
      </div>

      <div className="mb-2.5 grid grid-cols-4 gap-1.5 text-center tabular-nums text-[13px]">
        <div className="rounded border border-border bg-raised py-1">
          <div className="text-muted">0–14 anos</div>
          <div className="font-semibold text-ink">
            {formatNum(pyramid.childrenPct, 1)}%
          </div>
        </div>
        <div className="rounded border border-border bg-raised py-1">
          <div className="text-muted">15–64 anos</div>
          <div className="font-semibold text-ink">
            {formatNum(pyramid.workingPct, 1)}%
          </div>
        </div>
        <div className="rounded border border-border bg-raised py-1">
          <div className="text-muted">65+ anos</div>
          <div className="font-semibold text-ink">
            {formatNum(pyramid.elderlyPct, 1)}%
          </div>
        </div>
        <div className="rounded border border-border bg-raised py-1">
          <div className="text-muted">Razão dep.</div>
          <div className="font-semibold text-ink">
            {formatNum(pyramid.dependencyRatio, 2)}
          </div>
        </div>
      </div>

      <div className="h-72 w-full tabular-nums">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={pyramid.bands}
            layout="vertical"
            stackOffset="sign"
            margin={{ top: 4, right: 16, left: 6, bottom: 4 }}
          >
            <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.14} />
            <XAxis
              type="number"
              domain={[-maxSide, maxSide]}
              ticks={xTicks}
              tick={{ fontSize: 10 }}
              tickFormatter={(v: number) => `${Math.abs(v)}`}
            />
            <YAxis
              type="category"
              dataKey="band"
              width={44}
              interval={0}
              tick={{ fontSize: 9 }}
            />
            <ReferenceLine x={0} stroke={CHART.muted} />
            <Tooltip
              contentStyle={{
                fontSize: '11px',
                backgroundColor: CHART.surface,
                borderColor: CHART.border,
                color: CHART.ink,
                borderRadius: '8px',
              }}
              formatter={(value: number, name: string) => [
                `${Math.abs(value)} ${Math.abs(value) === 1 ? 'pessoa' : 'pessoas'}`,
                name,
              ]}
            />
            <Bar
              dataKey="maleNeg"
              name="Homens"
              stackId="stack"
              fill={maleColor}
              isAnimationActive={false}
            />
            <Bar
              dataKey="female"
              name="Mulheres"
              stackId="stack"
              fill={femaleColor}
              isAnimationActive={false}
            />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
};
