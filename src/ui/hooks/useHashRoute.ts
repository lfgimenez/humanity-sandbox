import { useCallback, useEffect, useState } from 'react';

export type Route = 'simular' | 'comparar' | 'novo';

const ROUTES: ReadonlyArray<Route> = ['simular', 'comparar', 'novo'];

function parse(hash: string): Route {
  const name = hash.replace(/^#\/?/, '').split(/[/?]/)[0] as Route;
  return ROUTES.includes(name) ? name : 'simular';
}

/** Troca o nome da rota e mantém o cenário e a semente do link (F-10). */
export function hashWithRoute(currentHash: string, next: Route): string {
  const query = currentHash.split('?')[1];
  return `#/${next}${query ? `?${query}` : ''}`;
}

/** Rota na barra de endereço (`#/simular`, `#/comparar`, `#/novo`): o botão Voltar do navegador funciona. */
export function useHashRoute(): [Route, (route: Route) => void] {
  const [route, setRouteState] = useState<Route>(() => parse(window.location.hash));

  useEffect(() => {
    const onChange = () => setRouteState(parse(window.location.hash));
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);

  const setRoute = useCallback((next: Route) => {
    // Preserva a busca (?tema=) e o cenário e a semente do link; troca só o nome da rota.
    const hash = hashWithRoute(window.location.hash, next);
    if (window.location.hash !== hash) window.location.hash = hash;
    setRouteState(next);
  }, []);

  return [route, setRoute];
}
