import { ReportDraft } from '../types';

export const DRAFT_STORAGE_KEY = 'assedioaki_report_draft';
export const DRAFT_TTL_MS = 24 * 60 * 60 * 1000;
export type DraftSaveMode = 'session' | 'persistent';

interface StoredPersistentDraft extends ReportDraft {
  version: 2;
  expiresAt: number;
}

function getSafeStorage(kind: 'sessionStorage' | 'localStorage'): Storage | null {
  try {
    if (typeof window !== 'undefined' && window[kind]) {
      return window[kind];
    }
    const globalObj = globalThis as unknown as Record<string, Storage | undefined>;
    return globalObj[kind] ?? null;
  } catch {
    return null;
  }
}

/**
 * Remove do localStorage qualquer rascunho vencido (> 24h) ou no formato antigo.
 */
export function purgeExpiredOrLegacyPersistentDraft(nowMs: number = Date.now()): void {
  const local = getSafeStorage('localStorage');
  if (!local) return;
  try {
    const raw = local.getItem(DRAFT_STORAGE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw) as Partial<StoredPersistentDraft> | null;
    const isValidV2 =
      Boolean(parsed) &&
      typeof parsed?.step === 'number' &&
      parsed?.version === 2 &&
      typeof parsed?.expiresAt === 'number' &&
      Number.isFinite(parsed.expiresAt) &&
      parsed.expiresAt > nowMs;

    if (!isValidV2) {
      local.removeItem(DRAFT_STORAGE_KEY);
    }
  } catch {
    local.removeItem(DRAFT_STORAGE_KEY);
  }
}

/**
 * Salva o rascunho do relato.
 * - 'session' (padrão): salva apenas em sessionStorage (automático e saída de emergência).
 * - 'persistent': salva em localStorage com validade de 24 horas (apenas após confirmação).
 */
export function saveReportDraft(
  draft: ReportDraft,
  mode: DraftSaveMode = 'session',
  nowMs: number = Date.now()
): void {
  const baseDraft: ReportDraft = {
    ...draft,
    secretPin: '',
    savedAt: new Date(nowMs).toISOString()
  };

  if (mode === 'session') {
    const session = getSafeStorage('sessionStorage');
    if (!session) return;
    try {
      session.setItem(DRAFT_STORAGE_KEY, JSON.stringify(baseDraft));
    } catch (error) {
      console.warn('Failed to save draft to sessionStorage:', error);
    }
    return;
  }

  const local = getSafeStorage('localStorage');
  if (!local) return;
  try {
    const persistentDraft: StoredPersistentDraft = {
      ...baseDraft,
      version: 2,
      expiresAt: nowMs + DRAFT_TTL_MS
    };
    local.setItem(DRAFT_STORAGE_KEY, JSON.stringify(persistentDraft));
  } catch (error) {
    console.warn('Failed to save draft to localStorage:', error);
  }
}

/**
 * Recupera o rascunho salvo (priorizando sessionStorage, depois localStorage válido).
 */
export function getReportDraft(nowMs: number = Date.now()): ReportDraft | null {
  purgeExpiredOrLegacyPersistentDraft(nowMs);

  const session = getSafeStorage('sessionStorage');
  if (session) {
    try {
      const sessionRaw = session.getItem(DRAFT_STORAGE_KEY);
      if (sessionRaw) {
        const parsed = JSON.parse(sessionRaw);
        if (parsed && typeof parsed.step === 'number') {
          return parsed as ReportDraft;
        }
      }
    } catch (error) {
      console.warn('Failed to load draft from sessionStorage:', error);
    }
  }

  const local = getSafeStorage('localStorage');
  if (local) {
    try {
      const localRaw = local.getItem(DRAFT_STORAGE_KEY);
      if (localRaw) {
        const parsed = JSON.parse(localRaw) as Partial<StoredPersistentDraft>;
        if (
          parsed &&
          typeof parsed.step === 'number' &&
          parsed.version === 2 &&
          typeof parsed.expiresAt === 'number' &&
          parsed.expiresAt > nowMs
        ) {
          return parsed as ReportDraft;
        }
      }
    } catch (error) {
      console.warn('Failed to load draft from localStorage:', error);
    }
  }

  return null;
}

/**
 * Apaga o rascunho dos dois locais (sessionStorage e localStorage).
 */
export function clearReportDraft(): void {
  try {
    getSafeStorage('sessionStorage')?.removeItem(DRAFT_STORAGE_KEY);
  } catch (error) {
    console.warn('Failed to clear draft from sessionStorage:', error);
  }
  try {
    getSafeStorage('localStorage')?.removeItem(DRAFT_STORAGE_KEY);
  } catch (error) {
    console.warn('Failed to clear draft from localStorage:', error);
  }
}

/**
 * Verifica se existe um rascunho válido salvo.
 */
export function hasReportDraft(nowMs: number = Date.now()): boolean {
  return getReportDraft(nowMs) !== null;
}
