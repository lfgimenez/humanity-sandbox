import React, { useEffect, useRef, useState } from 'react';
import { SimulationWorkerClient } from '../../../engine/workerClient';
import type { ScenarioConfig, YearMetrics } from '../../../engine/types';
import { SCENARIO_PRESETS } from '../../../scenarios/presets';
import { Badge } from '../../primitives/Badge';
import { Button } from '../../primitives/Button';
import { Card } from '../../primitives/Card';
import { formatNum, formatSigned } from '../../utils/format';
import {
  VALIDATION_SEEDS,
  VALIDATION_YEARS,
  type ValidationCell,
  type ValidationRow,
  evaluateValidation,
  summarizeValidation,
} from './validationModel';

/** Roda o baseline por 50 anos num worker próprio e devolve a série de métricas. */
async function runBaseline(seed: number): Promise<YearMetrics[]> {
  const baseline = SCENARIO_PRESETS.baseline;
  if (!baseline) throw new Error('O cenário baseline não existe.');
  const scenario: ScenarioConfig = { ...baseline, seed, durationYears: 50 };
  const client = new SimulationWorkerClient();
  try {
    await client.init(scenario);
    const done = await client.run(50);
    return done.metrics;
  } finally {
    client.terminate();
  }
}

function CellView({ cell, digits }: { cell: ValidationCell; digits: number }) {
  const pct = Math.round(cell.deviation * 100);
  return (
    <td className="px-2 py-2 align-top">
      <div className="num text-[15px] text-ink">{formatNum(cell.value, digits)}</div>
      <div className="num text-[12px] text-muted">
        de {formatNum(cell.min, digits)} a {formatNum(cell.max, digits)}
      </div>
      <div className="mt-1 flex flex-wrap items-center gap-1.5">
        <span className="num text-[12px] text-muted">{formatSigned(pct)}%</span>
        <Badge tone={cell.status === 'dentro' ? 'good' : 'warn'}>{cell.status === 'dentro' ? 'Dentro da faixa' : 'Fora da faixa'}</Badge>
      </div>
    </td>
  );
}

/** Modo validação (F-07): o baseline nos anos 0 e 50 contra referências do mundo real. */
export const ValidationScreen: React.FC = () => {
  const [rows, setRows] = useState<ValidationRow[] | null>(null);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const aliveRef = useRef(true);

  useEffect(() => {
    aliveRef.current = true;
    return () => {
      aliveRef.current = false;
    };
  }, []);

  const run = async () => {
    setRunning(true);
    setError(null);
    try {
      const series: YearMetrics[][] = [];
      for (const seed of VALIDATION_SEEDS) series.push(await runBaseline(seed));
      if (aliveRef.current) setRows(evaluateValidation(series));
    } catch (err) {
      if (aliveRef.current) setError(err instanceof Error ? err.message : 'A validação falhou.');
    } finally {
      if (aliveRef.current) setRunning(false);
    }
  };

  const summary = rows ? summarizeValidation(rows) : null;

  return (
    <div className="mx-auto grid w-full max-w-[1100px] gap-4 p-4 sm:p-5">
      <header>
        <div className="label">Comparar · validação</div>
        <h2 className="m-0 mt-1 text-[22px] font-semibold text-ink">O modelo parte de um mundo parecido com o real?</h2>
        <p className="m-0 mt-1 max-w-[70ch] text-[13px] text-muted">
          Roda o cenário Baseline por 50 anos em {VALIDATION_SEEDS.length} sementes e compara cinco indicadores, no Ano 0 e no
          Ano 50, com valores de referência do mundo real. O desvio mostra onde o modelo se afasta da realidade. Ele não prova
          que o modelo prevê nada.
        </p>
      </header>

      <Card as="section" aria-label="Rodar a validação" className="flex flex-wrap items-center gap-3 p-4">
        <Button variant="primary" disabled={running} onClick={() => void run()}>
          {rows ? 'Rodar de novo' : `Rodar o Baseline em ${VALIDATION_SEEDS.length} sementes`}
        </Button>
        <span role="status" className="text-[13px] text-muted">
          {running ? 'Rodando o Baseline por 50 anos…' : ''}
          {error ? <span className="text-bad">{error}</span> : null}
          {summary && !running
            ? `Ano 0: ${summary[0].inside} de ${summary[0].total} indicadores dentro da faixa. Ano 50: ${summary[50].inside} de ${summary[50].total}.`
            : ''}
        </span>
      </Card>

      {rows && (
        <Card as="section" aria-label="Resultado da validação" className="overflow-x-auto p-0">
          <table className="w-full min-w-[640px] border-collapse text-[13px]">
            <caption className="sr-only">
              Indicadores do Baseline nos anos {VALIDATION_YEARS.join(' e ')}, com a referência do mundo real e o desvio
            </caption>
            <thead>
              <tr className="border-b border-border text-left">
                <th scope="col" className="label px-3 py-2">
                  Indicador
                </th>
                <th scope="col" className="label px-2 py-2">
                  Referência
                </th>
                {VALIDATION_YEARS.map((y) => (
                  <th key={y} scope="col" className="label px-2 py-2">
                    Ano {y} (mediana e faixa)
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.reference.id} className="border-b border-border last:border-b-0">
                  <th scope="row" className="px-3 py-2 text-left align-top font-normal">
                    <div className="font-medium text-ink">{row.reference.label}</div>
                    <div className="text-[12px] text-muted">{row.reference.unit}</div>
                  </th>
                  <td className="px-2 py-2 align-top">
                    <div className="num text-[15px] text-ink">{formatNum(row.reference.ref, row.reference.digits)}</div>
                    <div className="num text-[12px] text-muted">
                      faixa {formatNum(row.reference.low, row.reference.digits)} a {formatNum(row.reference.high, row.reference.digits)}
                    </div>
                  </td>
                  {row.cells.map((cell) => (
                    <CellView key={cell.year} cell={cell} digits={row.reference.digits} />
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}

      {rows && (
        <section aria-label="Fontes das referências" className="grid gap-1 text-[12px] text-muted">
          <h3 className="label m-0">De onde vêm as referências</h3>
          <ul className="m-0 list-disc pl-5">
            {rows.map((row) => (
              <li key={row.reference.id}>
                <span className="text-ink">{row.reference.label}.</span> {row.reference.source}
              </li>
            ))}
          </ul>
          <p className="m-0 mt-1">
            Valores arredondados, de ordem de grandeza. Confira na fonte antes de citar fora do app. A faixa é a tolerância
            usada para dizer que o modelo está coerente com a referência.
          </p>
        </section>
      )}
    </div>
  );
};
