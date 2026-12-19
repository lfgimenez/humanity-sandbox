import { CHART } from '../../theme/chartColors';
import type { MetricChartConfig } from './MetricLineChart';

const PCT_TICKS = [0, 25, 50, 75, 100];
const AXIS_TICKS = [-1, -0.5, 0, 0.5, 1];

/** Gráficos da aba Demografia. */
export const DEMOGRAPHY_CHARTS: MetricChartConfig[] = [
  {
    id: 'population',
    title: 'População e domicílios',
    unit: 'num',
    digits: 0,
    logToggle: true,
    series: [
      { key: 'population', label: 'Habitantes', color: CHART.blue },
      { key: 'householdsCount', label: 'Domicílios', color: CHART.muted, thin: true },
    ],
  },
  {
    id: 'births-deaths',
    title: 'Nascimentos e óbitos por ano',
    unit: 'num',
    digits: 0,
    series: [
      { key: 'births', label: 'Nascimentos', color: CHART.green },
      { key: 'deaths', label: 'Óbitos', color: CHART.vermilion },
    ],
  },
  {
    id: 'life',
    title: 'Expectativa de vida e idade média ao morrer (10 anos)',
    unit: 'years',
    domain: { kind: 'dynamic', min: 0, maxAtLeast: 90, step: 10 },
    series: [
      { key: 'lifeExpectancy', label: 'Expectativa de vida', color: CHART.vermilion },
      { key: 'meanAgeAtDeath', label: 'Idade média ao morrer (10 anos)', color: CHART.sky, dashed: true, thin: true },
    ],
  },
  {
    id: 'tfr',
    title: 'Filhos por mulher (TFR)',
    unit: 'num',
    digits: 2,
    tickDigits: 1,
    smooth: true,
    domain: { kind: 'dynamic', min: 0, maxAtLeast: 4, step: 1 },
    refLines: [{ y: 2.1, color: CHART.muted }],
    series: [{ key: 'tfr', label: 'Filhos por mulher', color: CHART.blue }],
  },
  {
    id: 'infant-mortality',
    title: 'Mortalidade infantil (média móvel de 10 anos)',
    unit: 'permil',
    domain: { kind: 'dynamic', min: 0, maxAtLeast: 20, step: 10 },
    series: [{ key: 'infantMortalityRate', label: 'Mortalidade infantil', color: CHART.orange }],
  },
  {
    id: 'premature-deaths',
    title: 'Mortes prematuras por ano (de 1 a 64 anos)',
    unit: 'num',
    digits: 0,
    series: [{ key: 'prematureDeaths', label: 'Mortes prematuras', color: CHART.vermilion }],
  },
  {
    id: 'dependency',
    title: 'Razão de dependência (crianças e idosos para cada 100 pessoas de 15 a 64 anos)',
    unit: 'num',
    digits: 0,
    domain: { kind: 'dynamic', min: 0, maxAtLeast: 100, step: 25 },
    series: [{ key: 'dependencyPer100', label: 'Dependentes por 100 em idade ativa', color: CHART.blue }],
  },
];

/** Gráficos da aba Economia. */
export const ECONOMY_CHARTS: MetricChartConfig[] = [
  {
    id: 'income',
    title: 'Renda por pessoa (US$ por ano)',
    unit: 'usd',
    logToggle: true,
    series: [{ key: 'gdpPerCapita', label: 'Renda por pessoa', color: CHART.green }],
  },
  {
    id: 'prices',
    title: 'Índice de escassez (base 1,00)',
    unit: 'num',
    digits: 2,
    domain: { kind: 'dynamic', min: 0.7, maxAtLeast: 1.4, step: 0.25, pad: 0.15 },
    refLines: [{ y: 1, color: CHART.muted }],
    series: [{ key: 'priceIndex', label: 'Índice de escassez', color: CHART.orange }],
  },
  {
    id: 'gini',
    title: 'Desigualdade (Gini, de 0 a 1)',
    unit: 'num',
    digits: 2,
    domain: { kind: 'fixed', min: 0, max: 1, ticks: [0, 0.25, 0.5, 0.75, 1] },
    series: [
      { key: 'incomeGini', label: 'Gini da renda', color: CHART.orange },
      { key: 'wealthGini', label: 'Gini do patrimônio', color: CHART.pink, thin: true },
    ],
  },
  {
    id: 'brackets',
    title: 'Adultos por faixa de renda (%)',
    kind: 'area',
    unit: 'pct',
    domain: { kind: 'fixed', min: 0, max: 100, ticks: PCT_TICKS },
    series: [
      { key: 'povExtremePct', label: 'Pobreza extrema', color: CHART.vermilion },
      { key: 'povModeratePct', label: 'Pobreza moderada', color: CHART.orange },
      { key: 'povMiddlePct', label: 'Renda média', color: CHART.blue },
      { key: 'povHighPct', label: 'Renda alta', color: CHART.green },
    ],
  },
  {
    id: 'work',
    title: 'Desemprego e setor informal (% da força de trabalho)',
    unit: 'pct',
    domain: { kind: 'dynamic', min: 0, maxAtLeast: 20, step: 5, pad: 4, maxCap: 100 },
    series: [
      { key: 'unemploymentPct', label: 'Desemprego', color: CHART.vermilion },
      { key: 'informalPct', label: 'Setor informal', color: CHART.orange },
    ],
  },
  {
    id: 'environment',
    title: 'Meio ambiente e fertilidade do solo (%)',
    unit: 'pct',
    domain: { kind: 'fixed', min: 0, max: 120, ticks: PCT_TICKS },
    series: [
      { key: 'environmentHealth', label: 'Saúde ambiental', color: CHART.green },
      { key: 'soilFertilityPct', label: 'Fertilidade do solo', color: CHART.sky, thin: true },
    ],
  },
  {
    id: 'technology',
    title: 'Progresso tecnológico (ano 0 = 1×)',
    unit: 'times',
    domain: { kind: 'dynamic', min: 1, maxAtLeast: 1.5, step: 0.5, pad: 0.25 },
    series: [{ key: 'technology', label: 'Tecnologia', color: CHART.blue }],
  },
];

