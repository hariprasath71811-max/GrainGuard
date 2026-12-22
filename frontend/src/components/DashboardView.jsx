import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertTriangle,
  Bug,
  CheckCircle2,
  Droplets,
  RefreshCw,
  ShieldCheck,
  Usb,
  Wind,
} from 'lucide-react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AnimatedButton } from '@/components/ui/button-6';
import {
  formatResistance,
  formatTime,
  getConditionSummary,
  getInsectOccurrenceSummary,
} from '../utils/formatters.js';

function AnimatedCounter({ value, className, badgeClassName = 'text-[#8BAE66]' }) {
  const prevRef = useRef(value);
  const [deltaKey, setDeltaKey] = useState(0);

  useEffect(() => {
    if (value > prevRef.current) {
      setDeltaKey((k) => k + 1);
    }
    prevRef.current = value;
  }, [value]);

  return (
    <div className="relative mt-0.5 inline-flex items-baseline gap-2">
      <div className="relative h-9 overflow-hidden">
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.span
            key={value}
            initial={{ y: 20, opacity: 0, scale: 0.8 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            exit={{ y: -20, opacity: 0, scale: 0.8 }}
            transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
            className={`inline-block text-3xl font-extrabold leading-9 tabular-nums ${className}`}
          >
            {value}
          </motion.span>
        </AnimatePresence>
      </div>
      <AnimatePresence>
        {deltaKey > 0 && (
          <motion.span
            key={deltaKey}
            initial={{ y: 4, opacity: 1, scale: 0.9 }}
            animate={{ y: -14, opacity: 0, scale: 1.1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.65, ease: 'easeOut' }}
            className={`pointer-events-none text-xs font-bold ${badgeClassName}`}
          >
            +1
          </motion.span>
        )}
      </AnimatePresence>
    </div>
  );
}

function PillGauge({ label, percent, displayValue, fillColor }) {
  const clamped = Math.max(0, Math.min(100, Number(percent) || 0));
  return (
    <div className="flex flex-col items-center">
      <span className="mb-3 text-center text-xs font-medium text-gray-300">{label}</span>
      <div className="relative h-32 w-8 overflow-hidden rounded-full border border-[#2F392D] bg-[#161B15]">
        <div
          className="absolute bottom-0 left-0 right-0 rounded-full transition-all duration-300"
          style={{
            height: `${clamped}%`,
            backgroundColor: fillColor,
          }}
        />
      </div>
      <span
        className="mt-3 text-center text-sm font-bold tracking-tight sm:text-base"
        style={{ color: fillColor }}
      >
        {displayValue}
      </span>
    </div>
  );
}

function getAirQualityAssessment(humidity) {
  if (humidity === null || humidity === undefined || !Number.isFinite(Number(humidity))) {
    return { label: 'Awaiting DHT11', badgeClass: 'text-gray-400' };
  }
  const h = Number(humidity);
  if (h > 65) {
    return { label: 'High Humidity Risk', badgeClass: 'text-rose-400' };
  }
  if (h > 55) {
    return { label: 'Moderate', badgeClass: 'text-[#EBD5AB]' };
  }
  return { label: 'Optimal Storage Air', badgeClass: 'text-[#8BAE66]' };
}

export default function DashboardView({
  latest,
  readings,
  settings,
  batchStats,
  batchBanner,
  onSetBatchBanner,
  serialState,
  comPorts,
  selectedPort,
  onSelectPort,
  onRefreshPorts,
  onToggleSerial,
  onSimulate,
  onToggleMode,
  onAlertControl,
  onCountBag,
  onResetBags,
  onUpdateBatchConfig,
  onSendBatchSummary,
  isProbeConnected,
}) {
  const [chartMetric, setChartMetric] = useState('moisturePercent');

  const grainCrop = settings?.grainCrop || 'Paddy / Rice';
  const safeLimit = settings?.safeMoistureThreshold ?? 14;
  const moisturePct = latest ? latest.moisturePercent : 0;
  const rawAdc = latest ? latest.raw : 0;

  const isEsp8266Adc = String(latest?.deviceId || '').includes('8266');
  const adcMax = isEsp8266Adc ? 1023 : 4095;
  const adcSignalPct = Math.min(100, Math.round((rawAdc / adcMax) * 100));

  const mvVal = latest ? latest.mv : 0;
  const mvPct = Math.min(100, Math.round((mvVal / 3300) * 100));

  const hasAirQuality =
    latest?.humidity !== null &&
    latest?.humidity !== undefined &&
    Number.isFinite(Number(latest.humidity));
  const airQualityPct = hasAirQuality ? Number(latest.humidity) : 0;
  const airQualityAssessment = getAirQualityAssessment(
    hasAirQuality ? airQualityPct : null
  );

  const hasTemp =
    latest?.temperature !== null &&
    latest?.temperature !== undefined &&
    Number.isFinite(Number(latest.temperature));
  const tempDisplay = hasTemp ? `${Number(latest.temperature).toFixed(1)} °C` : '—';

  const totalBagsDisplay = batchStats?.totalBags ?? 0;
  const wetBagsCount = batchStats?.wetBags ?? 0;
  const hasBags = totalBagsDisplay > 0;
  const bagDisplay =
    wetBagsCount > 0
      ? `${totalBagsDisplay} bags (${wetBagsCount} wet)`
      : `${totalBagsDisplay} bags`;

  const condition = getConditionSummary(latest?.status, moisturePct, safeLimit, grainCrop);
  const insectOccurrence = getInsectOccurrenceSummary(
    moisturePct,
    hasTemp ? Number(latest.temperature) : null,
    hasAirQuality ? airQualityPct : null,
    safeLimit
  );
  const resistance = latest
    ? formatResistance(latest.rProbe, latest.mv, settings?.openMv)
    : { text: '—', short: '—', unit: '' };

  const chartData = useMemo(
    () =>
      readings.slice(-30).map((item) => ({
        ...item,
        time: formatTime(item.createdAt),
        rProbeK: item.rProbe > 0 ? Number((item.rProbe / 1000).toFixed(2)) : 0,
      })),
    [readings]
  );

  const metricMeta = {
    moisturePercent: {
      label: 'Grain Moisture (%)',
      color: '#8BAE66',
      domain: [0, 100],
      unit: '%',
    },
    humidity: {
      label: 'Air Quality Index / Ambient Humidity (%)',
      color: '#38bdf8',
      domain: [0, 100],
      unit: '%',
    },
    temperature: {
      label: 'Ambient Temperature (°C)',
      color: '#EBD5AB',
      domain: [0, 60],
      unit: '°C',
    },
    mv: {
      label: 'Divider Voltage (mV)',
      color: '#22d3ee',
      domain: [0, 3300],
      unit: 'mV',
    },
    rProbeK: {
      label: 'Probe Resistance (kΩ)',
      color: '#fb923c',
      domain: [0, 'auto'],
      unit: 'kΩ',
    },
  }[chartMetric];

  const isAuto = settings?.operationMode !== 'MANUAL';
  const alertActive = Boolean(settings?.dryingAlertActive);

  // Distinct colorful bar for Moisture inside "Current Parameters" while keeping critical red clear
  const paramMoistureColor =
    condition.headline === 'SPOILAGE RISK / WET'
      ? '#fb7185'
      : condition.headline === 'WATCH / DAMP'
      ? '#EBD5AB'
      : '#4ade80';

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
      {/* Header & Direct Summary Strip */}
      <header className="mb-6">
        <h1 className="text-4xl font-bold tracking-tight text-white">Dashboard</h1>

        <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-2 rounded-xl border border-[#2F392D] bg-[#222921] px-4 py-3 text-xs text-gray-300">
          <span>
            Grain: <strong className="text-white">{grainCrop}</strong>
          </span>
          <span>
            Safe Moisture Limit: <strong className="text-[#8BAE66]">≤ {safeLimit}%</strong>
          </span>
          <span>
            Air Quality:{' '}
            <strong className="text-sky-300">
              {hasAirQuality ? `${airQualityPct.toFixed(1)}%` : '—'}
            </strong>
          </span>
          <span>
            Temp: <strong className="text-[#EBD5AB]">{tempDisplay}</strong>
          </span>
          <span>
            Batch Count: <strong className="text-white">{bagDisplay}</strong>
          </span>
          <span>
            Insect Risk:{' '}
            <strong className={insectOccurrence.badgeClass}>
              {latest ? insectOccurrence.level : '—'}
            </strong>
          </span>
          <span>
            Last Updated:{' '}
            <strong className="text-white">
              {latest ? formatTime(latest.createdAt) : 'Waiting for telemetry'}
            </strong>
          </span>
        </div>
      </header>

      {/* Row 1: Sensor Status & Storage Condition Summary (2 Cards) */}
      <section className="mb-6 grid grid-cols-1 gap-5 lg:grid-cols-2">
        {/* Left Card: Sensor Status & USB/Sim Controls */}
        <div className="flex flex-col justify-between rounded-2xl border border-[#2F392D] bg-[#222921] p-6">
          <div>
            <div className="flex items-center justify-between gap-4">
              <div>
                <p className="text-base font-medium text-gray-100">HW-080 Moisture Probe & DHT11</p>
                <p className="mt-0.5 text-xs text-gray-400">
                  ESP32 DevKit • Probe (D32/D34 • 47 kΩ) • DHT11 (D4) • LED (D25) • Btns (D18/D19)
                </p>
                <p className="mt-1 text-[11px] font-medium text-[#8BAE66]">
                  Anti-Corrosion Pulse: 10 ms ON / 490 ms OFF (98% idle)
                </p>
              </div>
              <span
                className={`rounded-full px-4 py-1 text-xs font-bold ${
                  isProbeConnected
                    ? 'bg-[#628141] text-white'
                    : 'border border-rose-500/40 bg-rose-500/15 text-rose-300'
                }`}
              >
                {isProbeConnected ? 'Connected' : 'Disconnected'}
              </span>
            </div>

            {/* USB COM Port Bridge */}
            <div className="mt-5 flex flex-wrap items-center gap-2 rounded-xl border border-[#2F392D] bg-[#161B15] p-2">
              <Usb className="ml-1.5 h-4 w-4 text-[#8BAE66]" />
              <select
                value={selectedPort}
                onChange={(e) => onSelectPort(e.target.value)}
                disabled={serialState.connected}
                className="min-w-[110px] flex-1 bg-transparent px-2 py-1 text-xs text-gray-200 focus:outline-none"
              >
                {comPorts.length === 0 ? (
                  <option value="" className="bg-[#1B211A]">
                    No COM ports found
                  </option>
                ) : (
                  comPorts.map((port) => (
                    <option key={port} value={port} className="bg-[#1B211A]">
                      {port} (115200 baud)
                    </option>
                  ))
                )}
              </select>
              <button
                type="button"
                onClick={onRefreshPorts}
                title="Refresh COM ports"
                className="rounded-lg p-1.5 text-gray-400 transition hover:bg-[#222921] hover:text-white"
              >
                <RefreshCw className="h-3.5 w-3.5" />
              </button>
              <AnimatedButton
                type="button"
                variant={serialState.connected ? 'secondary' : 'primary'}
                onClick={onToggleSerial}
                disabled={!serialState.connected && !selectedPort}
                className="h-9 text-xs"
              >
                {serialState.connected ? `Disconnect ${serialState.port}` : 'Connect USB'}
              </AnimatedButton>
            </div>
            {serialState.lastError && (
              <p className="mt-2 text-xs text-rose-400">
                USB Error: {serialState.lastError}
              </p>
            )}
            <p className="mt-2.5 text-xs text-gray-400">
              Telemetry Source:{' '}
              {latest?.source === 'serial' ? (
                <span className="font-medium text-[#8BAE66]">
                  Live ESP32 USB ({latest.status} • {Math.round(latest.mv)} mV • Raw {latest.raw})
                </span>
              ) : latest?.source === 'simulator' ? (
                <span className="font-medium text-[#EBD5AB]">
                  Simulator Test Data — connect USB COM port for live probe
                </span>
              ) : (
                <span className="text-gray-300">Waiting for sensor readings</span>
              )}
            </p>
          </div>

          {/* Simulator Pills */}
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 pt-2">
            <span className="text-xs text-gray-400">Bench Test Simulator:</span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onSimulate('DRY')}
                className="rounded-lg border border-[#2F392D] bg-[#161B15] px-3 py-1 text-xs font-medium text-[#8BAE66] transition hover:border-[#8BAE66]/60"
              >
                Sim DRY
              </button>
              <button
                type="button"
                onClick={() => onSimulate('DAMP')}
                className="rounded-lg border border-[#2F392D] bg-[#161B15] px-3 py-1 text-xs font-medium text-[#EBD5AB] transition hover:border-[#EBD5AB]/60"
              >
                Sim DAMP
              </button>
              <button
                type="button"
                onClick={() => onSimulate('WET')}
                className="rounded-lg border border-[#2F392D] bg-[#161B15] px-3 py-1 text-xs font-medium text-rose-300 transition hover:border-rose-400/60"
              >
                Sim WET
              </button>
            </div>
          </div>
        </div>

        {/* Right Card: Storage Condition Summary + Air Quality */}
        <div className="flex flex-col justify-center rounded-2xl border border-[#2F392D] bg-[#222921] p-6">
          <div className="flex items-center gap-5">
            <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl border border-[#2F392D] bg-[#161B15]">
              {condition.headline === 'SPOILAGE RISK / WET' ? (
                <AlertTriangle className="h-8 w-8 text-rose-400" />
              ) : condition.headline === 'WATCH / DAMP' ? (
                <Droplets className="h-8 w-8 text-[#EBD5AB]" />
              ) : (
                <ShieldCheck className="h-8 w-8 text-[#8BAE66]" />
              )}
            </div>
            <div>
              <p className="text-xs font-medium uppercase tracking-wider text-gray-400">
                Storage Condition
              </p>
              <h2 className={`mt-1 text-2xl font-extrabold tracking-tight sm:text-3xl ${condition.color}`}>
                {latest ? condition.headline : 'AWAITING DATA'}
              </h2>
            </div>
          </div>

          <div className="mt-5 grid grid-cols-2 gap-x-4 gap-y-3 border-t border-[#2F392D] pt-4 text-sm">
            <div>
              <span className="text-xs text-gray-400">Probe Resistance</span>
              <p className="mt-0.5 font-semibold text-white">{resistance.text}</p>
            </div>
            <div>
              <span className="text-xs text-gray-400">ADC Voltage / Raw</span>
              <p className="mt-0.5 font-semibold text-white">
                {latest ? `${latest.mv.toFixed(1)} mV` : '—'}{' '}
                <span className="text-xs font-normal text-gray-400">
                  ({latest ? `${latest.raw} / ${adcMax}` : '—'})
                </span>
              </p>
            </div>
            <div>
              <span className="inline-flex items-center gap-1 text-xs text-gray-400">
                <Wind className="h-3 w-3 text-sky-400" />
                Air Quality
              </span>
              <p className="mt-0.5 font-semibold text-white">
                {hasAirQuality ? `${airQualityPct.toFixed(1)}%` : '—'}{' '}
                <span className={`text-xs font-medium ${airQualityAssessment.badgeClass}`}>
                  • {airQualityAssessment.label}
                </span>
              </p>
            </div>
            <div>
              <span className="text-xs text-gray-400">Ambient Temp / Batch</span>
              <p className="mt-0.5 font-semibold text-white">
                <span className="text-[#EBD5AB]">{tempDisplay}</span>
                <span className="mx-1.5 text-gray-500">•</span>
                <span>{bagDisplay}</span>
              </p>
            </div>
            <div className="col-span-2 border-t border-[#2F392D]/70 pt-3">
              <span className="inline-flex items-center gap-1.5 text-xs text-gray-400">
                <Bug className="h-3.5 w-3.5 text-[#EBD5AB]" />
                Insect Occurrence Risk
              </span>
              <p className="mt-0.5 font-semibold text-white">
                <span className={insectOccurrence.badgeClass}>
                  {latest ? `${insectOccurrence.level} Risk` : '—'}
                </span>
                {latest && (
                  <span className="ml-2 text-xs font-normal text-gray-400">
                    • {insectOccurrence.reason}
                  </span>
                )}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Live Batch Counter, 2-Step Lot Sampling & Telegram Summary Strip */}
      <section className="mb-6 rounded-2xl border border-[#2F392D] bg-[#222921] px-6 py-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-6">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-gray-400">
                Total Bags
              </p>
              <AnimatedCounter
                value={totalBagsDisplay}
                className="text-white"
                badgeClassName="text-[#8BAE66]"
              />
            </div>
            <div className="h-10 w-px bg-[#2F392D]" />
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-gray-400">
                Wet Bags
              </p>
              <AnimatedCounter
                value={wetBagsCount}
                className={wetBagsCount > 0 ? 'text-red-400' : 'text-[#8BAE66]'}
                badgeClassName="text-red-400"
              />
            </div>
            {batchBanner && (
              <span className="rounded-lg border border-[#2F392D] bg-[#161B15] px-3 py-1.5 text-xs text-[#EBD5AB]">
                {batchBanner}
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={onCountBag}
              className="rounded-lg border border-[#628141] bg-[#628141]/25 px-4 py-2 text-xs font-bold text-[#8BAE66] transition hover:bg-[#628141] hover:text-white active:scale-95"
            >
              + Count Bag
            </button>
            <button
              type="button"
              onClick={async () => {
                await onResetBags();
                onSetBatchBanner?.('Batch count reset to 0');
              }}
              className="rounded-lg border border-[#2F392D] bg-[#161B15] px-3.5 py-2 text-xs font-medium text-gray-300 transition hover:border-gray-500 hover:text-white active:scale-95"
            >
              Reset
            </button>
            <AnimatedButton
              type="button"
              variant="primary"
              onClick={async () => {
                onSetBatchBanner?.('Sending summary...');
                try {
                  const res = await onSendBatchSummary();
                  onSetBatchBanner?.(
                    res?.ok
                      ? 'Sent Telegram Batch Summary!'
                      : res?.telegram?.error || res?.error || 'Summary logged'
                  );
                } catch {
                  onSetBatchBanner?.('Failed to reach backend');
                }
              }}
              className="h-9 text-xs"
            >
              Send Batch Summary
            </AnimatedButton>
          </div>
        </div>

        {/* 2-Step Warehouse Scaling Bar */}
        {(() => {
          const lotSize = batchStats?.lotSize || 100;
          const lotName = batchStats?.lotName || 'Lot #A-01';
          const mode = batchStats?.inspectionMode === 'HOTSPOT' ? 'HOTSPOT' : 'SAMPLE';
          const sampleTarget = batchStats?.recommendedSample || Math.ceil(Math.sqrt(lotSize));
          const progressPct = Math.min(100, Math.round((totalBagsDisplay / sampleTarget) * 100));
          const timeSavedPct = Math.max(0, Math.round(((lotSize - sampleTarget) / lotSize) * 100));

          return (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-4 border-t border-[#2F392D] pt-3.5 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex rounded-lg border border-[#2F392D] bg-[#161B15] p-0.5">
                  <button
                    type="button"
                    onClick={() => onUpdateBatchConfig?.({ inspectionMode: 'SAMPLE' })}
                    className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition ${
                      mode === 'SAMPLE'
                        ? 'bg-[#628141] text-white'
                        : 'text-gray-400 hover:text-white'
                    }`}
                  >
                    Step 1: Sample Lot
                  </button>
                  <button
                    type="button"
                    onClick={() => onUpdateBatchConfig?.({ inspectionMode: 'HOTSPOT' })}
                    className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition ${
                      mode === 'HOTSPOT'
                        ? 'bg-[#628141] text-white'
                        : 'text-gray-400 hover:text-white'
                    }`}
                  >
                    Step 2: Corner Hotspot Node
                  </button>
                </div>

                <input
                  type="text"
                  value={lotName}
                  aria-label="Lot or owner name"
                  onChange={(e) => onUpdateBatchConfig?.({ lotName: e.target.value })}
                  placeholder="Lot #A-01"
                  className="w-28 rounded-lg border border-[#2F392D] bg-[#161B15] px-2.5 py-1 text-xs text-white focus:border-[#8BAE66] focus:outline-none"
                />

                {mode === 'SAMPLE' && (
                  <div className="flex items-center gap-1.5">
                    <span className="text-gray-400">Lot Bags:</span>
                    {[100, 200, 500, 1000].map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => onUpdateBatchConfig?.({ lotSize: preset })}
                        className={`rounded-md border px-2 py-0.5 text-[11px] font-medium transition ${
                          lotSize === preset
                            ? 'border-[#8BAE66] bg-[#628141]/25 text-[#8BAE66]'
                            : 'border-[#2F392D] bg-[#161B15] text-gray-400 hover:text-white'
                        }`}
                      >
                        {preset}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {mode === 'SAMPLE' ? (
                <div className="flex flex-1 items-center justify-end gap-3 min-w-[220px]">
                  <div className="w-32 h-2 overflow-hidden rounded-full bg-[#161B15] border border-[#2F392D]">
                    <div
                      className="h-full rounded-full bg-[#8BAE66] transition-all duration-300"
                      style={{ width: `${progressPct}%` }}
                    />
                  </div>
                  <span className="text-gray-300 whitespace-nowrap">
                    Sample <strong className="text-white">{totalBagsDisplay}/{sampleTarget}</strong>{' '}
                    of {lotSize}{' '}
                    <span className="text-[#8BAE66]">({timeSavedPct}% time saved)</span>
                  </span>
                </div>
              ) : (
                <span className="text-gray-400">
                  Fixed bottom-corner stack node — 24/7 automatic spoilage &amp; insect watch
                </span>
              )}
            </div>
          );
        })()}
      </section>

      {/* Row 2: Current Parameters, Operation Mode, Grain Moisture Level (3 Cards) */}
      <section className="mb-6 grid grid-cols-1 gap-5 lg:grid-cols-3">
        {/* Card 1: Current Parameters (4 distinct colorful vertical pill gauges) */}
        <div className="rounded-2xl border border-[#2F392D] bg-[#222921] p-6">
          <h3 className="mb-6 text-center text-lg font-semibold text-white">
            Current Parameters
          </h3>
          <div className="grid grid-cols-4 gap-2">
            <PillGauge
              label="Moisture"
              percent={moisturePct}
              displayValue={latest ? `${moisturePct.toFixed(0)}%` : '—'}
              fillColor={paramMoistureColor}
            />
            <PillGauge
              label="Air Quality"
              percent={airQualityPct}
              displayValue={hasAirQuality ? `${airQualityPct.toFixed(0)}%` : '—'}
              fillColor="#38bdf8"
            />
            <PillGauge
              label="ADC Signal"
              percent={adcSignalPct}
              displayValue={latest ? `${adcSignalPct}%` : '—'}
              fillColor="#22d3ee"
            />
            <PillGauge
              label="Voltage"
              percent={mvPct}
              displayValue={latest ? `${Math.round(mvVal)} mV` : '—'}
              fillColor="#fb923c"
            />
          </div>
        </div>

        {/* Card 2: Operation Mode & Alert Control */}
        <div className="flex flex-col justify-between rounded-2xl border border-[#2F392D] bg-[#222921] p-6">
          <div>
            <h3 className="mb-3 text-center text-base font-semibold text-white">
              Operation mode
            </h3>

            {/* AUTO / MANUAL Toggle */}
            <div className="grid grid-cols-2 overflow-hidden rounded-lg border border-[#2F392D] bg-[#161B15] p-1">
              <button
                type="button"
                onClick={() => onToggleMode('AUTO')}
                className={`rounded-md py-2 text-xs font-bold tracking-wide transition ${
                  isAuto
                    ? 'bg-[#628141] text-white'
                    : 'text-gray-400 hover:text-white'
                }`}
              >
                AUTO
              </button>
              <button
                type="button"
                onClick={() => onToggleMode('MANUAL')}
                className={`rounded-md py-2 text-xs font-bold tracking-wide transition ${
                  !isAuto
                    ? 'bg-[#628141] text-white'
                    : 'text-gray-400 hover:text-white'
                }`}
              >
                MANUAL
              </button>
            </div>

            <h4 className="mt-5 text-center text-sm font-semibold text-white">
              Alert & Aeration Control
            </h4>

            <div className="mt-3">
              {isAuto && !alertActive ? (
                <button
                  type="button"
                  disabled
                  className="h-11 w-full cursor-default rounded-lg border border-[#2F392D] bg-[#161B15] px-4 text-xs font-bold tracking-wider text-gray-400"
                >
                  AUTO MONITORING ACTIVE
                </button>
              ) : (
                <AnimatedButton
                  type="button"
                  variant={alertActive ? 'secondary' : 'primary'}
                  onClick={onAlertControl}
                  className="w-full text-xs font-bold tracking-wider"
                >
                  {alertActive ? 'SILENCE ALERT' : 'TRIGGER DRYING ALERT'}
                </AnimatedButton>
              )}
            </div>

            <p className="mt-3 text-center text-xs leading-relaxed text-gray-400">
              {alertActive
                ? `Alert ACTIVE: Moisture (${moisturePct.toFixed(1)}%) requires aeration for ${grainCrop}.`
                : `Alert OFF: Moisture (${moisturePct.toFixed(1)}%) within safe limit (${safeLimit}%).`}
            </p>
          </div>

          {/* Bottom 2-column Status Badges */}
          <div className="mt-5 grid grid-cols-2 gap-4 border-t border-[#2F392D] pt-4 text-center">
            <div>
              <p className="mb-1.5 text-xs font-medium text-gray-400">Connection</p>
              <span
                className={`inline-block rounded-full px-3.5 py-1 text-xs font-bold ${
                  isProbeConnected
                    ? 'bg-[#628141] text-white'
                    : 'bg-[#161B15] text-gray-400'
                }`}
              >
                {isProbeConnected ? 'Connected' : 'Offline'}
              </span>
            </div>
            <div>
              <p className="mb-1.5 text-xs font-medium text-gray-400">Alert Status</p>
              <span
                className={`inline-block rounded-full px-4 py-1 text-xs font-bold ${
                  alertActive
                    ? 'bg-rose-500 text-white'
                    : 'bg-[#628141]/25 text-[#8BAE66]'
                }`}
              >
                {alertActive ? 'ACTIVE' : 'OFF'}
              </span>
            </div>
          </div>
        </div>

        {/* Card 3: Grain Moisture Level (Tall Bin/Tank Gauge) */}
        <div className="flex flex-col items-center justify-between rounded-2xl border border-[#2F392D] bg-[#222921] p-6">
          <h3 className="text-base font-semibold text-white">Grain Moisture Level</h3>

          <div className="my-4 flex flex-col items-center">
            <div
              className={`relative h-40 w-24 overflow-hidden rounded-2xl border-2 bg-[#161B15] ${condition.border}`}
            >
              {/* Liquid Fill */}
              <div
                className="absolute bottom-0 left-0 right-0 transition-all duration-300"
                style={{
                  height: `${Math.max(0, Math.min(100, moisturePct))}%`,
                  backgroundColor: condition.fill,
                  opacity: 0.88,
                }}
              />
              {/* Safe Limit Marker Line */}
              <div
                className="absolute left-0 right-0 border-t-2 border-dashed border-[#EBD5AB]/80"
                style={{ bottom: `${Math.max(2, Math.min(96, safeLimit))}%` }}
                title={`Safe limit: ${safeLimit}%`}
              />
            </div>

            <span className={`mt-4 text-3xl font-extrabold ${condition.color}`}>
              {latest ? `${moisturePct.toFixed(1)}%` : '—'}
            </span>
          </div>

          <div className="text-center text-xs text-gray-400">
            <p>
              Probe Status:{' '}
              <span className="font-medium text-gray-200">
                {latest?.status || 'NO SIGNAL'}
              </span>
            </p>
            <p className="mt-1">
              Safe ≤ {safeLimit}% • Critical &gt; {condition.criticalLimit}%
            </p>
          </div>
        </div>
      </section>

      {/* Row 3: Live Trend Chart */}
      <section className="rounded-2xl border border-[#2F392D] bg-[#222921] p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-[#8BAE66]" />
            <h3 className="text-base font-semibold text-white">{metricMeta.label}</h3>
          </div>

          <div className="flex flex-wrap rounded-lg border border-[#2F392D] bg-[#161B15] p-1 text-xs">
            {[
              { id: 'moisturePercent', label: 'Moisture %' },
              { id: 'humidity', label: 'Air Quality %' },
              { id: 'temperature', label: 'Temp (°C)' },
              { id: 'mv', label: 'Voltage (mV)' },
              { id: 'rProbeK', label: 'Resistance (kΩ)' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setChartMetric(tab.id)}
                className={`rounded-md px-3 py-1 font-medium transition ${
                  chartMetric === tab.id
                    ? 'bg-[#628141] text-white'
                    : 'text-gray-400 hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={chartData} margin={{ top: 8, right: 16, left: -12, bottom: 0 }}>
              <CartesianGrid stroke="#2F392D" strokeDasharray="3 3" />
              <XAxis dataKey="time" stroke="#9ca3af" fontSize={11} />
              <YAxis stroke="#9ca3af" fontSize={11} domain={metricMeta.domain} />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#1B211A',
                  borderColor: '#2F392D',
                  borderRadius: '0.75rem',
                  color: '#ffffff',
                  fontSize: '12px',
                }}
              />
              {chartMetric === 'moisturePercent' && (
                <ReferenceLine
                  y={safeLimit}
                  stroke="#EBD5AB"
                  strokeDasharray="4 4"
                  label={{
                    value: `Safe ${safeLimit}%`,
                    fill: '#EBD5AB',
                    fontSize: 11,
                    position: 'insideTopRight',
                  }}
                />
              )}
              <Line
                type="monotone"
                dataKey={chartMetric}
                stroke={metricMeta.color}
                strokeWidth={2}
                dot={{ r: 3.5, fill: '#1B211A', stroke: metricMeta.color, strokeWidth: 2 }}
                activeDot={{ r: 5, fill: metricMeta.color }}
                isAnimationActive={false}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </section>
    </div>
  );
}
