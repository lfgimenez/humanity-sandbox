import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { SimulationWorkerClient } from '../../engine/workerClient';
import type { ScenarioConfig } from '../../engine/types';
import type { AppliedDecree } from '../components/scenarios/comparatorDecrees';
import {
  decreeNamePt,
  measureDecreeAcrossSeeds,
  measureDecreeEffect,
  type DecreeEffect,
  type DecreeEffectClient,
  type DecreeEffectReport,
  type DecreeSeedsSummary,
} from '../narrative/decreeEffect';

export type DecreeMeasureKind = 'single' | 'seeds';

export interface DecreeEffectController {
  /** Decretos aprovados, com o que já foi medido de cada um. */
  reports: DecreeEffectReport[];
  /** Medida em andamento: qual decreto, de que tipo, e o progresso (rodadas prontas de um total). */
  running: { index: number; kind: DecreeMeasureKind; completed: number; total: number } | null;
  error: string | null;
  measure: (index: number, kind: DecreeMeasureKind) => void;
  cancel: () => void;
}

interface Measured {
  single?: DecreeEffect;
  seeds?: DecreeSeedsSummary;
}

/**
 * U1: mede, só quando pedido, o efeito de um decreto aprovado: mesma semente e mesmo horizonte, com todos
 * os decretos e sem o escolhido. Nada roda sem clique; cancelar encerra os workers.
 */
export function useDecreeEffect(
  scenario: ScenarioConfig,
  decrees: readonly AppliedDecree[],
  years: number,
  createClient: () => DecreeEffectClient = () => new SimulationWorkerClient()
): DecreeEffectController {
  const [measured, setMeasured] = useState<Record<number, Measured>>({});
  const [running, setRunning] = useState<DecreeEffectController['running']>(null);
  const [error, setError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const decreesKey = decrees.map((d) => `${d.year}:${d.decreeId}`).join('|');
  // Mudou o cenário, a semente, o horizonte ou os decretos: o que foi medido não vale mais.
  useEffect(() => {
    abortRef.current?.abort();
    setMeasured({});
    setRunning(null);
    setError(null);
  }, [scenario, decreesKey, years]);
  useEffect(() => () => abortRef.current?.abort(), []);

  const cancel = useCallback(() => abortRef.current?.abort(), []);

  const measure = useCallback(
    (index: number, kind: DecreeMeasureKind) => {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      const total = kind === 'single' ? 1 : 10;
      setRunning({ index, kind, completed: 0, total });
      setError(null);
      const base = { createClient, scenario, decrees, index, years, signal: controller.signal };
      void (async () => {
        try {
          if (kind === 'single') {
            const single = await measureDecreeEffect(base);
            if (abortRef.current !== controller) return;
            setMeasured((m) => ({ ...m, [index]: { ...m[index], single } }));
          } else {
            const seeds = await measureDecreeAcrossSeeds({
              ...base,
              onProgress: (completed, tot) => {
                if (abortRef.current === controller) setRunning({ index, kind, completed, total: tot });
              },
            });
            if (abortRef.current !== controller) return;
            setMeasured((m) => ({ ...m, [index]: { ...m[index], seeds } }));
          }
          setRunning(null);
        } catch (err) {
          if (abortRef.current !== controller) return;
          setRunning(null);
          if (!(err instanceof Error && err.name === 'AbortError')) setError(err instanceof Error ? err.message : String(err));
        }
      })();
    },
    [createClient, scenario, decrees, years]
  );

  const reports = useMemo<DecreeEffectReport[]>(
    () =>
      decrees.map((d, index) => ({
        index,
        year: d.year,
        decreeId: d.decreeId,
        namePt: decreeNamePt(d.decreeId),
        single: measured[index]?.single ?? null,
        seeds: measured[index]?.seeds ?? null,
      })),
    [decrees, measured]
  );

  return { reports, running, error, measure, cancel };
}
