import React from 'react';
import type { ScenarioConfig } from '../../../engine/types';
import { questionFor } from '../../copy/presetQuestions';
import { cx } from '../../primitives/cx';

/** Pergunta-guia com o resumo dos módulos do modelo pronto (D-03). */
export const QuestionCard: React.FC<{
  preset: ScenarioConfig;
  selected: boolean;
  onSelect: () => void;
}> = ({ preset, selected, onSelect }) => (
  <button
    type="button"
    aria-pressed={selected}
    onClick={onSelect}
    className={cx(
      'flex min-h-14 w-full flex-col gap-1 rounded-control border px-3 py-2.5 text-left transition',
      selected ? 'border-accent bg-raised' : 'border-border bg-surface hover:bg-raised'
    )}
  >
    <span className={cx('text-[14px] leading-snug text-ink', selected && 'font-semibold')}>
      {questionFor(preset)}
    </span>
    <span className="text-[12px] text-muted">
      {preset.government.namePt} · {preset.economy.namePt} · {preset.religiousPolicy.namePt}
    </span>
  </button>
);
