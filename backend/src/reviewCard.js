import { Resvg } from '@resvg/resvg-js';
import { classifyInsectOccurrence } from './sensorMath.js';

function escapeXml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function formatMetric(value, decimals = 1) {
  if (value === null || value === undefined || value === '' || !Number.isFinite(Number(value))) {
    return 'N/A';
  }
  return Number(value).toFixed(decimals);
}

export function getAirQualityLabel(humidity) {
  if (humidity === null || humidity === undefined || humidity === '' || !Number.isFinite(Number(humidity))) {
    return 'N/A';
  }
  const value = Number(humidity);
  if (value >= 70) return 'Good';
  if (value >= 40) return 'Moderate';
  return 'Alert';
}

function getAirBadgeStyle(label) {
  if (label === 'Good') {
    return { badge: 'GOOD', bg: '#2b3a20', border: '#8BAE66', text: '#8BAE66' };
  }
  if (label === 'Moderate') {
    return { badge: 'MODERATE', bg: '#3b3424', border: '#EBD5AB', text: '#EBD5AB' };
  }
  if (label === 'Alert') {
    return { badge: 'ALERT', bg: '#4c1d24', border: '#fb7185', text: '#fda4af' };
  }
  return { badge: 'N/A', bg: '#222921', border: '#2F392D', text: '#9CA3AF' };
}

function getInsectColor(level) {
  if (level === 'High') return '#fb7185';
  if (level === 'Moderate') return '#EBD5AB';
  return '#8BAE66';
}

function resolveInsectLevel(review) {
  if (typeof review.insectOccurrence === 'string' && review.insectOccurrence.trim()) {
    return review.insectOccurrence.trim();
  }
  if (review.insectOccurrence?.level) {
    return review.insectOccurrence.level;
  }
  return classifyInsectOccurrence({
    moisturePercent: review.moisture ?? 0,
    temperature: review.temperature ?? null,
    humidity: review.humidity ?? null,
    safeThreshold: review.safeThreshold ?? 14,
  }).level;
}

function getMoistureBarColor(moisture) {
  if (moisture > 16.5) return '#fb7185';
  if (moisture > 14) return '#EBD5AB';
  return '#8BAE66';
}

export function formatBatchReviewText(review) {
  const crop = review.crop || 'Paddy / Rice';
  const totalBags = Number.isFinite(Number(review.totalBags ?? review.bagCount))
    ? Math.max(0, Math.round(Number(review.totalBags ?? review.bagCount)))
    : 0;
  const wetBags = Number.isFinite(Number(review.wetBags))
    ? Math.max(0, Math.round(Number(review.wetBags)))
    : 0;
  const temperature = formatMetric(review.temperature, 1);
  const airLabel = getAirQualityLabel(review.humidity);
  const insectLevel = resolveInsectLevel(review);
  const bagsLine =
    wetBags === 0 ? `Bags: ${totalBags} (All dry)` : `Bags: ${totalBags} (${wetBags} wet)`;

  const lines = [
    'GrainGuard Batch Summary',
    `Crop: ${crop}`,
    bagsLine,
    `Temp: ${temperature}°C`,
    `Air: ${airLabel}`,
    `Insect Risk: ${insectLevel}`,
  ];

  if (review.lotName && review.lotSize) {
    lines.push(`Lot: ${review.lotName} (${review.lotSize} total)`);
  }

  return lines.join('\n');
}

