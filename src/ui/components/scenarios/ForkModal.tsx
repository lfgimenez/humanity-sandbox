import { GitFork, X } from 'lucide-react';
import React, { useEffect, useRef, useState } from 'react';
import {
  ECONOMY_PRESETS,
  GOVERNMENT_PRESETS,
  RELIGIOUS_POLICY_PRESETS,
  cloneEconomy,
  cloneGovernment,
  cloneReligiousPolicy,
} from '../../../engine/institutions';
import type {
  EconomicPresetId,
  EconomicSystemModule,
  GovernmentModule,
  GovernmentPresetId,
  ReligiousPolicyModule,
  ReligiousPolicyPresetId,
  ScenarioConfig,
} from '../../../engine/types';
import { useAccessibleModal } from '../../hooks/useAccessibleModal';

interface ForkModalProps {
  open: boolean;
  onClose: () => void;
  forkYear: number;
  currentGovernment: GovernmentModule;
  currentEconomy: EconomicSystemModule;
  currentReligiousPolicy: ReligiousPolicyModule;
  onForkInPlace: (forkYear: number, overrides: Partial<ScenarioConfig>) => void;
  onForkAndCompare: (forkYear: number, overrides: Partial<ScenarioConfig>) => void;
}

export const ForkModal: React.FC<ForkModalProps> = ({
  open,
  onClose,
  forkYear,
  currentGovernment,
  currentEconomy,
  currentReligiousPolicy,
  onForkInPlace,
  onForkAndCompare,
}) => {
  const modalRef = useRef<HTMLDivElement>(null);
  useAccessibleModal(open, modalRef, onClose);

  const [govId, setGovId] = useState<GovernmentPresetId>(currentGovernment.id);
  const [econId, setEconId] = useState<EconomicPresetId>(currentEconomy.id);
  const [relId, setRelId] = useState<ReligiousPolicyPresetId>(currentReligiousPolicy.id);

  useEffect(() => {
    if (open) {
      setGovId(currentGovernment.id);
      setEconId(currentEconomy.id);
      setRelId(currentReligiousPolicy.id);
    }
  }, [open, currentGovernment.id, currentEconomy.id, currentReligiousPolicy.id]);

  if (!open) return null;

  const buildOverrides = (): Partial<ScenarioConfig> => ({
    namePt: `Bifurcação Ano ${forkYear} (${GOVERNMENT_PRESETS[govId].namePt})`,
    government: cloneGovernment(GOVERNMENT_PRESETS[govId]),
    economy: cloneEconomy(ECONOMY_PRESETS[econId]),
    religiousPolicy: cloneReligiousPolicy(RELIGIOUS_POLICY_PRESETS[relId]),
  });

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="fork-modal-title"
    >
      <div
        ref={modalRef}
        tabIndex={-1}
        className="w-full max-w-lg overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl focus:outline-none dark:border-slate-700 dark:bg-slate-900"
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <GitFork className="h-4 w-4 text-sky-500" />
            <h2 id="fork-modal-title" className="text-sm font-bold text-slate-900 dark:text-white">
              Bifurcar História no Ano {forkYear}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar modal de bifurcação"
            className="rounded-lg p-1 text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-3 p-5 text-xs">
          <p className="text-slate-600 dark:text-slate-300">
            Preserva exatamente a mesma população, laços, domicílios e histórico até o{' '}
            <strong>Ano {forkYear}</strong>, alterando as instituições a partir deste ponto.
          </p>

          <label className="block">
            <span className="mb-1 block font-semibold text-slate-700 dark:text-slate-200">
              Novo Governo a partir do Ano {forkYear}
            </span>
            <select
              value={govId}
              onChange={(e) => setGovId(e.target.value as GovernmentPresetId)}
              className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            >
              {Object.values(GOVERNMENT_PRESETS).map((g) => (
                <option key={g.id} value={g.id}>
                  {g.namePt}
                </option>
              ))}
            </select>
          </label>

          <label className="block">
            <span className="mb-1 block font-semibold text-slate-700 dark:text-slate-200">
              Novo Sistema Econômico
            </span>
            <select
              value={econId}
              onChange={(e) => setEconId(e.target.value as EconomicPresetId)}
              className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            >
              {Object.values(ECONOMY_PRESETS).map((ec) => (
                <option key={ec.id} value={ec.id}>
                  {ec.namePt}
                </option>
              ))}
            </select>
          </label>

          <label className="block">
            <span className="mb-1 block font-semibold text-slate-700 dark:text-slate-200">
              Nova Política Religiosa
            </span>
            <select
              value={relId}
              onChange={(e) => setRelId(e.target.value as ReligiousPolicyPresetId)}
              className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            >
              {Object.values(RELIGIOUS_POLICY_PRESETS).map((rp) => (
                <option key={rp.id} value={rp.id}>
                  {rp.namePt}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-200 px-5 py-3 dark:border-slate-800">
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
              onForkInPlace(forkYear, buildOverrides());
              onClose();
            }}
            className="rounded-lg border border-sky-500 px-3 py-1.5 text-xs font-semibold text-sky-600 hover:bg-sky-500/10 dark:text-sky-300"
          >
            Bifurcar nesta linha
          </button>
          <button
            type="button"
            onClick={() => {
              onForkAndCompare(forkYear, buildOverrides());
              onClose();
            }}
            className="rounded-lg bg-sky-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-sky-500"
          >
            Bifurcar e Comparar lado a lado
          </button>
        </div>
      </div>
    </div>
  );
};
