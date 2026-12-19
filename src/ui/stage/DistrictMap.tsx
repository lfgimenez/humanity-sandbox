import React, { useMemo } from 'react';
import type {
  CityState,
  DistrictId,
  PersonStaticMeta,
  PersonYearSnapshot,
  ResidentialDistrictId,
} from '../../engine/types';
import { useMediaQuery } from '../hooks/useMediaQuery';
import { type IncomeColorContext, type MapColorMode, personColor } from '../utils/colors';
import { DISTRICT_LABELS } from '../utils/format';
import { dotCenter, packDots, pickDotPeople } from './districtLayout';

interface DistrictMapProps {
  city: CityState | null;
  snapshots: PersonYearSnapshot[];
  personsMetaMap: Map<number, PersonStaticMeta>;
  colorMode: MapColorMode;
  incomeContext: IncomeColorContext;
  selectedPersonId: number | null;
  activeRulerPersonId: number | null;
  governmentNamePt: string;
  viewYear: number;
  onSelectPerson: (personId: number) => void;
}

/** Posição dos seis distritos: três colunas, alturas proporcionais ao protótipo. */
const COLUMNS: Array<Array<{ id: DistrictId; weight: number; h: number }>> = [
  [
    { id: 'upscale', weight: 195, h: 195 },
    { id: 'popular', weight: 200, h: 200 },
  ],
  [
    { id: 'institutional', weight: 120, h: 120 },
    { id: 'center', weight: 275, h: 275 },
  ],
  [
    { id: 'industrial', weight: 195, h: 195 },
    { id: 'agricultural', weight: 200, h: 200 },
  ],
];

/** Celular: duas colunas de altura parecida, para os cartões não encolherem a ponto de ilegíveis. */
const COLUMNS_PHONE: typeof COLUMNS = [
  [
    { id: 'upscale', weight: 195, h: 195 },
    { id: 'popular', weight: 200, h: 200 },
    { id: 'industrial', weight: 195, h: 195 },
  ],
  [
    { id: 'institutional', weight: 120, h: 120 },
    { id: 'center', weight: 275, h: 275 },
    { id: 'agricultural', weight: 200, h: 200 },
  ],
];

const CARD_W = 270;
const HEADER_H = 34;
const PAD = 12;

