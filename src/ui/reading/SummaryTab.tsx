import React, { useMemo, useState } from 'react';
import type { Religion, ScenarioConfig, SimulationEvent, YearMetrics } from '../../engine/types';
import { questionFor } from '../copy/presetQuestions';
import { explainEvent } from '../copy/eventExplanations';
import { Button } from '../primitives/Button';
import { RELIGION_COLORS } from '../theme/chartPalette';
import { classifyEvent } from '../utils/eventMarks';
import { formatNum, formatUsdText, joinPt, RELIGION_LABEL_PT } from '../utils/format';
import { MarkGlyph } from '../transport/EventMark';

interface SummaryTabProps {
  scenario: ScenarioConfig;
  metrics: YearMetrics[];
  currentMetrics: YearMetrics | null;
  events: SimulationEvent[];
  viewYear: number;
}

function trendWord(from: number, to: number, eps: number): 'caiu' | 'subiu' | 'ficou estável' {
  if (Math.abs(to - from) < eps) return 'ficou estável';
  return to > from ? 'subiu' : 'caiu';
}

/** Resumo: a pergunta do cenário, três fatos até o ano visto, a religião e o último evento. */
export const SummaryTab: React.FC<SummaryTabProps> = ({ scenario, metrics, currentMetrics, events, viewYear }) => {
  const [whyOpen, setWhyOpen] = useState(false);
  const first = metrics[0] ?? null;

  const facts = useMemo(() => {
    if (!first || !currentMetrics) return [];
    const out: React.ReactNode[] = [];
    if (viewYear === 0) {
      out.push(
        <>
          A cidade começa com <span className="num">{currentMetrics.population}</span> habitantes e renda de{' '}
          <span className="num">{formatUsdText(currentMetrics.gdpPerCapita)}</span> por pessoa.
        </>
      );
      return out;
    }
    if (currentMetrics.population === 0) {
      const extinctYear = metrics.find((m) => m.population === 0)?.year ?? currentMetrics.year;
      out.push(<>A população se extinguiu no ano {extinctYear}.</>);
      return out;
    }
    const incomeWord = trendWord(first.gdpPerCapita, currentMetrics.gdpPerCapita, first.gdpPerCapita * 0.02);
    out.push(
      <>
        A renda por pessoa{' '}
        {incomeWord === 'ficou estável' ? (
          <>
            ficou estável em <span className="num">{formatUsdText(currentMetrics.gdpPerCapita)}</span>.
          </>
        ) : (
          <>
            foi de <span className="num">{formatUsdText(first.gdpPerCapita)}</span> para{' '}
            <span className="num">{formatUsdText(currentMetrics.gdpPerCapita)}</span>.
          </>
        )}
      </>
    );
    const giniWord = trendWord(first.incomeGini, currentMetrics.incomeGini, 0.01);
    out.push(
      <>
        A desigualdade {giniWord}
        {giniWord === 'ficou estável' ? ' ' : ' de '}
        {giniWord === 'ficou estável' ? (
          <>
            em <span className="num">{formatNum(currentMetrics.incomeGini, 2)}</span>.
          </>
        ) : (
          <>
            <span className="num">{formatNum(first.incomeGini, 2)}</span> para{' '}
            <span className="num">{formatNum(currentMetrics.incomeGini, 2)}</span>.
          </>
        )}
      </>
    );
    const changes = events.filter((e) => e.type === 'regime_change' && e.year <= viewYear);
    const vanished = (Object.keys(first.religionCounts) as Religion[]).filter(
      (r) => r !== 'sem religião' && (first.religionCounts[r] ?? 0) > 0 && (currentMetrics.religionCounts[r] ?? 0) === 0
    );
    out.push(
      <>
        {changes.length === 0
          ? 'O regime não mudou nenhuma vez.'
          : changes.length === 1
            ? `O regime mudou uma vez, no ano ${changes[0]!.year}.`
            : `O regime mudou ${changes.length} vezes, a última no ano ${changes[changes.length - 1]!.year}.`}
        {vanished.length > 0 &&
          ` ${joinPt(vanished.map((r) => RELIGION_LABEL_PT[r] ?? r))} ${vanished.length > 1 ? 'desapareceram' : 'desapareceu'} da cidade.`}
      </>
    );
    return out;
  }, [first, currentMetrics, metrics, events, viewYear]);

  const religion = useMemo(() => {
    if (!currentMetrics) return [];
    return (Object.entries(currentMetrics.religionCounts) as Array<[Religion, number]>)
      .filter(([, n]) => n > 0)
      .sort((a, b) => b[1] - a[1]);
  }, [currentMetrics]);
  const religionTotal = religion.reduce((s, [, n]) => s + n, 0);

  const lastEvent = useMemo(() => {
    for (let i = events.length - 1; i >= 0; i--) {
      const e = events[i]!;
      if (e.year > viewYear || e.year === 0) continue;
      const info = classifyEvent(e);
      if (info) return { event: e, info };
    }
    return null;
  }, [events, viewYear]);

  return (
    <div className="flex flex-col gap-[18px] p-[18px]">
      <div className="flex flex-col gap-1.5">
        <span className="label">Pergunta do cenário</span>
        <h2 className="text-[20px] font-semibold leading-tight text-ink">{questionFor(scenario)}</h2>
      </div>

      <div className="flex flex-col gap-2">
        <span className="label">Até o ano {viewYear}</span>
        {facts.map((f, i) => (
          <p key={i} className="m-0 text-ink">
            {f}
          </p>
        ))}
      </div>

      {religion.length > 0 && (
        <div className="flex flex-col gap-2">
          <span className="label">Religião · {religionTotal} habitantes</span>
          <div
            role="img"
            aria-label={religion.map(([r, n]) => `${RELIGION_LABEL_PT[r] ?? r} ${n}`).join(', ')}
            className="flex h-3.5 gap-0.5 overflow-hidden rounded-[4px]"
          >
            {religion.map(([r, n]) => (
              <span key={r} style={{ flex: n, backgroundColor: RELIGION_COLORS[r] }} />
            ))}
          </div>
          <div className="flex flex-wrap gap-x-3.5 gap-y-1 text-[12px] text-muted">
            {religion.map(([r, n]) => (
              <span key={r}>
                <span
                  aria-hidden="true"
                  className="mr-1.5 inline-block h-2 w-2"
                  style={{ backgroundColor: RELIGION_COLORS[r] }}
                />
                {RELIGION_LABEL_PT[r] ?? r} <span className="num">{n}</span>
              </span>
            ))}
          </div>
        </div>
      )}

      <div className="flex flex-col gap-2 rounded-card border border-border bg-raised p-3.5">
        <span className="label">Último evento</span>
        {lastEvent ? (
          <>
            <div className="flex items-center gap-2">
              <MarkGlyph shape={lastEvent.info.shape} tone={lastEvent.info.tone} />
              <span className="text-[15px] font-semibold text-ink">{lastEvent.info.labelPt}</span>
              <span className="num text-muted">Ano {lastEvent.event.year}</span>
            </div>
            <p className="m-0 text-[13px] text-ink">{lastEvent.event.descriptionPt}</p>
            <Button
              variant="secondary"
              className="self-start"
              aria-expanded={whyOpen}
              onClick={() => setWhyOpen((v) => !v)}
            >
              Por que isso aconteceu
            </Button>
            {whyOpen && <WhyEvent explanation={explainEvent(lastEvent.event, lastEvent.info.kind)} />}
          </>
        ) : (
          <p className="m-0 text-muted">Ainda não houve seca, crise, pandemia nem troca de regime.</p>
        )}
      </div>
    </div>
  );
};

const WhyEvent: React.FC<{ explanation: ReturnType<typeof explainEvent> }> = ({ explanation }) => (
  <div className="flex flex-col gap-1.5 text-[13px] text-muted">
    <p className="m-0">{explanation.general}</p>
    {explanation.causes.length > 0 && (
      <div>
        <span className="text-ink">Causas neste caso</span>
        <ul className="m-0 mt-0.5 list-disc pl-4">
          {explanation.causes.map((c) => (
            <li key={c}>{c}</li>
          ))}
        </ul>
      </div>
    )}
    {explanation.details.length > 0 && (
      <div>
        <span className="text-ink">Detalhes deste caso</span>
        <ul className="m-0 mt-0.5 list-disc pl-4">
          {explanation.details.map((d) => (
            <li key={d}>{d}</li>
          ))}
        </ul>
      </div>
    )}
    {explanation.transition && <p className="m-0">{explanation.transition}</p>}
    {explanation.hazard && <p className="m-0 num">{explanation.hazard}</p>}
  </div>
);
