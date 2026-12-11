import React, { useMemo, useState } from 'react';
import type {
  ActiveChallengeState,
  CityState,
  DistrictId,
  GlobalEventType,
  OpinionLeaderSummary,
  PersonStaticMeta,
  PersonYearSnapshot,
  SimulationEvent,
  YearMetrics,
} from '../../../engine/types';
import type { MapColorMode } from '../../utils/colors';
import { formatNum, formatUsd } from '../../utils/format';
import {
  computeDistrictSummaries,
  computeIncomeColorContext,
  computeInterDistrictFlows,
  selectHighlightedAgents,
} from './viewDataHelpers';

interface LivingHubsViewProps {
  city: CityState | null;
  snapshots: PersonYearSnapshot[];
  personsMetaMap: Map<number, PersonStaticMeta>;
  events: SimulationEvent[];
  currentMetrics: YearMetrics | null;
  selectedPersonId: number | null;
  pinnedIds: number[];
  isPlaying: boolean;
  darkTheme: boolean;
  colorMode: MapColorMode;
  colorblind: boolean;
  viewYear: number;
  activeChallenges?: ActiveChallengeState[];
  activeRulerPersonId?: number | null;
  activeEventTypes?: GlobalEventType[];
  opinionLeaders?: OpinionLeaderSummary[];
  compact?: boolean;
  onSelectPerson: (personId: number) => void;
}

const HUB_COORDS: Record<DistrictId, { x: number; y: number }> = {
  agricultural: { x: 185, y: 295 },
  industrial: { x: 255, y: 120 },
  center: { x: 475, y: 205 },
  popular: { x: 695, y: 125 },
  institutional: { x: 475, y: 395 },
  upscale: { x: 725, y: 315 },
};

function describeDonutArc(
  cx: number,
  cy: number,
  rOuter: number,
  rInner: number,
  startAngle: number,
  endAngle: number
): string {
  const span = Math.min(Math.PI * 1.999, Math.max(0.02, endAngle - startAngle));
  const e = startAngle + span;
  const large = span > Math.PI ? 1 : 0;
  const x0 = cx + Math.cos(startAngle) * rOuter;
  const y0 = cy + Math.sin(startAngle) * rOuter;
  const x1 = cx + Math.cos(e) * rOuter;
  const y1 = cy + Math.sin(e) * rOuter;
  const x2 = cx + Math.cos(e) * rInner;
  const y2 = cy + Math.sin(e) * rInner;
  const x3 = cx + Math.cos(startAngle) * rInner;
  const y3 = cy + Math.sin(startAngle) * rInner;
  return `M ${x0} ${y0} A ${rOuter} ${rOuter} 0 ${large} 1 ${x1} ${y1} L ${x2} ${y2} A ${rInner} ${rInner} 0 ${large} 0 ${x3} ${y3} Z`;
}