/** Mapa de distritos: cada habitante é um ponto, colorido pela lente escolhida. */
export const DistrictMap: React.FC<DistrictMapProps> = ({
  city,
  snapshots,
  personsMetaMap,
  colorMode,
  incomeContext,
  selectedPersonId,
  activeRulerPersonId,
  governmentNamePt,
  viewYear,
  onSelectPerson,
}) => {
  const byDistrict = useMemo(() => {
    const map = new Map<ResidentialDistrictId, PersonYearSnapshot[]>();
    for (const s of snapshots) {
      if (!s.alive) continue;
      const list = map.get(s.district) ?? [];
      list.push(s);
      map.set(s.district, list);
    }
    for (const list of map.values()) list.sort((a, b) => a.personId - b.personId);
    return map;
  }, [snapshots]);

  const total = useMemo(() => snapshots.filter((s) => s.alive).length, [snapshots]);
  const phone = useMediaQuery('(max-width: 639px)');

  if (!city) {
    return <div className="flex h-full items-center justify-center text-[13px] text-muted">Carregando a cidade...</div>;
  }

  return (
    <div className="flex h-full min-h-0 flex-col overflow-auto bg-bg p-3">
      <div
        role="group"
        aria-label={`Mapa da cidade no ano ${viewYear}: ${total} habitantes em seis distritos, coloridos pela lente escolhida`}
        className="mx-auto my-auto flex w-full max-w-[920px] gap-3.5"
      >
        {(phone ? COLUMNS_PHONE : COLUMNS).map((col, ci) => (
          <div key={ci} className="flex min-w-0 flex-1 flex-col gap-3.5">
            {col.map((d) => {
              const list = d.id === 'institutional' ? [] : (byDistrict.get(d.id as ResidentialDistrictId) ?? []);
              return (
                <DistrictCard
                  key={d.id}
                  id={d.id}
                  height={d.h}
                  people={list}
                  colorMode={colorMode}
                  incomeContext={incomeContext}
                  personsMetaMap={personsMetaMap}
                  selectedPersonId={selectedPersonId}
                  activeRulerPersonId={activeRulerPersonId}
                  governmentNamePt={governmentNamePt}
                  onSelectPerson={onSelectPerson}
                />
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
};

const DistrictCard: React.FC<{
  id: DistrictId;
  height: number;
  people: PersonYearSnapshot[];
  colorMode: MapColorMode;
  incomeContext: IncomeColorContext;
  personsMetaMap: Map<number, PersonStaticMeta>;
  selectedPersonId: number | null;
  activeRulerPersonId: number | null;
  governmentNamePt: string;
  onSelectPerson: (personId: number) => void;
}> = ({
  id,
  height,
  people,
  colorMode,
  incomeContext,
  personsMetaMap,
  selectedPersonId,
  activeRulerPersonId,
  governmentNamePt,
  onSelectPerson,
}) => {
  const innerW = CARD_W - PAD * 2;
  const innerH = height - HEADER_H - PAD;
  const layout = useMemo(() => packDots(people.length, innerW, innerH), [people.length, innerW, innerH]);
  const shown = useMemo(() => pickDotPeople(people, layout), [people, layout]);
  const name = DISTRICT_LABELS[id];
  const institutional = id === 'institutional';

  return (
    <section
      aria-label={
        institutional
          ? `${name}: sede do governo (${governmentNamePt})`
          : `${name}: ${people.length} ${people.length === 1 ? 'habitante' : 'habitantes'}`
      }
      className="relative min-w-0 overflow-hidden rounded-card border border-border bg-surface"
      style={{ aspectRatio: `${CARD_W} / ${height}` }}
    >
      <svg viewBox={`0 0 ${CARD_W} ${height}`} className="absolute inset-0 h-full w-full" role="presentation">
        <text x={PAD + 2} y={22} className="fill-muted" style={{ fontSize: 12, fontWeight: 500, letterSpacing: '0.04em' }}>
          {name}
        </text>
        {!institutional && (
          <text
            x={CARD_W - PAD - 2}
            y={22}
            textAnchor="end"
            className="fill-muted"
            style={{ fontSize: 12, fontFamily: 'var(--font-data)' }}
          >
            {people.length}
          </text>
        )}
        {institutional ? (
          <text x={PAD + 2} y={52} className="fill-ink" style={{ fontSize: 12 }}>
            {governmentNamePt.length > 34 ? `${governmentNamePt.slice(0, 33)}…` : governmentNamePt}
          </text>
        ) : (
          shown.map((s, i) => {
            const { x, y } = dotCenter(i, layout, PAD, HEADER_H);
            const selected = s.personId === selectedPersonId;
            const ruler = s.personId === activeRulerPersonId;
            return (
              <g key={s.personId} onClick={() => onSelectPerson(s.personId)} className="cursor-pointer">
                {(selected || ruler) && (
                  <circle
                    cx={x}
                    cy={y}
                    r={layout.radius + 2}
                    fill="none"
                    className={selected ? 'stroke-ink' : 'stroke-accent'}
                    strokeWidth={1.4}
                  />
                )}
                <circle cx={x} cy={y} r={layout.radius} fill={personColor(s, colorMode, personsMetaMap.get(s.personId), incomeContext)}>
                  {people.length <= 300 && (
                    <title>{`Habitante ${s.personId}, ${s.age} anos${ruler ? ' (governante)' : ''}`}</title>
                  )}
                </circle>
              </g>
            );
          })
        )}
        {layout.perDot > 1 && (
          <text x={CARD_W - PAD - 2} y={height - 6} textAnchor="end" className="fill-muted" style={{ fontSize: 10 }}>
            1 ponto = {layout.perDot} habitantes
          </text>
        )}
      </svg>
    </section>
  );
};
