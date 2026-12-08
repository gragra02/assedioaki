/**
 * O banco recusa envios com mensagens que começam com "AKI:" (filtro e limite).
 * Só essas são mostradas à pessoa; outros erros viram a mensagem padrão.
 */
export function getServerRefusal(message: string | null | undefined, fallback: string): string {
  const text = (message || '').trim();
  return text.startsWith('AKI:') ? text.slice(4).trim() : fallback;
}
