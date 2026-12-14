import React, { useEffect, useRef, useState } from 'react';
import { PersonStanding, X, RotateCcw } from 'lucide-react';
import { FontSizeControls, resetFontScale } from './FontSizeControls';

const HIGH_CONTRAST_STORAGE_KEY = 'assedioaki_high_contrast';
const UNDERLINE_LINKS_STORAGE_KEY = 'assedioaki_underline_links';
const FONT_SCALE_STORAGE_KEY = 'assedioaki_font_scale';

function readBoolStorage(key: string): boolean {
  try {
    return window.localStorage.getItem(key) === 'true';
  } catch {
    return false;
  }
}

function writeBoolStorage(key: string, value: boolean): void {
  try {
    window.localStorage.setItem(key, value ? 'true' : 'false');
  } catch {
    // ignore storage restrictions
  }
}

interface AccessibilityButtonProps {
  isHidden?: boolean;
}

export const AccessibilityButton: React.FC<AccessibilityButtonProps> = ({ isHidden = false }) => {
  const [isOpen, setIsOpen] = useState(false);
  const [highContrast, setHighContrast] = useState<boolean>(() =>
    readBoolStorage(HIGH_CONTRAST_STORAGE_KEY)
  );
  const [underlineLinks, setUnderlineLinks] = useState<boolean>(() =>
    readBoolStorage(UNDERLINE_LINKS_STORAGE_KEY)
  );
  const wrapperRef = useRef<HTMLDivElement>(null);

  // Sync persisted root font scale & classes on initial mount
  useEffect(() => {
    try {
      const savedScale = window.localStorage.getItem(FONT_SCALE_STORAGE_KEY);
      if (savedScale) {
        const parsed = Number(savedScale);
        if ([0.9, 1, 1.125, 1.25].includes(parsed)) {
          document.documentElement.style.setProperty('--fs-scale', String(parsed));
        }
      }
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    try {
      document.documentElement.classList.toggle('high-contrast', highContrast);
      writeBoolStorage(HIGH_CONTRAST_STORAGE_KEY, highContrast);
    } catch {
      // ignore
    }
  }, [highContrast]);

  useEffect(() => {
    try {
      document.documentElement.classList.toggle('underline-links', underlineLinks);
      writeBoolStorage(UNDERLINE_LINKS_STORAGE_KEY, underlineLinks);
    } catch {
      // ignore
    }
  }, [underlineLinks]);

  useEffect(() => {
    if (!isOpen) return;
    const handleOutside = (e: MouseEvent | TouchEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('touchstart', handleOutside);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('touchstart', handleOutside);
    };
  }, [isOpen]);

  if (isHidden) return null;

  const handleResetAll = () => {
    resetFontScale();
    setHighContrast(false);
    setUnderlineLinks(false);
  };

  return (
    <div
      ref={wrapperRef}
      className="fixed right-0 top-1/2 -translate-y-1/2 z-[80] flex items-center"
    >
      {isOpen && (
        <div
          role="dialog"
          aria-modal="false"
          aria-label="Opções de acessibilidade"
          className="mr-2 w-[272px] max-w-[calc(100vw-4.25rem)] bg-white border-2 border-[#5B3A7E] rounded-2xl shadow-xl p-4 space-y-4"
        >
          <div className="flex items-center justify-between gap-2 border-b border-[#efe9f4] pb-2.5">
            <h2 className="text-base font-bold text-[#261d2e] font-heading">
              Acessibilidade
            </h2>
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              aria-label="Fechar opções de acessibilidade"
              className="min-w-[44px] min-h-[44px] rounded-xl text-[#4B3D57] hover:text-[#261d2e] hover:bg-[#f3eef8] flex items-center justify-center cursor-pointer"
            >
              <X className="w-5 h-5" aria-hidden="true" />
            </button>
          </div>

          <div className="space-y-1.5">
            <span className="block text-sm font-semibold text-[#261d2e]">
              Tamanho do texto
            </span>
            <FontSizeControls compact />
          </div>

          <div className="space-y-2">
            <button
              type="button"
              onClick={() => setHighContrast((prev) => !prev)}
              aria-pressed={highContrast}
              className={`w-full min-h-[44px] px-3.5 py-2 rounded-xl border-2 text-sm font-semibold flex items-center justify-between transition-colors cursor-pointer ${
                highContrast
                  ? 'bg-[#5B3A7E] text-white border-[#5B3A7E]'
                  : 'bg-[#faf8fb] hover:bg-[#f3eef8] text-[#261d2e] border-[#c9bcd8]'
              }`}
            >
              <span>Alto contraste</span>
              <span className="text-sm font-bold">{highContrast ? 'Ativo' : 'Desligado'}</span>
            </button>

            <button
              type="button"
              onClick={() => setUnderlineLinks((prev) => !prev)}
              aria-pressed={underlineLinks}
              className={`w-full min-h-[44px] px-3.5 py-2 rounded-xl border-2 text-sm font-semibold flex items-center justify-between transition-colors cursor-pointer ${
                underlineLinks
                  ? 'bg-[#5B3A7E] text-white border-[#5B3A7E]'
                  : 'bg-[#faf8fb] hover:bg-[#f3eef8] text-[#261d2e] border-[#c9bcd8]'
              }`}
            >
              <span>Sublinhar links</span>
              <span className="text-sm font-bold">{underlineLinks ? 'Ativo' : 'Desligado'}</span>
            </button>
          </div>

          <button
            type="button"
            onClick={handleResetAll}
            className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-white hover:bg-[#f3eef8] border-2 border-[#c9bcd8] text-[#261d2e] text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <RotateCcw className="w-4 h-4 text-[#5B3A7E] shrink-0" aria-hidden="true" />
            <span>Restaurar padrão</span>
          </button>
        </div>
      )}

      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-label="Opções de acessibilidade"
        aria-expanded={isOpen}
        title="Opções de acessibilidade"
        className="w-12 h-12 rounded-l-2xl bg-[#5B3A7E] hover:bg-[#492D66] text-white shadow-lg border-2 border-r-0 border-white/90 flex items-center justify-center transition-colors cursor-pointer"
      >
        <span className="w-8 h-8 rounded-full border-2 border-white flex items-center justify-center">
          <PersonStanding className="w-5 h-5 text-white" aria-hidden="true" />
        </span>
      </button>
    </div>
  );
};
