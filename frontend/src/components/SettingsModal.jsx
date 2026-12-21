import React, { useEffect, useState } from 'react';
import {
  Bean,
  Droplets,
  Leaf,
  RotateCcw,
  SlidersHorizontal,
  Sprout,
  Thermometer,
  Wheat,
  X,
} from 'lucide-react';
import { AnimatedButton } from '@/components/ui/button-6';
import { OriginButton } from '@/components/ui/origin-button';
import { CROP_PRESET_SPECS, getCropThresholds } from '@/utils/cropPresets';

const CROP_ICONS = {
  'Paddy / Rice': Sprout,
  Wheat: Wheat,
  Maize: Leaf,
  Pulses: Bean,
  Custom: SlidersHorizontal,
};

export default function SettingsModal({ open, settings, onClose, onSave }) {
  const [grainCrop, setGrainCrop] = useState('Paddy / Rice');
  const [safeThreshold, setSafeThreshold] = useState(14);
  const [rRefOhms, setRRefOhms] = useState(4700);
  const [openMv, setOpenMv] = useState(3000);

  useEffect(() => {
    if (open && settings) {
      setGrainCrop(settings.grainCrop || 'Paddy / Rice');
      setSafeThreshold(settings.safeMoistureThreshold ?? 14);
      setRRefOhms(settings.rRefOhms ?? 4700);
      setOpenMv(settings.openMv ?? 3000);
    }
  }, [open, settings]);

  if (!open) return null;

  const isCustom = grainCrop === 'Custom';

  function handleCropChange(crop) {
    setGrainCrop(crop);
    const spec = CROP_PRESET_SPECS[crop];
    if (spec && crop !== 'Custom') {
      setSafeThreshold(spec.safeLimit);
    }
  }

  function handleResetDefaults() {
    setRRefOhms(4700);
    setOpenMv(3000);
  }

  function handleSubmit(e) {
    e.preventDefault();
    onSave({
      grainCrop,
      safeMoistureThreshold: Number(safeThreshold),
      rRefOhms: Number(rRefOhms),
      openMv: Number(openMv),
    });
  }

  const activeThresholds = getCropThresholds(grainCrop, safeThreshold);

  const sliderIndicatorColor =
    safeThreshold <= 12
      ? 'text-[#8BAE66] border-[#628141] bg-[#628141]/15'
      : safeThreshold <= 15
      ? 'text-[#EBD5AB] border-[#EBD5AB]/50 bg-[#EBD5AB]/10'
      : 'text-rose-300 border-rose-500/40 bg-rose-500/10';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-[#2F392D] bg-[#222921] p-6 shadow-2xl">
        <div className="mb-5 flex items-center justify-between">
          <div>
            <h2 className="text-xl font-bold text-white">Storage & Probe Settings</h2>
            <p className="text-xs text-gray-400">
              Select grain crop thresholds and probe calibration
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-gray-400 transition hover:bg-[#1B211A] hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5">
          {/* Grain Crop Preset Grid */}
          <div>
            <label className="mb-2 block text-xs font-medium uppercase tracking-wider text-gray-400">
              Grain Crop Preset
            </label>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {Object.values(CROP_PRESET_SPECS).map((spec) => {
                const Icon = CROP_ICONS[spec.id] || Sprout;
                const isSelected = grainCrop === spec.id;
                const badgeText =
                  spec.id === 'Custom'
                    ? isSelected
                      ? `≤ ${safeThreshold}%`
                      : 'Slider'
                    : `≤ ${spec.safeLimit}%`;

                return (
                  <OriginButton
                    key={spec.id}
                    active={isSelected}
                    onClick={() => handleCropChange(spec.id)}
                  >
                    <span className="inline-flex items-center gap-2 text-xs font-semibold transition-colors duration-200 ease-out">
                      <Icon
                        className={`h-4 w-4 transition-colors duration-200 ease-out ${
                          isSelected
                            ? 'text-[#8BAE66]'
                            : 'text-gray-400 group-hover:text-white'
                        }`}
                      />
                      {spec.label}
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[11px] font-bold transition-colors duration-200 ease-out ${
                        isSelected
                          ? 'bg-[#628141] text-white'
                          : 'bg-[#222921] text-gray-400 group-hover:bg-white/20 group-hover:text-white'
                      }`}
                    >
                      {badgeText}
                    </span>
                  </OriginButton>
                );
              })}
            </div>
          </div>

          {/* Active Crop Storage Spec Card */}
          <div className="rounded-xl border border-[#2F392D] bg-[#161B15] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-[#8BAE66]">
                {grainCrop} Storage Profile
              </span>
              <div className="flex items-center gap-3 text-xs text-gray-300">
                <span className="inline-flex items-center gap-1">
                  <Thermometer className="h-3.5 w-3.5 text-[#EBD5AB]" />
                  Max {activeThresholds.maxSafeTemp}
                </span>
                <span className="inline-flex items-center gap-1">
                  <Droplets className="h-3.5 w-3.5 text-[#8BAE66]" />
                  Max {activeThresholds.maxSafeHumidity}
                </span>
              </div>
            </div>
            <p className="mt-1.5 text-xs text-gray-400">{activeThresholds.storageNote}</p>
          </div>

          {/* Custom-Only Controls: Safe Threshold Slider & Voltage Divider Calibration */}
          {isCustom && (
            <>
              <div>
                <div className="mb-2 flex items-center justify-between">
                  <label className="text-xs font-medium uppercase tracking-wider text-gray-400">
                    Safe Moisture Alert Threshold (%)
                  </label>
                  <span
                    className={`rounded-full border px-2.5 py-0.5 text-xs font-bold ${sliderIndicatorColor}`}
                  >
                    ≤ {safeThreshold}%
                  </span>
                </div>
                <input
                  type="range"
                  min="5"
                  max="35"
                  step="0.5"
                  value={safeThreshold}
                  onChange={(e) => setSafeThreshold(Number(e.target.value))}
                  className="w-full accent-[#628141]"
                />
              </div>

              <div className="rounded-xl border border-[#2F392D] bg-[#161B15] p-4">
                <div className="mb-3 flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-wider text-gray-400">
                    Voltage Divider Calibration
                  </span>
                  <button
                    type="button"
                    onClick={handleResetDefaults}
                    className="inline-flex items-center gap-1 text-xs text-[#8BAE66] hover:underline"
                  >
                    <RotateCcw className="h-3 w-3" />
                    Reset 4.7 kΩ Defaults
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="mb-1 block text-xs text-gray-400">R_ref (Ω)</label>
                    <input
                      type="number"
                      min="100"
                      max="1000000"
                      value={rRefOhms}
                      onChange={(e) => setRRefOhms(Number(e.target.value))}
                      className="w-full rounded-lg border border-[#2F392D] bg-[#222921] px-3 py-2 text-sm text-white focus:border-[#8BAE66] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs text-gray-400">OPEN_MV (mV)</label>
                    <input
                      type="number"
                      min="500"
                      max="3290"
                      value={openMv}
                      onChange={(e) => setOpenMv(Number(e.target.value))}
                      className="w-full rounded-lg border border-[#2F392D] bg-[#222921] px-3 py-2 text-sm text-white focus:border-[#8BAE66] focus:outline-none"
                    />
                  </div>
                </div>
              </div>
            </>
          )}

          {/* Live Threshold Preview Box (Always visible, uniform single-line height) */}
          <div className="rounded-xl border border-[#2F392D] bg-[#161B15] p-3">
            <p className="mb-2 text-[11px] font-medium uppercase tracking-wider text-gray-400">
              Live Dashboard Threshold Preview
            </p>
            <div className="grid grid-cols-3 gap-2 text-center text-[11px] font-semibold">
              <div className="flex flex-col justify-center rounded-lg border border-[#628141]/50 bg-[#628141]/15 px-2 py-2 text-[#8BAE66]">
                <span className="whitespace-nowrap">SAFE / DRY</span>
                <span className="mt-0.5 whitespace-nowrap font-bold text-white">
                  ≤ {activeThresholds.safeLimit}%
                </span>
              </div>
              <div className="flex flex-col justify-center rounded-lg border border-[#EBD5AB]/40 bg-[#EBD5AB]/10 px-2 py-2 text-[#EBD5AB]">
                <span className="whitespace-nowrap">WATCH / DAMP</span>
                <span className="mt-0.5 whitespace-nowrap font-bold text-[#EBD5AB]">
                  {activeThresholds.dampRangeText}
                </span>
              </div>
              <div className="flex flex-col justify-center rounded-lg border border-rose-500/40 bg-rose-500/10 px-2 py-2 text-rose-300">
                <span className="whitespace-nowrap">CRITICAL / WET</span>
                <span className="mt-0.5 whitespace-nowrap font-bold text-rose-400">
                  &gt; {activeThresholds.criticalLimit}%
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 pt-2">
            <AnimatedButton type="button" variant="secondary" onClick={onClose}>
              Cancel
            </AnimatedButton>
            <AnimatedButton type="submit" variant="primary">
              Save Settings
            </AnimatedButton>
          </div>
        </form>
      </div>
    </div>
  );
}
