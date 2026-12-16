import { Flame, Plus, Shield, Trash2, Users, X } from 'lucide-react';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CHALLENGE_CATALOG,
  CHALLENGE_ORDER,
  createScheduledChallenge,
  getChallengePrivatePrepLabels,
} from '../../../engine/challenges';
import type {
  ActiveChallengeState,
  CitizenStance,
  ScheduledChallenge,
  SocietyChallengeType,
} from '../../../engine/types';
import { useAccessibleModal } from '../../hooks/useAccessibleModal';

interface ChallengesModalProps {
  open: boolean;
  onClose: () => void;
  currentYear: number;
  durationYears: number;
  scheduledChallenges: ScheduledChallenge[];
  activeChallenges: ActiveChallengeState[];
  onAddChallenge: (challenge: ScheduledChallenge) => Promise<void> | void;
  onRemoveChallenge: (challengeId: string) => Promise<void> | void;
}

const STANCE_LABELS: Array<{ key: CitizenStance; labelPt: string; colorCls: string }> = [
  { key: 'mobilize', labelPt: 'Mobilizados', colorCls: 'bg-sky-500 text-sky-400' },
  { key: 'hoard', labelPt: 'Abrigo privado', colorCls: 'bg-amber-500 text-amber-400' },
  { key: 'spiritual', labelPt: 'Fé / espiritual', colorCls: 'bg-violet-500 text-violet-400' },
  { key: 'protest', labelPt: 'Protestando', colorCls: 'bg-rose-500 text-rose-400' },
  { key: 'adapt', labelPt: 'Adaptando', colorCls: 'bg-emerald-500 text-emerald-400' },
];

