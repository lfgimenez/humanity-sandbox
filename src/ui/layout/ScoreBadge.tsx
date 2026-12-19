import React from 'react';
import { gradeLabelForScore, SCORE_NAMES_PT, SINGLE_SEED_NOTE_PT } from '../../engine/scoring';
import { TOY_MODEL_NOTE_PT } from '../copy/toyModel';
import { Popover } from '../primitives/Popover';
import { formatNum } from '../utils/format';

export interface ScoreBadgePillar {
  key: string;
  labelPt: string;
  weight: number;
  score: number;
}

export interface ScoreBadgeProps {
  /** Nulo no Ano 0: a nota só aparece depois da primeira simulação. */
  overall: number | null;
  viewYear: number;
  pillars: ScoreBadgePillar[];
  /** Quando existe, o clique abre a aba Nota. Sem ele, abre o resumo dos pilares aqui mesmo. */
  onOpen?: () => void;
}

/** Nota do cenário: número grande, conceito por extenso e a ressalva de que é uma história só. */
export const ScoreBadge: React.FC<ScoreBadgeProps> = ({ overall, viewYear, pillars, onOpen }) => {
  const grade = overall === null ? '' : gradeLabelForScore(overall);
  const bad = overall !== null && overall < 4.5;

  const body = (tp?: Record<string, unknown>) => (
    <button
      type="button"
      {...tp}
      onClick={onOpen ?? (tp?.onClick as (() => void) | undefined)}
      title={`Ver como a nota é calculada. ${TOY_MODEL_NOTE_PT}`}
      className="flex h-full w-full min-w-0 flex-col gap-1 bg-raised px-4 py-3 text-left transition hover:brightness-95"
    >
      <span className="label truncate text-muted">{SCORE_NAMES_PT.scenario} · {viewYear} anos</span>
      {overall === null ? (
        <>
          <span className="num text-[26px] font-medium leading-8 text-muted">—</span>
          <span className="text-[12px] text-muted">Aparece depois da primeira simulação</span>
        </>
      ) : (
        <>
          <span className="flex items-baseline gap-2">
            <span className={`num text-[26px] font-medium leading-8 ${bad ? 'text-bad' : 'text-accent'}`}>
              {formatNum(overall, 1)}
            </span>
            <span className="text-[13px] font-semibold text-ink">{grade}</span>
          </span>
          <span className="text-[12px] text-muted">
            {SINGLE_SEED_NOTE_PT.charAt(0).toUpperCase() + SINGLE_SEED_NOTE_PT.slice(1)}
          </span>
        </>
      )}
    </button>
  );

  const cell =
    'order-first flex min-w-0 flex-none basis-[150px] md:order-none md:basis-auto md:col-span-1 md:col-start-4 md:row-span-2 md:row-start-1 xl:col-start-7 xl:row-span-1 2xl:col-start-8';
  if (onOpen) return <div className={cell}>{body()}</div>;

  return (
    <div className={cell}>
      <Popover
        label="Decomposição da nota"
        className="flex w-full"
        panelClassName="w-72"
        trigger={(tp) => body(tp as unknown as Record<string, unknown>)}
      >
        {() => (
          <div className="space-y-1.5">
            <p className="font-semibold text-ink">Seis pilares da nota</p>
            {pillars.map((p) => (
              <div key={p.key} className="space-y-0.5">
                <div className="flex justify-between text-[13px]">
                  <span className="text-muted">
                    {p.labelPt} ({Math.round(p.weight * 100)}%)
                  </span>
                  <strong className="num text-ink">{formatNum(p.score, 1)}</strong>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-pill bg-raised">
                  <div className="h-full rounded-pill bg-accent" style={{ width: `${Math.min(100, p.score * 10)}%` }} />
                </div>
              </div>
            ))}
          </div>
        )}
      </Popover>
    </div>
  );
};
