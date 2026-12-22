// Canonical sensor calibration & classification constants synced with
// firmware/include/config.h (4.7 kOhm pulsed voltage divider on ESP32).
export const SENSOR_CONFIG = {
  R_REF_OHMS: 4700.0,
  DRIVE_MV: 3300.0,
  OPEN_MV: 3000.0,
  SUBMERGED_OHMS: 1000.0,
  WET_OHMS: 10000.0,
  DAMP_OHMS: 100000.0,
  DEFAULT_DEVICE_ID: 'grainguard-esp32-01',
};

export const GRAIN_PRESETS = {
  'Paddy / Rice': 14,
  Wheat: 12,
  Maize: 13,
  Pulses: 11,
  Custom: 15,
};

export const CROP_CRITICAL_LIMITS = {
  'Paddy / Rice': 16.5,
  Wheat: 14.5,
  Maize: 15.5,
  Pulses: 13.0,
};

export const DEFAULT_SETTINGS = {
  grainCrop: 'Paddy / Rice',
  safeMoistureThreshold: 14,
  rRefOhms: SENSOR_CONFIG.R_REF_OHMS,
  openMv: SENSOR_CONFIG.OPEN_MV,
  operationMode: 'AUTO',
  dryingAlertActive: false,
};

export const VALID_STATUSES = ['DRY / AIR', 'DAMP / TOUCH', 'WET / WATER'];

export function computeProbeResistance(
  mv,
  rRefOhms = SENSOR_CONFIG.R_REF_OHMS,
  openMv = SENSOR_CONFIG.OPEN_MV
) {
  if (!Number.isFinite(mv) || mv >= openMv || mv >= SENSOR_CONFIG.DRIVE_MV) {
    return 0.0;
  }
  if (mv <= 0) {
    return 0.0;
  }
  return Number(((rRefOhms * mv) / (SENSOR_CONFIG.DRIVE_MV - mv)).toFixed(1));
}

export function computeMoisturePercent(rProbe, isOpen) {
  if (isOpen || !Number.isFinite(rProbe) || rProbe >= SENSOR_CONFIG.DAMP_OHMS) {
    return 0.0;
  }
  if (rProbe <= SENSOR_CONFIG.SUBMERGED_OHMS) {
    return 100.0;
  }
  const logMax = Math.log10(SENSOR_CONFIG.DAMP_OHMS);
  const logMin = Math.log10(SENSOR_CONFIG.SUBMERGED_OHMS);
  const pct = (100.0 * (logMax - Math.log10(rProbe))) / (logMax - logMin);
  return Number(Math.max(0.0, Math.min(100.0, pct)).toFixed(1));
}

export function classifyStatus(rProbe, isOpen) {
  if (isOpen || rProbe >= SENSOR_CONFIG.DAMP_OHMS) {
    return 'DRY / AIR';
  }
  if (rProbe < SENSOR_CONFIG.WET_OHMS) {
    return 'WET / WATER';
  }
  return 'DAMP / TOUCH';
}

export function classifySpoilageRisk(
  status,
  moisturePercent,
  safeThreshold = 14,
  grainCrop = 'Paddy / Rice'
) {
  const criticalLimit =
    grainCrop !== 'Custom' && CROP_CRITICAL_LIMITS[grainCrop] !== undefined
      ? CROP_CRITICAL_LIMITS[grainCrop]
      : safeThreshold + 4;

  if (status === 'WET / WATER' || moisturePercent > criticalLimit) {
    return 'Critical';
  }
  if (moisturePercent > safeThreshold) {
    return 'Watch';
  }
  return 'Optimal';
}

