import test from 'node:test';
import assert from 'node:assert/strict';

// Expose Node's WebCrypto API on globalThis.window for browser crypto helpers
if (typeof globalThis.window === 'undefined') {
  (globalThis as unknown as { window: typeof globalThis }).window = globalThis;
}

import { encryptData, decryptData, generateSHA256Hash } from './crypto';

test('encryptData and decryptData roundtrip sensitive report payload with user PIN', async () => {
  const payload = JSON.stringify({
    title: 'Relato de teste com PIN',
    description: 'Descrição protegida ponta a ponta',
    aggressorDetails: 'Camisa escura',
    witnesses: 'Duas pessoas no ponto'
  });
  const typedPin = '4829';

  const encrypted = await encryptData(payload, typedPin);
  assert.ok(encrypted.ciphertext.length > 0);
  assert.ok(encrypted.iv.length > 0);
  assert.ok(encrypted.salt.length > 0);
  assert.equal(encrypted.hash.length, 64);

  const decrypted = await decryptData(encrypted, typedPin);
  assert.equal(decrypted, payload);
});

test('decryptData rejects wrong PIN and never exposes plaintext', async () => {
  const encrypted = await encryptData('Conteúdo sigiloso da usuária', '4829');
  const origError = console.error;
  console.error = () => {};
  try {
    await assert.rejects(
      async () => {
        await decryptData(encrypted, '9999');
      },
      /Chave de acesso incorreta/
    );
  } finally {
    console.error = origError;
  }
});

test('encryptData generates distinct IV and salt for identical inputs', async () => {
  const a = await encryptData('Mesmo texto', '4829');
  const b = await encryptData('Mesmo texto', '4829');
  assert.notEqual(a.iv, b.iv);
  assert.notEqual(a.salt, b.salt);
  assert.notEqual(a.ciphertext, b.ciphertext);

  const expectedHash = await generateSHA256Hash(a.ciphertext);
  assert.equal(a.hash, expectedHash);
});
