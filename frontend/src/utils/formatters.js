import { getCropThresholds } from './cropPresets.ts';

export function formatResistance(rProbe, _mv, _openMv = 3000) {
  if (!Number.isFinite(rProbe) || rProbe <= 0 || rProbe >= 1000000) {
    return { text: '> 1 MΩ (OPEN)', short: '> 1', unit: 'MΩ' };
  }
  if (rProbe >= 1000) {
    const kVal = (rProbe / 1000).toFixed(2);
    return {
      text: `${kVal} kΩ`,
      short: kVal,
      unit: 'kΩ',
    };
  }
  return {
    text: `${rProbe.toFixed(0)} Ω`,
    short: rProbe.toFixed(0),
    unit: 'Ω',
  };
}

export function getConditionSummary(
  status,
  moisturePercent,
  safeThreshold = 14,
  grainCrop = 'Paddy / Rice'
) {
  const { safeLimit, criticalLimit } = getCropThresholds(grainCrop, safeThreshold);

  if (status === 'WET / WATER' || moisturePercent > criticalLimit) {
    return {
      headline: 'SPOILAGE RISK / WET',
      color: 'text-rose-400',
      fill: '#fb7185',
      border: 'border-rose-500/50',
      badge: 'bg-rose-500/15 text-rose-300 border-rose-500/40',
      safeLimit,
      criticalLimit,
    };
  }
  if (moisturePercent > safeLimit) {
    return {
      headline: 'WATCH / DAMP',
      color: 'text-[#EBD5AB]',
      fill: '#EBD5AB',
      border: 'border-[#EBD5AB]/50',
      badge: 'bg-[#EBD5AB]/15 text-[#EBD5AB] border-[#EBD5AB]/40',
      safeLimit,
      criticalLimit,
    };
  }
  return {
    headline: 'SAFE / DRY',
    color: 'text-[#8BAE66]',
    fill: '#8BAE66',
    border: 'border-[#8BAE66]/50',
    badge: 'bg-[#628141]/20 text-[#8BAE66] border-[#628141]/50',
    safeLimit,
    criticalLimit,
  };
}

export function getInsectOccurrenceSummary(
  moisturePercent = 0,
  temperature = null,
  humidity = null,
  safeThreshold = 14
) {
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
      badgeClass: 'text-rose-400',
      reason: warmInsectZone
        ? 'High moisture & warm breeding zone (25–35°C)'
        : 'Excess moisture favors rapid pest & mold growth',
    };
  }

  if (moistureExceeded || (warmInsectZone && humidAir)) {
    return {
      level: 'Moderate',
      badgeClass: 'text-[#EBD5AB]',
      reason: moistureExceeded
        ? 'Moisture above safe limit — monitor for pests'
        : 'Warm & humid air (25–35°C, ≥65% RH) favors insects',
    };
  }

  return {
    level: 'Low',
    badgeClass: 'text-[#8BAE66]',
    reason:
      hasTemp && hasHum
        ? 'Cool/dry storage limits insect breeding'
        : 'Safe moisture limit maintained',
  };
}

export function formatTime(iso) {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  } catch {
    return iso;
  }
}

export function formatNotificationTimestamp(iso) {
  if (!iso) return '—';
  try {
    const d = new Date(iso);
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    const hh = String(d.getHours()).padStart(2, '0');
    const min = String(d.getMinutes()).padStart(2, '0');
    const ss = String(d.getSeconds()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd} ${hh}:${min}:${ss}`;
  } catch {
    return iso;
  }
}
