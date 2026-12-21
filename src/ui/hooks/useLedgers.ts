import { useEffect, useRef, useState } from 'react';
import type { YearLedger } from '../../engine/ledger';

export interface LedgersState {
  ledgers: YearLedger[];
  loading: boolean;
  error: string | null;
}

/**
 * Busca os livros-razão anuais do motor (F-03). Só busca com `active` e com a simulação pausada, porque
 * a cópia do estado inteiro custa caro. Refaz a busca quando `maxYear` cresce ou o cenário muda (`resetKey`).
 */
export function useLedgers(
  load: (() => Promise<YearLedger[]>) | undefined,
  active: boolean,
  paused: boolean,
  maxYear: number,
  resetKey: string
): LedgersState {
  const [state, setState] = useState<LedgersState>({ ledgers: [], loading: false, error: null });
  const fetchedRef = useRef<{ key: string; year: number } | null>(null);

  useEffect(() => {
    if (!active || !paused || !load) return;
    const done = fetchedRef.current;
    if (done && done.key === resetKey && done.year === maxYear) return;
    let cancelled = false;
    setState((s) => ({ ...s, loading: true, error: null }));
    load()
      .then((ledgers) => {
        if (cancelled) return;
        fetchedRef.current = { key: resetKey, year: maxYear };
        setState({ ledgers, loading: false, error: null });
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setState((s) => ({
          ...s,
          loading: false,
          error: err instanceof Error ? err.message : 'Não foi possível ler o livro-razão.',
        }));
      });
    return () => {
      cancelled = true;
    };
  }, [active, paused, load, maxYear, resetKey]);

  return state;
}
