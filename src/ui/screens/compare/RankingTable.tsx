import React from 'react';
import { Badge } from '../../primitives/Badge';
import { formatNum } from '../../utils/format';
import { RangeBar } from './RangeBar';
import type { RankRow } from './rankingModel';

const TICKS = [0, 2, 4, 6, 8, 10];

/** Tabela real do ranking: ordem por mediana, faixa por semente e troca de regime. */
export const RankingTable: React.FC<{ rows: RankRow[]; onOpenDetail: (key: string) => void }> = ({
  rows,
  onOpenDetail,
}) => (
  <div className="overflow-x-auto rounded-card border border-border bg-surface">
    <table className="w-full min-w-[640px] border-collapse text-left text-[13px]">
      <caption className="sr-only">
        Ranking de cenários pela nota mediana entre sementes. A faixa vai da pior à melhor semente.
      </caption>
      <thead>
        <tr className="border-b border-border text-muted">
          <th scope="col" className="label w-10 px-3 py-2 font-medium">
            #
          </th>
          <th scope="col" className="label px-3 py-2 font-medium">
            Cenário
          </th>
          <th scope="col" className="px-3 py-2 font-medium">
            <div aria-label="Nota de 0 a 10" className="num flex min-w-[180px] justify-between text-[11px]">
              {TICKS.map((t, i) => (
                <span key={t}>{i === 0 ? `Nota ${t}` : t}</span>
              ))}
            </div>
          </th>
          <th scope="col" className="label px-3 py-2 text-right font-medium">
            Mediana
          </th>
          <th scope="col" className="label px-3 py-2 text-right font-medium">
            Mín.–máx.
          </th>
          <th scope="col" className="label px-3 py-2 text-right font-medium">
            Troca de regime
          </th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r.key} className="border-b border-border last:border-b-0">
            <th scope="row" className="num px-3 py-2.5 font-medium text-muted">
              {r.rank}
            </th>
            <td className="px-3 py-2.5">
              <button
                type="button"
                onClick={() => onOpenDetail(r.key)}
                title="Ver as faixas ao longo do tempo"
                className="block min-h-6 text-left font-medium text-ink underline-offset-2 hover:underline"
              >
                {r.namePt}
              </button>
              <div className="mt-0.5 flex flex-wrap gap-x-2 gap-y-0.5 text-[12px] text-muted">
                {r.tieNote && <span>{r.tieNote}</span>}
                {r.dependsOnSeed && <Badge tone="warn" className="normal-case! tracking-normal!">Depende da semente</Badge>}
                {r.extinctRuns > 0 && (
                  <Badge tone="bad" className="normal-case! tracking-normal!">
                    Extinta em {r.extinctRuns} de {r.runs}
                  </Badge>
                )}
              </div>
            </td>
            <td className="px-3 py-2.5">
              <RangeBar min={r.min} median={r.median} max={r.max} />
            </td>
            <td className="num px-3 py-2.5 text-right text-ink">{formatNum(r.median, 2)}</td>
            <td className="num whitespace-nowrap px-3 py-2.5 text-right text-ink">
              {formatNum(r.min, 2)}–{formatNum(r.max, 2)}
            </td>
            <td className="num whitespace-nowrap px-3 py-2.5 text-right text-ink">
              {r.regimeChangeRuns} de {r.runs}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  </div>
);
