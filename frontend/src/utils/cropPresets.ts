export interface CropPresetSpec {
  id: string;
  label: string;
  safeLimit: number;
  criticalLimit: number;
  dampMin: number;
  dampMax: number;
  maxSafeTemp: string;
  maxSafeHumidity: string;
  storageNote: string;
}

export const CROP_PRESET_SPECS: Record<string, CropPresetSpec> = {
  "Paddy / Rice": {
    id: "Paddy / Rice",
    label: "Paddy / Rice",
    safeLimit: 14,
    criticalLimit: 16.5,
    dampMin: 14.1,
    dampMax: 16.5,
    maxSafeTemp: "25°C",
    maxSafeHumidity: "65% RH",
    storageNote: "Prevents Aspergillus yellowing & stack burn during milling storage.",
  },
  Wheat: {
    id: "Wheat",
    label: "Wheat",
    safeLimit: 12,
    criticalLimit: 14.5,
    dampMin: 12.1,
    dampMax: 14.5,
    maxSafeTemp: "20°C",
    maxSafeHumidity: "60% RH",
    storageNote: "Preserves baking quality, gluten strength & seed germination.",
  },
  Maize: {
    id: "Maize",
    label: "Maize",
    safeLimit: 13,
    criticalLimit: 15.5,
    dampMin: 13.1,
    dampMax: 15.5,
    maxSafeTemp: "22°C",
    maxSafeHumidity: "65% RH",
    storageNote: "Strict aflatoxin safeguard; aerate immediately above 13%.",
  },
  Pulses: {
    id: "Pulses",
    label: "Pulses",
    safeLimit: 11,
    criticalLimit: 13.0,
    dampMin: 11.1,
    dampMax: 13.0,
    maxSafeTemp: "20°C",
    maxSafeHumidity: "55% RH",
    storageNote: "Prevents seed coat cracking, bruchid infestation & musty mold.",
  },
  Custom: {
    id: "Custom",
    label: "Custom",
    safeLimit: 15,
    criticalLimit: 19.0,
    dampMin: 15.1,
    dampMax: 19.0,
    maxSafeTemp: "22°C",
    maxSafeHumidity: "60% RH",
    storageNote: "User-defined slider threshold (+2% damp warning, +4% critical wet).",
  },
};

export function getCropThresholds(grainCrop: string, customSafeLimit?: number) {
  const spec = CROP_PRESET_SPECS[grainCrop] ?? CROP_PRESET_SPECS.Custom;
  const isCustom = grainCrop === "Custom";

  const safeLimit = Number(
    (isCustom ? customSafeLimit ?? spec.safeLimit : customSafeLimit ?? spec.safeLimit).toFixed(1)
  );

  if (isCustom || Math.abs(safeLimit - spec.safeLimit) > 0.05) {
    const warnAt = Number((safeLimit + 2).toFixed(1));
    const criticalLimit = Number((safeLimit + 4).toFixed(1));
    return {
      ...spec,
      safeLimit,
      dampMin: Number((safeLimit + 0.1).toFixed(1)),
      dampMax: warnAt,
      criticalLimit,
      dampRangeText: `${(safeLimit + 0.1).toFixed(1)}% – ${criticalLimit.toFixed(1)}%`,
    };
  }

  return {
    ...spec,
    safeLimit: spec.safeLimit,
    dampRangeText: `${spec.dampMin.toFixed(1)}% – ${spec.dampMax.toFixed(1)}%`,
  };
}
