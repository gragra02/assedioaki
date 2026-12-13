import React, { useState, useEffect, useRef } from 'react';
import { ShieldAlert, CheckCircle2, Lock, EyeOff, UserCheck } from 'lucide-react';
import appLogo from '../assets/logo.jpg';
import { LegalDocumentType } from './LegalModal';
import { FontSizeControls } from './FontSizeControls';

interface SafeSpaceDeclarationModalProps {
  isOpen: boolean;
  onAccept: () => void;
  onQuickExit?: () => void;
  onOpenLegalDoc?: (doc: LegalDocumentType) => void;
}

export const SafeSpaceDeclarationModal: React.FC<SafeSpaceDeclarationModalProps> = ({
  isOpen,
  onAccept,
  onQuickExit,
  onOpenLegalDoc
}) => {
  const [agreed, setAgreed] = useState(false);
  const modalRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (isOpen) {
      setAgreed(false);
      const timer = setTimeout(() => {
        modalRef.current?.focus();
      }, 50);
      return () => clearTimeout(timer);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="safespace-modal-title"
      className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-[#261d2e]/55 backdrop-blur-sm overflow-y-auto"
    >
      <div
        ref={modalRef}
        tabIndex={-1}
        className="bg-white border border-[#e6dfee] rounded-2xl max-w-lg w-full p-6 sm:p-8 shadow-xl space-y-5 relative my-auto outline-none"
      >
        {/* Reading Size Controls at the top of Welcome Modal */}
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#efe9f4]">
          <span className="text-sm font-semibold text-[#261d2e]">Tamanho do texto</span>
          <FontSizeControls compact />
        </div>

        {/* Header Icon, Title & Direct Quick Exit */}
        <div className="flex flex-col-reverse sm:flex-row sm:items-start sm:justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0 w-full sm:w-auto">
            <img 
              src={appLogo} 
              alt="Logo Assédio Aki" 
              className="w-12 h-12 rounded-full object-cover border border-[#e6dfee] shrink-0"
            />
            <div className="min-w-0">
              <span className="text-sm font-semibold text-[#5B3A7E]">Um lugar de cuidado</span>
              <h2 id="safespace-modal-title" className="text-xl font-semibold text-[#261d2e] font-heading">Que bom ter você aqui</h2>
            </div>
          </div>

          {onQuickExit && (
            <button
              type="button"
              onClick={onQuickExit}
              title="Disfarçar esta tela imediatamente"
              className="self-end sm:self-auto min-h-[44px] sm:min-h-[38px] px-3 py-1.5 rounded-xl bg-[#fbf2f4] hover:bg-[#f4e2e7] border border-[#e7cbd3] text-[#7f3347] text-sm font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer shrink-0"
            >
              <EyeOff className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Sair rápido</span>
            </button>
          )}
        </div>

        {/* Declaration Box */}
        <div className="bg-[#f3eef8] p-4 sm:p-5 rounded-2xl border border-[#ddd1ea] text-[#261d2e]">
          <div className="flex items-start gap-3">
            <ShieldAlert className="w-5 h-5 text-[#5B3A7E] shrink-0 mt-0.5" aria-hidden="true" />
            <p className="text-sm sm:text-base font-medium leading-relaxed text-[#261d2e]">
              Este é um espaço seguro de acolhimento, escuta e orientação para mulheres e pessoas que vivem violência de gênero. Você não está sozinha.
            </p>
          </div>
        </div>

        {/* Inclusivity & Guidelines Note */}
        <div className="space-y-3 text-sm sm:text-sm text-[#493d54]">
          <div className="flex items-start gap-2.5">
            <UserCheck className="w-4 h-4 text-[#5B3A7E] shrink-0 mt-1" aria-hidden="true" />
            <p>
              <strong className="text-[#261d2e]">Para quem é:</strong> mulheres cis, mulheres trans e pessoas não binárias com expressão feminina. Aqui você é respeitada.
            </p>
          </div>

          <div className="flex items-start gap-2.5">
            <Lock className="w-4 h-4 text-[#5B3A7E] shrink-0 mt-1" aria-hidden="true" />
            <p>
              <strong className="text-[#261d2e]">Privacidade:</strong> você pode usar sem se identificar. O título, o relato, a cidade e o local aparecem para quem visita o site, e o seu PIN serve para consultar, editar e apagar o seu relato.
            </p>
          </div>

          <div className="flex items-start gap-2.5">
            <EyeOff className="w-4 h-4 text-[#7A1F38] shrink-0 mt-1" aria-hidden="true" />
            <p>
              <strong className="text-[#261d2e]">Sair rápido:</strong> aperte <kbd className="px-1.5 py-0.5 bg-[#f3eef8] text-[#4f3461] rounded text-sm border border-[#ddd1ea]">ESC</kbd> ou toque em “Sair rápido” no topo para disfarçar a tela na hora.
            </p>
          </div>
        </div>

        {onOpenLegalDoc && (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
            <button
              type="button"
              onClick={() => onOpenLegalDoc('privacy')}
              className="min-h-[36px] font-semibold text-[#5B3A7E] underline hover:text-[#492D66] cursor-pointer"
            >
              Política de Privacidade
            </button>
            <button
              type="button"
              onClick={() => onOpenLegalDoc('terms')}
              className="min-h-[36px] font-semibold text-[#5B3A7E] underline hover:text-[#492D66] cursor-pointer"
            >
              Termos de Uso
            </button>
          </div>
        )}

        {/* Checkbox agreement */}
        <label className="flex items-start gap-3 p-3.5 bg-[#faf8fb] hover:bg-[#f3eef8]/60 border border-[#e6dfee] rounded-xl cursor-pointer transition-colors">
          <input 
            type="checkbox" 
            checked={agreed}
            onChange={(e) => setAgreed(e.target.checked)}
            className="mt-0.5 w-4 h-4 accent-[#5B3A7E] rounded"
          />
          <span className="text-sm sm:text-sm text-[#261d2e] select-none leading-relaxed">
            Entendi como o espaço funciona, como cuidamos da privacidade e me comprometo a usá-lo com respeito.
          </span>
        </label>

        {/* Action Button */}
        <button
          type="button"
          disabled={!agreed}
          onClick={onAccept}
          className={`w-full min-h-[48px] py-3 px-4 rounded-xl font-semibold text-sm flex items-center justify-center gap-2 transition-colors ${
            agreed 
              ? 'bg-[#5B3A7E] hover:bg-[#492D66] text-white cursor-pointer' 
              : 'bg-[#efe9f4] text-[#8c7e99] cursor-not-allowed'
          }`}
        >
          <CheckCircle2 className="w-5 h-5" aria-hidden="true" />
          <span>Entrar com tranquilidade</span>
        </button>
      </div>
    </div>
  );
};
