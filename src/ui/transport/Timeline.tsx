import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { GOVERNMENT_PRESETS } from '../../engine/institutions';
import type { GovernmentPresetId, SimulationEvent, YearMetrics } from '../../engine/types';
import { annotateRegimeSpans, buildRegimeSpans, buildTimelineMarks, regimeSpanTitle } from '../utils/eventMarks';
import { EventMark } from './EventMark';

interface TimelineProps {
  viewYear: number;
  maxYear: number;
  /** Horizonte do cenário: o eixo vai de 0 até aqui. */
  horizonYears: number;
  events: SimulationEvent[];
  metrics: YearMetrics[];
  onSeekYear: (year: number) => void;
}

const REGIME_STRIPES = ['bg-raised', 'bg-border'] as const;

/** Eixo mais estreito que isto mostra só início, meio e fim, para os rótulos não se sobreporem. */
const NARROW_AXIS_PX = 240;

export function tickYears(horizon: number, narrow = false): number[] {
  const steps = narrow ? 2 : 4;
  const out: number[] = [];
  for (let i = 0; i <= steps; i++) out.push(Math.round((horizon * i) / steps));
  return out;
}

/** Parte final da trilha (em fração da largura) que encaixa no último ano. */
export const END_SNAP_RATIO = 0.02;

/** Ano sob um ponto da trilha. Perto do fim, encaixa no último ano em vez de parar em um ano antes. */
export function yearFromRatio(ratio: number, horizon: number, maxYear: number): number {
  const r = Math.min(1, Math.max(0, ratio));
  const year = r >= 1 - END_SNAP_RATIO ? horizon : Math.round(r * horizon);
  return Math.min(maxYear, year);
}

/** Linha do tempo: marcas de evento, faixa de regimes, escala de anos e controle deslizante. */
export const Timeline: React.FC<TimelineProps> = ({
  viewYear,
  maxYear,
  horizonYears,
  events,
  metrics,
  onSeekYear,
}) => {
  const horizon = Math.max(1, horizonYears, maxYear);
  const trackRef = useRef<HTMLDivElement>(null);
  const axisRef = useRef<HTMLDivElement>(null);
  const [narrow, setNarrow] = useState(false);
  useEffect(() => {
    const el = axisRef.current;
    if (!el) return;
    const measure = () => setNarrow(el.clientWidth > 0 && el.clientWidth < NARROW_AXIS_PX);
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure);
    ro?.observe(el);
    window.addEventListener('resize', measure);
    measure();
    return () => {
      ro?.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, []);
  const marks = useMemo(() => buildTimelineMarks(events, horizon), [events, horizon]);
  const spans = useMemo(
    () => annotateRegimeSpans(buildRegimeSpans(metrics), events),
    [metrics, events]
  );
  const spanName = (governmentId: string) =>
    GOVERNMENT_PRESETS[governmentId as GovernmentPresetId]?.namePt ?? governmentId;

  const yearFromClientX = useCallback(
    (clientX: number) => {
      const el = trackRef.current;
      if (!el) return viewYear;
      const rect = el.getBoundingClientRect();
      const ratio = Math.min(1, Math.max(0, (clientX - rect.left) / Math.max(1, rect.width)));
      return yearFromRatio(ratio, horizon, maxYear);
    },
    [horizon, maxYear, viewYear]
  );

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (maxYear <= 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    onSeekYear(yearFromClientX(e.clientX));
  };
  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
    onSeekYear(yearFromClientX(e.clientX));
  };
  const onKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    let next: number | null = null;
    if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') next = viewYear - 1;
    else if (e.key === 'ArrowRight' || e.key === 'ArrowUp') next = viewYear + 1;
    else if (e.key === 'PageDown') next = viewYear - 10;
    else if (e.key === 'PageUp') next = viewYear + 10;
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = maxYear;
    if (next === null) return;
    e.preventDefault();
    e.stopPropagation();
    onSeekYear(Math.min(maxYear, Math.max(0, next)));
  };

  const pct = (y: number) => Math.min(100, Math.max(0, (y / horizon) * 100));
  const nowPct = pct(viewYear);
  const simPct = pct(maxYear);

  return (
    <div className="flex min-w-0 flex-1 flex-col gap-0.5">
      {/* Marcas de evento */}
      <div className="relative h-6" role="group" aria-label="Eventos importantes">
        {marks.map((m) => (
          <EventMark key={`${m.year}-${m.info.kind}`} mark={m} active={m.year === viewYear} onSelect={onSeekYear} />
        ))}
      </div>

      {/* Faixa de regimes + controle */}
      <div
        ref={trackRef}
        role="slider"
        tabIndex={0}
        aria-label="Linha do tempo da simulação"
        aria-valuemin={0}
        aria-valuemax={maxYear}
        aria-valuenow={viewYear}
        aria-valuetext={`Ano ${viewYear} de ${horizon}`}
        aria-describedby={spans.length > 0 ? 'timeline-regimes' : undefined}
        aria-disabled={maxYear <= 0}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onKeyDown={onKeyDown}
        className="relative h-[18px] cursor-pointer touch-none rounded-control border border-border focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
      >
        <div className="absolute inset-0 overflow-hidden rounded-control">
          {/* trecho ainda não simulado */}
          <div
            className="absolute inset-y-0 right-0 border-l border-dashed border-border"
            style={{ left: `${simPct}%` }}
            aria-hidden="true"
          />
          {spans.map((s, i) => {
            const left = pct(s.fromYear);
            const width = Math.max(0.5, pct(s.toYear) - left);
            const name = spanName(s.governmentId);
            return (
              <div
                key={`${s.fromYear}-${s.governmentId}`}
                className={`absolute inset-y-0 flex items-center overflow-hidden px-1.5 text-[11px] text-muted ${REGIME_STRIPES[i % 2]} ${s.entry?.violent ? 'border-l-2 border-bad' : ''}`}
                style={{ left: `${left}%`, width: `${width}%` }}
                title={regimeSpanTitle(name, s)}
              >
                <span className="truncate">{width > 9 ? name : ''}</span>
              </div>
            );
          })}
        </div>
        {/* posição atual */}
        <div
          aria-hidden="true"
          className="absolute -top-1 bottom-[-4px] w-0.5 -translate-x-1/2 bg-accent"
          style={{ left: `${nowPct}%` }}
        >
          <div className="absolute -top-0.5 left-1/2 h-2.5 w-2.5 -translate-x-1/2 rounded-pill bg-accent" />
        </div>
      </div>

      {spans.length > 0 && (
        <p id="timeline-regimes" className="sr-only">
          Regimes: {spans.map((s) => regimeSpanTitle(spanName(s.governmentId), s)).join('; ')}.
        </p>
      )}

      {/* Escala de anos */}
      <div ref={axisRef} className="relative h-4 text-[11px] text-muted" aria-hidden="true">
        {tickYears(horizon, narrow).map((y, i, arr) => (
          <span
            key={y}
            className="num absolute top-0.5"
            style={{
              left: `${pct(y)}%`,
              transform: i === 0 ? 'none' : i === arr.length - 1 ? 'translateX(-100%)' : 'translateX(-50%)',
            }}
          >
            {y}
          </span>
        ))}
      </div>
    </div>
  );
};
