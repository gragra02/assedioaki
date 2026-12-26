import test from 'node:test';
import assert from 'node:assert/strict';

if (typeof globalThis.window === 'undefined') {
  (globalThis as unknown as { window: typeof globalThis }).window = globalThis;
}

import {
  CALC_PASSCODE_STORAGE_KEY,
  hasCalcPasscode,
  removeCalcPasscode,
  setCalcPasscode,
  verifyCalcPasscode
} from './calcLock';

function installMemoryLocalStorage() {
  const store = new Map<string, string>();
  const mockStorage = {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.has(key) ? store.get(key)! : null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, String(value));
    }
  } as Storage;

  (globalThis.window as unknown as { localStorage: Storage }).localStorage = mockStorage;
  return mockStorage;
}

test('calcLock stores only salt + hash (never plaintext) and compares exact digits including leading zero', async () => {
  const storage = installMemoryLocalStorage();

  const created = await setCalcPasscode('0482');
  assert.equal(created.ok, true);
  assert.equal(hasCalcPasscode(), true);

  const rawStored = storage.getItem(CALC_PASSCODE_STORAGE_KEY) || '';
  assert.equal(rawStored.includes('0482'), false);
  const parsed = JSON.parse(rawStored);
  assert.ok(typeof parsed.salt === 'string' && parsed.salt.length > 0);
  assert.ok(typeof parsed.hash === 'string' && parsed.hash.length > 0);

  assert.equal(await verifyCalcPasscode('0482'), true);
  assert.equal(await verifyCalcPasscode('482'), false);
  assert.equal(await verifyCalcPasscode('9999'), false);
});

test('calcLock requires current passcode to change or remove passcode', async () => {
  installMemoryLocalStorage();
  await setCalcPasscode('0482');

  const wrongChange = await setCalcPasscode('5913', '0000');
  assert.equal(wrongChange.ok, false);
  assert.equal(await verifyCalcPasscode('0482'), true);

  const okChange = await setCalcPasscode('5913', '0482');
  assert.equal(okChange.ok, true);
  assert.equal(await verifyCalcPasscode('5913'), true);
  assert.equal(await verifyCalcPasscode('0482'), false);

  const wrongRemove = await removeCalcPasscode('0482');
  assert.equal(wrongRemove.ok, false);
  assert.equal(hasCalcPasscode(), true);

  const okRemove = await removeCalcPasscode('5913');
  assert.equal(okRemove.ok, true);
  assert.equal(hasCalcPasscode(), false);
});
