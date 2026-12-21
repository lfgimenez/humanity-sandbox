import { DECREE_CATALOG } from '../../engine/decrees';
import { SCORE_PILLAR_META, computeScenarioScore } from '../../engine/scoring';
import type {
  DecreeId,
  ScenarioConfig,
  ScorePillarKey,
  SimulationEvent,
  WorkerInitPayload,
  YearMetrics,
} from '../../engine/types';
import { applyDecreesAt, stepWithDecrees, type AppliedDecree, type DecreeStepClient } from '../components/scenarios/comparatorDecrees';
import { formatNum, formatSigned } from '../utils/format';

const PILLAR_KEYS = Object.keys(SCORE_PILLAR_META) as ScorePillarKey[];

/** Sementes do teste de robustez do efeito de um decreto: 1 a 10. */
export const DECREE_EFFECT_SEEDS: readonly number[] = Array.from({ length: 10 }, (_, i) => i + 1);
/** Diferença de Nota abaixo da qual a semente conta como empate. */
export const DECREE_EFFECT_TIE = 0.05;
/** Fatia das sementes, do lado da mediana, a partir da qual o efeito se mantém. */
export const DECREE_EFFECT_HOLDS_SHARE = 0.75;
/** Fatia das sementes, do lado da mediana, a partir da qual há tendência. */
export const DECREE_EFFECT_TREND_SHARE = 0.6;

/** O que o motor precisa para refazer a história: o cliente de decretos mais iniciar e encerrar o worker. */
export interface DecreeEffectClient extends DecreeStepClient {
  init(scenario: ScenarioConfig): Promise<WorkerInitPayload>;
  terminate(): void;
}

export interface DecreeHistory {
  metrics: YearMetrics[];
  events: SimulationEvent[];
}

export interface DecreePillarEffect {
  key: ScorePillarKey;
  labelPt: string;
  withScore: number;
  withoutScore: number;
  /** Com o decreto menos sem ele. Positivo: o decreto ajuda. */
  delta: number;
}

export interface DecreeEffect {
  seed: number;
  withScore: number;
  withoutScore: number;
  /** Com o decreto menos sem ele, na Nota do cenário. */
  delta: number;
  pillars: DecreePillarEffect[];
}

export interface DecreeSeedsSummary {
  seeds: number;
  medianDelta: number;
  helps: number;
  hurts: number;
  ties: number;
  shareHelps: number;
  verdict: 'se mantém' | 'tendência' | 'depende da semente';
  text: string;
  effects: DecreeEffect[];
}

/** Um decreto aprovado, com o que foi medido dele. */
export interface DecreeEffectReport {
  index: number;
  year: number;
  decreeId: DecreeId;
  namePt: string;
  single: DecreeEffect | null;
  seeds: DecreeSeedsSummary | null;
}

const round2 = (v: number) => Math.round(v * 100) / 100;

export function decreeNamePt(id: DecreeId): string {
  return DECREE_CATALOG[id]?.namePt ?? id;
}

/** Os decretos sem o de posição `index`. Os outros seguem no mesmo ano e na mesma ordem. */
export function decreesWithout(decrees: readonly AppliedDecree[], index: number): AppliedDecree[] {
  return decrees.filter((_, i) => i !== index).map((d) => ({ ...d }));
}

/** Reformas manuais de política (fora dos decretos): a medida não as refaz. */
export function manualPatchCount(events: readonly SimulationEvent[]): number {
  return events.filter((e) => e.type === 'decree' && e.metadata?.manualPatch === true).length;
}

export function manualPatchNote(count: number): string | null {
  if (count <= 0) return null;
  return `Este histórico tem ${count} ${count === 1 ? 'reforma manual' : 'reformas manuais'} de política, feitas fora dos decretos. A medida não as refaz, então as duas rodadas partem sem elas.`;
}

/** Refaz a história no cliente: mesmo cenário, mesma semente, com os decretos dados, até `years` anos. */
export async function runDecreeHistory(
  client: DecreeEffectClient,
  scenario: ScenarioConfig,
  years: number,
  decrees: readonly AppliedDecree[]
): Promise<DecreeHistory> {
  const init = await client.init({ ...scenario, durationYears: years });
  const metrics = [...init.metrics];
  const events = [...init.events];
  events.push(...(await applyDecreesAt(client, init.year, decrees)));
  if (years > 0 && !init.civilizationEnded) {
    const delta = await stepWithDecrees(client, init.year, years, decrees);
    metrics.push(...delta.newMetrics);
    events.push(...delta.newEvents);
  }
  return { metrics, events };
}

