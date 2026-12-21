import { GitFork, X } from 'lucide-react';
import React, { useEffect, useState } from 'react';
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
import { Modal } from '../../primitives';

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
    <Modal open={open} onClose={onClose} labelledBy="fork-modal-title" size="lg">
        <div className="flex items-center justify-between border-b border-border px-5 py-3">
          <div className="flex items-center gap-2">
            <GitFork className="h-4 w-4 text-accent" />
            <h2 id="fork-modal-title" className="text-sm font-bold text-ink">
              Bifurcar História no Ano {forkYear}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar modal de bifurcação"
            className="rounded-lg p-1 text-muted hover:bg-raised"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-3 p-5 text-[13px]">
          <p className="text-muted">
            Preserva exatamente a mesma população, laços, domicílios e histórico até o{' '}
            <strong>Ano {forkYear}</strong>, alterando as instituições a partir deste ponto.
          </p>

          <label className="block">
            <span className="mb-1 block font-semibold text-ink">
              Novo Governo a partir do Ano {forkYear}
            </span>
            <select
              value={govId}
              onChange={(e) => setGovId(e.target.value as GovernmentPresetId)}
              className="w-full rounded border border-control bg-surface px-2.5 py-1.5"
            >
              {Object.values(GOVERNMENT_PRESETS).map((g) => (
                <option key={g.id} value={g.id}>
                  {g.namePt}
                </option>
              ))}
            </select>
          </label>

          <label className="block">
            <span className="mb-1 block font-semibold text-ink">
              Novo Sistema Econômico
            </span>
            <select
              value={econId}
              onChange={(e) => setEconId(e.target.value as EconomicPresetId)}
              className="w-full rounded border border-control bg-surface px-2.5 py-1.5"
            >
              {Object.values(ECONOMY_PRESETS).map((ec) => (
                <option key={ec.id} value={ec.id}>
                  {ec.namePt}
                </option>
              ))}
            </select>
          </label>

          <label className="block">
            <span className="mb-1 block font-semibold text-ink">
              Nova Política Religiosa
            </span>
            <select
              value={relId}
              onChange={(e) => setRelId(e.target.value as ReligiousPolicyPresetId)}
              className="w-full rounded border border-control bg-surface px-2.5 py-1.5"
            >
              {Object.values(RELIGIOUS_POLICY_PRESETS).map((rp) => (
                <option key={rp.id} value={rp.id}>
                  {rp.namePt}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-border px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-border px-3 py-1.5 text-[13px] font-medium text-ink hover:bg-raised"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={() => {
              onForkInPlace(forkYear, buildOverrides());
              onClose();
            }}
            className="rounded-lg border border-accent px-3 py-1.5 text-[13px] font-semibold text-accent hover:bg-accent/10"
          >
            Bifurcar nesta linha
          </button>
          <button
            type="button"
            onClick={() => {
              onForkAndCompare(forkYear, buildOverrides());
              onClose();
            }}
            className="rounded-lg bg-accent px-3.5 py-1.5 text-[13px] font-semibold text-on-accent hover:bg-accent"
          >
            Bifurcar e Comparar lado a lado
          </button>
        </div>
      </Modal>
  );
};
