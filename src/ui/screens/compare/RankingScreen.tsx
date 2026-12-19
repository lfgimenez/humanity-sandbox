import { X } from 'lucide-react';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { SCORE_PILLAR_META } from '../../../engine/scoring';
import type { ScenarioConfig } from '../../../engine/types';
import { SCENARIO_CATEGORY_ORDER, SCENARIO_PRESETS } from '../../../scenarios/presets';
import { MonteCarloReportModal } from '../../components/scenarios/MonteCarloReportModal';
import { MonteCarloResultPanel } from '../../components/scenarios/MonteCarloResultPanel';
import type { NarrativeController } from '../../hooks/useNarrative';
import { buildMonteCarloReport } from '../../narrative/advancedReports';
import { Button } from '../../primitives/Button';
import { Card } from '../../primitives/Card';
import { Modal, ModalHeader } from '../../primitives/Modal';
import { formatNum } from '../../utils/format';
import { buildRanking, rankingTotals } from './rankingModel';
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
const PILLAR_WEIGHTS = Object.values(SCORE_PILLAR_META).map((m) => Math.round(m.weight * 100));

function formatElapsed(ms: number): string {
  const sec = Math.max(0, ms) / 1000;
  if (sec < 60) return `${formatNum(sec, 1)} s`;
  return `${Math.floor(sec / 60)} min ${String(Math.round(sec % 60)).padStart(2, '0')} s`;
}

interface RankingScreenProps {
  ranking: RankingController;
  currentScenario: ScenarioConfig;
  narrative: NarrativeController;
  /** Pedido do Novo experimento: roda o ranking assim que a tela abre. */
  runRequest: SeedRunRequest | null;
  onRequestHandled: (id: number) => void;
}

/** Ranking por sementes: qual cenário vai melhor, e com que certeza (H4). */
export const RankingScreen: React.FC<RankingScreenProps> = ({
  ranking,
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
  const [pickerOpen, setPickerOpen] = useState(false);
  const [detailKey, setDetailKey] = useState<string | null>(null);
  const [reportOpen, setReportOpen] = useState(false);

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
    void ranking.run({ scenarios: chosen, runs, years });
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
    });
  }, [runRequest, ranking, onRequestHandled]);

  const rows = useMemo(() => buildRanking(ranking.entries), [ranking.entries]);
  const totals = useMemo(() => rankingTotals(rows), [rows]);
  const running = ranking.status === 'running';
  const detail = detailKey ? (ranking.entries.find((e) => e.key === detailKey) ?? null) : null;
  const report = useMemo(
    () => (detail ? buildMonteCarloReport(detail.result, detail.scenario) : null),
    [detail]
  );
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
              <RankingTable rows={rows} onOpenDetail={setDetailKey} />
              {headerJob && (
                <p className="text-[12px] text-muted">
                  Sementes 1 a {headerJob.runs}, as mesmas para todos os cenários. A coluna Troca de regime conta
                  em quantas sementes o regime mudou. Clique no nome de um cenário para ver as faixas ao longo do
                  tempo.
                </p>
              )}
            </>
          ) : (
            !running && (
              <Card className="border-dashed p-8 text-center text-[14px] text-muted">
                Escolha os cenários e rode. Cada um roda com várias sementes, e a tabela mostra a nota mediana e a
                faixa da pior à melhor semente.
              </Card>
            )
          )}
        </section>

        <aside className="min-w-0 space-y-3">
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
                  className="num min-h-9 w-full min-w-0 rounded-control border border-border bg-surface px-2 text-[13px] text-ink disabled:opacity-60"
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
                  className="num min-h-9 w-full min-w-0 rounded-control border border-border bg-surface px-2 text-[13px] text-ink disabled:opacity-60"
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
                {/* TODO(motor): perfis de peso (bem-estar, liberdade, sustentabilidade) exigem pesos configuráveis em computeScenarioScore. */}
                <Button variant="secondary" aria-pressed="true" className="border-accent">
                  Equilibrado
                </Button>
                {['Bem-estar', 'Liberdade', 'Sustentabilidade'].map((label) => (
                  <Button
                    key={label}
                    variant="secondary"
                    aria-pressed="false"
                    disabled
                    title="Disponível quando o motor aceitar outros pesos."
                  >
                    {label}
                  </Button>
                ))}
              </div>
              <p className="num mt-1.5 text-[12px] text-muted">Pesos atuais: {PILLAR_WEIGHTS.join(', ')}.</p>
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
            {batchSize >= 60000 && !running && (
              <p className="mt-2 text-[12px] text-warn">
                Lote grande ({chosen.length} × {runs} × {years}). Pode levar alguns minutos.
              </p>
            )}
          </Card>

          <Card className="p-4 text-[13px] text-ink">
            <span className="label">Como ler</span>
            <p className="mt-2">O ponto é a nota mediana. A barra vai da pior à melhor semente.</p>
            <p className="mt-2">
              Barras sobrepostas são empate técnico: a ordem entre elas muda com a semente.
            </p>
            <p className="mt-2">Barra longa quer dizer que o resultado depende da sorte, não só do regime.</p>
          </Card>

          {rows.length > 0 && (
            <Card className="p-4">
              <span className="label">Nestas {totals.executions} execuções</span>
              <div className="mt-2 grid grid-cols-2 gap-3">
                <div>
                  <div className="num text-[22px] font-semibold text-ink">{totals.extinctions}</div>
                  <div className="text-[12px] text-muted">extinções</div>
                </div>
                <div>
                  <div className="num text-[22px] font-semibold text-ink">{totals.regimeChanges}</div>
                  <div className="text-[12px] text-muted">com troca de regime</div>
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
            <Button variant="secondary" onClick={() => setReportOpen(true)}>
              Relatório e IA
            </Button>
          </div>
          {detail && <MonteCarloResultPanel result={detail.result} />}
        </div>
      </Modal>
      <MonteCarloReportModal open={reportOpen} onClose={() => setReportOpen(false)} report={report} narrative={narrative} />
    </div>
  );
};
