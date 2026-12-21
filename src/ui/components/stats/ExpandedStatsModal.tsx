import { X } from 'lucide-react';
import React from 'react';
import { Modal } from '../../primitives';

interface ExpandedStatsModalProps {
  viewYear: number;
  onClose: () => void;
  /** Barra de categorias e conteúdo dos gráficos. */
  children: React.ReactNode;
}

/** Os gráficos em tela ampla (D-16: saiu de FullStatsPanel). */
export const ExpandedStatsModal: React.FC<ExpandedStatsModalProps> = ({ viewYear, onClose, children }) => (
  <Modal open={true} onClose={onClose} labelledBy="expanded-stats-title" size="7xl" tall>
    <div className="flex items-center justify-between border-b border-border px-5 py-3">
      <div className="flex items-center gap-2">
        <h2 id="expanded-stats-title" className="text-sm font-bold text-ink">
          Gráficos completos — ano {viewYear}
        </h2>
        <span className="text-[13px] text-muted">
          Clique em qualquer ponto dos gráficos para navegar no replay
        </span>
      </div>
      <button
        type="button"
        onClick={onClose}
        aria-label="Fechar os gráficos expandidos"
        className="rounded-lg p-1.5 text-muted transition hover:bg-raised hover:text-ink"
      >
        <X className="h-4 w-4" />
      </button>
    </div>
    <div className="min-h-0 flex-1 overflow-y-auto">{children}</div>
  </Modal>
);
