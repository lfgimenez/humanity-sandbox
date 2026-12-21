import React from 'react';
import type { SeedBandController } from '../../hooks/useSeedBand';
import { verdictConfidence, type Verdict } from '../../narrative/reportInsights';
import { SeedBandButton } from './SeedPlacementBlock';

const ANSWER_TONE: Record<Verdict['answer'], string> = {
  Sim: 'bg-good/15 text-good',
  Não: 'bg-bad/15 text-bad',
  'Em parte': 'bg-warn/15 text-warn',
};

/** R1: a resposta à pergunta do cenário, com três evidências e o grau de confiança. */
export const VerdictBlock: React.FC<{ verdict: Verdict; band: SeedBandController }> = ({ verdict, band }) => {
  const confidence = band.summary ? verdictConfidence(verdict.answer, band.summary) : null;
  return (
    <section aria-labelledby="relatorio-veredito" className="rounded-xl border border-border bg-raised p-3.5">
      <div className="text-[11px] font-bold uppercase tracking-wider text-muted">Veredito</div>
      <h3 id="relatorio-veredito" className="m-0 mt-0.5 text-[15px] font-semibold text-ink">
        {verdict.questionPt}
      </h3>
      <div className="mt-2 flex flex-wrap items-start gap-2.5">
        <span className={`rounded-full px-2.5 py-0.5 text-[13px] font-bold ${ANSWER_TONE[verdict.answer]}`}>
          {verdict.answer}
        </span>
        <ul className="m-0 flex min-w-0 flex-1 list-disc flex-col gap-0.5 pl-4 text-ink">
          {verdict.evidencesPt.map((e) => (
            <li key={e}>{e}</li>
          ))}
        </ul>
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-2 text-muted">
        <span>{confidence ? confidence.sentencePt : 'Confiança não medida: falta a faixa de 20 sementes.'}</span>
        {!confidence && <SeedBandButton band={band} />}
      </div>
    </section>
  );
};
