// Visual milestones mirror the listening-streak reward thresholds.
export type FlameTier = { min: number; color: string; core: string; ink: string; sparks: number };
export const FLAME_TIERS: readonly FlameTier[] = [
  { min: 0, color: '#A69DAA', core: '#E4DCE2', ink: '#55505B', sparks: 0 },
  { min: 3, color: '#E47932', core: '#FFD28B', ink: '#91400B', sparks: 0 },
  { min: 7, color: '#E75B3D', core: '#FFD08A', ink: '#A03721', sparks: 1 },
  { min: 14, color: '#DE4C79', core: '#FFC5A5', ink: '#A32D52', sparks: 2 },
  { min: 30, color: '#A96BF1', core: '#F0C9FF', ink: '#7032A6', sparks: 2 },
  { min: 100, color: '#398FCF', core: '#C8F5FF', ink: '#165F92', sparks: 3 },
];
export function flameTier(days: number): FlameTier {
  const n = Number.isFinite(days) ? Math.max(0, days) : 0;
  let tier = FLAME_TIERS[0];
  for (const candidate of FLAME_TIERS) if (n >= candidate.min) tier = candidate;
  return tier;
}
