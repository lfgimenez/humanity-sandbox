import { GitBranch } from 'lucide-react';
import React from 'react';
import type { PersonStaticMeta } from '../../../engine/types';
import type { SelectedPersonDetails } from '../../hooks/useSimulation';
import { TIE_CATEGORY_LABELS, formatNum } from '../../utils/format';

interface PersonGenealogyProps {
  relations: SelectedPersonDetails['relations'] | null;
  personsMetaMap: Map<number, PersonStaticMeta>;
  onSelectPerson: (id: number) => void;
}

const PersonLink: React.FC<{
  id: number;
  metaMap: Map<number, PersonStaticMeta>;
  onSelect: (id: number) => void;
}> = ({ id, metaMap, onSelect }) => (
  <button
    type="button"
    onClick={() => onSelect(id)}
    className="rounded bg-accent/15 px-1.5 py-0.5 font-medium text-accent hover:bg-accent/25"
  >
    {metaMap.get(id)?.name ?? `#${id}`}
  </button>
);

/** Genealogia e rede de laços (D-16: saiu de PersonPanel). */
export const PersonGenealogy: React.FC<PersonGenealogyProps> = ({ relations, personsMetaMap, onSelectPerson }) => (
    <div className="rounded-lg border border-border bg-surface p-2.5">
      <div className="mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted">
        <GitBranch className="h-3.5 w-3.5" />
        Genealogia & Rede de Laços
      </div>

      {relations ? (
        <div className="space-y-2 text-[13px]">
          <div className="flex flex-wrap gap-1.5">
            <span className="text-muted">Pais:</span>
            {relations.parentIds.length === 0 ? (
              <span className="text-muted">Coorte inicial</span>
            ) : (
              relations.parentIds.map((pid) => (
                <PersonLink key={pid} id={pid} metaMap={personsMetaMap} onSelect={onSelectPerson} />
              ))
            )}
          </div>

          {relations.partnerId !== null && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-muted">Cônjuge:</span>
              <PersonLink
                id={relations.partnerId}
                metaMap={personsMetaMap}
                onSelect={onSelectPerson}
              />
            </div>
          )}

          {relations.childrenIds.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-muted">Filhos ({relations.childrenIds.length}):</span>
              {relations.childrenIds.map((cid) => (
                <PersonLink key={cid} id={cid} metaMap={personsMetaMap} onSelect={onSelectPerson} />
              ))}
            </div>
          )}

          {relations.ties.length > 0 && (
            <div className="pt-1">
              <div className="mb-1 text-muted">Laços ({relations.ties.length}):</div>
              <div className="flex flex-wrap gap-1">
                {relations.ties.slice(0, 12).map((t, i) => (
                  <button
                    key={`${t.targetId}-${t.category}-${i}`}
                    type="button"
                    onClick={() => onSelectPerson(t.targetId)}
                    className="rounded border border-border bg-raised px-1.5 py-0.5 text-[13px] text-ink hover:bg-raised"
                  >
                    {personsMetaMap.get(t.targetId)?.firstName ?? `#${t.targetId}`} ·{' '}
                    {TIE_CATEGORY_LABELS[t.category]} ({formatNum(t.strength, 1)})
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="text-muted">Carregando vínculos...</div>
      )}
    </div>
);
