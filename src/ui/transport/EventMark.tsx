import React from 'react';
import type { MarkShape, MarkTone, TimelineMark } from '../utils/eventMarks';

export const TONE_CLASS: Record<MarkTone, string> = {
  warn: 'text-warn',
  bad: 'text-bad',
  muted: 'text-muted',
  good: 'text-good',
  accent: 'text-accent',
};

export const Shape: React.FC<{ shape: MarkShape }> = ({ shape }) => {
  switch (shape) {
    case 'triangle':
      return <polygon points="6,1.5 11,10.5 1,10.5" />;
    case 'diamond':
      return <polygon points="6,0.8 11.2,6 6,11.2 0.8,6" />;
    case 'square':
      return <rect x="2" y="2" width="8" height="8" rx="1" />;
    default:
      return <circle cx="6" cy="6" r="4.6" />;
  }
};

/** Marca de evento na linha do tempo. A forma diz o tipo; a cor reforça. Área de toque de 24 px. */
export const EventMark: React.FC<{
  mark: TimelineMark;
  active?: boolean;
  onSelect: (year: number) => void;
}> = ({ mark, active = false, onSelect }) => (
  <button
    type="button"
    onClick={() => onSelect(mark.year)}
    title={mark.titlePt}
    aria-label={mark.titlePt}
    style={{ left: `${mark.pct}%` }}
    className={`absolute top-0 flex h-6 w-6 -translate-x-1/2 items-center justify-center rounded-pill transition hover:bg-raised focus-visible:outline-2 focus-visible:outline-accent ${TONE_CLASS[mark.info.tone]}`}
  >
    <svg
      viewBox="0 0 12 12"
      className={`h-3 w-3 fill-current ${active ? 'opacity-100' : 'opacity-90'}`}
      aria-hidden="true"
    >
      <Shape shape={mark.info.shape} />
    </svg>
    {mark.events.length > 1 && (
      <span aria-hidden="true" className="num absolute -right-0.5 -top-0.5 rounded-pill bg-surface px-0.5 text-[9px] leading-3 text-ink">
        {mark.events.length}
      </span>
    )}
  </button>
);

/** Forma e cor de um tipo de evento, em tamanho de texto. Para listas. */
export const MarkGlyph: React.FC<{ shape: MarkShape; tone: MarkTone; className?: string }> = ({
  shape,
  tone,
  className = '',
}) => (
  <svg viewBox="0 0 12 12" className={`h-3 w-3 shrink-0 fill-current ${TONE_CLASS[tone]} ${className}`} aria-hidden="true">
    <Shape shape={shape} />
  </svg>
);
