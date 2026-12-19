import {
  BookOpen,
  Briefcase,
  ChevronLeft,
  ChevronRight,
  GitBranch,
  Heart,
  LocateFixed,
  MapPin,
  Pin,
  Search,
  Sparkles,
  User,
} from 'lucide-react';
import React, { useEffect, useMemo, useState } from 'react';
import {
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type {
  PersonStaticMeta,
  PersonYearSnapshot,
  SimulationEvent,
  YearMetrics,
} from '../../engine/types';
import {
  buildBioCacheKey,
  buildDiaryCacheKey,
  type NarrativeController,
} from '../hooks/useNarrative';
import type { SelectedPersonDetails } from '../hooks/useSimulation';
import { extractBiographyFacts, extractDiaryFacts } from '../narrative/factExtractor';
import { generateTemplateBiography, generateTemplateDiary } from '../narrative/templateNarrator';
import { DISTRICT_LABELS, EDUCATION_LABELS, MARITAL_LABELS, SECTOR_LABELS, TIE_CATEGORY_LABELS, formatNum, formatUsd } from '../utils/format';
import { Button } from '../primitives/Button';
import { CHART } from '../theme/chartColors';

interface PersonPanelProps {
  snapshots: PersonYearSnapshot[];
  personsMetaMap: Map<number, PersonStaticMeta>;
  selectedPersonId: number | null;
  selectedDetails: SelectedPersonDetails | null;
  pinnedIds: number[];
  followPersonId: number | null;
  viewYear: number;
  metrics: YearMetrics[];
  allEvents: SimulationEvent[];
  /** Último ano simulado. A fé privada só existe para esse ano. */
  latestYear: number;
  loadPrivateFaith?: (personId: number) => Promise<string | null>;
  activeGovernmentNamePt: string;
  activeEconomyNamePt: string;
  isPlaying: boolean;
  narrative: NarrativeController;
  onOpenNarrativeConfig: () => void;
  onSelectPerson: (id: number) => void;
  onTogglePin: (id: number) => void;
  onToggleFollow: (id: number) => void;
  onSeekYear: (year: number) => void;
}

export const PersonPanel: React.FC<PersonPanelProps> = ({
  snapshots,
  personsMetaMap,
  selectedPersonId,
  selectedDetails,
  pinnedIds,
  followPersonId,
  viewYear,
  metrics,
  allEvents,
  latestYear,
  loadPrivateFaith,
  activeGovernmentNamePt,
  activeEconomyNamePt,
  isPlaying,
  narrative,
  onOpenNarrativeConfig,
  onSelectPerson,
  onTogglePin,
  onToggleFollow,
  onSeekYear,
}) => {
  const [query, setQuery] = useState('');
  // M-19: fé privada lida do motor sob demanda. Vale para a pessoa e o ano em que foi lida.
  const [faith, setFaith] = useState<{ personId: number; year: number; value: string | null } | null>(null);
  const [faithLoading, setFaithLoading] = useState(false);

  const livingList = useMemo(() => {
    const q = query.trim().toLowerCase();
    return snapshots
      .filter((s) => s.alive)
      .filter((s) => {
        if (!q) return true;
        const meta = personsMetaMap.get(s.personId);
        return (
          meta?.name.toLowerCase().includes(q) ||
          meta?.country.toLowerCase().includes(q) ||
          DISTRICT_LABELS[s.district].toLowerCase().includes(q)
        );
      })
      .slice(0, 40);
  }, [snapshots, personsMetaMap, query]);

  const currentSnap = useMemo(() => {
    if (selectedPersonId === null) return null;
    const fromYear = snapshots.find((s) => s.personId === selectedPersonId);
    if (fromYear) return fromYear;
    if (selectedDetails && selectedDetails.snapshots.length > 0) {
      return selectedDetails.snapshots[selectedDetails.snapshots.length - 1] ?? null;
    }
    return null;
  }, [snapshots, selectedPersonId, selectedDetails]);

  const meta = selectedPersonId !== null ? personsMetaMap.get(selectedPersonId) ?? selectedDetails?.meta ?? null : null;
  const relations = selectedDetails?.relations ?? null;
  const isPinned = selectedPersonId !== null && pinnedIds.includes(selectedPersonId);
  const isFollowing = selectedPersonId !== null && followPersonId === selectedPersonId;

  // Build horizontal life timeline milestones
  const timelineMilestones = useMemo(() => {
    if (!meta) return [];
    const items: Array<{ year: number; label: string; kind: string }> = [
      { year: Math.max(0, meta.birthYear), label: meta.birthYear <= 0 ? `Início (${-meta.birthYear}a)` : 'Nascimento', kind: 'birth' },
    ];
    if (selectedDetails) {
      for (const ev of selectedDetails.events) {
        let short = ev.type === 'marriage'
          ? 'União'
          : ev.type === 'divorce'
            ? 'Divórcio'
            : ev.type === 'birth'
              ? 'Filho(a)'
              : ev.type === 'job_change'
                ? 'Trabalho'
                : ev.type === 'conversion'
                  ? 'Fé'
                  : ev.type === 'migration'
                    ? 'Mudança'
                    : ev.type === 'death'
                      ? 'Óbito'
                      : 'Marco';
        if (ev.type === 'birth' && ev.personId === meta.id) short = 'Nasceu';
        items.push({ year: ev.year, label: short, kind: ev.type });
      }
    }
    return items.sort((a, b) => a.year - b.year);
  }, [meta, selectedDetails]);

  const chartSeries = useMemo(() => {
    if (!selectedDetails) return [];
    return selectedDetails.snapshots.map((s) => ({
      year: s.year,
      saude: Math.round(s.health),
      felicidade: Math.round(s.happiness),
      renda: Math.round(s.annualIncome),
      patrimonio: Math.round(s.wealth),
    }));
  }, [selectedDetails]);

  const personYears = useMemo(() => {
    if (!selectedDetails) return [];
    return selectedDetails.snapshots.map((s) => s.year);
  }, [selectedDetails]);

  const minDiaryYear = personYears.length > 0 ? personYears[0] : viewYear;
  const maxDiaryYear = personYears.length > 0 ? personYears[personYears.length - 1] : viewYear;
  const effectiveDiaryYear = Math.max(minDiaryYear, Math.min(maxDiaryYear, viewYear));

  const diaryFacts = useMemo(() => {
    if (!meta || !selectedDetails || selectedDetails.personId !== meta.id) return null;
    return extractDiaryFacts({
      meta,
      snapshots: selectedDetails.snapshots,
      personEvents: selectedDetails.events,
      allEvents,
      metrics,
      relations,
      personsMetaMap,
      year: effectiveDiaryYear,
      governmentNamePt: activeGovernmentNamePt,
      economyNamePt: activeEconomyNamePt,
    });
  }, [
    meta,
    selectedDetails,
    allEvents,
    metrics,
    relations,
    personsMetaMap,
    effectiveDiaryYear,
    activeGovernmentNamePt,
    activeEconomyNamePt,
  ]);

  const diaryCacheKey = diaryFacts
    ? buildDiaryCacheKey(narrative.runKey, diaryFacts.personId, diaryFacts.year)
    : '';
  const cachedDiary = diaryCacheKey ? narrative.diaryCache[diaryCacheKey] : undefined;
  const diaryFallbackText = useMemo(
    () => (diaryFacts ? generateTemplateDiary(diaryFacts) : ''),
    [diaryFacts]
  );
  const displayedDiary =
    cachedDiary ?? (diaryFallbackText ? { text: diaryFallbackText, source: 'template' as const } : null);
  const isLoadingDiary = Boolean(diaryCacheKey && narrative.loadingDiaryKey === diaryCacheKey);

  // Optional auto-generation via Gemini when inspecting a pinned character (only while paused)
  useEffect(() => {
    if (!diaryFacts || !isPinned || !narrative.autoGeminiForPinned || !narrative.hasApiKey || isPlaying) {
      return;
    }
    if (cachedDiary?.source === 'gemini' && cachedDiary.model === narrative.model) {
      return;
    }
    void narrative.requestDiary(diaryFacts, { preferGemini: true });
  }, [
    diaryFacts,
    isPinned,
    narrative.autoGeminiForPinned,
    narrative.hasApiKey,
    narrative.model,
    narrative.requestDiary,
    isPlaying,
    cachedDiary,
  ]);

  const bioFacts = useMemo(() => {
    if (!meta || !selectedDetails || selectedDetails.personId !== meta.id) return null;
    return extractBiographyFacts({
      meta,
      snapshots: selectedDetails.snapshots,
      personEvents: selectedDetails.events,
      relations,
      personsMetaMap,
      metrics,
      fallbackGovernmentNamePt: activeGovernmentNamePt,
    });
  }, [meta, selectedDetails, relations, personsMetaMap, metrics, activeGovernmentNamePt]);

  const bioCacheKey = bioFacts ? buildBioCacheKey(narrative.runKey, bioFacts.personId) : '';
  const cachedBio = bioCacheKey ? narrative.bioCache[bioCacheKey] : undefined;
  const bioFallbackText = useMemo(
    () => (bioFacts ? generateTemplateBiography(bioFacts) : ''),
    [bioFacts]
  );
  const displayedBio =
    cachedBio ?? (bioFallbackText ? { text: bioFallbackText, source: 'template' as const } : null);
  const isLoadingBio = Boolean(bioCacheKey && narrative.loadingBioKey === bioCacheKey);

  return (
    <div className="flex h-full flex-col gap-3 overflow-y-auto p-3 text-[13px]">
      {/* Pinned & Quick Search */}
      <div className="space-y-2 rounded-lg border border-border bg-raised p-2.5">
        <div className="flex items-center gap-1.5">
          <Search className="h-3.5 w-3.5 text-muted" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar habitante por nome, país ou distrito..."
            aria-label="Buscar habitante por nome, país ou distrito"
            className="w-full bg-transparent text-[13px] text-ink placeholder:text-muted focus:outline-none"
          />
        </div>

        {pinnedIds.length > 0 && (
          <div className="flex flex-wrap items-center gap-1 pt-1">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-warn">
              Acompanhados:
            </span>
            {pinnedIds.map((id) => {
              const m = personsMetaMap.get(id);
              const active = id === selectedPersonId;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => onSelectPerson(id)}
                  className={`rounded-full px-2 py-0.5 text-[13px] font-medium transition ${
                    active
                      ? 'bg-accent text-on-accent'
                      : 'bg-surface text-muted ring-1 ring-border hover:bg-raised'
                  }`}
                >
                  {m?.firstName ?? `#${id}`}
                </button>
              );
            })}
          </div>
        )}

        {query.trim().length > 0 && (
          <div className="max-h-32 space-y-1 overflow-y-auto pt-1">
            {livingList.map((s) => {
              const m = personsMetaMap.get(s.personId);
              return (
                <button
                  key={s.personId}
                  type="button"
                  aria-label={`Selecionar ${m?.name ?? `Pessoa #${s.personId}`}, ${s.age} anos, distrito ${DISTRICT_LABELS[s.district]}`}
                  onClick={() => {
                    onSelectPerson(s.personId);
                    setQuery('');
                  }}
                  className="flex w-full items-center justify-between rounded px-2 py-1 text-left hover:bg-border/70"
                >
                  <span className="font-medium text-ink">
                    {m?.name ?? `#${s.personId}`} ({s.age}a)
                  </span>
                  <span className="text-[13px] text-muted">{DISTRICT_LABELS[s.district]}</span>
                </button>
              );
            })}
            {livingList.length === 0 && (
              <div className="px-2 py-1 text-muted">Nenhum habitante encontrado.</div>
            )}
          </div>
        )}
      </div>

      {/* Selected Character Detail */}
      {meta && currentSnap ? (
        <>
          {/* Header */}
          <div className="rounded-lg border border-border bg-surface p-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="flex items-center gap-2">
                  <User className="h-4 w-4 text-accent" />
                  <h2 className="text-sm font-bold text-ink">{meta.name}</h2>
                  {!currentSnap.alive && (
                    <span className="rounded bg-bad/20 px-1.5 py-0.5 text-[13px] font-semibold text-bad">
                      Falecido(a)
                    </span>
                  )}
                </div>
                <p className="mt-0.5 text-[13px] text-muted">
                  {currentSnap.age} anos ({meta.sex}) · {meta.country} · {meta.ethnicity}
                </p>
              </div>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => onTogglePin(meta.id)}
                  className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[13px] font-medium transition ${
                    isPinned
                      ? 'border-warn bg-warn/15 text-warn'
                      : 'border-border text-muted hover:bg-raised'
                  }`}
                >
                  <Pin className="h-3 w-3" />
                  {isPinned ? 'Acompanhando' : 'Acompanhar'}
                </button>
                <button
                  type="button"
                  onClick={() => onToggleFollow(meta.id)}
                  className={`rounded-md border p-1 transition ${
                    isFollowing
                      ? 'border-accent bg-accent/15 text-accent'
                      : 'border-border text-muted hover:bg-raised'
                  }`}
                  title="Seguir câmera no mapa"
                >
                  <LocateFixed className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            <div className="mt-2.5 grid grid-cols-2 gap-1.5 text-[13px] text-muted">
              <div className="flex items-center gap-1">
                <MapPin className="h-3 w-3 text-muted" />
                <span>
                  {currentSnap.alive ? '' : 'Último distrito: '}
                  {DISTRICT_LABELS[currentSnap.district]}
                  {currentSnap.alive && currentSnap.homeless ? ' (sem-teto)' : ''}
                </span>
              </div>
              {currentSnap.alive ? (
                <div className="flex items-center gap-1">
                  <Briefcase className="h-3 w-3 text-muted" />
                  <span>{SECTOR_LABELS[currentSnap.sector]}</span>
                </div>
              ) : (
                <div className="flex items-center gap-1 text-bad">
                  <Briefcase className="h-3 w-3" />
                  <span>Registro histórico (óbito aos {currentSnap.age} anos)</span>
                </div>
              )}
              <div className="flex items-center gap-1">
                <Sparkles className="h-3 w-3 text-muted" />
                <span>
                  {currentSnap.religion} ({Math.round(currentSnap.religiosity * 100)}%)
                </span>
              </div>
              {currentSnap.alive && loadPrivateFaith && selectedPersonId !== null && (
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  {faith && faith.personId === selectedPersonId && faith.year === latestYear ? (
                    <span className="text-muted">
                      {faith.value && faith.value !== currentSnap.religion
                        ? `Fé privada: ${faith.value}. Em público: ${currentSnap.religion}.`
                        : 'Sem fé privada diferente da pública.'}
                    </span>
                  ) : (
                    <Button
                      variant="ghost"
                      className="px-1! text-[12px]"
                      disabled={isPlaying || faithLoading || viewYear !== latestYear}
                      title={
                        isPlaying || viewYear !== latestYear
                          ? 'Pause no último ano simulado para ler a fé privada.'
                          : 'Lê no motor a fé que a pessoa guarda em privado.'
                      }
                      onClick={() => {
                        const id = selectedPersonId;
                        setFaithLoading(true);
                        void loadPrivateFaith(id)
                          .then((value) => setFaith({ personId: id, year: latestYear, value }))
                          .finally(() => setFaithLoading(false));
                      }}
                    >
                      {faithLoading ? 'Lendo…' : 'Ver fé privada'}
                    </Button>
                  )}
                </div>
              )}
              <div className="flex items-center gap-1">
                <Heart className="h-3 w-3 text-muted" />
                <span>{MARITAL_LABELS[currentSnap.maritalStatus]}</span>
              </div>
            </div>

            {!currentSnap.alive && (
              <div className="mt-2 rounded-md border border-bad/30 bg-bad/10 px-2.5 py-1.5 text-[13px] text-bad">
                {(() => {
                  const deathEv = selectedDetails?.events.find((ev) => ev.type === 'death');
                  return deathEv
                    ? `Falecido(a) no Ano ${deathEv.year} · ${deathEv.descriptionPt}`
                    : `Falecido(a) no Ano ${currentSnap.year} aos ${currentSnap.age} anos.`;
                })()}
              </div>
            )}

            {meta.originalBio && (
              <p className="mt-2 rounded bg-raised px-2 py-1.5 text-[13px] italic text-muted">
                "{meta.originalBio}"
              </p>
            )}

            {/* Indicators */}
            {!currentSnap.alive && (
              <div className="mt-2.5 text-[11px] font-semibold uppercase tracking-wider text-muted">
                Indicadores no último ano de vida (Ano {currentSnap.year})
              </div>
            )}
            <div className="mt-2 grid grid-cols-2 gap-2 tabular-nums">
              <StatBar label="Saúde" value={currentSnap.health} max={100} color="bg-good" />
              <StatBar
                label="Felicidade"
                value={currentSnap.happiness}
                max={100}
                color="bg-accent"
              />
              <StatBar label="Estresse" value={currentSnap.stress} max={100} color="bg-warn" />
              <StatBar
                label="Fome"
                value={currentSnap.hunger * 100}
                max={100}
                color="bg-bad"
              />
            </div>

            <div className="mt-2.5 grid grid-cols-3 gap-2 border-t border-border pt-2 text-[13px] tabular-nums">
              <div>
                <div className="text-muted">Renda anual</div>
                <div className="font-semibold text-ink">
                  {formatUsd(currentSnap.annualIncome)}
                </div>
              </div>
              <div>
                <div className="text-muted">Patrimônio</div>
                <div className="font-semibold text-ink">
                  {formatUsd(currentSnap.wealth)}
                </div>
              </div>
              <div>
                <div className="text-muted">Escolaridade</div>
                <div className="font-semibold text-ink">
                  {EDUCATION_LABELS[Math.round(currentSnap.education)] ?? currentSnap.education}
                </div>
              </div>
            </div>

            {/* 5 Values Axes */}
            <div className="mt-2.5 border-t border-border pt-2">
              <div className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-muted">
                Eixos de valores (-1 a +1)
              </div>
              <div className="grid grid-cols-5 gap-1 text-center tabular-nums text-[13px]">
                <ValueChip label="Autor." v={currentSnap.values.authority} />
                <ValueChip label="Trad." v={currentSnap.values.tradition} />
                <ValueChip label="Colet." v={currentSnap.values.collectivism} />
                <ValueChip label="Nac." v={currentSnap.values.nationalism} />
                <ValueChip label="Prag." v={currentSnap.values.pragmatism} />
              </div>
            </div>
          </div>

          {/* Horizontal Life Timeline */}
          <div className="rounded-lg border border-border bg-surface p-2.5">
            <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted">
              Linha do tempo da vida
            </div>
            <div className="flex items-center gap-2 overflow-x-auto pb-1">
              {timelineMilestones.map((m, idx) => (
                <button
                  key={`${m.year}-${m.kind}-${idx}`}
                  type="button"
                  onClick={() => onSeekYear(m.year)}
                  className={`shrink-0 rounded-md border px-2 py-1 text-left transition ${
                    m.year === viewYear
                      ? 'border-accent bg-accent/15 text-accent'
                      : 'border-border bg-raised text-ink hover:bg-raised'
                  }`}
                >
                  <div className="text-[13px] font-bold tabular-nums">Ano {m.year}</div>
                  <div className="text-[13px]">{m.label}</div>
                </button>
              ))}
            </div>
          </div>

          {/* Mini-charts over the years */}
          {chartSeries.length > 1 && (
            <div className="grid grid-cols-1 gap-2 rounded-lg border border-border bg-surface p-2.5">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-muted">
                Trajetória individual (Saúde, Felicidade & Renda)
              </div>
              <div className="h-28 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={chartSeries} margin={{ top: 4, right: 8, left: -24, bottom: 0 }}>
                    <XAxis dataKey="year" tick={{ fontSize: 10 }} />
                    <YAxis domain={[0, 100]} tick={{ fontSize: 10 }} />
                    <Tooltip
                      contentStyle={{
                        fontSize: '11px',
                        backgroundColor: CHART.surface,
                        borderColor: CHART.border,
                        color: CHART.ink,
                      }}
                    />
                    <ReferenceLine x={viewYear} stroke={CHART.now} strokeDasharray="3 3" />
                    <Line type="monotone" dataKey="saude" name="Saúde" stroke={CHART.green} dot={false} strokeWidth={1.8} />
                    <Line type="monotone" dataKey="felicidade" name="Felicidade" stroke={CHART.blue} dot={false} strokeWidth={1.8} />
                  </LineChart>
                </ResponsiveContainer>
              </div>

              <div className="h-24 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={chartSeries} margin={{ top: 4, right: 8, left: -12, bottom: 0 }}>
                    <XAxis dataKey="year" tick={{ fontSize: 10 }} />
                    <YAxis tick={{ fontSize: 10 }} />
                    <Tooltip
                      contentStyle={{
                        fontSize: '11px',
                        backgroundColor: CHART.surface,
                        borderColor: CHART.border,
                        color: CHART.ink,
                      }}
                    />
                    <ReferenceLine x={viewYear} stroke={CHART.now} strokeDasharray="3 3" />
                    <Line type="monotone" dataKey="renda" name="Renda (US$)" stroke={CHART.orange} dot={false} strokeWidth={1.8} />
                    <Line type="monotone" dataKey="patrimonio" name="Patrimônio (US$)" stroke={CHART.pink} dot={false} strokeWidth={1.5} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}

          {/* Annual Diary (Section 9) */}
          {diaryFacts && displayedDiary && (
            <div className="space-y-2 rounded-lg border border-border bg-surface p-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <BookOpen className="h-3.5 w-3.5 text-accent" />
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-muted">
                    Diário Anual · Ano {diaryFacts.year}
                  </span>
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[13px] font-semibold ${
                      displayedDiary.source === 'gemini'
                        ? 'bg-good/15 text-good'
                        : 'bg-border text-muted'
                    }`}
                  >
                    {displayedDiary.source === 'gemini' ? 'Gemini' : 'Template'}
                  </span>
                </div>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={diaryFacts.year <= minDiaryYear}
                    onClick={() => onSeekYear(diaryFacts.year - 1)}
                    aria-label="Ano anterior do diário"
                    className="rounded border border-border p-0.5 text-muted hover:bg-raised disabled:opacity-35"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={diaryFacts.year >= maxDiaryYear}
                    onClick={() => onSeekYear(diaryFacts.year + 1)}
                    aria-label="Próximo ano do diário"
                    className="rounded border border-border p-0.5 text-muted hover:bg-raised disabled:opacity-35"
                  >
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              <p className="rounded-md bg-raised p-2 text-[13px] leading-relaxed text-ink">
                {displayedDiary.text}
              </p>

              {displayedDiary.fallbackReason && (
                <p className="text-[13px] text-warn">
                  {displayedDiary.fallbackReason}
                </p>
              )}

              <div className="flex items-center justify-between gap-2">
                {!isPinned && (
                  <span className="text-[13px] text-muted">
                    Dica: clique em "Acompanhar" para fixar e acompanhar os diários.
                  </span>
                )}
                {narrative.hasApiKey ? (
                  <button
                    type="button"
                    disabled={isLoadingDiary}
                    onClick={() =>
                      void narrative.requestDiary(diaryFacts, {
                        preferGemini: true,
                        forceRefresh: true,
                      })
                    }
                    className="ml-auto inline-flex items-center gap-1 rounded border border-accent/40 bg-accent/10 px-2 py-0.5 text-[13px] font-semibold text-accent transition hover:bg-accent/20 disabled:opacity-50"
                  >
                    <Sparkles className="h-3 w-3" />
                    {isLoadingDiary
                      ? 'Gerando...'
                      : displayedDiary.source === 'gemini'
                        ? 'Regenerar Gemini'
                        : 'Narrar com Gemini'}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={onOpenNarrativeConfig}
                    className="ml-auto text-[13px] font-medium text-accent hover:underline"
                  >
                    Ativar Gemini (opcional)
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Posthumous Final Biography */}
          {bioFacts && displayedBio && (
            <div className="space-y-2 rounded-lg border border-bad/30 bg-bad/5 p-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-bad">
                  Biografia Final · Ano {bioFacts.deathYear}
                </span>
                {narrative.hasApiKey && (
                  <button
                    type="button"
                    disabled={isLoadingBio}
                    onClick={() =>
                      void narrative.requestBiography(bioFacts, {
                        preferGemini: true,
                        forceRefresh: true,
                      })
                    }
                    className="inline-flex items-center gap-1 rounded border border-bad/40 bg-surface/80 px-2 py-0.5 text-[13px] font-semibold text-bad hover:bg-surface disabled:opacity-50"
                  >
                    <Sparkles className="h-3 w-3" />
                    {isLoadingBio ? 'Gerando...' : 'Gerar com Gemini'}
                  </button>
                )}
              </div>
              <p className="text-[13px] leading-relaxed text-ink">
                {displayedBio.text}
              </p>
            </div>
          )}

          {/* Genealogy & Social Ties */}
          <div className="rounded-lg border border-border bg-surface p-2.5">
            <div className="mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted">
              <GitBranch className="h-3.5 w-3.5" />
              Genealogia & Rede de Laços
            </div>

            {relations ? (
              <div className="space-y-2 text-[13px]">
                <div className="flex flex-wrap gap-1.5">
                  <span className="text-muted">Pais:</span>
                  {relations.parentIds.length === 0 ? (
                    <span className="text-muted">Coorte inicial</span>
                  ) : (
                    relations.parentIds.map((pid) => (
                      <PersonLink key={pid} id={pid} metaMap={personsMetaMap} onSelect={onSelectPerson} />
                    ))
                  )}
                </div>

                {relations.partnerId !== null && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-muted">Cônjuge:</span>
                    <PersonLink
                      id={relations.partnerId}
                      metaMap={personsMetaMap}
                      onSelect={onSelectPerson}
                    />
                  </div>
                )}

                {relations.childrenIds.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-muted">Filhos ({relations.childrenIds.length}):</span>
                    {relations.childrenIds.map((cid) => (
                      <PersonLink key={cid} id={cid} metaMap={personsMetaMap} onSelect={onSelectPerson} />
                    ))}
                  </div>
                )}

                {relations.ties.length > 0 && (
                  <div className="pt-1">
                    <div className="mb-1 text-muted">Laços ({relations.ties.length}):</div>
                    <div className="flex flex-wrap gap-1">
                      {relations.ties.slice(0, 12).map((t, i) => (
                        <button
                          key={`${t.targetId}-${t.category}-${i}`}
                          type="button"
                          onClick={() => onSelectPerson(t.targetId)}
                          className="rounded border border-border bg-raised px-1.5 py-0.5 text-[13px] text-ink hover:bg-raised"
                        >
                          {personsMetaMap.get(t.targetId)?.firstName ?? `#${t.targetId}`} ·{' '}
                          {TIE_CATEGORY_LABELS[t.category]} ({formatNum(t.strength, 1)})
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="text-muted">Carregando vínculos...</div>
            )}
          </div>
        </>
      ) : (
        <div className="rounded-lg border border-dashed border-border p-6 text-center text-muted">
          Clique em qualquer habitante no mapa ou use a busca acima para inspecionar sua vida.
        </div>
      )}
    </div>
  );
};

const StatBar: React.FC<{ label: string; value: number; max: number; color: string }> = ({
  label,
  value,
  max,
  color,
}) => {
  const pct = Math.max(0, Math.min(100, (value / max) * 100));
  return (
    <div>
      <div className="mb-0.5 flex justify-between text-[13px]">
        <span className="text-muted">{label}</span>
        <span className="font-semibold text-ink">{Math.round(value)}</span>
      </div>
      <div className="h-1.5 w-full overflow-hidden rounded-full bg-border">
        <div className={`h-full rounded-full ${color}`} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
};

const ValueChip: React.FC<{ label: string; v: number }> = ({ label, v }) => (
  <div className="rounded border border-border bg-raised py-1">
    <div className="text-muted">{label}</div>
    <div className="font-semibold text-ink">
      {v >= 0 ? `+${formatNum(v, 1)}` : formatNum(v, 1)}
    </div>
  </div>
);

const PersonLink: React.FC<{
  id: number;
  metaMap: Map<number, PersonStaticMeta>;
  onSelect: (id: number) => void;
}> = ({ id, metaMap, onSelect }) => (
  <button
    type="button"
    onClick={() => onSelect(id)}
    className="rounded bg-accent/15 px-1.5 py-0.5 font-medium text-accent hover:bg-accent/25"
  >
    {metaMap.get(id)?.name ?? `#${id}`}
  </button>
);
