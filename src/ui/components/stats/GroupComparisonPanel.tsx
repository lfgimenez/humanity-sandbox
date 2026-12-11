import React, { useEffect, useMemo, useState } from 'react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type {
  PersonStaticMeta,
  PersonYearSnapshot,
  SimulationEvent,
  YearMetrics,
} from '../../../engine/types';
import { formatNum } from '../../utils/format';
import {
  countGroupSamples,
  extractChartMilestones,
  extractGroupKeys,
  getGroupValueFromMetrics,
  GROUP_DIMENSION_LABELS,
  type GroupDimension,
  type MilestoneFilterMode,
} from '../../utils/statsHelpers';

interface GroupComparisonPanelProps {
  metrics: YearMetrics[];
  events: SimulationEvent[];
  currentSnapshots: PersonYearSnapshot[];
  personsMetaMap: Map<number, PersonStaticMeta>;
  viewYear: number;
  colorblind: boolean;
  milestoneMode?: MilestoneFilterMode;
  onSeekYear: (year: number) => void;
}

const STANDARD_GROUP_COLORS = [
  '#38bdf8',
  '#10b981',
  '#f59e0b',
  '#f472b6',
  '#a78bfa',
  '#fb7185',
  '#2dd4bf',
  '#f97316',
];

const CB_GROUP_COLORS = [
  '#0072B2',
  '#E69F00',
  '#009E73',
  '#CC79A7',
  '#56B4E9',
  '#D55E00',
  '#F0E442',
  '#999999',
];

