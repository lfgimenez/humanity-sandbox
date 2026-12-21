import {
  BarChart3,
  ChevronDown,
  FileText,
  Flame,
  GitFork,
  Info,
  Link2,
  Menu as MenuIcon,
  Moon,
  PlayCircle,
  ScrollText,
  Settings,
  SlidersHorizontal,
  Sun,
} from 'lucide-react';
import React from 'react';
import type { ScenarioConfig } from '../../engine/types';
import { SCENARIO_PRESETS } from '../../scenarios/presets';
import { Button } from '../primitives/Button';
import { Menu, type MenuItemSpec } from '../primitives/Menu';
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
  /** Quando a simulação chega ao horizonte, o botão ganha um ponto de destaque (nunca preenchimento). */
  reportIsPrimary: boolean;
  onOpenReport: () => void;
  hasGeminiKey: boolean;
  darkTheme: boolean;
  onToggleTheme: () => void;
  onOpenAssumptions: () => void;
  /** F-10: copia o link com o cenário e a semente. */
  onCopyLink: () => void;
  linkCopied: boolean;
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
const AppHeaderImpl: React.FC<AppHeaderProps> = ({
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
  onCopyLink,
  linkCopied,
}) => {
  const isPreset = Boolean(SCENARIO_PRESETS[scenario.id]);

  /** Celular: um menu só com modos, intervenções, relatório e suposições (celular.html). */
  const phoneItems: Array<MenuItemSpec | 'separator'> = [
    {
      key: 'm-sim',
      label: 'Simular',
      icon: <PlayCircle className="h-4 w-4" />,
      onSelect: () => onChangeMode('simulation'),
    },
    { key: 'm-cmp', label: 'Comparar', icon: <BarChart3 className="h-4 w-4" />, onSelect: () => onChangeMode('compare') },
    { key: 'm-new', label: 'Novo experimento', icon: <SlidersHorizontal className="h-4 w-4" />, onSelect: onOpenConfig },
    'separator',
    ...(mode === 'simulation'
      ? ([
          { key: 'm-dec', label: 'Decretos', icon: <ScrollText className="h-4 w-4" />, onSelect: onOpenDecrees },
          {
            key: 'm-chal',
            label: challengesCount > 0 ? `Desafios (${challengesCount})` : 'Desafios',
            icon: <Flame className="h-4 w-4" />,
            onSelect: onOpenChallenges,
          },
          {
            key: 'm-fork',
            label: `Bifurcar a partir do ano ${forkYear}`,
            icon: <GitFork className="h-4 w-4" />,
            onSelect: onOpenFork,
          },
          'separator',
        ] as Array<MenuItemSpec | 'separator'>)
      : []),
    { key: 'm-rep', label: 'Relatório', icon: <FileText className="h-4 w-4" />, onSelect: onOpenReport },
    {
      key: 'm-link',
      label: linkCopied ? 'Link copiado' : 'Copiar link do cenário',
      icon: <Link2 className="h-4 w-4" />,
      disabled: !isPreset,
      onSelect: onCopyLink,
    },
    { key: 'm-ass', label: 'Suposições do modelo', icon: <Info className="h-4 w-4" />, onSelect: onOpenAssumptions },
  ];

  return (
    <>
    <header className="relative z-30 flex h-14 items-center gap-1 border-b border-border bg-surface pl-4 pr-2 sm:hidden">
      <Logo />
      <Popover
        label="Cenário"
        align="start"
        className="min-w-0 flex-1 px-2"
        panelClassName="w-[calc(100vw-24px)] max-w-80"
        trigger={(tp) => (
          <button
            type="button"
            {...tp}
            aria-label={`Cenário: ${scenario.namePt}. Trocar de cenário`}
            className="flex min-h-11 w-full min-w-0 flex-col justify-center text-left"
          >
            <span className="truncate text-[14px] font-semibold text-ink">{scenario.namePt}</span>
            <span className="num truncate text-[12px] text-muted">
              semente {scenario.seed} · {scenario.durationYears} anos
            </span>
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
          </div>
        )}
      </Popover>
      <button
        type="button"
        onClick={onToggleTheme}
        aria-label="Alternar tema claro e escuro"
        className="grid h-11 w-11 shrink-0 place-items-center text-ink"
      >
        {darkTheme ? <Sun className="h-5 w-5" aria-hidden="true" /> : <Moon className="h-5 w-5" aria-hidden="true" />}
      </button>
      <Menu
        label="Menu"
        align="end"
        items={phoneItems}
        trigger={(tp) => (
          <button
            type="button"
            {...tp}
            aria-label="Menu: comparar, intervir, relatório"
            className="grid h-11 w-11 shrink-0 place-items-center text-ink"
          >
            <MenuIcon className="h-5 w-5" aria-hidden="true" />
          </button>
        )}
      />
    </header>

    <header className="relative z-30 hidden flex-wrap items-center gap-x-5 gap-y-2 border-b border-border bg-surface px-5 py-2.5 sm:flex">
      {/* Esquerda: marca e cenário */}
      <div className="flex min-w-0 items-center gap-3">
        <div className="flex items-center gap-2">
          <Logo />
          <span className="whitespace-nowrap text-[15px] font-semibold text-ink max-lg:sr-only">Sandbox da Humanidade</span>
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
              className="flex min-h-9 min-w-0 max-w-[260px] items-center max-lg:max-w-[180px] gap-2 rounded-control border border-border bg-raised px-3 text-left transition hover:brightness-95"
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
          variant="secondary"
          onClick={onOpenReport}
          title={hasGeminiKey ? 'Relatório com narração da IA (chave Gemini ativa)' : 'Relatório da simulação'}
          className="font-semibold"
        >
          Relatório
          {reportIsPrimary && (
            <>
              <span aria-hidden="true" className="h-2 w-2 rounded-pill bg-accent" />
              <span className="sr-only">(novo)</span>
            </>
          )}
        </Button>
        <Button
          variant="secondary"
          iconOnly
          onClick={onToggleTheme}
          aria-label={darkTheme ? 'Usar tema claro' : 'Usar tema escuro'}
          title={darkTheme ? 'Usar tema claro' : 'Usar tema escuro'}
        >
          {darkTheme ? <Sun className="h-4 w-4" aria-hidden="true" /> : <Moon className="h-4 w-4" aria-hidden="true" />}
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
              key: 'link',
              label: linkCopied ? 'Link copiado' : 'Copiar link do cenário',
              hint: isPreset ? 'Abre o mesmo cenário e a mesma semente' : 'Só cenários prontos têm link',
              icon: <Link2 className="h-4 w-4" />,
              disabled: !isPreset,
              onSelect: onCopyLink,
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
    </>
  );
};

/** D-14: a casca só redesenha quando uma prop muda. */
export const AppHeader = React.memo(AppHeaderImpl);
