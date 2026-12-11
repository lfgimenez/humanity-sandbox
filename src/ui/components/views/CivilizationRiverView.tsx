import React, { useMemo, useState } from 'react';
import type { SimulationEvent, YearMetrics } from '../../../engine/types';
import { RELIGION_COLORS_CB, RELIGION_COLORS_STANDARD } from '../../utils/colors';
import { formatNum, formatUsd } from '../../utils/format';

interface CivilizationRiverViewProps {
  metrics: YearMetrics[];
  events: SimulationEvent[];
  viewYear: number;
  maxYear: number;
  darkTheme: boolean;
  colorblind: boolean;
  compact?: boolean;
  onSeekYear: (year: number) => void;
}

type RiverDimension = 'income' | 'religion' | 'politics';

interface RiverSeriesMeta {
  key: string;
  label: string;
  color: string;
}

function normalizePercentages(vals: number[]): number[] {
  const sum = vals.reduce((s, v) => s + v, 0);
  if (sum <= 0) return vals.map((_, i) => (i === 0 ? 100 : 0));
  return vals.map((v) => (v / sum) * 100);
}

export const CivilizationRiverView: React.FC<CivilizationRiverViewProps> = ({
  metrics,
  events,
  viewYear,
  maxYear,
  darkTheme,
  colorblind,
  compact = false,
  onSeekYear,
}) => {
  const [dimension, setDimension] = useState<RiverDimension>('income');
  const [hoverYear, setHoverYear] = useState<number | null>(null);

  const seriesMeta: RiverSeriesMeta[] = useMemo(() => {
    if (dimension === 'income') {
      return colorblind
        ? [
            { key: 'high', label: 'Renda Alta', color: '#009E73' },
            { key: 'middle', label: 'Renda Média', color: '#56B4E9' },
            { key: 'moderate', label: 'Pob. Moderada', color: '#E69F00' },
            { key: 'extreme', label: 'Pob. Extrema', color: '#D55E00' },
          ]
        : [
            { key: 'high', label: 'Renda Alta', color: '#10b981' },
            { key: 'middle', label: 'Renda Média', color: '#38bdf8' },
            { key: 'moderate', label: 'Pob. Moderada', color: '#f59e0b' },
            { key: 'extreme', label: 'Pob. Extrema', color: '#ef4444' },
          ];
    }
    if (dimension === 'religion') {
      const pal = colorblind ? RELIGION_COLORS_CB : RELIGION_COLORS_STANDARD;
      return [
        { key: 'cristianismo', label: 'Cristianismo', color: pal.cristianismo },
        { key: 'islamismo', label: 'Islamismo', color: pal.islamismo },
        { key: 'hinduísmo', label: 'Hinduísmo', color: pal['hinduísmo'] },
        { key: 'budismo', label: 'Budismo', color: pal.budismo },
        { key: 'sem religião', label: 'Sem religião', color: pal['sem religião'] },
        { key: 'outras', label: 'Outras', color: pal.outras },
      ];
    }
    return [
      { key: 'left', label: 'Esquerda', color: '#f43f5e' },
      { key: 'cleft', label: 'Centro-Esq.', color: '#fb923c' },
      { key: 'center', label: 'Centro', color: '#94a3b8' },
      { key: 'cright', label: 'Centro-Dir.', color: '#38bdf8' },
      { key: 'right', label: 'Direita', color: '#6366f1' },
    ];
  }, [dimension, colorblind]);

  // Sample down cleanly to <= 180 points for smooth 1000y SVG rendering
  const sampledPoints = useMemo(() => {
    if (metrics.length === 0) return [];
    const stride = Math.max(1, Math.floor(metrics.length / 160));
    const pts: Array<{ year: number; shares: number[]; pop: number }> = [];
    for (let i = 0; i < metrics.length; i += stride) {
      const m = metrics[i]!;
      let raw: number[];
      if (dimension === 'income') {
        raw = [
          m.povertyCounts.high,
          m.povertyCounts.middle,
          m.povertyCounts.moderate,
          m.povertyCounts.extreme,
        ];
      } else if (dimension === 'religion') {
        raw = [
          m.religionCounts.cristianismo,
          m.religionCounts.islamismo,
          m.religionCounts['hinduísmo'],
          m.religionCounts.budismo,
          m.religionCounts['sem religião'],
          m.religionCounts.outras,
        ];
      } else {
        raw = [
          m.politicalSpectrum.shares.left,
          m.politicalSpectrum.shares.centerLeft,
          m.politicalSpectrum.shares.center,
          m.politicalSpectrum.shares.centerRight,
          m.politicalSpectrum.shares.right,
        ];
      }
      pts.push({ year: m.year, shares: normalizePercentages(raw), pop: m.population });
    }
    const last = metrics[metrics.length - 1]!;
    if (pts[pts.length - 1]?.year !== last.year) {
      let raw: number[];
      if (dimension === 'income') {
        raw = [
          last.povertyCounts.high,
          last.povertyCounts.middle,
          last.povertyCounts.moderate,
          last.povertyCounts.extreme,
        ];
      } else if (dimension === 'religion') {
        raw = [
          last.religionCounts.cristianismo,
          last.religionCounts.islamismo,
          last.religionCounts['hinduísmo'],
          last.religionCounts.budismo,
          last.religionCounts['sem religião'],
          last.religionCounts.outras,
        ];
      } else {
        raw = [
          last.politicalSpectrum.shares.left,
          last.politicalSpectrum.shares.centerLeft,
          last.politicalSpectrum.shares.center,
          last.politicalSpectrum.shares.centerRight,
          last.politicalSpectrum.shares.right,
        ];
      }
      pts.push({ year: last.year, shares: normalizePercentages(raw), pop: last.population });
    }
    return pts;
  }, [metrics, dimension]);

  const milestones = useMemo(() => {
    const minGap = Math.max(4, Math.ceil(maxYear * 0.11));
    const raw: Array<{ year: number; label: string; color: string }> = [];
    const seenYears = new Set<number>();
    for (const ev of events) {
      if (ev.year === 0 || ev.year > maxYear) continue;
      if (
        ev.type === 'regime_change' ||
        ev.type === 'global_event' ||
        ev.type === 'civilization_end'
      ) {
        if (seenYears.has(ev.year)) continue;
        seenYears.add(ev.year);
        raw.push({
          year: ev.year,
          label:
            ev.type === 'regime_change'
              ? `Ano ${ev.year} · Ruptura`
              : ev.type === 'civilization_end'
                ? `Ano ${ev.year} · Colapso`
                : `Ano ${ev.year} · Evento`,
          color: ev.type === 'regime_change' ? '#f43f5e' : '#a855f7',
        });
      }
    }
    const spaced: typeof raw = [];
    for (const m of raw) {
      const prev = spaced[spaced.length - 1];
      if (!prev || m.year - prev.year >= minGap) {
        spaced.push(m);
      }
      if (spaced.length >= 6) break;
    }
    return spaced;
  }, [events, maxYear]);

  // Social Mobility / Structural Shift Comparison (Sankey-style from baseline window -> viewYear)
  const sankeyData = useMemo(() => {
    const cur = metrics[viewYear] ?? metrics[metrics.length - 1];
    if (!cur) return null;
    const startIdx = Math.max(0, viewYear - 50);
    const prev = metrics[startIdx] ?? metrics[0]!;
    const sumCur = Math.max(
      1,
      cur.povertyCounts.high +
        cur.povertyCounts.middle +
        cur.povertyCounts.moderate +
        cur.povertyCounts.extreme
    );
    const sumPrev = Math.max(
      1,
      prev.povertyCounts.high +
        prev.povertyCounts.middle +
        prev.povertyCounts.moderate +
        prev.povertyCounts.extreme
    );

    const bands = [
      {
        key: 'high',
        label: 'Renda Alta',
        color: colorblind ? '#009E73' : '#10b981',
        fromPct: Math.round((prev.povertyCounts.high / sumPrev) * 100),
        toPct: Math.round((cur.povertyCounts.high / sumCur) * 100),
      },
      {
        key: 'middle',
        label: 'Renda Média',
        color: colorblind ? '#56B4E9' : '#38bdf8',
        fromPct: Math.round((prev.povertyCounts.middle / sumPrev) * 100),
        toPct: Math.round((cur.povertyCounts.middle / sumCur) * 100),
      },
      {
        key: 'moderate',
        label: 'Pob. Moderada',
        color: colorblind ? '#E69F00' : '#f59e0b',
        fromPct: Math.round((prev.povertyCounts.moderate / sumPrev) * 100),
        toPct: Math.round((cur.povertyCounts.moderate / sumCur) * 100),
      },
      {
        key: 'extreme',
        label: 'Pob. Extrema',
        color: colorblind ? '#D55E00' : '#ef4444',
        fromPct: Math.round((prev.povertyCounts.extreme / sumPrev) * 100),
        toPct: Math.round((cur.povertyCounts.extreme / sumCur) * 100),
      },
    ];
    return { fromYear: prev.year, toYear: cur.year, bands };
  }, [metrics, viewYear, colorblind]);

  // Decade Summaries up to viewYear
  const decadeCards = useMemo(() => {
    const out: Array<{
      startYear: number;
      endYear: number;
      headlinePt: string;
      deltaPop: number;
      deltaGdpPct: number;
      deltaLegPp: number;
    }> = [];
    const capYear = Math.min(viewYear, metrics.length - 1);
    for (let end = Math.max(10, Math.floor(capYear / 10) * 10); end >= 10; end -= 10) {
      if (end > capYear && capYear >= 10) continue;
      const effectiveEnd = Math.min(end, capYear);
      const start = Math.max(0, effectiveEnd - 10);
      const mStart = metrics[start];
      const mEnd = metrics[effectiveEnd];
      if (!mStart || !mEnd || effectiveEnd === start) continue;

      const majEv = events.find(
        (e) =>
          e.year > start &&
          e.year <= effectiveEnd &&
          (e.type === 'regime_change' || e.type === 'global_event' || e.type === 'election')
      );
      const headlinePt = majEv
        ? majEv.descriptionPt.slice(0, 74)
        : mEnd.population >= mStart.population
          ? 'Estabilidade institucional com crescimento demográfico gradual.'
          : 'Estabilidade institucional com retração ou envelhecimento demográfico.';

      const deltaPop = mEnd.population - mStart.population;
      const deltaGdpPct =
        mStart.gdpPerCapita > 0
          ? ((mEnd.gdpPerCapita - mStart.gdpPerCapita) / mStart.gdpPerCapita) * 100
          : 0;
      const deltaLegPp = (mEnd.legitimacy - mStart.legitimacy) * 100;

      out.push({
        startYear: start,
        endYear: effectiveEnd,
        headlinePt,
        deltaPop,
        deltaGdpPct,
        deltaLegPp,
      });
      if (out.length >= 12) break;
    }
    return out;
  }, [metrics, events, viewYear]);

  const svgW = 860;
  const svgH = 215;
  const padL = 36;
  const padR = 16;
  const padT = 26;
  const padB = 22;
  const plotW = svgW - padL - padR;
  const plotH = svgH - padT - padB;
  const maxAxisYear = Math.max(1, maxYear);

  const areaPaths = useMemo(() => {
    if (sampledPoints.length < 2) return [];
    const nSeries = seriesMeta.length;
    const paths: Array<{ meta: RiverSeriesMeta; d: string }> = [];

    for (let s = 0; s < nSeries; s++) {
      const topCoords: Array<[number, number]> = [];
      const botCoords: Array<[number, number]> = [];

      for (const pt of sampledPoints) {
        let lower = 0;
        for (let k = 0; k < s; k++) lower += pt.shares[k] ?? 0;
        const upper = lower + (pt.shares[s] ?? 0);
        const x = padL + (pt.year / maxAxisYear) * plotW;
        const yBot = padT + (1 - lower / 100) * plotH;
        const yTop = padT + (1 - upper / 100) * plotH;
        topCoords.push([x, yTop]);
        botCoords.push([x, yBot]);
      }

      const dTop = topCoords
        .map(([x, y], i) => `${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`)
        .join(' ');
      const dBot = [...botCoords]
        .reverse()
        .map(([x, y]) => `L ${x.toFixed(1)} ${y.toFixed(1)}`)
        .join(' ');
      paths.push({ meta: seriesMeta[s]!, d: `${dTop} ${dBot} Z` });
    }
    return paths;
  }, [sampledPoints, seriesMeta, maxAxisYear, plotW, plotH]);

  const inspectedYear = hoverYear ?? viewYear;
  const inspectedMetric = metrics[Math.min(inspectedYear, metrics.length - 1)] ?? null;
  const cursorX = padL + (Math.min(viewYear, maxAxisYear) / maxAxisYear) * plotW;

  const handleSvgInteraction = (e: React.MouseEvent<SVGSVGElement>, seek: boolean) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const relX = ((e.clientX - rect.left) / Math.max(1, rect.width)) * svgW;
    const t = Math.max(0, Math.min(1, (relX - padL) / Math.max(1, plotW)));
    const targetYear = Math.round(t * maxAxisYear);
    if (seek) onSeekYear(Math.min(maxYear, targetYear));
    else setHoverYear(Math.min(maxYear, targetYear));
  };

  return (
    <div className="flex h-full min-h-[260px] flex-col gap-2.5 overflow-y-auto bg-slate-100/70 p-2.5 text-xs dark:bg-slate-950/75">
      {/* Top: Civilization River Streamgraph */}
      <div className="rounded-xl border border-slate-200 bg-white p-2.5 dark:border-slate-800 dark:bg-slate-900">
        <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-800 dark:text-slate-100">
              Rio da Civilização — Linha do Tempo Histórica (0 → {maxYear}a)
            </h3>
          </div>
          <div className="flex flex-wrap items-center gap-1">
            {(
              [
                ['income', 'Por Renda'],
                ['religion', 'Por Religião'],
                ['politics', 'Espectro Político'],
              ] as Array<[RiverDimension, string]>
            ).map(([k, lbl]) => (
              <button
                key={k}
                type="button"
                onClick={() => setDimension(k)}
                className={`rounded px-2 py-0.5 text-[10px] font-semibold transition ${
                  dimension === k
                    ? 'bg-sky-600 text-white'
                    : 'border border-slate-300 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800'
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>
        </div>

        {/* Legend pills */}
        <div className="mb-1.5 flex flex-wrap items-center gap-3 text-[10px]">
          {seriesMeta.map((s) => (
            <span key={s.key} className="inline-flex items-center gap-1 text-slate-600 dark:text-slate-300">
              <span className="h-2 w-2 rounded-full" style={{ backgroundColor: s.color }} />
              {s.label}
            </span>
          ))}
          {inspectedMetric && (
            <span className="ml-auto tabular-nums font-semibold text-sky-600 dark:text-sky-300">
              Ano {inspectedMetric.year}: {inspectedMetric.population} hab · {formatUsd(inspectedMetric.gdpPerCapita)}/hab
            </span>
          )}
        </div>

        <svg
          viewBox={`0 0 ${svgW} ${svgH}`}
          onClick={(e) => handleSvgInteraction(e, true)}
          onMouseMove={(e) => handleSvgInteraction(e, false)}
          onMouseLeave={() => setHoverYear(null)}
          className="h-44 w-full cursor-crosshair select-none"
          role="img"
          aria-label="Gráfico de área empilhada da evolução histórica"
        >
          {/* Y-axis ticks */}
          {[0, 50, 100].map((pct) => {
            const y = padT + (1 - pct / 100) * plotH;
            return (
              <g key={pct}>
                <line
                  x1={padL}
                  y1={y}
                  x2={svgW - padR}
                  y2={y}
                  stroke={darkTheme ? 'rgba(148,163,184,0.12)' : 'rgba(15,23,42,0.1)'}
                  strokeDasharray="3 3"
                />
                <text
                  x={padL - 5}
                  y={y + 3}
                  textAnchor="end"
                  fontSize="9"
                  fill={darkTheme ? '#64748b' : '#64748b'}
                >
                  {pct}%
                </text>
              </g>
            );
          })}

          {sampledPoints.length < 2 ? (
            <text
              x={svgW / 2}
              y={svgH / 2}
              textAnchor="middle"
              fontSize="11"
              fill={darkTheme ? '#94a3b8' : '#64748b'}
            >
              Avance alguns anos para formar o Rio do Tempo histórico.
            </text>
          ) : (
            areaPaths.map((p) => (
              <path key={p.meta.key} d={p.d} fill={p.meta.color} fillOpacity="0.82" />
            ))
          )}

          {/* Milestone vertical flags */}
          {milestones.map((ms) => {
            const mx = padL + (Math.min(ms.year, maxAxisYear) / maxAxisYear) * plotW;
            return (
              <g key={ms.year}>
                <line
                  x1={mx}
                  y1={padT - 6}
                  x2={mx}
                  y2={padT + plotH}
                  stroke={ms.color}
                  strokeWidth="1"
                  strokeDasharray="3 2"
                  strokeOpacity="0.85"
                />
                <text
                  x={mx}
                  y={padT - 10}
                  textAnchor="middle"
                  fontSize="8.5"
                  fontWeight="600"
                  fill={ms.color}
                >
                  {ms.label}
                </text>
              </g>
            );
          })}

          {/* Playhead line for current viewYear */}
          <line
            x1={cursorX}
            y1={padT - 4}
            x2={cursorX}
            y2={padT + plotH + 2}
            stroke="#22d3ee"
            strokeWidth="2"
          />
          <circle cx={cursorX} cy={padT + 2} r="3.5" fill="#22d3ee" />

          {/* X-axis labels */}
          <text x={padL} y={svgH - 5} fontSize="9" fill="#64748b">
            Ano 0
          </text>
          <text x={padL + plotW / 2} y={svgH - 5} textAnchor="middle" fontSize="9" fill="#64748b">
            Ano {Math.round(maxAxisYear / 2)}
          </text>
          <text x={svgW - padR} y={svgH - 5} textAnchor="end" fontSize="9" fill="#64748b">
            Ano {maxAxisYear}
          </text>
        </svg>
      </div>

      {/* Bottom: Social Mobility Comparison & Decade Summaries */}
      {!compact && (
        <div className="grid min-h-0 flex-1 grid-cols-1 gap-2.5 lg:grid-cols-2">
          {/* Left: Sankey Structural Shift */}
          <div className="rounded-xl border border-slate-200 bg-white p-2.5 dark:border-slate-800 dark:bg-slate-900">
            <div className="mb-2 flex items-center justify-between">
              <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
                Estrutura & Mobilidade de Renda
              </h4>
              {sankeyData && (
                <span className="tabular-nums text-[10px] text-slate-500">
                  Ano {sankeyData.fromYear} → Ano {sankeyData.toYear}
                </span>
              )}
            </div>
            {sankeyData && (
              <div className="space-y-2 tabular-nums">
                {sankeyData.bands.map((b) => {
                  const delta = b.toPct - b.fromPct;
                  return (
                    <div key={b.key} className="space-y-0.5 text-[11px]">
                      <div className="flex items-center justify-between">
                        <span className="inline-flex items-center gap-1.5 font-medium text-slate-700 dark:text-slate-200">
                          <span className="h-2.5 w-2.5 rounded-xs" style={{ backgroundColor: b.color }} />
                          {b.label}
                        </span>
                        <span>
                          <span className="text-slate-500">{b.fromPct}% →</span>{' '}
                          <strong className="text-slate-900 dark:text-white">{b.toPct}%</strong>{' '}
                          <span
                            className={`text-[10px] font-semibold ${
                              delta === 0
                                ? 'text-slate-400'
                                : (b.key === 'high' || b.key === 'middle') === (delta > 0)
                                  ? 'text-emerald-600 dark:text-emerald-400'
                                  : 'text-rose-600 dark:text-rose-400'
                            }`}
                          >
                            ({delta > 0 ? `+${delta}` : delta} pp)
                          </span>
                        </span>
                      </div>
                      <div className="flex h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                        <div
                          className="h-full rounded-full transition-all"
                          style={{ width: `${b.toPct}%`, backgroundColor: b.color }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Right: Decade Pulse Cards */}
          <div className="flex flex-col rounded-xl border border-slate-200 bg-white p-2.5 dark:border-slate-800 dark:bg-slate-900">
            <h4 className="mb-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
              Resumo por Décadas (até Ano {viewYear})
            </h4>
            {decadeCards.length === 0 ? (
              <div className="flex flex-1 items-center justify-center text-center text-[11px] text-slate-500">
                Os cartões de década aparecem a partir do Ano 10.
              </div>
            ) : (
              <div className="max-h-40 space-y-1.5 overflow-y-auto pr-1">
                {decadeCards.map((d) => (
                  <button
                    key={d.endYear}
                    type="button"
                    onClick={() => onSeekYear(d.endYear)}
                    className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-left transition hover:border-sky-500/50 dark:border-slate-800 dark:bg-slate-950/50"
                  >
                    <div className="flex items-center justify-between gap-2 tabular-nums">
                      <span className="font-bold text-slate-900 dark:text-white">
                        Anos {d.startYear}–{d.endYear}
                      </span>
                      <span className="text-[10px]">
                        <span className={d.deltaPop >= 0 ? 'text-emerald-500' : 'text-rose-500'}>
                          {d.deltaPop >= 0 ? `+${d.deltaPop}` : d.deltaPop} hab
                        </span>
                        {' · '}
                        <span className={d.deltaGdpPct >= 0 ? 'text-sky-500' : 'text-amber-500'}>
                          {d.deltaGdpPct >= 0 ? `+${formatNum(d.deltaGdpPct, 0)}%` : `${formatNum(d.deltaGdpPct, 0)}%`} PIB
                        </span>
                        {' · '}
                        <span className={d.deltaLegPp >= 0 ? 'text-emerald-500' : 'text-rose-500'}>
                          {d.deltaLegPp >= 0 ? `+${formatNum(d.deltaLegPp, 0)}` : formatNum(d.deltaLegPp, 0)}pp Legit
                        </span>
                      </span>
                    </div>
                    <p className="mt-0.5 truncate text-[10px] text-slate-600 dark:text-slate-400">
                      {d.headlinePt}
                    </p>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
