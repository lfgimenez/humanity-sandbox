import { CheckCircle2, ScrollText, X, Zap } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { DECREE_CATALOG } from '../../../engine/decrees';
import type { DecreeId, GlobalEventType, ScheduledEvent, SimulationEvent } from '../../../engine/types';
import { Modal } from '../../primitives';
import { DECREE_COST_SHARE_OF_GDP, DECREE_MIN_INTERVAL_YEARS, decreeStatus, horizonReachedNotice, lastDecreeRefusal } from '../../utils/decreeStatus';
import { formatNum, formatUsdText } from '../../utils/format';

interface LiveDecreesModalProps {
  open: boolean;
  onClose: () => void;
  maxYear: number;
  durationYears: number;
  appliedDecrees: Array<{ year: number; decreeId: DecreeId }>;
  scheduledEvents: ScheduledEvent[];
  /** PIB do último ano simulado e tesouro da cidade: base do custo de cada decreto (M-20). */
  lastGdp: number;
  treasury: number;
  events: SimulationEvent[];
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
  lastGdp,
  treasury,
  events,
  onApplyDecree,
  onInjectEvent,
}) => {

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

  const lastRefusal = lastDecreeRefusal(events);
  const refusal = lastRefusal && lastRefusal.year === maxYear ? lastRefusal : null;
  const clampedEventYear = Math.max(minEventYear, Math.min(durationYears, Math.round(eventYear)));

  return (
    <Modal open={open} onClose={onClose} labelledBy="live-decrees-title" size="2xl">
        <div className="flex items-center justify-between border-b border-border px-5 py-3">
          <div className="flex items-center gap-2">
            <ScrollText className="h-4 w-4 text-good" />
            <h2 id="live-decrees-title" className="text-sm font-bold text-ink">
              Decretos e eventos (Ano {maxYear})
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar modal de decretos e eventos"
            className="rounded-lg p-1 text-muted hover:bg-raised"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto p-5 text-[13px]">
          {/* Decrees */}
          <div>
            <h3 className="mb-2 text-[11px] font-bold uppercase tracking-wider text-muted">
              Aprovar Decretos Imediatos
            </h3>
            <p className="mb-2 text-[13px] text-muted">
              Cada decreto custa {formatNum(DECREE_COST_SHARE_OF_GDP * 100, 0)}% do PIB do último ano (
              {formatUsdText(DECREE_COST_SHARE_OF_GDP * Math.max(0, lastGdp))}), pago pelo tesouro, e só pode
              ser repetido depois de {DECREE_MIN_INTERVAL_YEARS} anos.
            </p>
            {horizonReached && (
              <p className="mb-2 rounded-lg border border-warn/30 bg-warn/10 px-3 py-2 text-[13px] text-warn">
                {horizonReachedNotice(durationYears)}
              </p>
            )}
            {refusal && (
              <p role="alert" className="mb-2 rounded-lg border border-warn/30 bg-warn/10 px-3 py-2 text-[13px] text-warn">
                {refusal.descriptionPt}
              </p>
            )}
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {Object.values(DECREE_CATALOG).map((d) => {
                const count = appliedDecrees.filter((a) => a.decreeId === d.id).length;
                const status = decreeStatus(appliedDecrees, maxYear, d.id, lastGdp, treasury);
                const blocked = status.availableFromYear !== null || horizonReached;
                return (
                  <div
                    key={d.id}
                    className="flex flex-col justify-between rounded-lg border border-border p-2.5"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-ink">{d.namePt}</span>
                        {count > 0 && (
                          <span className="inline-flex items-center gap-0.5 rounded bg-good/15 px-1.5 py-0.5 text-[13px] font-semibold text-good">
                            <CheckCircle2 className="h-2.5 w-2.5" />
                            {count}×
                          </span>
                        )}
                      </div>
                      <p className="mt-1 text-[13px] text-muted">
                        {d.descriptionPt}
                      </p>
                    </div>
                    {horizonReached ? (
                      <p className="mt-2.5 text-[13px] font-semibold text-warn">
                        Indisponível: horizonte atingido
                      </p>
                    ) : blocked ? (
                      <p className="mt-2.5 text-[13px] font-semibold text-warn">
                        Disponível a partir do Ano {status.availableFromYear}
                      </p>
                    ) : status.funded < 1 ? (
                      <p className="mt-2.5 text-[13px] text-warn">
                        O tesouro cobre {formatNum(status.funded * 100, 0)}% do custo: o efeito sai proporcional.
                      </p>
                    ) : null}
                    <button
                      type="button"
                      disabled={blocked}
                      onClick={() => onApplyDecree(d.id)}
                      className="mt-2.5 rounded-md bg-good px-2.5 py-1 text-[13px] font-semibold text-on-accent transition hover:bg-good disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      Aprovar no Ano {maxYear}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Live Event Injection */}
          <div className="border-t border-border pt-4">
            <div className="mb-2 flex items-center gap-1.5">
              <Zap className="h-3.5 w-3.5 text-accent" />
              <h3 className="text-[11px] font-bold uppercase tracking-wider text-muted">
                Injetar Evento Global (Ano {minEventYear} a {durationYears})
              </h3>
            </div>
            {horizonReached ? (
              <p className="rounded-lg border border-warn/30 bg-warn/10 px-3 py-2 text-[13px] text-warn">
                {horizonReachedNotice(durationYears)}
              </p>
            ) : (
              <div className="flex flex-wrap items-end gap-2">
                <label>
                  <span className="mb-1 block text-[13px] text-muted">Ano</span>
                  <input
                    type="number"
                    min={minEventYear}
                    max={durationYears}
                    value={clampedEventYear}
                    onChange={(e) => setEventYear(Number(e.target.value) || minEventYear)}
                    className="w-24 rounded border border-control bg-surface px-2 py-1.5 tabular-nums"
                  />
                </label>
                <label className="flex-1">
                  <span className="mb-1 block text-[13px] text-muted">Tipo de Evento</span>
                  <select
                    value={eventType}
                    onChange={(e) => setEventType(e.target.value as GlobalEventType)}
                    className="w-full rounded border border-control bg-surface px-2 py-1.5"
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
                  className="rounded-lg bg-accent px-3.5 py-1.5 font-semibold text-on-accent hover:bg-accent"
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
                      className="rounded border border-accent/30 bg-accent/10 px-2 py-0.5 text-[13px] text-accent"
                    >
                      Ano {s.year}: {s.type}
                    </span>
                  ))}
              </div>
            )}
          </div>
        </div>
      </Modal>
  );
};
