import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import cors from 'cors';
import { WebSocketServer } from 'ws';
import { createDatabase } from './db.js';
import { createSerialBridge, listComPorts } from './serialBridge.js';
import {
  classifyInsectOccurrence,
  GRAIN_PRESETS,
  normalizeTelemetry,
  parseSerialLine,
  SENSOR_CONFIG,
} from './sensorMath.js';
import { sendTelegramBatchReview } from './telegram.js';
import { getAirQualityLabel } from './reviewCard.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ENV_PATH = path.join(__dirname, '..', '.env');

function loadDotEnv(filePath) {
  if (!fs.existsSync(filePath)) return;
  const content = fs.readFileSync(filePath, 'utf8');
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eqIdx = line.indexOf('=');
    if (eqIdx <= 0) continue;
    const key = line.slice(0, eqIdx).trim();
    let val = line.slice(eqIdx + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    if (process.env[key] === undefined) {
      process.env[key] = val;
    }
  }
}

loadDotEnv(ENV_PATH);

const PORT = Number(process.env.PORT || 4000);
const DB_PATH = process.env.DB_PATH || path.join(__dirname, '..', 'data', 'grainguard.db');

export function createApp({
  dbPath = DB_PATH,
  telegramSender = sendTelegramBatchReview,
} = {}) {
  const app = express();
  app.use(cors());
  app.use(express.json());

  const db = createDatabase(dbPath);
  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  function broadcast(event) {
    const payload = JSON.stringify(event);
    for (const client of wss.clients) {
      if (client.readyState === 1) {
        client.send(payload);
      }
    }
  }

  function recordAndBroadcast(reading) {
    const { reading: saved, alert, settings, batchStats } = db.insertReading(reading);
    broadcast({ type: 'reading', data: saved });
    if (alert) {
      broadcast({ type: 'alert', data: alert });
    }
    if (settings) {
      broadcast({ type: 'settings', data: settings });
    }
    if (batchStats) {
      broadcast({ type: 'batch_stats', data: batchStats });
    }
    return { reading: saved, alert, settings, batchStats };
  }

  async function processBatchReview(body = {}) {
    const settings = db.getSettings();
    const latest = db.getLatestReading();
    const stats = db.getBatchStats();

    const totalBagsRaw = body.totalBags ?? body.bagCount ?? (stats.totalBags || latest?.bagCount || 0);
    const totalBags = Number.isFinite(Number(totalBagsRaw))
      ? Math.max(0, Math.round(Number(totalBagsRaw)))
      : 0;
    const wetBagsRaw = body.wetBags ?? stats.wetBags ?? 0;
    const wetBags = Number.isFinite(Number(wetBagsRaw))
      ? Math.max(0, Math.round(Number(wetBagsRaw)))
      : 0;

    const fallbackMoisture =
      stats.peakMoisture > 0 ? stats.peakMoisture : stats.avgMoisture || latest?.moisturePercent || 0;
    const rawMoisture = body.moisture ?? body.moisturePercent ?? fallbackMoisture;
    const moisture = Number.isFinite(Number(rawMoisture))
      ? Number(Number(rawMoisture).toFixed(1))
      : 0;

    const review = {
      crop: String(body.crop || settings.grainCrop || 'Paddy / Rice'),
      totalBags,
      bagCount: totalBags,
      wetBags,
      temperature:
        body.temperature !== undefined &&
        body.temperature !== null &&
        Number.isFinite(Number(body.temperature))
          ? Number(Number(body.temperature).toFixed(1))
          : latest?.temperature ?? null,
      humidity:
        body.humidity !== undefined &&
        body.humidity !== null &&
        Number.isFinite(Number(body.humidity))
          ? Number(Number(body.humidity).toFixed(1))
          : latest?.humidity ?? null,
      moisture,
      safeThreshold: settings.safeMoistureThreshold ?? 14,
      lotName: body.lotName ?? stats.lotName,
      lotSize: body.lotSize ?? stats.lotSize,
      recommendedSample: body.recommendedSample ?? stats.recommendedSample,
      inspectionMode: body.inspectionMode ?? stats.inspectionMode,
      status: String(body.status || latest?.status || 'DRY / AIR'),
      createdAt: new Date().toISOString(),
    };

    const insectRisk = classifyInsectOccurrence({
      moisturePercent: review.moisture,
      temperature: review.temperature,
      humidity: review.humidity,
      safeThreshold: review.safeThreshold,
    });
    review.insectOccurrence = insectRisk.level;

    const airLabel = getAirQualityLabel(review.humidity);
    const telegram = await telegramSender(review);
    const alert = db.addAlert({
      deviceId: 'Probe 1',
      status: airLabel.toUpperCase(),
      moisturePercent: review.moisture,
      severity: telegram.sent ? 'info' : 'warning',
      message: telegram.sent
        ? `[Batch Review] Sent Telegram summary (${review.crop}, ${review.totalBags} bags, ${review.wetBags} wet, Air: ${airLabel}, Insect Risk: ${insectRisk.level}).`
        : `[Batch Review] Generated summary card (${review.crop}, ${review.totalBags} bags, ${review.wetBags} wet), Telegram skipped: ${telegram.error}`,
      createdAt: review.createdAt,
    });
    broadcast({ type: 'alert', data: alert });
    broadcast({
      type: 'batch_review_sent',
      data: {
        ok: Boolean(telegram.sent),
        message: telegram.sent
          ? 'Sent Telegram Batch Summary!'
          : telegram.error || 'Summary logged',
        review,
      },
    });

    return { review, telegram, alert };
  }

  let lastSerialConnected = false;
  let lastSerialBagCount = null;

  const serialBridge = createSerialBridge({
    onLine: (line) => {
      const parsed = parseSerialLine(line, db.getSettings());
      if (!parsed) return;
      recordAndBroadcast(parsed);
      if (parsed.event === 'bag_reset') {
        lastSerialBagCount = 0;
        const stats = db.resetBatchStats();
        broadcast({ type: 'batch_stats', data: stats });
      } else if (
        parsed.event === 'bag_incremented' ||
        (parsed.bagCount !== null &&
          lastSerialBagCount !== null &&
          parsed.bagCount > lastSerialBagCount)
      ) {
        lastSerialBagCount = parsed.bagCount;
        const stats = db.recordBagCount(parsed, db.getSettings());
        broadcast({ type: 'batch_stats', data: stats });
      } else if (parsed.event === 'batch_review') {
        processBatchReview({
          temperature: parsed.temperature,
          humidity: parsed.humidity,
          status: parsed.status,
        }).catch((err) => {
          console.error('Serial batch review failed:', err.message);
        });
      }
      if (parsed.bagCount !== null) {
        lastSerialBagCount = parsed.bagCount;
      }
    },
    onStatus: (serialState) => {
      broadcast({ type: 'serial_status', data: serialState });
      if (serialState.connected && !lastSerialConnected) {
        const alert = db.addAlert({
          deviceId: 'Probe 1',
          status: 'CONNECTED',
          moisturePercent: db.getLatestReading()?.moisturePercent || 0,
          severity: 'info',
          message: `[Probe 1] USB Sensor Connected (${serialState.port} @ ${serialState.baudRate} baud).`,
        });
        broadcast({ type: 'alert', data: alert });
      } else if (!serialState.connected && lastSerialConnected) {
        const alert = db.addAlert({
          deviceId: 'Probe 1',
          status: 'DISCONNECTED',
          moisturePercent: db.getLatestReading()?.moisturePercent || 0,
          severity: 'warning',
          message: `[Probe 1] USB Sensor Disconnected (${serialState.port || 'Serial'}).`,
        });
        broadcast({ type: 'alert', data: alert });
      }
      lastSerialConnected = serialState.connected;
    },
  });

  wss.on('connection', (ws) => {
    ws.send(
      JSON.stringify({
        type: 'init',
        data: {
          latest: db.getLatestReading(),
          readings: db.getRecentReadings(120),
          alerts: db.getAlerts(50),
          serial: serialBridge.getState(),
          settings: db.getSettings(),
          batchStats: db.getBatchStats(),
          presets: GRAIN_PRESETS,
          config: SENSOR_CONFIG,
        },
      })
    );
  });

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      config: SENSOR_CONFIG,
      settings: db.getSettings(),
      batchStats: db.getBatchStats(),
      presets: GRAIN_PRESETS,
      serial: serialBridge.getState(),
      latest: db.getLatestReading(),
    });
  });

  app.post('/api/bag-count', (req, res) => {
    const latest = db.getLatestReading();
    const stats = db.recordBagCount(
      {
        bagCount: req.body?.bagCount,
        moisturePercent: req.body?.moisturePercent ?? latest?.moisturePercent ?? 0,
        status: req.body?.status ?? latest?.status ?? 'DRY / AIR',
      },
      db.getSettings()
    );
    broadcast({ type: 'batch_stats', data: stats });
    res.status(200).json({ ok: true, batchStats: stats });
  });

  app.post('/api/batch-reset', (_req, res) => {
    const stats = db.resetBatchStats();
    broadcast({ type: 'batch_stats', data: stats });
    res.status(200).json({ ok: true, batchStats: stats });
  });

  app.put('/api/batch-config', (req, res) => {
    const stats = db.updateBatchConfig(req.body || {});
    broadcast({ type: 'batch_stats', data: stats });
    res.status(200).json({ ok: true, batchStats: stats });
  });

  app.get('/api/settings', (_req, res) => {
    res.json({ settings: db.getSettings(), presets: GRAIN_PRESETS });
  });

  app.put('/api/settings', (req, res) => {
    const prev = db.getSettings();
    const updated = db.updateSettings(req.body || {});
    broadcast({ type: 'settings', data: updated });

    if (prev.operationMode !== updated.operationMode) {
      const alert = db.addAlert({
        deviceId: 'Probe 1',
        status: updated.operationMode,
        moisturePercent: db.getLatestReading()?.moisturePercent || 0,
        severity: 'info',
        message: `[Probe 1] Switched operation mode to ${updated.operationMode} MODE.`,
      });
      broadcast({ type: 'alert', data: alert });
    }

    res.json({ ok: true, settings: updated });
  });

  app.post('/api/alert-control', (req, res) => {
    const current = db.getSettings();
    const action = String(req.body?.action || 'toggle').toLowerCase();
    const nextActive =
      action === 'trigger' ? true : action === 'silence' ? false : !current.dryingAlertActive;

    const updated = db.updateSettings({ dryingAlertActive: nextActive });
    const latest = db.getLatestReading();
    const modeLabel = `${updated.operationMode} MODE`;
    const alert = db.addAlert({
      deviceId: 'Probe 1',
      status: nextActive ? 'ALERT ACTIVE' : 'ALERT SILENCED',
      moisturePercent: latest?.moisturePercent || 0,
      severity: nextActive ? 'critical' : 'info',
      message: nextActive
        ? `[Probe 1 | ${modeLabel}] Drying alert triggered.`
        : `[Probe 1 | ${modeLabel}] Drying alert silenced.`,
    });

    broadcast({ type: 'settings', data: updated });
    broadcast({ type: 'alert', data: alert });
    res.json({ ok: true, settings: updated, alert });
  });

  app.post('/api/batch-review', async (req, res) => {
    try {
      const result = await processBatchReview(req.body || {});
      const statusCode = result.telegram?.ok ? 200 : 400;
      res.status(statusCode).json({
        ok: Boolean(result.telegram?.ok),
        ...result,
      });
    } catch (err) {
      res.status(502).json({ ok: false, error: err.message });
    }
  });

  app.get('/api/readings', (req, res) => {
    const limit = Number(req.query.limit || 120);
    res.json({
      readings: db.getRecentReadings(limit),
      latest: db.getLatestReading(),
    });
  });

  app.get('/api/readings/export.csv', (req, res) => {
    const limit = Number(req.query.limit || 500);
    const rows = db.getRecentReadings(limit);
    const header =
      'id,createdAt,deviceId,raw,mv,rProbe,moisturePercent,status,spoilageRisk,temperature,humidity,bagCount,source';
    const csvRows = rows.map((r) =>
      [
        r.id,
        r.createdAt,
        r.deviceId,
        r.raw,
        r.mv,
        r.rProbe,
        r.moisturePercent,
        `"${r.status}"`,
        r.spoilageRisk,
        r.temperature ?? '',
        r.humidity ?? '',
        r.bagCount ?? '',
        r.source,
      ].join(',')
    );
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="grainguard-readings.csv"');
    res.send([header, ...csvRows].join('\n'));
  });

  app.get('/api/alerts', (req, res) => {
    const limit = Number(req.query.limit || 50);
    res.json({ alerts: db.getAlerts(limit) });
  });

  app.delete('/api/alerts', (_req, res) => {
    db.clearAlerts();
    broadcast({ type: 'alerts_cleared' });
    res.json({ ok: true, alerts: [] });
  });

  app.post('/api/telemetry', (req, res) => {
    try {
      const normalized = normalizeTelemetry(req.body, 'http', db.getSettings());
      const result = recordAndBroadcast(normalized);
      res.status(201).json({
        ok: true,
        ...result,
        sampleIntervalMs: 2000,
      });
    } catch (err) {
      res.status(400).json({ ok: false, error: err.message });
    }
  });

  app.post('/api/serial/line', (req, res) => {
    const line = req.body?.line;
    const parsed = parseSerialLine(line, db.getSettings());
    if (!parsed) {
      return res.status(400).json({ ok: false, error: 'Unparseable serial line' });
    }
    const result = recordAndBroadcast(parsed);
    return res.status(201).json({ ok: true, ...result });
  });

  app.get('/api/serial/ports', async (_req, res) => {
    const ports = await listComPorts();
    res.json({ ports, state: serialBridge.getState() });
  });

  app.post('/api/serial/connect', (req, res) => {
    try {
      const state = serialBridge.start(req.body?.port, req.body?.baudRate || 115200);
      res.json({ ok: true, state });
    } catch (err) {
      res.status(400).json({ ok: false, error: err.message });
    }
  });

  app.post('/api/serial/disconnect', (_req, res) => {
    serialBridge.stop();
    res.json({ ok: true, state: serialBridge.getState() });
  });

  app.post('/api/simulate', (req, res) => {
    const mode = String(req.body?.mode || 'DAMP').toUpperCase();
    let sample;
    if (mode === 'DRY') {
      sample = {
        raw: 4095,
        mv: 3140.0,
        temperature: 24.5,
        humidity: 46.0,
        bagCount: 12,
        deviceId: 'sim-esp8266',
      };
    } else if (mode === 'WET') {
      sample = {
        raw: 1620,
        mv: 1350.0,
        temperature: 31.2,
        humidity: 82.0,
        bagCount: 12,
        deviceId: 'sim-esp8266',
      };
    } else {
      sample = {
        raw: 3320,
        mv: 2780.0,
        temperature: 27.4,
        humidity: 63.0,
        bagCount: 12,
        deviceId: 'sim-esp8266',
      };
    }
    const normalized = normalizeTelemetry(sample, 'simulator', db.getSettings());
    const result = recordAndBroadcast(normalized);
    res.status(201).json({ ok: true, ...result });
  });

  function shutdown() {
    serialBridge.stop();
    db.close();
  }

  return { app, server, db, shutdown };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { server, shutdown } = createApp();
  server.listen(PORT, () => {
    console.log(`GrainGuard backend listening on http://localhost:${PORT}`);
    if (process.env.SERIAL_PORT) {
      console.log(`Auto-connecting serial port: ${process.env.SERIAL_PORT}`);
      try {
        serialBridge.start(process.env.SERIAL_PORT, 115200);
      } catch (err) {
        console.error(`Serial auto-connect failed: ${err.message}`);
      }
    }
  });
  process.on('SIGINT', () => {
    shutdown();
    process.exit(0);
  });
}
