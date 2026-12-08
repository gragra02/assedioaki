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

test('validateNewReportPin enforces 6 digits length', () => {
  assert.notEqual(validateNewReportPin('1'), null);
  assert.notEqual(validateNewReportPin('19'), null);
  assert.notEqual(validateNewReportPin('482'), null);
  assert.notEqual(validateNewReportPin('4829'), null);
  assert.notEqual(validateNewReportPin('48291'), null);
  assert.notEqual(validateNewReportPin('4829173'), null);
});

test('validateNewReportPin rejects repeated digits (e.g. 000000, 111111, 999999)', () => {
  for (const repeated of ['000000', '111111', '555555', '999999']) {
    const err = validateNewReportPin(repeated);
    assert.equal(typeof err, 'string', `Expected error message for repeated PIN ${repeated}`);
  }
});

test('validateNewReportPin rejects ascending and descending sequences (e.g. 123456, 654321)', () => {
  const sequences = [
    '012345',
    '123456',
    '456789',
    '987654',
    '654321',
    '543210'
  ];

  for (const seq of sequences) {
    const err = validateNewReportPin(seq);
    assert.equal(typeof err, 'string', `Expected error message for sequential PIN ${seq}`);
  }
});

test('validateNewReportPin accepts non-sequential, non-repeated 6 digit PINs', () => {
  const validPins = ['482915', '020794', '133742', '904281', '739158', '804219'];
  for (const pin of validPins) {
    assert.equal(validateNewReportPin(pin), null, `Expected ${pin} to be valid`);
  }
});
