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

interface AgePyramidChartProps {
  snapshots: PersonYearSnapshot[];
  metaMap: Map<number, PersonStaticMeta>;
  viewYear: number;
  colorblind: boolean;
}

export const AgePyramidChart: React.FC<AgePyramidChartProps> = ({
  snapshots,
  metaMap,
  viewYear,
  colorblind,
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

  const maleColor = colorblind ? '#0072B2' : '#38bdf8';
  const femaleColor = colorblind ? '#D55E00' : '#f472b6';

  return (
    <div className="rounded-lg border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-950/40">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-[11px] font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-200">
          Pirâmide Etária — Ano {viewYear} ({pyramid.livingCount} vivos)
        </h3>
        <div className="flex items-center gap-3 text-[11px] text-slate-600 dark:text-slate-300">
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

      <div className="mb-2.5 grid grid-cols-4 gap-1.5 text-center tabular-nums text-[10px]">
        <div className="rounded border border-slate-200 bg-slate-50 py-1 dark:border-slate-800 dark:bg-slate-900">
          <div className="text-slate-600 dark:text-slate-400">0–14 anos</div>
          <div className="font-semibold text-slate-900 dark:text-slate-100">
            {formatNum(pyramid.childrenPct, 1)}%
          </div>
        </div>
        <div className="rounded border border-slate-200 bg-slate-50 py-1 dark:border-slate-800 dark:bg-slate-900">
          <div className="text-slate-600 dark:text-slate-400">15–64 anos</div>
          <div className="font-semibold text-slate-900 dark:text-slate-100">
            {formatNum(pyramid.workingPct, 1)}%
          </div>
        </div>
        <div className="rounded border border-slate-200 bg-slate-50 py-1 dark:border-slate-800 dark:bg-slate-900">
          <div className="text-slate-600 dark:text-slate-400">65+ anos</div>
          <div className="font-semibold text-slate-900 dark:text-slate-100">
            {formatNum(pyramid.elderlyPct, 1)}%
          </div>
        </div>
        <div className="rounded border border-slate-200 bg-slate-50 py-1 dark:border-slate-800 dark:bg-slate-900">
          <div className="text-slate-600 dark:text-slate-400">Razão dep.</div>
          <div className="font-semibold text-slate-900 dark:text-slate-100">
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
            <ReferenceLine x={0} stroke="#64748b" />
            <Tooltip
              contentStyle={{
                fontSize: '11px',
                backgroundColor: '#0f172a',
                borderColor: '#334155',
                color: '#f8fafc',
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
