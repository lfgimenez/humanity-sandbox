import React, { useMemo } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { SCORE_PILLAR_META } from '../../../engine/scoring';
import type { ScorePillarKey, SimulationEvent } from '../../../engine/types';
import type { YearScorePoint } from '../../narrative/reportInsights';
import type { PyramidRow, RegimeSpan } from '../../narrative/reportPeople';
import { CHART } from '../../theme/chartColors';
import { SERIES_DASHES } from '../../theme/chartPalette';
import { downsampleRows } from '../../utils/downsample';
import { classifyEvent } from '../../utils/eventMarks';
import { formatNum } from '../../utils/format';

const TOOLTIP_STYLE: React.CSSProperties = {
  fontSize: '11px',
  backgroundColor: CHART.surface,
  borderColor: CHART.border,
  color: CHART.ink,
  borderRadius: '8px',
};

const PILLAR_COLORS: Record<ScorePillarKey, string> = {
  wellbeing: CHART.blue,
  prosperity: CHART.orange,
  equity: CHART.green,
  institutions: CHART.pink,
  environment: CHART.sky,
  demography: CHART.vermilion,
};

const PILLAR_KEYS = Object.keys(SCORE_PILLAR_META) as ScorePillarKey[];

/** R10: nota de cada pilar ano a ano. */
export const PillarLinesChart: React.FC<{ series: YearScorePoint[] }> = ({ series }) => {
  const rows = useMemo(() => {
    const flat = series.slice(1).map((p) => ({ year: p.year, ...p.pillars }));
    return downsampleRows(flat, PILLAR_KEYS);
  }, [series]);
  if (rows.length < 2) return <p className="m-0 text-muted">Poucos anos para desenhar.</p>;
  return (
    <div className="h-64 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={rows} margin={{ top: 8, right: 16, left: 4, bottom: 2 }}>
          <CartesianGrid stroke={CHART.border} strokeDasharray="3 3" />
          <XAxis dataKey="year" stroke={CHART.muted} fontSize={11} />
          <YAxis domain={[0, 10]} ticks={[0, 2, 4, 6, 8, 10]} stroke={CHART.muted} fontSize={11} width={28} />
          <Tooltip
            contentStyle={TOOLTIP_STYLE}
            labelFormatter={(y) => `Ano ${y}`}
            formatter={(v: number, key: string) => [formatNum(v, 1), SCORE_PILLAR_META[key as ScorePillarKey]?.labelPt ?? key]}
          />
          <Legend
            wrapperStyle={{ fontSize: 11 }}
            formatter={(key: string) => SCORE_PILLAR_META[key as ScorePillarKey]?.labelPt ?? key}
          />
          {PILLAR_KEYS.map((key, i) => (
            <Line
              key={key}
              type="monotone"
              dataKey={key}
              stroke={PILLAR_COLORS[key]}
              strokeDasharray={SERIES_DASHES[i] || undefined}
              strokeWidth={1.6}
              dot={false}
              isAnimationActive={false}
            />
          ))}
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
};

const Pyramid: React.FC<{ rows: PyramidRow[]; which: 'Start' | 'End'; title: string }> = ({ rows, which, title }) => {
  const max = Math.max(1, ...rows.map((r) => Math.max(-r[`men${which}`], r[`women${which}`])));
  return (
    <div className="min-w-0">
      <h4 className="m-0 mb-1 text-center text-[12px] font-semibold text-ink">{title}</h4>
      <div className="h-56 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={rows} layout="vertical" stackOffset="sign" margin={{ top: 4, right: 8, left: 4, bottom: 2 }}>
            <CartesianGrid stroke={CHART.border} strokeDasharray="3 3" horizontal={false} />
            <XAxis
              type="number"
              domain={[-max, max]}
              stroke={CHART.muted}
              fontSize={11}
              tickFormatter={(v: number) => formatNum(Math.abs(v), 0)}
            />
            <YAxis type="category" dataKey="bandPt" stroke={CHART.muted} fontSize={11} width={44} />
            <Tooltip
              contentStyle={TOOLTIP_STYLE}
              formatter={(v: number, key: string) => [formatNum(Math.abs(v), 0), key.startsWith('men') ? 'Homens' : 'Mulheres']}
              labelFormatter={(band) => `${band} anos`}
            />
            <Bar dataKey={`men${which}`} stackId="p" fill={CHART.blue} isAnimationActive={false} />
            <Bar dataKey={`women${which}`} stackId="p" fill={CHART.orange} isAnimationActive={false} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
};

/** R10: pirâmide etária do Ano 0 e do ano final. Homens à esquerda, mulheres à direita. */
export const AgePyramidChart: React.FC<{ rows: PyramidRow[]; startYear: number; endYear: number }> = ({
  rows,
  startYear,
  endYear,
}) => (
  <div>
    <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
      <Pyramid rows={rows} which="Start" title={`Ano ${startYear}`} />
      <Pyramid rows={rows} which="End" title={`Ano ${endYear}`} />
    </div>
    <p className="m-0 mt-1 text-center text-muted">Homens à esquerda, mulheres à direita. Faixas de 10 anos.</p>
  </div>
);

const REGIME_COLORS = [CHART.blue, CHART.orange, CHART.green, CHART.pink, CHART.sky, CHART.vermilion, CHART.yellow];

/** R10: faixa de regimes ao longo dos anos, com as marcas dos eventos. */
export const RegimeBand: React.FC<{
  spans: RegimeSpan[];
  events: SimulationEvent[];
  startYear: number;
  endYear: number;
}> = ({ spans, events, startYear, endYear }) => {
  const total = Math.max(1, endYear - startYear + 1);
  const ids = [...new Set(spans.map((s) => s.governmentId))];
  const colorOf = (id: string) => REGIME_COLORS[ids.indexOf(id as RegimeSpan['governmentId']) % REGIME_COLORS.length]!;
  const marks = useMemo(
    () =>
      events
        .filter((e) => e.year >= startYear && e.year <= endYear)
        .map((e) => ({ e, info: classifyEvent(e) }))
        .filter((m) => m.info && m.info.kind !== 'election'),
    [events, startYear, endYear]
  );
  const left = (year: number) => `${((year - startYear) / total) * 100}%`;
  const toneClass: Record<string, string> = {
    warn: 'bg-warn',
    bad: 'bg-bad',
    muted: 'bg-muted',
    good: 'bg-good',
    accent: 'bg-accent',
  };
  return (
    <div>
      <div className="relative h-5 w-full overflow-hidden rounded-pill" role="img" aria-label="Faixa de regimes">
        {spans.map((s) => (
          <span
            key={`${s.governmentId}-${s.fromYear}`}
            title={`${s.namePt}: Anos ${s.fromYear} a ${s.toYear}`}
            className="absolute top-0 h-full"
            style={{
              left: left(s.fromYear),
              width: `${((s.toYear - s.fromYear + 1) / total) * 100}%`,
              backgroundColor: colorOf(s.governmentId),
            }}
          />
        ))}
      </div>
      <div className="relative mt-1 h-3 w-full" aria-hidden="true">
        {marks.map(({ e, info }, i) => (
          <span
            key={`${e.year}-${i}`}
            title={`${info!.labelPt} no Ano ${e.year}`}
            className={`absolute top-0 h-3 w-0.5 ${toneClass[info!.tone] ?? 'bg-muted'}`}
            style={{ left: left(e.year) }}
          />
        ))}
      </div>
      <div className="mt-1 flex justify-between tabular-nums text-muted">
        <span>Ano {startYear}</span>
        <span>Ano {endYear}</span>
      </div>
      <ul className="m-0 mt-1.5 flex list-none flex-wrap gap-x-3 gap-y-1 p-0">
        {ids.map((id) => (
          <li key={id} className="inline-flex items-center gap-1.5 text-ink">
            <span aria-hidden="true" className="inline-block h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: colorOf(id) }} />
            {spans.find((s) => s.governmentId === id)!.namePt}
          </li>
        ))}
      </ul>
      <p className="m-0 mt-1 text-muted">Traços abaixo da faixa: secas, crises, pandemias, desafios e decretos.</p>
    </div>
  );
};
