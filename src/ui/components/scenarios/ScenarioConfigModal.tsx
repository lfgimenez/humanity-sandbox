import { Download, Plus, Sliders, Trash2, Upload, X } from 'lucide-react';
import React, { useEffect, useRef, useState } from 'react';
import { CITY_ENVIRONMENTS } from '../../../engine/environments';
import {
  ECONOMY_PRESETS,
  GOVERNMENT_PRESETS,
  RELIGIOUS_POLICY_PRESETS,
  cloneEconomy,
  cloneGovernment,
  cloneReligiousPolicy,
} from '../../../engine/institutions';
import type {
  CityEnvironmentId,
  EconomicPresetId,
  EventProbabilities,
  GlobalEventType,
  GovernmentPresetId,
  Religion,
  ReligiousPolicyPresetId,
  ResidentialDistrictId,
  ScenarioConfig,
  ScheduledEvent,
} from '../../../engine/types';
import { SCENARIO_CATEGORY_ORDER, SCENARIO_PRESETS } from '../../../scenarios/presets';
import { useAccessibleModal } from '../../hooks/useAccessibleModal';
import { DISTRICT_LABELS } from '../../utils/format';
import { MAX_IMPORT_JSON_BYTES, parseImportedScenarioJson } from '../../utils/scenarioIO';

interface ScenarioConfigModalProps {
  open: boolean;
  onClose: () => void;
  scenario: ScenarioConfig;
  onApplyScenario: (scenario: ScenarioConfig) => void;
  onExportJson: () => void;
  onExportCsv: () => void;
}

type ConfigTab = 'government' | 'economy' | 'religion' | 'events' | 'io';

const EVENT_TYPE_LABELS: Record<Exclude<GlobalEventType, 'internal_conflict'>, string> = {
  drought: 'Seca / Safra ruim (−30% alimento)',
  pandemic: 'Pandemia (mortalidade ×1,5–3)',
  economic_crisis: 'Crise econômica (−10–20% prod.)',
  tech_boom: 'Boom tecnológico (+10% tec.)',
  medical_advance: 'Avanço médico (−5% mort. perm.)',
  natural_disaster: 'Desastre natural (distrito)',
};

const RELIGIONS: Religion[] = [
  'cristianismo',
  'islamismo',
  'hinduísmo',
  'budismo',
  'sem religião',
  'outras',
];

const CONFIG_TABS: Array<[ConfigTab, string]> = [
  ['government', 'Governo (12)'],
  ['economy', 'Economia (6)'],
  ['religion', 'Política Religiosa'],
  ['events', 'Eventos & Agenda'],
  ['io', 'Exportar / Importar'],
];

