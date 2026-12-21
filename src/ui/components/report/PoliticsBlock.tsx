import React from 'react';
import { LANDSLIDE_SHARE, type PoliticsSummary } from '../../narrative/reportInsights';
import { formatNum, formatSigned } from '../../utils/format';

/** R7: política com números. */
export const PoliticsBlock: React.FC<{ data: PoliticsSummary; effectSlot?: React.ReactNode }> = ({ data, effectSlot }) => (
  <div className="flex flex-col gap-2.5">
    <dl className="m-0 grid grid-cols-2 gap-2 tabular-nums sm:grid-cols-3">
      <Item label="Eleições" value={String(data.elections)} sub={`${data.incumbentDefeats} derrotas do governo`} />
      <Item label="Alternância" value={`${data.alternationPct}%`} sub="eleições com troca de quem governa" />
      <Item
        label="Parcela do vencedor"
        value={data.meanWinnerShare !== null ? `${formatNum(data.meanWinnerShare, 1)}%` : '—'}
        sub={`${data.landslides} acima de ${LANDSLIDE_SHARE}%`}
      />
      <Item
        label="Duração dos governos"
        value={data.meanGovernmentYears !== null ? `${formatNum(data.meanGovernmentYears, 1)} anos` : '—'}
        sub={`${data.governments} governantes`}
      />
      <Item label="Trocas de regime" value={String(data.regimeChanges)} sub="no período" />
      <Item
        label="Polarização"
        value={`${data.polarizationStartPct}% → ${data.polarizationEndPct}%`}
        sub={`${formatSigned(data.polarizationRecentDelta, 0)} pontos nos últimos 20 anos`}
      />
    </dl>
    <div>
      <h4 className="m-0 mb-1 text-[12px] font-semibold text-ink">Decretos aprovados</h4>
      {data.decrees.length === 0 ? (
        <p className="m-0 text-muted">Nenhum decreto aprovado.</p>
      ) : (
        <ul className="m-0 flex list-none flex-col gap-1 p-0">
          {data.decrees.map((d, i) => (
            <li key={`${d.year}-${i}`} className="flex gap-2">
              <span className="shrink-0 rounded bg-raised px-1.5 font-semibold tabular-nums text-ink">Ano {d.year}</span>
              <span className="text-ink">{d.descriptionPt}</span>
            </li>
          ))}
        </ul>
      )}
      {!effectSlot && (
        <p className="m-0 mt-1 text-muted">
          O efeito de cada decreto não é medido aqui: isso pede rodar a mesma semente sem ele.
        </p>
      )}
    </div>
    {effectSlot}
  </div>
);

const Item: React.FC<{ label: string; value: string; sub: string }> = ({ label, value, sub }) => (
  <div className="rounded-lg border border-border bg-raised px-3 py-2">
    <dt className="text-[11px] font-semibold uppercase tracking-wider text-muted">{label}</dt>
    <dd className="m-0 mt-0.5 text-[13px] font-bold text-ink">{value}</dd>
    <dd className="m-0 mt-0.5 text-[12px] text-muted">{sub}</dd>
  </div>
);
