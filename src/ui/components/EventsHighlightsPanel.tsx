import { Award, Search, TrendingDown, TrendingUp } from 'lucide-react';
import React, { useEffect, useMemo, useState } from 'react';
import type { SimulationEvent, YearMetrics } from '../../engine/types';
import { EVENT_TYPE_LABELS_PT } from '../utils/format';

interface EventsHighlightsPanelProps {
  events: SimulationEvent[];
  currentMetrics: YearMetrics | null;
  viewYear: number;
  onSelectPerson: (personId: number) => void;
  onSeekYear: (year: number) => void;
}

type FilterKind = 'all' | 'global' | 'politics' | 'family' | 'economy';
const PAGE_SIZE = 120;

function isSuccessionEvent(e: SimulationEvent): boolean {
  return (
    e.type === 'decree' &&
    (e.metadata?.subtype === 'succession' ||
      e.metadata?.fromRulerId !== undefined ||
      e.descriptionPt.startsWith('Sucessão'))
  );
}

export const EventsHighlightsPanel: React.FC<EventsHighlightsPanelProps> = ({
  events,
  currentMetrics,
  viewYear,
  onSelectPerson,
  onSeekYear,
}) => {
  const [filter, setFilter] = useState<FilterKind>('all');
  const [hideMicroEvents, setHideMicroEvents] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [filter, hideMicroEvents, searchQuery]);

  const matchingEvents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return events
      .filter((e) => e.year <= viewYear)
      .filter((e) => {
        if (hideMicroEvents && (e.type === 'conversion' || e.type === 'migration' || e.type === 'job_change')) {
          return filter === 'economy' && !q ? false : q.length > 0;
        }
        return true;
      })
      .filter((e) => {
        if (filter === 'all') return true;
        if (filter === 'global') return e.type === 'global_event' || e.type === 'civilization_end';
        if (filter === 'politics') return e.type === 'regime_change' || e.type === 'election' || e.type === 'decree';
        if (filter === 'family') return e.type === 'birth' || e.type === 'death' || e.type === 'marriage' || e.type === 'divorce';
        return e.type === 'job_change' || e.type === 'migration' || e.type === 'conversion';
      })
      .filter((e) => {
        if (!q) return true;
        const yearLabel = `ano ${e.year}`;
        const badgeLabel = isSuccessionEvent(e)
          ? 'sucessão'
          : (EVENT_TYPE_LABELS_PT[e.type] ?? e.type).toLowerCase();
        return (
          e.descriptionPt.toLowerCase().includes(q) ||
          badgeLabel.includes(q) ||
          e.type.toLowerCase().includes(q) ||
          yearLabel.includes(q) ||
          String(e.year) === q
        );
      })
      .reverse();
  }, [events, viewYear, filter, hideMicroEvents, searchQuery]);

  const displayedEvents = useMemo(
    () => matchingEvents.slice(0, visibleCount),
    [matchingEvents, visibleCount]
  );

  const hl = currentMetrics?.highlights;

  return (
    <div className="flex h-full flex-col gap-3 overflow-y-auto p-3 text-xs">
      {/* Automatic Year Highlights */}
      {currentMetrics && (
        <div className="space-y-2 rounded-lg border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-950/40">
          <div className="flex items-center justify-between">
            <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
              Destaques do Ano {currentMetrics.year}
            </h3>
            <span className="tabular-nums text-[11px] text-slate-500">
              +{currentMetrics.births} nasc. · −{currentMetrics.deaths} óbitos
            </span>
          </div>

          {hl?.topRiser && (
            <button
              type="button"
              onClick={() => onSelectPerson(hl.topRiser!.personId)}
              className="flex w-full items-start gap-2 rounded-md border border-emerald-500/30 bg-emerald-500/10 p-2 text-left text-[11px] text-emerald-800 hover:bg-emerald-500/15 dark:text-emerald-200"
            >
              <TrendingUp className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>{hl.topRiser.summaryPt}</span>
            </button>
          )}

          {hl?.topFaller && (
            <button
              type="button"
              onClick={() => onSelectPerson(hl.topFaller!.personId)}
              className="flex w-full items-start gap-2 rounded-md border border-rose-500/30 bg-rose-500/10 p-2 text-left text-[11px] text-rose-800 hover:bg-rose-500/15 dark:text-rose-200"
            >
              <TrendingDown className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>{hl.topFaller.summaryPt}</span>
            </button>
          )}

          {hl?.leadFigure && (
            <button
              type="button"
              onClick={() => onSelectPerson(hl.leadFigure!.personId)}
              className="flex w-full items-start gap-2 rounded-md border border-amber-500/30 bg-amber-500/10 p-2 text-left text-[11px] text-amber-900 hover:bg-amber-500/15 dark:text-amber-200"
            >
              <Award className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>
                Principal líder de opinião: <strong>{hl.leadFigure.name}</strong> (
                {hl.leadFigure.dominantIdeologyPt})
              </span>
            </button>
          )}
        </div>
      )}

      {/* Search + Event Filters */}
      <div className="space-y-2">
        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Buscar evento por texto ou ano (ex: pandemia, 15)..."
            aria-label="Buscar eventos por texto ou ano"
            className="w-full rounded-lg border border-slate-300 bg-white py-1.5 pl-8 pr-3 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-1.5">
          <div className="flex flex-wrap gap-1">
            {(
              [
                ['all', 'Todos'],
                ['global', 'Globais'],
                ['politics', 'Política'],
                ['family', 'Família'],
                ['economy', 'Sociedade'],
              ] as Array<[FilterKind, string]>
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                onClick={() => {
                  setFilter(k);
                  if (k === 'economy') setHideMicroEvents(false);
                }}
                className={`rounded-md px-2 py-1 text-[11px] font-medium transition ${
                  filter === k
                    ? 'bg-sky-600 text-white'
                    : 'border border-slate-300 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          <label className="inline-flex cursor-pointer items-center gap-1 text-[10px] text-slate-600 dark:text-slate-300">
            <input
              type="checkbox"
              checked={hideMicroEvents}
              onChange={(e) => setHideMicroEvents(e.target.checked)}
              className="h-3 w-3 rounded border-slate-300 text-sky-600"
            />
            Ocultar micro-eventos
          </label>
          <span className="text-[10px] tabular-nums text-slate-500 dark:text-slate-400">
            Exibindo {displayedEvents.length} de {matchingEvents.length} eventos
          </span>
        </div>
      </div>

      {/* Event Log Feed */}
      <div className="space-y-1.5">
        {displayedEvents.map((ev, idx) => (
          <div
            key={`${ev.year}-${ev.type}-${idx}`}
            className="rounded-lg border border-slate-200 bg-white px-2.5 py-2 dark:border-slate-800 dark:bg-slate-950/40"
          >
            <div className="flex items-center justify-between text-[10px]">
              <button
                type="button"
                onClick={() => onSeekYear(ev.year)}
                className="font-bold tabular-nums text-sky-600 hover:underline dark:text-sky-400"
              >
                Ano {ev.year}
              </button>
              <span className="uppercase tracking-wide text-slate-500 dark:text-slate-400">
                {isSuccessionEvent(ev) ? 'Sucessão' : (EVENT_TYPE_LABELS_PT[ev.type] ?? ev.type)}
              </span>
            </div>
            <p className="mt-0.5 text-[11px] text-slate-700 dark:text-slate-200">
              {ev.descriptionPt}
            </p>
            {ev.personId !== undefined && (
              <button
                type="button"
                onClick={() => onSelectPerson(ev.personId!)}
                className="mt-1 text-[10px] font-medium text-sky-600 hover:underline dark:text-sky-400"
              >
                Ver habitante #{ev.personId}
              </button>
            )}
          </div>
        ))}
        {displayedEvents.length < matchingEvents.length && (
          <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => setVisibleCount((c) => c + PAGE_SIZE)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              Carregar mais (+{Math.min(PAGE_SIZE, matchingEvents.length - displayedEvents.length)})
            </button>
            <button
              type="button"
              onClick={() => setVisibleCount(matchingEvents.length)}
              className="rounded-lg border border-sky-500/40 bg-sky-500/10 px-3 py-1.5 text-[11px] font-semibold text-sky-700 hover:bg-sky-500/20 dark:text-sky-300"
            >
              Mostrar todos ({matchingEvents.length})
            </button>
          </div>
        )}
        {matchingEvents.length === 0 && (
          <div className="rounded-lg border border-dashed border-slate-300 p-4 text-center text-slate-500 dark:border-slate-700">
            Nenhum evento encontrado até o Ano {viewYear} neste filtro/busca.
          </div>
        )}
      </div>
    </div>
  );
};
