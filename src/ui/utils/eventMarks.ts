import type { SimulationEvent } from '../../engine/types';

export type MarkShape = 'triangle' | 'diamond' | 'circle' | 'square';
export type MarkTone = 'warn' | 'bad' | 'muted' | 'good' | 'accent';
export type MarkKind =
  | 'drought'
  | 'crisis'
  | 'pandemic'
  | 'boom'
  | 'regime'
  | 'end'
  | 'challenge'
  | 'election'
  | 'decree';

export interface MarkInfo {
  kind: MarkKind;
  shape: MarkShape;
  tone: MarkTone;
  /** Nome curto do tipo, em português. */
  labelPt: string;
}

const KIND_INFO: Record<MarkKind, MarkInfo> = {
  drought: { kind: 'drought', shape: 'triangle', tone: 'warn', labelPt: 'Seca' },
  crisis: { kind: 'crisis', shape: 'diamond', tone: 'bad', labelPt: 'Crise' },
  pandemic: { kind: 'pandemic', shape: 'circle', tone: 'muted', labelPt: 'Pandemia' },
  boom: { kind: 'boom', shape: 'circle', tone: 'good', labelPt: 'Avanço' },
  regime: { kind: 'regime', shape: 'square', tone: 'accent', labelPt: 'Mudança de regime' },
  end: { kind: 'end', shape: 'square', tone: 'bad', labelPt: 'Fim da civilização' },
  challenge: { kind: 'challenge', shape: 'diamond', tone: 'warn', labelPt: 'Desafio' },
  election: { kind: 'election', shape: 'circle', tone: 'accent', labelPt: 'Eleição' },
  decree: { kind: 'decree', shape: 'square', tone: 'good', labelPt: 'Decreto' },
};

/** P1-7: decreto aprovado por você (ou reforma manual) vira marca; sucessões e decretos recusados, não. */
function isUserDecree(e: SimulationEvent): boolean {
  if (e.type !== 'decree') return false;
  const meta = e.metadata ?? {};
  if (meta.refused === true) return false;
  return typeof meta.decreeId === 'string' || meta.manualPatch === true;
}

/** Classifica um evento para a linha do tempo. Devolve null para eventos que não viram marca. */
export function classifyEvent(e: SimulationEvent): MarkInfo | null {
  if (e.type === 'regime_change') return KIND_INFO.regime;
  if (e.type === 'civilization_end') return KIND_INFO.end;
  if (isUserDecree(e)) return KIND_INFO.decree;
  if (e.type !== 'global_event') return null;
  const kind = e.metadata?.eventType;
  switch (kind) {
    case 'drought':
      return KIND_INFO.drought;
    case 'pandemic':
      return KIND_INFO.pandemic;
    case 'economic_crisis':
    case 'natural_disaster':
    case 'internal_conflict':
      return KIND_INFO.crisis;
    case 'tech_boom':
    case 'medical_advance':
      return KIND_INFO.boom;
    default:
      return KIND_INFO.challenge;
  }
}

/**
 * Classifica um evento para a Crônica. Além das marcas da linha do tempo, a Crônica conta as eleições.
 * As eleições não viram marca na linha do tempo: em democracia elas são tantas que escondem o resto.
 */
export function classifyChronicleEvent(e: SimulationEvent): MarkInfo | null {
  if (e.type === 'election') return KIND_INFO.election;
  return classifyEvent(e);
}

export interface ElectionDetail {
  /** Parte dos votos do vencedor, em pontos percentuais inteiros. */
  voteShare: number | null;
  /** O governo que disputava a reeleição perdeu. */
  incumbentLost: boolean;
  candidates: number | null;
}

/** Lê o resultado de uma eleição dos metadados do evento. Devolve null se o evento não é eleição. */
export function electionDetail(e: SimulationEvent): ElectionDetail | null {
  if (e.type !== 'election') return null;
  const meta = e.metadata ?? {};
  return {
    voteShare: typeof meta.voteShare === 'number' && Number.isFinite(meta.voteShare) ? meta.voteShare : null,
    incumbentLost: meta.incumbentLost === true,
    candidates: typeof meta.candidates === 'number' && Number.isFinite(meta.candidates) ? meta.candidates : null,
  };
}

export interface TimelineMark {
  year: number;
  /** 0 a 100 */
  pct: number;
  info: MarkInfo;
  /** Eventos agrupados nesta marca (mais de um quando estão a poucos pixels). */
  events: SimulationEvent[];
  titlePt: string;
}

/**
 * Agrupa marcas por faixa de largura (D-06): eventos dentro de `binPct` do eixo viram uma marca só,
 * que usa a forma do evento mais grave. `minYear` serve para a linha do tempo de um trecho.
 */
