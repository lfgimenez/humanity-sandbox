import { ChevronDown, Flame, GitFork, Info, Moon, ScrollText, Settings, SlidersHorizontal, Sun } from 'lucide-react';
import React from 'react';
import type { ScenarioConfig } from '../../engine/types';
import { SCENARIO_PRESETS } from '../../scenarios/presets';
import { Button } from '../primitives/Button';
import { Menu } from '../primitives/Menu';
import { Popover } from '../primitives/Popover';
import { ScenarioSelect } from '../primitives/ScenarioSelect';

/** `setup` é a tela Novo experimento: nenhum dos dois modos fica marcado. */
export type AppMode = 'simulation' | 'compare' | 'setup';

export interface AppHeaderProps {
  mode: AppMode;
  onChangeMode: (mode: AppMode) => void;
  scenario: ScenarioConfig;
  onSelectPreset: (presetId: string) => void;
  onOpenConfig: () => void;
  onOpenDecrees: () => void;
  onOpenChallenges: () => void;
  challengesCount: number;
  onOpenFork: () => void;
  forkYear: number;
  /** Relatório vira o botão principal quando a simulação chega ao horizonte. */
  reportIsPrimary: boolean;
  onOpenReport: () => void;
  hasGeminiKey: boolean;
  darkTheme: boolean;
  onToggleTheme: () => void;
  onOpenAssumptions: () => void;
}

const Logo: React.FC = () => (
  <svg viewBox="0 0 24 24" className="h-[22px] w-[22px] shrink-0 text-accent" aria-hidden="true" fill="none">
    <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="1.6" />
    <circle cx="8.5" cy="10" r="1.7" fill="currentColor" />
    <circle cx="15.5" cy="9" r="1.7" fill="currentColor" />
    <circle cx="12" cy="15.5" r="1.7" fill="currentColor" />
  </svg>
);

const MODES: Array<{ id: Exclude<AppMode, 'setup'>; label: string }> = [
  { id: 'simulation', label: 'Simular' },
  { id: 'compare', label: 'Comparar' },
];

/** Barra superior em três grupos (D-01): cenário à esquerda, modos ao centro, ações à direita. */
export const AppHeader: React.FC<AppHeaderProps> = ({
  mode,
  onChangeMode,
  scenario,
  onSelectPreset,
  onOpenConfig,
  onOpenDecrees,
  onOpenChallenges,
  challengesCount,
  onOpenFork,
  forkYear,
  reportIsPrimary,
  onOpenReport,
  hasGeminiKey,
  darkTheme,
  onToggleTheme,
  onOpenAssumptions,
}) => {
  const isPreset = Boolean(SCENARIO_PRESETS[scenario.id]);

  return (
    <header className="relative z-30 flex flex-wrap items-center gap-x-5 gap-y-2 border-b border-border bg-surface px-5 py-2.5">
      {/* Esquerda: marca e cenário */}
      <div className="flex min-w-0 items-center gap-3">
        <div className="flex items-center gap-2">
          <Logo />
          <span className="whitespace-nowrap text-[15px] font-semibold text-ink">Sandbox da Humanidade</span>
        </div>

        <Popover
          label="Cenário"
          align="start"
          panelClassName="w-80"
          trigger={(tp) => (
            <button
              type="button"
              {...tp}
              title="Trocar de cenário ou montar um novo experimento"
              className="flex min-h-9 min-w-0 max-w-[260px] items-center gap-2 rounded-control border border-border bg-raised px-3 text-left transition hover:brightness-95"
            >
              <span className="truncate text-[13px] font-medium text-ink">{scenario.namePt}</span>
              <span className="num hidden whitespace-nowrap text-[12px] text-muted sm:inline">
                semente {scenario.seed}
              </span>
              <ChevronDown className="h-3.5 w-3.5 shrink-0 text-muted" aria-hidden="true" />
            </button>
          )}
        >
          {(close) => (
            <div className="space-y-3">
              <label className="block space-y-1">
                <span className="label text-muted">Cenário pronto</span>
                <ScenarioSelect
                  className="w-full"
                  aria-label="Selecionar cenário"
                  value={isPreset ? scenario.id : '__custom__'}
                  extraOptions={isPreset ? [] : [{ value: '__custom__', label: scenario.namePt }]}
                  onChange={(e) => {
                    if (e.target.value !== '__custom__') {
                      onSelectPreset(e.target.value);
                      close();
                    }
                  }}
                />
              </label>
              <Button
                className="w-full"
                onClick={() => {
                  close();
                  onOpenConfig();
                }}
              >
                <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
                Novo experimento
              </Button>
            </div>
          )}
        </Popover>
      </div>

      {/* Centro: modos */}
      <nav
        aria-label="Modo"
        className="order-last mx-auto flex w-full justify-center sm:order-none sm:mx-0 sm:w-auto sm:flex-1"
      >
        <div className="flex rounded-control bg-raised p-0.5">
          {MODES.map((m) => (
            <button
              key={m.id}
              type="button"
              aria-current={mode === m.id ? 'page' : undefined}
              onClick={() => onChangeMode(m.id)}
              className={`min-h-9 rounded-[5px] border px-[18px] text-[13px] font-medium transition ${
                mode === m.id
                  ? 'border-border bg-surface text-ink'
                  : 'border-transparent text-muted hover:text-ink'
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>
      </nav>

      {/* Direita: ações */}
      <div className="ml-auto flex items-center gap-2 sm:ml-0">
        {mode === 'simulation' && (
          <Menu
            label="Intervir"
            trigger={(tp) => (
              <Button {...tp} variant="secondary" title="Mudar a história enquanto ela acontece">
                Intervir
                <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
              </Button>
            )}
            items={[
              {
                key: 'decrees',
                label: 'Decretos',
                hint: 'Mudar leis e políticas agora',
                icon: <ScrollText className="h-4 w-4" />,
                onSelect: onOpenDecrees,
              },
              {
                key: 'challenges',
                label: challengesCount > 0 ? `Desafios (${challengesCount})` : 'Desafios',
                hint: 'Propor grandes provas para a sociedade',
                icon: <Flame className="h-4 w-4" />,
                onSelect: onOpenChallenges,
              },
              {
                key: 'fork',
                label: `Bifurcar a partir do ano ${forkYear}`,
                hint: 'Criar uma segunda linha do tempo',
                icon: <GitFork className="h-4 w-4" />,
                onSelect: onOpenFork,
              },
            ]}
          />
        )}
        <Button
          variant={reportIsPrimary ? 'primary' : 'secondary'}
          onClick={onOpenReport}
          title={hasGeminiKey ? 'Relatório com narração da IA (chave Gemini ativa)' : 'Relatório da simulação'}
          className="font-semibold"
        >
          Relatório
        </Button>
        <Menu
          label="Preferências"
          trigger={(tp) => (
            <Button {...tp} variant="secondary" iconOnly aria-label="Preferências" title="Preferências">
              <Settings className="h-4 w-4" aria-hidden="true" />
            </Button>
          )}
          items={[
            {
              key: 'theme',
              label: darkTheme ? 'Usar tema claro' : 'Usar tema escuro',
              icon: darkTheme ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />,
              onSelect: onToggleTheme,
            },
            {
              key: 'assumptions',
              label: 'Suposições do modelo',
              hint: 'O que o modelo assume e o que ele não sabe',
              icon: <Info className="h-4 w-4" />,
              onSelect: onOpenAssumptions,
            },
          ]}
        />
      </div>
    </header>
  );
};

