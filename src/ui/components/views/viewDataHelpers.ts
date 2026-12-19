import { classifyIncomeBracket } from '../../../engine/metrics';
import type {
  ActiveChallengeState,
  DistrictId,
  GlobalEventType,
  OpinionLeaderSummary,
  PersonStaticMeta,
  PersonYearSnapshot,
  Religion,
  ResidentialDistrictId,
  SimulationEvent,
} from '../../../engine/types';
import {
  computeIncomeColorContext,
  incomeBracketColors,
  personColor,
  type IncomeColorContext,
  type MapColorMode,
  RELIGION_COLORS_UI,
} from '../../utils/colors';
import { DISTRICT_LABELS } from '../../utils/format';
import { CHART } from '../../theme/chartColors';

export interface DistrictSummaryStats {
  id: DistrictId;
  namePt: string;
  pop: number;
  medianIncome: number;
  avgHappiness: number;
  avgHealth: number;
  unemploymentPct: number;
  dominantReligion: Religion | null;
  protestShare: number;
  mobilizeShare: number;
  segments: Array<{ key: string; label: string; count: number; pct: number; color: string }>;
}

export interface MigrationArc {
  from: ResidentialDistrictId;
  to: ResidentialDistrictId;
  count: number;
}

export interface HighlightedAgent {
  snap: PersonYearSnapshot;
  meta: PersonStaticMeta | undefined;
  isRuler: boolean;
  isSelected: boolean;
  isPinned: boolean;
  isLeader: boolean;
  color: string;
}

const RESIDENTIAL_IDS: ResidentialDistrictId[] = [
  'agricultural',
  'industrial',
  'center',
  'popular',
  'upscale',
];

export function computeDistrictSummaries(
  snapshots: readonly PersonYearSnapshot[],
  personsMetaMap: Map<number, PersonStaticMeta>,
  colorMode: MapColorMode,
  /** Legado: a paleta é sempre a acessível. Mantido por compatibilidade com tests/demographyPacoteC.test.ts. */
  _legacyColorblind: boolean,
  incomeContext: IncomeColorContext
): Record<DistrictId, DistrictSummaryStats> {
  const buckets: Record<DistrictId, PersonYearSnapshot[]> = {
    agricultural: [],
    industrial: [],
    center: [],
    popular: [],
    upscale: [],
    institutional: [],
  };

  for (const s of snapshots) {
    if (!s.alive) continue;
    buckets[s.district]?.push(s);
  }

  const out = {} as Record<DistrictId, DistrictSummaryStats>;
  const incColors = incomeBracketColors();
  const relColors = RELIGION_COLORS_UI;

  (Object.keys(buckets) as DistrictId[]).forEach((id) => {
    const list = buckets[id];
    const pop = list.length;
    if (pop === 0) {
      out[id] = {
        id,
        namePt: DISTRICT_LABELS[id],
        pop: 0,
        medianIncome: 0,
        avgHappiness: 0,
        avgHealth: 0,
        unemploymentPct: 0,
        dominantReligion: null,
        protestShare: 0,
        mobilizeShare: 0,
        segments: [{ key: 'empty', label: 'Sem moradores', count: 0, pct: 100, color: CHART.muted }],
      };
      return;
    }

    const adultIncomes: number[] = [];
    let sumHap = 0;
    let sumHealth = 0;
    let workforce = 0;
    let unemployed = 0;
    let protestCount = 0;
    let mobilizeCount = 0;
    const relCounts = new Map<Religion, number>();
    const segCounts = new Map<string, { label: string; count: number; color: string }>();

    for (const s of list) {
      if (s.age >= 18) adultIncomes.push(Math.max(0, s.annualIncome));
      sumHap += s.happiness;
      sumHealth += s.health;
      if (s.age >= 18 && s.age < 65) {
        workforce += 1;
        if (!s.employed) unemployed += 1;
      }
      if (s.challengeStance === 'protest') protestCount += 1;
      else if (s.challengeStance === 'mobilize') mobilizeCount += 1;
      relCounts.set(s.religion, (relCounts.get(s.religion) ?? 0) + 1);

      let segKey = 'other';
      let segLabel = 'Outros';
      let segColor = personColor(s, colorMode, personsMetaMap.get(s.personId), incomeContext);

      if (colorMode === 'income') {
        const b = classifyIncomeBracket(
          s.annualIncome,
          incomeContext.costIndex,
          incomeContext.adultMedianIncome,
          { homeless: s.homeless, hunger: s.hunger }
        );
        segKey = b;
        segLabel =
          b === 'extreme'
            ? 'Pobreza extrema'
            : b === 'moderate'
              ? 'Pobreza moderada'
              : b === 'middle'
                ? 'Renda média'
                : 'Renda alta';
        segColor = incColors[b];
      } else if (colorMode === 'religion') {
        segKey = s.religion;
        segLabel = s.religion;
        segColor = relColors[s.religion] ?? CHART.muted;
      } else if (colorMode === 'happiness' || colorMode === 'health') {
        const val = colorMode === 'happiness' ? s.happiness : s.health;
        if (val < 35) {
          segKey = 'low';
          segLabel = 'Baixo (<35)';
        } else if (val < 65) {
          segKey = 'mid';
          segLabel = 'Médio (35–65)';
        } else if (val < 85) {
          segKey = 'good';
          segLabel = 'Bom (65–85)';
        } else {
          segKey = 'high';
          segLabel = 'Alto (>85)';
        }
      } else if (colorMode === 'age') {
        if (s.age < 15) {
          segKey = '0-14';
          segLabel = '0–14 anos';
        } else if (s.age < 30) {
          segKey = '15-29';
          segLabel = '15–29 anos';
        } else if (s.age < 60) {
          segKey = '30-59';
          segLabel = '30–59 anos';
        } else {
          segKey = '60+';
          segLabel = '60+ anos';
        }
      } else if (colorMode === 'education') {
        const ed = Math.max(0, Math.min(5, Math.round(s.education)));
        segKey = `ed-${ed}`;
        segLabel = `Nível ${ed}`;
      } else {
        const eth = personsMetaMap.get(s.personId)?.ethnicity ?? 'Outra';
        segKey = eth;
        segLabel = eth;
      }

      const prev = segCounts.get(segKey) ?? { label: segLabel, count: 0, color: segColor };
      prev.count += 1;
      segCounts.set(segKey, prev);
    }

    adultIncomes.sort((a, b) => a - b);
    const medianIncome =
      adultIncomes.length === 0
        ? 0
        : adultIncomes[Math.floor(adultIncomes.length / 2)]!;

    let dominantReligion: Religion | null = null;
    let bestRel = -1;
    for (const [r, c] of relCounts.entries()) {
      if (c > bestRel) {
        bestRel = c;
        dominantReligion = r;
      }
    }

    const segments = [...segCounts.entries()]
      .sort((a, b) => b[1].count - a[1].count)
      .map(([key, v]) => ({
        key,
        label: v.label,
        count: v.count,
        pct: Math.round((v.count / pop) * 100),
        color: v.color,
      }));

    out[id] = {
      id,
      namePt: DISTRICT_LABELS[id],
      pop,
      medianIncome,
      avgHappiness: sumHap / pop,
      avgHealth: sumHealth / pop,
      unemploymentPct: workforce > 0 ? (unemployed / workforce) * 100 : 0,
      dominantReligion,
      protestShare: protestCount / pop,
      mobilizeShare: mobilizeCount / pop,
      segments,
    };
  });

  return out;
}

