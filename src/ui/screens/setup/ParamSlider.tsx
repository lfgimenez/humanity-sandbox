import React, { useId } from 'react';
import { formatNum } from '../../utils/format';

interface ParamSliderProps {
  label: string;
  value: number;
  /** Valor do modelo pronto: aparece como marca na trilha. */
  reference: number | null;
  effect: string;
  min?: number;
  max?: number;
  step?: number;
  isMultiplier?: boolean;
  onChange: (value: number) => void;
}

function show(v: number, isMultiplier: boolean): string {
  return isMultiplier ? `${formatNum(v, 2)}×` : `${Math.round(v * 100)}%`;
}

/** Controle com a marca do valor do modelo e uma frase do que ele faz (D-03). */
export const ParamSlider: React.FC<ParamSliderProps> = ({
  label,
  value,
  reference,
  effect,
  min = 0,
  max = 1,
  step = 0.05,
  isMultiplier = false,
  onChange,
}) => {
  const id = useId();
  const changed = reference !== null && Math.abs(value - reference) > 1e-9;
  const markLeft = reference === null ? 0 : ((reference - min) / (max - min)) * 100;
  return (
    <div className="grid gap-1 rounded-control border border-border p-3">
      <div className="flex items-baseline justify-between gap-2">
        <label htmlFor={id} className="text-[13px] font-medium text-ink">
          {label}
        </label>
        <span className={`num text-[14px] ${changed ? 'font-semibold text-accent' : 'text-ink'}`}>
          {show(value, isMultiplier)}
        </span>
      </div>
      <div className="relative flex min-h-9 items-center">
        <input
          id={id}
          type="range"
          min={min}
          max={max}
          step={step}
          value={value}
          aria-valuetext={show(value, isMultiplier)}
          onChange={(e) => onChange(Number(e.target.value))}
          className="relative z-10 h-1.5 w-full cursor-pointer accent-accent"
        />
        {reference !== null && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 h-4 w-0.5 -translate-y-1/2 bg-muted"
            style={{ left: `calc(${markLeft}% * 0.96 + 2%)` }}
          />
        )}
      </div>
      <div className="grid gap-0.5 text-[12px] text-muted">
        {effect && <span>{effect}</span>}
        {reference !== null && <span className="num">modelo {show(reference, isMultiplier)}</span>}
      </div>
    </div>
  );
};
