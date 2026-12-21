import type {
  IncomeBracket,
  MaritalStatus,
  ResidentialDistrictId,
  Sector,
  SimulationEvent,
  TieCategory,
} from '../../engine/types';

export const DISTRICT_LABELS: Record<ResidentialDistrictId | 'institutional', string> = {
  center: 'Centro',
  industrial: 'Distrito Industrial',
  popular: 'Bairro Popular',
  upscale: 'Bairro Alto',
  agricultural: 'Zona Agrícola',
  institutional: 'Setor Institucional',
};

export const SECTOR_LABELS: Record<Sector, string> = {
  agriculture: 'Agricultura',
  industry: 'Indústria',
  services: 'Serviços',
  informal: 'Setor Informal',
  none: 'Fora da força / Desempregado',
};

export const EDUCATION_LABELS: readonly string[] = [
  'Nenhuma (0)',
  'Primário (1)',
  'Fundamental (2)',
  'Médio (3)',
  'Superior (4)',
  'Pós-graduação (5)',
];

export const MARITAL_LABELS: Record<MaritalStatus, string> = {
  single: 'Solteiro(a)',
  married: 'Casado(a) / União',
  divorced: 'Divorciado(a)',
  widowed: 'Viúvo(a)',
};

export const TIE_CATEGORY_LABELS: Record<TieCategory, string> = {
  family: 'Família',
  work: 'Trabalho',
  commercial: 'Comercial',
  community: 'Comunidade',
};

export const INCOME_BRACKET_LABELS: Record<IncomeBracket, string> = {
  extreme: 'Pobreza extrema',
  moderate: 'Pobreza moderada',
  middle: 'Renda média',
  high: 'Renda alta',
};

export const EVENT_TYPE_LABELS_PT: Record<SimulationEvent['type'], string> = {
  birth: 'Nascimento',
  death: 'Óbito',
  marriage: 'União',
  divorce: 'Divórcio',
  job_change: 'Emprego',
  migration: 'Migração',
  conversion: 'Conversão',
  global_event: 'Evento Global',
  regime_change: 'Mudança de Regime',
  election: 'Eleição',
  decree: 'Decreto',
  civilization_end: 'Fim da Civilização',
};

export function formatUsd(value: number): string {
  if (!Number.isFinite(value)) return 'US$ 0';
  const rounded = Math.round(value);
  if (rounded < 0) return `-US$ ${Math.abs(rounded).toLocaleString('pt-BR')}`;
  return `US$ ${rounded.toLocaleString('pt-BR')}`;
}

export function formatPct(value01: number, digits = 1): string {
  if (!Number.isFinite(value01)) return '0%';
  return `${(value01 * 100).toFixed(digits).replace('.', ',')}%`;
}

export function formatNum(value: number, digits = 1): string {
  if (!Number.isFinite(value)) return '0';
  return value.toFixed(digits).replace('.', ',');
}

/** Arredonda para `decimals` casas e devolve número (para dados de gráfico). */
export function roundTo(value: number, decimals: number): number {
  return Number(value.toFixed(decimals));
}

/** Texto numérico com ponto decimal, para chaves de cache, caminhos SVG e cores CSS. Não é para exibir. */
export function fixedKey(value: number, decimals: number): string {
  return value.toFixed(decimals);
}

/** Uma casa decimal abaixo de 100 ("12,2"), inteiro com separador de milhar a partir daí ("1.234"). */
function scaled(n: number): string {
  if (n >= 100) return Math.round(n).toLocaleString('pt-BR');
  // Math.round evita o erro de ponto flutuante de toFixed (3,15 viraria "3,1").
  return formatNum(Math.round(n * 10) / 10, 1).replace(/,0$/, '');
}

/** Renda em dólares por ano no formato curto: "117 mil", "12,2 mi", "3,4 bi" ou "842". A unidade "US$" vai à parte. */
export function formatUsdShort(value: number): string {
  if (!Number.isFinite(value)) return '0';
  const abs = Math.abs(value);
  const sign = value < 0 ? '−' : '';
  if (abs >= 1e9) return `${sign}${scaled(abs / 1e9)} bi`;
  if (abs >= 1e6) return `${sign}${scaled(abs / 1e6)} mi`;
  if (abs >= 1000) return `${sign}${formatNum(abs / 1000, abs >= 100000 ? 0 : 1).replace(/,0$/, '')} mil`;
  return `${sign}${Math.round(abs).toLocaleString('pt-BR')}`;
}

/** Variação com sinal e sinal de menos tipográfico: "+7", "−0,02". */
export function formatSigned(value: number, digits = 0): string {
  if (!Number.isFinite(value)) return '0';
  const rounded = Number(Math.abs(value).toFixed(digits));
  if (rounded === 0) return formatNum(0, digits);
  return `${value < 0 ? '−' : '+'}${formatNum(rounded, digits)}`;
}

export const RELIGION_LABEL_PT: Record<string, string> = {
  cristianismo: 'Cristianismo',
  islamismo: 'Islamismo',
  hinduísmo: 'Hinduísmo',
  budismo: 'Budismo',
  'sem religião': 'Sem religião',
  outras: 'Outras',
};

/** "US$ 7,9 mil" ou "US$ 842". */
export function formatUsdText(value: number): string {
  return `US$ ${formatUsdShort(value)}`;
}

/** Lista em português: "A", "A e B", "A, B e C". */
export function joinPt(items: readonly string[]): string {
  if (items.length <= 1) return items[0] ?? '';
  return `${items.slice(0, -1).join(', ')} e ${items[items.length - 1]}`;
}
