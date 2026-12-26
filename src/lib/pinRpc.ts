export type PinRpcStatus = 'ok' | 'invalid' | 'locked';

export const PIN_INVALID_MESSAGE =
  'Esse código ou PIN não confere. Tente de novo, sem pressa.';

export const PIN_LOCKED_MESSAGE =
  'Muitas tentativas seguidas neste código. Por sua segurança, aguarde 15 minutos e tente novamente com calma.';

export interface PinLookupParsed<T = Record<string, unknown>> {
  status: PinRpcStatus;
  report: T | null;
}

export function getPinErrorMessage(status: PinRpcStatus): string {
  return status === 'locked' ? PIN_LOCKED_MESSAGE : PIN_INVALID_MESSAGE;
}

export function parsePinMutationStatus(
  data: unknown,
  error?: { message?: string } | null
): PinRpcStatus {
  if (error?.message?.includes('TOO_MANY_ATTEMPTS')) {
    return 'locked';
  }
  if (error) {
    return 'invalid';
  }
  if (data === true) {
    return 'ok';
  }
  if (data && typeof data === 'object' && 'status' in data) {
    const status = (data as { status?: unknown }).status;
    if (status === 'ok' || status === 'locked' || status === 'invalid') {
      return status;
    }
  }
  return 'invalid';
}

export function parsePinLookupResult<T = Record<string, unknown>>(
  data: unknown,
  error?: { message?: string } | null
): PinLookupParsed<T> {
  if (error?.message?.includes('TOO_MANY_ATTEMPTS')) {
    return { status: 'locked', report: null };
  }
  if (error || !data) {
    return { status: 'invalid', report: null };
  }
  if (typeof data === 'object' && 'status' in data) {
    const payload = data as { status?: unknown; report?: unknown };
    if (payload.status === 'locked') {
      return { status: 'locked', report: null };
    }
    if (payload.status === 'ok' && payload.report && typeof payload.report === 'object') {
      return { status: 'ok', report: payload.report as T };
    }
    return { status: 'invalid', report: null };
  }
  // Compatibilidade com retorno legado direto do relato
  if (typeof data === 'object' && 'id' in data) {
    return { status: 'ok', report: data as T };
  }
  return { status: 'invalid', report: null };
}
