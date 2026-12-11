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
}

export const GeminiKeyPanel: React.FC<GeminiKeyPanelProps> = ({
  idPrefix,
  narrative,
  onBackToReport,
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
    <section className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-950/40">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <KeyRound className="h-4 w-4 text-amber-500" />
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
            Gemini API Opcional (apenas em memória)
          </h3>
        </div>
        <span
          className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
            narrative.hasApiKey
              ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
              : 'bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
          }`}
        >
          {narrative.hasApiKey ? 'Chave ativa na sessão' : 'Modo offline (templates)'}
        </span>
      </div>

      <p className="text-[11px] leading-relaxed text-slate-600 dark:text-slate-400">
        Sem chave de API, todos os relatórios funcionam com templates determinísticos locais. Se
        informada, a chave fica <strong>exclusivamente na memória RAM desta aba</strong> (nunca
        gravada em armazenamento do navegador nem exportada).
      </p>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div>
          <label
            htmlFor={`${idPrefix}-gemini-key`}
            className="mb-1 block text-[11px] font-semibold text-slate-700 dark:text-slate-300"
          >
            Chave da Gemini API
          </label>
          <div className="flex items-center gap-1">
            <input
              id={`${idPrefix}-gemini-key`}
              type={showKey ? 'text' : 'password'}
              value={narrative.apiKey}
              onChange={(e) => narrative.setApiKey(e.target.value)}
              placeholder="AIza..."
              autoComplete="off"
              className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            />
            <button
              type="button"
              onClick={() => setShowKey((s) => !s)}
              aria-label={showKey ? 'Ocultar chave' : 'Mostrar chave'}
              className="rounded-lg border border-slate-300 bg-white p-1.5 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              {showKey ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
            </button>
            {narrative.hasApiKey && (
              <button
                type="button"
                onClick={() => narrative.setApiKey('')}
                aria-label="Limpar chave da sessão"
                className="rounded-lg border border-rose-500/40 bg-white p-1.5 text-rose-600 hover:bg-rose-500/10 dark:bg-slate-900 dark:text-rose-400"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>

        <div>
          <label
            htmlFor={`${idPrefix}-gemini-model`}
            className="mb-1 block text-[11px] font-semibold text-slate-700 dark:text-slate-300"
          >
            Modelo Gemini
          </label>
          <select
            id={`${idPrefix}-gemini-model`}
            value={narrative.model}
            onChange={(e) => narrative.setModel(e.target.value as GeminiNarrativeModel)}
            className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
          >
            {GEMINI_MODEL_OPTIONS.map((opt) => (
              <option key={opt.id} value={opt.id}>
                {opt.labelPt}
              </option>
            ))}
          </select>
        </div>
      </div>

      <p className="text-[11px] leading-relaxed text-slate-600 dark:text-slate-400">
        Dica: utilize uma chave criada no <strong>Google AI Studio</strong> sem restrições de HTTP
        Referrer que bloqueiem <code className="rounded bg-slate-200 px-1 dark:bg-slate-800">localhost</code>.
      </p>

      {testResult && (
        <div
          role="status"
          className={`flex items-start gap-2 rounded-lg border px-3 py-2 text-[11px] ${
            testResult.ok
              ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
              : 'border-rose-500/40 bg-rose-500/10 text-rose-700 dark:text-rose-300'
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
          className="rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-500"
        >
          Voltar ao Relatório
        </button>
        <button
          type="button"
          disabled={!narrative.hasApiKey || testing}
          onClick={() => void handleTest()}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
        >
          {testing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <PlugZap className="h-3.5 w-3.5" />}
          {testing ? 'Testando...' : 'Testar conexão'}
        </button>
      </div>
    </section>
  );
};