export const ChallengesModal: React.FC<ChallengesModalProps> = ({
  open,
  onClose,
  currentYear,
  durationYears,
  scheduledChallenges,
  activeChallenges,
  onAddChallenge,
  onRemoveChallenge,
}) => {
  const modalRef = useRef<HTMLDivElement>(null);
  useAccessibleModal(open, modalRef, onClose);

  const [selectedType, setSelectedType] = useState<SocietyChallengeType>('meteor_impact');
  const [announceYear, setAnnounceYear] = useState(50);
  const [targetYear, setTargetYear] = useState(70);
  const [durationInput, setDurationInput] = useState(1);
  const [severity, setSeverity] = useState(1.0);
  const [busy, setBusy] = useState(false);

  const selectedMeta = CHALLENGE_CATALOG[selectedType];

  useEffect(() => {
    if (!open) return;
    const meta = CHALLENGE_CATALOG[selectedType];
    const minNext = Math.max(1, currentYear + 1);
    const nextTarget = Math.max(minNext + 2, meta.defaultTargetYear);
    const nextAnnounce = Math.max(
      minNext,
      Math.min(nextTarget, nextTarget - meta.defaultAnnounceOffset)
    );
    setAnnounceYear(nextAnnounce);
    setTargetYear(nextTarget);
    setDurationInput(meta.defaultDuration);
  }, [open, selectedType, currentYear]);

  const activeById = useMemo(
    () => new Map(activeChallenges.map((c) => [c.id, c])),
    [activeChallenges]
  );

  if (!open) return null;

  const minAllowedYear = Math.max(1, currentYear + 1);
  const safeTarget = Math.max(minAllowedYear, Math.floor(targetYear) || minAllowedYear);
  const safeAnnounce = Math.max(
    minAllowedYear,
    Math.min(safeTarget, Math.floor(announceYear) || minAllowedYear)
  );
  const safeDur = selectedMeta.supportsDuration
    ? Math.max(1, Math.floor(durationInput) || selectedMeta.defaultDuration)
    : 1;
  const projectedEnd = safeTarget + safeDur - 1;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const challenge = createScheduledChallenge(selectedType, {
        id: `${selectedType}-${safeTarget}-${Date.now().toString(36)}`,
        announceYear: safeAnnounce,
        targetYear: safeTarget,
        durationYears: safeDur,
        severity,
      });
      await onAddChallenge(challenge);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="challenges-modal-title"
    >
      <div
        ref={modalRef}
        tabIndex={-1}
        className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl focus:outline-none dark:border-slate-700 dark:bg-slate-900"
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <Flame className="h-4 w-4 text-amber-500" />
            <div>
              <h2
                id="challenges-modal-title"
                className="text-sm font-bold text-slate-900 dark:text-white"
              >
                Desafios da Sociedade &amp; Comportamento Coletivo
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Proponha grandes choques com alerta prévio e observe como cidadãos e regimes reagem (Ano atual: {currentYear})
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar janela de desafios"
            className="rounded-lg p-1 text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-5 text-xs">
          {/* 6 Challenge Cards */}
          <div>
            <div className="mb-2 text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
              1. Escolha um Desafio
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {CHALLENGE_ORDER.map((type) => {
                const item = CHALLENGE_CATALOG[type];
                const active = selectedType === type;
                return (
                  <button
                    key={type}
                    type="button"
                    onClick={() => setSelectedType(type)}
                    className={`rounded-xl border p-3 text-left transition ${
                      active
                        ? 'border-amber-500 bg-amber-500/10 ring-1 ring-amber-500/40'
                        : 'border-slate-200 bg-slate-50/70 hover:border-slate-300 dark:border-slate-800 dark:bg-slate-950/40 dark:hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="font-bold text-slate-900 dark:text-white">{item.namePt}</span>
                    </div>
                    <p className="mt-1 text-[11px] leading-snug text-slate-600 dark:text-slate-400">
                      {item.descriptionPt}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Parameterizer */}
          <form
            onSubmit={(e) => void handleSubmit(e)}
            className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-950/50"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="font-bold text-slate-800 dark:text-slate-100">
                2. Configurar "{selectedMeta.namePt}" — Projeto: {selectedMeta.projectNamePt}
              </div>
              {projectedEnd > durationYears && (
                <span className="rounded bg-amber-500/15 px-2 py-0.5 text-[10px] font-semibold text-amber-700 dark:text-amber-300">
                  Estende horizonte automaticamente para Ano {Math.min(2000, projectedEnd)}
                </span>
              )}
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <label>
                <span className="mb-1 block text-[10px] font-semibold uppercase text-slate-500">
                  Ano de Aviso
                </span>
                <input
                  type="number"
                  min={minAllowedYear}
                  max={Math.min(2000, safeTarget)}
                  value={announceYear}
                  onChange={(e) => setAnnounceYear(Number(e.target.value) || minAllowedYear)}
                  className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 tabular-nums dark:border-slate-700 dark:bg-slate-900"
                />
              </label>

              <label>
                <span className="mb-1 block text-[10px] font-semibold uppercase text-slate-500">
                  Ano de Impacto / Início
                </span>
                <input
                  type="number"
                  min={minAllowedYear}
                  max={2000}
                  value={targetYear}
                  onChange={(e) => {
                    const nextRaw = Number(e.target.value) || minAllowedYear;
                    setTargetYear(nextRaw);
                    const clampedT = Math.max(minAllowedYear, Math.floor(nextRaw));
                    const nextAnn = Math.max(
                      minAllowedYear,
                      Math.min(clampedT, clampedT - selectedMeta.defaultAnnounceOffset)
                    );
                    setAnnounceYear(nextAnn);
                  }}
                  className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 tabular-nums dark:border-slate-700 dark:bg-slate-900"
                />
              </label>

              <label>
                <span className="mb-1 block text-[10px] font-semibold uppercase text-slate-500">
                  Duração (anos)
                </span>
                <input
                  type="number"
                  min={1}
                  max={100}
                  disabled={!selectedMeta.supportsDuration}
                  value={selectedMeta.supportsDuration ? durationInput : 1}
                  onChange={(e) => setDurationInput(Math.max(1, Number(e.target.value) || 1))}
                  className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 tabular-nums disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900"
                />
              </label>

              <div>
                <span className="mb-1 block text-[10px] font-semibold uppercase text-slate-500">
                  Severidade
                </span>
                <div className="flex gap-1">
                  {[
                    { val: 0.6, label: '0,6×' },
                    { val: 1.0, label: '1,0×' },
                    { val: 1.5, label: '1,5×' },
                  ].map((opt) => (
                    <button
                      key={opt.val}
                      type="button"
                      onClick={() => setSeverity(opt.val)}
                      className={`flex-1 rounded border px-1.5 py-1.5 text-[11px] font-semibold tabular-nums transition ${
                        Math.abs(severity - opt.val) < 0.05
                          ? 'border-amber-500 bg-amber-500 text-slate-950'
                          : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 pt-1">
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                {safeAnnounce < safeTarget
                  ? `${safeTarget - safeAnnounce} anos de preparação coletiva antes do impacto no Ano ${safeTarget}.`
                  : `Ativação imediata no Ano ${safeTarget}.`}
              </span>
              <button
                type="submit"
                disabled={busy}
                className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-4 py-1.5 font-bold text-slate-950 shadow-sm hover:bg-amber-400 disabled:opacity-50"
              >
                <Plus className="h-3.5 w-3.5" />
                Agendar Desafio
              </button>
            </div>
          </form>

          {/* Active & Scheduled List */}
          <div>
            <div className="mb-2 flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                Desafios na Simulação ({scheduledChallenges.length})
              </span>
              <span className="text-[11px] text-slate-500">
                Dica: use também o <strong>Comparador</strong> para testar o mesmo desafio em dois regimes diferentes!
              </span>
            </div>

            {scheduledChallenges.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-300 p-5 text-center text-slate-500 dark:border-slate-700">
                Nenhum desafio agendado nesta linha do tempo ainda. Selecione um acima e clique em{' '}
                <strong>Agendar Desafio</strong>.
              </div>
            ) : (
              <div className="space-y-2.5">
                {scheduledChallenges.map((sc) => {
                  const st = activeById.get(sc.id);
                  const meta = CHALLENGE_CATALOG[sc.type];
                  const phase = st?.phase ?? 'scheduled';
                  const phaseBadge =
                    phase === 'warning'
                      ? { text: `Alerta Prévio (Faltam ${Math.max(0, sc.targetYear - currentYear)}a)`, cls: 'bg-amber-500/20 text-amber-400' }
                      : phase === 'active'
                        ? { text: 'Em Curso / Impacto', cls: 'bg-rose-500/20 text-rose-400' }
                        : phase === 'resolved'
                          ? { text: 'Concluído', cls: 'bg-emerald-500/20 text-emerald-400' }
                          : { text: `Agendado (Aviso Ano ${sc.announceYear})`, cls: 'bg-slate-500/20 text-slate-400' };

                  const totalStances = st
                    ? Object.values(st.stanceCounts).reduce((a, b) => a + b, 0)
                    : 0;
                  const prepLabels = getChallengePrivatePrepLabels(sc.type);
                  const stanceLabels = STANCE_LABELS.map((item) =>
                    item.key === 'hoard' ? { ...item, labelPt: prepLabels.stanceLabelPt } : item
                  );
                  const preImpact = st?.preImpactProgress ?? st?.collectiveProgress ?? 0;

                  return (
                    <div
                      key={sc.id}
                      className="rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-950/40"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-bold text-slate-900 dark:text-white">
                            {meta.namePt}
                          </span>
                          <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${phaseBadge.cls}`}>
                            {phaseBadge.text}
                          </span>
                          <span className="text-[11px] tabular-nums text-slate-500">
                            Alvo: Ano {sc.targetYear}
                            {sc.durationYears > 1 ? `–${sc.targetYear + sc.durationYears - 1}` : ''} ·{' '}
                            {sc.severity.toFixed(1).replace('.', ',')}×
                          </span>
                        </div>

                        {(phase === 'scheduled' || currentYear < sc.announceYear) && (
                          <button
                            type="button"
                            onClick={() => void onRemoveChallenge(sc.id)}
                            aria-label={`Remover desafio ${meta.namePt}`}
                            className="inline-flex items-center gap-1 rounded border border-rose-500/30 px-2 py-1 text-[10px] font-semibold text-rose-500 hover:bg-rose-500/10"
                          >
                            <Trash2 className="h-3 w-3" />
                            Remover
                          </button>
                        )}
                      </div>

                      {st && phase !== 'scheduled' && (
                        <div className="mt-2.5 space-y-2">
                          <div>
                            <div className="mb-1 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                              <span className="inline-flex items-center gap-1 text-slate-600 dark:text-slate-300">
                                <Shield className="h-3 w-3 text-sky-400" />
                                {meta.projectNamePt}:{' '}
                                <strong>{st.collectiveProgress.toFixed(1).replace('.', ',')}%</strong>
                                {(phase === 'active' || phase === 'resolved') && (
                                  <span className="text-[10px] text-slate-500">
                                    (pré-impacto: {preImpact.toFixed(1).replace('.', ',')}%)
                                  </span>
                                )}
                              </span>
                              <span className="text-[10px] text-slate-500">
                                {st.privatePreparedCount} {prepLabels.countLabelPt} · {st.regimeStrategyPt}
                              </span>
                            </div>
                            <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                              <div
                                className="h-full rounded-full bg-gradient-to-r from-amber-500 to-emerald-500 transition-all"
                                style={{ width: `${Math.min(100, Math.max(0, st.collectiveProgress))}%` }}
                              />
                            </div>
                          </div>

                          {totalStances > 0 && (
                            <div>
                              <div className="mb-1 flex items-center gap-1 text-[10px] font-semibold uppercase text-slate-500">
                                <Users className="h-3 w-3" />
                                Comportamento dos Habitantes ({totalStances} jovens/adultos):
                              </div>
                              <div className="flex h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                                {stanceLabels.map((item) => {
                                  const count = st.stanceCounts[item.key] ?? 0;
                                  const pct = (count / totalStances) * 100;
                                  if (pct <= 0) return null;
                                  return (
                                    <div
                                      key={item.key}
                                      className={item.colorCls.split(' ')[0]}
                                      style={{ width: `${pct}%` }}
                                      title={`${item.labelPt}: ${count} (${pct.toFixed(0)}%)`}
                                    />
                                  );
                                })}
                              </div>
                              <div className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-[10px] text-slate-600 dark:text-slate-400">
                                {stanceLabels.map((item) => {
                                  const count = st.stanceCounts[item.key] ?? 0;
                                  return (
                                    <span key={item.key} className="tabular-nums">
                                      <strong className={item.colorCls.split(' ')[1]}>
                                        {item.labelPt}:
                                      </strong>{' '}
                                      {count} ({totalStances > 0 ? Math.round((count / totalStances) * 100) : 0}%)
                                    </span>
                                  );
                                })}
                              </div>
                            </div>
                          )}

                          {st.outcomeSummaryPt && (
                            <p className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] text-slate-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200">
                              <strong>Desfecho:</strong> {st.outcomeSummaryPt}
                            </p>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
