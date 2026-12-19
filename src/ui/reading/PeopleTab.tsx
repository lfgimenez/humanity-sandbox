import React, { useId, useState } from 'react';
import { TabPanel, Tabs } from '../primitives/Tabs';

type PeopleView = 'person' | 'lineages';

/** Pessoas: ficha de um habitante (com busca) e linhagens dos governantes. */
export const PeopleTab: React.FC<{ person: React.ReactNode; lineages: React.ReactNode }> = ({
  person,
  lineages,
}) => {
  const base = useId();
  const [view, setView] = useState<PeopleView>('person');
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="px-3 pt-2">
        <Tabs<PeopleView>
          idBase={base}
          ariaLabel="Pessoas"
          variant="pill"
          value={view}
          onChange={setView}
          items={[
            { id: 'person', label: 'Habitante' },
            { id: 'lineages', label: 'Linhagens' },
          ]}
        />
      </div>
      <div className="min-h-0 flex-1 overflow-hidden">
        <TabPanel idBase={base} id="person" active={view === 'person'} className="h-full">
          {person}
        </TabPanel>
        <TabPanel idBase={base} id="lineages" active={view === 'lineages'} className="h-full">
          {lineages}
        </TabPanel>
      </div>
    </div>
  );
};
