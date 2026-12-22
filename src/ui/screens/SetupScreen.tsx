import { Download, Upload } from 'lucide-react';
import React, { useMemo, useRef, useState } from 'react';
import { CITY_ENVIRONMENTS } from '../../engine/environments';
import {
  ECONOMY_PRESETS,
  GOVERNMENT_PRESETS,
  RELIGIOUS_POLICY_PRESETS,
  cloneEconomy,
  cloneGovernment,
  cloneReligiousPolicy,
} from '../../engine/institutions';
import type { CityEnvironmentId, ScenarioConfig } from '../../engine/types';
import { SCENARIO_PRESETS } from '../../scenarios/presets';
import { Button } from '../primitives/Button';
import { Card } from '../primitives/Card';
import { ConfirmDialog } from '../primitives/ConfirmDialog';
import { Menu } from '../primitives/Menu';
import { ScenarioSelect } from '../primitives/ScenarioSelect';
import { Select } from '../primitives/Select';
import { MAX_IMPORT_JSON_BYTES, parseImportedScenarioJson } from '../utils/scenarioIO';
import { EventsControls } from './setup/EventsControls';
import { ParamSlider } from './setup/ParamSlider';
import { QuestionCard } from './setup/QuestionCard';
import {
  HORIZON_OPTIONS,
  MAIN_PARAMS,
  MORE_PARAMS,
  SEEDS_TO_COMPARE,
  cloneScenario,
  countChangedControls,
  finalizeScenario,
  getParam,
  paramEffect,
  paramId,
  referenceValue,
  setParam,
  setRegimeLocked,
  withPreset,
  type ParamSpec,
} from './setup/scenarioDraft';

const FEATURED_PRESETS = [
  'baseline',
  'social_democracy',
  'free_market_minarchist',
  'autocracy',
  'theocracy',
  'anarchy',
];

const RELIGIONS = ['cristianismo', 'islamismo', 'hinduísmo', 'budismo', 'sem religião', 'outras'] as const;

export interface SetupScreenProps {
  /** Cenário em uso: ponto de partida do formulário. */
  scenario: ScenarioConfig;
  /** Anos já simulados. Se houver, rodar de novo pede confirmação. */
  simulatedYears: number;
  onRun: (scenario: ScenarioConfig) => void;
  onRunSeeds: (scenario: ScenarioConfig) => void;
  onExportJson: () => void;
  onExportCsv: () => void;
}

const Section: React.FC<{ id: string; step: number; title: string; children: React.ReactNode; className?: string }> = ({
  id,
  step,
  title,
  children,
  className,
}) => (
  <Card as="section" aria-labelledby={`${id}-title`} className={`min-w-0 p-4 ${className ?? ''}`}>
    <h2 id={id} className="mb-3 flex items-baseline gap-2 text-[15px] font-semibold text-ink">
      <span aria-hidden="true" className="num text-accent">
        {step}
      </span>
      <span id={`${id}-title`}>{title}</span>
    </h2>
    {children}
  </Card>
);

const Field: React.FC<{ label: string; children: React.ReactNode }> = ({ label, children }) => (
  <label className="grid gap-1">
    <span className="label">{label}</span>
    {children}
  </label>
);

