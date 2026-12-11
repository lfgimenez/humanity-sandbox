import type {
  PersonStaticMeta,
  PersonYearSnapshot,
  SimulationEvent,
  YearMetrics,
} from '../../engine/types';
import { DISTRICT_LABELS, INCOME_BRACKET_LABELS } from './format';

export type GroupDimension = 'religion' | 'ethnicity' | 'sex' | 'incomeBracket' | 'district';

export const GROUP_DIMENSION_LABELS: Record<GroupDimension, string> = {
  religion: 'Religião',
  ethnicity: 'Etnia',
  sex: 'Sexo',
  incomeBracket: 'Faixa de Renda',
  district: 'Distrito',
};

export interface AgePyramidBand {
  band: string;
  maleNeg: number;
  male: number;
  female: number;
  total: number;
}

export interface AgePyramidSummary {
  bands: AgePyramidBand[];
  livingCount: number;
  childrenPct: number;
  workingPct: number;
  elderlyPct: number;
  dependencyRatio: number;
}

const AGE_BAND_DEFS: Array<{ min: number; max: number; label: string }> = [
  { min: 0, max: 4, label: '0–4' },
  { min: 5, max: 9, label: '5–9' },
  { min: 10, max: 14, label: '10–14' },
  { min: 15, max: 19, label: '15–19' },
  { min: 20, max: 24, label: '20–24' },
  { min: 25, max: 29, label: '25–29' },
  { min: 30, max: 34, label: '30–34' },
  { min: 35, max: 39, label: '35–39' },
  { min: 40, max: 44, label: '40–44' },
  { min: 45, max: 49, label: '45–49' },
  { min: 50, max: 54, label: '50–54' },
  { min: 55, max: 59, label: '55–59' },
  { min: 60, max: 64, label: '60–64' },
  { min: 65, max: 69, label: '65–69' },
  { min: 70, max: 74, label: '70–74' },
  { min: 75, max: 79, label: '75–79' },
  { min: 80, max: 200, label: '80+' },
];

export function buildAgePyramidData(
  snapshots: PersonYearSnapshot[],
  metaMap: Map<number, PersonStaticMeta>
): AgePyramidSummary {
  const counts = AGE_BAND_DEFS.map((b) => ({
    band: b.label,
    male: 0,
    female: 0,
  }));

  let livingCount = 0;
  let children = 0;
  let working = 0;
  let elderly = 0;

  for (const s of snapshots) {
    if (!s.alive) continue;
    const meta = metaMap.get(s.personId);
    const sex = meta?.sex ?? 'M';
    livingCount += 1;

    if (s.age < 15) children += 1;
    else if (s.age < 65) working += 1;
    else elderly += 1;

    const bandIdx = Math.min(AGE_BAND_DEFS.length - 1, Math.max(0, Math.floor(s.age / 5)));
    if (sex === 'M') counts[bandIdx]!.male += 1;
    else counts[bandIdx]!.female += 1;
  }

  // Top-down order (80+ at top, 0-4 at base)
  const bands: AgePyramidBand[] = [...counts].reverse().map((c) => ({
    band: c.band,
    maleNeg: -c.male,
    male: c.male,
    female: c.female,
    total: c.male + c.female,
  }));

  const safeDiv = (a: number, b: number) => (b > 0 ? a / b : 0);
  return {
    bands,
    livingCount,
    childrenPct: Number((safeDiv(children, livingCount) * 100).toFixed(1)),
    workingPct: Number((safeDiv(working, livingCount) * 100).toFixed(1)),
    elderlyPct: Number((safeDiv(elderly, livingCount) * 100).toFixed(1)),
    dependencyRatio: Number(safeDiv(children + elderly, working).toFixed(2)),
  };
}

export interface ChartMilestone {
  year: number;
  color: string;
  label: string;
}

export type MilestoneFilterMode = 'none' | 'major' | 'all';

export function extractChartMilestones(
  events: SimulationEvent[],
  mode: MilestoneFilterMode = 'all'
): ChartMilestone[] {
  if (mode === 'none') return [];

  const priority = (t: SimulationEvent['type']): number => {
    if (t === 'regime_change') return 4;
    if (t === 'global_event') return 3;
    if (mode === 'major') return 0;
    if (t === 'election') return 2;
    if (t === 'decree') return 1;
    return 0;
  };

  const byYear = new Map<number, { prio: number; milestone: ChartMilestone }>();
  for (const ev of events) {
    const p = priority(ev.type);
    if (p === 0) continue;
    const prev = byYear.get(ev.year);
    if (prev && prev.prio >= p) continue;

    const milestone: ChartMilestone =
      ev.type === 'regime_change'
        ? { year: ev.year, color: '#ef4444', label: 'Regime' }
        : ev.type === 'global_event'
          ? { year: ev.year, color: '#a855f7', label: 'Evento' }
          : ev.type === 'election'
            ? { year: ev.year, color: '#0ea5e9', label: 'Eleição' }
            : { year: ev.year, color: '#10b981', label: 'Decreto' };

    byYear.set(ev.year, { prio: p, milestone });
  }

  return [...byYear.values()]
    .map((x) => x.milestone)
    .sort((a, b) => a.year - b.year)
    .slice(0, 18);
}