/** Compara a história com todos os decretos e a sem um deles: Nota do cenário e cada pilar. */
export function compareDecreeHistories(seed: number, withAll: DecreeHistory, without: DecreeHistory): DecreeEffect {
  const a = computeScenarioScore(withAll.metrics, withAll.events);
  const b = computeScenarioScore(without.metrics, without.events);
  return {
    seed,
    withScore: round2(a.overall),
    withoutScore: round2(b.overall),
    delta: round2(a.overall - b.overall),
    pillars: PILLAR_KEYS.map((key) => {
      const withScore = a.pillars.find((p) => p.key === key)?.score ?? 0;
      const withoutScore = b.pillars.find((p) => p.key === key)?.score ?? 0;
      return {
        key,
        labelPt: SCORE_PILLAR_META[key].labelPt,
        withScore: round2(withScore),
        withoutScore: round2(withoutScore),
        delta: round2(withScore - withoutScore),
      };
    }),
  };
}

/** Resume as sementes: mediana da diferença e fatia das sementes em que o decreto ajuda. */
export function summarizeDecreeSeeds(effects: readonly DecreeEffect[], years: number, decreeName: string): DecreeSeedsSummary {
  const n = effects.length;
  const sorted = effects.map((e) => e.delta).sort((x, y) => x - y);
  const medianDelta = n > 0 ? round2((sorted[Math.floor((n - 1) / 2)]! + sorted[Math.ceil((n - 1) / 2)]!) / 2) : 0;
  const helps = effects.filter((e) => e.delta > DECREE_EFFECT_TIE).length;
  const hurts = effects.filter((e) => e.delta < -DECREE_EFFECT_TIE).length;
  const ties = n - helps - hurts;
  const shareHelps = n > 0 ? helps / n : 0;
  const side = medianDelta >= 0 ? helps : hurts;
  const share = n > 0 ? side / n : 0;
  const decisive = Math.abs(medianDelta) > DECREE_EFFECT_TIE;
  const verdict: DecreeSeedsSummary['verdict'] =
    decisive && share >= DECREE_EFFECT_HOLDS_SHARE
      ? 'se mantém'
      : decisive && share >= DECREE_EFFECT_TREND_SHARE
        ? 'tendência'
        : 'depende da semente';
  const direction = medianDelta >= 0 ? 'melhora' : 'piora';
  const head = `Em ${n} sementes de ${years} anos, "${decreeName}" melhora a Nota em ${helps} (${Math.round(shareHelps * 100)}%) e piora em ${hurts}${ties > 0 ? `, com ${ties} ${ties === 1 ? 'empate' : 'empates'}` : ''}. Mediana da diferença (com − sem): ${formatSigned(medianDelta, 2)}.`;
  const tail =
    verdict === 'se mantém'
      ? ` O efeito se mantém: o decreto ${direction} a Nota na maior parte das sementes.`
      : verdict === 'tendência'
        ? ` Há uma tendência de o decreto ${direction === 'melhora' ? 'melhorar' : 'piorar'} a Nota, mas ela não vale para toda semente.`
        : ' O efeito depende da semente: não dá para afirmar que o decreto ajuda ou atrapalha.';
  return { seeds: n, medianDelta, helps, hurts, ties, shareHelps, verdict, text: head + tail, effects: [...effects] };
}

export class DecreeAbortError extends Error {
  constructor() {
    super('Medida cancelada pelo usuário.');
    this.name = 'AbortError';
  }
}

function raceAbort<T>(task: Promise<T>, signal: AbortSignal | undefined, onAbort: () => void): Promise<T> {
  if (!signal) return task;
  return new Promise<T>((resolve, reject) => {
    const abort = () => {
      onAbort();
      reject(new DecreeAbortError());
    };
    if (signal.aborted) return abort();
    signal.addEventListener('abort', abort, { once: true });
    task.then(
      (v) => {
        signal.removeEventListener('abort', abort);
        resolve(v);
      },
      (e) => {
        signal.removeEventListener('abort', abort);
        reject(e);
      }
    );
  });
}

