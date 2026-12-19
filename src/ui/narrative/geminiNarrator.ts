import type { ComparatorFullReport, MonteCarloFullReport } from './advancedReports';
import {
  generateTemplateComparatorSummary,
  generateTemplateMonteCarloSummary,
} from './advancedReports';
import type { BiographyFacts, DiaryFacts, ScenarioSummaryFacts } from './factExtractor';
import {
  generateTemplateBiography,
  generateTemplateDiary,
  generateTemplateScenarioSummary,
} from './templateNarrator';

export type GeminiNarrativeModel =
  | 'gemini-3.5-flash-lite'
  | 'gemini-4-hydrogen'
  | 'gemini-3.1-flash-lite';

export const GEMINI_MODEL_OPTIONS: ReadonlyArray<{
  id: GeminiNarrativeModel;
  labelPt: string;
}> = [
  { id: 'gemini-3.5-flash-lite', labelPt: 'Gemini 3.5 Flash-Lite (Rápido / econômico)' },
  { id: 'gemini-4-hydrogen', labelPt: 'Gemini 4 Hydrogen (Equilibrado)' },
  { id: 'gemini-3.1-flash-lite', labelPt: 'Gemini 3.1 Flash-Lite (Ultra leve)' },
];

export type NarrativeSource = 'gemini' | 'template';

export interface NarrativeResult {
  text: string;
  source: NarrativeSource;
  model?: GeminiNarrativeModel;
  fallbackReason?: string;
}

export interface GeminiCallRequest {
  apiKey: string;
  model: GeminiNarrativeModel;
  systemInstruction: string;
  prompt: string;
  maxOutputTokens: number;
}

export type GeminiTextCaller = (req: GeminiCallRequest) => Promise<string>;

export const defaultGeminiCaller: GeminiTextCaller = async (req) => {
  const apiKey = req.apiKey.trim();
  const { GoogleGenAI } = await import('@google/genai');
  const client = new GoogleGenAI({ apiKey });

  let primaryErr: unknown;
  try {
    const interaction = await client.interactions.create({
      model: req.model,
      input: req.prompt,
      system_instruction: req.systemInstruction,
      generation_config: {
        temperature: 0.45,
        max_output_tokens: req.maxOutputTokens,
      },
    });
    const text = interaction.output_text?.trim() ?? '';
    if (text) return text;
  } catch (err) {
    primaryErr = err;
  }

  try {
    const response = await client.models.generateContent({
      model: req.model,
      contents: req.prompt,
      config: {
        systemInstruction: req.systemInstruction,
        temperature: 0.45,
        maxOutputTokens: req.maxOutputTokens,
      },
    });
    return response.text?.trim() ?? '';
  } catch (fallbackErr) {
    const primaryDetail = primaryErr ? extractGeminiErrorDetail(primaryErr) : '';
    const fallbackDetail = extractGeminiErrorDetail(fallbackErr);
    const chosen =
      fallbackDetail &&
      (!primaryDetail || primaryDetail.includes('httpMeta') || fallbackDetail.length > 25)
        ? fallbackDetail
        : primaryDetail || fallbackDetail;
    throw new Error(chosen);
  }
};

const STRICT_GROUNDING_RULE = [
  'Escreva exclusivamente em português do Brasil (pt-BR).',
  'PROIBIÇÃO ABSOLUTA: nunca invente números, valores monetários, datas, idades, causas, profissões, nomes ou eventos que não estejam explicitamente presentes nos fatos JSON fornecidos.',
  'Use somente os fatos do snapshot atual, do snapshot anterior e dos eventos listados.',
  'Responda apenas com o texto final, sem títulos, sem markdown e sem listas.',
].join(' ');

