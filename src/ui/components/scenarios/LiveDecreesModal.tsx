import { CheckCircle2, ScrollText, X, Zap } from 'lucide-react';
import React, { useEffect, useRef, useState } from 'react';
import { DECREE_CATALOG } from '../../../engine/decrees';
import type { DecreeId, GlobalEventType, ScheduledEvent } from '../../../engine/types';
import { useAccessibleModal } from '../../hooks/useAccessibleModal';

interface LiveDecreesModalProps {
  open: boolean;
  onClose: () => void;
  maxYear: number;
  durationYears: number;
  appliedDecrees: Array<{ year: number; decreeId: DecreeId }>;
  scheduledEvents: ScheduledEvent[];
  onApplyDecree: (decreeId: DecreeId) => void;
  onInjectEvent: (event: ScheduledEvent) => void;
}

const INJECTABLE_EVENTS: Array<{ type: GlobalEventType; label: string }> = [
  { type: 'pandemic', label: 'Pandemia' },
  { type: 'drought', label: 'Seca / Safra ruim' },
  { type: 'economic_crisis', label: 'Crise econômica' },
  { type: 'tech_boom', label: 'Boom tecnológico' },
  { type: 'medical_advance', label: 'Avanço médico' },
  { type: 'natural_disaster', label: 'Desastre natural' },
  { type: 'internal_conflict', label: 'Conflito interno' },
];

export const LiveDecreesModal: React.FC<LiveDecreesModalProps> = ({
  open,
  onClose,
  maxYear,
  durationYears,
  appliedDecrees,
  scheduledEvents,
  onApplyDecree,
  onInjectEvent,
}) => {
  const modalRef = useRef<HTMLDivElement>(null);
  useAccessibleModal(open, modalRef, onClose);

  const horizonReached = maxYear >= durationYears;
  const minEventYear = Math.min(durationYears, maxYear + 1);
  const [eventYear, setEventYear] = useState(minEventYear);
  const [eventType, setEventType] = useState<GlobalEventType>('pandemic');

  useEffect(() => {
    if (open) {
      setEventYear((prev) => Math.max(minEventYear, Math.min(durationYears, prev || minEventYear)));
    }
  }, [open, minEventYear, durationYears]);

  if (!open) return null;

  const clampedEventYear = Math.max(minEventYear, Math.min(durationYears, Math.round(eventYear)));

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="live-decrees-title"
    >
      <div
        ref={modalRef}
        tabIndex={-1}
        className="flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl focus:outline-none dark:border-slate-700 dark:bg-slate-900"
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <ScrollText className="h-4 w-4 text-emerald-500" />
            <h2 id="live-decrees-title" className="text-sm font-bold text-slate-900 dark:text-white">
              Decretos ao Vivo & Injeção de Eventos (Ano {maxYear})
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar modal de decretos e eventos"
            className="rounded-lg p-1 text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto p-5 text-xs">
          {/* Decrees */}
          <div>
            <h3 className="mb-2 text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Aprovar Decretos Imediatos
            </h3>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {Object.values(DECREE_CATALOG).map((d) => {
                const count = appliedDecrees.filter((a) => a.decreeId === d.id).length;
                return (
                  <div
                    key={d.id}
                    className="flex flex-col justify-between rounded-lg border border-slate-200 p-2.5 dark:border-slate-800"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-slate-900 dark:text-white">{d.namePt}</span>
                        {count > 0 && (
                          <span className="inline-flex items-center gap-0.5 rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-600 dark:text-emerald-300">
                            <CheckCircle2 className="h-2.5 w-2.5" />
                            {count}×
                          </span>
                        )}
                      </div>
                      <p className="mt-1 text-[11px] text-slate-600 dark:text-slate-400">
                        {d.descriptionPt}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onApplyDecree(d.id)}
                      className="mt-2.5 rounded-md bg-emerald-600 px-2.5 py-1 text-[11px] font-semibold text-white transition hover:bg-emerald-500"
                    >
                      Aprovar no Ano {maxYear}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Live Event Injection */}
          <div className="border-t border-slate-200 pt-4 dark:border-slate-800">
            <div className="mb-2 flex items-center gap-1.5">
              <Zap className="h-3.5 w-3.5 text-purple-500" />
              <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Injetar Evento Global (Ano {minEventYear} a {durationYears})
              </h3>
            </div>
            {horizonReached ? (
              <p className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-700 dark:text-amber-300">
                Horizonte da simulação ({durationYears} anos) já atingido. Aumente a duração em
                Configurar ou reinicie para agendar novos eventos.
              </p>
            ) : (
              <div className="flex flex-wrap items-end gap-2">
                <label>
                  <span className="mb-1 block text-[10px] text-slate-500">Ano</span>
                  <input
                    type="number"
                    min={minEventYear}
                    max={durationYears}
                    value={clampedEventYear}
                    onChange={(e) => setEventYear(Number(e.target.value) || minEventYear)}
                    className="w-24 rounded border border-slate-300 bg-white px-2 py-1.5 tabular-nums dark:border-slate-700 dark:bg-slate-800"
                  />
                </label>
                <label className="flex-1">
                  <span className="mb-1 block text-[10px] text-slate-500">Tipo de Evento</span>
                  <select
                    value={eventType}
                    onChange={(e) => setEventType(e.target.value as GlobalEventType)}
                    className="w-full rounded border border-slate-300 bg-white px-2 py-1.5 dark:border-slate-700 dark:bg-slate-800"
                  >
                    {INJECTABLE_EVENTS.map((ev) => (
                      <option key={ev.type} value={ev.type}>
                        {ev.label}
                      </option>
                    ))}
                  </select>
                </label>
                <button
                  type="button"
                  onClick={() => {
                    if (clampedEventYear <= maxYear || clampedEventYear > durationYears) return;
                    onInjectEvent({
                      year: clampedEventYear,
                      type: eventType,
                    });
                  }}
                  className="rounded-lg bg-purple-600 px-3.5 py-1.5 font-semibold text-white hover:bg-purple-500"
                >
                  Injetar Evento
                </button>
              </div>
            )}

            {scheduledEvents.filter((s) => s.year > maxYear).length > 0 && (
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {scheduledEvents
                  .filter((s) => s.year > maxYear)
                  .map((s, i) => (
                    <span
                      key={`${s.year}-${s.type}-${i}`}
                      className="rounded border border-purple-500/30 bg-purple-500/10 px-2 py-0.5 text-[11px] text-purple-700 dark:text-purple-300"
                    >
                      Ano {s.year}: {s.type}
                    </span>
                  ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
