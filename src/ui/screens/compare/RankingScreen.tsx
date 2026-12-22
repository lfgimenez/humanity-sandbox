import { X } from 'lucide-react';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  SCORE_PILLAR_META,
  SCORE_WEIGHT_PROFILES,
  type ScoreWeightProfileId,
  type ScoreWeights,
} from '../../../engine/scoring';
import { MIN_SEEDS_FOR_RANKING, rescoreSeed, summarizeSeedScores } from '../../../engine/seedScores';
import type { ScenarioConfig } from '../../../engine/types';
import { SCENARIO_CATEGORY_ORDER, SCENARIO_PRESETS } from '../../../scenarios/presets';
import { MonteCarloReportModal } from '../../components/scenarios/MonteCarloReportModal';
import { MonteCarloResultPanel } from '../../components/scenarios/MonteCarloResultPanel';
import type { NarrativeController } from '../../hooks/useNarrative';
import { buildMonteCarloReport } from '../../narrative/advancedReports';
import { buildMonteCarloInsights } from '../../narrative/monteCarloInsights';
import { type DetailedMonteCarlo, runMonteCarloDetailed } from '../../utils/monteCarloRunsPool';
import { Button } from '../../primitives/Button';
import { Card } from '../../primitives/Card';
import { Modal, ModalHeader } from '../../primitives/Modal';
import { formatNum } from '../../utils/format';
import {
  WEIGHT_PILLAR_KEYS,
  type WeightChoice,
  buildRanking,
  initialFreeWeights,
  normalizeFreeWeights,
  rankChanges,
  rankMap,
  rankingTotals,
  resolveWeightChoice,
  weightsPercent,
} from './rankingModel';
import { RankingReportModal } from './RankingReportModal';
import { buildRankingReport } from './rankingReport';
import { RankingTable } from './RankingTable';
import type { RankingController } from './useRanking';

export interface SeedRunRequest {
  id: number;
  scenario: ScenarioConfig;
  runs: number;
}

/** Referências que acompanham o cenário atual quando ninguém escolheu outros. */
const DEFAULT_REFERENCES = [
  'baseline',
  'social_democracy',
  'free_market_minarchist',
  'autocracy',
  'theocracy',
  'anarchy',
  'military_dictatorship',
  'utopian_communism',
];

const CURRENT_KEY = 'current';
const PROFILE_IDS = Object.keys(SCORE_WEIGHT_PROFILES) as ScoreWeightProfileId[];
const PILLAR_LABELS = Object.values(SCORE_PILLAR_META).map((m) => m.labelPt);

function formatElapsed(ms: number): string {
  const sec = Math.max(0, ms) / 1000;
  if (sec < 60) return `${formatNum(sec, 1)} s`;
  return `${Math.floor(sec / 60)} min ${String(Math.round(sec % 60)).padStart(2, '0')} s`;
}

interface RankingScreenProps {
  ranking: RankingController;
  /**
   * Usado só no detalhe de um cenário: as faixas ao longo do tempo e, para o relatório (R12), o resumo
   * de cada semente. Sem valor, usa o pool de workers.
   */
  runMonteCarloDetailed?: typeof runMonteCarloDetailed;
  currentScenario: ScenarioConfig;
  narrative: NarrativeController;
  /** Pedido do Novo experimento: roda o ranking assim que a tela abre. */
  runRequest: SeedRunRequest | null;
  onRequestHandled: (id: number) => void;
}

