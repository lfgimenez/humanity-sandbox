import { AlertTriangle, X } from 'lucide-react';
import React, { useRef } from 'react';
import { MODEL_ASSUMPTIONS } from '../../engine/assumptions';
import type {
  EconomicSystemModule,
  GovernmentModule,
  ReligiousPolicyModule,
} from '../../engine/types';
import { useAccessibleModal } from '../hooks/useAccessibleModal';
import { formatPct } from '../utils/format';

interface AssumptionsModalProps {
  open: boolean;
  onClose: () => void;
  government: GovernmentModule;
  economy: EconomicSystemModule;
  religiousPolicy: ReligiousPolicyModule;
}

export const AssumptionsModal: React.FC<AssumptionsModalProps> = ({
  open,
  onClose,
  government,
  economy,
  religiousPolicy,
}) => {
  const modalRef = useRef<HTMLDivElement>(null);
  useAccessibleModal(open, modalRef, onClose);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="assumptions-title"
    >
      <div
        ref={modalRef}
        tabIndex={-1}
        className="flex max-h-[85vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl focus:outline-none dark:border-slate-700 dark:bg-slate-900"
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 text-amber-500" />
            <h2 id="assumptions-title" className="text-sm font-bold text-slate-900 dark:text-white">
              Suposições do Modelo & Parâmetros Ativos
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar modal"
            className="rounded-lg p-1 text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 overflow-y-auto p-5 text-xs leading-relaxed text-slate-700 dark:text-slate-300">
          <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-amber-900 dark:text-amber-200">
            <strong>Aviso metodológico:</strong> Este simulador é um <em>modelo heurístico</em>{' '}
            com parâmetros ajustáveis pelo painel Configurar. Serve para explorar tendências
            comparativas entre instituições e horizontes históricos, não como previsão científica
            exata.
          </div>

          <div>
            <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Instituições em vigor
            </h3>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              <div className="rounded-lg border border-slate-200 p-2.5 dark:border-slate-800">
                <div className="font-semibold text-slate-900 dark:text-white">
                  {government.namePt}
                </div>
                <div className="mt-1 space-y-0.5 tabular-nums text-[11px] text-slate-500 dark:text-slate-400">
                  <div>Imposto: {formatPct(government.taxRate, 0)}</div>
                  <div>Redistribuição: {formatPct(government.redistribution, 0)}</div>
                  <div>Liberdade civil: {formatPct(government.civilLiberty, 0)}</div>
                  <div>Repressão: {formatPct(government.repression, 0)}</div>
                  <div>Cap. estatal: {formatPct(government.stateCapacity, 0)}</div>
                </div>
              </div>

              <div className="rounded-lg border border-slate-200 p-2.5 dark:border-slate-800">
                <div className="font-semibold text-slate-900 dark:text-white">
                  {economy.namePt}
                </div>
                <div className="mt-1 space-y-0.5 tabular-nums text-[11px] text-slate-500 dark:text-slate-400">
                  <div>Eficiência: {economy.productiveEfficiency.toFixed(2)}×</div>
                  <div>Mercado: {formatPct(economy.market, 0)}</div>
                  <div>Planejamento: {formatPct(economy.planning, 0)}</div>
                  <div>Inovação: {formatPct(economy.innovationIncentive, 0)}</div>
                  <div>Desig. natural: {formatPct(economy.naturalInequality, 0)}</div>
                </div>
              </div>

              <div className="rounded-lg border border-slate-200 p-2.5 dark:border-slate-800">
                <div className="font-semibold text-slate-900 dark:text-white">
                  {religiousPolicy.namePt}
                </div>
                <div className="mt-1 space-y-0.5 tabular-nums text-[11px] text-slate-500 dark:text-slate-400">
                  <div>Oficial: {religiousPolicy.officialReligion ?? 'Nenhuma'}</div>
                  <div>Tolerância: {formatPct(religiousPolicy.tolerance, 0)}</div>
                  <div>Laicidade: {formatPct(religiousPolicy.laicity, 0)}</div>
                  <div>Ensino rel.: {formatPct(religiousPolicy.religiousEducation, 0)}</div>
                </div>
              </div>
            </div>
          </div>

          <div>
            <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Decisões de modelagem registradas
            </h3>
            <ul className="space-y-2">
              {MODEL_ASSUMPTIONS.map((item) => (
                <li
                  key={item.id}
                  className="rounded-lg border border-slate-200 p-2.5 dark:border-slate-800"
                >
                  <div className="font-semibold text-slate-900 dark:text-white">
                    {item.topicPt}
                  </div>
                  <p className="mt-0.5 text-slate-600 dark:text-slate-400">{item.assumptionPt}</p>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
};