/**
 * Extracts inter-district migration arcs from recent events (last 15y up to viewYear),
 * falling back cleanly to employment commute/gravity flows if no recent migrations occurred.
 */
export function computeInterDistrictFlows(
  events: readonly SimulationEvent[],
  viewYear: number,
  summaries: Record<DistrictId, DistrictSummaryStats>
): MigrationArc[] {
  const minYear = Math.max(0, viewYear - 15);
  const counts = new Map<string, MigrationArc>();

  const labelEntries = Object.entries(DISTRICT_LABELS) as Array<[DistrictId, string]>;
  const matchDistrictInText = (text: string): DistrictId | null => {
    for (const [id, label] of labelEntries) {
      if (id !== 'institutional' && text.includes(label)) return id;
    }
    return null;
  };

  for (const e of events) {
    if (e.year > viewYear || e.year < minYear) continue;
    if (e.type !== 'migration') continue;
    let from: ResidentialDistrictId | null = null;
    let to: ResidentialDistrictId | null = e.district && e.district !== 'institutional' ? e.district : null;

    const metaFrom = e.metadata?.fromDistrict as ResidentialDistrictId | undefined;
    const metaTo = e.metadata?.toDistrict as ResidentialDistrictId | undefined;
    if (metaFrom && (metaFrom as DistrictId) !== 'institutional') from = metaFrom;
    if (metaTo && (metaTo as DistrictId) !== 'institutional') to = metaTo;

    if (!from || !to) {
      // Parse standard migration prose: "... mudou-se de X para Y ..."
      const parts = e.descriptionPt.split(' para ');
      if (parts.length >= 2) {
        const candFrom = matchDistrictInText(parts[0]!);
        const candTo = matchDistrictInText(parts[1]!);
        if (candFrom && candFrom !== 'institutional') from = candFrom;
        if (candTo && candTo !== 'institutional') to = candTo;
      }
    }

    if (from && to && from !== to) {
      const k = `${from}->${to}`;
      const existing = counts.get(k) ?? { from, to, count: 0 };
      existing.count += 1;
      counts.set(k, existing);
    }
  }

  if (counts.size > 0) {
    return [...counts.values()].sort((a, b) => b.count - a.count).slice(0, 8);
  }

  // Fallback subtle commute/gravity links based on active district sizes
  const fallback: MigrationArc[] = [];
  const pairs: Array<[ResidentialDistrictId, ResidentialDistrictId]> = [
    ['agricultural', 'popular'],
    ['popular', 'industrial'],
    ['popular', 'center'],
    ['industrial', 'center'],
    ['center', 'upscale'],
  ];
  for (const [a, b] of pairs) {
    const weight = Math.max(1, Math.round(Math.min(summaries[a].pop, summaries[b].pop) / 18));
    if (summaries[a].pop > 0 && summaries[b].pop > 0) {
      fallback.push({ from: a, to: b, count: weight });
    }
  }
  return fallback;
}

