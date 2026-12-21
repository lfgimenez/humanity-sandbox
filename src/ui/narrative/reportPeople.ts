import type { PersonStaticMeta, PersonYearSnapshot } from '../../engine/types';
import { DISTRICT_LABELS, RELIGION_LABEL_PT, formatSigned, formatUsdText } from '../utils/format';

/** Blocos sobre pessoas do relatório da simulação (R5 e R10). Funções puras sobre os retratos anuais. */

/** Idade adulta usada nas comparações de renda. */
export const ADULT_AGE = 18;
/** Grupo com menos adultos que isto em um dos anos fica fora da tabela (média instável). */
export const MIN_GROUP_SIZE = 5;
/** Mobilidade só é medida com ao menos tantos filhos observados. */
export const MIN_MOBILITY_SAMPLE = 8;

export interface IncomeGroupRow {
  label: string;
  /** Renda real média dos adultos do grupo no Ano 0 e no ano final. */
  startIncome: number;
  endIncome: number;
  /** Crescimento da renda real média, em %. */
  growthPct: number;
  startCount: number;
  endCount: number;
}

export interface MobilityResult {
  /** Filhos adultos, vivos no fim, com pai ou mãe adulto no quinto mais pobre do Ano 0. */
  sample: number;
  /** Desses, quantos chegaram à metade de cima da renda no ano final. */
  reachedUpperHalf: number;
  sharePct: number;
}

export interface WinnersLosers {
  startYear: number;
  endYear: number;
  quintiles: IncomeGroupRow[];
  districts: IncomeGroupRow[];
  religions: IncomeGroupRow[];
  sexes: IncomeGroupRow[];
  ethnicities: IncomeGroupRow[];
  /** null quando a amostra de filhos é pequena demais. */
  mobility: MobilityResult | null;
  mobilityNotePt: string;
}

function adults(snaps: readonly PersonYearSnapshot[]): PersonYearSnapshot[] {
  return snaps.filter((s) => s.alive && s.age >= ADULT_AGE);
}

function mean(values: readonly number[]): number {
  return values.length > 0 ? values.reduce((a, b) => a + b, 0) / values.length : 0;
}

function growth(start: number, end: number): number {
  return start > 0 ? Math.round(((end / start - 1) * 100) * 10) / 10 : 0;
}

/** Quintos de renda: cinco grupos de tamanho quase igual, do mais pobre ao mais rico. */
export function incomeQuintiles(list: readonly PersonYearSnapshot[]): PersonYearSnapshot[][] {
  const sorted = [...list].sort((a, b) => a.annualIncome - b.annualIncome || a.personId - b.personId);
  const groups: PersonYearSnapshot[][] = [[], [], [], [], []];
  sorted.forEach((s, i) => {
    groups[Math.min(4, Math.floor((i * 5) / Math.max(1, sorted.length)))]!.push(s);
  });
  return groups;
}

function groupRows(
  a0: readonly PersonYearSnapshot[],
  aN: readonly PersonYearSnapshot[],
  keyOf: (s: PersonYearSnapshot) => string | null,
  labelOf: (key: string) => string,
  deflator0: number,
  deflatorN: number
): IncomeGroupRow[] {
  const collect = (list: readonly PersonYearSnapshot[]) => {
    const m = new Map<string, number[]>();
    for (const s of list) {
      const k = keyOf(s);
      if (k === null) continue;
      const arr = m.get(k) ?? [];
      arr.push(s.annualIncome);
      m.set(k, arr);
    }
    return m;
  };
  const g0 = collect(a0);
  const gN = collect(aN);
  const rows: IncomeGroupRow[] = [];
  for (const [key, startList] of g0) {
    const endList = gN.get(key) ?? [];
    if (startList.length < MIN_GROUP_SIZE || endList.length < MIN_GROUP_SIZE) continue;
    const startIncome = mean(startList) / deflator0;
    const endIncome = mean(endList) / deflatorN;
    rows.push({
      label: labelOf(key),
      startIncome,
      endIncome,
      growthPct: growth(startIncome, endIncome),
      startCount: startList.length,
      endCount: endList.length,
    });
  }
  return rows.sort((a, b) => b.growthPct - a.growthPct || a.label.localeCompare(b.label));
}

const QUINTILE_LABELS = ['1º quinto (mais pobre)', '2º quinto', '3º quinto', '4º quinto', '5º quinto (mais rico)'];

/**
 * R5: quem ganhou e quem perdeu. Compara a renda real média dos adultos no Ano 0 e no ano final, por
 * quinto de renda, distrito, religião, sexo e etnia. São retratos do ano (não as mesmas pessoas).
 * A mobilidade segue os filhos: de pai ou mãe no quinto mais pobre do Ano 0 até a renda do filho no fim.
 */
