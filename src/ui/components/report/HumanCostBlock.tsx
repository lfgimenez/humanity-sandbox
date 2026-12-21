import React from 'react';
import { YLL_REFERENCE_AGE, type HumanCost } from '../../narrative/reportPeople';
import { formatNum } from '../../utils/format';

/** R6: mortes por causa, mortes prematuras, anos de vida perdidos e o pior ano. */
export const HumanCostBlock: React.FC<{ data: HumanCost }> = ({ data }) => {
  const maxCount = Math.max(1, ...data.causes.map((c) => c.count));
  return (
    <div className="flex flex-col gap-2.5">
      <div className="grid grid-cols-2 gap-2 tabular-nums sm:grid-cols-4">
        <Stat label="Mortes" value={data.totalDeaths.toLocaleString('pt-BR')} sub={`${data.infantDeaths} de bebês`} />
        <Stat
          label="Prematuras (1 a 64)"
          value={data.prematureDeaths.toLocaleString('pt-BR')}
          sub={`${formatNum(data.prematureRate, 2)} por 1.000 pessoas-ano`}
        />
        <Stat
          label="Anos de vida perdidos"
          value={data.yearsOfLifeLost.toLocaleString('pt-BR')}
          sub={`antes dos ${YLL_REFERENCE_AGE} anos`}
        />
        <Stat
          label="Pior ano"
          value={data.worstYear ? `Ano ${data.worstYear.year}` : '—'}
          sub={
            data.worstYear
              ? `${data.worstYear.deaths} mortes, ${formatNum(data.worstYear.ratePerThousand, 1)} por 1.000`
              : 'sem mortes'
          }
        />
      </div>
      {data.causes.length > 0 && (
        <ul className="m-0 flex list-none flex-col gap-1 p-0" aria-label="Mortes por causa">
          {data.causes.map((c) => (
            <li key={c.causePt} className="grid grid-cols-[minmax(0,1.3fr)_minmax(0,2fr)_120px] items-center gap-2.5">
              <span className="text-ink">{c.causePt}</span>
              <span aria-hidden="true" className="h-2 overflow-hidden rounded-pill bg-raised">
                <span className="block h-full rounded-pill bg-bad/70" style={{ width: `${(c.count / maxCount) * 100}%` }} />
              </span>
              <span className="text-right tabular-nums text-muted">
                {c.count} · {formatNum(c.sharePct, 0)}% · {formatNum(c.meanAge, 0)} anos
              </span>
            </li>
          ))}
        </ul>
      )}
      {data.coveragePct < 95 && (
        <p className="m-0 text-muted">A causa está registrada em {data.coveragePct}% das mortes.</p>
      )}
    </div>
  );
};

const Stat: React.FC<{ label: string; value: string; sub: string }> = ({ label, value, sub }) => (
  <div className="rounded-lg border border-border bg-raised px-3 py-2">
    <div className="text-[11px] font-semibold uppercase tracking-wider text-muted">{label}</div>
    <div className="mt-0.5 text-[13px] font-bold text-ink">{value}</div>
    <div className="mt-0.5 text-[12px] text-muted">{sub}</div>
  </div>
);