export function buildReviewCardSvg(review) {
  const crop = escapeXml(review.crop || 'Paddy / Rice');
  const totalBags = Number.isFinite(Number(review.totalBags ?? review.bagCount))
    ? Math.max(0, Math.round(Number(review.totalBags ?? review.bagCount)))
    : 0;
  const wetBags = Number.isFinite(Number(review.wetBags))
    ? Math.max(0, Math.round(Number(review.wetBags)))
    : 0;
  const tempDisplay =
    review.temperature !== null &&
    review.temperature !== undefined &&
    Number.isFinite(Number(review.temperature))
      ? `${Number(review.temperature).toFixed(1)} °C`
      : 'N/A';

  const airLabel = getAirQualityLabel(review.humidity);
  const airStyle = getAirBadgeStyle(airLabel);
  const wetColor = wetBags > 0 ? '#fb7185' : '#8BAE66';
  const insectLevel = resolveInsectLevel(review);
  const insectColor = getInsectColor(insectLevel);

  const moistureNum = Number.isFinite(Number(review.moisture))
    ? Math.max(0, Math.min(100, Number(review.moisture)))
    : 0;
  const moistureDisplay = `${moistureNum.toFixed(1)}%`;
  const barColor = getMoistureBarColor(moistureNum);

  const timestamp = escapeXml(
    new Date(review.createdAt || Date.now()).toLocaleString('en-US', {
      dateStyle: 'medium',
      timeStyle: 'short',
    })
  );
  const lotSuffix =
    review.lotName && review.lotSize
      ? escapeXml(` · ${review.lotName} (${review.lotSize} bags)`)
      : '';

  const barTrackWidth = 688;
  const barFillWidth = Math.max(
    moistureNum > 0 ? 14 : 0,
    Math.round((moistureNum / 100) * barTrackWidth)
  );

  return `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="470" viewBox="0 0 800 470">
  <rect width="800" height="470" fill="#1B211A" />
  <rect x="24" y="24" width="752" height="422" rx="22" fill="#222921" stroke="#2F392D" stroke-width="2" />

  <g transform="translate(56, 56)">
    <rect x="0" y="2" width="40" height="40" rx="10" fill="#628141" fill-opacity="0.25" stroke="#628141" stroke-width="1.5" />
    <path d="M20 11 C25 17, 27 23, 20 31 C13 23, 15 17, 20 11 Z" fill="#8BAE66" />
    <text x="54" y="26" font-family="Segoe UI, Arial, sans-serif" font-size="26" font-weight="700" fill="#8BAE66">GrainGuard</text>
    <text x="54" y="45" font-family="Segoe UI, Arial, sans-serif" font-size="13" fill="#9CA3AF">Batch Summary${lotSuffix} · ${timestamp}</text>
  </g>

  <g transform="translate(544, 58)">
    <rect x="0" y="0" width="200" height="38" rx="19" fill="${airStyle.bg}" stroke="${airStyle.border}" stroke-width="1.5" />
    <text x="100" y="24" text-anchor="middle" font-family="Segoe UI, Arial, sans-serif" font-size="14" font-weight="700" fill="${airStyle.text}">${airStyle.badge}</text>
  </g>

  <rect x="56" y="122" width="336" height="44" rx="12" fill="#161B15" stroke="#2F392D" stroke-width="1.5" />
  <text x="72" y="149" font-family="Segoe UI, Arial, sans-serif" font-size="12" font-weight="600" fill="#9CA3AF">ACTIVE GRAIN CROP</text>
  <text x="376" y="149" text-anchor="end" font-family="Segoe UI, Arial, sans-serif" font-size="15" font-weight="700" fill="#EBD5AB">${crop}</text>

  <rect x="408" y="122" width="336" height="44" rx="12" fill="#161B15" stroke="#2F392D" stroke-width="1.5" />
  <text x="424" y="149" font-family="Segoe UI, Arial, sans-serif" font-size="12" font-weight="600" fill="#9CA3AF">INSECT OCCURRENCE</text>
  <text x="728" y="149" text-anchor="end" font-family="Segoe UI, Arial, sans-serif" font-size="15" font-weight="700" fill="${insectColor}">${escapeXml(insectLevel)}</text>

  <g transform="translate(56, 186)">
    <rect x="0" y="0" width="160" height="106" rx="14" fill="#161B15" stroke="#2F392D" stroke-width="1.5" />
    <text x="18" y="30" font-family="Segoe UI, Arial, sans-serif" font-size="12" font-weight="600" fill="#9CA3AF">TOTAL BAGS</text>
    <text x="18" y="76" font-family="Segoe UI, Arial, sans-serif" font-size="32" font-weight="700" fill="#FFFFFF">${totalBags}</text>

    <rect x="176" y="0" width="160" height="106" rx="14" fill="#161B15" stroke="#2F392D" stroke-width="1.5" />
    <text x="194" y="30" font-family="Segoe UI, Arial, sans-serif" font-size="12" font-weight="600" fill="#9CA3AF">WET BAGS</text>
    <text x="194" y="76" font-family="Segoe UI, Arial, sans-serif" font-size="32" font-weight="700" fill="${wetColor}">${wetBags}</text>

    <rect x="352" y="0" width="160" height="106" rx="14" fill="#161B15" stroke="#2F392D" stroke-width="1.5" />
    <text x="370" y="30" font-family="Segoe UI, Arial, sans-serif" font-size="12" font-weight="600" fill="#9CA3AF">TEMPERATURE</text>
    <text x="370" y="76" font-family="Segoe UI, Arial, sans-serif" font-size="28" font-weight="700" fill="#EBD5AB">${escapeXml(tempDisplay)}</text>

    <rect x="528" y="0" width="160" height="106" rx="14" fill="#161B15" stroke="#628141" stroke-width="1.5" />
    <text x="546" y="30" font-family="Segoe UI, Arial, sans-serif" font-size="12" font-weight="600" fill="#9CA3AF">AIR QUALITY</text>
    <text x="546" y="76" font-family="Segoe UI, Arial, sans-serif" font-size="28" font-weight="700" fill="${airStyle.text}">${escapeXml(airLabel)}</text>
  </g>

  <g transform="translate(56, 320)">
    <text x="0" y="0" font-family="Segoe UI, Arial, sans-serif" font-size="13" font-weight="600" fill="#EBD5AB">MOISTURE LEVEL GAUGE</text>
    <text x="688" y="0" text-anchor="end" font-family="Segoe UI, Arial, sans-serif" font-size="13" font-weight="700" fill="${barColor}">${moistureDisplay}</text>

    <rect x="0" y="14" width="${barTrackWidth}" height="28" rx="14" fill="#161B15" stroke="#2F392D" stroke-width="1.5" />
    ${
      barFillWidth > 0
        ? `<rect x="0" y="14" width="${barFillWidth}" height="28" rx="14" fill="${barColor}" />`
        : ''
    }

    <text x="0" y="64" font-family="Segoe UI, Arial, sans-serif" font-size="11" fill="#9CA3AF">0% Dry</text>
    <text x="344" y="64" text-anchor="middle" font-family="Segoe UI, Arial, sans-serif" font-size="11" fill="#9CA3AF">50% Damp</text>
    <text x="688" y="64" text-anchor="end" font-family="Segoe UI, Arial, sans-serif" font-size="11" fill="#9CA3AF">100% Wet</text>
  </g>

  <text x="56" y="422" font-family="Segoe UI, Arial, sans-serif" font-size="11" fill="#6B7280">ESP32 · HW-080 Probe · DHT11 · GrainGuard Telemetry</text>
</svg>`;
}

export function generateReviewCardPng(review) {
  const svg = buildReviewCardSvg(review);
  const resvg = new Resvg(svg, {
    fitTo: { mode: 'width', value: 800 },
  });
  return Buffer.from(resvg.render().asPng());
}
