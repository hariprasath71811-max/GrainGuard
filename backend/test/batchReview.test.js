import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatBatchReviewText,
  generateReviewCardPng,
  getAirQualityLabel,
} from '../src/reviewCard.js';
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

test('generateReviewCardPng renders valid PNG bytes and compact caption text', () => {
  const sample = {
    crop: 'Wheat',
    totalBags: 12,
    wetBags: 3,
    temperature: 24.5,
    humidity: 58.0,
    moisture: 18.2,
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
    ].join('\n')
  );

  const dryText = formatBatchReviewText({ ...sample, wetBags: 0, humidity: 78 });
  assert.ok(dryText.includes('Bags: 12 (All dry)'));
  assert.ok(dryText.includes('Air: Good'));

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

test('Counting bags updates state without Telegram; /api/batch-review sends summary once', async () => {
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

  try {
    // Bag 1: dry
    const b1 = await fetch(`http://127.0.0.1:${port}/api/bag-count`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ moisturePercent: 10.2, status: 'DRY / AIR' }),
    });
    assert.equal(b1.status, 200);
    assert.equal(sentReviews.length, 0);

    // Bag 2: wet
    const b2 = await fetch(`http://127.0.0.1:${port}/api/bag-count`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ moisturePercent: 28.4, status: 'DAMP / TOUCH' }),
    });
    const b2Json = await b2.json();
    assert.equal(b2Json.batchStats.totalBags, 2);
    assert.equal(b2Json.batchStats.wetBags, 1);
    assert.equal(sentReviews.length, 0);

    // Dedicated batch review trigger sends ONE summary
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
    assert.equal(sentReviews[0].totalBags, 2);
    assert.equal(sentReviews[0].wetBags, 1);

    const alertsRes = await fetch(`http://127.0.0.1:${port}/api/alerts`);
    const alertsJson = await alertsRes.json();
    assert.equal(alertsJson.alerts.length, 1);
    assert.ok(alertsJson.alerts[0].message.includes('[Batch Review]'));
  } finally {
    shutdown();
    await new Promise((resolve) => server.close(resolve));
  }
});
