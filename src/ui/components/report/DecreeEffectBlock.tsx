import React from 'react';
import type { DecreeEffectController } from '../../hooks/useDecreeEffect';
import { decreeEffectSentence, type DecreeEffectReport } from '../../narrative/decreeEffect';
import { formatNum, formatSigned } from '../../utils/format';
import { Button } from '../../primitives/Button';

/** U1: "Medir efeito" de cada decreto aprovado, por clique, com progresso e cancelamento. */
export const DecreeEffectBlock: React.FC<{
  controller: DecreeEffectController;
  years: number;
  seed: number;
  note: string | null;
}> = ({ controller, years, seed, note }) => {
  const { reports, running, error, measure, cancel } = controller;
  if (reports.length === 0) return null;
  return (
    <div>
      <h4 className="m-0 mb-1 text-[12px] font-semibold text-ink">Efeito de cada decreto</h4>
      <p className="m-0 mb-1.5 text-muted">
        "Medir efeito" refaz a semente {seed} por {years} anos com todos os decretos e sem o escolhido, e compara a
        Nota e cada pilar. Nada roda sem o clique.
      </p>
      {note && <p className="m-0 mb-1.5 text-warn">{note}</p>}
      <ul className="m-0 flex list-none flex-col gap-2 p-0">
        {reports.map((r) => (
          <DecreeRow
            key={`${r.year}-${r.index}`}
            report={r}
            running={running}
            anyRunning={running !== null}
            onMeasure={measure}
            onCancel={cancel}
          />
        ))}
      </ul>
      {error && <p className="m-0 mt-1.5 text-bad">Não foi possível medir: {error}</p>}
    </div>
  );
};

const DecreeRow: React.FC<{
  report: DecreeEffectReport;
  running: DecreeEffectController['running'];
  anyRunning: boolean;
  onMeasure: DecreeEffectController['measure'];
  onCancel: () => void;
}> = ({ report, running, anyRunning, onMeasure, onCancel }) => {
  const mine = running && running.index === report.index ? running : null;
  return (
    <li className="rounded-lg border border-border bg-raised px-3 py-2">
      <div className="flex flex-wrap items-center gap-2">
        <span className="shrink-0 rounded bg-surface px-1.5 font-semibold tabular-nums text-ink">Ano {report.year}</span>
        <span className="text-ink">{report.namePt}</span>
        <span className="ml-auto flex flex-wrap items-center gap-2">
          {mine ? (
            <>
              <span className="tabular-nums text-muted" role="status">
                {mine.kind === 'seeds' ? `Sementes ${mine.completed} de ${mine.total}` : 'Medindo...'}
              </span>
              <Button variant="secondary" onClick={onCancel}>
                Cancelar
              </Button>
            </>
          ) : (
            <>
              <Button variant="secondary" disabled={anyRunning} onClick={() => onMeasure(report.index, 'single')}>
                Medir efeito
              </Button>
              <Button variant="secondary" disabled={anyRunning} onClick={() => onMeasure(report.index, 'seeds')}>
                Testar em 10 sementes
              </Button>
            </>
          )}
        </span>
      </div>
      {report.single && (
        <div className="mt-1.5 tabular-nums">
          <p className="m-0 text-ink">{decreeEffectSentence(report.single)}</p>
          <table className="mt-1 w-full border-collapse text-[12px]">
            <thead>
              <tr className="text-left text-muted">
                <th className="py-0.5 pr-2 font-semibold">Pilar</th>
                <th className="px-2 text-right font-semibold">Com</th>
                <th className="px-2 text-right font-semibold">Sem</th>
                <th className="pl-2 text-right font-semibold">Diferença</th>
              </tr>
            </thead>
            <tbody>
              {report.single.pillars.map((p) => (
                <tr key={p.key} className="border-t border-border">
                  <td className="py-0.5 pr-2 text-ink">{p.labelPt}</td>
                  <td className="px-2 text-right">{formatNum(p.withScore, 2)}</td>
                  <td className="px-2 text-right">{formatNum(p.withoutScore, 2)}</td>
                  <td className="pl-2 text-right font-semibold text-ink">{formatSigned(p.delta, 2)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {report.seeds && <p className="m-0 mt-1.5 text-ink">{report.seeds.text}</p>}
    </li>
  );
};
