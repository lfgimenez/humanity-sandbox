import React, { useMemo } from 'react';
import type { SimulationEvent } from '../../engine/types';
import { MarkGlyph } from '../transport/EventMark';
import { classifyEvent } from '../utils/eventMarks';

interface ChronicleTabProps {
  events: SimulationEvent[];
  viewYear: number;
  isPlaying: boolean;
  onSeekYear: (year: number) => void;
}

const MAX_ROWS = 80;

/** Crônica: eventos da sociedade do mais recente para o mais antigo. Só fala em voz alta ao pausar. */
export const ChronicleTab: React.FC<ChronicleTabProps> = ({ events, viewYear, isPlaying, onSeekYear }) => {
  const rows = useMemo(() => {
    const out: Array<{ event: SimulationEvent; info: NonNullable<ReturnType<typeof classifyEvent>> }> = [];
    for (let i = events.length - 1; i >= 0 && out.length < MAX_ROWS; i--) {
      const e = events[i]!;
      if (e.year > viewYear || e.year === 0) continue;
      const info = classifyEvent(e);
      if (info) out.push({ event: e, info });
    }
    return out;
  }, [events, viewYear]);

  const latest = rows[0];
  const spoken = !isPlaying && latest ? `Ano ${latest.event.year}: ${latest.event.descriptionPt}` : '';

  return (
    <div className="flex flex-col gap-3 p-[18px]">
      {/* D-13: a leitura em voz alta acontece só com a simulação pausada */}
      <div role="status" aria-live="polite" className="sr-only">
        {spoken}
      </div>
      {rows.length === 0 ? (
        <p className="m-0 text-muted">Ainda não houve evento marcante até o ano {viewYear}.</p>
      ) : (
        <ol className="m-0 flex list-none flex-col p-0">
          {rows.map(({ event, info }, i) => (
            <li key={`${event.year}-${event.type}-${i}`} className="border-b border-border last:border-b-0">
              <button
                type="button"
                onClick={() => onSeekYear(event.year)}
                title="Ir para este ano"
                className="flex min-h-11 w-full items-start gap-2.5 rounded-control px-1 py-2 text-left transition hover:bg-raised"
              >
                <span className="num w-[68px] shrink-0 pt-px text-muted">Ano {event.year}</span>
                <MarkGlyph shape={info.shape} tone={info.tone} className="mt-1" />
                <span className="min-w-0 text-ink">
                  <span className="sr-only">{info.labelPt}: </span>
                  {event.descriptionPt}
                </span>
              </button>
            </li>
          ))}
        </ol>
      )}
      <p className="m-0 text-[12px] text-muted">
        A crônica fala só ao pausar. Eventos pessoais ficam na aba Pessoas.
      </p>
    </div>
  );
};