/** Ranking por sementes: qual cenário vai melhor, e com que certeza (H4). */
export const RankingScreen: React.FC<RankingScreenProps> = ({
  ranking,
  runMonteCarloDetailed: runDetailed = runMonteCarloDetailed,
  currentScenario,
  narrative,
  runRequest,
  onRequestHandled,
}) => {
  const currentIsPreset = Boolean(SCENARIO_PRESETS[currentScenario.id]);
  const currentKey = currentIsPreset ? currentScenario.id : CURRENT_KEY;

  const [runs, setRuns] = useState(20);
  const [years, setYears] = useState(() => Math.max(50, Math.min(1000, currentScenario.durationYears || 100)));
  const [selected, setSelected] = useState<Set<string>>(
    () => new Set([currentKey, ...DEFAULT_REFERENCES])
  );
  const [profileId, setProfileId] = useState<WeightChoice>('balanced');
  const [freeRaw, setFreeRaw] = useState<ScoreWeights>(initialFreeWeights);
  const choice = resolveWeightChoice(profileId, freeRaw);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [detailKey, setDetailKey] = useState<string | null>(null);
  const [reportOpen, setReportOpen] = useState(false);
  const [rankingReportOpen, setRankingReportOpen] = useState(false);
  const [detailRun, setDetailRun] = useState<DetailedMonteCarlo | null>(null);
  const detailResult = detailRun?.result ?? null;
  const [detailError, setDetailError] = useState<string | null>(null);

  const scenarioFor = (key: string): ScenarioConfig | null => {
    if (key === currentKey) return currentScenario;
    return SCENARIO_PRESETS[key] ?? null;
  };

  const chosen = useMemo(
    () =>
      [...selected]
        .map((key) => ({ key, scenario: scenarioFor(key) }))
        .filter((x): x is { key: string; scenario: ScenarioConfig } => x.scenario !== null),
    [selected, currentScenario]
  );

  const start = () => {
    void ranking.run({
      scenarios: chosen,
      runs,
      years,
      weights: choice.weights,
      profileLabel: choice.label,
    });
  };

  // Pedido vindo do Novo experimento: o cenário montado entra primeiro, com as referências.
  const handledRef = useRef(0);
  useEffect(() => {
    if (!runRequest || runRequest.id === handledRef.current) return;
    handledRef.current = runRequest.id;
    onRequestHandled(runRequest.id);
    const req = runRequest.scenario;
    const reqIsPreset = Boolean(SCENARIO_PRESETS[req.id]);
    const key = reqIsPreset ? req.id : CURRENT_KEY;
    const refs = DEFAULT_REFERENCES.filter((id) => id !== key);
    const list = [
      { key, scenario: req },
      ...refs.map((id) => ({ key: id, scenario: SCENARIO_PRESETS[id]! })),
    ];
    setRuns(runRequest.runs);
    setYears(Math.max(50, Math.min(1000, req.durationYears)));
    setSelected(new Set(list.map((x) => x.key)));
    void ranking.run({
      scenarios: list,
      runs: runRequest.runs,
      years: Math.max(50, Math.min(1000, req.durationYears)),
      weights: choice.weights,
      profileLabel: choice.label,
    });
  }, [runRequest, ranking, onRequestHandled]);

  // P1-10: as notas de cada semente guardam os pilares; trocar o perfil só repondera, sem rodar de novo.
  const weightsKey = JSON.stringify(choice.weights ?? null);
  const entries = useMemo(
    () =>
      ranking.entries.map((e) => ({
        ...e,
        summary: summarizeSeedScores(e.summary.scores.map((s) => rescoreSeed(s, choice.weights))),
      })),
    [ranking.entries, weightsKey]
  );
  const rows = useMemo(() => buildRanking(entries), [entries]);
  const totals = useMemo(() => rankingTotals(rows), [rows]);
  const running = ranking.status === 'running';

  // F-06: guarda a ordem do lote anterior com outro perfil de pesos, para mostrar quem subiu e quem desceu.
  // Ao trocar o perfil, a tabela muda na hora e mostra quem subiu e quem desceu.
  const lastDoneRef = useRef<{ label: string; ranks: Record<string, number> } | null>(null);
  const [previousProfile, setPreviousProfile] = useState<{ label: string; ranks: Record<string, number> } | null>(null);
  useEffect(() => {
    if (ranking.status === 'running') {
      lastDoneRef.current = null;
      setPreviousProfile(null);
      return;
    }
    if (rows.length === 0) return;
    const current = { label: choice.label, ranks: rankMap(rows) };
    const before = lastDoneRef.current;
    if (before && before.label !== current.label) setPreviousProfile(before);
    lastDoneRef.current = current;
  }, [rows, choice.label, ranking.status]);
  const changes = useMemo(
    () => (previousProfile ? rankChanges(rows, previousProfile.ranks) : null),
    [rows, previousProfile]
  );
  // R11: o relatório do ranking repondera as notas já calculadas; não roda nada de novo.
  const rankingReport = useMemo(
    () =>
      rankingReportOpen && ranking.entries.length > 0
        ? buildRankingReport({
            entries: ranking.entries,
            weights: choice.weights,
            profileLabel: choice.label,
            runs: ranking.lastJob?.runs ?? runs,
            years: ranking.lastJob?.years ?? years,
          })
        : null,
    [rankingReportOpen, ranking.entries, weightsKey, choice.label, ranking.lastJob, runs, years]
  );
  const detail = detailKey ? (entries.find((e) => e.key === detailKey) ?? null) : null;
  const detailYears = ranking.lastJob?.years ?? years;
  const report = useMemo(
    () =>
      detail && detailRun
        ? buildMonteCarloReport(
            detailRun.result,
            detail.scenario,
            buildMonteCarloInsights(detailRun.digests, detailRun.result.years)
          )
        : null,
    [detail, detailRun]
  );

  // As faixas ao longo do tempo rodam só quando alguém abre o detalhe do cenário.
  useEffect(() => {
    setDetailRun(null);
    setDetailError(null);
    if (!detail) return;
    const controller = new AbortController();
    // P1-3: as mesmas sementes e o mesmo horizonte da tabela, para as medianas baterem.
    runDetailed(detail.scenario, detail.summary.seeds, detailYears, { signal: controller.signal })
      .then(setDetailRun)
      .catch((err: unknown) => {
        if (err instanceof Error && err.name === 'AbortError') return;
        setDetailError(err instanceof Error ? err.message : String(err));
      });
    return () => controller.abort();
  }, [detailKey, ranking.entries, detailYears, runDetailed]);
  const batchSize = chosen.length * runs * years;

  const toggle = (key: string) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });

  const p = ranking.progress;
  const progressPct = p && p.totalRuns > 0 ? Math.round((p.completedRuns / p.totalRuns) * 100) : 0;
  const headerJob = ranking.lastJob;

  return (
    <div className="mx-auto w-full max-w-[1280px] space-y-4 px-4 py-5 sm:px-6">
      <div>
        <span className="label">
          Comparar
          {headerJob ? ` · ${headerJob.scenarioCount} cenários · ${headerJob.years} anos` : ''}
        </span>
        <h1 className="mt-1 text-[22px] font-semibold leading-tight text-ink">
          Qual cenário vai melhor, e com que certeza?
        </h1>
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_320px]">
        <section aria-label="Ranking" className="min-w-0 space-y-3">
          {running && p && (
            <Card role="status" aria-live="polite" className="p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="text-[14px] font-semibold text-ink">
                    Cenário {p.scenarioIndex + 1} de {p.scenarioCount}: {p.scenarioName}
                  </div>
                  <div className="num text-[12px] text-muted">
                    Semente {p.completedRuns} de {p.totalRuns} · {formatElapsed(p.elapsedMs)}
                  </div>
                </div>
                <Button variant="secondary" onClick={ranking.cancel}>
                  <X className="h-4 w-4" aria-hidden="true" />
                  Cancelar
                </Button>
              </div>
              <div className="mt-3 h-2 overflow-hidden rounded-pill bg-raised" aria-hidden="true">
                <div
                  className="h-full rounded-pill bg-accent transition-all duration-300"
                  style={{ width: `${Math.max(progressPct, 3)}%` }}
                />
              </div>
            </Card>
          )}

          {ranking.status === 'error' && (
            <p role="alert" className="rounded-control border border-bad px-3 py-2 text-[13px] text-bad">
              {ranking.error}
            </p>
          )}
          {ranking.status === 'cancelled' && (
            <p role="status" className="rounded-control border border-border bg-raised px-3 py-2 text-[13px] text-ink">
              Execução cancelada.
              {rows.length > 0 ? ' A tabela mostra os cenários que terminaram.' : ''}
            </p>
          )}

          {rows.length > 0 ? (
            <>
              <RankingTable
                rows={rows}
                onOpenDetail={setDetailKey}
                changes={changes}
                previousLabel={previousProfile?.label ?? null}
              />
              {!running && (
                <div className="flex justify-end">
                  <Button variant="secondary" onClick={() => setRankingReportOpen(true)}>
                    Relatório do ranking
                  </Button>
                </div>
              )}
              {headerJob && (
                <p className="text-[12px] text-muted">
                  Sementes 1 a {headerJob.runs}, as mesmas para todos os cenários. A faixa vai do percentil 10 ao 90.
                  Clique no nome de um cenário para ver as faixas ao longo do tempo. Perfil de pesos:{' '}
                  {choice.label}. Trocar o perfil reordena a tabela na hora.
                </p>
              )}
            </>
          ) : (
            !running && (
              <Card className="border-dashed p-8 text-center text-[14px] text-muted">
                Escolha os cenários e rode. Cada um roda com várias sementes, e a tabela mostra a nota mediana e a
                faixa do percentil 10 ao 90.
              </Card>
            )
          )}
        </section>

        <aside aria-label="Configuração do ranking" className="min-w-0 space-y-3">
          <Card className="p-4">
            <span className="label">Experimento</span>
            <div className="mt-2 grid grid-cols-2 gap-3">
              <label className="grid gap-1">
                <span className="text-[12px] text-muted">Sementes</span>
                <input
                  type="number"
                  min={5}
                  max={50}
                  value={runs}
                  disabled={running}
                  onChange={(e) => setRuns(Math.max(5, Math.min(50, Math.floor(Number(e.target.value)) || 5)))}
                  className="num min-h-9 w-full min-w-0 rounded-control border border-control bg-surface px-2 text-[13px] text-ink disabled:opacity-60"
                />
              </label>
              <label className="grid gap-1">
                <span className="text-[12px] text-muted">Horizonte (anos)</span>
                <input
                  type="number"
                  min={50}
                  max={1000}
                  step={50}
                  value={years}
                  disabled={running}
                  onChange={(e) =>
                    setYears(Math.max(50, Math.min(1000, Math.floor(Number(e.target.value)) || 50)))
                  }
                  className="num min-h-9 w-full min-w-0 rounded-control border border-control bg-surface px-2 text-[13px] text-ink disabled:opacity-60"
                />
              </label>
            </div>

            <div className="mt-3">
              <Button
                variant="secondary"
                className="w-full justify-between"
                aria-expanded={pickerOpen}
                onClick={() => setPickerOpen((v) => !v)}
              >
                <span>Cenários</span>
                <span className="num text-muted">{chosen.length} escolhidos</span>
              </Button>
              {pickerOpen && (
                <div className="mt-2 max-h-72 space-y-3 overflow-y-auto rounded-control border border-border p-3">
                  {!currentIsPreset && (
                    <label className="flex min-h-8 items-center gap-2 text-[13px] text-ink">
                      <input
                        type="checkbox"
                        checked={selected.has(CURRENT_KEY)}
                        onChange={() => toggle(CURRENT_KEY)}
                        className="h-4 w-4 accent-accent"
                      />
                      <span>{currentScenario.namePt} (cenário atual)</span>
                    </label>
                  )}
                  {SCENARIO_CATEGORY_ORDER.map((cat) => {
                    const items = Object.values(SCENARIO_PRESETS).filter(
                      (s) => (s.categoryPt ?? 'Democracias & Reformas') === cat
                    );
                    if (items.length === 0) return null;
                    return (
                      <fieldset key={cat} className="grid gap-0.5">
                        <legend className="label mb-1">{cat}</legend>
                        {items.map((s) => (
                          <label key={s.id} className="flex min-h-8 items-center gap-2 text-[13px] text-ink">
                            <input
                              type="checkbox"
                              checked={selected.has(s.id)}
                              onChange={() => toggle(s.id)}
                              className="h-4 w-4 accent-accent"
                            />
                            <span>{s.namePt}</span>
                          </label>
                        ))}
                      </fieldset>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="mt-3">
              <span className="text-[13px] font-medium text-ink">O que a nota valoriza</span>
              <div role="group" aria-label="Perfil de pesos" className="mt-1.5 flex flex-wrap gap-1.5">
                {PROFILE_IDS.map((id) => (
                  <Button
                    key={id}
                    variant="secondary"
                    aria-pressed={profileId === id}
                    disabled={running}
                    className={profileId === id ? 'border-accent' : ''}
                    onClick={() => setProfileId(id)}
                  >
                    {SCORE_WEIGHT_PROFILES[id].labelPt}
                  </Button>
                ))}
                <Button
                  variant="secondary"
                  aria-pressed={profileId === 'free'}
                  disabled={running}
                  onClick={() => setProfileId('free')}
                >
                  Livre
                </Button>
              </div>
              <p className="mt-1.5 text-[12px] text-muted">{choice.description}</p>
              {profileId === 'free' && (
                <div className="mt-2 grid gap-2 rounded-control border border-border p-3">
                  {WEIGHT_PILLAR_KEYS.map((k, i) => (
                    <label key={k} className="grid gap-0.5">
                      <span className="flex items-baseline justify-between gap-2 text-[12px] text-ink">
                        <span>{PILLAR_LABELS[i]}</span>
                        <span className="num text-muted">
                          {freeRaw[k]} · {weightsPercent(normalizeFreeWeights(freeRaw))[i]}%
                        </span>
                      </span>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        step={1}
                        value={freeRaw[k]}
                        disabled={running}
                        aria-valuetext={`${freeRaw[k]} pontos, ${weightsPercent(normalizeFreeWeights(freeRaw))[i]}% do total`}
                        onChange={(e) => setFreeRaw({ ...freeRaw, [k]: Number(e.target.value) })}
                        className="h-1.5 w-full cursor-pointer accent-accent"
                      />
                    </label>
                  ))}
                  <Button variant="ghost" disabled={running} onClick={() => setFreeRaw(initialFreeWeights())}>
                    Voltar ao equilibrado
                  </Button>
                </div>
              )}
              {profileId !== 'free' && (
                <ul aria-label="Pesos de cada pilar na nota" className="m-0 mt-2 grid list-none gap-1 p-0">
                  {PILLAR_LABELS.map((label, i) => {
                    const pct = weightsPercent(choice.weights)[i] ?? 0;
                    return (
                      <li key={label} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 text-[12px]">
                        <span className="text-ink">{label}</span>
                        <span className="num text-right text-muted">{pct}%</span>
                        <span aria-hidden="true" className="col-span-2 block h-1 rounded-pill bg-border">
                          <span className="block h-full rounded-pill bg-accent" style={{ width: `${pct}%` }} />
                        </span>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>

            <Button
              variant="primary"
              size="touch"
              className="mt-4 w-full"
              disabled={running || chosen.length === 0}
              onClick={start}
            >
              {running ? 'Rodando…' : `Rodar ${chosen.length} cenários · ${runs} sementes`}
            </Button>
            {runs < MIN_SEEDS_FOR_RANKING && !running && (
              <p className="mt-2 text-[12px] text-warn">
                Com menos de {MIN_SEEDS_FOR_RANKING} sementes a ordem do ranking é pouco confiável.
              </p>
            )}
            {batchSize >= 60000 && !running && (
              <p className="mt-2 text-[12px] text-warn">
                Lote grande ({chosen.length} × {runs} × {years}). Pode levar alguns minutos.
              </p>
            )}
          </Card>

          <Card className="p-4 text-[13px] text-ink">
            <span className="label">Como ler</span>
            <p className="mt-2">O ponto é a nota mediana. A barra vai do percentil 10 ao 90 entre as sementes.</p>
            <p className="mt-2">
              Empate técnico: a diferença para o primeiro do grupo cabe na incerteza das medianas. Mais sementes podem separar os cenários.
            </p>
            <p className="mt-2">Barra longa quer dizer que o resultado depende da sorte, não só do regime.</p>
            <p className="mt-2">
              O regime pode mudar no caminho. A nota mede a trajetória que parte do cenário. O relatório mostra quanto tempo ele
              passa no regime inicial.
            </p>
          </Card>

          {rows.length > 0 && (
            <Card className="p-4">
              <span className="label">Nestas {totals.executions} execuções</span>
              <div className="mt-2 grid grid-cols-2 gap-3">
                <div>
                  <div className="num text-[22px] font-semibold text-ink">{totals.extinctions}</div>
                  <div className="text-[12px] text-muted">extinções</div>
                </div>
              </div>
            </Card>
          )}
        </aside>
      </div>

      <Modal open={detail !== null} onClose={() => setDetailKey(null)} labelledBy="ranking-detail-title" size="7xl" tall>
        <ModalHeader
          id="ranking-detail-title"
          title={detail ? `${detail.namePt}: faixas ao longo do tempo` : ''}
          onClose={() => setDetailKey(null)}
        />
        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-4">
          <div className="flex justify-end">
            <Button variant="secondary" disabled={!detailResult} onClick={() => setReportOpen(true)}>
              Relatório e IA
            </Button>
          </div>
          {detail && detailResult && <MonteCarloResultPanel result={detailResult} />}
          {detail && !detailResult && !detailError && (
            <p role="status" className="text-[13px] text-muted">
              Rodando {Math.max(2, detail.summary.n)} sementes para desenhar as faixas ao longo do tempo…
            </p>
          )}
          {detailError && (
            <p role="alert" className="text-[13px] text-bad">
              {detailError}
            </p>
          )}
        </div>
      </Modal>
      <RankingReportModal
        open={rankingReportOpen}
        onClose={() => setRankingReportOpen(false)}
        report={rankingReport}
      />
      <MonteCarloReportModal open={reportOpen} onClose={() => setReportOpen(false)} report={report} narrative={narrative} />
    </div>
  );
};
