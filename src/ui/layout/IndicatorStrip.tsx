import React, { useMemo } from 'react';
import type { ScenarioScoreResult, YearMetrics } from '../../engine/types';
import { formatNum, formatSigned, formatUsdShort } from '../utils/format';
import { ScoreBadge } from './ScoreBadge';
import { Stat, type StatProps, type StatTone } from './Stat';

interface IndicatorStripProps {
  metrics: YearMetrics[];
  currentMetrics: YearMetrics | null;
  viewYear: number;
  score: ScenarioScoreResult | null;
  onOpenScore?: () => void;
}

const WINDOW = 10;
const SPARK_POINTS = 40;

interface Spec {
  key: string;
  label: string;
  title: string;
  pick: (m: YearMetrics) => number;
  value: (v: number) => { value: string; unit?: string };
  /** Variação entre agora e 10 anos atrás, em texto, e se ela conta como estável. */
  delta: (now: number, before: number) => { text: string; diff: number; stable: boolean };
  higherIsGood: boolean;
  wide?: boolean;
  /** Largura da célula no celular, onde a faixa rola na horizontal. */
  basis?: string;
}

const SPECS: Spec[] = [
  {
    key: 'population',
    label: 'População',
    title: 'Habitantes vivos. A variação compara com 10 anos atrás.',
    pick: (m) => m.population,
    value: (v) => ({ value: Math.round(v).toLocaleString('pt-BR'), unit: 'habitantes' }),
    delta: (n, b) => ({ text: formatSigned(n - b, 0), diff: n - b, stable: Math.abs(n - b) < 1 }),
    higherIsGood: true,
  },
  {
    key: 'income',
    label: 'Renda por pessoa',
    title: 'PIB por habitante, em dólares por ano.',
    pick: (m) => m.gdpPerCapita,
    value: (v) => ({ value: formatUsdShort(v), unit: 'US$/ano' }),
    delta: (n, b) => {
      const pct = b > 0 ? ((n - b) / b) * 100 : 0;
      return { text: `${formatSigned(pct, 0)}%`, diff: pct, stable: Math.abs(pct) < 0.5 };
    },
    higherIsGood: true,
    basis: 'basis-[176px]',
  },
  {
    key: 'gini',
    label: 'Desigualdade',
    title: 'Índice de Gini da renda: 0 é igualdade plena e 1 é desigualdade máxima.',
    pick: (m) => m.incomeGini,
    value: (v) => ({ value: formatNum(v, 2), unit: 'Gini' }),
    delta: (n, b) => ({ text: formatSigned(n - b, 2), diff: n - b, stable: Math.abs(n - b) < 0.005 }),
    higherIsGood: false,
  },
  {
    key: 'happiness',
    label: 'Felicidade',
    title: 'Felicidade média dos habitantes, de 0 a 100.',
    pick: (m) => m.avgHappiness,
    value: (v) => ({ value: formatNum(v, 0), unit: 'de 100' }),
    delta: (n, b) => ({ text: formatSigned(n - b, 1), diff: n - b, stable: Math.abs(n - b) < 0.5 }),
    higherIsGood: true,
  },
  {
    key: 'life',
    label: 'Expectativa de vida',
    title: 'Expectativa de vida ao nascer, em anos (média móvel de 10 anos).',
    pick: (m) => m.lifeExpectancy,
    value: (v) => ({ value: formatNum(v, 1), unit: 'anos' }),
    delta: (n, b) => ({ text: formatSigned(n - b, 1), diff: n - b, stable: Math.abs(n - b) < 0.3 }),
    higherIsGood: true,
  },
  {
    key: 'legitimacy',
    label: 'Legitimidade',
    title: 'Confiança no governo. Abaixo de 35% há risco de ruptura.',
    pick: (m) => m.legitimacy * 100,
    value: (v) => ({ value: formatNum(v, 0), unit: '%' }),
    delta: (n, b) => ({ text: `${formatSigned(n - b, 0)} p.p.`, diff: n - b, stable: Math.abs(n - b) < 0.5 }),
    higherIsGood: true,
  },
  {
    key: 'environment',
    label: 'Ambiente',
    title: 'Saúde ambiental da cidade, de 0% a 100%.',
    pick: (m) => m.environmentHealth,
    value: (v) => ({ value: formatNum(v, 0), unit: '%' }),
    delta: (n, b) => ({ text: `${formatSigned(n - b, 0)} p.p.`, diff: n - b, stable: Math.abs(n - b) < 0.5 }),
    higherIsGood: true,
    wide: true,
  },
];

/** Faixa de indicadores (D-02): seis números com rótulo por extenso, variação em 10 anos e a nota. */
const IndicatorStripImpl: React.FC<IndicatorStripProps> = ({
  metrics,
  currentMetrics,
  viewYear,
  score,
  onOpenScore,
}) => {

  const stats = useMemo(() => {
    if (!currentMetrics) return [];
    const before = metrics[Math.max(0, viewYear - WINDOW)] ?? currentMetrics;
    const from = Math.max(0, viewYear - 40);
    const slice = metrics.slice(from, viewYear + 1);
    const step = Math.max(1, Math.ceil(slice.length / SPARK_POINTS));
    return SPECS.map((spec): StatProps & { key: string; wide?: boolean; basis?: string } => {
      const now = spec.pick(currentMetrics);
      const then = spec.pick(before);
      const d = spec.delta(now, then);
      const horizon = viewYear >= WINDOW ? `em ${WINDOW} anos` : `em ${viewYear} ${viewYear === 1 ? 'ano' : 'anos'}`;
      const tone: StatTone = d.stable ? 'muted' : d.diff > 0 === spec.higherIsGood ? 'good' : 'bad';
      const text = viewYear === 0 ? 'ano inicial' : d.stable ? `estável ${horizon}` : `${d.text} ${horizon}`;
      const shown = spec.value(now);
      return {
        key: spec.key,
        label: spec.label,
        value: shown.value,
        unit: shown.unit,
        delta: text,
        deltaTone: viewYear === 0 ? 'muted' : tone,
        series: slice.filter((_, i) => i % step === 0 || i === slice.length - 1).map(spec.pick),
        title: spec.title,
        wide: spec.wide,
        basis: spec.basis,
      };
    });
  }, [metrics, currentMetrics, viewYear]);

  if (!currentMetrics || !score) return null;

  return (
    <section
      aria-label="Indicadores da sociedade"
      className="flex gap-px overflow-x-auto border-b border-border bg-border md:grid md:grid-cols-[repeat(3,1fr)_200px] xl:grid-cols-[repeat(6,1fr)_200px] 2xl:grid-cols-[repeat(7,1fr)_200px]"
    >
      {stats.map(({ key, wide, basis, ...p }) => (
        <Stat key={key} {...p} className={`${wide ? 'hidden 2xl:flex' : 'flex'} flex-none ${basis ?? 'basis-[140px]'} md:basis-auto`} />
      ))}
      <ScoreBadge overall={viewYear > 0 ? score.overall : null} viewYear={viewYear} pillars={score.pillars} onOpen={onOpenScore} />
    </section>
  );
};

/** D-14: a casca só redesenha quando uma prop muda. */
export const IndicatorStrip = React.memo(IndicatorStripImpl);
