import React from 'react';
import type { ReportSensitivityController } from '../../hooks/useReportSensitivity';
import {
  SENSITIVITY_SEEDS,
  SENSITIVITY_STEP,
  describeControlEffect,
  rankControlEffects,
} from '../../narrative/reportInsights';
import { Button } from '../../primitives/Button';
import { formatNum } from '../../utils/format';

/** R9: os dois controles que mais mexem na nota, numa rodada rápida que só roda quando pedida. */
export const SensitivityBlock: React.FC<{ sens: ReportSensitivityController }> = ({ sens }) => (
  <div className="flex flex-col gap-2">
    <p className="m-0 text-muted">
      Rodada rápida: carga tributária, redistribuição e liberdade civil, {formatNum(SENSITIVITY_STEP, 1)} abaixo e acima do
      valor atual, {SENSITIVITY_SEEDS} sementes, {sens.years} anos. É uma estimativa; a tela Sensibilidade varre a faixa toda.
    </p>
    {sens.effects ? (
      <ul className="m-0 flex list-disc flex-col gap-0.5 pl-4 text-ink" role="status">
        {rankControlEffects(sens.effects).map((e) => (
          <li key={e.labelPt}>{describeControlEffect(e)}</li>
        ))}
      </ul>
    ) : (
      <p className="m-0 text-ink">Sensibilidade não calculada.</p>
    )}
    {sens.status === 'error' && (
      <p role="alert" className="m-0 text-bad">
        {sens.error}
      </p>
    )}
    {sens.status === 'cancelled' && <p className="m-0 text-muted">Cálculo cancelado.</p>}
    <div>
      {sens.status === 'running' ? (
        <Button variant="secondary" onClick={sens.cancel}>
          Cancelar ({sens.completed} de {sens.total})
        </Button>
      ) : (
        <Button variant={sens.effects ? 'secondary' : 'primary'} onClick={sens.run}>
          {sens.effects ? 'Calcular de novo' : `Medir o efeito de 3 controles (${sens.total} rodadas)`}
        </Button>
      )}
    </div>
  </div>
);
