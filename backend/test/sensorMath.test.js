import test from 'node:test';
import assert from 'node:assert/strict';
import {
  classifySpoilageRisk,
  classifyStatus,
  computeMoisturePercent,
  computeProbeResistance,
  GRAIN_PRESETS,
  normalizeTelemetry,
  parseSerialLine,
} from '../src/sensorMath.js';
import { createDatabase } from '../src/db.js';

test('4.7kOhm voltage divider math computes DRY / AIR at >= 3000 mV', () => {
  const rProbe = computeProbeResistance(3120.0);
  assert.equal(rProbe, 0.0);
  const pct = computeMoisturePercent(rProbe, true);
  assert.equal(pct, 0.0);
  assert.equal(classifyStatus(rProbe, true), 'DRY / AIR');
});

test('4.7kOhm voltage divider math classifies DAMP / TOUCH and WET / WATER accurately', () => {
  // mv = 2850 -> rProbe = 4700 * 2850 / 450 = 29766.7 Ohm (10k..100k => DAMP / TOUCH)
  const damp = normalizeTelemetry({ raw: 3450, mv: 2850.0 });
  assert.equal(damp.rProbe, 29766.7);
  assert.equal(damp.status, 'DAMP / TOUCH');
  assert.ok(damp.moisturePercent > 20 && damp.moisturePercent < 35);

  // mv = 1650 -> rProbe = 4700 * 1650 / 1650 = 4700.0 Ohm (< 10k => WET / WATER)
  const wet = normalizeTelemetry({ raw: 2048, mv: 1650.0 });
  assert.equal(wet.rProbe, 4700.0);
  assert.equal(wet.status, 'WET / WATER');
  assert.ok(wet.moisturePercent > 60 && wet.moisturePercent < 75);
});

test('parseSerialLine handles ESP32 JSON output and skips info banners', () => {
  assert.equal(parseSerialLine('{"info":"GrainGuard ESP32 ready"}'), null);

  const parsed = parseSerialLine(
    '{"deviceId":"grainguard-esp32-01","raw":2150,"mv":1780.2,"rProbe":5500.8,"moisturePercent":63.0,"status":"WET / WATER"}'
  );
  assert.ok(parsed);
  assert.equal(parsed.raw, 2150);
  assert.equal(parsed.mv, 1780.2);
  assert.equal(parsed.rProbe, 5500.8);
  assert.equal(parsed.moisturePercent, 63.0);
  assert.equal(parsed.status, 'WET / WATER');
});

test('parseSerialLine handles 10kOhm ESP32 pipe-delimited serial table output', () => {
  assert.equal(parseSerialLine('RawADC | mV   | R_probe        | State        | Moisture'), null);
  assert.equal(parseSerialLine('-------+------+----------------+--------------+---------'), null);

  const dry = parseSerialLine('  4095 | 3298 | > 1 MOhm       | DRY / AIR    |   0 %');
  assert.ok(dry);
  assert.equal(dry.raw, 4095);
  assert.equal(dry.mv, 3298);
  assert.equal(dry.rProbe, 10000000);
  assert.equal(dry.status, 'DRY / AIR');
  assert.equal(dry.moisturePercent, 0);

  const damp = parseSerialLine('  3410 | 2750 |  50.00 kOhm    | DAMP / TOUCH |  43 %');
  assert.ok(damp);
  assert.equal(damp.rProbe, 50000);
  assert.equal(damp.status, 'DAMP / TOUCH');
  assert.equal(damp.moisturePercent, 43);

  const wet = parseSerialLine('  1120 |  850 |   347.1 Ohm    | WET / WATER  | 100 %');
  assert.ok(wet);
  assert.equal(wet.rProbe, 347.1);
  assert.equal(wet.status, 'WET / WATER');
  assert.equal(wet.moisturePercent, 100);
});

test('SQLite db persists readings and creates state-change alerts', () => {
  const db = createDatabase(':memory:');
  const dry = normalizeTelemetry({ raw: 4095, mv: 3120 });
  const r1 = db.insertReading(dry);
  assert.equal(r1.alert, null);

  const wet = normalizeTelemetry({ raw: 1600, mv: 1300 });
  const r2 = db.insertReading(wet);
  assert.ok(r2.alert);
  assert.equal(r2.alert.status, 'WET / WATER');
  assert.equal(db.getRecentReadings(10).length, 2);
  assert.equal(db.getAlerts(10).length, 1);
  db.close();
});

test('Crop presets and spoilage risk thresholds match distinct grain limits', () => {
  assert.equal(GRAIN_PRESETS['Paddy / Rice'], 14);
  assert.equal(GRAIN_PRESETS.Wheat, 12);
  assert.equal(GRAIN_PRESETS.Maize, 13);
  assert.equal(GRAIN_PRESETS.Pulses, 11);

  assert.equal(classifySpoilageRisk('DAMP / TOUCH', 12.5, 14, 'Paddy / Rice'), 'Optimal');
  assert.equal(classifySpoilageRisk('DAMP / TOUCH', 12.5, 12, 'Wheat'), 'Watch');
  assert.equal(classifySpoilageRisk('DAMP / TOUCH', 14.8, 12, 'Wheat'), 'Critical');
  assert.equal(classifySpoilageRisk('DAMP / TOUCH', 13.5, 11, 'Pulses'), 'Critical');
});
