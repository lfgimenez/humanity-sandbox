import { Microscope } from 'lucide-react';
import React from 'react';
import type { YearMetrics } from '../../../engine/types';
import { formatNum } from '../../utils/format';

interface CausalXRayCardProps {
  currentMetrics: YearMetrics;
  previousMetrics: YearMetrics | null;
}

export const CausalXRayCard: React.FC<CausalXRayCardProps> = ({
  currentMetrics,
  previousMetrics,
}) => {
  const leg = currentMetrics.causalBreakdown.legitimacy;
  const prevLeg = previousMetrics?.causalBreakdown.legitimacy ?? null;

  const hap = currentMetrics.causalBreakdown.happiness;
  const prevHap = previousMetrics?.causalBreakdown.happiness ?? null;

  const legRows = [
    {
      label: 'Felicidade média',
      val: leg.happinessContrib * 100,
      prev: prevLeg ? prevLeg.happinessContrib * 100 : null,
      max: 35,
      color: 'bg-accent',
    },
    {
      label: 'Igualdade (1 − Gini)',
      val: leg.equalityContrib * 100,
      prev: prevLeg ? prevLeg.equalityContrib * 100 : null,
      max: 25,
      color: 'bg-good',
    },
    {
      label: 'Segurança pública',
      val: leg.securityContrib * 100,
      prev: prevLeg ? prevLeg.securityContrib * 100 : null,
      max: 20,
      color: 'bg-accent',
    },
    {
      label: 'Liberdade percebida',
      val: leg.freedomContrib * 100,
      prev: prevLeg ? prevLeg.freedomContrib * 100 : null,
      max: 20,
      color: 'bg-warn',
    },
  ];

  const hapRows = [
    { label: 'Saúde', val: hap.healthContrib, prev: prevHap?.healthContrib ?? null, max: 22, color: 'bg-good' },
    { label: 'Renda & padrão material', val: hap.incomeContrib, prev: prevHap?.incomeContrib ?? null, max: 18, color: 'bg-accent' },
    { label: 'Liberdade percebida', val: hap.freedomContrib, prev: prevHap?.freedomContrib ?? null, max: 15, color: 'bg-warn' },
    { label: 'Segurança pública', val: hap.securityContrib, prev: prevHap?.securityContrib ?? null, max: 14, color: 'bg-accent' },
    { label: 'Laços & família', val: hap.tiesContrib, prev: prevHap?.tiesContrib ?? null, max: 12, color: 'bg-accent' },
    { label: 'Emprego', val: hap.employmentContrib, prev: prevHap?.employmentContrib ?? null, max: 9, color: 'bg-accent' },
    { label: 'Adequação religiosa', val: hap.religiousFitContrib, prev: prevHap?.religiousFitContrib ?? null, max: 5, color: 'bg-accent' },
    { label: 'Senso de justiça', val: hap.fairnessContrib, prev: prevHap?.fairnessContrib ?? null, max: 5, color: 'bg-accent' },
  ];

  return (
    <div className="space-y-3 rounded-lg border border-border bg-surface p-3">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-1.5">
          <Microscope className="h-3.5 w-3.5 text-accent" />
          <h3 className="text-[11px] font-bold uppercase tracking-wider text-ink">
            Raio-X Causal — Ano {currentMetrics.year}
          </h3>
        </div>
        {previousMetrics && (
          <span className="text-[13px] text-muted">
            vs Ano {previousMetrics.year} (barra = % do peso máximo)
          </span>
        )}
      </div>

      {/* Legitimacy Decomposition */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-[13px]">
          <span className="font-semibold text-ink">
            Composição da Legitimidade
          </span>
          <span className="font-bold tabular-nums text-ink">
            {formatNum(currentMetrics.legitimacy * 100, 1)}%
          </span>
        </div>
        {legRows.map((r) => (
          <CausalRow key={r.label} {...r} />
        ))}
      </div>

      {/* Happiness Decomposition */}
      <div className="space-y-1.5 border-t border-border pt-2.5">
        <div className="flex items-center justify-between text-[13px]">
          <span className="font-semibold text-ink">
            Composição da Felicidade Média
          </span>
          <span className="font-bold tabular-nums text-ink">
            {formatNum(currentMetrics.avgHappiness, 1)} pts
          </span>
        </div>
        {hapRows.map((r) => (
          <CausalRow key={r.label} {...r} />
        ))}
        <CausalRow
          label="Penalidades (fome, sem-teto, estresse, repressão/escassez)"
          val={-hap.penaltyDrag}
          prev={prevHap ? -prevHap.penaltyDrag : null}
          max={40}
          color="bg-bad"
          isNegative
        />
      </div>

      <p className="border-t border-border pt-2 text-[13px] text-muted">
        Nota metodológica: este raio-x exibe a decomposição determinística interna das regras deste
        modelo de brinquedo — não representa inferência causal empírica do mundo real.
      </p>
    </div>
  );
};

const CausalRow: React.FC<{
  label: string;
  val: number;
  prev: number | null;
  max: number;
  color: string;
  isNegative?: boolean;
}> = ({ label, val, prev, max, color, isNegative }) => {
  const pct = Math.max(0, Math.min(100, (Math.abs(val) / max) * 100));
  const delta = prev !== null ? val - prev : null;

  return (
    <div className="text-[13px] tabular-nums">
      <div className="flex items-center justify-between gap-2">
        <span className="truncate text-ink">{label}</span>
        <div className="flex shrink-0 items-center gap-2.5">
          {delta !== null && Math.abs(delta) >= 0.1 && (
            <span
              className={`rounded px-1 py-0 text-[13px] font-medium ${
                delta > 0
                  ? 'bg-good/10 text-good'
                  : 'bg-bad/10 text-bad'
              }`}
            >
              {delta > 0 ? `+${formatNum(delta, 1)}` : formatNum(delta, 1)}
            </span>
          )}
          <span
            className={`text-right font-semibold ${
              isNegative ? 'text-bad' : 'text-ink'
            }`}
          >
            {formatNum(val, 1)}{' '}
            <span className="font-normal text-muted">/ {max}</span>
          </span>
        </div>
      </div>
      <div className="mt-0.5 h-1.5 w-full overflow-hidden rounded-full bg-border">
        <div className={`h-full rounded-full ${color}`} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
};
