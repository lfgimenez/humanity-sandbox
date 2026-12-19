import { ChevronLeft, ChevronRight, FastForward, MoreHorizontal, Pause, Play, RotateCcw, Timer } from 'lucide-react';
import React from 'react';
import type { SimulationEvent, YearMetrics } from '../../engine/types';
import type { PlaybackSpeed } from '../hooks/useSimulation';
import { Badge } from '../primitives/Badge';
import { Menu, type MenuItemSpec } from '../primitives/Menu';
import { Timeline } from './Timeline';

export interface TransportProps {
  viewYear: number;
  maxYear: number;
  durationYears: number;
  isPlaying: boolean;
  speed: PlaybackSpeed;
  civilizationEnded: boolean;
  endYear: number | null;
  endCause: string | null;
  events: SimulationEvent[];
  metrics: YearMetrics[];
  pauseOnMajorEvent: boolean;
  onTogglePauseOnMajorEvent: () => void;
  onTogglePlay: () => void;
  onChangeSpeed: (speed: PlaybackSpeed) => void;
  onStepBy: (years: number) => void;
  onSeekYear: (year: number) => void;
  onReset: () => void;
  onExtendHorizon: () => void;
}

const SPEEDS: PlaybackSpeed[] = [1, 5, 20];

/** Barra de tempo (D-06): reproduzir, velocidade, linha do tempo, ano e menu "mais". Uma linha só. */
const TransportImpl: React.FC<TransportProps> = ({
  viewYear,
  maxYear,
  durationYears,
  isPlaying,
  speed,
  civilizationEnded,
  endYear,
  endCause,
  events,
  metrics,
  pauseOnMajorEvent,
  onTogglePauseOnMajorEvent,
  onTogglePlay,
  onChangeSpeed,
  onStepBy,
  onSeekYear,
  onReset,
  onExtendHorizon,
}) => {
  const horizonReached = civilizationEnded || maxYear >= durationYears;
  const canAdvanceOrReplay = viewYear < maxYear || !horizonReached;
  const replaying = viewYear < maxYear;

  const items: Array<MenuItemSpec | 'separator'> = [
    {
      key: 'back',
      label: 'Voltar 1 ano',
      icon: <ChevronLeft className="h-4 w-4" />,
      disabled: viewYear <= 0,
      onSelect: () => onSeekYear(Math.max(0, viewYear - 1)),
    },
    {
      key: 'fwd',
      label: 'Avançar 1 ano',
      icon: <ChevronRight className="h-4 w-4" />,
      disabled: !canAdvanceOrReplay,
      onSelect: () => (viewYear < maxYear ? onSeekYear(viewYear + 1) : onStepBy(1)),
    },
    {
      key: 'ten',
      label: 'Avançar 10 anos',
      icon: <FastForward className="h-4 w-4" />,
      disabled: horizonReached,
      onSelect: () => onStepBy(10),
    },
    ...(horizonReached && !civilizationEnded && durationYears < 2000
      ? [
          {
            key: 'extend',
            label: 'Estender o horizonte em 50 anos',
            icon: <Timer className="h-4 w-4" />,
            onSelect: onExtendHorizon,
          } as MenuItemSpec,
        ]
      : []),
    'separator',
    {
      key: 'pause',
      label: 'Pausar em crise',
      hint: 'Para a reprodução em crises globais e mudanças de regime',
      pressed: pauseOnMajorEvent,
      onSelect: onTogglePauseOnMajorEvent,
    },
    ...SPEEDS.map(
      (s) =>
        ({
          key: `speed-${s}`,
          label: `Velocidade ${s}×`,
          pressed: speed === s,
          onSelect: () => onChangeSpeed(s),
        }) as MenuItemSpec
    ),
    'separator',
    {
      key: 'reset',
      label: 'Reiniciar do ano 0',
      icon: <RotateCcw className="h-4 w-4" />,
      onSelect: onReset,
    },
  ];

  return (
    <footer
      aria-label="Controle do tempo"
      className="fixed inset-x-0 bottom-0 z-40 h-[76px] border-t border-border bg-surface px-4 lg:static lg:z-auto lg:h-auto lg:px-5 lg:py-2"
    >
      <div className="flex h-full min-w-0 flex-nowrap items-center gap-3 lg:min-h-[60px]">
        <button
          type="button"
          onClick={onTogglePlay}
          disabled={!canAdvanceOrReplay}
          aria-label={isPlaying ? 'Pausar' : 'Reproduzir'}
          title={isPlaying ? 'Pausar (Espaço)' : 'Reproduzir (Espaço)'}
          className="flex h-12 w-12 shrink-0 items-center justify-center rounded-pill bg-accent text-on-accent lg:h-11 lg:w-11 transition hover:brightness-110 disabled:opacity-50"
        >
          {isPlaying ? <Pause className="h-5 w-5" /> : <Play className="h-5 w-5 translate-x-px" />}
        </button>

        <div
          role="group"
          aria-label="Velocidade"
          className="hidden shrink-0 items-center rounded-control border border-border p-0.5 sm:flex"
        >
          {SPEEDS.map((s) => (
            <button
              key={s}
              type="button"
              aria-pressed={speed === s}
              onClick={() => onChangeSpeed(s)}
              className={`num min-h-8 min-w-9 rounded-[4px] px-2 text-[13px] transition ${
                speed === s ? 'bg-raised font-medium text-ink' : 'text-muted hover:text-ink'
              }`}
            >
              {s}×
            </button>
          ))}
        </div>

        <Timeline
          viewYear={viewYear}
          maxYear={maxYear}
          horizonYears={durationYears}
          events={events}
          metrics={metrics}
          onSeekYear={onSeekYear}
        />

        <div className="flex shrink-0 flex-col items-end leading-tight" aria-live="off">
          <span className="num whitespace-nowrap text-[18px] text-ink">
            <span className="hidden sm:inline">Ano </span>
            {viewYear}
            <span className="text-muted"> de {durationYears}</span>
          </span>
          {civilizationEnded ? (
            <Badge tone="bad" title={endCause ?? undefined} className="mt-0.5">
              Extinta no ano {endYear ?? maxYear}
            </Badge>
          ) : replaying ? (
            <span className="whitespace-nowrap text-[12px] text-warn">Revendo o passado</span>
          ) : horizonReached ? (
            <span className="whitespace-nowrap text-[12px] text-good">Horizonte atingido</span>
          ) : null}
        </div>

        <Menu
          label="Mais controles de tempo"
          align="end"
          keepOpenOnSelect={false}
          panelClassName="bottom-full! top-auto! mb-2 mt-0!"
          trigger={(tp) => (
            <button
              type="button"
              {...tp}
              aria-label="Mais controles"
              title="Mais controles"
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-control border border-border text-ink transition hover:bg-raised"
            >
              <MoreHorizontal className="h-5 w-5" />
            </button>
          )}
          items={items}
        />
      </div>
    </footer>
  );
};

/** D-14: a casca só redesenha quando uma prop muda. */
export const Transport = React.memo(TransportImpl);