export interface GroupKeyOption {
  key: string;
  label: string;
}

export function extractGroupKeys(
  metrics: YearMetrics[],
  dimension: GroupDimension
): GroupKeyOption[] {
  switch (dimension) {
    case 'sex':
      return [
        { key: 'M', label: 'Masculino' },
        { key: 'F', label: 'Feminino' },
      ];
    case 'incomeBracket':
      return (['extreme', 'moderate', 'middle', 'high'] as const).map((k) => ({
        key: k,
        label: INCOME_BRACKET_LABELS[k],
      }));
    case 'district':
      return (['center', 'industrial', 'popular', 'upscale', 'agricultural'] as const).map((k) => ({
        key: k,
        label: DISTRICT_LABELS[k],
      }));
    case 'religion':
      return [
        { key: 'cristianismo', label: 'Cristianismo' },
        { key: 'islamismo', label: 'Islamismo' },
        { key: 'hinduísmo', label: 'Hinduísmo' },
        { key: 'budismo', label: 'Budismo' },
        { key: 'sem religião', label: 'Sem religião' },
        { key: 'outras', label: 'Outras' },
      ];
    case 'ethnicity': {
      const freq = new Map<string, number>();
      for (const m of metrics) {
        for (const [k, val] of Object.entries(m.groupHappiness.byEthnicity)) {
          if (val > 0) freq.set(k, (freq.get(k) ?? 0) + 1);
        }
      }
      const sorted = [...freq.entries()]
        .sort((a, b) => {
          if (a[0] === 'mista') return -1;
          if (b[0] === 'mista') return 1;
          return b[1] - a[1];
        })
        .slice(0, 8);
      return sorted.map(([k]) => ({
        key: k,
        label: k.charAt(0).toUpperCase() + k.slice(1),
      }));
    }
  }
}

export function getGroupValueFromMetrics(
  m: YearMetrics,
  dimension: GroupDimension,
  key: string
): number | null {
  let raw: number | undefined;
  if (dimension === 'religion') raw = m.groupHappiness.byReligion[key];
  else if (dimension === 'ethnicity') raw = m.groupHappiness.byEthnicity[key];
  else if (dimension === 'sex') raw = m.groupHappiness.bySex[key as 'M' | 'F'];
  else if (dimension === 'incomeBracket') {
    raw = m.groupHappiness.byIncomeBracket[key as keyof YearMetrics['groupHappiness']['byIncomeBracket']];
  } else {
    raw = m.groupHappiness.byDistrict[key as keyof YearMetrics['groupHappiness']['byDistrict']];
  }
  return raw !== undefined && raw > 0 ? Number(raw.toFixed(1)) : null;
}

/**
 * Counts living persons per group key in the currently viewed year snapshot
 * so group comparison tables can show sample size (n).
 */
export function countGroupSamples(
  snapshots: PersonYearSnapshot[],
  metaMap: Map<number, PersonStaticMeta>,
  dimension: GroupDimension
): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const s of snapshots) {
    if (!s.alive) continue;
    let key: string;
    if (dimension === 'religion') {
      key = s.religion;
    } else if (dimension === 'ethnicity') {
      key = metaMap.get(s.personId)?.ethnicity ?? 'outra';
    } else if (dimension === 'sex') {
      key = metaMap.get(s.personId)?.sex ?? 'M';
    } else if (dimension === 'district') {
      key = s.district;
    } else {
      if (s.age < 18) continue;
      if (s.annualIncome < 785) key = 'extreme';
      else if (s.annualIncome <= 2500) key = 'moderate';
      else if (s.annualIncome <= 25000) key = 'middle';
      else key = 'high';
    }
    counts[key] = (counts[key] ?? 0) + 1;
  }
  return counts;
}

/**
 * Converts positive raw counts into percentages rounded to 1 decimal place
 * whose sum is capped cleanly at <= 100.0 without floating-point overflow.
 */
export function normalizeSharesTo100(counts: readonly number[]): number[] {
  const total = counts.reduce((s, c) => s + Math.max(0, c), 0);
  if (total <= 0) return counts.map(() => 0);
  const raw = counts.map((c) => (Math.max(0, c) / total) * 100);
  const rounded = raw.map((v) => Number(v.toFixed(1)));
  const sum = Number(rounded.reduce((s, v) => s + v, 0).toFixed(1));
  if (sum !== 100) {
    let maxIdx = 0;
    for (let i = 1; i < rounded.length; i++) {
      if (rounded[i]! > rounded[maxIdx]!) maxIdx = i;
    }
    rounded[maxIdx] = Math.max(0, Number((rounded[maxIdx]! + (100 - sum)).toFixed(1)));
  }
  return rounded;
}
