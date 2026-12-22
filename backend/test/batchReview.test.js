import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatBatchReviewText,
  generateReviewCardPng,
  getAirQualityLabel,
} from '../src/reviewCard.js';
import { classifyInsectOccurrence } from '../src/sensorMath.js';
import { sendTelegramBatchReview } from '../src/telegram.js';
import { createApp } from '../src/server.js';

test('getAirQualityLabel maps percentages to Good, Moderate, and Alert', () => {
  assert.equal(getAirQualityLabel(70), 'Good');
  assert.equal(getAirQualityLabel(84.5), 'Good');
  assert.equal(getAirQualityLabel(69), 'Moderate');
  assert.equal(getAirQualityLabel(40), 'Moderate');
  assert.equal(getAirQualityLabel(39.9), 'Alert');
  assert.equal(getAirQualityLabel(15), 'Alert');
});

test('classifyInsectOccurrence evaluates moisture, temp, and RH risk levels', () => {
  assert.equal(
    classifyInsectOccurrence({ moisturePercent: 10, temperature: 20, humidity: 50, safeThreshold: 14 }).level,
    'Low'
  );
  assert.equal(
    classifyInsectOccurrence({ moisturePercent: 10, temperature: 29, humidity: 80, safeThreshold: 14 }).level,
    'Moderate'
  );
  assert.equal(
    classifyInsectOccurrence({ moisturePercent: 22, temperature: 29, humidity: 80, safeThreshold: 14 }).level,
    'High'
  );
});

test('generateReviewCardPng renders valid PNG bytes and compact caption text', () => {
  const sample = {
    crop: 'Wheat',
    totalBags: 12,
    wetBags: 3,
    temperature: 24.5,
    humidity: 58.0,
    moisture: 18.2,
    safeThreshold: 12,
    status: 'DAMP / TOUCH',
  };

  const text = formatBatchReviewText(sample);
  assert.equal(
    text,
    [
      'GrainGuard Batch Summary',
      'Crop: Wheat',
      'Bags: 12 (3 wet)',
      'Temp: 24.5°C',
      'Air: Moderate',
      'Insect Risk: Moderate',
    ].join('\n')
  );

  const highText = formatBatchReviewText({ ...sample, temperature: 29.0, humidity: 78.0 });
  assert.ok(highText.includes('Insect Risk: High'));

  const dryText = formatBatchReviewText({ ...sample, wetBags: 0, moisture: 10, temperature: 21, humidity: 78 });
  assert.ok(dryText.includes('Bags: 12 (All dry)'));
  assert.ok(dryText.includes('Air: Good'));
  assert.ok(dryText.includes('Insect Risk: Low'));

  const png = generateReviewCardPng(sample);
  assert.ok(Buffer.isBuffer(png));
  assert.ok(png.length > 5000);
  assert.deepEqual([...png.subarray(0, 4)], [0x89, 0x50, 0x4e, 0x47]);
});

test('sendTelegramBatchReview sends single /sendPhoto multipart with caption', async () => {
  const calls = [];
  const mockFetch = async (url, init) => {
    calls.push({ url, init });
    return {
      ok: true,
      status: 200,
      json: async () => ({ ok: true, result: { message_id: 42 } }),
    };
  };

  const result = await sendTelegramBatchReview(
    {
      crop: 'Paddy / Rice',
      totalBags: 5,
      wetBags: 1,
      temperature: 27.0,
      humidity: 82.0,
      moisture: 15.4,
      status: 'DAMP / TOUCH',
    },
    {
      botToken: '123:TEST_TOKEN',
      chatId: '999999',
      fetchImpl: mockFetch,
    }
  );

  assert.equal(result.ok, true);
  assert.equal(result.sent, true);
  assert.equal(calls.length, 1);
  assert.ok(calls[0].url.endsWith('/bot123:TEST_TOKEN/sendPhoto'));
  assert.ok(calls[0].init.body instanceof FormData);
  assert.equal(calls[0].init.body.get('chat_id'), '999999');
  assert.ok(calls[0].init.body.get('caption').includes('GrainGuard Batch Summary'));
  assert.ok(calls[0].init.body.get('caption').includes('Bags: 5 (1 wet)'));
  assert.ok(calls[0].init.body.get('caption').includes('Air: Good'));
  assert.ok(calls[0].init.body.get('photo'));
});

