import test from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/server.js';

test('HTTP telemetry & serial line endpoints persist and compute fields cleanly', async () => {
  const { server, shutdown } = createApp({ dbPath: ':memory:' });
  await new Promise((resolve) => server.listen(0, resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    // 1. Direct HTTP telemetry POST triggers AUTO MODE alert when > 14%
    const postRes = await fetch(`${baseUrl}/api/telemetry`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ raw: 2150, mv: 1780.2 }),
    });
    assert.equal(postRes.status, 201);
    const postJson = await postRes.json();
    assert.equal(postJson.ok, true);
    assert.equal(postJson.reading.status, 'WET / WATER');
    assert.ok(postJson.reading.rProbe > 5400 && postJson.reading.rProbe < 5600);
    assert.equal(postJson.settings.dryingAlertActive, true);

    // 2. Settings update & MANUAL alert control
    const putRes = await fetch(`${baseUrl}/api/settings`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ grainCrop: 'Wheat', safeMoistureThreshold: 13, operationMode: 'MANUAL' }),
    });
    assert.equal(putRes.status, 200);
    const putJson = await putRes.json();
    assert.equal(putJson.settings.grainCrop, 'Wheat');
    assert.equal(putJson.settings.operationMode, 'MANUAL');

    const ctrlRes = await fetch(`${baseUrl}/api/alert-control`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'silence' }),
    });
    const ctrlJson = await ctrlRes.json();
    assert.equal(ctrlJson.settings.dryingAlertActive, false);

    // 3. Serial line ingestion & CSV export
    const serialRes = await fetch(`${baseUrl}/api/serial/line`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        line: '{"raw":3450,"mv":2850.0,"rProbe":29766.7,"moisturePercent":26.3,"status":"DAMP / TOUCH"}',
      }),
    });
    assert.equal(serialRes.status, 201);
    const serialJson = await serialRes.json();
    assert.equal(serialJson.reading.status, 'DAMP / TOUCH');
    assert.equal(serialJson.reading.source, 'serial');

    const csvRes = await fetch(`${baseUrl}/api/readings/export.csv`);
    const csvText = await csvRes.text();
    assert.ok(csvText.includes('moisturePercent'));
    assert.ok(csvText.includes('WET / WATER'));

    // 4. Clear alerts
    const delRes = await fetch(`${baseUrl}/api/alerts`, { method: 'DELETE' });
    assert.equal(delRes.status, 200);
    const alertsRes = await fetch(`${baseUrl}/api/alerts`);
    const alertsJson = await alertsRes.json();
    assert.equal(alertsJson.alerts.length, 0);
  } finally {
    shutdown();
    await new Promise((resolve) => server.close(resolve));
  }
});
