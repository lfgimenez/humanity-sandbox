import React, { useEffect, useMemo, useRef, useState } from 'react';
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

/** Celular: grade de duas colunas com seis cartões iguais, na ordem de leitura do protótipo. */
const PHONE_ORDER: DistrictId[] = ['upscale', 'institutional', 'center', 'industrial', 'popular', 'agricultural'];
const PHONE_CARD_H = 150;

/** Largura máxima do mapa de três colunas que ainda cabe em `avail` pixels de altura. */
export function fitMapWidth(avail: number): number {
  const colWidth = ((avail - 14) * CARD_W) / 395;
  return Math.max(360, Math.min(920, colWidth * 3 + 28));
}

const CARD_W = 270;
/** Altura do título do cartão em pixels de tela (padding de cima mais a linha de 12 px). */
const TITLE_PX = 26;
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
  const outerRef = useRef<HTMLDivElement>(null);
  const hasCity = city !== null;
  const [availH, setAvailH] = useState<number | null>(null);

  useEffect(() => {
    const el = outerRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setAvailH(el.clientHeight - 24));
    ro.observe(el);
    setAvailH(el.clientHeight - 24);
    return () => ro.disconnect();
  }, [hasCity]);

  if (!city) {
    return <div className="flex h-full items-center justify-center text-[13px] text-muted">Carregando a cidade...</div>;
  }

  const card = (id: DistrictId, height: number) => {
    const list = id === 'institutional' ? [] : (byDistrict.get(id as ResidentialDistrictId) ?? []);
    return (
      <DistrictCard
        key={id}
        id={id}
        height={height}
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
  };

  const groupLabel = `Mapa da cidade no ano ${viewYear}: ${total} habitantes em seis distritos, coloridos pela lente escolhida`;

  return (
    <div ref={outerRef} className="flex h-full min-h-0 flex-col overflow-auto bg-bg p-3">
      {phone ? (
        <div role="group" aria-label={groupLabel} className="my-auto grid w-full grid-cols-2 gap-3">
          {PHONE_ORDER.map((id) => card(id, PHONE_CARD_H))}
        </div>
      ) : (
        <div
          role="group"
          aria-label={groupLabel}
          className="mx-auto my-auto flex w-full gap-3.5"
          style={{ maxWidth: availH ? fitMapWidth(availH) : 920 }}
        >
          {COLUMNS.map((col, ci) => (
            <div key={ci} className="flex min-w-0 flex-1 flex-col gap-3.5">
              {col.map((d) => card(d.id, d.h))}
            </div>
          ))}
        </div>
      )}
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
  const sectionRef = useRef<HTMLElement>(null);
  const [scale, setScale] = useState(1);
  useEffect(() => {
    const el = sectionRef.current;
    if (!el) return;
    const measure = () => {
      const w = el.getBoundingClientRect().width;
      if (w > 0) setScale(w / CARD_W);
    };
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    measure();
    return () => ro.disconnect();
  }, []);
  // O título tem tamanho fixo em pixels e o desenho escala com o cartão: reserva a altura do título
  // em unidades do desenho, para que os pontos nunca passem por baixo dele em tela estreita.
  const headerH = Math.ceil(TITLE_PX / scale) + 6;
  const innerW = CARD_W - PAD * 2;
  const innerH = height - headerH - PAD;
  const layout = useMemo(() => packDots(people.length, innerW, innerH), [people.length, innerW, innerH]);
  const shown = useMemo(() => pickDotPeople(people, layout), [people, layout]);
  const name = DISTRICT_LABELS[id];
  const institutional = id === 'institutional';

  // Grade ancorada no canto superior esquerdo, logo abaixo do título.
  const x0 = PAD;
  const y0 = headerH;

  return (
    <section
      aria-label={
        institutional
          ? `${name}: sede do governo (${governmentNamePt})`
          : `${name}: ${people.length} ${people.length === 1 ? 'habitante' : 'habitantes'}`
      }
      ref={sectionRef}
      className="relative min-w-0 overflow-hidden rounded-card border border-border bg-surface"
      style={{ aspectRatio: `${CARD_W} / ${height}` }}
    >
      <div className="absolute inset-x-0 top-0 flex items-baseline justify-between px-3 pt-2 text-[12px] leading-tight text-muted">
        <span className="font-medium tracking-wide">{name}</span>
        {!institutional && <span className="num">{people.length}</span>}
      </div>
      {institutional && (
        <p className="absolute inset-x-0 top-9 m-0 px-3 text-[12px] leading-tight text-ink">{governmentNamePt}</p>
      )}
      <svg viewBox={`0 0 ${CARD_W} ${height}`} className="absolute inset-0 h-full w-full" role="presentation">
        {!institutional &&
          shown.map((s, i) => {
            const { x, y } = dotCenter(i, layout, x0, y0);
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
          })}
      </svg>
      {layout.perDot > 1 && (
        <span className="absolute bottom-1 right-3 text-[11px] text-muted">1 ponto = {layout.perDot} habitantes</span>
      )}
    </section>
  );
};
