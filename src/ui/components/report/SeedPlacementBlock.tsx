import React from 'react';
import type { SeedBandController } from '../../hooks/useSeedBand';
import { bandCaveats, seedPlacement } from '../../narrative/reportInsights';
import { Button } from '../../primitives/Button';
import { formatNum } from '../../utils/format';

/** Botão da faixa de sementes, com progresso e cancelamento. Reaproveitado no veredito. */
export const SeedBandButton: React.FC<{ band: SeedBandController }> = ({ band }) =>
  band.status === 'running' ? (
    <Button variant="secondary" onClick={band.cancel}>
      Cancelar ({band.completed} de {band.total})
    </Button>
  ) : (
    <Button variant={band.summary ? 'secondary' : 'primary'} onClick={band.run}>
      {band.summary ? 'Calcular de novo' : `Calcular a faixa em ${band.total} sementes`}
    </Button>
  );

/** R2: percentil desta história entre as sementes e distância da mediana. */
export const SeedPlacementBlock: React.FC<{
  band: SeedBandController;
  overall: number;
  runYears: number;
  decreesCount: number;
}> = ({ band, overall, runYears, decreesCount }) => {
  const placement = band.summary ? seedPlacement(overall, band.summary) : null;
  const caveats = band.summary ? bandCaveats({ runYears, bandYears: band.years, decreesCount }) : [];
  // Posição na régua de 0 a 10: faixa p10–p90, mediana e esta semente.
  const pos = (v: number) => `${Math.max(0, Math.min(100, v * 10))}%`;

  return (
    <div className="flex flex-col gap-2">
      {placement ? (
        <>
          <p role="status" className="m-0 text-ink">
            {placement.sentencePt}
          </p>
          <div aria-hidden="true" className="relative h-3 rounded-pill bg-raised">
            <span
              className="absolute top-0 h-full rounded-pill bg-accent/25"
              style={{ left: pos(placement.p10), width: pos(placement.p90 - placement.p10) }}
            />
            <span className="absolute top-0 h-full w-0.5 bg-muted" style={{ left: pos(placement.median) }} />
            <span
              className="absolute -top-0.5 h-4 w-1.5 -translate-x-1/2 rounded-pill bg-accent"
              style={{ left: pos(overall) }}
            />
          </div>
          <p className="m-0 tabular-nums text-muted">
            {placement.n} sementes, {band.years} anos · p10 {formatNum(placement.p10, 2)} · mediana{' '}
            {formatNum(placement.median, 2)} · p90 {formatNum(placement.p90, 2)}
          </p>
          {caveats.map((c) => (
            <p key={c} className="m-0 text-muted">
              {c}
            </p>
          ))}
        </>
      ) : (
        <p className="m-0 text-ink">
          A faixa de {band.total} sementes ainda não foi calculada. Sem ela, não dá para saber se esta história é
          típica.
        </p>
      )}
      {band.status === 'error' && (
        <p role="alert" className="m-0 text-bad">
          {band.error}
        </p>
      )}
      {band.status === 'cancelled' && <p className="m-0 text-muted">Cálculo cancelado.</p>}
      <div>
        <SeedBandButton band={band} />
      </div>
    </div>
  );
};
