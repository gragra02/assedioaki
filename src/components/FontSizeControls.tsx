import React, { useEffect, useState } from 'react';

const FONT_SCALE_STORAGE_KEY = 'assedioaki_font_scale';
const FONT_SCALE_EVENT = 'assedioaki-font-scale-change';
const FONT_SCALES = [0.9, 1, 1.125, 1.25] as const;
type FontScale = (typeof FONT_SCALES)[number];

const DEFAULT_SCALE: FontScale = 1;

function readStoredScale(): FontScale {
  try {
    const raw = window.localStorage.getItem(FONT_SCALE_STORAGE_KEY);
    if (!raw) return DEFAULT_SCALE;
    const parsed = Number(raw);
    if (FONT_SCALES.includes(parsed as FontScale)) {
      return parsed as FontScale;
    }
  } catch {
    // ignore storage errors
  }
  return DEFAULT_SCALE;
}

function applyRootFontScale(scale: FontScale) {
  try {
    document.documentElement.style.setProperty('--fs-scale', String(scale));
    window.localStorage.setItem(FONT_SCALE_STORAGE_KEY, String(scale));
    window.dispatchEvent(new CustomEvent(FONT_SCALE_EVENT, { detail: scale }));
  } catch {
    // ignore storage/DOM errors
  }
}

export function resetFontScale(): void {
  applyRootFontScale(DEFAULT_SCALE);
}

export const FontSizeControls: React.FC<{ compact?: boolean }> = ({ compact = false }) => {
  const [scale, setScale] = useState<FontScale>(() => readStoredScale());

  useEffect(() => {
    try {
      document.documentElement.style.setProperty('--fs-scale', String(scale));
    } catch {
      // ignore
    }
  }, [scale]);

  useEffect(() => {
    const onScaleEvent = (e: Event) => {
      const next = (e as CustomEvent<FontScale>).detail;
      if (FONT_SCALES.includes(next)) {
        setScale(next);
      }
    };
    window.addEventListener(FONT_SCALE_EVENT, onScaleEvent);
    return () => window.removeEventListener(FONT_SCALE_EVENT, onScaleEvent);
  }, []);

  const currentIdx = FONT_SCALES.indexOf(scale);

  const handleDecrease = () => {
    const next = FONT_SCALES[Math.max(0, currentIdx - 1)];
    setScale(next);
    applyRootFontScale(next);
  };

  const handleReset = () => {
    setScale(DEFAULT_SCALE);
    applyRootFontScale(DEFAULT_SCALE);
  };

  const handleIncrease = () => {
    const next = FONT_SCALES[Math.min(FONT_SCALES.length - 1, currentIdx + 1)];
    setScale(next);
    applyRootFontScale(next);
  };

  return (
    <div
      role="group"
      aria-label="Controle de tamanho do texto"
      className={`inline-flex items-center gap-1.5 ${compact ? '' : 'shrink-0'}`}
    >
      <button
        type="button"
        onClick={handleDecrease}
        disabled={scale === FONT_SCALES[0]}
        aria-label="Diminuir tamanho do texto"
        aria-pressed={scale < DEFAULT_SCALE}
        title="Diminuir texto"
        className={`w-11 h-11 rounded-xl border-2 text-sm font-bold inline-flex items-center justify-center transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
          scale < DEFAULT_SCALE
            ? 'bg-[#5B3A7E] text-white border-[#5B3A7E]'
            : 'bg-white hover:bg-[#f5f0fa] text-[#261d2e] border-[#c9bcd8]'
        }`}
      >
        A−
      </button>
      <button
        type="button"
        onClick={handleReset}
        aria-label="Tamanho padrão do texto"
        aria-pressed={scale === DEFAULT_SCALE}
        title="Tamanho padrão"
        className={`w-11 h-11 rounded-xl border-2 text-sm font-bold inline-flex items-center justify-center transition-colors cursor-pointer ${
          scale === DEFAULT_SCALE
            ? 'bg-[#5B3A7E] text-white border-[#5B3A7E]'
            : 'bg-white hover:bg-[#f5f0fa] text-[#261d2e] border-[#c9bcd8]'
        }`}
      >
        A
      </button>
      <button
        type="button"
        onClick={handleIncrease}
        disabled={scale === FONT_SCALES[FONT_SCALES.length - 1]}
        aria-label="Aumentar tamanho do texto"
        aria-pressed={scale > DEFAULT_SCALE}
        title="Aumentar texto"
        className={`w-11 h-11 rounded-xl border-2 text-sm font-bold inline-flex items-center justify-center transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
          scale > DEFAULT_SCALE
            ? 'bg-[#5B3A7E] text-white border-[#5B3A7E]'
            : 'bg-white hover:bg-[#f5f0fa] text-[#261d2e] border-[#c9bcd8]'
        }`}
      >
        A+
      </button>
    </div>
  );
};
