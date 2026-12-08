import { getCityCoordinates } from './scCities';

/** Centro usado quando ainda não há cidade escolhida (apenas para o mapa não ficar vazio). */
export const DEFAULT_MAP_CENTER: [number, number] = [-27.5954, -48.548];

/** Coordenadas do centro da cidade, ou um centro padrão se a cidade ainda não foi escolhida. */
export function getCityCenter(city: string | null | undefined): [number, number] {
  return city && city.trim() ? getCityCoordinates(city) : DEFAULT_MAP_CENTER;
}

const AUTO_ADDRESS_PREFIXES = [
  'Ponto aproximado',
  'Localização informada',
  'Localização exata',
  'Sem localização',
  'Ambiente Virtual •'
];

/**
 * Indica se um texto de "Bairro ou ponto de referência" foi gerado automaticamente
 * pelo app em versões anteriores (e não escrito pela pessoa).
 */
export function isAutoLocationAddress(
  address: string | null | undefined,
  city?: string | null,
  state?: string | null
): boolean {
  const trimmed = (address || '').trim();
  if (!trimmed) return true;
  if (AUTO_ADDRESS_PREFIXES.some((prefix) => trimmed.startsWith(prefix))) return true;
  if (city && city.trim() && trimmed === `${city.trim()} (${(state || 'SC').trim()})`) return true;
  return false;
}

/** Mantém apenas o que a pessoa escreveu: textos automáticos antigos viram campo vazio. */
export function cleanLocationAddress(
  address: string | null | undefined,
  city?: string | null,
  state?: string | null
): string {
  return isAutoLocationAddress(address, city, state) ? '' : (address || '').trim();
}

/** Junta partes de um local ignorando as vazias (ex.: endereço vazio + cidade). */
export function joinPlaceParts(...parts: Array<string | null | undefined>): string {
  return parts
    .map((part) => (part || '').trim())
    .filter(Boolean)
    .join(', ');
}

/** "Cidade (UF)" ou vazio quando não há cidade. */
export function formatCityState(city: string | null | undefined, state?: string | null): string {
  const c = (city || '').trim();
  return c ? `${c} (${(state || 'SC').trim()})` : '';
}
