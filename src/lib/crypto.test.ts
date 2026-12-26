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

test('encryptData fits within 32 KB limit when all report fields are at max length with Portuguese accents', async () => {
  const accentedPattern = 'ÁÉÍÓÚáéíóúÃÕãõÇçÊÔêôÀàÜü ';
  const fillAccented = (maxLen: number) =>
    accentedPattern.repeat(Math.ceil(maxLen / accentedPattern.length)).slice(0, maxLen);

  const maxPayloadObj = {
    title: fillAccented(120),
    description: fillAccented(2000),
    aggressorDetails: fillAccented(500),
    witnesses: fillAccented(500),
    socialPlatform: 'Instagram',
    socialPlatforms: ['instagram', 'whatsapp'],
    aggressorProfile: fillAccented(150),
    isAnonymous: true,
    lat: -27.645,
    lng: -48.669,
    hasLocationOffset: true,
    locationOffsetMeters: 350,
    userEmail: 'ANONIMO',
    createdAt: '2026-12-26T16:45:00.000Z'
  };

  const rawJson = JSON.stringify(maxPayloadObj);
  const encrypted = await encryptData(rawJson, '482915');
  const encryptedBytes = Buffer.byteLength(JSON.stringify(encrypted), 'utf8');

  assert.ok(encryptedBytes <= 32768, `Expected <= 32768 bytes, got ${encryptedBytes}`);

  const decrypted = await decryptData(encrypted, '482915');
  assert.equal(decrypted, rawJson);
});
