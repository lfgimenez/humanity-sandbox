import { CheckCircle2, Eye, EyeOff, KeyRound, Loader2, PlugZap, Trash2, XCircle } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import type { NarrativeController } from '../../hooks/useNarrative';
import {
  GEMINI_MODEL_OPTIONS,
  type GeminiNarrativeModel,
  testGeminiConnection,
} from '../../narrative/geminiNarrator';

interface GeminiKeyPanelProps {
  idPrefix: string;
  narrative: NarrativeController;
  onBackToReport: () => void;
  /** Mostra a opção de gerar o diário automaticamente com o Gemini (só no relatório do cenário). */
  showAutoDiary?: boolean;
}

export const GeminiKeyPanel: React.FC<GeminiKeyPanelProps> = ({
  idPrefix,
  narrative,
  onBackToReport,
  showAutoDiary = false,
}) => {
  const [showKey, setShowKey] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; detailPt: string } | null>(null);

  useEffect(() => {
    setTestResult(null);
  }, [narrative.apiKey, narrative.model]);

  const handleTest = async () => {
    setTesting(true);
    setTestResult(null);
    const res = await testGeminiConnection(narrative.apiKey, narrative.model);
    setTestResult(res);
    setTesting(false);
  };

  return (
    <section className="space-y-3 rounded-xl border border-border bg-raised p-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <KeyRound className="h-4 w-4 text-warn" />
          <h3 className="text-[11px] font-bold uppercase tracking-wider text-ink">
            Chave do Gemini, opcional (fica só na memória)
          </h3>
        </div>
        <span
          className={`rounded-full px-2 py-0.5 text-[13px] font-semibold ${
            narrative.hasApiKey
              ? 'bg-good/15 text-good'
              : 'bg-border text-muted'
          }`}
        >
          {narrative.hasApiKey ? 'Chave ativa na sessão' : 'Modo offline (templates)'}
        </span>
      </div>

      <p className="text-[13px] leading-relaxed text-muted">
        Sem chave de API, todos os relatórios funcionam com templates determinísticos locais. Se
        informada, a chave fica <strong>exclusivamente na memória RAM desta aba</strong> (nunca
        gravada em armazenamento do navegador nem exportada).
      </p>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div>
          <label
            htmlFor={`${idPrefix}-gemini-key`}
            className="mb-1 block text-[13px] font-semibold text-ink"
          >
            Chave do Gemini
          </label>
          <div className="flex items-center gap-1">
            <input
              id={`${idPrefix}-gemini-key`}
              type={showKey ? 'text' : 'password'}
              value={narrative.apiKey}
              onChange={(e) => narrative.setApiKey(e.target.value)}
              placeholder="AIza..."
              autoComplete="off"
              className="w-full rounded-lg border border-control bg-surface px-2.5 py-1.5 text-[13px] text-ink focus:border-accent focus:outline-none"
            />
            <button
              type="button"
              onClick={() => setShowKey((s) => !s)}
              aria-label={showKey ? 'Ocultar chave' : 'Mostrar chave'}
              className="rounded-lg border border-border bg-surface p-1.5 text-muted hover:bg-raised"
            >
              {showKey ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
            </button>
            {narrative.hasApiKey && (
              <button
                type="button"
                onClick={() => narrative.setApiKey('')}
                aria-label="Limpar chave da sessão"
                className="rounded-lg border border-bad/40 bg-surface p-1.5 text-bad hover:bg-bad/10"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>

        <div>
          <label
            htmlFor={`${idPrefix}-gemini-model`}
            className="mb-1 block text-[13px] font-semibold text-ink"
          >
            Modelo Gemini
          </label>
          <select
            id={`${idPrefix}-gemini-model`}
            value={narrative.model}
            onChange={(e) => narrative.setModel(e.target.value as GeminiNarrativeModel)}
            className="w-full rounded-lg border border-control bg-surface px-2.5 py-1.5 text-[13px] text-ink focus:border-accent focus:outline-none"
          >
            {GEMINI_MODEL_OPTIONS.map((opt) => (
              <option key={opt.id} value={opt.id}>
                {opt.labelPt}
              </option>
            ))}
          </select>
        </div>
      </div>

      {showAutoDiary && (
        <label className="flex cursor-pointer items-center gap-2 text-[13px] text-ink">
          <input
            type="checkbox"
            checked={narrative.autoGeminiForPinned}
            onChange={(e) => narrative.setAutoGeminiForPinned(e.target.checked)}
            className="h-3.5 w-3.5 rounded border-border text-accent focus:ring-accent"
          />
          <span>
            Gerar diário automaticamente com Gemini ao inspecionar personagens acompanhados (apenas quando pausado)
          </span>
        </label>
      )}

      <div className="space-y-1.5 text-[13px] leading-relaxed text-muted">
        <p>
          Crie a chave no <strong>Google AI Studio</strong> e restrinja o uso dela ao endereço em que
          este app está publicado (restrição por HTTP referrer). Uma chave sem restrição vale em
          qualquer site.
        </p>
        <p>
          Com a chave ativa, os fatos da simulação (cenário, indicadores, eventos e dados de
          personagens) são <strong>enviados ao Google</strong> para gerar o texto. Sem chave, nada sai
          do seu navegador.
        </p>
      </div>

      {testResult && (
        <div
          role="status"
          className={`flex items-start gap-2 rounded-lg border px-3 py-2 text-[13px] ${
            testResult.ok
              ? 'border-good/40 bg-good/10 text-good'
              : 'border-bad/40 bg-bad/10 text-bad'
          }`}
        >
          {testResult.ok ? (
            <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          ) : (
            <XCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          )}
          <span>{testResult.detailPt}</span>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2 pt-1">
        <button
          type="button"
          onClick={onBackToReport}
          className="rounded-lg bg-accent px-3 py-1.5 text-[13px] font-semibold text-on-accent hover:bg-accent"
        >
          Voltar ao Relatório
        </button>
        <button
          type="button"
          disabled={!narrative.hasApiKey || testing}
          onClick={() => void handleTest()}
          className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface px-3 py-1.5 text-[13px] font-semibold text-ink hover:bg-raised disabled:cursor-not-allowed disabled:opacity-50"
        >
          {testing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <PlugZap className="h-3.5 w-3.5" />}
          {testing ? 'Testando...' : 'Testar conexão'}
        </button>
      </div>
    </section>
  );
};
