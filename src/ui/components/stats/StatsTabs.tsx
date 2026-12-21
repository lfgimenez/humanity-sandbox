import { Maximize2 } from 'lucide-react';
import React from 'react';

export type StatsSubTab = 'demography' | 'economy' | 'culture' | 'groups';

interface StatsTabsProps {
  subTab: StatsSubTab;
  onChange: (tab: StatsSubTab) => void;
  /** Sem esta função o botão Expandir não aparece (dentro do modal já está expandido). */
  onExpand?: () => void;
}

/** Barra de categorias dos gráficos, com o botão de expandir (D-16: saiu de FullStatsPanel). */
export const StatsTabs: React.FC<StatsTabsProps> = ({ subTab, onChange, onExpand }) => (
  <div className="flex shrink-0 flex-nowrap items-center justify-between gap-1 border-b border-border bg-raised px-2.5 py-1.5 text-[13px] font-semibold">
    <div className="flex min-w-0 flex-nowrap items-center gap-0.5 overflow-x-auto" role="tablist" aria-label="Categorias de estatísticas">
      {(
        [
          ['demography', 'Demografia'],
          ['economy', 'Economia'],
          ['culture', 'Cultura e política'],
          ['groups', 'Grupos'],
        ] as Array<[StatsSubTab, string]>
      ).map(([id, label]) => (
        <button
          key={id}
          type="button"
          role="tab"
          aria-selected={subTab === id}
          onClick={() => onChange(id)}
          className={`shrink-0 rounded-md px-2 py-1 text-[13px] transition ${
            subTab === id
              ? 'bg-accent text-on-accent'
              : 'text-muted hover:bg-border/70'
          }`}
        >
          {label}
        </button>
      ))}
    </div>

    {onExpand && (
      <button
        type="button"
        onClick={onExpand}
        title="Expandir os gráficos em tela ampla"
        aria-label="Expandir os gráficos"
        className="inline-flex shrink-0 items-center gap-1 rounded-md border border-border bg-surface px-2 py-1 text-[13px] font-semibold text-ink transition hover:bg-raised"
      >
        <Maximize2 className="h-3 w-3" />
        Expandir
      </button>
    )}
  </div>
);