/** Gráficos da aba Cultura e política, antes dos cinco eixos de valores. */
export const CULTURE_CHARTS: MetricChartConfig[] = [
  {
    id: 'spectrum',
    title: 'Espectro esquerda–direita (−1 a +1)',
    unit: 'num',
    digits: 2,
    tickDigits: 1,
    domain: { kind: 'fixed', min: -1, max: 1, ticks: AXIS_TICKS },
    refLines: [{ y: 0, color: CHART.muted }],
    series: [
      { key: 'popEconAxis', label: 'População', color: CHART.blue },
      { key: 'govEconAxis', label: 'Governo', color: CHART.orange },
    ],
  },
  {
    id: 'legitimacy',
    title: 'Legitimidade política (%) · risco de ruptura abaixo de 35%',
    unit: 'pct',
    domain: { kind: 'fixed', min: 0, max: 100, ticks: PCT_TICKS },
    refLines: [{ y: 35, color: CHART.vermilion }],
    series: [{ key: 'legitimacyPct', label: 'Legitimidade', color: CHART.blue }],
  },
  {
    id: 'wellbeing',
    title: 'Felicidade e saúde médias (0 a 100)',
    unit: 'num',
    digits: 1,
    tickDigits: 0,
    domain: { kind: 'fixed', min: 0, max: 100, ticks: PCT_TICKS },
    series: [
      { key: 'avgHappiness', label: 'Felicidade', color: CHART.blue },
      { key: 'avgHealth', label: 'Saúde', color: CHART.green },
    ],
  },
  {
    id: 'education',
    title: 'Escolaridade média (0 a 5)',
    unit: 'num',
    digits: 2,
    tickDigits: 0,
    domain: { kind: 'fixed', min: 0, max: 5, ticks: [0, 1, 2, 3, 4, 5] },
    series: [{ key: 'avgEducation', label: 'Escolaridade', color: CHART.pink }],
  },
  {
    id: 'hunger',
    title: 'Fome média (% da população)',
    unit: 'pct',
    domain: { kind: 'dynamic', min: 0, maxAtLeast: 20, step: 20, pad: 4, maxCap: 100 },
    series: [{ key: 'avgHungerPct', label: 'Fome média', color: CHART.vermilion }],
  },
  {
    id: 'religions',
    title: 'Participação das religiões (%)',
    kind: 'area',
    unit: 'pct',
    domain: { kind: 'fixed', min: 0, max: 100, ticks: PCT_TICKS },
    series: [
      { key: 'relCrist', label: 'Cristianismo', color: CHART.blue },
      { key: 'relIslam', label: 'Islamismo', color: CHART.green },
      { key: 'relHindu', label: 'Hinduísmo', color: CHART.orange },
      { key: 'relBud', label: 'Budismo', color: CHART.yellow },
      { key: 'relNone', label: 'Sem religião', color: CHART.muted },
      { key: 'relOther', label: 'Outras', color: CHART.pink },
    ],
  },
];

/** Os cinco eixos de valores viram cinco gráficos pequenos (D-07). */
export const VALUE_AXIS_CHARTS: MetricChartConfig[] = [
  { key: 'valAuthority', label: 'Autoridade', color: CHART.vermilion },
  { key: 'valTradition', label: 'Tradição', color: CHART.orange },
  { key: 'valCollectivism', label: 'Coletivismo', color: CHART.green },
  { key: 'valNationalism', label: 'Nacionalismo', color: CHART.blue },
  { key: 'valPragmatism', label: 'Pragmatismo', color: CHART.pink },
].map((s) => ({
  id: s.key,
  title: s.label,
  unit: 'num' as const,
  digits: 2,
  tickDigits: 1,
  yWidth: 34,
  legend: false,
  domain: { kind: 'fixed' as const, min: -1, max: 1, ticks: [-1, 0, 1] },
  refLines: [{ y: 0, color: CHART.muted }],
  series: [s],
}));

export const RELIGIOSITY_CHART: MetricChartConfig = {
  id: 'religiosity',
  title: 'Religiosidade média (%)',
  unit: 'pct',
  domain: { kind: 'fixed', min: 0, max: 100, ticks: PCT_TICKS },
  series: [{ key: 'meanReligiosityPct', label: 'Religiosidade', color: CHART.pink }],
};
