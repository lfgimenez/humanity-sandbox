/**
 * S1: telas carregadas sob demanda. Cada publicação troca o nome dos arquivos, então uma aba aberta
 * antes dela pede um arquivo que não existe mais. Carregar tudo logo após a abertura evita a falha.
 */
export const LAZY_MODULES = {
  challenges: () => import('../components/scenarios/ChallengesModal'),
  comparator: () => import('../components/scenarios/ScenarioComparatorView'),
  ranking: () => import('../screens/compare/RankingScreen'),
  validation: () => import('../screens/compare/ValidationScreen'),
  sensitivity: () => import('../screens/compare/SensitivityScreen'),
};

/** Carrega as telas em segundo plano. Uma falha aqui não aparece: a tela tenta de novo ao abrir. */
export async function preloadLazyModules(
  loaders: ReadonlyArray<() => Promise<unknown>> = Object.values(LAZY_MODULES)
): Promise<void> {
  await Promise.allSettled(loaders.map((load) => load()));
}

const STALE_VERSION_PATTERNS = [
  /dynamically imported module/i,
  /importing a module script failed/i,
  /not a valid javascript mime type/i,
  /unable to preload css/i,
];

/** A mensagem é de um arquivo do app que não carregou (versão antiga na aba ou falta de rede)? */
export function isStaleVersionError(message: string | null | undefined): boolean {
  return !!message && STALE_VERSION_PATTERNS.some((p) => p.test(message));
}
