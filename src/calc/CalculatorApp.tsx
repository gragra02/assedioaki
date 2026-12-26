import React, { useCallback, useEffect, useRef, useState } from 'react';
import App from '../App';
import {
  hasCalcPasscode,
  removeCalcPasscode,
  setCalcPasscode,
  verifyCalcPasscode
} from './calcLock';

type Operator = '+' | '−' | '×' | '÷' | null;

function formatNumber(n: number): string {
  if (!Number.isFinite(n)) return 'Erro';
  const rounded = Math.round(n * 1e10) / 1e10;
  return String(rounded).replace('.', ',');
}

function compute(a: number, b: number, op: Operator): number {
  switch (op) {
    case '+':
      return a + b;
    case '−':
      return a - b;
    case '×':
      return a * b;
    case '÷':
      return b === 0 ? NaN : a / b;
    default:
      return b;
  }
}

export const CalculatorApp: React.FC = () => {
  const [unlocked, setUnlocked] = useState(false);

  // Calculator state
  const [display, setDisplay] = useState('0');
  const [rawDigits, setRawDigits] = useState('');
  const [storedValue, setStoredValue] = useState<number | null>(null);
  const [pendingOp, setPendingOp] = useState<Operator>(null);
  const [waitingNext, setWaitingNext] = useState(false);
  const [expressionLabel, setExpressionLabel] = useState('');

  // Discreet passcode configuration modal (opened only by holding C for 2s)
  const [isConfigOpen, setIsConfigOpen] = useState(false);
  const [hasCode, setHasCode] = useState(() => hasCalcPasscode());
  const [currentCodeInput, setCurrentCodeInput] = useState('');
  const [newCodeInput, setNewCodeInput] = useState('');
  const [confirmCodeInput, setConfirmCodeInput] = useState('');
  const [configFeedback, setConfigFeedback] = useState<string | null>(null);

  const holdTimerRef = useRef<number | null>(null);

  const resetCalculator = useCallback(() => {
    setDisplay('0');
    setRawDigits('');
    setStoredValue(null);
    setPendingOp(null);
    setWaitingNext(false);
    setExpressionLabel('');
  }, []);

  const lockToCalculator = useCallback(() => {
    setUnlocked(false);
    resetCalculator();
  }, [resetCalculator]);

  // Keep title neutral at all times inside /calc/
  useEffect(() => {
    document.title = 'Calculadora';
  }, [unlocked]);

  // Lock immediately when minimized/hidden, preserving report drafts in sessionStorage
  useEffect(() => {
    if (!unlocked) return;

    const handleVisibility = () => {
      if (document.visibilityState === 'hidden') {
        lockToCalculator();
      }
    };
    const handlePageHide = () => {
      lockToCalculator();
    };

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('pagehide', handlePageHide);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('pagehide', handlePageHide);
    };
  }, [unlocked, lockToCalculator]);

  const handleDigit = useCallback(
    (digit: string) => {
      if (waitingNext || display === 'Erro') {
        setDisplay(digit);
        setRawDigits(digit);
        setWaitingNext(false);
        return;
      }
      setRawDigits((prev) => (prev.length < 16 ? prev + digit : prev));
      setDisplay((prev) => {
        if (prev === '0') return digit;
        if (prev.length >= 16) return prev;
        return prev + digit;
      });
    },
    [display, waitingNext]
  );

  const handleDecimal = useCallback(() => {
    setRawDigits('');
    if (waitingNext || display === 'Erro') {
      setDisplay('0,');
      setWaitingNext(false);
      return;
    }
    if (!display.includes(',')) {
      setDisplay((prev) => prev + ',');
    }
  }, [display, waitingNext]);

  const handleBackspace = useCallback(() => {
    if (waitingNext || display === 'Erro') return;
    setRawDigits((prev) => (prev.length > 0 ? prev.slice(0, -1) : ''));
    setDisplay((prev) => (prev.length <= 1 ? '0' : prev.slice(0, -1)));
  }, [display, waitingNext]);

  const handleToggleSign = useCallback(() => {
    setRawDigits('');
    if (display === '0' || display === 'Erro') return;
    setDisplay((prev) => (prev.startsWith('-') ? prev.slice(1) : '-' + prev));
  }, [display]);

  const handlePercent = useCallback(() => {
    setRawDigits('');
    const num = Number(display.replace(',', '.'));
    if (!Number.isFinite(num)) return;
    setDisplay(formatNumber(num / 100));
  }, [display]);

  const handleOperator = useCallback(
    (nextOp: Operator) => {
      setRawDigits('');
      const currentNum = Number(display.replace(',', '.'));
      if (!Number.isFinite(currentNum)) {
        resetCalculator();
        return;
      }

      if (storedValue !== null && pendingOp && !waitingNext) {
        const result = compute(storedValue, currentNum, pendingOp);
        setStoredValue(Number.isFinite(result) ? result : null);
        setDisplay(formatNumber(result));
        setExpressionLabel(`${formatNumber(result)} ${nextOp || ''}`);
      } else {
        setStoredValue(currentNum);
        setExpressionLabel(`${display} ${nextOp || ''}`);
      }
      setPendingOp(nextOp);
      setWaitingNext(true);
    },
    [display, pendingOp, resetCalculator, storedValue, waitingNext]
  );

  const handleEquals = useCallback(async () => {
    // Check exact digit sequence ONLY when no arithmetic operation is pending
    if (pendingOp === null && rawDigits.length >= 4 && hasCalcPasscode()) {
      const matches = await verifyCalcPasscode(rawDigits);
      if (matches) {
        setUnlocked(true);
        return;
      }
    }

    if (pendingOp === null || storedValue === null) {
      return;
    }

    const currentNum = Number(display.replace(',', '.'));
    const result = compute(storedValue, currentNum, pendingOp);
    setExpressionLabel(`${formatNumber(storedValue)} ${pendingOp} ${display} =`);
    setDisplay(formatNumber(result));
    setStoredValue(null);
    setPendingOp(null);
    setWaitingNext(true);
    setRawDigits('');
  }, [display, pendingOp, rawDigits, storedValue]);

  // Keyboard support
  useEffect(() => {
    if (unlocked || isConfigOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key >= '0' && e.key <= '9') {
        e.preventDefault();
        handleDigit(e.key);
      } else if (e.key === ',' || e.key === '.') {
        e.preventDefault();
        handleDecimal();
      } else if (e.key === '+') {
        e.preventDefault();
        handleOperator('+');
      } else if (e.key === '-') {
        e.preventDefault();
        handleOperator('−');
      } else if (e.key === '*') {
        e.preventDefault();
        handleOperator('×');
      } else if (e.key === '/') {
        e.preventDefault();
        handleOperator('÷');
      } else if (e.key === '%') {
        e.preventDefault();
        handlePercent();
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        handleBackspace();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        resetCalculator();
      } else if (e.key === 'Enter' || e.key === '=') {
        e.preventDefault();
        void handleEquals();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    handleBackspace,
    handleDecimal,
    handleDigit,
    handleEquals,
    handleOperator,
    handlePercent,
    isConfigOpen,
    resetCalculator,
    unlocked
  ]);

  const startClearHold = () => {
    if (holdTimerRef.current !== null) {
      window.clearTimeout(holdTimerRef.current);
    }
    holdTimerRef.current = window.setTimeout(() => {
      setHasCode(hasCalcPasscode());
      setCurrentCodeInput('');
      setNewCodeInput('');
      setConfirmCodeInput('');
      setConfigFeedback(null);
      setIsConfigOpen(true);
    }, 2000);
  };

  const cancelClearHold = () => {
    if (holdTimerRef.current !== null) {
      window.clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
  };

  const handleSavePasscode = async (e: React.FormEvent) => {
    e.preventDefault();
    setConfigFeedback(null);
    if (newCodeInput.trim() !== confirmCodeInput.trim()) {
      setConfigFeedback('Os dois códigos digitados não são iguais.');
      return;
    }
    const result = await setCalcPasscode(newCodeInput, hasCode ? currentCodeInput : undefined);
    if (!result.ok) {
      setConfigFeedback(result.message || 'Não foi possível salvar o código.');
      return;
    }
    setHasCode(true);
    setIsConfigOpen(false);
    resetCalculator();
  };

  const handleRemovePasscode = async () => {
    setConfigFeedback(null);
    const result = await removeCalcPasscode(currentCodeInput);
    if (!result.ok) {
      setConfigFeedback(result.message || 'Código atual incorreto.');
      return;
    }
    setHasCode(false);
    setIsConfigOpen(false);
    resetCalculator();
  };

  if (unlocked) {
    return <App isCalculatorMode onCalculatorQuickExit={lockToCalculator} />;
  }

  return (
    <div className="min-h-screen bg-[#efe9f4] text-[#261d2e] flex items-center justify-center p-4">
      <main
        aria-label="Calculadora"
        className="w-full max-w-sm bg-white border border-[#ddd1ea] rounded-3xl shadow-sm p-5 space-y-4"
      >
        <div className="bg-[#4f3461] text-white rounded-2xl p-4 text-right min-h-[104px] flex flex-col justify-between">
          <div className="text-sm text-[#efe9f4] min-h-[20px] tabular-nums truncate">
            {expressionLabel}
          </div>
          <div
            role="status"
            aria-live="polite"
            aria-label="Visor da calculadora"
            className="text-4xl font-bold tracking-tight tabular-nums break-all"
          >
            {display}
          </div>
        </div>

        <div className="grid grid-cols-4 gap-2.5">
          <button
            type="button"
            onClick={resetCalculator}
            onPointerDown={startClearHold}
            onPointerUp={cancelClearHold}
            onPointerLeave={cancelClearHold}
            onPointerCancel={cancelClearHold}
            aria-label="Limpar tudo"
            className="min-h-[60px] rounded-2xl bg-[#efe9f4] hover:bg-[#e2d8ee] active:bg-[#d5c6e6] border border-[#ddd1ea] text-[#261d2e] font-bold text-xl cursor-pointer select-none"
          >
            C
          </button>
          <button
            type="button"
            onClick={handleBackspace}
            aria-label="Apagar último dígito"
            className="min-h-[60px] rounded-2xl bg-[#efe9f4] hover:bg-[#e2d8ee] active:bg-[#d5c6e6] border border-[#ddd1ea] text-[#261d2e] font-bold text-xl cursor-pointer"
          >
            ⌫
          </button>
          <button
            type="button"
            onClick={handlePercent}
            aria-label="Porcentagem"
            className="min-h-[60px] rounded-2xl bg-[#efe9f4] hover:bg-[#e2d8ee] active:bg-[#d5c6e6] border border-[#ddd1ea] text-[#261d2e] font-bold text-xl cursor-pointer"
          >
            %
          </button>
          <button
            type="button"
            onClick={() => handleOperator('÷')}
            aria-label="Dividir"
            className="min-h-[60px] rounded-2xl bg-[#5B3A7E] hover:bg-[#4f3461] active:bg-[#3f2850] text-white font-bold text-2xl cursor-pointer"
          >
            ÷
          </button>

          {['7', '8', '9'].map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => handleDigit(d)}
              className="min-h-[60px] rounded-2xl bg-[#efe9f4] hover:bg-[#e2d8ee] active:bg-[#d5c6e6] border border-[#ddd1ea] text-[#261d2e] font-bold text-2xl tabular-nums cursor-pointer"
            >
              {d}
            </button>
          ))}
          <button
            type="button"
            onClick={() => handleOperator('×')}
            aria-label="Multiplicar"
            className="min-h-[60px] rounded-2xl bg-[#5B3A7E] hover:bg-[#4f3461] active:bg-[#3f2850] text-white font-bold text-2xl cursor-pointer"
          >
            ×
          </button>

          {['4', '5', '6'].map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => handleDigit(d)}
              className="min-h-[60px] rounded-2xl bg-[#efe9f4] hover:bg-[#e2d8ee] active:bg-[#d5c6e6] border border-[#ddd1ea] text-[#261d2e] font-bold text-2xl tabular-nums cursor-pointer"
            >
              {d}
            </button>
          ))}
          <button
            type="button"
            onClick={() => handleOperator('−')}
            aria-label="Subtrair"
            className="min-h-[60px] rounded-2xl bg-[#5B3A7E] hover:bg-[#4f3461] active:bg-[#3f2850] text-white font-bold text-2xl cursor-pointer"
          >
            −
          </button>

          {['1', '2', '3'].map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => handleDigit(d)}
              className="min-h-[60px] rounded-2xl bg-[#efe9f4] hover:bg-[#e2d8ee] active:bg-[#d5c6e6] border border-[#ddd1ea] text-[#261d2e] font-bold text-2xl tabular-nums cursor-pointer"
            >
              {d}
            </button>
          ))}
          <button
            type="button"
            onClick={() => handleOperator('+')}
            aria-label="Somar"
            className="min-h-[60px] rounded-2xl bg-[#5B3A7E] hover:bg-[#4f3461] active:bg-[#3f2850] text-white font-bold text-2xl cursor-pointer"
          >
            +
          </button>

          <button
            type="button"
            onClick={handleToggleSign}
            aria-label="Inverter sinal"
            className="min-h-[60px] rounded-2xl bg-[#efe9f4] hover:bg-[#e2d8ee] active:bg-[#d5c6e6] border border-[#ddd1ea] text-[#261d2e] font-bold text-xl cursor-pointer"
          >
            +/−
          </button>
          <button
            type="button"
            onClick={() => handleDigit('0')}
            className="min-h-[60px] rounded-2xl bg-[#efe9f4] hover:bg-[#e2d8ee] active:bg-[#d5c6e6] border border-[#ddd1ea] text-[#261d2e] font-bold text-2xl tabular-nums cursor-pointer"
          >
            0
          </button>
          <button
            type="button"
            onClick={handleDecimal}
            aria-label="Vírgula decimal"
            className="min-h-[60px] rounded-2xl bg-[#efe9f4] hover:bg-[#e2d8ee] active:bg-[#d5c6e6] border border-[#ddd1ea] text-[#261d2e] font-bold text-2xl cursor-pointer"
          >
            ,
          </button>
          <button
            type="button"
            onClick={() => void handleEquals()}
            aria-label="Igual"
            className="min-h-[60px] rounded-2xl bg-[#4f3461] hover:bg-[#3f2850] active:bg-[#261d2e] text-white font-bold text-2xl cursor-pointer"
          >
            =
          </button>
        </div>
      </main>

      {isConfigOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="calc-passcode-title"
          className="fixed inset-0 z-50 bg-[#261d2e]/60 flex items-center justify-center p-4"
        >
          <form
            onSubmit={handleSavePasscode}
            className="w-full max-w-sm bg-white rounded-2xl p-5 space-y-4 border border-[#ddd1ea] shadow-lg"
          >
            <h2 id="calc-passcode-title" className="text-lg font-bold text-[#261d2e]">
              {hasCode ? 'Alterar código de abertura' : 'Definir código de abertura'}
            </h2>
            <p className="text-sm text-[#4f3461] leading-relaxed">
              Digite esse código e toque em <strong>=</strong> para abrir. Use um código diferente do PIN dos seus relatos.
            </p>

            {hasCode && (
              <div>
                <label htmlFor="calc-current-code" className="block text-sm font-semibold text-[#261d2e] mb-1">
                  Código atual
                </label>
                <input
                  id="calc-current-code"
                  type="password"
                  inputMode="numeric"
                  pattern="\d*"
                  maxLength={8}
                  required
                  value={currentCodeInput}
                  onChange={(e) => setCurrentCodeInput(e.target.value.replace(/\D/g, ''))}
                  className="w-full min-h-[44px] px-3 border border-[#ddd1ea] rounded-xl text-base text-[#261d2e] bg-[#efe9f4]/40"
                />
              </div>
            )}

            <div>
              <label htmlFor="calc-new-code" className="block text-sm font-semibold text-[#261d2e] mb-1">
                Novo código (4 a 8 números)
              </label>
              <input
                id="calc-new-code"
                type="password"
                inputMode="numeric"
                pattern="\d*"
                maxLength={8}
                required
                value={newCodeInput}
                onChange={(e) => setNewCodeInput(e.target.value.replace(/\D/g, ''))}
                className="w-full min-h-[44px] px-3 border border-[#ddd1ea] rounded-xl text-base text-[#261d2e] bg-[#efe9f4]/40"
              />
            </div>

            <div>
              <label htmlFor="calc-confirm-code" className="block text-sm font-semibold text-[#261d2e] mb-1">
                Confirmar código
              </label>
              <input
                id="calc-confirm-code"
                type="password"
                inputMode="numeric"
                pattern="\d*"
                maxLength={8}
                required
                value={confirmCodeInput}
                onChange={(e) => setConfirmCodeInput(e.target.value.replace(/\D/g, ''))}
                className="w-full min-h-[44px] px-3 border border-[#ddd1ea] rounded-xl text-base text-[#261d2e] bg-[#efe9f4]/40"
              />
            </div>

            {configFeedback && (
              <p role="alert" className="text-sm font-medium text-[#7A1F38]">
                {configFeedback}
              </p>
            )}

            <div className="flex flex-wrap gap-2 pt-1">
              <button
                type="submit"
                className="flex-1 min-h-[44px] px-4 py-2 bg-[#5B3A7E] hover:bg-[#4f3461] text-white font-semibold text-sm rounded-xl cursor-pointer"
              >
                Salvar
              </button>
              {hasCode && (
                <button
                  type="button"
                  onClick={() => void handleRemovePasscode()}
                  className="min-h-[44px] px-3 py-2 bg-[#FDEEF2] hover:bg-[#f9dce4] text-[#7A1F38] border border-[#9B2C4A] font-semibold text-sm rounded-xl cursor-pointer"
                >
                  Remover
                </button>
              )}
              <button
                type="button"
                onClick={() => setIsConfigOpen(false)}
                className="min-h-[44px] px-4 py-2 bg-[#efe9f4] hover:bg-[#e2d8ee] text-[#261d2e] font-semibold text-sm rounded-xl cursor-pointer"
              >
                Cancelar
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
