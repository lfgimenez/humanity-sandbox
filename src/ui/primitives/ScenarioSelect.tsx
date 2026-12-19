import React from 'react';
import { SCENARIO_CATEGORY_ORDER, SCENARIO_PRESETS } from '../../scenarios/presets';
import { Select, type SelectProps } from './Select';

/** Opções agrupadas por categoria. Fonte única da lista de modelos prontos. */
export const ScenarioPresetOptions: React.FC = () => (
  <>
    {SCENARIO_CATEGORY_ORDER.map((cat) => {
      const items = Object.values(SCENARIO_PRESETS).filter(
        (p) => (p.categoryPt ?? 'Democracias & Reformas') === cat
      );
      if (items.length === 0) return null;
      return (
        <optgroup key={cat} label={cat}>
          {items.map((p) => (
            <option key={p.id} value={p.id}>
              {p.namePt}
            </option>
          ))}
        </optgroup>
      );
    })}
  </>
);

export interface ScenarioSelectProps extends Omit<SelectProps, 'children'> {
  /** Opções extras no topo (por exemplo, o cenário atual ou um cenário próprio). */
  extraOptions?: ReadonlyArray<{ value: string; label: string }>;
}

export const ScenarioSelect: React.FC<ScenarioSelectProps> = ({ extraOptions = [], ...rest }) => (
  <Select {...rest}>
    {extraOptions.map((o) => (
      <option key={o.value} value={o.value}>
        {o.label}
      </option>
    ))}
    <ScenarioPresetOptions />
  </Select>
);
