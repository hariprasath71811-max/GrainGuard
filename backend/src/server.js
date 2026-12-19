import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import cors from 'cors';
import { WebSocketServer } from 'ws';
import { createDatabase } from './db.js';
import { createSerialBridge, listComPorts } from './serialBridge.js';
import {
  GRAIN_PRESETS,
  normalizeTelemetry,
  parseSerialLine,
  SENSOR_CONFIG,
} from './sensorMath.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 4000);
const DB_PATH = process.env.DB_PATH || path.join(__dirname, '..', 'data', 'grainguard.db');

export function createApp({ dbPath = DB_PATH } = {}) {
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
    const { reading: saved, alert, settings } = db.insertReading(reading);
    broadcast({ type: 'reading', data: saved });
    if (alert) {
      broadcast({ type: 'alert', data: alert });
    }
    if (settings) {
      broadcast({ type: 'settings', data: settings });
    }
    return { reading: saved, alert, settings };
  }

  let lastSerialConnected = false;

  const serialBridge = createSerialBridge({
    onLine: (line) => {
      const parsed = parseSerialLine(line, db.getSettings());
      if (parsed) {
        recordAndBroadcast(parsed);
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
      presets: GRAIN_PRESETS,
      serial: serialBridge.getState(),
      latest: db.getLatestReading(),
    });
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
    const header = 'id,createdAt,deviceId,raw,mv,rProbe,moisturePercent,status,spoilageRisk,source';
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
        sampleIntervalMs: 300,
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
      sample = { raw: 4095, mv: 3140.0, deviceId: 'sim-esp32' };
    } else if (mode === 'WET') {
      sample = { raw: 1620, mv: 1350.0, deviceId: 'sim-esp32' };
    } else {
      sample = { raw: 3320, mv: 2780.0, deviceId: 'sim-esp32' };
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
