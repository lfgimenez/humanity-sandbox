import React from 'react';
import { REPLACEMENT_TFR, RISK_TREND_YEARS, type RisksAhead } from '../../narrative/reportInsights';
import { formatNum, formatSigned } from '../../utils/format';

/** R8: riscos à frente, pela tendência dos últimos anos. */
export const RisksBlock: React.FC<{ data: RisksAhead }> = ({ data }) => (
  <div className="flex flex-col gap-2.5">
    <p className="m-0 text-muted">Tendência dos últimos {RISK_TREND_YEARS} anos, projetada em linha reta.</p>
    <div className="grid grid-cols-2 gap-2 tabular-nums sm:grid-cols-4">
      <Cell
        label="Saúde ambiental"
        value={`${formatNum(data.environment.current, 0)}%`}
        sub={`${formatSigned(data.environment.slopePerYear, 2)} por ano`}
      />
      <Cell
        label="Fertilidade do solo"
        value={`${formatNum(data.soil.current * 100, 0)}%`}
        sub={`${formatSigned(data.soil.slopePerYear * 100, 2)} por ano`}
      />
      <Cell
        label="Fecundidade"
        value={formatNum(data.fertility, 2)}
        sub={`reposição ${formatNum(REPLACEMENT_TFR, 1)}`}
        warn={data.belowReplacement}
      />
      <Cell
        label="Razão de dependência"
        value={data.dependencyRatio !== null ? formatNum(data.dependencyRatio, 2) : '—'}
        sub={data.dependencyDelta !== null ? `${formatSigned(data.dependencyDelta, 2)} em ${RISK_TREND_YEARS} anos` : 'sem dado'}
      />
    </div>
    {data.alertsPt.length > 0 ? (
      <ul className="m-0 flex list-disc flex-col gap-0.5 pl-4 text-warn">
        {data.alertsPt.map((a) => (
          <li key={a}>{a}</li>
        ))}
      </ul>
    ) : (
      <p className="m-0 text-good">Nenhum alerta: as tendências não levam a um limite crítico.</p>
    )}
  </div>
);

const Cell: React.FC<{ label: string; value: string; sub: string; warn?: boolean }> = ({ label, value, sub, warn }) => (
  <div className="rounded-lg border border-border bg-raised px-3 py-2">
    <div className="text-[11px] font-semibold uppercase tracking-wider text-muted">{label}</div>
    <div className={`mt-0.5 text-[13px] font-bold ${warn ? 'text-warn' : 'text-ink'}`}>{value}</div>
    <div className="mt-0.5 text-[12px] text-muted">{sub}</div>
  </div>
);
