import React from 'react';
import type { ScenarioScoreResult } from '../../../engine/types';
import type { WaterfallStep } from '../../narrative/reportInsights';
import { formatNum, formatSigned } from '../../utils/format';

/** R3: cascata da nota em barras flutuantes numa escala de 0 a 10. */
export const ScoreWaterfall: React.FC<{ steps: WaterfallStep[]; score: ScenarioScoreResult }> = ({
  steps,
  score,
}) => {
  let cumulative = 0;
  const rows = steps.map((step) => {
    const from = step.kind === 'total' ? 0 : cumulative;
    const to = step.kind === 'total' ? step.value : cumulative + step.value;
    if (step.kind !== 'total') cumulative = to;
    return { step, from, to };
  });
  const pct = (v: number) => `${Math.max(0, Math.min(100, v * 10))}%`;

  return (
    <div>
      <p className="m-0 mb-2 text-muted">
        Cada pilar mistura o estado final (média dos últimos 20 anos, peso 60%) e a trajetória (todos os anos,
        peso 40%). Os pontos dos pilares somam a média ponderada; os descontos levam até a nota.
      </p>
      <ul className="m-0 flex list-none flex-col gap-1.5 p-0" aria-label="Cascata da nota">
        {rows.map(({ step, from, to }) => {
          const pillar = score.pillars.find((p) => p.key === step.key);
          const left = Math.min(from, to);
          const width = Math.abs(to - from);
          const tone =
            step.kind === 'total' ? 'bg-accent' : step.kind === 'deduction' ? 'bg-bad' : 'bg-accent/50';
          return (
            <li
              key={step.key}
              title={pillar?.descriptionPt}
              className="grid grid-cols-[minmax(0,1.3fr)_minmax(0,2fr)_64px] items-center gap-2.5"
            >
              <span className={step.kind === 'total' ? 'font-semibold text-ink' : 'text-ink'}>
                {step.labelPt}
                {pillar && (
                  <span className="text-muted">
                    {' '}
                    · nota {formatNum(pillar.score, 1)} · peso {Math.round(pillar.weight * 100)}%
                  </span>
                )}
              </span>
              <span aria-hidden="true" className="relative h-2.5 rounded-pill bg-raised">
                <span
                  className={`absolute top-0 h-full rounded-pill ${tone}`}
                  style={{ left: pct(left), width: pct(width) }}
                />
              </span>
              <span
                className={`text-right tabular-nums ${
                  step.kind === 'total' ? 'font-bold text-ink' : step.kind === 'deduction' ? 'text-bad' : 'text-ink'
                }`}
              >
                {step.kind === 'total' ? formatNum(step.value, 2) : formatSigned(step.value, 2)}
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
};
