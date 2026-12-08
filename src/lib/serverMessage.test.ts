import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getServerRefusal } from './serverMessage';

test('shows refusal messages written for the person', () => {
  assert.equal(getServerRefusal('AKI: Escolha outro.', 'padrão'), 'Escolha outro.');
});

test('hides internal database errors', () => {
  assert.equal(getServerRefusal('duplicate key value violates...', 'padrão'), 'padrão');
  assert.equal(getServerRefusal(undefined, 'padrão'), 'padrão');
});
