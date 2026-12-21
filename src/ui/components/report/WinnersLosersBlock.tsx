import React from 'react';
import {
  ADULT_AGE,
  MIN_GROUP_SIZE,
  formatGrowthPct,
  winnersSentence,
  type IncomeGroupRow,
  type WinnersLosers,
} from '../../narrative/reportPeople';
import { formatUsdText } from '../../utils/format';

const GroupTable: React.FC<{ title: string; rows: IncomeGroupRow[]; startYear: number; endYear: number }> = ({
  title,
  rows,
  startYear,
  endYear,
}) =>
  rows.length === 0 ? null : (
    <div className="min-w-0">
      <h4 className="m-0 mb-1 text-[12px] font-semibold text-ink">{title}</h4>
      <table className="w-full text-left tabular-nums text-[13px]">
        <thead>
          <tr className="border-b border-border text-muted">
            <th className="py-1 font-medium">Grupo</th>
            <th className="py-1 text-right font-medium">Ano {startYear}</th>
            <th className="py-1 text-right font-medium">Ano {endYear}</th>
            <th className="py-1 text-right font-medium">Variação</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.label} className="border-b border-border last:border-0">
              <td className="py-1 text-ink">{r.label}</td>
              <td className="py-1 text-right text-muted">{formatUsdText(r.startIncome)}</td>
              <td className="py-1 text-right text-ink">{formatUsdText(r.endIncome)}</td>
              <td className={`py-1 text-right font-semibold ${r.growthPct >= 0 ? 'text-good' : 'text-bad'}`}>
                {formatGrowthPct(r.growthPct)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );

/** R5: crescimento da renda por quinto, distrito, religião, sexo e etnia, e a mobilidade. */
export const WinnersLosersBlock: React.FC<{ data: WinnersLosers | null; loading: boolean }> = ({
  data,
  loading,
}) => {
  if (!data) {
    return (
      <p className="m-0 text-muted">
        {loading
          ? 'Carregando os retratos do Ano 0 e do ano final...'
          : 'Os retratos do Ano 0 e do ano final têm adultos de menos para comparar.'}
      </p>
    );
  }
  const maxAbs = Math.max(1, ...data.quintiles.map((q) => Math.abs(q.growthPct)));
  return (
    <div className="flex flex-col gap-3">
      <p className="m-0 text-muted">
        Renda real média dos adultos ({ADULT_AGE} anos ou mais), descontado o índice de escassez. Cada ano é um
        retrato: os grupos não são as mesmas pessoas. Grupos com menos de {MIN_GROUP_SIZE} adultos ficam de fora.
      </p>
      <p className="m-0 font-medium text-ink">{winnersSentence(data)}</p>
      <ul className="m-0 flex list-none flex-col gap-1 p-0" aria-label="Variação da renda por quinto">
        {data.quintiles.map((q) => {
          const width = `${(Math.abs(q.growthPct) / maxAbs) * 50}%`;
          return (
            <li key={q.label} className="grid grid-cols-[minmax(0,1.2fr)_minmax(0,2fr)_64px] items-center gap-2.5">
              <span className="text-ink">{q.label}</span>
              <span aria-hidden="true" className="relative h-2.5 rounded-pill bg-raised">
                <span className="absolute top-0 h-full w-px bg-border" style={{ left: '50%' }} />
                <span
                  className={`absolute top-0 h-full rounded-pill ${q.growthPct >= 0 ? 'bg-good' : 'bg-bad'}`}
                  style={q.growthPct >= 0 ? { left: '50%', width } : { right: '50%', width }}
                />
              </span>
              <span className="text-right tabular-nums text-ink">{formatGrowthPct(q.growthPct)}</span>
            </li>
          );
        })}
      </ul>
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
        <GroupTable title="Por distrito" rows={data.districts} startYear={data.startYear} endYear={data.endYear} />
        <GroupTable title="Por religião" rows={data.religions} startYear={data.startYear} endYear={data.endYear} />
        <GroupTable title="Por sexo" rows={data.sexes} startYear={data.startYear} endYear={data.endYear} />
        <GroupTable title="Por etnia" rows={data.ethnicities} startYear={data.startYear} endYear={data.endYear} />
      </div>
      <p className="m-0 text-ink">
        <strong>Mobilidade.</strong> {data.mobilityNotePt}
      </p>
    </div>
  );
};
