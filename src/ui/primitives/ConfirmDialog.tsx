import React, { useId } from 'react';
import { Button } from './Button';
import { Modal, ModalHeader } from './Modal';

export interface ConfirmDialogProps {
  open: boolean;
  title: string;
  /** Texto curto: o que acontece e o que se perde. */
  message: React.ReactNode;
  confirmLabel: string;
  cancelLabel?: string;
  danger?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

/** Confirmação de ação que descarta anos simulados (D-06). */
export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
  open,
  title,
  message,
  confirmLabel,
  cancelLabel = 'Cancelar',
  danger = false,
  onConfirm,
  onCancel,
}) => {
  const titleId = useId();
  return (
    <Modal open={open} onClose={onCancel} labelledBy={titleId} size="md">
      <ModalHeader id={titleId} title={title} onClose={onCancel} />
      <div className="px-5 py-4 text-[13px] text-ink">{message}</div>
      <div className="flex justify-end gap-2 border-t border-border px-5 py-3">
        <Button variant="secondary" onClick={onCancel}>
          {cancelLabel}
        </Button>
        <Button variant={danger ? 'danger' : 'primary'} onClick={onConfirm}>
          {confirmLabel}
        </Button>
      </div>
    </Modal>
  );
};
