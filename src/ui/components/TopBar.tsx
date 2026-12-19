import { BookOpen, Columns2, Dices, Flame, Info, Map, Moon, ScrollText, Sliders, Sun } from 'lucide-react';
import React from 'react';
import { CITY_ENVIRONMENTS } from '../../engine/environments';
import { computeSnapshotScore, gradeLabelForScore } from '../../engine/scoring';
import type {
  EconomicSystemModule,
  GovernmentModule,
  ReligiousPolicyModule,
  ScenarioConfig,
  YearMetrics,
} from '../../engine/types';
import { SCENARIO_PRESETS } from '../../scenarios/presets';
import { ScenarioPresetOptions } from '../primitives/ScenarioSelect';
import { formatNum, formatPct, formatUsd } from '../utils/format';

export type AppViewMode = 'simulation' | 'comparator' | 'montecarlo';

interface TopBarProps {
  appMode: AppViewMode;
  onChangeAppMode: (mode: AppViewMode) => void;
  scenario: ScenarioConfig;
  activeGovernment: GovernmentModule;
  activeEconomy: EconomicSystemModule;
  activeReligionPolicy: ReligiousPolicyModule;
  currentMetrics: YearMetrics | null;
  previousWindowMetrics?: YearMetrics | null;
  viewYear: number;
  maxYear: number;
  darkTheme: boolean;
  onToggleTheme: () => void;
  onSelectPreset: (presetId: string) => void;
  onOpenConfig: () => void;
  onOpenDecrees: () => void;
  onOpenChallenges: () => void;
  challengesCount?: number;
  onOpenNarrative: () => void;
  onOpenAssumptions: () => void;
  hasGeminiKey: boolean;
  highlightSummary?: boolean;
}