/**
 * Selects only meaningful story characters to surface as avatars (never 2,700 overlapping dots).
 */
export function selectHighlightedAgents(params: {
  snapshots: readonly PersonYearSnapshot[];
  personsMetaMap: Map<number, PersonStaticMeta>;
  selectedPersonId: number | null;
  pinnedIds: readonly number[];
  activeRulerPersonId: number | null;
  opinionLeaders: readonly OpinionLeaderSummary[];
  colorMode: MapColorMode;
  incomeContext: IncomeColorContext;
  maxAgents?: number;
}): HighlightedAgent[] {
  const {
    snapshots,
    personsMetaMap,
    selectedPersonId,
    pinnedIds,
    activeRulerPersonId,
    opinionLeaders,
    colorMode,
    incomeContext,
    maxAgents = 14,
  } = params;

  const pinnedSet = new Set(pinnedIds);
  const leaderSet = new Set(opinionLeaders.map((l) => l.personId));
  const picked = new Map<number, HighlightedAgent>();

  const addSnap = (snap: PersonYearSnapshot) => {
    if (picked.has(snap.personId)) return;
    picked.set(snap.personId, {
      snap,
      meta: personsMetaMap.get(snap.personId),
      isRuler: activeRulerPersonId !== null && snap.personId === activeRulerPersonId,
      isSelected: snap.personId === selectedPersonId,
      isPinned: pinnedSet.has(snap.personId),
      isLeader: leaderSet.has(snap.personId),
      color: personColor(snap, colorMode, personsMetaMap.get(snap.personId), incomeContext),
    });
  };

  for (const s of snapshots) {
    if (!s.alive) continue;
    if (
      s.personId === selectedPersonId ||
      s.personId === activeRulerPersonId ||
      pinnedSet.has(s.personId) ||
      leaderSet.has(s.personId)
    ) {
      addSnap(s);
    }
  }

  // Ensure at least 1 representative per populated residential district so diorama feels populated
  if (picked.size < maxAgents) {
    for (const d of RESIDENTIAL_IDS) {
      const hasInDistrict = [...picked.values()].some((a) => a.snap.district === d);
      if (hasInDistrict) continue;
      const rep = snapshots.find((s) => s.alive && s.district === d);
      if (rep) addSnap(rep);
    }
  }

  // If still small, fill deterministically up to min(maxAgents, living.length)
  if (picked.size < Math.min(8, maxAgents)) {
    for (const s of snapshots) {
      if (!s.alive) continue;
      addSnap(s);
      if (picked.size >= Math.min(8, maxAgents)) break;
    }
  }

  return [...picked.values()].slice(0, maxAgents);
}

export function getActiveAlertLabelPt(
  activeEventTypes: readonly GlobalEventType[],
  activeChallenges: readonly ActiveChallengeState[]
): { label: string; tone: 'amber' | 'rose' | 'sky' } | null {
  const chActive = activeChallenges.find((c) => c.phase === 'active' || c.phase === 'warning');
  if (chActive) {
    return {
      label:
        chActive.phase === 'warning'
          ? `Alerta: ${chActive.namePt} (Ano ${chActive.targetYear})`
          : `Desafio ativo: ${chActive.namePt} (${Math.round(chActive.collectiveProgress)}%)`,
      tone: chActive.type === 'longevity_boom' || chActive.type === 'money_rain' ? 'sky' : 'amber',
    };
  }
  if (activeEventTypes.includes('pandemic')) return { label: 'Pandemia ativa', tone: 'rose' };
  if (activeEventTypes.includes('drought')) return { label: 'Seca / Safra reduzida', tone: 'amber' };
  if (activeEventTypes.includes('economic_crisis')) return { label: 'Crise econômica', tone: 'rose' };
  if (activeEventTypes.includes('natural_disaster')) return { label: 'Desastre natural', tone: 'rose' };
  if (activeEventTypes.includes('tech_boom')) return { label: 'Boom tecnológico', tone: 'sky' };
  if (activeEventTypes.includes('medical_advance')) return { label: 'Avanço médico', tone: 'sky' };
  return null;
}

export { computeIncomeColorContext };
