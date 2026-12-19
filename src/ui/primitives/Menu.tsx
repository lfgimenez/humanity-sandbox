import React from 'react';
import { cx } from './cx';
import { Popover, type PopoverProps } from './Popover';

export interface MenuItemSpec {
  key: string;
  label: string;
  hint?: string;
  icon?: React.ReactNode;
  /** Item de alternância: mostra o estado. */
  pressed?: boolean;
  disabled?: boolean;
  onSelect: () => void;
}

export interface MenuProps {
  label: string;
  trigger: PopoverProps['trigger'];
  items: ReadonlyArray<MenuItemSpec | 'separator'>;
  align?: 'start' | 'end';
  /** Mantém o menu aberto depois de escolher (alternâncias). */
  keepOpenOnSelect?: boolean;
  panelClassName?: string;
}

/** Menu de ações sobre o Popover: Esc e clique fora fecham. */
export const Menu: React.FC<MenuProps> = ({
  label,
  trigger,
  items,
  align = 'end',
  keepOpenOnSelect = false,
  panelClassName,
}) => (
  <Popover label={label} trigger={trigger} align={align} panelClassName={cx('w-64 p-1!', panelClassName)}>
    {(close) => (
      <ul className="flex flex-col" role="list">
        {items.map((it, i) =>
          it === 'separator' ? (
            <li key={`sep-${i}`} role="separator" className="my-1 border-t border-border" />
          ) : (
            <li key={it.key}>
              <button
                type="button"
                disabled={it.disabled}
                aria-pressed={it.pressed}
                onClick={() => {
                  it.onSelect();
                  if (!keepOpenOnSelect) close();
                }}
                className="flex min-h-9 w-full items-center gap-2 rounded-control px-2 py-1.5 text-left text-[13px] text-ink transition hover:bg-raised disabled:opacity-50"
              >
                {it.icon}
                <span className="min-w-0 flex-1">
                  <span className="block">{it.label}</span>
                  {it.hint && <span className="block text-[12px] text-muted">{it.hint}</span>}
                </span>
                {it.pressed !== undefined && (
                  <span className="num text-[12px] text-muted">{it.pressed ? 'ligado' : 'desligado'}</span>
                )}
              </button>
            </li>
          )
        )}
      </ul>
    )}
  </Popover>
);
