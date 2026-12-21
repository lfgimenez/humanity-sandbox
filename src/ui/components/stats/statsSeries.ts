import type { YearMetrics } from '../../../engine/types';
import { roundTo } from '../../utils/format';
import { normalizeSharesTo100 } from '../../utils/statsHelpers';
import type { StatsRow } from './MetricLineChart';

/** Uma linha por ano, com as unidades prontas para os gráficos (D-16: saiu de FullStatsPanel). */
export function buildStatsRows(metrics: readonly YearMetrics[]): StatsRow[] {
  const rows = metrics.map((m) => {
    const relShares = normalizeSharesTo100([
      m.religionCounts.cristianismo,
      m.religionCounts.islamismo,
      m.religionCounts['hinduísmo'],
      m.religionCounts.budismo,
      m.religionCounts['sem religião'],
      m.religionCounts.outras,
    ]);

    const povShares = normalizeSharesTo100([
      m.povertyCounts.extreme,
      m.povertyCounts.moderate,
      m.povertyCounts.middle,
      m.povertyCounts.high,
    ]);

    const unemploymentPct = roundTo((m.unemploymentRate * 100), 1);
    const informalPct = roundTo((m.informalShare * 100), 1);
    const priceIndex = roundTo(m.priceIndex, 2);
    const avgHungerPct = roundTo((m.avgHunger * 100), 1);
    const technology = roundTo(m.technology, 2);

    return {
      year: m.year,
      population: m.population,
      householdsCount: m.householdsCount,
      births: m.births,
      deaths: m.deaths,
      lifeExpectancy: Math.round(m.lifeExpectancy * 10) / 10,
      meanAgeAtDeath:
        m.meanAgeAtDeath !== null && m.meanAgeAtDeath !== undefined
          ? Math.round(m.meanAgeAtDeath * 10) / 10
          : null,
      tfr: roundTo(m.totalFertilityRate, 2),
      infantMortalityRate: Math.round(m.infantMortalityRate * 10) / 10,
      prematureDeaths: m.prematureDeaths ?? null,
      dependencyPer100: m.dependencyRatio != null ? roundTo(m.dependencyRatio * 100, 0) : null,
      gdpPerCapita: Math.round(m.gdpPerCapita),
      priceIndex,
      incomeGini: roundTo(m.incomeGini, 3),
      wealthGini: roundTo(m.wealthGini, 3),
      povExtremePct: povShares[0]!,
      povModeratePct: povShares[1]!,
      povMiddlePct: povShares[2]!,
      povHighPct: povShares[3]!,
      unemploymentPct,
      informalPct,
      technology,
      environmentHealth: roundTo(m.environmentHealth, 1),
      soilFertilityPct: roundTo((m.soilFertility * 100), 1),
      avgHealth: roundTo(m.avgHealth, 1),
      avgHappiness: roundTo(m.avgHappiness, 1),
      avgEducation: roundTo(m.avgEducation, 2),
      avgHungerPct,
      homelessCount: m.homelessCount,
      legitimacyPct: roundTo((m.legitimacy * 100), 1),
      relCrist: relShares[0]!,
      relIslam: relShares[1]!,
      relHindu: relShares[2]!,
      relBud: relShares[3]!,
      relNone: relShares[4]!,
      relOther: relShares[5]!,
      valAuthority: roundTo(m.meanValues.authority, 2),
      valTradition: roundTo(m.meanValues.tradition, 2),
      valCollectivism: roundTo(m.meanValues.collectivism, 2),
      valNationalism: roundTo(m.meanValues.nationalism, 2),
      valPragmatism: roundTo(m.meanValues.pragmatism, 2),
      meanReligiosityPct: roundTo((m.meanReligiosity * 100), 1),
      popEconAxis: roundTo(m.politicalSpectrum.populationEconomicMean, 2),
      govEconAxis: roundTo(m.politicalSpectrum.governmentEconomicAxis, 2),
      polarizationPct: Math.round(m.politicalSpectrum.polarizationIndex * 100),
    };
  });
  return rows;
}
