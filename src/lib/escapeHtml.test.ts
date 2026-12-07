import test from 'node:test';
import assert from 'node:assert/strict';
import { escapeHtml } from './escapeHtml';

test('escapeHtml returns empty string for null, undefined, and empty input', () => {
  assert.strictEqual(escapeHtml(null), '');
  assert.strictEqual(escapeHtml(undefined), '');
  assert.strictEqual(escapeHtml(''), '');
});

test('escapeHtml escapes &, <, >, " and \' without double-escaping', () => {
  assert.strictEqual(escapeHtml('&'), '&amp;');
  assert.strictEqual(escapeHtml('<'), '&lt;');
  assert.strictEqual(escapeHtml('>'), '&gt;');
  assert.strictEqual(escapeHtml('"'), '&quot;');
  assert.strictEqual(escapeHtml("'"), '&#39;');
  assert.strictEqual(
    escapeHtml(`Rua A & B <script>alert("xss")</script> 'teste'`),
    'Rua A &amp; B &lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt; &#39;teste&#39;'
  );
});

test('escapeHtml neutralizes attribute breakout and img onerror XSS payloads', () => {
  const payload = `"><img src=x onerror='alert(1)'>`;
  const escaped = escapeHtml(payload);
  assert.strictEqual(escaped, '&quot;&gt;&lt;img src=x onerror=&#39;alert(1)&#39;&gt;');
  assert.equal(escaped.includes('<'), false);
  assert.equal(escaped.includes('>'), false);
  assert.equal(escaped.includes('"'), false);
  assert.equal(escaped.includes("'"), false);
});

test('escapeHtml preserves accented Portuguese characters intact', () => {
  assert.strictEqual(
    escapeHtml('Florianópolis — São José (Praça XV)'),
    'Florianópolis — São José (Praça XV)'
  );
});
