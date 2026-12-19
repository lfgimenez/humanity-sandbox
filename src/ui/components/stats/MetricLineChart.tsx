import React, { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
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
import { downsampleRows, trailingMean } from '../../utils/downsample';
import { formatNum, formatUsdShort, formatUsdText } from '../../utils/format';
import type { ChartMilestone } from '../../utils/statsHelpers';

export type StatsRow = { year: number } & Record<string, number | null>;

/** Unidade do eixo: decide o formato do eixo e da dica (D-07: unidade única, sempre por formatNum). */
export type MetricUnit = 'num' | 'pct' | 'usd' | 'years' | 'permil' | 'times';

export interface MetricSeriesSpec {
  key: string;
  label: string;
  color: string;
  /** Traço mais fino, para a série secundária. */
  thin?: boolean;
  dashed?: boolean;
}

/** Domínio vertical: fixo ou dinâmico, com piso e teto mínimos. */
export type MetricDomain =
  | { kind: 'fixed'; min: number; max: number; ticks?: number[] }
  | { kind: 'dynamic'; min: number; maxAtLeast: number; step: number; pad?: number; maxCap?: number }
  | { kind: 'auto' };

export interface MetricRefLine {
  y: number;
  color: string;
  dashed?: boolean;
}

export interface MetricChartConfig {
  id: string;
  title: string;
  kind?: 'line' | 'area';
  series: MetricSeriesSpec[];
  unit?: MetricUnit;
  /** Casas decimais do eixo e da dica quando a unidade é `num` ou `times`. */
  digits?: number;
  /** Casas decimais só nos números do eixo, quando diferem da dica. */
  tickDigits?: number;
  domain?: MetricDomain;
  refLines?: MetricRefLine[];
  /** Mostra o alternador Linear | Log. */
  logToggle?: boolean;
  /** Série ruidosa: desenha a média móvel de 10 anos e deixa o valor anual numa linha fina. */
  smooth?: boolean;
  /** Mostra a legenda. Padrão: só com mais de uma série. */
  legend?: boolean;
  yWidth?: number;
}

const TOOLTIP_STYLE: React.CSSProperties = {
  fontSize: '11px',
  backgroundColor: CHART.surface,
  borderColor: CHART.border,
  color: CHART.ink,
  borderRadius: '8px',
};

const CHART_MARGIN = { top: 8, right: 16, left: 4, bottom: 2 };
const MA_SUFFIX = '__ma10';

export function formatTick(unit: MetricUnit, v: number, digits: number): string {
  switch (unit) {
    case 'pct':
      return `${formatNum(v, 0)}%`;
    case 'usd':
      return formatUsdShort(v);
    case 'years':
      return formatNum(v, 0);
    case 'permil':
      return `${formatNum(v, 0)}‰`;
    case 'times':
      return `${formatNum(v, 1)}×`;
    default:
      return formatNum(v, digits);
  }
}

export function formatValue(unit: MetricUnit, v: number, digits: number): string {
  switch (unit) {
    case 'pct':
      return `${formatNum(v, 1)}%`;
    case 'usd':
      return formatUsdText(v);
    case 'years':
      return `${formatNum(v, 1)} anos`;
    case 'permil':
      return `${formatNum(v, 1)}‰`;
    case 'times':
      return `${formatNum(v, 2)}×`;
    default:
      return formatNum(v, digits);
  }
}

/** Teto dinâmico: arredonda para cima, com folga, e nunca fica abaixo do piso de teto. */
export function dynamicMax(dataMax: number, spec: Extract<MetricDomain, { kind: 'dynamic' }>): number {
  const raw = Math.ceil((dataMax + (spec.pad ?? 0)) / spec.step) * spec.step;
  const capped = spec.maxCap !== undefined ? Math.min(spec.maxCap, raw) : raw;
  return Math.max(spec.maxAtLeast, capped);
}

interface MetricLineChartProps {
  config: MetricChartConfig;
  /** Linhas já recortadas pela janela de anos. */
  rows: ReadonlyArray<StatsRow>;
  viewYear: number;
  milestones?: ChartMilestone[];
  onSeekYear: (year: number) => void;
  heightClass: string;
  /** Gráfico pequeno: sem legenda, título menor. */
  compact?: boolean;
}

/** Gráfico de linhas (ou áreas empilhadas) guiado por configuração. Substitui os blocos copiados (D-07). */
export const MetricLineChart: React.FC<MetricLineChartProps> = ({
  config,
  rows,
  viewYear,
  milestones = [],
  onSeekYear,
  heightClass,
  compact = false,
}) => {
  const [logScale, setLogScale] = useState(false);
  const unit = config.unit ?? 'num';
  const digits = config.digits ?? 2;
  const isArea = config.kind === 'area';
  const keys = useMemo(() => config.series.map((s) => s.key), [config.series]);

  const data = useMemo(() => {
    let prepared: Array<Record<string, number | null>> = rows as unknown as Array<Record<string, number | null>>;
    if (config.smooth) {
      const maByKey = keys.map((k) => trailingMean(rows.map((r) => r[k] ?? null), 10));
      prepared = rows.map((r, i) => {
        const row: Record<string, number | null> = { ...r };
        keys.forEach((k, ki) => {
          row[k + MA_SUFFIX] = maByKey[ki]![i] ?? null;
        });
        return row;
      });
    }
    const drawn = config.smooth ? keys.flatMap((k) => [k, k + MA_SUFFIX]) : keys;
    return downsampleRows(prepared, drawn);
  }, [rows, keys, config.smooth]);

  const domain = useMemo((): [number | string, number | string] | undefined => {
    const d = config.domain;
    if (!d || d.kind === 'auto') return undefined;
    if (d.kind === 'fixed') return [d.min, d.max];
    let max = -Infinity;
    for (const r of rows) {
      for (const k of keys) {
        const v = r[k];
        if (typeof v === 'number' && v > max) max = v;
      }
    }
    return [d.min, dynamicMax(Number.isFinite(max) ? max : d.maxAtLeast, d)];
  }, [config.domain, rows, keys]);

  const ticks = config.domain?.kind === 'fixed' ? config.domain.ticks : undefined;
  const log = logScale && config.logToggle;
  const showLegend = config.legend ?? (config.series.length > 1 && !compact);

  const handleClick = (state: { activeLabel?: string | number } | null) => {
    if (state?.activeLabel === undefined) return;
    const y = Number(state.activeLabel);
    if (Number.isFinite(y)) onSeekYear(y);
  };

  const commonAxes = (
    <>
      <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.15} />
      <XAxis dataKey="year" type="number" domain={['dataMin', 'dataMax']} allowDecimals={false} tick={{ fontSize: 10 }} />
      <YAxis
        width={config.yWidth ?? (unit === 'usd' ? 52 : 44)}
        scale={log ? 'log' : 'auto'}
        domain={log ? ['auto', 'auto'] : domain}
        allowDataOverflow={Boolean(log)}
        ticks={log ? undefined : ticks}
        tick={{ fontSize: 10 }}
        tickFormatter={(v: number) => formatTick(unit, v, config.tickDigits ?? digits)}
      />
      <Tooltip
        contentStyle={TOOLTIP_STYLE}
        labelFormatter={(l) => `Ano ${l}`}
        formatter={(v, name) => {
          const label = String(name).replace('(média de 10 anos)', '').trim();
          return typeof v === 'number' ? [formatValue(unit, v, digits), label] : [String(v), label];
        }}
        itemSorter={() => 0}
      />
      {showLegend && <Legend wrapperStyle={{ fontSize: '10px' }} />}
      {config.refLines?.map((l) => (
        <ReferenceLine key={`y-${l.y}`} y={l.y} stroke={l.color} strokeDasharray={l.dashed === false ? undefined : '4 4'} />
      ))}
      {milestones.map((m) => (
        <ReferenceLine key={`m-${m.year}`} x={m.year} stroke={m.color} strokeDasharray="2 2" strokeOpacity={0.4} />
      ))}
      <ReferenceLine x={viewYear} stroke={CHART.now} strokeWidth={1.5} />
    </>
  );

  return (
    <div className="rounded-lg border border-border bg-surface p-3">
      <div className="mb-1.5 flex items-start justify-between gap-2">
        <h3 className={`${compact ? 'text-[10px]' : 'text-[11px]'} font-semibold uppercase tracking-wider text-ink`}>
          {config.title}
        </h3>
        {config.logToggle && (
          <div role="group" aria-label="Escala do eixo" className="flex shrink-0 rounded-control border border-border p-0.5">
            {(['Linear', 'Log'] as const).map((label) => {
              const on = (label === 'Log') === logScale;
              return (
                <button
                  key={label}
                  type="button"
                  aria-pressed={on}
                  onClick={() => setLogScale(label === 'Log')}
                  className={`min-h-6 rounded-[4px] px-2 text-[11px] transition ${
                    on ? 'bg-raised font-semibold text-ink' : 'text-muted hover:text-ink'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>
        )}
      </div>
      <div className={`${heightClass} w-full tabular-nums`}>
        <ResponsiveContainer width="100%" height="100%">
          {isArea ? (
            <AreaChart data={data} onClick={handleClick} margin={CHART_MARGIN}>
              {commonAxes}
              {config.series.map((s) => (
                <Area
                  key={s.key}
                  type="monotone"
                  dataKey={s.key}
                  stackId="1"
                  name={s.label}
                  stroke={s.color}
                  fill={s.color}
                  fillOpacity={0.6}
                  isAnimationActive={false}
                />
              ))}
            </AreaChart>
          ) : (
            <LineChart data={data} onClick={handleClick} margin={CHART_MARGIN}>
              {commonAxes}
              {config.series.map((s) =>
                config.smooth ? (
                  <React.Fragment key={s.key}>
                    <Line
                      type="monotone"
                      dataKey={s.key}
                      name={`${s.label} (ano a ano)`}
                      legendType="none"
                      stroke={s.color}
                      strokeOpacity={0.4}
                      dot={false}
                      strokeWidth={1}
                      isAnimationActive={false}
                      connectNulls={false}
                    />
                    <Line
                      type="monotone"
                      dataKey={s.key + MA_SUFFIX}
                      name={`${s.label} (média de 10 anos)`}
                      stroke={s.color}
                      dot={false}
                      strokeWidth={2}
                      isAnimationActive={false}
                      connectNulls={false}
                    />
                  </React.Fragment>
                ) : (
                  <Line
                    key={s.key}
                    type="monotone"
                    dataKey={s.key}
                    name={s.label}
                    stroke={s.color}
                    strokeDasharray={s.dashed ? '4 3' : undefined}
                    dot={false}
                    strokeWidth={s.thin ? 1.6 : 2}
                    isAnimationActive={false}
                    connectNulls={false}
                  />
                )
              )}
            </LineChart>
          )}
        </ResponsiveContainer>
      </div>
    </div>
  );
};
