import { DISTRICT_LABELS, formatNum, formatUsd, SECTOR_LABELS } from '../utils/format';
import {
  type BiographyFacts,
  type DiaryFacts,
  formatDistrictsListPt,
  GLOBAL_EVENT_LABELS_PT,
  type ScenarioSummaryFacts,
} from './factExtractor';
import { pluralPt } from './reportBuilder';

/**
 * Deterministic 32-bit FNV-1a hash used to vary template phrasing without Math.random().
 */
export function deterministicHash(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function pickVariant<T>(items: readonly T[], key: string): T {
  const idx = deterministicHash(key) % items.length;
  return items[idx];
}

function sectorPhrase(sector: DiaryFacts['sector'], employed: boolean): string {
  if (!employed || sector === 'none') return 'sem ocupação formal';
  return `atuando em ${SECTOR_LABELS[sector].toLowerCase()}`;
}

export function generateTemplateDiary(facts: DiaryFacts): string {
  const districtName = DISTRICT_LABELS[facts.district];
  const seedBase = `${facts.personId}:${facts.year}`;

  if (facts.diedThisYear) {
    const s1 = `No Ano ${facts.year}, aos ${facts.age} anos em ${districtName}, minhas forças se esgotaram após ${facts.deathCause ?? 'causas naturais'}.`;
    const familyNote = facts.partnerName
      ? `Deixo meu vínculo com ${facts.partnerName} e um patrimônio final de ${formatUsd(facts.wealth)}.`
      : `Encerro minha trajetória sob ${facts.governmentNamePt} com patrimônio acumulado de ${formatUsd(facts.wealth)}.`;
    return `${s1} ${familyNote}`;
  }

  // Sentence 1: Identity, milestone or year context in 1st person
  let sentence1: string;
  const milestoneEvent = facts.personEventsThisYear.find(
    (d) =>
      d.includes('casou') ||
      d.includes('Nasceu') ||
      d.includes('nasceu') ||
      d.includes('divorci') ||
      d.includes('fé') ||
      d.includes('converteu')
  );

  if (facts.year === 0) {
    sentence1 = pickVariant(
      [
        `Eu começo o Ano 0 aos ${facts.age} anos em ${districtName}, ${sectorPhrase(facts.sector, facts.employed)}.`,
        `Neste Ano 0, eu vivo em ${districtName} aos ${facts.age} anos, vindo de ${facts.country} e ${sectorPhrase(facts.sector, facts.employed)}.`,
      ],
      `${seedBase}:s1y0`
    );
  } else if (milestoneEvent) {
    sentence1 = `Aos ${facts.age} anos em ${districtName}, eu marquei o Ano ${facts.year} por um acontecimento marcante: ${milestoneEvent}.`;
  } else if (facts.movedDistrict && facts.prevDistrict) {
    sentence1 = `Neste Ano ${facts.year}, aos ${facts.age} anos, eu me mudei de ${DISTRICT_LABELS[facts.prevDistrict]} para ${districtName} enquanto sigo ${sectorPhrase(facts.sector, facts.employed)}.`;
  } else if (facts.prevEmployed === false && facts.employed) {
    sentence1 = `Aos ${facts.age} anos em ${districtName}, eu finalmente consegui trabalho no setor ${SECTOR_LABELS[facts.sector].toLowerCase()} no Ano ${facts.year}.`;
  } else if (facts.prevEmployed === true && !facts.employed) {
    sentence1 = `No Ano ${facts.year}, aos ${facts.age} anos em ${districtName}, eu fiquei sem emprego e precisei me reorganizar.`;
  } else {
    sentence1 = pickVariant(
      [
        `No Ano ${facts.year}, eu sigo com ${facts.age} anos em ${districtName}, ${sectorPhrase(facts.sector, facts.employed)}.`,
        `Com ${facts.age} anos no Ano ${facts.year}, eu continuo morando em ${districtName}, ${sectorPhrase(facts.sector, facts.employed)}.`,
      ],
      `${seedBase}:s1`
    );
  }

  // Sentence 2: Year-over-year factual comparison (income, wealth, health, happiness, hunger/homeless)
  let sentence2: string;
  const incomeDelta =
    facts.prevAnnualIncome !== null ? facts.annualIncome - facts.prevAnnualIncome : null;
  const healthDelta = facts.prevHealth !== null ? facts.health - facts.prevHealth : null;
  const happinessDelta = facts.prevHappiness !== null ? facts.happiness - facts.prevHappiness : null;

  if (facts.homeless) {
    sentence2 = `Eu atravessei dificuldades sem moradia estável, com renda anual de ${formatUsd(facts.annualIncome)} e saúde em ${facts.health}/100.`;
  } else if (facts.hunger >= 0.45) {
    sentence2 = `A escassez apertou meu cotidiano, mantendo minha saúde em ${facts.health}/100 e minha felicidade em ${facts.happiness}/100.`;
  } else if (incomeDelta !== null && Math.abs(incomeDelta) >= 600) {
    const dir = incomeDelta > 0 ? 'subiu' : 'caiu';
    sentence2 = `Minha renda anual ${dir} para ${formatUsd(facts.annualIncome)} e meu patrimônio chegou a ${formatUsd(facts.wealth)}, mantendo minha saúde em ${facts.health}/100.`;
  } else if (happinessDelta !== null && Math.abs(happinessDelta) >= 8) {
    const dir = happinessDelta > 0 ? 'melhorou' : 'recuou';
    sentence2 = `Meu bem-estar ${dir} neste ano, fechando com felicidade em ${facts.happiness}/100 e saúde em ${facts.health}/100.`;
  } else if (healthDelta !== null && healthDelta <= -8) {
    sentence2 = `Eu senti o desgaste físico neste ciclo, com saúde recuando para ${facts.health}/100 e renda de ${formatUsd(facts.annualIncome)}.`;
  } else {
    sentence2 = pickVariant(
      [
        `Eu fechei o ano com renda de ${formatUsd(facts.annualIncome)}, patrimônio de ${formatUsd(facts.wealth)} e felicidade em ${facts.happiness}/100.`,
        `Minha situação marcou saúde em ${facts.health}/100, felicidade em ${facts.happiness}/100 e patrimônio acumulado de ${formatUsd(facts.wealth)}.`,
      ],
      `${seedBase}:s2`
    );
  }

  // Sentence 3: Collective/city or emotional context (kept strictly within 2-3 sentences total)
  let sentence3 = '';
  if (facts.activeGlobalEvents.length > 0) {
    const labels = facts.activeGlobalEvents.map((g) => GLOBAL_EVENT_LABELS_PT[g]).join(' e ');
    sentence3 = `Aqui na cidade enfrentamos ${labels} sob ${facts.governmentNamePt}, o que pesou nas minhas conversas no bairro.`;
  } else if (facts.cityEventsThisYear.length > 0) {
    sentence3 = `Na cidade chamou atenção o registro coletivo: ${facts.cityEventsThisYear[0]}.`;
  } else if (facts.stress >= 70) {
    sentence3 = `Meu estresse subiu para ${facts.stress}/100, mesmo tentando preservar minha rotina na fé ${facts.religion}.`;
  } else if (facts.topHappinessFactorPt && deterministicHash(`${seedBase}:s3flag`) % 2 === 0) {
    sentence3 = `Sob ${facts.governmentNamePt} e ${facts.economyNamePt}, o que mais sustentou meu ânimo foi ${facts.topHappinessFactorPt}.`;
  }

  return sentence3 ? `${sentence1} ${sentence2} ${sentence3}` : `${sentence1} ${sentence2}`;
}

export function generateTemplateBiography(facts: BiographyFacts): string {
  const pronoun = facts.sex === 'F' ? 'Nascida' : 'Nascido';
  const livedText =
    facts.birthYear < 0
      ? `originário(a) de ${facts.country} e integrante da coorte fundadora do Ano 0`
      : `nascido(a) na cidade no Ano ${facts.birthYear}`;

  const s1 = `${facts.name} (${pronoun.toLowerCase()} em ${facts.country}, ${livedText}) faleceu no Ano ${facts.deathYear}, aos ${facts.ageAtDeath} anos, vítima de ${facts.deathCause}.`;

  const districtsText =
    facts.districtsLived.length > 1
      ? `Ao longo da vida residiu em ${formatDistrictsListPt(facts.districtsLived)}`
      : `Viveu toda a trajetória em ${formatDistrictsListPt(facts.districtsLived)}`;
  const s2 = `${districtsText}, atingindo seu auge de renda em ${formatUsd(facts.peakIncome)} no Ano ${facts.peakIncomeYear} e patrimônio máximo de ${formatUsd(facts.peakWealth)} no Ano ${facts.peakWealthYear}.`;

  let s3: string;
  if (facts.childrenCount > 0 && facts.partnerName) {
    s3 = `Construiu família ao lado de ${facts.partnerName} e deixou ${facts.childrenCount} ${pluralPt(facts.childrenCount, 'filho', 'filhos')} (${facts.childrenNames.slice(0, 3).join(', ')}).`;
  } else if (facts.childrenCount > 0) {
    s3 = `Deixou ${facts.childrenCount} ${pluralPt(facts.childrenCount, 'filho', 'filhos')} na comunidade (${facts.childrenNames.slice(0, 3).join(', ')}), encerrando a vida com ${formatUsd(facts.finalWealth)} de patrimônio.`;
  } else if (facts.marriagesCount > 0 && facts.partnerName) {
    s3 = `Teve união conjugal com ${facts.partnerName} e acumulou escolaridade nível ${facts.maxEducation}, encerrando sua história na fé ${facts.finalReligion}.`;
  } else {
    s3 = `Manteve vida independente na comunidade sob fé ${facts.finalReligion} e encerrou sua jornada com ${formatUsd(facts.finalWealth)} de patrimônio.`;
  }

  const s4 = `Despediu-se sob o regime ${facts.governmentAtDeathPt}, deixando registrada sua marca na história local.`;
  return `${s1} ${s2} ${s3} ${s4}`;
}

export function generateTemplateScenarioSummary(facts: ScenarioSummaryFacts): string {
  const causeSuffix = facts.endCause ? ` (causa: ${facts.endCause})` : '';
  const endTag = facts.civilizationEnded
    ? `terminou em colapso populacional no Ano ${facts.endYear}${causeSuffix}`
    : `percorreu do Ano ${facts.startYear} ao Ano ${facts.endYear} com população de ${facts.popStart} para ${facts.popEnd} habitantes (pico de ${facts.popPeak} no Ano ${facts.popPeakYear})`;

  const s1 = `O cenário "${facts.scenarioNamePt}" (semente ${facts.seed}) ${endTag}.`;

  const s2 = `Na economia (${facts.economyEndPt}), o PIB per capita variou de ${formatUsd(facts.gdpPerCapitaStart)} para ${formatUsd(facts.gdpPerCapitaEnd)}, enquanto o Gini de renda foi de ${formatNum(facts.incomeGiniStart, 2)} para ${formatNum(facts.incomeGiniEnd, 2)} e o Gini patrimonial fechou em ${formatNum(facts.wealthGiniEnd, 2)}.`;

  const s3 = `Os indicadores sociais registraram felicidade média de ${formatNum(facts.happinessStart, 1)} para ${formatNum(facts.happinessEnd, 1)}, expectativa de vida de ${formatNum(facts.lifeExpectancyStart, 1)} para ${formatNum(facts.lifeExpectancyEnd, 1)} anos e fertilidade total de ${formatNum(facts.tfrStart, 2)} para ${formatNum(facts.tfrEnd, 2)}.`;

  const extPovWord = pluralPt(facts.extremePovertyEnd, 'pessoa', 'pessoas');
  const s4 = `A saúde ambiental encerrou em ${facts.environmentEnd}%, com ${facts.extremePovertyEnd} ${extPovWord} em pobreza extrema e desemprego de ${facts.unemploymentEnd}%.`;

  const regimePhrase =
    facts.regimeChangesCount > 0
      ? `${pluralPt(facts.regimeChangesCount, 'ocorreu', 'ocorreram')} ${facts.regimeChangesCount} ${pluralPt(facts.regimeChangesCount, 'mudança de regime', 'mudanças de regime')} até consolidar ${facts.governmentEndPt}`
      : `prevaleceu ${facts.governmentEndPt} sem ruptura institucional`;
  const decWord = pluralPt(facts.decreesAppliedCount, 'decreto aplicado', 'decretos aplicados');
  const electionsCount = facts.electionsCount ?? 0;
  const electionSegment =
    electionsCount > 0
      ? `, ${electionsCount} ${pluralPt(electionsCount, 'eleição realizada', 'eleições realizadas')}`
      : '';
  const s5 = `No campo político (${facts.religiousPolicyPt}), ${regimePhrase}, com legitimidade final de ${facts.legitimacyEnd}%${electionSegment} e ${facts.decreesAppliedCount} ${decWord}.`;

  const relSummary =
    facts.topReligionsEnd.length > 0
      ? facts.topReligionsEnd.map((r) => `${r.religion} (${formatNum(r.pct, 0)}%)`).join(', ')
      : 'sem registros ativos';
  const evWord = pluralPt(facts.globalEventsCount, 'evento global', 'eventos globais');
  const s6 = `Ao longo do período ${pluralPt(facts.globalEventsCount, 'ocorreu', 'ocorreram')} ${facts.globalEventsCount} ${evWord}, e ao final a composição religiosa concentrou-se em ${relSummary}.`;

  if (facts.survivingLineagesCount !== null && facts.totalLineagesCount !== null) {
    const descCount = facts.topLineageDescendants ?? 0;
    const descWord = pluralPt(descCount, 'descendente vivo', 'descendentes vivos');
    const topLine =
      facts.topLineageName && descCount > 0
        ? `, lideradas por ${facts.topLineageName} (${descCount} ${descWord})`
        : '';
    const s7 = `Entre as ${facts.totalLineagesCount} linhagens originais do Ano 0, ${facts.survivingLineagesCount} chegaram com descendentes vivos ao Ano ${facts.endYear}${topLine}.`;
    return `${s1} ${s2} ${s3} ${s4} ${s5} ${s6} ${s7}`;
  }

  return `${s1} ${s2} ${s3} ${s4} ${s5} ${s6}`;
}
