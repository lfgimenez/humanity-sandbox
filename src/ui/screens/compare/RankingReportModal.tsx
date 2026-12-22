import { ListOrdered } from 'lucide-react';
import React from 'react';
import { SCORE_WEIGHT_PROFILES, type ScoreWeightProfileId } from '../../../engine/scoring';
import { TOY_MODEL_NOTE_PT } from '../../copy/toyModel';
import { ReportExportBar, ReportSection, ReportSummary } from '../../components/reports/ReportParts';
import { Modal, ModalHeader } from '../../primitives/Modal';
import { formatNum, formatSigned } from '../../utils/format';
import {
  type RankingReport,
  type RankingSeedLink,
  formatRankingReportAsMarkdown,
  rankingReportCsv,
  survivalCells,
} from './rankingReport';

const PROFILE_IDS = Object.keys(SCORE_WEIGHT_PROFILES) as ScoreWeightProfileId[];

function signedTone(v: number | null): string {
  if (v === null || Math.abs(v) < 0.05) return 'text-muted';
  return v > 0 ? 'text-good' : 'text-bad';
}

const SeedCell: React.FC<{ link: RankingSeedLink; onOpen: () => void }> = ({ link, onOpen }) => {
  const text = (
    <>
      Semente {link.seed} · <span className="num">{formatNum(link.score, 2)}</span>
      {link.extinct ? ' · extinta' : ''}
    </>
  );
  if (!link.hash) return <span className="text-muted">{text}</span>;
  return (
    <a href={link.hash} onClick={onOpen} className="text-accent underline-offset-2 hover:underline">
      {text}
    </a>
  );
};

