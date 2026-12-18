import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  FastForward,
  GitFork,
  Pause,
  Play,
  RotateCcw,
} from 'lucide-react';
import React, { useEffect, useMemo, useState } from 'react';
import type { SimulationEvent } from '../../engine/types';
import type { PlaybackSpeed } from '../hooks/useSimulation';
import { EVENT_TYPE_LABELS_PT } from '../utils/format';

interface TimeControlBarProps {
  viewYear: number;
  maxYear: number;
  durationYears: number;
  isPlaying: boolean;
  speed: PlaybackSpeed;
  civilizationEnded: boolean;
  endYear?: number | null;
  endCause?: string | null;
  events: SimulationEvent[];
  pauseOnMajorEvent?: boolean;
  onTogglePauseOnMajorEvent?: () => void;
  onTogglePlay: () => void;
  onChangeSpeed: (speed: PlaybackSpeed) => void;
  onStepBy: (years: number) => void;
  onSeekYear: (year: number) => void;
  onReset: () => void;
  onOpenFork: () => void;
  onChangeDurationYears: (years: number) => void;
}

export const TimeControlBar: React.FC<TimeControlBarProps> = ({
  viewYear,
  maxYear,
  durationYears,
  isPlaying,
  speed,
  civilizationEnded,
  endYear,
  endCause,
  events,
  pauseOnMajorEvent = false,
  onTogglePauseOnMajorEvent,
  onTogglePlay,
  onChangeSpeed,
  onStepBy,
  onSeekYear,
  onReset,
  onOpenFork,
  onChangeDurationYears,
}) => {
  const [durationDraft, setDurationDraft] = useState(String(durationYears));
  const [chronicleOpen, setChronicleOpen] = useState(false);
  const [hoverPaused, setHoverPaused] = useState(false);

  useEffect(() => {
    setDurationDraft(String(durationYears));
  }, [durationYears]);

  const commitDuration = () => {
    const parsed = Number(durationDraft.trim());
    if (!Number.isFinite(parsed) || parsed <= 0) {
      setDurationDraft(String(durationYears));
      return;
    }
    const clamped = Math.max(Math.max(1, maxYear), Math.min(2000, Math.floor(parsed)));
    setDurationDraft(String(clamped));
    if (clamped !== durationYears) {
      onChangeDurationYears(clamped);
    }
  };
  const horizonReached = civilizationEnded || maxYear >= durationYears;
  const canStepForward = !horizonReached;
  const canAdvanceOrReplay = viewYear < maxYear || !horizonReached;

  const recentMajorChronicle = useMemo(() => {
    return events
      .filter(
        (e) =>
          e.year <= viewYear &&
          (e.type === 'global_event' ||
            e.type === 'regime_change' ||
            e.type === 'election' ||
            e.type === 'civilization_end' ||
            e.type === 'decree')
      )
      .slice(-24)
      .reverse();
  }, [events, viewYear]);

  const timelinePins = useMemo(() => {
    if (maxYear <= 0) return [];
    const out: Array<{ year: number; pct: number; color: string; label: string }> = [];
    const seen = new Set<number>();
    for (const e of events) {
      if (e.year === 0 || seen.has(e.year)) continue;
      if (e.type !== 'regime_change' && e.type !== 'global_event' && e.type !== 'civilization_end') {
        continue;
      }
      seen.add(e.year);
      out.push({
        year: e.year,
        pct: Math.max(0, Math.min(100, (e.year / Math.max(1, maxYear)) * 100)),
        color:
          e.type === 'regime_change'
            ? 'bg-rose-500'
            : e.type === 'civilization_end'
              ? 'bg-red-600'
              : 'bg-amber-400',
        label: `Ano ${e.year}: ${e.descriptionPt}`,
      });
    }
    return out.slice(-30);
  }, [events, maxYear]);

  const tickerText = useMemo(() => {
    const yearEvents = events.filter((e) => e.year === viewYear);
    if (yearEvents.length === 0) {
      return viewYear === 0
        ? 'Ano 0 — Coorte inicial de 100 pessoas posicionada nos 5 distritos residenciais.'
        : `Ano ${viewYear} — Sem eventos extraordinários registrados.`;
    }
    const prioritized = [...yearEvents].sort((a, b) => {
      const rank = (t: SimulationEvent['type']) =>
        t === 'civilization_end' || t === 'regime_change' || t === 'global_event'
          ? 0
          : t === 'election' || t === 'decree'
            ? 1
            : t === 'birth' || t === 'death' || t === 'marriage'
              ? 2
              : 3;
      return rank(a.type) - rank(b.type);
    });
    return prioritized
      .slice(0, 4)
      .map((e) => e.descriptionPt)
      .join('  •  ');
  }, [events, viewYear]);

  return (
    <footer className="relative border-t border-slate-200 bg-white px-3 py-1.5 dark:border-slate-800 dark:bg-slate-900">
      <div className="flex flex-wrap items-center justify-between gap-3">
        {/* Playback buttons */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => onSeekYear(Math.max(0, viewYear - 1))}
            disabled={viewYear <= 0}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-40 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            title="Voltar 1 ano no replay (Seta esquerda)"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
            -1a
          </button>

          <button
            type="button"
            onClick={onTogglePlay}
            disabled={!canAdvanceOrReplay}
            title={isPlaying ? 'Pausar simulação (Espaço)' : 'Reproduzir simulação (Espaço)'}
            className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white shadow-sm transition hover:bg-sky-500 disabled:opacity-40"
          >
            {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            {isPlaying ? 'Pausar' : 'Play'}
          </button>

          <button
            type="button"
            onClick={() => {
              if (viewYear < maxYear) onSeekYear(viewYear + 1);
              else if (canStepForward) onStepBy(1);
            }}
            disabled={!canAdvanceOrReplay}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-40 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            title="Avançar 1 ano (Seta direita)"
          >
            +1a
            <ChevronRight className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={() => onStepBy(10)}
            disabled={!canStepForward}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-40 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            title="Simular +10 anos (Shift + Seta direita)"
          >
            <FastForward className="h-3.5 w-3.5" />
            +10a
          </button>

          {/* Speed selector */}
          <div
            role="group"
            aria-label="Velocidade da simulação"
            className="ml-1 flex items-center rounded-lg border border-slate-300 p-0.5 text-xs dark:border-slate-700"
          >
            {([1, 5, 20] as PlaybackSpeed[]).map((spd) => (
              <button
                key={spd}
                type="button"
                aria-pressed={speed === spd}
                onClick={() => onChangeSpeed(spd)}
                className={`rounded-md px-2 py-1 text-[11px] font-semibold tabular-nums transition ${
                  speed === spd
                    ? 'bg-slate-800 text-white dark:bg-slate-200 dark:text-slate-900'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                }`}
              >
                {spd}x
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={onReset}
            className="ml-1 inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            title="Reiniciar simulação no Ano 0"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reiniciar
          </button>
        </div>

        {/* Timeline Scrubbing Slider with Major Event Markers */}
        <div className="flex min-w-[240px] flex-1 items-center gap-2.5">
          <span className="text-xs font-semibold tabular-nums text-slate-700 dark:text-slate-200">
            Ano {viewYear}
          </span>
          <div className="relative flex flex-1 items-center">
            <input
              type="range"
              min={0}
              max={Math.max(0, maxYear)}
              value={viewYear}
              onChange={(e) => onSeekYear(Number(e.target.value))}
              disabled={maxYear === 0}
              aria-label="Linha do tempo de replay"
              className="h-1.5 w-full cursor-pointer accent-sky-500"
            />
            {timelinePins.length > 0 && (
              <div className="pointer-events-none absolute inset-x-1 -bottom-1.5 h-2">
                {timelinePins.map((pin) => (
                  <button
                    key={pin.year}
                    type="button"
                    onClick={() => onSeekYear(pin.year)}
                    title={pin.label}
                    style={{ left: `${pin.pct}%` }}
                    className={`pointer-events-auto absolute h-2 w-2 -translate-x-1/2 rotate-45 rounded-[1px] ${pin.color} opacity-85 hover:scale-125`}
                  />
                ))}
              </div>
            )}
          </div>
          <label className="inline-flex items-center gap-1 text-xs tabular-nums text-slate-600 dark:text-slate-300">
            <span>Simulado: {maxYear} /</span>
            <input
              type="number"
              min={Math.max(1, maxYear)}
              max={2000}
              value={durationDraft}
              onChange={(e) => setDurationDraft(e.target.value)}
              onBlur={commitDuration}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  commitDuration();
                  (e.target as HTMLInputElement).blur();
                } else if (e.key === 'Escape') {
                  setDurationDraft(String(durationYears));
                  (e.target as HTMLInputElement).blur();
                }
              }}
              aria-label="Horizonte de simulação em anos"
              title="Alterar duração total da simulação (1 a 2000 anos; Enter para aplicar sem reiniciar)"
              className="w-16 rounded border border-slate-300 bg-slate-50 px-1.5 py-0.5 text-center text-xs font-semibold tabular-nums text-slate-800 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
            <span className="text-[11px] text-slate-500 dark:text-slate-400">anos</span>
          </label>
          {civilizationEnded && (
            <span
              title={endCause ?? undefined}
              className="rounded border border-rose-500/40 bg-rose-600/15 px-2 py-0.5 text-[10px] font-semibold text-rose-700 dark:text-rose-300"
            >
              Extinto no Ano {endYear ?? maxYear}
              {endCause ? ` · ${endCause}` : ''}
            </span>
          )}
          {maxYear >= durationYears && !civilizationEnded && (
            <>
              <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-emerald-700 dark:text-emerald-300">
                Horizonte atingido
              </span>
              {durationYears < 2000 && (
                <button
                  type="button"
                  onClick={() => onChangeDurationYears(Math.min(2000, durationYears + 50))}
                  title="Estender o horizonte da simulação em +50 anos sem reiniciar"
                  className="rounded border border-emerald-500/40 bg-emerald-500/10 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700 transition hover:bg-emerald-500/20 dark:text-emerald-300"
                >
                  +50a
                </button>
              )}
            </>
          )}
          {viewYear < maxYear && (
            <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-amber-700 dark:text-amber-300">
              Replay
            </span>
          )}
          {onTogglePauseOnMajorEvent && (
            <button
              type="button"
              onClick={onTogglePauseOnMajorEvent}
              aria-pressed={pauseOnMajorEvent}
              title="Pausar automaticamente em crises globais ou mudanças de regime"
              className={`rounded-md border px-2 py-1 text-[10px] font-semibold transition ${
                pauseOnMajorEvent
                  ? 'border-amber-500 bg-amber-500/15 text-amber-700 dark:text-amber-300'
                  : 'border-slate-300 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800'
              }`}
            >
              Pausar em crise
            </button>
          )}
          <button
            type="button"
            onClick={onOpenFork}
            className="inline-flex items-center gap-1 rounded-lg border border-sky-500/40 bg-sky-500/10 px-2.5 py-1 text-xs font-semibold text-sky-700 transition hover:bg-sky-500/20 dark:text-sky-300"
            title="Bifurcar a linha do tempo a partir deste ano"
          >
            <GitFork className="h-3.5 w-3.5" />
            Bifurcar
          </button>
        </div>
      </div>

      {/* Expandable Chronicle Drawer (hover pauses live ticker preview) */}
      {chronicleOpen && (
        <div className="absolute bottom-full left-3 right-3 z-40 mb-1 max-h-48 overflow-y-auto rounded-xl border border-slate-300 bg-white/95 p-2.5 text-xs shadow-2xl backdrop-blur-xs dark:border-slate-700 dark:bg-slate-900/95">
          <div className="mb-1.5 flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
            <span>Marcos & Crônica Recente (até Ano {viewYear})</span>
            <button
              type="button"
              onClick={() => setChronicleOpen(false)}
              className="rounded px-1.5 py-0.5 text-[10px] text-slate-500 hover:bg-slate-200 dark:hover:bg-slate-800"
            >
              Fechar
            </button>
          </div>
          {recentMajorChronicle.length === 0 ? (
            <div className="py-2 text-[11px] text-slate-500">
              Nenhum marco histórico registrado até o Ano {viewYear}.
            </div>
          ) : (
            <div className="space-y-1">
              {recentMajorChronicle.map((ev, idx) => (
                <button
                  key={`${ev.year}-${ev.type}-${idx}`}
                  type="button"
                  onClick={() => {
                    onSeekYear(ev.year);
                    setChronicleOpen(false);
                  }}
                  className="flex w-full items-start justify-between gap-2 rounded-md border border-slate-200 px-2 py-1 text-left text-[11px] hover:border-sky-500/50 dark:border-slate-800"
                >
                  <span>
                    <strong className="mr-1.5 tabular-nums text-sky-600 dark:text-sky-400">
                      Ano {ev.year}
                    </strong>
                    <span className="text-slate-700 dark:text-slate-200">{ev.descriptionPt}</span>
                  </span>
                  <span className="shrink-0 rounded bg-slate-100 px-1.5 py-0.5 text-[9px] font-semibold uppercase text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                    {EVENT_TYPE_LABELS_PT[ev.type] ?? ev.type}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Event Ticker */}
      <div
        role="status"
        aria-live="polite"
        onMouseEnter={() => setHoverPaused(true)}
        onMouseLeave={() => setHoverPaused(false)}
        className="mt-1.5 flex items-center justify-between gap-2 rounded-md bg-slate-100 px-2.5 py-1 text-[11px] text-slate-700 dark:bg-slate-950/70 dark:text-slate-300"
      >
        <div className="min-w-0 flex-1 truncate">
          <span className="mr-2 font-semibold uppercase tracking-wider text-sky-700 dark:text-sky-400">
            Crônica:
          </span>
          <span className={hoverPaused ? 'underline decoration-dotted' : ''}>{tickerText}</span>
        </div>
        <button
          type="button"
          onClick={() => setChronicleOpen((o) => !o)}
          className="inline-flex shrink-0 items-center gap-0.5 rounded px-1.5 py-0.5 text-[10px] font-semibold text-sky-700 hover:bg-sky-500/15 dark:text-sky-300"
        >
          {chronicleOpen ? <ChevronDown className="h-3 w-3" /> : <ChevronUp className="h-3 w-3" />}
          {chronicleOpen ? 'Ocultar' : `Histórico (${recentMajorChronicle.length})`}
        </button>
      </div>
    </footer>
  );
};