export function winnersAndLosers(params: {
  snap0: readonly PersonYearSnapshot[];
  snapN: readonly PersonYearSnapshot[];
  meta: ReadonlyMap<number, PersonStaticMeta>;
  startYear: number;
  endYear: number;
  /** Índice de escassez de cada ano, para comparar renda real. */
  priceIndex0?: number;
  priceIndexN?: number;
}): WinnersLosers | null {
  const a0 = adults(params.snap0);
  const aN = adults(params.snapN);
  if (a0.length < MIN_GROUP_SIZE || aN.length < MIN_GROUP_SIZE) return null;
  const d0 = Math.max(0.5, params.priceIndex0 ?? 1);
  const dN = Math.max(0.5, params.priceIndexN ?? 1);

  const q0 = incomeQuintiles(a0);
  const qN = incomeQuintiles(aN);
  const quintiles: IncomeGroupRow[] = QUINTILE_LABELS.map((label, i) => {
    const startIncome = mean(q0[i]!.map((s) => s.annualIncome)) / d0;
    const endIncome = mean(qN[i]!.map((s) => s.annualIncome)) / dN;
    return {
      label,
      startIncome,
      endIncome,
      growthPct: growth(startIncome, endIncome),
      startCount: q0[i]!.length,
      endCount: qN[i]!.length,
    };
  });

  const metaOf = (s: PersonYearSnapshot) => params.meta.get(s.personId);
  const districts = groupRows(a0, aN, (s) => s.district, (k) => DISTRICT_LABELS[k as keyof typeof DISTRICT_LABELS] ?? k, d0, dN);
  const religions = groupRows(a0, aN, (s) => s.religion, (k) => RELIGION_LABEL_PT[k] ?? k, d0, dN);
  const sexes = groupRows(
    a0,
    aN,
    (s) => metaOf(s)?.sex ?? null,
    (k) => (k === 'F' || k === 'female' ? 'Mulheres' : k === 'M' || k === 'male' ? 'Homens' : k),
    d0,
    dN
  );
  const ethnicities = groupRows(a0, aN, (s) => metaOf(s)?.ethnicity ?? null, (k) => k, d0, dN);

  // Mobilidade: filhos adultos vivos no fim com pai ou mãe adulto no quinto mais pobre do Ano 0.
  const poorParents = new Set(q0[0]!.map((s) => s.personId));
  const parentsSeen = new Set(a0.map((s) => s.personId));
  const sortedN = [...aN].sort((a, b) => a.annualIncome - b.annualIncome || a.personId - b.personId);
  const rankN = new Map<number, number>();
  sortedN.forEach((s, i) => rankN.set(s.personId, i / Math.max(1, sortedN.length - 1)));
  let sample = 0;
  let reached = 0;
  for (const child of aN) {
    const parents = metaOf(child)?.parentIds ?? [];
    if (parents.length === 0 || !parents.some((id) => parentsSeen.has(id))) continue;
    if (parentsSeen.has(child.personId)) continue; // já era adulto no Ano 0: não é a geração seguinte
    if (!parents.some((id) => poorParents.has(id))) continue;
    sample += 1;
    if ((rankN.get(child.personId) ?? 0) >= 0.5) reached += 1;
  }
  const mobility =
    sample >= MIN_MOBILITY_SAMPLE
      ? { sample, reachedUpperHalf: reached, sharePct: Math.round((reached / sample) * 100) }
      : null;
  const mobilityNotePt = mobility
    ? `Dos ${sample} filhos adultos de pais do quinto mais pobre no Ano ${params.startYear}, ${reached} (${mobility.sharePct}%) chegaram à metade de cima da renda no Ano ${params.endYear}.`
    : `Mobilidade não medida: só ${sample} ${sample === 1 ? 'filho adulto' : 'filhos adultos'} de pais do quinto mais pobre do Ano ${params.startYear} estão vivos no fim (mínimo de ${MIN_MOBILITY_SAMPLE}).`;

  return {
    startYear: params.startYear,
    endYear: params.endYear,
    quintiles,
    districts,
    religions,
    sexes,
    ethnicities,
    mobility,
    mobilityNotePt,
  };
}

/** Frase-resumo: quem mais ganhou e quem menos ganhou entre os quintos. */
export function winnersSentence(w: WinnersLosers): string {
  const best = w.quintiles.reduce((a, b) => (b.growthPct > a.growthPct ? b : a));
  const worst = w.quintiles.reduce((a, b) => (b.growthPct < a.growthPct ? b : a));
  return `O ${best.label} teve a maior variação da renda real (${formatSigned(best.growthPct, 0)}%); o ${worst.label}, a menor (${formatSigned(worst.growthPct, 0)}%).`;
}

function rowsMarkdown(title: string, rows: readonly IncomeGroupRow[], startYear: number, endYear: number): string[] {
  if (rows.length === 0) return [];
  const lines = [`**${title}**`, '', `| Grupo | Ano ${startYear} | Ano ${endYear} | Variação |`, '|---|---:|---:|---:|'];
  for (const r of rows) {
    lines.push(`| ${r.label} | ${formatUsdText(r.startIncome)} | ${formatUsdText(r.endIncome)} | ${formatSigned(r.growthPct, 0)}% |`);
  }
  lines.push('');
  return lines;
}

export function winnersMarkdown(w: WinnersLosers | null): string[] {
  const lines = ['## Quem ganhou e quem perdeu'];
  if (!w) {
    lines.push('Os retratos do Ano 0 e do ano final não foram carregados ou têm adultos de menos.', '');
    return lines;
  }
  lines.push(
    `> Renda real média dos adultos (${ADULT_AGE} anos ou mais), descontado o índice de escassez. Cada ano é um retrato: os grupos não são as mesmas pessoas. Grupos com menos de ${MIN_GROUP_SIZE} adultos ficam de fora.`
  );
  lines.push(winnersSentence(w), '');
  lines.push(...rowsMarkdown('Por quinto de renda', w.quintiles, w.startYear, w.endYear));
  lines.push(...rowsMarkdown('Por distrito', w.districts, w.startYear, w.endYear));
  lines.push(...rowsMarkdown('Por religião', w.religions, w.startYear, w.endYear));
  lines.push(...rowsMarkdown('Por sexo', w.sexes, w.startYear, w.endYear));
  lines.push(...rowsMarkdown('Por etnia', w.ethnicities, w.startYear, w.endYear));
  lines.push(`**Mobilidade.** ${w.mobilityNotePt}`, '');
  return lines;
}

/** Variação em pontos de um número já em %, para uso na interface. */
export function formatGrowthPct(v: number): string {
  return `${formatSigned(v, 0)}%`;
}
