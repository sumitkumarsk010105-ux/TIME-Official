import { useEffect } from 'react';
import { useBackLayer } from './backNavigation';

/**
 * Global modal keyboard + Android Back handler:
 * - Escape: cancels/closes the modal (desktop unchanged).
 * - Enter: triggers primary confirm action when not typing in a textarea/select/button.
 * - Android Back / swipe-back: closes only the topmost active modal/popup.
 */
export function useModalKeyboard(
  isOpen: boolean,
  onClose: () => void,
  onConfirm?: () => void,
  options?: { disableBackLayer?: boolean; canClose?: () => boolean }
) {
  useBackLayer(isOpen && !options?.disableBackLayer, onClose, options?.canClose);

  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.isComposing) return;

      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
        return;
      }

      if (e.key === 'Enter' && onConfirm) {
        const target = e.target as HTMLElement | null;
        const tag = target?.tagName?.toLowerCase();
        // Let textarea newlines, select dropdowns, and focused buttons handle Enter natively
        if (tag === 'textarea' || tag === 'select' || tag === 'button') return;
        e.preventDefault();
        onConfirm();
      }
    };

    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [isOpen, onClose, onConfirm]);
}
