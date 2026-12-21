import { Briefcase, Heart, LocateFixed, MapPin, Pin, Sparkles, User } from 'lucide-react';
import React, { useState } from 'react';
import type { PersonStaticMeta, PersonYearSnapshot } from '../../../engine/types';
import type { SelectedPersonDetails } from '../../hooks/useSimulation';
import { Button } from '../../primitives/Button';
import { DISTRICT_LABELS, EDUCATION_LABELS, MARITAL_LABELS, SECTOR_LABELS, formatNum, formatUsdText } from '../../utils/format';

interface PersonHeaderProps {
  meta: PersonStaticMeta;
  currentSnap: PersonYearSnapshot;
  selectedDetails: SelectedPersonDetails | null;
  selectedPersonId: number | null;
  isPinned: boolean;
  isFollowing: boolean;
  isPlaying: boolean;
  viewYear: number;
  /** Último ano simulado. A fé privada só existe para esse ano. */
  latestYear: number;
  loadPrivateFaith?: (personId: number) => Promise<string | null>;
  onTogglePin: (id: number) => void;
  onToggleFollow: (id: number) => void;
}

const StatBar: React.FC<{ label: string; value: number; max: number; color: string }> = ({ label, value, max, color }) => {
  const pct = Math.max(0, Math.min(100, (value / max) * 100));
  return (
    <div>
      <div className="mb-0.5 flex justify-between text-[13px]">
        <span className="text-muted">{label}</span>
        <span className="font-semibold text-ink">{Math.round(value)}</span>
      </div>
      <div className="h-1.5 w-full overflow-hidden rounded-full bg-border">
        <div className={`h-full rounded-full ${color}`} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
};

const ValueChip: React.FC<{ label: string; v: number }> = ({ label, v }) => (
  <div className="rounded border border-border bg-raised py-1">
    <div className="text-muted">{label}</div>
    <div className="font-semibold text-ink">{v >= 0 ? `+${formatNum(v, 1)}` : formatNum(v, 1)}</div>
  </div>
);

/** Cabeçalho da pessoa: identidade, situação, indicadores e eixos de valores (D-16: saiu de PersonPanel). */
export const PersonHeader: React.FC<PersonHeaderProps> = ({
  meta,
  currentSnap,
  selectedDetails,
  selectedPersonId,
  isPinned,
  isFollowing,
  isPlaying,
  viewYear,
  latestYear,
  loadPrivateFaith,
  onTogglePin,
  onToggleFollow,
}) => {
  // M-19: fé privada lida do motor sob demanda. Vale para a pessoa e o ano em que foi lida.
  const [faith, setFaith] = useState<{ personId: number; year: number; value: string | null } | null>(null);
  const [faithLoading, setFaithLoading] = useState(false);
  return (
    <>
    <div className="rounded-lg border border-border bg-surface p-3">
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="flex items-center gap-2">
                <User className="h-4 w-4 text-accent" />
                <h2 className="text-sm font-bold text-ink">{meta.name}</h2>
                {!currentSnap.alive && (
                  <span className="rounded bg-bad/20 px-1.5 py-0.5 text-[13px] font-semibold text-bad">
                    Falecido(a)
                  </span>
                )}
              </div>
              <p className="mt-0.5 text-[13px] text-muted">
                {currentSnap.age} anos ({meta.sex}) · {meta.country} · {meta.ethnicity}
              </p>
            </div>
    
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => onTogglePin(meta.id)}
                className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[13px] font-medium transition ${
                  isPinned
                    ? 'border-warn bg-warn/15 text-warn'
                    : 'border-border text-muted hover:bg-raised'
                }`}
              >
                <Pin className="h-3 w-3" />
                {isPinned ? 'Acompanhando' : 'Acompanhar'}
              </button>
              <button
                type="button"
                onClick={() => onToggleFollow(meta.id)}
                className={`rounded-md border p-1 transition ${
                  isFollowing
                    ? 'border-accent bg-accent/15 text-accent'
                    : 'border-border text-muted hover:bg-raised'
                }`}
                title="Seguir câmera no mapa"
              >
                <LocateFixed className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
    
          <div className="mt-2.5 grid grid-cols-2 gap-1.5 text-[13px] text-muted">
            <div className="flex items-center gap-1">
              <MapPin className="h-3 w-3 text-muted" />
              <span>
                {currentSnap.alive ? '' : 'Último distrito: '}
                {DISTRICT_LABELS[currentSnap.district]}
                {currentSnap.alive && currentSnap.homeless ? ' (sem-teto)' : ''}
              </span>
            </div>
            {currentSnap.alive ? (
              <div className="flex items-center gap-1">
                <Briefcase className="h-3 w-3 text-muted" />
                <span>{SECTOR_LABELS[currentSnap.sector]}</span>
              </div>
            ) : (
              <div className="flex items-center gap-1 text-bad">
                <Briefcase className="h-3 w-3" />
                <span>Registro histórico (óbito aos {currentSnap.age} anos)</span>
              </div>
            )}
            <div className="flex items-center gap-1">
              <Sparkles className="h-3 w-3 text-muted" />
              <span>
                {currentSnap.religion} ({Math.round(currentSnap.religiosity * 100)}%)
              </span>
            </div>
            {currentSnap.alive && loadPrivateFaith && selectedPersonId !== null && (
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                {faith && faith.personId === selectedPersonId && faith.year === latestYear ? (
                  <span className="text-muted">
                    {faith.value && faith.value !== currentSnap.religion
                      ? `Fé privada: ${faith.value}. Em público: ${currentSnap.religion}.`
                      : 'Sem fé privada diferente da pública.'}
                  </span>
                ) : (
                  <Button
                    variant="ghost"
                    className="px-1! text-[12px]"
                    disabled={isPlaying || faithLoading || viewYear !== latestYear}
                    title={
                      isPlaying || viewYear !== latestYear
                        ? 'Pause no último ano simulado para ler a fé privada.'
                        : 'Lê no motor a fé que a pessoa guarda em privado.'
                    }
                    onClick={() => {
                      const id = selectedPersonId;
                      setFaithLoading(true);
                      void loadPrivateFaith(id)
                        .then((value) => setFaith({ personId: id, year: latestYear, value }))
                        .finally(() => setFaithLoading(false));
                    }}
                  >
                    {faithLoading ? 'Lendo…' : 'Ver fé privada'}
                  </Button>
                )}
              </div>
            )}
            <div className="flex items-center gap-1">
              <Heart className="h-3 w-3 text-muted" />
              <span>{MARITAL_LABELS[currentSnap.maritalStatus]}</span>
            </div>
          </div>
    
          {!currentSnap.alive && (
            <div className="mt-2 rounded-md border border-bad/30 bg-bad/10 px-2.5 py-1.5 text-[13px] text-bad">
              {(() => {
                const deathEv = selectedDetails?.events.find((ev) => ev.type === 'death');
                return deathEv
                  ? `Falecido(a) no Ano ${deathEv.year} · ${deathEv.descriptionPt}`
                  : `Falecido(a) no Ano ${currentSnap.year} aos ${currentSnap.age} anos.`;
              })()}
            </div>
          )}
    
          {meta.originalBio && (
            <p className="mt-2 rounded bg-raised px-2 py-1.5 text-[13px] italic text-muted">
              "{meta.originalBio}"
            </p>
          )}
    
          {/* Indicators */}
          {!currentSnap.alive && (
            <div className="mt-2.5 text-[11px] font-semibold uppercase tracking-wider text-muted">
              Indicadores no último ano de vida (Ano {currentSnap.year})
            </div>
          )}
          <div className="mt-2 grid grid-cols-2 gap-2 tabular-nums">
            <StatBar label="Saúde" value={currentSnap.health} max={100} color="bg-good" />
            <StatBar
              label="Felicidade"
              value={currentSnap.happiness}
              max={100}
              color="bg-accent"
            />
            <StatBar label="Estresse" value={currentSnap.stress} max={100} color="bg-warn" />
            <StatBar
              label="Fome"
              value={currentSnap.hunger * 100}
              max={100}
              color="bg-bad"
            />
          </div>
    
          <div className="mt-2.5 grid grid-cols-3 gap-2 border-t border-border pt-2 text-[13px] tabular-nums">
            <div>
              <div className="text-muted">Renda anual</div>
              <div className="font-semibold text-ink">
                {formatUsdText(currentSnap.annualIncome)}
              </div>
            </div>
            <div>
              <div className="text-muted">Patrimônio</div>
              <div className="font-semibold text-ink">
                {formatUsdText(currentSnap.wealth)}
              </div>
            </div>
            <div>
              <div className="text-muted">Escolaridade</div>
              <div className="font-semibold text-ink">
                {EDUCATION_LABELS[Math.round(currentSnap.education)] ?? currentSnap.education}
              </div>
            </div>
          </div>
    
          {/* 5 Values Axes */}
          <div className="mt-2.5 border-t border-border pt-2">
            <div className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-muted">
              Eixos de valores (-1 a +1)
            </div>
            <div className="grid grid-cols-5 gap-1 text-center tabular-nums text-[13px]">
              <ValueChip label="Autor." v={currentSnap.values.authority} />
              <ValueChip label="Trad." v={currentSnap.values.tradition} />
              <ValueChip label="Colet." v={currentSnap.values.collectivism} />
              <ValueChip label="Nac." v={currentSnap.values.nationalism} />
              <ValueChip label="Prag." v={currentSnap.values.pragmatism} />
            </div>
          </div>
        </div>
    </>
  );
};
