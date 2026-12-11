import { Compass } from 'lucide-react';
import React from 'react';
import type { ActiveRuler, YearMetrics } from '../../../engine/types';
import { formatNum } from '../../utils/format';

interface PoliticalCompassCardProps {
  currentMetrics: YearMetrics;
  activeRuler?: ActiveRuler | null;
}

export const PoliticalCompassCard: React.FC<PoliticalCompassCardProps> = ({
  currentMetrics,
  activeRuler,
}) => {
  const spec = currentMetrics.politicalSpectrum;
  const ruler = currentMetrics.activeRuler ?? activeRuler ?? null;

  const toX = (val: number) => 110 + Math.max(-1, Math.min(1, val)) * 88;
  const toY = (val: number) => 90 + Math.max(-1, Math.min(1, val)) * 68;

  const popX = toX(spec.populationEconomicMean);
  const popY = toY(spec.populationSocialMean);
  const govX = toX(spec.governmentEconomicAxis);
  const govY = toY(spec.governmentSocialAxis);

  const shareBars = [
    { label: 'Esq.', pct: spec.shares.left, color: 'bg-rose-500' },
    { label: 'C-Esq.', pct: spec.shares.centerLeft, color: 'bg-orange-400' },
    { label: 'Centro', pct: spec.shares.center, color: 'bg-slate-400' },
    { label: 'C-Dir.', pct: spec.shares.centerRight, color: 'bg-sky-400' },
    { label: 'Dir.', pct: spec.shares.right, color: 'bg-indigo-600' },
  ];

  return (
    <div className="space-y-3 rounded-lg border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-950/40">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <Compass className="h-3.5 w-3.5 text-sky-500" />
          <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
            Bússola Política (Esquerda ↔ Direita) — Ano {currentMetrics.year}
          </h3>
        </div>
        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-200">
          Governo: {spec.governmentAlignmentPt} · Polarização {Math.round(spec.polarizationIndex * 100)}%
        </span>
      </div>

      <div className="grid grid-cols-1 items-center gap-3 sm:grid-cols-2">
        {/* 2D SVG Compass */}
        <svg
          viewBox="0 0 220 180"
          role="img"
          aria-label="Bússola política 2D comparando população e governo"
          className="h-44 w-full rounded-lg border border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-900/70"
        >
          {/* Quadrants subtle tints */}
          <rect x="22" y="22" width="88" height="68" fill="#f43f5e" fillOpacity="0.06" />
          <rect x="110" y="22" width="88" height="68" fill="#6366f1" fillOpacity="0.06" />
          <rect x="22" y="90" width="88" height="68" fill="#10b981" fillOpacity="0.06" />
          <rect x="110" y="90" width="88" height="68" fill="#0ea5e9" fillOpacity="0.06" />

          {/* Axes */}
          <line x1="22" y1="90" x2="198" y2="90" stroke="#94a3b8" strokeWidth="1" strokeDasharray="3 2" />
          <line x1="110" y1="22" x2="110" y2="158" stroke="#94a3b8" strokeWidth="1" strokeDasharray="3 2" />

          {/* Axis Labels */}
          <text x="110" y="14" textAnchor="middle" className="fill-slate-600 dark:fill-slate-400 text-[9px] font-semibold">
            Libertário / Progressista
          </text>
          <text x="110" y="173" textAnchor="middle" className="fill-slate-600 dark:fill-slate-400 text-[9px] font-semibold">
            Autoritário / Conservador
          </text>
          <text x="10" y="93" textAnchor="start" className="fill-rose-600 dark:fill-rose-400 text-[9px] font-bold">
            Esq.
          </text>
          <text x="210" y="93" textAnchor="end" className="fill-indigo-600 dark:fill-indigo-400 text-[9px] font-bold">
            Dir.
          </text>

          {(() => {
            const close = Math.hypot(popX - govX, popY - govY) < 28;
            const popLabelY = close && popY <= govY ? popY - 10 : close ? popY + 15 : popY - 9;
            const govLabelY = close && govY >= popY ? govY + 16 : close ? govY - 10 : govY + 15;
            const popLabelX = close ? Math.max(30, popX - 10) : popX;
            const govLabelX = close ? Math.min(190, govX + 10) : govX;
            return (
              <>
                {/* Population mean dot */}
                <circle cx={popX} cy={popY} r="5.5" fill="#0ea5e9" stroke="#ffffff" strokeWidth="1.5" />
                <text
                  x={popLabelX}
                  y={popLabelY}
                  textAnchor="middle"
                  className="fill-sky-700 dark:fill-sky-300 text-[8.5px] font-bold"
                >
                  Pop.
                </text>

                {/* Government diamond */}
                <polygon
                  points={`${govX},${govY - 6} ${govX + 6},${govY} ${govX},${govY + 6} ${govX - 6},${govY}`}
                  fill="#d97706"
                  stroke="#ffffff"
                  strokeWidth="1.5"
                />
                <text
                  x={govLabelX}
                  y={govLabelY}
                  textAnchor="middle"
                  className="fill-amber-800 dark:fill-amber-300 text-[8.5px] font-bold"
                >
                  Gov.
                </text>
              </>
            );
          })()}
        </svg>

        {/* Distribution + Active Ruler summary */}
        <div className="space-y-2.5 text-[11px] tabular-nums">
          <div>
            <div className="mb-1 flex justify-between text-[10px] font-semibold uppercase tracking-wider text-slate-500">
              <span>Espectro da População</span>
              <span>Média: {formatNum(spec.populationEconomicMean, 2)}</span>
            </div>
            <div className="flex h-3 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
              {shareBars.map((b) => (
                <div
                  key={b.label}
                  className={b.color}
                  style={{ width: `${b.pct}%` }}
                  title={`${b.label}: ${formatNum(b.pct, 1)}%`}
                />
              ))}
            </div>
            <div className="mt-1.5 grid grid-cols-5 gap-1 text-center text-[10px]">
              {shareBars.map((b) => (
                <div key={b.label}>
                  <div className="font-semibold text-slate-700 dark:text-slate-300">{b.label}</div>
                  <div className="text-slate-500">{formatNum(b.pct, 0)}%</div>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-2 dark:border-slate-800 dark:bg-slate-900">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
              Chefe de Governo / Estado
            </div>
            {ruler ? (
              <div className="mt-0.5">
                <div className="font-bold text-slate-900 dark:text-white">
                  {ruler.titlePt} {ruler.name}
                </div>
                <div className="text-[10px] text-slate-600 dark:text-slate-400">
                  Estilo: {ruler.styleLabelPt} · {ruler.alignmentLabelPt} (ano {ruler.tookOfficeYear}+)
                </div>
              </div>
            ) : (
              <div className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-400">
                Autogestão horizontal (sem chefe central)
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
