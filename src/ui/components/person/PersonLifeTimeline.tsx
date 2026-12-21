import React, { useMemo } from 'react';
import type { PersonStaticMeta } from '../../../engine/types';
import type { SelectedPersonDetails } from '../../hooks/useSimulation';

interface PersonLifeTimelineProps {
  meta: PersonStaticMeta;
  selectedDetails: SelectedPersonDetails | null;
  viewYear: number;
  onSeekYear: (year: number) => void;
}

/** Linha do tempo horizontal da vida da pessoa (D-16: saiu de PersonPanel). */
export const PersonLifeTimeline: React.FC<PersonLifeTimelineProps> = ({ meta, selectedDetails, viewYear, onSeekYear }) => {
  // Build horizontal life timeline milestones
  const timelineMilestones = useMemo(() => {
    const items: Array<{ year: number; label: string; kind: string }> = [
      { year: Math.max(0, meta.birthYear), label: meta.birthYear <= 0 ? `Início (${-meta.birthYear}a)` : 'Nascimento', kind: 'birth' },
    ];
    if (selectedDetails) {
      for (const ev of selectedDetails.events) {
        let short = ev.type === 'marriage'
          ? 'União'
          : ev.type === 'divorce'
            ? 'Divórcio'
            : ev.type === 'birth'
              ? 'Filho(a)'
              : ev.type === 'job_change'
                ? 'Trabalho'
                : ev.type === 'conversion'
                  ? 'Fé'
                  : ev.type === 'migration'
                    ? 'Mudança'
                    : ev.type === 'death'
                      ? 'Óbito'
                      : 'Marco';
        if (ev.type === 'birth' && ev.personId === meta.id) short = 'Nasceu';
        items.push({ year: ev.year, label: short, kind: ev.type });
      }
    }
    return items.sort((a, b) => a.year - b.year);
  }, [meta, selectedDetails]);

  return (
    <div className="rounded-lg border border-border bg-surface p-2.5">
        <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted">
          Linha do tempo da vida
        </div>
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          {timelineMilestones.map((m, idx) => (
            <button
              key={`${m.year}-${m.kind}-${idx}`}
              type="button"
              onClick={() => onSeekYear(m.year)}
              className={`shrink-0 rounded-md border px-2 py-1 text-left transition ${
                m.year === viewYear
                  ? 'border-accent bg-accent/15 text-accent'
                  : 'border-border bg-raised text-ink hover:bg-raised'
              }`}
            >
              <div className="text-[13px] font-bold tabular-nums">Ano {m.year}</div>
              <div className="text-[13px]">{m.label}</div>
            </button>
          ))}
        </div>
      </div>
  );
};
