import { Plus, Trash2 } from 'lucide-react';
import React, { useState } from 'react';
import type {
  EventProbabilities,
  GlobalEventType,
  ResidentialDistrictId,
  ScenarioConfig,
  ScheduledEvent,
} from '../../../engine/types';
import { Button } from '../../primitives/Button';
import { Select } from '../../primitives/Select';
import { DISTRICT_LABELS } from '../../utils/format';
import { EVENT_KEYS, EVENT_LABELS_PT } from './scenarioDraft';
import { ParamSlider } from './ParamSlider';

const DISTRICTS: ResidentialDistrictId[] = ['center', 'industrial', 'popular', 'upscale', 'agricultural'];

/** Chance anual de cada evento e agenda de eventos em anos fixos. */
export const EventsControls: React.FC<{
  draft: ScenarioConfig;
  base: ScenarioConfig;
  onChange: (next: ScenarioConfig) => void;
}> = ({ draft, base, onChange }) => {
  const [year, setYear] = useState(25);
  const [type, setType] = useState<GlobalEventType>('pandemic');
  const [district, setDistrict] = useState<ResidentialDistrictId>('popular');

  const setProb = (k: keyof EventProbabilities, v: number) =>
    onChange({ ...draft, eventProbabilities: { ...draft.eventProbabilities, [k]: v } });

  const add = () => {
    const ev: ScheduledEvent = {
      year: Math.max(1, Math.min(draft.durationYears, Math.round(year))),
      type,
      ...(type === 'natural_disaster' ? { targetDistrict: district } : {}),
    };
    onChange({
      ...draft,
      scheduledEvents: [...draft.scheduledEvents, ev].sort((a, b) => a.year - b.year),
    });
  };

  return (
    <div className="space-y-4">
      <div>
        <h4 className="mb-2 text-[13px] font-semibold text-ink">Chance de cada evento por ano</h4>
        <div className="grid gap-3 sm:grid-cols-2">
          {EVENT_KEYS.map((k) => (
            <ParamSlider
              key={k}
              label={EVENT_LABELS_PT[k]}
              value={draft.eventProbabilities[k]}
              reference={base.eventProbabilities[k] ?? null}
              effect=""
              max={0.35}
              step={0.01}
              onChange={(v) => setProb(k, v)}
            />
          ))}
        </div>
      </div>

      <div className="border-t border-border pt-3">
        <h4 className="mb-2 text-[13px] font-semibold text-ink">Marcar um evento para um ano</h4>
        <div className="flex flex-wrap items-end gap-2">
          <label className="grid gap-1 text-[12px] text-muted">
            Ano
            <input
              type="number"
              min={1}
              max={draft.durationYears}
              value={year}
              onChange={(e) => setYear(Number(e.target.value) || 1)}
              className="num min-h-9 w-20 rounded-control border border-control bg-surface px-2 text-[13px] text-ink"
            />
          </label>
          <label className="grid min-w-40 flex-1 gap-1 text-[12px] text-muted">
            Evento
            <Select value={type} onChange={(e) => setType(e.target.value as GlobalEventType)}>
              {[...EVENT_KEYS, 'internal_conflict' as const].map((k) => (
                <option key={k} value={k}>
                  {EVENT_LABELS_PT[k]}
                </option>
              ))}
            </Select>
          </label>
          {type === 'natural_disaster' && (
            <label className="grid gap-1 text-[12px] text-muted">
              Distrito
              <Select value={district} onChange={(e) => setDistrict(e.target.value as ResidentialDistrictId)}>
                {DISTRICTS.map((d) => (
                  <option key={d} value={d}>
                    {DISTRICT_LABELS[d]}
                  </option>
                ))}
              </Select>
            </label>
          )}
          <Button variant="secondary" onClick={add}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            Marcar
          </Button>
        </div>
        {draft.scheduledEvents.length > 0 && (
          <ul className="mt-3 space-y-1">
            {draft.scheduledEvents.map((ev, i) => (
              <li
                key={`${ev.year}-${ev.type}-${i}`}
                className="flex items-center justify-between rounded-control border border-border px-3 py-1.5 text-[13px]"
              >
                <span>
                  <strong className="num">Ano {ev.year}</strong> · {EVENT_LABELS_PT[ev.type]}
                  {ev.targetDistrict ? ` (${DISTRICT_LABELS[ev.targetDistrict]})` : ''}
                </span>
                <button
                  type="button"
                  aria-label={`Remover o evento do ano ${ev.year}`}
                  onClick={() =>
                    onChange({ ...draft, scheduledEvents: draft.scheduledEvents.filter((_, j) => j !== i) })
                  }
                  className="inline-flex h-8 w-8 items-center justify-center rounded-control text-bad hover:bg-raised"
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
};
