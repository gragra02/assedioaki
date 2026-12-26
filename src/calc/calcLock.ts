export const CALC_PASSCODE_STORAGE_KEY = 'calc_prefs_v1';
const CALC_PBKDF2_ITERATIONS = 100000;

interface StoredCalcPasscode {
  salt: string;
  hash: string;
  iterations: number;
}

function getSafeLocalStorage(): Storage | null {
  try {
    return typeof window !== 'undefined' && window.localStorage ? window.localStorage : null;
  } catch {
    return null;
  }
}

export function validateCalcPasscode(code: string): { valid: boolean; message?: string } {
  const trimmed = code.trim();
  if (!/^\d{4,8}$/.test(trimmed)) {
    return { valid: false, message: 'Use de 4 a 8 números.' };
  }
  if (/^(\d)\1+$/.test(trimmed)) {
    return { valid: false, message: 'Evite repetir o mesmo número em todos os dígitos.' };
  }
  return { valid: true };
}

async function derivePasscodeHash(
  code: string,
  salt: Uint8Array,
  iterations: number = CALC_PBKDF2_ITERATIONS
): Promise<string> {
  const encoder = new TextEncoder();
  const keyMaterial = await window.crypto.subtle.importKey(
    'raw',
    encoder.encode(code),
    'PBKDF2',
    false,
    ['deriveBits']
  );

  const bits = await window.crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt,
      iterations,
      hash: 'SHA-256'
    },
    keyMaterial,
    256
  );

  return btoa(String.fromCharCode(...new Uint8Array(bits)));
}

function readStoredPasscode(): StoredCalcPasscode | null {
  const storage = getSafeLocalStorage();
  if (!storage) return null;
  try {
    const raw = storage.getItem(CALC_PASSCODE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredCalcPasscode>;
    if (
      typeof parsed?.salt === 'string' &&
      typeof parsed?.hash === 'string' &&
      typeof parsed?.iterations === 'number'
    ) {
      return parsed as StoredCalcPasscode;
    }
  } catch {
    // Ignore parse errors
  }
  return null;
}

export function hasCalcPasscode(): boolean {
  return readStoredPasscode() !== null;
}

export async function verifyCalcPasscode(candidate: string): Promise<boolean> {
  const stored = readStoredPasscode();
  if (!stored) return false;
  if (!/^\d{4,8}$/.test(candidate)) return false;

  try {
    const salt = Uint8Array.from(atob(stored.salt), (c) => c.charCodeAt(0));
    const computed = await derivePasscodeHash(candidate, salt, stored.iterations);
    return computed === stored.hash;
  } catch {
    return false;
  }
}

export async function setCalcPasscode(
  newCode: string,
  currentCode?: string
): Promise<{ ok: boolean; message?: string }> {
  const trimmedNew = newCode.trim();
  const validation = validateCalcPasscode(trimmedNew);
  if (!validation.valid) {
    return { ok: false, message: validation.message };
  }

  if (hasCalcPasscode()) {
    const currentOk = await verifyCalcPasscode((currentCode || '').trim());
    if (!currentOk) {
      return { ok: false, message: 'Código atual incorreto.' };
    }
  }

  const salt = window.crypto.getRandomValues(new Uint8Array(16));
  const hash = await derivePasscodeHash(trimmedNew, salt, CALC_PBKDF2_ITERATIONS);
  const payload: StoredCalcPasscode = {
    salt: btoa(String.fromCharCode(...salt)),
    hash,
    iterations: CALC_PBKDF2_ITERATIONS
  };

  const storage = getSafeLocalStorage();
  if (!storage) {
    return { ok: false, message: 'Armazenamento indisponível neste navegador.' };
  }
  storage.setItem(CALC_PASSCODE_STORAGE_KEY, JSON.stringify(payload));
  return { ok: true };
}

export async function removeCalcPasscode(
  currentCode: string
): Promise<{ ok: boolean; message?: string }> {
  if (!hasCalcPasscode()) return { ok: true };
  const currentOk = await verifyCalcPasscode(currentCode.trim());
  if (!currentOk) {
    return { ok: false, message: 'Código atual incorreto.' };
  }
  const storage = getSafeLocalStorage();
  storage?.removeItem(CALC_PASSCODE_STORAGE_KEY);
  return { ok: true };
}
