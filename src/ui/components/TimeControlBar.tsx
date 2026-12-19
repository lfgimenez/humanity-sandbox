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
            ? 'bg-bad'
            : e.type === 'civilization_end'
              ? 'bg-bad'
              : 'bg-warn',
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
    <footer className="relative border-t border-border bg-surface px-3 py-1.5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        {/* Playback buttons */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => onSeekYear(Math.max(0, viewYear - 1))}
            disabled={viewYear <= 0}
            className="inline-flex items-center gap-1 rounded-lg border border-border px-2 py-1.5 text-[13px] font-medium text-ink hover:bg-raised disabled:opacity-40"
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
            className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3 py-1.5 text-[13px] font-semibold text-on-accent shadow-sm transition hover:bg-accent disabled:opacity-40"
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
            className="inline-flex items-center gap-1 rounded-lg border border-border px-2 py-1.5 text-[13px] font-medium text-ink hover:bg-raised disabled:opacity-40"
            title="Avançar 1 ano (Seta direita)"
          >
            +1a
            <ChevronRight className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={() => onStepBy(10)}
            disabled={!canStepForward}
            className="inline-flex items-center gap-1 rounded-lg border border-border px-2 py-1.5 text-[13px] font-medium text-ink hover:bg-raised disabled:opacity-40"
            title="Simular +10 anos (Shift + Seta direita)"
          >
            <FastForward className="h-3.5 w-3.5" />
            +10a
          </button>

          {/* Speed selector */}
          <div
            role="group"
            aria-label="Velocidade da simulação"
            className="ml-1 flex items-center rounded-lg border border-border p-0.5 text-[13px]"
          >
            {([1, 5, 20] as PlaybackSpeed[]).map((spd) => (
              <button
                key={spd}
                type="button"
                aria-pressed={speed === spd}
                onClick={() => onChangeSpeed(spd)}
                className={`rounded-md px-2 py-1 text-[13px] font-semibold tabular-nums transition ${
                  speed === spd
                    ? 'bg-raised text-ink'
                    : 'text-muted hover:text-ink'
                }`}
              >
                {spd}x
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={onReset}
            className="ml-1 inline-flex items-center gap-1 rounded-lg border border-border px-2 py-1.5 text-[13px] font-medium text-ink hover:bg-raised"
            title="Reiniciar simulação no Ano 0"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reiniciar
          </button>
        </div>

        {/* Timeline Scrubbing Slider with Major Event Markers */}
        <div className="flex min-w-[240px] flex-1 items-center gap-2.5">
          <span className="text-[13px] font-semibold tabular-nums text-ink">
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
              className="h-1.5 w-full cursor-pointer accent-accent"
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
          <label className="inline-flex items-center gap-1 text-[13px] tabular-nums text-muted">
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
              className="w-16 rounded border border-border bg-raised px-1.5 py-0.5 text-center text-[13px] font-semibold tabular-nums text-ink focus:border-accent focus:outline-none"
            />
            <span className="text-[13px] text-muted">anos</span>
          </label>
          {civilizationEnded && (
            <span
              title={endCause ?? undefined}
              className="rounded border border-bad/40 bg-bad/15 px-2 py-0.5 text-[13px] font-semibold text-bad"
            >
              Extinto no Ano {endYear ?? maxYear}
              {endCause ? ` · ${endCause}` : ''}
            </span>
          )}
          {maxYear >= durationYears && !civilizationEnded && (
            <>
              <span className="rounded bg-good/15 px-1.5 py-0.5 text-[11px] font-semibold uppercase text-good">
                Horizonte atingido
              </span>
              {durationYears < 2000 && (
                <button
                  type="button"
                  onClick={() => onChangeDurationYears(Math.min(2000, durationYears + 50))}
                  title="Estender o horizonte da simulação em +50 anos sem reiniciar"
                  className="rounded border border-good/40 bg-good/10 px-1.5 py-0.5 text-[13px] font-semibold text-good transition hover:bg-good/20"
                >
                  +50a
                </button>
              )}
            </>
          )}
          {viewYear < maxYear && (
            <span className="rounded bg-warn/20 px-1.5 py-0.5 text-[11px] font-semibold uppercase text-warn">
              Replay
            </span>
          )}
          {onTogglePauseOnMajorEvent && (
            <button
              type="button"
              onClick={onTogglePauseOnMajorEvent}
              aria-pressed={pauseOnMajorEvent}
              title="Pausar automaticamente em crises globais ou mudanças de regime"
              className={`rounded-md border px-2 py-1 text-[13px] font-semibold transition ${
                pauseOnMajorEvent
                  ? 'border-warn bg-warn/15 text-warn'
                  : 'border-border text-muted hover:bg-raised'
              }`}
            >
              Pausar em crise
            </button>
          )}
          <button
            type="button"
            onClick={onOpenFork}
            className="inline-flex items-center gap-1 rounded-lg border border-accent/40 bg-accent/10 px-2.5 py-1 text-[13px] font-semibold text-accent transition hover:bg-accent/20"
            title="Bifurcar a linha do tempo a partir deste ano"
          >
            <GitFork className="h-3.5 w-3.5" />
            Bifurcar
          </button>
        </div>
      </div>

      {/* Expandable Chronicle Drawer (hover pauses live ticker preview) */}
      {chronicleOpen && (
        <div className="absolute bottom-full left-3 right-3 z-40 mb-1 max-h-48 overflow-y-auto rounded-xl border border-border bg-surface/95 p-2.5 text-[13px] shadow-2xl backdrop-blur-xs">
          <div className="mb-1.5 flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-muted">
            <span>Marcos & Crônica Recente (até Ano {viewYear})</span>
            <button
              type="button"
              onClick={() => setChronicleOpen(false)}
              className="rounded px-1.5 py-0.5 text-[13px] text-muted hover:bg-border"
            >
              Fechar
            </button>
          </div>
          {recentMajorChronicle.length === 0 ? (
            <div className="py-2 text-[13px] text-muted">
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
                  className="flex w-full items-start justify-between gap-2 rounded-md border border-border px-2 py-1 text-left text-[13px] hover:border-accent/50"
                >
                  <span>
                    <strong className="mr-1.5 tabular-nums text-accent">
                      Ano {ev.year}
                    </strong>
                    <span className="text-ink">{ev.descriptionPt}</span>
                  </span>
                  <span className="shrink-0 rounded bg-raised px-1.5 py-0.5 text-[11px] font-semibold uppercase text-muted">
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
        className="mt-1.5 flex items-center justify-between gap-2 rounded-md bg-raised px-2.5 py-1 text-[13px] text-ink"
      >
        <div className="min-w-0 flex-1 truncate">
          <span className="mr-2 font-semibold uppercase tracking-wider text-accent">
            Crônica:
          </span>
          <span className={hoverPaused ? 'underline decoration-dotted' : ''}>{tickerText}</span>
        </div>
        <button
          type="button"
          onClick={() => setChronicleOpen((o) => !o)}
          className="inline-flex shrink-0 items-center gap-0.5 rounded px-1.5 py-0.5 text-[13px] font-semibold text-accent hover:bg-accent/15"
        >
          {chronicleOpen ? <ChevronDown className="h-3 w-3" /> : <ChevronUp className="h-3 w-3" />}
          {chronicleOpen ? 'Ocultar' : `Histórico (${recentMajorChronicle.length})`}
        </button>
      </div>
    </footer>
  );
};