export function extractGeminiErrorDetail(err: unknown): string {
  const obj = typeof err === 'object' && err !== null ? (err as Record<string, unknown>) : null;
  const causeObj =
    obj && typeof obj.cause === 'object' && obj.cause !== null
      ? (obj.cause as Record<string, unknown>)
      : null;

  const rawMessage = err instanceof Error ? err.message : String(err);
  const statusFromMsg = /^(\d{3})\b/.exec(rawMessage.trim())?.[1];
  const rawStatus =
    obj?.statusCode ?? obj?.status ?? causeObj?.statusCode ?? causeObj?.status ?? statusFromMsg;
  const statusNum = rawStatus !== undefined ? Number(rawStatus) : undefined;
  const statusPrefix =
    statusNum && Number.isFinite(statusNum) ? `HTTP ${statusNum}` : '';

  const directErrorObj =
    (obj?.error as Record<string, unknown> | undefined) ??
    ((obj?.data$ as Record<string, unknown> | undefined)?.error as Record<string, unknown> | undefined) ??
    (causeObj?.error as Record<string, unknown> | undefined) ??
    ((causeObj?.data$ as Record<string, unknown> | undefined)?.error as Record<string, unknown> | undefined);

  let apiMessage =
    typeof directErrorObj?.message === 'string' ? directErrorObj.message.trim() : '';
  let apiStatus =
    typeof directErrorObj?.status === 'string' ? directErrorObj.status.trim() : '';

  if (!apiMessage) {
    for (const candidate of [obj?.body, causeObj?.body]) {
      if (typeof candidate !== 'string' || !candidate.trim()) continue;
      try {
        const parsed = JSON.parse(candidate) as {
          error?: { message?: string; status?: string };
        };
        if (typeof parsed?.error?.message === 'string' && parsed.error.message.trim()) {
          apiMessage = parsed.error.message.trim();
          if (typeof parsed.error.status === 'string') {
            apiStatus = parsed.error.status.trim();
          }
          break;
        }
      } catch {
        // Non-JSON body (e.g., plain text or HTML); inspect cleaned text below
        const stripped = candidate.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
        if (stripped && !stripped.includes('httpMeta')) {
          apiMessage = stripped.slice(0, 220);
          break;
        }
      }
    }
  }

  if (apiMessage && !apiMessage.startsWith('API error occurred:')) {
    const label = statusPrefix
      ? apiStatus
        ? `${statusPrefix} (${apiStatus})`
        : statusPrefix
      : apiStatus;
    return (label ? `${label}: ${apiMessage}` : apiMessage).slice(0, 260);
  }

  const cleanedRaw = rawMessage
    .replace(/\bAPI error occurred:\s*\{.*"httpMeta".*\}/gi, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (statusNum === 403 && (!cleanedRaw || cleanedRaw === '403')) {
    return 'HTTP 403 (acesso negado — verifique se a chave foi criada no Google AI Studio, sem restrição de HTTP Referrer para localhost, e se o modelo está liberado na sua conta)';
  }

  if (cleanedRaw && cleanedRaw !== String(statusNum ?? '')) {
    const out =
      statusPrefix && !cleanedRaw.startsWith(String(statusNum))
        ? `${statusPrefix}: ${cleanedRaw}`
        : cleanedRaw;
    return out.slice(0, 260);
  }

  return statusPrefix || 'Erro desconhecido na chamada Gemini';
}

function errorToPtMessage(err: unknown): string {
  const detail = extractGeminiErrorDetail(err);
  return detail
    ? `Falha na API Gemini (${detail}); exibindo template local.`
    : 'Falha na API Gemini; exibindo template local.';
}

export async function testGeminiConnection(
  apiKey: string,
  model: GeminiNarrativeModel = 'gemini-3.5-flash-lite',
  caller: GeminiTextCaller = defaultGeminiCaller
): Promise<{ ok: boolean; detailPt: string }> {
  const cleanKey = apiKey.trim();
  if (!cleanKey) {
    return { ok: false, detailPt: 'Informe uma chave da Gemini API antes de testar.' };
  }
  try {
    const text = await caller({
      apiKey: cleanKey,
      model,
      systemInstruction: 'Responda apenas OK.',
      prompt: 'Teste de conectividade: responda OK.',
      maxOutputTokens: 24,
    });
    if (!text.trim()) {
      return { ok: false, detailPt: 'A API respondeu sem conteúdo de texto.' };
    }
    return { ok: true, detailPt: `Conexão confirmada com ${model}.` };
  } catch (err) {
    return { ok: false, detailPt: extractGeminiErrorDetail(err) };
  }
}

async function runWithFallback(
  templateFallback: () => string,
  opts: {
    apiKey?: string;
    model?: GeminiNarrativeModel;
    caller?: GeminiTextCaller;
    systemInstruction: string;
    prompt: string;
    maxOutputTokens: number;
  }
): Promise<NarrativeResult> {
  const cleanKey = opts.apiKey?.trim() ?? '';
  const model = opts.model ?? 'gemini-3.5-flash-lite';
  if (!cleanKey) {
    return { text: templateFallback(), source: 'template' };
  }

  const caller = opts.caller ?? defaultGeminiCaller;
  try {
    const output = (
      await caller({
        apiKey: cleanKey,
        model,
        systemInstruction: opts.systemInstruction,
        prompt: opts.prompt,
        maxOutputTokens: opts.maxOutputTokens,
      })
    ).trim();

    if (!output) {
      return {
        text: templateFallback(),
        source: 'template',
        fallbackReason: 'Resposta vazia da API Gemini; exibindo template local.',
      };
    }

    return { text: output, source: 'gemini', model };
  } catch (err) {
    return {
      text: templateFallback(),
      source: 'template',
      fallbackReason: errorToPtMessage(err),
    };
  }
}

export function generateDiaryNarrative(
  facts: DiaryFacts,
  opts: {
    apiKey?: string;
    model?: GeminiNarrativeModel;
    caller?: GeminiTextCaller;
  } = {}
): Promise<NarrativeResult> {
  const systemInstruction = [
    STRICT_GROUNDING_RULE,
    'Você é o(a) narrador(a) do diário pessoal de um habitante em uma cidade simulada.',
    'Escreva exatamente 2 a 3 frases curtas na PRIMEIRA PESSOA ("eu", "meu", "minha"), com tom humano e realista, comentando apenas os fatos reais deste ano e a mudança em relação ao ano anterior.',
  ].join(' ');

  const prompt = `Fatos verificados deste ano e do anterior (JSON):\n${JSON.stringify(facts)}`;

  return runWithFallback(() => generateTemplateDiary(facts), {
    ...opts,
    systemInstruction,
    prompt,
    maxOutputTokens: 260,
  });
}

export function generateBiographyNarrative(
  facts: BiographyFacts,
  opts: {
    apiKey?: string;
    model?: GeminiNarrativeModel;
    caller?: GeminiTextCaller;
  } = {}
): Promise<NarrativeResult> {
  const systemInstruction = [
    STRICT_GROUNDING_RULE,
    'Você escreve uma biografia póstuma concisa na TERCEIRA PESSOA para um habitante que faleceu na simulação.',
    'Escreva de 3 a 5 frases objetivas e respeitosas resumindo origem, trajetória de renda/patrimônio, família, marcos reais e circunstância do óbito.',
  ].join(' ');

  const prompt = `Fatos verificados da vida completa (JSON):\n${JSON.stringify(facts)}`;

  return runWithFallback(() => generateTemplateBiography(facts), {
    ...opts,
    systemInstruction,
    prompt,
    maxOutputTokens: 340,
  });
}

export function generateScenarioSummaryNarrative(
  facts: ScenarioSummaryFacts,
  opts: {
    apiKey?: string;
    model?: GeminiNarrativeModel;
    caller?: GeminiTextCaller;
  } = {}
): Promise<NarrativeResult> {
  const systemInstruction = [
    STRICT_GROUNDING_RULE,
    'Você é um analista social resumindo uma execução completa do Sandbox da Humanidade.',
    'Escreva exatamente de 5 a 8 frases articuladas cobrindo população, economia e desigualdade (Gini), bem-estar/saúde/fertilidade, ambiente, política e legitimidade, eventos globais e linhagens sobreviventes (se informadas).',
  ].join(' ');

  const prompt = `Fatos verificados do cenário (JSON):\n${JSON.stringify(facts)}`;

  return runWithFallback(() => generateTemplateScenarioSummary(facts), {
    ...opts,
    systemInstruction,
    prompt,
    maxOutputTokens: 520,
  });
}

export function generateComparatorNarrative(
  report: ComparatorFullReport,
  opts: {
    apiKey?: string;
    model?: GeminiNarrativeModel;
    caller?: GeminiTextCaller;
  } = {}
): Promise<NarrativeResult> {
  const systemInstruction = [
    STRICT_GROUNDING_RULE,
    'Você é um cientista político e economista comparando dois cenários lado a lado no Sandbox da Humanidade.',
    'Escreva exatamente de 5 a 8 frases objetivas analisando a nota do cenário (0–10), os pilares com maior diferença, trade-offs entre PIB/crescimento, desigualdade (Gini), bem-estar/saúde, meio ambiente e estabilidade institucional.',
  ].join(' ');

  const compactPayload = {
    seed: report.seed,
    winner: report.winnerLabelPt,
    sideA: {
      label: report.sideA.label,
      finalYear: report.sideA.finalYear,
      overallScore: report.sideA.score.overall,
      grade: report.sideA.score.gradeLabelPt,
      alignment: report.sideA.alignmentPt,
      regimeChanges: report.sideA.regimeChangesCount,
    },
    sideB: {
      label: report.sideB.label,
      finalYear: report.sideB.finalYear,
      overallScore: report.sideB.score.overall,
      grade: report.sideB.score.gradeLabelPt,
      alignment: report.sideB.alignmentPt,
      regimeChanges: report.sideB.regimeChangesCount,
    },
    pillars: report.pillarComparisons,
    metrics: report.metricComparisons.map((m) => ({
      label: m.label,
      finalA: m.finalA,
      finalB: m.finalB,
      delta: m.deltaText,
      meanA: m.meanA,
      meanB: m.meanB,
    })),
  };

  const prompt = `Dados comparativos verificados (JSON):\n${JSON.stringify(compactPayload)}`;

  return runWithFallback(() => generateTemplateComparatorSummary(report), {
    ...opts,
    systemInstruction,
    prompt,
    maxOutputTokens: 580,
  });
}

export function generateMonteCarloNarrative(
  report: MonteCarloFullReport,
  opts: {
    apiKey?: string;
    model?: GeminiNarrativeModel;
    caller?: GeminiTextCaller;
  } = {}
): Promise<NarrativeResult> {
  const systemInstruction = [
    STRICT_GROUNDING_RULE,
    'Você é um estatístico e analista de sistemas sociais interpretando uma simulação Monte Carlo multi-sementes do Sandbox da Humanidade.',
    'Escreva exatamente de 5 a 8 frases objetivas analisando a média, mediana (p50), dispersão (p10–p90 e desvio padrão) da nota do cenário (0–10), taxa de sobrevivência e estabilidade institucional, pilares mais fortes/fracos e incerteza das principais métricas.',
  ].join(' ');

  const compactPayload = {
    scenario: report.scenarioNamePt,
    environment: report.environmentNamePt,
    runs: report.runs,
    years: report.years,
    overallScore: report.overallScore,
    grade: report.gradeLabelPt,
    survivalPct: report.survivalPct,
    regimeStabilityPct: report.regimeStabilityPct,
    avgRegimeChanges: report.avgRegimeChanges,
    avgGlobalEvents: report.avgGlobalEvents,
    finalRegimes: report.finalRegimes,
    pillars: report.pillars,
    finalDistribution: report.distributionRows,
  };

  const prompt = `Resumo estatístico Monte Carlo verificado (JSON):\n${JSON.stringify(compactPayload)}`;

  return runWithFallback(() => generateTemplateMonteCarloSummary(report), {
    ...opts,
    systemInstruction,
    prompt,
    maxOutputTokens: 580,
  });
}