export function buildTimelineMarks(
  events: SimulationEvent[],
  horizonYears: number,
  binPct = 1.2
): TimelineMark[] {
  if (horizonYears <= 0) return [];
  const severity: Record<MarkKind, number> = {
    end: 6,
    regime: 5,
    crisis: 4,
    pandemic: 3,
    drought: 2,
    challenge: 1,
    boom: 0,
    election: 0,
    decree: 5,
  };
  const classified: Array<{ e: SimulationEvent; info: MarkInfo }> = [];
  for (const e of events) {
    if (e.year <= 0) continue;
    const info = classifyEvent(e);
    if (info) classified.push({ e, info });
  }
  classified.sort((a, b) => a.e.year - b.e.year);

  const bins = new Map<number, Array<{ e: SimulationEvent; info: MarkInfo }>>();
  for (const c of classified) {
    const pct = Math.min(100, (c.e.year / horizonYears) * 100);
    const bin = Math.floor(pct / binPct);
    const list = bins.get(bin) ?? [];
    list.push(c);
    bins.set(bin, list);
  }

  const marks: TimelineMark[] = [];
  for (const [, list] of bins) {
    const top = list.reduce((a, b) => (severity[b.info.kind] > severity[a.info.kind] ? b : a));
    const first = list[0];
    const years = list.map((c) => c.e.year);
    const yearTxt =
      years[0] === years[years.length - 1] ? `Ano ${years[0]}` : `Anos ${years[0]} a ${years[years.length - 1]}`;
    const text =
      list.length === 1
        ? `${yearTxt}: ${top.e.descriptionPt}`
        : `${yearTxt}: ${list.length} eventos (${[...new Set(list.map((c) => c.info.labelPt))].join(', ')})`;
    marks.push({
      year: first.e.year,
      pct: Math.min(100, (first.e.year / horizonYears) * 100),
      info: top.info,
      events: list.map((c) => c.e),
      titlePt: text,
    });
  }
  return marks.sort((a, b) => a.year - b.year);
}

/** Faixas de regime ao longo do tempo, lidas do governo ativo em cada ano das métricas. */
export interface RegimeSpan {
  fromYear: number;
  toYear: number;
  governmentId: string;
}

export function buildRegimeSpans(
  metrics: ReadonlyArray<{ year: number; governmentId: string }>
): RegimeSpan[] {
  if (metrics.length === 0) return [];
  const spans: RegimeSpan[] = [];
  let start = metrics[0];
  let prev = metrics[0];
  for (const m of metrics) {
    if (m.governmentId !== start.governmentId) {
      spans.push({ fromYear: start.year, toYear: m.year, governmentId: start.governmentId });
      start = m;
    }
    prev = m;
  }
  spans.push({ fromYear: start.year, toYear: prev.year, governmentId: start.governmentId });
  return spans;
}

/** F-08: faixa de regime com a forma como o regime entrou (evento de troca de regime do motor). */
export interface AnnotatedRegimeSpan extends RegimeSpan {
  entry: { transitionType: string; violent: boolean; conflictYears: number } | null;
}

/**
 * Liga cada faixa ao evento `regime_change` que a abriu: mesmo regime de destino (`metadata.to`) e ano
 * a um de distância do início da faixa. A primeira faixa e as sem evento ficam com `entry: null`.
 */
export function annotateRegimeSpans(spans: RegimeSpan[], events: SimulationEvent[]): AnnotatedRegimeSpan[] {
  const changes = events.filter((e) => e.type === 'regime_change' && typeof e.metadata?.to === 'string');
  return spans.map((s, i) => {
    if (i === 0) return { ...s, entry: null };
    const ev = changes.find((e) => e.metadata!.to === s.governmentId && Math.abs(e.year - s.fromYear) <= 1);
    const meta = ev?.metadata;
    if (!ev || !meta || typeof meta.transitionType !== 'string') return { ...s, entry: null };
    return {
      ...s,
      entry: {
        transitionType: meta.transitionType,
        violent: meta.violent === true,
        conflictYears: typeof meta.conflictYears === 'number' ? meta.conflictYears : 0,
      },
    };
  });
}

/** Texto da faixa para dica e leitor de tela. */
export function regimeSpanTitle(name: string, s: AnnotatedRegimeSpan): string {
  const base = `${name}: anos ${s.fromYear} a ${s.toYear}`;
  if (!s.entry) return base;
  const how = s.entry.violent
    ? `violenta${s.entry.conflictYears > 0 ? `, ${s.entry.conflictYears} ${s.entry.conflictYears === 1 ? 'ano' : 'anos'} de conflito` : ''}`
    : 'pacífica';
  return `${base}. Entrou por ${s.entry.transitionType} (${how})`;
}