export const LivingHubsView: React.FC<LivingHubsViewProps> = ({
  city,
  snapshots,
  personsMetaMap,
  events,
  selectedPersonId,
  pinnedIds,
  isPlaying,
  darkTheme,
  colorMode,
  colorblind,
  viewYear,
  activeRulerPersonId = null,
  activeEventTypes = [],
  opinionLeaders = [],
  compact = false,
  onSelectPerson,
}) => {
  const [selectedDistrict, setSelectedDistrict] = useState<DistrictId>('popular');

  const incomeContext = useMemo(
    () => computeIncomeColorContext(snapshots, city),
    [snapshots, city]
  );

  const summaries = useMemo(
    () => computeDistrictSummaries(snapshots, personsMetaMap, colorMode, colorblind, incomeContext),
    [snapshots, personsMetaMap, colorMode, colorblind, incomeContext]
  );

  const flows = useMemo(
    () => computeInterDistrictFlows(events, viewYear, summaries),
    [events, viewYear, summaries]
  );

  const agents = useMemo(
    () =>
      selectHighlightedAgents({
        snapshots,
        personsMetaMap,
        selectedPersonId,
        pinnedIds,
        activeRulerPersonId,
        opinionLeaders,
        colorMode,
        colorblind,
        incomeContext,
        maxAgents: compact ? 6 : 12,
      }),
    [
      snapshots,
      personsMetaMap,
      selectedPersonId,
      pinnedIds,
      activeRulerPersonId,
      opinionLeaders,
      colorMode,
      colorblind,
      incomeContext,
      compact,
    ]
  );

  const rulerDistrict = useMemo(() => {
    if (activeRulerPersonId === null) return null;
    return snapshots.find((s) => s.alive && s.personId === activeRulerPersonId)?.district ?? null;
  }, [snapshots, activeRulerPersonId]);

  const maxPop = Math.max(20, ...Object.values(summaries).map((s) => s.pop));
  const maxFlow = Math.max(1, ...flows.map((f) => f.count));
  const selStats = summaries[selectedDistrict];
  const hasCrisis =
    activeEventTypes.includes('drought') ||
    activeEventTypes.includes('pandemic') ||
    activeEventTypes.includes('economic_crisis');

  return (
    <div className="flex h-full min-h-[260px] flex-col justify-between bg-slate-100/60 dark:bg-slate-950/70">
      <div className="relative min-h-0 flex-1">
        <svg
          viewBox="0 0 900 490"
          className="h-full w-full select-none"
          role="img"
          aria-label="Cidade Viva: Núcleos proporcionais de distritos e fluxos de migração"
        >
          <defs>
            <marker id="hub-arrow" markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto">
              <path d="M0,0 L6,3 L0,6 Z" fill="#38bdf8" opacity="0.85" />
            </marker>
          </defs>

          {/* Subtle Blueprint Grid */}
          <pattern id="hub-grid" width="40" height="40" patternUnits="userSpaceOnUse">
            <path
              d="M 40 0 L 0 0 0 40"
              fill="none"
              stroke={darkTheme ? 'rgba(148,163,184,0.06)' : 'rgba(15,23,42,0.06)'}
              strokeWidth="1"
            />
          </pattern>
          <rect width="900" height="490" fill="url(#hub-grid)" />

          {/* Curved Migration Flow Arcs */}
          {flows.map((arc, idx) => {
            const p0 = HUB_COORDS[arc.from];
            const p1 = HUB_COORDS[arc.to];
            const mx = (p0.x + p1.x) / 2;
            const my = (p0.y + p1.y) / 2;
            const dx = p1.x - p0.x;
            const dy = p1.y - p0.y;
            const norm = Math.max(1, Math.hypot(dx, dy));
            const curve = 34 * (idx % 2 === 0 ? 1 : -1);
            const cx = mx - (dy / norm) * curve;
            const cy = my + (dx / norm) * curve;
            const widthPx = 1.6 + (arc.count / maxFlow) * 4.5;
            const pathD = `M ${p0.x} ${p0.y} Q ${cx} ${cy} ${p1.x} ${p1.y}`;
            return (
              <g key={`${arc.from}-${arc.to}`}>
                <path
                  d={pathD}
                  fill="none"
                  stroke="#38bdf8"
                  strokeOpacity={0.35 + (arc.count / maxFlow) * 0.35}
                  strokeWidth={widthPx}
                  markerEnd="url(#hub-arrow)"
                />
                {isPlaying && (
                  <circle r="3.5" fill="#7dd3fc">
                    <animateMotion dur={`${2.2 - Math.min(1.2, arc.count * 0.15)}s`} repeatCount="indefinite" path={pathD} />
                  </circle>
                )}
              </g>
            );
          })}

          {/* 6 Proportional District Hub Nodes */}
          {(Object.keys(HUB_COORDS) as DistrictId[]).map((id) => {
            const pos = HUB_COORDS[id];
            const st = summaries[id];
            const rOuter =
              id === 'institutional'
                ? compact ? 34 : 44
                : (compact ? 36 : 48) + Math.sqrt(st.pop / maxPop) * (compact ? 22 : 34);
            const rInner = rOuter - (compact ? 8 : 11);
            const isSel = selectedDistrict === id;
            const isCrisisDistrict =
              (id === 'agricultural' && activeEventTypes.includes('drought')) ||
              (id === 'industrial' && hasCrisis) ||
              st.protestShare > 0.25;

            let angle = -Math.PI / 2;
            const arcs = st.segments.map((seg) => {
              const sweep = (Math.max(1, seg.pct) / 100) * Math.PI * 2;
              const start = angle;
              angle += sweep;
              return { ...seg, d: describeDonutArc(pos.x, pos.y, rOuter, rInner, start, angle) };
            });

            return (
              <g
                key={id}
                onClick={() => setSelectedDistrict(id)}
                className="cursor-pointer"
              >
                {isCrisisDistrict && (
                  <circle
                    cx={pos.x}
                    cy={pos.y}
                    r={rOuter + 9}
                    fill="none"
                    stroke="#f59e0b"
                    strokeWidth="2"
                    strokeOpacity="0.65"
                  />
                )}
                {isSel && (
                  <circle
                    cx={pos.x}
                    cy={pos.y}
                    r={rOuter + 5}
                    fill="none"
                    stroke="#38bdf8"
                    strokeWidth="2"
                  />
                )}
                <circle
                  cx={pos.x}
                  cy={pos.y}
                  r={rInner}
                  fill={darkTheme ? '#0f172a' : '#ffffff'}
                  stroke={darkTheme ? '#1e293b' : '#cbd5e1'}
                  strokeWidth="1.5"
                />
                {arcs.map((a) => (
                  <path key={a.key} d={a.d} fill={a.color} />
                ))}

                {rulerDistrict === id && (
                  <text x={pos.x} y={pos.y - rInner + 15} textAnchor="middle" fontSize="13">
                    👑
                  </text>
                )}

                <text
                  x={pos.x}
                  y={pos.y - 4}
                  textAnchor="middle"
                  fontSize={compact ? '10' : '11.5'}
                  fontWeight="700"
                  fill={darkTheme ? '#f8fafc' : '#0f172a'}
                >
                  {st.namePt}
                </text>
                <text
                  x={pos.x}
                  y={pos.y + 12}
                  textAnchor="middle"
                  fontSize={compact ? '9' : '10'}
                  fill={darkTheme ? '#94a3b8' : '#475569'}
                >
                  {id === 'institutional'
                    ? 'Serviços Cívicos'
                    : `${st.pop} hab · ${formatUsd(st.medianIncome)}`}
                </text>
              </g>
            );
          })}

          {/* Highlighted Character Chips Anchored Around Their District Hub */}
          {!compact &&
            agents.map((ag, idx) => {
              const hub = HUB_COORDS[ag.snap.district];
              const st = summaries[ag.snap.district];
              const rOuter = 48 + Math.sqrt(st.pop / maxPop) * 34;
              const angle = (idx * 1.4) - 0.8;
              const ax = hub.x + Math.cos(angle) * (rOuter + 18);
              const ay = hub.y + Math.sin(angle) * (rOuter + 18);
              const label = ag.meta?.firstName ?? `#${ag.snap.personId}`;
              return (
                <g
                  key={ag.snap.personId}
                  onClick={() => onSelectPerson(ag.snap.personId)}
                  className="cursor-pointer"
                >
                  <circle
                    cx={ax}
                    cy={ay}
                    r="11"
                    fill={darkTheme ? '#1e293b' : '#ffffff'}
                    stroke={ag.isSelected ? '#ffffff' : ag.color}
                    strokeWidth="2.2"
                  />
                  <text
                    x={ax}
                    y={ay + 3.5}
                    textAnchor="middle"
                    fontSize="8.5"
                    fontWeight="700"
                    fill={darkTheme ? '#f8fafc' : '#0f172a'}
                  >
                    {label.slice(0, 2).toUpperCase()}
                  </text>
                  <title>{`${ag.meta?.name ?? label} (${st.namePt})`}</title>
                </g>
              );
            })}
        </svg>
      </div>

      {/* Selected District Strip */}
      {!compact && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-white/90 px-3 py-2 text-[11px] dark:border-slate-800 dark:bg-slate-900/90">
          <div className="flex flex-wrap items-center gap-3 tabular-nums">
            <span className="font-bold text-slate-900 dark:text-white">{selStats.namePt}:</span>
            <span>Pop. <strong>{selStats.pop}</strong></span>
            <span>Mediana <strong>{formatUsd(selStats.medianIncome)}</strong></span>
            <span>Felicidade <strong>{formatNum(selStats.avgHappiness, 1)}</strong></span>
            <span>Desemprego <strong>{formatNum(selStats.unemploymentPct, 1)}%</strong></span>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-[10px]">
            {selStats.segments.slice(0, 4).map((s) => (
              <span key={s.key} className="inline-flex items-center gap-1 text-slate-600 dark:text-slate-300">
                <span className="h-2 w-2 rounded-full" style={{ backgroundColor: s.color }} />
                {s.label}: {s.pct}%
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