export function classifyInsectOccurrence({
  moisturePercent = 0,
  temperature = null,
  humidity = null,
  safeThreshold = 14,
} = {}) {
  const moisture = Number.isFinite(Number(moisturePercent)) ? Number(moisturePercent) : 0;
  const limit = Number.isFinite(Number(safeThreshold)) ? Number(safeThreshold) : 14;
  const hasTemp =
    temperature !== null && temperature !== undefined && Number.isFinite(Number(temperature));
  const hasHum =
    humidity !== null && humidity !== undefined && Number.isFinite(Number(humidity));
  const temp = hasTemp ? Number(temperature) : null;
  const hum = hasHum ? Number(humidity) : null;

  const moistureExceeded = moisture > limit;
  const warmInsectZone = temp !== null && temp >= 25 && temp <= 35;
  const humidAir = hum !== null && hum >= 65;

  if (
    (moistureExceeded && warmInsectZone) ||
    (moisture > limit + 2.5 && (!hasTemp || temp >= 22) && (!hasHum || hum >= 60))
  ) {
    return {
      level: 'High',
      reason: warmInsectZone
        ? 'High moisture & warm breeding zone (25-35°C)'
        : 'Excess moisture favors rapid pest & mold growth',
    };
  }

  if (moistureExceeded || (warmInsectZone && humidAir)) {
    return {
      level: 'Moderate',
      reason: moistureExceeded
        ? 'Moisture above safe limit — monitor for pests'
        : 'Warm & humid air (25-35°C, ≥65% RH) favors insects',
    };
  }

  return {
    level: 'Low',
    reason:
      hasTemp && hasHum
        ? 'Cool/dry storage limits insect breeding'
        : 'Safe moisture limit maintained',
  };
}

export function normalizeTelemetry(input, source = 'http', settings = DEFAULT_SETTINGS) {
  if (!input || typeof input !== 'object') {
    throw new Error('Telemetry payload must be a JSON object');
  }

  const raw = Number(input.raw ?? input.rawAdc ?? 0);
  const mv = Number(input.mv ?? input.millivolts);

  if (!Number.isFinite(mv) || mv < 0) {
    throw new Error('Telemetry payload requires a valid non-negative "mv" value');
  }

  const rRefOhms = Number(settings?.rRefOhms) || SENSOR_CONFIG.R_REF_OHMS;
  const openMv = Number(settings?.openMv) || SENSOR_CONFIG.OPEN_MV;
  const safeThreshold = Number(settings?.safeMoistureThreshold) || 14;
  const usingCustomCal =
    !input._trustParsed &&
    (Math.abs(rRefOhms - SENSOR_CONFIG.R_REF_OHMS) > 0.5 ||
      Math.abs(openMv - SENSOR_CONFIG.OPEN_MV) > 0.5);

  const isOpen = input._trustParsed
    ? input.status === 'DRY / AIR' && Number(input.rProbe) >= 1000000
    : mv >= openMv;
  const computedRProbe = computeProbeResistance(mv, rRefOhms, openMv);
  const rProbe =
    !usingCustomCal && input.rProbe !== undefined && Number.isFinite(Number(input.rProbe))
      ? Number(Number(input.rProbe).toFixed(1))
      : computedRProbe;

  const moisturePercent =
    !usingCustomCal &&
    input.moisturePercent !== undefined &&
    Number.isFinite(Number(input.moisturePercent))
      ? Number(Math.max(0, Math.min(100, Number(input.moisturePercent))).toFixed(1))
      : computeMoisturePercent(rProbe, isOpen);

  const status =
    !usingCustomCal && VALID_STATUSES.includes(input.status)
      ? input.status
      : classifyStatus(rProbe, isOpen);

  return {
    deviceId: String(input.deviceId || SENSOR_CONFIG.DEFAULT_DEVICE_ID),
    raw: Number.isFinite(raw) ? Math.round(raw) : 0,
    mv: Number(mv.toFixed(1)),
    rProbe,
    moisturePercent,
    status,
    spoilageRisk: classifySpoilageRisk(
      status,
      moisturePercent,
      safeThreshold,
      settings?.grainCrop || 'Paddy / Rice'
    ),
    insectOccurrence: classifyInsectOccurrence({
      moisturePercent,
      temperature:
        input.temperature !== undefined && Number.isFinite(Number(input.temperature))
          ? Number(Number(input.temperature).toFixed(1))
          : null,
      humidity:
        input.humidity !== undefined && Number.isFinite(Number(input.humidity))
          ? Number(Number(input.humidity).toFixed(1))
          : null,
      safeThreshold,
    }),
    temperature:
      input.temperature !== undefined && Number.isFinite(Number(input.temperature))
        ? Number(Number(input.temperature).toFixed(1))
        : null,
    humidity:
      input.humidity !== undefined && Number.isFinite(Number(input.humidity))
        ? Number(Number(input.humidity).toFixed(1))
        : null,
    bagCount:
      input.bagCount !== undefined && Number.isFinite(Number(input.bagCount))
        ? Math.max(0, Math.round(Number(input.bagCount)))
        : null,
    event: typeof input.event === 'string' ? input.event : null,
    source,
    createdAt: input.createdAt || new Date().toISOString(),
  };
}

