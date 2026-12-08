import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatLocalDateTime,
  getPeriodOfDayFromLocalDateTime
} from '../components/ReportFormModal';
import { isOfficialAdminEmail } from './adminAuth';
import { SC_CITIES_DATA, getCityCoordinates, findNearestCityByCoords } from './scCities';
import { mapReportToDbRow } from './supabase';
import { applyPrivacyRadiusOffset, calculateDistanceKm } from './geo';

test('formatLocalDateTime builds YYYY-MM-DDTHH:mm in local time with zero padding', () => {
  const sampleLocalDate = new Date(2026, 2, 5, 8, 7); // 2026-03-05 08:07 local time
  assert.equal(formatLocalDateTime(sampleLocalDate), '2026-03-05T08:07');

  const nightLocalDate = new Date(2026, 11, 3, 21, 4); // 2026-12-03 21:04 local time
  assert.equal(formatLocalDateTime(nightLocalDate), '2026-12-03T21:04');
});

test('getPeriodOfDayFromLocalDateTime classifies madrugada, manha, tarde, and noite accurately', () => {
  assert.equal(getPeriodOfDayFromLocalDateTime('2026-12-03T00:00'), 'madrugada');
  assert.equal(getPeriodOfDayFromLocalDateTime('2026-12-03T05:59'), 'madrugada');
  assert.equal(getPeriodOfDayFromLocalDateTime('2026-12-03T06:00'), 'manha');
  assert.equal(getPeriodOfDayFromLocalDateTime('2026-12-03T11:59'), 'manha');
  assert.equal(getPeriodOfDayFromLocalDateTime('2026-12-03T12:00'), 'tarde');
  assert.equal(getPeriodOfDayFromLocalDateTime('2026-12-03T17:59'), 'tarde');
  assert.equal(getPeriodOfDayFromLocalDateTime('2026-12-03T18:00'), 'noite');
  assert.equal(getPeriodOfDayFromLocalDateTime('2026-12-03T23:59'), 'noite');
});

test('isOfficialAdminEmail accepts only allowlisted official admin emails', () => {
  assert.equal(isOfficialAdminEmail('admin@assedioaki.com.br'), true);
  assert.equal(isOfficialAdminEmail('  CONTATO@ASSEDIOAKI.COM.BR '), true);
  assert.equal(isOfficialAdminEmail('usuario@gmail.com'), false);
  assert.equal(isOfficialAdminEmail('ouvidoria@assedioaki.com.br'), false);
  assert.equal(isOfficialAdminEmail(''), false);
  assert.equal(isOfficialAdminEmail(null), false);
});

test('applyPrivacyRadiusOffset shifts exact coordinates within configured safety radius', () => {
  const rawLat = -27.5954;
  const rawLng = -48.548;
  const shifted = applyPrivacyRadiusOffset(rawLat, rawLng, 200, 500);

  assert.ok(shifted.offsetMeters >= 200 && shifted.offsetMeters <= 500);
  assert.ok(shifted.lat !== rawLat || shifted.lng !== rawLng);

  const actualMeters = calculateDistanceKm(rawLat, rawLng, shifted.lat, shifted.lng) * 1000;
  assert.ok(actualMeters >= 180 && actualMeters <= 520, `Expected ~200-500m, got ${actualMeters}m`);
});

test('SC_CITIES_DATA and getCityCoordinates resolve Santa Catarina cities and accent-insensitive queries', () => {
  assert.ok(SC_CITIES_DATA.length >= 290);
  for (const city of SC_CITIES_DATA) {
    assert.ok(city.name.trim().length > 0);
    assert.ok(city.lat < -25 && city.lat > -30, `Invalid lat for ${city.name}: ${city.lat}`);
    assert.ok(city.lng < -48 && city.lng > -54, `Invalid lng for ${city.name}: ${city.lng}`);
  }

  const [flnLat, flnLng] = getCityCoordinates('florianopolis');
  assert.ok(Math.abs(flnLat - -27.5954) < 0.05);
  assert.ok(Math.abs(flnLng - -48.548) < 0.05);

  const [fallbackLat, fallbackLng] = getCityCoordinates('Cidade Inexistente');
  assert.equal(fallbackLat, -27.2423);
  assert.equal(fallbackLng, -50.2189);
});

test('findNearestCityByCoords detects Palhoça and other SC municipalities from GPS/map coordinates', () => {
  assert.equal(findNearestCityByCoords(-27.64, -48.67), 'Palhoça');
  assert.equal(findNearestCityByCoords(-27.643218, -48.668147), 'Palhoça');
  assert.equal(findNearestCityByCoords(-27.6136, -48.6366), 'São José');
  assert.equal(findNearestCityByCoords(-26.3044, -48.8487), 'Joinville');
  assert.equal(findNearestCityByCoords(-26.9194, -49.0661), 'Blumenau');
  assert.equal(findNearestCityByCoords(-27.1004, -52.6152), 'Chapecó');
});

test('exact location mode preserves full lat/lng decimal precision when mapping to database', () => {
  const exactLat = -27.6432189;
  const exactLng = -48.6681472;
  const row = mapReportToDbRow({
    id: 'ASK-2026-88990',
    accessKey: '4829',
    isAnonymous: true,
    title: 'Relato em Palhoça',
    category: 'importunacao_sexual',
    locationType: 'via_publica',
    address: 'Localização informada em Palhoça',
    city: 'Palhoça',
    state: 'SC',
    lat: exactLat,
    lng: exactLng,
    dateTime: '2026-12-03T22:20',
    periodOfDay: 'noite',
    description: 'Teste precisão exata',
    riskLevel: 'alto',
    status: 'registrada',
    createdAt: '2026-12-04T01:20:00.000Z',
    updatedAt: '2026-12-04T01:20:00.000Z',
    timeline: []
  });

  assert.strictEqual(row.lat, exactLat);
  assert.strictEqual(row.lng, exactLng);
  assert.equal(row.city, 'Palhoça');
});