test('Count button adds +1 Total Bag; Wet Bag counts once per bag on threshold reach', async () => {
  const sentReviews = [];
  const { server, shutdown } = createApp({
    dbPath: ':memory:',
    telegramSender: async (review) => {
      sentReviews.push(review);
      return { ok: true, sent: true, cardBytes: 12345 };
    },
  });

  await new Promise((resolve) => server.listen(0, resolve));
  const { port } = server.address();

  const postReading = (raw, mv) =>
    fetch(`http://127.0.0.1:${port}/api/telemetry`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ raw, mv }),
    }).then((r) => r.json());

  const pressCountButton = () =>
    fetch(`http://127.0.0.1:${port}/api/bag-count`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ moisturePercent: 0, status: 'DRY / AIR' }),
    }).then((r) => r.json());

  try {
    // 1. Press Count Button for Bag #1 -> Total=1, Wet=0
    const b1 = await pressCountButton();
    assert.equal(b1.batchStats.totalBags, 1);
    assert.equal(b1.batchStats.wetBags, 0);
    assert.equal(sentReviews.length, 0);

    // 2. Dip probe above threshold -> Wet=1 immediately, Total stays 1
    const w1 = await postReading(1800, 1500);
    assert.equal(w1.batchStats.totalBags, 1);
    assert.equal(w1.batchStats.wetBags, 1);

    // 3. Take probe out & dip back in without pressing button -> still Total=1, Wet=1
    await postReading(4095, 3140);
    const w1Again = await postReading(1800, 1500);
    assert.equal(w1Again.batchStats, null);

    // 4. Press Count Button for Bag #2 -> Total=2 ONLY, Wet stays 1
    await postReading(4095, 3140);
    const b2 = await pressCountButton();
    assert.equal(b2.batchStats.totalBags, 2);
    assert.equal(b2.batchStats.wetBags, 1);

    // 5. Bag #2 stays dry, press Count Button for Bag #3 -> Total=3, Wet=1
    const b3 = await pressCountButton();
    assert.equal(b3.batchStats.totalBags, 3);
    assert.equal(b3.batchStats.wetBags, 1);

    // 6. Dip Bag #3 above threshold -> Wet=2, Total=3
    const w3 = await postReading(1800, 1500);
    assert.equal(w3.batchStats.totalBags, 3);
    assert.equal(w3.batchStats.wetBags, 2);
    assert.equal(sentReviews.length, 0);

    // 7. Configure Lot Sampling (500 bags -> 23 sample target) and send ONE summary
    const cfgRes = await fetch(`http://127.0.0.1:${port}/api/batch-config`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ lotName: 'Lot #B-12', lotSize: 500, inspectionMode: 'SAMPLE' }),
    }).then((r) => r.json());
    assert.equal(cfgRes.batchStats.lotName, 'Lot #B-12');
    assert.equal(cfgRes.batchStats.lotSize, 500);
    assert.equal(cfgRes.batchStats.recommendedSample, 23);

    const res = await fetch(`http://127.0.0.1:${port}/api/batch-review`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        crop: 'Pulses',
        temperature: 22.1,
        humidity: 49.5,
      }),
    });

    assert.equal(res.status, 200);
    const json = await res.json();
    assert.equal(json.ok, true);
    assert.equal(sentReviews.length, 1);
    assert.equal(sentReviews[0].crop, 'Pulses');
    assert.equal(sentReviews[0].totalBags, 3);
    assert.equal(sentReviews[0].wetBags, 2);
    assert.equal(sentReviews[0].lotName, 'Lot #B-12');
    assert.equal(sentReviews[0].lotSize, 500);

    const alertsRes = await fetch(`http://127.0.0.1:${port}/api/alerts`);
    const alertsJson = await alertsRes.json();
    assert.ok(alertsJson.alerts.some((a) => a.message.includes('[Batch Review]')));
  } finally {
    shutdown();
    await new Promise((resolve) => server.close(resolve));
  }
});
