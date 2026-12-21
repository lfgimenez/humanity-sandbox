import React, { useEffect, useId } from 'react';
import { cx } from './cx';

export interface TabItem<T extends string = string> {
  id: T;
  label: string;
  icon?: React.ReactNode;
  badge?: React.ReactNode;
}

export interface TabsProps<T extends string = string> {
  items: ReadonlyArray<TabItem<T>>;
  value: T;
  onChange: (id: T) => void;
  ariaLabel: string;
  /** Prefixo dos ids; o painel correspondente usa `${idBase}-panel-${id}`. */
  idBase?: string;
  size?: 'md' | 'touch';
  /** 'line' sublinha a aba ativa; 'segmented' desenha botões lado a lado. */
  variant?: 'line' | 'segmented' | 'pill';
  /** 'stretch' divide a largura em partes iguais; 'natural' dá a cada aba o mesmo recuo e a mesma distância, qualquer que seja o rótulo. */
  layout?: 'stretch' | 'natural';
  className?: string;
}

export function tabId(idBase: string, id: string): string {
  return `${idBase}-tab-${id}`;
}
export function panelId(idBase: string, id: string): string {
  return `${idBase}-panel-${id}`;
}

export function Tabs<T extends string = string>({
  items,
  value,
  onChange,
  ariaLabel,
  idBase,
  size = 'md',
  variant = 'line',
  layout = 'stretch',
  className,
}: TabsProps<T>): React.ReactElement {
  const autoId = useId();
  const base = idBase ?? autoId;

  // Em barra que rola (celular), a aba ativa nunca fica fora da vista.
  useEffect(() => {
    document.getElementById(tabId(base, value))?.scrollIntoView?.({ inline: 'nearest', block: 'nearest' });
  }, [base, value]);

  const onKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, index: number) => {
    let next = index;
    if (e.key === 'ArrowRight') next = (index + 1) % items.length;
    else if (e.key === 'ArrowLeft') next = (index - 1 + items.length) % items.length;
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = items.length - 1;
    else return;
    e.preventDefault();
    const item = items[next]!;
    onChange(item.id);
    document.getElementById(tabId(base, item.id))?.focus();
  };

  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={cx(
        'flex',
        layout === 'natural' && 'gap-1',
        variant === 'line'
          ? 'border-b border-border'
          : variant === 'pill'
            ? 'gap-0.5'
            : 'gap-1 rounded-control border border-border p-0.5',
        className
      )}
    >
      {items.map((item, i) => {
        const active = item.id === value;
        return (
          <button
            key={item.id}
            id={tabId(base, item.id)}
            type="button"
            role="tab"
            aria-selected={active}
            aria-controls={panelId(base, item.id)}
            tabIndex={active ? 0 : -1}
            onClick={() => onChange(item.id)}
            onKeyDown={(e) => onKeyDown(e, i)}
            className={cx(
              'flex items-center justify-center gap-1.5 whitespace-nowrap px-3 text-[13px] font-medium transition',
              variant === 'pill' ? 'flex-none max-sm:px-1.5' : layout === 'natural' ? 'flex-none px-4' : 'flex-1',
              size === 'touch' ? 'min-h-11' : 'min-h-9',
              variant === 'line'
                ? cx(
                    '-mb-px border-b-2',
                    active
                      ? 'border-accent text-ink'
                      : 'border-transparent text-muted hover:text-ink'
                  )
                : variant === 'pill'
                  ? cx(
                      'rounded-control',
                      active ? 'bg-raised font-semibold text-ink' : 'text-muted hover:text-ink'
                    )
                  : cx(
                      'rounded-control',
                      active ? 'bg-accent text-on-accent' : 'text-muted hover:text-ink'
                    )
            )}
          >
            {item.icon}
            <span className="truncate">{item.label}</span>
            {item.badge}
          </button>
        );
      })}
    </div>
  );
}

export const TabPanel: React.FC<{
  idBase: string;
  id: string;
  active: boolean;
  className?: string;
  children: React.ReactNode;
}> = ({ idBase, id, active, className, children }) =>
  active ? (
    <div
      role="tabpanel"
      id={panelId(idBase, id)}
      aria-labelledby={tabId(idBase, id)}
      tabIndex={0}
      className={className}
    >
      {children}
    </div>
  ) : null;
