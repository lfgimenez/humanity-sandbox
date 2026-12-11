import { Crown, Landmark, Search, Users } from 'lucide-react';
import React, { useEffect, useMemo, useState } from 'react';
import type { ActiveRuler, LineageReport, YearMetrics } from '../../engine/types';
import { DISTRICT_LABELS, formatNum, formatUsd, INCOME_BRACKET_LABELS } from '../utils/format';

interface LeadersLineagesPanelProps {
  currentMetrics: YearMetrics | null;
  activeRuler: ActiveRuler | null;
  lineageReport: LineageReport | null;
  maxYear: number;
  onRefreshLineages: () => void;
  onSelectPerson: (personId: number) => void;
}

type LineageFilter = 'all' | 'surviving' | 'extinct';
type LineageSort = 'genetic' | 'living' | 'wealth' | 'ever';

export const LeadersLineagesPanel: React.FC<LeadersLineagesPanelProps> = ({
  currentMetrics,
  activeRuler,
  lineageReport,
  maxYear,
  onRefreshLineages,
  onSelectPerson,
}) => {
  const [filter, setFilter] = useState<LineageFilter>('all');
  const [sortBy, setSortBy] = useState<LineageSort>('genetic');
  const [query, setQuery] = useState('');

  useEffect(() => {
    onRefreshLineages();
  }, [maxYear, onRefreshLineages]);

  const filteredEntries = useMemo(() => {
    if (!lineageReport) return [];
    const q = query.trim().toLowerCase();
    return [...lineageReport.entries]
      .filter((e) => {
        if (filter === 'surviving' && e.extinct) return false;
        if (filter === 'extinct' && !e.extinct) return false;
        if (q) {
          return (
            e.founderName.toLowerCase().includes(q) ||
            e.founderCountry.toLowerCase().includes(q)
          );
        }
        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'genetic') {
          const diff = (b.geneticSharePct ?? 0) - (a.geneticSharePct ?? 0);
          if (Math.abs(diff) > 0.005) return diff;
          return (b.weightedLivingWealth ?? b.totalLivingWealth) - (a.weightedLivingWealth ?? a.totalLivingWealth);
        }
        if (sortBy === 'wealth') {
          return (b.weightedLivingWealth ?? b.totalLivingWealth) - (a.weightedLivingWealth ?? a.totalLivingWealth);
        }
        if (sortBy === 'ever') return b.totalDescendantsEver - a.totalDescendantsEver;
        if (b.livingDescendantsCount !== a.livingDescendantsCount) {
          return b.livingDescendantsCount - a.livingDescendantsCount;
        }
        return b.totalLivingWealth - a.totalLivingWealth;
      });
  }, [lineageReport, filter, sortBy, query]);

  const maxGeneticShare = useMemo(() => {
    if (!lineageReport) return 1;
    let best = 0.01;
    for (const e of lineageReport.entries) {
      if ((e.geneticSharePct ?? 0) > best) best = e.geneticSharePct ?? 0;
    }
    return best;
  }, [lineageReport]);

  const leaders = currentMetrics?.opinionLeaders ?? [];
  const ruler = currentMetrics?.activeRuler ?? activeRuler;

  return (
    <div className="flex h-full flex-col gap-3 overflow-y-auto p-3 text-xs">
      {/* Active Ruler / Head of State */}
      <div className="rounded-lg border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-950/40">
        <div className="mb-1.5 flex items-center justify-between">
          <div className="flex items-center gap-1.5">
            <Landmark className="h-3.5 w-3.5 text-sky-500" />
            <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
              Chefe de Estado / Governo
            </h3>
          </div>
          {currentMetrics && (
            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
              {currentMetrics.politicalSpectrum.governmentAlignmentPt}
            </span>
          )}
        </div>

        {ruler ? (
          <button
            type="button"
            onClick={() => onSelectPerson(ruler.personId)}
            className="flex w-full items-center justify-between rounded-md border border-sky-500/30 bg-sky-500/10 px-2.5 py-2 text-left transition hover:bg-sky-500/15"
          >
            <div>
              <div className="font-bold text-slate-900 dark:text-white">
                {ruler.titlePt} {ruler.name}
              </div>
              <div className="text-[10px] text-slate-600 dark:text-slate-300">
                Estilo: {ruler.styleLabelPt} · {ruler.alignmentLabelPt}
              </div>
            </div>
            <div className="text-right tabular-nums text-[10px] text-slate-600 dark:text-slate-300">
              <div>Desde Ano {ruler.tookOfficeYear}</div>
              <div>({ruler.termYears}a no cargo)</div>
            </div>
          </button>
        ) : (
          <div className="rounded-md border border-dashed border-slate-300 px-2.5 py-2 text-[11px] text-slate-500 dark:border-slate-700">
            Autogestão horizontal direta (sem governante central).
          </div>
        )}
      </div>

      {/* Emergent Opinion Leaders */}
      <div className="rounded-lg border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-950/40">
        <div className="mb-2 flex items-center justify-between">
          <div className="flex items-center gap-1.5">
            <Crown className="h-3.5 w-3.5 text-amber-500" />
            <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
              Líderes de Opinião — Ano {currentMetrics?.year ?? 0}
            </h3>
          </div>
          <span className="text-[10px] text-slate-500">Top 5 por centralidade</span>
        </div>

        {leaders.length === 0 ? (
          <div className="text-slate-500">Nenhum líder adulto disponível.</div>
        ) : (
          <div className="space-y-1.5">
            {leaders.map((l, idx) => (
              <button
                key={l.personId}
                type="button"
                onClick={() => onSelectPerson(l.personId)}
                className="flex w-full items-center justify-between rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-left transition hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-900 dark:hover:bg-slate-800"
              >
                <div>
                  <div className="font-semibold text-slate-900 dark:text-white">
                    #{idx + 1} {l.name}
                  </div>
                  <div className="text-[10px] text-slate-500 dark:text-slate-400">
                    {l.dominantIdeologyPt} · {DISTRICT_LABELS[l.district]} · {l.religion}
                  </div>
                </div>
                <div className="text-right tabular-nums">
                  <div className="text-[10px] text-slate-500">Influência</div>
                  <div className="font-bold text-amber-600 dark:text-amber-400">
                    {l.influenceScore.toFixed(1)}
                  </div>
                </div>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* 100 Founding Lineages */}
      <div className="rounded-lg border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-950/40">
        <div className="mb-2 flex items-center justify-between">
          <div className="flex items-center gap-1.5">
            <Users className="h-3.5 w-3.5 text-sky-500" />
            <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
              Legado das 100 Linhagens
            </h3>
          </div>
          {lineageReport && (
            <span className="tabular-nums text-[10px] text-slate-500">
              Ano {lineageReport.year}
            </span>
          )}
        </div>

        {lineageReport ? (
          <>
            <div className="mb-2.5 grid grid-cols-2 gap-2 text-center tabular-nums">
              <div className="rounded border border-emerald-500/30 bg-emerald-500/10 py-1.5">
                <div className="text-[10px] text-emerald-700 dark:text-emerald-300">Sobreviventes</div>
                <div className="text-sm font-bold text-emerald-800 dark:text-emerald-200">
                  {lineageReport.survivingLineagesCount} / {lineageReport.entries.length}
                </div>
              </div>
              <div className="rounded border border-slate-300 bg-slate-100 py-1.5 dark:border-slate-800 dark:bg-slate-900">
                <div className="text-[10px] text-slate-500">Extintas</div>
                <div className="text-sm font-bold text-slate-700 dark:text-slate-300">
                  {lineageReport.extinctLineagesCount}
                </div>
              </div>
            </div>

            {/* Search, Filter & Sort */}
            <div className="mb-2 space-y-1.5">
              <div className="flex items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-2 py-1 dark:border-slate-800 dark:bg-slate-900">
                <Search className="h-3 w-3 text-slate-400" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Filtrar linhagem por fundador ou país..."
                  className="w-full bg-transparent text-[11px] text-slate-900 placeholder:text-slate-400 focus:outline-none dark:text-slate-100"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-1.5">
                <div className="flex gap-1">
                  {(
                    [
                      ['all', 'Todas'],
                      ['surviving', 'Ativas'],
                      ['extinct', 'Extintas'],
                    ] as Array<[LineageFilter, string]>
                  ).map(([k, lbl]) => (
                    <button
                      key={k}
                      type="button"
                      onClick={() => setFilter(k)}
                      className={`rounded px-2 py-0.5 text-[10px] font-medium ${
                        filter === k
                          ? 'bg-sky-600 text-white'
                          : 'border border-slate-300 text-slate-600 dark:border-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>

                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as LineageSort)}
                  className="rounded border border-slate-300 bg-white px-1.5 py-0.5 text-[10px] text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                >
                  <option value="genetic">Ordenar: Pool genético</option>
                  <option value="living">Ordenar: Vivos</option>
                  <option value="wealth">Ordenar: Patrimônio</option>
                  <option value="ever">Ordenar: Total histórico</option>
                </select>
              </div>
            </div>

            <div className="max-h-72 space-y-1.5 overflow-y-auto pr-1">
              {filteredEntries.map((e) => {
                const share = e.geneticSharePct ?? 0;
                const eqDesc = e.equivalentLivingDescendants ?? e.livingDescendantsCount;
                const wWealth = e.weightedLivingWealth ?? e.totalLivingWealth;
                const barWidth = Math.max(0, Math.min(100, (share / maxGeneticShare) * 100));
                return (
                  <button
                    key={e.founderId}
                    type="button"
                    onClick={() => onSelectPerson(e.founderId)}
                    className="w-full rounded border border-slate-200 px-2.5 py-1.5 text-left text-[11px] hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-900"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0 pr-1">
                        <div className="truncate font-semibold text-slate-800 dark:text-slate-100">
                          {e.founderName}{' '}
                          <span className="font-normal text-slate-500">({e.founderCountry})</span>
                        </div>
                        <div className="text-[10px] text-slate-500">
                          Origem: {INCOME_BRACKET_LABELS[e.founderIncomeBracket]}
                          {!e.extinct ? ` · ~${formatNum(eqDesc, 1)} equiv. (${e.livingDescendantsCount} desc.)` : ' · Linhagem extinta'}
                        </div>
                      </div>
                      <div className="shrink-0 text-right tabular-nums">
                        <div
                          className={`font-bold ${
                            e.extinct
                              ? 'text-slate-400'
                              : 'text-emerald-600 dark:text-emerald-400'
                          }`}
                        >
                          {e.extinct ? '0,0%' : `${formatNum(share, 1)}% do pool`}
                        </div>
                        <div className="text-[10px] text-slate-500">
                          {formatUsd(wWealth)} pond.
                        </div>
                      </div>
                    </div>
                    {!e.extinct && (
                      <div className="mt-1 h-1 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                        <div
                          className="h-full rounded-full bg-emerald-500 transition-all"
                          style={{ width: `${barWidth}%` }}
                        />
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          </>
        ) : (
          <div className="py-4 text-center text-slate-500">Calculando linhagens...</div>
        )}
      </div>
    </div>
  );
};
