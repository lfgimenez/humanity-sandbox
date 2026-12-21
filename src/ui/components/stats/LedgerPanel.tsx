import React, { useMemo } from 'react';
import type { YearLedger } from '../../../engine/ledger';
import { Badge } from '../../primitives/Badge';
import { formatNum, formatPct, formatUsdShort } from '../../utils/format';
import {
  buildLedgerSections,
  ledgerClosing,
  ledgerForYear,
  ledgerLosses,
  type LedgerRow,
} from '../../utils/ledgerModel';

interface LedgerPanelProps {
  ledgers: YearLedger[];
  loading: boolean;
  error: string | null;
  viewYear: number;
  isPlaying: boolean;
}

function rowTone(kind: LedgerRow['kind']): string {
  if (kind === 'total') return 'font-semibold text-ink';
  if (kind === 'loss') return 'text-warn';
  if (kind === 'stock') return 'text-muted';
  return 'text-ink';
}

/** Aba Economia: o fluxo anual de dinheiro, bloco a bloco, com o fechamento das contas (F-03). */
export const LedgerPanel: React.FC<LedgerPanelProps> = ({ ledgers, loading, error, viewYear, isPlaying }) => {
  const ledger = useMemo(() => ledgerForYear(ledgers, viewYear), [ledgers, viewYear]);
  const sections = useMemo(() => (ledger ? buildLedgerSections(ledger) : []), [ledger]);
  const losses = useMemo(() => (ledger ? ledgerLosses(ledger) : null), [ledger]);
  const closing = useMemo(() => (ledger ? ledgerClosing(ledger) : null), [ledger]);

  let message: string | null = null;
  if (error) message = error;
  else if (viewYear === 0) message = 'O Ano 0 ainda não tem fluxo. Aperte Reproduzir e volte aqui.';
  else if (!ledger && isPlaying) message = 'O livro-razão aparece com a simulação pausada.';
  else if (!ledger && loading) message = 'Lendo o livro-razão do motor…';
  else if (!ledger) message = 'Sem livro-razão para este ano.';

  if (!ledger || !losses || !closing) {
    return (
      <div className="flex h-full items-center justify-center p-6 text-center text-[13px] text-muted" role="status">
        {message}
      </div>
    );
  }

  return (
    <div className="h-full overflow-y-auto p-4">
      <header className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h3 className="m-0 text-[15px] font-semibold text-ink">Economia · fluxo do Ano {ledger.year}</h3>
          <p className="m-0 mt-0.5 text-[13px] text-muted">
            Em US$ por ano, para a cidade inteira. O motor confere que o que entra é igual ao que sai.
          </p>
        </div>
        <Badge tone={closing.closes ? 'good' : 'bad'} title="Diferença entre entradas e saídas, com tolerância de 0,1%">
          {closing.closes ? 'Contas fecham' : `Contas não fecham: ${formatUsdShort(closing.imbalance)}`}
        </Badge>
      </header>

      <section aria-label="O que se perdeu no ano" className="mb-4 rounded-card border border-border bg-raised p-3">
        <div className="label">Perdido no ano</div>
        <div className="mt-1 flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <span className="num text-[18px] text-ink">US$ {formatUsdShort(losses.total)}</span>
          <span className="text-[13px] text-muted">{formatPct(losses.shareOfGdp)} do PIB</span>
        </div>
        <ul className="m-0 mt-2 flex list-none flex-wrap gap-x-4 gap-y-1 p-0 text-[13px] text-muted">
          {losses.parts.map((p) => (
            <li key={p.key}>
              {p.label} <span className="num text-ink">{formatUsdShort(p.value)}</span>
            </li>
          ))}
        </ul>
      </section>

      <div className="grid gap-3 xl:grid-cols-2">
        {sections.map((section) => (
          <section key={section.key} aria-labelledby={`ledger-${section.key}`} className="rounded-card border border-border bg-surface p-3">
            <h4 id={`ledger-${section.key}`} className="m-0 text-[13px] font-semibold text-ink">
              {section.title}
            </h4>
            <p className="m-0 mb-1.5 text-[12px] text-muted">{section.question}</p>
            <table className="w-full border-collapse text-[13px]">
              <caption className="sr-only">{section.title}, em dólares por ano</caption>
              <tbody>
                {section.rows.map((row) => (
                  <tr key={row.key} className="border-t border-border first:border-t-0">
                    <th scope="row" className={`py-1 pr-2 text-left font-normal ${rowTone(row.kind)}`} title={row.hint}>
                      {row.label}
                    </th>
                    <td className={`num py-1 text-right ${rowTone(row.kind)}`}>US$ {formatUsdShort(row.value)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        ))}
      </div>

      <section aria-label="Fechamento das contas" className="mt-3 rounded-card border border-border bg-surface p-3 text-[13px]">
        <div className="label mb-1">Fechamento</div>
        <div className="flex flex-wrap gap-x-6 gap-y-1">
          <span>
            Entradas <span className="num text-ink">US$ {formatUsdShort(closing.inflows)}</span>
          </span>
          <span>
            Saídas <span className="num text-ink">US$ {formatUsdShort(closing.outflows)}</span>
          </span>
          <span>
            Diferença <span className="num text-ink">US$ {formatNum(closing.imbalance, 2)}</span>
          </span>
        </div>
      </section>
    </div>
  );
};
