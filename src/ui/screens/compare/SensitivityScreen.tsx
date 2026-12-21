import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { MonteCarloProgress, MonteCarloResult, ScenarioConfig } from '../../../engine/types';
import { Button } from '../../primitives/Button';
import { Card } from '../../primitives/Card';
import { Select } from '../../primitives/Select';
import { CHART } from '../../theme/chartColors';
import { formatNum, formatUsdShort } from '../../utils/format';
import { ALL_PARAMS, MAIN_PARAMS, getParam, paramEffect, paramId, type ParamSpec } from '../setup/scenarioDraft';
import {
  SENSITIVITY_INDICATORS,
  SWEEP_POINTS,
  type SensitivityIndicator,
  type SensitivityPoint,
  judgeSweep,
  pointFromResult,
  sweepScenario,
  sweepValues,
} from './sensitivityModel';

interface SensitivityScreenProps {
  currentScenario: ScenarioConfig;
  runMonteCarlo: (
    scenario: ScenarioConfig,
    runs: number,
    years: number,
    options?: { signal?: AbortSignal; onProgress?: (progress: MonteCarloProgress) => void }
  ) => Promise<MonteCarloResult>;
}

const DEFAULT_PARAM = paramId(MAIN_PARAMS[0]!);

function showValue(spec: ParamSpec, v: number): string {
  return spec.isMultiplier ? `${formatNum(v, 2)}×` : `${Math.round(v * 100)}%`;
}

interface CurveProps {
  title: string;
  unit: string;
  digits: number;
  spec: ParamSpec;
  points: SensitivityPoint[];
  pick: (p: SensitivityPoint) => { p10: number; p50: number; p90: number };
  current: number;
  domain?: [number, number];
}

const Curve: React.FC<CurveProps> = ({ title, unit, digits, spec, points, pick, current, domain }) => {
  const data = points.map((p) => {
    const b = pick(p);
    return { x: p.value, median: b.p50, band: [b.p10, b.p90] as [number, number] };
  });
  return (
    <Card as="section" aria-label={`${title}: curva pelo controle ${spec.label}`} className="p-3">
      <h4 className="m-0 text-[13px] font-semibold text-ink">{title}</h4>
      <p className="num m-0 mb-1 text-[12px] text-muted">{unit}</p>
      <div className="h-44 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={data} margin={{ top: 6, right: 10, left: -8, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.2} />
            <XAxis
              dataKey="x"
              type="number"
              domain={['dataMin', 'dataMax']}
              ticks={data.map((d) => d.x)}
              tickFormatter={(v: number) => showValue(spec, v)}
              tick={{ fontSize: 11 }}
            />
            <YAxis domain={domain ?? ['auto', 'auto']} tick={{ fontSize: 11 }} tickFormatter={(v: number) => (digits === 0 ? formatUsdShort(v) : formatNum(v, digits))} />
            <Tooltip
              formatter={(v: unknown, name: unknown) => {
                if (Array.isArray(v)) return [`${formatNum(Number(v[0]), digits)} a ${formatNum(Number(v[1]), digits)}`, 'Faixa p10–p90'];
                return [formatNum(Number(v), digits), String(name)];
              }}
              labelFormatter={(l: unknown) => `${spec.label}: ${showValue(spec, Number(l))}`}
              contentStyle={{
                fontSize: '12px',
                backgroundColor: CHART.surface,
                borderColor: CHART.border,
                color: CHART.ink,
                borderRadius: '8px',
              }}
            />
            <ReferenceLine x={current} stroke={CHART.muted} strokeDasharray="3 3" />
            <Area
              dataKey="band"
              name="Faixa p10–p90"
              stroke="none"
              fill={CHART.accent}
              fillOpacity={0.18}
              isAnimationActive={false}
            />
            <Line
              dataKey="median"
              name="Mediana"
              stroke={CHART.accent}
              strokeWidth={2}
              dot={{ r: 3 }}
              isAnimationActive={false}
            />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </Card>
  );
};

/**
 * Análise de sensibilidade (F-04): escolhe um controle do cenário atual, varre cinco valores e mostra a
 * curva da nota e de dois indicadores. Cada ponto da curva é uma rodada de sementes.
 */
