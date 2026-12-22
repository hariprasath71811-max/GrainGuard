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
      temperature REAL,
      humidity REAL,
      bag_count INTEGER,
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

    CREATE TABLE IF NOT EXISTS batch_stats (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      total_bags INTEGER NOT NULL DEFAULT 0,
      wet_bags INTEGER NOT NULL DEFAULT 0,
      moisture_sum REAL NOT NULL DEFAULT 0,
      moisture_samples INTEGER NOT NULL DEFAULT 0,
      peak_moisture REAL NOT NULL DEFAULT 0,
      lot_name TEXT NOT NULL DEFAULT 'Lot #A-01',
      lot_size INTEGER NOT NULL DEFAULT 100,
      inspection_mode TEXT NOT NULL DEFAULT 'SAMPLE'
    );
  `);

  const existingBatchCols = new Set(
    db.prepare('PRAGMA table_info(batch_stats)').all().map((c) => c.name)
  );
  if (!existingBatchCols.has('lot_name')) {
    db.exec("ALTER TABLE batch_stats ADD COLUMN lot_name TEXT NOT NULL DEFAULT 'Lot #A-01'");
  }
  if (!existingBatchCols.has('lot_size')) {
    db.exec('ALTER TABLE batch_stats ADD COLUMN lot_size INTEGER NOT NULL DEFAULT 100');
  }
  if (!existingBatchCols.has('inspection_mode')) {
    db.exec("ALTER TABLE batch_stats ADD COLUMN inspection_mode TEXT NOT NULL DEFAULT 'SAMPLE'");
  }

  db.exec(`
    INSERT OR IGNORE INTO batch_stats (
      id, total_bags, wet_bags, moisture_sum, moisture_samples, peak_moisture,
      lot_name, lot_size, inspection_mode
    ) VALUES (1, 0, 0, 0, 0, 0, 'Lot #A-01', 100, 'SAMPLE');
  `);

  const existingCols = new Set(
    db.prepare('PRAGMA table_info(readings)').all().map((c) => c.name)
  );
  if (!existingCols.has('temperature')) {
    db.exec('ALTER TABLE readings ADD COLUMN temperature REAL');
  }
  if (!existingCols.has('humidity')) {
    db.exec('ALTER TABLE readings ADD COLUMN humidity REAL');
  }
  if (!existingCols.has('bag_count')) {
    db.exec('ALTER TABLE readings ADD COLUMN bag_count INTEGER');
  }

  const insertReadingStmt = db.prepare(`
    INSERT INTO readings (
      device_id, raw, mv, r_probe, moisture_percent, status, spoilage_risk, temperature, humidity, bag_count, source, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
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
      temperature,
      humidity,
      bag_count AS bagCount,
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
      temperature,
      humidity,
      bag_count AS bagCount,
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
  let currentBagMarkedWet = false;

  function insertReading(reading) {
    const info = insertReadingStmt.run(
      reading.deviceId,
      reading.raw,
      reading.mv,
      reading.rProbe,
      reading.moisturePercent,
      reading.status,
      reading.spoilageRisk,
      reading.temperature ?? null,
      reading.humidity ?? null,
      reading.bagCount ?? null,
      reading.source,
      reading.createdAt
    );

    const saved = { id: Number(info.lastInsertRowid), ...reading };
    const settings = getSettings();
    let createdAlert = null;
    let updatedSettings = null;
    let updatedBatchStats = null;

    const safeLimit = Number(settings.safeMoistureThreshold) || 14;
    const reachedThreshold =
      reading.status === 'WET / WATER' || reading.moisturePercent > safeLimit;

    if (reachedThreshold && !currentBagMarkedWet) {
      const current = selectBatchStatsStmt.get();
      if (current.totalBags > 0) {
        const nextWet = current.wetBags + 1;
        const nextSum = current.moistureSum + reading.moisturePercent;
        const nextSamples = current.moistureSamples + 1;
        const nextPeak = Math.max(current.peakMoisture || 0, reading.moisturePercent);
        updateBatchStatsStmt.run(current.totalBags, nextWet, nextSum, nextSamples, nextPeak);
        currentBagMarkedWet = true;
        updatedBatchStats = getBatchStats();
      }
    }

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
    return {
      reading: saved,
      alert: createdAlert,
      settings: updatedSettings,
      batchStats: updatedBatchStats,
    };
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

  const selectBatchStatsStmt = db.prepare(`
    SELECT total_bags AS totalBags, wet_bags AS wetBags, moisture_sum AS moistureSum,
           moisture_samples AS moistureSamples, peak_moisture AS peakMoisture,
           lot_name AS lotName, lot_size AS lotSize, inspection_mode AS inspectionMode
    FROM batch_stats WHERE id = 1
  `);

  const updateBatchStatsStmt = db.prepare(`
    UPDATE batch_stats
    SET total_bags = ?, wet_bags = ?, moisture_sum = ?, moisture_samples = ?, peak_moisture = ?
    WHERE id = 1
  `);

  const updateBatchConfigStmt = db.prepare(`
    UPDATE batch_stats
    SET lot_name = ?, lot_size = ?, inspection_mode = ?
    WHERE id = 1
  `);

  function computeRecommendedSample(lotSize) {
    const n = Math.max(1, Math.round(Number(lotSize) || 100));
    if (n <= 10) return n;
    return Math.min(n, Math.max(5, Math.ceil(Math.sqrt(n))));
  }

  function getBatchStats() {
    const row = selectBatchStatsStmt.get() || {
      totalBags: 0,
      wetBags: 0,
      moistureSum: 0,
      moistureSamples: 0,
      peakMoisture: 0,
      lotName: 'Lot #A-01',
      lotSize: 100,
      inspectionMode: 'SAMPLE',
    };
    const avgMoisture =
      row.moistureSamples > 0
        ? Number((row.moistureSum / row.moistureSamples).toFixed(1))
        : 0;
    const lotSize = Math.max(1, Math.round(Number(row.lotSize) || 100));
    return {
      totalBags: row.totalBags,
      wetBags: row.wetBags,
      avgMoisture,
      peakMoisture: Number((row.peakMoisture || 0).toFixed(1)),
      lotName: row.lotName || 'Lot #A-01',
      lotSize,
      inspectionMode: row.inspectionMode === 'HOTSPOT' ? 'HOTSPOT' : 'SAMPLE',
      recommendedSample: computeRecommendedSample(lotSize),
    };
  }

  function updateBatchConfig(partial = {}) {
    const current = getBatchStats();
    const nextLotName =
      typeof partial.lotName === 'string' && partial.lotName.trim()
        ? partial.lotName.trim().slice(0, 48)
        : current.lotName;
    const parsedSize = Number(partial.lotSize);
    const nextLotSize =
      Number.isFinite(parsedSize) && parsedSize >= 1
        ? Math.min(100000, Math.round(parsedSize))
        : current.lotSize;
    const nextMode =
      partial.inspectionMode === 'HOTSPOT' || partial.inspectionMode === 'SAMPLE'
        ? partial.inspectionMode
        : current.inspectionMode;

    updateBatchConfigStmt.run(nextLotName, nextLotSize, nextMode);
    return getBatchStats();
  }

  function recordBagCount({ moisturePercent } = {}) {
    const current = selectBatchStatsStmt.get();
    const moisture = Number.isFinite(Number(moisturePercent)) ? Number(moisturePercent) : 0;

    // Count button only adds +1 to Total Bags and unlocks wet detection for this new bag.
    currentBagMarkedWet = false;

    const nextTotal = current.totalBags + 1;
    const nextSum = current.moistureSum + moisture;
    const nextSamples = current.moistureSamples + 1;
    const nextPeak = Math.max(current.peakMoisture || 0, moisture);

    updateBatchStatsStmt.run(nextTotal, current.wetBags, nextSum, nextSamples, nextPeak);
    return getBatchStats();
  }

  function resetBatchStats() {
    currentBagMarkedWet = false;
    updateBatchStatsStmt.run(0, 0, 0, 0, 0);
    return getBatchStats();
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
    getBatchStats,
    updateBatchConfig,
    recordBagCount,
    resetBatchStats,
    close,
  };
}