export const GroupComparisonPanel: React.FC<GroupComparisonPanelProps> = ({
  metrics,
  events,
  currentSnapshots,
  personsMetaMap,
  viewYear,
  colorblind,
  milestoneMode = 'major',
  onSeekYear,
}) => {
  const [dimension, setDimension] = useState<GroupDimension>('religion');
  const groupKeys = useMemo(() => extractGroupKeys(metrics, dimension), [metrics, dimension]);
  const [enabledKeys, setEnabledKeys] = useState<string[]>([]);

  useEffect(() => {
    setEnabledKeys(groupKeys.slice(0, 6).map((g) => g.key));
  }, [dimension, groupKeys]);

  const toggleKey = (key: string) => {
    setEnabledKeys((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
  };

  const palette = colorblind ? CB_GROUP_COLORS : STANDARD_GROUP_COLORS;
  const milestones = useMemo(
    () => extractChartMilestones(events, milestoneMode),
    [events, milestoneMode]
  );

  const sampleCounts = useMemo(
    () => countGroupSamples(currentSnapshots, personsMetaMap, dimension),
    [currentSnapshots, personsMetaMap, dimension]
  );

  const { chartData, yDomain } = useMemo(() => {
    let minVal = 100;
    let maxVal = 0;

    const rows = metrics.map((m) => {
      const row: Record<string, number | null> = { year: m.year };
      for (const g of groupKeys) {
        if (enabledKeys.includes(g.key)) {
          const val = getGroupValueFromMetrics(m, dimension, g.key);
          row[g.key] = val;
          if (val !== null) {
            if (val < minVal) minVal = val;
            if (val > maxVal) maxVal = val;
          }
        }
      }
      return row;
    });

    if (minVal > maxVal) {
      return { chartData: rows, yDomain: [0, 100] as [number, number] };
    }
    const low = Math.max(0, Math.floor((minVal - 6) / 5) * 5);
    const high = Math.min(100, Math.ceil((maxVal + 6) / 5) * 5);
    return {
      chartData: rows,
      yDomain: [low, Math.max(low + 10, high)] as [number, number],
    };
  }, [metrics, groupKeys, enabledKeys, dimension]);

  const firstMetrics = metrics[0] ?? null;
  const currentMetrics = metrics[viewYear] ?? metrics[metrics.length - 1] ?? null;

  return (
    <div className="space-y-3 text-xs">
      {/* Dimension selector */}
      <div className="rounded-lg border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-950/40">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
            Felicidade Média por Grupo (0–100 pts)
          </span>
          <div className="flex flex-wrap gap-1">
            {(Object.keys(GROUP_DIMENSION_LABELS) as GroupDimension[]).map((dim) => (
              <button
                key={dim}
                type="button"
                aria-pressed={dimension === dim}
                onClick={() => setDimension(dim)}
                className={`rounded px-2 py-0.5 text-[11px] font-medium transition ${
                  dimension === dim
                    ? 'bg-sky-600 text-white'
                    : 'border border-slate-300 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800'
                }`}
              >
                {GROUP_DIMENSION_LABELS[dim]}
              </button>
            ))}
          </div>
        </div>

        {/* Toggleable group chips (serve as the single interactive legend) */}
        <div className="mb-2.5 flex flex-wrap gap-1.5">
          {groupKeys.map((g, idx) => {
            const active = enabledKeys.includes(g.key);
            const color = palette[idx % palette.length]!;
            const n = sampleCounts[g.key] ?? 0;
            return (
              <button
                key={g.key}
                type="button"
                aria-pressed={active}
                onClick={() => toggleKey(g.key)}
                className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] transition ${
                  active
                    ? 'border-slate-400 bg-slate-100 font-semibold text-slate-900 dark:border-slate-600 dark:bg-slate-800 dark:text-white'
                    : 'border-slate-200 text-slate-500 opacity-60 dark:border-slate-800'
                }`}
              >
                <span className="h-2 w-2 rounded-full" style={{ backgroundColor: color }} />
                <span>{g.label}</span>
                <span className="text-[10px] font-normal text-slate-500 dark:text-slate-400">
                  ({n})
                </span>
              </button>
            );
          })}
        </div>

        <div className="h-60 w-full tabular-nums">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart
              data={chartData}
              onClick={(s: { activeLabel?: string | number } | null) => {
                if (s?.activeLabel !== undefined) {
                  const y = Number(s.activeLabel);
                  if (Number.isFinite(y)) onSeekYear(y);
                }
              }}
              margin={{ top: 8, right: 16, left: 4, bottom: 2 }}
            >
              <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.15} />
              <XAxis
                dataKey="year"
                type="number"
                domain={[0, 'dataMax']}
                allowDecimals={false}
                tick={{ fontSize: 10 }}
              />
              <YAxis domain={yDomain} width={36} tick={{ fontSize: 10 }} />
              <Tooltip
                contentStyle={{
                  fontSize: '11px',
                  backgroundColor: '#0f172a',
                  borderColor: '#334155',
                  color: '#f8fafc',
                  borderRadius: '8px',
                }}
                labelFormatter={(label) => `Ano ${label}`}
                formatter={(value: number, name: string) => [`${formatNum(value, 1)} pts`, name]}
              />
              {milestones.map((m) => (
                <ReferenceLine
                  key={`grp-${m.year}`}
                  x={m.year}
                  stroke={m.color}
                  strokeDasharray="2 2"
                  strokeOpacity={0.4}
                />
              ))}
              <ReferenceLine x={viewYear} stroke="#f59e0b" strokeWidth={1.5} />
              {groupKeys.map((g, idx) =>
                enabledKeys.includes(g.key) ? (
                  <Line
                    key={g.key}
                    type="monotone"
                    dataKey={g.key}
                    name={g.label}
                    stroke={palette[idx % palette.length]!}
                    dot={false}
                    connectNulls
                    strokeWidth={2}
                    isAnimationActive={false}
                  />
                ) : null
              )}
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Summary table Year 0 vs View Year with sample size (n) */}
      {firstMetrics && currentMetrics && (
        <div className="rounded-lg border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-950/40">
          <h4 className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">
            Comparativo Ano 0 → Ano {currentMetrics.year}
          </h4>
          <table className="w-full text-left tabular-nums text-[11px]">
            <thead>
              <tr className="border-b border-slate-200 text-slate-600 dark:border-slate-800 dark:text-slate-400">
                <th className="py-1 font-medium">Grupo</th>
                <th className="py-1 text-right font-medium">n</th>
                <th className="py-1 text-right font-medium">Ano 0</th>
                <th className="py-1 text-right font-medium">Ano {currentMetrics.year}</th>
                <th className="py-1 text-right font-medium">Δ</th>
              </tr>
            </thead>
            <tbody>
              {groupKeys.map((g) => {
                const n = sampleCounts[g.key] ?? 0;
                const v0 = getGroupValueFromMetrics(firstMetrics, dimension, g.key);
                const vc = n > 0 ? getGroupValueFromMetrics(currentMetrics, dimension, g.key) : null;
                const diff = v0 !== null && vc !== null ? vc - v0 : null;
                return (
                  <tr
                    key={g.key}
                    className={`border-b border-slate-100 last:border-0 dark:border-slate-900 ${
                      n === 0 ? 'opacity-55' : ''
                    }`}
                  >
                    <td className="py-1 font-medium text-slate-800 dark:text-slate-200">
                      {g.label}
                    </td>
                    <td className="py-1 text-right text-slate-500 dark:text-slate-400">{n}</td>
                    <td className="py-1 text-right text-slate-600 dark:text-slate-400">
                      {v0 !== null ? formatNum(v0, 1) : '—'}
                    </td>
                    <td className="py-1 text-right font-semibold text-slate-900 dark:text-white">
                      {vc !== null ? formatNum(vc, 1) : '—'}
                    </td>
                    <td
                      className={`py-1 text-right font-semibold ${
                        diff === null
                          ? 'text-slate-400'
                          : diff >= 0
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-rose-600 dark:text-rose-400'
                      }`}
                    >
                      {diff === null
                        ? '—'
                        : diff >= 0
                          ? `+${formatNum(diff, 1)}`
                          : formatNum(diff, 1)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