/** Novo experimento (H3): pergunta, ajustes e execução em uma tela só. */
export const SetupScreen: React.FC<SetupScreenProps> = ({
  scenario,
  simulatedYears,
  onRun,
  onRunSeeds,
  onExportJson,
  onExportCsv,
}) => {
  // `base` é o ponto de partida: os controles alterados contam a partir dele.
  const [base, setBase] = useState<ScenarioConfig>(() => cloneScenario(scenario));
  const [draft, setDraft] = useState<ScenarioConfig>(() => cloneScenario(scenario));
  const [showAllPresets, setShowAllPresets] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<null | 'run' | 'seeds'>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const changed = useMemo(() => countChangedControls(draft, base), [draft, base]);
  const final = useMemo(() => finalizeScenario(draft, base), [draft, base]);
  const hasProgress = simulatedYears > 0;

  const featured = FEATURED_PRESETS.map((id) => SCENARIO_PRESETS[id]).filter(
    (p): p is ScenarioConfig => Boolean(p)
  );
  const presetCount = Object.keys(SCENARIO_PRESETS).length;

  const chooseBase = (preset: ScenarioConfig) => {
    setBase(cloneScenario(preset));
    setDraft((prev) => withPreset(preset, prev));
    setFeedback(null);
  };

  const horizonOptions = HORIZON_OPTIONS.includes(draft.durationYears)
    ? HORIZON_OPTIONS
    : [...HORIZON_OPTIONS, draft.durationYears].sort((a, b) => a - b);

  const handleImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const input = e.currentTarget;
    const file = input.files?.[0];
    if (!file) return;
    try {
      if (file.size > MAX_IMPORT_JSON_BYTES) {
        setFeedback('O arquivo passa de 2 MB e não foi lido.');
        return;
      }
      const res = parseImportedScenarioJson(await file.text());
      if (!res.ok) {
        setFeedback(`Não foi possível importar: ${res.error}`);
        return;
      }
      setBase(cloneScenario(res.scenario));
      setDraft(cloneScenario(res.scenario));
      setFeedback(`Cenário "${res.scenario.namePt}" carregado. ${res.info ?? ''}`.trim());
    } finally {
      input.value = '';
    }
  };

  const renderParam = (spec: ParamSpec) => (
    <ParamSlider
      key={paramId(spec)}
      label={spec.label}
      value={getParam(draft, spec)}
      reference={referenceValue(draft, spec)}
      effect={paramEffect(spec)}
      min={spec.min}
      max={spec.max}
      step={spec.step}
      isMultiplier={spec.isMultiplier}
      onChange={(v) => setDraft((prev) => setParam(prev, spec, v))}
    />
  );

  const run = (kind: 'run' | 'seeds') => {
    if (hasProgress && confirm !== kind) {
      setConfirm(kind);
      return;
    }
    setConfirm(null);
    if (kind === 'run') onRun(final);
    else onRunSeeds(final);
  };

  const status =
    changed === 0
      ? base.id === 'custom'
        ? 'Cenário carregado, sem alterações'
        : 'Modelo pronto, sem alterações'
      : changed === 1
        ? '1 controle alterado'
        : `${changed} controles alterados`;

  return (
    <main className="min-h-0 flex-1 overflow-y-auto">
      <div className="mx-auto w-full max-w-[1280px] space-y-4 px-4 py-5 sm:px-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <span className="label">Novo experimento</span>
            <h1 className="mt-1 text-[22px] font-semibold leading-tight text-ink">
              Que pergunta você quer fazer a esta cidade?
            </h1>
          </div>
          <Menu
            label="Importar ou exportar"
            trigger={(tp) => (
              <Button variant="secondary" {...tp}>
                Importar ou exportar
              </Button>
            )}
            items={[
              {
                key: 'import',
                label: 'Importar cenário (.json)',
                hint: 'Começa uma nova simulação no ano 0.',
                icon: <Upload className="h-4 w-4" aria-hidden="true" />,
                onSelect: () => fileRef.current?.click(),
              },
              'separator',
              {
                key: 'export-json',
                label: 'Exportar configuração e métricas (.json)',
                hint: hasProgress ? undefined : 'Disponível depois de simular.',
                icon: <Download className="h-4 w-4" aria-hidden="true" />,
                disabled: !hasProgress,
                onSelect: onExportJson,
              },
              {
                key: 'export-csv',
                label: 'Exportar métricas (.csv)',
                hint: hasProgress ? undefined : 'Disponível depois de simular.',
                icon: <Download className="h-4 w-4" aria-hidden="true" />,
                disabled: !hasProgress,
                onSelect: onExportCsv,
              },
            ]}
          />
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            className="hidden"
            aria-label="Selecionar arquivo de cenário"
            onChange={(e) => void handleImport(e)}
          />
        </div>

        {feedback && (
          <p role="status" className="rounded-control border border-border bg-raised px-3 py-2 text-[13px] text-ink">
            {feedback}
          </p>
        )}

        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-[minmax(0,4fr)_minmax(0,6fr)_minmax(0,3.4fr)]">
          <Section id="setup-q" step={1} title="Escolha a pergunta">
            <div className="grid grid-cols-[minmax(0,1fr)] gap-2">
              {featured.map((p) => (
                <QuestionCard
                  key={p.id}
                  preset={p}
                  selected={base.id === p.id}
                  onSelect={() => chooseBase(p)}
                />
              ))}
              <Button
                variant="secondary"
                aria-expanded={showAllPresets}
                onClick={() => setShowAllPresets((v) => !v)}
              >
                Ver os {presetCount} modelos prontos
              </Button>
              {showAllPresets && (
                <ScenarioSelect
                  className="w-full min-w-0"
                  aria-label="Todos os modelos prontos"
                  value={SCENARIO_PRESETS[base.id] ? base.id : ''}
                  extraOptions={SCENARIO_PRESETS[base.id] ? [] : [{ value: '', label: 'Escolha um modelo' }]}
                  onChange={(e) => {
                    const p = SCENARIO_PRESETS[e.target.value];
                    if (p) chooseBase(p);
                  }}
                />
              )}
            </div>
          </Section>

          <Section id="setup-adjust" step={2} title="Ajuste o que quiser">
            <div className="grid gap-3 sm:grid-cols-2 md:max-xl:grid-cols-1">
              <Field label="Governo">
                <Select
                  className="w-full min-w-0"
                  value={draft.government.id}
                  onChange={(e) => {
                    const g = GOVERNMENT_PRESETS[e.target.value as keyof typeof GOVERNMENT_PRESETS];
                    if (g) setDraft((p) => ({ ...p, government: cloneGovernment(g) }));
                  }}
                >
                  {Object.values(GOVERNMENT_PRESETS).map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.namePt}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Economia">
                <Select
                  className="w-full min-w-0"
                  value={draft.economy.id}
                  onChange={(e) => {
                    const ec = ECONOMY_PRESETS[e.target.value as keyof typeof ECONOMY_PRESETS];
                    if (ec) setDraft((p) => ({ ...p, economy: cloneEconomy(ec) }));
                  }}
                >
                  {Object.values(ECONOMY_PRESETS).map((ec) => (
                    <option key={ec.id} value={ec.id}>
                      {ec.namePt}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Religião e Estado">
                <Select
                  className="w-full min-w-0"
                  value={draft.religiousPolicy.id}
                  onChange={(e) => {
                    const rp =
                      RELIGIOUS_POLICY_PRESETS[e.target.value as keyof typeof RELIGIOUS_POLICY_PRESETS];
                    if (rp) setDraft((p) => ({ ...p, religiousPolicy: cloneReligiousPolicy(rp) }));
                  }}
                >
                  {Object.values(RELIGIOUS_POLICY_PRESETS).map((rp) => (
                    <option key={rp.id} value={rp.id}>
                      {rp.namePt}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Ambiente">
                <Select
                  className="w-full min-w-0"
                  value={draft.environmentId ?? 'balanced'}
                  onChange={(e) =>
                    setDraft((p) => ({ ...p, environmentId: e.target.value as CityEnvironmentId }))
                  }
                >
                  {Object.values(CITY_ENVIRONMENTS).map((env) => (
                    <option key={env.id} value={env.id}>
                      {env.namePt}
                    </option>
                  ))}
                </Select>
              </Field>
            </div>
            <p className="mt-2 text-[12px] text-muted">
              {CITY_ENVIRONMENTS[draft.environmentId ?? 'balanced'].descriptionPt}
            </p>

            <div className="mt-4 grid gap-3 sm:grid-cols-2">{MAIN_PARAMS.map(renderParam)}</div>

            <Button
              variant="secondary"
              className="mt-3"
              aria-expanded={moreOpen}
              onClick={() => setMoreOpen((v) => !v)}
            >
              {moreOpen ? 'Menos ajustes' : 'Mais ajustes'}
            </Button>
            {moreOpen && (
              <div className="mt-2 space-y-4">
                <div className="grid gap-3 sm:grid-cols-2 md:max-xl:grid-cols-1">
                  <Field label="Religião oficial">
                    <Select
                      className="w-full min-w-0"
                      value={draft.religiousPolicy.officialReligion ?? ''}
                      onChange={(e) =>
                        setDraft((p) => ({
                          ...p,
                          religiousPolicy: {
                            ...p.religiousPolicy,
                            officialReligion: e.target.value
                              ? (e.target.value as (typeof RELIGIONS)[number])
                              : null,
                          },
                        }))
                      }
                    >
                      <option value="">Nenhuma (pluralista)</option>
                      {RELIGIONS.map((r) => (
                        <option key={r} value={r}>
                          {r}
                        </option>
                      ))}
                    </Select>
                  </Field>
                  <Field label="Imigração por ano">
                    <input
                      type="number"
                      min={0}
                      max={50}
                      step={1}
                      value={draft.immigrationPerYear ?? 0}
                      onChange={(e) => {
                        const n = Number(e.target.value);
                        const v = Number.isFinite(n) ? Math.max(0, Math.min(50, Math.round(n))) : 0;
                        setDraft((p) => ({ ...p, immigrationPerYear: v }));
                      }}
                      className="num min-h-9 w-full min-w-0 rounded-control border border-control bg-surface px-2 text-[13px] text-ink"
                    />
                  </Field>
                  <label className="flex items-start gap-2 rounded-control border border-border p-3 sm:col-span-2 md:max-xl:col-span-1">
                    <input
                      type="checkbox"
                      checked={Boolean(draft.openPopulation)}
                      onChange={(e) => {
                        const openPopulation = e.target.checked;
                        setDraft((p) => ({ ...p, openPopulation }));
                      }}
                      className="mt-0.5 h-4 w-4 accent-accent"
                    />
                    <span className="grid gap-0.5">
                      <span className="text-[13px] font-medium text-ink">População aberta</span>
                      <span className="text-[12px] text-muted">
                        Imigrantes chegam quando a cidade perdeu habitantes e continua atraente. Desligada, a população só
                        muda por nascimentos, mortes e pela imigração por ano.
                      </span>
                    </span>
                  </label>
                  <label className="flex items-start gap-2 rounded-control border border-border p-3 sm:col-span-2 md:max-xl:col-span-1">
                    <input
                      type="checkbox"
                      checked={Boolean(draft.regimeLocked)}
                      onChange={(e) => setDraft((p) => setRegimeLocked(p, e.target.checked))}
                      className="mt-0.5 h-4 w-4 accent-accent"
                    />
                    <span className="grid gap-0.5">
                      <span className="text-[13px] font-medium text-ink">Manter o regime fixo</span>
                      <span className="text-[12px] text-muted">
                        O regime não muda de forma automática, mesmo com a legitimidade em queda. Serve para medir um regime
                        sozinho, sem a troca de regime misturada.
                      </span>
                    </span>
                  </label>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">{MORE_PARAMS.map(renderParam)}</div>
                <EventsControls draft={draft} base={base} onChange={setDraft} />
              </div>
            )}
          </Section>

          <Section id="setup-run" step={3} title="Rode" className="md:col-span-2 xl:col-span-1">
            <div className="rounded-control border border-border bg-raised px-3 py-2.5">
              <div className="text-[14px] font-semibold text-ink">{final.namePt}</div>
              <div className="text-[12px] text-muted">{status}</div>
            </div>
            <div className="mt-3 grid grid-cols-2 gap-3">
              <Field label="Semente">
                <input
                  type="number"
                  min={1}
                  value={draft.seed}
                  onChange={(e) => setDraft((p) => ({ ...p, seed: Math.max(1, Math.floor(Number(e.target.value)) || 1) }))}
                  className="num min-h-9 w-full min-w-0 rounded-control border border-control bg-surface px-2 text-[13px] text-ink"
                />
              </Field>
              <Field label="Horizonte">
                <Select
                  className="num w-full min-w-0"
                  value={draft.durationYears}
                  onChange={(e) => setDraft((p) => ({ ...p, durationYears: Number(e.target.value) }))}
                >
                  {horizonOptions.map((y) => (
                    <option key={y} value={y}>
                      {y} anos
                    </option>
                  ))}
                </Select>
              </Field>
            </div>
            <p className="mt-2 text-[12px] text-muted">
              A mesma semente repete a mesma história. Mude a semente para ver outra.
            </p>
            <p className="mt-3 text-[13px] text-ink">
              Desafios agendados <span className="num font-semibold">{draft.challenges?.length ?? 0}</span>
            </p>
            <p className="text-[12px] text-muted">Para adicionar um desafio, use Intervir, na tela Simular.</p>

            <div className="mt-4 grid gap-2">
              <Button variant="primary" size="touch" onClick={() => run('run')}>
                Simular {draft.durationYears} anos
              </Button>
              <Button variant="secondary" size="touch" onClick={() => run('seeds')}>
                Rodar {SEEDS_TO_COMPARE} sementes e comparar
              </Button>
            </div>
            <p className="mt-3 text-[12px] text-muted">
              Cidade fechada de 100 habitantes. Modelo de brinquedo: compara hipóteses, não prevê países.
            </p>
          </Section>
        </div>
      </div>

      <ConfirmDialog
        open={confirm !== null}
        title="Recomeçar do ano 0?"
        message={
          <p>
            A simulação atual chegou ao ano {simulatedYears}. Rodar este experimento descarta esse histórico.
            Exporte antes, se quiser guardar.
          </p>
        }
        confirmLabel={confirm === 'seeds' ? 'Descartar e comparar' : 'Descartar e simular'}
        danger
        onConfirm={() => confirm && run(confirm)}
        onCancel={() => setConfirm(null)}
      />
    </main>
  );
};
