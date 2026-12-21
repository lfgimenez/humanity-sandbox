import React from 'react';
import { SCORE_NAMES_PT, SINGLE_SEED_NOTE_PT } from '../../engine/scoring';
import type { ScenarioConfig, ScenarioScoreResult } from '../../engine/types';
import { TOY_MODEL_NOTE_PT } from '../copy/toyModel';
import { useSeedBand } from '../hooks/useSeedBand';
import { Button } from '../primitives/Button';
import { formatNum } from '../utils/format';
import { scoreDecomposition } from './scoreDecomposition';

interface ScoreTabProps {
  scenario: ScenarioConfig;
  score: ScenarioScoreResult | null;
  viewYear: number;
  onOpenCompare: () => void;
}

/** Nota explicada (D-04): definição, estado final, trajetória, descontos e seis pilares com peso. */
/** Pilar abaixo desta nota ganha a barra em âmbar, como no protótipo. */
const WEAK_PILLAR_BELOW = 6;

export const ScoreTab: React.FC<ScoreTabProps> = ({ scenario, score, viewYear, onOpenCompare }) => {
  const band = useSeedBand(scenario);
  if (!score || viewYear === 0) {
    return <p className="p-[18px] text-muted">Aperte Reproduzir para gerar a primeira nota. A {SCORE_NAMES_PT.scenario.toLowerCase()} só existe depois de simular.</p>;
  }
  const parts = scoreDecomposition(score);
  const bad = score.overall < 4.5;

  return (
    <div className="flex flex-col gap-4 p-[18px]">
      <div className="flex flex-wrap items-baseline gap-x-2.5">
        <span className={`num text-[40px] font-medium leading-none ${bad ? 'text-bad' : 'text-accent'}`}>
          {formatNum(score.overall, 1)}
        </span>
        <span className="text-[15px] font-semibold text-ink">{score.gradeLabelPt}</span>
        <span className="text-[12px] text-muted">de 0 a 10</span>
      </div>
      <p className="m-0 text-muted">
        Resume {viewYear} {viewYear === 1 ? 'ano' : 'anos'} em um número. Cada pilar junta o estado final (média dos
        últimos 20 anos, peso 60%) e a trajetória (média de todos os anos, peso 40%). A nota é a média ponderada dos
        pilares, com os pesos do perfil Equilibrado, menos os descontos.
      </p>

      <div className="grid grid-cols-3 gap-2" aria-label="Conta da nota">
        <ScoreBox label="Pilares" value={parts.pillars} note="média ponderada" />
        <ScoreBox
          label="Descontos"
          value={parts.deductions > 0 ? -parts.deductions : 0}
          note="regime e população"
          title="Descontos: trocas de regime por século, contração severa da população e o teto de 1,5 quando a população acaba"
        />
        <ScoreBox label="Nota" value={parts.overall} note="pilares − descontos" />
      </div>

      <ul className="m-0 flex list-none flex-col gap-2.5 p-0">
        {score.pillars.map((p) => (
          <li
            key={p.key}
            title={p.descriptionPt}
            className="grid grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_36px] items-center gap-2.5"
          >
            <span>
              {p.labelPt} <span className="text-muted">{Math.round(p.weight * 100)}%</span>
            </span>
            <span aria-hidden="true" className="h-2 overflow-hidden rounded-pill bg-raised">
              <span
                className={`block h-full rounded-pill ${p.score < WEAK_PILLAR_BELOW ? 'bg-warn' : 'bg-accent'}`}
                style={{ width: `${Math.min(100, Math.max(0, p.score * 10))}%` }}
              />
            </span>
            <span className="num text-right text-ink">{formatNum(p.score, 1)}</span>
          </li>
        ))}
      </ul>

      <div className="rounded-card border border-border bg-raised p-3.5">
        {band.summary ? (
          <div role="status" className="mb-2 text-ink">
            <p className="m-0">
              Em {band.summary.n} sementes, {band.years} anos: mediana{' '}
              <strong className="num">{formatNum(band.summary.median, 1)}</strong>, faixa p10–p90 de{' '}
              <strong className="num">{formatNum(band.summary.p10, 1)}</strong> a{' '}
              <strong className="num">{formatNum(band.summary.p90, 1)}</strong>.
            </p>
            {band.summary.extinctShare > 0 && (
              <p className="m-0 mt-1 text-muted">
                A população se extinguiu em {formatNum(band.summary.extinctShare * 100, 0)}% das sementes.
              </p>
            )}
          </div>
        ) : (
          <p className="m-0 mb-2 text-ink">
            Esta nota vem de uma semente: {SINGLE_SEED_NOTE_PT}. Outra semente conta outra história.
          </p>
        )}
        {band.status === 'error' && (
          <p role="alert" className="m-0 mb-2 text-bad">
            {band.error}
          </p>
        )}
        {band.status === 'cancelled' && <p className="m-0 mb-2 text-muted">Cálculo cancelado.</p>}
        <div className="flex flex-wrap gap-2">
          {band.status === 'running' ? (
            <Button variant="secondary" onClick={band.cancel}>
              Cancelar ({band.completed} de {band.total})
            </Button>
          ) : (
            <Button variant="primary" onClick={band.run}>
              {band.summary ? 'Calcular de novo' : `Calcular a faixa em ${band.total} sementes`}
            </Button>
          )}
          <Button variant="secondary" onClick={onOpenCompare}>
            Comparar com outros cenários
          </Button>
        </div>
      </div>

      <p className="m-0 text-[12px] text-muted">
        {TOY_MODEL_NOTE_PT}
      </p>
    </div>
  );
};

const ScoreBox: React.FC<{ label: string; value: number; note: string; title?: string }> = ({
  label,
  value,
  note,
  title,
}) => (
  <div title={title} className="min-w-0 rounded-control border border-border p-2.5">
    <div className="label truncate">{label}</div>
    <div className="num text-[18px] text-ink">{formatNum(value, 2)}</div>
    <div className="text-[12px] text-muted">{note}</div>
  </div>
);