export const SensitivityScreen: React.FC<SensitivityScreenProps> = ({ currentScenario, runMonteCarlo }) => {
  const [paramKey, setParamKey] = useState(DEFAULT_PARAM);
  const [runs, setRuns] = useState(10);
  const [years, setYears] = useState(100);
  const [indA, setIndA] = useState<SensitivityIndicator>('gdpPerCapita');
  const [indB, setIndB] = useState<SensitivityIndicator>('avgHappiness');
  const [points, setPoints] = useState<SensitivityPoint[]>([]);
  const [done, setDone] = useState<{ spec: ParamSpec; scenarioName: string; runs: number; years: number } | null>(null);
  const [running, setRunning] = useState(false);
  const [step, setStep] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const spec = useMemo(() => ALL_PARAMS.find((p) => paramId(p) === paramKey) ?? MAIN_PARAMS[0]!, [paramKey]);

  const current = getParam(currentScenario, spec);
  const values = useMemo(() => sweepValues(spec, SWEEP_POINTS, current), [spec, current]);

  useEffect(() => () => abortRef.current?.abort(), []);

  const run = async () => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setRunning(true);
    setError(null);
    setPoints([]);
    setDone(null);
    const out: SensitivityPoint[] = [];
    try {
      for (let i = 0; i < values.length; i += 1) {
        setStep(i + 1);
        const value = values[i]!;
        const result = await runMonteCarlo(sweepScenario(currentScenario, spec, value), runs, years, {
          signal: controller.signal,
        });
        out.push(pointFromResult(value, result));
        setPoints([...out]);
      }
      setDone({ spec, scenarioName: currentScenario.namePt, runs, years });
    } catch (err) {
      if (!(err instanceof DOMException && err.name === 'AbortError')) {
        setError(err instanceof Error ? err.message : 'A análise falhou.');
      }
    } finally {
      setRunning(false);
    }
  };

  const cancel = () => abortRef.current?.abort();
  const verdict = useMemo(() => judgeSweep(points), [points]);
  const metaA = SENSITIVITY_INDICATORS.find((i) => i.id === indA)!;
  const metaB = SENSITIVITY_INDICATORS.find((i) => i.id === indB)!;
  const shownSpec = done?.spec ?? spec;

  return (
    <div className="mx-auto grid w-full max-w-[1100px] gap-4 p-4 sm:p-5">
      <header>
        <div className="label">Comparar · sensibilidade</div>
        <h1 className="m-0 mt-1 text-[22px] font-semibold text-ink">Quais controles importam?</h1>
        <p className="m-0 mt-1 max-w-[70ch] text-[13px] text-muted">
          Escolha um controle do cenário atual. O app roda o cenário com cinco valores dele, em várias sementes, e mostra
          como a nota e dois indicadores mudam.
        </p>
      </header>

      <Card as="section" aria-label="Experimento de sensibilidade" className="grid gap-3 p-4 md:grid-cols-[1.4fr_1fr_1fr_1fr]">
        <label className="grid gap-1 md:col-span-1">
          <span className="text-[12px] text-muted">Controle</span>
          <Select value={paramKey} disabled={running} onChange={(e) => setParamKey(e.target.value)}>
            <optgroup label="Principais">
              {MAIN_PARAMS.map((p) => (
                <option key={paramId(p)} value={paramId(p)}>
                  {p.label}
                </option>
              ))}
            </optgroup>
            <optgroup label="Mais ajustes">
              {ALL_PARAMS.filter((p) => !MAIN_PARAMS.includes(p)).map((p) => (
                <option key={paramId(p)} value={paramId(p)}>
                  {p.label}
                </option>
              ))}
            </optgroup>
          </Select>
        </label>
        <label className="grid gap-1">
          <span className="text-[12px] text-muted">Indicador 1</span>
          <Select value={indA} onChange={(e) => setIndA(e.target.value as SensitivityIndicator)}>
            {SENSITIVITY_INDICATORS.map((i) => (
              <option key={i.id} value={i.id}>
                {i.label}
              </option>
            ))}
          </Select>
        </label>
        <label className="grid gap-1">
          <span className="text-[12px] text-muted">Indicador 2</span>
          <Select value={indB} onChange={(e) => setIndB(e.target.value as SensitivityIndicator)}>
            {SENSITIVITY_INDICATORS.map((i) => (
              <option key={i.id} value={i.id}>
                {i.label}
              </option>
            ))}
          </Select>
        </label>
        <div className="grid grid-cols-2 gap-2">
          <label className="grid gap-1">
            <span className="text-[12px] text-muted">Sementes</span>
            <input
              type="number"
              min={5}
              max={30}
              value={runs}
              disabled={running}
              onChange={(e) => setRuns(Math.max(5, Math.min(30, Math.floor(Number(e.target.value)) || 5)))}
              className="num min-h-9 w-full min-w-0 rounded-control border border-control bg-surface px-2 text-[13px] text-ink disabled:opacity-60"
            />
          </label>
          <label className="grid gap-1">
            <span className="text-[12px] text-muted">Anos</span>
            <input
              type="number"
              min={50}
              max={500}
              step={50}
              value={years}
              disabled={running}
              onChange={(e) => setYears(Math.max(50, Math.min(500, Math.floor(Number(e.target.value)) || 50)))}
              className="num min-h-9 w-full min-w-0 rounded-control border border-control bg-surface px-2 text-[13px] text-ink disabled:opacity-60"
            />
          </label>
        </div>
        <p className="m-0 text-[13px] text-muted md:col-span-4">
          {(paramEffect(spec) || spec.label).replace(/\.$/, '')}. Cenário base: <strong className="text-ink">{currentScenario.namePt}</strong>, com{' '}
          {spec.label.toLowerCase()} em <span className="num text-ink">{showValue(spec, current)}</span>. Valores testados:{' '}
          <span className="num text-ink">{values.map((v) => showValue(spec, v)).join(', ')}</span>.
        </p>
        <div className="flex flex-wrap items-center gap-3 md:col-span-4">
          {running ? (
            <Button onClick={cancel}>Cancelar</Button>
          ) : (
            <Button variant="primary" onClick={() => void run()}>
              Rodar {values.length} valores × {runs} sementes
            </Button>
          )}
          <span role="status" className="text-[13px] text-muted">
            {running ? `Valor ${step} de ${values.length}: ${showValue(spec, values[step - 1] ?? 0)}` : ''}
            {error ? <span className="text-bad">{error}</span> : null}
          </span>
        </div>
      </Card>

      {points.length > 0 && (
        <>
          {verdict && done && (
            <Card as="section" aria-label="Leitura da curva" className="p-4">
              <div className="label">Leitura</div>
              <p className="m-0 mt-1 text-[14px] text-ink">
                Mexer em <strong>{done.spec.label.toLowerCase()}</strong> de {showValue(done.spec, points[0]!.value)} para{' '}
                {showValue(done.spec, points[points.length - 1]!.value)} muda a nota mediana em{' '}
                <span className="num">
                  {verdict.delta >= 0 ? '+' : '−'}
                  {formatNum(Math.abs(verdict.delta), 2)}
                </span>{' '}
                {Math.abs(verdict.delta) === 1 ? 'ponto' : 'pontos'}. O efeito é <strong>{verdict.strength}</strong>
                {verdict.noisy ? ', menor que a variação entre sementes: não dá para afirmar a direção' : ''}.
              </p>
              <p className="m-0 mt-1 text-[13px] text-muted">
                Melhor nota em {showValue(done.spec, verdict.best.value)} ({formatNum(verdict.best.score.p50, 2)}), pior em{' '}
                {showValue(done.spec, verdict.worst.value)} ({formatNum(verdict.worst.score.p50, 2)}).{' '}
                {done.runs} sementes, {done.years} anos. A faixa vai do percentil 10 ao 90. A linha tracejada marca o valor
                do cenário base.
              </p>
            </Card>
          )}
          <div className="grid gap-3 lg:grid-cols-3">
            <Curve
              title="Nota do cenário"
              unit="de 0 a 10"
              digits={1}
              spec={shownSpec}
              points={points}
              pick={(p) => p.score}
              current={current}
              domain={[0, 10]}
            />
            <Curve
              title={metaA.label}
              unit={metaA.unit}
              digits={metaA.digits}
              spec={shownSpec}
              points={points}
              pick={(p) => p.indicators[indA]}
              current={current}
            />
            <Curve
              title={metaB.label}
              unit={metaB.unit}
              digits={metaB.digits}
              spec={shownSpec}
              points={points}
              pick={(p) => p.indicators[indB]}
              current={current}
            />
          </div>
          <p className="m-0 text-[12px] text-muted">
            Indicadores no último ano de cada história. Cada ponto usa as mesmas sementes; só o controle muda. Modelo de
            brinquedo: serve para comparar hipóteses, não para prever países.
          </p>
        </>
      )}
    </div>
  );
};