/** R11: relatório do ranking. Tudo vem das notas por semente que o ranking já calculou. */
export const RankingReportModal: React.FC<{
  open: boolean;
  onClose: () => void;
  report: RankingReport | null;
}> = ({ open, onClose, report }) => {
  if (!open || !report) return null;
  const origin = typeof window !== 'undefined' ? `${window.location.origin}${window.location.pathname}` : '';

  return (
    <Modal open={open} onClose={onClose} labelledBy="ranking-report-title" size="5xl" tall>
      <ModalHeader
        id="ranking-report-title"
        icon={<ListOrdered className="h-4 w-4 text-accent" aria-hidden="true" />}
        title="Relatório do ranking"
        subtitle={`${report.scenarioCount} cenários · sementes 1 a ${report.runs} · ${report.years} anos · perfil ${report.profileLabel}`}
        onClose={onClose}
        closeLabel="Fechar relatório do ranking"
      />
      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-5 text-[13px]">
        <p className="m-0 text-[12px] text-muted">{TOY_MODEL_NOTE_PT}</p>
        <ReportSummary lines={report.summary} />
        <ReportExportBar
          baseName={`ranking-${report.scenarioCount}-cenarios-${report.runs}-sementes`}
          markdown={() => formatRankingReportAsMarkdown(report, origin)}
          csv={() => rankingReportCsv(report)}
        />

        <ReportSection title="Por que o 1º vence" subtitle="Nota mediana de cada pilar entre as sementes, de 0 a 10.">
          <p className="m-0 text-ink">{report.whyText}</p>
          {report.pillars.length > 0 && (
            <div className="overflow-x-auto">
              <table className="w-full text-left tabular-nums text-[13px]">
                <thead>
                  <tr className="border-b border-border text-muted">
                    <th className="py-1.5 font-medium">Pilar</th>
                    <th className="py-1.5 text-right font-medium">Peso</th>
                    <th className="py-1.5 text-right font-medium">1º</th>
                    <th className="py-1.5 text-right font-medium">2º</th>
                    <th className="py-1.5 text-right font-medium">1º − 2º</th>
                    <th className="py-1.5 text-right font-medium">Mediana dos outros</th>
                    <th className="py-1.5 text-right font-medium">1º − outros</th>
                  </tr>
                </thead>
                <tbody>
                  {report.pillars.map((p) => (
                    <tr key={p.key} className="border-b border-border last:border-0">
                      <td className="py-1.5 font-medium text-ink">{p.labelPt}</td>
                      <td className="py-1.5 text-right text-muted">{p.weightPct}%</td>
                      <td className="py-1.5 text-right text-ink">{formatNum(p.leader, 2)}</td>
                      <td className="py-1.5 text-right text-muted">{p.second === null ? '—' : formatNum(p.second, 2)}</td>
                      <td className={`py-1.5 text-right font-semibold ${signedTone(p.deltaSecond)}`}>
                        {p.deltaSecond === null ? '—' : formatSigned(p.deltaSecond, 2)}
                      </td>
                      <td className="py-1.5 text-right text-muted">
                        {p.othersMedian === null ? '—' : formatNum(p.othersMedian, 2)}
                      </td>
                      <td className={`py-1.5 text-right font-semibold ${signedTone(p.deltaOthers)}`}>
                        {p.deltaOthers === null ? '—' : formatSigned(p.deltaOthers, 2)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </ReportSection>

        <ReportSection title="Empates técnicos">
          <p className="m-0 text-ink">{report.tiesText}</p>
        </ReportSection>

        <ReportSection
          title="Sobrevivência e permanência do regime"
          subtitle="Quantas sementes se extinguem e quanto tempo o cenário passa no regime em que começou."
        >
          <p className="m-0 text-ink">{report.survivalText}</p>
          <div className="overflow-x-auto">
            <table className="w-full text-left tabular-nums text-[13px]">
              <thead>
                <tr className="border-b border-border text-muted">
                  <th className="py-1.5 font-medium">Cenário</th>
                  <th className="py-1.5 pl-3 text-right font-medium">Mediana</th>
                  <th className="py-1.5 pl-3 text-right font-medium">Extintas</th>
                  <th className="py-1.5 pl-3 text-right font-medium">Mediana das sobreviventes</th>
                  <th className="py-1.5 pl-3 text-right font-medium">Tempo no regime inicial</th>
                  <th className="py-1.5 pl-3 text-right font-medium">Terminam no regime inicial</th>
                </tr>
              </thead>
              <tbody>
                {report.survival.map((s) => (
                  <tr key={s.key} className="border-b border-border last:border-0">
                    <td className="py-1.5 font-medium text-ink">
                      {s.rank}º · {s.namePt}
                    </td>
                    {survivalCells(s).map((cell, i) => (
                      <td
                        key={i}
                        className={`whitespace-nowrap py-1.5 pl-3 text-right ${i === 1 && s.extinctRuns > 0 ? 'font-semibold text-bad' : 'text-ink'}`}
                      >
                        {cell}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </ReportSection>

        <ReportSection
          title="A ordem resiste aos perfis de peso?"
          subtitle="Posição de cada cenário em cada perfil, reponderada na hora com as notas já calculadas."
        >
          <p className="m-0 text-ink">{report.profilesText}</p>
          <div className="overflow-x-auto">
            <table className="w-full text-left tabular-nums text-[13px]">
              <thead>
                <tr className="border-b border-border text-muted">
                  <th className="py-1.5 font-medium">Cenário</th>
                  {PROFILE_IDS.map((id) => (
                    <th key={id} className="py-1.5 text-right font-medium">
                      {SCORE_WEIGHT_PROFILES[id].labelPt}
                    </th>
                  ))}
                  <th className="py-1.5 text-right font-medium">Variação</th>
                </tr>
              </thead>
              <tbody>
                {report.profiles.map((p) => (
                  <tr key={p.key} className="border-b border-border last:border-0">
                    <td className="py-1.5 font-medium text-ink">{p.namePt}</td>
                    {PROFILE_IDS.map((id) => (
                      <td key={id} className="py-1.5 text-right text-ink">
                        {p.ranks[id]}º
                      </td>
                    ))}
                    <td className={`py-1.5 text-right ${p.swing > 0 ? 'font-semibold text-warn' : 'text-muted'}`}>
                      {p.swing === 0 ? 'estável' : `${p.swing} ${p.swing === 1 ? 'posição' : 'posições'}`}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </ReportSection>

        <ReportSection
          title="Sementes extremas"
          subtitle="A melhor e a pior história de cada cenário. O link abre a história em Simular."
        >
          <div className="overflow-x-auto">
            <table className="w-full text-left tabular-nums text-[13px]">
              <thead>
                <tr className="border-b border-border text-muted">
                  <th className="py-1.5 font-medium">Cenário</th>
                  <th className="py-1.5 text-right font-medium">Mediana</th>
                  <th className="py-1.5 pl-4 font-medium">Melhor semente</th>
                  <th className="py-1.5 pl-4 font-medium">Pior semente</th>
                </tr>
              </thead>
              <tbody>
                {report.extremes.map((e) => (
                  <tr key={e.key} className="border-b border-border last:border-0">
                    <td className="py-1.5 font-medium text-ink">
                      {e.rank}º · {e.namePt}
                    </td>
                    <td className="py-1.5 text-right text-ink">{formatNum(e.median, 2)}</td>
                    <td className="py-1.5 pl-4">
                      <SeedCell link={e.best} onOpen={onClose} />
                    </td>
                    <td className="py-1.5 pl-4">
                      <SeedCell link={e.worst} onOpen={onClose} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {report.extremes.some((e) => e.best.hash === null) && (
            <p className="m-0 text-[12px] text-muted">
              O cenário atual não é um cenário pronto, por isso as sementes dele não têm link.
            </p>
          )}
        </ReportSection>
      </div>
    </Modal>
  );
};