export const TopBar: React.FC<TopBarProps> = ({
  appMode,
  onChangeAppMode,
  scenario,
  activeGovernment,
  activeEconomy,
  activeReligionPolicy,
  currentMetrics,
  previousWindowMetrics = null,
  viewYear,
  maxYear,
  darkTheme,
  onToggleTheme,
  onSelectPreset,
  onOpenConfig,
  onOpenDecrees,
  onOpenChallenges,
  challengesCount = 0,
  onOpenNarrative,
  onOpenAssumptions,
  hasGeminiKey,
  highlightSummary,
}) => {
  const [scorePopoverOpen, setScorePopoverOpen] = React.useState(false);

  const scoreSnapshot = React.useMemo(
    () => (currentMetrics ? computeSnapshotScore(currentMetrics) : null),
    [currentMetrics]
  );

  const trend = (curr: number, prev: number | undefined, higherIsGood = true): { dir: 'up' | 'down' | null; good: boolean } => {
    if (prev === undefined || Math.abs(curr - prev) < 0.001) return { dir: null, good: true };
    const up = curr > prev;
    return { dir: up ? 'up' : 'down', good: higherIsGood ? up : !up };
  };

  return (
    <header className="relative z-30 border-b border-border bg-surface px-3 py-1.5">
      {/* Row 1: Identity + Mode + Scenario + Primary Actions */}
      <div className="flex flex-wrap items-center justify-between gap-2 lg:flex-nowrap">
        <div className="flex min-w-0 flex-wrap items-center gap-2 lg:flex-nowrap">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <h1 className="whitespace-nowrap text-sm font-bold tracking-tight text-ink">
                Sandbox da Humanidade
              </h1>
              <span className="hidden rounded-full border border-warn/40 bg-warn/10 px-1.5 py-0 text-[9px] font-semibold uppercase tracking-wide text-warn 2xl:inline-block">
                Modelo heurístico
              </span>
            </div>
            <p className="max-w-[260px] truncate text-[10px] text-muted">
              {activeGovernment.namePt} · {activeEconomy.namePt} · {activeReligionPolicy.namePt}
              {scenario.environmentId && scenario.environmentId !== 'balanced'
                ? ` · ${CITY_ENVIRONMENTS[scenario.environmentId].namePt}`
                : ''}
              {appMode === 'simulation' && currentMetrics
                ? ` · ${currentMetrics.politicalSpectrum.governmentAlignmentPt}`
                : ''}
            </p>
          </div>

          <div
            role="group"
            aria-label="Modo de visualização"
            className="flex shrink-0 items-center rounded-lg border border-border p-0.5 text-xs"
          >
            <ModeButton
              active={appMode === 'simulation'}
              onClick={() => onChangeAppMode('simulation')}
              icon={<Map className="h-3.5 w-3.5" />}
              label="Simulação"
            />
            <ModeButton
              active={appMode === 'comparator'}
              onClick={() => onChangeAppMode('comparator')}
              icon={<Columns2 className="h-3.5 w-3.5" />}
              label="Comparador"
            />
            <ModeButton
              active={appMode === 'montecarlo'}
              onClick={() => onChangeAppMode('montecarlo')}
              icon={<Dices className="h-3.5 w-3.5" />}
              label="Monte Carlo"
            />
          </div>

          {appMode === 'simulation' && (
            <select
              value={SCENARIO_PRESETS[scenario.id] ? scenario.id : '__custom__'}
              onChange={(e) => {
                if (e.target.value !== '__custom__') onSelectPreset(e.target.value);
              }}
              aria-label="Selecionar cenário"
              className="w-[180px] truncate rounded-lg border border-border bg-raised px-2 py-1 text-[11px] font-medium text-ink xl:w-[230px]"
            >
              {!SCENARIO_PRESETS[scenario.id] && (
                <option value="__custom__">{scenario.namePt}</option>
              )}
              <ScenarioPresetOptions />
            </select>
          )}
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-1">
          <button
            type="button"
            onClick={onOpenConfig}
            className="inline-flex items-center gap-1 rounded-lg border border-border px-2 py-1 text-[11px] font-medium text-ink transition hover:bg-raised"
          >
            <Sliders className="h-3 w-3" />
            Configurar
          </button>
          {appMode === 'simulation' && (
            <button
              type="button"
              onClick={onOpenDecrees}
              className="inline-flex items-center gap-1 rounded-lg border border-good/40 bg-good/10 px-2 py-1 text-[11px] font-semibold text-good transition hover:bg-good/20"
            >
              <ScrollText className="h-3 w-3" />
              Decretos
            </button>
          )}
          {appMode === 'simulation' && (
            <button
              type="button"
              onClick={onOpenChallenges}
              className="inline-flex items-center gap-1 rounded-lg border border-warn/40 bg-warn/10 px-2 py-1 text-[11px] font-semibold text-warn transition hover:bg-warn/20"
              title="Propor grandes desafios para a sociedade e observar a reação dos habitantes"
            >
              <Flame className="h-3 w-3" />
              <span>Desafios</span>
              {challengesCount > 0 && (
                <span className="rounded-full bg-warn px-1.5 py-0 text-[10px] font-bold tabular-nums text-on-accent">
                  {challengesCount}
                </span>
              )}
            </button>
          )}
          {appMode === 'simulation' && (
            <button
              type="button"
              onClick={onOpenNarrative}
              className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-semibold transition ${
                highlightSummary
                  ? 'border-accent bg-accent text-on-accent hover:bg-accent'
                  : 'border-accent/40 bg-accent/10 text-accent hover:bg-accent/20'
              }`}
            >
              <BookOpen className="h-3 w-3" />
              <span>Resumo & IA</span>
              {hasGeminiKey && (
                <span
                  className="inline-block h-1.5 w-1.5 rounded-full bg-good"
                  title="Chave Gemini ativa"
                />
              )}
            </button>
          )}
          <button
            type="button"
            onClick={onOpenAssumptions}
            className="inline-flex items-center gap-1 rounded-lg border border-border px-2 py-1 text-[11px] font-medium text-ink transition hover:bg-raised"
          >
            <Info className="h-3 w-3" />
            Suposições
          </button>
          <button
            type="button"
            onClick={onToggleTheme}
            aria-label="Alternar tema escuro/claro"
            className="rounded-lg border border-border p-1 text-ink transition hover:bg-raised"
          >
            {darkTheme ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
          </button>
        </div>
      </div>

      {/* Row 2: Slim Vital Signs Strip with 10-year Trend Arrows & Score Breakdown Popover */}
      {appMode === 'simulation' && currentMetrics && (
        <div className="mt-1.5 flex flex-wrap items-center gap-1.5 border-t border-border pt-1.5 text-[11px] tabular-nums">
          <KpiPill
            label="Ano"
            value={viewYear < maxYear ? `${viewYear}/${maxYear}` : `${viewYear}`}
            highlight={viewYear < maxYear ? 'amber' : undefined}
            title="Ano exibido na linha do tempo"
          />
          <KpiPill
            label="Pop."
            value={`${currentMetrics.population} (${currentMetrics.householdsCount}c)`}
            trend={trend(currentMetrics.population, previousWindowMetrics?.population, true)}
            title="População viva e domicílios (seta compara com 10 anos atrás)"
          />
          <KpiPill
            label="PIB/cap"
            value={formatUsd(currentMetrics.gdpPerCapita)}
            trend={trend(currentMetrics.gdpPerCapita, previousWindowMetrics?.gdpPerCapita, true)}
            title="PIB per capita anual em US$ (seta compara com 10 anos atrás)"
          />
          <KpiPill
            label="Gini"
            value={formatNum(currentMetrics.incomeGini, 2)}
            trend={trend(currentMetrics.incomeGini, previousWindowMetrics?.incomeGini, false)}
            title="Índice de Gini (0 = igualdade plena, 1 = desigualdade máxima)"
          />
          <KpiPill
            label="Felic."
            value={`${formatNum(currentMetrics.avgHappiness, 1)} pts`}
            trend={trend(currentMetrics.avgHappiness, previousWindowMetrics?.avgHappiness, true)}
            title="Felicidade média (0–100 pts)"
          />
          <KpiPill
            label="Exp. vida"
            value={`${formatNum(currentMetrics.lifeExpectancy, 1)}a`}
            trend={trend(currentMetrics.lifeExpectancy, previousWindowMetrics?.lifeExpectancy, true)}
            title={`Expectativa de vida ao nascer (e₀) em anos${
              currentMetrics.meanAgeAtDeath != null
                ? ` · Idade média ao morrer (10a): ${formatNum(currentMetrics.meanAgeAtDeath, 1)}a`
                : ''
            }`}
          />
          <KpiPill
            label="Amb."
            value={`${Math.round(currentMetrics.environmentHealth)}%`}
            trend={trend(currentMetrics.environmentHealth, previousWindowMetrics?.environmentHealth, true)}
            title="Saúde ambiental da cidade (0%–100%)"
          />
          <KpiPill
            label="Legit."
            value={formatPct(currentMetrics.legitimacy, 0)}
            trend={trend(currentMetrics.legitimacy, previousWindowMetrics?.legitimacy, true)}
            highlight={currentMetrics.legitimacy < 0.35 ? 'rose' : undefined}
            title="Legitimidade política (abaixo de 35% há risco de ruptura institucional)"
          />
          {scoreSnapshot && (
            <div className="relative">
              <button
                type="button"
                onClick={() => setScorePopoverOpen((o) => !o)}
                aria-expanded={scorePopoverOpen}
                title="Clique para ver os 6 pilares do Score Geral"
                className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 transition ${
                  scoreSnapshot.overall < 4.5
                    ? 'border-bad/40 bg-bad/10 text-bad'
                    : 'border-accent/40 bg-accent/10 text-accent hover:bg-accent/20'
                }`}
              >
                <span className="text-[10px] uppercase tracking-wide opacity-80">Score</span>
                <span className="font-bold">{formatNum(scoreSnapshot.overall, 2)}/10</span>
              </button>

              {scorePopoverOpen && (
                <div className="absolute right-0 top-8 z-50 w-72 rounded-xl border border-border bg-surface p-3 text-[11px] shadow-2xl">
                  <div className="mb-1.5 flex items-center justify-between">
                    <span className="font-bold text-ink">
                      Decomposição do Score ({gradeLabelForScore(scoreSnapshot.overall)})
                    </span>
                    <button
                      type="button"
                      onClick={() => setScorePopoverOpen(false)}
                      className="text-muted hover:text-ink"
                    >
                      ✕
                    </button>
                  </div>
                  <div className="space-y-1.5">
                    {scoreSnapshot.pillars.map((p) => (
                      <div key={p.key} className="space-y-0.5">
                        <div className="flex justify-between text-[10px]">
                          <span className="text-ink">
                            {p.labelPt} ({Math.round(p.weight * 100)}%)
                          </span>
                          <strong className="text-ink">
                            {formatNum(p.score, 2)}
                          </strong>
                        </div>
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-border">
                          <div
                            className="h-full rounded-full bg-accent"
                            style={{ width: `${Math.min(100, p.score * 10)}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </header>
  );
};

const ModeButton: React.FC<{
  active: boolean;
  onClick: () => void;
  icon: React.ReactNode;
  label: string;
}> = ({ active, onClick, icon, label }) => (
  <button
    type="button"
    aria-pressed={active}
    onClick={onClick}
    className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-semibold transition ${
      active
        ? 'bg-accent text-on-accent'
        : 'text-on-accent hover:text-ink'
    }`}
  >
    {icon}
    <span>{label}</span>
  </button>
);

const KpiPill: React.FC<{
  label: string;
  value: string;
  trend?: { dir: 'up' | 'down' | null; good: boolean };
  highlight?: 'amber' | 'rose';
  title?: string;
}> = ({ label, value, trend, highlight, title }) => {
  const accent =
    highlight === 'amber'
      ? 'border-warn/40 bg-warn/10 text-warn'
      : highlight === 'rose'
        ? 'border-bad/40 bg-bad/10 text-bad'
        : 'border-border bg-raised text-ink';

  return (
    <div title={title} className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 ${accent}`}>
      <span className="text-[10px] uppercase tracking-wide text-muted">
        {label}
      </span>
      <span className="font-semibold">{value}</span>
      {trend?.dir && (
        <span
          aria-hidden="true"
          className={`text-[10px] font-bold ${
            trend.good ? 'text-good' : 'text-bad'
          }`}
        >
          {trend.dir === 'up' ? '↑' : '↓'}
        </span>
      )}
    </div>
  );
};
