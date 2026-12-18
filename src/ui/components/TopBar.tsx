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
import { SCENARIO_CATEGORY_ORDER, SCENARIO_PRESETS } from '../../scenarios/presets';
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
    <header className="relative z-30 border-b border-slate-200 bg-white px-3 py-1.5 dark:border-slate-800 dark:bg-slate-900">
      {/* Row 1: Identity + Mode + Scenario + Primary Actions */}
      <div className="flex flex-wrap items-center justify-between gap-2 lg:flex-nowrap">
        <div className="flex min-w-0 flex-wrap items-center gap-2 lg:flex-nowrap">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <h1 className="whitespace-nowrap text-sm font-bold tracking-tight text-slate-900 dark:text-white">
                Sandbox da Humanidade
              </h1>
              <span className="hidden rounded-full border border-amber-500/40 bg-amber-500/10 px-1.5 py-0 text-[9px] font-semibold uppercase tracking-wide text-amber-700 dark:text-amber-300 2xl:inline-block">
                Modelo heurístico
              </span>
            </div>
            <p className="max-w-[260px] truncate text-[10px] text-slate-600 dark:text-slate-400">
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
            className="flex shrink-0 items-center rounded-lg border border-slate-300 p-0.5 text-xs dark:border-slate-700"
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
              className="w-[180px] truncate rounded-lg border border-slate-300 bg-slate-50 px-2 py-1 text-[11px] font-medium text-slate-800 xl:w-[230px] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            >
              {!SCENARIO_PRESETS[scenario.id] && (
                <option value="__custom__">{scenario.namePt}</option>
              )}
              {SCENARIO_CATEGORY_ORDER.map((cat) => {
                const items = Object.values(SCENARIO_PRESETS).filter(
                  (p) => (p.categoryPt ?? 'Democracias & Reformas') === cat
                );
                if (items.length === 0) return null;
                return (
                  <optgroup key={cat} label={cat}>
                    {items.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.namePt}
                      </option>
                    ))}
                  </optgroup>
                );
              })}
            </select>
          )}
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-1">
          <button
            type="button"
            onClick={onOpenConfig}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2 py-1 text-[11px] font-medium text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <Sliders className="h-3 w-3" />
            Configurar
          </button>
          {appMode === 'simulation' && (
            <button
              type="button"
              onClick={onOpenDecrees}
              className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-2 py-1 text-[11px] font-semibold text-emerald-700 transition hover:bg-emerald-500/20 dark:text-emerald-300"
            >
              <ScrollText className="h-3 w-3" />
              Decretos
            </button>
          )}
          {appMode === 'simulation' && (
            <button
              type="button"
              onClick={onOpenChallenges}
              className="inline-flex items-center gap-1 rounded-lg border border-amber-500/40 bg-amber-500/10 px-2 py-1 text-[11px] font-semibold text-amber-700 transition hover:bg-amber-500/20 dark:text-amber-300"
              title="Propor grandes desafios para a sociedade e observar a reação dos habitantes"
            >
              <Flame className="h-3 w-3" />
              <span>Desafios</span>
              {challengesCount > 0 && (
                <span className="rounded-full bg-amber-500 px-1.5 py-0 text-[10px] font-bold tabular-nums text-slate-950">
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
                  ? 'border-sky-500 bg-sky-600 text-white hover:bg-sky-500'
                  : 'border-sky-500/40 bg-sky-500/10 text-sky-700 hover:bg-sky-500/20 dark:text-sky-300'
              }`}
            >
              <BookOpen className="h-3 w-3" />
              <span>Resumo & IA</span>
              {hasGeminiKey && (
                <span
                  className="inline-block h-1.5 w-1.5 rounded-full bg-emerald-400"
                  title="Chave Gemini ativa"
                />
              )}
            </button>
          )}
          <button
            type="button"
            onClick={onOpenAssumptions}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2 py-1 text-[11px] font-medium text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <Info className="h-3 w-3" />
            Suposições
          </button>
          <button
            type="button"
            onClick={onToggleTheme}
            aria-label="Alternar tema escuro/claro"
            className="rounded-lg border border-slate-300 p-1 text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            {darkTheme ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
          </button>
        </div>
      </div>

      {/* Row 2: Slim Vital Signs Strip with 10-year Trend Arrows & Score Breakdown Popover */}
      {appMode === 'simulation' && currentMetrics && (
        <div className="mt-1.5 flex flex-wrap items-center gap-1.5 border-t border-slate-100 pt-1.5 text-[11px] tabular-nums dark:border-slate-800/80">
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
                    ? 'border-rose-500/40 bg-rose-500/10 text-rose-800 dark:text-rose-300'
                    : 'border-indigo-500/40 bg-indigo-500/10 text-indigo-800 hover:bg-indigo-500/20 dark:text-indigo-200'
                }`}
              >
                <span className="text-[10px] uppercase tracking-wide opacity-80">Score</span>
                <span className="font-bold">{formatNum(scoreSnapshot.overall, 2)}/10</span>
              </button>

              {scorePopoverOpen && (
                <div className="absolute right-0 top-8 z-50 w-72 rounded-xl border border-slate-300 bg-white p-3 text-[11px] shadow-2xl dark:border-slate-700 dark:bg-slate-900">
                  <div className="mb-1.5 flex items-center justify-between">
                    <span className="font-bold text-slate-900 dark:text-white">
                      Decomposição do Score ({gradeLabelForScore(scoreSnapshot.overall)})
                    </span>
                    <button
                      type="button"
                      onClick={() => setScorePopoverOpen(false)}
                      className="text-slate-500 hover:text-slate-900 dark:hover:text-white"
                    >
                      ✕
                    </button>
                  </div>
                  <div className="space-y-1.5">
                    {scoreSnapshot.pillars.map((p) => (
                      <div key={p.key} className="space-y-0.5">
                        <div className="flex justify-between text-[10px]">
                          <span className="text-slate-700 dark:text-slate-300">
                            {p.labelPt} ({Math.round(p.weight * 100)}%)
                          </span>
                          <strong className="text-slate-900 dark:text-white">
                            {formatNum(p.score, 2)}
                          </strong>
                        </div>
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                          <div
                            className="h-full rounded-full bg-sky-500"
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
        ? 'bg-sky-600 text-white'
        : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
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
      ? 'border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-300'
      : highlight === 'rose'
        ? 'border-rose-500/40 bg-rose-500/10 text-rose-800 dark:text-rose-300'
        : 'border-slate-200 bg-slate-50 text-slate-800 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-200';

  return (
    <div title={title} className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 ${accent}`}>
      <span className="text-[10px] uppercase tracking-wide text-slate-600 dark:text-slate-400">
        {label}
      </span>
      <span className="font-semibold">{value}</span>
      {trend?.dir && (
        <span
          aria-hidden="true"
          className={`text-[10px] font-bold ${
            trend.good ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'
          }`}
        >
          {trend.dir === 'up' ? '↑' : '↓'}
        </span>
      )}
    </div>
  );
};
