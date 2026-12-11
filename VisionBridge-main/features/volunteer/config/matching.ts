export interface MatchingConfig {
  /** Distance under which two sampled points count as the same place on the route. */
  overlapThresholdMetres: number;
  /** Spacing of resampled route points for comparison. */
  sampleSpacingMetres: number;
  /** Minimum share (0-1) of the traveller route covered by the volunteer route. */
  minRouteOverlap: number;
  /** Maximum absolute difference in departure times, in minutes. */
  maxDepartureDiffMinutes: number;
  /** Score weights; must sum to 1. */
  weights: { routeOverlap: number; timeCompatibility: number; detourSuitability: number };
  /** Walking speed used to convert extra distance into extra time. */
  walkingSpeedMetresPerSecond: number;
  /** How long a generated candidate stays valid, in minutes. */
  candidateTtlMinutes: number;
}

export const DEFAULT_MATCHING_CONFIG: MatchingConfig = {
  overlapThresholdMetres: 75,
  sampleSpacingMetres: 50,
  minRouteOverlap: 0.5,
  maxDepartureDiffMinutes: 60,
  weights: { routeOverlap: 0.6, timeCompatibility: 0.25, detourSuitability: 0.15 },
  walkingSpeedMetresPerSecond: 1.2,
  candidateTtlMinutes: 15,
};

export function resolveConfig(overrides: Partial<MatchingConfig> = {}): MatchingConfig {
  const merged: MatchingConfig = { ...DEFAULT_MATCHING_CONFIG, ...overrides };
  const w = merged.weights;
  const sum = w.routeOverlap + w.timeCompatibility + w.detourSuitability;
  if (Math.abs(sum - 1) > 1e-6) {
    throw new Error(`Matching weights must sum to 1, got ${sum}`);
  }
  if (merged.maxDepartureDiffMinutes <= 0) throw new Error('maxDepartureDiffMinutes must be > 0');
  if (merged.sampleSpacingMetres <= 0) throw new Error('sampleSpacingMetres must be > 0');
  return merged;
}
