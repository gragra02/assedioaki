import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isValidSupabaseConfig,
  mapAdminReportUpdateToDbRow,
  mapDbRowToReport,
  mapReportToDbRow
} from './supabase';

test('rejects empty or placeholder Supabase credentials', () => {
  assert.equal(isValidSupabaseConfig('', ''), false);
  assert.equal(
    isValidSupabaseConfig('https://seu_project_url_aqui.supabase.co', 'sua_chave_anon_aqui'),
    false
  );
  assert.equal(
    isValidSupabaseConfig('https://your_supabase_url.supabase.co', 'abc123'),
    false
  );
  assert.equal(isValidSupabaseConfig('not-a-url', 'valid-key'), false);
});

test('accepts valid http/https Supabase URL and non-placeholder key', () => {
  assert.equal(
    isValidSupabaseConfig('https://abcdefgh.supabase.co', 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9'),
    true
  );
});

test('mapDbRowToReport safely normalizes null access_key from pin_hash trigger to empty string', () => {
  const mapped = mapDbRowToReport({
    id: 'ASK-2026-30956',
    access_key: null,
    is_anonymous: true,
    title: 'Relato protegido',
    category: 'importunacao_sexual',
    location_type: 'transporte_publico',
    address: 'Centro',
    city: 'Florianópolis',
    state: 'SC',
    lat: -27.5954,
    lng: -48.548,
    date_time: '2026-12-03T18:45',
    period_of_day: 'noite',
    description: 'Resumo',
    aggressor_details: null,
    witnesses: null,
    risk_level: 'alto',
    status: 'registrada',
    forward_destination: null,
    created_at: '2026-12-03T21:45:00.000Z',
    updated_at: '2026-12-03T21:45:00.000Z',
    encrypted_payload: '{"ciphertext":"abc","iv":"def","salt":"ghi"}',
    encryption_hash: '123456',
    timeline: null,
    attachments: null
  });

  assert.equal(mapped.id, 'ASK-2026-30956');
  assert.strictEqual(mapped.accessKey, '');
  assert.deepEqual(mapped.timeline, []);
  assert.deepEqual(mapped.attachments, []);
});

test('mapReportToDbRow preserves access_key on insert so DB trigger can generate pin_hash', () => {
  const row = mapReportToDbRow({
    id: 'ASK-2026-30956',
    accessKey: '4829',
    isAnonymous: true,
    title: 'Relato novo',
    category: 'importunacao_sexual',
    locationType: 'via_publica',
    address: 'Centro',
    city: 'Florianópolis',
    state: 'SC',
    lat: -27.5954,
    lng: -48.548,
    dateTime: '2026-12-03T18:45',
    periodOfDay: 'noite',
    description: 'Texto',
    riskLevel: 'alto',
    status: 'registrada',
    createdAt: '2026-12-03T21:45:00.000Z',
    updatedAt: '2026-12-03T21:45:00.000Z',
    timeline: []
  });

  assert.equal(row.id, 'ASK-2026-30956');
  assert.equal(row.access_key, '4829');
  assert.equal(row.date_time, '2026-12-03T18:45');
  assert.equal(row.period_of_day, 'noite');
});

test('mapDbRowToReport maps 15-column reports_public view rows and marks null lat/lng as hideLocation', () => {
  const publicRow = mapDbRowToReport({
    id: 'ASK-2026-44556',
    title: 'Relato público na view',
    description: 'Texto visível',
    category: 'perseguicao',
    location_type: 'internet',
    address: 'Sem localização no mapa (apenas relato)',
    city: 'Joinville',
    state: 'SC',
    lat: null,
    lng: null,
    date_time: '2026-12-03T20:30',
    period_of_day: 'noite',
    risk_level: 'grave',
    status: 'registrada',
    created_at: '2026-12-03T23:30:00.000Z'
  });

  assert.equal(publicRow.id, 'ASK-2026-44556');
  assert.strictEqual(publicRow.accessKey, '');
  assert.equal(publicRow.isAnonymous, true);
  assert.equal(publicRow.updatedAt, '2026-12-03T23:30:00.000Z');
  assert.equal(publicRow.hideLocation, true);
  assert.equal(publicRow.lat, 0);
  assert.equal(publicRow.lng, 0);
  assert.deepEqual(publicRow.timeline, []);
  assert.deepEqual(publicRow.attachments, []);
});

test('mapReportToDbRow sends null lat/lng when hideLocation is true so exact coords never go to DB', () => {
  const hiddenRow = mapReportToDbRow({
    id: 'ASK-2026-77889',
    accessKey: '4829',
    isAnonymous: true,
    title: 'Relato sem ponto no mapa',
    category: 'violencia_virtual',
    locationType: 'internet',
    address: 'Sem localização no mapa (apenas relato)',
    city: 'Florianópolis',
    state: 'SC',
    lat: -27.595412,
    lng: -48.548019,
    hideLocation: true,
    dateTime: '2026-12-03T20:30',
    periodOfDay: 'noite',
    description: 'Texto',
    riskLevel: 'alto',
    status: 'registrada',
    createdAt: '2026-12-03T23:30:00.000Z',
    updatedAt: '2026-12-03T23:30:00.000Z',
    timeline: []
  });

  assert.strictEqual(hiddenRow.lat, null);
  assert.strictEqual(hiddenRow.lng, null);
});

test('mapReportToDbRow never sends aggressor_details or witnesses in plaintext', () => {
  const row = mapReportToDbRow({
    id: 'ASK-2026-99112',
    accessKey: '482915',
    isAnonymous: true,
    title: 'Relato protegido',
    category: 'importunacao_sexual',
    locationType: 'via_publica',
    address: 'Centro',
    city: 'Palhoça',
    state: 'SC',
    lat: -27.645,
    lng: -48.669,
    dateTime: '2026-12-08T15:00',
    periodOfDay: 'tarde',
    description: 'Texto público',
    aggressorDetails: 'Camisa azul',
    witnesses: 'Motorista do ônibus',
    riskLevel: 'alto',
    status: 'registrada',
    createdAt: '2026-12-08T18:00:00.000Z',
    updatedAt: '2026-12-08T18:00:00.000Z',
    timeline: []
  });

  assert.strictEqual(row.aggressor_details, null);
  assert.strictEqual(row.witnesses, null);
});

test('mapAdminReportUpdateToDbRow never overwrites encrypted_payload, encryption_hash, or access_key', () => {
  const row = mapAdminReportUpdateToDbRow({
    id: 'ASK-2026-99113',
    accessKey: '',
    isAnonymous: true,
    title: 'Relato editado pelo admin',
    category: 'importunacao_sexual',
    locationType: 'via_publica',
    address: 'Centro',
    city: 'Palhoça',
    state: 'SC',
    lat: -27.645,
    lng: -48.669,
    dateTime: '2026-12-08T15:00',
    periodOfDay: 'tarde',
    description: 'Texto público',
    aggressorDetails: 'Camisa azul',
    witnesses: 'Motorista do ônibus',
    riskLevel: 'alto',
    status: 'registrada',
    encryptedPayload: undefined,
    encryptionHash: undefined,
    createdAt: '2026-12-08T18:00:00.000Z',
    updatedAt: '2026-12-08T18:00:00.000Z',
    timeline: []
  });

  assert.strictEqual('encrypted_payload' in row, false);
  assert.strictEqual('encryption_hash' in row, false);
  assert.strictEqual('access_key' in row, false);
  assert.strictEqual(row.aggressor_details, null);
  assert.strictEqual(row.witnesses, null);
});
