import React, { useEffect, useRef } from 'react';
import { ShieldAlert, X } from 'lucide-react';

export const POST_REPORT_NOTICE_TITLE = 'Um aviso importante';

export const POST_REPORT_NOTICE_TEXT =
  'O registro do seu relato aqui no AssédioAki não substitui o Boletim de Ocorrência (B.O.) na Delegacia da Mulher. Para que o caso seja formalmente investigado, procure uma Delegacia da Mulher (DEAM) ou faça o registro online pela Delegacia Virtual. Se você estiver em perigo agora, ligue 190. Para orientação e acolhimento, ligue 180.';

export function shouldOpenPostReportNotice(params: {
  isEditMode: boolean;
  saveSucceeded: boolean;
}): boolean {
  return !params.isEditMode && params.saveSucceeded;
}

interface PostReportNoticeModalProps {
  isOpen: boolean;
  onClose: () => void;
  fallbackReturnFocusRef?: React.RefObject<HTMLElement | null>;
}

export const PostReportNoticeModal: React.FC<PostReportNoticeModalProps> = ({
  isOpen,
  onClose,
  fallbackReturnFocusRef
}) => {
  const confirmButtonRef = useRef<HTMLButtonElement | null>(null);
  const closeIconButtonRef = useRef<HTMLButtonElement | null>(null);
  const previousFocusedRef = useRef<HTMLElement | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!isOpen || typeof document === 'undefined') return;

    previousFocusedRef.current = document.activeElement as HTMLElement | null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    document.body.dataset.noticeModalOpen = 'true';

    confirmButtonRef.current?.focus();

    const handleKeyDown = (e: KeyboardEvent) => {
      const isEsc =
        e.key === 'Escape' || e.key === 'Esc' || e.code === 'Escape' || e.keyCode === 27;
      if (isEsc) {
        e.preventDefault();
        e.stopPropagation();
        onCloseRef.current();
        return;
      }

      if (e.key === 'Tab') {
        const focusables = [closeIconButtonRef.current, confirmButtonRef.current].filter(
          Boolean
        ) as HTMLElement[];
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    document.addEventListener('keydown', handleKeyDown);

    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = previousOverflow;
      delete document.body.dataset.noticeModalOpen;

      const prevEl = previousFocusedRef.current;
      if (prevEl && prevEl.isConnected && prevEl !== document.body) {
        prevEl.focus();
      } else if (
        fallbackReturnFocusRef?.current &&
        fallbackReturnFocusRef.current.isConnected
      ) {
        fallbackReturnFocusRef.current.focus();
      }
    };
  }, [isOpen, fallbackReturnFocusRef]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[130] bg-[#261d2e]/45 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="post-report-notice-title"
    >
      <div className="bg-white border border-[#e6dfee] rounded-2xl max-w-lg w-full max-h-[92dvh] overflow-y-auto p-5 sm:p-7 shadow-xl space-y-5 relative my-auto text-left">
        <button
          ref={closeIconButtonRef}
          type="button"
          onClick={onClose}
          className="absolute top-4 right-4 min-w-[40px] min-h-[40px] flex items-center justify-center text-[#5a4e66] hover:text-[#261d2e] hover:bg-[#f3eef8] rounded-xl transition-colors cursor-pointer"
          aria-label="Fechar aviso"
        >
          <X className="w-4 h-4" aria-hidden="true" />
        </button>

        <div className="flex items-start gap-3 pr-8">
          <div className="w-11 h-11 rounded-xl bg-[#f3eef8] text-[#6d4c82] border border-[#ddd1ea] flex items-center justify-center shrink-0">
            <ShieldAlert className="w-5 h-5" aria-hidden="true" />
          </div>
          <div className="pt-1.5">
            <h3
              id="post-report-notice-title"
              className="text-lg sm:text-xl font-semibold text-[#261d2e] font-heading leading-snug"
            >
              {POST_REPORT_NOTICE_TITLE}
            </h3>
          </div>
        </div>

        <p className="text-sm text-[#493d54] leading-relaxed">
          {POST_REPORT_NOTICE_TEXT}
        </p>

        <div className="pt-1">
          <button
            ref={confirmButtonRef}
            type="button"
            onClick={onClose}
            className="w-full min-h-[46px] py-3 px-4 bg-[#6d4c82] hover:bg-[#593c6b] text-white font-semibold text-sm rounded-xl flex items-center justify-center transition-colors cursor-pointer"
          >
            Entendi
          </button>
        </div>
      </div>
    </div>
  );
};