/**
 * Parses a single Serial Monitor line from the ESP32:
 *  1) JSON line: {"raw":2150,"mv":1780.2,"rProbe":5500.8,"moisturePercent":63.0,"status":"WET / WATER"}
 *  2) Pipe-delimited table line: 2150 | 1780 | 11.71 kOhm | WET / WATER | 64 %
 *  3) Key-value line: RawADC=2150 | mV=1780.2 | ...
 * Returns null for informational/header/non-reading lines.
 */
function parseResistanceCell(cell) {
  const clean = cell.trim();
  if (!clean) return undefined;
  if (clean.startsWith('>')) {
    return 10000000.0;
  }
  const match = clean.match(/([0-9]+(?:\.[0-9]+)?)\s*(MOhm|kOhm|Ohm)/i);
  if (!match) return undefined;
  const val = Number(match[1]);
  if (!Number.isFinite(val)) return undefined;
  const unit = match[2].toLowerCase();
  if (unit === 'mohm') return val * 1000000.0;
  if (unit === 'kohm') return val * 1000.0;
  return val;
}

export function parseSerialLine(line, settings = DEFAULT_SETTINGS) {
  if (typeof line !== 'string') return null;
  const trimmed = line.trim();
  if (!trimmed) return null;

  if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
    try {
      const parsed = JSON.parse(trimmed);
      if (parsed.info !== undefined && parsed.mv === undefined) {
        return null;
      }
      return normalizeTelemetry(parsed, 'serial', settings);
    } catch {
      return null;
    }
  }

  // Pipe-delimited table: RawADC | mV | R_probe | State | Moisture
  const parts = trimmed.split('|').map((p) => p.trim());
  if (parts.length === 5 && /^\d+(?:\.\d+)?$/.test(parts[0]) && /^\d+(?:\.\d+)?$/.test(parts[1])) {
    const raw = Number(parts[0]);
    const mv = Number(parts[1]);
    const rProbe = parseResistanceCell(parts[2]);
    const status = VALID_STATUSES.includes(parts[3]) ? parts[3] : undefined;
    const pctMatch = parts[4].match(/([0-9]+(?:\.[0-9]+)?)/);
    const moisturePercent = pctMatch ? Number(pctMatch[1]) : undefined;

    return normalizeTelemetry(
      {
        deviceId: SENSOR_CONFIG.DEFAULT_DEVICE_ID,
        raw,
        mv,
        rProbe,
        status,
        moisturePercent,
        _trustParsed: true,
      },
      'serial',
      settings
    );
  }

  const rawMatch = trimmed.match(/raw(?:Adc)?\s*=\s*(\d+)/i);
  const mvMatch = trimmed.match(/mV\s*=\s*([0-9]+(?:\.[0-9]+)?)/i);
  if (!mvMatch) return null;

  const raw = rawMatch ? Number(rawMatch[1]) : 0;
  const mv = Number(mvMatch[1]);
  return normalizeTelemetry({ raw, mv }, 'serial', settings);
}
