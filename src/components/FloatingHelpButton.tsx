import React, { useState, useEffect } from 'react';
import {
  LifeBuoy,
  X,
  PhoneCall,
  MessageSquare,
  ShieldAlert,
  MapPin,
  EyeOff,
  ExternalLink,
  ArrowRight
} from 'lucide-react';
import { OFFICIAL_EMERGENCY_CHANNELS } from '../lib/guidanceContent';

interface FloatingHelpButtonProps {
  onGoToHelp: () => void;
  onGoToLocator: () => void;
  onQuickExit: () => void;
  isHidden?: boolean;
}

export const FloatingHelpButton: React.FC<FloatingHelpButtonProps> = ({
  onGoToHelp,
  onGoToLocator,
  onQuickExit,
  isHidden = false
}) => {
  const [isOpen, setIsOpen] = useState(false);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) {
        setIsOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen]);

  if (isHidden) return null;

  return (
    <>
      <button
        type="button"
        onClick={() => setIsOpen(true)}
        aria-label="Preciso de ajuda agora — abrir acesso rápido de apoio e emergência"
        className="fixed bottom-[76px] lg:bottom-6 right-3 sm:right-4 lg:right-6 z-40 min-h-[48px] sm:min-h-[52px] px-3.5 sm:px-4 py-2 sm:py-2.5 rounded-2xl bg-[#5B3A7E] hover:bg-[#492D66] text-white font-semibold text-sm sm:text-base shadow-md shadow-[#261d2e]/12 border-2 border-white/90 inline-flex items-center gap-2 transition-colors cursor-pointer"
      >
        <LifeBuoy className="w-5 h-5 shrink-0" aria-hidden="true" />
        <span className="sm:hidden">Ajuda agora</span>
        <span className="hidden sm:inline">Preciso de ajuda agora</span>
      </button>

      {isOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="quick-help-drawer-title"
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-[#261d2e]/45 backdrop-blur-xs"
        >
          <div className="bg-white border border-[#e6dfee] rounded-t-3xl sm:rounded-2xl w-full max-w-lg max-h-[88vh] overflow-y-auto shadow-2xl p-5 sm:p-6 space-y-5">
            <div className="flex items-start justify-between gap-3 border-b border-[#efe9f4] pb-4">
              <div className="space-y-1">
                <p className="text-base font-semibold text-[#7A1F38]">
                  Acesso rápido de acolhimento
                </p>
                <h2
                  id="quick-help-drawer-title"
                  className="text-2xl font-bold text-[#261d2e] font-heading"
                >
                  Preciso de ajuda agora
                </h2>
                <p className="text-base text-[#4B3D57]">
                  Se estiver em risco neste momento, priorize sair para um lugar seguro e acione um canal oficial.
                </p>
              </div>

              <button
                type="button"
                onClick={() => setIsOpen(false)}
                aria-label="Fechar janela de ajuda rápida"
                className="min-w-[48px] min-h-[48px] rounded-xl text-[#4B3D57] hover:text-[#261d2e] hover:bg-[#f3eef8] flex items-center justify-center transition-colors cursor-pointer shrink-0"
              >
                <X className="w-6 h-6" aria-hidden="true" />
              </button>
            </div>

            {/* Emergency & Official Support Channels */}
            <div className="space-y-3">
              <p className="text-base font-semibold text-[#4f3461]">
                Canais públicos oficiais (gratuitos)
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {OFFICIAL_EMERGENCY_CHANNELS.slice(0, 4).map((channel) => (
                  <a
                    key={channel.id}
                    href={channel.href}
                    target={channel.external ? '_blank' : undefined}
                    rel={channel.external ? 'noopener noreferrer' : undefined}
                    className={`min-h-[72px] p-3.5 rounded-xl border-2 flex flex-col justify-between gap-1 transition-colors ${
                      channel.id === 'pm-190'
                        ? 'bg-[#FDEEF2] hover:bg-[#f9dce4] border-[#9B2C4A] text-[#7A1F38]'
                        : 'bg-[#faf8fb] hover:bg-[#f3eef8] border-[#e6dfee] text-[#261d2e]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-2xl font-bold tabular-nums">
                        {channel.numberOrLabel}
                      </span>
                      {channel.external ? (
                        <ExternalLink className="w-5 h-5 opacity-80 shrink-0" aria-hidden="true" />
                      ) : (
                        <PhoneCall className="w-5 h-5 opacity-80 shrink-0" aria-hidden="true" />
                      )}
                    </div>
                    <span className="text-sm font-medium">{channel.title}</span>
                  </a>
                ))}
              </div>
              <a
                href={OFFICIAL_EMERGENCY_CHANNELS[4].href}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[56px] p-4 rounded-xl bg-[#f1f6f3] hover:bg-[#e5efe8] border-2 border-[#26543b]/40 text-[#26543b] flex items-center justify-between gap-2 text-base font-semibold transition-colors"
              >
                <span className="inline-flex items-center gap-2">
                  <MessageSquare className="w-5 h-5 shrink-0" aria-hidden="true" />
                  <span>WhatsApp Polícia Civil SC: (48) 98844-0083</span>
                </span>
                <ExternalLink className="w-5 h-5 shrink-0" aria-hidden="true" />
              </a>
            </div>

            {/* Immediate Calm Steps */}
            <div className="bg-[#f3eef8] border-2 border-[#ddd1ea] rounded-xl p-4 space-y-2">
              <div className="flex items-center gap-2 text-base font-semibold text-[#4f3461]">
                <ShieldAlert className="w-5 h-5 shrink-0" aria-hidden="true" />
                <span>Passos imediatos de proteção</span>
              </div>
              <ul className="space-y-1.5 text-base text-[#3E314A] list-disc pl-5 leading-relaxed">
                <li>Procure um local iluminado e com outras pessoas (comércio, recepção, segurança).</li>
                <li>Se não puder falar ao telefone, envie mensagem silenciosa para o WhatsApp 180.</li>
                <li>Se sentir segurança depois, guarde prints, horários e nomes de testemunhas.</li>
              </ul>
            </div>

            {/* App Navigation Shortcuts */}
            <div className="space-y-2.5 pt-1">
              <button
                type="button"
                onClick={() => {
                  setIsOpen(false);
                  onGoToHelp();
                }}
                className="w-full min-h-14 px-4 py-3 rounded-xl bg-[#5B3A7E] hover:bg-[#492D66] text-white text-base font-semibold flex items-center justify-between transition-colors cursor-pointer"
              >
                <span>Abrir “Preciso de ajuda agora”</span>
                <ArrowRight className="w-5 h-5 shrink-0" aria-hidden="true" />
              </button>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setIsOpen(false);
                    onGoToLocator();
                  }}
                  className="min-h-14 px-4 py-2.5 rounded-xl bg-[#faf8fb] hover:bg-[#f3eef8] border-2 border-[#e6dfee] text-[#4f3461] text-base font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <MapPin className="w-5 h-5 shrink-0" aria-hidden="true" />
                  <span>Delegacia / Hospital próximo</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setIsOpen(false);
                    onQuickExit();
                  }}
                  className="min-h-14 px-4 py-2.5 rounded-xl bg-[#FDEEF2] hover:bg-[#f9dce4] border-2 border-[#9B2C4A] text-[#7A1F38] text-base font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <EyeOff className="w-5 h-5 shrink-0" aria-hidden="true" />
                  <span>Sair rápido (disfarçar tela)</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
