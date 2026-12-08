/**
 * Valida o PIN escolhido ao criar um novo relato.
 * Regras:
 * - Apenas dígitos numéricos (0-9), de 4 a 6 caracteres
 * - Recusa números todos iguais (ex.: 0000, 1111, 999999)
 * - Recusa sequências estritamente crescentes ou decrescentes (ex.: 1234, 4321, 123456)
 *
 * Retorna uma mensagem acolhedora em português quando inválido, ou null quando válido.
 */
export function validateNewReportPin(pin: string): string | null {
  if (!pin || pin.trim().length === 0) {
    return 'Escolha um PIN de 4 a 6 números para consultar, editar e apagar o seu relato depois.';
  }

  if (!/^\d+$/.test(pin)) {
    return 'Use apenas números no seu PIN, sem letras ou espaços.';
  }

  if (pin.length < 4 || pin.length > 6) {
    return 'Seu PIN precisa ter de 4 a 6 números.';
  }

  if (/^(\d)\1+$/.test(pin)) {
    return 'Para proteger melhor o seu relato, evite repetir o mesmo número (como 0000 ou 1111). Escolha outra combinação.';
  }

  const digits = Array.from(pin, (ch) => Number(ch));
  let isAscending = true;
  let isDescending = true;

  for (let i = 1; i < digits.length; i++) {
    const diff = digits[i] - digits[i - 1];
    if (diff !== 1) isAscending = false;
    if (diff !== -1) isDescending = false;
  }

  if (isAscending || isDescending) {
    return 'Para proteger melhor o seu relato, evite sequências fáceis como 1234 ou 4321. Escolha uma combinação só sua.';
  }

  return null;
}
