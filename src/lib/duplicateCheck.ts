import { Report } from '../types';
import { calculateDistanceKm } from './geo';

export interface DuplicateCandidate {
  title: string;
  description: string;
  city: string;
  lat: number;
  lng: number;
}

function normalizeText(value: string | null | undefined): string {
  return (value || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ');
}

function isTextSimilar(aRaw: string, bRaw: string): boolean {
  const a = normalizeText(aRaw);
  const b = normalizeText(bRaw);
  if (!a || !b) return false;
  if (a === b) return true;
  if (a.length >= 15 && b.length >= 15 && (a.includes(b) || b.includes(a))) {
    return true;
  }
  return false;
}

function isSameLocationCell(candidate: DuplicateCandidate, existing: Report): boolean {
  const candidateHasCoords =
    Number.isFinite(candidate.lat) &&
    Number.isFinite(candidate.lng) &&
    candidate.lat !== 0 &&
    candidate.lng !== 0;
  const existingHasCoords =
    Number.isFinite(existing.lat) &&
    Number.isFinite(existing.lng) &&
    existing.lat !== 0 &&
    existing.lng !== 0;

  if (candidateHasCoords && existingHasCoords) {
    return calculateDistanceKm(candidate.lat, candidate.lng, existing.lat, existing.lng) <= 0.7;
  }

  const candidateCity = normalizeText(candidate.city);
  const existingCity = normalizeText(existing.city);
  return Boolean(candidateCity && existingCity && candidateCity === existingCity);
}

/**
 * Compara um novo relato apenas contra os relatos da própria usuária
 * para alertar sobre possível envio duplicado no mesmo local.
 */
export function findDuplicateOwnReport(
  candidate: DuplicateCandidate,
  ownReports: Report[]
): Report | null {
  if (!ownReports || ownReports.length === 0) return null;

  for (const existing of ownReports) {
    if (!isSameLocationCell(candidate, existing)) continue;

    const sameTitle = isTextSimilar(candidate.title, existing.title);
    const sameDescription = isTextSimilar(candidate.description, existing.description);

    if (sameTitle || sameDescription) {
      return existing;
    }
  }

  return null;
}
