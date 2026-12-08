import test from 'node:test';
import assert from 'node:assert/strict';
import { findDuplicateOwnReport } from './duplicateCheck.ts';
import { Report } from '../types.ts';

function makeOwnReport(overrides: Partial<Report> = {}): Report {
  return {
    id: 'ASK-2026-10001',
    accessKey: '4829',
    isAnonymous: true,
    title: 'Abordagem no ponto de ônibus',
    category: 'importunacao_sexual',
    locationType: 'transporte_publico',
    address: 'Centro',
    city: 'Palhoça',
    state: 'SC',
    lat: -27.645,
    lng: -48.669,
    dateTime: '2026-12-08T10:00',
    periodOfDay: 'manha',
    description: 'Homem seguiu e fez comentários invasivos no ponto.',
    riskLevel: 'alto',
    status: 'registrada',
    createdAt: '2026-12-08T13:00:00.000Z',
    updatedAt: '2026-12-08T13:00:00.000Z',
    timeline: [],
    registeredByCurrentUser: true,
    ...overrides
  };
}

test('detects duplicate own report in the same grid cell with same title', () => {
  const own = [makeOwnReport()];
  const match = findDuplicateOwnReport(
    {
      title: 'Abordagem no ponto de ônibus',
      description: 'Outro texto qualquer',
      city: 'Palhoça',
      lat: -27.6452,
      lng: -48.6691
    },
    own
  );
  assert.equal(match?.id, 'ASK-2026-10001');
});

test('does not flag report in a different location cell', () => {
  const own = [makeOwnReport()];
  const match = findDuplicateOwnReport(
    {
      title: 'Abordagem no ponto de ônibus',
      description: 'Homem seguiu e fez comentários invasivos no ponto.',
      city: 'Florianópolis',
      lat: -27.5954,
      lng: -48.548
    },
    own
  );
  assert.equal(match, null);
});

test('does not flag report in the same location when content is different', () => {
  const own = [makeOwnReport()];
  const match = findDuplicateOwnReport(
    {
      title: 'Assédio em loja do shopping',
      description: 'Situação completamente diferente ocorrida à tarde.',
      city: 'Palhoça',
      lat: -27.6451,
      lng: -48.6692
    },
    own
  );
  assert.equal(match, null);
});
