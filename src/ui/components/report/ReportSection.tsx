import React from 'react';

/** Seção do relatório que abre e fecha (R14). Aberta por padrão. */
export const ReportSection: React.FC<{
  id: string;
  title: string;
  aside?: React.ReactNode;
  defaultOpen?: boolean;
  children: React.ReactNode;
}> = ({ id, title, aside, defaultOpen = true, children }) => (
  <details
    id={id}
    open={defaultOpen}
    className="group rounded-xl border border-border bg-surface p-3.5 text-[13px]"
  >
    <summary className="flex cursor-pointer list-none items-center justify-between gap-2 [&::-webkit-details-marker]:hidden">
      <h3 className="m-0 text-[11px] font-bold uppercase tracking-wider text-muted">
        <span aria-hidden="true" className="mr-1.5 inline-block transition group-open:rotate-90">
          ›
        </span>
        {title}
      </h3>
      {aside && <span className="text-[13px] text-muted">{aside}</span>}
    </summary>
    <div className="mt-2.5">{children}</div>
  </details>
);
