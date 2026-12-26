import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PIN_INVALID_MESSAGE,
  PIN_LOCKED_MESSAGE,
  getPinErrorMessage,
  parsePinLookupResult,
  parsePinMutationStatus
} from './pinRpc.ts';

test('parsePinLookupResult handles ok, invalid, and locked structured statuses', () => {
  const ok = parsePinLookupResult({ status: 'ok', report: { id: 'ASK-2026-10001' } });
  assert.equal(ok.status, 'ok');
  assert.equal((ok.report as { id?: string })?.id, 'ASK-2026-10001');

  const invalid = parsePinLookupResult({ status: 'invalid' });
  assert.equal(invalid.status, 'invalid');
  assert.equal(invalid.report, null);

  const locked = parsePinLookupResult({ status: 'locked' });
  assert.equal(locked.status, 'locked');
  assert.equal(locked.report, null);
});

test('parsePinMutationStatus handles structured status and legacy boolean', () => {
  assert.equal(parsePinMutationStatus({ status: 'ok' }), 'ok');
  assert.equal(parsePinMutationStatus({ status: 'invalid' }), 'invalid');
  assert.equal(parsePinMutationStatus({ status: 'locked' }), 'locked');
  assert.equal(parsePinMutationStatus(true), 'ok');
  assert.equal(parsePinMutationStatus(false), 'invalid');
});

test('getPinErrorMessage returns same neutral message for invalid and warm message for locked', () => {
  assert.equal(getPinErrorMessage('invalid'), PIN_INVALID_MESSAGE);
  assert.equal(getPinErrorMessage('locked'), PIN_LOCKED_MESSAGE);
});
