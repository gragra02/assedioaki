import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DRAFT_STORAGE_KEY,
  DRAFT_TTL_MS,
  saveReportDraft,
  getReportDraft,
  clearReportDraft,
  hasReportDraft,
  purgeExpiredOrLegacyPersistentDraft
} from './draftStorage.ts';
import { ReportDraft } from '../types.ts';

function createMemoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear() {
      map.clear();
    },
    getItem(key: string) {
      return map.has(key) ? map.get(key)! : null;
    },
    key(index: number) {
      return Array.from(map.keys())[index] ?? null;
    },
    removeItem(key: string) {
      map.delete(key);
    },
    setItem(key: string, value: string) {
      map.set(key, String(value));
    }
  };
}

function installMockStorages() {
  const sessionStorage = createMemoryStorage();
  const localStorage = createMemoryStorage();
  const g = globalThis as unknown as Record<string, unknown>;
  g.sessionStorage = sessionStorage;
  g.localStorage = localStorage;
  return { sessionStorage, localStorage };
}

function makeDraft(overrides: Partial<ReportDraft> = {}): ReportDraft {
  return {
    step: 2,
    isAnonymous: true,
    category: 'importunacao_sexual',
    locationType: 'via_publica',
    address: 'Rua Central',
    city: 'Palhoça',
    state: 'SC',
    lat: -27.645,
    lng: -48.669,
    dateTime: '2026-12-13T18:00',
    periodOfDay: 'noite',
    title: 'Relato em andamento',
    description: 'Texto do rascunho',
    aggressorDetails: '',
    witnesses: '',
    riskLevel: 'alto',
    secretPin: '482915',
    attachmentName: '',
    savedAt: '2026-12-13T21:00:00.000Z',
    ...overrides
  };
}

test('auto-save and emergency exit save only to sessionStorage and strip secretPin', () => {
  const { sessionStorage, localStorage } = installMockStorages();

  saveReportDraft(makeDraft(), 'session', 1000);

  assert.notEqual(sessionStorage.getItem(DRAFT_STORAGE_KEY), null);
  assert.equal(localStorage.getItem(DRAFT_STORAGE_KEY), null);

  const loaded = getReportDraft(1500);
  assert.equal(loaded?.title, 'Relato em andamento');
  assert.equal(loaded?.secretPin, '');
});

test('persistent save stores draft in localStorage with 24h expiration and strips secretPin', () => {
  const { sessionStorage, localStorage } = installMockStorages();
  const baseNow = 1_700_000_000_000;

  saveReportDraft(makeDraft(), 'persistent', baseNow);

  assert.equal(sessionStorage.getItem(DRAFT_STORAGE_KEY), null);
  const raw = localStorage.getItem(DRAFT_STORAGE_KEY);
  assert.notEqual(raw, null);
  const parsed = JSON.parse(raw!);
  assert.equal(parsed.version, 2);
  assert.equal(parsed.expiresAt, baseNow + DRAFT_TTL_MS);
  assert.equal(parsed.secretPin, '');

  assert.equal(getReportDraft(baseNow + DRAFT_TTL_MS - 1000)?.title, 'Relato em andamento');
});

test('purgeExpiredOrLegacyPersistentDraft removes expired (>24h) and legacy localStorage drafts', () => {
  const { localStorage } = installMockStorages();
  const baseNow = 1_700_000_000_000;

  // Legacy draft (no version / expiresAt)
  localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(makeDraft()));
  purgeExpiredOrLegacyPersistentDraft(baseNow);
  assert.equal(localStorage.getItem(DRAFT_STORAGE_KEY), null);

  // Expired v2 draft
  saveReportDraft(makeDraft(), 'persistent', baseNow);
  assert.equal(hasReportDraft(baseNow + DRAFT_TTL_MS + 1), false);
  assert.equal(localStorage.getItem(DRAFT_STORAGE_KEY), null);
});

test('clearReportDraft deletes drafts from both sessionStorage and localStorage', () => {
  const { sessionStorage, localStorage } = installMockStorages();
  const baseNow = 1_700_000_000_000;

  saveReportDraft(makeDraft(), 'session', baseNow);
  saveReportDraft(makeDraft(), 'persistent', baseNow);
  assert.notEqual(sessionStorage.getItem(DRAFT_STORAGE_KEY), null);
  assert.notEqual(localStorage.getItem(DRAFT_STORAGE_KEY), null);

  clearReportDraft();
  assert.equal(sessionStorage.getItem(DRAFT_STORAGE_KEY), null);
  assert.equal(localStorage.getItem(DRAFT_STORAGE_KEY), null);
  assert.equal(hasReportDraft(baseNow), false);
});