export const ScenarioConfigModal: React.FC<ScenarioConfigModalProps> = ({
  open,
  onClose,
  scenario,
  onApplyScenario,
  onExportJson,
  onExportCsv,
}) => {
  const modalRef = useRef<HTMLDivElement>(null);
  useAccessibleModal(open, modalRef, onClose);

  const [tab, setTab] = useState<ConfigTab>('government');
  const [draft, setDraft] = useState<ScenarioConfig>(scenario);
  const [durationDraft, setDurationDraft] = useState<string>(String(scenario.durationYears));
  const [schedYear, setSchedYear] = useState(25);
  const [schedType, setSchedType] = useState<GlobalEventType>('pandemic');
  const [schedDistrict, setSchedDistrict] = useState<ResidentialDistrictId>('popular');
  const [importFeedback, setImportFeedback] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setDraft({
        ...scenario,
        government: cloneGovernment(scenario.government),
        economy: cloneEconomy(scenario.economy),
        religiousPolicy: cloneReligiousPolicy(scenario.religiousPolicy),
        eventProbabilities: { ...scenario.eventProbabilities },
        scheduledEvents: scenario.scheduledEvents.map((ev) => ({ ...ev })),
        challenges: (scenario.challenges ?? []).map((c) => ({ ...c })),
      });
      setDurationDraft(String(scenario.durationYears));
      setImportFeedback(null);
    }
  }, [open, scenario]);

  useEffect(() => {
    setDurationDraft(String(draft.durationYears));
  }, [draft.durationYears]);

  if (!open) return null;

  const markAsCustom = (
    patchFn: (prev: ScenarioConfig) => Omit<ScenarioConfig, 'id' | 'namePt'>
  ) => {
    setDraft((prev) => {
      const next = patchFn(prev);
      return {
        ...next,
        id: 'custom',
        namePt: `Personalizado (${next.government.namePt} + ${next.economy.namePt} + ${next.religiousPolicy.namePt})`,
      };
    });
  };

  const updateGov = (key: keyof ScenarioConfig['government'], val: number) => {
    markAsCustom((prev) => ({
      ...prev,
      government: { ...prev.government, [key]: val },
    }));
  };

  const updateEcon = (key: keyof ScenarioConfig['economy'], val: number) => {
    markAsCustom((prev) => ({
      ...prev,
      economy: { ...prev.economy, [key]: val },
    }));
  };

  const updateRel = (key: keyof ScenarioConfig['religiousPolicy'], val: number | Religion | null) => {
    markAsCustom((prev) => ({
      ...prev,
      religiousPolicy: { ...prev.religiousPolicy, [key]: val },
    }));
  };

  const updateEventProb = (key: keyof EventProbabilities, val: number) => {
    markAsCustom((prev) => ({
      ...prev,
      eventProbabilities: { ...prev.eventProbabilities, [key]: val },
    }));
  };

  const addScheduledEvent = () => {
    const ev: ScheduledEvent = {
      year: Math.max(1, Math.min(draft.durationYears, Math.round(schedYear))),
      type: schedType,
      ...(schedType === 'natural_disaster' ? { targetDistrict: schedDistrict } : {}),
    };
    markAsCustom((prev) => ({
      ...prev,
      scheduledEvents: [...prev.scheduledEvents, ev].sort((a, b) => a.year - b.year),
    }));
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const input = e.currentTarget;
    const file = input.files?.[0];
    if (!file) return;
    try {
      if (file.size > MAX_IMPORT_JSON_BYTES) {
        setImportFeedback('Erro: Arquivo JSON excede o limite máximo de 2 MB.');
        return;
      }
      const text = await file.text();
      const res = parseImportedScenarioJson(text);
      if (!res.ok) {
        setImportFeedback(`Erro: ${res.error}`);
        return;
      }
      setDraft(res.scenario);
      setImportFeedback(
        `Cenário "${res.scenario.namePt}" carregado! ${res.info ?? ''} Clique em "Aplicar e Reiniciar".`.trim()
      );
    } finally {
      input.value = '';
    }
  };

  const handleTabKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, currentIdx: number) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    e.preventDefault();
    const delta = e.key === 'ArrowRight' ? 1 : -1;
    const nextIdx = (currentIdx + delta + CONFIG_TABS.length) % CONFIG_TABS.length;
    const nextTab = CONFIG_TABS[nextIdx]![0];
    setTab(nextTab);
    const parent = e.currentTarget.parentElement;
    const buttons = parent?.querySelectorAll<HTMLButtonElement>('[role="tab"]');
    buttons?.[nextIdx]?.focus();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="scenario-config-title"
    >
      <div
        ref={modalRef}
        tabIndex={-1}
        className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl focus:outline-none dark:border-slate-700 dark:bg-slate-900"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <Sliders className="h-4 w-4 text-sky-500" />
            <h2
              id="scenario-config-title"
              className="text-sm font-bold text-slate-900 dark:text-white"
            >
              Configuração de Cenário & Exportar/Importar
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar configuração de cenário"
            className="rounded-lg p-1 text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* General bar: Preset, Seed, Duration & Environment */}
        <div className="space-y-2 border-b border-slate-200 bg-slate-50 px-5 py-3 text-xs dark:border-slate-800 dark:bg-slate-950/60">
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-4">
            <label className="sm:col-span-2">
              <span className="mb-1 block text-[10px] font-semibold uppercase text-slate-500">
                Carregar Preset Completo
              </span>
              <select
                value={SCENARIO_PRESETS[draft.id] ? draft.id : 'custom'}
                onChange={(e) => {
                  const p = SCENARIO_PRESETS[e.target.value];
                  if (p) {
                    setDraft((prev) => ({
                      ...p,
                      durationYears: prev.durationYears,
                      immigrationPerYear: p.immigrationPerYear ?? 0,
                      environmentId: p.environmentId ?? 'balanced',
                      government: cloneGovernment(p.government),
                      economy: cloneEconomy(p.economy),
                      religiousPolicy: cloneReligiousPolicy(p.religiousPolicy),
                      eventProbabilities: { ...p.eventProbabilities },
                      scheduledEvents: p.scheduledEvents.map((ev) => ({ ...ev })),
                      challenges: (prev.challenges ?? p.challenges ?? []).map((c) => ({ ...c })),
                    }));
                  }
                }}
                className="w-full rounded border border-slate-300 bg-white px-2 py-1 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              >
                {!SCENARIO_PRESETS[draft.id] && (
                  <option value="custom">{draft.namePt}</option>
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
            </label>

            <label>
              <span className="mb-1 block text-[10px] font-semibold uppercase text-slate-500">
                Semente (PRNG)
              </span>
              <input
                type="number"
                min={1}
                value={draft.seed}
                onChange={(e) => {
                  const nextSeed = Math.max(1, Number(e.target.value) || 1);
                  markAsCustom((prev) => ({ ...prev, seed: nextSeed }));
                }}
                className="w-full rounded border border-slate-300 bg-white px-2 py-1 text-xs tabular-nums dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </label>

            <label>
              <span className="mb-1 block text-[10px] font-semibold uppercase text-slate-500">
                Duração (anos)
              </span>
              <input
                type="number"
                min={1}
                max={2000}
                value={durationDraft}
                onChange={(e) => {
                  const raw = e.target.value;
                  setDurationDraft(raw);
                  const parsed = Number(raw);
                  if (Number.isFinite(parsed) && parsed >= 1) {
                    const nextDuration = Math.max(1, Math.min(2000, Math.floor(parsed)));
                    markAsCustom((prev) => ({
                      ...prev,
                      durationYears: nextDuration,
                    }));
                  }
                }}
                onBlur={() => {
                  const parsed = Number(durationDraft.trim());
                  const clamped =
                    Number.isFinite(parsed) && parsed >= 1
                      ? Math.max(1, Math.min(2000, Math.floor(parsed)))
                      : draft.durationYears;
                  setDurationDraft(String(clamped));
                  if (clamped !== draft.durationYears) {
                    markAsCustom((prev) => ({
                      ...prev,
                      durationYears: clamped,
                    }));
                  }
                }}
                className="w-full rounded border border-slate-300 bg-white px-2 py-1 text-xs tabular-nums dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </label>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <label className="min-w-[240px] flex-1">
              <span className="mb-1 block text-[10px] font-semibold uppercase text-slate-500">
                Ambiente / Contexto da Cidade
              </span>
              <select
                value={draft.environmentId ?? 'balanced'}
                onChange={(e) => {
                  const nextEnv = e.target.value as CityEnvironmentId;
                  markAsCustom((prev) => ({ ...prev, environmentId: nextEnv }));
                }}
                className="w-full rounded border border-slate-300 bg-white px-2 py-1 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              >
                {Object.values(CITY_ENVIRONMENTS).map((env) => (
                  <option key={env.id} value={env.id}>
                    {env.namePt}
                  </option>
                ))}
              </select>
            </label>
            <label className="w-40">
              <span className="mb-1 block text-[10px] font-semibold uppercase text-slate-500">
                Imigração anual
              </span>
              <input
                type="number"
                min={0}
                max={50}
                step={1}
                value={draft.immigrationPerYear ?? 0}
                onChange={(e) => {
                  const parsed = Number(e.target.value);
                  const clamped = Number.isFinite(parsed)
                    ? Math.max(0, Math.min(50, Math.round(parsed)))
                    : 0;
                  markAsCustom((prev) => ({ ...prev, immigrationPerYear: clamped }));
                }}
                aria-label="Imigração anual (pessoas por ano)"
                className="w-full rounded border border-slate-300 bg-white px-2 py-1 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </label>
            <p className="flex-1 pt-3 text-[11px] text-slate-600 dark:text-slate-400">
              {CITY_ENVIRONMENTS[draft.environmentId ?? 'balanced'].descriptionPt}
            </p>
          </div>
        </div>

        {/* Sub-tabs */}
        <div
          role="tablist"
          aria-label="Seções de configuração do cenário"
          className="flex flex-wrap gap-1 border-b border-slate-200 px-5 py-2 text-xs font-semibold dark:border-slate-800"
        >
          {CONFIG_TABS.map(([id, label], idx) => (
            <button
              key={id}
              id={`config-tab-${id}`}
              type="button"
              role="tab"
              aria-selected={tab === id}
              aria-controls={`config-tabpanel-${id}`}
              tabIndex={tab === id ? 0 : -1}
              onClick={() => setTab(id)}
              onKeyDown={(e) => handleTabKeyDown(e, idx)}
              className={`rounded-md px-2.5 py-1 transition ${
                tab === id
                  ? 'bg-sky-600 text-white'
                  : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {/* Body */}
        <div
          id={`config-tabpanel-${tab}`}
          role="tabpanel"
          aria-labelledby={`config-tab-${tab}`}
          className="flex-1 overflow-y-auto p-5 text-xs"
        >
          {tab === 'government' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold text-slate-700 dark:text-slate-200">
                  Preset de Governo:
                </span>
                <select
                  value={draft.government.id}
                  onChange={(e) => {
                    const g = GOVERNMENT_PRESETS[e.target.value as GovernmentPresetId];
                    if (g) {
                      markAsCustom((prev) => ({ ...prev, government: cloneGovernment(g) }));
                    }
                  }}
                  className="rounded border border-slate-300 bg-white px-2 py-1 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                >
                  {Object.values(GOVERNMENT_PRESETS).map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.namePt}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <ParamSlider label="Taxa de imposto" value={draft.government.taxRate} max={0.85} onChange={(v) => updateGov('taxRate', v)} />
                <ParamSlider label="Redistribuição" value={draft.government.redistribution} onChange={(v) => updateGov('redistribution', v)} />
                <ParamSlider label="Liberdade civil" value={draft.government.civilLiberty} onChange={(v) => updateGov('civilLiberty', v)} />
                <ParamSlider label="Repressão" value={draft.government.repression} onChange={(v) => updateGov('repression', v)} />
                <ParamSlider label="Corrupção" value={draft.government.corruption} onChange={(v) => updateGov('corruption', v)} />
                <ParamSlider label="Capacidade estatal" value={draft.government.stateCapacity} onChange={(v) => updateGov('stateCapacity', v)} />
                <ParamSlider label="Gasto saúde" value={draft.government.healthSpending} onChange={(v) => updateGov('healthSpending', v)} />
                <ParamSlider label="Gasto educação" value={draft.government.educationSpending} onChange={(v) => updateGov('educationSpending', v)} />
                <ParamSlider label="Gasto segurança" value={draft.government.securitySpending} onChange={(v) => updateGov('securitySpending', v)} />
                <ParamSlider label="Gasto infraestrutura" value={draft.government.infraSpending} onChange={(v) => updateGov('infraSpending', v)} />
                <ParamSlider label="Influência religiosa" value={draft.government.religiousInfluence} onChange={(v) => updateGov('religiousInfluence', v)} />
                <ParamSlider label="Participação política" value={draft.government.politicalParticipation} onChange={(v) => updateGov('politicalParticipation', v)} />
                {(draft.challenges?.length ?? 0) > 0 && (
                  <div className="mt-3 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-800 dark:text-amber-200">
                    <strong>{draft.challenges!.length}</strong> desafio(s) da sociedade preservado(s)
                    neste cenário (use o botão <strong>Desafios</strong> na barra superior para
                    adicionar ou editar).
                  </div>
                )}
              </div>
            </div>
          )}

          {tab === 'economy' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold text-slate-700 dark:text-slate-200">
                  Sistema Econômico:
                </span>
                <select
                  value={draft.economy.id}
                  onChange={(e) => {
                    const ec = ECONOMY_PRESETS[e.target.value as EconomicPresetId];
                    if (ec) {
                      markAsCustom((prev) => ({ ...prev, economy: cloneEconomy(ec) }));
                    }
                  }}
                  className="rounded border border-slate-300 bg-white px-2 py-1 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                >
                  {Object.values(ECONOMY_PRESETS).map((ec) => (
                    <option key={ec.id} value={ec.id}>
                      {ec.namePt}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <ParamSlider label="Propriedade privada" value={draft.economy.privateProperty} onChange={(v) => updateEcon('privateProperty', v)} />
                <ParamSlider label="Mercado" value={draft.economy.market} onChange={(v) => updateEcon('market', v)} />
                <ParamSlider label="Planejamento estatal" value={draft.economy.planning} onChange={(v) => updateEcon('planning', v)} />
                <ParamSlider label="Eficiência produtiva" value={draft.economy.productiveEfficiency} min={0.5} max={1.5} step={0.05} isMultiplier onChange={(v) => updateEcon('productiveEfficiency', v)} />
                <ParamSlider label="Incentivo à inovação" value={draft.economy.innovationIncentive} onChange={(v) => updateEcon('innovationIncentive', v)} />
                <ParamSlider label="Desigualdade natural" value={draft.economy.naturalInequality} onChange={(v) => updateEcon('naturalInequality', v)} />
                {(draft.challenges?.length ?? 0) > 0 && (
                  <div className="mt-3 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-800 dark:text-amber-200">
                    <strong>{draft.challenges!.length}</strong> desafio(s) da sociedade preservado(s)
                    neste cenário (use o botão <strong>Desafios</strong> na barra superior para
                    adicionar ou editar).
                  </div>
                )}
              </div>
            </div>
          )}

          {tab === 'religion' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label>
                  <span className="mb-1 block font-semibold text-slate-700 dark:text-slate-200">
                    Preset de Política Religiosa
                  </span>
                  <select
                    value={draft.religiousPolicy.id}
                    onChange={(e) => {
                      const rp = RELIGIOUS_POLICY_PRESETS[e.target.value as ReligiousPolicyPresetId];
                      if (rp) {
                        markAsCustom((prev) => ({
                          ...prev,
                          religiousPolicy: cloneReligiousPolicy(rp),
                        }));
                      }
                    }}
                    className="w-full rounded border border-slate-300 bg-white px-2 py-1.5 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  >
                    {Object.values(RELIGIOUS_POLICY_PRESETS).map((rp) => (
                      <option key={rp.id} value={rp.id}>
                        {rp.namePt}
                      </option>
                    ))}
                  </select>
                </label>

                <label>
                  <span className="mb-1 block font-semibold text-slate-700 dark:text-slate-200">
                    Religião Oficial
                  </span>
                  <select
                    value={draft.religiousPolicy.officialReligion ?? ''}
                    onChange={(e) =>
                      updateRel('officialReligion', e.target.value ? (e.target.value as Religion) : null)
                    }
                    className="w-full rounded border border-slate-300 bg-white px-2 py-1.5 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  >
                    <option value="">Nenhuma (pluralista)</option>
                    {RELIGIONS.map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <ParamSlider label="Tolerância" value={draft.religiousPolicy.tolerance} onChange={(v) => updateRel('tolerance', v)} />
                <ParamSlider label="Laicidade" value={draft.religiousPolicy.laicity} onChange={(v) => updateRel('laicity', v)} />
                <ParamSlider label="Financiamento de templos" value={draft.religiousPolicy.templeFunding} onChange={(v) => updateRel('templeFunding', v)} />
                <ParamSlider label="Ensino religioso" value={draft.religiousPolicy.religiousEducation} onChange={(v) => updateRel('religiousEducation', v)} />
                {(draft.challenges?.length ?? 0) > 0 && (
                  <div className="mt-3 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-800 dark:text-amber-200">
                    <strong>{draft.challenges!.length}</strong> desafio(s) da sociedade preservado(s)
                    neste cenário (use o botão <strong>Desafios</strong> na barra superior para
                    adicionar ou editar).
                  </div>
                )}
              </div>
            </div>
          )}

          {tab === 'events' && (
            <div className="space-y-4">
              <div>
                <h3 className="mb-2 font-semibold text-slate-700 dark:text-slate-200">
                  Probabilidade anual dos eventos globais
                </h3>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {(Object.keys(EVENT_TYPE_LABELS) as Array<keyof EventProbabilities>).map((k) => (
                    <ParamSlider
                      key={k}
                      label={EVENT_TYPE_LABELS[k]}
                      value={draft.eventProbabilities[k]}
                      max={0.35}
                      step={0.01}
                      onChange={(v) => updateEventProb(k, v)}
                    />
                  ))}
                </div>
              </div>

              <div className="border-t border-slate-200 pt-3 dark:border-slate-800">
                <h3 className="mb-2 font-semibold text-slate-700 dark:text-slate-200">
                  Agendar evento em ano específico
                </h3>
                <div className="flex flex-wrap items-end gap-2">
                  <label>
                    <span className="mb-1 block text-[10px] text-slate-500">Ano</span>
                    <input
                      type="number"
                      min={1}
                      max={draft.durationYears}
                      value={schedYear}
                      onChange={(e) => setSchedYear(Number(e.target.value) || 1)}
                      className="w-20 rounded border border-slate-300 bg-white px-2 py-1 tabular-nums dark:border-slate-700 dark:bg-slate-800"
                    />
                  </label>
                  <label className="flex-1">
                    <span className="mb-1 block text-[10px] text-slate-500">Evento</span>
                    <select
                      value={schedType}
                      onChange={(e) => setSchedType(e.target.value as GlobalEventType)}
                      className="w-full rounded border border-slate-300 bg-white px-2 py-1 dark:border-slate-700 dark:bg-slate-800"
                    >
                      {(Object.keys(EVENT_TYPE_LABELS) as Array<keyof EventProbabilities>).map((k) => (
                        <option key={k} value={k}>
                          {EVENT_TYPE_LABELS[k]}
                        </option>
                      ))}
                      <option value="internal_conflict">Conflito interno</option>
                    </select>
                  </label>
                  {schedType === 'natural_disaster' && (
                    <label>
                      <span className="mb-1 block text-[10px] text-slate-500">Distrito</span>
                      <select
                        value={schedDistrict}
                        onChange={(e) => setSchedDistrict(e.target.value as ResidentialDistrictId)}
                        className="rounded border border-slate-300 bg-white px-2 py-1 dark:border-slate-700 dark:bg-slate-800"
                      >
                        {(['center', 'industrial', 'popular', 'upscale', 'agricultural'] as ResidentialDistrictId[]).map(
                          (d) => (
                            <option key={d} value={d}>
                              {DISTRICT_LABELS[d]}
                            </option>
                          )
                        )}
                      </select>
                    </label>
                  )}
                  <button
                    type="button"
                    onClick={addScheduledEvent}
                    className="inline-flex items-center gap-1 rounded bg-sky-600 px-3 py-1 font-semibold text-white hover:bg-sky-500"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Agendar
                  </button>
                </div>

                {draft.scheduledEvents.length > 0 && (
                  <ul className="mt-2.5 space-y-1">
                    {draft.scheduledEvents.map((ev, idx) => (
                      <li
                        key={`${ev.year}-${ev.type}-${idx}`}
                        className="flex items-center justify-between rounded border border-slate-200 px-2.5 py-1 dark:border-slate-800"
                      >
                        <span>
                          <strong>Ano {ev.year}:</strong> {ev.type}
                          {ev.targetDistrict ? ` (${DISTRICT_LABELS[ev.targetDistrict]})` : ''}
                        </span>
                        <button
                          type="button"
                          aria-label={`Remover evento do ano ${ev.year}`}
                          onClick={() =>
                            markAsCustom((prev) => ({
                              ...prev,
                              scheduledEvents: prev.scheduledEvents.filter((_, i) => i !== idx),
                            }))
                          }
                          className="text-rose-500 hover:text-rose-400"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
                {(draft.challenges?.length ?? 0) > 0 && (
                  <div className="mt-3 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-800 dark:text-amber-200">
                    <strong>{draft.challenges!.length}</strong> desafio(s) da sociedade preservado(s)
                    neste cenário (use o botão <strong>Desafios</strong> na barra superior para
                    adicionar ou editar).
                  </div>
                )}
              </div>
            </div>
          )}

          {tab === 'io' && (
            <div className="space-y-4">
              <div className="rounded-lg border border-slate-200 p-3 dark:border-slate-800">
                <h3 className="font-semibold text-slate-800 dark:text-white">
                  Exportar Configuração & Dados (em memória)
                </h3>
                <p className="mt-1 text-slate-500">
                  Baixe a configuração do cenário (incluindo eventos injetados ao vivo), registro de
                  decretos, métricas anuais e log de eventos em JSON, ou as séries temporais em CSV.
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={onExportJson}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-3 py-1.5 font-semibold text-white hover:bg-sky-500"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Exportar Config + Métricas (.json)
                  </button>
                  <button
                    type="button"
                    onClick={onExportCsv}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Exportar Métricas CSV
                  </button>
                </div>
              </div>

              <div className="rounded-lg border border-slate-200 p-3 dark:border-slate-800">
                <h3 className="font-semibold text-slate-800 dark:text-white">
                  Importar Configuração de Cenário (.json)
                </h3>
                <p className="mt-1 text-slate-500">
                  Restaura os módulos institucionais, semente, duração, probabilidades e agenda de
                  eventos (incluindo eventos injetados ao vivo) e inicia uma{' '}
                  <strong>nova simulação a partir do Ano 0</strong>. Não retoma estado populacional
                  intermediário nem reaplica decretos ao vivo antigos.
                </p>
                <label className="mt-3 inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800">
                  <Upload className="h-3.5 w-3.5" />
                  Selecionar arquivo JSON
                  <input
                    type="file"
                    accept="application/json,.json"
                    onChange={(e) => void handleImportFile(e)}
                    className="hidden"
                  />
                </label>
                {importFeedback && (
                  <p className="mt-2 text-[11px] font-medium text-sky-600 dark:text-sky-400">
                    {importFeedback}
                  </p>
                )}
                {(draft.challenges?.length ?? 0) > 0 && (
                  <div className="mt-3 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-800 dark:text-amber-200">
                    <strong>{draft.challenges!.length}</strong> desafio(s) da sociedade preservado(s)
                    neste cenário (use o botão <strong>Desafios</strong> na barra superior para
                    adicionar ou editar).
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2 border-t border-slate-200 px-5 py-3 dark:border-slate-800">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={() => {
              onApplyScenario({
                ...draft,
                namePt: draft.namePt || 'Cenário Customizado',
              });
              onClose();
            }}
            className="rounded-lg bg-sky-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-sky-500"
          >
            Aplicar e Reiniciar Cenário
          </button>
        </div>
      </div>
    </div>
  );
};

const ParamSlider: React.FC<{
  label: string;
  value: number;
  min?: number;
  max?: number;
  step?: number;
  isMultiplier?: boolean;
  onChange: (val: number) => void;
}> = ({ label, value, min = 0, max = 1, step = 0.05, isMultiplier = false, onChange }) => (
  <label className="block rounded-lg border border-slate-200 p-2 dark:border-slate-800">
    <div className="mb-1 flex justify-between text-[11px]">
      <span className="text-slate-700 dark:text-slate-300">{label}</span>
      <span className="font-bold tabular-nums text-slate-900 dark:text-white">
        {isMultiplier ? `${value.toFixed(2)}×` : `${Math.round(value * 100)}%`}
      </span>
    </div>
    <input
      type="range"
      min={min}
      max={max}
      step={step}
      value={value}
      onChange={(e) => onChange(Number(e.target.value))}
      className="h-1.5 w-full cursor-pointer accent-sky-500"
    />
  </label>
);
