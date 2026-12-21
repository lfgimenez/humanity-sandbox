import React from 'react';
import { TURNING_WINDOW_YEARS, type TurningPoint } from '../../narrative/reportInsights';
import { formatSigned } from '../../utils/format';

const PointList: React.FC<{ title: string; items: TurningPoint[]; tone: 'good' | 'bad' }> = ({
  title,
  items,
  tone,
}) => (
  <div>
    <h4 className="m-0 mb-1.5 text-[12px] font-semibold text-ink">{title}</h4>
    {items.length === 0 ? (
      <p className="m-0 text-muted">Nenhuma variação relevante.</p>
    ) : (
      <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
        {items.map((tp) => (
          <li key={`${tp.fromYear}-${tp.toYear}`} className="rounded-lg bg-raised px-2.5 py-1.5">
            <div className="flex items-baseline justify-between gap-2">
              <span className="font-semibold text-ink">
                Anos {tp.fromYear} a {tp.toYear}
              </span>
              <span className={`tabular-nums font-bold ${tone === 'good' ? 'text-good' : 'text-bad'}`}>
                {formatSigned(tp.delta, 2)}
              </span>
            </div>
            <p className="m-0 text-muted">
              {tp.eventsPt.length > 0 ? tp.eventsPt.join(', ') : 'Sem evento marcante'} · {tp.pillarLabelPt}{' '}
              <span className="tabular-nums">{formatSigned(tp.pillarDelta, 1)}</span>
            </p>
          </li>
        ))}
      </ul>
    )}
  </div>
);

/** R4: as três maiores subidas e quedas da nota do ano. */
export const TurningPoints: React.FC<{ data: { rises: TurningPoint[]; falls: TurningPoint[] } }> = ({ data }) => (
  <div>
    <p className="m-0 mb-2 text-muted">
      Variação da nota do ano em janelas de {TURNING_WINDOW_YEARS} anos, com os eventos da janela e o pilar que mais
      mexeu.
    </p>
    <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
      <PointList title="Maiores subidas" items={data.rises} tone="good" />
      <PointList title="Maiores quedas" items={data.falls} tone="bad" />
    </div>
  </div>
);