export interface MeasureOptions {
  createClient: () => DecreeEffectClient;
  scenario: ScenarioConfig;
  /** Todos os decretos aprovados, na ordem. */
  decrees: readonly AppliedDecree[];
  /** Posição, em `decrees`, do decreto a medir. */
  index: number;
  years: number;
  signal?: AbortSignal;
}

/** Uma semente: roda com todos os decretos e sem o escolhido, nos dois lados em paralelo. */
export async function measureDecreeOnSeed(opts: MeasureOptions & { seed: number }): Promise<DecreeEffect> {
  const { createClient, scenario, decrees, index, years, signal, seed } = opts;
  if (signal?.aborted) throw new DecreeAbortError();
  const base = { ...scenario, seed };
  const clientWith = createClient();
  const clientWithout = createClient();
  const stop = () => {
    clientWith.terminate();
    clientWithout.terminate();
  };
  try {
    const [withAll, without] = await raceAbort(
      Promise.all([
        runDecreeHistory(clientWith, base, years, decrees),
        runDecreeHistory(clientWithout, base, years, decreesWithout(decrees, index)),
      ]),
      signal,
      stop
    );
    return compareDecreeHistories(seed, withAll, without);
  } finally {
    stop();
  }
}

/** A semente do cenário, a mesma do relatório. */
export function measureDecreeEffect(opts: MeasureOptions): Promise<DecreeEffect> {
  return measureDecreeOnSeed({ ...opts, seed: opts.scenario.seed });
}

/** As sementes 1 a 10, uma depois da outra, com progresso. */
export async function measureDecreeAcrossSeeds(
  opts: MeasureOptions & {
    seeds?: readonly number[];
    onProgress?: (completed: number, total: number) => void;
  }
): Promise<DecreeSeedsSummary> {
  const seeds = opts.seeds ?? DECREE_EFFECT_SEEDS;
  const effects: DecreeEffect[] = [];
  opts.onProgress?.(0, seeds.length);
  for (const seed of seeds) {
    effects.push(await measureDecreeOnSeed({ ...opts, seed }));
    opts.onProgress?.(effects.length, seeds.length);
  }
  const target = opts.decrees[opts.index];
  return summarizeDecreeSeeds(effects, opts.years, target ? decreeNamePt(target.decreeId) : 'decreto');
}

/** Texto do efeito de uma semente, em uma frase. */
export function decreeEffectSentence(e: DecreeEffect): string {
  const side = e.delta > DECREE_EFFECT_TIE ? 'melhora' : e.delta < -DECREE_EFFECT_TIE ? 'piora' : 'não muda';
  return `Semente ${e.seed}: Nota ${formatNum(e.withScore, 2)} com o decreto e ${formatNum(e.withoutScore, 2)} sem ele (${formatSigned(e.delta, 2)}); o decreto ${side} a Nota.`;
}

/** R-U1: o efeito medido, para o relatório em Markdown. Vazio quando nada foi medido. */
export function decreeEffectMarkdown(reports: readonly DecreeEffectReport[] | null | undefined): string[] {
  const measured = (reports ?? []).filter((r) => r.single || r.seeds);
  if (measured.length === 0) return [];
  const lines = ['## Efeito medido dos decretos', ''];
  lines.push(
    '> Cada medida roda a mesma semente com todos os decretos e sem o escolhido. Diferença = com − sem; positiva quer dizer que o decreto ajuda.',
    ''
  );
  for (const r of measured) {
    lines.push(`### Ano ${r.year}: ${r.namePt}`);
    if (r.single) {
      lines.push(
        `- Semente ${r.single.seed}: Nota ${formatNum(r.single.withScore, 2)} com o decreto, ${formatNum(r.single.withoutScore, 2)} sem ele (${formatSigned(r.single.delta, 2)}).`
      );
      for (const p of r.single.pillars) {
        lines.push(`  - ${p.labelPt}: ${formatNum(p.withScore, 2)} com, ${formatNum(p.withoutScore, 2)} sem (${formatSigned(p.delta, 2)}).`);
      }
    }
    if (r.seeds) lines.push(`- Teste em ${r.seeds.seeds} sementes: ${r.seeds.text}`);
    lines.push('');
  }
  return lines;
}
