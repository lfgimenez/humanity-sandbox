import { Search } from 'lucide-react';
import React from 'react';
import type { PersonStaticMeta, PersonYearSnapshot } from '../../../engine/types';
import { DISTRICT_LABELS } from '../../utils/format';

interface PersonSearchProps {
  query: string;
  onChangeQuery: (query: string) => void;
  livingList: PersonYearSnapshot[];
  pinnedIds: number[];
  personsMetaMap: Map<number, PersonStaticMeta>;
  selectedPersonId: number | null;
  onSelectPerson: (id: number) => void;
}

/** Busca de habitantes e atalhos para os acompanhados (D-16: saiu de PersonPanel). */
export const PersonSearch: React.FC<PersonSearchProps> = ({
  query,
  onChangeQuery,
  livingList,
  pinnedIds,
  personsMetaMap,
  selectedPersonId,
  onSelectPerson,
}) => (
    <div className="space-y-2 rounded-lg border border-control bg-raised p-2.5">
      <div className="flex items-center gap-1.5">
        <Search className="h-3.5 w-3.5 text-muted" />
        <input
          type="text"
          value={query}
          onChange={(e) => onChangeQuery(e.target.value)}
          placeholder="Buscar habitante por nome, país ou distrito..."
          aria-label="Buscar habitante por nome, país ou distrito"
          className="w-full bg-transparent text-[13px] text-ink placeholder:text-muted focus:outline-none"
        />
      </div>

      {pinnedIds.length > 0 && (
        <div className="flex flex-wrap items-center gap-1 pt-1">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-warn">
            Acompanhados:
          </span>
          {pinnedIds.map((id) => {
            const m = personsMetaMap.get(id);
            const active = id === selectedPersonId;
            return (
              <button
                key={id}
                type="button"
                onClick={() => onSelectPerson(id)}
                className={`rounded-full px-2 py-0.5 text-[13px] font-medium transition ${
                  active
                    ? 'bg-accent text-on-accent'
                    : 'bg-surface text-muted ring-1 ring-border hover:bg-raised'
                }`}
              >
                {m?.firstName ?? `#${id}`}
              </button>
            );
          })}
        </div>
      )}

      {query.trim().length > 0 && (
        <div className="max-h-32 space-y-1 overflow-y-auto pt-1">
          {livingList.map((s) => {
            const m = personsMetaMap.get(s.personId);
            return (
              <button
                key={s.personId}
                type="button"
                aria-label={`Selecionar ${m?.name ?? `Pessoa #${s.personId}`}, ${s.age} anos, distrito ${DISTRICT_LABELS[s.district]}`}
                onClick={() => {
                  onSelectPerson(s.personId);
                  onChangeQuery('');
                }}
                className="flex w-full items-center justify-between rounded px-2 py-1 text-left hover:bg-border/70"
              >
                <span className="font-medium text-ink">
                  {m?.name ?? `#${s.personId}`} ({s.age}a)
                </span>
                <span className="text-[13px] text-muted">{DISTRICT_LABELS[s.district]}</span>
              </button>
            );
          })}
          {livingList.length === 0 && (
            <div className="px-2 py-1 text-muted">Nenhum habitante encontrado.</div>
          )}
        </div>
      )}
    </div>
);
