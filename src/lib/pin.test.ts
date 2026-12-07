import test from 'node:test';
import assert from 'node:assert/strict';
import { validateNewReportPin } from './pin';

test('validateNewReportPin rejects empty values and non-digit characters', () => {
  assert.notEqual(validateNewReportPin(''), null);
  assert.notEqual(validateNewReportPin('    '), null);
  assert.notEqual(validateNewReportPin('12a4'), null);
  assert.notEqual(validateNewReportPin('12 34'), null);
  assert.notEqual(validateNewReportPin('12-34'), null);
});

test('validateNewReportPin enforces 4 to 6 digits length', () => {
  assert.notEqual(validateNewReportPin('1'), null);
  assert.notEqual(validateNewReportPin('19'), null);
  assert.notEqual(validateNewReportPin('482'), null);
  assert.notEqual(validateNewReportPin('4829173'), null);
});

test('validateNewReportPin rejects repeated digits (e.g. 0000, 1111, 999999)', () => {
  for (const repeated of ['0000', '1111', '55555', '999999']) {
    const err = validateNewReportPin(repeated);
    assert.equal(typeof err, 'string', `Expected error message for repeated PIN ${repeated}`);
  }
});

test('validateNewReportPin rejects ascending and descending sequences (e.g. 1234, 4321)', () => {
  const sequences = [
    '0123',
    '1234',
    '2345',
    '6789',
    '12345',
    '123456',
    '3210',
    '4321',
    '9876',
    '54321',
    '654321'
  ];

  for (const seq of sequences) {
    const err = validateNewReportPin(seq);
    assert.equal(typeof err, 'string', `Expected error message for sequential PIN ${seq}`);
  }
});

test('validateNewReportPin accepts non-sequential, non-repeated 4 to 6 digit PINs', () => {
  const validPins = ['4829', '0207', '1337', '9042', '73915', '804219'];
  for (const pin of validPins) {
    assert.equal(validateNewReportPin(pin), null, `Expected ${pin} to be valid`);
  }
});
