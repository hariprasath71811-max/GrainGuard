import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { DEFAULT_SETTINGS } from './sensorMath.js';

export function createDatabase(dbPath) {
  const dir = path.dirname(dbPath);
  if (dbPath !== ':memory:' && !fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }

  const db = new DatabaseSync(dbPath);
  db.exec(`
    PRAGMA journal_mode = WAL;

    CREATE TABLE IF NOT EXISTS readings (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      device_id TEXT NOT NULL,
      raw INTEGER NOT NULL,
      mv REAL NOT NULL,
      r_probe REAL NOT NULL,
      moisture_percent REAL NOT NULL,
      status TEXT NOT NULL,
      spoilage_risk TEXT NOT NULL,
      source TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_readings_created_at ON readings(created_at DESC);

    CREATE TABLE IF NOT EXISTS alerts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      device_id TEXT NOT NULL,
      status TEXT NOT NULL,
      moisture_percent REAL NOT NULL,
      severity TEXT NOT NULL,
      message TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );
  `);

  const insertReadingStmt = db.prepare(`
    INSERT INTO readings (
      device_id, raw, mv, r_probe, moisture_percent, status, spoilage_risk, source, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const insertAlertStmt = db.prepare(`
    INSERT INTO alerts (device_id, status, moisture_percent, severity, message, created_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `);

  const selectRecentStmt = db.prepare(`
    SELECT
      id,
      device_id AS deviceId,
      raw,
      mv,
      r_probe AS rProbe,
      moisture_percent AS moisturePercent,
      status,
      spoilage_risk AS spoilageRisk,
      source,
      created_at AS createdAt
    FROM readings
    ORDER BY id DESC
    LIMIT ?
  `);

  const selectLatestStmt = db.prepare(`
    SELECT
      id,
      device_id AS deviceId,
      raw,
      mv,
      r_probe AS rProbe,
      moisture_percent AS moisturePercent,
      status,
      spoilage_risk AS spoilageRisk,
      source,
      created_at AS createdAt
    FROM readings
    ORDER BY id DESC
    LIMIT 1
  `);

  const selectAlertsStmt = db.prepare(`
    SELECT
      id,
      device_id AS deviceId,
      status,
      moisture_percent AS moisturePercent,
      severity,
      message,
      created_at AS createdAt
    FROM alerts
    ORDER BY id DESC
    LIMIT ?
  `);

  const clearAlertsStmt = db.prepare('DELETE FROM alerts');
  const selectSettingsStmt = db.prepare('SELECT key, value FROM settings');
  const upsertSettingStmt = db.prepare(`
    INSERT INTO settings (key, value) VALUES (?, ?)
    ON CONFLICT(key) DO UPDATE SET value = excluded.value
  `);

  function getSettings() {
    const rows = selectSettingsStmt.all();
    const loaded = { ...DEFAULT_SETTINGS };
    for (const row of rows) {
      try {
        loaded[row.key] = JSON.parse(row.value);
      } catch {
        loaded[row.key] = row.value;
      }
    }
    return loaded;
  }

  function updateSettings(partial) {
    const current = getSettings();
    const next = { ...current };

    if (typeof partial.grainCrop === 'string' && partial.grainCrop.trim()) {
      next.grainCrop = partial.grainCrop.trim();
    }
    if (partial.safeMoistureThreshold !== undefined) {
      const val = Number(partial.safeMoistureThreshold);
      if (Number.isFinite(val)) {
        next.safeMoistureThreshold = Math.max(1, Math.min(95, Number(val.toFixed(1))));
      }
    }
    if (partial.rRefOhms !== undefined) {
      const val = Number(partial.rRefOhms);
      if (Number.isFinite(val) && val >= 100 && val <= 1000000) {
        next.rRefOhms = Number(val.toFixed(1));
      }
    }
    if (partial.openMv !== undefined) {
      const val = Number(partial.openMv);
      if (Number.isFinite(val) && val >= 500 && val <= 3290) {
        next.openMv = Number(val.toFixed(1));
      }
    }
    if (partial.operationMode === 'AUTO' || partial.operationMode === 'MANUAL') {
      next.operationMode = partial.operationMode;
    }
    if (typeof partial.dryingAlertActive === 'boolean') {
      next.dryingAlertActive = partial.dryingAlertActive;
    }

    for (const [k, v] of Object.entries(next)) {
      upsertSettingStmt.run(k, JSON.stringify(v));
    }
    return next;
  }

  function addAlert({
    deviceId = 'Probe 1',
    status = 'INFO',
    moisturePercent = 0,
    severity = 'info',
    message,
    createdAt = new Date().toISOString(),
  }) {
    const info = insertAlertStmt.run(
      deviceId,
      status,
      moisturePercent,
      severity,
      message,
      createdAt
    );
    return {
      id: Number(info.lastInsertRowid),
      deviceId,
      status,
      moisturePercent,
      severity,
      message,
      createdAt,
    };
  }

  let lastObservedStatus = null;

  function insertReading(reading) {
    const info = insertReadingStmt.run(
      reading.deviceId,
      reading.raw,
      reading.mv,
      reading.rProbe,
      reading.moisturePercent,
      reading.status,
      reading.spoilageRisk,
      reading.source,
      reading.createdAt
    );

    const saved = { id: Number(info.lastInsertRowid), ...reading };
    const settings = getSettings();
    let createdAlert = null;
    let updatedSettings = null;

    if (settings.operationMode === 'AUTO') {
      const exceeded = reading.moisturePercent > settings.safeMoistureThreshold;

      if (exceeded && !settings.dryingAlertActive) {
        updatedSettings = updateSettings({ dryingAlertActive: true });
        const severity = reading.status === 'WET / WATER' ? 'critical' : 'warning';
        createdAlert = addAlert({
          deviceId: reading.deviceId,
          status: reading.status,
          moisturePercent: reading.moisturePercent,
          severity,
          message: `[Probe 1 | AUTO MODE] Moisture (${reading.moisturePercent.toFixed(
            1
          )}%) exceeded safe threshold (${settings.safeMoistureThreshold}%) for ${
            settings.grainCrop
          }.`,
          createdAt: reading.createdAt,
        });
      } else if (!exceeded && settings.dryingAlertActive) {
        updatedSettings = updateSettings({ dryingAlertActive: false });
        createdAlert = addAlert({
          deviceId: reading.deviceId,
          status: reading.status,
          moisturePercent: reading.moisturePercent,
          severity: 'info',
          message: `[Probe 1 | AUTO MODE] Moisture (${reading.moisturePercent.toFixed(
            1
          )}%) returned within safe threshold (${settings.safeMoistureThreshold}%) for ${
            settings.grainCrop
          }.`,
          createdAt: reading.createdAt,
        });
      } else if (
        reading.status !== 'DRY / AIR' &&
        reading.status !== lastObservedStatus &&
        !createdAlert
      ) {
        const severity = reading.status === 'WET / WATER' ? 'critical' : 'warning';
        createdAlert = addAlert({
          deviceId: reading.deviceId,
          status: reading.status,
          moisturePercent: reading.moisturePercent,
          severity,
          message: `[Probe 1 | AUTO MODE] Probe state shifted to ${reading.status} (${reading.moisturePercent.toFixed(
            1
          )}% | ${(reading.rProbe / 1000).toFixed(2)} kΩ).`,
          createdAt: reading.createdAt,
        });
      }
    } else if (reading.status !== 'DRY / AIR' && reading.status !== lastObservedStatus) {
      const severity = reading.status === 'WET / WATER' ? 'critical' : 'warning';
      createdAlert = addAlert({
        deviceId: reading.deviceId,
        status: reading.status,
        moisturePercent: reading.moisturePercent,
        severity,
        message: `[Probe 1 | MANUAL MODE] Moisture reading ${reading.moisturePercent.toFixed(
          1
        )}% (${reading.status}).`,
        createdAt: reading.createdAt,
      });
    }

    lastObservedStatus = reading.status;
    return { reading: saved, alert: createdAlert, settings: updatedSettings };
  }

  function getRecentReadings(limit = 120) {
    const safeLimit = Math.max(1, Math.min(1000, Number(limit) || 120));
    return selectRecentStmt.all(safeLimit).reverse();
  }

  function getLatestReading() {
    return selectLatestStmt.get() || null;
  }

  function getAlerts(limit = 50) {
    const safeLimit = Math.max(1, Math.min(200, Number(limit) || 50));
    return selectAlertsStmt.all(safeLimit);
  }

  function clearAlerts() {
    clearAlertsStmt.run();
  }

  function close() {
    db.close();
  }

  return {
    insertReading,
    addAlert,
    getRecentReadings,
    getLatestReading,
    getAlerts,
    clearAlerts,
    getSettings,
    updateSettings,
    close,
  };
}
