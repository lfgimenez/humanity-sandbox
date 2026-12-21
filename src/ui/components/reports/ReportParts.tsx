import { Check, ChevronDown, Copy, Download, Sheet } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { Button } from '../../primitives/Button';
import { CSV_BOM } from '../../narrative/reportExport';
import { triggerFileDownload } from '../../utils/scenarioIO';

/** R14: as cinco linhas que resumem o relatório, no topo. */
export const ReportSummary: React.FC<{ lines: readonly string[] }> = ({ lines }) =>
  lines.length === 0 ? null : (
    <section aria-label="Resumo" className="rounded-card border border-accent/30 bg-accent/10 p-4">
      <h3 className="text-[11px] font-bold uppercase tracking-wider text-accent">Resumo</h3>
      <ul className="m-0 mt-2 grid list-none gap-1.5 p-0 text-[13px] leading-relaxed text-ink">
        {lines.map((line) => (
          <li key={line} className="flex gap-2">
            <span aria-hidden="true" className="mt-2 h-1 w-1 shrink-0 rounded-full bg-accent" />
            <span>{line}</span>
          </li>
        ))}
      </ul>
    </section>
  );

/** R14: seção recolhível. Abre aberta; o leitor fecha o que não quer ler. */
export const ReportSection: React.FC<{
  title: string;
  subtitle?: string;
  defaultOpen?: boolean;
  children: React.ReactNode;
}> = ({ title, subtitle, defaultOpen = true, children }) => (
  <details open={defaultOpen} className="group rounded-card border border-border bg-surface">
    <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-3.5 py-2.5 [&::-webkit-details-marker]:hidden">
      <span>
        <span className="block text-[11px] font-bold uppercase tracking-wider text-muted">{title}</span>
        {subtitle && <span className="mt-0.5 block text-[12px] text-muted">{subtitle}</span>}
      </span>
      <ChevronDown aria-hidden="true" className="h-4 w-4 shrink-0 text-muted transition group-open:rotate-180" />
    </summary>
    <div className="space-y-2 border-t border-border px-3.5 py-3 text-[13px]">{children}</div>
  </details>
);

/** R14: copiar e baixar o Markdown, e baixar as tabelas em CSV. */
export const ReportExportBar: React.FC<{
  baseName: string;
  markdown: () => string;
  csv?: () => string;
}> = ({ baseName, markdown, csv }) => {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const t = window.setTimeout(() => setCopied(false), 2000);
    return () => window.clearTimeout(t);
  }, [copied]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(markdown());
      setCopied(true);
    } catch {
      // Área de transferência indisponível.
    }
  };

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button onClick={() => void copy()}>
        {copied ? <Check className="h-3.5 w-3.5 text-good" aria-hidden="true" /> : <Copy className="h-3.5 w-3.5" aria-hidden="true" />}
        {copied ? 'Copiado' : 'Copiar (.md)'}
      </Button>
      <Button onClick={() => triggerFileDownload(`${baseName}.md`, markdown(), 'text/markdown;charset=utf-8')}>
        <Download className="h-3.5 w-3.5" aria-hidden="true" />
        Baixar (.md)
      </Button>
      {csv && (
        <Button onClick={() => triggerFileDownload(`${baseName}.csv`, `${CSV_BOM}${csv()}`, 'text/csv;charset=utf-8')}>
          <Sheet className="h-3.5 w-3.5" aria-hidden="true" />
          Tabelas (.csv)
        </Button>
      )}
    </div>
  );
};
