import { useEffect, useRef, useState } from 'react';

/**
 * Devolve `value` no máximo uma vez a cada `intervalMs` enquanto `active` for verdadeiro (D-14: estatísticas
 * a 4 Hz durante a reprodução). Com `active` falso devolve o valor na hora, e o último valor sempre chega.
 */
export function useThrottledValue<T>(value: T, intervalMs: number, active: boolean): T {
  const [shown, setShown] = useState(value);
  const lastRef = useRef(0);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    if (!active) {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
      timerRef.current = null;
      setShown(value);
      return;
    }
    const wait = Math.max(0, lastRef.current + intervalMs - Date.now());
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => {
      lastRef.current = Date.now();
      timerRef.current = null;
      setShown(value);
    }, wait);
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
      timerRef.current = null;
    };
  }, [value, intervalMs, active]);

  return active ? shown : value;
}
