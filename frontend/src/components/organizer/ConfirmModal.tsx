import React from 'react';

interface ConfirmModalProps {
  open: boolean;
  title: string;
  description?: string;
  cancelLabel?: string;
  confirmLabel?: string;
  onCancel: () => void;
  onConfirm: () => void;
}

/**
 * Modal de confirmação padronizado fiel aos protótipos de alta fidelidade do SiSA
 * ("Agora não" em vermelho institucional e "Confirmar" em verde institucional).
 */
export const ConfirmModal: React.FC<ConfirmModalProps> = ({
  open,
  title,
  description,
  cancelLabel = 'Agora não',
  confirmLabel = 'Confirmar',
  onCancel,
  onConfirm,
}) => {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="sisa-confirm-modal-title"
      onClick={onCancel}
    >
      <div
        className="w-full max-w-md rounded-2xl bg-white border border-neutral-200 px-6 py-6 shadow-2xl text-center space-y-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="space-y-1.5">
          <h3
            id="sisa-confirm-modal-title"
            className="text-lg sm:text-xl font-bold text-[#08542A] tracking-tight"
          >
            {title}
          </h3>
          {description && (
            <p className="text-xs sm:text-sm text-neutral-600 leading-relaxed">
              {description}
            </p>
          )}
        </div>

        <div className="flex items-center justify-center gap-3.5">
          <button
            type="button"
            onClick={onCancel}
            className="min-w-[126px] h-10 px-5 rounded-xl bg-[#9E0B0F] hover:bg-[#7F080B] text-white text-sm font-semibold shadow-xs transition-colors whitespace-nowrap"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="min-w-[126px] h-10 px-5 rounded-xl bg-[#29B864] hover:bg-[#219A53] text-white text-sm font-semibold shadow-xs transition-colors whitespace-nowrap"
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
};
